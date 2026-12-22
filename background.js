// ANVIL service worker: only job is the boot voice fallback. A new-tab page may be refused audio
// before the first click (Chrome autoplay policy); an offscreen document made for AUDIO_PLAYBACK is not.
const OFF = "offscreen.html";
async function ensureOffscreen() {
  if (await chrome.offscreen.hasDocument?.()) return;
  try {
    await chrome.offscreen.createDocument({ url: OFF, reasons: ["AUDIO_PLAYBACK"], justification: "Plays ANVIL's boot voice line." });
  } catch (e) { if (!String(e).includes("single offscreen")) throw e; }   // another call won the race
}
chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg?.to !== "bg" || msg.type !== "voice") return;
  (async () => {
    try {
      await ensureOffscreen();
      for (let k = 0; k < 6; k++) {                    // the offscreen page may still be wiring its listener
        try { const r = await chrome.runtime.sendMessage({ to: "offscreen", file: msg.file, volume: msg.volume }); if (r?.ok) return reply({ ok: true, via: "offscreen" }); }
        catch {}
        await new Promise((r) => setTimeout(r, 80));
      }
      reply({ ok: false, why: "offscreen did not answer" });
    } catch (e) { reply({ ok: false, why: String(e) }); }
  })();
  return true;
});
