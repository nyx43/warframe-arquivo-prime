use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use serde_json::Value;

pub const LANG_PT_BR: &str = "pt-BR";
pub const LANG_EN: &str = "en";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CatalogStatus {
    pub ready: bool,
    pub schema_version: i64,
    pub total_items: usize,
    pub counts_by_kind: BTreeMap<String, usize>,
    pub languages: Vec<String>,
    pub sources: Vec<String>,
    pub last_synced_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CatalogItemSummary {
    pub canonical_id: String,
    pub kind: String,
    pub subkind: Option<String>,
    pub rarity: Option<String>,
    pub name: String,
    pub alt_name: Option<String>,
    pub short_desc: Option<String>,
    pub icon_asset: Option<String>,
    pub vaulted: Option<bool>,
    pub owned_qty: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CatalogSearchResult {
    pub query: String,
    pub lang: String,
    pub total: usize,
    pub items: Vec<CatalogItemSummary>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CatalogItemList {
    pub page: usize,
    pub limit: usize,
    pub total: usize,
    pub lang: String,
    pub items: Vec<CatalogItemSummary>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CatalogRecipeIngredient {
    pub canonical_id: String,
    pub name: String,
    pub kind: String,
    pub quantity: u32,
    pub owned_qty: u32,
    pub icon_asset: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CatalogRecipe {
    pub build_price: i64,
    pub build_time_sec: i64,
    pub result_qty: u32,
    pub ingredients: Vec<CatalogRecipeIngredient>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CatalogDropSource {
    pub source_type: String,
    pub source_id: String,
    pub source_label: String,
    pub rotation: Option<String>,
    pub rarity: Option<String>,
    pub chance: Option<f64>,
    pub map_hash: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CatalogRelicReward {
    pub canonical_id: String,
    pub name: String,
    pub kind: String,
    pub rarity: String,
    pub chance_intact: f64,
    pub chance_exceptional: f64,
    pub chance_flawless: f64,
    pub chance_radiant: f64,
    pub owned_qty: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct CatalogExternalId {
    pub source: String,
    pub external_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct CatalogAttribution {
    pub sources: Vec<String>,
    pub license: String,
    pub updated_at: Option<String>,
    pub notice: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CatalogItemDetail {
    pub canonical_id: String,
    pub kind: String,
    pub subkind: Option<String>,
    pub rarity: Option<String>,
    pub mastery_req: i64,
    pub ducats: Option<i64>,
    pub vaulted: Option<bool>,
    pub craftable: bool,
    pub name: String,
    pub alt_name: Option<String>,
    pub short_desc: Option<String>,
    pub effect_template: Option<String>,
    pub icon_asset: Option<String>,
    pub metadata: Value,
    pub owned_qty: u32,
    pub recipe: Option<CatalogRecipe>,
    pub drop_sources: Vec<CatalogDropSource>,
    pub rewards: Vec<CatalogRelicReward>,
    pub external_ids: Vec<CatalogExternalId>,
    pub wiki_url: String,
    pub attribution: CatalogAttribution,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct CatalogHoverCard {
    pub canonical_id: String,
    pub kind: String,
    pub subkind: Option<String>,
    pub rarity: Option<String>,
    pub name: String,
    pub alt_name: Option<String>,
    pub short_desc: Option<String>,
    pub icon_asset: Option<String>,
    pub vaulted: Option<bool>,
    pub owned_qty: u32,
    pub top_drops: Vec<CatalogDropSource>,
    pub metadata: Value,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SyncResult {
    pub synced: bool,
    pub mode: String,
    pub status: CatalogStatus,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

/// Normaliza códigos de idioma para `"pt-BR"` ou `"en"`.
pub fn normalize_lang(lang: Option<&str>) -> &'static str {
    match lang.map(str::trim) {
        Some(raw) if raw.eq_ignore_ascii_case("en") || raw.to_ascii_lowercase().starts_with("en-") => {
            LANG_EN
        }
        _ => LANG_PT_BR,
    }
}

pub fn alt_lang(lang: &str) -> &'static str {
    if lang == LANG_EN {
        LANG_PT_BR
    } else {
        LANG_EN
    }
}

/// Normaliza o filtro de `kind` da API (retorna `None` para "todos"/"all"/vazio).
pub fn normalize_kind_filter(kind: Option<&str>) -> Option<String> {
    let raw = kind?.trim().to_ascii_lowercase();
    if raw.is_empty() || raw == "all" || raw == "todos" {
        return None;
    }
    let mapped = match raw.as_str() {
        "warframes" => "warframe",
        "weapons" | "armas" | "arma" => "weapon",
        "companions" | "companheiros" | "companheiro" => "companion",
        "parts" | "pecas" | "peças" | "peca" => "part",
        "mods" => "mod",
        "arcanes" | "arcanos" | "arcano" => "arcane",
        "relics" | "reliquias" | "relíquias" | "reliquia" => "relic",
        "resources" | "recursos" | "recurso" => "resource",
        "nodes" | "nos" | "nós" | "mapa" => "node",
        "enemies" | "inimigos" | "inimigo" => "enemy",
        "equipamentos" => "gear",
        other => other,
    };
    Some(mapped.to_string())
}

/// Converte texto em slug ASCII estável (`a-z`, `0-9`, `-`).
pub fn slugify(input: &str) -> String {
    let folded = strip_diacritics_and_lower(input);
    let mut out = String::with_capacity(folded.len());
    let mut prev_dash = false;
    for ch in folded.chars() {
        if ch.is_ascii_alphanumeric() {
            out.push(ch);
            prev_dash = false;
        } else if !prev_dash && !out.is_empty() {
            out.push('-');
            prev_dash = true;
        }
    }
    while out.ends_with('-') {
        out.pop();
    }
    if out.is_empty() {
        "item".to_string()
    } else {
        out
    }
}

/// Remove diacríticos comuns (PT-BR/latim) e converte para minúsculas ASCII/UTF-8.
pub fn strip_diacritics_and_lower(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for ch in input.chars() {
        let mapped = match ch {
            'á' | 'à' | 'â' | 'ã' | 'ä' | 'å' | 'Á' | 'À' | 'Â' | 'Ã' | 'Ä' | 'Å' => 'a',
            'é' | 'è' | 'ê' | 'ë' | 'É' | 'È' | 'Ê' | 'Ë' => 'e',
            'í' | 'ì' | 'î' | 'ï' | 'Í' | 'Ì' | 'Î' | 'Ï' => 'i',
            'ó' | 'ò' | 'ô' | 'õ' | 'ö' | 'Ó' | 'Ò' | 'Ô' | 'Õ' | 'Ö' => 'o',
            'ú' | 'ù' | 'û' | 'ü' | 'Ú' | 'Ù' | 'Û' | 'Ü' => 'u',
            'ç' | 'Ç' => 'c',
            'ñ' | 'Ñ' => 'n',
            other => {
                for lower in other.to_lowercase() {
                    out.push(lower);
                }
                continue;
            }
        };
        out.push(mapped);
    }
    out
}

/// Sanitiza caracteres de controle literais (0x00..=0x1F) dentro de strings JSON do PublicExport
/// para permitir parsing estrito via `serde_json` (equivalente ao `json.loads(..., strict=False)`).
pub fn sanitize_json_control_chars(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len());
    let mut in_string = false;
    let mut escaped = false;

    for ch in raw.chars() {
        if in_string {
            if escaped {
                out.push(ch);
                escaped = false;
                continue;
            }
            match ch {
                '\\' => {
                    out.push(ch);
                    escaped = true;
                }
                '"' => {
                    out.push(ch);
                    in_string = false;
                }
                '\n' => out.push_str("\\n"),
                '\r' => out.push_str("\\r"),
                '\t' => out.push_str("\\t"),
                c if (c as u32) < 0x20 => {
                    use std::fmt::Write;
                    let _ = write!(&mut out, "\\u{:04x}", c as u32);
                }
                c => out.push(c),
            }
        } else {
            match ch {
                '"' => {
                    out.push(ch);
                    in_string = true;
                }
                c if (c as u32) < 0x20 && c != '\n' && c != '\r' && c != '\t' => {}
                c => out.push(c),
            }
        }
    }
    out
}

/// Normaliza caminhos relativos do mapa (`./assets/...`) para rotas servidas na raiz (`/mapa-estelar-beta/assets/...`).
pub fn normalize_icon_asset(raw: Option<&str>) -> Option<String> {
    let trimmed = raw?.trim();
    if trimmed.is_empty() {
        return None;
    }
    if let Some(rest) = trimmed.strip_prefix("./assets/") {
        return Some(format!("/mapa-estelar-beta/assets/{rest}"));
    }
    if let Some(rest) = trimmed.strip_prefix("assets/") {
        return Some(format!("/mapa-estelar-beta/assets/{rest}"));
    }
    Some(trimmed.to_string())
}

/// Constrói URL externa para a Warframe Wiki oficial com base no título em inglês.
pub fn build_wiki_url(en_name: &str, kind: &str) -> String {
    let clean = if kind == "node" {
        en_name
            .split(" (")
            .next()
            .unwrap_or(en_name)
            .trim()
    } else if kind == "relic" && !en_name.ends_with("Relic") {
        // Warframe Wiki pages for relics are usually e.g. Lith_C15
        en_name.trim()
    } else {
        en_name.trim()
    };

    let mut encoded = String::with_capacity(clean.len());
    for byte in clean.replace(' ', "_").as_bytes() {
        let ch = *byte as char;
        if ch.is_ascii_alphanumeric() || matches!(ch, '_' | '-' | '.' | '~' | ':' | '/') {
            encoded.push(ch);
        } else {
            use std::fmt::Write;
            let _ = write!(&mut encoded, "%{byte:02X}");
        }
    }
    format!("https://wiki.warframe.com/w/{encoded}")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitize_json_escapes_control_chars_inside_strings_only() {
        let broken = "{\n  \"name\": \"Line1\nLine2\tTab\r\x08\",\n  \"ok\": \"already\\nescaped\"\n}";
        let clean = sanitize_json_control_chars(broken);
        let parsed: Value = serde_json::from_str(&clean).expect("sanitized JSON should parse");
        assert_eq!(parsed["name"], "Line1\nLine2\tTab\r\u{0008}");
        assert_eq!(parsed["ok"], "already\nescaped");
    }

    #[test]
    fn slugify_and_diacritics_work() {
        assert_eq!(slugify("Mercúrio / Apollodorus"), "mercurio-apollodorus");
        assert_eq!(slugify("Ash Prime"), "ash-prime");
        assert_eq!(
            strip_diacritics_and_lower("Relíquia Çãõ"),
            "reliquia cao"
        );
    }
}
