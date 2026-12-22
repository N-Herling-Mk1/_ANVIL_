// ANVIL // FORGE layout glue. Runs after anvil.js (same engine, same storage); adds the rail,
// ACTIONS, VIEWS (3D / grid / list) and the card pager. Every control drives real deck state.
"use strict";
(() => {
  const $ = (id) => document.getElementById(id);
  const fav = (u, s = 64) => chrome.runtime.getURL(`/_favicon/?pageUrl=${encodeURIComponent(u || "")}&size=${s}`);
  const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };

  let view = "3d";
  try { view = localStorage.getItem("anvilView") || "3d"; } catch {}

  /* ---------- deck name in the panel header ---------- */
  function deckName() {
    if (S.deckKey === "main") return "MAIN";
    return S.bmDecks.find((d) => d.key === S.deckKey)?.name || "";
  }

  /* ---------- pager (one square per card; current = amber, search hits = red) ---------- */
  function pager() {
    const list = deckList(), cur = S.idx[S.deckKey] ?? 0, dots = $("dots");
    $("pgFirst").textContent = list.length ? "01" : "00";
    $("pgLast").textContent = String(list.length).padStart(2, "0");
    if (dots.childElementCount !== list.length) {
      dots.textContent = "";
      list.forEach((_, i) => {
        const d = document.createElement("button"); d.className = "dot"; d.title = `card ${i + 1}`;
        d.onclick = () => { S.idx[S.deckKey] = i; place(); };
        dots.append(d);
      });
    }
    [...dots.children].forEach((d, i) => { d.classList.toggle("on", i === cur); d.classList.toggle("hl", !!S.hl?.has(i) && i !== cur); });
    $("deckName").textContent = deckName();
  }

  /* ---------- grid / list views ---------- */
  function renderAlt() {
    const box = $("altView");
    document.body.classList.toggle("view-flat", view !== "3d");
    for (const b of document.querySelectorAll(".vb")) b.classList.toggle("on", b.dataset.view === view);
    if (view === "3d") { box.hidden = true; return; }
    box.hidden = false; box.className = view; box.textContent = "";
    const list = deckList(), cur = S.idx[S.deckKey] ?? 0;
    list.forEach((c, i) => {
      const a = document.createElement("a"); a.className = "vcard"; a.href = c.url; a.title = c.url;
      if (i === cur) a.classList.add("cur");
      if (S.hl?.has(i)) a.classList.add("hl");
      const n = document.createElement("span"); n.className = "n"; n.textContent = String(i + 1).padStart(2, "0");
      const img = document.createElement("img"); img.src = fav(c.url, view === "grid" ? 64 : 32); img.alt = "";
      const t = document.createElement("span"); t.className = "t"; t.textContent = c.title || host(c.url);
      const u = document.createElement("span"); u.className = "u"; u.textContent = host(c.url);
      a.append(n, img, t, u);
      a.addEventListener("click", (e) => {
        if (e.ctrlKey || e.metaKey || e.shiftKey) return;            // native new-tab behaviour
        if (i !== cur || (S.editing && S.deckKey === "main")) { e.preventDefault(); S.idx[S.deckKey] = i; place(); }
      });
      box.append(a);
    });
    box.querySelector(".cur")?.scrollIntoView({ block: "nearest" });
  }
  function setView(v) {
    view = v; try { localStorage.setItem("anvilView", v); } catch {}
    renderAlt(); say(`view: ${v.toUpperCase()}`);
  }
  for (const b of document.querySelectorAll(".vb")) b.onclick = () => setView(b.dataset.view);

  /* ---------- hook the engine: re-draw pager + flat views whenever deck state changes ---------- */
  const _place = place; place = function () { _place(); pager(); if (view !== "3d") renderAlt(); };
  const _renderDeck = renderDeck; renderDeck = function () { _renderDeck(); pager(); renderAlt(); };
  const _search = search; search = async function (q) { await _search(q); pager(); if (view !== "3d") renderAlt(); };

  /* ---------- rail + actions ---------- */
  $("railSearch").onclick = () => $("q").focus();
  $("actOpen").onclick = () => {
    const c = deckList()[S.idx[S.deckKey] ?? 0];
    if (!c) return say("no card to open", true);
    ANVIL_OPEN(c.url);
  };
  $("actAdd").onclick = () => { if (!S.editing) setEdit(true); openDrawer("url"); };
  $("actFile").onclick = () => { if (!S.editing) setEdit(true); openDrawer("file"); };
  $("actExport").onclick = () => $("exportBtn").click();

  document.addEventListener("keydown", (e) => {
    if (e.target.tagName === "INPUT") return;
    if (e.key.toLowerCase() === "v") { const order = ["3d", "grid", "list"]; setView(order[(order.indexOf(view) + 1) % 3]); }
  });

  console.log("[ANVIL] FORGE layout online · view", view);
})();
