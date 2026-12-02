import { createChart } from "./cena.js";

const byId = (id) => document.getElementById(id);
const chartRoot = byId("map");
const planetNodes = byId("planet-nodes");
const missionNodes = byId("mission-nodes");
const resources = byId("resources");
const preview = byId("node-preview");
const detail = byId("mission-panel");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const noHoverQuery = matchMedia("(hover: none)");
const format = new Intl.NumberFormat("pt-BR");

function icon(src) {
  return `<img class="item-icon item-icon-img" src="${src}" alt="" loading="eager" decoding="async">`;
}

async function boot() {
  const response = await fetch("./dados-reais.json");
  if (!response.ok) {
    throw new Error(`Falha ao carregar dados reais (${response.status})`);
  }
  const data = await response.json();
  const { meta, planets, planetInfo, missions } = data;
  const planetById = new Map(planets.map((p) => [p.id, p]));

  if (meta?.dropTablesModified) {
    byId("data-status").innerHTML = `<span aria-hidden="true"></span> Dados oficiais DE · ${meta.dropTablesModified}`;
  }

  let planet = null;
  let mission = null;
  let selectedNode = null;
  let section = "rewards";
  let timeIndex = 0;
  let bountyTierIndex = 0;
  let bountyRotKey = "A";
  let missionLinks = new Map();
  let focusOnArrival = false;
  let lastPointerType = "";

  document.addEventListener("pointerdown", (event) => {
    lastPointerType = event.pointerType || "";
  }, { passive: true });

  document.addEventListener("keydown", () => {
    lastPointerType = "keyboard";
  }, { passive: true });

  const planetLinks = new Map(planets.map((world) => {
    const link = document.createElement("a");
    link.href = `#${world.id}`;
    link.className = `planet-link${world.id === "terra" ? " featured" : ""}`;
    link.textContent = world.name;
    planetNodes.append(link);
    return [world.id, link];
  }));

  function moveMarker(link, point) {
    link.style.left = `${point.x}px`;
    link.style.top = `${point.y}px`;
  }

  const chart = createChart(chartRoot.querySelector(".stage"), data, {
    positionLabels(worlds, nodes) {
      for (const [id, point] of worlds) {
        const link = planetLinks.get(id);
        if (!link) continue;
        moveMarker(link, point);
        link.style.setProperty("--diameter", `${Math.max(20, point.r * 2)}px`);
      }
      for (const [id, point] of nodes) {
        const link = missionLinks.get(id);
        if (link) moveMarker(link, point);
      }
    },
    setFallback(active) { byId("render-mode").hidden = !active; },
    getMissionNodes() { return missions[planet?.id] || []; },
    getSelectedNodeId() { return selectedNode; }
  });

  function makeMissionLinks(list) {
    missionNodes.replaceChildren();
    const mapped = list.filter((node) => node.pos != null);
    missionLinks = new Map(mapped.map((node) => {
      const link = document.createElement("a");
      link.href = `#${planet.id}/${node.id}`;
      link.className = "mission-link";
      link.dataset.kind = node.kind || "standard";
      link.dataset.mission = node.id;
      if (node.labelSide) link.dataset.labelSide = node.labelSide;
      link.setAttribute(
        "aria-label",
        `${node.name}, ${node.mode}, nível ${node.level}${node.masteryReq ? `, Maestria ${node.masteryReq}` : ""}`
      );
      link.innerHTML = `<span class="node-marker" aria-hidden="true"></span><span class="node-name">${node.name}</span>`;
      missionNodes.append(link);
      return [node.id, link];
    }));
  }

  function showPreview(node) {
    if (!node || !planet || mission) return;
    const changed = selectedNode !== node.id;
    selectedNode = node.id;
    for (const [id, link] of missionLinks) link.classList.toggle("is-target", id === selectedNode);
    if (changed && chartRoot.dataset.flight === "false") chart.redraw();

    const hasMissionTable = node.rewards?.kind && node.rewards.kind !== "none";
    preview.innerHTML = `
      <span class="eyebrow">PRÉVIA DA MISSÃO</span>
      <h2>${node.name}</h2>
      <p>${node.mode} · Nível ${node.level}</p>
      <small class="preview-meta">${node.faction} · <code>${node.id}</code>${node.pos == null ? " · posição a validar" : ""}</small>
      <ul class="preview-items">${(node.preview || []).map((it) => `<li>${icon(it.icon)}<span>${it.label}</span></li>`).join("")}</ul>
      <small class="preview-demo-note">${hasMissionTable ? "Tabela oficial da Digital Extremes" : "Recursos do planeta · drops em Inimigos"}</small>
      <a class="quiet-action" href="#${planet.id}/${node.id}">Abrir ficha <span aria-hidden="true">↗</span></a>`;
  }

  function isTouchActivation() {
    return lastPointerType === "touch" || (noHoverQuery.matches && lastPointerType !== "mouse");
  }

  missionNodes.addEventListener("pointerover", (event) => {
    const link = event.target.closest("[data-mission]");
    if (link && event.pointerType !== "touch") {
      lastPointerType = event.pointerType || "mouse";
      showPreview((missions[planet.id] || []).find(({ id }) => id === link.dataset.mission));
    }
  });

  missionNodes.addEventListener("focusin", (event) => {
    const link = event.target.closest("[data-mission]");
    if (link && lastPointerType !== "touch") {
      showPreview((missions[planet.id] || []).find(({ id }) => id === link.dataset.mission));
    }
  });

  missionNodes.addEventListener("click", (event) => {
    const link = event.target.closest("[data-mission]");
    if (!link || !isTouchActivation()) return;
    const node = (missions[planet.id] || []).find(({ id }) => id === link.dataset.mission);
    if (!node) return;
    if (selectedNode !== node.id) {
      event.preventDefault();
      showPreview(node);
      focusOnArrival = false;
    }
  });

  function renderMissionListItem(world, node, showValidateBadge = false) {
    return `<a class="mission-list-link" href="#${world.id}/${node.id}" data-mission-list="${node.id}">
      <span class="mission-list-head">
        <strong>${node.name}</strong>
        ${showValidateBadge ? '<span class="badge-validate">posição a validar</span>' : ""}
      </span>
      <small class="muted">${node.mode} · Nível ${node.level} · <code>${node.id}</code></small>
    </a>`;
  }

  function fillResources(world, list) {
    const info = planetInfo[world.id];
    const mapped = list.filter((node) => node.pos != null);
    const unmapped = list.filter((node) => node.pos == null);

    resources.innerHTML = `
      <span class="eyebrow">${world.name.toUpperCase()}</span>
      <h2>Recursos planetários</h2>
      ${info
        ? `<ul class="resources-list">${info.resources.map((res) => `<li>${icon(res.icon)}<div><strong>${res.name}</strong><small>${res.description}</small></div></li>`).join("")}</ul>`
        : "<p class='muted'>Vista planetária disponível.</p>"}
      ${list.length ? `
        <nav class="missions-catalog" aria-label="Lista de missões">
          <h3>Lista de missões</h3>
          ${unmapped.length ? `
            <div class="unmapped-group">
              <p class="group-caption">Sem posição confirmada nas referências atuais:</p>
              <div class="mission-list-items">${unmapped.map((node) => renderMissionListItem(world, node, true)).join("")}</div>
            </div>` : ""}
          <details class="mapped-list">
            <summary>Nós posicionados no mapa (${format.format(mapped.length)})</summary>
            <div class="mission-list-items">${mapped.map((node) => renderMissionListItem(world, node, false)).join("")}</div>
          </details>
        </nav>` : ""}`;
  }

  resources.addEventListener("pointerover", (event) => {
    const link = event.target.closest("[data-mission-list]");
    if (link && event.pointerType !== "touch") {
      showPreview((missions[planet.id] || []).find(({ id }) => id === link.dataset.missionList));
    }
  });

  resources.addEventListener("focusin", (event) => {
    const link = event.target.closest("[data-mission-list]");
    if (link && lastPointerType !== "touch") {
      showPreview((missions[planet.id] || []).find(({ id }) => id === link.dataset.missionList));
    }
  });

  function rows(items) {
    return `<ul class="rows">${items.map((item) => `<li>${icon(item.icon)}<div><strong class="table-name">${item.name}</strong><small class="muted">${item.meta}</small></div></li>`).join("")}</ul>`;
  }

  function rewardsTable(items, label) {
    return `<table class="rewards" aria-label="${label}">
      <thead><tr><th scope="col">Recompensa</th><th scope="col">Chance</th></tr></thead>
      <tbody>${items.map((row) => `
        <tr>
          <td>
            <span class="table-name">${icon(row.icon)}<span>${row.name}${row.rarity ? `<small class="rarity-tag" data-rarity="${row.rarity}">${row.rarity}</small>` : ""}</span></span>
          </td>
          <td>${row.chance}</td>
        </tr>`).join("")}</tbody>
    </table>`;
  }

  function renderBountiesBlock(tiers) {
    if (!tiers || !tiers.length) return "<p class='muted'>Sem caçadas registradas.</p>";
    const safeTier = tiers[Math.min(bountyTierIndex, tiers.length - 1)];
    const rotKeys = Object.keys(safeTier.rotations);
    if (!rotKeys.includes(bountyRotKey)) bountyRotKey = rotKeys[0] || "A";
    const rowsList = safeTier.rotations[bountyRotKey] || [];
    return `
      <h3>Caçadas oficiais</h3>
      <p class="muted">Selecione o nível de caçada e a rotação para consultar as recompensas reais.</p>
      <div class="bounty-tier-list" role="group" aria-label="Nível de caçada">
        ${tiers.map((t, idx) => `<button type="button" data-bounty-tier="${idx}" aria-pressed="${idx === bountyTierIndex}">${t.level}</button>`).join("")}
      </div>
      <div class="rotation-grid rotation-grid-compact" role="group" aria-label="Rotação da caçada">
        ${rotKeys.map((rk) => `<button type="button" data-bounty-rot="${rk}" aria-pressed="${rk === bountyRotKey}"><strong>${rk}</strong><small>Rotação ${rk}</small></button>`).join("")}
      </div>
      ${rewardsTable(rowsList, `${safeTier.level} · Rotação ${bountyRotKey}`)}`;
  }

  function missionBody() {
    if (section === "enemies") {
      if (!mission.enemies?.length) {
        return `<h3>Inimigos e drops</h3><p class="muted">Sem tabela de inimigos mapeada especificamente para este nó.</p>`;
      }
      return `<h3>Inimigos e drops</h3><p class="muted">Unidades típicas da facção (${mission.faction}) com tabelas oficiais de drop da Digital Extremes. A presença exata de cada unidade neste nó específico ainda está em validação.</p>
        ${mission.enemies.map((enemy, index) => `<details class="enemy-row"${index === 0 ? " open" : ""}>
          <summary><span class="enemy-head"><img class="enemy-emblem-img" src="${enemy.emblem}" alt="" loading="eager">
          <span><strong class="enemy-name">${enemy.name}</strong><span class="muted">${enemy.faction} · Nível ${mission.level}</span></span></span></summary>
          <div>${rows(enemy.drops)}</div></details>`).join("")}`;
    }

    if (section === "scene") {
      return `<h3>Recursos do cenário</h3><p class="muted">Materiais obtidos em depósitos, contêineres e abates em ${planet.name}.</p>${rows(mission.scene || [])}`;
    }

    const rw = mission.rewards || { kind: "none" };
    if (rw.kind === "bounties") {
      return renderBountiesBlock(rw.tiers);
    }
    if (rw.kind === "objective") {
      return `<h3>Recompensa da missão</h3><p class="muted">Tabela oficial de conclusão em ${mission.name}.</p>${rewardsTable(rw.items, `Recompensas de ${mission.name}`)}`;
    }
    if (rw.kind === "rotations") {
      const steps = rw.steps || [];
      const activeStep = steps[Math.min(timeIndex, steps.length - 1)] || { label: "Rotação A", rotation: "A" };
      const tableRows = rw.tables?.[activeStep.rotation] || [];
      const gridCols = steps.length === 3 ? " rotation-grid-3" : "";
      return `<h3>${rw.rewardLabel}</h3>
        <p class="muted">Sequência ${rw.sequence} (${rw.repeat}).</p>
        <div class="rotation-grid${gridCols}" role="group" aria-label="Etapa da missão">
          ${steps.map((step, index) => `<button type="button" data-step="${index}" aria-pressed="${index === timeIndex}"><strong>${step.rotation}</strong><small>${step.label}</small></button>`).join("")}
        </div>
        ${rewardsTable(tableRows, `Recompensas da rotação ${activeStep.rotation}`)}
        ${rw.bounties ? `<details class="zariman-bounties"><summary>Ver também: Caçadas da Zariman</summary><div class="zariman-bounties-body">${renderBountiesBlock(rw.bounties)}</div></details>` : ""}`;
    }

    return `<h3>Recompensa de fim de missão</h3>
      <p class="muted">Este nó (${mission.mode}) não possui tabela separada de recompensa de conclusão nas drop tables oficiais da Digital Extremes. Consulte as abas <strong>Inimigos</strong> e <strong>Cenário</strong> para drops de unidades e recursos do planeta.</p>`;
  }

  function fillMission() {
    const rwKind = mission.rewards?.kind;
    const rewardTabLabel = rwKind === "rotations" ? "Rotações" : rwKind === "bounties" ? "Caçadas" : "Recompensas";
    detail.innerHTML = `
      <header><div><span class="eyebrow">FICHA DA MISSÃO · ${planet.name.toUpperCase()}</span>
        <h2 id="mission-name" tabindex="-1">${mission.name}</h2>
        <p class="muted">${mission.mode} · Nível ${mission.level} · ${mission.faction} · ${mission.tile} · <code>${mission.id}</code></p>
        ${mission.pos == null ? '<p class="validate-pill">Posição no mapa a validar</p>' : ""}</div>
        <a class="close-details" href="#${planet.id}" aria-label="Fechar ficha da missão">×</a>
      </header>
      <nav class="mission-tabs" aria-label="Conteúdo da ficha">
        <button type="button" data-section="rewards">${rewardTabLabel}</button>
        <button type="button" data-section="enemies">Inimigos</button>
        <button type="button" data-section="scene">Cenário</button>
      </nav>
      <div class="mission-body" id="mission-body"></div>`;
    updateMissionBody();
  }

  function updateMissionBody() {
    for (const tab of detail.querySelectorAll("[data-section]")) {
      tab.setAttribute("aria-pressed", String(tab.dataset.section === section));
    }
    byId("mission-body").innerHTML = `${missionBody()}<p class="demo-note">Fonte: ExportRegions e Drop Tables oficiais da Digital Extremes (${meta.dropTablesModified}).</p>`;
  }

  detail.addEventListener("click", (event) => {
    const tab = event.target.closest("[data-section]");
    if (tab) {
      section = tab.dataset.section;
      updateMissionBody();
      return;
    }
    const step = event.target.closest("[data-step]");
    if (step) {
      timeIndex = Number(step.dataset.step);
      updateMissionBody();
      detail.querySelector(`[data-step="${timeIndex}"]`)?.focus({ preventScroll: true });
      return;
    }
    const bTier = event.target.closest("[data-bounty-tier]");
    if (bTier) {
      bountyTierIndex = Number(bTier.dataset.bountyTier);
      updateMissionBody();
      detail.querySelector(`[data-bounty-tier="${bountyTierIndex}"]`)?.focus({ preventScroll: true });
      return;
    }
    const bRot = event.target.closest("[data-bounty-rot]");
    if (bRot) {
      bountyRotKey = bRot.dataset.bountyRot;
      updateMissionBody();
      detail.querySelector(`[data-bounty-rot="${bountyRotKey}"]`)?.focus({ preventScroll: true });
    }
  });

  function route({ animate = true, focus = false } = {}) {
    const [worldId, nodeId] = location.hash.slice(1).split("/");
    const previousPlanet = planet;
    const previousMission = mission;
    planet = planetById.get(worldId) || null;
    const list = planet ? (missions[planet.id] || []) : [];
    mission = list.find((node) => node.id === nodeId) || null;
    const view = mission ? "mission" : planet ? "planet" : "system";

    chartRoot.dataset.view = view;
    chartRoot.dataset.flight = "true";
    planetNodes.hidden = true;
    missionNodes.hidden = true;
    resources.hidden = view !== "planet";
    preview.hidden = true;
    detail.hidden = !mission;
    byId("back").hidden = !planet;
    byId("destination").hidden = view !== "system";
    byId("planet-crumb").hidden = !planet;
    byId("mission-crumb").hidden = !mission;

    if (planet) {
      const mappedCount = list.filter((node) => node.pos != null).length;
      const unmappedCount = list.length - mappedCount;
      byId("planet-crumb").href = `#${planet.id}`;
      byId("planet-crumb").textContent = planet.name;
      byId("scene-kicker").textContent = "SISTEMA DE ORIGEM";
      byId("scene-title").textContent = planet.name;
      const context = planetInfo[planet.id]?.faction || "";
      const validateTxt = unmappedCount ? ` · ${format.format(unmappedCount)} a validar` : "";
      byId("scene-subtitle").textContent = `${context} · ${format.format(mappedCount)} nós no mapa${validateTxt}`;
      byId("map-context").textContent = mission ? `${planet.name} / ${mission.name} (${mission.id})` : planet.name;
      byId("map-legend").innerHTML = '<i class="key-mark" aria-hidden="true"></i> Nó selecionado · clique ou use Tab';
      if (previousPlanet !== planet) makeMissionLinks(list);
      if (view === "planet") fillResources(planet, list);
    } else {
      selectedNode = null;
      byId("scene-kicker").textContent = "NAVEGAÇÃO ESTELAR";
      byId("scene-title").textContent = "Sistema de Origem";
      byId("scene-subtitle").textContent = `${format.format(planets.length)} destinos navegáveis · ${format.format(meta.stats.totalNodes)} missões oficiais.`;
      byId("map-context").textContent = "Sistema de Origem";
      byId("map-legend").innerHTML = `<i class="key-mark" aria-hidden="true"></i> ${format.format(planets.length)} destinos com tabelas oficiais`;
    }

    if (mission) {
      selectedNode = mission.id;
      for (const [id, link] of missionLinks) link.classList.toggle("is-target", id === mission.id);
      section = "rewards";
      timeIndex = 0;
      bountyTierIndex = 0;
      bountyRotKey = "A";
      byId("mission-crumb").textContent = mission.name;
      fillMission();
    } else if (planet) {
      const initial = list.find((node) => node.id === previousMission?.id)
        || (planet.id === "terra" ? list.find((node) => node.id === "SolNode26") : null)
        || list.find((node) => node.pos != null)
        || list[0];
      showPreview(initial);
    }

    chart.navigate(planet?.id || null, view, {
      animate,
      onArrive() {
        chartRoot.dataset.flight = "false";
        planetNodes.hidden = view !== "system";
        missionNodes.hidden = !planet || !missionLinks.size;
        preview.hidden = view !== "planet" || !list.length;
        chart.redraw();
        if (!focus) return;
        if (mission) {
          byId("mission-name").focus({ preventScroll: true });
          if (matchMedia("(max-width:750px)").matches) {
            detail.scrollIntoView({ block: "start", behavior: motion.matches ? "instant" : "smooth" });
          }
        } else {
          const fallback = planet ? missionLinks.get(selectedNode) || byId("back") : planetLinks.get(previousPlanet?.id);
          fallback?.focus();
        }
      }
    });
  }

  document.addEventListener("click", (event) => {
    const link = event.target.closest('a[href^="#"]');
    if (!link) return;
    if (chartRoot.dataset.flight === "true" && link.closest("#planet-nodes, #mission-nodes")) {
      event.preventDefault();
      return;
    }
    if (link.closest("#mission-nodes") && isTouchActivation() && selectedNode !== link.dataset.mission) {
      return;
    }
    focusOnArrival = true;
    if (location.hash === link.hash) {
      event.preventDefault();
      focusOnArrival = false;
    }
  });

  window.addEventListener("hashchange", () => {
    route({ focus: focusOnArrival });
    focusOnArrival = false;
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !planet) return;
    event.preventDefault();
    focusOnArrival = true;
    location.hash = mission ? planet.id : "";
  });

  route({ animate: false });
}

boot().catch((err) => {
  console.error(err);
  byId("scene-subtitle").textContent = `Erro ao carregar dados do mapa: ${err.message}`;
});
