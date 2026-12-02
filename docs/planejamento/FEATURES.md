# FEATURES — Catálogo Completo de Funcionalidades

> **Convenção de Status (atualizada após Questionário `2026-12-02`):**
> - `Existente`: já funciona hoje no repositório atual (`warframe-api/`)
> - `Essencial (v1.0)`: os **6 pilares obrigatórios** da primeira versão completa (Inventário completo, Set Manager, Relic Planner, Simulador de Relíquias, Mapa Estelar 3D e Enciclopédia/Wiki)
> - `Importante (v1.1)`: recursos prioritários logo após a v1.0 (Coleção vs. Venda, Preços `warframe.market`, Ducanator, Baro Ki'Teer, Mastery Helper, Cartas de Mod e Construtor/Recomendador de Builds)
> - `Mais tarde (pós-v1.1 / v2+)`: Mundo ao Vivo (Fissuras/Ciclos/Incursão/Arconte), Forja, Editor Visual do Mapa, Rivens, Trade Log, Hospedagem Web/Tauri e estudos opcionais (`EE.log`, OCR, ordens 1-clique)

---

## 1. Benchmark Comparativo e Diferenciais

| Critério | AlecaFrame | Warframe Wiki | Warframe.market | **Arquivo Prime (Proposta)** |
| --- | --- | --- | --- | --- |
| **Compatibilidade Linux** | Não oficial / limitada (Overwolf focado em Windows) | Web | Web | **Oficial Windows + Linux nativo** |
| **Dependência do processo do jogo** | Alta (Overwolf / leitura local de sessão) | Nenhuma | Nenhuma | **Externa ao jogo (sem memória/injeção)** |
| **Mapa Estelar interativo com drops e filtros** | Não é o foco | Estático/texto | Não possui | **Coração visual do app + camadas + editor** |
| **Planejador por eficiência/hora + multi-metas** | Parcial (foco em relíquias/vault) | Não possui | Não possui | **Sim (eficiência/h, AABC, estoque, rotas)** |
| **Economia + separação coleção vs. venda** | Excelente (com sync de conta) | Não possui | Apenas mercado | **Sim (API v2, mediana, venda rápida, Plat/Ducat)** |
| **Uso offline completo** | Limitado | Não | Não | **Sim (`catalogo.db` + `usuario.db` + `cache.db`)** |
| **Cartas de Mod + Enciclopédia no mesmo fluxo** | Básico (foco em comércio/posse) | Excelente texto | Básico | **Integrado às rotas de farm e estoque** |

### Oportunidade Central
Nenhuma ferramenta atual responde visualmente no **Mapa Estelar**: *"Quero construir o Gauss Prime e o Phantasma Prime: onde no Sistema de Origem caio agora (incluindo fissuras compatíveis com meu estoque) para maximizar progresso por hora, e quais sobras compensa vender por Platina vs. transformar em Ducats?"*

---

## 2. Catálogo Detalhado das 17 Áreas

### 2.1 Dashboard (Central de Comando Tenno)
- **Status:** `Novo (v1.0)` · **Prioridade:** Alta
- **Dependências:** Inventário, Planejador, Lista de Desejos, Economia, Mundo em Tempo Real
- **Descrição:** Visão resumida acionável ao abrir o app: metas ativas da Lista de Desejos (progresso %), top 3 missões recomendadas agora (cruzando eficiência/h + fissuras compatíveis com suas relíquias), itens prontos para construir na Forja, valor estimado das duplicatas à venda, resumo de alertas/ciclos (`Cetus`, `Vallis`, `Cambion`, `Baro`) e atalhos rápidos.
- **Dependência externa:** Ciclos/Fissuras (WorldState) e cotações (Market v2) operam via cache com indicador de atualização; restante funciona 100% offline.

### 2.2 Mapa Estelar do Sistema de Origem (Estrela Principal)
- **Status:** `Existente` (`/mapa-estelar-beta/`, Three.js, 19 planetas, 249 nós) → `Essencial (v1.0)`
- **Prioridade:** Essencial (v1)
- **Dependências:** `catalogo.db` (nós e drop tables reais), `usuario.db` (layout cosmético, progresso do usuário), Planejador, WorldState *(quando ativo em v2)*
- **Sub-funcionalidades:**
  1. **Modo Imersivo (tela inteira)** e **Modo Integrado (dentro do App Shell)** com transição sem recarregar estado e atalho em destaque no Dashboard;
  2. **Sistema Solar 3D fiel ao jogo** preservando fundo estrelado/nebulosa, texturas `.webp` atuais e anéis/silhuetas não circulares;
  3. **Correção de sobreposições, zoom, enquadramento, hitboxes e contrastes** (incluindo Bloco 0 travando cliques durante voo de retorno);
  4. **Painéis recolhíveis e adaptáveis** (prévia lateral esquerda, recursos/missões direita, ficha detalhada);
  5. **Legenda explícita** de tipos de nó (Padrão, Defesa, Chefe/Assassinato, Setor Negro, Archwing, Paisagem Livre, Interferência, Fissura, Nó meta da comunidade);
  6. **7 Camadas independentes ligáveis:**
     - `Rotas rápidas de farm`;
     - `Relíquias dropadas`;
     - `Recursos raros`;
     - `Progresso / Conclusão de nós`;
     - `Percurso de Aço (Steel Path)`;
     - `Metas pessoais / Wishlist`;
     - `Fissuras Ativas` *(conectada quando Mundo ao Vivo entrar na etapa Mais tarde)*;
  7. **Editor Visual do Mapa *(Mais tarde — pós-v1.1)*:** modo dedicado para arrastar planetas e nós, posicionar os 11 nós `a validar` e exportar patch/JSON para o repositório. Alterações do editor ficam isoladas e **nunca** alteram os IDs ou drop tables reais usadas pelo Planejador.

### 2.3 Enciclopédia Global & Busca Universal
- **Status:** `Novo (v1.0)` (evoluindo a busca atual) · **Prioridade:** Alta
- **Dependências:** Motor de IDs Canônicos + i18n + Índice FTS5 SQLite
- **Descrição:** Barra global (`/` ou `Ctrl+K`) buscando instantaneamente por **Warframes, Armas, Companheiros, Mods, Arcanes, Relíquias, Recursos, Inimigos e Nós do Mapa**, em qualquer idioma ativo (`PT-BR` ou `EN`), com resultados agrupados, Hover Card rico e navegação direta para a ficha do item ou nó no Mapa Estelar.

### 2.4 Warframes, Armas e Companheiros (Prime e Base)
- **Status:** `Existente` (Primes básicos em `warframe.json`) → `Aprimorar (v1.0)`
- **Prioridade:** Alta
- **Dependências:** `PublicExport` (`ExportWarframes`, `ExportWeapons`, `ExportSentinels`, `ExportRecipes`), Wiki cache (descrições/lore)
- **Descrição:** Ficha unificada de equipamento com atributos base, polaridades nativas, Maestria exigida, status Prime/Vaulted/Baro/Sindicato/Clã/Quest, árvore completa de receita (peças + recursos necessários + estoque atual de cada peça), botão "Adicionar à Lista de Desejos", marcação de Masterizado e links diretos para relíquias/nós onde cada peça dropa.

### 2.5 Mods e Arcanes (Cartas Completas Estilo In-Game)
- **Status:** `Importante (v1.1)` · **Prioridade:** Importante
- **Dependências:** `ExportUpgrades` *(viabilidade do parser completo a confirmar na Fase 0)*, artes locais de Mods + arcanes, Wiki cache
- **Descrição:**
  - Nas tabelas de drop e prévias (desde v1.0): etiqueta explícita `Mod · Nome` / `Arcano`, hover ampliado e clique abrindo ficha completa;
  - **Carta de Mod fiel ao jogo (v1.1):** moldura diferenciada por raridade (**Comum/Bronze, Incomum/Prata, Raro/Ouro, Primed/Platina, Riven/Roxo**), dreno dinâmico + ícone oficial de polaridade, arte oficial em destaque, nome, descrição calculada dinamicamente via slider de Rank (`0` até máximo), etiqueta de compatibilidade (`MELEE`, `WARFRAME`, `RIFLE`, etc.) e bolinhas de rank luminosas na base;
  - Seção inferior da ficha mostrando todas as missões (com link no Mapa Estelar) e inimigos que dropam o Mod/Arcano, além do preço de mercado.

### 2.6 Relíquias (Catálogo Completo & Rotações)
- **Status:** `Existente` (801 relíquias em `warframe.json`) → `Aprimorar (v1.0)`
- **Prioridade:** Alta
- **Dependências:** `ExportRelicArcane`, Drop Tables, `usuario.db` (estoque), Market v2
- **Descrição:** Visualização por Era (`Lith`, `Meso`, `Neo`, `Axi`, `Vanguard`, `Requiem`), status de disponibilidade (**Em rotação**, **Vaulted**, **Varzia / Aya**, **Railjack**, **Baro**), chances exatas nos 4 refinamentos (`Intacta`, `Excepcional`, `Impecável`, `Radiante`), marcação visual do que falta na coleção vs. o que vale mais em Platina/Ducats, e botão `"Ver onde farmar no Mapa Estelar"`.

### 2.7 Recursos e Inimigos (Retratos, Fraquezas e Onde Encontrar)
- **Status:** `Aprimorar` (recursos planetários e inimigos básicos já no mapa beta) → `Novo (v1.0)`
- **Prioridade:** Alta
- **Dependências:** `enemyModTables`, `enemyBlueprintTables`, Wiki API *(viabilidade de extração automática de retrato e atributos/fraquezas a validar na Fase 0)*
- **Descrição:**
  - **Inimigos:** substituição do emblema genérico por retrato real do Códice/Wiki (fallback para emblema da facção se indisponível), facção, saúde/escudo/armadura, fraquezas/resistências elementais, planetas onde aparece e tabela completa de drops.
  - **Recursos:** descrição, quantidade em estoque manual, planetas onde dropa com link direto ao Mapa Estelar e lista de todas as receitas que usam aquele material.

### 2.8 Inventário, Set Manager e Coleção vs. Venda
- **Status:** `Existente` (`inventario.js`: 162 Primes + relíquias) → `Essencial (v1.0)` + `Importante (v1.1)`
- **Prioridade:** Essencial (v1) para Inventário completo e Set Manager · Importante (v1.1) para Coleção vs. Venda
- **Dependências:** `usuario.db` (ou storage web), Sistema de IDs Canônicos
- **Descrição:**
  - **Inventário completo (v1.0):** quantidade exata de cada peça/diagrama Prime, relíquias nos 4 refinamentos, Mods com **quantidade + rank**, separação explícita de **itens já masterizados**, e entrada ágil via cliques `+1/-1`, **importar/exportar JSON** e **colar lista em texto para reconhecimento em lote** *(recursos básicos como Plastids entram mais tarde)*;
  - **Set Manager (v1.0):** identifica automaticamente conjuntos Prime completos prontos para uso/trade vs. peças avulsas faltantes;
  - **Reserva de Coleção vs. Excedente para Venda (v1.1 — Importante):** regra configurável por item/set (com padrão automático protegendo itens não construídos/não masterizados) espelhada no módulo de Economia.

### 2.9 Lista de Desejos e Objetivos de Farm
- **Status:** `Novo (v1.0)` · **Prioridade:** Alta
- **Dependências:** Catálogo, Inventário, Planejador
- **Descrição:** O jogador marca múltiplos Warframes, Armas, Mods ou Recursos como metas ativas (com prioridade Alta/Normal/Baixa). A lista deduz o que já existe no inventário e alimenta automaticamente o Dashboard, a camada `Objetivos de Farm` do Mapa Estelar e o Planejador multi-objetivo.

### 2.10 Forja (Mais tarde) e Rastreador de Maestria (Importante v1.1)
- **Status:** **Mastery Helper:** `Importante (v1.1)` · **Foundry Helper / Forja:** `Mais tarde (pós-v1.1)`
- **Dependências:** `ExportRecipes`, inventário de peças, registro manual de itens já masterizados (sem sync automático com a conta do jogo)
- **Descrição:**
  - **Maestria (`v1.1`):** calcula MR atual estimada com base nos equipamentos marcados como masterizados pelo jogador, exibe progresso por categoria (`Warframes`, `Primárias`, `Secundárias`, `Corpo a corpo`, `Companheiros`, `Archwing/Necramech`), e sugere os próximos itens mais fáceis de obter para subir de rank;
  - **Forja (`Mais tarde`):** calcula com base nas peças registradas o que está `"Pronto para construir"`, o que está `"Quase completo (falta 1 peça)"`, árvore de sub-componentes e timers opcionais manuais.

### 2.11 Planejador de Farm Integrado ao Mapa Estelar
- **Status:** `Essencial (v1.0)` · **Prioridade:** Essencial (v1)
- **Dependências:** `catalogo.db`, `usuario.db`, Mapa Estelar, Economia *(opcional na v1.1 para ordenação por Platina)*
- **Descrição:** Motor de decisão que cruza vários objetivos simultaneamente e pontua cada relíquia e missão considerando:
  - Chance oficial por rotação (`A/A/B/C`, caches, caçadas);
  - **Duração média estimada da missão** (ex.: Captura Void ~1,5–2 min vs. Defesa 20 ondas ~18–20 min) para calcular **itens/relíquias esperados por hora**, com opção do usuário personalizar tempos;
  - Estoque atual de relíquias do jogador (prioriza primeiro abrir o que você **já tem** no estoque vs. farmar relíquias novas);
  - Filtros e ordenação por: **Farm mais rápido (por hora)**, **Maior chance por tentativa**, **Menor custo** ou **Melhor retorno em Platina**;
  - Integração visual acendendo os nós recomendados diretamente no Mapa Estelar.

### 2.12 Simulador de Relíquias (Esquadrão, Missões e Meta de 95%)
- **Status:** `Essencial (v1.0)` · **Prioridade:** Essencial (v1)
- **Dependências:** Módulo matemático puro em `core`
- **Descrição:** Ferramenta interativa vinculada a cada relíquia e ao Planejador:
  - Separa explicitamente **chance individual do drop** (2% / 4% / 6% / 10% / 16,67% / 25,33% — ou por refinamento real), **tamanho do esquadrão** ($1$ a $4$ jogadores com a mesma relíquia/refinamento) e **número de missões realizadas** ($m$);
  - Calcula em tempo real:
    - Chance em **uma missão**: $P_{\text{missão}} = 1 - (1 - p)^k$ (onde $k \in \{1..4\}$);
    - Chance **acumulada** após $m$ missões: $P_{\text{acum}} = 1 - (1 - p)^{k \cdot m}$;
    - **Total de relíquias gastas pelo grupo** ($k \cdot m$);
    - **Missões necessárias para alcançar 95%** (e 99%): $\lceil \frac{\ln(0,05)}{k \cdot \ln(1 - p)} \rceil$.

### 2.13 Mercado & Economia (`warframe.market` API v2 + Ducanator)
- **Status:** `Importante (v1.1)` · **Prioridade:** Importante (v1.1)
- **Dependências:** `api.warframe.market/v2` (+ fontes complementares se disponíveis; cache obrigatório em `cache.db`), IDs canônicos
- **Descrição:**
  - Consulta controlada com rate limiter ($\le 3$ req/s) e exibição transparente do horário da última atualização;
  - Exibe **menor preço anunciado e mediana 48h lado a lado** (além de venda rápida, set completo vs. soma das peças avulsas, quantidade de vendedores e **Ducanator — Platina por Ducat**);
  - Destaca oportunidades no próprio inventário (apenas no **Excedente para venda**) sem nunca impedir a abertura do app se o Market estiver fora do ar.

### 2.14 Mundo em Tempo Real (WorldState)
- **Status:** **Baro Ki'Teer:** `Importante (v1.1)` · **Fissuras, Ciclos, Incursão e Arconte:** `Mais tarde (pós-v1.1)`
- **Dependências:** Endpoint WorldState *(formato e estabilidade a validar na Fase 0)*, `cache.db`
- **Descrição:**
  - **Baro Ki'Teer (`v1.1`):** contador de chegada e lista de itens comparada ao Ducanator;
  - **Fissuras, Ciclos, Sortie, Archon Hunt e Invasões (`Mais tarde`):** Fissuras do Void (Normal e Steel Path) com filtro pelo estoque/wishlist e projeção na camada de Fissuras do Mapa Estelar + ciclos de mundo aberto.

### 2.15 Construtor e Recomendador de Builds pelo Inventário de Mods *(Novo — Pedido do Usuário)*
- **Status:** `Importante (v1.1)` · **Prioridade:** Importante (v1.1)
- **Dependências:** Catálogo de Warframes/Armas/Mods (`ExportUpgrades`), Inventário de Mods (quantidade + rank), Drop Tables / Mapa Estelar
- **Descrição:**
  - Construtor de builds para Warframes e armas integrando capacidade/polaridades;
  - **Recomendação inteligente pelo seu inventário:** sugere as melhores builds possíveis usando **apenas os Mods que você já possui** (respeitando o rank atual no seu inventário);
  - **Sugestão de farm de upgrade:** quando existir um Mod de grande impacto na build que ainda falta, mas é **fácil/rápido de conseguir** (alta chance de drop / missão acessível no Mapa Estelar / custo baixo), o sistema aponta o impacto esperado e indica onde farmá-lo no Mapa Estelar.

### 2.16 Configurações, Internacionalização (i18n) & Backups
- **Status:** `Existente` (JSON v1 em `inventario.js`) → `Essencial (v1.0)`
- **Prioridade:** Essencial (v1)
- **Descrição:** Painel para escolher **Idioma da Interface** (`PT-BR`, `EN`), **Idioma dos Itens/Missões** (`PT-BR` ↔ `EN` independente), **Tema Visual** (`Escuro Orokin` ↔ `Claro Orokin Ivory`), preferência de movimento reduzido, backups automáticos rotacionados em `usuario.db` (no modo local) e exportação/importação JSON portável (inclusive para o modo web).

### 2.17 Pós-v1.1 / v2+: Hospedagem Web → Desktop (Tauri) + Recursos "Mais Tarde"
- **Status:** `Mais tarde (v2+)` · **Prioridade:** Pós-v1.1
- **Inclui:**
  - Publicação do servidor Rust como **site web hospedado** para você e amigos/clã (com armazenamento pessoal no navegador do visitante);
  - Empacotamento desktop com **Tauri** para Linux (AppImage/`.deb`) e Windows (`.msi`/`.exe`) reutilizando o `core` Rust;
  - **Forja / Foundry Helper**, **Editor Visual do Mapa Estelar**, **Riven Grader / organizador**, **Histórico de preços e Trade Log**, **Notificações**, **Ordens 1-clique no `warframe.market`** e estudos opcionais de **`EE.log`** e **Overlay OCR externo** (sujeito a viabilidade técnica Wayland/X11/Windows e análise prévia dos Termos de Uso).
