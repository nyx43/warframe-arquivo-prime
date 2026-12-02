# ARCHITECTURE — Arquitetura Técnica do Arquivo Prime

> **Princípio mestre:** O domínio (`core`) é 100% agnóstico a transporte (`Axum` HTTP ou `Tauri` IPC), sistema operacional (`Linux` ou `Windows`) e formato bruto das APIs externas.

---

## 1. Visão Macro em Camadas

```mermaid
flowchart TB
    subgraph UI["Camada de Apresentação (Web Unificada · Dark/Light · i18n)"]
        UI1["Arquivo Prime App Shell<br/>(Dashboard, Catálogo, Forja, Maestria, Farm, Economia)"]
        UI2["Mapa Estelar Three.js<br/>(Modo Integrado / Imersivo / Editor Visual)"]
    end

    subgraph ADAPTERS["Adaptadores de Entrada (Transportes)"]
        AX["Crate server: Axum HTTP + SSE/WS local<br/>(v1.0: Windows & Linux via Browser)"]
        TA["Crate desktop (Fase 8): Tauri v2 Commands<br/>(App Nativo futuro sem reescrever regras)"]
    end

    subgraph CORE["Crate core: Regras de Negócio Puras (Zero Axum / Tauri / JSON bruto)"]
        CAT["Catálogo & IDs Canônicos"]
        INV["Inventário, Coleção, Wishlist & Maestria"]
        PLN["Planejador de Farm & Simulador"]
        ECO["Economia & Plat/Ducat"]
        MAP["Mapa Estelar & Merge de Layouts"]
        FOR["Forja & Árvores de Receita"]
        I18N["Resolvedor i18n"]
        EVT["Barramento de Eventos do Usuário<br/>(Propagação Inventário → Domínios)"]
    end

    subgraph PORTS["Portas / Traits Assíncronos"]
        P_USR["UserStorePort"]
        P_CAT["CatalogStorePort"]
        P_CACHE["CacheStorePort"]
        P_EXT["ExternalSourcesPort (PublicExport, Drops, Wiki, Market, WorldState)"]
    end

    subgraph INFRA["Infraestrutura (SQLite + Clientes Resilientes)"]
        DB_U[("usuario.db<br/>XDG Data / AppData")]
        DB_C[("catalogo.db<br/>XDG Data / LocalAppData")]
        DB_K[("cache.db<br/>XDG Cache / LocalAppData")]
        EXT["Clientes HTTP com Rate Limit,<br/>Timeout, Backoff e Fixtures de Teste"]
    end

    UI1 --> AX
    UI2 --> AX
    UI1 -.-> TA
    UI2 -.-> TA
    AX --> CORE
    TA -.-> CORE
    CORE --> PORTS
    P_USR --> DB_U
    P_CAT --> DB_C
    P_CACHE --> DB_K
    P_EXT --> EXT
```

---

## 2. Organização do Workspace Cargo (Simples e Modular)

Em vez de pulverizar o código em dezenas de micro-crates desde o dia 1, começamos com **2 crates principais** (adicionando `crates/desktop` apenas na Fase 8), mantendo separação interna estrita por módulos e `traits`:

```text
arquivo-prime-rs/
├── Cargo.toml
├── crates/
│   ├── core/
│   │   ├── migrations/
│   │   │   ├── usuario/     # Migrações versionadas de usuario.db
│   │   │   ├── catalogo/    # Migrações versionadas de catalogo.db
│   │   │   └── cache/       # Migrações versionadas de cache.db
│   │   └── src/
│   │       ├── domain/      # Modelos canônicos e matemática pura (zero I/O)
│   │       ├── ports/       # Traits de persistência e fontes externas
│   │       ├── services/    # Casos de uso (inventory, catalog, planner, economy, map, foundry, mastery, backup)
│   │       └── events.rs    # Propagação de recálculos pós-alteração no inventário
│   ├── infra/               # (ou módulo infra dentro de workspace)
│   │   └── src/
│   │       ├── paths.rs     # Resolução nativa Linux XDG / Windows AppData
│   │       ├── sqlite/      # Implementação dos 3 bancos + backups atômicos
│   │       └── clients/     # PublicExport, DropTables, Wiki, Warframe.market v2, WorldState
│   └── server/
│       └── src/
│           ├── main.rs      # Bind estrito 127.0.0.1:8080, graceful shutdown, estáticos
│           └── routes/      # Handlers Axum (traduz HTTP ↔ core DTOs)
└── web/                     # HTML/CSS/ESM estáticos compartilháveis com futuro Tauri
```

---

## 3. Resolução Nativa de Diretórios (Windows & Linux)

Para eliminar dependência frágil de `./dados/` relativo (que varia conforme de onde o usuário abre o executável), usaremos caminhos nativos padrão do sistema operacional (via crate padrão de diretórios do SO ou fallback configurável por variável de ambiente para testes):

| Banco / Artefato | Linux (XDG Base Directory) | Windows 10/11 | Override para Testes / Portátil |
| --- | --- | --- | --- |
| `usuario.db` (crítico) | `$XDG_DATA_HOME/arquivo-prime/usuario.db`<br/>(`~/.local/share/arquivo-prime/`) | `%APPDATA%\ArquivoPrime\data\usuario.db` | `ARQUIVO_PRIME_DATA_DIR` |
| Backups automáticos | `$XDG_DATA_HOME/arquivo-prime/backups/` | `%APPDATA%\ArquivoPrime\data\backups\` | `ARQUIVO_PRIME_DATA_DIR/backups` |
| `catalogo.db` (reconstruível) | `$XDG_DATA_HOME/arquivo-prime/catalogo.db` | `%LOCALAPPDATA%\ArquivoPrime\catalogo.db` | `ARQUIVO_PRIME_CATALOG_DIR` |
| `cache.db` (descartável) | `$XDG_CACHE_HOME/arquivo-prime/cache.db`<br/>(`~/.cache/arquivo-prime/`) | `%LOCALAPPDATA%\ArquivoPrime\cache\cache.db` | `ARQUIVO_PRIME_CACHE_DIR` |
| `config.toml` / prefs | `$XDG_CONFIG_HOME/arquivo-prime/`<br/>(`~/.config/arquivo-prime/`) | `%APPDATA%\ArquivoPrime\config\` | `ARQUIVO_PRIME_CONFIG_DIR` |

*(Observação multiplataforma no Windows: garantir permissões NTFS normais do usuário, evitar bloqueios de arquivo do SQLite ativando `WAL` mode com `busy_timeout`, e usar caminhos UTF-8 seguros com `PathBuf` — nunca concatenação com `/` ou `\`.)*

---

## 4. Propagação Reativa de Estado (Sistema Único Integrado)

Quando o usuário altera qualquer item do inventário (adiciona uma peça da Mag Prime, consome 2 `Lith C15`, marca um Warframe como masterizado ou adiciona um objetivo na Lista de Desejos):

1. `InventoryService` grava a alteração em transação única em `usuario.db` e registra o evento de domínio `InventoryChanged`.
2. O backend invalida/recomputa o snapshot de visão do jogador (`PlayerDerivedState`) ou retorna os **resumos atualizados** no payload de resposta / canal SSE (`GET /api/eventos`):
   - **Coleção:** recalcula progresso (`X/Y` peças, conjuntos concluídos);
   - **Relíquias:** atualiza contagens por refinamento e compatibilidade com Fissuras ativas;
   - **Forja & Maestria:** recalcula quais itens ficaram `"Prontos para construir"` e quais faltam 1 peça;
   - **Planejador de Farm:** deduz imediatamente peças já obtidas e ajusta a lista de relíquias/missões recomendadas no Mapa Estelar;
   - **Economia:** separa automaticamente `qtd_reservada = soma(necessário em wishlist/coleção não concluída)` de `qtd_excedente_venda = max(0, qtd_total - qtd_reservada)` e recalcula o potencial em Platina e Ducats.

---

## 5. Protocolo de Migração Segura (`localStorage` → `usuario.db`)

Para garantir **zero perda de dados** na transição da Etapa 1 atual para o servidor Rust:

1. **Mesma origem HTTP obrigatória:** o servidor Rust sobe na mesma origem (`http://localhost:8080`) onde o usuário utilizou o Arquivo Prime em Java, garantindo acesso ao mesmo `localStorage`.
2. **Detecção não destrutiva:** ao abrir o frontend, caso existam dados em `arquivo-prime.inventario.v1` ou `arquivo-prime.pecas-adquiridas.v1` e a migração para o SQLite ainda não tenha sido confirmada para aquele perfil (`migrated_hash`), a interface entra no fluxo assistido de migração.
3. **Backup prévio obrigatório:** o payload bruto extraído do `localStorage` é enviado a `POST /api/inventario/migrar-navegador`, que **primeiro salva uma cópia intacta** em `backups/pre-migracao-localstorage-<timestamp>.json` + snapshot de `usuario.db` (se já existir conteúdo prévio).
4. **Validação antes/depois em transação:**
   - Conta itens de entrada (`total_pecas_entrada`, `soma_quantidades_pecas`, `total_reliquias_entrada`, `soma_quantidades_reliquias`);
   - Mapeia IDs legados → IDs canônicos (itens sem correspondência vão para `unmapped_archive`, nunca descartados silenciosamente);
   - Executa `INSERT OR IGNORE / upsert` idempotente dentro de uma transação SQLite;
   - Reconta o gravado em `usuario.db` e compara com os totais de entrada. Se houver discrepância, faz **rollback** completo.
5. **Prevenção de duplicação:** cada migração gera um `migration_fingerprint` (SHA-256 do payload). Reenviar o mesmo payload retorna `already_migrated: true` sem somar quantidades duas vezes.
6. **Confirmação para limpar o navegador:** o `localStorage` antigo **permanece intocado** após migrar. Apenas se o usuário clicar explicitamente em `"Remover cópia antiga do navegador"` (após ver os totais migrados e testar a tela) a chave é limpa.

---

## 6. Contratos Internos entre Módulos (Resumo de Portas)

- **`CatalogQueryPort`:** busca canônica FTS5, detalhes por `canonical_id`, árvore de receitas, cards de mod (`ExportUpgrades`), drop tables por nó/inimigo/relíquia.
- **`UserProgressPort`:** estoque por `(canonical_id, variant)`, flags de conclusão/maestria, wishlist com prioridades, overrides cosméticos do mapa, histórico de ações do editor e configurações.
- **`CachePort`:** `get_fresh_or_stale(namespace, key) -> CachedValue { data, fetched_at, is_stale }`, `put_with_ttl(...)`. Nunca falha fatalmente por erro de rede — retorna valor antigo sinalizado (`stale: true`) quando a fonte externa está offline.
- **`MarketAdapter` / `WikiAdapter` / `WorldStateAdapter`:** cada integração externa converte sua resposta proprietária para structs internas tipadas do `core`.

---

## 7. Compatibilidade Local → Web Hospedada → Desktop (Tauri)

Conforme definição **Web-first** do questionário (`2026-12-02`), a mesma base (`core` + `server` + frontend web) opera em três modos sem reescrever regras de domínio:

| Modo de Execução | Onde roda o backend Rust | Onde ficam `catalogo.db` e `cache.db` | Onde fica o progresso/inventário pessoal |
| --- | --- | --- | --- |
| **1. Site Local (Atual / Fases 1–4)** | Servidor Rust em `127.0.0.1:8080` na máquina do jogador | Disco local (XDG no Linux / LocalAppData no Windows) | `usuario.db` local (com exportação/importação JSON portável) |
| **2. Web Hospedado (Amigos / Clã)** | Servidor Rust em VPS/container servindo estáticos + API de catálogo/preços | No servidor hospedado (compartilhado em leitura para todos os visitantes) | **No navegador de cada jogador** (`localStorage` / `IndexedDB` + export/import JSON, ou contas leves opcionais depois), mantendo a experiência funcional sem exigir instalação externa |
| **3. App Desktop Futuro (Tauri)** | Mesmo `core` Rust compilado no binário nativo (`AppImage` / `.msi`) | Diretório padrão do usuário | `usuario.db` local com backups automáticos + sync manual por arquivo JSON |

> **Regra de ouro de implementação:** o frontend nunca pode assumir que o servidor tem um único usuário dono do inventário quando rodando no modo Web Hospedado; toda tela do jogador deve consumir uma interface de armazenamento abstrata (API local `usuario.db` no modo local/desktop ou armazenamento por sessão/navegador no modo público).

---

## 8. Decisões Técnicas Abertas para Auditoria (Fase 0)

Não fixamos escolhas prematuras onde há trade-offs relevantes. Registraremos o critério e validaremos empiricamente na Fase 0:

| Decisão | Alternativas | Riscos / Impacto | Critério de Escolha na Fase 0 |
| --- | --- | --- | --- |
| **Driver SQLite em Rust** | **A)** `sqlx` (async, compile-time checks)<br/>**B)** `rusqlite` + pool (`r2d2`/`deadpool`) + `spawn_blocking` | `sqlx` facilita async em `Axum`, mas `rusqlite` com `bundled` facilita compilação cruzada **Windows + Linux** sem `libsqlite3` do sistema | Testar build Windows/Linux (ou cross/feature check) com `sqlite3` embutido, facilidade de `FTS5` e migrations |
| **Organização do Frontend** | **A)** ESM nativo sem build step (como hoje)<br/>**B)** TypeScript + Vite gerando estáticos para `server/` e `Tauri` | ESM nativo é zero-build e transparente; TypeScript + Vite ajuda tipagem em 17 telas, mas adiciona Node ao pipeline | Avaliar na Fase 0 se ESM modular + JSDoc + testes Node/Playwright mantém simplicidade sem sacrificar qualidade |
| **Comunicação futura Tauri** | **A)** Sidecar / servidor loopback local embutido<br/>**B)** Comandos nativos Tauri (`#[tauri::command]`) chamando `core` | `commands` elimina porta TCP aberta no desktop; HTTP local funciona igual no browser | Projetar DTOs idênticos em JSON no `core` para que um wrapper fino exponha tanto rotas `Axum` quanto `tauri::command` |
| **Tempo médio de missão (Planejador)** | **A)** Heurística padrão por modo + tabela curada por nó editável pelo usuário | Sem duração aproximada não há cálculo de `/hora` | Validar cobertura dos ~249 nós e permitir sobrescrita manual salva em `usuario.db` |
