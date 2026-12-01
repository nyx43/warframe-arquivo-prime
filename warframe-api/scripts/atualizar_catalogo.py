#!/usr/bin/env python3
"""Monta o catálogo a partir das tabelas e das exportações da Digital Extremes."""

import argparse
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from io import BytesIO
import json
import lzma
from pathlib import Path
import re
import tempfile
import unicodedata
from urllib.parse import urlparse
from urllib.request import Request, urlopen

from bs4 import BeautifulSoup
from PIL import Image

PROJECT = Path(__file__).resolve().parents[1]
RESOURCES = PROJECT / "src/main/resources"
EXPORT = "https://content.warframe.com/PublicExport"
URLS = {
    "drops.html": "https://www.warframe.com/droptables",
    "warframes-pt.html": "https://www.warframe.com/pt-br/game/warframes",
    "worldstate.json": "https://api.warframe.com/cdn/worldState.php",
    "resurgence.html": "https://www.warframe.com/en/prime-resurgence",
    "index-en.lzma": EXPORT + "/index_en.txt.lzma",
}
MANIFESTS = (
    "ExportWarframes_en", "ExportWeapons_en", "ExportSentinels_en", "ExportResources_en",
    "ExportRelicArcane_en", "ExportRecipes_en", "ExportManifest",
)
REFINEMENTS = {"Intact": 0, "Exceptional": 1, "Flawless": 2, "Radiant": 3}
PARTS = {
    "Blueprint": ("diagrama", "Diagrama principal"),
    "Neuroptics Blueprint": ("neuropticos", "Neurópticos"),
    "Chassis Blueprint": ("chassi", "Chassi"),
    "Systems Blueprint": ("sistemas", "Sistemas"),
}
RARITIES = {"COMMON": "comum", "UNCOMMON": "incomum", "RARE": "rara"}
WEAPON_CATEGORIES = {
    "LongGuns": "Primárias", "Pistols": "Secundárias", "Melee": "Corpo a corpo",
    "SpaceGuns": "Archguns", "SpaceMelee": "Archmelee",
    "SentinelWeapons": "Robóticas", "SpecialItems": "Exaltadas e de habilidade",
}
PET_CATEGORIES = {"Sentinels": "Sentinelas", "KubrowPets": "Feras", "SpecialItems": "Vinculados ao Warframe"}
ART_FOLDERS = {"warframe": "warframes", "arma": "armas", "companheiro": "companheiros"}
ROBOTIC_TIES = {
    "burst-laser-prime": "shade-prime", "deconstructor-prime": "helios-prime",
    "deth-machine-rifle-prime": "dethcube-prime", "prime-laser-rifle": "wyrm-prime",
    "sweeper-prime": "carrier-prime", "verglas-prime": "nautilus-prime",
}
PART_NAMES = {
    "barrel": "Cano", "blade": "Lâmina", "blades": "Lâminas", "boot": "Bota",
    "buckle": "Fivela", "band": "Tira", "carapace": "Carapaça", "cerebrum": "Cérebro",
    "receiver": "Receptor", "stock": "Coronha", "systems": "Sistemas", "handle": "Cabo",
    "grip": "Empunhadura", "guard": "Guarda", "hilt": "Punho", "disc": "Disco",
    "string": "Corda", "upper limb": "Braço superior", "lower limb": "Braço inferior",
    "ornament": "Ornamento", "link": "Conector", "pouch": "Bolsa", "stars": "Estrelas",
    "gauntlet": "Manopla", "head": "Cabeça", "plate": "Placa", "shield": "Escudo",
}
MISSION_TYPES = {
    "Capture": "Captura", "Disruption": "Interrupção", "Defense": "Defesa",
    "Mobile Defense": "Defesa Móvel", "Survival": "Sobrevivência",
    "Exterminate": "Extermínio", "Interception": "Interceptação",
    "Spy": "Espionagem", "Excavation": "Escavação", "Sabotage": "Sabotagem",
    "Rescue": "Resgate", "Skirmish": "Escaramuça", "Volatile": "Volátil",
    "Orphix": "Orphix", "Assassination": "Assassinato", "Rush": "Investida",
    "Mirror Defense": "Defesa Espelhada", "Alchemy": "Alquimia",
    "Ascension": "Ascensão", "Void Cascade": "Cascata do Void",
    "Void Flood": "Inundação do Void", "Void Armageddon": "Armagedom do Void",
    "Defection": "Deserção", "Sanctuary Onslaught": "Massacre no Santuário",
    "Elite Sanctuary Onslaught": "Massacre no Santuário de Elite",
    "Railjack": "Railjack", "Pursuit": "Perseguição", "Caches": "Caches",
}
PLANETS = {
    "Mercury": "Mercúrio", "Earth": "Terra", "Mars": "Marte",
    "Jupiter": "Júpiter", "Saturn": "Saturno", "Neptune": "Netuno",
    "Pluto": "Plutão", "Sedna": "Sedna", "Uranus": "Urano",
    "Veil Proxima": "Próxima do Véu", "Earth Proxima": "Próxima da Terra",
    "Venus Proxima": "Próxima de Vênus", "Saturn Proxima": "Próxima de Saturno",
    "Neptune Proxima": "Próxima de Netuno", "Pluto Proxima": "Próxima de Plutão",
}
CONTRACTS = {
    "cetusRewards": "Cetus", "solarisRewards": "Orb Vallis",
    "deimosRewards": "Cambion Drift", "zarimanRewards": "Zariman",
    "entratiLabRewards": "Laboratórios de Albrecht", "hexRewards": "Höllvania",
}
OPEN_WORLD = {
    "CetusSyndicate": "Cetus", "SolarisSyndicate": "Orb Vallis",
    "EntratiSyndicate": "Cambion Drift",
}
DYNAMIC = {"Elite Sanctuary Onslaught", "Sanctuary Onslaught", "Arbitrations"}
RELIC_TITLE = re.compile(r"^(.+) Relic(?: \((Intact|Exceptional|Flawless|Radiant)\))?$", re.I)
PERCENT = re.compile(r"(\d+(?:\.\d+)?)\s*%")
ASSET_HOSTS = {
    "content.warframe.com", "www-static.warframe.com",
    "warframe-web-assets.nyc3.cdn.digitaloceanspaces.com",
}


def download(url):
    request = Request(url, headers={"User-Agent": "WarframeCatalogo/1.0"})
    with urlopen(request, timeout=35) as response:
        return response.read()


def fetch_sources(cache):
    def save(entry):
        filename, url = entry
        (cache / filename).write_bytes(download(url))

    with ThreadPoolExecutor(max_workers=6) as pool:
        list(pool.map(save, URLS.items()))
    index = lzma.decompress((cache / "index-en.lzma").read_bytes()).decode()
    entries = dict((line.split("!")[0], EXPORT + "/Manifest/" + line)
                   for line in index.splitlines() if line.startswith(MANIFESTS))
    if len(entries) != len(MANIFESTS):
        raise ValueError("O índice oficial não contém todas as exportações esperadas.")
    with ThreadPoolExecutor(max_workers=5) as pool:
        list(pool.map(save, entries.items()))


def normalized_path(value):
    return value.replace("/Lotus/StoreItems/", "/Lotus/", 1)


def slug(value):
    normalized = unicodedata.normalize("NFKD", value)
    normalized = normalized.encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", normalized).strip("-")


def file_json(cache, name, key=None):
    data = json.loads((cache / name).read_text(encoding="utf-8-sig"))
    return data[key] if key else data


def parse_html(cache, name):
    return BeautifulSoup((cache / name).read_bytes(), "lxml")


def text(tag):
    return " ".join(tag.stripped_strings).strip()


def texture_url(path):
    return EXPORT + path if path and path.startswith("/Lotus/") else None


def get_items(roster, warframes, textures):
    website = {}
    for tile in roster.select("a.WarframeListTile[data-id][data-type]"):
        if tile["data-type"] == "proto":
            continue
        name = tile["data-id"]
        if name == "Sirius e Órion":
            name = "Sirius & Orion"
        website[name] = tile

    items = {}
    for row in warframes:
        if row.get("productCategory") != "Suits":
            continue
        original_name = row["name"]
        if not original_name.endswith(" Prime"):
            continue
        tile = website.get(original_name)
        key = slug(original_name)
        image = texture_url(textures.get(row["uniqueName"]))
        name = original_name
        roles = []
        official_url = URLS["warframes-pt.html"]
        if tile:
            image = tile.select_one(".WarframeListTile-image").get("src") or image
            name = tile["data-id"]
            roles = [img["alt"] for img in tile.select(".WarframeListTile-roleIcon[alt]")]
            official_url = tile["href"]

        item = {
            "id": key, "nome": name, "tipo": "warframe", "variante": "prime",
            "imagem": image, "url": official_url, "funcoes": roles,
            "fonteId": row["uniqueName"],
        }
        if original_name == "Excalibur Prime":
            item["exclusividade"] = "Fundadores"
        items[key] = item

    unmatched = set(website) - {r["name"] for r in warframes if r.get("productCategory") == "Suits"}
    if unmatched:
        raise ValueError("O catálogo e a exportação oficial divergem em: " + ", ".join(sorted(unmatched)))
    return items


def get_components(items, recipes):
    results = defaultdict(list)
    for recipe in recipes:
        results[recipe["resultType"]].append(recipe)
    by_label = {}
    by_recipe = {}
    for item in items.values():
        if item["variante"] != "prime" or item.get("exclusividade"):
            continue

        crafting = next((r for r in results[item["fonteId"]] if "WarframeRecipes" in r["uniqueName"]), None)
        if crafting is None:
            raise ValueError(f"Receita Prime ausente no Public Export: {item['nome']}")
        part_recipes = {"diagrama": crafting}
        for ingredient in crafting["ingredients"]:
            for component in results[ingredient["ItemType"]]:
                for ending, component_type in (("HelmetBlueprint", "neuropticos"),
                                               ("ChassisBlueprint", "chassi"),
                                               ("SystemsBlueprint", "sistemas")):
                    if component["uniqueName"].endswith(ending):
                        part_recipes[component_type] = component

        item["pecas"] = []
        for suffix, (part_type, part_label) in PARTS.items():
            part = {"id": f"{item['id']}:{part_type}", "nome": part_label}
            item["pecas"].append(part)
            ref = (item["id"], part["id"])
            by_label[f"{item['nome']} {suffix}".casefold()] = ref
            if part_type in part_recipes:
                by_recipe[normalized_path(part_recipes[part_type]["uniqueName"])] = ref
    return by_label, by_recipe


def equipment_items(items, weapons, pets, resources, recipes, exported, textures, by_label, by_recipe):
    reward_paths = {normalized_path(reward["rewardName"]) for relic in exported
                    for reward in relic.get("relicRewards", [])}
    resource_names = {normalized_path(row["uniqueName"]): row["name"] for row in resources}
    crafting_for = defaultdict(list)
    frames_by_family = {item["fonteId"].split("/")[3]: item["id"] for item in items.values()}
    for recipe in recipes:
        crafting_for[normalized_path(recipe["resultType"])].append(recipe)

    pet_names = {row["name"] for row in pets}
    candidates = [(row, "arma") for row in weapons if row["name"] not in pet_names]
    candidates.extend((row, "companheiro") for row in pets)
    collar_path = "/Lotus/Types/Recipes/Kubrow/Collars/PrimeKubrowCollarABlueprint"
    collar_recipe = next(recipe for recipe in recipes if recipe["uniqueName"] == collar_path)
    candidates.append(({"name": "Kavasa Prime Kubrow Collar", "uniqueName": collar_recipe["resultType"],
                        "productCategory": "KubrowCollar"}, "companheiro"))
    catalog_paths = {normalized_path(row["uniqueName"]): slug(row["name"]) for row, _ in candidates}

    for raw, kind in candidates:
        name, path = raw["name"], normalized_path(raw["uniqueName"])
        identifier = slug(name)
        prime = "Prime" in name.split()
        category = (WEAPON_CATEGORIES if kind == "arma" else PET_CATEGORIES).get(raw.get("productCategory"))
        is_collar = identifier == "kavasa-prime-kubrow-collar"
        if is_collar:
            category = "Acessório para Kubrow"
        possible_recipes = crafting_for[path]
        recipe = next((row for row in possible_recipes if normalized_path(row["uniqueName"]) in reward_paths),
                      possible_recipes[0] if possible_recipes else None)
        if not category or not (prime or path in reward_paths or
                                (recipe and normalized_path(recipe["uniqueName"]) in reward_paths)):
            continue

        asset = textures.get(path) or (textures.get(collar_path) if is_collar else None)
        item = {"id": identifier, "nome": name, "fonteId": path, "tipo": kind,
                "categoria": category, "variante": "prime" if prime else "reliquia", "pecas": [],
                "imagem": texture_url(asset)}
        if identifier in ("lato-prime", "skana-prime"):
            item["exclusividade"] = "Fundadores"
        elif identifier in ROBOTIC_TIES:
            item["vinculadoA"] = ROBOTIC_TIES[identifier]
        elif category == "Exaltadas e de habilidade" or identifier == "venari-prime":
            item["vinculadoA"] = frames_by_family.get(path.split("/")[3])
        elif identifier in ("galariak-prime", "sagek-prime"):
            item["obtencao"] = {"tipo": "missao", "texto": "Perita Rebellion ou troca por Maphica com Roathe, em La Cathédrale.",
                                 "url": "https://www.warframe.com/en/patch-notes/pc/41-0-0"}
        elif identifier == "gotva-prime":
            item["obtencao"] = {"tipo": "baro", "texto": "Oferta rotativa de Baro Ki’Teer.",
                                 "url": "https://www.warframe.com/en/news/173"}
        elif identifier == "war-prime":
            item["obtencao"] = {"tipo": "especial", "texto": "Desbloqueio especial após Jade Shadows: Constellations.",
                                 "url": "https://www.warframe.com/en/patch-notes/pc/43-0-0"}

        part_paths = []
        if recipe and normalized_path(recipe["uniqueName"]) in reward_paths:
            main_label = "Kavasa Prime Kubrow Collar Blueprint" if is_collar else f"{name} Blueprint"
            part_paths.append((normalized_path(recipe["uniqueName"]), main_label, "Diagrama principal", 1))
        elif path in reward_paths:
            part_paths.append((path, name, "Item completo", 1))

        requirements = defaultdict(int)
        for ingredient in (recipe["ingredients"] if recipe else []):
            component = normalized_path(ingredient["ItemType"])
            label = resource_names.get(component)
            if component in reward_paths and label:
                suffix = re.sub(rf"^(?:{re.escape(name)}|Kavasa Prime)\s+", "", label, flags=re.I)
                part_paths.append((component, label, PART_NAMES.get(suffix.casefold(), suffix), ingredient["ItemCount"]))
            elif part_paths and component in catalog_paths and catalog_paths[component] != identifier:
                requirements[catalog_paths[component]] += ingredient["ItemCount"]

        if requirements:
            item["requisitos"] = [{"id": required, "quantidade": count} for required, count in requirements.items()]

        for component, label, part_name, quantity in part_paths:
            part_id = f"{identifier}:{slug(part_name)}"
            item["pecas"].append({"id": part_id, "nome": part_name, "quantidade": quantity})
            by_label[label.casefold()] = (identifier, part_id)
            by_recipe[component] = (identifier, part_id)
        items[identifier] = item


def table(soup, section):
    heading = soup.find(id=section)
    if not heading:
        raise ValueError(f"Seção ausente na tabela oficial: {section}")
    return heading.find_next_sibling("table")


def chance(label):
    match = PERCENT.search(label)
    return float(match[1]) if match else None


def rarity(value, table_label, era):
    if era not in ("Requiem",):
        known_slots = {25.33: "comum", 11.0: "incomum", 2.0: "rara"}
        if value in known_slots:
            return known_slots[value]
    label = table_label.partition(" (")[0].strip()
    return {
        "Common": "comum", "Uncommon": "incomum", "Rare": "rara",
        "Very Common": "muito comum", "Legendary": "lendária",
    }.get(label, label.lower())


def get_relics(soup, exported, textures, by_label, by_recipe):
    relics = {}
    drop_maps = defaultdict(dict)
    for row in exported:
        if not row.get("relicRewards"):
            continue
        match = RELIC_TITLE.fullmatch(row["name"])
        if not match:
            continue
        name, key = match[1], slug(match[1])
        asset = texture_url(textures.get(row["uniqueName"]))
        relic = relics.setdefault(key, {
            "id": key, "nome": name, "era": name.split()[0],
            "imagem": asset, "recompensas": [], "fontes": [],
        })
        is_intact = row["uniqueName"].endswith("Bronze") or row["name"].startswith("Requiem ")
        if not is_intact:
            continue
        relic["imagem"] = asset or relic["imagem"]
        for reward in row["relicRewards"]:
            match_part = by_recipe.get(normalized_path(reward["rewardName"]))
            if match_part:
                drop_maps[key][match_part[1]] = RARITIES.get(reward["rarity"])

    slots = defaultdict(dict)
    level, current = 0, None
    for row in table(soup, "relicRewards").select("tr"):
        heading = row.find("th", recursive=False)
        if heading:
            heading_match = RELIC_TITLE.fullmatch(text(heading))
            current = slug(heading_match[1]) if heading_match else None
            level = REFINEMENTS.get(heading_match[2], 0) if heading_match else 0
            if current and current not in relics:
                name = heading_match[1]
                relics[current] = {"id": current, "nome": name, "era": name.split()[0],
                                   "imagem": None, "recompensas": [], "fontes": []}
            continue
        cols = row.find_all("td", recursive=False)
        if len(cols) < 2 or not current:
            continue
        name, raw = text(cols[0]), text(cols[1])
        value = chance(raw)
        if value is None or not name:
            continue
        slot = slots[current].setdefault(name, {"nome": name, "chances": [None] * 4})
        slot["chances"][level] = value
        if level == 0:
            ref = by_label.get(name.casefold())
            if ref:
                slot["itemId"], slot["pecaId"] = ref
            official = drop_maps[current].get(slot.get("pecaId"))
            slot["raridade"] = official or rarity(value, raw, relics[current]["era"])

    for key, relic in relics.items():
        relic["recompensas"] = list(slots[key].values())
    return relics


def mission_name(value):
    match = re.fullmatch(r"([^/]+)/(.+?)\s*\((.+)\)", value)
    if match:
        world, node, mission = match.groups()
        mode = MISSION_TYPES.get(mission, mission)
        if mission == "Caches" and "Proxima" in world:
            mode = "Caches do Railjack"
        return node, PLANETS.get(world, world), mode, mission
    return value, None, MISSION_TYPES.get(value), value


def bounty_pools(actual):
    pools = {}
    queried = actual["Time"]
    for syndicate in actual.get("SyndicateMissions", []):
        area = OPEN_WORLD.get(syndicate["Tag"])
        if not area:
            continue
        expires = world_time(syndicate["Expiry"])
        if not world_time(syndicate["Activation"]) <= queried < expires:
            continue
        for job in syndicate.get("Jobs", []):
            reward_table = job.get("rewards", "")
            rotation = re.search(r"Table([A-Z])Rewards$", reward_table)
            if rotation and "VaultBounty" not in reward_table:
                key = area, job["minEnemyLevel"], job["maxEnemyLevel"], "Narmer" in reward_table
                pools[key] = (rotation[1], iso(expires))
    return pools


def get_acquisition(soup, relics, actual):
    sections = ("missionRewards", *CONTRACTS, "transientRewards", "sortieRewards", "keyRewards", "relicByAvatar")
    missions = defaultdict(dict)
    pools = bounty_pools(actual)
    for section in sections:
        name, rotation, stage, base_chance = None, None, None, None
        for row in table(soup, section).select("tr"):
            headings = [text(col) for col in row.find_all("th", recursive=False)]
            if headings:
                raw = headings[0]
                rotation_match = re.match(r"Rotation ([A-Z])\b", raw)
                if rotation_match:
                    rotation, stage = rotation_match[1], None
                elif re.match(r"(?:Final )?Stage\b", raw, re.I):
                    stage = raw
                elif raw:
                    name, rotation, stage = raw, None, None
                    base_chance = chance(headings[-1]) if section == "relicByAvatar" else None
                continue
            cols = row.find_all("td", recursive=False)
            if not name or len(cols) < 2:
                continue
            reward_name = text(cols[-2])
            match = RELIC_TITLE.fullmatch(reward_name)
            value = chance(text(cols[-1]))
            if (not match and reward_name != "Aya") or value is None:
                continue
            key = slug(match[1]) if match else "aya"
            if key not in relics and key != "aya":
                continue
            label, world, mode, original_mode = mission_name(name.removeprefix("Event: "))
            source_type = "missao"
            if section in CONTRACTS:
                source_type, mode, world = "contrato", "Contrato", CONTRACTS[section]
                label = re.sub(r"^Level\s+", "Nível ", label)
                label = re.sub(r" (?:Cetus|Orb Vallis|Cambion Drift|Zariman|Entrati Lab|WF1999) Bounty$", "", label)
            elif section == "transientRewards" and name not in DYNAMIC:
                source_type = "especial"
            elif section == "relicByAvatar":
                source_type, mode = "especial", "Inimigo"
                if base_chance is not None:
                    value = round(value * base_chance / 100, 3)
            elif section == "keyRewards":
                source_type, mode = "especial", "Chave"
            elif section == "sortieRewards":
                mode = "Incursão"
            elif name.startswith("Event: "):
                source_type = "especial"
            source = {"tipo": source_type, "nome": label, "chance": value}
            for key_name, content in (("regiao", world), ("modo", mode),
                                      ("rotacao", rotation), ("etapa", stage)):
                if content:
                    source[key_name] = content
            if original_mode == "Capture":
                source["captura"] = True
            if source_type == "contrato" and rotation:
                lv = re.search(r"(\d+)\s*-\s*(\d+)", name)
                if lv and "VAULT" not in name.upper():
                    offer = pools.get((world, int(lv[1]), int(lv[2]), "NARMER" in name.upper()))
                    if offer and offer[0] == rotation:
                        source["ate"] = offer[1]
            if match and match[2] and match[2] != "Intact":
                source["refino"] = REFINEMENTS[match[2]]

            pool_key = (section, name, rotation, stage, source.get("refino"))
            previous = missions[key].get(pool_key)
            if previous:
                previous["chance"] = round(previous["chance"] + value, 3)
            else:
                missions[key][pool_key] = source

    aya = []
    for key, sources in missions.items():
        ranked = sorted(sources.values(), key=lambda x: (-x["chance"], not x.get("captura"), x["nome"]))
        if key == "aya":
            aya = ranked
        else:
            relics[key]["fontes"] = ranked
    return aya


def world_time(value):
    return int(value["$date"]["$numberLong"]) / 1000


def iso(seconds):
    return datetime.fromtimestamp(seconds, timezone.utc).isoformat(timespec="seconds")


def get_rotation(actual, exported, relics, resurgence, equipment):
    paths = {normalized_path(r["uniqueName"]): slug(r["name"].removesuffix(" Relic"))
             for r in exported if r.get("relicRewards")}
    queried = actual["Time"]
    active = []
    for field, mode in (("PrimeVaultTraders", "varzia"), ("VoidTraders", "baro")):
        for vendor in actual.get(field, []):
            start, end = (world_time(vendor[key]) for key in ("Activation", "Expiry"))
            if not start <= queried < end:
                continue
            items = []
            for entry in vendor.get("Manifest", []):
                offered_path = normalized_path(entry["ItemType"])
                key = paths.get(offered_path)
                if key not in relics:
                    if mode == "baro" and offered_path in equipment:
                        offer = equipment[offered_path].get("obtencao", {})
                        if offer.get("tipo") == "baro":
                            offer["ate"] = iso(end)
                            offer["ducados"] = entry.get("PrimePrice")
                            offer["creditos"] = entry.get("RegularPrice")
                    continue
                source = {
                    "tipo": mode, "nome": "Varzia" if mode == "varzia" else "Baro Ki’Teer",
                    "regiao": "Bazar da Maroo" if mode == "varzia" else None,
                    "ate": iso(end),
                }
                if mode == "varzia":
                    source["aya"] = entry.get("RegularPrice")
                else:
                    source["ducados"] = entry.get("PrimePrice")
                    source["creditos"] = entry.get("RegularPrice")
                relics[key]["fontes"].append(source)
                items.append(key)
            if mode == "varzia":
                active.append({"inicio": iso(start), "fim": iso(end), "reliquias": sorted(set(items))})

    title = resurgence.select_one(".PrimeProgramMasthead-title")
    name = text(title) if title else "Prime Resurgence"
    # The title is only used when the offer list comes from the active World State.
    return dict(active[0], nome=name) if active else None


def save_art(data, resurgence, static):
    assets = {}
    for item in data["itens"]:
        if item["imagem"]:
            assets[f"{ART_FOLDERS[item['tipo']]}/{item['id']}"] = (item["imagem"], 360)
    for era in {relic["era"] for relic in data["reliquias"]}:
        icon = next((relic["imagem"] for relic in data["reliquias"]
                     if relic["era"] == era and relic["imagem"]), None)
        if icon:
            assets[f"reliquias/{slug(era)}"] = (icon, 160)
    hero = resurgence.select_one(".PrimeProgramMasthead-background[style]")
    if hero:
        match = re.search(r"url\(\s*([^\s)]+)", hero["style"])
        if match:
            assets["rotacao"] = (match[1], 1440)

    def save(job):
        name, (url, size) = job
        if urlparse(url).scheme != "https" or urlparse(url).hostname not in ASSET_HOSTS:
            return False
        path = static / (name + ".webp")
        path.parent.mkdir(parents=True, exist_ok=True)
        if path.exists() and name != "rotacao":
            return True
        try:
            with Image.open(BytesIO(download(url))) as image:
                image.thumbnail((size, size), Image.Resampling.LANCZOS)
                image.save(path, "WEBP", quality=83, method=4)
            return True
        except (OSError, ValueError) as error:
            print(f"Arte indisponível para {name} ({type(error).__name__}).")
            return False

    with ThreadPoolExecutor(max_workers=12) as pool:
        print(f"Artes locais: {sum(pool.map(save, assets.items()))}/{len(assets)}.")


def build_catalog(cache):
    drops = parse_html(cache, "drops.html")
    roster = parse_html(cache, "warframes-pt.html")
    resurgence = parse_html(cache, "resurgence.html")
    real_world = file_json(cache, "worldstate.json")
    frames = file_json(cache, "ExportWarframes_en.json", "ExportWarframes")
    weapons = file_json(cache, "ExportWeapons_en.json", "ExportWeapons")
    pets = file_json(cache, "ExportSentinels_en.json", "ExportSentinels")
    resources = file_json(cache, "ExportResources_en.json", "ExportResources")
    recipes = file_json(cache, "ExportRecipes_en.json", "ExportRecipes")
    exported = file_json(cache, "ExportRelicArcane_en.json", "ExportRelicArcane")
    textures = {row["uniqueName"]: row["textureLocation"]
                for row in file_json(cache, "ExportManifest.json", "Manifest") if row.get("textureLocation")}
    items = get_items(roster, frames, textures)
    by_label, by_recipe = get_components(items, recipes)
    equipment_items(items, weapons, pets, resources, recipes, exported, textures, by_label, by_recipe)
    relics = get_relics(drops, exported, textures, by_label, by_recipe)
    aya_sources = get_acquisition(drops, relics, real_world)
    rotation = get_rotation(real_world, exported, relics, resurgence,
                            {item["fonteId"]: item for item in items.values()})

    update_header = drops.find("b", string=re.compile("Last Update:"))
    updated = text(update_header.parent).split(":", 1)[1].strip()
    snapshot = {
        "versao": 2,
        "fontes": {
            "tabela": URLS["drops.html"], "tabelaEm": datetime.strptime(updated, "%d %B, %Y").date().isoformat(),
            "catalogo": URLS["warframes-pt.html"], "rotacao": URLS["resurgence.html"],
            "estado": URLS["worldstate.json"], "atualizadoEm": iso(real_world["Time"]),
        },
        "rotacao": rotation,
        "aya": aya_sources,
        "itens": sorted(items.values(), key=lambda item: item["nome"].casefold()),
        "reliquias": sorted(relics.values(), key=lambda relic: (relic["era"], relic["nome"])),
    }
    return snapshot, resurgence


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, help="Pasta para guardar os arquivos oficiais")
    parser.add_argument("--offline", action="store_true", help="Usa os downloads da pasta cache")
    parser.add_argument("--artes", action="store_true", help="Também baixa as imagens oficiais para uso local")
    parser.add_argument("--saida", type=Path, default=RESOURCES / "catalogo/warframe.json")
    args = parser.parse_args()
    if args.offline and args.cache is None:
        parser.error("--offline exige --cache")

    def run(cache):
        cache.mkdir(parents=True, exist_ok=True)
        if not args.offline:
            fetch_sources(cache)
        data, html = build_catalog(cache)
        args.saida.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", suffix=".tmp",
                                         dir=args.saida.parent, delete=False) as output:
            json.dump(data, output, ensure_ascii=False, separators=(",", ":"))
        Path(output.name).replace(args.saida)
        print(f"{len(data['itens'])} itens, {len(data['reliquias'])} relíquias. {args.saida}")
        if args.artes:
            save_art(data, html, RESOURCES / "static/art")

    if args.cache:
        run(args.cache)
    else:
        with tempfile.TemporaryDirectory() as cache:
            run(Path(cache))


if __name__ == "__main__":
    main()
