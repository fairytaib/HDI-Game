/* =====================================================================
   js/data/characters.js — DIE FÜNF BETREUER · V10.3
   Gedeckte Kleidung mit passenden Akzenten an Waffe und Rüstung (Haut und
   Haare bleiben natürlich). Jede Klasse hat eine eigene Waffen- und
   Rüstungsreihe: Material-Stufe 1–3, Schmiede-Level 1–5.
   ===================================================================== */
(function (G) {
'use strict';
const CR = G.CampRPG, D = CR.data, R = D.RULES;

const CHARS = {
  souleimen: { name: 'Souleimen', role: 'Bruiser', line: 'Frontline', row: 'front', crit: 0.08, dmgType: 'phy', aggro: 3, campRole: 'holz',
    base: { hp: 52, atk: 10, def: 7, spd: 8, spi: 3 }, grow: { hp: 7, atk: 2.2, def: 1.5, spd: 0.8, spi: 0.5 },
    colors: { skin: '#c98a5a', hair: '#2a1a10', shirt: '#7C3F32', pants: '#4A251E', accent: '#9E5243' },
    weapons: ['Wanderstock', 'Geschmiedete Machete', 'Stahlschwert'],
    armors: ['Robuste Outdoor-Jacke', 'Lederverstärkte Waldläufer-Rüstung', 'Stahlplatten-Überwurf'],
    armorFocus: 'Hohe Verteidigung + Lebenspunkte',
    special: { id: 'whirl', name: 'Wirbelhieb', desc: 'Trifft alle Gegner mit 110 % Kraft.' } },
  ruhullah: { name: 'R', role: 'Tank', line: 'Frontline', row: 'front', crit: 0.05, dmgType: 'phy', aggro: 3, campRole: 'wache',
    base: { hp: 64, atk: 8, def: 10, spd: 6, spi: 3 }, grow: { hp: 9, atk: 1.6, def: 2, spd: 0.6, spi: 0.5 },
    colors: { skin: '#b97a4c', hair: '#1a1a1a', shirt: '#2E6F40', pants: '#1D472A', accent: '#438D58' },
    weapons: ['Holzschild', 'Eisenbeschlagener Schild', 'Stahl-Großschild'],
    armors: ['Gepolsterte Waldweste', 'Eisenverstärkte Schutzjacke', 'Schwerer Stahl-Brustpanzer'],
    armorFocus: 'Höchste Verteidigung + viele Lebenspunkte',
    special: { id: 'guard', name: 'Schildwall & Spott', desc: '3 Runden Spott: Gegner greifen fast nur ihn an. 2 Runden Schildwall: −50 % Schaden. Verteidigen gibt 1 Runde Spott.' } },
  bilal: { name: 'B', role: 'Assassine', line: 'Agiler Nahkampf', row: 'front', crit: 0.25, dmgType: 'phy', aggro: 2, campRole: 'erkunden',
    base: { hp: 40, atk: 10, def: 4, spd: 14, spi: 2 }, grow: { hp: 5, atk: 2.2, def: 1, spd: 1.2, spi: 0.4 },
    colors: { skin: '#8a5a3a', hair: '#111', shirt: '#2B547E', pants: '#1B3654', accent: '#4676A6' },
    weapons: ['Klopapierrolle', 'Bandagierte Fäuste', 'Boxhandschuhe & Schienbeinschoner'],
    armors: ['Leichter Trainingsanzug', 'Verstärkte Sprinter-Weste', 'Schattenläufer-Kompressionsrüstung'],
    armorFocus: 'Leichte Verteidigung + Geschwindigkeit',
    special: { id: 'combo', name: 'Blitz-Kombo', desc: '3 Schläge à 65 % auf ein Ziel, 50 % Krit-Chance je Schlag.' } },
  sophjan: { name: 'Sophjan', role: 'Magier', line: 'Backline', row: 'back', crit: 0.05, dmgType: 'spi', aggro: 1.5, campRole: 'wache',
    base: { hp: 36, atk: 5, def: 4, spd: 9, spi: 11 }, grow: { hp: 5, atk: 0.8, def: 1, spd: 0.8, spi: 2.2 },
    colors: { skin: '#d9a06e', hair: '#3a2614', shirt: '#5B3E7A', pants: '#38244D', accent: '#7A56A1' },
    weapons: ['Stift', 'Notizbuch der Bittgebete', 'Gebundenes Buch des Wissens'],
    armors: ['Schlichter Baumwoll-Umhang', 'Bestickter Gelehrtenmantel', 'Gesegneter Schutzmantel des Wissens'],
    armorFocus: 'Verteidigung + Geisteskraft',
    special: { id: 'recite', name: 'Licht-Rezitation', desc: 'Geistiger Schaden (120 %) an allen; Besessene 2 Runden geschwächt (−25 % ATK).' } },
  shams: { name: 'S', role: 'Unterstützer', line: 'Backline', row: 'back', crit: 0.05, dmgType: 'phy', aggro: 1.5, campRole: 'kochen',
    base: { hp: 44, atk: 6, def: 6, spd: 10, spi: 9 }, grow: { hp: 6, atk: 1, def: 1.4, spd: 0.9, spi: 2 },
    colors: { skin: '#c48a60', hair: '#4a2a14', shirt: '#262930', pants: '#14161A', accent: '#454A54' },
    weapons: ['Löffel', 'Schwere Schöpfkelle', 'Gusspfanne & Kelle'],
    armors: ['Feste Küchenschürze', 'Gepolsterte Sanitäter-Weste', 'Verstärkte Feldkoch-Rüstung'],
    armorFocus: 'Ausgewogene Verteidigung + Lebenspunkte + Geisteskraft',
    special: { id: 'feast', name: 'Kräuter-Stärkung', desc: 'Heilt alle (12 % max. HP + GEI), +20 % ATK für 2 Runden.' } },
};
const CHAR_IDS = Object.keys(CHARS);

/* Rüstungswerte je Material-Stufe (Level 1); jedes Schmiede-Level +15 % */
const ARMOR_TABLE = {
  ruhullah:  { def: [3, 7, 12], hp: [12, 28, 48], spd: [0, 0, 0], spi: [0, 0, 0] },
  souleimen: { def: [2, 5, 9],  hp: [8, 18, 32],  spd: [0, 0, 0], spi: [0, 0, 0] },
  bilal:     { def: [1, 3, 6],  hp: [0, 0, 0],    spd: [1, 2, 4], spi: [0, 0, 0] },
  sophjan:   { def: [1, 3, 5],  hp: [0, 0, 0],    spd: [0, 0, 0], spi: [2, 4, 7] },
  shams:     { def: [2, 4, 7],  hp: [6, 14, 24],  spd: [0, 0, 0], spi: [1, 3, 5] },
};
function getArmorName(m) { return CHARS[m.id].armors[m.armorTier - 1]; }
function getArmorStats(m) {
  const t = ARMOR_TABLE[m.id], i = m.armorTier - 1, k = 1 + R.ARMOR_LVL_STEP * (m.armorUpgradeLvl - 1), r = (v) => Math.round(v * k);
  return { defBonus: r(t.def[i]), hpBonus: r(t.hp[i]), spdBonus: r(t.spd[i]), spiritBonus: r(t.spi[i]) };
}
function getWeaponName(m) { return CHARS[m.id].weapons[m.weaponTier - 1]; }
function getWeaponPower(m) { return R.TIER_POW[m.weaponTier - 1] * (1 + R.WEAPON_LVL_STEP * (m.weaponLvl - 1)); }
function createMemberInstance(id) {
  return { id, lvl: 1, xp: 0, weaponTier: 1, weaponLvl: 1, armorTier: 1, armorUpgradeLvl: 1, hp: 0, en: R.EN_MAX };
}

/* Lager-Routinen: wer nicht in der 3er-Gruppe ist, arbeitet im Lager (jeden Morgen ausgewertet) */
const CAMP_ROLES = {
  holz:     { name: 'Feuerholz sammeln',   desc: '+2 Feuerholz-Scheite pro Tag', daily: { 'Feuerholz-Scheit': 2 } },
  wache:    { name: 'Wache halten',        desc: 'Nachts 25 % weniger Besessene im Wald', effect: { nightSpawnMult: 0.75 } },
  kochen:   { name: 'Kochen unterstützen', desc: '+1 Portion pro Kochvorgang, jeden Morgen 1 Datteln', effect: { cookBonus: 1 }, daily: { 'Datteln': 1 } },
  erkunden: { name: 'Erkundung',           desc: 'Bringt jeden Morgen etwas aus dem Wald mit', dailyRandom: [['Waldpilze', 2], ['Waldkräuter', 2], ['Beeren', 2], ['Kronkorken', 1], ['Rohes Eisenerz', 1]] },
};
/* Was Freunde bei ihrer Lager-Aufgabe sagen */
const ROLE_LINES = {
  holz: ['Noch drei Scheite, dann hat Yasin genug für heute Abend.', 'Onkel Yusuf sagt, das Holz an der Lichtung ist das beste.'],
  wache: ['Ich halte die Augen offen. Am Waldrand war wieder was.', 'Solange ich hier stehe, kommt keiner unbemerkt ins Lager.'],
  kochen: ['Yasin lässt mich Zwiebeln schneiden. Seit einer Stunde.', 'Probier mal — nein, doch nicht, ist noch zu heiß.'],
  erkunden: ['Im Wald gibt es eine Stelle, da wachsen Pilze wie verrückt.', 'Ich hab Spuren gesehen. Große. Erzähl’s nicht den Kindern.'],
};

/* Kürzel-Abzeichen am Lagerfeuer des Startbildschirms */
/* ---------------------------------------------------------------- FRISUREN (Dragon-Quest-VI-Stil)
   Jede Figur hat eine eigene, gemeißelte 16-Bit-Frisur in drei Tönen (Schatten, Grundton, Glanzpixel) mit 1-px-Kontur.
   Schablonen für unten / oben / seitlich (links wird gespiegelt); sprites.js setzt sie auf den Kopf, lässt sie im Schritt
   1 px nachwippen und im Stehen leicht im Wind wehen. */
/* Frisur-Schablonen 12 × 8 (Zeilen 0–1 = Platz über dem Schädel, 2–7 = Körperzeilen 0–5).
   h Grundton · H Schattenton · i Glanzpixel · o dunkle Kontur (innen) · u/U/w Mütze (Grund/Schatten/Glanz) · . unverändert */
const HAIR = {
  warrior: { // R: kurzer Krieger-Schnitt, saubere Stirnlinie, strukturierte stachelige Krone
    down: ['............', '...i.ii.i...', '..hihhhhih..', '..hhhhhhhh..', '..HhhhhhhH..', '..o......o..', '............', '............'],
    up:   ['............', '...i.ii.i...', '..hihhhhih..', '..hhhhhhhh..', '..hhhhhhhh..', '..HhhhhhhH..', '...HHHHHH...', '............'],
    side: ['............', '....i.ii.i..', '..hihhhhih..', '..hhhhhhhh..', '..HhhhhhH...', '..HhH.......', '..HH........', '............'] },
  hero: { // Souleimen: DQ6-Helden-Stachelpony, nach vorn gefegt, gestufte Seitensträhnen
    down: ['.i....i..i..', '.hi..ihi.hi.', '.hhiihhhihh.', '.hhhhhhhhhh.', '.HhH.hHh.hH.', '.Hh......hH.', '.H........H.', '............'],
    up:   ['.i....i..i..', '.hi..ihi.hi.', '.hhiihhhihh.', '.hhhhhhhhhh.', '.hhhhhhhhhh.', '.HhhhhhhhhH.', '.HHhhhhhhHH.', '..HHHHHHHH..'],
    side: ['..i...i.i...', '..hi.ihihi..', '.hhiihhhhhi.', '.hhhhhhhhhhh', '.HhhhhhhHh.H', '.HhhH.......', '.HHH........', '..H.........'] },
  fade: { // B: sportlicher Fade, Seiten kurz, windschiefer Stachelpony nach vorn
    down: ['............', '.....i.i....', '...ihihhi...', '..Hhhhhhhh..', '..HhhH.hH...', '..U......U..', '............', '............'],
    up:   ['............', '.....i.i....', '...ihihhi...', '..Hhhhhhhh..', '..HhhhhhhH..', '..UUhhhhUU..', '...UUUUUU...', '............'],
    side: ['............', '......i.i.i.', '...ihihhhih.', '..Hhhhhhhhhh', '..UhhhhH..h.', '..UU........', '..U.........', '............'] },
  scholar: { // Sophjan: mittellanges, gescheiteltes Gelehrtenhaar, ordentliche Schläfensträhnen, etwas Volumen
    down: ['............', '...hhiihh...', '..hhihohhhh.', '.hhhhhoHhhhh', '.hhH.....Hhh', '.hh......hh.', '.Hh......hH.', '.H........H.'],
    up:   ['............', '...hhiihh...', '..hhihhhhhh.', '.hhhhhhhhhhh', '.hhhhhhhhhhh', '.HhhhhhhhhhH', '.HHhhhhhhhHH', '..HHHHHHHHH.'],
    side: ['............', '...hhiihh...', '..hhihhhhhh.', '.hhhhhhhhhh.', '.hhhhhhH....', '.hhhhH......', '.HhhH.......', '.HHH........'] },
  wavy: { // S: ordentlicher, leicht gewellter Kurzhaarschnitt mit weichem, gestuftem Pony
    down: ['............', '...i.ii.i...', '..hhihhihh..', '..hhhhhhhh..', '..HhHhHhHH..', '..H......H..', '............', '............'],
    up:   ['............', '...i.ii.i...', '..hhihhihh..', '..hhhhhhhh..', '..hhhhhhhh..', '..HhHhHhHH..', '...HHHHHH...', '............'],
    side: ['............', '....i.ii.i..', '..hhihhihh..', '..hhhhhhhhh.', '..HhHhHhH...', '..HhH.......', '..HH........', '............'] },
  // ---- NPCs
  kufi: { // Gebetskappe (Weise): runde Kappe mit Glanz, darunter graue Schläfen
    down: ['............', '............', '...wuuuuu...', '..uuuuuuuu..', '..UUUUUUUU..', '..h......h..', '..H......H..', '............'],
    up:   ['............', '............', '...wuuuuu...', '..uuuuuuuu..', '..UUUUUUUU..', '..hhhhhhhh..', '...HHHHHH...', '............'],
    side: ['............', '............', '...wuuuuu...', '..uuuuuuuu..', '..UUUUUUUU..', '..hhH.......', '..HH........', '............'] },
  turban: { // Scheich Harun: gewickelter Turban
    down: ['............', '...uwuuwu...', '..uUuuUuuU..', '.uuwuuuwuuu.', '.UUUUUUUUUU.', '..H......H..', '............', '............'],
    up:   ['............', '...uwuuwu...', '..uUuuUuuU..', '.uuwuuuwuuu.', '.UUUUUUUUUU.', '..hhhhhhhh..', '...HHHHHH...', '............'],
    side: ['............', '...uwuuwu...', '..uUuuUuuU..', '.uuwuuuwuuu.', '.UUUUUUUUU..', '..hH........', '..H.........', '............'] },
  wild: { // Eremit: wildes, gestuftes Haar, vom Wind zerzaust
    down: ['.i..i.i..i..', 'hih.hihh.hi.', 'hhhihhhhihh.', 'hhhhhhhhhhhh', 'HhH......hHh', 'Hh........hH', 'H.H......H.H', '.H........H.'],
    up:   ['.i..i.i..i..', 'hih.hihh.hi.', 'hhhihhhhihh.', 'hhhhhhhhhhhh', 'hhhhhhhhhhhh', 'HhhhhhhhhhhH', 'HHhhhhhhhhHH', '.HHH.HH.HHH.'],
    side: ['.i..i.i..i..', 'hih.hihh.h..', 'hhhihhhhih..', 'hhhhhhhhhhh.', 'HhhhhhH.....', 'HhhhH.......', 'HHhH........', '.H.H........'] },
  curls: { // Locken (Bruder Saleh, Kinder)
    down: ['............', '..ih.ih.ih..', '.hihhihhihh.', '.hhhhhhhhhh.', '.hH......Hh.', '.H........H.', '............', '............'],
    up:   ['............', '..ih.ih.ih..', '.hihhihhihh.', '.hhhhhhhhhh.', '.hhhhhhhhhh.', '.hHhHhHhHhH.', '..HhHhHhHH..', '............'],
    side: ['............', '..ih.ih.ih..', '.hihhihhihh.', '.hhhhhhhhhh.', '.hHhhhH.....', '.HhHh.......', '..HH........', '............'] },
  toque: { // Koch Yasin: Kochmütze
    down: ['...wuuuuw...', '..uuuuuuuu..', '..uuwuuuuu..', '..UUUUUUUU..', '..hHHHHHHh..', '..h......h..', '............', '............'],
    up:   ['...wuuuuw...', '..uuuuuuuu..', '..uuwuuuuu..', '..UUUUUUUU..', '..hhhhhhhh..', '..HhhhhhhH..', '...HHHHHH...', '............'],
    side: ['...wuuuuw...', '..uuuuuuuu..', '..uuwuuuuu..', '..UUUUUUUU..', '..hhhH......', '..hH........', '............', '............'] },
  bandana: { // Schmied Mustafa: Kopftuch, Knoten hinten
    down: ['............', '............', '...wuuuuu...', '..uuuuuuuu..', '..UUUUUUUU..', '..h......h..', '............', '............'],
    up:   ['............', '............', '...wuuuuu...', '..uuuuuuuu..', '..uUUuuUUu..', '..hhhUUhhh..', '...HHUUHH...', '.....UU.....'],
    side: ['............', '............', '...wuuuuu...', '..uuuuuuuu..', 'UUuUUUUUU...', '.Uhhh.......', '..HH........', '............'] },
  slick: { // Tarek: streng nach hinten gekämmt
    down: ['............', '............', '..hiiiihh...', '..hhhhhhhh..', '..HhhhhhhH..', '..H......H..', '............', '............'],
    up:   ['............', '............', '..hhiiihh...', '..hhhhhhhh..', '..hhhhhhhh..', '..HhhhhhhH..', '...HHHHHH...', '............'],
    side: ['............', '............', '..hhiiiih...', '..hhhhhhhhh.', '..HhhhhH....', '..HhH.......', '..HH........', '............'] },
  beanie: { // Momo: Mütze mit Bommel
    down: ['.....ww.....', '....uuuu....', '..uuwuuuuu..', '..uuuuuuuu..', '..UwUwUwUU..', '..h......h..', '............', '............'],
    up:   ['.....ww.....', '....uuuu....', '..uuwuuuuu..', '..uuuuuuuu..', '..UwUwUwUU..', '..hhhhhhhh..', '...HHHHHH...', '............'],
    side: ['.....ww.....', '....uuuu....', '..uuwuuuuu..', '..uuuuuuuu..', '..UwUwUwU...', '..hhH.......', '..H.........', '............'] },
  hood: { // Schwarzmarkt-Typ: tief gezogene Kapuze, Haarsträhnen schauen heraus
    down: ['............', '...uuuuuu...', '..uwuuuuuu..', '.uuuuuuuuuu.', '.uUhHhhHhUu.', '.uU......Uu.', '.UU......UU.', '.UU......UU.'],
    up:   ['............', '...uuuuuu...', '..uwuuuuuu..', '.uuuuuuuuuu.', '.uuuuuuuuuu.', '.uuuuuuuuuu.', '.UUuuuuuuUU.', '..UUUUUUUU..'],
    side: ['............', '...uuuuuu...', '..uwuuuuuu..', '.uuuuuuuuuu.', '.uuuuuuhH...', '.uuuuU......', '.uuuU.......', '.UUU........'] },
  bucket: { // Fischer Hannes: Fischerhut mit Krempe
    down: ['............', '...uuuuuu...', '..uwuuuuuu..', '..uuuuuuuu..', 'UUUUUUUUUUUU', '..h......h..', '............', '............'],
    up:   ['............', '...uuuuuu...', '..uwuuuuuu..', '..uuuuuuuu..', 'UUUUUUUUUUUU', '..hhhhhhhh..', '...HHHHHH...', '............'],
    side: ['............', '...uuuuuu...', '..uwuuuuuu..', '..uuuuuuuu..', 'UUUUUUUUUUUU', '..hhH.......', '..H.........', '............'] },
  receding: { // Onkel Yusuf: Glatze oben, Haarkranz
    down: ['............', '............', '...ssiss....', '..hsssssh...', '..hH....Hh..', '..H......H..', '............', '............'],
    up:   ['............', '............', '...ssiss....', '..hhhhhhhh..', '..hhhhhhhh..', '..HhhhhhhH..', '...HHHHHH...', '............'],
    side: ['............', '............', '...ssiss....', '..hhsssss...', '..hhH.......', '..HH........', '............', '............'] },
  parted: { // Ustadh Idris, Kinder: Seitenscheitel
    down: ['............', '............', '..hhhihhh...', '..hhhohhhhh.', '..HhH..HhhH.', '..H......H..', '............', '............'],
    up:   ['............', '............', '..hhhihhh...', '..hhhhhhhhh.', '..hhhhhhhhh.', '..HhhhhhhhH.', '...HHHHHH...', '............'],
    side: ['............', '............', '..hhhihhh...', '..hhhhhhhhh.', '..HhhhhhH...', '..HhH.......', '..HH........', '............'] },
  ponytail: { // Kind mit Zopf
    down: ['............', '............', '..hhihhihh..', '..hhhhhhhh..', '..HhHhhHhH..', '..H......H..', '...H....H...', '............'],
    up:   ['............', '............', '..hhihhihh..', '..hhhhhhhh..', '..hhhUUhhh..', '..HhhhhhhH..', '...HHhhHH...', '.....hH.....'],
    side: ['............', '............', '..hhihhihh..', '.hhhhhhhhh..', 'hHhhhhhH....', 'hhHhH.......', '.HH.........', '............'] },
  cap: { // Kind / Besessener mit Basecap
    down: ['............', '............', '...uuwuu....', '..uuuuuuuu..', '..UUUUUUUU..', '...UUUUUU...', '............', '............'],
    up:   ['............', '............', '...uuwuu....', '..uuuuuuuu..', '..uuuuuuuu..', '..hhhhhhhh..', '...HHHHHH...', '............'],
    side: ['............', '............', '...uuwuu....', '..uuuuuuuu..', '..UUUUUUUUUU', '..hhH.......', '..H.........', '............'] },
  buzz: { // kurz rasiert
    down: ['............', '............', '...hihhih...', '..hhhhhhhh..', '..H......H..', '............', '............', '............'],
    up:   ['............', '............', '...hihhih...', '..hhhhhhhh..', '..hhhhhhhh..', '..HhhhhhhH..', '............', '............'],
    side: ['............', '............', '...hihhih...', '..hhhhhhh...', '..HhH.......', '..H.........', '............', '............'] },
  messy: { // Besessene: zerzaust, wirre Strähnen
    down: ['............', '..i.h.ih.i..', '..hihhhhhh..', '.hhhhhhhhhh.', '.hH.hH.Hh.H.', '.H........H.', '............', '............'],
    up:   ['............', '..i.h.ih.i..', '..hihhhhhh..', '.hhhhhhhhhh.', '.hhhhhhhhhh.', '.HhHhhhHhHH.', '..H.HH.H....', '............'],
    side: ['............', '..i.h.ih.i..', '..hihhhhhh..', '.hhhhhhhhhh.', '.HhhhhhhH.h.', '.HhHH.......', '..H.........', '............'] },
};
const HAIR_OF = { ruhullah: 'warrior', souleimen: 'hero', bilal: 'fade', sophjan: 'scholar', shams: 'wavy' };
for (const id in HAIR_OF) CHARS[id].colors.style = HAIR_OF[id];
const LONG_HAIR = new Set(['hero', 'scholar', 'wild', 'ponytail', 'hood']);   // diese Frisuren wehen auch unten

/* V10.0: Die drei Betreuer ohne ausgeschriebenen Namen heißen überall nur R, B und S (Abzeichen am Lagerfeuer).
   Souleimen und Sophjan behalten ihre vollen Namen — ohne Kürzel-Abzeichen. */
const BADGES = { ruhullah: 'R', bilal: 'B', shams: 'S' };
for (const id in BADGES) CHARS[id].badge = BADGES[id];

Object.assign(D, { HAIR, HAIR_OF, LONG_HAIR, CHARS, CHAR_IDS, ARMOR_TABLE, CAMP_ROLES, ROLE_LINES, ROLE_PREF_BONUS: 1.5 });
D.equip = { getArmorName, getArmorStats, getWeaponName, getWeaponPower, createMemberInstance };
})(typeof window !== 'undefined' ? window : globalThis);
