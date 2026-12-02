use std::fs;
use std::net::{IpAddr, Ipv4Addr};
use std::path::{Path, PathBuf};
use std::sync::Arc;

use arquivo_prime_core::{AppPaths, CoreService, DatabaseManager};
use arquivo_prime_server::{build_router, AppState, ServerConfig};
use axum::body::Body;
use axum::http::{header, Method, Request, StatusCode};
use http_body_util::BodyExt;
use serde_json::{json, Value};
use tower::ServiceExt;

struct EnciclopediaHarness {
    _tmp_dir: PathBuf,
    app: axum::Router,
    state: AppState,
}

impl EnciclopediaHarness {
    fn new() -> Self {
        let unique = format!(
            "arquivo-prime-enciclopedia-test-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        );
        let root = std::env::temp_dir().join(unique);
        let repo_root = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../..");

        let static_dir = repo_root.join("warframe-api/src/main/resources/static");
        let web_dir = repo_root.join("arquivo-prime-rs/web");
        let catalogo_arquivo = Some(repo_root.join("warframe-api/src/main/resources/catalogo/warframe.json"));
        let dados_reais_arquivo = Some(static_dir.join("mapa-estelar-beta/dados-reais.json"));
        let fixtures_dir = Some(repo_root.join("tests/fixtures"));

        let paths = AppPaths::from_root(root.join("app"));
        let db = Arc::new(DatabaseManager::open(paths).unwrap());
        let core = CoreService::new(db);
        let config = ServerConfig {
            bind_addr: IpAddr::V4(Ipv4Addr::LOCALHOST),
            port: 0,
            cors_origins: vec![],
            static_dir,
            web_dir,
            catalogo_arquivo,
            dados_reais_arquivo,
            fixtures_dir,
            warframe_catalogo_arquivo: None,
            warframe_catalogo_script: None,
        };
        let state = AppState::new(core, config);
        let app = build_router(state.clone());
        Self {
            _tmp_dir: root,
            app,
            state,
        }
    }

    async fn send(&self, req: Request<Body>) -> (StatusCode, axum::http::HeaderMap, String) {
        let res = self.app.clone().oneshot(req).await.unwrap();
        let status = res.status();
        let headers = res.headers().clone();
        let bytes = res.into_body().collect().await.unwrap().to_bytes();
        let text = String::from_utf8_lossy(&bytes).into_owned();
        (status, headers, text)
    }

    async fn json_req(
        &self,
        method: Method,
        uri: &str,
        body: Option<Value>,
    ) -> (StatusCode, axum::http::HeaderMap, Value) {
        let mut builder = Request::builder().method(method).uri(uri);
        let body = if let Some(val) = body {
            builder = builder.header(header::CONTENT_TYPE, "application/json");
            Body::from(val.to_string())
        } else {
            Body::empty()
        };
        let (status, headers, text) = self.send(builder.body(body).unwrap()).await;
        let json = if text.is_empty() {
            Value::Null
        } else {
            serde_json::from_str(&text).unwrap_or(Value::String(text))
        };
        (status, headers, json)
    }
}

impl Drop for EnciclopediaHarness {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self._tmp_dir);
    }
}

#[tokio::test]
async fn auto_seed_status_busca_itens_detalhe_hover_e_web() {
    let h = EnciclopediaHarness::new();

    // /api/catalogo nao bloqueia durante auto-seed
    let (cat_status, _, _) = h
        .send(Request::builder().uri("/api/catalogo").body(Body::empty()).unwrap())
        .await;
    assert_eq!(cat_status, StatusCode::OK);

    // 1. /api/enciclopedia/status aguarda auto-seed e nunca ve totalItems == 0
    let (status, headers, body) = h
        .json_req(Method::GET, "/api/enciclopedia/status", None)
        .await;
    assert_eq!(status, StatusCode::OK);
    assert!(headers
        .get(header::CONTENT_TYPE)
        .unwrap()
        .to_str()
        .unwrap()
        .contains("application/json"));
    assert_eq!(body["ready"], true);
    assert!(body["schemaVersion"].as_i64().unwrap() >= 2);
    assert!(body["totalItems"].as_u64().unwrap() > 500);

    // 2. /api/enciclopedia/busca com q opcional, PT-BR, EN, kind e chars especiais
    let (status, _, empty_q) = h
        .json_req(Method::GET, "/api/enciclopedia/busca?q=&lang=&kind=&limit=", None)
        .await;
    assert_eq!(status, StatusCode::OK);
    assert!(empty_q["items"].is_array());

    let (status, _, busca_en) = h
        .json_req(
            Method::GET,
            "/api/enciclopedia/busca?q=Ash%20Prime&lang=en&limit=10",
            None,
        )
        .await;
    assert_eq!(status, StatusCode::OK);
    let items_en = busca_en["items"].as_array().unwrap();
    assert!(!items_en.is_empty());

    let (status, _, busca_pt) = h
        .json_req(
            Method::GET,
            "/api/enciclopedia/busca?q=reliquia&lang=pt-BR&kind=relic&limit=10",
            None,
        )
        .await;
    assert_eq!(status, StatusCode::OK);
    let items_pt = busca_pt["items"].as_array().unwrap();
    assert!(!items_pt.is_empty());
    assert!(items_pt.iter().all(|i| i["kind"] == "relic"));

    let (status, _, busca_especial) = h
        .json_req(
            Method::GET,
            "/api/enciclopedia/busca?q=a-b%3Ac%22d&lang=pt-BR&limit=5",
            None,
        )
        .await;
    assert_eq!(status, StatusCode::OK);
    assert!(busca_especial["items"].is_array());

    // 3. /api/enciclopedia/itens com paginacao
    let (status, _, lista) = h
        .json_req(
            Method::GET,
            "/api/enciclopedia/itens?kind=&lang=pt-BR&page=1&limit=15",
            None,
        )
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(lista["page"], 1);
    assert_eq!(lista["limit"], 15);
    assert!(lista["total"].as_u64().unwrap() > 500);
    assert_eq!(lista["items"].as_array().unwrap().len(), 15);

    // 4. /api/enciclopedia/itens/{id} com ':' literal, '%3A' encoded e 404 ProblemDetail
    let sample_id = items_en[0]["canonicalId"].as_str().unwrap();
    assert!(sample_id.contains(':'));
    let encoded_id = sample_id.replace(':', "%3A");

    let (status, _, detail_literal) = h
        .json_req(
            Method::GET,
            &format!("/api/enciclopedia/itens/{sample_id}?lang=pt-BR"),
            None,
        )
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(detail_literal["canonicalId"], sample_id);
    assert!(!detail_literal["wikiUrl"].as_str().unwrap().is_empty());

    let (status, _, detail_encoded) = h
        .json_req(
            Method::GET,
            &format!("/api/enciclopedia/itens/{encoded_id}?lang=en"),
            None,
        )
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(detail_encoded["canonicalId"], sample_id);

    let (status, headers, not_found) = h
        .json_req(
            Method::GET,
            "/api/enciclopedia/itens/wf%3Anao-existe-9999?lang=pt-BR",
            None,
        )
        .await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(
        headers.get(header::CONTENT_TYPE).unwrap(),
        "application/problem+json"
    );
    assert_eq!(not_found["status"], 404);
    assert!(!not_found["detail"].as_str().unwrap().is_empty());

    // 5. /api/enciclopedia/hover/{id}
    let (status, _, hover) = h
        .json_req(
            Method::GET,
            &format!("/api/enciclopedia/hover/{encoded_id}?lang=pt-BR"),
            None,
        )
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(hover["canonicalId"], sample_id);
    assert!(hover["topDrops"].is_array());
    assert!(hover["ownedQty"].is_u64());

    // 6. GET /enciclopedia/ e GET /enciclopedia
    let (status, headers, html) = h
        .send(
            Request::builder()
                .uri("/enciclopedia/")
                .body(Body::empty())
                .unwrap(),
        )
        .await;
    assert_eq!(status, StatusCode::OK);
    assert!(headers
        .get(header::CONTENT_TYPE)
        .unwrap()
        .to_str()
        .unwrap()
        .contains("text/html"));
    assert!(html.contains("Enciclop"));

    let (status, headers, _) = h
        .send(
            Request::builder()
                .uri("/enciclopedia")
                .body(Body::empty())
                .unwrap(),
        )
        .await;
    assert_eq!(status, StatusCode::PERMANENT_REDIRECT);
    assert_eq!(headers.get(header::LOCATION).unwrap(), "/enciclopedia/");

    let (status, _, css) = h
        .send(
            Request::builder()
                .uri("/enciclopedia/enciclopedia.css")
                .body(Body::empty())
                .unwrap(),
        )
        .await;
    assert_eq!(status, StatusCode::OK);
    assert!(!css.is_empty());
}

#[tokio::test]
async fn sincronizar_local_default_e_concorrencia_409() {
    let h = EnciclopediaHarness::new();
    h.state.wait_catalog_ready().await;

    // POST sem body assume mode = "local"
    let (status, _, sync_empty) = h
        .json_req(Method::POST, "/api/enciclopedia/sincronizar", None)
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(sync_empty["synced"], true);
    assert_eq!(sync_empty["mode"], "local");

    // POST com {"mode": "local"}
    let (status, _, sync_local) = h
        .json_req(
            Method::POST,
            "/api/enciclopedia/sincronizar",
            Some(json!({ "mode": "local" })),
        )
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(sync_local["synced"], true);
    assert!(sync_local["status"]["totalItems"].as_u64().unwrap() > 500);

    // POST com mode invalido -> 400 ProblemDetail
    let (status, headers, bad_mode) = h
        .json_req(
            Method::POST,
            "/api/enciclopedia/sincronizar",
            Some(json!({ "mode": "ftp" })),
        )
        .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(
        headers.get(header::CONTENT_TYPE).unwrap(),
        "application/problem+json"
    );
    assert!(bad_mode["campos"]["mode"].is_string());

    // Lock ocupado -> 409 Conflict
    let _guard = h.state.sync_lock.lock().await;
    let (status, headers, conflict) = h
        .json_req(
            Method::POST,
            "/api/enciclopedia/sincronizar",
            Some(json!({ "mode": "local" })),
        )
        .await;
    assert_eq!(status, StatusCode::CONFLICT);
    assert_eq!(
        headers.get(header::CONTENT_TYPE).unwrap(),
        "application/problem+json"
    );
    assert_eq!(conflict["status"], 409);
}
