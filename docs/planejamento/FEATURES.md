# FEATURES — Catálogo Completo de Funcionalidades

> **Convenção de Status:**
> - `Existente`: já funciona hoje no repositório atual (`warframe-api/`)
> - `Aprimorar`: existe parcialmente e precisa evoluir em UX, robustez ou dados
> - `Novo (v1.0)`: planejado para integrar a versão 1.0 completa
> - `Pós-1.0`: planejado para fases futuras após estabilização da v1.0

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
- **Status:** `Existente` (`/mapa-estelar-beta/`, Three.js, 19 planetas, 249 nós) → `Aprimorar`
- **Prioridade:** Crítica
- **Dependências:** `catalogo.db` (nós e drop tables reais), `usuario.db` (layout cosmético, progresso do usuário), Planejador, WorldState
- **Sub-funcionalidades:**
  1. **Modo Imersivo (tela inteira)** e **Modo Integrado (dentro do App Shell)** com transição sem recarregar estado;
  2. **Sistema Solar fiel** preservando fundo estrelado/nebulosa, texturas `.webp` atuais e anéis/silhuetas não circulares;
  3. **Correção de sobreposições, zoom, enquadramento, hitboxes e contrastes** (especialmente em planetas densos como Saturno, Júpiter, Urano e Terra, e em mobile/toque);
  4. **Painéis recolhíveis e adaptáveis** (prévia lateral esquerda, recursos/missões direita, ficha detalhada);
  5. **Legenda explícita** de tipos de nó (Padrão, Defesa, Chefe/Assassinato, Setor Negro, Archwing, Paisagem Livre, Interferência, Fissura, Nó meta da comunidade);
  6. **6 Camadas independentes ligáveis:**
     - `Recursos` (ícones dos 4 materiais do planeta);
     - `Drops & Relíquias` (destaque de nós que dropam o item/era selecionado);
     - `Fissuras Ativas` *(dep. externa)*;
     - `Objetivos de Farm` (cruzado com Lista de Desejos);
     - `Progresso no Mapa` (nós concluídos/dominados no Normal e Percurso de Aço marcados manualmente pelo jogador);
     - `Eventos / Invasões / Baro` *(dep. externa)*;
  7. **Editor Visual do Mapa:** modo dedicado para arrastar planetas (visão geral), arrastar nós e posicionar os 11 nós `a validar`, editar lado do rótulo (`esquerda`/`direita`), criar/remover arestas entre nós, com **Desfazer / Refazer**, **Prévia**, **Salvar em `usuario.db`**, **Exportar JSON** e **Restaurar padrão oficial**. Alterações do editor ficam isoladas em `usuario.db` e **nunca** alteram os IDs ou drop tables reais usadas pelo Planejador.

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
- **Status:** `Novo (v1.0)` · **Prioridade:** Alta
- **Dependências:** `ExportUpgrades` *(viabilidade do parser completo a confirmar na Fase 0)*, 1.280 artes locais de Mods + arcanes, Wiki cache
- **Descrição:**
  - Nas tabelas de drop e prévias: etiqueta explícita `Mod` / `Arcano`, hover ampliado e clique abrindo ficha completa;
  - **Carta de Mod fiel ao jogo** (inspirada na referência enviada de `Parry`): moldura diferenciada por raridade (**Comum/Bronze, Incomum/Prata, Raro/Ouro, Primed/Platina, Riven/Roxo**), dreno dinâmico + ícone oficial de polaridade, arte oficial em destaque, nome, descrição calculada dinamicamente via slider de Rank (`0` até máximo), etiqueta de compatibilidade (`MELEE`, `WARFRAME`, `RIFLE`, etc.) e bolinhas de rank luminosas na base;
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

### 2.8 Inventário e Coleção (Separação Coleção vs. Venda)
- **Status:** `Existente` (`inventario.js`: 162 Primes + relíquias) → `Aprimorar (v1.0)`
- **Prioridade:** Crítica
- **Dependências:** `usuario.db`, Sistema de IDs Canônicos
- **Descrição:** Estoque unificado de peças Prime, conjuntos prontos, relíquias por refinamento e itens selecionados pelo jogador. Introduz distinção explícita entre:
  - **Reserva de Coleção / Forja:** unidades necessárias para completar itens ainda não construídos/desejados (protegidas contra venda acidental);
  - **Excedente para Venda / Ducat:** unidades além da meta, calculadas automaticamente e espelhadas no módulo de Economia.

### 2.9 Lista de Desejos e Objetivos de Farm
- **Status:** `Novo (v1.0)` · **Prioridade:** Alta
- **Dependências:** Catálogo, Inventário, Planejador
- **Descrição:** O jogador marca múltiplos Warframes, Armas, Mods ou Recursos como metas ativas (com prioridade Alta/Normal/Baixa). A lista deduz o que já existe no inventário e alimenta automaticamente o Dashboard, a camada `Objetivos de Farm` do Mapa Estelar e o Planejador multi-objetivo.

### 2.10 Forja e Rastreador de Maestria (MR)
- **Status:** `Novo (v1.0)` · **Prioridade:** Alta
- **Dependências:** `ExportRecipes`, inventário de peças, registro manual de itens já masterizados (sem sync automático com a conta do jogo)
- **Descrição:**
  - **Forja:** calcula com base nas peças registradas o que já está **"Pronto para construir"**, o que está **"Quase completo (falta 1 peça)"** e a árvore de sub-componentes;
  - **Maestria:** calcula MR atual estimada com base nos equipamentos marcados como masterizados pelo jogador, exibe progresso por categoria (`Warframes`, `Primárias`, `Secundárias`, `Corpo a corpo`, `Companheiros`, `Archwing/Necramech`), e sugere os próximos itens mais fáceis de obter para subir de rank.

### 2.11 Planejador de Farm Integrado ao Mapa Estelar
- **Status:** `Novo (v1.0)` · **Prioridade:** Crítica (Prioridade #1 estilo AlecaFrame)
- **Dependências:** `catalogo.db`, `usuario.db`, Mapa Estelar, Economia (opcional para ordenação por Platina)
- **Descrição:** Motor de decisão que cruza vários objetivos simultaneamente e pontua cada relíquia e missão considerando:
  - Chance oficial por rotação (`A/A/B/C`, caches, caçadas);
  - **Duração média estimada da missão** (ex.: Captura Void ~1,5–2 min vs. Defesa 20 ondas ~18–20 min) para calcular **itens/relíquias esperados por hora**, com opção do usuário personalizar tempos;
  - Estoque atual de relíquias do jogador (prioriza primeiro abrir o que você **já tem** no estoque vs. farmar relíquias novas);
  - Filtros e ordenação por: **Farm mais rápido (por hora)**, **Maior chance por tentativa**, **Menor custo** ou **Melhor retorno em Platina**;
  - Integração visual acendendo os nós recomendados diretamente no Mapa Estelar.

### 2.12 Simulador de Relíquias (Esquadrão, Missões e Meta de 95%)
- **Status:** `Novo (v1.0)` · **Prioridade:** Alta
- **Dependências:** Módulo matemático puro em `core`
- **Descrição:** Ferramenta interativa vinculada a cada relíquia e ao Planejador:
  - Separa explicitamente **chance individual do drop** (2% / 4% / 6% / 10% / 16,67% / 25,33% — ou por refinamento real), **tamanho do esquadrão** ($1$ a $4$ jogadores com a mesma relíquia/refinamento) e **número de missões realizadas** ($m$);
  - Calcula em tempo real:
    - Chance em **uma missão**: $P_{\text{missão}} = 1 - (1 - p)^k$ (onde $k \in \{1..4\}$);
    - Chance **acumulada** após $m$ missões: $P_{\text{acum}} = 1 - (1 - p)^{k \cdot m}$;
    - **Total de relíquias gastas pelo grupo** ($k \cdot m$);
    - **Missões necessárias para alcançar 95%** (e 99%): $\lceil \frac{\ln(0,05)}{k \cdot \ln(1 - p)} \rceil$.

### 2.13 Mercado & Economia (`warframe.market` API v2)
- **Status:** `Novo (v1.0)` · **Prioridade:** Alta (Prioridade #2 estilo AlecaFrame)
- **Dependências:** `api.warframe.market/v2` *(contrato e disponibilidade a monitorar; cache obrigatório em `cache.db`)*, IDs canônicos
- **Descrição:**
  - Consulta controlada com rate limiter ($\le 3$ req/s) e exibição transparente do horário da última atualização;
  - Distingue **menor preço anunciado**, **mediana dos anúncios online in-game selecionados**, **preço estimado para venda rápida**, **set completo vs. soma das peças avulsas**, **quantidade de vendedores** e **Platina por Ducat**;
  - Destaca oportunidades no próprio inventário (apenas no **Excedente para venda**) sem nunca impedir a abertura do app se o Market estiver fora do ar.

### 2.14 Mundo em Tempo Real (WorldState)
- **Status:** `Novo (v1.0)` · **Prioridade:** Média/Alta
- **Dependências:** Endpoint WorldState *(formato e estabilidade a validar na Fase 0)*, `cache.db`
- **Descrição:**
  - **Fissuras do Void ao vivo** (Normal e Steel Path), com destaque automático para **"Fissuras compatíveis com as relíquias que você quer abrir agora"** e projeção opcional sobre o Mapa Estelar;
  - **Ciclos de Mundo Aberto** (`Terra/Cetus`, `Vênus/Orb Vallis`, `Deimos/Cambion`, `Duviri`, `Zariman`), **Baro Ki'Teer**, **Sortie**, **Archon Hunt** e **Invasões**.

### 2.15 Configurações & Internacionalização (i18n)
- **Status:** `Novo (v1.0)` · **Prioridade:** Alta
- **Dependências:** Dicionários da UI + traduções em `catalogo.db`
- **Descrição:** Painel para escolher **Idioma da Interface** (`PT-BR`, `EN`, extensível), **Idioma dos Itens/Missões** (`PT-BR` ↔ `EN` independente, para facilitar trades), **Tema Visual** (`Escuro Orokin` ↔ `Claro Orokin Ivory`), preferência de movimento reduzido, diretório de dados/cache, confirmação opcional de limpeza do `localStorage` legado e gerenciamento de alertas visuais.

### 2.16 Importação, Exportação e Backups
- **Status:** `Existente` (JSON v1 em `inventario.js`) → `Aprimorar (v1.0)`
- **Prioridade:** Crítica
- **Descrição:** Backups automáticos e rotacionados de `usuario.db` no servidor Rust (antes de migrações, antes de importações grandes e em alterações de esquema), exportação JSON portável versionada contendo inventário + coleção + maestria + wishlist + layout do mapa, prévia detalhada de conflitos/itens desconhecidos antes de confirmar, e botão de restauração em 1 clique.

### 2.17 Aplicativo Desktop Multiplataforma Futuro (Tauri) + Recursos Pós-1.0
- **Status:** `Pós-1.0` (Fase 8) · **Prioridade:** Média (arquitetura preparada desde a Fase 1)
- **Inclui:**
  - Empacotamento desktop com **Tauri** para Linux (AppImage/`.deb`/`.tar.gz`) e Windows (`.msi`/`.exe`) reutilizando o `core` Rust;
  - Bandeja do sistema e notificações locais de ciclos/fissuras;
  - **Histórico de preços** local em `cache.db`;
  - **Calculadora de Void Traces** necessários para refinar relíquias da fila;
  - **Rastreador de Sindicatos**;
  - **Planejador de Builds** (simulador de mods/atributos);
  - **Auxiliar visual opcional por Captura/OCR de tela de Fissura**: sujeito obrigatoriamente a validação técnica prévia (captura em Wayland/X11/Windows + precisão OCR) e análise específica dos Termos de Uso antes de qualquer código ser escrito.
