use axum::{
    Json,
    http::{StatusCode, header},
    response::{IntoResponse, Response},
};
use rusqlite::ErrorCode;
use serde_json::{Value, json};

#[derive(Debug)]
pub(crate) struct Problem {
    status: StatusCode,
    body: Value,
}

impl Problem {
    pub(crate) fn new(status: StatusCode, path: &str, detail: &str) -> Self {
        Self {
            status,
            body: json!({
                "type": "about:blank",
                "title": status.canonical_reason(),
                "status": status.as_u16(),
                "detail": detail,
                "instance": path
            }),
        }
    }

    pub(crate) fn validation(path: &str, fields: serde_json::Map<String, Value>) -> Self {
        let mut problem = Self::new(StatusCode::BAD_REQUEST, path, "Confira os campos enviados.");
        problem.body["campos"] = Value::Object(fields);
        problem
    }

    pub(crate) fn database(path: &str, error: rusqlite::Error) -> Self {
        if error.sqlite_error_code() == Some(ErrorCode::ConstraintViolation) {
            return Self::new(
                StatusCode::CONFLICT,
                path,
                "Já existe um registro com esses dados ou o registro está vinculado a outro.",
            );
        }
        eprintln!("Falha no SQLite: {error}");
        Self::new(
            StatusCode::INTERNAL_SERVER_ERROR,
            path,
            "Falha ao acessar os cadastros.",
        )
    }
}

impl IntoResponse for Problem {
    fn into_response(self) -> Response {
        (
            self.status,
            [(header::CONTENT_TYPE, "application/problem+json")],
            Json(self.body),
        )
            .into_response()
    }
}
