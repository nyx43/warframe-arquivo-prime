use std::{collections::BTreeMap, path::Path};

use arquivo_prime_core::{Inventory, Refinement};
use axum::{
    Json, Router,
    body::Bytes,
    extract::{DefaultBodyLimit, OriginalUri, State, rejection::JsonRejection},
    http::StatusCode,
    routing::{get, post},
};
use rusqlite::{Connection, OptionalExtension, TransactionBehavior, params};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use crate::{
    cadastros::read_body,
    catalogo::{Catalog, CatalogSnapshot, digest},
    database::{Database, save_raw},
    problem::Problem,
};

const PATH: &str = "/api/inventario";
const IMPORT: &str = "/api/inventario/importar";
const MIGRATE: &str = "/api/inventario/migrar-navegador";
const EXPORT: &str = "/api/inventario/exportar";
const CONFIG: &str = "/api/config";

#[derive(Clone)]
struct StateData {
    db: Database,
    catalog: Catalog,
}

pub(crate) fn routes(db: Database, catalog: Catalog) -> Router {
    Router::new()
        .route(PATH, get(read).put(update))
        .route(IMPORT, post(import))
        .route(MIGRATE, post(migrate))
        .route(EXPORT, get(export))
        .route(CONFIG, get(config_read).put(config_update))
        .layer(DefaultBodyLimit::max(4 * 1024 * 1024))
        .with_state(StateData { db, catalog })
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Update {
    revisao: i64,
    inventario: Inventory,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Import {
    inventario: Value,
    confirmar_revisao: Option<i64>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct BrowserData {
    #[serde(rename = "arquivo-prime.inventario.v1")]
    current: Option<String>,
    #[serde(rename = "arquivo-prime.pecas-adquiridas.v1")]
    legacy: Option<String>,
    #[serde(rename = "arquivo-prime.migracao-v1.concluida")]
    migrated: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(default, deny_unknown_fields, rename_all = "camelCase")]
struct Config {
    ui_lang: Language,
    item_lang: Language,
    theme: Theme,
    reduced_motion: bool,
    offline: bool,
}

impl Default for Config {
    fn default() -> Self {
        Self {
            ui_lang: Language::Portuguese,
            item_lang: Language::English,
            theme: Theme::Dark,
            reduced_motion: false,
            offline: false,
        }
    }
}

#[derive(Debug, Serialize, Deserialize)]
enum Language {
    #[serde(rename = "pt-BR")]
    Portuguese,
    #[serde(rename = "en")]
    English,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
enum Theme {
    Dark,
    Light,
}

#[derive(Default, Deserialize, Serialize)]
#[serde(default, deny_unknown_fields, rename_all = "camelCase")]
struct Collection {
    owned: bool,
    crafted: bool,
    mastered: bool,
}

#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
struct BackupData {
    inventario: BTreeMap<String, BTreeMap<String, u16>>,
    colecao: BTreeMap<String, Collection>,
    configuracoes: Config,
    #[serde(default)]
    nao_mapeados: Inventory,
}

fn validate_json(value: &Value, path: &str) -> Result<(), Problem> {
    let mut nodes = vec![value];
    while let Some(node) = nodes.pop() {
        match node {
            Value::Object(object) => {
                for (key, value) in object {
                    if matches!(key.as_str(), "__proto__" | "constructor" | "prototype") {
                        return Err(bad(
                            path,
                            "O JSON contém chaves de propriedade não permitidas.",
                        ));
                    }
                    nodes.push(value);
                }
            }
            Value::Array(array) => nodes.extend(array),
            _ => {}
        }
    }
    Ok(())
}

fn decode<T: serde::de::DeserializeOwned>(value: Value, path: &str) -> Result<T, Problem> {
    validate_json(&value, path)?;
    serde_json::from_value(value).map_err(|error| bad(path, &format!("JSON inválido: {error}")))
}

fn checked(inventory: Inventory, path: &str) -> Result<Inventory, Problem> {
    inventory.checked().map_err(|error| bad(path, error))
}

fn parse_v1(value: Value, path: &str) -> Result<Inventory, Problem> {
    if value.get("formato") != Some(&json!("arquivo-prime-inventario"))
        || value.get("versao") != Some(&json!(1))
    {
        return Err(bad(path, "Formato ou versão do inventário incompatível."));
    }
    checked(decode(value, path)?, path)
}

fn bad(path: &str, detail: &str) -> Problem {
    Problem::new(StatusCode::BAD_REQUEST, path, detail)
}

fn sql(error: impl std::error::Error + Send + Sync + 'static) -> rusqlite::Error {
    rusqlite::Error::ToSqlConversionFailure(Box::new(error))
}

fn revision(conn: &Connection) -> rusqlite::Result<i64> {
    conn.query_row(
        "SELECT inventory_revision FROM user_state WHERE id=1",
        [],
        |row| row.get(0),
    )
}

fn load_config(conn: &Connection) -> rusqlite::Result<Config> {
    let config: String =
        conn.query_row("SELECT config FROM user_state WHERE id=1", [], |r| r.get(0))?;
    serde_json::from_str(&config).map_err(sql)
}

fn store_config(conn: &Connection, config: Config) -> rusqlite::Result<()> {
    conn.execute(
        "UPDATE user_state SET config=?1 WHERE id=1",
        [serde_json::to_string(&config).map_err(sql)?],
    )?;
    Ok(())
}

fn load(conn: &Connection) -> rusqlite::Result<Inventory> {
    let mut inventory = Inventory::default();
    let mut query = conn.prepare(
        "SELECT kind,legacy_id,variant,quantity FROM user_inventory
         UNION ALL SELECT kind,legacy_id,variant,quantity FROM unmapped_archive",
    )?;
    let mut rows = query.query([])?;
    while let Some(row) = rows.next()? {
        let kind: String = row.get(0)?;
        let id: String = row.get(1)?;
        let variant: String = row.get(2)?;
        let quantity: u16 = row.get(3)?;
        match kind.as_str() {
            "peca" => {
                inventory.pecas.insert(id, quantity);
            }
            "item" => {
                inventory.itens_concluidos.insert(id);
            }
            "reliquia" => {
                let refinement =
                    Refinement::from_name(&variant).ok_or(rusqlite::Error::InvalidQuery)?;
                inventory
                    .reliquias
                    .entry(id)
                    .or_default()
                    .insert(refinement, quantity);
            }
            _ => return Err(rusqlite::Error::InvalidQuery),
        }
    }
    Ok(inventory)
}

fn write(
    conn: &Connection,
    inventory: &Inventory,
    catalog: &CatalogSnapshot,
) -> rusqlite::Result<()> {
    conn.execute("DELETE FROM user_inventory", [])?;
    conn.execute("DELETE FROM unmapped_archive", [])?;
    let mut known = conn.prepare_cached("INSERT INTO user_inventory VALUES (?1,?2,?3,?4,?5)")?;
    let mut unknown = conn.prepare_cached("INSERT INTO unmapped_archive VALUES (?1,?2,?3,?4)")?;
    let mut insert = |kind, id: &str, variant, qty| {
        if let Some(canonical_id) = catalog.canonical(kind, id) {
            known.execute(params![kind, canonical_id, id, variant, qty])?;
        } else {
            unknown.execute(params![kind, id, variant, qty])?;
        }
        Ok::<_, rusqlite::Error>(())
    };
    for (id, &qty) in &inventory.pecas {
        insert("peca", id, "default", qty)?;
    }
    for id in &inventory.itens_concluidos {
        insert("item", id, "default", 1)?;
    }
    for (id, stock) in &inventory.reliquias {
        for (&refinement, &qty) in stock {
            insert("reliquia", id, refinement.name(), qty)?;
        }
    }
    // Compara todos os IDs, refinamentos e quantidades antes de confirmar.
    let persisted = load(conn)?;
    if &persisted != inventory || persisted.totals() != inventory.totals() {
        return Err(rusqlite::Error::InvalidQuery);
    }
    conn.execute(
        "UPDATE user_state SET inventory_revision=inventory_revision+1 WHERE id=1",
        [],
    )?;
    Ok(())
}

fn inventory_response(inventory: &Inventory, revision: i64) -> Value {
    json!({"revisao": revision, "inventario": inventory, "totais": inventory.totals()})
}

async fn read(State(state): State<StateData>) -> Result<Json<Value>, Problem> {
    state
        .db
        .run(|mut conn| {
            let tx = conn.transaction()?;
            let mut response = inventory_response(&load(&tx)?, revision(&tx)?);
            let fingerprints = tx
                .prepare("SELECT fingerprint FROM user_migrations WHERE source='localStorage.v1'")?
                .query_map([], |row| row.get::<_, String>(0))?
                .collect::<rusqlite::Result<Vec<_>>>()?;
            response["migracoesNavegador"] = json!(fingerprints);
            Ok(Json(response))
        })
        .await
        .map_err(|e| Problem::database(PATH, e))
}

async fn update(
    State(state): State<StateData>,
    input: Result<Json<Value>, JsonRejection>,
) -> Result<Json<Value>, Problem> {
    let input: Update = decode(read_body(input, PATH)?, PATH)?;
    let inventory = checked(input.inventario, PATH)?;
    replace(state, PATH, input.revisao, inventory, None, false)
        .await
        .map(Json)
}

async fn replace(
    state: StateData,
    path: &'static str,
    expected: i64,
    inventory: Inventory,
    config: Option<Config>,
    backup: bool,
) -> Result<Value, Problem> {
    let catalog = state.catalog.snapshot().await;
    let db = state.db.clone();
    state
        .db
        .run(move |mut conn| {
            let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
            if revision(&tx)? != expected {
                return Ok(Err(Problem::new(
                    StatusCode::CONFLICT,
                    path,
                    "O inventário mudou. Recarregue e confira a versão atual.",
                )));
            }
            if backup {
                db.snapshot("pre-importacao")
                    .map_err(rusqlite::Error::ToSqlConversionFailure)?;
            }
            write(&tx, &inventory, &catalog)?;
            if let Some(config) = config {
                store_config(&tx, config)?;
            }
            let result = inventory_response(&inventory, revision(&tx)?);
            tx.commit()?;
            Ok(Ok(result))
        })
        .await
        .map_err(|e| Problem::database(path, e))?
}

async fn import(
    State(state): State<StateData>,
    input: Result<Json<Value>, JsonRejection>,
) -> Result<Json<Value>, Problem> {
    let input: Import = decode(read_body(input, IMPORT)?, IMPORT)?;
    let (inventory, config) = if input.inventario.get("formato")
        == Some(&json!("arquivo-prime-backup"))
        && input.inventario.get("versao") == Some(&json!(2))
    {
        let data: BackupData = decode(input.inventario["dados"].clone(), IMPORT)?;
        let catalog = state.catalog.snapshot().await;
        from_backup(data, &catalog)?
    } else {
        (parse_v1(input.inventario, IMPORT)?, None)
    };
    if let Some(revision) = input.confirmar_revisao {
        return replace(state, IMPORT, revision, inventory, config, true)
            .await
            .map(Json);
    }
    state
        .db
        .run(move |mut conn| {
            let tx = conn.transaction()?;
            Ok(Json(json!({
                "revisao": revision(&tx)?,
                "atuais": load(&tx)?.totals(),
                "novos": inventory.totals(),
                "incluiConfiguracoes": config.is_some()
            })))
        })
        .await
        .map_err(|e| Problem::database(IMPORT, e))
}

fn v2(inventory: Inventory, catalog: &CatalogSnapshot, config: Config) -> BackupData {
    let mut data = BackupData {
        inventario: BTreeMap::new(),
        colecao: BTreeMap::new(),
        configuracoes: config,
        nao_mapeados: Inventory::default(),
    };
    for (id, qty) in inventory.pecas {
        if let Some(canonical) = catalog.canonical("peca", &id) {
            data.inventario
                .insert(canonical.into(), BTreeMap::from([("default".into(), qty)]));
        } else {
            data.nao_mapeados.pecas.insert(id, qty);
        }
    }
    for id in inventory.itens_concluidos {
        if let Some(canonical) = catalog.canonical("item", &id) {
            data.colecao.insert(
                canonical.into(),
                Collection {
                    owned: true,
                    ..Collection::default()
                },
            );
        } else {
            data.nao_mapeados.itens_concluidos.insert(id);
        }
    }
    for (id, stock) in inventory.reliquias {
        if let Some(canonical) = catalog.canonical("reliquia", &id) {
            data.inventario.insert(
                canonical.into(),
                stock
                    .into_iter()
                    .map(|(r, q)| (r.name().into(), q))
                    .collect(),
            );
        } else {
            data.nao_mapeados.reliquias.insert(id, stock);
        }
    }
    data
}

fn from_backup(
    data: BackupData,
    catalog: &CatalogSnapshot,
) -> Result<(Inventory, Option<Config>), Problem> {
    let mut inventory = data.nao_mapeados;
    for (canonical, stock) in data.inventario {
        if let Some(id) = canonical
            .strip_prefix("part:")
            .filter(|id| catalog.canonical("peca", id) == Some(&canonical))
        {
            let quantity = stock
                .get("default")
                .filter(|_| stock.len() == 1)
                .ok_or_else(|| bad(IMPORT, "Variante de peça inválida."))?;
            if inventory.pecas.insert(id.into(), *quantity).is_some() {
                return Err(bad(IMPORT, "Peça duplicada no backup."));
            }
        } else if let Some(id) = canonical
            .strip_prefix("relic:")
            .filter(|id| catalog.canonical("reliquia", id) == Some(&canonical))
        {
            let stock = stock
                .into_iter()
                .map(|(variant, qty)| {
                    Ok((
                        Refinement::from_name(&variant)
                            .ok_or_else(|| bad(IMPORT, "Refinamento inválido."))?,
                        qty,
                    ))
                })
                .collect::<Result<_, Problem>>()?;
            if inventory.reliquias.insert(id.into(), stock).is_some() {
                return Err(bad(IMPORT, "Relíquia duplicada no backup."));
            }
        } else {
            return Err(bad(
                IMPORT,
                "Identificador canônico ausente do catálogo atual.",
            ));
        }
    }
    for (canonical, item) in data.colecao {
        let (_, id) = canonical
            .split_once(':')
            .ok_or_else(|| bad(IMPORT, "Item inválido."))?;
        if catalog.canonical("item", id) != Some(&canonical) || item.crafted || item.mastered {
            return Err(bad(
                IMPORT,
                "Estado de coleção incompatível com esta versão.",
            ));
        }
        if item.owned {
            inventory.itens_concluidos.insert(id.into());
        }
    }
    Ok((checked(inventory, IMPORT)?, Some(data.configuracoes)))
}

async fn export(
    State(state): State<StateData>,
    OriginalUri(uri): OriginalUri,
) -> Result<Json<Value>, Problem> {
    let format = uri.query().unwrap_or_default();
    let legacy = matches!(format, "" | "versao=1");
    if !legacy && format != "versao=2" {
        return Err(bad(EXPORT, "Versão de exportação inválida."));
    }
    let catalog = state.catalog.snapshot().await;
    state.db.run(move |mut conn| {
        let tx = conn.transaction()?;
        let inventory = load(&tx)?;
        let time: String = tx.query_row("SELECT strftime('%Y-%m-%dT%H:%M:%fZ','now')", [], |r| r.get(0))?;
        let value = if legacy {
            json!({"formato": "arquivo-prime-inventario", "versao": 1, "exportadoEm": time,
                "pecas": inventory.pecas, "itensConcluidos": inventory.itens_concluidos, "reliquias": inventory.reliquias})
        } else {
            json!({"formato": "arquivo-prime-backup", "versao": 2, "exportadoEm": time,
                "origem": "arquivo-prime-rust", "dados": v2(inventory, &catalog, load_config(&tx)?)})
        };
        Ok(Json(value))
    }).await.map_err(|e| Problem::database(EXPORT, e))
}

async fn migrate(State(state): State<StateData>, bytes: Bytes) -> Result<Json<Value>, Problem> {
    let raw: BrowserData =
        serde_json::from_slice(&bytes).map_err(|e| bad(MIGRATE, &e.to_string()))?;
    let inventory = if let Some(current) = raw.current {
        parse_v1(
            serde_json::from_str(&current).map_err(|e| bad(MIGRATE, &e.to_string()))?,
            MIGRATE,
        )?
    } else if let Some(legacy) = raw.legacy.filter(|_| raw.migrated.as_deref() != Some("1")) {
        let parts: Vec<String> =
            serde_json::from_str(&legacy).map_err(|e| bad(MIGRATE, &e.to_string()))?;
        Inventory::legacy(parts).map_err(|e| bad(MIGRATE, e))?
    } else {
        return Err(bad(MIGRATE, "Nenhum inventário ativo no navegador."));
    };
    let hash = digest(&bytes);
    let catalog = state.catalog.snapshot().await;
    let database = state.db.clone();
    state.db.run(move |mut conn| {
        let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
        if let Some(existing) = tx.query_row("SELECT report FROM user_migrations WHERE fingerprint=?1", [&hash], |r| r.get::<_, String>(0)).optional()? {
            let mut report: Value = serde_json::from_str(&existing).map_err(sql)?;
            report["already_migrated"] = json!(true);
            report["estado"] = inventory_response(&load(&tx)?, revision(&tx)?);
            return Ok(Json(report));
        }
        let backup = save_raw(&database.backups, "pre-migracao-localstorage", &bytes)
            .map_err(rusqlite::Error::ToSqlConversionFailure)?;
        database.snapshot("pre-migracao").map_err(rusqlite::Error::ToSqlConversionFailure)?;
        let mut merged = load(&tx)?;
        let counts = inventory.totals();
        merged.merge(inventory);
        write(&tx, &merged, &catalog)?;
        let archived: i64 = tx.query_row("SELECT count(*) FROM unmapped_archive", [], |r| r.get(0))?;
        let mut report = json!({"already_migrated": false, "fingerprint": hash, "entrada": counts,
            "gravado": merged.totals(), "nao_mapeados": archived});
        tx.execute("INSERT INTO user_migrations (fingerprint,source,report,backup_file) VALUES (?1,'localStorage.v1',?2,?3)",
            params![hash, report.to_string(), file_name(&backup)])?;
        report["estado"] = inventory_response(&merged, revision(&tx)?);
        tx.commit()?;
        Ok(Json(report))
    }).await.map_err(|e| Problem::database(MIGRATE, e))
}

fn file_name(path: &Path) -> String {
    path.file_name()
        .unwrap_or_default()
        .to_string_lossy()
        .into_owned()
}

async fn config_read(State(state): State<StateData>) -> Result<Json<Config>, Problem> {
    state
        .db
        .run(|conn| load_config(&conn))
        .await
        .map(Json)
        .map_err(|e| Problem::database(CONFIG, e))
}

async fn config_update(
    State(state): State<StateData>,
    input: Result<Json<Value>, JsonRejection>,
) -> Result<Json<Config>, Problem> {
    let config: Config = decode(read_body(input, CONFIG)?, CONFIG)?;
    state
        .db
        .run(move |conn| {
            store_config(&conn, config)?;
            load_config(&conn)
        })
        .await
        .map(Json)
        .map_err(|e| Problem::database(CONFIG, e))
}
