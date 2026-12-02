# FASE 1 — Migração Isolada para Rust (`Axum` + 3 Bancos SQLite)

> **Data:** `2026-12-02`  
> **Escopo:** Substituição isolada do backend Java por um workspace Rust (`arquivo-prime-rs/`) com 100% de paridade HTTP/CRUD, 3 bancos SQLite locais (`usuario.db`, `catalogo.db`, `cache.db`), backups rotacionados, rotas de inventário/migração/configuração e preparação para futuro modo Web Hospedado — **zero alterações no código Java em `warframe-api/`**.

---

## 1. Toolchain e Estrutura do Workspace (`arquivo-prime-rs/`)

- **Toolchain Rust instalada:** `rustc 1.100.1` e `cargo 1.100.1` (edition `2021`, resolver `2`).
- **Isolamento no `.gitignore`:** adicionados `/arquivo-prime-rs/target/`, `*.db-wal` e `*.db-shm` em [.gitignore](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/.gitignore).

| Caminho | Papel | Principais módulos e dependências |
| --- | --- | --- |
| [Cargo.toml](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/arquivo-prime-rs/Cargo.toml) | Workspace Rust | Membros `crates/core` e `crates/server`; dependências compartilhadas: `rusqlite` `0.32` (`bundled`, `backup`), `serde`, `serde_json`, `directories` `5`, `sha2` `0.10`, `chrono` `0.4`, `thiserror` `2`. |
| `crates/core/` (`arquivo-prime-core`) | Domínio, persistência e serviços | [lib.rs](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/arquivo-prime-rs/crates/core/src/lib.rs), [paths.rs](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/arquivo-prime-rs/crates/core/src/paths.rs), [db.rs](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/arquivo-prime-rs/crates/core/src/db.rs), [backup.rs](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/arquivo-prime-rs/crates/core/src/backup.rs), [domain.rs](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/arquivo-prime-rs/crates/core/src/domain.rs), [services.rs](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/arquivo-prime-rs/crates/core/src/services.rs). |
| `crates/server/` (`arquivo-prime-server`) | Servidor HTTP Axum | `axum` `0.8`, `tokio` `1`, `tower-http` `0.6` (`fs`, `cors`, `set-header`), `tracing`; módulos [main.rs](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/arquivo-prime-rs/crates/server/src/main.rs), [lib.rs](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/arquivo-prime-rs/crates/server/src/lib.rs), [config.rs](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/arquivo-prime-rs/crates/server/src/config.rs), [routes.rs](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/arquivo-prime-rs/crates/server/src/routes.rs), [error.rs](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/arquivo-prime-rs/crates/server/src/error.rs). |
| [iniciar-rust.sh](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/arquivo-prime-rs/iniciar-rust.sh) | Script de inicialização | Compila `arquivo-prime-server` em `--release` (quando ausente ou `REBUILD_RUST=1`) e executa apontando `ARQUIVO_PRIME_STATIC_DIR` e `ARQUIVO_PRIME_CATALOGO_ARQUIVO` para os assets existentes (`127.0.0.1:8080` por padrão). |

---

## 2. Resolução Nativa de Diretórios, 3 Bancos SQLite e Backups

### 2.1 Diretórios XDG (Linux) e AppData (Windows)

Implementado em `AppPaths` ([paths.rs](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/arquivo-prime-rs/crates/core/src/paths.rs)) usando `directories::ProjectDirs` (`"arquivo-prime"` fora do Windows; `"ArquivoPrime"` com `BaseDirs::data_local_dir()` para catálogo no Windows), com suporte a overrides via variáveis de ambiente:

- `ARQUIVO_PRIME_DATA_DIR` (`data_dir`) → `usuario.db` e pasta `backups/`
- `ARQUIVO_PRIME_CATALOG_DIR` (`catalog_dir`) → `catalogo.db`
- `ARQUIVO_PRIME_CACHE_DIR` (`cache_dir`) → `cache.db`
- `ARQUIVO_PRIME_CONFIG_DIR` (`config_dir`) → `config.toml`

### 2.2 Os 3 Bancos SQLite (`DatabaseManager`)

`DatabaseManager::open` ([db.rs](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/arquivo-prime-rs/crates/core/src/db.rs)) aplica `WAL`, `foreign_keys = ON`, `busy_timeout = 5000` e migrações v1 versionadas em cada banco:

1. **`usuario.db`** (`001_initial_usuario`):
   - Tabelas de paridade CRUD: `warframes_prime`, `pecas_prime` (`FK -> warframes_prime`, `UNIQUE (warframe_id, nome)`), `reliquias`, `recompensas` (`FK -> pecas_prime, reliquias`, `CHECK (raridade IN ('COMUM', 'INCOMUM', 'RARA'))`, `UNIQUE (peca_id, reliquia_id)`).
   - Tabelas pessoais de inventário, migração e preferências: `user_inventory` (`kind` em `'peca' | 'item_concluido' | 'reliquia' | 'unmapped'`, quantidades por refinamento `intacta`, `excepcional`, `impecavel`, `radiante`), `migration_history` (`fingerprint_sha256 UNIQUE`, `backup_path`, `counts_json`) e `user_config`.
2. **`catalogo.db`** (`001_initial_catalogo`): `catalog_meta`.
3. **`cache.db`** (`001_initial_cache`): `cache_entries` (`(namespace, cache_key)`, `payload`, `fetched_at`, `ttl_seconds`).

### 2.3 Backups Atômicos Rotacionados (`MAX_BACKUPS = 10`) e Pré-Migração

Implementado em [backup.rs](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/arquivo-prime-rs/crates/core/src/backup.rs) via SQLite Backup API (`rusqlite::backup::Backup`) + escrita via arquivo temporário e `rename` atômico:

- **Backups de `usuario.db`:** gravados em `<backups_dir>/usuario-<ts>.db` com rotação automática mantendo no máximo **10** backups (`MAX_BACKUPS = 10`) e suporte à restauração (`restaurar_backup_usuario_conn` / `restaurar_backup_usuario_arquivo`).
- **Backup pré-migração do navegador:** ao receber payload em `/api/inventario/migrar-navegador`, o JSON bruto enviado é salvo atomicamente em `<backups_dir>/pre-migracao-localstorage-<ts>.json` antes da importação idempotente.

---

## 3. Contratos HTTP, Novas Rotas e Preparação para Web Hospedado

### 3.1 Paridade Total com a Fase 0

Todas as rotas auditadas na [FASE-0-AUDITORIA.md](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/docs/planejamento/FASE-0-AUDITORIA.md) foram implementadas em [routes.rs](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/arquivo-prime-rs/crates/server/src/routes.rs) e [error.rs](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/arquivo-prime-rs/crates/server/src/error.rs):

- **Estáticos (`ServeDir`):** `GET /`, `/arquivo-prime.js`, `/inventario.js`, `/arquivo-prime.css`, `/mapa-estelar-beta/index.html`, `/mapa-estelar-beta/dados-reais.json` (`19` destinos, `249` nós).
- **Catálogo:** `GET /api/catalogo` (`Content-Type: application/json`, `Cache-Control: no-cache`) e `POST /api/catalogo/atualizar` (`415` sem JSON; `503` sem `WARFRAME_CATALOGO_ARQUIVO`/`WARFRAME_CATALOGO_SCRIPT`; execução protegida por `tokio::sync::Mutex` com timeout de `100s`, `409` se concorrente, `204` em sucesso, `502` em falha).
- **CRUD completo:** `/api/warframes`, `/api/pecas` (`?warframeId=`), `/api/reliquias` e `/api/recompensas` (`?pecaId=`), preservando `.strip()`/`trim()`, ordenação (`id asc` ou `chancePercentual desc, id asc`), header `Location` no `201 Created`, bloqueios `409` por integridade referencial/unicidade e erros `ProblemDetail` RFC 9457 (`400`, `404`, `409`, `415`, `503`).

### 3.2 Novas Rotas da Fase 1

| Rota | Método(s) | Finalidade |
| --- | --- | --- |
| `/api/saude` | `GET` | Healthcheck JSON (`{ status: "ok", backend: "rust", version }`). |
| `/api/inventario` | `GET`, `PUT` | Lê e persiste o estado completo do inventário em `usuario.db` (`pecas`, `itensConcluidos`, `reliquias`). |
| `/api/inventario/exportar` | `GET` | Exporta snapshot JSON no formato `arquivo-prime-inventario` v1 (`EXPORT_FORMAT`, `EXPORT_VERSION`). |
| `/api/inventario/importar` | `POST` | Valida e importa JSON v1 para `usuario.db` (retorna `400` `ProblemDetail` para payload inválido). |
| `/api/inventario/migrar-navegador` | `POST` | Migração idempotente (por `fingerprint_sha256` em `migration_history`, retornando `alreadyMigrated: false` na 1ª execução e `true` nas repetições sem duplicar) aceitando `{ inventario, pecasLegado }`, `{ inventarioV1, legadoPecasV1 }`, v1 direto e array legado, com backup pré-migração em JSON. |
| `/api/config` | `GET`, `PUT` | Lê e persiste configurações do usuário (`UserConfig` em `user_config`). |

### 3.3 Configuração para Modo Local e Futuro Modo Web Hospedado

Implementado em [config.rs](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/arquivo-prime-rs/crates/server/src/config.rs) e [routes.rs](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/arquivo-prime-rs/crates/server/src/routes.rs):

- `BIND_ADDR` (padrão `127.0.0.1`) e `PORT` / `ARQUIVO_PRIME_PORT` (padrão `8080`);
- `CORS_ORIGIN` (lista separada por vírgula ou `*`), ativando `CorsLayer` com métodos `GET/POST/PUT/DELETE/OPTIONS`, headers `Content-Type`/`Accept` e exposição de `Location`;
- `ARQUIVO_PRIME_STATIC_DIR` e `ARQUIVO_PRIME_CATALOGO_ARQUIVO` para apontar diretório estático e catálogo desacoplados do binário.

---

## 4. Comparativo Empírico: Java 17 + H2 (Fase 0) vs Rust + Axum + SQLite (Fase 1)

Medições executadas pelo script [bench-comparativo.mjs](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/tests/paridade/bench-comparativo.mjs) na porta isolada `8092` contra o binário release `/home/joaovt/Área de trabalho/warframe/arquivo-prime-rs/target/release/arquivo-prime-server` em 2 execuções independentes, comparadas ao baseline da [FASE-0-AUDITORIA.md](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/docs/planejamento/FASE-0-AUDITORIA.md):

| Métrica | Java 17 + H2 (Fase 0) | Rust + Axum + SQLite (Fase 1) |
| --- | --- | --- |
| **Tamanho do artefato executável** | `62,39 MB` (`warframe-api-1.0.0.jar`) | **`7,36 MB`** (`7.719.864 bytes`, binário único) |
| **Cold-start até 1ª resposta `200 OK` (`/api/catalogo`)** | `3.921 ms` / `3.247 ms` | **`40,43 ms` / `17,31 ms`** |
| **RAM (`VmRSS`) em repouso pós-boot** | `313,69 MB` / `326,48 MB` | **`8,09 MB` / `8,09 MB`** |
| **RAM (`VmRSS`) após 20 reqs + ciclo CRUD** | `325,14 MB` / `377,68 MB` | **`9,84 MB` / `9,82 MB`** (faixa **`8,09–9,84 MB`**) |
| **Latência média `GET /api/catalogo`** | `7,38 ms` / `6,69 ms` | **`3,89 ms` / `3,01 ms`** |
| **Latência média `GET /mapa-estelar-beta/dados-reais.json`** | `8,16 ms` / `6,95 ms` | **`2,26 ms` / `2,02 ms`** |

---

## 5. Evidências do Gate da Fase 1

| Verificação | Resultado | Escopo / Observação |
| --- | --- | --- |
| **Lint Rust (`cargo clippy --workspace --all-targets -- -D warnings`)** | **Aprovado (0 warnings)** | Executado em todo o workspace (`core` + `server`). |
| **Testes Rust (`cargo test --workspace`)** | **14 / 14 aprovados** | `arquivo-prime-core`: **3** unit tests + **7** integration tests; `arquivo-prime-server`: **4** integration tests. |
| **Suíte de Paridade ([paridade.test.mjs](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/tests/paridade/paridade.test.mjs))** | **3 / 3** (`415`: `239 ms`) · **3 / 3** (`503`: `223 ms`) | Executada na porta isolada `8092` em ambos os modos (`415` padrão e `EXPECT_CATALOG_503=1`). |
| **Suíte de Migração/Inventário/Config ([fase1-migracao.test.mjs](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/tests/paridade/fase1-migracao.test.mjs))** | **5 / 5 aprovados** (`130 ms`) | Inclui idempotência de `/api/inventario/migrar-navegador` (`alreadyMigrated: false` → `true` sem duplicar) e gravação de `backups/pre-migracao-localstorage-*.json`. |
| **Persistência após reinício de processo** | **Aprovado** | `SIGTERM` + reinicialização mantendo o mesmo `ARQUIVO_PRIME_DATA_DIR`: Warframe, Inventário e Config preservados em `usuario.db`. |
| **Lógica JS existente ([inventario.test.mjs](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/warframe-api/src/test/js/inventario.test.mjs))** | **6 / 6 aprovados** (`78 ms`) | Regras de receitas, relíquias e formato JSON v1 intactas. |
| **Verificação visual em Brave Headless (`/usr/bin/brave`)** | **0 erros JS/console/rede** | `http://127.0.0.1:8092/`: título `"Arquivo Prime · Warframe"`, link para `/mapa-estelar-beta/`, catálogo hidratado (`52` Warframes, `131` Armas, `8` Companheiros, `801` Relíquias). `http://127.0.0.1:8092/mapa-estelar-beta/index.html`: `"19 destinos navegáveis · 249 missões oficiais."`, link `← Catálogo` e `<canvas>` ativo. *(Nota: `/favicon.ico` retorna 404 por ausência de ícone em `static/`, comportamento idêntico ao Java).* |
| **Integridade do backend Java (`warframe-api/`)** | **0 alterações** | Base Java preservada intacta durante toda a Fase 1. |
