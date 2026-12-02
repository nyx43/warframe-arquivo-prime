use std::collections::{BTreeMap, HashMap, HashSet};

use rusqlite::{params, Connection, OptionalExtension};
use serde_json::{json, Value};

use crate::catalog_domain::{
    alt_lang, build_wiki_url, normalize_kind_filter, normalize_lang, CatalogAttribution,
    CatalogDropSource, CatalogExternalId, CatalogHoverCard, CatalogItemDetail, CatalogItemList,
    CatalogItemSummary, CatalogRecipe, CatalogRecipeIngredient, CatalogRelicReward,
    CatalogSearchResult, CatalogStatus, LANG_EN, LANG_PT_BR,
};
use crate::domain::{ApiError, RelicStock};

/// Retorna o status geral de `catalogo.db` (versão do schema, totais por tipo, idiomas e fontes).
pub fn enciclopedia_status(catalogo: &Connection) -> Result<CatalogStatus, ApiError> {
    let schema_version: i64 = catalogo
        .query_row(
            "SELECT COALESCE(MAX(version), 0) FROM schema_migrations",
            [],
            |r| r.get(0),
        )
        .unwrap_or(0);

    let mut counts_by_kind = BTreeMap::new();
    let mut total_items = 0usize;

    if schema_version >= 2 {
        let mut stmt = catalogo.prepare(
            "SELECT kind, COUNT(*) FROM canonical_items GROUP BY kind ORDER BY kind ASC",
        )?;
        let mut rows = stmt.query([])?;
        while let Some(row) = rows.next()? {
            let kind: String = row.get(0)?;
            let count: usize = row.get(1)?;
            total_items += count;
            counts_by_kind.insert(kind, count);
        }
    }

    let last_synced_at = read_meta(catalogo, "last_synced_at")?;
    let languages: Vec<String> = read_meta(catalogo, "languages")?
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_else(|| vec![LANG_PT_BR.to_string(), LANG_EN.to_string()]);
    let sources: Vec<String> = read_meta(catalogo, "sources")?
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default();

    Ok(CatalogStatus {
        ready: schema_version >= 2 && total_items > 0,
        schema_version,
        total_items,
        counts_by_kind,
        languages,
        sources,
        last_synced_at,
    })
}

/// Busca itens na enciclopédia via FTS5 bilíngue com remoção de diacríticos e fallback seguro `LIKE`.
pub fn enciclopedia_buscar(
    catalogo: &Connection,
    usuario: &Connection,
    query: &str,
    lang: Option<&str>,
    kind: Option<&str>,
    limit: Option<usize>,
) -> Result<CatalogSearchResult, ApiError> {
    let norm_lang = normalize_lang(lang);
    let other_lang = alt_lang(norm_lang);
    let kind_filter = normalize_kind_filter(kind);
    let limit = limit.unwrap_or(30).clamp(1, 200);
    let trimmed = query.trim();

    if trimmed.is_empty() {
        let listed = enciclopedia_listar(catalogo, usuario, kind, Some(norm_lang), Some(1), Some(limit))?;
        return Ok(CatalogSearchResult {
            query: String::new(),
            lang: norm_lang.to_string(),
            total: listed.total,
            items: listed.items,
        });
    }

    let mut raw_rows = Vec::new();
    let fts_expr = build_fts_match_expression(trimmed);

    if let Some(expr) = fts_expr {
        let fts_res = run_fts_search(
            catalogo,
            &expr,
            trimmed,
            norm_lang,
            other_lang,
            kind_filter.as_deref(),
            limit,
        );
        if let Ok(rows) = fts_res {
            raw_rows = rows;
        }
    }

    if raw_rows.is_empty() {
        raw_rows = run_like_fallback_search(
            catalogo,
            trimmed,
            norm_lang,
            other_lang,
            kind_filter.as_deref(),
            limit,
        )?;
    }

    let items = attach_owned_qty(catalogo, usuario, raw_rows)?;
    let total = items.len();
    Ok(CatalogSearchResult {
        query: trimmed.to_string(),
        lang: norm_lang.to_string(),
        total,
        items,
    })
}

/// Lista itens do catálogo de forma paginada com filtro opcional de `kind`.
pub fn enciclopedia_listar(
    catalogo: &Connection,
    usuario: &Connection,
    kind: Option<&str>,
    lang: Option<&str>,
    page: Option<usize>,
    limit: Option<usize>,
) -> Result<CatalogItemList, ApiError> {
    let norm_lang = normalize_lang(lang);
    let other_lang = alt_lang(norm_lang);
    let kind_filter = normalize_kind_filter(kind);
    let page = page.unwrap_or(1).max(1);
    let limit = limit.unwrap_or(48).clamp(1, 200);
    let offset = (page - 1) * limit;

    let total: usize = match &kind_filter {
        Some(k) => catalogo.query_row(
            "SELECT COUNT(*) FROM canonical_items WHERE kind = ?1",
            params![k],
            |r| r.get(0),
        )?,
        None => catalogo.query_row("SELECT COUNT(*) FROM canonical_items", [], |r| r.get(0))?,
    };

    let sql = if kind_filter.is_some() {
        "SELECT c.canonical_id, c.kind, c.subkind, c.rarity,
                COALESCE(t.name, alt.name, c.canonical_id) AS name,
                alt.name AS alt_name,
                COALESCE(t.short_desc, alt.short_desc) AS short_desc,
                c.icon_asset, c.vaulted
         FROM canonical_items c
         LEFT JOIN item_translations t ON t.canonical_id = c.canonical_id AND t.lang = ?1
         LEFT JOIN item_translations alt ON alt.canonical_id = c.canonical_id AND alt.lang = ?2
         WHERE c.kind = ?3
         ORDER BY name COLLATE NOCASE ASC, c.canonical_id ASC
         LIMIT ?4 OFFSET ?5"
    } else {
        "SELECT c.canonical_id, c.kind, c.subkind, c.rarity,
                COALESCE(t.name, alt.name, c.canonical_id) AS name,
                alt.name AS alt_name,
                COALESCE(t.short_desc, alt.short_desc) AS short_desc,
                c.icon_asset, c.vaulted
         FROM canonical_items c
         LEFT JOIN item_translations t ON t.canonical_id = c.canonical_id AND t.lang = ?1
         LEFT JOIN item_translations alt ON alt.canonical_id = c.canonical_id AND alt.lang = ?2
         ORDER BY name COLLATE NOCASE ASC, c.canonical_id ASC
         LIMIT ?3 OFFSET ?4"
    };

    let mut stmt = catalogo.prepare(sql)?;
    let raw_rows = if let Some(k) = kind_filter.as_deref() {
        let mut rows = stmt.query(params![norm_lang, other_lang, k, limit as i64, offset as i64])?;
        collect_summary_rows(&mut rows)?
    } else {
        let mut rows = stmt.query(params![norm_lang, other_lang, limit as i64, offset as i64])?;
        collect_summary_rows(&mut rows)?
    };

    let items = attach_owned_qty(catalogo, usuario, raw_rows)?;

    Ok(CatalogItemList {
        page,
        limit,
        total,
        lang: norm_lang.to_string(),
        items,
    })
}

/// Retorna a ficha técnica completa de um item canônico, cruzando `ownedQty` em `usuario.db` (somente leitura).
pub fn enciclopedia_detalhe(
    catalogo: &Connection,
    usuario: &Connection,
    canonical_id: &str,
    lang: Option<&str>,
) -> Result<CatalogItemDetail, ApiError> {
    let norm_lang = normalize_lang(lang);
    let other_lang = alt_lang(norm_lang);
    let cid = canonical_id.trim();

    let row_opt = catalogo
        .query_row(
            "SELECT c.canonical_id, c.kind, c.subkind, c.rarity, c.mastery_req, c.ducats,
                    c.vaulted, c.craftable, c.icon_asset, c.metadata_json,
                    COALESCE(t.name, alt.name, c.canonical_id) AS name,
                    alt.name AS alt_name,
                    COALESCE(t.short_desc, alt.short_desc) AS short_desc,
                    COALESCE(t.effect_template, alt.effect_template) AS effect_template,
                    COALESCE(en_t.name, t.name, c.canonical_id) AS en_name
             FROM canonical_items c
             LEFT JOIN item_translations t ON t.canonical_id = c.canonical_id AND t.lang = ?2
             LEFT JOIN item_translations alt ON alt.canonical_id = c.canonical_id AND alt.lang = ?3
             LEFT JOIN item_translations en_t ON en_t.canonical_id = c.canonical_id AND en_t.lang = 'en'
             WHERE c.canonical_id = ?1",
            params![cid, norm_lang, other_lang],
            |row| {
                let meta_str: Option<String> = row.get(9)?;
                let metadata = meta_str
                    .and_then(|s| serde_json::from_str::<Value>(&s).ok())
                    .unwrap_or_else(|| json!({}));
                let vaulted_i: Option<i64> = row.get(6)?;
                let craftable_i: i64 = row.get(7)?;
                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, Option<String>>(2)?,
                    row.get::<_, Option<String>>(3)?,
                    row.get::<_, i64>(4)?,
                    row.get::<_, Option<i64>>(5)?,
                    vaulted_i.map(|v| v != 0),
                    craftable_i != 0,
                    row.get::<_, Option<String>>(8)?,
                    metadata,
                    row.get::<_, String>(10)?,
                    row.get::<_, Option<String>>(11)?,
                    row.get::<_, Option<String>>(12)?,
                    row.get::<_, Option<String>>(13)?,
                    row.get::<_, String>(14)?,
                ))
            },
        )
        .optional()?
        .ok_or_else(|| ApiError::nao_encontrado_chave("Item do catálogo", cid))?;

    let (
        canonical_id,
        kind,
        subkind,
        rarity,
        mastery_req,
        ducats,
        vaulted,
        craftable,
        icon_asset,
        metadata,
        name,
        alt_name,
        short_desc,
        effect_template,
        en_name,
    ) = row_opt;

    let external_ids = load_external_ids(catalogo, &canonical_id)?;
    let inventory_cache = ReadOnlyInventoryIndex::load(usuario)?;
    let owned_qty = inventory_cache.qty_for(
        &canonical_id,
        &kind,
        &name,
        alt_name.as_deref(),
        &external_ids,
    );

    let recipe = load_recipe(catalogo, &canonical_id, norm_lang, other_lang, &inventory_cache)?;
    let mut drop_sources = load_drop_sources(catalogo, &canonical_id)?;
    if drop_sources.is_empty() && matches!(kind.as_str(), "warframe" | "weapon" | "companion") {
        drop_sources = load_part_aggregated_drops(catalogo, &canonical_id, norm_lang)?;
    }

    let rewards = if kind == "relic" {
        load_relic_rewards(catalogo, &canonical_id, norm_lang, other_lang, &inventory_cache)?
    } else {
        Vec::new()
    };

    let wiki_ext = external_ids
        .iter()
        .find(|e| e.source == "wiki")
        .map(|e| e.external_id.as_str());
    let wiki_url = build_wiki_url(wiki_ext.unwrap_or(&en_name), &kind);

    let last_synced_at = read_meta(catalogo, "last_synced_at")?;
    let sources: Vec<String> = read_meta(catalogo, "sources")?
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_else(|| vec!["Digital Extremes".to_string()]);

    let attribution = CatalogAttribution {
        sources,
        license: "CC BY-SA 3.0".to_string(),
        updated_at: last_synced_at,
        notice: "Dados oficiais da Digital Extremes (PublicExport / Drop Tables) e comunidade Warframe Wiki sob licença CC BY-SA 3.0.".to_string(),
    };

    Ok(CatalogItemDetail {
        canonical_id,
        kind,
        subkind,
        rarity,
        mastery_req,
        ducats,
        vaulted,
        craftable,
        name,
        alt_name,
        short_desc,
        effect_template,
        icon_asset,
        metadata,
        owned_qty,
        recipe,
        drop_sources,
        rewards,
        external_ids,
        wiki_url,
        attribution,
    })
}

/// Retorna dados resumidos para o Hover Card flutuante (`topDrops` + `ownedQty` + `metadata`).
pub fn enciclopedia_hover(
    catalogo: &Connection,
    usuario: &Connection,
    canonical_id: &str,
    lang: Option<&str>,
) -> Result<CatalogHoverCard, ApiError> {
    let detail = enciclopedia_detalhe(catalogo, usuario, canonical_id, lang)?;
    let top_drops = detail.drop_sources.into_iter().take(5).collect();
    Ok(CatalogHoverCard {
        canonical_id: detail.canonical_id,
        kind: detail.kind,
        subkind: detail.subkind,
        rarity: detail.rarity,
        name: detail.name,
        alt_name: detail.alt_name,
        short_desc: detail.short_desc,
        icon_asset: detail.icon_asset,
        vaulted: detail.vaulted,
        owned_qty: detail.owned_qty,
        top_drops,
        metadata: detail.metadata,
    })
}

// -----------------------------------------------------------------------------
// Helpers internos de consulta
// -----------------------------------------------------------------------------

struct RawSummaryRow {
    canonical_id: String,
    kind: String,
    subkind: Option<String>,
    rarity: Option<String>,
    name: String,
    alt_name: Option<String>,
    short_desc: Option<String>,
    icon_asset: Option<String>,
    vaulted: Option<bool>,
}

fn collect_summary_rows(rows: &mut rusqlite::Rows<'_>) -> Result<Vec<RawSummaryRow>, ApiError> {
    let mut out = Vec::new();
    while let Some(row) = rows.next()? {
        let vaulted_i: Option<i64> = row.get(8)?;
        out.push(RawSummaryRow {
            canonical_id: row.get(0)?,
            kind: row.get(1)?,
            subkind: row.get(2)?,
            rarity: row.get(3)?,
            name: row.get(4)?,
            alt_name: row.get(5)?,
            short_desc: row.get(6)?,
            icon_asset: row.get(7)?,
            vaulted: vaulted_i.map(|v| v != 0),
        });
    }
    Ok(out)
}

fn build_fts_match_expression(query: &str) -> Option<String> {
    let mut tokens: Vec<String> = Vec::new();
    let mut current = String::new();
    for ch in query.chars() {
        if ch.is_alphanumeric() {
            current.push(ch);
        } else if !current.is_empty() {
            tokens.push(std::mem::take(&mut current));
        }
    }
    if !current.is_empty() {
        tokens.push(current);
    }

    if tokens.is_empty() {
        return None;
    }

    let parts: Vec<String> = tokens
        .into_iter()
        .map(|tok| {
            let escaped = tok.replace('"', "");
            format!("\"{escaped}\"*")
        })
        .collect();
    Some(parts.join(" AND "))
}

fn run_fts_search(
    catalogo: &Connection,
    fts_expr: &str,
    raw_query: &str,
    norm_lang: &str,
    other_lang: &str,
    kind_filter: Option<&str>,
    limit: usize,
) -> Result<Vec<RawSummaryRow>, ApiError> {
    let prefix_pat = format!("{raw_query}%");
    let sql = if kind_filter.is_some() {
        "SELECT c.canonical_id, c.kind, c.subkind, c.rarity,
                COALESCE(t.name, alt.name, c.canonical_id) AS name,
                alt.name AS alt_name,
                COALESCE(t.short_desc, alt.short_desc) AS short_desc,
                c.icon_asset, c.vaulted
         FROM items_fts
         JOIN canonical_items c ON c.canonical_id = items_fts.canonical_id
         LEFT JOIN item_translations t ON t.canonical_id = c.canonical_id AND t.lang = ?2
         LEFT JOIN item_translations alt ON alt.canonical_id = c.canonical_id AND alt.lang = ?3
         WHERE items_fts MATCH ?1
           AND items_fts.lang = ?2
           AND c.kind = ?4
         ORDER BY
           (LOWER(COALESCE(t.name, '')) = LOWER(?5)) DESC,
           (LOWER(COALESCE(t.name, '')) LIKE LOWER(?6)) DESC,
           bm25(items_fts) ASC,
           name COLLATE NOCASE ASC
         LIMIT ?7"
    } else {
        "SELECT c.canonical_id, c.kind, c.subkind, c.rarity,
                COALESCE(t.name, alt.name, c.canonical_id) AS name,
                alt.name AS alt_name,
                COALESCE(t.short_desc, alt.short_desc) AS short_desc,
                c.icon_asset, c.vaulted
         FROM items_fts
         JOIN canonical_items c ON c.canonical_id = items_fts.canonical_id
         LEFT JOIN item_translations t ON t.canonical_id = c.canonical_id AND t.lang = ?2
         LEFT JOIN item_translations alt ON alt.canonical_id = c.canonical_id AND alt.lang = ?3
         WHERE items_fts MATCH ?1
           AND items_fts.lang = ?2
         ORDER BY
           (LOWER(COALESCE(t.name, '')) = LOWER(?4)) DESC,
           (LOWER(COALESCE(t.name, '')) LIKE LOWER(?5)) DESC,
           bm25(items_fts) ASC,
           name COLLATE NOCASE ASC
         LIMIT ?6"
    };

    let mut stmt = catalogo.prepare(sql)?;
    if let Some(k) = kind_filter {
        let mut rows = stmt.query(params![
            fts_expr,
            norm_lang,
            other_lang,
            k,
            raw_query,
            prefix_pat,
            limit as i64
        ])?;
        collect_summary_rows(&mut rows)
    } else {
        let mut rows = stmt.query(params![
            fts_expr,
            norm_lang,
            other_lang,
            raw_query,
            prefix_pat,
            limit as i64
        ])?;
        collect_summary_rows(&mut rows)
    }
}

fn run_like_fallback_search(
    catalogo: &Connection,
    raw_query: &str,
    norm_lang: &str,
    other_lang: &str,
    kind_filter: Option<&str>,
    limit: usize,
) -> Result<Vec<RawSummaryRow>, ApiError> {
    let escaped = raw_query
        .replace('\\', "\\\\")
        .replace('%', "\\%")
        .replace('_', "\\_");
    let like_pat = format!("%{escaped}%");

    let sql = if kind_filter.is_some() {
        "SELECT c.canonical_id, c.kind, c.subkind, c.rarity,
                COALESCE(t.name, alt.name, c.canonical_id) AS name,
                alt.name AS alt_name,
                COALESCE(t.short_desc, alt.short_desc) AS short_desc,
                c.icon_asset, c.vaulted
         FROM canonical_items c
         LEFT JOIN item_translations t ON t.canonical_id = c.canonical_id AND t.lang = ?1
         LEFT JOIN item_translations alt ON alt.canonical_id = c.canonical_id AND alt.lang = ?2
         WHERE c.kind = ?3
           AND (
             LOWER(COALESCE(t.name, '')) LIKE LOWER(?4) ESCAPE '\\'
             OR LOWER(COALESCE(alt.name, '')) LIKE LOWER(?4) ESCAPE '\\'
             OR LOWER(COALESCE(t.short_desc, '')) LIKE LOWER(?4) ESCAPE '\\'
             OR LOWER(c.canonical_id) LIKE LOWER(?4) ESCAPE '\\'
           )
         ORDER BY name COLLATE NOCASE ASC
         LIMIT ?5"
    } else {
        "SELECT c.canonical_id, c.kind, c.subkind, c.rarity,
                COALESCE(t.name, alt.name, c.canonical_id) AS name,
                alt.name AS alt_name,
                COALESCE(t.short_desc, alt.short_desc) AS short_desc,
                c.icon_asset, c.vaulted
         FROM canonical_items c
         LEFT JOIN item_translations t ON t.canonical_id = c.canonical_id AND t.lang = ?1
         LEFT JOIN item_translations alt ON alt.canonical_id = c.canonical_id AND alt.lang = ?2
         WHERE (
             LOWER(COALESCE(t.name, '')) LIKE LOWER(?3) ESCAPE '\\'
             OR LOWER(COALESCE(alt.name, '')) LIKE LOWER(?3) ESCAPE '\\'
             OR LOWER(COALESCE(t.short_desc, '')) LIKE LOWER(?3) ESCAPE '\\'
             OR LOWER(c.canonical_id) LIKE LOWER(?3) ESCAPE '\\'
           )
         ORDER BY name COLLATE NOCASE ASC
         LIMIT ?4"
    };

    let mut stmt = catalogo.prepare(sql)?;
    if let Some(k) = kind_filter {
        let mut rows = stmt.query(params![norm_lang, other_lang, k, like_pat, limit as i64])?;
        collect_summary_rows(&mut rows)
    } else {
        let mut rows = stmt.query(params![norm_lang, other_lang, like_pat, limit as i64])?;
        collect_summary_rows(&mut rows)
    }
}

fn attach_owned_qty(
    catalogo: &Connection,
    usuario: &Connection,
    raw_rows: Vec<RawSummaryRow>,
) -> Result<Vec<CatalogItemSummary>, ApiError> {
    if raw_rows.is_empty() {
        return Ok(Vec::new());
    }
    let inv = ReadOnlyInventoryIndex::load(usuario)?;
    let ext_map = load_external_ids_batch(catalogo, &raw_rows)?;

    let mut out = Vec::with_capacity(raw_rows.len());
    for row in raw_rows {
        let exts = ext_map
            .get(&row.canonical_id)
            .map(Vec::as_slice)
            .unwrap_or(&[]);
        let owned_qty = inv.qty_for(
            &row.canonical_id,
            &row.kind,
            &row.name,
            row.alt_name.as_deref(),
            exts,
        );
        out.push(CatalogItemSummary {
            canonical_id: row.canonical_id,
            kind: row.kind,
            subkind: row.subkind,
            rarity: row.rarity,
            name: row.name,
            alt_name: row.alt_name,
            short_desc: row.short_desc,
            icon_asset: row.icon_asset,
            vaulted: row.vaulted,
            owned_qty,
        });
    }
    Ok(out)
}

fn load_external_ids(
    catalogo: &Connection,
    canonical_id: &str,
) -> Result<Vec<CatalogExternalId>, ApiError> {
    let mut stmt = catalogo.prepare(
        "SELECT source, external_id FROM item_external_ids WHERE canonical_id = ?1 ORDER BY source ASC, external_id ASC",
    )?;
    let mut rows = stmt.query(params![canonical_id])?;
    let mut out = Vec::new();
    while let Some(row) = rows.next()? {
        out.push(CatalogExternalId {
            source: row.get(0)?,
            external_id: row.get(1)?,
        });
    }
    Ok(out)
}

fn load_external_ids_batch(
    catalogo: &Connection,
    items: &[RawSummaryRow],
) -> Result<HashMap<String, Vec<CatalogExternalId>>, ApiError> {
    let ids: HashSet<&str> = items.iter().map(|i| i.canonical_id.as_str()).collect();
    let mut map: HashMap<String, Vec<CatalogExternalId>> = HashMap::new();
    let mut stmt = catalogo.prepare(
        "SELECT canonical_id, source, external_id FROM item_external_ids",
    )?;
    let mut rows = stmt.query([])?;
    while let Some(row) = rows.next()? {
        let cid: String = row.get(0)?;
        if ids.contains(cid.as_str()) {
            map.entry(cid).or_default().push(CatalogExternalId {
                source: row.get(1)?,
                external_id: row.get(2)?,
            });
        }
    }
    Ok(map)
}

fn load_recipe(
    catalogo: &Connection,
    canonical_id: &str,
    norm_lang: &str,
    other_lang: &str,
    inv: &ReadOnlyInventoryIndex,
) -> Result<Option<CatalogRecipe>, ApiError> {
    let header: Option<(i64, i64, u32)> = catalogo
        .query_row(
            "SELECT build_price, build_time_sec, result_qty FROM recipes WHERE result_id = ?1",
            params![canonical_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .optional()?;
    let Some((build_price, build_time_sec, result_qty)) = header else {
        return Ok(None);
    };

    let mut stmt = catalogo.prepare(
        "SELECT ri.ingredient_id, ri.quantity, c.kind, c.icon_asset,
                COALESCE(t.name, alt.name, ri.ingredient_id) AS name,
                alt.name AS alt_name
         FROM recipe_ingredients ri
         JOIN canonical_items c ON c.canonical_id = ri.ingredient_id
         LEFT JOIN item_translations t ON t.canonical_id = c.canonical_id AND t.lang = ?2
         LEFT JOIN item_translations alt ON alt.canonical_id = c.canonical_id AND alt.lang = ?3
         WHERE ri.recipe_id = ?1
         ORDER BY name COLLATE NOCASE ASC",
    )?;
    let mut rows = stmt.query(params![canonical_id, norm_lang, other_lang])?;
    let mut ingredients = Vec::new();
    while let Some(row) = rows.next()? {
        let ing_id: String = row.get(0)?;
        let quantity: u32 = row.get(1)?;
        let kind: String = row.get(2)?;
        let icon_asset: Option<String> = row.get(3)?;
        let name: String = row.get(4)?;
        let alt_name: Option<String> = row.get(5)?;
        let exts = load_external_ids(catalogo, &ing_id)?;
        let owned_qty = inv.qty_for(&ing_id, &kind, &name, alt_name.as_deref(), &exts);
        ingredients.push(CatalogRecipeIngredient {
            canonical_id: ing_id,
            name,
            kind,
            quantity,
            owned_qty,
            icon_asset,
        });
    }

    Ok(Some(CatalogRecipe {
        build_price,
        build_time_sec,
        result_qty,
        ingredients,
    }))
}

fn load_drop_sources(
    catalogo: &Connection,
    canonical_id: &str,
) -> Result<Vec<CatalogDropSource>, ApiError> {
    let mut stmt = catalogo.prepare(
        "SELECT source_type, source_id, source_label, rotation, rarity, chance, map_hash
         FROM item_drop_sources
         WHERE item_id = ?1
         ORDER BY (chance IS NULL) ASC, chance DESC, source_label ASC",
    )?;
    let mut rows = stmt.query(params![canonical_id])?;
    let mut out = Vec::new();
    while let Some(row) = rows.next()? {
        out.push(CatalogDropSource {
            source_type: row.get(0)?,
            source_id: row.get(1)?,
            source_label: row.get(2)?,
            rotation: row.get(3)?,
            rarity: row.get(4)?,
            chance: row.get(5)?,
            map_hash: row.get(6)?,
        });
    }
    Ok(out)
}

fn load_part_aggregated_drops(
    catalogo: &Connection,
    canonical_id: &str,
    norm_lang: &str,
) -> Result<Vec<CatalogDropSource>, ApiError> {
    let mut stmt = catalogo.prepare(
        "SELECT d.source_type, d.source_id, d.source_label,
                COALESCE(t.name, ri.ingredient_id) AS part_name,
                d.rarity, d.chance, d.map_hash
         FROM recipe_ingredients ri
         JOIN item_drop_sources d ON d.item_id = ri.ingredient_id
         LEFT JOIN item_translations t ON t.canonical_id = ri.ingredient_id AND t.lang = ?2
         WHERE ri.recipe_id = ?1
         ORDER BY (d.chance IS NULL) ASC, d.chance DESC, d.source_label ASC
         LIMIT 30",
    )?;
    let mut rows = stmt.query(params![canonical_id, norm_lang])?;
    let mut out = Vec::new();
    while let Some(row) = rows.next()? {
        let part_name: String = row.get(3)?;
        let short_part = part_name
            .split(" — ")
            .last()
            .unwrap_or(&part_name)
            .to_string();
        out.push(CatalogDropSource {
            source_type: row.get(0)?,
            source_id: row.get(1)?,
            source_label: row.get(2)?,
            rotation: Some(short_part),
            rarity: row.get(4)?,
            chance: row.get(5)?,
            map_hash: row.get(6)?,
        });
    }
    Ok(out)
}

fn load_relic_rewards(
    catalogo: &Connection,
    relic_id: &str,
    norm_lang: &str,
    other_lang: &str,
    inv: &ReadOnlyInventoryIndex,
) -> Result<Vec<CatalogRelicReward>, ApiError> {
    let mut stmt = catalogo.prepare(
        "SELECT rr.reward_id, COALESCE(t.name, alt.name, rr.reward_id) AS name,
                alt.name AS alt_name, c.kind, rr.rarity,
                rr.chance_intact, rr.chance_exceptional, rr.chance_flawless, rr.chance_radiant
         FROM relic_rewards rr
         JOIN canonical_items c ON c.canonical_id = rr.reward_id
         LEFT JOIN item_translations t ON t.canonical_id = c.canonical_id AND t.lang = ?2
         LEFT JOIN item_translations alt ON alt.canonical_id = c.canonical_id AND alt.lang = ?3
         WHERE rr.relic_id = ?1
         ORDER BY rr.chance_intact DESC, name COLLATE NOCASE ASC",
    )?;
    let mut rows = stmt.query(params![relic_id, norm_lang, other_lang])?;
    let mut out = Vec::new();
    while let Some(row) = rows.next()? {
        let reward_id: String = row.get(0)?;
        let name: String = row.get(1)?;
        let alt_name: Option<String> = row.get(2)?;
        let kind: String = row.get(3)?;
        let exts = load_external_ids(catalogo, &reward_id)?;
        let owned_qty = inv.qty_for(&reward_id, &kind, &name, alt_name.as_deref(), &exts);
        out.push(CatalogRelicReward {
            canonical_id: reward_id,
            name,
            kind,
            rarity: row.get(4)?,
            chance_intact: row.get(5)?,
            chance_exceptional: row.get(6)?,
            chance_flawless: row.get(7)?,
            chance_radiant: row.get(8)?,
            owned_qty,
        });
    }
    Ok(out)
}

fn read_meta(conn: &Connection, key: &str) -> Result<Option<String>, ApiError> {
    Ok(conn
        .query_row(
            "SELECT value_text FROM catalog_meta WHERE meta_key = ?1",
            params![key],
            |r| r.get(0),
        )
        .optional()?)
}

/// Índice em memória somente-leitura de `usuario.db` (`user_inventory`) para cruzar `ownedQty` sem alterar `usuario.db`.
struct ReadOnlyInventoryIndex {
    pecas: HashMap<String, u32>,
    itens_concluidos: HashSet<String>,
    reliquias: HashMap<String, u32>,
}

impl ReadOnlyInventoryIndex {
    fn load(usuario: &Connection) -> Result<Self, ApiError> {
        let mut pecas = HashMap::new();
        let mut itens_concluidos = HashSet::new();
        let mut reliquias = HashMap::new();

        let mut stmt = usuario.prepare(
            "SELECT kind, item_key, intacta, excepcional, impecavel, radiante, quantidade
             FROM user_inventory",
        )?;
        let mut rows = stmt.query([])?;
        while let Some(row) = rows.next()? {
            let kind: String = row.get(0)?;
            let item_key: String = row.get(1)?;
            let norm_key = item_key.trim().to_ascii_lowercase();
            match kind.as_str() {
                "peca" => {
                    let qty: u32 = row.get(6)?;
                    if qty > 0 {
                        pecas.insert(norm_key, qty);
                    }
                }
                "item_concluido" => {
                    itens_concluidos.insert(norm_key);
                }
                "reliquia" => {
                    let stock = RelicStock {
                        intacta: row.get(2)?,
                        excepcional: row.get(3)?,
                        impecavel: row.get(4)?,
                        radiante: row.get(5)?,
                    };
                    let total = stock.total().min(u64::from(u32::MAX)) as u32;
                    if total > 0 {
                        reliquias.insert(norm_key, total);
                    }
                }
                _ => {}
            }
        }

        Ok(Self {
            pecas,
            itens_concluidos,
            reliquias,
        })
    }

    fn qty_for(
        &self,
        canonical_id: &str,
        kind: &str,
        name: &str,
        alt_name: Option<&str>,
        external_ids: &[CatalogExternalId],
    ) -> u32 {
        let mut keys: Vec<String> = Vec::with_capacity(4 + external_ids.len());
        keys.push(canonical_id.to_ascii_lowercase());
        keys.push(name.to_ascii_lowercase());
        if let Some(alt) = alt_name {
            keys.push(alt.to_ascii_lowercase());
        }
        for ext in external_ids {
            keys.push(ext.external_id.to_ascii_lowercase());
        }

        match kind {
            "relic" => {
                for k in &keys {
                    if let Some(&q) = self.reliquias.get(k) {
                        return q;
                    }
                }
                0
            }
            "part" => {
                for k in &keys {
                    if let Some(&q) = self.pecas.get(k) {
                        return q;
                    }
                }
                0
            }
            "warframe" | "weapon" | "companion" => {
                for k in &keys {
                    if self.itens_concluidos.contains(k) {
                        return 1;
                    }
                }
                0
            }
            _ => {
                for k in &keys {
                    if let Some(&q) = self.pecas.get(k) {
                        return q;
                    }
                    if self.itens_concluidos.contains(k) {
                        return 1;
                    }
                    if let Some(&q) = self.reliquias.get(k) {
                        return q;
                    }
                }
                0
            }
        }
    }
}
