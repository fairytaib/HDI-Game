/* =====================================================================
   js/world/maps.js — WELT · V8.6
   Kartenaufbau (Kacheln, Objekte, Warps), Kollision, Dungeon-Zustand,
   Ortsnamen und Kamera. Gezeichnet wird alles in js/graphics/sprites.js.

   Karten: camp (42×46) · Innenräume · forest_1 (Nordwald, Eremit) · clearing
           cave_1 (Höhle 1, drei Tiefen) · forest_2 (Waldstück 2) · tree (hohler Baum) · bunker
   Kacheln: . , " Gras · = Weg · T Baum · F hoher Randbaum · ~ Wasser · e Erde · S Beach-Sand
            g f Blumenlichtung · # Höhlenwand · _ Höhlenboden · R Wurzelwand · w Wurzelboden
            B b Bunker · W Innenwand · C k q z n Z Böden · D Tür
   ===================================================================== */
(function (G) {
'use strict';
const CR = G.CampRPG, D = CR.data, WL = CR; CR.hooks = CR.hooks || {};
const T = CR.config.ART_TILE;

/* ---------------------------------------------------------------- util */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hash = (x, y, s = 0) => { let h = (x * 374761393 + y * 668265263 + s * 2246822519) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function seeded(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const minutes = (S) => (S && S.clock != null ? S.clock : 12 * 60);
const isNight = (S) => { const m = minutes(S); return m >= D.TIME.nightStart || m < D.TIME.dayStart; };
function nightFactor(S) {
  const m = minutes(S), Tm = D.TIME;
  if (m >= Tm.nightStart || m < Tm.dawn) return 1;
  if (m >= Tm.dusk) return (m - Tm.dusk) / (Tm.nightStart - Tm.dusk);
  if (m < Tm.dayStart) return 1 - (m - Tm.dawn) / (Tm.dayStart - Tm.dawn);
  return 0;
}
const fmtClock = (S) => { const m = Math.floor(minutes(S)) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const PH = { event: ['flee', 'running', 'outside1', 'ko', 'inside', 'chosen'], flow: ['gather', 'cook', 'clearing', 'expedition'] };
const eventOn = (S) => !!S && PH.event.includes(S.flags.ev1);
const flowOn = (S) => !!S && PH.flow.includes(S.flags.ev1);
const logsFallen = (S) => flowOn(S) || (S && S.flags.ev1 === 'done');
const fireLit = (S) => isNight(S) && !['armed', 'flee', 'running', 'outside1'].includes(S.flags.ev1);
WL.util = { T, clamp, hash, seeded, esc, DIRS, isNight, nightFactor, minutes, fmtClock, eventOn, flowOn, logsFallen, fireLit };

/* -------------------------------------------------------------- tiles */
const SOLID = new Set(['T', 'F', '~', 'r', '#', 'W', 'B', 'R', 'x']);
const grid = (w, h, ch) => Array.from({ length: h }, () => Array(w).fill(ch));
const fromStrings = (rows) => rows.map((r) => [...r]);
function carve(t, x0, y0, x1, y1, ch, wide = 1) { // L-förmiger Gang
  const set = (x, y) => { for (let i = 0; i < wide; i++) for (let j = 0; j < wide; j++) if (t[y + j] && t[y + j][x + i] !== undefined && t[y + j][x + i] !== '~') t[y + j][x + i] = ch; };
  let x = x0, y = y0; while (x !== x1) { set(x, y); x += Math.sign(x1 - x); } while (y !== y1) { set(x, y); y += Math.sign(y1 - y); } set(x, y);
}
const fill = (t, x0, y0, x1, y1, f) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (t[y] && t[y][x] !== undefined) t[y][x] = typeof f === 'function' ? f(x, y) : f; };
const disc = (t, cx, cy, r, f) => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + 1 && t[cy + y] && t[cy + y][cx + x] !== undefined) t[cy + y][cx + x] = f(cx + x, cy + y); };
function reachable(m, sx, sy, extraSolid) {
  const seen = new Set([sx + ',' + sy]), q = [[sx, sy]];
  while (q.length) { const [x, y] = q.pop();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy, k = nx + ',' + ny;
      if (seen.has(k) || nx < 0 || ny < 0 || nx >= m.w || ny >= m.h) continue;
      const door = m.warps.some((w) => w.x === nx && w.y === ny);
      if (!door && (SOLID.has(m.t[ny][nx]) || objAt(m, nx, ny) || (extraSolid && extraSolid(nx, ny)))) continue;
      seen.add(k); q.push([nx, ny]); } }
  return seen;
}

const MAPS = {};
/* ---------------------------------------------------------------- LAGER (42 × 46)
   Links: 7 kleine weiße Teilnehmer-Zelte (Tür rechts) · oben: Moschee-, Küchen-Zelt, Sanitärhaus (Holz) · Mitte: Platz mit Aufgabentafel
   Betreuer-Zelte · Schmiede-Zelt mit Luke · rechts: Momos Auto hochkant · Lagerfeuer · unten: Beachvolleyball im Gras, See (2/3 Breite) mit Erd-Ufern */
const CAMP = { w: 42, h: 46, name: 'Sommerzeltlager' };
const TENT = { w: 3, h: 3, count: 7, x: 3, y0: 4, step: 4, messy: [1, 4, 6] };
const TENT_POS = Array.from({ length: TENT.count }, (_, i) => [TENT.x, TENT.y0 + i * TENT.step]);
const HUTS = [['hut1', 10, 20, 'Betreuer-Zelt (Leitung)'], ['hut2', 14, 20, 'Sanitätszelt'], ['hut3', 10, 25, 'Dein Betreuer-Zelt'], ['hut4', 14, 25, 'Tareks Zelt']];
const HATCH = [31, 21];
const COURT = { x0: 18, y0: 32, x1: 27, y1: 36, netX: 22 };
const FIRE = { x: 32, y: 25 };
const LAKE = { x0: 7, x1: 34, y0: 39 };
const BUILDINGS = {
  mosque:   { name: 'Moschee-Zelt', x: 10, y: 4, w: 5, h: 4, inner: [11, 11] },
  kitchen:  { name: 'Küchenzelt', x: 24, y: 4, w: 6, h: 4, inner: [16, 11] },
  sanitary: { name: 'Sanitärhaus', x: 33, y: 2, w: 5, h: 7, inner: [9, 13] },   // einziges Holzgebäude, innen 9 × 13
  forge:    { name: 'Schmiede-Zelt', x: 27, y: 20, w: 4, h: 3, inner: [13, 9] },
};
function buildCamp() {
  const { w, h } = CAMP, t = grid(w, h, '.'), rnd = seeded(7);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const r = rnd(); t[y][x] = r < 0.14 ? ',' : r < 0.19 ? '"' : '.'; }
  // hohe Randbäume (2 Reihen), unten der See mit Erd-Ufern — kein Sand am Wasser
  for (let y = 0; y < h; y++) for (const x of [0, 1, w - 2, w - 1]) t[y][x] = 'F';
  for (let x = 0; x < w; x++) { t[0][x] = 'F'; t[1][x] = 'F'; }
  for (let y = LAKE.y0; y < h; y++) for (let x = 2; x < w - 2; x++) t[y][x] = x >= LAKE.x0 && x <= LAKE.x1 ? '~' : 'e';
  for (let x = 2; x < w - 2; x++) if (x < LAKE.x0 || x > LAKE.x1) t[LAKE.y0 - 1][x] = 'e';
  // Ausgänge und Wege
  t[0][20] = t[0][21] = t[1][20] = t[1][21] = '=';                          // Nord → Wald
  carve(t, 0, 3, 7, 3, '=');                                                 // West → Lichtung
  carve(t, 20, 0, 20, 31, '=', 2);                                           // Hauptachse
  carve(t, 7, 3, 7, 34, '=');                                                // Zeltweg (Türen der Teilnehmer-Zelte zeigen nach rechts)
  carve(t, 7, 8, 32, 8, '='); carve(t, 32, 8, 32, 9, '='); carve(t, 32, 9, 39, 9, '=');
  fill(t, 15, 10, 25, 17, '=');                                              // Platz
  carve(t, 7, 18, 37, 18, '='); carve(t, 7, 23, 17, 23, '='); carve(t, 7, 28, 17, 28, '=');
  carve(t, 7, 30, 34, 30, '='); carve(t, 33, 18, 33, 30, '=');
  for (let y = COURT.y0; y <= COURT.y1; y++) for (let x = COURT.x0; x <= COURT.x1; x++) t[y][x] = 'S'; // Sand nur im Volleyballfeld
  const B = BUILDINGS, objs = [
    { k: 'court', x: COURT.x0, y: COURT.y0, w: COURT.x1 - COURT.x0 + 1, h: COURT.y1 - COURT.y0 + 1, deco: true },
    { k: 'vnet', x: COURT.netX, y: COURT.y0 - 1, w: 1, h: COURT.y1 - COURT.y0 + 3 },
    { k: 'ballbag', id: 'ballbag', x: COURT.x1 + 1, y: COURT.y1, w: 1, h: 1 },
    { k: 'mtent', b: 'mosque', x: B.mosque.x, y: B.mosque.y, w: B.mosque.w, h: B.mosque.h, door: [12, 7], out: [12, 8], inner: 'mosque', gate: 'mosqueIn' },
    { k: 'ktent', b: 'kitchen', x: B.kitchen.x, y: B.kitchen.y, w: B.kitchen.w, h: B.kitchen.h, door: [26, 7], out: [26, 8], inner: 'kitchen' },
    { k: 'sanitary', b: 'sanitary', x: B.sanitary.x, y: B.sanitary.y, w: B.sanitary.w, h: B.sanitary.h, door: [35, 8], out: [35, 9], inner: 'sanitary' },
    { k: 'ftent', b: 'forge', x: B.forge.x, y: B.forge.y, w: B.forge.w, h: B.forge.h, door: [28, 22], out: [28, 23], inner: 'forge' },
    ...HUTS.map(([id, x, y]) => ({ k: 'ctent', b: id, x, y, w: 3, h: 3, door: [x + 1, y + 2], out: [x + 1, y + 3], inner: id, gate: id === 'hut4' ? 'hutLocked' : null })),
    ...TENT_POS.map(([x, y], i) => ({ k: 'wtent', n: i, x, y, w: TENT.w, h: TENT.h, door: [x + 2, y + 1], out: [x + 3, y + 1], inner: 'tent' + i })),
    { k: 'car', x: 37, y: 13, w: 2, h: 4 },                                  // Momos Auto hochkant: Haube oben, offener Kofferraum unten
    { k: 'bin', id: 'bin', x: 30, y: 7, w: 1, h: 1 },
    { k: 'board', x: 17, y: 11, w: 2, h: 1 },                                // schwarze Aufgabentafel (2 × 4 Aufgaben)
    { k: 'fire', x: FIRE.x, y: FIRE.y, w: 3, h: 3 }, { k: 'bench', x: 31, y: 24, w: 5, h: 1 }, { k: 'bench', x: 31, y: 28, w: 5, h: 1 },
    { k: 'benchv', x: 30, y: 25, w: 1, h: 3 }, { k: 'benchv', x: 36, y: 25, w: 1, h: 3 },
    { k: 'reeds', id: 'reeds', x: 8, y: LAKE.y0 - 1, w: 2, h: 1 },
  ];
  const warps = [{ x: 20, y: 0, to: 'forest_1', tx: 17, ty: 26, dir: 'up', gate: 'forest' }, { x: 21, y: 0, to: 'forest_1', tx: 18, ty: 26, dir: 'up', gate: 'forest' },
    { x: HATCH[0], y: HATCH[1], to: 'bunker', tx: 3, ty: 11, dir: 'up', gate: 'bunker', when: 'revealed' },
    { x: 0, y: 3, to: 'clearing', tx: 18, ty: 7, dir: 'left' }];
  return { id: 'camp', name: CAMP.name, w, h, t, objs, theme: 'camp', warps, court: COURT, hatch: HATCH, fire: FIRE,
    qspots: [{ id: 'netpost', x: COURT.netX - 1, y: COURT.y0 + 2, art: 'net' },
      { id: 'vball1', x: 9, y: 33, art: 'ball' }, { id: 'vball2', x: 36, y: 11, art: 'ball' }, { id: 'vball3', x: 38, y: 36, art: 'ball' },
      { id: 'lost1', x: 8, y: 36, art: 'plush' }, { id: 'lost2', x: 24, y: 25, art: 'lamp' }, { id: 'lost3', x: 36, y: 30, art: 'cap' }],
    zones: [{ id: 'plaza', name: 'Platz & Aufgabentafel', x: 15, y: 10, w: 11, h: 8 }, { id: 'tents', name: 'Teilnehmer-Zelte', x: 2, y: 3, w: 6, h: 30 },
      { id: 'huts', name: 'Betreuer-Zelte', x: 9, y: 19, w: 9, h: 11 }, { id: 'kitchen', name: 'Küchenzelt', x: 23, y: 3, w: 9, h: 6 },
      { id: 'mosque', name: 'Moschee-Zelt', x: 9, y: 3, w: 7, h: 6 }, { id: 'sanitary', name: 'Sanitärhaus', x: 32, y: 2, w: 8, h: 8 },
      { id: 'momo', name: 'Momos Auto', x: 34, y: 11, w: 6, h: 7 }, { id: 'forge', name: 'Schmiede-Zelt', x: 26, y: 19, w: 6, h: 5 },
      { id: 'campfire', name: 'Lagerfeuer', x: 29, y: 23, w: 9, h: 7 }, { id: 'court', name: 'Beachvolleyballfeld', x: 17, y: 31, w: 13, h: 7 },
      { id: 'lake', name: 'Seeufer', x: 2, y: 37, w: 38, h: 9 }] };
}

/* ---- Innenräume: Tür unten mittig ---- */
function room(id, name, w, h, floor, theme, objs, out, extra = {}) {
  const t = grid(w, h, floor);
  for (let x = 0; x < w; x++) { t[0][x] = 'W'; t[h - 1][x] = 'W'; } for (let y = 0; y < h; y++) { t[y][0] = 'W'; t[y][w - 1] = 'W'; }
  const dx = Math.floor(w / 2); t[h - 1][dx] = 'D';
  return { id, name, w, h, t, theme, interior: true, objs, qspots: extra.qspots || [], entry: { x: dx, y: h - 2 },
    warps: [{ x: dx, y: h - 1, to: 'camp', tx: out[0], ty: out[1], dir: 'down', gate: extra.gate || null }] };
}
function buildInteriors(camp) {
  const L = [], out = (inner) => camp.objs.find((o) => o.inner === inner).out, B = BUILDINGS;
  { const [w, h] = B.mosque.inner; // kompaktes Zelt außen, innen 11 × 11
    L.push(room('mosque', B.mosque.name, w, h, 'C', 'mosque', [
      { k: 'rug', x: 1, y: 7, w: 3, h: 3, deco: true }, { k: 'mihrab', x: 4, y: 0, w: 2, h: 1, deco: true },
      { k: 'shelf', x: 1, y: 1, w: 2, h: 1 }, { k: 'shelf', x: 8, y: 1, w: 2, h: 1 }, { k: 'lectern', x: 8, y: 3, w: 1, h: 1 },
      { k: 'mats', x: 1, y: 8, w: 2, h: 2 }, { k: 'basin', id: 'basin', x: 7, y: 8, w: 2, h: 1 }, { k: 'closet', id: 'closet_mosque', x: 9, y: 6, w: 1, h: 2 }],
    out('mosque'), { qspots: [{ id: 'dust1', x: 3, y: 5 }, { id: 'dust2', x: 7, y: 6 }, { id: 'dust3', x: 4, y: 8 }], gate: 'mosqueOut' })); }
  { const [w, h] = B.kitchen.inner;
    L.push(room('kitchen', B.kitchen.name, w, h, 'k', 'kitchen', [
      { k: 'stove', id: 'stove', x: 1, y: 1, w: 3, h: 1 }, { k: 'stove', x: 4, y: 1, w: 2, h: 1 }, { k: 'counter', x: 6, y: 1, w: 4, h: 1 }, { k: 'pantry', id: 'pantry', x: 11, y: 1, w: 4, h: 1 },
      { k: 'pantry', x: 1, y: 3, w: 1, h: 3 }, { k: 'dtable', x: 3, y: 5, w: 4, h: 2 }, { k: 'dtable', x: 9, y: 5, w: 4, h: 2 },
      { k: 'dtable', x: 3, y: 8, w: 4, h: 1 }, { k: 'dtable', x: 10, y: 8, w: 4, h: 1 }, { k: 'barrel', x: 14, y: 7, w: 1, h: 1 }, { k: 'barrel', x: 14, y: 8, w: 1, h: 1 }], out('kitchen'))); }
  { const [w, h] = B.forge.inner;
    L.push(room('forge', B.forge.name, w, h, 'q', 'forge', [
      { k: 'furnace', x: 1, y: 1, w: 3, h: 2 }, { k: 'anvil', x: 5, y: 2, w: 2, h: 1 }, { k: 'anvil', x: 8, y: 2, w: 2, h: 1 }, { k: 'trough', x: 10, y: 1, w: 2, h: 1 },
      { k: 'rack', x: 1, y: 4, w: 1, h: 3 }, { k: 'rack', x: 11, y: 4, w: 1, h: 3 }, { k: 'chest', x: 9, y: 6, w: 2, h: 1 }, { k: 'crate', id: 'netbox', x: 2, y: 6, w: 1, h: 1 }, { k: 'crate', x: 3, y: 6, w: 1, h: 1 }], out('forge'))); }
  { const [w, h] = B.sanitary.inner; // senkrechter Gang 9 × 13, dunkles Königs-/Schieferblau
    L.push(room('sanitary', B.sanitary.name, w, h, 'Z', 'sanblue', [
      { k: 'closet', id: 'closet_san', x: 1, y: 1, w: 2, h: 1, blue: true }, { k: 'sink', x: 6, y: 1, w: 1, h: 1 }, { k: 'sink', x: 7, y: 1, w: 1, h: 1 },
      ...[3, 5, 7, 9].map((y) => ({ k: 'shower', x: 1, y, w: 2, h: 2 })),
      ...[2, 4, 6, 8, 10].map((y, i) => ({ k: 'stall', id: 't' + (i + 1), x: 6, y, w: 2, h: 2 }))], out('sanitary'))); }
  { const hut = (id, name, objs) => L.push(room(id, name, 9, 7, 'n', 'ctent', objs, out(id)));
    hut('hut1', HUTS[0][3], [{ k: 'desk', x: 2, y: 1, w: 3, h: 1 }, { k: 'shelf', x: 6, y: 1, w: 2, h: 1 }, { k: 'map', x: 1, y: 3, w: 1, h: 2 }, { k: 'cot', x: 6, y: 3, w: 1, h: 2 }]);
    hut('hut2', HUTS[1][3], [{ k: 'cot', x: 1, y: 1, w: 1, h: 2 }, { k: 'cot', x: 3, y: 1, w: 1, h: 2 }, { k: 'cot', x: 5, y: 1, w: 1, h: 2 }, { k: 'medshelf', x: 7, y: 1, w: 1, h: 2 }, { k: 'lostbox', x: 7, y: 4, w: 1, h: 1 }]);
    hut('hut3', HUTS[2][3], [{ k: 'bed', id: 'ownbed', x: 1, y: 1, w: 1, h: 2, own: true }, { k: 'pack', x: 3, y: 1, w: 1, h: 1, c: '#3a6a9a' }, { k: 'desk', x: 5, y: 1, w: 2, h: 1 }, { k: 'shelf', x: 7, y: 3, w: 1, h: 1 }]);
    hut('hut4', HUTS[3][3], [{ k: 'bed', x: 1, y: 1, w: 1, h: 2 }, { k: 'notes', id: 'tarek_notes', x: 4, y: 1, w: 2, h: 1 }, { k: 'crate', x: 7, y: 1, w: 1, h: 1 }, { k: 'crate', x: 7, y: 2, w: 1, h: 1 }, { k: 'mark', x: 3, y: 4, w: 1, h: 1, deco: true }]); }
  TENT_POS.forEach((_, i) => { // 3 × 3 außen → 7 × 6 innen; ein Kind pro Zelt
    const messIdx = TENT.messy.indexOf(i), mess = messIdx >= 0 ? 'mess' + (messIdx + 1) : null, cols = ['#3a6a9a', '#8a3a3a', '#3a7a4a', '#8a6a2a', '#5a3a7a', '#2a6a6a', '#6a6a6a'];
    const objs = [1, 2, 5].map((x, j) => ({ k: 'bag', x, y: 1, w: 1, h: 2, c: cols[(i + j * 3) % cols.length] }));
    objs.push({ k: 'pack', x: 3, y: 1, w: 1, h: 1, c: ['#c9573a', '#3a8ac9', '#5a8a3a'][i % 3] });
    if (mess) objs.push({ k: 'mess', id: mess, x: 4, y: 3, w: 2, h: 1 }); else objs.push({ k: 'pack', x: 4, y: 1, w: 1, h: 1, c: ['#e6c35a', '#7a5a9a', '#c94a6a'][i % 3] });
    L.push(room('tent' + i, `Teilnehmer-Zelt ${i + 1}`, 7, 6, 'n', 'tent', objs, out('tent' + i)));
  });
  return L;
}

/* ---------------------------------------------------------------- NORDWALD forest_1 (36 × 28, halb so groß, lichter)
   Eremit sitzt an einem großen Baum auf der Blumenlichtung (Schutzzone) · Höhleneingang ebenerdig im Boden (Nordwesten) · Wurzelwall im Osten → Waldstück 2 */
const GLADE = { id: 'flowerglade', name: 'Blumenlichtung', x: 12, y: 1, w: 12, h: 9,
  palette: { grass: '#8fd86a', grass2: '#a6e47c', flowers: ['#ff6fa8', '#ffd84a', '#7ac8ff', '#ffffff', '#c58bff', '#ff8a4a'] } };
function buildForest1() {
  const w = 36, h = 28, t = grid(w, h, 'F'), rnd = seeded(42);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const r = rnd(); t[y][x] = r < 0.25 ? 'T' : r < 0.4 ? ',' : r < 0.42 ? 'r' : '.'; }
  const pts = [[17, 27], [17, 18], [6, 13], [5, 7], [6, 13], [17, 18], [17, 9], [17, 18], [33, 14], [35, 14]];
  for (let i = 0; i < pts.length - 1; i++) carve(t, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], '.', 2);
  for (const [cx, cy, r] of [[17, 18, 3], [6, 13, 2], [27, 15, 2], [9, 21, 2]]) disc(t, cx, cy, r, (x, y) => (hash(x, y) < 0.2 ? '"' : '.'));
  for (let y = GLADE.y; y < GLADE.y + GLADE.h; y++) for (let x = GLADE.x; x < GLADE.x + GLADE.w; x++) { const dx = (x - (GLADE.x + GLADE.w / 2 - 0.5)) / (GLADE.w / 2), dy = (y - (GLADE.y + GLADE.h / 2 - 0.5)) / (GLADE.h / 2);
    if (dx * dx + dy * dy <= 1.15) t[y][x] = hash(x, y, 5) < 0.42 ? 'f' : 'g'; }
  fill(t, 3, 5, 8, 8, '.');
  t[27][17] = t[27][18] = '.'; t[14][35] = t[15][35] = '.'; t[14][34] = t[15][34] = '.';
  const kinds = ['Waldkräuter', 'Beeren', 'Waldpilze'], spots = [];
  [[15, 23], [20, 22], [13, 18], [22, 17], [8, 12], [4, 14], [10, 20], [26, 15], [29, 13], [21, 12], [14, 14], [24, 20]].forEach(([x, y], i) => { t[y][x] = '.'; spots.push({ x, y, item: kinds[i % 3] }); });
  const m = { id: 'forest_1', name: 'Nordwald', w, h, t, theme: 'forest', spots, safe: [{ id: GLADE.id, x: GLADE.x, y: GLADE.y, w: GLADE.w, h: GLADE.h }],
    objs: [{ k: 'cavehole', x: 4, y: 5, w: 3, h: 2, door: [5, 6] }, { k: 'bigtree', x: 16, y: 2, w: 3, h: 3 }],
    dyn: [{ k: 'roots', x: 34, y: 13, w: 2, h: 3, lockedUntil: 'forest_2' }],
    warps: [{ x: 17, y: 27, to: 'camp', tx: 20, ty: 1, dir: 'down' }, { x: 18, y: 27, to: 'camp', tx: 21, ty: 1, dir: 'down' },
      { x: 5, y: 6, to: 'cave_1', tx: 3, ty: 32, dir: 'up', gate: 'cave' },
      { x: 35, y: 14, to: 'forest_2', tx: 1, ty: 15, dir: 'right', when: 'open:forest_2' }, { x: 35, y: 15, to: 'forest_2', tx: 1, ty: 16, dir: 'right', when: 'open:forest_2' }],
    spawns: [[17, 22, 'forest_edge'], [12, 24, 'forest_edge'], [8, 13, 'forest_mid'], [26, 15, 'forest_mid'], [10, 19, 'forest_mid'], [30, 14, 'forest_deep'], [24, 9, 'forest_deep']] };
  let seen = reachable(m, 17, 26); for (const s of spots) if (!seen.has(s.x + ',' + s.y)) { carve(t, s.x, s.y, 17, 18, '.'); seen = reachable(m, 17, 26); }
  return m;
}

/* ---------------------------------------------------------------- WESTLICHE LICHTUNG */
function buildClearing() {
  const w = 20, h = 14, t = grid(w, h, '.'), rnd = seeded(23);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const r = rnd(); t[y][x] = r < 0.15 ? ',' : r < 0.2 ? '"' : '.'; }
  for (let x = 0; x < w; x++) { t[0][x] = 'F'; t[h - 1][x] = 'F'; if (rnd() < 0.5) t[1][x] = 'T'; if (rnd() < 0.5) t[h - 2][x] = 'T'; }
  for (let y = 0; y < h; y++) { t[y][0] = 'F'; t[y][w - 1] = 'F'; if (rnd() < 0.5) t[y][1] = 'T'; }
  for (const [x, y] of [[3, 3], [4, 11], [17, 11], [2, 6], [13, 2]]) t[y][x] = 'T';
  carve(t, 12, 7, 19, 7, '=');
  return { id: 'clearing', name: 'Westliche Lichtung', w, h, t, theme: 'forest', objs: [{ k: 'spring', id: 'spring', x: 15, y: 11, w: 2, h: 1 }, { k: 'block', x: 8, y: 7, w: 1, h: 1 }],
    logs: [{ id: 'l1', x: 4, y: 8 }, { id: 'l2', x: 9, y: 4 }, { id: 'l3', x: 11, y: 10 }], stump: { x: 6, y: 5 }, pile: { x: 15, y: 3 },
    warps: [{ x: 19, y: 7, to: 'camp', tx: 1, ty: 3, dir: 'right' }] };
}

/* ---------------------------------------------------------------- HÖHLE 1 cave_1 (40 × 34)
   Drei Tiefen von links nach rechts, jede dunkler · am Ende die Kammer mit dem Höhlenwächter und der Rätseltafel
   Lösung der Tafel → Einsturz → Spalt nach Waldstück 2 · Gitter-Abkürzung (Bolzenschneider) */
function maze(t, x0, y0, x1, y1, rnd, start) {
  const key = (x, y) => x + ',' + y, seen = new Set(), st = [start]; seen.add(key(...start)); t[start[1]][start[0]] = '_';
  while (st.length) {
    const [cx, cy] = st[st.length - 1], nb = [[2, 0], [-2, 0], [0, 2], [0, -2]].map(([dx, dy]) => [cx + dx, cy + dy]).filter(([x, y]) => x >= x0 && x <= x1 && y >= y0 && y <= y1 && !seen.has(key(x, y)));
    if (!nb.length) { st.pop(); continue; }
    const [nx, ny] = nb[(rnd() * nb.length) | 0]; t[(cy + ny) / 2][(cx + nx) / 2] = '_'; t[ny][nx] = '_'; seen.add(key(nx, ny)); st.push([nx, ny]);
  }
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if ((x + y) % 2 === 1 && t[y][x] === '#' && rnd() < 0.08) { const hor = x % 2 === 0; if ((hor && t[y][x - 1] === '_' && t[y][x + 1] === '_') || (!hor && t[y - 1][x] === '_' && t[y + 1][x] === '_')) t[y][x] = '_'; }
  const dead = []; for (let y = y0; y <= y1; y += 2) for (let x = x0; x <= x1; x += 2) { const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => t[y + dy][x + dx] === '_').length; if (n === 1) dead.push([x, y]); }
  return dead;
}
function buildCave1() {
  const w = 40, h = 34, t = grid(w, h, '#'), rnd = seeded(1405);
  const d1 = maze(t, 1, 7, 13, 31, rnd, [3, 31]), d2 = maze(t, 15, 1, 27, 31, rnd, [15, 31]), d3 = maze(t, 29, 7, 37, 31, rnd, [29, 31]);
  t[32][3] = '_'; t[33][3] = 'D';                                    // Eingang (vom Nordwald)
  t[31][14] = '_';                                                   // Tiefe 1 → 2
  t[1][28] = '_'; fill(t, 29, 1, 37, 5, '_');                         // Tiefe 2 → Kammer des Wächters (oben rechts)
  t[6][33] = '_';                                                    // Kammer ↔ Tiefe 3
  t[19][28] = '_';                                                   // Gitter-Abkürzung Tiefe 2 ↔ 3 (dynamisch gesperrt)
  t[2][38] = '_';                                                    // Einsturz-Spalt nach Waldstück 2 (dynamisch gesperrt)
  const used = [[3, 31], [33, 3], [34, 2], [15, 31], [29, 31]];
  const pick = (list) => { const c = list.filter(([x, y]) => !used.some(([ax, ay]) => Math.abs(ax - x) + Math.abs(ay - y) < 4)); const p = c.length ? c[(rnd() * c.length) | 0] : list[0]; used.push(p); return p; };
  const c1 = pick(d1), v1 = pick(d1), c2 = pick(d2), v2 = pick(d2), c3 = pick(d3), bear = pick(d2);
  const spawnIn = (x0, y0, x1, y1, n, zone) => { const out = []; for (let i = 0; i < 400 && out.length < n; i++) { const x = x0 + 2 * ((rnd() * ((x1 - x0) / 2 + 1)) | 0), y = y0 + 2 * ((rnd() * ((y1 - y0) / 2 + 1)) | 0);
    if (t[y][x] === '_' && !used.some(([ux, uy]) => Math.abs(ux - x) + Math.abs(uy - y) < 5) && !out.some(([ox, oy]) => Math.abs(ox - x) + Math.abs(oy - y) < 6)) out.push([x, y, zone]); } return out; };
  return { id: 'cave_1', name: 'Höhle 1', w, h, t, theme: 'cave', dark: true, objs: [{ k: 'tablet', x: 34, y: 1, w: 1, h: 1 }],
    sections: [{ id: 'z1', name: 'Eingang', depth: 0, x: 0, y: 6, w: 14, h: 28 }, { id: 'z2', name: 'Tiefe Gänge', depth: 1, x: 14, y: 0, w: 14, h: 34 },
      { id: 'z3', name: 'Dunkle Tiefe', depth: 2, x: 28, y: 6, w: 12, h: 28 }, { id: 'z4', name: 'Kammer des Wächters', depth: 2, x: 28, y: 0, w: 12, h: 6 }],
    rubble: { forest_2: [[38, 2]] }, gates: [{ id: 'gitter1', x: 28, y: 19 }],
    qspots: [{ id: 'riddle', x: 34, y: 2, art: 'none' }],
    boss: { key: 'guardian', flag: 'guardian', x: 33, y: 4, lvl: 4, text: 'Aus der Dunkelheit erhebt sich ein Bär, größer als jedes Tier, das du kennst. Seine Augen glühen tiefrot. Er bewacht die Tafel.' },
    chests: [{ id: 'c1', x: c1[0], y: c1[1], items: { 'Rohes Eisenerz': 2, 'Fackel': 1 } }, { id: 'c2', x: c2[0], y: c2[1], items: { 'Rohes Eisenerz': 1, 'Kräutertee': 1 }, backpack: true },
      { id: 'c3', x: c3[0], y: c3[1], items: { 'Pechfackel': 1, 'Kronkorken': 3 } }, { id: 'c4', x: bear[0], y: bear[1], items: { 'Rohes Eisenerz': 3, 'Kronkorken': 2 }, needBear: true }],
    veins: [{ id: 'cv1', x: v1[0], y: v1[1], item: 'Rohes Eisenerz' }, { id: 'cv2', x: v2[0], y: v2[1], item: 'Rohes Eisenerz' }],
    bear: { x: bear[0], y: bear[1] },
    warps: [{ x: 3, y: 33, to: 'forest_1', tx: 5, ty: 7, dir: 'down' }, { x: 39, y: 2, to: 'forest_2', tx: 2, ty: 4, dir: 'right', when: 'open:forest_2' }],
    spawns: [...spawnIn(1, 7, 13, 31, 3, 'cave_1'), ...spawnIn(15, 1, 27, 31, 4, 'cave_2'), ...spawnIn(29, 7, 37, 31, 3, 'cave_3')] };
}

/* ---------------------------------------------------------------- WALDSTÜCK 2 forest_2 (40 × 30) — Dunkelstahl-Adern, hohler Baum */
function buildForest2() {
  const w = 40, h = 30, t = grid(w, h, 'F'), rnd = seeded(91);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const r = rnd(); t[y][x] = r < 0.44 ? 'T' : r < 0.58 ? ',' : r < 0.61 ? 'r' : '.'; }
  const pts = [[1, 4], [8, 4], [10, 15], [1, 15], [10, 15], [10, 22], [22, 22], [31, 23], [22, 22], [26, 9], [33, 7]];
  for (let i = 0; i < pts.length - 1; i++) carve(t, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], '.', 2);
  for (const [cx, cy, r] of [[10, 15, 3], [22, 22, 3], [26, 9, 3], [8, 4, 2]]) disc(t, cx, cy, r, () => '.');
  fill(t, 28, 15, 35, 25, (x, y) => (hash(x, y) < 0.15 ? ',' : '.'));
  t[4][0] = '.'; t[15][0] = t[16][0] = '.'; t[16][1] = t[16][2] = '.';
  carve(t, 12, 22, 12, 21, '.', 2); carve(t, 26, 9, 27, 7, '.', 2); t[21][12] = t[21][11] = t[7][27] = t[7][26] = '.';
  return { id: 'forest_2', name: 'Waldstück 2', w, h, t, theme: 'deep',
    objs: [{ k: 'hollowtree', x: 30, y: 17, w: 4, h: 4, door: [31, 20] }],
    veins: [{ id: 'ds1', x: 12, y: 20, item: 'Dunkelstahl-Barren', dark: true }, { id: 'ds2', x: 27, y: 6, item: 'Dunkelstahl-Barren', dark: true }],
    chests: [{ id: 'd1', x: 22, y: 25, items: { 'Wildhonig': 2, 'Kronkorken': 2 } }],
    warps: [{ x: 0, y: 4, to: 'cave_1', tx: 37, ty: 2, dir: 'left' }, { x: 0, y: 15, to: 'forest_1', tx: 33, ty: 14, dir: 'left' }, { x: 0, y: 16, to: 'forest_1', tx: 33, ty: 15, dir: 'left' },
      { x: 31, y: 20, to: 'tree', tx: 15, ty: 28, dir: 'up', gate: 'tree' }],
    spawns: [[10, 14, 'forest_deep'], [16, 22, 'forest_deep'], [24, 21, 'forest_deep'], [25, 10, 'forest_deep'], [32, 8, 'forest_deep']] };
}

/* ---------------------------------------------------------------- DER HOHLE BAUM tree (30 × 30) — Wurzel-Labyrinth, oben das Herz */
function buildTree() {
  const w = 30, h = 30, t = grid(w, h, 'R'), rnd = seeded(808);
  const dead = maze(t, 1, 9, 27, 27, rnd, [15, 27]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (t[y][x] === '_') t[y][x] = 'w';
  fill(t, 9, 1, 21, 6, 'w'); t[7][15] = t[8][15] = 'w';                // das Herz des Baumes
  t[28][15] = 'w'; t[29][15] = 'D';
  const used = [[15, 27]], pick = () => { const c = dead.filter(([x, y]) => !used.some(([a, b]) => Math.abs(a - x) + Math.abs(b - y) < 5)); const p = c[(rnd() * c.length) | 0] || dead[0]; used.push(p); return p; };
  const c1 = pick(), c2 = pick();
  const spawns = []; for (let i = 0; i < 300 && spawns.length < 4; i++) { const x = 1 + 2 * ((rnd() * 14) | 0), y = 9 + 2 * ((rnd() * 10) | 0); if (t[y] && t[y][x] === 'w' && y < 25 && !spawns.some(([a, b]) => Math.abs(a - x) + Math.abs(b - y) < 6)) spawns.push([x, y, 'tree']); }
  return { id: 'tree', name: 'Der hohle Baum', w, h, t, theme: 'tree', dark: true, objs: [{ k: 'heartroot', x: 13, y: 1, w: 5, h: 1 }],
    sections: [{ id: 'heart', name: 'Herz des Baumes', depth: 1, x: 8, y: 0, w: 15, h: 8 }],
    qspots: [{ id: 'cache', x: 15, y: 2, art: 'cache' }],
    boss: { key: 'rootboar', flag: 'rootboar', x: 15, y: 5, lvl: 7, text: 'Zwischen den Wurzeln schnaubt es. Ein Keiler, so groß wie ein Auto, mit Wurzeln im Fell — und tiefroten Augen.' },
    chests: [{ id: 'tr1', x: c1[0], y: c1[1], items: { 'Dunkelstahl-Barren': 1, 'Kräutertee': 1 } }, { id: 'tr2', x: c2[0], y: c2[1], items: { 'Pechfackel': 1, 'Kronkorken': 3 } }],
    warps: [{ x: 15, y: 29, to: 'forest_2', tx: 31, ty: 21, dir: 'down' }], spawns };
}

/* ---------------------------------------------------------------- BUNKER */
function buildBunker() {
  const t = fromStrings(['BBBBBBBBBBBBBBBBBBBBBB', 'BbbbbbbbBBBBBbbbbbbbbB', 'BbbbbbbbBBBBBbbbbbbbbB', 'BbbbbbbbbbbbbbbbbbbbbB', 'BbbbbbbbBBBBBbbbbbbbbB',
    'BBBBBBBBBBBBBBBBBbBBBB', 'BBBBBBBBBBBBBBBBBbBBBB', 'BBBBBBBBBBBBBBBBBbBBBB', 'BbbbbbbbBBBBBbbbbbbbbB', 'BbbbbbbbbbbbbbbbbbbbbB',
    'BbbbbbbbBBBBBbbbbbbbbB', 'BbbbbbbbBBBBBbbbbbbbbB', 'BbbbbbbbBBBBBbbbbbbbbB', 'BBBDBBBBBBBBBBBBBBBBBB']);
  return { id: 'bunker', name: 'WW2-Bunker', w: 22, h: 14, t, theme: 'bunker', dark: true, objs: [{ k: 'cage', x: 1, y: 1, w: 2, h: 1 }],
    triggers: [{ id: 'b1', x: 10, y: 9, foes: [['human', 7]], text: 'Eine einzelne Gestalt tritt aus dem Dunkel. Ein ganz normaler Mann — bis auf die tiefrot glühenden Augen.' },
      { id: 'b2', x: 17, y: 6, foes: [['bear', 6], ['wolf', 6]], text: 'Ein Brüllen hallt durch den Schacht!' }],
    warps: [{ x: 3, y: 13, to: 'camp', tx: HATCH[0] + 1, ty: HATCH[1], dir: 'right', gate: 'bunkerOut' }] };
}

/* ------------------------------------------------------------- registry */
function init() {
  const camp = buildCamp();
  for (const m of [camp, ...buildInteriors(camp), buildForest1(), buildClearing(), buildCave1(), buildForest2(), buildTree(), buildBunker()]) {
    m.objs = m.objs || []; m.warps = m.warps || []; m.dyn = m.dyn || []; m.qspots = m.qspots || []; MAPS[m.id] = m; m.layer = null;
  }
  for (const o of camp.objs) if (o.inner) { const r = MAPS[o.inner]; camp.warps.push({ x: o.door[0], y: o.door[1], to: o.inner, tx: r.entry.x, ty: r.entry.y, dir: 'up', gate: o.gate || null }); }
  const starts = { forest_1: [17, 26], forest_2: [1, 15] };
  for (const id in starts) { const m = MAPS[id], seen = reachable(m, ...starts[id]);
    m.spawns = m.spawns.map(([x, y, z]) => { if (seen.has(x + ',' + y)) return [x, y, z]; let best = null, bd = 1e9;
      for (const k of seen) { const [sx, sy] = k.split(',').map(Number), d = Math.abs(sx - x) + Math.abs(sy - y); if (d < bd && !(m.safe || []).some((q) => sx >= q.x && sx < q.x + q.w && sy >= q.y && sy < q.y + q.h)) { bd = d; best = [sx, sy, z]; } }
      return best; }); }
  return MAPS;
}
const get = (id) => MAPS[id];
function objAt(m, x, y) {
  for (const o of m.objs) if (!o.deco && x >= o.x && x < o.x + o.w && y >= o.y && y < o.y + o.h && !(o.door && o.door[0] === x && o.door[1] === y)) return o;
  return null;
}

/* Dungeon-Fortschritt: S.dungeon = { opened: [...], gates: [...], cleared: [...] } */
const DUNGEONS = { cave_1: { opens: 'forest_2', collapse: 'Ein Grollen. Die Tafel sinkt in den Boden, hinter ihr bricht die Felswand ein — und Tageslicht fällt herein. Ein Spalt führt hinaus in ein Waldstück, das auf keiner Karte steht.' } };
const dg = (S) => (S.dungeon = S.dungeon || { opened: [], gates: [], cleared: [] });
const isOpen = (S, key) => dg(S).opened.includes(key);
function collapse(S, id) {
  const d = dg(S), def = DUNGEONS[id]; if (!def || d.cleared.includes(id)) return null;
  d.cleared.push(id); if (!d.opened.includes(def.opens)) d.opened.push(def.opens);
  WL.map.shake = 900; return def.collapse;
}
const openGate = (S, id) => { const d = dg(S); if (!d.gates.includes(id)) d.gates.push(id); };
function warpOk(w, S) {
  if (!w.when) return true;
  if (w.when === 'revealed') return !!S.flags.revealed;
  if (w.when.startsWith('open:')) return isOpen(S, w.when.slice(5));
  return true;
}
const activeWarps = (m, S) => m.warps.filter((w) => warpOk(w, S));
const ADMIN = () => (WL.S && WL.S.admin) || {};
function blocked(m, x, y, S) {
  const A = ADMIN();
  if (x < 0 || y < 0 || x >= m.w || y >= m.h) return !A.oob;
  if (A.noclip) return false;
  if (SOLID.has(m.t[y][x])) return true; if (objAt(m, x, y)) return true;
  if (m.chests && m.chests.some((c) => c.x === x && c.y === y)) return true;
  if (m.veins && m.veins.some((v) => v.x === x && v.y === y)) return true;
  if (m.bear && m.bear.x === x && m.bear.y === y && !S.flags.bear) return true;
  if (m.boss && m.boss.x === x && m.boss.y === y && !S.flags[m.boss.flag]) return true;
  if (m.logs && logsFallen(S) && m.logs.some((l) => !S.flags.logs.includes(l.id) && y === l.y && x >= l.x && x < l.x + 3)) return true;
  if (m.stump && m.stump.x === x && m.stump.y === y) return true;
  if (m.pile && m.pile.y === y && x >= m.pile.x && x < m.pile.x + 2) return true;
  if (m.rubble) for (const k in m.rubble) if (!isOpen(S, k) && m.rubble[k].some(([rx, ry]) => rx === x && ry === y)) return true;
  if (m.gates && m.gates.some((g) => g.x === x && g.y === y && !dg(S).gates.includes(g.id))) return true;
  for (const o of m.dyn) if (o.lockedUntil && !isOpen(S, o.lockedUntil) && x >= o.x && x < o.x + o.w && y >= o.y && y < o.y + o.h) return true;
  return false;
}
const inRect = (z, x, y) => x >= z.x && x < z.x + z.w && y >= z.y && y < z.y + z.h;
function zoneAt(m, x, y) {
  const safe = (m.safe || []).find((z) => inRect(z, x, y)), named = (m.zones || []).find((z) => inRect(z, x, y)), sec = (m.sections || []).find((z) => inRect(z, x, y));
  return { safe: safe ? safe.id : null, zone: named || null, section: sec || null };
}
function placeName(m, x, y) {
  const z = zoneAt(m, x, y);
  if (z.safe) return `${m.name} · ${GLADE.name}`;
  if (z.zone) return `${m.name} · ${z.zone.name}`;
  if (z.section) return `${m.name} · ${z.section.name}`;
  return m.name;
}
function camera(m, ppx, ppy, VW, VH) {
  const W = m.w * T, H = m.h * T, free = ADMIN().oob;
  let ox, oy;
  if (free) { ox = Math.round(VW / 2 - ppx - 8); oy = Math.round(VH / 2 - ppy - 8); }
  else {
    const cx = clamp(Math.round(ppx + 8 - VW / 2), Math.min(0, W - VW), Math.max(0, W - VW)), cy = clamp(Math.round(ppy + 8 - VH / 2), Math.min(0, H - VH), Math.max(0, H - VH));
    ox = W < VW ? Math.floor((VW - W) / 2) : -cx; oy = H < VH ? Math.floor((VH - H) / 2) : -cy;
  }
  if (WL.map.shake > 0) { ox += Math.round((Math.random() - 0.5) * 4); oy += Math.round((Math.random() - 0.5) * 4); }
  return { ox, oy };
}

WL.map = { T, init, get, all: () => MAPS, objAt, blocked, activeWarps, zoneAt, placeName, isOpen, collapse, openGate, camera, reachable, dg,
  SOLID, HATCH, COURT, FIRE, TENT_POS, HUTS, GLADE, BUILDINGS, shake: 0 };
})(typeof window !== 'undefined' ? window : globalThis);
