use std::collections::{BTreeMap, BTreeSet, HashMap, HashSet};
use std::io::Cursor;
use std::path::{Path, PathBuf};
use std::time::Duration;

use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};

use crate::catalog_domain::{
    sanitize_json_control_chars, slugify, strip_diacritics_and_lower, LANG_EN, LANG_PT_BR,
};
use crate::domain::ApiError;

pub const PUBLIC_EXPORT_BASE_URL: &str = "http://content.warframe.com/PublicExport";

#[derive(Debug, Clone)]
struct StagedItem {
    canonical_id: String,
    kind: String,
    subkind: Option<String>,
    rarity: Option<String>,
    mastery_req: i64,
    ducats: Option<i64>,
    vaulted: Option<bool>,
    craftable: bool,
    icon_asset: Option<String>,
    metadata: Value,
    name_pt: String,
    short_desc_pt: Option<String>,
    effect_template_pt: Option<String>,
    name_en: String,
    short_desc_en: Option<String>,
    effect_template_en: Option<String>,
    extra_search_terms: BTreeSet<String>,
}

impl StagedItem {
    fn new(canonical_id: String, kind: String, name_pt: String, name_en: String) -> Self {
        Self {
            canonical_id,
            kind,
            subkind: None,
            rarity: None,
            mastery_req: 0,
            ducats: None,
            vaulted: None,
            craftable: false,
            icon_asset: None,
            metadata: json!({}),
            name_pt,
            short_desc_pt: None,
            effect_template_pt: None,
            name_en,
            short_desc_en: None,
            effect_template_en: None,
            extra_search_terms: BTreeSet::new(),
        }
    }

    fn search_text_for(&self, lang: &str) -> String {
        let mut parts: Vec<&str> = Vec::new();
        if lang == LANG_EN {
            parts.push(&self.name_en);
            if self.name_pt != self.name_en {
                parts.push(&self.name_pt);
            }
        } else {
            parts.push(&self.name_pt);
            if self.name_en != self.name_pt {
                parts.push(&self.name_en);
            }
        }
        if let Some(sub) = &self.subkind {
            parts.push(sub);
        }
        if let Some(rar) = &self.rarity {
            parts.push(rar);
        }
        if let Some(desc) = &self.short_desc_pt {
            parts.push(desc);
        }
        if let Some(desc) = &self.short_desc_en {
            parts.push(desc);
        }
        if let Some(eff) = &self.effect_template_pt {
            parts.push(eff);
        }
        if let Some(eff) = &self.effect_template_en {
            parts.push(eff);
        }
        let kind_aliases = match self.kind.as_str() {
            "warframe" => "warframe warframes",
            "weapon" => "weapon arma armas",
            "companion" => "companion companheiro companheiros sentinela",
            "part" => "part peca peça diagrama blueprint",
            "mod" => "mod mods melhoria",
            "arcane" => "arcane arcano arcanos",
            "relic" => "relic reliquia relíquias void",
            "resource" => "resource recurso recursos material",
            "node" => "node no nó mapa missao missão planeta",
            "enemy" => "enemy inimigo inimigos",
            "gear" => "gear equipamento equipamentos",
            _ => "",
        };
        if !kind_aliases.is_empty() {
            parts.push(kind_aliases);
        }
        for term in &self.extra_search_terms {
            parts.push(term);
        }
        parts.join(" ")
    }
}

#[derive(Debug, Clone)]
struct StagedRecipe {
    result_id: String,
    build_price: i64,
    build_time_sec: i64,
    result_qty: u32,
    ingredients: BTreeMap<String, u32>,
}

#[derive(Debug, Clone)]
struct StagedRelicReward {
    relic_id: String,
    reward_id: String,
    rarity: String,
    chances: [f64; 4],
}

#[derive(Debug, Clone)]
struct StagedDropSource {
    item_id: String,
    source_type: String,
    source_id: String,
    source_label: String,
    rotation: Option<String>,
    rarity: Option<String>,
    chance: Option<f64>,
    map_hash: Option<String>,
}

#[derive(Default)]
struct CatalogStaging {
    items: BTreeMap<String, StagedItem>,
    external_ids: BTreeMap<(String, String), String>,
    recipes: BTreeMap<String, StagedRecipe>,
    relic_rewards: BTreeMap<(String, String), StagedRelicReward>,
    drop_sources: Vec<StagedDropSource>,
    drop_dedup: HashSet<String>,
    sources_used: BTreeSet<String>,
}

impl CatalogStaging {
    fn upsert_item(&mut self, item: StagedItem) {
        let id = item.canonical_id.clone();
        if let Some(existing) = self.items.get_mut(&id) {
            if existing.subkind.is_none() {
                existing.subkind = item.subkind;
            }
            if existing.rarity.is_none() {
                existing.rarity = item.rarity;
            }
            if existing.mastery_req == 0 && item.mastery_req > 0 {
                existing.mastery_req = item.mastery_req;
            }
            if existing.ducats.is_none() {
                existing.ducats = item.ducats;
            }
            if existing.vaulted.is_none() {
                existing.vaulted = item.vaulted;
            }
            existing.craftable = existing.craftable || item.craftable;
            if existing.icon_asset.is_none() {
                existing.icon_asset = item.icon_asset;
            }
            if existing.short_desc_pt.is_none() {
                existing.short_desc_pt = item.short_desc_pt;
            }
            if existing.short_desc_en.is_none() {
                existing.short_desc_en = item.short_desc_en;
            }
            if existing.effect_template_pt.is_none() {
                existing.effect_template_pt = item.effect_template_pt;
            }
            if existing.effect_template_en.is_none() {
                existing.effect_template_en = item.effect_template_en;
            }
            if let (Some(dst), Some(src)) = (
                existing.metadata.as_object_mut(),
                item.metadata.as_object(),
            ) {
                for (k, v) in src {
                    dst.entry(k.clone()).or_insert_with(|| v.clone());
                }
            }
            existing
                .extra_search_terms
                .extend(item.extra_search_terms);
        } else {
            self.items.insert(id, item);
        }
    }

    fn add_external_id(&mut self, source: &str, external_id: &str, canonical_id: &str) {
        let ext = external_id.trim();
        if ext.is_empty() {
            return;
        }
        self.external_ids
            .entry((source.to_string(), ext.to_string()))
            .or_insert_with(|| canonical_id.to_string());
    }

    fn add_drop_source(&mut self, drop: StagedDropSource) {
        let key = format!(
            "{}|{}|{}|{}|{}",
            drop.item_id,
            drop.source_type,
            drop.source_id,
            drop.rotation.as_deref().unwrap_or(""),
            drop.source_label
        );
        if self.drop_dedup.insert(key) {
            self.drop_sources.push(drop);
        }
    }

    fn add_recipe_ingredient(&mut self, result_id: &str, ingredient_id: &str, qty: u32) {
        if qty == 0 || result_id == ingredient_id {
            return;
        }
        let recipe = self
            .recipes
            .entry(result_id.to_string())
            .or_insert_with(|| StagedRecipe {
                result_id: result_id.to_string(),
                build_price: 0,
                build_time_sec: 0,
                result_qty: 1,
                ingredients: BTreeMap::new(),
            });
        let entry = recipe
            .ingredients
            .entry(ingredient_id.to_string())
            .or_insert(0);
        *entry = (*entry).max(qty);
    }

    fn find_by_external_id(&self, source: &str, external_id: &str) -> Option<String> {
        self.external_ids
            .get(&(source.to_string(), external_id.to_string()))
            .cloned()
    }

    fn find_by_kind_and_name(&self, kind: &str, name: &str) -> Option<String> {
        let target = strip_diacritics_and_lower(name.trim());
        self.items.values().find_map(|item| {
            if item.kind == kind
                && (strip_diacritics_and_lower(&item.name_en) == target
                    || strip_diacritics_and_lower(&item.name_pt) == target)
            {
                Some(item.canonical_id.clone())
            } else {
                None
            }
        })
    }

    /// Gera um `canonical_id` único garantido sem colisão com outros `uniqueName`.
    fn alloc_unique_id(
        &self,
        prefix: &str,
        name: &str,
        unique_name: Option<&str>,
    ) -> String {
        let base = format!("{prefix}:{}", slugify(name));
        if !self.items.contains_key(&base) {
            return base;
        }
        if let Some(u) = unique_name {
            let suffix = short_hash_6(u);
            let candidate = format!("{base}-{suffix}");
            if !self.items.contains_key(&candidate) {
                return candidate;
            }
        }
        let mut idx = 2usize;
        loop {
            let candidate = format!("{base}-{idx}");
            if !self.items.contains_key(&candidate) {
                return candidate;
            }
            idx += 1;
        }
    }
}

#[derive(Debug, Clone)]
pub struct LocalSyncStats {
    pub total_items: usize,
    pub total_recipes: usize,
    pub total_relic_rewards: usize,
    pub total_drop_sources: usize,
}

pub fn resolve_default_warframe_json() -> Option<PathBuf> {
    for env_key in ["ARQUIVO_PRIME_CATALOGO_ARQUIVO", "WARFRAME_CATALOGO_ARQUIVO"] {
        if let Some(val) = std::env::var_os(env_key) {
            let p = PathBuf::from(val);
            if p.is_file() {
                return Some(p);
            }
        }
    }
    let candidates = [
        "warframe-api/src/main/resources/catalogo/warframe.json",
        "../warframe-api/src/main/resources/catalogo/warframe.json",
        "../../warframe-api/src/main/resources/catalogo/warframe.json",
        "../../../warframe-api/src/main/resources/catalogo/warframe.json",
    ];
    for rel in candidates {
        let p = PathBuf::from(rel);
        if p.is_file() {
            return Some(p);
        }
    }
    let manifest_rel = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../../warframe-api/src/main/resources/catalogo/warframe.json");
    if manifest_rel.is_file() {
        return Some(manifest_rel);
    }
    None
}

pub fn resolve_default_dados_reais_json() -> Option<PathBuf> {
    if let Some(val) = std::env::var_os("ARQUIVO_PRIME_DADOS_REAIS_ARQUIVO") {
        let p = PathBuf::from(val);
        if p.is_file() {
            return Some(p);
        }
    }
    if let Some(static_dir) = std::env::var_os("ARQUIVO_PRIME_STATIC_DIR") {
        let p = PathBuf::from(static_dir).join("mapa-estelar-beta/dados-reais.json");
        if p.is_file() {
            return Some(p);
        }
    }
    let candidates = [
        "warframe-api/src/main/resources/static/mapa-estelar-beta/dados-reais.json",
        "../warframe-api/src/main/resources/static/mapa-estelar-beta/dados-reais.json",
        "../../warframe-api/src/main/resources/static/mapa-estelar-beta/dados-reais.json",
        "../../../warframe-api/src/main/resources/static/mapa-estelar-beta/dados-reais.json",
    ];
    for rel in candidates {
        let p = PathBuf::from(rel);
        if p.is_file() {
            return Some(p);
        }
    }
    let manifest_rel = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../../warframe-api/src/main/resources/static/mapa-estelar-beta/dados-reais.json");
    if manifest_rel.is_file() {
        return Some(manifest_rel);
    }
    None
}

/// Importa o catálogo local (`warframe.json`, `dados-reais.json` e fixtures opcionais)
/// para `catalogo.db` em uma única transação atômica com zero colisões de `canonical_id`.
pub fn importar_catalogo_local(
    conn: &mut Connection,
    warframe_json_path: Option<&Path>,
    dados_reais_path: Option<&Path>,
    extra_fixtures: &[&Path],
) -> Result<LocalSyncStats, ApiError> {
    let wf_path = warframe_json_path
        .map(PathBuf::from)
        .or_else(resolve_default_warframe_json);
    let dr_path = dados_reais_path
        .map(PathBuf::from)
        .or_else(resolve_default_dados_reais_json);

    if wf_path.is_none() && dr_path.is_none() && extra_fixtures.is_empty() {
        return Err(ApiError::interno(
            "Nenhum arquivo de catálogo local encontrado (warframe.json ou dados-reais.json).",
        ));
    }

    let mut staging = CatalogStaging::default();

    let mut node_lookup: HashMap<(String, String), (String, String)> = HashMap::new();
    let mut region_open_world_hash: HashMap<String, String> = HashMap::new();

    if let Some(ref p) = dr_path {
        let raw = std::fs::read_to_string(p)?;
        let clean = sanitize_json_control_chars(&raw);
        let dados_val: Value = serde_json::from_str(&clean)?;
        ingest_dados_reais(
            &dados_val,
            &mut staging,
            &mut node_lookup,
            &mut region_open_world_hash,
        );
        staging
            .sources_used
            .insert("Digital Extremes (ExportRegions / Drop Tables)".to_string());
    }

    if let Some(ref p) = wf_path {
        let raw = std::fs::read_to_string(p)?;
        let clean = sanitize_json_control_chars(&raw);
        let wf_val: Value = serde_json::from_str(&clean)?;
        ingest_warframe_json(&wf_val, &mut staging, &node_lookup, &region_open_world_hash);
        staging
            .sources_used
            .insert("Arquivo Prime Snapshot (warframe.json)".to_string());
    }

    for &fixture_path in extra_fixtures {
        let raw = std::fs::read_to_string(fixture_path)?;
        let clean = sanitize_json_control_chars(&raw);
        let val: Value = serde_json::from_str(&clean)?;
        ingest_fixture_auto(&val, &raw, &mut staging);
    }

    write_staging_atomically(conn, &staging)
}

fn write_staging_atomically(
    conn: &mut Connection,
    staging: &CatalogStaging,
) -> Result<LocalSyncStats, ApiError> {
    let now = Utc::now().to_rfc3339();
    let tx = conn.transaction()?;

    tx.execute_batch(
        "DELETE FROM item_drop_sources;
         DELETE FROM relic_rewards;
         DELETE FROM recipe_ingredients;
         DELETE FROM recipes;
         DELETE FROM items_fts;
         DELETE FROM item_translations;
         DELETE FROM item_external_ids;
         DELETE FROM canonical_items;",
    )?;

    {
        let mut stmt_item = tx.prepare(
            "INSERT INTO canonical_items
                (canonical_id, kind, subkind, rarity, mastery_req, ducats, vaulted, craftable, icon_asset, metadata_json)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
        )?;
        let mut stmt_tr = tx.prepare(
            "INSERT INTO item_translations (canonical_id, lang, name, short_desc, effect_template)
             VALUES (?1, ?2, ?3, ?4, ?5)",
        )?;
        let mut stmt_fts = tx.prepare(
            "INSERT INTO items_fts (canonical_id, lang, kind, search_text)
             VALUES (?1, ?2, ?3, ?4)",
        )?;

        for item in staging.items.values() {
            let vaulted_int: Option<i64> = item.vaulted.map(|b| if b { 1 } else { 0 });
            let craftable_int: i64 = if item.craftable { 1 } else { 0 };
            let meta_str = serde_json::to_string(&item.metadata)?;
            stmt_item.execute(params![
                item.canonical_id,
                item.kind,
                item.subkind,
                item.rarity,
                item.mastery_req,
                item.ducats,
                vaulted_int,
                craftable_int,
                item.icon_asset,
                meta_str
            ])?;

            stmt_tr.execute(params![
                item.canonical_id,
                LANG_PT_BR,
                item.name_pt,
                item.short_desc_pt,
                item.effect_template_pt
            ])?;
            stmt_tr.execute(params![
                item.canonical_id,
                LANG_EN,
                item.name_en,
                item.short_desc_en,
                item.effect_template_en
            ])?;

            stmt_fts.execute(params![
                item.canonical_id,
                LANG_PT_BR,
                item.kind,
                item.search_text_for(LANG_PT_BR)
            ])?;
            stmt_fts.execute(params![
                item.canonical_id,
                LANG_EN,
                item.kind,
                item.search_text_for(LANG_EN)
            ])?;
        }
    }

    {
        let mut stmt_ext = tx.prepare(
            "INSERT OR IGNORE INTO item_external_ids (canonical_id, source, external_id)
             VALUES (?1, ?2, ?3)",
        )?;
        for ((source, external_id), canonical_id) in &staging.external_ids {
            if staging.items.contains_key(canonical_id) {
                stmt_ext.execute(params![canonical_id, source, external_id])?;
            }
        }
    }

    {
        let mut stmt_rec = tx.prepare(
            "INSERT INTO recipes (result_id, build_price, build_time_sec, result_qty)
             VALUES (?1, ?2, ?3, ?4)",
        )?;
        let mut stmt_ing = tx.prepare(
            "INSERT OR IGNORE INTO recipe_ingredients (recipe_id, ingredient_id, quantity)
             VALUES (?1, ?2, ?3)",
        )?;
        for recipe in staging.recipes.values() {
            if !staging.items.contains_key(&recipe.result_id) {
                continue;
            }
            stmt_rec.execute(params![
                recipe.result_id,
                recipe.build_price,
                recipe.build_time_sec,
                recipe.result_qty
            ])?;
            for (ing_id, qty) in &recipe.ingredients {
                if staging.items.contains_key(ing_id) {
                    stmt_ing.execute(params![recipe.result_id, ing_id, qty])?;
                }
            }
        }
    }

    {
        let mut stmt_rel = tx.prepare(
            "INSERT OR REPLACE INTO relic_rewards
                (relic_id, reward_id, rarity, chance_intact, chance_exceptional, chance_flawless, chance_radiant)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        )?;
        for rw in staging.relic_rewards.values() {
            if staging.items.contains_key(&rw.relic_id)
                && staging.items.contains_key(&rw.reward_id)
            {
                stmt_rel.execute(params![
                    rw.relic_id,
                    rw.reward_id,
                    rw.rarity,
                    rw.chances[0],
                    rw.chances[1],
                    rw.chances[2],
                    rw.chances[3]
                ])?;
            }
        }
    }

    let mut drop_count = 0usize;
    {
        let mut stmt_drop = tx.prepare(
            "INSERT INTO item_drop_sources
                (item_id, source_type, source_id, source_label, rotation, rarity, chance, map_hash)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
        )?;
        for drop in &staging.drop_sources {
            if staging.items.contains_key(&drop.item_id) {
                stmt_drop.execute(params![
                    drop.item_id,
                    drop.source_type,
                    drop.source_id,
                    drop.source_label,
                    drop.rotation,
                    drop.rarity,
                    drop.chance,
                    drop.map_hash
                ])?;
                drop_count += 1;
            }
        }
    }

    let sources_json = serde_json::to_string(&staging.sources_used.iter().collect::<Vec<_>>())?;
    let langs_json = serde_json::to_string(&vec![LANG_PT_BR, LANG_EN])?;
    for (k, v) in [
        ("last_synced_at", now.clone()),
        ("sources", sources_json),
        ("languages", langs_json),
    ] {
        tx.execute(
            "INSERT INTO catalog_meta (meta_key, value_text, updated_at)
             VALUES (?1, ?2, ?3)
             ON CONFLICT(meta_key) DO UPDATE SET value_text = excluded.value_text, updated_at = excluded.updated_at",
            params![k, v, now],
        )?;
    }

    tx.commit()?;

    Ok(LocalSyncStats {
        total_items: staging.items.len(),
        total_recipes: staging.recipes.len(),
        total_relic_rewards: staging.relic_rewards.len(),
        total_drop_sources: drop_count,
    })
}

fn ingest_warframe_json(
    wf_val: &Value,
    staging: &mut CatalogStaging,
    node_lookup: &HashMap<(String, String), (String, String)>,
    region_open_world_hash: &HashMap<String, String>,
) {
    let active_resurgence: HashSet<String> = wf_val
        .get("rotacao")
        .and_then(|r| r.get("reliquias"))
        .and_then(Value::as_array)
        .map(|arr| {
            arr.iter()
                .filter_map(Value::as_str)
                .map(str::to_string)
                .collect()
        })
        .unwrap_or_default();

    let mut item_id_to_canonical: HashMap<String, String> = HashMap::new();
    let mut part_id_to_item_canonical: HashMap<String, String> = HashMap::new();

    if let Some(itens) = wf_val.get("itens").and_then(Value::as_array) {
        for item in itens {
            let Some(id) = item.get("id").and_then(Value::as_str) else {
                continue;
            };
            let nome = item
                .get("nome")
                .and_then(Value::as_str)
                .unwrap_or(id)
                .trim();
            let tipo = item.get("tipo").and_then(Value::as_str).unwrap_or("arma");
            let (kind, prefix) = match tipo {
                "warframe" => ("warframe", "wf"),
                "companheiro" => ("companion", "comp"),
                _ => ("weapon", "wpn"),
            };
            let canonical_id = format!("{prefix}:{id}");
            item_id_to_canonical.insert(id.to_string(), canonical_id.clone());

            let categoria = item.get("categoria").and_then(Value::as_str).map(str::trim);
            let variante = item.get("variante").and_then(Value::as_str).map(str::trim);
            let is_prime = variante == Some("prime");
            let pecas = item.get("pecas").and_then(Value::as_array);
            let reqs = item.get("requisitos").and_then(Value::as_array);
            let craftable = pecas.is_some_and(|a| !a.is_empty())
                || reqs.is_some_and(|a| !a.is_empty());

            let mut staged = StagedItem::new(
                canonical_id.clone(),
                kind.to_string(),
                nome.to_string(),
                nome.to_string(),
            );
            staged.subkind = categoria.map(str::to_string);
            staged.rarity = if is_prime {
                Some("primed".to_string())
            } else {
                None
            };
            staged.vaulted = if is_prime { Some(true) } else { Some(false) };
            staged.craftable = craftable;
            staged.icon_asset = item
                .get("imagem")
                .and_then(Value::as_str)
                .map(str::to_string);
            staged.short_desc_pt = Some(format!(
                "{}{}",
                kind_label_pt(kind),
                categoria.map(|c| format!(" · {c}")).unwrap_or_default()
            ));
            staged.short_desc_en = Some(format!(
                "{}{}",
                kind_label_en(kind),
                categoria
                    .map(|c| format!(" · {}", translate_subkind_en(c)))
                    .unwrap_or_default()
            ));
            staged.metadata = json!({
                "variante": variante,
                "exclusividade": item.get("exclusividade").cloned().unwrap_or(Value::Null),
                "funcoes": item.get("funcoes").cloned().unwrap_or(Value::Null),
                "obtencao": item.get("obtencao").cloned().unwrap_or(Value::Null),
                "url": item.get("url").cloned().unwrap_or(Value::Null),
                "fonteId": item.get("fonteId").cloned().unwrap_or(Value::Null),
            });

            staging.upsert_item(staged);
            staging.add_external_id("arquivo_prime_v1", id, &canonical_id);
            if let Some(fonte_id) = item.get("fonteId").and_then(Value::as_str) {
                staging.add_external_id("public_export", fonte_id, &canonical_id);
            }

            if let Some(pecas_arr) = pecas {
                for peca in pecas_arr {
                    let Some(peca_id) = peca.get("id").and_then(Value::as_str) else {
                        continue;
                    };
                    let peca_nome_pt = peca
                        .get("nome")
                        .and_then(Value::as_str)
                        .unwrap_or(peca_id)
                        .trim();
                    let qty = peca
                        .get("quantidade")
                        .and_then(Value::as_u64)
                        .unwrap_or(1)
                        .max(1) as u32;
                    let part_canonical = format!("part:{peca_id}");
                    part_id_to_item_canonical
                        .insert(part_canonical.clone(), canonical_id.clone());

                    let part_name_pt = format!("{nome} — {peca_nome_pt}");
                    let part_name_en = format!("{nome} {}", translate_part_en(peca_nome_pt));
                    let mut part_item = StagedItem::new(
                        part_canonical.clone(),
                        "part".to_string(),
                        part_name_pt,
                        part_name_en,
                    );
                    part_item.subkind = Some(nome.to_string());
                    part_item.short_desc_pt = Some(format!("Componente de {nome}"));
                    part_item.short_desc_en = Some(format!("Component for {nome}"));
                    part_item.vaulted = if is_prime { Some(true) } else { None };
                    part_item.icon_asset = item
                        .get("imagem")
                        .and_then(Value::as_str)
                        .map(str::to_string);
                    part_item.metadata = json!({
                        "parentCanonicalId": canonical_id,
                        "partKey": peca_id,
                    });

                    staging.upsert_item(part_item);
                    staging.add_external_id("arquivo_prime_v1", peca_id, &part_canonical);
                    staging.add_recipe_ingredient(&canonical_id, &part_canonical, qty);
                }
            }
        }

        // Segunda passada para requisitos (ex: Akbronco Prime -> 2x Bronco Prime)
        for item in itens {
            let Some(id) = item.get("id").and_then(Value::as_str) else {
                continue;
            };
            let Some(parent_cid) = item_id_to_canonical.get(id).cloned() else {
                continue;
            };
            if let Some(reqs) = item.get("requisitos").and_then(Value::as_array) {
                for req in reqs {
                    let Some(req_id) = req.get("id").and_then(Value::as_str) else {
                        continue;
                    };
                    let qty = req
                        .get("quantidade")
                        .and_then(Value::as_u64)
                        .unwrap_or(1)
                        .max(1) as u32;
                    let target_cid = item_id_to_canonical
                        .get(req_id)
                        .cloned()
                        .unwrap_or_else(|| {
                            let fallback = format!("part:{req_id}");
                            if !staging.items.contains_key(&fallback) {
                                let label = title_from_slug(req_id);
                                let mut req_item = StagedItem::new(
                                    fallback.clone(),
                                    "part".to_string(),
                                    label.clone(),
                                    label,
                                );
                                req_item.short_desc_pt =
                                    Some("Componente / requisito de forja".to_string());
                                req_item.short_desc_en =
                                    Some("Crafting requirement".to_string());
                                staging.upsert_item(req_item);
                            }
                            fallback
                        });
                    staging.add_recipe_ingredient(&parent_cid, &target_cid, qty);
                }
            }
        }
    }

    let mut active_items: HashSet<String> = HashSet::new();

    if let Some(reliquias) = wf_val.get("reliquias").and_then(Value::as_array) {
        for relic in reliquias {
            let Some(rel_id) = relic.get("id").and_then(Value::as_str) else {
                continue;
            };
            let rel_nome = relic
                .get("nome")
                .and_then(Value::as_str)
                .unwrap_or(rel_id)
                .trim();
            let era = relic
                .get("era")
                .and_then(Value::as_str)
                .unwrap_or("Relic")
                .trim();
            let fontes = relic.get("fontes").and_then(Value::as_array);
            let has_active_fonte = fontes.is_some_and(|a| !a.is_empty())
                || active_resurgence.contains(rel_id);
            let vaulted = !has_active_fonte;

            let relic_cid = format!("relic:{rel_id}");
            let mut relic_item = StagedItem::new(
                relic_cid.clone(),
                "relic".to_string(),
                rel_nome.to_string(),
                rel_nome.to_string(),
            );
            relic_item.subkind = Some(era.to_string());
            relic_item.vaulted = Some(vaulted);
            relic_item.icon_asset = relic
                .get("imagem")
                .and_then(Value::as_str)
                .map(str::to_string);
            relic_item.short_desc_pt = Some(format!(
                "Relíquia do Void · Era {era}{}",
                if vaulted { " · Vaulted" } else { " · Ativa" }
            ));
            relic_item.short_desc_en = Some(format!(
                "Void Relic · {era} Era{}",
                if vaulted { " · Vaulted" } else { " · Active" }
            ));
            relic_item.metadata = json!({
                "era": era,
                "resurgence": active_resurgence.contains(rel_id),
            });

            staging.upsert_item(relic_item);
            staging.add_external_id("arquivo_prime_v1", rel_id, &relic_cid);
            staging.add_external_id("arquivo_prime_v1_name", rel_nome, &relic_cid);

            if let Some(recs) = relic.get("recompensas").and_then(Value::as_array) {
                for rec in recs {
                    let rec_nome = rec
                        .get("nome")
                        .and_then(Value::as_str)
                        .unwrap_or("Reward")
                        .trim();
                    let raridade = normalize_rarity(
                        rec.get("raridade").and_then(Value::as_str).unwrap_or("comum"),
                    );
                    let chances = extract_4_chances(rec.get("chances"));

                    let reward_cid = if let Some(peca_id) = rec.get("pecaId").and_then(Value::as_str)
                    {
                        let cid = format!("part:{peca_id}");
                        if let Some(existing) = staging.items.get_mut(&cid) {
                            existing.name_en = rec_nome.to_string();
                            if !vaulted {
                                existing.vaulted = Some(false);
                            }
                        } else {
                            let mut part_item = StagedItem::new(
                                cid.clone(),
                                "part".to_string(),
                                rec_nome.to_string(),
                                rec_nome.to_string(),
                            );
                            part_item.rarity = Some(raridade.clone());
                            part_item.vaulted = Some(vaulted);
                            staging.upsert_item(part_item);
                        }
                        if !vaulted {
                            if let Some(parent_cid) = part_id_to_item_canonical.get(&cid) {
                                active_items.insert(parent_cid.clone());
                            }
                        }
                        cid
                    } else {
                        ensure_misc_reward_item(staging, rec_nome, Some(&raridade))
                    };

                    staging.relic_rewards.insert(
                        (relic_cid.clone(), reward_cid.clone()),
                        StagedRelicReward {
                            relic_id: relic_cid.clone(),
                            reward_id: reward_cid.clone(),
                            rarity: raridade.clone(),
                            chances,
                        },
                    );
                    staging.add_drop_source(StagedDropSource {
                        item_id: reward_cid,
                        source_type: "relic".to_string(),
                        source_id: relic_cid.clone(),
                        source_label: format!(
                            "{rel_nome}{}",
                            if vaulted { " (Vaulted)" } else { "" }
                        ),
                        rotation: None,
                        rarity: Some(raridade),
                        chance: Some(chances[0]),
                        map_hash: None,
                    });
                }
            }

            if let Some(fontes_arr) = fontes {
                for fonte in fontes_arr {
                    let tipo = fonte
                        .get("tipo")
                        .and_then(Value::as_str)
                        .unwrap_or("missao");
                    let nome_src = fonte
                        .get("nome")
                        .and_then(Value::as_str)
                        .unwrap_or("Drop")
                        .trim();
                    let regiao = fonte
                        .get("regiao")
                        .and_then(Value::as_str)
                        .unwrap_or("")
                        .trim();
                    let modo = fonte
                        .get("modo")
                        .and_then(Value::as_str)
                        .unwrap_or("")
                        .trim();
                    let rotacao = fonte
                        .get("rotacao")
                        .and_then(Value::as_str)
                        .map(|s| s.trim().to_string())
                        .filter(|s| !s.is_empty());
                    let chance = fonte.get("chance").and_then(Value::as_f64);

                    let lookup_key = (
                        strip_diacritics_and_lower(regiao),
                        strip_diacritics_and_lower(nome_src),
                    );
                    let (source_id, map_hash) = if let Some((nid, mh)) = node_lookup.get(&lookup_key)
                    {
                        (nid.clone(), Some(mh.clone()))
                    } else if let Some(mh) =
                        region_open_world_hash.get(&strip_diacritics_and_lower(regiao))
                    {
                        (format!("bounty:{regiao}"), Some(mh.clone()))
                    } else {
                        (format!("{tipo}:{regiao}:{nome_src}"), None)
                    };

                    let label = if regiao.is_empty() {
                        nome_src.to_string()
                    } else if modo.is_empty() {
                        format!("{regiao} — {nome_src}")
                    } else {
                        format!("{regiao} — {nome_src} ({modo})")
                    };

                    staging.add_drop_source(StagedDropSource {
                        item_id: relic_cid.clone(),
                        source_type: if tipo == "contrato" {
                            "bounty".to_string()
                        } else {
                            "mission".to_string()
                        },
                        source_id,
                        source_label: label,
                        rotation: rotacao,
                        rarity: None,
                        chance,
                        map_hash,
                    });
                }
            }
        }
    }

    for active_cid in active_items {
        if let Some(item) = staging.items.get_mut(&active_cid) {
            item.vaulted = Some(false);
        }
    }

    if let Some(aya_arr) = wf_val.get("aya").and_then(Value::as_array) {
        let aya_cid = "res:aya".to_string();
        let mut aya_item = StagedItem::new(
            aya_cid.clone(),
            "resource".to_string(),
            "Aya".to_string(),
            "Aya".to_string(),
        );
        aya_item.icon_asset = Some("/mapa-estelar-beta/assets/itens/interface-aya.webp".to_string());
        aya_item.short_desc_pt =
            Some("Moeda da Ressurgência Prime obtida em contratos e Void.".to_string());
        aya_item.short_desc_en =
            Some("Prime Resurgence currency earned from bounties and Void missions.".to_string());
        staging.upsert_item(aya_item);

        for entry in aya_arr {
            let regiao = entry
                .get("regiao")
                .and_then(Value::as_str)
                .unwrap_or("")
                .trim();
            let nome = entry
                .get("nome")
                .and_then(Value::as_str)
                .unwrap_or("Contrato")
                .trim();
            let etapa = entry
                .get("etapa")
                .and_then(Value::as_str)
                .unwrap_or("")
                .trim();
            let rotacao = entry
                .get("rotacao")
                .and_then(Value::as_str)
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty());
            let chance = entry.get("chance").and_then(Value::as_f64);
            let map_hash = region_open_world_hash
                .get(&strip_diacritics_and_lower(regiao))
                .cloned();
            let label = if etapa.is_empty() {
                format!("{regiao} — {nome}")
            } else {
                format!("{regiao} — {nome} ({etapa})")
            };
            staging.add_drop_source(StagedDropSource {
                item_id: aya_cid.clone(),
                source_type: "bounty".to_string(),
                source_id: format!("aya:{}:{}", slugify(regiao), slugify(nome)),
                source_label: label,
                rotation: rotacao,
                rarity: None,
                chance,
                map_hash,
            });
        }
    }
}

fn ingest_dados_reais(
    dados_val: &Value,
    staging: &mut CatalogStaging,
    node_lookup: &mut HashMap<(String, String), (String, String)>,
    region_open_world_hash: &mut HashMap<String, String>,
) {
    let mut planet_names_pt: HashMap<String, String> = HashMap::new();
    if let Some(planets) = dados_val.get("planets").and_then(Value::as_array) {
        for p in planets {
            if let (Some(id), Some(name)) = (
                p.get("id").and_then(Value::as_str),
                p.get("name").and_then(Value::as_str),
            ) {
                planet_names_pt.insert(id.to_string(), name.trim().to_string());
            }
        }
    }

    if let Some(planet_info) = dados_val.get("planetInfo").and_then(Value::as_object) {
        for (planet_id, info) in planet_info {
            let planet_pt = planet_names_pt
                .get(planet_id)
                .cloned()
                .unwrap_or_else(|| title_from_slug(planet_id));
            if let Some(resources) = info.get("resources").and_then(Value::as_array) {
                for res in resources {
                    let key = res.get("key").and_then(Value::as_str).unwrap_or("").trim();
                    let name_pt = res
                        .get("name")
                        .and_then(Value::as_str)
                        .unwrap_or(key)
                        .trim();
                    if key.is_empty() && name_pt.is_empty() {
                        continue;
                    }
                    let cid = format!("res:{}", slugify(if key.is_empty() { name_pt } else { key }));
                    let name_en = translate_resource_en(key, name_pt);
                    let mut item = StagedItem::new(
                        cid.clone(),
                        "resource".to_string(),
                        name_pt.to_string(),
                        name_en,
                    );
                    item.subkind = Some("Recurso Planetário".to_string());
                    item.short_desc_pt = res
                        .get("description")
                        .and_then(Value::as_str)
                        .map(|s| s.trim().to_string());
                    item.short_desc_en = Some("Planetary crafting resource".to_string());
                    item.icon_asset = crate::catalog_domain::normalize_icon_asset(
                        res.get("icon").and_then(Value::as_str),
                    );
                    item.extra_search_terms.insert(planet_pt.clone());
                    staging.upsert_item(item);
                    if !key.is_empty() {
                        staging.add_external_id("drop_tables", key, &cid);
                    }
                    staging.add_drop_source(StagedDropSource {
                        item_id: cid,
                        source_type: "planet".to_string(),
                        source_id: planet_id.clone(),
                        source_label: format!("Planeta: {planet_pt}"),
                        rotation: None,
                        rarity: None,
                        chance: None,
                        map_hash: Some(format!("#{planet_id}")),
                    });
                }
            }
        }
    }

    if let Some(missions) = dados_val.get("missions").and_then(Value::as_object) {
        for (planet_id, nodes_val) in missions {
            let planet_pt = planet_names_pt
                .get(planet_id)
                .cloned()
                .unwrap_or_else(|| title_from_slug(planet_id));
            let planet_en = planet_name_en(planet_id, &planet_pt);
            let Some(nodes) = nodes_val.as_array() else {
                continue;
            };

            for node in nodes {
                let Some(node_id) = node.get("id").and_then(Value::as_str) else {
                    continue;
                };
                let node_name = node
                    .get("name")
                    .and_then(Value::as_str)
                    .unwrap_or(node_id)
                    .trim();
                let mode_pt = node
                    .get("mode")
                    .and_then(Value::as_str)
                    .unwrap_or("Missão")
                    .trim();
                let faction_pt = node
                    .get("faction")
                    .and_then(Value::as_str)
                    .unwrap_or("")
                    .trim();
                let level = node.get("level").and_then(Value::as_str).unwrap_or("").trim();
                let tile = node.get("tile").and_then(Value::as_str).unwrap_or("").trim();
                let node_kind = node
                    .get("kind")
                    .and_then(Value::as_str)
                    .unwrap_or("standard")
                    .trim();
                let mastery_req = node.get("masteryReq").and_then(Value::as_i64).unwrap_or(0);
                let map_hash = format!("#{planet_id}/{node_id}");

                node_lookup.insert(
                    (
                        strip_diacritics_and_lower(&planet_pt),
                        strip_diacritics_and_lower(node_name),
                    ),
                    (node_id.to_string(), map_hash.clone()),
                );
                if node_kind == "landscape"
                    || node_name.eq_ignore_ascii_case("Cetus")
                    || node_name.eq_ignore_ascii_case("Fortuna")
                    || node_name.eq_ignore_ascii_case("Cambion Drift")
                    || node_name.eq_ignore_ascii_case("Orb Vallis")
                    || node_name.eq_ignore_ascii_case("Plains of Eidolon")
                {
                    region_open_world_hash.insert(
                        strip_diacritics_and_lower(node_name),
                        map_hash.clone(),
                    );
                    if node_name.contains("Eidolon") || node_name.eq_ignore_ascii_case("Cetus") {
                        region_open_world_hash.insert("cetus".to_string(), map_hash.clone());
                        region_open_world_hash
                            .insert("plains of eidolon".to_string(), map_hash.clone());
                    }
                    if node_name.contains("Vallis") || node_name.eq_ignore_ascii_case("Fortuna") {
                        region_open_world_hash.insert("orb vallis".to_string(), map_hash.clone());
                        region_open_world_hash.insert("fortuna".to_string(), map_hash.clone());
                    }
                    if node_name.contains("Cambion") || node_name.eq_ignore_ascii_case("Necralisk") {
                        region_open_world_hash
                            .insert("cambion drift".to_string(), map_hash.clone());
                    }
                }

                let node_cid = format!("node:{node_id}");
                let mut node_item = StagedItem::new(
                    node_cid.clone(),
                    "node".to_string(),
                    format!("{node_name} ({planet_pt})"),
                    format!("{node_name} ({planet_en})"),
                );
                node_item.subkind = Some(planet_pt.clone());
                node_item.mastery_req = mastery_req;
                node_item.short_desc_pt = Some(format!(
                    "{mode_pt} · {faction_pt}{}",
                    if level.is_empty() {
                        String::new()
                    } else {
                        format!(" · Nível {level}")
                    }
                ));
                node_item.short_desc_en = Some(format!(
                    "{} · {}{}",
                    translate_mode_en(mode_pt),
                    faction_pt,
                    if level.is_empty() {
                        String::new()
                    } else {
                        format!(" · Level {level}")
                    }
                ));
                node_item.icon_asset = faction_emblem_icon(faction_pt);
                node_item.extra_search_terms.insert(planet_id.clone());
                node_item.extra_search_terms.insert(planet_pt.clone());
                node_item.extra_search_terms.insert(planet_en.clone());
                node_item.extra_search_terms.insert(node_id.to_string());
                if !tile.is_empty() {
                    node_item.extra_search_terms.insert(tile.to_string());
                }
                node_item.metadata = json!({
                    "planetId": planet_id,
                    "planetName": planet_pt,
                    "planetNameEn": planet_en,
                    "nodeId": node_id,
                    "mode": mode_pt,
                    "faction": faction_pt,
                    "level": level,
                    "tile": tile,
                    "nodeKind": node_kind,
                    "mapHash": map_hash,
                    "pos": node.get("pos").cloned().unwrap_or(Value::Null),
                });
                staging.upsert_item(node_item);
                staging.add_external_id("drop_tables", node_id, &node_cid);

                let node_label = format!("{planet_pt} — {node_name} ({mode_pt})");

                // Ingest reward tables
                if let Some(rewards) = node.get("rewards").and_then(Value::as_object) {
                    if let Some(tables) = rewards.get("tables").and_then(Value::as_object) {
                        for (rot, entries) in tables {
                            ingest_drop_entries(
                                staging,
                                entries.as_array(),
                                "mission",
                                node_id,
                                &node_label,
                                Some(rot.as_str()),
                                Some(&map_hash),
                            );
                        }
                    }
                    if let Some(items) = rewards.get("items").and_then(Value::as_array) {
                        ingest_drop_entries(
                            staging,
                            Some(items),
                            "mission",
                            node_id,
                            &node_label,
                            None,
                            Some(&map_hash),
                        );
                    }
                    for bounty_key in ["tiers", "bounties"] {
                        if let Some(tiers) = rewards.get(bounty_key).and_then(Value::as_array) {
                            for tier in tiers {
                                let tier_lvl = tier
                                    .get("level")
                                    .and_then(Value::as_str)
                                    .unwrap_or("Bounty")
                                    .trim();
                                let bounty_label = format!("{planet_pt} — {node_name} · {tier_lvl}");
                                if let Some(rots) =
                                    tier.get("rotations").and_then(Value::as_object)
                                {
                                    for (rot, entries) in rots {
                                        ingest_drop_entries(
                                            staging,
                                            entries.as_array(),
                                            "bounty",
                                            node_id,
                                            &bounty_label,
                                            Some(rot.as_str()),
                                            Some(&map_hash),
                                        );
                                    }
                                }
                            }
                        }
                    }
                }

                // Ingest enemies + enemy drops
                if let Some(enemies) = node.get("enemies").and_then(Value::as_array) {
                    for enemy in enemies {
                        let Some(en_name) = enemy.get("name").and_then(Value::as_str) else {
                            continue;
                        };
                        let en_name = en_name.trim();
                        if en_name.is_empty() {
                            continue;
                        }
                        let en_faction = enemy
                            .get("faction")
                            .and_then(Value::as_str)
                            .unwrap_or(faction_pt)
                            .trim();
                        let enemy_cid = format!("enemy:{}", slugify(en_name));
                        let mut enemy_item = StagedItem::new(
                            enemy_cid.clone(),
                            "enemy".to_string(),
                            en_name.to_string(),
                            en_name.to_string(),
                        );
                        enemy_item.subkind = Some(en_faction.to_string());
                        enemy_item.short_desc_pt = Some(format!("Inimigo · {en_faction}"));
                        enemy_item.short_desc_en = Some(format!("Enemy · {en_faction}"));
                        enemy_item.icon_asset = crate::catalog_domain::normalize_icon_asset(
                            enemy.get("emblem").and_then(Value::as_str),
                        );
                        staging.upsert_item(enemy_item);

                        staging.add_drop_source(StagedDropSource {
                            item_id: enemy_cid.clone(),
                            source_type: "mission".to_string(),
                            source_id: node_id.to_string(),
                            source_label: node_label.clone(),
                            rotation: None,
                            rarity: None,
                            chance: None,
                            map_hash: Some(map_hash.clone()),
                        });

                        if let Some(drops) = enemy.get("drops").and_then(Value::as_array) {
                            for dr in drops {
                                let Some(dr_name) = dr.get("name").and_then(Value::as_str) else {
                                    continue;
                                };
                                let icon = dr.get("icon").and_then(Value::as_str);
                                let meta = dr.get("meta").and_then(Value::as_str).unwrap_or("");
                                let chance = parse_chance_from_text(meta);
                                let item_cid = ensure_drop_item(
                                    staging,
                                    dr_name,
                                    icon,
                                    None,
                                );
                                staging.add_drop_source(StagedDropSource {
                                    item_id: item_cid,
                                    source_type: "enemy".to_string(),
                                    source_id: enemy_cid.clone(),
                                    source_label: en_name.to_string(),
                                    rotation: None,
                                    rarity: None,
                                    chance,
                                    map_hash: Some(map_hash.clone()),
                                });
                            }
                        }
                    }
                }
            }
        }
    }
}

fn ingest_drop_entries(
    staging: &mut CatalogStaging,
    entries: Option<&Vec<Value>>,
    source_type: &str,
    node_id: &str,
    source_label: &str,
    rotation: Option<&str>,
    map_hash: Option<&str>,
) {
    let Some(list) = entries else {
        return;
    };
    for entry in list {
        let Some(raw_name) = entry.get("name").and_then(Value::as_str) else {
            continue;
        };
        let icon = entry.get("icon").and_then(Value::as_str);
        let rarity_raw = entry.get("rarity").and_then(Value::as_str);
        let rarity = rarity_raw.map(normalize_rarity);
        let chance = entry
            .get("chance")
            .and_then(|c| c.as_f64().or_else(|| c.as_str().and_then(parse_chance_from_text)));

        let item_cid = ensure_drop_item(staging, raw_name, icon, rarity.as_deref());
        staging.add_drop_source(StagedDropSource {
            item_id: item_cid,
            source_type: source_type.to_string(),
            source_id: node_id.to_string(),
            source_label: source_label.to_string(),
            rotation: rotation.map(str::to_string),
            rarity,
            chance,
            map_hash: map_hash.map(str::to_string),
        });
    }
}

fn ensure_drop_item(
    staging: &mut CatalogStaging,
    raw_name: &str,
    icon_raw: Option<&str>,
    rarity: Option<&str>,
) -> String {
    let clean = raw_name.trim();
    let icon = crate::catalog_domain::normalize_icon_asset(icon_raw);
    let prefix = icon_raw
        .and_then(|s| s.rsplit('/').next())
        .and_then(|f| f.split('-').next())
        .unwrap_or("");

    // Normalize relic drops ("Axi A21 Relic" -> relic:axi-a21)
    if prefix == "reliquias" || clean.ends_with(" Relic") {
        let code = clean.strip_suffix(" Relic").unwrap_or(clean).trim();
        let slug = slugify(code);
        let cid = format!("relic:{slug}");
        if !staging.items.contains_key(&cid) {
            let era = code.split_whitespace().next().unwrap_or("Relic");
            let mut item =
                StagedItem::new(cid.clone(), "relic".to_string(), code.to_string(), code.to_string());
            item.subkind = Some(era.to_string());
            item.icon_asset = icon;
            item.short_desc_pt = Some(format!("Relíquia do Void · Era {era}"));
            item.short_desc_en = Some(format!("Void Relic · {era} Era"));
            staging.upsert_item(item);
        } else if let Some(ex) = staging.items.get_mut(&cid) {
            if ex.icon_asset.is_none() {
                ex.icon_asset = icon;
            }
        }
        return cid;
    }

    // Normalize Credits / Endo / quantity-prefixed resources ("100X Oxium", "500 Endo", "2,000 Credits Cache")
    let normalized_res = normalize_resource_drop_name(clean);
    if prefix == "endo" || normalized_res == "Endo" {
        let cid = "res:endo".to_string();
        let mut item =
            StagedItem::new(cid.clone(), "resource".to_string(), "Endo".to_string(), "Endo".to_string());
        item.icon_asset = icon;
        item.short_desc_pt = Some("Energia usada para aprimorar Mods.".to_string());
        item.short_desc_en = Some("Energy used to upgrade Mods.".to_string());
        staging.upsert_item(item);
        return cid;
    }
    if normalized_res == "Credits"
        || (prefix == "diagramas" && clean.to_ascii_lowercase().contains("credit"))
    {
        let cid = "res:credits".to_string();
        let mut item = StagedItem::new(
            cid.clone(),
            "resource".to_string(),
            "Créditos".to_string(),
            "Credits".to_string(),
        );
        item.icon_asset = icon;
        item.short_desc_pt = Some("Moeda padrão do sistema Origin.".to_string());
        item.short_desc_en = Some("Standard Origin System currency.".to_string());
        staging.upsert_item(item);
        return cid;
    }

    let (kind, id_prefix, display_name) = match prefix {
        "mods" => ("mod", "mod", clean.to_string()),
        "arcanos" => ("arcane", "arcane", clean.to_string()),
        "armas" | "warframes" => ("part", "part", clean.to_string()),
        "equipamentos" => ("gear", "gear", normalized_res),
        "recursos" | "interface" => ("resource", "res", normalized_res),
        _ => ("resource", "res", normalized_res),
    };

    if kind == "resource" && display_name.eq_ignore_ascii_case("Aya") {
        let cid = "res:aya".to_string();
        if !staging.items.contains_key(&cid) {
            let mut item = StagedItem::new(
                cid.clone(),
                "resource".to_string(),
                "Aya".to_string(),
                "Aya".to_string(),
            );
            item.icon_asset = icon;
            staging.upsert_item(item);
        }
        return cid;
    }

    // Check if an existing resource with matching EN or PT name already exists (from planetInfo)
    if kind == "resource" {
        if let Some(existing_cid) = staging.find_by_kind_and_name("resource", &display_name) {
            return existing_cid;
        }
    }

    let cid = format!("{id_prefix}:{}", slugify(&display_name));
    let mut item = StagedItem::new(
        cid.clone(),
        kind.to_string(),
        display_name.clone(),
        display_name.clone(),
    );
    item.rarity = rarity.map(str::to_string);
    item.icon_asset = icon;
    item.short_desc_pt = Some(kind_label_pt(kind).to_string());
    item.short_desc_en = Some(kind_label_en(kind).to_string());
    staging.upsert_item(item);
    cid
}

fn ensure_misc_reward_item(
    staging: &mut CatalogStaging,
    name: &str,
    rarity: Option<&str>,
) -> String {
    let clean = normalize_resource_drop_name(name.trim());
    let lower = clean.to_ascii_lowercase();
    let (kind, prefix) = if matches!(
        lower.as_str(),
        "netra" | "khra" | "fass" | "jahu" | "lohk" | "ris" | "vome" | "xata" | "oull"
    ) {
        ("mod", "mod")
    } else if lower.contains("blueprint") || lower.contains("forma") || lower.contains("ayatan") {
        ("part", "part")
    } else {
        ("resource", "res")
    };
    let cid = format!("{prefix}:{}", slugify(&clean));
    let mut item = StagedItem::new(cid.clone(), kind.to_string(), clean.clone(), clean);
    item.rarity = rarity.map(str::to_string);
    item.short_desc_pt = Some(kind_label_pt(kind).to_string());
    item.short_desc_en = Some(kind_label_en(kind).to_string());
    staging.upsert_item(item);
    cid
}

/// Descompacta bytes LZMA1 (usado pelos arquivos `.lzma` do `PublicExport` da DE).
pub fn descompactar_lzma(bytes: &[u8]) -> Result<String, ApiError> {
    let mut reader = Cursor::new(bytes);
    let mut out = Vec::new();
    lzma_rs::lzma_decompress(&mut reader, &mut out)
        .map_err(|e| ApiError::interno(format!("Falha ao descompactar LZMA: {e}")))?;
    String::from_utf8(out)
        .map_err(|e| ApiError::interno(format!("Conteúdo LZMA não é UTF-8 válido: {e}")))
}

/// Importa manifestos PublicExport (EN e PT-BR) diretamente para `catalogo.db` usando
/// sanitizador tolerante a caracteres de controle em strings JSON.
pub fn importar_public_export_en_pt(
    conn: &mut Connection,
    manifests_en: &[(&str, &str)],
    manifests_pt: &[(&str, &str)],
) -> Result<usize, ApiError> {
    let mut staging = load_existing_staging(conn)?;
    let before = staging.items.len();

    ingest_public_export_manifests(&mut staging, manifests_en, manifests_pt)?;
    staging
        .sources_used
        .insert("Digital Extremes PublicExport".to_string());

    let stats = write_staging_atomically(conn, &staging)?;
    Ok(stats.total_items.saturating_sub(before).max(manifests_en.len() + manifests_pt.len()))
}

fn ingest_public_export_manifests(
    staging: &mut CatalogStaging,
    manifests_en: &[(&str, &str)],
    manifests_pt: &[(&str, &str)],
) -> Result<usize, ApiError> {
    let mut pt_by_unique: HashMap<String, Value> = HashMap::new();
    for (mname, raw) in manifests_pt {
        let clean = sanitize_json_control_chars(raw);
        let val: Value = serde_json::from_str(&clean)?;
        collect_public_export_entries(&val, mname, &mut pt_by_unique);
    }

    let mut processed = 0usize;
    let mut en_entries: Vec<(String, String, Value)> = Vec::new();
    for (mname, raw) in manifests_en {
        let clean = sanitize_json_control_chars(raw);
        let val: Value = serde_json::from_str(&clean)?;
        let entries = extract_public_export_typed_entries(&val, mname);
        en_entries.extend(entries);
    }

    // First non-recipe items so recipes can resolve ingredients
    for (category, unique_name, en_obj) in &en_entries {
        if category == "recipe" {
            continue;
        }
        let pt_obj = pt_by_unique.get(unique_name);
        upsert_public_export_item(staging, category, unique_name, en_obj, pt_obj);
        processed += 1;
    }

    for (category, _unique_name, en_obj) in &en_entries {
        if category != "recipe" {
            continue;
        }
        upsert_public_export_recipe(staging, en_obj);
        processed += 1;
    }

    Ok(processed)
}

fn collect_public_export_entries(
    val: &Value,
    manifest_name: &str,
    out: &mut HashMap<String, Value>,
) {
    for (_, unique_name, obj) in extract_public_export_typed_entries(val, manifest_name) {
        out.insert(unique_name, obj);
    }
}

fn extract_public_export_typed_entries(
    val: &Value,
    manifest_name: &str,
) -> Vec<(String, String, Value)> {
    let mut out = Vec::new();
    let Some(obj) = val.as_object() else {
        if let Some(arr) = val.as_array() {
            let cat = infer_manifest_category(manifest_name);
            for item in arr {
                if let Some(u) = item.get("uniqueName").and_then(Value::as_str) {
                    out.push((cat.to_string(), u.to_string(), item.clone()));
                }
            }
        }
        return out;
    };

    let key_map = [
        ("ExportUpgrades", "mod"),
        ("exportUpgradesSamples", "mod"),
        ("ExportWarframes", "warframe"),
        ("exportWarframesSamples", "warframe"),
        ("ExportWeapons", "weapon"),
        ("ExportSentinels", "companion"),
        ("ExportRelicArcane", "relic_or_arcane"),
        ("ExportResources", "resource"),
        ("ExportGear", "gear"),
        ("ExportRecipes", "recipe"),
        ("exportRecipesSamples", "recipe"),
    ];

    for (key, cat) in key_map {
        if let Some(arr) = obj.get(key).and_then(Value::as_array) {
            for item in arr {
                if let Some(u) = item.get("uniqueName").and_then(Value::as_str) {
                    out.push((cat.to_string(), u.to_string(), item.clone()));
                }
            }
        }
    }
    out
}

fn infer_manifest_category(name: &str) -> &'static str {
    let lower = name.to_ascii_lowercase();
    if lower.contains("upgrade") {
        "mod"
    } else if lower.contains("warframe") {
        "warframe"
    } else if lower.contains("weapon") {
        "weapon"
    } else if lower.contains("sentinel") {
        "companion"
    } else if lower.contains("relicarcane") {
        "relic_or_arcane"
    } else if lower.contains("resource") {
        "resource"
    } else if lower.contains("recipe") {
        "recipe"
    } else {
        "gear"
    }
}

fn upsert_public_export_item(
    staging: &mut CatalogStaging,
    category: &str,
    unique_name: &str,
    en_obj: &Value,
    pt_obj: Option<&Value>,
) {
    let raw_en_name = en_obj
        .get("name")
        .and_then(Value::as_str)
        .unwrap_or(unique_name)
        .trim();
    let en_name = clean_public_export_name(raw_en_name);
    let pt_name = pt_obj
        .and_then(|o| o.get("name").and_then(Value::as_str))
        .map(clean_public_export_name)
        .unwrap_or_else(|| en_name.clone());

    let (kind, prefix) = match category {
        "relic_or_arcane" => {
            if unique_name.contains("Projection") || en_name.ends_with("Relic") {
                ("relic", "relic")
            } else {
                ("arcane", "arcane")
            }
        }
        "warframe" => ("warframe", "wf"),
        "weapon" => ("weapon", "wpn"),
        "companion" => ("companion", "comp"),
        "mod" => ("mod", "mod"),
        "resource" => ("resource", "res"),
        _ => ("gear", "gear"),
    };

    let cid = staging
        .find_by_external_id("public_export", unique_name)
        .or_else(|| staging.find_by_kind_and_name(kind, &en_name))
        .unwrap_or_else(|| staging.alloc_unique_id(prefix, &en_name, Some(unique_name)));

    let rarity = en_obj
        .get("rarity")
        .and_then(Value::as_str)
        .map(normalize_rarity);
    let mastery_req = en_obj
        .get("masteryReq")
        .and_then(Value::as_i64)
        .unwrap_or(0);

    let subkind = en_obj
        .get("compatName")
        .or_else(|| en_obj.get("productCategory"))
        .or_else(|| en_obj.get("type"))
        .and_then(Value::as_str)
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    let en_desc = extract_description(en_obj);
    let pt_desc = pt_obj.and_then(extract_description).or_else(|| en_desc.clone());

    let en_effect = extract_mod_effect_template(en_obj);
    let pt_effect = pt_obj
        .and_then(extract_mod_effect_template)
        .or_else(|| en_effect.clone());

    let mut meta = serde_json::Map::new();
    meta.insert("uniqueName".to_string(), Value::String(unique_name.to_string()));
    for field in [
        "polarity",
        "baseDrain",
        "fusionLimit",
        "compatName",
        "type",
        "isUtility",
        "modSet",
        "modSetValues",
        "levelStats",
        "health",
        "shield",
        "armor",
        "power",
        "sprintSpeed",
        "abilities",
        "productCategory",
    ] {
        if let Some(v) = en_obj.get(field) {
            meta.insert(field.to_string(), v.clone());
        }
    }

    let mut item = StagedItem::new(cid.clone(), kind.to_string(), pt_name, en_name);
    item.subkind = subkind;
    item.rarity = rarity;
    item.mastery_req = mastery_req;
    item.short_desc_pt = pt_desc.or_else(|| pt_effect.clone());
    item.short_desc_en = en_desc.or_else(|| en_effect.clone());
    item.effect_template_pt = pt_effect;
    item.effect_template_en = en_effect;
    item.metadata = Value::Object(meta);
    item.extra_search_terms.insert(unique_name.to_string());

    staging.upsert_item(item);
    staging.add_external_id("public_export", unique_name, &cid);
}

fn upsert_public_export_recipe(staging: &mut CatalogStaging, en_obj: &Value) {
    let Some(result_type) = en_obj.get("resultType").and_then(Value::as_str) else {
        return;
    };
    let result_cid = staging
        .find_by_external_id("public_export", result_type)
        .unwrap_or_else(|| {
            let short = result_type.rsplit('/').next().unwrap_or(result_type);
            let cid = staging.alloc_unique_id("part", short, Some(result_type));
            let label = title_from_slug(&slugify(short));
            let mut item =
                StagedItem::new(cid.clone(), "part".to_string(), label.clone(), label);
            item.craftable = true;
            item.metadata = json!({ "uniqueName": result_type });
            staging.upsert_item(item);
            staging.add_external_id("public_export", result_type, &cid);
            cid
        });

    if let Some(res_item) = staging.items.get_mut(&result_cid) {
        res_item.craftable = true;
    }

    let build_price = en_obj.get("buildPrice").and_then(Value::as_i64).unwrap_or(0);
    let build_time_sec = en_obj.get("buildTime").and_then(Value::as_i64).unwrap_or(0);
    let result_qty = en_obj.get("num").and_then(Value::as_u64).unwrap_or(1).max(1) as u32;

    let recipe = staging
        .recipes
        .entry(result_cid.clone())
        .or_insert_with(|| StagedRecipe {
            result_id: result_cid.clone(),
            build_price,
            build_time_sec,
            result_qty,
            ingredients: BTreeMap::new(),
        });
    recipe.build_price = build_price;
    recipe.build_time_sec = build_time_sec;
    recipe.result_qty = result_qty;

    if let Some(ings) = en_obj.get("ingredients").and_then(Value::as_array) {
        for ing in ings {
            let Some(item_type) = ing.get("ItemType").and_then(Value::as_str) else {
                continue;
            };
            let qty = ing
                .get("ItemCount")
                .and_then(Value::as_u64)
                .unwrap_or(1)
                .max(1) as u32;
            let ing_cid = staging
                .find_by_external_id("public_export", item_type)
                .unwrap_or_else(|| {
                    let short = item_type.rsplit('/').next().unwrap_or(item_type);
                    let cid = staging.alloc_unique_id("res", short, Some(item_type));
                    let label = title_from_slug(&slugify(short));
                    let mut item =
                        StagedItem::new(cid.clone(), "resource".to_string(), label.clone(), label);
                    item.metadata = json!({ "uniqueName": item_type });
                    staging.upsert_item(item);
                    staging.add_external_id("public_export", item_type, &cid);
                    cid
                });
            staging.add_recipe_ingredient(&result_cid, &ing_cid, qty);
        }
    }
}

/// Mapeia entradas do `warframe.market` v2 (`gameRef` -> `slug`) em `item_external_ids`.
pub fn mapear_warframe_market_v2(conn: &mut Connection, raw_json: &str) -> Result<usize, ApiError> {
    let clean = sanitize_json_control_chars(raw_json);
    let val: Value = serde_json::from_str(&clean)?;

    let items_arr = val
        .get("data")
        .and_then(Value::as_array)
        .or_else(|| {
            val.get("itemsEndpoint")
                .and_then(|e| e.get("sample5"))
                .and_then(Value::as_array)
        })
        .ok_or_else(|| ApiError::campo("payload", "Formato warframe.market v2 sem lista de itens."))?;

    let tx = conn.transaction()?;
    let mut mapped = 0usize;

    for entry in items_arr {
        let Some(slug) = entry.get("slug").and_then(Value::as_str).map(str::trim) else {
            continue;
        };
        if slug.is_empty() {
            continue;
        }
        let game_ref = entry.get("gameRef").and_then(Value::as_str).map(str::trim);
        let en_name = entry
            .get("i18n")
            .and_then(|i| i.get("en"))
            .and_then(|e| e.get("name"))
            .and_then(Value::as_str)
            .map(str::trim);

        let mut canonical_id: Option<String> = None;
        if let Some(gref) = game_ref {
            canonical_id = tx
                .query_row(
                    "SELECT canonical_id FROM item_external_ids WHERE source = 'public_export' AND external_id = ?1",
                    params![gref],
                    |r| r.get(0),
                )
                .optional()?;
        }
        if canonical_id.is_none() {
            if let Some(name) = en_name {
                canonical_id = tx
                    .query_row(
                        "SELECT canonical_id FROM item_translations WHERE lang = 'en' AND LOWER(name) = LOWER(?1) LIMIT 1",
                        params![name],
                        |r| r.get(0),
                    )
                    .optional()?;
            }
        }

        if let Some(cid) = canonical_id {
            if let Some(gref) = game_ref {
                tx.execute(
                    "INSERT OR IGNORE INTO item_external_ids (canonical_id, source, external_id)
                     VALUES (?1, 'public_export', ?2)",
                    params![cid, gref],
                )?;
            }
            tx.execute(
                "INSERT OR REPLACE INTO item_external_ids (canonical_id, source, external_id)
                 VALUES (?1, 'warframe_market', ?2)",
                params![cid, slug],
            )?;
            mapped += 1;
        }
    }

    tx.commit()?;
    Ok(mapped)
}

/// Tenta sincronizar manifests do `PublicExport` via HTTP + `lzma-rs`, com fallback limpo se offline.
pub fn sincronizar_catalogo_online_com_base(
    conn: &mut Connection,
    base_url: &str,
) -> Result<(bool, String), ApiError> {
    let client = match reqwest::blocking::Client::builder()
        .timeout(Duration::from_secs(12))
        .user_agent("ArquivoPrime/0.1")
        .build()
    {
        Ok(c) => c,
        Err(e) => return Ok((false, format!("Cliente HTTP indisponível: {e}"))),
    };

    let base = base_url.trim_end_matches('/');
    let en_index_bytes = match fetch_bytes(&client, &format!("{base}/index_en.txt.lzma")) {
        Ok(b) => b,
        Err(reason) => return Ok((false, reason)),
    };
    let pt_index_bytes = match fetch_bytes(&client, &format!("{base}/index_pt.txt.lzma")) {
        Ok(b) => b,
        Err(reason) => return Ok((false, reason)),
    };

    let en_index = descompactar_lzma(&en_index_bytes)?;
    let pt_index = descompactar_lzma(&pt_index_bytes)?;

    let wanted_prefixes = [
        "ExportWarframes",
        "ExportWeapons",
        "ExportSentinels",
        "ExportUpgrades",
        "ExportRelicArcane",
        "ExportResources",
        "ExportRecipes",
        "ExportGear",
    ];

    let mut manifests_en: Vec<(String, String)> = Vec::new();
    for line in en_index.lines().map(str::trim).filter(|l| !l.is_empty()) {
        if wanted_prefixes.iter().any(|p| line.starts_with(p)) {
            if let Ok(raw) = fetch_manifest_text(&client, base, line) {
                manifests_en.push((line.to_string(), raw));
            }
        }
    }

    let mut manifests_pt: Vec<(String, String)> = Vec::new();
    for line in pt_index.lines().map(str::trim).filter(|l| !l.is_empty()) {
        if wanted_prefixes.iter().any(|p| line.starts_with(p)) {
            if let Ok(raw) = fetch_manifest_text(&client, base, line) {
                manifests_pt.push((line.to_string(), raw));
            }
        }
    }

    if manifests_en.is_empty() {
        return Ok((
            false,
            "Nenhum manifesto PublicExport pôde ser baixado; mantendo catálogo atual.".to_string(),
        ));
    }

    let en_refs: Vec<(&str, &str)> = manifests_en
        .iter()
        .map(|(k, v)| (k.as_str(), v.as_str()))
        .collect();
    let pt_refs: Vec<(&str, &str)> = manifests_pt
        .iter()
        .map(|(k, v)| (k.as_str(), v.as_str()))
        .collect();

    let count = importar_public_export_en_pt(conn, &en_refs, &pt_refs)?;
    Ok((
        true,
        format!("PublicExport sincronizado com sucesso ({count} registros processados)."),
    ))
}

fn fetch_bytes(client: &reqwest::blocking::Client, url: &str) -> Result<Vec<u8>, String> {
    let resp = client
        .get(url)
        .send()
        .map_err(|e| format!("Modo offline ou erro de rede ao acessar {url}: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("HTTP {} ao acessar {url}", resp.status()));
    }
    resp.bytes()
        .map(|b| b.to_vec())
        .map_err(|e| format!("Erro ao ler resposta de {url}: {e}"))
}

fn fetch_manifest_text(
    client: &reqwest::blocking::Client,
    base: &str,
    entry: &str,
) -> Result<String, String> {
    let url_manifest = format!("{base}/Manifest/{entry}");
    if let Ok(bytes) = fetch_bytes(client, &url_manifest) {
        if let Ok(s) = String::from_utf8(bytes) {
            return Ok(s);
        }
    }
    let url_root = format!("{base}/{entry}");
    let bytes = fetch_bytes(client, &url_root)?;
    String::from_utf8(bytes).map_err(|e| format!("UTF-8 inválido em {entry}: {e}"))
}

fn ingest_fixture_auto(val: &Value, raw_json: &str, staging: &mut CatalogStaging) {
    if val.get("exportUpgradesSamples").is_some()
        || val.get("ExportUpgrades").is_some()
        || val.get("exportWarframesSamples").is_some()
        || val.get("ExportWarframes").is_some()
        || val.get("exportRecipesSamples").is_some()
        || val.get("ExportRecipes").is_some()
    {
        let _ = ingest_public_export_manifests(
            staging,
            &[("fixture_publicexport.json", raw_json)],
            &[],
        );
        staging
            .sources_used
            .insert("Digital Extremes PublicExport".to_string());
    } else if let Some(pages) = val
        .get("response")
        .and_then(|r| r.get("query"))
        .and_then(|q| q.get("pages"))
        .and_then(Value::as_object)
    {
        for page in pages.values() {
            let Some(title) = page.get("title").and_then(Value::as_str).map(str::trim) else {
                continue;
            };
            let extract = page.get("extract").and_then(Value::as_str).map(str::trim);
            let thumb = page
                .get("thumbnail")
                .and_then(|t| t.get("source"))
                .and_then(Value::as_str)
                .map(str::trim);

            let matched_cid = staging
                .find_by_kind_and_name("enemy", title)
                .or_else(|| {
                    staging.items.values().find_map(|i| {
                        if i.name_en.eq_ignore_ascii_case(title) {
                            Some(i.canonical_id.clone())
                        } else {
                            None
                        }
                    })
                });
            if let Some(cid) = matched_cid {
                staging.add_external_id("wiki", title, &cid);
                if let Some(item) = staging.items.get_mut(&cid) {
                    if let Some(ext) = extract {
                        if !ext.is_empty() {
                            item.short_desc_en = Some(ext.to_string());
                            if item.short_desc_pt.is_none()
                                || item
                                    .short_desc_pt
                                    .as_deref()
                                    .is_some_and(|s| s.starts_with("Inimigo ·"))
                            {
                                item.short_desc_pt = Some(ext.to_string());
                            }
                        }
                    }
                    if let Some(th) = thumb {
                        if let Some(obj) = item.metadata.as_object_mut() {
                            obj.insert("wikiThumbnail".to_string(), Value::String(th.to_string()));
                        }
                    }
                }
            }
        }
        staging
            .sources_used
            .insert("Warframe Wiki (CC BY-SA 3.0)".to_string());
    } else if let Some(items_arr) = val
        .get("data")
        .and_then(Value::as_array)
        .or_else(|| {
            val.get("itemsEndpoint")
                .and_then(|e| e.get("sample5"))
                .and_then(Value::as_array)
        })
    {
        for entry in items_arr {
            let Some(slug) = entry.get("slug").and_then(Value::as_str).map(str::trim) else {
                continue;
            };
            let game_ref = entry.get("gameRef").and_then(Value::as_str).map(str::trim);
            let en_name = entry
                .get("i18n")
                .and_then(|i| i.get("en"))
                .and_then(|e| e.get("name"))
                .and_then(Value::as_str)
                .map(str::trim);
            let cid = game_ref
                .and_then(|g| staging.find_by_external_id("public_export", g))
                .or_else(|| {
                    en_name.and_then(|n| {
                        staging.items.values().find_map(|i| {
                            if i.name_en.eq_ignore_ascii_case(n) {
                                Some(i.canonical_id.clone())
                            } else {
                                None
                            }
                        })
                    })
                });
            if let Some(cid) = cid {
                staging.add_external_id("warframe_market", slug, &cid);
            }
        }
        staging
            .sources_used
            .insert("warframe.market API v2".to_string());
    }
}

fn load_existing_staging(conn: &Connection) -> Result<CatalogStaging, ApiError> {
    let mut staging = CatalogStaging::default();

    {
        let mut stmt = conn.prepare(
            "SELECT canonical_id, kind, subkind, rarity, mastery_req, ducats, vaulted, craftable, icon_asset, metadata_json
             FROM canonical_items",
        )?;
        let mut rows = stmt.query([])?;
        while let Some(row) = rows.next()? {
            let cid: String = row.get(0)?;
            let kind: String = row.get(1)?;
            let subkind: Option<String> = row.get(2)?;
            let rarity: Option<String> = row.get(3)?;
            let mastery_req: i64 = row.get(4)?;
            let ducats: Option<i64> = row.get(5)?;
            let vaulted: Option<i64> = row.get(6)?;
            let craftable: i64 = row.get(7)?;
            let icon_asset: Option<String> = row.get(8)?;
            let meta_raw: Option<String> = row.get(9)?;
            let metadata = meta_raw
                .and_then(|s| serde_json::from_str(&s).ok())
                .unwrap_or_else(|| json!({}));

            let mut item = StagedItem::new(cid.clone(), kind, cid.clone(), cid.clone());
            item.subkind = subkind;
            item.rarity = rarity;
            item.mastery_req = mastery_req;
            item.ducats = ducats;
            item.vaulted = vaulted.map(|v| v != 0);
            item.craftable = craftable != 0;
            item.icon_asset = icon_asset;
            item.metadata = metadata;
            staging.items.insert(cid, item);
        }
    }

    {
        let mut stmt = conn.prepare(
            "SELECT canonical_id, lang, name, short_desc, effect_template FROM item_translations",
        )?;
        let mut rows = stmt.query([])?;
        while let Some(row) = rows.next()? {
            let cid: String = row.get(0)?;
            let lang: String = row.get(1)?;
            let name: String = row.get(2)?;
            let short_desc: Option<String> = row.get(3)?;
            let effect: Option<String> = row.get(4)?;
            if let Some(item) = staging.items.get_mut(&cid) {
                if lang == LANG_EN {
                    item.name_en = name;
                    item.short_desc_en = short_desc;
                    item.effect_template_en = effect;
                } else {
                    item.name_pt = name;
                    item.short_desc_pt = short_desc;
                    item.effect_template_pt = effect;
                }
            }
        }
    }

    {
        let mut stmt =
            conn.prepare("SELECT canonical_id, source, external_id FROM item_external_ids")?;
        let mut rows = stmt.query([])?;
        while let Some(row) = rows.next()? {
            let cid: String = row.get(0)?;
            let src: String = row.get(1)?;
            let ext: String = row.get(2)?;
            staging.external_ids.insert((src, ext), cid);
        }
    }

    {
        let mut stmt =
            conn.prepare("SELECT result_id, build_price, build_time_sec, result_qty FROM recipes")?;
        let mut rows = stmt.query([])?;
        while let Some(row) = rows.next()? {
            let result_id: String = row.get(0)?;
            staging.recipes.insert(
                result_id.clone(),
                StagedRecipe {
                    result_id,
                    build_price: row.get(1)?,
                    build_time_sec: row.get(2)?,
                    result_qty: row.get(3)?,
                    ingredients: BTreeMap::new(),
                },
            );
        }
        let mut stmt_i =
            conn.prepare("SELECT recipe_id, ingredient_id, quantity FROM recipe_ingredients")?;
        let mut rows_i = stmt_i.query([])?;
        while let Some(row) = rows_i.next()? {
            let rid: String = row.get(0)?;
            let iid: String = row.get(1)?;
            let qty: u32 = row.get(2)?;
            if let Some(rec) = staging.recipes.get_mut(&rid) {
                rec.ingredients.insert(iid, qty);
            }
        }
    }

    {
        let mut stmt = conn.prepare(
            "SELECT relic_id, reward_id, rarity, chance_intact, chance_exceptional, chance_flawless, chance_radiant
             FROM relic_rewards",
        )?;
        let mut rows = stmt.query([])?;
        while let Some(row) = rows.next()? {
            let relic_id: String = row.get(0)?;
            let reward_id: String = row.get(1)?;
            staging.relic_rewards.insert(
                (relic_id.clone(), reward_id.clone()),
                StagedRelicReward {
                    relic_id,
                    reward_id,
                    rarity: row.get(2)?,
                    chances: [row.get(3)?, row.get(4)?, row.get(5)?, row.get(6)?],
                },
            );
        }
    }

    {
        let mut stmt = conn.prepare(
            "SELECT item_id, source_type, source_id, source_label, rotation, rarity, chance, map_hash
             FROM item_drop_sources",
        )?;
        let mut rows = stmt.query([])?;
        while let Some(row) = rows.next()? {
            staging.add_drop_source(StagedDropSource {
                item_id: row.get(0)?,
                source_type: row.get(1)?,
                source_id: row.get(2)?,
                source_label: row.get(3)?,
                rotation: row.get(4)?,
                rarity: row.get(5)?,
                chance: row.get(6)?,
                map_hash: row.get(7)?,
            });
        }
    }

    if let Some(sources_raw) = conn
        .query_row(
            "SELECT value_text FROM catalog_meta WHERE meta_key = 'sources'",
            [],
            |r| r.get::<_, String>(0),
        )
        .optional()?
    {
        if let Ok(list) = serde_json::from_str::<Vec<String>>(&sources_raw) {
            for s in list {
                staging.sources_used.insert(s);
            }
        }
    }

    Ok(staging)
}

fn short_hash_6(input: &str) -> String {
    let mut h = Sha256::new();
    h.update(input.as_bytes());
    let d = h.finalize();
    format!("{:02x}{:02x}{:02x}", d[0], d[1], d[2])
}

fn clean_public_export_name(raw: &str) -> String {
    raw.trim()
        .strip_prefix("<ARCHWING> ")
        .unwrap_or(raw.trim())
        .to_string()
}

fn extract_description(obj: &Value) -> Option<String> {
    match obj.get("description") {
        Some(Value::String(s)) => {
            let t = s.trim();
            if t.is_empty() {
                None
            } else {
                Some(t.to_string())
            }
        }
        Some(Value::Array(arr)) => {
            let joined: Vec<&str> = arr
                .iter()
                .filter_map(Value::as_str)
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .collect();
            if joined.is_empty() {
                None
            } else {
                Some(joined.join(" "))
            }
        }
        _ => None,
    }
}

fn extract_mod_effect_template(obj: &Value) -> Option<String> {
    let stats_arr = obj.get("levelStats").and_then(Value::as_array)?;
    let last = stats_arr.last()?.get("stats").and_then(Value::as_array)?;
    let lines: Vec<&str> = last.iter().filter_map(Value::as_str).collect();
    if lines.is_empty() {
        None
    } else {
        Some(lines.join(" · "))
    }
}

fn normalize_rarity(raw: &str) -> String {
    match strip_diacritics_and_lower(raw.trim()).as_str() {
        "comum" | "common" => "common".to_string(),
        "incomum" | "uncommon" => "uncommon".to_string(),
        "raro" | "rara" | "rare" => "rare".to_string(),
        "lendario" | "legendary" => "legendary".to_string(),
        "primed" => "primed".to_string(),
        "riven" => "riven".to_string(),
        other => other.to_string(),
    }
}

fn extract_4_chances(val: Option<&Value>) -> [f64; 4] {
    let Some(arr) = val.and_then(Value::as_array) else {
        return [0.0, 0.0, 0.0, 0.0];
    };
    let get_idx = |i: usize| arr.get(i).and_then(Value::as_f64).unwrap_or(0.0);
    [get_idx(0), get_idx(1), get_idx(2), get_idx(3)]
}

fn parse_chance_from_text(raw: &str) -> Option<f64> {
    let mut buf = String::new();
    let mut started = false;
    for ch in raw.chars() {
        if ch.is_ascii_digit() {
            buf.push(ch);
            started = true;
        } else if (ch == ',' || ch == '.') && started {
            buf.push('.');
        } else if started {
            break;
        }
    }
    if buf.is_empty() {
        None
    } else {
        buf.parse::<f64>().ok()
    }
}

fn normalize_resource_drop_name(raw: &str) -> String {
    let trimmed = raw.trim();
    if let Some(idx) = trimmed.find("X ") {
        let prefix = &trimmed[..idx];
        if !prefix.is_empty()
            && prefix
                .chars()
                .all(|c| c.is_ascii_digit() || c == ',' || c == '.')
        {
            return trimmed[idx + 2..].trim().to_string();
        }
    }
    let lower = trimmed.to_ascii_lowercase();
    if lower.ends_with(" endo")
        && trimmed
            .split_whitespace()
            .next()
            .is_some_and(|w| w.chars().all(|c| c.is_ascii_digit() || c == ','))
    {
        return "Endo".to_string();
    }
    if (lower.ends_with(" credits") || lower.ends_with(" credits cache"))
        && trimmed
            .split_whitespace()
            .next()
            .is_some_and(|w| w.chars().all(|c| c.is_ascii_digit() || c == ','))
    {
        return "Credits".to_string();
    }
    trimmed.to_string()
}

fn faction_emblem_icon(faction_pt: &str) -> Option<String> {
    match strip_diacritics_and_lower(faction_pt).as_str() {
        "grineer" => Some("/mapa-estelar-beta/assets/itens/interface-grineer.webp".to_string()),
        "corpus" => Some("/mapa-estelar-beta/assets/itens/interface-corpus.webp".to_string()),
        "infestacao" => {
            Some("/mapa-estelar-beta/assets/itens/interface-infestacao.webp".to_string())
        }
        "orokin" | "corrupted" => {
            Some("/mapa-estelar-beta/assets/itens/interface-orokin.webp".to_string())
        }
        _ => None,
    }
}

fn title_from_slug(slug: &str) -> String {
    slug.split('-')
        .filter(|s| !s.is_empty())
        .map(|w| {
            let mut chars = w.chars();
            match chars.next() {
                None => String::new(),
                Some(first) => first.to_uppercase().collect::<String>() + chars.as_str(),
            }
        })
        .collect::<Vec<_>>()
        .join(" ")
}

fn kind_label_pt(kind: &str) -> &'static str {
    match kind {
        "warframe" => "Warframe",
        "weapon" => "Arma",
        "companion" => "Companheiro",
        "part" => "Peça / Diagrama",
        "mod" => "Mod",
        "arcane" => "Arcano",
        "relic" => "Relíquia",
        "resource" => "Recurso",
        "node" => "Nó do Mapa Estelar",
        "enemy" => "Inimigo",
        "gear" => "Equipamento",
        _ => "Item",
    }
}

fn kind_label_en(kind: &str) -> &'static str {
    match kind {
        "warframe" => "Warframe",
        "weapon" => "Weapon",
        "companion" => "Companion",
        "part" => "Part / Blueprint",
        "mod" => "Mod",
        "arcane" => "Arcane",
        "relic" => "Relic",
        "resource" => "Resource",
        "node" => "Star Chart Node",
        "enemy" => "Enemy",
        "gear" => "Gear",
        _ => "Item",
    }
}

fn translate_subkind_en(sub: &str) -> String {
    match sub {
        "Primárias" => "Primary".to_string(),
        "Secundárias" => "Secondary".to_string(),
        "Corpo a corpo" => "Melee".to_string(),
        "Sentinelas" => "Sentinel".to_string(),
        "Companheiros" => "Companion".to_string(),
        other => other.to_string(),
    }
}

fn translate_part_en(part_pt: &str) -> String {
    match part_pt {
        "Diagrama principal" | "Diagrama" => "Blueprint".to_string(),
        "Chassi" => "Chassis".to_string(),
        "Neurópticos" => "Neuroptics".to_string(),
        "Sistemas" => "Systems".to_string(),
        "Cano" => "Barrel".to_string(),
        "Receptor" => "Receiver".to_string(),
        "Coronha" => "Stock".to_string(),
        "Lâmina" => "Blade".to_string(),
        "Cabo" => "Handle".to_string(),
        "Punho" => "Grip".to_string(),
        "Corda" => "String".to_string(),
        "Membro Inferior" => "Lower Limb".to_string(),
        "Membro Superior" => "Upper Limb".to_string(),
        "Carapaça" => "Carapace".to_string(),
        "Cérebro" => "Cerebrum".to_string(),
        other => other.to_string(),
    }
}

fn translate_mode_en(mode_pt: &str) -> String {
    match strip_diacritics_and_lower(mode_pt).as_str() {
        "sobrevivencia" => "Survival".to_string(),
        "defesa" => "Defense".to_string(),
        "defesa movel" => "Mobile Defense".to_string(),
        "exterminio" => "Exterminate".to_string(),
        "captura" => "Capture".to_string(),
        "espionagem" => "Spy".to_string(),
        "sabotagem" => "Sabotage".to_string(),
        "interceptacao" => "Interception".to_string(),
        "escavacao" => "Excavation".to_string(),
        "interrupcao" => "Disruption".to_string(),
        "assassinato" => "Assassination".to_string(),
        "resgate" => "Rescue".to_string(),
        "sequestro" => "Hijack".to_string(),
        "deserção" | "desercao" => "Defection".to_string(),
        "massacre no santuario" => "Sanctuary Onslaught".to_string(),
        "cascata do void" => "Void Cascade".to_string(),
        "inundacao do void" => "Void Flood".to_string(),
        "armagedom do void" => "Void Armageddon".to_string(),
        _ => mode_pt.to_string(),
    }
}

fn planet_name_en(planet_id: &str, fallback_pt: &str) -> String {
    match planet_id {
        "mercurio" => "Mercury".to_string(),
        "venus" => "Venus".to_string(),
        "terra" => "Earth".to_string(),
        "lua" => "Lua".to_string(),
        "marte" => "Mars".to_string(),
        "phobos" => "Phobos".to_string(),
        "deimos" => "Deimos".to_string(),
        "ceres" => "Ceres".to_string(),
        "jupiter" => "Jupiter".to_string(),
        "europa" => "Europa".to_string(),
        "saturno" => "Saturn".to_string(),
        "urano" => "Uranus".to_string(),
        "netuno" => "Neptune".to_string(),
        "plutao" => "Pluto".to_string(),
        "sedna" => "Sedna".to_string(),
        "eris" => "Eris".to_string(),
        "void" => "Void".to_string(),
        "fortaleza" => "Kuva Fortress".to_string(),
        "zariman" => "Zariman Ten Zero".to_string(),
        _ => fallback_pt.to_string(),
    }
}

fn translate_resource_en(key: &str, fallback_pt: &str) -> String {
    match key {
        "ferrite" => "Ferrite".to_string(),
        "morphics" => "Morphics".to_string(),
        "polymer" => "Polymer Bundle".to_string(),
        "detonite" => "Detonite Ampule".to_string(),
        "alloy" => "Alloy Plate".to_string(),
        "circuits" => "Circuits".to_string(),
        "fieldron" => "Fieldron Sample".to_string(),
        "salvage" => "Salvage".to_string(),
        "rubedo" => "Rubedo".to_string(),
        "neurodes" => "Neurodes".to_string(),
        "control-module" | "control_module" => "Control Module".to_string(),
        "orokin-cell" | "orokin_cell" => "Orokin Cell".to_string(),
        "plastids" => "Plastids".to_string(),
        "nano-spores" | "nano_spores" => "Nano Spores".to_string(),
        "neural-sensors" | "neural_sensors" => "Neural Sensors".to_string(),
        "hexenon" => "Hexenon".to_string(),
        "oxium" => "Oxium".to_string(),
        "gallium" => "Gallium".to_string(),
        "argon" | "argon-crystal" => "Argon Crystal".to_string(),
        "mutagen" | "mutagen-sample" => "Mutagen Sample".to_string(),
        "tellurium" => "Tellurium".to_string(),
        "kuva" => "Kuva".to_string(),
        "cryotic" => "Cryotic".to_string(),
        _ if !key.is_empty() => title_from_slug(&slugify(key)),
        _ => fallback_pt.to_string(),
    }
}
