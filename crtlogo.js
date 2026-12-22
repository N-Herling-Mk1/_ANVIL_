// ANVIL header logo on a cathode screen: RGB channel shear, scanlines, rolling raster band,
// and static that arrives on an aperiodic schedule (exponential gaps, random strength).
// ~30 fps while the tab is visible; one clean still frame under prefers-reduced-motion.
(() => {
  const cv = document.getElementById("logoCrt");
  if (!cv) return;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const x = cv.getContext("2d");
  const img = new Image();
  let W = 0, H = 0, dpr = 1, chans = [], box = null, noise = null, nx = null;

  // glitch state: level decays; next event time drawn from an exponential distribution
  const G = { level: 0, amp: 0, band: 0.5, bandW: 0.2, jumpY: 0, next: 0, flick: 0.06 };
  const expGap = (mean) => -Math.log(1 - Math.random()) * mean;
  function schedule(now) { G.next = now + Math.max(350, expGap(2300)); }
  function fire() {
    const big = Math.random() < 0.28;
    G.level = 1;
    G.amp = big ? 0.7 + Math.random() * 0.6 : 0.15 + Math.random() * 0.3;
    G.band = Math.random(); G.bandW = 0.08 + Math.random() * (big ? 0.35 : 0.15);
    G.jumpY = big && Math.random() < 0.5 ? (Math.random() < 0.5 ? -1 : 1) * (2 + Math.random() * 4) : 0;
  }

  function size() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    const r = cv.getBoundingClientRect();
    W = Math.max(1, Math.round(r.width * dpr)); H = Math.max(1, Math.round(r.height * dpr));
    cv.width = W; cv.height = H;
    // fit logo with a margin so the shear never clips
    const m = 0.07, s = Math.min((W * (1 - 2 * m)) / img.naturalWidth, (H * (1 - 2 * m)) / img.naturalHeight);
    const w = Math.round(img.naturalWidth * s), h = Math.round(img.naturalHeight * s);
    box = { x: Math.round((W - w) / 2), y: Math.round((H - h) / 2), w, h };
    // one canvas per colour channel; drawn back with "lighter" they recombine to the original
    chans = ["#ff0000", "#00ff00", "#0000ff"].map((col) => {
      const c = document.createElement("canvas"); c.width = W; c.height = H; const k = c.getContext("2d");
      k.drawImage(img, box.x, box.y, w, h);
      k.globalCompositeOperation = "multiply"; k.fillStyle = col; k.fillRect(0, 0, W, H);
      k.globalCompositeOperation = "destination-in"; k.drawImage(img, box.x, box.y, w, h);
      return c;
    });
    noise = document.createElement("canvas"); noise.width = Math.ceil(W / 2); noise.height = Math.ceil(H / 2);
    nx = noise.getContext("2d");
  }

  function drawStatic(alpha) {
    if (alpha < 0.01) return;
    const id = nx.createImageData(noise.width, noise.height), d = id.data;
    for (let k = 0; k < d.length; k += 4) { const v = (Math.random() * 255) | 0; d[k] = d[k + 1] = d[k + 2] = v; d[k + 3] = 255; }
    nx.putImageData(id, 0, 0);
    x.save(); x.globalCompositeOperation = "source-atop"; x.globalAlpha = alpha; x.imageSmoothingEnabled = false;
    x.drawImage(noise, 0, 0, W, H); x.restore();
  }

  function frame(now) {
    if (!box) return;
    const t = now / 1000;
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H);
    x.globalCompositeOperation = "lighter";
    const g = reduce ? 0 : G.level * G.amp;
    const split = (reduce ? 0.6 : 0.8 + Math.sin(t * 1.3) * 0.3) * dpr;   // resting chromatic fringe
    const dy = G.jumpY * G.level * dpr;
    const offs = [split, 0, -split];                                       // R right, B left
    if (g < 0.02) {
      chans.forEach((c, k) => x.drawImage(c, offs[k], dy));
    } else {
      // shear: strips slide sideways; inside the hit band they jitter hard, outside they slant
      const strip = Math.max(2, Math.round(2 * dpr));
      for (let y = 0; y < H; y += strip) {
        const v = y / H, inBand = Math.abs(v - G.band) < G.bandW;
        const slant = (v - 0.5) * 10 * g * dpr;
        const jit = inBand ? (Math.random() - 0.5) * 26 * g * dpr : 0;
        const base = slant + jit;
        for (let k = 0; k < 3; k++) {
          const dx = base * (k === 1 ? 0.55 : 1) + offs[k] * (1 + 4 * g);
          x.drawImage(chans[k], 0, y, W, strip, dx, y + dy, W, strip);
        }
      }
    }
    x.globalCompositeOperation = "source-over";
    // static: low aperiodic flicker always, a burst on every glitch
    if (!reduce) {
      if (Math.random() < 0.08) G.flick = 0.02 + Math.random() * 0.09;
      drawStatic(G.flick + g * 0.55);
    }
    // scanlines + rolling raster band, only over the lit logo pixels
    x.save(); x.globalCompositeOperation = "source-atop";
    x.fillStyle = "rgba(0,0,0,.38)";
    const pitch = Math.max(2, Math.round(3 * dpr));
    for (let y = 0; y < H; y += pitch) x.fillRect(0, y, W, Math.max(1, Math.round(dpr)));
    if (!reduce) {
      const by = ((t * 0.22) % 1.4 - 0.2) * H, bh = H * 0.22;
      const gr = x.createLinearGradient(0, by - bh, 0, by + bh);
      gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.5, "rgba(255,240,220,.16)"); gr.addColorStop(1, "rgba(255,255,255,0)");
      x.fillStyle = gr; x.fillRect(0, by - bh, W, bh * 2);
    }
    x.restore();
    cv.style.opacity = reduce ? 1 : (0.9 + Math.random() * 0.1 - g * 0.15).toFixed(3);
  }

  let last = 0, prev = 0;
  function loop(now) {
    if (document.hidden) { running = false; return; }
    if (now >= G.next) { fire(); schedule(now); }
    G.level *= Math.exp(-(now - (prev || now)) / 1000 * 7); prev = now;   // ~140 ms decay, wall-clock
    if (now - last >= 33) { frame(now); last = now; }
    requestAnimationFrame(loop);
  }
  let running = false;
  function start() { if (reduce) { frame(performance.now()); return; } if (!running) { running = true; last = 0; prev = 0; requestAnimationFrame(loop); } }

  img.onload = () => { size(); schedule(performance.now()); start(); };
  img.src = "img/anvil_logo2.png";
  new ResizeObserver(() => { if (img.complete && img.naturalWidth) { size(); frame(performance.now()); } }).observe(cv);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) start(); });
})();
