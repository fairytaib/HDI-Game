/* =====================================================================
   js/systems/progression.js — SPIELFORTSCHRITT · V8.6
   Spielstand, Speichern (3 Plätze + Auto, Speicher-Weiser), Uhr und 14 Tage,
   Story (erste Nacht · geführte Kette · K.O. ab Tag 4 · Bunker), Quests,
   Läden (Momo, Schwarzmarkt mit Kronkorken und Verdacht), Küche, Schmiede,
   Lager-Aufgaben, Geldverlust beim K.O., Labyrinth-Einstürze.
   Stellt die Hooks bereit, die entities.js aufruft (WL.hooks).
   Braucht WL.ui aus main.js: say · panel · closePanel · toast · hud · hudParty · fade · battle · mode/setMode · openPause · showTitle
   ===================================================================== */
(function (G) {
'use strict';
const CR = G.CampRPG, D = CR.data, WL = CR, U = WL.util, CB = WL.combat, R = D.RULES, CH = D.CHARS, Q = D.QUESTS, ST = D.STORY;
const ui = () => WL.ui, E = () => WL.ent, M = () => WL.map;
const say = (p, t) => ui().say(p, t), toast = (t) => ui().toast(t), hud = () => ui().hud();
let S = null;
const setS = (s) => { S = s; WL.S = s; };

/* ============================================================ STATE */
function newState(chosen) {
  const members = {}; D.CHAR_IDS.forEach((id) => (members[id] = CB.newMember(id)));
  return { v: 8, chosen, members, party: [chosen], unlocked: [chosen], roles: {}, inv: { ...D.ECON.startItems }, storage: {}, hotbar: D.HOTBAR.defaults.slice(),
    money: D.ECON.startMoney, day: 1, clock: D.TIME.start, flags: { ayat: 0, logs: [], veins: {} }, buffs: { regen: 0, kind: 'soup' },
    map: 'mosque', x: 5, y: 6, dir: 'up', q: null, drop: null, gathered: { day: 1, taken: [] }, opened: {}, stats: { battles: 0, kills: 0 },
    torch: { item: null, ms: 0, on: false }, trust: D.TRUST.start, suspicion: 0, dungeon: { opened: [], gates: [], cleared: [] }, hermitTalkCount: 0, admin: {}, playMs: 0 };
}
const night = () => U.isNight(S);
const friendsOf = () => D.CHAR_IDS.filter((id) => id !== S.chosen);
const canRecruit = () => S.flags.ev1 === 'done' && S.day >= D.STORY.recruitFromDay;
const eventOn = () => U.eventOn(S), flowOn = () => U.flowOn(S);
const protectedNow = () => S.flags.ayat >= 4;
const add = (inv, k, n = 1) => { inv[k] = (inv[k] || 0) + n; if (inv[k] <= 0) delete inv[k]; };
const unlock = (id) => { if (!S.unlocked.includes(id)) S.unlocked.push(id); };
const buffOn = () => !!(S.buffs && S.buffs.regen > 0);
function applyBuff(kind = 'soup') { if (kind === 'soup' && buffOn() && S.buffs.kind === 'drink') return; S.buffs.regen = R.BUFF_MS; S.buffs.kind = kind; hud(); }
const buffCombat = () => (buffOn() ? R.BUFF[S.buffs.kind].combat : 0);
const inCamp = (id) => id === 'camp' || M().get(id).interior;
const outdoorNight = (id) => ['forest_1', 'forest_2'].includes(id);
function lockedMsg() { say([{ text: `Dafür ist jetzt keine Zeit. Ziel: ${objective()}` }]); }
function heal(id, n) { const m = S.members[id]; m.hp = Math.min(CB.stats(m).hp, m.hp + n); }
function healAll(en) { D.CHAR_IDS.forEach((id) => { const m = S.members[id]; m.hp = CB.stats(m).hp; m.en = en; }); }
function reward(xp, money, what) {
  S.money += money; const msgs = [];
  S.party.forEach((id) => msgs.push(...CB.gainXp(S.members[id], xp)));
  S.unlocked.filter((id) => !S.party.includes(id)).forEach((id) => CB.gainXp(S.members[id], Math.round(xp * R.BENCH_XP)));
  toast(`${what}: +${xp} XP${money ? `, +${money} Geld` : ''}${msgs.length ? ' · ' + msgs.join(' ') : ''}`); hud();
}
function freeNear(mapId, cands) { const m = M().get(mapId); return cands.find(([x, y]) => !M().blocked(m, x, y, S)) || cands[0]; }

/* ============================================================ SAVE */
const SV = D.SAVE, key = (id) => SV.prefix + id;
function meta(s) { return { day: s.day, clock: s.clock, chosen: s.chosen, party: s.party, place: M().get(s.map) ? M().placeName(M().get(s.map), s.x, s.y) : s.map, savedAt: Date.now(), playMs: s.playMs || 0, won: !!s.flags.won }; }
function readSlot(id) { try { const r = localStorage.getItem(key(id)); return r ? JSON.parse(r) : null; } catch (e) { return null; } }
function readLegacy(k) { try { const r = localStorage.getItem(k); return r ? JSON.parse(r) : null; } catch (e) { return null; } }
function listSlots() {
  const out = SV.slots.map((sl) => { const r = readSlot(sl.id); return { ...sl, meta: r && r.meta, has: !!r }; });
  for (const L of SV.legacy) { const raw = readLegacy(L.key); if (!raw) continue; const st = L.v === 6 ? raw.state : raw;
    out.push({ id: 'legacy:' + L.key, name: L.name, legacy: true, has: true, meta: { day: st.day, clock: st.clock ?? (st.time === 'night' ? 22 * 60 : 12 * 60), chosen: st.chosen, party: st.party, place: 'wird ins Moschee-Zelt übernommen' } }); }
  return out;
}
function syncPos() { const P = E().P; if (E().map) { S.map = E().map.id; S.x = P.x; S.y = P.y; S.dir = P.dir; } }
function save(id) {
  if (!S) return false; syncPos();
  try { localStorage.setItem(key(id), JSON.stringify({ meta: meta(S), state: S })); return true; } catch (e) { return false; }
}
function autosave(reason) { if (S && !S.flags.ended && save('auto')) toast('Automatisch gespeichert.'); }
function del(id) { try { localStorage.removeItem(id.startsWith('legacy:') ? id.slice(7) : key(id)); } catch (e) { /* ignore */ } }
const RENAME = { 'Altmetall': 'Rohes Eisenerz', 'Pilze': 'Waldpilze', 'Brennholz': 'Feuerholz-Scheit' };
function migrate(s) { // ältere Spielstände (V5/V6) sicher übernehmen: Fortschritt bleibt, Ort wird das Moschee-Zelt
  if ((s.v || 1) >= 8) { s.admin = s.admin || {}; return s; }
  if (s.clock == null) { s.clock = s.time === 'night' ? 22 * 60 : 9 * 60; delete s.time; }
  if (!s.unlocked) s.unlocked = [...new Set([s.chosen, ...s.party])];
  if (!s.flags.ev1 && s.day > 1) { s.flags.ev1 = 'done'; s.flags.ayat = 4; }
  if (s.flags.ev1 === 'protected') s.flags.ev1 = 'done';
  if (s.flags.ev1 === 'done' && s.day < 4) s.day = 4;                         // neue Zeitleiste: die erste Nacht ist jetzt Tag 3
  for (const id of D.CHAR_IDS) { const o = s.members[id] || {}, n = D.equip.createMemberInstance(id);
    n.lvl = o.lvl || 1; n.xp = o.xp || 0; n.weaponTier = Math.min(3, Math.max(1, (o.tier ?? 0) + (o.tier >= 2 ? 0 : 1))); n.weaponLvl = Math.min(5, o.wlvl || 1);
    n.hp = Math.min(o.hp || 1, CB.stats(n).hp); n.en = o.en ?? 100; s.members[id] = n; }
  for (const box of [s.inv, s.storage || {}]) for (const [a, b] of Object.entries(RENAME)) if (box[a]) { box[b] = (box[b] || 0) + box[a]; delete box[a]; }
  for (const k of Object.keys(s.inv)) if (!D.ITEMS[k]) delete s.inv[k];
  Object.assign(s, { v: 8, roles: s.roles || {}, hotbar: (s.hotbar || D.HOTBAR.defaults).map((n) => (n && D.ITEMS[RENAME[n] || n] ? RENAME[n] || n : null)), torch: { item: null, ms: 0, on: false },
    trust: s.trust ?? D.TRUST.start, suspicion: s.suspicion || 0, dungeon: { opened: [], gates: [], cleared: [] }, hermitTalkCount: 0, admin: {}, playMs: s.playMs || 0,
    map: 'mosque', x: 5, y: 8, dir: 'up', drop: null, q: null });
  s.flags.logs = s.flags.logs || []; s.flags.veins = {}; s.buffs = s.buffs || { regen: 0, kind: 'soup' }; s.stats = s.stats || { battles: 0 }; s.stats.kills = s.stats.kills || 0; s.storage = s.storage || {}; s.opened = {};
  if ((s.inv['Fackel'] || 0) < 1) add(s.inv, 'Fackel', 1);
  return s;
}
function load(id) {
  let st = null;
  if (id.startsWith('legacy:')) { const k = id.slice(7), L = SV.legacy.find((q) => q.key === k), raw = readLegacy(k); if (raw) st = L.v === 6 ? raw.state : raw; }
  else { const raw = readSlot(id); st = raw && raw.state; }
  if (!st) return false;
  setS(migrate(st)); capWarned = false;
  E().clearMobs(); E().setExtra([]); E().enterMap(S.map, S.x, S.y, S.dir); ui().setMode('map'); ensureStoryQuests(); hud(); toast(`Geladen: Tag ${S.day}, ${U.fmtClock(S)}.`);
  return true;
}
/* ============================================================ CLOCK & DAYS */
let capWarned = false, itemT = 0;
function tick(dt, mode) { // dt in ms (echte Zeit)
  if (!S || S.flags.ended) return;
  if (buffOn() && !['title', 'select', 'info', 'pause'].includes(mode)) S.buffs.regen = Math.max(0, S.buffs.regen - dt);
  if (mode !== 'map' || D.TIME.frozenDuring.includes(S.flags.ev1) || S.flags.ev1 === 'armed' || (S.admin && S.admin.freeze)) return;
  itemT += dt; if (itemT > 1000) { itemT = 0; qItems(); }
  const before = S.clock; let c = before + dt / 1000 * D.TIME.minutesPerSecond;
  if (!S.flags.ev1 && S.day >= ST.firstNightDay && before < 21 * 60 + 30 && c >= 21 * 60 + 30) { c = 21 * 60 + 30; if (!capWarned) { capWarned = true; say([{ text: 'Es ist spät, und aus dem Wald dringen seltsame Geräusche. Zeit, in deinem Betreuer-Zelt schlafen zu gehen (grünes Zelt mit Wimpel, unten links am Platz).' }]); } }
  if (!S.flags.ev1 && S.day >= ST.firstNightDay && c >= 21 * 60 + 30 && before >= 21 * 60 + 30) c = before;
  if (c >= 1440) c -= 1440;
  S.clock = c;
  const ds = D.TIME.dayStart; if (before < ds && c >= ds) newDay();
  if ((before < D.TIME.nightStart) !== (c < D.TIME.nightStart) && c >= D.TIME.nightStart) { E().spawnMobs(); E().refreshNpcs(); toast(nightIntro()); }
  if (before < ds && c >= ds) { E().spawnMobs(); E().refreshNpcs(); }
}
function nightIntro() { return S.party.length < 2 ? 'Es ist Nacht. Allein in den Wald? Der Schutz wirkt nur mit 2–3 Personen.' : 'Es ist Nacht. Ihr rezitiert gemeinsam. Der Wald wartet.'; }
function newDay(after) {
  S.day++; capWarned = false;
  if (S.day > ST.lastDay && !S.flags.won) return badEnd();
  const B = D.BLACK_MARKET.risk; S.suspicion = Math.max(0, (S.suspicion || 0) - B.suspicionDecayPerDay);
  const pages = (D.DAY_EVENTS[S.day] || [`Tag ${S.day}. ${S.day >= ST.revealDay ? 'Die Zeit läuft — der Bunker wartet.' : S.flags.ev1 === 'done' ? 'Tagsüber: Dungeons, Aufgaben, Küche, Schmiede, Momo. Nachts: der Wald.' : 'Ein neuer Tag im Lager.'}`]).map((text) => ({ text }));
  if (S.day >= ST.recruitFromDay && S.flags.ev1 === 'done') friendsOf().forEach(unlock);
  if (S.day >= ST.revealDay) S.flags.revealed = true;
  const rep = E().morningReport(); for (const [k, n] of Object.entries(rep.items)) add(S.inv, k, n);
  if (rep.lines.length) pages.push({ who: D.DIALOG.roleReport, text: rep.lines.join(' · ') });
  const caught = contrabandCheck(0.5); if (caught) pages.push(...caught);
  E().refreshNpcs(); hud();
  say(pages, () => { autosave('dayStart'); ensureStoryQuests(); after && after(); });
}
/* Kapitel-Questreihe sicherstellen (auch nach dem Laden alter Stände und nach Kapitelsprüngen) */
function ensureStoryQuests() {
  if (!S || S.flags.ev1 !== 'done') return; const q = qState();
  const has = (id) => q.active[id] || q.specialDone.includes(id);
  if (S.day >= ST.caveFromDay && !has('hoehle')) qStart('hoehle');
  else if (q.specialDone.includes('hoehle') && !has('baum')) qStart('baum');
}
function sleepToMorning(after) { S.clock = D.TIME.wakeUp; healAll(R.EN_MAX); newDay(after); }

/* ============================================================ OBJECTIVE */
function objective() { const base = objectiveBase(), ql = !eventOn() && !flowOn() && S.flags.ev1 !== 'armed' ? qLines() : []; return ql.length ? `${base} · Aufgabe: ${ql[0]}` : base; }
function objectiveBase() {
  const d = S.day, n = night(), e = S.flags.ev1;
  if (S.flags.won) return 'Das Lager ist gerettet. Du kannst frei weiterspielen.';
  if (!e) return d < ST.firstNightDay ? `Kapitel 1 · Lager-Alltag: Erledige Aufgaben an der schwarzen Tafel auf dem Platz, sieh dich um (Küchenzelt, Schmiede, Momos Auto, Volleyballfeld, See). Nachts in deinem Betreuer-Zelt schlafen.`
    : 'Kapitel 1 · Es wird Abend an Tag 3. Leg dich in deinem Betreuer-Zelt (grün, mit Wimpel, unten links am Platz) schlafen.';
  if (e === 'armed') return 'Verlasse dein Zelt (Ausgang unten).';
  if (['flee', 'running', 'outside1'].includes(e)) return 'Kapitel 2 · Sieh am nördlichen Waldrand nach, was los ist!';
  if (e === 'ko' || e === 'inside') return 'Kapitel 3 · Wähle, wer dich begleitet.';
  if (e === 'chosen') return 'Kapitel 3 · Sucht gemeinsam Schutz: Sprecht mit Scheich Harun und rezitiert Ayat al-Kursi.';
  if (e === 'gather') { const g = ST.gatherNeed; return `Kapitel 3 · Sammelt im Nordwald: Waldkräuter ${Math.min(g['Waldkräuter'], S.inv['Waldkräuter'] || 0)}/${g['Waldkräuter']}, Waldpilze ${Math.min(g['Waldpilze'], S.inv['Waldpilze'] || 0)}/${g['Waldpilze']}.`; }
  if (e === 'cook') return 'Kapitel 3 · Bringt die Zutaten zu Koch Yasin ins Küchenzelt.';
  if (e === 'clearing') return `Kapitel 3 · Hilf Onkel Yusuf in der Westlichen Lichtung (Lager oben links): ${S.flags.axe ? 'Axt ✓' : 'Axt aus dem Baumstumpf holen'} · Stämme ${S.flags.logs.length}/3 · Holz stapeln.`;
  if (e === 'expedition') return 'Kapitel 3 · Erste Nachtexpedition: Erkundet gemeinsam den Nordwald.';
  if (d >= ST.revealDay) return 'Kapitel 6 · Die Luke hinter dem Schmiede-Zelt führt in den Bunker. Rette Yunus und stell Tarek — bis Ende Tag 14.';
  const tq = D.DUNGEON_ORDER.find((id) => S.q && S.q.active && S.q.active[id]);
  if (tq) return `${tq === 'hoehle' ? 'Kapitel 4' : 'Kapitel 5'} · ${Q[tq].name}: ${qStep(tq).label}.`;
  if (n) return S.party.length < 2 ? 'Nimm mindestens einen Freund mit, dann in den Wald.' : 'Nacht: Besessene im Wald, Ruhe auf der Blumenlichtung. Schlafen in deinem Zelt.';
  if (d < ST.caveFromDay) return 'Ruh dich aus. Morgen geht es weiter.';
  return 'Erledige Aufgaben an der Tafel, schmiede Waffen und Rüstungen, frag den Eremiten im Nordwald.';
}
/* ============================================================ PANELS: shops, kitchen, forge, storage */
const fmt = (o) => Object.entries(o).map(([k, n]) => `${n}× ${k}`).join(', ');
function kitchen() {
  const bonus = E().cookBonus();
  ui().panel('Lagerküche', () => {
    const list = D.RECIPES.map((r, i) => { const ok = Object.entries(r.need).every(([k, n]) => (S.inv[k] || 0) >= n);
      return `<div class="row"><div><b>${r.out}${bonus ? ` <small>×${1 + bonus}</small>` : ''}</b><small>${D.ITEMS[r.out].desc} · braucht ${Object.entries(r.need).map(([k, n]) => `${n}× ${k} (${S.inv[k] || 0})`).join(', ')}</small></div><button data-a="cook" data-v="${i}" ${ok ? '' : 'disabled'}>Kochen</button></div>`; }).join('');
    const q = S.flags.listDay === S.day ? '<p class="note">Sammelliste heute erledigt.</p>' :
      `<div class="row"><div><b>Sammelliste von Koch Yasin</b><small>3× Waldkräuter, 2× Beeren abgeben → 25 Geld, 20 XP, 2× Datteln</small></div><button data-a="list" ${(S.inv['Waldkräuter'] || 0) >= 3 && (S.inv['Beeren'] || 0) >= 2 ? '' : 'disabled'}>Abgeben</button></div>`;
    return list + q + `<p class="note">Zutaten findest du tagsüber im Wald (glitzernde Stellen).${bonus ? ' Ein Freund hilft in der Küche: +1 Portion je Gericht.' : ''}</p>`;
  }, { cook: (i) => { const r = D.RECIPES[i]; for (const [k, n] of Object.entries(r.need)) add(S.inv, k, -n); add(S.inv, r.out, 1 + bonus); toast(`${r.out} gekocht${bonus ? ` (×${1 + bonus})` : ''}.`); },
    list: () => { add(S.inv, 'Waldkräuter', -3); add(S.inv, 'Beeren', -2); add(S.inv, 'Datteln', 2); S.flags.listDay = S.day; reward(20, 25, 'Sammelliste'); } });
}
function forge() {
  const track = (m, t) => {
    const c = CB.upgradeCost(m, t), name = t === 'armor' ? CB.armorName(m) : CB.weaponName(m), nextName = c && c.kind === 'tier' ? (t === 'armor' ? CH[m.id].armors : CH[m.id].weapons)[(t === 'armor' ? m.armorTier : m.weaponTier)] : null;
    const okay = c && S.money >= c.money && (!c.ore || (S.inv[c.ore] || 0) >= c.n);
    const btn = !c ? '<span class="tag">Maximum</span>' : `<button data-a="up" data-v="${m.id}:${t}" ${okay ? '' : 'disabled'}>${c.kind === 'tier' ? 'Neue Stufe' : 'Verbessern'} · ${c.money} G${c.ore ? ` + ${c.n}× ${c.ore}` : ''}</button>`;
    return `<div class="track"><span class="tl">${t === 'armor' ? '🛡 Rüstung' : '⚔ Waffe'}</span><span class="tn">${U.esc(name)}${nextName ? ` → ${U.esc(nextName)}` : ''}</span>${btn}</div>`;
  };
  ui().panel('Schmiede-Zelt', () => S.unlocked.map((id) => { const m = S.members[id], s = CB.stats(m);
    return `<div class="row forge"><div><b>${CH[id].name}${S.party.includes(id) ? ' · in Gruppe' : ''}</b><small>ATK ${s.atk} · Waffe ${s.wpn.toFixed(1)} · DEF ${s.def} · HP ${s.hp} · SPD ${s.spd} · GEI ${s.spi} — Rüstung: ${CH[id].armorFocus}</small>${track(m, 'weapon')}${track(m, 'armor')}</div></div>`; }).join('') +
    D.FORGE.crafts.map((c, i) => `<div class="row"><div><b>${c.out}</b><small>${D.ITEMS[c.out].desc} · braucht ${fmt(c.need)} (${Object.keys(c.need).map((k) => S.inv[k] || 0).join('/')}) und ${c.money} G</small></div><button data-a="craft" data-v="${i}" ${S.money >= c.money && Object.entries(c.need).every(([k, n]) => (S.inv[k] || 0) >= n) ? '' : 'disabled'}>Herstellen</button></div>`).join('') +
    `<p class="note">Level 1–5 kostet Geld. Bei Level 5 schmiedet Mustafa die nächste Material-Stufe: Stufe 2 aus Rohem Eisenerz (Höhle 1), Stufe 3 aus Dunkelstahl-Barren (Waldstück 2). Geld: ${S.money} · Rohes Eisenerz: ${S.inv['Rohes Eisenerz'] || 0} · Dunkelstahl-Barren: ${S.inv['Dunkelstahl-Barren'] || 0} · Feuerholz: ${S.inv['Feuerholz-Scheit'] || 0}</p>`,
  { up: (v) => { const [id, t] = v.split(':'), m = S.members[id], c = CB.upgradeCost(m, t); S.money -= c.money; if (c.ore) add(S.inv, c.ore, -c.n); CB.applyUpgrade(m, t); toast(`${t === 'armor' ? CB.armorName(m) : CB.weaponName(m)} geschmiedet!`); },
    craft: (i) => { const c = D.FORGE.crafts[i]; S.money -= c.money; for (const [k, n] of Object.entries(c.need)) add(S.inv, k, -n); add(S.inv, c.out); toast(`${c.out} hergestellt.`); } });
}
const cap = (n) => D.ITEMS[n].battle && (S.inv[n] || 0) >= R.CARRY;
function kiosk() {
  const Sh = D.SHOP_MOMO;
  ui().panel(Sh.name, () => `<p class="note">„${Sh.note}“ — Momo</p>` + Sh.offers.map(([n, p, ref]) => `<div class="row"><div><b>${n}</b><small>${D.ITEMS[n].desc} · dabei ${S.inv[n] || 0}${D.ITEMS[n].battle ? '/' + R.CARRY : ''} · bei Aldi oder Lidl ca. ${ref} G</small></div><button data-a="buy" data-v="${n}" ${S.money >= p && !cap(n) ? '' : 'disabled'}>Kaufen · ${p} G</button></div>`).join('') + `<p class="note">Dein Geld: ${S.money}</p>`,
  { buy: (n) => { const k = Sh.offers.find((q) => q[0] === n); S.money -= k[1]; add(S.inv, n); toast(`${n} gekauft.`); } });
}
function talkDealer() {
  if (eventOn()) return; if (flowOn()) return lockedMsg();
  say([{ who: 'Der Typ im Kapuzenpulli', text: 'Psst … hier drüben. Sachen, die du sonst nirgends kriegst. Geld interessiert mich nicht — nur Kronkorken.', choices: [{ t: 'Zeig her', f: blackmarket }, { t: 'Lieber nicht', f: null }] }]);
}
function blackmarket() {
  const BM = D.BLACK_MARKET, kk = () => S.inv['Kronkorken'] || 0, owned = (n) => (S.inv[n] || 0) + (S.storage[n] || 0) > 0;
  const trade = () => { S.suspicion = Math.min(BM.risk.suspicionMax, (S.suspicion || 0) + BM.risk.suspicionPerTrade); };
  ui().panel(BM.name, () => `<p class="note">${BM.note} Jeder Handel macht Ustadh Idris misstrauischer (Verdacht ${Math.round(S.suspicion || 0)} %).</p>` +
    BM.offers.map((o) => { const dis = kk() < o.price || cap(o.item) || (o.once && owned(o.item));
      return `<div class="row"><div><b>${o.item}</b><small>${o.desc} · ${D.ITEMS[o.item].desc}${o.once && owned(o.item) ? ' · schon im Besitz' : ` · dabei ${S.inv[o.item] || 0}`}</small></div><button data-a="buy" data-v="${o.item}" ${dis ? 'disabled' : ''}>Kaufen · ${o.price} Kronkorken</button></div>`; }).join('') +
    S.unlocked.map((id) => { const m = S.members[id]; if (m.weaponTier >= R.MAX_TIER) return ''; const p = BM.rareWeaponPrice[m.weaponTier];
      return `<div class="row"><div><b>${CH[id].weapons[m.weaponTier]} <small>für ${CH[id].name}</small></b><small>Seltene Waffe: sofort Material-Stufe ${m.weaponTier + 1} (Level 1), ohne Erz und ohne Schmied.</small></div><button data-a="weapon" data-v="${id}" ${kk() >= p ? '' : 'disabled'}>Kaufen · ${p} Kronkorken</button></div>`; }).join('') +
    `<p class="note">Deine Kronkorken: ${kk()} · Kronkorken gibt’s von Besessenen, in Truhen, beim Angeln und von Freunden auf Erkundung.</p>`,
  { buy: (n) => { const o = BM.offers.find((q) => q.item === n); add(S.inv, 'Kronkorken', -o.price); add(S.inv, n); trade(); toast(`${n} gekauft. Psst.`); },
    weapon: (id) => { const m = S.members[id], p = BM.rareWeaponPrice[m.weaponTier]; add(S.inv, 'Kronkorken', -p); m.weaponTier++; m.weaponLvl = 1; trade(); toast(`${CH[id].name}: ${CB.weaponName(m)}!`); } });
}
/* Schmuggelware im Lager: Chance aufzufliegen hängt vom Verdacht ab. mult: 1 = offen benutzt, 0.5 = nur dabei (Morgenkontrolle) */
function contrabandCheck(mult, used) {
  const B = D.BLACK_MARKET.risk, items = Object.keys(S.inv).filter((k) => D.ITEMS[k].contraband); if (!items.length && !used) return null;
  const chance = Math.min(B.catchMax, (B.catchBase + B.catchPerSuspicion * (S.suspicion || 0)) * mult);
  if (Math.random() >= chance) return null;
  const lost = items.map((k) => `${S.inv[k]}× ${k}`); items.forEach((k) => delete S.inv[k]);
  S.trust = Math.max(0, S.trust - B.caughtTrustLoss); S.suspicion = Math.round((S.suspicion || 0) / 2);
  return [...D.DIALOG.caught, { text: `${lost.length ? `Ustadh Idris konfisziert: ${lost.join(', ')}. ` : ''}Sein Vertrauen in dich sinkt (${Math.round(S.trust)}). Weniger Vertrauen heißt kleinere Belohnungen an der Aufgabentafel.` }];
}
function talkAngler() {
  const F = D.FISHING;
  if (S.inv['Angel']) return say([{ who: 'Fischer Hannes', text: `Stell dich ans Ufer, schau aufs Wasser und drück E. Mehr als ${F.castsPerDay} Würfe am Tag lohnen sich nicht. Den Fisch grillt dir Koch Yasin.` }]);
  say([{ who: 'Fischer Hannes', text: 'Schönes Wetter zum Angeln. Willst du eine Angel? Gebraucht, aber gut.', choices: [{ t: `Angel kaufen (${F.rodPrice} G)`, f: () => {
    if (S.money < F.rodPrice) return say([{ who: 'Fischer Hannes', text: 'Da fehlt noch was. Komm wieder, wenn du mehr hast.' }]);
    S.money -= F.rodPrice; add(S.inv, 'Angel'); hud(); say([{ who: 'Fischer Hannes', text: 'Petri Heil! Ans Ufer stellen, aufs Wasser schauen, E drücken.' }]); } }, { t: 'Nein danke', f: null }] }]);
}
function fish() {
  const F = D.FISHING;
  if (!S.inv['Angel']) return say(['Ohne Angel geht das nicht. Der Angler am Seeufer verkauft eine.']);
  if (!S.fish || S.fish.day !== S.day) S.fish = { day: S.day, casts: 0 };
  if (S.fish.casts >= F.castsPerDay) return toast('Für heute beißt nichts mehr.');
  S.fish.casts++; const r = Math.random(); let acc = 0;
  for (const [it, p] of F.loot) { acc += p; if (r < acc) { add(S.inv, it); return say([`Es zieht an der Schnur … ${it}! (Wurf ${S.fish.casts}/${F.castsPerDay})`]); } }
  say([`Nichts beißt. Geduld. (Wurf ${S.fish.casts}/${F.castsPerDay})`]);
}
function storage() {
  if (flowOn()) return lockedMsg();
  ui().panel('Lager', () => {
    const keys = [...new Set([...Object.keys(S.inv), ...Object.keys(S.storage)])].sort();
    return keys.length ? keys.map((k) => `<div class="row"><div><b>${k}</b><small>dabei ${S.inv[k] || 0} · eingelagert ${S.storage[k] || 0}${D.ITEMS[k].battle ? ` · max. ${R.CARRY} dabei` : ''}</small></div><span class="btns"><button data-a="put" data-v="${k}" ${S.inv[k] ? '' : 'disabled'}>Einlagern</button><button data-a="take" data-v="${k}" ${S.storage[k] && !cap(k) ? '' : 'disabled'}>Nehmen</button></span></div>`).join('') : '<p class="note">Noch leer.</p>';
  }, { put: (k) => { add(S.inv, k, -1); add(S.storage, k); }, take: (k) => { add(S.storage, k, -1); add(S.inv, k); } });
}

/* ============================================================ GROUP & CAMP ROLES */
function rolesHtml(withParty) {
  const fr = S.unlocked.filter((id) => id !== S.chosen);
  if (!fr.length) return '<p class="note">Noch hat sich dir niemand angeschlossen. Ab Tag 5 kommen deine Freunde mit oder übernehmen Lager-Routinen.</p>';
  return fr.map((id) => { const inP = S.party.includes(id), cur = E().roleOf(id), c = CH[id];
    const roleBtns = Object.entries(D.CAMP_ROLES).map(([r, d]) => `<button data-a="role" data-v="${id}:${r}" class="${!inP && cur === r ? 'sel' : ''}" ${inP ? 'disabled' : ''} title="${U.esc(d.desc)}">${d.name}${c.campRole === r ? ' ★' : ''}</button>`).join('');
    const pBtn = !withParty || !canRecruit() ? '' : inP ? `<button data-a="leave" data-v="${id}">Ins Lager schicken</button>` : `<button data-a="join" data-v="${id}" ${S.party.length >= R.MAX_PARTY ? 'disabled' : ''}>Mitnehmen</button>`;
    return `<div class="row"><div><b>${c.name} · ${c.role} · Lv ${S.members[id].lvl}</b><small>${inP ? 'in deiner Gruppe' : `Lager-Aufgabe: ${D.CAMP_ROLES[cur].name} — ${D.CAMP_ROLES[cur].desc}`}</small><span class="btns roles">${roleBtns}</span></div>${pBtn}</div>`;
  }).join('') + `<p class="note">★ = Lieblingsaufgabe (×${D.ROLE_PREF_BONUS} Ertrag). Gruppe max. ${R.MAX_PARTY}. Erträge gibt es jeden Morgen.</p>`;
}
const roleActs = {
  role: (v) => { const [id, r] = v.split(':'); E().setRole(id, r); toast(`${CH[id].name}: ${D.CAMP_ROLES[r].name}`); },
  join: (id) => { if (S.party.length >= R.MAX_PARTY) return; S.party.push(id); E().P.trail = []; E().refreshNpcs(); toast(`${CH[id].name} schließt sich an.`); },
  leave: (id) => { S.party = S.party.filter((x) => x !== id); E().P.trail = []; E().refreshNpcs(); toast(`${CH[id].name} übernimmt wieder: ${D.CAMP_ROLES[E().roleOf(id)].name}.`); },
};
function groupPanel() { ui().panel('Gruppe & Lager-Aufgaben', () => rolesHtml(true), roleActs); }
function talkFriend(id) {
  const c = CH[id], d = S.day;
  if (!canRecruit()) return say([{ who: c.name, text: d === 1 ? 'Schön, dass du wieder dabei bist! Vierzehn Tage, das wird gut.' : 'Ich pass hier im Lager auf die Kinder auf. Wenn du mich brauchst — ab Tag 5 bin ich dabei.' }]);
  unlock(id);
  const ch = [];
  if (!S.party.includes(id)) ch.push({ t: S.party.length >= R.MAX_PARTY ? `Gruppe voll (max. ${R.MAX_PARTY})` : `${c.name} mitnehmen`, f: S.party.length >= R.MAX_PARTY ? groupPanel : () => { roleActs.join(id); hud(); } });
  ch.push({ t: 'Lager-Aufgaben einteilen', f: groupPanel }, { t: 'Nichts', f: null });
  say([{ who: c.name, text: `Gerade: ${D.CAMP_ROLES[E().roleOf(id)].name}. Soll ich mitkommen?`, choices: ch }]);
}

/* ============================================================ ITEMS & HOTBAR */
function useItem(n) {
  const it = D.ITEMS[n]; if (!it || !(S.inv[n] > 0)) return;
  if (it.torch) return E().torchToggle();
  if (!it.battle) return toast(`${n}: ${it.desc}`);
  if (it.battleBuff && !it.heal && !it.party) return toast('Wirkt nur im Kampf.');
  let lines;
  if (it.party) lines = CB.useItem(n, S.party.map((id) => S.members[id]));
  else { const ratio = (id) => (it.en && !it.heal ? S.members[id].en / R.EN_MAX : S.members[id].hp / CB.stats(S.members[id]).hp);
    const id = S.party.slice().sort((a, b) => ratio(a) - ratio(b))[0]; lines = CB.useItem(n, [S.members[id]]); }
  if (it.buff) applyBuff(it.buff);
  add(S.inv, n, -1); toast(`${n}: ${lines.join(' · ')}${it.buff ? ' · Energie-Regeneration 30 Min. verstärkt.' : ''}`); hud();
  if (it.contraband && inCamp(E().map.id)) { const c = contrabandCheck(1, true); if (c) say(c, hud); }
}
function useHot(i) { const n = S.hotbar[i]; if (!n) return toast('Leerer Platz. Lege im Menü (Inventar) etwas auf die Hotbar.'); if (!S.inv[n] && !(D.ITEMS[n].torch && E().torchInfo().ms > 0)) return toast(`Kein ${n} dabei.`); useItem(n); }
function setHot(n) { let i = S.hotbar.indexOf(n); if (i >= 0) { S.hotbar[i] = null; return toast(`${n} von der Hotbar genommen.`); } i = S.hotbar.indexOf(null); if (i < 0) i = S.hotbar.length - 1; S.hotbar[i] = n; toast(`${n} auf Hotbar-Platz ${i + 1}.`); }
function menu() {
  let tab = 'gruppe';
  ui().panel('Gruppe & Inventar', () => {
    const tabs = [['gruppe', 'Gruppe & Ausrüstung'], ['inventar', 'Inventar'], ['lager', 'Lager-Routinen'], ['ziele', 'Ziele']].map(([t, l]) => `<button data-a="tab" data-v="${t}" class="tab ${t === tab ? 'on' : ''}">${l}</button>`).join('');
    let body = '';
    if (tab === 'gruppe') body = S.unlocked.map((id) => { const m = S.members[id], s = CB.stats(m), c = CH[id], a = s.armor;
      const bon = [a.defBonus && `DEF +${a.defBonus}`, a.hpBonus && `HP +${a.hpBonus}`, a.spdBonus && `SPD +${a.spdBonus}`, a.spiritBonus && `GEI +${a.spiritBonus}`].filter(Boolean).join(', ');
      return `<div class="row"><div><b>${c.name} · ${c.role} · Lv ${m.lvl}</b><small>HP ${Math.round(m.hp)}/${s.hp} · EN ${Math.round(m.en)} · ATK ${s.atk} (+${s.wpn.toFixed(1)} Waffe) · DEF ${s.def} · SPD ${s.spd} · GEI ${s.spi} · XP ${m.xp}/${CB.xpNext(m.lvl)}<br>⚔ ${U.esc(CB.weaponName(m))}<br>🛡 ${U.esc(CB.armorName(m))} (${bon})<br>Spezial: ${c.special.name} — ${c.special.desc}</small></div><span class="tag">${S.party.includes(id) ? 'in Gruppe' : D.CAMP_ROLES[E().roleOf(id)].name}</span></div>`; }).join('');
    if (tab === 'inventar') { const k = Object.keys(S.inv).sort(); body = (k.length ? k.map((n) => { const it = D.ITEMS[n], usable = it.battle || it.torch;
      return `<div class="row"><div><b>${n} ×${S.inv[n]}</b><small>${it.desc}</small></div><span class="btns">${usable ? `<button data-a="use" data-v="${n}">Benutzen</button><button data-a="hot" data-v="${n}" class="${S.hotbar.includes(n) ? 'sel' : ''}">Hotbar</button>` : ''}</span></div>`; }).join('') : '<p class="note">Leer.</p>') +
      `<p class="note">Geld: ${S.money} · Kronkorken: ${S.inv['Kronkorken'] || 0} · Rohes Eisenerz: ${S.inv['Rohes Eisenerz'] || 0} · Dunkelstahl: ${S.inv['Dunkelstahl-Barren'] || 0} · Hotbar: ${S.hotbar.map((h, i) => `${i + 1} ${h || '—'}`).join(' · ')}</p>`; }
    if (tab === 'lager') body = rolesHtml(false);
    if (tab === 'ziele') body = `<p class="goal">${U.esc(objectiveBase())}</p>${qLines().map((l) => `<p class="note">• ${U.esc(l)}</p>`).join('')}<p class="note">${protectedNow() ? 'Ayat al-Kursi rezitiert — Schutz aktiv (nachts mit 2–3 Personen).' : 'Noch kein Schutz.'}<br>Tag ${S.day} von ${D.STORY.lastDay}, ${U.fmtClock(S)} Uhr. Kämpfe: ${S.stats.battles} · Vertrauen von Ustadh Idris: ${Math.round(S.trust)} · Verdacht: ${Math.round(S.suspicion || 0)} %${S.flags.riddle ? ' · Höhle 1 bezwungen' : ''}${S.flags.rootboar ? ' · Herz des Baumes bezwungen' : ''}</p>`;
    return `<div class="tabs">${tabs}</div>${body}`;
  }, { tab: (v) => (tab = v), use: (n) => useItem(n), hot: (n) => setHot(n), ...roleActs });
}

/* ============================================================ STORY: NPC talk */
function talkLeader() {
  const d = S.day, w = 'Ustadh Idris';
  if (S.flags.won) return say([{ who: w, text: 'Ihr habt das Lager gerettet. Möge Allah euch belohnen.' }]);
  if (S.flags.ev1 === 'outside1') return say([{ who: w, text: 'Geh zum Waldrand im Norden und sieh nach! Ich bringe die Kinder ins Moschee-Zelt!' }]);
  const t = { 1: ['Willkommen im Sommerzeltlager! Vierzehn Tage Wald, Gemeinschaft und Gebet.', 'Oben: Moschee-Zelt, Küchenzelt und das Sanitärhaus aus Holz. Links am Waldrand die sieben Teilnehmer-Zelte, unten links unsere Betreuer-Zelte — deins hat den Wimpel. Das Schmiede-Zelt steht rechts davon, Momo parkt ganz rechts, unten am See ist das Volleyballfeld.', 'Die schwarze Tafel hier neben mir hat die Aufgaben für heute. Und der Wald im Norden? Tagsüber gerne. Nachts bleibt jeder im Lager.'],
    2: ['Die Kinder wollen unbedingt Volleyball spielen. Schau mal an der Tafel, ob du hilfst.'],
    3: ['Heute Nacht bleibt jeder im Lager. Ich weiß nicht, was da draußen ist — aber ich mag es nicht.'],
    4: ['Yunus ist verschwunden. Ich habe die Eltern noch nicht angerufen — wir suchen zuerst selbst. Kein Wort zu den Campern.'],
    5: ['Nachts nur zu zweit oder dritt in den Wald, und nie ohne zu rezitieren. Und die Höhle im Nordwald … seht sie euch an. Mit Licht.'] }[d];
  if (t) return say(t.map((text) => ({ who: w, text })));
  if (d >= ST.revealDay) return say([{ who: w, text: S.flags.revealed ? 'Tarek … all die Jahre. Die Luke hinter dem Schmiede-Zelt führt hinunter. Holt Yunus zurück!' : 'Bleibt wachsam.' }]);
  const tr = S.trust >= D.TRUST.high ? ' Auf dich ist Verlass.' : S.trust < D.TRUST.low ? ' Ich weiß nicht mehr, was ich von dir halten soll.' : '';
  return say([{ who: w, text: `Kein Wort zu den Campern. Tagsüber Dungeons und Training, nachts zu zweit oder dritt in den Wald.${tr}` }]);
}
function talkTarek() { say([{ who: 'Tarek', text: D.DIALOG.tarek[(S.day + E().P.step) % D.DIALOG.tarek.length] }]); }
function talkCook() {
  const e = S.flags.ev1, g = D.STORY.gatherNeed;
  if (e === 'gather') return say([{ who: 'Koch Yasin', text: `Für die Suppe brauche ich ${g['Waldkräuter']} Waldkräuter und ${g['Waldpilze']} Waldpilze — ihr habt ${S.inv['Waldkräuter'] || 0} und ${S.inv['Waldpilze'] || 0}. Im Nordwald, an den glitzernden Stellen.` }]);
  if (e === 'cook') return cookSoup();
  if (flowOn()) return lockedMsg();
  say([{ who: 'Koch Yasin', text: 'Bring mir Zutaten aus dem Wald und ich zeig dir, was man daraus kocht.', choices: [{ t: 'Küche öffnen', f: kitchen }, { t: 'Später', f: null }] }]);
}
function cookSoup() {
  const g = D.STORY.gatherNeed; for (const [k, n] of Object.entries(g)) add(S.inv, k, -n); add(S.inv, 'Pilzsuppe', 1);
  S.party.forEach((id) => heal(id, 999)); applyBuff('soup'); hud();
  const B = R.BUFF.soup;
  say([{ who: 'Koch Yasin', text: 'Pilzsuppe — nach dem Rezept meiner Großmutter. Setzt euch und esst, solange sie heiß ist!' },
    { who: '★ Tutorial: Energie', text: 'Der blaue Balken ist eure Energie (max. 100). Außerhalb von Kämpfen lädt sie sich nur auf, während ihr lauft — wer stehen bleibt, regeneriert nichts. Sprinten (Umschalt) kostet Energie.' },
    { who: '★ Tutorial: Energie', text: `Im Kampf gibt es +${R.EN_REGEN} Energie pro Zug, beim Verteidigen +${R.EN_REGEN_DEFEND}. Spezialangriffe kosten ${R.SPECIAL_COST}.` },
    { who: '★ Tutorial: Mahlzeiten', text: `Gekochtes Essen stärkt euch. Die Pilzsuppe verstärkt 30 Minuten lang eure Energie-Regeneration: beim Laufen ${B.walk}× so schnell, im Kampf +${B.combat} pro Zug. Die Restzeit steht oben in der Leiste.` },
    { who: 'Koch Yasin', text: 'Eine Portion hab ich euch eingepackt. Das Rezept (2 Waldpilze, 1 Waldkräuter) könnt ihr ab jetzt selbst im Küchenzelt kochen.' }], startYusuf);
}
function startYusuf() {
  S.flags.ev1 = 'clearing'; hud();
  const P = E().P, m = E().map, spot = [[P.x - 1, P.y], [P.x + 1, P.y], [P.x, P.y + 1], [P.x, P.y - 1]].find(([x, y]) => !E().blockedAt(x, y)) || [P.x, P.y + 1], door = m.warps[0];
  ui().setMode('cutscene');
  E().startCutscene({ dur: 2200, runners: [{ pal: D.PAL.yusuf, sx: door.x, sy: door.y - 1, tx: spot[0], ty: spot[1] }], done: () => {
    ui().setMode('map'); E().setExtra([{ map: m.id, id: 'yusuf', x: spot[0], y: spot[1], pal: D.PAL.yusuf, dir: 'up', name: 'Onkel Yusuf' }]);
    say([{ who: 'Onkel Yusuf (Hausmeister)', text: 'Da seid ihr ja — ich brauche euch, sofort! In der Westlichen Lichtung sind letzte Nacht Bäume umgestürzt, quer über den Weg zur Quelle.' },
      { who: 'Onkel Yusuf', text: 'Ohne Wasser kein Wudu und kein Kochen. Das hat Vorrang vor allem anderen! Die Axt steckt dort im Baumstumpf.' },
      { text: '★ Neues Gebiet: Westliche Lichtung — aus dem Lager oben links, am Moschee-Zelt vorbei nach Westen.' }], () => E().setExtra([]));
  } });
}
function talkSmith() {
  if (flowOn()) return lockedMsg();
  say([{ who: 'Schmied Mustafa', text: 'Ein Löffel ist auch eine Waffe, wenn man ihn richtig schmiedet — und eine Schürze eine Rüstung. Fackeln mache ich aus Feuerholz. Was soll’s sein?', choices: [{ t: 'Schmiede öffnen', f: forge }, { t: 'Später', f: null }] }]);
}
function talkSage(n) {
  const who = n === 1 ? 'Scheich Harun' : 'Scheich Mahmud', e = S.flags.ev1;
  if (e === 'chosen') return n === 1 ? recite() : say([{ who, text: 'Scheich Harun leitet die Rezitation. Geht gemeinsam zu ihm.' }]);
  if (e === 'inside') return say([{ who, text: 'Ruhig. Erst einmal durchatmen.' }]);
  if (n === 2 && e === 'done') return say([{ who, text: 'Ayat al-Kursi, al-Falaq und an-Nas — bewahrt sie im Herzen. Brauchst du eine Aufgabe?', choices: [{ t: 'Spezielle Aufgabe erbitten', f: sageTask }, { t: 'Nur grüßen', f: null }] }]);
  if (protectedNow()) return say([{ who, text: n === 1 ? 'Rezitiert vor jeder Nacht gemeinsam. Geht nie allein — zu zweit oder dritt hält der Schutz die unsichtbaren Dschinn fern.' : 'Ayat al-Kursi, al-Falaq und an-Nas. Bewahrt sie im Herzen, nicht nur auf der Zunge.' }]);
  say([{ who, text: 'Möge dieses Lager euch näher zueinander und zu Allah bringen. Komm jederzeit vorbei.' }]);
}
function recite() {
  const comp = CH[S.party[1]].name, me = CH[S.chosen].name, pages = [{ who: 'Scheich Harun', text: `${me}, ${comp} — setzt euch zu mir. Bevor ihr hinausgeht, sucht ihr gemeinsam Zuflucht bei Allah.` }];
  D.AYAT.forEach(([ar, de], i) => pages.push({ who: `Ihr rezitiert gemeinsam · Ayat al-Kursi (2:255), Teil ${i + 1}/${D.AYAT.length}`, text: `„${ar}“ — ${de}` }));
  const g = D.STORY.gatherNeed;
  pages.push({ who: 'Scheich Harun', text: 'Und dazu die Suren al-Falaq und an-Nas. Jetzt seid ihr nicht allein da draußen.' },
    { text: '★ Schutz aktiv: Unsichtbare Dschinn halten sich fern, solange ihr mindestens zu zweit seid. Sie können nur noch durch Besessene angreifen — nachts −15 % Gegner-ATK.' },
    { who: 'Scheich Harun', text: 'Bei Tag ist der Wald sicher. Koch Yasin braucht Waldkräuter und Waldpilze für eine kräftigende Suppe — geht gemeinsam sammeln.' },
    { text: `★ Aufgabe: Sammelt im Nordwald ${g['Waldkräuter']} Waldkräuter und ${g['Waldpilze']} Waldpilze (glitzernde Stellen).` });
  S.flags.ayat = 4; S.flags.ev1 = 'gather';
  say(pages, () => { hud(); checkGather(); });
}
function checkGather() {
  const g = D.STORY.gatherNeed; if (S.flags.ev1 !== 'gather' || Object.entries(g).some(([k, n]) => (S.inv[k] || 0) < n)) return;
  S.flags.ev1 = 'cook'; hud(); say([{ text: '★ Genug gesammelt! Bringt die Zutaten zu Koch Yasin in der Lagerküche.' }]);
}
function talkSaver() {
  if (eventOn() || flowOn()) return say([{ who: 'Der Speicher-Weise', text: 'Nicht jetzt — erst wenn diese Aufgabe erledigt ist.' }]);
  const slots = listSlots().filter((s) => !s.auto && !s.legacy);
  say([{ who: 'Der Speicher-Weise', text: 'Was gewesen ist, schreibe ich nieder. Auf welches Blatt?', choices: [...slots.map((sl) => ({ t: `${sl.name}${sl.has && sl.meta ? ` (überschreibt Tag ${sl.meta.day})` : ' (leer)'}`,
    f: () => say([{ who: 'Der Speicher-Weise', text: save(sl.id) ? `Niedergeschrieben: Tag ${S.day}, ${U.fmtClock(S)} Uhr — ${sl.name}.` : 'Meine Feder versagt — dieser Browser erlaubt kein Speichern.' }]) })),
  { t: 'Etwas aufschlagen (Laden)', f: () => ui().openPause('load') }, { t: 'Nichts', f: null }] }]);
}
function talkSaleh() { say([{ who: 'Bruder Saleh', text: S.day >= 5 ? 'Wer da draußen zu Boden geht, landet hier bei mir. Nehmt Fackeln mit und esst vorher etwas Ordentliches. Fundsachen der Kinder kommen in die Kiste da hinten.' : 'Hier im Sanitätszelt flicke ich alle wieder zusammen. Hoffentlich brauchst du mich nicht.' }]); }
function talkYusuf() { say([{ who: 'Onkel Yusuf', text: S.flags.stacked ? 'Die Quelle fließt wieder. Holz aus dem Stapel darf sich jeder nehmen, der für Koch Yasin trägt.' : 'Die Stämme müssen weg, sonst kommt niemand zur Quelle.' }]); }
function talkBoss() {
  say([{ who: 'Tarek', text: 'Ihr habt es also hier runter geschafft.' },
    { who: 'Tarek', text: 'Vor fünfzehn Jahren war ich Camper hier. Sie haben mich nachts im Wald zurückgelassen, als Mutprobe. Niemand kam. Niemand hat mir danach geglaubt, was ich dort gehört habe.' },
    { who: 'Tarek', text: 'Ich habe zugehört. Sie haben mir geantwortet. Seit dem ersten Tag bereite ich diesen Bunker vor — dieses Lager soll niemandem mehr etwas bedeuten.' },
    { who: CH[S.chosen].name, text: 'Lass Yunus gehen, Tarek. Was dir passiert ist, war Unrecht — aber nicht seine Schuld.' },
    { who: 'Tarek', text: 'Zu spät!' }], () => {
    const avg = S.party.reduce((s, id) => s + S.members[id].lvl, 0) / S.party.length, k = U.clamp(0.55 + 0.45 * avg / 9, 0.6, 1.15);
    const boss = CB.mkEnemy('traitor', 1); boss.maxhp = boss.hp = Math.round(boss.hp * k); boss.atk *= k;
    startBattle([boss], { bg: 'bunker', boss: true, onWin: winGame });
  });
}
const TALK = {
  idris: talkLeader, harun: () => talkSage(1), mahmud: () => talkSage(2), saver: talkSaver, saleh: talkSaleh, yasin: talkCook, mustafa: talkSmith, yusuf: talkYusuf,
  momo: () => (eventOn() ? null : flowOn() ? lockedMsg() : say([{ who: 'Momo', text: 'Na, Hunger? Bis zum nächsten Supermarkt ist es weit.', choices: [{ t: 'Kofferraum ansehen', f: kiosk }, { t: 'Nein danke', f: null }] }])),
  dealer: talkDealer, angler: talkAngler, tarek: talkTarek, tarekboss: talkBoss, hermit: () => E().talkHermit(),
  yunus: () => say([{ who: 'Yunus', text: 'Holt mich hier raus … bitte!' }]),
};
function talk(n) {
  if (n.friend || (CH[n.id] && n.id !== S.chosen)) return talkFriend(n.id);
  if (n.kid) { const pool = night() ? D.DIALOG.kidsNight : D.DIALOG.kidsDay; return say([{ who: n.name, text: pool[(S.day + n.name.length) % pool.length] }]); }
  (TALK[n.id] || (() => say([{ who: n.name, text: '…' }])))();
}

/* ============================================================ STORY: first night & guided chain */
function rest(o) {
  if (eventOn() || flowOn()) return say([`Jetzt ist keine Zeit zum Ausruhen. Ziel: ${objective()}`]);
  if (!S.flags.ev1 && S.day >= ST.firstNightDay && night()) return say([{ who: 'Dein Bett', text: 'Ein langer Tag. Schlafen legen? (HP und Energie werden aufgefüllt.)', choices: [{ t: 'Schlafen legen', f: firstSleep }, { t: 'Noch nicht', f: null }] }]);
  if (!S.flags.ev1 && S.day >= ST.firstNightDay) return say([{ who: 'Dein Bett', text: 'Noch ist es hell. Ruh dich bis zum Abend aus — oder mach ein kurzes Nickerchen.', choices: [{ t: 'Bis zum Abend ausruhen (→ 20:00)', f: () => ui().fade(() => { S.clock = D.TIME.restUntilEvening; healAll(R.EN_MAX); E().refreshNpcs(); hud(); }) }, { t: D.NAP.text, f: E().nap }, { t: 'Lieber nicht', f: null }] }]);
  if (S.flags.ev1 === 'armed') return say(['Draußen stimmt etwas nicht. Du musst nachsehen!']);
  const opts = night() ? [{ t: `Schlafen bis Tag ${S.day + 1}`, f: () => ui().fade(() => sleepToMorning()) }]
    : [{ t: 'Bis zum Abend ausruhen (→ 20:00)', f: () => ui().fade(() => { S.clock = D.TIME.restUntilEvening; healAll(R.EN_MAX); E().spawnMobs(); E().refreshNpcs(); hud(); toast(nightIntro()); }) },
       { t: D.NAP.text, f: E().nap }];
  opts.push({ t: 'Lieber nicht', f: null });
  say([{ who: 'Dein Bett', text: night() ? 'Schlafen füllt HP und Energie der ganzen Gruppe auf. Morgen früh geht es weiter.' : 'Ausruhen füllt HP und Energie auf und lässt die Zeit bis zum Abend verstreichen. Ein Nickerchen kostet keine Zeit.', choices: opts }]);
}
function firstSleep() {
  ui().fade(() => { healAll(R.EN_MAX); S.clock = 23 * 60; S.flags.ev1 = 'armed'; hud();
    say(['Du legst dich schlafen. Das Lager wird still …', '… bis dich etwas hochschrecken lässt. Draußen stimmt etwas nicht.', { text: '★ Kapitel 2 · Verlasse dein Zelt.' }], hud); });
}
function startFirstNight() {
  S.flags.ev1 = 'flee'; hud();
  say(['Du trittst vor das Zelt. Stockdunkel — dunkler als jede Nacht zuvor. Das Lagerfeuer ist erloschen.', 'Überall Schreie! „Hilfe!“ — „Was ist das?!“', 'Camper und Betreuer rennen kopflos zum Moschee-Zelt.'], () => {
    S.flags.ev1 = 'running'; ui().setMode('cutscene');
    const runners = E().npcs.filter((n) => n.id !== 'idris').map((n) => ({ pal: n.pal, sx: n.x, sy: n.y, tx: 12, ty: 8, vanish: true }));
    const P = E().P; for (let i = 0; i < 5; i++) runners.push({ pal: D.KIDS[i].pal, sx: U.clamp(P.x - 6 + i * 3, 3, 38), sy: U.clamp(P.y + 3 - (i % 3), 3, 36), tx: 12, ty: 8, vanish: true });
    E().setExtra([]); E().refreshNpcs();
    E().startCutscene({ dur: 2000, runners, done: endFlee });
  });
}
function endFlee() {
  S.flags.ev1 = 'outside1'; S.flags.armed = true; ui().setMode('map'); E().refreshNpcs(); hud();
  const me = CH[S.chosen];
  say([{ who: 'Ustadh Idris', text: `Alle ins Moschee-Zelt! ${me.name}, du bist der Erfahrenste hier draußen. Sieh am Waldrand im Norden nach, was da los ist!` },
    { text: `★ Du greifst zum Erstbesten, das herumliegt: ${me.weapons[0]}.` }]);
}
function firstNightTrigger() {
  say(['Am Waldrand ist es totenstill.', 'Dann: kalter Atem in deinem Nacken. Du drehst dich um — niemand da.'], () =>
    startBattle([CB.mkEnemy('jinn', 1)], { bg: 'forest', noFlee: true, koText: 'Eine ominöse Gestalt hat dich K.O. geschlagen.', onEnd: koScene }));
}
function koScene() {
  S.flags.ev1 = 'ko';
  ui().fade(() => {
    healAll(60); S.day = 4; S.clock = D.TIME.start; S.flags.ev1 = 'inside';
    const [x, y] = freeNear('mosque', [[5, 8], [4, 8], [6, 7]]); E().enterMap('mosque', x, y, 'up');
    const fr = friendsOf();
    say([{ text: 'Du kommst langsam zu dir. Durch die Zeltbahnen des Moschee-Zelts fällt Morgenlicht.' },
      { who: 'Bruder Saleh', text: 'Wir haben dich gestern Nacht hereingezogen. Du warst eiskalt — aber du lebst, alhamdulillah.' },
      { who: 'Ustadh Idris', text: 'Und Yunus … Yunus ist verschwunden. Sein Schlafsack war leer, als wir die Kinder gezählt haben.' },
      { text: '★ Kapitel 3 · Tag 4.' },
      { text: 'Die Zeltplane fliegt auf: Deine vier Freunde stürmen herein — sie hatten draußen nach versprengten Campern gesucht.' },
      { who: CH[fr[0]].name, text: 'Was ist da draußen passiert? Wir kommen mit!' },
      { who: 'Ustadh Idris', text: 'Nur einer geht mit. Die anderen bleiben hier und schützen die Kinder. Wer begleitet dich?', choices: fr.map((id) => ({ t: `${CH[id].name} · ${CH[id].role}`, f: () => pickCompanion(id) })) }]);
  });
}
function pickCompanion(id) {
  const c = CH[id];
  S.party = [S.chosen, id]; unlock(id); S.flags.ev1 = 'chosen'; E().P.trail = []; E().refreshNpcs(); hud();
  say([{ who: c.name, text: `Ich bin dabei. ${c.weapons[0]} hab ich mir schon geschnappt.` },
    { who: 'Ustadh Idris', text: 'Niemand geht ohne Schutz hinaus. Sucht gemeinsam Zuflucht bei Allah — Scheich Harun wartet vorne.' },
    { text: `★ ${c.name} (${c.role}) ist beigetreten. Sprecht gemeinsam mit Scheich Harun.` }], hud);
}
function finishClearing() {
  if (S.flags.ev1 !== 'clearing') return reward(15, 10, 'Holz gestapelt');
  S.money += 20; add(S.inv, 'Feuerholz-Scheit', 2);
  say([{ who: 'Onkel Yusuf', text: 'Masha’Allah! Der Weg zur Quelle ist frei. Hier, 20 Geld und zwei Feuerholz-Scheite — und danke.' },
    { text: 'Die Sonne versinkt hinter den Baumkronen. Ohne dass ihr es gemerkt habt, ist es Abend geworden.' },
    { who: 'Onkel Yusuf', text: 'Ustadh Idris sagt, ihr sollt heute Nacht gemeinsam in den Wald. Rezitiert vorher — und kommt heil zurück.' }], () => ui().fade(() => {
    S.clock = 20 * 60 + 30; S.flags.ev1 = 'expedition'; S.expSteps = 0; E().enterMap('forest_1', 17, 26, 'up'); hud();
    say([{ text: 'Am Waldrand rezitiert ihr gemeinsam Ayat al-Kursi, al-Falaq und an-Nas.' },
      { text: '★ Eure erste geschützte Nachtexpedition. Die unsichtbaren Dschinn halten sich fern — angreifen können sie nur durch Besessene, und die sind geschwächt (−15 % ATK).' }]);
  }));
}
function firstExpeditionFight() {
  say(['Ein Knacken im Unterholz. Zwei Wölfe treten aus dem Dunkel — gewöhnliche Wölfe, bis auf die tiefrot glühenden Augen.'], () =>
    startBattle([CB.mkEnemy('wolf', 1), CB.mkEnemy('wolf', 1)], { bg: 'forest', recited: true, noFlee: true, onEnd: (win) => {
      S.flags.ev1 = 'done'; hud();
      const t = ['Was immer da draußen ist: Es erreicht euch nicht direkt — nur durch Besessene.', { text: 'Von jetzt an seht ihr sie kommen: Besessene streifen sichtbar durch den Wald — tiefrote Augen, und kurz bevor sie angreifen, zucken sie. Wer sie berührt, muss kämpfen.' },
        { who: 'Ustadh Idris (am Feuer)', text: 'Kein Wort zu den Campern. Nur wir, die Weisen und ihr wisst Bescheid.' }, { text: '★ Erste Expedition geschafft. Erkundet weiter oder schlaft in deinem Zelt. Morgen beginnt Kapitel 4.' }];
      const after = () => { autosave('chainDone'); E().spawnMobs(); hud(); };
      if (win) return say(['Die Wölfe brechen zusammen. Stille.', ...t], after);
      koRespawn({ text: 'Man hat euch bewusstlos hergebracht. Beim nächsten Mal esst vorher etwas Ordentliches.', noDrop: true, then: after });
    } }));
}
function oneShot() {
  say(['Kaum hast du ein paar Schritte in den Wald gemacht, wird die Luft eiskalt.', 'Kein Laut. Kein Schatten. Etwas Unsichtbares reißt dich von den Füßen.', '— K.O. —'], () =>
    koRespawn({ loc: { map: E().map.id, x: E().P.x, y: E().P.y }, text: 'Allein oder ohne Rezitation schützt dich nichts da draußen. Nimm Freunde mit — zu zweit oder zu dritt — und rezitiert gemeinsam.' }));
}
/* ---- K.O.: Geldbeutel (verdeckte Würfe), Erwachen im Sanitätsbereich; erstes K.O. ab Tag 4 = Story-Block 2 ---- */
function dropMoney(loc) {
  const pLose = 0.75 + Math.random() * 0.10;
  if (S.day < 4 || S.flags.ev1 !== 'done') return null;                    // Geldverlust erst nach dem Tag-4-Bogen
  if (!loc || S.money <= 0 || Math.random() >= pLose) return 'Glück im Unglück: Dein Geldbeutel steckt noch in der Tasche.';
  const amt = Math.max(1, Math.round(S.money * (0.30 + Math.random() * 0.40))), old = S.drop;
  S.money -= amt; S.drop = { map: loc.map, x: loc.x, y: loc.y, amount: amt };
  return `Beim Sturz sind dir ${amt} Geld aus der Tasche gefallen. Der Beutel liegt noch dort, wo ihr K.O. gegangen seid (${M().get(loc.map).name}).${old ? ` Den alten Beutel mit ${old.amount} Geld findet jetzt niemand mehr.` : ''} Holt ihn, bevor alles weg ist.`;
}
function pickUpMoney() {
  const d = S.drop, keep = Math.round(d.amount * (0.35 + Math.random() * 0.65)), lost = d.amount - keep;
  S.money += keep; S.drop = null; hud();
  say([{ text: `Da liegt euer Geldbeutel! ${keep} Geld sind noch drin${lost ? ` — ${lost} Geld sind im Wald verloren gegangen` : ', es fehlt nichts'}.` }]);
}
function koRespawn({ loc, text, noDrop, then }) {
  const dropText = noDrop ? null : dropMoney(loc), wasNight = night();
  ui().fade(() => {
    E().torchInfo().on && E().torchToggle();
    const [x, y] = freeNear('hut2', [[4, 4], [2, 4], [6, 4], [4, 5]]);
    E().enterMap('hut2', x, y, 'up');
    const finish = () => { then && then(); };
    const pages = [{ who: 'Bruder Saleh', text }, ...(dropText ? [{ text: dropText }] : [])];
    if (wasNight) { S.clock = D.TIME.wakeUp; healAll(30); say(pages, () => newDay(finish)); }
    else { S.clock = Math.min(S.clock + 120, D.TIME.nightStart - 1); healAll(30); hud(); say(pages, finish); }
  });
}


function bunkerGate() {
  if (S.flags.won) { say(['Der Bunker ist still. Ihr habt hier nichts mehr zu tun.']); return false; }
  setTimeout(() => say(['Die Luke knarrt. Eine rostige Leiter führt hinab.', 'Kaum seid ihr unten, kracht die Luke zu. Ein Riegel schnappt von außen.', 'Gefangen im Bunker.'], () => autosave('bunkerEntered')), 0);
  return true;
}
function winGame() {
  S.flags.won = true; E().refreshNpcs();
  say(['Tarek sinkt zu Boden. Die Schatten im Bunker lösen sich auf wie Rauch.', 'Yunus stolpert aus dem Käfig und klammert sich an euch.', 'Draußen bricht Ustadh Idris die Luke auf. Morgenlicht fällt in den Schacht.'], () => endScreen(true));
}
function badEnd() { S.flags.ended = true; say(['Der fünfzehnte Morgen. Die Eltern kommen, das Lager wird aufgelöst.', 'Tarek ist mit den Jinn verschwunden. Yunus bleibt vermisst.'], () => endScreen(false)); }
function endScreen(good) {
  const lv = S.party.map((id) => `${CH[id].name} Lv ${S.members[id].lvl}`).join(' · ');
  if (good) autosave('won');
  ui().panel(good ? 'Das Lager ist gerettet' : 'Das Lager ist verloren', () => `<p class="goal">${good ? `Am Tag ${S.day} habt ihr Yunus befreit und Tarek gestellt.` : 'Vierzehn Tage sind vorüber.'}</p><p class="note">${lv}<br>Kämpfe: ${S.stats.battles} · Besiegte Besessene: ${S.stats.kills}</p>
    <div class="btns">${good ? '<button data-a="go">Weiterspielen</button>' : '<button data-a="load">Spielstand laden</button>'}<button data-a="title">Zum Hauptmenü</button></div>`,
  { go: () => ui().closePanel(), load: () => { ui().closePanel(); ui().showTitle(true); }, title: () => { ui().closePanel(); ui().showTitle(); } });
}

/* ============================================================ QUESTS */
function qState() {
  if (!S.q) S.q = { active: {}, specialDone: [], daily: { day: S.day, finished: [], marks: {} } };
  if (S.q.daily.day !== S.day) { for (const id in S.q.active) if (Q[id].board) delete S.q.active[id]; S.q.daily = { day: S.day, finished: [], marks: {} }; }
  return S.q;
}
const qStep = (id) => Q[id].steps[S.q.active[id].step];
const marked = (id) => !!(S && qState().daily.marks[id]);
function qStart(id) {
  qState().active[id] = { step: 0, done: [], kills: 0 };
  say([{ who: Q[id].dungeon ? '★ Questreihe' : Q[id].special ? 'Spezielle Aufgabe' : 'Aufgabe', text: `${Q[id].name} — Schritt 1/${Q[id].steps.length}: ${qStep(id).label}.` }], () => { hud(); qReach(); });
}
function qTargets() { const q = qState(), out = new Set(); for (const id in q.active) { const st = qStep(id); if (st.t === 'spot') st.ids.filter((x) => !q.active[id].done.includes(x)).forEach((x) => out.add(x)); } return out; }
const missing = (take) => Object.entries(take || {}).filter(([k, n]) => (S.inv[k] || 0) < n).map(([k, n]) => `${n - (S.inv[k] || 0)}× ${k}`);
const giveAll = (o) => { for (const [k, n] of Object.entries(o || {})) add(S.inv, k, n); };
const takeAll = (o) => { for (const [k, n] of Object.entries(o || {})) add(S.inv, k, -n); };
function qAdvance(id, msg) {
  const a = S.q.active[id], def = Q[id], st = def.steps[a.step];
  if (st.give && st.t !== 'spot') giveAll(st.give);
  if (st.take) takeAll(st.take);
  a.step++; a.done = []; a.kills = 0;
  if (a.step >= def.steps.length) {
    delete S.q.active[id]; (def.board ? S.q.daily.finished : S.q.specialDone).push(id);
    const r = def.reward, mult = def.board ? (S.trust < D.TRUST.low ? D.TRUST.lowRewardMult : S.trust >= D.TRUST.high ? D.TRUST.highRewardMult : 1) : 1, money = Math.round(r.money * mult);
    if (def.board) S.trust = Math.min(100, S.trust + D.TRUST.questGain);
    if (id === 'volleyball') S.flags.netUp = true;
    if (id === 'baum') S.flags.mapFound = true;
    const items = Object.entries(r.items || {}); items.forEach(([k, n]) => add(S.inv, k, n));
    const next = def.dungeon && Object.keys(Q).find((k) => Q[k].after === id);
    return say([...(msg ? [{ text: msg }] : []), { text: `★ Erledigt: ${def.name} — +${r.xp} XP, +${money} Geld${items.length ? ', ' + items.map(([k, n]) => `${n}× ${k}`).join(', ') : ''}.` }], () => { reward(r.xp, money, def.name); autosave('quest'); if (next) qStart(next); });
  }
  say([...(msg ? [{ text: msg }] : []), { text: `${def.name} — Schritt ${a.step + 1}/${def.steps.length}: ${qStep(id).label}.` }], () => { hud(); qReach(); qItems(); });
}
function qSpot(spotId) {
  const q = qState();
  for (const id in q.active) { const st = qStep(id), a = q.active[id];
    if (st.t === 'spot' && st.ids.includes(spotId) && !a.done.includes(spotId)) {
      const miss = missing(st.take); if (miss.length) { say([`Dafür fehlt dir noch: ${miss.join(', ')}.`]); return true; }
      a.done.push(spotId); q.daily.marks[spotId] = true; if (st.give) giveAll(st.give);
      if (a.done.length >= st.ids.length) qAdvance(id, st.msg); else toast(`${st.msg} (${a.done.length}/${st.ids.length})`);
      hud(); return true; } }
  return false;
}
function qNpc(npcId) {
  if (!S || eventOn() || flowOn()) return false; const q = qState();
  for (const id in q.active) { const st = qStep(id), a = q.active[id];
    if (st.t === 'npc' && st.id === npcId) { const miss = missing(st.take); if (miss.length) { say([{ text: `${Q[id].name}: Dir fehlt noch ${miss.join(', ')}.` }]); return true; } qAdvance(id, st.msg); return true; }
    if (st.t === 'npcs' && st.ids.includes(npcId) && !a.done.includes(npcId)) { a.done.push(npcId);
      if (a.done.length >= st.ids.length) qAdvance(id, st.msg); else say([{ text: `${D.NPCS[npcId].name} liest im Schlafsack — alles in Ordnung. (${a.done.length}/${st.ids.length})` }]); return true; } }
  return false;
}
function qFlag(flag) { if (!S.q) return; for (const id in S.q.active) { const st = qStep(id); if (st.t === 'flag' && st.flag === flag) return qAdvance(id, null); } }
function qItems() { if (!S || !S.q) return; for (const id in S.q.active) { const st = qStep(id); if (st.t === 'item' && (S.inv[st.item] || 0) >= st.n) return qAdvance(id, `${st.n}× ${st.item} beisammen.`); } }
function qKills(n) { const q = qState(); for (const id in q.active) { const st = qStep(id), a = q.active[id]; if (st.t !== 'kills') continue; a.kills += n;
  if (a.kills >= st.n) setTimeout(() => qAdvance(id, 'Genug für heute Nacht.'), 0); else toast(`${Q[id].name}: ${a.kills}/${st.n}`); } }
function qReach() { if (!S.q || !E().map) return; for (const id in S.q.active) { const st = qStep(id); if (st.t === 'reach' && st.map === E().map.id) return qAdvance(id, 'Hier ist es.'); } }
function qLines() { const q = qState(); return Object.keys(q.active).map((id) => { const st = qStep(id), a = q.active[id];
  return `${Q[id].name} (${a.step + 1}/${Q[id].steps.length}): ${st.label}${(st.t === 'spot' || st.t === 'npcs') && st.ids.length > 1 ? ` — ${a.done.length}/${st.ids.length}` : st.t === 'kills' ? ` — ${a.kills}/${st.n}` : st.t === 'item' ? ` — ${Math.min(st.n, S.inv[st.item] || 0)}/${st.n}` : ''}`; }); }
function board() {
  if (flowOn()) return lockedMsg(); if (eventOn()) return;
  const q = qState(), sageNext = () => D.SPECIAL_ORDER.find((id) => q.active[id]) || D.SPECIAL_ORDER.find((id) => !q.specialDone.includes(id));
  ui().panel('Aufgabentafel', () => {
    const cards = D.BOARD_ORDER.map((id) => { const d = Q[id];
      if (d.sage) { const s = sageNext(), act = s && q.active[s];
        return `<div class="qcard sage"><i>${d.icon}</i><b>${d.name}</b><small>${s ? `${Q[s].name}${act ? ` — Schritt ${act.step + 1}/${Q[s].steps.length}` : ''}` : 'Alle Aufgaben der Weisen erledigt.'}</small><button data-a="sage" ${s && !act && !night() ? '' : 'disabled'}>${act ? 'läuft' : 'Bei Scheich Mahmud'}</button></div>`; }
      const done = q.daily.finished.includes(id), act = q.active[id], st = act ? qStep(id) : null;
      return `<div class="qcard ${done ? 'done' : act ? 'act' : ''}"><i>${d.icon}</i><b>${d.name}</b><small>${done ? 'Heute erledigt ✓' : act ? `Schritt ${act.step + 1}/${d.steps.length}: ${U.esc(st.label)}` : d.steps.map((s) => U.esc(s.label)).join(' → ')}</small>
        <span class="rw">+${d.reward.xp} XP · +${d.reward.money} G</span><button data-a="take" data-v="${id}" ${done || act || night() ? 'disabled' : ''}>${done ? 'erledigt' : act ? 'läuft' : 'Übernehmen'}</button></div>`; }).join('');
    return `<div class="qboard">${cards}</div><p class="note">${night() ? 'Nachts werden keine neuen Aufgaben vergeben.' : 'Aufgaben gelten für heute und lassen sich gleichzeitig erledigen.'} Vertrauen von Ustadh Idris: ${Math.round(S.trust)}.${S.unlocked.length > 1 ? ' <button data-a="group">Gruppe & Lager-Routinen</button>' : ''}</p>`;
  }, { take: (id) => { ui().closePanel(); qStart(id); }, sage: () => { ui().closePanel(); sageTask(); }, group: () => groupPanel() });
}
function sageTask() {
  const q = qState(), act = D.SPECIAL_ORDER.find((id) => q.active[id]);
  if (act) return say([{ who: 'Scheich Mahmud', text: `Du bist noch mit „${Q[act].name}“ beschäftigt: ${qStep(act).label}.` }]);
  const next = D.SPECIAL_ORDER.find((id) => !q.specialDone.includes(id));
  if (!next) return say([{ who: 'Scheich Mahmud', text: 'Mehr habe ich im Moment nicht für dich. Du hast viel geleistet.' }]);
  say([{ who: 'Scheich Mahmud', text: D.SPECIAL_INTRO[next], choices: [{ t: `Annehmen: ${Q[next].name}`, f: () => qStart(next) }, { t: 'Später', f: null }] }]);
}

/* ============================================================ BATTLE GLUE */
function startBattle(foes, opt = {}) {
  foes = foes.map((f) => (f.side ? f : CB.mkEnemy(f.key, f.lvl)));
  const solo = foes.find((f) => D.ENEMIES[f.key].solo); if (solo && foes.length > 1) foes = [solo];
  S.stats.battles++;
  const P = E().P, mapId = E().map.id;
  opt.loc = { map: mapId, x: P.x, y: P.y };
  if (opt.recited == null) opt.recited = night() && protectedNow();
  const A = S.admin || {};
  const B = new CB.Battle(S.party.map((id) => S.members[id]), foes, { recited: opt.recited, inv: S.inv, allyHelp: opt.allyHelp, noFlee: !!(opt.noFlee || opt.boss), enBonus: buffCombat(), onBuff: applyBuff, god: !!A.god, infEnergy: !!A.infEnergy });
  ui().battle(B, opt, {
    result: (win, fled) => {
      const benched = S.unlocked.filter((id) => !S.party.includes(id)).map((id) => S.members[id]), r = B.finish(win ? benched : []);
      if (win) { S.money += r.money; r.drops.forEach((d) => add(S.inv, d)); S.stats.kills += foes.length; if (night() && outdoorNight(mapId)) qKills(foes.length); }
      return fled ? ['Ihr seid entkommen.', 'Keine Beute — aber alle sind noch auf den Beinen.']
        : win ? [`Sieg! +${r.xp} XP für jeden, +${r.money} Geld.`, r.drops.length ? `Beute: ${r.drops.join(', ')}.` : '', ...r.msgs, benched.length ? 'Freunde im Lager trainieren mit (+50 % XP).' : '']
          : opt.koText ? [opt.koText] : opt.onEnd ? ['Ihr geht zu Boden …'] : ['Eure Gruppe ist K.O. …', 'Ihr erwacht im Sanitätsbereich.'];
    },
    close: (win, fled) => {
      hud();
      if (fled) return opt.onFled && opt.onFled();
      if (opt.onEnd) return opt.onEnd(win);
      if (win) { opt.onWin && opt.onWin(); hud(); return; }
      opt.onLose && opt.onLose();
      koRespawn({ loc: opt.loc, text: 'Man hat euch bewusstlos hergebracht. Ruht euch aus und kocht euch etwas Stärkendes.' });
    },
  });
}

/* ============================================================ WORLD HOOKS */
function gate(name) {
  const e = S.flags.ev1, A = S.admin || {};
  if (name === 'forest') {
    if (['cook', 'clearing'].includes(e)) { lockedMsg(); return false; }
    if (!night() || A.noclip) return true;
    if (!e || e === 'armed') { say(['Nachts bleibt jeder im Lager. Ustadh Idris hat es allen eingeschärft.']); return false; }
    if (eventOn()) { say(['Nicht jetzt.']); return false; }
    if (!protectedNow() || S.party.length < 2) { setTimeout(oneShot, 0); return true; }
    return true;
  }
  if (name === 'mosqueOut' && ['inside', 'chosen'].includes(e)) { say([e === 'inside' ? 'Erst einmal zu dir kommen. Ustadh Idris will mit dir reden.' : 'Niemand geht ohne Schutz hinaus. Sprecht zuerst mit Scheich Harun.']); return false; }
  if (name === 'mosqueIn' && ['flee', 'running', 'outside1'].includes(e)) { say(['Drinnen kauern die Kinder. Ustadh Idris hält die Plane zu: „Erst nachsehen — Waldrand im Norden!“']); return false; }
  if (name === 'hutLocked') { if (S.flags.revealed || A.noclip) return true; toast('Tareks Zelt ist mit einem Vorhängeschloss verschlossen.'); return false; }
  if (name === 'cave') {
    if (!A.noclip && (e !== 'done' || S.day < ST.caveFromDay)) { say(['Ein Loch im Waldboden, Steinstufen führen hinab. Kalte Luft steigt herauf. Noch nicht — ohne Licht und ohne Plan wäre das Wahnsinn.']); return false; }
    if (!E().torchInfo().on && !S.flags.caveHint) { S.flags.caveHint = true; setTimeout(() => say(['Mit jedem Schritt wird es dunkler. Ohne Fackel siehst du die Besessenen erst, wenn sie direkt vor dir stehen.', { text: '★ T zündet eine Fackel an. Fackeln gibt es bei Schmied Mustafa und bei Momo.' }]), 0); }
    return true; }
  if (name === 'tree') { if (!S.flags.treeHint) { S.flags.treeHint = true; setTimeout(() => say(['Im Inneren des Baumes riecht es nach Erde und Harz. Wurzeln bilden Gänge, so weit das Licht reicht.']), 0); } return true; }
  if (name === 'bunker') return bunkerGate();
  if (name === 'bunkerOut') { if (S.flags.won || A.noclip) return true; say(['Die Luke ist von außen verriegelt.']); return false; }
  return true;
}
function onEnterMap(m) {
  if (!S) return;
  if (m.id === 'camp' && S.flags.ev1 === 'armed') setTimeout(startFirstNight, 0);
  qReach(); hud();
}
function onArrive(m, x, y) {
  const e = S.flags.ev1;
  if (m.id === 'camp' && e === 'outside1' && y <= 3 && x >= 17 && x <= 24) { firstNightTrigger(); return true; }
  if (m.id === 'forest_1' && e === 'expedition' && ++S.expSteps >= 6) { S.expSteps = -999; firstExpeditionFight(); return true; }
  const tr = m.triggers && m.triggers.find((q) => q.x === x && q.y === y && !S.flags[q.id]);
  if (tr) { say([tr.text], () => startBattle(tr.foes.map(([k, l]) => ({ key: k, lvl: l })), { bg: 'bunker', onWin: () => (S.flags[tr.id] = true) })); return true; }
  return false;
}
function gather(sp) {
  S.gathered.taken.push(sp.i); const k = 1 + (Math.random() < 0.4 ? 1 : 0); add(S.inv, sp.item, k); toast(`+${k} ${sp.item}`); hud(); checkGather(); qItems();  // Aufheben kostet keine Energie
}
function openChest(c) {
  if (S.opened[c.id]) return toast('Leer.');
  if (c.needBear && !S.flags.bear) return say(['Der Bär liegt davor. Erst muss er weg.']);
  S.opened[c.id] = true; for (const [k, n] of Object.entries(c.items)) add(S.inv, k, n);
  const got = fmt(c.items);
  if (c.backpack) say(['Ein Rucksack. Auf dem Etikett: YUNUS.', 'Darin ein Zettel in Erwachsenenschrift: „Nicht hier. Tiefer. — T.“', `Gefunden: ${got}.`]);
  else say([`Truhe geöffnet: ${got}.`]);
  hud();
}
function useSpot(sp) {
  if (sp.id === 'riddle') return riddle();
  if (sp.id === 'cache') { if (!S.flags.rootboar) return say(['Zwischen den Wurzeln steckt etwas Metallisches. Doch der Wurzelkeiler lässt dich nicht heran.']); if (marked('cache') || S.flags.mapFound) return say(['Der leere Blechkasten.']); if (qSpot('cache')) return; return say(['Ein Blechkasten mit Bunker-Skizzen. Zeig ihn Ustadh Idris.']); }
  if (qSpot(sp.id)) return;
  if (marked(sp.id)) return toast('Erledigt.');
  const hint = { ball: 'Ein Volleyball. Er gehört ans Feld am See (Aufgabentafel: Beachvolleyball).', plush: 'Ein Stoffhase. Den vermisst bestimmt ein Kind (Aufgabentafel: Fundsachen).', lamp: 'Eine Taschenlampe mit fast leeren Batterien (Aufgabentafel: Fundsachen).', cap: 'Eine grüne Kappe (Aufgabentafel: Fundsachen).', net: S.flags.netUp ? 'Das Netz hängt straff.' : 'Das Netz hängt schlaff herunter (Aufgabentafel: Beachvolleyball).' }[sp.art];
  say([hint || 'Hier ist es staubig. (Aufgabentafel: Moschee-Zelt fegen)']);
}
function riddle() {
  if (S.flags.riddle) return say(['Die Tafel ist im Boden versunken. Dahinter klafft der Spalt nach draußen.']);
  if (!S.flags.guardian) return say(['Eine Steintafel mit eingemeißelter Schrift. Doch der Wächter lässt euch nicht heran.']);
  if (!E().torchInfo().on && !(S.admin && S.admin.noclip)) return say(['Zu dunkel, um die Schrift zu lesen. Zünde eine Fackel an (T).']);
  const R0 = D.RIDDLE;
  say([{ who: 'Die Rätseltafel', text: R0.text, choices: [...R0.choices.map((c, i) => ({ t: c, f: () => (i === R0.correct ? solveRiddle() : say([R0.wrong])) })), { t: 'Später', f: null }] }]);
}
function solveRiddle() {
  S.flags.riddle = true; const txt = M().collapse(S, 'cave_1');
  say(['Ihr sprecht gemeinsam: „Allāhu lā ilāha illā huwa l-ḥayyu l-qayyūm …“', { text: txt }, { text: '★ Waldstück 2 ist offen — durch den Spalt hier oder über den Nordwald im Osten.' }], () => { qSpot('riddle'); E().refreshNpcs(); autosave('caveCleared'); hud(); });
}
const door = () => say(['Der Eingang ist vorne in der Mitte.']);
const OBJ = {
  board, chest: storage, mtent: door, ktent: door, ftent: door, ctent: door, sanitary: door, wtent: door,
  court: () => say([S.flags.netUp ? 'Das Beachvolleyballfeld. Die Kinder spielen hier jede freie Minute.' : 'Das Beachvolleyballfeld — Sand mitten im Gras.']), vnet: () => useSpot({ id: 'netpost', art: 'net' }),
  ballbag: () => (qSpot('ballbag') ? null : say(['Der Ballsack am Feld.'])), lostbox: () => say(['Die Fundkiste. Was die Kinder verlieren, landet hier.']),
  cavehole: () => say(['Ein Loch im Waldboden. Steinstufen führen hinab.']), hollowtree: () => say(['Ein Baum, so dick wie ein Haus. Unten klafft eine Öffnung.']), heartroot: () => say(['Die Wurzeln pulsieren schwach grünlich.']), tablet: () => riddle(),
  car: () => (eventOn() ? say(['Momos Auto. Der Kofferraum steht offen, Momo ist weg.']) : E().npcs.find((q) => q.id === 'momo') ? TALK.momo() : say(['Momos Auto.'])),
  bin: () => toast('Eine Mülltonne.'), reeds: () => say(['Schilf, so hoch wie du.']),
  fire: () => say([U.fireLit(S) ? 'Das Feuer knistert. Funken steigen in den Nachthimmel.' : 'Die Feuerstelle. Nachts sitzen hier alle zusammen.']),
  bench: () => say(['Eine Holzbank am Lagerfeuer.']), benchv: () => say(['Eine Holzbank am Lagerfeuer.']), spring: () => say(['Klares, kaltes Quellwasser.']),
  shelf: () => say(['Bücher über Tafsir, Hadith und die Sira — und Kinderbücher mit Prophetengeschichten.']), pole: () => toast('Eine Zeltstange.'),
  basin: () => say(['Das Wudu-Becken.']), closet: () => say(['Eine Kammer mit Putzzeug.']), mats: () => say(['Gebetsteppiche, ordentlich gestapelt.']),
  lectern: () => say(['Das Buch des Speicher-Weisen. Sprich mit ihm, um zu speichern.']), mihrab: () => say(['Die Gebetsnische zeigt nach Mekka.']), rug: () => {},
  stove: () => say(['Der große Herd.']), counter: () => say(['Arbeitsplatte: Schneidebretter, Zwiebeln, ein Berg Kartoffeln.']), pantry: () => say(['Vorräte: Reis, Linsen, Mehl, Datteln.']),
  dtable: () => say(['Lange Esstische. Hier essen alle zusammen.']), barrel: () => toast('Ein Fass mit Wasser.'), crate: () => toast('Eine Kiste mit Eisenresten.'),
  anvil: () => say(['Ein Amboss, warm vom Hämmern.']), furnace: () => say(['Die Esse glüht.']), trough: () => say(['Wasser zum Abschrecken.']),
  rack: () => say(['Der Waffenständer: Schilde, Stäbe, Pfannen — alles, was Mustafa verbessert hat.']),
  stall: (o) => say([marked(o.id) ? 'Blitzsauber.' : 'Diese Kabine müsste dringend geputzt werden. (Aufgabentafel: Sanitärhaus putzen)']),
  shower: () => say(['Eine einzelne Duschkabine mit abschließbarer Tür.']), sink: () => say(['Ein Waschbecken mit Spiegel. Du siehst müde aus.']),
  pack: (o, m) => say([D.DIALOG.pack[(o.y + m.id.length) % D.DIALOG.pack.length]]),
  mess: (o) => say([marked(o.id) ? 'Aufgeräumt.' : 'Socken, Chipstüten, ein einzelner Schuh … (Aufgabentafel: Zelte aufräumen)']),
  desk: (o, m) => say([m.id === 'hut1' ? 'Dienstpläne, Telefonnummern der Eltern, eine Thermoskanne Tee.' : 'Dein Schreibtisch: Programm für die nächsten Tage, ein Stift, der nicht schreibt.']),
  map: () => say(['Eine Karte der Umgebung. Im Nordwald ist mit Bleistift eine Stelle eingekreist: „Höhle?“']), cot: () => say(['Eine Liege. Hier wachst du nach einem K.O. auf.']),
  medshelf: () => say(['Verbandszeug, Kühlpacks, Pflaster mit Dinosauriern.']), mark: () => say(['Ein Zeichen, in die Wand geritzt. Du hast es schon einmal gesehen …']),
  notes: () => say(S.flags.revealed ? ['Tareks Notizen: Skizzen eines Bunkers, Daten, Namen von Campern. Und immer wieder dieses eine Zeichen.'] : ['Abgeschlossen.']),
  cage: () => say(['Ein rostiger Käfig.']), bigtree: () => say(['Ein uralter Baum. Unter seinen Ästen ist es still — kein Besessener kommt hierher.']),
  block: () => say(['Ein Hackklotz.']), stollen: () => say(['Ein vermauerter Stolleneingang. Ein Spalt führt ins Dunkel.']), cave: () => say(['Der Höhleneingang. Kalte Luft weht heraus.']),
  stump: () => { if (S.flags.axe || S.flags.ev1 !== 'clearing') return toast(S.flags.axe ? 'Ein alter Baumstumpf.' : 'Eine Axt steckt im Stumpf.'); S.flags.axe = true; hud(); say(['Du ziehst die Axt aus dem Baumstumpf. Schwer, aber gut in der Hand.']); },
  log: (o) => { if (S.flags.logs.includes(o.log.id)) return; if (!S.flags.axe) return say(['Ein umgestürzter Stamm. Ohne Axt geht hier nichts — sie steckt im Baumstumpf.']);
    S.flags.logs.push(o.log.id); reward(10, 0, `Stamm zerlegt (${S.flags.logs.length}/3)`); },
  pile: () => { if (qSpot('woodpile')) return; if (S.flags.stacked) return toast('Ordentlich gestapelt.'); if (!U.logsFallen(S) || S.flags.logs.length < 3) return say([`Hier kommt das Holz hin. ${U.logsFallen(S) ? `Erst alle Stämme zerlegen (${S.flags.logs.length}/3).` : ''}`]); S.flags.stacked = true; finishClearing(); },
  vein: (o) => { const v = o.vein, used = (S.flags.veins = S.flags.veins || {}); if (used[v.id] === S.day) return toast('Die Ader ist für heute ausgeschöpft.');
    used[v.id] = S.day; add(S.inv, v.item); toast(`+1 ${v.item}`); qSpot(v.id); hud(); },
  boss: (o) => { const b = o.boss; say([b.text], () => startBattle([{ key: b.key, lvl: b.lvl }], { bg: S.map === 'tree' ? 'tree' : 'cave', boss: true, onWin: () => { S.flags[b.flag] = true; E().refreshNpcs(); qFlag(b.flag); autosave('guardian'); } })); },
  bear: () => say(['Ein großer Bär schläft vor einer Truhe — seine Augen öffnen sich, tiefrot glühend.'], () => startBattle([{ key: 'bear', lvl: U.clamp(S.day - 3, 2, 8) }], { bg: 'cave', onWin: () => (S.flags.bear = true) })),
  gate: (o) => { const g = o.gate; if (S.dungeon.gates.includes(g.id)) return;
    if (!S.inv['Bolzenschneider']) return say(['Ein rostiges Gitter. Dahinter geht ein Gang in die dunkle Tiefe. Mit einem Bolzenschneider käme man durch …']);
    M().openGate(S, g.id); say(['Knack. Das Gitter gibt nach — eine Abkürzung in die dunkle Tiefe.']); },
};
function useObject(o, m) { if (o.id && qSpot(o.id)) return; (OBJ[o.k] || (() => {}))(o, m); }

/* ============================================================ NEW GAME */
function newGame(id) {
  setS(newState(id)); capWarned = false;
  E().clearMobs(); E().setExtra([]); E().enterMap('mosque', 5, 6, 'up'); ui().setMode('map'); hud();
  say([{ who: 'Scheich Harun', text: `Assalamu alaikum, ${CH[id].name}. Willkommen zurück im Sommerzeltlager — vierzehn Tage, und du bist einer unserer fünf erfahrenen Betreuer.` },
    { who: 'Scheich Harun', text: 'Rechts neben mir sitzt der Speicher-Weise. Bei ihm kannst du deinen Fortschritt niederschreiben — oder jederzeit im Pause-Menü (Esc).' },
    { text: '★ Kapitel 1 · Lager-Alltag. Tipp: Steuerung und Regeln findest du jederzeit über „Info“ oben rechts.' }]);
}

/* ============================================================ ADMIN / KREATIV-WERKZEUG („ABC“) */
function setLevelAll(lvl) { for (const id of D.CHAR_IDS) { const m = S.members[id]; m.lvl = U.clamp(lvl | 0, 1, 15); m.xp = 0; m.hp = CB.stats(m).hp; } hud(); }
function maxGear() { for (const id of D.CHAR_IDS) { const m = S.members[id]; m.weaponTier = m.armorTier = R.MAX_TIER; m.weaponLvl = m.armorUpgradeLvl = R.MAX_ULVL; m.hp = CB.stats(m).hp; } hud(); }
function unlockAll() { friendsOf().forEach(unlock); S.party = [S.chosen, ...friendsOf()].slice(0, R.MAX_PARTY); E().P.trail = []; E().refreshNpcs(); hud(); }
function allItems() { for (const k of Object.keys(D.ITEMS)) if (!['quest'].includes(D.ITEMS[k].kind)) S.inv[k] = Math.max(S.inv[k] || 0, D.ITEMS[k].battle ? R.CARRY : D.ITEMS[k].keep || D.ITEMS[k].kind === 'tool' ? 1 : 9); hud(); }
function toggleDay() { S.clock = night() ? 10 * 60 : 22 * 60; E().spawnMobs(); E().refreshNpcs(); hud(); }
function setAdmin(k, v) { S.admin = S.admin || {}; S.admin[k] = v; if (k === 'infEnergy' && v) S.party.forEach((id) => (S.members[id].en = R.EN_MAX)); hud(); }
/* Kapitelsprung: baut einen stimmigen Spielstand für den Anfang des Kapitels */
function jumpChapter(n, chosen) {
  const keepAdmin = S && S.admin ? { ...S.admin } : {}, who = chosen || (S && S.chosen) || 'sophjan';
  setS(newState(who)); S.admin = keepAdmin; capWarned = false;
  const comp = friendsOf().includes('ruhullah') ? 'ruhullah' : 'shams', lv = { 1: 1, 2: 2, 3: 2, 4: 4, 5: 7, 6: 10 }[n], gear = { 4: [1, 3], 5: [2, 3], 6: [3, 3] }[n];
  if (n >= 3) { S.flags.ayat = 4; S.party = [who, comp]; unlock(comp); }
  if (n >= 4) { S.flags.ev1 = 'done'; S.flags.axe = true; S.flags.stacked = true; S.flags.logs = ['l1', 'l2', 'l3']; friendsOf().forEach(unlock); S.party = [who, ...friendsOf().filter((x) => x !== comp).slice(0, 1), comp].slice(0, 3); add(S.inv, 'Fackel', 3); add(S.inv, 'Kräutertee', 3); add(S.inv, 'Pilzsuppe', 1); S.money = 150; }
  for (const id of D.CHAR_IDS) { const m = S.members[id]; m.lvl = lv; if (gear) { m.weaponTier = m.armorTier = gear[0]; m.weaponLvl = m.armorUpgradeLvl = gear[1]; } m.hp = CB.stats(m).hp; m.en = R.EN_MAX; }
  const at = (map, x, y, dir) => { E().clearMobs(); E().setExtra([]); E().enterMap(map, x, y, dir); };
  ui().setMode('map');
  if (n === 1) { at('mosque', 5, 6, 'up'); }
  else if (n === 2) { S.day = 3; S.clock = 21 * 60 + 25; at('hut3', 2, 2, 'left'); say([{ text: '★ Kapitel 2 · Die Nacht von Tag 3. Leg dich ins Bett (links neben dir).' }]); }
  else if (n === 3) { S.day = 4; S.clock = D.TIME.start; S.flags.ev1 = 'chosen'; at('mosque', 5, 8, 'up'); say([{ text: '★ Kapitel 3 · Tag 4. Sprich mit Scheich Harun und rezitiert gemeinsam.' }]); }
  else if (n === 4) { S.day = 5; S.clock = 8 * 60; at('camp', 21, 15, 'down'); ensureStoryQuests(); }
  else if (n === 5) { S.day = 8; S.clock = 8 * 60; S.flags.guardian = true; S.flags.riddle = true; M().collapse(S, 'cave_1'); WL.map.shake = 0;
    qState().specialDone.push('hoehle'); add(S.inv, 'Rohes Eisenerz', 4); at('forest_1', 33, 14, 'right'); ensureStoryQuests(); }
  else if (n === 6) { S.day = 12; S.clock = 9 * 60; S.flags.guardian = S.flags.riddle = S.flags.rootboar = S.flags.mapFound = true; S.flags.revealed = true; M().collapse(S, 'cave_1'); WL.map.shake = 0;
    qState().specialDone.push('hoehle', 'baum'); at('camp', 30, 23, 'up'); say([{ text: '★ Kapitel 6 · Tag 12. Die Luke hinter dem Schmiede-Zelt steht offen.' }]); }
  hud(); toast(`${D.CHAPTERS[n - 1].name}: ${D.CHAPTERS[n - 1].title}`);
}

WL.hooks = Object.assign(WL.hooks || {}, {
  say: (p, t) => ui().say(p, t), toast: (t) => ui().toast(t), hud: () => ui().hud(), hudParty: () => ui().hudParty(), busy: () => ui().mode !== 'map',
  stats: (m) => CB.stats(m), protected: () => protectedNow() && S.party.length >= 2,
  startBattle, talk, qNpc, useObject, useSpot, gather, openChest, pickUpMoney, fish, rest, gate, onEnterMap, onArrive,
});
WL.prog = {
  get S() { return S; }, newGame, newState, tick, save, load, del, listSlots, autosave, objective, objectiveBase, qTargets, marked, menu, useHot, useItem, setHot,
  rolesHtml, roleActs, startBattle, night, protectedNow, buffOn, sleepToMorning, newDay, qStart, migrate, board, forge, ensureStoryQuests, qItems,
  admin: { setLevelAll, maxGear, unlockAll, allItems, toggleDay, setAdmin, jumpChapter, money: (n) => { S.money += n; hud(); } },
};
})(window);
