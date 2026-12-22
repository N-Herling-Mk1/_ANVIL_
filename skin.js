// ANVIL skin switch. Loaded first in <head> of both layouts, before anything renders,
// so a non-matching page swaps immediately (no flash of the wrong layout).
//   patina -> anvil.html      forge -> anvil_alt.html
// It also draws the one skin switch both layouts share: a 26 px system bar across the top of
// the page, identical geometry in either skin (its own styles, independent of the page CSS).
(() => {
  const PAGES = { patina: "anvil.html", forge: "anvil_alt.html" };
  let skin = "patina";
  try { skin = localStorage.getItem("anvilSkin") || "patina"; } catch {}
  if (!PAGES[skin]) skin = "patina";
  const here = location.pathname.split("/").pop();
  const pageSkin = here === PAGES.forge ? "forge" : "patina";
  if (pageSkin !== skin) { location.replace(PAGES[skin]); return; }
  document.documentElement.dataset.skin = skin;

  const set = (s) => { if (s === skin || !PAGES[s]) return; try { localStorage.setItem("anvilSkin", s); } catch {} location.replace(PAGES[s]); };
  window.anvilSkin = { current: skin, set, toggle() { set(skin === "forge" ? "patina" : "forge"); } };

  const css = `
#sysbar{flex:0 0 26px;height:26px;display:flex;align-items:center;gap:14px;padding:0 14px;position:relative;z-index:50;
  background:#030303;border-bottom:1px solid #1c1c1c;font:11px/1 "Share Tech Mono",monospace;letter-spacing:1.5px;color:#6b6b6b;user-select:none}
#sysbar .sb-id b{color:#bdbdbd;font-weight:400}
#sysbar .sb-gap{flex:1}
#sysbar .sb-sw{display:flex;align-items:center;gap:8px}
#sysbar .sb-seg{display:flex;border:1px solid #2a2a2a;border-radius:3px;overflow:hidden}
#sysbar button{all:unset;cursor:pointer;padding:4px 12px;font:700 9px/1 Orbitron,sans-serif;letter-spacing:2.5px;color:#7a7a7a;transition:background .15s,color .15s}
#sysbar button:hover{color:#e0e0e0;background:#111}
#sysbar button:disabled{opacity:.35;cursor:default}
#sysbar #sndName{color:#d8d8d8}
#sysbar button:focus-visible{outline:1px solid #e0e0e0;outline-offset:-2px}
#sysbar button[aria-pressed=true][data-skin=patina]{background:#43c6a0;color:#001a12}
#sysbar button[aria-pressed=true][data-skin=forge]{background:#ff2a1a;color:#140000}
#sysbar .sb-seg[role=group] button[aria-pressed=true]{cursor:default}
@media (prefers-reduced-motion:reduce){#sysbar button{transition:none}}`;

  document.addEventListener("DOMContentLoaded", () => {
    const st = document.createElement("style"); st.textContent = css; document.head.append(st);
    let ver = "";
    try { ver = chrome.runtime.getManifest().version; } catch {}
    const bar = document.createElement("div"); bar.id = "sysbar";
    bar.innerHTML = `<span class="sb-id"><b>ANVIL</b>${ver ? " · v" + ver : ""}</span><span class="sb-gap"></span>
      <span class="sb-sw">SFX <span class="sb-seg"><button type="button" id="sfxBtn" aria-pressed="false" title="Deck boop + link bing on/off">ON</button></span></span>
      <span class="sb-sw">OPEN SOUND <span class="sb-seg"><button type="button" id="sndPrev" title="Previous open sound">&#9666;</button><button type="button" id="sndName" title="Play the open sound" style="min-width:74px;text-align:center">BELL</button><button type="button" id="sndNext" title="Next open sound">&#9656;</button></span></span>
      <span class="sb-sw">SKIN <span class="sb-seg" role="group" aria-label="Skin">
        <button type="button" data-skin="patina">PATINA</button><button type="button" data-skin="forge">FORGE</button></span></span>`;
    for (const b of bar.querySelectorAll("button")) {
      b.setAttribute("aria-pressed", String(b.dataset.skin === skin));
      b.addEventListener("click", () => set(b.dataset.skin));
    }
    document.body.prepend(bar);

    // SFX switch (sfx.js); lights in the skin's colour when on
    const sfx = document.getElementById("sfxBtn");
    const paint = () => { const v = !!window.AnvilSfx?.on; sfx.textContent = v ? "ON" : "OFF"; sfx.setAttribute("aria-pressed", String(v)); sfx.dataset.skin = skin; };
    sfx.addEventListener("click", () => { window.AnvilSfx?.set(!window.AnvilSfx.on); paint(); sndPaint(); });
    // OPEN SOUND picker: ◂ ▸ cycle (and play) the sound used when a website opens; the name replays it
    const sndName = document.getElementById("sndName");
    const sndPaint = () => {
      const S = window.AnvilSfx; if (!S) return;
      sndName.textContent = S.sounds.find((x) => x.id === S.open)?.label || "BELL";
      for (const b of [sndName, document.getElementById("sndPrev"), document.getElementById("sndNext")]) b.disabled = !S.on;
    };
    document.getElementById("sndPrev").addEventListener("click", () => { window.AnvilSfx?.cycleOpen(-1); sndPaint(); });
    document.getElementById("sndNext").addEventListener("click", () => { window.AnvilSfx?.cycleOpen(1); sndPaint(); });
    sndName.addEventListener("click", () => window.AnvilSfx?.bing());
    paint(); sndPaint();

    // Google jump link (both headers): G key goes there too; hide the icon if Chrome has none cached
    const g = document.getElementById("gLink");
    if (g) {
      const ic = g.querySelector(".ji"), drop = () => ic && ic.remove();
      if (ic) { ic.addEventListener("error", drop); if (ic.complete && !ic.naturalWidth) drop(); }
      addEventListener("keydown", (e) => {
        if ((e.key === "g" || e.key === "G") && !e.ctrlKey && !e.metaKey && !e.altKey && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "")) (window.ANVIL_OPEN ? ANVIL_OPEN(g.href) : (location.href = g.href));
      });
    }

    // the page-wide CRT scanlines skip the 3D viewport: raster lines over WebGL read as 8-bit banding
    const crt = document.querySelector(".crt"), stage = document.getElementById("stage");
    if (crt && stage) {
      const hole = () => {
        const r = stage.getBoundingClientRect();
        crt.style.webkitMaskImage = crt.style.maskImage = "linear-gradient(#000,#000), linear-gradient(#000,#000)";
        crt.style.webkitMaskRepeat = crt.style.maskRepeat = "no-repeat";
        crt.style.webkitMaskSize = crt.style.maskSize = `100% 100%, ${r.width}px ${r.height}px`;
        crt.style.webkitMaskPosition = crt.style.maskPosition = `0 0, ${r.left}px ${r.top}px`;
        crt.style.webkitMaskComposite = "xor"; crt.style.maskComposite = "exclude";
      };
      new ResizeObserver(hole).observe(stage); addEventListener("resize", hole); hole();
    }
  });
})();
