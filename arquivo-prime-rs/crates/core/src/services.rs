use std::collections::{BTreeMap, BTreeSet};
use std::path::{Path, PathBuf};
use std::sync::Arc;

use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use serde_json::Value;
use sha2::{Digest, Sha256};

use crate::backup;
use crate::catalog_domain::{
    CatalogHoverCard, CatalogItemDetail, CatalogItemList, CatalogSearchResult, CatalogStatus,
    SyncResult,
};
use crate::catalog_importer;
use crate::catalog_query;
use crate::db::DatabaseManager;
use crate::domain::{
    is_forbidden_key, ApiError, ImportarInventarioResultado, Inventario, InventarioExport,
    MigracaoCounts, MigracaoResultado, PecaPrimeEntrada, PecaPrimeSaida, Raridade,
    RecompensaEntrada, RecompensaSaida, RelicStock, ReliquiaEntrada, ReliquiaSaida, UserConfig,
    WarframePrimeEntrada, WarframePrimeSaida, EXPORT_FORMAT, EXPORT_VERSION, MAX_QTY,
    REFINEMENT_KEYS,
};

const USER_CONFIG_KEY: &str = "preferences";

/// Fachada principal de serviços do núcleo (`arquivo-prime-core`), agnóstica a transporte.
#[derive(Clone)]
pub struct CoreService {
    db: Arc<DatabaseManager>,
}

impl CoreService {
    pub fn new(db: Arc<DatabaseManager>) -> Self {
        Self { db }
    }

    pub fn db(&self) -> &DatabaseManager {
        &self.db
    }

    // -------------------------------------------------------------------------
    // Warframes Prime
    // -------------------------------------------------------------------------

    pub fn listar_warframes(&self) -> Result<Vec<WarframePrimeSaida>, ApiError> {
        let conn = self.db.lock_usuario()?;
        let mut stmt =
            conn.prepare("SELECT id, nome FROM warframes_prime ORDER BY id ASC")?;
        let rows = stmt.query_map([], |row| {
            Ok(WarframePrimeSaida {
                id: row.get(0)?,
                nome: row.get(1)?,
            })
        })?;
        collect_rows(rows)
    }

    pub fn buscar_warframe(&self, id: i64) -> Result<WarframePrimeSaida, ApiError> {
        let conn = self.db.lock_usuario()?;
        buscar_warframe_conn(&conn, id)
    }

    pub fn criar_warframe(
        &self,
        entrada: &WarframePrimeEntrada,
    ) -> Result<WarframePrimeSaida, ApiError> {
        let nome = entrada.validate()?;
        let conn = self.db.lock_usuario()?;
        conn.execute(
            "INSERT INTO warframes_prime (nome) VALUES (?1)",
            params![nome],
        )?;
        let id = conn.last_insert_rowid();
        buscar_warframe_conn(&conn, id)
    }

    pub fn atualizar_warframe(
        &self,
        id: i64,
        entrada: &WarframePrimeEntrada,
    ) -> Result<WarframePrimeSaida, ApiError> {
        let nome = entrada.validate()?;
        let conn = self.db.lock_usuario()?;
        let _ = buscar_warframe_conn(&conn, id)?;
        conn.execute(
            "UPDATE warframes_prime SET nome = ?1 WHERE id = ?2",
            params![nome, id],
        )?;
        buscar_warframe_conn(&conn, id)
    }

    pub fn excluir_warframe(&self, id: i64) -> Result<(), ApiError> {
        let conn = self.db.lock_usuario()?;
        let _ = buscar_warframe_conn(&conn, id)?;
        conn.execute("DELETE FROM warframes_prime WHERE id = ?1", params![id])?;
        Ok(())
    }

    // -------------------------------------------------------------------------
    // Peças Prime
    // -------------------------------------------------------------------------

    pub fn listar_pecas(
        &self,
        warframe_id: Option<i64>,
    ) -> Result<Vec<PecaPrimeSaida>, ApiError> {
        let conn = self.db.lock_usuario()?;
        let base_sql = "SELECT p.id, p.nome, p.warframe_id, w.nome
                        FROM pecas_prime p
                        JOIN warframes_prime w ON w.id = p.warframe_id";
        match warframe_id {
            None => {
                let mut stmt = conn.prepare(&format!("{base_sql} ORDER BY p.id ASC"))?;
                let rows = stmt.query_map([], map_peca_row)?;
                collect_rows(rows)
            }
            Some(wf_id) => {
                let mut stmt = conn.prepare(&format!(
                    "{base_sql} WHERE p.warframe_id = ?1 ORDER BY p.id ASC"
                ))?;
                let rows = stmt.query_map(params![wf_id], map_peca_row)?;
                collect_rows(rows)
            }
        }
    }

    pub fn buscar_peca(&self, id: i64) -> Result<PecaPrimeSaida, ApiError> {
        let conn = self.db.lock_usuario()?;
        buscar_peca_conn(&conn, id)
    }

    pub fn criar_peca(&self, entrada: &PecaPrimeEntrada) -> Result<PecaPrimeSaida, ApiError> {
        let (nome, warframe_id) = entrada.validate()?;
        let conn = self.db.lock_usuario()?;
        let _ = buscar_warframe_conn(&conn, warframe_id)?;
        conn.execute(
            "INSERT INTO pecas_prime (nome, warframe_id) VALUES (?1, ?2)",
            params![nome, warframe_id],
        )?;
        let id = conn.last_insert_rowid();
        buscar_peca_conn(&conn, id)
    }

    pub fn atualizar_peca(
        &self,
        id: i64,
        entrada: &PecaPrimeEntrada,
    ) -> Result<PecaPrimeSaida, ApiError> {
        let (nome, warframe_id) = entrada.validate()?;
        let conn = self.db.lock_usuario()?;
        let _ = buscar_peca_conn(&conn, id)?;
        let _ = buscar_warframe_conn(&conn, warframe_id)?;
        conn.execute(
            "UPDATE pecas_prime SET nome = ?1, warframe_id = ?2 WHERE id = ?3",
            params![nome, warframe_id, id],
        )?;
        buscar_peca_conn(&conn, id)
    }

    pub fn excluir_peca(&self, id: i64) -> Result<(), ApiError> {
        let conn = self.db.lock_usuario()?;
        let _ = buscar_peca_conn(&conn, id)?;
        conn.execute("DELETE FROM pecas_prime WHERE id = ?1", params![id])?;
        Ok(())
    }

    // -------------------------------------------------------------------------
    // Relíquias
    // -------------------------------------------------------------------------

    pub fn listar_reliquias(&self) -> Result<Vec<ReliquiaSaida>, ApiError> {
        let conn = self.db.lock_usuario()?;
        let mut stmt = conn.prepare("SELECT id, codigo FROM reliquias ORDER BY id ASC")?;
        let rows = stmt.query_map([], |row| {
            Ok(ReliquiaSaida {
                id: row.get(0)?,
                codigo: row.get(1)?,
            })
        })?;
        collect_rows(rows)
    }

    pub fn buscar_reliquia(&self, id: i64) -> Result<ReliquiaSaida, ApiError> {
        let conn = self.db.lock_usuario()?;
        buscar_reliquia_conn(&conn, id)
    }

    pub fn criar_reliquia(&self, entrada: &ReliquiaEntrada) -> Result<ReliquiaSaida, ApiError> {
        let codigo = entrada.validate()?;
        let conn = self.db.lock_usuario()?;
        conn.execute(
            "INSERT INTO reliquias (codigo) VALUES (?1)",
            params![codigo],
        )?;
        let id = conn.last_insert_rowid();
        buscar_reliquia_conn(&conn, id)
    }

    pub fn atualizar_reliquia(
        &self,
        id: i64,
        entrada: &ReliquiaEntrada,
    ) -> Result<ReliquiaSaida, ApiError> {
        let codigo = entrada.validate()?;
        let conn = self.db.lock_usuario()?;
        let _ = buscar_reliquia_conn(&conn, id)?;
        conn.execute(
            "UPDATE reliquias SET codigo = ?1 WHERE id = ?2",
            params![codigo, id],
        )?;
        buscar_reliquia_conn(&conn, id)
    }

    pub fn excluir_reliquia(&self, id: i64) -> Result<(), ApiError> {
        let conn = self.db.lock_usuario()?;
        let _ = buscar_reliquia_conn(&conn, id)?;
        conn.execute("DELETE FROM reliquias WHERE id = ?1", params![id])?;
        Ok(())
    }

    // -------------------------------------------------------------------------
    // Recompensas
    // -------------------------------------------------------------------------

    pub fn listar_recompensas(
        &self,
        peca_id: Option<i64>,
    ) -> Result<Vec<RecompensaSaida>, ApiError> {
        let conn = self.db.lock_usuario()?;
        let base_sql = "SELECT r.id, r.peca_id, p.nome, r.reliquia_id, rel.codigo, r.raridade, r.chance_percentual
                        FROM recompensas r
                        JOIN pecas_prime p ON p.id = r.peca_id
                        JOIN reliquias rel ON rel.id = r.reliquia_id";
        match peca_id {
            None => {
                let mut stmt = conn.prepare(&format!(
                    "{base_sql} ORDER BY r.chance_percentual DESC, r.id ASC"
                ))?;
                let rows = stmt.query_map([], map_recompensa_row)?;
                collect_rows(rows)
            }
            Some(pid) => {
                let mut stmt = conn.prepare(&format!(
                    "{base_sql} WHERE r.peca_id = ?1 ORDER BY r.chance_percentual DESC, r.id ASC"
                ))?;
                let rows = stmt.query_map(params![pid], map_recompensa_row)?;
                collect_rows(rows)
            }
        }
    }

    pub fn buscar_recompensa(&self, id: i64) -> Result<RecompensaSaida, ApiError> {
        let conn = self.db.lock_usuario()?;
        buscar_recompensa_conn(&conn, id)
    }

    pub fn criar_recompensa(
        &self,
        entrada: &RecompensaEntrada,
    ) -> Result<RecompensaSaida, ApiError> {
        let (peca_id, reliquia_id, raridade, chance) = entrada.validate()?;
        let conn = self.db.lock_usuario()?;
        let _ = buscar_peca_conn(&conn, peca_id)?;
        let _ = buscar_reliquia_conn(&conn, reliquia_id)?;
        conn.execute(
            "INSERT INTO recompensas (peca_id, reliquia_id, raridade, chance_percentual)
             VALUES (?1, ?2, ?3, ?4)",
            params![peca_id, reliquia_id, raridade.as_str(), chance],
        )?;
        let id = conn.last_insert_rowid();
        buscar_recompensa_conn(&conn, id)
    }

    pub fn atualizar_recompensa(
        &self,
        id: i64,
        entrada: &RecompensaEntrada,
    ) -> Result<RecompensaSaida, ApiError> {
        let (peca_id, reliquia_id, raridade, chance) = entrada.validate()?;
        let conn = self.db.lock_usuario()?;
        let _ = buscar_recompensa_conn(&conn, id)?;
        let _ = buscar_peca_conn(&conn, peca_id)?;
        let _ = buscar_reliquia_conn(&conn, reliquia_id)?;
        conn.execute(
            "UPDATE recompensas
             SET peca_id = ?1, reliquia_id = ?2, raridade = ?3, chance_percentual = ?4
             WHERE id = ?5",
            params![peca_id, reliquia_id, raridade.as_str(), chance, id],
        )?;
        buscar_recompensa_conn(&conn, id)
    }

    pub fn excluir_recompensa(&self, id: i64) -> Result<(), ApiError> {
        let conn = self.db.lock_usuario()?;
        let _ = buscar_recompensa_conn(&conn, id)?;
        conn.execute("DELETE FROM recompensas WHERE id = ?1", params![id])?;
        Ok(())
    }

    // -------------------------------------------------------------------------
    // Inventário, Exportação, Importação e Migração do Navegador
    // -------------------------------------------------------------------------

    pub fn obter_inventario(&self) -> Result<Inventario, ApiError> {
        let conn = self.db.lock_usuario()?;
        ler_inventario_conn(&conn)
    }

    pub fn salvar_inventario(&self, inventario: &Inventario) -> Result<Inventario, ApiError> {
        let normalized = inventario.normalize();
        let mut conn = self.db.lock_usuario()?;
        gravar_inventario_conn(&mut conn, &normalized)?;
        ler_inventario_conn(&conn)
    }

    pub fn exportar_inventario(&self) -> Result<InventarioExport, ApiError> {
        let inventario = self.obter_inventario()?;
        Ok(InventarioExport {
            formato: EXPORT_FORMAT.to_string(),
            versao: EXPORT_VERSION,
            exportado_em: Utc::now().to_rfc3339(),
            pecas: inventario.pecas,
            itens_concluidos: inventario.itens_concluidos,
            reliquias: inventario.reliquias,
        })
    }

    pub fn importar_inventario(
        &self,
        raw_json: &str,
    ) -> Result<ImportarInventarioResultado, ApiError> {
        let normalized = validar_import_json(raw_json)?;
        let mut conn = self.db.lock_usuario()?;
        let backup_path = backup::criar_backup_usuario(&conn, &self.db.paths.backups_dir())?;
        gravar_inventario_conn(&mut conn, &normalized)?;
        let saved = ler_inventario_conn(&conn)?;
        Ok(ImportarInventarioResultado {
            inventario: saved,
            backup_path: Some(backup_path.to_string_lossy().into_owned()),
        })
    }

    pub fn migrar_navegador(&self, raw_payload: &str) -> Result<MigracaoResultado, ApiError> {
        if raw_payload.trim().is_empty() {
            return Err(ApiError::campo(
                "payload",
                "O payload de migração está vazio.",
            ));
        }

        let parsed: Value = serde_json::from_str(raw_payload)
            .map_err(|_| ApiError::campo("payload", "JSON inválido na migração do navegador."))?;

        let canonical_json = serde_json::to_string(&parsed)?;
        let fingerprint = sha256_hex(canonical_json.as_bytes());

        let mut conn = self.db.lock_usuario()?;
        if let Some((backup_path, counts_json)) = conn
            .query_row(
                "SELECT backup_path, counts_json FROM migration_history WHERE fingerprint_sha256 = ?1",
                params![fingerprint],
                |row| Ok((row.get::<_, Option<String>>(0)?, row.get::<_, String>(1)?)),
            )
            .optional()?
        {
            let counts: MigracaoCounts = serde_json::from_str(&counts_json)?;
            return Ok(MigracaoResultado {
                migrated: false,
                already_migrated: true,
                fingerprint,
                counts,
                backup_path,
            });
        }

        let input_inv = extrair_inventario_migracao(&parsed)?;

        // Backup prévio obrigatório: snapshot do banco atual + cópia intacta do JSON do navegador
        let _db_backup = backup::criar_backup_usuario(&conn, &self.db.paths.backups_dir())?;
        let raw_backup_path =
            backup::salvar_backup_pre_migracao(&self.db.paths.backups_dir(), raw_payload)?;
        let backup_path_str = raw_backup_path.to_string_lossy().into_owned();

        let now = Utc::now().to_rfc3339();
        let tx = conn.transaction()?;

        let mut expected_pecas_sum: u64 = 0;
        for (part_id, &qty) in &input_inv.pecas {
            let existing: Option<u32> = tx
                .query_row(
                    "SELECT quantidade FROM user_inventory WHERE kind = 'peca' AND item_key = ?1",
                    params![part_id],
                    |row| row.get(0),
                )
                .optional()?;
            let next_qty = existing.unwrap_or(0).max(qty).min(MAX_QTY);
            expected_pecas_sum += u64::from(next_qty);
            tx.execute(
                "INSERT INTO user_inventory (kind, item_key, quantidade, updated_at)
                 VALUES ('peca', ?1, ?2, ?3)
                 ON CONFLICT(kind, item_key) DO UPDATE SET
                    quantidade = MAX(user_inventory.quantidade, excluded.quantidade),
                    updated_at = excluded.updated_at",
                params![part_id, next_qty, now],
            )?;
        }

        for item_id in &input_inv.itens_concluidos {
            tx.execute(
                "INSERT OR IGNORE INTO user_inventory (kind, item_key, quantidade, updated_at)
                 VALUES ('item_concluido', ?1, 1, ?2)",
                params![item_id, now],
            )?;
        }

        let mut expected_reliquias_sum: u64 = 0;
        for (relic_id, &stock) in &input_inv.reliquias {
            let existing: Option<RelicStock> = tx
                .query_row(
                    "SELECT intacta, excepcional, impecavel, radiante
                     FROM user_inventory WHERE kind = 'reliquia' AND item_key = ?1",
                    params![relic_id],
                    |row| {
                        Ok(RelicStock {
                            intacta: row.get(0)?,
                            excepcional: row.get(1)?,
                            impecavel: row.get(2)?,
                            radiante: row.get(3)?,
                        })
                    },
                )
                .optional()?;
            let next_stock = existing.unwrap_or_default().merge_max(stock);
            expected_reliquias_sum += next_stock.total();
            tx.execute(
                "INSERT INTO user_inventory
                    (kind, item_key, intacta, excepcional, impecavel, radiante, quantidade, updated_at)
                 VALUES ('reliquia', ?1, ?2, ?3, ?4, ?5, 0, ?6)
                 ON CONFLICT(kind, item_key) DO UPDATE SET
                    intacta = MAX(user_inventory.intacta, excluded.intacta),
                    excepcional = MAX(user_inventory.excepcional, excluded.excepcional),
                    impecavel = MAX(user_inventory.impecavel, excluded.impecavel),
                    radiante = MAX(user_inventory.radiante, excluded.radiante),
                    updated_at = excluded.updated_at",
                params![
                    relic_id,
                    next_stock.intacta,
                    next_stock.excepcional,
                    next_stock.impecavel,
                    next_stock.radiante,
                    now
                ],
            )?;
        }

        // Verificação transacional entrada vs gravado
        let mut total_pecas_gravadas: usize = 0;
        let mut soma_quantidades_pecas_gravadas: u64 = 0;
        for part_id in input_inv.pecas.keys() {
            if let Some(qty) = tx
                .query_row(
                    "SELECT quantidade FROM user_inventory WHERE kind = 'peca' AND item_key = ?1",
                    params![part_id],
                    |row| row.get::<_, u32>(0),
                )
                .optional()?
            {
                total_pecas_gravadas += 1;
                soma_quantidades_pecas_gravadas += u64::from(qty);
            }
        }

        let mut total_itens_concluidos_gravados: usize = 0;
        for item_id in &input_inv.itens_concluidos {
            let exists: Option<i64> = tx
                .query_row(
                    "SELECT 1 FROM user_inventory WHERE kind = 'item_concluido' AND item_key = ?1",
                    params![item_id],
                    |row| row.get(0),
                )
                .optional()?;
            if exists.is_some() {
                total_itens_concluidos_gravados += 1;
            }
        }

        let mut total_reliquias_gravadas: usize = 0;
        let mut soma_quantidades_reliquias_gravadas: u64 = 0;
        for relic_id in input_inv.reliquias.keys() {
            if let Some(stock) = tx
                .query_row(
                    "SELECT intacta, excepcional, impecavel, radiante
                     FROM user_inventory WHERE kind = 'reliquia' AND item_key = ?1",
                    params![relic_id],
                    |row| {
                        Ok(RelicStock {
                            intacta: row.get(0)?,
                            excepcional: row.get(1)?,
                            impecavel: row.get(2)?,
                            radiante: row.get(3)?,
                        })
                    },
                )
                .optional()?
            {
                total_reliquias_gravadas += 1;
                soma_quantidades_reliquias_gravadas += stock.total();
            }
        }

        let soma_pecas_entrada: u64 = input_inv.pecas.values().map(|&q| u64::from(q)).sum();
        let soma_reliquias_entrada: u64 = input_inv.reliquias.values().map(RelicStock::total).sum();

        if total_pecas_gravadas != input_inv.pecas.len()
            || soma_quantidades_pecas_gravadas != expected_pecas_sum
            || soma_quantidades_pecas_gravadas < soma_pecas_entrada
            || total_itens_concluidos_gravados != input_inv.itens_concluidos.len()
            || total_reliquias_gravadas != input_inv.reliquias.len()
            || soma_quantidades_reliquias_gravadas != expected_reliquias_sum
            || soma_quantidades_reliquias_gravadas < soma_reliquias_entrada
        {
            return Err(ApiError::interno(
                "Divergência nas contagens pós-migração; transação revertida.",
            ));
        }

        let counts = MigracaoCounts {
            total_pecas_entrada: input_inv.pecas.len(),
            soma_quantidades_pecas: soma_pecas_entrada,
            total_itens_concluidos_entrada: input_inv.itens_concluidos.len(),
            total_reliquias_entrada: input_inv.reliquias.len(),
            soma_quantidades_reliquias: soma_reliquias_entrada,
            total_pecas_gravadas,
            soma_quantidades_pecas_gravadas,
            total_itens_concluidos_gravados,
            total_reliquias_gravadas,
            soma_quantidades_reliquias_gravadas,
        };

        let counts_json = serde_json::to_string(&counts)?;
        tx.execute(
            "INSERT INTO migration_history
                (fingerprint_sha256, source, backup_path, counts_json, migrated_at)
             VALUES (?1, 'localStorage', ?2, ?3, ?4)",
            params![fingerprint, backup_path_str, counts_json, now],
        )?;

        tx.commit()?;

        Ok(MigracaoResultado {
            migrated: true,
            already_migrated: false,
            fingerprint,
            counts,
            backup_path: Some(backup_path_str),
        })
    }

    // -------------------------------------------------------------------------
    // Configurações do usuário
    // -------------------------------------------------------------------------

    pub fn obter_config(&self) -> Result<UserConfig, ApiError> {
        let conn = self.db.lock_usuario()?;
        let stored: Option<String> = conn
            .query_row(
                "SELECT value_json FROM user_config WHERE config_key = ?1",
                params![USER_CONFIG_KEY],
                |row| row.get(0),
            )
            .optional()?;
        match stored {
            None => Ok(UserConfig::default()),
            Some(raw) => Ok(serde_json::from_str(&raw)?),
        }
    }

    pub fn salvar_config(&self, config: &UserConfig) -> Result<UserConfig, ApiError> {
        let tema = config.tema.trim();
        let idioma = config.idioma.trim();
        let mut campos = BTreeMap::new();
        if tema.is_empty() {
            campos.insert("tema".to_string(), "Informe o tema.".to_string());
        }
        if idioma.is_empty() {
            campos.insert("idioma".to_string(), "Informe o idioma.".to_string());
        }
        if !campos.is_empty() {
            return Err(ApiError::validacao(campos));
        }

        let normalized = UserConfig {
            tema: tema.to_string(),
            idioma: idioma.to_string(),
            preferencias: config.preferencias.clone(),
        };
        let value_json = serde_json::to_string(&normalized)?;
        let conn = self.db.lock_usuario()?;
        conn.execute(
            "INSERT INTO user_config (config_key, value_json, updated_at)
             VALUES (?1, ?2, ?3)
             ON CONFLICT(config_key) DO UPDATE SET
                value_json = excluded.value_json,
                updated_at = excluded.updated_at",
            params![USER_CONFIG_KEY, value_json, Utc::now().to_rfc3339()],
        )?;
        Ok(normalized)
    }

    // -------------------------------------------------------------------------
    // Backups e Restauração
    // -------------------------------------------------------------------------

    pub fn criar_backup_usuario(&self) -> Result<PathBuf, ApiError> {
        let conn = self.db.lock_usuario()?;
        backup::criar_backup_usuario(&conn, &self.db.paths.backups_dir())
    }

    pub fn listar_backups_usuario(&self) -> Result<Vec<PathBuf>, ApiError> {
        backup::listar_backups_usuario(&self.db.paths.backups_dir())
    }

    pub fn restaurar_backup_usuario(&self, backup_path: &Path) -> Result<(), ApiError> {
        let mut conn = self.db.lock_usuario()?;
        backup::restaurar_backup_usuario_conn(backup_path, &mut conn)
    }

    // -------------------------------------------------------------------------
    // Enciclopédia / Catálogo Canônico (catalogo.db)
    // -------------------------------------------------------------------------

    pub fn enciclopedia_status(&self) -> Result<CatalogStatus, ApiError> {
        let conn = self.db.lock_catalogo()?;
        catalog_query::enciclopedia_status(&conn)
    }

    pub fn enciclopedia_buscar(
        &self,
        query: &str,
        lang: Option<&str>,
        kind: Option<&str>,
        limit: Option<usize>,
    ) -> Result<CatalogSearchResult, ApiError> {
        let cat = self.db.lock_catalogo()?;
        let usr = self.db.lock_usuario()?;
        catalog_query::enciclopedia_buscar(&cat, &usr, query, lang, kind, limit)
    }

    pub fn enciclopedia_listar(
        &self,
        kind: Option<&str>,
        lang: Option<&str>,
        page: Option<usize>,
        limit: Option<usize>,
    ) -> Result<CatalogItemList, ApiError> {
        let cat = self.db.lock_catalogo()?;
        let usr = self.db.lock_usuario()?;
        catalog_query::enciclopedia_listar(&cat, &usr, kind, lang, page, limit)
    }

    pub fn enciclopedia_detalhe(
        &self,
        canonical_id: &str,
        lang: Option<&str>,
    ) -> Result<CatalogItemDetail, ApiError> {
        let cat = self.db.lock_catalogo()?;
        let usr = self.db.lock_usuario()?;
        catalog_query::enciclopedia_detalhe(&cat, &usr, canonical_id, lang)
    }

    pub fn enciclopedia_hover(
        &self,
        canonical_id: &str,
        lang: Option<&str>,
    ) -> Result<CatalogHoverCard, ApiError> {
        let cat = self.db.lock_catalogo()?;
        let usr = self.db.lock_usuario()?;
        catalog_query::enciclopedia_hover(&cat, &usr, canonical_id, lang)
    }

    pub fn sincronizar_catalogo_local(
        &self,
        warframe_json_path: Option<&Path>,
        dados_reais_path: Option<&Path>,
    ) -> Result<SyncResult, ApiError> {
        self.sincronizar_catalogo_local_com_fixtures(warframe_json_path, dados_reais_path, &[])
    }

    pub fn sincronizar_catalogo_local_com_fixtures(
        &self,
        warframe_json_path: Option<&Path>,
        dados_reais_path: Option<&Path>,
        fixtures: &[&Path],
    ) -> Result<SyncResult, ApiError> {
        let mut conn = self.db.lock_catalogo()?;
        let stats = catalog_importer::importar_catalogo_local(
            &mut conn,
            warframe_json_path,
            dados_reais_path,
            fixtures,
        )?;
        let status = catalog_query::enciclopedia_status(&conn)?;
        Ok(SyncResult {
            synced: true,
            mode: "local".to_string(),
            status,
            message: Some(format!(
                "Catálogo local sincronizado: {} itens, {} receitas, {} drops.",
                stats.total_items, stats.total_recipes, stats.total_drop_sources
            )),
        })
    }

    pub fn sincronizar_catalogo_online(&self) -> Result<SyncResult, ApiError> {
        self.sincronizar_catalogo_online_com_base(catalog_importer::PUBLIC_EXPORT_BASE_URL)
    }

    pub fn sincronizar_catalogo_online_com_base(
        &self,
        base_url: &str,
    ) -> Result<SyncResult, ApiError> {
        let mut conn = self.db.lock_catalogo()?;
        let (synced, message) =
            catalog_importer::sincronizar_catalogo_online_com_base(&mut conn, base_url)?;
        let status = catalog_query::enciclopedia_status(&conn)?;
        Ok(SyncResult {
            synced,
            mode: "online".to_string(),
            status,
            message: Some(message),
        })
    }

    pub fn importar_public_export_en_pt(
        &self,
        manifests_en: &[(&str, &str)],
        manifests_pt: &[(&str, &str)],
    ) -> Result<usize, ApiError> {
        let mut conn = self.db.lock_catalogo()?;
        catalog_importer::importar_public_export_en_pt(&mut conn, manifests_en, manifests_pt)
    }

    pub fn mapear_warframe_market_v2(&self, raw_json: &str) -> Result<usize, ApiError> {
        let mut conn = self.db.lock_catalogo()?;
        catalog_importer::mapear_warframe_market_v2(&mut conn, raw_json)
    }
}

// -----------------------------------------------------------------------------
// Helpers internos
// -----------------------------------------------------------------------------

fn collect_rows<T>(
    rows: rusqlite::MappedRows<'_, impl FnMut(&rusqlite::Row<'_>) -> rusqlite::Result<T>>,
) -> Result<Vec<T>, ApiError> {
    let mut items = Vec::new();
    for item in rows {
        items.push(item?);
    }
    Ok(items)
}

fn buscar_warframe_conn(conn: &Connection, id: i64) -> Result<WarframePrimeSaida, ApiError> {
    conn.query_row(
        "SELECT id, nome FROM warframes_prime WHERE id = ?1",
        params![id],
        |row| {
            Ok(WarframePrimeSaida {
                id: row.get(0)?,
                nome: row.get(1)?,
            })
        },
    )
    .optional()?
    .ok_or_else(|| ApiError::nao_encontrado("Warframe Prime", id))
}

fn map_peca_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<PecaPrimeSaida> {
    Ok(PecaPrimeSaida {
        id: row.get(0)?,
        nome: row.get(1)?,
        warframe_id: row.get(2)?,
        warframe_nome: row.get(3)?,
    })
}

fn buscar_peca_conn(conn: &Connection, id: i64) -> Result<PecaPrimeSaida, ApiError> {
    conn.query_row(
        "SELECT p.id, p.nome, p.warframe_id, w.nome
         FROM pecas_prime p
         JOIN warframes_prime w ON w.id = p.warframe_id
         WHERE p.id = ?1",
        params![id],
        map_peca_row,
    )
    .optional()?
    .ok_or_else(|| ApiError::nao_encontrado("Peça Prime", id))
}

fn buscar_reliquia_conn(conn: &Connection, id: i64) -> Result<ReliquiaSaida, ApiError> {
    conn.query_row(
        "SELECT id, codigo FROM reliquias WHERE id = ?1",
        params![id],
        |row| {
            Ok(ReliquiaSaida {
                id: row.get(0)?,
                codigo: row.get(1)?,
            })
        },
    )
    .optional()?
    .ok_or_else(|| ApiError::nao_encontrado("Relíquia", id))
}

fn map_recompensa_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<RecompensaSaida> {
    let raridade_raw: String = row.get(5)?;
    let raridade = raridade_raw.parse::<Raridade>().map_err(|err| {
        rusqlite::Error::FromSqlConversionFailure(
            5,
            rusqlite::types::Type::Text,
            Box::new(std::io::Error::new(std::io::ErrorKind::InvalidData, err)),
        )
    })?;
    Ok(RecompensaSaida {
        id: row.get(0)?,
        peca_id: row.get(1)?,
        peca_nome: row.get(2)?,
        reliquia_id: row.get(3)?,
        reliquia_codigo: row.get(4)?,
        raridade,
        chance_percentual: row.get(6)?,
    })
}

fn buscar_recompensa_conn(conn: &Connection, id: i64) -> Result<RecompensaSaida, ApiError> {
    conn.query_row(
        "SELECT r.id, r.peca_id, p.nome, r.reliquia_id, rel.codigo, r.raridade, r.chance_percentual
         FROM recompensas r
         JOIN pecas_prime p ON p.id = r.peca_id
         JOIN reliquias rel ON rel.id = r.reliquia_id
         WHERE r.id = ?1",
        params![id],
        map_recompensa_row,
    )
    .optional()?
    .ok_or_else(|| ApiError::nao_encontrado("Recompensa", id))
}

fn ler_inventario_conn(conn: &Connection) -> Result<Inventario, ApiError> {
    let mut pecas = BTreeMap::new();
    let mut itens_concluidos = Vec::new();
    let mut reliquias = BTreeMap::new();

    let mut stmt = conn.prepare(
        "SELECT kind, item_key, intacta, excepcional, impecavel, radiante, quantidade
         FROM user_inventory
         ORDER BY kind ASC, item_key ASC",
    )?;
    let mut rows = stmt.query([])?;
    while let Some(row) = rows.next()? {
        let kind: String = row.get(0)?;
        let item_key: String = row.get(1)?;
        match kind.as_str() {
            "peca" => {
                let qty: u32 = row.get(6)?;
                if qty > 0 {
                    pecas.insert(item_key, qty.min(MAX_QTY));
                }
            }
            "item_concluido" => {
                itens_concluidos.push(item_key);
            }
            "reliquia" => {
                let stock = RelicStock {
                    intacta: row.get(2)?,
                    excepcional: row.get(3)?,
                    impecavel: row.get(4)?,
                    radiante: row.get(5)?,
                }
                .clamped();
                if stock.total() > 0 {
                    reliquias.insert(item_key, stock);
                }
            }
            _ => {}
        }
    }

    Ok(Inventario {
        pecas,
        itens_concluidos,
        reliquias,
    })
}

fn gravar_inventario_conn(conn: &mut Connection, inv: &Inventario) -> Result<(), ApiError> {
    let now = Utc::now().to_rfc3339();
    let tx = conn.transaction()?;

    tx.execute(
        "DELETE FROM user_inventory WHERE kind IN ('peca', 'item_concluido', 'reliquia')",
        [],
    )?;

    for (part_id, &qty) in &inv.pecas {
        if qty == 0 {
            continue;
        }
        tx.execute(
            "INSERT INTO user_inventory (kind, item_key, quantidade, updated_at)
             VALUES ('peca', ?1, ?2, ?3)",
            params![part_id, qty.min(MAX_QTY), now],
        )?;
    }

    for item_id in &inv.itens_concluidos {
        tx.execute(
            "INSERT INTO user_inventory (kind, item_key, quantidade, updated_at)
             VALUES ('item_concluido', ?1, 1, ?2)",
            params![item_id, now],
        )?;
    }

    for (relic_id, &stock) in &inv.reliquias {
        let stock = stock.clamped();
        if stock.total() == 0 {
            continue;
        }
        tx.execute(
            "INSERT INTO user_inventory
                (kind, item_key, intacta, excepcional, impecavel, radiante, quantidade, updated_at)
             VALUES ('reliquia', ?1, ?2, ?3, ?4, ?5, 0, ?6)",
            params![
                relic_id,
                stock.intacta,
                stock.excepcional,
                stock.impecavel,
                stock.radiante,
                now
            ],
        )?;
    }

    tx.commit()?;
    Ok(())
}

pub fn validar_import_json(raw_json: &str) -> Result<Inventario, ApiError> {
    if raw_json.trim().is_empty() {
        return Err(ApiError::campo(
            "arquivo",
            "O arquivo ou texto JSON está vazio.",
        ));
    }

    let parsed: Value = serde_json::from_str(raw_json).map_err(|_| {
        ApiError::campo(
            "arquivo",
            "JSON inválido: não foi possível interpretar a sintaxe do arquivo.",
        )
    })?;

    let Some(root) = parsed.as_object() else {
        return Err(ApiError::campo(
            "arquivo",
            "A raiz do JSON deve ser um objeto com os campos do inventário.",
        ));
    };

    let mut campos = BTreeMap::new();
    if root.keys().any(|k| is_forbidden_key(k)) {
        campos.insert(
            "arquivo".to_string(),
            "O JSON contém chaves de propriedade não permitidas.".to_string(),
        );
        return Err(ApiError::validacao(campos));
    }

    if root.get("formato").and_then(Value::as_str) != Some(EXPORT_FORMAT) {
        campos.insert(
            "formato".to_string(),
            format!("Formato inválido: esperado \"{EXPORT_FORMAT}\"."),
        );
    }

    if root.get("versao").and_then(Value::as_u64) != Some(u64::from(EXPORT_VERSION)) {
        campos.insert(
            "versao".to_string(),
            format!("Versão incompatível: esperada versão {EXPORT_VERSION}."),
        );
    }

    if let Some(exp) = root.get("exportadoEm") {
        if !exp.is_string() {
            campos.insert(
                "exportadoEm".to_string(),
                "O campo \"exportadoEm\" deve ser uma data em texto.".to_string(),
            );
        }
    }

    let mut pecas = BTreeMap::new();
    if let Some(pecas_val) = root.get("pecas") {
        let Some(pecas_obj) = pecas_val.as_object() else {
            campos.insert(
                "pecas".to_string(),
                "O campo \"pecas\" deve ser um objeto no formato { \"id-da-peca\": quantidade }."
                    .to_string(),
            );
            return Err(ApiError::validacao(campos));
        };
        if pecas_obj.keys().any(|k| is_forbidden_key(k)) {
            campos.insert(
                "pecas".to_string(),
                "O campo \"pecas\" contém chaves não permitidas.".to_string(),
            );
        } else {
            for (key, val) in pecas_obj {
                let trimmed = key.trim();
                if trimmed.is_empty() {
                    campos.insert(
                        "pecas".to_string(),
                        "O campo \"pecas\" contém um identificador vazio.".to_string(),
                    );
                    continue;
                }
                match parse_valid_qty(val) {
                    Some(qty) if qty > 0 => {
                        pecas.insert(trimmed.to_string(), qty);
                    }
                    Some(_) => {}
                    None => {
                        campos.insert(
                            "pecas".to_string(),
                            format!(
                                "Quantidade inválida para a peça \"{key}\": use inteiro entre 0 e {MAX_QTY}."
                            ),
                        );
                    }
                }
            }
        }
    }

    let mut itens_set = BTreeSet::new();
    if let Some(itens_val) = root.get("itensConcluidos") {
        let Some(arr) = itens_val.as_array() else {
            campos.insert(
                "itensConcluidos".to_string(),
                "O campo \"itensConcluidos\" deve ser uma lista de IDs de itens.".to_string(),
            );
            return Err(ApiError::validacao(campos));
        };
        for entry in arr {
            let Some(s) = entry.as_str() else {
                campos.insert(
                    "itensConcluidos".to_string(),
                    "O campo \"itensConcluidos\" contém um identificador inválido.".to_string(),
                );
                continue;
            };
            let trimmed = s.trim();
            if trimmed.is_empty() || is_forbidden_key(trimmed) {
                campos.insert(
                    "itensConcluidos".to_string(),
                    "O campo \"itensConcluidos\" contém um identificador inválido.".to_string(),
                );
                continue;
            }
            itens_set.insert(trimmed.to_string());
        }
    }

    let mut reliquias = BTreeMap::new();
    if let Some(rel_val) = root.get("reliquias") {
        let Some(rel_obj) = rel_val.as_object() else {
            campos.insert(
                "reliquias".to_string(),
                "O campo \"reliquias\" deve ser um objeto indexado pelo ID da relíquia."
                    .to_string(),
            );
            return Err(ApiError::validacao(campos));
        };
        if rel_obj.keys().any(|k| is_forbidden_key(k)) {
            campos.insert(
                "reliquias".to_string(),
                "O campo \"reliquias\" contém chaves não permitidas.".to_string(),
            );
        } else {
            for (relic_id, stock_val) in rel_obj {
                let trimmed = relic_id.trim();
                if trimmed.is_empty() {
                    campos.insert(
                        "reliquias".to_string(),
                        "O campo \"reliquias\" contém um identificador vazio.".to_string(),
                    );
                    continue;
                }
                let Some(stock_obj) = stock_val.as_object() else {
                    campos.insert(
                        "reliquias".to_string(),
                        format!(
                            "Os refinamentos da relíquia \"{relic_id}\" devem estar em um objeto."
                        ),
                    );
                    continue;
                };
                if stock_obj.keys().any(|k| is_forbidden_key(k)) {
                    campos.insert(
                        "reliquias".to_string(),
                        format!("A relíquia \"{relic_id}\" contém chaves não permitidas."),
                    );
                    continue;
                }
                let mut stock = RelicStock::default();
                let mut row_ok = true;
                for (ref_key, qty_val) in stock_obj {
                    if !REFINEMENT_KEYS.contains(&ref_key.as_str()) {
                        campos.insert(
                            "reliquias".to_string(),
                            format!(
                                "Refinamento desconhecido \"{ref_key}\" na relíquia \"{relic_id}\"."
                            ),
                        );
                        row_ok = false;
                        continue;
                    }
                    let Some(qty) = parse_valid_qty(qty_val) else {
                        campos.insert(
                            "reliquias".to_string(),
                            format!(
                                "Quantidade inválida em \"{relic_id}\" ({ref_key}): use inteiro entre 0 e {MAX_QTY}."
                            ),
                        );
                        row_ok = false;
                        continue;
                    };
                    match ref_key.as_str() {
                        "intacta" => stock.intacta = qty,
                        "excepcional" => stock.excepcional = qty,
                        "impecavel" => stock.impecavel = qty,
                        "radiante" => stock.radiante = qty,
                        _ => {}
                    }
                }
                if row_ok && stock.total() > 0 {
                    reliquias.insert(trimmed.to_string(), stock);
                }
            }
        }
    }

    if !campos.is_empty() {
        return Err(ApiError::validacao(campos));
    }

    Ok(Inventario {
        pecas,
        itens_concluidos: itens_set.into_iter().collect(),
        reliquias,
    })
}

fn extrair_inventario_migracao(parsed: &Value) -> Result<Inventario, ApiError> {
    let mut inv = Inventario::default();

    match parsed {
        Value::Array(arr) => {
            for entry in arr {
                if let Some(s) = entry.as_str() {
                    let trimmed = s.trim();
                    if !trimmed.is_empty() && !is_forbidden_key(trimmed) {
                        inv.pecas.entry(trimmed.to_string()).or_insert(1);
                    }
                }
            }
            return Ok(inv.normalize());
        }
        Value::Object(root) => {
            if root.keys().any(|k| is_forbidden_key(k)) {
                return Err(ApiError::campo(
                    "payload",
                    "O payload contém chaves não permitidas.",
                ));
            }

            // Suporta payload combinado { inventarioV1 / inventario, legadoPecasV1 / legadoPecas }
            // ou objeto direto de arquivo-prime.inventario.v1
            let inv_source = root
                .get("inventarioV1")
                .or_else(|| root.get("inventario"))
                .unwrap_or(parsed);

            if let Some(obj) = inv_source.as_object() {
                if let Some(pecas_obj) = obj.get("pecas").and_then(Value::as_object) {
                    for (k, v) in pecas_obj {
                        let trimmed = k.trim();
                        if trimmed.is_empty() || is_forbidden_key(trimmed) {
                            continue;
                        }
                        if let Some(qty) = clamp_json_qty(v) {
                            if qty > 0 {
                                inv.pecas.insert(trimmed.to_string(), qty);
                            }
                        }
                    }
                }

                if let Some(itens_arr) = obj.get("itensConcluidos").and_then(Value::as_array) {
                    for entry in itens_arr {
                        if let Some(s) = entry.as_str() {
                            let trimmed = s.trim();
                            if !trimmed.is_empty() && !is_forbidden_key(trimmed) {
                                inv.itens_concluidos.push(trimmed.to_string());
                            }
                        }
                    }
                }

                if let Some(rel_obj) = obj.get("reliquias").and_then(Value::as_object) {
                    for (relic_id, stock_val) in rel_obj {
                        let trimmed = relic_id.trim();
                        if trimmed.is_empty() || is_forbidden_key(trimmed) {
                            continue;
                        }
                        if let Some(stock_obj) = stock_val.as_object() {
                            let stock = RelicStock {
                                intacta: stock_obj
                                    .get("intacta")
                                    .and_then(clamp_json_qty)
                                    .unwrap_or(0),
                                excepcional: stock_obj
                                    .get("excepcional")
                                    .and_then(clamp_json_qty)
                                    .unwrap_or(0),
                                impecavel: stock_obj
                                    .get("impecavel")
                                    .and_then(clamp_json_qty)
                                    .unwrap_or(0),
                                radiante: stock_obj
                                    .get("radiante")
                                    .and_then(clamp_json_qty)
                                    .unwrap_or(0),
                            };
                            if stock.total() > 0 {
                                inv.reliquias.insert(trimmed.to_string(), stock);
                            }
                        }
                    }
                }
            }

            if let Some(legado_arr) = root
                .get("legadoPecasV1")
                .or_else(|| root.get("legadoPecas"))
                .or_else(|| root.get("pecasLegado"))
                .and_then(Value::as_array)
            {
                for entry in legado_arr {
                    if let Some(s) = entry.as_str() {
                        let trimmed = s.trim();
                        if !trimmed.is_empty() && !is_forbidden_key(trimmed) {
                            inv.pecas.entry(trimmed.to_string()).or_insert(1);
                        }
                    }
                }
            }
        }
        _ => {
            return Err(ApiError::campo(
                "payload",
                "O payload de migração deve ser um objeto ou array JSON.",
            ));
        }
    }

    Ok(inv.normalize())
}

fn parse_valid_qty(val: &Value) -> Option<u32> {
    let n = val.as_u64()?;
    if n <= u64::from(MAX_QTY) {
        Some(n as u32)
    } else {
        None
    }
}

fn clamp_json_qty(val: &Value) -> Option<u32> {
    if let Some(n) = val.as_u64() {
        return Some(n.min(u64::from(MAX_QTY)) as u32);
    }
    if let Some(n) = val.as_i64() {
        return Some(n.clamp(0, i64::from(MAX_QTY)) as u32);
    }
    if let Some(s) = val.as_str() {
        let trimmed = s.trim();
        if !trimmed.is_empty() && trimmed.chars().all(|c| c.is_ascii_digit()) {
            let parsed = trimmed.parse::<u64>().unwrap_or(u64::from(MAX_QTY));
            return Some(parsed.min(u64::from(MAX_QTY)) as u32);
        }
    }
    None
}

fn sha256_hex(bytes: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(bytes);
    let digest = hasher.finalize();
    let mut hex = String::with_capacity(digest.len() * 2);
    for byte in digest {
        use std::fmt::Write;
        let _ = write!(&mut hex, "{byte:02x}");
    }
    hex
}
