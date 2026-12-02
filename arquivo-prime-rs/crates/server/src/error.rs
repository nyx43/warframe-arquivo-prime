use std::collections::BTreeMap;

use arquivo_prime_core::ApiError;
use axum::body::Bytes;
use axum::extract::{FromRequest, Request};
use axum::http::{header, HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde::de::DeserializeOwned;
use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ServerProblemDetail {
    pub status: u16,
    pub title: &'static str,
    pub detail: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub campos: Option<BTreeMap<String, String>>,
}

#[derive(Debug)]
pub enum ServerError {
    Core(ApiError),
    Http {
        status: StatusCode,
        detail: String,
        campos: Option<BTreeMap<String, String>>,
    },
}

impl ServerError {
    pub fn bad_request_field(field: impl Into<String>, message: impl Into<String>) -> Self {
        let mut campos = BTreeMap::new();
        campos.insert(field.into(), message.into());
        Self::Http {
            status: StatusCode::BAD_REQUEST,
            detail: "Confira os campos enviados.".to_string(),
            campos: Some(campos),
        }
    }

    pub fn not_found(detail: impl Into<String>) -> Self {
        Self::Http {
            status: StatusCode::NOT_FOUND,
            detail: detail.into(),
            campos: None,
        }
    }

    pub fn unsupported_media_type(detail: impl Into<String>) -> Self {
        Self::Http {
            status: StatusCode::UNSUPPORTED_MEDIA_TYPE,
            detail: detail.into(),
            campos: None,
        }
    }

    pub fn conflict(detail: impl Into<String>) -> Self {
        Self::Http {
            status: StatusCode::CONFLICT,
            detail: detail.into(),
            campos: None,
        }
    }

    pub fn bad_gateway(detail: impl Into<String>) -> Self {
        Self::Http {
            status: StatusCode::BAD_GATEWAY,
            detail: detail.into(),
            campos: None,
        }
    }

    pub fn service_unavailable(detail: impl Into<String>) -> Self {
        Self::Http {
            status: StatusCode::SERVICE_UNAVAILABLE,
            detail: detail.into(),
            campos: None,
        }
    }
}

impl From<ApiError> for ServerError {
    fn from(err: ApiError) -> Self {
        Self::Core(err)
    }
}

impl IntoResponse for ServerError {
    fn into_response(self) -> Response {
        let (status, problem) = match self {
            Self::Core(err) => {
                let pd = err.to_problem_detail();
                let status =
                    StatusCode::from_u16(pd.status).unwrap_or(StatusCode::INTERNAL_SERVER_ERROR);
                let problem = ServerProblemDetail {
                    status: status.as_u16(),
                    title: status.canonical_reason().unwrap_or("Error"),
                    detail: pd.detail,
                    campos: pd.campos,
                };
                (status, problem)
            }
            Self::Http {
                status,
                detail,
                campos,
            } => {
                let problem = ServerProblemDetail {
                    status: status.as_u16(),
                    title: status.canonical_reason().unwrap_or("Error"),
                    detail,
                    campos,
                };
                (status, problem)
            }
        };

        let mut response = (status, Json(problem)).into_response();
        response.headers_mut().insert(
            header::CONTENT_TYPE,
            header::HeaderValue::from_static("application/problem+json"),
        );
        response
    }
}

pub fn ensure_json_content_type(headers: &HeaderMap) -> Result<(), ServerError> {
    let Some(raw) = headers.get(header::CONTENT_TYPE) else {
        return Err(ServerError::unsupported_media_type(
            "Content-Type 'application/json' é obrigatório.",
        ));
    };
    let Ok(ct) = raw.to_str() else {
        return Err(ServerError::unsupported_media_type(
            "Cabeçalho Content-Type inválido.",
        ));
    };
    let media_type = ct.split(';').next().unwrap_or("").trim().to_ascii_lowercase();
    if media_type == "application/json" || media_type.ends_with("+json") {
        Ok(())
    } else {
        Err(ServerError::unsupported_media_type(
            "Content-Type deve ser 'application/json'.",
        ))
    }
}

/// Extractor JSON que garante `Content-Type: application/json` (`415`) e
/// converte erros de sintaxe/tipo em `ProblemDetail` `400` compatível com Java.
pub struct ApiJson<T>(pub T);

impl<S, T> FromRequest<S> for ApiJson<T>
where
    S: Send + Sync,
    T: DeserializeOwned,
{
    type Rejection = ServerError;

    async fn from_request(req: Request, state: &S) -> Result<Self, Self::Rejection> {
        ensure_json_content_type(req.headers())?;
        let bytes = Bytes::from_request(req, state)
            .await
            .map_err(|_| ServerError::bad_request_field("payload", "Não foi possível ler o corpo da requisição."))?;

        let value: serde_json::Value = serde_json::from_slice(&bytes)
            .map_err(|_| ServerError::bad_request_field("payload", "JSON inválido."))?;

        match serde_json::from_value::<T>(value.clone()) {
            Ok(parsed) => Ok(Self(parsed)),
            Err(err) => {
                let campos = infer_invalid_fields(&value, &err.to_string());
                Err(ServerError::Http {
                    status: StatusCode::BAD_REQUEST,
                    detail: "Confira os campos enviados.".to_string(),
                    campos: Some(campos),
                })
            }
        }
    }
}

/// Extractor de corpo JSON bruto em UTF-8 garantindo `Content-Type: application/json` (`415`).
pub struct RawJsonBody(pub String);

impl<S> FromRequest<S> for RawJsonBody
where
    S: Send + Sync,
{
    type Rejection = ServerError;

    async fn from_request(req: Request, state: &S) -> Result<Self, Self::Rejection> {
        ensure_json_content_type(req.headers())?;
        let bytes = Bytes::from_request(req, state)
            .await
            .map_err(|_| ServerError::bad_request_field("payload", "Não foi possível ler o corpo da requisição."))?;
        let text = String::from_utf8(bytes.to_vec())
            .map_err(|_| ServerError::bad_request_field("payload", "Corpo deve estar em UTF-8 válido."))?;
        Ok(Self(text))
    }
}

fn infer_invalid_fields(value: &serde_json::Value, err_msg: &str) -> BTreeMap<String, String> {
    let mut campos = BTreeMap::new();
    if let Some(obj) = value.as_object() {
        for (key, val) in obj {
            let looks_relevant = err_msg.contains(key)
                || (key == "raridade" && !val.is_null())
                || (key == "chancePercentual" && !val.is_null() && !val.is_number())
                || ((key == "warframeId" || key == "pecaId" || key == "reliquiaId")
                    && !val.is_null()
                    && !val.is_i64());
            if looks_relevant {
                campos.insert(key.clone(), format!("Valor inválido para '{key}'."));
            }
        }
    }
    if campos.is_empty() {
        campos.insert("payload".to_string(), format!("Payload JSON inválido: {err_msg}"));
    }
    campos
}
