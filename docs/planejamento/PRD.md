# PRD — Arquivo Prime (Plataforma Companion Multiplataforma para Warframe)

> **Status do documento:** Planejamento Mestre (pré-Fase 0)  
> **Público-alvo:** Jogadores de Warframe em **Windows** e **Linux**  
> **Natureza:** Companion local-first (servidor Rust local + interface web unificada, preparada para futuro empacotamento desktop Tauri)

---

## 1. Visão do Produto

O **Arquivo Prime** nasce para resolver uma lacuna concreta do ecossistema do Warframe: hoje, ferramentas avançadas de acompanhamento como o AlecaFrame são centradas em Overwolf no Windows e dependentes de leitura em memória/overlay, deixando usuários de **Linux** desatendidos e fragmentando o fluxo diário do jogador entre múltiplas abas (Warframe Wiki, Warframe.market, planilhas de relíquias, rastreadores de WorldState e notas manuais).

O objetivo final do Arquivo Prime é ser uma **plataforma companion completa para Warframe**, oficialmente compatível com **Windows (10/11)** e **Linux (X11/Wayland)**, integrando em um único universo visual e funcional:

1. **Mapa Estelar interativo do Sistema de Origem** (referência visual central do produto);
2. **Enciclopédia Global** (Warframes, Armas, Companheiros, Mods, Arcanes, Relíquias, Recursos, Inimigos e Drop Tables);
3. **Gestão Unificada do Jogador** (Inventário, Coleção, Lista de Desejos, Forja e Maestria);
4. **Planejador de Farm e Simuladores** (eficiência por hora, rotações AABC, múltiplos objetivos e cruzamento com estoque);
5. **Economia (`warframe.market` v2)** e **Mundo em Tempo Real** (fissuras compatíveis, ciclos, Baro Ki'Teer, alertas/eventos);
6. **Personalização Visual, Multi-idioma e Portabilidade** (temas Claro/Escuro, editor visual do mapa, backups automáticos e base pronta para Tauri).

### Princípio de Sistema Único Reativo
Nenhuma tela funciona isolada. Toda alteração no inventário propaga imediatamente para:
- **Coleção** (progresso de peças e itens concluídos);
- **Relíquias** (estoque por refinamento);
- **Forja e Maestria** (itens construíveis agora e faltantes);
- **Planejador de Farm** (recalcula o que ainda falta e atualiza rotas no Mapa Estelar);
- **Economia** (separa peças reservadas para coleção daquelas disponíveis para venda e recalcula Platina/Ducat).

---

## 2. Personas e Casos de Uso Principais

1. **Explorador / Colecionador Multiplataforma (Linux & Windows)**
   - Quer marcar exatamente o que falta para completar Warframes/Armas (Prime e base), controlar Maestria e descobrir onde farmar sem abrir 6 sites.
2. **Farmer Focado em Eficiência & Relíquias**
   - Quer saber quais relíquias abrem múltiplas metas ao mesmo tempo, qual missão rende mais relíquias **por hora** (não só maior `%` bruta), e quais **fissuras ativas** combinam com seu estoque atual.
3. **Comerciante (`warframe.market`)**
   - Quer separar peças que vai construir das duplicatas para venda, acompanhar **mediana / venda rápida / set completo vs. avulso / Platina por Ducat** e evitar vender acidentalmente uma peça marcada na Lista de Desejos.
4. **Curador Visual / Customizador**
   - Quer navegar no Sistema de Origem com aparência fiel ao jogo, alternar idioma de interface e nomes oficiais (`PT-BR`, `EN`, futuros idiomas), e posicionar/ajustar nós novos do Mapa Estelar pelo Editor Visual.

---

## 3. Matriz Explícita de Escopo e Maturidade

Para evitar promessas irreais ou confusão entre protótipo e produto final, todo o escopo é classificado em seis estados explícitos:

| Módulo / Capacidade | Status Atual | Alvo v1.0 vs. Pós-1.0 | Depende de Fonte Externa? | Viabilidade / Riscos a Comprovar |
| --- | --- | --- | --- | --- |
| Catálogo Prime base (`warframe.json` + `/api/catalogo`) e CRUD JPA em Java + H2 | **Existente** | Substituído por Rust + SQLite na Fase 1 (`warframe-api/` mantido até paridade) | Sim (para atualizações via `atualizar_catalogo.py`) | Baixo risco; auditar contratos exatos na Fase 0 |
| Coleção Prime (`inventario.js`: 162 Primes com receita, quantidades, JSON v1) | **Existente** | **Aprimorar → Essencial v1.0** (migrar `localStorage` → `usuario.db` e unificar) | Não (usa catálogo local) | Crítico: migração transacional sem perda de dados |
| Estoque de Relíquias (4 refinamentos + vaultadas) | **Existente** | **Aprimorar → Essencial v1.0** | Não | Baixo risco |
| Mapa Estelar Beta (Three.js, 19 planetas, 249 nós DE, 238 posicionados, 509 ícones WebP) | **Existente** | **Aprimorar → Essencial v1.0** (camadas, zoom, legenda, editor visual, tema claro) | Sim (atualizações DE ExportRegions / Drop Tables) | Testar renderização WebGL vs fallback 2D em GPUs Linux/Windows |
| Migração para Rust (`Axum` + 3 SQLite: `usuario`, `catalogo`, `cache`) | **Planejado** | **Essencial v1.0** | Não | Comprovar paridade e medir RAM/CPU reais na Fase 0/1 |
| Sistema de IDs Canônicos + i18n (`PT-BR`, `EN`, extensível) | **Planejado** | **Essencial v1.0** | Sim (`PublicExport` multi-idioma) | Principal risco técnico: conciliar chaves entre DE, Wiki e Market |
| Dashboard + Busca Global + Catálogo Completo (Primes e Base) + Lista de Desejos | **Planejado** | **Essencial v1.0** | Parcial (`PublicExport` + Wiki cache) | Baixo/médio risco |
| Cartas Completas de Mod (`ExportUpgrades`) + Arcanes + Fichas de Equipamentos | **Planejado** | **Essencial v1.0** | Sim (`ExportUpgrades`, artes locais + Wiki) | Validar completude das fórmulas/ranks de `ExportUpgrades` na Fase 0 |
| Retratos e Fraquezas de Inimigos (Códice/Wiki cache) | **Planejado** | **Essencial v1.0** (com fallback para emblema) | Sim (`wiki.warframe.com/api.php`) | Validar licenças e taxa de acerto/parse das páginas da Wiki na Fase 0 |
| Editor Visual do Mapa Estelar (drag, nós `a validar`, undo/redo, salvar, exportar/reset) | **Planejado** | **Essencial v1.0** | Não | Garantir separação total entre layout cosmético (`usuario.db`) e drops (`catalogo.db`) |
| Planejador de Farm (eficiência/hora, AABC, multi-objetivos, mapa) + Simulador de Relíquias | **Planejado** | **Essencial v1.0** | Não (usa `catalogo.db` + `usuario.db`) | Tempo médio por missão exige base curada com opção de ajuste manual |
| Forja (itens construíveis) e Rastreador de Maestria (MR) | **Planejado** | **Essencial v1.0** | Sim (`ExportRecipes`, custos reais) | Depende de registro manual ou importação pelo usuário (sem sync de conta) |
| Economia (`warframe.market` API v2: mediana, venda rápida, sets, Plat/Ducat, coleção vs venda) | **Planejado** | **Essencial v1.0** (com cache offline) | Sim (`api.warframe.market/v2`) | **Alto risco de contrato:** API v2 pode evoluir; rate limit rígido (3 req/s) |
| Mundo em Tempo Real (Fissuras compatíveis, Ciclos, Baro, Invasões) | **Planejado** | **Essencial v1.0** (camada no Mapa + página dedicada) | Sim (WorldState oficial / `api.warframe.com/cdn/worldState.php`) | Validar disponibilidade, campos e CORS/proxy no servidor Rust na Fase 0 |
| Histórico de Preços, Calculadora de Void Traces, Notificações, Sindicatos | **Planejado** | **Opcional pós-1.0** | Parcial (`cache.db` / WorldState) | Escopo pós-1.0 |
| App Desktop Multiplataforma (**Tauri**) para Windows e Linux + Tray | **Planejado** | **Opcional pós-1.0** (Fase 8; base `core` pronta desde Fase 1) | Não | Validar WebKitGTK (Linux Wayland/X11) e WebView2 (Windows) com Three.js |
| Planejador de Builds (Modding Sandbox) | **Planejado** | **Opcional pós-1.0** | Sim (`ExportUpgrades`, `ExportWarframes`, `ExportWeapons`) | Complexidade matemática alta (arcanes, incarnon, archon shards) |
| Auxiliar visual por Captura/OCR em Fissuras | **Planejado** | **Opcional pós-1.0** (viabilidade e regras a avaliar antes) | Não (OCR local) | **Não garantido:** requer estudo técnico (Wayland/X11/DX) e avaliação de ToS antes |

---

## 4. Limites Explícitos e Não-Objetivos

O Arquivo Prime **NÃO**:
1. Faz login na sua conta do Warframe nem acessa API privada autenticada da Digital Extremes;
2. Promete sincronização automática de inventário diretamente da memória do processo do jogo ou de tráfego interceptado (interceptar pacotes / injetar / ler memória do cliente viola as diretrizes de integridade e coloca a conta do jogador em risco);
3. Garante aval oficial da Digital Extremes ("100% seguro pelos Termos de Uso" é removido: qualquer ferramenta externa usada em conjunto com o jogo é por conta e risco do usuário, ainda que operemos de forma estritamente externa e sem automação);
4. Depende de internet para abrir o aplicativo, navegar no Mapa Estelar ou gerenciar seu inventário (integrações externas funcionam sob cache e degradam graciosamente offline).

---

## 5. Requisitos Funcionais Principais (Resumo)

- **RF-01 (Multiplataforma oficial):** Executar nativamente no **Linux** (respeitando `$XDG_DATA_HOME`, `$XDG_CONFIG_HOME`, `$XDG_CACHE_HOME`) e no **Windows 10/11** (`%APPDATA%`, `%LOCALAPPDATA%`), mantendo 100% de compatibilidade funcional entre os dois sistemas.
- **RF-02 (Arquitetura desacoplada):** Todas as regras de negócio residem em `core`, sem importar `Axum`, `Tauri` ou formatos brutos de APIs externas.
- **RF-03 (Persistência isolada em 3 bancos):** `usuario.db` (pessoal), `catalogo.db` (reconstruível) e `cache.db` (descartável), com backups automáticos de `usuario.db` e exportação/importação JSON versionada.
- **RF-04 (Migração segura do navegador):** Importar `arquivo-prime.inventario.v1` / legado `v1` na mesma origem (`localhost:8080`) de forma transacional, idempotente, com backup prévio, validação de somatórios e confirmação explícita antes de limpar o `localStorage`.
- **RF-05 (IDs Canônicos e Multi-idioma):** Identificar todo item, mod, relíquia, nó e recurso por um **ID canônico imutável** independente de idioma (`PT-BR`, `EN`, futuros).
- **RF-06 (Identidade visual unificada ao Mapa Estelar):** Todas as telas devem compartilhar a estética espacial/Orokin do Mapa Estelar com **Tema Escuro** (padrão) e **Tema Claro**, excelente legibilidade em telas densas e responsividade (desktop, ultrawide, tablet e mobile ≥ 360px).
- **RF-07 (Resiliência externa):** Falhas em Wiki, `warframe.market` v2 ou WorldState não impedem uso do inventário, mapa ou planejador offline; todo dado cacheado informa timestamp de última atualização.

---

## 6. Requisitos Não-Funcionais e Critérios Mensuráveis (A Validar na Fase 0)

- **Consumo de recursos:** Os números da base Java atual (RSS em repouso e com catálogo carregado, tempo de boot até responder `200 OK`) serão **medidos empiricamente na Fase 0** para servir de linha de base objetiva ao comparar com o binário Rust na Fase 1 (nenhum valor fixo é assumido antes de medir).
- **Acessibilidade:** Contraste WCAG AA em textos principais nos temas escuro e claro; navegação completa por teclado (`Tab`, `Enter`, `Esc`, atalho `/` ou `Ctrl+K` para busca global); suporte a `prefers-reduced-motion: reduce`; prévia funcional sem hover em dispositivos de toque.
- **Confiabilidade:** Zero perda silenciosa de dados; qualquer importação ou atualização de catálogo executada em transação atômica com rollback em erro.

---

## 7. Decisões Pendentes de Aprovação do Usuário

Antes de iniciar a Fase 0 de auditoria, confirme ou ajuste os pontos abaixo:

1. **Ordem do escopo v1.0:** Concorda em considerar como **v1.0** o conjunto completo da Fase 1 à Fase 7 (Rust + Motor Canônico + Mapa/Editor/Cartas + Planejador/Simulador + Economia + Mundo ao Vivo + Enciclopédia/Forja/Maestria), deixando **Tauri Desktop**, **Histórico de Preços**, **Build Planner** e **estudo de OCR** como Fase 8 / pós-1.0?
2. **Origem padrão da migração (`localStorage`):** Confirmar se seu inventário de testes/produção atual está salvo em `http://localhost:8080` para garantirmos que o servidor Rust suba exatamente nessa origem padrão durante a janela de migração.
3. **Idioma inicial nas Configurações:** Confirmar `PT-BR` na interface com seletor independente para **Idioma da Interface** (`PT-BR` / `EN`) e **Idioma dos Nomes do Jogo** (`EN` / `PT-BR` — útil para quem joga/negocia em inglês no `warframe.market` mantendo a UI em português).
4. **Licença/Atribuição da Wiki:** Confirmar se podemos exibir atribuição clara **CC BY-SA** nas fichas que exibirem textos da `wiki.warframe.com`, cumprindo a licença oficial da Wiki.
