"""Exporta os cadastros manuais do banco legado usando os drivers do JAR Java."""

import argparse
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
from zipfile import ZipFile

DRIVERS = ("h2-", "mysql-connector-j-", "jackson-annotations-", "jackson-core-", "jackson-databind-")
ROOT = Path(__file__).resolve().parents[2]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("saida", type=Path, help="novo arquivo JSON para a exportação")
    parser.add_argument("--jar", type=Path, default=ROOT / "warframe-api/target/warframe-api-1.0.0.jar")
    args = parser.parse_args()
    if args.saida.exists():
        parser.error("o arquivo de saída já existe")
    with ZipFile(args.jar) as jar, tempfile.TemporaryDirectory() as libraries:
        classpath = []
        for member in jar.infolist():
            filename = Path(member.filename).name
            if member.filename.startswith("BOOT-INF/lib/") and filename.startswith(DRIVERS) and filename.endswith(".jar"):
                local = Path(libraries) / filename
                with jar.open(member) as source, local.open("wb") as target:
                    shutil.copyfileobj(source, target)
                classpath.append(str(local))
        with tempfile.NamedTemporaryFile(dir=args.saida.parent, delete=False) as output:
            staged = Path(output.name)
            try:
                command = [os.getenv("JAVA_BIN", "java"), "-cp", os.pathsep.join(classpath),
                           str(Path(__file__).with_name("ExportarCadastros.java"))]
                subprocess.run(command, cwd=ROOT / "warframe-api", stdout=output, check=True)
                output.flush()
                os.fsync(output.fileno())
            except BaseException:
                output.close()
                staged.unlink(missing_ok=True)
                raise
        try:
            os.link(staged, args.saida)
        finally:
            staged.unlink(missing_ok=True)


if __name__ == "__main__":
    main()
