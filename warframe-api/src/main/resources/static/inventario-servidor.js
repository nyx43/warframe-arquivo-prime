import { INVENTORY_STORAGE_KEY, LEGACY_PARTS_KEY, MIGRATION_FLAG_KEY } from "./inventario.js";

const endpoint = "/api/inventario";
const browserKeys = [INVENTORY_STORAGE_KEY, LEGACY_PARTS_KEY, MIGRATION_FLAG_KEY];

function readBrowserCopy(storage) {
  const snapshot = Object.fromEntries(browserKeys.map((key) => [key, storage.getItem(key)]));
  if (snapshot[INVENTORY_STORAGE_KEY] === null
      && (snapshot[LEGACY_PARTS_KEY] === null || snapshot[MIGRATION_FLAG_KEY] === "1")) {
    return null;
  }
  return JSON.stringify(snapshot);
}

async function fingerprint(raw) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function responseJson(response) {
  if (!response.ok) {
    const problem = await response.json().catch(() => ({}));
    throw new Error(problem.detail || `Falha ao acessar o inventário (HTTP ${response.status}).`);
  }
  return response.json();
}

async function send(path, method, raw) {
  return responseJson(await fetch(endpoint + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: raw,
  }));
}

export async function connectInventory({ confirmMigration, onMigration, onUnavailable }) {
  const response = await fetch(endpoint, { cache: "no-store" });
  if ([404, 405].includes(response.status)) return null; // Backend Java.
  let state = await responseJson(response);
  let copy;
  try {
    copy = readBrowserCopy(globalThis.localStorage);
  } catch {
    onUnavailable();
  }

  let verified = false;
  if (copy) {
    const id = globalThis.crypto?.subtle ? await fingerprint(copy) : null;
    verified = state.migracoesNavegador.includes(id);
    if (!verified) {
      if (!confirmMigration()) return null;
      try {
        const result = await send("/migrar-navegador", "POST", copy);
        state = result.estado;
        verified = true;
        onMigration(result);
      } catch (error) {
        onUnavailable(error);
      }
    }
  }

  let queue = Promise.resolve();
  return {
    get inventory() { return state.inventario; },
    get hasBrowserCopy() { return verified && Boolean(copy); },
    clearBrowserCopy() {
      if (!verified || !copy || readBrowserCopy(globalThis.localStorage) !== copy) {
        throw new Error("A cópia do navegador mudou. Recarregue a página e confira os dados.");
      }
      for (const key of browserKeys) globalThis.localStorage.removeItem(key);
      copy = null;
    },
    save(inventory) {
      // Serializa o conteúdo no momento da edição. A revisão é lida quando
      // chegar a vez dessa gravação, depois das edições anteriores na aba.
      const snapshot = structuredClone(inventory);
      const operation = queue.then(async () => {
        state = await send("", "PUT", JSON.stringify({ revisao: state.revisao, inventario: snapshot }));
      });
      queue = operation.catch(() => {});
      return operation;
    },
    replace(inventory) {
      const operation = queue.then(async () => {
        state = await send("/importar", "POST", JSON.stringify({
          inventario: inventory,
          confirmar_revisao: state.revisao,
        }));
        return state.inventario;
      });
      queue = operation.catch(() => {});
      return operation;
    },
  };
}
