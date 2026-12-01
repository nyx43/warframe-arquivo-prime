"""Mede processos Java e Rust com bases novas e a primeira resposta completa do catálogo."""

import argparse
import json
from pathlib import Path
import statistics
import tempfile

from executar import JAR, ROOT, java_command, java_environment, local_dirs, server


def rss_kib(pid):
    lines = Path(f"/proc/{pid}/status").read_text().splitlines()
    return int(next(line for line in lines if line.startswith("VmRSS:")).split()[1])


def benchmark(binary, rounds):
    results = {"Java": [], "Rust": []}
    for _ in range(rounds):
        for name, command, environment in (
            ("Java", java_command(), java_environment),
            ("Rust", [binary], local_dirs),
        ):
            with tempfile.TemporaryDirectory() as directory:
                with server(command, environment(Path(directory))) as (_, pid, elapsed):
                    results[name].append({"startup_ms": round(elapsed * 1000, 2), "rss_kib": rss_kib(pid)})
    sizes = {"Java": JAR.stat().st_size, "Rust": binary.stat().st_size}
    static = ROOT / "warframe-api/src/main/resources/static"
    rust_assets = sum(file.stat().st_size for file in static.rglob("*") if file.is_file())
    return {
        name: {
            "amostras": measurements,
            "mediana_startup_ms": statistics.median(row["startup_ms"] for row in measurements),
            "mediana_rss_kib": statistics.median(row["rss_kib"] for row in measurements),
            "executavel_ou_jar_bytes": sizes[name],
            "estaticos_separados_bytes": rust_assets if name == "Rust" else 0,
        }
        for name, measurements in results.items()
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("binario", type=Path)
    parser.add_argument("--repeticoes", type=int, default=5)
    args = parser.parse_args()
    if args.repeticoes < 1:
        parser.error("use pelo menos uma repetição")
    print(json.dumps(benchmark(args.binario.resolve(), args.repeticoes), indent=2))
