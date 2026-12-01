"""Processos isolados usados pelos testes e pelo benchmark."""
from contextlib import contextmanager
import os
from pathlib import Path
import socket
import subprocess
import tempfile
import time

from contrato_http import request

ROOT = Path(__file__).resolve().parents[2]
JAR = ROOT / "warframe-api/target/warframe-api-1.0.0.jar"


def available_port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def local_dirs(path):
    return {f"ARQUIVO_PRIME_{kind}_DIR": str(path / kind.lower()) for kind in ("DATA", "CATALOG", "CACHE")}


def java_command():
    return [os.getenv("JAVA_BIN", "java"), "-jar", str(JAR)]


def java_environment(path):
    return {
        "DB_URL": f"jdbc:h2:file:{path / 'java'};MODE=MySQL",
        "DB_USER": "sa",
        "DB_PASSWORD": "",
        "SERVER_ADDRESS": "127.0.0.1",
        "WARFRAME_CATALOGO_ARQUIVO": "",
        "WARFRAME_CATALOGO_SCRIPT": "",
    }


@contextmanager
def server(command, environment, port=None):
    port = port or available_port()
    base = f"http://127.0.0.1:{port}"
    env = {**os.environ, "WARFRAME_CATALOGO_ARQUIVO": "", "WARFRAME_CATALOGO_SCRIPT": "",
           **environment, "PORT": str(port)}
    with tempfile.TemporaryFile() as log:
        launch = time.perf_counter()
        with subprocess.Popen(command, cwd=ROOT, env=env, stdout=log, stderr=subprocess.STDOUT) as process:
            try:
                for _ in range(1200):
                    if process.poll() is not None:
                        break
                    try:
                        if request(base, "/api/catalogo")[0] == 200:
                            yield base, process.pid, time.perf_counter() - launch
                            return
                    except (ConnectionRefusedError, ConnectionResetError):
                        pass
                    time.sleep(0.025)
                log.seek(0)
                raise RuntimeError(log.read().decode(errors="replace"))
            finally:
                if process.poll() is None:
                    process.terminate()
                    try:
                        process.wait(timeout=15)
                    except subprocess.TimeoutExpired:
                        process.kill()
                        process.wait()
