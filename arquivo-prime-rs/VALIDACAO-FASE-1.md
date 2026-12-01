# Validação da Fase 1

A validação foi executada em 1 de dezembro de 2026 no Debian 13 x86-64, com Java 17.0.21.1, Spring Boot 3.5.16, H2 2.3.232, Rust 1.100.1 e Chromium 156. As suítes usaram bases temporárias. Os comandos para reprodução estão no [README](README.md).

| Verificação | Resultado |
| --- | --- |
| `cargo fmt --all`, `cargo clippy --locked --workspace --all-targets -- -D warnings` e build de release | Formatação aplicada, Clippy sem avisos e build concluído |
| `cargo test --locked --workspace` | 2 testes de domínio passaram |
| `node --test warframe-api/src/test/js/inventario.test.mjs` | 6 testes passaram |
| `mvn -B -C -ntp -o package` | JAR empacotado para a execução da suíte de paridade |
| `tests/validar_fase1.py` | Java e Rust responderam conforme os contratos testados para os quatro recursos, seus vínculos, filtros, ordenação e erros `400`, `404` e `409`. Página inicial, catálogo e arquivos do Mapa Beta comparados por conteúdo |
| Migrações e persistência SQLite | A atualização do schema de usuário v1 preservou os dados. Os três arquivos passaram na verificação de integridade. Inventário, configurações e catálogo reapareceram após reinício |
| Migração de inventário e backups | Migração v1 e legado, dois reenvios do mesmo payload, IDs sem correspondência e backup bruto verificados. Importação levou rollback com falha de escrita. Restauração de base saudável e corrompida verificada, com preservação dos bytes corrompidos |
| Cadastros legados | Exportação de H2 e importação no Rust preservaram IDs e relações. Reexecução idempotente e conflito com rollback verificados |
| Atualização do catálogo | Importador subprocesso validado com fixture. JSON truncado manteve o catálogo anterior, atualização válida persistiu e o modo offline recusou atualização |
| `tests/navegador.py` | Chromium com origens externas bloqueadas. Verificados o estoque migrado, gravação, recarga, remoção confirmada da cópia, navegação nos dois mapas, abertura da Terra com nós de missão e a coleção sem overflow em 390 px |

A rota `/mapa-estelar-beta/` também abre diretamente no Rust. No Java de referência, o HTML do mapa é acessado por `/mapa-estelar-beta/index.html`. O CSS, os recursos do mapa e as classes Java foram preservados. A interface compartilhada ganhou o cliente de inventário, com armazenamento no navegador ao usar o Java.

## Benchmark

Cinco processos novos por backend, alternando Java e Rust. Cada execução começou com bases vazias. O tempo inclui a inicialização e a primeira resposta completa de `GET /api/catalogo`, com sondagem a cada 25 ms. O RSS foi lido em `/proc` logo após essa resposta. Não foi feito descarte do cache de disco do sistema.

| Métrica | Java + H2 | Rust + SQLite |
| --- | ---: | ---: |
| Inicialização, mediana | 4.667,52 ms | 29,79 ms |
| RSS, mediana | 330,52 MiB | 9,70 MiB |
| Artefato medido | 62,15 MiB (JAR) | 7,47 MiB (binário release) |
| Estáticos separados | Incluídos no JAR | 8,42 MiB |
| Artefato e estáticos | 62,15 MiB | 15,89 MiB |

O JAR inclui as dependências e requer Java instalado. Os números excluem o JDK e os arquivos SQLite/H2 criados em execução.

| Amostra | Java ms | Java KiB | Rust ms | Rust KiB |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 4.699,81 | 331.328 | 53,77 | 9.968 |
| 2 | 4.667,52 | 327.284 | 29,79 | 9.936 |
| 3 | 4.467,11 | 354.912 | 53,59 | 9.936 |
| 4 | 4.670,54 | 350.416 | 28,00 | 10.040 |
| 5 | 3.988,88 | 338.456 | 27,54 | 9.908 |

## Revisão da Fase 1

As fontes `content.warframe.com`, `www.warframe.com` e `api.warframe.com` retornaram HTTP `403` nesta instância. A atualização com fontes ao vivo continua sem validação. A leitura MySQL do exportador e a execução nativa em Windows também aguardam validação em ambientes correspondentes. A revisão do gate e a decisão de aposentar o Java ficam para o mantenedor. A Fase 2 permanece no roadmap.
