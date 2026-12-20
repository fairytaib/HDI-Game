/* =====================================================================
   js/systems/combat.js — RUNDENKAMPF · V10.3 (ohne DOM; auch für Simulation und Balance-Demo)
   Reihenfolge strikt nach SPD · +10 Energie pro Zug, +28 beim Verteidigen · Spezial ab 60 Energie
   Rüstung wirkt auf Verteidigung, Lebenspunkte, Geschwindigkeit und Geisteskraft.
   Rs „Schildwall & Spott“: 3 Runden Spott (Gegner zielen zu 95 %, Tiere zu 100 % auf ihn),
   2 Runden Schildwall (−50 % Schaden). Verteidigen gibt ihm 1 Runde leichten Spott.
   Jede Aktion legt Effekte in b.fx ab ({ u, text, kind }) — die Oberfläche zeigt daraus die schwebenden Zahlen.

   API (CampRPG.combat)
     stats(m) · newMember(id) · weaponName(m) · armorName(m) · xpNext(lvl) · gainXp(m, xp) · upgradeCost(m, track)
     mkEnemy(key, lvl) · applyTo(u, item) · useItem(name, members)
     Battle(members, enemies, opt) → b.next() · b.act(u, cmd, arg) · b.finish(bench) · b.fleeChance() · b.fx
     autoCommand(b, u, opt) · runAuto(b, opt) · setRng(fn) · seeded(seed)
   opt: { inv, enMin, recited, noFlee, enBonus, onBuff(kind), allyHelp, invincible, infEnergy, instantWin, fleeAlways }
   invincible: die Gruppe erhält 0 Schaden · instantWin: der Kampf ist sofort gewonnen · fleeAlways: Flucht gelingt immer (nicht bei Bossen)
   ===================================================================== */
(function (G) {
'use strict';
const CR = G.CampRPG, D = CR.data, R = D.RULES, C = D.CHARS, EQ = D.equip;

let rng = Math.random;
const setRng = (fn) => { rng = fn; };
function seeded(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/* ---------- Gruppe & Ausrüstung ---------- */
function stats(m) {
  const c = C[m.id], L = m.lvl - 1, s = {}; for (const k in c.base) s[k] = Math.round(c.base[k] + c.grow[k] * L);
  const a = EQ.getArmorStats(m); s.def += a.defBonus; s.hp += a.hpBonus; s.spd += a.spdBonus; s.spi += a.spiritBonus;
  s.wpn = EQ.getWeaponPower(m); s.armor = a; return s;
}
function newMember(id) { const m = EQ.createMemberInstance(id); m.hp = stats(m).hp; return m; }
const weaponName = (m) => `${EQ.getWeaponName(m)} · Stufe ${m.weaponTier} · Lv ${m.weaponLvl}`;
const armorName = (m) => `${EQ.getArmorName(m)} · Stufe ${m.armorTier} · Lv ${m.armorUpgradeLvl}`;
function xpNext(lvl) { return Math.round(R.XP_CURVE.base * Math.pow(lvl, R.XP_CURVE.exp)); }
function gainXp(m, xp) {
  const msgs = []; if (m.lvl >= R.MAX_LVL) return msgs; m.xp += xp;
  while (m.lvl < R.MAX_LVL && m.xp >= xpNext(m.lvl)) { m.xp -= xpNext(m.lvl); const b = stats(m).hp; m.lvl++; m.hp += stats(m).hp - b; msgs.push(`${C[m.id].name} erreicht Level ${m.lvl}!`); }
  return msgs;
}
/* Schmiede: track 'weapon' oder 'armor' → { kind: 'level'|'tier', money, ore, n } oder null (Maximum) */
function upgradeCost(m, track) {
  const tier = track === 'armor' ? m.armorTier : m.weaponTier, lvl = track === 'armor' ? m.armorUpgradeLvl : m.weaponLvl, F = D.FORGE;
  if (lvl < R.MAX_ULVL) return { kind: 'level', money: F.levelCost(tier, lvl), ore: null, n: 0 };
  if (tier < R.MAX_TIER) { const c = F.tierCost[tier]; return { kind: 'tier', money: c.money, ore: c.ore, n: c.n }; }
  return null;
}
function applyUpgrade(m, track) {
  const c = upgradeCost(m, track); if (!c) return;
  if (track === 'armor') { if (c.kind === 'tier') { m.armorTier++; m.armorUpgradeLvl = 1; } else m.armorUpgradeLvl++; }
  else if (c.kind === 'tier') { m.weaponTier++; m.weaponLvl = 1; } else m.weaponLvl++;
  m.hp = Math.min(m.hp, stats(m).hp);
}

/* ---------- Gegner ---------- */
function mkEnemy(key, lvl) {
  const b = D.ENEMIES[key], K = D.ENEMY_SCALE, L = lvl - 1, hp = Math.round(b.hp * (1 + K.hpPerLvl * L));
  return { side: 'e', key, name: b.name, lvl, maxhp: hp, hp, atk: b.atk * (1 + K.atkPerLvl * L), def: b.def * (1 + K.defPerLvl * L), spd: b.spd + K.spdPerLvl * L,
    spi: 0, wpn: 0, crit: 0.05, possessed: true, animal: !!b.animal, boss: !!b.boss, invisible: !!b.invisible, status: {}, turns: 0, defending: false, sprite: b.sprite, tint: b.tint || null, spec: b.spec };
}

/* ---------- Gegenstände (deklarativ aus DATA.ITEMS) ---------- */
function heal(u, n, fx) { if (u.hp <= 0) return `${u.name} ist K.O.`; const b = u.hp; u.hp = Math.min(u.maxhp, u.hp + n); if (fx && u.hp > b) fx.push({ u, text: `+${u.hp - b} HP`, kind: 'heal' }); return `${u.name} +${u.hp - b} HP`; }
function applyTo(u, it, fx) {
  if (u.hp <= 0) return `${u.name} ist K.O.`; const p = [];
  if (it.heal) { const b = u.hp; u.hp = Math.min(u.maxhp, u.hp + it.heal); p.push(`+${u.hp - b} HP`); if (fx) fx.push({ u, text: `+${u.hp - b} HP`, kind: 'heal' }); }
  if (it.en) { const b = u.en; u.en = Math.min(R.EN_MAX, u.en + it.en); p.push(`+${Math.round(u.en - b)} Energie`); if (fx) fx.push({ u, text: `+${Math.round(u.en - b)} EN`, kind: 'en' }); }
  return `${u.name} ${p.join(', ') || 'ist gestärkt'}`;
}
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
  return { side: 'p', m, id: m.id, name: c.name, maxhp: s.hp, hp: Math.max(0, Math.min(Math.round(m.hp), s.hp)), en: Math.round(en), atk: s.atk, def: s.def, spd: s.spd, spi: s.spi, wpn: s.wpn,
    crit: c.crit + (c.crit > 0.2 ? 0.005 * (m.lvl - 1) : 0), dmgType: c.dmgType, aggro: c.aggro, special: c.special.id, status: {}, defending: false, specials: 0, dealt: 0, taken: 0 };
}
class Battle {
  constructor(members, enemies, opt = {}) {
    this.opt = opt; this.inv = opt.inv || {}; this.round = 0; this.queue = []; this.log = []; this.fx = []; this.over = null;
    this.units = members.map((m) => unitOf(m, opt.infEnergy ? R.EN_MAX : Math.max(m.en, opt.enMin ?? R.EN_START_BATTLE_MIN)));
    this.enemies = enemies; this.allyHelp = opt.allyHelp || null; this.stats = { singleHits: 0, tauntHits: 0 };
    const M = opt.mult; if (M) for (const u of this.units) { u.atk *= M.atk || 1; u.spi *= M.atk || 1; u.def *= M.def || 1; u.maxhp = Math.round(u.maxhp * (M.hp || 1)); u.hp = Math.round(u.hp * (M.hp || 1)); }   // Admin: Werte-Multiplikatoren
    this.last = null;   // letzte Handlung { u, cmd, sp } — für die Kampfanimationen (Ausholen, Hiebspur, Zauber-Effekte)
  }
  alive(side) { return (side === 'p' ? this.units : this.enemies).filter((u) => u.hp > 0); }
  say(t) { this.log.push(t); }
  startRound() {
    this.round++;
    if (this.allyHelp && this.round === this.allyHelp.round) { for (const m of this.allyHelp.members) this.units.push(unitOf(m, 60)); this.say(this.allyHelp.text); this.allyHelp.done = true; this.allyHelp = null; }
    for (const u of [...this.units, ...this.enemies]) for (const k in u.status) if (typeof u.status[k] === 'number' && --u.status[k] <= 0) { delete u.status[k]; if (k === 'taunt') delete u.status.soft; }
    this.queue = [...this.alive('p'), ...this.alive('e')].sort((a, b) => b.spd - a.spd || (a.side === 'p' ? -1 : 1));
  }
  check() {
    if (this.over) return this.over;
    if (this.opt.instantWin && !this.instantDone) { this.instantDone = true; this.enemies.forEach((e) => { if (!e.invisible) e.hp = 0; }); if (this.enemies.every((e) => e.hp <= 0)) this.say('Sofortsieg (Admin).'); }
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
    if (t.invisible && a.side === 'p') { this.say(`${a.name} schlägt ins Leere — da ist nichts zu sehen!`); this.fx.push({ u: t, text: 'verfehlt', kind: 'miss' }); return 0; }
    let pow, dv = t.def;
    if (type === 'spi') { pow = (a.spi + a.wpn) * mult; dv *= 0.5; if (t.possessed) pow *= 1.15; } else pow = (a.atk + a.wpn) * mult;
    if (a.status.weak) pow *= 0.75;
    if (a.status.feast) pow *= 1.2;
    if (a.status.pump) pow *= a.pumpMult || 1.3;
    if (a.side === 'e' && this.opt.recited) pow *= R.RECITE_MULT;
    let d = pow * R.DEF_K / (R.DEF_K + dv) * (0.9 + rng() * 0.2), crit = false;
    if (rng() < (a.critOverride ?? a.crit)) { d *= a.side === 'p' && a.id === 'bilal' ? 1.75 : 1.5; crit = true; }
    if (t.defending) d *= R.DEFEND_MULT;
    if (t.status.shield) d *= R.SHIELD_MULT;
    d = Math.max(1, Math.round(d));
    if (t.side === 'p' && this.opt.invincible) d = 0;   // Invincible (0 Schaden erhalten)
    t.hp = Math.max(0, t.hp - d); if (a.side === 'p') a.dealt += d; else t.taken += d;
    this.fx.push({ u: t, text: crit ? `KRIT! -${d}` : `-${d}`, kind: crit ? 'crit' : 'dmg' });
    this.say(`${a.name} → ${t.name}: ${d}${crit ? ' KRITISCH!' : ''}${t.hp <= 0 ? ' — besiegt!' : ''}`);
    return d;
  }
  regen(u, defended) {
    const before = u.en; u.en = Math.min(R.EN_MAX, u.en + (defended ? R.EN_REGEN_DEFEND : R.EN_REGEN) + (this.opt.enBonus || 0));
    if (this.opt.infEnergy) u.en = R.EN_MAX;
    if (defended && u.en > before) this.fx.push({ u, text: `+${u.en - before} EN`, kind: 'en' });
  }
  fleeChance() {
    const F = D.FLEE, ps = this.alive('p'), es = this.alive('e'); if (!ps.length || !es.length) return 0;
    if (this.opt.fleeAlways) return 1;
    const avg = ps.reduce((s, u) => s + u.m.lvl, 0) / ps.length, danger = Math.max(...es.map((e) => e.lvl + (F.danger[e.key] || 0)));
    let c = Math.min(F.max, Math.max(F.min, F.base + (avg - danger) * F.perLevel));
    if (Math.max(...ps.map((u) => u.spd)) > Math.max(...es.map((e) => e.spd))) c += F.speedBonus;
    return Math.min(F.max, c);
  }
  pickEnemy(i) { const e = this.enemies[i]; return e && e.hp > 0 ? e : this.alive('e')[0]; }
  canAttack(u) { return u.en >= (R.ATTACK_COST || 0); }
  taunt(u, rounds, soft) {
    u.status.taunt = Math.max(u.status.taunt || 0, rounds); if (soft && !u.status.shield) u.status.soft = true; else delete u.status.soft;
    this.fx.push({ u, text: '🛡 SPOTT!', kind: 'taunt' });
  }
  act(u, cmd, arg) {
    const sp = C[u.id].special; this.last = { u, cmd, sp: cmd === 'special' ? sp.id : null };
    if (cmd === 'attack') { if (!this.canAttack(u)) return false; u.en -= R.ATTACK_COST || 0; this.dmg(u, this.pickEnemy(arg), 1, u.dmgType); this.regen(u); }
    else if (cmd === 'flee') {
      if (this.opt.noFlee) return false;
      const c = this.fleeChance();
      if (rng() < c) { this.say(`${u.name} führt die Gruppe zur Flucht — entkommen! (${Math.round(c * 100)} %)`); this.over = { win: false, fled: true }; }
      else { this.say(`Flucht misslungen! (${Math.round(c * 100)} %) Die Gegner setzen nach.`); this.regen(u); }
    } else if (cmd === 'defend') {
      u.defending = true; this.say(`${u.name} verteidigt sich.`);
      if (u.id === 'ruhullah') { this.taunt(u, 2, true); this.say('R hebt den Schild — die Gegner werden auf ihn aufmerksam.'); }
      this.regen(u, true);
    } else if (cmd === 'item') {
      const it = D.ITEMS[arg.name]; if (!it || !it.battle || !(this.inv[arg.name] > 0)) return false;
      this.inv[arg.name]--; if (!this.inv[arg.name]) delete this.inv[arg.name];
      if (it.party) { this.say(`${u.name} teilt ${arg.name} aus.`); this.alive('p').forEach((p) => this.say(applyTo(p, it, this.fx))); }
      else { const t = this.units[arg.target] && this.units[arg.target].hp > 0 ? this.units[arg.target] : u; this.say(`${u.name} nutzt ${arg.name}: ` + applyTo(t, it, this.fx)); }
      if (it.battleBuff) { this.alive('p').forEach((p) => { p.status.pump = it.battleBuff.rounds + 1; p.pumpMult = it.battleBuff.atk; }); this.say(`Die Gruppe ist aufgeputscht: +${Math.round((it.battleBuff.atk - 1) * 100)} % Angriff!`); }
      if (it.buff) { const B = R.BUFF[it.buff]; this.opt.enBonus = Math.max(this.opt.enBonus || 0, B.combat); this.opt.onBuff && this.opt.onBuff(it.buff); this.say(`${B.name}: Energie-Regeneration verstärkt (30 Min.)!`); }
      this.regen(u);
    } else if (cmd === 'special') {
      if (u.en < R.SPECIAL_COST) return false;
      u.en -= R.SPECIAL_COST; u.specials++; this.say(`✦ ${u.name}: ${sp.name}!`);
      if (sp.id === 'guard') {
        this.taunt(u, 3, false); u.status.shield = 2;
        this.say('R schlägt auf seinen Schild und zieht die Aggro aller Gegner auf sich!');
        this.dmg(u, this.pickEnemy(arg), 0.8, 'phy');
      }
      else if (sp.id === 'whirl') this.alive('e').forEach((e) => this.dmg(u, e, 1.1, 'phy'));
      else if (sp.id === 'combo') { const t = this.pickEnemy(arg); u.critOverride = 0.5; for (let i = 0; i < 3 && t.hp > 0; i++) this.dmg(u, t, 0.65, 'phy'); delete u.critOverride; }
      else if (sp.id === 'recite') this.alive('e').forEach((e) => { this.dmg(u, e, 1.2, 'spi'); if (e.possessed && e.hp > 0) e.status.weak = 3; });
      else if (sp.id === 'feast') this.alive('p').forEach((p) => { this.say(heal(p, Math.round(p.maxhp * 0.12 + u.spi), this.fx)); p.status.feast = 3; });
      this.regen(u);
    }
    if (this.opt.infEnergy) u.en = R.EN_MAX;
    return true;
  }
  /* Zielwahl der Gegner: Spott bindet Einzelangriffe (95 %, Tiere 100 %, leichter Spott durch Verteidigen 75 %) */
  pickTarget(e, ps) {
    const taunter = ps.find((p) => p.status.taunt);
    if (taunter) { const lock = taunter.status.soft ? R.TAUNT_LOCK.soft : e.animal ? R.TAUNT_LOCK.animal : R.TAUNT_LOCK.default; if (rng() < lock) return taunter; }
    let r = rng() * ps.reduce((s, p) => s + p.aggro, 0); for (const p of ps) { r -= p.aggro; if (r <= 0) return p; } return ps[0];
  }
  single(e, ps, mult) { const t = this.pickTarget(e, ps); this.stats.singleHits++; if (t.status.taunt) this.stats.tauntHits++; this.dmg(e, t, mult, 'phy'); return t; }
  enemyAct(e) {
    this.last = { u: e, cmd: 'attack', sp: null }; e.turns++; const ps = this.alive('p'); if (!ps.length) return;
    if (e.spec === 'jinn') {
      if (e.turns === 1) { const t = this.pickTarget(e, ps), d = Math.round(t.maxhp * 0.35); t.hp = Math.max(1, t.hp - d); this.fx.push({ u: t, text: `-${d}`, kind: 'dmg' }); this.say(`Eiskalte Krallen aus dem Nichts! ${t.name} verliert ${d} HP.`); }
      else { ps.forEach((p) => (p.hp = this.opt.invincible ? p.hp : 0)); this.say('Eine ominöse Gestalt hat dich K.O. geschlagen.'); }
      return;
    }
    const special = e.boss ? e.turns % 2 === 0 : e.turns % 3 === 0;
    if (!special) return void this.single(e, ps, 1);
    if (e.spec === 'frenzy') { this.say(`${e.name} rast vor Jinn-Wut!`); this.single(e, ps, 1.5); }
    else if (e.spec === 'drain') { this.say(`${e.name} flüstert fremde Worte …`); const t = this.single(e, ps, 1); t.en = Math.max(0, t.en - 25); this.fx.push({ u: t, text: '-25 EN', kind: 'drain' }); this.say(`${t.name} verliert 25 Energie.`); }
    else if (e.spec === 'maul') { this.say(`${e.name} schlägt wild um sich!`); ps.forEach((p) => this.dmg(e, p, 0.75, 'phy')); }
    else if (e.spec === 'guardian') {
      if (e.turns % 4 === 0) { this.say(`${e.name} brüllt — die Höhle bebt!`); ps.forEach((p) => { this.dmg(e, p, 0.6, 'phy'); p.en = Math.max(0, p.en - 10); }); }
      else { this.say(`${e.name} holt zu einem gewaltigen Hieb aus!`); this.single(e, ps, 1.45); }
    }
    else if (e.spec === 'boss') {
      if (e.turns % 4 === 2) { this.say('Tarek ruft die Jinn — Schatten fluten den Bunker und zerreißen jeden Schutzwall!'); ps.forEach((p) => { delete p.status.taunt; delete p.status.soft; delete p.status.shield; this.dmg(e, p, 0.9, 'phy'); }); }
      else { this.say('Tarek: „Ihr hättet damals zuhören sollen!“'); this.single(e, ps, 1.8); }
    }
  }
  finish(bench) {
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

/* ---------- Auto-Kampf (AUTO-Knopf, Simulation, Balance-Demo) ---------- */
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
  if (sp === 'guard') {
    if (can && !u.status.shield && (allies.length > 1 || foes.length > 1)) return ['special', ti];   // Spott, sobald andere zu schützen sind
    if (!u.status.taunt && allies.some((a) => a !== u && low(a) < 0.5) && low(u) > 0.4) return ['defend']; // leichter Spott
    if (low(u) < 0.25 && allies.length > 1) return ['defend'];
    return ['attack', ti];
  }
  if (sp === 'whirl') return can && (foes.length > 1 || u.en >= 90) ? ['special', ti] : ['attack', ti];
  if (can) return ['special', ti];
  return ['attack', ti];
}
function runAuto(b, opt) { for (let g = 0; g < 2000; g++) { const s = b.next(); if (s.type === 'end') return s.win; if (s.type === 'input') { const [c, a] = autoCommand(b, s.unit, opt); b.act(s.unit, c, a); } } return false; }

CR.combat = { stats, newMember, weaponName, armorName, xpNext, gainXp, upgradeCost, applyUpgrade, mkEnemy, heal, applyTo, useItem, Battle, autoCommand, runAuto, setRng, seeded };

/* ---------- Balance: Szenarien für die visuelle Demo und die Simulation ---------- */
function party(ids, lvl, tier, ulvl, en) {
  return ids.map((id) => { const m = newMember(id); m.lvl = lvl; m.weaponTier = m.armorTier = tier; m.weaponLvl = m.armorUpgradeLvl = ulvl; m.hp = stats(m).hp; m.en = en; return m; });
}
const SCENARIOS = [
  { id: 'L1-mixed',  label: 'Lv 1 · Stufe 1 gegen 2 Wölfe und einen Keiler', lvl: 1, tier: 1, ulvl: 1, foes: [['wolf', 1], ['wolf', 1], ['boar', 1]], caption: 'Der erste richtige Nachtkampf: Tiere kommen zu zweit oder dritt — R zieht sie auf sich.' },
  { id: 'L1-human',  label: 'Lv 1 · Stufe 1 gegen einen besessenen Menschen', lvl: 1, tier: 1, ulvl: 1, foes: [['human', 1]], caption: 'Besessene Menschen kommen immer allein — und sind dafür viel stärker.' },
  { id: 'L4-guard',  label: 'Lv 4 · Stufe 1, Lv 4 gegen den Höhlenwächter', lvl: 4, tier: 1, ulvl: 4, foes: [['guardian', 4]], caption: 'Der Wächter in Höhle 1: Spott und Schildwall halten seine Hiebe von den Hinteren fern.' },
  { id: 'L5-pack',   label: 'Lv 5 · Stufe 2 gegen ein Rudel (Lv 5)', lvl: 5, tier: 2, ulvl: 1, foes: [['wolf', 5], ['wolf', 5], ['boar', 5]], caption: 'Mit Eisenerz geschmiedet: Stufe 2 bei Waffe und Rüstung.' },
  { id: 'L6-lord',   label: 'Lv 6 · Stufe 2, Lv 2 gegen den Rudelführer (Höhle 2)', lvl: 6, tier: 2, ulvl: 2, foes: [['packlord', 6]], caption: 'Der Boss der Moosgrotte: schnell und hart — der Spott bindet seine Bisse.' },
  { id: 'L7-fog',    label: 'Lv 7 · Stufe 2, Lv 4 gegen den Nebelwanderer (Höhle 3)', lvl: 7, tier: 2, ulvl: 4, foes: [['fogwalker', 8]], caption: 'Ein besessener Mensch als Boss — allein und sehr stark.' },
  { id: 'L8-thorn',  label: 'Lv 8 · Stufe 3, Lv 1 gegen den Dornenkeiler (Höhle 4)', lvl: 8, tier: 3, ulvl: 1, foes: [['thornboar', 9]], caption: 'Mit Dunkelstahl geschmiedet geht es ins Dornengewölbe.' },
  { id: 'L9-shadow', label: 'Lv 9 · Stufe 3, Lv 3 gegen den Schattenbären (Höhle 5)', lvl: 9, tier: 3, ulvl: 3, foes: [['shadowbear', 10]], caption: 'Der tiefste Boss: Er hütet das letzte Puzzleteil.' },
  { id: 'L7-zone5',  label: 'Lv 7 · Stufe 3, Lv 1 gegen zwei Schattenwölfe (Waldabschnitt 5)', lvl: 7, tier: 3, ulvl: 1, foes: [['shadowwolf', 7], ['shadowwolf', 7]], caption: 'Die Besessenen im Schatten-Zedernwald sind die stärksten im Wald.' },
  { id: 'L10-boss',  label: 'Lv 10 · Stufe 3, Lv 4 gegen Tarek (Endboss)', lvl: 10, tier: 3, ulvl: 4, foes: [['traitor', 1]], caption: 'Das Finale im Bunker: Tarek zerreißt alle paar Runden den Schildwall.' },
];
function simulate(sc, opt = {}) {
  const N = opt.n || 1000, ids = opt.ids || ['ruhullah', 'bilal', 'shams'];
  setRng(seeded(opt.seed || 12345));
  let wins = 0, rounds = 0, hpLeft = 0, single = 0, taunted = 0; const taken = {};
  for (let i = 0; i < N; i++) {
    const ps = party(ids, sc.lvl, sc.tier, sc.ulvl, opt.en ?? 50);
    const b = new Battle(ps, sc.foes.map(([k, l]) => mkEnemy(k, l)), { recited: !sc.foes.some(([k]) => D.ENEMIES[k].boss), inv: opt.items ? { 'Kräutertee': 2, 'Datteln': 2 } : {} });
    runAuto(b, opt);
    if (b.over && b.over.win) wins++; rounds += b.round; single += b.stats.singleHits; taunted += b.stats.tauntHits;
    hpLeft += b.units.reduce((s, u) => s + u.hp, 0) / b.units.reduce((s, u) => s + u.maxhp, 0);
    for (const u of b.units) taken[u.name] = (taken[u.name] || 0) + u.taken;
  }
  setRng(Math.random);
  const tot = Object.values(taken).reduce((a, b) => a + b, 0) || 1, share = {}; for (const k in taken) share[k] = Math.round(100 * taken[k] / tot) + '%';
  return { label: sc.label, win: wins / N, rounds: rounds / N, hpLeft: hpLeft / N, tauntShare: single ? taunted / single : 0, dmgTakenShare: share };
}
CR.sim = { SCENARIOS, simulate, party };
})(typeof window !== 'undefined' ? window : globalThis);
