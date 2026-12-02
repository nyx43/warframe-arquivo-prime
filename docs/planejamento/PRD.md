# PRD — Arquivo Prime *(Nome Provisório)* · Plataforma Companion Web-first para Warframe

> **Status do documento:** Planejamento Consolidado com Respostas do Questionário (`2026-12-02`)  
> **Público-alvo:** Uso pessoal primeiro, seguido de grupo próximo de amigos / clã (com possibilidade de abrir à comunidade depois)  
> **Estratégia de plataforma (Web-first):** **1.** Site rodando localmente no navegador → **2.** Hospedagem na web para acesso sem instalar ferramentas externas → **3.** App desktop opcional futuro para Windows e Linux (Tauri)  
> **Nome do projeto:** **"Arquivo Prime"** é provisório (usuário deseja escolher outro nome definitivo)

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

| Módulo / Capacidade | Status Atual | Alvo (Decisão do Questionário) | Depende de Fonte Externa? | Viabilidade / Riscos a Comprovar |
| --- | --- | --- | --- | --- |
| Catálogo Prime base (`warframe.json` + `/api/catalogo`) e CRUD JPA em Java + H2 | **Existente** | Substituído por Rust + Axum + SQLite na Fase 1 (`warframe-api/` mantido até 100% de paridade nos testes) | Sim (para atualizações) | Baixo risco; auditar contratos exatos na Fase 0 |
| **Inventário completo** (peças/diagramas por quantidade exata, relíquias nos 4 refinamentos, mods por quantidade + rank, itens masterizados separados; cliques + JSON + colar texto) | **Existente (parcial)** | **Essencial (v1.0)** | Não | Crítico: migração transacional sem perda de dados (`usuario.db` local / portável para web) |
| **Set Manager** (sets Prime completos vs. peças avulsas) | **Planejado** | **Essencial (v1.0)** | Não (cruza inventário + receitas) | Baixo risco |
| **Relic Planner** (melhores missões/relíquias por eficiência/hora e AABC) + **Simulador de Relíquias** | **Planejado** | **Essencial (v1.0)** | Não (usa `catalogo.db` + `usuario.db`) | Tempo médio por missão exige base curada com opção de ajuste manual |
| **Mapa Estelar 3D** (3D fiel ao jogo, 7 camadas, retratos de inimigos + drops, atalho em destaque no Dashboard) | **Existente (beta)** | **Essencial (v1.0)** | Sim (DE ExportRegions / Drop Tables / Wiki cache) | Corrigir hitboxes/voo no Bloco 0 e validar WebGL + retratos na Fase 3 |
| **Enciclopédia / Wiki interna** (ficha técnica/farm local + hover cards completos + páginas internas + créditos/datas das fontes + i18n PT-BR/EN) | **Planejado** | **Essencial (v1.0)** | Sim (`PublicExport`, `warframe-items`, `warframestat`, Wiki) | Principal risco técnico: conciliar IDs canônicos entre DE, Wiki e Market |
| **Coleção vs. Excedente para Venda** (reserva configurável com padrão automático) | **Planejado** | **Importante (v1.1)** | Não | Baixo risco |
| **Economia (`warframe.market` v2 + fontes complementares, menor preço + mediana 48h, Ducanator, Baro Ki'Teer)** | **Planejado** | **Importante (v1.1)** | Sim (`api.warframe.market/v2` + WorldState) | **Alto risco de contrato:** API v2 pode evoluir; rate limit rígido (3 req/s) |
| **Cartas Completas de Mod** (réplica visual do jogo + prefixo `Mod ·`) | **Planejado** | **Importante (v1.1)** | Sim (`ExportUpgrades`, artes locais) | Validar completude das fórmulas/ranks de `ExportUpgrades` na Fase 0 |
| **Mastery Helper** (rastreador de XP de Maestria e itens acessíveis) | **Planejado** | **Importante (v1.1)** | Sim (`PublicExport` / `ExportRecipes`) | Depende de marcação manual/importada pelo jogador |
| **Construtor & Recomendador de Builds pelo Inventário de Mods** (melhores builds c/ seus mods + sugestão de farm de mods fáceis de alto impacto) | **Planejado** | **Importante (v1.1)** | Sim (`ExportUpgrades`, armas/frames, drop tables) | Complexidade matemática média/alta; requer validação de atributos/capacidade |
| **Mundo ao Vivo completo** (Fissuras ao vivo, Ciclos, Incursão, Arconte, Invasões), **Forja / Foundry Helper** e **Editor Visual do Mapa** | **Planejado** | **Mais tarde (pós-v1.1 / v2+)** | Parcial (WorldState / `ExportRecipes`) | Escopo adiado para manter a v1.0 e v1.1 enxutas e sólidas |
| **Riven Grader**, **Trade Log / Estatísticas**, **Notificações** | **Planejado** | **Mais tarde (pós-v1.1 / v2+)** | Parcial (`cache.db` / `warframe.market`) | Escopo futuro após núcleo principal consolidado |
| **Hospedagem Web (amigos/clã)** → **App Desktop Tauri (Windows/Linux)** + estudos opcionais (`EE.log`, OCR, ordens 1-clique no market) | **Planejado** | **Mais tarde (v2+)** | Parcial | Modo web exige isolamento entre catálogo servidor e estado pessoal do visitante |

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

## 7. Decisões Consolidadas pelo Questionário (`2026-12-02`)

As decisões abaixo já foram aprovadas em [respostas-questionario-arquivo-prime.md](file:///home/joaovt/%C3%81rea%20de%20trabalho/warframe/docs/planejamento/questionario/respostas/respostas-questionario-arquivo-prime.md):

1. **Ordem de plataformas (Web-first):** site local no navegador primeiro → hospedagem web para uso próprio e amigos/clã → app desktop Tauri para Windows e Linux só depois.
2. **Escopo enxuto por etapas:** **v1.0** focada nos 6 pilares essenciais (Inventário completo, Set Manager, Relic Planner, Simulador de Relíquias, Mapa Estelar 3D e Enciclopédia/Wiki); **v1.1** com Importantes (Economia/Ducanator/Baro/Coleção vs. Venda, Cartas de Mod, Mastery Helper e Construtor/Recomendador de Builds pelos Mods possuídos); e **v2+** para Mundo ao Vivo, Forja, Editor Visual do Mapa, Rivens, Trade Log, Tauri e estudos opcionais (`EE.log`/OCR).
3. **Idioma e interface:** PT-BR e EN alternáveis com busca bilíngue, Tema Escuro e Tema Claro alternáveis, créditos e data das fontes sempre visíveis.
4. **Migração e fluxo Git:** manter servidor Java funcionando intacto até Rust atingir 100% de paridade nos testes; entregas pequenas em PT-BR com **commit e push automáticos ao fechar cada entrega**.
5. **Pendência aberta:** definir futuramente o nome definitivo do projeto em substituição a "Arquivo Prime".
