use std::{collections::HashMap, env, path::PathBuf, process::Stdio, sync::Arc, time::Duration};

use axum::{
    Router,
    extract::State,
    http::{HeaderMap, StatusCode, header},
    response::IntoResponse,
    routing::get,
};
use rusqlite::{OptionalExtension, params};
use serde::Deserialize;
use sha2::{Digest, Sha256};
use tokio::sync::{Mutex, RwLock};

use crate::{database::Database, problem::Problem};

const EMBEDDED: &[u8] = include_bytes!(concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../../warframe-api/src/main/resources/catalogo/warframe.json"
));
const PATH: &str = "/api/catalogo";
const REFRESH: &str = "/api/catalogo/atualizar";

#[derive(Deserialize)]
struct Snapshot {
    itens: Vec<Item>,
    reliquias: Vec<Identified>,
}

#[derive(Deserialize)]
struct Item {
    id: String,
    tipo: String,
    #[serde(default)]
    pecas: Vec<Identified>,
}

#[derive(Deserialize)]
struct Identified {
    id: String,
}

pub(crate) struct CatalogSnapshot {
    payload: axum::body::Bytes,
    ids: HashMap<(&'static str, String), String>,
}

impl CatalogSnapshot {
    fn parse(payload: Vec<u8>) -> Result<Self, Box<dyn std::error::Error + Send + Sync>> {
        let snapshot: Snapshot = serde_json::from_slice(&payload)?;
        if snapshot.itens.is_empty() || snapshot.reliquias.is_empty() {
            return Err("Catálogo sem itens ou relíquias".into());
        }

        let mut ids = HashMap::new();
        for item in snapshot.itens {
            let kind = match item.tipo.as_str() {
                "warframe" => "wf",
                "arma" => "weapon",
                "companheiro" => "companion",
                _ => "item",
            };
            if !item.pecas.is_empty() {
                ids.insert(("item", item.id.clone()), format!("{kind}:{}", item.id));
            }
            for part in item.pecas {
                ids.insert(("peca", part.id.clone()), format!("part:{}", part.id));
            }
        }
        for relic in snapshot.reliquias {
            ids.insert(
                ("reliquia", relic.id.clone()),
                format!("relic:{}", relic.id),
            );
        }
        Ok(Self {
            ids,
            payload: payload.into(),
        })
    }

    pub(crate) fn canonical(&self, kind: &'static str, id: &str) -> Option<&str> {
        self.ids.get(&(kind, id.to_owned())).map(String::as_str)
    }
}

#[derive(Clone)]
pub(crate) struct Catalog {
    active: Arc<RwLock<Arc<CatalogSnapshot>>>,
    update: Arc<Mutex<()>>,
    importer: Option<PathBuf>,
    database: Database,
}

impl Catalog {
    pub(crate) fn open(
        database: Database,
    ) -> Result<Self, Box<dyn std::error::Error + Send + Sync>> {
        let connection = database.catalog_conn()?;
        let existing = connection
            .query_row(
                "SELECT payload, digest, source FROM catalog_snapshot WHERE id=1",
                [],
                |r| {
                    Ok((
                        r.get::<_, Vec<u8>>(0)?,
                        r.get::<_, String>(1)?,
                        r.get::<_, String>(2)?,
                    ))
                },
            )
            .optional()?;
        let external = env::var_os("WARFRAME_CATALOGO_ARQUIVO")
            .filter(|p| !p.is_empty())
            .map(PathBuf::from);
        let integrated_digest = digest(EMBEDDED);
        let verified = existing.and_then(|(data, hash, source)| {
            if hash == digest(&data) && (source == "atualizado" || hash == integrated_digest) {
                CatalogSnapshot::parse(data).ok()
            } else {
                None
            }
        });
        let snapshot = match verified {
            Some(snapshot) => snapshot,
            None => {
                let configured = external.as_ref().filter(|p| p.is_file()).and_then(|path| {
                    std::fs::read(path)
                        .ok()
                        .and_then(|data| CatalogSnapshot::parse(data).ok())
                });
                let (snapshot, source) = match configured {
                    Some(snapshot) => (snapshot, "atualizado"),
                    None => (CatalogSnapshot::parse(EMBEDDED.to_vec())?, "integrado"),
                };
                store(&database, &snapshot.payload, source)?;
                snapshot
            }
        };
        let importer = external
            .and_then(|_| env::var_os("WARFRAME_CATALOGO_SCRIPT"))
            .filter(|p| !p.is_empty())
            .map(PathBuf::from);
        Ok(Self {
            active: Arc::new(RwLock::new(Arc::new(snapshot))),
            update: Default::default(),
            importer,
            database,
        })
    }

    pub(crate) async fn snapshot(&self) -> Arc<CatalogSnapshot> {
        Arc::clone(&*self.active.read().await)
    }
}

pub(crate) fn digest(data: &[u8]) -> String {
    format!("{:x}", Sha256::digest(data))
}

fn store(database: &Database, data: &[u8], source: &str) -> rusqlite::Result<()> {
    database.catalog_conn()?.execute(
        "INSERT INTO catalog_snapshot VALUES (1, ?1, ?2, ?3)
         ON CONFLICT(id) DO UPDATE SET payload=excluded.payload, digest=excluded.digest, source=excluded.source",
        params![data, digest(data), source],
    )?;
    Ok(())
}

pub(crate) fn routes(catalog: Catalog) -> Router {
    Router::new()
        .route(PATH, get(read))
        .route(REFRESH, axum::routing::post(refresh))
        .with_state(catalog)
}

async fn read(State(catalog): State<Catalog>) -> impl IntoResponse {
    (
        [
            (header::CONTENT_TYPE, "application/json"),
            (header::CACHE_CONTROL, "no-cache"),
        ],
        catalog.snapshot().await.payload.clone(),
    )
}

async fn refresh(
    State(catalog): State<Catalog>,
    headers: HeaderMap,
) -> Result<StatusCode, Problem> {
    let json_body = headers
        .get(header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .is_some_and(|v| {
            v.split(';')
                .next()
                .is_some_and(|t| t.trim().eq_ignore_ascii_case("application/json"))
        });
    if !json_body {
        return Err(Problem::new(
            StatusCode::UNSUPPORTED_MEDIA_TYPE,
            REFRESH,
            "Envie application/json.",
        ));
    }

    let offline = catalog
        .database
        .clone()
        .run(|conn| {
            conn.query_row(
                "SELECT coalesce(json_extract(config, '$.offline'), 0) FROM user_state WHERE id=1",
                [],
                |row| row.get::<_, bool>(0),
            )
        })
        .await
        .map_err(|error| Problem::database(REFRESH, error))?;
    let Some(script) = catalog
        .importer
        .as_ref()
        .filter(|p| !offline && p.is_file())
    else {
        return Err(Problem::new(
            StatusCode::SERVICE_UNAVAILABLE,
            REFRESH,
            "Este ambiente usa o catálogo incluído no projeto. Consulte o README para atualizá-lo.",
        ));
    };
    let guard = catalog.update.clone().try_lock_owned().map_err(|_| {
        Problem::new(
            StatusCode::CONFLICT,
            REFRESH,
            "O catálogo já está sendo atualizado.",
        )
    })?;
    let failed = || {
        Problem::new(
            StatusCode::BAD_GATEWAY,
            REFRESH,
            "A atualização nas fontes oficiais falhou. O catálogo anterior continua disponível.",
        )
    };
    let stage = tempfile::tempdir().map_err(|_| failed())?;
    let output = stage.path().join("warframe.json");
    let mut child = tokio::process::Command::new("python3")
        .arg(script)
        .arg("--saida")
        .arg(&output)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .kill_on_drop(true)
        .spawn()
        .map_err(|_| failed())?;
    if !tokio::time::timeout(Duration::from_secs(100), child.wait())
        .await
        .is_ok_and(|result| result.is_ok_and(|status| status.success()))
    {
        return Err(failed());
    }
    let answer = tokio::spawn(async move {
        let _guard = guard;
        let database = catalog.database.clone();
        let snapshot = tokio::task::spawn_blocking(move || {
            let _stage = stage;
            let snapshot = CatalogSnapshot::parse(std::fs::read(output)?)?;
            store(&database, &snapshot.payload, "atualizado")?;
            Ok::<_, Box<dyn std::error::Error + Send + Sync>>(snapshot)
        })
        .await
        .map_err(|_| failed())?
        .map_err(|_| failed())?;
        *catalog.active.write().await = Arc::new(snapshot);
        Ok(StatusCode::NO_CONTENT)
    });
    answer.await.map_err(|_| failed())?
}
