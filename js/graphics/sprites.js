/* =====================================================================
   js/graphics/sprites.js — GRAFIK · V10.3
   Alles, was gezeichnet wird: Kacheln (fünf Baumarten für die fünf Waldabschnitte), Zelte und Objekte,
   hohe Randbäume mit Grasbüscheln, sich öffnende Baumreihen, Höhlenstufen, Bosse, Figuren mit klarer
   Anatomie (Kopf/Hals, Schultern, schmalere Taille, Arme und Beine, 1-px-Umriss; 4 Laufbilder, Atmen, Kinder),
   besessene Tiere (je Zone eigene Färbung, Augen bleiben #8B0000), Kampfbilder, Dunkelheit mit fünf
   Lichtstufen, Nebel/Dämmerung je Zone und die weich gezeichnete Lagerfeuer-Szene mit Kürzel-Abzeichen.
   ===================================================================== */
(function (G) {
'use strict';
const CR = G.CampRPG, D = CR.data, WL = CR, U = WL.util, T = U.T, hash = U.hash, clamp = U.clamp;
const isNight = U.isNight, nightFactor = U.nightFactor, eventOn = U.eventOn, logsFallen = U.logsFallen, fireLit = U.fireLit;
const dg = (S) => WL.map.dg(S), isOpen = (S, k) => WL.map.isOpen(S, k);
const GLADE = WL.map.GLADE.palette;

/* ================================================================ KACHELN */
const FLOOR_OF = { mosque: 'C', kitchen: 'k', forge: 'q', sanblue: 'Z', tent: 'n', ctent: 'n' };
/* Waldabschnitte: Bodenfarben, Baumkronen (fc = hohe Randbäume), Stämme */
const TH = {
  camp:    { g: '#5a8f3a', g2: '#548a36', fc: ['#1f4a1c', '#2a5a24', '#3a7a32', '#4e9440'], trunk: '#4a2e16' },
  forest:  { g: '#4c7d34', g2: '#477630', fc: ['#1f4a1c', '#2a5a24', '#3a7a32', '#4e9440'], trunk: '#4a2e16' },        // 1: Kiefer & Eiche
  birch:   { g: '#5d8d3c', g2: '#56843a', fc: ['#2f5e26', '#4a8a34', '#6aa844', '#8cc85a'], trunk: '#e8e6dc' },        // 2: Moos-Birke & Farn
  fir:     { g: '#4b6a50', g2: '#45624a', fc: ['#22403e', '#33555a', '#4e7276', '#86a2a6'], trunk: '#4a3a2a' },        // 3: Silbertanne im Nebel
  redwood: { g: '#4c4630', g2: '#45402a', fc: ['#2a1c1c', '#46242a', '#64302e', '#8a4a3a'], trunk: '#7a3a22' },        // 4: Dornen-Mammutbaum, Dämmerung
  cedar:   { g: '#2a3428', g2: '#262f26', fc: ['#0e1612', '#16221a', '#203024', '#2e4232'], trunk: '#241a14' },        // 5: Schattenzeder & Obsidian
};
const thOf = (theme) => TH[theme] || TH.camp;
function drawTile(g, ch, x, y, theme) {
  const px = x * T, py = y * T, F = (c, a, b, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(px + a, py + b, w, h); };
  const th = thOf(theme), gb = th.g;
  const grass = (base, a1 = '#4a7c30', a2 = '#6aa244') => { F(base, 0, 0, 16, 16); for (let i = 0; i < 6; i++) { const a = hash(x, y, i) * 15 | 0, b = hash(y, x, i + 9) * 15 | 0; F(i % 2 ? a1 : a2, a, b, 1, 2); } };
  switch (ch) {
    case '.': case 'x': grass(gb); break;
    case ',': grass(th.g2); if (theme === 'birch') { F('#3e7a2a', 3, 6, 5, 1); F('#3e7a2a', 5, 4, 1, 5); F('#4e8a34', 9, 9, 5, 1); F('#4e8a34', 11, 7, 1, 5); }   // Farn
      else if (theme === 'redwood') { F('#5a2a1a', 4, 8, 1, 3); F('#8a3a2a', 6, 7, 1, 1); F('#5a2a1a', 11, 3, 1, 3); F('#8a3a2a', 10, 3, 1, 1); }        // Dornen
      else { F(theme === 'cedar' ? '#1a2a1a' : '#3e6c2a', 4, 8, 1, 3); F(theme === 'cedar' ? '#1a2a1a' : '#3e6c2a', 6, 7, 1, 4); F(theme === 'cedar' ? '#1a2a1a' : '#3e6c2a', 11, 3, 1, 3); } break;
    case '"': grass(gb); F('#f2e6a0', 4, 5, 2, 2); F('#e98aa8', 10, 10, 2, 2); F('#ffffff', 12, 3, 1, 1); break;
    case 'g': grass(GLADE.grass, '#7cc85a', '#b4ec8a'); break;
    case 'f': { grass(GLADE.grass2, '#86d062', '#c4f29a'); const fl = GLADE.flowers;
      for (let i = 0; i < 3; i++) { const c = fl[(hash(x, y, i + 3) * fl.length) | 0], a = 2 + (hash(x, y, i) * 11 | 0), b = 2 + (hash(y, x, i) * 11 | 0); F('#3e8a2a', a, b + 2, 1, 2); F(c, a - 1, b, 3, 2); F(c, a, b - 1, 1, 1); F('#fff6b0', a, b, 1, 1); } break; }
    case '=': F('#c7a46c', 0, 0, 16, 16); for (let i = 0; i < 5; i++) F(i % 2 ? '#b08c58' : '#dcbd86', hash(x, y, i) * 15 | 0, hash(y, x, i) * 15 | 0, 2, 1); break;
    case 'T': grass(gb); { const c = th.fc;
      if (theme === 'birch') { F('#e8e6dc', 7, 6, 3, 10); F('#2a2a2a', 7, 9, 2, 1); F('#2a2a2a', 8, 13, 2, 1); F(c[1], 2, 1, 12, 8); F(c[2], 3, 0, 9, 6); F(c[3], 5, 1, 4, 2); F(c[0], 2, 7, 12, 2); }
      else if (theme === 'fir') { F(th.trunk, 7, 12, 2, 4); for (let i = 0; i < 4; i++) F(c[i < 2 ? 1 : 2], 7 - i * 2 + 1, 1 + i * 3, i * 4 + 1, 3); F(c[3], 7, 1, 2, 2); F(c[3], 4, 7, 2, 1); F(c[0], 2, 11, 12, 1); }
      else if (theme === 'redwood') { F(th.trunk, 6, 8, 4, 8); F('#5a2414', 6, 8, 1, 8); F(c[1], 1, 2, 14, 7); F(c[2], 3, 0, 10, 5); F(c[3], 5, 1, 3, 2); F(c[0], 2, 7, 12, 2); F('#c8b0a0', 2, 4, 1, 1); F('#c8b0a0', 12, 5, 1, 1); }
      else if (theme === 'cedar') { F(th.trunk, 7, 10, 3, 6); F(c[0], 0, 5, 16, 4); F(c[1], 2, 2, 12, 4); F(c[2], 4, 0, 8, 3); F(c[3], 5, 0, 3, 1); F('#0a0e0a', 1, 8, 14, 2); }
      else { F('#5b3a1e', 6, 10, 4, 6); F(c[1], 1, 3, 14, 8); F(c[1], 3, 1, 10, 11); F(c[2], 3, 2, 8, 5); F(c[3], 4, 2, 3, 2); F('#183c16', 2, 9, 12, 2); } } break;
    case 'F': grass(gb); F('rgba(0,0,0,.25)', 2, 10, 12, 6); F(th.trunk, 6, 6, 4, 10); F('rgba(0,0,0,.25)', 6, 6, 1, 10); if (theme === 'birch') { F('#2a2a2a', 7, 9, 2, 1); F('#2a2a2a', 8, 13, 2, 1); } break; // Stamm; Krone kommt in prerender (hoch, überlappend)
    case 'e': F('#7a5a3a', 0, 0, 16, 16); for (let i = 0; i < 6; i++) F(i % 2 ? '#6a4c30' : '#8a6a48', hash(x, y, i) * 14 | 0, hash(y, x, i) * 14 | 0, 2, 2); if (hash(x, y, 9) < 0.3) F('#5a8f3a', (hash(x, y, 4) * 12) | 0, 0, 3, 2); break;
    case 'S': F('#e4d29a', 0, 0, 16, 16); for (let i = 0; i < 5; i++) F(i % 2 ? '#d4c084' : '#f0e2b4', hash(x, y, i) * 14 | 0, hash(y, x, i) * 14 | 0, 2, 1); break;
    case 'Z': F('#16263B', 0, 0, 16, 16); F('#1E3F66', 1, 1, 14, 14); F('#16263B', 0, 7, 16, 1); F('#16263B', 7, 0, 1, 16); F('#2a5280', 2, 2, 3, 1); break;
    case 'R': F('#3a2414', 0, 0, 16, 16); F('#4e3220', 1, 2, 7, 4); F('#5a3a24', 9, 8, 6, 5); F('#2a1a0e', 0, 14, 16, 2); F('#6a4a2a', 3, 9, 1, 5); break;
    case 'w': F('#5a4230', 0, 0, 16, 16); for (let i = 0; i < 5; i++) F(i % 2 ? '#4a3424' : '#6a5038', hash(x, y, i) * 14 | 0, hash(y, x, i) * 14 | 0, 3, 1); if (hash(x, y, 7) < 0.15) F('#7ad0a0', (hash(x, y, 2) * 14) | 0, (hash(y, x, 2) * 14) | 0, 1, 1); break;
    case '~': F('#3a7cc0', 0, 0, 16, 16); F('#6aa6dc', (hash(x, y) * 10) | 0, 4, 4, 1); F('#6aa6dc', ((hash(y, x) * 10) | 0) + 2, 11, 4, 1); break;
    case 'r': grass(gb); if (theme === 'cedar') { F('#14121a', 2, 5, 12, 9); F('#3a3448', 4, 5, 5, 2); F('#5a5070', 5, 6, 2, 1); F('#0a0a10', 2, 12, 12, 2); } // Obsidian
      else { F('#7a7672', 2, 5, 12, 9); F('#97928c', 4, 5, 6, 3); F('#5a5652', 2, 12, 12, 2); if (theme === 'birch' || theme === 'fir') F('#5a8a3a', 3, 5, 5, 2); } break;
    case 'v': F('#3a322c', 0, 0, 16, 16); for (let i = 0; i < 4; i++) { F(i % 2 ? '#5c5047' : '#6a5e54', 0, i * 4, 16, 3); F('#241e1a', 0, i * 4 + 3, 16, 1); } F('#2a2420', 0, 0, 1, 16); F('#2a2420', 15, 0, 1, 16); break; // Stufen hinab
    case 's': F('#d8c48a', 0, 0, 16, 16); for (let i = 0; i < 4; i++) F(i % 2 ? '#c4ae72' : '#e8d8a8', hash(x, y, i) * 14 | 0, hash(y, x, i) * 14 | 0, 2, 1); break;
    case '#': F('#2e2723', 0, 0, 16, 16); F('#4a3f38', 1, 1, 6, 5); F('#3c332d', 8, 7, 7, 6); F('#5a4c43', 2, 1, 3, 1); break;
    case '_': F('#4c4239', 0, 0, 16, 16); for (let i = 0; i < 4; i++) F('#5c5047', hash(x, y, i) * 15 | 0, hash(y, x, i) * 15 | 0, 2, 1); break;
    case 'C': F('#7a2430', 0, 0, 16, 16); F('#8c2c3a', 1, 1, 14, 14); if (y % 2 === 0) F('#c9a44a', 0, 14, 16, 1); F('#a33a48', 7, 4, 2, 6); break;
    case 'W':
      if (theme === 'kitchen' || theme === 'hut') { F('#6a4a2a', 0, 0, 16, 16); F('#7a5634', 0, 0, 16, 7); F('#5a3a1e', 7, 0, 1, 16); F('#4a2e16', 0, 14, 16, 2); }
      else if (theme === 'forge') { F('#5a524a', 0, 0, 16, 16); F('#6a625a', 1, 1, 6, 5); F('#6a625a', 9, 1, 6, 5); F('#6a625a', 4, 8, 7, 5); F('#3e3832', 0, 14, 16, 2); }
      else if (theme === 'sanblue') { F('#16263B', 0, 0, 16, 16); F('#1E3F66', 0, 0, 16, 11); F('#2a5280', 0, 3, 16, 1); F('#0e1a2a', 0, 13, 16, 3); }
      else if (theme === 'ctent') { F('#7a8a5a', 0, 0, 16, 16); F('#6a7a4a', 0, 12, 16, 4); F('#8a9a6a', 7, 0, 2, 12); }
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

/* ================================================================ OBJEKTE */
function drawObj(g, o, m, S) {
  const X = o.x * T, Y = o.y * T, W = o.w * T, H = o.h * T, F = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(X + x, Y + y, w, h); };
  const poly = (c, pts) => { g.fillStyle = c; g.beginPath(); pts.forEach(([a, b], i) => (i ? g.lineTo(X + a, Y + b) : g.moveTo(X + a, Y + b))); g.fill(); };
  const doorX = () => (o.door[0] - o.x) * T;
  switch (o.k) {
    /* ---- Lager außen ---- */
    case 'mtent': { // kompaktes weißes Moschee-Zelt (5 × 4), grün-goldene Bahnen, Halbmond
      F('rgba(0,0,0,.18)', 3, H - 3, W, 5); F('#f6f3ea', 0, 22, W, H - 22); for (let i = 0; i < W; i += 10) F('#e9e3d2', i, 22, 1, H - 22);
      poly('#ece6d6', [[-5, 25], [W / 2 - 8, -2], [W / 2 + 8, -2], [W + 5, 25]]);
      for (let i = 0; i < 5; i++) { const a = -5 + i * (W + 10) / 5; poly('#2f7a5a', [[W / 2 - 8 + i * 4, -1], [W / 2 - 6 + i * 4, -1], [a + 9, 24], [a + 2, 24]]); }
      F('#2f7a5a', 0, 25, W, 3); for (let i = 6; i < W - 6; i += 12) poly('#e6c35a', [[i, 33], [i + 3, 30], [i + 6, 33], [i + 3, 36]]);
      F('#e6c35a', W / 2 - 1, -14, 2, 13); g.fillStyle = '#e6c35a'; g.beginPath(); g.arc(X + W / 2, Y - 16, 4, 0, 7); g.fill(); g.fillStyle = '#ece6d6'; g.beginPath(); g.arc(X + W / 2 + 2, Y - 17, 3.2, 0, 7); g.fill();
      const dx = doorX(); F('#1f4f3c', dx - 3, H - 22, 22, 22); poly('#2f7a5a', [[dx - 5, H - 22], [dx + 8, H - 30], [dx + 21, H - 22]]); F('#e6c35a', dx + 7, H - 19, 2, 17);
      for (const wx of [6, W - 18]) { F('#c9d8d0', wx, 40, 12, 12); F('#2f7a5a', wx, 38, 12, 2); } break; }
    case 'ktent': { // großes Küchenzelt mit gestreiftem Vordach und Ofenrohr
      F('rgba(0,0,0,.18)', 3, H - 3, W, 5); F('#f4efe2', 0, 20, W, H - 20); for (let i = 0; i < W; i += 12) F('#e4dccb', i, 20, 1, H - 20);
      poly('#e8e0cc', [[-5, 24], [12, -2], [W - 12, -2], [W + 5, 24]]); for (let i = 0; i < 8; i++) poly(i % 2 ? '#c9573a' : '#f4efe2', [[-5 + i * (W + 10) / 8, 24], [-5 + (i + 1) * (W + 10) / 8, 24], [-5 + (i + 1) * (W + 10) / 8, 30], [-5 + i * (W + 10) / 8, 30]]);
      F('#6a5a50', W - 22, -14, 6, 16); F('rgba(220,220,220,.5)', W - 22, -22, 6, 5); F('rgba(220,220,220,.35)', W - 18, -30, 8, 6);
      const dx = doorX(); F('#6a4a2a', dx - 2, H - 24, 20, 24); F('#f4efe2', dx - 6, H - 26, 6, 26); F('#f4efe2', dx + 16, H - 26, 6, 26);
      F('#e8e0cc', 8, 36, 22, 10); F('#8a6a44', 10, 40, 18, 2); F('#e8e0cc', W - 30, 36, 22, 10); F('#c9a44a', W - 26, 38, 6, 6); break; }
    case 'ftent': { // dunkles Schmiede-Zelt mit Esse
      F('rgba(0,0,0,.2)', 3, H - 3, W, 5); F('#5a524a', 0, 14, W, H - 14); for (let i = 0; i < W; i += 10) F('#4a443e', i, 14, 1, H - 14);
      poly('#4a443e', [[-4, 18], [10, -4], [W - 10, -4], [W + 4, 18]]); F('#3a342e', -4, 16, W + 8, 3);
      F('#5a524a', W - 14, -16, 8, 14); F('#ff8a3a', W - 13, -18, 6, 3); F('rgba(255,140,60,.35)', W - 15, -24, 10, 6);
      const dx = doorX(); F('#2a2420', dx - 1, H - 22, 18, 22); F('#ff6a2a', dx + 2, H - 12, 12, 6); F('#ffc04a', dx + 5, H - 10, 6, 3); F('#8a8a90', 6, 24, 10, 3); F('#8a8a90', 9, 27, 4, 2); break; }
    case 'ctent': { // grünes Betreuer-Zelt (3 × 3)
      F('rgba(0,0,0,.18)', 0, H - 2, W, 4); poly('#6a7a4a', [[W / 2, -6], [W + 3, H], [-3, H]]); poly('#5a6a3a', [[W / 2, -6], [W + 3, H], [W / 2 + 2, H]]);
      poly('#3a4426', [[W / 2, 14], [W / 2 + 8, H], [W / 2 - 8, H]]); F('#8a7a5a', W / 2 - 1, -8, 2, 4);
      if (o.b === 'hut2') { F('#f4f1e8', 6, 22, 10, 10); F('#2f8a4a', 10, 23, 2, 8); F('#2f8a4a', 7, 26, 8, 2); }
      if (o.b === 'hut1') { F('#e8e0cc', 4, 24, 12, 6); F('#3a5a7a', 6, 26, 8, 1); }
      if (o.b === 'hut3' && S) { poly(D.CHARS[S.chosen].colors.shirt, [[W / 2 + 1, -18], [W / 2 + 12, -14], [W / 2 + 1, -10]]); F('#5a3a1e', W / 2, -18, 1, 12); }
      break; }
    case 'stent': { // Sanitär-Zelt: hochkant, blau-weiß gestreifte Plane, blaues Schild
      F('rgba(0,0,0,.2)', 4, H - 2, W, 5); F('#eef2f4', 0, 14, W, H - 14); for (let i = 0; i < W; i += 10) F('#2a5280', i, 14, 4, H - 14);
      poly('#dfe6ea', [[-5, 18], [W / 2 - 6, -6], [W / 2 + 6, -6], [W + 5, 18]]); for (let i = 0; i < 6; i++) { const a = -5 + i * (W + 10) / 6; poly('#1E3F66', [[W / 2 - 6 + i * 2, -5], [W / 2 - 5 + i * 2, -5], [a + 9, 18], [a + 4, 18]]); }
      F('#1E3F66', 0, 17, W, 3); F('#a8a090', W / 2 - 1, -12, 2, 8);
      const dx = doorX(); F('#16263B', dx - 2, H - 26, 20, 26); poly('#2a5280', [[dx - 4, H - 26], [dx + 8, H - 32], [dx + 20, H - 26]]); F('#e6c35a', dx + 13, H - 14, 2, 2);
      F('#1E3F66', W / 2 - 16, 28, 32, 11); F('#ffffff', W / 2 - 12, 30, 5, 7); F('#ffffff', W / 2 + 2, 30, 2, 7); F('#ffffff', W / 2 + 6, 30, 2, 7); break; }
    case 'wtent': { // kleines weißes Teilnehmer-Zelt, Eingang nach rechts
      F('rgba(0,0,0,.18)', 0, H - 2, W + 2, 4);
      poly('#f4f1e8', [[-2, H], [W / 2 - 4, 2], [W / 2 + 4, 2], [W + 2, H]]); poly('#dcd6c4', [[W / 2, 2], [W / 2 + 4, 2], [W + 2, H], [W / 2 + 6, H]]);
      F('#a89e88', W / 2 - 1, -4, 2, 7); poly('#8a8070', [[W - 4, 18], [W + 1, H - 2], [W - 6, H - 2]]); poly('#bfb8a2', [[W - 10, 16], [W - 4, 18], [W - 6, H - 2], [W - 14, H - 2]]);
      F('#c9573a', 8, 26, 3, 3); g.fillStyle = '#5a5246'; g.font = '7px monospace'; g.fillText(String((o.n || 0) + 1), X + 13, Y + 36); break; }
    case 'car': { // Momos Auto hochkant: Haube oben, offener Kofferraum unten mit Waren
      F('rgba(0,0,0,.25)', 3, 4, W, H); for (const [wx, wy] of [[-2, 10], [W - 2, 10], [-2, H - 22], [W - 2, H - 22]]) F('#1a1a1a', wx, wy, 4, 10);
      F('#4a6a8a', 1, 0, W - 2, H - 12); F('#5a7a9a', 3, 2, W - 6, 10); F('#f2d58a', 3, 0, 4, 2); F('#f2d58a', W - 7, 0, 4, 2);
      F('#bcd8e8', 4, 14, W - 8, 8); F('#3a5a7a', 3, 22, W - 6, 14); F('#bcd8e8', 4, 36, W - 8, 4);
      F('#3a5a7a', 1, H - 14, W - 2, 12); F('#2a2a2a', 3, H - 13, W - 6, 10); F('#4a6a8a', -1, H - 2, W + 2, 4);
      F('#c9a46a', 4, H - 12, 6, 5); F('#b08a56', 11, H - 12, 5, 5); F('#d0304a', 18, H - 12, 4, 6); F('#e6c35a', 23, H - 11, 5, 4); F('#5ab0ff', 6, H - 7, 4, 4); F('#e8e0cc', 12, H - 6, 8, 3); break; }
    case 'board': { // schwarze Aufgabentafel mit 2 × 4 Zetteln
      F('rgba(0,0,0,.25)', 2, 14, W, 3); F('#5a3a1e', 3, 4, 3, 12); F('#5a3a1e', W - 6, 4, 3, 12); F('#000000', 0, -8, W, 16); F('#3a3a3a', 0, -8, W, 1);
      const cols = ['#e6c35a', '#7ac8ff', '#a6e47c', '#ff8a8a', '#ffffff', '#c58bff', '#ffd09a', '#9ae0d0'];
      for (let i = 0; i < 8; i++) F(cols[i], 2 + (i % 4) * 7.5, -6 + ((i / 4) | 0) * 7, 5, 5); break; }
    case 'court': g.strokeStyle = '#fbfbf4'; g.lineWidth = 1.5; g.strokeRect(X + 2, Y + 2, W - 4, H - 4); g.beginPath(); g.moveTo(X + 2, Y + H / 2); g.lineTo(X + W - 2, Y + H / 2); g.stroke(); break;
    case 'vnet': F('#8a8a80', 5, 2, 3, 13); F('#8a8a80', W - 8, 2, 3, 13); F('rgba(0,0,0,.2)', 6, 13, W - 12, 3); break;   // Pfosten links und rechts; das Netz quer kommt in renderDynamic
    case 'ballbag': F('#2a5a8a', 3, 4, 10, 11); F('#1a3a5a', 3, 4, 10, 2); F('#f4f4f0', 5, 1, 6, 4); break;
    case 'lostbox': F('#8a6a44', 1, 4, 14, 11); F('#c9a46a', 1, 3, 14, 3); F('#f4efe0', 4, 7, 8, 4); F('#3a3a3a', 5, 8, 6, 1); break;
    case 'cavehole': { // ebenerdiger Höhleneingang: Loch im Boden mit Steinstufen, Steinkante passend zum Waldabschnitt
      const rim = ['#6a6460', '#6a6460', '#5a7a5a', '#7a8088', '#6a4a40', '#2a2632'][o.zone || 1], tuft = thOf(m.theme).fc[2];
      g.fillStyle = 'rgba(30,20,12,.35)'; g.beginPath(); g.ellipse(X + W / 2, Y + H / 2 + 4, W / 2 + 4, H / 2 + 2, 0, 0, 7); g.fill();
      F(rim, 4, 4, W - 8, H - 6); F('#171210', 8, 8, W - 16, H - 12); for (let i = 0; i < 3; i++) F('#4a4440', 12 + i * 2, 12 + i * 4, W - 24 - i * 4, 2);
      for (let i = 0; i < 6; i++) F(tuft, 2 + i * 8, 2 + (i % 2) * 2, 4, 3);
      g.fillStyle = 'rgba(255,240,200,.85)'; g.font = 'bold 7px monospace'; g.fillText(String(o.zone || 1), X + W - 9, Y + 8); break; }
    case 'pedestal': F('rgba(0,0,0,.25)', 1, 12, 14, 3); F('#6a6460', 3, 6, 10, 9); F('#8a847e', 2, 4, 12, 3); F('#4a4440', 3, 13, 10, 2); break;
    case 'tablet': F('#5a5652', 1, 1, 14, 15); F('#7a7672', 2, 1, 12, 3); F('#3a3632', 4, 6, 8, 1); F('#3a3632', 4, 9, 6, 1); F('#3a3632', 4, 12, 7, 1); F('#8B0000', 11, 9, 2, 2); break;
    case 'bench': F('#5a3a1e', 2, 9, 2, 6); F('#5a3a1e', W - 4, 9, 2, 6); F('#8a6440', 0, 5, W, 5); F('#a07850', 0, 5, W, 1); break;
    case 'benchv': F('#5a3a1e', 9, 2, 6, 2); F('#5a3a1e', 9, H - 4, 6, 2); F('#8a6440', 5, 0, 5, H); F('#a07850', 5, 0, 1, H); break;
    case 'fire': g.fillStyle = 'rgba(40,30,20,.35)'; g.beginPath(); g.arc(X + W / 2, Y + H / 2, 22, 0, 7); g.fill();
      for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; F('#7a7672', W / 2 + Math.cos(a) * 17 - 3, H / 2 + Math.sin(a) * 15 - 2, 6, 5); }
      F('#5a3a1e', 14, 22, 20, 4); F('#4a2e16', 20, 16, 4, 18); F('#2a2420', 18, 20, 12, 8); break;
    case 'bin': F('#3a5a3a', 3, 4, 10, 11); F('#4a7a4a', 2, 2, 12, 3); F('#2a4a2a', 5, 7, 1, 7); F('#2a4a2a', 10, 7, 1, 7); break;
    case 'reeds': for (let i = 0; i < 9; i++) { F(i % 2 ? '#6a8a3a' : '#8a9a4a', 2 + i * 3, 2 + (i % 3) * 2, 2, 14 - (i % 3) * 2); F('#7a5a2a', 2 + i * 3, 1 + (i % 3) * 2, 2, 3); } break;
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
    case 'closet': if (o.blue) { F('#0e1a2a', 0, 0, W, H); F('#2a5280', 1, 1, W - 2, H - 2); F('#16263B', W / 2 - 1, 1, 2, H - 2); F('#e6c35a', W / 2 - 4, H / 2, 2, 2); F('#e6c35a', W / 2 + 2, H / 2, 2, 2); break; }
      F('#7a5634', 0, 0, W, H); F('#6a4a2a', W / 2 - 1, 2, 2, H - 4); F('#e6c35a', W / 2 - 4, H / 2, 2, 2); F('#e6c35a', W / 2 + 2, H / 2, 2, 2); F('#5a3a1e', 0, H - 2, W, 2); break;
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
    case 'stall': F('#0e1a2a', 0, 0, W, 2); F('#0e1a2a', 0, H - 2, W, 2); F('#2a5280', 0, 2, 3, H - 4); F('#8fb0d0', 3, 2, W - 3, H - 4);
      F('#ffffff', 14, 6, 12, 10); F('#d8e0e2', 16, 8, 8, 6); F('#ffffff', 15, 3, 10, 4); F('#e6c35a', 1, H / 2 - 1, 2, 2); break;
    case 'shower': F('#0e1a2a', 0, 0, W, 2); F('#0e1a2a', 0, H - 2, W, 2); F('#9ac0e0', 0, 2, W - 3, H - 4); for (let r = 6; r < H - 2; r += 6) F('#7aa0c0', 0, r, W - 3, 1);
      F('#2a5280', W - 3, 2, 3, H - 4); F('#8a8a90', 4, 3, 4, 3); F('#5ab0e0', 5, 7, 1, 6); F('#5ab0e0', 7, 7, 1, 8); break;
    case 'sink': F('#9ac0e0', 2, -2, 12, 4); F('#ffffff', 2, 4, 12, 7); F('#c8d8de', 4, 5, 8, 4); F('#8a8a90', 7, 1, 2, 3); break;
    /* ---- Innen: Hütten & Zelte ---- */
    case 'bed': { const c = o.own && S ? D.CHARS[S.chosen].colors.shirt : '#6a5a4a'; F('#5a3a1e', 0, 0, W, H); F('#f4f1e8', 2, 2, W - 4, 8); F(c, 2, 10, W - 4, H - 12); F('rgba(255,255,255,.15)', 2, 10, W - 4, 3); break; }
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

/* ================================================================ KARTE ZEICHNEN */
const GRASSY = new Set(['.', ',', '"', 'g', 'f']);
function prerender(m, S) { // statische Ebene (Spielerfarbe am eigenen Zelt → nach Spielstart neu bauen)
  const c = document.createElement('canvas'); c.width = m.w * T; c.height = m.h * T; const g = c.getContext('2d');
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) drawTile(g, m.t[y][x], x, y, m.theme);
  // sprießende Grasbüschel an allen festen Waldkanten: werden in renderDynamic gezeichnet und wiegen sich im Wind
  const solidTree = (x, y) => m.t[y] && (m.t[y][x] === 'T' || m.t[y][x] === 'F'); m.tufts = [];
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    if (!GRASSY.has(m.t[y][x]) || !(solidTree(x - 1, y) || solidTree(x + 1, y) || solidTree(x, y - 1) || solidTree(x, y + 1))) continue;
    const n = 3 + ((hash(x, y, 31) * 3) | 0);
    for (let i = 0; i < n; i++) m.tufts.push({ x: x * T + ((hash(x, y, 40 + i) * 13) | 0), y: y * T + 4 + ((hash(y, x, 50 + i) * 10) | 0), h: 3 + ((hash(x, y, 60 + i) * 4) | 0), c: i % 2, ph: hash(x, y, 70 + i) * 6.28 });
  }
  m.water = []; for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.t[y][x] === '~') m.water.push([x, y]);
  for (const o of m.objs) drawObj(g, o, m, S);
  // hohe, mehrlagige Randbäume: Kronen ragen über die Kachel nach oben
  const cols = thOf(m.theme).fc;
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.t[y][x] === 'F') {
    const X = x * T + 8, Y = y * T, s = 0.85 + hash(x, y, 70) * 0.3;
    const blob = (dx, dy, r, col) => { g.fillStyle = col; g.beginPath(); g.arc(X + dx * s, Y + dy * s, r * s, 0, 7); g.fill(); };
    if (m.theme === 'fir') { for (let i = 0; i < 4; i++) { g.fillStyle = cols[Math.min(3, i)]; g.beginPath(); g.moveTo(X, Y - 26 * s + i * 2); g.lineTo(X + (10 + i * 2) * s, Y - (8 - i * 6) * s); g.lineTo(X - (10 + i * 2) * s, Y - (8 - i * 6) * s); g.fill(); } continue; }
    blob(0, 2, 11, 'rgba(0,0,0,.18)'); blob(0, -2, 11, cols[0]); blob(-5, -9, 8, cols[1]); blob(5, -10, 8, cols[1]); blob(0, -16, 8, cols[2]); blob(-2, -19, 4, cols[3]); blob(3, -6, 3, cols[3]);
    if (m.theme === 'redwood') { g.fillStyle = '#d0b8a8'; g.fillRect(X - 6 * s, Y - 12 * s, 1, 1); g.fillRect(X + 7 * s, Y - 4 * s, 1, 1); }
  }
  m.layer = c; m.layerFor = S ? S.chosen : null;
}
function renderBase(g, m, cam, VW, VH, S) {
  if (!m.layer || (S && m.layerFor !== S.chosen && (m.id === 'camp' || m.id === 'hut3'))) prerender(m, S);
  g.fillStyle = m.interior ? '#1d1a16' : m.theme === 'cave' ? '#0a0806' : m.theme === 'bunker' ? '#1a1c1e' : thOf(m.theme).fc[0];
  g.fillRect(0, 0, VW, VH); g.drawImage(m.layer, cam.ox, cam.oy);
}
/* ctx: { S, animT, blink, targets:Set, marked(id), gather:[{x,y,item}], ball:{x,y}, dt } */
function renderDynamic(g, m, cam, ctx) {
  const { S, animT, blink, targets, marked } = ctx, ox = cam.ox, oy = cam.oy;
  const F = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(ox + x, oy + y, w, h); };
  if (WL.map.shake > 0) WL.map.shake -= ctx.dt || 16;
  const VW = g.canvas.width, VH = g.canvas.height, vis = (x, y, pad = 24) => ox + x > -pad && ox + x < VW + pad && oy + y > -pad && oy + y < VH + pad, night = isNight(S);
  // See: mehrphasige Wellen, Sonnen- bzw. Mondglitzern
  if (m.water) for (const [wx, wy] of m.water) { const X = wx * T, Y = wy * T; if (!vis(X, Y)) continue;
    const ph = (animT / 420 + hash(wx, wy, 3) * 4) % 4 | 0, sh = Math.sin(animT / 700 + wx * 0.7 + wy * 1.3);
    F('rgba(140,200,240,.55)', X + ((hash(wx, wy) * 10 + ph * 2) % 12 | 0), Y + 4 + (sh > 0 ? 1 : 0), 4, 1);
    F('rgba(140,200,240,.4)', X + ((hash(wy, wx) * 10 + 12 - ph * 2) % 12 | 0) + 1, Y + 11 - (sh > 0 ? 1 : 0), 3, 1);
    if (hash(wx, wy, 9) > 0.72 && Math.sin(animT / 230 + hash(wx, wy, 8) * 30) > 0.86) { const c = night ? 'rgba(220,230,255,.9)' : '#fffbe0'; F(c, X + 6, Y + 7, 3, 1); F(c, X + 7, Y + 6, 1, 3); } }
  // Grasbüschel wiegen sich im Wind (Spitzen schwingen um 1 px)
  if (m.tufts) for (const t of m.tufts) { if (!vis(t.x, t.y)) continue; const sw = Math.round(Math.sin(animT / 650 + t.ph + t.x * 0.02) * 1.2);
    F(t.c ? '#3e7a2a' : '#6ab846', t.x, t.y - t.h + 2, 1, t.h - 2); F(t.c ? '#3e7a2a' : '#6ab846', t.x + sw, t.y - t.h, 1, 2); F(t.c ? '#2e6a20' : '#5aa83a', t.x + 1, t.y - t.h + 2, 1, t.h - 3); F('#8ad060', t.x + sw, t.y - t.h, 1, 1); }
  // Höhlen: pulsierende Kristalle und flackernde Wandfackeln
  if (m.crystals) for (const c of m.crystals) { const X = c.x * T, Y = c.y * T; if (!vis(X, Y)) continue; const p = 0.55 + 0.45 * Math.sin(animT / 480 + c.x * 1.7 + c.y);
    g.save(); g.globalAlpha = 0.35 * p; g.fillStyle = c.hue; g.beginPath(); g.arc(ox + X + 8, oy + Y + 9, 9, 0, 7); g.fill(); g.restore();
    F(shade(c.hue, 0.6), X + 5, Y + 6, 3, 8); F(c.hue, X + 8, Y + 3, 3, 11); F(shade(c.hue, 0.75), X + 11, Y + 8, 2, 6); F(lighten(c.hue, 0.6), X + 9, Y + 4, 1, 4); if (p > 0.92) F('#ffffff', X + 9, Y + 3, 1, 1); }
  if (m.sconces) for (const c of m.sconces) { const X = c.x * T, Y = c.y * T; if (!vis(X, Y)) continue; const f1 = Math.sin(animT / 70 + c.x), f2 = Math.cos(animT / 53 + c.y);
    F('#4a3a2a', X + 7, Y + 8, 2, 7); F('#6a5a4a', X + 5, Y + 7, 6, 2); F('#ff6a1a', X + 5, Y + 1 - (f1 > 0 ? 1 : 0), 6, 6); F('#ffa03a', X + 6 + (f2 > 0.3 ? 1 : 0), Y + 2, 4, 4); F('#fff0a0', X + 7, Y + 4, 2, 2);
    if (f1 > 0.7) F('#ffd04a', X + 8, Y - 3, 1, 1); }
  for (const s of m.qspots) {
    const X = s.x * T, Y = s.y * T, done = marked(s.id), hot = blink && targets.has(s.id);
    if (s.art === 'none') { if (hot) F('#ffe68a', X + 7, Y - 6, 3, 3); continue; }
    if (s.art === 'net') { const c = m.court, nx = (c.x0 - 1) * T + 6, nw = (c.x1 - c.x0 + 3) * T - 12, ny = c.netY * T;   // Netz quer über das senkrechte Feld
      if (!done && !S.flags.netUp) { F('rgba(240,240,230,.75)', nx + 2, ny + 12, nw - 4, 2); F('rgba(240,240,230,.5)', nx + nw / 2 - 10, ny + 13, 20, 2); }
      else { F('rgba(255,255,255,.9)', nx, ny + 3, nw, 2); for (let i = 0; i < nw; i += 4) F('rgba(255,255,255,.55)', nx + i, ny + 5, 1, 6); F('rgba(255,255,255,.75)', nx, ny + 11, nw, 1); }
      if (hot) F('#ffe68a', X + 7, Y - 6, 3, 3); continue; }
    if (['ball', 'plush', 'lamp', 'cap'].includes(s.art)) { if (done) continue;
      if (s.art === 'ball') { F('#f4f4f0', X + 4, Y + 5, 8, 8); F('#3a7ac0', X + 5, Y + 7, 6, 2); F('#e6c35a', X + 6, Y + 10, 4, 1); }
      if (s.art === 'plush') { F('#d8c8b8', X + 4, Y + 6, 8, 8); F('#d8c8b8', X + 4, Y + 2, 2, 5); F('#d8c8b8', X + 10, Y + 2, 2, 5); F('#2a2a2a', X + 6, Y + 8, 1, 1); F('#2a2a2a', X + 9, Y + 8, 1, 1); }
      if (s.art === 'lamp') { F('#3a3a40', X + 3, Y + 8, 9, 4); F('#ffe68a', X + 12, Y + 8, 2, 4); }
      if (s.art === 'cap') { F('#3a8a3a', X + 3, Y + 7, 9, 5); F('#2a6a2a', X + 10, Y + 10, 4, 2); }
      if (hot) F('#ffe68a', X + 7, Y - 2, 2, 2); continue; }
    if (s.art === 'cache') { if (!done) { F('#7a7a80', X + 3, Y + 6, 10, 8); F('#5a5a60', X + 3, Y + 6, 10, 2); F('#8B0000', X + 7, Y + 9, 2, 2); } if (hot) F('#ffe68a', X + 7, Y, 3, 3); continue; }
    if (!done) { F('rgba(170,150,110,.7)', X + 2, Y + 6, 11, 6); F('rgba(140,120,90,.7)', X + 5, Y + 8, 5, 2); if (hot) F('#ffe68a', X + 7, Y + 1, 2, 2); }
  }
  for (const o of m.objs) {
    const X = o.x * T, Y = o.y * T;
    if (o.k === 'stall' && !marked(o.id)) { F('#8a7a4a', X + 16, Y + 9, 3, 2); F('#7a6a3a', X + 21, Y + 12, 2, 2); F('#9a8a5a', X + 10, Y + 26, 4, 2); }
    if (o.k === 'mess' && !marked(o.id)) { F('#c9573a', X + 2, Y + 6, 6, 4); F('#e6c35a', X + 10, Y + 4, 7, 5); F('#f4f1e8', X + 19, Y + 8, 5, 3); F('#3a6a9a', X + 25, Y + 5, 4, 6); F('#5a3a1e', X + 14, Y + 11, 6, 2); }
    if (o.k === 'ctent' && o.b === 'hut4' && !S.flags.revealed) { const dx = (o.door[0] - o.x) * T; F('#c9a44a', X + dx + 5, Y + o.h * T - 12, 6, 5); F('#8a6a2a', X + dx + 6, Y + o.h * T - 16, 4, 4); }
    if (o.k === 'pedestal') { if (!S.flags[m.boss.flag]) { F('#c9a44a', X + 5, Y - 1, 6, 5); F('#e6c35a', X + 6, Y, 2, 2); if (blink) F('#fff6c0', X + 10, Y - 2, 1, 1); } }
    if (o.id && targets.has(o.id) && blink) F('#ffe68a', X + o.w * 8 - 1, Y - 6, 3, 3);
  }
  for (const o of m.dyn) {
    if (o.k === 'treerow') { // Baumreihe: geschlossen stehen die Bäume dicht im Weg; offen sind sie zur Seite gerückt
      const open = isOpen(S, o.lockedUntil), cols = thOf(m.theme).fc, X = o.x * T;
      const tree = (tx, ty) => { F('rgba(0,0,0,.25)', tx + 2, ty + 12, 12, 4); F(thOf(m.theme).trunk, tx + 6, ty + 8, 4, 8); F(cols[1], tx, ty, 16, 10); F(cols[2], tx + 2, ty - 3, 12, 7); F(cols[3], tx + 4, ty - 3, 4, 2); };
      if (!open) { for (let r = 1; r < o.h - 1; r++) for (let c = 0; c < o.w; c++) tree(X + c * T, (o.y + r) * T); if (blink && S.flags.ev1 === 'done') F('#ffe68a', X + o.w * 8 - 1, (o.y + 1) * T - 6, 2, 2); }
      else { for (let c = 0; c < o.w; c++) { tree(X + c * T - 3, o.y * T - 4); tree(X + c * T + 3, (o.y + o.h - 1) * T + 4); } F('rgba(255,240,180,.08)', X, (o.y + 1) * T, o.w * T, (o.h - 2) * T); }
    }
    if (o.k === 'ladder' && S.flags[o.when]) { const X = o.x * T, Y = o.y * T; F('#171210', X + 1, Y + 1, 14, 14); F('#8a6a44', X + 3, Y - 6, 2, 20); F('#8a6a44', X + 11, Y - 6, 2, 20); for (let i = 0; i < 4; i++) F('#a07850', X + 3, Y - 4 + i * 5, 10, 2); if (blink) F('#ffe68a', X + 7, Y - 10, 2, 2); }
  }
  if (m.id === 'camp') {
    if (fireLit(S)) { // Lagerfeuer: warmer, pulsierender Lichtschein auf Boden und Zelten, mehrlagige Flammenzungen, Glut, aufsteigende Funken, Hitzeflimmern
      const X = m.fire.x * T, Y = m.fire.y * T, cx = ox + X + 24, cy = oy + Y + 26, pulse = 0.82 + 0.1 * Math.sin(animT / 130) + 0.08 * Math.sin(animT / 47);
      g.save(); g.globalCompositeOperation = 'lighter'; const gl = g.createRadialGradient(cx, cy, 4, cx, cy, 70 * pulse); gl.addColorStop(0, 'rgba(255,150,60,.35)'); gl.addColorStop(0.5, 'rgba(255,110,40,.12)'); gl.addColorStop(1, 'rgba(255,90,30,0)');
      g.fillStyle = gl; g.fillRect(cx - 80, cy - 80, 160, 160); g.restore();
      for (let i = 0; i < 7; i++) { const ph = animT / (60 + i * 13) + i * 1.9, hgt = 13 + 6 * Math.sin(ph) + (i % 3) * 3, w = 4 + (i % 2) * 2, fx = X + 14 + i * 3 + Math.round(Math.sin(ph * 0.7) * 1.5);
        const cols = ['#c83a10', '#ff5a1a', '#ff8a2a', '#ffb03a']; F(cols[i % 4], fx, Y + 30 - hgt, w, hgt); F(i % 2 ? '#ffd04a' : '#ffe68a', fx + 1, Y + 30 - hgt * 0.55, w - 2, hgt * 0.4); }
      F('#fff6c0', X + 21, Y + 22, 6, 5); F('#ffcf60', X + 18, Y + 26, 12, 4);
      for (let i = 0; i < 4; i++) if (Math.sin(animT / 110 + i * 2.3) > 0.2) F(i % 2 ? '#ff7a2a' : '#ffb04a', X + 12 + i * 7, Y + 31, 2, 1);   // Glut
      for (let i = 0; i < 12; i++) { const life = ((animT / 1400 + i * 0.137) % 1), ex = X + 22 + Math.sin(life * 9 + i * 2.1) * (4 + life * 10), ey = Y + 16 - life * 46;
        if (life < 0.92) F(life < 0.4 ? '#fff0a0' : life < 0.7 ? '#ffb04a' : '#c8501a', ex, ey, 1, 1); }
      g.save(); g.globalAlpha = 0.07; g.fillStyle = '#ffe0b0'; for (let i = 0; i < 5; i++) { const yy = oy + Y - 4 - i * 5, sh = Math.sin(animT / 120 + i * 1.3) * 2; g.fillRect(ox + X + 14 + sh, yy, 20, 2); } g.restore(); }
    if (S.flags.gas8 && S.day === D.GAS_EVENT.day) { // nach dem Gasflaschen-Knall: Rußfleck hinter dem Küchenzelt, Rauch steigt auf
      const X = 30 * T, Y = 6 * T; g.save(); g.globalAlpha = 0.55; F('#1a1410', X - 6, Y + 2, 22, 10); F('#2a2018', X - 2, Y, 14, 14); g.restore(); F('#6a6a70', X + 2, Y + 4, 6, 4); F('#c84a1a', X + 3, Y + 5, 3, 2);
      for (let i = 0; i < 7; i++) { const life = ((animT / 2600) + i / 7) % 1, r = 3 + life * 9; g.fillStyle = `rgba(70,66,64,${0.5 * (1 - life)})`; g.beginPath(); g.arc(ox + X + 5 + Math.sin(life * 5 + i) * 6 + life * 10, oy + Y - life * 70, r, 0, 7); g.fill(); } }
    if (S.flags.revealed) { const X = m.hatch[0] * T, Y = m.hatch[1] * T; F('#3a3a40', X, Y + 2, 16, 13); F('#151515', X + 2, Y + 4, 12, 9); if (blink && !S.flags.won) F('#ffe68a', X + 7, Y - 6, 2, 2); }
  }
  if (S.drop && S.drop.map === m.id) { const X = S.drop.x * T, Y = S.drop.y * T; F('#6a4a2a', X + 4, Y + 7, 8, 7); F('#8a6a44', X + 5, Y + 5, 6, 3); F('#e6c35a', X + 6, Y + 10, 2, 2); if (blink) F('#ffe68a', X + 11, Y + 3, 2, 2); }
  for (const s of ctx.gather || []) { const X = s.x * T, Y = s.y * T, c = s.item === 'Beeren' ? '#d0304a' : s.item === 'Waldpilze' ? '#c9a070' : '#9ad65a';
    F('#2f6a28', X + 3, Y + 7, 10, 7); F(c, X + 5, Y + 8, 2, 2); F(c, X + 9, Y + 10, 2, 2); F(c, X + 7, Y + 6, 2, 2); if (blink) F('#fff', X + 12, Y + 4, 1, 1); }
  if (m.chests) for (const c of m.chests) { const X = c.x * T, Y = c.y * T; F('#6a4a2a', X + 2, Y + 5, 12, 10); F(S.opened[c.id] ? '#2a1a10' : '#c9a44a', X + 2, Y + 4, 12, 3); F('#e6c35a', X + 7, Y + 8, 2, 3); }
  if (m.veins) for (const v of m.veins) { const X = v.x * T, Y = v.y * T, used = (S.flags.veins || {})[v.id] === S.day;
    F(v.dark ? '#2a2a34' : '#6a6a70', X + 2, Y + 3, 12, 11); F(v.dark ? '#14141c' : '#5a5a60', X + 2, Y + 12, 12, 2);
    if (!used) { F(v.dark ? '#7a6aa0' : '#b8c0c8', X + 5, Y + 6, 3, 2); F(v.dark ? '#a090d0' : '#d0d8e0', X + 9, Y + 8, 2, 2); if (blink) F('#ffffff', X + 10, Y + 5, 1, 1); } }
  if (m.boss && !S.flags[m.boss.flag]) { const X = m.boss.x * T, Y = m.boss.y * T, E = D.ENEMIES[m.boss.key], bob = Math.sin(animT / 400) > 0 ? 1 : 0;
    F('rgba(0,0,0,.35)', X - 8, Y + 13, 32, 5);
    if (E.sprite === 'human') g.drawImage(spriteCanvas({ ...HIKER, style: 'wild', hair: '#3a3a42' }, 'down', 0, { possessed: true, breath: bob, eyePulse: Math.sin(animT / 260) > 0.4 }), Math.round(ox + X - 8), Math.round(oy + Y - 22 - bob), 32, 36);
    else g.drawImage(mobCanvas(E.sprite, 'left', 0, E.tint), Math.round(ox + X - 12), Math.round(oy + Y - 14 - bob), 40, 32);
  }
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
  if (m.zone && (m.zone >= 3 || night)) { // tiefer Wald: tagsüber treibende Staubkörnchen, nachts Glühwürmchen
    const n = 10 + m.zone * 4; for (let i = 0; i < n; i++) { const a = animT / (2600 + i * 90) + i * 2.4, sx = ((hash(i, m.zone, 11) * VW + Math.cos(a) * 30 + animT / (90 + i * 7)) % (VW + 20)) - 10, sy = (hash(i, m.zone, 12) * VH + Math.sin(a * 1.4) * 18) % VH;
      const on = Math.sin(animT / 320 + i * 1.7); if (night) { if (on > -0.1) { g.fillStyle = on > 0.6 ? '#f4ffa0' : '#b8e070'; g.fillRect(Math.round(sx), Math.round(sy), on > 0.7 ? 2 : 1, on > 0.7 ? 2 : 1); } }
      else { g.fillStyle = m.theme === 'cedar' ? 'rgba(170,150,220,.55)' : m.theme === 'redwood' ? 'rgba(255,190,150,.5)' : 'rgba(255,240,190,.55)'; g.fillRect(Math.round(sx), Math.round(sy), 1, 1); } } }
  if (m.safe && isNight(S)) { const z = m.safe[0], cx = (z.x + z.w / 2) * T, cy = (z.y + z.h / 2) * T; // Glühwürmchen über der Lichtung
    for (let i = 0; i < 14; i++) { const a = animT / 1400 + i * 1.7, px = cx + Math.cos(a * (1 + i % 3 * 0.2)) * (40 + i * 5), py = cy + Math.sin(a * 1.3 + i) * (26 + i * 3); if (Math.sin(animT / 300 + i) > -0.2) F('#fff6a0', px, py, 1, 1); } }
}
/* Dunkelheit: Umgebungslicht nach Ort und Uhrzeit, Lichter schneiden Löcher. ctx.lights: [{x, y, r, flicker}] in Kartenpixeln */
const dark = typeof document !== 'undefined' ? document.createElement('canvas') : null, dctx = dark && dark.getContext('2d');
function ambient(m, S, depth) {
  const A = D.DARKNESS.ambient, f = nightFactor(S);
  if (m.id === 'camp' && eventOn(S) && ['flee', 'running', 'outside1'].includes(S.flags.ev1)) return 0.86;
  if (m.theme === 'cave') return Math.min(0.985, A.cave[clamp(depth || 0, 0, A.cave.length - 1)] + A.caveStep * ((m.caveN || 1) - 1));   // jede Ebene und jede tiefere Höhle dunkler
  if (m.dark) return A.bunker;
  if (m.interior) return A.interiorNight * f;
  if (m.zone) return Math.max(D.DARKNESS.zoneDay[m.theme] || 0, A.forestNight * f);                                 // Waldabschnitte: Nebel, Dämmerung, Schatten
  return A.campNight * f;
}
function renderDarkness(g, m, cam, ctx) {
  const a = ambient(m, ctx.S, ctx.depth); if (a <= 0.01 || !dark) return;
  const VW = g.canvas.width, VH = g.canvas.height; if (dark.width !== VW || dark.height !== VH) { dark.width = VW; dark.height = VH; }
  const tint = (m.zone && D.DARKNESS.zoneTint[m.theme]) || '6,10,30';
  dctx.globalCompositeOperation = 'source-over'; dctx.clearRect(0, 0, VW, VH); dctx.fillStyle = `rgba(${tint},${a})`; dctx.fillRect(0, 0, VW, VH);
  dctx.globalCompositeOperation = 'destination-out';
  for (const L of ctx.lights) {
    const r = L.r + (L.flicker ? Math.sin(ctx.animT / D.DARKNESS.flicker.speedMs) * D.DARKNESS.flicker.amp * 0.6 + Math.sin(ctx.animT / 37) * D.DARKNESS.flicker.amp * 0.4 : 0);
    const x = cam.ox + L.x, y = cam.oy + L.y, gr = dctx.createRadialGradient(x, y, Math.min(4, r * 0.3), x, y, Math.max(r, 2));
    gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(L.hard ? 0.75 : L.crisp ? 0.82 : 0.35, L.crisp ? 'rgba(0,0,0,.97)' : 'rgba(0,0,0,.85)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    dctx.fillStyle = gr; dctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  if (m.safe) { const z = m.safe[0], x = cam.ox + (z.x + z.w / 2) * T, y = cam.oy + (z.y + z.h / 2) * T, r = z.w * T * 0.62, gr = dctx.createRadialGradient(x, y, 10, x, y, r);
    gr.addColorStop(0, 'rgba(0,0,0,.9)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); dctx.fillStyle = gr; dctx.fillRect(x - r, y - r, r * 2, r * 2); }
  g.drawImage(dark, 0, 0);
  const glow = { warm: 'rgba(255,150,60,.07)', gold: 'rgba(255,200,90,.06)', bright: 'rgba(255,240,190,.05)', white: 'rgba(220,235,255,.05)' }[ctx.torchGlow];
  if (glow) { g.fillStyle = glow; g.fillRect(0, 0, VW, VH); }
  if (m.theme === 'fir') for (let i = 0; i < 5; i++) { const y = ((i * 97 + ctx.animT / 60) % (VH + 80)) - 40, x = ((i * 173 + ctx.animT / 90) % (VW + 200)) - 100;   // ziehender Nebel
    const gr = g.createRadialGradient(x, y, 4, x, y, 90); gr.addColorStop(0, 'rgba(220,228,240,.18)'); gr.addColorStop(1, 'rgba(220,228,240,0)'); g.fillStyle = gr; g.fillRect(x - 90, y - 90, 180, 180); }
}

/* ================================================================ FIGUREN (V10.3: Dragon-Quest-VI-Stil)
   Sprite 16 × 18: oben 2 Zeilen Luft für Haarspitzen, darunter der 16 Zeilen hohe Körper.
   Körper mit klarer Anatomie (Kopf, Hals, Schultern, Taille, Arme, Beine, Schuhe), darüber eine eigene Frisur in drei Tönen
   (Schatten · Grundton · Glanzpixel) mit dunkler 1-px-Kontur (#141118). Laufzyklus in 4 Bildern:
   0 Stand/Kontakt · 1 linker Fuß vor · 2 Durchgang · 3 rechter Fuß vor — gegengleicher Armschwung, Haar wippt im Schritt 1 px nach.
   Im Stand: Atmen (Brust/Schultern 1 px), Blinzeln, leichtes Wehen der Haarspitzen im Wind.
   s Haut · e Auge · n Hals · c Hemd · m Ärmel · a Gürtel · p Hose · k Schuh · b Bart */
const HEAD = { down: ['...ssssss...', '..ssssssss..', '..ssssssss..', '..sesssses..', '..ssssssss..', '...ssssss...'],
  up: ['...ssssss...', '..ssssssss..', '..ssssssss..', '..ssssssss..', '..ssssssss..', '...ssssss...'],
  side: ['...ssssss...', '..ssssssss..', '..ssssssss..', '..sssssses..', '..sssssssss.', '...ssssss...'] };
const TORSO = { down: ['.....nn.....', '..mccccccm..', '.mmccccccmm.', '.m.cccccc.m.', '.m.cccccc.m.', '.s..aaaa..s.', '...pppppp...', '...pp..pp...', '...pp..pp...', '...kk..kk...'],
  side: ['.....nn.....', '....cccc....', '...cccccc...', '...ccmmcc...', '...ccmmcc...', '....asaa....', '....pppp....', '....pppp....', '....pp.p....', '....kk.k....'] };
TORSO.up = TORSO.down;
/* Beine & Arme je Laufbild (Zeilen 10, 11 = Arme; 13–15 = Beine) */
const STRIDE = {
  down: { 1: { 10: 'sm.cccccc.m.', 11: '....aaaa..s.', 13: '..pp...pp...', 14: '..pp....pp..', 15: '..kk....kk..' },
          3: { 10: '.m.cccccc.ms', 11: '.s..aaaa....', 13: '...pp...pp..', 14: '..pp....pp..', 15: '..kk....kk..' }, 2: { 13: '...pp..pp...', 14: '...pp..pp...', 15: '...kk..kk...' } },
  up:   { 1: { 10: '.m.cccccc.ms', 11: '.s..aaaa....', 13: '...pp...pp..', 14: '..pp....pp..', 15: '..kk....kk..' },
          3: { 10: 'sm.cccccc.m.', 11: '....aaaa..s.', 13: '..pp...pp...', 14: '..pp....pp..', 15: '..kk....kk..' }, 2: {} },
  side: { 1: { 9: '...cmmmcc...', 10: '...cmmcc....', 11: '....asaa.s..', 13: '...pp..pp...', 14: '..pp....pp..', 15: '..kk....kk..' },
          3: { 9: '...ccmmmc...', 10: '....ccmmc...', 11: '..s.aaaa....', 13: '...pp..pp...', 14: '..pp....pp..', 15: '..kk....kk..' }, 2: { 14: '....pppp....', 15: '....kkk.....' } } };
const EYES = { down: [[5, 5], [10, 5]], side: [[10, 5]], up: [] };       // Augen im 16×18-Sprite
const OUTLINE = '#141118', CONTOUR = '#1c1614';
const hexRgb = (hex) => { const n = parseInt(hex.slice(1).length === 3 ? hex.slice(1).replace(/./g, '$&$&') : hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const shade = (hex, k) => { const [r, gg, b] = hexRgb(hex), f = (v) => Math.max(0, Math.min(255, Math.round(v * k))); return `rgb(${f(r)},${f(gg)},${f(b)})`; };
const lighten = (hex, k) => { const [r, gg, b] = hexRgb(hex), f = (v) => Math.round(v + (255 - v) * k); return `rgb(${f(r)},${f(gg)},${f(b)})`; };
function hairStyleOf(pal) { return pal.style && D.HAIR[pal.style] ? pal.style : pal.hat ? 'kufi' : 'buzz'; }
/* opts: { breath, possessed, blink, bounce, sway (−1/0/1), eyePulse } */
const sprCache = {};
function spriteCanvas(pal, dir, frame, opts) {
  const o = typeof opts === 'object' && opts ? opts : { possessed: !!opts }, f = frame & 3, sway = o.sway | 0;
  const key = JSON.stringify(pal) + dir + f + (o.possessed ? 'p' : '') + (o.breath ? 'b' : '') + (o.blink ? 'k' : '') + (o.bounce ? 'u' : '') + sway + (o.eyePulse ? 'e' : '');
  if (sprCache[key]) return sprCache[key];
  const c = document.createElement('canvas'); c.width = 16; c.height = 18; const g = c.getContext('2d');
  const d = dir === 'left' || dir === 'right' ? 'side' : dir, W = 16, Hh = 18;
  // 1) Körperzeilen zusammensetzen
  let rows = [...HEAD[d], ...TORSO[d]];
  const st = (STRIDE[d] || {})[f]; if (st) for (const r in st) rows[r] = st[r];
  if (pal.beard && d !== 'up') { rows[4] = d === 'side' ? '..ssssssbb..' : '..sbssssbs..'; rows[5] = d === 'side' ? '...ssbbbb...' : '...bbbbbb...'; rows[6] = '....bbbb....';
    if (pal.beardLong) { rows[7] = d === 'side' ? '....cbbc....' : '..mcbbbbcm..'; rows[8] = d === 'side' ? '...ccbbbc...' : '.mmcbbbbcmm.'; rows[9] = d === 'side' ? '...ccbbcc...' : '.m.cbbbbc.m.'; rows[10] = rows[10].replace(/cccccc/, 'ccbbcc'); } }
  const col = { s: pal.skin, e: '#1b1410', n: shade(pal.skin, 0.82), c: pal.shirt, m: shade(pal.shirt, 0.78), p: pal.pants || shade(pal.shirt, 0.6), k: '#2a1d14', b: pal.beard, a: pal.accent || shade(pal.pants || pal.shirt, 0.7) };
  // Pixelraster 16 × 18 (Körper ab Zeile 2)
  const grid = Array.from({ length: Hh }, () => new Array(W).fill(null)), eyeAt = [];
  rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch === '.') return; grid[y + 2][x + 2] = col[ch]; if (ch === 'e') eyeAt.push([x + 2, y + 2]); }));
  // 2) Frisur in drei Tönen darüber
  const hs = D.HAIR[hairStyleOf(pal)][d], hc = pal.hair, hat = pal.hat || '#e8e2d0';
  const tone = { h: hc, H: shade(hc, 0.6), i: lighten(hc, 0.42), o: CONTOUR, u: hat, U: shade(hat, 0.7), w: lighten(hat, 0.5), s: pal.skin };
  const long = D.LONG_HAIR.has(hairStyleOf(pal));
  hs.forEach((r, y) => [...r].forEach((ch, x) => { if (ch === '.') return;
    let yy = y, xx = x + 2;
    if (o.bounce && y <= 1) yy = y + 1;                                   // Schritt: Spitzen wippen 1 px nach
    if (sway && (y <= 1 || (long && y >= 6))) xx += sway;                 // Wind: Spitzen und lange Strähnen wehen
    if (xx >= 0 && xx < W) grid[yy][xx] = tone[ch]; }));
  // 3) Atmen: Oberkörper samt Kopf 1 px tiefer (Brust und Schultern heben und senken sich)
  if (o.breath) { for (let y = 14; y >= 1; y--) grid[y] = grid[y - 1].slice(); grid[0] = new Array(W).fill(null); for (const e of eyeAt) e[1]++; }
  // 4) Augen: blinzeln oder besessen (tiefrot, pulsierend)
  for (const [ex, ey] of eyeAt) { if (!grid[ey] || grid[ey][ex] !== col.e) continue;
    if (o.possessed) grid[ey][ex] = o.eyePulse ? '#c01818' : D.POSSESSED_LOOK.eye; else if (o.blink) grid[ey][ex] = shade(pal.skin, 0.55); }
  // 5) Kinder: kürzerer Körper
  let out = grid; if (pal.child) { out = grid.filter((_, i) => ![10, 13, 17].includes(i)); while (out.length < Hh) out.unshift(new Array(W).fill(null)); }
  // 6) zeichnen (links gespiegelt) und 1-px-Umriss
  for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) { const v = out[y][x]; if (!v) continue; g.fillStyle = v; g.fillRect(dir === 'left' ? W - 1 - x : x, y, 1, 1); }
  const img = g.getImageData(0, 0, W, Hh), px = img.data, solid = (x, y) => x >= 0 && y >= 0 && x < W && y < Hh && px[(y * W + x) * 4 + 3] > 0, add = [];
  for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) if (!solid(x, y) && (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))) add.push([x, y]);
  g.fillStyle = OUTLINE; for (const [x, y] of add) g.fillRect(x, y, 1, 1);
  return (sprCache[key] = c);
}
/* Figur auf die Karte: Schatten skaliert mit dem Schritt, Rumpf wippt im Durchgangsbild 1 px hoch.
   opts zusätzlich: { walking, seed, animT } — im Stand werden Atmen, Blinzeln und Wind aus animT abgeleitet. */
function drawChar(g, pal, dir, frame, px, py, opts) {
  const o = Object.assign({}, opts || {}), f = frame & 3, x = Math.round(px), y = Math.round(py);
  if (o.animT !== undefined) { const t = o.animT + (o.seed || 0) * 977;
    if (!o.walking) { if (o.breath === undefined) o.breath = Math.floor(t / 720) % 2 === 1; o.blink = t % 3400 < 130; o.sway = Math.sin(t / 1300) > 0.82 ? 1 : Math.sin(t / 1300) < -0.92 ? -1 : 0; }
    else o.bounce = f === 1 || f === 3;
    if (o.possessed) o.eyePulse = Math.sin(t / 260) > 0.4; }
  const stride = o.walking && (f === 1 || f === 3), lift = o.walking && f === 2 ? 1 : 0;
  g.fillStyle = 'rgba(0,0,0,.26)'; const sw = stride ? 11 : lift ? 7 : 8; g.fillRect(x + 8 - (sw >> 1), y + 14, sw, 2); if (stride) { g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(x + 8 - (sw >> 1) - 1, y + 14, sw + 2, 1); }
  g.drawImage(spriteCanvas(pal, dir, frame, o), x, y - 3 - lift);
}
const mobCache = {};
function mobCanvas(kind, dir, frame, tint) {
  const key = kind + dir + frame + (tint || ''); if (mobCache[key]) return mobCache[key];
  const c = document.createElement('canvas'); c.width = 20; c.height = 16; const g = c.getContext('2d');
  const R = (x, y, w, h, f) => { g.fillStyle = f; g.fillRect(x, y, w, h); };
  const leg = frame ? 1 : 0;
  if (kind === 'wolf') { R(4, 7, 11, 5, '#6d6f78'); R(3, 6, 3, 2, '#7d8089'); R(14, 4, 5, 5, '#8e9099'); R(15, 2, 1, 2, '#7d8089'); R(17, 2, 1, 2, '#7d8089'); R(18, 7, 2, 2, '#c4c5ca');
    R(5, 12, 2, 3 - leg, '#5a5c64'); R(12, 12, 2, 3 - (1 - leg), '#5a5c64'); R(1, 5, 3, 2, '#6d6f78'); R(17, 5, 1, 1, D.POSSESSED_LOOK.eye); }
  else if (kind === 'boar') { R(3, 6, 12, 7, '#5e4129'); for (let i = 0; i < 5; i++) R(5 + i * 2, 5, 1, 2, '#3b2818'); R(14, 6, 5, 6, '#6e4c30'); R(18, 9, 2, 2, '#a8786a'); R(17, 11, 1, 2, '#e8e0cc');
    R(5, 13, 2, 2 - leg, '#4a3220'); R(12, 13, 2, 2 - (1 - leg), '#4a3220'); R(16, 7, 1, 1, D.POSSESSED_LOOK.eye); }
  else if (kind === 'bear') { R(1, 4, 15, 9, '#3f2a1c'); R(14, 3, 6, 7, '#4e3423'); R(15, 2, 2, 2, '#33221a'); R(18, 7, 2, 2, '#8a6a4a');
    R(3, 13, 3, 3 - leg, '#33221a'); R(11, 13, 3, 3 - (1 - leg), '#33221a'); R(17, 5, 1, 1, D.POSSESSED_LOOK.eye); }
  if (tint) { tintCanvas(c, tint); const ex = { wolf: [17, 5], boar: [16, 7], bear: [17, 5] }[kind]; if (ex) R(ex[0], ex[1], 1, 1, D.POSSESSED_LOOK.eye); }   // Augen bleiben tiefrot
  if (dir === 'left') { const m = document.createElement('canvas'); m.width = 20; m.height = 16; const mg = m.getContext('2d'); mg.translate(20, 0); mg.scale(-1, 1); mg.drawImage(c, 0, 0); return (mobCache[key] = m); }
  return (mobCache[key] = c);
}
const HIKER = { skin: '#c9946a', hair: '#4a2e18', shirt: '#3f6a8a', pants: '#3a3f52', style: 'messy' };
/* Besessene Menschen: verschiedene Wanderer — jeder mit eigener Frisur und Kleidung, die Augen immer tiefrot (#8B0000) */
const HIKERS = [HIKER, { skin: '#d4a072', hair: '#8a5a2a', shirt: '#7a4a3a', pants: '#3a3a3a', style: 'ponytail' }, { skin: '#9a6a44', hair: '#1a1a1a', shirt: '#3a5a3a', pants: '#4a4030', style: 'cap', hat: '#8a2a2a' },
  { skin: '#c08a60', hair: '#5a5a5a', shirt: '#5a4a6a', pants: '#2a2a3a', style: 'wild', beard: '#4a4a4a' }, { skin: '#b8845a', hair: '#2a1a10', shirt: '#6a6a3a', pants: '#3a3f52', style: 'curls' }];
function tintCanvas(c, tint, k = 0.55) { const g = c.getContext('2d'); g.save(); g.globalCompositeOperation = 'source-atop'; g.globalAlpha = k; g.fillStyle = tint; g.fillRect(0, 0, c.width, c.height); g.restore(); }

/* Kampfbild-Grafik (40×40): ganz normale Tiere/Menschen, nur die Augen glühen tiefrot */
const foeArt = {};
function foeImg(kind, tint) {
  const fk = kind + (tint || ''); if (foeArt[fk]) return foeArt[fk];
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
  if (tint) { tintCanvas(c, tint, 0.5); const ey = { wolf: [15, 14, 23], boar: [17, 13, 24], bear: [14, 13, 24] }[kind];
    if (ey) for (const x of [ey[1], ey[2]]) { g.fillStyle = L.eye; g.fillRect(x, ey[0], 3, 2); g.fillStyle = L.glint; g.fillRect(x + 2, ey[0], 1, 1); } }
  return (foeArt[fk] = c.toDataURL());
}
const charPal = (id) => D.CHARS[id].colors;

/* ================================================================ STARTBILDSCHIRM: LAGERFEUER
   Weich gezeichnete (nicht verpixelte) Endlosschleife: Waldlichtung in der Dämmerung, die fünf Betreuer
   sitzen im Kreis um ein lebendiges Feuer — Flammen, Glut, aufsteigende Funken, warmes Streiflicht.
   Alle Bewegungen laufen mit Perioden, die in LOOP aufgehen, damit die Schleife nahtlos ist. */
const LOOP = 8000;
/* Weich gezeichnete Frisuren der Lagerfeuer-Porträts: drei Töne + dunkle Kontur, je Betreuer die Signatur-Frisur.
   (x, y) = Kopfmitte, r = Kopfradius, lx = Blickrichtung (−1 … 1), wind = leichtes Wehen */
function hairVector(g, c, x, y, r, lx, wind) {
  const st = c.style || 'buzz', base = c.hair, dark = shade(base, 0.55), hi = lighten(base, 0.45), TAU = Math.PI * 2;
  const path = (pts, fill) => { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (const q of pts.slice(1)) g.lineTo(q[0], q[1]); g.closePath(); g.fillStyle = fill; g.fill(); g.strokeStyle = '#141118'; g.lineWidth = Math.max(1, r * 0.09); g.stroke(); };
  const P = (ax, ay) => [x + (ax + lx * 0.12 + wind * (ay < -0.6 ? 1 : 0)) * r, y + ay * r];
  const cap = (top, side, fill) => path([P(-1.02, side), P(-1.05, -0.2), P(-0.8, -0.85), P(-0.2, top), P(0.3, top), P(0.85, -0.8), P(1.05, -0.2), P(1.02, side), P(0.7, -0.35), P(-0.7, -0.35)], fill);
  if (st === 'warrior') { cap(-1.12, -0.15, base); for (let i = 0; i < 5; i++) { const ax = -0.7 + i * 0.35; path([P(ax - 0.17, -0.95), P(ax + wind * 2, -1.42 + (i % 2) * 0.12), P(ax + 0.17, -0.95)], i % 2 ? base : dark); } path([P(-0.5, -1.0), P(-0.2, -1.12), P(0.05, -1.0)], hi); }
  else if (st === 'hero') { cap(-1.15, 0.35, base); for (let i = 0; i < 6; i++) { const ax = -0.85 + i * 0.34; path([P(ax - 0.2, -0.9), P(ax + 0.35 + wind * 3, -1.55 + (i % 2) * 0.15), P(ax + 0.2, -0.85)], i % 2 ? dark : base); }
    path([P(-0.6, -0.5), P(-0.1, -0.15), P(0.15, -0.55), P(0.55, -0.1), P(0.7, -0.55)], dark); path([P(-1.05, -0.3), P(-1.15, 0.45), P(-0.8, 0.2)], dark); path([P(1.05, -0.3), P(1.15, 0.45), P(0.8, 0.2)], dark); path([P(-0.4, -1.05), P(0.1, -1.2), P(0.3, -1.0)], hi); }
  else if (st === 'fade') { cap(-1.05, -0.35, dark); path([P(-0.6, -0.8), P(-0.2, -1.25), P(0.6, -1.15 + wind), P(1.0, -0.75), P(0.6, -0.55), P(0.25, -0.75), P(-0.1, -0.5)], base); path([P(0.3, -1.1), P(0.95, -1.35 + wind * 2), P(0.75, -0.9)], base); path([P(-0.2, -1.1), P(0.3, -1.18), P(0.4, -1.05)], hi); }
  else if (st === 'scholar') { cap(-1.1, 0.55, base); path([P(-0.95, -0.4), P(-1.12, 0.6 + wind), P(-0.75, 0.55), P(-0.7, -0.2)], base); path([P(0.95, -0.4), P(1.12, 0.6 + wind), P(0.75, 0.55), P(0.7, -0.2)], base);
    path([P(-0.15, -1.08), P(-0.05, -0.45), P(0.1, -1.08)], dark); path([P(-0.7, -0.85), P(-0.3, -1.05), P(-0.2, -0.95)], hi); path([P(-0.85, -0.2), P(-0.9, 0.35), P(-0.78, 0.3)], dark); path([P(0.85, -0.2), P(0.9, 0.35), P(0.78, 0.3)], dark); }
  else if (st === 'wavy') { cap(-1.08, -0.1, base); for (let i = 0; i < 4; i++) { const ax = -0.75 + i * 0.5; g.beginPath(); g.arc(x + (ax + lx * 0.12) * r, y - 0.95 * r, r * 0.3, Math.PI, TAU); g.fillStyle = i % 2 ? base : dark; g.fill(); g.strokeStyle = '#141118'; g.lineWidth = Math.max(1, r * 0.08); g.stroke(); }
    for (let i = 0; i < 4; i++) path([P(-0.75 + i * 0.4, -0.55), P(-0.55 + i * 0.4, -0.25), P(-0.35 + i * 0.4, -0.55)], i % 2 ? dark : base); path([P(-0.5, -1.05), P(-0.1, -1.2), P(0.1, -1.05)], hi); }
  else { g.fillStyle = base; g.beginPath(); g.arc(x - lx * r * 0.18, y - r * 0.33, r * 0.98, Math.PI, TAU); g.fill(); }
}
function campfireScene(g, W, H, tms, box) {
  const t = (tms % LOOP) / LOOP, TAU = Math.PI * 2, bx = box ? box.x : 0, by = box ? box.y : 0, bw = box ? box.w : W, bh = box ? box.h : H, G0 = by + bh * 0.56;   // box: freier Bereich neben Titel und über den Karten
  g.save(); g.imageSmoothingEnabled = true;
  // Himmel: tiefes Indigo → Smaragd am Horizont
  const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#141a3e'); sky.addColorStop(0.45, '#23315e'); sky.addColorStop(0.7, '#1f4a48'); sky.addColorStop(1, '#0d2418');
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 60; i++) { const x = hash(i, 1) * W, y = hash(i, 2) * H * 0.45, tw = 0.5 + 0.5 * Math.sin(TAU * (t * (1 + (i % 3)) + hash(i, 3)));
    g.fillStyle = `rgba(255,255,240,${0.25 + 0.6 * tw * hash(i, 4)})`; g.fillRect(x, y, 1.4, 1.4); }
  g.fillStyle = 'rgba(240,236,210,.9)'; g.beginPath(); g.arc(W * 0.82, H * 0.16, Math.min(W, H) * 0.035, 0, TAU); g.fill();
  g.fillStyle = '#23315e'; g.beginPath(); g.arc(W * 0.82 + Math.min(W, H) * 0.014, H * 0.16 - 3, Math.min(W, H) * 0.032, 0, TAU); g.fill();
  // Baumsilhouetten in zwei Ebenen
  const trees = (base, col, n, hMul, seed) => { g.fillStyle = col; for (let i = 0; i <= n; i++) { const x = (i / n) * W + (hash(i, seed) - 0.5) * 40, h = H * hMul * (0.7 + hash(i, seed + 1) * 0.5), w = 26 + hash(i, seed + 2) * 30;
    g.beginPath(); g.moveTo(x - w, base); g.lineTo(x, base - h); g.lineTo(x + w, base); g.fill(); g.fillRect(x - 3, base - 4, 6, 10); } };
  trees(G0, '#0f2a22', 14, 0.3, 10); trees(G0 + bh * 0.06, '#0a1d16', 10, 0.36, 20);
  // Lichtung
  const cx = bx + bw / 2, cy = by + bh * 0.7, rx = Math.min(bw * 0.4, bh * 0.95), ry = rx * 0.32;
  const ground = g.createRadialGradient(cx, cy, 10, cx, cy, rx * 1.2); ground.addColorStop(0, '#3a4a26'); ground.addColorStop(0.6, '#1e3018'); ground.addColorStop(1, '#0a160c');
  g.fillStyle = '#0a160c'; g.fillRect(0, G0 + bh * 0.04, W, H); g.fillStyle = ground; g.beginPath(); g.ellipse(cx, cy, rx * 1.25, ry * 1.5, 0, 0, TAU); g.fill();
  const flick = 0.85 + 0.15 * Math.sin(TAU * t * 6) * Math.sin(TAU * t * 11 + 1);
  const glow = g.createRadialGradient(cx, cy - 10, 5, cx, cy - 10, rx * 0.95); glow.addColorStop(0, `rgba(255,170,70,${0.55 * flick})`); glow.addColorStop(1, 'rgba(255,120,40,0)');
  g.fillStyle = glow; g.beginPath(); g.ellipse(cx, cy - 10, rx, rx * 0.7, 0, 0, TAU); g.fill();
  // die fünf Betreuer im Kreis (hinten zuerst)
  const ids = D.CHAR_IDS, seats = ids.map((id, i) => { const a = -Math.PI / 2 + (i + 0.5) * TAU / ids.length; return { id, a, x: cx + Math.cos(a) * rx * 0.62, y: cy + Math.sin(a) * ry * 1.15 }; })
    .sort((p, q) => p.y - q.y);
  const S0 = Math.max(7, Math.min(rx * 0.16, bh * 0.07));
  const person = (p, front) => {
    const c = D.CHARS[p.id].colors, s = S0 * (0.85 + 0.25 * ((p.y - (cy - ry)) / (2 * ry))), bob = Math.sin(TAU * (t * 2 + p.a)) * s * 0.03;
    const face = Math.atan2(cy - p.y, cx - p.x), lx = Math.cos(face), rim = `rgba(255,170,80,${0.55 * flick})`;
    g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(p.x, p.y + s * 0.9, s * 1.1, s * 0.3, 0, 0, TAU); g.fill();
    g.fillStyle = c.pants; g.beginPath(); g.ellipse(p.x + lx * s * 0.4, p.y + s * 0.65, s * 0.95, s * 0.35, 0, 0, TAU); g.fill();       // Beine im Schneidersitz
    g.fillStyle = c.shirt; g.beginPath(); g.ellipse(p.x, p.y - s * 0.1 + bob, s * 0.62, s * 0.85, 0, 0, TAU); g.fill();                    // Oberkörper
    g.fillStyle = c.accent || c.shirt; g.fillRect(p.x - s * 0.55, p.y + s * 0.35 + bob, s * 1.1, s * 0.14);                             // Akzent (Gürtel)
    g.fillStyle = c.skin; g.beginPath(); g.arc(p.x, p.y - s * 1.15 + bob, s * 0.45, 0, TAU); g.fill();                                   // Kopf
    hairVector(g, c, p.x, p.y - s * 1.15 + bob, s * 0.45, lx, Math.sin(TAU * t * 2 + p.a) * 0.06);
    g.strokeStyle = rim; g.lineWidth = Math.max(1, s * 0.12); g.beginPath(); g.arc(p.x, p.y - s * 0.1 + bob, s * 0.7, face - 1, face + 1); g.stroke();
    g.beginPath(); g.arc(p.x, p.y - s * 1.15 + bob, s * 0.5, face - 1.1, face + 1.1); g.stroke();
    if (front) { g.fillStyle = 'rgba(255,240,220,.85)'; g.font = `${Math.max(9, s * 0.55)}px system-ui, sans-serif`; g.textAlign = 'center'; g.fillText(D.CHARS[p.id].name, p.x, p.y + s * 1.6); }
    const badge = D.CHARS[p.id].badge; if (!badge) return;                     // nur R, B und S tragen ein Kürzel-Abzeichen
    const bx = p.x, by = p.y - s * 2.25 + bob, br = Math.max(8, s * 0.48), ac = c.accent || c.shirt;
    g.fillStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.arc(bx + 1, by + 1.5, br, 0, TAU); g.fill();
    g.fillStyle = ac; g.beginPath(); g.arc(bx, by, br, 0, TAU); g.fill(); g.strokeStyle = 'rgba(255,236,190,.95)'; g.lineWidth = Math.max(1.2, br * 0.16); g.stroke();
    g.fillStyle = '#fff8e8'; g.font = `bold ${Math.round(br * 1.2)}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(badge, bx, by + 0.5); g.textBaseline = 'alphabetic';
  };
  seats.filter((p) => p.y < cy).forEach((p) => person(p, false));
  // Feuer: Steinkreis, Scheite, Flammen, Glut, Funken
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.fillStyle = i % 2 ? '#5a5652' : '#6e6a64'; g.beginPath(); g.ellipse(cx + Math.cos(a) * S0 * 1.7, cy + Math.sin(a) * S0 * 0.6, S0 * 0.38, S0 * 0.24, 0, 0, TAU); g.fill(); }
  g.fillStyle = '#4a2e16'; g.save(); g.translate(cx, cy); g.rotate(0.35); g.fillRect(-S0 * 1.2, -S0 * 0.15, S0 * 2.4, S0 * 0.32); g.rotate(-0.7); g.fillRect(-S0 * 1.2, -S0 * 0.15, S0 * 2.4, S0 * 0.32); g.restore();
  for (let i = 0; i < 9; i++) { const ph = TAU * (t * (3 + (i % 4)) + i * 0.37), h = S0 * (1.6 + 0.9 * Math.sin(ph) + (i % 3) * 0.3), w = S0 * (0.5 + 0.2 * Math.cos(ph * 1.3)), x = cx + (i - 4) * S0 * 0.16 + Math.sin(ph * 0.7) * S0 * 0.1;
    const fg = g.createLinearGradient(x, cy, x, cy - h); fg.addColorStop(0, 'rgba(255,90,20,.95)'); fg.addColorStop(0.45, 'rgba(255,160,40,.85)'); fg.addColorStop(1, 'rgba(255,240,160,0)');
    g.fillStyle = fg; g.beginPath(); g.moveTo(x - w, cy); g.quadraticCurveTo(x - w * 0.6, cy - h * 0.6, x, cy - h); g.quadraticCurveTo(x + w * 0.6, cy - h * 0.6, x + w, cy); g.fill(); }
  g.fillStyle = `rgba(255,220,120,${0.8 * flick})`; g.beginPath(); g.ellipse(cx, cy - S0 * 0.1, S0 * 0.9, S0 * 0.3, 0, 0, TAU); g.fill();
  for (let i = 0; i < 40; i++) { const life = (t * (1 + (i % 4)) + hash(i, 7)) % 1, x = cx + (hash(i, 8) - 0.5) * S0 * 2 + Math.sin(TAU * (life * 2 + hash(i, 9))) * S0 * 0.6, y = cy - S0 * 0.5 - life * bh * 0.5;
    g.fillStyle = `rgba(255,${180 + (i % 3) * 25},90,${(1 - life) * 0.9})`; g.beginPath(); g.arc(x, y, 1 + (1 - life) * 1.6, 0, TAU); g.fill(); }
  for (let i = 0; i < 14; i++) { const life = (t * 2 + hash(i, 12)) % 1; g.fillStyle = `rgba(255,120,40,${0.5 + 0.5 * Math.sin(TAU * life)})`; g.fillRect(cx + (hash(i, 13) - 0.5) * S0 * 2.4, cy + (hash(i, 14) - 0.3) * S0 * 0.5, 2, 2); }
  seats.filter((p) => p.y >= cy).forEach((p) => person(p, true));
  // Glühwürmchen
  for (let i = 0; i < 18; i++) { const a = TAU * (t + hash(i, 20)), x = (hash(i, 21) * W + Math.cos(a) * 30) % W, y = H * (0.5 + hash(i, 22) * 0.3) + Math.sin(a * 2) * 12, on = 0.5 + 0.5 * Math.sin(TAU * (t * 3 + hash(i, 23)));
    g.fillStyle = `rgba(210,255,150,${on * 0.8})`; g.beginPath(); g.arc(x, y, 1.6, 0, TAU); g.fill(); }
  const vig = g.createRadialGradient(cx, H * 0.6, Math.min(W, H) * 0.3, cx, H * 0.6, Math.max(W, H) * 0.8); vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(0,0,0,.55)');
  g.fillStyle = vig; g.fillRect(0, 0, W, H); g.restore();
}

WL.sprites = { drawTile, drawObj, prerender, renderBase, renderDynamic, renderDarkness, ambient, spriteCanvas, drawChar, mobCanvas, foeImg, charPal, campfireScene, HIKER, HIKERS, LOOP, shade, lighten };
})(typeof window !== 'undefined' ? window : globalThis);
