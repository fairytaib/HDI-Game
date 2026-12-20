/* =====================================================================
   js/config.js — SOMMERZELTLAGER: SCHATTEN IM WALD · V10.3
   Legt den gemeinsamen Namensraum window.CampRPG an und enthält alle
   Grundkonstanten. Wird als erste Datei geladen; alle anderen Dateien
   hängen sich an CampRPG an (kein Bundler, kein Modul-System, läuft per file://).
   ===================================================================== */
(function (G) {
'use strict';
const CR = (G.CampRPG = G.CampRPG || {});
CR.data = CR.data || {};
CR.hooks = CR.hooks || {};

const CONFIG = {
  VERSION: '10.3',
  TITLE: 'Sommerzeltlager: Schatten im Wald',
  TILE_SIZE: 32,                      // Mindestgröße eines Feldes auf dem Bildschirm (CSS-Pixel)
  ART_TILE: 16,                       // Größe der Pixelkunst je Feld (wird skaliert)
  INTERIOR_SCALE: 1.8,                // Innenräume mindestens 1,8 × so groß wie außen
  MAX_DAYS: 14,
  MAX_PARTY_SIZE: 3,
  MAX_ENERGY: 100,
  SPECIAL_ENERGY_COST: 60,
  COMBAT_PASSIVE_ENERGY_REGEN: 10,
  COMBAT_DEFEND_ENERGY_REGEN: 28,
  OVERWORLD_WALK_ENERGY_REGEN: 2.5,   // pro gelaufenem Feld — im Stehen 0
  ITEM_PICKUP_ENERGY_COST: 0,         // Aufheben, Sammeln, Holz, Erz, Truhen, Geldbeutel: kostet nie Energie
  BUFF_DURATION_SECONDS: 1800,        // Pilzsuppe / Energydrink: 30 Minuten echte Spielzeit
  SAVE_STORAGE_KEY: 'sommerzeltlager-v8-',
  ADMIN_CODE: 'ABC',
};
CR.config = CONFIG;
CR.VERSION = CONFIG.VERSION;

const D = CR.data;
D.META = { title: CONFIG.TITLE, version: CONFIG.VERSION, days: CONFIG.MAX_DAYS };

/* Speicherplätze (3 + Auto) beim Speicher-Weisen und im Pause-Menü; ältere Stände werden übernommen */
D.SAVE = {
  prefix: CONFIG.SAVE_STORAGE_KEY,
  legacy: [
    { key: 'waldlager-v6-auto', name: 'Alter Auto-Speicherpunkt (V6)', v: 6 },
    { key: 'waldlager-v6-slot1', name: 'Alter Speicherplatz 1 (V6)', v: 6 },
    { key: 'waldlager-v6-slot2', name: 'Alter Speicherplatz 2 (V6)', v: 6 },
    { key: 'waldlager-v6-slot3', name: 'Alter Speicherplatz 3 (V6)', v: 6 },
    { key: 'waldlager-14-naechte-v1', name: 'Alter Spielstand (V5)', v: 5 },
  ],
  slots: [
    { id: 'auto', name: 'Auto-Speicherpunkt', auto: true },
    { id: 'slot1', name: 'Speicherplatz 1' },
    { id: 'slot2', name: 'Speicherplatz 2' },
    { id: 'slot3', name: 'Speicherplatz 3' },
  ],
};

/* Kampf- und Fortschrittsregeln (rundenbasiert) */
D.RULES = {
  EN_MAX: CONFIG.MAX_ENERGY, SPECIAL_COST: CONFIG.SPECIAL_ENERGY_COST, ATTACK_COST: 0,  // Balance-Test V6: Angriffe bleiben kostenlos
  EN_REGEN: CONFIG.COMBAT_PASSIVE_ENERGY_REGEN, EN_REGEN_DEFEND: CONFIG.COMBAT_DEFEND_ENERGY_REGEN, EN_START_BATTLE_MIN: 30,
  WALK_REGEN: CONFIG.OVERWORLD_WALK_ENERGY_REGEN,
  SPRINT_COST: 1, SPRINT_SPEED: 1.7,
  GATHER_COST: CONFIG.ITEM_PICKUP_ENERGY_COST,
  BUFF_MS: CONFIG.BUFF_DURATION_SECONDS * 1000,
  BUFF: { soup: { walk: 3, combat: 5, name: 'Pilzsuppe' }, drink: { walk: 4, combat: 10, name: 'Energydrink' } },
  DEF_K: 25, DEFEND_MULT: 0.5, RECITE_MULT: 0.85,
  SHIELD_MULT: 0.5,                   // Schildwall: −50 % Schaden
  TAUNT_LOCK: { default: 0.95, animal: 1.0, soft: 0.75 }, // Gegner zielen so oft auf den Spötter (soft = Verteidigen)
  WEAPON_LVL_STEP: 0.15, TIER_POW: [5, 10, 16],  // Waffenkraft je Material-Stufe 1–3
  ARMOR_LVL_STEP: 0.15,
  MAX_PARTY: CONFIG.MAX_PARTY_SIZE, MAX_TIER: 3, MAX_ULVL: 5, MAX_LVL: 20, CARRY: 9,
  XP_CURVE: { base: 18, exp: 1.6 }, BENCH_XP: 0.5,
};
D.NAP = { en: 0.40, hp: 0.25, cooldownMs: 3 * 60 * 1000, text: 'Kurzes Nickerchen (Nap)' };

/* Zeit: 1 echte Sekunde = 1 Spielminute; ein neuer Lagertag beginnt um 06:00 */
D.TIME = {
  minutesPerSecond: 1, start: 7 * 60, dayStart: 6 * 60, nightStart: 20 * 60, wakeUp: 6 * 60 + 30,
  restUntilEvening: 20 * 60, dusk: 19 * 60, dawn: 5 * 60 + 30,
  frozenDuring: ['flee', 'running', 'outside1', 'ko', 'inside', 'chosen', 'gather', 'cook', 'clearing'],
};
D.DARKNESS = {
  noTorchRadius: 10, flicker: { amp: 6, speedMs: 90 },
  ambient: { cave: [0.72, 0.88, 0.95], caveStep: 0.008, bunker: 0.9, forestNight: 0.8, campNight: 0.58, interiorNight: 0.25 },
  noLightRadius: [24, 15, 10],        // ohne Licht: Sichtkreis je Höhlenebene (Kartenpixel)
  zoneDay: { forest: 0, birch: 0, fir: 0.18, redwood: 0.28, cedar: 0.4 },   // Tages-Grundstimmung der Waldabschnitte (Nebel, Dämmerung, Schatten)
  zoneTint: { fir: '200,210,225', redwood: '60,20,60', cedar: '8,8,20' },
};
D.INTERIOR_SCALE = CONFIG.INTERIOR_SCALE;
D.interiorSize = (w, h) => ({ w: Math.max(5, Math.round(w * CONFIG.INTERIOR_SCALE)), h: Math.max(4, Math.round(h * CONFIG.INTERIOR_SCALE)) });

D.UI = {
  menu: { newGame: 'Neues Spiel', load: 'Spielstand laden', save: 'Speichern', del: 'Löschen', overwrite: 'Überschreiben', empty: 'leer', back: 'Zurück' },
  keys: { move: 'WASD / Pfeile (auch diagonal)', sprint: 'Umschalt = sprinten', act: 'E / Leertaste / Enter', party: 'P = Gruppe & Inventar', torch: 'T = Licht (Kerze … LED)',
    demo: 'B = Balance-Demo', esc: 'Esc = schließen / Pause', info: 'I = Info', hotbar: '1–5 = Hotbar', auto: 'Q = Auto-Kampf' },
};
if (typeof console !== 'undefined') console.info(`${CONFIG.TITLE} · V${CONFIG.VERSION}`);
})(typeof window !== 'undefined' ? window : globalThis);
