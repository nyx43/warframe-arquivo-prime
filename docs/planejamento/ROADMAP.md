# ROADMAP — Plano de Fases, Dependências e Critérios de Aprovação

---

## 1. Visão Geral das Fases

```mermaid
flowchart TD
    F0["Fase 0: Auditoria e Preparação<br/>(Sem alterar app atual)"] --> F1["Fase 1: Migração para Rust + 3 SQLite<br/>(Paridade total + Migração segura)"]
    F1 --> F2["Fase 2: Motor de Dados<br/>(IDs Canônicos, i18n, Catálogo, Busca)"]
    F2 --> F3["Fase 3: Mapa Estelar & Cartas<br/>(Editor Visual, Camadas, Tema, Mods, Inimigos)"]
    F3 --> F4["Fase 4: Planejador de Farm & Simulador<br/>(Eficiência/h, Multi-objetivos, Fissuras planejadas)"]
    F2 --> F5["Fase 5: Economia Warframe.market v2<br/>(Mediana, Venda rápida, Sets, Plat/Ducat)"]
    F2 --> F6["Fase 6: Mundo em Tempo Real<br/>(WorldState, Fissuras compatíveis, Baro, Ciclos)"]
    F2 --> F7["Fase 7: Enciclopédia, Maestria & Forja<br/>(Itens base, MR, Árvore de Receita, Wiki)"]
    F4 --> V1["MARCO v1.0: Web App Completo<br/>(Windows + Linux)"]
    F5 --> V1
    F6 --> V1
    F7 --> V1
    V1 --> F8["Fase 8 (Pós-1.0): Desktop Tauri<br/>+ Histórico, Sindicatos, Builds, Estudo OCR"]
```

---

## 2. Detalhamento por Fase e Gates Obrigatórios

Nenhuma fase é considerada concluída apenas porque "compila". Cada fase possui um **Gate de Aprovação** que exige evidência executável e sua revisão explícita antes de avançar.

### Fase 0 — Auditoria Técnica e Preparação *(Início após aprovação deste planejamento)*
- **Objetivo:** Documentar 100% do estado atual, medir desempenho baseline do Java e construir a régua objetiva de testes que validará o Rust.
- **Entregas:**
  - Auditoria das 25 classes Java (`1.001` linhas), todos os endpoints HTTP, contratos JSON, erros `409/400/404` e fluxos JS atuais (`arquivo-prime.js`, `inventario.js`, `mapa-estelar-beta/`);
  - Medição real do Java + H2 em execução: tempo até primeira resposta `200 OK`, consumo de RAM (RSS) com catálogo carregado e tamanho do pacote;
  - Auditoria de viabilidade das integrações externas: validação empírica de `ExportUpgrades` (campos de Mods/ranks), `wiki.warframe.com/api.php` (imagens e infoboxes de inimigos), `api.warframe.market/v2` (respostas reais + slug mapping) e `worldState.php`;
  - Escolha fundamentada de crates pendentes (`sqlx` vs `rusqlite`, `reqwest`, `serde`, estratégia de build do frontend sem Node pesado se desnecessário);
  - Suíte automatizada de **testes de paridade e contratos** rodando contra o servidor Java atual + backup completo da base antes de qualquer instalação.
- **Gate Fase 0:** Todos os contratos documentados, benchmarks reais anotados e suíte de paridade passando 100% contra o Java.

---

### Fase 1 — Migração Isolada para Rust (`Axum` + 3 SQLite)
- **Objetivo:** Substituir os 1.001 linhas de Java pelo backend Rust **mantendo `warframe-api/` intacto** até aprovação e **sem mudanças visuais relevantes**.
- **Entregas:**
  - Instalação do toolchain Rust (`rustup`, `cargo`, `rustc`) e criação de `arquivo-prime-rs/` (`crates/core` + `crates/server`);
  - Inicialização dos 3 bancos SQLite em diretórios XDG (Linux) e AppData/LocalAppData (Windows): `usuario.db`, `catalogo.db`, `cache.db`, com sistema de backups rotacionados;
  - Paridade de rotas HTTP (`/`, `/api/catalogo`, `/api/warframes`, `/api/pecas`, `/api/reliquias`, `/api/recompensas`, `/mapa-estelar-beta/*`);
  - Novos endpoints `/api/inventario`, `/api/inventario/exportar`, `/api/inventario/importar` e `/api/config`;
  - Protocolo de **migração segura do `localStorage`** mantendo origem `http://localhost:8080`: backup prévio em JSON/arquivo, importação transacional atômica, verificação de totais antes/depois, idempotência e preservação do `localStorage` até confirmação explícita do usuário;
  - Comparativo real de RAM, tamanho e startup entre Java vs. Rust.
- **Gate Fase 1:** Suíte de paridade da Fase 0 passando 100% contra Rust; testes de integração SQLite, migração repetida, restauração de backup e persistência após reinício aprovados sem perda de dados.

---

### Fase 2 — Motor de Dados, IDs Canônicos e i18n
- **Objetivo:** Construir a espinha dorsal semântica que impede inconsistência entre fontes e idiomas.
- **Entregas:**
  - Modelo completo de `canonical_items`, `item_external_ids` e `item_translations` dentro de `catalogo.db`;
  - Importador/construtor atômico do catálogo unificando `PublicExport` (`EN` + `PT-BR` + estrutura aberta para outros idiomas), `ExportRecipes`, `ExportUpgrades` (Mods/Arcanes) e Drop Tables oficiais;
  - Índice de **Busca Global** (`SQLite FTS5`) por todos os tipos de itens, inimigos e nós do mapa;
  - Painel de **Configurações** com seletores independentes de **Idioma da Interface**, **Idioma dos Itens/Nomes** e **Tema Claro/Escuro**;
  - Fixtures offline locais para todas as integrações.
- **Gate Fase 2:** 0 colisões/duplicidades de ID canônico nos dados importados; troca de idioma altera visualização sem alterar 1 byte dos IDs salvos em `usuario.db`; busca global respondendo offline.

---

### Fase 3 — Mapa Estelar Completo, Editor Visual, Cartas de Mod e Retratos
- **Objetivo:** Consolidar o visual definitivo da plataforma centrada no Mapa Estelar + resolver os feedbacks visuais já anotados.
- **Entregas:**
  - Unificação definitiva de **Design System** (Tema Escuro padrão + Tema Claro) em todo o app;
  - Mapa Estelar operando em **Modo Integrado** (com sidebar) e **Modo Imersivo** (tela inteira);
  - Painéis recolhíveis, legenda visual permanente, correção de enquadramento/zoom/hitboxes em todos os 19 planetas e toque/teclado em mobile;
  - **6 Camadas independentes** na infraestrutura do mapa (camada de Fissuras/Eventos conectada na Fase 6 e Objetivos conectada na Fase 4);
  - **Editor Visual do Mapa** com drag-and-drop de planetas e nós, posicionamento dos 11 nós `a validar`, edição de arestas/lado de rótulo, Desfazer/Refazer, Prévia, Salvar em `usuario.db` (isolado dos dados de drop), Exportar JSON e Restaurar padrão;
  - **Cartas Completas de Mod** (`Mod` badge, moldura por raridade, dreno, polaridade, arte oficial, efeito dinâmico por rank), **Hover Card rico** em qualquer item + clique para página do item, e **Retratos/fraquezas de inimigos** com cache local da Wiki e fallback seguro.
- **Gate Fase 3:** Teste visual/E2E em navegador (Chrome/Brave desktop 1440×900 e mobile 390×844) nos dois temas, validando Editor (salvar/reiniciar/restaurar), 0 colisões críticas de rótulos na Terra e Saturno, cartas de Mod corretas e modo offline com fallback de retratos.

---

### Fase 4 — Planejador de Farm, Lista de Desejos e Simulador de Relíquias *(Prioridade AlecaFrame #1)*
- **Objetivo:** Transformar dados e estoque em plano otimizado de farm integrado ao Mapa Estelar.
- **Entregas:**
  - **Lista de Desejos** multi-objetivo com prioridades e dedução automática do estoque atual;
  - **Motor de Planejamento:** cálculo de eficiência esperada por hora (base curada de tempo médio por modo/nó editável pelo usuário + AABC + estoque atual de relíquias), com ordenação por **Mais rápido**, **Maior chance/tentativa**, **Menor custo** e **Melhor retorno em Platina** *(este último ativado ao conectar Fase 5)*;
  - **Simulador de Relíquias:** esquadrão ($1$–$4$), missões ($m$), chance por missão, acumulada, relíquias do grupo e missões para atingir 95%;
  - **Dashboard v1** (conectando desejos, recomendações e resumo do estoque) + camada **Objetivos de Farm** acesa no Mapa Estelar.
- **Gate Fase 4:** Testes unitários exaustivos das fórmulas probabilísticas e eficiência/hora; atualização no inventário reflete em tempo real nos cálculos do planejador.

---

### Fase 5 — Economia (`warframe.market` API v2) & Gestão Coleção vs. Venda *(Prioridade AlecaFrame #2)*
- **Objetivo:** Avaliar valor real de estoque e orientar decisões entre construir, vender por Platina ou trocar por Ducats.
- **Entregas:**
  - Cliente HTTP `warframe.market` API v2 com `User-Agent` próprio, rate limiter estrito ($\le 3$ req/s), backoff em `429`, timeout e persistência em `cache.db`;
  - Estatísticas completas por item/set: menor anunciado, mediana, estimativa de venda rápida, set completo vs. peças avulsas, número de vendedores, timestamp e **Platina/Ducat**;
  - Separação automática no inventário entre **Reserva de Coleção/Lista de Desejos** e **Excedente disponível para venda**.
- **Gate Fase 5:** Suíte simulando `429`, `503`, timeout e JSON inesperado provando que o app continua operante usando `cache.db` e exibindo aviso de idade do cache; respeito verificado ao rate limit.

---

### Fase 6 — Mundo em Tempo Real (WorldState)
- **Objetivo:** Conectar o que está acontecendo agora no jogo ao que o jogador quer farmar.
- **Entregas:**
  - Cliente WorldState cacheado em `cache.db`: Fissuras do Void (Normal + Steel Path), Ciclos de Mundo Aberto (`Cetus`, `Orb Vallis`, `Cambion`, `Duviri`, `Zariman`), Baro Ki'Teer, Sortie, Archon Hunt e Invasões;
  - Filtro inteligente **"Fissuras compatíveis com minhas metas/relíquias"** no Dashboard e nas camadas **Fissuras / Eventos** do Mapa Estelar.
- **Gate Fase 6:** Degradação offline limpa (timers expirados sinalizados sem crash) e cruzamento correto entre Fissuras ativas e relíquias em estoque.

---

### Fase 7 — Enciclopédia Completa, Forja e Rastreador de Maestria (MR) — **MARCO v1.0**
- **Objetivo:** Completar a plataforma unificada cobrindo itens Prime e não-Prime para uso diário completo em Windows e Linux.
- **Entregas:**
  - Páginas dedicadas de catálogo e detalhes para Warframes, Armas, Companheiros, Mods, Arcanes, Recursos e Inimigos (com atribuição CC BY-SA quando usar texto Wiki);
  - **Forja:** calculadora de construíveis ("Pronto para construir", "Falta 1 item", árvore recursiva de sub-receitas e recursos);
  - **Maestria (MR):** registro manual/importado de itens masterizados, cálculo de pontuação e metas de XP;
  - **Validação multiplataforma oficial Windows + Linux** com builds e testes E2E nos dois sistemas operacionais.
- **Gate v1.0:** Bateria completa de regressão, testes offline/falhas, backup/restauração e validação em Windows 10/11 e Linux (X11/Wayland) aprovados.

---

### Fase 8 (Pós-1.0) — Aplicativo Desktop Tauri e Recursos Avançados
- **Objetivo:** Evoluir para instalador nativo leve e recursos avançados pós-v1.0.
- **Entregas:**
  - Shell desktop **Tauri v2** consumindo exatamente o mesmo `core` Rust + UI web;
  - Bandeja do sistema + notificações nativas de ciclos/Baro/fissuras;
  - Histórico local de preços (`cache.db`), Calculadora de Void Traces, Sindicatos e Planejador de Builds;
  - **Estudo prévio de OCR de tela de Fissura:** documento de viabilidade técnica (Wayland portals, X11, Windows DXGI + precisão OCR) + análise jurídica/ToS antes de eventual prototipação.
