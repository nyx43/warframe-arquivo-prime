use std::env;
use std::path::{Path, PathBuf};

use directories::{BaseDirs, ProjectDirs};

use crate::domain::ApiError;

pub const ENV_DATA_DIR: &str = "ARQUIVO_PRIME_DATA_DIR";
pub const ENV_CATALOG_DIR: &str = "ARQUIVO_PRIME_CATALOG_DIR";
pub const ENV_CACHE_DIR: &str = "ARQUIVO_PRIME_CACHE_DIR";
pub const ENV_CONFIG_DIR: &str = "ARQUIVO_PRIME_CONFIG_DIR";

/// Diretórios nativos da aplicação (XDG no Linux, AppData/LocalAppData no Windows),
/// com suporte a overrides via variáveis de ambiente.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AppPaths {
    pub data_dir: PathBuf,
    pub catalog_dir: PathBuf,
    pub cache_dir: PathBuf,
    pub config_dir: PathBuf,
}

impl AppPaths {
    /// Resolve os diretórios nativos do SO aplicando os overrides de ambiente quando definidos.
    pub fn resolve() -> Result<Self, ApiError> {
        let project = ProjectDirs::from(
            "",
            "",
            if cfg!(windows) {
                "ArquivoPrime"
            } else {
                "arquivo-prime"
            },
        )
        .ok_or_else(|| {
            ApiError::interno("Não foi possível determinar os diretórios padrão do sistema.")
        })?;

        let default_data = project.data_dir().to_path_buf();
        let default_catalog = if cfg!(windows) {
            BaseDirs::new()
                .map(|b| b.data_local_dir().join("ArquivoPrime"))
                .unwrap_or_else(|| project.data_local_dir().to_path_buf())
        } else {
            default_data.clone()
        };
        let default_cache = project.cache_dir().to_path_buf();
        let default_config = project.config_dir().to_path_buf();

        Ok(Self {
            data_dir: env_override(ENV_DATA_DIR).unwrap_or(default_data),
            catalog_dir: env_override(ENV_CATALOG_DIR).unwrap_or(default_catalog),
            cache_dir: env_override(ENV_CACHE_DIR).unwrap_or(default_cache),
            config_dir: env_override(ENV_CONFIG_DIR).unwrap_or(default_config),
        })
    }

    /// Cria um conjunto de caminhos isolado sob um diretório raiz (útil para testes).
    pub fn from_root(root: impl AsRef<Path>) -> Self {
        let root = root.as_ref();
        Self {
            data_dir: root.join("data"),
            catalog_dir: root.join("catalog"),
            cache_dir: root.join("cache"),
            config_dir: root.join("config"),
        }
    }

    /// Garante que todos os diretórios de dados, backups, catálogo, cache e configuração existam.
    pub fn ensure_dirs(&self) -> Result<(), ApiError> {
        std::fs::create_dir_all(&self.data_dir)?;
        std::fs::create_dir_all(self.backups_dir())?;
        std::fs::create_dir_all(&self.catalog_dir)?;
        std::fs::create_dir_all(&self.cache_dir)?;
        std::fs::create_dir_all(&self.config_dir)?;
        Ok(())
    }

    pub fn usuario_db_path(&self) -> PathBuf {
        self.data_dir.join("usuario.db")
    }

    pub fn backups_dir(&self) -> PathBuf {
        self.data_dir.join("backups")
    }

    pub fn catalogo_db_path(&self) -> PathBuf {
        self.catalog_dir.join("catalogo.db")
    }

    pub fn cache_db_path(&self) -> PathBuf {
        self.cache_dir.join("cache.db")
    }

    pub fn config_file_path(&self) -> PathBuf {
        self.config_dir.join("config.toml")
    }
}

fn env_override(var: &str) -> Option<PathBuf> {
    env::var_os(var).and_then(|val| {
        let s = val.to_string_lossy();
        let trimmed = s.trim();
        if trimmed.is_empty() {
            None
        } else {
            Some(PathBuf::from(trimmed))
        }
    })
}
