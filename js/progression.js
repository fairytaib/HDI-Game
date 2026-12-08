/* =====================================================================
   js/progression.js — SPIELFORTSCHRITT · V6
   Spielstand, Speichern (3 Plätze + Auto, Speicher-Weiser), Uhr und 14 Tage,
   Story (erste Nacht · geführte Kette · K.O. ab Tag 4 · Bunker), Quests,
   Läden (Momo, Schwarzmarkt mit Kronkorken und Verdacht), Küche, Schmiede,
   Lager-Aufgaben, Geldverlust beim K.O., Labyrinth-Einstürze.
   Stellt die Hooks bereit, die entities.js aufruft (WL.hooks).
   Braucht WL.ui aus main.js: say · panel · closePanel · toast · hud · hudParty · fade · battle · mode/setMode · openPause · showTitle
   ===================================================================== */
(function (G) {
'use strict';
const D = G.DATA, WL = G.WL, U = WL.util, CB = WL.combat, R = D.RULES, CH = D.CHARS, Q = D.QUESTS;
const ui = () => WL.ui, E = () => WL.ent, M = () => WL.map;
const say = (p, t) => ui().say(p, t), toast = (t) => ui().toast(t), hud = () => ui().hud();
let S = null;
const setS = (s) => { S = s; WL.S = s; };

/* ============================================================ STATE */
function newState(chosen) {
  const members = {}; D.CHAR_IDS.forEach((id) => (members[id] = CB.newMember(id)));
  return { v: 6, chosen, members, party: [chosen], unlocked: [chosen], roles: {}, inv: { ...D.ECON.startItems }, storage: {}, hotbar: D.HOTBAR.defaults.slice(),
    money: D.ECON.startMoney, day: 1, clock: D.TIME.start, flags: { ayat: 0, logs: [] }, buffs: { regen: 0, kind: 'soup' },
    map: 'mosque', x: 5, y: 6, dir: 'up', q: null, drop: null, gathered: { day: 1, taken: [] }, opened: {}, stats: { battles: 0, kills: 0 },
    torch: { item: null, ms: 0, on: false }, trust: D.TRUST.start, suspicion: 0, dungeon: { opened: ['A'], gates: [], cleared: [] }, hermit: { met: false, heard: [] }, playMs: 0 };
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
const outdoorNight = (id) => ['forest', 'upperforest', 'deepforest'].includes(id);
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
function readLegacy() { try { const r = localStorage.getItem(SV.legacyKey); return r ? JSON.parse(r) : null; } catch (e) { return null; } }
function listSlots() {
  const out = SV.slots.map((sl) => { const r = readSlot(sl.id); return { ...sl, meta: r && r.meta, has: !!r }; });
  const lg = readLegacy(); if (lg) out.push({ id: 'legacy', name: 'Alter Spielstand (Version 5)', legacy: true, has: true, meta: { day: lg.day, clock: lg.time === 'night' ? 22 * 60 : 12 * 60, chosen: lg.chosen, party: lg.party, place: 'wird ins Moschee-Zelt übernommen' } });
  return out;
}
function syncPos() { const P = E().P; if (E().map) { S.map = E().map.id; S.x = P.x; S.y = P.y; S.dir = P.dir; } }
function save(id) {
  if (!S) return false; syncPos();
  try { localStorage.setItem(key(id), JSON.stringify({ meta: meta(S), state: S })); return true; } catch (e) { return false; }
}
function autosave(reason) { if (S && !S.flags.ended && save('auto')) toast('Automatisch gespeichert.'); }
function del(id) { try { localStorage.removeItem(id === 'legacy' ? SV.legacyKey : key(id)); } catch (e) { /* ignore */ } }
function migrate(s) {
  if ((s.v || 1) >= 6) return s;
  s.clock = s.time === 'night' ? 22 * 60 : 9 * 60; delete s.time;
  if (!s.unlocked) s.unlocked = [...new Set([s.chosen, ...s.party])];
  if (!s.flags.ev1 && s.day > 1) { s.flags.ev1 = 'done'; s.flags.ayat = 4; }
  if (s.flags.ev1 === 'protected') s.flags.ev1 = 'done';
  if (s.flags.ev1 === 'done' && s.day >= D.STORY.recruitFromDay) D.CHAR_IDS.forEach((id) => { if (!s.unlocked.includes(id)) s.unlocked.push(id); });
  Object.assign(s, { v: 6, roles: {}, hotbar: D.HOTBAR.defaults.slice(), torch: { item: null, ms: 0, on: false }, trust: D.TRUST.start, suspicion: 0,
    dungeon: { opened: ['A'], gates: [], cleared: [] }, hermit: { met: false, heard: [] }, playMs: 0, map: 'mosque', x: 5, y: 8, dir: 'up', drop: null, q: null });
  s.flags.logs = s.flags.logs || []; s.buffs = s.buffs || { regen: 0, kind: 'soup' }; s.stats = s.stats || { battles: 0 }; s.stats.kills = s.stats.kills || 0; s.storage = s.storage || {}; s.opened = s.opened || {};
  add(s.inv, 'Fackel', 1);
  return s;
}
function load(id) {
  const raw = id === 'legacy' ? readLegacy() : readSlot(id); if (!raw) return false;
  setS(migrate(id === 'legacy' ? raw : raw.state));
  E().clearMobs(); E().setExtra([]); E().enterMap(S.map, S.x, S.y, S.dir); ui().setMode('map'); hud(); toast(`Geladen: Tag ${S.day}, ${U.fmtClock(S)}.`);
  return true;
}

/* ============================================================ CLOCK & DAYS */
let capWarned = false;
function tick(dt, mode) { // dt in ms (echte Zeit)
  if (!S || S.flags.ended) return;
  if (buffOn() && !['title', 'select', 'info', 'pause'].includes(mode)) S.buffs.regen = Math.max(0, S.buffs.regen - dt);
  if (mode !== 'map' || D.TIME.frozenDuring.includes(S.flags.ev1) || S.flags.ev1 === 'armed') return;
  const before = S.clock; let c = before + dt / 1000 * D.TIME.minutesPerSecond;
  if (!S.flags.ev1 && c >= D.TIME.nightStart - 30) { c = D.TIME.nightStart - 30; if (!capWarned) { capWarned = true; say([{ text: 'Die Sonne steht tief. Ein langer erster Tag — Zeit, in deiner Betreuerhütte schlafen zu gehen (die mit dem Wimpel, links neben der Sanität).' }]); } }
  if (c >= 1440) c -= 1440;
  S.clock = c;
  const ds = D.TIME.dayStart; if (before < ds && c >= ds) newDay();
  if ((before < D.TIME.nightStart) !== (c < D.TIME.nightStart) && c >= D.TIME.nightStart) { E().spawnMobs(); E().refreshNpcs(); toast(nightIntro()); }
  if (before < ds && c >= ds) { E().spawnMobs(); E().refreshNpcs(); }
}
function nightIntro() { return S.party.length < 2 ? 'Es ist Nacht. Allein in den Wald? Der Schutz wirkt nur mit 2–3 Personen.' : 'Es ist Nacht. Ihr rezitiert gemeinsam. Der Wald wartet.'; }
function newDay(after) {
  S.day++;
  if (S.day > D.STORY.lastDay && !S.flags.won) return badEnd();
  const B = D.BLACK_MARKET.risk; S.suspicion = Math.max(0, (S.suspicion || 0) - B.suspicionDecayPerDay);
  const pages = (D.DAY_EVENTS[S.day] || [`Tag ${S.day}. ${S.day >= D.STORY.revealDay ? 'Die Zeit läuft — der Bunker wartet.' : 'Tagsüber: Labyrinth, Aufgaben, Küche, Schmiede, Momo. Nachts: der Wald.'}`]).map((text) => ({ text }));
  if (S.day === D.STORY.recruitFromDay && S.flags.ev1 === 'done') friendsOf().forEach(unlock);
  if (S.day === D.STORY.revealDay) S.flags.revealed = true;
  const rep = E().morningReport(); for (const [k, n] of Object.entries(rep.items)) add(S.inv, k, n);
  if (rep.lines.length) pages.push({ who: D.DIALOG.roleReport, text: rep.lines.join(' · ') });
  const caught = contrabandCheck(0.5);
  if (caught) pages.push(...caught);
  const council = S.day >= 6 && S.flags.ev1 === 'done' && !S.flags.koDay4;
  E().refreshNpcs(); hud();
  say(pages, () => { autosave('dayStart'); if (council) councilScene(false); after && after(); });
}
function sleepToMorning(after) { S.clock = D.TIME.wakeUp; healAll(R.EN_MAX); newDay(after); }

/* ============================================================ OBJECTIVE */
function objective() { const base = objectiveBase(), ql = S.flags.ev1 === 'done' ? qLines() : []; return ql.length ? `${base} · Aufgabe: ${ql[0]}` : base; }
function objectiveBase() {
  const d = S.day, n = night(), e = S.flags.ev1;
  if (S.flags.won) return 'Das Lager ist gerettet. Du kannst frei weiterspielen.';
  if (!e) return 'Lerne das Lager kennen: Ustadh Idris auf dem Platz, Küche, Schmiede, Momos Auto, Fußballplatz, See. Abends in deiner Betreuerhütte (Wimpel, links unten am Platz) ins Bett.';
  if (e === 'armed') return 'Verlasse deine Hütte (Ausgang unten).';
  if (['flee', 'running', 'outside1'].includes(e)) return 'Sieh am nördlichen Waldrand nach, was los ist!';
  if (e === 'ko' || e === 'inside') return 'Wähle, wer dich begleitet.';
  if (e === 'chosen') return 'Sucht gemeinsam Schutz: Sprecht mit Scheich Harun und rezitiert Ayat al-Kursi.';
  if (e === 'gather') { const g = D.STORY.gatherNeed; return `Sammelt im Wald im Norden: Waldkräuter ${Math.min(g['Waldkräuter'], S.inv['Waldkräuter'] || 0)}/${g['Waldkräuter']}, Pilze ${Math.min(g['Pilze'], S.inv['Pilze'] || 0)}/${g['Pilze']}.`; }
  if (e === 'cook') return 'Bringt die Zutaten zu Koch Yasin in der Lagerküche.';
  if (e === 'clearing') return `Hilf Onkel Yusuf in der Lichtung (Lager ganz im Westen): ${S.flags.axe ? 'Axt ✓' : 'Axt aus dem Baumstumpf holen'} · Stämme ${S.flags.logs.length}/3 · Holz stapeln.`;
  if (e === 'expedition') return 'Erste Nachtexpedition: Erkundet gemeinsam den Wald im Norden.';
  if (d >= D.STORY.revealDay) return 'Die Luke hinter der Schmiede führt in den Bunker. Rette Yunus und stell Tarek — bis Ende Tag 14.';
  const tq = D.DUNGEON_ORDER.find((id) => S.q && S.q.active && S.q.active[id]);
  if (tq) return `${Q[tq].name}: ${qStep(tq).label}.`;
  if (n) return S.party.length < 2 ? 'Nimm mindestens einen Freund mit, dann in den Wald.' : 'Nacht: Besessene im Wald, Ruhe auf der Blumenlichtung. Schlafen in deiner Hütte.';
  if (d < D.STORY.recruitFromDay) return 'Sammle im Wald, erledige Dienste von der Aufgabentafel, frag Scheich Mahmud nach speziellen Aufgaben.';
  return 'Tagsüber: Labyrinth (Fackel!), Küche, Schmiede, Aufgaben, Eremit im oberen Wald. Freunde einteilen an der Aufgabentafel.';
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
  ui().panel('Schmiede', () => S.unlocked.map((id) => {
    const m = S.members[id], c = CB.upgradeCost(m), inP = S.party.includes(id);
    const btn = !c ? '<span class="tag">Max</span>' : `<button data-a="up" data-v="${id}" ${S.money >= c.money && (S.inv['Altmetall'] || 0) >= c.mat ? '' : 'disabled'}>${c.kind === 'tier' ? 'Neue Stufe' : 'Verbessern'} · ${c.money} G${c.mat ? ` + ${c.mat}× Altmetall` : ''}</button>`;
    return `<div class="row"><div><b>${CH[id].name}${inP ? ' · in Gruppe' : ''}</b><small>${U.esc(CB.weaponName(m))} · Kraft ${CB.weaponPow(m).toFixed(1)}${c && c.kind === 'tier' ? ` → ${CH[id].weapons[m.tier + 1]}` : ''}</small></div>${btn}</div>`;
  }).join('') + D.FORGE.crafts.map((c, i) => `<div class="row"><div><b>${c.out}</b><small>${D.ITEMS[c.out].desc} · braucht ${fmt(c.need)} (${Object.keys(c.need).map((k) => S.inv[k] || 0).join('/')}) und ${c.money} G</small></div><button data-a="craft" data-v="${i}" ${S.money >= c.money && Object.entries(c.need).every(([k, n]) => (S.inv[k] || 0) >= n) ? '' : 'disabled'}>Herstellen</button></div>`).join('') +
    `<p class="note">Level 1–5 kostet Geld. Bei Level 5 schmiedet Mustafa aus Altmetall die nächste Material-Stufe. Brennholz bringen Freunde mit der Aufgabe „Feuerholz“. Geld: ${S.money} · Altmetall: ${S.inv['Altmetall'] || 0} · Brennholz: ${S.inv['Brennholz'] || 0}</p>`,
  { up: (id) => { const m = S.members[id], c = CB.upgradeCost(m); S.money -= c.money; add(S.inv, 'Altmetall', -c.mat); if (c.kind === 'tier') { m.tier++; m.wlvl = 1; } else m.wlvl++; toast(`${CB.weaponName(m)} geschmiedet!`); },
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
    S.unlocked.map((id) => { const m = S.members[id]; if (m.tier >= R.TIER_POW.length - 1) return ''; const p = BM.rareWeaponPrice[m.tier];
      return `<div class="row"><div><b>${CH[id].weapons[m.tier + 1]} <small>für ${CH[id].name}</small></b><small>Seltene Waffe: sofort Material-Stufe ${m.tier + 2} (Level 1), ohne Altmetall und ohne Schmied.</small></div><button data-a="weapon" data-v="${id}" ${kk() >= p ? '' : 'disabled'}>Kaufen · ${p} Kronkorken</button></div>`; }).join('') +
    `<p class="note">Deine Kronkorken: ${kk()} · Kronkorken gibt’s von Besessenen, in Truhen, beim Angeln und von Freunden auf Erkundung.</p>`,
  { buy: (n) => { const o = BM.offers.find((q) => q.item === n); add(S.inv, 'Kronkorken', -o.price); add(S.inv, n); trade(); toast(`${n} gekauft. Psst.`); },
    weapon: (id) => { const m = S.members[id], p = BM.rareWeaponPrice[m.tier]; add(S.inv, 'Kronkorken', -p); m.tier++; m.wlvl = 1; trade(); toast(`${CH[id].name}: ${CB.weaponName(m)}!`); } });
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
  if (S.inv['Angel']) return say([{ who: 'Der Angler', text: `Stell dich ans Ufer, schau aufs Wasser und drück E. Mehr als ${F.castsPerDay} Würfe am Tag lohnen sich nicht. Den Fisch grillt dir Koch Yasin.` }]);
  say([{ who: 'Der Angler', text: 'Schönes Wetter zum Angeln. Willst du eine Angel? Gebraucht, aber gut.', choices: [{ t: `Angel kaufen (${F.rodPrice} G)`, f: () => {
    if (S.money < F.rodPrice) return say([{ who: 'Der Angler', text: 'Da fehlt noch was. Komm wieder, wenn du mehr hast.' }]);
    S.money -= F.rodPrice; add(S.inv, 'Angel'); hud(); say([{ who: 'Der Angler', text: 'Petri Heil! Ans Ufer stellen, aufs Wasser schauen, E drücken.' }]); } }, { t: 'Nein danke', f: null }] }]);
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
  if (!fr.length) return '<p class="note">Noch hat sich dir niemand angeschlossen. Ab Tag 3 kommen deine Freunde mit oder übernehmen Lager-Aufgaben.</p>';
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
  if (!canRecruit()) return say([{ who: c.name, text: d === 1 ? 'Schön, dass du wieder dabei bist! Vierzehn Tage, das wird gut.' : 'Ich pass hier im Lager auf die Kinder auf. Wenn du mich brauchst — ab Tag 3 bin ich dabei.' }]);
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
  ui().panel('Menü', () => {
    const tabs = [['gruppe', 'Gruppe'], ['inventar', 'Inventar'], ['lager', 'Lager-Aufgaben'], ['ziele', 'Ziele']].map(([t, l]) => `<button data-a="tab" data-v="${t}" class="tab ${t === tab ? 'on' : ''}">${l}</button>`).join('');
    let body = '';
    if (tab === 'gruppe') body = S.unlocked.map((id) => { const m = S.members[id], s = CB.stats(m), c = CH[id];
      return `<div class="row"><div><b>${c.name} · ${c.role} · Lv ${m.lvl}</b><small>HP ${m.hp}/${s.hp} · EN ${m.en} · ATK ${s.atk} · DEF ${s.def} · SPD ${s.spd} · GEI ${s.spi} · XP ${m.xp}/${CB.xpNext(m.lvl)}<br>${U.esc(CB.weaponName(m))} · Spezial: ${c.special.name} — ${c.special.desc}</small></div><span class="tag">${S.party.includes(id) ? 'in Gruppe' : D.CAMP_ROLES[E().roleOf(id)].name}</span></div>`; }).join('');
    if (tab === 'inventar') { const k = Object.keys(S.inv).sort(); body = (k.length ? k.map((n) => { const it = D.ITEMS[n], usable = it.battle || it.torch;
      return `<div class="row"><div><b>${n} ×${S.inv[n]}</b><small>${it.desc}</small></div><span class="btns">${usable ? `<button data-a="use" data-v="${n}">Benutzen</button><button data-a="hot" data-v="${n}" class="${S.hotbar.includes(n) ? 'sel' : ''}">Hotbar</button>` : ''}</span></div>`; }).join('') : '<p class="note">Leer.</p>') +
      `<p class="note">Geld: ${S.money} · Kronkorken: ${S.inv['Kronkorken'] || 0} · Hotbar: ${S.hotbar.map((h, i) => `${i + 1} ${h || '—'}`).join(' · ')}</p>`; }
    if (tab === 'lager') body = rolesHtml(false);
    if (tab === 'ziele') body = `<p class="goal">${U.esc(objectiveBase())}</p>${qLines().map((l) => `<p class="note">• ${U.esc(l)}</p>`).join('')}<p class="note">${protectedNow() ? 'Ayat al-Kursi rezitiert — Schutz aktiv (nachts mit 2–3 Personen).' : 'Noch kein Schutz.'}<br>Tag ${S.day} von ${D.STORY.lastDay}, ${U.fmtClock(S)} Uhr. Kämpfe: ${S.stats.battles} · Vertrauen von Ustadh Idris: ${Math.round(S.trust)} · Verdacht: ${Math.round(S.suspicion || 0)} %${S.dungeon.cleared.length ? ` · Labyrinth: ${S.dungeon.cleared.length}/3 Abschnitte` : ''}</p>`;
    return `<div class="tabs">${tabs}</div>${body}`;
  }, { tab: (v) => (tab = v), use: (n) => useItem(n), hot: (n) => setHot(n), ...roleActs });
}

/* ============================================================ STORY: NPC talk */
function talkLeader() {
  const d = S.day, w = 'Ustadh Idris';
  if (S.flags.won) return say([{ who: w, text: 'Ihr habt das Lager gerettet. Möge Allah euch belohnen.' }]);
  if (S.flags.ev1 === 'outside1') return say([{ who: w, text: 'Geh zum Waldrand im Norden und sieh nach! Ich bringe die Kinder ins Moschee-Zelt!' }]);
  const t = { 1: ['Willkommen im Lager Waldquelle! Vierzehn Tage Wald, Gemeinschaft und Gebet.', 'Oben links das Moschee-Zelt, oben rechts Küche und Sanitärhaus, unten die Schmiede. Die weißen Teilnehmer-Zelte stehen am Waldrand im Westen. Unsere Betreuerhütten sind unten links am Platz — deine hat den Wimpel. Lagerfeuer im Osten, Fußballplatz und See im Süden, Momo parkt neben der Küche. Die Aufgabentafel steht hier neben mir.', 'Und der Wald im Norden? Tagsüber gerne. Nachts bleibt jeder im Lager.'],
    2: ['Kein Wort zu den Campern über letzte Nacht. Nur wir, die Weisen und du und dein Begleiter wissen Bescheid.'],
    3: ['Yunus ist verschwunden. Ich habe die Eltern noch nicht angerufen — wir suchen zuerst selbst.', 'Nachts nur zu zweit oder dritt in den Wald, und nie ohne zu rezitieren.'] }[d];
  if (t) return say(t.map((text) => ({ who: w, text })));
  if (d >= D.STORY.revealDay) return say([{ who: w, text: S.flags.revealed ? 'Tarek … all die Jahre. Die Luke hinter der Schmiede führt hinunter. Holt Yunus zurück!' : 'Bleibt wachsam.' }]);
  const tr = S.trust >= D.TRUST.high ? ' Auf dich ist Verlass.' : S.trust < D.TRUST.low ? ' Ich weiß nicht mehr, was ich von dir halten soll.' : '';
  return say([{ who: w, text: `Kein Wort zu den Campern. Tagsüber Labyrinth und Training, nachts zu zweit oder dritt in den Wald.${tr}` }]);
}
function talkTarek() { say([{ who: 'Tarek', text: D.DIALOG.tarek[(S.day + E().P.step) % D.DIALOG.tarek.length] }]); }
function talkCook() {
  const e = S.flags.ev1, g = D.STORY.gatherNeed;
  if (e === 'gather') return say([{ who: 'Koch Yasin', text: `Für die Suppe brauche ich ${g['Waldkräuter']} Waldkräuter und ${g['Pilze']} Pilze — ihr habt ${S.inv['Waldkräuter'] || 0} und ${S.inv['Pilze'] || 0}. Im Wald im Norden, an den glitzernden Stellen.` }]);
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
    { who: 'Koch Yasin', text: 'Eine Portion hab ich euch eingepackt. Das Rezept (2 Pilze, 1 Waldkräuter) könnt ihr ab jetzt selbst in der Küche kochen.' }], startYusuf);
}
function startYusuf() {
  S.flags.ev1 = 'clearing'; hud();
  const P = E().P, m = E().map, spot = [[P.x - 1, P.y], [P.x + 1, P.y], [P.x, P.y + 1], [P.x, P.y - 1]].find(([x, y]) => !E().blockedAt(x, y)) || [P.x, P.y + 1], door = m.warps[0];
  ui().setMode('cutscene');
  E().startCutscene({ dur: 2200, runners: [{ pal: D.PAL.yusuf, sx: door.x, sy: door.y - 1, tx: spot[0], ty: spot[1] }], done: () => {
    ui().setMode('map'); E().setExtra([{ map: m.id, id: 'yusuf', x: spot[0], y: spot[1], pal: D.PAL.yusuf, dir: 'up', name: 'Onkel Yusuf' }]);
    say([{ who: 'Onkel Yusuf (Hausmeister)', text: 'Da seid ihr ja — ich brauche euch, sofort! In der Lichtung ganz im Westen des Lagers sind letzte Nacht Bäume umgestürzt, quer über den Weg zur Quelle.' },
      { who: 'Onkel Yusuf', text: 'Ohne Wasser kein Wudu und kein Kochen. Das hat Vorrang vor allem anderen! Die Axt steckt dort im Baumstumpf.' },
      { text: '★ Neues Gebiet: Westliche Lichtung — aus dem Lager oben links am Zeltweg ganz nach Westen.' }], () => E().setExtra([]));
  } });
}
function talkSmith() {
  if (flowOn()) return lockedMsg();
  say([{ who: 'Schmied Mustafa', text: 'Ein Löffel ist auch eine Waffe, wenn man ihn richtig schmiedet. Und Fackeln mache ich aus Brennholz. Was soll’s sein?', choices: [{ t: 'Schmiede öffnen', f: forge }, { t: 'Später', f: null }] }]);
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
    { who: 'Scheich Harun', text: 'Bei Tag ist der Wald sicher. Koch Yasin braucht Waldkräuter und Pilze für eine kräftigende Suppe — geht gemeinsam sammeln.' },
    { text: `★ Aufgabe: Sammelt im Wald im Norden ${g['Waldkräuter']} Waldkräuter und ${g['Pilze']} Pilze (glitzernde Stellen).` });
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
function talkSaleh() { say([{ who: 'Bruder Saleh', text: S.flags.koDay4 ? 'Wer im Labyrinth zu Boden geht, landet hier bei mir. Nehmt Fackeln mit und esst vorher etwas Ordentliches.' : 'Hier im Sanitätsbereich flicke ich alle wieder zusammen. Hoffentlich brauchst du mich nicht.' }]); }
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
  dealer: talkDealer, angler: talkAngler, tarek: talkTarek, tarekboss: talkBoss,
  yunus: () => say([{ who: 'Yunus', text: S.map === 'bunker' ? 'Holt mich hier raus … bitte!' : 'Spielst du nachher mit uns Fußball?' }]),
  musa: () => say([{ who: 'Musa', text: night() ? 'Ich kann nicht schlafen. Draußen knackt es dauernd.' : 'Der Ball ist schon ganz platt — schieß mal aufs Tor!' }]),
};
function talk(n) {
  if (n.friend || (CH[n.id] && n.id !== S.chosen)) return talkFriend(n.id);
  (TALK[n.id] || (() => say([{ who: n.name, text: '…' }])))();
}

/* ============================================================ STORY: first night & guided chain */
function rest(o) {
  if (eventOn() || flowOn()) return say([`Jetzt ist keine Zeit zum Ausruhen. Ziel: ${objective()}`]);
  if (!S.flags.ev1) return say([{ who: 'Dein Bett', text: 'Ein langer erster Tag. Schlafen legen? (HP und Energie werden aufgefüllt, es wird Nacht.)', choices: [{ t: 'Schlafen legen', f: firstSleep }, { t: 'Noch nicht', f: null }] }]);
  if (S.flags.ev1 === 'armed') return say(['Draußen stimmt etwas nicht. Du musst nachsehen!']);
  const opts = night() ? [{ t: `Schlafen bis Tag ${S.day + 1}`, f: () => ui().fade(() => sleepToMorning()) }]
    : [{ t: 'Bis zum Abend ausruhen (→ 20:00)', f: () => ui().fade(() => { S.clock = D.TIME.restUntilEvening; healAll(R.EN_MAX); E().spawnMobs(); E().refreshNpcs(); hud(); toast(nightIntro()); }) },
       { t: D.NAP.text, f: E().nap }];
  opts.push({ t: 'Lieber nicht', f: null });
  say([{ who: 'Dein Bett', text: night() ? 'Schlafen füllt HP und Energie der ganzen Gruppe auf. Morgen früh geht es weiter.' : 'Ausruhen füllt HP und Energie auf und lässt die Zeit bis zum Abend verstreichen. Ein Nickerchen kostet keine Zeit.', choices: opts }]);
}
function firstSleep() {
  ui().fade(() => { healAll(R.EN_MAX); S.clock = 23 * 60; S.flags.ev1 = 'armed'; hud();
    say(['Du legst dich schlafen. Das Lager wird still …', '… bis dich etwas hochschrecken lässt. Draußen stimmt etwas nicht.', { text: '★ Verlasse deine Hütte.' }], hud); });
}
function startFirstNight() {
  S.flags.ev1 = 'flee'; hud();
  say(['Du trittst vor die Hütte. Stockdunkel — dunkler als jede Nacht zuvor. Das Lagerfeuer ist erloschen.', 'Überall Schreie! „Hilfe!“ — „Was ist das?!“', 'Camper und Betreuer rennen kopflos zum Moschee-Zelt.'], () => {
    S.flags.ev1 = 'running'; ui().setMode('cutscene');
    const runners = E().npcs.filter((n) => n.id !== 'idris').map((n) => ({ pal: n.pal, sx: n.x, sy: n.y, tx: 17, ty: 12, vanish: true }));
    const P = E().P; for (let i = 0; i < 5; i++) runners.push({ pal: [D.PAL.camper, D.PAL.camper2][i % 2], sx: U.clamp(P.x - 6 + i * 3, 2, 60), sy: U.clamp(P.y + 3 - (i % 3), 2, 48), tx: 17, ty: 12, vanish: true });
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
    healAll(60); S.day = 2; S.clock = D.TIME.start; S.flags.ev1 = 'inside';
    const [x, y] = freeNear('mosque', [[5, 8], [4, 8], [6, 7]]); E().enterMap('mosque', x, y, 'up');
    const fr = friendsOf();
    say([{ text: 'Du kommst langsam zu dir. Durch die Zeltbahnen des Moschee-Zelts fällt Morgenlicht.' },
      { who: 'Bruder Saleh', text: 'Wir haben dich gestern Nacht hereingezogen. Du warst eiskalt — aber du lebst, alhamdulillah.' },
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
  S.money += 20; add(S.inv, 'Brennholz', 2);
  say([{ who: 'Onkel Yusuf', text: 'Masha’Allah! Der Weg zur Quelle ist frei. Hier, 20 Geld und etwas Brennholz — und danke.' },
    { text: 'Die Sonne versinkt hinter den Baumkronen. Ohne dass ihr es gemerkt habt, ist es Abend geworden.' },
    { who: 'Onkel Yusuf', text: 'Ustadh Idris sagt, ihr sollt heute Nacht gemeinsam in den Wald. Rezitiert vorher — und kommt heil zurück.' }], () => ui().fade(() => {
    S.clock = 20 * 60 + 30; S.flags.ev1 = 'expedition'; S.expSteps = 0; E().enterMap('forest', 25, 37, 'up'); hud();
    say([{ text: 'Am Waldrand rezitiert ihr gemeinsam Ayat al-Kursi, al-Falaq und an-Nas.' },
      { text: '★ Eure erste geschützte Nachtexpedition. Die unsichtbaren Dschinn halten sich fern — angreifen können sie nur durch Besessene, und die sind geschwächt (−15 % ATK).' }]);
  }));
}
function firstExpeditionFight() {
  say(['Ein Knacken im Unterholz. Zwei Wölfe treten aus dem Dunkel — gewöhnliche Wölfe, bis auf die tiefrot glühenden Augen.'], () =>
    startBattle([CB.mkEnemy('wolf', 1), CB.mkEnemy('wolf', 1)], { bg: 'forest', recited: true, noFlee: true, onEnd: (win) => {
      S.flags.ev1 = 'done'; hud();
      const t = ['Was immer da draußen ist: Es erreicht euch nicht direkt — nur durch Besessene.', { text: 'Von jetzt an seht ihr sie kommen: Besessene streifen sichtbar durch den Wald — tiefrote Augen, und kurz bevor sie angreifen, zucken sie. Wer sie berührt, muss kämpfen.' },
        { who: 'Ustadh Idris (am Feuer)', text: 'Kein Wort zu den Campern. Nur wir, die Weisen und ihr wisst Bescheid.' }, { text: '★ Erste Expedition geschafft. Erkundet weiter oder schlaft in deiner Hütte.' }];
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
    const finish = () => {
      if (S.day >= 4 && S.flags.ev1 === 'done' && !S.flags.koDay4) return councilScene(true, then);
      then && then();
    };
    const pages = [{ who: 'Bruder Saleh', text }, ...(dropText ? [{ text: dropText }] : [])];
    if (wasNight) { S.clock = D.TIME.wakeUp; healAll(30); say(pages, () => newDay(finish)); }
    else { S.clock = Math.min(S.clock + 120, D.TIME.nightStart - 1); healAll(30); hud(); say(pages, finish); }
  });
}
/* Story-Block 2: Der Rat der Betreuer — Licht im Labyrinth (nach dem ersten K.O. ab Tag 4, spätestens am Morgen von Tag 6) */
function councilScene(afterKo, then) {
  S.flags.koDay4 = true;
  const pages = D.STORY.koDay4.pages.slice(afterKo ? 0 : 2);
  if (!afterKo) pages.unshift({ text: 'Ustadh Idris ruft alle Betreuer in den Sanitätsbereich seiner Hütte. Die Tür wird geschlossen.' });
  say(pages, () => { if (!(S.q && S.q.active && S.q.active.tiefe1) && !(S.q && S.q.specialDone.includes('tiefe1'))) qStart('tiefe1'); autosave('koDay4Done'); then && then(); });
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
function qAdvance(id, msg) {
  const a = S.q.active[id], def = Q[id], st = def.steps[a.step];
  if (st.give) for (const [k, n] of Object.entries(st.give)) add(S.inv, k, n);
  a.step++; a.done = []; a.kills = 0;
  if (a.step >= def.steps.length) {
    delete S.q.active[id]; (def.board ? S.q.daily.finished : S.q.specialDone).push(id);
    const r = def.reward, mult = def.board ? (S.trust < D.TRUST.low ? D.TRUST.lowRewardMult : S.trust >= D.TRUST.high ? D.TRUST.highRewardMult : 1) : 1, money = Math.round(r.money * mult);
    if (def.board) S.trust = Math.min(100, S.trust + D.TRUST.questGain);
    const items = Object.entries(r.items || {}); items.forEach(([k, n]) => add(S.inv, k, n));
    const next = def.dungeon && Object.keys(Q).find((k) => Q[k].after === id);
    return say([...(msg ? [{ text: msg }] : []), { text: `★ Erledigt: ${def.name} — +${r.xp} XP, +${money} Geld${items.length ? ', ' + items.map(([k, n]) => `${n}× ${k}`).join(', ') : ''}.` }], () => { reward(r.xp, money, def.name); if (next) qStart(next); });
  }
  say([...(msg ? [{ text: msg }] : []), { text: `${def.name} — Schritt ${a.step + 1}/${def.steps.length}: ${qStep(id).label}.` }], () => { hud(); qReach(); });
}
function qSpot(spotId) {
  const q = qState();
  for (const id in q.active) { const st = qStep(id), a = q.active[id];
    if (st.t === 'spot' && st.ids.includes(spotId) && !a.done.includes(spotId)) {
      a.done.push(spotId); q.daily.marks[spotId] = true;
      if (a.done.length >= st.ids.length) qAdvance(id, st.msg); else toast(`${st.msg} (${a.done.length}/${st.ids.length})`);
      hud(); return true; } }
  return false;
}
function qNpc(npcId) { if (!S || S.flags.ev1 !== 'done') return false; const q = qState(); for (const id in q.active) { const st = qStep(id); if (st.t === 'npc' && st.id === npcId) { qAdvance(id, st.msg); return true; } } return false; }
function qKills(n) { const q = qState(); for (const id in q.active) { const st = qStep(id), a = q.active[id]; if (st.t !== 'kills') continue; a.kills += n;
  if (a.kills >= st.n) setTimeout(() => qAdvance(id, 'Genug für heute Nacht.'), 0); else toast(`${Q[id].name}: ${a.kills}/${st.n}`); } }
function qReach() { if (!S.q || !E().map) return; for (const id in S.q.active) { const st = qStep(id); if (st.t === 'reach' && st.map === E().map.id) return qAdvance(id, 'Hier ist es.'); } }
function qLines() { const q = qState(); return Object.keys(q.active).map((id) => { const st = qStep(id), a = q.active[id];
  return `${Q[id].name} (${a.step + 1}/${Q[id].steps.length}): ${st.label}${st.t === 'spot' && st.ids.length > 1 ? ` — ${a.done.length}/${st.ids.length}` : st.t === 'kills' ? ` — ${a.kills}/${st.n}` : ''}`; }); }
function board() {
  if (flowOn()) return lockedMsg(); if (eventOn()) return;
  const q = qState(), list = Object.entries(Q).filter(([, d]) => d.board && (!d.needDone || S.flags.ev1 === 'done'));
  const status = list.map(([id, d]) => `${d.name}: ${q.daily.finished.includes(id) ? 'erledigt' : q.active[id] ? `Schritt ${q.active[id].step + 1}/${d.steps.length}` : 'offen'}`).join(' · ');
  const choices = night() ? [] : list.filter(([id]) => !q.active[id] && !q.daily.finished.includes(id)).map(([id, d]) => ({ t: `Übernehmen: ${d.name}`, f: () => qStart(id) }));
  if (S.unlocked.length > 1) choices.push({ t: 'Gruppe & Lager-Aufgaben', f: groupPanel });
  choices.push({ t: 'Zurück', f: null });
  say([{ who: 'Aufgabentafel', text: night() ? 'Nachts gibt es keine Dienste. ' + status : `Heutige Dienste (mehrstufig): ${status}`, choices }]);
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
  const B = new CB.Battle(S.party.map((id) => S.members[id]), foes, { recited: opt.recited, inv: S.inv, allyHelp: opt.allyHelp, noFlee: !!(opt.noFlee || opt.boss), enBonus: buffCombat(), onBuff: applyBuff });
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
  const e = S.flags.ev1;
  if (name === 'forest') {
    if (['cook', 'clearing'].includes(e)) { lockedMsg(); return false; }
    if (!night()) return true;
    if (!e || e === 'armed') { say(['Nachts bleibt jeder im Lager.']); return false; }
    if (eventOn()) { say(['Nicht jetzt.']); return false; }
    if (!protectedNow() || S.party.length < 2) { setTimeout(oneShot, 0); return true; }
    return true;
  }
  if (name === 'mosqueOut' && ['inside', 'chosen'].includes(e)) { say([e === 'inside' ? 'Erst einmal zu dir kommen. Ustadh Idris will mit dir reden.' : 'Niemand geht ohne Schutz hinaus. Sprecht zuerst mit Scheich Harun.']); return false; }
  if (name === 'mosqueIn' && ['flee', 'running', 'outside1'].includes(e)) { say(['Drinnen kauern die Kinder. Ustadh Idris hält die Plane zu: „Erst nachsehen — Waldrand im Norden!“']); return false; }
  if (name === 'hutLocked') { if (S.flags.revealed) return true; toast('Tareks Hütte ist abgeschlossen.'); return false; }
  if (name === 'cave') { if (e !== 'done') { lockedMsg(); return false; }
    if (!E().torchInfo().on && !S.flags.caveHint) { S.flags.caveHint = true; setTimeout(() => say(['Hinter dem Höhleneingang wird es stockdunkel. Ohne Fackel siehst du die Besessenen erst, wenn sie direkt vor dir stehen.', { text: '★ F zündet eine Fackel an (wenn du eine dabei hast). Fackeln gibt es bei Schmied Mustafa und bei Momo.' }]), 0); }
    return true; }
  if (name === 'bunker') return bunkerGate();
  if (name === 'bunkerOut') { if (S.flags.won) return true; say(['Die Luke ist von außen verriegelt.']); return false; }
  return true;
}
function onEnterMap(m) {
  if (!S) return;
  if (m.id === 'camp' && S.flags.ev1 === 'armed') setTimeout(startFirstNight, 0);
  qReach(); hud();
}
function onArrive(m, x, y) {
  const e = S.flags.ev1;
  if (m.id === 'camp' && e === 'outside1' && y <= 3 && x >= 28 && x <= 35) { firstNightTrigger(); return true; }
  if (m.id === 'forest' && e === 'expedition' && ++S.expSteps >= 6) { S.expSteps = -999; firstExpeditionFight(); return true; }
  const tr = m.triggers && m.triggers.find((q) => q.x === x && q.y === y && !S.flags[q.id]);
  if (tr) { say([tr.text], () => startBattle(tr.foes.map(([k, l]) => ({ key: k, lvl: l })), { bg: 'bunker', onWin: () => (S.flags[tr.id] = true) })); return true; }
  return false;
}
function gather(sp) {
  const lead = S.members[S.party[0]];
  if (lead.en < R.GATHER_COST) return toast('Zu erschöpft zum Sammeln. Lauf ein Stück, um Energie zu sammeln.');
  lead.en -= R.GATHER_COST;
  S.gathered.taken.push(sp.i); const k = 1 + (Math.random() < 0.4 ? 1 : 0); add(S.inv, sp.item, k); toast(`+${k} ${sp.item} (−${R.GATHER_COST} Energie)`); hud(); checkGather();
}
function openChest(c) {
  if (S.opened[c.id]) return toast('Leer.');
  if (c.needBear && !S.flags.bear) return say(['Der Bär liegt davor. Erst muss er weg.']);
  S.opened[c.id] = true; for (const [k, n] of Object.entries(c.items)) add(S.inv, k, n);
  const got = fmt(c.items);
  if (c.backpack) say(['Ein Rucksack. Auf dem Etikett: YUNUS.', 'Darin ein Zettel in Erwachsenenschrift: „Bunker — Luke hinter der Schmiede. Tag 12. — T.“', `Gefunden: ${got}.`]);
  else say([`Truhe geöffnet: ${got}.`]);
  hud();
}
function useSpot(sp) {
  if (sp.art === 'stone') {
    const sec = sp.section;
    if (S.dungeon.cleared.includes(sec)) return say(['Ein alter Grenzstein. Dahinter: Geröll und der neue Durchgang.']);
    if (!E().torchInfo().on) return say(['Zu dunkel, um etwas zu erkennen. Zünde eine Fackel an (F).']);
    const done = qSpot(sp.id), txt = M().collapse(S, sec);
    const go = () => { say(['Ein alter Grenzstein mit einem frisch geritzten Zeichen.', { text: txt }, { text: '★ Abschnitt bezwungen — ein neuer Weg ist offen.' }], () => { autosave('sectionCleared'); E().refreshNpcs(); }); };
    return done ? setTimeout(go, 0) : go();
  }
  if (marked(sp.id)) return toast('Sauber.');
  if (qSpot(sp.id)) return;
  say(['Hier ist es staubig. (Aufgabentafel: Moschee-Zelt fegen)']);
}
const door = () => say(['Der Eingang ist vorne in der Mitte.']);
const OBJ = {
  board, chest: storage, mtent: door, house: door, forge2: door, sanitary: door, wtent: door, hut: door,
  car: () => (eventOn() ? say(['Momos Auto. Der Kofferraum steht offen, Momo ist weg.']) : E().npcs.find((q) => q.id === 'momo') ? TALK.momo() : say(['Momos Auto.'])),
  bin: () => toast('Eine Mülltonne.'), goal: () => toast('Ein Fußballtor.'), reeds: () => say(['Schilf, so hoch wie du.']), flag: () => say(['Die grüne Lagerfahne flattert im Wind.']), field: () => toast('Der Fußballplatz.'),
  fire: () => say([U.fireLit(S) ? 'Das Feuer knistert. Funken steigen in den Nachthimmel.' : 'Die Feuerstelle. Nachts sitzen hier alle zusammen.']),
  bench: () => say(['Eine Holzbank am Lagerfeuer.']), benchv: () => say(['Eine Holzbank am Lagerfeuer.']), spring: () => say(['Klares, kaltes Quellwasser.']),
  shelf: () => say(['Bücher über Tafsir, Hadith und die Sira — und Kinderbücher mit Prophetengeschichten.']), pole: () => toast('Eine Zeltstange.'),
  basin: () => say(['Das Wudu-Becken.']), closet: () => say(['Eine Kammer mit Putzzeug.']), mats: () => say(['Gebetsteppiche, ordentlich gestapelt.']),
  lectern: () => say(['Das Buch des Speicher-Weisen. Sprich mit ihm, um zu speichern.']), mihrab: () => say(['Die Gebetsnische zeigt nach Mekka.']), rug: () => {},
  stove: () => say(['Der große Herd.']), counter: () => say(['Arbeitsplatte: Schneidebretter, Zwiebeln, ein Berg Kartoffeln.']), pantry: () => say(['Vorräte: Reis, Linsen, Mehl, Datteln.']),
  dtable: () => say(['Lange Esstische. Hier essen alle zusammen.']), barrel: () => toast('Ein Fass mit Wasser.'), crate: () => toast('Eine Kiste mit Altmetall-Resten.'),
  anvil: () => say(['Ein Amboss, warm vom Hämmern.']), furnace: () => say(['Die Esse glüht.']), trough: () => say(['Wasser zum Abschrecken.']),
  rack: () => say(['Der Waffenständer: Schilde, Stäbe, Pfannen — alles, was Mustafa verbessert hat.']),
  stall: (o) => say([marked(o.id) ? 'Blitzsauber.' : 'Diese Kabine müsste dringend geputzt werden. (Aufgabentafel: Sanitärhaus putzen)']),
  shower: () => say(['Eine einzelne Duschkabine mit abschließbarer Tür.']), sink: () => say(['Ein Waschbecken mit Spiegel. Du siehst müde aus.']),
  pack: (o, m) => say([D.DIALOG.pack[(o.y + m.id.length) % D.DIALOG.pack.length]]),
  mess: (o) => say([marked(o.id) ? 'Aufgeräumt.' : 'Socken, Chipstüten, ein einzelner Schuh … (Aufgabentafel: Zelte aufräumen)']),
  desk: (o, m) => say([m.id === 'hut1' ? 'Dienstpläne, Telefonnummern der Eltern, eine Thermoskanne Tee.' : 'Dein Schreibtisch: Programm für die nächsten Tage, ein Stift, der nicht schreibt.']),
  map: () => say(['Eine Karte der Umgebung. Im Nordwesten ist mit Bleistift eine Höhle eingekreist.']), cot: () => say(['Eine Liege. Hier wachst du nach einem K.O. auf.']),
  medshelf: () => say(['Verbandszeug, Kühlpacks, Pflaster mit Dinosauriern.']), mark: () => say(['Ein Zeichen, in die Wand geritzt. Du hast es schon einmal gesehen …']),
  notes: () => say(S.flags.revealed ? ['Tareks Notizen: Skizzen eines Bunkers, Daten, Namen von Campern. Und immer wieder dieses eine Zeichen.'] : ['Abgeschlossen.']),
  cage: () => say(['Ein rostiger Käfig.']), bigtree: () => say(['Ein uralter Baum. Unter seinen Ästen ist es still — kein Besessener kommt hierher.']),
  block: () => say(['Ein Hackklotz.']), stollen: () => say(['Ein vermauerter Stolleneingang. Ein Spalt führt ins Dunkel.']), cave: () => say(['Der Höhleneingang. Kalte Luft weht heraus.']),
  stump: () => { if (S.flags.axe || S.flags.ev1 !== 'clearing') return toast(S.flags.axe ? 'Ein alter Baumstumpf.' : 'Eine Axt steckt im Stumpf.'); S.flags.axe = true; hud(); say(['Du ziehst die Axt aus dem Baumstumpf. Schwer, aber gut in der Hand.']); },
  log: (o) => { if (S.flags.logs.includes(o.log.id)) return; if (!S.flags.axe) return say(['Ein umgestürzter Stamm. Ohne Axt geht hier nichts — sie steckt im Baumstumpf.']);
    const lead = S.members[S.party[0]]; lead.en = Math.max(0, lead.en - R.GATHER_COST); S.flags.logs.push(o.log.id); reward(10, 0, `Stamm zerlegt (${S.flags.logs.length}/3)`); },
  pile: () => { if (qSpot('woodpile')) return; if (S.flags.stacked) return toast('Ordentlich gestapelt.'); if (!U.logsFallen(S) || S.flags.logs.length < 3) return say([`Hier kommt das Holz hin. ${U.logsFallen(S) ? `Erst alle Stämme zerlegen (${S.flags.logs.length}/3).` : ''}`]); S.flags.stacked = true; finishClearing(); },
  vein: () => { if (S.flags.veinDay === S.day) return toast('Die Erzader ist für heute ausgeschöpft.'); S.flags.veinDay = S.day; add(S.inv, 'Altmetall'); toast('Altes Metall aus der Wand gebrochen: +1 Altmetall'); },
  bear: () => say(['Ein riesiger Bär schläft hier — seine Augen öffnen sich, tiefrot glühend.'], () => startBattle([{ key: 'bear', lvl: U.clamp(S.day - 3, 2, 8) }], { bg: 'cave', onWin: () => (S.flags.bear = true) })),
  gate: (o) => { const g = o.gate; if (S.dungeon.gates.includes(g.id)) return;
    if (!S.inv['Bolzenschneider']) return say(['Ein rostiges Gitter. Dahinter geht ein Gang Richtung Stollen. Mit einem Bolzenschneider käme man durch …']);
    M().openGate(S, g.id); say(['Knack. Das Gitter gibt nach — eine Abkürzung zum alten Stollen.']); },
};
function useObject(o, m) { if (o.id && qSpot(o.id)) return; (OBJ[o.k] || (() => {}))(o, m); }

/* ============================================================ NEW GAME */
function newGame(id) {
  setS(newState(id)); capWarned = false;
  E().clearMobs(); E().setExtra([]); E().enterMap('mosque', 5, 6, 'up'); ui().setMode('map'); hud();
  say([{ who: 'Scheich Harun', text: `Assalamu alaikum, ${CH[id].name}. Willkommen zurück im Lager Waldquelle — vierzehn Tage, und du bist einer unserer fünf erfahrenen Betreuer.` },
    { who: 'Scheich Harun', text: 'Rechts neben mir sitzt der Speicher-Weise. Bei ihm kannst du deinen Fortschritt niederschreiben — oder jederzeit im Pause-Menü.' },
    { text: 'Tipp: Steuerung und Regeln findest du jederzeit über „Info“ oben rechts.' }]);
}

WL.hooks = Object.assign(WL.hooks || {}, {
  say: (p, t) => ui().say(p, t), toast: (t) => ui().toast(t), hud: () => ui().hud(), hudParty: () => ui().hudParty(), busy: () => ui().mode !== 'map',
  stats: (m) => CB.stats(m), protected: () => protectedNow() && S.party.length >= 2,
  startBattle, talk, qNpc, useObject, useSpot, gather, openChest, pickUpMoney, fish, rest, gate, onEnterMap, onArrive,
});
WL.prog = {
  get S() { return S; }, newGame, newState, tick, save, load, del, listSlots, autosave, objective, objectiveBase, qTargets, marked, menu, useHot, useItem, setHot,
  rolesHtml, roleActs, startBattle, night, protectedNow, buffOn, sleepToMorning, newDay, qStart, migrate,
};
})(window);
