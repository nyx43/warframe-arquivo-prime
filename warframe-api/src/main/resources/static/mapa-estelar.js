export const STAR_CHART_PLANETS = [
  { id: "mercurio", nome: "Mercúrio", x: 15, y: 30, size: 40, aliases: ["mercurio"] },
  { id: "venus", nome: "Vênus", x: 16, y: 68, size: 46, aliases: ["venus", "orb vallis"] },
  { id: "terra", nome: "Terra", x: 27, y: 50, size: 50, aliases: ["terra", "cetus"] },
  { id: "lua", nome: "Lua", x: 26, y: 24, size: 42, aliases: ["lua"] },
  { id: "marte", nome: "Marte", x: 37, y: 66, size: 46, aliases: ["marte", "bazar da maroo"] },
  { id: "phobos", nome: "Phobos", x: 38, y: 40, size: 38, aliases: ["phobos"] },
  { id: "ceres", nome: "Ceres", x: 46, y: 78, size: 40, aliases: ["ceres"] },
  { id: "deimos", nome: "Deimos", x: 48, y: 53, size: 46, aliases: ["deimos", "cambion drift", "dark refractory, deimos"] },
  { id: "jupiter", nome: "Júpiter", x: 50, y: 24, size: 54, aliases: ["jupiter"] },
  { id: "europa", nome: "Europa", x: 61, y: 15, size: 40, aliases: ["europa"] },
  { id: "saturno", nome: "Saturno", x: 61, y: 38, size: 54, aliases: ["saturno"] },
  { id: "urano", nome: "Urano", x: 63, y: 64, size: 48, aliases: ["urano"] },
  { id: "netuno", nome: "Netuno", x: 74, y: 78, size: 46, aliases: ["netuno"] },
  { id: "plutao", nome: "Plutão", x: 75, y: 48, size: 44, aliases: ["plutao"] },
  { id: "sedna", nome: "Sedna", x: 87, y: 36, size: 42, aliases: ["sedna"] },
  { id: "eris", nome: "Éris", x: 87, y: 68, size: 44, aliases: ["eris"] },
  { id: "void", nome: "Void", x: 73, y: 22, size: 50, aliases: ["void"] },
  { id: "kuva-fortress", nome: "Fortaleza Kuva", x: 88, y: 16, size: 44, aliases: ["kuva fortress"] },
  { id: "proxima-do-veu", nome: "Próxima do Véu", x: 92, y: 52, size: 44, aliases: ["proxima do veu"] },
  { id: "santuario", nome: "Santuário", x: 50, y: 88, size: 40, aliases: ["sanctuary", "santuario"] },
  { id: "zariman", nome: "Zariman", x: 26, y: 86, size: 44, aliases: ["zariman"] },
  { id: "duviri", nome: "Duviri", x: 12, y: 86, size: 40, aliases: ["duviri"] },
  { id: "hollvania", nome: "Höllvania", x: 38, y: 14, size: 42, aliases: ["hollvania"] },
];

export const STAR_CHART_LINKS = [
  ["mercurio", "venus"],
  ["venus", "terra"],
  ["terra", "lua"],
  ["terra", "marte"],
  ["terra", "zariman"],
  ["zariman", "duviri"],
  ["marte", "phobos"],
  ["marte", "ceres"],
  ["marte", "deimos"],
  ["phobos", "void"],
  ["phobos", "hollvania"],
  ["ceres", "jupiter"],
  ["jupiter", "europa"],
  ["jupiter", "saturno"],
  ["saturno", "urano"],
  ["urano", "netuno"],
  ["netuno", "plutao"],
  ["plutao", "eris"],
  ["plutao", "sedna"],
  ["sedna", "kuva-fortress"],
  ["sedna", "void"],
  ["plutao", "proxima-do-veu"],
  ["deimos", "santuario"],
];

export const COMMUNITY_META_NODES = [
  {
    key: "void:hepit",
    planetId: "void",
    nome: "Hepit",
    eras: ["Lith"],
    priority: 100,
    tag: "★ Meta Lith (~1 min)",
    reason: "Captura mais rápida do jogo (~45s–1 min); cerca de 93% de chance de relíquia Lith + chance de Aya.",
  },
  {
    key: "void:ukko",
    planetId: "void",
    nome: "Ukko",
    eras: ["Meso", "Neo"],
    priority: 98,
    tag: "★ Meta Meso/Neo (~1 min)",
    reason: "Captura ultra rápida no Void: sorteia entre todas as Meso e Neo do pool padrão + chance de Aya.",
  },
  {
    key: "marte:olympus",
    planetId: "marte",
    nome: "Olympus",
    eras: ["Lith", "Meso"],
    priority: 94,
    tag: "★ Meta Meso focado (Rot. C)",
    reason: "Interrupção rápida em Marte: ideal para focar só em Meso (Rotação C) sem dividir com Neo.",
  },
  {
    key: "urano:ur",
    planetId: "urano",
    nome: "Ur",
    eras: ["Meso", "Neo"],
    priority: 92,
    tag: "★ Meta Neo focado",
    reason: "Interrupção rápida em Urano: método favorito para farmar Neo sem misturar com Meso.",
  },
  {
    key: "lua:apollo",
    planetId: "lua",
    nome: "Apollo",
    eras: ["Axi", "Neo"],
    priority: 96,
    tag: "★ Meta Axi garantido",
    reason: "Padrão-ouro da comunidade para Axi (Rotação B/C com 3–4 conduítes defendidos).",
  },
  {
    key: "deimos:armatus",
    planetId: "deimos",
    nome: "Armatus",
    eras: ["Meso", "Neo", "Axi"],
    priority: 88,
    tag: "★ Interrupção rápida (Sanctum)",
    reason: "Ritmo ágil de conduítes no Sanctum Anatomica com relíquias já nas rotações iniciais.",
  },
  {
    key: "jupiter:io",
    planetId: "jupiter",
    nome: "Io",
    eras: ["Meso", "Neo"],
    priority: 82,
    tag: "★ Clássico Meso (Defesa A)",
    reason: "Mapa aberto pequeno: 5–10 ondas rápidas na Rotação A com ótima chance de Meso.",
  },
  {
    key: "saturno:helene",
    planetId: "saturno",
    nome: "Helene",
    eras: ["Meso", "Neo"],
    priority: 80,
    tag: "★ Clássico Meso + XP",
    reason: "Defesa compacta muito usada para farmar Meso (Rotação A) enquanto upa equipamentos.",
  },
  {
    key: "eris:xini",
    planetId: "eris",
    nome: "Xini",
    eras: ["Neo", "Axi"],
    priority: 76,
    tag: "Alternativa Axi/Neo",
    reason: "Interceptação estável quando o objetivo é acumular Neo/Axi em esquadrão.",
  },
  {
    key: "sedna:kappa",
    planetId: "sedna",
    nome: "Kappa",
    eras: ["Meso", "Neo", "Axi"],
    priority: 74,
    tag: "Interrupção alternativa",
    reason: "Alternativa rápida de Interrupção em Sedna com pool compartilhado.",
  },
  {
    key: "terra:cetus-aya",
    planetId: "terra",
    nome: "Cetus",
    eras: ["Aya"],
    priority: 85,
    tag: "★ Farm de Aya (Contratos)",
    reason: "Contratos de nível alto em Cetus têm etapas com ótima chance de Aya para trocar na Varzia.",
  },
  {
    key: "venus:orb-vallis-aya",
    planetId: "venus",
    nome: "Orb Vallis",
    eras: ["Aya"],
    priority: 84,
    tag: "★ Farm de Aya (Contratos)",
    reason: "Contratos de Fortuna oferecem múltiplas etapas rápidas com Aya.",
  },
];

const PLANETS_BY_ID = new Map(STAR_CHART_PLANETS.map((planet) => [planet.id, planet]));
const REGION_TO_PLANET = new Map();
for (const planet of STAR_CHART_PLANETS) {
  for (const alias of planet.aliases) {
    REGION_TO_PLANET.set(alias, planet.id);
  }
}

const META_BY_KEY = new Map(COMMUNITY_META_NODES.map((meta) => [meta.key, meta]));

function plain(value) {
  return String(value ?? "").normalize("NFD").replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("pt-BR").trim();
}

export function resolvePlanetIdForSource(source) {
  const region = plain(source?.regiao);
  if (region && REGION_TO_PLANET.has(region)) {
    return REGION_TO_PLANET.get(region);
  }
  const name = plain(source?.nome);
  if (name.startsWith("void storm")) {
    if (name.includes("saturn")) return "saturno";
    if (name.includes("neptune")) return "netuno";
    if (name.includes("venus")) return "venus";
    if (name.includes("earth")) return "terra";
    if (name.includes("pluto")) return "plutao";
    if (name.includes("veil")) return "proxima-do-veu";
  }
  if (name.startsWith("faceoff:")) return "hollvania";
  if (name === "hemocyte") return "deimos";
  if (name.startsWith("kuva ")) return "kuva-fortress";
  return null;
}

export function findCommunityMeta(planetId, source) {
  if (!planetId || !source) return null;
  const nodeName = plain(source.nome);
  const direct = META_BY_KEY.get(`${planetId}:${nodeName}`);
  if (direct) return direct;
  if (source.tipo === "varzia") {
    return {
      key: "marte:varzia",
      planetId: "marte",
      nome: "Varzia · Bazar da Maroo",
      priority: 95,
      tag: "★ Troca direta por Aya",
      reason: "Relíquia em rotação da Prime Resurgence: compre diretamente com 1 Aya sem depender de RNG de missão.",
    };
  }
  if (source.tipo === "baro") {
    return {
      key: "baro",
      planetId,
      nome: source.nome,
      priority: 90,
      tag: "Oferta do Baro Ki'Teer",
      reason: "Compra direta por Ducados e Créditos enquanto o mercador estiver ativo.",
    };
  }
  if (source.tipo === "contrato" && (source.chance ?? 0) >= 15) {
    return {
      key: `${planetId}:contrato`,
      planetId,
      nome: source.nome,
      priority: 72,
      tag: "Contrato focado",
      reason: "Tabela de contrato com pool bem menor que missões comuns, elevando a chance da relíquia específica.",
    };
  }
  return null;
}

function defaultIsCurrent(source) {
  if (source.tipo === "missao") return true;
  if (source.tipo === "contrato") return !source.rotacao || Date.parse(source.ate) > Date.now();
  return (source.tipo === "varzia" || source.tipo === "baro") && Date.parse(source.ate) > Date.now();
}

function classifyRelicPool(relic, activeSources, ayaPlanetsCount) {
  if (!activeSources.length) {
    return {
      poolKind: "vaulted",
      poolTitle: "Fora da rotação atual (Vaulted)",
      poolExplanation:
        "Esta relíquia não cai em missões no momento. Você ainda pode abrir as cópias que já tem no estoque ou negociar com outros jogadores.",
    };
  }

  const types = new Set(activeSources.map((s) => s.tipo));
  const modes = new Set(activeSources.map((s) => plain(s.modo)));

  if (types.size === 1 && types.has("varzia")) {
    return {
      poolKind: "varzia",
      poolTitle: "Exceção: Prime Resurgence (Varzia)",
      poolExplanation:
        `Não dropa aleatoriamente em missões comuns: compre diretamente com a Varzia no Bazar da Maroo (Marte) usando Aya. Destacamos também ${ayaPlanetsCount} regiões onde farmar Aya agora.`,
    };
  }

  if (types.size === 1 && types.has("baro")) {
    return {
      poolKind: "baro",
      poolTitle: "Exceção: Exclusiva do Baro Ki'Teer",
      poolExplanation:
        "Não cai em missões normais — só aparece quando o Baro traz esta relíquia em troca de Ducados e Créditos.",
    };
  }

  const onlyCaches = [...modes].every((m) => m.includes("cache"));
  if (onlyCaches) {
    return {
      poolKind: "railjack-exclusive",
      poolTitle: "Exceção: Pool exclusivo de Caches / Railjack",
      poolExplanation:
        "Diferente das relíquias padrão da mesma era, esta relíquia NÃO entra em capturas rápidas como Hepit ou Ukko — ela aparece apenas em Caches específicos (incluindo Railjack).",
    };
  }

  const hasUkkoOrHepit = activeSources.some((s) => ["hepit", "ukko"].includes(plain(s.nome)));
  const hasOlympus = activeSources.some((s) => plain(s.nome) === "olympus");
  const hasApollo = activeSources.some((s) => plain(s.nome) === "apollo");

  if (relic.era === "Meso" && hasUkkoOrHepit && !hasOlympus) {
    return {
      poolKind: "partial-pool",
      poolTitle: "Pool da era Meso (com variação de nós)",
      poolExplanation:
        "Normalmente as missões sorteiam entre várias relíquias ativas da mesma era (sem local exclusivo para uma só). Porém há diferenças por rotação: esta Meso entra em Ukko (Void), Io (Júpiter), Helene (Saturno) e Armatus (Deimos), mas não aparece na rotação C de Olympus (Marte).",
    };
  }

  if (hasUkkoOrHepit || hasApollo || activeSources.length >= 20) {
    return {
      poolKind: "normal-pool",
      poolTitle: `Pool compartilhado da era ${relic.era}`,
      poolExplanation:
        `Você está certo: missões comuns sorteiam aleatoriamente entre as relíquias ativas da era ${relic.era}, então o segredo é escolher o nó mais rápido por minuto (destacados com ★). Exceções existem para relíquias de Varzia/Aya, Baro, Railjack/Caches e Contratos específicos.`,
    };
  }

  return {
    poolKind: "restricted-pool",
    poolTitle: "Pool restrito / fontes específicas",
    poolExplanation:
      "Esta relíquia aparece apenas em um conjunto reduzido de nós ou contratos no catálogo atual, destacado no mapa abaixo.",
  };
}

export function analyzeRelicFarming(relic, catalogData, isCurrentFn = defaultIsCurrent) {
  const activeSources = (relic?.fontes || []).filter(isCurrentFn);
  const byPlanet = new Map();
  const metaHighlights = [];
  const seenMetaKeys = new Set();

  const addEntry = (planetId, source, extra = {}) => {
    if (!planetId || !PLANETS_BY_ID.has(planetId)) return;
    const meta = extra.meta ?? findCommunityMeta(planetId, source);
    const entry = {
      source,
      planetId,
      meta,
      isAyaRoute: Boolean(extra.isAyaRoute),
    };
    if (!byPlanet.has(planetId)) byPlanet.set(planetId, []);
    byPlanet.get(planetId).push(entry);
    if (meta && !seenMetaKeys.has(meta.key)) {
      seenMetaKeys.add(meta.key);
      metaHighlights.push(entry);
    }
  };

  for (const source of activeSources) {
    const planetId = resolvePlanetIdForSource(source);
    addEntry(planetId, source);
  }

  // Se estiver na Varzia (Aya), adiciona rotas de farm de Aya do catálogo no mapa!
  let ayaPlanetsCount = 0;
  if (activeSources.some((s) => s.tipo === "varzia") && Array.isArray(catalogData?.aya)) {
    const ayaPlanets = new Set();
    let ayaBounties = catalogData.aya
      .filter((s) => isCurrentFn(s) && s.tipo === "contrato");
    const activeRegions = new Set(ayaBounties.map((s) => plain(s.regiao)));
    for (const openWorld of ["cetus", "orb vallis", "cambion drift"]) {
      if (!activeRegions.has(openWorld)) {
        const bestFallback = catalogData.aya
          .filter((s) => s.tipo === "contrato" && plain(s.regiao) === openWorld)
          .sort((a, b) => (b.chance ?? 0) - (a.chance ?? 0))[0];
        if (bestFallback) ayaBounties.push(bestFallback);
      }
    }
    ayaBounties.sort((a, b) => (b.chance ?? 0) - (a.chance ?? 0));
    const ayaMissions = catalogData.aya
      .filter((s) => isCurrentFn(s) && s.tipo === "missao")
      .sort((a, b) => (["hepit", "ukko"].includes(plain(b.nome)) ? 1 : 0) - (["hepit", "ukko"].includes(plain(a.nome)) ? 1 : 0) || (b.chance ?? 0) - (a.chance ?? 0))
      .slice(0, 6);

    for (const s of [...ayaBounties.slice(0, 9), ...ayaMissions]) {
      const planetId = resolvePlanetIdForSource(s);
      if (!planetId) continue;
      ayaPlanets.add(planetId);
      const customMeta = ["terra", "venus", "deimos"].includes(planetId) && s.tipo === "contrato"
        ? {
            key: `${planetId}:aya-bounty`,
            planetId,
            nome: s.nome,
            priority: 84,
            tag: "★ Contrato para farmar Aya",
            reason: "Contratos de mundo aberto são uma das fontes mais consistentes de Aya para trocar na Varzia.",
          }
        : undefined;
      addEntry(planetId, s, { isAyaRoute: true, meta: customMeta });
    }
    ayaPlanetsCount = ayaPlanets.size;
  }

  for (const list of byPlanet.values()) {
    list.sort((a, b) =>
      (b.meta?.priority ?? 0) - (a.meta?.priority ?? 0)
      || Number(a.isAyaRoute) - Number(b.isAyaRoute)
      || (b.source.chance ?? 0) - (a.source.chance ?? 0)
    );
  }

  metaHighlights.sort((a, b) => (b.meta?.priority ?? 0) - (a.meta?.priority ?? 0));

  let defaultPlanetId = metaHighlights[0]?.planetId || null;
  if (!defaultPlanetId) {
    let bestPlanet = null;
    let bestChance = -1;
    for (const [planetId, list] of byPlanet.entries()) {
      const top = list[0]?.source?.chance ?? 0;
      if (top > bestChance) {
        bestChance = top;
        bestPlanet = planetId;
      }
    }
    defaultPlanetId = bestPlanet || "void";
  }

  const poolInfo = classifyRelicPool(relic, activeSources, ayaPlanetsCount);

  return {
    relic,
    activeSources,
    byPlanet,
    metaHighlights,
    defaultPlanetId,
    ...poolInfo,
  };
}

export function analyzeEraFarming(eraKey, catalogData, isCurrentFn = defaultIsCurrent) {
  const byPlanet = new Map();
  const metaHighlights = [];
  const seenMetaKeys = new Set();
  const seenNodePerPlanet = new Map();

  if (eraKey === "Aya") {
    const currentAya = (catalogData?.aya || []).filter(isCurrentFn);
    const activeRegions = new Set(currentAya.map((s) => plain(s.regiao)));
    const extraOpenWorld = [];
    for (const openWorld of ["cetus", "orb vallis", "cambion drift"]) {
      if (!activeRegions.has(openWorld)) {
        const best = (catalogData?.aya || [])
          .filter((s) => s.tipo === "contrato" && plain(s.regiao) === openWorld)
          .sort((a, b) => (b.chance ?? 0) - (a.chance ?? 0))
          .slice(0, 2);
        extraOpenWorld.push(...best);
      }
    }
    const listAya = [...currentAya, ...extraOpenWorld];
    for (const s of listAya) {
      const planetId = resolvePlanetIdForSource(s);
      if (!planetId) continue;
      const meta = findCommunityMeta(planetId, s) || (s.tipo === "contrato"
        ? {
            key: `${planetId}:aya-bounty`,
            planetId,
            nome: s.nome,
            priority: 82,
            tag: "★ Farm de Aya (Contrato)",
            reason: "Etapas finais de contratos entregam Aya diretamente para trocar na Varzia.",
          }
        : null);
      if (!byPlanet.has(planetId)) byPlanet.set(planetId, []);
      byPlanet.get(planetId).push({ source: s, planetId, meta, isAyaRoute: true, relicCount: 1 });
      if (meta && !seenMetaKeys.has(meta.key)) {
        seenMetaKeys.add(meta.key);
        metaHighlights.push({ source: s, planetId, meta, isAyaRoute: true });
      }
    }
    for (const list of byPlanet.values()) {
      list.sort((a, b) => (b.meta?.priority ?? 0) - (a.meta?.priority ?? 0) || (b.source.chance ?? 0) - (a.source.chance ?? 0));
    }
    metaHighlights.sort((a, b) => (b.meta?.priority ?? 0) - (a.meta?.priority ?? 0));
    return {
      eraKey,
      byPlanet,
      metaHighlights,
      defaultPlanetId: metaHighlights[0]?.planetId || "terra",
      poolKind: "aya",
      poolTitle: "Onde farmar Aya para a Prime Resurgence",
      poolExplanation:
        "Aya substitui relíquias antigas nas rotações da Varzia: você farma Aya em contratos de mundo aberto (Cetus, Fortuna, Deimos) ou capturas do Void (Hepit/Ukko) e escolhe exatamente a relíquia desejada no Bazar da Maroo.",
    };
  }

  const relics = (catalogData?.reliquias || []).filter((r) => {
    if (eraKey === "Railjack") {
      return (r.fontes || []).some((s) => isCurrentFn(s) && plain(s.modo).includes("cache"));
    }
    return r.era === eraKey && (r.fontes || []).some(isCurrentFn);
  });

  for (const relic of relics) {
    for (const source of (relic.fontes || []).filter(isCurrentFn)) {
      if (eraKey === "Railjack" && !plain(source.modo).includes("cache")) continue;
      const planetId = resolvePlanetIdForSource(source);
      if (!planetId) continue;
      if (!seenNodePerPlanet.has(planetId)) seenNodePerPlanet.set(planetId, new Map());
      const nodeMap = seenNodePerPlanet.get(planetId);
      const nodeKey = `${source.nome}|${source.modo || ""}|${source.rotacao || ""}`;
      if (!nodeMap.has(nodeKey)) {
        const meta = findCommunityMeta(planetId, source);
        const entry = { source, planetId, meta, relicNames: new Set([relic.nome]), relicCount: 1 };
        nodeMap.set(nodeKey, entry);
        if (!byPlanet.has(planetId)) byPlanet.set(planetId, []);
        byPlanet.get(planetId).push(entry);
        if (meta && !seenMetaKeys.has(meta.key)) {
          seenMetaKeys.add(meta.key);
          metaHighlights.push(entry);
        }
      } else {
        const existing = nodeMap.get(nodeKey);
        existing.relicNames.add(relic.nome);
        existing.relicCount = existing.relicNames.size;
      }
    }
  }

  for (const list of byPlanet.values()) {
    list.sort((a, b) => (b.meta?.priority ?? 0) - (a.meta?.priority ?? 0) || (b.source.chance ?? 0) - (a.source.chance ?? 0));
  }
  metaHighlights.sort((a, b) => (b.meta?.priority ?? 0) - (a.meta?.priority ?? 0));

  const isRailjack = eraKey === "Railjack";
  return {
    eraKey,
    byPlanet,
    metaHighlights,
    defaultPlanetId: metaHighlights[0]?.planetId || (isRailjack ? "proxima-do-veu" : "void"),
    poolKind: isRailjack ? "railjack-exclusive" : "normal-pool",
    poolTitle: isRailjack
      ? "Exceção: Relíquias exclusivas de Caches / Railjack"
      : `Pool ativo da era ${eraKey} (${relics.length} relíquias)`,
    poolExplanation: isRailjack
      ? "Algumas relíquias específicas (como Lith C7, Meso N11, Neo V9, Axi S8 e Axi V10) não entram em capturas ou interrupções normais: caem apenas em Caches ou missões do Railjack."
      : `Em geral, missões da era ${eraKey} sorteiam qualquer relíquia ativa da tabela daquele nó. Escolha os nós marcados com ★ para maximizar aberturas por minuto.`,
  };
}

export function renderStarChartMarkup(analysis, {
  selectedPlanetId,
  compact = false,
  h,
  percent,
  sourceDescription,
}) {
  const activePlanetId = analysis.byPlanet.has(selectedPlanetId)
    ? selectedPlanetId
    : analysis.defaultPlanetId;
  const selectedPlanet = PLANETS_BY_ID.get(activePlanetId) || STAR_CHART_PLANETS[0];
  const planetEntries = analysis.byPlanet.get(activePlanetId) || [];

  const svgLines = STAR_CHART_LINKS.map(([fromId, toId]) => {
    const a = PLANETS_BY_ID.get(fromId);
    const b = PLANETS_BY_ID.get(toId);
    if (!a || !b) return "";
    const bothActive = analysis.byPlanet.has(fromId) && analysis.byPlanet.has(toId);
    return `<line x1="${a.x * 10}" y1="${a.y * 5.6}" x2="${b.x * 10}" y2="${b.y * 5.6}"
      class="starchart-link ${bothActive ? "is-lit" : ""}" />`;
  }).join("");

  const planetButtons = STAR_CHART_PLANETS.map((planet) => {
    const entries = analysis.byPlanet.get(planet.id) || [];
    const isActive = entries.length > 0;
    const hasMeta = entries.some((e) => Boolean(e.meta));
    const isSelected = planet.id === activePlanetId;
    const size = compact ? Math.round(planet.size * 0.82) : planet.size;
    const classes = [
      "planet-node",
      isActive ? "is-active" : "is-dimmed",
      hasMeta ? "is-meta" : "",
      isSelected ? "is-selected" : "",
    ].filter(Boolean).join(" ");

    return `<button type="button" class="${classes}" data-select-planet="${h(planet.id)}"
      style="left:${planet.x}%;top:${planet.y}%;--planet-size:${size}px"
      aria-pressed="${isSelected}"
      aria-label="${h(planet.nome)}${isActive ? ` (${entries.length} fontes)` : " (sem drop desta seleção)"}">
      <span class="planet-orb">
        <img src="/art/planetas/${h(planet.id)}.webp" alt="" loading="lazy" decoding="async">
        ${hasMeta ? '<span class="planet-meta-pin" title="Rota rápida recomendada pela comunidade">★</span>' : ""}
        ${isActive ? `<span class="planet-drop-count">${entries.length}</span>` : ""}
      </span>
      <span class="planet-name">${h(planet.nome)}</span>
    </button>`;
  }).join("");

  const metaPills = analysis.metaHighlights.slice(0, 5).map(({ source, planetId, meta }) => {
    const p = PLANETS_BY_ID.get(planetId);
    const isCurrentPlanet = planetId === activePlanetId;
    return `<button type="button" class="meta-route-card ${isCurrentPlanet ? "is-active" : ""}" data-select-planet="${h(planetId)}">
      <img src="/art/planetas/${h(planetId)}.webp" alt="" loading="lazy">
      <span class="meta-route-copy">
        <small>${h(meta.tag)}</small>
        <strong>${h(source.nome)} · ${h(p?.nome || source.regiao || "")}</strong>
        <span>${h(source.modo || "Oferta")}${source.rotacao ? ` · Rot. ${h(source.rotacao)}` : ""} · ${source.aya != null ? `${source.aya} Aya` : percent(source.chance)}</span>
      </span>
    </button>`;
  }).join("");

  const inspectorRows = planetEntries.slice(0, 8).map(({ source, meta, isAyaRoute, relicCount }) => {
    let rewardLabel = percent(source.chance);
    let currencyIcon = "";
    if (source.aya != null) {
      rewardLabel = `${source.aya} Aya`;
      currencyIcon = '<img class="currency-icon" src="/art/icones/aya.webp" alt="">';
    } else if (source.ducados != null) {
      rewardLabel = `${source.ducados} ducados`;
      currencyIcon = '<img class="currency-icon" src="/art/icones/ducat.webp" alt="">';
    } else if (isAyaRoute) {
      currencyIcon = '<img class="currency-icon" src="/art/icones/aya.webp" alt="">';
    }

    return `<div class="planet-mission-row ${meta ? "is-meta" : ""}">
      <div class="planet-mission-main">
        <div class="planet-mission-title">
          <strong>${h(source.nome)}</strong>
          ${meta ? `<span class="meta-tag">${h(meta.tag)}</span>` : ""}
          ${isAyaRoute ? '<span class="meta-tag aya-tag">Farm de Aya</span>' : ""}
        </div>
        <small>${h(sourceDescription(source))}${relicCount > 1 ? ` · ${relicCount} relíquias no pool` : ""}</small>
        ${meta?.reason ? `<p class="meta-reason">${h(meta.reason)}</p>` : ""}
      </div>
      <div class="planet-mission-chance">${currencyIcon}<b>${h(rewardLabel)}</b></div>
    </div>`;
  }).join("");

  return `<div class="starchart-module ${compact ? "is-compact" : "is-full"}">
    <div class="pool-callout ${h(analysis.poolKind)}">
      <strong>${h(analysis.poolTitle)}</strong>
      <p>${h(analysis.poolExplanation)}</p>
    </div>

    ${metaPills ? `<div class="meta-routes-strip" aria-label="Rotas mais rápidas da comunidade">${metaPills}</div>` : ""}

    <div class="starchart-viewport">
      <div class="starchart-stage" role="region" aria-label="Mapa interativo do Sistema de Origem">
        <svg class="starchart-svg" viewBox="0 0 1000 560" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <radialGradient id="sun-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stop-color="#ffe7a3" stop-opacity="0.95"/>
              <stop offset="35%" stop-color="#e8b254" stop-opacity="0.35"/>
              <stop offset="100%" stop-color="#e8b254" stop-opacity="0"/>
            </radialGradient>
          </defs>
          <circle cx="52" cy="280" r="88" fill="url(#sun-glow)"/>
          <circle cx="52" cy="280" r="18" fill="#ffd984"/>
          <ellipse cx="52" cy="280" rx="220" ry="200" class="starchart-orbit"/>
          <ellipse cx="52" cy="280" rx="430" ry="255" class="starchart-orbit"/>
          <ellipse cx="52" cy="280" rx="680" ry="272" class="starchart-orbit"/>
          <ellipse cx="52" cy="280" rx="900" ry="285" class="starchart-orbit"/>
          ${svgLines}
        </svg>
        ${planetButtons}
      </div>
    </div>

    <div class="planet-inspector">
      <div class="planet-inspector-head">
        <img class="planet-inspector-art" src="/art/planetas/${h(selectedPlanet.id)}.webp" alt="">
        <div>
          <h4>${h(selectedPlanet.nome)}</h4>
          <p>${planetEntries.length
            ? `${planetEntries.length} ${planetEntries.length === 1 ? "fonte ativa neste local" : "fontes ativas neste local"}`
            : "Nenhuma fonte ativa encontrada neste planeta para esta seleção."}</p>
        </div>
        ${compact && analysis.relic ? `<button type="button" class="button button-quiet card-detail-btn" data-open-map-relic="${h(analysis.relic.id)}">Abrir Mapa em tela cheia</button>` : ""}
      </div>
      ${inspectorRows
        ? `<div class="planet-mission-list">${inspectorRows}</div>`
        : `<p class="planet-empty-note">Clique em um planeta iluminado no mapa (especialmente os marcados com ★) para ver as missões e chances.</p>`}
    </div>
  </div>`;
}
