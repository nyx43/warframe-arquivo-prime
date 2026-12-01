mod cadastros;
mod catalogo;
mod database;
mod importar_java;
mod inventario;
mod problem;

use std::{
    env,
    net::{Ipv4Addr, SocketAddrV4},
    path::Path,
};

use axum::{
    Router,
    extract::Request,
    http::{Method, StatusCode, header},
    middleware::{self, Next},
    response::{IntoResponse, Response},
    routing::get,
};
use tokio::net::TcpListener;
use tower_http::services::ServeDir;

const RESOURCES: &str = concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../../warframe-api/src/main/resources"
);
#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error + Send + Sync>> {
    let args: Vec<_> = env::args_os().skip(1).collect();
    match args.as_slice() {
        [] => {}
        [cmd] if cmd == "backup" => {
            println!("{}", database::backup_cli()?.display());
            return Ok(());
        }
        [cmd, path] if cmd == "restore" => {
            database::restore_cli(Path::new(path))?;
            return Ok(());
        }
        [cmd, path] if cmd == "importar-java" => {
            println!("{}", importar_java::import(Path::new(path))?);
            return Ok(());
        }
        _ => {
            return Err(
                "Use: arquivo-prime-server [backup | restore CAMINHO | importar-java CAMINHO]"
                    .into(),
            );
        }
    }
    let database = database::Database::open()?;
    let catalog = catalogo::Catalog::open(database.clone())?;
    let port = match env::var("PORT") {
        Ok(port) => port.parse()?,
        Err(env::VarError::NotPresent) => 8080,
        Err(error) => return Err(error.into()),
    };
    let listener = TcpListener::bind(SocketAddrV4::new(Ipv4Addr::LOCALHOST, port)).await?;
    let address = listener.local_addr()?;
    eprintln!("Arquivo Prime em http://localhost:{}", address.port());

    let web = env::var_os("ARQUIVO_PRIME_WEB_DIR")
        .map(std::path::PathBuf::from)
        .unwrap_or_else(|| Path::new(RESOURCES).join("static"));
    if !web.join("index.html").is_file() {
        return Err("Arquivos web indisponíveis. Defina ARQUIVO_PRIME_WEB_DIR.".into());
    }
    axum::serve(listener, app(address.port(), database, catalog, &web))
        .with_graceful_shutdown(async {
            if let Err(error) = tokio::signal::ctrl_c().await {
                eprintln!("Falha ao aguardar Ctrl+C: {error}");
            }
        })
        .await?;
    Ok(())
}

fn app(port: u16, database: database::Database, catalog: catalogo::Catalog, web: &Path) -> Router {
    Router::new()
        .merge(cadastros::routes(database.clone()))
        .merge(inventario::routes(database, catalog.clone()))
        .merge(catalogo::routes(catalog))
        .route(
            "/mapa-estelar-beta",
            get(|| async { axum::response::Redirect::permanent("/mapa-estelar-beta/") }),
        )
        .fallback_service(ServeDir::new(web))
        .layer(middleware::from_fn(move |request, next| {
            check_local_request(port, request, next)
        }))
}

async fn check_local_request(port: u16, request: Request, next: Next) -> Response {
    let authority = request
        .headers()
        .get(header::HOST)
        .and_then(|host| host.to_str().ok());
    let Some(host) = authority.filter(|host| {
        ["localhost", "127.0.0.1"]
            .iter()
            .any(|name| host.eq_ignore_ascii_case(&format!("{name}:{port}")))
    }) else {
        return StatusCode::FORBIDDEN.into_response();
    };

    if !matches!(*request.method(), Method::GET | Method::HEAD) {
        let expected_origin = format!("http://{host}");
        let foreign_origin = request.headers().get(header::ORIGIN).is_some_and(|origin| {
            !origin
                .as_bytes()
                .eq_ignore_ascii_case(expected_origin.as_bytes())
        });
        let foreign_site = request
            .headers()
            .get("sec-fetch-site")
            .is_some_and(|site| !matches!(site.as_bytes(), b"same-origin" | b"none"));
        if foreign_origin || foreign_site {
            return StatusCode::FORBIDDEN.into_response();
        }
    }

    next.run(request).await
}
