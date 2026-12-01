# UI_UX — Arquitetura de Navegação, Mapa Estelar e Especificação das 17 Telas

---

## 1. Estrutura Global de Navegação e Rotas

A aplicação opera com roteamento SPA unificado em `http://localhost:8080/` (preservando compatibilidade de redirecionamento da rota experimental `/mapa-estelar-beta/` durante a transição):

- **Topbar persistente (exceto quando Mapa está em Modo Imersivo):** Marca losangular `ARQUIVO PRIME`, Breadcrumb, Busca Global (`Ctrl+K` / `/`), Pílula de Mundo (ex.: `Cetus: Dia · Baro: Em 3d`), Seletor de Idioma (`PT-BR`/`EN`), Seletor de Tema (`Escuro`/`Claro`) e status do servidor local.
- **Sidebar esquerda (recolhível):** Agrupamento em `Geral`, `Enciclopédia`, `Meu Progresso`, `Estratégia & Economia` e `Sistema`.
- **Deep-linking compartilhável:** todas as telas e fichas aceitam URL direta (ex.: `/mapa/terra/SolNode26`, `/item/wf:mag-prime`, `/item/mod:reflex-guard`, `/planejador`).

---

## 2. Planejamento Profundo do Mapa Estelar (`/mapa`)

### 2.1 Dois Modos Complementares
1. **Modo Integrado (padrão dentro do site):** exibe Sidebar recolhível + Topbar + Palco Three.js do Sistema de Origem, permitindo alternar rapidamente entre Dashboard, Planejador e Mapa sem perder contexto.
2. **Modo Imersivo (Tela Cheia):** oculta Sidebar (mantendo apenas barra superior discreta ou flutuante + botão `Sair do Modo Imersivo` / `F11`), maximizando a viewport exatamente como a tela de Navegação do Warframe.

### 2.2 Soluções Visuais & Técnicas Planejadas
- **Resolução de sobreposições (planetas, nós, rótulos e painéis):**
  - Zona segura automática (*viewport safe insets*) descontando largura dos painéis ativos (`#node-preview`, `#resources`, `#mission-panel`) ao calcular distância e centro da câmera `target()`;
  - Escolha automática de `labelSide` (`left`/`right`) + algoritmo leve de desvio de rótulos quando dois nós ficam próximos em zoom intermediário;
  - Em desktop, abrir a ficha de missão recolhe/oculta o painel lateral de recursos para manter a esquerda totalmente livre ao globo.
- **Painéis recolhíveis e adaptáveis:** botões de recolher nas gavetas de Camadas, Prévia e Recursos/Missões para quem prefere ver o planeta limpo.
- **Zoom, enquadramento, hitboxes e legibilidade:**
  - Zoom por scroll/pinch dentro do planeta + clique em nó ou planeta com área de toque/clique mínima (`32×32px` lógica com hit-area invisível);
  - Suporte a foco claro de teclado (`Tab`, setas entre nós vizinhos na Fase 3+, `Enter`, `Esc`).
- **6 Camadas Independentes (Barra de Camadas no topo direito/esquerdo do mapa):**
  1. `Recursos` (ícones materiais do planeta);
  2. `Drops & Relíquias` (acende nós onde dropa o item ou era escolhida — Lith/Meso/Neo/Axi/Aya);
  3. `Fissuras Ativas` *(fonte externa WorldState)*;
  4. `Objetivos de Farm` (destaca rotas para os itens da sua Lista de Desejos);
  5. `Progresso no Mapa` (nós Normal e Percurso de Aço concluídos);
  6. `Eventos & Alertas` *(fonte externa WorldState — Baro, Invasões, Sortie)*.
- **Legenda:** Painel compacto expansível explicando cada ícone, cor de conexão e indicador de camada.

### 2.3 Editor Visual do Mapa (`Modo Editor`)
- Ativado por botão explícito na barra do mapa (`Editar Layout`), com barra dedicada no topo:
  - **Visão do Sistema:** arrastar qualquer um dos 19 planetas, ajustar slider/alça de tamanho, visualizar conexões entre planetas;
  - **Visão de Planeta:** arrastar nós já mapeados, clicar em qualquer um dos **11 nós `a validar`** na lista lateral e **clicar no globo para posicioná-lo**, alternar `Rótulo Esquerda/Direita`, e modo `Conectar/Desconectar Arestas`;
  - **Controles obrigatórios:** `Desfazer (Ctrl+Z)`, `Refazer (Ctrl+Y)`, `Prévia (oculta gizmos)`, `Salvar` (grava em `usuario.db`), `Exportar JSON` e `Restaurar Padrão Oficial` (apaga apenas os overrides de `usuario.db`);
  - **Isolamento de segurança:** alterar posições ou arestas cosméticas **jamais** edita `node_id`, facção, nível ou `mission_rewards` em `catalogo.db` usados pelo Planejador.

---

## 3. Wireframes Estruturais das Principais Telas

*(Protótipo navegável de alta fidelidade disponível em [prototipo-visual.html](./wireframes/prototipo-visual.html))*

### 3.1 Wireframe — Dashboard (`/`)
```text
+---------------------------------------------------------------------------------+
| [<>] ARQUIVO PRIME  |  [ Buscar Warframe, Mod, Relíquia, Nó... (/) ] | ☀ | PT |
+--------------+------------------------------------------------------------------+
| GERAL        | DASHBOARD TENNO                                   [Modo Imersivo]|
| > Dashboard  | +-------------------+ +-------------------+ +------------------+ |
|   Mapa Estel.| | METAS ATIVAS (3)  | | PRONTOS P/ FORJA  | | EXCEDENTE MARKET | |
|   Mundo Vivo | | Gauss Prime  75%  | | 2 Warframes       | | ~340 pl (14 un.) | |
| ENCICLOPÉDIA | | Acceltra P.  50%  | | 4 Armas Prime     | | +415 Ducats alt. | |
|   Catálogo   | +-------------------+ +-------------------+ +------------------+ |
|   Mods/Arc.  |                                                                  |
|   Relíquias  | RECOMENDADO FARMAR AGORA (Planejador + Mundo Vivo)               |
| PROGRESSO    | +--------------------------------------------------------------+ |
|   Inventário | | 1. Void · Ukko (Captura · ~1,5m) -> Meso/Neo  [Ver no Mapa] | |
|   Wishlist   | | 2. Fissura Lith Ativa · Earth/Lith (Defesa)   [2 Relíquias] | |
|   Forja & MR | | 3. Uranus · Ur (Interferência) -> Neo         [Ver no Mapa] | |
| ESTRATÉGIA   | +--------------------------------------------------------------+ |
|   Planejador |                                                                  |
|   Economia   | CICLOS & EVENTOS (Cache: há 2 min)                               |
| SISTEMA      | [Cetus: Noite 18m] [Vallis: Frio 7m] [Baro: Relay Orcus 1d 4h]   |
+--------------+------------------------------------------------------------------+
```

### 3.2 Wireframe — Mapa Estelar Integrado + Camadas + Editor (`/mapa`)
```text
+--------------+------------------------------------------------------------------+
| Sidebar      | [Camadas: [x]Drops [x]Objetivos [ ]Fissuras [ ]Progresso] [Legenda]|
| (Recolhível) | [Modo Imersivo]  [Modo Editor]   (Se Editor ativo: Desfazer|Salvar)|
|              +------------------------------------------------------------------+
|              | TERRA · Grineer · 15 no mapa · 1 a validar         [Recursos  >] |
|              |                                                    +-----------+ |
|              | +-------------+         . Eurasia                  | Ferrita   | |
|              | | PRÉVIA      |      ^ Plains of Eidolon           | Rubedo    | |
|              | | Lith        |    Mariana     Everest    Coba     | Neurôdes  | |
|              | | Defesa 2-5  |  E Prime  Mantle    Cervantes      | Detonite  | |
|              | | [Mod][Relic]|      *LITH*           Erpo         +-----------+ |
|              | | [Abrir ↗]   |        Cambria  Gaia   Oro / Tikal | Missões:  | |
|              | +-------------+                  Pacific           | Saya's [?]| |
|              | [<- Voltar ao sistema]                             +-----------+ |
+--------------+------------------------------------------------------------------+
```

### 3.3 Wireframe — Carta de Mod e Ficha de Item (`/item/mod:reflex-guard`)
```text
+--------------------------+------------------------------------------------------+
|   CARTA DO MOD (3D/UI)   | MOD · REFLEX GUARD                      [★ Desejar]  |
|  +--------------------+  | Raridade: Incomum · Polaridade: Vazarin (D) · Dreno 7|
|  |         [ 7 | (D) ]|  | Dreno Dinâmico: Rank [===o------] 5 / 10             |
|  |  +--------------+  |  | Efeito no Rank 5: +55% chance de Auto Parry          |
|  |  | ARTE OFICIAL |  |  +------------------------------------------------------+
|  |  +--------------+  |  | POSSE & MERCADO (Cache há 12m)                       |
|  |    Reflex Guard    |  | No estoque: 3 cópias | Mediana Market: 4 pl (18 vend.)|
|  |  +55% Auto Parry   |  +------------------------------------------------------+
|  |   [   WARFRAME   ] |  | ONDE DROPA (Tabelas Oficiais DE)                     |
|  +--------------------+  | - Terra · Lith (Defesa, Rot A) -> 9,09%  [Ver Mapa]  |
|     • • • • • • ○ ○ ○ ○  | - Saturno · Helene (Rot A)     -> 6,25%  [Ver Mapa]  |
+--------------------------+------------------------------------------------------+
```

---

## 4. Especificação Completa das 17 Páginas / Módulos

| # | Tela | Objetivo Principal | Componentes-Chave | Interações & Filtros | Fontes & Dependências | Comportamento Offline & Estados | Integração Cruzada |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **1** | **Dashboard** | Resumo acionável de farm, forja e trade | Cards KPI, Top Missões do Planejador, Fissuras Compatíveis, Ciclos | Clique abre meta/nó no Mapa ou ficha | `usuario.db`, `catalogo.db`, `cache.db` | Works 100% para Metas/Forja; Ciclos/Market indicam cache antigo | Puxa dados de todos os domínios |
| **2** | **Mapa Estelar** | Exploração espacial e tática de farm/eventos | Palco Three.js + Canvas, Camadas, Legenda, Prévia, Ficha, Editor Visual | Zoom, drag (editor), hover/toque, teclado, 6 camadas | `ExportRegions`, Drop Tables, `usuario.db` (layout), WorldState | 100% offline para nós/drops/layout; Fissuras exibem aviso se offline | Abre item direto no Arquivo Prime; recebe filtro do Planejador |
| **3** | **Enciclopédia Global** | Porta de entrada única de busca | Campo instantâneo FTS5, Abas por categoria, Hover Card rico | Busca por nome PT/EN, tipo, era, maestria, vaulted | `catalogo.db` (FTS5 + traduções) | 100% offline | Cada resultado leva à ficha detalhada ou ao Mapa |
| **4** | **Warframes, Armas e Companheiros** | Consultar atributos, receita e progresso (Prime e Base) | Hero do equipamento, barra de posse de peças, árvore de receita, fontes | Filtro por categoria, Prime vs Base, Vaulted, Construível | `ExportWarframes/Weapons/Sentinels`, `ExportRecipes`, Wiki | 100% offline; texto lore da Wiki cacheado | Atualiza Wishlist, Forja, Maestria, Inventário |
| **5** | **Mods e Arcanes** | Inspecionar efeitos reais por rank e onde farmar | Carta Completa de Mod (estilo in-game), slider de rank, tabela de drop | Filtro por raridade, polaridade, compatibilidade, apenas não obtidos | `ExportUpgrades` *(Fase 0)*, artes locais `1280` mods, Drop Tables | 100% offline com artes locais | Link direto para nós no Mapa e cotação Market |
| **6** | **Relíquias** | Gerenciar catálogo (em rotação/vaulted/Varzia) | Cards codificados por Era, barra de 4 refinamentos, status rotação | Busca código/recompensa, filtro Era, Em rotação vs Vaulted | `ExportRelicArcane`, `warframe.json`, Drop Tables, `usuario.db` | 100% offline | Integra Simulador, Mapa ("Onde farmar") e Inventário |
| **7** | **Recursos e Inimigos** | Ver retratos, fraquezas e locais de farm | Ficha de inimigo com retrato + defesas + drops; ficha de recurso + receitas | Filtro por planeta, facção, recurso raro | `enemyModTables`, `enemyBlueprintTables`, Wiki (`cache.db`) | Drops 100% offline; se retrato não estiver em cache, usa emblema da facção | Link para nós do planeta no Mapa e receitas na Forja |
| **8** | **Inventário & Coleção** | Controlar tudo que possui e separar venda de uso | Grade/tabela com +/- rápido, badge `Reservado Coleção` vs `Excedente Venda` | Filtro por categoria, só duplicatas vendáveis, só em progresso | `usuario.db`, `catalogo.db`, Market (colunas opcionais de valor) | 100% offline | Origem de eventos que atualiza Planejador, Forja e Economia |
| **9** | **Lista de Desejos** | Organizar objetivos ativos de farm | Lista priorizável (`Alta/Normal/Baixa`), barra de conclusão automática | Reordenar prioridade, definir qtd alvo, filtrar por faltantes | `usuario.db`, `catalogo.db` | 100% offline | Alimenta Planejador, Dashboard e camada `Objetivos` do Mapa |
| **10** | **Forja** | Saber o que pode ser fabricado agora | Abas `Pronto p/ Construir`, `Falta 1 Peça`, `Todas Receitas`, árvore de materiais | Filtro por construível agora, créditos necessários, tempo | `ExportRecipes`, `usuario.db` | 100% offline | Botão "Marcar como construído" consome peças no inventário e atualiza MR |
| **11** | **Maestria (MR)** | Acompanhar XP e itens pendentes | Barra de progresso de MR por faixa (Equipamentos/Intrinsics/Mapa), filtros | Filtro por `Não masterizados`, `Construíveis agora`, maior XP pendente | `usuario.db` (`mastered` manual), `catalogo.db` | 100% offline | Integra Coleção e Wishlist |
| **12** | **Planejador de Farm** | Decidir a melhor missão por hora para suas metas | Ranking por Eficiência/h, tabela comparativa AABC, filtro de estoque | Ordenar: Mais rápido/h, Maior chance, Menor custo, Maior Platina | `catalogo.db` (drops + durações editáveis), `usuario.db`, Market | 100% offline (exceto ordenação por Platina se sem cache) | Botão `"Acender no Mapa Estelar"` destaca nós vencedores |
| **13** | **Simulador de Relíquias** | Calcular probabilidade real de esquadrão/missões | Controles de chance (2/4/6/10% ou relíquia), esquadrão 1–4, missões N, meta 95% | Simulação interativa em tempo real | Matemática pura em `core` | 100% offline | Embutido nas fichas de Relíquia e Planejador |
| **14** | **Mercado & Economia** | Avaliar excedentes e comparar Platina vs Ducat | Tabela `Menor`, `Mediana`, `Venda Rápida`, `Set vs Peças`, `Plat/Ducat` | Filtro por apenas itens no meu excedente, min vendedores, min Platina | `api.warframe.market/v2` (`cache.db`), `usuario.db` | Exibe snapshot salvo + timestamp e botão atualizar; erro externo não trava | Calcula sobre o excedente calculado pelo Inventário/Coleção |
| **15** | **Mundo em Tempo Real** | Fissuras compatíveis, Ciclos, Baro e Eventos | Cards de Ciclos com contagem regressiva, tabela Fissuras (Normal/Steel Path) | Destacar `Compatíveis com meu estoque`, filtrar por Era e missão rápida | WorldState (`cache.db`), `usuario.db` | Timers expirados exibem `"Aguardando reconexão"`; sem Internet informa estado offline | Fissuras compatíveis alimentam Dashboard e camada no Mapa |
| **16** | **Configurações** | Idioma, tema, acessibilidade e caminhos locais | Seletores `Idioma UI`, `Idioma Itens`, `Tema`, `Movimento Reduzido`, pastas SO | Troca ao vivo persistida em `usuario.db` | `usuario.db`, `i18n/*.json` | 100% offline | Altera renderização global sem alterar IDs canônicos |
| **17** | **Importar/Exportar, Backups & App Desktop** | Segurança de dados e futuro Tauri | Backup em 1 clique, lista de snapshots automáticos, Import/Export JSON v2 | Prévia de diferenças antes de aplicar importação, restauração segura | `usuario.db` (`backups/`) + `localStorage` legado | 100% offline | Sincroniza estado completo (Inventário + Mapa + Progresso) |
