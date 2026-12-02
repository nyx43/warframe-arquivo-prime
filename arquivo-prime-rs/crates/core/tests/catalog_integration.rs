use std::collections::BTreeSet;
use std::fs;
use std::io::Cursor;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::{SystemTime, UNIX_EPOCH};

use arquivo_prime_core::{
    descompactar_lzma, AppPaths, CoreService, DatabaseManager, Inventario, RelicStock, UserConfig,
};
use serde_json::json;

struct TempWorkspace {
    root: PathBuf,
}

impl TempWorkspace {
    fn new(prefix: &str) -> Self {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let pid = std::process::id();
        let root = std::env::temp_dir().join(format!("arquivo_prime_{prefix}_{pid}_{nanos}"));
        fs::create_dir_all(&root).unwrap();
        Self { root }
    }

    fn paths(&self) -> AppPaths {
        AppPaths::from_root(&self.root)
    }
}

impl Drop for TempWorkspace {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.root);
    }
}

fn setup_service(prefix: &str) -> (TempWorkspace, CoreService) {
    let ws = TempWorkspace::new(prefix);
    let db = Arc::new(DatabaseManager::open(ws.paths()).expect("falha ao abrir bancos"));
    let svc = CoreService::new(db);
    (ws, svc)
}

fn repo_root() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../..")
        .canonicalize()
        .expect("repo root")
}

fn fixture_paths(root: &Path) -> [PathBuf; 3] {
    [
        root.join("tests/fixtures/publicexport-sample.json"),
        root.join("tests/fixtures/market-v2-sample.json"),
        root.join("tests/fixtures/wiki-lancer-sample.json"),
    ]
}

#[test]
fn local_import_zero_collisions_and_counts() {
    let (_ws, svc) = setup_service("cat_local");
    let root = repo_root();
    let wf_json = root.join("warframe-api/src/main/resources/catalogo/warframe.json");
    let dr_json = root.join("warframe-api/src/main/resources/static/mapa-estelar-beta/dados-reais.json");
    let fixtures = fixture_paths(&root);
    let fixture_refs: Vec<&Path> = fixtures.iter().map(PathBuf::as_path).collect();

    let sync = svc
        .sincronizar_catalogo_local_com_fixtures(Some(&wf_json), Some(&dr_json), &fixture_refs)
        .expect("sincronização local deve suceder");
    assert!(sync.synced);
    assert_eq!(sync.mode, "local");
    assert!(sync.status.ready);
    assert_eq!(sync.status.schema_version, 2);
    assert!(sync.status.total_items > 1500, "total_items={}", sync.status.total_items);
    assert!(sync.status.languages.contains(&"pt-BR".to_string()));
    assert!(sync.status.languages.contains(&"en".to_string()));
    assert!(!sync.status.sources.is_empty());

    // Verificar 0 colisões e cobertura bilíngue completa em SQLite
    {
        let conn = svc.db().lock_catalogo().unwrap();
        let total_rows: usize = conn
            .query_row("SELECT COUNT(*) FROM canonical_items", [], |r| r.get(0))
            .unwrap();
        let distinct_ids: usize = conn
            .query_row(
                "SELECT COUNT(DISTINCT canonical_id) FROM canonical_items",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(total_rows, distinct_ids);
        assert_eq!(total_rows, sync.status.total_items);

        let pt_count: usize = conn
            .query_row(
                "SELECT COUNT(*) FROM item_translations WHERE lang = 'pt-BR'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        let en_count: usize = conn
            .query_row(
                "SELECT COUNT(*) FROM item_translations WHERE lang = 'en'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(pt_count, total_rows);
        assert_eq!(en_count, total_rows);
    }

    // Verificar Ash Prime (receita + wikiUrl + attribution)
    let ash = svc.enciclopedia_detalhe("wf:ash-prime", Some("pt-BR")).unwrap();
    assert_eq!(ash.name, "Ash Prime");
    assert!(ash.craftable);
    assert_eq!(ash.wiki_url, "https://wiki.warframe.com/w/Ash_Prime");
    assert_eq!(ash.attribution.license, "CC BY-SA 3.0");
    let recipe = ash.recipe.expect("Ash Prime deve ter receita");
    assert_eq!(recipe.ingredients.len(), 4);
    assert!(!ash.drop_sources.is_empty());

    // Verificar Relíquia Axi A1 (6 recompensas)
    let axi = svc.enciclopedia_detalhe("relic:axi-a1", Some("en")).unwrap();
    assert_eq!(axi.kind, "relic");
    assert_eq!(axi.rewards.len(), 6);

    // Verificar Nó de Mercúrio com mapHash #mercurio/SolNode94
    let node = svc.enciclopedia_detalhe("node:SolNode94", Some("pt-BR")).unwrap();
    assert_eq!(node.kind, "node");
    assert_eq!(node.metadata["mapHash"], "#mercurio/SolNode94");

    // Verificar Inimigo Lancer enriquecido com wiki-lancer-sample.json
    let lancer = svc.enciclopedia_detalhe("enemy:lancer", Some("en")).unwrap();
    assert_eq!(lancer.wiki_url, "https://wiki.warframe.com/w/Lancer");
    assert!(lancer.metadata.get("wikiThumbnail").is_some());
    assert!(!lancer.drop_sources.is_empty());
}

#[test]
fn fts5_bilingual_unaccented_and_special_chars_search() {
    let (_ws, svc) = setup_service("cat_search");
    let root = repo_root();
    let wf_json = root.join("warframe-api/src/main/resources/catalogo/warframe.json");
    let dr_json = root.join("warframe-api/src/main/resources/static/mapa-estelar-beta/dados-reais.json");
    let fixtures = fixture_paths(&root);
    let fixture_refs: Vec<&Path> = fixtures.iter().map(PathBuf::as_path).collect();

    svc.sincronizar_catalogo_local_com_fixtures(Some(&wf_json), Some(&dr_json), &fixture_refs)
        .unwrap();

    // 1. Termo sem acento PT-BR: "reliquia"
    let rel_res = svc
        .enciclopedia_buscar("reliquia", Some("pt-BR"), None, Some(20))
        .unwrap();
    assert!(!rel_res.items.is_empty());
    assert!(rel_res.items.iter().any(|i| i.kind == "relic"));

    // 2. Termo sem acento para planeta/nós: "mercurio"
    let merc_res = svc
        .enciclopedia_buscar("mercurio", Some("pt-BR"), Some("node"), Some(20))
        .unwrap();
    assert!(!merc_res.items.is_empty());
    assert!(merc_res
        .items
        .iter()
        .all(|i| i.kind == "node"));

    // 3. Mods de publicexport-sample.json: "Intruder" e "Amanata"
    let intr = svc
        .enciclopedia_buscar("Intruder", Some("en"), Some("mod"), Some(10))
        .unwrap();
    assert!(intr.items.iter().any(|i| i.name == "Intruder"));

    let ama = svc
        .enciclopedia_buscar("Amanata", Some("en"), Some("mod"), Some(10))
        .unwrap();
    assert!(ama.items.iter().any(|i| i.name == "Amanata Pressure"));

    // 4. "Ash Prime" ranqueia o Warframe primeiro
    let ash = svc
        .enciclopedia_buscar("Ash Prime", Some("pt-BR"), None, Some(10))
        .unwrap();
    assert_eq!(ash.items[0].canonical_id, "wf:ash-prime");

    // 5. Filtro kind + termo EN "Lith"
    let lith = svc
        .enciclopedia_buscar("Lith", Some("en"), Some("relic"), Some(15))
        .unwrap();
    assert!(!lith.items.is_empty());
    assert!(lith.items.iter().all(|i| i.kind == "relic"));

    // 6. Queries com pontuação/aspas/operadores FTS5 nunca quebram
    for tricky in ["a-b:c\"d", "()*^", "AND OR NOT", "---", "Cetus\" OR (1=1)"] {
        let res = svc
            .enciclopedia_buscar(tricky, Some("pt-BR"), None, Some(20))
            .expect("busca com pontuação não deve quebrar FTS5");
        assert_eq!(res.query, tricky);
    }

    // 7. Paginação sem sobreposição
    let page1 = svc
        .enciclopedia_listar(None, Some("pt-BR"), Some(1), Some(20))
        .unwrap();
    let page2 = svc
        .enciclopedia_listar(None, Some("pt-BR"), Some(2), Some(20))
        .unwrap();
    assert_eq!(page1.items.len(), 20);
    assert_eq!(page2.items.len(), 20);
    assert!(page1.total > 500);
    let ids1: BTreeSet<&str> = page1.items.iter().map(|i| i.canonical_id.as_str()).collect();
    let ids2: BTreeSet<&str> = page2.items.iter().map(|i| i.canonical_id.as_str()).collect();
    assert!(ids1.is_disjoint(&ids2));

    // 8. 404 ProblemDetail para canonicalId inexistente
    let err_404 = svc
        .enciclopedia_detalhe("wf:nao-existe-999", Some("pt-BR"))
        .unwrap_err();
    assert_eq!(err_404.status_code(), 404);
    let pd = serde_json::to_value(&err_404).unwrap();
    assert_eq!(pd["status"], 404);
}

#[test]
fn public_export_sanitizer_lzma_and_market_v2_mapping() {
    let (_ws, svc) = setup_service("cat_pub_market");

    // Simular manifesto EN e PT-BR comprimido em LZMA com chars de controle literais dentro das strings JSON
    let en_manifest_raw = "{\n  \"ExportUpgrades\": [\n    {\n      \"uniqueName\": \"/Lotus/Upgrades/Mods/Pistol/DualStat/CorruptedCritChanceFireRatePistol\",\n      \"name\": \"Creeping Bullseye\",\n      \"polarity\": \"AP_TACTIC\",\n      \"rarity\": \"RARE\",\n      \"baseDrain\": 4,\n      \"fusionLimit\": 5,\n      \"compatName\": \"PISTOL\",\n      \"description\": [\"+200% Critical Chance\n-20% Fire Rate\t(Corrupted)\"],\n      \"levelStats\": [{\"stats\": [\"+33% Critical Chance\"]}, {\"stats\": [\"+200% Critical Chance\"]}]\n    }\n  ]\n}";
    let pt_manifest_raw = "{\n  \"ExportUpgrades\": [\n    {\n      \"uniqueName\": \"/Lotus/Upgrades/Mods/Pistol/DualStat/CorruptedCritChanceFireRatePistol\",\n      \"name\": \"Olho de Boi Furtivo\",\n      \"polarity\": \"AP_TACTIC\",\n      \"rarity\": \"RARE\",\n      \"baseDrain\": 4,\n      \"fusionLimit\": 5,\n      \"compatName\": \"PISTOLA\",\n      \"description\": [\"+200% de Chance Crítica\n-20% de Cadência\"],\n      \"levelStats\": [{\"stats\": [\"+200% de Chance Crítica\"]}]\n    }\n  ]\n}";

    // Comprimir com LZMA e descompactar via descompactar_lzma
    let mut compressed = Vec::new();
    lzma_rs::lzma_compress(&mut Cursor::new(en_manifest_raw.as_bytes()), &mut compressed).unwrap();
    let decompressed = descompactar_lzma(&compressed).unwrap();
    assert_eq!(decompressed, en_manifest_raw);

    let processed = svc
        .importar_public_export_en_pt(
            &[("ExportUpgrades_en.json", &decompressed)],
            &[("ExportUpgrades_pt.json", pt_manifest_raw)],
        )
        .unwrap();
    assert!(processed >= 1);

    // Mapear warframe.market v2 usando gameRef da fixture real
    let root = repo_root();
    let market_raw = fs::read_to_string(root.join("tests/fixtures/market-v2-sample.json")).unwrap();
    let mapped = svc.mapear_warframe_market_v2(&market_raw).unwrap();
    assert_eq!(mapped, 1, "Creeping Bullseye deve mapear 1:1 via gameRef");

    let detail_pt = svc
        .enciclopedia_detalhe("mod:creeping-bullseye", Some("pt-BR"))
        .unwrap();
    assert_eq!(detail_pt.name, "Olho de Boi Furtivo");
    assert_eq!(detail_pt.alt_name.as_deref(), Some("Creeping Bullseye"));
    assert!(detail_pt
        .external_ids
        .iter()
        .any(|e| e.source == "warframe_market" && e.external_id == "creeping_bullseye"));

    // Sincronização online apontando para porta fechada -> fallback limpo sem apagar catálogo
    let offline = svc
        .sincronizar_catalogo_online_com_base("http://127.0.0.1:9")
        .unwrap();
    assert!(!offline.synced);
    assert_eq!(offline.mode, "online");
    assert!(offline.status.total_items >= 1);
}

#[test]
fn usuario_db_isolation_and_owned_qty_cross_join() {
    let (_ws, svc) = setup_service("cat_isolation");
    let root = repo_root();
    let wf_json = root.join("warframe-api/src/main/resources/catalogo/warframe.json");
    let dr_json = root.join("warframe-api/src/main/resources/static/mapa-estelar-beta/dados-reais.json");
    svc.sincronizar_catalogo_local(Some(&wf_json), Some(&dr_json))
        .unwrap();

    let mut inv = Inventario::default();
    inv.pecas.insert("ash-prime:chassi".to_string(), 2);
    inv.itens_concluidos.push("ash-prime".to_string());
    inv.reliquias.insert(
        "Axi A1".to_string(),
        RelicStock {
            intacta: 3,
            excepcional: 0,
            impecavel: 0,
            radiante: 1,
        },
    );
    svc.salvar_inventario(&inv).unwrap();
    let inv_before = serde_json::to_string(&svc.obter_inventario().unwrap()).unwrap();

    // Consultas bilíngues + alternância de idioma em user_config
    let ash_pt = svc.enciclopedia_detalhe("wf:ash-prime", Some("pt-BR")).unwrap();
    assert_eq!(ash_pt.owned_qty, 1);

    let chassi_en = svc
        .enciclopedia_detalhe("part:ash-prime:chassi", Some("en"))
        .unwrap();
    assert_eq!(chassi_en.owned_qty, 2);

    let hover_relic = svc
        .enciclopedia_hover("relic:axi-a1", Some("pt-BR"))
        .unwrap();
    assert_eq!(hover_relic.owned_qty, 4);
    assert!(hover_relic.top_drops.len() <= 5);

    svc.salvar_config(&UserConfig {
        tema: "light".to_string(),
        idioma: "en".to_string(),
        preferencias: Default::default(),
    })
    .unwrap();
    let _ = svc
        .enciclopedia_buscar("Ash Prime", Some("en"), None, Some(10))
        .unwrap();
    svc.salvar_config(&UserConfig {
        tema: "dark".to_string(),
        idioma: "pt-BR".to_string(),
        preferencias: Default::default(),
    })
    .unwrap();

    let inv_after = serde_json::to_string(&svc.obter_inventario().unwrap()).unwrap();
    assert_eq!(
        inv_before, inv_after,
        "usuario.db deve permanecer byte-a-byte idêntico ao consultar a enciclopédia e trocar lang"
    );

    // Garantir que metadata JSON da ficha não foi corrompida
    assert_ne!(ash_pt.metadata, json!(null));
}
