import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  EXPORT_FORMAT,
  EXPORT_VERSION,
  INVENTORY_STORAGE_KEY,
  LEGACY_PARTS_KEY,
  MIGRATION_FLAG_KEY,
  REFINEMENT_KEYS,
  createEmptyInventory,
  exportInventoryPayload,
  getItemProgress,
  getPartQuantity,
  getRelicStock,
  hasRecipe,
  loadOrMigrateInventory,
  saveInventory,
  setItemCompleted,
  setPartQuantity,
  setRelicRefinementQuantity,
  summarizeInventory,
  validateImportJson,
} from "../../main/resources/static/inventario.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const catalogPath = path.resolve(__dirname, "../../main/resources/catalogo/warframe.json");
const catalogData = JSON.parse(fs.readFileSync(catalogPath, "utf8"));

function buildCatalogIndex(data = catalogData) {
  const items = new Map(data.itens.map((item) => [item.id, item]));
  const relics = new Map(data.reliquias.map((relic) => [relic.id, relic]));
  const parts = new Map();
  for (const item of data.itens) {
    for (const part of item.pecas || []) {
      parts.set(part.id, part);
    }
  }
  return { items, parts, relics };
}

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    },
    dump() {
      return Object.fromEntries(map.entries());
    },
  };
}

test("hasRecipe cobre Warframes, armas e companheiros com receita, excluindo itens sem receita", () => {
  const index = buildCatalogIndex();
  assert.equal(hasRecipe(index.items.get("mag-prime")), true);
  assert.equal(hasRecipe(index.items.get("afuris-prime")), true);
  assert.equal(hasRecipe(index.items.get("carrier-prime")), true);
  assert.equal(hasRecipe(index.items.get("artemis-bow-prime")), false);
  assert.equal(hasRecipe(index.items.get("excalibur-prime")), false);
});

test("migração única de arquivo-prime.pecas-adquiridas.v1 preserva chave antiga e não reimporta após zerar", () => {
  const index = buildCatalogIndex();
  const legacyRaw = JSON.stringify([
    "mag-prime:diagrama",
    "mag-prime:diagrama",
    "peca-desconhecida:xyz",
  ]);
  const storage = createMemoryStorage({
    [LEGACY_PARTS_KEY]: legacyRaw,
  });

  const first = loadOrMigrateInventory(index, storage);
  assert.equal(first.migratedCount, 1);
  assert.equal(first.storageError, false);
  assert.equal(getPartQuantity(first.inventory, "mag-prime:diagrama"), 1);
  assert.equal(storage.getItem(LEGACY_PARTS_KEY), legacyRaw);
  assert.equal(storage.getItem(MIGRATION_FLAG_KEY), "1");

  // Usuário zera a peça e salva
  setPartQuantity(first.inventory, "mag-prime:diagrama", 0);
  saveInventory(first.inventory, storage);

  // Ao recarregar, a chave antiga continua lá, mas não deve re-migrar
  const second = loadOrMigrateInventory(index, storage);
  assert.equal(second.migratedCount, 0);
  assert.equal(getPartQuantity(second.inventory, "mag-prime:diagrama"), 0);
});

test("progresso de receita considera quantidades > 1 (Afuris Prime) e itens concluídos", () => {
  const index = buildCatalogIndex();
  const inv = createEmptyInventory();

  const afuris = index.items.get("afuris-prime");
  let progress = getItemProgress(afuris, inv);
  assert.equal(progress.requiredUnits, 6);
  assert.equal(progress.acquiredUnits, 0);
  assert.equal(progress.percent, 0);
  assert.equal(progress.hasMultiQty, true);

  setPartQuantity(inv, "afuris-prime:cano", 3); // excedente não passa do necessário no progresso
  setPartQuantity(inv, "afuris-prime:receptor", 1);
  progress = getItemProgress(afuris, inv);
  assert.equal(progress.acquiredUnits, 3); // 2 de cano + 1 de receptor
  assert.equal(progress.ownedTotalUnits, 4);
  assert.equal(progress.percent, 50);
  assert.equal(progress.recipeComplete, false);

  setPartQuantity(inv, "afuris-prime:diagrama-principal", 1);
  setPartQuantity(inv, "afuris-prime:receptor", 2);
  setPartQuantity(inv, "afuris-prime:conector", 1);
  progress = getItemProgress(afuris, inv);
  assert.equal(progress.recipeComplete, true);
  assert.equal(progress.percent, 100);
  assert.equal(progress.completed, false);

  setItemCompleted(inv, "afuris-prime", true);
  progress = getItemProgress(afuris, inv);
  assert.equal(progress.completed, true);
});

test("estoque de relíquias registra os 4 refinamentos independentemente e permite zerar um só", () => {
  const index = buildCatalogIndex();
  const inv = createEmptyInventory();
  // lith-m1 existe no catálogo e não tem fontes ativas (fora da rotação)
  const lithM1 = index.relics.get("lith-m1");
  assert.ok(lithM1);
  assert.equal(lithM1.fontes.length, 0);

  setRelicRefinementQuantity(inv, "lith-m1", "intacta", 2);
  setRelicRefinementQuantity(inv, "lith-m1", "excepcional", 3);
  setRelicRefinementQuantity(inv, "lith-m1", "radiante", 1);

  let stock = getRelicStock(inv, "lith-m1");
  assert.deepEqual(stock, {
    intacta: 2,
    excepcional: 3,
    impecavel: 0,
    radiante: 1,
    total: 6,
  });

  // Limpa apenas Excepcional sem alterar Intacta ou Radiante
  stock = setRelicRefinementQuantity(inv, "lith-m1", "excepcional", 0);
  assert.deepEqual(stock, {
    intacta: 2,
    excepcional: 0,
    impecavel: 0,
    radiante: 1,
    total: 3,
  });

  // Zerar todos remove a chave do objeto
  setRelicRefinementQuantity(inv, "lith-m1", "intacta", 0);
  setRelicRefinementQuantity(inv, "lith-m1", "radiante", 0);
  assert.equal(Object.hasOwn(inv.reliquias, "lith-m1"), false);
});

test("exportação versionada e importação validam schema, resumem e destacam desconhecidos", () => {
  const index = buildCatalogIndex();
  const inv = createEmptyInventory();
  setPartQuantity(inv, "mag-prime:diagrama", 1);
  setPartQuantity(inv, "carrier-prime:cerebro", 1);
  setItemCompleted(inv, "carrier-prime", true);
  setRelicRefinementQuantity(inv, "lith-m1", "intacta", 1);
  setRelicRefinementQuantity(inv, "lith-m1", "radiante", 1);

  const exported = exportInventoryPayload(inv, index, new Date("2026-11-30T12:00:00Z"));
  assert.equal(exported.formato, EXPORT_FORMAT);
  assert.equal(exported.versao, EXPORT_VERSION);
  assert.equal(exported.exportadoEm, "2026-11-30T12:00:00.000Z");

  const validation = validateImportJson(JSON.stringify(exported), index, createEmptyInventory());
  assert.equal(validation.ok, true);
  assert.equal(validation.unknown.total, 0);
  assert.equal(validation.summary.partsDistinct, 2);
  assert.equal(validation.summary.itemsCompleted, 1);
  assert.equal(validation.summary.relicCodes, 1);
  assert.equal(validation.summary.relicTotalCopies, 2);
  assert.deepEqual(validation.summary.byRefinement, {
    intacta: 1,
    excepcional: 0,
    impecavel: 0,
    radiante: 1,
  });

  // Importação com IDs desconhecidos válidos em estrutura
  const withUnknown = {
    ...exported,
    pecas: { ...exported.pecas, "nao-existe:peca": 2 },
    itensConcluidos: [...exported.itensConcluidos, "item-inexistente"],
    reliquias: {
      ...exported.reliquias,
      "axi-z99": { intacta: 4 },
    },
  };
  const unknownCheck = validateImportJson(JSON.stringify(withUnknown), index, inv);
  assert.equal(unknownCheck.ok, true);
  assert.equal(unknownCheck.unknown.total, 3);
  assert.deepEqual(unknownCheck.unknown.parts, ["nao-existe:peca"]);
  assert.deepEqual(unknownCheck.unknown.items, ["item-inexistente"]);
  assert.deepEqual(unknownCheck.unknown.relics, ["axi-z99"]);
  assert.equal(Object.hasOwn(unknownCheck.normalized.pecas, "nao-existe:peca"), false);
  assert.equal(Object.hasOwn(unknownCheck.normalized.reliquias, "axi-z99"), false);
});

test("validateImportJson rejeita JSONs inválidos ou malformados", () => {
  const index = buildCatalogIndex();
  const base = createEmptyInventory();

  const invalids = [
    "",
    "{quebrado",
    "[]",
    JSON.stringify({ formato: "outro", versao: 1 }),
    JSON.stringify({ formato: EXPORT_FORMAT, versao: 99 }),
    JSON.stringify({ formato: EXPORT_FORMAT, versao: 1, pecas: { "mag-prime:diagrama": -1 } }),
    JSON.stringify({ formato: EXPORT_FORMAT, versao: 1, pecas: { "mag-prime:diagrama": 1.5 } }),
    JSON.stringify({ formato: EXPORT_FORMAT, versao: 1, pecas: { "mag-prime:diagrama": "1" } }),
    JSON.stringify({ formato: EXPORT_FORMAT, versao: 1, itensConcluidos: [123] }),
    JSON.stringify({ formato: EXPORT_FORMAT, versao: 1, reliquias: { "lith-m1": { dourada: 1 } } }),
    JSON.stringify({ formato: EXPORT_FORMAT, versao: 1, reliquias: { "lith-m1": { intacta: -3 } } }),
    '{"formato":"arquivo-prime-inventario","versao":1,"__proto__":{"polluted":true}}',
  ];

  for (const payload of invalids) {
    const res = validateImportJson(payload, index, base);
    assert.equal(res.ok, false, `Deveria rejeitar: ${payload}`);
    assert.ok(res.errors.length > 0);
  }

  // Confirma que REFINEMENT_KEYS está consistente com summarizeInventory
  const summary = summarizeInventory(base, index);
  for (const key of REFINEMENT_KEYS) {
    assert.equal(summary.byRefinement[key], 0);
  }
  assert.equal(INVENTORY_STORAGE_KEY, "arquivo-prime.inventario.v1");
});
