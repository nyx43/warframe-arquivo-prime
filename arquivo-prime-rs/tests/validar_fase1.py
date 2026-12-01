"""Valida paridade e persistência com Java e Rust reais e bancos temporários."""

import argparse
import json
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile

from contrato_http import check_crud, check_related, check_rust, compare_routes, json_call, request
from executar import ROOT, java_command, java_environment, local_dirs, server

PATH = "/api/inventario"
PART = "mag-prime:diagrama"
BROWSER_KEY = "arquivo-prime.inventario.v1"
LEGACY_KEY = "arquivo-prime.pecas-adquiridas.v1"


def api(base, method, path, status, data=None):
    return json_call(base, method, path, status, data)[1]


def validate_inventory(base, directory):
    catalog = api(base, "GET", "/api/catalogo", 200)
    assert PART in {part["id"] for item in catalog["itens"] for part in item.get("pecas", [])}
    original = {"formato": "arquivo-prime-inventario", "versao": 1,
                "pecas": {PART: 3, "peca-sem-correspondencia": 2},
                "itensConcluidos": ["mag-prime"],
                "reliquias": {"lith-m1": {"intacta": 2, "radiante": 1}}}
    raw = {BROWSER_KEY: json.dumps(original), LEGACY_KEY: json.dumps(["peca-legada"])}
    migrated = api(base, "POST", PATH + "/migrar-navegador", 200, raw)
    assert migrated["entrada"] == migrated["gravado"]
    assert migrated["nao_mapeados"] == 1, migrated
    assert migrated["entrada"]["soma_quantidades_pecas"] == 5
    assert migrated["entrada"]["soma_quantidades_reliquias"] == 3
    for _ in range(2):
        repeated = api(base, "POST", PATH + "/migrar-navegador", 200, raw)
        assert repeated["already_migrated"] and repeated["estado"] == migrated["estado"]
    folder = directory / "data/backups"
    [raw_backup] = folder.glob("pre-migracao-localstorage*.json")
    assert json.loads(raw_backup.read_bytes()) == raw
    [db_backup] = folder.glob("pre-migracao-*.sqlite")
    with sqlite3.connect(db_backup) as conn:
        assert conn.execute("SELECT count(*) FROM user_inventory").fetchone() == (0,)

    # Legado em outro perfil. A sobreposição preserva o maior estoque e não soma.
    old = {LEGACY_KEY: json.dumps([PART, PART, "legado-desconhecido"])}
    migrated2 = api(base, "POST", PATH + "/migrar-navegador", 200, old)
    assert migrated2["entrada"]["soma_quantidades_pecas"] == 2
    expected = migrated2["estado"]["inventario"]
    assert expected["pecas"][PART] == 3 and expected["pecas"]["legado-desconhecido"] == 1

    cfg = api(base, "PUT", "/api/config", 200, {"uiLang": "en", "theme": "light", "offline": True})
    api(base, "PUT", "/api/config", 400, {"theme": "invalid"})
    assert api(base, "GET", "/api/config", 200) == cfg
    api(base, "POST", "/api/catalogo/atualizar", 503, {})
    v2 = api(base, "GET", PATH + "/exportar?versao=2", 200)
    assert v2["dados"]["inventario"][f"part:{PART}"]["default"] == 3
    assert v2["dados"]["naoMapeados"]["pecas"]["legado-desconhecido"] == 1
    assert v2["dados"]["configuracoes"] == cfg
    v1 = api(base, "GET", PATH + "/exportar", 200)
    assert v1["pecas"] == expected["pecas"]
    api(base, "PUT", PATH, 400, {"revisao": 0, "inventario": {"pecas": {"__proto__": 1}}})
    api(base, "PUT", PATH, 400, {"revisao": 0, "inventario": {"pecas": {"p": 10000}}})
    api(base, "PUT", PATH, 409, {"revisao": 0, "inventario": expected})

    empty = {"formato": v1["formato"], "versao": 1}
    preview = api(base, "POST", PATH + "/importar", 200, {"inventario": empty})
    assert preview["novos"]["soma_quantidades_pecas"] == 0
    assert api(base, "GET", PATH, 200)["inventario"] == expected
    db_path = directory / "data/usuario.db"
    with sqlite3.connect(db_path) as conn:
        conn.execute("""CREATE TRIGGER fail_write BEFORE DELETE ON user_inventory
                        BEGIN SELECT RAISE(ABORT, 'falha de disco simulada'); END""")
    failure = request(base, PATH + "/importar", "POST", {"Content-Type": "application/json"},
                      json.dumps({"inventario": empty, "confirmar_revisao": preview["revisao"]}))
    assert failure[0] >= 400, failure
    with sqlite3.connect(db_path) as conn:
        conn.execute("DROP TRIGGER fail_write")
    assert api(base, "GET", PATH, 200)["inventario"] == expected

    changed = api(base, "POST", PATH + "/importar", 200,
                  {"inventario": empty, "confirmar_revisao": preview["revisao"]})
    assert changed["inventario"]["pecas"] == {}
    assert api(base, "POST", PATH + "/importar", 200,
               {"inventario": v2, "confirmar_revisao": changed["revisao"]})["inventario"] == expected
    with sqlite3.connect(db_path) as conn:
        assert conn.execute("SELECT count(*) FROM unmapped_archive").fetchone() == (2,)
        assert conn.execute("PRAGMA foreign_key_check").fetchall() == []
    return expected, cfg


def create_java_data(base):
    wf = api(base, "POST", "/api/warframes", 201, {"nome": "Importação Java"})
    relic = api(base, "POST", "/api/reliquias", 201, {"codigo": "Axi Importação"})
    piece = api(base, "POST", "/api/pecas", 201, {"nome": "Diagrama", "warframeId": wf["id"]})
    reward = api(base, "POST", "/api/recompensas", 201, {"pecaId": piece["id"],
                 "reliquiaId": relic["id"], "raridade": "INCOMUM", "chancePercentual": 11.11})
    return {name: obj for name, obj in zip(("warframes", "reliquias", "pecas", "recompensas"), (wf, relic, piece, reward))}


def validate_catalog_refresh(binary, root):
    root.mkdir()
    original = ROOT / "warframe-api/src/main/resources/catalogo/warframe.json"
    staged = root / "fonte.json"
    importer = root / "importador_fixture.py"
    importer.write_text(
        "from pathlib import Path\nimport shutil, sys\n"
        "shutil.copyfile(Path(__file__).with_name('fonte.json'), sys.argv[2])\n",
        encoding="utf-8",
    )
    env = {**local_dirs(root), "WARFRAME_CATALOGO_ARQUIVO": str(original),
           "WARFRAME_CATALOGO_SCRIPT": str(importer)}
    with server([binary], env) as (rust, _, _):
        before = request(rust, "/api/catalogo")[2]
        staged.write_bytes(b"{incompleto")
        api(rust, "POST", "/api/catalogo/atualizar", 502, {})
        assert request(rust, "/api/catalogo")[2] == before

        candidate = json.loads(before)
        candidate["versao"] = 999
        staged.write_text(json.dumps(candidate), encoding="utf-8")
        api(rust, "POST", "/api/catalogo/atualizar", 204, {})
        assert api(rust, "GET", "/api/catalogo", 200)["versao"] == 999
        api(rust, "PUT", "/api/config", 200, {"offline": True})
        api(rust, "POST", "/api/catalogo/atualizar", 503, {})
    with server([binary], env) as (rust, _, _):
        assert api(rust, "GET", "/api/catalogo", 200)["versao"] == 999


def run_cli(binary, env, *args, **options):
    return subprocess.run([str(binary), *map(str, args)], env={**os.environ, **env},
                          capture_output=True, text=True, **options)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("binario", type=Path)
    args = parser.parse_args()
    binary = args.binario.resolve()
    with tempfile.TemporaryDirectory() as directory:
        root = Path(directory)
        env = local_dirs(root)
        java_env = java_environment(root)
        with server(java_command(), java_env) as (java, _, _), server([binary], env) as (rust, _, _):
            compare_routes(java, rust)
            check_rust(rust)
            for resource in (("warframes", "nome", "Mag Prime", 100), ("reliquias", "codigo", "Lith M1", 40)):
                assert check_crud(java, *resource) == check_crud(rust, *resource)
            assert check_related(java) == check_related(rust)
            java_data = create_java_data(java)
            inventory, prefs = validate_inventory(rust, root)
            assert run_cli(binary, env, "backup").returncode != 0
        print("Paridade REST, migração repetida, importação, rollback e integridade aprovados.")
        backup = Path(run_cli(binary, env, "backup", check=True).stdout.strip())
        with server([binary], env) as (rust, _, _):
            current = api(rust, "GET", PATH, 200)
            assert current["inventario"] == inventory
            assert api(rust, "GET", "/api/config", 200) == prefs
            api(rust, "PUT", PATH, 200, {"revisao": current["revisao"], "inventario": {}})
        invalid = root / "invalido.sqlite"
        invalid.write_bytes(b"arquivo truncado")
        assert run_cli(binary, env, "restore", invalid).returncode != 0
        run_cli(binary, env, "restore", backup, check=True)
        for location, name in (("catalog", "catalogo.db"), ("cache", "cache.db")):
            with sqlite3.connect(root / location / name) as conn:
                assert conn.execute("PRAGMA user_version").fetchone() == (1,)
                assert conn.execute("PRAGMA integrity_check").fetchone() == ("ok",)
                if location == "catalog":
                    conn.execute("UPDATE catalog_snapshot SET payload=x'00'")
        # Restaura também quando a base em uso foi corrompida, preservando os bytes originais.
        damaged = b"cabecalho corrompido da base"
        (root / "data/usuario.db").write_bytes(damaged)
        run_cli(binary, env, "restore", backup, check=True)
        assert any(path.read_bytes() == damaged
                   for path in (root / "data/backups").glob("corrompido-*/usuario.db"))
        dump = root / "java-export.json"
        subprocess.run([sys.executable, str(ROOT / "arquivo-prime-rs/tools/exportar_java.py"), str(dump)],
                       env={**os.environ, **java_env}, check=True)
        report = run_cli(binary, env, "importar-java", dump, check=True)
        assert all(t["inseridos"] == 1 for t in json.loads(report.stdout)["cadastros"].values())
        repeated = run_cli(binary, env, "importar-java", dump, check=True)
        assert json.loads(repeated.stdout)["already_migrated"]
        bad_dump = json.loads(dump.read_bytes())
        bad_dump["warframes"].append({"id": 99, "nome": "deve reverter"})
        bad_dump["recompensas"][0]["chancePercentual"] = 20
        broken = root / "conflito.json"
        broken.write_text(json.dumps(bad_dump), encoding="utf-8")
        assert run_cli(binary, env, "importar-java", broken).returncode != 0
        with server([binary], env) as (rust, _, _):
            assert api(rust, "GET", PATH, 200)["inventario"] == inventory
            assert api(rust, "GET", "/api/config", 200) == prefs
            assert api(rust, "GET", "/api/catalogo", 200)["itens"]
            for name, row in java_data.items():
                assert api(rust, "GET", f"/api/{name}/{row['id']}", 200) == row
            api(rust, "GET", "/api/warframes/99", 404)
        upgrade = root / "upgrade"
        (upgrade / "data").mkdir(parents=True)
        with sqlite3.connect(upgrade / "data/usuario.db") as conn:
            sql = ROOT / "arquivo-prime-rs/crates/server/migrations/usuario/001_cadastros.sql"
            conn.executescript(sql.read_text() + "\nPRAGMA user_version=1;")
            conn.execute("INSERT INTO warframes_prime(nome) VALUES ('v1 preservada')")
        with server([binary], local_dirs(upgrade)) as (rust, _, _):
            assert api(rust, "GET", "/api/warframes/1", 200)["nome"] == "v1 preservada"
        assert len(list((upgrade / "data/backups").glob("pre-schema-*.sqlite"))) == 1
        print("Reinício, restauração, reconstrução do catálogo e importação Java aprovados.")
        validate_catalog_refresh(binary, root / "atualizacao")
        print("Atualização via staging, falha de importador e modo offline verificados com fixture.")


if __name__ == "__main__":
    main()
