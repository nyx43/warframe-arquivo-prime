# Arquivo Prime em Rust

Servidor Axum da [Fase 1](../docs/planejamento/ROADMAP.md). O crate `core` valida as quantidades, preserva os quatro refinamentos e concilia inventários. O servidor contém os adaptadores HTTP e SQLite. Os dois backends servem a interface e o Mapa Estelar do mesmo diretório de estáticos.

## Executar

Use Rust estável (testado com 1.100.1), Cargo e um compilador C para o SQLite embutido. A partir da raiz do repositório:

```sh
cargo run --locked --manifest-path arquivo-prime-rs/Cargo.toml
```

O servidor escuta em `127.0.0.1:8080`. Abra pela origem usada no Java, normalmente `http://localhost:8080`. O navegador mantém `localhost` e `127.0.0.1` em origens distintas. Para rodar em paralelo, use `PORT=3000` (PowerShell: `$env:PORT = '3000'`). Para distribuir o executável compilado, leve a pasta `warframe-api/src/main/resources/static` e aponte `ARQUIVO_PRIME_WEB_DIR` para ela.

| Banco | Conteúdo | Diretório configurável |
| --- | --- | --- |
| `usuario.db` | Cadastros manuais, inventário, itens sem correspondência, preferências e histórico de migração | `ARQUIVO_PRIME_DATA_DIR` |
| `catalogo.db` | Última versão validada do catálogo. Pode ser reconstruído a partir da cópia incluída no binário | `ARQUIVO_PRIME_CATALOG_DIR` |
| `cache.db` | Schema de cache HTTP com chaves por fonte, ETag e expiração. Os clientes de Wiki, mercado e WorldState são de fases posteriores | `ARQUIVO_PRIME_CACHE_DIR` |

No Linux os diretórios seguem XDG, com `~/.local/share/arquivo-prime` para dados e `~/.cache/arquivo-prime` para cache. No Windows o banco do usuário vai para `%APPDATA%\ArquivoPrime\data`, e catálogo e cache para `%LOCALAPPDATA%\ArquivoPrime` e seu subdiretório `cache`. O diretório `backups/` fica junto a `usuario.db`. Cada banco tem sua sequência de migrações via `PRAGMA user_version`.

## Catálogo, mapa e cadastros

A página inicial, o mapa experimental em `/mapa-estelar-beta/` e `GET /api/catalogo` funcionam com a cópia local. Os quatro recursos CRUD seguem os contratos do [Java](../warframe-api/README.md). As referências do CRUD são verificadas em transação e na própria base. O percentual da recompensa é guardado em centésimos inteiros.

Para atualizar o catálogo pela interface, instale as [dependências Python](../warframe-api/scripts/requirements.txt) e configure `WARFRAME_CATALOGO_ARQUIVO` com o JSON inicial e `WARFRAME_CATALOGO_SCRIPT` com o caminho de `atualizar_catalogo.py`. O arquivo inicial serve de semente para um catálogo ainda indisponível. A atualização usa staging e grava a nova versão em `catalogo.db` somente após validar o JSON. Se o importador falhar, o snapshot anterior continua disponível. O modo offline em `/api/config` impede iniciar a atualização.

## Inventário, importação e preferências

| Método e rota | Operação |
| --- | --- |
| `GET /api/inventario` | Lê inventário, totais, revisão atual e impressões digitais das migrações do navegador |
| `PUT /api/inventario` | Recebe `{"revisao":0,"inventario":{"pecas":{},"itensConcluidos":[],"reliquias":{}}}`. Uma revisão antiga retorna `409` |
| `POST /api/inventario/migrar-navegador` | Recebe um objeto contendo as chaves originais do `localStorage`, com os valores brutos em texto |
| `GET /api/inventario/exportar` | Exporta JSON v1 do inventário. Com `?versao=2`, inclui o estado suportado da coleção, IDs canônicos, itens sem correspondência e preferências |
| `POST /api/inventario/importar` | Recebe `{"inventario":{...}}` para prévia. Reenvie com `"confirmar_revisao": <revisão da prévia>` para substituir após o backup |
| `GET /api/config` e `PUT /api/config` | Lê ou substitui preferências `uiLang`, `itemLang`, `theme`, `reducedMotion` e `offline`. O PUT inicializa os campos omitidos com os padrões |

Ao aceitar a migração no navegador, o Rust grava a cópia bruta e um snapshot, preserva IDs sem correspondência e confere o estoque gravado antes do commit. Uma nova tentativa com a mesma impressão SHA-256 retorna a confirmação anterior sem somar estoques. Quando já há dados no SQLite, a conciliação retém a maior quantidade por peça e por refinamento e une os itens concluídos. O inventário v1 tem precedência sobre a chave antiga quando as duas estão presentes. As duas são mantidas na cópia bruta. A opção **Remover cópia antiga do navegador** fica no diálogo de importação e exportação após a verificação, e pede confirmação.

## Importar os cadastros existentes do Java

Compile o JAR com Maven e JDK 17. Feche a instância Java antes de ler um arquivo H2 em uso. Na raiz do repositório:

```sh
python3 arquivo-prime-rs/tools/exportar_java.py cadastros-java.json
cargo run --locked --manifest-path arquivo-prime-rs/Cargo.toml -- importar-java cadastros-java.json
```

O exportador usa os drivers do JAR e uma transação de leitura. Defina `JAVA_BIN` se o JDK não estiver no PATH. O padrão é o H2 em `warframe-api/dados`. Para MySQL, forneça `DB_URL`, `DB_USER` e `DB_PASSWORD` no ambiente, como no backend Java. O Rust deve estar fechado durante a importação. A importação preserva IDs e relações, cria um snapshot e reverte tudo se um ID, chave única ou referência entrar em conflito. Repetir o mesmo arquivo é idempotente. O arquivo JSON contém os cadastros locais e deve ser tratado como backup.

## Backup e restauração

Feche o Rust e use as mesmas variáveis de diretório da execução normal:

```sh
cargo run --locked --manifest-path arquivo-prime-rs/Cargo.toml -- backup
cargo run --locked --manifest-path arquivo-prime-rs/Cargo.toml -- restore /caminho/do/backup.sqlite
```

O servidor cria cópias antes de atualizações do schema de usuário, importações e restaurações. A restauração valida o backup antes de substituir a base e salva o estado atual. Uma base ilegível fica preservada para recuperação em `backups/corrompido-*/`. São retidos os 10 snapshots SQLite mais recentes, além das cópias brutas de migração e importação.

## Reproduzir os testes

A partir da raiz, com o JAR Java compilado e Python 3:

```sh
cargo fmt --all --check --manifest-path arquivo-prime-rs/Cargo.toml
cargo clippy --locked --manifest-path arquivo-prime-rs/Cargo.toml --workspace --all-targets -- -D warnings
cargo test --locked --manifest-path arquivo-prime-rs/Cargo.toml --workspace
cargo build --locked --release --manifest-path arquivo-prime-rs/Cargo.toml
node --test warframe-api/src/test/js/inventario.test.mjs
python3 arquivo-prime-rs/tests/validar_fase1.py arquivo-prime-rs/target/release/arquivo-prime-server
python3 arquivo-prime-rs/tests/navegador.py arquivo-prime-rs/target/release/arquivo-prime-server
python3 arquivo-prime-rs/tests/benchmark.py arquivo-prime-rs/target/release/arquivo-prime-server
```

O teste de navegador usa Playwright para Python e Chromium. Defina `CHROMIUM` com o executável quando necessário. O benchmark de RSS usa `/proc` no Linux. As suítes sobem processos em portas locais livres e usam bases temporárias.
