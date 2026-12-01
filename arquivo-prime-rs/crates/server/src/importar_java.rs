use std::{fs::File, io::Read, path::Path};

use rusqlite::{
    OptionalExtension, TransactionBehavior, params, params_from_iter, types::Value as Sql,
};
use serde_json::{Value, json};

use crate::{
    cadastros::Cadastro,
    catalogo::digest,
    database::{Database, connect, save_raw},
};

pub(crate) fn import(path: &Path) -> Result<Value, Box<dyn std::error::Error + Send + Sync>> {
    const LIMIT: u64 = 32 * 1024 * 1024;
    let mut raw = Vec::new();
    File::open(path)?.take(LIMIT + 1).read_to_end(&mut raw)?;
    if raw.len() as u64 > LIMIT {
        return Err("Exportação maior que 32 MiB.".into());
    }
    let dump: Value = serde_json::from_slice(&raw)?;
    if dump["formato"] != "arquivo-prime-cadastros-java" || dump["versao"] != 1 {
        return Err("Formato de exportação Java inválido.".into());
    }

    let database = Database::open()?;
    let mut conn = connect(&database.user)?;
    let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let hash = digest(&raw);
    if let Some(report) = tx
        .query_row(
            "SELECT report FROM user_migrations WHERE fingerprint=?1 AND source='java'",
            [&hash],
            |r| r.get::<_, String>(0),
        )
        .optional()?
    {
        let mut report: Value = serde_json::from_str(&report)?;
        report["already_migrated"] = json!(true);
        return Ok(report);
    }
    let backup = save_raw(&database.backups, "pre-importacao-java-dados", &raw)?;
    database.snapshot("pre-importacao-java")?;
    let mut counts = serde_json::Map::new();
    for resource in Cadastro::ALL {
        let key = resource.path().trim_start_matches("/api/");
        let rows = dump[key]
            .as_array()
            .ok_or_else(|| format!("Tabela ausente: {key}"))?;
        let columns = resource.columns();
        let table = resource.table();
        let mut ids = std::collections::HashSet::new();
        let mut inserted = 0;
        for row in rows {
            let id = row["id"]
                .as_i64()
                .filter(|id| *id > 0)
                .ok_or_else(|| format!("ID inválido em {key}"))?;
            if !ids.insert(id) {
                return Err(format!("ID duplicado em {key}: {id}").into());
            }
            let values = resource
                .values(row, resource.path())
                .map_err(|error| format!("{error:?}"))?;
            let current = tx
                .query_row(
                    &format!("SELECT {columns} FROM {table} WHERE id=?"),
                    [id],
                    |row| {
                        (0..values.len())
                            .map(|i| row.get::<_, Sql>(i))
                            .collect::<rusqlite::Result<Vec<_>>>()
                    },
                )
                .optional()?;
            match current {
                Some(current) if current == values => continue,
                Some(_) => {
                    return Err(format!(
                        "Conflito de ID em {key}: {id}. Nenhum cadastro importado."
                    )
                    .into());
                }
                None => {}
            }
            let marks = vec!["?"; values.len() + 1].join(",");
            tx.execute(
                &format!("INSERT INTO {table} (id,{columns}) VALUES ({marks})"),
                params_from_iter(std::iter::once(Sql::Integer(id)).chain(values)),
            )?;
            inserted += 1;
        }
        counts.insert(
            key.to_owned(),
            json!({"lidos": rows.len(), "inseridos": inserted}),
        );
    }
    let report = json!({"already_migrated": false, "cadastros": counts});
    tx.execute("INSERT INTO user_migrations(fingerprint,source,report,backup_file) VALUES (?1,'java',?2,?3)",
               params![hash, report.to_string(), backup.file_name().unwrap_or_default().to_string_lossy()])?;
    tx.commit()?;
    Ok(report)
}
