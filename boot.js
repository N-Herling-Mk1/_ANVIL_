// ANVIL boot splash (1.75 s), then hands off to the 3D deck intro.
//   mode "1": red anvil outline, back lighting ramps from a low ember to an intense blaze.
//   mode "2": the anvil as drawn; circuit traces grow out of its edge and spread.
//   mode "off": no splash; the deck intro still runs.
// Both end by flying the logo into the header slot. Click / Esc / any key skips.
// Mode is kept in localStorage "anvilBoot". Skipped entirely under prefers-reduced-motion.
(() => {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const MODES = ["1", "2", "off"];
  let mode = "1";
  try { mode = localStorage.getItem("anvilBoot") || "1"; } catch {}
  if (!MODES.includes(mode)) mode = "1";

  // outer-edge points of the anvil (x, y in 0..1 of the logo, outward normal nx, ny)
  const SEEDS = [[0.3611,0.1737,-0.857,-0.514],[0.3542,0.2227,-0.857,-0.514],[0.3222,0.2361,-0.0,-1.0],[0.2875,0.2361,-0.0,-1.0],[0.2528,0.2361,-0.0,-1.0],[0.2181,0.2361,-0.0,-1.0],[0.1833,0.2361,-0.0,-1.0],[0.1486,0.2361,-0.0,-1.0],[0.1139,0.2361,-0.0,-1.0],[0.0931,0.245,-0.874,0.486],[0.1056,0.3007,-0.707,0.707],[0.1319,0.3474,-0.781,0.625],[0.1625,0.3987,-0.514,0.857],[0.1958,0.4321,-0.447,0.894],[0.2306,0.4543,-0.287,0.958],[0.2653,0.4722,-0.371,0.928],[0.2986,0.5033,-0.894,0.447],[0.3111,0.5568,-0.995,0.1],[0.3014,0.6102,-0.8,-0.6],[0.2708,0.657,-0.573,-0.819],[0.2417,0.706,-0.857,-0.514],[0.2236,0.7595,-0.848,-0.53],[0.2069,0.8129,-0.857,-0.514],[0.2264,0.8285,-0.0,1.0],[0.2611,0.8285,-0.0,1.0],[0.2931,0.8374,-0.11,0.994],[0.3278,0.8374,-0.0,1.0],[0.3597,0.833,0.868,0.496],[0.3806,0.7773,0.664,0.747],[0.4153,0.7706,-0.0,1.0],[0.45,0.7706,-0.0,1.0],[0.4847,0.7706,-0.0,1.0],[0.5194,0.7706,-0.0,1.0],[0.5542,0.7706,-0.0,1.0],[0.5889,0.7706,-0.0,1.0],[0.6236,0.7706,-0.0,1.0],[0.65,0.8129,-0.819,0.573],[0.6792,0.8307,-0.0,1.0],[0.7139,0.8307,0.1,0.995],[0.7486,0.8285,-0.0,1.0],[0.7833,0.8307,-0.0,1.0],[0.8014,0.8129,0.894,-0.447],[0.7819,0.7572,0.857,-0.514],[0.7667,0.7016,0.981,-0.196],[0.7403,0.6526,0.625,-0.781],[0.7097,0.6036,0.789,-0.614],[0.6944,0.5501,1.0,0.0],[0.7069,0.4944,0.781,0.625],[0.7319,0.4499,0.555,0.832],[0.7667,0.4254,0.371,0.928],[0.8014,0.4098,-0.0,1.0],[0.8361,0.392,0.371,0.928],[0.8653,0.3608,0.958,0.287],[0.8833,0.3051,0.894,0.447],[0.9056,0.2584,0.857,0.514],[0.9194,0.2027,0.958,0.287],[0.9167,0.1737,-0.0,-1.0],[0.8819,0.1737,-0.0,-1.0],[0.8472,0.1737,-0.0,-1.0],[0.8125,0.1737,-0.0,-1.0],[0.7778,0.1737,-0.0,-1.0],[0.7431,0.1737,-0.0,-1.0],[0.7083,0.1737,-0.0,-1.0],[0.6736,0.1737,-0.0,-1.0],[0.6389,0.1737,-0.0,-1.0],[0.6042,0.1737,-0.0,-1.0],[0.5694,0.1737,-0.0,-1.0],[0.5347,0.1737,-0.0,-1.0],[0.5,0.1737,-0.0,-1.0],[0.4653,0.1737,-0.0,-1.0],[0.4306,0.1737,-0.0,-1.0],[0.3958,0.1737,-0.0,-1.0]];
  const LW = 720, LH = 449;                       // logo art units
  // One shared timeline for both modes (1.75 s total). Main-phase keyframes are fractions u of T_MAIN,
  // and both modes build until LAND1, so neither finishes its show before the other.
  const T_MAIN = 1.40, T_FLY = 0.35;              // seconds
  const LAND0 = 0.72, LAND1 = 0.94;               // the full logo fades in over u = LAND0..LAND1

  const boot = { done: false, mode };
  if (!reduce && mode !== "off") document.documentElement.classList.add("booting");   // black until the splash is up
  window.ANVIL_BOOT = boot;
  const reveal = () => { if (!boot.done) { boot.done = true; window.dispatchEvent(new Event("anvil-boot-reveal")); } };

  const load = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
  // per-skin palette: FORGE red, PATINA green (its logo variant has green lightning, same flame)
  const PATINA = document.documentElement.dataset.skin === "patina";
  const PAL = PATINA
    ? { logo: "img/anvil_logo2_patina.png", edge: "#43c6a0", hot: "#e2fff6", glowS: "#43c6a0", glowL: "#2fae8a", tri: "#ff7a1a",
        trWide: "67,198,160", trCore: "140,235,205", trHead: "230,255,246", trPad: "120,225,195" }
    : { logo: "img/anvil_logo2.png", edge: "#ff2a1a", hot: "#ffd2a0", glowS: "#ff2a1a", glowL: "#ff3a10", tri: "#ff7a1a",
        trWide: "255,40,20", trCore: "255,120,80", trHead: "255,235,210", trPad: "255,150,90" };
  const assets = Promise.all([PAL.logo, "img/anvil_body.png", "img/anvil_edge.png", "img/anvil_tri.png"].map(load));

  function tinted(mask, color, blur = 0, pad = 0) {
    const c = document.createElement("canvas"); c.width = LW + pad * 2; c.height = LH + pad * 2; const x = c.getContext("2d");
    if (blur) x.filter = `blur(${blur}px)`;
    x.drawImage(mask, pad, pad, LW, LH); x.filter = "none";
    x.globalCompositeOperation = "source-in"; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
    return c;
  }

  // circuit traces: 45-degree routed polylines leaving the outline, with branches and end pads
  function makeTraces() {
    let s = 1234567; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    const dirs = [...Array(8)].map((_, k) => [Math.cos((k * Math.PI) / 4), Math.sin((k * Math.PI) / 4)]);
    const snap = (nx, ny) => { const a = Math.atan2(ny, nx); return ((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8; };
    const out = [];
    function grow(x, y, d, segs, delay, depth) {
      const pts = [[x, y]]; let len = 0;
      for (let k = 0; k < segs; k++) {
        if (k && rnd() < 0.55) d = (d + (rnd() < 0.5 ? 1 : 7)) % 8;          // 45-degree jog
        const L = 10 + rnd() * (depth ? 22 : 38);
        x += dirs[d][0] * L; y += dirs[d][1] * L; pts.push([x, y]); len += L;
        if (!depth && k === 1 && rnd() < 0.35) grow(x, y, (d + (rnd() < 0.5 ? 1 : 7)) % 8, 2, delay + 0.12, 1);
      }
      out.push({ pts, len, delay, pad: rnd() < 0.7 ? (rnd() < 0.3 ? "ring" : "dot") : null, w: depth ? 1.2 : 1.8 });
    }
    SEEDS.forEach(([u, v, nx, ny], i) => {
      if (i % 2 && rnd() < 0.35) return;                                       // gaps, so it reads as routing
      grow(u * LW + nx * 3, v * LH + ny * 3, snap(nx, ny), 2 + Math.floor(rnd() * 3), 0.08 + rnd() * 0.32, 0);
    });
    return out;
  }
  function polyTo(x, pts, upto) {                  // stroke a polyline up to length "upto"; return head point
    x.moveTo(pts[0][0], pts[0][1]); let left = upto, head = pts[0];
    for (let k = 1; k < pts.length && left > 0; k++) {
      const [ax, ay] = pts[k - 1], [bx, by] = pts[k], L = Math.hypot(bx - ax, by - ay), f = Math.min(1, left / L);
      head = [ax + (bx - ax) * f, ay + (by - ay) * f]; x.lineTo(head[0], head[1]); left -= L;
    }
    return head;
  }

  const ease = (t) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
  const easeIn = (t) => Math.pow(Math.min(1, Math.max(0, t)), 2.2);
  const clamp = (t) => Math.min(1, Math.max(0, t));

  // ---- boot voice: audio/voice.json + audio/<line>.wav, made by tools/anvil_voice_piper.py.
  // Tries the page first; if Chrome refuses sound before a click, asks the service worker to play it
  // from an offscreen document. No files -> silent, and the VOICE button says so.
  const voice = {
    on: (() => { try { return localStorage.getItem("anvilVoice") !== "off"; } catch { return true; } })(),
    via: "",
    ready: fetch("audio/voice.json").then((r) => (r.ok ? r.json() : null)).catch(() => null),
    async sequence(ids) {                                 // page playback, back to back (used from a click)
      const meta = await this.ready;
      for (const id of ids) {
        const line = meta?.lines?.[id]; if (!line) continue;
        const a = new Audio(line.file); a.volume = 0.9;
        try { await a.play(); await new Promise((ok) => { a.onended = ok; a.onerror = ok; }); } catch { return; }
      }
    },
    async play(id) {
      if (!this.on) return;
      const line = (await this.ready)?.lines?.[id]; if (!line) return;
      const a = new Audio(line.file); a.volume = 0.9;
      try { await a.play(); this.via = "page"; }
      catch (e) {
        if (e.name !== "NotAllowedError" || !window.chrome?.runtime?.sendMessage) { this.via = "error: " + e.name; return; }
        try { const r = await chrome.runtime.sendMessage({ to: "bg", type: "voice", file: line.file, volume: 0.9 }); this.via = r?.ok ? r.via : "failed: " + r?.why; }
        catch (e2) { this.via = "failed: " + e2.message; }
      }
    },
  };

  // "hello" waits for the deck intro to finish (deck3d fires anvil-intro-done); a timer covers the
  // cases with no intro (no WebGL), so it is never lost
  let helloArmed = false, helloTimer = 0;
  function armHello() {
    helloArmed = true; clearTimeout(helloTimer);
    helloTimer = setTimeout(sayHello, (T_MAIN + T_FLY) * 1000 + 2200);
  }
  function sayHello() { if (!helloArmed) return; helloArmed = false; clearTimeout(helloTimer); voice.play("hello"); }
  addEventListener("anvil-intro-done", sayHello);

  let running = null;
  async function play(m) {
    if (running) running.stop();
    const header = document.getElementById("logoCrt") || document.querySelector("#top .logo");
    if (reduce || m === "off") { document.documentElement.classList.remove("booting"); if (header) header.style.visibility = ""; reveal(); return; }
    const [logo, body, edge, tri] = await assets;
    if (!logo || !body || !edge) { document.documentElement.classList.remove("booting"); if (header) header.style.visibility = ""; reveal(); return; }

    const ov = document.createElement("div"); ov.id = "bootOv";
    const cv = document.createElement("canvas"); ov.append(cv); document.body.append(ov);
    document.documentElement.classList.remove("booting");
    voice.play("boot"); armHello();
    const x = cv.getContext("2d");
    if (header) header.style.visibility = "hidden";

    const PAD = 90;
    const redEdge = tinted(edge, PAL.edge), hotEdge = tinted(edge, PAL.hot);
    const glowS = tinted(body, PAL.glowS, 10, PAD), glowL = tinted(body, PAL.glowL, 34, PAD);
    const triGlow = tri ? tinted(tri, PAL.tri, 14, PAD) : null;
    const core = document.createElement("canvas"); core.width = LW; core.height = LH;   // anvil without its lightning
    { const k = core.getContext("2d"); k.drawImage(body, 0, 0, LW, LH); if (tri) k.drawImage(tri, 0, 0, LW, LH);
      k.globalCompositeOperation = "source-in"; k.drawImage(logo, 0, 0, LW, LH); }
    const traces = makeTraces();

    let dpr = 1, VW = 0, VH = 0;
    const size = () => { dpr = Math.min(devicePixelRatio || 1, 2); VW = innerWidth; VH = innerHeight; cv.width = VW * dpr; cv.height = VH * dpr; };
    size(); addEventListener("resize", size);

    const t0 = performance.now(); let raf = 0, fired = false, alive = true;
    function stop() {
      if (!alive) return; alive = false; cancelAnimationFrame(raf); removeEventListener("resize", size);
      removeEventListener("keydown", skip, true); ov.remove(); if (header) header.style.visibility = ""; reveal(); running = null;
    }
    function skip(e) { if (e.key !== "Escape" && e.key !== " " && e.key !== "Enter") return; e.preventDefault(); e.stopPropagation(); stop(); }
    ov.addEventListener("pointerdown", stop); addEventListener("keydown", skip, true);
    running = { stop };

    function frame(now) {
      const t = (now - t0) / 1000;
      x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, cv.width, cv.height);
      // splash rect -> header rect during the fly
      const sw = Math.min(VW * 0.6, 820), sh = sw * LH / LW;
      let r = { x: (VW - sw) / 2, y: (VH - sh) / 2 - VH * 0.04, w: sw, h: sh };
      const fly = ease((t - T_MAIN) / T_FLY);
      if (fly > 0 && header) {
        const hb = header.getBoundingClientRect(), m = header.tagName === "CANVAS" ? 0.07 : 0;   // the CRT canvas pads its art
        const tr = { x: hb.left + hb.width * m, y: hb.top + hb.height * m, w: hb.width * (1 - 2 * m), h: hb.height * (1 - 2 * m) };
        r = { x: r.x + (tr.x - r.x) * fly, y: r.y + (tr.y - r.y) * fly, w: r.w + (tr.w - r.w) * fly, h: r.h + (tr.h - r.h) * fly };
        if (!fired) { fired = true; reveal(); }                              // deck intro starts under the fly
      }
      ov.style.background = `rgba(0,0,0,${(1 - fly).toFixed(3)})`;
      x.setTransform(dpr * r.w / LW, 0, 0, dpr * r.h / LH, dpr * r.x, dpr * r.y);   // draw in logo units
      const drawPad = (c, a) => { x.globalAlpha = a; x.drawImage(c, -PAD, -PAD); };

      const u = t / T_MAIN, land = clamp((u - LAND0) / (LAND1 - LAND0));
      if (m === "1") {
        const on = u < 0.11 ? (Math.random() < 0.55 ? 1 : 0.15) : 1;           // tube strike flicker
        const back = easeIn((u - 0.08) / (LAND1 - 0.08));                      // low -> intense, peaks at LAND1
        x.globalCompositeOperation = "lighter";
        drawPad(glowL, (0.12 + 0.88 * back) * on);
        drawPad(glowL, 0.9 * back * back * on);
        drawPad(glowS, (0.2 + 0.8 * back) * on);
        if (triGlow) drawPad(triGlow, 0.85 * back * on);
        x.globalCompositeOperation = "source-over";
        x.globalAlpha = on * (1 - land * 0.6); x.drawImage(redEdge, 0, 0);
        x.globalCompositeOperation = "lighter"; x.globalAlpha = on * back * 0.9; x.drawImage(hotEdge, 0, 0);
        x.globalCompositeOperation = "source-over";
        x.globalAlpha = land; x.drawImage(logo, 0, 0, LW, LH);                       // the real art lands
      } else {
        x.globalAlpha = clamp(u / 0.09); x.drawImage(core, 0, 0);
        // traces
        x.lineCap = "round"; x.lineJoin = "round";
        const fade = 1 - clamp((u - LAND1) / (1 - LAND1)) * 0.75;
        for (const tr of traces) {
          const p = ease((u - (0.06 + (tr.delay - 0.08) / 0.32 * 0.30)) / 0.58); if (p <= 0) continue;   // last trace lands at LAND1
          const upto = tr.len * p;
          x.globalCompositeOperation = "lighter";
          x.beginPath(); polyTo(x, tr.pts, upto); x.strokeStyle = `rgba(${PAL.trWide},${0.35 * fade})`; x.lineWidth = tr.w * 4; x.stroke();
          x.beginPath(); const head = polyTo(x, tr.pts, upto); x.strokeStyle = `rgba(${PAL.trCore},${0.95 * fade})`; x.lineWidth = tr.w; x.stroke();
          if (p < 1) { x.fillStyle = `rgba(${PAL.trHead},.95)`; x.beginPath(); x.arc(head[0], head[1], 2.6, 0, 7); x.fill(); }
          else if (tr.pad) {
            const e = tr.pts[tr.pts.length - 1]; x.fillStyle = x.strokeStyle = `rgba(${PAL.trPad},${fade})`;
            x.beginPath(); x.arc(e[0], e[1], tr.pad === "ring" ? 3.6 : 2.4, 0, 7);
            if (tr.pad === "ring") { x.lineWidth = 1.2; x.stroke(); } else x.fill();
          }
          x.globalCompositeOperation = "source-over";
        }
        x.globalAlpha = land; x.drawImage(logo, 0, 0, LW, LH);                       // glow arrives as the traces settle
      }
      x.globalAlpha = 1;
      if (t >= T_MAIN + T_FLY) { stop(); return; }
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
  }

  window.AnvilBoot = {
    voice,
    get mode() { return mode; },
    cycle() { mode = MODES[(MODES.indexOf(mode) + 1) % MODES.length]; try { localStorage.setItem("anvilBoot", mode); } catch {} return mode; },
    replay() { boot.done = false; play(mode); window.Deck3D?.intro?.(); },
  };
  const label = () => { const b = document.getElementById("bootBtn"); if (b) b.querySelector("span").textContent = "BOOT " + (mode === "off" ? "OFF" : mode); };
  async function voiceLabel() {
    const b = document.getElementById("voiceBtn"); if (!b) return;
    const meta = await voice.ready, has = !!meta?.lines?.boot;
    b.querySelector("span").textContent = !has ? "VOICE —" : voice.on ? "VOICE ON" : "VOICE OFF";
    b.classList.toggle("off", !has || !voice.on);
    b.title = has ? `Boot voice on / off · ${meta.voice} · ` + Object.values(meta.lines).map((l) => `"${l.text}"`).join(" + ") : "No voice files yet: run anvil_voice_piper.py --voice <model>, then reload ANVIL";
  }
  const start = () => {
    label(); voiceLabel();
    document.getElementById("voiceBtn")?.addEventListener("click", async () => {
      if (!(await voice.ready)?.lines?.boot) return;
      voice.on = !voice.on; try { localStorage.setItem("anvilVoice", voice.on ? "on" : "off"); } catch {}
      voiceLabel(); if (voice.on) voice.sequence(["boot", "hello"]);   // turning it on plays the lines once
    });
    document.getElementById("bootBtn")?.addEventListener("click", () => { window.AnvilBoot.cycle(); label(); window.AnvilBoot.replay(); });
    addEventListener("keydown", (e) => { if ((e.key === "b" || e.key === "B") && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName || "")) { window.AnvilBoot.replay(); } });
    play(mode);
  };
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", start); else start();
})();
