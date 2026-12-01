import {
  EXPORT_VERSION,
  MAX_QTY,
  REFINEMENT_KEYS,
  REFINEMENT_LABELS,
  createEmptyInventory,
  exportInventoryPayload,
  getItemProgress,
  getPartQuantity,
  getRelicStock,
  hasRecipe,
  loadOrMigrateInventory,
  requiredPartQuantity,
  saveInventory,
  setItemCompleted,
  setPartQuantity,
  setRelicRefinementQuantity,
  summarizeInventory,
  validateImportJson,
} from "./inventario.js";
import { connectInventory } from "./inventario-servidor.js";
import {
  analyzeEraFarming,
  analyzeRelicFarming,
  renderStarChartMarkup,
} from "./mapa-estelar.js";

const views = {
  warframes: { title: "Warframes Prime", eyebrow: "Catálogo Prime", names: ["Warframe Prime", "Warframes Prime"], type: "warframe",
    description: "Escolha um Prime para comparar as relíquias de cada peça.", search: "Buscar Warframe Prime…" },
  armas: { title: "Armas Prime", eyebrow: "Catálogo Prime", names: ["arma", "armas"], type: "arma",
    description: "Encontre armas por categoria, peça e forma de obtenção.", search: "Buscar arma ou peça…" },
  companheiros: { title: "Companheiros", eyebrow: "Catálogo Prime", names: ["item", "itens"], type: "companheiro",
    description: "Veja como obter cada companheiro ou acessório do catálogo.", search: "Buscar companheiro ou peça…" },
  reliquias: { title: "Relíquias Void", eyebrow: "Catálogo Prime", names: ["relíquia", "relíquias"],
    description: "Compare a disponibilidade, as recompensas e os locais de farm.", search: "Buscar relíquia, peça ou missão…" },
  mapa: { title: "Mapa Estelar", eyebrow: "Sistema de Origem", names: ["local", "locais"], kind: "starchart",
    description: "Explore onde farmar cada relíquia ou era no Sistema de Origem, com destaque para as rotas mais rápidas da comunidade.",
    search: "Buscar relíquia no mapa (ex.: Meso K9, Lith A13, Neo V9)…" },
  colecao: { title: "Minha coleção", eyebrow: "Meu inventário", names: ["item", "itens"], kind: "collection",
    description: "Registre as quantidades de cada peça, acompanhe o progresso da receita e marque itens concluídos.",
    search: "Buscar Warframe, arma, companheiro ou peça…" },
  "minhas-reliquias": { title: "Minhas relíquias", eyebrow: "Meu inventário", names: ["relíquia", "relíquias"], kind: "relic-stock",
    description: "Busque pelo código e registre suas cópias por refinamento, incluindo relíquias fora da rotação.",
    search: "Buscar relíquia pelo código (ex.: Lith M1, Axi V9)…" },
};

const artFolder = { warframe: "warframes", arma: "armas", companheiro: "companheiros" };
const categoryOrder = ["Primárias", "Secundárias", "Corpo a corpo", "Archguns", "Archmelee",
  "Robóticas", "Exaltadas e de habilidade", "Sentinelas", "Feras", "Vinculados ao Warframe", "Acessório para Kubrow"];
const typeLabels = { warframe: "Warframe Prime", arma: "Arma", companheiro: "Companheiro" };
const refinements = ["Intacta", "Excepcional", "Impecável", "Radiante"];
const eraOrder = ["Lith", "Meso", "Neo", "Axi", "Vanguard", "Requiem"];
const pageSize = 16;
const collator = new Intl.Collator("pt-BR", { sensitivity: "base", numeric: true });
const shortDate = new Intl.DateTimeFormat("pt-BR", {
  day: "numeric", month: "short", year: "numeric", timeZone: "America/Sao_Paulo",
});
const clockDate = new Intl.DateTimeFormat("pt-BR", {
  day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
  timeZone: "America/Sao_Paulo",
});
const percentFormat = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 });
const byId = (id) => document.getElementById(id);
const grid = byId("catalog-grid");
const dialog = byId("details");
const details = byId("detail-body");
const escapeMap = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

const state = {
  data: null, items: new Map(), relics: new Map(), parts: new Map(), partOwners: new Map(), byPart: new Map(),
  inventory: createEmptyInventory(), inventoryServer: null, inventoryLoaded: false,
  pendingImport: null, importError: null, importRawText: "",
  mapRelicId: null, mapPlanetId: null, mapFilter: "Meso",
  view: "warframes", filter: "all", availability: "all",
  query: "", sort: "active", limit: pageSize, stack: [], returnFocus: null,
};

function catalogIndex() {
  return { items: state.items, parts: state.parts, relics: state.relics };
}

function h(value = "") {
  return String(value ?? "").replace(/[&<>"']/g, (character) => escapeMap[character]);
}

function plain(value) {
  return String(value ?? "").normalize("NFD").replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("pt-BR").trim();
}

function percent(value) {
  return Number.isFinite(value) ? percentFormat.format(value) + "%" : "—";
}

function date(value, format = shortDate) {
  if (!value) return "—";
  const valueWithTime = /^\d{4}-\d{2}-\d{2}$/.test(value) ? value + "T12:00:00Z" : value;
  const parsed = new Date(valueWithTime);
  return Number.isNaN(parsed.getTime()) ? "—" : format.format(parsed);
}

function expires(value) {
  return Date.parse(value) > Date.now();
}

function officialLink(value) {
  if (!value) return "";
  const url = new URL(value, window.location.href);
  if (url.protocol !== "https:" || !/(^|\.)warframe\.com$/.test(url.hostname)) return "";
  return h(url.href);
}

function image(entity, kind, eager = false) {
  if (!entity?.imagem) return '<span class="art-placeholder" aria-hidden="true">◇</span>';
  const local = kind === "reliquias" ? plain(entity.era) : entity.id;
  return `<img src="/art/${kind}/${h(local)}.webp" data-fallback="${officialLink(entity.imagem)}"
    alt="" loading="${eager ? "eager" : "lazy"}" decoding="async">`;
}

function partIconFile(part, item) {
  const name = plain(part?.nome);
  if (name.includes("diagrama")) return "diagrama.webp";
  if (name.includes("neuropt")) return "neuropticos.webp";
  if (name.includes("chassi")) return "chassi.webp";
  if (name.includes("sistema")) return "sistemas.webp";
  if (item?.tipo === "arma") return "peca-arma.webp";
  return "diagrama.webp";
}

function partIcon(part, item) {
  return `<img class="part-art-icon" src="/art/icones/${partIconFile(part, item)}" alt="" decoding="async">`;
}

document.addEventListener("error", (event) => {
  if (!(event.target instanceof HTMLImageElement)) return;
  const fallback = event.target.dataset.fallback;
  if (fallback) {
    delete event.target.dataset.fallback;
    event.target.src = fallback;
  } else {
    event.target.hidden = true;
  }
}, true);

function isCurrent(source) {
  if (source.tipo === "missao") return true;
  if (source.tipo === "contrato") return !source.rotacao || expires(source.ate);
  return (source.tipo === "varzia" || source.tipo === "baro") && expires(source.ate);
}

function sourceTypes(relic) {
  return new Set(relic.fontes.filter(isCurrent).map((source) => source.tipo));
}

function isLocalFarm(source) {
  return source.tipo === "missao" || source.tipo === "contrato";
}

function rankFarm(first, second) {
  return second.chance - first.chance || Number(Boolean(second.captura)) - Number(Boolean(first.captura))
    || collator.compare(first.nome, second.nome);
}

function topFarm(relic) {
  return relic.fontes.filter((source) => isCurrent(source) && isLocalFarm(source)).sort(rankFarm)[0];
}

function relicStatus(relic) {
  const types = sourceTypes(relic);
  if (types.has("missao") || types.has("contrato")) return { label: "Em farm", style: "active", types };
  if (types.has("varzia")) return { label: "Na Varzia", style: "varzia", types };
  if (types.has("baro")) return { label: "No Baro", style: "varzia", types };
  return { label: "Sem fonte ativa", style: "inactive", types };
}

function itemStatus(item) {
  const types = new Set();
  const status = (label, style, current = 0, complete = false) => ({ label, style, types, current, complete });
  if (item.exclusividade) return status(item.exclusividade, "gold");
  const linked = state.items.get(item.vinculadoA);
  if (linked) {
    const parent = itemStatus(linked);
    for (const kind of parent.types) types.add(kind);
    if (parent.complete) return status("Disponível com o item associado", parent.style, 0, true);
    if (parent.types.size) return status("Farm parcial do item associado", "partial");
    return status("Vinculado a " + (linked.tipo === "companheiro" ? "companheiro" : "Warframe"), "inactive");
  }
  if (item.obtencao?.tipo === "especial") return status("Aquisição especial", "gold");
  if (item.obtencao?.tipo === "baro") {
    if (!expires(item.obtencao.ate)) return status("Aguarda oferta do Baro", "inactive");
    types.add("baro");
    return status("No Baro", "varzia", 0, true);
  }
  if (item.obtencao?.tipo === "missao") {
    types.add("missao");
    return status("Em missões", "active", 0, true);
  }
  const parts = item.pecas || [];
  const current = parts.filter((part) => {
    const partTypes = new Set((state.byPart.get(part.id) || [])
      .flatMap(({ relic }) => [...sourceTypes(relic)]));
    for (const kind of partTypes) types.add(kind);
    return partTypes.size > 0;
  }).length;
  const requirements = (item.requisitos || []).map(({ id }) => state.items.get(id));
  const requirementsComplete = requirements.every((required) => required && itemStatus(required).complete);
  if (current === parts.length && current > 0 && requirementsComplete) {
    const onlyVarzia = types.size === 1 && types.has("varzia");
    return status(onlyVarzia ? "Na Varzia" : "Farmável", onlyVarzia ? "varzia" : "active", current, true);
  }
  if (current > 0) return status("Farm parcial", "partial", current);
  return status("Sem fonte ativa", "inactive");
}

function badge(status) {
  return `<span class="badge ${status.style}"><span class="status-dot" aria-hidden="true"></span>${h(status.label)}</span>`;
}

function collectionStateKey(progress) {
  if (progress.completed) return "completed";
  if (progress.recipeComplete) return "ready";
  if (progress.ownedTotalUnits > 0) return "in-progress";
  return "empty";
}

function collectionBadgeInfo(progress) {
  if (progress.completed) return { label: "Concluído", style: "active" };
  if (progress.recipeComplete) return { label: "Receita completa", style: "gold" };
  if (progress.ownedTotalUnits > 0) return { label: "Em andamento", style: "partial" };
  return { label: "Sem peças", style: "inactive" };
}

function progressSummaryText(progress) {
  const unitLabel = progress.hasMultiQty ? "unidades" : "peças";
  return `${progress.acquiredUnits}/${progress.requiredUnits} ${unitLabel} (${progress.percent}%)`;
}

function cardOwnershipText(progress) {
  if (progress.completed) return `Concluído · ${progress.acquiredUnits}/${progress.requiredUnits}`;
  if (progress.recipeComplete) return `Receita completa · ${progress.acquiredUnits}/${progress.requiredUnits}`;
  return `${progress.acquiredUnits}/${progress.requiredUnits} adquiridas`;
}

function ownershipSection(item) {
  const progress = getItemProgress(item, state.inventory);
  const unitLabel = progress.hasMultiQty ? "unidades" : "peças";
  return `<fieldset class="ownership" data-detail-ownership="${h(item.id)}">
    <legend>Peças que eu tenho <span id="owned-count" aria-live="polite">${progress.acquiredUnits}/${progress.requiredUnits} ${unitLabel}</span></legend>
    <div class="progress-track" aria-hidden="true">
      <div class="progress-fill" id="detail-progress-fill" style="width:${progress.percent}%"></div>
    </div>
    <label class="completed-toggle">
      <input type="checkbox" data-completed-item="${h(item.id)}" ${progress.completed ? "checked" : ""}>
      <span>Item concluído na minha coleção</span>
    </label>
    <div class="ownership-options">${item.pecas.map((part) => {
      const required = requiredPartQuantity(part);
      const qty = getPartQuantity(state.inventory, part.id);
      const checked = qty >= required;
      return `<div class="ownership-item ${checked ? "is-satisfied" : ""}" data-detail-part-row="${h(part.id)}">
        <label class="ownership-check">
          <input type="checkbox" data-owned-part="${h(part.id)}" ${checked ? "checked" : ""}>
          ${partIcon(part, item)}
          <span>${h(part.nome)}${required > 1 ? ` <small class="req-pill">×${required}</small>` : ""}</span>
        </label>
        <div class="qty-stepper qty-stepper-compact">
          <button type="button" data-part-step="-1" data-part-id="${h(part.id)}" aria-label="Diminuir ${h(part.nome)}">−</button>
          <input type="number" class="qty-input" min="0" max="${MAX_QTY}" step="1" inputmode="numeric"
            data-part-qty="${h(part.id)}" value="${qty}" aria-label="Quantidade de ${h(part.nome)}">
          <button type="button" data-part-step="1" data-part-id="${h(part.id)}" aria-label="Aumentar ${h(part.nome)}">+</button>
        </div>
      </div>`;
    }).join("")}</div>
  </fieldset>`;
}

function relicStockControls(relic) {
  const stock = getRelicStock(state.inventory, relic.id);
  return `<section class="detail-block relic-detail-stock" aria-label="Meu estoque desta relíquia">
    <div class="relic-stock-head">
      <h3>Meu estoque desta relíquia</h3>
      <span class="stock-total" data-relic-total="${h(relic.id)}">${stock.total} ${stock.total === 1 ? "cópia" : "cópias"}</span>
    </div>
    <div class="refinement-grid">${REFINEMENT_KEYS.map((key) => {
      const label = REFINEMENT_LABELS[key];
      const qty = stock[key];
      return `<div class="refinement-box ${qty > 0 ? "has-qty" : ""}" data-ref="${key}" data-ref-box="${h(relic.id)}:${key}">
        <div class="refinement-top">
          <span class="ref-name">${h(label)}</span>
          <button type="button" class="plain-link clear-refinement" data-relic-clear="${key}"
            data-relic-id="${h(relic.id)}" ${qty === 0 ? "disabled" : ""}
            aria-label="Zerar ${h(label)} de ${h(relic.nome)}">Zerar</button>
        </div>
        <div class="qty-stepper">
          <button type="button" data-relic-step="-1" data-relic-id="${h(relic.id)}" data-refinement="${key}"
            aria-label="Diminuir ${h(label)} de ${h(relic.nome)}">−</button>
          <input type="number" class="qty-input" min="0" max="${MAX_QTY}" step="1" inputmode="numeric"
            data-relic-qty="${h(relic.id)}" data-refinement="${key}" value="${qty}"
            aria-label="${h(label)} de ${h(relic.nome)}">
          <button type="button" data-relic-step="1" data-relic-id="${h(relic.id)}" data-refinement="${key}"
            aria-label="Aumentar ${h(label)} de ${h(relic.nome)}">+</button>
        </div>
      </div>`;
    }).join("")}</div>
  </section>`;
}

function buildIndex(data) {
  state.data = data;
  state.items = new Map(data.itens.map((item) => [item.id, item]));
  state.relics = new Map(data.reliquias.map((relic) => [relic.id, relic]));
  state.parts = new Map();
  state.partOwners = new Map();
  state.byPart = new Map();
  for (const item of data.itens) {
    for (const part of item.pecas || []) {
      state.parts.set(part.id, part);
      state.partOwners.set(part.id, item);
      state.byPart.set(part.id, []);
    }
  }
  for (const relic of data.reliquias) {
    for (const drop of relic.recompensas) {
      state.byPart.get(drop.pecaId)?.push({ relic, drop });
    }
  }
}

function renderSidebarBadges() {
  if (!state.data) return;
  const { itens, reliquias } = state.data;
  const summary = summarizeInventory(state.inventory, catalogIndex());
  const counts = {
    warframes: itens.filter((item) => item.tipo === "warframe" && item.variante === "prime").length,
    armas: itens.filter((item) => item.tipo === "arma").length,
    companheiros: itens.filter((item) => item.tipo === "companheiro").length,
    reliquias: reliquias.length,
    colecao: summary.itemsInProgress + summary.itemsRecipeComplete + summary.itemsCompleted,
    "minhas-reliquias": summary.relicTotalCopies,
  };
  for (const [key, value] of Object.entries(counts)) {
    const el = document.querySelector(`[data-nav-count="${key}"]`);
    if (el) el.textContent = String(value);
  }
}

function renderSummary() {
  const { itens, reliquias, rotacao, fontes } = state.data;
  const active = reliquias.filter((relic) => sourceTypes(relic).size);
  const metrics = [
    [itens.filter((item) => item.tipo === "warframe" && item.variante === "prime").length, "Warframes Prime", "warframes", "all"],
    [itens.filter((item) => item.tipo === "arma").length, "Armas Prime", "armas", "all"],
    [itens.filter((item) => item.tipo === "companheiro").length, "Companheiros", "companheiros", "all"],
    [active.length, "Relíquias em rotação", "reliquias", "current"],
  ];
  const statistics = byId("statistics");
  statistics.innerHTML = metrics.map(([number, label, view, availability]) =>
    `<button type="button" class="stat-card" data-view="${view}" data-availability="${availability}">
      <strong>${number}</strong><span>${h(label)}</span></button>`
  ).join("");
  statistics.hidden = Boolean(views[state.view]?.kind);

  const rotationCard = byId("rotation-card");
  rotationCard.hidden = !rotacao;
  if (rotacao) {
    const activeRotation = expires(rotacao.fim);
    rotationCard.innerHTML = `<span class="rotation-top"><span class="status-dot" aria-hidden="true"></span>${activeRotation ? "Rotação da Varzia" : "Última rotação consultada"}</span>
      <strong>${h(rotacao.nome.replace(" & ", " e "))}</strong>
      <span class="rotation-date">${activeRotation ? `${rotacao.reliquias.length} relíquias · Até ${h(date(rotacao.fim))}` : "Aguardando atualização"}</span>`;
  }
  byId("updated").textContent = "Catálogo: " + date(fontes.atualizadoEm);
  renderSidebarBadges();
}

function renderInventoryBar() {
  const bar = byId("inventory-bar");
  if (!bar) return;
  const kind = views[state.view]?.kind;
  const showBar = kind === "collection" || kind === "relic-stock";
  bar.hidden = !showBar;
  const statistics = byId("statistics");
  if (statistics && state.data) statistics.hidden = Boolean(kind);

  if (!showBar || !state.data) {
    bar.innerHTML = "";
    return;
  }
  const summary = summarizeInventory(state.inventory, catalogIndex());
  bar.innerHTML = `<div class="inventory-summary">
      <div class="inventory-metric"><strong>${summary.partsTotalUnits}</strong><span>peças (${summary.partsDistinct} tipos)</span></div>
      <div class="inventory-metric"><strong>${summary.itemsInProgress + summary.itemsRecipeComplete}</strong><span>em andamento</span></div>
      <div class="inventory-metric is-done"><strong>${summary.itemsCompleted}</strong><span>concluídos</span></div>
      <div class="inventory-metric is-relics"><strong>${summary.relicTotalCopies}</strong><span>relíquias (${summary.relicCodes} códigos)</span></div>
    </div>
    <div class="inventory-actions">
      <span class="ref-mini-chip" data-ref="intacta">Intacta: <b>${summary.byRefinement.intacta}</b></span>
      <span class="ref-mini-chip" data-ref="excepcional">Excep.: <b>${summary.byRefinement.excepcional}</b></span>
      <span class="ref-mini-chip" data-ref="impecavel">Impec.: <b>${summary.byRefinement.impecavel}</b></span>
      <span class="ref-mini-chip" data-ref="radiante">Rad.: <b>${summary.byRefinement.radiante}</b></span>
    </div>`;
}

function renderCustomSelect(containerId, triggerId, ariaLabel, options, selectedValue, kind) {
  const host = byId(containerId);
  if (!host) return;
  const selected = options.find(([value]) => value === selectedValue) || options[0];
  host.innerHTML = `<div class="af-select" data-select-wrap="${h(kind)}">
    <button type="button" id="${h(triggerId)}" class="af-select-trigger"
      aria-label="${h(ariaLabel)}" aria-haspopup="listbox" aria-expanded="false"
      data-af-trigger="${h(kind)}">
      <span class="af-select-value">${h(selected ? selected[1] : "")}</span>
      <svg class="af-select-chevron" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M4 6l4 4 4-4"/>
      </svg>
    </button>
    <ul class="af-select-menu" role="listbox" aria-label="${h(ariaLabel)}" hidden>
      ${options.map(([value, label]) => `<li>
        <button type="button" class="af-select-option" role="option"
          data-select-kind="${h(kind)}" data-select-value="${h(value)}"
          aria-selected="${String(value === selectedValue)}">${h(label)}</button>
      </li>`).join("")}
    </ul>
  </div>`;
}

function closeAllDropdowns() {
  for (const wrap of document.querySelectorAll(".af-select.is-open")) {
    wrap.classList.remove("is-open");
    const trigger = wrap.querySelector("[data-af-trigger]");
    const menu = wrap.querySelector(".af-select-menu");
    if (trigger) trigger.setAttribute("aria-expanded", "false");
    if (menu) menu.hidden = true;
  }
}

function setSidebarOpen(open) {
  const sidebar = byId("app-sidebar");
  const backdrop = byId("sidebar-backdrop");
  const toggleBtn = document.querySelector('[data-action="toggle-sidebar"]');
  if (sidebar) sidebar.classList.toggle("is-open", open);
  if (backdrop) backdrop.hidden = !open;
  if (toggleBtn) toggleBtn.setAttribute("aria-expanded", String(open));
}

function updateSearchClearButton() {
  const clearBtn = byId("search-clear");
  if (clearBtn) clearBtn.hidden = !state.query;
}

function renderControls() {
  const view = views[state.view];
  const toolbar = byId("toolbar");
  byId("catalog-title").textContent = view.title;
  byId("catalog-description").textContent = view.description;
  const eyebrow = byId("workspace-eyebrow");
  if (eyebrow) eyebrow.textContent = view.eyebrow || "Catálogo Prime";

  toolbar.hidden = false;
  toolbar.classList.toggle("relic-toolbar", !view.type && !view.kind);
  toolbar.classList.toggle("inventory-toolbar", Boolean(view.kind));
  byId("catalog-search").placeholder = view.search;
  byId("catalog-search").value = state.query;
  updateSearchClearButton();

  const filterGroup = byId("variant-filters");
  const selectsWrap = byId("sort-dropdown")?.parentElement;
  if (selectsWrap) selectsWrap.hidden = view.kind === "starchart";

  if (view.kind === "starchart") {
    filterGroup.classList.remove("category-filter");
    const eras = [
      ["Lith", "Lith"],
      ["Meso", "Meso"],
      ["Neo", "Neo"],
      ["Axi", "Axi"],
      ["Aya", "Aya (Varzia)"],
      ["Railjack", "Exceções Railjack"],
    ];
    filterGroup.innerHTML = eras.map(([value, label]) =>
      `<button type="button" data-map-era="${h(value)}" aria-pressed="${!state.mapRelicId && state.mapFilter === value}">${h(label)}</button>`
    ).join("");
    filterGroup.setAttribute("aria-label", "Filtrar mapa por era ou tipo de farm");
  } else if (view.kind === "collection") {
    renderCustomSelect("sort-dropdown", "catalog-sort", "Ordenação da coleção", [
      ["progress", "Com progresso primeiro"],
      ["name", "Nome A–Z"],
    ], state.sort, "sort");
    renderCustomSelect("availability-dropdown", "catalog-availability", "Estado na coleção", [
      ["all", "Todos os itens"],
      ["in-progress", "Em andamento"],
      ["ready", "Receita completa"],
      ["completed", "Concluídos"],
      ["missing", "Sem peças"],
    ], state.availability, "availability");
    filterGroup.classList.remove("category-filter");
    const filters = [
      ["all", "Todos"],
      ["warframe", "Warframes"],
      ["arma", "Armas"],
      ["companheiro", "Companheiros"],
    ];
    filterGroup.innerHTML = filters.map(([value, label]) =>
      `<button type="button" data-filter="${h(value)}" aria-pressed="${value === state.filter}">${h(label)}</button>`
    ).join("");
    filterGroup.setAttribute("aria-label", "Categorias da coleção");
  } else if (view.kind === "relic-stock") {
    renderCustomSelect("sort-dropdown", "catalog-sort", "Ordenação do estoque", [
      ["stock", "No estoque primeiro"],
      ["name", "Código A–Z"],
    ], state.sort, "sort");
    renderCustomSelect("availability-dropdown", "catalog-availability", "Filtrar por era", [
      ["all", "Todas as eras"],
      ...eraOrder.map((era) => [era, era]),
    ], state.availability, "availability");
    filterGroup.classList.remove("category-filter");
    const filters = [
      ["all", "Todas"],
      ["owned", "No estoque"],
      ["active", "Em farm"],
      ["outside", "Fora da rotação"],
    ];
    filterGroup.innerHTML = filters.map(([value, label]) =>
      `<button type="button" data-filter="${h(value)}" aria-pressed="${value === state.filter}">${h(label)}</button>`
    ).join("");
    filterGroup.setAttribute("aria-label", "Filtros do estoque de relíquias");
  } else {
    renderCustomSelect("sort-dropdown", "catalog-sort", "Ordenação do catálogo", [
      ["active", "Disponíveis primeiro"],
      ["name", "Nome A–Z"],
    ], state.sort, "sort");
    renderCustomSelect("availability-dropdown", "catalog-availability", "Disponibilidade", [
      ["all", "Todas as fontes"],
      ["current", "Com fonte ativa"],
      ["missions", "Missões e contratos"],
      ["varzia", "Oferta da Varzia"],
      ["outside", "Sem fonte ativa"],
    ], state.availability, "availability");

    const useCategories = view.type === "arma" || view.type === "companheiro";
    filterGroup.classList.toggle("category-filter", useCategories);
    if (useCategories) {
      const categories = new Set(state.data.itens.filter((item) => item.tipo === view.type).map((item) => item.categoria));
      const options = [
        ["all", "Todas as categorias"],
        ...categoryOrder.filter((category) => categories.has(category)).map((category) => [category, category]),
      ];
      renderCustomSelect("variant-filters", "catalog-category", "Categoria", options, state.filter, "category");
    } else {
      const filters = view.type ? [["all", "Todos os Primes"], ["active", "Primes ativos"]]
        : [["all", "Todas"], ...eraOrder.map((era) => [era, era])];
      filterGroup.innerHTML = filters.map(([value, label]) =>
        `<button type="button" data-filter="${h(value)}" aria-pressed="${value === state.filter}">${h(label)}</button>`
      ).join("");
    }
    filterGroup.setAttribute("aria-label", view.type ? "Filtro do catálogo" : "Eras das relíquias");
  }

  document.querySelectorAll(".primary-nav [data-view]").forEach((button) => {
    if (button.dataset.view === state.view) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  renderInventoryBar();
}

function matchesAvailability(kind, availableTypes) {
  if (kind === "all") return true;
  if (kind === "current") return availableTypes.size > 0;
  if (kind === "missions") return availableTypes.has("missao") || availableTypes.has("contrato");
  if (kind === "varzia") return availableTypes.has("varzia");
  return availableTypes.size === 0;
}

function matchesCollectionState(filterValue, progress) {
  if (filterValue === "all") return true;
  if (filterValue === "completed") return progress.completed;
  if (filterValue === "ready") return progress.recipeComplete && !progress.completed;
  if (filterValue === "in-progress") return progress.ownedTotalUnits > 0 && !progress.recipeComplete && !progress.completed;
  if (filterValue === "missing") return progress.ownedTotalUnits === 0 && !progress.completed;
  return true;
}

function collectionEntries() {
  const query = plain(state.query).split(/\s+/).filter(Boolean);
  const items = state.data.itens.filter((item) => hasRecipe(item));
  return items.flatMap((entity) => {
    if (state.filter !== "all" && entity.tipo !== state.filter) return [];
    const progress = getItemProgress(entity, state.inventory);
    if (!matchesCollectionState(state.availability, progress)) return [];
    const haystack = plain([entity.nome, typeLabels[entity.tipo], entity.categoria,
      ...entity.pecas.map((part) => part.nome)].join(" "));
    if (!query.every((token) => haystack.includes(token))) return [];
    const status = itemStatus(entity);
    return [{ entity, status, progress }];
  }).sort((first, second) => {
    if (state.sort === "progress") {
      const activeFirst = Number(first.progress.hasAnyProgress) - Number(second.progress.hasAnyProgress);
      if (activeFirst !== 0) return -activeFirst;
      const pct = second.progress.percent - first.progress.percent;
      if (pct !== 0) return pct;
      const comp = Number(second.progress.completed) - Number(first.progress.completed);
      if (comp !== 0) return comp;
    }
    return collator.compare(first.entity.nome, second.entity.nome);
  });
}

function relicStockEntries() {
  const rawQuery = plain(state.query);
  const query = rawQuery.split(/\s+/).filter(Boolean);
  return state.data.reliquias.flatMap((entity) => {
    const status = relicStatus(entity);
    const stock = getRelicStock(state.inventory, entity.id);
    if (state.filter === "owned" && stock.total === 0) return [];
    if (state.filter === "active" && status.types.size === 0) return [];
    if (state.filter === "outside" && status.types.size > 0) return [];
    if (state.availability !== "all" && entity.era !== state.availability) return [];

    const codePlain = plain(entity.nome);
    const idPlain = plain(entity.id);
    const haystack = plain([
      entity.nome, entity.id, entity.era,
      ...entity.recompensas.flatMap((drop) => [
        drop.nome, state.parts.get(drop.pecaId)?.nome, state.items.get(drop.itemId)?.nome,
      ]),
    ].join(" "));
    if (!query.every((token) => haystack.includes(token))) return [];

    const exactCode = rawQuery ? (codePlain === rawQuery || idPlain === rawQuery ? 2
      : (codePlain.startsWith(rawQuery) || codePlain.includes(rawQuery) ? 1 : 0)) : 0;
    return [{ entity, status, stock, exactCode }];
  }).sort((first, second) => {
    if (rawQuery) {
      const codeMatch = second.exactCode - first.exactCode;
      if (codeMatch !== 0) return codeMatch;
    }
    if (state.sort === "stock") {
      const hasStock = Number(second.stock.total > 0) - Number(first.stock.total > 0);
      if (hasStock !== 0) return hasStock;
      const totalDiff = second.stock.total - first.stock.total;
      if (totalDiff !== 0) return totalDiff;
    }
    return collator.compare(first.entity.nome, second.entity.nome);
  });
}

function entries() {
  const view = views[state.view];
  if (view.kind === "collection") return collectionEntries();
  if (view.kind === "relic-stock") return relicStockEntries();

  const { type } = view;
  const query = plain(state.query).split(/\s+/).filter(Boolean);
  const values = type ? state.data.itens.filter((item) => item.tipo === type &&
    (type !== "warframe" || item.variante === "prime")) : state.data.reliquias;
  return values.flatMap((entity) => {
    const status = type ? itemStatus(entity) : relicStatus(entity);
    if (state.filter !== "all") {
      const matches = type === "warframe" ? status.complete : (entity.categoria || entity.era) === state.filter;
      if (!matches) return [];
    }
    if (!matchesAvailability(state.availability, status.types)) return [];
    const haystack = type ? plain([entity.nome, entity.categoria,
      ...(entity.pecas || []).map((part) => part.nome)].join(" ")) : plain([
      entity.nome, ...entity.recompensas.flatMap((drop) => [
        drop.nome, state.parts.get(drop.pecaId)?.nome, state.items.get(drop.itemId)?.nome,
      ]), ...entity.fontes.flatMap((source) => [source.nome, source.regiao, source.modo]),
    ].join(" "));
    if (!query.every((token) => haystack.includes(token))) return [];
    return [{ entity, status }];
  }).sort((first, second) => {
    const activity = Number(second.status.types.size > 0) - Number(first.status.types.size > 0);
    const complete = Number(Boolean(second.status.complete)) - Number(Boolean(first.status.complete));
    const completion = (second.status.current ?? 0) - (first.status.current ?? 0);
    const byName = collator.compare(first.entity.nome, second.entity.nome);
    return state.sort === "active" ? activity || complete || completion || byName : byName;
  });
}

function card({ entity, status }, index) {
  const { type } = views[state.view];
  const farm = type ? null : topFarm(entity);
  const officialParts = entity.recompensas?.filter((drop) => drop.itemId).length ?? 0;
  let subtitle = "";
  if (type) {
    subtitle = entity.pecas?.length ? `${status.current}/${entity.pecas.length} peças com fonte ativa` : "";
    if (entity.categoria) subtitle = [entity.categoria, subtitle].filter(Boolean).join(" · ");
    else subtitle ||= entity.funcoes?.join(" · ") || "Aquisição histórica";
  } else {
    const bits = [];
    if (officialParts) bits.push(`${officialParts} ${officialParts === 1 ? "peça Prime" : "peças Prime"}`);
    if (farm) bits.push(farm.nome + " " + percent(farm.chance));
    else if (status.types.has("varzia")) bits.push("Oferta por Aya");
    subtitle = bits.join(" · ") || entity.era;
  }
  const cardClass = !type ? " relic-card" : type !== "warframe" ? " gear-card" : "";
  const eraAttr = !type ? ` data-era="${h(plain(entity.era))}"` : "";
  let ownership = "";
  let progressBar = "";
  if (type && hasRecipe(entity)) {
    const progress = getItemProgress(entity, state.inventory);
    ownership = `<span class="card-ownership" data-ownership-for="${h(entity.id)}">${h(cardOwnershipText(progress))}</span>`;
    if (progress.hasAnyProgress) {
      progressBar = `<span class="card-progress-bar" aria-hidden="true"><span style="width:${progress.completed ? 100 : progress.percent}%"></span></span>`;
    }
  } else if (!type) {
    const stock = getRelicStock(state.inventory, entity.id);
    if (stock.total > 0) {
      ownership = `<span class="card-ownership" data-relic-ownership-for="${h(entity.id)}">${stock.total} ${stock.total === 1 ? "cópia" : "cópias"} no estoque</span>`;
    }
  }
  return `<button type="button" class="catalog-card${cardClass}"${eraAttr}
      data-open="${type ? "item" : "relic"}" data-id="${h(entity.id)}">
    <span class="card-art">${image(entity, artFolder[type] || "reliquias", index < 4)}
      <span class="card-status">${badge(status)}</span></span>
    <span class="card-copy"><span class="card-title">${h(entity.nome)}</span><span class="card-meta">${h(subtitle)}</span>${ownership}${progressBar}</span>
  </button>`;
}

function collectionCard({ entity: item, status, progress }, index) {
  const colBadge = collectionBadgeInfo(progress);
  const stateKey = collectionStateKey(progress);
  const subtitle = [typeLabels[item.tipo], item.categoria, status.label].filter(Boolean).join(" · ");
  return `<article class="collection-card" data-collection-card="${h(item.id)}" data-state="${stateKey}">
    <div class="collection-head">
      <div class="collection-thumb">${image(item, artFolder[item.tipo], index < 4)}</div>
      <div class="collection-title-group">
        <div class="collection-badges">${badge(colBadge)}</div>
        <h3>${h(item.nome)}</h3>
        <p>${h(subtitle)}</p>
      </div>
      <button type="button" class="button button-quiet card-detail-btn" data-open="item" data-id="${h(item.id)}">Detalhes</button>
    </div>
    <div class="collection-progress-row">
      <div class="collection-progress-copy">
        <span data-collection-progress-text="${h(item.id)}">${h(progressSummaryText(progress))}</span>
        <label class="completed-toggle">
          <input type="checkbox" data-completed-item="${h(item.id)}" ${progress.completed ? "checked" : ""}>
          <span>Concluído</span>
        </label>
      </div>
      <div class="progress-track" aria-hidden="true">
        <div class="progress-fill" data-collection-progress-fill="${h(item.id)}" style="width:${progress.percent}%"></div>
      </div>
    </div>
    <ul class="part-qty-list">${item.pecas.map((part) => {
      const required = requiredPartQuantity(part);
      const qty = getPartQuantity(state.inventory, part.id);
      const satisfied = qty >= required;
      return `<li class="part-qty-row ${satisfied ? "is-satisfied" : ""}" data-part-row="${h(part.id)}">
        <button type="button" class="part-quick-check ${satisfied ? "is-checked" : ""}" data-part-toggle="${h(part.id)}"
          aria-pressed="${satisfied}" aria-label="Alternar ${h(part.nome)} de ${h(item.nome)}">
          <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M3.5 8.5 6.5 11.5 12.5 5"/>
          </svg>
        </button>
        ${partIcon(part, item)}
        <span class="part-qty-label">
          <strong>${h(part.nome)}</strong>
          <small data-part-fraction="${h(part.id)}">${qty}/${required}</small>
        </span>
        <div class="qty-stepper">
          <button type="button" data-part-step="-1" data-part-id="${h(part.id)}" aria-label="Diminuir ${h(part.nome)} de ${h(item.nome)}">−</button>
          <input type="number" class="qty-input" min="0" max="${MAX_QTY}" step="1" inputmode="numeric"
            data-part-qty="${h(part.id)}" value="${qty}" aria-label="Quantidade de ${h(part.nome)} de ${h(item.nome)}">
          <button type="button" data-part-step="1" data-part-id="${h(part.id)}" aria-label="Aumentar ${h(part.nome)} de ${h(item.nome)}">+</button>
        </div>
      </li>`;
    }).join("")}</ul>
  </article>`;
}

function relicStockCard({ entity: relic, status, stock }, index) {
  const farm = topFarm(relic);
  const subtitle = farm ? `${farm.nome} · ${percent(farm.chance)}` : `Era ${relic.era}`;
  const dropsPreview = relic.recompensas
    .filter((drop) => drop.itemId)
    .slice(0, 3)
    .map((drop) => {
      const item = state.items.get(drop.itemId);
      const part = state.parts.get(drop.pecaId);
      const label = item && part ? `${item.nome} · ${part.nome}` : drop.nome;
      return `<span class="relic-drop-chip ${h(drop.raridade)}">${h(label)}</span>`;
    }).join("");

  return `<article class="relic-stock-card" data-relic-stock-card="${h(relic.id)}" data-era="${h(plain(relic.era))}">
    <div class="relic-stock-head">
      <div class="relic-thumb">${image(relic, "reliquias", index < 4)}</div>
      <div class="relic-title-group">
        <div class="collection-badges">
          <span class="era-pill" data-era="${h(plain(relic.era))}">${h(relic.era)}</span>
          ${badge(status)}
          <span class="stock-total" data-relic-total="${h(relic.id)}">${stock.total} ${stock.total === 1 ? "cópia" : "cópias"}</span>
        </div>
        <h3>${h(relic.nome)}</h3>
        <p>${h(subtitle)}</p>
      </div>
      <button type="button" class="button button-quiet card-detail-btn" data-open="relic" data-id="${h(relic.id)}">Detalhes</button>
    </div>
    ${dropsPreview ? `<div class="relic-drops-preview" aria-label="Principais recompensas">${dropsPreview}</div>` : ""}
    <div class="refinement-grid">${REFINEMENT_KEYS.map((key) => {
      const label = REFINEMENT_LABELS[key];
      const qty = stock[key];
      return `<div class="refinement-box ${qty > 0 ? "has-qty" : ""}" data-ref="${key}" data-ref-box="${h(relic.id)}:${key}">
        <div class="refinement-top">
          <span class="ref-name">${h(label)}</span>
          <button type="button" class="plain-link clear-refinement" data-relic-clear="${key}"
            data-relic-id="${h(relic.id)}" ${qty === 0 ? "disabled" : ""}
            aria-label="Zerar ${h(label)} de ${h(relic.nome)}">Zerar</button>
        </div>
        <div class="qty-stepper">
          <button type="button" data-relic-step="-1" data-relic-id="${h(relic.id)}" data-refinement="${key}"
            aria-label="Diminuir ${h(label)} de ${h(relic.nome)}">−</button>
          <input type="number" class="qty-input" min="0" max="${MAX_QTY}" step="1" inputmode="numeric"
            data-relic-qty="${h(relic.id)}" data-refinement="${key}" value="${qty}"
            aria-label="${h(label)} de ${h(relic.nome)}">
          <button type="button" data-relic-step="1" data-relic-id="${h(relic.id)}" data-refinement="${key}"
            aria-label="Aumentar ${h(label)} de ${h(relic.nome)}">+</button>
        </div>
      </div>`;
    }).join("")}</div>
  </article>`;
}

function renderStarChartView() {
  const rawQuery = plain(state.query);
  if (rawQuery) {
    const exact = state.data.reliquias.find((r) => plain(r.nome) === rawQuery || plain(r.id) === rawQuery);
    if (exact && state.mapRelicId !== exact.id) {
      state.mapRelicId = exact.id;
      state.mapPlanetId = null;
    }
  }

  const selectedRelic = state.mapRelicId ? state.relics.get(state.mapRelicId) : null;
  const matchingRelics = rawQuery
    ? state.data.reliquias.filter((r) => {
        const hay = plain([r.nome, r.id, ...r.recompensas.map((d) => d.nome)].join(" "));
        return rawQuery.split(/\s+/).filter(Boolean).every((t) => hay.includes(t));
      }).sort((a, b) =>
        Number(plain(b.nome).startsWith(rawQuery)) - Number(plain(a.nome).startsWith(rawQuery))
        || Number(b.fontes.length > 0) - Number(a.fontes.length > 0)
        || collator.compare(a.nome, b.nome)
      ).slice(0, 8)
    : [];

  const presetRelics = ["meso-k9", "lith-a13", "neo-v9", "axi-a21", "meso-e8"]
    .map((id) => state.relics.get(id))
    .filter(Boolean);

  const analysis = selectedRelic
    ? analyzeRelicFarming(selectedRelic, state.data, isCurrent)
    : analyzeEraFarming(state.mapFilter, state.data, isCurrent);

  const activePlanet = state.mapPlanetId && analysis.byPlanet.has(state.mapPlanetId)
    ? state.mapPlanetId
    : analysis.defaultPlanetId;

  const suggestionsList = rawQuery ? matchingRelics : presetRelics;
  const suggestionsMarkup = suggestionsList.length
    ? `<div class="starchart-suggestions">
        <span class="suggestions-label">${rawQuery ? "Relíquias encontradas:" : "Exemplos rápidos (incluindo exceções):"}</span>
        <div class="suggestion-pills">${suggestionsList.map((r) =>
          `<button type="button" class="suggestion-pill ${selectedRelic?.id === r.id ? "is-selected" : ""}"
            data-pick-map-relic="${h(r.id)}">${h(r.nome)}</button>`
        ).join("")}</div>
      </div>`
    : `<p class="suggestions-empty">Nenhuma relíquia encontrada para "${h(state.query)}".</p>`;

  const relicBanner = selectedRelic
    ? `<div class="starchart-relic-banner" data-era="${h(plain(selectedRelic.era))}">
        <div class="starchart-relic-art">${image(selectedRelic, "reliquias", true)}</div>
        <div class="starchart-relic-info">
          <div class="collection-badges">
            <span class="era-pill" data-era="${h(plain(selectedRelic.era))}">${h(selectedRelic.era)}</span>
            ${badge(relicStatus(selectedRelic))}
          </div>
          <h2>${h(selectedRelic.nome)}</h2>
          <p>${h(selectedRelic.recompensas.filter((d) => d.itemId).slice(0, 4).map((d) => {
            const item = state.items.get(d.itemId);
            const part = state.parts.get(d.pecaId);
            return item && part ? `${item.nome} · ${part.nome}` : d.nome;
          }).join(" · "))}</p>
        </div>
        <div class="starchart-relic-actions">
          <button type="button" class="button button-quiet card-detail-btn" data-open="relic" data-id="${h(selectedRelic.id)}">Detalhes e estoque</button>
          <button type="button" class="button button-quiet card-detail-btn" data-clear-map-relic="1">Ver era inteira</button>
        </div>
      </div>`
    : "";

  const planetCount = analysis.byPlanet.size;
  byId("result-count").textContent = selectedRelic
    ? `${selectedRelic.nome} · ${planetCount} ${planetCount === 1 ? "região ativa" : "regiões ativas"} no mapa`
    : `${state.mapFilter} · ${planetCount} ${planetCount === 1 ? "região ativa" : "regiões ativas"} no mapa`;

  grid.classList.remove("collection-grid", "relic-stock-grid");
  grid.classList.add("starchart-mode");
  grid.innerHTML = `<div class="starchart-workspace">
    ${suggestionsMarkup}
    ${relicBanner}
    ${renderStarChartMarkup(analysis, {
      selectedPlanetId: activePlanet,
      compact: false,
      h,
      percent,
      sourceDescription,
    })}
  </div>`;
  grid.setAttribute("aria-busy", "false");
  byId("show-more").hidden = true;
}

function renderEntries() {
  const view = views[state.view];
  if (view.kind === "starchart") {
    renderStarChartView();
    return;
  }

  const list = entries();
  const shown = list.slice(0, state.limit);
  const label = view.names;
  byId("result-count").textContent = list.length
    ? `${list.length} ${label[Number(list.length !== 1)]}${shown.length < list.length ? ` · ${shown.length} exibidos` : ""}`
    : "";

  grid.classList.remove("starchart-mode");
  grid.classList.toggle("collection-grid", view.kind === "collection");
  grid.classList.toggle("relic-stock-grid", view.kind === "relic-stock");

  if (!shown.length) {
    grid.innerHTML = `<div class="empty-state">
      <strong>Nenhum resultado com esses filtros.</strong><button type="button" class="plain-link" data-action="limpar">Limpar filtros</button></div>`;
  } else if (view.kind === "collection") {
    grid.innerHTML = shown.map(collectionCard).join("");
  } else if (view.kind === "relic-stock") {
    grid.innerHTML = shown.map(relicStockCard).join("");
  } else {
    grid.innerHTML = shown.map(card).join("");
  }

  grid.setAttribute("aria-busy", "false");
  const more = byId("show-more");
  more.hidden = shown.length >= list.length;
  more.textContent = `Mostrar mais (${list.length - shown.length})`;
}

function selectView(view, settings = {}) {
  closeAllDropdowns();
  setSidebarOpen(false);
  state.view = views[view] ? view : "warframes";
  state.query = "";
  state.limit = pageSize;
  state.availability = settings.availability || "all";
  state.filter = "all";
  state.sort = views[state.view].kind === "collection"
    ? "progress"
    : views[state.view].kind === "relic-stock"
      ? "stock"
      : "active";
  renderControls();
  renderEntries();
  if (settings.scroll) byId("catalogo").scrollIntoView({ block: "start" });
}

function statusInfo(item, status) {
  if (item.exclusividade) return "Versão histórica do programa Fundadores.";
  const partInfo = item.pecas?.length ? `${status.current} de ${item.pecas.length} peças com fonte ativa.` : "";
  return [item.categoria, partInfo].filter(Boolean).join(" · ");
}

function intro(title, status, description, entity, kind) {
  return `<div class="detail-intro"><div>${status ? badge(status) : ""}
    <h2 id="detail-title">${h(title)}</h2><p>${h(description)}</p></div>
    ${entity ? image(entity, kind, true) : ""}</div>`;
}

function detailItem(entry) {
  const item = state.items.get(entry.id);
  const status = itemStatus(item);
  const header = intro(item.nome, status, statusInfo(item, status), item, artFolder[item.tipo]);
  if (!item.pecas?.length) {
    const parent = state.items.get(item.vinculadoA);
    const acquisition = item.obtencao;
    const offered = acquisition?.tipo === "baro" && expires(acquisition.ate);
    const official = officialLink(acquisition?.url || item.url);
    const description = parent ? `Obtido com ${parent.nome}.` : acquisition?.texto ||
      (item.exclusividade ? "Distribuído no programa Fundadores." : "Aquisição registrada fora das relíquias do catálogo.");
    return header + `<div class="detail-content detail-help"><h3>Como obter</h3><p>${h(description)}</p>
      ${offered ? `<p>Até ${h(date(acquisition.ate))} · ${h(acquisition.ducados)} ducados · ${h(acquisition.creditos)} créditos</p>` : ""}
      ${parent ? `<button type="button" class="button button-gold" data-open="item" data-id="${h(parent.id)}">Ver ${h(parent.nome)}</button>` : ""}
      ${official ? `<a class="plain-link" href="${official}" target="_blank" rel="noreferrer">Ficha no site oficial</a>` : ""}
    </div>`;
  }

  const part = state.parts.get(entry.part);
  const available = (state.byPart.get(entry.part) || []).map((pair) => ({
    ...pair, status: relicStatus(pair.relic),
  })).sort((first, second) => Number(second.status.types.size > 0) - Number(first.status.types.size > 0)
    || (second.drop.chances[entry.refinement] ?? -1) - (first.drop.chances[entry.refinement] ?? -1)
    || collator.compare(first.relic.nome, second.relic.nome));
  const shown = entry.active ? available.filter(({ status }) => status.types.size) : available;
  const rows = shown.map(({ relic, drop, status: relicAvailability }) => {
    const farm = topFarm(relic);
    const stock = getRelicStock(state.inventory, relic.id);
    const stockNote = stock.total > 0 ? ` · ${stock.total} no estoque` : "";
    const small = (farm ? `${relicAvailability.label} · ${farm.nome} ${percent(farm.chance)}` : relicAvailability.label) + stockNote;
    return `<li><button type="button" class="relic-row" data-open="relic" data-id="${h(relic.id)}">
      ${image(relic, "reliquias")}<span><strong>${h(relic.nome)}</strong><small>${h(small)}</small></span>
      <b>${percent(drop.chances[entry.refinement])}</b></button></li>`;
  }).join("");
  return header + `<div class="detail-content">
    ${hasRecipe(item) ? ownershipSection(item) : ""}
    <h3>Peças e relíquias</h3>
    <div class="parts" role="group" aria-label="Peças de ${h(item.nome)}">
      ${item.pecas.map((component) => `<button type="button" data-part="${h(component.id)}"
        aria-pressed="${component.id === entry.part}">${h(component.nome)}${component.quantidade > 1 ? ` ×${component.quantidade}` : ""}</button>`).join("")}
    </div>
    ${item.requisitos?.length ? `<section class="crafting-requirements" aria-label="Outros itens da receita">
      <p>A receita também pede</p>${item.requisitos.map((required) => {
        const dependency = state.items.get(required.id);
        return dependency ? `<button type="button" class="plain-link" data-open="item" data-id="${h(dependency.id)}">
          ${required.quantidade > 1 ? `${required.quantidade}× ` : ""}${h(dependency.nome)}</button>` : "";
      }).join("")}</section>` : ""}
    <div class="detail-controls">
      <label class="detail-check"><input id="only-current" type="checkbox" ${entry.active ? "checked" : ""}> Somente fontes ativas</label>
      <div class="refinement-pills" role="group" aria-label="Refinamento da relíquia">
        ${refinements.map((name, index) => `<button type="button" data-detail-refinement="${index}"
          data-ref="${REFINEMENT_KEYS[index]}" aria-pressed="${index === entry.refinement}">${h(name)}</button>`).join("")}
      </div>
    </div>
    <p class="part-summary">${h(part?.nome)} · chance da peça ao abrir uma relíquia (${h(refinements[entry.refinement])})</p>
    ${rows ? `<ul class="relic-rows">${rows}</ul>` : `<div class="empty-state">${entry.active
      ? "Nenhuma relíquia com fonte ativa para esta peça." : "Nenhuma relíquia registrada para esta peça."}</div>`}
  </div>`;
}

function sourceDescription(source) {
  const bits = [source.regiao, source.modo];
  if (source.rotacao) bits.push(`Rotação ${source.rotacao}`);
  if (source.etapa) bits.push(source.etapa.replace(/^Final Stage$/i, "Etapa final").replace(/Stage/gi, "Etapa"));
  if (source.refino) bits.push(refinements[source.refino]);
  if (source.tipo === "contrato" && source.rotacao && !isCurrent(source)) bits.push("Consulte a rotação no jogo");
  if (source.tipo === "especial") bits.push("Conforme o evento ou atividade");
  if ((source.tipo === "varzia" || source.tipo === "baro") && source.ate) {
    bits.push((isCurrent(source) ? "Até " : "Venceu em ") + date(source.ate));
  }
  return bits.filter(Boolean).join(" · ");
}

function farmRow(source) {
  let value = percent(source.chance);
  let icon = "";
  if (source.aya != null) {
    value = `${source.aya} Aya`;
    icon = '<img class="currency-icon" src="/art/icones/aya.webp" alt="">';
  } else if (source.ducados != null) {
    value = `${source.ducados} ducados`;
    icon = '<img class="currency-icon" src="/art/icones/ducat.webp" alt="">';
  }
  return `<div class="farm-row"><span><strong>${h(source.nome)}</strong>
    <small>${h(sourceDescription(source))}</small></span><b>${icon}${h(value)}</b></div>`;
}

function detailRelic(entry) {
  const relic = state.relics.get(entry.id);
  const status = relicStatus(relic);
  const analysis = analyzeRelicFarming(relic, state.data, isCurrent);
  if (!entry.planetId || !analysis.byPlanet.has(entry.planetId)) {
    entry.planetId = analysis.defaultPlanetId;
  }
  const primary = relic.fontes.filter((source) => isLocalFarm(source) && isCurrent(source)).sort(rankFarm);
  const offers = relic.fontes.filter((source) => ["varzia", "baro"].includes(source.tipo) && isCurrent(source));
  const extras = relic.fontes.filter((source) => !isCurrent(source));
  const aya = offers.some((source) => source.tipo === "varzia")
    ? (state.data.aya || []).filter((source) => source.tipo === "contrato" && isCurrent(source)).sort(rankFarm).slice(0, 2)
    : [];
  const drops = relic.recompensas.filter((drop) => drop.chances.some((chance) => chance != null));
  const header = intro(relic.nome, status, `Codex · Era ${relic.era}`, relic, "reliquias");
  return header + `<div class="detail-content">
    ${relicStockControls(relic)}
    <section class="detail-block" aria-label="Mapa de farm e fontes de aquisição">
      <h3>Onde conseguir no Sistema de Origem</h3>
      ${renderStarChartMarkup(analysis, {
        selectedPlanetId: entry.planetId,
        compact: true,
        h,
        percent,
        sourceDescription,
      })}
      ${primary.length ? `<details class="all-sources-details"><summary>Todas as missões e contratos ativos (${primary.length})</summary>
        <div class="farm-list">${primary.map(farmRow).join("")}</div></details>` : ""}
      ${offers.length ? `<div class="farm-list">${offers.map(farmRow).join("")}</div>` : ""}
      ${aya.length ? `<details class="all-sources-details"><summary>Onde obter Aya agora</summary><div class="farm-list">${aya.map(farmRow).join("")}</div></details>` : ""}
      ${extras.length ? `<details class="all-sources-details"><summary>Fontes condicionais ou históricas (${extras.length})</summary>
        <div class="farm-list">${extras.map(farmRow).join("")}</div></details>` : ""}
    </section>
    <section class="detail-block" aria-label="Chances das recompensas">
      <h3>Chances ao abrir</h3><p>Probabilidade por abertura, antes de escolher recompensas do esquadrão.</p>
      ${drops.length ? `<div class="table-wrap" tabindex="0" aria-label="Tabela de chances por refinamento">
      <table class="drop-table"><thead><tr><th scope="col">Recompensa</th>
        ${refinements.map((name) => `<th scope="col">${h(name)}</th>`).join("")}</tr></thead><tbody>
        ${drops.map((drop) => {
          const item = state.items.get(drop.itemId);
          const part = state.parts.get(drop.pecaId);
          const rewardName = item && part ? `${item.nome} · ${part.nome}` : drop.nome;
          const rewardThumb = item ? `<span class="drop-item-thumb">${image(item, artFolder[item.tipo], true)}</span>` : "";
          const reward = item ? `<button type="button" data-open="item" data-id="${h(item.id)}" data-select-part="${h(drop.pecaId)}">${h(rewardName)}</button>` : h(rewardName);
          return `<tr><td class="drop-name"><div class="drop-name-inner">${rewardThumb}<div>${reward}<small class="${h(drop.raridade)}">${h(drop.raridade)}</small></div></div></td>
            ${drop.chances.map((value) => `<td>${percent(value)}</td>`).join("")}</tr>`;
        }).join("")}</tbody></table></div>` : "<p>As chances desta relíquia ainda não constam na tabela consultada.</p>"}
    </section>
  </div>`;
}

function detailSources() {
  const { fontes, rotacao } = state.data;
  return `<div class="detail-intro"><div><h2 id="detail-title">Fontes e critérios</h2>
    <p>Dados oficiais da versão PC de Warframe.</p></div></div>
    <div class="detail-content">
      <section class="detail-block">
        <h3>Datas das fontes</h3>
        <p>Tabela de drops publicada em ${h(date(fontes.tabelaEm))}. <a href="${officialLink(fontes.tabela)}" target="_blank" rel="noreferrer">Tabela oficial</a></p>
        <p>Estado do jogo consultado em ${h(date(fontes.atualizadoEm, clockDate))}, horário de Brasília.
          <a href="${officialLink(fontes.estado)}" target="_blank" rel="noreferrer">Estado do jogo</a></p>
        <p><a href="${officialLink(fontes.catalogo)}" target="_blank" rel="noreferrer">Catálogo oficial de Warframes</a></p>
        ${rotacao ? `<p><a href="${officialLink(fontes.rotacao)}" target="_blank" rel="noreferrer">Prime Resurgence</a> · Oferta até ${h(date(rotacao.fim, clockDate))}, horário de Brasília.</p>` : ""}
      </section>
      <section class="detail-block">
        <h3>Como a disponibilidade é calculada</h3>
        <p>O filtro Primes ativos mostra Warframes com fonte ativa para todas as peças. Armas e companheiros também podem ter uma fonte própria ou ser obtidos com o item ao qual estão vinculados.</p>
        <p>Uma relíquia sem fonte ativa pode existir no inventário de outros jogadores. Eventos, trocas e fontes ausentes da tabela exigem confirmação no jogo.</p>
      </section>
      <section class="detail-block">
        <h3>O que cada porcentagem mede</h3>
        <p>Em Onde conseguir, a chance é por recompensa da missão, rotação ou etapa informada. Em Chances ao abrir, é a probabilidade da peça dentro da relíquia no refinamento indicado.</p>
      </section>
    </div>`;
}

function renderImportPreviewMarkup() {
  if (state.importError?.length) {
    return `<div class="import-feedback error" role="alert">
      <strong>Arquivo inválido — inventário atual preservado.</strong>
      <ul>${state.importError.map((err) => `<li>${h(err)}</li>`).join("")}</ul>
      <p>Os dados salvos no navegador não foram modificados.</p>
    </div>`;
  }
  if (!state.pendingImport) return "";

  const { summary, currentSummary, unknown, meta } = state.pendingImport;
  const exportDate = meta.exportadoEm ? date(meta.exportadoEm, clockDate) : "não informada";
  const refinementBreakdown = REFINEMENT_KEYS
    .map((key) => `${REFINEMENT_LABELS[key]}: ${summary.byRefinement[key]}`)
    .join(" · ");

  return `<div class="import-feedback summary">
    <h4>Resumo antes de substituir o inventário</h4>
    <p>Arquivo válido (versão ${h(meta.versao)} · exportado em ${h(exportDate)}).</p>
    <div class="import-stats">
      <div class="import-stat-box">
        <strong>Novo inventário</strong>
        <ul>
          <li><b>${summary.partsTotalUnits}</b> unidades de peças (${summary.partsDistinct} tipos)</li>
          <li><b>${summary.itemsCompleted}</b> itens concluídos</li>
          <li><b>${summary.relicTotalCopies}</b> cópias de relíquias (${summary.relicCodes} códigos)</li>
          <li>Refinamentos: ${h(refinementBreakdown)}</li>
        </ul>
      </div>
      <div class="import-stat-box is-current">
        <strong>Inventário atual (será substituído)</strong>
        <ul>
          <li><b>${currentSummary.partsTotalUnits}</b> unidades de peças (${currentSummary.partsDistinct} tipos)</li>
          <li><b>${currentSummary.itemsCompleted}</b> itens concluídos</li>
          <li><b>${currentSummary.relicTotalCopies}</b> cópias de relíquias (${currentSummary.relicCodes} códigos)</li>
        </ul>
      </div>
    </div>
    ${unknown.total > 0 ? `<div class="import-feedback warning">
      <strong>${unknown.total} ${unknown.total === 1 ? "registro desconhecido" : "registros desconhecidos"}</strong>
      <p>${state.inventoryServer ? "Os identificadores abaixo serão preservados no arquivo de itens sem correspondência." : "Os identificadores abaixo não constam no catálogo atual e não serão gravados."}</p>
      <ul class="unknown-list">
        ${unknown.parts.map((id) => `<li>Peça desconhecida: <code>${h(id)}</code></li>`).join("")}
        ${unknown.items.map((id) => `<li>Item desconhecido: <code>${h(id)}</code></li>`).join("")}
        ${unknown.relics.map((id) => `<li>Relíquia desconhecida: <code>${h(id)}</code></li>`).join("")}
      </ul>
    </div>` : ""}
    <div class="import-confirm-actions">
      <button type="button" class="button button-gold" data-action="confirmar-importacao">Confirmar e substituir inventário</button>
      <button type="button" class="button button-quiet" data-action="cancelar-importacao">Cancelar</button>
    </div>
  </div>`;
}

function detailImportExport() {
  const current = summarizeInventory(state.inventory, catalogIndex());
  return `<div class="detail-intro"><div><h2 id="detail-title">Exportar e importar inventário</h2>
    <p>Transfira sua coleção e seu estoque de relíquias em JSON versionado (versão ${EXPORT_VERSION}), sem depender de login.</p></div></div>
    <div class="detail-content import-section">
      <section class="detail-block">
        <h3>Exportar backup em JSON</h3>
        <p>Inventário atual: ${current.partsTotalUnits} unidades de peças, ${current.itemsCompleted} itens concluídos e ${current.relicTotalCopies} relíquias.</p>
        <div class="import-actions-row">
          <button type="button" class="button button-gold" data-action="exportar-inventario">Baixar JSON do inventário</button>
          ${state.inventoryServer?.hasBrowserCopy ? '<button type="button" class="button button-quiet" data-action="limpar-copia-navegador">Remover cópia antiga do navegador</button>' : ""}
        </div>
      </section>
      <section class="detail-block">
        <h3>Importar JSON</h3>
        <p>Selecione um arquivo exportado ou cole o conteúdo JSON abaixo para validar e ver o resumo antes de substituir seus dados locais.</p>
        <label class="file-picker">
          <span>Selecionar arquivo JSON</span>
          <input type="file" id="import-file" accept=".json,application/json">
        </label>
        <label class="import-textarea-label" for="import-json-text">Ou cole o JSON aqui</label>
        <textarea id="import-json-text" class="import-textarea" rows="6" spellcheck="false"
          placeholder='{"formato":"arquivo-prime-inventario","versao":1,...}'>${h(state.importRawText)}</textarea>
        <div class="import-actions-row">
          <button type="button" class="button button-quiet" data-action="validar-importacao">Validar JSON colado</button>
        </div>
        <div id="import-preview">${renderImportPreviewMarkup()}</div>
      </section>
    </div>`;
}

function renderDetail({ resetScroll = true, focus = "" } = {}) {
  const entry = state.stack.at(-1);
  if (!entry) return;
  byId("detail-back").hidden = state.stack.length === 1;
  details.innerHTML = entry.type === "item" ? detailItem(entry)
    : entry.type === "relic" ? detailRelic(entry)
    : entry.type === "import-export" ? detailImportExport()
    : detailSources();
  if (!dialog.open) dialog.showModal();
  if (resetScroll) dialog.scrollTop = 0;
  if (focus) details.querySelector(focus)?.focus({ preventScroll: true });
}

function openDetail(type, id, requestedPart) {
  if (!state.data) return;
  if (type === "item" && !state.items.has(id)) return;
  if (type === "relic" && !state.relics.has(id)) return;
  closeAllDropdowns();
  setSidebarOpen(false);
  if (type === "import-export") {
    state.pendingImport = null;
    state.importError = null;
    state.importRawText = "";
  }
  if (!state.stack.length) state.returnFocus = document.activeElement;
  const item = state.items.get(id);
  const part = item?.pecas?.find((component) => component.id === requestedPart)?.id || item?.pecas?.[0]?.id;
  state.stack.push({ type, id, part, active: false, refinement: 0 });
  renderDetail();
}

function notify(message) {
  const notice = byId("notice");
  notice.textContent = message;
  notice.hidden = false;
  window.clearTimeout(notify.timeout);
  notify.timeout = window.setTimeout(() => { notice.hidden = true; }, 6500);
}

function persistInventory() {
  if (state.inventoryServer) {
    state.inventoryServer.save(state.inventory).catch((error) => {
      notify(`${error.message} Exporte as alterações desta aba antes de recarregar.`);
    });
    return;
  }
  const { ok } = saveInventory(state.inventory);
  if (!ok) {
    notify("O navegador não permitiu salvar. As alterações ficam nesta aba até recarregar.");
  }
}

function syncItemProgressInDom(item, sourceInput = null) {
  if (!item || !hasRecipe(item)) return;
  const progress = getItemProgress(item, state.inventory);

  for (const part of item.pecas) {
    const req = requiredPartQuantity(part);
    const qty = getPartQuantity(state.inventory, part.id);
    const satisfied = qty >= req;

    for (const input of document.querySelectorAll(`input[data-part-qty="${CSS.escape(part.id)}"]`)) {
      if (input !== sourceInput) input.value = String(qty);
    }
    for (const cb of document.querySelectorAll(`input[data-owned-part="${CSS.escape(part.id)}"]`)) {
      cb.checked = satisfied;
    }
    for (const toggleBtn of document.querySelectorAll(`button[data-part-toggle="${CSS.escape(part.id)}"]`)) {
      toggleBtn.classList.toggle("is-checked", satisfied);
      toggleBtn.setAttribute("aria-pressed", String(satisfied));
    }
    for (const frac of document.querySelectorAll(`[data-part-fraction="${CSS.escape(part.id)}"]`)) {
      frac.textContent = `${qty}/${req}`;
    }
    for (const row of document.querySelectorAll(`[data-part-row="${CSS.escape(part.id)}"], [data-detail-part-row="${CSS.escape(part.id)}"]`)) {
      row.classList.toggle("is-satisfied", satisfied);
    }
  }

  for (const cb of document.querySelectorAll(`input[data-completed-item="${CSS.escape(item.id)}"]`)) {
    cb.checked = progress.completed;
  }

  const unitLabel = progress.hasMultiQty ? "unidades" : "peças";
  const detailCount = byId("owned-count");
  if (detailCount && details.querySelector(`[data-detail-ownership="${CSS.escape(item.id)}"]`)) {
    detailCount.textContent = `${progress.acquiredUnits}/${progress.requiredUnits} ${unitLabel}`;
  }
  const detailFill = byId("detail-progress-fill");
  if (detailFill && details.querySelector(`[data-detail-ownership="${CSS.escape(item.id)}"]`)) {
    detailFill.style.width = `${progress.percent}%`;
  }

  const catalogBadge = grid.querySelector(`[data-ownership-for="${CSS.escape(item.id)}"]`);
  if (catalogBadge) catalogBadge.textContent = cardOwnershipText(progress);

  const colCard = grid.querySelector(`[data-collection-card="${CSS.escape(item.id)}"]`);
  if (colCard) {
    colCard.dataset.state = collectionStateKey(progress);
    const progressText = colCard.querySelector(`[data-collection-progress-text="${CSS.escape(item.id)}"]`);
    if (progressText) progressText.textContent = progressSummaryText(progress);
    const progressFill = colCard.querySelector(`[data-collection-progress-fill="${CSS.escape(item.id)}"]`);
    if (progressFill) progressFill.style.width = `${progress.percent}%`;
    const badgeWrap = colCard.querySelector(".collection-badges");
    if (badgeWrap) badgeWrap.innerHTML = badge(collectionBadgeInfo(progress));
  }

  renderInventoryBar();
  renderSidebarBadges();
}

function applyPartQuantity(partId, nextQty, { sourceInput = null } = {}) {
  const item = state.partOwners.get(partId);
  if (!item || !hasRecipe(item)) return;
  setPartQuantity(state.inventory, partId, nextQty);
  persistInventory();
  syncItemProgressInDom(item, sourceInput);
}

function applyItemCompleted(itemId, completed) {
  const item = state.items.get(itemId);
  if (!item || !hasRecipe(item)) return;
  setItemCompleted(state.inventory, itemId, completed);
  persistInventory();
  syncItemProgressInDom(item);
}

function syncRelicStockInDom(relicId, sourceInput = null) {
  const stock = getRelicStock(state.inventory, relicId);
  for (const key of REFINEMENT_KEYS) {
    const qty = stock[key];
    for (const input of document.querySelectorAll(`input[data-relic-qty="${CSS.escape(relicId)}"][data-refinement="${key}"]`)) {
      if (input !== sourceInput) input.value = String(qty);
    }
    for (const btn of document.querySelectorAll(`button[data-relic-clear="${key}"][data-relic-id="${CSS.escape(relicId)}"]`)) {
      btn.disabled = qty === 0;
    }
    for (const box of document.querySelectorAll(`[data-ref-box="${CSS.escape(relicId)}:${key}"]`)) {
      box.classList.toggle("has-qty", qty > 0);
    }
  }
  const totalText = `${stock.total} ${stock.total === 1 ? "cópia" : "cópias"}`;
  for (const totalEl of document.querySelectorAll(`[data-relic-total="${CSS.escape(relicId)}"]`)) {
    totalEl.textContent = totalText;
  }

  const relicCard = grid.querySelector(`button[data-open="relic"][data-id="${CSS.escape(relicId)}"]`);
  if (relicCard) {
    const copy = relicCard.querySelector(".card-copy");
    let badgeEl = relicCard.querySelector(`[data-relic-ownership-for="${CSS.escape(relicId)}"]`);
    if (stock.total > 0) {
      const label = `${stock.total} ${stock.total === 1 ? "cópia" : "cópias"} no estoque`;
      if (!badgeEl && copy) {
        badgeEl = document.createElement("span");
        badgeEl.className = "card-ownership";
        badgeEl.dataset.relicOwnershipFor = relicId;
        copy.appendChild(badgeEl);
      }
      if (badgeEl) badgeEl.textContent = label;
    } else if (badgeEl) {
      badgeEl.remove();
    }
  }

  renderInventoryBar();
  renderSidebarBadges();
}

function applyRelicQuantity(relicId, refinementKey, nextQty, { sourceInput = null } = {}) {
  if (!state.relics.has(relicId) || !REFINEMENT_KEYS.includes(refinementKey)) return;
  setRelicRefinementQuantity(state.inventory, relicId, refinementKey, nextQty);
  persistInventory();
  syncRelicStockInDom(relicId, sourceInput);
}

function exportInventoryFile() {
  const payload = exportInventoryPayload(state.inventory, catalogIndex());
  const json = JSON.stringify(payload, null, 2) + "\n";
  const blob = new Blob([json], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  const stamp = payload.exportadoEm.slice(0, 10);
  anchor.href = url;
  anchor.download = `arquivo-prime-inventario-v${EXPORT_VERSION}-${stamp}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  notify("Inventário exportado em JSON.");
}

function previewImport(rawText) {
  state.importRawText = rawText;
  const result = validateImportJson(rawText, catalogIndex(), state.inventory);
  if (!result.ok) {
    state.pendingImport = null;
    state.importError = result.errors;
  } else {
    state.importError = null;
    state.pendingImport = result;
  }
  const preview = byId("import-preview");
  if (preview) preview.innerHTML = renderImportPreviewMarkup();
}

async function loadCatalog() {
  const response = await fetch("/api/catalogo", { cache: "no-cache" });
  if (!response.ok) throw new Error("Catálogo indisponível.");
  const catalog = await response.json();
  buildIndex(catalog);

  if (!state.inventoryLoaded) {
    state.inventoryServer = await connectInventory({
      confirmMigration: () => window.confirm("Encontramos um inventário salvo neste navegador. Criar uma cópia de segurança e migrar para o SQLite?"),
      onMigration: ({ entrada, gravado, nao_mapeados }) => notify(
        `Migração concluída. Entrada: ${entrada.soma_quantidades_pecas} peças e ${entrada.soma_quantidades_reliquias} relíquias. `
        + `Total gravado: ${gravado.soma_quantidades_pecas} peças e ${gravado.soma_quantidades_reliquias} relíquias. `
        + `${nao_mapeados} entradas sem correspondência preservadas.`),
      onUnavailable: (error) => notify(error
        ? `A cópia do navegador foi preservada. ${error.message}`
        : "Não foi possível consultar a cópia antiga do navegador."),
    });
    if (state.inventoryServer) {
      state.inventory = structuredClone(state.inventoryServer.inventory);
    } else {
      const loaded = loadOrMigrateInventory(catalogIndex());
      state.inventory = loaded.inventory;
      if (loaded.storageError) {
        notify("Não foi possível acessar o armazenamento local do navegador.");
      } else if (loaded.migratedCount > 0) {
        notify(`Migração local concluída: ${loaded.migratedCount} peças marcadas importadas.`);
      }
    }
    state.inventoryLoaded = true;
  }
  renderSummary();
  renderControls();
  renderEntries();
}

async function refreshCatalog(button) {
  const label = byId("refresh-label");
  button.disabled = true;
  label.textContent = "Atualizando…";
  try {
    const response = await fetch("/api/catalogo/atualizar", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
    });
    if (!response.ok) {
      const problem = await response.json().catch(() => ({}));
      throw new Error(problem.detail || "A atualização falhou. O catálogo anterior continua disponível.");
    }
    await loadCatalog();
    notify("Dados oficiais atualizados.");
  } catch (error) {
    notify(error.message);
  } finally {
    button.disabled = false;
    label.textContent = "Atualizar dados";
  }
}

document.addEventListener("click", async (event) => {
  const target = event.target.closest("button");
  if (!target) {
    if (!event.target.closest(".af-select")) closeAllDropdowns();
    return;
  }

  const triggerKind = target.dataset.afTrigger;
  if (triggerKind) {
    const wrap = target.closest(".af-select");
    const menu = wrap?.querySelector(".af-select-menu");
    const wasOpen = wrap?.classList.contains("is-open");
    closeAllDropdowns();
    if (wrap && menu && !wasOpen) {
      wrap.classList.add("is-open");
      menu.hidden = false;
      target.setAttribute("aria-expanded", "true");
    }
    return;
  }

  const { selectKind, selectValue } = target.dataset;
  if (selectKind && selectValue !== undefined) {
    const wrap = target.closest(".af-select");
    if (wrap) {
      const valueEl = wrap.querySelector(".af-select-value");
      if (valueEl) valueEl.textContent = target.textContent;
      for (const opt of wrap.querySelectorAll(".af-select-option")) {
        opt.setAttribute("aria-selected", String(opt === target));
      }
    }
    closeAllDropdowns();
    if (selectKind === "sort") {
      state.sort = selectValue;
      renderEntries();
    } else if (selectKind === "availability") {
      state.availability = selectValue;
      state.limit = pageSize;
      renderEntries();
    } else if (selectKind === "category") {
      state.filter = selectValue;
      state.limit = pageSize;
      renderEntries();
    }
    return;
  }

  if (!target.closest(".af-select")) closeAllDropdowns();

  const {
    action, view, filter, open, id, part, selectPart,
    partStep, partId, partToggle, detailRefinement,
    relicStep, relicId, refinement, relicClear,
    selectPlanet, openMapRelic, pickMapRelic, clearMapRelic, mapEra,
  } = target.dataset;

  if (action === "toggle-sidebar") {
    const sidebar = byId("app-sidebar");
    setSidebarOpen(!sidebar?.classList.contains("is-open"));
    return;
  }
  if (action === "close-sidebar") {
    setSidebarOpen(false);
    return;
  }
  if (action === "atualizar") {
    void refreshCatalog(target);
    return;
  }
  if (!state.data) return;

  if (partToggle) {
    const partObj = state.parts.get(partToggle);
    if (!partObj) return;
    const req = requiredPartQuantity(partObj);
    const current = getPartQuantity(state.inventory, partToggle);
    applyPartQuantity(partToggle, current >= req ? 0 : req);
    return;
  }

  if (partStep && partId) {
    const next = getPartQuantity(state.inventory, partId) + Number(partStep);
    applyPartQuantity(partId, next);
    return;
  }

  if (relicStep && relicId && refinement) {
    const stock = getRelicStock(state.inventory, relicId);
    applyRelicQuantity(relicId, refinement, (stock[refinement] ?? 0) + Number(relicStep));
    return;
  }

  if (relicClear && relicId) {
    applyRelicQuantity(relicId, relicClear, 0);
    return;
  }

  if (selectPlanet) {
    const activeDetail = state.stack.at(-1);
    if (dialog.open && activeDetail?.type === "relic") {
      activeDetail.planetId = selectPlanet;
      renderDetail({ resetScroll: false });
    } else if (state.view === "mapa") {
      state.mapPlanetId = selectPlanet;
      renderEntries();
    }
    return;
  }

  if (openMapRelic) {
    const relic = state.relics.get(openMapRelic);
    if (dialog.open) dialog.close();
    state.mapRelicId = openMapRelic;
    state.mapPlanetId = null;
    selectView("mapa");
    if (relic) {
      state.query = relic.nome;
      renderControls();
      renderEntries();
    }
    return;
  }

  if (pickMapRelic) {
    const relic = state.relics.get(pickMapRelic);
    state.mapRelicId = pickMapRelic;
    state.mapPlanetId = null;
    if (relic) state.query = relic.nome;
    renderControls();
    renderEntries();
    return;
  }

  if (clearMapRelic) {
    state.mapRelicId = null;
    state.mapPlanetId = null;
    state.query = "";
    renderControls();
    renderEntries();
    return;
  }

  if (mapEra) {
    state.mapFilter = mapEra;
    state.mapRelicId = null;
    state.mapPlanetId = null;
    state.query = "";
    renderControls();
    renderEntries();
    return;
  }

  if (view) selectView(view, { scroll: false, availability: target.dataset.availability });
  if (filter) {
    state.filter = filter;
    state.limit = pageSize;
    for (const key of byId("variant-filters").querySelectorAll("[data-filter]")) {
      key.setAttribute("aria-pressed", String(key === target));
    }
    renderEntries();
  }
  if (open) openDetail(open, id, selectPart);
  if (part) {
    state.stack.at(-1).part = part;
    renderDetail({ resetScroll: false, focus: '.parts button[aria-pressed="true"]' });
  }
  if (detailRefinement !== undefined) {
    state.stack.at(-1).refinement = Number(detailRefinement);
    renderDetail({ resetScroll: false, focus: '.refinement-pills button[aria-pressed="true"]' });
  }

  switch (action) {
    case "fontes": openDetail("sources"); break;
    case "abrir-importacao": openDetail("import-export"); break;
    case "exportar-inventario": exportInventoryFile(); break;
    case "limpar-busca": {
      state.query = "";
      state.limit = pageSize;
      if (state.view === "mapa") {
        state.mapRelicId = null;
        state.mapPlanetId = null;
        renderControls();
      }
      const input = byId("catalog-search");
      if (input) {
        input.value = "";
        input.focus({ preventScroll: true });
      }
      updateSearchClearButton();
      renderEntries();
      break;
    }
    case "validar-importacao": {
      const textarea = byId("import-json-text");
      previewImport(textarea ? textarea.value : "");
      break;
    }
    case "limpar-copia-navegador": {
      if (state.inventoryServer?.hasBrowserCopy
          && window.confirm("Remover a cópia antiga do navegador? Confira o inventário migrado antes de prosseguir.")) {
        try {
          state.inventoryServer.clearBrowserCopy();
          renderDetail();
          notify("Cópia antiga do navegador removida.");
        } catch (error) {
          notify(error.message);
        }
      }
      break;
    }
    case "confirmar-importacao": {
      if (!state.pendingImport) break;
      if (state.inventoryServer) {
        target.disabled = true;
        try {
          state.inventory = structuredClone(await state.inventoryServer.replace(JSON.parse(state.importRawText)));
        } catch (error) {
          notify(error.message);
          target.disabled = false;
          break;
        }
      } else {
        state.inventory = state.pendingImport.normalized;
        persistInventory();
      }
      state.pendingImport = null;
      state.importError = null;
      state.importRawText = "";
      dialog.close();
      renderInventoryBar();
      renderSidebarBadges();
      renderEntries();
      notify("Inventário importado com sucesso.");
      break;
    }
    case "cancelar-importacao": {
      state.pendingImport = null;
      state.importError = null;
      const preview = byId("import-preview");
      if (preview) preview.innerHTML = "";
      break;
    }
    case "varzia": selectView("reliquias", { availability: "varzia", scroll: false }); break;
    case "limpar": selectView(state.view); break;
    case "fechar": dialog.close(); break;
    case "voltar":
      state.stack.pop();
      renderDetail();
      break;
    case "mais":
      state.limit += pageSize;
      renderEntries();
      break;
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeAllDropdowns();
    setSidebarOpen(false);
    return;
  }
  if (event.key === "/" && !dialog.open) {
    const active = document.activeElement;
    const isTyping = active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA" || active.isContentEditable);
    if (!isTyping) {
      event.preventDefault();
      byId("catalog-search")?.focus({ preventScroll: true });
    }
  }
});

dialog.addEventListener("close", () => {
  state.stack = [];
  if (state.returnFocus instanceof HTMLElement) state.returnFocus.focus({ preventScroll: true });
});

byId("catalog-search").addEventListener("input", (event) => {
  state.query = event.target.value;
  state.limit = pageSize;
  if (state.view === "mapa" && state.mapRelicId) {
    const selected = state.relics.get(state.mapRelicId);
    if (selected && plain(state.query) !== plain(selected.nome)) {
      state.mapRelicId = null;
      state.mapPlanetId = null;
      renderControls();
    }
  }
  updateSearchClearButton();
  renderEntries();
});

function handleQuantityInputEvent(target, normalizeEmpty) {
  if (target.dataset.partQty) {
    const raw = target.value.trim();
    if (raw === "" && !normalizeEmpty) {
      applyPartQuantity(target.dataset.partQty, 0, { sourceInput: target });
      return true;
    }
    const val = Math.max(0, Math.min(MAX_QTY, Math.trunc(Number(raw) || 0)));
    if (normalizeEmpty) target.value = String(val);
    applyPartQuantity(target.dataset.partQty, val, { sourceInput: normalizeEmpty ? null : target });
    return true;
  }
  if (target.dataset.relicQty && target.dataset.refinement) {
    const raw = target.value.trim();
    if (raw === "" && !normalizeEmpty) {
      applyRelicQuantity(target.dataset.relicQty, target.dataset.refinement, 0, { sourceInput: target });
      return true;
    }
    const val = Math.max(0, Math.min(MAX_QTY, Math.trunc(Number(raw) || 0)));
    if (normalizeEmpty) target.value = String(val);
    applyRelicQuantity(target.dataset.relicQty, target.dataset.refinement, val, { sourceInput: normalizeEmpty ? null : target });
    return true;
  }
  return false;
}

document.addEventListener("input", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLInputElement)) return;
  handleQuantityInputEvent(target, false);
});

document.addEventListener("change", (event) => {
  const target = event.target;
  if (target instanceof HTMLInputElement) {
    if (handleQuantityInputEvent(target, true)) return;

    if (target.dataset.ownedPart) {
      const partId = target.dataset.ownedPart;
      const part = state.parts.get(partId);
      if (!part) return;
      const next = target.checked ? requiredPartQuantity(part) : 0;
      applyPartQuantity(partId, next);
      return;
    }

    if (target.dataset.completedItem) {
      applyItemCompleted(target.dataset.completedItem, target.checked);
      return;
    }

    if (target.id === "import-file") {
      const file = target.files?.[0];
      if (!file) return;
      void file.text().then((text) => {
        const textarea = byId("import-json-text");
        if (textarea) textarea.value = text;
        previewImport(text);
      }).catch(() => {
        state.pendingImport = null;
        state.importError = ["Não foi possível ler o arquivo selecionado."];
        const preview = byId("import-preview");
        if (preview) preview.innerHTML = renderImportPreviewMarkup();
      });
      return;
    }
  }

  const entry = state.stack.at(-1);
  if (!entry || !details.contains(target)) return;
  if (target.id === "only-current") entry.active = target.checked;
  else return;
  renderDetail({ resetScroll: false, focus: "#" + target.id });
});

document.addEventListener("visibilitychange", () => {
  if (!document.hidden && state.data) {
    renderSummary();
    renderInventoryBar();
    renderEntries();
  }
});

loadCatalog().then(() => {
  const query = new URLSearchParams(window.location.search);
  const tela = query.get("tela");
  const reliquiaParam = query.get("reliquia");
  if (tela === "mapa" && reliquiaParam && state.relics.has(reliquiaParam)) {
    state.mapRelicId = reliquiaParam;
    selectView("mapa", { scroll: false });
    state.query = state.relics.get(reliquiaParam)?.nome || "";
    renderControls();
    renderEntries();
    return;
  }
  if (tela && views[tela]) selectView(tela, { scroll: false });
  if (query.get("warframe")) openDetail("item", query.get("warframe"), query.get("peca"));
  if (reliquiaParam) openDetail("relic", reliquiaParam);
}).catch(() => {
  grid.innerHTML = '<div class="empty-state"><strong>Não foi possível carregar o catálogo.</strong> Recarregue a página ou use Atualizar dados.</div>';
  grid.setAttribute("aria-busy", "false");
});
