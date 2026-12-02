use std::collections::BTreeMap;
use std::fs;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::{SystemTime, UNIX_EPOCH};

use arquivo_prime_core::{
    AppPaths, CoreService, DatabaseManager, Inventario, PecaPrimeEntrada, Raridade,
    RecompensaEntrada, RelicStock, ReliquiaEntrada, UserConfig, WarframePrimeEntrada,
    ENV_CACHE_DIR, ENV_CATALOG_DIR, ENV_CONFIG_DIR, ENV_DATA_DIR, EXPORT_FORMAT, EXPORT_VERSION,
};
use serde_json::json;

static ENV_LOCK: Mutex<()> = Mutex::new(());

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

#[test]
fn paths_resolve_and_env_overrides_work() {
    let _guard = ENV_LOCK.lock().unwrap();
    let ws = TempWorkspace::new("paths");
    let d = ws.root.join("custom_data");
    let cat = ws.root.join("custom_cat");
    let cache = ws.root.join("custom_cache");
    let cfg = ws.root.join("custom_cfg");

    std::env::set_var(ENV_DATA_DIR, &d);
    std::env::set_var(ENV_CATALOG_DIR, &cat);
    std::env::set_var(ENV_CACHE_DIR, &cache);
    std::env::set_var(ENV_CONFIG_DIR, &cfg);

    let resolved = AppPaths::resolve().expect("AppPaths::resolve falhou");
    assert_eq!(resolved.data_dir, d);
    assert_eq!(resolved.catalog_dir, cat);
    assert_eq!(resolved.cache_dir, cache);
    assert_eq!(resolved.config_dir, cfg);
    assert_eq!(resolved.usuario_db_path(), d.join("usuario.db"));
    assert_eq!(resolved.backups_dir(), d.join("backups"));
    assert_eq!(resolved.catalogo_db_path(), cat.join("catalogo.db"));
    assert_eq!(resolved.cache_db_path(), cache.join("cache.db"));

    std::env::remove_var(ENV_DATA_DIR);
    std::env::remove_var(ENV_CATALOG_DIR);
    std::env::remove_var(ENV_CACHE_DIR);
    std::env::remove_var(ENV_CONFIG_DIR);

    let default_paths = AppPaths::resolve().expect("AppPaths::resolve padrão falhou");
    assert!(default_paths
        .usuario_db_path()
        .ends_with("usuario.db"));
}

#[test]
fn db_pragmas_migrations_and_auxiliary_dbs_initialized() {
    let (_ws, svc) = setup_service("pragmas");
    let db = svc.db();

    assert_eq!(db.schema_version_usuario().unwrap(), 1);
    assert_eq!(db.schema_version_catalogo().unwrap(), 1);
    assert_eq!(db.schema_version_cache().unwrap(), 1);

    {
        let conn = db.lock_usuario().unwrap();
        let journal: String = conn
            .query_row("PRAGMA journal_mode", [], |r| r.get(0))
            .unwrap();
        assert_eq!(journal.to_ascii_lowercase(), "wal");
        let fk: i64 = conn
            .query_row("PRAGMA foreign_keys", [], |r| r.get(0))
            .unwrap();
        assert_eq!(fk, 1);
        let timeout: i64 = conn
            .query_row("PRAGMA busy_timeout", [], |r| r.get(0))
            .unwrap();
        assert_eq!(timeout, 5000);
    }

    {
        let conn = db.lock_catalogo().unwrap();
        conn.execute(
            "INSERT INTO catalog_meta (meta_key, value_text, updated_at) VALUES ('versao', '2', '2026-12-02T00:00:00Z')",
            [],
        )
        .unwrap();
        let v: String = conn
            .query_row(
                "SELECT value_text FROM catalog_meta WHERE meta_key = 'versao'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(v, "2");
    }

    {
        let conn = db.lock_cache().unwrap();
        conn.execute(
            "INSERT INTO cache_entries (namespace, cache_key, payload, fetched_at, ttl_seconds)
             VALUES ('market', 'gauss_prime_set', '{}', '2026-12-02T00:00:00Z', 300)",
            [],
        )
        .unwrap();
        let ttl: i64 = conn
            .query_row(
                "SELECT ttl_seconds FROM cache_entries WHERE namespace = 'market' AND cache_key = 'gauss_prime_set'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(ttl, 300);
    }
}

#[test]
fn crud_fks_409_ordering_trim_and_404() {
    let (_ws, svc) = setup_service("crud");

    // Create Warframe with surrounding whitespace -> trimmed
    let wf = svc
        .criar_warframe(&WarframePrimeEntrada::new("  Gauss Prime  "))
        .unwrap();
    assert_eq!(wf.nome, "Gauss Prime");

    // Duplicate Warframe -> 409 ProblemDetail
    let err_dup_wf = svc
        .criar_warframe(&WarframePrimeEntrada::new("Gauss Prime"))
        .unwrap_err();
    assert_eq!(err_dup_wf.status_code(), 409);
    let pd_409 = serde_json::to_value(&err_dup_wf).unwrap();
    assert_eq!(pd_409["status"], 409);
    assert_eq!(
        pd_409["detail"],
        "Já existe um registro com esses dados ou o registro está vinculado a outro."
    );

    let wf2 = svc
        .criar_warframe(&WarframePrimeEntrada::new("Wisp Prime"))
        .unwrap();
    let lista_wf = svc.listar_warframes().unwrap();
    assert_eq!(lista_wf.len(), 2);
    assert!(lista_wf[0].id < lista_wf[1].id);

    // 404 exact resource messages
    let err_404_wf = svc.buscar_warframe(999_999).unwrap_err();
    assert_eq!(err_404_wf.status_code(), 404);
    assert_eq!(
        serde_json::to_value(&err_404_wf).unwrap(),
        json!({ "status": 404, "detail": "Warframe Prime com ID 999999 não encontrado." })
    );

    // Peça with nonexistent warframeId -> 404
    let err_peca_wf = svc
        .criar_peca(&PecaPrimeEntrada::new("Sistemas", 999_999))
        .unwrap_err();
    assert_eq!(err_peca_wf.status_code(), 404);

    let peca1 = svc
        .criar_peca(&PecaPrimeEntrada::new("  Sistemas  ", wf.id))
        .unwrap();
    assert_eq!(peca1.nome, "Sistemas");
    assert_eq!(peca1.warframe_id, wf.id);
    assert_eq!(peca1.warframe_nome, "Gauss Prime");

    let peca2 = svc
        .criar_peca(&PecaPrimeEntrada::new("Chassi", wf2.id))
        .unwrap();

    // Duplicate (warframe_id, nome) -> 409
    assert_eq!(
        svc.criar_peca(&PecaPrimeEntrada::new("Sistemas", wf.id))
            .unwrap_err()
            .status_code(),
        409
    );

    // Filter pecas by warframe_id
    let pecas_wf1 = svc.listar_pecas(Some(wf.id)).unwrap();
    assert_eq!(pecas_wf1.len(), 1);
    assert_eq!(pecas_wf1[0].id, peca1.id);
    assert_eq!(svc.listar_pecas(None).unwrap().len(), 2);

    // Delete Warframe with Peça -> 409
    assert_eq!(svc.excluir_warframe(wf.id).unwrap_err().status_code(), 409);

    // Relíquia CRUD + trim + dup
    let rel1 = svc
        .criar_reliquia(&ReliquiaEntrada::new("  Neo G8  "))
        .unwrap();
    assert_eq!(rel1.codigo, "Neo G8");
    let rel2 = svc
        .criar_reliquia(&ReliquiaEntrada::new("Axi B9"))
        .unwrap();
    assert_eq!(
        svc.criar_reliquia(&ReliquiaEntrada::new("Neo G8"))
            .unwrap_err()
            .status_code(),
        409
    );

    // Recompensas + ordering (chance_percentual DESC, id ASC)
    let rec1 = svc
        .criar_recompensa(&RecompensaEntrada::new(peca1.id, rel1.id, Raridade::Rara, 10.0))
        .unwrap();
    let rec2 = svc
        .criar_recompensa(&RecompensaEntrada::new(
            peca1.id,
            rel2.id,
            Raridade::Comum,
            25.33,
        ))
        .unwrap();
    let rec3 = svc
        .criar_recompensa(&RecompensaEntrada::new(
            peca2.id,
            rel1.id,
            Raridade::Incomum,
            25.33,
        ))
        .unwrap();

    // Duplicate (peca_id, reliquia_id) -> 409
    assert_eq!(
        svc.criar_recompensa(&RecompensaEntrada::new(
            peca1.id,
            rel1.id,
            Raridade::Comum,
            11.0
        ))
        .unwrap_err()
        .status_code(),
        409
    );

    let all_recs = svc.listar_recompensas(None).unwrap();
    assert_eq!(all_recs.len(), 3);
    assert_eq!(all_recs[0].id, rec2.id); // 25.33, id < rec3.id
    assert_eq!(all_recs[1].id, rec3.id); // 25.33, higher id
    assert_eq!(all_recs[2].id, rec1.id); // 10.0

    let peca1_recs = svc.listar_recompensas(Some(peca1.id)).unwrap();
    assert_eq!(peca1_recs.len(), 2);
    assert_eq!(peca1_recs[0].id, rec2.id);
    assert_eq!(peca1_recs[1].id, rec1.id);

    // Delete Peça/Relíquia with Recompensa -> 409
    assert_eq!(svc.excluir_peca(peca1.id).unwrap_err().status_code(), 409);
    assert_eq!(svc.excluir_reliquia(rel1.id).unwrap_err().status_code(), 409);

    // Update & Delete in reverse order
    let wf_upd = svc
        .atualizar_warframe(wf.id, &WarframePrimeEntrada::new(" Gauss Prime v2 "))
        .unwrap();
    assert_eq!(wf_upd.nome, "Gauss Prime v2");

    let rec1_upd = svc
        .atualizar_recompensa(
            rec1.id,
            &RecompensaEntrada::new(peca1.id, rel1.id, Raridade::Incomum, 20.0),
        )
        .unwrap();
    assert_eq!(rec1_upd.raridade, Raridade::Incomum);
    assert_eq!(rec1_upd.chance_percentual, 20.0);

    svc.excluir_recompensa(rec1.id).unwrap();
    svc.excluir_recompensa(rec2.id).unwrap();
    svc.excluir_recompensa(rec3.id).unwrap();
    assert_eq!(
        svc.buscar_recompensa(rec1.id).unwrap_err().status_code(),
        404
    );

    svc.excluir_peca(peca1.id).unwrap();
    svc.excluir_peca(peca2.id).unwrap();
    assert_eq!(svc.buscar_peca(peca1.id).unwrap_err().status_code(), 404);

    svc.excluir_reliquia(rel1.id).unwrap();
    svc.excluir_reliquia(rel2.id).unwrap();
    assert_eq!(
        svc.buscar_reliquia(rel1.id).unwrap_err().status_code(),
        404
    );

    svc.excluir_warframe(wf.id).unwrap();
    svc.excluir_warframe(wf2.id).unwrap();
}

#[test]
fn validation_400_problem_detail_matches_phase0_contract() {
    let (_ws, svc) = setup_service("validation");

    // Warframe empty & >100
    let err_wf_empty = svc
        .criar_warframe(&WarframePrimeEntrada::new("   "))
        .unwrap_err();
    let v = serde_json::to_value(&err_wf_empty).unwrap();
    assert_eq!(v["status"], 400);
    assert_eq!(v["detail"], "Confira os campos enviados.");
    assert!(!v["campos"]["nome"].as_str().unwrap().is_empty());

    let long_101 = "a".repeat(101);
    assert_eq!(
        svc.criar_warframe(&WarframePrimeEntrada::new(long_101))
            .unwrap_err()
            .status_code(),
        400
    );

    // Peca invalid name + negative warframeId + >120
    let err_peca = svc
        .criar_peca(&PecaPrimeEntrada::new("", -1))
        .unwrap_err();
    let vp = serde_json::to_value(&err_peca).unwrap();
    assert_eq!(vp["status"], 400);
    assert!(vp["campos"]["nome"].is_string());
    assert!(vp["campos"]["warframeId"].is_string());

    let long_121 = "b".repeat(121);
    assert_eq!(
        svc.criar_peca(&PecaPrimeEntrada::new(long_121, 1))
            .unwrap_err()
            .status_code(),
        400
    );

    // Reliquia empty & >40
    assert_eq!(
        svc.criar_reliquia(&ReliquiaEntrada::new(" "))
            .unwrap_err()
            .status_code(),
        400
    );
    let long_41 = "c".repeat(41);
    assert_eq!(
        svc.criar_reliquia(&ReliquiaEntrada::new(long_41))
            .unwrap_err()
            .status_code(),
        400
    );

    // Recompensa: 0, >100, >2 decimals, raridade None
    for chance in [0.0, -1.5, 100.01, 12.345] {
        let err = svc
            .criar_recompensa(&RecompensaEntrada::new(1, 1, Raridade::Rara, chance))
            .unwrap_err();
        let vr = serde_json::to_value(&err).unwrap();
        assert_eq!(vr["status"], 400);
        assert!(vr["campos"]["chancePercentual"].is_string());
    }

    let err_no_rar = svc
        .criar_recompensa(&RecompensaEntrada {
            peca_id: Some(1),
            reliquia_id: Some(1),
            raridade: None,
            chance_percentual: Some(10.0),
        })
        .unwrap_err();
    let vnr = serde_json::to_value(&err_no_rar).unwrap();
    assert_eq!(vnr["status"], 400);
    assert!(vnr["campos"]["raridade"].is_string());
}

#[test]
fn backup_rotation_10_and_restore_work() {
    let (_ws, svc) = setup_service("backup");

    let wf = svc
        .criar_warframe(&WarframePrimeEntrada::new("Mesa Prime"))
        .unwrap();
    let mut inv = Inventario::default();
    inv.pecas.insert("mesa-prime-blueprint".into(), 2);
    svc.salvar_inventario(&inv).unwrap();

    // Create 13 backups -> rotation keeps 10
    let mut created_paths = Vec::new();
    for _ in 0..13 {
        created_paths.push(svc.criar_backup_usuario().unwrap());
    }
    let backups = svc.listar_backups_usuario().unwrap();
    assert_eq!(backups.len(), 10);
    let latest_backup = backups.last().unwrap().clone();

    // Mutate DB after backup
    svc.excluir_warframe(wf.id).unwrap();
    let mut empty_inv = Inventario::default();
    empty_inv.pecas.insert("outro-item".into(), 9);
    svc.salvar_inventario(&empty_inv).unwrap();
    assert!(svc.listar_warframes().unwrap().is_empty());

    // Restore latest backup and verify Mesa Prime + original inventory returned
    svc.restaurar_backup_usuario(&latest_backup).unwrap();
    let wfs = svc.listar_warframes().unwrap();
    assert_eq!(wfs.len(), 1);
    assert_eq!(wfs[0].nome, "Mesa Prime");
    let restored_inv = svc.obter_inventario().unwrap();
    assert_eq!(restored_inv.pecas.get("mesa-prime-blueprint"), Some(&2));
    assert_eq!(restored_inv.pecas.get("outro-item"), None);
}

#[test]
fn persistence_across_reopen() {
    let ws = TempWorkspace::new("reopen");
    let paths = ws.paths();

    {
        let db = Arc::new(DatabaseManager::open(paths.clone()).unwrap());
        let svc = CoreService::new(db);
        svc.criar_warframe(&WarframePrimeEntrada::new("Volt Prime"))
            .unwrap();

        let mut inv = Inventario::default();
        inv.pecas.insert("volt-prime-chassis".into(), 3);
        inv.itens_concluidos.push("volt-prime".into());
        inv.reliquias.insert(
            "Axi V8".into(),
            RelicStock {
                intacta: 1,
                excepcional: 0,
                impecavel: 0,
                radiante: 2,
            },
        );
        svc.salvar_inventario(&inv).unwrap();

        let mut prefs = BTreeMap::new();
        prefs.insert("ocultarMasterizados".into(), json!(true));
        svc.salvar_config(&UserConfig {
            tema: "light".into(),
            idioma: "en".into(),
            preferencias: prefs,
        })
        .unwrap();
    }

    // Reopen fresh DatabaseManager on same paths
    let db2 = Arc::new(DatabaseManager::open(paths).unwrap());
    let svc2 = CoreService::new(db2);

    let wfs = svc2.listar_warframes().unwrap();
    assert_eq!(wfs.len(), 1);
    assert_eq!(wfs[0].nome, "Volt Prime");

    let inv2 = svc2.obter_inventario().unwrap();
    assert_eq!(inv2.pecas.get("volt-prime-chassis"), Some(&3));
    assert_eq!(inv2.itens_concluidos, vec!["volt-prime".to_string()]);
    assert_eq!(
        inv2.reliquias.get("Axi V8").map(|r| r.radiante),
        Some(2)
    );

    let cfg2 = svc2.obter_config().unwrap();
    assert_eq!(cfg2.tema, "light");
    assert_eq!(cfg2.idioma, "en");
    assert_eq!(
        cfg2.preferencias.get("ocultarMasterizados"),
        Some(&json!(true))
    );
}

#[test]
fn export_import_and_idempotent_browser_migration() {
    let (ws, svc) = setup_service("migration");

    let payload = json!({
        "inventarioV1": {
            "formato": EXPORT_FORMAT,
            "versao": EXPORT_VERSION,
            "pecas": {
                "gauss-prime-blueprint": 2,
                "gauss-prime-chassis": 1
            },
            "itensConcluidos": ["wisp-prime"],
            "reliquias": {
                "Neo G8": { "intacta": 4, "excepcional": 0, "impecavel": 1, "radiante": 2 }
            }
        },
        "legadoPecasV1": ["volt-prime-systems", "gauss-prime-blueprint"]
    });
    let raw_payload = serde_json::to_string_pretty(&payload).unwrap();

    // First migration
    let res1 = svc.migrar_navegador(&raw_payload).unwrap();
    assert!(res1.migrated);
    assert!(!res1.already_migrated);
    assert_eq!(res1.counts.total_pecas_entrada, 3);
    assert_eq!(res1.counts.soma_quantidades_pecas, 4);
    assert_eq!(res1.counts.total_itens_concluidos_entrada, 1);
    assert_eq!(res1.counts.total_reliquias_entrada, 1);
    assert_eq!(res1.counts.soma_quantidades_reliquias, 7);
    assert_eq!(res1.counts.total_pecas_gravadas, 3);
    assert_eq!(res1.counts.soma_quantidades_pecas_gravadas, 4);
    assert_eq!(res1.counts.total_itens_concluidos_gravados, 1);
    assert_eq!(res1.counts.total_reliquias_gravadas, 1);
    assert_eq!(res1.counts.soma_quantidades_reliquias_gravadas, 7);

    // Pre-migration JSON backup file exists with exact raw payload
    let backup_file = PathBuf::from(res1.backup_path.as_ref().unwrap());
    assert!(backup_file.is_file());
    assert!(backup_file
        .file_name()
        .unwrap()
        .to_str()
        .unwrap()
        .starts_with("pre-migracao-localstorage-"));
    assert_eq!(fs::read_to_string(&backup_file).unwrap(), raw_payload);

    // Second migration (compact formatting) -> idempotent, no duplication
    let raw_compact = serde_json::to_string(&payload).unwrap();
    let res2 = svc.migrar_navegador(&raw_compact).unwrap();
    assert!(!res2.migrated);
    assert!(res2.already_migrated);
    assert_eq!(res2.fingerprint, res1.fingerprint);

    let inv = svc.obter_inventario().unwrap();
    assert_eq!(inv.pecas.get("gauss-prime-blueprint"), Some(&2));
    assert_eq!(inv.pecas.get("volt-prime-systems"), Some(&1));

    // Export v1 and re-import (validation + backup)
    let exported = svc.exportar_inventario().unwrap();
    assert_eq!(exported.formato, EXPORT_FORMAT);
    assert_eq!(exported.versao, EXPORT_VERSION);
    let export_json = serde_json::to_string(&exported).unwrap();

    // Invalid import -> 400
    assert_eq!(
        svc.importar_inventario("{\"formato\":\"errado\",\"versao\":99}")
            .unwrap_err()
            .status_code(),
        400
    );

    let imported = svc.importar_inventario(&export_json).unwrap();
    assert!(imported.backup_path.is_some());
    assert_eq!(imported.inventario.pecas, inv.pecas);
    assert!(ws.paths().backups_dir().exists());

    // Direct legacy array migration also works idempotently
    let legacy_arr = r#"["ash-prime-blueprint", "gauss-prime-blueprint"]"#;
    let leg1 = svc.migrar_navegador(legacy_arr).unwrap();
    assert!(leg1.migrated);
    assert!(!leg1.already_migrated);
    let leg2 = svc.migrar_navegador(legacy_arr).unwrap();
    assert!(!leg2.migrated);
    assert!(leg2.already_migrated);

    // Combined payload with "inventario" + "pecasLegado"
    let combined_leg = json!({
        "inventario": {
            "pecas": { "loki-prime-chassis": 3 },
            "itensConcluidos": ["loki-prime"],
            "reliquias": { "Axi L4": { "intacta": 1, "excepcional": 0, "impecavel": 0, "radiante": 2 } }
        },
        "pecasLegado": ["nyx-prime-systems"]
    });
    let comb_res = svc
        .migrar_navegador(&serde_json::to_string(&combined_leg).unwrap())
        .unwrap();
    assert!(comb_res.migrated);
    assert!(!comb_res.already_migrated);

    let inv_after_legacy = svc.obter_inventario().unwrap();
    assert_eq!(inv_after_legacy.pecas.get("ash-prime-blueprint"), Some(&1));
    assert_eq!(inv_after_legacy.pecas.get("loki-prime-chassis"), Some(&3));
    assert_eq!(inv_after_legacy.pecas.get("nyx-prime-systems"), Some(&1));
    // Existing quantity 2 was preserved (max(2, 1) == 2), never overwritten or doubled
    assert_eq!(inv_after_legacy.pecas.get("gauss-prime-blueprint"), Some(&2));
}
