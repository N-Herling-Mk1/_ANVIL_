// ANVIL sound effects, synthesised live with Web Audio (no sound files):
//   boop        - the deck moves to another card (or another deck)
//   open sound  - a website is opened; pick one with the OPEN switch in the top bar:
//                 BELL (deep bell) or one of six original 80s/90s console-style effects
// SFX on/off: localStorage "anvilSfx"; open sound: localStorage "anvilOpenSnd".
// Console-style sounds step their pitch once per 1/60 s video frame, as the old sound chips did.
(() => {
  let ctx = null, master = null, lastBoop = 0;
  let on = true, openSnd = "powerup";
  try { on = localStorage.getItem("anvilSfx") !== "off"; openSnd = localStorage.getItem("anvilOpenSnd") || "powerup"; } catch {}

  function ac() {
    if (!ctx) {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
      ctx = new C(); master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }
  for (const ev of ["pointerdown", "keydown"]) addEventListener(ev, () => { if (on) ac(); }, { capture: true });

  // ---------------------------------------------------------------- building blocks
  const FRAME = 1 / 60;
  const N = (semis) => 440 * Math.pow(2, semis / 12);                 // semitones from A4
  const pulses = new WeakMap();
  function pulse(c, duty) {                                           // NES-style pulse wave (12.5 / 25 / 50 %)
    let m = pulses.get(c); if (!m) pulses.set(c, (m = {}));
    if (m[duty]) return m[duty];
    const n = 48, re = new Float32Array(n), im = new Float32Array(n);
    for (let k = 1; k < n; k++) { re[k] = Math.sin(2 * Math.PI * k * duty) / (k * Math.PI); im[k] = (1 - Math.cos(2 * Math.PI * k * duty)) / (k * Math.PI); }
    return (m[duty] = c.createPeriodicWave(re, im));
  }
  function osc(c, out, t, { type = "square", duty, f }) {
    const o = c.createOscillator(), g = c.createGain();
    if (duty) o.setPeriodicWave(pulse(c, duty)); else o.type = type;
    o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0, t);
    o.connect(g).connect(out);
    return { o, g, f: o.frequency, gain: g.gain };
  }
  function adsr(gain, t, peak, attack, hold, release) {
    gain.setValueAtTime(0.0001, t);
    gain.exponentialRampToValueAtTime(peak, t + attack);
    gain.setValueAtTime(peak, t + attack + hold);
    gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
    return t + attack + hold + release;
  }
  function echo(c, out, time = 0.12, feedback = 0.35, wet = 0.45) {   // 16-bit style echo (SNES-ish)
    const inp = c.createGain(), d = c.createDelay(1), fb = c.createGain(), w = c.createGain(), lp = c.createBiquadFilter();
    d.delayTime.value = time; fb.gain.value = feedback; w.gain.value = wet; lp.type = "lowpass"; lp.frequency.value = 3200;
    inp.connect(out); inp.connect(d); d.connect(lp).connect(fb).connect(d); lp.connect(w).connect(out);
    return inp;
  }
  function noise(c, out, t, dur, { from = 6000, to = 400, peak = 0.12 } = {}) {
    const len = Math.ceil(c.sampleRate * dur), b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = b; f.type = "lowpass"; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(peak, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(out); s.start(t); s.stop(t + dur);
  }

  // ---------------------------------------------------------------- the sounds  (play(c, out, t) -> end time)
  const SOUNDS = {
    // deep resonating bell: church-bell partials on G4, shimmering detuned prime, synthetic room
    bell: { label: "BELL", play(c, out, t) {
      const len = Math.floor(c.sampleRate * 2.4), ir = c.createBuffer(2, len, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
      const conv = c.createConvolver(), wet = c.createGain(), lp = c.createBiquadFilter();
      conv.buffer = ir; wet.gain.value = 0.32; lp.type = "lowpass"; lp.frequency.value = 2600;
      lp.connect(conv).connect(wet).connect(out);
      let end = t;
      for (const [r, a, d] of [[0.5, 0.11, 2.6], [1, 0.15, 2.2], [1.004, 0.07, 2.0], [1.19, 0.055, 1.4], [1.5, 0.04, 1.1], [2, 0.07, 1.3], [2.74, 0.025, 0.7], [4.07, 0.012, 0.35]]) {
        const v = osc(c, out, t, { type: "sine", f: 392 * r }); v.g.connect(lp);
        end = Math.max(end, adsr(v.gain, t, a, 0.005, 0, d)); v.o.start(t); v.o.stop(t + d + 0.05);
      }
      return end;
    } },
    // warp pipe: 25 % pulse sweeping up three octaves in frame steps, an octave-down shadow under it
    warp: { label: "WARP", play(c, out, t) {
      const a = osc(c, out, t, { duty: 0.25, f: N(-14) }), b = osc(c, out, t, { duty: 0.5, f: N(-26) });
      const frames = 26;
      for (let k = 0; k <= frames; k++) {
        const x = k / frames, tt = t + k * FRAME;
        a.f.setValueAtTime(N(-14) * Math.pow(8, x), tt); b.f.setValueAtTime(N(-26) * Math.pow(8, x), tt);
      }
      const end = adsr(a.gain, t, 0.19, 0.004, frames * FRAME - 0.06, 0.12); adsr(b.gain, t, 0.08, 0.004, frames * FRAME - 0.06, 0.12);
      for (const v of [a, b]) { v.o.start(t); v.o.stop(end + 0.05); }
      return end;
    } },
    // power-up: fast rising major arpeggio, 3 frames a note, top note held and decaying
    powerup: { label: "POWER-UP", play(c, out, t) {
      const v = osc(c, out, t, { duty: 0.25, f: N(3) }), notes = [3, 7, 10, 15, 19, 22, 27];   // C5 E5 G5 C6 E6 G6 C7
      notes.forEach((s, i) => v.f.setValueAtTime(N(s), t + i * 3 * FRAME));
      const end = adsr(v.gain, t, 0.18, 0.003, notes.length * 3 * FRAME, 0.28);
      v.o.start(t); v.o.stop(end + 0.05); return end;
    } },
    // menu select: crisp 12.5 % pulse triad blip
    select: { label: "SELECT", play(c, out, t) {
      const v = osc(c, out, t, { duty: 0.125, f: N(12) });
      [12, 16, 19].forEach((s, i) => v.f.setValueAtTime(N(s), t + i * 2 * FRAME));        // A5 C#6 E6
      const end = adsr(v.gain, t, 0.24, 0.002, 6 * FRAME, 0.09);
      v.o.start(t); v.o.stop(end + 0.05); return end;
    } },
    // item chime: triangle arpeggio through a 16-bit echo
    chime: { label: "CHIME", play(c, out, t) {
      const bus = echo(c, out, 0.11, 0.38, 0.5); let end = t;
      [19, 23, 26, 31].forEach((s, i) => {                                                  // E6 G#6 B6 E7
        const st = t + i * 0.065, v = osc(c, bus, st, { type: "triangle", f: N(s) });
        end = Math.max(end, adsr(v.gain, st, 0.24, 0.003, 0.02, 0.32)); v.o.start(st); v.o.stop(st + 0.4);
      });
      return end + 0.6;
    } },
    // laser zap: saw diving four octaves in frame steps, with a filtered noise burst
    zap: { label: "ZAP", play(c, out, t) {
      const v = osc(c, out, t, { type: "sawtooth", f: 1800 }), frames = 16;
      for (let k = 0; k <= frames; k++) v.f.setValueAtTime(1800 * Math.pow(1 / 16, k / frames), t + k * FRAME);
      const end = adsr(v.gain, t, 0.15, 0.002, frames * FRAME * 0.6, 0.12);
      noise(c, out, t, 0.18, { from: 7000, to: 500, peak: 0.1 });
      v.o.start(t); v.o.stop(end + 0.05); return end;
    } },
    // teleport: one-frame arpeggio cycling C-E-G, climbing an octave per beat, through echo with tremolo
    teleport: { label: "TELEPORT", play(c, out, t) {
      const bus = echo(c, out, 0.09, 0.4, 0.45), v = osc(c, bus, t, { type: "triangle", f: N(3) });
      const cyc = [3, 7, 10], frames = 30;
      for (let k = 0; k < frames; k++) v.f.setValueAtTime(N(cyc[k % 3] + 12 * Math.floor(k / 10)), t + k * FRAME);
      v.gain.setValueAtTime(0.0001, t);
      for (let k = 0; k < frames; k += 2) { const tt = t + k * FRAME; v.gain.setValueAtTime(0.21, tt); v.gain.setValueAtTime(0.12, tt + FRAME); }
      v.gain.exponentialRampToValueAtTime(0.0001, t + frames * FRAME + 0.15);
      const end = t + frames * FRAME + 0.15; v.o.start(t); v.o.stop(end + 0.05); return end + 0.5;
    } },
  };
  const ORDER = Object.keys(SOUNDS);
  if (!SOUNDS[openSnd]) openSnd = "powerup";

  // ---------------------------------------------------------------- boop (deck move) + public API
  function boop() {
    if (!on) return;
    const c = ac(); if (!c) return;
    const now = performance.now(); if (now - lastBoop < 45) return; lastBoop = now;   // held arrows stay clean
    const t = c.currentTime;
    for (const [f0, f1, pk, dc] of [[560, 360, 0.2, 0.11], [280, 180, 0.07, 0.09]]) {
      const v = osc(c, master, t, { type: "sine", f: f0 });
      v.f.exponentialRampToValueAtTime(f1, t + 0.09);
      adsr(v.gain, t, pk, 0.006, 0, dc); v.o.start(t); v.o.stop(t + 0.15);
    }
  }
  function playOpen(name = openSnd) {
    if (!on) return;
    const c = ac(); if (!c) return;
    SOUNDS[name].play(c, master, c.currentTime);
  }

  window.AnvilSfx = {
    boop, bing: () => playOpen(),
    sounds: ORDER.map((k) => ({ id: k, label: SOUNDS[k].label })),
    get on() { return on; },
    get open() { return openSnd; },
    set(v) { on = !!v; try { localStorage.setItem("anvilSfx", on ? "on" : "off"); } catch {} if (on) { ac(); boop(); } },
    setOpen(id) { if (!SOUNDS[id]) return; openSnd = id; try { localStorage.setItem("anvilOpenSnd", id); } catch {} if (on) playOpen(id); },
    cycleOpen(dir = 1) { this.setOpen(ORDER[(ORDER.indexOf(openSnd) + dir + ORDER.length) % ORDER.length]); return openSnd; },
    // offline rendering (used to make audition files): renderInto(offlineCtx, id, startTime) -> end time
    renderInto(c, id, t = 0) { return SOUNDS[id].play(c, c.destination, t); },
  };
})();
