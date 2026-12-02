use std::collections::BTreeMap;
use std::fmt;
use std::str::FromStr;

use serde::{Deserialize, Serialize};
use thiserror::Error;

pub const EXPORT_FORMAT: &str = "arquivo-prime-inventario";
pub const EXPORT_VERSION: u32 = 1;
pub const MAX_QTY: u32 = 9999;
pub const REFINEMENT_KEYS: [&str; 4] = ["intacta", "excepcional", "impecavel", "radiante"];
const FORBIDDEN_KEYS: [&str; 3] = ["__proto__", "constructor", "prototype"];

pub const CONFLITO_DETAIL: &str =
    "Já existe um registro com esses dados ou o registro está vinculado a outro.";
pub const VALIDACAO_DETAIL: &str = "Confira os campos enviados.";

/// Representação RFC 9457 `ProblemDetail` compatível com a API Java da Fase 0.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ProblemDetail {
    pub status: u16,
    pub detail: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub campos: Option<BTreeMap<String, String>>,
}

/// Erro de domínio/infraestrutura mapeável diretamente para `ProblemDetail` RFC 9457.
#[derive(Debug, Error, Clone, PartialEq, Eq)]
pub enum ApiError {
    #[error("{VALIDACAO_DETAIL}")]
    Validacao { campos: BTreeMap<String, String> },

    #[error("{recurso} com ID {id} não encontrado.")]
    NaoEncontrado { recurso: String, id: i64 },

    #[error("{recurso} com ID {chave} não encontrado.")]
    NaoEncontradoChave { recurso: String, chave: String },

    #[error("{detail}")]
    Conflito { detail: String },

    #[error("Erro interno: {0}")]
    Interno(String),
}

impl ApiError {
    pub fn validacao(campos: BTreeMap<String, String>) -> Self {
        Self::Validacao { campos }
    }

    pub fn campo(campo: impl Into<String>, mensagem: impl Into<String>) -> Self {
        let mut campos = BTreeMap::new();
        campos.insert(campo.into(), mensagem.into());
        Self::Validacao { campos }
    }

    pub fn nao_encontrado(recurso: impl Into<String>, id: i64) -> Self {
        Self::NaoEncontrado {
            recurso: recurso.into(),
            id,
        }
    }

    pub fn nao_encontrado_chave(
        recurso: impl Into<String>,
        chave: impl Into<String>,
    ) -> Self {
        Self::NaoEncontradoChave {
            recurso: recurso.into(),
            chave: chave.into(),
        }
    }

    pub fn conflito() -> Self {
        Self::Conflito {
            detail: CONFLITO_DETAIL.to_string(),
        }
    }

    pub fn conflito_com(detail: impl Into<String>) -> Self {
        Self::Conflito {
            detail: detail.into(),
        }
    }

    pub fn interno(msg: impl Into<String>) -> Self {
        Self::Interno(msg.into())
    }

    pub fn status_code(&self) -> u16 {
        match self {
            Self::Validacao { .. } => 400,
            Self::NaoEncontrado { .. } | Self::NaoEncontradoChave { .. } => 404,
            Self::Conflito { .. } => 409,
            Self::Interno(_) => 500,
        }
    }

    pub fn to_problem_detail(&self) -> ProblemDetail {
        match self {
            Self::Validacao { campos } => ProblemDetail {
                status: 400,
                detail: VALIDACAO_DETAIL.to_string(),
                campos: Some(campos.clone()),
            },
            Self::NaoEncontrado { recurso, id } => ProblemDetail {
                status: 404,
                detail: format!("{recurso} com ID {id} não encontrado."),
                campos: None,
            },
            Self::NaoEncontradoChave { recurso, chave } => ProblemDetail {
                status: 404,
                detail: format!("{recurso} com ID {chave} não encontrado."),
                campos: None,
            },
            Self::Conflito { detail } => ProblemDetail {
                status: 409,
                detail: detail.clone(),
                campos: None,
            },
            Self::Interno(msg) => ProblemDetail {
                status: 500,
                detail: msg.clone(),
                campos: None,
            },
        }
    }
}

impl Serialize for ApiError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        self.to_problem_detail().serialize(serializer)
    }
}

impl From<rusqlite::Error> for ApiError {
    fn from(err: rusqlite::Error) -> Self {
        if let rusqlite::Error::SqliteFailure(sqlite_err, _) = &err {
            if sqlite_err.code == rusqlite::ErrorCode::ConstraintViolation {
                return Self::conflito();
            }
        }
        Self::interno(err.to_string())
    }
}

impl From<std::io::Error> for ApiError {
    fn from(err: std::io::Error) -> Self {
        Self::interno(err.to_string())
    }
}

impl From<serde_json::Error> for ApiError {
    fn from(err: serde_json::Error) -> Self {
        Self::interno(err.to_string())
    }
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "UPPERCASE")]
pub enum Raridade {
    Comum,
    Incomum,
    Rara,
}

impl Raridade {
    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Comum => "COMUM",
            Self::Incomum => "INCOMUM",
            Self::Rara => "RARA",
        }
    }
}

impl fmt::Display for Raridade {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.as_str())
    }
}

impl FromStr for Raridade {
    type Err = String;

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        match s.trim().to_ascii_uppercase().as_str() {
            "COMUM" => Ok(Self::Comum),
            "INCOMUM" => Ok(Self::Incomum),
            "RARA" => Ok(Self::Rara),
            other => Err(format!("Raridade inválida: {other}")),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "camelCase")]
pub struct WarframePrimeEntrada {
    #[serde(default)]
    pub nome: Option<String>,
}

impl WarframePrimeEntrada {
    pub fn new(nome: impl Into<String>) -> Self {
        Self {
            nome: Some(nome.into()),
        }
    }

    pub fn validate(&self) -> Result<String, ApiError> {
        let mut campos = BTreeMap::new();
        let trimmed = validate_text_field(
            &self.nome,
            "nome",
            "Informe o nome.",
            100,
            "Use até 100 caracteres.",
            &mut campos,
        );
        finish_validation(campos, trimmed)
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct WarframePrimeSaida {
    pub id: i64,
    pub nome: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "camelCase")]
pub struct PecaPrimeEntrada {
    #[serde(default)]
    pub nome: Option<String>,
    #[serde(default)]
    pub warframe_id: Option<i64>,
}

impl PecaPrimeEntrada {
    pub fn new(nome: impl Into<String>, warframe_id: i64) -> Self {
        Self {
            nome: Some(nome.into()),
            warframe_id: Some(warframe_id),
        }
    }

    pub fn validate(&self) -> Result<(String, i64), ApiError> {
        let mut campos = BTreeMap::new();
        let nome = validate_text_field(
            &self.nome,
            "nome",
            "Informe o nome.",
            120,
            "Use até 120 caracteres.",
            &mut campos,
        );
        let warframe_id = validate_positive_id(
            self.warframe_id,
            "warframeId",
            "Informe o ID do Warframe Prime.",
            &mut campos,
        );
        finish_validation(campos, (nome, warframe_id))
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct PecaPrimeSaida {
    pub id: i64,
    pub nome: String,
    pub warframe_id: i64,
    pub warframe_nome: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "camelCase")]
pub struct ReliquiaEntrada {
    #[serde(default)]
    pub codigo: Option<String>,
}

impl ReliquiaEntrada {
    pub fn new(codigo: impl Into<String>) -> Self {
        Self {
            codigo: Some(codigo.into()),
        }
    }

    pub fn validate(&self) -> Result<String, ApiError> {
        let mut campos = BTreeMap::new();
        let codigo = validate_text_field(
            &self.codigo,
            "codigo",
            "Informe o código.",
            40,
            "Use até 40 caracteres.",
            &mut campos,
        );
        finish_validation(campos, codigo)
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ReliquiaSaida {
    pub id: i64,
    pub codigo: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
#[serde(rename_all = "camelCase")]
pub struct RecompensaEntrada {
    #[serde(default)]
    pub peca_id: Option<i64>,
    #[serde(default)]
    pub reliquia_id: Option<i64>,
    #[serde(default)]
    pub raridade: Option<Raridade>,
    #[serde(default)]
    pub chance_percentual: Option<f64>,
}

impl RecompensaEntrada {
    pub fn new(
        peca_id: i64,
        reliquia_id: i64,
        raridade: Raridade,
        chance_percentual: f64,
    ) -> Self {
        Self {
            peca_id: Some(peca_id),
            reliquia_id: Some(reliquia_id),
            raridade: Some(raridade),
            chance_percentual: Some(chance_percentual),
        }
    }

    pub fn validate(&self) -> Result<(i64, i64, Raridade, f64), ApiError> {
        let mut campos = BTreeMap::new();
        let peca_id = validate_positive_id(
            self.peca_id,
            "pecaId",
            "Informe o ID da peça.",
            &mut campos,
        );
        let reliquia_id = validate_positive_id(
            self.reliquia_id,
            "reliquiaId",
            "Informe o ID da relíquia.",
            &mut campos,
        );
        let raridade = match self.raridade {
            Some(r) => r,
            None => {
                campos.insert("raridade".to_string(), "Informe a raridade.".to_string());
                Raridade::Comum
            }
        };
        let chance = validate_chance_percentual(self.chance_percentual, &mut campos);
        finish_validation(campos, (peca_id, reliquia_id, raridade, chance))
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct RecompensaSaida {
    pub id: i64,
    pub peca_id: i64,
    pub peca_nome: String,
    pub reliquia_id: i64,
    pub reliquia_codigo: String,
    pub raridade: Raridade,
    pub chance_percentual: f64,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
pub struct RelicStock {
    #[serde(default)]
    pub intacta: u32,
    #[serde(default)]
    pub excepcional: u32,
    #[serde(default)]
    pub impecavel: u32,
    #[serde(default)]
    pub radiante: u32,
}

impl RelicStock {
    pub fn clamped(self) -> Self {
        Self {
            intacta: self.intacta.min(MAX_QTY),
            excepcional: self.excepcional.min(MAX_QTY),
            impecavel: self.impecavel.min(MAX_QTY),
            radiante: self.radiante.min(MAX_QTY),
        }
    }

    pub fn total(&self) -> u64 {
        u64::from(self.intacta)
            + u64::from(self.excepcional)
            + u64::from(self.impecavel)
            + u64::from(self.radiante)
    }

    pub fn merge_max(self, other: Self) -> Self {
        Self {
            intacta: self.intacta.max(other.intacta).min(MAX_QTY),
            excepcional: self.excepcional.max(other.excepcional).min(MAX_QTY),
            impecavel: self.impecavel.max(other.impecavel).min(MAX_QTY),
            radiante: self.radiante.max(other.radiante).min(MAX_QTY),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "camelCase")]
pub struct Inventario {
    #[serde(default)]
    pub pecas: BTreeMap<String, u32>,
    #[serde(default)]
    pub itens_concluidos: Vec<String>,
    #[serde(default)]
    pub reliquias: BTreeMap<String, RelicStock>,
}

impl Inventario {
    pub fn normalize(&self) -> Self {
        let mut pecas = BTreeMap::new();
        for (key, &qty) in &self.pecas {
            let trimmed = key.trim();
            if trimmed.is_empty() || is_forbidden_key(trimmed) {
                continue;
            }
            let clamped = qty.min(MAX_QTY);
            if clamped > 0 {
                pecas.insert(trimmed.to_string(), clamped);
            }
        }

        let mut itens_set = std::collections::BTreeSet::new();
        for item in &self.itens_concluidos {
            let trimmed = item.trim();
            if !trimmed.is_empty() && !is_forbidden_key(trimmed) {
                itens_set.insert(trimmed.to_string());
            }
        }
        let itens_concluidos = itens_set.into_iter().collect();

        let mut reliquias = BTreeMap::new();
        for (relic_id, &stock) in &self.reliquias {
            let trimmed = relic_id.trim();
            if trimmed.is_empty() || is_forbidden_key(trimmed) {
                continue;
            }
            let clamped = stock.clamped();
            if clamped.total() > 0 {
                reliquias.insert(trimmed.to_string(), clamped);
            }
        }

        Self {
            pecas,
            itens_concluidos,
            reliquias,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct InventarioExport {
    pub formato: String,
    pub versao: u32,
    pub exportado_em: String,
    pub pecas: BTreeMap<String, u32>,
    pub itens_concluidos: Vec<String>,
    pub reliquias: BTreeMap<String, RelicStock>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ImportarInventarioResultado {
    pub inventario: Inventario,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub backup_path: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "camelCase")]
pub struct MigracaoCounts {
    pub total_pecas_entrada: usize,
    pub soma_quantidades_pecas: u64,
    pub total_itens_concluidos_entrada: usize,
    pub total_reliquias_entrada: usize,
    pub soma_quantidades_reliquias: u64,
    pub total_pecas_gravadas: usize,
    pub soma_quantidades_pecas_gravadas: u64,
    pub total_itens_concluidos_gravados: usize,
    pub total_reliquias_gravadas: usize,
    pub soma_quantidades_reliquias_gravadas: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct MigracaoResultado {
    pub migrated: bool,
    pub already_migrated: bool,
    pub fingerprint: String,
    pub counts: MigracaoCounts,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub backup_path: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct UserConfig {
    #[serde(default = "default_tema")]
    pub tema: String,
    #[serde(default = "default_idioma")]
    pub idioma: String,
    #[serde(default, flatten)]
    pub preferencias: BTreeMap<String, serde_json::Value>,
}

impl Default for UserConfig {
    fn default() -> Self {
        Self {
            tema: default_tema(),
            idioma: default_idioma(),
            preferencias: BTreeMap::new(),
        }
    }
}

fn default_tema() -> String {
    "dark".to_string()
}

fn default_idioma() -> String {
    "pt-BR".to_string()
}

pub fn is_forbidden_key(key: &str) -> bool {
    FORBIDDEN_KEYS.contains(&key)
}

fn validate_text_field(
    value: &Option<String>,
    field: &str,
    empty_msg: &str,
    max_len: usize,
    max_msg: &str,
    campos: &mut BTreeMap<String, String>,
) -> String {
    match value {
        None => {
            campos.insert(field.to_string(), empty_msg.to_string());
            String::new()
        }
        Some(raw) => {
            let trimmed = raw.trim();
            if trimmed.is_empty() {
                campos.insert(field.to_string(), empty_msg.to_string());
                String::new()
            } else if trimmed.chars().count() > max_len {
                campos.insert(field.to_string(), max_msg.to_string());
                String::new()
            } else {
                trimmed.to_string()
            }
        }
    }
}

fn validate_positive_id(
    value: Option<i64>,
    field: &str,
    missing_msg: &str,
    campos: &mut BTreeMap<String, String>,
) -> i64 {
    match value {
        None => {
            campos.insert(field.to_string(), missing_msg.to_string());
            0
        }
        Some(id) if id <= 0 => {
            campos.insert(field.to_string(), "Use um ID positivo.".to_string());
            0
        }
        Some(id) => id,
    }
}

fn validate_chance_percentual(
    value: Option<f64>,
    campos: &mut BTreeMap<String, String>,
) -> f64 {
    let Some(v) = value else {
        campos.insert(
            "chancePercentual".to_string(),
            "Informe a chance percentual.".to_string(),
        );
        return 0.0;
    };

    if !v.is_finite() || v <= 0.0 {
        campos.insert(
            "chancePercentual".to_string(),
            "A chance deve ser maior que 0.".to_string(),
        );
        return 0.0;
    }

    if v > 100.0 {
        campos.insert(
            "chancePercentual".to_string(),
            "A chance deve ser de até 100.".to_string(),
        );
        return 0.0;
    }

    let scaled = v * 100.0;
    if (scaled - scaled.round()).abs() >= 1e-6 {
        campos.insert(
            "chancePercentual".to_string(),
            "Use até duas casas decimais.".to_string(),
        );
        return 0.0;
    }

    scaled.round() / 100.0
}

fn finish_validation<T>(campos: BTreeMap<String, String>, value: T) -> Result<T, ApiError> {
    if campos.is_empty() {
        Ok(value)
    } else {
        Err(ApiError::validacao(campos))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn raridade_roundtrip_and_serde() {
        assert_eq!("comum".parse::<Raridade>(), Ok(Raridade::Comum));
        assert_eq!("INCOMUM".parse::<Raridade>(), Ok(Raridade::Incomum));
        assert_eq!("Rara".parse::<Raridade>(), Ok(Raridade::Rara));
        assert!("MITICA".parse::<Raridade>().is_err());

        let json = serde_json::to_string(&Raridade::Rara).unwrap();
        assert_eq!(json, "\"RARA\"");
    }

    #[test]
    fn inventario_normalize_drops_zeroes_and_forbidden_keys() {
        let mut raw = Inventario::default();
        raw.pecas.insert("  nova-prime-neuroptics  ".into(), 12_000);
        raw.pecas.insert("zero-part".into(), 0);
        raw.pecas.insert("__proto__".into(), 5);
        raw.pecas.insert("   ".into(), 2);
        raw.itens_concluidos = vec![
            " wisp-prime ".into(),
            "wisp-prime".into(),
            "constructor".into(),
            "".into(),
        ];
        raw.reliquias.insert(
            "Lith C15".into(),
            RelicStock {
                intacta: 10_050,
                excepcional: 0,
                impecavel: 0,
                radiante: 0,
            },
        );
        raw.reliquias.insert("Neo Empty".into(), RelicStock::default());

        let norm = raw.normalize();
        assert_eq!(norm.pecas.get("nova-prime-neuroptics"), Some(&MAX_QTY));
        assert_eq!(norm.pecas.len(), 1);
        assert_eq!(norm.itens_concluidos, vec!["wisp-prime".to_string()]);
        assert_eq!(norm.reliquias.len(), 1);
        assert_eq!(norm.reliquias.get("Lith C15").unwrap().intacta, MAX_QTY);
    }

    #[test]
    fn problem_detail_serialization_exact() {
        let e404 = ApiError::nao_encontrado("Peça Prime", 42);
        let v404 = serde_json::to_value(&e404).unwrap();
        assert_eq!(v404["status"], 404);
        assert_eq!(v404["detail"], "Peça Prime com ID 42 não encontrado.");
        assert!(v404.get("campos").is_none());

        let e400 = ApiError::campo("codigo", "Informe o código.");
        let v400 = serde_json::to_value(&e400).unwrap();
        assert_eq!(v400["status"], 400);
        assert_eq!(v400["detail"], "Confira os campos enviados.");
        assert_eq!(v400["campos"]["codigo"], "Informe o código.");
    }
}
