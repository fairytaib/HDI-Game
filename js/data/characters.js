/* =====================================================================
   js/data/characters.js — DIE FÜNF BETREUER · V9.6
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
  ruhullah: { name: 'Ruhullah', role: 'Tank', line: 'Frontline', row: 'front', crit: 0.05, dmgType: 'phy', aggro: 3, campRole: 'wache',
    base: { hp: 64, atk: 8, def: 10, spd: 6, spi: 3 }, grow: { hp: 9, atk: 1.6, def: 2, spd: 0.6, spi: 0.5 },
    colors: { skin: '#b97a4c', hair: '#1a1a1a', shirt: '#2E6F40', pants: '#1D472A', accent: '#438D58' },
    weapons: ['Holzschild', 'Eisenbeschlagener Schild', 'Stahl-Großschild'],
    armors: ['Gepolsterte Waldweste', 'Eisenverstärkte Schutzjacke', 'Schwerer Stahl-Brustpanzer'],
    armorFocus: 'Höchste Verteidigung + viele Lebenspunkte',
    special: { id: 'guard', name: 'Schildwall & Spott', desc: '3 Runden Spott: Gegner greifen fast nur ihn an. 2 Runden Schildwall: −50 % Schaden. Verteidigen gibt 1 Runde Spott.' } },
  bilal: { name: 'Bilal', role: 'Assassine', line: 'Agiler Nahkampf', row: 'front', crit: 0.25, dmgType: 'phy', aggro: 2, campRole: 'erkunden',
    base: { hp: 40, atk: 10, def: 4, spd: 14, spi: 2 }, grow: { hp: 5, atk: 2.2, def: 1, spd: 1.2, spi: 0.4 },
    colors: { skin: '#8a5a3a', hair: '#111', shirt: '#2B547E', pants: '#1B3654', accent: '#4676A6' },
    weapons: ['Klopapierrolle', 'Bandagierte Fäuste', 'Boxhandschuhe & Schienbeinschoner'],
    armors: ['Leichter Trainingsanzug', 'Verstärkte Sprinter-Weste', 'Schattenläufer-Kompressionsrüstung'],
    armorFocus: 'Leichte Verteidigung + Geschwindigkeit',
    special: { id: 'combo', name: 'Blitzkombo', desc: '3 Schläge à 65 % auf ein Ziel, 50 % Krit-Chance je Schlag.' } },
  sophjan: { name: 'Sophjan', role: 'Magier', line: 'Backline', row: 'back', crit: 0.05, dmgType: 'spi', aggro: 1.5, campRole: 'wache',
    base: { hp: 36, atk: 5, def: 4, spd: 9, spi: 11 }, grow: { hp: 5, atk: 0.8, def: 1, spd: 0.8, spi: 2.2 },
    colors: { skin: '#d9a06e', hair: '#3a2614', shirt: '#5B3E7A', pants: '#38244D', accent: '#7A56A1' },
    weapons: ['Stift', 'Notizbuch der Bittgebete', 'Gebundenes Buch des Wissens'],
    armors: ['Schlichter Baumwoll-Umhang', 'Bestickter Gelehrtenmantel', 'Gesegneter Schutzmantel des Wissens'],
    armorFocus: 'Verteidigung + Geisteskraft',
    special: { id: 'recite', name: 'Rezitation', desc: 'Geistiger Schaden (120 %) an allen; Besessene 2 Runden geschwächt (−25 % ATK).' } },
  shams: { name: 'Shams', role: 'Unterstützer', line: 'Backline', row: 'back', crit: 0.05, dmgType: 'phy', aggro: 1.5, campRole: 'kochen',
    base: { hp: 44, atk: 6, def: 6, spd: 10, spi: 9 }, grow: { hp: 6, atk: 1, def: 1.4, spd: 0.9, spi: 2 },
    colors: { skin: '#c48a60', hair: '#4a2a14', shirt: '#262930', pants: '#14161A', accent: '#454A54' },
    weapons: ['Löffel', 'Schwere Schöpfkelle', 'Gusspfanne & Kelle'],
    armors: ['Feste Küchenschürze', 'Gepolsterte Sanitäter-Weste', 'Verstärkte Feldkoch-Rüstung'],
    armorFocus: 'Ausgewogene Verteidigung + Lebenspunkte + Geisteskraft',
    special: { id: 'feast', name: 'Festmahl', desc: 'Heilt alle (12 % max. HP + GEI), +20 % ATK für 2 Runden.' } },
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
const BADGES = { ruhullah: 'R', bilal: 'B', sophjan: 'SM', shams: 'S', souleimen: 'SH' };
for (const id in BADGES) CHARS[id].badge = BADGES[id];

Object.assign(D, { CHARS, CHAR_IDS, ARMOR_TABLE, CAMP_ROLES, ROLE_LINES, ROLE_PREF_BONUS: 1.5 });
D.equip = { getArmorName, getArmorStats, getWeaponName, getWeaponPower, createMemberInstance };
})(typeof window !== 'undefined' ? window : globalThis);
