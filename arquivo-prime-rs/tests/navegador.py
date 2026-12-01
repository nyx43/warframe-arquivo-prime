"""Valida o fluxo do inventário e o Mapa Beta em Chromium sem acesso a origens externas."""

import argparse
import json
import os
import shutil
from pathlib import Path
import tempfile

from playwright.sync_api import expect, sync_playwright

from executar import local_dirs, server

KEY = "arquivo-prime.inventario.v1"
PART = "mag-prime:diagrama"
PATH = "/api/inventario"


def validate_browser(binary, screenshots):
    with tempfile.TemporaryDirectory() as directory, server([binary], local_dirs(Path(directory))) as (base, _, _):
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(
                executable_path=os.getenv("CHROMIUM") or shutil.which("chromium"),
                args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
            )
            context = browser.new_context(viewport={"width": 1440, "height": 900})
            context.route("**/*", lambda route: route.continue_()
                          if route.request.url.startswith(base + "/") else route.abort())
            page = context.new_page()
            errors, dialogs = [], []
            page.on("pageerror", lambda error: errors.append(str(error)))

            def confirmation(dialog):
                dialogs.append(dialog.message)
                dialog.accept()

            page.on("dialog", confirmation)
            page.goto(base + "/")
            expect(page.locator("#catalog-grid .catalog-card").first).to_be_visible()
            stored = json.dumps({"formato": "arquivo-prime-inventario", "versao": 1, "pecas": {PART: 2}})
            page.evaluate("([key, raw]) => localStorage.setItem(key, raw)", [KEY, stored])
            page.goto(base + "/?warframe=mag-prime")
            qty = page.locator(f'[data-part-qty="{PART}"]').first
            expect(qty).to_have_value("2")
            assert len(dialogs) == 1 and "migrar" in dialogs[0]
            assert page.evaluate("(key) => localStorage.getItem(key)", KEY) == stored

            with page.expect_response(lambda response: response.url.endswith(PATH)
                                      and response.request.method == "PUT") as save:
                page.locator(f'[data-part-id="{PART}"][data-part-step="1"]').first.click()
            assert save.value.ok, save.value.text()
            page.reload()
            expect(qty).to_have_value("3")
            assert len(dialogs) == 1
            page.locator('#details [data-action="fechar"]').click()
            page.locator('[data-action="abrir-importacao"]:visible').first.click()
            page.get_by_role("button", name="Remover cópia antiga do navegador").click()
            assert len(dialogs) == 2 and "Remover" in dialogs[-1]
            assert page.evaluate("(key) => localStorage.getItem(key)", KEY) is None

            page.goto(base + "/?tela=mapa&reliquia=meso-k9")
            expect(page.locator("#catalog-title")).to_have_text("Mapa Estelar")
            page.goto(base + "/mapa-estelar-beta/")
            expect(page.locator("#planet-nodes .planet-link")).to_have_count(19)
            page.locator('#planet-nodes a[href="#terra"]').focus()
            page.keyboard.press("Enter")
            expect(page.locator("#map")).to_have_attribute("data-view", "planet")
            expect(page.locator("#mission-nodes .mission-link").first).to_be_visible()
            if screenshots:
                screenshots.mkdir(parents=True, exist_ok=True)
                page.screenshot(path=screenshots / "mapa-terra.png")
            page.set_viewport_size({"width": 390, "height": 844})
            page.goto(base + "/?tela=colecao")
            expect(page.locator("#catalog-title")).to_have_text("Minha coleção")
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            assert not errors, errors
            browser.close()
    print("Chromium offline: migração, edição, persistência, remoção confirmada e mapa verificados.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("binario", type=Path)
    parser.add_argument("--capturas", type=Path)
    args = parser.parse_args()
    validate_browser(args.binario.resolve(), args.capturas)
