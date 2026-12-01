# DESIGN_SYSTEM — Identidade Visual Unificada do Arquivo Prime

> **Diretriz visual:** O **Mapa Estelar** (`/mapa-estelar-beta/`) é a âncora estética de toda a plataforma. Nenhuma tela deve parecer um dashboard corporativo genérico: toda a interface compartilha a atmosfera espacial, tipografia condensada, acentos em **Ouro Orokin**, **Ciano Void** e painéis translúcidos com borda técnica superior dourada.

---

## 1. Auditoria da Base Visual Existente

Comparativo exato entre os dois estilos atuais no workspace para consolidar o sistema definitivo:

| Elemento | Mapa Estelar (`mapa.css` + `cena.js`) | App Principal (`arquivo-prime.css`) | **Decisão Design System v2** |
| --- | --- | --- | --- |
| **Fundo espacial** | `#080d13` + shader/gradiente radial `#213f47 → #0a1824 → #060b13` | `#0b0f14` + glow topo `#18233470` | **Adotar `#080d13` com atmosfera radial sutil do Mapa Estelar** |
| **Superfícies** | `#0c131a` (barras) e `#0e1720ef` (painéis) | `#0e141c` (sidebar) e `#131a24` / `#18212e` | **Painéis translúcidos `#0e1720eb` com linha `#283d46` e topo dourado `#b39764`** |
| **Acentos primários** | `--gold: #f0d398` · `--cyan: #a7e0e5` | `--gold: #e8c26b` · `--blue: #7db5e8` | **Unificar em `--gold: #f0d398` (Ouro) + `--cyan: #a7e0e5` (Ciano Void)** |
| **Geometria** | Cantos vivos técnicos (`0–2px`), losango 45° `.brand-icon` / `.key-mark` | Cantos `7–10px` e `.brand-mark` losangular | **Priorizar cantos técnicos (`2px`–`4px`) com bordas finas `1px` e marca losangular** |
| **Tipografia** | `Barlow Condensed` (600, display) + `DM Sans` (400–900, corpo) | `Barlow Condensed` (600/700) + `DM Sans` (400–700) | **Padronizar as duas fontes locais (`woff2`) + `tabular-nums` em números/chances/preços** |
| **Animações** | Quintic ease-in-out (`980ms`/`400ms`) + `prefers-reduced-motion` | Transições `0.12s` e hover sutil | **Transições rápidas (`140ms`) na UI densa + câmera suave no mapa + `reduced-motion`** |
| **Ativos do jogo** | `19` planetas `.webp` + `509` ícones `.webp` `72×72` | `23` planetas + `8` ícones base | **Unificar acervo em `assets/` com lazy/eager consciente e zero SVGs genéricos para itens** |

---

## 2. Tokens Definitivos (Tema Escuro Padrão & Tema Claro)

### 2.1 Tema Escuro — *Obsidian & Orokin Void* (Padrão)
```css
:root[data-theme="dark"] {
  color-scheme: dark;
  --bg-void: #080d13;
  --bg-chrome: #0c131a;
  --bg-panel: rgba(14, 23, 32, 0.92);
  --bg-panel-elevated: rgba(20, 32, 44, 0.96);
  --bg-inset: #0a1118;
  --border-subtle: #243640;
  --border-strong: #43555c;
  --border-accent-top: #b39764;

  --text-primary: #ecf1ee;
  --text-secondary: #a4b4ba;
  --text-muted: #718890;

  --accent-gold: #f0d398;
  --accent-gold-strong: #e9cf9a;
  --accent-cyan: #a7e0e5;

  --status-success: #6fd4a8;
  --status-warn: #f5c66c;
  --status-danger: #eb8e8e;
  --status-vaulted: #96a4b3;

  --era-lith: #d8a36c;
  --era-meso: #8fb8d8;
  --era-neo: #6fd1b2;
  --era-axi: #f0c96e;
  --era-vanguard: #c79ef5;
  --era-requiem: #e68696;
}
```

### 2.2 Tema Claro — *Orokin Ivory* (WCAG AA)
Desenhado para alta legibilidade diurna mantendo o mesmo DNA Orokin/Ciano. **Regra importante:** o palco WebGL espacial do Mapa Estelar permanece sempre em fundo escuro cósmico (por natureza física do espaço e legibilidade dos nós luminosos), enquanto barras, menus, cartões, tabelas e fichas assumem a paleta clara *Orokin Ivory*.

```css
:root[data-theme="light"] {
  color-scheme: light;
  --bg-void: #eef1f4;
  --bg-chrome: #ffffff;
  --bg-panel: rgba(255, 255, 255, 0.95);
  --bg-panel-elevated: #f7f9fb;
  --bg-inset: #e4e9ee;
  --border-subtle: #cfd8e0;
  --border-strong: #9fb0bd;
  --border-accent-top: #8f6b29;

  --text-primary: #141c24;
  --text-secondary: #435361;
  --text-muted: #647685;

  --accent-gold: #8a6420;       /* contraste ≥ 4.5:1 sobre claro */
  --accent-gold-strong: #c99d4c;
  --accent-cyan: #156d78;       /* ciano escuro acessível sobre claro */

  --status-success: #1b7a52;
  --status-warn: #9c6514;
  --status-danger: #b53a3a;
  --status-vaulted: #5b6977;
}
```

---

## 3. Tipografia e Hierarquia

- **Display / Títulos:** `"Barlow Condensed"`, weights `600`/`700`, maiúsculas para kickers/etiquetas (`letter-spacing: 0.14em–0.18em`), títulos grandes `clamp(28px, 3vw, 48px)` com `line-height: 0.95` nos painéis e `clamp(44px, 5.4vw, 82px)` no Mapa Estelar.
- **Corpo e Dados:** `"DM Sans"`, `14px` base (`line-height: 1.45`), `12px–13px` em linhas densas de tabelas.
- **Identificadores Técnicos / Códigos:** `ui-monospace` (`11px`, cor `--accent-cyan`) para `SolNode26`, slugs de relíquias e timestamps.
- **Números:** `font-variant-numeric: tabular-nums` obrigatório em chances (`7,69%`), Platina (`45 pl`), Ducats (`100`), níveis e contagens de estoque (`2/4`).

---

## 4. Componentes Principais

### 4.1 App Shell Unificado
- **Sidebar colapsável** (largura padrão `240px`, modo compacto `64px` ou gaveta em `< 920px`) com grupos claros:
  - `Geral` (Dashboard, Mapa Estelar, Mundo ao Vivo)
  - `Catálogo & Wiki` (Busca Global, Equipamentos, Mods & Arcanes, Relíquias, Recursos & Inimigos)
  - `Meu Progresso` (Coleção & Inventário, Lista de Desejos, Forja, Maestria)
  - `Otimização` (Planejador de Farm, Economia & Mercado)
  - `Sistema` (Importar/Exportar/Backups, Configurações)
- **Topbar unificada (`58px`):** breadcrumbs da rota atual, barra de busca global (`/` ou `Ctrl+K`) com atalho visual, indicador de status de dados/cache, seletor rápido de Tema e Idioma, e botão **"Modo Imersivo"** quando o Mapa Estelar estiver ativo.

### 4.2 Painéis Translúcidos Orokin (`.prime-panel`)
- Borda `1px solid var(--border-subtle)`, acento superior `border-top: 2px solid var(--border-accent-top)`, sombra suave, cabeçalho com **eyebrow** em dourado e título em `Barlow Condensed`.

### 4.3 Carta Completa de Mod (Estilo In-Game)
Inspirada diretamente na imagem de referência (`Parry`) enviada pelo usuário:
- **Proporção vertical 5:7** (`~220px × 310px` no destaque / `~140px × 198px` em grades), com variantes de moldura e gradiente por raridade:
  - `Comum`: moldura Bronze acobreado (`#9a6f4b`)
  - `Incomum`: moldura Prata metálica (`#b8c7d1`)
  - `Raro`: moldura Ouro luminoso (`#e4be6c`)
  - `Primed`: moldura Platina azulada (`#cbe4f2`)
  - `Riven / Archon / Galv`: moldura Roxo/Crimson/Turquesa específica
- **Estrutura da Carta:**
  1. **Topo direito:** número do **Dreno** (`7`) + **ícone oficial de Polaridade** (`Madurai`, `Vazarin`, `Naramon`, `Zenurik`, `Penjaga`, `Umbra`, `Aura`);
  2. **Metade superior:** recorte da arte oficial do Mod (`itens/mods/*.jpg`) com vinheta e brilho de fundo;
  3. **Corpo inferior:** Nome do Mod em destaque + descrição real com valores calculados dinamicamente para o **Rank selecionado**;
  4. **Etiqueta chanfrada** de compatibilidade (`MELEE`, `WARFRAME`, `RIFLE`, `COMPANION`);
  5. **Base:** fileira de **Rank Pips** (estrelas/círculos acesos conforme rank selecionado pelo slider interativo).

### 4.4 Hover Card Rico (Prévia Universal de Item)
- Acionado com hover (`~120ms` delay) ou foco no nome/miniatura de qualquer item (em tabelas de drop, receitas, inventário ou mercado);
- Mostra imagem ampliada (`64×64` ou Carta de Mod reduzida), tipo (`Mod`, `Relíquia`, `Diagrama`, `Recurso`, `Set`), resumo funcional, posse atual (`Você possui: 2`), valor médio em Platina/Ducats e ação **"Clique para abrir ficha"**.

### 4.5 Legenda Visual do Mapa Estelar
Drawer ou pílula fixa recolhível exibindo todos os símbolos usados no globo:
- Losango Ciano (Missão Padrão) · Losango Azul-Claro (Defesa) · Losango Dourado com anel (Interferência) · Círculo Carmesim (Chefe/Assassinato) · Losango Vinho (Setor Negro) · Losango Ciano Brilhante (Archwing) · Triângulo Branco (Paisagem Livre) · Ícone de Fenda (Fissura Ativa) · Halo Dourado (Selecionado / Meta de Farm).

### 4.6 Estados Obrigatórios de Interface
Todo componente conectado a dados assíncronos ou externos implementa 5 estados visuais claros:
1. **Carregamento / Skeleton:** placeholder estrutural sem saltos de layout (CLS ≈ 0);
2. **Vazio acionável:** nunca tela em branco — orienta o usuário (ex.: *"Sua Lista de Desejos está vazia — explore Warframes para marcar um objetivo"*);
3. **Offline / Sem Rede:** banner discreto no topo da ficha indicando *"Modo offline — usando banco e cache locais"*;
4. **Cache antigo (`Stale`):** badge amarelo/âmbar com timestamp (`Atualizado há 6h · Última consulta falhou; usando snapshot local`);
5. **Erro localizado:** nunca derruba a página inteira; permite tentar novamente apenas o widget afetado (ex.: `warframe.market`).

---

## 5. Responsividade e Interação

| Breakpoint | Comportamento do Shell | Mapa Estelar | Tabelas e Cartas |
| --- | --- | --- | --- |
| `>= 1280px` | Sidebar fixa (`240px`) + workspace amplo | Painéis flutuantes esquerda/direita sem cobrir o globo | Grade de 3–4 colunas |
| `751px – 1279px` | Sidebar colapsável em ícones (`64px`) | Painéis estreitados (`216px`) + recolhimento automático ao abrir ficha | Grade de 2–3 colunas |
| `<= 750px` | Bottom/Drawer nav + header compacto | Palco 3D/2D no topo (`390–430px`) + prévia/recursos/ficha empilhados abaixo em fluxo (sem sobrepor nós!) + prévia no 1º toque | Grade 1–2 colunas, scroll horizontal zero (`scrollWidth <= innerWidth`) |
