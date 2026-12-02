import assert from "node:assert/strict";
import test from "node:test";

const BASE_URL = (process.env.BASE_URL || "http://127.0.0.1:8093").replace(/\/+$/, "");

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

async function getSampleCanonicalId() {
  const busca = await req("/api/enciclopedia/busca?q=Ash%20Prime&lang=en&limit=10");
  if (busca.status === 200 && Array.isArray(busca.json?.items) && busca.json.items.length > 0) {
    return busca.json.items[0].canonicalId;
  }
  const lista = await req("/api/enciclopedia/itens?page=1&limit=20&lang=pt-BR");
  assert.equal(lista.status, 200);
  assert.ok(Array.isArray(lista.json?.items) && lista.json.items.length > 0, "Esperado ao menos um item no catalogo");
  return lista.json.items[0].canonicalId;
}

test("1. GET /api/enciclopedia/status retorna catalogo pronto com schema >= 2, > 500 itens, idiomas e fontes", async () => {
  const statusRes = await req("/api/enciclopedia/status");
  assert.equal(statusRes.status, 200);
  assert.match(statusRes.headers.get("content-type") || "", /application\/json/);
  assert.ok(isPlainObject(statusRes.json), "Esperado objeto JSON em /api/enciclopedia/status");

  assert.equal(statusRes.json.ready, true);
  assert.ok(
    typeof statusRes.json.schemaVersion === "number" && statusRes.json.schemaVersion >= 2,
    `Esperado schemaVersion >= 2, recebido: ${statusRes.json.schemaVersion}`,
  );
  assert.ok(
    typeof statusRes.json.totalItems === "number" && statusRes.json.totalItems > 500,
    `Esperado totalItems > 500, recebido: ${statusRes.json.totalItems}`,
  );
  assert.ok(Array.isArray(statusRes.json.languages), "languages deve ser array");
  assert.ok(statusRes.json.languages.includes("pt-BR"), "languages deve incluir 'pt-BR'");
  assert.ok(statusRes.json.languages.includes("en"), "languages deve incluir 'en'");
  assert.ok(
    Array.isArray(statusRes.json.sources) && statusRes.json.sources.length > 0,
    "sources deve ter ao menos uma fonte",
  );
});

test("2. GET /api/enciclopedia/busca suporta PT-BR, EN, sem acento, filtro kind e caracteres especiais sem quebrar FTS5", async () => {
  // Busca PT-BR sem acento ("reliquia")
  const buscaPtSemAcento = await req("/api/enciclopedia/busca?q=reliquia&lang=pt-BR&limit=20");
  assert.equal(buscaPtSemAcento.status, 200);
  assert.ok(isPlainObject(buscaPtSemAcento.json));
  assert.ok(
    Array.isArray(buscaPtSemAcento.json.items) && buscaPtSemAcento.json.items.length > 0,
    "Busca PT-BR sem acento ('reliquia') deve retornar resultados",
  );

  // Busca EN ("Ash Prime")
  const buscaEn = await req(`/api/enciclopedia/busca?q=${encodeURIComponent("Ash Prime")}&lang=en&limit=20`);
  assert.equal(buscaEn.status, 200);
  assert.ok(
    Array.isArray(buscaEn.json?.items) && buscaEn.json.items.length > 0,
    "Busca EN ('Ash Prime') deve retornar resultados",
  );

  // Busca por termo geral ("Lith")
  const buscaLith = await req("/api/enciclopedia/busca?q=Lith&lang=en&limit=20");
  assert.equal(buscaLith.status, 200);
  assert.ok(
    Array.isArray(buscaLith.json?.items) && buscaLith.json.items.length > 0,
    "Busca ('Lith') deve retornar resultados",
  );

  // Filtro kind ("relic")
  const buscaKind = await req("/api/enciclopedia/busca?q=Lith&kind=relic&lang=en&limit=20");
  assert.equal(buscaKind.status, 200);
  assert.ok(
    Array.isArray(buscaKind.json?.items) && buscaKind.json.items.length > 0,
    "Busca com filtro kind=relic e q=Lith deve retornar resultados",
  );
  for (const item of buscaKind.json.items) {
    assert.equal(item.kind, "relic", `Esperado kind === 'relic', recebido: ${item.kind}`);
  }

  // Caracteres especiais FTS5 ('a-b:c"d') nao podem retornar 500
  const buscaEspecial = await req(`/api/enciclopedia/busca?q=${encodeURIComponent('a-b:c"d')}&lang=pt-BR&limit=20`);
  assert.equal(buscaEspecial.status, 200);
  assert.ok(isPlainObject(buscaEspecial.json));
  assert.ok(Array.isArray(buscaEspecial.json.items), "items deve ser array mesmo com query especial");
});

test("3. GET /api/enciclopedia/itens?page=1&limit=20 retorna paginacao valida com total > 500", async () => {
  const lista = await req("/api/enciclopedia/itens?page=1&limit=20");
  assert.equal(lista.status, 200);
  assert.match(lista.headers.get("content-type") || "", /application\/json/);
  assert.ok(isPlainObject(lista.json));
  assert.ok(Array.isArray(lista.json.items) && lista.json.items.length > 0, "items.length deve ser > 0");
  assert.ok(lista.json.items.length <= 20, "items.length deve respeitar limit=20");
  assert.ok(
    typeof lista.json.total === "number" && lista.json.total > 500,
    `Esperado total > 500, recebido: ${lista.json.total}`,
  );
});

test("4. GET /api/enciclopedia/itens/{canonicalId} retorna ficha completa e 404 ProblemDetail para ID inexistente", async () => {
  const canonicalId = await getSampleCanonicalId();
  const detail = await req(`/api/enciclopedia/itens/${encodeURIComponent(canonicalId)}?lang=pt-BR`);
  assert.equal(detail.status, 200);
  assert.match(detail.headers.get("content-type") || "", /application\/json/);
  assert.ok(isPlainObject(detail.json));

  assert.equal(detail.json.canonicalId, canonicalId);
  assert.ok(typeof detail.json.name === "string" && detail.json.name.length > 0, "name deve ser preenchido");
  assert.ok(typeof detail.json.wikiUrl === "string" && detail.json.wikiUrl.length > 0, "wikiUrl deve ser preenchido");
  assert.ok(
    detail.json.attribution !== undefined && detail.json.attribution !== null && detail.json.attribution !== "",
    "attribution deve estar presente",
  );
  assert.ok(
    "recipe" in detail.json || Array.isArray(detail.json.dropSources),
    "detalhe deve expor recipe e/ou dropSources",
  );
  assert.ok(Array.isArray(detail.json.dropSources), "dropSources deve ser array");

  const missingId = "inexistente:nao-existe-999999";
  const notFound = await req(`/api/enciclopedia/itens/${encodeURIComponent(missingId)}`);
  assert.equal(notFound.status, 404);
  assert.ok(isPlainObject(notFound.json), "404 deve retornar ProblemDetail JSON");
  assert.equal(notFound.json.status, 404);
  assert.ok(typeof notFound.json.detail === "string" && notFound.json.detail.length > 0);
});

test("5. GET /api/enciclopedia/hover/{canonicalId} retorna topDrops e ownedQty", async () => {
  const canonicalId = await getSampleCanonicalId();
  const hover = await req(`/api/enciclopedia/hover/${encodeURIComponent(canonicalId)}?lang=pt-BR`);
  assert.equal(hover.status, 200);
  assert.match(hover.headers.get("content-type") || "", /application\/json/);
  assert.ok(isPlainObject(hover.json));

  assert.equal(hover.json.canonicalId, canonicalId);
  assert.ok(Array.isArray(hover.json.topDrops), "topDrops deve ser array");
  assert.ok(typeof hover.json.ownedQty === "number" && hover.json.ownedQty >= 0, "ownedQty deve ser numero >= 0");
});

test("6. Invariante de isolamento (usuario.db): consultas bilingues e PUT /api/config nao alteram inventario byte-a-byte", async () => {
  const invInicial = await req("/api/inventario");
  assert.equal(invInicial.status, 200);
  assert.ok(isPlainObject(invInicial.json));

  const cfgInicial = await req("/api/config");
  assert.equal(cfgInicial.status, 200);
  assert.ok(isPlainObject(cfgInicial.json));

  const tag = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const payloadInventario = {
    pecas: {
      ...invInicial.json.pecas,
      [`isolamento-peca-${tag}`]: 3,
    },
    itensConcluidos: [...invInicial.json.itensConcluidos, `isolamento-item-${tag}`],
    reliquias: {
      ...invInicial.json.reliquias,
      [`isolamento-lith-${tag}`]: {
        intacta: 2,
        excepcional: 1,
        impecavel: 0,
        radiante: 4,
      },
    },
  };

  try {
    const putInv = await req("/api/inventario", jsonBody("PUT", payloadInventario));
    assert.equal(putInv.status, 200);

    const invAntes = await req("/api/inventario");
    assert.equal(invAntes.status, 200);
    const bytesAntes = Buffer.from(invAntes.text, "utf8");

    const canonicalId = await getSampleCanonicalId();

    // Consultas de enciclopedia em pt-BR e en
    const statusPt = await req("/api/enciclopedia/status");
    assert.equal(statusPt.status, 200);
    const listaPt = await req("/api/enciclopedia/itens?page=1&limit=20&lang=pt-BR");
    assert.equal(listaPt.status, 200);
    const listaEn = await req("/api/enciclopedia/itens?page=1&limit=20&lang=en");
    assert.equal(listaEn.status, 200);
    const buscaPt = await req("/api/enciclopedia/busca?q=reliquia&lang=pt-BR&limit=10");
    assert.equal(buscaPt.status, 200);
    const buscaEn = await req("/api/enciclopedia/busca?q=Ash%20Prime&lang=en&limit=10");
    assert.equal(buscaEn.status, 200);
    const detPt = await req(`/api/enciclopedia/itens/${encodeURIComponent(canonicalId)}?lang=pt-BR`);
    assert.equal(detPt.status, 200);
    const detEn = await req(`/api/enciclopedia/itens/${encodeURIComponent(canonicalId)}?lang=en`);
    assert.equal(detEn.status, 200);

    // Alterna idioma em PUT /api/config (pt-BR <-> en)
    const cfgEn = await req(
      "/api/config",
      jsonBody("PUT", {
        ...cfgInicial.json,
        idioma: "en",
        uiLang: "en",
        itemLang: "en",
      }),
    );
    assert.equal(cfgEn.status, 200);

    const cfgPt = await req(
      "/api/config",
      jsonBody("PUT", {
        ...cfgInicial.json,
        idioma: "pt-BR",
        uiLang: "pt-BR",
        itemLang: "pt-BR",
      }),
    );
    assert.equal(cfgPt.status, 200);

    // Verifica que GET /api/inventario permanece byte-a-byte identico
    const invDepois = await req("/api/inventario");
    assert.equal(invDepois.status, 200);
    const bytesDepois = Buffer.from(invDepois.text, "utf8");
    assert.equal(
      Buffer.compare(bytesAntes, bytesDepois),
      0,
      "GET /api/inventario deve permanecer byte-a-byte identico apos consultas da enciclopedia e troca de idioma",
    );
  } finally {
    await req("/api/inventario", jsonBody("PUT", {
      pecas: invInicial.json.pecas,
      itensConcluidos: invInicial.json.itensConcluidos,
      reliquias: invInicial.json.reliquias,
    })).catch(() => {});
    await req("/api/config", jsonBody("PUT", cfgInicial.json)).catch(() => {});
  }
});

test("7. POST /api/enciclopedia/sincronizar com mode local retorna 200 e synced: true", async () => {
  const syncRes = await req("/api/enciclopedia/sincronizar", jsonBody("POST", { mode: "local" }));
  assert.equal(syncRes.status, 200);
  assert.match(syncRes.headers.get("content-type") || "", /application\/json/);
  assert.ok(isPlainObject(syncRes.json));
  assert.equal(syncRes.json.synced, true);
});

test("8. GET /enciclopedia/ retorna 200 text/html", async () => {
  const page = await req("/enciclopedia/");
  assert.equal(page.status, 200);
  assert.match(page.headers.get("content-type") || "", /text\/html/i);
  assert.match(page.text, /<html/i);
});
