# INTEGRATIONS — Fontes Externas, Contratos, Cache, Licenças e Resiliência

---

## 1. Mapa de Fontes Externas

| Fonte | Propósito | Frequência de Atualização | Cache em `cache.db` / `catalogo.db` | Riscos Principais |
| --- | --- | --- | --- | --- |
| **DE Public Export** (`content.warframe.com/PublicExport`) | Itens, receitas, Mods (`ExportUpgrades`), regiões (`ExportRegions`), relíquias e textos multi-idioma | Sob demanda / versão do jogo | `catalogo.db` (swap atômico) + manifestos ETag | Mudanças ocasionais no JSON; fórmulas de descrição de mods exigem verificação na Fase 0 |
| **DE Drop Tables / `drops.warframestat.us`** | Drops oficiais por missão, rotação AABC, caçadas e inimigos | Sob demanda / semanal | `catalogo.db` (versão com `hash`/`modified`) | Nem toda missão (ex.: Extermínio, Defesa Móvel simples) tem tabela própria; cobertura parcial em sistemas recém-lançados |
| **Warframe Wiki (`wiki.warframe.com/api.php`)** | Descrições enriquecidas, lore, atributos, fraquezas elementais e retratos de inimigos | Lazy com TTL longo | `cache.db` + imagens locais (`7 dias`–`30 dias`) | Parsing de infoboxes/MediaWiki pode variar por página; verificar taxa de acerto na Fase 0 |
| **Warframe.market API v2** (`api.warframe.market/v2`) | Ordens ao vivo, preços, volume e cálculo Platina/Ducat | Sob consulta / fila controlada | `cache.db` (`15 min`–`30 min` preços; `24h` catálogo slugs) | **API v1 descontinuada**; contratos da v2 ainda podem mudar; rate limit rígido (`3 req/s`) |
| **Warframe WorldState** (`api.warframe.com/cdn/worldState.php`) | Fissuras do Void, Ciclos, Baro Ki'Teer, Invasões, Sortie, Archon | Polling leve sob demanda | `cache.db` (`2 min`–`5 min`) | IDs brutos do WorldState precisam mapeamento canônico; estabilidade a validar na Fase 0 |

---

## 2. Regras Obrigatórias por Integração

### 2.1 Digital Extremes Public Export & Drop Tables
- Atualizações são baixadas para um arquivo staging, validadas e consolidadas em um `catalogo.db.new` antes da substituição atômica.
- Se o download falhar ou vier truncado, **o `catalogo.db` anterior permanece intacto**.
- Para i18n extensível: baixamos manifestos por código de idioma (`_en`, `_pt`, e futuros `_es`, `_fr`, `_de`, etc.) indexados sempre pelo `uniqueName` interno da DE.

### 2.2 Warframe Wiki (`wiki.warframe.com`) — Licença e Cuidados
- **Licenciamento (CC BY-SA):** os textos, módulos Lua e templates contribuídos pela comunidade na Wiki seguem licença **Creative Commons Attribution-ShareAlike (CC BY-SA)**. Qualquer ficha do Arquivo Prime que exiba trechos da Wiki **deve exibir atribuição clara e link para o artigo original**.
- **Ativos da Digital Extremes:** artes, ícones, logos e renders oficiais são de propriedade intelectual da **Digital Extremes Ltd** (não se tornam abertos apenas por estarem hospedados na Wiki). No protótipo/app desktop devemos manter transparência clara sobre direitos autorais e créditos.
- **Fallback:** se uma consulta à Wiki falhar ou retornar página sem retrato de inimigo, a interface exibe o emblema oficial da facção sem erro visual.

### 2.3 Warframe.market API v2 — Rate Limit e Cálculo Realista
- **Contrato:** usar exclusivamente a **API v2** (a v1 foi marcada como descontinuada na documentação oficial). Monitorar respostas e validar mudanças no schema na Fase 0 e em testes de contrato com fixtures.
- **Identificação (`User-Agent`):** toda requisição deve enviar `User-Agent` descritivo próprio (ex.: `ArquivoPrime/2.0 (Windows/Linux; local companion)`) — nunca disfarçar como navegador genérico.
- **Rate Limiter no backend Rust:**
  - Fila global token-bucket respeitando **máximo de 3 requisições/segundo** nas rotas gerais e limite mais conservador (`≤ 10–15 req/min`) em consultas pesadas de busca/contratos;
  - Respeitar `429 Too Many Requests` / `Retry-After` com backoff exponencial;
  - Nunca fazer varredura em massa de todos os ~2.000 itens de uma vez: consultar sob demanda para o que está visível, na Lista de Desejos ou no excedente do usuário, com cache persistente em `cache.db`.
- **Métricas exibidas (nunca só "menor preço"):**
  - `min_sell_plat`: menor anúncio `ingame` online (referência rápida, mas sujeita a iscas/outliers);
  - `median_sell_plat`: **mediana** dos N primeiros anúncios reais `ingame` (ex.: top 5–10 ordens ordenadas, descartando outliers extremos);
  - `quick_sell_plat`: referência baseada em ordens de compra (`buy`) / topo líquido;
  - `set_vs_parts`: comparação direta entre preço do Set completo e soma das peças;
  - `sellers_count` e `fetched_at`: transparência sobre liquidez e idade exata da cotação.

### 2.4 WorldState (Mundo em Tempo Real)
- Consultar via backend Rust (evitando problemas de CORS no navegador e centralizando cache).
- Calcular contagens regressivas localmente no frontend com base em `expiry` UTC — se o dispositivo estiver offline e o timer expirar, mostrar `"Expirado · Offline"` em vez de valores negativos.

---

## 3. Política de Falhas, Degradação e Modo Offline

1. **Isolamento de falhas:** um timeout ou erro `503` em `warframe.market`, `wiki.warframe.com` ou `worldState.php` retorna estrutura controlada `{ status: "stale" | "unavailable", error_summary, cached_data? }` e **nunca** impede abrir Inventário, Coleção, Mapa Estelar, Planejador ou Forja.
2. **Timeouts explícitos:** `connect_timeout = 5s`, `request_timeout = 12s`.
3. **Circuit breaker simples:** após 3 falhas consecutivas em uma fonte externa num curto intervalo, pausar chamadas automáticas por `2 minutos` usando cache local (`cache.db`), permitindo tentativa manual do usuário.
4. **Modo offline completo:** chave nas Configurações (`Modo estritamente offline`) impede qualquer tráfego de saída de rede.

---

## 4. O Que NÃO Pode Ser Obtido Automaticamente (Transparência)

Para evitar falsas expectativas no produto, fica explicitamente documentado:
- **Inventário real da sua conta Warframe** (peças no inventário do jogo, créditos, quantidade de relíquias, nível de Maestria ou status da Forja dentro do jogo): **não** existe API pública oficial autenticada para terceiros lerem a conta do jogador sem violar as diretrizes de cliente/memória. Tudo que diz respeito à posse/progresso entra por **registro manual rápido**, **importação/exportação JSON** ou **migração local**;
- **Progresso automático de nós concluídos no Mapa Estelar:** marcado pelo usuário no próprio Mapa (Normal / Steel Path);
- **Leitura automática de recompensas de Fissura em tela (OCR):** mantida fora da v1.0, condicionada a estudo de viabilidade técnica (Linux Wayland/X11 + Windows) e revisão de regras aplicáveis na Fase 8.
