import {
  Color, Group, LinearFilter, Mesh, OrthographicCamera, PerspectiveCamera, PlaneGeometry,
  Scene, ShaderMaterial, TextureLoader, Vector2, Vector3, WebGLRenderer
} from "./vendor/three.module.min.js";

const fieldNoise = /* glsl */ `
  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), f.x),
               mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float value = 0.0;
    float weight = .53;
    for (int i = 0; i < 5; i++) {
      value += weight * noise(p);
      p = mat2(1.65, 1.17, -1.17, 1.65) * p + 7.2;
      weight *= .51;
    }
    return value;
  }
`;

const skyShader = /* glsl */ `
  varying vec2 vUv;
  uniform vec2 viewport;
  uniform vec2 drift;
  uniform vec2 sun;
  uniform float flight;
  ${fieldNoise}
  float stars(vec2 grid, float threshold) {
    vec2 cell = floor(grid);
    vec2 f = fract(grid) - vec2(hash(cell + 9.2), hash(cell - 8.1)) * .68 - .16;
    float star = step(threshold, hash(cell + 4.17));
    return star * (1.0 - smoothstep(.01, .11, length(f)));
  }
  void main() {
    vec2 p = vUv;
    float aspect = viewport.x / max(viewport.y, 1.0);
    vec2 g = vec2(p.x * aspect, p.y);
    g += drift * .032;
    vec2 band = g * 3.6;
    float curl = fbm(band * .82 + vec2(7.0, 2.0));
    float billow = fbm(band + vec2(curl * 2.1, -curl * 1.63));
    float seam = p.y - .5 - .22 * sin(p.x * 6.8 - 1.1);
    float nebula = smoothstep(.27, .85, billow) * exp(-2.7 * abs(seam));
    float veil = smoothstep(.34, .73, fbm(band * 1.85 + vec2(3., 4.))) * exp(-6.2 * abs(seam + .15));
    float fine = fbm(band * 9.5);
    vec3 color = vec3(.021, .040, .064);
    color += mix(vec3(.024, .115, .155), vec3(.12, .27, .26), curl) * nebula * 1.12;
    color += vec3(.068, .052, .088) * veil * .78;
    color *= 1.0 - smoothstep(.24, .92, length((p - .5) * vec2(1.03, .94))) * .58;
    color += (fine - .46) * .032;
    color += stars(g * 214.0 + drift * .7, .938) * vec3(.34, .48, .57);
    color += stars(g * 116.0 + drift * 1.09, .979) * vec3(.58, .70, .76);
    color += stars(g * 390.0 + drift * .3, .96) * vec3(.16, .24, .27);
    vec2 d = (p - sun) * vec2(aspect, 1.);
    float r = length(d);
    float core = exp(-r * 26.0) * .48 + exp(-r * 135.0) * 1.15 + exp(-r * 8.5) * .16;
    float streak = exp(-abs(d.y) * 950.0) * exp(-abs(d.x) * 14.0) * .36;
    float crossHair = exp(-abs(d.x) * 780.0) * exp(-abs(d.y) * 44.0) * .15;
    vec3 sunTint = mix(vec3(1.0, .69, .36), vec3(1.0, .93, .76), exp(-r * 80.0));
    color += sunTint * (core + streak + crossHair) * (1.0 - flight * .92);
    float grain = (hash(floor(p * viewport)) - .5) * .042;
    gl_FragColor = vec4(max(vec3(0.), color + grain), 1.);
  }
`;

const haloShader = /* glsl */ `
  varying vec2 vUv;
  uniform float focus;
  uniform float isCircular;
  uniform vec3 tint;
  void main() {
    float d = length((vUv - .5) * 2.0);
    float alpha = 0.0;
    if (isCircular > .5) {
      float glow = exp(-pow(max(d - .74, 0.0) * 5.2, 1.7)) * smoothstep(1.0, .78, d);
      float corona = exp(-abs(d - .84) * 10.5) * .35;
      alpha = (glow * .30 + corona * .25) * (.50 + .50 * focus);
    } else {
      alpha = exp(-d * d * 2.4) * .20 * (.45 + .55 * focus);
    }
    gl_FragColor = vec4(mix(tint, vec3(.45, .74, .86), .35), clamp(alpha, 0.0, .48));
  }
`;

const planetSpriteShader = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D map;
  uniform float hasMap;
  uniform float isCircular;
  uniform vec3 tint;
  uniform float focus;
  void main() {
    vec2 centered = (vUv - .5) * 2.0;
    float r = length(centered);
    vec4 tex = texture2D(map, vUv);
    float mask = isCircular > .5 ? smoothstep(1.005, .962, r) : 1.0;
    float alpha = hasMap > .5 ? tex.a * mask : smoothstep(1.0, .94, r);
    if (alpha < .01) discard;

    vec3 base = hasMap > .5 ? tex.rgb : tint;
    vec2 lightDir = normalize(vec2(-.56, .54));
    float ndl = dot(centered, lightDir);
    float daylight = smoothstep(-.95, .72, ndl);
    float shade = mix(isCircular > .5 ? .40 : .68, 1.06, daylight);
    float rim = isCircular > .5 ? smoothstep(.74, .98, r) * (.20 + .80 * daylight) : smoothstep(.62, .98, r) * .18;
    vec3 lit = base * shade + mix(tint, vec3(.52, .80, .90), .45) * rim * (.22 + .18 * focus);
    gl_FragColor = vec4(lit, alpha);
  }
`;

const flatVertex = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }";
const spriteVertex = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }";

function setupWebGL(canvas, planets, onTextureLoad) {
  const context = canvas.getContext("webgl2", { alpha: false, antialias: true, powerPreference: "low-power" });
  if (!context) return null;
  const renderer = new WebGLRenderer({ canvas, context, alpha: false, antialias: true });
  renderer.autoClear = false;

  const sky = new Scene();
  const skyCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const skyUniforms = {
    viewport: { value: new Vector2() },
    drift: { value: new Vector2() },
    sun: { value: new Vector2(0.5, 0.5) },
    flight: { value: 0 }
  };
  sky.add(new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    uniforms: skyUniforms,
    vertexShader: flatVertex,
    fragmentShader: skyShader,
    depthTest: false,
    depthWrite: false
  })));

  const space = new Scene();
  const loader = new TextureLoader();
  const planetUniforms = new Map();
  const haloUniforms = new Map();

  const objects = new Map(planets.map((planet) => {
    const group = new Group();
    const tint = new Color(planet.color || "#5c8ba6");
    const isCircular = planet.circular ? 1.0 : 0.0;

    const hUniforms = {
      focus: { value: 0 },
      isCircular: { value: isCircular },
      tint: { value: tint }
    };
    const halo = new Mesh(new PlaneGeometry(2.36, 2.36), new ShaderMaterial({
      uniforms: hUniforms,
      vertexShader: spriteVertex,
      fragmentShader: haloShader,
      transparent: true,
      depthWrite: false
    }));
    halo.position.z = -0.01;
    group.add(halo);
    haloUniforms.set(planet.id, hUniforms);

    const pUniforms = {
      map: { value: null },
      hasMap: { value: 0 },
      isCircular: { value: isCircular },
      tint: { value: tint },
      focus: { value: 0 }
    };
    const sprite = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
      uniforms: pUniforms,
      vertexShader: spriteVertex,
      fragmentShader: planetSpriteShader,
      transparent: true,
      depthWrite: false
    }));
    group.add(sprite);
    planetUniforms.set(planet.id, pUniforms);

    if (planet.texture) {
      loader.load(planet.texture, (texture) => {
        texture.minFilter = LinearFilter;
        texture.magFilter = LinearFilter;
        texture.needsUpdate = true;
        pUniforms.map.value = texture;
        pUniforms.hasMap.value = 1;
        onTextureLoad();
      });
    }

    space.add(group);
    return [planet.id, group];
  }));

  return { renderer, sky, skyCamera, skyUniforms, space, objects, planetUniforms, haloUniforms };
}

export function createChart(stage, data, { positionLabels, setFallback, getMissionNodes, getSelectedNodeId }) {
  const { planets, junctions, edges } = data;
  const planetMap = new Map(planets.map((p) => [p.id, p]));
  const canvas = stage.querySelector("#space");
  const paths = stage.querySelector("#routes");
  const flat = stage.querySelector("#flat-planets");
  const pen = paths.getContext("2d");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const camera = new PerspectiveCamera(39, 1, .04, 100);
  const field = Math.tan(camera.fov * Math.PI / 360);
  const center = new Vector3(0, 0, 25);
  const labels = new Map();
  let viewport = { width: 0, height: 0, ratio: 1, mobile: false };
  let destination = null;
  let view = "system";
  let moving = false;
  let animation = 0;
  camera.position.copy(center);

  let graphics = null;
  try {
    graphics = setupWebGL(canvas, planets, () => draw());
  } catch {
    graphics = null;
  }

  const layout = new Map();
  const markers = new Map(planets.map((planet) => {
    const marker = document.createElement("div");
    marker.className = "flat-planet";
    if (planet.texture) {
      marker.style.backgroundImage = `url("${planet.texture}")`;
      marker.style.backgroundSize = "contain";
      marker.style.backgroundPosition = "center";
      marker.style.backgroundRepeat = "no-repeat";
    } else {
      marker.style.background = `radial-gradient(circle at 29% 26%, #e6dbc6, ${planet.color} 30%, #091320 80%)`;
    }
    flat.append(marker);
    return [planet.id, marker];
  }));

  function project(x, y, z) {
    const { width, height } = viewport;
    const focal = height / (2 * field * (camera.position.z - z));
    return {
      x: width * .5 + (x - camera.position.x) * focal,
      y: height * .5 - (y - camera.position.y) * focal,
      focal
    };
  }

  function target() {
    if (!destination) return center;
    const body = layout.get(destination);
    const cfg = planetMap.get(destination);
    const { width, height, mobile } = viewport;
    const wideRings = Boolean(cfg?.rings && cfg.id === "saturno");
    const apparentRadius = mobile
      ? (wideRings
        ? Math.min(width * .20, height * .22)
        : (view === "mission" ? Math.min(width * .26, height * .29) : Math.min(width * .29, height * .27)))
      : (wideRings
        ? (view === "mission" ? Math.min(width * .118, height * .25) : Math.min(width * .136, height * .28))
        : (view === "mission" ? Math.min(width * .158, height * .305) : Math.min(width * .198, height * .34)));
    const distance = body.radius * height / (2 * field * apparentRadius);
    const x = mobile ? .48 : (view === "mission" ? .33 : (wideRings ? .49 : .485));
    const y = mobile ? .50 : .52;
    const scale = 2 * field * distance / height;
    return new Vector3(body.x - (x - .5) * width * scale, body.y + (y - .5) * height * scale, body.z + distance);
  }

  function setFallbackState(value) {
    flat.hidden = !value;
    canvas.classList.toggle("fallback", value);
    setFallback(value);
  }

  function resize() {
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    const ratio = Math.min(devicePixelRatio || 1, 1.5);
    if (!width || !height || (width === viewport.width && height === viewport.height && viewport.ratio === ratio)) return;
    const mobile = width <= 750;
    viewport = { width, height, ratio, mobile };
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    if (graphics) {
      graphics.renderer.setPixelRatio(ratio);
      graphics.renderer.setSize(width, height, false);
      graphics.skyUniforms.viewport.value.set(width * ratio, height * ratio);
    }
    paths.width = Math.round(width * ratio);
    paths.height = Math.round(height * ratio);
    for (const planet of planets) {
      const [x, y] = mobile ? planet.mobile : planet.map;
      const distance = center.z - planet.z;
      const radiusInPixels = planet.size * Math.min(width * (mobile ? .79 : .89), height);
      const scale = 2 * field * distance / height;
      const body = {
        x: (x - .5) * width * scale,
        y: (.5 - y) * height * scale,
        z: planet.z,
        radius: radiusInPixels * scale
      };
      layout.set(planet.id, body);
      const object = graphics?.objects.get(planet.id);
      object?.position.set(body.x, body.y, body.z);
      object?.scale.setScalar(body.radius);
    }
    if (!moving) camera.position.copy(target());
    draw();
  }

  function atlasDecoration(fade) {
    const { width, height, mobile } = viewport;
    const sunX = width * (mobile ? .38 : .50);
    const sunY = height * .50;
    const baseRadius = Math.min(width, height) * (mobile ? .36 : .34);

    pen.save();
    pen.translate(sunX, sunY);

    pen.strokeStyle = `rgba(170, 206, 212, ${fade * .085})`;
    pen.lineWidth = 1;
    const rayCount = 12;
    const maxRay = Math.max(width, height) * .72;
    for (let i = 0; i < rayCount; i++) {
      const a = (i / rayCount) * Math.PI * 2 + .22;
      pen.beginPath();
      pen.moveTo(Math.cos(a) * 28, Math.sin(a) * 28);
      pen.lineTo(Math.cos(a) * maxRay, Math.sin(a) * maxRay);
      pen.stroke();
    }

    pen.rotate(-.14);
    for (const [mult, alpha, dashed] of [
      [.52, .15, false],
      [.88, .18, true],
      [1.26, .14, false],
      [1.64, .10, true]
    ]) {
      pen.save();
      pen.strokeStyle = `rgba(166, 204, 210, ${fade * alpha})`;
      pen.lineWidth = 1;
      if (dashed) pen.setLineDash([3, 5]);
      pen.beginPath();
      pen.ellipse(0, 0, baseRadius * mult * 1.18, baseRadius * mult * .74, 0, 0, Math.PI * 2);
      pen.stroke();
      pen.restore();
    }

    pen.strokeStyle = `rgba(166, 204, 210, ${fade * .13})`;
    for (let i = 0; i < 72; i++) {
      const angle = (i / 72) * Math.PI * 2;
      const outer = baseRadius * 1.26;
      const inner = outer - (i % 6 === 0 ? 8 : 3);
      pen.beginPath();
      pen.moveTo(Math.cos(angle) * outer * 1.18, Math.sin(angle) * outer * .74);
      pen.lineTo(Math.cos(angle) * inner * 1.18, Math.sin(angle) * inner * .74);
      pen.stroke();
    }
    pen.restore();

    // Conexões interplanetárias entre os 19 destinos
    pen.save();
    pen.lineWidth = 1;
    pen.strokeStyle = `rgba(155, 205, 211, ${fade * .25})`;
    pen.beginPath();
    for (const [fromId, toId] of junctions) {
      const a = labels.get(fromId);
      const b = labels.get(toId);
      if (!a || !b) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      pen.moveTo(a.x, a.y);
      pen.quadraticCurveTo((a.x + b.x) * .5 + dy * .12, (a.y + b.y) * .5 - dx * .12, b.x, b.y);
    }
    pen.stroke();
    pen.restore();

    if (!mobile) {
      const terra = labels.get("terra");
      if (terra) {
        pen.save();
        pen.strokeStyle = `rgba(240, 211, 152, ${fade * .38})`;
        pen.lineWidth = 1.2;
        pen.beginPath();
        pen.arc(terra.x, terra.y, terra.r + 8, 0, Math.PI * 2);
        pen.stroke();
        pen.restore();
      }
    }
  }

  function drawNodes(planet) {
    const locations = new Map();
    const mappedNodes = getMissionNodes().filter((node) => node.pos != null);
    for (const node of mappedNodes) {
      locations.set(node.id, {
        x: planet.x + node.pos.x * planet.r,
        y: planet.y + node.pos.y * planet.r
      });
    }

    const selectedId = getSelectedNodeId ? getSelectedNodeId() : null;
    const planetEdges = edges[destination] || [];

    if (locations.size > 1) {
      planetEdges.forEach(([fromId, toId], index) => {
        const a = locations.get(fromId);
        const b = locations.get(toId);
        if (!a || !b) return;
        const activeEdge = selectedId && (fromId === selectedId || toId === selectedId);
        const mx = (a.x + b.x) * .5;
        const my = (a.y + b.y) * .5;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        const outX = mx - planet.x;
        const outY = my - planet.y;
        const outLen = Math.hypot(outX, outY) || 1;
        const perpX = -dy / len;
        const perpY = dx / len;
        const sign = index % 2 === 0 ? 1 : -1;
        const bend = Math.min(18, len * .15);
        const cx = mx + (outX / outLen) * bend * .70 + perpX * sign * bend * .38;
        const cy = my + (outY / outLen) * bend * .70 + perpY * sign * bend * .38;

        pen.beginPath();
        pen.strokeStyle = activeEdge ? "rgba(240, 211, 152, .80)" : "rgba(222, 238, 236, .46)";
        pen.lineWidth = activeEdge ? 1.55 : 1.0;
        pen.moveTo(a.x, a.y);
        pen.quadraticCurveTo(cx, cy, b.x, b.y);
        pen.stroke();
      });
    }

    if (selectedId && locations.has(selectedId)) {
      const sel = locations.get(selectedId);
      pen.save();
      pen.strokeStyle = "rgba(246, 214, 141, .78)";
      pen.fillStyle = "rgba(246, 214, 141, .14)";
      pen.lineWidth = 1.4;
      pen.beginPath();
      pen.arc(sel.x, sel.y, 13, 0, Math.PI * 2);
      pen.fill();
      pen.stroke();
      pen.restore();
    }

    return locations;
  }

  function draw() {
    const { width, height, ratio, mobile } = viewport;
    if (!width) return;
    const focusedBody = destination ? layout.get(destination) : null;
    const travel = Math.min(1, Math.max(0, (25 - camera.position.z) / 14));
    const otherBodies = 1 - travel * travel;
    const flight = focusedBody && !moving ? 1 : travel;

    if (graphics) {
      const { renderer, sky, skyCamera, skyUniforms, space, planetUniforms, haloUniforms } = graphics;
      skyUniforms.drift.value.set(camera.position.x * .15, camera.position.y * .23 + flight * .49);
      skyUniforms.sun.value.set((mobile ? .38 : .50) - camera.position.x * .014, .50);
      skyUniforms.flight.value = flight;
      for (const [id, object] of graphics.objects) {
        const scale = (id === destination ? 1 : otherBodies) * layout.get(id).radius;
        object.visible = scale > .002;
        object.scale.setScalar(scale);
        object.quaternion.copy(camera.quaternion);
        const pUni = planetUniforms.get(id);
        const hUni = haloUniforms.get(id);
        if (pUni) pUni.focus.value = id === destination ? flight : 0;
        if (hUni) hUni.focus.value = id === destination ? flight : 0;
      }
      renderer.render(sky, skyCamera);
      renderer.clearDepth();
      renderer.render(space, camera);
    }

    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    pen.clearRect(0, 0, width, height);
    for (const [id, body] of layout) {
      const point = project(body.x, body.y, body.z);
      const r = point.focal * body.radius;
      labels.set(id, { ...point, r });
      if (!graphics) {
        const marker = markers.get(id);
        const visibleRadius = r * (id === destination ? 1 : otherBodies);
        marker.hidden = visibleRadius <= 0;
        marker.style.left = `${point.x}px`;
        marker.style.top = `${point.y}px`;
        marker.style.width = marker.style.height = `${2 * visibleRadius}px`;
      }
    }

    const overviewOpacity = 1 - flight;
    if (overviewOpacity >= .02) atlasDecoration(overviewOpacity);

    const missionPositions = destination && !moving ? drawNodes(labels.get(destination)) : new Map();
    positionLabels(labels, missionPositions);
  }

  function navigate(id, nextView, { animate = true, onArrive = () => {} } = {}) {
    const samePlanet = destination === id;
    const sameView = view === nextView;
    destination = id;
    view = nextView;
    if (animation) cancelAnimationFrame(animation);
    const initial = camera.position.clone();
    const finish = () => {
      animation = 0;
      moving = false;
      camera.position.copy(target());
      draw();
      onArrive();
    };
    if (!animate || reduced.matches || !viewport.width || (samePlanet && sameView)) {
      finish();
      return;
    }
    const duration = samePlanet ? 400 : 980;
    const initialTime = performance.now();
    moving = true;
    function tick(now) {
      const t = Math.min(1, (now - initialTime) / duration);
      const easing = t * t * t * (t * (6 * t - 15) + 10);
      camera.position.lerpVectors(initial, target(), easing);
      draw();
      if (t === 1) finish();
      else animation = requestAnimationFrame(tick);
    }
    animation = requestAnimationFrame(tick);
  }

  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    graphics = null;
    setFallbackState(true);
    draw();
  });

  setFallbackState(!graphics);
  new ResizeObserver(resize).observe(stage);
  resize();
  return { navigate, redraw: draw };
}
