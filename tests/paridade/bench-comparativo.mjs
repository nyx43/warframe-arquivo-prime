import { spawn } from "node:child_process";
import { access, mkdtemp, mkdir, readFile, rm, stat } from "node:fs/promises";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..", "..");

const RUST_BIN = process.env.RUST_BIN
  || path.join(REPO_ROOT, "arquivo-prime-rs", "target", "release", "arquivo-prime-server");
const STATIC_DIR = process.env.ARQUIVO_PRIME_STATIC_DIR
  || path.join(REPO_ROOT, "warframe-api", "src", "main", "resources", "static");
const CATALOGO_ARQUIVO = process.env.ARQUIVO_PRIME_CATALOGO_ARQUIVO
  || path.join(REPO_ROOT, "warframe-api", "src", "main", "resources", "catalogo", "warframe.json");

const PORT = Number(process.env.BENCH_PORT || 8092);
const BASE_URL = `http://127.0.0.1:${PORT}`;
const LATENCY_REQUESTS = 20;
const BOOT_TIMEOUT_MS = 15_000;

const JAVA_BASELINE = {
  runtime: "Java 17 + Spring Boot 3.5.16 + H2",
  binarySizeMb: 62.39,
  coldStartMs: [3921, 3247],
  vmRssIdleMb: [313.69, 326.48],
  vmRssPostLoadMb: [325.14, 377.68],
  vmRssRangeMb: [313.69, 377.68],
  catalogoLatencyMs: [7.38, 6.69],
  mapaDadosLatencyMs: [8.16, 6.95],
};

function round2(n) {
  return Number(n.toFixed(2));
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function ensurePortFree(port) {
  await new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on("error", (err) => {
      reject(new Error(`Porta ${port} ja esta em uso (${err.code || err.message}).`));
    });
    server.listen({ host: "127.0.0.1", port }, () => {
      server.close((closeErr) => (closeErr ? reject(closeErr) : resolve()));
    });
  });
}

async function readVmRssMb(pid) {
  const statusText = await readFile(`/proc/${pid}/status`, "utf8");
  const match = statusText.match(/^VmRSS:\s+(\d+)\s+kB$/m);
  if (!match) {
    throw new Error(`Nao foi possivel ler VmRSS em /proc/${pid}/status`);
  }
  return round2(Number(match[1]) / 1024);
}

async function fetchTimed(endpoint, options = {}) {
  const start = performance.now();
  const res = await fetch(`${BASE_URL}${endpoint}`, options);
  const body = await res.arrayBuffer();
  const durationMs = performance.now() - start;
  return { status: res.status, body, durationMs };
}

async function runCrudCycle(tag) {
  const headers = { "Content-Type": "application/json" };
  let wfId = null;
  let pecaId = null;
  let relId = null;
  let recId = null;

  try {
    const wfRes = await fetch(`${BASE_URL}/api/warframes`, {
      method: "POST",
      headers,
      body: JSON.stringify({ nome: `BenchFrame_${tag}` }),
    });
    if (wfRes.status !== 201) throw new Error(`POST /api/warframes retornou ${wfRes.status}`);
    wfId = (await wfRes.json()).id;

    const pecaRes = await fetch(`${BASE_URL}/api/pecas`, {
      method: "POST",
      headers,
      body: JSON.stringify({ nome: `BenchPeca_${tag}`, warframeId: wfId }),
    });
    if (pecaRes.status !== 201) throw new Error(`POST /api/pecas retornou ${pecaRes.status}`);
    pecaId = (await pecaRes.json()).id;

    const relRes = await fetch(`${BASE_URL}/api/reliquias`, {
      method: "POST",
      headers,
      body: JSON.stringify({ codigo: `B-${tag.slice(-6)}` }),
    });
    if (relRes.status !== 201) throw new Error(`POST /api/reliquias retornou ${relRes.status}`);
    relId = (await relRes.json()).id;

    const recRes = await fetch(`${BASE_URL}/api/recompensas`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        pecaId,
        reliquiaId: relId,
        raridade: "RARA",
        chancePercentual: 10.0,
      }),
    });
    if (recRes.status !== 201) throw new Error(`POST /api/recompensas retornou ${recRes.status}`);
    recId = (await recRes.json()).id;

    const putWf = await fetch(`${BASE_URL}/api/warframes/${wfId}`, {
      method: "PUT",
      headers,
      body: JSON.stringify({ nome: `BenchFrameEdit_${tag}` }),
    });
    if (putWf.status !== 200) throw new Error(`PUT /api/warframes retornou ${putWf.status}`);

    const listRec = await fetch(`${BASE_URL}/api/recompensas?pecaId=${pecaId}`);
    if (listRec.status !== 200) throw new Error(`GET /api/recompensas retornou ${listRec.status}`);
    await listRec.arrayBuffer();
  } finally {
    if (recId !== null) await fetch(`${BASE_URL}/api/recompensas/${recId}`, { method: "DELETE" }).catch(() => {});
    if (pecaId !== null) await fetch(`${BASE_URL}/api/pecas/${pecaId}`, { method: "DELETE" }).catch(() => {});
    if (relId !== null) await fetch(`${BASE_URL}/api/reliquias/${relId}`, { method: "DELETE" }).catch(() => {});
    if (wfId !== null) await fetch(`${BASE_URL}/api/warframes/${wfId}`, { method: "DELETE" }).catch(() => {});
  }
}

async function stopChild(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const exited = new Promise((resolve) => child.once("exit", resolve));
  child.kill("SIGTERM");
  const winner = await Promise.race([exited, sleep(3000).then(() => "timeout")]);
  if (winner === "timeout" && child.exitCode === null) {
    child.kill("SIGKILL");
    await exited;
  }
}

async function waitForCatalogReady(child, stderrChunks, t0) {
  const deadline = Date.now() + BOOT_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(
        `Servidor encerrou prematuramente (codigo ${child.exitCode}). stderr:\n${stderrChunks.join("")}`,
      );
    }
    try {
      const res = await fetch(`${BASE_URL}/api/catalogo`, {
        signal: AbortSignal.timeout(1000),
      });
      await res.arrayBuffer();
      if (res.status === 200) {
        return round2(performance.now() - t0);
      }
    } catch {
      // Servidor ainda subindo
    }
    await sleep(5);
  }
  throw new Error(`Timeout (${BOOT_TIMEOUT_MS} ms) aguardando 200 OK em /api/catalogo`);
}

async function measureAvgLatency(endpoint, count) {
  let totalMs = 0;
  for (let i = 0; i < count; i += 1) {
    const res = await fetchTimed(endpoint);
    if (res.status !== 200) {
      throw new Error(`GET ${endpoint} retornou status ${res.status} na iteracao ${i + 1}`);
    }
    totalMs += res.durationMs;
  }
  return round2(totalMs / count);
}

async function runSingleIteration(runIndex) {
  await ensurePortFree(PORT);

  const tmpRoot = await mkdtemp(path.join(os.tmpdir(), `arquivo-prime-bench-r${runIndex}-`));
  const dataDir = path.join(tmpRoot, "data");
  const catalogDir = path.join(tmpRoot, "catalog");
  const cacheDir = path.join(tmpRoot, "cache");
  const configDir = path.join(tmpRoot, "config");
  await Promise.all([
    mkdir(dataDir, { recursive: true }),
    mkdir(catalogDir, { recursive: true }),
    mkdir(cacheDir, { recursive: true }),
    mkdir(configDir, { recursive: true }),
  ]);

  const stderrChunks = [];
  let child = null;

  try {
    const t0 = performance.now();
    child = spawn(RUST_BIN, [], {
      cwd: REPO_ROOT,
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        ...process.env,
        PORT: String(PORT),
        ARQUIVO_PRIME_PORT: String(PORT),
        ARQUIVO_PRIME_DATA_DIR: dataDir,
        ARQUIVO_PRIME_CATALOG_DIR: catalogDir,
        ARQUIVO_PRIME_CACHE_DIR: cacheDir,
        ARQUIVO_PRIME_CONFIG_DIR: configDir,
        ARQUIVO_PRIME_STATIC_DIR: STATIC_DIR,
        ARQUIVO_PRIME_CATALOGO_ARQUIVO: CATALOGO_ARQUIVO,
      },
    });

    child.stdout.resume();
    child.stderr.on("data", (chunk) => {
      stderrChunks.push(chunk.toString("utf8"));
    });

    const coldStartMs = await waitForCatalogReady(child, stderrChunks, t0);
    await sleep(100);
    const vmRssIdleMb = await readVmRssMb(child.pid);

    const avgCatalogoMs = await measureAvgLatency("/api/catalogo", LATENCY_REQUESTS);
    const avgMapaDadosMs = await measureAvgLatency("/mapa-estelar-beta/dados-reais.json", LATENCY_REQUESTS);
    await runCrudCycle(`${Date.now()}_${runIndex}`);

    const vmRssPostLoadMb = await readVmRssMb(child.pid);

    return {
      run: runIndex,
      coldStartMs,
      vmRssIdleMb,
      vmRssPostLoadMb,
      avgCatalogoMs,
      avgMapaDadosMs,
    };
  } finally {
    await stopChild(child);
    await rm(tmpRoot, { recursive: true, force: true }).catch(() => {});
  }
}

function formatTable(rows) {
  const widths = [34, 24, 24];
  const pad = (s, w) => String(s).padEnd(w);
  const sep = `+-${"-".repeat(widths[0])}-+-${"-".repeat(widths[1])}-+-${"-".repeat(widths[2])}-+`;
  const lines = [
    sep,
    `| ${pad("Metrica", widths[0])} | ${pad("Java (Fase 0)", widths[1])} | ${pad("Rust (Atual)", widths[2])} |`,
    sep,
    ...rows.map((r) => `| ${pad(r[0], widths[0])} | ${pad(r[1], widths[1])} | ${pad(r[2], widths[2])} |`),
    sep,
  ];
  return lines.join("\n");
}

async function main() {
  await access(RUST_BIN);
  await access(STATIC_DIR);
  await access(CATALOGO_ARQUIVO);

  const binStat = await stat(RUST_BIN);
  const binarySizeMb = round2(binStat.size / (1024 * 1024));

  const run1 = await runSingleIteration(1);
  const run2 = await runSingleIteration(2);

  const vmRssMinMb = Math.min(run1.vmRssIdleMb, run2.vmRssIdleMb, run1.vmRssPostLoadMb, run2.vmRssPostLoadMb);
  const vmRssMaxMb = Math.max(run1.vmRssIdleMb, run2.vmRssIdleMb, run1.vmRssPostLoadMb, run2.vmRssPostLoadMb);

  const report = {
    port: PORT,
    requestsPerEndpoint: LATENCY_REQUESTS,
    rust: {
      binaryPath: RUST_BIN,
      binarySizeBytes: binStat.size,
      binarySizeMb,
      runs: [run1, run2],
      coldStartMs: [run1.coldStartMs, run2.coldStartMs],
      vmRssIdleMb: [run1.vmRssIdleMb, run2.vmRssIdleMb],
      vmRssPostLoadMb: [run1.vmRssPostLoadMb, run2.vmRssPostLoadMb],
      vmRssRangeMb: [vmRssMinMb, vmRssMaxMb],
      catalogoLatencyMs: [run1.avgCatalogoMs, run2.avgCatalogoMs],
      mapaDadosLatencyMs: [run1.avgMapaDadosMs, run2.avgMapaDadosMs],
    },
    javaBaseline: JAVA_BASELINE,
  };

  const table = formatTable([
    ["Tamanho binario (MB)", `${JAVA_BASELINE.binarySizeMb.toFixed(2)} MB`, `${binarySizeMb.toFixed(2)} MB`],
    ["Cold-start /api/catalogo (ms)", "3921 / 3247 ms", `${run1.coldStartMs} / ${run2.coldStartMs} ms`],
    ["VmRSS repouso (MB)", "313.69 / 326.48 MB", `${run1.vmRssIdleMb.toFixed(2)} / ${run2.vmRssIdleMb.toFixed(2)} MB`],
    ["VmRSS apos 20 req + CRUD (MB)", "325.14 / 377.68 MB", `${run1.vmRssPostLoadMb.toFixed(2)} / ${run2.vmRssPostLoadMb.toFixed(2)} MB`],
    ["Faixa VmRSS (MB)", "313.69-377.68 MB", `${vmRssMinMb.toFixed(2)}-${vmRssMaxMb.toFixed(2)} MB`],
    ["Media GET /api/catalogo (ms)", "7.38 / 6.69 ms", `${run1.avgCatalogoMs} / ${run2.avgCatalogoMs} ms`],
    ["Media dados-reais.json (ms)", "8.16 / 6.95 ms", `${run1.avgMapaDadosMs} / ${run2.avgMapaDadosMs} ms`],
  ]);

  console.log("=== Comparativo Java (Fase 0) vs Rust ===");
  console.log(table);
  console.log("\n=== JSON ===");
  console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error("Erro no benchmark comparativo:", err?.stack || err?.message || err);
  process.exit(1);
});
