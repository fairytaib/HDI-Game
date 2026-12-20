/* =====================================================================
   js/data/enemies.js — GEGNER · V9.6
   Nur echte Tiere und besessene Menschen. Sie sehen ganz normal aus — bis auf
   die tiefrot glühenden Augen (#8B0000). Besessene Menschen kommen immer allein
   (maxGroupSize 1) und sind dafür deutlich stärker. Dazu die Wächter der Dungeons.
   ===================================================================== */
(function (G) {
'use strict';
const D = G.CampRPG.data;

const ENEMIES = {
  wolf:    { name: 'Besessener Wolf',     hp: 46,  atk: 16, def: 4,  spd: 11, xp: 9,   money: 5,  sprite: 'wolf',  spec: 'frenzy', animal: true, maxGroupSize: 2, drops: [['Waldkräuter', 0.35], ['Kronkorken', 0.15]] },
  boar:    { name: 'Besessener Keiler',   hp: 64,  atk: 19, def: 7,  spd: 6,  xp: 12,  money: 7,  sprite: 'boar',  spec: 'frenzy', animal: true, maxGroupSize: 2, drops: [['Waldpilze', 0.35], ['Kronkorken', 0.15]] },
  human:   { name: 'Besessener Wanderer', hp: 165, atk: 30, def: 11, spd: 9,  xp: 30,  money: 32, sprite: 'human', spec: 'drain',  maxGroupSize: 1, solo: true, drops: [['Rohes Eisenerz', 0.25], ['Kronkorken', 0.4]] },
  bear:    { name: 'Besessener Bär',      hp: 140, atk: 28, def: 9,  spd: 4,  xp: 32,  money: 22, sprite: 'bear',  spec: 'maul',   animal: true, maxGroupSize: 1, drops: [['Rohes Eisenerz', 0.6], ['Wildhonig', 0.3]] },
  // Waldabschnitte 2–5: eigene, stärkere Besessene (gleiche Tiere, andere Färbung — die Augen bleiben tiefrot)
  mosswolf:  { name: 'Moos-Wolf',         hp: 54,  atk: 18, def: 5,  spd: 12, xp: 12, money: 7,  sprite: 'wolf', tint: '#4f7a3a', spec: 'frenzy', animal: true, maxGroupSize: 2, drops: [['Waldkräuter', 0.3], ['Kronkorken', 0.2]] },
  mossboar:  { name: 'Moos-Keiler',       hp: 74,  atk: 21, def: 8,  spd: 7,  xp: 15, money: 9,  sprite: 'boar', tint: '#5a7a2a', spec: 'frenzy', animal: true, maxGroupSize: 2, drops: [['Waldpilze', 0.3], ['Kronkorken', 0.2]] },
  fogwolf:   { name: 'Nebelwolf',         hp: 62,  atk: 21, def: 6,  spd: 13, xp: 15, money: 9,  sprite: 'wolf', tint: '#c8d2e4', spec: 'frenzy', animal: true, maxGroupSize: 2, drops: [['Kronkorken', 0.25]] },
  fogbear:   { name: 'Nebelbär',          hp: 150, atk: 29, def: 10, spd: 5,  xp: 34, money: 24, sprite: 'bear', tint: '#9aa4b8', spec: 'maul',   animal: true, maxGroupSize: 1, drops: [['Rohes Eisenerz', 0.5], ['Wildhonig', 0.3]] },
  duskwolf:  { name: 'Dämmerwolf',        hp: 70,  atk: 23, def: 7,  spd: 14, xp: 18, money: 11, sprite: 'wolf', tint: '#7a3a7a', spec: 'frenzy', animal: true, maxGroupSize: 2, drops: [['Kronkorken', 0.3]] },
  thornhog:  { name: 'Dornen-Keiler',     hp: 92,  atk: 26, def: 10, spd: 8,  xp: 20, money: 12, sprite: 'boar', tint: '#8a2a1a', spec: 'frenzy', animal: true, maxGroupSize: 2, drops: [['Dunkelstahl-Barren', 0.08], ['Kronkorken', 0.3]] },
  shadowwolf:{ name: 'Schattenwolf',      hp: 78,  atk: 26, def: 8,  spd: 15, xp: 22, money: 13, sprite: 'wolf', tint: '#24243a', spec: 'frenzy', animal: true, maxGroupSize: 2, drops: [['Kronkorken', 0.35]] },
  shadowbrute:{ name: 'Schatten-Bär',     hp: 170, atk: 33, def: 12, spd: 6,  xp: 40, money: 28, sprite: 'bear', tint: '#1a1a28', spec: 'maul',   animal: true, maxGroupSize: 1, drops: [['Dunkelstahl-Barren', 0.2], ['Kronkorken', 0.4]] },
  // Bosse am Grund der fünf Höhlen
  guardian:  { name: 'Der Höhlenwächter',  hp: 280, atk: 21, def: 12, spd: 7,  xp: 110, money: 60,  sprite: 'bear', spec: 'guardian', animal: true, boss: true, maxGroupSize: 1, drops: [['Rohes Eisenerz', 1]] },
  packlord:  { name: 'Der Rudelführer',    hp: 300, atk: 22, def: 12, spd: 12, xp: 140, money: 70,  sprite: 'wolf', tint: '#3a3a44', spec: 'guardian', animal: true, boss: true, maxGroupSize: 1, drops: [['Rohes Eisenerz', 1]] },
  fogwalker: { name: 'Der Nebelwanderer',  hp: 280, atk: 20, def: 13, spd: 10, xp: 170, money: 85,  sprite: 'human', spec: 'guardian', boss: true, solo: true, maxGroupSize: 1, drops: [['Dunkelstahl-Barren', 1]] },
  thornboar: { name: 'Der Dornenkeiler',   hp: 290, atk: 21, def: 14, spd: 9,  xp: 190, money: 95,  sprite: 'boar', tint: '#7a2a1a', spec: 'guardian', animal: true, boss: true, maxGroupSize: 1, drops: [['Dunkelstahl-Barren', 1]] },
  shadowbear:{ name: 'Der Schattenbär',    hp: 310, atk: 22, def: 15, spd: 8,  xp: 230, money: 110, sprite: 'bear', tint: '#14141e', spec: 'guardian', animal: true, boss: true, maxGroupSize: 1, drops: [['Dunkelstahl-Barren', 1]] },
  // Story
  jinn:    { name: '???',                 hp: 9999,atk: 0,  def: 99, spd: 99, xp: 0,   money: 0,  sprite: 'jinn',  spec: 'jinn',   invisible: true, maxGroupSize: 1, drops: [] },
  traitor: { name: 'Tarek, der Verräter', hp: 1500,atk: 58, def: 12, spd: 10, xp: 120, money: 0,  sprite: 'traitor', spec: 'boss', boss: true, maxGroupSize: 1, drops: [] },
};
const ENEMY_SCALE = { hpPerLvl: 0.2, atkPerLvl: 0.2, defPerLvl: 0.12, spdPerLvl: 0.6, xpPerLvl: 0.25, moneyPerLvl: 0.2 };
/* Flucht: 50 % ± 10 % je Level Unterschied, +10 %, wenn man schneller ist; Gefahrenaufschlag je Gegnertyp */
const FLEE = { base: 0.5, perLevel: 0.1, min: 0.1, max: 0.95, speedBonus: 0.1, danger: { human: 1, bear: 2, fogbear: 2, shadowbrute: 2, guardian: 9, packlord: 9, fogwalker: 9, thornboar: 9, shadowbear: 9, traitor: 9, jinn: 9 } };

const POSSESSED_LOOK = { eye: '#8B0000', eyeCore: '#660000', glint: '#FF0000', glow: 'rgba(139,0,0,.30)', twitchMs: 550, twitchPx: 1 };

const SPAWN_RULES = {
  maxAlivePerMap: { forest_1: 4, forest_2: 5, forest_3: 5, forest_4: 5, forest_5: 5, cave_1: 4, cave_2: 4, cave_3: 4, cave_4: 4, cave_5: 4 },
  patrolRadius: 3, aggroRadius: { day: 3, night: 5 }, chaseStepMs: { day: 340, night: 260 }, loseAggroAfter: 9,
  respawnMs: { day: 90000, night: 45000 }, nightSpawnChance: 0.9, daySpawnChance: 0.35, avoidZones: ['flowerglade'],
  fleeGraceMs: 4000, fleeVanishMs: 400, safeSpawnTiles: 6,        // nach erfolgreicher Flucht: Gegner verschwinden, 4 s Schonfrist, Neues erst ab 6 Feldern Abstand
};
/* base: Mindest-Level der Zone (Waldabschnitt 1 wächst mit den Tagen) · lvlOffset: Zuschlag je Höhlenebene */
const SPAWN_POOLS = {
  forest_edge: { base: 1, lvlOffset: 0, night: true,  day: false, pool: [['wolf', 4], ['boar', 3], ['human', 1]] },
  forest_mid:  { base: 1, lvlOffset: 0, night: true,  day: true,  pool: [['wolf', 3], ['boar', 3], ['human', 2]] },
  forest_deep: { base: 1, lvlOffset: 1, night: true,  day: true,  pool: [['wolf', 2], ['boar', 2], ['human', 2], ['bear', 1]] },
  f2: { base: 3, lvlOffset: 0, night: true, day: true, pool: [['mosswolf', 3], ['mossboar', 3], ['human', 1], ['bear', 1]] },
  f3: { base: 4, lvlOffset: 0, night: true, day: true, pool: [['fogwolf', 3], ['fogbear', 2], ['human', 2]] },
  f4: { base: 6, lvlOffset: 0, night: true, day: true, pool: [['duskwolf', 3], ['thornhog', 3], ['human', 2]] },
  f5: { base: 7, lvlOffset: 0, night: true, day: true, pool: [['shadowwolf', 3], ['shadowbrute', 2], ['human', 2]] },
};
[[1, [['wolf', 3], ['boar', 2], ['human', 2]], 2], [2, [['mosswolf', 3], ['mossboar', 2], ['human', 2]], 3], [3, [['fogwolf', 3], ['fogbear', 1], ['human', 2]], 4],
 [4, [['duskwolf', 3], ['thornhog', 2], ['human', 2]], 6], [5, [['shadowwolf', 3], ['shadowbrute', 1], ['human', 2]], 7]].forEach(([n, pool, base]) => {
  for (let d = 0; d < 3; d++) SPAWN_POOLS[`cave${n}_${d}`] = { base, lvlOffset: d, night: true, day: true, pool };
});
/* Tages-Level der Gegner im Waldabschnitt 1: clamp(1 + floor((Tag − offset) / 1.5), 1, 8); andere Zonen mindestens ihr base-Level */
const LEVEL_CURVE = { forest: { offset: 4 }, cave: { offset: 3 }, min: 1, max: 8, step: 1.5, cap: 12 };

Object.assign(D, { ENEMIES, ENEMY_SCALE, FLEE, POSSESSED_LOOK, SPAWN_RULES, SPAWN_POOLS, LEVEL_CURVE });
})(typeof window !== 'undefined' ? window : globalThis);
