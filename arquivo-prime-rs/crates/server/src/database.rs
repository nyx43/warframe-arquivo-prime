use std::{
    env, fs, io,
    path::{Path, PathBuf},
    sync::Arc,
    time::Duration,
};

use rusqlite::{Connection, OpenFlags, TransactionBehavior, backup::Backup};

type Result<T> = std::result::Result<T, Box<dyn std::error::Error + Send + Sync>>;
const USER_MIGRATIONS: &[&str] = &[
    include_str!("../migrations/usuario/001_cadastros.sql"),
    include_str!("../migrations/usuario/002_relacoes.sql"),
    include_str!("../migrations/usuario/003_inventario.sql"),
];

#[derive(Clone)]
pub(crate) struct Database {
    pub(crate) user: PathBuf,
    catalog: PathBuf,
    pub(crate) backups: PathBuf,
    _lock: Arc<fs::File>,
}

impl Database {
    pub(crate) fn open() -> Result<Self> {
        let data = directory("ARQUIVO_PRIME_DATA_DIR", dirs::data_dir, "data")?;
        let catalog = directory("ARQUIVO_PRIME_CATALOG_DIR", dirs::data_local_dir, "")?;
        let cache = directory("ARQUIVO_PRIME_CACHE_DIR", dirs::cache_dir, "cache")?;
        let (user, lock) = locked_user(&data)?;
        let database = Self {
            user,
            catalog: catalog.join("catalogo.db"),
            backups: data.join("backups"),
            _lock: Arc::new(lock),
        };
        let mut user = connect(&database.user)?;
        let version = version(&user)?;
        if version > 0 && version < USER_MIGRATIONS.len() as i64 {
            database.snapshot("pre-schema")?;
        }
        migrate(&mut user, USER_MIGRATIONS)?;
        migrate(
            &mut connect(&database.catalog)?,
            &[include_str!("../migrations/catalogo/001_snapshot.sql")],
        )?;
        migrate(
            &mut connect(&cache.join("cache.db"))?,
            &[include_str!("../migrations/cache/001_cache.sql")],
        )?;
        Ok(database)
    }

    pub(crate) fn snapshot(&self, label: &str) -> Result<PathBuf> {
        make_snapshot(&self.user, &self.backups, label)
    }

    pub(crate) fn catalog_conn(&self) -> rusqlite::Result<Connection> {
        connect(&self.catalog)
    }

    pub(crate) async fn run<T: Send + 'static>(
        self,
        operation: impl FnOnce(Connection) -> rusqlite::Result<T> + Send + 'static,
    ) -> rusqlite::Result<T> {
        tokio::task::spawn_blocking(move || operation(connect(&self.user)?))
            .await
            .map_err(|error| rusqlite::Error::ToSqlConversionFailure(error.into()))?
    }
}

fn directory(key: &str, native: fn() -> Option<PathBuf>, windows_subdir: &str) -> Result<PathBuf> {
    if let Some(path) = env::var_os(key).filter(|v| !v.is_empty()) {
        return Ok(PathBuf::from(path));
    }
    let root = native().ok_or_else(|| io::Error::new(io::ErrorKind::NotFound, key.to_owned()))?;
    if cfg!(windows) {
        Ok(root.join("ArquivoPrime").join(windows_subdir))
    } else {
        Ok(root.join("arquivo-prime"))
    }
}

fn locked_user(data: &Path) -> Result<(PathBuf, fs::File)> {
    fs::create_dir_all(data)?;
    let lock = fs::OpenOptions::new()
        .read(true)
        .write(true)
        .create(true)
        .truncate(false)
        .open(data.join("usuario.lock"))?;
    lock.try_lock()
        .map_err(|error| io::Error::other(format!("usuario.db em uso: {error}")))?;
    Ok((data.join("usuario.db"), lock))
}

pub(crate) fn connect(path: &Path) -> rusqlite::Result<Connection> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| rusqlite::Error::ToSqlConversionFailure(e.into()))?;
    }
    let connection = Connection::open(path)?;
    connection.busy_timeout(Duration::from_secs(5))?;
    connection.pragma_update(None, "foreign_keys", true)?;
    Ok(connection)
}

fn version(connection: &Connection) -> rusqlite::Result<i64> {
    connection.pragma_query_value(None, "user_version", |row| row.get(0))
}

fn migrate(connection: &mut Connection, scripts: &[&str]) -> Result<()> {
    connection.pragma_update(None, "journal_mode", "WAL")?;
    let transaction = connection.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let installed = version(&transaction)?;
    if !(0..=scripts.len() as i64).contains(&installed) {
        return Err(format!("Versão SQLite incompatível: {installed}").into());
    }
    for (index, sql) in scripts.iter().enumerate().skip(installed as usize) {
        transaction.execute_batch(sql)?;
        transaction.pragma_update(None, "user_version", index as i64 + 1)?;
    }
    transaction.commit()?;
    Ok(())
}

pub(crate) fn save_raw(dir: &Path, label: &str, raw: &[u8]) -> Result<PathBuf> {
    use io::Write;
    fs::create_dir_all(dir)?;
    let mut file = temporary(dir, label)?;
    file.write_all(raw)?;
    file.as_file().sync_all()?;
    persist(file, "json")
}

fn temporary(dir: &Path, label: &str) -> io::Result<tempfile::NamedTempFile> {
    let time = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    tempfile::Builder::new()
        .prefix(&format!("{label}-{time}-"))
        .tempfile_in(dir)
}

fn persist(file: tempfile::NamedTempFile, extension: &str) -> Result<PathBuf> {
    let target = file.path().with_extension(extension);
    file.persist_noclobber(&target)?;
    Ok(target)
}

fn verify(connection: &Connection) -> Result<()> {
    let integrity: String = connection.pragma_query_value(None, "integrity_check", |r| r.get(0))?;
    let invalid_fk: bool = connection.query_row(
        "SELECT EXISTS (SELECT 1 FROM pragma_foreign_key_check)",
        [],
        |r| r.get(0),
    )?;
    if integrity != "ok" || invalid_fk {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "Falha na verificação de integridade SQLite",
        )
        .into());
    }
    Ok(())
}

fn make_snapshot(user: &Path, dir: &Path, label: &str) -> Result<PathBuf> {
    fs::create_dir_all(dir)?;
    let file = temporary(dir, label)?;
    let source = Connection::open_with_flags(user, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
    {
        let mut target = Connection::open(file.path())?;
        copy_database(&source, &mut target)?;
        verify(&target)?;
    }
    file.as_file().sync_all()?;
    let path = persist(file, "sqlite")?;
    if let Err(error) = rotate(dir) {
        eprintln!("Falha ao rotacionar backups do SQLite: {error}");
    }
    Ok(path)
}

fn rotate(dir: &Path) -> io::Result<()> {
    let mut backups = fs::read_dir(dir)?.collect::<io::Result<Vec<_>>>()?;
    backups.retain(|entry| {
        let name = entry.file_name();
        let name = name.to_string_lossy();
        name.ends_with(".sqlite")
            && ["pre-", "manual-"]
                .iter()
                .any(|prefix| name.starts_with(prefix))
    });
    backups.sort_by_cached_key(|entry| entry.metadata().and_then(|meta| meta.modified()).ok());
    let excess = backups.len().saturating_sub(10);
    for entry in backups.into_iter().take(excess) {
        fs::remove_file(entry.path())?;
    }
    Ok(())
}

fn copy_database(source: &Connection, target: &mut Connection) -> rusqlite::Result<()> {
    Backup::new(source, target)?.run_to_completion(100, Duration::from_millis(10), None)
}

pub(crate) fn backup_cli() -> Result<PathBuf> {
    let data = directory("ARQUIVO_PRIME_DATA_DIR", dirs::data_dir, "data")?;
    let (user, _lock) = locked_user(&data)?;
    make_snapshot(&user, &data.join("backups"), "manual")
}

fn validate_user(connection: &Connection) -> Result<()> {
    let installed = version(connection)?;
    let tables: &[&[&str]] = &[
        &["warframes_prime", "reliquias"],
        &["pecas_prime", "recompensas"],
        &[
            "user_inventory",
            "user_state",
            "unmapped_archive",
            "user_migrations",
        ],
    ];
    if !(1..=USER_MIGRATIONS.len() as i64).contains(&installed) {
        return Err("O arquivo não é um backup compatível de usuario.db".into());
    }
    for table in tables
        .iter()
        .take(installed as usize)
        .flat_map(|tables| tables.iter())
    {
        let exists: bool = connection.query_row(
            "SELECT EXISTS(SELECT 1 FROM sqlite_schema WHERE name=?1 AND type='table')",
            [table],
            |row| row.get(0),
        )?;
        if !exists {
            return Err(format!("Tabela obrigatória ausente no backup: {table}").into());
        }
    }
    verify(connection)
}

pub(crate) fn restore_cli(path: &Path) -> Result<()> {
    let data = directory("ARQUIVO_PRIME_DATA_DIR", dirs::data_dir, "data")?;
    let (user, _lock) = locked_user(&data)?;
    if user.exists() && user.canonicalize()? == path.canonicalize()? {
        return Err("Selecione um backup de usuario.db".into());
    }
    let source = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
    validate_user(&source)?;
    // A retenção pode remover o backup de origem. Copie antes de rotacionar.
    let mut staged = Connection::open_in_memory()?;
    copy_database(&source, &mut staged)?;
    drop(source);
    validate_user(&staged)?;
    if user.exists() {
        use io::Read;
        let backups = data.join("backups");
        let mut header = Vec::with_capacity(16);
        fs::File::open(&user)?.take(16).read_to_end(&mut header)?;
        if header != b"SQLite format 3\0" {
            return replace_damaged(&data, &backups, &staged);
        }
        let current = Connection::open_with_flags(&user, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
        let verification = verify(&current);
        drop(current);
        if let Err(error) = verification {
            let damaged = error
                .downcast_ref::<rusqlite::Error>()
                .is_some_and(|error| {
                    matches!(
                        error.sqlite_error_code(),
                        Some(
                            rusqlite::ErrorCode::DatabaseCorrupt
                                | rusqlite::ErrorCode::NotADatabase
                        )
                    )
                });
            if !damaged
                && !error
                    .downcast_ref::<io::Error>()
                    .is_some_and(|error| error.kind() == io::ErrorKind::InvalidData)
            {
                return Err(error);
            }
            return replace_damaged(&data, &backups, &staged);
        }
        make_snapshot(&user, &backups, "pre-restauracao")?;
    }
    let mut target = connect(&user)?;
    copy_database(&staged, &mut target)?;
    validate_user(&target)
}

fn replace_damaged(data: &Path, backups: &Path, staged: &Connection) -> Result<()> {
    let file = temporary(data, "restauracao")?;
    {
        let mut target = Connection::open(file.path())?;
        copy_database(staged, &mut target)?;
        validate_user(&target)?;
    }
    file.as_file().sync_all()?;
    fs::create_dir_all(backups)?;
    let quarantine = tempfile::Builder::new()
        .prefix("corrompido-")
        .tempdir_in(backups)?
        .keep();
    let names = ["usuario.db", "usuario.db-wal", "usuario.db-shm"];
    for name in names {
        let path = data.join(name);
        if path.try_exists()? {
            let saved = quarantine.join(name);
            fs::copy(path, &saved)?;
            fs::OpenOptions::new().write(true).open(saved)?.sync_all()?;
        }
    }
    for name in &names[1..] {
        let path = data.join(name);
        if path.try_exists()? {
            fs::remove_file(path)?;
        }
    }
    file.persist(data.join(names[0]))?;
    eprintln!("Base danificada preservada em {}", quarantine.display());
    Ok(())
}
