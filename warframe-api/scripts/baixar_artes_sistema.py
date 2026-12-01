#!/usr/bin/env python3
"""Baixa e otimiza artes oficiais do Warframe (planetas e ícones) para uso offline."""

from __future__ import annotations

import io
import json
from pathlib import Path
import urllib.request
from PIL import Image

EXPORT_BASE = "https://content.warframe.com/PublicExport"
INDEX_URL = "https://origin.warframe.com/PublicExport/index_en.txt.lzma"

ROOT = Path(__file__).resolve().parents[1]
ART_DIR = ROOT / "src/main/resources/static/art"
PLANETS_DIR = ART_DIR / "planetas"
ICONS_DIR = ART_DIR / "icones"

PLANET_SPECS = {
    "mercurio": ("MercuryTrophyBronze.png", "sphere"),
    "venus": ("VenusTrophyBronze.png", "sphere"),
    "terra": ("EarthTrophyBronze.png", "sphere"),
    "lua": ("LuaTrophyBronze.png", "sphere"),
    "marte": ("MarsTrophyBronze.png", "sphere"),
    "phobos": ("PhobosTrophyBronze.png", "sphere"),
    "deimos": ("DeimosTrophyBronze.png", "sphere"),
    "ceres": ("CeresTrophyBronze.png", "sphere"),
    "jupiter": ("JupiterTrophyBronze.png", "sphere"),
    "europa": ("EuropaTrophyBronze.png", "sphere"),
    "saturno": ("SaturnTrophyBronze.png", "sphere"),
    "urano": ("UranusTrophyBronze.png", "sphere"),
    "netuno": ("NeptuneTrophyBronze.png", "sphere"),
    "plutao": ("PlutoTrophyBronze.png", "sphere"),
    "sedna": ("SednaTrophyBronze.png", "sphere"),
    "eris": ("ErisTrophyBronze.png", "sphere"),
    "void": ("VoidTrophyBronze.png", "keep_top"),
    "kuva-fortress": ("KuvaFortressTrophyBronze.png", "keep_top"),
    "zariman": ("ZarimanTrophyBronze.png", "keep_top"),
    "hollvania": ("1999TrophyBronze.png", "keep_top"),
    "duviri": ("DuviriTrophyBronze.png", "keep_top"),
    "proxima-do-veu": ("DeepSpaceTrophyBronze.png", "keep_top"),
    "santuario": ("DerelictTrophyBronze.png", "keep_top"),
}

ICON_SPECS = {
    "aya": "/Lotus/Interface/Icons/StoreIcons/Currency/Aya.png",
    "ducat": "/Lotus/Interface/Icons/StoreIcons/Currency/Ducat.png",
    "neuropticos": "/Lotus/Interface/Icons/StoreIcons/Resources/CraftingComponents/GenericWarframePrimeHelmet.png",
    "chassi": "/Lotus/Interface/Icons/StoreIcons/Resources/CraftingComponents/GenericWarframePrimeChassis.png",
    "sistemas": "/Lotus/Interface/Icons/StoreIcons/Resources/CraftingComponents/GenericComponentPrimePlug.png",
    "peca-arma": "/Lotus/Interface/Icons/StoreIcons/Resources/CraftingComponents/GenericComponentPrimeLatch.png",
    "diagrama": "/Lotus/Interface/Icons/StoreIcons/Resources/CraftingComponents/GenericComponent.png",
    "baro": "/Lotus/Interface/Icons/Player/BaroKiteerAvatar.png",
}


def fetch_bytes(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "ArquivoPrime/1.0"})
    with urllib.request.urlopen(req, timeout=20) as resp:
        return resp.read()


def resolve_manifest_map() -> dict[str, str]:
    import lzma

    raw_index = lzma.decompress(fetch_bytes(INDEX_URL)).decode("utf-8", errors="replace")
    manifest_entry = next(
        line.strip() for line in raw_index.splitlines() if line.startswith("ExportManifest.json")
    )
    manifest_data = json.loads(
        fetch_bytes(f"{EXPORT_BASE}/Manifest/{manifest_entry}").decode("utf-8", errors="replace")
    )
    by_suffix: dict[str, str] = {}
    for item in manifest_data.get("Manifest", []):
        loc = item.get("textureLocation", "")
        if not loc:
            continue
        base_path = loc.split("!", 1)[0]
        by_suffix[base_path] = loc
        by_suffix[base_path.rsplit("/", 1)[-1]] = loc
    return by_suffix


def remove_pedestal(img: Image.Image, mode: str) -> Image.Image:
    rgba = img.convert("RGBA")
    w, h = rgba.size
    alpha = rgba.getchannel("A")

    # Calcula quantos pixels não transparentes existem em cada linha y
    row_counts = []
    px = alpha.load()
    for y in range(h):
        count = sum(1 for x in range(w) if px[x, y] > 24)
        row_counts.append(count)

    # Detecta vão transparente entre o planeta (parte superior) e o pedestal (parte inferior)
    cut_y = None
    if mode == "sphere":
        # Procura linha com praticamente zero pixels entre 45% e 80% da altura
        for y in range(int(h * 0.48), int(h * 0.82)):
            if row_counts[y] <= max(3, int(w * 0.01)):
                # Confirma que havia objeto acima e há pedestal abaixo
                has_above = any(row_counts[yy] > int(w * 0.1) for yy in range(int(h * 0.15), y))
                has_below = any(row_counts[yy] > int(w * 0.05) for yy in range(y + 1, int(h * 0.96)))
                if has_above and has_below:
                    cut_y = y
                    break

    if cut_y is None:
        # Para objetos sem vão completo (ex. Void, Saturno com anéis ou modelos acoplados),
        # corta abaixo da cintura do objeto onde o pedestal começa (~74% da altura)
        cut_y = int(h * (0.72 if mode == "sphere" else 0.74))

    cropped = rgba.crop((0, 0, w, cut_y))
    bbox = cropped.getbbox()
    if bbox:
        cropped = cropped.crop(bbox)
    return cropped


def save_square_webp(img: Image.Image, target_path: Path, size: int) -> None:
    rgba = img.convert("RGBA")
    bbox = rgba.getbbox()
    if bbox:
        rgba = rgba.crop(bbox)
    rgba.thumbnail((size, size), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    offset = ((size - rgba.width) // 2, (size - rgba.height) // 2)
    canvas.paste(rgba, offset, rgba)
    canvas.save(target_path, format="WEBP", quality=88, method=6)


def main() -> None:
    PLANETS_DIR.mkdir(parents=True, exist_ok=True)
    ICONS_DIR.mkdir(parents=True, exist_ok=True)

    manifest = resolve_manifest_map()

    for slug, (filename, mode) in PLANET_SPECS.items():
        loc = manifest.get(filename)
        if not loc:
            raise RuntimeError(f"Textura não encontrada no manifesto: {filename}")
        raw = fetch_bytes(f"{EXPORT_BASE}{loc}")
        cleaned = remove_pedestal(Image.open(io.BytesIO(raw)), mode)
        save_square_webp(cleaned, PLANETS_DIR / f"{slug}.webp", 192)
        print(f"Planeta salvo: {slug}.webp")

    for slug, tex_path in ICON_SPECS.items():
        loc = manifest.get(tex_path)
        if not loc:
            raise RuntimeError(f"Ícone não encontrado no manifesto: {tex_path}")
        raw = fetch_bytes(f"{EXPORT_BASE}{loc}")
        save_square_webp(Image.open(io.BytesIO(raw)), ICONS_DIR / f"{slug}.webp", 72)
        print(f"Ícone salvo: {slug}.webp")


if __name__ == "__main__":
    main()
