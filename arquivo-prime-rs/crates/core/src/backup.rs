use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::Duration;

use chrono::Utc;
use rusqlite::{backup::Backup, Connection, OpenFlags};

use crate::db::configure_sqlite;
use crate::domain::ApiError;

pub const MAX_BACKUPS: usize = 10;
static BACKUP_SEQ: AtomicU64 = AtomicU64::new(0);

fn next_timestamp_slug() -> String {
    let ts = Utc::now().format("%Y%m%dT%H%M%S%.3fZ");
    let seq = BACKUP_SEQ.fetch_add(1, Ordering::Relaxed) % 10_000;
    format!("{ts}-{seq:04}")
}

/// Cria um backup atômico e consistente (compatível com WAL) de `usuario.db` em
/// `<backups_dir>/usuario-<ts>.db` e rotaciona mantendo no máximo os 10 últimos backups.
pub fn criar_backup_usuario(src_conn: &Connection, backups_dir: &Path) -> Result<PathBuf, ApiError> {
    fs::create_dir_all(backups_dir)?;

    let slug = next_timestamp_slug();
    let final_name = format!("usuario-{slug}.db");
    let tmp_name = format!(".tmp-{final_name}");
    let tmp_path = backups_dir.join(&tmp_name);
    let final_path = backups_dir.join(&final_name);

    {
        let mut dst_conn = Connection::open(&tmp_path)?;
        let backup = Backup::new(src_conn, &mut dst_conn)?;
        backup.run_to_completion(100, Duration::from_millis(5), None)?;
    }

    if let Err(err) = fs::rename(&tmp_path, &final_path) {
        let _ = fs::remove_file(&tmp_path);
        return Err(err.into());
    }

    rotacionar_backups_usuario(backups_dir, MAX_BACKUPS)?;
    Ok(final_path)
}

/// Lista os backups `usuario-*.db` ordenados do mais antigo para o mais recente.
pub fn listar_backups_usuario(backups_dir: &Path) -> Result<Vec<PathBuf>, ApiError> {
    if !backups_dir.exists() {
        return Ok(Vec::new());
    }
    let mut entries = Vec::new();
    for entry in fs::read_dir(backups_dir)? {
        let entry = entry?;
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let Some(name) = path.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        if name.starts_with("usuario-") && name.ends_with(".db") {
            entries.push(path);
        }
    }
    entries.sort();
    Ok(entries)
}

fn rotacionar_backups_usuario(backups_dir: &Path, keep: usize) -> Result<(), ApiError> {
    let backups = listar_backups_usuario(backups_dir)?;
    if backups.len() <= keep {
        return Ok(());
    }
    let excess = backups.len() - keep;
    for old_path in backups.into_iter().take(excess) {
        let _ = fs::remove_file(old_path);
    }
    Ok(())
}

/// Salva o JSON bruto do navegador de forma atômica em
/// `<backups_dir>/pre-migracao-localstorage-<ts>.json`.
pub fn salvar_backup_pre_migracao(backups_dir: &Path, raw_json: &str) -> Result<PathBuf, ApiError> {
    fs::create_dir_all(backups_dir)?;

    let slug = next_timestamp_slug();
    let final_name = format!("pre-migracao-localstorage-{slug}.json");
    let tmp_name = format!(".tmp-{final_name}");
    let tmp_path = backups_dir.join(&tmp_name);
    let final_path = backups_dir.join(&final_name);

    {
        let mut file = fs::File::create(&tmp_path)?;
        file.write_all(raw_json.as_bytes())?;
        file.sync_all()?;
    }

    if let Err(err) = fs::rename(&tmp_path, &final_path) {
        let _ = fs::remove_file(&tmp_path);
        return Err(err.into());
    }

    Ok(final_path)
}

/// Verifica e restaura um backup SQLite diretamente para uma conexão ativa de `usuario.db`.
pub fn restaurar_backup_usuario_conn(
    backup_path: &Path,
    target_conn: &mut Connection,
) -> Result<(), ApiError> {
    let src_conn = abrir_e_verificar_backup(backup_path)?;
    {
        let backup = Backup::new(&src_conn, target_conn)?;
        backup.run_to_completion(100, Duration::from_millis(5), None)?;
    }
    configure_sqlite(target_conn)?;
    Ok(())
}

/// Verifica e restaura um backup SQLite para um caminho de banco em disco (sem conexão aberta).
pub fn restaurar_backup_usuario_arquivo(
    backup_path: &Path,
    usuario_db_path: &Path,
) -> Result<(), ApiError> {
    let src_conn = abrir_e_verificar_backup(backup_path)?;
    if let Some(parent) = usuario_db_path.parent() {
        fs::create_dir_all(parent)?;
    }

    let tmp_path = usuario_db_path.with_extension("db.restore.tmp");
    {
        let mut dst_conn = Connection::open(&tmp_path)?;
        let backup = Backup::new(&src_conn, &mut dst_conn)?;
        backup.run_to_completion(100, Duration::from_millis(5), None)?;
    }

    let wal_path = PathBuf::from(format!("{}-wal", usuario_db_path.display()));
    let shm_path = PathBuf::from(format!("{}-shm", usuario_db_path.display()));
    let _ = fs::remove_file(&wal_path);
    let _ = fs::remove_file(&shm_path);

    if let Err(err) = fs::rename(&tmp_path, usuario_db_path) {
        let _ = fs::remove_file(&tmp_path);
        return Err(err.into());
    }
    Ok(())
}

fn abrir_e_verificar_backup(backup_path: &Path) -> Result<Connection, ApiError> {
    if !backup_path.is_file() {
        return Err(ApiError::interno(format!(
            "Arquivo de backup não encontrado: {}",
            backup_path.display()
        )));
    }
    let conn = Connection::open_with_flags(backup_path, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
    let check: String = conn.query_row("PRAGMA quick_check", [], |row| row.get(0))?;
    if check != "ok" {
        return Err(ApiError::interno(format!(
            "Backup corrompido ({check}): {}",
            backup_path.display()
        )));
    }
    Ok(conn)
}
