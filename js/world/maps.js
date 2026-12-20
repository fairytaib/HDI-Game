/* =====================================================================
   js/world/maps.js — WELT · V10.3
   Kartenaufbau (Kacheln, Objekte, Warps), Kollision, Dungeon-Zustand,
   Ortsnamen und Kamera. Gezeichnet wird alles in js/graphics/sprites.js.

   Karten: camp (42×46) · Innenräume · clearing · bunker
           forest_1 … forest_5 (fünf Waldabschnitte, je eigene Baumart, Stimmung und Gegner)
           cave_1 … cave_5 (fünf lineare, absteigende Höhlen wie in Pokémon — kein Labyrinth — mit Boss am Ende)
   Fortschritt: Boss von Höhle N → Puzzleteil N → eine Baumreihe am Ostrand von Waldabschnitt N tut sich auf → Waldabschnitt N+1.
                Puzzleteil 5 verrät: Der Bunker-Eingang liegt bei der Schmiede.
   Kacheln: . , " Gras · = Weg · T Baum · F hoher Randbaum · ~ Wasser · e Erde · S Beach-Sand
            g f Blumenlichtung · # Höhlenwand · _ Höhlenboden · v Stufen hinab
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
   Jedes Gebäude ist ein begehbares Zelt: links 7 kleine weiße Teilnehmer-Zelte (Tür rechts) · oben Moschee-, Küchen- und Sanitär-Zelt
   Mitte: Platz mit schwarzer Aufgabentafel · Betreuer-Zelte · Schmiede-Zelt (dahinter die Bunker-Luke) · rechts: Momos Auto hochkant
   unten: senkrechtes Beachvolleyballfeld im Gras mit quer gespanntem Netz, rechts daneben Richtung Wald das Lagerfeuer
   (≥ 2 Felder Gras bis zu den Bäumen) · See (2/3 Breite) mit Erd-Ufern, ohne Sand */
const CAMP = { w: 42, h: 46, name: 'Sommerzeltlager' };
const TENT = { w: 3, h: 3, count: 7, x: 3, y0: 4, step: 4, messy: [1, 4, 6] };
const TENT_POS = Array.from({ length: TENT.count }, (_, i) => [TENT.x, TENT.y0 + i * TENT.step]);
const HUTS = [['hut1', 10, 20, 'Betreuer-Zelt (Leitung)'], ['hut2', 14, 20, 'Sanitätszelt'], ['hut3', 10, 25, 'Dein Betreuer-Zelt'], ['hut4', 14, 25, 'Tareks Zelt']];
const HATCH = [25, 21];                                          // Bunker-Luke direkt LINKS (westlich) vom Schmiede-Zelt (x 27) — bleibt nach dem Sieg offen
const COURT = { x0: 19, y0: 29, x1: 24, y1: 37, netY: 33 };   // senkrecht: 6 breit, 9 lang; Netz quer
const FIRE = { x: 31, y: 31 };                                  // rechts vom Feld, Richtung Wald
const LAKE = { x0: 7, x1: 34, y0: 39 };
const BUILDINGS = {
  mosque:   { name: 'Moschee-Zelt', x: 10, y: 4, w: 5, h: 4, inner: [11, 11] },
  kitchen:  { name: 'Küchenzelt', x: 24, y: 4, w: 6, h: 4, inner: [16, 11] },
  sanitary: { name: 'Sanitär-Zelt', x: 33, y: 2, w: 5, h: 7, inner: [9, 13] },  // hochkant, innen 9 × 13 in Dunkelblau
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
  carve(t, 20, 0, 20, 27, '=', 2);                                           // Hauptachse
  carve(t, 7, 3, 7, 34, '=');                                                // Zeltweg (Türen der Teilnehmer-Zelte zeigen nach rechts)
  carve(t, 7, 8, 32, 8, '='); carve(t, 32, 8, 32, 9, '='); carve(t, 32, 9, 39, 9, '=');
  fill(t, 15, 10, 25, 17, '=');                                              // Platz
  carve(t, 7, 18, 37, 18, '='); carve(t, 7, 23, 17, 23, '='); carve(t, 7, 28, 34, 28, '=');
  carve(t, 33, 18, 33, 28, '='); carve(t, 7, 28, 7, 34, '=');
  for (let y = COURT.y0; y <= COURT.y1; y++) for (let x = COURT.x0; x <= COURT.x1; x++) t[y][x] = 'S'; // Sand nur im Volleyballfeld
  const B = BUILDINGS, objs = [
    { k: 'court', x: COURT.x0, y: COURT.y0, w: COURT.x1 - COURT.x0 + 1, h: COURT.y1 - COURT.y0 + 1, deco: true },
    { k: 'vnet', x: COURT.x0 - 1, y: COURT.netY, w: COURT.x1 - COURT.x0 + 3, h: 1 },          // Netz quer über das senkrechte Feld
    { k: 'ballbag', id: 'ballbag', x: COURT.x1 + 1, y: COURT.y1, w: 1, h: 1 },
    { k: 'mtent', b: 'mosque', x: B.mosque.x, y: B.mosque.y, w: B.mosque.w, h: B.mosque.h, door: [12, 7], out: [12, 8], inner: 'mosque', gate: 'mosqueIn' },
    { k: 'ktent', b: 'kitchen', x: B.kitchen.x, y: B.kitchen.y, w: B.kitchen.w, h: B.kitchen.h, door: [26, 7], out: [26, 8], inner: 'kitchen' },
    { k: 'stent', b: 'sanitary', x: B.sanitary.x, y: B.sanitary.y, w: B.sanitary.w, h: B.sanitary.h, door: [35, 8], out: [35, 9], inner: 'sanitary' },
    { k: 'ftent', b: 'forge', x: B.forge.x, y: B.forge.y, w: B.forge.w, h: B.forge.h, door: [28, 22], out: [28, 23], inner: 'forge' },
    ...HUTS.map(([id, x, y]) => ({ k: 'ctent', b: id, x, y, w: 3, h: 3, door: [x + 1, y + 2], out: [x + 1, y + 3], inner: id, gate: id === 'hut4' ? 'hutLocked' : null })),
    ...TENT_POS.map(([x, y], i) => ({ k: 'wtent', n: i, x, y, w: TENT.w, h: TENT.h, door: [x + 2, y + 1], out: [x + 3, y + 1], inner: 'tent' + i })),
    { k: 'car', x: 37, y: 13, w: 2, h: 4 },                                  // Momos Auto hochkant: Haube oben, offener Kofferraum unten
    { k: 'bin', id: 'bin', x: 30, y: 7, w: 1, h: 1 },
    { k: 'board', x: 17, y: 11, w: 2, h: 1 },                                // schwarze Aufgabentafel (2 × 4 Aufgaben)
    // Lagerfeuer begehbar: Steinkreis ist Deko, nur die Glut in der Mitte ist fest; vier kurze Bänke an den Ecken lassen alle Seiten offen
    { k: 'fire', x: FIRE.x, y: FIRE.y, w: 3, h: 3, deco: true }, { k: 'firecore', x: FIRE.x + 1, y: FIRE.y + 1, w: 1, h: 1 },
    { k: 'bench', x: FIRE.x - 2, y: FIRE.y - 2, w: 2, h: 1 }, { k: 'bench', x: FIRE.x + 3, y: FIRE.y - 2, w: 2, h: 1 },
    { k: 'bench', x: FIRE.x - 2, y: FIRE.y + 4, w: 2, h: 1 }, { k: 'bench', x: FIRE.x + 3, y: FIRE.y + 4, w: 2, h: 1 },   // rechts bleiben x 36–39 frei bis zu den Randbäumen
    { k: 'reeds', id: 'reeds', x: 8, y: LAKE.y0 - 1, w: 2, h: 1 },
  ];
  const warps = [{ x: 20, y: 0, to: 'forest_1', tx: 17, ty: 26, dir: 'up', gate: 'forest' }, { x: 21, y: 0, to: 'forest_1', tx: 18, ty: 26, dir: 'up', gate: 'forest' },
    { x: HATCH[0], y: HATCH[1], to: 'bunker', tx: 3, ty: 11, dir: 'up', gate: 'bunker', when: 'revealed' },
    { x: 0, y: 3, to: 'clearing', tx: 18, ty: 7, dir: 'left' }];
  return { id: 'camp', name: CAMP.name, w, h, t, objs, theme: 'camp', warps, court: COURT, hatch: HATCH, fire: FIRE, start: [21, 15],
    qspots: [{ id: 'netpost', x: COURT.x0 - 2, y: COURT.netY, art: 'net' },
      { id: 'vball1', x: 9, y: 33, art: 'ball' }, { id: 'vball2', x: 36, y: 11, art: 'ball' }, { id: 'vball3', x: 38, y: 36, art: 'ball' },
      { id: 'lost1', x: 8, y: 36, art: 'plush' }, { id: 'lost2', x: 24, y: 25, art: 'lamp' }, { id: 'lost3', x: 38, y: 26, art: 'cap' }],
    zones: [{ id: 'plaza', name: 'Platz & Aufgabentafel', x: 15, y: 10, w: 11, h: 8 }, { id: 'tents', name: 'Teilnehmer-Zelte', x: 2, y: 3, w: 6, h: 30 },
      { id: 'huts', name: 'Betreuer-Zelte', x: 9, y: 19, w: 9, h: 11 }, { id: 'kitchen', name: 'Küchenzelt', x: 23, y: 3, w: 9, h: 6 },
      { id: 'mosque', name: 'Moschee-Zelt', x: 9, y: 3, w: 7, h: 6 }, { id: 'sanitary', name: 'Sanitär-Zelt', x: 32, y: 2, w: 8, h: 8 },
      { id: 'momo', name: 'Momos Auto', x: 34, y: 11, w: 6, h: 7 }, { id: 'forge', name: 'Schmiede-Zelt', x: 26, y: 19, w: 6, h: 5 },
      { id: 'campfire', name: 'Lagerfeuer', x: 28, y: 29, w: 12, h: 8 }, { id: 'court', name: 'Beachvolleyballfeld', x: 16, y: 29, w: 11, h: 10 },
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

/* ---------------------------------------------------------------- WALDABSCHNITT 1 forest_1 (36 × 28) — gemäßigter Kiefern- & Eichenwald
   Eremit sitzt an einen großen Baum gelehnt auf der Blumenlichtung (Schutzzone) · Höhle 1 ebenerdig im Nordwesten
   Baumreihe im Osten → tut sich nach dem Boss von Höhle 1 auf (Waldabschnitt 2) */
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
  const m = { id: 'forest_1', name: 'Waldabschnitt 1 · Nordwald', zone: 1, w, h, t, theme: 'forest', spots, start: [17, 26], safe: [{ id: GLADE.id, x: GLADE.x, y: GLADE.y, w: GLADE.w, h: GLADE.h }],
    objs: [{ k: 'cavehole', x: 4, y: 5, w: 3, h: 2, door: [5, 6] }, { k: 'bigtree', x: 16, y: 2, w: 3, h: 3 }],
    dyn: [{ k: 'treerow', x: 33, y: 13, w: 2, h: 4, lockedUntil: 'forest_2', zone: 1 }],
    warps: [{ x: 17, y: 27, to: 'camp', tx: 20, ty: 1, dir: 'down' }, { x: 18, y: 27, to: 'camp', tx: 21, ty: 1, dir: 'down' },
      { x: 5, y: 6, to: 'cave_1', tx: CAVE_ENTRY[0], ty: CAVE_ENTRY[1], dir: 'up', gate: 'cave' },
      { x: 35, y: 14, to: 'forest_2', tx: 1, ty: 14, dir: 'right', when: 'open:forest_2' }, { x: 35, y: 15, to: 'forest_2', tx: 1, ty: 15, dir: 'right', when: 'open:forest_2' }],
    spawns: [[17, 22, 'forest_edge'], [12, 24, 'forest_edge'], [8, 13, 'forest_mid'], [26, 15, 'forest_mid'], [10, 19, 'forest_mid'], [30, 14, 'forest_deep'], [24, 9, 'forest_deep']], cave: { x: 5, y: 6 } };
  for (let y = 12; y <= 17; y++) for (const x of [33, 34]) if (y < 14 || y > 15) t[y][x] = 'T';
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
  return { id: 'clearing', name: 'Westliche Lichtung', w, h, t, theme: 'forest', start: [18, 7], objs: [{ k: 'spring', id: 'spring', x: 15, y: 11, w: 2, h: 1 }, { k: 'block', x: 8, y: 7, w: 1, h: 1 }],
    logs: [{ id: 'l1', x: 4, y: 8 }, { id: 'l2', x: 9, y: 4 }, { id: 'l3', x: 11, y: 10 }], stump: { x: 6, y: 5 }, pile: { x: 15, y: 3 },
    warps: [{ x: 19, y: 7, to: 'camp', tx: 1, ty: 3, dir: 'right' }] };
}

/* ---------------------------------------------------------------- WALDABSCHNITTE 2–5 (je 40 × 28)
   Westen: Weg zurück · Mitte: Höhleneingang · Osten: Baumreihe, die sich erst nach dem Boss der Höhle öffnet.
   Jeder Abschnitt hat eigene Baumarten (Kachel-Thema), Stimmung (Nebel, Dämmerung, Schatten) und stärkere Besessene. */
const ZONES = {
  2: { name: 'Waldabschnitt 2 · Moos-Birkenwald', theme: 'birch', seed: 202, dens: 0.34, cave: [24, 7], pts: [[0, 14], [9, 14], [9, 20], [18, 20], [18, 9], [24, 9], [24, 8], [24, 9], [30, 9], [30, 14], [39, 14]],
    clear: [[18, 14, 3]], veins: [['ds1', 13, 22, 'Dunkelstahl-Barren', true], ['ds2', 32, 7, 'Dunkelstahl-Barren', true], ['iv2', 6, 12, 'Rohes Eisenerz', false]], chest: [26, 22, { 'Wildhonig': 2, 'Kronkorken': 2 }],
    spots: [[5, 15, 'Waldpilze'], [14, 19, 'Beeren'], [20, 12, 'Waldkräuter'], [28, 10, 'Waldpilze']] },
  3: { name: 'Waldabschnitt 3 · Nebel-Tannenwald', theme: 'fir', seed: 303, dens: 0.4, cave: [12, 5], pts: [[0, 14], [6, 14], [6, 7], [12, 7], [12, 6], [12, 7], [20, 7], [20, 21], [30, 21], [30, 14], [39, 14]],
    clear: [[20, 14, 3]], veins: [['iv3', 22, 16, 'Rohes Eisenerz', false]], chest: [33, 22, { 'Kräutertee': 2, 'Kronkorken': 3 }],
    spots: [[7, 10, 'Waldkräuter'], [19, 18, 'Waldpilze'], [27, 21, 'Beeren']] },
  4: { name: 'Waldabschnitt 4 · Dornen-Dämmerwald', theme: 'redwood', seed: 404, dens: 0.42, cave: [28, 21], pts: [[0, 14], [10, 14], [10, 6], [22, 6], [22, 23], [28, 23], [28, 22], [28, 23], [34, 23], [34, 14], [39, 14]],
    clear: [[15, 6, 2]], veins: [['ds4', 16, 4, 'Dunkelstahl-Barren', true]], chest: [5, 9, { 'Honigfladen': 1, 'Kronkorken': 4 }],
    spots: [[11, 10, 'Beeren'], [24, 15, 'Waldpilze']] },
  5: { name: 'Waldabschnitt 5 · Schatten-Zedernwald', theme: 'cedar', seed: 505, dens: 0.46, cave: [20, 4], pts: [[0, 14], [8, 14], [8, 22], [16, 22], [16, 6], [20, 6], [20, 5], [20, 6], [30, 6], [30, 16], [34, 16]],
    clear: [[24, 12, 3]], veins: [['ds5', 31, 12, 'Dunkelstahl-Barren', true]], chest: [12, 24, { 'Lagerfeuersuppe': 1, 'Kronkorken': 5 }],
    spots: [[9, 18, 'Waldkräuter'], [25, 6, 'Waldpilze']], last: true },
};
const CAVE_ENTRY = [3, 27];          // Ankunftsfeld in jeder Höhle (unten links bzw. gespiegelt unten rechts)
function linkReach(m, sx, sy, list) { // jedes Ziel (Ader, Truhe, Sammelstelle) erreichbar machen: notfalls Gang zum Weg schlagen
  for (const [x, y] of list) { let seen = reachable(m, sx, sy);
    const ok = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => seen.has((x + dx) + ',' + (y + dy))); if (ok) continue;
    let best = null, bd = 1e9; for (const k of seen) { const [a, b] = k.split(',').map(Number), d = Math.abs(a - x) + Math.abs(b - y); if (d < bd) { bd = d; best = [a, b]; } }
    if (best) { carve(m.t, best[0], best[1], x, y + 1, '.'); if (m.t[y + 1]) m.t[y + 1][x] = '.'; } }
}
function buildForestZone(n) {
  const Z = ZONES[n], w = 40, h = 28, t = grid(w, h, 'F'), rnd = seeded(Z.seed);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const r = rnd(); t[y][x] = r < Z.dens ? 'T' : r < Z.dens + 0.14 ? ',' : r < Z.dens + 0.18 ? 'r' : '.'; }
  for (let i = 0; i < Z.pts.length - 1; i++) carve(t, Z.pts[i][0], Z.pts[i][1], Z.pts[i + 1][0], Z.pts[i + 1][1], '.', 2);
  for (const [cx, cy, r] of Z.clear) disc(t, cx, cy, r, (x, y) => (hash(x, y, n) < 0.2 ? '"' : '.'));
  const [cx, cy] = Z.cave; for (let x = cx - 1; x <= cx + 1; x++) { t[cy - 1][x] = '.'; t[cy][x] = '.'; } t[cy + 1][cx] = '.';
  t[14][0] = t[15][0] = '.'; t[14][1] = t[15][1] = t[14][2] = t[15][2] = '.';
  const warps = [{ x: 0, y: 14, to: 'forest_' + (n - 1), tx: n === 2 ? 34 : 38, ty: 14, dir: 'left' }, { x: 0, y: 15, to: 'forest_' + (n - 1), tx: n === 2 ? 34 : 38, ty: 15, dir: 'left' },
    { x: cx, y: cy, to: 'cave_' + n, tx: n % 2 ? CAVE_ENTRY[0] : 33 - CAVE_ENTRY[0], ty: CAVE_ENTRY[1], dir: 'up', gate: 'cave' }];
  const dyn = [];
  if (!Z.last) { for (let y = 12; y <= 17; y++) for (const x of [37, 38]) t[y][x] = y < 14 || y > 15 ? 'T' : '.'; t[14][39] = t[15][39] = '.';
    dyn.push({ k: 'treerow', x: 37, y: 13, w: 2, h: 4, lockedUntil: 'forest_' + (n + 1), zone: n });
    warps.push({ x: 39, y: 14, to: 'forest_' + (n + 1), tx: 1, ty: 14, dir: 'right', when: 'open:forest_' + (n + 1) }, { x: 39, y: 15, to: 'forest_' + (n + 1), tx: 1, ty: 15, dir: 'right', when: 'open:forest_' + (n + 1) }); }
  const spots = Z.spots.map(([x, y, item]) => { t[y][x] = '.'; return { x, y, item }; });
  const m = { id: 'forest_' + n, name: Z.name, zone: n, w, h, t, theme: Z.theme, start: [2, 14], spots, dyn, warps, cave: { x: cx, y: cy },
    objs: [{ k: 'cavehole', x: cx - 1, y: cy - 1, w: 3, h: 2, door: [cx, cy], zone: n }],
    veins: Z.veins.map(([id, x, y, item, dk]) => { t[y][x] = '.'; return { id, x, y, item, dark: dk }; }),
    chests: [{ id: 'f' + n, x: Z.chest[0], y: Z.chest[1], items: Z.chest[2] }],
    spawns: [[6, 13, 'f' + n], [12, 20, 'f' + n], [18, 10, 'f' + n], [26, 18, 'f' + n], [31, 8, 'f' + n], [33, 20, 'f' + n]] };
  t[Z.chest[1]][Z.chest[0]] = '.';
  linkReach(m, 2, 14, [...m.veins.map((v) => [v.x, v.y]), [Z.chest[0], Z.chest[1]], ...spots.map((q) => [q.x, q.y])]);
  for (const sp of spots) t[sp.y][sp.x] = '.';
  return m;
}

/* ---------------------------------------------------------------- HÖHLEN 1–5 (je 34 × 30) — linear und absteigend, wie in Pokémon
   Kein Labyrinth: ein einziger gewundener Gang führt über Stufen von Ebene 1 hinab zu Ebene 2 und 3 und endet in der Kammer des Bosses.
   Nur kurze, sichtbare Nischen mit Truhe oder Erzader. Jede Ebene ist dunkler; tiefere Höhlen sind insgesamt dunkler.
   Nach dem Sieg über den Boss erscheint in der Kammer eine Leiter zurück an die Oberfläche. */
const CAVES = {
  1: { name: 'Höhle 1 · Steinschlund', boss: { key: 'guardian', flag: 'boss1', lvl: 4, text: 'Aus der Dunkelheit erhebt sich ein Bär, größer als jedes Tier, das du kennst. Seine Augen glühen tiefrot. Hinter ihm schimmert etwas auf einem Steinsockel.' },
    chests: [{ 'Rohes Eisenerz': 2, 'Kerze': 2 }, { 'Kräutertee': 1, 'Rohes Eisenerz': 1 }, { 'Fackel': 1, 'Kronkorken': 3 }], ore: 'Rohes Eisenerz', backpack: 1 },
  2: { name: 'Höhle 2 · Moosgrotte', boss: { key: 'packlord', flag: 'boss2', lvl: 6, text: 'Ein Heulen, das von allen Wänden zurückkommt. Ein Wolf, doppelt so groß wie die anderen, tritt ins Licht — tiefrote Augen, ein Rudel im Rücken.' },
    chests: [{ 'Fackel': 2, 'Kronkorken': 2 }, { 'Kräutertee': 2 }, { 'Starke Sturmlaterne': 1, 'Kronkorken': 3 }], ore: 'Rohes Eisenerz' },
  3: { name: 'Höhle 3 · Nebelschacht', boss: { key: 'fogwalker', flag: 'boss3', lvl: 8, text: 'Im Nebel steht ein Mann, ganz still. Ein Wanderer, wie du hundert gesehen hast — bis er den Kopf hebt und seine Augen tiefrot glühen.' },
    chests: [{ 'Kräutertee': 2, 'Kronkorken': 3 }, { 'Dunkelstahl-Barren': 1 }, { 'Honigfladen': 1, 'Kronkorken': 4 }], ore: 'Dunkelstahl-Barren' },
  4: { name: 'Höhle 4 · Dornengewölbe', boss: { key: 'thornboar', flag: 'boss4', lvl: 9, text: 'Zwischen Dornenranken schnaubt es. Ein Keiler, so groß wie ein Auto, Dornen im Fell — und tiefrote Augen.' },
    chests: [{ 'Lagerfeuersuppe': 1, 'Kronkorken': 3 }, { 'Dunkelstahl-Barren': 1, 'Kräutertee': 1 }, { 'Honigfladen': 2 }], ore: 'Dunkelstahl-Barren' },
  5: { name: 'Höhle 5 · Obsidiantiefe', boss: { key: 'shadowbear', flag: 'boss5', lvl: 11, text: 'Der Obsidian schluckt jedes Licht. Dann bewegt sich die Dunkelheit selbst: ein Bär aus Schatten, mit zwei glühend roten Punkten darin.' },
    chests: [{ 'Kräutertee': 3, 'Kronkorken': 4 }, { 'Honigfladen': 2, 'Lagerfeuersuppe': 1 }, { 'Kronkorken': 6 }], ore: 'Dunkelstahl-Barren' },
};
function buildCave(n) {
  const C = CAVES[n], w = 34, h = 30, t = grid(w, h, '#'), j = (n % 3) - 1, cells = [];
  const mark = (x, y, ch) => { if (t[y] && t[y][x] !== undefined) t[y][x] = ch; };
  const path = (pts, ch = '_') => { for (let i = 0; i < pts.length - 1; i++) { let [x, y] = pts[i]; const [x1, y1] = pts[i + 1];
    while (x !== x1 || y !== y1) { mark(x, y, ch); mark(x + 1, y, ch); mark(x, y + 1, ch); mark(x + 1, y + 1, ch); cells.push([x, y]); if (x !== x1) x += Math.sign(x1 - x); else y += Math.sign(y1 - y); }
    mark(x, y, ch); mark(x + 1, y, ch); mark(x, y + 1, ch); mark(x + 1, y + 1, ch); cells.push([x, y]); } };
  // Ebene 1 (unten) → Stufen → Ebene 2 (Mitte) → Stufen → Ebene 3 (oben) → Kammer des Bosses (oben rechts)
  path([[3, 27], [3, 24], [12 + j, 24], [12 + j, 26], [22, 26], [22, 23], [29, 23]]);
  path([[29, 23], [29, 20]], 'v');
  path([[29, 19], [29, 17], [21 - j, 17], [21 - j, 14], [11, 14], [11, 17], [3, 17], [3, 13]]);
  path([[3, 13], [3, 10]], 'v');
  path([[3, 9], [3, 7], [12, 7], [12, 4 + (j > 0 ? 1 : 0)], [20, 4 + (j > 0 ? 1 : 0)], [20, 7], [25, 7]]);
  fill(t, 25, 1, 31, 8, '_');                                                    // Kammer
  mark(3, 28, '_'); mark(4, 28, '_'); mark(3, 29, 'D');
  // kurze Nischen (keine Sackgassen-Gänge): Truhen und Erzader
  const niches = [[7, 22, 7, 23], [16, 16, 16, 16], [16, 3, 16, 4]]; for (const [x, y, x2, y2] of niches) { mark(x, y, '_'); mark(x2, y2, '_'); }
  mark(26, 16, '_');
  const chests = C.chests.map((items, i) => ({ id: `c${n}_${i + 1}`, x: niches[i][0], y: niches[i][1], items, backpack: C.backpack === i }));
  const boss = { ...C.boss, x: 28, y: 4 };
  const step = Math.floor(cells.length / 7), spawns = [];
  for (let i = 2; i <= 6; i++) { const [x, y] = cells[i * step]; if (x >= 25 && y <= 8) continue; spawns.push([x, y, `cave${n}_${y > 20 ? 0 : y > 10 ? 1 : 2}`]); }
  let m = { id: 'cave_' + n, name: C.name, zone: n, w, h, t, theme: 'cave', dark: true, start: [...CAVE_ENTRY], caveN: n,
    objs: [{ k: 'pedestal', x: 28, y: 2, w: 1, h: 1, piece: n }],
    sections: [{ id: 'e1', name: 'Ebene 1', depth: 0, x: 0, y: 21, w: 34, h: 9 }, { id: 'e2', name: 'Ebene 2 · tiefer', depth: 1, x: 0, y: 10, w: 34, h: 11 },
      { id: 'e3', name: 'Ebene 3 · ganz unten', depth: 2, x: 0, y: 0, w: 24, h: 10 }, { id: 'boss', name: 'Kammer des Bosses', depth: 2, x: 24, y: 0, w: 10, h: 10 }],
    boss, chests, veins: [{ id: `cv${n}`, x: 26, y: 16, item: C.ore, dark: C.ore !== 'Rohes Eisenerz' }],
    dyn: [{ k: 'ladder', x: 30, y: 2, w: 1, h: 1, when: boss.flag }], ...caveLights(t, cells, n),
    warps: [{ x: 3, y: 29, to: 'forest_' + n, tx: n === 1 ? 5 : ZONES[n].cave[0], ty: n === 1 ? 7 : ZONES[n].cave[1] + 1, dir: 'down' },
      { x: 30, y: 2, to: 'forest_' + n, tx: n === 1 ? 5 : ZONES[n].cave[0], ty: n === 1 ? 7 : ZONES[n].cave[1] + 1, dir: 'down', when: 'flag:' + boss.flag }],
    spawns };
  if (n % 2 === 0) m = mirror(m);                                                 // gerade Höhlen gespiegelt (Eingang rechts, Kammer links)
  return m;
}
/* leuchtende Kristalle und Wandfackeln an den Gangwänden (flackern, werfen Licht) */
function caveLights(t, cells, n) {
  const crystals = [], sconces = [], wall = (x, y) => t[y] && t[y][x] === '#';
  cells.forEach(([x, y], i) => { if (i % 9 !== 4) return; const spots = [[x, y - 1], [x - 1, y], [x + 2, y], [x, y + 2]].filter(([a, b]) => wall(a, b)); if (!spots.length) return;
    const [a, b] = spots[i % spots.length]; (i % 18 === 4 ? sconces : crystals).push({ x: a, y: b, hue: ['#7ad0ff', '#9aff9a', '#d09aff', '#ffb070', '#ff6a8a'][(n - 1) % 5] }); });
  return { crystals, sconces };
}
function mirror(m) { // spiegelt eine Höhle horizontal (Kacheln, Objekte, Abschnitte, Warps)
  const W = m.w, fx = (x, w = 1) => W - x - w;
  m.t = m.t.map((r) => r.slice().reverse());
  m.objs = m.objs.map((o) => ({ ...o, x: fx(o.x, o.w) })); m.dyn = m.dyn.map((o) => ({ ...o, x: fx(o.x, o.w) }));
  m.sections = m.sections.map((z) => ({ ...z, x: fx(z.x, z.w) }));
  for (const k of ['chests', 'veins']) m[k] = m[k].map((o) => ({ ...o, x: fx(o.x) }));
  m.crystals = m.crystals.map((c) => ({ ...c, x: fx(c.x) })); m.sconces = m.sconces.map((c) => ({ ...c, x: fx(c.x) }));
  m.boss = { ...m.boss, x: fx(m.boss.x) }; m.warps = m.warps.map((q) => ({ ...q, x: fx(q.x) })); m.spawns = m.spawns.map(([x, y, z]) => [fx(x), y, z]);
  m.start = [fx(m.start[0]), m.start[1]]; return m;
}

/* ---------------------------------------------------------------- BUNKER */
function buildBunker() {
  const t = fromStrings(['BBBBBBBBBBBBBBBBBBBBBB', 'BbbbbbbbBBBBBbbbbbbbbB', 'BbbbbbbbBBBBBbbbbbbbbB', 'BbbbbbbbbbbbbbbbbbbbbB', 'BbbbbbbbBBBBBbbbbbbbbB',
    'BBBBBBBBBBBBBBBBBbBBBB', 'BBBBBBBBBBBBBBBBBbBBBB', 'BBBBBBBBBBBBBBBBBbBBBB', 'BbbbbbbbBBBBBbbbbbbbbB', 'BbbbbbbbbbbbbbbbbbbbbB',
    'BbbbbbbbBBBBBbbbbbbbbB', 'BbbbbbbbBBBBBbbbbbbbbB', 'BbbbbbbbBBBBBbbbbbbbbB', 'BBBDBBBBBBBBBBBBBBBBBB']);
  return { id: 'bunker', name: 'WW2-Bunker', w: 22, h: 14, t, theme: 'bunker', dark: true, start: [3, 11], objs: [{ k: 'cage', x: 1, y: 1, w: 2, h: 1 }],
    triggers: [{ id: 'b1', x: 10, y: 9, foes: [['human', 7]], text: 'Eine einzelne Gestalt tritt aus dem Dunkel. Ein ganz normaler Mann — bis auf die tiefrot glühenden Augen.' },
      { id: 'b2', x: 17, y: 6, foes: [['bear', 6], ['wolf', 6]], text: 'Ein Brüllen hallt durch den Schacht!' }],
    warps: [{ x: 3, y: 13, to: 'camp', tx: HATCH[0] + 1, ty: HATCH[1], dir: 'right', gate: 'bunkerOut' }] };
}

/* ------------------------------------------------------------- registry */
function init() {
  const camp = buildCamp();
  for (const m of [camp, ...buildInteriors(camp), buildForest1(), buildClearing(), ...[2, 3, 4, 5].map(buildForestZone), ...[1, 2, 3, 4, 5].map(buildCave), buildBunker()]) {
    m.objs = m.objs || []; m.warps = m.warps || []; m.dyn = m.dyn || []; m.qspots = m.qspots || []; MAPS[m.id] = m; m.layer = null;
  }
  for (const o of camp.objs) if (o.inner) { const r = MAPS[o.inner]; camp.warps.push({ x: o.door[0], y: o.door[1], to: o.inner, tx: r.entry.x, ty: r.entry.y, dir: 'up', gate: o.gate || null }); }
  for (const id in MAPS) { const m = MAPS[id]; if (!m.spawns || !m.spawns.length || !m.start) continue;
    const seen = reachable(m, ...m.start, (x, y) => (m.veins || []).some((v) => v.x === x && v.y === y) || (m.chests || []).some((c) => c.x === x && c.y === y) || (m.boss && m.boss.x === x && m.boss.y === y));
    m.spawns = m.spawns.map(([x, y, z]) => { if (seen.has(x + ',' + y)) return [x, y, z]; let best = null, bd = 1e9;
      for (const k of seen) { const [sx, sy] = k.split(',').map(Number), d = Math.abs(sx - x) + Math.abs(sy - y); if (d < bd && !(m.safe || []).some((q) => sx >= q.x && sx < q.x + q.w && sy >= q.y && sy < q.y + q.h)) { bd = d; best = [sx, sy, z]; } }
      return best; }).filter(Boolean); }
  return MAPS;
}
const get = (id) => MAPS[id];
function objAt(m, x, y) {
  for (const o of m.objs) if (!o.deco && x >= o.x && x < o.x + o.w && y >= o.y && y < o.y + o.h && !(o.door && o.door[0] === x && o.door[1] === y)) return o;
  return null;
}

/* Dungeon-Fortschritt: S.dungeon = { opened: ['forest_2', …], gates: [...], cleared: ['cave_1', …] }
   Boss von Höhle N besiegt → Puzzleteil N → die Baumreihe am Ostrand von Waldabschnitt N öffnet sich (forest_N+1). */
const dg = (S) => (S.dungeon = S.dungeon || { opened: [], gates: [], cleared: [] });
const isOpen = (S, key) => dg(S).opened.includes(key);
function openZone(S, n) { // n = Nummer der Höhle, deren Boss besiegt wurde
  const d = dg(S); if (!d.cleared.includes('cave_' + n)) d.cleared.push('cave_' + n);
  if (n < 5 && !d.opened.includes('forest_' + (n + 1))) { d.opened.push('forest_' + (n + 1)); WL.map.shake = 900; return true; }
  return false;
}
const openGate = (S, id) => { const d = dg(S); if (!d.gates.includes(id)) d.gates.push(id); };
function warpOk(w, S) {
  if (!w.when) return true;
  if (w.when === 'revealed') return !!S.flags.revealed;
  if (w.when.startsWith('flag:')) return !!S.flags[w.when.slice(5)];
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

WL.map = { T, init, get, all: () => MAPS, objAt, blocked, activeWarps, zoneAt, placeName, isOpen, openZone, openGate, camera, reachable, dg,
  SOLID, HATCH, COURT, FIRE, TENT_POS, HUTS, GLADE, BUILDINGS, ZONES, CAVES, CAVE_ENTRY, shake: 0 };
})(typeof window !== 'undefined' ? window : globalThis);
