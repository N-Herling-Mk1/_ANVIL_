// ANVIL deck3d - real 3D deck (three.js r160, bundled locally).
//   patina skin : metal turret on a lit platform, renders only while something moves.
//   forge skin  : FORGE-deck holo-orrery - stacked amber rings with lettering over a 3D mesh
//                 ground, one-colour glass panels led by the site image in a hex frame,
//                 starfield, orientation minimap. FORGE-style rendering: one MSAA pass, no
//                 post-processing; glow from additive tubes and sprites; full frame rate while visible.
// All timing is wall-clock, never frame-counted. Respects prefers-reduced-motion.
import * as THREE from "./lib/three.module.min.js";

const SKINS = {
  patina: { forge: false, g: 0x43c6a0, gDim: 0x1f6b57, r: 0xb8562b, hot: 0xff5a1f, amb: 0x2c4a42, key: 0xdff5ee, rim: 0xb8562b,
            grid: [0x1f6b57, 0x0b1f1a], metal: 0x0c1412, body: 0x18221f, el: 0.16,
            face: { bg: ["#0a1a17", "#020606"], frame: "rgba(67,198,160,.35)", corner: "#43c6a0", idx: "#ff5a1f",
                    ghost: "rgba(255,90,31,.12)", num: "#4f645d", title: "#e9fff7", dom: "#6f8f86", tag: "#b8562b", tagTx: "#000",
                    well: "rgba(67,198,160,.5)", well2: "rgba(67,198,160,.18)" } },
  forge:  { forge: true, g: 0xffb347, gDim: 0x6b4a1a, r: 0xff2a1a, hot: 0xffffff, amb: 0x2a2018, key: 0xfff1dd, rim: 0xff6a1a,
            ring: 0xf0a52a, el: 0.30 },
};
// forge panels: one colour for every card; the site's own image carries the identity
const PANEL = "#F0A52A";
const SKIN = SKINS[document.documentElement.dataset.skin] || SKINS.patina;
const C = { bg: 0x000000, ...SKIN, plateW: 1.6, plateH: 2.0, plateD: 0.08 };
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const stage = document.getElementById("stage");
const hudZoom = document.getElementById("hudZoom"), hudZoomVal = document.getElementById("hudZoomVal");
const hudAz = document.getElementById("hudAz"), hudEl = document.getElementById("hudEl");
const hudMap = document.getElementById("hudMap");

function fail(why) {
  console.warn("[ANVIL] 3D deck unavailable -> flat deck:", why);
  window.Deck3D = null;
  window.dispatchEvent(new CustomEvent("deck3d-ready", { detail: { ok: false, why } }));
}
// deterministic pseudo-random so the decor is identical on every new tab
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function init() {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: C.forge ? "high-performance" : "low-power" });
    if (!renderer.getContext()) throw new Error("no WebGL context");
  } catch (e) { return fail(e.message); }

  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(C.bg, 1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.localClippingEnabled = true;
  renderer.toneMappingExposure = C.forge ? 0.95 : 1.05;
  const canvas = renderer.domElement; canvas.id = "gl";
  stage.prepend(canvas);

  const scene = new THREE.Scene();
  scene.fog = C.forge ? new THREE.FogExp2(0x000000, 0.035) : new THREE.Fog(C.bg, 9, 30);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 300);


  /* ---------- lights ---------- */
  scene.add(new THREE.AmbientLight(C.amb, 1.1));
  const key = new THREE.DirectionalLight(C.key, C.forge ? 0.9 : 1.6); key.position.set(2, 6, 9); scene.add(key);
  const rim = new THREE.PointLight(C.rim, C.forge ? 25 : 40, 18, 2); scene.add(rim);
  const spot = new THREE.SpotLight(C.forge ? 0xffd9a0 : C.g, C.forge ? 6 : 60, 14, Math.PI / 9, 0.6, 1.6); scene.add(spot); scene.add(spot.target);

  const glowTex = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d");
    const g = x.createRadialGradient(64, 64, 4, 64, 64, 64); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.25, "rgba(255,255,255,.45)"); g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
  })();

  /* ---------- base: patina platform OR forge holo-orrery ---------- */
  const base = new THREE.Group(); scene.add(base);
  const decor = { update: () => {}, layout: () => {}, intro: () => {} };
  // screen-space laser scan: plates are kept only left of the beam (pass-all when idle)
  const scanPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 1e6), CLIP = [scanPlane];
  if (!C.forge) buildPlatform(); else buildOrrery();

  function buildPlatform() {
    const metal = new THREE.MeshStandardMaterial({ color: C.metal, metalness: 0.85, roughness: 0.42 });
    base.add(new THREE.Mesh(new THREE.CylinderGeometry(1, 1.04, 0.22, 128), metal));
    for (const [a, b, o] of [[0.985, 1.0, 0.8], [0.72, 0.725, 0.35], [0.45, 0.455, 0.25]]) {
      const m = new THREE.Mesh(new THREE.RingGeometry(a, b, 160), new THREE.MeshBasicMaterial({ color: C.g, transparent: true, opacity: o }));
      m.rotation.x = -Math.PI / 2; m.position.y = 0.111; base.add(m);
    }
    const tickGeo = new THREE.BufferGeometry(); const tp = [];
    for (let k = 0; k < 120; k++) { const a = (k / 120) * Math.PI * 2, r1 = k % 10 ? 0.955 : 0.93;
      tp.push(Math.sin(a) * r1, 0.112, Math.cos(a) * r1, Math.sin(a) * 0.98, 0.112, Math.cos(a) * 0.98); }
    tickGeo.setAttribute("position", new THREE.Float32BufferAttribute(tp, 3));
    base.add(new THREE.LineSegments(tickGeo, new THREE.LineBasicMaterial({ color: C.gDim })));
    const logoTex = new THREE.TextureLoader().load("img/anvil_logo.png", () => kick()); logoTex.colorSpace = THREE.SRGBColorSpace;
    const logo = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.67), new THREE.MeshBasicMaterial({ map: logoTex, transparent: true, opacity: 0.32, depthWrite: false }));
    logo.rotation.x = -Math.PI / 2; logo.position.y = 0.113; base.add(logo);
    const grid = new THREE.GridHelper(80, 80, C.grid[0], C.grid[1]); scene.add(grid);
    decor.layout = (R) => { base.scale.set(R + 1.1, 1, R + 1.1); base.position.y = -C.plateH / 2 - 0.24; grid.position.y = base.position.y - 0.12; rim.position.set(0, base.position.y + 0.6, R - 1.2); };
  }

  function buildOrrery() {
    const R0 = rng(7);
    // starfield
    const sp = [], sc = [];
    for (let k = 0; k < 1800; k++) {
      const u = R0() * 2 - 1, th = R0() * Math.PI * 2, r = 45 + R0() * 60, s = Math.sqrt(1 - u * u);
      sp.push(Math.cos(th) * s * r, u * r * 0.7, Math.sin(th) * s * r);
      const w = 0.5 + R0() * 0.5, warm = R0() < 0.25; sc.push(w, warm ? w * 0.8 : w, warm ? w * 0.55 : w);
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.Float32BufferAttribute(sp, 3)); sg.setAttribute("color", new THREE.Float32BufferAttribute(sc, 3));
    const stars = new THREE.Points(sg, new THREE.PointsMaterial({ map: glowTex, size: 0.32, vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.85, fog: false, depthWrite: false }));
    scene.add(stars);

    const ringMat = (o) => new THREE.LineBasicMaterial({ color: C.ring, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false });
    const tubeMat = (o, col = C.ring) => new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false });
    const circle = (r, y, o, w = 0.006) => {             // w = tube radius in unit space (x scaled by ~R)
      const g = new THREE.Group();
      const core = new THREE.Mesh(new THREE.TorusGeometry(r, w, 6, 256), tubeMat(o));
      core.rotation.x = Math.PI / 2; core.position.y = y; g.add(core);
      if (o > 0.3) {                                       // soft halo in place of bloom
        const halo = new THREE.Mesh(new THREE.TorusGeometry(r, w * 6, 6, 256), tubeMat(o * 0.07, 0xff7a1a));
        halo.rotation.x = Math.PI / 2; halo.position.y = y; g.add(halo);
      }
      return g;
    };
    // three tiers (unit radius; scaled by layout). Each tier: bright double band + faint inner orbits
    const tiers = [];
    for (const [y, rr, bright] of [[-1.35, 1.12, 0.95], [0.0, 1.06, 0.75], [1.45, 0.78, 0.8]]) {
      const g = new THREE.Group(); g.position.y = y; g.userData.y = y;
      g.add(circle(rr, 0, bright), circle(rr * 0.975, 0, bright * 0.7), circle(rr * 1.035, 0, bright * 0.25));
      for (const f of [0.82, 0.64, 0.45]) g.add(circle(rr * f, 0, 0.2, 0.0035));
      // tick ring
      const tp = []; for (let k = 0; k < 96; k++) { const a = (k / 96) * Math.PI * 2, r1 = rr * (k % 8 ? 0.94 : 0.9);
        tp.push(Math.cos(a) * r1, 0, Math.sin(a) * r1, Math.cos(a) * rr * 0.96, 0, Math.sin(a) * rr * 0.96); }
      const tg = new THREE.BufferGeometry(); tg.setAttribute("position", new THREE.Float32BufferAttribute(tp, 3));
      g.add(new THREE.LineSegments(tg, ringMat(0.35)));
      base.add(g); tiers.push(g);
    }
    // lettering lying on the rings (real ANVIL vocabulary, not filler)
    const WORDS = [["NAVIGATION", 0, 0.2], ["VITALS", 0, 2.3], ["INSTRUMENTS", 0, 4.2], ["LOCUS", 2, 1.0], ["ANVIL", 2, 3.6], ["DECK", 1, 5.5], ["TURRET", 1, 2.7]];
    for (const [word, ti, ang] of WORDS) {
      const c = document.createElement("canvas"); c.width = 1024; c.height = 192; const x = c.getContext("2d");
      x.font = "700 128px Orbitron"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = "#f0a52a"; x.globalAlpha = 0.85;
      x.fillText(word.split("").join(" "), 512, 100);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy();
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.115), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
      const r = (ti === 2 ? 0.78 : 1.1) * 0.86;
      m.position.set(Math.cos(ang) * r, 0.002, Math.sin(ang) * r);
      m.rotation.set(-Math.PI / 2, 0, -ang - Math.PI / 2);
      tiers[ti].add(m);
    }
    // vertical axis
    const ax = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, -2.2, 0), new THREE.Vector3(0, 2.6, 0)]), ringMat(0.25));
    base.add(ax);
    // intro: everything starts flat on the floor plane (a 2D read), then the tiers pop up in turn
    const backOut = (t) => { t = Math.min(1, Math.max(0, t)); const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
    decor.intro = (t) => {
      tiers.forEach((g, i) => { g.position.y = g.userData.y * backOut((t - 0.1 - i * 0.14) / 0.45); });
      ax.scale.y = Math.max(0.001, Math.min(1, (t - 0.1) / 0.5));
    };

    // 3D mesh ground (brought back from the patina skin, forge-tinted)
    const grid = new THREE.GridHelper(80, 80, 0x8a2a12, 0x2a0d06); scene.add(grid);
    decor.layout = (R) => {
      base.scale.set(R + 0.8, 1.15, R + 0.8); base.position.y = 0;
      rim.position.set(0, -1.3, R - 1.2); grid.position.y = -C.plateH / 2 - 0.55;
    };
    decor.update = (t, dt) => {
      if (reduceMotion) return false;
      tiers[0].rotation.y += dt * 0.03; tiers[1].rotation.y -= dt * 0.018; tiers[2].rotation.y += dt * 0.045;
      stars.rotation.y += dt * 0.004;
      return true;                                              // forge keeps idling
    };
  }

  /* ---------- turret + plates ---------- */
  const turret = new THREE.Group(); scene.add(turret);
  let plates = [], R = 3.4, STEP = 0.3, cur = 0, flags = { editing: false, hl: new Set() };
  // Infinite deck: the ring has at most SLOTS places. Plates are placed every frame by their wrapped
  // offset from the current position, so stepping past the last card comes round to the first.
  const SLOTS = 14;
  let pos = 0, posT = 0;                                  // deck position in card units (unbounded)
  const wrapOff = (d, n) => { d = ((d % n) + n) % n; return d >= n / 2 ? d - n : d; };
  const modn = (v, n) => ((Math.round(v) % n) + n) % n;

  function roundedRect(w, h, r) {
    const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s;
  }
  const bodyGeo = new THREE.ExtrudeGeometry(roundedRect(C.plateW, C.plateH, 0.09),
    { depth: C.plateD, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 3, curveSegments: 6 });
  bodyGeo.translate(0, 0, -C.plateD / 2);
  const faceGeo = new THREE.PlaneGeometry(C.plateW - 0.06, C.plateH - 0.06);
  const edgeGeo = new THREE.BufferGeometry().setFromPoints(roundedRect(C.plateW + 0.03, C.plateH + 0.03, 0.1).getPoints(12).map((p) => new THREE.Vector3(p.x, p.y, 0)));
  const metalBody = new THREE.MeshStandardMaterial({ color: C.body || 0x18221f, metalness: 0.9, roughness: 0.3 });

  const fav = (url) => chrome.runtime.getURL(`/_favicon/?pageUrl=${encodeURIComponent(url || "")}&size=${C.forge ? 128 : 64}`);
  const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
  const accentOf = () => PANEL;

  function wrap(ctx, text, maxW, maxLines) {
    const words = String(text).split(/\s+/), lines = []; let line = "";
    for (const w of words) {
      const t = line ? line + " " + w : w;
      if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
      if (lines.length === maxLines) break;
    }
    if (lines.length < maxLines && line) lines.push(line);
    if (lines.length === maxLines && words.join(" ").length > lines.join(" ").length) lines[maxLines - 1] = lines[maxLines - 1].replace(/.{0,2}$/, "…");
    return lines;
  }
  function faceCanvas() { const c = document.createElement("canvas"); c.width = 512; c.height = 640; return c; }
  function finishTex(c, card, iconXY, size) {
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const img = new Image(), x = c.getContext("2d");
    img.onload = () => { x.save(); x.globalAlpha = 1; x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high"; x.drawImage(img, iconXY[0], iconXY[1], size, size); x.restore(); tex.needsUpdate = true; kick(); };
    img.src = fav(card.url); return tex;
  }
  // patina: metal plate face
  function drawPatina(card, i, n) {
    const F = SKINS.patina.face, W = 512, H = 640, c = faceCanvas(), x = c.getContext("2d");
    const bg = x.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, F.bg[0]); bg.addColorStop(1, F.bg[1]); x.fillStyle = bg; x.fillRect(0, 0, W, H);
    x.fillStyle = "rgba(0,0,0,.22)"; for (let y = 0; y < H; y += 4) x.fillRect(0, y, W, 1);
    x.strokeStyle = F.frame; x.lineWidth = 2; x.strokeRect(14, 14, W - 28, H - 28);
    x.fillStyle = F.corner; for (const [cx, cy, dx, dy] of [[14, 14, 1, 1], [W - 14, 14, -1, 1], [14, H - 14, 1, -1], [W - 14, H - 14, -1, -1]]) { x.fillRect(cx, cy, 34 * dx, 4 * dy); x.fillRect(cx, cy, 4 * dx, 34 * dy); }
    x.font = "700 30px DSEG7"; x.fillStyle = F.ghost; x.fillText("88", 34, 66); x.fillStyle = F.idx; x.fillText(String(i + 1).padStart(2, "!"), 34, 66);
    x.font = "700 15px Orbitron"; x.fillStyle = F.num; x.textAlign = "right"; x.fillText(`/ ${String(n).padStart(2, "0")}`, W - 34, 62);
    x.textAlign = "center";
    x.strokeStyle = F.well; x.lineWidth = 2; x.beginPath(); x.arc(W / 2, 200, 86, 0, Math.PI * 2); x.stroke();
    x.strokeStyle = F.well2; x.beginPath(); x.arc(W / 2, 200, 100, 0, Math.PI * 2); x.stroke();
    x.font = "700 34px Orbitron"; x.fillStyle = F.title; wrap(x, card.title || host(card.url), W - 80, 3).forEach((l, k) => x.fillText(l, W / 2, 360 + k * 44));
    x.font = "22px 'Share Tech Mono'"; x.fillStyle = F.dom; x.fillText(host(card.url) || card.url.slice(0, 32), W / 2, 520);
    if (card.tag) { x.font = "700 18px Orbitron"; const tw = x.measureText(card.tag).width + 30; x.fillStyle = F.tag; x.fillRect(W / 2 - tw / 2, 548, tw, 32); x.fillStyle = F.tagTx; x.fillText(card.tag, W / 2, 571); }
    return finishTex(c, card, [W / 2 - 64, 136], 128);
  }
  // forge: one-colour glass panel; the site image, large in a hex frame, is the headline
  function drawForge(card, i, n, acc) {
    const W = 512, H = 640, c = faceCanvas(), x = c.getContext("2d");
    x.fillStyle = acc + "1c"; x.fillRect(0, 0, W, H);       // no raster scanlines here: they alias into banding once mip-mapped
    const gr = x.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, "rgba(255,255,255,.06)"); gr.addColorStop(0.5, "rgba(255,255,255,0)"); x.fillStyle = gr; x.fillRect(0, 0, W, H);
    x.strokeStyle = acc; x.lineWidth = 4; x.strokeRect(10, 10, W - 20, H - 20);
    x.globalAlpha = 0.45; x.lineWidth = 2; x.strokeRect(24, 24, W - 48, H - 48); x.globalAlpha = 1;
    x.font = "700 22px Orbitron"; x.fillStyle = acc; x.fillText(String(i + 1).padStart(2, "0"), 40, 64);
    x.fillStyle = "rgba(255,255,255,.45)"; x.textAlign = "right"; x.fillText(`/ ${String(n).padStart(2, "0")}`, W - 40, 64);
    // hex frame around the site image (double outline + dark well)
    const cx = W / 2, cy = 260, hr = 150;
    const hex = (r) => { x.beginPath(); for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + (k * Math.PI) / 3; x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } x.closePath(); };
    hex(hr); x.fillStyle = "rgba(0,0,0,.55)"; x.fill();
    x.shadowColor = acc; x.shadowBlur = 16; x.strokeStyle = acc; x.lineWidth = 4; x.stroke();
    x.shadowBlur = 0; hex(hr + 14); x.globalAlpha = 0.4; x.lineWidth = 2; x.stroke(); x.globalAlpha = 1;
    // short identity under the image
    x.textAlign = "center"; x.font = "700 26px Orbitron"; x.fillStyle = "#fff2dc";
    wrap(x, card.title || host(card.url), W - 90, 2).forEach((l, k) => x.fillText(l, W / 2, 476 + k * 34));
    x.font = "20px 'Share Tech Mono'"; x.fillStyle = "rgba(255,255,255,.6)"; x.fillText(host(card.url) || card.url.slice(0, 32), W / 2, 566);
    if (card.tag) { x.font = "700 16px Orbitron"; const tw = x.measureText(card.tag).width + 24; x.fillStyle = acc; x.fillRect(W / 2 - tw / 2, 582, tw, 28); x.fillStyle = "#000"; x.fillText(card.tag, W / 2, 602); }
    return finishTex(c, card, [cx - 96, cy - 96], 192);
  }

  function clearPlates() {
    for (const p of plates) { p.face.material.map?.dispose(); p.face.material.dispose(); p.glow.material.dispose(); p.edge.material.dispose(); if (p.bodyMat !== metalBody) p.bodyMat.dispose(); turret.remove(p.group); }
    plates = [];
  }
  function layout(n) {
    STEP = (Math.PI * 2) / Math.max(3, Math.min(n, SLOTS));
    R = Math.max(2.6, (C.plateW * 1.22) / STEP);
    decor.layout(R);
  }
  function build(list, index, f) {
    clearPlates(); layout(list.length);
    list.forEach((card, i) => {
      const g = new THREE.Group();
      const acc = accentOf(card, i), accHex = new THREE.Color(acc).getHex();
      const bodyMat = C.forge
        ? new THREE.MeshStandardMaterial({ color: accHex, emissive: accHex, emissiveIntensity: 0.05, metalness: 0.1, roughness: 0.15, transparent: true, opacity: 0.16, depthWrite: false, clippingPlanes: CLIP })
        : metalBody;
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      const face = new THREE.Mesh(faceGeo, new THREE.MeshBasicMaterial({ map: C.forge ? drawForge(card, i, list.length, acc) : drawPatina(card, i, list.length), transparent: C.forge, depthWrite: !C.forge, clippingPlanes: CLIP }));
      face.position.z = C.plateD / 2 + 0.03;
      const edge = new THREE.LineLoop(edgeGeo, new THREE.LineBasicMaterial({ color: C.forge ? accHex : C.gDim, transparent: true, clippingPlanes: CLIP }));
      edge.position.z = C.plateD / 2 + 0.031;
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(C.plateW * 1.9, C.plateH * 1.7),
        new THREE.MeshBasicMaterial({ map: glowTex, color: C.forge ? accHex : C.g, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, clippingPlanes: CLIP }));
      glow.position.z = -C.plateD - 0.05;
      g.add(glow, body, face, edge);
      face.userData.i = i;
      turret.add(g);
      plates.push({ group: g, face, edge, glow, bodyMat, i, lift: 0, acc: accHex });
    });
    cur = Math.max(0, Math.min(index || 0, list.length - 1));
    flags = { editing: false, hl: new Set(), ...(f || {}) };
    pos = posT = cur;
    paintStates(); kick();
  }
  function setIndex(i, f) {
    if (!plates.length) return;
    if (f) flags = { ...flags, ...f };
    const n = plates.length, base = Math.round(posT);
    posT = base + wrapOff(i - modn(base, n), n);           // shortest way round, either direction
    cur = i; paintStates(); kick();
  }
  function setFlags(f) { flags = { ...flags, ...f }; paintStates(); kick(); }
  function paintStates() {
    for (const p of plates) {
      const front = p.i === cur, hl = flags.hl?.has(p.i);
      if (C.forge) {
        const col = front && flags.editing ? C.r : hl ? C.hot : p.acc;
        p.edge.material.color.setHex(col); p.glow.material.color.setHex(col);
        p.targetGlow = front ? 0.22 : hl ? 0.18 : 0;
        p.face.material.opacity = front ? 1 : hl ? 0.9 : 0.55;
        p.bodyMat.opacity = front ? 0.22 : 0.12;
      } else {
        const col = front ? (flags.editing ? C.r : C.g) : hl ? C.hot : C.gDim;
        p.edge.material.color.setHex(col); p.glow.material.color.setHex(col);
        p.targetGlow = front ? 0.55 : hl ? 0.35 : 0;
        p.face.material.color.setScalar(front ? 1.0 : hl ? 0.8 : 0.5);
      }
    }
  }

  /* ---------- camera rig ---------- */
  const cam = { zoom: 0.65, el: C.el, az: 0, boot: 1, bootT0: performance.now(), tilt: 0 };
  const easeOut = (t) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
  function camPose() {
    const dist = R + (C.forge ? 9.5 : 7.6) - cam.zoom * 4.4;
    const b = easeOut(cam.boot);
    const el = cam.el + (1 - b) * 0.55 + cam.tilt, d = dist + (1 - b) * 7;
    camera.position.set(Math.sin(cam.az) * d, Math.sin(el) * d + 0.2, Math.cos(cam.az) * d);
    camera.lookAt(0, (C.forge ? 0.35 : -0.15) + (1 - b) * -1.2, C.forge ? R * 0.25 : R * 0.55);
    spot.position.set(0, 4.5, R + 3); spot.target.position.set(0, 0, R);
  }
  function hud() {
    if (hudZoom) hudZoom.value = Math.round(cam.zoom * 100);
    if (hudZoomVal) hudZoomVal.textContent = Math.round(cam.zoom * 100) + "%";
    const n = Math.max(1, plates.length), az = ((((pos % n) + n) % n) / n) * 360;
    if (hudAz) hudAz.textContent = String(Math.round(az)).padStart(3, "0") + "°";
    if (hudEl) hudEl.textContent = (cam.el >= 0 ? "+" : "-") + String(Math.round(Math.abs(cam.el) * 180 / Math.PI)).padStart(2, "0") + "°";
    if (hudMap) drawMap();
  }
  // orientation minimap: the turret seen from the camera's elevation, one dot per plate
  function drawMap() {
    const x = hudMap.getContext("2d"), W = hudMap.width, H = hudMap.height, cx = W / 2, cy = H / 2 + 4;
    const rx = W * 0.42, ry = Math.max(4, rx * Math.sin(cam.el + 0.05));
    x.clearRect(0, 0, W, H);
    x.strokeStyle = "rgba(240,165,42,.35)"; x.lineWidth = 1; x.beginPath(); x.moveTo(cx, 4); x.lineTo(cx, H - 4); x.stroke();
    x.strokeStyle = "rgba(240,165,42,.85)"; x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); x.stroke();
    x.strokeStyle = "rgba(240,165,42,.3)"; x.beginPath(); x.ellipse(cx, cy, rx * 0.6, ry * 0.6, 0, 0, Math.PI * 2); x.stroke();
    const core = x.createRadialGradient(cx, cy, 0, cx, cy, 10); core.addColorStop(0, "#fff"); core.addColorStop(1, "rgba(255,179,71,0)"); x.fillStyle = core; x.fillRect(cx - 10, cy - 10, 20, 20);
    for (const p of plates) {
      const a = wrapOff(p.i - pos, plates.length) * STEP, px = cx + Math.sin(a) * rx, py = cy + Math.cos(a) * ry, front = p.i === cur;
      x.fillStyle = "#" + new THREE.Color(p.acc || C.g).getHexString(); x.globalAlpha = front ? 1 : 0.6;
      x.beginPath(); x.arc(px, py, front ? 4 : 2.2, 0, Math.PI * 2); x.fill();
      if (front) { x.strokeStyle = "#fff"; x.beginPath(); x.arc(px, py, 6.5, 0, Math.PI * 2); x.stroke(); }
    }
    x.globalAlpha = 1;
  }
  hudZoom?.addEventListener("input", () => { cam.zoom = hudZoom.value / 100; kick(); });

  /* ---------- loop: on demand (patina) / 30 fps idle while visible (forge) ---------- */
  let running = false, last = performance.now(), lastDraw = 0, hover = -1, t0 = performance.now();
  function kick() { if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); } }
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    let moving = false;
    if (cam.boot < 1) { cam.boot = Math.min(1, (now - cam.bootT0) / 1100); moving = true; }
    const k = 1 - Math.exp(-dt * 9);
    if (Math.abs(posT - pos) > 1e-4) { pos += (posT - pos) * k; moving = true; } else pos = posT;
    const nP = plates.length;
    for (const p of plates) {
      const off = wrapOff(p.i - pos, nP), a = off * STEP;
      p.group.position.x = Math.sin(a) * R; p.group.position.z = Math.cos(a) * R; p.group.rotation.y = a;
      const tl = p.i === cur ? 0.12 : p.i === hover ? 0.06 : 0;
      if (Math.abs(tl - p.lift) > 1e-3) { p.lift += (tl - p.lift) * k; moving = true; }
      p.group.position.y = p.lift;
      const tg = p.targetGlow || 0, og = p.glow.material.opacity;
      if (Math.abs(tg - og) > 1e-3) { p.glow.material.opacity = og + (tg - og) * k; moving = true; }
      p.group.visible = Math.abs(a) < (C.forge ? 2.4 : 1.75) && Math.abs(off) < SLOTS / 2 - 0.4;
    }
    if (intro.armed || intro.active) { stepIntro(now); moving = true; }
    const idle = decor.update((now - t0) / 1000, dt);
    // forge idles at ~30 fps; full rate only while something is actually moving
    if (moving || dragging || idle || now - lastDraw > 33) {          // forge: every frame
      camPose(); hud();
      renderer.render(scene, camera);
      lastDraw = now;
    }
    if (moving || dragging || idle) requestAnimationFrame(frame); else running = false;
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) kick(); });

  /* ---------- resize ---------- */
  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); canvas.style.width = w + "px"; canvas.style.height = h + "px";
    camera.aspect = w / h; camera.updateProjectionMatrix(); kick();
  }
  new ResizeObserver(resize).observe(stage);

  /* ---------- picking + drag ---------- */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function pick(ev) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(plates.filter((p) => p.group.visible).map((p) => p.face), false)[0];
    return hit ? hit.object.userData.i : -1;
  }
  let dragging = false, down = null;
  canvas.addEventListener("pointermove", (ev) => {
    if (down) {
      const dx = ev.clientX - down.x, dy = ev.clientY - down.y;
      if (!dragging && Math.hypot(dx, dy) > 6) { dragging = true; canvas.setPointerCapture(ev.pointerId); }
      if (dragging) { posT = pos = down.pos - (dx * 0.006) / STEP; cam.el = Math.max(-0.05, Math.min(0.75, down.el + dy * 0.003)); kick(); }
      return;
    }
    const h = pick(ev);
    if (h !== hover) { hover = h; canvas.style.cursor = h >= 0 ? "pointer" : "grab"; kick(); }
  });
  canvas.addEventListener("pointerdown", (ev) => { if (ev.button === 0) down = { x: ev.clientX, y: ev.clientY, pos, el: cam.el }; });
  canvas.addEventListener("pointerup", (ev) => {
    const wasDrag = dragging; dragging = false; down = null;
    if (wasDrag) {
      const n = plates.length; if (!n) return;
      posT = Math.round(pos); api.onSnap?.(modn(posT, n)); return;
    }
    if (ev.button !== 0) return;
    const i = pick(ev); if (i >= 0) api.onPick?.(i, i === cur, ev);
  });
  canvas.addEventListener("auxclick", (ev) => { if (ev.button === 1) { const i = pick(ev); if (i >= 0) api.onPick?.(i, true, ev); } });
  canvas.addEventListener("pointerleave", () => { if (hover !== -1) { hover = -1; kick(); } });

  /* ---------- intro: flat deck -> rings pop up -> vertical laser scan reveals the panels ---------- */
  const intro = { armed: false, active: false, t0: 0 };
  const T_INTRO = 1.5, SCAN_AT = 0.62, SCAN_DUR = 0.78;
  const beam = document.createElement("div"); beam.id = "scanBeam"; stage.append(beam);
  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _up = new THREE.Vector3();
  function setScan(sx) {                     // sx in NDC (-1 left .. 1 right); keep what lies left of it
    if (sx === null) { scanPlane.normal.set(0, 1, 0); scanPlane.constant = 1e6; return; }
    camPose(); camera.updateMatrixWorld();
    _a.set(sx, 0, 0.5).unproject(camera).sub(camera.position).normalize();
    _up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    _b.crossVectors(_up, _a).normalize();
    scanPlane.setFromNormalAndCoplanarPoint(_b, camera.position);
  }
  function applyIntro(t) {
    decor.intro(t);
    cam.tilt = (C.forge ? 1.05 : 0.95) * (1 - easeOut(t / 0.95));  // near top-down (flat, 2D) -> working angle
    const p = Math.min(1, Math.max(0, (t - SCAN_AT) / SCAN_DUR)), sx = -1.08 + 2.16 * p;
    setScan(t >= SCAN_AT + SCAN_DUR ? null : sx);
    beam.style.display = p > 0 && p < 1 ? "block" : "none";
    beam.style.left = ((sx + 1) / 2 * 100).toFixed(2) + "%";
  }
  function stepIntro(now) {
    if (intro.armed) { applyIntro(0); return; }
    const t = (now - intro.t0) / 1000;
    applyIntro(Math.min(t, T_INTRO));
    if (t >= T_INTRO) { intro.active = false; cam.tilt = 0; setScan(null); beam.style.display = "none"; window.dispatchEvent(new Event("anvil-intro-done")); }
  }
  function startIntro() { if (!intro.armed) return; intro.armed = false; intro.active = true; intro.t0 = performance.now(); kick(); }
  function armIntro() {
    if (reduceMotion) return;
    intro.armed = true; intro.active = false; applyIntro(0); kick();
    if (!window.ANVIL_BOOT || window.ANVIL_BOOT.done) startIntro();
  }
  window.addEventListener("anvil-boot-reveal", startIntro);
  armIntro();                                         // both skins: flat start, (rings,) laser scan

  const api = { build, setIndex, setFlags, intro: armIntro, onPick: null, onSnap: null };
  window.Deck3D = api;
  document.body.classList.add("gl");
  resize();
  console.log(`[ANVIL] 3D deck online · three r${THREE.REVISION} · ${C.forge ? "forge orrery · MSAA" : "patina turret"}`);
  window.dispatchEvent(new CustomEvent("deck3d-ready", { detail: { ok: true } }));
}

document.fonts.ready.then(() => Promise.all(["700 30px DSEG7", "700 34px Orbitron", "900 44px Orbitron", "22px 'Share Tech Mono'"].map((f) => document.fonts.load(f))))
  .catch(() => {}).then(init);
