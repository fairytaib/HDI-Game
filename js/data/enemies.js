/* =====================================================================
   js/data/enemies.js — GEGNER · V8.6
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
  // Dungeon-Wächter
  guardian:{ name: 'Der Höhlenwächter',   hp: 280, atk: 21, def: 12, spd: 7,  xp: 110, money: 60, sprite: 'bear',  spec: 'guardian', animal: true, boss: true, maxGroupSize: 1, drops: [['Rohes Eisenerz', 1]] },
  rootboar:{ name: 'Der Wurzelkeiler',    hp: 330, atk: 23, def: 13, spd: 9,  xp: 150, money: 80, sprite: 'boar',  spec: 'guardian', animal: true, boss: true, maxGroupSize: 1, drops: [['Dunkelstahl-Barren', 1]] },
  // Story
  jinn:    { name: '???',                 hp: 9999,atk: 0,  def: 99, spd: 99, xp: 0,   money: 0,  sprite: 'jinn',  spec: 'jinn',   invisible: true, maxGroupSize: 1, drops: [] },
  traitor: { name: 'Tarek, der Verräter', hp: 1500,atk: 58, def: 12, spd: 10, xp: 120, money: 0,  sprite: 'traitor', spec: 'boss', boss: true, maxGroupSize: 1, drops: [] },
};
const ENEMY_SCALE = { hpPerLvl: 0.2, atkPerLvl: 0.2, defPerLvl: 0.12, spdPerLvl: 0.6, xpPerLvl: 0.25, moneyPerLvl: 0.2 };
/* Flucht: 50 % ± 10 % je Level Unterschied, +10 %, wenn man schneller ist; Gefahrenaufschlag je Gegnertyp */
const FLEE = { base: 0.5, perLevel: 0.1, min: 0.1, max: 0.95, speedBonus: 0.1, danger: { human: 1, bear: 2, guardian: 9, rootboar: 9, traitor: 9, jinn: 9 } };

const POSSESSED_LOOK = { eye: '#8B0000', eyeCore: '#660000', glint: '#FF0000', glow: 'rgba(139,0,0,.30)', twitchMs: 550, twitchPx: 1 };

const SPAWN_RULES = {
  maxAlivePerMap: { forest_1: 4, forest_2: 5, cave_1: 6, tree: 5 },
  patrolRadius: 3, aggroRadius: { day: 3, night: 5 }, chaseStepMs: { day: 340, night: 260 }, loseAggroAfter: 9,
  respawnMs: { day: 90000, night: 45000 }, nightSpawnChance: 0.9, daySpawnChance: 0.35, avoidZones: ['flowerglade'],
};
const SPAWN_POOLS = {
  forest_edge: { lvlOffset: 0, night: true,  day: false, pool: [['wolf', 4], ['boar', 3], ['human', 1]] },
  forest_mid:  { lvlOffset: 0, night: true,  day: true,  pool: [['wolf', 3], ['boar', 3], ['human', 2]] },
  forest_deep: { lvlOffset: 1, night: true,  day: true,  pool: [['wolf', 2], ['boar', 2], ['human', 2], ['bear', 2]] },
  cave_1:      { lvlOffset: 0, night: true,  day: true,  pool: [['human', 2], ['wolf', 3], ['boar', 2]] },
  cave_2:      { lvlOffset: 1, night: true,  day: true,  pool: [['human', 3], ['boar', 2], ['bear', 1]] },
  cave_3:      { lvlOffset: 2, night: true,  day: true,  pool: [['human', 3], ['bear', 2]] },
  tree:        { lvlOffset: 2, night: true,  day: true,  pool: [['wolf', 2], ['boar', 3], ['human', 2], ['bear', 1]] },
};
/* Tages-Level der Gegner: clamp(1 + floor((Tag − offset) / 1.5), 1, 8) */
const LEVEL_CURVE = { forest: { offset: 4 }, cave: { offset: 3 }, min: 1, max: 8, step: 1.5 };

Object.assign(D, { ENEMIES, ENEMY_SCALE, FLEE, POSSESSED_LOOK, SPAWN_RULES, SPAWN_POOLS, LEVEL_CURVE });
})(typeof window !== 'undefined' ? window : globalThis);
