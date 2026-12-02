import assert from "node:assert/strict";
import test from "node:test";

const BASE_URL = (process.env.BASE_URL || "http://localhost:8080").replace(/\/+$/, "");

async function req(path, options = {}) {
  const url = `${BASE_URL}${path}`;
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
    body: JSON.stringify(obj)
  };
}

test("1. Rotas estaticas principais e Mapa Estelar beta", async () => {
  const home = await req("/");
  assert.equal(home.status, 200);
  assert.match(home.headers.get("content-type") || "", /text\/html/);
  assert.ok(home.text.includes("Arquivo Prime"));
  assert.ok(home.text.includes("/mapa-estelar-beta/index.html"));

  for (const asset of ["/arquivo-prime.js", "/inventario.js", "/arquivo-prime.css"]) {
    const r = await req(asset);
    assert.equal(r.status, 200, `Esperado 200 em ${asset}`);
    assert.ok(r.text.length > 0, `Arquivo vazio em ${asset}`);
  }

  const mapaHtml = await req("/mapa-estelar-beta/index.html");
  assert.equal(mapaHtml.status, 200);
  assert.ok(mapaHtml.text.includes("← Catálogo"));

  const mapaJson = await req("/mapa-estelar-beta/dados-reais.json");
  assert.equal(mapaJson.status, 200);
  assert.ok(mapaJson.json);
  assert.equal(mapaJson.json.planets.length, 19);
  assert.equal(mapaJson.json.meta.stats.totalNodes, 249);
});

test("2. Endpoint /api/catalogo e /api/catalogo/atualizar", async () => {
  const cat = await req("/api/catalogo");
  assert.equal(cat.status, 200);
  assert.match(cat.headers.get("content-type") || "", /application\/json/);
  assert.match(cat.headers.get("cache-control") || "", /no-cache/);

  assert.equal(typeof cat.json.versao, "number");
  assert.ok(cat.json.fontes && typeof cat.json.fontes === "object");
  assert.ok(cat.json.rotacao && typeof cat.json.rotacao === "object");
  for (const key of ["aya", "itens", "reliquias"]) {
    assert.ok(Array.isArray(cat.json[key]) && cat.json[key].length > 0, `Esperado array nao vazio em ${key}`);
  }
  const tipos = new Set(cat.json.itens.map((it) => it.tipo));
  for (const esperado of ["warframe", "arma", "companheiro"]) {
    assert.ok(tipos.has(esperado), `Esperado tipo ${esperado} em /api/catalogo.itens`);
  }

  // Evita disparar atualizar_catalogo.py contra arquivo versionado quando rodando via iniciar.sh
  if (process.env.EXPECT_CATALOG_503 === "1") {
    const upd = await req("/api/catalogo/atualizar", jsonBody("POST", {}));
    assert.equal(upd.status, 503);
  } else {
    const updUnsupported = await req("/api/catalogo/atualizar", { method: "POST" });
    assert.equal(updUnsupported.status, 415);
  }
});

test("3. Fluxo completo CRUD, integridade referencial, ordenacao e ProblemDetail (400/404/409/204)", async () => {
  const tag = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const wfNomeInicial = `ParidadeFrame_${tag}`;
  const wfNomeAtualizado = `ParidadeFrameEdit_${tag}`;
  const pecaNomeInicial = `Sistema_${tag}`;
  const pecaNomeAtualizada = `Chassi_${tag}`;
  const relCodigoInicial = `AX-${tag.slice(-8)}`;
  const relCodigoAtualizado = `NE-${tag.slice(-8)}`;

  let wfId = null;
  let pecaId = null;
  let relId = null;
  let recId = null;

  try {
    // --- Warframes ---
    const wfInvalido = await req("/api/warframes", jsonBody("POST", { nome: "   " }));
    assert.equal(wfInvalido.status, 400);
    assert.equal(wfInvalido.json?.status, 400);
    assert.ok(wfInvalido.json?.detail);
    assert.ok(wfInvalido.json?.campos?.nome);

    const wfCriado = await req("/api/warframes", jsonBody("POST", { nome: `  ${wfNomeInicial}  ` }));
    assert.equal(wfCriado.status, 201);
    wfId = wfCriado.json.id;
    assert.ok(Number.isInteger(wfId) && wfId > 0);
    assert.equal(wfCriado.json.nome, wfNomeInicial, "Esperado trim() no nome do Warframe");
    assert.equal(wfCriado.headers.get("location"), `/api/warframes/${wfId}`);

    const wfDup = await req("/api/warframes", jsonBody("POST", { nome: wfNomeInicial }));
    assert.equal(wfDup.status, 409);
    assert.equal(wfDup.json?.status, 409);

    const wfLista = await req("/api/warframes");
    assert.equal(wfLista.status, 200);
    assert.ok(wfLista.json.some((w) => w.id === wfId && w.nome === wfNomeInicial));

    const wfBusca = await req(`/api/warframes/${wfId}`);
    assert.equal(wfBusca.status, 200);
    assert.deepEqual(wfBusca.json, { id: wfId, nome: wfNomeInicial });

    const wfNotFound = await req("/api/warframes/999999999");
    assert.equal(wfNotFound.status, 404);
    assert.equal(wfNotFound.json?.status, 404);

    const wfPut = await req(`/api/warframes/${wfId}`, jsonBody("PUT", { nome: ` ${wfNomeAtualizado} ` }));
    assert.equal(wfPut.status, 200);
    assert.equal(wfPut.json.nome, wfNomeAtualizado);

    // --- Pecas ---
    const pecaWfInexistente = await req("/api/pecas", jsonBody("POST", { nome: pecaNomeInicial, warframeId: 999999999 }));
    assert.equal(pecaWfInexistente.status, 404);

    const pecaInvalida = await req("/api/pecas", jsonBody("POST", { nome: "", warframeId: -1 }));
    assert.equal(pecaInvalida.status, 400);
    assert.ok(pecaInvalida.json?.campos?.nome);
    assert.ok(pecaInvalida.json?.campos?.warframeId);

    const pecaCriada = await req("/api/pecas", jsonBody("POST", { nome: ` ${pecaNomeInicial} `, warframeId: wfId }));
    assert.equal(pecaCriada.status, 201);
    pecaId = pecaCriada.json.id;
    assert.equal(pecaCriada.headers.get("location"), `/api/pecas/${pecaId}`);
    assert.deepEqual(pecaCriada.json, {
      id: pecaId,
      nome: pecaNomeInicial,
      warframeId: wfId,
      warframeNome: wfNomeAtualizado
    });

    const pecasDoWf = await req(`/api/pecas?warframeId=${wfId}`);
    assert.equal(pecasDoWf.status, 200);
    assert.equal(pecasDoWf.json.length, 1);
    assert.equal(pecasDoWf.json[0].id, pecaId);

    const wfDeleteBloqueado = await req(`/api/warframes/${wfId}`, { method: "DELETE" });
    assert.equal(wfDeleteBloqueado.status, 409);
    assert.equal(wfDeleteBloqueado.json?.status, 409);

    const pecaPut = await req(`/api/pecas/${pecaId}`, jsonBody("PUT", { nome: pecaNomeAtualizada, warframeId: wfId }));
    assert.equal(pecaPut.status, 200);
    assert.equal(pecaPut.json.nome, pecaNomeAtualizada);

    // --- Reliquias ---
    const relInvalida = await req("/api/reliquias", jsonBody("POST", { codigo: "" }));
    assert.equal(relInvalida.status, 400);
    assert.ok(relInvalida.json?.campos?.codigo);

    const relCriada = await req("/api/reliquias", jsonBody("POST", { codigo: ` ${relCodigoInicial} ` }));
    assert.equal(relCriada.status, 201);
    relId = relCriada.json.id;
    assert.equal(relCriada.headers.get("location"), `/api/reliquias/${relId}`);
    assert.deepEqual(relCriada.json, { id: relId, codigo: relCodigoInicial });

    const relDup = await req("/api/reliquias", jsonBody("POST", { codigo: relCodigoInicial }));
    assert.equal(relDup.status, 409);

    const relPut = await req(`/api/reliquias/${relId}`, jsonBody("PUT", { codigo: relCodigoAtualizado }));
    assert.equal(relPut.status, 200);
    assert.equal(relPut.json.codigo, relCodigoAtualizado);

    // --- Recompensas ---
    const recZero = await req("/api/recompensas", jsonBody("POST", {
      pecaId, reliquiaId: relId, raridade: "RARA", chancePercentual: 0
    }));
    assert.equal(recZero.status, 400);
    assert.ok(recZero.json?.campos?.chancePercentual);

    const recAcima100 = await req("/api/recompensas", jsonBody("POST", {
      pecaId, reliquiaId: relId, raridade: "RARA", chancePercentual: 100.01
    }));
    assert.equal(recAcima100.status, 400);
    assert.ok(recAcima100.json?.campos?.chancePercentual);

    const recSemRaridade = await req("/api/recompensas", jsonBody("POST", {
      pecaId, reliquiaId: relId, raridade: null, chancePercentual: 10.00
    }));
    assert.equal(recSemRaridade.status, 400);
    assert.ok(recSemRaridade.json?.campos?.raridade);

    const recCriada = await req("/api/recompensas", jsonBody("POST", {
      pecaId, reliquiaId: relId, raridade: "RARA", chancePercentual: 10.00
    }));
    assert.equal(recCriada.status, 201);
    recId = recCriada.json.id;
    assert.equal(recCriada.headers.get("location"), `/api/recompensas/${recId}`);
    assert.equal(recCriada.json.pecaId, pecaId);
    assert.equal(recCriada.json.pecaNome, pecaNomeAtualizada);
    assert.equal(recCriada.json.reliquiaId, relId);
    assert.equal(recCriada.json.reliquiaCodigo, relCodigoAtualizado);
    assert.equal(recCriada.json.raridade, "RARA");
    assert.equal(Number(recCriada.json.chancePercentual), 10);

    const recLista = await req(`/api/recompensas?pecaId=${pecaId}`);
    assert.equal(recLista.status, 200);
    assert.equal(recLista.json.length, 1);
    assert.equal(recLista.json[0].id, recId);

    const recDup = await req("/api/recompensas", jsonBody("POST", {
      pecaId, reliquiaId: relId, raridade: "COMUM", chancePercentual: 25.33
    }));
    assert.equal(recDup.status, 409);

    const relDeleteBloqueado = await req(`/api/reliquias/${relId}`, { method: "DELETE" });
    assert.equal(relDeleteBloqueado.status, 409);

    const recPut = await req(`/api/recompensas/${recId}`, jsonBody("PUT", {
      pecaId, reliquiaId: relId, raridade: "INCOMUM", chancePercentual: 20.00
    }));
    assert.equal(recPut.status, 200);
    assert.equal(recPut.json.raridade, "INCOMUM");
    assert.equal(Number(recPut.json.chancePercentual), 20);

    // --- Exclusoes em ordem reversa ---
    const delRec = await req(`/api/recompensas/${recId}`, { method: "DELETE" });
    assert.equal(delRec.status, 204);
    const getRecPosDelete = await req(`/api/recompensas/${recId}`);
    assert.equal(getRecPosDelete.status, 404);
    recId = null;

    const delPeca = await req(`/api/pecas/${pecaId}`, { method: "DELETE" });
    assert.equal(delPeca.status, 204);
    pecaId = null;

    const delRel = await req(`/api/reliquias/${relId}`, { method: "DELETE" });
    assert.equal(delRel.status, 204);
    relId = null;

    const delWf = await req(`/api/warframes/${wfId}`, { method: "DELETE" });
    assert.equal(delWf.status, 204);
    wfId = null;
  } finally {
    if (recId !== null) await req(`/api/recompensas/${recId}`, { method: "DELETE" }).catch(() => {});
    if (pecaId !== null) await req(`/api/pecas/${pecaId}`, { method: "DELETE" }).catch(() => {});
    if (relId !== null) await req(`/api/reliquias/${relId}`, { method: "DELETE" }).catch(() => {});
    if (wfId !== null) await req(`/api/warframes/${wfId}`, { method: "DELETE" }).catch(() => {});
  }
});
