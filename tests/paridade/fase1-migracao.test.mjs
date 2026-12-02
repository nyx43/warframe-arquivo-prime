import assert from "node:assert/strict";
import { access, readdir, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

const BASE_URL = (process.env.BASE_URL || "http://127.0.0.1:8092").replace(/\/+$/, "");
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : null;

async function req(endpoint, options = {}) {
  const url = `${BASE_URL}${endpoint}`;
  const res = await fetch(url, options);
  const contentType = res.headers.get("content-type") || "";
  const text = await res.text();
  let json = null;
  if (text && (contentType.includes("json") || contentType.includes("problem+json"))) {
    json = JSON.parse(text);
  }
  return { res, status: res.status, headers: res.headers, text, json };
}

function jsonBody(method, obj) {
  return {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(obj),
  };
}

function isPlainObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

test("1. GET /api/saude retorna 200 JSON", async () => {
  const saude = await req("/api/saude");
  assert.equal(saude.status, 200);
  assert.match(saude.headers.get("content-type") || "", /application\/json/);
  assert.ok(isPlainObject(saude.json), "Esperado objeto JSON em /api/saude");
});

test("2. GET /api/inventario e PUT /api/inventario persistem estado salvo", async () => {
  const inicial = await req("/api/inventario");
  assert.equal(inicial.status, 200);
  assert.match(inicial.headers.get("content-type") || "", /application\/json/);
  assert.ok(isPlainObject(inicial.json));
  assert.ok(isPlainObject(inicial.json.pecas));
  assert.ok(Array.isArray(inicial.json.itensConcluidos));
  assert.ok(isPlainObject(inicial.json.reliquias));

  const tag = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const payload = {
    pecas: {
      [`ash-prime-diagrama-${tag}`]: 2,
      [`mag-prime-chassi-${tag}`]: 1,
    },
    itensConcluidos: [`ash-prime-${tag}`],
    reliquias: {
      [`lith-c15-${tag}`]: {
        intacta: 3,
        excepcional: 1,
        impecavel: 0,
        radiante: 2,
      },
    },
  };

  try {
    const salvo = await req("/api/inventario", jsonBody("PUT", payload));
    assert.equal(salvo.status, 200);
    assert.ok(isPlainObject(salvo.json));
    assert.deepEqual(salvo.json.pecas, payload.pecas);
    assert.deepEqual(salvo.json.itensConcluidos, payload.itensConcluidos);
    assert.deepEqual(salvo.json.reliquias, payload.reliquias);

    const obtido = await req("/api/inventario");
    assert.equal(obtido.status, 200);
    assert.deepEqual(obtido.json.pecas, payload.pecas);
    assert.deepEqual(obtido.json.itensConcluidos, payload.itensConcluidos);
    assert.deepEqual(obtido.json.reliquias, payload.reliquias);
  } finally {
    await req("/api/inventario", jsonBody("PUT", {
      pecas: inicial.json.pecas,
      itensConcluidos: inicial.json.itensConcluidos,
      reliquias: inicial.json.reliquias,
    })).catch(() => {});
  }
});

test("3. GET /api/inventario/exportar e POST /api/inventario/importar (schema v1 e rejeicao 400)", async () => {
  const inicial = await req("/api/inventario");
  assert.equal(inicial.status, 200);

  const tag = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const estadoBase = {
    pecas: { [`volt-prime-sistema-${tag}`]: 4 },
    itensConcluidos: [`volt-prime-${tag}`],
    reliquias: {
      [`meso-v1-${tag}`]: {
        intacta: 1,
        excepcional: 2,
        impecavel: 0,
        radiante: 5,
      },
    },
  };

  try {
    const putRes = await req("/api/inventario", jsonBody("PUT", estadoBase));
    assert.equal(putRes.status, 200);

    const exp = await req("/api/inventario/exportar");
    assert.equal(exp.status, 200);
    assert.match(exp.headers.get("content-type") || "", /application\/json/);
    assert.ok(isPlainObject(exp.json));
    assert.equal(exp.json.formato, "arquivo-prime-inventario");
    assert.equal(exp.json.versao, 1);
    assert.ok(typeof exp.json.exportadoEm === "string" && !Number.isNaN(Date.parse(exp.json.exportadoEm)));
    assert.deepEqual(exp.json.pecas, estadoBase.pecas);
    assert.deepEqual(exp.json.itensConcluidos, estadoBase.itensConcluidos);
    assert.deepEqual(exp.json.reliquias, estadoBase.reliquias);

    // Rejeita payloads invalidos com 400 ProblemDetail
    const invalidoFormato = await req("/api/inventario/importar", jsonBody("POST", {
      formato: "formato-desconhecido",
      versao: 99,
      pecas: { "peca-x": -1 },
    }));
    assert.equal(invalidoFormato.status, 400);
    assert.equal(invalidoFormato.json?.status, 400);
    assert.ok(invalidoFormato.json?.detail);

    const invalidoQtd = await req("/api/inventario/importar", jsonBody("POST", {
      formato: "arquivo-prime-inventario",
      versao: 1,
      pecas: { "peca-negativa": -3 },
      itensConcluidos: [],
      reliquias: {},
    }));
    assert.equal(invalidoQtd.status, 400);
    assert.equal(invalidoQtd.json?.status, 400);

    // Importa payload v1 valido
    const importPayload = {
      formato: "arquivo-prime-inventario",
      versao: 1,
      exportadoEm: new Date().toISOString(),
      pecas: { [`loki-prime-neurovisor-${tag}`]: 3 },
      itensConcluidos: [`loki-prime-${tag}`],
      reliquias: {
        [`axi-l4-${tag}`]: {
          intacta: 0,
          excepcional: 1,
          impecavel: 2,
          radiante: 4,
        },
      },
    };

    const imp = await req("/api/inventario/importar", jsonBody("POST", importPayload));
    assert.equal(imp.status, 200);

    const posImport = await req("/api/inventario");
    assert.equal(posImport.status, 200);
    assert.deepEqual(posImport.json.pecas, importPayload.pecas);
    assert.deepEqual(posImport.json.itensConcluidos, importPayload.itensConcluidos);
    assert.deepEqual(posImport.json.reliquias, importPayload.reliquias);
  } finally {
    await req("/api/inventario", jsonBody("PUT", {
      pecas: inicial.json.pecas,
      itensConcluidos: inicial.json.itensConcluidos,
      reliquias: inicial.json.reliquias,
    })).catch(() => {});
  }
});

test("4. POST /api/inventario/migrar-navegador e idempotente e gera backup pre-migracao", async () => {
  const inicial = await req("/api/inventario");
  assert.equal(inicial.status, 200);

  const tag = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const partId = `mig-peca-${tag}`;
  const legacyPartId = `mig-legado-${tag}`;
  const itemId = `mig-item-${tag}`;
  const relicId = `mig-neo-${tag}`;

  const migrationPayload = {
    inventario: {
      formato: "arquivo-prime-inventario",
      versao: 1,
      pecas: {
        [partId]: 2,
      },
      itensConcluidos: [itemId],
      reliquias: {
        [relicId]: {
          intacta: 2,
          excepcional: 1,
          impecavel: 0,
          radiante: 3,
        },
      },
    },
    pecasLegado: [legacyPartId],
  };

  try {
    const primeira = await req("/api/inventario/migrar-navegador", jsonBody("POST", migrationPayload));
    assert.equal(primeira.status, 200);
    assert.ok(isPlainObject(primeira.json));
    assert.equal(primeira.json.alreadyMigrated, false);
    if ("migrated" in primeira.json) {
      assert.equal(primeira.json.migrated, true);
    }
    assert.ok(typeof primeira.json.fingerprint === "string" && primeira.json.fingerprint.length >= 32);

    const aposPrimeira = await req("/api/inventario");
    assert.equal(aposPrimeira.status, 200);
    assert.equal(aposPrimeira.json.pecas[partId], 2);
    assert.equal(aposPrimeira.json.pecas[legacyPartId], 1);
    assert.ok(aposPrimeira.json.itensConcluidos.includes(itemId));
    assert.deepEqual(aposPrimeira.json.reliquias[relicId], {
      intacta: 2,
      excepcional: 1,
      impecavel: 0,
      radiante: 3,
    });

    // Reenvio identico deve retornar alreadyMigrated: true sem duplicar quantidades
    const segunda = await req("/api/inventario/migrar-navegador", jsonBody("POST", migrationPayload));
    assert.equal(segunda.status, 200);
    assert.ok(isPlainObject(segunda.json));
    assert.equal(segunda.json.alreadyMigrated, true);
    assert.equal(segunda.json.fingerprint, primeira.json.fingerprint);

    const aposSegunda = await req("/api/inventario");
    assert.equal(aposSegunda.status, 200);
    assert.equal(aposSegunda.json.pecas[partId], 2, "Quantidade nao pode ser duplicada no reenvio");
    assert.equal(aposSegunda.json.pecas[legacyPartId], 1, "Peca legado nao pode ser duplicada no reenvio");
    assert.deepEqual(aposSegunda.json.reliquias[relicId], {
      intacta: 2,
      excepcional: 1,
      impecavel: 0,
      radiante: 3,
    });

    if (DATA_DIR) {
      const backupsDir = path.join(DATA_DIR, "backups");
      await access(backupsDir);
      const files = await readdir(backupsDir);
      const preMigFiles = files.filter((name) => /^pre-migracao-localstorage-.*\.json$/.test(name));
      assert.ok(
        preMigFiles.length > 0,
        `Esperado arquivo pre-migracao-localstorage-*.json em ${backupsDir}, encontrados: ${files.join(", ")}`,
      );
      const latestBackup = path.join(backupsDir, preMigFiles.sort().at(-1));
      const rawBackup = await readFile(latestBackup, "utf8");
      const parsedBackup = JSON.parse(rawBackup);
      assert.ok(isPlainObject(parsedBackup), "Backup pre-migracao deve ser JSON valido");
    }
  } finally {
    await req("/api/inventario", jsonBody("PUT", {
      pecas: inicial.json.pecas,
      itensConcluidos: inicial.json.itensConcluidos,
      reliquias: inicial.json.reliquias,
    })).catch(() => {});
  }
});

test("5. GET /api/config e PUT /api/config leem e atualizam configuracoes", async () => {
  const atual = await req("/api/config");
  assert.equal(atual.status, 200);
  assert.match(atual.headers.get("content-type") || "", /application\/json/);
  assert.ok(isPlainObject(atual.json));

  const original = structuredClone(atual.json);
  const nextConfig = { ...original };

  if ("uiLang" in nextConfig || !("ui_lang" in nextConfig)) {
    nextConfig.uiLang = nextConfig.uiLang === "en" ? "pt-BR" : "en";
  }
  if ("ui_lang" in nextConfig) {
    nextConfig.ui_lang = nextConfig.ui_lang === "en" ? "pt-BR" : "en";
  }
  if ("itemLang" in nextConfig) {
    nextConfig.itemLang = nextConfig.itemLang === "en" ? "pt-BR" : "en";
  }
  if ("item_lang" in nextConfig) {
    nextConfig.item_lang = nextConfig.item_lang === "en" ? "pt-BR" : "en";
  }
  if ("theme" in nextConfig || Object.keys(nextConfig).length === 0) {
    nextConfig.theme = nextConfig.theme === "light" ? "dark" : "light";
  }

  try {
    const salvo = await req("/api/config", jsonBody("PUT", nextConfig));
    assert.equal(salvo.status, 200);
    assert.ok(isPlainObject(salvo.json));

    for (const [k, v] of Object.entries(nextConfig)) {
      assert.deepEqual(salvo.json[k], v, `Campo ${k} divergente no retorno do PUT /api/config`);
    }

    const verificado = await req("/api/config");
    assert.equal(verificado.status, 200);
    for (const [k, v] of Object.entries(nextConfig)) {
      assert.deepEqual(verificado.json[k], v, `Campo ${k} nao persistiu no GET /api/config`);
    }
  } finally {
    await req("/api/config", jsonBody("PUT", original)).catch(() => {});
  }
});
