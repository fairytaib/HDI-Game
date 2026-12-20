/* =====================================================================
   js/world/entities.js — FIGUREN · V10.3 (Zusatzdatei: Spieler, Begleiter, NPCs, Kinder, Besessene)
   Spieler (Laufen, diagonal, Sprinten, Energie beim Laufen), Begleiter
   (Gänsemarsch + rollenbasierte Lager-Aufgaben), NPCs (inkl. Eremit auf der
   Blumenlichtung), Schlafsack-Nickerchen, Licht in fünf Stufen (Kerze … LED), Besessene (sichtbar,
   einzeln gespawnt, Patrouille, Aggro, Zucken vor dem Angriff; nach der Flucht 0,4 s Verschwinden,
   4 s Schonfrist, Neues erst ab 6 Feldern Abstand), Gegenstand in der Hand (Hotbar),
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
     gatherList() · facing() · blockedAt(x, y) · depth() (Höhlentiefe für die Dunkelheit)

   Erwartete Hooks (window.WL.hooks, kommen aus progression.js/main.js — alle optional):
     say(pages, then) · toast(text) · hud() · hudParty() · startBattle(foes, opt)
     talk(npc) · qNpc(id) · useObject(o, m) · useSpot(spot, m) · gather(spot) · openChest(c)
     pickUpMoney() · fish() · rest() · gate(name, warp) → bool · onEnterMap(m) · onArrive(m, x, y) → bool
     stats(member) → { hp, … } · protected() → bool
   ===================================================================== */
(function (G) {
'use strict';
const CR = G.CampRPG, D = CR.data, WL = CR, U = WL.util, T = U.T, H = () => WL.hooks, SP = WL.sprites;
const S = () => WL.S;                                   // Spielstand (gesetzt von progression.js)
const hook = (name, ...a) => (H()[name] ? H()[name](...a) : undefined);
const say = (pages, then) => (H().say ? H().say(pages, then) : console.log('[say]', pages));
const toast = (t) => (H().toast ? H().toast(t) : console.log('[toast]', t));
const maxHp = (m) => (H().stats ? H().stats(m).hp : m.maxhp || m.hp || 1);

const charPal = (id) => D.CHARS[id].colors;
const pal = (k) => D.PAL[k];
const drawChar = SP.drawChar, HIKER = SP.HIKER;
const admin = () => (S() && S().admin) || {};

/* ============================================================ STATE */
const P = { x: 0, y: 0, dir: 'down', mv: null, trail: [], step: 0, sprint: false };
let curMap = null, npcs = [], extra = [], mobs = [], CUT = null;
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
const FRIEND_DAY = { souleimen: [9, 12], ruhullah: [24, 19], bilal: [18, 26], sophjan: [13, 16], shams: [30, 12] };
const FRIEND_NIGHT = [[29, 29], [35, 29], [29, 35], [35, 35], [30, 35]];   // sitzen nachts auf den Eckbänken am Lagerfeuer — der Platz ums Feuer bleibt frei
const ROLE_SPOT = { holz: [{ map: 'clearing', x: 14, y: 4, dir: 'right' }], wache: [{ map: 'camp', x: 19, y: 3, dir: 'up' }, { map: 'camp', x: 22, y: 3, dir: 'up' }, { map: 'camp', x: 2, y: 4, dir: 'left' }],
  kochen: [{ map: 'kitchen', x: 9, y: 2, dir: 'down' }], erkunden: [] }; // erkunden: tagsüber im Wald unterwegs
function roleOf(id) { const s = S(); s.roles = s.roles || {}; return s.roles[id] || D.CHARS[id].campRole; }
function setRole(id, role) { const s = S(); s.roles = s.roles || {}; s.roles[id] = role; refreshNpcs(); }
const working = (id) => (S().unlocked || []).includes(id) && !S().party.includes(id); // Freunde, die schon dabei sind und gerade im Lager arbeiten
function npcsFor(mapId) {
  const s = S(), L = [], d = s.day, n = U.isNight(s), e = s.flags.ev1, shelter = ['inside', 'chosen'].includes(e), N = D.NPCS;
  const add = (id, x, y, palKey, dir = 'down', more = {}) => L.push({ id, x, y, pal: typeof palKey === 'string' ? pal(palKey) : palKey, name: (N[id] && N[id].name) || (D.CHARS[id] && D.CHARS[id].name) || id, dir, ...more });
  const friend = (id, x, y, dir = 'down', more = {}) => add(id, x, y, charPal(id), dir, { friend: true, role: working(id) ? roleOf(id) : null, ...more });
  const tentKid = /^tent(\d)$/.exec(mapId);
  if (tentKid) { const k = D.KIDS[+tentKid[1]]; if (!(e === 'running' || e === 'flee' || shelter)) add(k.id, n ? 1 : 2, n ? 3 : 4, k.pal, n ? 'down' : 'right', { kid: true, sitting: n }); return L; }
  if (mapId === 'camp') {
    if (['running', 'ko'].includes(e) || shelter) return L;
    if (e === 'outside1') { add('idris', 13, 8, 'leader'); return L; }
    if (U.flowOn(s) && n) return L;
    add('idris', n ? 37 : 21, n ? 32 : 13, 'leader', n ? 'left' : 'down');
    if (!s.flags.revealed && d < 12 && !n) add('tarek', 29, 24, 'tarek');
    add('momo', 36, 15, 'momo', 'right');
    add('dealer', 39, 4, 'dealer', 'left');
    if (!n) add('angler', 14, 38, 'angler', 'down', { act: 'fish' });
    let ni = 0; const used = {};
    for (const id of friendsOf()) { if (s.party.includes(id)) continue;
      if (n) { const [x, y] = FRIEND_NIGHT[ni++ % FRIEND_NIGHT.length]; friend(id, x, y, x < 32 ? 'right' : 'left', { sitting: true }); continue; }
      if (working(id)) { const role = roleOf(id), i = (used[role] = (used[role] || 0) + 1) - 1, r = ROLE_SPOT[role][i]; if (!r || r.map !== 'camp') continue; friend(id, r.x, r.y, r.dir); continue; }
      friend(id, ...FRIEND_DAY[id]); }
  } else if (mapId === 'mosque') {
    add('harun', 3, 3, 'sage1', 'up', { act: shelter ? null : 'pray' }); add('mahmud', 6, 3, 'sage2', 'down', { act: shelter ? null : 'read' }); add('saver', 8, 4, 'saver');
    if (shelter) { // in der ersten Nacht flüchten sich alle ins Moschee-Zelt
      add('saleh', 2, 6, 'nurse'); add('idris', 1, 5, 'leader'); add('yasin', 1, 3, 'cook'); add('mustafa', 9, 3, 'smith'); add('momo', 9, 5, 'momo');
      [[8, 6], [8, 7], [4, 6]].forEach(([x, y], i) => add(D.KIDS[i].id, x, y, D.KIDS[i].pal, 'up', { kid: true }));
      const fs = [[3, 6], [6, 6], [6, 7], [7, 7]]; friendsOf().filter((id) => !s.party.includes(id)).forEach((id, i) => friend(id, fs[i][0], fs[i][1], 'up'));
    }
  } else if (mapId === 'kitchen' && !shelter) {
    add('yasin', 7, 2, 'cook', 'down', { act: 'stir' });
    if (!n) for (const id of friendsOf()) if (working(id) && roleOf(id) === 'kochen') { friend(id, 9, 2, 'down', { act: 'stir' }); break; }
  } else if (mapId === 'forge' && !shelter) {
    add('mustafa', 7, 4, 'smith', 'down', { act: 'hammer' });
  } else if (mapId === 'hut2') {
    add('saleh', 4, 3, 'nurse');
  } else if (mapId === 'clearing') {
    add('yusuf', 16, 7, 'yusuf', 'left', { act: 'chop' });
    if (!n) for (const id of friendsOf()) if (working(id) && roleOf(id) === 'holz') { friend(id, 14, 4, 'right', { act: 'chop' }); break; }
  } else if (mapId === 'forest_1') {
    add('hermit', 17, 5, 'hermit', 'down', { sitting: true });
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
  return false;
}
function vecDir(dx, dy) { const ld = dirOf(lastDir); if (ld) { const [a, b] = U.DIRS[ld]; if ((a && a === dx) || (b && b === dy)) return ld; } return dx ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up'; }
function tryMove(dx, dy) {
  const face = vecDir(dx, dy); P.dir = face;
  const cand = dx && dy ? [[dx, dy], ...(U.DIRS[face][0] ? [[dx, 0], [0, dy]] : [[0, dy], [dx, 0]])] : [[dx, dy]];
  for (const [mx, my] of cand) {
    const nx = P.x + mx, ny = P.y + my, warp = WL.map.activeWarps(curMap, S()).find((w) => w.x === nx && w.y === ny);
    const mob = mobAt(nx, ny); if (mob && !mob.vanish) { if (inGrace()) return false; engage(mob); return false; }   // in einen Besessenen laufen = Kampf (nicht in der Schonfrist)
    if (mx && my && (blockedAt(P.x + mx, P.y) || blockedAt(P.x, P.y + my))) continue;
    if (blockedAt(nx, ny) && !warp) continue;
    if (!(mx && my)) P.dir = mx ? (mx > 0 ? 'right' : 'left') : my > 0 ? 'down' : 'up';
    const lead = S().members[S().party[0]], sprint = sprintHeld() && lead && lead.en >= D.RULES.SPRINT_COST;
    P.mv = { fx: P.x, fy: P.y, t: 0, dur: (mx && my ? 165 : 120) / (sprint ? D.RULES.SPRINT_SPEED : 1) / (admin().speed || 1), sprint };
    P.trail.unshift([P.x, P.y]); P.trail.length = Math.min(P.trail.length, 3);
    P.x = nx; P.y = ny; P.step++; return true;
  }
  return false;
}
function walkEnergy(sprint) {
  const s = S(), b = s.buffs && s.buffs.regen > 0 ? D.RULES.BUFF[s.buffs.kind || 'soup'] : null; let ch = false;
  for (const id of s.party) { const m = s.members[id], before = m.en;
    m.en = sprint ? Math.max(0, m.en - D.RULES.SPRINT_COST) : Math.min(D.RULES.EN_MAX, m.en + D.RULES.WALK_REGEN * (b ? b.walk : 1));
    if (admin().infEnergy) m.en = D.RULES.EN_MAX;
    if (m.en !== before) ch = true; }
  if (ch) hook('hudParty');
}
function arrived(mv) {
  walkEnergy(mv.sprint);
  const w = WL.map.activeWarps(curMap, S()).find((q) => q.x === P.x && q.y === P.y);
  if (w) { const ok = !w.gate || hook('gate', w.gate, w) !== false; if (ok) enterMap(w.to, w.tx, w.ty, w.dir); else { P.x = mv.fx; P.y = mv.fy; P.trail.shift(); } return; }
  if (hook('onArrive', curMap, P.x, P.y) === true) return;
  const mob = !inGrace() && mobs.find((q) => !q.vanish && Math.abs(q.x - P.x) + Math.abs(q.y - P.y) === 1 && q.state === 'chase'); if (mob) engage(mob);
}
/* Kopfdrehen: Aus dem Stand dreht sich die Figur bei einem Tastendruck in eine neue Richtung zuerst um (80 ms), erst dann geht sie los */
let lastMoveEnd = 0;
function pump() {
  if (P.mv) return; const v = heldVec() || buf; buf = null; if (!v) return;
  const face = vecDir(v.dx, v.dy);
  if (face !== P.dir && clockMs - lastMoveEnd > 140) { P.dir = face; P.turnUntil = clockMs + 80; return; }
  if (clockMs < (P.turnUntil || 0)) { buf = v; return; }
  tryMove(v.dx, v.dy);
}
function facing() { const [dx, dy] = U.DIRS[P.dir]; return [P.x + dx, P.y + dy]; }

/* ============================================================ BESESSENE */
const dark = () => curMap.dark;
const caveLike = () => curMap.theme === 'cave';
let graceUntil = 0;                                    // Schonfrist nach erfolgreicher Flucht
const inGrace = () => clockMs < graceUntil;
function levelFor(zone) { // Waldabschnitt 1 wächst mit den Tagen; jede weitere Zone hat ein Mindest-Level; Höhlenebenen legen drauf
  const s = S(), C = caveLike() ? D.LEVEL_CURVE.cave : D.LEVEL_CURVE.forest, pool = D.SPAWN_POOLS[zone];
  const day = U.clamp(1 + Math.floor((s.day - C.offset) / D.LEVEL_CURVE.step), D.LEVEL_CURVE.min, D.LEVEL_CURVE.max);
  return U.clamp(Math.max(pool.base || 1, day) + (pool.lvlOffset || 0), 1, D.LEVEL_CURVE.cap);
}
const inSafe = (x, y) => !!WL.map.zoneAt(curMap, x, y).safe;
const bgOf = () => (caveLike() ? 'cave' : curMap.id === 'bunker' ? 'bunker' : ['birch', 'fir', 'redwood', 'cedar'].includes(curMap.theme) ? curMap.theme : 'forest');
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
    const chance = dark() ? 0.85 : night ? R.nightSpawnChance * nightSpawnMult() : R.daySpawnChance;
    if (Math.random() > chance || inSafe(x, y) || (Math.abs(x - P.x) + Math.abs(y - P.y) < R.safeSpawnTiles)) continue;
    const key = pickWeighted(pool.pool);
    mobs.push({ key, lvl: levelFor(zone), zone, x, y, hx: x, hy: y, idx: i, state: 'patrol', t: 400 + Math.random() * 1200, tw: 0, dir: Math.random() < 0.5 ? 'left' : 'right', mv: null });
  }
}
function spawnNear(key, lvl) { // Admin-Gegner-Spawner: 3–5 Felder vor dem Spieler
  for (let r = 3; r <= 6; r++) for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, -r], [r, -r], [-r, r]]) {
    const x = P.x + dx, y = P.y + dy; if (!mobFree(x, y) || npcAt(x, y)) continue;
    mobs.push({ key, lvl, zone: 'forest_mid', x, y, hx: x, hy: y, idx: 100 + mobs.length, state: 'patrol', t: 900, tw: 0, dir: dx < 0 ? 'right' : 'left', mv: null }); return true; }
  return false;
}
function mobFree(x, y, self) {
  if (WL.map.blocked(curMap, x, y, S()) || inSafe(x, y)) return false;
  if (npcAt(x, y) || mobs.some((q) => q !== self && q.x === x && q.y === y)) return false;
  return !WL.map.activeWarps(curMap, S()).some((w) => w.x === x && w.y === y);
}
function moveMob(o, nx, ny, dur) { o.dir = nx > o.x ? 'right' : nx < o.x ? 'left' : o.dir; o.mv = { fx: o.x, fy: o.y, t: 0, dur }; o.x = nx; o.y = ny; }
function updateMobs(dt) {
  const s = S(), R = D.SPAWN_RULES, night = U.isNight(s) || dark(), playerSafe = inSafe(P.x, P.y);
  mobs = mobs.filter((o) => !(o.vanish && (o.vanish -= dt) <= 0));
  const grace = inGrace();
  for (const o of mobs) {
    if (o.vanish) continue;
    if (o.mv) { o.mv.t += dt / o.mv.dur; if (o.mv.t >= 1) o.mv = null; else continue; }
    if (grace && o.state !== 'patrol') { o.state = 'patrol'; o.t = 900; }
    const dist = Math.max(Math.abs(o.x - P.x), Math.abs(o.y - P.y)), aggro = night ? R.aggroRadius.night : R.aggroRadius.day;
    o.t -= dt;
    if (o.state === 'stun') { if (o.t <= 0) { o.state = 'patrol'; o.t = 800; } continue; }
    if (o.state !== 'patrol' && (playerSafe || dist > R.loseAggroAfter)) { o.state = 'patrol'; o.t = 1200; continue; }
    if (o.state === 'patrol') {
      if (!grace && !playerSafe && dist <= aggro && !(H().busy && H().busy())) { o.state = 'twitch'; o.tw = D.POSSESSED_LOOK.twitchMs; continue; }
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
  const keys = [o.key]; if ((E.maxGroupSize || 1) > 1 && Math.random() < 0.45) { const animals = D.SPAWN_POOLS[o.zone].pool.map(([k]) => k).filter((k) => (D.ENEMIES[k].maxGroupSize || 1) > 1); if (animals.length) keys.push(animals[(Math.random() * animals.length) | 0]); }
  clearInput();
  const opt = { bg: bgOf(), recited: U.isNight(s) && !!hook('protected'), mob: o,
    onWin: () => { mobs = mobs.filter((q) => q !== o); (spawnClock[curMap.id] = spawnClock[curMap.id] || {})[o.idx] = clockMs + (U.isNight(s) ? D.SPAWN_RULES.respawnMs.night : D.SPAWN_RULES.respawnMs.day); },
    onFled: () => { // Flucht geglückt: die beteiligten Gegner lösen sich auf, 4 s Schonfrist, Respawn erst später und mit Abstand
      const R = D.SPAWN_RULES; o.vanish = R.fleeVanishMs; o.vanishMax = R.fleeVanishMs; graceUntil = clockMs + R.fleeGraceMs;
      (spawnClock[curMap.id] = spawnClock[curMap.id] || {})[o.idx] = clockMs + (U.isNight(s) ? R.respawnMs.night : R.respawnMs.day); },
    onLose: () => { mobs = mobs.filter((q) => q !== o); } };
  if (H().startBattle) H().startBattle(keys.map((k) => ({ key: k, lvl: o.lvl })), opt); else { toast(`Kampf gegen ${E.name} (Lv${o.lvl})`); opt.onWin(); }
}
function despawnAll() { mobs.forEach((o) => { o.vanish = D.SPAWN_RULES.fleeVanishMs; o.vanishMax = o.vanish; }); graceUntil = clockMs + D.SPAWN_RULES.fleeGraceMs; // Admin: alle Gegner der Karte entfernen
}

/* ============================================================ LICHT (5 Stufen)
   Kerze (1) und Fackel (2) brennen ab und verbrauchen beim Anzünden ein Stück; Öllampe (3), Starke Sturmlaterne (4)
   und Fette LED-Taschenlampe (5) halten dauerhaft. T nimmt das beste vorhandene Licht, die Hotbar ein bestimmtes. */
function torch() { const s = S(); return (s.torch = s.torch || { item: null, ms: 0, on: false }); }
const lightDef = (n) => (n && D.ITEMS[n] && D.ITEMS[n].torch) || null;
const permanent = (n) => !!(lightDef(n) && lightDef(n).steady);
function bestLight() { const inv = S().inv, tc = torch(); return D.LIGHT_ORDER.find((n) => inv[n] || (tc.item === n && tc.ms > 0)); }
function torchToggle(want) {
  const tc = torch(), inv = S().inv;
  if (tc.on && (!want || want === tc.item)) { tc.on = false; toast(`${tc.item} weggepackt.`); return hook('hud'); }
  const item = want || bestLight();
  if (!item) { toast('Kein Licht dabei. Kerzen und Fackeln gibt es bei Momo, Fackeln auch bei Schmied Mustafa.'); return; }
  if (permanent(item)) { if (!inv[item]) return toast(`Keine ${item} dabei.`); tc.item = item; tc.ms = -1; tc.on = true; toast(`${item} an (Lichtstufe ${lightDef(item).tier}).`); return hook('hud'); }
  if (tc.item === item && tc.ms > 0) { tc.on = true; toast(`${item} brennt wieder.`); return hook('hud'); }
  if (!inv[item]) return toast(`Keine ${item} dabei.`);
  inv[item]--; if (!inv[item]) delete inv[item];
  tc.item = item; tc.ms = lightDef(item).ms; tc.on = true; toast(`${item} angezündet (Lichtstufe ${lightDef(item).tier}).`); hook('hud');
}
function torchTick(dt) {
  const tc = torch(); if (!tc.on || tc.ms < 0) return;
  tc.ms -= dt; if (tc.ms <= 0) { tc.ms = 0; tc.on = false; toast(`${tc.item === 'Kerze' ? 'Deine Kerze' : 'Deine Fackel'} ist heruntergebrannt.`); hook('hud'); }
}
function torchInfo() { const tc = torch(), L = lightDef(tc.item); return { on: tc.on, item: tc.item, tier: L ? L.tier : 0, glow: tc.on && L ? L.glow : null, frac: !L ? 0 : tc.ms < 0 ? 1 : tc.ms / L.ms, ms: tc.ms, permanent: tc.ms < 0 }; }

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
function talkHermit() { // mit jedem Gespräch etwas deutlicher (S.hermitTalkCount); höchstens eine neue Andeutung pro halber Spielstunde
  const s = S(), Hm = D.HERMIT, n = s.hermitTalkCount || 0, now = (s.day || 1) * 1440 + (s.clock || 0);
  const ready = s.hermitLast == null || now - s.hermitLast >= 30;
  if (n < Hm.stages.length && ready) { s.hermitTalkCount = n + 1; s.hermitLast = now; return say(Hm.stages[n].slice()); }
  const ctx = { night: U.isNight(s), cave: WL.map.isOpen(s, 'forest_2') || (s.q && s.q.active && s.q.active.hoehle), forest2: WL.map.isOpen(s, 'forest_2') };
  const pool = Hm.tips.filter((t) => !t.when || ctx[t.when]); const tip = pool[(n + (s.day || 0)) % pool.length];
  if (n < Hm.stages.length) return say([{ who: 'Der Eremit', text: 'Ich habe gesagt, was heute zu sagen war. Komm später wieder.' }]);
  s.hermitTalkCount = n + 1; say([{ who: 'Der Eremit', text: tip.text }, Hm.repeat]);
}

/* ============================================================ INTERACTION */
function gatherList() {
  const s = S(); if (!curMap || !curMap.spots || U.isNight(s)) return [];
  if (!s.gathered || s.gathered.day !== s.day) s.gathered = { day: s.day, taken: [] };
  return curMap.spots.map((sp, i) => ({ ...sp, i })).filter((sp) => !s.gathered.taken.includes(sp.i));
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
  if (m.id === 'camp' && m.t[fy] && m.t[fy][fx] === '~') return hook('fish');
  if (m.chests) { const c = m.chests.find((q) => q.x === fx && q.y === fy); if (c) return hook('openChest', c); }
  const pseudo = (k, extraProps) => hook('useObject', { k, x: fx, y: fy, ...extraProps }, m);
  if (m.stump && fx === m.stump.x && fy === m.stump.y) return pseudo('stump');
  if (m.logs) { const lg = m.logs.find((l) => fy === l.y && fx >= l.x && fx < l.x + 3); if (lg && U.logsFallen(s)) return pseudo('log', { log: lg }); }
  if (m.pile && fy === m.pile.y && fx >= m.pile.x && fx < m.pile.x + 2) return pseudo('pile');
  if (m.veins) { const v = m.veins.find((q) => q.x === fx && q.y === fy); if (v) return pseudo('vein', { vein: v }); }
  if (m.boss && m.boss.x === fx && m.boss.y === fy && !s.flags[m.boss.flag]) return pseudo('boss', { boss: m.boss });
  if (m.bear && m.bear.x === fx && m.bear.y === fy && !s.flags.bear) return pseudo('bear');
  for (const o of m.dyn) if (o.k === 'treerow' && fx >= o.x && fx < o.x + o.w && fy >= o.y && fy < o.y + o.h && !WL.map.isOpen(s, o.lockedUntil))
    return say([`Eine Reihe Bäume, so dicht, dass kein Licht hindurchfällt. Dahinter liegt Waldabschnitt ${o.zone + 1}.`, { text: `★ Besiegt den Boss am Grund von Höhle ${o.zone} — sein Puzzleteil öffnet diese Baumreihe.` }]);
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
  if (P.mv) { P.mv.t += dt / P.mv.dur; if (P.mv.t >= 1) { const mv = P.mv; P.mv = null; lastMoveEnd = clockMs; arrived(mv); } }
  if (!P.mv) pump();
  updateMobs(dt); torchTick(dt);
}
function playerPixel() { const mt = P.mv ? P.mv.t : 1; return { ppx: (P.mv ? P.mv.fx + (P.x - P.mv.fx) * mt : P.x) * T, ppy: (P.mv ? P.mv.fy + (P.y - P.mv.fy) * mt : P.y) * T }; }
function draw(g, cam, animT) {
  const s = S(), { ox, oy } = cam, { ppx, ppy } = playerPixel(), mt = P.mv ? P.mv.t : 1, walk = P.mv ? (mt < 0.5 ? (P.step % 2 ? 1 : 3) : 2) : 0;
  const breath = (seed) => !P.mv && Math.floor((animT + seed * 173) / 700) % 2 === 1;
  const actors = [];
  for (const n of npcs) actors.push({ y: n.y * T, d: () => {
    const x = ox + n.x * T, y = oy + n.y * T + (n.sitting ? 3 : 0), seed = n.x * 7 + n.y * 13;
    if (n.act) return drawAct(g, n, x, y, animT, seed);
    drawChar(g, n.pal, n.dir, 0, x, y, { animT, seed });
    if (n.role === 'wache') { g.fillStyle = '#8a6a44'; g.fillRect(x + 13, y + 2, 2, 13); g.fillStyle = '#b8c0c8'; g.fillRect(x + 12, y, 4, 3); }
  } });
  if (CUT) for (const r of CUT.runners) { const ddx = r.tx - r.sx, ddy = r.ty - r.sy, dr = Math.abs(ddx) > Math.abs(ddy) ? (ddx > 0 ? 'right' : 'left') : ddy > 0 ? 'down' : 'up';
    actors.push({ y: r.y * T, d: () => drawChar(g, r.pal, dr, Math.floor(animT / 110) % 4, ox + r.x * T, oy + r.y * T, { walking: true, animT }) }); }
  for (const o of mobs) {
    const fade = o.vanish ? Math.max(0, o.vanish / (o.vanishMax || 400)) : 1;
    const k = o.mv ? o.mv.t : 1, fx = (o.mv ? o.mv.fx + (o.x - o.mv.fx) * k : o.x) * T, fy = (o.mv ? o.mv.fy + (o.y - o.mv.fy) * k : o.y) * T;
    const jit = o.state === 'twitch' ? (Math.floor(animT / 45) % 2 ? D.POSSESSED_LOOK.twitchPx : -D.POSSESSED_LOOK.twitchPx) : 0, fr = o.mv ? (k < 0.5 ? 1 : 2) : 0;
    actors.push({ y: fy, d: () => {
      g.save(); g.globalAlpha = fade; const Ek = D.ENEMIES[o.key];
      if (Ek.sprite === 'human') drawChar(g, SP.HIKERS[(o.idx || 0) % SP.HIKERS.length], o.dir, o.mv ? (k < 0.5 ? (o.x + o.y) % 2 ? 1 : 3 : 2) : 0, ox + fx + jit, oy + fy - (1 - fade) * 6, { possessed: true, walking: !!o.mv, animT, seed: o.idx || 0 });
      else { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(ox + fx + 3, oy + fy + 13, 12, 2); g.drawImage(SP.mobCanvas(Ek.sprite, o.dir, fr % 2, Ek.tint), Math.round(ox + fx - 2 + jit), Math.round(oy + fy - 1 - (1 - fade) * 6)); }
      if (o.vanish) { g.fillStyle = 'rgba(40,10,20,.5)'; for (let i = 0; i < 6; i++) g.fillRect(ox + fx + 2 + i * 2, oy + fy + 2 + ((animT / 40 + i * 5) % 12), 1, 2); }
      g.restore();
      if (o.state !== 'patrol') { g.fillStyle = D.POSSESSED_LOOK.glow; g.fillRect(ox + fx + 4 + jit, oy + fy - 1, 8, 3); if (o.state === 'twitch' && Math.floor(animT / 90) % 2) { g.fillStyle = D.POSSESSED_LOOK.glint; g.fillRect(ox + fx + 7, oy + fy - 6, 2, 4); g.fillRect(ox + fx + 7, oy + fy - 1, 2, 1); } }
    } });
  }
  s.party.slice(1).forEach((id, i) => {
    const to = P.trail[i], from = P.trail[i + 1] || to; if (!to) return;
    const fx = (P.mv ? from[0] + (to[0] - from[0]) * mt : to[0]) * T, fy = (P.mv ? from[1] + (to[1] - from[1]) * mt : to[1]) * T;
    const dir = to[0] > from[0] ? 'right' : to[0] < from[0] ? 'left' : to[1] < from[1] ? 'up' : to[1] > from[1] ? 'down' : P.dir;
    actors.push({ y: fy - 0.1, d: () => drawChar(g, charPal(id), dir, walk, ox + fx, oy + fy, { walking: !!P.mv, animT, seed: i + 1 }) });
  });
  actors.push({ y: ppy, d: () => {
    drawChar(g, charPal(s.party[0]), P.dir, walk, ox + ppx, oy + ppy, { walking: !!P.mv, animT, seed: 0 });
    drawHeld(g, ox + ppx, oy + ppy, animT);
    if (WL.ui && WL.ui.fishing) drawFishing(g, ox + ppx, oy + ppy, animT, WL.ui.fishing);
  } });
  actors.sort((a, b) => a.y - b.y).forEach((a) => a.d());
}
/* Gegenstand in der Hand: Licht (je Stufe eigene Form) oder ein ausgewähltes Essen/Werkzeug von der Hotbar */
function drawHeld(g, x, y, animT) {
  const s = S(), tc = torch(), hx = Math.round(x + (P.dir === 'left' ? 0 : 12)), hy = Math.round(y + 6), R = (c, a, b, w, h) => { g.fillStyle = c; g.fillRect(hx + a, hy + b, w, h); }, f = Math.sin(animT / 60) > 0 ? 1 : 0;
  if (tc.on) {
    if (tc.item === 'Kerze') { R('#f4efe0', 0, 0, 2, 4); R('#ffb84a', 0, -2 - f, 2, 2); R('#fff0a0', 0, -1, 1, 1); }
    else if (tc.item === 'Fackel') { R('#6a4a2a', 0, 0, 2, 7); R('#ff8a2a', -1, -3 - f, 4, 4); R('#ffd04a', 0, -2, 2, 2); }
    else if (tc.item === 'Öllampe') { R('#8a6a2a', -1, -2, 4, 1); R('#e6c35a', -1, -1, 4, 4); R('#fff0b0', 0, 0, 2, 2); R('#6a4a1a', -1, 3, 4, 1); }
    else if (tc.item === 'Starke Sturmlaterne') { R('#3a3a40', -2, -3, 6, 1); R('#c8d0d8', -2, -2, 6, 6); R('#fffbe0', -1, -1, 4, 4); R('#3a3a40', -2, 4, 6, 1); }
    else if (tc.item === 'Fette LED-Taschenlampe') { const dx = P.dir === 'left' ? -4 : P.dir === 'right' ? 3 : 0; R('#2a2a30', -1 + dx, 0, 5, 3); R('#eaf4ff', (P.dir === 'left' ? -2 : 4) + dx, 0, 1, 3); }
    return;
  }
  const n = s.held; if (!n || !s.inv[n]) return; const it = D.ITEMS[n];
  if (it.kind === 'food' || it.kind === 'meal' || it.kind === 'contraband') { R('#f4efe0', -1, 1, 5, 4); R(it.kind === 'meal' ? '#c97a3a' : it.kind === 'contraband' ? '#3aa0e0' : '#8a4a2a', 0, 0, 3, 3); }
  else if (n === 'Angel') { g.strokeStyle = '#6a4a2a'; g.beginPath(); g.moveTo(hx + 1, hy + 3); g.lineTo(hx + 9, hy - 8); g.stroke(); }
  else R('#c9a44a', 0, 0, 3, 3);
}
/* ---- Arbeits- und Handlungs-Loops der NPCs (mehrphasig): Holz hacken, im Topf rühren, am Amboss hämmern, beten, lesen, angeln */
function drawAct(g, n, x, y, animT, seed) {
  const R = (c, a, b, w, h) => { g.fillStyle = c; g.fillRect(Math.round(x + a), Math.round(y + b), w, h); };
  const line = (c, x0, y0, x1, y1, w = 1) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x + x0, y + y0); g.lineTo(x + x1, y + y1); g.stroke(); };
  const tool = (len, ang, headC, hx = 12, hy = 8) => { const ex = hx + Math.cos(ang) * len, ey = hy + Math.sin(ang) * len; line('#6a4a2a', hx, hy, ex, ey, 2); R(headC, ex - 2, ey - 2, 4, 3); return [ex, ey]; };
  if (n.act === 'chop' || n.act === 'hammer') { // Ausholen → Schlag (Rumpf sinkt 1 px) → Rückfedern; Späne bzw. Funken beim Treffer
    const per = n.act === 'chop' ? 1000 : 620, t = ((animT + seed * 131) % per) / per, strike = t > 0.5 && t < 0.62;
    const ang = t < 0.5 ? -0.4 - t * 3.4 : t < 0.62 ? -2.1 + (t - 0.5) / 0.12 * 2.6 : 0.5 - (t - 0.62) * 0.9;
    const side = n.dir === 'left' ? -1 : 1, bx = side > 0 ? 18 : -10;
    if (n.act === 'chop') { R('#5a3a1e', bx, 8, 10, 8); R('#c9a46a', bx, 6, 10, 3); R('#8a6a44', bx + 3, 7, 4, 1); }
    else { R('#2a2a30', bx, 10, 12, 4); R('#4a4a52', bx - 1, 8, 14, 3); R('#3a3a40', bx + 3, 14, 6, 2); if (Math.sin(animT / 300) > 0) R('#ff8a2a', bx + 4, 7, 4, 1); }
    drawChar(g, n.pal, n.dir, strike ? 2 : 0, x, y + (strike ? 1 : 0), { animT, seed });
    g.save(); if (side < 0) { g.translate(x * 2 + 16, 0); g.scale(-1, 1); }
    tool(n.act === 'chop' ? 10 : 8, ang, n.act === 'chop' ? '#b8c0c8' : '#5a5a62'); g.restore();
    if (t > 0.58 && t < 0.78) for (let i = 0; i < 4; i++) { const k = (t - 0.58) / 0.2; R(n.act === 'chop' ? '#d8b47a' : i % 2 ? '#ffd04a' : '#ff8a2a', bx + 4 + side * (i - 1.5) * 4 * k + 1, 5 - k * 6 + i, 1, 1); }
    return; }
  if (n.act === 'stir') { // großer Topf, Kelle kreist, Dampf steigt auf
    const a = animT / 260 + seed, px = 14, py = 10;
    drawChar(g, n.pal, n.dir, 0, x, y, { animT, seed, breath: Math.sin(a) > 0 });
    R('#2a2a30', px, py + 2, 12, 7); R('#4a4a52', px - 1, py, 14, 3); R('#c97a3a', px + 1, py + 1, 10, 1);
    const sx = px + 6 + Math.cos(a) * 3, sy = py + 1 + Math.sin(a) * 1.2; line('#8a6a44', 12, 9, sx, sy, 1.5);
    for (let i = 0; i < 3; i++) { const life = ((animT / 1500) + i / 3) % 1; g.fillStyle = `rgba(240,240,240,${0.45 * (1 - life)})`; g.fillRect(Math.round(x + px + 3 + i * 3 + Math.sin(life * 6 + i) * 2), Math.round(y + py - 3 - life * 14), 2, 2); }
    return; }
  if (n.act === 'pray') { // Stehen → Verbeugen (Ruku) → Niederwerfen (Sudschud) → Sitzen, ruhig im Kreis
    const t = ((animT + seed * 400) % 9000) / 9000, cv = SP.spriteCanvas(n.pal, 'up', 0, { breath: t < 0.3 && Math.floor(animT / 800) % 2 === 1 });
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(Math.round(x) + 2, Math.round(y) + 14, 12, 2); R('#5a7a5a', -1, 12, 18, 4); R('#c9a44a', 0, 13, 16, 1);
    if (t < 0.3) g.drawImage(cv, Math.round(x), Math.round(y) - 3);
    else if (t < 0.5) g.drawImage(cv, Math.round(x), Math.round(y) + 2, 16, 13);
    else if (t < 0.75) g.drawImage(cv, Math.round(x), Math.round(y) + 7, 16, 8);
    else g.drawImage(cv, Math.round(x), Math.round(y) + 3, 16, 12);
    return; }
  if (n.act === 'read') { // Buch in den Händen, alle paar Sekunden wird umgeblättert
    drawChar(g, n.pal, n.dir, 0, x, y, { animT, seed });
    const flip = ((animT + seed * 300) % 2600) / 2600; R('#5a2a1a', 3, 8, 10, 5); R('#f4efe0', 4, 8, 4, 4); R('#f4efe0', 8, 8, 4, 4); R('#8a8070', 5, 9, 2, 1); R('#8a8070', 9, 10, 2, 1);
    if (flip > 0.85) R('#ffffff', 4 + Math.round((flip - 0.85) / 0.15 * 7), 7, 1, 5);
    return; }
  if (n.act === 'fish') { // Wurf, Pose wippt, Ringe breiten sich aus; alle 8 s wird neu ausgeworfen
    const t = ((animT + seed * 500) % 8000) / 8000, cast = t > 0.88, rod = cast ? -1.2 - (t - 0.88) * 8 : -0.35;
    drawChar(g, n.pal, n.dir, 0, x, y, { animT, seed });
    const [tx, ty] = tool(12, Math.PI / 2 + rod * -0.3 + (cast ? 0 : 0.1), '#6a4a2a', 12, 9), bob = Math.sin(animT / 380) > 0.3 ? 1 : 0, fx = 14, fy = 30 + bob;
    if (!cast) { g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x + tx, y + ty); g.quadraticCurveTo(x + tx + 2, y + fy - 6, x + fx, y + fy); g.stroke();
      R('#e8e8e0', fx - 1, fy - 2, 3, 2); R('#d0302a', fx - 1, fy, 3, 1);
      for (let i = 0; i < 2; i++) { const life = ((animT / 1600) + i * 0.5) % 1, r = 2 + life * 7; g.strokeStyle = `rgba(200,230,255,${0.6 * (1 - life)})`; g.beginPath(); g.ellipse(x + fx, y + fy + 1, r, r * 0.4, 0, 0, 7); g.stroke(); } }
    return; }
  drawChar(g, n.pal, n.dir, 0, x, y, { animT, seed });
}
/* Angel-Minispiel auf der Karte: Rute, Schnur, Pose mit Spritzer und Ringen, Denkblase „. → .. → …“ und „!“ */
function drawFishing(g, x, y, animT, F) {
  const [dx, dy] = U.DIRS[P.dir], hx = x + 8 + dx * 6, hy = y + 6 + dy * 4, bx = x + 8 + F.bx * T, by = y + 8 + F.by * T;
  const R = (c, a, b, w, h) => { g.fillStyle = c; g.fillRect(Math.round(a), Math.round(b), w, h); };
  const cast = F.phase === 'cast' ? Math.min(1, F.t / 600) : 1, tipX = hx + dx * 10 - (F.phase === 'cast' ? (1 - cast) * 8 * dx : 0), tipY = hy - 12 + (F.phase === 'reel' ? Math.sin(animT / 60) * 2 : 0);
  g.strokeStyle = '#6a4a2a'; g.lineWidth = 2; g.beginPath(); g.moveTo(hx, hy); g.lineTo(tipX, tipY); g.stroke();
  const px = tipX + (bx - tipX) * cast, py = tipY + (by - tipY) * cast - Math.sin(cast * Math.PI) * 16 + (F.phase === 'bite' ? 3 : F.phase === 'wait' && Math.sin(animT / 400) > 0.5 ? 1 : 0);
  g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1; g.beginPath(); g.moveTo(tipX, tipY); g.quadraticCurveTo((tipX + px) / 2, Math.max(tipY, py) + 6, px, py); g.stroke();
  R('#f4f4ec', px - 1, py - 2, 3, 2); R('#d0302a', px - 1, py, 3, 2);
  if (cast >= 1) for (let i = 0; i < 2; i++) { const life = ((animT / (F.phase === 'bite' ? 400 : 1300)) + i * 0.5) % 1, r = 2 + life * 8; g.strokeStyle = `rgba(210,235,255,${0.7 * (1 - life)})`; g.beginPath(); g.ellipse(px, py + 2, r, r * 0.4, 0, 0, 7); g.stroke(); }
  if (F.phase === 'cast' && F.t > 520 && F.t < 900) for (let i = 0; i < 6; i++) R('#e0f0ff', bx + Math.cos(i) * (F.t - 520) / 25, by - Math.abs(Math.sin(i * 2)) * (F.t - 520) / 30, 1, 1);
  if (F.phase === 'wait' || F.phase === 'bite') { const txt = F.phase === 'bite' ? '!' : ['.', '..', '...'][Math.floor(F.t / 600) % 3];
    R('#141118', x + 1, y - 16, 16, 10); R('#f4f0e6', x + 2, y - 15, 14, 8); R('#f4f0e6', x + 6, y - 7, 3, 2);
    g.fillStyle = F.phase === 'bite' ? '#d0302a' : '#141118'; g.font = 'bold 8px monospace'; g.textAlign = 'center'; g.fillText(txt, x + 9, y - 9); g.textAlign = 'left'; }
}
function depth() { const z = curMap ? WL.map.zoneAt(curMap, P.x, P.y).section : null; return z ? z.depth || 0 : 0; }
function lights() { // Lichtquellen in Kartenpixeln für map.renderDarkness
  const s = S(), { ppx, ppy } = playerPixel(), L = [], tc = torch(), m = curMap;
  const evDark = m.id === 'camp' && ['flee', 'running', 'outside1'].includes(s.flags.ev1);
  if (tc.on) { const Ld = lightDef(tc.item); L.push({ x: ppx + 8, y: ppy + 8, r: Ld.radius, flicker: !Ld.steady, crisp: Ld.tier >= 5 }); }
  else if (m.dark) L.push({ x: ppx + 8, y: ppy + 8, r: m.theme === 'bunker' ? 22 : m.theme === 'cave' ? D.DARKNESS.noLightRadius[depth()] : 18, hard: true });
  else L.push({ x: ppx + 8, y: ppy + 8, r: evDark ? 44 : 64 + (s.party.length - 1) * 8 });
  if (m.id === 'camp' && U.fireLit(s)) L.push({ x: (m.fire.x + 1.5) * T, y: (m.fire.y + 1.5) * T, r: 100, flicker: true });
  if (m.sconces) for (const c of m.sconces) L.push({ x: c.x * T + 8, y: c.y * T + 6, r: 34, flicker: true });
  if (m.crystals) for (const c of m.crystals) L.push({ x: c.x * T + 8, y: c.y * T + 8, r: 14 + 4 * Math.sin(clockMs / 480 + c.x * 1.7 + c.y) });
  return L;
}

WL.ent = {
  P, get map() { return curMap; }, get npcs() { return npcs; }, get mobs() { return mobs; }, get cut() { return CUT; },
  enterMap, refreshNpcs, setExtra, npcsFor, keyDown, keyUp, padDown, padUp, clearInput, heldVec, update, interact, draw, lights, depth, playerPixel,
  startCutscene, nap, bag, talkHermit, torchToggle, torchInfo, roleOf, setRole, morningReport, nightSpawnMult, cookBonus, gatherList, facing, blockedAt,
  spawnMobs, spawnNear, clearMobs: () => { mobs = []; }, despawnAll, engage, charPal, friendsOf, bestLight, inGrace, drawHeld,
};
})(typeof window !== 'undefined' ? window : globalThis);
