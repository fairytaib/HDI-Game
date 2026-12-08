/* =====================================================================
   js/map.js — WELT · V6
   Oberwelt (Lager 64×52), Innenräume (1,8× Außenmaß), Wald, oberer Wald mit
   Blumenlichtung (Schutzzone), Tiefer Wald, Höhlenlabyrinth mit Einstürzen,
   Bunker, Lichtung · Kacheln & Objekt-Grafik · Kollision · Türen/Warps ·
   Kamera · dynamische Dunkelheit mit Fackel-Lichtkegeln.

   API (window.WL.map)
     init()                        alle Karten bauen (einmal beim Start)
     get(id) / all()               Karte holen
     blocked(m, x, y, S)           Kachel/Objekt/dynamische Sperre (ohne Figuren)
     objAt(m, x, y)                festes Objekt an der Stelle (Tür ausgenommen)
     activeWarps(m, S)             Warps, deren Bedingung erfüllt ist
     zoneAt(m, x, y)               { safe, zone } für Spawns und Schutzzone
     isOpen(S, key) / collapse(S, key) / openGate(S, id)   Dungeon-Fortschritt
     camera(m, ppx, ppy, VW, VH)   → { ox, oy }
     renderBase(g, m, cam, VW, VH) statische Ebene
     renderDynamic(g, m, cam, ctx) Zustände (Truhen, Holz, Feuer, Quest-Marker …)
     renderDarkness(g, m, cam, ctx) Dunkelheit + Lichter (ctx.lights in Kartenpixeln)

   Gemeinsame Hilfsfunktionen: window.WL.util (von allen Modulen genutzt).
   ===================================================================== */
(function (G) {
'use strict';
const D = G.DATA, WL = (G.WL = G.WL || {}); WL.hooks = WL.hooks || {};
const T = 16;

/* ------------------------------------------------------------------ util */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hash = (x, y, s = 0) => { let h = (x * 374761393 + y * 668265263 + s * 2246822519) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function seeded(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const minutes = (S) => (S && S.clock != null ? S.clock : S && S.time === 'night' ? 22 * 60 : 12 * 60);
const isNight = (S) => { const m = minutes(S); return m >= D.TIME.nightStart || m < D.TIME.dayStart; };
/* 0 = heller Tag … 1 = volle Nacht, mit weicher Dämmerung */
function nightFactor(S) {
  const m = minutes(S), t = D.TIME;
  if (m >= t.nightStart || m < t.dawn) return 1;
  if (m >= t.dusk) return (m - t.dusk) / (t.nightStart - t.dusk);
  if (m < t.dayStart) return 1 - (m - t.dawn) / (t.dayStart - t.dawn);
  return 0;
}
const fmtClock = (S) => { const m = Math.floor(minutes(S)) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const PH = { event: ['flee', 'running', 'outside1', 'ko', 'inside', 'chosen'], flow: ['gather', 'cook', 'clearing', 'expedition'] };
const eventOn = (S) => !!S && PH.event.includes(S.flags.ev1);
const flowOn = (S) => !!S && PH.flow.includes(S.flags.ev1);
const logsFallen = (S) => flowOn(S) || (S && S.flags.ev1 === 'done');
const fireLit = (S) => isNight(S) && !!S.flags.ev1 && !['armed', 'flee', 'running', 'outside1'].includes(S.flags.ev1);
WL.util = { T, clamp, hash, seeded, esc, DIRS, isNight, nightFactor, minutes, fmtClock, eventOn, flowOn, logsFallen, fireLit };

/* ------------------------------------------------------------------ tiles
   .,"  Gras  ·  =  Weg  ·  T  Baum  ·  ~  Wasser  ·  s  Sand  ·  r  Fels
   g f  Blumenlichtung  ·  #  Höhlenwand  ·  _  Höhlenboden  ·  B b  Bunker
   W  Innenwand  ·  C k q z n  Böden (Teppich, Holz, Stein, Fliesen, Zeltplane)  ·  D  Tür
   ------------------------------------------------------------------------ */
const SOLID = new Set(['T', '~', 'r', '#', 'W', 'B', 'x']);
const FLOOR_OF = { mosque: 'C', kitchen: 'k', forge: 'q', sanitary: 'z', tent: 'n', hut: 'k' };
const GLADE = D.SAFE_ZONES.flowerglade.palette;
function drawTile(g, ch, x, y, theme) {
  const px = x * T, py = y * T, F = (c, a, b, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(px + a, py + b, w, h); };
  const deep = theme === 'deep';
  const gb = deep ? '#3a6a2a' : theme === 'forest' || theme === 'upper' ? '#4c7d34' : '#5a8f3a';
  const grass = (base, a1 = '#4a7c30', a2 = '#6aa244') => { F(base, 0, 0, 16, 16); for (let i = 0; i < 6; i++) { const a = hash(x, y, i) * 15 | 0, b = hash(y, x, i + 9) * 15 | 0; F(i % 2 ? a1 : a2, a, b, 1, 2); } };
  switch (ch) {
    case '.': case 'x': grass(gb); break;
    case ',': grass(deep ? '#355f26' : theme === 'forest' || theme === 'upper' ? '#477630' : '#548a36'); F('#3e6c2a', 4, 8, 1, 3); F('#3e6c2a', 6, 7, 1, 4); F('#3e6c2a', 11, 3, 1, 3); break;
    case '"': grass(gb); F('#f2e6a0', 4, 5, 2, 2); F('#e98aa8', 10, 10, 2, 2); F('#ffffff', 12, 3, 1, 1); break;
    case 'g': grass(GLADE.grass, '#7cc85a', '#b4ec8a'); break;
    case 'f': { grass(GLADE.grass2, '#86d062', '#c4f29a'); const fl = GLADE.flowers;
      for (let i = 0; i < 3; i++) { const c = fl[(hash(x, y, i + 3) * fl.length) | 0], a = 2 + (hash(x, y, i) * 11 | 0), b = 2 + (hash(y, x, i) * 11 | 0); F('#3e8a2a', a, b + 2, 1, 2); F(c, a - 1, b, 3, 2); F(c, a, b - 1, 1, 1); F('#fff6b0', a, b, 1, 1); } break; }
    case '=': F('#c7a46c', 0, 0, 16, 16); for (let i = 0; i < 5; i++) F(i % 2 ? '#b08c58' : '#dcbd86', hash(x, y, i) * 15 | 0, hash(y, x, i) * 15 | 0, 2, 1); break;
    case 'T': grass(gb); F('#5b3a1e', 6, 10, 4, 6); F(deep ? '#1f4a1c' : '#2a5a24', 1, 3, 14, 8); F(deep ? '#1f4a1c' : '#2a5a24', 3, 1, 10, 11); F(deep ? '#2a5e26' : '#3a7a32', 3, 2, 8, 5); F(deep ? '#3a7a32' : '#4e9440', 4, 2, 3, 2); F('#183c16', 2, 9, 12, 2); break;
    case '~': F('#3a7cc0', 0, 0, 16, 16); F('#6aa6dc', (hash(x, y) * 10) | 0, 4, 4, 1); F('#6aa6dc', ((hash(y, x) * 10) | 0) + 2, 11, 4, 1); break;
    case 'r': grass(gb); F('#7a7672', 2, 5, 12, 9); F('#97928c', 4, 5, 6, 3); F('#5a5652', 2, 12, 12, 2); break;
    case 's': F('#d8c48a', 0, 0, 16, 16); for (let i = 0; i < 4; i++) F(i % 2 ? '#c4ae72' : '#e8d8a8', hash(x, y, i) * 14 | 0, hash(y, x, i) * 14 | 0, 2, 1); break;
    case '#': F('#2e2723', 0, 0, 16, 16); F('#4a3f38', 1, 1, 6, 5); F('#3c332d', 8, 7, 7, 6); F('#5a4c43', 2, 1, 3, 1); break;
    case '_': F('#4c4239', 0, 0, 16, 16); for (let i = 0; i < 4; i++) F('#5c5047', hash(x, y, i) * 15 | 0, hash(y, x, i) * 15 | 0, 2, 1); break;
    case 'C': F('#7a2430', 0, 0, 16, 16); F('#8c2c3a', 1, 1, 14, 14); if (y % 2 === 0) F('#c9a44a', 0, 14, 16, 1); F('#a33a48', 7, 4, 2, 6); break;
    case 'W':
      if (theme === 'kitchen' || theme === 'hut') { F('#6a4a2a', 0, 0, 16, 16); F('#7a5634', 0, 0, 16, 7); F('#5a3a1e', 7, 0, 1, 16); F('#4a2e16', 0, 14, 16, 2); }
      else if (theme === 'forge') { F('#5a524a', 0, 0, 16, 16); F('#6a625a', 1, 1, 6, 5); F('#6a625a', 9, 1, 6, 5); F('#6a625a', 4, 8, 7, 5); F('#3e3832', 0, 14, 16, 2); }
      else if (theme === 'sanitary') { F('#cfe0e6', 0, 0, 16, 16); F('#b8ccd4', 0, 7, 16, 1); F('#b8ccd4', 7, 0, 1, 16); F('#3a6a9a', 0, 13, 16, 3); }
      else if (theme === 'tent') { F('#f4f1e8', 0, 0, 16, 16); F('#ddd7c6', 0, 12, 16, 4); F('#e6e0d0', 7, 0, 2, 12); }
      else { F('#f2ece0', 0, 0, 16, 16); F('#d8d0bc', 0, 13, 16, 3); F('#2f7a5a', 0, 11, 16, 2); F('#e6c35a', 6, 4, 4, 4); }
      break;
    case 'k': F('#8a6440', 0, 0, 16, 16); F('#7a5634', 0, y % 2 ? 7 : 15, 16, 1); F('#9a7450', (x * 5) % 16, 2, 3, 1); F('#6a4a2a', (x * 3 + y * 7) % 16, y % 2 ? 6 : 14, 1, 1); break;
    case 'q': F('#6e6a64', 0, 0, 16, 16); F('#5e5a54', 0, 7, 16, 1); F('#5e5a54', (y % 2) * 8, 0, 1, 7); F('#5e5a54', (y % 2) * 8 + 4, 8, 1, 8); break;
    case 'z': F('#e8eef0', 0, 0, 16, 16); F('#c8d4d8', 0, 7, 16, 1); F('#c8d4d8', 7, 0, 1, 16); F('#c8d4d8', 0, 15, 16, 1); F('#c8d4d8', 15, 0, 1, 16); break;
    case 'n': F('#e2dcc8', 0, 0, 16, 16); F('#d4cdb6', 0, 10, 16, 1); F('#d4cdb6', (x * 7) % 16, 3, 2, 1); break;
    case 'B': F('#55595e', 0, 0, 16, 16); F('#6a6e73', 0, 0, 16, 2); F('#3e4246', 0, 14, 16, 2); F('#8a8e92', 3, 6, 1, 1); F('#8a8e92', 12, 6, 1, 1); break;
    case 'b': F('#7f8285', 0, 0, 16, 16); F('#74777a', 0, 0, 16, 1); F('#74777a', 0, 0, 1, 16); if (hash(x, y) < 0.25) F('#5e6164', 4, 6, 6, 1); break;
    case 'D': if (FLOOR_OF[theme]) return drawTile(g, FLOOR_OF[theme], x, y, theme); F('#4c4239', 0, 0, 16, 16); F('#3a2e26', 2, 0, 12, 3); break;
    default: grass(gb);
  }
}

/* -------------------------------------------------------------- builders */
const grid = (w, h, ch) => Array.from({ length: h }, () => Array(w).fill(ch));
const fromStrings = (rows) => rows.map((r) => [...r]);
function carve(t, x0, y0, x1, y1, ch, wide = 1) { // L-förmiger Gang
  const set = (x, y) => { for (let i = 0; i < wide; i++) for (let j = 0; j < wide; j++) if (t[y + j] && t[y + j][x + i] !== undefined && t[y + j][x + i] !== '~') t[y + j][x + i] = ch; };
  let x = x0, y = y0; while (x !== x1) { set(x, y); x += Math.sign(x1 - x); } while (y !== y1) { set(x, y); y += Math.sign(y1 - y); } set(x, y);
}
const disc = (t, cx, cy, r, f) => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + 1 && t[cy + y] && t[cy + y][cx + x] !== undefined) t[cy + y][cx + x] = f(cx + x, cy + y); };
function reachable(m, sx, sy, extraSolid) { // Flood-Fill über begehbare Kacheln (ohne dynamische Sperren)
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
const HATCH = [43, 30];
const FIELD = { x0: 24, y0: 38, x1: 44, y1: 45, gy0: 40, gy1: 42 };
const TENT_POS = Array.from({ length: D.TENTS.count }, (_, i) => [D.TENTS.column.x, D.TENTS.column.y0 + i * (D.TENTS.h + D.TENTS.column.gap)]);
const HUTS = [['hut1', 16, 24], ['hut2', 22, 24], ['hut3', 16, 31], ['hut4', 22, 31]];

/* ---- Lager: 64 × 52 ---- */
function buildCamp() {
  const { w, h } = D.WORLD.camp, t = grid(w, h, '.'), rnd = seeded(7);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const r = rnd(); t[y][x] = r < 0.14 ? ',' : r < 0.19 ? '"' : '.'; }
  for (let x = 0; x < w; x++) { t[0][x] = 'T'; if (rnd() < 0.6) t[1][x] = 'T'; t[47][x] = 's'; for (let y = 48; y < h; y++) t[y][x] = '~'; }
  for (let y = 0; y < 47; y++) { t[y][0] = t[y][1] = t[y][2] = 'T'; if (rnd() < 0.5) t[y][3] = 'T'; t[y][w - 1] = 'T'; if (rnd() < 0.5) t[y][w - 2] = 'T'; }
  for (let y = 3; y <= 8; y++) for (let x = 57; x <= 60; x++) t[y][x] = '.';                 // das versteckte Eck des Händlers
  for (let y = 16; y <= 24; y++) for (let x = 28; x <= 38; x++) t[y][x] = '=';                // Hauptplatz
  carve(t, 31, 0, 31, 37, '=', 2);                                                           // Nord-Süd-Achse zum Waldausgang
  carve(t, 9, 4, 9, 36, '=');                                                                // Weg an den Teilnehmer-Zelten
  carve(t, 0, 4, 9, 4, '=');                                                                 // links am Moschee-Zelt vorbei zur Lichtung
  carve(t, 9, 13, 52, 13, '='); carve(t, 17, 12, 17, 13, '='); carve(t, 40, 12, 40, 13, '='); carve(t, 52, 12, 52, 13, '=');
  carve(t, 9, 20, 28, 20, '='); carve(t, 38, 20, 60, 20, '='); carve(t, 53, 20, 53, 23, '=');
  carve(t, 9, 28, 31, 28, '='); carve(t, 9, 35, 31, 35, '='); carve(t, 31, 33, 44, 33, '=');
  for (const [, x, y] of HUTS) for (let i = 0; i < 4; i++) if (t[y - 1] && t[y - 1][x + i] === 'T') t[y - 1][x + i] = '.';
  const B = D.BUILDINGS, objs = [
    { k: 'field', x: FIELD.x0, y: FIELD.y0, w: FIELD.x1 - FIELD.x0 + 1, h: FIELD.y1 - FIELD.y0 + 1, deco: true },
    { k: 'mtent', b: 'mosque', x: 14, y: 6, w: B.mosque.w, h: B.mosque.h, door: [17, 11], out: [17, 12], inner: 'mosque', gate: 'mosqueIn' },
    { k: 'house', b: 'kitchen', x: 36, y: 6, w: B.kitchen.w, h: B.kitchen.h, door: [40, 11], out: [40, 12], inner: 'kitchen' },
    { k: 'sanitary', b: 'sanitary', x: 48, y: 7, w: B.sanitary.w, h: B.sanitary.h, door: [52, 11], out: [52, 12], inner: 'sanitary' },
    { k: 'forge2', b: 'forge', x: 36, y: 28, w: B.forge.w, h: B.forge.h, door: [39, 32], out: [39, 33], inner: 'forge' },
    ...HUTS.map(([id, x, y]) => ({ k: 'hut', b: id, x, y, w: B[id].w, h: B[id].h, door: [x + 2, y + 3], out: [x + 2, y + 4], inner: id, gate: B[id].locked ? 'hutLocked' : null })),
    ...TENT_POS.map(([x, y], i) => ({ k: 'wtent', x, y, w: D.TENTS.w, h: D.TENTS.h, door: [x + 2, y + 2], out: [x + 2, y + 3], inner: 'tent' + i })),
    { k: 'car', x: 46, y: 16, w: 4, h: 2 }, { k: 'bin', id: 'bin', x: 45, y: 11, w: 1, h: 1 },
    { k: 'board', x: 34, y: 17, w: 1, h: 1 }, { k: 'flag', x: 29, y: 17, w: 1, h: 1 },
    { k: 'fire', x: 52, y: 26, w: 3, h: 3 }, { k: 'bench', x: 51, y: 24, w: 5, h: 1 }, { k: 'bench', x: 51, y: 30, w: 5, h: 1 },
    { k: 'benchv', x: 49, y: 26, w: 1, h: 3 }, { k: 'benchv', x: 57, y: 26, w: 1, h: 3 },
    { k: 'goal', x: FIELD.x0 - 1, y: FIELD.gy0, w: 1, h: 3 }, { k: 'goal', x: FIELD.x1 + 1, y: FIELD.gy0, w: 1, h: 3, right: true },
    { k: 'reeds', id: 'reeds', x: 12, y: 47, w: 2, h: 1 },
  ];
  const warps = [{ x: 31, y: 0, to: 'forest', tx: 25, ty: 38, dir: 'up', gate: 'forest' }, { x: 32, y: 0, to: 'forest', tx: 26, ty: 38, dir: 'up', gate: 'forest' },
    { x: HATCH[0], y: HATCH[1], to: 'bunker', tx: 3, ty: 11, dir: 'up', gate: 'bunker', when: 'revealed' },
    { x: 0, y: 4, to: 'clearing', tx: 18, ty: 7, dir: 'left' }];
  for (const o of objs) if (o.inner) { const s = o.b ? D.interiorSize(o.w, o.h) : D.interiorSize(D.TENTS.w, D.TENTS.h);
    warps.push({ x: o.door[0], y: o.door[1], to: o.inner, tx: Math.floor(s.w / 2), ty: s.h - 2, dir: 'up', gate: o.gate || null }); }
  return { id: 'camp', name: D.WORLD.camp.name, w, h, t, objs, theme: 'camp', warps, field: FIELD, hatch: HATCH,
    zones: [{ id: 'plaza', x: 28, y: 16, w: 11, h: 9 }, { id: 'tents', x: 3, y: 6, w: 8, h: 31 }, { id: 'huts', x: 15, y: 23, w: 13, h: 13 }, { id: 'kitchen', x: 35, y: 5, w: 11, h: 9 },
      { id: 'mosque', x: 13, y: 5, w: 8, h: 9 }, { id: 'campfire', x: 48, y: 22, w: 11, h: 10 }, { id: 'field', x: 22, y: 37, w: 25, h: 10 }, { id: 'lake', x: 0, y: 46, w: 64, h: 6 }] };
}

/* ---- Innenräume: Maß = DATA.interiorSize(Außenmaß), Tür unten mittig ---- */
function room(id, name, w, h, floor, theme, objs, out, extra = {}) {
  const t = grid(w, h, floor);
  for (let x = 0; x < w; x++) { t[0][x] = 'W'; t[h - 1][x] = 'W'; } for (let y = 0; y < h; y++) { t[y][0] = 'W'; t[y][w - 1] = 'W'; }
  const dx = Math.floor(w / 2); t[h - 1][dx] = 'D';
  return { id, name, w, h, t, theme, interior: true, objs, qspots: extra.qspots || [], entry: { x: dx, y: h - 2 },
    warps: [{ x: dx, y: h - 1, to: 'camp', tx: out[0], ty: out[1], dir: 'down', gate: extra.gate || null }] };
}
function buildInteriors(camp) {
  const L = [], B = D.BUILDINGS, out = (inner) => camp.objs.find((o) => o.inner === inner).out, sz = (b) => D.interiorSize(B[b].w, B[b].h);
  { const { w, h } = sz('mosque'); // 6×6 → 11×11: ruhige Rückzugs- und Story-Zone
    L.push(room('mosque', B.mosque.name, w, h, 'C', 'mosque', [
      { k: 'rug', x: 1, y: 7, w: 3, h: 3, deco: true }, { k: 'mihrab', x: 4, y: 0, w: 2, h: 1, deco: true },
      { k: 'shelf', x: 1, y: 1, w: 2, h: 1 }, { k: 'shelf', x: 8, y: 1, w: 2, h: 1 }, { k: 'lectern', x: 8, y: 3, w: 1, h: 1 },
      { k: 'mats', x: 1, y: 8, w: 2, h: 2 }, { k: 'basin', id: 'basin', x: 7, y: 8, w: 2, h: 1 }, { k: 'closet', id: 'closet_mosque', x: 9, y: 6, w: 1, h: 2 }],
    out('mosque'), { qspots: [{ id: 'dust1', x: 3, y: 5 }, { id: 'dust2', x: 7, y: 6 }, { id: 'dust3', x: 4, y: 8 }], gate: 'mosqueOut' })); }
  { const { w, h } = sz('kitchen'); // 9×6 → 16×11
    L.push(room('kitchen', B.kitchen.name, w, h, 'k', 'kitchen', [
      { k: 'stove', id: 'stove', x: 1, y: 1, w: 3, h: 1 }, { k: 'stove', x: 4, y: 1, w: 2, h: 1 }, { k: 'counter', x: 6, y: 1, w: 4, h: 1 }, { k: 'pantry', id: 'pantry', x: 11, y: 1, w: 4, h: 1 },
      { k: 'pantry', x: 1, y: 3, w: 1, h: 3 }, { k: 'dtable', x: 3, y: 5, w: 4, h: 2 }, { k: 'dtable', x: 9, y: 5, w: 4, h: 2 },
      { k: 'dtable', x: 3, y: 8, w: 4, h: 1 }, { k: 'dtable', x: 10, y: 8, w: 4, h: 1 }, { k: 'barrel', x: 14, y: 7, w: 1, h: 1 }, { k: 'barrel', x: 14, y: 8, w: 1, h: 1 }], out('kitchen'))); }
  { const { w, h } = sz('forge'); // 7×5 → 13×9, mit Lager-Truhe
    L.push(room('forge', B.forge.name, w, h, 'q', 'forge', [
      { k: 'furnace', x: 1, y: 1, w: 3, h: 2 }, { k: 'anvil', x: 5, y: 2, w: 2, h: 1 }, { k: 'anvil', x: 8, y: 2, w: 2, h: 1 }, { k: 'trough', x: 10, y: 1, w: 2, h: 1 },
      { k: 'rack', x: 1, y: 4, w: 1, h: 3 }, { k: 'rack', x: 11, y: 4, w: 1, h: 3 }, { k: 'chest', x: 9, y: 6, w: 2, h: 1 }, { k: 'crate', x: 2, y: 6, w: 1, h: 1 }, { k: 'crate', x: 3, y: 6, w: 1, h: 1 }], out('forge'))); }
  { const { w, h } = sz('sanitary'); // 8×5 → 14×9: einzelne Toiletten- und Duschkabinen
    L.push(room('sanitary', B.sanitary.name, w, h, 'z', 'sanitary', [
      ...[1, 3, 5, 7].map((x, i) => ({ k: 'stall', id: 't' + (i + 1), x, y: 1, w: 2, h: 3 })),
      { k: 'closet', id: 'closet_san', x: 10, y: 1, w: 2, h: 2 }, { k: 'sink', x: 12, y: 3, w: 1, h: 1 }, { k: 'sink', x: 12, y: 4, w: 1, h: 1 },
      ...[1, 3, 9, 11].map((x) => ({ k: 'shower', x, y: 5, w: 2, h: 3 }))], out('sanitary'))); }
  { const hut = (id, objs, extra) => { const { w, h } = sz(id); L.push(room(id, B[id].name, w, h, 'k', 'hut', objs, out(id), extra)); };
    hut('hut1', [{ k: 'desk', x: 2, y: 1, w: 3, h: 1 }, { k: 'shelf', x: 6, y: 1, w: 2, h: 1 }, { k: 'map', x: 1, y: 3, w: 1, h: 2 }, { k: 'cot', x: 6, y: 3, w: 1, h: 2 }]);
    hut('hut2', [{ k: 'cot', x: 1, y: 1, w: 1, h: 2 }, { k: 'cot', x: 3, y: 1, w: 1, h: 2 }, { k: 'cot', x: 5, y: 1, w: 1, h: 2 }, { k: 'medshelf', x: 7, y: 1, w: 1, h: 2 }, { k: 'rug', x: 2, y: 4, w: 4, h: 1, deco: true }]);
    hut('hut3', [{ k: 'bed', id: 'ownbed', x: 1, y: 1, w: 1, h: 2, own: true }, { k: 'pack', x: 3, y: 1, w: 1, h: 1, c: '#3a6a9a' }, { k: 'desk', x: 5, y: 1, w: 2, h: 1 }, { k: 'shelf', x: 7, y: 3, w: 1, h: 1 }]);
    hut('hut4', [{ k: 'bed', x: 1, y: 1, w: 1, h: 2 }, { k: 'notes', id: 'tarek_notes', x: 4, y: 1, w: 2, h: 1 }, { k: 'crate', x: 7, y: 1, w: 1, h: 1 }, { k: 'crate', x: 7, y: 2, w: 1, h: 1 }, { k: 'mark', x: 3, y: 4, w: 1, h: 1, deco: true }]); }
  { const { w, h } = D.interiorSize(D.TENTS.w, D.TENTS.h); // 4×3 → 7×5, 7 weiße Teilnehmer-Zelte
    TENT_POS.forEach((_, i) => {
      const messIdx = D.TENTS.messy.indexOf(i), mess = messIdx >= 0 ? 'mess' + (messIdx + 1) : null, cols = ['#3a6a9a', '#8a3a3a', '#3a7a4a', '#8a6a2a', '#5a3a7a', '#2a6a6a', '#6a6a6a'];
      const objs = [1, 2, 5].map((x, j) => ({ k: 'bag', x, y: 1, w: 1, h: 2, c: cols[(i + j * 3) % cols.length] })); // 3 Schlafsäcke
      objs.push({ k: 'pack', x: 3, y: 1, w: 1, h: 1, c: ['#c9573a', '#3a8ac9', '#5a8a3a'][i % 3] });
      if (mess) objs.push({ k: 'mess', id: mess, x: 4, y: 3, w: 2, h: 1 }); else objs.push({ k: 'pack', x: 4, y: 1, w: 1, h: 1, c: ['#e6c35a', '#7a5a9a', '#c94a6a'][i % 3] });
      L.push(room('tent' + i, `Teilnehmer-Zelt ${i + 1}`, w, h, 'n', 'tent', objs, out('tent' + i)));
    }); }
  return L;
}

/* ---- Wald: 52 × 40 — Höhlen-Eingang im Nordwesten, Norden → oberer Wald, Osten → Tiefer Wald (nach Einsturz B) ---- */
function buildForest() {
  const { w, h } = D.WORLD.maps.forest, t = grid(w, h, 'T'), rnd = seeded(42);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const r = rnd(); t[y][x] = r < 0.38 ? 'T' : r < 0.52 ? ',' : r < 0.55 ? 'r' : '.'; }
  const pts = [[25, 39], [25, 30], [25, 24], [12, 20], [6, 7], [12, 20], [25, 24], [26, 8], [26, 0], [26, 8], [25, 24], [40, 18], [50, 18]];
  for (let i = 0; i < pts.length - 1; i++) carve(t, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], '.', 2);
  for (const [cx, cy, r] of [[25, 24, 4], [40, 18, 3], [12, 20, 3], [26, 9, 3], [34, 30, 3]]) disc(t, cx, cy, r, (x, y) => (hash(x, y) < 0.2 ? '"' : '.'));
  carve(t, 25, 26, 34, 30, '.', 2);
  for (let x = 4; x <= 8; x++) for (let y = 3; y <= 8; y++) t[y][x] = '.';
  const kinds = ['Waldkräuter', 'Beeren', 'Pilze'], spots = [];
  [[22, 33], [28, 31], [21, 26], [29, 22], [14, 18], [10, 23], [8, 11], [24, 12], [29, 9], [37, 16], [42, 20], [33, 28], [36, 31], [16, 21], [27, 19]].forEach(([x, y], i) => { t[y][x] = '.'; spots.push({ x, y, item: kinds[i % 3] }); });
  const m = { id: 'forest', name: D.WORLD.maps.forest.name, w, h, t, theme: 'forest', spots, objs: [{ k: 'cave', x: 5, y: 3, w: 3, h: 2, door: [6, 4] }],
    dyn: [{ k: 'roots', x: 49, y: 17, w: 2, h: 3, lockedUntil: 'deepforest' }],
    warps: [{ x: 25, y: 39, to: 'camp', tx: 31, ty: 1, dir: 'down' }, { x: 26, y: 39, to: 'camp', tx: 32, ty: 1, dir: 'down' },
      { x: 26, y: 0, to: 'upperforest', tx: 19, ty: 28, dir: 'up' }, { x: 27, y: 0, to: 'upperforest', tx: 20, ty: 28, dir: 'up' },
      { x: 6, y: 4, to: 'cave', tx: 13, ty: 41, dir: 'up', gate: 'cave' },
      { x: 51, y: 18, to: 'deepforest', tx: 1, ty: 16, dir: 'right', when: 'open:deepforest' }, { x: 51, y: 19, to: 'deepforest', tx: 1, ty: 17, dir: 'right', when: 'open:deepforest' }],
    spawns: [[25, 33, 'forest_edge'], [20, 30, 'forest_edge'], [31, 32, 'forest_edge'], [12, 20, 'forest_mid'], [23, 21, 'forest_mid'], [36, 16, 'forest_mid'], [18, 12, 'forest_mid'],
      [40, 18, 'forest_deep'], [44, 13, 'forest_deep'], [30, 8, 'forest_deep'], [34, 30, 'forest_mid']] };
  t[18][51] = t[19][51] = '.'; t[18][50] = t[19][50] = '.'; for (let y = 17; y <= 19; y++) t[y][49] = '.';
  t[0][26] = t[0][27] = '.'; t[39][25] = t[39][26] = '.';
  let seen = reachable(m, 25, 38); for (const s of spots) if (!seen.has(s.x + ',' + s.y)) { carve(t, s.x, s.y, 25, 24, '.'); seen = reachable(m, 25, 38); }
  return m;
}

/* ---- Oberer Wald: 40 × 30 — die Blumenlichtung (Schutzzone) mit dem Eremiten ---- */
function buildUpperForest() {
  const { w, h } = D.WORLD.maps.upperforest, t = grid(w, h, 'T'), rnd = seeded(77), Z = D.SAFE_ZONES.flowerglade;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const r = rnd(); t[y][x] = r < 0.42 ? 'T' : r < 0.55 ? ',' : '.'; }
  carve(t, 19, 29, 19, 16, '.', 2); carve(t, 19, 20, 7, 20, '.', 2); carve(t, 19, 20, 32, 20, '.', 2); carve(t, 8, 20, 8, 9, '.', 2); carve(t, 32, 20, 32, 8, '.', 2);
  disc(t, 8, 9, 2, () => '.'); disc(t, 32, 8, 2, () => '.');
  for (let y = Z.y; y < Z.y + Z.h; y++) for (let x = Z.x; x < Z.x + Z.w; x++) { const dx = (x - (Z.x + Z.w / 2 - 0.5)) / (Z.w / 2), dy = (y - (Z.y + Z.h / 2 - 0.5)) / (Z.h / 2);
    if (dx * dx + dy * dy <= 1.15) t[y][x] = hash(x, y, 5) < 0.42 ? 'f' : 'g'; }
  t[29][19] = t[29][20] = '.';
  return { id: 'upperforest', name: D.WORLD.maps.upperforest.name, w, h, t, theme: 'upper', safe: [{ id: 'flowerglade', x: Z.x, y: Z.y, w: Z.w, h: Z.h }],
    objs: [{ k: 'bigtree', x: 18, y: 5, w: 3, h: 3 }],
    warps: [{ x: 19, y: 29, to: 'forest', tx: 26, ty: 1, dir: 'down' }, { x: 20, y: 29, to: 'forest', tx: 27, ty: 1, dir: 'down' }],
    spawns: [[8, 20, 'forest_mid'], [31, 20, 'forest_mid'], [8, 10, 'forest_mid'], [32, 9, 'forest_deep'], [19, 25, 'forest_edge']] };
}

/* ---- Tiefer Wald: 44 × 34 — erst nach dem Einsturz in den Wurzelgängen erreichbar; hier liegt der Eingang zum alten Stollen ---- */
function buildDeepForest() {
  const { w, h } = D.WORLD.maps.deepforest, t = grid(w, h, 'T'), rnd = seeded(91);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const r = rnd(); t[y][x] = r < 0.48 ? 'T' : r < 0.6 ? ',' : r < 0.63 ? 'r' : '.'; }
  const pts = [[0, 16], [10, 16], [16, 26], [28, 24], [36, 12], [38, 6], [36, 12], [22, 8], [10, 16]];
  for (let i = 0; i < pts.length - 1; i++) carve(t, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], '.', 2);
  for (const [cx, cy, r] of [[16, 26, 3], [28, 24, 3], [22, 8, 3], [36, 11, 2]]) disc(t, cx, cy, r, () => '.');
  t[16][0] = t[17][0] = '.';
  return { id: 'deepforest', name: D.WORLD.maps.deepforest.name, w, h, t, theme: 'deep',
    objs: [{ k: 'stollen', x: 37, y: 4, w: 3, h: 2, door: [38, 5] }],
    chests: [{ id: 'd1', x: 16, y: 28, items: { 'Wildhonig': 2, 'Kronkorken': 2 } }],
    warps: [{ x: 0, y: 16, to: 'forest', tx: 50, ty: 18, dir: 'left' }, { x: 0, y: 17, to: 'forest', tx: 50, ty: 19, dir: 'left' },
      { x: 38, y: 5, to: 'cave', tx: 57, ty: 41, dir: 'up', gate: 'stollen' }],
    spawns: [[12, 16, 'forest_deep'], [17, 25, 'forest_deep'], [28, 23, 'forest_deep'], [22, 9, 'forest_deep'], [35, 13, 'forest_deep']] };
}

/* ---- Lichtung im Westen (wie V5) ---- */
function buildClearing() {
  const w = 20, h = 14, t = grid(w, h, '.'), rnd = seeded(23);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const r = rnd(); t[y][x] = r < 0.15 ? ',' : r < 0.2 ? '"' : '.'; }
  for (let x = 0; x < w; x++) { t[0][x] = 'T'; t[h - 1][x] = 'T'; if (rnd() < 0.5) t[1][x] = 'T'; if (rnd() < 0.5) t[h - 2][x] = 'T'; }
  for (let y = 0; y < h; y++) { t[y][0] = 'T'; t[y][w - 1] = 'T'; if (rnd() < 0.5) t[y][1] = 'T'; }
  for (const [x, y] of [[3, 3], [4, 11], [17, 11], [2, 6], [13, 2]]) t[y][x] = 'T';
  carve(t, 12, 7, 19, 7, '=');
  return { id: 'clearing', name: D.WORLD.maps.clearing.name, w, h, t, theme: 'forest', objs: [{ k: 'spring', id: 'spring', x: 15, y: 11, w: 2, h: 1 }, { k: 'block', x: 8, y: 7, w: 1, h: 1 }],
    logs: [{ id: 'l1', x: 4, y: 8 }, { id: 'l2', x: 9, y: 4 }, { id: 'l3', x: 11, y: 10 }], stump: { x: 6, y: 5 }, pile: { x: 15, y: 3 },
    warps: [{ x: 19, y: 7, to: 'camp', tx: 1, ty: 4, dir: 'right' }] };
}

/* ---- Höhlenlabyrinth: 60 × 44, drei Irrgarten-Abschnitte ----
   A Vorhöhle (unten links, Eingang)  ·  B Wurzelgänge (oben links, hinter Geröll)  ·  C alter Stollen (rechts, vom Tiefen Wald aus)
   Einsturz A → Geröll zu B weg · Einsturz B → Spalt in den Tiefen Wald · Gitter A↔C mit Bolzenschneider */
function maze(t, x0, y0, x1, y1, rnd) { // Recursive Backtracker auf ungeraden Zellen, plus ein paar Schleifen
  const cells = [], key = (x, y) => x + ',' + y, seen = new Set();
  const start = [x0, y1]; const st = [start]; seen.add(key(...start)); t[start[1]][start[0]] = '_';
  while (st.length) {
    const [cx, cy] = st[st.length - 1], nb = [[2, 0], [-2, 0], [0, 2], [0, -2]].map(([dx, dy]) => [cx + dx, cy + dy]).filter(([x, y]) => x >= x0 && x <= x1 && y >= y0 && y <= y1 && !seen.has(key(x, y)));
    if (!nb.length) { st.pop(); continue; }
    const [nx, ny] = nb[(rnd() * nb.length) | 0]; t[(cy + ny) / 2][(cx + nx) / 2] = '_'; t[ny][nx] = '_'; seen.add(key(nx, ny)); st.push([nx, ny]); cells.push([nx, ny]);
  }
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if ((x + y) % 2 === 1 && t[y][x] === '#' && rnd() < 0.07) { const hor = x % 2 === 0; if ((hor && t[y][x - 1] === '_' && t[y][x + 1] === '_') || (!hor && t[y - 1][x] === '_' && t[y + 1][x] === '_')) t[y][x] = '_'; }
  const dead = []; for (let y = y0; y <= y1; y += 2) for (let x = x0; x <= x1; x += 2) { const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => t[y + dy][x + dx] === '_').length; if (n === 1) dead.push([x, y]); }
  return dead;
}
function buildCave() {
  const { w, h } = D.WORLD.maps.cave, t = grid(w, h, '#'), rnd = seeded(1405);
  const deadA = maze(t, 1, 23, 27, 41, rnd), deadB = maze(t, 1, 1, 27, 21, rnd), deadC = maze(t, 31, 1, 57, 41, rnd);
  t[42][13] = '_'; t[43][13] = 'D'; t[42][57] = '_'; t[43][57] = 'D';           // Eingang A, Eingang C (vom Stollen)
  t[22][25] = '_';                                                             // Geröll-Durchgang A → B (dynamisch gesperrt)
  for (const x of [28, 29, 30]) t[31][x] = '_';                                // Gitter-Gang A ↔ C
  const ends = { A: [25, 23], B: [1, 1], C: [31, 1] };
  const pick = (list, avoid) => { const c = list.filter(([x, y]) => !avoid.some(([ax, ay]) => Math.abs(ax - x) + Math.abs(ay - y) < 4)); return c.length ? c[(rnd() * c.length) | 0] : list[0]; };
  const used = [ends.A, ends.B, ends.C, [13, 41], [57, 41]];
  const take = (list) => { const p = pick(list, used); used.push(p); return p; };
  const c1 = take(deadA), vein = take(deadA), c2 = take(deadB), bear = take(deadB), c3 = take(deadB), c4 = take(deadC), c5 = take(deadC);
  const spawnIn = (x0, y0, x1, y1, n, zone) => { const out = []; for (let i = 0; i < 400 && out.length < n; i++) { const x = x0 + 2 * ((rnd() * ((x1 - x0) / 2 + 1)) | 0), y = y0 + 2 * ((rnd() * ((y1 - y0) / 2 + 1)) | 0);
    if (t[y][x] === '_' && !used.some(([ux, uy]) => Math.abs(ux - x) + Math.abs(uy - y) < 5) && !out.some(([ox, oy]) => Math.abs(ox - x) + Math.abs(oy - y) < 6)) out.push([x, y, zone]); } return out; };
  return { id: 'cave', name: D.WORLD.maps.cave.name, w, h, t, theme: 'cave', dark: true, objs: [],
    sections: [{ id: 'A', x: 0, y: 22, w: 29, h: 22 }, { id: 'B', x: 0, y: 0, w: 29, h: 22 }, { id: 'C', x: 30, y: 0, w: 30, h: 44 }],
    rubble: { B: [[25, 22]] }, gates: [{ id: 'gitter1', x: 29, y: 31 }],
    qspots: [{ id: 'lab_a_end', x: ends.A[0], y: ends.A[1], art: 'stone', section: 'A' }, { id: 'lab_b_end', x: ends.B[0], y: ends.B[1], art: 'stone', section: 'B' }, { id: 'lab_c_end', x: ends.C[0], y: ends.C[1], art: 'stone', section: 'C' }],
    chests: [{ id: 'c1', x: c1[0], y: c1[1], items: { 'Altmetall': 2, 'Fackel': 1 } }, { id: 'c2', x: c2[0], y: c2[1], items: { 'Altmetall': 1, 'Kräutertee': 1 }, backpack: true },
      { id: 'c3', x: c3[0], y: c3[1], items: { 'Altmetall': 3, 'Kronkorken': 2 }, needBear: true }, { id: 'c4', x: c4[0], y: c4[1], items: { 'Altmetall': 2, 'Kronkorken': 3 } },
      { id: 'c5', x: c5[0], y: c5[1], items: { 'Pechfackel': 1, 'Kräutertee': 1 } }],
    vein: { x: vein[0], y: vein[1] }, bear: { x: bear[0], y: bear[1] },
    warps: [{ x: 13, y: 43, to: 'forest', tx: 6, ty: 5, dir: 'down' }, { x: 57, y: 43, to: 'deepforest', tx: 38, ty: 6, dir: 'down' },
      { x: 1, y: 0, to: 'deepforest', tx: 10, ty: 17, dir: 'up', when: 'open:deepforest' }],
    spawns: [...spawnIn(1, 23, 27, 41, 4, 'cave_A'), ...spawnIn(1, 1, 27, 21, 4, 'cave_B'), ...spawnIn(31, 1, 57, 41, 5, 'cave_C')] };
}

/* ---- Bunker (wie V5) ---- */
function buildBunker() {
  const t = fromStrings(['BBBBBBBBBBBBBBBBBBBBBB', 'BbbbbbbbBBBBBbbbbbbbbB', 'BbbbbbbbBBBBBbbbbbbbbB', 'BbbbbbbbbbbbbbbbbbbbbB', 'BbbbbbbbBBBBBbbbbbbbbB',
    'BBBBBBBBBBBBBBBBBbBBBB', 'BBBBBBBBBBBBBBBBBbBBBB', 'BBBBBBBBBBBBBBBBBbBBBB', 'BbbbbbbbBBBBBbbbbbbbbB', 'BbbbbbbbbbbbbbbbbbbbbB',
    'BbbbbbbbBBBBBbbbbbbbbB', 'BbbbbbbbBBBBBbbbbbbbbB', 'BbbbbbbbBBBBBbbbbbbbbB', 'BBBDBBBBBBBBBBBBBBBBBB']);
  return { id: 'bunker', name: D.WORLD.maps.bunker.name, w: 22, h: 14, t, theme: 'bunker', dark: true, objs: [{ k: 'cage', x: 1, y: 1, w: 2, h: 1 }],
    triggers: [{ id: 'b1', x: 10, y: 9, foes: [['human', 7]], text: 'Eine einzelne Gestalt tritt aus dem Dunkel. Ein ganz normaler Mann — bis auf die tiefrot glühenden Augen.' },
      { id: 'b2', x: 17, y: 6, foes: [['bear', 6], ['wolf', 6]], text: 'Ein Brüllen hallt durch den Schacht!' }],
    warps: [{ x: 3, y: 13, to: 'camp', tx: HATCH[0] + 1, ty: HATCH[1], dir: 'right', gate: 'bunkerOut' }] };
}

/* ------------------------------------------------------------- registry */
function init() {
  const camp = buildCamp();
  for (const m of [camp, ...buildInteriors(camp), buildForest(), buildUpperForest(), buildDeepForest(), buildClearing(), buildCave(), buildBunker()]) {
    m.objs = m.objs || []; m.warps = m.warps || []; m.dyn = m.dyn || []; m.qspots = m.qspots || []; MAPS[m.id] = m;
  }
  // Spawnpunkte, die im Dickicht liegen, auf das nächste begehbare Feld setzen
  const starts = { forest: [25, 38], upperforest: [19, 28], deepforest: [1, 16] };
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
const dg = (S) => (S.dungeon = S.dungeon || { opened: ['A'], gates: [], cleared: [] });
const isOpen = (S, key) => dg(S).opened.includes(key);
function collapse(S, sectionId) { // Abschnitt abgeschlossen → Einsturz öffnet das Nächste; gibt den Einsturz-Text zurück (oder null)
  const sec = D.DUNGEONS.cave.sections.find((s) => s.id === sectionId), d = dg(S);
  if (!sec || d.cleared.includes(sectionId)) return null;
  d.cleared.push(sectionId); if (!d.opened.includes(sec.opens)) d.opened.push(sec.opens);
  WL.map.shake = 900; return sec.collapse;
}
const openGate = (S, id) => { const d = dg(S); if (!d.gates.includes(id)) d.gates.push(id); };
function warpOk(w, S) {
  if (!w.when) return true;
  if (w.when === 'revealed') return !!S.flags.revealed;
  if (w.when.startsWith('open:')) return isOpen(S, w.when.slice(5));
  return true;
}
const activeWarps = (m, S) => m.warps.filter((w) => warpOk(w, S));
function blocked(m, x, y, S) {
  if (x < 0 || y < 0 || x >= m.w || y >= m.h) return true;
  if (SOLID.has(m.t[y][x])) return true; if (objAt(m, x, y)) return true;
  if (m.chests && m.chests.some((c) => c.x === x && c.y === y)) return true;
  if (m.bear && m.bear.x === x && m.bear.y === y && !S.flags.bear) return true;
  if (m.logs && logsFallen(S) && m.logs.some((l) => !S.flags.logs.includes(l.id) && y === l.y && x >= l.x && x < l.x + 3)) return true;
  if (m.stump && m.stump.x === x && m.stump.y === y) return true;
  if (m.pile && m.pile.y === y && x >= m.pile.x && x < m.pile.x + 2) return true;
  if (m.vein && m.vein.x === x && m.vein.y === y) return true;
  if (m.rubble) for (const k in m.rubble) if (!isOpen(S, k) && m.rubble[k].some(([rx, ry]) => rx === x && ry === y)) return true;
  if (m.gates && m.gates.some((g) => g.x === x && g.y === y && !dg(S).gates.includes(g.id))) return true;
  for (const o of m.dyn) if (o.lockedUntil && !isOpen(S, o.lockedUntil) && x >= o.x && x < o.x + o.w && y >= o.y && y < o.y + o.h) return true;
  return false;
}
function zoneAt(m, x, y) {
  const safe = (m.safe || []).find((z) => x >= z.x && x < z.x + z.w && y >= z.y && y < z.y + z.h);
  const named = (m.zones || []).find((z) => x >= z.x && x < z.x + z.w && y >= z.y && y < z.y + z.h);
  const sec = (m.sections || []).find((z) => x >= z.x && x < z.x + z.w && y >= z.y && y < z.y + z.h);
  return { safe: safe ? safe.id : null, zone: named ? named.id : null, section: sec ? sec.id : null };
}
function placeName(m, x, y) {
  const z = zoneAt(m, x, y);
  if (z.safe) return D.SAFE_ZONES[z.safe].name;
  if (z.zone) { const n = D.WORLD.zones.find((q) => q.id === z.zone); if (n) return `${m.name} · ${n.name}`; }
  if (z.section) { const s = D.DUNGEONS.cave.sections.find((q) => q.id === z.section); return `${m.name} · ${s.name}`; }
  return m.name;
}

/* -------------------------------------------------------- object art */
function drawObj(g, o, m, S) {
  const X = o.x * T, Y = o.y * T, W = o.w * T, H = o.h * T, F = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(X + x, Y + y, w, h); };
  const poly = (c, pts) => { g.fillStyle = c; g.beginPath(); pts.forEach(([a, b], i) => (i ? g.lineTo(X + a, Y + b) : g.moveTo(X + a, Y + b))); g.fill(); };
  const doorX = () => (o.door[0] - o.x) * T;
  switch (o.k) {
    /* ---- Lager außen ---- */
    case 'mtent': { // weißes, gemustertes Moschee-Zelt (6 × 6)
      F('rgba(0,0,0,.18)', 4, H - 4, W, 6); F('#f6f3ea', 0, 34, W, H - 34); for (let i = 0; i < W; i += 16) F('#e9e3d2', i, 34, 1, H - 34);
      poly('#ece6d6', [[-6, 38], [W / 2 - 10, 0], [W / 2 + 10, 0], [W + 6, 38]]);
      for (let i = 0; i < 6; i++) { const a = -6 + i * (W + 12) / 6; poly('#2f7a5a', [[W / 2 - 10 + i * 4, 1], [W / 2 - 8 + i * 4, 1], [a + 10, 37], [a + 2, 37]]); }
      F('#2f7a5a', 0, 38, W, 3); for (let i = 6; i < W - 6; i += 12) poly('#e6c35a', [[i, 48], [i + 3, 45], [i + 6, 48], [i + 3, 51]]);
      F('#e6c35a', W / 2 - 1, -12, 2, 14); g.fillStyle = '#e6c35a'; g.beginPath(); g.arc(X + W / 2, Y - 14, 4, 0, 7); g.fill(); g.fillStyle = '#ece6d6'; g.beginPath(); g.arc(X + W / 2 + 2, Y - 15, 3.2, 0, 7); g.fill();
      const dx = doorX(); F('#1f4f3c', dx - 4, H - 30, 24, 30); poly('#2f7a5a', [[dx - 6, H - 30], [dx + 8, H - 40], [dx + 22, H - 30]]); F('#e6c35a', dx + 7, H - 26, 2, 22);
      for (const wx of [8, W - 22]) { F('#c9d8d0', wx, 58, 14, 16); F('#2f7a5a', wx, 56, 14, 2); }
      g.strokeStyle = '#a89e88'; g.lineWidth = 1; g.beginPath(); g.moveTo(X - 10, Y + H); g.lineTo(X + 4, Y + 38); g.moveTo(X + W + 10, Y + H); g.lineTo(X + W - 4, Y + 38); g.stroke(); break; }
    case 'house': {
      F('rgba(0,0,0,.18)', 4, H - 2, W, 5); F('#8a8278', 0, H - 14, W, 14); for (let i = 0; i < W; i += 10) F('#7a7268', i, H - 9, 1, 9);
      F('#a8784a', 0, 22, W, H - 36); for (let i = 0; i < W; i += 8) F('#966a40', i, 22, 1, H - 36);
      poly('#7a3a2e', [[-4, 26], [10, -2], [W - 10, -2], [W + 4, 26]]); for (let r = 4; r < 26; r += 6) F('#6a2e24', 4, r, W - 8, 1);
      F('#6a5a50', W - 26, -14, 10, 16); F('rgba(220,220,220,.5)', W - 24, -22, 6, 5); F('rgba(220,220,220,.35)', W - 20, -30, 8, 6);
      for (const wx of [12, W - 32, W / 2 - 34]) { F('#4a2e18', wx - 1, 31, 20, 16); F('#f2d58a', wx + 1, 33, 16, 12); F('#4a2e18', wx + 8, 33, 2, 12); }
      const dx = doorX(); F('#4a2e18', dx, H - 26, 16, 26); F('#e6c35a', dx + 12, H - 14, 2, 2); F('#e8e0cc', dx - 2, 24, 20, 6); F('#6a4a2a', dx + 3, 25, 10, 1); break; }
    case 'forge2': {
      F('rgba(0,0,0,.18)', 4, H - 2, W, 5); F('#7a7066', 0, 14, W, H - 14);
      for (let r = 14; r < H; r += 6) for (let c = (r / 6) % 2 ? 0 : 6; c < W; c += 12) F('#6a6058', c, r, 11, 1);
      F('#4a4440', -3, 6, W + 6, 10); F('#5a524a', W - 20, -16, 12, 24); F('#ff8a3a', W - 18, -18, 8, 3); F('rgba(255,140,60,.35)', W - 20, -24, 12, 6);
      F('#2a2420', 8, 26, 18, 14); F('#ff6a2a', 10, 30, 14, 8); F('#ffc04a', 14, 32, 6, 4);
      const dx = doorX(); F('#3a2a1a', dx, H - 24, 16, 24); F('#8a8a90', dx + 2, 18, 12, 4); F('#8a8a90', dx + 5, 22, 6, 2); break; }
    case 'sanitary': {
      F('rgba(0,0,0,.18)', 4, H - 2, W, 5); F('#eef0ea', 0, 14, W, H - 14); F('#d8dcd4', 0, H - 6, W, 6);
      F('#3a6a9a', -3, 4, W + 6, 12); F('#2a5a8a', -3, 14, W + 6, 2);
      for (const wx of [8, W - 22]) { F('#bcd4dc', wx, 22, 14, 8); F('#9ab0b8', wx, 25, 14, 1); }
      const dx = doorX(); F('#3a5a7a', dx, H - 26, 16, 26); F('#e6c35a', dx + 12, H - 14, 2, 2);
      F('#ffffff', dx - 22, 30, 14, 14); F('#3a6a9a', dx - 17, 32, 4, 4); F('#3a6a9a', dx - 18, 37, 6, 6);
      F('#ffffff', dx + 24, 30, 14, 14); F('#3a6a9a', dx + 26, 32, 8, 2); for (let i = 0; i < 4; i++) F('#5ab0e0', dx + 27 + i * 2, 36, 1, 6); break; }
    case 'hut': { // Betreuerhütte aus Holz
      F('rgba(0,0,0,.18)', 4, H - 2, W, 5); F('#9a6a40', 0, 18, W, H - 18); for (let r = 22; r < H; r += 6) F('#86592f', 0, r, W, 1);
      poly('#5a3a28', [[-4, 22], [W / 2, -6], [W + 4, 22]]); poly('#6a4630', [[W / 2, -6], [W + 4, 22], [W / 2, 22]]);
      const dx = doorX(); F('#4a2e18', dx, H - 24, 16, 24); F('#e6c35a', dx + 12, H - 12, 2, 2);
      F('#4a2e18', 7, 28, 16, 12); F('#f2d58a', 9, 30, 12, 8);
      if (o.b === 'hut2') { F('#f4f1e8', W - 22, 28, 14, 14); F('#2f8a4a', W - 17, 30, 4, 10); F('#2f8a4a', W - 20, 33, 10, 4); }
      if (o.b === 'hut1') { F('#e8e0cc', W - 24, 30, 18, 8); F('#3a5a7a', W - 21, 32, 12, 1); F('#3a5a7a', W - 21, 35, 9, 1); }
      if (o.b === 'hut3' && S) { poly(G.DATA.CHARS[S.chosen].colors.shirt, [[W / 2 + 1, -14], [W / 2 + 12, -10], [W / 2 + 1, -6]]); F('#5a3a1e', W / 2, -14, 1, 10); }
      break; }
    case 'wtent': {
      F('rgba(0,0,0,.18)', 0, H - 2, W, 4);
      poly('#f4f1e8', [[W / 2, -8], [W + 3, H], [-3, H]]); poly('#dcd6c4', [[W / 2, -8], [W + 3, H], [W / 2 + 2, H]]);
      poly('#bfb8a2', [[W / 2, 10], [W / 2 + 8, H], [W / 2 - 8, H]]); F('#a89e88', W / 2 - 1, -10, 2, 4); break; }
    case 'car': {
      F('rgba(0,0,0,.22)', 2, H - 2, W, 4); F('#4a6a8a', 8, 10, W - 8, 16); F('#5a7a9a', 18, 2, 30, 10); F('#bcd8e8', 22, 4, 10, 7); F('#bcd8e8', 34, 4, 10, 7);
      F('#3a5a7a', 0, 12, 12, 14); F('#2a2a2a', 0, 4, 2, 10); F('#4a6a8a', -2, -2, 14, 4);
      F('#c9a46a', 1, 13, 5, 6); F('#b08a56', 6, 14, 5, 5); F('#d0304a', 2, 19, 3, 4); F('#e6c35a', 6, 20, 4, 3); F('#5ab0ff', 3, 9, 3, 4);
      for (const wx of [12, W - 14]) { g.fillStyle = '#1a1a1a'; g.beginPath(); g.arc(X + wx, Y + 26, 5, 0, 7); g.fill(); F('#8a8a8a', wx - 1, 25, 2, 2); }
      F('#f2d58a', W - 3, 14, 3, 4); break; }
    case 'flag': F('rgba(0,0,0,.2)', 4, 13, 9, 3); F('#cfc6b0', 7, -22, 2, 36); F('#2f7a5a', 9, -22, 14, 9); F('#e6c35a', 13, -19, 3, 3); break;
    case 'bench': F('#5a3a1e', 2, 9, 2, 6); F('#5a3a1e', W - 4, 9, 2, 6); F('#8a6440', 0, 5, W, 5); F('#a07850', 0, 5, W, 1); break;
    case 'benchv': F('#5a3a1e', 9, 2, 6, 2); F('#5a3a1e', 9, H - 4, 6, 2); F('#8a6440', 5, 0, 5, H); F('#a07850', 5, 0, 1, H); break;
    case 'fire': g.fillStyle = 'rgba(40,30,20,.35)'; g.beginPath(); g.arc(X + W / 2, Y + H / 2, 22, 0, 7); g.fill();
      for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; F('#7a7672', W / 2 + Math.cos(a) * 17 - 3, H / 2 + Math.sin(a) * 15 - 2, 6, 5); }
      F('#5a3a1e', 14, 22, 20, 4); F('#4a2e16', 20, 16, 4, 18); F('#2a2420', 18, 20, 12, 8); break;
    case 'field': for (let i = 0; i < o.w; i++) F(i % 2 ? 'rgba(120,190,90,.35)' : 'rgba(90,150,60,.25)', i * T, 0, T, H);
      g.strokeStyle = '#f4f4f0'; g.lineWidth = 2; g.strokeRect(X + 1, Y + 1, W - 2, H - 2); g.beginPath(); g.moveTo(X + W / 2, Y); g.lineTo(X + W / 2, Y + H); g.stroke();
      g.beginPath(); g.arc(X + W / 2, Y + H / 2, 20, 0, 7); g.stroke(); g.strokeRect(X + 1, Y + H / 2 - 28, 32, 56); g.strokeRect(X + W - 33, Y + H / 2 - 28, 32, 56); break;
    case 'goal': for (let r = 0; r < H; r += 4) F('#d8d8d8', 2, r, 12, 1); for (let c = 2; c < 14; c += 4) F('#d8d8d8', c, 0, 1, H);
      F('#ffffff', o.right ? 0 : 13, 0, 3, H); F('#ffffff', 0, 0, 16, 3); F('#ffffff', 0, H - 3, 16, 3); break;
    case 'bin': F('#3a5a3a', 3, 4, 10, 11); F('#4a7a4a', 2, 2, 12, 3); F('#2a4a2a', 5, 7, 1, 7); F('#2a4a2a', 10, 7, 1, 7); break;
    case 'reeds': for (let i = 0; i < 9; i++) { F(i % 2 ? '#6a8a3a' : '#8a9a4a', 2 + i * 3, 2 + (i % 3) * 2, 2, 14 - (i % 3) * 2); F('#7a5a2a', 2 + i * 3, 1 + (i % 3) * 2, 2, 3); } break;
    case 'board': F('#6a4a2a', 6, 6, 3, 10); F('#8a6a44', 0, 0, 16, 9); F('#f4efe0', 2, 2, 5, 5); F('#f4efe0', 9, 1, 5, 6); break;
    case 'spring': F('#7a7672', -2, 0, W + 4, H + 2); F('#3a8ac0', 2, 3, W - 4, H - 5); F('#8ac8ec', 6, 6, 8, 2); break;
    case 'block': F('#6a4a2a', 2, 6, 12, 9); F('#c9a46a', 2, 4, 12, 4); F('#8a6a44', 4, 5, 8, 1); break;
    /* ---- Wald ---- */
    case 'cave': F('#6a6460', -6, -2, W + 12, H + 2); F('#8a847e', -2, -4, W, 8); F('#171210', 14, 10, 20, 22); F('#171210', 18, 6, 12, 4); break;
    case 'stollen': F('#6a6460', -6, -4, W + 12, H + 4); F('#8a8e92', 6, 2, W - 12, H - 2); F('#171210', 12, 8, W - 24, H - 8); F('#5a5e62', 6, 2, W - 12, 4); F('#a0503a', W - 14, 10, 4, 4); break;
    case 'bigtree': g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(X + W / 2, Y + H - 4, 26, 6, 0, 0, 7); g.fill();
      F('#5b3a1e', W / 2 - 7, H / 2 - 4, 14, H / 2 + 2); F('#4a2e16', W / 2 - 7, H / 2 - 4, 4, H / 2 + 2);
      for (const [cx, cy, r, c] of [[W / 2, 10, 26, '#2f6a28'], [W / 2 - 14, 18, 16, '#3a7a32'], [W / 2 + 14, 16, 16, '#3a7a32'], [W / 2, 4, 16, '#4e9440']]) { g.fillStyle = c; g.beginPath(); g.arc(X + cx, Y + cy, r, 0, 7); g.fill(); }
      for (let i = 0; i < 7; i++) F(GLADE.flowers[i % GLADE.flowers.length], 6 + i * 6, -8 + (i % 3) * 8, 2, 2); break;
    case 'cage': F('#3a3a40', 0, 0, W, 2); F('#3a3a40', 0, H - 2, W, 2); for (let i = 0; i <= W; i += 5) F('#3a3a40', i, 0, 2, H); break;
    /* ---- Innen: Moschee-Zelt ---- */
    case 'mihrab': F('#2f7a5a', 4, 0, 24, 15); F('#e6c35a', 8, 2, 16, 13); F('#1f4f3c', 11, 5, 10, 10); break;
    case 'rug': F('#cfe3e8', 0, 0, W, H); F('#b8d0d8', 3, 3, W - 6, H - 6); F('#cfe3e8', 5, 5, W - 10, H - 10); break;
    case 'mats': F('#ffffff', 1, 2, 14, 26); F('#ffffff', 17, 2, 14, 26); F('#e8f0f4', 2, 3, 12, 6); F('#e8f0f4', 18, 3, 12, 6); F('#9ab8c8', 1, 12, 14, 2); F('#9ab8c8', 17, 12, 14, 2); break;
    case 'lectern': F('#6a4a2a', 5, 6, 6, 10); F('#8a6a44', 1, 2, 14, 6); F('#f4efe0', 3, 1, 10, 4); break;
    case 'shelf': F('#5a3a1e', 0, 0, W, H); for (let i = 2; i < W - 2; i += 3) F(['#8a2a2a', '#2a5a8a', '#2f7a5a', '#c9a44a', '#5a3a7a'][(i + o.x) % 5], i, 2, 2, H - 5); F('#3a2412', 0, H - 3, W, 3); break;
    case 'basin': F('#b8b0a0', 0, 2, W, H - 2); F('#9a9282', 0, H - 3, W, 3); F('#5ab0e0', 3, 4, W - 6, 6); for (const bx of [6, 20]) F('#c9c9c9', bx, -2, 2, 6); break;
    case 'closet': F('#7a5634', 0, 0, W, H); F('#6a4a2a', W / 2 - 1, 2, 2, H - 4); F('#e6c35a', W / 2 - 4, H / 2, 2, 2); F('#e6c35a', W / 2 + 2, H / 2, 2, 2); F('#5a3a1e', 0, H - 2, W, 2); break;
    /* ---- Innen: Küche ---- */
    case 'stove': F('#2a2a2e', 0, 0, W, H); F('#3a3a40', 1, 1, W - 2, 5); for (let i = 6; i < W; i += 16) { F('#5a5a60', i, 2, 8, 3); F('#ff7a2a', i + 2, 11, 4, 3); } F('#8a8a90', 6, -4, 10, 6); break;
    case 'counter': F('#8a6a44', 0, 2, W, H - 2); F('#b8a080', 0, 2, W, 4); F('#e8e0cc', 6, 3, 10, 2); F('#c9a44a', 22, 3, 3, 2); F('#e8d8a8', 34, 2, 6, 3); break;
    case 'pantry': F('#6a4a2a', 0, 0, W, H); for (let r = 2; r < H; r += 6) { F('#4a2e16', 0, r + 4, W, 1); for (let c = 2; c < W - 2; c += 5) F(['#e8d8a8', '#c9a46a', '#8a3a2a', '#e6c35a'][(c + r) % 4], c, r, 3, 4); } break;
    case 'dtable': F('rgba(0,0,0,.15)', 2, H - 2, W - 2, 3); F('#9a7048', 0, 2, W, H - 4); F('#b08860', 0, 2, W, 2); for (let i = 6; i < W - 6; i += 16) F('#f4f1e8', i, 6, 6, 4); break;
    case 'barrel': F('#7a5634', 3, 1, 10, 14); F('#5a3a1e', 3, 4, 10, 1); F('#5a3a1e', 3, 11, 10, 1); F('#9a7450', 4, 1, 8, 2); break;
    case 'crate': F('#b08a56', 1, 2, 14, 13); F('#8a6a3a', 1, 2, 14, 1); F('#8a6a3a', 1, 8, 14, 1); F('#8a6a3a', 7, 2, 1, 13); break;
    /* ---- Innen: Schmiede ---- */
    case 'furnace': F('#3a322c', 0, 0, W, H); F('#5a4e44', 2, 2, W - 4, 6); F('#ff6a2a', 8, 12, W - 16, H - 16); F('#ffc04a', 14, 16, W - 28, H - 24); F('#2a2420', 0, H - 3, W, 3); break;
    case 'anvil': F('rgba(0,0,0,.2)', 4, 12, W - 6, 3); F('#3a3a40', 4, 2, W - 8, 5); F('#4a4a52', 0, 2, 8, 3); F('#3a3a40', 10, 7, W - 20, 6); F('#2a2a30', 6, 12, W - 12, 3); break;
    case 'trough': F('#5a3a1e', 0, 3, W, H - 3); F('#3a7ab0', 2, 5, W - 4, 6); F('#6aa6dc', 6, 6, 8, 1); break;
    case 'rack': F('#5a3a1e', 2, 0, 12, H); for (let r = 4; r < H - 4; r += 12) { F('#a8a8b0', 4, r, 8, 2); F('#8a6a44', 7, r + 2, 2, 8); } break;
    case 'chest': F('#6a4a2a', 1, 4, W - 2, 11); F('#c9a44a', 1, 3, W - 2, 3); F('#e6c35a', W / 2 - 1, 8, 2, 3); break;
    /* ---- Innen: Sanitärhaus ---- */
    case 'stall': F('#9aaab0', 0, 0, 2, H); F('#9aaab0', W - 2, 0, 2, H); F('#b8c8ce', 2, H - 6, W - 4, 6); F('#e4ecee', 2, 0, W - 4, H - 6);
      F('#ffffff', 10, 6, 12, 10); F('#d8e0e2', 12, 8, 8, 6); F('#ffffff', 11, 2, 10, 5); F('#8a9aa0', 14, H - 4, 4, 1); break;
    case 'shower': F('#9aaab0', 0, 0, 2, H); F('#9aaab0', W - 2, 0, 2, H); F('#c8e0ea', 2, 0, W - 4, H); for (let r = 4; r < H; r += 8) F('#b0ccd8', 2, r, W - 4, 1);
      F('#8a8a90', 14, 2, 4, 3); F('#5ab0e0', 15, 6, 1, 6); F('#5ab0e0', 17, 6, 1, 8); F('#6a9aba', 2, H - 8, W - 4, 8); F('#4a7a9a', 2, H - 8, W - 4, 1); break;
    case 'sink': F('#d8e8f0', 2, -6, 12, 6); F('#a8c0c8', 3, -5, 10, 4); F('#ffffff', 2, 4, 12, 7); F('#c8d8de', 4, 5, 8, 4); F('#8a8a90', 7, 1, 2, 3); break;
    /* ---- Innen: Hütten & Zelte ---- */
    case 'bed': { const c = o.own && S ? G.DATA.CHARS[S.chosen].colors.shirt : '#6a5a4a'; F('#5a3a1e', 0, 0, W, H); F('#f4f1e8', 2, 2, W - 4, 8); F(c, 2, 10, W - 4, H - 12); F('rgba(255,255,255,.15)', 2, 10, W - 4, 3); break; }
    case 'cot': F('#8a8a90', 1, 0, W - 2, H); F('#f4f8fa', 2, 1, W - 4, H - 2); F('#dfe8ec', 2, 1, W - 4, 7); F('#9ab8c8', 2, H / 2, W - 4, 2); break;
    case 'desk': F('#7a5634', 0, 3, W, H - 3); F('#9a7450', 0, 3, W, 3); F('#f4efe0', 4, 4, 8, 3); F('#3a5a7a', W - 10, 2, 5, 4); break;
    case 'medshelf': F('#e8eef0', 0, 0, W, H); F('#2f8a4a', 6, 3, 4, 10); F('#2f8a4a', 3, 6, 10, 4); for (let r = 16; r < H - 2; r += 6) F('#c8d4d8', 1, r, W - 2, 1); break;
    case 'map': F('#e8e0cc', 1, 1, W - 2, H - 2); F('#5a8f3a', 3, 4, W - 6, 10); F('#3a7cc0', 3, 20, W - 6, 4); F('#a0503a', 6, 8, 3, 3); break;
    case 'notes': F('#8a6a44', 0, 0, W, H); F('#f4efe0', 2, 2, 8, 10); F('#f4efe0', 12, 3, 9, 8); F('#e8e0cc', 22, 2, 8, 11); F('#8B0000', 14, 5, 4, 4); F('#1a1a1a', 4, 5, 4, 1); F('#1a1a1a', 4, 8, 5, 1); break;
    case 'mark': F('rgba(139,0,0,.35)', 3, 3, 10, 10); F('#5a1010', 7, 2, 2, 12); F('#5a1010', 2, 7, 12, 2); break;
    case 'bag': { const c = o.c || '#3a6a9a'; F('rgba(0,0,0,.12)', 1, 2, 15, 30); F(c, 2, 2, 12, 28); F('rgba(255,255,255,.18)', 2, 2, 12, 8); F('#f4f1e8', 4, 3, 8, 5); F('rgba(0,0,0,.18)', 2, 18, 12, 1); break; }
    case 'pack': F('rgba(0,0,0,.15)', 3, 12, 11, 3); F(o.c || '#c9573a', 3, 3, 10, 11); F('rgba(0,0,0,.2)', 5, 7, 6, 4); F('#2a2a2a', 6, 1, 4, 3); break;
  }
}

/* ------------------------------------------------------------ rendering */
function prerender(m, S) { // statische Ebene, beim ersten Zeichnen gebaut (Spielerfarbe an der eigenen Hütte → nach Spielstart neu bauen)
  const c = document.createElement('canvas'); c.width = m.w * T; c.height = m.h * T; const g = c.getContext('2d');
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) drawTile(g, m.t[y][x], x, y, m.theme);
  for (const o of m.objs) drawObj(g, o, m, S);
  m.layer = c; m.layerFor = S ? S.chosen : null;
}
function camera(m, ppx, ppy, VW, VH) {
  const W = m.w * T, H = m.h * T;
  const cx = clamp(Math.round(ppx + 8 - VW / 2), Math.min(0, W - VW), Math.max(0, W - VW)), cy = clamp(Math.round(ppy + 8 - VH / 2), Math.min(0, H - VH), Math.max(0, H - VH));
  let ox = W < VW ? Math.floor((VW - W) / 2) : -cx, oy = H < VH ? Math.floor((VH - H) / 2) : -cy;
  if (WL.map.shake > 0) { ox += Math.round((Math.random() - 0.5) * 4); oy += Math.round((Math.random() - 0.5) * 4); }
  return { ox, oy };
}
function renderBase(g, m, cam, VW, VH, S) {
  if (!m.layer || (S && m.layerFor !== S.chosen && (m.id === 'camp' || m.id === 'hut3'))) prerender(m, S);
  g.fillStyle = m.interior ? '#1d1a16' : m.theme === 'cave' ? '#0a0806' : m.theme === 'bunker' ? '#1a1c1e' : m.theme === 'deep' ? '#132a12' : '#1f3a1a';
  g.fillRect(0, 0, VW, VH); g.drawImage(m.layer, cam.ox, cam.oy);
}
/* ctx: { S, animT, blink, targets:Set, marked(id), gather:[{x,y,item}], ball:{x,y}, dt } */
function renderDynamic(g, m, cam, ctx) {
  const { S, animT, blink, targets, marked } = ctx, ox = cam.ox, oy = cam.oy;
  const F = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(ox + x, oy + y, w, h); };
  if (WL.map.shake > 0) WL.map.shake -= ctx.dt || 16;
  for (const s of m.qspots) {
    const X = s.x * T, Y = s.y * T;
    if (s.art === 'stone') { const done = dg(S).cleared.includes(s.section); F('#5a5652', X + 3, Y + 3, 10, 12); F('#7a7672', X + 4, Y + 3, 8, 3); F(done ? '#3a1010' : '#8B0000', X + 7, Y + 7, 2, 4); if (!done && blink) F('#FF0000', X + 7, Y + 8, 1, 1); if (targets.has(s.id) && blink) F('#ffe68a', X + 7, Y - 4, 3, 3); continue; }
    if (!marked(s.id)) { F('rgba(170,150,110,.7)', X + 2, Y + 6, 11, 6); F('rgba(140,120,90,.7)', X + 5, Y + 8, 5, 2); if (blink && targets.has(s.id)) F('#ffe68a', X + 7, Y + 1, 2, 2); }
  }
  for (const o of m.objs) {
    const X = o.x * T, Y = o.y * T;
    if (o.k === 'stall' && !marked(o.id)) { F('#8a7a4a', X + 12, Y + 9, 3, 2); F('#7a6a3a', X + 17, Y + 11, 2, 2); F('#9a8a5a', X + 8, Y + 30, 4, 2); }
    if (o.k === 'mess' && !marked(o.id)) { F('#c9573a', X + 2, Y + 6, 6, 4); F('#e6c35a', X + 10, Y + 4, 7, 5); F('#f4f1e8', X + 19, Y + 8, 5, 3); F('#3a6a9a', X + 25, Y + 5, 4, 6); F('#5a3a1e', X + 14, Y + 11, 6, 2); }
    if (o.k === 'hut' && o.b === 'hut4' && !S.flags.revealed) { const dx = (o.door[0] - o.x) * T; F('#c9a44a', X + dx + 5, Y + o.h * T - 14, 6, 5); F('#8a6a2a', X + dx + 6, Y + o.h * T - 18, 4, 4); }
    if (o.id && targets.has(o.id) && blink) F('#ffe68a', X + o.w * 8 - 1, Y - 6, 3, 3);
  }
  for (const o of m.dyn) if (o.k === 'roots' && !isOpen(S, o.lockedUntil)) { const X = o.x * T, Y = o.y * T; for (let i = 0; i < 9; i++) { F(i % 2 ? '#4a2e16' : '#5b3a1e', X + (i % 3) * 10, Y + ((i / 3) | 0) * 15, 14, 6); F('#2a5a24', X + 2 + (i % 3) * 9, Y + 4 + ((i / 3) | 0) * 15, 4, 3); } }
  if (m.rubble) for (const k in m.rubble) if (!isOpen(S, k)) for (const [x, y] of m.rubble[k]) { const X = x * T, Y = y * T; F('#3a322c', X, Y, 16, 16); F('#5a4e44', X + 2, Y + 3, 6, 5); F('#4a3f38', X + 8, Y + 8, 7, 6); F('#6a5e54', X + 4, Y + 10, 4, 3); }
  if (m.gates) for (const gt of m.gates) if (!dg(S).gates.includes(gt.id)) { const X = gt.x * T, Y = gt.y * T; for (let i = 1; i < 16; i += 4) F('#6a4a3a', X + i, Y, 2, 16); F('#7a5a48', X, Y + 2, 16, 2); F('#7a5a48', X, Y + 11, 16, 2); F('#a0503a', X + 6, Y + 6, 3, 3); }
  if (m.id === 'camp') {
    if (fireLit(S)) { const fl = Math.sin(animT / 90), fl2 = Math.cos(animT / 70), X = 52 * T, Y = 26 * T;
      F('#ff5a1a', X + 14, Y + 12 - fl * 2, 20, 16 + fl * 2); F('#ff8a2a', X + 17, Y + 8 - fl2 * 2, 14, 16); F('#ffc04a', X + 20, Y + 14, 8, 9); F('#fff0a0', X + 22, Y + 18, 4, 4);
      if (fl > 0.6) F('#ffd04a', X + 26, Y + 2, 2, 2); if (fl2 > 0.7) F('#ffd04a', X + 18, Y + 1, 2, 2); }
    if (S.flags.revealed) { const X = HATCH[0] * T, Y = HATCH[1] * T; F('#3a3a40', X, Y + 2, 16, 13); F('#151515', X + 2, Y + 4, 12, 9); if (blink && !S.flags.won) F('#ffe68a', X + 7, Y - 6, 2, 2); }
    if (ctx.ball) { const b = ctx.ball; F('rgba(0,0,0,.25)', b.x * T + 4, b.y * T + 12, 8, 2); F('#f4f4f0', b.x * T + 4, b.y * T + 4, 8, 8); F('#2a2a2a', b.x * T + 7, b.y * T + 6, 3, 3); F('#2a2a2a', b.x * T + 4, b.y * T + 9, 2, 2); F('#2a2a2a', b.x * T + 10, b.y * T + 9, 2, 2); }
  }
  if (S.drop && S.drop.map === m.id) { const X = S.drop.x * T, Y = S.drop.y * T; F('#6a4a2a', X + 4, Y + 7, 8, 7); F('#8a6a44', X + 5, Y + 5, 6, 3); F('#e6c35a', X + 6, Y + 10, 2, 2); if (blink) F('#ffe68a', X + 11, Y + 3, 2, 2); }
  for (const s of ctx.gather || []) { const X = s.x * T, Y = s.y * T, c = s.item === 'Beeren' ? '#d0304a' : s.item === 'Pilze' ? '#c9a070' : '#9ad65a';
    F('#2f6a28', X + 3, Y + 7, 10, 7); F(c, X + 5, Y + 8, 2, 2); F(c, X + 9, Y + 10, 2, 2); F(c, X + 7, Y + 6, 2, 2); if (blink) F('#fff', X + 12, Y + 4, 1, 1); }
  if (m.chests) for (const c of m.chests) { const X = c.x * T, Y = c.y * T; F('#6a4a2a', X + 2, Y + 5, 12, 10); F(S.opened[c.id] ? '#2a1a10' : '#c9a44a', X + 2, Y + 4, 12, 3); F('#e6c35a', X + 7, Y + 8, 2, 3); }
  if (m.vein) { const X = m.vein.x * T, Y = m.vein.y * T, used = S.flags.veinDay === S.day; F('#6a6a70', X + 2, Y + 3, 12, 10); F(used ? '#555' : '#b8c0c8', X + 5, Y + 6, 3, 2); F(used ? '#555' : '#d0d8e0', X + 9, Y + 8, 2, 2); }
  if (m.logs && logsFallen(S)) for (const l of m.logs) { const X = l.x * T, Y = l.y * T;
    if (S.flags.logs.includes(l.id)) { F('#c9a46a', X + 10, Y + 10, 3, 2); F('#c9a46a', X + 26, Y + 8, 2, 2); F('#a8844a', X + 34, Y + 11, 3, 1); continue; }
    F('#5a3a1e', X, Y + 4, 48, 10); F('#7a5634', X, Y + 4, 48, 3); F('#4a2e16', X + 12, Y + 7, 10, 1); F('#4a2e16', X + 28, Y + 9, 8, 1); F('#c9a46a', X + 44, Y + 4, 4, 10); F('#8a6a44', X + 45, Y + 7, 2, 4); }
  if (m.stump) { const X = m.stump.x * T, Y = m.stump.y * T; F('#5a3a1e', X + 2, Y + 6, 12, 9); F('#c9a46a', X + 2, Y + 4, 12, 4); F('#8a6a44', X + 5, Y + 5, 6, 2);
    if (!S.flags.axe) { F('#6a4a2a', X + 9, Y - 6, 2, 12); F('#b8c0c8', X + 6, Y - 7, 6, 3); if (blink && S.flags.ev1 === 'clearing') F('#ffe68a', X + 12, Y - 9, 2, 2); } }
  if (m.pile) { const X = m.pile.x * T, Y = m.pile.y * T; F('rgba(60,40,20,.5)', X + 1, Y + 10, 30, 5);
    if (S.flags.stacked) for (let i = 0; i < 3; i++) { F('#7a5634', X + 2 + i * 9, Y + 6, 9, 9); F('#c9a46a', X + 3 + i * 9, Y + 7, 7, 7); }
    else if (S.flags.ev1 === 'clearing' && S.flags.logs.length >= 3 && blink) F('#ffe68a', X + 15, Y + 1, 2, 2);
    if (targets.has('woodpile') && blink) F('#ffe68a', X + 15, Y - 4, 3, 3); }
  if (m.bear && !S.flags.bear) { const X = m.bear.x * T, Y = m.bear.y * T; F('#3f2a1c', X - 2, Y + 4, 20, 12); F('#4e3423', X + 10, Y + 2, 9, 9); F('#33221a', X + 11, Y + 1, 3, 3); F(blink ? D.POSSESSED_LOOK.eye : '#3f2a1c', X + 15, Y + 5, 2, 1); }
  if (m.id === 'upperforest' && isNight(S)) { const z = m.safe[0], cx = (z.x + z.w / 2) * T, cy = (z.y + z.h / 2) * T; // Glühwürmchen über der Lichtung
    for (let i = 0; i < 14; i++) { const a = animT / 1400 + i * 1.7, px = cx + Math.cos(a * (1 + i % 3 * 0.2)) * (40 + i * 5), py = cy + Math.sin(a * 1.3 + i) * (26 + i * 3); if (Math.sin(animT / 300 + i) > -0.2) F('#fff6a0', px, py, 1, 1); } }
}
/* Dunkelheit: Umgebungslicht nach Ort und Uhrzeit, Lichter schneiden Löcher. ctx.lights: [{x, y, r, flicker}] in Kartenpixeln */
const dark = typeof document !== 'undefined' ? document.createElement('canvas') : null, dctx = dark && dark.getContext('2d');
function ambient(m, S) {
  const A = D.DARKNESS.ambient, f = nightFactor(S);
  if (m.id === 'camp' && eventOn(S) && ['flee', 'running', 'outside1'].includes(S.flags.ev1)) return 0.86;
  if (m.dark) return m.theme === 'bunker' ? A.bunker : A.cave;
  if (m.interior) return A.interiorNight * f;
  if (m.theme === 'forest' || m.theme === 'deep' || m.theme === 'upper') return (m.theme === 'deep' ? Math.max(0.25, A.forestNight * f) : A.forestNight * f);
  return A.campNight * f;
}
function renderDarkness(g, m, cam, ctx) {
  const a = ambient(m, ctx.S); if (a <= 0.01 || !dark) return;
  const VW = g.canvas.width, VH = g.canvas.height; if (dark.width !== VW || dark.height !== VH) { dark.width = VW; dark.height = VH; }
  dctx.globalCompositeOperation = 'source-over'; dctx.clearRect(0, 0, VW, VH); dctx.fillStyle = `rgba(6,10,30,${a})`; dctx.fillRect(0, 0, VW, VH);
  dctx.globalCompositeOperation = 'destination-out';
  for (const L of ctx.lights) {
    const r = L.r + (L.flicker ? Math.sin(ctx.animT / D.DARKNESS.flicker.speedMs) * D.DARKNESS.flicker.amp * 0.6 + Math.sin(ctx.animT / 37) * D.DARKNESS.flicker.amp * 0.4 : 0);
    const x = cam.ox + L.x, y = cam.oy + L.y, gr = dctx.createRadialGradient(x, y, Math.min(4, r * 0.3), x, y, Math.max(r, 2));
    gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(L.hard ? 0.75 : 0.35, 'rgba(0,0,0,.85)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    dctx.fillStyle = gr; dctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  if (m.id === 'upperforest') { const z = m.safe[0], x = cam.ox + (z.x + z.w / 2) * T, y = cam.oy + (z.y + z.h / 2) * T, r = z.w * T * 0.62, gr = dctx.createRadialGradient(x, y, 10, x, y, r);
    gr.addColorStop(0, 'rgba(0,0,0,.9)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); dctx.fillStyle = gr; dctx.fillRect(x - r, y - r, r * 2, r * 2); }
  g.drawImage(dark, 0, 0);
  if (ctx.torchGlow) { g.fillStyle = 'rgba(255,150,60,.06)'; g.fillRect(0, 0, VW, VH); }
}

WL.map = { T, init, get, all: () => MAPS, objAt, blocked, activeWarps, zoneAt, placeName, isOpen, collapse, openGate, camera, renderBase, renderDynamic, renderDarkness,
  prerender, drawTile, drawObj, reachable, ambient, SOLID, HATCH, FIELD, TENT_POS, HUTS, shake: 0 };
})(typeof window !== 'undefined' ? window : globalThis);
