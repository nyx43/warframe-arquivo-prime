# FASE 0 — Auditoria Técnica, Baseline Empírico e Suíte de Paridade

> **Data:** `2026-12-02`  
> **Escopo:** Auditoria completa da base Java atual (`warframe-api/`), medição empírica de desempenho, validação das 4 fontes externas com fixtures offline e construção da suíte automatizada de paridade — **zero alterações no código Java em `warframe-api/`**.

---

## 1. Inventário do Backend Java Atual (`warframe-api/`)

Total verificado em `warframe-api/src/main/java/`: **25 arquivos Java, 1.001 linhas**.

| Camada | Arquivos | Principais responsabilidades e regras observadas |
| --- | --- | --- |
| **Bootstrap** | `WarframeApiApplication.java` (12 linhas) | Aplicação Spring Boot `3.5.16` com Java `17`, H2 embarcado (`jdbc:h2:file:./dados/warframe;MODE=MySQL`), `spring.jpa.hibernate.ddl-auto=update`, `spring.mvc.problemdetails.enabled=true`, `PORT` padrão `8080`. |
| **Controllers (5)** | `CatalogoController.java` (86), `WarframePrimeController.java` (56), `PecaPrimeController.java` (57), `ReliquiaController.java` (56), `RecompensaController.java` (57) | Expõem `/api/catalogo`, `/api/catalogo/atualizar`, `/api/warframes`, `/api/pecas`, `/api/reliquias` e `/api/recompensas`. |
| **Services (4)** | `WarframePrimeService.java` (57), `PecaPrimeService.java` (70), `ReliquiaService.java` (57), `RecompensaService.java` (83) | Aplicam `.strip()` em `nome` (`WarframePrime`, `PecaPrime`) e `codigo` (`Reliquia`), ordenam listagens (`id asc` ou `chancePercentual desc, id asc`), e validam FKs antes de persistir. |
| **Models (5)** | `WarframePrime.java` (39), `PecaPrime.java` (53), `Reliquia.java` (39), `Recompensa.java` (75), `Raridade.java` (7) | Tabelas H2/JPA: `warframes_prime` (`nome` unique, max 100), `pecas_prime` (`uk_peca_warframe_nome` em `warframe_id, nome`, max 120), `reliquias` (`codigo` unique, max 40), `recompensas` (`uk_recompensa_peca_reliquia` em `peca_id, reliquia_id`, `raridade` enum `COMUM\|INCOMUM\|RARA`, `chance_percentual` `DECIMAL(5,2)`). |
| **Repositories (4)** | `WarframePrimeRepository.java` (11), `PecaPrimeRepository.java` (16), `ReliquiaRepository.java` (11), `RecompensaRepository.java` (16) | Derivação Spring Data JPA para ordenação e filtros (`?warframeId=` e `?pecaId=`). |
| **DTOs e Erros (6)** | `WarframePrimeDto.java` (18), `PecaPrimeDto.java` (23), `ReliquiaDto.java` (18), `RecompensaDto.java` (35), `RecursoNaoEncontradoException.java` (8), `TratadorDeErros.java` (41) | Validações Bean Validation (`@NotBlank`, `@NotNull`, `@Positive`, `@Size`, `@DecimalMin > 0`, `@DecimalMax <= 100`, `@Digits(3, 2)`) e respostas `ProblemDetail` RFC 9457 (`400`, `404`, `409`). |

---

## 2. Contratos HTTP e Erros Exigidos para Paridade na Fase 1

Todos os endpoints abaixo foram codificados na suíte [paridade.test.mjs](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/tests/paridade/paridade.test.mjs):

### 2.1 Rotas estáticas principais
- `GET /` → `200`, `text/html`, app principal + link direto `/mapa-estelar-beta/index.html`;
- `GET /arquivo-prime.js`, `GET /inventario.js`, `GET /arquivo-prime.css` → `200`;
- `GET /mapa-estelar-beta/index.html` → `200` (com link de retorno `← Catálogo`);
- `GET /mapa-estelar-beta/dados-reais.json` → `200`, JSON com `planets.length === 19` e `meta.stats.totalNodes === 249`.

### 2.2 Catálogo (`/api/catalogo`)
- `GET /api/catalogo` → `200`, `Content-Type: application/json`, `Cache-Control: no-cache`, retornando `warframe.json` (`1,31 MB`) com esquema:
  - `versao` (`number`, atual `2`)
  - `fontes` (`object`: `tabela`, `tabelaEm`, `catalogo`, `rotacao`, `estado`, `atualizadoEm`)
  - `rotacao` (`object`: `inicio`, `fim`, `reliquias`, `nome`)
  - `aya` (`array`, atual `178`)
  - `itens` (`array`, atual `191`, com campo `tipo` em `{"warframe", "arma", "companheiro"}`)
  - `reliquias` (`array`, atual `801`)
- `POST /api/catalogo/atualizar`: exige `Content-Type: application/json` (`415` caso ausente). Quando `WARFRAME_CATALOGO_ARQUIVO` e `WARFRAME_CATALOGO_SCRIPT` não estão configurados, retorna `503`; quando configurados (como em `iniciar.sh`), executa `atualizar_catalogo.py` protegido por `ReentrantLock` (`409` se concorrente, `204` se sucesso, `502` em falha).

### 2.3 CRUD H2 / SQLite e Regras de Negócio
- **Warframes (`/api/warframes`)**: `GET` (`id asc`), `GET /{id}`, `POST` (`201` + `Location: /api/warframes/{id}` + `nome.strip()`), `PUT /{id}` (`200`), `DELETE /{id}` (`204`; retorna `409` se houver `PecaPrime` vinculada).
- **Peças (`/api/pecas`, filtro `?warframeId=`)**: `GET` (`id asc`), `GET /{id}`, `POST` (`201` + `Location` + `nome.strip()` + retorna `{ id, nome, warframeId, warframeNome }`; `404` se `warframeId` inexistente), `PUT /{id}` (`200`), `DELETE /{id}` (`204`; `409` se houver `Recompensa` vinculada).
- **Relíquias (`/api/reliquias`)**: `GET` (`id asc`), `GET /{id}`, `POST` (`201` + `Location` + `codigo.strip()`), `PUT /{id}` (`200`), `DELETE /{id}` (`204`; `409` se houver `Recompensa` vinculada).
- **Recompensas (`/api/recompensas`, filtro `?pecaId=`)**: `GET` (`chancePercentual desc, id asc`), `GET /{id}`, `POST` (`201` + `Location`; `404` se `pecaId` ou `reliquiaId` ausentes; `409` em duplicidade de `(pecaId, reliquiaId)`), `PUT /{id}` (`200`), `DELETE /{id}` (`204`).
- **Formato de Erros (`ProblemDetail`):**
  - `400 Bad Request`: `{ status: 400, detail: "Confira os campos enviados.", campos: { "<campo>": "<mensagem>" } }`
  - `404 Not Found`: `{ status: 404, detail: "<Recurso> com ID <id> não encontrado." }`
  - `409 Conflict`: `{ status: 409, detail: "Já existe um registro com esses dados ou o registro está vinculado a outro." }`

---

## 3. Fluxos do Frontend Atual e Persistência no Navegador

- **App principal ([arquivo-prime.js](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/warframe-api/src/main/resources/static/arquivo-prime.js) + [inventario.js](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/warframe-api/src/main/resources/static/inventario.js)):**
  - Consome `/api/catalogo` para renderizar `Warframes`, `Armas`, `Companheiros`, `Relíquias`, `Minha coleção` e `Minhas relíquias`.
  - Chaves de `localStorage` na origem `http://localhost:8080`:
    - `arquivo-prime.inventario.v1` (formato `arquivo-prime-inventario` v1, com `pecas`, `itensConcluidos` e `reliquias` nos 4 refinamentos `intacta`, `excepcional`, `impecavel`, `radiante`);
    - `arquivo-prime.pecas-adquiridas.v1` (legado migrado uma única vez);
    - `arquivo-prime.migracao-v1.concluida`.
  - Deep-link `"Onde farmar"` de relíquia ainda usa a view auxiliar interna `mapa` até a unificação definitiva no Mapa 3D.
- **Mapa Estelar 3D ([mapa-estelar-beta/](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/warframe-api/src/main/resources/static/mapa-estelar-beta/index.html)):**
  - Navegação via link direto na sidebar, retorno via `← Catálogo` / marca superior; 19 destinos, 249 nós (`dados-reais.json`), WebGL com fallback 2D e trava de cliques em voo (`data-flight="true"`).

---

## 4. Benchmarks Empíricos Baseline (Java 17 + Spring Boot + H2)

Medições executadas em banco H2 temporário isolado (`PORT=8091`, sem interferir em `:8080`):

- **Artefatos em disco:** `warframe-api-1.0.0.jar` = **`62,39 MB`** · `warframe.json` = **`1,31 MB`** · pasta `static/` = **`8,42 MB`**.

| Métrica Medida | Execução 1 | Execução 2 | Meta esperada para Rust (Fase 1) |
| --- | ---: | ---: | --- |
| **Cold-start até 1ª resposta `200 OK` (`/api/catalogo`)** | `3.921 ms` | `3.247 ms` | Comparar empiricamente após Fase 1 (`< 300 ms` esperado) |
| **RAM (`VmRSS`) em repouso pós-boot** | `313,69 MB` | `326,48 MB` | Medir após Fase 1 |
| **RAM (`VmRSS`) após carga + CRUD** | `325,14 MB` | `377,68 MB` | Medir após Fase 1 |
| **Latência média `GET /api/catalogo`** | `7,38 ms` | `6,69 ms` | Igual ou inferior |
| **Latência média `GET /mapa-estelar-beta/dados-reais.json`** | `8,16 ms` | `6,95 ms` | Igual ou inferior |

---

## 5. Auditoria Empírica das Fontes Externas & Fixtures Offline (`tests/fixtures/`)

Todas as 4 fontes externas responderam `200 OK` na verificação real (`2026-12-02`) com amostras enxutas salvas no repositório para testes determinísticos offline:

| Fonte | URL / Endpoint validado | Achados reais confirmados | Fixture offline salva |
| --- | --- | --- | --- |
| **DE PublicExport** | `http://content.warframe.com/PublicExport/` (`index_en.txt.lzma` e `index_pt.txt.lzma`) | 16 manifests EN + 16 PT-BR. `ExportUpgrades` tem **`1.603`** entradas com **todos os campos necessários para Cartas de Mod e Recomendador de Builds**: `uniqueName`, `name`, `polarity`, `rarity`, `baseDrain`, `fusionLimit`, `compatName`, `type`, `description`, `levelStats[]`, `modSet`, `modSetValues`, `isUtility`, `subtype`, `upgradeEntries`. *(Obs.: requer `json.loads(..., strict=False)` em Python / parser tolerante em Rust caso haja chars de controle nos manifestos da DE).* | [publicexport-sample.json](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/tests/fixtures/publicexport-sample.json) (`9,3 KB`) |
| **Warframe Wiki API** | `https://wiki.warframe.com/api.php` (`action=query&prop=pageimages\|extracts`) | `200 OK`; retorna `thumbnail.source` real (`https://wiki.warframe.com/images/LancerDE.png?51179`, `256×256`) + resumo textual (`extract`). Conteúdo exige atribuição `CC BY-SA`. | [wiki-lancer-sample.json](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/tests/fixtures/wiki-lancer-sample.json) (`0,85 KB`) |
| **Warframe.market v2** | `https://api.warframe.market/v2/items` + `/v2/orders/item/gauss_prime_set` | `/v2/items` retorna **`3.893`** itens já trazendo **`gameRef` (`/Lotus/...`)**, permitindo **mapeamento 1:1 direto com os `uniqueName` do PublicExport** sem depender só de nomes! Nas ordens (`1.534` ordens, `93` `user.status == "ingame"`), o tipo da ordem vem no campo **`type`** (`"sell"`/`"buy"`), com `platinum`, `quantity`, `perTrade`, `visible` e `user.platform`/`crossplay`. | [market-v2-sample.json](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/tests/fixtures/market-v2-sample.json) (`11,48 KB`) |
| **WorldState Oficial** | `https://api.warframe.com/cdn/worldState.php` | `200 OK`; JSON com `42` chaves de topo (`ActiveMissions` = `20` fissuras com `Node`, `MissionType`, `Modifier`, `Hard: true` para Steel Path; `VoidTraders`; `Sorties`; `LiteSorties`; `SyndicateMissions`; `Invasions`; `VoidStorms`). | [worldstate-sample.json](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/tests/fixtures/worldstate-sample.json) (`7,16 KB`) |

---

## 6. Decisões Técnicas Fechadas para a Fase 1 (Rust + Web-first)

1. **Driver SQLite em Rust (`rusqlite` vs `sqlx`):**
   - **Decisão:** Adotar **`rusqlite` com feature `bundled`** (em conjunto com pool/async via `tokio::task::spawn_blocking` ou `deadpool-sqlite`).
   - **Motivo:** Compila o SQLite 3 diretamente no binário sem exigir `libsqlite3-dev` no Linux nem DLLs externas no Windows, habilita `FTS5` e `WAL` de forma trivial e evita problemas de cross-compilação / `DATABASE_URL` em compile-time que `sqlx` exige.
2. **Crates núcleo definidas para `arquivo-prime-rs/`:**
   - Web server: `axum` + `tokio` + `tower-http` (estáticos, CORS configurável no modo Web Hospedado, compressão)
   - Serialização e cliente HTTP: `serde` + `serde_json` + `reqwest` (`rustls-tls`, zero dependência de OpenSSL do sistema no Linux/Windows) + `lzma-rs` / `xz2` para `PublicExport`
   - Diretórios nativos: `directories` (XDG no Linux / AppData no Windows)
3. **Estratégia Web-first no Frontend:**
   - Manter frontend HTML/CSS/ESM modular (sem depender de build pesado Node para rodar o servidor) consumindo um adaptador de armazenamento capaz de operar contra a API Rust (`usuario.db` no modo Local/Tauri) ou armazenamento no navegador (`localStorage`/`IndexedDB` + JSON portável no modo Web Hospedado).
4. **Prontidão do ambiente local:**
   - `rustc`, `cargo` e `rustup` **ainda não estão instalados** na máquina atual — a instalação via `rustup` será o primeiro passo operacional da **Fase 1**.

---

## 7. Evidências do Gate da Fase 0

| Verificação | Resultado | Observação |
| --- | :--- | --- |
| **Alterações em `warframe-api/`** | **0 arquivos alterados** | Base Java preservada intacta |
| **Backup prévio do H2 (`warframe-api/dados/`)** | **Concluído (fora do Git)** | `warframe.mv.db` (`44 KB`, SHA-256 `b305db807038c14331c2357bc19aa2ca43ba86deab8177bf490a8d3776d81df5`) e `warframe.trace.db` (`7,5 KB`, SHA-256 `f5a3b3c5b6171dc26c427212b276d586c72cb41d0fe75dfc9952eed391ac124a`) copiados para pasta scratch do artifact dir |
| **Suíte de paridade ([paridade.test.mjs](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/tests/paridade/paridade.test.mjs))** | **3 / 3 aprovados** (`213 ms`) | `0` registros residuais deixados no H2 |
| **Testes de inventário ([inventario.test.mjs](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/warframe-api/src/test/js/inventario.test.mjs))** | **6 / 6 aprovados** (`64 ms`) | Lógica de receitas, relíquias e JSON v1 íntegra |
