# Relatório Técnico de Implementação — Arquivo Prime (Etapa 1 e Evoluções)

Este documento detalha tudo o que foi verificado, implementado, corrigido e testado até o momento no projeto **Arquivo Prime** (`/home/joaovt/Área de trabalho/warframe/warframe-api`).

---

## 1. Resumo Executivo e Escopo

O trabalho entregou integralmente a **Etapa 1** do plano original (`Plano-Arquivo-Prime-Web-Neon.md`), eliminou a obrigatoriedade do MySQL local com banco embutido em arquivo, aplicou um redesign de interface inspirado em ferramentas desktop como o AlecaFrame (**Obsidian & Orokin Void**) e adicionou um **Mapa Estelar interativo** integrado ao catálogo e às artes oficiais do Warframe.

### O que foi entregue
- **Etapa 0 (Verificação da base):** extração do `warframe-arquivo-prime.zip`, validação da subida do Spring Boot, carga do catálogo (`GET /api/catalogo`) e teste inicial de marcação da `Mag Prime`.
- **Etapa 1 (Minha coleção, Minhas relíquias e JSON v1):**
  - Estoque por quantidade de peças para todos os **162 itens Prime com receita** (Warframes, armas e companheiros).
  - Migração automática e única da chave legada `arquivo-prime.pecas-adquiridas.v1`.
  - Gerenciamento completo de relíquias com quantidades separadas para **Intacta**, **Excepcional**, **Impecável** e **Radiante**, incluindo relíquias fora da rotação.
  - Exportação e importação em JSON versionado (`arquivo-prime-inventario`, versão `1`), com resumo prévio, validação estrita e preservação do inventário atual em caso de erro.
- **Banco local embutido (H2):** substituição do MySQL obrigatório pelo H2 em arquivo (`./dados/warframe.mv.db`), mantendo compatibilidade com MySQL via variáveis de ambiente, além do script `./iniciar.sh`.
- **Redesign "Obsidian & Orokin Void" + correção dos seletores:** layout em App Shell com barra lateral fixa, barra de telemetria, dropdowns customizados acessíveis (`.af-select`) corrigindo o desalinhamento de `#catalog-sort` e `#catalog-availability`, e responsividade mobile.
- **Mapa Estelar interativo + artes oficiais:** 23 regiões planetárias (`.webp`) e 8 ícones oficiais (`.webp`) extraídos via `PublicExport`, com análise real do pool de drops, nós meta da comunidade e explicação de exceções (`Meso K9`, `Neo V9`, `Meso E8`).

### Fora do escopo atual (próximas etapas)
Conforme solicitado, permanecem para as etapas seguintes:
- **Etapa 2:** Planejador de farm (cálculo de probabilidade acumulada `1 - (1 - p)^n`, simulação de esquadrão e priorização automática do que falta na coleção).
- **Etapa 3:** Painel de fissuras em tempo real ("Agora no Warframe" / WorldState).

---

## 2. Etapa 0 — Extração e Verificação da Base

Antes de qualquer alteração no código, o projeto base foi extraído para `/home/joaovt/Área de trabalho/warframe/warframe-api/` e validado no estado original:

1. **Build inicial:** `mvn test package` concluiu com `BUILD SUCCESS` (0 testes Java em `src/test/`).
2. **Subida inicial com MySQL 8.4 + Spring Boot:**
   - `GET /` retornou o HTML inicial da aplicação.
   - `GET /api/catalogo` retornou o catálogo com `versao: 2`, `191` itens, `801` relíquias, `178` entradas de fontes de Aya e rotação `"Sevagoth Prime & Hydroid Prime"` (6 relíquias até `2027-01-07T19:20:00+00:00`).
3. **Verificação inicial de UI (Brave headless):**
   - `cardCount: 16` na listagem inicial.
   - Marcação de `mag-prime:diagrama` alterou o contador para `1/4` (`countBefore: "1/4"`), gravou na chave `arquivo-prime.pecas-adquiridas.v1` do `localStorage` e manteve `checkedAfter: true` após recarregar a página.

---

## 3. Etapa 1 — Inventário Local, Minha Coleção, Minhas Relíquias e Importação/Exportação

Toda a lógica pura de estado, migração, validação e serialização foi isolada em `src/main/resources/static/inventario.js` (538 linhas), sem dependência de backend ou login no Warframe.

### 3.1 Chaves e constantes de armazenamento (`inventario.js`)
- `INVENTORY_STORAGE_KEY`: `"arquivo-prime.inventario.v1"`
- `LEGACY_PARTS_KEY`: `"arquivo-prime.pecas-adquiridas.v1"`
- `MIGRATION_FLAG_KEY`: `"arquivo-prime.migracao-v1.concluida"`
- `EXPORT_FORMAT`: `"arquivo-prime-inventario"`
- `EXPORT_VERSION`: `1`
- `MAX_QTY`: `9999`
- `REFINEMENT_KEYS`: `["intacta", "excepcional", "impecavel", "radiante"]`
- `REFINEMENT_LABELS`: `{ intacta: "Intacta", excepcional: "Excepcional", impecavel: "Impecável", radiante: "Radiante" }`

### 3.2 Regras da Minha Coleção
- **Elegibilidade por receita (`hasRecipe`):** considera apenas itens Prime com `pecas` válidas. No catálogo `warframe.json`:
  - **51** Warframes com `pecas` (exclui 1 sem receita: `excalibur-prime`);
  - **104** armas com `pecas` (exclui 27 sem receita);
  - **7** companheiros com `pecas` (exclui 1 sem receita).
  - **Total elegível em Minha coleção:** **162 itens**.
- **Quantidades necessárias e múltiplas cópias (`requiredPartQuantity`, `getPartQuantity`, `setPartQuantity`, `getItemProgress`):**
  - Respeita peças que exigem mais de uma unidade na receita — por exemplo, `Afuris Prime` exige `afuris-prime:cano` ×2, `afuris-prime:receptor` ×2, `afuris-prime:diagrama-principal` ×1 e `afuris-prime:conector` ×1 (total de 6 unidades necessárias).
  - Permite registrar quantidades inteiras por peça ou marcar/desmarcar o item como concluído (`isItemCompleted`, `setItemCompleted`).
- **Migração única (`loadOrMigrateInventory`):**
  - Lê `arquivo-prime.pecas-adquiridas.v1` quando `arquivo-prime.migracao-v1.concluida` ainda não foi gravada, atribuindo `1` unidade inicial por peça marcada.
  - Grava a flag de conclusão para que a migração nunca sobrescreva alterações futuras feitas no formato `v1`.

### 3.3 Minhas Relíquias
- Busca por código (ex.: `Lith M1`, `Meso K9`, `Neo V9`, `Axi`).
- Controle individual de estoque para cada um dos 4 refinamentos (`intacta`, `excepcional`, `impecavel`, `radiante`) via `getRelicStock` e `setRelicRefinementQuantity`, usando os IDs oficiais do catálogo.
- Suporte completo a relíquias fora da rotação / vaultadas (ex.: `Lith M1` com `fontes: []`).

### 3.4 Importação e Exportação JSON v1
- **Exportação (`exportInventoryPayload`, `summarizeInventory`):** gera um JSON estruturado com `formato: "arquivo-prime-inventario"`, `versao: 1` e os mapas de peças, itens concluídos e relíquias.
- **Validação estrita (`validateImportJson`):**
  - Rejeita JSON vazio, malformado ou cuja raiz não seja um objeto plano.
  - Exige `formato === "arquivo-prime-inventario"` e `versao === 1`.
  - Bloqueia chaves perigosas contra *prototype pollution* (`__proto__`, `constructor`, `prototype`).
  - Rejeita chaves de refinamento desconhecidas e quantidades não inteiras, negativas (`< 0`) ou acima de `9999` (`MAX_QTY`).
  - Separa IDs existentes no catálogo de IDs desconhecidos (`unknown.parts`, `unknown.items`, `unknown.relics`) e exibe um resumo prévio com aviso antes de confirmar a substituição.
  - Preserva integralmente o inventário salvo caso a importação falhe ou seja cancelada.

---

## 4. Banco de Dados Local (H2) e Execução Simplificada (`iniciar.sh`)

Para eliminar a dependência obrigatória de configurar e rodar um servidor MySQL local (funcionando de forma semelhante ao SQLite padrão no Django):

1. **`pom.xml` (57 linhas):** mantido Java 17 e Spring Boot `3.5.16` (`spring-boot-starter-web`, `spring-boot-starter-data-jpa`, `spring-boot-starter-validation`, `mysql-connector-j`) e adicionada a dependência `com.h2database:h2` em escopo `runtime` (`h2-2.3.232.jar` empacotado junto com `mysql-connector-j-9.7.0.jar` no JAR executável).
2. **`src/main/resources/application.properties` (11 linhas):**
   - `DB_URL` padrão alterado para `jdbc:h2:file:./dados/warframe;MODE=MySQL`
   - `DB_USER` padrão: `sa`
   - `DB_PASSWORD` padrão: vazio
   - Mantidas `spring.jpa.hibernate.ddl-auto=update`, `spring.jpa.open-in-view=false`, `spring.mvc.problemdetails.enabled=true` e `PORT:8080`.
   - Caso seja necessário usar MySQL futuramente, basta definir `DB_URL`, `DB_USER` e `DB_PASSWORD` no ambiente sem alterar código.
3. **`.gitignore`:** incluído `/dados/` para não versionar o arquivo binário do banco local.
4. **`iniciar.sh` (26 linhas):** inicializa a aplicação apontando `WARFRAME_CATALOGO_ARQUIVO` e `WARFRAME_CATALOGO_SCRIPT`, sobe o `target/warframe-api-1.0.0.jar` na porta `8080` e cria automaticamente `./dados/warframe.mv.db`.

---

## 5. Redesign Visual ("Obsidian & Orokin Void") e Correção dos Seletores

A interface foi reestruturada para um layout de aplicativo desktop de acompanhamento (inspirado no AlecaFrame, mantendo identidade visual própria em **Obsidian & Orokin Void**):

- **App Shell em `index.html` (200 linhas) e `arquivo-prime.css` (2520 linhas):**
  - Barra lateral fixa (`.app-sidebar`) organizada em grupos semânticos:
    - **Meu inventário:** `colecao` e `minhas-reliquias`
    - **Catálogo Prime:** `warframes`, `armas`, `companheiros`, `reliquias` e `mapa`
    - **Utilitários:** `abrir-importacao` e `fontes`
  - Cartão lateral da rotação ativa (`#rotation-card`) e timestamp de atualização (`#updated`).
  - Cabeçalho de workspace (`.workspace-header`), barra de estatísticas (`#statistics`), barra de inventário (`#inventory-bar`), toolbar de filtros (`#variant-filters`, `#catalog-search`, `#sort-dropdown`, `#availability-dropdown`), grade (`#catalog-grid`), botão `#show-more`, modal `<dialog id="details">` e avisos `#notice`.
  - Paleta semântica para eras (`Lith`, `Meso`, `Neo`, `Axi`, `Vanguard`, `Requiem`) e níveis de refinamento (`Intacta`, `Excepcional`, `Impecável`, `Radiante`).
  - Breakpoints responsivos em `1360px`, `1140px`, `920px`, `780px` e `560px`, além de `.mobile-topbar` para telas estreitas.
- **Correção dos `<select>` tortos (`#catalog-sort` e `#catalog-availability`):**
  - Os controles nativos desalinhados e com seta dupla foram substituídos por dropdowns customizados acessíveis (`.af-select`) via `renderCustomSelect` e `closeAllDropdowns` em `arquivo-prime.js`, usando `aria-haspopup="listbox"` e `role="option"`, cobrindo `#catalog-sort`, `#catalog-availability` e `#catalog-category`.
- **Atalhos de teclado:** `/` foca a busca (`#catalog-search`) e `Escape` fecha dropdowns abertos e o menu lateral mobile.

---

## 6. Mapa Estelar Interativo e Artes Oficiais do Jogo

Para tornar a consulta de farm visual e explicar com clareza como o sistema de relíquias funciona no Warframe, foram implementados:

### 6.1 Extração e tratamento das artes oficiais (`scripts/baixar_artes_sistema.py`, 159 linhas)
- Script em Python que baixa texturas oficiais via `PublicExport` e processa com Pillow:
  - **23 artes de planetas/regiões** em `src/main/resources/static/art/planetas/*.webp` (`192×192`, com recorte dos pedestais de troféu): `ceres`, `deimos`, `duviri`, `eris`, `europa`, `hollvania`, `jupiter`, `kuva-fortress`, `lua`, `marte`, `mercurio`, `netuno`, `phobos`, `plutao`, `proxima-do-veu`, `santuario`, `saturno`, `sedna`, `terra`, `urano`, `venus`, `void` e `zariman`.
  - **8 ícones de sistema e peças** em `src/main/resources/static/art/icones/*.webp` (`72×72`): `aya`, `baro`, `chassi`, `diagrama`, `ducat`, `neuropticos`, `peca-arma` e `sistemas`.
- Carregamento imediato (*eager*) aplicado em `.drop-item-thumb` (modal de relíquia) e `.part-art-icon` (cards de coleção) para evitar atraso ou falha visual na abertura.

### 6.2 Mapa Estelar (`src/main/resources/static/mapa-estelar.js`, 662 linhas)
- Modela as **23 regiões** (`STAR_CHART_PLANETS`, com aliases como `Terra`/`Cetus`, `Vênus`/`Orb Vallis`, `Marte`/`Bazar da Maroo`, `Deimos`/`Cambion Drift`/`Dark Refractory, Deimos` e `Sanctuary` → `santuario`), **23 conexões SVG** (`STAR_CHART_LINKS`) e os **nós meta da comunidade** (`COMMUNITY_META_NODES`), entre eles:
  - `Hepit` (Void — Lith rápido) e `Ukko` (Void — Meso/Neo rápido)
  - `Olympus` (Marte — Disrupt)
  - `Ur` (Urano — Neo Disrupt)
  - `Apollo` (Lua — Axi Disrupt)
  - `Armatus` (Deimos — Disrupt)
  - `Io` (Júpiter — Defesa) e `Helene` (Saturno — Defesa)
  - `Xini` (Eris — Interceptação) e `Kappa` (Sedna — Disrupt)
  - `Cetus` e `Orb Vallis` (Caçadas para Aya)
- Acessível tanto na aba própria da barra lateral (`?tela=mapa`) quanto diretamente pelo detalhe de qualquer relíquia (`?tela=mapa&reliquia=<id>` ou dentro de `?reliquia=<id>`).

### 6.3 Como funcionam os pools de relíquias e suas exceções (`analyzeRelicFarming`, `analyzeEraFarming`)
A lógica do mapa analisa o catálogo real para responder à dúvida sobre drops aleatórios por era vs. locais específicos:
1. **Regra geral (`normal-pool` / `partial-pool`):** normalmente não existe uma missão exclusiva para uma única relíquia da rotação comum — as missões sorteiam relíquias dentro do pool ativo daquela era (ex.: Lith, Meso, Neo, Axi). Ainda assim, mesmo dentro da mesma era, **nem todas as missões têm as mesmas tabelas**:
   - Exemplo verificado no catálogo: `Meso K9` possui `163` entradas de drop no `warframe.json` e aparece em `Ukko` (Void, `6,25%`), `Armatus` (Deimos, `9,09%`), `Io` (Júpiter, `12,5%`) e `Helene` (Saturno, `12,5%`), **mas não aparece** na tabela de `Olympus` (Marte). O Mapa Estelar destaca exatamente os planetas e nós onde o drop existe no JSON.
2. **Exceções reais classificadas automaticamente:**
   - **`railjack-exclusive`:** relíquias exclusivas de caches/missões de Railjack (ex.: `Neo V9` em Próxima do Véu).
   - **`varzia`:** relíquias obtidas via Ressurgência Prime com Varzia no Bazar da Maroo por Aya (ex.: `Meso E8` por 1 Aya).
   - **`aya`:** rotas de farm de Aya; como o snapshot offline de `warframe.json` possui timestamps de caçadas expirados (`ate: 2026-12-01T01:05:22+00:00`), foi incluído um fallback que mantém visíveis as rotas principais de mundo aberto (`Cetus`, `Orb Vallis`, `Cambion Drift`) junto às missões do `Void` (`Hepit`, `Ukko`, `Mithra`, `Mot`).
   - **`baro`:** relíquias vendidas pelo Baro Ki'Teer.
   - **`restricted-pool`:** pool mais restrito fora da distribuição padrão.
   - **`vaulted`:** relíquias fora da rotação sem fontes ativas no momento (ex.: `Lith M1`).

---

## 7. Arquivos Criados e Modificados

| Arquivo | Status | Tamanho / Escopo | Finalidade |
| --- | --- | --- | --- |
| [pom.xml](file:///home/joaovt/Área%20de%20trabalho/warframe/warframe-api/pom.xml) | Modificado | 57 linhas | Adição do runtime `com.h2database:h2` mantendo `mysql-connector-j` |
| [application.properties](file:///home/joaovt/Área%20de%20trabalho/warframe/warframe-api/src/main/resources/application.properties) | Modificado | 11 linhas | URL padrão H2 em arquivo `./dados/warframe;MODE=MySQL` |
| [.gitignore](file:///home/joaovt/Área%20de%20trabalho/warframe/warframe-api/.gitignore) | Modificado | — | Inclusão de `/dados/` |
| [iniciar.sh](file:///home/joaovt/Área%20de%20trabalho/warframe/warframe-api/iniciar.sh) | Criado | 26 linhas | Launcher local com JAR, catálogo e banco H2 |
| [index.html](file:///home/joaovt/Área%20de%20trabalho/warframe/warframe-api/src/main/resources/static/index.html) | Modificado | 200 linhas | App Shell, sidebar, barra de telemetria, slots dos dropdowns e modal |
| [inventario.js](file:///home/joaovt/Área%20de%20trabalho/warframe/warframe-api/src/main/resources/static/inventario.js) | Criado | 538 linhas | Estado local v1, migração única, coleção, relíquias e validação JSON v1 |
| [mapa-estelar.js](file:///home/joaovt/Área%20de%20trabalho/warframe/warframe-api/src/main/resources/static/mapa-estelar.js) | Criado | 662 linhas | Mapa do Sistema de Origem, nós meta da comunidade e análise de pools/exceções |
| [arquivo-prime.js](file:///home/joaovt/Área%20de%20trabalho/warframe/warframe-api/src/main/resources/static/arquivo-prime.js) | Modificado | 1835 linhas | Integração do catálogo, Etapa 1, dropdowns `.af-select`, ícones e Mapa Estelar |
| [arquivo-prime.css](file:///home/joaovt/Área%20de%20trabalho/warframe/warframe-api/src/main/resources/static/arquivo-prime.css) | Modificado | 2520 linhas | Tema Obsidian & Orokin Void, seletores customizados, cards, mapa e responsivo |
| [inventario.test.mjs](file:///home/joaovt/Área%20de%20trabalho/warframe/warframe-api/src/test/js/inventario.test.mjs) | Criado | 248 linhas | 6 testes unitários Node da lógica de inventário e validação |
| [baixar_artes_sistema.py](file:///home/joaovt/Área%20de%20trabalho/warframe/warframe-api/scripts/baixar_artes_sistema.py) | Criado | 159 linhas | Download e recorte Pillow das texturas do `PublicExport` |
| `src/main/resources/static/art/planetas/*.webp` | Criados | 23 arquivos | Artes planetárias em `192×192` |
| `src/main/resources/static/art/icones/*.webp` | Criados | 8 arquivos | Ícones de peças e moedas em `72×72` |

---

## 8. Testes e Verificações Realmente Executados

Todos os testes abaixo foram executados após as alterações finais da respectiva funcionalidade:

1. **Build Maven completo:**
   - Comando: `mvn -B -ntp test package`
   - Resultado: `BUILD SUCCESS`, com `240` recursos copiados e empacotamento contendo `h2-2.3.232.jar` e `mysql-connector-j-9.7.0.jar` (0 testes Java existentes em `src/test/`).
2. **Testes unitários de inventário (Node):**
   - Comando: `node --test "/home/joaovt/Área de trabalho/warframe/warframe-api/src/test/js/inventario.test.mjs"`
   - Resultado: **6 de 6 testes passaram**, 0 falhas.
3. **Banco H2 embutido + CRUD REST (sem `mysqld`):**
   - Subida via `./iniciar.sh` gerando `dados/warframe.mv.db` sem processo `mysqld` ativo.
   - Verificação de endpoints CRUD: `201` na criação, `409` para recompensa duplicada, `200` na listagem filtrada e `204` na remoção.
4. **E2E da Etapa 1 no navegador (Brave headless — Perfil A e Perfil B):**
   - Cobertura verificada: marcação da `Mag Prime`, duas cópias/refinamentos da mesma relíquia, persistência após recarregamento, migração única da chave legada no Perfil A, exportação JSON e restauração completa no Perfil B (perfil separado), rejeição de JSON inválido preservando o estoque atual, tratamento de IDs desconhecidos e ausência de quebra responsiva em `375px`.
   - Resultado registrado: `E2E STAGE 1 PASSED: Perfil A + Perfil B + Migração + JSON inválido + Desconhecidos + Responsivo 375px`.
5. **E2E e inspeção visual do Mapa Estelar e artes oficiais (Brave headless):**
   - Verificação automatizada (`FINAL VISUAL & E2E VERIFICATION PASSED`):
     - `Meso K9` destacou `Void`/`Ukko`, `Deimos`/`Armatus`, `Júpiter`/`Io` (`12,5%`) e `Saturno`/`Helene`, sem marcar `Marte`/`Olympus`.
     - `Neo V9` foi classificada como exclusiva de Railjack (`Próxima do Véu`).
     - `Meso E8` exibiu Varzia e rotas de Aya.
     - Thumbnails de drop em `?reliquia=meso-k9` e ícones de peças em `Minha coleção` carregaram com **0 imagens quebradas** e **0 erros de console/JS**.
     - Responsividade em `375×812` validada com `scrollWidth <= innerWidth`.
   - Inspeção visual direta de capturas de tela (`.png`) do mapa em desktop, detalhe de `Meso K9` e visão mobile, além das artes `.webp` recortadas (`terra.webp`, `saturno.webp`, `void.webp`, `aya.webp`, `neuropticos.webp`).

---

## 9. Como Executar e Acessar as Telas

### Subir a aplicação localmente
Na pasta `/home/joaovt/Área de trabalho/warframe/warframe-api/`:

```bash
./iniciar.sh
```

> [!NOTE]
> A aplicação sobe por padrão em `http://localhost:8080` usando o banco H2 local em `./dados/warframe.mv.db` (sem necessidade de MySQL ou login no Warframe).

### URLs diretas das telas
- **Minha coleção:** `http://localhost:8080/?tela=colecao`
- **Minhas relíquias:** `http://localhost:8080/?tela=minhas-reliquias`
- **Mapa Estelar:** `http://localhost:8080/?tela=mapa`
- **Mapa focado em uma relíquia (ex.: Meso K9):** `http://localhost:8080/?tela=mapa&reliquia=meso-k9`
- **Detalhe direto de Warframe ou Relíquia:** `http://localhost:8080/?warframe=mag-prime` ou `http://localhost:8080/?reliquia=meso-k9`
