# FASE 2 — Motor de Dados Canônicos, FTS5, i18n PT-BR/EN e Enciclopédia / Wiki

> **Data:** `2026-12-02`  
> **Escopo:** Implementação do modelo canônico bilíngue em `catalogo.db` (migração `002_canonical_catalog_fts5`), índice de busca global `SQLite FTS5`, importadores local/online (`PublicExport` com `lzma-rs` + sanitizador JSON e mapeador `warframe.market` v2 por `gameRef`), endpoints `/api/enciclopedia/*`, auto-seed não-bloqueante e interface web `/enciclopedia/` em HTML/CSS/ESM puro — mantendo **zero alterações no backend Java em `warframe-api/`**.

---

## 1. Modelo Canônico, Migração `002_canonical_catalog_fts5` e Importadores

### 1.1 Dependências e Módulos Adicionados (`crates/core/`)

- **Novas dependências no workspace** ([Cargo.toml](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/arquivo-prime-rs/Cargo.toml), [crates/core/Cargo.toml](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/arquivo-prime-rs/crates/core/Cargo.toml)): `reqwest` `0.12` (`default-features = false`, features `blocking`, `rustls-tls`, `json`) e `lzma-rs` `0.3`.
- **Novos módulos em `arquivo-prime-core`:**
  - [catalog_domain.rs](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/arquivo-prime-rs/crates/core/src/catalog_domain.rs): structs `camelCase` (`CatalogStatus`, `CatalogItemSummary`, `CatalogSearchResult`, `CatalogItemList`, `CatalogRecipeIngredient`, `CatalogRecipe`, `CatalogDropSource`, `CatalogRelicReward`, `CatalogExternalId`, `CatalogAttribution`, `CatalogItemDetail`, `CatalogHoverCard`, `SyncResult`) e helpers (`normalize_lang`, `normalize_kind_filter`, `slugify`, `strip_diacritics_and_lower`, `sanitize_json_control_chars`, `normalize_icon_asset`, `build_wiki_url`, `LANG_PT_BR`, `LANG_EN`).
  - [catalog_importer.rs](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/arquivo-prime-rs/crates/core/src/catalog_importer.rs): importação local (`importar_catalogo_local`), manifestos `PublicExport` EN/PT-BR (`importar_public_export_en_pt`, `sincronizar_catalogo_online_com_base`, `descompactar_lzma`, `PUBLIC_EXPORT_BASE_URL`) e mapeamento `warframe.market` v2 (`mapear_warframe_market_v2` via `gameRef`).
  - [catalog_query.rs](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/arquivo-prime-rs/crates/core/src/catalog_query.rs): consultas de status, busca `FTS5` bilíngue com fallback seguro `LIKE`, listagem paginada por tipo, ficha detalhada e hover card com cruzamento de posse (`ownedQty`) sem escrever em `usuario.db`.
  - [domain.rs](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/arquivo-prime-rs/crates/core/src/domain.rs): adicionado `ApiError::NaoEncontradoChave { recurso, chave }` e `ApiError::nao_encontrado_chave` (resposta `404` `ProblemDetail` RFC 9457).
  - [services.rs](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/arquivo-prime-rs/crates/core/src/services.rs): expõe `enciclopedia_status`, `enciclopedia_buscar`, `enciclopedia_listar`, `enciclopedia_detalhe`, `enciclopedia_hover`, `sincronizar_catalogo_local`, `sincronizar_catalogo_local_com_fixtures`, `sincronizar_catalogo_online`, `sincronizar_catalogo_online_com_base`, `importar_public_export_en_pt` e `mapear_warframe_market_v2` em `CoreService`.

### 1.2 Esquema da Migração `002_canonical_catalog_fts5` (`catalogo.db`)

Aplicada automaticamente por `DatabaseManager::open` em [db.rs](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/arquivo-prime-rs/crates/core/src/db.rs#L92-L183):

| Tabela / Índice | Papel no Motor Canônico |
| --- | --- |
| `canonical_items` (+ `idx_canonical_items_kind`) | Entidade canônica (`canonical_id`, `kind`, `subkind`, `rarity`, `mastery_req`, `ducats`, `vaulted`, `craftable`, `icon_asset`, `metadata_json`). |
| `item_external_ids` (+ `idx_item_external_ids_canonical`) | Mapeamento `(source, external_id)` → `canonical_id` (inclui `uniqueName`, `warframe.market` v2 via `gameRef` e fontes locais). |
| `item_translations` (+ `idx_item_translations_lang_name`) | Traduções bilíngues (`pt-BR` e `en`) por `(canonical_id, lang)` com `name`, `short_desc` e `effect_template`. |
| `items_fts` (`USING fts5`) | Índice de busca global com `tokenize='unicode61 remove_diacritics 2'` (`canonical_id UNINDEXED`, `lang UNINDEXED`, `kind UNINDEXED`, `search_text`). |
| `recipes` e `recipe_ingredients` (+ `idx_recipe_ingredients_ingredient`) | Árvore de fabricação (`build_price`, `build_time_sec`, `result_qty`, ingredientes e quantidades com `CHECK (quantity > 0)`). |
| `relic_rewards` (+ `idx_relic_rewards_reward`) | Recompensas de relíquias com chances por refinamento (`chance_intact`, `chance_exceptional`, `chance_flawless`, `chance_radiant`). |
| `item_drop_sources` (+ `idx_item_drop_sources_item_id`) | Origens de drop (`source_type`, `source_id`, `source_label`, `rotation`, `rarity`, `chance`, `map_hash`). |

---

## 2. Contratos HTTP, Auto-Seed Não-Bloqueante e Desempenho

### 2.1 Configuração e Rotas Adicionadas (`crates/server/`)

- **Configuração ([config.rs](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/arquivo-prime-rs/crates/server/src/config.rs), [iniciar-rust.sh](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/arquivo-prime-rs/iniciar-rust.sh)):** suporte a `ARQUIVO_PRIME_WEB_DIR` (`web_dir`), `ARQUIVO_PRIME_DADOS_REAIS_ARQUIVO` (`dados_reais_arquivo`) e `ARQUIVO_PRIME_FIXTURES_DIR` (`fixtures_dir`).
- **Auto-seed não-bloqueante no startup ([routes.rs](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/arquivo-prime-rs/crates/server/src/routes.rs#L40-L104)):** quando `total_items == 0`, `AppState::spawn_initial_seed` inicia a carga local em background (`tokio::spawn` + `spawn_blocking`) coordenada por `sync_lock` e `watch::Receiver<bool>` (`wait_catalog_ready()`), mantendo `/api/catalogo` responsivo desde o boot.
- **Rotas montadas em [routes.rs](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/arquivo-prime-rs/crates/server/src/routes.rs#L163-L210):**

| Rota | Método | Comportamento |
| --- | --- | --- |
| `/api/enciclopedia/status` | `GET` | Retorna `CatalogStatus` (`ready`, `schemaVersion >= 2`, `totalItems`, `countsByKind`, `languages`, `sources`, `lastSyncedAt`). |
| `/api/enciclopedia/busca` | `GET` | Busca bilíngue FTS5 (`q`, `lang`, `kind`, `limit`), tolerante a termos sem acento e caracteres especiais (`a-b:c"d`). |
| `/api/enciclopedia/itens` | `GET` | Lista paginada (`kind`, `lang`, `page`, `limit`). |
| `/api/enciclopedia/itens/{id}` | `GET` | Ficha completa (`recipe`, `dropSources`, `relicRewards`, `externalIds`, `wikiUrl`, `attribution`); aceita `:` e `%3A`; retorna `404` `ProblemDetail` para ID inexistente. |
| `/api/enciclopedia/hover/{id}` | `GET` | Payload leve para Hover Card com `topDrops` e `ownedQty`. |
| `/api/enciclopedia/sincronizar` | `POST` | Dispara sincronização (`mode` `"local"` por padrão ou `"online"`); retorna `409 Conflict` via `sync_lock.try_lock()` em execução concorrente. |
| `/enciclopedia` e `/enciclopedia/` | `GET` | `/enciclopedia` redireciona permanentemente para `/enciclopedia/`; `ServeDir` serve os estáticos de `arquivo-prime-rs/web/enciclopedia/` (`append_index_html_on_directories(true)`). |

### 2.2 Medições com `2.523` Itens Indexados (`bench-comparativo.mjs`)

Executado em porta isolada (`BENCH_PORT=8093 node tests/paridade/bench-comparativo.mjs`) contra o binário release:

| Métrica | Valor Medido (Fase 2) |
| --- | --- |
| **Tamanho do binário release** | `11,99 MB` |
| **Cold-start `/api/catalogo`** | `37,5 ms` / `17,61 ms` (`< 50 ms`, sem bloqueio pelo auto-seed) |
| **RAM (`VmRSS`) após carga de `2.523` itens** | `36,73–37,64 MB` |
| **Latência média `GET /api/catalogo`** | `2,92 ms` / `2,79 ms` |
| **Latência média `GET /mapa-estelar-beta/dados-reais.json`** | `2,1 ms` / `1,99 ms` |

---

## 3. Interface `/enciclopedia/` (HTML/CSS/ESM Puro)

Implementada sem dependências externas ou CDNs em [index.html](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/arquivo-prime-rs/web/enciclopedia/index.html), [enciclopedia.css](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/arquivo-prime-rs/web/enciclopedia/enciclopedia.css) e [enciclopedia.js](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/arquivo-prime-rs/web/enciclopedia/enciclopedia.js):

- **Temas e Tipografia:** Tema Escuro *Obsidian & Orokin Void* (`data-theme="dark"` padrão) e Tema Claro *Orokin Ivory* (`data-theme="light"` alternável na topbar), fontes locais `/fonts/dm-sans.woff2` e `/fonts/barlow-condensed-600.woff2` (`700` opcional) com fallback `system-ui`, `tabular-nums`, `focus-visible` e `prefers-reduced-motion`.
- **i18n Independente (`PT-BR` / `EN`):** seletores independentes para idioma da interface (`uiLang`) e idioma dos itens (`itemLang`), persistidos via `GET/PUT /api/config` (`tema`, `idioma`, `theme`, `uiLang`, `itemLang`) com fallback `localStorage`.
- **Navegação, Busca e Catálogo:** topbar com marca losangular, links para `/` e `/mapa-estelar-beta/index.html`, busca global (`/api/enciclopedia/busca`) com atalhos `/` e `Ctrl+K`, indicador de status (`/api/enciclopedia/status`), filtros por `kind` (`Todos`, `Warframes`, `Armas`, `Companheiros`, `Mods`, `Arcanes`, `Relíquias`, `Recursos`, `Nós do Mapa`, `Inimigos`), paginação (`limit=48`), alternância Grade/Lista, prefixo `Mod · ` para mods, raridade, badge `Vaulted`, `ownedQty` e fallback de ícones por `onerror`.
- **Hover Cards:** tooltip flutuante (`/api/enciclopedia/hover/{canonicalId}`) acionado em hover (`120 ms`) e foco de teclado, com cache em memória e clamping na viewport.
- **Ficha Dedicada (`#item/<encodeURIComponent(canonicalId)>`) e Carta de Mod:** breadcrumbs, botão voltar, **Carta de Mod 5:7 interativa** com slider de rank (`polarity`, `baseDrain`, `fusionLimit`, cálculo dinâmico de dreno e efeito), árvore de receita clicável, recompensas de relíquias, tabela *"Onde Dropa / Encontrar"* com link direto `/mapa-estelar-beta/index.html#<planeta>/<no>` (via `mapHash`) ou ficha, link externo `wikiUrl`, botões de sincronização local/online (`POST /api/enciclopedia/sincronizar`) e rodapé com fontes, data da sincronização e atribuição **`CC BY-SA 3.0`** (*Digital Extremes Public Export & Drop Tables · Warframe Wiki*).

---

## 4. Evidências do Gate da Fase 2

| Verificação | Resultado | Escopo / Detalhes Verificados |
| --- | --- | --- |
| **Lint Rust (`cargo clippy --workspace --all-targets -- -D warnings`)** | **Aprovado (`0` warnings, exit `0`)** | Executado em todo o workspace (`arquivo-prime-core` + `arquivo-prime-server`). |
| **Testes Rust (`cargo test --workspace`)** | **22 / 22 aprovados** | `arquivo-prime-core`: **16** (`5` unit tests + `4` em [catalog_integration.rs](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/arquivo-prime-rs/crates/core/tests/catalog_integration.rs) + `7` em [core_integration.rs](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/arquivo-prime-rs/crates/core/tests/core_integration.rs)); `arquivo-prime-server`: **6** (`4` em [http_integration.rs](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/arquivo-prime-rs/crates/server/tests/http_integration.rs) + `2` em [enciclopedia_integration.rs](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/arquivo-prime-rs/crates/server/tests/enciclopedia_integration.rs)). |
| **Sintaxe JS (`node --check`)** | **Aprovado (exit `0`)** | Validado em [enciclopedia.js](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/arquivo-prime-rs/web/enciclopedia/enciclopedia.js). |
| **Suíte de Paridade ([paridade.test.mjs](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/tests/paridade/paridade.test.mjs))** | **3 / 3 aprovados** | Executada na porta isolada `8093` (`EXPECT_CATALOG_503=1`). |
| **Suíte de Migração/Inventário ([fase1-migracao.test.mjs](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/tests/paridade/fase1-migracao.test.mjs))** | **5 / 5 aprovados** | Executada na porta isolada `8093`. |
| **Suíte da Enciclopédia ([fase2-enciclopedia.test.mjs](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/tests/paridade/fase2-enciclopedia.test.mjs))** | **8 / 8 aprovados** | Porta `8093`: `/api/enciclopedia/status`, busca PT-BR/EN/sem acento/`kind=relic`/chars especiais FTS5 `a-b:c"d`, paginação `itens`, detalhe + `404` `ProblemDetail`, `hover`, isolamento byte-a-byte de `usuario.db`, `sincronizar` local e HTML `200` em `/enciclopedia/`. |
| **Invariante de Isolamento (`usuario.db`)** | **Aprovado (byte-a-byte idêntico)** | `GET /api/inventario` permaneceu byte-a-byte idêntico (`Buffer.compare === 0`) após consultas PT-BR/EN e alternância `PUT /api/config` (`pt-BR` ↔ `en`). |
| **Regras JS ([inventario.test.mjs](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/warframe-api/src/test/js/inventario.test.mjs))** | **6 / 6 aprovados** | Regras de receitas, relíquias e exportação intactas. |
| **Brave Headless (`/usr/bin/brave`)** | **0 erros de console/runtime e 0 HTTP `>= 400`** | `http://127.0.0.1:8093/enciclopedia/`: `2.523` itens carregados, filtro `Warframes` (`52`), busca `Ash Prime`, hover card dentro da viewport, ficha `#item/wf%3Aash-prime`, alternância `PT-BR ↔ EN` (UI e itens), Tema Escuro ↔ Claro (`data-theme="dark"` ↔ `"light"`), desktop `1366×900` e mobile `390×844` sem overflow horizontal (`scrollWidth <= innerWidth`). |
| **Integridade do backend Java (`warframe-api/`)** | **0 alterações** | Nenhuma modificação no código Java. |
