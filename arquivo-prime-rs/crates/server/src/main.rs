use std::sync::Arc;

use arquivo_prime_core::{AppPaths, CoreService, DatabaseManager};
use arquivo_prime_server::{build_router, AppState, ServerConfig};
use tokio::net::TcpListener;
use tracing::{error, info};

#[tokio::main]
async fn main() {
    init_tracing();

    if let Err(err) = run().await {
        error!("{err}");
        std::process::exit(1);
    }
}

async fn run() -> Result<(), String> {
    let config = ServerConfig::from_env()?;
    let paths = AppPaths::resolve().map_err(|e| format!("Erro ao resolver diretórios: {e}"))?;
    let db = Arc::new(
        DatabaseManager::open(paths.clone())
            .map_err(|e| format!("Erro ao abrir bancos SQLite: {e}"))?,
    );
    let core = CoreService::new(db);
    let addr = config.socket_addr();
    let static_dir = config.static_dir.clone();
    let web_dir = config.web_dir.clone();

    let state = AppState::new(core, config);
    let app = build_router(state);

    let listener = TcpListener::bind(addr)
        .await
        .map_err(|e| format!("Erro ao escutar em {addr}: {e}"))?;

    info!(
        "arquivo-prime-server escutando em http://{addr} (static={}, web={}, data={})",
        static_dir.display(),
        web_dir.display(),
        paths.data_dir.display()
    );

    axum::serve(listener, app)
        .with_graceful_shutdown(shutdown_signal())
        .await
        .map_err(|e| format!("Erro no servidor HTTP: {e}"))
}

fn init_tracing() {
    let filter = tracing_subscriber::EnvFilter::try_from_default_env()
        .unwrap_or_else(|_| tracing_subscriber::EnvFilter::new("info"));
    let _ = tracing_subscriber::fmt()
        .with_env_filter(filter)
        .with_target(false)
        .compact()
        .try_init();
}

async fn shutdown_signal() {
    let ctrl_c = async {
        let _ = tokio::signal::ctrl_c().await;
    };

    #[cfg(unix)]
    let terminate = async {
        match tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate()) {
            Ok(mut sig) => {
                sig.recv().await;
            }
            Err(_) => std::future::pending::<()>().await,
        }
    };

    #[cfg(not(unix))]
    let terminate = std::future::pending::<()>();

    tokio::select! {
        _ = ctrl_c => {}
        _ = terminate => {}
    }

    info!("Sinal de encerramento recebido; finalizando servidor.");
}
