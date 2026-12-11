/* =====================================================================
   js/data.js — VIERZEHN NÄCHTE IM WALDLAGER · V6.0
   Zentrale Daten, keine Logik und kein DOM: Regeln, Charaktere, Gegner,
   Items, Rezepte, Läden, Schwarzmarkt, Zelte und Gebäude, NPC-Rollen,
   Quests, Dungeons, Lager-Aufgaben, Zeit, Speicherplätze, Dialog-Pools.
   Andere Module lesen nur daraus (window.DATA) und schreiben nie hinein.
   Erweitern: neuen Eintrag in der passenden Tabelle anlegen, fertig.
   ===================================================================== */
(function (G) {
'use strict';

/* ---------------------------------------------------------------------
   1. META & SPEICHERPLÄTZE
   --------------------------------------------------------------------- */
const META = { title: 'Vierzehn Nächte im Waldlager', version: '6.0', days: 14 };

const SAVE = {
  prefix: 'waldlager-v6-',            // localStorage-Schlüssel: prefix + slot-id
  legacyKey: 'waldlager-14-naechte-v1', // V1–V5-Spielstand (wird beim ersten Start als „Alter Spielstand“ angeboten)
  slots: [
    { id: 'auto', name: 'Auto-Speicherpunkt', auto: true },   // bei Tageswechsel und Schlüsselereignissen
    { id: 'slot1', name: 'Speicherplatz 1' },
    { id: 'slot2', name: 'Speicherplatz 2' },
    { id: 'slot3', name: 'Speicherplatz 3' },
  ],
  autoOn: ['dayStart', 'firstNightDone', 'chainDone', 'koDay4Done', 'sectionCleared', 'bunkerEntered'],
  savePoints: ['saver'],              // NPC-IDs, bei denen man im Lager speichern kann (der Speicher-Weise bleibt)
};

/* ---------------------------------------------------------------------
   2. REGELN (Kampf bleibt rundenbasiert — Werte aus der V4/V5-Balance)
   --------------------------------------------------------------------- */
const RULES = {
  // Energie
  EN_MAX: 100, SPECIAL_COST: 60, ATTACK_COST: 0,           // Angriffe kosten im Rundenkampf (noch) nichts: per Balance-Test justierbar
  EN_REGEN: 10, EN_REGEN_DEFEND: 28, EN_START_BATTLE_MIN: 30,
  WALK_REGEN: 1,                       // +1 Energie pro gelaufenem Feld (im Stehen 0)
  SPRINT_COST: 1,                      // Sprinten (Umschalt / B) kostet 1 Energie pro Feld …
  SPRINT_SPEED: 1.7,                   // … ist dafür 1,7× so schnell und regeneriert nicht
  GATHER_COST: 0,                      // V8.5: Aufheben, Sammeln, Holzhacken und Erz brechen kosten keine Energie
  BUFF_MS: 30 * 60 * 1000,             // 30 Minuten echte Spielzeit (pausiert in Menüs)
  BUFF: {
    soup:  { walk: 3, combat: 5,  name: 'Pilzsuppe' },
    drink: { walk: 4, combat: 10, name: 'Energydrink' },
  },
  // Schaden
  DEF_K: 25,                           // dmg = pow * K/(K+DEF)
  DEFEND_MULT: 0.5, RECITE_MULT: 0.85,
  // Fortschritt
  WEAPON_LVL_STEP: 0.15, TIER_POW: [4, 7, 11, 16],
  MAX_PARTY: 3, MAX_WLVL: 5, MAX_LVL: 20, CARRY: 9,
  XP_CURVE: { base: 18, exp: 1.6 },    // xpNext(lvl) = round(base * lvl^exp)
  BENCH_XP: 0.5,                       // Freunde im Lager bekommen 50 % XP
};

/* Nickerchen im Schlafsack: kein Zeitverlust */
const NAP = { en: 0.40, hp: 0.25, cooldownMs: 3 * 60 * 1000, text: 'Kurzes Nickerchen (Nap)' };

/* ---------------------------------------------------------------------
   3. ZEIT: 14 Tage mit Uhrzeit (1 echte Sekunde = 1 Spielminute)
   --------------------------------------------------------------------- */
const TIME = {
  minutesPerSecond: 1,
  start: 7 * 60,                       // Tag 1 beginnt um 07:00
  dayStart: 6 * 60, nightStart: 20 * 60,
  wakeUp: 6 * 60 + 30,                 // nach dem Nachtschlaf
  restUntilEvening: 20 * 60,           // „Bis zum Abend ausruhen“
  dusk: 19 * 60, dawn: 5 * 60 + 30,    // weiche Übergänge der Dunkelheit
  pausedIn: ['title', 'menu', 'pause', 'info', 'dialog', 'panel', 'battle', 'cutscene', 'fade'],
  frozenDuring: ['flee', 'running', 'outside1', 'ko', 'inside', 'chosen', 'gather', 'cook', 'clearing'], // geführte Story: Uhr steht
};

/* ---------------------------------------------------------------------
   4. SPIELBARE CHARAKTERE (Ruhullah = Tank/Schild, Souleimen = Bruiser/Stock→Schwert)
   campRole: bevorzugte Lager-Aufgabe, wenn der Charakter nicht in der Gruppe ist
   --------------------------------------------------------------------- */
const CHARS = {
  souleimen: { name: 'Souleimen', role: 'Bruiser', row: 'front', crit: 0.08, dmgType: 'phy', aggro: 3, campRole: 'holz',
    base: { hp: 52, atk: 10, def: 7, spd: 8, spi: 3 }, grow: { hp: 7, atk: 2.2, def: 1.5, spd: 0.8, spi: 0.5 },
    colors: { skin: '#c98a5a', hair: '#2a1a10', shirt: '#2f6f4f', pants: '#3b3b48' },
    weapons: ['Wanderstock', 'Kampfstab', 'Kurzschwert', 'Schwert'],
    special: { id: 'whirl', name: 'Wirbelhieb', desc: 'Trifft alle Gegner mit 110 % Kraft.' } },
  ruhullah: { name: 'Ruhullah', role: 'Tank', row: 'front', crit: 0.05, dmgType: 'phy', aggro: 3, campRole: 'wache',
    base: { hp: 64, atk: 8, def: 10, spd: 6, spi: 3 }, grow: { hp: 9, atk: 1.6, def: 2, spd: 0.6, spi: 0.5 },
    colors: { skin: '#b97a4c', hair: '#1a1a1a', shirt: '#8a3b2e', pants: '#4a3b2a' },
    weapons: ['Schild', 'Brettschild', 'Beschlagener Schild', 'Großschild / Stahlschild'],
    special: { id: 'guard', name: 'Schutzwall', desc: 'Zieht 2 Runden alle Angriffe auf sich (−35 % Schaden) und schlägt zu.' } },
  bilal: { name: 'Bilal', role: 'Assassine', row: 'front', crit: 0.25, dmgType: 'phy', aggro: 2, campRole: 'erkunden',
    base: { hp: 40, atk: 10, def: 4, spd: 14, spi: 2 }, grow: { hp: 5, atk: 2.2, def: 1, spd: 1.2, spi: 0.4 },
    colors: { skin: '#8a5a3a', hair: '#111', shirt: '#d6a520', pants: '#222' },
    weapons: ['Klopapierrolle', 'Handbandagen', 'Schlagpolster', 'Boxhandschuhe & Schienbeinschoner'],
    special: { id: 'combo', name: 'Blitzkombo', desc: '3 Schläge à 65 % auf ein Ziel, 50 % Krit-Chance je Schlag.' } },
  sophjan: { name: 'Sophjan', role: 'Magier', row: 'back', crit: 0.05, dmgType: 'spi', aggro: 1.5, campRole: 'wache',
    base: { hp: 36, atk: 5, def: 4, spd: 9, spi: 11 }, grow: { hp: 5, atk: 0.8, def: 1, spd: 0.8, spi: 2.2 },
    colors: { skin: '#d9a06e', hair: '#3a2614', shirt: '#2d4f8a', pants: '#2a2a2a' },
    weapons: ['Stift', 'Füllfederhalter', 'Notizbuch', 'Buch des Wissens'],
    special: { id: 'recite', name: 'Rezitation', desc: 'Geistiger Schaden (120 %) an allen; Besessene 2 Runden geschwächt (−25 % ATK).' } },
  shams: { name: 'Shams', role: 'Unterstützer', row: 'back', crit: 0.05, dmgType: 'phy', aggro: 1.5, campRole: 'kochen',
    base: { hp: 44, atk: 6, def: 6, spd: 10, spi: 9 }, grow: { hp: 6, atk: 1, def: 1.4, spd: 0.9, spi: 2 },
    colors: { skin: '#c48a60', hair: '#4a2a14', shirt: '#e8e2d0', pants: '#5a4630' },
    weapons: ['Löffel', 'Holzkelle', 'Bratpfanne', 'Kelle & Pfanne'],
    special: { id: 'feast', name: 'Festmahl', desc: 'Heilt alle (12 % max. HP + GEI), +20 % ATK für 2 Runden.' } },
};
const CHAR_IDS = Object.keys(CHARS);

/* ---------------------------------------------------------------------
   5. GEGNER — echte Tiere und besessene Menschen, sonst keine Monster.
   Sie sehen normal aus, nur die Augen glühen tiefrot. Auf der Karte erscheinen
   sie einzeln (sichtbar, mit Patrouille und Aggro); Berührung startet den Rundenkampf.
   --------------------------------------------------------------------- */
const ENEMIES = {
  wolf:   { name: 'Besessener Wolf',     hp: 46,  atk: 16, def: 4,  spd: 11, xp: 9,   money: 5,  sprite: 'wolf',  spec: 'frenzy', pack: 2, drops: [['Waldkräuter', 0.35], ['Kronkorken', 0.15]] },
  boar:   { name: 'Besessener Keiler',   hp: 64,  atk: 19, def: 7,  spd: 6,  xp: 12,  money: 7,  sprite: 'boar',  spec: 'frenzy', pack: 2, drops: [['Pilze', 0.35], ['Kronkorken', 0.15]] },
  human:  { name: 'Besessener Wanderer', hp: 165, atk: 30, def: 11, spd: 9,  xp: 30,  money: 32, sprite: 'human', spec: 'drain',  pack: 1, solo: true, drops: [['Altmetall', 0.25], ['Kronkorken', 0.4]] },
  bear:   { name: 'Besessener Bär',      hp: 140, atk: 28, def: 9,  spd: 4,  xp: 32,  money: 22, sprite: 'bear',  spec: 'maul',   pack: 1, drops: [['Altmetall', 0.6], ['Wildhonig', 0.3]] },
  jinn:   { name: '???',                 hp: 9999,atk: 0,  def: 99, spd: 99, xp: 0,   money: 0,  sprite: 'jinn',  spec: 'jinn',   pack: 1, invisible: true, drops: [] },
  traitor:{ name: 'Tarek, der Verräter', hp: 1000,atk: 42, def: 12, spd: 10, xp: 120, money: 0,  sprite: 'traitor', spec: 'boss', pack: 1, boss: true, drops: [] },
};
const ENEMY_SCALE = { hpPerLvl: 0.2, atkPerLvl: 0.2, defPerLvl: 0.12, spdPerLvl: 0.6, xpPerLvl: 0.25, moneyPerLvl: 0.2 };
/* Flucht: 50 % ± 10 % je Level Unterschied, +10 %, wenn man schneller ist; Gefahrenaufschlag je Gegnertyp */
const FLEE = { base: 0.5, perLevel: 0.1, min: 0.1, max: 0.95, speedBonus: 0.1, danger: { human: 1, bear: 2, traitor: 5, jinn: 9 } };

/* Aussehen der Besessenen */
const POSSESSED_LOOK = {
  eye: '#8B0000', eyeCore: '#660000', glint: '#FF0000', glow: 'rgba(139,0,0,.30)', // tiefrot mit kleinem hellrotem Akzent
  twitchMs: 550, twitchPx: 1,          // unruhiges Zucken, bevor sie angreifen (Warnung für den Spieler)
};

/* Verhalten auf der Karte (entities.js) */
const SPAWN_RULES = {
  maxAlivePerMap: { forest: 5, deepforest: 5, cave: 6 },
  patrolRadius: 3,                     // Felder um den Spawnpunkt
  aggroRadius: { day: 3, night: 5 },   // nachts aggressiver
  chaseStepMs: { day: 340, night: 260 },
  loseAggroAfter: 9,                   // Felder Abstand
  respawnMs: { day: 90000, night: 45000 },
  nightSpawnChance: 0.9, daySpawnChance: 0.35, // Wald tagsüber nur selten, Höhlen immer (dort ist es dunkel)
  avoidZones: ['flowerglade'],         // Schutzzone: kein Spawn, kein Betreten, Verfolgung bricht ab
};
/* Gegner-Pools je Zone: [Gegner-ID, Gewicht]; lvlOffset relativ zum Tages-Level */
const SPAWN_POOLS = {
  forest_edge: { lvlOffset: 0, night: true,  day: false, pool: [['wolf', 4], ['boar', 3], ['human', 1]] },
  forest_mid:  { lvlOffset: 0, night: true,  day: true,  pool: [['wolf', 3], ['boar', 3], ['human', 2]] },
  forest_deep: { lvlOffset: 1, night: true,  day: true,  pool: [['wolf', 2], ['boar', 2], ['human', 2], ['bear', 2]] },
  cave_A:      { lvlOffset: 0, night: true,  day: true,  pool: [['human', 2], ['wolf', 3], ['boar', 2]] },
  cave_B:      { lvlOffset: 1, night: true,  day: true,  pool: [['human', 3], ['boar', 2], ['bear', 1]] },
  cave_C:      { lvlOffset: 2, night: true,  day: true,  pool: [['human', 3], ['bear', 2]] },
};
/* Tages-Level der Gegner: clamp(1 + floor((Tag − offset) / 1.5), 1, 7) */
const LEVEL_CURVE = { forest: { offset: 4 }, cave: { offset: 3 }, min: 1, max: 7, step: 1.5 };

/* ---------------------------------------------------------------------
   6. ITEMS (deklarativ — combat.js / progression.js werten die Felder aus)
   heal / en: sofort; party: alle; buff: 30-Min.-Buff; contraband: im Lager verboten
   --------------------------------------------------------------------- */
const ITEMS = {
  // Heilung & Snacks
  'Datteln':         { kind: 'food', desc: '+25 HP (ein Ziel)', battle: true, heal: 25 },
  'Kräutertee':      { kind: 'food', desc: '+60 HP (ein Ziel)', battle: true, heal: 60 },
  'Gummibärchen':    { kind: 'food', desc: '+35 HP (ein Ziel)', battle: true, heal: 35 },
  'Eistee':          { kind: 'food', desc: '+40 Energie (ein Ziel)', battle: true, en: 40 },
  'Studentenfutter': { kind: 'food', desc: '+25 HP und +25 Energie (ein Ziel)', battle: true, heal: 25, en: 25 },
  // Gekochte Mahlzeiten: sofortiger HP- und Energieschub
  'Beereneintopf':   { kind: 'meal', desc: '+15 HP und +50 Energie (ein Ziel)', battle: true, heal: 15, en: 50 },
  'Gegrillter Fisch':{ kind: 'meal', desc: '+50 HP und +10 Energie (ein Ziel)', battle: true, heal: 50, en: 10 },
  'Lagerfeuersuppe': { kind: 'meal', desc: '+40 HP und +15 Energie für alle', battle: true, party: true, heal: 40, en: 15 },
  'Pilzsuppe':       { kind: 'meal', desc: '+20 HP und +20 Energie für alle, 30 Min. verstärkte Energie-Regeneration', battle: true, party: true, heal: 20, en: 20, buff: 'soup' },
  'Honigfladen':     { kind: 'meal', desc: '+30 HP und +40 Energie für alle', battle: true, party: true, heal: 30, en: 40 },
  // Schmuggelware (Schwarzmarkt)
  'Energydrink':     { kind: 'contraband', desc: '+15 Energie, 30 Min. stark erhöhte Energie-Regeneration (Laufen ×4, Kampf +10/Zug). Im Lager verboten!', battle: true, en: 15, buff: 'drink', contraband: true },
  'Pre-Workout-Pulver': { kind: 'contraband', desc: 'Gruppe +30 % ATK für 3 Runden und +20 Energie. Im Lager verboten!', battle: true, party: true, en: 20, battleBuff: { atk: 1.3, rounds: 3 }, contraband: true },
  // Zutaten & Rohstoffe
  'Waldkräuter':     { kind: 'ingredient', desc: 'Zutat' },
  'Beeren':          { kind: 'ingredient', desc: 'Zutat' },
  'Pilze':           { kind: 'ingredient', desc: 'Zutat' },
  'Fisch':           { kind: 'ingredient', desc: 'Zutat — Koch Yasin grillt ihn' },
  'Wildhonig':       { kind: 'ingredient', desc: 'Seltene Zutat' },
  'Brennholz':       { kind: 'material', desc: 'Für Küche und Fackeln' },
  'Altmetall':       { kind: 'material', desc: 'Schmiede-Material für Stufenaufstieg' },
  // Licht
  'Fackel':          { kind: 'light', desc: 'Licht im Dungeon, brennt 4 Minuten', torch: { radius: 70, ms: 4 * 60 * 1000 } },
  'Pechfackel':      { kind: 'light', desc: 'Heller und länger: 9 Minuten', torch: { radius: 96, ms: 9 * 60 * 1000 } },
  'Sturmlaterne':    { kind: 'light', desc: 'Wiederverwendbar, brennt 6 Minuten pro Brennholz', torch: { radius: 88, ms: 6 * 60 * 1000, refuel: 'Brennholz' }, keep: true },
  // Werkzeuge & Währung
  'Angel':           { kind: 'tool', desc: 'Zum Angeln am See (ans Ufer stellen, aufs Wasser schauen, E)' },
  'Bolzenschneider': { kind: 'tool', desc: 'Öffnet verrostete Gitter in den Dungeons — Abkürzungen' },
  'Kronkorken':      { kind: 'currency', desc: 'Tauschware auf dem Schwarzmarkt' },
};
/* Hotbar: Tasten 1–5 auf der Karte; Startbelegung (leere Plätze erlaubt) */
const HOTBAR = { size: 5, defaults: ['Datteln', 'Fackel', null, null, null] };

/* ---------------------------------------------------------------------
   7. KOCHEN & SCHMIEDE
   --------------------------------------------------------------------- */
const RECIPES = [ // Lagerküche (Koch Yasin)
  { out: 'Kräutertee', need: { 'Waldkräuter': 2 } },
  { out: 'Pilzsuppe', need: { 'Pilze': 2, 'Waldkräuter': 1 } },
  { out: 'Gegrillter Fisch', need: { 'Fisch': 1 } },
  { out: 'Beereneintopf', need: { 'Beeren': 2, 'Pilze': 1 } },
  { out: 'Lagerfeuersuppe', need: { 'Pilze': 2, 'Waldkräuter': 1, 'Beeren': 1 } },
  { out: 'Honigfladen', need: { 'Wildhonig': 1, 'Beeren': 1 } },
];
const KITCHEN = { fuelItem: 'Brennholz', helperBonus: 1 }; // „Kochen unterstützen“: +1 Portion pro Kochvorgang
const FORGE = {
  levelCost: (tier, wlvl) => 25 * wlvl * (tier + 1),       // Level 1→5: Geld
  tierCost: (tier) => ({ money: 60 * (tier + 1), mat: tier + 1 }), // Stufe: Geld + Altmetall
  crafts: [{ out: 'Fackel', need: { 'Brennholz': 1 }, money: 5 }],
};

/* ---------------------------------------------------------------------
   8. LÄDEN: MOMO (Kofferraum), SCHWARZMARKT, ANGLER
   --------------------------------------------------------------------- */
const SHOP_MOMO = { name: 'Momos Kofferraum-Laden', npc: 'momo', currency: 'money',
  note: 'Bis zum nächsten Aldi oder Lidl sind’s 20 Kilometer durch den Wald. Bei mir kostet’s halt ein bisschen mehr.',
  offers: [ // [Item, Preis, Vergleichspreis Discounter]
    ['Datteln', 12, 4], ['Gummibärchen', 18, 2], ['Eistee', 20, 1], ['Studentenfutter', 30, 3],
    ['Waldkräuter', 12, 2], ['Pilze', 15, 3], ['Beeren', 10, 2], ['Fackel', 25, 3]] };

const BLACK_MARKET = { name: 'Schwarzmarkt', npc: 'dealer', currency: 'Kronkorken',
  note: 'Psst. Geld nehm ich nicht — nur Kronkorken. Frag nicht, wofür.',
  offers: [
    { item: 'Energydrink', price: 6, desc: 'Starker 30-Min.-Buff, mehr Spezialangriffe.' },
    { item: 'Pre-Workout-Pulver', price: 8, desc: 'Starker Kampfbuff für die ganze Gruppe.' },
    { item: 'Pechfackel', price: 4, desc: 'Fackel-Upgrade: heller und länger.' },
    { item: 'Sturmlaterne', price: 14, desc: 'Fackel-Upgrade zum Wiederauffüllen mit Brennholz.', once: true },
    { item: 'Wildhonig', price: 3, desc: 'Seltene Zutat für Honigfladen.' },
    { item: 'Bolzenschneider', price: 12, desc: 'Abkürzungs-Werkzeug für die Dungeon-Gitter.', once: true },
    { item: 'Altmetall', price: 5, desc: 'Gibt’s sonst nur in der Höhle.' },
  ],
  rareWeaponPrice: [15, 30, 50],      // Kronkorken für die nächste Material-Stufe (Level 1)
  // Risiko & Ruf: Handel erhöht den Verdacht; Schmuggelware im Lager benutzen kann auffliegen
  risk: {
    suspicionPerTrade: 8, suspicionDecayPerDay: 12, suspicionMax: 100,
    catchBase: 0.15, catchPerSuspicion: 0.006, catchMax: 0.8, // P(erwischt) = min(max, base + Verdacht × per)
    caughtTrustLoss: 15, confiscate: true,
  },
};
/* Vertrauen bei Ustadh Idris (0–100): beeinflusst Belohnungen der Aufgabentafel */
const TRUST = { start: 60, questGain: 2, low: 30, high: 80, lowRewardMult: 0.5, highRewardMult: 1.25 };

const FISHING = { npc: 'angler', rodPrice: 150, castsPerDay: 5, loot: [['Fisch', 0.5], ['Altmetall', 0.08], ['Kronkorken', 0.12]] };

/* Sonstige Gebühren */
const ECON = { startMoney: 20, startItems: { 'Datteln': 3, 'Fackel': 1 } };

/* ---------------------------------------------------------------------
   9. KARTE: ZONEN, GEBÄUDE, ZELTE (map.js baut daraus die Kacheln)
   Innenräume = 1,8 × Außenfläche (gerundet), Tür jeweils unten mittig.
   --------------------------------------------------------------------- */
const INTERIOR_SCALE = 1.8;
const interiorSize = (w, h) => ({ w: Math.max(5, Math.round(w * INTERIOR_SCALE)), h: Math.max(4, Math.round(h * INTERIOR_SCALE)) });

const WORLD = {
  camp: { w: 64, h: 52, name: 'Lager Waldquelle' },      // V5: 48 × 40
  zones: [ // grobe Bereiche des Lagers (für Ortsnamen im HUD und Speicher-Metadaten)
    { id: 'plaza',    name: 'Hauptplatz' },
    { id: 'kitchen',  name: 'Küche & Essenszelt' },
    { id: 'huts',     name: 'Betreuerhütten' },
    { id: 'tents',    name: 'Teilnehmer-Zelte am Waldrand' },
    { id: 'mosque',   name: 'Moschee-Zelt' },
    { id: 'campfire', name: 'Lagerfeuerstelle' },
    { id: 'field',    name: 'Fußballplatz' },
    { id: 'lake',     name: 'Seeufer' },
  ],
  maps: { // weitere Karten
    forest:     { name: 'Der Wald', w: 52, h: 40 },
    upperforest:{ name: 'Oberer Wald', w: 40, h: 30 },
    deepforest: { name: 'Tiefer Wald', w: 44, h: 34, locked: 'B' },  // freigelegt durch Einsturz B
    clearing:   { name: 'Westliche Lichtung', w: 20, h: 14 },
    cave:       { name: 'Höhlenlabyrinth', w: 60, h: 44, dark: true },
    bunker:     { name: 'WW2-Bunker', w: 22, h: 14, dark: true },
  },
};
/* Schutzzone: die Blumenlichtung im oberen Wald (hellgrünes Gras, bunte Blumen, der Eremit) */
const SAFE_ZONES = { flowerglade: { map: 'upperforest', name: 'Blumenlichtung', x: 14, y: 6, w: 12, h: 10,
  palette: { grass: '#8fd86a', grass2: '#a6e47c', flowers: ['#ff6fa8', '#ffd84a', '#7ac8ff', '#ffffff', '#c58bff', '#ff8a4a'] } } };

const BUILDINGS = { // Außenmaß in Feldern → Innenraum per interiorSize()
  mosque:   { name: 'Moschee-Zelt', w: 6, h: 6, look: 'tent-mosque', floor: 'carpet' },   // festes 6×6-Raster → innen 11×11
  kitchen:  { name: 'Lagerküche & Essenszelt', w: 9, h: 6, look: 'house', floor: 'wood' }, // → 16×11
  forge:    { name: 'Schmiede & Lager', w: 7, h: 5, look: 'workshop', floor: 'stone' },    // → 13×9
  sanitary: { name: 'Toiletten- & Duschhaus', w: 8, h: 5, look: 'sanitary', floor: 'tiles', toilets: 4, showers: 4 }, // → 14×9
  hut1:     { name: 'Betreuerhütte (Leitung)', w: 5, h: 4, look: 'hut', floor: 'wood', owner: 'idris' },     // → 9×7
  hut2:     { name: 'Betreuerhütte (Sanitätsbereich)', w: 5, h: 4, look: 'hut', floor: 'wood', owner: 'saleh', recovery: true },
  hut3:     { name: 'Betreuerhütte (deine)', w: 5, h: 4, look: 'hut', floor: 'wood', owner: 'player', bed: true },
  hut4:     { name: 'Betreuerhütte (Tarek)', w: 5, h: 4, look: 'hut', floor: 'wood', owner: 'tarek', locked: 'revealed' },
};
/* 7 weiße Teilnehmer-Zelte, senkrecht am Waldrand (Westseite), alle begehbar */
const TENTS = { count: 7, w: 4, h: 3, column: { x: 4, y0: 8, gap: 1 }, color: 'white',
  messy: [1, 4, 6],                      // diese Zelte sind für „Zelte aufräumen“ unordentlich
  bagsPerTent: 3, napAllowed: true };

/* ---------------------------------------------------------------------
   10. DUNGEON: Höhlenlabyrinth mit drei Abschnitten, Einstürze schalten frei
   --------------------------------------------------------------------- */
const DARKNESS = {
  noTorchRadius: 10,                    // fast nichts sehen ohne Fackel
  flicker: { amp: 6, speedMs: 90 },
  ambient: { cave: 0.97, bunker: 0.9, forestNight: 0.8, campNight: 0.58, interiorNight: 0.25 },
};
const DUNGEONS = {
  cave: {
    name: 'Höhlenlabyrinth',
    sections: [
      { id: 'A', name: 'Vorhöhle',       pool: 'cave_A', endSpot: 'lab_a_end', opens: 'B', collapse: 'Ein Grollen — hinter euch bricht die Decke ein. Wo eben noch Fels war, klafft ein neuer Durchgang nach unten.' },
      { id: 'B', name: 'Wurzelgänge',    pool: 'cave_B', endSpot: 'lab_b_end', opens: 'deepforest', collapse: 'Die Wurzeln geben nach, Erde rieselt — Tageslicht! Ein Spalt führt hinaus in einen Teil des Waldes, den noch niemand betreten hat.' },
      { id: 'C', name: 'Der alte Stollen', pool: 'cave_C', endSpot: 'lab_c_end', opens: 'stollen', requires: 'deepforest', collapse: 'Der Stollen sackt ab. Dahinter: Betonwände, ein verrostetes Schild — und frische Fußspuren.' },
    ],
    gates: [{ id: 'gitter1', section: 'A', shortcutTo: 'C', needs: 'Bolzenschneider' }], // Abkürzung mit Werkzeug
  },
};

/* ---------------------------------------------------------------------
   11. NPC-ROLLEN & PALETTEN
   --------------------------------------------------------------------- */
const PAL = {
  leader: { skin: '#c48a5c', hair: '#222', shirt: '#3a5a7a', pants: '#2a2a33', beard: '#2a2a2a', hat: '#f2efe6' },
  sage1: { skin: '#c9946a', hair: '#ddd', shirt: '#f2efe6', beard: '#e8e8e8', hat: '#f8f6ee' },
  sage2: { skin: '#a87650', hair: '#bbb', shirt: '#d9cfb8', beard: '#cfcfcf', hat: '#f8f6ee' },
  saver: { skin: '#b98258', hair: '#888', shirt: '#2c5a46', beard: '#9a9a9a', hat: '#e6c35a' },
  nurse: { skin: '#d6a274', hair: '#3a2010', shirt: '#cfe3e8', pants: '#5a6e78' },
  cook: { skin: '#c08050', hair: '#2a1a10', shirt: '#f4f1ea', pants: '#6a5a48', beard: '#2a1a10' },
  smith: { skin: '#a8714a', hair: '#1a1a1a', shirt: '#5a3a2a', pants: '#2a2a2a', beard: '#1a1a1a' },
  tarek: { skin: '#c89064', hair: '#141414', shirt: '#45603a', pants: '#2b2b2b' },
  camper: { skin: '#d4a072', hair: '#3a2412', shirt: '#c9573a', pants: '#3a4a6a' },
  camper2: { skin: '#9a6a44', hair: '#111', shirt: '#3a8ac9', pants: '#444' },
  momo: { skin: '#c99068', hair: '#2a1a10', shirt: '#2a8a8a', pants: '#3a3a48' },
  yusuf: { skin: '#b8845a', hair: '#555', shirt: '#2f4f8a', pants: '#2f4f8a', beard: '#6a6a6a' },
  dealer: { skin: '#a87a58', hair: '#26262c', shirt: '#2c2c34', pants: '#1e1e24', hat: '#26262c' },
  angler: { skin: '#c9946a', hair: '#6a6a3a', shirt: '#4a6a3a', pants: '#3a4a5a', beard: '#8a8a8a', hat: '#7a8a4a' },
  hermit: { skin: '#b07a52', hair: '#9a9a9a', shirt: '#6a5a44', pants: '#4a3e30', beard: '#d8d8d8', beardLong: true, hat: '#e8e2d0' },
};
const NPCS = {
  idris:    { name: 'Ustadh Idris', title: 'Lagerleiter', pal: 'leader', role: 'Leitung, vergibt Dienste, Vertrauen' },
  harun:    { name: 'Scheich Harun', title: 'Weiser', pal: 'sage1', role: 'Ayat al-Kursi, Rezitation, Nachtwache-Bericht' },
  mahmud:   { name: 'Scheich Mahmud', title: 'Weiser', pal: 'sage2', role: 'Spezielle Aufgaben' },
  saver:    { name: 'Der Speicher-Weise', title: 'Speicherpunkt', pal: 'saver', role: 'Speichern und Laden im Lager' },
  saleh:    { name: 'Bruder Saleh', title: 'Sanitäter', pal: 'nurse', role: 'Krankenstation, K.O.-Erwachen' },
  yasin:    { name: 'Koch Yasin', title: 'Koch', pal: 'cook', role: 'Kochen, Sammelliste, Pilzsuppe' },
  mustafa:  { name: 'Schmied Mustafa', title: 'Schmied', pal: 'smith', role: 'Waffen, Fackeln, Lager-Truhe' },
  yusuf:    { name: 'Onkel Yusuf', title: 'Hausmeister', pal: 'yusuf', role: 'Westliche Lichtung, Holz' },
  momo:     { name: 'Momo', title: 'Händler', pal: 'momo', role: 'Kofferraum-Laden' },
  dealer:   { name: 'Der Typ im Kapuzenpulli', title: 'Schwarzmarkt', pal: 'dealer', role: 'Verbotene Ware gegen Kronkorken' },
  angler:   { name: 'Der Angler', title: 'Angler', pal: 'angler', role: 'Angel, Angeltipps, Hinweis zum Buch' },
  hermit:   { name: 'Der Eremit', title: 'Der Mann im oberen Wald', pal: 'hermit', role: 'Lore und Überlebenstipps auf der Blumenlichtung' },
  tarek:    { name: 'Tarek', title: 'Betreuer', pal: 'tarek', role: 'Antagonist' },
  yunus:    { name: 'Yunus', title: 'Camper', pal: 'camper', role: 'Verschwindet vor Tag 3' },
  musa:     { name: 'Musa', title: 'Camper', pal: 'camper2', role: 'Fußball' },
};

/* Lager-Aufgaben für Freunde, die nicht in der Gruppe sind (jeden Morgen ausgewertet) */
const CAMP_ROLES = {
  holz:     { name: 'Feuerholz sammeln',   desc: '+2 Brennholz pro Tag',                         daily: { 'Brennholz': 2 } },
  wache:    { name: 'Wache halten',        desc: 'Nachts 25 % weniger Besessene im Wald',         effect: { nightSpawnMult: 0.75 } },
  kochen:   { name: 'Kochen unterstützen', desc: '+1 Portion pro Kochvorgang, jeden Morgen 1 Datteln', effect: { cookBonus: 1 }, daily: { 'Datteln': 1 } },
  erkunden: { name: 'Erkundung',           desc: 'Bringt jeden Morgen etwas aus dem Wald mit',    dailyRandom: [['Pilze', 2], ['Waldkräuter', 2], ['Beeren', 2], ['Kronkorken', 1], ['Altmetall', 1]] },
};
const ROLE_PREF_BONUS = 1.5; // Lieblingsrolle eines Charakters wirkt 1,5-fach (z. B. 3 statt 2 Brennholz)

/* ---------------------------------------------------------------------
   12. QUESTS (Schritt-Typen: spot · npc · kills · reach · item)
   --------------------------------------------------------------------- */
const QUESTS = {
  sanitaer: { name: 'Sanitärhaus putzen', board: true, reward: { xp: 30, money: 20 }, steps: [
    { t: 'spot', ids: ['closet_san'], label: 'Putzzeug aus der Kammer im Sanitärhaus holen', msg: 'Du nimmst Eimer, Bürste und Handschuhe.' },
    { t: 'spot', ids: ['t1', 't2', 't3', 't4'], label: 'Jede der vier Toilettenkabinen einzeln putzen', msg: 'Kabine geschrubbt — blitzsauber.' },
    { t: 'npc', id: 'idris', label: 'Ustadh Idris Bericht erstatten', msg: 'Ustadh Idris: „Alle Kabinen? Masha’Allah. Die Camper werden es merken.“' }] },
  zelte: { name: 'Zelte aufräumen', board: true, reward: { xp: 25, money: 15 }, steps: [
    { t: 'spot', ids: ['pantry'], label: 'Müllsäcke aus der Vorratskammer der Lagerküche holen', msg: 'Du nimmst eine Rolle Müllsäcke.' },
    { t: 'spot', ids: ['mess1', 'mess2', 'mess3'], label: 'Drei unordentliche Zelte am Waldrand aufräumen (Zelt 2, 5 und 7)', msg: 'Socken, Chipstüten, ein einzelner Schuh … aufgeräumt.' },
    { t: 'spot', ids: ['bin'], label: 'Den Müll in die Tonne neben der Lagerküche werfen', msg: 'Rein damit.' }] },
  moschee: { name: 'Moschee-Zelt fegen', board: true, reward: { xp: 25, money: 15 }, steps: [
    { t: 'spot', ids: ['closet_mosque'], label: 'Besen aus der Kammer im Moschee-Zelt holen', msg: 'Du nimmst Besen und Kehrblech.' },
    { t: 'spot', ids: ['dust1', 'dust2', 'dust3'], label: 'Drei staubige Stellen auf den Teppichen fegen', msg: 'Gefegt.' },
    { t: 'npc', id: 'mahmud', label: 'Scheich Mahmud Bescheid geben', msg: 'Scheich Mahmud: „Sauberkeit ist die Hälfte des Glaubens. Danke dir.“' }] },
  holz: { name: 'Brennholz für die Küche', board: true, needDone: true, reward: { xp: 30, money: 20, items: { 'Datteln': 2 } }, steps: [
    { t: 'spot', ids: ['woodpile'], label: 'Brennholz am Holzstapel in der westlichen Lichtung holen', msg: 'Ihr ladet euch einen Armvoll Brennholz auf.' },
    { t: 'spot', ids: ['stove'], label: 'Das Holz zum großen Herd in der Lagerküche bringen', msg: 'Das Holz liegt am Herd.' },
    { t: 'npc', id: 'yasin', label: 'Koch Yasin Bescheid sagen', msg: 'Koch Yasin: „Damit koche ich morgen für alle. Hier, nimm ein paar Datteln.“' }] },
  // Spezielle Aufgaben von Scheich Mahmud
  buch: { name: 'Das verlorene Buch', special: true, reward: { xp: 80, money: 60, items: { 'Altmetall': 2 } }, steps: [
    { t: 'npc', id: 'angler', label: 'Den Angler am See nach dem Buch fragen', msg: 'Der Angler: „Ein Buch? Da hat neulich was im Schilf geglänzt, weiter links am Ufer.“' },
    { t: 'spot', ids: ['reeds'], label: 'Im Schilf am Seeufer suchen', msg: 'Zwischen den Halmen: ein in Wachstuch gewickeltes, altes Buch.' },
    { t: 'npc', id: 'mahmud', label: 'Das Buch Scheich Mahmud bringen', msg: 'Scheich Mahmud: „Mein alter Kommentar! Den habe ich vor Jahren hier verloren. Möge Allah dich belohnen.“' }] },
  wudu: { name: 'Wasser für das Wudu', special: true, reward: { xp: 100, money: 40, items: { 'Kräutertee': 3 } }, steps: [
    { t: 'spot', ids: ['closet_san'], label: 'Einen Eimer aus der Kammer im Sanitärhaus holen', msg: 'Ein sauberer Eimer.' },
    { t: 'spot', ids: ['spring'], label: 'Den Eimer an der Quelle in der westlichen Lichtung füllen', msg: 'Klares, kaltes Quellwasser.' },
    { t: 'spot', ids: ['basin'], label: 'Das Wasser ins Wudu-Becken im Moschee-Zelt gießen', msg: 'Das Becken ist voll.' },
    { t: 'npc', id: 'mahmud', label: 'Scheich Mahmud Bescheid geben', msg: 'Scheich Mahmud: „Wasser aus der Quelle — das spürt man beim Wudu. Danke.“' }] },
  wache: { name: 'Nachtwache', special: true, reward: { xp: 150, money: 120, items: { 'Altmetall': 3, 'Kronkorken': 3 } }, steps: [
    { t: 'kills', n: 4, night: true, map: 'forest', label: 'Nachts im Wald 4 Besessene besiegen' },
    { t: 'npc', id: 'harun', label: 'Scheich Harun berichten', msg: 'Scheich Harun: „Ihr seid über euch hinausgewachsen. Nehmt das — ihr werdet es brauchen.“' }] },
  // Dungeon-Questreihe — freigeschaltet durch die Story-Sequenz „Erstes K.O. ab Tag 4“
  tiefe1: { name: 'Licht im Labyrinth', dungeon: true, unlock: 'koDay4', reward: { xp: 90, money: 40, items: { 'Fackel': 2 } }, steps: [
    { t: 'npc', id: 'mustafa', label: 'Bei Schmied Mustafa eine Fackel abholen', msg: 'Schmied Mustafa: „Pech, Werg und ein guter Stiel. Brennt vier Minuten — nicht trödeln.“', give: { 'Fackel': 1 } },
    { t: 'spot', ids: ['lab_a_end'], label: 'Mit brennender Fackel das Ende der Vorhöhle im Labyrinth erreichen', msg: 'Ein alter Grenzstein, darauf frisch geritzt: ein Zeichen, das du schon an Tareks Hütte gesehen hast.' },
    { t: 'npc', id: 'idris', label: 'Ustadh Idris berichten', msg: 'Ustadh Idris: „Dasselbe Zeichen? … Behaltet es für euch. Noch.“' }] },
  tiefe2: { name: 'Die Wurzelgänge', dungeon: true, after: 'tiefe1', reward: { xp: 130, money: 60, items: { 'Kronkorken': 4 } }, steps: [
    { t: 'spot', ids: ['lab_b_end'], label: 'Durch den neuen Durchgang die Wurzelgänge durchqueren', msg: 'Tageslicht! Der Einsturz hat einen Weg in den Tiefen Wald freigelegt.' },
    { t: 'npc', id: 'hermit', label: 'Den Eremiten im oberen Wald nach den Wurzelgängen fragen', msg: 'Der Eremit: „Ihr wart unten? Dann habt ihr seine Zeichen gesehen. Er bereitet etwas vor — tief unter dem Lager.“' }] },
  tiefe3: { name: 'Der alte Stollen', dungeon: true, after: 'tiefe2', reward: { xp: 180, money: 90, items: { 'Altmetall': 3 } }, steps: [
    { t: 'reach', map: 'deepforest', label: 'Im Tiefen Wald den Eingang zum alten Stollen finden' },
    { t: 'spot', ids: ['lab_c_end'], label: 'Den alten Stollen bis zum Ende durchqueren', msg: 'Betonwände. Ein verrostetes Schild in Fraktur. Und frische Fußspuren, die zum Lager führen.' },
    { t: 'npc', id: 'harun', label: 'Scheich Harun berichten', msg: 'Scheich Harun: „Ein Bunker unter dem Lager … Wir müssen bereit sein.“' }] },
};
const SPECIAL_ORDER = ['buch', 'wudu', 'wache'];
const DUNGEON_ORDER = ['tiefe1', 'tiefe2', 'tiefe3'];
const SPECIAL_INTRO = {
  buch: 'Vor Jahren habe ich hier im Lager ein altes Buch verloren — einen Kommentar, der mir viel bedeutet. Der Angler am See kennt jede Ecke des Ufers. Frag ihn.',
  wudu: 'Das Wudu-Becken soll heute mit Quellwasser gefüllt werden. Hol einen Eimer aus dem Sanitärhaus, füll ihn an der Quelle in der westlichen Lichtung und gieß ihn hier ins Becken.',
  wache: 'Die Besessenen werden mehr. Haltet heute Nacht Wache im Wald und besiegt vier von ihnen. Dann berichtet Scheich Harun.',
};

/* ---------------------------------------------------------------------
   13. STORY-BAUSTEINE (Ablauf in progression.js)
   --------------------------------------------------------------------- */
const STORY = {
  // Block 1 (bleibt wie V3–V5): erste Nacht → Begleiterwahl → Ayat al-Kursi → Sammeln → Pilzsuppe → Lichtung → erste Expedition
  firstNightPhases: ['armed', 'flee', 'running', 'outside1', 'ko', 'inside', 'chosen', 'gather', 'cook', 'clearing', 'expedition', 'done'],
  gatherNeed: { 'Waldkräuter': 3, 'Pilze': 3 },
  recruitFromDay: 3,
  revealDay: 12, lastDay: 14,
  // Block 2 (neu in V6): das erste echte K.O. ab Tag 4 → Erwachen im Sanitätsbereich, Betreuer-Runde, Dungeon-Questreihe
  koDay4: {
    fromDay: 4, wakeIn: 'hut2',
    pages: [
      { text: 'Du kommst zu dir. Holzbalken über dir, Desinfektionsgeruch — der Sanitätsbereich in der Betreuerhütte.' },
      { who: 'Bruder Saleh', text: 'Ganz ruhig. Ihr seid im Wald zusammengebrochen. Man hat euch hergetragen.' },
      { who: 'Ustadh Idris', text: 'Setzt euch. Alle. Es reicht mit dem Schweigen unter uns Betreuern.' },
      { who: 'Ustadh Idris', text: 'Die Besessenen werden stärker, und sie kommen aus der Höhle im Nordwesten. Dahinter liegt ein Labyrinth — stockdunkel.' },
      { who: 'Scheich Harun', text: 'Rezitiert, bevor ihr hinabsteigt, und nehmt Licht mit. Im Dunkeln sieht man sie erst, wenn es zu spät ist.' },
      { who: 'Schmied Mustafa', text: 'Ich mache euch Fackeln. Kommt in die Schmiede.' },
      { text: '★ Neue Questreihe: „Licht im Labyrinth“ — sprich mit Schmied Mustafa.' },
    ],
  },
};
const AYAT = [ // Ayat al-Kursi (Sure 2, Vers 255) in vier Teilen
  ['Allāhu lā ilāha illā huwa l-ḥayyu l-qayyūm', 'Allah — es gibt keinen Gott außer Ihm, dem Lebendigen, dem Beständigen.'],
  ['lā ta’khudhuhū sinatun wa-lā nawm, lahū mā fī s-samāwāti wa-mā fī l-arḍ', 'Weder Schlummer noch Schlaf überkommen Ihn; Ihm gehört alles in den Himmeln und auf der Erde.'],
  ['man dhā lladhī yashfaʿu ʿindahū illā bi-idhnih, yaʿlamu mā bayna aydīhim wa-mā khalfahum', 'Niemand legt Fürsprache ein außer mit Seiner Erlaubnis; Er weiß, was vor ihnen und hinter ihnen liegt.'],
  ['wasiʿa kursiyyuhu s-samāwāti wa-l-arḍ … wa-huwa l-ʿaliyyu l-ʿaẓīm', 'Sein Thron umfasst die Himmel und die Erde … Er ist der Erhabene, der Allmächtige.'],
];
const DAY_EVENTS = {
  2: ['Tag 2. Beim Frühstück tut man so, als wäre letzte Nacht nichts gewesen. Ustadh Idris bittet um Schweigen, damit unter den Campern keine Panik ausbricht.'],
  3: ['Tag 3. Geschrei am Morgen: Yunus ist verschwunden! Sein Schlafsack ist kalt.', 'Deine übrigen Freunde lassen sich nicht mehr abwimmeln: „Wir kommen mit.“', '★ Du kannst jetzt im Lager einen weiteren Freund in die Gruppe holen (max. 3). Wer nicht mitkommt, übernimmt eine Lager-Aufgabe.'],
  4: ['Tag 4. Die Weisen raten: Vor jedem Aufbruch gemeinsam rezitieren — und nie allein gehen.'],
  6: ['Tag 6. Ein Camper erzählt von einer Höhle im Nordwesten des Waldes, dahinter ein Labyrinth. Dort ist es so dunkel, dass Besessene sich auch tagsüber aufhalten.'],
  9: ['Tag 9. Tarek war heute Nacht wieder „auf seiner Runde“. Seine Schuhe sind voller Betonstaub.'],
  12: ['Tag 12. Ustadh Idris hat Tareks Notizbuch gefunden: Pläne eines alten Weltkriegsbunkers — direkt unter dem Lager, hinter der Schmiede.', 'Tarek ist verschwunden. Hinter dem Lager steht eine Luke offen.', '★ Der Verräter ist enttarnt. Steig hinab und rette Yunus — bevor Tag 14 endet.'],
};

/* ---------------------------------------------------------------------
   14. DIALOG-POOLS
   --------------------------------------------------------------------- */
const DIALOG = {
  tarek: ['Was guckst du? Ich hab zu tun.', 'Dieses Lager… ich war auch mal Camper hier. Damals hat mir keiner zugehört.', 'Der Wald nachts? Haha. Viel Glück.', 'Halt dich aus Sachen raus, die dich nichts angehen.'],
  bag: ['Ein Schlafsack. Riecht nach Lagerfeuer.', 'Ein Schlafsack mit einer Taschenlampe darauf.', 'Jemand hat hier ein Comicheft liegen lassen.'],
  pack: ['Ein Rucksack: Wechselsachen, ein Koran in Reißverschlusshülle, Taschenlampe.', 'Ein Rucksack voller Süßigkeiten. Pssst.', 'Ein Rucksack mit einem Brief von zu Hause.'],
  nap: ['Du schließt kurz die Augen. Draußen zwitschert ein Vogel.', 'Zehn Minuten Ruhe — mehr braucht es nicht.', 'Du döst weg und wachst erfrischt auf. Die Uhr steht still, du nicht.'],
  napCooldown: 'Du bist gerade erst aufgewacht. Später noch einmal.',
  caught: [{ who: 'Ustadh Idris', text: 'Was ist das da in deiner Hand? Das ist im Lager verboten — das weißt du genau!' }],
  roleReport: 'Lager-Bericht',
};
/* Der Eremit auf der Blumenlichtung: ehemals in dunkler Magie verstrickt, heute fest im Gebet.
   Tipps rotieren; „when“ wählt situationsabhängige Tipps zuerst. */
const HERMIT = {
  intro: [
    { who: 'Der Eremit', text: 'Setz dich, wenn du magst. Hier kommt keiner von ihnen hin — nicht wegen mir, sondern wegen dem, an den ich mich halte.' },
    { who: 'Der Eremit', text: 'Früher habe ich die Dinge getan, vor denen ihr euch jetzt fürchtet. Ich habe die Dunkelheit gerufen und geglaubt, sie gehorcht mir. Sie gehorcht niemandem.' },
    { who: 'Der Eremit', text: 'Ich habe umgekehrt. Seit Jahren bete ich hier, Tag und Nacht. Die Dschinn meiden diesen Ort, als würde er brennen. Frag mich, was du wissen willst.' },
  ],
  tips: [
    { tag: 'possessed', text: 'Die Besessenen zucken, bevor sie losstürmen. Siehst du das Zucken, lauf — oder stell dich ihnen ausgeruht.' },
    { tag: 'possessed', text: 'Ein besessener Mensch kommt immer allein. Er braucht keine Hilfe. Unterschätz ihn nicht.' },
    { tag: 'possessed', text: 'Achte auf die Augen. Ein Tier ist ein Tier — bis seine Augen tiefrot glühen.' },
    { tag: 'magic', text: 'Dunkle Magie lebt vom Vergessen. Wer sich erinnert — an Allah, an Gebet, an Rezitation —, dem nimmt sie die Kraft.' },
    { tag: 'magic', text: 'Rezitiert gemeinsam. Das Wort ist dasselbe, aber zwei Herzen halten es fester als eines.' },
    { tag: 'magic', text: 'Wer das Wort im Kampf trägt — euer Freund mit dem Buch — trifft sie dort, wo Stöcke nicht hinreichen.' },
    { tag: 'torch', when: 'dungeon', text: 'Im Labyrinth ist es dunkler als die dunkelste Nacht. Ohne Fackel siehst du deine eigenen Füße nicht.' },
    { tag: 'torch', when: 'dungeon', text: 'Eine Fackel brennt nicht ewig. Nimm zwei mit — oder lass dir vom Schmied etwas Besseres machen.' },
    { tag: 'torch', when: 'dungeon', text: 'Manche verkaufen Laternen, die man mit Brennholz nachfüllt. Woher die stammen, frag ich lieber nicht.' },
    { tag: 'paths', when: 'dungeon', text: 'Die Höhle ist alt und müde. Wo ihr einen Abschnitt bezwingt, gibt der Fels nach — und zeigt euch den nächsten Weg.' },
    { tag: 'paths', text: 'Hinter verrosteten Gittern liegen Abkürzungen. Ein Bolzenschneider öffnet mehr als Türen.' },
    { tag: 'paths', when: 'deep', text: 'Der Tiefe Wald hat keinen Pfad, den ein Mensch angelegt hat. Folge den Wurzeln nach Süden.' },
    { tag: 'night', when: 'night', text: 'Nachts sind sie zahlreicher und gieriger. Geht zu zweit, besser zu dritt. Allein seid ihr eine leichte Beute.' },
    { tag: 'rest', text: 'Ein kurzes Nickerchen in einem Schlafsack gibt dir Kraft zurück, ohne dass der Tag vergeht. Nutze es.' },
    { tag: 'food', text: 'Ein warmes Essen ist mehr wert als jede Dose aus dem Kapuzenpulli. Die Pilzsuppe des Kochs ist gesegnet — ehrlich gekocht.' },
    { tag: 'contraband', text: 'Was im Lager verboten ist, hat einen Grund. Und wer heimlich trinkt, wird irgendwann gesehen.' },
    { tag: 'lore', when: 'late', text: 'Ich kannte einen Jungen, vor vielen Jahren. Man ließ ihn nachts im Wald zurück. Niemand hat ihm geglaubt. Hass ist ein offenes Tor.' },
    { tag: 'lore', text: 'Der Bunker unter dem Lager ist älter als das Lager selbst. Beton vergisst nicht, was man in ihm verbirgt.' },
  ],
  repeat: { who: 'Der Eremit', text: 'Geh mit Allah. Und komm zurück, wenn dir die Dunkelheit zu nahe kommt.' },
};

/* ---------------------------------------------------------------------
   15. HUD-, MENÜ- und STEUERUNGSTEXTE
   --------------------------------------------------------------------- */
const UI = {
  menu: { newGame: 'Neues Spiel', load: 'Spielstand laden', save: 'Speichern', del: 'Löschen', overwrite: 'Überschreiben', empty: 'leer', back: 'Zurück', resume: 'Weiterspielen', toTitle: 'Zum Hauptmenü', info: 'Info', balance: 'Balance-Test' },
  keys: { move: 'WASD / Pfeile (auch diagonal)', sprint: 'Umschalt halten = sprinten', act: 'E / Leertaste / Enter', menu: 'M = Menü', pause: 'Esc = Pause', info: 'I = Info', hotbar: '1–5 = Hotbar', torch: 'F = Fackel an/aus' },
};

G.DATA = Object.freeze({ META, SAVE, RULES, NAP, TIME, CHARS, CHAR_IDS, ENEMIES, ENEMY_SCALE, FLEE, POSSESSED_LOOK, SPAWN_RULES, SPAWN_POOLS, LEVEL_CURVE,
  ITEMS, HOTBAR, RECIPES, KITCHEN, FORGE, SHOP_MOMO, BLACK_MARKET, TRUST, FISHING, ECON, INTERIOR_SCALE, interiorSize, WORLD, SAFE_ZONES, BUILDINGS, TENTS,
  DARKNESS, DUNGEONS, PAL, NPCS, CAMP_ROLES, ROLE_PREF_BONUS, QUESTS, SPECIAL_ORDER, DUNGEON_ORDER, SPECIAL_INTRO, STORY, AYAT, DAY_EVENTS, DIALOG, HERMIT, UI });
})(typeof window !== 'undefined' ? window : globalThis);
