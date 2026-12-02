use std::env;
use std::net::{IpAddr, SocketAddr};
use std::path::{Path, PathBuf};

#[derive(Debug, Clone)]
pub struct ServerConfig {
    pub bind_addr: IpAddr,
    pub port: u16,
    pub cors_origins: Vec<String>,
    pub static_dir: PathBuf,
    pub web_dir: PathBuf,
    pub catalogo_arquivo: Option<PathBuf>,
    pub dados_reais_arquivo: Option<PathBuf>,
    pub fixtures_dir: Option<PathBuf>,
    pub warframe_catalogo_arquivo: Option<PathBuf>,
    pub warframe_catalogo_script: Option<PathBuf>,
}

impl ServerConfig {
    pub fn from_env() -> Result<Self, String> {
        let bind_raw = env_non_empty("BIND_ADDR").unwrap_or_else(|| "127.0.0.1".to_string());
        let bind_addr: IpAddr = bind_raw
            .parse()
            .map_err(|err| format!("BIND_ADDR inválido '{bind_raw}': {err}"))?;

        let port_raw = env_non_empty("PORT")
            .or_else(|| env_non_empty("ARQUIVO_PRIME_PORT"))
            .unwrap_or_else(|| "8080".to_string());
        let port: u16 = port_raw
            .parse()
            .map_err(|err| format!("PORT inválida '{port_raw}': {err}"))?;

        let cors_origins = env_non_empty("CORS_ORIGIN")
            .map(|raw| {
                raw.split(',')
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                    .map(ToString::to_string)
                    .collect()
            })
            .unwrap_or_default();

        let static_dir = env_non_empty("ARQUIVO_PRIME_STATIC_DIR")
            .map(PathBuf::from)
            .unwrap_or_else(resolve_default_static_dir);

        let web_dir = env_non_empty("ARQUIVO_PRIME_WEB_DIR")
            .map(PathBuf::from)
            .unwrap_or_else(resolve_default_web_dir);

        let warframe_catalogo_arquivo = env_non_empty("WARFRAME_CATALOGO_ARQUIVO").map(PathBuf::from);
        let warframe_catalogo_script = env_non_empty("WARFRAME_CATALOGO_SCRIPT").map(PathBuf::from);

        let catalogo_arquivo = env_non_empty("ARQUIVO_PRIME_CATALOGO_ARQUIVO")
            .map(PathBuf::from)
            .or_else(|| warframe_catalogo_arquivo.clone())
            .or_else(resolve_default_catalogo_arquivo);

        let dados_reais_arquivo = env_non_empty("ARQUIVO_PRIME_DADOS_REAIS_ARQUIVO")
            .map(PathBuf::from)
            .or_else(|| resolve_default_dados_reais_arquivo(&static_dir));

        let fixtures_dir = env_non_empty("ARQUIVO_PRIME_FIXTURES_DIR").map(PathBuf::from);

        Ok(Self {
            bind_addr,
            port,
            cors_origins,
            static_dir,
            web_dir,
            catalogo_arquivo,
            dados_reais_arquivo,
            fixtures_dir,
            warframe_catalogo_arquivo,
            warframe_catalogo_script,
        })
    }

    pub fn socket_addr(&self) -> SocketAddr {
        SocketAddr::new(self.bind_addr, self.port)
    }
}

fn env_non_empty(name: &str) -> Option<String> {
    env::var(name)
        .ok()
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty())
}

fn resolve_default_static_dir() -> PathBuf {
    let candidates = [
        PathBuf::from("./warframe-api/src/main/resources/static"),
        PathBuf::from("../warframe-api/src/main/resources/static"),
        PathBuf::from("./static"),
    ];
    find_existing_dir(&candidates)
        .or_else(|| find_relative_to_exe(&[
            "warframe-api/src/main/resources/static",
            "../../../warframe-api/src/main/resources/static",
            "../../warframe-api/src/main/resources/static",
            "static",
        ], Path::is_dir))
        .unwrap_or_else(|| PathBuf::from("./static"))
}

fn resolve_default_web_dir() -> PathBuf {
    let candidates = [
        PathBuf::from("./arquivo-prime-rs/web"),
        PathBuf::from("../web"),
        PathBuf::from("./web"),
    ];
    find_existing_dir(&candidates)
        .or_else(|| {
            find_relative_to_exe(
                &[
                    "arquivo-prime-rs/web",
                    "../../web",
                    "../../../web",
                    "../../../arquivo-prime-rs/web",
                    "../web",
                    "web",
                ],
                Path::is_dir,
            )
        })
        .unwrap_or_else(|| PathBuf::from("./arquivo-prime-rs/web"))
}

fn resolve_default_dados_reais_arquivo(static_dir: &Path) -> Option<PathBuf> {
    let candidate = static_dir.join("mapa-estelar-beta/dados-reais.json");
    if candidate.is_file() {
        return Some(candidate);
    }

    let candidates = [
        PathBuf::from("./warframe-api/src/main/resources/static/mapa-estelar-beta/dados-reais.json"),
        PathBuf::from("../warframe-api/src/main/resources/static/mapa-estelar-beta/dados-reais.json"),
        PathBuf::from("./static/mapa-estelar-beta/dados-reais.json"),
    ];
    find_existing_file(&candidates).or_else(|| {
        find_relative_to_exe(
            &[
                "warframe-api/src/main/resources/static/mapa-estelar-beta/dados-reais.json",
                "../../../warframe-api/src/main/resources/static/mapa-estelar-beta/dados-reais.json",
                "../../warframe-api/src/main/resources/static/mapa-estelar-beta/dados-reais.json",
                "static/mapa-estelar-beta/dados-reais.json",
            ],
            Path::is_file,
        )
    })
}

fn resolve_default_catalogo_arquivo() -> Option<PathBuf> {
    let candidates = [
        PathBuf::from("./warframe-api/src/main/resources/catalogo/warframe.json"),
        PathBuf::from("../warframe-api/src/main/resources/catalogo/warframe.json"),
        PathBuf::from("./catalogo/warframe.json"),
    ];
    find_existing_file(&candidates).or_else(|| {
        find_relative_to_exe(
            &[
                "warframe-api/src/main/resources/catalogo/warframe.json",
                "../../../warframe-api/src/main/resources/catalogo/warframe.json",
                "../../warframe-api/src/main/resources/catalogo/warframe.json",
                "catalogo/warframe.json",
            ],
            Path::is_file,
        )
    })
}

fn find_existing_dir(candidates: &[PathBuf]) -> Option<PathBuf> {
    candidates.iter().find(|p| p.is_dir()).cloned()
}

fn find_existing_file(candidates: &[PathBuf]) -> Option<PathBuf> {
    candidates.iter().find(|p| p.is_file()).cloned()
}

fn find_relative_to_exe(relatives: &[&str], predicate: fn(&Path) -> bool) -> Option<PathBuf> {
    let exe = env::current_exe().ok()?;
    let exe_dir = exe.parent()?;
    for rel in relatives {
        let candidate = exe_dir.join(rel);
        if predicate(&candidate) {
            return Some(candidate);
        }
    }
    None
}
