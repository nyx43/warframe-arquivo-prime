use std::process::Stdio;
use std::sync::Arc;
use std::time::Duration;

use arquivo_prime_core::{
    ApiError, CoreService, ImportarInventarioResultado, Inventario, InventarioExport,
    MigracaoResultado, PecaPrimeEntrada, PecaPrimeSaida, RecompensaEntrada, RecompensaSaida,
    ReliquiaEntrada, ReliquiaSaida, UserConfig, WarframePrimeEntrada, WarframePrimeSaida,
};
use axum::extract::{Path, Query, State};
use axum::http::{header, HeaderMap, HeaderValue, Method, StatusCode};
use axum::response::IntoResponse;
use axum::routing::{get, post};
use axum::{Json, Router};
use serde::{Deserialize, Serialize};
use tokio::process::Command;
use tokio::sync::Mutex;
use tower_http::cors::{AllowOrigin, CorsLayer};
use tower_http::services::ServeDir;

use crate::config::ServerConfig;
use crate::error::{ensure_json_content_type, ApiJson, RawJsonBody, ServerError};

const CATALOGO_UPDATE_TIMEOUT_SECS: u64 = 100;

#[derive(Clone)]
pub struct AppState {
    pub core: CoreService,
    pub config: Arc<ServerConfig>,
    pub catalogo_lock: Arc<Mutex<()>>,
}

impl AppState {
    pub fn new(core: CoreService, config: ServerConfig) -> Self {
        Self {
            core,
            config: Arc::new(config),
            catalogo_lock: Arc::new(Mutex::new(())),
        }
    }
}

#[derive(Debug, Serialize)]
struct SaudeResposta {
    status: &'static str,
    backend: &'static str,
    version: &'static str,
}

#[derive(Debug, Deserialize)]
struct PecaQuery {
    #[serde(rename = "warframeId")]
    warframe_id: Option<String>,
}

#[derive(Debug, Deserialize)]
struct RecompensaQuery {
    #[serde(rename = "pecaId")]
    peca_id: Option<String>,
}

pub fn build_router(state: AppState) -> Router {
    let static_service =
        ServeDir::new(&state.config.static_dir).append_index_html_on_directories(true);

    let api_router = Router::new()
        .route("/saude", get(saude))
        .route("/catalogo", get(consultar_catalogo))
        .route("/catalogo/atualizar", post(atualizar_catalogo))
        .route("/warframes", get(listar_warframes).post(criar_warframe))
        .route(
            "/warframes/{id}",
            get(buscar_warframe)
                .put(atualizar_warframe)
                .delete(excluir_warframe),
        )
        .route("/pecas", get(listar_pecas).post(criar_peca))
        .route(
            "/pecas/{id}",
            get(buscar_peca).put(atualizar_peca).delete(excluir_peca),
        )
        .route("/reliquias", get(listar_reliquias).post(criar_reliquia))
        .route(
            "/reliquias/{id}",
            get(buscar_reliquia)
                .put(atualizar_reliquia)
                .delete(excluir_reliquia),
        )
        .route("/recompensas", get(listar_recompensas).post(criar_recompensa))
        .route(
            "/recompensas/{id}",
            get(buscar_recompensa)
                .put(atualizar_recompensa)
                .delete(excluir_recompensa),
        )
        .route("/inventario", get(obter_inventario).put(salvar_inventario))
        .route("/inventario/exportar", get(exportar_inventario))
        .route("/inventario/importar", post(importar_inventario))
        .route("/inventario/migrar-navegador", post(migrar_navegador))
        .route("/config", get(obter_config).put(salvar_config))
        .fallback(api_not_found);

    let mut router = Router::new()
        .nest("/api", api_router)
        .fallback_service(static_service)
        .with_state(state.clone());

    if let Some(cors_layer) = build_cors_layer(&state.config.cors_origins) {
        router = router.layer(cors_layer);
    }

    router
}

fn build_cors_layer(origins: &[String]) -> Option<CorsLayer> {
    if origins.is_empty() {
        return None;
    }

    let allow_origin = if origins.iter().any(|o| o == "*") {
        AllowOrigin::any()
    } else {
        let parsed: Vec<HeaderValue> = origins
            .iter()
            .filter_map(|o| HeaderValue::from_str(o).ok())
            .collect();
        if parsed.is_empty() {
            return None;
        }
        AllowOrigin::list(parsed)
    };

    Some(
        CorsLayer::new()
            .allow_origin(allow_origin)
            .allow_methods([
                Method::GET,
                Method::POST,
                Method::PUT,
                Method::DELETE,
                Method::OPTIONS,
            ])
            .allow_headers([header::CONTENT_TYPE, header::ACCEPT])
            .expose_headers([header::LOCATION]),
    )
}

async fn run_blocking<F, T>(f: F) -> Result<T, ServerError>
where
    F: FnOnce() -> Result<T, ApiError> + Send + 'static,
    T: Send + 'static,
{
    tokio::task::spawn_blocking(f)
        .await
        .map_err(|err| {
            ServerError::Core(ApiError::interno(format!(
                "Falha ao executar operação síncrona: {err}"
            )))
        })?
        .map_err(ServerError::Core)
}

fn parse_path_id(raw: &str) -> Result<i64, ServerError> {
    raw.parse::<i64>()
        .map_err(|_| ServerError::bad_request_field("id", "Use um ID numérico válido."))
}

fn parse_optional_query_id(raw: Option<String>, field: &str) -> Result<Option<i64>, ServerError> {
    match raw {
        None => Ok(None),
        Some(val) if val.trim().is_empty() => Ok(None),
        Some(val) => val
            .trim()
            .parse::<i64>()
            .map(Some)
            .map_err(|_| ServerError::bad_request_field(field, "Use um ID numérico válido.")),
    }
}

async fn api_not_found() -> ServerError {
    ServerError::not_found("Rota da API não encontrada.")
}

async fn saude() -> Json<SaudeResposta> {
    Json(SaudeResposta {
        status: "ok",
        backend: "rust",
        version: env!("CARGO_PKG_VERSION"),
    })
}

async fn consultar_catalogo(State(state): State<AppState>) -> Result<impl IntoResponse, ServerError> {
    let Some(path) = &state.config.catalogo_arquivo else {
        return Err(ServerError::service_unavailable(
            "Catálogo não configurado neste ambiente.",
        ));
    };

    let bytes = tokio::fs::read(path).await.map_err(|_| {
        ServerError::service_unavailable("Arquivo de catálogo indisponível no momento.")
    })?;

    Ok((
        StatusCode::OK,
        [
            (header::CONTENT_TYPE, "application/json"),
            (header::CACHE_CONTROL, "no-cache"),
        ],
        bytes,
    ))
}

async fn atualizar_catalogo(
    State(state): State<AppState>,
    headers: HeaderMap,
) -> Result<StatusCode, ServerError> {
    ensure_json_content_type(&headers)?;

    let (Some(arquivo), Some(script)) = (
        &state.config.warframe_catalogo_arquivo,
        &state.config.warframe_catalogo_script,
    ) else {
        return Err(ServerError::service_unavailable(
            "Este ambiente usa o catálogo incluído no projeto. Consulte o README para atualizá-lo.",
        ));
    };

    let script_exists = tokio::fs::metadata(script)
        .await
        .map(|m| m.is_file())
        .unwrap_or(false);
    if !script_exists {
        return Err(ServerError::service_unavailable(
            "Este ambiente usa o catálogo incluído no projeto. Consulte o README para atualizá-lo.",
        ));
    }

    let Ok(_guard) = state.catalogo_lock.try_lock() else {
        return Err(ServerError::conflict(
            "O catálogo já está sendo atualizado.",
        ));
    };

    let mut cmd = Command::new("python3");
    cmd.arg(script)
        .arg("--saida")
        .arg(arquivo)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .kill_on_drop(true);

    let child = cmd.spawn().map_err(|_| {
        ServerError::bad_gateway(
            "A atualização nas fontes oficiais falhou. O catálogo anterior continua disponível.",
        )
    })?;

    let output = tokio::time::timeout(
        Duration::from_secs(CATALOGO_UPDATE_TIMEOUT_SECS),
        child.wait_with_output(),
    )
    .await
    .map_err(|_| {
        ServerError::bad_gateway(
            "A atualização nas fontes oficiais falhou. O catálogo anterior continua disponível.",
        )
    })?
    .map_err(|_| {
        ServerError::bad_gateway(
            "A atualização nas fontes oficiais falhou. O catálogo anterior continua disponível.",
        )
    })?;

    if !output.status.success() {
        return Err(ServerError::bad_gateway(
            "A atualização nas fontes oficiais falhou. O catálogo anterior continua disponível.",
        ));
    }

    Ok(StatusCode::NO_CONTENT)
}

// -------------------------------------------------------------------------
// Warframes Prime
// -------------------------------------------------------------------------

async fn listar_warframes(
    State(state): State<AppState>,
) -> Result<Json<Vec<WarframePrimeSaida>>, ServerError> {
    let core = state.core;
    let items = run_blocking(move || core.listar_warframes()).await?;
    Ok(Json(items))
}

async fn buscar_warframe(
    State(state): State<AppState>,
    Path(raw_id): Path<String>,
) -> Result<Json<WarframePrimeSaida>, ServerError> {
    let id = parse_path_id(&raw_id)?;
    let core = state.core;
    let item = run_blocking(move || core.buscar_warframe(id)).await?;
    Ok(Json(item))
}

async fn criar_warframe(
    State(state): State<AppState>,
    ApiJson(entrada): ApiJson<WarframePrimeEntrada>,
) -> Result<impl IntoResponse, ServerError> {
    let core = state.core;
    let created = run_blocking(move || core.criar_warframe(&entrada)).await?;
    let location = format!("/api/warframes/{}", created.id);
    Ok((
        StatusCode::CREATED,
        [(header::LOCATION, location)],
        Json(created),
    ))
}

async fn atualizar_warframe(
    State(state): State<AppState>,
    Path(raw_id): Path<String>,
    ApiJson(entrada): ApiJson<WarframePrimeEntrada>,
) -> Result<Json<WarframePrimeSaida>, ServerError> {
    let id = parse_path_id(&raw_id)?;
    let core = state.core;
    let updated = run_blocking(move || core.atualizar_warframe(id, &entrada)).await?;
    Ok(Json(updated))
}

async fn excluir_warframe(
    State(state): State<AppState>,
    Path(raw_id): Path<String>,
) -> Result<StatusCode, ServerError> {
    let id = parse_path_id(&raw_id)?;
    let core = state.core;
    run_blocking(move || core.excluir_warframe(id)).await?;
    Ok(StatusCode::NO_CONTENT)
}

// -------------------------------------------------------------------------
// Peças Prime
// -------------------------------------------------------------------------

async fn listar_pecas(
    State(state): State<AppState>,
    Query(query): Query<PecaQuery>,
) -> Result<Json<Vec<PecaPrimeSaida>>, ServerError> {
    let warframe_id = parse_optional_query_id(query.warframe_id, "warframeId")?;
    let core = state.core;
    let items = run_blocking(move || core.listar_pecas(warframe_id)).await?;
    Ok(Json(items))
}

async fn buscar_peca(
    State(state): State<AppState>,
    Path(raw_id): Path<String>,
) -> Result<Json<PecaPrimeSaida>, ServerError> {
    let id = parse_path_id(&raw_id)?;
    let core = state.core;
    let item = run_blocking(move || core.buscar_peca(id)).await?;
    Ok(Json(item))
}

async fn criar_peca(
    State(state): State<AppState>,
    ApiJson(entrada): ApiJson<PecaPrimeEntrada>,
) -> Result<impl IntoResponse, ServerError> {
    let core = state.core;
    let created = run_blocking(move || core.criar_peca(&entrada)).await?;
    let location = format!("/api/pecas/{}", created.id);
    Ok((
        StatusCode::CREATED,
        [(header::LOCATION, location)],
        Json(created),
    ))
}

async fn atualizar_peca(
    State(state): State<AppState>,
    Path(raw_id): Path<String>,
    ApiJson(entrada): ApiJson<PecaPrimeEntrada>,
) -> Result<Json<PecaPrimeSaida>, ServerError> {
    let id = parse_path_id(&raw_id)?;
    let core = state.core;
    let updated = run_blocking(move || core.atualizar_peca(id, &entrada)).await?;
    Ok(Json(updated))
}

async fn excluir_peca(
    State(state): State<AppState>,
    Path(raw_id): Path<String>,
) -> Result<StatusCode, ServerError> {
    let id = parse_path_id(&raw_id)?;
    let core = state.core;
    run_blocking(move || core.excluir_peca(id)).await?;
    Ok(StatusCode::NO_CONTENT)
}

// -------------------------------------------------------------------------
// Relíquias
// -------------------------------------------------------------------------

async fn listar_reliquias(
    State(state): State<AppState>,
) -> Result<Json<Vec<ReliquiaSaida>>, ServerError> {
    let core = state.core;
    let items = run_blocking(move || core.listar_reliquias()).await?;
    Ok(Json(items))
}

async fn buscar_reliquia(
    State(state): State<AppState>,
    Path(raw_id): Path<String>,
) -> Result<Json<ReliquiaSaida>, ServerError> {
    let id = parse_path_id(&raw_id)?;
    let core = state.core;
    let item = run_blocking(move || core.buscar_reliquia(id)).await?;
    Ok(Json(item))
}

async fn criar_reliquia(
    State(state): State<AppState>,
    ApiJson(entrada): ApiJson<ReliquiaEntrada>,
) -> Result<impl IntoResponse, ServerError> {
    let core = state.core;
    let created = run_blocking(move || core.criar_reliquia(&entrada)).await?;
    let location = format!("/api/reliquias/{}", created.id);
    Ok((
        StatusCode::CREATED,
        [(header::LOCATION, location)],
        Json(created),
    ))
}

async fn atualizar_reliquia(
    State(state): State<AppState>,
    Path(raw_id): Path<String>,
    ApiJson(entrada): ApiJson<ReliquiaEntrada>,
) -> Result<Json<ReliquiaSaida>, ServerError> {
    let id = parse_path_id(&raw_id)?;
    let core = state.core;
    let updated = run_blocking(move || core.atualizar_reliquia(id, &entrada)).await?;
    Ok(Json(updated))
}

async fn excluir_reliquia(
    State(state): State<AppState>,
    Path(raw_id): Path<String>,
) -> Result<StatusCode, ServerError> {
    let id = parse_path_id(&raw_id)?;
    let core = state.core;
    run_blocking(move || core.excluir_reliquia(id)).await?;
    Ok(StatusCode::NO_CONTENT)
}

// -------------------------------------------------------------------------
// Recompensas
// -------------------------------------------------------------------------

async fn listar_recompensas(
    State(state): State<AppState>,
    Query(query): Query<RecompensaQuery>,
) -> Result<Json<Vec<RecompensaSaida>>, ServerError> {
    let peca_id = parse_optional_query_id(query.peca_id, "pecaId")?;
    let core = state.core;
    let items = run_blocking(move || core.listar_recompensas(peca_id)).await?;
    Ok(Json(items))
}

async fn buscar_recompensa(
    State(state): State<AppState>,
    Path(raw_id): Path<String>,
) -> Result<Json<RecompensaSaida>, ServerError> {
    let id = parse_path_id(&raw_id)?;
    let core = state.core;
    let item = run_blocking(move || core.buscar_recompensa(id)).await?;
    Ok(Json(item))
}

async fn criar_recompensa(
    State(state): State<AppState>,
    ApiJson(entrada): ApiJson<RecompensaEntrada>,
) -> Result<impl IntoResponse, ServerError> {
    let core = state.core;
    let created = run_blocking(move || core.criar_recompensa(&entrada)).await?;
    let location = format!("/api/recompensas/{}", created.id);
    Ok((
        StatusCode::CREATED,
        [(header::LOCATION, location)],
        Json(created),
    ))
}

async fn atualizar_recompensa(
    State(state): State<AppState>,
    Path(raw_id): Path<String>,
    ApiJson(entrada): ApiJson<RecompensaEntrada>,
) -> Result<Json<RecompensaSaida>, ServerError> {
    let id = parse_path_id(&raw_id)?;
    let core = state.core;
    let updated = run_blocking(move || core.atualizar_recompensa(id, &entrada)).await?;
    Ok(Json(updated))
}

async fn excluir_recompensa(
    State(state): State<AppState>,
    Path(raw_id): Path<String>,
) -> Result<StatusCode, ServerError> {
    let id = parse_path_id(&raw_id)?;
    let core = state.core;
    run_blocking(move || core.excluir_recompensa(id)).await?;
    Ok(StatusCode::NO_CONTENT)
}

// -------------------------------------------------------------------------
// Inventário, Exportação, Importação, Migração e Configurações
// -------------------------------------------------------------------------

async fn obter_inventario(State(state): State<AppState>) -> Result<Json<Inventario>, ServerError> {
    let core = state.core;
    let inv = run_blocking(move || core.obter_inventario()).await?;
    Ok(Json(inv))
}

async fn salvar_inventario(
    State(state): State<AppState>,
    ApiJson(inventario): ApiJson<Inventario>,
) -> Result<Json<Inventario>, ServerError> {
    let core = state.core;
    let saved = run_blocking(move || core.salvar_inventario(&inventario)).await?;
    Ok(Json(saved))
}

async fn exportar_inventario(
    State(state): State<AppState>,
) -> Result<Json<InventarioExport>, ServerError> {
    let core = state.core;
    let export = run_blocking(move || core.exportar_inventario()).await?;
    Ok(Json(export))
}

async fn importar_inventario(
    State(state): State<AppState>,
    RawJsonBody(raw_json): RawJsonBody,
) -> Result<Json<ImportarInventarioResultado>, ServerError> {
    let core = state.core;
    let res = run_blocking(move || core.importar_inventario(&raw_json)).await?;
    Ok(Json(res))
}

async fn migrar_navegador(
    State(state): State<AppState>,
    RawJsonBody(raw_payload): RawJsonBody,
) -> Result<Json<MigracaoResultado>, ServerError> {
    let core = state.core;
    let res = run_blocking(move || core.migrar_navegador(&raw_payload)).await?;
    Ok(Json(res))
}

async fn obter_config(State(state): State<AppState>) -> Result<Json<UserConfig>, ServerError> {
    let core = state.core;
    let cfg = run_blocking(move || core.obter_config()).await?;
    Ok(Json(cfg))
}

async fn salvar_config(
    State(state): State<AppState>,
    ApiJson(config): ApiJson<UserConfig>,
) -> Result<Json<UserConfig>, ServerError> {
    let core = state.core;
    let saved = run_blocking(move || core.salvar_config(&config)).await?;
    Ok(Json(saved))
}
