export const INVENTORY_STORAGE_KEY = "arquivo-prime.inventario.v1";
export const LEGACY_PARTS_KEY = "arquivo-prime.pecas-adquiridas.v1";
export const MIGRATION_FLAG_KEY = "arquivo-prime.migracao-v1.concluida";
export const EXPORT_FORMAT = "arquivo-prime-inventario";
export const EXPORT_VERSION = 1;
export const REFINEMENT_KEYS = ["intacta", "excepcional", "impecavel", "radiante"];
export const REFINEMENT_LABELS = {
  intacta: "Intacta",
  excepcional: "Excepcional",
  impecavel: "Impecável",
  radiante: "Radiante",
};
export const MAX_QTY = 9999;

const RECIPE_TYPES = new Set(["warframe", "arma", "companheiro"]);
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function isPlainObject(value) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function hasForbiddenOwnKeys(obj) {
  return Object.getOwnPropertyNames(obj).some((key) => FORBIDDEN_KEYS.has(key));
}

function clampQuantity(value) {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return 0;
    if (!/^\d+$/.test(trimmed)) return 0;
    const parsed = Number(trimmed);
    return Number.isSafeInteger(parsed) ? Math.min(Math.max(parsed, 0), MAX_QTY) : MAX_QTY;
  }
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  return Math.min(Math.max(Math.trunc(value), 0), MAX_QTY);
}

function isValidIntegerQuantity(value) {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= MAX_QTY;
}

export function hasRecipe(item) {
  return Boolean(
    item
    && RECIPE_TYPES.has(item.tipo)
    && Array.isArray(item.pecas)
    && item.pecas.length > 0
  );
}

export function requiredPartQuantity(part) {
  return Number.isInteger(part?.quantidade) && part.quantidade > 0 ? part.quantidade : 1;
}

export function createEmptyInventory() {
  return {
    pecas: {},
    itensConcluidos: [],
    reliquias: {},
  };
}

function normalizeInventoryShape(raw) {
  const normalized = createEmptyInventory();
  if (!isPlainObject(raw)) return normalized;

  if (isPlainObject(raw.pecas)) {
    for (const key of Object.keys(raw.pecas).sort()) {
      if (FORBIDDEN_KEYS.has(key) || !key.trim()) continue;
      const qty = clampQuantity(raw.pecas[key]);
      if (qty > 0) normalized.pecas[key] = qty;
    }
  }

  if (Array.isArray(raw.itensConcluidos)) {
    const unique = new Set();
    for (const id of raw.itensConcluidos) {
      if (typeof id === "string" && id.trim() && !FORBIDDEN_KEYS.has(id)) {
        unique.add(id.trim());
      }
    }
    normalized.itensConcluidos = [...unique].sort();
  }

  if (isPlainObject(raw.reliquias)) {
    for (const relicId of Object.keys(raw.reliquias).sort()) {
      if (FORBIDDEN_KEYS.has(relicId) || !relicId.trim()) continue;
      const entry = raw.reliquias[relicId];
      if (!isPlainObject(entry)) continue;
      const stock = {};
      let total = 0;
      for (const key of REFINEMENT_KEYS) {
        const qty = clampQuantity(entry[key]);
        stock[key] = qty;
        total += qty;
      }
      if (total > 0) normalized.reliquias[relicId] = stock;
    }
  }

  return normalized;
}

function safeStorageGet(storage, key) {
  if (!storage || typeof storage.getItem !== "function") return { ok: false, value: null };
  try {
    return { ok: true, value: storage.getItem(key) };
  } catch {
    return { ok: false, value: null };
  }
}

function safeStorageSet(storage, key, value) {
  if (!storage || typeof storage.setItem !== "function") return false;
  try {
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function saveInventory(inventory, storage = globalThis.localStorage) {
  const normalized = normalizeInventoryShape(inventory);
  const payload = {
    formato: EXPORT_FORMAT,
    versao: EXPORT_VERSION,
    atualizadoEm: new Date().toISOString(),
    pecas: normalized.pecas,
    itensConcluidos: normalized.itensConcluidos,
    reliquias: normalized.reliquias,
  };
  const saved = safeStorageSet(storage, INVENTORY_STORAGE_KEY, JSON.stringify(payload));
  if (saved) {
    safeStorageSet(storage, MIGRATION_FLAG_KEY, "1");
  }
  return { ok: saved };
}

export function loadOrMigrateInventory(catalogIndex, storage = globalThis.localStorage) {
  const currentRead = safeStorageGet(storage, INVENTORY_STORAGE_KEY);
  if (!currentRead.ok) {
    return { inventory: createEmptyInventory(), migratedCount: 0, storageError: true };
  }

  if (currentRead.value !== null) {
    try {
      const parsed = JSON.parse(currentRead.value);
      if (isPlainObject(parsed)) {
        const inventory = normalizeInventoryShape(parsed);
        const flagRead = safeStorageGet(storage, MIGRATION_FLAG_KEY);
        if (flagRead.ok && flagRead.value !== "1") {
          safeStorageSet(storage, MIGRATION_FLAG_KEY, "1");
        }
        return { inventory, migratedCount: 0, storageError: false };
      }
    } catch {
      // Se estiver corrompido, segue para verificação segura de migração/vazio.
    }
  }

  const flagRead = safeStorageGet(storage, MIGRATION_FLAG_KEY);
  if (flagRead.ok && flagRead.value === "1") {
    return { inventory: createEmptyInventory(), migratedCount: 0, storageError: false };
  }

  const legacyRead = safeStorageGet(storage, LEGACY_PARTS_KEY);
  if (!legacyRead.ok) {
    return { inventory: createEmptyInventory(), migratedCount: 0, storageError: true };
  }

  if (legacyRead.value !== null) {
    try {
      const legacyParsed = JSON.parse(legacyRead.value);
      if (Array.isArray(legacyParsed)) {
        const inventory = createEmptyInventory();
        const validParts = catalogIndex?.parts;
        let migratedCount = 0;
        for (const entry of legacyParsed) {
          if (typeof entry !== "string" || !entry.trim() || FORBIDDEN_KEYS.has(entry)) continue;
          const partId = entry.trim();
          if (validParts && !validParts.has(partId)) continue;
          if (!Object.hasOwn(inventory.pecas, partId)) {
            inventory.pecas[partId] = 1;
            migratedCount += 1;
          }
        }
        if (migratedCount > 0) {
          const { ok } = saveInventory(inventory, storage);
          return { inventory, migratedCount, storageError: !ok };
        }
      }
    } catch {
      // Ignora valor legado inválido sem interromper a aplicação.
    }
  }

  return { inventory: createEmptyInventory(), migratedCount: 0, storageError: false };
}

export function getPartQuantity(inventory, partId) {
  if (!inventory?.pecas || !partId) return 0;
  return clampQuantity(inventory.pecas[partId]);
}

export function setPartQuantity(inventory, partId, qty) {
  if (!inventory || !partId || FORBIDDEN_KEYS.has(partId)) return 0;
  if (!isPlainObject(inventory.pecas)) inventory.pecas = {};
  const next = clampQuantity(qty);
  if (next > 0) inventory.pecas[partId] = next;
  else delete inventory.pecas[partId];
  return next;
}

export function isItemCompleted(inventory, itemId) {
  return Boolean(itemId && Array.isArray(inventory?.itensConcluidos) && inventory.itensConcluidos.includes(itemId));
}

export function setItemCompleted(inventory, itemId, completed) {
  if (!inventory || !itemId || FORBIDDEN_KEYS.has(itemId)) return false;
  const current = new Set(Array.isArray(inventory.itensConcluidos) ? inventory.itensConcluidos : []);
  if (completed) current.add(itemId);
  else current.delete(itemId);
  inventory.itensConcluidos = [...current].sort();
  return Boolean(completed);
}

export function getItemProgress(item, inventory) {
  const parts = Array.isArray(item?.pecas) ? item.pecas : [];
  let requiredUnits = 0;
  let acquiredUnits = 0;
  let ownedTotalUnits = 0;
  let satisfiedParts = 0;
  let hasMultiQty = false;

  for (const part of parts) {
    const required = requiredPartQuantity(part);
    if (required > 1) hasMultiQty = true;
    const owned = getPartQuantity(inventory, part.id);
    requiredUnits += required;
    acquiredUnits += Math.min(owned, required);
    ownedTotalUnits += owned;
    if (owned >= required) satisfiedParts += 1;
  }

  const completed = isItemCompleted(inventory, item?.id);
  const recipeComplete = requiredUnits > 0 && acquiredUnits >= requiredUnits;
  const percent = requiredUnits > 0 ? Math.round((acquiredUnits / requiredUnits) * 100) : 0;

  return {
    requiredUnits,
    acquiredUnits,
    ownedTotalUnits,
    requiredParts: parts.length,
    satisfiedParts,
    percent,
    recipeComplete,
    completed,
    hasAnyProgress: ownedTotalUnits > 0 || completed,
    hasMultiQty,
  };
}

export function getRelicStock(inventory, relicId) {
  const entry = relicId && inventory?.reliquias?.[relicId];
  const intacta = clampQuantity(entry?.intacta);
  const excepcional = clampQuantity(entry?.excepcional);
  const impecavel = clampQuantity(entry?.impecavel);
  const radiante = clampQuantity(entry?.radiante);
  return {
    intacta,
    excepcional,
    impecavel,
    radiante,
    total: intacta + excepcional + impecavel + radiante,
  };
}

export function setRelicRefinementQuantity(inventory, relicId, refinementKey, qty) {
  if (!inventory || !relicId || FORBIDDEN_KEYS.has(relicId)) return getRelicStock(inventory, relicId);
  if (!REFINEMENT_KEYS.includes(refinementKey)) {
    throw new Error(`Refinamento inválido: ${refinementKey}`);
  }
  if (!isPlainObject(inventory.reliquias)) inventory.reliquias = {};

  const current = getRelicStock(inventory, relicId);
  const nextStock = {
    intacta: current.intacta,
    excepcional: current.excepcional,
    impecavel: current.impecavel,
    radiante: current.radiante,
  };
  nextStock[refinementKey] = clampQuantity(qty);

  const total = nextStock.intacta + nextStock.excepcional + nextStock.impecavel + nextStock.radiante;
  if (total > 0) {
    inventory.reliquias[relicId] = nextStock;
  } else {
    delete inventory.reliquias[relicId];
  }

  return { ...nextStock, total };
}

export function summarizeInventory(inventory, catalogIndex) {
  const normalized = normalizeInventoryShape(inventory);
  const partsEntries = Object.entries(normalized.pecas);
  const partsDistinct = partsEntries.length;
  const partsTotalUnits = partsEntries.reduce((sum, [, qty]) => sum + qty, 0);

  let itemsInProgress = 0;
  let itemsRecipeComplete = 0;
  const itemsCompleted = normalized.itensConcluidos.length;

  if (catalogIndex?.items) {
    for (const item of catalogIndex.items.values()) {
      if (!hasRecipe(item)) continue;
      const progress = getItemProgress(item, normalized);
      if (progress.completed) continue;
      if (progress.recipeComplete) itemsRecipeComplete += 1;
      else if (progress.ownedTotalUnits > 0) itemsInProgress += 1;
    }
  }

  const byRefinement = {
    intacta: 0,
    excepcional: 0,
    impecavel: 0,
    radiante: 0,
  };
  let relicCodes = 0;
  let relicTotalCopies = 0;

  for (const stock of Object.values(normalized.reliquias)) {
    let rowSum = 0;
    for (const key of REFINEMENT_KEYS) {
      const qty = clampQuantity(stock[key]);
      byRefinement[key] += qty;
      rowSum += qty;
    }
    if (rowSum > 0) {
      relicCodes += 1;
      relicTotalCopies += rowSum;
    }
  }

  return {
    partsDistinct,
    partsTotalUnits,
    itemsInProgress,
    itemsRecipeComplete,
    itemsCompleted,
    relicCodes,
    relicTotalCopies,
    byRefinement,
  };
}

export function exportInventoryPayload(inventory, _catalogIndex, now = new Date()) {
  const normalized = normalizeInventoryShape(inventory);
  return {
    formato: EXPORT_FORMAT,
    versao: EXPORT_VERSION,
    exportadoEm: now instanceof Date ? now.toISOString() : new Date(now).toISOString(),
    pecas: normalized.pecas,
    itensConcluidos: normalized.itensConcluidos,
    reliquias: normalized.reliquias,
  };
}

export function validateImportJson(rawText, catalogIndex, currentInventory = createEmptyInventory()) {
  const errors = [];
  if (typeof rawText !== "string" || !rawText.trim()) {
    return {
      ok: false,
      errors: ["O arquivo ou texto JSON está vazio."],
    };
  }

  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      errors: ["JSON inválido: não foi possível interpretar a sintaxe do arquivo."],
    };
  }

  if (!isPlainObject(parsed)) {
    return {
      ok: false,
      errors: ["A raiz do JSON deve ser um objeto com os campos do inventário."],
    };
  }
  if (hasForbiddenOwnKeys(parsed)) {
    return {
      ok: false,
      errors: ["O JSON contém chaves de propriedade não permitidas."],
    };
  }

  if (parsed.formato !== EXPORT_FORMAT) {
    errors.push(`Formato inválido: esperado "${EXPORT_FORMAT}".`);
  }
  if (parsed.versao !== EXPORT_VERSION) {
    errors.push(`Versão incompatível: esperada versão ${EXPORT_VERSION}.`);
  }
  if (parsed.exportadoEm !== undefined && typeof parsed.exportadoEm !== "string") {
    errors.push('O campo "exportadoEm" deve ser uma data em texto.');
  }

  const normalized = createEmptyInventory();
  const unknown = {
    parts: [],
    items: [],
    relics: [],
    total: 0,
  };

  if (parsed.pecas !== undefined) {
    if (!isPlainObject(parsed.pecas)) {
      errors.push('O campo "pecas" deve ser um objeto no formato { "id-da-peca": quantidade }.');
    } else if (hasForbiddenOwnKeys(parsed.pecas)) {
      errors.push('O campo "pecas" contém chaves não permitidas.');
    } else {
      for (const key of Object.keys(parsed.pecas).sort()) {
        const value = parsed.pecas[key];
        if (!key.trim()) {
          errors.push('O campo "pecas" contém um identificador vazio.');
          continue;
        }
        if (!isValidIntegerQuantity(value)) {
          errors.push(`Quantidade inválida para a peça "${key}": use inteiro entre 0 e ${MAX_QTY}.`);
          continue;
        }
        if (catalogIndex?.parts && !catalogIndex.parts.has(key)) {
          unknown.parts.push(key);
          continue;
        }
        if (value > 0) normalized.pecas[key] = value;
      }
    }
  }

  if (parsed.itensConcluidos !== undefined) {
    if (!Array.isArray(parsed.itensConcluidos)) {
      errors.push('O campo "itensConcluidos" deve ser uma lista de IDs de itens.');
    } else {
      const seenItems = new Set();
      for (const entry of parsed.itensConcluidos) {
        if (typeof entry !== "string" || !entry.trim() || FORBIDDEN_KEYS.has(entry)) {
          errors.push('O campo "itensConcluidos" contém um identificador inválido.');
          continue;
        }
        const itemId = entry.trim();
        if (seenItems.has(itemId)) continue;
        seenItems.add(itemId);
        const item = catalogIndex?.items?.get(itemId);
        if (catalogIndex?.items && !hasRecipe(item)) {
          unknown.items.push(itemId);
          continue;
        }
        normalized.itensConcluidos.push(itemId);
      }
      normalized.itensConcluidos.sort();
    }
  }

  if (parsed.reliquias !== undefined) {
    if (!isPlainObject(parsed.reliquias)) {
      errors.push('O campo "reliquias" deve ser um objeto indexado pelo ID da relíquia.');
    } else if (hasForbiddenOwnKeys(parsed.reliquias)) {
      errors.push('O campo "reliquias" contém chaves não permitidas.');
    } else {
      for (const relicId of Object.keys(parsed.reliquias).sort()) {
        const stockEntry = parsed.reliquias[relicId];
        if (!relicId.trim()) {
          errors.push('O campo "reliquias" contém um identificador vazio.');
          continue;
        }
        if (!isPlainObject(stockEntry)) {
          errors.push(`Os refinamentos da relíquia "${relicId}" devem estar em um objeto.`);
          continue;
        }
        if (hasForbiddenOwnKeys(stockEntry)) {
          errors.push(`A relíquia "${relicId}" contém chaves não permitidas.`);
          continue;
        }
        let rowHasError = false;
        const cleanStock = { intacta: 0, excepcional: 0, impecavel: 0, radiante: 0 };
        for (const refKey of Object.keys(stockEntry)) {
          if (!REFINEMENT_KEYS.includes(refKey)) {
            errors.push(`Refinamento desconhecido "${refKey}" na relíquia "${relicId}".`);
            rowHasError = true;
            continue;
          }
          const qty = stockEntry[refKey];
          if (!isValidIntegerQuantity(qty)) {
            errors.push(`Quantidade inválida em "${relicId}" (${refKey}): use inteiro entre 0 e ${MAX_QTY}.`);
            rowHasError = true;
            continue;
          }
          cleanStock[refKey] = qty;
        }
        if (rowHasError) continue;
        if (catalogIndex?.relics && !catalogIndex.relics.has(relicId)) {
          unknown.relics.push(relicId);
          continue;
        }
        const rowTotal = cleanStock.intacta + cleanStock.excepcional + cleanStock.impecavel + cleanStock.radiante;
        if (rowTotal > 0) normalized.reliquias[relicId] = cleanStock;
      }
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  unknown.total = unknown.parts.length + unknown.items.length + unknown.relics.length;

  return {
    ok: true,
    errors: [],
    normalized,
    summary: summarizeInventory(normalized, catalogIndex),
    currentSummary: summarizeInventory(currentInventory, catalogIndex),
    unknown,
    meta: {
      formato: parsed.formato,
      versao: parsed.versao,
      exportadoEm: parsed.exportadoEm || null,
    },
  };
}
