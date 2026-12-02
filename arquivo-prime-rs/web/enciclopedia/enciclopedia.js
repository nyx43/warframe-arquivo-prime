const PREFS_STORAGE_KEY = "arquivoPrime.enciclopedia.prefs";
const PAGE_LIMIT = 48;
const SEARCH_LIMIT = 30;
const HOVER_DELAY_MS = 120;

const KIND_FILTERS = [
  { id: "", i18nKey: "kindAll" },
  { id: "warframe", i18nKey: "kindWarframe" },
  { id: "weapon", i18nKey: "kindWeapon" },
  { id: "companion", i18nKey: "kindCompanion" },
  { id: "mod", i18nKey: "kindMod" },
  { id: "arcane", i18nKey: "kindArcane" },
  { id: "relic", i18nKey: "kindRelic" },
  { id: "resource", i18nKey: "kindResource" },
  { id: "node", i18nKey: "kindNode" },
  { id: "enemy", i18nKey: "kindEnemy" },
];

const I18N = {
  "pt-BR": {
    pageTitle: "Enciclopédia · Arquivo Prime",
    skipToContent: "Pular para o conteúdo",
    brandSub: "ENCICLOPÉDIA",
    navCatalog: "Catálogo & Inventário",
    navStarChart: "Mapa Estelar 3D",
    navWiki: "Enciclopédia",
    searchLabel: "Buscar na enciclopédia",
    searchPlaceholder: "Buscar Warframe, Mod, Relíquia, Nó...",
    searchClear: "Limpar busca",
    uiLangLabel: "UI",
    itemLangLabel: "Itens",
    themeDark: "Escuro",
    themeLight: "Claro",
    themeToggleLabel: "Alternar tema escuro/claro",
    heroEyebrow: "ENCICLOPÉDIA CANÔNICA · BASE OFICIAL DE",
    heroTitle: "Acervo do Sistema de Origem",
    heroSubtitle: "Consulte equipamentos, mods por rank, relíquias, receitas e tabelas de drop.",
    reloadLocal: "Recarregar Catálogo Local",
    syncOnline: "Sincronizar PublicExport",
    reloadLocalShort: "Recarregar Local",
    syncOnlineShort: "Sincronizar PublicExport",
    viewGrid: "Grade",
    viewList: "Lista",
    statusReady: "{count} itens",
    statusPending: "Catálogo vazio",
    statusOffline: "Erro ao consultar status",
    snapshotPrefix: "Snapshot",
    sourcesPrefix: "Fontes",
    kindAll: "Todos",
    kindWarframe: "Warframes",
    kindWeapon: "Armas",
    kindCompanion: "Companheiros",
    kindMod: "Mods",
    kindArcane: "Arcanes",
    kindRelic: "Relíquias",
    kindResource: "Recursos",
    kindNode: "Nós do Mapa",
    kindEnemy: "Inimigos",
    kindPart: "Peças",
    kindGear: "Equipamentos",
    rarityCommon: "Comum",
    rarityUncommon: "Incomum",
    rarityRare: "Raro",
    rarityLegendary: "Lendário",
    rarityPrimed: "Primed",
    rarityRiven: "Riven",
    rarityArchon: "Archon",
    vaulted: "Vaulted",
    inRotation: "Em Rotação",
    ownedBadge: "Posse: {qty}",
    youOwn: "Você possui: {qty}",
    showingRange: "Mostrando {from}–{to} de {total}",
    searchResultsCount: "{count} resultado(s) para “{query}”",
    emptyTitle: "Nenhum item encontrado",
    emptyBody: "Tente ajustar o termo de busca, trocar a categoria ou recarregar o catálogo local.",
    clearFilters: "Limpar filtros",
    errorTitle: "Não foi possível carregar este bloco",
    retry: "Tentar novamente",
    prevPage: "Anterior",
    nextPage: "Próxima",
    hoverTopDrops: "Principais fontes / drops",
    hoverNoDrops: "Sem drops diretos registrados",
    hoverHint: "Clique ou pressione Enter para abrir a ficha completa",
    backToCatalog: "← Voltar ao catálogo",
    breadcrumbHome: "Enciclopédia",
    openWiki: "Abrir na Wiki ↗",
    openStarChart: "Mapa 3D ↗",
    openItemSheet: "Abrir ficha",
    masteryReq: "Maestria",
    ducats: "Ducats",
    craftable: "Fabricável",
    yes: "Sim",
    no: "Não",
    polarity: "Polaridade",
    baseDrain: "Dreno Base",
    fusionLimit: "Rank Máximo",
    compatibility: "Compatibilidade",
    dynamicRank: "Simulador de Rank",
    dynamicDrain: "Dreno: {drain}",
    effectAtRank: "Efeito no Rank {rank}",
    techAttributes: "Atributos Técnicos",
    recipeTitle: "Árvore de Receita",
    buildPrice: "Custo de Forja",
    buildTime: "Tempo de Forja",
    resultQty: "Rendimento",
    creditsUnit: "Créditos",
    noRecipe: "Este item não possui receita de forja registrada.",
    dropSourcesTitle: "Onde Dropa / Encontrar",
    colSource: "Fonte / Local",
    colRotation: "Rotação / Etapa",
    colRarity: "Raridade",
    colChance: "Chance",
    colAction: "Destino",
    noDropSources: "Nenhuma tabela de drop direta registrada para este item.",
    rewardsTitle: "Recompensas Contidas",
    colReward: "Recompensa",
    colIntact: "Intacta",
    colExceptional: "Excepcional",
    colFlawless: "Impecável",
    colRadiant: "Radiante",
    itemNotFoundTitle: "Item não encontrado no catálogo",
    itemNotFoundBody: "Verifique o identificador canônico ou recarregue o catálogo local.",
    syncingLocal: "Recarregando catálogo local em segundo plano...",
    syncingOnline: "Sincronizando PublicExport oficial da Digital Extremes...",
    syncLocalDone: "Catálogo local recarregado ({count} itens).",
    syncOnlineDone: "PublicExport sincronizado ({count} itens).",
    syncFailed: "Falha na sincronização ({mode}): {reason}",
    footerEyebrow: "FONTES & ATRIBUIÇÃO",
    footerCreditsPrefix: "Fontes",
    noDesc: "Sem descrição disponível neste idioma.",
  },
  en: {
    pageTitle: "Encyclopedia · Arquivo Prime",
    skipToContent: "Skip to content",
    brandSub: "ENCYCLOPEDIA",
    navCatalog: "Catalog & Inventory",
    navStarChart: "Star Chart 3D",
    navWiki: "Encyclopedia",
    searchLabel: "Search encyclopedia",
    searchPlaceholder: "Search Warframe, Mod, Relic, Node...",
    searchClear: "Clear search",
    uiLangLabel: "UI",
    itemLangLabel: "Items",
    themeDark: "Dark",
    themeLight: "Light",
    themeToggleLabel: "Toggle dark/light theme",
    heroEyebrow: "CANONICAL ENCYCLOPEDIA · OFFICIAL DE DATA",
    heroTitle: "Origin System Archive",
    heroSubtitle: "Browse gear, rank-scaled mods, relics, crafting recipes, and official drop tables.",
    reloadLocal: "Reload Local Catalog",
    syncOnline: "Sync PublicExport",
    reloadLocalShort: "Reload Local",
    syncOnlineShort: "Sync PublicExport",
    viewGrid: "Grid",
    viewList: "List",
    statusReady: "{count} items",
    statusPending: "Catalog empty",
    statusOffline: "Status unavailable",
    snapshotPrefix: "Snapshot",
    sourcesPrefix: "Sources",
    kindAll: "All",
    kindWarframe: "Warframes",
    kindWeapon: "Weapons",
    kindCompanion: "Companions",
    kindMod: "Mods",
    kindArcane: "Arcanes",
    kindRelic: "Relics",
    kindResource: "Resources",
    kindNode: "Map Nodes",
    kindEnemy: "Enemies",
    kindPart: "Parts",
    kindGear: "Gear",
    rarityCommon: "Common",
    rarityUncommon: "Uncommon",
    rarityRare: "Rare",
    rarityLegendary: "Legendary",
    rarityPrimed: "Primed",
    rarityRiven: "Riven",
    rarityArchon: "Archon",
    vaulted: "Vaulted",
    inRotation: "In Rotation",
    ownedBadge: "Owned: {qty}",
    youOwn: "You own: {qty}",
    showingRange: "Showing {from}–{to} of {total}",
    searchResultsCount: "{count} result(s) for “{query}”",
    emptyTitle: "No items found",
    emptyBody: "Try adjusting your search query, switching category, or reloading the local catalog.",
    clearFilters: "Clear filters",
    errorTitle: "Could not load this section",
    retry: "Retry",
    prevPage: "Previous",
    nextPage: "Next",
    hoverTopDrops: "Top sources / drops",
    hoverNoDrops: "No direct drops recorded",
    hoverHint: "Click or press Enter to open full item sheet",
    backToCatalog: "← Back to catalog",
    breadcrumbHome: "Encyclopedia",
    openWiki: "Open Wiki ↗",
    openStarChart: "Star Chart 3D ↗",
    openItemSheet: "Open item",
    masteryReq: "Mastery",
    ducats: "Ducats",
    craftable: "Craftable",
    yes: "Yes",
    no: "No",
    polarity: "Polarity",
    baseDrain: "Base Drain",
    fusionLimit: "Max Rank",
    compatibility: "Compatibility",
    dynamicRank: "Rank Simulator",
    dynamicDrain: "Drain: {drain}",
    effectAtRank: "Effect at Rank {rank}",
    techAttributes: "Technical Attributes",
    recipeTitle: "Recipe Tree",
    buildPrice: "Build Cost",
    buildTime: "Build Time",
    resultQty: "Yield",
    creditsUnit: "Credits",
    noRecipe: "No crafting recipe recorded for this item.",
    dropSourcesTitle: "Where to Drop / Find",
    colSource: "Source / Location",
    colRotation: "Rotation / Stage",
    colRarity: "Rarity",
    colChance: "Chance",
    colAction: "Link",
    noDropSources: "No direct drop table entries recorded for this item.",
    rewardsTitle: "Contained Rewards",
    colReward: "Reward",
    colIntact: "Intact",
    colExceptional: "Exceptional",
    colFlawless: "Flawless",
    colRadiant: "Radiant",
    itemNotFoundTitle: "Item not found in catalog",
    itemNotFoundBody: "Check the canonical identifier or reload the local catalog.",
    syncingLocal: "Reloading local catalog...",
    syncingOnline: "Syncing official Digital Extremes PublicExport...",
    syncLocalDone: "Local catalog reloaded ({count} items).",
    syncOnlineDone: "PublicExport synced ({count} items).",
    syncFailed: "Sync failed ({mode}): {reason}",
    footerEyebrow: "SOURCES & ATTRIBUTION",
    footerCreditsPrefix: "Sources",
    noDesc: "No description available in this language.",
  },
};

const POLARITY_MAP = {
  AP_ATTACK: { name: "Madurai", symbol: "V" },
  MADURAI: { name: "Madurai", symbol: "V" },
  AP_DEFENSE: { name: "Vazarin", symbol: "D" },
  VAZARIN: { name: "Vazarin", symbol: "D" },
  AP_TACTIC: { name: "Naramon", symbol: "—" },
  NARAMON: { name: "Naramon", symbol: "—" },
  AP_POWER: { name: "Zenurik", symbol: "=" },
  ZENURIK: { name: "Zenurik", symbol: "=" },
  AP_WARD: { name: "Unairu", symbol: "R" },
  UNAIRU: { name: "Unairu", symbol: "R" },
  AP_PRECEPT: { name: "Penjaga", symbol: "Y" },
  PENJAGA: { name: "Penjaga", symbol: "Y" },
  AP_UMBRA: { name: "Umbra", symbol: "U" },
  UMBRA: { name: "Umbra", symbol: "U" },
  AP_ANY: { name: "Aura", symbol: "O" },
  AURA: { name: "Aura", symbol: "O" },
  AP_UNIVERSAL: { name: "Universal", symbol: "✦" },
  UNIVERSAL: { name: "Universal", symbol: "✦" },
};

const state = {
  theme: "dark",
  uiLang: "pt-BR",
  itemLang: "pt-BR",
  viewMode: "grid",
  kind: "",
  query: "",
  page: 1,
  status: null,
  listData: null,
  detailItem: null,
  selectedModRank: 0,
  serverConfig: {},
  hoverCache: new Map(),
  syncBusy: false,
  searchTimer: null,
  hoverTimer: null,
  hoverAbort: null,
  catalogAbort: null,
  detailAbort: null,
  activeHoverAnchor: null,
};

const els = {};

function cacheElements() {
  els.globalSearch = document.getElementById("global-search");
  els.searchClear = document.getElementById("search-clear");
  els.statusPill = document.getElementById("catalog-status-pill");
  els.statusText = document.getElementById("catalog-status-text");
  els.uiLangSelect = document.getElementById("ui-lang-select");
  els.itemLangSelect = document.getElementById("item-lang-select");
  els.themeToggle = document.getElementById("theme-toggle");
  els.themeLabel = document.getElementById("theme-label");
  els.syncBanner = document.getElementById("sync-banner");
  els.catalogView = document.getElementById("catalog-view");
  els.catalogSubtitle = document.getElementById("catalog-subtitle");
  els.kindFilters = document.getElementById("kind-filters");
  els.resultsSummary = document.getElementById("results-summary");
  els.catalogState = document.getElementById("catalog-state");
  els.catalogGrid = document.getElementById("catalog-grid");
  els.pagination = document.getElementById("pagination");
  els.itemView = document.getElementById("item-view");
  els.hoverCard = document.getElementById("hover-card");
  els.footerAttribution = document.getElementById("footer-attribution");
  els.footerSyncMeta = document.getElementById("footer-sync-meta");
  els.btnSyncLocal = document.getElementById("btn-sync-local");
  els.btnSyncOnline = document.getElementById("btn-sync-online");
}

function t(key, vars = {}) {
  const dict = I18N[state.uiLang] || I18N["pt-BR"];
  let text = dict[key] ?? I18N["pt-BR"][key] ?? key;
  for (const [k, v] of Object.entries(vars)) {
    text = text.replaceAll(`{${k}}`, String(v));
  }
  return text;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatNumber(num) {
  const n = Number(num);
  if (!Number.isFinite(n)) return "0";
  return new Intl.NumberFormat(state.uiLang === "en" ? "en-US" : "pt-BR").format(n);
}

function formatChance(value) {
  if (value == null || value === "") return "—";
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed.endsWith("%")) return trimmed;
    const parsed = Number(trimmed.replace(",", "."));
    if (!Number.isFinite(parsed)) return trimmed;
    value = parsed;
  }
  const num = Number(value);
  if (!Number.isFinite(num)) return "—";
  const locale = state.uiLang === "en" ? "en-US" : "pt-BR";
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(num)}%`;
}

function formatDateTime(isoOrStr) {
  if (!isoOrStr) return "—";
  const d = new Date(isoOrStr);
  if (Number.isNaN(d.getTime())) return String(isoOrStr);
  return new Intl.DateTimeFormat(state.uiLang === "en" ? "en-US" : "pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(d);
}

function formatDuration(seconds) {
  const s = Number(seconds);
  if (!Number.isFinite(s) || s <= 0) return "—";
  const hours = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const rem = Math.floor(s % 60);
  if (hours >= 24 && hours % 24 === 0) return `${hours / 24}d`;
  if (hours > 0) return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  if (mins > 0) return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
  return `${rem}s`;
}

function safeExternalUrl(raw) {
  if (!raw) return "";
  try {
    const url = new URL(String(raw), window.location.href);
    if (url.protocol === "https:" || url.protocol === "http:") {
      return url.href;
    }
  } catch (_) {}
  return "";
}

function normalizeMapHref(mapHash) {
  if (!mapHash) return "";
  const cleaned = String(mapHash).trim().replace(/^#\/?/, "");
  if (!cleaned) return "";
  const segments = cleaned.split("/").filter(Boolean).map((seg) => encodeURIComponent(seg));
  if (!segments.length) return "";
  return `/mapa-estelar-beta/index.html#${segments.join("/")}`;
}

function resolveIconAsset(raw) {
  if (!raw || typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    return safeExternalUrl(trimmed);
  }
  if (trimmed.startsWith("./assets/")) {
    return `/mapa-estelar-beta/${trimmed.slice(2)}`;
  }
  if (trimmed.startsWith("assets/")) {
    return `/mapa-estelar-beta/${trimmed}`;
  }
  if (trimmed.startsWith("/")) {
    return trimmed;
  }
  return `/${trimmed}`;
}

function kindGlyph(kind) {
  switch (String(kind || "").toLowerCase()) {
    case "warframe": return "WF";
    case "weapon": return "AR";
    case "companion": return "CP";
    case "mod": return "MOD";
    case "arcane": return "ARC";
    case "relic": return "REL";
    case "resource": return "RES";
    case "node": return "NO";
    case "enemy": return "INI";
    case "part": return "PT";
    default: return "◇";
  }
}

function renderThumb(iconAsset, kind, className = "item-thumb") {
  const src = resolveIconAsset(iconAsset);
  const glyph = escapeHtml(kindGlyph(kind));
  if (!src) {
    return `<span class="${className}"><span class="item-fallback-glyph" aria-hidden="true">${glyph}</span></span>`;
  }
  return `
    <span class="${className}">
      <img src="${escapeHtml(src)}" alt="" loading="lazy" decoding="async" data-fallback-glyph="1">
      <span class="item-fallback-glyph" aria-hidden="true" hidden>${glyph}</span>
    </span>
  `;
}

function normalizeRarityKey(rarity) {
  const r = String(rarity || "").trim().toLowerCase();
  if (r.includes("primed") || r.includes("legend")) return "legendary";
  if (r.includes("riven")) return "riven";
  if (r.includes("archon")) return "archon";
  if (r.includes("rar")) return "rare";
  if (r.includes("uncommon") || r.includes("incomum")) return "uncommon";
  if (r.includes("common") || r.includes("comum")) return "common";
  return "";
}

function localizeRarity(rarity) {
  const key = normalizeRarityKey(rarity);
  if (key === "common") return t("rarityCommon");
  if (key === "uncommon") return t("rarityUncommon");
  if (key === "rare") return t("rarityRare");
  if (key === "legendary") return String(rarity || "").toLowerCase().includes("primed") ? t("rarityPrimed") : t("rarityLegendary");
  if (key === "riven") return t("rarityRiven");
  if (key === "archon") return t("rarityArchon");
  return rarity ? String(rarity) : "";
}

function localizeKind(kind) {
  const k = String(kind || "").toLowerCase();
  const map = {
    warframe: "kindWarframe",
    weapon: "kindWeapon",
    companion: "kindCompanion",
    mod: "kindMod",
    arcane: "kindArcane",
    relic: "kindRelic",
    resource: "kindResource",
    node: "kindNode",
    enemy: "kindEnemy",
    part: "kindPart",
    gear: "kindGear",
  };
  return map[k] ? t(map[k]) : (kind || "—");
}

function formatItemTitleHtml(item) {
  const safeName = escapeHtml(item?.name || item?.canonicalId || "—");
  if (String(item?.kind || "").toLowerCase() === "mod") {
    return `<span class="mod-prefix">Mod · </span>${safeName}`;
  }
  return safeName;
}

function formatPolarity(rawPolarity) {
  if (!rawPolarity) return { name: "—", symbol: "·" };
  const key = String(rawPolarity).trim().toUpperCase();
  return POLARITY_MAP[key] || { name: String(rawPolarity), symbol: key.slice(0, 2) };
}

function readLocalPrefs() {
  try {
    return JSON.parse(localStorage.getItem(PREFS_STORAGE_KEY) || "{}");
  } catch (_) {
    return {};
  }
}

function writeLocalPrefs() {
  try {
    localStorage.setItem(
      PREFS_STORAGE_KEY,
      JSON.stringify({
        theme: state.theme,
        uiLang: state.uiLang,
        itemLang: state.itemLang,
        viewMode: state.viewMode,
      })
    );
  } catch (_) {}
}

function applyTheme(theme) {
  state.theme = theme === "light" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", state.theme);
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute("content", state.theme === "light" ? "#eef1f4" : "#080d13");
  }
  if (els.themeToggle) {
    els.themeToggle.setAttribute("aria-pressed", String(state.theme === "light"));
    els.themeToggle.setAttribute("aria-label", t("themeToggleLabel"));
  }
  if (els.themeLabel) {
    els.themeLabel.textContent = state.theme === "light" ? t("themeLight") : t("themeDark");
  }
}

function applyUiTranslations() {
  document.documentElement.lang = state.uiLang;
  document.title = t("pageTitle");

  for (const node of document.querySelectorAll("[data-i18n]")) {
    const key = node.getAttribute("data-i18n");
    if (key) node.textContent = t(key);
  }

  if (els.globalSearch) {
    els.globalSearch.placeholder = t("searchPlaceholder");
  }
  if (els.searchClear) {
    els.searchClear.setAttribute("aria-label", t("searchClear"));
  }
  if (els.uiLangSelect) {
    els.uiLangSelect.value = state.uiLang;
  }
  if (els.itemLangSelect) {
    els.itemLangSelect.value = state.itemLang;
  }

  applyTheme(state.theme);
  renderKindFilters();
  renderStatusUI();
}

async function fetchJson(url, options = {}) {
  const response = await fetch(url, {
    headers: { Accept: "application/json", ...(options.headers || {}) },
    ...options,
  });
  let payload = null;
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("json")) {
    payload = await response.json().catch(() => null);
  }
  if (!response.ok) {
    const err = new Error(payload?.detail || payload?.title || `HTTP ${response.status}`);
    err.status = response.status;
    err.problem = payload;
    throw err;
  }
  return payload;
}

async function loadConfigFromServer() {
  try {
    const cfg = await fetchJson("/api/config");
    if (!cfg || typeof cfg !== "object") return;
    state.serverConfig = cfg;
    const nextTheme = cfg.theme || cfg.tema;
    const nextUiLang = cfg.uiLang || cfg.idioma;
    const nextItemLang = cfg.itemLang || nextUiLang;

    let changed = false;
    if (nextTheme === "dark" || nextTheme === "light") {
      if (nextTheme !== state.theme) {
        state.theme = nextTheme;
        changed = true;
      }
    }
    if (nextUiLang === "pt-BR" || nextUiLang === "en") {
      if (nextUiLang !== state.uiLang) {
        state.uiLang = nextUiLang;
        changed = true;
      }
    }
    if (nextItemLang === "pt-BR" || nextItemLang === "en") {
      if (nextItemLang !== state.itemLang) {
        state.itemLang = nextItemLang;
        changed = true;
      }
    }
    if (changed) {
      writeLocalPrefs();
      applyUiTranslations();
      refreshActiveRoute();
    }
  } catch (_) {
    // Fallback silent to localStorage when offline or config unavailable
  }
}

async function persistConfig() {
  writeLocalPrefs();
  const payload = {
    ...state.serverConfig,
    tema: state.theme,
    idioma: state.uiLang,
    theme: state.theme,
    uiLang: state.uiLang,
    itemLang: state.itemLang,
    viewMode: state.viewMode,
  };
  try {
    const saved = await fetchJson("/api/config", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (saved && typeof saved === "object") {
      state.serverConfig = saved;
    }
  } catch (_) {
    // localStorage already updated as fast browser fallback
  }
}

function renderStatusUI() {
  const st = state.status;
  if (!st) {
    if (els.statusText) els.statusText.textContent = t("statusOffline");
    if (els.statusPill) els.statusPill.dataset.state = "warn";
    return;
  }

  const total = Number(st.totalItems || 0);
  if (els.statusPill) {
    els.statusPill.dataset.state = st.ready && total > 0 ? "ok" : "warn";
  }
  if (els.statusText) {
    els.statusText.textContent = total > 0
      ? t("statusReady", { count: formatNumber(total) })
      : t("statusPending");
  }

  const sourcesList = Array.isArray(st.sources) && st.sources.length
    ? st.sources.join(" · ")
    : "Digital Extremes · Warframe Wiki";
  const syncedAt = formatDateTime(st.lastSyncedAt);

  if (els.catalogSubtitle) {
    els.catalogSubtitle.textContent = `${t("heroSubtitle")} (${t("snapshotPrefix")}: ${syncedAt})`;
  }
  if (els.footerAttribution) {
    els.footerAttribution.innerHTML = `${escapeHtml(t("footerCreditsPrefix"))}: ${escapeHtml(sourcesList)} · <span class="license-tag">CC BY-SA 3.0</span>`;
  }
  if (els.footerSyncMeta) {
    els.footerSyncMeta.textContent = `${t("snapshotPrefix")}: ${syncedAt}`;
  }
}

async function loadStatus() {
  try {
    state.status = await fetchJson("/api/enciclopedia/status");
  } catch (_) {
    state.status = null;
  }
  renderStatusUI();
  renderKindFilters();
}

function countForKind(countsByKind, kindId) {
  if (!countsByKind || typeof countsByKind !== "object") return null;
  if (!kindId) return state.status?.totalItems ?? null;
  if (typeof countsByKind[kindId] === "number") return countsByKind[kindId];
  const plural = `${kindId}s`;
  if (typeof countsByKind[plural] === "number") return countsByKind[plural];
  return null;
}

function renderKindFilters() {
  if (!els.kindFilters) return;
  const counts = state.status?.countsByKind || null;
  els.kindFilters.innerHTML = KIND_FILTERS.map((f) => {
    const count = countForKind(counts, f.id);
    const active = state.kind === f.id;
    return `
      <button
        type="button"
        class="kind-chip"
        role="tab"
        aria-selected="${active}"
        data-kind="${escapeHtml(f.id)}"
      >
        <span>${escapeHtml(t(f.i18nKey))}</span>
        ${count != null ? `<span class="kind-count">${escapeHtml(formatNumber(count))}</span>` : ""}
      </button>
    `;
  }).join("");
}

function showSkeletons(count = 12) {
  els.catalogState.hidden = true;
  els.pagination.hidden = true;
  els.catalogGrid.hidden = false;
  els.catalogGrid.innerHTML = Array.from({ length: count }, () => `
    <div class="skeleton-card" aria-hidden="true">
      <div class="skeleton-line w-60"></div>
      <div class="skeleton-line w-90"></div>
      <div class="skeleton-line w-40"></div>
    </div>
  `).join("");
}

function renderCatalogItemCard(item) {
  const id = String(item.canonicalId || "");
  const href = `#item/${encodeURIComponent(id)}`;
  const rarityKey = normalizeRarityKey(item.rarity);
  const rarityLabel = localizeRarity(item.rarity);
  const kindLabel = localizeKind(item.kind);
  const subkind = item.subkind ? ` · ${escapeHtml(item.subkind)}` : "";
  const showAlt = item.altName && item.altName.trim() && item.altName.trim() !== String(item.name || "").trim();
  const qty = Number(item.ownedQty || 0);
  const isVaulted = item.vaulted === true || item.vaulted === 1;

  return `
    <a class="item-card" href="${href}" data-canonical-id="${escapeHtml(id)}">
      <div class="item-card-top">
        ${renderThumb(item.iconAsset, item.kind)}
        <div class="item-main">
          <div class="item-kicker">
            <span>${escapeHtml(kindLabel)}${subkind}</span>
          </div>
          <h2 class="item-name">${formatItemTitleHtml(item)}</h2>
          ${showAlt ? `<p class="item-alt-name">${escapeHtml(item.altName)}</p>` : ""}
        </div>
      </div>
      <p class="item-desc">${escapeHtml(item.shortDesc || t("noDesc"))}</p>
      <div class="item-footer">
        <div class="badge-row">
          ${rarityLabel ? `<span class="badge badge-rarity" data-rarity="${escapeHtml(rarityKey)}">${escapeHtml(rarityLabel)}</span>` : ""}
          ${isVaulted ? `<span class="badge badge-vaulted">${escapeHtml(t("vaulted"))}</span>` : ""}
        </div>
        <span class="badge badge-owned${qty > 0 ? " has-qty" : ""}">
          ${escapeHtml(t("ownedBadge", { qty: formatNumber(qty) }))}
        </span>
      </div>
    </a>
  `;
}

function renderPagination(page, limit, total) {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  if (totalPages <= 1) {
    els.pagination.hidden = true;
    els.pagination.innerHTML = "";
    return;
  }

  const buttons = [];
  buttons.push(
    `<button type="button" class="page-btn" data-page="${page - 1}" ${page <= 1 ? "disabled" : ""}>${escapeHtml(t("prevPage"))}</button>`
  );

  const windowPages = new Set([1, totalPages, page - 1, page, page + 1]);
  const sorted = [...windowPages].filter((p) => p >= 1 && p <= totalPages).sort((a, b) => a - b);

  let prev = 0;
  for (const p of sorted) {
    if (prev && p - prev > 1) {
      buttons.push(`<span class="muted" aria-hidden="true">…</span>`);
    }
    buttons.push(
      `<button type="button" class="page-btn" data-page="${p}" ${p === page ? 'aria-current="page"' : ""}>${p}</button>`
    );
    prev = p;
  }

  buttons.push(
    `<button type="button" class="page-btn" data-page="${page + 1}" ${page >= totalPages ? "disabled" : ""}>${escapeHtml(t("nextPage"))}</button>`
  );

  els.pagination.innerHTML = buttons.join("");
  els.pagination.hidden = false;
}

async function loadCatalogItems() {
  if (state.catalogAbort) state.catalogAbort.abort();
  state.catalogAbort = new AbortController();
  const { signal } = state.catalogAbort;

  hideHoverCard();
  showSkeletons(state.query ? 6 : 12);

  try {
    const query = state.query.trim();
    let data;
    if (query) {
      const params = new URLSearchParams({
        q: query,
        lang: state.itemLang,
        kind: state.kind,
        limit: String(SEARCH_LIMIT),
      });
      data = await fetchJson(`/api/enciclopedia/busca?${params}`, { signal });
    } else {
      const params = new URLSearchParams({
        kind: state.kind,
        lang: state.itemLang,
        page: String(state.page),
        limit: String(PAGE_LIMIT),
      });
      data = await fetchJson(`/api/enciclopedia/itens?${params}`, { signal });
    }

    state.listData = data;
    const items = Array.isArray(data?.items) ? data.items : [];

    if (query) {
      els.resultsSummary.textContent = t("searchResultsCount", {
        count: formatNumber(data?.total ?? items.length),
        query,
      });
    } else {
      const total = Number(data?.total ?? items.length);
      const from = total === 0 ? 0 : (state.page - 1) * PAGE_LIMIT + 1;
      const to = Math.min(total, state.page * PAGE_LIMIT);
      els.resultsSummary.textContent = t("showingRange", {
        from: formatNumber(from),
        to: formatNumber(to),
        total: formatNumber(total),
      });
    }

    if (!items.length) {
      els.catalogGrid.hidden = true;
      els.catalogGrid.innerHTML = "";
      els.pagination.hidden = true;
      els.catalogState.hidden = false;
      els.catalogState.innerHTML = `
        <h2>${escapeHtml(t("emptyTitle"))}</h2>
        <p class="muted">${escapeHtml(t("emptyBody"))}</p>
        <button type="button" class="btn btn-quiet" id="btn-clear-filters">${escapeHtml(t("clearFilters"))}</button>
      `;
      return;
    }

    els.catalogState.hidden = true;
    els.catalogGrid.hidden = false;
    els.catalogGrid.dataset.layout = state.viewMode;
    els.catalogGrid.innerHTML = items.map(renderCatalogItemCard).join("");

    if (query) {
      els.pagination.hidden = true;
      els.pagination.innerHTML = "";
    } else {
      renderPagination(Number(data?.page || state.page), Number(data?.limit || PAGE_LIMIT), Number(data?.total || items.length));
    }
  } catch (err) {
    if (err?.name === "AbortError") return;
    els.catalogGrid.hidden = true;
    els.pagination.hidden = true;
    els.catalogState.hidden = false;
    els.catalogState.innerHTML = `
      <h2>${escapeHtml(t("errorTitle"))}</h2>
      <p class="muted">${escapeHtml(err?.message || "Erro de rede")}</p>
      <button type="button" class="btn btn-quiet" id="btn-retry-catalog">${escapeHtml(t("retry"))}</button>
    `;
  }
}

function getModMeta(item) {
  const m = item?.metadata && typeof item.metadata === "object" ? item.metadata : {};
  const polarityRaw = m.polarity ?? m.Polarity;
  const baseDrainRaw = m.baseDrain ?? m.base_drain ?? m.drain ?? 0;
  const fusionLimitRaw = m.fusionLimit ?? m.fusion_limit ?? m.maxRank ?? m.max_rank ?? 0;
  const compat = m.compatName ?? m.compat_name ?? m.type ?? item?.subkind ?? "MOD";
  const levelStats = Array.isArray(m.levelStats)
    ? m.levelStats
    : Array.isArray(m.level_stats)
      ? m.level_stats
      : [];

  return {
    polarity: formatPolarity(polarityRaw),
    baseDrain: Number.isFinite(Number(baseDrainRaw)) ? Number(baseDrainRaw) : 0,
    fusionLimit: Math.max(0, Number.isFinite(Number(fusionLimitRaw)) ? Number(fusionLimitRaw) : (levelStats.length > 1 ? levelStats.length - 1 : 0)),
    compat: String(compat || "MOD"),
    levelStats,
  };
}

function computeModEffectAtRank(item, modMeta, rank) {
  const entry = modMeta.levelStats[rank];
  if (entry) {
    if (Array.isArray(entry.stats) && entry.stats.length) {
      return entry.stats.join(" · ");
    }
    if (typeof entry === "string") return entry;
  }
  const tpl = item?.effectTemplate || item?.shortDesc || "";
  if (!tpl) return t("noDesc");
  return String(tpl)
    .replaceAll("{rank}", String(rank))
    .replaceAll("{level}", String(rank));
}

function renderModShowcase(item) {
  const mod = getModMeta(item);
  const rank = Math.min(state.selectedModRank, mod.fusionLimit);
  const drain = mod.baseDrain + rank;
  const effect = computeModEffectAtRank(item, mod, rank);
  const rarityKey = normalizeRarityKey(item.rarity) || "common";
  const src = resolveIconAsset(item.iconAsset);
  const pips = Array.from({ length: Math.max(1, mod.fusionLimit) }, (_, i) =>
    `<span class="rank-pip${i < rank ? " is-active" : ""}" aria-hidden="true"></span>`
  ).join("");

  return `
    <div class="mod-showcase">
      <div class="mod-card" data-rarity="${escapeHtml(rarityKey)}">
        <div class="mod-card-top">
          <span class="mod-drain-pill" id="mod-card-drain">
            <span>${escapeHtml(String(drain))}</span>
            <span title="${escapeHtml(mod.polarity.name)}">${escapeHtml(mod.polarity.symbol)}</span>
          </span>
        </div>
        <div class="mod-art-window">
          ${src
            ? `<img src="${escapeHtml(src)}" alt="" data-fallback-glyph="1"><span class="item-fallback-glyph" hidden>${escapeHtml(kindGlyph(item.kind))}</span>`
            : `<span class="item-fallback-glyph">${escapeHtml(kindGlyph(item.kind))}</span>`}
        </div>
        <div class="mod-card-body">
          <div class="mod-card-name">${escapeHtml(item.name)}</div>
          <div class="mod-card-effect" id="mod-card-effect">${escapeHtml(effect)}</div>
          <div class="mod-card-compat">${escapeHtml(mod.compat)}</div>
        </div>
        <div class="mod-rank-pips" id="mod-card-pips">${pips}</div>
      </div>

      <div class="mod-controls">
        <span class="eyebrow">${escapeHtml(t("dynamicRank"))}</span>
        <div class="rank-slider-row">
          <div class="rank-slider-head">
            <label for="mod-rank-slider">Rank <span id="mod-rank-readout" class="tabular-nums">${rank} / ${mod.fusionLimit}</span></label>
            <span id="mod-drain-readout" class="tabular-nums">${escapeHtml(t("dynamicDrain", { drain }))} · ${escapeHtml(mod.polarity.name)} (${escapeHtml(mod.polarity.symbol)})</span>
          </div>
          <input
            id="mod-rank-slider"
            type="range"
            min="0"
            max="${mod.fusionLimit}"
            value="${rank}"
            ${mod.fusionLimit <= 0 ? "disabled" : ""}
          >
        </div>
        <div>
          <small class="muted" id="mod-effect-title">${escapeHtml(t("effectAtRank", { rank }))}</small>
          <p id="mod-effect-readout"><strong>${escapeHtml(effect)}</strong></p>
        </div>
        <div class="attr-grid">
          <div class="attr-cell"><span>${escapeHtml(t("polarity"))}</span><strong>${escapeHtml(mod.polarity.name)} (${escapeHtml(mod.polarity.symbol)})</strong></div>
          <div class="attr-cell"><span>${escapeHtml(t("baseDrain"))}</span><strong>${escapeHtml(String(mod.baseDrain))}</strong></div>
          <div class="attr-cell"><span>${escapeHtml(t("fusionLimit"))}</span><strong>${escapeHtml(String(mod.fusionLimit))}</strong></div>
          <div class="attr-cell"><span>${escapeHtml(t("compatibility"))}</span><strong>${escapeHtml(mod.compat)}</strong></div>
        </div>
      </div>
    </div>
  `;
}

function updateModRankInteractive(rankValue) {
  const item = state.detailItem;
  if (!item) return;
  const mod = getModMeta(item);
  const rank = Math.max(0, Math.min(mod.fusionLimit, Number(rankValue) || 0));
  state.selectedModRank = rank;

  const drain = mod.baseDrain + rank;
  const effect = computeModEffectAtRank(item, mod, rank);

  const drainPill = document.getElementById("mod-card-drain");
  const cardEffect = document.getElementById("mod-card-effect");
  const cardPips = document.getElementById("mod-card-pips");
  const rankReadout = document.getElementById("mod-rank-readout");
  const drainReadout = document.getElementById("mod-drain-readout");
  const effectTitle = document.getElementById("mod-effect-title");
  const effectReadout = document.getElementById("mod-effect-readout");

  if (drainPill) {
    drainPill.innerHTML = `<span>${escapeHtml(String(drain))}</span><span title="${escapeHtml(mod.polarity.name)}">${escapeHtml(mod.polarity.symbol)}</span>`;
  }
  if (cardEffect) cardEffect.textContent = effect;
  if (cardPips) {
    cardPips.innerHTML = Array.from({ length: Math.max(1, mod.fusionLimit) }, (_, i) =>
      `<span class="rank-pip${i < rank ? " is-active" : ""}" aria-hidden="true"></span>`
    ).join("");
  }
  if (rankReadout) rankReadout.textContent = `${rank} / ${mod.fusionLimit}`;
  if (drainReadout) {
    drainReadout.textContent = `${t("dynamicDrain", { drain })} · ${mod.polarity.name} (${mod.polarity.symbol})`;
  }
  if (effectTitle) effectTitle.textContent = t("effectAtRank", { rank });
  if (effectReadout) effectReadout.innerHTML = `<strong>${escapeHtml(effect)}</strong>`;
}

function renderAttributesSection(item) {
  const m = item?.metadata && typeof item.metadata === "object" ? item.metadata : {};
  const entries = Object.entries(m).filter(([key, val]) => {
    if (key === "levelStats" || key === "level_stats") return false;
    if (val == null || val === "" || typeof val === "object") return false;
    return true;
  });

  if (!entries.length) return "";
  return `
    <section class="prime-panel detail-section">
      <h2>${escapeHtml(t("techAttributes"))}</h2>
      <div class="attr-grid">
        ${entries.map(([key, val]) => {
          const displayVal = key.toLowerCase() === "polarity"
            ? `${formatPolarity(val).name} (${formatPolarity(val).symbol})`
            : String(val);
          return `<div class="attr-cell"><span>${escapeHtml(key)}</span><strong>${escapeHtml(displayVal)}</strong></div>`;
        }).join("")}
      </div>
    </section>
  `;
}

function renderRecipeSection(item) {
  const recipe = item?.recipe;
  const ingredients = Array.isArray(recipe?.ingredients) ? recipe.ingredients : [];
  if (!recipe && !ingredients.length) {
    return `
      <section class="prime-panel detail-section">
        <h2>${escapeHtml(t("recipeTitle"))}</h2>
        <p class="muted">${escapeHtml(t("noRecipe"))}</p>
      </section>
    `;
  }

  const buildPrice = Number(recipe.buildPrice ?? recipe.build_price ?? 0);
  const buildTimeSec = Number(recipe.buildTimeSec ?? recipe.build_time_sec ?? 0);
  const resultQty = Number(recipe.resultQty ?? recipe.result_qty ?? 1);

  return `
    <section class="prime-panel detail-section">
      <h2>${escapeHtml(t("recipeTitle"))}</h2>
      <div class="recipe-meta">
        ${buildPrice > 0 ? `<div class="stat-chip"><span>${escapeHtml(t("buildPrice"))}</span><strong>${escapeHtml(formatNumber(buildPrice))} ${escapeHtml(t("creditsUnit"))}</strong></div>` : ""}
        ${buildTimeSec > 0 ? `<div class="stat-chip"><span>${escapeHtml(t("buildTime"))}</span><strong>${escapeHtml(formatDuration(buildTimeSec))}</strong></div>` : ""}
        ${resultQty > 1 ? `<div class="stat-chip"><span>${escapeHtml(t("resultQty"))}</span><strong>×${escapeHtml(formatNumber(resultQty))}</strong></div>` : ""}
      </div>
      <ul class="recipe-tree">
        ${ingredients.map((ing) => {
          const ingId = String(ing.canonicalId || ing.ingredientId || ing.id || "");
          const qty = Number(ing.quantity || 1);
          const owned = Number(ing.ownedQty || 0);
          const href = ingId ? `#item/${encodeURIComponent(ingId)}` : "#";
          return `
            <li>
              <a class="recipe-node" href="${href}" ${ingId ? `data-canonical-id="${escapeHtml(ingId)}"` : ""}>
                <span class="recipe-node-left">
                  ${renderThumb(ing.iconAsset, ing.kind || "resource", "recipe-node-thumb")}
                  <span>
                    <strong>${escapeHtml(ing.name || ingId)}</strong>
                    ${ing.kind ? `<br><small class="muted">${escapeHtml(localizeKind(ing.kind))}</small>` : ""}
                  </span>
                </span>
                <span class="recipe-qty${owned >= qty ? " is-met" : ""}">
                  ${escapeHtml(formatNumber(owned))} / ${escapeHtml(formatNumber(qty))}
                </span>
              </a>
            </li>
          `;
        }).join("")}
      </ul>
    </section>
  `;
}

function renderRewardsSection(item) {
  const rewards = Array.isArray(item?.rewards) ? item.rewards : [];
  if (!rewards.length) return "";
  const hasRefinements = rewards.some((r) => r.chanceIntact != null || r.chanceRadiant != null);

  return `
    <section class="prime-panel detail-section full-span">
      <h2>${escapeHtml(t("rewardsTitle"))}</h2>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th scope="col">${escapeHtml(t("colReward"))}</th>
              <th scope="col">${escapeHtml(t("colRarity"))}</th>
              ${hasRefinements
                ? `<th scope="col">${escapeHtml(t("colIntact"))}</th><th scope="col">${escapeHtml(t("colExceptional"))}</th><th scope="col">${escapeHtml(t("colFlawless"))}</th><th scope="col">${escapeHtml(t("colRadiant"))}</th>`
                : `<th scope="col">${escapeHtml(t("colChance"))}</th>`}
            </tr>
          </thead>
          <tbody>
            ${rewards.map((rw) => {
              const rwId = String(rw.canonicalId || rw.rewardId || "");
              const rwName = rw.name || rwId || "—";
              const rarityKey = normalizeRarityKey(rw.rarity);
              const rarityLabel = localizeRarity(rw.rarity);
              return `
                <tr>
                  <td>
                    ${rwId
                      ? `<a class="table-link" href="#item/${encodeURIComponent(rwId)}" data-canonical-id="${escapeHtml(rwId)}">${escapeHtml(rwName)}</a>`
                      : escapeHtml(rwName)}
                  </td>
                  <td>${rarityLabel ? `<span class="badge badge-rarity" data-rarity="${escapeHtml(rarityKey)}">${escapeHtml(rarityLabel)}</span>` : "—"}</td>
                  ${hasRefinements
                    ? `<td class="tabular-nums">${escapeHtml(formatChance(rw.chanceIntact))}</td>
                       <td class="tabular-nums">${escapeHtml(formatChance(rw.chanceExceptional))}</td>
                       <td class="tabular-nums">${escapeHtml(formatChance(rw.chanceFlawless))}</td>
                       <td class="tabular-nums">${escapeHtml(formatChance(rw.chanceRadiant))}</td>`
                    : `<td class="tabular-nums">${escapeHtml(formatChance(rw.chance))}</td>`}
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function renderDropSourcesSection(item) {
  const drops = Array.isArray(item?.dropSources) ? item.dropSources : [];
  if (!drops.length) {
    return `
      <section class="prime-panel detail-section full-span">
        <h2>${escapeHtml(t("dropSourcesTitle"))}</h2>
        <p class="muted">${escapeHtml(t("noDropSources"))}</p>
      </section>
    `;
  }

  return `
    <section class="prime-panel detail-section full-span">
      <h2>${escapeHtml(t("dropSourcesTitle"))}</h2>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th scope="col">${escapeHtml(t("colSource"))}</th>
              <th scope="col">${escapeHtml(t("colRotation"))}</th>
              <th scope="col">${escapeHtml(t("colRarity"))}</th>
              <th scope="col">${escapeHtml(t("colChance"))}</th>
              <th scope="col">${escapeHtml(t("colAction"))}</th>
            </tr>
          </thead>
          <tbody>
            ${drops.map((drop) => {
              const mapHref = normalizeMapHref(drop.mapHash);
              const srcId = String(drop.sourceId || "");
              const canLinkItem = Boolean(srcId && srcId !== item.canonicalId);
              const rarityKey = normalizeRarityKey(drop.rarity);
              const rarityLabel = localizeRarity(drop.rarity);

              let actionHtml = "—";
              if (mapHref) {
                actionHtml = `<a class="map-cta" href="${escapeHtml(mapHref)}">${escapeHtml(t("openStarChart"))}</a>`;
              } else if (canLinkItem) {
                actionHtml = `<a class="table-link" href="#item/${encodeURIComponent(srcId)}" data-canonical-id="${escapeHtml(srcId)}">${escapeHtml(t("openItemSheet"))}</a>`;
              }

              return `
                <tr>
                  <td>
                    ${canLinkItem
                      ? `<a class="table-link" href="#item/${encodeURIComponent(srcId)}" data-canonical-id="${escapeHtml(srcId)}">${escapeHtml(drop.sourceLabel || srcId)}</a>`
                      : escapeHtml(drop.sourceLabel || srcId || "—")}
                    ${drop.sourceType ? ` <small class="muted">(${escapeHtml(drop.sourceType)})</small>` : ""}
                  </td>
                  <td>${escapeHtml(drop.rotation || "—")}</td>
                  <td>${rarityLabel ? `<span class="badge badge-rarity" data-rarity="${escapeHtml(rarityKey)}">${escapeHtml(rarityLabel)}</span>` : "—"}</td>
                  <td class="tabular-nums">${escapeHtml(formatChance(drop.chance))}</td>
                  <td>${actionHtml}</td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function renderItemDetail(item) {
  state.detailItem = item;
  const modMeta = getModMeta(item);
  state.selectedModRank = Math.min(modMeta.fusionLimit, state.selectedModRank || 0);

  const isMod = String(item.kind || "").toLowerCase() === "mod";
  const kindLabel = localizeKind(item.kind);
  const rarityKey = normalizeRarityKey(item.rarity);
  const rarityLabel = localizeRarity(item.rarity);
  const wikiHref = safeExternalUrl(item.wikiUrl);
  const showAlt = item.altName && item.altName.trim() && item.altName.trim() !== String(item.name || "").trim();
  const isVaulted = item.vaulted === true || item.vaulted === 1;
  const qty = Number(item.ownedQty || 0);
  const mapHref = normalizeMapHref(item.metadata?.mapHash || item.mapHash);

  const attrAttributionSources = Array.isArray(item.attribution?.sources) && item.attribution.sources.length
    ? item.attribution.sources.join(" · ")
    : (Array.isArray(state.status?.sources) && state.status.sources.length ? state.status.sources.join(" · ") : "Digital Extremes · Warframe Wiki");
  const attrLicense = item.attribution?.license || "CC BY-SA 3.0";
  const attrDate = formatDateTime(item.attribution?.lastSyncedAt || item.attribution?.syncedAt || state.status?.lastSyncedAt);

  els.itemView.innerHTML = `
    <div class="detail-nav">
      <button type="button" class="btn btn-quiet" id="btn-back-catalog">${escapeHtml(t("backToCatalog"))}</button>
      <nav class="breadcrumbs" aria-label="Breadcrumb">
        <a href="#/">${escapeHtml(t("breadcrumbHome"))}</a>
        <a href="#/" data-crumb-kind="${escapeHtml(item.kind || "")}">${escapeHtml(kindLabel)}</a>
        <span aria-current="page">${escapeHtml(item.name || item.canonicalId)}</span>
      </nav>
    </div>

    <article class="prime-panel detail-hero">
      ${isMod ? "" : renderThumb(item.iconAsset, item.kind, "detail-art-frame")}
      <div class="detail-header-info"${isMod ? ' style="grid-column: 1 / -1;"' : ""}>
        <div class="detail-title-row">
          <div>
            <span class="eyebrow">${escapeHtml(kindLabel)}${item.subkind ? ` · ${escapeHtml(item.subkind)}` : ""}</span>
            <h1>${formatItemTitleHtml(item)}</h1>
            ${showAlt ? `<p class="muted">${escapeHtml(item.altName)}</p>` : ""}
          </div>
          <div class="detail-links">
            ${mapHref ? `<a class="map-cta" href="${escapeHtml(mapHref)}">${escapeHtml(t("openStarChart"))}</a>` : ""}
            ${wikiHref ? `<a class="btn btn-quiet btn-sm" href="${escapeHtml(wikiHref)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t("openWiki"))}</a>` : ""}
          </div>
        </div>

        <div class="badge-row">
          <code>${escapeHtml(item.canonicalId)}</code>
          ${rarityLabel ? `<span class="badge badge-rarity" data-rarity="${escapeHtml(rarityKey)}">${escapeHtml(rarityLabel)}</span>` : ""}
          ${item.vaulted != null ? `<span class="badge badge-vaulted">${escapeHtml(isVaulted ? t("vaulted") : t("inRotation"))}</span>` : ""}
          <span class="badge badge-owned${qty > 0 ? " has-qty" : ""}">${escapeHtml(t("youOwn", { qty: formatNumber(qty) }))}</span>
        </div>

        ${item.shortDesc ? `<p>${escapeHtml(item.shortDesc)}</p>` : ""}

        <div class="detail-stats-bar">
          ${item.masteryReq != null ? `<div class="stat-chip"><span>${escapeHtml(t("masteryReq"))}</span><strong>MR ${escapeHtml(formatNumber(item.masteryReq))}</strong></div>` : ""}
          ${item.ducats != null ? `<div class="stat-chip"><span>${escapeHtml(t("ducats"))}</span><strong>${escapeHtml(formatNumber(item.ducats))}</strong></div>` : ""}
          <div class="stat-chip"><span>${escapeHtml(t("craftable"))}</span><strong>${escapeHtml(item.craftable ? t("yes") : t("no"))}</strong></div>
        </div>

        ${isMod ? renderModShowcase(item) : ""}
      </div>
    </article>

    <div class="detail-sections">
      ${renderRecipeSection(item)}
      ${renderAttributesSection(item)}
      ${renderRewardsSection(item)}
      ${renderDropSourcesSection(item)}
    </div>

    <div class="prime-panel" style="padding: 12px 16px; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px;">
      <small class="muted">
        ${escapeHtml(t("footerCreditsPrefix"))}: ${escapeHtml(attrAttributionSources)} · ${escapeHtml(attrDate)} · <span class="license-tag">${escapeHtml(attrLicense)}</span>
      </small>
      <div class="detail-links">
        <button type="button" class="btn btn-quiet btn-sm" data-detail-sync="local">${escapeHtml(t("reloadLocalShort"))}</button>
        <button type="button" class="btn btn-quiet btn-sm" data-detail-sync="online">${escapeHtml(t("syncOnlineShort"))}</button>
      </div>
    </div>
  `;
}

async function loadItemDetail(canonicalId) {
  if (state.detailAbort) state.detailAbort.abort();
  state.detailAbort = new AbortController();
  const { signal } = state.detailAbort;

  hideHoverCard();
  els.catalogView.hidden = true;
  els.itemView.hidden = false;
  els.itemView.innerHTML = `
    <div class="detail-nav">
      <button type="button" class="btn btn-quiet" id="btn-back-catalog">${escapeHtml(t("backToCatalog"))}</button>
    </div>
    <div class="skeleton-card" style="height: 240px;">
      <div class="skeleton-line w-60"></div>
      <div class="skeleton-line w-90"></div>
      <div class="skeleton-line w-40"></div>
    </div>
  `;

  try {
    const encoded = encodeURIComponent(canonicalId);
    const item = await fetchJson(`/api/enciclopedia/itens/${encoded}?lang=${encodeURIComponent(state.itemLang)}`, { signal });
    state.selectedModRank = 0;
    renderItemDetail(item);
    window.scrollTo({ top: 0, behavior: "auto" });
  } catch (err) {
    if (err?.name === "AbortError") return;
    const is404 = err?.status === 404;
    els.itemView.innerHTML = `
      <div class="detail-nav">
        <button type="button" class="btn btn-quiet" id="btn-back-catalog">${escapeHtml(t("backToCatalog"))}</button>
      </div>
      <div class="state-box">
        <h2>${escapeHtml(is404 ? t("itemNotFoundTitle") : t("errorTitle"))}</h2>
        <p class="muted">${escapeHtml(is404 ? t("itemNotFoundBody") : (err?.message || "Erro"))}</p>
        <button type="button" class="btn btn-quiet" id="btn-retry-detail">${escapeHtml(t("retry"))}</button>
      </div>
    `;
  }
}

function parseRoute() {
  const hash = window.location.hash || "";
  if (hash.startsWith("#item/")) {
    const rawId = hash.slice("#item/".length);
    try {
      return { view: "item", canonicalId: decodeURIComponent(rawId) };
    } catch (_) {
      return { view: "item", canonicalId: rawId };
    }
  }
  return { view: "catalog" };
}

function refreshActiveRoute() {
  const route = parseRoute();
  if (route.view === "item" && route.canonicalId) {
    loadItemDetail(route.canonicalId);
  } else {
    els.itemView.hidden = true;
    els.catalogView.hidden = false;
    loadCatalogItems();
  }
}

function positionHoverCard(anchor) {
  const card = els.hoverCard;
  if (!card || card.hidden || !anchor) return;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const margin = 8;
  const gap = 12;

  const anchorRect = anchor.getBoundingClientRect();
  const cardRect = card.getBoundingClientRect();
  const cardW = cardRect.width || 340;
  const cardH = cardRect.height || 240;

  let left = anchorRect.right + gap;
  if (left + cardW > vw - margin) {
    left = anchorRect.left - cardW - gap;
  }
  if (left < margin) {
    left = anchorRect.left;
  }
  left = Math.max(margin, Math.min(left, vw - cardW - margin));

  let top = anchorRect.top;
  if (top + cardH > vh - margin) {
    top = vh - cardH - margin;
  }
  top = Math.max(margin, Math.min(top, vh - cardH - margin));

  card.style.left = `${Math.round(left)}px`;
  card.style.top = `${Math.round(top)}px`;
}

function renderHoverCardContent(data) {
  const rarityKey = normalizeRarityKey(data.rarity);
  const rarityLabel = localizeRarity(data.rarity);
  const kindLabel = localizeKind(data.kind);
  const showAlt = data.altName && data.altName.trim() && data.altName.trim() !== String(data.name || "").trim();
  const qty = Number(data.ownedQty || 0);
  const isVaulted = data.vaulted === true || data.vaulted === 1;
  const topDrops = Array.isArray(data.topDrops) ? data.topDrops.slice(0, 4) : [];

  els.hoverCard.innerHTML = `
    <div class="hover-head">
      ${renderThumb(data.iconAsset, data.kind, "hover-thumb")}
      <div class="item-main">
        <div class="item-kicker">
          <span>${escapeHtml(kindLabel)}${data.subkind ? ` · ${escapeHtml(data.subkind)}` : ""}</span>
        </div>
        <h3 class="hover-title">${formatItemTitleHtml(data)}</h3>
        ${showAlt ? `<p class="item-alt-name">${escapeHtml(data.altName)}</p>` : ""}
      </div>
    </div>

    <div class="badge-row">
      ${rarityLabel ? `<span class="badge badge-rarity" data-rarity="${escapeHtml(rarityKey)}">${escapeHtml(rarityLabel)}</span>` : ""}
      ${isVaulted ? `<span class="badge badge-vaulted">${escapeHtml(t("vaulted"))}</span>` : ""}
      <span class="badge badge-owned${qty > 0 ? " has-qty" : ""}">${escapeHtml(t("youOwn", { qty: formatNumber(qty) }))}</span>
    </div>

    ${data.shortDesc ? `<p class="muted" style="font-size: 12.5px;">${escapeHtml(data.shortDesc)}</p>` : ""}

    <div>
      <span class="eyebrow" style="margin-bottom: 5px;">${escapeHtml(t("hoverTopDrops"))}</span>
      ${topDrops.length
        ? `<ul class="hover-drops">${topDrops.map((d) => `
            <li>
              <span>${escapeHtml(d.sourceLabel || d.sourceId || "—")}${d.rotation ? ` <small class="muted">(${escapeHtml(d.rotation)})</small>` : ""}</span>
              <strong class="tabular-nums">${escapeHtml(formatChance(d.chance))}</strong>
            </li>`).join("")}</ul>`
        : `<p class="muted" style="font-size: 12px;">${escapeHtml(t("hoverNoDrops"))}</p>`}
    </div>

    <div class="hover-hint">${escapeHtml(t("hoverHint"))}</div>
  `;
}

function hideHoverCard() {
  clearTimeout(state.hoverTimer);
  if (state.hoverAbort) state.hoverAbort.abort();
  state.activeHoverAnchor = null;
  if (els.hoverCard) {
    els.hoverCard.hidden = true;
    els.hoverCard.setAttribute("aria-hidden", "true");
  }
}

function scheduleHoverCard(anchor) {
  const canonicalId = anchor?.dataset?.canonicalId;
  if (!canonicalId) return;

  clearTimeout(state.hoverTimer);
  state.activeHoverAnchor = anchor;

  state.hoverTimer = setTimeout(async () => {
    if (state.activeHoverAnchor !== anchor) return;
    const cacheKey = `${canonicalId}::${state.itemLang}`;
    let data = state.hoverCache.get(cacheKey);

    if (!data) {
      if (state.hoverAbort) state.hoverAbort.abort();
      state.hoverAbort = new AbortController();
      try {
        data = await fetchJson(
          `/api/enciclopedia/hover/${encodeURIComponent(canonicalId)}?lang=${encodeURIComponent(state.itemLang)}`,
          { signal: state.hoverAbort.signal }
        );
        state.hoverCache.set(cacheKey, data);
      } catch (err) {
        if (err?.name === "AbortError") return;
        return;
      }
    }

    if (state.activeHoverAnchor !== anchor) return;
    renderHoverCardContent(data);
    els.hoverCard.hidden = false;
    els.hoverCard.setAttribute("aria-hidden", "false");
    positionHoverCard(anchor);
  }, HOVER_DELAY_MS);
}

function showBanner(message, tone = "info") {
  if (!els.syncBanner) return;
  els.syncBanner.dataset.tone = tone;
  els.syncBanner.innerHTML = `<span>${escapeHtml(message)}</span><button type="button" class="search-clear" id="btn-close-banner" aria-label="Fechar aviso">×</button>`;
  els.syncBanner.hidden = false;
}

async function triggerSync(mode) {
  if (state.syncBusy) return;
  state.syncBusy = true;
  if (els.btnSyncLocal) els.btnSyncLocal.disabled = true;
  if (els.btnSyncOnline) els.btnSyncOnline.disabled = true;

  showBanner(mode === "online" ? t("syncingOnline") : t("syncingLocal"), "info");
  try {
    const res = await fetchJson("/api/enciclopedia/sincronizar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode }),
    });
    if (res?.status) {
      state.status = res.status;
    } else {
      await loadStatus();
    }
    state.hoverCache.clear();
    renderStatusUI();
    renderKindFilters();
    refreshActiveRoute();

    const total = formatNumber(state.status?.totalItems ?? res?.status?.totalItems ?? 0);
    showBanner(
      mode === "online" ? t("syncOnlineDone", { count: total }) : t("syncLocalDone", { count: total }),
      "success"
    );
  } catch (err) {
    showBanner(t("syncFailed", { mode, reason: err?.message || "offline" }), "error");
  } finally {
    state.syncBusy = false;
    if (els.btnSyncLocal) els.btnSyncLocal.disabled = false;
    if (els.btnSyncOnline) els.btnSyncOnline.disabled = false;
  }
}

function bindEvents() {
  document.addEventListener(
    "error",
    (event) => {
      const target = event.target;
      if (!(target instanceof HTMLImageElement) || !target.dataset.fallbackGlyph) return;
      target.hidden = true;
      const glyph = target.nextElementSibling;
      if (glyph instanceof HTMLElement) glyph.hidden = false;
    },
    true
  );

  els.themeToggle?.addEventListener("click", () => {
    applyTheme(state.theme === "dark" ? "light" : "dark");
    persistConfig();
  });

  els.uiLangSelect?.addEventListener("change", (event) => {
    state.uiLang = event.target.value === "en" ? "en" : "pt-BR";
    applyUiTranslations();
    refreshActiveRoute();
    persistConfig();
  });

  els.itemLangSelect?.addEventListener("change", (event) => {
    state.itemLang = event.target.value === "en" ? "en" : "pt-BR";
    state.hoverCache.clear();
    state.page = 1;
    refreshActiveRoute();
    persistConfig();
  });

  els.globalSearch?.addEventListener("input", () => {
    state.query = els.globalSearch.value;
    if (els.searchClear) els.searchClear.hidden = !state.query;
    state.page = 1;

    clearTimeout(state.searchTimer);
    state.searchTimer = setTimeout(() => {
      if (parseRoute().view === "item") {
        window.location.hash = "#/";
      } else {
        loadCatalogItems();
      }
    }, 180);
  });

  els.searchClear?.addEventListener("click", () => {
    state.query = "";
    els.globalSearch.value = "";
    els.searchClear.hidden = true;
    state.page = 1;
    els.globalSearch.focus();
    if (parseRoute().view === "catalog") {
      loadCatalogItems();
    }
  });

  document.addEventListener("keydown", (event) => {
    const target = event.target;
    const isTyping = target instanceof HTMLElement && (
      target.tagName === "INPUT" ||
      target.tagName === "TEXTAREA" ||
      target.tagName === "SELECT" ||
      target.isContentEditable
    );

    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      els.globalSearch?.focus();
      els.globalSearch?.select();
      return;
    }

    if (event.key === "/" && !isTyping && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      els.globalSearch?.focus();
      els.globalSearch?.select();
      return;
    }

    if (event.key === "Escape") {
      hideHoverCard();
    }
  });

  els.kindFilters?.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-kind]");
    if (!btn) return;
    state.kind = btn.dataset.kind || "";
    state.page = 1;
    renderKindFilters();
    loadCatalogItems();
  });

  document.querySelector(".view-switch")?.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-view-mode]");
    if (!btn) return;
    state.viewMode = btn.dataset.viewMode === "list" ? "list" : "grid";
    for (const b of document.querySelectorAll(".view-btn")) {
      const active = b.dataset.viewMode === state.viewMode;
      b.classList.toggle("is-active", active);
      b.setAttribute("aria-pressed", String(active));
    }
    if (els.catalogGrid) {
      els.catalogGrid.dataset.layout = state.viewMode;
    }
    writeLocalPrefs();
  });

  els.pagination?.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-page]");
    if (!btn || btn.disabled) return;
    const nextPage = Number(btn.dataset.page);
    if (!Number.isFinite(nextPage) || nextPage < 1) return;
    state.page = nextPage;
    loadCatalogItems();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  document.addEventListener("click", (event) => {
    const syncBtn = event.target.closest("[data-sync-mode], [data-footer-sync], [data-detail-sync]");
    if (syncBtn) {
      const mode = syncBtn.dataset.syncMode || syncBtn.dataset.footerSync || syncBtn.dataset.detailSync;
      if (mode === "local" || mode === "online") triggerSync(mode);
      return;
    }
    if (event.target.closest("#btn-close-banner")) {
      els.syncBanner.hidden = true;
      return;
    }
    if (event.target.closest("#btn-clear-filters")) {
      state.kind = "";
      state.query = "";
      state.page = 1;
      if (els.globalSearch) els.globalSearch.value = "";
      if (els.searchClear) els.searchClear.hidden = true;
      renderKindFilters();
      loadCatalogItems();
      return;
    }
    if (event.target.closest("#btn-retry-catalog")) {
      loadCatalogItems();
      return;
    }
    if (event.target.closest("#btn-retry-detail")) {
      refreshActiveRoute();
      return;
    }
    if (event.target.closest("#btn-back-catalog")) {
      window.location.hash = "#/";
      return;
    }
    const crumbKind = event.target.closest("[data-crumb-kind]");
    if (crumbKind) {
      event.preventDefault();
      state.kind = crumbKind.dataset.crumbKind || "";
      state.page = 1;
      renderKindFilters();
      window.location.hash = "#/";
    }
  });

  els.itemView?.addEventListener("input", (event) => {
    if (event.target?.id === "mod-rank-slider") {
      updateModRankInteractive(event.target.value);
    }
  });

  document.addEventListener("pointerover", (event) => {
    if (event.pointerType === "touch") return;
    if (els.hoverCard?.contains(event.target)) return;
    const anchor = event.target.closest("[data-canonical-id]");
    if (anchor) {
      scheduleHoverCard(anchor);
    }
  });

  document.addEventListener("pointerout", (event) => {
    if (event.pointerType === "touch") return;
    const anchor = event.target.closest("[data-canonical-id]");
    if (!anchor) return;
    const related = event.relatedTarget;
    if (related instanceof Node && anchor.contains(related)) return;
    if (state.activeHoverAnchor === anchor) {
      hideHoverCard();
    }
  });

  document.addEventListener("focusin", (event) => {
    const anchor = event.target.closest("[data-canonical-id]");
    if (anchor) {
      scheduleHoverCard(anchor);
    }
  });

  document.addEventListener("focusout", (event) => {
    const anchor = event.target.closest("[data-canonical-id]");
    if (anchor && state.activeHoverAnchor === anchor) {
      hideHoverCard();
    }
  });

  window.addEventListener("scroll", hideHoverCard, { passive: true });
  window.addEventListener("resize", () => {
    if (!els.hoverCard?.hidden && state.activeHoverAnchor) {
      positionHoverCard(state.activeHoverAnchor);
    }
  });
  window.addEventListener("hashchange", refreshActiveRoute);
}

async function boot() {
  cacheElements();
  const saved = readLocalPrefs();
  if (saved.theme === "light" || saved.theme === "dark") state.theme = saved.theme;
  if (saved.uiLang === "en" || saved.uiLang === "pt-BR") state.uiLang = saved.uiLang;
  if (saved.itemLang === "en" || saved.itemLang === "pt-BR") state.itemLang = saved.itemLang;
  if (saved.viewMode === "list" || saved.viewMode === "grid") state.viewMode = saved.viewMode;

  for (const b of document.querySelectorAll(".view-btn")) {
    const active = b.dataset.viewMode === state.viewMode;
    b.classList.toggle("is-active", active);
    b.setAttribute("aria-pressed", String(active));
  }

  applyUiTranslations();
  bindEvents();

  await Promise.all([loadStatus(), loadConfigFromServer()]);
  refreshActiveRoute();
}

boot();
