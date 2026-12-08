/* =====================================================================
   js/main.js — GAME-LOOP & OBERFLÄCHE · V6
   Modi: title · select · map · dialog · panel · battle · cutscene · fade · pause · info · confirm
   Stellt WL.ui bereit (für progression.js) und verbindet Eingabe, HUD, Kampf-UI,
   Titel- und Pause-Menü mit den Speicherplätzen.
   ===================================================================== */
(function (G) {
'use strict';
const D = G.DATA, WL = G.WL, U = WL.util, CB = WL.combat, CH = D.CHARS, R = D.RULES;
const $ = (s) => document.querySelector(s), esc = U.esc;
const PG = () => WL.prog, S = () => WL.S, E = WL.ent;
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
function panel(title, render, acts) { PN = { title, render, acts }; E.clearInput(); setMode('panel'); drawPanel(); }
function drawPanel() {
  const el = $('#panel'); if (!PN) { el.hidden = true; return; }
  el.hidden = false; el.innerHTML = `<div class="ph"><h2>${esc(PN.title)}</h2><button class="x" data-a="close">Schließen</button></div><div class="pb">${PN.render()}</div>`;
}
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
    return `<div class="pc"><b>${CH[id].name} <small>Lv${m.lvl}</small></b><div class="bar hp"><i style="width:${100 * m.hp / st.hp}%"></i></div><div class="bar en"><i style="width:${m.en}%"></i></div></div>`; }).join('');
}
function hudBuff() {
  const s = S(), el = $('#hud-buff'); if (!s || !PG().buffOn()) { el.hidden = true; return; }
  const t = Math.ceil(s.buffs.regen / 1000); el.hidden = false; el.textContent = `${R.BUFF[s.buffs.kind].name} ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}
function hudTorch() {
  const ti = E.torchInfo(), el = $('#hud-torch'); el.hidden = !ti.item || ti.ms <= 0;
  el.style.setProperty('--fuel', Math.round(ti.frac * 100) + '%'); el.querySelector('span').textContent = ti.item ? `${ti.item}${ti.on ? '' : ' (aus)'}` : '';
}
function hudHotbar() {
  const s = S(); document.querySelectorAll('#hotbar button').forEach((b, i) => {
    const n = s.hotbar[i]; b.querySelector('span').textContent = n || ''; let sm = b.querySelector('small'); if (!sm) { sm = document.createElement('small'); b.appendChild(sm); }
    const c = n ? s.inv[n] || 0 : 0; sm.textContent = n ? c : ''; b.classList.toggle('none', !!n && !c); b.title = n ? `${n}: ${D.ITEMS[n].desc}` : 'leer'; });
}

/* ============================================================ BATTLE UI */
let B = null, BO = null, BC = null, UI = { mode: 'wait', auto: false };
function battle(b, opt, cb) {
  B = b; BO = opt; BC = cb; E.clearInput();
  UI = { mode: 'wait', cur: null, sel: 0, auto: UI.auto, item: null, logN: 0, hp: null };
  setMode('battle'); document.body.classList.add('inbattle'); const el = $('#battle'); el.hidden = false; el.className = 'battle bg-' + (opt.bg || 'forest');
  $('#b-log').innerHTML = `<p>${opt.boss ? 'Endkampf!' : 'Besessene greifen an!'}${opt.recited ? ' Die Rezitation schwächt sie (−15 % ATK).' : ''}</p>`;
  renderBattle(); setTimeout(bStep, 500);
}
function bStep() {
  if (!B) return;
  const s = B.next(); flushLog();
  if (s.type === 'enemy') { UI.mode = 'wait'; UI.cur = s.unit; renderBattle(); return setTimeout(bStep, 700); }
  if (s.type === 'end') return endBattle(s.win, s.fled);
  UI.cur = s.unit; UI.mode = 'cmd'; UI.sel = 0; UI.autoAt = performance.now() + 380; renderBattle();
}
function autoAct() { if (!B || UI.mode !== 'cmd') return; const [c, a] = CB.autoCommand(B, UI.cur, { items: true }); if (!B.act(UI.cur, c, a)) B.act(UI.cur, 'defend'); UI.mode = 'wait'; flushLog(); renderBattle(); setTimeout(bStep, 600); }
function autoPump(now) { if (B && UI.auto && UI.mode === 'cmd' && now >= (UI.autoAt || 0)) autoAct(); }
function doAct(c, a) { if (!B.act(UI.cur, c, a)) return; UI.mode = 'wait'; flushLog(); renderBattle(); setTimeout(bStep, 600); }
function flushLog() {
  const box = $('#b-log'), lines = B.log.slice(UI.logN); UI.logN = B.log.length;
  for (const l of lines) { const p = document.createElement('p'); p.textContent = l; box.appendChild(p); }
  while (box.children.length > 5) box.removeChild(box.firstChild);
}
const battleItems = () => Object.entries(S().inv).filter(([n, c]) => c > 0 && D.ITEMS[n].battle);
const needsTarget = (u, c) => c === 'attack' || (c === 'special' && ['guard', 'combo'].includes(u.special));
function renderBattle() {
  const prev = UI.hp, all = [...B.units, ...B.enemies], now = all.map((u) => u.hp); UI.hp = now;
  const fx = (u) => { const i = all.indexOf(u); if (!prev || prev[i] === undefined) return ''; return now[i] < prev[i] ? ' hit' : now[i] > prev[i] ? ' heal' : ''; };
  const tags = (u) => [u.defending && 'Verteidigt', u.status.taunt && 'Schutzwall', u.status.weak && 'Geschwächt', u.status.feast && 'Gestärkt', u.status.pump && 'Aufgeputscht'].filter(Boolean).map((t) => `<span class="st">${t}</span>`).join('');
  const targeting = UI.mode === 'target';
  $('#b-foes').innerHTML = B.enemies.map((e, i) => `<button class="foe${e.hp <= 0 ? ' dead' : ''}${targeting && UI.sel === i ? ' sel' : ''}${UI.cur === e ? ' act' : ''}${fx(e)}" data-i="${i}" ${targeting && e.hp > 0 ? '' : 'tabindex="-1"'}>
    <img src="${E.foeImg(e.sprite)}" alt=""><span class="nm">${esc(e.name)}${e.boss ? '' : ` <small>Lv${e.lvl}</small>`}</span><span class="bar hp"><i style="width:${100 * e.hp / e.maxhp}%"></i></span>${tags(e)}</button>`).join('');
  $('#b-party').innerHTML = B.units.map((u) => `<div class="card${UI.cur === u ? ' act' : ''}${u.hp <= 0 ? ' ko' : ''}${fx(u)}"><b>${u.name}</b>
    <span class="num">HP ${u.hp}/${u.maxhp}</span><span class="bar hp"><i style="width:${100 * u.hp / u.maxhp}%"></i></span>
    <span class="num">EN ${u.en}/${R.EN_MAX}</span><span class="bar en"><i style="width:${u.en}%"></i><em></em></span><span class="sts">${tags(u)}</span></div>`).join('');
  const q = [UI.cur, ...B.queue].filter((u) => u && u.hp > 0).slice(0, 7);
  $('#b-round').textContent = `Runde ${B.round}`;
  $('#b-queue').innerHTML = q.map((u, i) => `<span class="${u.side === 'p' ? 'qp' : 'qe'}${i === 0 ? ' now' : ''}">${esc(u.name.split(' ').pop())} <small>${Math.round(u.spd)}</small></span>`).join('');
  $('#b-auto').textContent = UI.auto ? 'Auto: an' : 'Auto: aus';
  const cmd = $('#b-cmd'), u = UI.cur;
  if (UI.mode === 'cmd' && u) {
    const sp = CH[u.id].special, ok = u.en >= R.SPECIAL_COST;
    const btns = [['attack', 'Angriff', `${u.dmgType === 'spi' ? 'Geistiger' : 'Waffen'}schaden${R.ATTACK_COST ? ` · ${R.ATTACK_COST} EN` : ''}`], ['special', sp.name, `${R.SPECIAL_COST} EN · ${sp.desc}`], ['defend', 'Verteidigen', `−50 % Schaden, +${R.EN_REGEN_DEFEND} EN`],
      ['items', 'Items', `${battleItems().reduce((s, [, n]) => s + n, 0)} dabei`], ['flee', 'Fliehen', B.opt.noFlee ? 'Hier gibt es kein Entkommen' : `${Math.round(B.fleeChance() * 100)} % Chance`]];
    cmd.innerHTML = `<p class="who">${esc(u.name)} ist am Zug</p>` + btns.map(([k, l, d], i) => `<button data-c="${k}" class="${UI.sel === i ? 'sel' : ''}${k === 'flee' ? ' wide' : ''}" ${(k === 'special' && !ok) || (k === 'flee' && B.opt.noFlee) || (k === 'attack' && !B.canAttack(u)) ? 'disabled' : ''}><b>${i + 1} ${esc(l)}</b><small>${esc(d)}</small></button>`).join('');
  } else if (UI.mode === 'target') cmd.innerHTML = '<p class="who">Ziel wählen (Pfeile, Enter oder antippen)</p><button data-c="back"><b>Zurück</b></button>';
  else if (UI.mode === 'items') { const it = battleItems();
    cmd.innerHTML = '<p class="who">Item wählen</p>' + (it.length ? it.map(([n, c], i) => `<button data-item="${esc(n)}" class="${UI.sel === i ? 'sel' : ''}"><b>${esc(n)} ×${c}</b><small>${esc(D.ITEMS[n].desc)}</small></button>`).join('') : '<p class="note">Keine Kampf-Items. Koch welche in der Lagerküche.</p>') + '<button data-c="back"><b>Zurück</b></button>'; }
  else if (UI.mode === 'ally') cmd.innerHTML = `<p class="who">${esc(UI.item)} für wen?</p>` + B.units.map((p, i) => `<button data-ally="${i}" class="${UI.sel === i ? 'sel' : ''}" ${p.hp > 0 ? '' : 'disabled'}><b>${esc(p.name)}</b><small>HP ${p.hp}/${p.maxhp} · EN ${p.en}</small></button>`).join('') + '<button data-c="back"><b>Zurück</b></button>';
  else if (UI.mode !== 'done') cmd.innerHTML = `<p class="who">${u && u.side === 'e' ? esc(u.name) + ' handelt …' : '…'}</p>`;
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

/* ============================================================ TITLE / SELECT */
function showTitle(openSlots) {
  setMode('title'); ['#select', '#battle', '#dialog', '#panel', '#pause'].forEach((s) => ($(s).hidden = true)); document.body.classList.remove('inbattle');
  $('#title').hidden = false; renderTitleSlots();
  const has = PG().listSlots().some((s) => s.has); $('#btn-load').disabled = !has;
  const open = !!openSlots && has; $('#title-slots').hidden = !open; $('#title').classList.toggle('slots-open', open);
  $('#goal').textContent = 'Wähle „Neues Spiel“ oder lade einen Spielstand.';
}
function startPlaying() { $('#title').hidden = true; $('#select').hidden = true; $('#simout').hidden = true; resize(); }
function showSelect() {
  setMode('select'); $('#title').hidden = true; $('#select').hidden = false;
  $('#cards').innerHTML = D.CHAR_IDS.map((id) => { const c = CH[id], s = CB.stats(CB.newMember(id));
    return `<button class="cc" data-id="${id}"><canvas width="16" height="16" data-p="${id}"></canvas><b>${c.name}</b><span class="role">${c.role}</span>
    <span class="kv">HP ${s.hp} · ATK ${s.atk} · DEF ${s.def} · SPD ${s.spd} · GEI ${s.spi}</span><span class="kv">${c.weapons[0]} → ${c.weapons[3]}</span><span class="kv">${c.special.name}: ${c.special.desc}</span><span class="kv">Lager-Aufgabe: ${D.CAMP_ROLES[c.campRole].name}</span></button>`; }).join('');
  document.querySelectorAll('#cards canvas').forEach((cn) => cn.getContext('2d').drawImage(E.spriteCanvas(E.charPal(cn.dataset.p), 'down', 0), 0, 0));
  const f = $('#cards .cc'); f && f.focus();
}
$('#btn-new').addEventListener('click', showSelect);
$('#btn-select-back').addEventListener('click', () => showTitle());
$('#btn-load').addEventListener('click', () => { const open = $('#title-slots').hidden; $('#title-slots').hidden = !open; $('#title').classList.toggle('slots-open', open); renderTitleSlots(); });
$('#cards').addEventListener('click', (e) => { const b = e.target.closest('.cc'); if (!b) return; startPlaying(); PG().newGame(b.dataset.id); });
$('#btn-sim').addEventListener('click', () => {
  const out = $('#simout'); out.hidden = !out.hidden; if (out.hidden) return; out.innerHTML = '<p>Simuliere 3 × 10 Szenarien à 400 Kämpfe …</p>';
  setTimeout(() => {
    const modes = [['Smart + Items', { items: true }], ['Smart ohne Items', {}], ['Nur Angriff', { attackOnly: true }]];
    const rows = WL.sim.SCENARIOS.map((sc) => `<tr><td>${esc(sc.label)}</td>${modes.map(([, o]) => { const r = WL.sim.simulate(sc, { ...o, n: 400 }); return `<td class="n">${Math.round(r.win * 100)} %<small>${r.rounds.toFixed(1)} Rd · ${Math.round(r.hpLeft * 100)} % HP</small></td>`; }).join('')}</tr>`).join('');
    out.innerHTML = `<table><thead><tr><th>Ruhullah · Bilal · Shams</th>${modes.map(([n]) => `<th class="n">${n}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table><p class="note">Siegquote, Ø Runden, Ø HP übrig. Nachtkämpfe mit Rezitation (−15 % Gegner-ATK), Start-Energie 50. Angriffe kosten ${R.ATTACK_COST} Energie.</p>`;
  }, 30);
});

/* ============================================================ INFO */
let infoPrev = null;
function openInfo() { if (mode === 'info') return; infoPrev = mode; setMode('info'); E.clearInput(); $('#info').hidden = false; $('#info-close').focus(); }
function closeInfo() { $('#info').hidden = true; setMode(infoPrev || 'map'); infoPrev = null; }
$('#btn-info').addEventListener('click', openInfo); $('#btn-title-info').addEventListener('click', openInfo);
$('#info-close').addEventListener('click', closeInfo);
$('#info').addEventListener('click', (e) => { if (e.target.id === 'info') closeInfo(); });
$('#btn-menu').addEventListener('click', () => { if (mode === 'map') PG().menu(); else if (mode === 'panel') closePanel(); });
$('#btn-pause').addEventListener('click', () => { if (mode === 'pause') closePause(); else if (['map', 'panel'].includes(mode)) openPause(); });
$('#hotbar').addEventListener('click', (e) => { const b = e.target.closest('[data-slot]'); if (b && mode === 'map') { PG().useHot(+b.dataset.slot); hud(); } });

/* ============================================================ INPUT */
const KEYDIR = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
const isOk = (c) => c === 'KeyE' || c === 'Space' || c === 'Enter' || c === 'NumpadEnter';
addEventListener('keydown', (e) => {
  const c = e.code; if (KEYDIR[c] || isOk(c)) { if (!(e.target && e.target.tagName === 'BUTTON' && isOk(c) && ['title', 'select', 'pause', 'confirm', 'panel'].includes(mode))) e.preventDefault(); }
  if (mode === 'info') { if (c === 'Escape' || c === 'KeyI') closeInfo(); return; }
  if (mode === 'confirm') { if (c === 'Escape') confirmDone(false); return; }
  if (mode === 'title' || mode === 'select') { if (c === 'Escape' && mode === 'select') showTitle(); if (c === 'KeyI') openInfo(); return; }
  if (c === 'KeyI' && !e.repeat && !['fade', 'cutscene'].includes(mode)) return openInfo();
  if (mode === 'pause') { if (c === 'Escape' || c === 'KeyP') closePause(); return; }
  if (mode === 'map') {
    if (E.keyDown(c, e.repeat)) return; if (e.repeat) return;
    if (isOk(c) && !E.P.mv) return E.interact();
    if (c === 'KeyM') return PG().menu();
    if (c === 'Escape' || c === 'KeyP') return openPause();
    if (c === 'KeyF') { E.torchToggle(); return hud(); }
    if (/^Digit[1-5]$/.test(c)) { PG().useHot(+c.slice(5) - 1); return hud(); }
    return;
  }
  if (KEYDIR[c]) E.keyDown(c, true);   // gedrückt halten merken, damit nach dem Dialog sofort weitergelaufen wird
  if (e.repeat && !KEYDIR[c]) return;
  if (mode === 'dialog' && DL) { const p = DL.pages[DL.i];
    if (p.choices && KEYDIR[c]) { const d = KEYDIR[c]; DL.sel = (DL.sel + (d === 'down' || d === 'right' ? 1 : -1) + p.choices.length) % p.choices.length; renderDialog(); }
    else if (isOk(c)) advance(); else if (/^Digit[1-9]$/.test(c) && p.choices && p.choices[+c.slice(5) - 1]) advance(+c.slice(5) - 1);
    else if (c === 'Escape' && p.choices) { const back = p.choices.length - 1; advance(back); } }
  else if (mode === 'panel') { if (c === 'Escape' || c === 'KeyM') closePanel(); }
  else if (mode === 'battle') battleKey(c);
});
addEventListener('keyup', (e) => E.keyUp(e.code));
addEventListener('blur', () => E.clearInput());
$('#dialog').addEventListener('click', (e) => { if (mode !== 'dialog' || !DL) return; const b = e.target.closest('[data-c]'); if (b) return advance(+b.dataset.c); if (!DL.pages[DL.i].choices) advance(); });
document.querySelectorAll('#pad [data-k]').forEach((b) => {
  const k = b.dataset.k, parts = k.split('+');
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture && b.setPointerCapture(e.pointerId);
    if (U.DIRS[parts[0]]) {
      if (mode === 'map') return E.padDown(parts);
      if (parts.length === 1) dispatchEvent(new KeyboardEvent('keydown', { code: { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' }[k] }));
      return;
    }
    if (k === 'ShiftLeft') return E.padDown(parts);
    dispatchEvent(new KeyboardEvent('keydown', { code: k })); });
  const up = () => E.padUp(parts); b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
});

/* ============================================================ LOOP */
const cv = $('#screen'), g = cv.getContext('2d'); let VW = 320, VH = 240, last = 0, animT = 0, hudT = 0, frames = 0;
function resize() {
  const st = $('#stage'), w = st.clientWidth, h = st.clientHeight; if (!w || !h) return;
  const scale = Math.max(1, Math.round(w / (16 * (w < 560 ? 12 : 19)))); VW = Math.ceil(w / scale); VH = Math.ceil(h / scale); cv.width = VW; cv.height = VH; g.imageSmoothingEnabled = false;
}
new ResizeObserver(resize).observe($('#stage'));
function frame(t) {
  const dt = Math.min(50, t - last || 16); last = t; animT += dt; const s = S();
  frames++; if (mode === 'battle') autoPump(performance.now());
  if (s && !['title', 'select'].includes(mode)) {
    PG().tick(dt, mode); E.update(dt, mode);
    const m = E.map;
    if (m) {
      const { ppx, ppy } = E.playerPixel(), cam = WL.map.camera(m, ppx, ppy, VW, VH);
      WL.map.renderBase(g, m, cam, VW, VH, s);
      WL.map.renderDynamic(g, m, cam, { S: s, animT, dt, blink: Math.sin(animT / 200) > 0, targets: PG().qTargets(), marked: PG().marked, gather: E.gatherList(), ball: E.ball });
      E.draw(g, cam, animT);
      WL.map.renderDarkness(g, m, cam, { S: s, animT, lights: E.lights(), torchGlow: E.torchInfo().on });
    }
    hudT += dt; if (hudT > 400) { hudT = 0; hudClock(); hudBuff(); hudTorch(); if (mode === 'map') { $('#hud-place').textContent = m ? WL.map.placeName(m, E.P.x, E.P.y) : ''; $('#goal').textContent = PG().objective(); } }
  }
  requestAnimationFrame(frame);
}

WL.ui = { say, panel, closePanel, toast, hud, hudParty, fade, battle, openPause, showTitle, confirm: confirmBox, setMode, get mode() { return mode; } };
G.Main = { get frames() { return frames; }, get mode() { return mode; }, get S() { return S(); }, get battleState() { return B ? { ui: UI.mode, auto: UI.auto, cur: UI.cur && UI.cur.id, en: UI.cur && UI.cur.en, round: B.round, cmd: UI.cur && UI.cur.side === 'p' ? CB.autoCommand(B, UI.cur, { items: true }) : null, can: UI.cur && B.canAttack(UI.cur) } : null; } };
(() => { const box = document.createElement('div'); box.id = 'stage-chips'; box.className = 'stage-chips'; ['#hud-prot', '#hud-buff', '#hud-torch'].forEach((q) => box.appendChild($(q))); $('#stage').appendChild(box); })();
$('#hud-prot').textContent = 'Ayat al-Kursi'; $('#hud-prot').title = 'Schutz aktiv: Ayat al-Kursi rezitiert (nachts mit 2–3 Personen)';
WL.map.init(); showTitle(); requestAnimationFrame(frame);
})(window);
