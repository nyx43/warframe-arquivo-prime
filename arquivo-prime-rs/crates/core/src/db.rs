use std::sync::Mutex;

use chrono::Utc;
use rusqlite::{params, Connection};

use crate::domain::ApiError;
use crate::paths::AppPaths;

struct Migration {
    version: i64,
    name: &'static str,
    sql: &'static str,
}

const USUARIO_MIGRATIONS: &[Migration] = &[Migration {
    version: 1,
    name: "001_initial_usuario",
    sql: r#"
        CREATE TABLE IF NOT EXISTS warframes_prime (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nome TEXT NOT NULL UNIQUE
        );

        CREATE TABLE IF NOT EXISTS pecas_prime (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nome TEXT NOT NULL,
            warframe_id INTEGER NOT NULL,
            FOREIGN KEY (warframe_id) REFERENCES warframes_prime(id) ON DELETE RESTRICT,
            UNIQUE (warframe_id, nome)
        );
        CREATE INDEX IF NOT EXISTS idx_pecas_prime_warframe_id ON pecas_prime(warframe_id);

        CREATE TABLE IF NOT EXISTS reliquias (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            codigo TEXT NOT NULL UNIQUE
        );

        CREATE TABLE IF NOT EXISTS recompensas (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            peca_id INTEGER NOT NULL,
            reliquia_id INTEGER NOT NULL,
            raridade TEXT NOT NULL CHECK (raridade IN ('COMUM', 'INCOMUM', 'RARA')),
            chance_percentual REAL NOT NULL,
            FOREIGN KEY (peca_id) REFERENCES pecas_prime(id) ON DELETE RESTRICT,
            FOREIGN KEY (reliquia_id) REFERENCES reliquias(id) ON DELETE RESTRICT,
            UNIQUE (peca_id, reliquia_id)
        );
        CREATE INDEX IF NOT EXISTS idx_recompensas_peca_id ON recompensas(peca_id);

        CREATE TABLE IF NOT EXISTS user_inventory (
            kind TEXT NOT NULL CHECK (kind IN ('peca', 'item_concluido', 'reliquia', 'unmapped')),
            item_key TEXT NOT NULL,
            intacta INTEGER NOT NULL DEFAULT 0,
            excepcional INTEGER NOT NULL DEFAULT 0,
            impecavel INTEGER NOT NULL DEFAULT 0,
            radiante INTEGER NOT NULL DEFAULT 0,
            quantidade INTEGER NOT NULL DEFAULT 0,
            payload_json TEXT,
            updated_at TEXT NOT NULL,
            PRIMARY KEY (kind, item_key)
        );

        CREATE TABLE IF NOT EXISTS migration_history (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            fingerprint_sha256 TEXT NOT NULL UNIQUE,
            source TEXT NOT NULL,
            backup_path TEXT,
            counts_json TEXT NOT NULL,
            migrated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS user_config (
            config_key TEXT PRIMARY KEY,
            value_json TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
    "#,
}];

const CATALOGO_MIGRATIONS: &[Migration] = &[
    Migration {
        version: 1,
        name: "001_initial_catalogo",
        sql: r#"
            CREATE TABLE IF NOT EXISTS catalog_meta (
                meta_key TEXT PRIMARY KEY,
                value_text TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
        "#,
    },
    Migration {
        version: 2,
        name: "002_canonical_catalog_fts5",
        sql: r#"
            CREATE TABLE IF NOT EXISTS canonical_items (
                canonical_id TEXT PRIMARY KEY,
                kind TEXT NOT NULL,
                subkind TEXT,
                rarity TEXT,
                mastery_req INTEGER NOT NULL DEFAULT 0,
                ducats INTEGER,
                vaulted INTEGER,
                craftable INTEGER NOT NULL DEFAULT 0,
                icon_asset TEXT,
                metadata_json TEXT
            );
            CREATE INDEX IF NOT EXISTS idx_canonical_items_kind
                ON canonical_items(kind);

            CREATE TABLE IF NOT EXISTS item_external_ids (
                canonical_id TEXT NOT NULL REFERENCES canonical_items(canonical_id) ON DELETE CASCADE,
                source TEXT NOT NULL,
                external_id TEXT NOT NULL,
                PRIMARY KEY (source, external_id)
            );
            CREATE INDEX IF NOT EXISTS idx_item_external_ids_canonical
                ON item_external_ids(canonical_id);

            CREATE TABLE IF NOT EXISTS item_translations (
                canonical_id TEXT NOT NULL REFERENCES canonical_items(canonical_id) ON DELETE CASCADE,
                lang TEXT NOT NULL,
                name TEXT NOT NULL,
                short_desc TEXT,
                effect_template TEXT,
                PRIMARY KEY (canonical_id, lang)
            );
            CREATE INDEX IF NOT EXISTS idx_item_translations_lang_name
                ON item_translations(lang, name);

            CREATE VIRTUAL TABLE IF NOT EXISTS items_fts USING fts5(
                canonical_id UNINDEXED,
                lang UNINDEXED,
                kind UNINDEXED,
                search_text,
                tokenize='unicode61 remove_diacritics 2'
            );

            CREATE TABLE IF NOT EXISTS recipes (
                result_id TEXT PRIMARY KEY REFERENCES canonical_items(canonical_id) ON DELETE CASCADE,
                build_price INTEGER NOT NULL DEFAULT 0,
                build_time_sec INTEGER NOT NULL DEFAULT 0,
                result_qty INTEGER NOT NULL DEFAULT 1
            );

            CREATE TABLE IF NOT EXISTS recipe_ingredients (
                recipe_id TEXT NOT NULL REFERENCES recipes(result_id) ON DELETE CASCADE,
                ingredient_id TEXT NOT NULL REFERENCES canonical_items(canonical_id) ON DELETE CASCADE,
                quantity INTEGER NOT NULL CHECK (quantity > 0),
                PRIMARY KEY (recipe_id, ingredient_id)
            );
            CREATE INDEX IF NOT EXISTS idx_recipe_ingredients_ingredient
                ON recipe_ingredients(ingredient_id);

            CREATE TABLE IF NOT EXISTS relic_rewards (
                relic_id TEXT NOT NULL REFERENCES canonical_items(canonical_id) ON DELETE CASCADE,
                reward_id TEXT NOT NULL REFERENCES canonical_items(canonical_id) ON DELETE CASCADE,
                rarity TEXT NOT NULL,
                chance_intact REAL NOT NULL,
                chance_exceptional REAL NOT NULL,
                chance_flawless REAL NOT NULL,
                chance_radiant REAL NOT NULL,
                PRIMARY KEY (relic_id, reward_id)
            );
            CREATE INDEX IF NOT EXISTS idx_relic_rewards_reward
                ON relic_rewards(reward_id);

            CREATE TABLE IF NOT EXISTS item_drop_sources (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                item_id TEXT NOT NULL REFERENCES canonical_items(canonical_id) ON DELETE CASCADE,
                source_type TEXT NOT NULL,
                source_id TEXT NOT NULL,
                source_label TEXT NOT NULL,
                rotation TEXT,
                rarity TEXT,
                chance REAL,
                map_hash TEXT
            );
            CREATE INDEX IF NOT EXISTS idx_item_drop_sources_item_id
                ON item_drop_sources(item_id);
        "#,
    },
];

const CACHE_MIGRATIONS: &[Migration] = &[Migration {
    version: 1,
    name: "001_initial_cache",
    sql: r#"
        CREATE TABLE IF NOT EXISTS cache_entries (
            namespace TEXT NOT NULL,
            cache_key TEXT NOT NULL,
            payload TEXT NOT NULL,
            fetched_at TEXT NOT NULL,
            ttl_seconds INTEGER NOT NULL,
            PRIMARY KEY (namespace, cache_key)
        );
    "#,
}];

/// Gerenciador dos 3 bancos SQLite locais (`usuario.db`, `catalogo.db`, `cache.db`).
pub struct DatabaseManager {
    pub paths: AppPaths,
    pub usuario: Mutex<Connection>,
    pub catalogo: Mutex<Connection>,
    pub cache: Mutex<Connection>,
}

impl DatabaseManager {
    /// Abre os 3 bancos nos caminhos resolvidos, aplica PRAGMAs (WAL, foreign_keys, busy_timeout)
    /// e executa as migrações versionadas pendentes.
    pub fn open(paths: AppPaths) -> Result<Self, ApiError> {
        paths.ensure_dirs()?;

        let mut usuario = Connection::open(paths.usuario_db_path())?;
        configure_sqlite(&usuario)?;
        apply_migrations(&mut usuario, USUARIO_MIGRATIONS)?;

        let mut catalogo = Connection::open(paths.catalogo_db_path())?;
        configure_sqlite(&catalogo)?;
        apply_migrations(&mut catalogo, CATALOGO_MIGRATIONS)?;

        let mut cache = Connection::open(paths.cache_db_path())?;
        configure_sqlite(&cache)?;
        apply_migrations(&mut cache, CACHE_MIGRATIONS)?;

        Ok(Self {
            paths,
            usuario: Mutex::new(usuario),
            catalogo: Mutex::new(catalogo),
            cache: Mutex::new(cache),
        })
    }

    pub fn schema_version_usuario(&self) -> Result<i64, ApiError> {
        let conn = self.lock_usuario()?;
        current_schema_version(&conn)
    }

    pub fn schema_version_catalogo(&self) -> Result<i64, ApiError> {
        let conn = self.lock_catalogo()?;
        current_schema_version(&conn)
    }

    pub fn schema_version_cache(&self) -> Result<i64, ApiError> {
        let conn = self.lock_cache()?;
        current_schema_version(&conn)
    }

    pub fn lock_usuario(&self) -> Result<std::sync::MutexGuard<'_, Connection>, ApiError> {
        self.usuario
            .lock()
            .map_err(|_| ApiError::interno("Falha ao adquirir lock de usuario.db"))
    }

    pub fn lock_catalogo(&self) -> Result<std::sync::MutexGuard<'_, Connection>, ApiError> {
        self.catalogo
            .lock()
            .map_err(|_| ApiError::interno("Falha ao adquirir lock de catalogo.db"))
    }

    pub fn lock_cache(&self) -> Result<std::sync::MutexGuard<'_, Connection>, ApiError> {
        self.cache
            .lock()
            .map_err(|_| ApiError::interno("Falha ao adquirir lock de cache.db"))
    }
}

pub fn configure_sqlite(conn: &Connection) -> Result<(), ApiError> {
    conn.execute_batch(
        "PRAGMA journal_mode = WAL;
         PRAGMA foreign_keys = ON;
         PRAGMA busy_timeout = 5000;",
    )?;
    Ok(())
}

fn current_schema_version(conn: &Connection) -> Result<i64, ApiError> {
    let version: Option<i64> = conn.query_row(
        "SELECT MAX(version) FROM schema_migrations",
        [],
        |row| row.get(0),
    )?;
    Ok(version.unwrap_or(0))
}

fn apply_migrations(conn: &mut Connection, migrations: &[Migration]) -> Result<(), ApiError> {
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS schema_migrations (
            version INTEGER PRIMARY KEY,
            name TEXT NOT NULL,
            applied_at TEXT NOT NULL
        );",
    )?;

    let current = current_schema_version(conn)?;
    for migration in migrations {
        if migration.version <= current {
            continue;
        }
        let tx = conn.transaction()?;
        tx.execute_batch(migration.sql)?;
        tx.execute(
            "INSERT INTO schema_migrations (version, name, applied_at) VALUES (?1, ?2, ?3)",
            params![migration.version, migration.name, Utc::now().to_rfc3339()],
        )?;
        tx.commit()?;
    }

    Ok(())
}
