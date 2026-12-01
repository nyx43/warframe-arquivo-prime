#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

if command -v java >/dev/null 2>&1; then
  JAVA_BIN="$(command -v java)"
elif [[ -n "${JAVA_HOME:-}" && -x "$JAVA_HOME/bin/java" ]]; then
  JAVA_BIN="$JAVA_HOME/bin/java"
elif [[ -x "/home/joaovt/Documents/Codex/2026-11-30/cha/work/tools/jdk/bin/java" ]]; then
  JAVA_BIN="/home/joaovt/Documents/Codex/2026-11-30/cha/work/tools/jdk/bin/java"
else
  echo "Erro: Java 17+ não encontrado no PATH nem em JAVA_HOME." >&2
  exit 1
fi

JAR_PATH="$PWD/target/warframe-api-1.0.0.jar"
if [[ ! -f "$JAR_PATH" ]]; then
  echo "Erro: $JAR_PATH não encontrado. Execute 'mvn package' antes." >&2
  exit 1
fi

export WARFRAME_CATALOGO_ARQUIVO="${WARFRAME_CATALOGO_ARQUIVO:-$PWD/src/main/resources/catalogo/warframe.json}"
export WARFRAME_CATALOGO_SCRIPT="${WARFRAME_CATALOGO_SCRIPT:-$PWD/scripts/atualizar_catalogo.py}"

exec "$JAVA_BIN" -jar "$JAR_PATH"
