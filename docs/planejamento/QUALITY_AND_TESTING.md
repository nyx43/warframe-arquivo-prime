# QUALITY_AND_TESTING — Estratégia de Testes, Paridade e Validação Multiplataforma

> **Regra de ouro:** Nenhuma fase avança sem passar por todos os gates automatizados aplicáveis e pela inspeção visual/funcional antes de seguir adiante.

---

## 1. Pirâmide e Camadas de Teste

### 1.1 Testes de Contrato e Paridade (Fase 0 → Fase 1)
Executados contra o servidor Java atual (Fase 0) e obrigatoriamente contra o servidor Rust (Fase 1) antes de aposentar o Java:
- Paridade de rotas HTTP: `GET /`, `GET /api/catalogo`, CRUD completo (`/api/warframes`, `/api/pecas`, `/api/reliquias`, `/api/recompensas`) e rota `/mapa-estelar-beta/*`;
- Paridade de códigos de status (`200`, `201`, `204`, `400`, `404`, `409`), estrutura JSON e headers de cache/content-type.

### 1.2 Testes Unitários de Domínio (`cargo test` no crate `core`)
Sem rede e sem banco real (rápidos, determinísticos):
- **Simulador de Relíquias:** validação matemática exata ($P_{\text{missão}}$, $P_{\text{acum}}$, relíquias gastas, missões para 95% com 1–4 jogadores e todas as raridades 2%/4%/6%/10%/16,67%/25,33%);
- **Planejador de Farm:** ordenação correta por `eficiência/hora` vs `maior % bruta` (ex.: Captura 2 min a 10% vence Sobrevivência 20 min a 20%), rotações AABC, dedução do estoque e múltiplos objetivos simultâneos;
- **Inventário & Coleção:** múltiplas cópias necessárias por receita (ex.: `Afuris Prime`), separação exata entre `reservado_colecao` e `excedente_venda`, proteção contra overflow/negativos;
- **IDs Canônicos & i18n:** resolução consistente entre `PT-BR`, `EN`, slug de Market e `uniqueName` da DE sem duplicatas;
- **Economia:** cálculo de mediana descartando outliers extremos, cálculo de `set_vs_parts` e `Plat/Ducat`;
- **Editor do Mapa:** garantir invariante de que overrides cosméticos jamais alteram `reward_id`, `chance` ou `avg_duration_sec` do planejador.

### 1.3 Testes de Integração SQLite (`usuario.db`, `catalogo.db`, `cache.db`)
- Execução completa das migrações do zero e upgrades entre versões de schema;
- **Atomicidade do `catalogo.db`:** simular falha no meio da importação do catálogo e provar que o banco anterior não foi corrompido;
- **Ciclo completo de Migração (`localStorage` → `usuario.db`) e Backup/Restauração:**
  - Migração da chave `arquivo-prime.pecas-adquiridas.v1` e `arquivo-prime.inventario.v1`;
  - Verificação de criação automática de backup prévio;
  - Prova de **idempotência** (reimportar mesmo payload 3 vezes não duplica quantidades);
  - Validação de totais antes/depois (0 perdas silenciosas);
  - Restauração completa a partir do arquivo de backup restaurando o estado bit-a-bit;
  - Prova de que a base legada no `localStorage` não é apagada automaticamente sem ação explícita.
- **Persistência pós-reinício:** gravar inventário, wishlist e layout editado do Mapa Estelar, encerrar o processo do servidor, reiniciar e confirmar restauração idêntica.

### 1.4 Testes End-to-End (E2E) Reais no Navegador
Automatizados em navegador headless com WebGL2 habilitado (Chrome/Brave no Linux + Edge/Chrome no Windows):
- Navegação pelas telas principais nos **dois temas (Escuro e Claro)** e nos idiomas **`PT-BR` e `EN`**;
- **Mapa Estelar:** visão geral com 19 planetas, transição animada + `prefers-reduced-motion: reduce`, zoom, painel recolhível, 6 camadas ligando/desligando sem travar, 0 sobreposições críticas nos rótulos da Terra/Saturno, prévia por **hover**, **teclado (`Tab`/`Enter`/`Esc`)** e **toque em 2 etapas** (`390×844` sem overflow horizontal);
- **Editor Visual do Mapa:** arrastar nó, posicionar nó `a validar`, desfazer/refazer, salvar, recarregar página confirmando persistência em `usuario.db`, exportar JSON e restaurar padrão;
- **Cartas de Mod:** verificar renderização correta com arte oficial, dreno/polaridade e slider de rank atualizando valores;
- **Zero erros JS / HTTP / imagens quebradas (`naturalWidth > 0`)**.

### 1.5 Testes Offline e de Falhas Simuladas de APIs Externas
Usando servidor mock HTTP local (fixtures gravadas):
- Simular **sem conexão** (rede desligada / DNS falhando);
- Simular `429 Too Many Requests` (Warframe.market), `500/503`, timeout (>12s), HTML inesperado no lugar de JSON e JSON com campos faltando;
- **Critério obrigatório:** nenhum cenário de falha externa pode quebrar o servidor, corromper `usuario.db`, impedir o usuário de editar o inventário/mapa ou mostrar tela branca — a UI deve degradar exibindo status claro de cache/offline.

---

## 2. Matriz de Validação Multiplataforma (Windows e Linux)

| Aspecto | Linux (Alvo Primário) | Windows 10/11 (Alvo Oficial) |
| --- | --- | --- |
| **Compilação & Testes Rust** | `cargo test` nativo (`x86_64-unknown-linux-gnu`) | `cargo test` nativo no Windows (`x86_64-pc-windows-msvc`) |
| **Caminhos de Arquivos** | `$XDG_DATA_HOME`, `$XDG_CACHE_HOME`, `$XDG_CONFIG_HOME` | `%APPDATA%`, `%LOCALAPPDATA%`, caminhos com acentos/espaços em UTF-8 |
| **Renderização Mapa WebGL2** | Chromium/Brave/Firefox em **X11** e **Wayland** + fallback 2D | Edge/Chrome + GPU dedicada/integrada + fallback 2D |
| **Locks / Permissões SQLite** | Teste de WAL mode + backup em runtime | Teste de atomic file swap / backup no NTFS com DB aberto (sem `Access Denied`) |
| **Empacotamento futuro (Fase 8)** | WebKitGTK (X11/Wayland) com Three.js testado antecipadamente | WebView2 testado antecipadamente |

---

## 3. Critérios de Aceitação e Revisão Independente

Antes de fechar qualquer fase do Roadmap:
1. Todos os testes novos e anteriores rodam **após a última edição** (regressão zero);
2. Todos os logs, métricas comparativas (ex.: RAM/boot Java vs Rust) e capturas de tela reais são inspecionados visualmente;
3. Nenhum dado do usuário pode desaparecer silenciosamente em cenários de erro;
4. Revisão explícita do checklist da fase é apresentada ao usuário para aprovação antes de iniciar a fase seguinte.
