// Plays one voice clip on request from the service worker (see background.js).
chrome.runtime.onMessage.addListener((msg, _s, reply) => {
  if (msg?.to !== "offscreen") return;
  const a = new Audio(chrome.runtime.getURL(msg.file));
  a.volume = Math.max(0, Math.min(1, msg.volume ?? 0.9));
  a.play().then(() => reply({ ok: true }), (e) => reply({ ok: false, why: String(e) }));
  return true;
});
