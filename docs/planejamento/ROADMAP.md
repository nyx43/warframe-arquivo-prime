# ROADMAP — Plano de Fases, Dependências e Critérios de Aprovação

> **Regras de processo aprovadas no Questionário (`2026-12-02`):**
> - Entregas pequenas e frequentes em **PT-BR**, com rigor alto de testes unitários, paridade e verificação visual em navegador;
> - Manter o servidor Java funcionando intacto até o backend Rust atingir **100% de paridade** nos testes;
> - **Commit e push automáticos em `origin/main` ao fechar cada entrega validada**;
> - Estratégia **Web-first**: local no navegador → v1.0/v1.1 → hospedagem web para amigos/clã → app desktop Tauri (Windows/Linux) e recursos de "Mais tarde".

---

## 1. Visão Geral das Fases

```mermaid
flowchart TD
    B0["Bloco 0: Higiene da Base Atual<br/>(Clique voo, Link Mapa 3D, Inimigos, Path CLI)"] --> F0["Fase 0: Auditoria e Preparação<br/>(Sem alterar app atual)"]
    F0 --> F1["Fase 1: Migração para Rust + SQLite<br/>(Paridade 100% + Modo Local/Web)"]
    F1 --> F2["Fase 2: Motor de Dados & Enciclopédia<br/>(IDs Canônicos, i18n, Wiki, Hover Cards)"]
    F2 --> F3["Fase 3: Núcleo v1.0<br/>(Mapa Estelar 3D, Inventário Completo, Set Manager, Relic Planner & Simulador)"]
    F3 --> V1["MARCO v1.0: Essenciais Fechados<br/>(Local-first Web)"]
    V1 --> F4["Fase 4 (v1.1 — Importantes)<br/>(Market v2 + Ducanator + Coleção/Venda + Baro + Cartas Mod + Mastery + Recomendador de Builds)"]
    F4 --> F5["Fase 5: Hospedagem Web<br/>(Acesso para Amigos / Clã sem Instalação)"]
    F5 --> F6["Fase 6 (Pós-v1.1 / Mais tarde + Tauri)<br/>(Mundo ao Vivo, Forja, Editor Mapa, Rivens, Trade Log, Tauri Windows/Linux, Estudos OCR/EE.log)"]
```

---

## 2. Detalhamento por Fase e Gates Obrigatórios

Nenhuma fase é considerada concluída apenas porque "compila". Cada fase possui um **Gate de Aprovação** que exige evidência executável antes de avançar.

### Bloco 0 — Higiene Imediata da Base Atual *(Concluído na Entrega 1)*
- **Entregas:** Correção do bug de clique durante voo de retorno no Mapa Estelar (Saturno→Urano), link direto do botão `"Mapa Estelar"` na página principal para `/mapa-estelar-beta/index.html` com retorno ao catálogo, aviso honesto na aba `Inimigos` e remoção do path absoluto hardcoded em `gerar_mapa_estelar.py` (substituído por `--acervo` / `WARFRAME_ASSETS_DIR`).

---

### Fase 0 — Auditoria Técnica e Preparação *(Concluída — ver [FASE-0-AUDITORIA.md](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/docs/planejamento/FASE-0-AUDITORIA.md))*
- **Objetivo:** Documentar 100% do estado atual, medir desempenho baseline do Java e construir a régua objetiva de testes que validará o Rust.
- **Entregas concluídas (`2026-12-02`):**
  - Auditoria das 25 classes Java (`1.001` linhas), endpoints HTTP (`/api/catalogo`, `/api/warframes`, `/api/pecas`, `/api/reliquias`, `/api/recompensas`), contratos JSON, `ProblemDetail` `400/404/409` e fluxos JS atuais;
  - Benchmarks reais Java + H2 (`62,39 MB` JAR, boot `3,2–3,9 s`, `VmRSS` `313–378 MB`);
  - Auditoria empírica + fixtures offline (`tests/fixtures/`) de `PublicExport` (`ExportUpgrades` com 1.603 entradas), `Wiki API`, `warframe.market` v2 (`gameRef` mapeável 1:1 com `uniqueName`) e `WorldState`;
  - Definição técnica fechada de crates Rust (`axum` + `rusqlite` `bundled` + `reqwest` + `directories`);
  - Suíte automatizada de paridade ([paridade.test.mjs](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/tests/paridade/paridade.test.mjs)) aprovada (`3/3`) contra Java + backup H2 realizado.
- **Gate Fase 0:** Aprovado.

---

### Fase 1 — Migração Isolada para Rust (`Axum` + 3 SQLite) *(Concluída — ver [FASE-1-MIGRACAO-RUST.md](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/docs/planejamento/FASE-1-MIGRACAO-RUST.md))*
- **Objetivo:** Substituir o backend Java pelo backend Rust **mantendo `warframe-api/` intacto até atingir 100% de paridade nos testes**, já estruturado para rodar local e depois hospedado na web.
- **Entregas concluídas (`2026-12-02`):**
  - Instalação do toolchain Rust (`rustc 1.100.1`, `cargo 1.100.1`) e criação de `arquivo-prime-rs/` (`crates/core` + `crates/server` + `iniciar-rust.sh`);
  - Inicialização dos 3 bancos SQLite locais (`usuario.db`, `catalogo.db`, `cache.db`) com resolução nativa XDG/Windows, WAL e até 10 backups rotacionados + backup pré-migração;
  - Paridade total de rotas HTTP (`/`, `/api/catalogo`, `/api/warframes`, `/api/pecas`, `/api/reliquias`, `/api/recompensas`, `/mapa-estelar-beta/*`) + `BIND_ADDR`/`PORT`/`CORS_ORIGIN`;
  - Endpoints `/api/saude`, `/api/inventario`, `/api/inventario/exportar`, `/api/inventario/importar`, `/api/inventario/migrar-navegador` (idempotente) e `/api/config`;
  - Comparativo real Java vs. Rust (`62,39 MB` → `7,36 MB`; cold-start `3.247–3.921 ms` → `17,31–40,43 ms`; `VmRSS` `313,69–377,68 MB` → `8,09–9,84 MB`).
- **Gate Fase 1:** Aprovado (`cargo clippy -D warnings`, `14/14` testes Rust, `paridade.test.mjs` `3/3` em modos `415` e `503`, `fase1-migracao.test.mjs` `5/5`, reinício preservando dados em `usuario.db`, `inventario.test.mjs` `6/6` e Brave headless sem erros).

---

### Fase 2 — Motor de Dados, i18n PT-BR/EN e Enciclopédia / Wiki *(Concluída — ver [FASE-2-MOTOR-DADOS-WIKI.md](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/docs/planejamento/FASE-2-MOTOR-DADOS-WIKI.md))*
- **Objetivo:** Construir o núcleo canônico bilíngue e a enciclopédia integrada com busca global.
- **Entregas concluídas (`2026-12-02`):**
  - Migração `002_canonical_catalog_fts5` em `catalogo.db` (`canonical_items`, `item_external_ids`, `item_translations`, `items_fts` com `unicode61 remove_diacritics 2`, `recipes`, `recipe_ingredients`, `relic_rewards`, `item_drop_sources`), importador local + `PublicExport` (`lzma-rs` + sanitizador JSON) + mapeador `warframe.market` v2 (`gameRef`);
  - Endpoints `/api/enciclopedia/{status,busca,itens,itens/{id},hover/{id},sincronizar}` com auto-seed não-bloqueante no startup (`17,61–37,5 ms` cold-start, `11,99 MB` binário, `36,73–37,64 MB` `VmRSS`, `2.523` itens indexados) e estáticos em `/enciclopedia/`;
  - Interface `/enciclopedia/` em HTML/CSS/ESM puro (Tema Escuro *Obsidian & Orokin* + Tema Claro *Orokin Ivory*, seletores independentes de idioma UI/Itens `PT-BR`/`EN`, atalhos `/` e `Ctrl+K`, Hover Cards, Carta de Mod 5:7 interativa com slider de rank, árvore de receitas, drops com link para o Mapa Estelar e atribuição `CC BY-SA 3.0`).
- **Gate Fase 2:** Aprovado (`cargo clippy -D warnings` 0 warnings, `22/22` testes Rust, `paridade.test.mjs` `3/3`, `fase1-migracao.test.mjs` `5/5`, `fase2-enciclopedia.test.mjs` `8/8`, `inventario.test.mjs` `6/6`, invariante byte-a-byte de `usuario.db` na troca de idioma e Brave headless desktop Dark/Light + mobile `390×844` com `0` erros).

---

### Fase 3 — Núcleo v1.0: Mapa Estelar 3D Unificado, Inventário Completo, Set Manager e Relic Planner/Simulador *(MARCO v1.0)*
- **Objetivo:** Entregar os **6 pilares essenciais** votados para a **v1.0** no navegador local.
- **Entregas:**
  - **Dashboard** com resumo de progresso e atalho em destaque para o Mapa Estelar;
  - **Mapa Estelar 3D Unificado:** modo integrado + imersivo, infraestrutura das **7 camadas** (farm eficiente, relíquias dropadas, recursos, conclusão de nós, Steel Path, wishlist — com camada de Fissuras conectada na etapa de Mundo ao Vivo), retratos de inimigos + drops na ficha, clique em recompensa levando à ficha do item;
  - **Inventário Completo:** quantidade exata de peças/diagramas, relíquias nos 4 refinamentos, Mods com **quantidade + rank**, separação de **itens masterizados**, colagem de lista em texto em lote, import/export JSON e cliques `+1/-1`;
  - **Set Manager:** identificação automática de sets Prime completos vs. peças avulsas;
  - **Relic Planner + Simulador de Relíquias:** eficiência por hora + AABC cruzado com estoque + simulador de esquadrão 1–4 × missões × meta 95%.
- **Gate v1.0:** Suíte E2E (desktop + mobile 390×844) e testes matemáticos do Planejador/Simulador e Set Manager passando 100%.

---

### Fase 4 (v1.1 — Importantes) — Economia, Cartas de Mod, Maestria e Recomendador de Builds
- **Objetivo:** Entregar todo o bloco classificado como **Importante** no questionário.
- **Entregas:**
  - **Economia:** cliente `warframe.market` API v2 (+ referências complementares se aplicável) com rate limit ($\le 3$ req/s) e `cache.db`, exibindo **menor preço + mediana 48h**, **Ducanator (`Plat/Ducat`)**, **Baro Ki'Teer** e separação configurável **Coleção vs. Excedente para Venda**;
  - **Cartas Completas de Mod:** réplica visual estilo in-game (moldura por raridade, dreno, polaridade, slider de rank e prefixo `Mod ·` em tabelas mistas);
  - **Mastery Helper:** pontuação de MR e sugestão de itens mais fáceis/próximos de conseguir;
  - **Construtor & Recomendador de Builds pelo Inventário:** cria builds para armas/Warframes usando os Mods no seu inventário (respeitando ranks) e sugere farm no Mapa Estelar para Mods fáceis de pegar que trazem grande melhoria.
- **Gate v1.1:** Simulação de `429`/timeout offline provando resiliência de mercado; validação unitária das fórmulas de Build/Recomendador e Ducanator.

---

### Fase 5 — Hospedagem Web (Amigos / Clã)
- **Objetivo:** Publicar a plataforma na web sem exigir instalação externa para você ou amigos/clã.
- **Entregas:**
  - Modo de execução pública/web do servidor Rust (servindo catálogo/economia em cache compartilhado) com persistência pessoal segura no navegador do visitante (`localStorage`/IndexedDB + import/export JSON portável);
  - Hardening de servidor público (CORS, cache headers, rate limit por cliente e proteção contra abuso nas consultas ao `warframe.market`).

---

### Fase 6 (Pós-v1.1 / v2+) — Recursos "Mais Tarde" e App Desktop Tauri
- **Objetivo:** Expandir com o pacote de longo prazo e empacotamento desktop Windows + Linux.
- **Entregas:**
  - **Mundo ao Vivo completo:** Fissuras ativas (Normal + Steel Path) filtradas pelo seu estoque, Ciclos de Mundo Aberto, Sortie, Archon Hunt, Invasões e Nightwave conectados ao Mapa Estelar;
  - **Forja / Foundry Helper** (prontos p/ construir, falta 1 peça, timers manuais e controle futuro de recursos básicos), **Editor Visual do Mapa Estelar** (drag + ajuste numérico + export JSON), **Riven Grader / organizador** e **Trade Log / estatísticas**;
  - **App Desktop Tauri v2** (AppImage/`.deb` no Linux e `.msi`/`.exe` no Windows) + notificações opcionais;
  - **Estudos e opcionais:** leitura passiva opcional de `EE.log`, ordens 1-clique autenticadas no `warframe.market` e estudo prévio técnico/ToS para **Overlay OCR externo**.
