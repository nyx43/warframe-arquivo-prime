# DATA_MODEL — Modelo de Dados, IDs Canônicos e Separação em 3 Bancos

---

## 1. Estratégia dos 3 Bancos SQLite

Separar responsabilidades físicas garante que **reconstruir o catálogo** ou **limpar o cache** jamais coloque os dados do jogador em risco:

| Banco | Natureza | Perda em caso de recriação | Conteúdo |
| --- | --- | --- | --- |
| **`usuario.db`** | Crítico / Pessoal (backup automático) | **Inaceitável** | Inventário, coleção, maestria, lista de desejos, overrides cosméticos do Mapa Estelar, histórico de migrações, configurações do usuário |
| **`catalogo.db`** | Referência / Derivado das fontes DE | **Nenhuma** (reconstruído em staging + swap atômico) | IDs canônicos, mapeamentos externos, traduções multi-idioma, equipamentos, receitas, mods/arcanes, relíquias, planetas, nós reais, tabelas de drop e inimigos |
| **`cache.db`** | Efêmero / Rede | **Nenhuma** (apenas reconsulta gradual) | Respostas cacheadas de `warframe.market` v2, páginas/retratos da Wiki e snapshots do WorldState |

---

## 2. Sistema Central de IDs Canônicos

Nenhum registro pessoal em `usuario.db` guarda nomes traduzidos (`"Ash Prime Blueprint"`) ou slugs mutáveis de terceiros. Tudo referencia `canonical_id`.

### Convenção de `canonical_id`
- **Equipamentos, Mods, Arcanes, Recursos, Relíquias:** derivados preferencialmente do caminho interno estável do **Public Export** (`uniqueName` normalizado ou chave determinística em `canonical_items`), ex.:
  - `wf:ash-prime` (ligado ao `/Lotus/Powersuits/Ninja/AshPrime`)
  - `part:ash-prime:blueprint`
  - `mod:reflex-guard` (`/Lotus/Upgrades/Mods/Warframe/AvatarParryReflectMod`)
  - `relic:lith-c15`
  - `node:SolNode26` (Lith, Terra)
  - `res:neurodes`
- O mapeamento para cada fonte externa vive em `item_external_ids`, suportando atualizações sem quebrar inventários antigos.

```mermaid
erDiagram
    CANONICAL_ITEMS ||--o{ ITEM_EXTERNAL_IDS : "mapeia fontes"
    CANONICAL_ITEMS ||--o{ ITEM_TRANSLATIONS : "traduz nomes/desc"
    CANONICAL_ITEMS ||--o{ RECIPE_INGREDIENTS : "consome"
    CANONICAL_ITEMS ||--o{ RELIC_REWARDS : "dropa"
    MAP_NODES ||--o{ MISSION_REWARDS : "possui tabela"
    MAP_NODES }o--|| MAP_PLANETS : "pertence"

    USER_INVENTORY }o--|| CANONICAL_ITEMS : "referencia"
    USER_WISHLIST }o--|| CANONICAL_ITEMS : "deseja"
    USER_MASTERY }o--|| CANONICAL_ITEMS : "masterizou"
    USER_MAP_NODE_OVERRIDES }o--|| MAP_NODES : "ajusta posicao"
```

---

## 3. Esquema Preliminar — `catalogo.db`

```sql
CREATE TABLE catalog_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE canonical_items (
  canonical_id TEXT PRIMARY KEY,       -- ex: 'wf:mag-prime', 'part:mag-prime:chassis', 'mod:reflex-guard'
  kind TEXT NOT NULL,                  -- 'warframe' | 'weapon' | 'companion' | 'part' | 'mod' | 'arcane' | 'relic' | 'resource' | 'gear' | 'enemy'
  subkind TEXT,                        -- ex: 'Primárias', 'Corpo a corpo', 'Aura', 'Lith'
  rarity TEXT,                         -- 'common' | 'uncommon' | 'rare' | 'legendary' | 'primed' | 'riven'
  mastery_req INTEGER DEFAULT 0,
  ducats INTEGER,
  vaulted INTEGER DEFAULT 0,           -- 0 ativo | 1 vaulted | NULL n/a
  craftable INTEGER DEFAULT 0,
  icon_asset TEXT,                     -- caminho local em assets/
  metadata_json TEXT                   -- atributos técnicos (drain, polarity, max_rank, base_stats, health/armor/shield)
);

CREATE TABLE item_external_ids (
  canonical_id TEXT NOT NULL REFERENCES canonical_items(canonical_id) ON DELETE CASCADE,
  source TEXT NOT NULL,                -- 'public_export' | 'arquivo_prime_v1' | 'drop_tables' | 'warframe_market' | 'wiki'
  external_id TEXT NOT NULL,
  PRIMARY KEY (source, external_id)
);

CREATE TABLE item_translations (
  canonical_id TEXT NOT NULL REFERENCES canonical_items(canonical_id) ON DELETE CASCADE,
  lang TEXT NOT NULL,                  -- 'pt-BR' | 'en' | futuros ('es', 'fr', ...)
  name TEXT NOT NULL,
  short_desc TEXT,
  effect_template TEXT,                -- para Mods com parâmetros por rank
  PRIMARY KEY (canonical_id, lang)
);

CREATE VIRTUAL TABLE items_fts USING fts5(
  canonical_id UNINDEXED,
  lang UNINDEXED,
  kind UNINDEXED,
  search_text
);

CREATE TABLE recipes (
  result_id TEXT PRIMARY KEY REFERENCES canonical_items(canonical_id) ON DELETE CASCADE,
  build_price INTEGER DEFAULT 0,
  build_time_sec INTEGER DEFAULT 0,
  result_qty INTEGER DEFAULT 1
);

CREATE TABLE recipe_ingredients (
  recipe_id TEXT NOT NULL REFERENCES recipes(result_id) ON DELETE CASCADE,
  ingredient_id TEXT NOT NULL REFERENCES canonical_items(canonical_id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  PRIMARY KEY (recipe_id, ingredient_id)
);

CREATE TABLE relic_rewards (
  relic_id TEXT NOT NULL REFERENCES canonical_items(canonical_id) ON DELETE CASCADE,
  reward_id TEXT NOT NULL REFERENCES canonical_items(canonical_id) ON DELETE CASCADE,
  rarity TEXT NOT NULL,
  chance_intact REAL NOT NULL,
  chance_exceptional REAL NOT NULL,
  chance_flawless REAL NOT NULL,
  chance_radiant REAL NOT NULL,
  PRIMARY KEY (relic_id, reward_id)
);

CREATE TABLE map_planets (
  planet_id TEXT PRIMARY KEY,          -- 'terra', 'saturno', ...
  system_name TEXT NOT NULL,           -- 'Earth', 'Saturn' (ExportRegions)
  faction TEXT NOT NULL,
  default_x REAL NOT NULL,
  default_y REAL NOT NULL,
  default_size REAL NOT NULL,
  default_z REAL NOT NULL,
  is_circular INTEGER NOT NULL,
  has_rings INTEGER NOT NULL,
  texture_asset TEXT NOT NULL
);

CREATE TABLE map_nodes (
  node_id TEXT PRIMARY KEY,            -- uniqueName real: 'SolNode26'
  planet_id TEXT NOT NULL REFERENCES map_planets(planet_id) ON DELETE CASCADE,
  name_en TEXT NOT NULL,
  mission_mode TEXT NOT NULL,
  faction TEXT NOT NULL,
  node_kind TEXT NOT NULL,             -- 'standard' | 'defense' | 'boss' | 'sector' | 'archwing' | 'landscape' | 'disruption'
  min_level INTEGER NOT NULL,
  max_level INTEGER NOT NULL,
  mastery_req INTEGER DEFAULT 0,
  default_pos_x REAL,                  -- NULL quando posição ainda precisa de validação
  default_pos_y REAL,
  default_label_side TEXT DEFAULT 'right',
  avg_duration_sec INTEGER             -- duração base estimada usada pelo Planejador
);

CREATE TABLE map_default_edges (
  planet_id TEXT NOT NULL,
  from_node_id TEXT NOT NULL,
  to_node_id TEXT NOT NULL,
  PRIMARY KEY (planet_id, from_node_id, to_node_id)
);

CREATE TABLE mission_rewards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  node_id TEXT NOT NULL REFERENCES map_nodes(node_id) ON DELETE CASCADE,
  pool_type TEXT NOT NULL,             -- 'rotations' | 'objective' | 'bounty'
  tier_label TEXT,                     -- nível de caçada ou NULL
  rotation TEXT,                       -- 'A' | 'B' | 'C' | NULL
  reward_id TEXT NOT NULL REFERENCES canonical_items(canonical_id) ON DELETE CASCADE,
  rarity TEXT,
  chance REAL NOT NULL
);
```

---

## 4. Esquema Preliminar — `usuario.db`

Separação estrita: **tudo aqui pertence ao jogador**. Note que os ajustes do Editor Visual ficam em `user_map_*` e **nunca** modificam os `mission_rewards` nem `avg_duration_sec` oficiais de `catalogo.db` (apenas coordenadas visuais `x, y, size, label_side` e arestas cosméticas, ou duração customizada pelo próprio usuário em tabela separada caso deseje).

```sql
CREATE TABLE user_settings (
  key TEXT PRIMARY KEY,                -- 'ui_lang', 'item_lang', 'theme', 'reduced_motion', 'map_immersive_pref'
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE user_inventory (
  canonical_id TEXT NOT NULL,
  variant TEXT NOT NULL DEFAULT 'default', -- 'default' | 'intacta' | 'excepcional' | 'impecavel' | 'radiante' | 'rank:0'..
  quantity INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  keep_for_collection INTEGER DEFAULT 0,   -- reserva manual extra para coleção/forja
  updated_at TEXT NOT NULL,
  PRIMARY KEY (canonical_id, variant)
);

CREATE TABLE user_collection_status (
  canonical_id TEXT PRIMARY KEY,       -- ex: 'wf:mag-prime'
  owned INTEGER DEFAULT 0,
  crafted INTEGER DEFAULT 0,
  mastered INTEGER DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE user_wishlist (
  canonical_id TEXT PRIMARY KEY,
  priority INTEGER NOT NULL DEFAULT 2, -- 1 Alta | 2 Normal | 3 Baixa
  target_qty INTEGER NOT NULL DEFAULT 1 CHECK (target_qty > 0),
  notes TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE user_node_progress (
  node_id TEXT PRIMARY KEY,            -- 'SolNode26'
  completed_normal INTEGER DEFAULT 0,
  completed_steel_path INTEGER DEFAULT 0,
  custom_duration_sec INTEGER          -- opcional para ajuste fino do usuário no planejador
);

-- Overrides EXCLUSIVAMENTE cosméticos do Editor Visual do Mapa Estelar
CREATE TABLE user_map_planet_overrides (
  planet_id TEXT PRIMARY KEY,
  x REAL NOT NULL,
  y REAL NOT NULL,
  size REAL NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE user_map_node_overrides (
  node_id TEXT PRIMARY KEY,
  planet_id TEXT NOT NULL,
  pos_x REAL NOT NULL,
  pos_y REAL NOT NULL,
  label_side TEXT NOT NULL DEFAULT 'right',
  updated_at TEXT NOT NULL
);

CREATE TABLE user_map_edge_overrides (
  planet_id TEXT NOT NULL,
  from_node_id TEXT NOT NULL,
  to_node_id TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,   -- permite ocultar aresta padrão ou adicionar nova
  PRIMARY KEY (planet_id, from_node_id, to_node_id)
);

CREATE TABLE user_migrations (
  fingerprint TEXT PRIMARY KEY,
  source TEXT NOT NULL,                -- 'localStorage.v1' | 'json_import.v2'
  items_count INTEGER NOT NULL,
  total_qty INTEGER NOT NULL,
  backup_file TEXT NOT NULL,
  migrated_at TEXT NOT NULL
);
```

---

## 5. Esquema Preliminar — `cache.db` (Descartável)

```sql
CREATE TABLE api_cache (
  namespace TEXT NOT NULL,             -- 'wiki_summary' | 'wiki_portrait' | 'market_orders' | 'worldstate'
  cache_key TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  etag TEXT,
  fetched_at INTEGER NOT NULL,         -- epoch seconds UTC
  expires_at INTEGER NOT NULL,
  PRIMARY KEY (namespace, cache_key)
);

CREATE TABLE market_price_snapshots (
  canonical_id TEXT PRIMARY KEY,
  min_sell_plat REAL,
  median_sell_plat REAL,
  quick_sell_plat REAL,                -- estimativa baseada em ordens de compra / liquidez
  set_vs_parts_delta REAL,
  sellers_count INTEGER DEFAULT 0,
  plat_per_ducat REAL,
  fetched_at INTEGER NOT NULL
);

CREATE TABLE wiki_enemy_cache (
  enemy_key TEXT PRIMARY KEY,
  page_title TEXT NOT NULL,
  portrait_asset TEXT,                 -- cache local em disco ou NULL se indisponível
  summary TEXT,
  defenses_json TEXT,                  -- fraquezas/resistências extraídas quando disponíveis
  attribution_url TEXT NOT NULL,
  fetched_at INTEGER NOT NULL
);
```

---

## 6. Formato Versionado de Exportação / Backup (`v2`)

Mantemos compatibilidade retroativa com o JSON `arquivo-prime-inventario` **v1** (Etapa 1 atual) e introduzimos **v2** para cobrir todo o sistema:

```json
{
  "formato": "arquivo-prime-backup",
  "versao": 2,
  "exportadoEm": "2026-12-01T21:00:00Z",
  "origem": "arquivo-prime-rust",
  "dados": {
    "inventario": { "part:mag-prime:blueprint": { "default": 1 } },
    "colecao": { "wf:mag-prime": { "owned": false, "crafted": false, "mastered": false } },
    "wishlist": [{ "canonicalId": "wf:gauss-prime", "priority": 1, "targetQty": 1 }],
    "progressoNos": { "SolNode26": { "normal": true, "steelPath": false } },
    "configuracoes": { "uiLang": "pt-BR", "itemLang": "en", "theme": "dark" },
    "mapaLayout": { "planetas": {}, "nos": {}, "arestas": {} }
  }
}
```
