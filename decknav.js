// ANVIL deck arrows: two large chevron buttons centred just above the deck, in both skins.
// Click steps one card (the deck wraps); press and hold repeats. Hover lights and nudges the
// chevrons; a click fires a flash and a chevron kick. Drives anvil.js's step().
(() => {
  const css = `
#deckNav{position:absolute;top:14px;left:50%;transform:translateX(-50%);display:flex;gap:210px;z-index:22;pointer-events:none}
html[data-skin=forge] #deckNav{--dn:#ff3a1a;--dn-hi:#ffd9c2;--dn-bg:rgba(20,4,2,.62)}
html[data-skin=patina] #deckNav{--dn:#43c6a0;--dn-hi:#e2fff6;--dn-bg:rgba(2,16,12,.62)}
body.view-flat #deckNav{display:none}
.dn-btn{all:unset;pointer-events:auto;position:relative;width:108px;height:56px;display:grid;place-items:center;cursor:pointer;overflow:hidden;
  color:var(--dn);background:var(--dn-bg);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--dn) 55%,transparent);
  clip-path:polygon(16px 0,100% 0,100% calc(100% - 16px),calc(100% - 16px) 100%,0 100%,0 16px);
  transition:background .18s,color .18s,box-shadow .18s,transform .12s}
.dn-next{clip-path:polygon(0 0,calc(100% - 16px) 0,100% 16px,100% 100%,16px 100%,0 calc(100% - 16px))}
.dn-btn svg{width:56px;height:34px;overflow:visible}
.dn-btn path{fill:none;stroke:currentColor;stroke-width:3.4;stroke-linecap:square;stroke-linejoin:miter;transition:transform .18s,opacity .18s}
.dn-btn .c2{opacity:.45}
.dn-btn::before{content:"";position:absolute;inset:0;background:linear-gradient(105deg,transparent 30%,color-mix(in srgb,var(--dn-hi) 35%,transparent) 50%,transparent 70%);
  transform:translateX(-120%);pointer-events:none}
.dn-btn::after{content:"";position:absolute;inset:0;background:var(--dn);opacity:0;pointer-events:none}
.dn-btn:hover,.dn-btn:focus-visible{color:var(--dn-hi);background:color-mix(in srgb,var(--dn) 22%,var(--dn-bg));
  box-shadow:inset 0 0 0 1px var(--dn),inset 0 0 22px color-mix(in srgb,var(--dn) 45%,transparent)}
.dn-btn:hover::before,.dn-btn:focus-visible::before{animation:dnSheen .7s ease-out}
.dn-btn:hover .c2,.dn-btn:focus-visible .c2{opacity:1}
.dn-prev:hover path,.dn-prev:focus-visible path{transform:translateX(-4px)}
.dn-next:hover path,.dn-next:focus-visible path{transform:translateX(4px)}
.dn-btn:active{transform:scale(.95)}
.dn-btn.fire::after{animation:dnFlash .28s ease-out}
.dn-prev.fire path{animation:dnKickL .28s ease-out}
.dn-next.fire path{animation:dnKickR .28s ease-out}
@keyframes dnSheen{to{transform:translateX(120%)}}
@keyframes dnFlash{0%{opacity:.6}100%{opacity:0}}
@keyframes dnKickL{0%{transform:translateX(-12px)}100%{transform:translateX(-4px)}}
@keyframes dnKickR{0%{transform:translateX(12px)}100%{transform:translateX(4px)}}
@media (prefers-reduced-motion:reduce){.dn-btn,.dn-btn path{transition:none}.dn-btn::before,.dn-btn.fire::after,.dn-btn.fire path{animation:none!important}}`;

  // chevron pair: c1 is the leading chevron, c2 trails it
  const svg = (dir) => dir < 0
    ? '<svg viewBox="0 0 56 34" aria-hidden="true"><path class="c1" d="M24 4 L11 17 L24 30"/><path class="c2" d="M40 4 L27 17 L40 30"/></svg>'
    : '<svg viewBox="0 0 56 34" aria-hidden="true"><path class="c1" d="M32 4 L45 17 L32 30"/><path class="c2" d="M16 4 L29 17 L16 30"/></svg>';

  function button(dir) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "dn-btn " + (dir < 0 ? "dn-prev" : "dn-next");
    b.setAttribute("aria-label", dir < 0 ? "Previous card" : "Next card");
    b.title = (dir < 0 ? "Previous card" : "Next card") + " (hold to keep going)";
    b.innerHTML = svg(dir);
    let hold = 0, rep = 0;
    const fire = () => {
      if (typeof window.step === "function") window.step(dir);
      b.classList.remove("fire"); void b.offsetWidth; b.classList.add("fire");
    };
    const stop = () => { clearTimeout(hold); clearInterval(rep); hold = rep = 0; };
    b.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      e.preventDefault(); fire();
      hold = setTimeout(() => { rep = setInterval(fire, 160); }, 420);
    });
    for (const ev of ["pointerup", "pointerleave", "pointercancel", "blur"]) b.addEventListener(ev, stop);
    b.addEventListener("click", (e) => { if (e.detail === 0) fire(); });   // keyboard Enter / Space
    b.addEventListener("animationend", (e) => { if (e.animationName === "dnFlash") b.classList.remove("fire"); });
    return b;
  }

  document.addEventListener("DOMContentLoaded", () => {
    const stage = document.getElementById("stage"); if (!stage) return;
    const st = document.createElement("style"); st.textContent = css; document.head.append(st);
    const nav = document.createElement("div"); nav.id = "deckNav";
    nav.append(button(-1), button(1));
    stage.append(nav);
  });
})();
