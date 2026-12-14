/* =====================================================================
   js/ui/ui_manager.js — OBERFLÄCHE · V9.6
   Dialoge, Panels, HUD, die farbenfrohe Kampfoberfläche (Verlaufs-Balken, Bereit-Leuchten ab 60 EN,
   farbige Befehle, „AM ZUG“, Aggro-Abzeichen, schwebende Kampfzahlen), Startbildschirm mit
   Lagerfeuer-Szene und Fünf-Betreuer-Übersicht, Speicherplätze, Pause, visuelle Balance-Demo (ESC oben)
   und das Admin-/Kreativ-Tool: Code „ABC“ bei JEDER Nutzung neu, Knopf „Ausschalten / Sperren“, Schalter „Invincible“. Modi: title · map · dialog · panel · battle · cutscene
   · fade · pause · info · confirm · demo · admin
   ===================================================================== */
(function (G) {
'use strict';
const CR = G.CampRPG, D = CR.data, WL = CR, U = WL.util, CB = WL.combat, CH = D.CHARS, R = D.RULES, SP = WL.sprites;
const $ = (s) => document.querySelector(s), esc = U.esc;
const PG = () => WL.prog, S = () => WL.S, E = WL.ent;
const hpClass = (r) => (r > 0.5 ? 'hi' : r > 0.25 ? 'mid' : 'low');
const KEYDIR = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
const isOk = (c) => c === 'KeyE' || c === 'Space' || c === 'Enter' || c === 'NumpadEnter';
let mode = 'title';
const setMode = (m) => { mode = m; document.body.dataset.mode = m; };

/* ============================================================ DIALOG */
let DL = null;
function say(pages, then) {
  const prev = mode === 'dialog' && DL ? DL.prev : ['battle', 'panel'].includes(mode) ? mode : 'map';
  DL = { pages: pages.map((p) => (typeof p === 'string' ? { text: p } : p)), i: 0, sel: 0, then, prev };
  E.clearInput(); setMode('dialog'); renderDialog();
}
function renderDialog() {
  const el = $('#dialog'); if (!DL) { el.hidden = true; return; }
  const p = DL.pages[DL.i]; el.hidden = false;
  el.innerHTML = (p.who ? `<b class="who">${esc(p.who)}</b>` : '') + `<p>${esc(p.text)}</p>` +
    (p.choices ? '<div class="choices">' + p.choices.map((c, i) => `<button data-c="${i}" class="${i === DL.sel ? 'sel' : ''}">${esc(c.t)}</button>`).join('') + '</div>' : '<span class="more">▼</span>');
}
function advance(choice) {
  if (!DL) return; const p = DL.pages[DL.i];
  if (p.choices) { const c = p.choices[choice ?? DL.sel]; if (!c) return; const prev = DL.prev; DL = null; renderDialog(); setMode(prev === 'panel' && PN ? 'panel' : prev === 'battle' ? 'battle' : 'map'); c.f && c.f(); return; }
  if (++DL.i < DL.pages.length) { DL.sel = 0; return renderDialog(); }
  const then = DL.then, prev = DL.prev; DL = null; renderDialog(); setMode(prev === 'battle' ? 'battle' : prev === 'panel' && PN ? 'panel' : 'map'); then && then();
}

/* ============================================================ PANEL */
let PN = null;
function panel(title, render, acts, opts = {}) { PN = { title, render, acts, keys: opts.keys, after: opts.after }; E.clearInput(); setMode('panel'); drawPanel(); }
function drawPanel() {
  const el = $('#panel'); if (!PN) { el.hidden = true; return; }
  el.hidden = false; el.innerHTML = `<div class="ph"><h2>${esc(PN.title)}</h2><button class="x" data-a="close">Schließen</button></div><div class="pb">${PN.render()}</div>`;
  PN.after && PN.after();
}
function panelKey(c) { if (!PN || !PN.keys || !PN.keys(c)) return false; const sb = $('#panel .pb').scrollTop; drawPanel(); $('#panel .pb').scrollTop = sb; return true; }
function closePanel() { PN = null; drawPanel(); if (mode === 'panel') setMode('map'); hud(); }
$('#panel').addEventListener('click', (e) => {
  const b = e.target.closest('[data-a]'); if (!b || b.disabled || !PN) return;
  if (b.dataset.a === 'close') return closePanel();
  const sb = $('#panel .pb').scrollTop;
  PN.acts[b.dataset.a] && PN.acts[b.dataset.a](b.dataset.v); if (PN && mode === 'panel') { drawPanel(); $('#panel .pb').scrollTop = sb; } hud();
});

/* ============================================================ TOAST, FADE, HUD */
let toastT = 0;
function toast(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (el.hidden = true), 2800); }
function fade(cb) { const prev = mode; setMode('fade'); E.clearInput(); const f = $('#fade'); f.classList.add('on'); setTimeout(() => { if (mode === 'fade') setMode(prev === 'fade' ? 'map' : prev === 'dialog' ? 'map' : prev); cb(); f.classList.remove('on'); if (mode === 'fade') setMode('map'); }, 900); }
function hud() {
  const s = S(); if (!s) return;
  $('#hud-day').textContent = `Tag ${Math.min(s.day, D.STORY.lastDay)}/${D.STORY.lastDay}`;
  hudClock(); $('#hud-money').textContent = `${s.money} Geld`;
  $('#hud-place').textContent = E.map ? WL.map.placeName(E.map, E.P.x, E.P.y) : '';
  $('#hud-prot').hidden = !PG().protectedNow();
  hudParty(); hudBuff(); hudTorch(); hudHotbar();
  $('#goal').textContent = PG().objective();
}
function hudClock() { const s = S(), c = $('#hud-clock'); c.textContent = U.fmtClock(s); c.className = 'time ' + (U.isNight(s) ? 'night' : 'day'); }
function hudParty() {
  const s = S(); if (!s) return;
  $('#hud-party').innerHTML = s.party.map((id) => { const m = s.members[id], st = CB.stats(m);
    return `<div class="pc"><b>${CH[id].name} <small>Lv${m.lvl}</small></b><div class="bar hp ${hpClass(m.hp / st.hp)}"><i style="width:${100 * m.hp / st.hp}%"></i></div><div class="bar en${m.en >= R.SPECIAL_COST ? ' ready' : ''}"><i style="width:${m.en}%"></i></div></div>`; }).join('');
}
function hudBuff() {
  const s = S(), el = $('#hud-buff'); if (!s || !PG().buffOn()) { el.hidden = true; return; }
  const t = Math.ceil(s.buffs.regen / 1000); el.hidden = false; el.textContent = `${R.BUFF[s.buffs.kind].name} ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}
function hudTorch() {
  const ti = E.torchInfo(), el = $('#hud-torch'); el.hidden = !ti.item || (ti.ms === 0 && !ti.on) || (ti.permanent && !ti.on);
  el.style.setProperty('--fuel', Math.round(ti.frac * 100) + '%'); el.querySelector('span').textContent = ti.item ? `${ti.item} · Stufe ${ti.tier}${ti.on ? '' : ' (aus)'}` : '';
}
function hudHotbar() {
  const s = S(); document.querySelectorAll('#hotbar button').forEach((b, i) => {
    const n = s.hotbar[i]; b.querySelector('span').textContent = n || ''; let sm = b.querySelector('small'); if (!sm) { sm = document.createElement('small'); b.appendChild(sm); }
    const c = n ? s.inv[n] || 0 : 0, ti = E.torchInfo(), held = !!n && (s.held === n || (ti.on && ti.item === n));
    sm.textContent = n ? (D.ITEMS[n].torch && D.ITEMS[n].torch.steady ? '' : c) : ''; b.classList.toggle('none', !!n && !c && !held); b.classList.toggle('held', held);
    b.title = n ? `${n}: ${D.ITEMS[n].desc}${held ? ' — in der Hand (gleiche Taste: wegpacken)' : ''}` : 'leer'; });
}

/* ============================================================ BATTLE UI */
let B = null, BO = null, BC = null, UI = { mode: 'wait', auto: false };
function battle(b, opt, cb) {
  B = b; BO = opt; BC = cb; E.clearInput(); $('#b-pops').innerHTML = '';
  UI = { mode: 'wait', cur: null, sel: 0, auto: UI.auto, item: null, logN: 0, hp: null };
  setMode('battle'); document.body.classList.add('inbattle'); const el = $('#battle'); el.hidden = false; el.className = 'battle bg-' + (opt.bg || 'forest') + (opt.boss ? ' bossfight' : '');
  $('#b-log').innerHTML = `<p>${opt.boss ? 'Endkampf!' : 'Besessene greifen an!'}${opt.recited ? ' Die Rezitation schwächt sie (−15 % ATK).' : ''}</p>`;
  renderBattle(); setTimeout(bStep, 500);
}
function bStep() {
  if (!B) return;
  const s = B.next(); flushLog();
  if (s.type === 'enemy') { UI.mode = 'wait'; UI.cur = s.unit; renderBattle(); flushFx(); return setTimeout(bStep, 750); }
  if (s.type === 'end') return endBattle(s.win, s.fled);
  UI.cur = s.unit; UI.mode = 'cmd'; UI.sel = 0; UI.autoAt = performance.now() + 380; renderBattle();
}
function autoAct() { if (!B || UI.mode !== 'cmd') return; const [c, a] = CB.autoCommand(B, UI.cur, { items: true }); if (!B.act(UI.cur, c, a)) B.act(UI.cur, 'defend'); UI.mode = 'wait'; flushLog(); renderBattle(); flushFx(); setTimeout(bStep, 650); }
function autoPump(now) { if (B && UI.auto && UI.mode === 'cmd' && now >= (UI.autoAt || 0)) autoAct(); }
function doAct(c, a) { if (!B.act(UI.cur, c, a)) return; UI.mode = 'wait'; flushLog(); renderBattle(); flushFx(); setTimeout(bStep, 650); }
function flushLog() {
  const box = $('#b-log'), lines = B.log.slice(UI.logN); UI.logN = B.log.length;
  for (const l of lines) { const p = document.createElement('p'); p.textContent = l; box.appendChild(p); }
  while (box.children.length > 5) box.removeChild(box.firstChild);
}
const battleItems = () => Object.entries(S().inv).filter(([n, c]) => c > 0 && D.ITEMS[n].battle);
const needsTarget = (u, c) => c === 'attack' || (c === 'special' && ['guard', 'combo'].includes(u.special));
const CMD = [['attack', '▶', 'Angriff'], ['special', '✦', 'Spezial'], ['defend', '🛡', 'Verteidigen'], ['items', '🎒', 'Items'], ['flee', '🏃', 'Fliehen']];
function tags(u) {
  const t = [];
  if (u.status.taunt) t.push(`<span class="st aggro">🛡 AGGRO / SPOTT (${u.status.taunt} Rd.)</span>`);
  if (u.status.shield) t.push(`<span class="st shield">Schildwall −50 % (${u.status.shield} Rd.)</span>`);
  if (u.defending) t.push('<span class="st">Verteidigt</span>');
  if (u.status.weak) t.push('<span class="st weak">Geschwächt</span>');
  if (u.status.feast) t.push('<span class="st buff">Gestärkt</span>');
  if (u.status.pump) t.push('<span class="st buff">Aufgeputscht</span>');
  return t.join('');
}
function renderBattle() {
  const prev = UI.hp, all = [...B.units, ...B.enemies], now = all.map((u) => u.hp); UI.hp = now;
  const fx = (u) => { const i = all.indexOf(u); if (!prev || prev[i] === undefined) return ''; return now[i] < prev[i] ? ' hit' : now[i] > prev[i] ? ' heal' : ''; };
  const targeting = UI.mode === 'target';
  $('#b-foes').innerHTML = B.enemies.map((e, i) => `<button class="foe${e.hp <= 0 ? ' dead' : ''}${e.boss ? ' boss' : ''}${targeting && UI.sel === i ? ' sel' : ''}${UI.cur === e ? ' act' : ''}${fx(e)}" data-i="${i}" ${targeting && e.hp > 0 ? '' : 'tabindex="-1"'}>
    <img src="${SP.foeImg(e.sprite, e.tint)}" alt=""><span class="nm">${esc(e.name)}${e.boss ? '' : ` <small>Lv${e.lvl}</small>`}</span><span class="bar hp ${hpClass(e.hp / e.maxhp)}"><i style="width:${100 * e.hp / e.maxhp}%"></i></span><span class="sts">${tags(e)}</span></button>`).join('');
  $('#b-party').innerHTML = B.units.map((u, i) => { const ready = u.en >= R.SPECIAL_COST, c = CH[u.id].colors;
    return `<div class="card${UI.cur === u ? ' act' : ''}${u.hp <= 0 ? ' ko' : ''}${u.status.taunt ? ' taunting' : ''}${fx(u)}" data-u="${i}" style="--sig:${c.accent || c.shirt}">${UI.cur === u ? '<span class="turn">AM ZUG</span>' : ''}<b>${u.name}</b>
    <span class="num">HP ${u.hp}/${u.maxhp}</span><span class="bar hp ${hpClass(u.hp / u.maxhp)}"><i style="width:${100 * u.hp / u.maxhp}%"></i></span>
    <span class="num">EN ${u.en}/${R.EN_MAX}${ready ? ' <em class="rdy">✦ bereit</em>' : ''}</span><span class="bar en seg${ready ? ' ready' : ''}"><i style="width:${u.en}%"></i></span><span class="sts">${tags(u)}</span></div>`; }).join('');
  const q = [UI.cur, ...B.queue].filter((u) => u && u.hp > 0).slice(0, 7);
  $('#b-round').textContent = `Runde ${B.round}`;
  $('#b-queue').innerHTML = q.map((u, i) => `<span class="${u.side === 'p' ? 'qp' : 'qe'}${i === 0 ? ' now' : ''}">${esc(u.name.split(' ').pop())} <small>${Math.round(u.spd)}</small></span>`).join('');
  $('#b-auto').textContent = UI.auto ? 'Auto: an' : 'Auto: aus'; $('#b-auto').classList.toggle('on', !!UI.auto);
  const cmd = $('#b-cmd'), u = UI.cur;
  if (UI.mode === 'cmd' && u) {
    const sp = CH[u.id].special, ok = u.en >= R.SPECIAL_COST, desc = { attack: `${u.dmgType === 'spi' ? 'Geistiger' : 'Waffen'}schaden`, special: `${R.SPECIAL_COST} EN · ${sp.desc}`, defend: `−50 % Schaden, +${R.EN_REGEN_DEFEND} EN${u.id === 'ruhullah' ? ', 1 Runde Spott' : ''}`,
      items: `${battleItems().reduce((s, [, n]) => s + n, 0)} dabei`, flee: B.opt.noFlee ? 'Hier gibt es kein Entkommen' : `${Math.round(B.fleeChance() * 100)} % Chance` };
    cmd.innerHTML = `<p class="who">${esc(u.name)} ist am Zug</p>` + CMD.map(([k, ic, l], i) => `<button data-c="${k}" class="c-${k}${UI.sel === i ? ' sel' : ''}${k === 'special' && ok ? ' ready' : ''}" ${(k === 'special' && !ok) || (k === 'flee' && B.opt.noFlee) || (k === 'attack' && !B.canAttack(u)) ? 'disabled' : ''}><b><i>${ic}</i> ${i + 1} ${esc(k === 'special' ? `Spezial: ${sp.name}` : l)}</b><small>${esc(desc[k])}</small></button>`).join('');
  } else if (UI.mode === 'target') cmd.innerHTML = '<p class="who">Ziel wählen (Pfeile, Enter oder antippen)</p><button data-c="back"><b>Zurück</b></button>';
  else if (UI.mode === 'items') { const it = battleItems();
    cmd.innerHTML = '<p class="who">Item wählen</p>' + (it.length ? it.map(([n, c], i) => `<button data-item="${esc(n)}" class="c-items${UI.sel === i ? ' sel' : ''}"><b>${esc(n)} ×${c}</b><small>${esc(D.ITEMS[n].desc)}</small></button>`).join('') : '<p class="note">Keine Kampf-Items. Koch welche im Küchenzelt.</p>') + '<button data-c="back"><b>Zurück</b></button>'; }
  else if (UI.mode === 'ally') cmd.innerHTML = `<p class="who">${esc(UI.item)} für wen?</p>` + B.units.map((p, i) => `<button data-ally="${i}" class="${UI.sel === i ? 'sel' : ''}" ${p.hp > 0 ? '' : 'disabled'}><b>${esc(p.name)}</b><small>HP ${p.hp}/${p.maxhp} · EN ${p.en}</small></button>`).join('') + '<button data-c="back"><b>Zurück</b></button>';
  else if (UI.mode !== 'done') cmd.innerHTML = `<p class="who">${u && u.side === 'e' ? esc(u.name) + ' handelt …' : '…'}</p>`;
}
/* Schwebende Kampfzahlen über Gegnern und Karten (-24 · KRIT! -46 · +40 HP · +28 EN · 🛡 SPOTT!) */
function flushFx() {
  if (!B) return; const box = $('#b-pops'), root = $('#battle').getBoundingClientRect(), list = B.fx.splice(0), seen = new Map();
  for (const f of list) {
    const el = f.u.side === 'e' ? $(`#b-foes .foe[data-i="${B.enemies.indexOf(f.u)}"]`) : $(`#b-party .card[data-u="${B.units.indexOf(f.u)}"]`); if (!el) continue;
    const r = el.getBoundingClientRect(), n = seen.get(el) || 0; seen.set(el, n + 1);
    const pop = document.createElement('span'); pop.className = 'pop ' + f.kind; pop.textContent = f.text;
    pop.style.left = `${r.left - root.left + r.width / 2 + (n % 2 ? 14 : -14) * Math.min(n, 1)}px`; pop.style.top = `${r.top - root.top + r.height * 0.35 - n * 16}px`;
    box.appendChild(pop); setTimeout(() => pop.remove(), 1300);
    if (f.kind === 'dmg' || f.kind === 'crit') { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
  }
}
function chooseCmd(c) {
  const u = UI.cur;
  if (c === 'back') { UI.mode = 'cmd'; UI.sel = 0; return renderBattle(); }
  if (c === 'items') { UI.mode = 'items'; UI.sel = 0; return renderBattle(); }
  if (c === 'defend') return doAct('defend');
  if (c === 'flee') return B.opt.noFlee ? null : doAct('flee');
  if (c === 'special' && u.en < R.SPECIAL_COST) return;
  if (needsTarget(u, c)) { const alive = B.enemies.map((e, i) => (e.hp > 0 ? i : -1)).filter((i) => i >= 0); if (alive.length === 1) return doAct(c, alive[0]); UI.pending = c; UI.mode = 'target'; UI.sel = alive[0]; return renderBattle(); }
  doAct(c);
}
function chooseItem(n) { UI.item = n; if (D.ITEMS[n].party) return doAct('item', { name: n }); UI.mode = 'ally'; UI.sel = B.units.indexOf(UI.cur); renderBattle(); }
function endBattle(win, fled) {
  UI.mode = 'done'; UI.win = win; UI.fled = fled; renderBattle();
  const lines = BC.result(win, fled);
  $('#b-cmd').innerHTML = `<div class="res ${win || fled ? 'win' : 'lose'}">${lines.filter(Boolean).map((l) => `<p>${esc(l)}</p>`).join('')}<button data-res="1"><b>Weiter</b></button></div>`;
  setTimeout(() => { const b = $('#b-cmd [data-res]'); b && b.focus(); }, 50);
}
function closeBattle() {
  const { win, fled } = UI, cb = BC; $('#battle').hidden = true; document.body.classList.remove('inbattle'); B = null; BC = null; setMode('map'); hud();
  cb.close(win, fled);
}
$('#b-cmd').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b || b.disabled || !B && !b.dataset.res) return;
  if (b.dataset.res) return closeBattle();
  if (b.dataset.c) chooseCmd(b.dataset.c); else if (b.dataset.item) chooseItem(b.dataset.item); else if (b.dataset.ally) doAct('item', { name: UI.item, target: +b.dataset.ally });
});
$('#b-foes').addEventListener('click', (e) => { const b = e.target.closest('.foe'); if (!b || UI.mode !== 'target') return; const i = +b.dataset.i; if (B.enemies[i].hp > 0) doAct(UI.pending, i); });
$('#b-auto').addEventListener('click', () => { UI.auto = !UI.auto; renderBattle(); UI.autoAt = 0; });
function battleKey(c) {
  const d = KEYDIR[c];
  if (UI.mode === 'done') { if (isOk(c)) closeBattle(); return; }
  if (c === 'KeyQ') { UI.auto = !UI.auto; UI.autoAt = 0; renderBattle(); return; }
  if (UI.mode === 'cmd') { const keys = ['attack', 'special', 'defend', 'items', 'flee'];
    if (/^Digit[1-5]$/.test(c)) return chooseCmd(keys[+c.slice(5) - 1]);
    if (d) { UI.sel = (UI.sel + (d === 'down' || d === 'right' ? 1 : -1) + 5) % 5; return renderBattle(); }
    if (isOk(c)) { const b = $(`#b-cmd [data-c="${keys[UI.sel]}"]`); if (b && !b.disabled) chooseCmd(keys[UI.sel]); } return; }
  if (UI.mode === 'target') { const alive = B.enemies.map((e, i) => (e.hp > 0 ? i : -1)).filter((i) => i >= 0);
    if (d) { const k = alive.indexOf(UI.sel); UI.sel = alive[(k + (d === 'right' || d === 'down' ? 1 : -1) + alive.length) % alive.length]; return renderBattle(); }
    if (isOk(c)) return doAct(UI.pending, UI.sel); if (c === 'Escape' || c === 'Backspace') return chooseCmd('back'); }
  if (UI.mode === 'items') { const it = battleItems(); if (d && it.length) { UI.sel = (UI.sel + (d === 'down' ? 1 : -1) + it.length) % it.length; return renderBattle(); }
    if (isOk(c) && it[UI.sel]) return chooseItem(it[UI.sel][0]); if (c === 'Escape' || c === 'Backspace') return chooseCmd('back'); }
  if (UI.mode === 'ally') { if (d) { UI.sel = (UI.sel + (d === 'down' ? 1 : -1) + B.units.length) % B.units.length; return renderBattle(); }
    if (isOk(c) && B.units[UI.sel].hp > 0) return doAct('item', { name: UI.item, target: UI.sel }); if (c === 'Escape' || c === 'Backspace') return chooseCmd('back'); }
}

/* ============================================================ SLOTS (Titel & Pause) */
const fmtPlay = (ms) => { const m = Math.round((ms || 0) / 60000); return m < 60 ? `${m} Min.` : `${Math.floor(m / 60)} Std. ${m % 60} Min.`; };
const fmtDate = (t) => { try { return new Date(t).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } };
function slotHtml(sl, acts) {
  const m = sl.meta, cls = `slot${sl.has ? '' : ' empty'}${sl.auto ? ' auto' : ''}`;
  const info = m ? `<span class="s-meta">${esc(CH[m.chosen] ? CH[m.chosen].name : '?')} · Tag ${m.day}/${D.STORY.lastDay} · ${U.fmtClock({ clock: m.clock })}${m.won ? ' · gerettet' : ''}<br>${esc(m.place || '')}${m.party ? ' · ' + m.party.map((id) => CH[id].name).join(', ') : ''}</span>${m.savedAt ? `<time>${fmtDate(m.savedAt)} · Spielzeit ${fmtPlay(m.playMs)}</time>` : ''}` : `<span class="s-meta">${D.UI.menu.empty}</span>`;
  return `<li class="${cls}"><div class="s-main"><b>${esc(sl.name)}</b>${info}</div><div class="s-act">${acts}</div></li>`;
}
function renderTitleSlots() {
  $('#slot-list').innerHTML = PG().listSlots().map((sl) => slotHtml(sl, sl.has ? `<button data-load="${sl.id}">${D.UI.menu.load.split(' ')[0] === 'Spielstand' ? 'Laden' : 'Laden'}</button><button class="del" data-del="${sl.id}">${D.UI.menu.del}</button>` : '')).join('');
}
$('#slot-list').addEventListener('click', (e) => {
  const l = e.target.closest('[data-load]'), d = e.target.closest('[data-del]');
  if (l) { startPlaying(); if (!PG().load(l.dataset.load)) { toast('Dieser Spielstand ließ sich nicht laden.'); showTitle(); } }
  if (d) confirmBox(`„${PG().listSlots().find((s) => s.id === d.dataset.del).name}“ wirklich löschen?`, () => { PG().del(d.dataset.del); renderTitleSlots(); });
});
let ptab = 'save';
function openPause(tab) {
  if (!S()) return; if (tab) ptab = tab; E.clearInput(); pausePrev = mode === 'pause' ? pausePrev : mode; setMode('pause'); $('#pause').hidden = false; renderPause();
}
let pausePrev = 'map';
function closePause() { $('#pause').hidden = true; setMode(['map', 'panel'].includes(pausePrev) ? (pausePrev === 'panel' && PN ? 'panel' : 'map') : 'map'); hud(); }
function renderPause() {
  document.querySelectorAll('#pause [data-ptab]').forEach((b) => b.classList.toggle('on', b.dataset.ptab === ptab));
  const busy = U.eventOn(S()) || ['inside', 'chosen'].includes(S().flags.ev1);
  $('#pause-roles').hidden = ptab !== 'roles'; $('#pause-slots').hidden = ptab === 'roles';
  if (ptab === 'roles') { $('#pause-roles').innerHTML = PG().rolesHtml(false); return; }
  $('#pause-slots').innerHTML = PG().listSlots().filter((sl) => (ptab === 'save' ? !sl.auto && !sl.legacy : sl.has)).map((sl) => slotHtml(sl,
    ptab === 'save' ? `<button data-psave="${sl.id}" ${busy ? 'disabled title="Während dieser Szene kann nicht gespeichert werden."' : ''}>${sl.has ? D.UI.menu.overwrite : D.UI.menu.save}</button>` : `<button data-pload="${sl.id}">Laden</button>`)).join('') ||
    '<li class="slot empty"><div class="s-main"><b>Noch keine Spielstände</b></div></li>';
}
$('#pause').addEventListener('click', (e) => {
  const t = e.target.closest('[data-ptab]'); if (t) { ptab = t.dataset.ptab; return renderPause(); }
  const sv = e.target.closest('[data-psave]'); if (sv && !sv.disabled) { const id = sv.dataset.psave, has = PG().listSlots().find((s) => s.id === id).has;
    const go = () => { toast(PG().save(id) ? `Gespeichert: Tag ${S().day}, ${U.fmtClock(S())}.` : 'Speichern nicht möglich.'); renderPause(); };
    return has ? confirmBox('Diesen Speicherstand überschreiben?', go) : go(); }
  const ld = e.target.closest('[data-pload]'); if (ld) return confirmBox('Laden? Nicht gespeicherter Fortschritt geht verloren.', () => { $('#pause').hidden = true; closePanelSilent(); PG().load(ld.dataset.pload); });
  const rb = e.target.closest('[data-a]'); if (rb && ptab === 'roles') { const fn = PG().roleActs[rb.dataset.a]; if (fn && !rb.disabled) { fn(rb.dataset.v); renderPause(); } }
});
function closePanelSilent() { PN = null; drawPanel(); DL = null; renderDialog(); }
$('#pause-close').addEventListener('click', closePause);
$('#btn-to-title').addEventListener('click', () => confirmBox('Zum Hauptmenü? Nicht gespeicherter Fortschritt geht verloren.', () => { $('#pause').hidden = true; closePanelSilent(); showTitle(); }));
let confirmCb = null, confirmPrev = null;
function confirmBox(text, yes) { confirmCb = yes; confirmPrev = mode; setMode('confirm'); $('#confirm-t').textContent = text; $('#confirm').hidden = false; $('#confirm-yes').focus(); }
function confirmDone(ok) { $('#confirm').hidden = true; setMode(confirmPrev); const cb = confirmCb; confirmCb = null; if (ok && cb) cb(); }
$('#confirm-yes').addEventListener('click', () => confirmDone(true));
$('#confirm-no').addEventListener('click', () => confirmDone(false));

/* ============================================================ INFO */
let infoPrev = null;
function openInfo() { if (mode === 'info') return; infoPrev = mode; setMode('info'); E.clearInput(); $('#info').hidden = false; $('#info-close').focus(); }
function closeInfo() { $('#info').hidden = true; setMode(infoPrev || 'map'); infoPrev = null; }
$('#btn-info').addEventListener('click', openInfo); $('#btn-title-info').addEventListener('click', openInfo);
$('#info-close').addEventListener('click', closeInfo);
$('#info').addEventListener('click', (e) => { if (e.target.id === 'info') closeInfo(); });
$('#btn-menu').addEventListener('click', () => { if (mode === 'map') PG().menu(); else if (mode === 'panel') closePanel(); });
$('#btn-admin').addEventListener('click', () => openAdmin());
$('#btn-pause').addEventListener('click', () => { if (mode === 'pause') closePause(); else if (['map', 'panel'].includes(mode)) openPause(); });
$('#hotbar').addEventListener('click', (e) => { const b = e.target.closest('[data-slot]'); if (b && mode === 'map') { PG().useHot(+b.dataset.slot); hud(); } });

/* ============================================================ STARTBILDSCHIRM */
function showTitle(openSlots) {
  setMode('title'); ['#battle', '#dialog', '#panel', '#pause', '#demo', '#admin'].forEach((s) => ($(s).hidden = true)); document.body.classList.remove('inbattle');
  $('#title').hidden = false; renderTitleSlots(); renderShowcase();
  const has = PG().listSlots().some((s) => s.has); $('#btn-load').disabled = !has;
  const open = !!openSlots && has; $('#title-slots').hidden = !open; $('#title').classList.toggle('slots-open', open);
  $('#goal').textContent = 'Wähle „Neues Spiel“ oder lade einen Spielstand.'; $('#btn-admin').hidden = true;
}
function startPlaying() { $('#title').hidden = true; $('#title').classList.remove('picking'); WL.main && WL.main.resize(); $('#btn-admin').hidden = false; }
function renderShowcase() {
  $('#showcase').innerHTML = D.CHAR_IDS.map((id) => { const c = CH[id], m = CB.newMember(id), s = CB.stats(m), a = s.armor;
    return `<button class="sc" data-id="${id}" style="--sig:${c.colors.accent}"><canvas width="16" height="16" data-p="${id}"></canvas><b>${c.name}</b><span class="role">${c.role} · ${c.line}</span>
      <span class="eq">⚔ ${esc(c.weapons[0])}</span><span class="eq">🛡 ${esc(c.armors[0])}</span>
      <span class="kv">HP ${s.hp} · ATK ${s.atk} · DEF ${s.def} · SPD ${s.spd} · GEI ${s.spi}</span><span class="kv sp">✦ ${esc(c.special.name)}</span></button>`; }).join('');
  document.querySelectorAll('#showcase canvas').forEach((cn) => cn.getContext('2d').drawImage(SP.spriteCanvas(E.charPal(cn.dataset.p), 'down', 0), 0, 0));
}
$('#showcase').addEventListener('click', (e) => { const b = e.target.closest('.sc'); if (!b) return; startPlaying(); PG().newGame(b.dataset.id); });
$('#btn-new').addEventListener('click', () => { $('#title').classList.add('picking'); $('#showcase-hint').textContent = 'Wähle deinen Betreuer — klicke auf eine Karte.'; const f = $('#showcase .sc'); f && f.focus(); });
$('#btn-load').addEventListener('click', () => { const open = $('#title-slots').hidden; $('#title-slots').hidden = !open; $('#title').classList.toggle('slots-open', open); renderTitleSlots(); });
$('#btn-demo').addEventListener('click', () => openDemo());
$('#btn-title-admin').addEventListener('click', () => openAdmin());
let fireCtx = null;
function fireBox(cv, w, h) { // Lagerfeuer in den freien Bereich rechts neben dem Titel und über den fünf Karten setzen, damit alle fünf mit Abzeichen sichtbar sind
  const cr = cv.getBoundingClientRect(), th = $('#title .t-head').getBoundingClientRect(), sc = $('#title .showcase-wrap').getBoundingClientRect();
  const top = 0, bottom = Math.max(120, sc.top - cr.top - 6), left = th.right - cr.left + 8, right = w - 8;
  if (right - left >= 150) return { x: left, y: top, w: right - left, h: bottom - top };
  return { x: 0, y: top, w, h: bottom };
}
function drawTitle(t) {
  const cv = $('#title-fire'), w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
  const dpr = Math.min(2, G.devicePixelRatio || 1); if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); fireCtx = null; }
  fireCtx = fireCtx || cv.getContext('2d'); fireCtx.setTransform(dpr, 0, 0, dpr, 0, 0); SP.campfireScene(fireCtx, w, h, t, fireBox(cv, w, h));
}

/* ============================================================ VISUELLE BALANCE-DEMO (B · Esc/X schließt) */
const DM = { idx: 0, b: null, playing: false, timer: 0, prev: 'title', done: false, cur: null };
function openDemo() {
  if (mode === 'demo') return; DM.prev = mode; setMode('demo'); E.clearInput(); $('#demo').hidden = false;
  $('#demo-sc').innerHTML = WL.sim.SCENARIOS.map((s, i) => `<option value="${i}">${esc(s.label)}</option>`).join(''); $('#demo-sc').value = DM.idx; resetDemo(); $('#demo-play').focus();
}
function closeDemo() { if (mode !== 'demo') return; demoPause(); $('#demo').hidden = true; setMode(DM.prev === 'demo' ? 'title' : DM.prev); }
function resetDemo() {
  demoPause(); const sc = WL.sim.SCENARIOS[DM.idx], ps = WL.sim.party(['ruhullah', 'bilal', 'shams'], sc.lvl, sc.tier, sc.ulvl, 50);
  DM.b = new CB.Battle(ps, sc.foes.map(([k, l]) => CB.mkEnemy(k, l)), { recited: !sc.foes.some(([k]) => D.ENEMIES[k].boss), inv: { 'Kräutertee': 2, 'Datteln': 2 } });
  DM.done = false; DM.cur = null; DM.logN = 0; demoCap(`${sc.caption} Ruhullah (Tank), Bilal (Assassine) und Shams (Unterstützer) kämpfen automatisch — drück „Abspielen“ oder „Schritt“.`); renderDemo();
}
function demoCap(t) { $('#demo-cap').textContent = t; }
function explain(u, c, a, lines) {
  const sp = CH[u.id].special;
  if (c === 'special') return { guard: 'Ruhullah setzt Schildwall & Spott ein: Drei Runden lang greifen die Gegner fast nur noch ihn an, zwei Runden lang nimmt er nur halben Schaden.',
    whirl: `${u.name} wirbelt herum und trifft alle Gegner.`, combo: `${u.name} schlägt dreimal blitzschnell zu — jeder Schlag kann kritisch treffen.`,
    recite: `${u.name} rezitiert: geistiger Schaden an allen Besessenen, sie sind zwei Runden geschwächt.`, feast: `${u.name} teilt ein Festmahl aus: alle heilen sich und schlagen stärker zu.` }[sp.id] + ` (−${R.SPECIAL_COST} Energie)`;
  if (c === 'defend') return `${u.name} verteidigt sich: halber Schaden und +${R.EN_REGEN_DEFEND} Energie.${u.id === 'ruhullah' ? ' Der erhobene Schild lenkt die Gegner eine Runde lang auf ihn.' : ''}`;
  if (c === 'item') return `${u.name} benutzt ${a.name}.`;
  const need = R.SPECIAL_COST - u.en; return `${u.name} greift an. ${need > 0 ? `Noch ${need} Energie bis zur Spezialfähigkeit.` : 'Die Energie reicht für die Spezialfähigkeit — der Balken leuchtet golden.'}`;
}
function demoStep() {
  const b = DM.b; if (!b || DM.done) return;
  const s = b.next();
  if (s.type === 'end') { DM.done = true; demoPause(); DM.cur = null; renderDemo();
    const left = Math.round(100 * b.units.reduce((x, u) => x + u.hp, 0) / b.units.reduce((x, u) => x + u.maxhp, 0));
    return demoCap(s.win ? `Sieg nach ${b.round} Runden — die Gruppe hat noch ${left} % ihrer Lebenspunkte. „Neu starten“ würfelt den Kampf neu.` : `Niederlage nach ${b.round} Runden. In diesem Szenario hilft bessere Ausrüstung aus der Schmiede.`); }
  DM.cur = s.unit; const before = b.log.length;
  if (s.type === 'input') { const [c, a] = CB.autoCommand(b, s.unit, { items: true }); b.act(s.unit, c, a); demoCap(explain(s.unit, c, a)); }
  else { const tgt = b.log.slice(before - 1).join(' '); const t = b.units.find((u) => u.status.taunt && u.hp > 0);
    demoCap(`${s.unit.name} ist am Zug (SPD ${Math.round(s.unit.spd)}). ${b.log[b.log.length - 1] || ''}${t && b.log[b.log.length - 1] && b.log[b.log.length - 1].includes('Ruhullah') ? ' — der Spott wirkt.' : ''}`); }
  renderDemo(); demoFx();
}
function demoFx() {
  const list = DM.b.fx.splice(0); for (const f of list) { const el = f.u.side === 'e' ? $(`#demo-foes [data-i="${DM.b.enemies.indexOf(f.u)}"]`) : $(`#demo-party [data-u="${DM.b.units.indexOf(f.u)}"]`); if (!el) continue;
    const pop = document.createElement('span'); pop.className = 'pop ' + f.kind; pop.textContent = f.text; el.appendChild(pop); setTimeout(() => pop.remove(), 1100); }
}
function renderDemo() {
  const b = DM.b, q = [DM.cur, ...b.queue].filter((u) => u && u.hp > 0).slice(0, 8);
  $('#demo-queue').innerHTML = `<span class="rd">Runde ${b.round || 1}</span>` + q.map((u, i) => `<span class="${u.side === 'p' ? 'qp' : 'qe'}${i === 0 ? ' now' : ''}">${esc(u.name.split(' ').pop())} <small>${Math.round(u.spd)}</small></span>`).join('');
  $('#demo-foes').innerHTML = b.enemies.map((e, i) => `<div class="dc foe${e.hp <= 0 ? ' dead' : ''}${DM.cur === e ? ' act' : ''}" data-i="${i}"><img src="${SP.foeImg(e.sprite, e.tint)}" alt=""><b>${esc(e.name)}</b><span class="bar hp ${hpClass(e.hp / e.maxhp)}"><i style="width:${100 * e.hp / e.maxhp}%"></i></span><span class="sts">${tags(e)}</span></div>`).join('');
  $('#demo-party').innerHTML = b.units.map((u, i) => { const ready = u.en >= R.SPECIAL_COST;
    return `<div class="dc${u.hp <= 0 ? ' ko' : ''}${DM.cur === u ? ' act' : ''}" data-u="${i}" style="--sig:${CH[u.id].colors.accent}">${DM.cur === u ? '<span class="turn">AM ZUG</span>' : ''}<canvas width="16" height="16" data-p="${u.id}"></canvas><b>${u.name}</b>
      <span class="num">HP ${u.hp}/${u.maxhp}</span><span class="bar hp ${hpClass(u.hp / u.maxhp)}"><i style="width:${100 * u.hp / u.maxhp}%"></i></span><span class="num">EN ${u.en}</span><span class="bar en seg${ready ? ' ready' : ''}"><i style="width:${u.en}%"></i></span><span class="sts">${tags(u)}</span></div>`; }).join('');
  document.querySelectorAll('#demo-party canvas').forEach((cn) => cn.getContext('2d').drawImage(SP.spriteCanvas(E.charPal(cn.dataset.p), 'up', 0), 0, 0));
}
const DEMO_SPEED = [0, 1500, 950, 600, 320];
function demoPlay() { if (DM.done) resetDemo(); DM.playing = true; $('#demo-play').textContent = '⏸ Pause'; const tick = () => { if (!DM.playing) return; demoStep(); if (!DM.done) DM.timer = setTimeout(tick, DEMO_SPEED[+$('#demo-speed').value]); }; tick(); }
function demoPause() { DM.playing = false; clearTimeout(DM.timer); $('#demo-play').textContent = '▶ Abspielen'; }
$('#demo-play').addEventListener('click', () => (DM.playing ? demoPause() : demoPlay()));
$('#demo-step').addEventListener('click', () => { demoPause(); if (DM.done) resetDemo(); else demoStep(); });
$('#demo-reset').addEventListener('click', resetDemo);
$('#demo-close').addEventListener('click', closeDemo);
$('#demo-sc').addEventListener('change', (e) => { DM.idx = +e.target.value; resetDemo(); });

/* ============================================================ ADMIN- / KREATIV-TOOL („ABC“)
   Kein gespeicherter Login: Jedes Öffnen fragt den Code ABC neu ab. Schließen oder „Ausschalten / Sperren“ meldet ab;
   Sperren schaltet zusätzlich alle aktiven Cheats aus und bringt die Oberfläche in den normalen Spielerzustand zurück. */
let adminUnlockedNow = false, adminPrev = 'title', adminChar = 'sophjan', adminEdit = null;
const adminUnlocked = () => adminUnlockedNow;
const TELEPORT = [['camp', 'Lager (Platz)'], ['clearing', 'Westliche Lichtung'], ['forest_1', 'Waldabschnitt 1 · Nordwald'], ['forest_2', 'Waldabschnitt 2 · Moos-Birkenwald'], ['forest_3', 'Waldabschnitt 3 · Nebel-Tannenwald'],
  ['forest_4', 'Waldabschnitt 4 · Dornen-Dämmerwald'], ['forest_5', 'Waldabschnitt 5 · Schatten-Zedernwald'], ['cave_1', 'Höhle 1 · Steinschlund'], ['cave_2', 'Höhle 2 · Moosgrotte'], ['cave_3', 'Höhle 3 · Nebelschacht'],
  ['cave_4', 'Höhle 4 · Dornengewölbe'], ['cave_5', 'Höhle 5 · Obsidiantiefe'], ['bunker', 'WW2-Bunker'], ['mosque', 'Moschee-Zelt'], ['kitchen', 'Küchenzelt'], ['forge', 'Schmiede-Zelt'], ['sanitary', 'Sanitär-Zelt'], ['hut3', 'Dein Betreuer-Zelt']];
function openAdmin() { if (mode === 'admin') return; adminUnlockedNow = false; adminPrev = mode; setMode('admin'); E.clearInput(); $('#admin').hidden = false; renderAdmin(); const i = $('#admin-code'); i && i.focus(); }
function closeAdmin() { adminUnlockedNow = false; $('#admin').hidden = true; setMode(adminPrev === 'admin' ? 'title' : adminPrev); hud(); }
function lockAdmin() { PG().admin.lockAdmin(); adminUnlockedNow = false; adminEdit = null; $('#admin').hidden = true; setMode(adminPrev === 'admin' ? 'title' : adminPrev); hud(); toast('🔒 Admin-Kreativ-Tool ausgeschaltet und gesperrt — alle Cheats sind aus. Zum Öffnen wieder Code ABC.'); }
function renderAdmin() {
  const body = $('#admin-body'), s = S(), A = (s && s.admin) || {};
  if (!adminUnlockedNow) { body.innerHTML = `<p>Gib den Code ein — er wird bei <b>jeder</b> Nutzung neu abgefragt.</p><form id="admin-form" class="code"><input id="admin-code" maxlength="8" autocomplete="off" aria-label="Code"><button class="big primary">Anmelden</button></form><p id="admin-msg" class="note"></p>`; return; }
  const inGame = !!s && adminPrev !== 'title', who = s ? s.chosen : adminChar, ed = adminEdit || (s ? s.party[0] : who);
  const lock = `<div class="adlock"><button data-ad="lock" class="lockbtn">🔒 Admin-Kreativ-Tool ausschalten / Sperren</button><small>Schaltet alle Cheats aus. Beim nächsten Öffnen wird der Code ABC erneut abgefragt.</small></div>`;
  const chapters = `<h3>Makro · Kapitel- & Meilenstein-Sprung (Tag 1–14)</h3>${inGame ? '' : `<p class="note">Spielen als: ${D.CHAR_IDS.map((id) => `<button data-ad="char" data-v="${id}" class="${id === who ? 'sel' : ''}">${CH[id].name}</button>`).join(' ')}</p>`}
    <div class="chapters">${D.CHAPTERS.map((c) => `<button data-ad="jump" data-v="${c.id}"><b>${c.name}</b><small>${esc(c.title)} · ${c.days}</small></button>`).join('')}</div>`;
  if (!inGame) { body.innerHTML = lock + chapters + '<p class="note">Alle weiteren Werkzeuge (Teleporter, Tag/Nacht, Ayat al-Kursi, Gegner entfernen, Gruppe & Level, Ausrüstung, Noclip, Invincible, Tempo, Buffs, Gegenstände) gibt es im laufenden Spiel über den 🛠-Knopf oben — ebenfalls mit Code ABC.</p>'; return; }
  const m = s.members[ed], tog = (k, l) => `<label><input type="checkbox" data-ad="flag" data-v="${k}" ${A[k] ? 'checked' : ''}> ${l}</label>`;
  const num = (k, v, min, max) => `<label class="num">${{ lvl: 'Level', weaponTier: 'Waffe Stufe', weaponLvl: 'Waffe Lv', armorTier: 'Rüstung Stufe', armorUpgradeLvl: 'Rüstung Lv' }[k]} <input type="number" min="${min}" max="${max}" value="${v}" data-ad="cset" data-v="${k}"></label>`;
  const items = Object.keys(D.ITEMS).sort();
  body.innerHTML = lock + chapters + `
    <div class="adrow"><label class="lvl">Tag <input type="range" min="1" max="${D.STORY.lastDay}" value="${s.day}" data-ad="day"><output>${s.day}</output></label>
      <button data-ad="daynight">${PG().night() ? '☀ Tag machen' : '🌙 Nacht machen'}</button><button data-ad="ayat">${PG().protectedNow() ? 'Ayat al-Kursi: an → aus' : 'Ayat al-Kursi: aus → an'}</button><button data-ad="despawn">Gegner auf der Karte entfernen</button></div>
    <div class="adrow"><label>Teleporter <select id="ad-map">${TELEPORT.map(([id, l]) => `<option value="${id}" ${E.map && E.map.id === id ? 'selected' : ''}>${l}</option>`).join('')}</select></label><button data-ad="tp">Hinreisen</button></div>
    <h3>Makro · Gruppe & Level</h3><div class="roster">${D.CHAR_IDS.map((id) => `<label class="rm"><input type="checkbox" data-ad="partymem" data-v="${id}" ${s.party.includes(id) ? 'checked' : ''}> ${CH[id].name}
      <input type="range" min="1" max="15" value="${s.members[id].lvl}" data-ad="lvlc" data-v="${id}"><output>Lv ${s.members[id].lvl}</output></label>`).join('')}</div>
    <h3>Mikro · Figur, Werte & Ausrüstung</h3><div class="adrow"><select data-ad="achar">${D.CHAR_IDS.map((id) => `<option value="${id}" ${id === ed ? 'selected' : ''}>${CH[id].name}</option>`).join('')}</select>
      ${num('lvl', m.lvl, 1, 20)}${num('weaponTier', m.weaponTier, 1, 3)}${num('weaponLvl', m.weaponLvl, 1, 5)}${num('armorTier', m.armorTier, 1, 3)}${num('armorUpgradeLvl', m.armorUpgradeLvl, 1, 5)}
      <span class="note">${(() => { const st = CB.stats(m); return `HP ${st.hp} · ATK ${st.atk} · DEF ${st.def} · SPD ${st.spd} · GEI ${st.spi}`; })()}</span><button data-ad="heal">Alle heilen</button><button data-ad="gear">Alle: Stufe 3 / Lv 5</button></div>
    <h3>Mikro · Situations-Schalter</h3><div class="toggles">${tog('noclip', 'Noclip (durch Zelte und Bäume)')}${tog('oob', 'Außerhalb der Karte laufen')}${tog('invincible', 'Invincible (0 Schaden erhalten)')}${tog('infEnergy', 'Unendlich Energie')}${tog('instantWin', 'Sofortsieg im Kampf')}${tog('fleeAlways', '100 % Flucht (nicht bei Bossen)')}</div>
    <div class="adrow"><label>Tempo <select data-ad="speed">${[1, 1.5, 2, 3].map((v) => `<option value="${v}" ${(A.speed || 1) === v ? 'selected' : ''}>${v}×</option>`).join('')}</select></label>
      <span>Buffs (30 Min.):</span><button data-ad="buff" data-v="soup">Pilzsuppe</button><button data-ad="buff" data-v="drink">Energydrink</button><button data-ad="buff" data-v="off">Buff aus</button></div>
    <h3>Mikro · Gegenstände & Geld</h3><div class="adrow"><select id="ad-item">${items.map((n) => `<option>${esc(n)}</option>`).join('')}</select><input id="ad-qty" type="number" min="1" max="99" value="1" aria-label="Anzahl"><button data-ad="give">Geben</button>
      <input id="ad-coins" type="number" min="-9999" max="99999" value="100" aria-label="Geld"><button data-ad="coins">Geld geben</button><button data-ad="items">Alle Items</button><button data-ad="unlock">Alle 5 Betreuer</button></div>`;
}
$('#admin').addEventListener('submit', (e) => { e.preventDefault(); const v = ($('#admin-code').value || '').trim();
  if (v.toUpperCase() === CR.config.ADMIN_CODE) { adminUnlockedNow = true; renderAdmin(); toast('Admin- / Kreativ-Tool geöffnet. Code wird beim nächsten Mal wieder abgefragt.'); }
  else { $('#admin-msg').textContent = 'Falscher Code.'; } });
$('#admin').addEventListener('click', (e) => {
  const b = e.target.closest('[data-ad]'); if (!b || b.tagName === 'INPUT' || b.tagName === 'SELECT' || !adminUnlockedNow) return; const k = b.dataset.ad, v = b.dataset.v, A = PG().admin;
  if (k === 'lock') return lockAdmin();
  if (k === 'char') { adminChar = v; return renderAdmin(); }
  if (k === 'jump') { const fromTitle = adminPrev === 'title' || !S(); adminUnlockedNow = false; $('#admin').hidden = true; closePanelSilent(); if (fromTitle) startPlaying(); setMode('map'); A.jumpChapter(+v, fromTitle ? adminChar : S().chosen); $('#btn-admin').hidden = false; return; }
  if (k === 'tp') { A.teleport($('#ad-map').value); toast('Teleportiert.'); return renderAdmin(); }
  if (k === 'daynight') A.toggleDay(); if (k === 'ayat') A.toggleAyat(); if (k === 'despawn') A.despawn(); if (k === 'heal') A.healParty(); if (k === 'gear') A.maxGear();
  if (k === 'buff') A.buff(v); if (k === 'give') A.giveItem($('#ad-item').value, +$('#ad-qty').value); if (k === 'coins') A.money(+$('#ad-coins').value);
  if (k === 'items') A.allItems(); if (k === 'unlock') A.unlockAll();
  toast('Erledigt.'); renderAdmin();
});
$('#admin').addEventListener('change', (e) => { const t = e.target, A = PG().admin, k = t.dataset.ad; if (!k || !adminUnlockedNow) return;
  if (k === 'flag') A.setAdmin(t.dataset.v, t.checked);
  if (k === 'day') A.setDay(+t.value);
  if (k === 'speed') A.setAdmin('speed', +t.value);
  if (k === 'partymem') { const s = S(), ids = D.CHAR_IDS.filter((id) => (id === t.dataset.v ? t.checked : s.party.includes(id))); if (ids.length > R.MAX_PARTY) { t.checked = false; toast(`Höchstens ${R.MAX_PARTY} in der Gruppe.`); return; } A.setParty(ids); }
  if (k === 'lvlc') A.setChar(t.dataset.v, 'lvl', +t.value);
  if (k === 'achar') adminEdit = t.value;
  if (k === 'cset') A.setChar(adminEdit || S().party[0], t.dataset.v, +t.value);
  if (k !== 'flag') renderAdmin(); });
$('#admin').addEventListener('input', (e) => { const t = e.target; if ((t.dataset.ad === 'day' || t.dataset.ad === 'lvlc') && t.nextElementSibling) t.nextElementSibling.textContent = (t.dataset.ad === 'lvlc' ? 'Lv ' : '') + t.value; });
$('#admin-close').addEventListener('click', closeAdmin);

WL.ui = { say, panel, closePanel, toast, hud, hudParty, fade, battle, openPause, closePause, showTitle, startPlaying, confirm: confirmBox, setMode, get mode() { return mode; },
  openInfo, closeInfo, openDemo, closeDemo, openAdmin, closeAdmin, lockAdmin, drawTitle, advance, renderDialog, battleKey, confirmDone, autoPump, hudClock, hudBuff, hudTorch, panelKey, hudHotbar,
  get dialog() { return DL; }, get panelOpen() { return !!PN; } };
G.Main = { get mode() { return mode; }, get S() { return S(); }, get battleState() { return B ? { ui: UI.mode, auto: UI.auto, cur: UI.cur && UI.cur.id, round: B.round } : null; }, get demo() { return DM; }, get adminUnlocked() { return adminUnlockedNow; } };
(() => { const box = document.createElement('div'); box.id = 'stage-chips'; box.className = 'stage-chips'; ['#hud-prot', '#hud-buff', '#hud-torch'].forEach((q) => box.appendChild($(q))); $('#stage').appendChild(box); })();
})(window);
