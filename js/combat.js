/* =====================================================================
   js/combat.js — RUNDENKAMPF · V6 (ohne DOM; auch von der Node-Simulation genutzt)
   Reihenfolge strikt nach SPD, 60-Energie-Spezialfähigkeiten, Verteidigen lädt
   mehr Energie, Gegenstände, Flucht nach Stufenabstand. Alle Werte aus DATA.

   API (window.WL.combat)
     stats(m) · newMember(id) · weaponPow(m) · weaponName(m) · xpNext(lvl) · gainXp(m, xp)
     upgradeCost(m) · mkEnemy(key, lvl) · heal(u, n) · useItem(name, target, opt) → Text
     Battle(members, enemies, opt)  b.next() → {type:'input'|'enemy'|'end'} · b.act(u, cmd, arg) · b.finish()
     autoCommand(b, u, opt) · runAuto(b, opt) · setRng(fn) · seeded(seed)
   opt: { inv, enMin, recited, noFlee, enBonus, onBuff(kind), allyHelp:{round,members,text} }
   ===================================================================== */
(function (G) {
'use strict';
const D = G.DATA, R = D.RULES, C = D.CHARS;
G.WL = G.WL || {};

let rng = Math.random;
const setRng = (fn) => { rng = fn; };
function seeded(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* ---------- Gruppe ---------- */
function weaponPow(m) { return R.TIER_POW[m.tier] * (1 + R.WEAPON_LVL_STEP * (m.wlvl - 1)); }
function weaponName(m) { return C[m.id].weapons[m.tier] + ' Lv' + m.wlvl; }
function stats(m) { const c = C[m.id], L = m.lvl - 1, s = {}; for (const k in c.base) s[k] = Math.round(c.base[k] + c.grow[k] * L); s.wpn = weaponPow(m); return s; }
function newMember(id) { const m = { id, lvl: 1, xp: 0, tier: 0, wlvl: 1, hp: 0, en: R.EN_MAX }; m.hp = stats(m).hp; return m; }
function xpNext(lvl) { return Math.round(R.XP_CURVE.base * Math.pow(lvl, R.XP_CURVE.exp)); }
function gainXp(m, xp) {
  const msgs = []; if (m.lvl >= R.MAX_LVL) return msgs; m.xp += xp;
  while (m.lvl < R.MAX_LVL && m.xp >= xpNext(m.lvl)) { m.xp -= xpNext(m.lvl); const b = stats(m).hp; m.lvl++; m.hp += stats(m).hp - b; msgs.push(`${C[m.id].name} erreicht Level ${m.lvl}!`); }
  return msgs;
}
function upgradeCost(m) { // Schmiede: Stufe (Geld) bzw. ab Lv5 neue Waffe (Geld + Altmetall)
  if (m.wlvl < R.MAX_WLVL) return { kind: 'level', money: 25 * m.wlvl * (m.tier + 1), mat: 0 };
  if (m.tier < R.TIER_POW.length - 1) return { kind: 'tier', money: 60 * (m.tier + 1), mat: m.tier + 1 };
  return null;
}

/* ---------- Gegner ---------- */
function mkEnemy(key, lvl) {
  const b = D.ENEMIES[key], K = D.ENEMY_SCALE, L = lvl - 1, hp = Math.round(b.hp * (1 + K.hpPerLvl * L));
  return { side: 'e', key, name: b.name, lvl, maxhp: hp, hp, atk: b.atk * (1 + K.atkPerLvl * L), def: b.def * (1 + K.defPerLvl * L), spd: b.spd + K.spdPerLvl * L,
    spi: 0, wpn: 0, crit: 0.05, possessed: true, boss: !!b.boss, invisible: !!b.invisible, status: {}, turns: 0, defending: false, sprite: b.sprite, spec: b.spec };
}

/* ---------- Gegenstände (deklarativ aus DATA.ITEMS) ---------- */
function heal(u, n) { if (u.hp <= 0) return `${u.name} ist K.O.`; const b = u.hp; u.hp = Math.min(u.maxhp, u.hp + n); return `${u.name} +${u.hp - b} HP`; }
function applyTo(u, it) {
  if (u.hp <= 0) return `${u.name} ist K.O.`; const p = [];
  if (it.heal) { const b = u.hp; u.hp = Math.min(u.maxhp, u.hp + it.heal); p.push(`+${u.hp - b} HP`); }
  if (it.en) { const b = u.en; u.en = Math.min(R.EN_MAX, u.en + it.en); p.push(`+${u.en - b} Energie`); }
  return `${u.name} ${p.join(', ') || 'ist gestärkt'}`;
}
/* Außerhalb des Kampfes: Ziele sind Gruppenmitglieder (m), maxhp über stats() */
function useItem(name, targets) {
  const it = D.ITEMS[name]; const lines = [];
  for (const m of targets) { const u = { name: C[m.id].name, hp: m.hp, en: m.en, maxhp: stats(m).hp }; lines.push(applyTo(u, it)); m.hp = u.hp; m.en = u.en; }
  return lines;
}

/* =====================================================================
   BATTLE
   ===================================================================== */
function unitOf(m, en) {
  const s = stats(m), c = C[m.id];
  return { side: 'p', m, id: m.id, name: c.name, maxhp: s.hp, hp: Math.max(0, Math.min(m.hp, s.hp)), en, atk: s.atk, def: s.def, spd: s.spd, spi: s.spi, wpn: s.wpn,
    crit: c.crit + (c.crit > 0.2 ? 0.005 * (m.lvl - 1) : 0), dmgType: c.dmgType, aggro: c.aggro, special: c.special.id, status: {}, defending: false, specials: 0, dealt: 0 };
}
class Battle {
  constructor(members, enemies, opt = {}) {
    this.opt = opt; this.inv = opt.inv || {}; this.round = 0; this.queue = []; this.log = []; this.over = null;
    this.units = members.map((m) => unitOf(m, Math.max(m.en, opt.enMin ?? R.EN_START_BATTLE_MIN)));
    this.enemies = enemies; this.allyHelp = opt.allyHelp || null;
  }
  alive(side) { return (side === 'p' ? this.units : this.enemies).filter((u) => u.hp > 0); }
  say(t) { this.log.push(t); }
  startRound() {
    this.round++;
    if (this.allyHelp && this.round === this.allyHelp.round) {
      for (const m of this.allyHelp.members) this.units.push(unitOf(m, 60));
      this.say(this.allyHelp.text); this.allyHelp.done = true; this.allyHelp = null;
    }
    for (const u of [...this.units, ...this.enemies]) for (const k in u.status) if (--u.status[k] <= 0) delete u.status[k];
    this.queue = [...this.alive('p'), ...this.alive('e')].sort((a, b) => b.spd - a.spd || (a.side === 'p' ? -1 : 1));
  }
  check() {
    if (this.over) return this.over;
    if (!this.alive('e').length) return (this.over = { win: true });
    if (!this.alive('p').length && !(this.allyHelp && !this.allyHelp.done)) return (this.over = { win: false });
    return null;
  }
  next() {
    for (let g = 0; g < 500; g++) {
      if (this.check()) return { type: 'end', win: this.over.win, fled: !!this.over.fled };
      if (!this.queue.length) this.startRound();
      const u = this.queue.shift(); if (!u || u.hp <= 0) continue;
      this.cur = u; u.defending = false;
      if (u.side === 'e') { this.enemyAct(u); return { type: 'enemy', unit: u }; }
      return { type: 'input', unit: u };
    }
    return { type: 'end', win: false };
  }
  dmg(a, t, mult, type) {
    if (t.invisible && a.side === 'p') { this.say(`${a.name} schlägt ins Leere — da ist nichts zu sehen!`); return 0; }
    let pow, dv = t.def;
    if (type === 'spi') { pow = (a.spi + a.wpn) * mult; dv *= 0.5; if (t.possessed) pow *= 1.15; } else pow = (a.atk + a.wpn) * mult;
    if (a.status.weak) pow *= 0.75;
    if (a.status.feast) pow *= 1.2;
    if (a.status.pump) pow *= a.pumpMult || 1.3;
    if (a.side === 'e' && this.opt.recited) pow *= R.RECITE_MULT;
    let d = pow * R.DEF_K / (R.DEF_K + dv) * (0.9 + rng() * 0.2), crit = false;
    if (rng() < (a.critOverride ?? a.crit)) { d *= a.side === 'p' && a.id === 'bilal' ? 1.75 : 1.5; crit = true; }
    if (t.defending) d *= R.DEFEND_MULT;
    if (t.status.guard) d *= 0.65;
    d = Math.max(1, Math.round(d)); t.hp = Math.max(0, t.hp - d); if (a.side === 'p') a.dealt += d;
    this.say(`${a.name} → ${t.name}: ${d}${crit ? ' KRITISCH!' : ''}${t.hp <= 0 ? ' — besiegt!' : ''}`);
    return d;
  }
  regen(u, defended) { u.en = Math.min(R.EN_MAX, u.en + (defended ? R.EN_REGEN_DEFEND : R.EN_REGEN) + (this.opt.enBonus || 0)); }
  fleeChance() {
    const F = D.FLEE, ps = this.alive('p'), es = this.alive('e'); if (!ps.length || !es.length) return 0;
    const avg = ps.reduce((s, u) => s + u.m.lvl, 0) / ps.length, danger = Math.max(...es.map((e) => e.lvl + (F.danger[e.key] || 0)));
    let c = Math.min(F.max, Math.max(F.min, F.base + (avg - danger) * F.perLevel));
    if (Math.max(...ps.map((u) => u.spd)) > Math.max(...es.map((e) => e.spd))) c += F.speedBonus;
    return Math.min(F.max, c);
  }
  pickEnemy(i) { const e = this.enemies[i]; return e && e.hp > 0 ? e : this.alive('e')[0]; }
  canAttack(u) { return u.en >= (R.ATTACK_COST || 0); }
  act(u, cmd, arg) {
    const sp = C[u.id].special;
    if (cmd === 'attack') { if (!this.canAttack(u)) return false; u.en -= R.ATTACK_COST || 0; this.dmg(u, this.pickEnemy(arg), 1, u.dmgType); this.regen(u); }
    else if (cmd === 'flee') {
      if (this.opt.noFlee) return false;
      const c = this.fleeChance();
      if (rng() < c) { this.say(`${u.name} führt die Gruppe zur Flucht — entkommen! (${Math.round(c * 100)} %)`); this.over = { win: false, fled: true }; }
      else { this.say(`Flucht misslungen! (${Math.round(c * 100)} %) Die Gegner setzen nach.`); this.regen(u); }
    } else if (cmd === 'defend') { u.defending = true; this.say(`${u.name} verteidigt sich.`); this.regen(u, true); }
    else if (cmd === 'item') {
      const it = D.ITEMS[arg.name]; if (!it || !it.battle || !(this.inv[arg.name] > 0)) return false;
      this.inv[arg.name]--; if (!this.inv[arg.name]) delete this.inv[arg.name];
      if (it.party) { this.say(`${u.name} teilt ${arg.name} aus.`); this.alive('p').forEach((p) => this.say(applyTo(p, it))); }
      else { const t = this.units[arg.target] && this.units[arg.target].hp > 0 ? this.units[arg.target] : u; this.say(`${u.name} nutzt ${arg.name}: ` + applyTo(t, it)); }
      if (it.battleBuff) { this.alive('p').forEach((p) => { p.status.pump = it.battleBuff.rounds + 1; p.pumpMult = it.battleBuff.atk; }); this.say(`Die Gruppe ist aufgeputscht: +${Math.round((it.battleBuff.atk - 1) * 100)} % Angriff!`); }
      if (it.buff) { const B = R.BUFF[it.buff]; this.opt.enBonus = Math.max(this.opt.enBonus || 0, B.combat); this.opt.onBuff && this.opt.onBuff(it.buff); this.say(`${B.name}: Energie-Regeneration verstärkt (30 Min.)!`); }
      this.regen(u);
    } else if (cmd === 'special') {
      if (u.en < R.SPECIAL_COST) return false;
      u.en -= R.SPECIAL_COST; u.specials++; this.say(`★ ${u.name}: ${sp.name}!`);
      if (sp.id === 'guard') { u.status.guard = 3; u.status.taunt = 3; this.dmg(u, this.pickEnemy(arg), 0.8, 'phy'); }
      else if (sp.id === 'whirl') this.alive('e').forEach((e) => this.dmg(u, e, 1.1, 'phy'));
      else if (sp.id === 'combo') { const t = this.pickEnemy(arg); u.critOverride = 0.5; for (let i = 0; i < 3 && t.hp > 0; i++) this.dmg(u, t, 0.65, 'phy'); delete u.critOverride; }
      else if (sp.id === 'recite') this.alive('e').forEach((e) => { this.dmg(u, e, 1.2, 'spi'); if (e.possessed && e.hp > 0) e.status.weak = 3; });
      else if (sp.id === 'feast') this.alive('p').forEach((p) => { this.say(heal(p, Math.round(p.maxhp * 0.12 + u.spi))); p.status.feast = 3; });
      this.regen(u);
    }
    return true;
  }
  enemyAct(e) {
    e.turns++; const ps = this.alive('p'); if (!ps.length) return;
    const taunt = ps.find((p) => p.status.taunt);
    const pick = () => { if (taunt) return taunt; let r = rng() * ps.reduce((s, p) => s + p.aggro, 0); for (const p of ps) { r -= p.aggro; if (r <= 0) return p; } return ps[0]; };
    if (e.spec === 'jinn') {
      if (e.turns === 1) { const t = pick(), d = Math.round(t.maxhp * 0.35); t.hp = Math.max(1, t.hp - d); this.say(`Eiskalte Krallen aus dem Nichts! ${t.name} verliert ${d} HP.`); }
      else { ps.forEach((p) => (p.hp = 0)); this.say('Eine ominöse Gestalt hat dich K.O. geschlagen.'); }
      return;
    }
    const special = e.boss ? e.turns % 2 === 0 : e.turns % 3 === 0;
    if (!special) return void this.dmg(e, pick(), 1, 'phy');
    if (e.spec === 'frenzy') { this.say(`${e.name} rast vor Jinn-Wut!`); this.dmg(e, pick(), 1.5, 'phy'); }
    else if (e.spec === 'drain') { const t = pick(); this.say(`${e.name} flüstert fremde Worte …`); this.dmg(e, t, 1, 'phy'); t.en = Math.max(0, t.en - 25); this.say(`${t.name} verliert 25 Energie.`); }
    else if (e.spec === 'maul') { this.say(`${e.name} schlägt wild um sich!`); ps.forEach((p) => this.dmg(e, p, 0.75, 'phy')); }
    else if (e.spec === 'boss') {
      if (e.turns % 4 === 2) { this.say('Tarek ruft die Jinn — Schatten fluten den Bunker und zerreißen jeden Schutzwall!'); ps.forEach((p) => { delete p.status.taunt; delete p.status.guard; this.dmg(e, p, 0.9, 'phy'); }); }
      else { this.say('Tarek: „Ihr hättet damals zuhören sollen!“'); this.dmg(e, pick(), 1.8, 'phy'); }
    }
  }
  finish(bench) { // bench: Mitglieder außerhalb der Gruppe (bekommen BENCH_XP)
    for (const u of this.units) { u.m.hp = u.hp; u.m.en = u.en; }
    if (!this.over || !this.over.win) return { xp: 0, money: 0, drops: [], msgs: [] };
    const K = D.ENEMY_SCALE; let xp = 0, money = 0; const drops = [];
    for (const e of this.enemies) { const b = D.ENEMIES[e.key]; xp += Math.round(b.xp * (1 + K.xpPerLvl * (e.lvl - 1))); money += Math.round(b.money * (1 + K.moneyPerLvl * (e.lvl - 1)));
      for (const [it, p] of b.drops) if (rng() < p) drops.push(it); }
    const msgs = [];
    for (const u of this.units) { if (u.m.hp <= 0) u.m.hp = 1; msgs.push(...gainXp(u.m, xp)); }
    for (const m of bench || []) msgs.push(...gainXp(m, Math.round(xp * R.BENCH_XP)));
    return { xp, money, drops, msgs };
  }
}

/* ---------- Auto-Kampf (AUTO-Knopf und Simulation) ---------- */
function autoCommand(b, u, opt = {}) {
  const foes = b.alive('e'), allies = b.alive('p'), low = (x) => x.hp / x.maxhp, sp = u.special;
  const weakest = foes.reduce((a, c) => (c.hp < a.hp ? c : a)), ti = b.enemies.indexOf(sp === 'combo' ? weakest : foes[0]);
  if (opt.attackOnly) return ['attack', ti];
  const can = u.en >= R.SPECIAL_COST;
  if (opt.items) {
    const hurt = allies.filter((a) => low(a) < 0.3).sort((a, c) => low(a) - low(c))[0];
    if (hurt && (sp === 'feast' || !can)) for (const n of ['Kräutertee', 'Gegrillter Fisch', 'Gummibärchen', 'Studentenfutter', 'Datteln']) if (b.inv[n] > 0) return ['item', { name: n, target: b.units.indexOf(hurt) }];
  }
  if (!b.canAttack(u)) return ['defend'];
  if (sp === 'feast') return can && allies.some((a) => low(a) < 0.6) ? ['special'] : ['attack', ti];
  if (sp === 'guard') { if (can && !u.status.taunt && allies.some((a) => a !== u && low(a) < 0.85)) return ['special', ti]; if (low(u) < 0.25 && allies.length > 1) return ['defend']; return ['attack', ti]; }
  if (sp === 'whirl') return can && (foes.length > 1 || u.en >= 90) ? ['special', ti] : ['attack', ti];
  if (can) return ['special', ti];
  return ['attack', ti];
}
function runAuto(b, opt) { for (let g = 0; g < 2000; g++) { const s = b.next(); if (s.type === 'end') return s.win; if (s.type === 'input') { const [c, a] = autoCommand(b, s.unit, opt); b.act(s.unit, c, a); } } return false; }

G.WL.combat = { stats, newMember, weaponPow, weaponName, xpNext, gainXp, upgradeCost, mkEnemy, heal, applyTo, useItem, Battle, autoCommand, runAuto, setRng, seeded };
})(typeof window !== 'undefined' ? window : globalThis);

/* ---------- Balance-Simulation (Monte-Carlo mit der echten Kampf-Engine) ---------- */
(function (G) {
'use strict';
const C = G.WL.combat, D = G.DATA;
function party(ids, lvl, tier, wlvl, en) {
  return ids.map((id) => { const m = C.newMember(id); for (let i = 1; i < lvl; i++) { m.lvl++; } m.tier = tier; m.wlvl = wlvl; m.hp = C.stats(m).hp; m.en = en; return m; });
}
const SCENARIOS = [
  { id: 'L1-wolves',  label: 'Lv1 · T1 Lv1 vs 2 Wölfe Lv1',              lvl: 1, tier: 0, wlvl: 1, foes: [['wolf', 1], ['wolf', 1]] },
  { id: 'L1-mixed',   label: 'Lv1 · T1 Lv1 vs 2 Wölfe + Keiler Lv1',     lvl: 1, tier: 0, wlvl: 1, foes: [['wolf', 1], ['wolf', 1], ['boar', 1]] },
  { id: 'L1-human',   label: 'Lv1 · T1 Lv1 vs Besessener Mensch (solo)',  lvl: 1, tier: 0, wlvl: 1, foes: [['human', 1]] },
  { id: 'L1-bear',    label: 'Lv1 · T1 Lv1 vs Bär Lv1 (zu früh)',         lvl: 1, tier: 0, wlvl: 1, foes: [['bear', 1]] },
  { id: 'L5-w1',      label: 'Lv5 · T1 Lv1 (nie geschmiedet) vs Rudel Lv5', lvl: 5, tier: 0, wlvl: 1, foes: [['wolf', 5], ['wolf', 5], ['boar', 5]] },
  { id: 'L5-w5',      label: 'Lv5 · T1 Lv5 (voll geschmiedet) vs Rudel Lv5', lvl: 5, tier: 0, wlvl: 5, foes: [['wolf', 5], ['wolf', 5], ['boar', 5]] },
  { id: 'L5-t2',      label: 'Lv5 · T2 Lv1 (Höhlenfund) vs Rudel Lv5',     lvl: 5, tier: 1, wlvl: 1, foes: [['wolf', 5], ['wolf', 5], ['boar', 5]] },
  { id: 'L5-human',   label: 'Lv5 · T2 Lv1 vs Besessener Mensch Lv5 (solo)', lvl: 5, tier: 1, wlvl: 1, foes: [['human', 5]] },
  { id: 'L5-bear',    label: 'Lv5 · T2 Lv3 vs Bär Lv5 + Wolf Lv5',         lvl: 5, tier: 1, wlvl: 3, foes: [['bear', 5], ['wolf', 5]] },
  { id: 'L9-boss',    label: 'Lv9 · T3 Lv3 vs Tarek (Endboss)',            lvl: 9, tier: 2, wlvl: 3, foes: [['traitor', 1]] },
];
function simulate(sc, opt = {}) {
  const N = opt.n || 1000, ids = opt.ids || ['ruhullah', 'bilal', 'shams'];
  C.setRng(C.seeded(opt.seed || 12345));
  let wins = 0, rounds = 0, hpLeft = 0, specials = {}, dealt = {}, firstActor = {}, specialRoundSum = 0, specialRoundN = 0;
  for (let i = 0; i < N; i++) {
    const ps = party(ids, sc.lvl, sc.tier, sc.wlvl, opt.en ?? 50);
    const b = new C.Battle(ps, sc.foes.map(([k, l]) => C.mkEnemy(k, l)), { enMin: opt.enMin, recited: !sc.foes.some(([k]) => D.ENEMIES[k].boss), inv: opt.items ? { 'Kräutertee': 2, 'Datteln': 2 } : {} });
    let first = null, firstSpecial = null;
    for (let g = 0; g < 3000; g++) {
      const s = b.next(); if (s.type === 'end') break;
      if (!first) first = s.unit ? s.unit.name : null;
      if (s.type === 'input') { const [c, a] = C.autoCommand(b, s.unit, opt); if (c === 'special' && firstSpecial === null) firstSpecial = b.round; b.act(s.unit, c, a); }
    }
    if (b.over.win) wins++;
    rounds += b.round;
    hpLeft += b.units.reduce((s, u) => s + u.hp, 0) / b.units.reduce((s, u) => s + u.maxhp, 0);
    firstActor[first] = (firstActor[first] || 0) + 1;
    if (firstSpecial !== null) { specialRoundSum += firstSpecial; specialRoundN++; }
    for (const u of b.units) { specials[u.name] = (specials[u.name] || 0) + u.specials; dealt[u.name] = (dealt[u.name] || 0) + u.dealt; }
  }
  C.setRng(Math.random);
  const totalDealt = Object.values(dealt).reduce((a, b) => a + b, 0) || 1;
  const r = { label: sc.label, win: wins / N, rounds: rounds / N, hpLeft: hpLeft / N, firstSpecialRound: specialRoundN ? specialRoundSum / specialRoundN : null,
    specialsPerFight: {}, dmgShare: {}, firstActor: {} };
  for (const k in specials) { r.specialsPerFight[k] = +(specials[k] / N).toFixed(2); r.dmgShare[k] = Math.round(100 * dealt[k] / totalDealt) + '%'; }
  for (const k in firstActor) r.firstActor[k] = Math.round(100 * firstActor[k] / N) + '%';
  return r;
}
G.WL.sim = { SCENARIOS, simulate, party };
})(typeof window !== 'undefined' ? window : globalThis);
