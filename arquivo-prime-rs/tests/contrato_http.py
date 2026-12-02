"""Compara as rotas migradas com um Java usando o catálogo incluído."""

import argparse
import http.client
import json
from urllib.parse import urlsplit


def request(base, path, method="GET", headers=None, body=None):
    url = urlsplit(base)
    connection = http.client.HTTPConnection(url.netloc, timeout=10)
    try:
        connection.request(method, path, body, headers or {})
        response = connection.getresponse()
        return response.status, {name.lower(): value for name, value in response.headers.items()}, response.read()
    finally:
        connection.close()


def compare_routes(java, rust):
    routes = (
        ("/", "text/html"),
        ("/arquivo-prime.js", "text/javascript"),
        ("/api/catalogo", "application/json"),
        ("/mapa-estelar-beta/index.html", "text/html"),
        ("/mapa-estelar-beta/dados-reais.json", "application/json"),
    )
    for path, media_type in routes:
        legacy = request(java, path)
        current = request(rust, path)
        for status, headers, _ in (legacy, current):
            assert status == 200, (path, status)
            assert headers["content-type"].split(";")[0] == media_type, (path, headers)
        assert current[2] == legacy[2], path
        if path == "/api/catalogo":
            assert current[1]["cache-control"] == legacy[1]["cache-control"] == "no-cache"
            catalog = json.loads(current[2])
            assert catalog["itens"] and catalog["reliquias"]

    for base in (java, rust):
        status, headers, body = request(
            base, "/api/catalogo/atualizar", "POST", {"Content-Type": "application/json"}, "{}"
        )
        assert status == 503, (base, status)
        assert headers["content-type"].split(";")[0] == "application/problem+json"
        if base == java:
            legacy_problem = json.loads(body)
        else:
            assert json.loads(body) == legacy_problem


def check_crud(base, endpoint, field, value, limit):
    path = f"/api/{endpoint}"

    def call(method, target, expected, data=None):
        headers = {"Content-Type": "application/json"} if data is not None else None
        body = json.dumps(data) if data is not None else None
        status, response_headers, payload = request(base, target, method, headers, body)
        assert status == expected, (base, method, target, status, payload)
        if status >= 400:
            assert response_headers["content-type"].split(";")[0] == "application/problem+json"
        return response_headers, json.loads(payload) if payload else None

    assert call("GET", path, 200)[1] == []
    invalid = [
        call("POST", path, 400, {})[1],
        call("POST", path, 400, {field: "   "})[1],
        call("POST", path, 400, {field: "x" * (limit + 1)})[1],
    ]
    headers, created = call("POST", path, 201, {field: f"  {value}  "})
    target = f"{path}/{created['id']}"
    assert headers["location"] == target
    assert created == {"id": created["id"], field: value}
    assert call("GET", path, 200)[1] == [created]
    assert call("GET", target, 200)[1] == created

    _, second = call("POST", path, 201, {field: f"{value} 2"})
    assert call("GET", path, 200)[1] == [created, second]
    conflict = call("POST", path, 409, {field: value})[1]
    update_conflict = call("PUT", target, 409, {field: second[field]})[1]
    assert call("GET", target, 200)[1] == created
    updated = {**created, field: f"{value} revisado"}
    assert call("PUT", target, 200, {field: f" {updated[field]} "})[1] == updated
    assert call("GET", target, 200)[1] == updated
    assert call("DELETE", target, 204)[1] is None
    not_found = call("GET", target, 404)[1]
    assert call("DELETE", target, 404)[1] == not_found
    assert call("PUT", target, 404, {field: value})[1] == not_found
    assert call("DELETE", f"{path}/{second['id']}", 204)[1] is None
    assert call("GET", path, 200)[1] == []

    # Os bancos podem gerar IDs diferentes ao repetir o teste.
    assert not_found["instance"] == target
    not_found["instance"] = path
    assert update_conflict["instance"] == target
    update_conflict["instance"] = path
    not_found["detail"] = not_found["detail"].replace(f"ID {created['id']} ", "ID ")
    return invalid, conflict, update_conflict, not_found


def check_related(base):
    def call(method, path, expected, body=None):
        return json_call(base, method, path, expected, body)[1]

    warframe = call("POST", "/api/warframes", 201, {"nome": "Valkyr Prime"})
    relic1 = call("POST", "/api/reliquias", 201, {"codigo": "Meso V3"})
    relic2 = call("POST", "/api/reliquias", 201, {"codigo": "Axi V9"})
    wf, r1, r2 = warframe["id"], relic1["id"], relic2["id"]
    errors = [
        call("POST", "/api/pecas", 400, {}),
        call("POST", "/api/pecas", 404, {"nome": "Sistemas", "warframeId": 999999}),
        call("POST", "/api/recompensas", 400, {}),
    ]
    part = {"nome": "Diagrama de Sistemas", "warframeId": wf}
    created = call("POST", "/api/pecas", 201, part)
    part_id = created["id"]
    part_path = f"/api/pecas/{part_id}"
    assert created == {"id": part_id, **part, "warframeNome": warframe["nome"]}
    assert call("GET", part_path, 200) == created
    assert call("GET", f"/api/pecas?warframeId={wf}", 200) == [created]
    assert call("GET", "/api/pecas?warframeId=999999", 200) == []
    errors.append(call("POST", "/api/pecas", 409, part))
    reward = {"pecaId": part_id, "reliquiaId": r1, "raridade": "RARA", "chancePercentual": 2}
    rare = call("POST", "/api/recompensas", 201, reward)
    better = call("POST", "/api/recompensas", 201, {**reward, "reliquiaId": r2, "raridade": "INCOMUM", "chancePercentual": 11})
    assert rare == {"id": rare["id"], **reward, "pecaNome": part["nome"], "reliquiaCodigo": relic1["codigo"]}
    assert better["reliquiaCodigo"] == relic2["codigo"]
    assert call("GET", f"/api/recompensas?pecaId={part_id}", 200) == [better, rare]
    assert call("GET", "/api/recompensas?pecaId=999999", 200) == []
    assert call("GET", "/api/recompensas", 200) == [better, rare]
    for chance in (0, 101, 1.234):
        errors.append(call("POST", "/api/recompensas", 400, {**reward, "chancePercentual": chance}))
    errors.append(call("POST", "/api/recompensas", 404, {**reward, "reliquiaId": 999999}))
    errors.append(call("POST", "/api/recompensas", 409, reward))
    for path in (f"/api/warframes/{wf}", f"/api/reliquias/{r1}", part_path):
        conflict = call("DELETE", path, 409)
        assert conflict["instance"] == path
        conflict["instance"] = path.rsplit("/", 1)[0]
        errors.append(conflict)

    renamed = call("PUT", part_path, 200, {**part, "nome": "Sistemas"})
    assert renamed["nome"] == "Sistemas"
    reward_path = f"/api/recompensas/{rare['id']}"
    updated = call("PUT", reward_path, 200, {**reward, "chancePercentual": 25.33})
    assert updated["chancePercentual"] == 25.33
    assert updated["pecaNome"] == renamed["nome"]
    assert call("GET", reward_path, 200) == updated
    for path in (reward_path, f"/api/recompensas/{better['id']}", part_path,
                 f"/api/reliquias/{r1}", f"/api/reliquias/{r2}", f"/api/warframes/{wf}"):
        call("DELETE", path, 204)
        call("GET", path, 404)
    return errors


def json_call(base, method, path, expected, data=None):
    headers = {"Content-Type": "application/json"} if data is not None else None
    body = json.dumps(data) if data is not None else None
    status, response_headers, payload = request(base, path, method, headers, body)
    assert status == expected, (base, method, path, status, payload)
    if status >= 400:
        assert response_headers["content-type"].split(";")[0] == "application/problem+json", response_headers
    return response_headers, json.loads(payload) if payload else None


def check_rust(rust):
    status, headers, _ = request(rust, "/mapa-estelar-beta")
    assert (status, headers["location"]) == (308, "/mapa-estelar-beta/")
    assert request(rust, "/mapa-estelar-beta/")[2] == request(rust, "/mapa-estelar-beta/index.html")[2]
    assert request(rust, "/api/catalogo", "HEAD")[2] == b""
    assert request(rust, "/api/inexistente")[0] == 404
    assert request(rust, "/", headers={"Host": "externo.invalid"})[0] == 403
    for headers in (
        {"Origin": "http://externo.invalid"},
        {"Sec-Fetch-Site": "cross-site"},
    ):
        assert request(rust, "/api/catalogo/atualizar", "POST", headers)[0] == 403


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("java")
    parser.add_argument("rust")
    parser.add_argument("--crud", action="store_true", help="valida CRUD em bancos de teste vazios")
    args = parser.parse_args()
    compare_routes(args.java, args.rust)
    check_rust(args.rust)
    print("Contratos de leitura, catálogo offline e proteção local verificados.")
    if args.crud:
        for resource in (("warframes", "nome", "Mag Prime", 100), ("reliquias", "codigo", "Lith M1", 40)):
            legacy = check_crud(args.java, *resource)
            current = check_crud(args.rust, *resource)
            assert current == legacy, (resource[0], current, legacy)
        legacy = check_related(args.java)
        current = check_related(args.rust)
        assert current == legacy, (current, legacy)
        print("CRUD dos quatro recursos, relações, filtros e erros verificados contra Java.")
