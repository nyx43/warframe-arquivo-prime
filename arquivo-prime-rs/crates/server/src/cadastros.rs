use axum::{
    Extension, Json, Router,
    extract::{OriginalUri, Path, RawQuery, State, rejection::JsonRejection},
    http::{StatusCode, header},
    response::{IntoResponse, Response},
    routing::get,
};
use rusqlite::{
    Connection, OptionalExtension, Row, TransactionBehavior, params_from_iter, types::Value as Sql,
};
use rust_decimal::{Decimal, prelude::ToPrimitive};
use serde_json::{Map, Value, json};

use crate::{database::Database, problem::Problem};

#[derive(Clone, Copy)]
pub(crate) enum Cadastro {
    Warframe,
    Reliquia,
    Peca,
    Recompensa,
}

impl Cadastro {
    pub(crate) const ALL: [Self; 4] =
        [Self::Warframe, Self::Reliquia, Self::Peca, Self::Recompensa];

    pub(crate) fn path(self) -> &'static str {
        match self {
            Self::Warframe => "/api/warframes",
            Self::Reliquia => "/api/reliquias",
            Self::Peca => "/api/pecas",
            Self::Recompensa => "/api/recompensas",
        }
    }

    pub(crate) fn table(self) -> &'static str {
        match self {
            Self::Warframe => "warframes_prime",
            Self::Reliquia => "reliquias",
            Self::Peca => "pecas_prime",
            Self::Recompensa => "recompensas",
        }
    }

    pub(crate) fn columns(self) -> &'static str {
        match self {
            Self::Warframe => "nome",
            Self::Reliquia => "codigo",
            Self::Peca => "nome, warframe_id",
            Self::Recompensa => "peca_id, reliquia_id, raridade, chance",
        }
    }

    fn select(self) -> &'static str {
        match self {
            Self::Warframe => "SELECT r.id, r.nome FROM warframes_prime r",
            Self::Reliquia => "SELECT r.id, r.codigo FROM reliquias r",
            Self::Peca => {
                "SELECT r.id, r.nome, w.id, w.nome FROM pecas_prime r JOIN warframes_prime w ON w.id=r.warframe_id"
            }
            Self::Recompensa => {
                "SELECT r.id, p.id, p.nome, l.id, l.codigo, r.raridade, r.chance FROM recompensas r JOIN pecas_prime p ON p.id=r.peca_id JOIN reliquias l ON l.id=r.reliquia_id"
            }
        }
    }

    fn filter(self) -> Option<(&'static str, &'static str)> {
        match self {
            Self::Peca => Some(("warframeId", "r.warframe_id")),
            Self::Recompensa => Some(("pecaId", "r.peca_id")),
            _ => None,
        }
    }

    fn output(self, row: &Row<'_>) -> rusqlite::Result<Value> {
        let id = row.get::<_, i64>(0)?;
        let text = |index| row.get::<_, String>(index);
        let number = |index| row.get::<_, i64>(index);
        Ok(match self {
            Self::Warframe => json!({"id": id, "nome": text(1)?}),
            Self::Reliquia => json!({"id": id, "codigo": text(1)?}),
            Self::Peca => {
                json!({"id": id, "nome": text(1)?, "warframeId": number(2)?, "warframeNome": text(3)?})
            }
            Self::Recompensa => json!({
                "id": id, "pecaId": number(1)?, "pecaNome": text(2)?,
                "reliquiaId": number(3)?, "reliquiaCodigo": text(4)?,
                "raridade": text(5)?, "chancePercentual": number(6)? as f64 / 100.0
            }),
        })
    }

    fn not_found(self, path: &str, id: i64) -> Problem {
        let name = match self {
            Self::Warframe => "Warframe Prime",
            Self::Reliquia => "Relíquia",
            Self::Peca => "Peça Prime",
            Self::Recompensa => "Recompensa",
        };
        Problem::new(
            StatusCode::NOT_FOUND,
            path,
            &format!("{name} com ID {id} não encontrado."),
        )
    }

    pub(crate) fn values(self, input: &Value, path: &str) -> Result<Vec<Sql>, Problem> {
        let bad_body = || Problem::new(StatusCode::BAD_REQUEST, path, "Failed to read request");
        let input = input.as_object().ok_or_else(bad_body)?;
        let mut errors = Map::new();
        let mut values = Vec::new();
        let text_field = match self {
            Self::Warframe => Some(("nome", 100, "Informe o nome.")),
            Self::Reliquia => Some(("codigo", 40, "Informe o código.")),
            Self::Peca => Some(("nome", 120, "Informe o nome.")),
            Self::Recompensa => None,
        };
        if let Some((field, limit, required)) = text_field {
            let text = scalar(input.get(field))
                .map_err(|_| bad_body())?
                .unwrap_or_default();
            // String.strip()/isBlank() seguem Character.isWhitespace no Java.
            let trimmed = text.trim_matches(|c: char| {
                matches!(c, '\u{001c}'..='\u{001f}')
                    || (c.is_whitespace()
                        && !matches!(c, '\u{0085}' | '\u{00a0}' | '\u{2007}' | '\u{202f}'))
            });
            if trimmed.is_empty() {
                errors.insert(field.into(), json!(required));
            } else if text.encode_utf16().count() > limit {
                errors.insert(field.into(), json!(format!("Use até {limit} caracteres.")));
            }
            values.push(Sql::Text(trimmed.to_owned()));
        }
        let ids: &[(&str, &str)] = match self {
            Self::Peca => &[("warframeId", "Informe o ID do Warframe Prime.")],
            Self::Recompensa => &[
                ("pecaId", "Informe o ID da peça."),
                ("reliquiaId", "Informe o ID da relíquia."),
            ],
            _ => &[],
        };
        for &(field, required) in ids {
            let id = match input.get(field) {
                None | Some(Value::Null) => None,
                Some(Value::String(value)) if value.trim().is_empty() => None,
                Some(Value::String(value)) => {
                    Some(value.trim().parse::<i64>().map_err(|_| bad_body())?)
                }
                Some(Value::Number(value)) => Some(
                    value
                        .as_i64()
                        .or_else(|| value.to_string().parse::<Decimal>().ok()?.trunc().to_i64())
                        .ok_or_else(bad_body)?,
                ),
                _ => return Err(bad_body()),
            };
            match id {
                None => {
                    errors.insert(field.into(), json!(required));
                }
                Some(id) if id <= 0 => {
                    errors.insert(field.into(), json!("Use um ID positivo."));
                }
                Some(id) => values.push(Sql::Integer(id)),
            }
        }
        if matches!(self, Self::Recompensa) {
            let rarity = match input.get("raridade") {
                Some(Value::String(value)) if value.trim().is_empty() => None,
                Some(Value::String(value)) => Some(match value.trim() {
                    "COMUM" => "COMUM",
                    "INCOMUM" => "INCOMUM",
                    "RARA" => "RARA",
                    _ => return Err(bad_body()),
                }),
                Some(Value::Number(value)) => Some(match value.as_u64() {
                    Some(0) => "COMUM",
                    Some(1) => "INCOMUM",
                    Some(2) => "RARA",
                    _ => return Err(bad_body()),
                }),
                None | Some(Value::Null) => None,
                _ => return Err(bad_body()),
            };
            if let Some(rarity) = rarity {
                values.push(Sql::Text(rarity.into()));
            } else {
                errors.insert("raridade".into(), json!("Informe a raridade."));
            }
            let field = "chancePercentual";
            let chance = scalar(input.get(field)).map_err(|_| bad_body())?;
            let chance = chance.as_deref().map(str::trim).filter(|s| !s.is_empty());
            if let Some(chance) = chance {
                let decimal = chance.parse::<Decimal>().map_err(|_| bad_body())?;
                let message = if decimal <= Decimal::ZERO {
                    Some("A chance deve ser maior que 0.")
                } else if decimal > Decimal::from(100) {
                    Some("A chance deve ser de até 100.")
                } else if decimal.scale() > 2 {
                    Some("Use até duas casas decimais.")
                } else {
                    None
                };
                if let Some(message) = message {
                    errors.insert(field.into(), json!(message));
                } else {
                    let cents = (decimal * Decimal::from(100))
                        .to_i64()
                        .ok_or_else(bad_body)?;
                    values.push(Sql::Integer(cents));
                }
            } else {
                errors.insert(field.into(), json!("Informe a chance percentual."));
            }
        }
        if errors.is_empty() {
            Ok(values)
        } else {
            Err(Problem::validation(path, errors))
        }
    }

    fn references(self, values: &[Sql]) -> Vec<(Self, i64)> {
        let id = |i| match values[i] {
            Sql::Integer(id) => id,
            _ => unreachable!("ID validado"),
        };
        match self {
            Self::Peca => vec![(Self::Warframe, id(1))],
            Self::Recompensa => vec![(Self::Peca, id(0)), (Self::Reliquia, id(1))],
            _ => vec![],
        }
    }

    pub(crate) fn find(self, conn: &Connection, id: i64) -> rusqlite::Result<Option<Value>> {
        conn.query_row(&format!("{} WHERE r.id=?1", self.select()), [id], |row| {
            self.output(row)
        })
        .optional()
    }
}

fn scalar(value: Option<&Value>) -> Result<Option<String>, ()> {
    match value {
        None | Some(Value::Null) => Ok(None),
        Some(Value::String(value)) => Ok(Some(value.clone())),
        Some(value @ (Value::Number(_) | Value::Bool(_))) => Ok(Some(value.to_string())),
        _ => Err(()),
    }
}

pub(crate) fn routes(database: Database) -> Router {
    let mut router = Router::new();
    for resource in Cadastro::ALL {
        router = router.merge(
            Router::new()
                .route(resource.path(), get(list).post(create))
                .route(
                    &format!("{}/{{id}}", resource.path()),
                    get(read).put(update).delete(remove),
                )
                .layer(Extension(resource)),
        );
    }
    router.with_state(database)
}

async fn list(
    State(db): State<Database>,
    Extension(resource): Extension<Cadastro>,
    RawQuery(query): RawQuery,
) -> Result<Json<Vec<Value>>, Problem> {
    let mut sql = resource.select().to_owned();
    let mut ids = Vec::new();
    if let Some((name, column)) = resource.filter()
        && let Some(raw) = query
    {
        let values: Vec<_> = form_urlencoded::parse(raw.as_bytes())
            .filter(|(key, _)| key == name)
            .map(|(_, value)| value.into_owned())
            .collect();
        if values.len() > 1 {
            return Err(conversion_error(resource.path(), name, &values.join(",")));
        }
        if let Some(value) = values.first().map(|v| v.trim()).filter(|v| !v.is_empty()) {
            ids.push(
                value
                    .parse::<i64>()
                    .map_err(|_| conversion_error(resource.path(), name, value))?,
            );
            sql.push_str(&format!(" WHERE {column}=?1"));
        }
    }
    sql.push_str(match resource {
        Cadastro::Recompensa => " ORDER BY r.chance DESC, r.id",
        _ => " ORDER BY r.id",
    });
    db.run(move |conn| {
        conn.prepare(&sql)?
            .query_map(params_from_iter(ids), |row| resource.output(row))?
            .collect()
    })
    .await
    .map(Json)
    .map_err(|error| Problem::database(resource.path(), error))
}

async fn read(
    State(db): State<Database>,
    Extension(resource): Extension<Cadastro>,
    OriginalUri(uri): OriginalUri,
    Path(id): Path<String>,
) -> Result<Json<Value>, Problem> {
    let path = uri.path();
    let id = parse_id(&id, path)?;
    db.run(move |conn| resource.find(&conn, id))
        .await
        .map_err(|error| Problem::database(path, error))?
        .map(Json)
        .ok_or_else(|| resource.not_found(path, id))
}

async fn create(
    State(db): State<Database>,
    Extension(resource): Extension<Cadastro>,
    OriginalUri(uri): OriginalUri,
    input: Result<Json<Value>, JsonRejection>,
) -> Result<Response, Problem> {
    let path = uri.path();
    let row = save(db, resource, path, None, read_body(input, path)?).await?;
    let location = format!("{}/{}", resource.path(), row["id"]);
    Ok((
        StatusCode::CREATED,
        [(header::LOCATION, location)],
        Json(row),
    )
        .into_response())
}

async fn update(
    State(db): State<Database>,
    Extension(resource): Extension<Cadastro>,
    OriginalUri(uri): OriginalUri,
    Path(id): Path<String>,
    input: Result<Json<Value>, JsonRejection>,
) -> Result<Json<Value>, Problem> {
    let path = uri.path();
    let id = parse_id(&id, path)?;
    save(db, resource, path, Some(id), read_body(input, path)?)
        .await
        .map(Json)
}

async fn save(
    db: Database,
    resource: Cadastro,
    path: &str,
    id: Option<i64>,
    input: Value,
) -> Result<Value, Problem> {
    let mut values = resource.values(&input, path)?;
    let path_owned = path.to_owned();
    db.run(move |mut conn| {
        let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
        if let Some(id) = id
            && resource.find(&tx, id)?.is_none()
        {
            return Ok(Err(resource.not_found(&path_owned, id)));
        }
        for (reference, id) in resource.references(&values) {
            if reference.find(&tx, id)?.is_none() {
                return Ok(Err(reference.not_found(&path_owned, id)));
            }
        }
        let columns = resource.columns();
        let table = resource.table();
        let id = if let Some(id) = id {
            let assignments = columns
                .split(", ")
                .map(|column| format!("{column}=?"))
                .collect::<Vec<_>>()
                .join(", ");
            values.push(Sql::Integer(id));
            tx.execute(
                &format!("UPDATE {table} SET {assignments} WHERE id=?"),
                params_from_iter(values),
            )?;
            id
        } else {
            let marks = vec!["?"; values.len()].join(", ");
            tx.execute(
                &format!("INSERT INTO {table} ({columns}) VALUES ({marks})"),
                params_from_iter(values),
            )?;
            tx.last_insert_rowid()
        };
        let row = resource
            .find(&tx, id)?
            .ok_or(rusqlite::Error::QueryReturnedNoRows)?;
        tx.commit()?;
        Ok(Ok(row))
    })
    .await
    .map_err(|error| Problem::database(path, error))?
}

async fn remove(
    State(db): State<Database>,
    Extension(resource): Extension<Cadastro>,
    OriginalUri(uri): OriginalUri,
    Path(id): Path<String>,
) -> Result<StatusCode, Problem> {
    let path = uri.path();
    let id = parse_id(&id, path)?;
    let table = resource.table();
    let removed = db
        .run(move |conn| conn.execute(&format!("DELETE FROM {table} WHERE id=?1"), [id]))
        .await
        .map_err(|error| Problem::database(path, error))?;
    if removed == 0 {
        return Err(resource.not_found(path, id));
    }
    Ok(StatusCode::NO_CONTENT)
}

fn conversion_error(path: &str, field: &str, value: &str) -> Problem {
    Problem::new(
        StatusCode::BAD_REQUEST,
        path,
        &format!("Failed to convert '{field}' with value: '{value}'"),
    )
}

fn parse_id(id: &str, path: &str) -> Result<i64, Problem> {
    id.parse().map_err(|_| conversion_error(path, "id", id))
}

pub(crate) fn read_body(
    input: Result<Json<Value>, JsonRejection>,
    path: &str,
) -> Result<Value, Problem> {
    input.map(|Json(value)| value).map_err(|error| {
        let (status, detail) = match error.status() {
            StatusCode::UNSUPPORTED_MEDIA_TYPE => (error.status(), "Envie application/json."),
            StatusCode::PAYLOAD_TOO_LARGE => (error.status(), "Corpo da requisição muito grande."),
            _ => (StatusCode::BAD_REQUEST, "Failed to read request"),
        };
        Problem::new(status, path, detail)
    })
}
