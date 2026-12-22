// ANVIL mk1 - Anchored Navigation, Vitals & Instruments Locus
// New-tab control center. All data is live (chrome.* / Open-Meteo / your own deck); nothing is mocked.
"use strict";

const $ = (id) => document.getElementById(id);
const fav = (url, size = 64) => chrome.runtime.getURL(`/_favicon/?pageUrl=${encodeURIComponent(url || "")}&size=${size}`);
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
const uid = () => Math.random().toString(36).slice(2, 10);

/* ---------------- every link ANVIL opens goes to a NEW tab, placed right after this one ----------------
   ANVIL_OPEN(url)            -> new tab, focused
   ANVIL_OPEN(url, true)      -> new tab in the background (Ctrl / middle click)
   (the web preview defines its own ANVIL_OPEN first; this one is the extension's) */
window.ANVIL_OPEN = window.ANVIL_OPEN || function (url, background = false) {
  chrome.tabs.getCurrent((me) => {
    const o = { url, active: !background };
    if (me) { o.index = me.index + 1; o.openerTabId = me.id; o.windowId = me.windowId; }
    chrome.tabs.create(o);
  });
};
// every open also plays the "bing" (sfx.js); wraps whichever ANVIL_OPEN is in force (extension or preview)
{ const raw = window.ANVIL_OPEN; window.ANVIL_OPEN = (u, bg) => { window.AnvilSfx?.bing(); raw(u, bg); }; }
// Ctrl/Shift-click and middle-click on links open natively; they get the bing too
document.addEventListener("click", (e) => {
  const a = e.target.closest?.("a[href]");
  if (a && /^https?:/i.test(a.href) && e.button === 0 && (e.ctrlKey || e.metaKey || e.shiftKey)) window.AnvilSfx?.bing();
}, true);
document.addEventListener("auxclick", (e) => {
  const a = e.target.closest?.("a[href]");
  if (a && /^https?:/i.test(a.href) && e.button === 1) window.AnvilSfx?.bing();
}, true);
// plain left-clicks on any web link in the page (top sites, cards, grid/list views, Google tile) -> new tab;
// Ctrl/Shift/middle clicks keep Chrome's own behaviour
document.addEventListener("click", (e) => {
  const a = e.target.closest?.("a[href]");
  if (!a || e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  if (!/^https?:/i.test(a.href)) return;                      // leave blob: (export) and extension links alone
  e.preventDefault(); ANVIL_OPEN(a.href);
});   // bubble phase: card handlers that only select a card (preventDefault) run first and win
const p2 = (n) => String(n).padStart(2, "0");
const seg = (n, w) => String(n).padStart(w, "!");          // DSEG7 "!" = blank cell, fixed width

const WX = { lat: 32.2226, lon: -110.9747, place: "TUCSON AZ", ttlMs: 10 * 60 * 1000 };

const S = {
  main: [],                  // MAIN deck: [{id,title,url,tag}]
  bmDecks: [],               // [{key,name,items:[{id,title,url}]}]
  bmAll: [],                 // flattened Chrome bookmarks
  deckKey: "main",
  idx: {},                   // deckKey -> current index
  editing: false,
  hits: [], hitSel: -1,
  fileHandle: null, filePerm: "none",
};

/* ---------------- status line ---------------- */
let msgT = null;
function say(text, err = false, ms = 4000) {
  const m = $("msg"); m.textContent = text; m.className = "msg" + (err ? " err" : "");
  clearTimeout(msgT); if (ms) msgT = setTimeout(() => { m.textContent = ""; }, ms);
  (err ? console.warn : console.log)("[ANVIL]", text);
}
function led(id, state) { const el = $(id); if (el) el.className = "led " + state; }

/* ---------------- clock ---------------- */
function tick() {
  const d = new Date();
  $("time").textContent = `${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
  $("date").textContent = d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "2-digit", year: "numeric" })
    .replace(/,/g, "").toUpperCase();
}
setInterval(tick, 1000); tick();

/* ---------------- weather (Open-Meteo, cached 10 min) ---------------- */
const WMO = { 0: "CLEAR", 1: "MOSTLY CLEAR", 2: "PARTLY CLOUDY", 3: "OVERCAST", 45: "FOG", 48: "RIME FOG",
  51: "LIGHT DRIZZLE", 53: "DRIZZLE", 55: "HEAVY DRIZZLE", 61: "LIGHT RAIN", 63: "RAIN", 65: "HEAVY RAIN",
  66: "FREEZING RAIN", 67: "FREEZING RAIN", 71: "LIGHT SNOW", 73: "SNOW", 75: "HEAVY SNOW", 77: "SNOW GRAINS",
  80: "SHOWERS", 81: "SHOWERS", 82: "HEAVY SHOWERS", 85: "SNOW SHOWERS", 86: "SNOW SHOWERS",
  95: "THUNDERSTORM", 96: "T-STORM + HAIL", 99: "T-STORM + HAIL" };

async function weather(force = false) {
  led("ledWx", "busy"); led("ledWx2", "busy"); $("stWx").textContent = "FETCH";
  try {
    const { wxCache } = await chrome.storage.local.get("wxCache");
    let data = wxCache?.data, at = wxCache?.t || 0;
    if (force || !data || Date.now() - at > WX.ttlMs) {
      const url = "https://api.open-meteo.com/v1/forecast"
        + `?latitude=${WX.lat}&longitude=${WX.lon}`
        + "&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m"
        + "&daily=temperature_2m_max,temperature_2m_min&temperature_unit=fahrenheit&wind_speed_unit=mph"
        + "&timezone=America%2FPhoenix&forecast_days=1";
      const r = await fetch(url);
      if (!r.ok) throw new Error("HTTP " + r.status);
      data = await r.json(); at = Date.now();
      await chrome.storage.local.set({ wxCache: { t: at, data } });
    }
    const c = data.current, dl = data.daily;
    const desc = WMO[c.weather_code] ?? `CODE ${c.weather_code}`;
    $("wxTemp").textContent = seg(Math.round(c.temperature_2m), 3);
    $("wxDesc").textContent = desc;
    $("wxHiLo").textContent = `H ${Math.round(dl.temperature_2m_max[0])}°  L ${Math.round(dl.temperature_2m_min[0])}°`;
    const age = Math.round((Date.now() - at) / 60000);
    const body = $("wxBody"); body.textContent = "";
    const g = document.createElement("div"); g.className = "wxgrid";
    for (const [k, v] of [["NOW", `${Math.round(c.temperature_2m)}°F · ${desc}`],
                          ["FEELS", `${Math.round(c.apparent_temperature)}°F`],
                          ["HI / LO", `${Math.round(dl.temperature_2m_max[0])}° / ${Math.round(dl.temperature_2m_min[0])}°`],
                          ["HUMIDITY", `${Math.round(c.relative_humidity_2m)}%`],
                          ["WIND", `${Math.round(c.wind_speed_10m)} mph`],
                          ["UPDATED", age < 1 ? "just now" : `${age} min ago`],
                          ["SOURCE", "Open-Meteo"]]) {
      const b = document.createElement("b"); b.textContent = k;
      const s = document.createElement("span"); s.textContent = v;
      g.append(b, s);
    }
    body.append(g);
    led("ledWx", "ok"); led("ledWx2", "ok"); $("stWx").textContent = age < 1 ? "LIVE" : `${age}m`;
  } catch (e) {
    led("ledWx", "err"); led("ledWx2", "err"); $("stWx").textContent = "FAIL";
    $("wxDesc").textContent = "WX OFFLINE";
    $("wxBody").textContent = "Weather fetch failed: " + e.message;
    say("weather: " + e.message, true);
  }
}
$("wx").addEventListener("click", () => weather(true));

/* ---------------- top sites ---------------- */
async function topSites() {
  led("ledTop", "busy");
  try {
    const sites = (await chrome.topSites.get()).slice(0, 8);
    const box = $("topList"); box.textContent = "";
    const grid = document.createElement("div"); grid.className = "tops";
    for (const s of sites) {
      const a = document.createElement("a"); a.className = "top"; a.href = s.url; a.title = s.url;
      const img = document.createElement("img"); img.src = fav(s.url, 32); img.alt = "";
      const t = document.createElement("span"); t.textContent = s.title || host(s.url);
      a.append(img, t); grid.append(a);
    }
    if (!sites.length) box.textContent = "No top sites yet.";
    else box.append(grid);
    led("ledTop", "ok");
  } catch (e) { led("ledTop", "err"); $("topList").textContent = "topSites failed: " + e.message; }
}

/* ---------------- scores (slot; scraper wired in mk2) ---------------- */
async function scores() {
  const { scoresCfg } = await chrome.storage.local.get("scoresCfg");
  const b = $("scoresBody"); b.textContent = "";
  const d = document.createElement("div"); d.className = "nosrc";
  if (!scoresCfg) {
    led("ledScores", "off");
    d.innerHTML = "<b>NO SOURCE.</b><br>Send the scores page URL — the scraper is wired in mk2.<br>No data is shown until a real source is connected.";
  } else {
    led("ledScores", "off");
    d.textContent = "Source configured: " + scoresCfg.url + " (scraper not built yet).";
  }
  b.append(d);
}

/* ---------------- bookmarks -> decks ---------------- */
async function loadBookmarks() {
  led("ledBm", "busy");
  try {
    const [root] = await chrome.bookmarks.getTree();
    const decks = [], all = [];
    const flatten = (node, out, path) => {
      for (const c of node.children || []) {
        if (c.url) { const it = { id: c.id, title: c.title || host(c.url), url: c.url, path }; out.push(it); all.push(it); }
        else flatten(c, out, path ? `${path} / ${c.title}` : c.title);
      }
    };
    for (const top of root.children || []) {            // Bookmarks bar, Other bookmarks, Mobile
      const loose = (top.children || []).filter((c) => c.url)
        .map((c) => ({ id: c.id, title: c.title || host(c.url), url: c.url, path: top.title }));
      loose.forEach((it) => all.push(it));
      if (loose.length) decks.push({ key: "bm:" + top.id, name: top.id === "1" ? "BAR" : top.title.toUpperCase(), items: loose });
      for (const f of (top.children || []).filter((c) => !c.url)) {
        const items = []; flatten(f, items, f.title);
        if (items.length) decks.push({ key: "bm:" + f.id, name: f.title.toUpperCase(), items });
      }
    }
    S.bmDecks = decks; S.bmAll = all;
    $("stBm").textContent = `${all.length} · ${decks.length} DECKS`;
    led("ledBm", "ok");
  } catch (e) { led("ledBm", "err"); $("stBm").textContent = "FAIL"; say("bookmarks: " + e.message, true); }
}
for (const ev of [chrome.bookmarks.onCreated, chrome.bookmarks.onRemoved, chrome.bookmarks.onChanged, chrome.bookmarks.onMoved]) {
  ev.addListener(() => { clearTimeout(loadBookmarks.t); loadBookmarks.t = setTimeout(async () => { await loadBookmarks(); renderTabs(); renderDeck(); }, 200); });
}

/* ---------------- MAIN deck persistence (+ optional linked file) ---------------- */
async function loadMain() {
  const { anvilDeck } = await chrome.storage.local.get("anvilDeck");
  S.main = Array.isArray(anvilDeck) ? anvilDeck : [];
  $("stDeck").textContent = S.main.length;
  led("ledDeck", "ok");
}
let saveT = null;
async function saveMain(why) {
  S.main = S.main.filter((c) => c && c.url);
  await chrome.storage.local.set({ anvilDeck: S.main });
  $("stDeck").textContent = S.main.length;
  clearTimeout(saveT); saveT = setTimeout(() => writeFile(), 300);
  if (why) say(why);
}
chrome.storage.onChanged.addListener((ch, area) => {     // another ANVIL tab edited the deck
  if (area === "local" && ch.anvilDeck && JSON.stringify(ch.anvilDeck.newValue) !== JSON.stringify(S.main)) {
    S.main = ch.anvilDeck.newValue || []; $("stDeck").textContent = S.main.length;
    if (S.deckKey === "main") renderDeck();
  }
});
function deckJSON() {
  return JSON.stringify({ app: "ANVIL", schema: 1, saved: new Date().toISOString(),
    deck: S.main.map(({ title, url, tag }) => ({ title, url, tag: tag || "" })) }, null, 2);
}
function mergeDeck(list) {
  const have = new Set(S.main.map((c) => c.url)); let n = 0;
  for (const c of list) {
    if (!c || typeof c.url !== "string" || !/^[a-z][a-z0-9+.-]*:/i.test(c.url) || have.has(c.url)) continue;
    S.main.push({ id: uid(), title: String(c.title || host(c.url)), url: c.url, tag: String(c.tag || "").toUpperCase() });
    have.add(c.url); n++;
  }
  return n;
}

/* file handle kept in IndexedDB (handles can't go in chrome.storage) */
function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open("anvil", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("kv");
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function kv(key, val) {
  const db = await idb();
  return new Promise((res, rej) => {
    const tx = db.transaction("kv", val === undefined ? "readonly" : "readwrite");
    const st = tx.objectStore("kv");
    const r = val === undefined ? st.get(key) : (val === null ? st.delete(key) : st.put(val, key));
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
function fileUi() {
  const h = S.fileHandle;
  if (!h) { $("stFile").textContent = "NOT LINKED"; led("ledFile", "off"); $("fileInfo").textContent = "No file linked. The deck lives in Chrome storage; link a .json to mirror every edit to disk."; return; }
  if (S.filePerm === "granted") { led("ledFile", "ok"); $("stFile").textContent = h.name; }
  else { led("ledFile", "busy"); $("stFile").textContent = h.name + " · CLICK TO RE-ALLOW"; }
  $("fileInfo").textContent = `Linked: ${h.name} · permission: ${S.filePerm}`;
}
async function restoreFile() {
  try {
    S.fileHandle = await kv("deckFile") || null;
    if (S.fileHandle) S.filePerm = await S.fileHandle.queryPermission({ mode: "readwrite" });
  } catch (e) { S.fileHandle = null; }
  fileUi();
}
async function writeFile() {
  if (!S.fileHandle || S.filePerm !== "granted") return;
  try {
    led("ledFile", "busy");
    const w = await S.fileHandle.createWritable(); await w.write(deckJSON()); await w.close();
    led("ledFile", "ok"); $("stFile").textContent = `${S.fileHandle.name} · ${new Date().toLocaleTimeString([], { hour12: false })}`;
  } catch (e) { led("ledFile", "err"); say("file save failed: " + e.message, true); }
}
async function regrant() {
  if (!S.fileHandle) return;
  S.filePerm = await S.fileHandle.requestPermission({ mode: "readwrite" });
  fileUi(); if (S.filePerm === "granted") writeFile();
}
$("stFile").parentElement.addEventListener("click", () => { if (S.fileHandle && S.filePerm !== "granted") regrant(); });

$("linkFileBtn").onclick = async () => {
  try {
    const h = await window.showSaveFilePicker({ suggestedName: "anvil_deck.json",
      types: [{ description: "ANVIL deck", accept: { "application/json": [".json"] } }] });
    S.fileHandle = h; S.filePerm = "granted"; await kv("deckFile", h);
    fileUi(); await writeFile(); say("linked " + h.name + " · autosave on");
  } catch (e) { if (e.name !== "AbortError") say("link failed: " + e.message, true); }
};
$("exportBtn").onclick = () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([deckJSON()], { type: "application/json" }));
  a.download = `anvil_deck_${new Date().toISOString().slice(0, 10)}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000); say("exported " + S.main.length + " cards");
};
$("importIn").onchange = async (e) => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  try {
    const j = JSON.parse(await f.text());
    const list = Array.isArray(j) ? j : j.deck;
    if (!Array.isArray(list)) throw new Error("no deck array found");
    const n = mergeDeck(list); await saveMain(`imported ${n} new card(s) from ${f.name}`); renderTabs(); renderDeck();
  } catch (err) { say("import failed: " + err.message, true); }
};

/* ---------------- deck view (coverflow) ---------------- */
function deckList(key = S.deckKey) {
  if (key === "main") return S.main;
  return S.bmDecks.find((d) => d.key === key)?.items || [];
}
function renderTabs() {
  const nav = $("deckTabs"); nav.textContent = "";
  const mk = (key, name, n) => {
    const b = document.createElement("button"); b.className = "dtab" + (S.deckKey === key ? " on" : "");
    b.textContent = name; const c = document.createElement("span"); c.className = "n"; c.textContent = n; b.append(c);
    b.onclick = () => { S.deckKey = key; renderTabs(); renderDeck(); };
    nav.append(b);
  };
  mk("main", "◆ MAIN", S.main.length);
  for (const d of S.bmDecks) mk(d.key, d.name, d.items.length);
  if (S.deckKey !== "main" && !S.bmDecks.some((d) => d.key === S.deckKey)) { S.deckKey = "main"; }
}
function renderDeck() {
  const list = deckList(), ring = $("ring"); ring.textContent = "";
  const empty = $("deckEmpty");
  if (!list.length) {
    empty.hidden = false; empty.textContent = "";
    if (S.deckKey === "main") {
      empty.append("MAIN DECK IS EMPTY", document.createElement("br"));
      const b1 = document.createElement("button"); b1.className = "btn"; b1.textContent = "+ ADD CARDS";
      b1.onclick = () => { setEdit(true); openDrawer("bm"); };
      const b2 = document.createElement("button"); b2.className = "btn"; b2.style.marginLeft = "8px";
      b2.textContent = "SEED FROM BOOKMARKS BAR";
      b2.onclick = async () => {
        const bar = S.bmDecks.find((d) => d.key === "bm:1");
        if (!bar) return say("bookmarks bar has no loose links", true);
        const n = mergeDeck(bar.items); await saveMain(`seeded ${n} card(s) from bookmarks bar`); renderTabs(); renderDeck();
      };
      empty.append(b1, b2);
    } else empty.textContent = "EMPTY FOLDER";
  } else empty.hidden = true;

  list.forEach((c, i) => {
    const a = document.createElement("a"); a.className = "card"; a.href = c.url; a.dataset.i = i; a.title = c.url;
    const img = document.createElement("img"); img.src = fav(c.url, 64); img.alt = "";
    const t = document.createElement("div"); t.className = "ct"; t.textContent = c.title || host(c.url);
    const d = document.createElement("div"); d.className = "cd"; d.textContent = host(c.url) || c.url;
    a.append(img, t, d);
    const tagTxt = c.tag || (S.deckKey !== "main" ? "" : "");
    if (tagTxt) { const g = document.createElement("span"); g.className = "tg"; g.textContent = tagTxt; a.append(g); }
    ring.append(a);
  });
  let i = S.idx[S.deckKey] ?? 0;
  S.idx[S.deckKey] = Math.max(0, Math.min(i, list.length - 1));
  S.hl = new Set();
  window.Deck3D?.build(list, S.idx[S.deckKey], { editing: S.editing && S.deckKey === "main", hl: S.hl });
  place();
  editToolsUi();
}
function place() {
  const list = deckList(), cur = S.idx[S.deckKey] ?? 0;
  const key = S.deckKey + ":" + cur;                       // "boop" whenever the card (or deck) changes
  if (place.last !== undefined && place.last !== key) window.AnvilSfx?.boop();
  place.last = key;
  for (const el of $("ring").children) {
    const n = list.length, i = +el.dataset.i;
    let d = (((i - cur) % n) + n) % n; if (d >= n / 2) d -= n;   // wrapped offset: the flat deck wraps too
    const ad = Math.abs(d);
    const x = d === 0 ? 0 : Math.sign(d) * (170 + (ad - 1) * 105);
    const z = d === 0 ? 80 : -ad * 90;
    const ry = d === 0 ? 0 : -Math.sign(d) * 48;
    el.style.transform = `translateX(${x}px) translateZ(${z}px) rotateY(${ry}deg)`;
    el.style.opacity = ad > 6 ? 0 : String(1 - ad * 0.13);
    el.style.pointerEvents = ad > 6 ? "none" : "auto";
    el.style.zIndex = String(100 - ad);
    el.classList.toggle("front", d === 0);
  }
  window.Deck3D?.setIndex(cur);
  $("cardIdx").textContent = seg(list.length ? cur + 1 : 0, 2);
  $("cardCnt").textContent = seg(list.length, 2);
  const c = list[cur];
  $("cardInfo").textContent = c ? `${c.title || host(c.url)}${c.path ? "  ·  " + c.path : ""}` : "";
}
function step(n) {
  const list = deckList(); if (!list.length) return;
  const L = list.length;                                    // wraps: past the last card comes the first
  S.idx[S.deckKey] = (((S.idx[S.deckKey] ?? 0) + n) % L + L) % L;
  place(); disarmRm();
}
$("prevBtn").onclick = () => step(-1);
$("nextBtn").onclick = () => step(1);
$("ring").addEventListener("click", (e) => {
  const el = e.target.closest(".card"); if (!el) return;
  if (e.ctrlKey || e.metaKey || e.shiftKey || e.button === 1) return;      // native new-tab / new-window
  if (!el.classList.contains("front") || (S.editing && S.deckKey === "main")) {
    e.preventDefault(); S.idx[S.deckKey] = +el.dataset.i; place(); disarmRm();
  }
});
let wheelT = 0;
$("stage").addEventListener("wheel", (e) => {
  e.preventDefault(); const now = Date.now(); if (now - wheelT < 90) return; wheelT = now;
  step((e.deltaY || e.deltaX) > 0 ? 1 : -1);
}, { passive: false });

/* ---------------- edit mode ---------------- */
function setEdit(on) {
  S.editing = on; document.body.classList.toggle("editing", on);
  $("editBtn").classList.toggle("on", on);
  if (!on) { $("drawer").hidden = true; closeCardEdit(); }
  window.Deck3D?.setFlags({ editing: on && S.deckKey === "main" });
  editToolsUi();
}
function editToolsUi() {
  const tools = $("editTools"); tools.hidden = !S.editing;
  const main = S.deckKey === "main";
  for (const id of ["mvL", "mvR", "tagBtn", "rmBtn"]) $(id).hidden = !main || !S.main.length;
  $("pinBtn").hidden = main || !deckList().length;
}
$("editBtn").onclick = () => setEdit(!S.editing);
$("mvL").onclick = () => moveCard(-1);
$("mvR").onclick = () => moveCard(1);
async function moveCard(dir) {
  const i = S.idx.main ?? 0, j = i + dir;
  if (j < 0 || j >= S.main.length) return;
  [S.main[i], S.main[j]] = [S.main[j], S.main[i]];
  S.idx.main = j; await saveMain(); renderDeck();
}
let rmArm = null;
function disarmRm() { clearTimeout(rmArm); rmArm = null; const b = $("rmBtn"); b.classList.remove("armed"); b.textContent = "REMOVE"; }
$("rmBtn").onclick = async () => {
  const b = $("rmBtn");
  if (!rmArm) { b.classList.add("armed"); b.textContent = "CONFIRM?"; rmArm = setTimeout(disarmRm, 3000); return; }
  disarmRm();
  const i = S.idx.main ?? 0, [gone] = S.main.splice(i, 1);
  await saveMain(`removed ${gone?.title || "card"}`); renderTabs(); renderDeck();
};
$("pinBtn").onclick = async () => {
  const c = deckList()[S.idx[S.deckKey] ?? 0]; if (!c) return;
  const n = mergeDeck([c]); await saveMain(n ? `added ${c.title} to MAIN` : "already in MAIN"); renderTabs();
};
/* inline title/tag editor */
function closeCardEdit() { $("cardEditor")?.remove(); $("cardInfo").hidden = false; }
$("tagBtn").onclick = () => {
  closeCardEdit();
  const c = S.main[S.idx.main ?? 0]; if (!c) return;
  const box = document.createElement("span"); box.id = "cardEditor"; box.style.display = "inline-flex"; box.style.gap = "5px";
  const ti = document.createElement("input"); ti.value = c.title || ""; ti.placeholder = "title";
  const tg = document.createElement("input"); tg.value = c.tag || ""; tg.placeholder = "TAG"; tg.style.width = "110px";
  for (const el of [ti, tg]) Object.assign(el.style, { background: "#000", border: "1px solid var(--g)", color: "var(--g)", padding: "3px 6px" });
  const ok = document.createElement("button"); ok.className = "btn sm add"; ok.textContent = "SAVE";
  const no = document.createElement("button"); no.className = "btn sm"; no.textContent = "CANCEL";
  const commit = async () => { c.title = ti.value.trim() || host(c.url); c.tag = tg.value.trim().toUpperCase(); closeCardEdit(); await saveMain("card updated"); renderDeck(); };
  ok.onclick = commit; no.onclick = closeCardEdit;
  for (const el of [ti, tg]) el.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter") commit(); if (e.key === "Escape") closeCardEdit(); });
  box.append(ti, tg, ok, no);
  $("cardInfo").hidden = true; $("cardInfo").after(box); ti.focus(); ti.select();
};

/* ---------------- add drawer ---------------- */
function openDrawer(tab = "url") {
  $("drawer").hidden = false;
  for (const b of document.querySelectorAll("[data-dt]")) b.classList.toggle("on", b.dataset.dt === tab);
  for (const p of document.querySelectorAll("[data-dp]")) p.hidden = p.dataset.dp !== tab;
  if (tab === "bm") renderBmPicker();
  if (tab === "tabs") renderTabPicker();
  if (tab === "file") fileUi();
}
$("addBtn").onclick = () => openDrawer($("drawer").hidden ? "url" : document.querySelector("[data-dt].on")?.dataset.dt || "url");
$("drawerX").onclick = () => { $("drawer").hidden = true; };
for (const b of document.querySelectorAll("[data-dt]")) b.onclick = () => openDrawer(b.dataset.dt);

$("addUrlBtn").onclick = async () => {
  let u = $("addUrl").value.trim(); if (!u) return say("enter a URL", true);
  if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = "https://" + u;
  try { new URL(u); } catch { return say("not a valid URL", true); }
  const n = mergeDeck([{ url: u, title: $("addTitle").value.trim() || host(u), tag: $("addTag").value.trim() }]);
  await saveMain(n ? "added " + host(u) : "already in MAIN");
  $("addUrl").value = $("addTitle").value = $("addTag").value = "";
  S.deckKey = "main"; S.idx.main = S.main.length - 1; renderTabs(); renderDeck();
};
function pickRow(item, sub, onAdd) {
  const r = document.createElement("div"); r.className = "prow";
  const img = document.createElement("img"); img.src = fav(item.url, 32); img.alt = "";
  const t = document.createElement("div"); t.className = "t"; t.textContent = item.title || item.url;
  const s = document.createElement("small"); s.textContent = sub; t.append(s);
  const inMain = S.main.some((c) => c.url === item.url);
  let b;
  if (inMain) { b = document.createElement("span"); b.className = "in"; b.textContent = "IN MAIN"; }
  else { b = document.createElement("button"); b.className = "btn sm"; b.textContent = "+ ADD"; b.onclick = async () => { await onAdd(); b.replaceWith(Object.assign(document.createElement("span"), { className: "in", textContent: "IN MAIN" })); }; }
  r.append(img, t, b); return r;
}
function renderBmPicker() {
  const f = $("bmFilter").value.trim().toLowerCase(), box = $("bmList"); box.textContent = "";
  const rows = S.bmAll.filter((b) => !f || (b.title + " " + b.url + " " + b.path).toLowerCase().includes(f)).slice(0, 300);
  for (const b of rows) box.append(pickRow(b, `${host(b.url)} · ${b.path}`, async () => { mergeDeck([b]); await saveMain("added " + b.title); renderTabs(); renderDeck(); }));
  if (!rows.length) box.textContent = "no bookmarks match";
}
$("bmFilter").addEventListener("input", renderBmPicker);
async function renderTabPicker() {
  const box = $("tabList"); box.textContent = "";
  const tabs = (await chrome.tabs.query({})).filter((t) => /^(https?|file):/i.test(t.url || ""));
  for (const t of tabs) box.append(pickRow({ title: t.title, url: t.url }, host(t.url), async () => { mergeDeck([{ title: t.title, url: t.url }]); await saveMain("added " + t.title); renderTabs(); renderDeck(); }));
  if (!tabs.length) box.textContent = "no web tabs open";
}

/* ---------------- search ---------------- */
async function search(qs) {
  const terms = qs.toLowerCase().split(/\s+/).filter(Boolean);
  const box = $("hits");
  for (const el of $("ring").children) el.classList.remove("hl");
  if (!terms.length) { box.hidden = true; S.hits = []; S.hitSel = -1; S.hl = new Set(); window.Deck3D?.setFlags({ hl: S.hl }); return; }
  const match = (s) => terms.every((t) => s.includes(t));
  const out = [], seen = new Set();
  const add = (src, title, url, extra) => {
    const k = src + url; if (seen.has(k)) return; seen.add(k);
    const t = (title || "").toLowerCase(), score = (t.startsWith(terms[0]) ? 3 : 0) + (t.includes(terms[0]) ? 2 : 0);
    out.push({ src, title: title || url, url, score, ...extra });
  };
  S.main.forEach((c) => { if (match(`${c.title} ${c.url} ${c.tag}`.toLowerCase())) add("DECK", c.title, c.url); });
  const tabs = await chrome.tabs.query({});
  tabs.forEach((t) => { if (match(`${t.title} ${t.url}`.toLowerCase())) add("TAB", t.title, t.url, { tabId: t.id, winId: t.windowId }); });
  S.bmAll.forEach((b) => { if (match(`${b.title} ${b.url} ${b.path}`.toLowerCase())) add("BOOKMARK", b.title, b.url); });
  const order = { DECK: 0, TAB: 1, BOOKMARK: 2 };
  out.sort((a, b) => b.score - a.score || order[a.src] - order[b.src]);
  S.hits = out.slice(0, 10); S.hitSel = -1;
  // highlight matching cards in the visible deck
  S.hl = new Set();
  deckList().forEach((c, i) => { if (match(`${c.title} ${c.url} ${c.tag || ""}`.toLowerCase())) { S.hl.add(i); $("ring").children[i]?.classList.add("hl"); } });
  window.Deck3D?.setFlags({ hl: S.hl });
  renderHits();
}
function renderHits() {
  const box = $("hits"); box.textContent = "";
  if (!S.hits.length) { box.hidden = true; return; }
  S.hits.forEach((h, i) => {
    const r = document.createElement("div"); r.className = "hit" + (i === S.hitSel ? " sel" : "");
    const img = document.createElement("img"); img.src = fav(h.url, 32); img.alt = "";
    const s = document.createElement("span"); s.className = "src"; s.textContent = h.src;
    const t = document.createElement("div"); t.className = "t"; t.textContent = h.title;
    const u = document.createElement("div"); u.className = "u"; u.textContent = host(h.url); t.append(u);
    r.append(img, s, t); r.onmousedown = (e) => { e.preventDefault(); openHit(h); };
    box.append(r);
  });
  box.hidden = false;
}
async function openHit(h) {
  if (h.src === "TAB") { await chrome.tabs.update(h.tabId, { active: true }); await chrome.windows.update(h.winId, { focused: true }); }
  else ANVIL_OPEN(h.url);
}
let qT = null;
$("q").addEventListener("input", () => { clearTimeout(qT); qT = setTimeout(() => search($("q").value), 80); });
$("q").addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown" && S.hits.length) { e.preventDefault(); S.hitSel = Math.min(S.hits.length - 1, S.hitSel + 1); renderHits(); }
  else if (e.key === "ArrowUp" && S.hits.length) { e.preventDefault(); S.hitSel = Math.max(-1, S.hitSel - 1); renderHits(); }
  else if (e.key === "Enter") {
    const v = $("q").value.trim(); if (!v) return;
    if (S.hitSel >= 0) openHit(S.hits[S.hitSel]);
    else ANVIL_OPEN("https://www.google.com/search?q=" + encodeURIComponent(v));
  } else if (e.key === "Escape") { $("q").value = ""; search(""); $("q").blur(); }
});
$("q").addEventListener("blur", () => setTimeout(() => { $("hits").hidden = true; }, 150));
$("q").addEventListener("focus", () => { if (S.hits.length) $("hits").hidden = false; });

/* ---------------- keyboard ---------------- */
document.addEventListener("keydown", (e) => {
  if (e.target.tagName === "INPUT") return;
  if (e.key === "/") { e.preventDefault(); $("q").focus(); }
  else if (e.key === "ArrowLeft") step(-1);
  else if (e.key === "ArrowRight") step(1);
  else if (e.key === "Enter") { const c = deckList()[S.idx[S.deckKey] ?? 0]; if (c && !(S.editing && S.deckKey === "main")) ANVIL_OPEN(c.url); }
  else if (e.key.toLowerCase() === "e") setEdit(!S.editing);
  else if (e.key.toLowerCase() === "i") toggleIris();
  else if (e.key === "Escape" && !$("irisDock").hidden) toggleIris(false);
});

/* ---------------- IRIS launcher (IRIS is its own extension; ANVIL embeds its panel page) ---------------- */
const IRIS_ID = "bgfhhbfilcaoimpjdkfahmhfjffelpjh";                     // fixed via IRIS manifest "key"
const IRIS_URL = `chrome-extension://${IRIS_ID}/panel.html`;
async function irisPresent() {
  try { await fetch(IRIS_URL, { mode: "no-cors", cache: "no-store" }); return true; } catch { return false; }
}
async function toggleIris(force) {
  const dock = $("irisDock"), open = force ?? dock.hidden;
  if (!open) { dock.hidden = true; $("irisBtn").classList.remove("on"); return; }
  dock.hidden = false; $("irisBtn").classList.add("on"); led("ledIris", "busy");
  if (await irisPresent()) {
    $("irisMissing").hidden = true; $("irisFrame").hidden = false;
    if (!$("irisFrame").src) $("irisFrame").src = IRIS_URL;
    led("ledIris", "ok"); say("IRIS docked");
  } else {
    $("irisFrame").hidden = true; const m = $("irisMissing"); m.hidden = false;
    m.innerHTML = "<b>IRIS NOT REACHABLE.</b><br>Load IRIS v2.1+ (unpacked) in <code>chrome://extensions</code>." +
      "<br>Expected extension ID:<br><code>" + IRIS_ID + "</code>";
    led("ledIris", "err"); say("IRIS not installed / not v2.1", true);
  }
}
$("irisBtn").onclick = () => toggleIris();
$("irisClose").onclick = () => toggleIris(false);

/* ---------------- 3D deck hookup (deck3d.js; CSS deck stays as fallback) ---------------- */
window.addEventListener("deck3d-ready", (e) => {
  if (!e.detail.ok) { say("3D deck unavailable (" + e.detail.why + ") · flat deck", true); return; }
  Deck3D.onPick = (i, front, ev) => {
    const c = deckList()[i]; if (!c) return;
    if (!front) { S.idx[S.deckKey] = i; place(); disarmRm(); return; }
    if (ev.ctrlKey || ev.metaKey || ev.button === 1) { ANVIL_OPEN(c.url, true); return; }
    if (S.editing && S.deckKey === "main") return;
    ANVIL_OPEN(c.url);
  };
  Deck3D.onSnap = (i) => { S.idx[S.deckKey] = i; place(); disarmRm(); };
  renderDeck();
});

/* ---------------- boot ---------------- */
(async () => {
  const t0 = performance.now();
  say("boot…", false, 0);
  try {
    await Promise.all([loadMain(), loadBookmarks(), restoreFile()]);
    renderTabs(); renderDeck();
    say(`ready · ${S.main.length} MAIN · ${S.bmAll.length} bookmarks · ${Math.round(performance.now() - t0)} ms`);
  } catch (e) { say("boot failed: " + e.message, true, 0); console.error(e); }
  topSites(); scores(); weather();
  setInterval(() => weather(), WX.ttlMs);
})();
