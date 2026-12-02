#!/usr/bin/env bash
set -euo pipefail

export PATH="$HOME/.cargo/bin:$PATH"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

export ARQUIVO_PRIME_STATIC_DIR="${ARQUIVO_PRIME_STATIC_DIR:-$REPO_ROOT/warframe-api/src/main/resources/static}"
export ARQUIVO_PRIME_WEB_DIR="${ARQUIVO_PRIME_WEB_DIR:-$SCRIPT_DIR/web}"
export ARQUIVO_PRIME_CATALOGO_ARQUIVO="${ARQUIVO_PRIME_CATALOGO_ARQUIVO:-$REPO_ROOT/warframe-api/src/main/resources/catalogo/warframe.json}"
export ARQUIVO_PRIME_DADOS_REAIS_ARQUIVO="${ARQUIVO_PRIME_DADOS_REAIS_ARQUIVO:-$ARQUIVO_PRIME_STATIC_DIR/mapa-estelar-beta/dados-reais.json}"
export BIND_ADDR="${BIND_ADDR:-127.0.0.1}"
export PORT="${PORT:-8080}"

cd "$SCRIPT_DIR"

BIN_PATH="$SCRIPT_DIR/target/release/arquivo-prime-server"
if [[ ! -x "$BIN_PATH" || "${REBUILD_RUST:-0}" == "1" ]]; then
  cargo build --release -p arquivo-prime-server
fi

exec "$BIN_PATH"
