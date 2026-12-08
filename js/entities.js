/* =====================================================================
   js/entities.js — FIGUREN · V6
   Spieler (Laufen, diagonal, Sprinten, Energie beim Laufen), Begleiter
   (Gänsemarsch + rollenbasierte Lager-Aufgaben), NPCs (inkl. Eremit auf der
   Blumenlichtung), Schlafsack-Nickerchen, Fackel, Besessene (sichtbar,
   einzeln gespawnt, Patrouille, Aggro, Zucken vor dem Angriff), Fußball,
   Zwischensequenzen und das Zeichnen aller Figuren.

   API (window.WL.ent)
     P · map · npcs · mobs                      Zustand (lesen)
     enterMap(id, x, y, dir)                    Karte betreten (NPCs + Besessene neu)
     keyDown(code, repeat) / keyUp(code) / padDown(parts) / padUp(parts) / clearInput()
     update(dt, mode)                           Bewegung, Besessene, Fackel, Zwischensequenz
     interact()                                 E / Leertaste: Ziel finden und weiterreichen
     draw(g, cam, animT) · lights() · playerPixel()
     startCutscene({ runners, dur, done }) · setExtra(list) · refreshNpcs()
     nap() · talkHermit() · torchToggle() · torchInfo()
     roleOf(id) · setRole(id, role) · morningReport() · nightSpawnMult() · cookBonus()
     gatherList() · facing() · blockedAt(x, y) · spriteCanvas/drawChar/foeImg (für combat.js)

   Erwartete Hooks (window.WL.hooks, kommen aus progression.js/main.js — alle optional):
     say(pages, then) · toast(text) · hud() · hudParty() · startBattle(foes, opt)
     talk(npc) · qNpc(id) · useObject(o, m) · useSpot(spot, m) · gather(spot) · openChest(c)
     pickUpMoney() · fish() · rest() · gate(name, warp) → bool · onEnterMap(m) · onArrive(m, x, y) → bool
     stats(member) → { hp, … } · protected() → bool
   ===================================================================== */
(function (G) {
'use strict';
const D = G.DATA, WL = G.WL, U = WL.util, T = U.T, H = () => WL.hooks;
const S = () => WL.S;                                   // Spielstand (gesetzt von progression.js)
const hook = (name, ...a) => (H()[name] ? H()[name](...a) : undefined);
const say = (pages, then) => (H().say ? H().say(pages, then) : console.log('[say]', pages));
const toast = (t) => (H().toast ? H().toast(t) : console.log('[toast]', t));
const maxHp = (m) => (H().stats ? H().stats(m).hp : m.maxhp || m.hp || 1);

/* ============================================================ SPRITES */
const BODY = { down: [
  '...hhhhhh...', '..hhhhhhhh..', '..hssssssh..', '..sesssses..', '..ssssssss..', '...ssssss...', '....ssss....', '..cccccccc..',
  '.cccccccccc.', '.sccccccccs.', '.sccccccccs.', '..cccccccc..', '..pppppppp..', '..ppp..ppp..', '..ppp..ppp..', '..kkk..kkk..'],
  up: ['...hhhhhh...', '..hhhhhhhh..', '..hhhhhhhh..', '..hhhhhhhh..', '..shhhhhhs..', '...ssssss...', '....ssss....', '..cccccccc..',
  '.cccccccccc.', '.sccccccccs.', '.sccccccccs.', '..cccccccc..', '..pppppppp..', '..ppp..ppp..', '..ppp..ppp..', '..kkk..kkk..'],
  side: ['...hhhhhh...', '..hhhhhhhh..', '..hhhhssss..', '..hhhssses..', '..hhssssss..', '...ssssss...', '....ssss....', '...cccccc...',
  '..cccccccc..', '..ccccsccc..', '..ccccsccc..', '...cccccc...', '...pppppp...', '...pppppp...', '...pp..pp...', '...kk..kk...'] };
const WALK = { down: ['..ppp...pp..', '..ppp...pp..', '..kkk...kk..'], up: ['..pp...ppp..', '..pp...ppp..', '..kk...kkk..'],
  side: ['..ppp..ppp..', '.pp......pp.', '.kk......kk.'] };
const EYES = { down: [[5, 3], [10, 3]], side: [[10, 3]], up: [] };       // Augen-Pixel im 16×16-Sprite (für Besessene)
const sprCache = {};
function spriteCanvas(pal, dir, frame, possessed) {
  const key = JSON.stringify(pal) + dir + frame + (possessed ? 'p' : '');
  if (sprCache[key]) return sprCache[key];
  const c = document.createElement('canvas'); c.width = 16; c.height = 16; const g = c.getContext('2d');
  const d = dir === 'left' || dir === 'right' ? 'side' : dir;
  const rows = BODY[d].slice();
  if (frame) { const w = WALK[d]; rows[13] = w[0]; rows[14] = w[1]; rows[15] = w[2]; }
  if (pal.beard && d !== 'up') { rows[5] = d === 'side' ? '...sbbbbb...' : '...bbbbbb...'; rows[6] = '....bbbb....';
    if (pal.beardLong) { rows[7] = d === 'side' ? '...cbbbbc...' : '..cbbbbbbc..'; rows[8] = d === 'side' ? '..ccbbbccc..' : '.cccbbbbccc.'; rows[9] = d === 'side' ? '..cccbbccc..' : '.scccbbcccs.'; } }
  const col = { s: pal.skin, h: pal.hair, e: '#1b1410', c: pal.shirt, p: pal.pants || pal.shirt, k: '#2a1d14', b: pal.beard };
  rows.forEach((r, y) => [...r].forEach((ch, x) => {
    if (ch === '.') return; let f = col[ch]; if (ch === 'h' && y < 2 && pal.hat) f = pal.hat;
    g.fillStyle = f; g.fillRect(dir === 'left' ? 13 - x : x + 2, y, 1, 1);
  }));
  if (possessed) for (const [ex, ey] of EYES[d]) { const x = dir === 'left' ? 15 - ex : ex; g.fillStyle = D.POSSESSED_LOOK.eye; g.fillRect(x, ey, 1, 1); }
  return (sprCache[key] = c);
}
function drawChar(g, pal, dir, frame, px, py, possessed) {
  g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(Math.round(px) + 4, Math.round(py) + 14, 8, 2);
  g.drawImage(spriteCanvas(pal, dir, frame, possessed), Math.round(px), Math.round(py) - 1);
}
/* Kleine Karten-Sprites für besessene Tiere (Seitenansicht, nach links gespiegelt) */
const mobCache = {};
function mobCanvas(kind, dir, frame) {
  const key = kind + dir + frame; if (mobCache[key]) return mobCache[key];
  const c = document.createElement('canvas'); c.width = 20; c.height = 16; const g = c.getContext('2d');
  const R = (x, y, w, h, f) => { g.fillStyle = f; g.fillRect(x, y, w, h); };
  const leg = frame ? 1 : 0;
  if (kind === 'wolf') { R(4, 7, 11, 5, '#6d6f78'); R(3, 6, 3, 2, '#7d8089'); R(14, 4, 5, 5, '#8e9099'); R(15, 2, 1, 2, '#7d8089'); R(17, 2, 1, 2, '#7d8089'); R(18, 7, 2, 2, '#c4c5ca');
    R(5, 12, 2, 3 - leg, '#5a5c64'); R(12, 12, 2, 3 - (1 - leg), '#5a5c64'); R(1, 5, 3, 2, '#6d6f78'); R(17, 5, 1, 1, D.POSSESSED_LOOK.eye); }
  else if (kind === 'boar') { R(3, 6, 12, 7, '#5e4129'); for (let i = 0; i < 5; i++) R(5 + i * 2, 5, 1, 2, '#3b2818'); R(14, 6, 5, 6, '#6e4c30'); R(18, 9, 2, 2, '#a8786a'); R(17, 11, 1, 2, '#e8e0cc');
    R(5, 13, 2, 2 - leg, '#4a3220'); R(12, 13, 2, 2 - (1 - leg), '#4a3220'); R(16, 7, 1, 1, D.POSSESSED_LOOK.eye); }
  else if (kind === 'bear') { R(1, 4, 15, 9, '#3f2a1c'); R(14, 3, 6, 7, '#4e3423'); R(15, 2, 2, 2, '#33221a'); R(18, 7, 2, 2, '#8a6a4a');
    R(3, 13, 3, 3 - leg, '#33221a'); R(11, 13, 3, 3 - (1 - leg), '#33221a'); R(17, 5, 1, 1, D.POSSESSED_LOOK.eye); }
  if (dir === 'left') { const m = document.createElement('canvas'); m.width = 20; m.height = 16; const mg = m.getContext('2d'); mg.translate(20, 0); mg.scale(-1, 1); mg.drawImage(c, 0, 0); return (mobCache[key] = m); }
  return (mobCache[key] = c);
}
const HIKER = { skin: '#c9946a', hair: '#4a2e18', shirt: '#3f6a8a', pants: '#3a3f52' };

/* Kampfbild-Grafik (40×40): ganz normale Tiere/Menschen, nur die Augen glühen tiefrot */
const foeArt = {};
function foeImg(kind) {
  if (foeArt[kind]) return foeArt[kind];
  const c = document.createElement('canvas'); c.width = 40; c.height = 40; const g = c.getContext('2d'), L = D.POSSESSED_LOOK;
  const E = (x, y, rx, ry, f) => { g.fillStyle = f; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill(); };
  const Rr = (x, y, w, h, f) => { g.fillStyle = f; g.fillRect(x, y, w, h); };
  const tri = (a, b, cc, f) => { g.fillStyle = f; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.lineTo(...cc); g.fill(); };
  const eyes = (y, x1, x2) => { for (const x of [x1, x2]) { Rr(x - 1, y - 1, 5, 4, L.glow); Rr(x, y, 3, 2, L.eye); Rr(x + 1, y, 1, 1, L.eyeCore); Rr(x + 2, y, 1, 1, L.glint); } };
  if (kind === 'jinn') { for (let i = 0; i < 6; i++) E(20 + Math.sin(i) * 5, 21 + Math.cos(i * 1.7) * 6, 12 - i, 16 - i * 1.8, 'rgba(190,205,255,0.06)'); Rr(15, 17, 2, 1, 'rgba(235,215,255,.35)'); Rr(23, 17, 2, 1, 'rgba(235,215,255,.35)'); }
  else if (kind === 'wolf') { E(20, 31, 12, 7, '#6d6f78'); Rr(11, 33, 4, 6, '#5a5c64'); Rr(25, 33, 4, 6, '#5a5c64');
    tri([10, 7], [17, 13], [11, 16], '#7d8089'); tri([30, 7], [23, 13], [29, 16], '#7d8089'); tri([12, 9], [16, 13], [12, 14], '#b49a8a'); tri([28, 9], [24, 13], [28, 14], '#b49a8a');
    E(20, 18, 10, 9, '#8e9099'); E(20, 24, 6, 5, '#c4c5ca'); Rr(18, 22, 4, 2, '#151515'); Rr(18, 27, 4, 1, '#4a4a4a'); eyes(15, 14, 23); }
  else if (kind === 'boar') { E(20, 28, 16, 10, '#5e4129'); for (let i = 0; i < 7; i++) Rr(13 + i * 2, 11 + (i % 2), 2, 5, '#3b2818');
    E(20, 21, 11, 9, '#6e4c30'); E(20, 26, 6, 4, '#a8786a'); Rr(17, 25, 2, 2, '#4a2a2a'); Rr(22, 25, 2, 2, '#4a2a2a');
    tri([12, 27], [14, 22], [15, 27], '#e8e0cc'); tri([28, 27], [26, 22], [25, 27], '#e8e0cc'); eyes(17, 13, 24); Rr(9, 34, 5, 5, '#4a3220'); Rr(26, 34, 5, 5, '#4a3220'); }
  else if (kind === 'bear') { E(20, 29, 18, 11, '#3f2a1c'); E(9, 9, 4, 4, '#3f2a1c'); E(31, 9, 4, 4, '#3f2a1c'); E(9, 9, 2, 2, '#6a4a34'); E(31, 9, 2, 2, '#6a4a34');
    E(20, 17, 12, 11, '#4e3423'); E(20, 23, 6, 5, '#8a6a4a'); Rr(18, 20, 4, 3, '#111'); eyes(14, 13, 24);
    Rr(4, 32, 7, 7, '#33221a'); Rr(29, 32, 7, 7, '#33221a'); for (let i = 0; i < 3; i++) { Rr(5 + i * 2, 38, 1, 2, '#cfc6b0'); Rr(30 + i * 2, 38, 1, 2, '#cfc6b0'); } }
  else if (kind === 'human') { Rr(10, 15, 20, 16, '#5a6a3a'); Rr(14, 32, 5, 7, '#3a3f52'); Rr(21, 32, 5, 7, '#3a3f52'); Rr(13, 38, 6, 2, '#2a1d14'); Rr(21, 38, 6, 2, '#2a1d14');
    Rr(12, 16, 16, 17, '#3f6a8a'); Rr(19, 17, 2, 15, '#2f5068'); Rr(8, 17, 4, 13, '#3f6a8a'); Rr(28, 17, 4, 13, '#3f6a8a');
    Rr(8, 30, 4, 3, '#c9946a'); Rr(28, 30, 4, 3, '#c9946a'); Rr(13, 16, 2, 10, '#4a5a2a'); Rr(25, 16, 2, 10, '#4a5a2a');
    Rr(18, 13, 4, 3, '#c9946a'); E(20, 9, 6, 7, '#c9946a'); Rr(14, 2, 12, 4, '#4a2e18'); Rr(14, 5, 2, 4, '#4a2e18'); Rr(24, 5, 2, 4, '#4a2e18'); eyes(8, 15, 21); Rr(18, 12, 4, 1, '#8a5a48'); }
  else if (kind === 'traitor') { tri([20, 16], [3, 40], [37, 40], '#3f5a36'); Rr(16, 24, 8, 16, '#e8e2d0');
    E(20, 13, 7, 8, '#c08a5e'); Rr(13, 5, 14, 5, '#141414'); Rr(13, 9, 2, 5, '#141414'); Rr(25, 9, 2, 5, '#141414');
    Rr(15, 17, 10, 3, '#2a1d16'); eyes(12, 15, 22); Rr(18, 19, 4, 1, '#3a1010'); for (let i = 0; i < 5; i++) E(4 + i * 8, 38, 4, 3, 'rgba(20,10,30,.7)'); }
  return (foeArt[kind] = c.toDataURL());
}
const charPal = (id) => D.CHARS[id].colors;
const pal = (k) => D.PAL[k];

/* ============================================================ STATE */
const P = { x: 0, y: 0, dir: 'down', mv: null, trail: [], step: 0, sprint: false };
let curMap = null, npcs = [], extra = [], mobs = [], CUT = null;
const BALL = { x: 34, y: 42, moving: false };
const spawnClock = {};   // mapId → { punktIndex: frei ab (ms Spielzeit) }
let clockMs = 0;

/* ============================================================ INPUT */
const held = new Set();
const KEYDIR = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
let lastDir = null, buf = null;
const dirOf = (k) => KEYDIR[k] || (U.DIRS[k] ? k : null);
function heldVec() {
  const on = {}; for (const k of held) { const d = dirOf(k); if (d) on[d] = true; }
  const dx = (on.right ? 1 : 0) - (on.left ? 1 : 0), dy = (on.down ? 1 : 0) - (on.up ? 1 : 0);
  return dx || dy ? { dx, dy } : null;
}
const sprintHeld = () => held.has('ShiftLeft') || held.has('ShiftRight') || held.has('sprint');
function keyDown(code, repeat, mode) {
  if (KEYDIR[code]) { held.add(code); if (!repeat) { lastDir = code; const [dx, dy] = U.DIRS[KEYDIR[code]]; buf = heldVec() || { dx, dy }; } return true; }
  if (code === 'ShiftLeft' || code === 'ShiftRight') { held.add(code); return true; }
  return false;
}
function keyUp(code) { held.delete(code); }
function padDown(parts) { parts.forEach((p) => held.add(p === 'ShiftLeft' ? 'sprint' : p)); if (U.DIRS[parts[0]]) { lastDir = parts[0]; buf = heldVec(); } }
function padUp(parts) { parts.forEach((p) => held.delete(p === 'ShiftLeft' ? 'sprint' : p)); }
function clearInput() { held.clear(); buf = null; }

/* ============================================================ MAP & NPCs */
function enterMap(id, x, y, dir) {
  curMap = WL.map.get(id); if (!curMap) throw new Error('Karte fehlt: ' + id);
  const st = S(); if (st) { st.map = id; st.x = x; st.y = y; }
  P.x = x; P.y = y; P.dir = dir || P.dir; P.mv = null; P.trail = [];
  refreshNpcs(); spawnMobs(); hook('onEnterMap', curMap);
}
function refreshNpcs() { if (!curMap || !S()) return; npcs = npcsFor(curMap.id).concat(extra.filter((n) => n.map === curMap.id)); }
function setExtra(list) { extra = list || []; refreshNpcs(); }
const friendsOf = () => D.CHAR_IDS.filter((id) => id !== S().chosen);
const FRIEND_DAY = { souleimen: [12, 22], ruhullah: [27, 26], bilal: [35, 25], sophjan: [20, 15], shams: [44, 14] };
const FRIEND_NIGHT = [[56, 27], [50, 29], [56, 29], [55, 25], [51, 25]];
const ROLE_SPOT = { holz: [{ map: 'clearing', x: 14, y: 4, dir: 'right' }], wache: [{ map: 'camp', x: 34, y: 3, dir: 'up' }, { map: 'camp', x: 29, y: 3, dir: 'up' }, { map: 'camp', x: 5, y: 5, dir: 'left' }],
  kochen: [{ map: 'kitchen', x: 9, y: 2, dir: 'down' }], erkunden: [] }; // erkunden: tagsüber im Wald unterwegs
function roleOf(id) { const s = S(); s.roles = s.roles || {}; return s.roles[id] || D.CHARS[id].campRole; }
function setRole(id, role) { const s = S(); s.roles = s.roles || {}; s.roles[id] = role; refreshNpcs(); }
const working = (id) => (S().unlocked || []).includes(id) && !S().party.includes(id); // nur Freunde, die schon dabei waren und gerade im Lager sind
function npcsFor(mapId) {
  const s = S(), L = [], d = s.day, n = U.isNight(s), e = s.flags.ev1, shelter = ['inside', 'chosen'].includes(e), N = D.NPCS;
  const add = (id, x, y, palKey, dir = 'down', more = {}) => L.push({ id, x, y, pal: typeof palKey === 'string' ? pal(palKey) : palKey, name: (N[id] && N[id].name) || (D.CHARS[id] && D.CHARS[id].name) || id, dir, ...more });
  const friend = (id, x, y, dir = 'down', more = {}) => add(id, x, y, charPal(id), dir, { friend: true, role: working(id) ? roleOf(id) : null, ...more });
  if (mapId === 'camp') {
    if (['running', 'ko'].includes(e) || shelter) return L;
    if (e === 'outside1') { add('idris', 18, 12, 'leader'); return L; }
    if (U.flowOn(s) && n) return L;
    add('idris', n ? 50 : 30, n ? 27 : 18, 'leader');
    if (d < 12 && !n) add('tarek', 27, 33, 'tarek');
    add('momo', 45, 17, 'momo', 'right');
    add('dealer', 59, 5, 'dealer', 'left');
    if (!n) add('angler', 46, 47, 'angler', 'down', { rod: true });
    if (d <= 2 && !n) add('yunus', 36, 41, 'camper');
    if (!n) add('musa', 28, 42, 'camper2');
    let ni = 0; const used = {};
    for (const id of friendsOf()) { if (s.party.includes(id)) continue;
      if (n) { const [x, y] = FRIEND_NIGHT[ni++ % FRIEND_NIGHT.length]; friend(id, x, y, 'left'); continue; }
      if (working(id)) { const role = roleOf(id), i = (used[role] = (used[role] || 0) + 1) - 1, r = ROLE_SPOT[role][i]; if (!r || r.map !== 'camp') continue; friend(id, r.x, r.y, r.dir); continue; }
      friend(id, ...FRIEND_DAY[id]); }
  } else if (mapId === 'mosque') {
    add('harun', 3, 3, 'sage1'); add('mahmud', 6, 3, 'sage2'); add('saver', 8, 4, 'saver');
    if (shelter) { // in der ersten Nacht flüchten sich alle ins Moschee-Zelt
      add('saleh', 2, 6, 'nurse'); add('idris', 1, 5, 'leader'); add('yasin', 1, 3, 'cook'); add('mustafa', 9, 3, 'smith'); add('momo', 9, 5, 'momo');
      add('yunus', 7, 6, 'camper'); add('musa', 8, 6, 'camper2');
      const fs = [[3, 6], [6, 6], [6, 7], [7, 7]]; friendsOf().filter((id) => !s.party.includes(id)).forEach((id, i) => friend(id, fs[i][0], fs[i][1], 'up'));
    }
  } else if (mapId === 'kitchen' && !shelter) {
    add('yasin', 7, 2, 'cook');
    if (!n) for (const id of friendsOf()) if (working(id) && roleOf(id) === 'kochen') { friend(id, 9, 2, 'down'); break; }
  } else if (mapId === 'forge' && !shelter) {
    add('mustafa', 7, 4, 'smith');
  } else if (mapId === 'hut2') {
    add('saleh', 4, 3, 'nurse');
  } else if (mapId === 'clearing') {
    add('yusuf', 16, 7, 'yusuf', 'left');
    if (!n) for (const id of friendsOf()) if (working(id) && roleOf(id) === 'holz') { friend(id, 14, 4, 'right'); break; }
  } else if (mapId === 'upperforest') {
    add('hermit', 19, 8, 'hermit', 'down', { sitting: true });
  } else if (mapId === 'bunker' && !s.flags.won) {
    add('tarekboss', 4, 2, 'tarek'); add('yunus', 2, 1, 'camper');
  }
  return L;
}

/* ============================================================ CAMP ROLES (Freunde im Lager) */
function morningReport() { // jeden Morgen: was die Freunde im Lager erarbeitet haben → { items, lines }
  const s = S(), items = {}, lines = [], rnd = Math.random;
  for (const id of friendsOf()) { if (!working(id)) continue;
    const role = roleOf(id), R = D.CAMP_ROLES[role], pref = D.CHARS[id].campRole === role ? D.ROLE_PREF_BONUS : 1, got = [];
    for (const [k, n] of Object.entries(R.daily || {})) { const q = Math.round(n * pref); items[k] = (items[k] || 0) + q; got.push(`${q}× ${k}`); }
    if (R.dailyRandom) { const picks = pref > 1 ? 2 : 1; for (let i = 0; i < picks + 1; i++) { const [k, n] = R.dailyRandom[(rnd() * R.dailyRandom.length) | 0]; items[k] = (items[k] || 0) + n; got.push(`${n}× ${k}`); } }
    lines.push(`${D.CHARS[id].name} (${R.name})${got.length ? ': ' + got.join(', ') : R.effect && R.effect.nightSpawnMult ? ': hält nachts Wache — weniger Besessene im Wald' : ''}`);
  }
  return { items, lines };
}
function nightSpawnMult() { let m = 1; for (const id of friendsOf()) if (working(id) && roleOf(id) === 'wache') m *= D.CAMP_ROLES.wache.effect.nightSpawnMult * (D.CHARS[id].campRole === 'wache' ? 0.9 : 1); return m; }
function cookBonus() { return friendsOf().some((id) => working(id) && roleOf(id) === 'kochen') ? D.KITCHEN.helperBonus : 0; }

/* ============================================================ MOVEMENT */
function npcAt(x, y) { return npcs.find((q) => q.x === x && q.y === y); }
function mobAt(x, y) { return mobs.find((q) => q.x === x && q.y === y); }
function blockedAt(x, y) {
  if (WL.map.blocked(curMap, x, y, S())) return true;
  if (npcAt(x, y)) return true;
  if (curMap.id === 'camp' && BALL.x === x && BALL.y === y) return true;
  return false;
}
function vecDir(dx, dy) { const ld = dirOf(lastDir); if (ld) { const [a, b] = U.DIRS[ld]; if ((a && a === dx) || (b && b === dy)) return ld; } return dx ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up'; }
function tryMove(dx, dy) {
  const face = vecDir(dx, dy); P.dir = face;
  const cand = dx && dy ? [[dx, dy], ...(U.DIRS[face][0] ? [[dx, 0], [0, dy]] : [[0, dy], [dx, 0]])] : [[dx, dy]];
  for (const [mx, my] of cand) {
    const nx = P.x + mx, ny = P.y + my, warp = WL.map.activeWarps(curMap, S()).find((w) => w.x === nx && w.y === ny);
    const mob = mobAt(nx, ny); if (mob) { engage(mob); return false; }           // in einen Besessenen laufen = Kampf
    if (mx && my && (blockedAt(P.x + mx, P.y) || blockedAt(P.x, P.y + my))) continue;
    if (blockedAt(nx, ny) && !warp) continue;
    if (!(mx && my)) P.dir = mx ? (mx > 0 ? 'right' : 'left') : my > 0 ? 'down' : 'up';
    const lead = S().members[S().party[0]], sprint = sprintHeld() && lead && lead.en >= D.RULES.SPRINT_COST;
    P.mv = { fx: P.x, fy: P.y, t: 0, dur: (mx && my ? 165 : 120) / (sprint ? D.RULES.SPRINT_SPEED : 1), sprint };
    P.trail.unshift([P.x, P.y]); P.trail.length = Math.min(P.trail.length, 3);
    P.x = nx; P.y = ny; P.step++; return true;
  }
  return false;
}
function walkEnergy(sprint) {
  const s = S(), b = s.buffs && s.buffs.regen > 0 ? D.RULES.BUFF[s.buffs.kind || 'soup'] : null; let ch = false;
  for (const id of s.party) { const m = s.members[id], before = m.en;
    m.en = sprint ? Math.max(0, m.en - D.RULES.SPRINT_COST) : Math.min(D.RULES.EN_MAX, m.en + D.RULES.WALK_REGEN * (b ? b.walk : 1));
    if (m.en !== before) ch = true; }
  if (ch) hook('hudParty');
}
function arrived(mv) {
  walkEnergy(mv.sprint);
  const w = WL.map.activeWarps(curMap, S()).find((q) => q.x === P.x && q.y === P.y);
  if (w) { const ok = !w.gate || hook('gate', w.gate, w) !== false; if (ok) enterMap(w.to, w.tx, w.ty, w.dir); else { P.x = mv.fx; P.y = mv.fy; P.trail.shift(); } return; }
  if (hook('onArrive', curMap, P.x, P.y) === true) return;
  const mob = mobs.find((q) => Math.abs(q.x - P.x) + Math.abs(q.y - P.y) === 1 && q.state === 'chase'); if (mob) engage(mob);
}
function pump() { if (P.mv) return; const v = heldVec() || buf; buf = null; if (v) tryMove(v.dx, v.dy); }
function facing() { const [dx, dy] = U.DIRS[P.dir]; return [P.x + dx, P.y + dy]; }

/* ============================================================ BESESSENE */
const dark = () => curMap.dark;
function levelFor(zone) {
  const s = S(), C = curMap.id === 'cave' ? D.LEVEL_CURVE.cave : D.LEVEL_CURVE.forest;
  return U.clamp(1 + Math.floor((s.day - C.offset) / D.LEVEL_CURVE.step), D.LEVEL_CURVE.min, D.LEVEL_CURVE.max) + (D.SPAWN_POOLS[zone].lvlOffset || 0);
}
const inSafe = (x, y) => !!WL.map.zoneAt(curMap, x, y).safe;
function pickWeighted(pool) { const tot = pool.reduce((a, [, w]) => a + w, 0); let r = Math.random() * tot; for (const [k, w] of pool) { r -= w; if (r <= 0) return k; } return pool[0][0]; }
function spawnMobs() {
  mobs = []; const s = S(); if (!s || !curMap.spawns || s.flags.ev1 !== 'done') return;   // während der geführten Story keine Besessenen
  const R = D.SPAWN_RULES, night = U.isNight(s) || dark(), clk = (spawnClock[curMap.id] = spawnClock[curMap.id] || {});
  const max = R.maxAlivePerMap[curMap.id] || 5;
  const pts = curMap.spawns.map((p, i) => [p, i]).sort(() => Math.random() - 0.5);
  for (const [[x, y, zone], i] of pts) {
    if (mobs.length >= max) break;
    const pool = D.SPAWN_POOLS[zone]; if (!pool || (night ? !pool.night : !pool.day)) continue;
    if (clk[i] && clk[i] > clockMs) continue;
    if (curMap.id === 'cave' && WL.map.zoneAt(curMap, x, y).section && !WL.map.isOpen(s, WL.map.zoneAt(curMap, x, y).section) && WL.map.zoneAt(curMap, x, y).section !== 'C') continue;
    const chance = dark() ? 0.85 : night ? R.nightSpawnChance * nightSpawnMult() : R.daySpawnChance;
    if (Math.random() > chance || inSafe(x, y) || (Math.abs(x - P.x) + Math.abs(y - P.y) < 6)) continue;
    const key = pickWeighted(pool.pool);
    mobs.push({ key, lvl: levelFor(zone), zone, x, y, hx: x, hy: y, idx: i, state: 'patrol', t: 400 + Math.random() * 1200, tw: 0, dir: Math.random() < 0.5 ? 'left' : 'right', mv: null });
  }
}
function mobFree(x, y, self) {
  if (WL.map.blocked(curMap, x, y, S()) || inSafe(x, y)) return false;
  if (npcAt(x, y) || mobs.some((q) => q !== self && q.x === x && q.y === y)) return false;
  return !WL.map.activeWarps(curMap, S()).some((w) => w.x === x && w.y === y);
}
function moveMob(o, nx, ny, dur) { o.dir = nx > o.x ? 'right' : nx < o.x ? 'left' : o.dir; o.mv = { fx: o.x, fy: o.y, t: 0, dur }; o.x = nx; o.y = ny; }
function updateMobs(dt) {
  const s = S(), R = D.SPAWN_RULES, night = U.isNight(s) || dark(), playerSafe = inSafe(P.x, P.y);
  for (const o of mobs) {
    if (o.mv) { o.mv.t += dt / o.mv.dur; if (o.mv.t >= 1) o.mv = null; else continue; }
    const dist = Math.max(Math.abs(o.x - P.x), Math.abs(o.y - P.y)), aggro = night ? R.aggroRadius.night : R.aggroRadius.day;
    o.t -= dt;
    if (o.state === 'stun') { if (o.t <= 0) { o.state = 'patrol'; o.t = 800; } continue; }
    if (o.state !== 'patrol' && (playerSafe || dist > R.loseAggroAfter)) { o.state = 'patrol'; o.t = 1200; continue; }
    if (o.state === 'patrol') {
      if (!playerSafe && dist <= aggro && !(H().busy && H().busy())) { o.state = 'twitch'; o.tw = D.POSSESSED_LOOK.twitchMs; continue; }
      if (o.t <= 0) { o.t = 900 + Math.random() * 900; const opts = Object.values(U.DIRS).map(([dx, dy]) => [o.x + dx, o.y + dy])
          .filter(([x, y]) => Math.abs(x - o.hx) <= R.patrolRadius && Math.abs(y - o.hy) <= R.patrolRadius && mobFree(x, y, o) && !(x === P.x && y === P.y));
        if (opts.length && Math.random() < 0.75) { const [x, y] = opts[(Math.random() * opts.length) | 0]; moveMob(o, x, y, 420); } }
    } else if (o.state === 'twitch') { o.tw -= dt; if (o.tw <= 0) { o.state = 'chase'; o.t = 0; } }
    else if (o.state === 'chase' && o.t <= 0) {
      o.t = night ? R.chaseStepMs.night : R.chaseStepMs.day;
      if (Math.abs(o.x - P.x) + Math.abs(o.y - P.y) === 1 && !P.mv) { engage(o); return; }
      const opts = Object.values(U.DIRS).map(([dx, dy]) => [o.x + dx, o.y + dy]).filter(([x, y]) => (x === P.x && y === P.y) || mobFree(x, y, o))
        .sort((a, b) => Math.abs(a[0] - P.x) + Math.abs(a[1] - P.y) - (Math.abs(b[0] - P.x) + Math.abs(b[1] - P.y)));
      if (opts.length) { const [x, y] = opts[0]; if (x === P.x && y === P.y) { engage(o); return; } moveMob(o, x, y, o.t * 0.9); }
    }
  }
}
function engage(o) { // Berührung → Rundenkampf (Menschen allein, Tiere höchstens zu zweit)
  if (o.engaged) return; o.engaged = true; const s = S(), E = D.ENEMIES[o.key];
  const keys = [o.key]; if (!E.solo && (E.pack || 1) > 1 && Math.random() < 0.45) { const animals = D.SPAWN_POOLS[o.zone].pool.map(([k]) => k).filter((k) => !D.ENEMIES[k].solo && k !== 'bear'); if (animals.length) keys.push(animals[(Math.random() * animals.length) | 0]); }
  clearInput();
  const opt = { bg: dark() ? 'cave' : 'forest', recited: U.isNight(s) && !!hook('protected'), mob: o,
    onWin: () => { mobs = mobs.filter((q) => q !== o); (spawnClock[curMap.id] = spawnClock[curMap.id] || {})[o.idx] = clockMs + (U.isNight(s) ? D.SPAWN_RULES.respawnMs.night : D.SPAWN_RULES.respawnMs.day); },
    onFled: () => { o.engaged = false; o.state = 'stun'; o.t = 2600; },
    onLose: () => { mobs = mobs.filter((q) => q !== o); } };
  if (H().startBattle) H().startBattle(keys.map((k) => ({ key: k, lvl: o.lvl })), opt); else { toast(`Kampf gegen ${E.name} (Lv${o.lvl})`); opt.onWin(); }
}

/* ============================================================ TORCH */
function torch() { const s = S(); return (s.torch = s.torch || { item: null, ms: 0, on: false }); }
function torchToggle() {
  const tc = torch(), inv = S().inv;
  if (tc.on) { tc.on = false; toast('Fackel gelöscht.'); return hook('hud'); }
  if (tc.ms > 0) { tc.on = true; toast(`${tc.item} brennt wieder.`); return hook('hud'); }
  let item = null;
  if (inv['Sturmlaterne'] && inv['Brennholz']) { item = 'Sturmlaterne'; inv['Brennholz']--; if (!inv['Brennholz']) delete inv['Brennholz']; }
  else for (const n of ['Pechfackel', 'Fackel']) if (inv[n]) { item = n; inv[n]--; if (!inv[n]) delete inv[n]; break; }
  if (!item) { toast(inv['Sturmlaterne'] ? 'Die Laterne braucht Brennholz.' : 'Keine Fackel dabei. Schmied Mustafa macht welche aus Brennholz.'); return; }
  tc.item = item; tc.ms = D.ITEMS[item].torch.ms; tc.on = true; toast(`${item} entzündet.`); hook('hud');
}
function torchTick(dt) {
  const tc = torch(); if (!tc.on) return;
  tc.ms -= dt; if (tc.ms <= 0) { tc.ms = 0; tc.on = false; toast(`${tc.item === 'Sturmlaterne' ? 'Die Laterne' : 'Deine Fackel'} ist erloschen.`); hook('hud'); }
}
function torchInfo() { const tc = torch(); return { on: tc.on, item: tc.item, frac: tc.item ? tc.ms / D.ITEMS[tc.item].torch.ms : 0, ms: tc.ms }; }

/* ============================================================ NAP & HERMIT */
function nap() {
  const s = S();
  if (U.eventOn(s)) return say(['Jetzt ist keine Zeit für ein Nickerchen!']);
  s.playMs = s.playMs || 0;
  if (s.napAt != null && s.playMs - s.napAt < D.NAP.cooldownMs) return say([D.DIALOG.napCooldown]);
  s.napAt = s.playMs;
  for (const id of s.party) { const m = s.members[id]; m.en = Math.min(D.RULES.EN_MAX, m.en + Math.round(D.RULES.EN_MAX * D.NAP.en)); m.hp = Math.min(maxHp(m), m.hp + Math.round(maxHp(m) * D.NAP.hp)); }
  hook('hudParty');
  say([D.DIALOG.nap[(Math.random() * D.DIALOG.nap.length) | 0], { text: `+${Math.round(D.NAP.en * 100)} % Energie, +${Math.round(D.NAP.hp * 100)} % HP. Die Uhr steht still.` }]);
}
function bag(o) {
  if (o.own) return H().rest ? H().rest(o) : nap();                      // eigenes Bett in der Betreuerhütte: Nachtschlaf (progression.js)
  say([{ text: D.DIALOG.bag[(o.x + curMap.id.length) % D.DIALOG.bag.length], choices: [{ t: D.NAP.text, f: nap }, { t: 'Lieber nicht', f: null }] }]);
}
function talkHermit() {
  const s = S(), Hm = D.HERMIT, st = (s.hermit = s.hermit || { met: false, heard: [] });
  const ctx = { dungeon: !!(s.flags.koDay4 || (s.dungeon && s.dungeon.cleared.length)), night: U.isNight(s), deep: WL.map.isOpen(s, 'deepforest'), late: s.day >= 9 };
  const pickTip = () => {
    const idx = Hm.tips.map((t, i) => i);
    let i = idx.find((k) => !st.heard.includes(k) && Hm.tips[k].when && ctx[Hm.tips[k].when]);
    if (i == null) i = idx.find((k) => !st.heard.includes(k) && !Hm.tips[k].when);
    if (i == null) { const ok = idx.filter((k) => !Hm.tips[k].when || ctx[Hm.tips[k].when]); i = ok[st.heard.length % ok.length]; }
    if (!st.heard.includes(i)) st.heard.push(i);
    return Hm.tips[i];
  };
  const tipPage = () => ({ who: 'Der Eremit', text: pickTip().text, choices: [{ t: 'Noch etwas?', f: () => say([tipPage()]) }, { t: 'Danke.', f: () => say([Hm.repeat]) }] });
  if (!st.met) { st.met = true; return say([...Hm.intro, tipPage()]); }
  say([tipPage()]);
}

/* ============================================================ INTERACTION */
function gatherList() {
  const s = S(); if (curMap.id !== 'forest' || U.isNight(s) || !curMap.spots) return [];
  if (!s.gathered || s.gathered.day !== s.day) s.gathered = { day: s.day, taken: [] };
  return curMap.spots.map((sp, i) => ({ ...sp, i })).filter((sp) => !s.gathered.taken.includes(sp.i));
}
function kickBall() {
  if (BALL.moving) return; const F = curMap.field, [dx, dy] = U.DIRS[P.dir]; let n = 6; BALL.moving = true;
  const step = () => {
    const nx = BALL.x + dx, ny = BALL.y + dy;
    if ((nx < F.x0 || nx > F.x1) && ny >= F.gy0 && ny <= F.gy1) { BALL.x = nx; BALL.moving = false; toast('TOOOR! Die Camper jubeln.'); return setTimeout(() => { BALL.x = 34; BALL.y = 42; }, 900); }
    if (n-- <= 0 || nx < F.x0 || nx > F.x1 || ny < F.y0 || ny > F.y1 || npcAt(nx, ny) || (P.x === nx && P.y === ny)) { BALL.moving = false; return; }
    BALL.x = nx; BALL.y = ny; setTimeout(step, 55);
  };
  step();
}
function interact() {
  const [fx, fy] = facing(), m = curMap, s = S();
  const n = npcAt(fx, fy);
  if (n) { n.dir = { up: 'down', down: 'up', left: 'right', right: 'left' }[P.dir]; if (hook('qNpc', n.id) === true) return; if (n.id === 'hermit') return talkHermit(); return hook('talk', n); }
  for (const [x, y] of [[fx, fy], [P.x, P.y]]) {
    if (s.drop && s.drop.map === m.id && s.drop.x === x && s.drop.y === y) return hook('pickUpMoney');
    const sp = m.qspots.find((q) => q.x === x && q.y === y); if (sp) return hook('useSpot', sp, m);
    const gs = gatherList().find((q) => q.x === x && q.y === y); if (gs) return hook('gather', gs);
  }
  if (m.id === 'camp' && BALL.x === fx && BALL.y === fy) return kickBall();
  if (m.id === 'camp' && m.t[fy] && m.t[fy][fx] === '~') return hook('fish');
  if (m.chests) { const c = m.chests.find((q) => q.x === fx && q.y === fy); if (c) return hook('openChest', c); }
  const pseudo = (k, extraProps) => hook('useObject', { k, x: fx, y: fy, ...extraProps }, m);
  if (m.stump && fx === m.stump.x && fy === m.stump.y) return pseudo('stump');
  if (m.logs) { const lg = m.logs.find((l) => fy === l.y && fx >= l.x && fx < l.x + 3); if (lg && U.logsFallen(s)) return pseudo('log', { log: lg }); }
  if (m.pile && fy === m.pile.y && fx >= m.pile.x && fx < m.pile.x + 2) return pseudo('pile');
  if (m.vein && m.vein.x === fx && m.vein.y === fy) return pseudo('vein');
  if (m.bear && m.bear.x === fx && m.bear.y === fy && !s.flags.bear) return pseudo('bear');
  if (m.gates) { const gt = m.gates.find((q) => q.x === fx && q.y === fy); if (gt) return pseudo('gate', { gate: gt }); }
  if (m.rubble) for (const k in m.rubble) if (m.rubble[k].some(([x, y]) => x === fx && y === fy) && !WL.map.isOpen(s, k)) return say(['Geröll versperrt den Gang. Irgendwo muss es weitergehen …']);
  for (const o of m.dyn) if (o.k === 'roots' && fx >= o.x && fx < o.x + o.w && fy >= o.y && fy < o.y + o.h && !WL.map.isOpen(s, o.lockedUntil)) return say(['Ein Wall aus verfilzten Wurzeln. Dahinter liegt ein Teil des Waldes, den noch niemand betreten hat.']);
  const o = WL.map.objAt(m, fx, fy); if (!o) return;
  if (o.k === 'bag' || o.k === 'bed') return bag(o);
  hook('useObject', o, m);
}

/* ============================================================ CUTSCENE */
function startCutscene(c) { CUT = { t: 0, ...c }; CUT.runners.forEach((r) => { r.x = r.sx; r.y = r.sy; }); }
function updateCut(dt) {
  if (!CUT) return; CUT.t += dt; const k = Math.min(1, CUT.t / CUT.dur);
  CUT.runners.forEach((r) => { r.x = r.sx + (r.tx - r.sx) * k; r.y = r.sy + (r.ty - r.sy) * k; });
  CUT.runners = CUT.runners.filter((r) => !r.vanish || Math.abs(r.x - r.tx) + Math.abs(r.y - r.ty) > 0.4);
  if (k >= 1) { const done = CUT.done; CUT = null; done && done(); }
}

/* ============================================================ UPDATE & DRAW */
function update(dt, mode) {
  clockMs += dt;
  if (mode === 'cutscene') updateCut(dt);
  if (mode !== 'map' || !curMap) return;
  const s = S(); if (s) s.playMs = (s.playMs || 0) + dt;
  if (P.mv) { P.mv.t += dt / P.mv.dur; if (P.mv.t >= 1) { const mv = P.mv; P.mv = null; arrived(mv); } }
  if (!P.mv) pump();
  updateMobs(dt); torchTick(dt);
}
function playerPixel() { const mt = P.mv ? P.mv.t : 1; return { ppx: (P.mv ? P.mv.fx + (P.x - P.mv.fx) * mt : P.x) * T, ppy: (P.mv ? P.mv.fy + (P.y - P.mv.fy) * mt : P.y) * T }; }
function draw(g, cam, animT) {
  const s = S(), { ox, oy } = cam, { ppx, ppy } = playerPixel(), mt = P.mv ? P.mv.t : 1, walk = P.mv ? Math.floor(mt * 2) % 2 : 0;
  const actors = [];
  for (const n of npcs) actors.push({ y: n.y * T, d: () => {
    const x = ox + n.x * T, y = oy + n.y * T + (n.sitting ? 3 : 0);
    drawChar(g, n.pal, n.dir, 0, x, y);
    if (n.rod) { g.strokeStyle = '#6a4a2a'; g.lineWidth = 1; g.beginPath(); g.moveTo(x + 13, y + 9); g.lineTo(x + 22, y + 20); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.moveTo(x + 22, y + 20); g.lineTo(x + 23, y + 30); g.stroke(); }
    if (n.role === 'wache') { g.fillStyle = '#8a6a44'; g.fillRect(x + 13, y + 2, 2, 13); }
  } });
  if (CUT) for (const r of CUT.runners) { const ddx = r.tx - r.sx, ddy = r.ty - r.sy, dr = Math.abs(ddx) > Math.abs(ddy) ? (ddx > 0 ? 'right' : 'left') : ddy > 0 ? 'down' : 'up';
    actors.push({ y: r.y * T, d: () => drawChar(g, r.pal, dr, Math.floor(animT / 120) % 2, ox + r.x * T, oy + r.y * T) }); }
  for (const o of mobs) {
    const k = o.mv ? o.mv.t : 1, fx = (o.mv ? o.mv.fx + (o.x - o.mv.fx) * k : o.x) * T, fy = (o.mv ? o.mv.fy + (o.y - o.mv.fy) * k : o.y) * T;
    const jit = o.state === 'twitch' ? (Math.floor(animT / 45) % 2 ? D.POSSESSED_LOOK.twitchPx : -D.POSSESSED_LOOK.twitchPx) : 0, fr = o.mv ? Math.floor(k * 2) % 2 : 0;
    actors.push({ y: fy, d: () => {
      if (o.key === 'human') drawChar(g, HIKER, o.dir, fr, ox + fx + jit, oy + fy, true);
      else { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(ox + fx + 3, oy + fy + 13, 12, 2); g.drawImage(mobCanvas(o.key, o.dir, fr), Math.round(ox + fx - 2 + jit), Math.round(oy + fy - 1)); }
      if (o.state !== 'patrol') { g.fillStyle = D.POSSESSED_LOOK.glow; g.fillRect(ox + fx + 4 + jit, oy + fy - 1, 8, 3); if (o.state === 'twitch' && Math.floor(animT / 90) % 2) { g.fillStyle = D.POSSESSED_LOOK.glint; g.fillRect(ox + fx + 7, oy + fy - 6, 2, 4); g.fillRect(ox + fx + 7, oy + fy - 1, 2, 1); } }
    } });
  }
  s.party.slice(1).forEach((id, i) => {
    const to = P.trail[i], from = P.trail[i + 1] || to; if (!to) return;
    const fx = (P.mv ? from[0] + (to[0] - from[0]) * mt : to[0]) * T, fy = (P.mv ? from[1] + (to[1] - from[1]) * mt : to[1]) * T;
    const dir = to[0] > from[0] ? 'right' : to[0] < from[0] ? 'left' : to[1] < from[1] ? 'up' : to[1] > from[1] ? 'down' : P.dir;
    actors.push({ y: fy - 0.1, d: () => drawChar(g, charPal(id), dir, walk, ox + fx, oy + fy) });
  });
  actors.push({ y: ppy, d: () => {
    drawChar(g, charPal(s.party[0]), P.dir, walk, ox + ppx, oy + ppy);
    const tc = torch(); if (tc.on) { const hx = ox + ppx + (P.dir === 'left' ? 1 : 12), hy = oy + ppy + 5, f = Math.sin(animT / 60);
      g.fillStyle = '#6a4a2a'; g.fillRect(hx, hy, 2, 7); g.fillStyle = '#ff8a2a'; g.fillRect(hx - 1, hy - 3 - (f > 0 ? 1 : 0), 4, 4); g.fillStyle = '#ffd04a'; g.fillRect(hx, hy - 2, 2, 2); }
  } });
  actors.sort((a, b) => a.y - b.y).forEach((a) => a.d());
}
function lights() { // Lichtquellen in Kartenpixeln für map.renderDarkness
  const s = S(), { ppx, ppy } = playerPixel(), L = [], tc = torch(), m = curMap;
  const evDark = m.id === 'camp' && ['flee', 'running', 'outside1'].includes(s.flags.ev1);
  if (tc.on) L.push({ x: ppx + 8, y: ppy + 8, r: D.ITEMS[tc.item].torch.radius, flicker: tc.item !== 'Sturmlaterne' });
  else if (m.dark) L.push({ x: ppx + 8, y: ppy + 8, r: m.theme === 'bunker' ? 22 : D.DARKNESS.noTorchRadius, hard: true });
  else L.push({ x: ppx + 8, y: ppy + 8, r: evDark ? 44 : 64 + (s.party.length - 1) * 8 });
  if (m.id === 'camp' && U.fireLit(s)) L.push({ x: 53.5 * T, y: 27.5 * T, r: 100, flicker: true });
  return L;
}

WL.ent = {
  P, get map() { return curMap; }, get npcs() { return npcs; }, get mobs() { return mobs; }, get cut() { return CUT; }, ball: BALL,
  enterMap, refreshNpcs, setExtra, npcsFor, keyDown, keyUp, padDown, padUp, clearInput, heldVec, update, interact, draw, lights, playerPixel,
  startCutscene, nap, bag, talkHermit, torchToggle, torchInfo, roleOf, setRole, morningReport, nightSpawnMult, cookBonus, gatherList, facing, blockedAt,
  spawnMobs, clearMobs: () => { mobs = []; }, engage, kickBall, spriteCanvas, drawChar, foeImg, mobCanvas, charPal, friendsOf,
};
})(typeof window !== 'undefined' ? window : globalThis);
