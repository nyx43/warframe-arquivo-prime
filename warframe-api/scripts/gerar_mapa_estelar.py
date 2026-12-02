#!/usr/bin/env python3
"""Gera dados-reais.json e copia/otimiza os ativos reais do Sistema de Origem para /mapa-estelar-beta/."""

import argparse
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import shutil
import sys
import unicodedata
import urllib.request

from PIL import Image

SCRIPT_DIR = Path(__file__).resolve().parent
WARFRAME_API = SCRIPT_DIR.parent
REPO_ROOT = WARFRAME_API.parent
STATIC_BETA = WARFRAME_API / "src/main/resources/static/mapa-estelar-beta"
ASSETS_PLANETS = STATIC_BETA / "assets/planetas"
ASSETS_ITEMS = STATIC_BETA / "assets/itens"
CACHE_DIR = SCRIPT_DIR / "cache-drops"


def resolve_acervo_root(cli_path=None):
    raw = cli_path or os.environ.get("WARFRAME_ASSETS_DIR")
    if raw:
        return Path(raw).expanduser().resolve()
    return (REPO_ROOT / "imagens-mapa-estelar").resolve()


IMGS_ROOT = resolve_acervo_root()
REGIONS_PATH = IMGS_ROOT / "dados/ExportRegions_en.json"
INDEX_PATH = IMGS_ROOT / "indice-itens-e-planetas.json"
PLANETS_SRC = IMGS_ROOT / "planetas/recortes-webp"

DROPS_BASE = "https://drops.warframestat.us/data/"
DROP_ENDPOINTS = [
    "info.json",
    "missionRewards.json",
    "cetusBountyRewards.json",
    "solarisBountyRewards.json",
    "deimosRewards.json",
    "zarimanRewards.json",
    "enemyBlueprintTables.json",
    "enemyModTables.json",
]

MISSION_PT = {
    0: "Assassinato",
    1: "Extermínio",
    2: "Sobrevivência",
    3: "Resgate",
    4: "Sabotagem",
    5: "Captura",
    7: "Espionagem",
    8: "Defesa",
    9: "Defesa Móvel",
    13: "Interceptação",
    14: "Sequestro",
    15: "Colmeia",
    17: "Escavação",
    21: "Salvamento Infestado",
    22: "Arena",
    24: "Perseguição · Archwing",
    25: "Investida · Archwing",
    26: "Assalto",
    27: "Deserção",
    28: "Paisagem Livre",
    33: "Interferência",
    34: "Inundação do Void",
    35: "Cascata do Void",
    36: "Armagedom do Void",
    41: "Defesa de Santuário",
    45: "Relay",
}

FACTION_PT = {
    0: "Grineer",
    1: "Corpus",
    2: "Infestação",
    3: "Orokin",
    5: "Sentient",
    7: "Murmur",
    11: "Tenno",
}

FACTION_ICON = {
    "Grineer": "itens/interface/grineer.png",
    "Corpus": "itens/interface/corpus.png",
    "Infestação": "itens/interface/infestacao.png",
    "Orokin": "itens/interface/orokin.png",
    "Sentient": "itens/interface/orokin.png",
    "Murmur": "itens/interface/orokin.png",
    "Tenno": "itens/interface/ducados.png",
}

PLANETS_CFG = [
    {
        "id": "mercurio",
        "systemName": "Mercury",
        "name": "Mercúrio",
        "map": [0.43, 0.58],
        "mobile": [0.32, 0.61],
        "size": 0.025,
        "z": 0.6,
        "color": "#a88f7b",
        "circular": True,
        "faction": "Grineer",
        "tile": "Asteroide Grineer / Galeão",
        "resources": [
            ("ferrite", "Ferrita", "Metal comum de fabricação"),
            ("morphics", "Mórficos", "Componente amorfo incomum"),
            ("polymer", "Pacote de Polímero", "Polímero de fabricação"),
            ("detonite", "Ampola de Detonite", "Pesquisa Grineer no Dojo"),
        ],
    },
    {
        "id": "venus",
        "systemName": "Venus",
        "name": "Vênus",
        "map": [0.54, 0.66],
        "mobile": [0.52, 0.66],
        "size": 0.036,
        "z": 0.9,
        "color": "#c99b68",
        "circular": True,
        "faction": "Corpus",
        "tile": "Posto Avançado Corpus",
        "resources": [
            ("alloy", "Placa de Liga", "Material de fabricação"),
            ("polymer", "Pacote de Polímero", "Material de fabricação"),
            ("circuits", "Circuitos", "Componente eletrônico"),
            ("fieldron", "Amostra de Fieldron", "Pesquisa Corpus no Dojo"),
        ],
    },
    {
        "id": "terra",
        "systemName": "Earth",
        "name": "Terra",
        "map": [0.63, 0.50],
        "mobile": [0.63, 0.50],
        "size": 0.044,
        "z": 0.2,
        "color": "#3884b0",
        "circular": True,
        "faction": "Grineer",
        "tile": "Floresta Grineer",
        "resources": [
            ("ferrite", "Ferrita", "Metal comum de fabricação"),
            ("rubedo", "Rubedo", "Minério cristalino incomum"),
            ("neurodes", "Neurôdes", "Componente neural raro"),
            ("detonite", "Ampola de Detonite", "Pesquisa Grineer no Dojo"),
        ],
    },
    {
        "id": "lua",
        "systemName": "Lua",
        "name": "Lua",
        "map": [0.695, 0.50],
        "mobile": [0.80, 0.50],
        "size": 0.022,
        "z": -0.7,
        "color": "#bcc2bc",
        "circular": False,
        "faction": "Orokin / Sentient",
        "tile": "Lua Orokin",
        "resources": [
            ("ferrite", "Ferrita", "Metal comum de fabricação"),
            ("rubedo", "Rubedo", "Minério cristalino incomum"),
            ("neurodes", "Neurôdes", "Componente neural raro"),
            ("detonite", "Ampola de Detonite", "Pesquisa Grineer no Dojo"),
        ],
    },
    {
        "id": "marte",
        "systemName": "Mars",
        "name": "Marte",
        "map": [0.60, 0.34],
        "mobile": [0.58, 0.36],
        "size": 0.032,
        "z": -1.1,
        "color": "#bf7152",
        "circular": True,
        "faction": "Grineer",
        "tile": "Assentamento Grineer",
        "resources": [
            ("morphics", "Mórficos", "Componente amorfo incomum"),
            ("salvage", "Sucata", "Metal recuperado comum"),
            ("gallium", "Gálio", "Elemento metálico raro"),
            ("fieldron", "Amostra de Fieldron", "Pesquisa Corpus no Dojo"),
        ],
    },
    {
        "id": "phobos",
        "systemName": "Phobos",
        "name": "Phobos",
        "map": [0.645, 0.25],
        "mobile": [0.68, 0.25],
        "size": 0.020,
        "z": -1.8,
        "color": "#a49a86",
        "circular": False,
        "faction": "Corpus",
        "tile": "Asteroide / Nave Corpus",
        "resources": [
            ("rubedo", "Rubedo", "Minério cristalino incomum"),
            ("morphics", "Mórficos", "Componente amorfo incomum"),
            ("plastids", "Plastídeos", "Material orgânico de fabricação"),
            ("alloy", "Placa de Liga", "Liga metálica comum"),
        ],
    },
    {
        "id": "deimos",
        "systemName": "Deimos",
        "name": "Deimos",
        "map": [0.545, 0.38],
        "mobile": [0.47, 0.40],
        "size": 0.027,
        "z": -1.6,
        "color": "#a45863",
        "circular": False,
        "faction": "Infestação",
        "tile": "Derelict Orokin / Deriva",
        "resources": [
            ("nano", "Nano Esporos", "Material orgânico comum"),
            ("cell", "Célula Orokin", "Componente raro de fabricação"),
            ("neurodes", "Neurôdes", "Componente neural raro"),
            ("mutagen", "Amostra de Mutagênico", "Pesquisa Infestada no Dojo"),
        ],
    },
    {
        "id": "ceres",
        "systemName": "Ceres",
        "name": "Ceres",
        "map": [0.41, 0.29],
        "mobile": [0.35, 0.30],
        "size": 0.027,
        "z": -1.7,
        "color": "#8a9699",
        "circular": True,
        "faction": "Grineer",
        "tile": "Estaleiro Grineer",
        "resources": [
            ("alloy", "Placa de Liga", "Liga metálica comum"),
            ("circuits", "Circuitos", "Componente eletrônico"),
            ("cell", "Célula Orokin", "Componente raro de fabricação"),
            ("detonite", "Ampola de Detonite", "Pesquisa Grineer no Dojo"),
        ],
    },
    {
        "id": "jupiter",
        "systemName": "Jupiter",
        "name": "Júpiter",
        "map": [0.30, 0.49],
        "mobile": [0.24, 0.49],
        "size": 0.058,
        "z": -0.3,
        "color": "#c89f7e",
        "circular": True,
        "faction": "Corpus",
        "tile": "Cidade de Gás Corpus",
        "resources": [
            ("salvage", "Sucata", "Metal recuperado comum"),
            ("hexenon", "Hexenon", "Reagente gasoso incomum"),
            ("neural", "Sensores Neurais", "Componente raro Corpus"),
            ("alloy", "Placa de Liga", "Liga metálica comum"),
        ],
    },
    {
        "id": "europa",
        "systemName": "Europa",
        "name": "Europa",
        "map": [0.22, 0.49],
        "mobile": [0.12, 0.48],
        "size": 0.025,
        "z": -0.9,
        "color": "#a8b7be",
        "circular": True,
        "faction": "Corpus",
        "tile": "Planeta Congelado Corpus",
        "resources": [
            ("morphics", "Mórficos", "Componente amorfo incomum"),
            ("rubedo", "Rubedo", "Minério cristalino incomum"),
            ("fieldron", "Amostra de Fieldron", "Pesquisa Corpus no Dojo"),
            ("control", "Módulo de Controle", "Processador raro Corpus"),
        ],
    },
    {
        "id": "saturno",
        "systemName": "Saturn",
        "name": "Saturno",
        "map": [0.36, 0.74],
        "mobile": [0.27, 0.74],
        "size": 0.058,
        "z": 1.3,
        "color": "#cfa777",
        "circular": False,
        "rings": True,
        "faction": "Grineer",
        "tile": "Galeão Grineer",
        "resources": [
            ("nano", "Nano Esporos", "Material orgânico comum"),
            ("plastids", "Plastídeos", "Material orgânico incomum"),
            ("cell", "Célula Orokin", "Componente raro de fabricação"),
            ("detonite", "Ampola de Detonite", "Pesquisa Grineer no Dojo"),
        ],
    },
    {
        "id": "urano",
        "systemName": "Uranus",
        "name": "Urano",
        "map": [0.50, 0.85],
        "mobile": [0.47, 0.84],
        "size": 0.048,
        "z": -0.2,
        "color": "#6eabb2",
        "circular": False,
        "rings": True,
        "faction": "Grineer",
        "tile": "Laboratório Subaquático Grineer",
        "resources": [
            ("polymer", "Pacote de Polímero", "Polímero de fabricação"),
            ("plastids", "Plastídeos", "Material orgânico incomum"),
            ("gallium", "Gálio", "Elemento metálico raro"),
            ("tellurium", "Telúrio", "Elemento raro de Archwing"),
        ],
    },
    {
        "id": "netuno",
        "systemName": "Neptune",
        "name": "Netuno",
        "map": [0.73, 0.77],
        "mobile": [0.78, 0.76],
        "size": 0.038,
        "z": -0.4,
        "color": "#6483c7",
        "circular": True,
        "faction": "Corpus",
        "tile": "Nave / Posto Corpus",
        "resources": [
            ("nano", "Nano Esporos", "Material orgânico comum"),
            ("ferrite", "Ferrita", "Metal comum de fabricação"),
            ("control", "Módulo de Controle", "Processador raro Corpus"),
            ("fieldron", "Amostra de Fieldron", "Pesquisa Corpus no Dojo"),
        ],
    },
    {
        "id": "plutao",
        "systemName": "Pluto",
        "name": "Plutão",
        "map": [0.84, 0.49],
        "mobile": [0.90, 0.56],
        "size": 0.028,
        "z": -1.8,
        "color": "#8996ba",
        "circular": True,
        "faction": "Corpus",
        "tile": "Posto Avançado Corpus",
        "resources": [
            ("rubedo", "Rubedo", "Minério cristalino incomum"),
            ("morphics", "Mórficos", "Componente amorfo incomum"),
            ("plastids", "Plastídeos", "Material orgânico incomum"),
            ("alloy", "Placa de Liga", "Liga metálica comum"),
        ],
    },
    {
        "id": "sedna",
        "systemName": "Sedna",
        "name": "Sedna",
        "map": [0.50, 0.14],
        "mobile": [0.47, 0.16],
        "size": 0.026,
        "z": -2.3,
        "color": "#8c7164",
        "circular": True,
        "faction": "Grineer",
        "tile": "Asteroide / Galeão Grineer",
        "resources": [
            ("rubedo", "Rubedo", "Minério cristalino incomum"),
            ("alloy", "Placa de Liga", "Liga metálica comum"),
            ("salvage", "Sucata", "Metal recuperado comum"),
            ("detonite", "Ampola de Detonite", "Pesquisa Grineer no Dojo"),
        ],
    },
    {
        "id": "eris",
        "systemName": "Eris",
        "name": "Éris",
        "map": [0.74, 0.32],
        "mobile": [0.85, 0.37],
        "size": 0.029,
        "z": -1.4,
        "color": "#826b8d",
        "circular": True,
        "faction": "Infestação",
        "tile": "Nave Corpus Infestada",
        "resources": [
            ("nano", "Nano Esporos", "Material orgânico comum"),
            ("plastids", "Plastídeos", "Material orgânico incomum"),
            ("neurodes", "Neurôdes", "Componente neural raro"),
            ("mutagen", "Amostra de Mutagênico", "Pesquisa Infestada no Dojo"),
        ],
    },
    {
        "id": "void",
        "systemName": "Void",
        "name": "Void",
        "map": [0.12, 0.49],
        "mobile": [0.10, 0.62],
        "size": 0.040,
        "z": -2.5,
        "color": "#8ee6f0",
        "circular": False,
        "faction": "Orokin",
        "tile": "Torre Orokin",
        "resources": [
            ("ferrite", "Ferrita", "Metal comum de fabricação"),
            ("rubedo", "Rubedo", "Minério cristalino incomum"),
            ("control", "Módulo de Controle", "Processador raro Orokin"),
            ("argon", "Cristal de Argônio", "Cristal instável do Void"),
        ],
    },
    {
        "id": "fortaleza",
        "artFile": "kuva-fortress",
        "systemName": "Kuva Fortress",
        "name": "Fortaleza Kuva",
        "map": [0.22, 0.62],
        "mobile": [0.18, 0.31],
        "size": 0.029,
        "z": -2.4,
        "color": "#a16c63",
        "circular": False,
        "faction": "Grineer Kuva",
        "tile": "Fortaleza de Asteroide Kuva",
        "resources": [
            ("salvage", "Sucata", "Metal recuperado comum"),
            ("circuits", "Circuitos", "Componente eletrônico"),
            ("neural", "Sensores Neurais", "Componente raro"),
            ("detonite", "Ampola de Detonite", "Pesquisa Grineer no Dojo"),
        ],
    },
    {
        "id": "zariman",
        "systemName": "Zariman",
        "name": "Zariman",
        "map": [0.12, 0.35],
        "mobile": [0.12, 0.22],
        "size": 0.042,
        "z": -2.2,
        "color": "#74e8e3",
        "circular": False,
        "faction": "Grineer / Corpus / Void",
        "tile": "Zariman Ten Zero",
        "resources": [
            ("voidgel", "Voidgel Orb", "Recurso exclusivo da Zariman"),
            ("lanthorn", "Entrati Lanthorn", "Componente raro da Zariman"),
            ("thrax", "Thrax Plasm", "Resíduo espectral do Void"),
            ("alloy", "Placa de Liga", "Liga metálica comum"),
        ],
    },
]

JUNCTIONS = [
    ["mercurio", "venus"],
    ["venus", "terra"],
    ["terra", "lua"],
    ["terra", "marte"],
    ["marte", "phobos"],
    ["marte", "deimos"],
    ["marte", "ceres"],
    ["ceres", "jupiter"],
    ["jupiter", "europa"],
    ["jupiter", "saturno"],
    ["saturno", "urano"],
    ["urano", "netuno"],
    ["netuno", "plutao"],
    ["plutao", "eris"],
    ["plutao", "sedna"],
    ["sedna", "fortaleza"],
    ["sedna", "void"],
    ["europa", "void"],
    ["phobos", "void"],
    ["void", "zariman"],
]

# Posições normalizadas em relação ao centro do planeta (0,0) e raio r (=1.0)
# Baseadas na captura moderna da Terra enviada pelo usuário e nas capturas de referência do acervo.
NODE_POSITIONS = {
    "terra": {
        "SolNode59": (0.14, -0.82),    # Eurasia
        "SolNode228": (-0.18, -0.60),  # Plains of Eidolon
        "ClanNode2": (0.56, -0.49),    # Coba
        "SolNode39": (0.27, -0.27),    # Everest
        "SolNode75": (0.69, -0.11),    # Cervantes
        "SolNode903": (1.12, 0.16),    # Erpo
        "SolNode24": (0.69, 0.39),     # Oro
        "ClanNode3": (0.34, 0.21),     # Tikal
        "SolNode89": (-0.66, -0.34),   # Mariana
        "SolNode27": (-0.90, -0.18),   # E Prime
        "SolNode63": (-0.44, 0.00),    # Mantle
        "SolNode26": (-0.70, 0.37),    # Lith
        "SolNode79": (-0.48, 0.80),    # Cambria
        "SolNode85": (-0.18, 0.65),    # Gaia
        "SolNode15": (0.64, 1.00),     # Pacific
        # SolNode451 (Saya's Visions) -> a-validar
    },
    "mercurio": {
        "SolNode108": (-0.45, -1.02),  # Tolstoj
        "SolNode94": (0.48, -0.92),    # Apollodorus
        "SolNode224": (-0.98, -0.78),  # Odin
        "SolNode130": (0.95, -0.58),   # Lares
        "SolNode225": (-0.98, -0.35),  # Suisei
        "SolNode223": (0.66, -0.25),   # Boethius
        "SolNode12": (-0.62, 0.12),    # Elion
        "SolNode28": (0.95, 0.14),     # Terminus
        "SolNode103": (0.48, 0.45),    # M Prime
        "SolNode119": (-0.16, 0.66),   # Caloris
        "SolNode226": (0.58, 0.94),    # Pantheon
    },
    "venus": {
        "SolNode902": (-0.55, -1.16),  # Montes
        "ClanNode1": (-0.92, -1.04),   # Malva
        "SolNode61": (-0.56, -0.86),   # Ishtar
        "SolNode109": (0.05, -0.75),   # Linea
        "SolNode239": (0.96, -0.60),   # Vesper Relay
        "SolNode107": (-0.42, -0.45),  # Venera
        "SolNode22": (0.44, -0.40),    # Tessera
        "SolNode104": (-1.02, -0.24),  # Fossa
        "SolNode2": (-0.82, 0.08),     # Aphrodite
        "SolNode101": (-0.34, 0.16),   # Kiliken
        "SolNode66": (0.26, 0.00),     # Unda
        "SolNode128": (0.84, 0.08),    # E Gate
        "SolNode129": (-0.10, 0.62),   # Orb Vallis
        "SolNode123": (0.76, 0.62),    # V Prime
        "SolNode23": (-0.90, 0.80),    # Cytherean
        "ClanNode0": (0.96, 1.00),     # Romula
    },
    "lua": {
        "SolNode300": (-0.32, -0.52),  # Plato
        "SolNode304": (0.12, -0.15),   # Copernicus
        "SolNode307": (0.62, -0.22),   # Zeipel
        "SolNode301": (-0.62, 0.25),   # Grimaldi
        "SolNode302": (0.34, 0.18),    # Tycho
        "SolNode305": (-0.22, 0.62),   # Stöfler
        "SolNode306": (0.28, 0.60),    # Pavlov
        # Apollo (SolNode308), Yuvarium (SolNode309), Circulus (SolNode310) -> a-validar
    },
    "marte": {
        "SolNode904": (-0.74, -0.90),  # Syrtis
        "SolNode14": (0.02, -0.82),    # Ultor
        "ClanNode9": (0.38, -0.96),    # Wahiba
        "SolNode106": (-0.42, -0.60),  # Alator
        "SolNode65": (0.94, -0.50),    # Gradivus
        "SolNode16": (0.18, -0.35),    # Augustus
        "SolNode45": (-0.43, -0.25),   # Ara
        "SolNode30": (0.68, -0.02),    # Olympus
        "SolNode36": (-0.56, 0.08),    # Martialis
        "SolNode113": (-0.12, 0.12),   # Ares
        "SolNode41": (0.24, 0.20),     # Arval
        "SolNode68": (-1.12, 0.28),    # Vallis
        "SolNode11": (0.80, 0.34),     # Tharsis
        "SolNode99": (-0.66, 0.42),    # War
        "SolNode46": (0.14, 0.48),     # Spear
        "ClanNode8": (-0.42, 0.72),    # Kadesh
        "SolNode58": (0.18, 0.84),     # Hellas
        # SolNode450 (Tyana Pass) -> a-validar
    },
    "phobos": {
        "SettlementNode3": (-0.62, -0.78),   # Stickney
        "SettlementNode12": (-0.22, -0.92),  # Monolith
        "SettlementNode20": (0.34, -0.95),   # Iliad
        "SettlementNode2": (-0.54, -0.45),   # Skyresh
        "ClanNode10": (0.32, -0.42),         # Memphis
        "SettlementNode10": (0.92, -0.32),   # Kepler
        "ClanNode11": (0.50, -0.15),         # Zeugma
        "SettlementNode14": (-0.28, 0.22),   # Shklovsky
        "SettlementNode11": (0.90, 0.36),    # Gulliver
        "SettlementNode15": (0.50, 0.72),    # Sharpless
        "SettlementNode1": (-0.28, 0.90),    # Roche
    },
    "deimos": {
        "SolNode706": (-0.72, -0.90),  # Horend
        "SolNode229": (-0.18, -0.52),  # Cambion Drift
        "SolNode708": (-0.66, -0.45),  # Phlegyas
        "SolNode710": (-0.68, -0.05),  # Formido
        "SolNode709": (-0.08, 0.05),   # Dirus
        "SolNode707": (-0.46, 0.28),   # Hyf
        "SolNode713": (1.06, 0.25),    # Exequias
        "SolNode712": (0.24, 0.62),    # Magnacidium
        "SolNode711": (0.76, 0.85),    # Terrorem
        # Sanctum Anatomica nodes (SolNode715..SolNode721) -> a-validar
    },
    "ceres": {
        "SolNode135": (0.48, -0.92),   # Thon
        "SolNode140": (0.00, -0.78),   # Kiste
        "SolNode146": (-1.05, -0.60),  # Draco
        "SolNode147": (0.54, -0.56),   # Cinxia
        "SolNode141": (-0.65, -0.35),  # Ker
        "SolNode137": (0.12, -0.22),   # Nuovo
        "SolNode131": (0.84, -0.15),   # Pallas
        "SolNode144": (-0.42, 0.04),   # Exta
        "SolNode132": (0.70, 0.34),    # Bode
        "SolNode138": (-0.68, 0.34),   # Ludi
        "ClanNode22": (0.05, 0.50),    # Seimeni
        "SolNode149": (0.42, 0.64),    # Casta
        "SolNode139": (-0.12, 0.72),   # Lex
        "ClanNode23": (-0.34, 1.05),   # Gabii
    },
    "jupiter": {
        "SolNode121": (-0.80, -0.50),  # Carpo
        "SolNode74": (-0.36, -0.82),   # Carme
        "SolNode126": (0.48, -0.72),   # Metis
        "SolNode73": (-0.10, -0.44),   # Ananke
        "ClanNode5": (0.38, -0.15),    # Cameria
        "SolNode25": (0.06, -0.12),    # Callisto
        "SolNode100": (0.84, -0.04),   # Elara
        "SolNode740": (0.38, 0.16),    # The Ropalolyst
        "SolNode97": (-0.28, 0.14),    # Amalthea
        "ClanNode4": (-0.08, 0.42),    # Sinai
        "SolNode88": (1.12, 0.32),     # Adrastea
        "SolNode10": (-0.64, 0.62),    # Thebe
        "SolNode87": (0.26, 0.62),     # Ganymede
        "SolNode905": (-0.90, 0.90),   # Galilea
        "SolNode53": (-0.12, 0.94),    # Themisto
        "SolNode125": (0.50, 0.85),    # Io
    },
    "europa": {
        "SolNode204": (-0.78, -0.92),  # Armaros
        "SolNode210": (-0.18, -0.78),  # Naamah
        "SolNode220": (0.36, -0.45),   # Kokabiel
        "ClanNode7": (-0.76, -0.44),   # Cholistan
        "SolNode203": (-0.08, -0.42),  # Abaddon
        "ClanNode6": (-0.42, -0.15),   # Larzac
        "SolNode215": (0.88, -0.34),   # Valac
        "SolNode217": (0.68, 0.05),    # Orias
        "SolNode205": (-0.88, 0.08),   # Baal
        "SolNode216": (0.24, 0.12),    # Valefor
        "SolNode212": (-0.56, 0.38),   # Paimon
        "SolNode209": (0.32, 0.56),    # Morax
        "SolNode214": (-0.58, 0.72),   # Sorath
        "SolNode211": (0.00, 0.90),    # Ose
    },
    "saturno": {
        "SolNode70": (0.58, -1.04),    # Cassini
        "SolNode67": (-0.82, -0.78),   # Dione
        "SolNode906": (1.54, -0.48),   # Pandora
        "SolNode50": (1.06, -0.32),    # Numa
        "SolNode20": (-1.12, -0.18),   # Telesto
        "SolNode31": (-1.66, -0.15),   # Anthe
        "ClanNode12": (1.84, -0.04),   # Caracol
        "SolNode19": (1.50, 0.20),     # Enceladus
        "SolNode18": (-2.02, 0.25),    # Rhea
        "SolNode93": (-1.66, 0.42),    # Keeler
        "SolNode96": (2.04, 0.42),     # Titan
        "ClanNode13": (-1.76, 0.78),   # Piscinas
        "SolNode42": (1.14, 0.76),     # Helene
        "SolNode82": (-1.02, 0.85),    # Calypso
        "SolNode32": (0.28, 1.06),     # Tethys
    },
    "urano": {
        "ClanNode16": (0.06, -1.32),   # Ur
        "SolNode907": (0.74, -0.82),   # Caelus
        "SolNode83": (0.40, -0.54),    # Cressida
        "SolNode69": (-0.42, -0.60),   # Ophelia
        "SolNode33": (-0.76, -0.18),   # Ariel
        "SolNode9": (0.36, -0.05),     # Rosalind
        "SolNode98": (-0.18, 0.04),    # Desdemona
        "SolNode105": (0.84, 0.14),    # Titania
        "SolNode34": (-1.10, 0.22),    # Sycorax
        "SolNode122": (-0.62, 0.48),   # Stephano
        "SolNode114": (0.40, 0.70),    # Puck
        "SolNode60": (-0.68, 0.90),    # Caliban
        "ClanNode17": (0.96, 1.02),    # Assur
        "SolNode64": (0.00, 1.12),     # Umbriel
    },
    "netuno": {
        "ClanNode21": (0.82, -0.88),   # Kelashin
        "SolNode17": (0.44, -0.84),    # Proteus
        "SolNode57": (0.02, -0.54),    # Sao
        "SolNode6": (-0.56, -0.40),    # Despina
        "SolNode118": (0.36, -0.10),   # Laomedeia
        "SolNode1": (-0.82, 0.10),     # Galatea
        "SolNode127": (0.88, 0.12),    # Psamathe
        "SolNode78": (-0.98, 0.56),    # Triton
        "ClanNode20": (1.14, 0.58),    # Yursa
        "SolNode84": (0.44, 0.62),     # Nereid
        "SolNode62": (-0.20, 0.80),    # Neso
        "SolNode49": (-0.78, 0.90),    # Larissa
        "SolNode908": (0.74, 1.16),    # Salacia
    },
    "plutao": {
        "ClanNode25": (0.26, -0.80),   # Hieracon
        "SolNode51": (0.58, -0.70),    # Hades
        "SolNode48": (-0.08, -0.56),   # Regna
        "SolNode4": (-0.54, -0.35),    # Acheron
        "SolNode81": (0.96, -0.34),    # Palus
        "ClanNode24": (0.58, -0.22),   # Sechura
        "SolNode72": (0.36, 0.04),     # Outer Terminus
        "SolNode43": (0.98, 0.06),     # Cerberus
        "SolNode102": (-0.14, 0.14),   # Oceanum
        "SolNode56": (1.02, 0.48),     # Cypress
        "SolNode38": (-0.28, 0.60),    # Minthe
        "SolNode21": (0.58, 0.62),     # Narcissus
        "SolNode76": (0.42, 1.10),     # Hydra
    },
    "sedna": {
        "ClanNode14": (0.94, -1.04),   # Amarna
        "SolNode177": (1.38, -0.84),   # Kappa
        "SolNode193": (0.14, -0.68),   # Merrow
        "SolNode195": (0.92, -0.56),   # Hydron
        "SolNode199": (-0.46, -0.45),  # Yam
        "SolNode185": (0.56, -0.36),   # Berehynia
        "SolNode183": (-0.80, -0.14),  # Vodyanoi
        "SolNode184": (1.20, -0.04),   # Rusalka
        "SolNode190": (-0.24, -0.02),  # Nakki
        "ClanNode15": (0.36, 0.20),    # Sangeru
        "SolNode189": (1.26, 0.44),    # Naga
        "SolNode191": (-0.44, 0.44),   # Marid
        "SolNode181": (0.74, 0.56),    # Adaro
        "SolNode188": (-1.08, 0.58),   # Kelpie
        "SolNode187": (0.26, 0.84),    # Selkie
        "SolNode196": (-0.62, 0.94),   # Charybdis
    },
    "eris": {
        "ClanNode18": (0.40, -0.78),   # Akkad
        "SolNode166": (0.74, -0.42),   # Nimus
        "ClanNode19": (-0.90, -0.38),  # Zabala
        "SolNode167": (0.56, 0.04),    # Oestrus
        "SolNode172": (-0.96, 0.14),   # Xini
        "SolNode173": (1.12, 0.24),    # Solium
        "SolNode171": (-0.56, 0.48),   # Saxis
        "SolNode162": (0.66, 0.62),    # Isos
        "SolNode164": (-0.74, 0.78),   # Kala-azar
        "SolNode153": (-0.08, 0.98),   # Brugia
        "SolNode175": (0.52, 0.98),    # Naeglar
    },
    "void": {
        "SolNode400": (0.62, -0.86),   # Teshub
        "SolNode410": (-1.18, -0.82),  # Aten
        "SolNode401": (0.48, -0.26),   # Hepit
        "SolNode411": (-1.02, -0.25),  # Marduk
        "SolNode402": (-0.04, -0.22),  # Taranis
        "SolNode412": (-0.62, -0.05),  # Mithra
        "SolNode403": (1.06, 0.18),    # Tiwaz
        "SolNode409": (-0.36, 0.22),   # Mot
        "SolNode408": (-0.68, 0.48),   # Belenus
        "SolNode405": (0.18, 0.48),    # Ani
        "SolNode407": (-1.04, 0.80),   # Oxomoco
        "SolNode404": (1.26, 0.82),    # Stribog
        "SolNode406": (-0.18, 0.92),   # Ukko
    },
    "fortaleza": {
        "SolNode745": (-0.56, -0.90),  # Tamu
        "SolNode744": (0.16, -0.86),   # Taveuni
        "SolNode748": (-0.22, -0.45),  # Garus
        "SolNode747": (0.48, -0.42),   # Pago
        "SolNode742": (0.26, 0.04),    # Nabuk
        "SolNode743": (-0.26, 0.08),   # Rotuma
        "SolNode741": (0.36, 0.56),    # Koro
        "SolNode746": (-0.44, 0.72),   # Dakata
    },
    "zariman": {
        "SolNode230": (0.08, -0.92),   # Everview Arc
        "SolNode232": (-0.34, -0.44),  # Tuvul Commons
        "SolNode231": (0.48, -0.24),   # Halako Perimeter
        "SolNode235": (-0.42, 0.44),   # The Greenway
        "SolNode233": (0.10, 0.88),    # Oro Works
    },
}

PLANET_EDGES = {
    "terra": [
        ["SolNode27", "SolNode89"],
        ["SolNode89", "SolNode63"],
        ["SolNode63", "SolNode228"],
        ["SolNode228", "SolNode59"],
        ["SolNode228", "SolNode39"],
        ["SolNode39", "ClanNode2"],
        ["SolNode39", "SolNode75"],
        ["SolNode75", "SolNode903"],
        ["SolNode903", "SolNode24"],
        ["SolNode24", "ClanNode3"],
        ["SolNode63", "SolNode26"],
        ["SolNode26", "SolNode79"],
        ["SolNode79", "SolNode85"],
        ["SolNode63", "SolNode85"],
        ["SolNode85", "SolNode15"],
    ],
    "mercurio": [
        ["SolNode28", "SolNode103"],
        ["SolNode103", "SolNode119"],
        ["SolNode103", "SolNode226"],
        ["SolNode119", "SolNode12"],
        ["SolNode12", "SolNode225"],
        ["SolNode225", "SolNode224"],
        ["SolNode224", "SolNode108"],
        ["SolNode108", "SolNode223"],
        ["SolNode223", "SolNode103"],
        ["SolNode223", "SolNode130"],
        ["SolNode130", "SolNode94"],
    ],
    "venus": [
        ["SolNode128", "SolNode109"],
        ["SolNode128", "SolNode22"],
        ["SolNode128", "SolNode66"],
        ["SolNode128", "SolNode123"],
        ["SolNode123", "ClanNode0"],
        ["SolNode123", "SolNode129"],
        ["SolNode22", "SolNode109"],
        ["SolNode109", "SolNode107"],
        ["SolNode107", "SolNode2"],
        ["SolNode22", "SolNode66"],
        ["SolNode66", "SolNode101"],
        ["SolNode101", "SolNode2"],
        ["SolNode101", "SolNode129"],
        ["SolNode101", "SolNode23"],
        ["SolNode2", "SolNode104"],
        ["SolNode104", "SolNode61"],
        ["SolNode61", "SolNode902"],
        ["SolNode61", "ClanNode1"],
    ],
    "lua": [
        ["SolNode300", "SolNode304"],
        ["SolNode304", "SolNode307"],
        ["SolNode304", "SolNode301"],
        ["SolNode304", "SolNode302"],
        ["SolNode301", "SolNode305"],
        ["SolNode302", "SolNode306"],
        ["SolNode305", "SolNode306"],
    ],
    "marte": [
        ["SolNode113", "SolNode36"],
        ["SolNode36", "SolNode68"],
        ["SolNode36", "SolNode99"],
        ["SolNode99", "ClanNode8"],
        ["SolNode113", "SolNode45"],
        ["SolNode45", "SolNode904"],
        ["SolNode45", "SolNode106"],
        ["SolNode106", "SolNode14"],
        ["SolNode14", "ClanNode9"],
        ["SolNode113", "SolNode16"],
        ["SolNode16", "SolNode65"],
        ["SolNode16", "SolNode30"],
        ["SolNode113", "SolNode41"],
        ["SolNode41", "SolNode46"],
        ["SolNode46", "SolNode58"],
        ["SolNode58", "SolNode11"],
        ["SolNode11", "SolNode65"],
    ],
    "phobos": [
        ["SettlementNode1", "SettlementNode15"],
        ["SettlementNode15", "SettlementNode11"],
        ["SettlementNode11", "SettlementNode10"],
        ["SettlementNode10", "ClanNode11"],
        ["ClanNode11", "SettlementNode14"],
        ["SettlementNode1", "SettlementNode14"],
        ["SettlementNode14", "SettlementNode2"],
        ["SettlementNode2", "SettlementNode3"],
        ["SettlementNode3", "SettlementNode12"],
        ["SettlementNode12", "SettlementNode20"],
        ["SettlementNode20", "SettlementNode10"],
        ["SettlementNode10", "ClanNode10"],
    ],
    "deimos": [
        ["SolNode706", "SolNode708"],
        ["SolNode708", "SolNode710"],
        ["SolNode710", "SolNode707"],
        ["SolNode707", "SolNode712"],
        ["SolNode710", "SolNode709"],
        ["SolNode709", "SolNode712"],
        ["SolNode712", "SolNode711"],
        ["SolNode712", "SolNode713"],
        ["SolNode710", "SolNode229"],
    ],
    "ceres": [
        ["SolNode131", "SolNode147"],
        ["SolNode147", "SolNode140"],
        ["SolNode140", "SolNode135"],
        ["SolNode140", "SolNode141"],
        ["SolNode141", "SolNode146"],
        ["SolNode141", "SolNode138"],
        ["SolNode138", "SolNode139"],
        ["SolNode139", "ClanNode23"],
        ["SolNode139", "SolNode149"],
        ["SolNode149", "SolNode132"],
        ["SolNode132", "SolNode131"],
        ["SolNode147", "SolNode137"],
        ["SolNode137", "SolNode144"],
        ["SolNode144", "SolNode138"],
        ["SolNode137", "ClanNode22"],
    ],
    "jupiter": [
        ["SolNode100", "SolNode88"],
        ["SolNode100", "SolNode126"],
        ["SolNode126", "SolNode74"],
        ["SolNode74", "SolNode73"],
        ["SolNode73", "SolNode25"],
        ["SolNode25", "ClanNode5"],
        ["SolNode73", "SolNode97"],
        ["SolNode97", "SolNode121"],
        ["SolNode97", "SolNode10"],
        ["SolNode97", "ClanNode4"],
        ["SolNode10", "SolNode53"],
        ["SolNode10", "SolNode905"],
        ["SolNode53", "SolNode87"],
        ["SolNode87", "SolNode125"],
        ["SolNode87", "SolNode740"],
        ["SolNode100", "SolNode125"],
    ],
    "europa": [
        ["SolNode205", "ClanNode7"],
        ["ClanNode7", "SolNode204"],
        ["ClanNode7", "SolNode210"],
        ["SolNode210", "SolNode220"],
        ["SolNode220", "SolNode217"],
        ["SolNode220", "SolNode215"],
        ["SolNode220", "SolNode203"],
        ["SolNode203", "ClanNode6"],
        ["ClanNode6", "SolNode212"],
        ["SolNode212", "SolNode214"],
        ["SolNode214", "SolNode205"],
        ["SolNode214", "SolNode211"],
        ["SolNode211", "SolNode209"],
        ["SolNode209", "SolNode216"],
        ["SolNode216", "SolNode203"],
    ],
    "saturno": [
        ["SolNode67", "SolNode20"],
        ["SolNode20", "SolNode31"],
        ["SolNode20", "SolNode93"],
        ["SolNode93", "SolNode18"],
        ["SolNode18", "ClanNode13"],
        ["ClanNode13", "SolNode82"],
        ["SolNode82", "SolNode32"],
        ["SolNode32", "SolNode42"],
        ["SolNode42", "SolNode96"],
        ["SolNode96", "SolNode19"],
        ["SolNode19", "ClanNode12"],
        ["ClanNode12", "SolNode906"],
        ["SolNode906", "SolNode50"],
        ["SolNode50", "SolNode70"],
        ["SolNode70", "SolNode67"],
    ],
    "urano": [
        ["SolNode34", "SolNode33"],
        ["SolNode33", "SolNode69"],
        ["SolNode69", "SolNode83"],
        ["SolNode83", "ClanNode16"],
        ["SolNode83", "SolNode907"],
        ["SolNode83", "SolNode105"],
        ["SolNode34", "SolNode122"],
        ["SolNode122", "SolNode98"],
        ["SolNode98", "SolNode9"],
        ["SolNode9", "SolNode105"],
        ["SolNode105", "SolNode114"],
        ["SolNode114", "SolNode64"],
        ["SolNode64", "SolNode60"],
        ["SolNode60", "SolNode34"],
        ["SolNode114", "ClanNode17"],
    ],
    "netuno": [
        ["SolNode1", "SolNode6"],
        ["SolNode6", "SolNode57"],
        ["SolNode57", "SolNode17"],
        ["SolNode17", "ClanNode21"],
        ["SolNode57", "SolNode118"],
        ["SolNode118", "SolNode127"],
        ["SolNode127", "ClanNode20"],
        ["SolNode127", "SolNode84"],
        ["SolNode84", "SolNode908"],
        ["SolNode84", "SolNode62"],
        ["SolNode62", "SolNode49"],
        ["SolNode49", "SolNode78"],
        ["SolNode78", "SolNode1"],
    ],
    "plutao": [
        ["SolNode76", "SolNode21"],
        ["SolNode21", "SolNode56"],
        ["SolNode56", "SolNode43"],
        ["SolNode43", "SolNode81"],
        ["SolNode81", "SolNode51"],
        ["SolNode51", "ClanNode25"],
        ["ClanNode25", "SolNode48"],
        ["SolNode48", "SolNode4"],
        ["SolNode4", "SolNode102"],
        ["SolNode102", "SolNode38"],
        ["SolNode102", "SolNode72"],
        ["SolNode72", "ClanNode24"],
        ["SolNode72", "SolNode21"],
    ],
    "sedna": [
        ["SolNode188", "SolNode196"],
        ["SolNode196", "SolNode187"],
        ["SolNode187", "SolNode191"],
        ["SolNode191", "SolNode190"],
        ["SolNode190", "SolNode183"],
        ["SolNode183", "SolNode199"],
        ["SolNode190", "SolNode193"],
        ["SolNode187", "SolNode181"],
        ["SolNode181", "SolNode189"],
        ["SolNode189", "SolNode184"],
        ["SolNode184", "SolNode195"],
        ["SolNode195", "ClanNode14"],
        ["SolNode195", "SolNode177"],
        ["SolNode184", "SolNode185"],
        ["SolNode185", "ClanNode15"],
    ],
    "eris": [
        ["ClanNode19", "ClanNode18"],
        ["ClanNode18", "SolNode166"],
        ["SolNode166", "SolNode167"],
        ["SolNode167", "SolNode173"],
        ["SolNode173", "SolNode162"],
        ["SolNode162", "SolNode175"],
        ["SolNode175", "SolNode153"],
        ["SolNode153", "SolNode164"],
        ["SolNode164", "SolNode171"],
        ["SolNode171", "SolNode172"],
        ["SolNode172", "ClanNode19"],
    ],
    "void": [
        ["SolNode400", "SolNode401"],
        ["SolNode401", "SolNode402"],
        ["SolNode403", "SolNode404"],
        ["SolNode404", "SolNode405"],
        ["SolNode406", "SolNode407"],
        ["SolNode407", "SolNode408"],
        ["SolNode408", "SolNode409"],
        ["SolNode409", "SolNode412"],
        ["SolNode412", "SolNode411"],
        ["SolNode411", "SolNode410"],
    ],
    "fortaleza": [
        ["SolNode746", "SolNode743"],
        ["SolNode743", "SolNode748"],
        ["SolNode748", "SolNode745"],
        ["SolNode748", "SolNode744"],
        ["SolNode744", "SolNode747"],
        ["SolNode747", "SolNode742"],
        ["SolNode742", "SolNode741"],
    ],
    "zariman": [
        ["SolNode230", "SolNode232"],
        ["SolNode232", "SolNode231"],
        ["SolNode232", "SolNode235"],
        ["SolNode235", "SolNode233"],
    ],
}

RESOURCE_SOURCE_PATHS = {
    "alloy": "itens/recursos/alloy-plate.png",
    "argon": "itens/recursos/argon-crystal.png",
    "cell": "itens/recursos/celula-orokin.png",
    "circuits": "itens/recursos/circuits.png",
    "control": "itens/recursos/control-module.png",
    "cryotic": "itens/recursos/cryotic.png",
    "detonite": "itens/recursos/detonite-ampule.png",
    "ferrite": "itens/recursos/ferrite.png",
    "fieldron": "itens/recursos/fieldron-sample.png",
    "gallium": "itens/recursos/tertium.png",
    "hexenon": "itens/recursos/hexenon.png",
    "lanthorn": "itens/recursos/entrati-lanthorn.png",
    "morphics": "itens/recursos/morphics.png",
    "mutagen": "itens/recursos/mutagen-sample.png",
    "nano": "itens/recursos/nano-spores.png",
    "neural": "itens/recursos/neural-sensors.png",
    "neurodes": "itens/recursos/neurodes.png",
    "oxium": "itens/recursos/oxium.png",
    "plastids": "itens/recursos/plastideos.png",
    "polymer": "itens/recursos/polymer-bundle.png",
    "rubedo": "itens/recursos/tasoma-spore.png",
    "salvage": "itens/recursos/salvage.png",
    "tellurium": "itens/recursos/tellurium.png",
    "thrax": "itens/recursos/thrax-plasm.png",
    "voidgel": "itens/recursos/voidgel-orb.png",
}

BOSS_ENEMIES = {
    "SolNode108": [("Captain Vor", "Grineer")],
    "SolNode104": [("Jackal", "Corpus")],
    "SolNode24": [("Councilor Vay Hek", "Grineer")],
    "SolNode99": [("Lt Lech Kril", "Grineer")],
    "SettlementNode20": [("The Sergeant", "Corpus")],
    "SolNode712": [("Lephantis", "Infestação")],
    "SolNode713": [("Zealoid Prelate", "Infestação")],
    "SolNode144": [("Lt Lech Kril", "Grineer"), ("Captain Vor", "Grineer")],
    "SolNode53": [("Alad V", "Corpus")],
    "SolNode740": [("Amalgam Alkonost", "Sentient")],
    "SolNode210": [("Raptor", "Corpus")],
    "SolNode32": [("General Sargas Ruk", "Grineer")],
    "SolNode105": [("Tyl Regor", "Grineer")],
    "SolNode127": [("Hyena Ng", "Corpus"), ("Hyena Th", "Corpus")],
    "SolNode51": [("Ambulas", "Corpus")],
    "SolNode193": [("Kela De Thaym", "Grineer")],
}

FACTION_ENEMIES_POOL = {
    "Grineer": ["Lancer", "Frontier Lancer", "Heavy Gunner", "Bombard", "Butcher"],
    "Corpus": ["Crewman", "Elite Crewman", "Corpus Tech", "Nullifier Crewman", "Moa"],
    "Infestação": ["Charger", "Leaper", "Runner", "Ancient Disruptor", "Toxic Ancient"],
    "Orokin": ["Corrupted Lancer", "Corrupted Crewman", "Corrupted Heavy Gunner", "Corrupted Ancient"],
    "Sentient": ["Battalyst", "Conculyst", "Symbilyst"],
    "Grineer Kuva": ["Kuva Lancer", "Kuva Heavy Gunner", "Kuva Bombard"],
    "Orokin / Sentient": ["Corrupted Lancer", "Corrupted Heavy Gunner", "Battalyst"],
    "Grineer / Corpus / Void": ["Kuva Trokarian", "Thrax Centurion", "Corrupted Heavy Gunner"],
}

ENDLESS_MODES = {
    2: ("minutos", "A cada 5 minutos", ["5 min", "10 min", "15 min", "20 min"]),
    8: ("ondas", "A cada 5 ondas", ["Onda 5", "Onda 10", "Onda 15", "Onda 20"]),
    13: ("rodadas", "A cada rodada", ["Rodada 1", "Rodada 2", "Rodada 3", "Rodada 4"]),
    17: ("escavadoras", "A cada escavadora", ["Escav. 1", "Escav. 2", "Escav. 3", "Escav. 4"]),
    21: ("rodadas", "A cada rodada", ["Rodada 1", "Rodada 2", "Rodada 3", "Rodada 4"]),
    27: ("esquadroes", "A cada 2 esquadrões", ["2 esq.", "4 esq.", "6 esq.", "8 esq."]),
}

THREE_STAGE_MODES = {
    4: ("caches", "Recompensas por cache", ["Cache 1", "Cache 2", "Cache 3"]),
    7: ("cofres", "Recompensas por cofre de dados", ["Cofre 1", "Cofre 2", "Cofre 3"]),
    26: ("caches", "Caches do Assalto", ["Rotação A", "Rotação B", "Rotação C"]),
    33: ("conduites", "Tabela da Interferência", ["Rotação A", "Rotação B", "Rotação C"]),
    34: ("rupturas", "A cada 3 rupturas", ["Rotação A", "Rotação B", "Rotação C"]),
    35: ("exolizers", "A cada 4 exolizers", ["Rotação A", "Rotação B", "Rotação C"]),
    36: ("rodadas", "A cada rodada", ["Rotação A", "Rotação B", "Rotação C"]),
    41: ("etapas", "Defesa de Santuário", ["Rotação A", "Rotação B", "Rotação C"]),
}

RARITY_PT = {
    "Common": "Comum",
    "Uncommon": "Incomum",
    "Rare": "Raro",
    "Legendary": "Lendário",
}


def slugify(text):
    norm = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode("ascii").lower()
    slug = re.sub(r"[^a-z0-9]+", "-", norm).strip("-")
    return slug or "item"


def fetch_cached(endpoint):
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    path = CACHE_DIR / endpoint
    if not path.exists():
        req = urllib.request.Request(DROPS_BASE + endpoint, headers={"User-Agent": "ArquivoPrime/1.0"})
        with urllib.request.urlopen(req, timeout=25) as resp:
            path.write_bytes(resp.read())
    with path.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def build_icon_lookup():
    with INDEX_PATH.open("r", encoding="utf-8") as fh:
        idx = json.load(fh)
    by_name = {}
    for entry in idx:
        rel = entry["arquivo"]
        for it in entry.get("itens", []):
            name = it.get("nome", "").strip().lower()
            if name and name not in by_name:
                by_name[name] = rel
        stem = os.path.splitext(os.path.basename(rel))[0].replace("-", " ").lower()
        if stem not in by_name:
            by_name[stem] = rel
    return by_name


def pick_relic_icon(item_name):
    low = item_name.lower()
    if low.startswith("lith "):
        return "itens/reliquias/reliclitha.png"
    if low.startswith("meso "):
        return "itens/reliquias/relicmesoa.png"
    if low.startswith("neo "):
        return "itens/reliquias/relicneoa.png"
    if low.startswith("axi "):
        return "itens/reliquias/relicaxia.png"
    if low.startswith("requiem "):
        return "itens/reliquias/relicimmortala.png"
    return "itens/recursos/void-relic.png"


class IconRegistry:
    def __init__(self, by_name):
        self.by_name = by_name
        self.map = {}  # src_rel -> web_rel

    def resolve_source(self, item_name, fallback_kind="mod"):
        if not item_name:
            return "itens/mods/vitality.jpg"
        low = item_name.strip().lower()

        if "relic" in low:
            return pick_relic_icon(item_name)
        if re.search(r"\bendo\b", low) or "avionics endo" in low:
            return "itens/endo/alertfusionbundlelarge.png"
        if "credit" in low or low.startswith("return:"):
            return "itens/diagramas/creditchiplargeblueprint.png"
        if low == "aya":
            return "itens/interface/aya.png"
        if "lavan " in low or "vidar " in low:
            return "itens/recursos/railjack.png"

        no_qty = re.sub(r"^\d+x\s+", "", low).strip()
        # Resource alias fixes matching PublicExport
        aliases = {
            "rubedo": "tasoma spore",
            "gallium": "tertium",
            "orokin cell": "celula orokin",
            "plastids": "plastideos",
            "encrypted journal fragment": "cipher",
        }
        if no_qty in aliases and aliases[no_qty] in self.by_name:
            return self.by_name[aliases[no_qty]]

        if no_qty in self.by_name:
            return self.by_name[no_qty]
        if low in self.by_name:
            return self.by_name[low]

        # Blueprint / part / scene / cache matching
        no_bp = re.sub(r"\s+blueprint$", "", no_qty).strip()
        if no_bp in self.by_name:
            return self.by_name[no_bp]

        no_part = re.sub(
            r"\s+(blueprint|neuroptics|chassis|systems|barrel|receiver|stock|blade|handle|grip|string|lower limb|upper limb|carapace|cerebrum|scene)$",
            "",
            no_bp,
        ).strip()
        if no_part in self.by_name:
            return self.by_name[no_part]

        if fallback_kind == "blueprint":
            return "itens/diagramas/creditchiplargeblueprint.png"
        if fallback_kind == "resource":
            return "itens/recursos/ferrite.png"
        return "itens/mods/vitality.jpg"

    def register(self, rel_src):
        if rel_src in self.map:
            return self.map[rel_src]
        full_src = IMGS_ROOT / rel_src
        if not full_src.exists():
            rel_src = "itens/mods/vitality.jpg"
            full_src = IMGS_ROOT / rel_src
        if rel_src in self.map:
            return self.map[rel_src]
        cat = Path(rel_src).parts[1] if len(Path(rel_src).parts) > 1 else "item"
        out_name = f"{slugify(cat)}-{slugify(Path(rel_src).stem)}.webp"
        # Avoid hash collisions if different categories have same stem
        existing_targets = set(self.map.values())
        web_rel = f"./assets/itens/{out_name}"
        if web_rel in existing_targets:
            out_name = f"{slugify('-'.join(Path(rel_src).parts[1:]))}.webp"
            web_rel = f"./assets/itens/{out_name}"
        self.map[rel_src] = web_rel
        return web_rel

    def icon_for_item(self, item_name, fallback_kind="mod"):
        return self.register(self.resolve_source(item_name, fallback_kind=fallback_kind))

    def export_all_webp(self):
        ASSETS_ITEMS.mkdir(parents=True, exist_ok=True)
        # Limpa antigos
        for old in ASSETS_ITEMS.glob("*"):
            old.unlink()
        for rel_src, web_rel in sorted(self.map.items()):
            src = IMGS_ROOT / rel_src
            dst = STATIC_BETA / web_rel.lstrip("./")
            with Image.open(src) as im:
                im_rgba = im.convert("RGBA")
                im_rgba.thumbnail((72, 72), Image.Resampling.LANCZOS)
                im_rgba.save(dst, format="WEBP", quality=86, method=6)


def find_mission_reward_entry(mr_sys, node_name):
    if not mr_sys:
        return None
    if node_name in mr_sys:
        return mr_sys[node_name]
    low = node_name.lower()
    # Try case-insensitive or "(Caches)" suffix
    for k, val in mr_sys.items():
        kl = k.lower()
        if kl == low or kl.startswith(low + " ("):
            return val
    return None


def fmt_chance(val):
    if val is None:
        return "—"
    return f"{val:.2f}%".replace(".", ",")


def normalize_reward_row(row, icons, fallback_kind="mod"):
    name = (row.get("itemName") or row.get("modName") or "").strip()
    return {
        "icon": icons.icon_for_item(name, fallback_kind=fallback_kind),
        "name": name,
        "chance": fmt_chance(row.get("chance")),
        "rarity": RARITY_PT.get(row.get("rarity", ""), row.get("rarity", "")),
    }


def extract_bounties(bounty_list, icons):
    tiers = []
    for tier in bounty_list:
        rotations = {}
        for rot_key in ("A", "B", "C"):
            rows = tier.get("rewards", {}).get(rot_key, [])
            if rows:
                rotations[rot_key] = [normalize_reward_row(r, icons) for r in rows]
        if rotations:
            tiers.append({
                "level": re.sub(r"\s+", " ", tier.get("bountyLevel", "Caçada")).strip(),
                "rotations": rotations,
            })
    return tiers


def build_enemy_index(enemy_mods, enemy_bps):
    by_name = {}
    for entry in enemy_mods["enemyModTables"]:
        key = entry["enemyName"].strip().lower()
        by_name.setdefault(key, {"name": entry["enemyName"].strip(), "mods": [], "items": []})
        by_name[key]["mods"].extend(entry.get("mods", []))
    for entry in enemy_bps["enemyBlueprintTables"]:
        key = entry["enemyName"].strip().lower()
        by_name.setdefault(key, {"name": entry["enemyName"].strip(), "mods": [], "items": []})
        by_name[key]["items"].extend(entry.get("items", []))
        by_name[key]["mods"].extend(entry.get("mods", []))
    return by_name


def make_enemy_cards(node, planet_cfg, enemy_idx, icons):
    uid = node["uniqueName"]
    m_idx = node["missionIndex"]
    faction = FACTION_PT.get(node["factionIndex"], planet_cfg["faction"])
    candidates = []
    if m_idx == 0 and uid in BOSS_ENEMIES:
        candidates.extend(BOSS_ENEMIES[uid])
    for ename in FACTION_ENEMIES_POOL.get(faction, FACTION_ENEMIES_POOL["Grineer"]):
        candidates.append((ename, faction))

    cards = []
    seen = set()
    for ename, efaction in candidates:
        key = ename.lower()
        if key in seen:
            continue
        rec = enemy_idx.get(key)
        if not rec:
            continue
        seen.add(key)
        drops = []
        for it in rec["items"][:4]:
            item_n = it.get("itemName", "").strip()
            if not item_n:
                continue
            drops.append({
                "icon": icons.icon_for_item(item_n, fallback_kind="blueprint"),
                "name": item_n,
                "meta": f"Drop oficial · {fmt_chance(it.get('chance'))}",
            })
        # Deduplicate and take top highest-chance mods
        seen_mods = set()
        sorted_mods = sorted(rec["mods"], key=lambda x: -(x.get("chance") or 0))
        for m in sorted_mods:
            mn = (m.get("modName") or m.get("itemName") or "").strip()
            if not mn or mn in seen_mods:
                continue
            seen_mods.add(mn)
            drops.append({
                "icon": icons.icon_for_item(mn, fallback_kind="mod"),
                "name": mn,
                "meta": f"Drop oficial · {fmt_chance(m.get('chance'))}",
            })
            if len(drops) >= 4:
                break
        if drops:
            emblem_src = FACTION_ICON.get(efaction, "itens/interface/grineer.png")
            cards.append({
                "name": rec["name"],
                "faction": efaction,
                "emblem": icons.register(emblem_src),
                "drops": drops,
            })
        if len(cards) >= 3:
            break
    return cards


def parse_args(argv=None):
    parser = argparse.ArgumentParser(
        description="Gera dados-reais.json e copia os ativos WebP do Sistema de Origem para /mapa-estelar-beta/."
    )
    parser.add_argument(
        "--acervo",
        help="Caminho do diretório do acervo bruto (padrão: $WARFRAME_ASSETS_DIR ou <repo>/imagens-mapa-estelar).",
    )
    return parser.parse_args(argv)


def configure_acervo_paths(acervo_root):
    global IMGS_ROOT, REGIONS_PATH, INDEX_PATH, PLANETS_SRC
    IMGS_ROOT = acervo_root
    REGIONS_PATH = IMGS_ROOT / "dados/ExportRegions_en.json"
    INDEX_PATH = IMGS_ROOT / "indice-itens-e-planetas.json"
    PLANETS_SRC = IMGS_ROOT / "planetas/recortes-webp"


def validate_acervo_paths():
    missing = [p for p in (IMGS_ROOT, REGIONS_PATH, INDEX_PATH, PLANETS_SRC) if not p.exists()]
    if missing:
        detalhes = "\n  - ".join(str(p) for p in missing)
        print(
            "Erro: acervo bruto de imagens/regiões não encontrado.\n"
            f"O acervo bruto fica fora do Git. Caminho esperado: {IMGS_ROOT}\n"
            f"Itens ausentes:\n  - {detalhes}\n"
            "Informe --acervo /caminho/para/imagens-mapa-estelar ou defina WARFRAME_ASSETS_DIR.",
            file=sys.stderr,
        )
        sys.exit(2)


def main():
    args = parse_args()
    configure_acervo_paths(resolve_acervo_root(args.acervo))
    validate_acervo_paths()

    with REGIONS_PATH.open("r", encoding="utf-8") as fh:
        regions = json.load(fh)["ExportRegions"]

    info = fetch_cached("info.json")
    mr = fetch_cached("missionRewards.json")["missionRewards"]
    cetus = fetch_cached("cetusBountyRewards.json")["cetusBountyRewards"]
    solaris = fetch_cached("solarisBountyRewards.json")["solarisBountyRewards"]
    deimos_b = fetch_cached("deimosRewards.json")["deimosRewards"]
    zariman_b = fetch_cached("zarimanRewards.json")["zarimanRewards"]
    enemy_bps = fetch_cached("enemyBlueprintTables.json")
    enemy_mods = fetch_cached("enemyModTables.json")

    by_name = build_icon_lookup()
    icons = IconRegistry(by_name)
    enemy_idx = build_enemy_index(enemy_mods, enemy_bps)

    bounties_by_node = {
        "SolNode228": extract_bounties(cetus, icons),
        "SolNode129": extract_bounties(solaris, icons),
        "SolNode229": extract_bounties(deimos_b, icons),
    }
    zariman_bounties = extract_bounties(zariman_b, icons)

    # Limpar arquivos antigos em assets/ na raiz e copiar os 19 planetas
    ASSETS_PLANETS.mkdir(parents=True, exist_ok=True)
    for old_root_asset in (STATIC_BETA / "assets").glob("*.*"):
        old_root_asset.unlink()
    for old_p in ASSETS_PLANETS.glob("*"):
        old_p.unlink()

    planets_out = []
    planet_info_out = {}
    missions_out = {}
    stats = {"totalNodes": 0, "mappedNodes": 0, "validateNodes": 0, "withRewards": 0}

    regions_by_sys = {}
    for r in regions:
        regions_by_sys.setdefault(r["systemName"], []).append(r)

    for pcfg in PLANETS_CFG:
        pid = pcfg["id"]
        art_name = pcfg.get("artFile", pid)
        shutil.copy2(PLANETS_SRC / f"{art_name}.webp", ASSETS_PLANETS / f"{pid}.webp")
        planets_out.append({
            "id": pid,
            "name": pcfg["name"],
            "map": pcfg["map"],
            "mobile": pcfg["mobile"],
            "size": pcfg["size"],
            "z": pcfg["z"],
            "color": pcfg["color"],
            "circular": pcfg["circular"],
            "rings": bool(pcfg.get("rings", False)),
            "texture": f"./assets/planetas/{pid}.webp",
        })

        res_list = []
        for res_key, res_name, res_desc in pcfg["resources"]:
            res_icon = icons.register(RESOURCE_SOURCE_PATHS[res_key])
            res_list.append({
                "key": res_key,
                "icon": res_icon,
                "name": res_name,
                "description": res_desc,
            })

        planet_info_out[pid] = {
            "faction": pcfg["faction"],
            "factionEmblem": icons.register(FACTION_ICON.get(pcfg["faction"], "itens/interface/grineer.png")),
            "resources": res_list,
        }

        sys_nodes = regions_by_sys.get(pcfg["systemName"], [])
        pos_map = NODE_POSITIONS.get(pid, {})
        mr_sys = mr.get(pcfg["systemName"], {})
        node_list = []

        for r in sys_nodes:
            uid = r["uniqueName"]
            stats["totalNodes"] += 1
            coords = pos_map.get(uid)
            if coords:
                stats["mappedNodes"] += 1
                pos_obj = {"x": coords[0], "y": coords[1]}
                pos_src = f"referencia-{pid}"
            else:
                stats["validateNodes"] += 1
                pos_obj = None
                pos_src = "a-validar"

            m_idx = r["missionIndex"]
            is_sector = r["nodeType"] == 4
            mode = MISSION_PT.get(m_idx, f"Missão {m_idx}")
            if is_sector and "Setor Negro" not in mode:
                mode = f"{mode} · Setor Negro"

            kind = "standard"
            if is_sector:
                kind = "sector"
            elif m_idx == 0:
                kind = "boss"
            elif m_idx == 8:
                kind = "defense"
            elif m_idx == 28:
                kind = "landscape"
            elif m_idx == 33:
                kind = "disruption"
            elif m_idx in (24, 25) or r["name"] in ("Erpo", "Montes", "Syrtis", "Galilea", "Pandora", "Caelus", "Salacia"):
                kind = "archwing"

            faction = FACTION_PT.get(r["factionIndex"], pcfg["faction"])
            level_str = f"{r['minEnemyLevel']}–{r['maxEnemyLevel']}"

            # Drop tables reais
            reward_bundle = {"kind": "none"}
            preview_items = []
            mr_entry = find_mission_reward_entry(mr_sys, r["name"])

            if uid in bounties_by_node:
                tiers = bounties_by_node[uid]
                reward_bundle = {"kind": "bounties", "tiers": tiers}
                first_items = tiers[0]["rotations"].get("A", [])[:3] if tiers else []
                preview_items = [{"icon": x["icon"], "label": x["name"]} for x in first_items]
            elif mr_entry and mr_entry.get("rewards"):
                raw_rw = mr_entry["rewards"]
                if isinstance(raw_rw, dict) and any(k in raw_rw for k in ("A", "B", "C")):
                    if m_idx in ENDLESS_MODES:
                        unit, label, steps = ENDLESS_MODES[m_idx]
                        rot_tables = {}
                        for rk in ("A", "B", "C"):
                            if rk in raw_rw:
                                rot_tables[rk] = [normalize_reward_row(row, icons) for row in raw_rw[rk]]
                        reward_bundle = {
                            "kind": "rotations",
                            "sequence": "A → A → B → C",
                            "repeat": "20 ondas" if unit == "ondas" else ("20 minutos" if unit == "minutos" else "4 rodadas/escavadoras"),
                            "rewardLabel": label,
                            "steps": [
                                {"label": steps[0], "rotation": "A"},
                                {"label": steps[1], "rotation": "A"},
                                {"label": steps[2], "rotation": "B"},
                                {"label": steps[3], "rotation": "C"},
                            ],
                            "tables": rot_tables,
                        }
                    else:
                        unit, label, steps = THREE_STAGE_MODES.get(m_idx, ("rotacoes", "Recompensas por rotação", ["Rotação A", "Rotação B", "Rotação C"]))
                        rot_tables = {}
                        step_objs = []
                        for i, rk in enumerate(("A", "B", "C")):
                            if rk in raw_rw:
                                rot_tables[rk] = [normalize_reward_row(row, icons) for row in raw_rw[rk]]
                                step_objs.append({"label": steps[min(i, len(steps) - 1)], "rotation": rk})
                        reward_bundle = {
                            "kind": "rotations",
                            "sequence": " → ".join(s["rotation"] for s in step_objs),
                            "repeat": "por estágio/rotação",
                            "rewardLabel": label,
                            "steps": step_objs,
                            "tables": rot_tables,
                        }
                    sample_rows = (
                        reward_bundle["tables"].get("C")
                        or reward_bundle["tables"].get("A")
                        or []
                    )[:3]
                    preview_items = [{"icon": x["icon"], "label": x["name"]} for x in sample_rows]
                elif isinstance(raw_rw, list):
                    rows = [normalize_reward_row(row, icons) for row in raw_rw]
                    reward_bundle = {"kind": "objective", "items": rows}
                    preview_items = [{"icon": x["icon"], "label": x["name"]} for x in rows[:3]]

            if pcfg["id"] == "zariman" and reward_bundle["kind"] == "rotations":
                reward_bundle["bounties"] = zariman_bounties

            if reward_bundle["kind"] != "none":
                stats["withRewards"] += 1

            if not preview_items:
                preview_items = [{"icon": r_it["icon"], "label": r_it["name"]} for r_it in res_list[:3]]

            scene_items = [
                {
                    "icon": r_it["icon"],
                    "name": r_it["name"],
                    "meta": f"Depósito e contêiner de {pcfg['name']} ({r_it['description']})",
                }
                for r_it in res_list
            ]

            node_list.append({
                "id": uid,
                "name": r["name"],
                "mode": mode,
                "faction": faction,
                "level": level_str,
                "masteryReq": r.get("masteryReq", 0),
                "tile": pcfg["tile"],
                "kind": kind,
                "pos": pos_obj,
                "positionSource": pos_src,
                "preview": preview_items,
                "rewards": reward_bundle,
                "enemies": make_enemy_cards(r, pcfg, enemy_idx, icons),
                "scene": scene_items,
            })

        # Priorizar Lith no início da lista da Terra e ordenar por nome/posição
        if pid == "terra":
            node_list.sort(key=lambda n: (0 if n["id"] == "SolNode26" else 1 if n["pos"] else 2, n["name"]))
        else:
            node_list.sort(key=lambda n: (0 if n["pos"] else 1, n["name"]))
        missions_out[pid] = node_list

    icons.export_all_webp()

    modified_iso = datetime.fromtimestamp(info["modified"] / 1000, tz=timezone.utc).strftime("%d/%m/%Y")
    out_data = {
        "meta": {
            "source": "Digital Extremes · ExportRegions & Drop Tables oficiais",
            "dropTablesModified": modified_iso,
            "hash": info.get("hash", ""),
            "planetsCount": len(planets_out),
            "stats": stats,
        },
        "planets": planets_out,
        "junctions": JUNCTIONS,
        "edges": PLANET_EDGES,
        "planetInfo": planet_info_out,
        "missions": missions_out,
    }

    out_path = STATIC_BETA / "dados-reais.json"
    with out_path.open("w", encoding="utf-8") as fh:
        json.dump(out_data, fh, ensure_ascii=False)

    print(
        f"Gerado {out_path} ({out_path.stat().st_size // 1024} KB): "
        f"{len(planets_out)} planetas, {stats['totalNodes']} nós "
        f"({stats['mappedNodes']} no mapa, {stats['validateNodes']} a validar), "
        f"{stats['withRewards']} nós com tabela de missão oficial, "
        f"{len(icons.map)} ícones WebP exportados."
    )


if __name__ == "__main__":
    main()
