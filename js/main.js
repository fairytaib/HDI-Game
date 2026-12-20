/* =====================================================================
   js/main.js — GAME-LOOP & EINGABE · V10.3
   Spielschleife (Zeit, Figuren, Karte, Dunkelheit), Bildschirmgröße (großes Sichtfeld, 32 px pro Feld, scharf skaliert),
   echte Pause (Esc / Pause-Knopf): Uhr, Figuren, Animationen, Kampf-Zeitgeber und Angeln stehen komplett still.
   Tastatur und Touch. Energie lädt nur in der Bewegung; Aufheben kostet nie Energie;
   Noclip und Laufen außerhalb der Karte über das Admin-Werkzeug.
   Tasten: WASD/Pfeile · Umschalt sprinten · E/Leertaste/Enter · P Menü (Gruppe · Ausrüstung · Inventar; Q/E Figur wechseln)
           T Licht (bestes von 5 Stufen) · B Balance-Demo · 1–5 Hotbar (gleiche Taste = wegpacken) · Esc schließen/Pause · I Info
           Q Auto-Kampf · X oder Esc schließt die Demo
   ===================================================================== */
(function (G) {
'use strict';
const CR = G.CampRPG, WL = CR, U = WL.util, E = WL.ent, SP = WL.sprites, UI = () => WL.ui, PG = () => WL.prog, S = () => WL.S;
const $ = (s) => document.querySelector(s);
const KEYDIR = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
const isOk = (c) => c === 'KeyE' || c === 'Space' || c === 'Enter' || c === 'NumpadEnter';
const typing = (e) => e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA');

/* ============================================================ INPUT */
addEventListener('keydown', (e) => {
  const c = e.code, ui = UI(), mode = ui.mode;
  if (typing(e)) { if (c === 'Escape' && mode === 'admin') ui.closeAdmin(); return; }
  if (KEYDIR[c] || isOk(c)) { if (!(e.target && e.target.tagName === 'BUTTON' && isOk(c) && ['title', 'pause', 'confirm', 'panel', 'admin', 'demo'].includes(mode))) e.preventDefault(); }
  if (mode === 'info') { if (c === 'Escape' || c === 'KeyI') ui.closeInfo(); return; }
  if (mode === 'confirm') { if (c === 'Escape') ui.confirmDone(false); return; }
  if (mode === 'admin') { if (c === 'Escape') ui.closeAdmin(); return; }
  if (mode === 'demo') {
    if (c === 'Escape' || c === 'KeyX' || c === 'KeyB') return ui.closeDemo();
    if (c === 'Space' && !e.repeat) { e.preventDefault(); return $('#demo-play').click(); }
    if (c === 'ArrowRight' && !e.repeat) return $('#demo-step').click();
    return;
  }
  if (mode === 'title') { if (c === 'KeyI') ui.openInfo(); if (c === 'KeyB') ui.openDemo(); return; }
  if (c === 'KeyI' && !e.repeat && !['fade', 'cutscene'].includes(mode)) return ui.openInfo();
  if (mode === 'pause') { if (c === 'Escape') ui.closePause(); return; }
  if (mode === 'fish') { if (c === 'Escape') return ui.openPause(); if (isOk(c) && !e.repeat) { e.preventDefault(); ui.fishKey(true); } return; }
  if (mode === 'battle' && c === 'Escape' && ui.battleIdle && ui.battleIdle()) return ui.openPause();
  if (mode === 'map') {
    if (E.keyDown(c, e.repeat)) return; if (e.repeat) return;
    if (isOk(c) && !E.P.mv) return E.interact();
    if (c === 'KeyP' || c === 'KeyM') return PG().menu();
    if (c === 'Escape') return ui.openPause();
    if (c === 'KeyT' || c === 'KeyF') { E.torchToggle(); const ti = E.torchInfo(); S().held = ti.on ? ti.item : null; return ui.hud(); }
    if (c === 'KeyB') return ui.openDemo();
    if (/^Digit[1-5]$/.test(c)) { PG().useHot(+c.slice(5) - 1); return ui.hud(); }
    return;
  }
  if (KEYDIR[c]) E.keyDown(c, true);   // gedrückt halten merken, damit nach dem Dialog sofort weitergelaufen wird
  if (e.repeat && !KEYDIR[c]) return;
  const DL = ui.dialog;
  if (mode === 'dialog' && DL) { const p = DL.pages[DL.i];
    if (p.choices && KEYDIR[c]) { const d = KEYDIR[c]; DL.sel = (DL.sel + (d === 'down' || d === 'right' ? 1 : -1) + p.choices.length) % p.choices.length; ui.renderDialog(); }
    else if (isOk(c)) ui.advance(); else if (/^Digit[1-9]$/.test(c) && p.choices && p.choices[+c.slice(5) - 1]) ui.advance(+c.slice(5) - 1);
    else if (c === 'Escape' && p.choices) ui.advance(p.choices.length - 1); }
  else if (mode === 'panel') { if (c === 'Escape' || c === 'KeyP' || c === 'KeyM') ui.closePanel(); else ui.panelKey(c); }
  else if (mode === 'battle') ui.battleKey(c);
});
addEventListener('keyup', (e) => { E.keyUp(e.code); if (UI().mode === 'fish' && isOk(e.code)) UI().fishKey(false); });
addEventListener('blur', () => E.clearInput());
document.querySelectorAll('#pad [data-k]').forEach((b) => {
  const k = b.dataset.k, parts = k.split('+');
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture && b.setPointerCapture(e.pointerId);
    if (U.DIRS[parts[0]]) {
      if (UI().mode === 'map') return E.padDown(parts);
      if (parts.length === 1) dispatchEvent(new KeyboardEvent('keydown', { code: { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' }[k] }));
      return;
    }
    if (k === 'ShiftLeft') return E.padDown(parts);
    dispatchEvent(new KeyboardEvent('keydown', { code: k })); });
  const up = () => { E.padUp(parts); if (UI().mode === 'fish' && isOk(k)) UI().fishKey(false); }; b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
});

/* ============================================================ LOOP */
const cv = $('#screen'), g = cv.getContext('2d'); let VW = 320, VH = 240, last = 0, animT = 0, hudT = 0;
function resize() { // V10.2: großes Sichtfeld — 16-px-Kunst genau 2-fach (32 px pro Feld) bis 1280 px Breite, erst darüber größer; scharf ohne Glättung
  const st = $('#stage'), w = st.clientWidth, h = st.clientHeight; if (!w || !h) return;
  const base = CR.config.TILE_SIZE / CR.config.ART_TILE, scale = Math.max(base, Math.floor(w / (CR.config.ART_TILE * 40)));
  VW = Math.ceil(w / scale); VH = Math.ceil(h / scale); cv.width = VW; cv.height = VH; g.imageSmoothingEnabled = false;
}
new ResizeObserver(resize).observe($('#stage'));
function frame(t) {
  const real = Math.min(50, t - last || 16); last = t; const s = S(), ui = UI(), mode = ui.mode, frozen = mode === 'pause';
  const dt = frozen ? 0 : real; animT += dt;                    // Pause: kein Zeitfortschritt, keine Animation
  if (!frozen) ui.tickTimers(dt);
  if (mode === 'battle') ui.autoPump(performance.now());
  if (mode === 'title' || (mode === 'demo' && !s) || (mode === 'admin' && !s)) ui.drawTitle(t);
  else if (s) {
    if (!frozen) { PG().tick(dt, mode); E.update(dt, mode); }
    if (s.admin && s.admin.infEnergy) s.party.forEach((id) => (s.members[id].en = CR.data.RULES.EN_MAX));
    const m = E.map;
    if (m) {
      const { ppx, ppy } = E.playerPixel(), cam = WL.map.camera(m, ppx, ppy, VW, VH);
      SP.renderBase(g, m, cam, VW, VH, s);
      SP.renderDynamic(g, m, cam, { S: s, animT, dt, blink: Math.sin(animT / 200) > 0, targets: PG().qTargets(), marked: PG().marked, gather: E.gatherList() });
      E.draw(g, cam, animT);
      SP.renderDarkness(g, m, cam, { S: s, animT, lights: E.lights(), torchGlow: E.torchInfo().glow, depth: E.depth() });
    }
    hudT += dt; if (hudT > 400) { hudT = 0; ui.hudClock(); ui.hudBuff(); ui.hudTorch(); if (mode === 'map') { $('#hud-place').textContent = m ? WL.map.placeName(m, E.P.x, E.P.y) : ''; $('#goal').textContent = PG().objective(); } }
  }
  requestAnimationFrame(frame);
}
WL.main = { resize };
WL.map.init(); UI().showTitle(); requestAnimationFrame(frame);
})(window);
