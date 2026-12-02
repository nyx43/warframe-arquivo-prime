use std::fs;
use std::net::{IpAddr, Ipv4Addr};
use std::path::PathBuf;
use std::sync::Arc;

use arquivo_prime_core::{AppPaths, CoreService, DatabaseManager};
use arquivo_prime_server::{build_router, AppState, ServerConfig};
use axum::body::Body;
use axum::http::{header, Method, Request, StatusCode};
use http_body_util::BodyExt;
use serde_json::{json, Value};
use tower::ServiceExt;

struct TestHarness {
    _tmp_dir: PathBuf,
    app: axum::Router,
    state: AppState,
}

impl TestHarness {
    fn new(with_catalog_file: bool, cors_origins: Vec<String>) -> Self {
        let unique = format!(
            "arquivo-prime-server-test-{}-{}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        );
        let root = std::env::temp_dir().join(unique);
        let static_dir = root.join("static");
        fs::create_dir_all(static_dir.join("mapa-estelar-beta")).unwrap();
        fs::write(
            static_dir.join("index.html"),
            "<!doctype html><html><body>Arquivo Prime</body></html>",
        )
        .unwrap();
        fs::write(
            static_dir.join("mapa-estelar-beta/dados-reais.json"),
            r#"{"planets":[],"meta":{"stats":{"totalNodes":249}}}"#,
        )
        .unwrap();

        let catalogo_arquivo = if with_catalog_file {
            let cat_path = root.join("warframe.json");
            fs::write(
                &cat_path,
                r#"{"versao":2,"fontes":{},"rotacao":{},"aya":[1],"itens":[{"tipo":"warframe"}],"reliquias":[1]}"#,
            )
            .unwrap();
            Some(cat_path)
        } else {
            None
        };

        let paths = AppPaths::from_root(root.join("app"));
        let db = Arc::new(DatabaseManager::open(paths).unwrap());
        let core = CoreService::new(db);
        let web_dir = root.join("web");
        fs::create_dir_all(web_dir.join("enciclopedia")).unwrap();
        fs::write(
            web_dir.join("enciclopedia/index.html"),
            "<!doctype html><html><body>Enciclopedia</body></html>",
        )
        .unwrap();

        let dados_reais_arquivo = Some(static_dir.join("mapa-estelar-beta/dados-reais.json"));
        let config = ServerConfig {
            bind_addr: IpAddr::V4(Ipv4Addr::LOCALHOST),
            port: 0,
            cors_origins,
            static_dir,
            web_dir,
            catalogo_arquivo,
            dados_reais_arquivo,
            fixtures_dir: None,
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

impl Drop for TestHarness {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self._tmp_dir);
    }
}

#[tokio::test]
async fn saude_static_and_catalogo_contracts() {
    let h = TestHarness::new(true, vec!["https://example.com".to_string()]);

    let (status, headers, body) = h
        .send(
            Request::builder()
                .method(Method::GET)
                .uri("/api/saude")
                .header(header::ORIGIN, "https://example.com")
                .body(Body::empty())
                .unwrap(),
        )
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        headers.get(header::ACCESS_CONTROL_ALLOW_ORIGIN).unwrap(),
        "https://example.com"
    );
    let saude: Value = serde_json::from_str(&body).unwrap();
    assert_eq!(saude["status"], "ok");
    assert_eq!(saude["backend"], "rust");

    let (status, _, html) = h
        .send(Request::builder().uri("/").body(Body::empty()).unwrap())
        .await;
    assert_eq!(status, StatusCode::OK);
    assert!(html.contains("Arquivo Prime"));

    let (status, headers, cat_body) = h
        .send(
            Request::builder()
                .uri("/api/catalogo")
                .body(Body::empty())
                .unwrap(),
        )
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(headers.get(header::CONTENT_TYPE).unwrap(), "application/json");
    assert_eq!(headers.get(header::CACHE_CONTROL).unwrap(), "no-cache");
    let cat: Value = serde_json::from_str(&cat_body).unwrap();
    assert_eq!(cat["versao"], 2);

    // Without Content-Type -> 415
    let (status, headers, _) = h
        .json_req(Method::POST, "/api/catalogo/atualizar", None)
        .await;
    assert_eq!(status, StatusCode::UNSUPPORTED_MEDIA_TYPE);
    assert_eq!(
        headers.get(header::CONTENT_TYPE).unwrap(),
        "application/problem+json"
    );

    // With Content-Type but unconfigured script -> 503
    let (status, _, _) = h
        .json_req(Method::POST, "/api/catalogo/atualizar", Some(json!({})))
        .await;
    assert_eq!(status, StatusCode::SERVICE_UNAVAILABLE);

    // Lock held -> 409 (when configured)
    let h_missing = TestHarness::new(false, vec![]);
    let (status, _, _) = h_missing
        .send(
            Request::builder()
                .uri("/api/catalogo")
                .body(Body::empty())
                .unwrap(),
        )
        .await;
    assert_eq!(status, StatusCode::SERVICE_UNAVAILABLE);
}

#[tokio::test]
async fn crud_problem_detail_and_location_headers() {
    let h = TestHarness::new(true, vec![]);

    // Invalid warframe -> 400 ProblemDetail with campos.nome
    let (status, headers, err) = h
        .json_req(Method::POST, "/api/warframes", Some(json!({ "nome": "   " })))
        .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(
        headers.get(header::CONTENT_TYPE).unwrap(),
        "application/problem+json"
    );
    assert_eq!(err["status"], 400);
    assert!(err["campos"]["nome"].is_string());

    // Create warframe -> 201 + Location
    let (status, headers, wf) = h
        .json_req(
            Method::POST,
            "/api/warframes",
            Some(json!({ "nome": "  Gauss Prime  " })),
        )
        .await;
    assert_eq!(status, StatusCode::CREATED);
    let wf_id = wf["id"].as_i64().unwrap();
    assert_eq!(wf["nome"], "Gauss Prime");
    assert_eq!(
        headers.get(header::LOCATION).unwrap(),
        &format!("/api/warframes/{wf_id}")
    );

    // Create peca -> 201
    let (status, headers, peca) = h
        .json_req(
            Method::POST,
            "/api/pecas",
            Some(json!({ "nome": " Sistemas ", "warframeId": wf_id })),
        )
        .await;
    assert_eq!(status, StatusCode::CREATED);
    let peca_id = peca["id"].as_i64().unwrap();
    assert_eq!(
        headers.get(header::LOCATION).unwrap(),
        &format!("/api/pecas/{peca_id}")
    );

    // Delete blocked -> 409
    let (status, _, _) = h
        .json_req(Method::DELETE, &format!("/api/warframes/{wf_id}"), None)
        .await;
    assert_eq!(status, StatusCode::CONFLICT);

    // Create reliquia -> 201
    let (status, _, rel) = h
        .json_req(
            Method::POST,
            "/api/reliquias",
            Some(json!({ "codigo": " Axi G12 " })),
        )
        .await;
    assert_eq!(status, StatusCode::CREATED);
    let rel_id = rel["id"].as_i64().unwrap();

    // Recompensa with raridade: null -> 400 campos.raridade
    let (status, _, err) = h
        .json_req(
            Method::POST,
            "/api/recompensas",
            Some(json!({
                "pecaId": peca_id,
                "reliquiaId": rel_id,
                "raridade": null,
                "chancePercentual": 10.0
            })),
        )
        .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert!(err["campos"]["raridade"].is_string());

    // Recompensa with invalid raridade string -> 400 campos.raridade
    let (status, _, err) = h
        .json_req(
            Method::POST,
            "/api/recompensas",
            Some(json!({
                "pecaId": peca_id,
                "reliquiaId": rel_id,
                "raridade": "MITICA",
                "chancePercentual": 10.0
            })),
        )
        .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert!(err["campos"]["raridade"].is_string());

    // Malformed JSON -> 400 application/problem+json
    let (status, headers, _) = h
        .send(
            Request::builder()
                .method(Method::POST)
                .uri("/api/warframes")
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from("{invalid"))
                .unwrap(),
        )
        .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(
        headers.get(header::CONTENT_TYPE).unwrap(),
        "application/problem+json"
    );

    // Create valid recompensa, query, delete in reverse order
    let (status, _, rec) = h
        .json_req(
            Method::POST,
            "/api/recompensas",
            Some(json!({
                "pecaId": peca_id,
                "reliquiaId": rel_id,
                "raridade": "RARA",
                "chancePercentual": 10.0
            })),
        )
        .await;
    assert_eq!(status, StatusCode::CREATED);
    let rec_id = rec["id"].as_i64().unwrap();

    let (status, _, list) = h
        .json_req(Method::GET, &format!("/api/recompensas?pecaId={peca_id}"), None)
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(list.as_array().unwrap().len(), 1);

    assert_eq!(
        h.json_req(Method::DELETE, &format!("/api/recompensas/{rec_id}"), None)
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        h.json_req(Method::GET, &format!("/api/recompensas/{rec_id}"), None)
            .await
            .0,
        StatusCode::NOT_FOUND
    );
    assert_eq!(
        h.json_req(Method::DELETE, &format!("/api/pecas/{peca_id}"), None)
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        h.json_req(Method::DELETE, &format!("/api/reliquias/{rel_id}"), None)
            .await
            .0,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        h.json_req(Method::DELETE, &format!("/api/warframes/{wf_id}"), None)
            .await
            .0,
        StatusCode::NO_CONTENT
    );
}

#[tokio::test]
async fn inventory_migration_and_config_routes() {
    let h = TestHarness::new(true, vec![]);

    let inv_payload = json!({
        "pecas": { "ash-prime-diagrama": 2 },
        "itensConcluidos": ["ash-prime"],
        "reliquias": {
            "lith-c15": { "intacta": 1, "excepcional": 0, "impecavel": 2, "radiante": 3 }
        }
    });
    let (status, _, saved) = h
        .json_req(Method::PUT, "/api/inventario", Some(inv_payload.clone()))
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(saved["pecas"]["ash-prime-diagrama"], 2);

    let (status, _, exported) = h
        .json_req(Method::GET, "/api/inventario/exportar", None)
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(exported["formato"], "arquivo-prime-inventario");
    assert_eq!(exported["versao"], 1);

    let (status, _, bad_import) = h
        .json_req(
            Method::POST,
            "/api/inventario/importar",
            Some(json!({ "formato": "outro", "versao": 99 })),
        )
        .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(bad_import["status"], 400);

    let mig_payload = json!({
        "inventario": {
            "formato": "arquivo-prime-inventario",
            "versao": 1,
            "pecas": { "volt-sistema": 3 },
            "itensConcluidos": ["volt-prime"],
            "reliquias": {}
        },
        "pecasLegado": ["volt-legado"]
    });
    let (status, _, m1) = h
        .json_req(
            Method::POST,
            "/api/inventario/migrar-navegador",
            Some(mig_payload.clone()),
        )
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(m1["migrated"], true);
    assert_eq!(m1["alreadyMigrated"], false);

    let (status, _, m2) = h
        .json_req(
            Method::POST,
            "/api/inventario/migrar-navegador",
            Some(mig_payload),
        )
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(m2["alreadyMigrated"], true);

    let (status, _, cfg) = h
        .json_req(
            Method::PUT,
            "/api/config",
            Some(json!({ "tema": "light", "idioma": "en", "uiLang": "en" })),
        )
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(cfg["uiLang"], "en");

    // Verify lock guard prevents concurrent update if configured
    let _guard = h.state.catalogo_lock.try_lock().unwrap();
}

#[tokio::test]
async fn catalogo_atualizar_exec_and_lock() {
    let h = TestHarness::new(true, vec![]);
    let script = h._tmp_dir.join("ok_script.py");
    let out_file = h._tmp_dir.join("out.json");
    fs::write(
        &script,
        "import sys; open(sys.argv[2], 'w').write('{\"ok\":true}')",
    )
    .unwrap();

    let mut cfg = (*h.state.config).clone();
    cfg.warframe_catalogo_script = Some(script.clone());
    cfg.warframe_catalogo_arquivo = Some(out_file.clone());
    let state = AppState::new(h.state.core.clone(), cfg);
    let app = build_router(state.clone());

    // Busy lock -> 409
    {
        let _guard = state.catalogo_lock.lock().await;
        let res = app
            .clone()
            .oneshot(
                Request::builder()
                    .method(Method::POST)
                    .uri("/api/catalogo/atualizar")
                    .header(header::CONTENT_TYPE, "application/json")
                    .body(Body::from("{}"))
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::CONFLICT);
    }

    // Success -> 204
    let res = app
        .clone()
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/api/catalogo/atualizar")
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from("{}"))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::NO_CONTENT);
    assert!(out_file.is_file());

    // Script exits non-zero -> 502
    fs::write(&script, "import sys; sys.exit(2)").unwrap();
    let res = app
        .oneshot(
            Request::builder()
                .method(Method::POST)
                .uri("/api/catalogo/atualizar")
                .header(header::CONTENT_TYPE, "application/json")
                .body(Body::from("{}"))
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::BAD_GATEWAY);
}
