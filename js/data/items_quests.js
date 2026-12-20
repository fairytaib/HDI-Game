/* =====================================================================
   js/data/items_quests.js — GEGENSTÄNDE, LÄDEN, AUFGABEN, STORY · V10.3
   Items (deklarativ), Küche, Schmiede (Waffe + Rüstung), Momo, Schwarzmarkt,
   die 8 Lager-Aufgaben der schwarzen 2×4-Tafel, Aufgaben der Weisen,
   Dungeon-Questreihe, Kapitel, Tagesereignisse, Dialoge, Eremit, NPCs.
   ===================================================================== */
(function (G) {
'use strict';
const D = G.CampRPG.data;

/* ---------------------------------------------------------------- ITEMS
   heal / en: sofort · party: alle · buff: 30-Min.-Buff · contraband: im Lager verboten · torch: Licht (5 Stufen)
   Essen (food/meal/contraband mit heal/en) fragt vor dem Verzehr nach: [Ja, essen] / [Nein, behalten].
   Aufheben kostet nie Energie (CONFIG.ITEM_PICKUP_ENERGY_COST = 0). */
const ITEMS = {
  'Datteln':         { kind: 'food', desc: '+25 HP (ein Ziel)', battle: true, heal: 25 },
  'Kräutertee':      { kind: 'food', desc: '+60 HP (ein Ziel)', battle: true, heal: 60 },
  'Gummibärchen':    { kind: 'food', desc: '+35 HP (ein Ziel)', battle: true, heal: 35 },
  'Eistee':          { kind: 'food', desc: '+40 Energie (ein Ziel)', battle: true, en: 40 },
  'Studentenfutter': { kind: 'food', desc: '+25 HP und +25 Energie (ein Ziel)', battle: true, heal: 25, en: 25 },
  'Beereneintopf':   { kind: 'meal', desc: '+15 HP und +50 Energie (ein Ziel)', battle: true, heal: 15, en: 50 },
  'Gegrillter Fisch':{ kind: 'meal', desc: '+50 HP und +10 Energie (ein Ziel)', battle: true, heal: 50, en: 10 },
  'Lagerfeuersuppe': { kind: 'meal', desc: '+40 HP und +15 Energie für alle', battle: true, party: true, heal: 40, en: 15 },
  'Pilzsuppe':       { kind: 'meal', desc: '+20 HP und +20 Energie für alle, 30 Min. verstärkte Energie-Regeneration', battle: true, party: true, heal: 20, en: 20, buff: 'soup' },
  'Honigfladen':     { kind: 'meal', desc: '+30 HP und +40 Energie für alle', battle: true, party: true, heal: 30, en: 40 },
  'Energydrink':     { kind: 'contraband', desc: '+15 Energie, 30 Min. stark erhöhte Energie-Regeneration (Laufen ×4, Kampf +10/Zug). Im Lager verboten!', battle: true, en: 15, buff: 'drink', contraband: true },
  'Pre-Workout-Pulver': { kind: 'contraband', desc: 'Gruppe +30 % ATK für 3 Runden und +20 Energie. Im Lager verboten!', battle: true, party: true, en: 20, battleBuff: { atk: 1.3, rounds: 3 }, contraband: true },
  'Waldkräuter':     { kind: 'ingredient', desc: 'Zutat aus dem Wald' },
  'Waldpilze':       { kind: 'ingredient', desc: 'Zutat aus dem Wald' },
  'Beeren':          { kind: 'ingredient', desc: 'Zutat aus dem Wald' },
  'Fisch':           { kind: 'ingredient', desc: 'Zutat — Koch Yasin grillt ihn' },
  'Wildhonig':       { kind: 'ingredient', desc: 'Seltene Zutat' },
  'Feuerholz-Scheit':{ kind: 'material', desc: 'Für Küche, Fackeln und die Sturmlaterne' },
  'Rohes Eisenerz':  { kind: 'ore', desc: 'Schmiede: Material-Stufe 2 für Waffe oder Rüstung' },
  'Dunkelstahl-Barren': { kind: 'ore', desc: 'Schmiede: Material-Stufe 3 für Waffe oder Rüstung' },
  // Licht in fünf Stufen — jede Stufe leuchtet weiter und klarer. Kerze und Fackel brennen ab, ab Stufe 3 hält das Licht dauerhaft.
  'Kerze':           { kind: 'light', desc: 'Lichtstufe 1: kleiner, flackernder, warmer Lichtkreis. Brennt 5 Minuten (T)', torch: { tier: 1, radius: 40, ms: 5 * 60 * 1000, glow: 'warm' } },
  'Fackel':          { kind: 'light', desc: 'Lichtstufe 2: normales, warmes Fackellicht. Brennt 6 Minuten (T)', torch: { tier: 2, radius: 68, ms: 6 * 60 * 1000, glow: 'warm' } },
  'Öllampe':         { kind: 'light', desc: 'Lichtstufe 3: weiter, ruhiger, goldener Lichtkreis. Hält dauerhaft (T)', torch: { tier: 3, radius: 100, steady: true, glow: 'gold' }, keep: true },
  'Starke Sturmlaterne': { kind: 'light', desc: 'Lichtstufe 4: Gas-Sturmlaterne, breiter, heller Lichtkreis. Hält dauerhaft (T)', torch: { tier: 4, radius: 140, steady: true, glow: 'bright' }, keep: true },
  'Fette LED-Taschenlampe': { kind: 'light', desc: 'Lichtstufe 5: weißer, klarer Strahl — erhellt fast den ganzen Bildschirm. Hält dauerhaft (T)', torch: { tier: 5, radius: 250, steady: true, glow: 'white' }, keep: true },
  // Puzzleteile / Nachschlüssel aus den fünf Höhlen
  'Puzzleteil 1':    { kind: 'key', desc: 'Nachschlüssel aus Höhle 1. Öffnet eine Baumreihe am Ostrand von Waldabschnitt 1.', keep: true },
  'Puzzleteil 2':    { kind: 'key', desc: 'Nachschlüssel aus Höhle 2. Öffnet die Baumreihe zu Waldabschnitt 3.', keep: true },
  'Puzzleteil 3':    { kind: 'key', desc: 'Nachschlüssel aus Höhle 3. Öffnet die Baumreihe zu Waldabschnitt 4.', keep: true },
  'Puzzleteil 4':    { kind: 'key', desc: 'Nachschlüssel aus Höhle 4. Öffnet die Baumreihe zu Waldabschnitt 5.', keep: true },
  'Puzzleteil 5':    { kind: 'key', desc: 'Das letzte Teil. Zusammengesetzt zeigen alle fünf eine Karte: Der Bunker-Eingang liegt direkt links (westlich) vom Schmiede-Zelt.', keep: true },
  'Angel':           { kind: 'tool', desc: 'Zum Angeln am See (ans Ufer stellen, aufs Wasser schauen, E)' },
  'Putz-Set':        { kind: 'tool', desc: 'Eimer, Bürste, Handschuhe — für das Sanitärhaus' },
  'Volleyball':      { kind: 'quest', desc: 'Gehört ans Beachvolleyballfeld' },
  'Kuscheltier':     { kind: 'quest', desc: 'Fundsache: ein zerdrückter Stoffhase' },
  'Taschenlampe':    { kind: 'quest', desc: 'Fundsache: Batterien fast leer' },
  'Kappe':           { kind: 'quest', desc: 'Fundsache: eine grüne Kappe, Name innen: „Musa“' },
  'Kronkorken':      { kind: 'currency', desc: 'Tauschware auf dem Schwarzmarkt' },
};
const HOTBAR = { size: 5, defaults: ['Datteln', 'Kerze', null, null, null] };
const LIGHT_ORDER = ['Fette LED-Taschenlampe', 'Starke Sturmlaterne', 'Öllampe', 'Fackel', 'Kerze'];   // T nimmt das beste Licht
const EDIBLE = (it) => !!it && ['food', 'meal', 'contraband'].includes(it.kind) && !!(it.heal || it.en);

/* --------------------------------------------------------- KÜCHE & SCHMIEDE */
const RECIPES = [
  { out: 'Kräutertee', need: { 'Waldkräuter': 2 } },
  { out: 'Pilzsuppe', need: { 'Waldpilze': 2, 'Waldkräuter': 1 } },
  { out: 'Gegrillter Fisch', need: { 'Fisch': 1 } },
  { out: 'Beereneintopf', need: { 'Beeren': 2, 'Waldpilze': 1 } },
  { out: 'Lagerfeuersuppe', need: { 'Waldpilze': 2, 'Waldkräuter': 1, 'Beeren': 1 } },
  { out: 'Honigfladen', need: { 'Wildhonig': 1, 'Beeren': 1 } },
];
const KITCHEN = { helperBonus: 1 };
/* Schmiede: zwei Spuren je Betreuer — Waffe und Rüstung. Level 1→5 kostet Geld, eine neue Material-Stufe Geld + Erz. */
const FORGE = {
  levelCost: (tier, lvl) => 25 * lvl * tier,
  tierCost: [null, { money: 80, ore: 'Rohes Eisenerz', n: 3 }, { money: 160, ore: 'Dunkelstahl-Barren', n: 2 }], // Index = aktuelle Stufe
  crafts: [{ out: 'Fackel', need: { 'Feuerholz-Scheit': 1 }, money: 5 }, { out: 'Öllampe', need: { 'Rohes Eisenerz': 2, 'Feuerholz-Scheit': 1 }, money: 60, once: true }],
};

/* -------------------------------------------------------------- LÄDEN */
const SHOP_MOMO = { name: 'Momos Kofferraum-Laden', npc: 'momo',
  note: 'Bis zum nächsten Aldi oder Lidl sind’s 20 Kilometer durch den Wald. Bei mir kostet’s halt ein bisschen mehr.',
  offers: [['Datteln', 12, 4], ['Gummibärchen', 18, 2], ['Eistee', 20, 1], ['Studentenfutter', 30, 3], ['Waldkräuter', 12, 2], ['Waldpilze', 15, 3], ['Beeren', 10, 2], ['Kerze', 8, 1], ['Fackel', 25, 3]] };
const BLACK_MARKET = { name: 'Schwarzmarkt', npc: 'dealer', currency: 'Kronkorken',
  note: 'Psst. Geld nehm ich nicht — nur Kronkorken. Frag nicht, wofür.',
  offers: [
    { item: 'Energydrink', price: 7, desc: 'Teuer, aber stark: 30-Min.-Buff, mehr Spezialangriffe.' },
    { item: 'Pre-Workout-Pulver', price: 9, desc: 'Starker Kampfbuff für die ganze Gruppe.' },
    { item: 'Starke Sturmlaterne', price: 14, desc: 'Lichtstufe 4 — dauerhaft.', once: true },
    { item: 'Fette LED-Taschenlampe', price: 30, desc: 'Lichtstufe 5 — fast taghell.', once: true },
    { item: 'Wildhonig', price: 3, desc: 'Seltene Zutat für Honigfladen.' },
    { item: 'Rohes Eisenerz', price: 5, desc: 'Gibt’s sonst nur in der Höhle.' },
  ],
  rareWeaponPrice: [null, 20, 40], // Kronkorken für die nächste Waffen-Stufe (Index = aktuelle Stufe)
  risk: { suspicionPerTrade: 8, suspicionDecayPerDay: 12, suspicionMax: 100, catchBase: 0.15, catchPerSuspicion: 0.006, catchMax: 0.8, caughtTrustLoss: 15 } };
const TRUST = { start: 60, questGain: 2, low: 30, high: 80, lowRewardMult: 0.5, highRewardMult: 1.25 };
/* Angeln (V10.1): Pokémon-artig — Auswurf, Pose platscht, „. → .. → …“, „!“ (Phase 1: rechtzeitig anschlagen), dann Spannungsleiste
   (Phase 2: Taste halten/loslassen, Spannung im grünen Bereich halten, bis der Fang-Balken voll ist). Kostet keine Energie. */
const FISHING = { npc: 'angler', rodPrice: 150, castsPerDay: 5, energyCost: 0, loot: [['Fisch', 0.62], ['Rohes Eisenerz', 0.1], ['Kronkorken', 0.16]],
  waitMs: [1600, 4200], biteWindowMs: 750, zone: [32, 72], tensionUp: 0.085, tensionDown: 0.06, pull: 0.05, catchMs: 2600, snapAt: 98, slipAt: 3 };
/* Lagerfeuer-Geschichten (V10.0): jeden Abend vor dem Schlafen eins von vier Themen — nicht in Nacht 8 (Gasflaschen-Knall) */
const STORIES = [
  { id: 'yunus', title: 'Yunus im Bauch des Wals', who: 'Ustadh Idris', bonus: 'trust',
    pages: ['Der Prophet Yunus verließ sein Volk im Zorn und bestieg ein Schiff. Im Sturm warf man ihn über Bord, und ein großer Fisch verschluckte ihn.', 'In dreifacher Dunkelheit — Nacht, Meer, Bauch des Fisches — rief er: „Es gibt keinen Gott außer Dir. Gepriesen seist Du. Ich war einer der Unrecht Tuenden.“', 'Und Allah rettete ihn aus der Bedrängnis. „So retten Wir die Gläubigen.“ Kein Dunkel ist zu tief für ein aufrichtiges Bittgebet.', '★ Das Lager fasst Mut. Vertrauen von Ustadh Idris +3.'] },
  { id: 'kahf', title: 'Die Gefährten der Höhle', who: 'Ustadh Idris', bonus: 'buff',
    pages: ['Ein paar junge Männer hielten an ihrem Glauben fest, als ihre Stadt sich dagegen wandte. Sie flohen in eine Höhle und baten um Barmherzigkeit.', 'Allah ließ sie schlafen — über dreihundert Jahre. Die Sonne wich ihrem Eingang aus, und ihr Hund lag wachend an der Schwelle.', 'Als sie erwachten, war die Welt eine andere — und ihr Glaube hatte überlebt. Wer in einer Höhle Zuflucht sucht, ist nicht allein.', '★ Ihr schlaft tief und fest. Morgen früh: 30 Minuten verstärkte Energie-Regeneration.'] },
  { id: 'khidr', title: 'Musa und Khidr', who: 'Ustadh Idris', bonus: 'xp',
    pages: ['Musa wollte von einem weisen Diener Allahs lernen, Khidr. „Du wirst mit mir keine Geduld haben“, sagte Khidr.', 'Er beschädigte ein Boot, und Musa protestierte. Er richtete eine einstürzende Mauer wieder auf, ohne Lohn — und Musa fragte wieder.', 'Am Ende erklärte Khidr: Hinter allem lag eine Weisheit, die Musa nicht sehen konnte. Geduld ist das Licht dessen, der nicht alles weiß.', '★ Die Gruppe denkt lange nach. Jeder erhält 25 Erfahrung.'] },
  { id: 'yusuf', title: 'Yusuf im Brunnen', who: 'Ustadh Idris', bonus: 'trust',
    pages: ['Yusufs Brüder waren neidisch. Sie warfen ihn in einen Brunnen und erzählten ihrem Vater, ein Wolf habe ihn gefressen.', 'Jahre später stand Yusuf an der Spitze Ägyptens, und dieselben Brüder baten ihn um Getreide — ohne ihn zu erkennen.', '„Heute trifft euch kein Tadel“, sagte er. Verrat kann aus der Mitte kommen. Vergebung auch.', '★ Irgendwo am Feuer räuspert sich jemand. Vertrauen von Ustadh Idris +3.'] },
];
const GAS_EVENT = { day: 8, atMin: 18 * 60 + 30, pages: [
  { text: 'BUMM! Hinter dem Küchenzelt schießt eine Stichflamme in den Abendhimmel. Die Zeltplane flattert, Töpfe scheppern.' },
  { who: 'Koch Yasin', text: '(hustend, verrußt) Die Gasflasche … sie ist einfach hochgegangen! Mir fehlt nichts — nur meine Augenbrauen.' },
  { who: 'Ustadh Idris', text: 'Alle durchzählen! … Niemand verletzt. Alhamdulillah.' },
  { who: 'Schmied Mustafa', text: 'Das Ventil war ganz aufgedreht. Und der Schlauch … sauber durchgeschnitten. Das war kein Unfall.' },
  { text: 'Heute Abend gibt es keine Geschichte am Feuer. Alle gehen früh in ihre Zelte.' }] };
const ECON = { startMoney: 20, startItems: { 'Datteln': 3, 'Kerze': 2 } };

/* ------------------------------------------------- LAGER-AUFGABEN (2 × 4 Tafel)
   Schritt-Typen: spot (Stellen untersuchen) · npc (sprechen) · npcs (mehrere Personen) · item (Gegenstände dabeihaben)
   · reach (Karte betreten) · flag (Story-Ereignis) · kills (nachts besiegen). give/take: Gegenstände bei diesem Schritt. */
const QUESTS = {
  volleyball: { name: 'Beachvolleyball aufbauen', board: true, icon: '🏐', reward: { xp: 30, money: 20 }, steps: [
    { t: 'spot', ids: ['netbox'], label: 'Das Netz aus der Kiste im Schmiede-Zelt holen', msg: 'Ein zusammengeknotetes Volleyballnetz. Etwas muffig, aber heil.' },
    { t: 'spot', ids: ['netpost'], label: 'Das Netz am Beachvolleyballfeld am See spannen', msg: 'Straff gespannt — perfekt.' },
    { t: 'spot', ids: ['vball1', 'vball2', 'vball3'], label: 'Drei verschollene Volleybälle im Lager finden', msg: 'Ein Volleyball!', give: { 'Volleyball': 1 } },
    { t: 'spot', ids: ['ballbag'], label: 'Die Bälle in den Ballsack am Feld legen', msg: 'Die Kinder stürmen sofort aufs Feld.', take: { 'Volleyball': 3 } }] },
  zeltkontrolle: { name: 'Zeltkontrolle', board: true, icon: '⛺', reward: { xp: 25, money: 15 }, steps: [
    { t: 'npcs', ids: ['kid1', 'kid3', 'kid5'], label: 'In Zelt 2, 4 und 6 nach den Kindern sehen', msg: 'Alles in Ordnung hier.' },
    { t: 'npc', id: 'idris', label: 'Ustadh Idris Bescheid geben', msg: 'Ustadh Idris: „Gut. Niemand fehlt. Alhamdulillah.“' }] },
  kueche: { name: 'Küchenvorrat: Kräuter & Holz', board: true, icon: '🍲', reward: { xp: 30, money: 20, items: { 'Datteln': 2 } }, steps: [
    { t: 'item', item: 'Waldkräuter', n: 3, label: '3 Waldkräuter im Wald sammeln' },
    { t: 'spot', ids: ['woodpile'], label: 'Feuerholz-Scheite am Holzstapel der Westlichen Lichtung holen', msg: 'Ein Armvoll Feuerholz.', give: { 'Feuerholz-Scheit': 2 } },
    { t: 'npc', id: 'yasin', label: 'Alles zu Koch Yasin ins Küchenzelt bringen', msg: 'Koch Yasin: „Kräuter und Holz! Damit koche ich heute für alle.“', take: { 'Waldkräuter': 3, 'Feuerholz-Scheit': 2 } }] },
  sanitaer: { name: 'Sanitärhaus: 5 Kabinen putzen', board: true, icon: '🧽', reward: { xp: 35, money: 25 }, steps: [
    { t: 'spot', ids: ['closet_san'], label: 'Das Putz-Set aus dem Schrank im Sanitärhaus holen', msg: 'Eimer, Bürste, Handschuhe.', give: { 'Putz-Set': 1 } },
    { t: 'spot', ids: ['t1', 't2', 't3', 't4', 't5'], label: 'Jede der fünf Toilettenkabinen einzeln putzen', msg: 'Kabine geschrubbt — blitzsauber.' },
    { t: 'npc', id: 'idris', label: 'Ustadh Idris Bericht erstatten', msg: 'Ustadh Idris: „Alle fünf? Masha’Allah. Die Camper werden es merken.“', take: { 'Putz-Set': 1 } }] },
  moschee: { name: 'Moschee-Zelt fegen', board: true, icon: '🧹', reward: { xp: 25, money: 15 }, steps: [
    { t: 'spot', ids: ['closet_mosque'], label: 'Besen aus der Kammer im Moschee-Zelt holen', msg: 'Besen und Kehrblech.' },
    { t: 'spot', ids: ['dust1', 'dust2', 'dust3'], label: 'Drei staubige Stellen auf den Teppichen fegen', msg: 'Gefegt.' },
    { t: 'npc', id: 'mahmud', label: 'Scheich Mahmud Bescheid geben', msg: 'Scheich Mahmud: „Sauberkeit ist die Hälfte des Glaubens. Danke dir.“' }] },
  fundsachen: { name: 'Fundsachen für die Kinder', board: true, icon: '🧸', reward: { xp: 30, money: 20 }, steps: [
    { t: 'spot', ids: ['lost1', 'lost2', 'lost3'], label: 'Kuscheltier, Taschenlampe und Kappe im Lager finden', msg: 'Gefunden!' },
    { t: 'npc', id: 'saleh', label: 'Alles in die Fundkiste bei Bruder Saleh legen', msg: 'Bruder Saleh: „Die Kleinen werden sich freuen. Der Hase hat schon zwei Nächte gefehlt.“', take: { 'Kuscheltier': 1, 'Taschenlampe': 1, 'Kappe': 1 } }] },
  zelte: { name: 'Zelte aufräumen', board: true, icon: '🗑', reward: { xp: 25, money: 15 }, steps: [
    { t: 'spot', ids: ['pantry'], label: 'Müllsäcke aus der Vorratskammer im Küchenzelt holen', msg: 'Eine Rolle Müllsäcke.' },
    { t: 'spot', ids: ['mess1', 'mess2', 'mess3'], label: 'Drei unordentliche Teilnehmer-Zelte aufräumen (Zelt 2, 5 und 7)', msg: 'Socken, Chipstüten, ein einzelner Schuh … aufgeräumt.' },
    { t: 'spot', ids: ['bin'], label: 'Den Müll in die Tonne neben dem Küchenzelt werfen', msg: 'Rein damit.' }] },
  weisen: { name: 'Aufgabe der Weisen', board: true, sage: true, icon: '📜', reward: { xp: 0, money: 0 }, steps: [] },
  // Spezielle Aufgaben von Scheich Mahmud (eine nach der anderen)
  buch: { name: 'Das verlorene Buch', special: true, reward: { xp: 80, money: 60, items: { 'Rohes Eisenerz': 2 } }, steps: [
    { t: 'npc', id: 'angler', label: 'Fischer Hannes am See nach dem Buch fragen', msg: 'Fischer Hannes: „Ein Buch? Da hat neulich was im Schilf geglänzt, links am Ufer.“' },
    { t: 'spot', ids: ['reeds'], label: 'Im Schilf am Seeufer suchen', msg: 'Zwischen den Halmen: ein in Wachstuch gewickeltes, altes Buch.' },
    { t: 'npc', id: 'mahmud', label: 'Das Buch Scheich Mahmud bringen', msg: 'Scheich Mahmud: „Mein alter Kommentar! Möge Allah dich belohnen.“' }] },
  wudu: { name: 'Wasser für das Wudu', special: true, reward: { xp: 100, money: 40, items: { 'Kräutertee': 3 } }, steps: [
    { t: 'spot', ids: ['closet_san'], label: 'Einen Eimer aus dem Schrank im Sanitärhaus holen', msg: 'Ein sauberer Eimer.' },
    { t: 'spot', ids: ['spring'], label: 'Den Eimer an der Quelle in der Westlichen Lichtung füllen', msg: 'Klares, kaltes Quellwasser.' },
    { t: 'spot', ids: ['basin'], label: 'Das Wasser ins Wudu-Becken im Moschee-Zelt gießen', msg: 'Das Becken ist voll.' },
    { t: 'npc', id: 'mahmud', label: 'Scheich Mahmud Bescheid geben', msg: 'Scheich Mahmud: „Wasser aus der Quelle — das spürt man beim Wudu. Danke.“' }] },
  wache: { name: 'Nachtwache', special: true, reward: { xp: 150, money: 120, items: { 'Rohes Eisenerz': 3, 'Kronkorken': 3 } }, steps: [
    { t: 'kills', n: 4, night: true, label: 'Nachts im Wald 4 Besessene besiegen' },
    { t: 'npc', id: 'harun', label: 'Scheich Harun berichten', msg: 'Scheich Harun: „Ihr seid über euch hinausgewachsen. Nehmt das — ihr werdet es brauchen.“' }] },
  // Dungeon-Questreihe (Kapitel 4 und 5): fünf Waldabschnitte, fünf Höhlen, fünf Puzzleteile
  hoehle: { name: 'Höhle 1 · Steinschlund', dungeon: true, cave: 1, reward: { xp: 120, money: 50, items: { 'Rohes Eisenerz': 2 } }, steps: [
    { t: 'npc', id: 'mustafa', label: 'Bei Schmied Mustafa Fackeln abholen', msg: 'Schmied Mustafa: „Zwei Fackeln — und Kerzen hast du ja. Für die tiefen Höhlen brauchst du später besseres Licht: Öllampe, Sturmlaterne, am besten eine dicke LED-Lampe.“', give: { 'Fackel': 2 } },
    { t: 'reach', map: 'cave_1', label: 'Den Höhleneingang im Nordwesten von Waldabschnitt 1 finden' },
    { t: 'flag', flag: 'boss1', label: 'Ganz unten in Höhle 1 den Höhlenwächter besiegen' },
    { t: 'npc', id: 'harun', label: 'Scheich Harun von der Höhle und dem Puzzleteil berichten', msg: 'Scheich Harun: „Ein Teil eines Ganzen — und hinter euch haben sich die Bäume geöffnet. Geht weiter. Aber geht zusammen.“' }] },
  hoehle2: { name: 'Höhle 2 · Moosgrotte', dungeon: true, cave: 2, after: 'hoehle', reward: { xp: 160, money: 70, items: { 'Kronkorken': 4 } }, steps: [
    { t: 'reach', map: 'forest_2', label: 'Durch die geöffnete Baumreihe Waldabschnitt 2 betreten' },
    { t: 'spot', ids: ['ds1', 'ds2'], label: 'Zwei Dunkelstahl-Adern im Moos-Birkenwald abbauen', msg: 'Ein Dunkelstahl-Barren, schwer und kalt.' },
    { t: 'reach', map: 'cave_2', label: 'Den Eingang von Höhle 2 finden' },
    { t: 'flag', flag: 'boss2', label: 'Ganz unten in Höhle 2 den Rudelführer besiegen' }] },
  hoehle3: { name: 'Höhle 3 · Nebelschacht', dungeon: true, cave: 3, after: 'hoehle2', reward: { xp: 200, money: 90, items: { 'Fette LED-Taschenlampe': 1 } }, steps: [
    { t: 'reach', map: 'forest_3', label: 'Waldabschnitt 3 betreten (Nebel-Tannenwald)' },
    { t: 'reach', map: 'cave_3', label: 'Den Eingang von Höhle 3 finden' },
    { t: 'flag', flag: 'boss3', label: 'Ganz unten in Höhle 3 den Nebelwanderer besiegen' },
    { t: 'npc', id: 'hermit', label: 'Den Eremiten auf der Blumenlichtung fragen, was die Teile bedeuten', msg: 'Der Eremit: „Drei Teile. Jedes zeigt einen Strich einer Karte. Am Ende zeigt sie auf etwas, das unter euren Füßen liegt.“ Er drückt dir eine schwere Lampe in die Hand: „Da unten wird es dunkler, als du denkst.“' }] },
  hoehle4: { name: 'Höhle 4 · Dornengewölbe', dungeon: true, cave: 4, after: 'hoehle3', reward: { xp: 240, money: 110, items: { 'Kronkorken': 6 } }, steps: [
    { t: 'reach', map: 'forest_4', label: 'Waldabschnitt 4 betreten (Dornen-Dämmerwald)' },
    { t: 'reach', map: 'cave_4', label: 'Den Eingang von Höhle 4 finden' },
    { t: 'flag', flag: 'boss4', label: 'Ganz unten in Höhle 4 den Dornenkeiler besiegen' }] },
  hoehle5: { name: 'Höhle 5 · Obsidiantiefe', dungeon: true, cave: 5, after: 'hoehle4', reward: { xp: 300, money: 140, items: {} }, steps: [
    { t: 'reach', map: 'forest_5', label: 'Waldabschnitt 5 betreten (Schatten-Zedernwald)' },
    { t: 'reach', map: 'cave_5', label: 'Den Eingang von Höhle 5 finden' },
    { t: 'flag', flag: 'boss5', label: 'Ganz unten in Höhle 5 den Schattenbären besiegen' },
    { t: 'npc', id: 'idris', label: 'Ustadh Idris die fünf Puzzleteile zeigen', msg: 'Ustadh Idris legt die Teile zusammen. Eine Karte des Lagers — und ein Kreuz direkt links neben dem Schmiede-Zelt. „Ein Bunker. Unter uns. … Tarek.“' }] },
};
const BOARD_ORDER = ['volleyball', 'zeltkontrolle', 'kueche', 'sanitaer', 'moschee', 'fundsachen', 'zelte', 'weisen'];
const SPECIAL_ORDER = ['buch', 'wudu', 'wache'];
const DUNGEON_ORDER = ['hoehle', 'hoehle2', 'hoehle3', 'hoehle4', 'hoehle5'];
const SPECIAL_INTRO = {
  buch: 'Vor Jahren habe ich hier im Lager ein altes Buch verloren — einen Kommentar, der mir viel bedeutet. Fischer Hannes am See kennt jede Ecke des Ufers. Frag ihn.',
  wudu: 'Das Wudu-Becken soll heute mit Quellwasser gefüllt werden. Hol einen Eimer aus dem Sanitärhaus, füll ihn an der Quelle in der Westlichen Lichtung und gieß ihn hier ins Becken.',
  wache: 'Die Besessenen werden mehr. Haltet heute Nacht Wache im Wald und besiegt vier von ihnen. Dann berichtet Scheich Harun.',
};

/* ------------------------------------------------------------ STORY */
const STORY = {
  firstNightDay: 3,                    // Kapitel 2: die erste Nacht kommt am Abend von Tag 3
  firstNightPhases: ['armed', 'flee', 'running', 'outside1', 'ko', 'inside', 'chosen', 'gather', 'cook', 'clearing', 'expedition', 'done'],
  gatherNeed: { 'Waldkräuter': 3, 'Waldpilze': 3 },
  recruitFromDay: 5, caveFromDay: 5, revealDay: 12, lastDay: 14,   // Puzzleteil 5 deckt den Bunker früher auf; spätestens an Tag 12 findet Idris Tareks Notizbuch
};
const CHAPTERS = [
  { id: 1, name: 'Kapitel 1', title: 'Lager-Alltag', days: 'Tag 1–3' },
  { id: 2, name: 'Kapitel 2', title: 'Die Nacht des K.O.', days: 'Tag 3, Nacht' },
  { id: 3, name: 'Kapitel 3', title: 'Begleiter, Pilzsuppe & West-Lichtung', days: 'Tag 4' },
  { id: 4, name: 'Kapitel 4', title: 'Waldabschnitte 1–2 · Höhlen 1–2', days: 'Tag 5–7' },
  { id: 5, name: 'Kapitel 5', title: 'Waldabschnitte 3–5 · Höhlen 3–5', days: 'Tag 8–11' },
  { id: 6, name: 'Kapitel 6', title: 'WW2-Bunker-Finale', days: 'Tag 12–14' },
];
const RIDDLE = {
  text: 'Eingemeißelt in den Stein: „Weder Schlummer noch Schlaf überkommen Ihn. Sein Thron umfasst die Himmel und die Erde. Sprich den Vers, der euch in der Nacht bewahrt hat — und der Fels wird weichen.“',
  choices: ['Ayat al-Kursi', 'Sure al-Fatiha', 'Sure al-Ikhlas', 'Sure al-Kauthar'], correct: 0,
  wrong: 'Nichts geschieht. Irgendwo tropft Wasser. Vielleicht weiß der Eremit mehr — oder du denkst an die erste Nacht zurück.',
};
const AYAT = [
  ['Allāhu lā ilāha illā huwa l-ḥayyu l-qayyūm', 'Allah — es gibt keinen Gott außer Ihm, dem Lebendigen, dem Beständigen.'],
  ['lā ta’khudhuhū sinatun wa-lā nawm, lahū mā fī s-samāwāti wa-mā fī l-arḍ', 'Weder Schlummer noch Schlaf überkommen Ihn; Ihm gehört alles in den Himmeln und auf der Erde.'],
  ['man dhā lladhī yashfaʿu ʿindahū illā bi-idhnih, yaʿlamu mā bayna aydīhim wa-mā khalfahum', 'Niemand legt Fürsprache ein außer mit Seiner Erlaubnis; Er weiß, was vor ihnen und hinter ihnen liegt.'],
  ['wasiʿa kursiyyuhu s-samāwāti wa-l-arḍ … wa-huwa l-ʿaliyyu l-ʿaẓīm', 'Sein Thron umfasst die Himmel und die Erde … Er ist der Erhabene, der Allmächtige.'],
];
const DAY_EVENTS = {
  2: ['Tag 2. Ein ruhiger Morgen. Die Kinder wollen Beachvolleyball spielen, aber das Netz liegt noch in der Schmiede. (Aufgabentafel)'],
  3: ['Tag 3. Letzte Nacht kamen seltsame Geräusche aus dem Wald. Ustadh Idris erinnert alle: „Nachts bleibt jeder im Lager.“'],
  5: ['Tag 5. Yunus ist noch immer verschwunden. Deine übrigen Freunde lassen sich nicht mehr abwimmeln: „Wir kommen mit.“', '★ Ab jetzt kannst du bis zu drei Betreuer in die Gruppe nehmen. Wer nicht mitkommt, übernimmt eine Lager-Aufgabe.'],
  6: ['Tag 6. Aus der Höhle im Wald hört man nachts ein Brüllen, tiefer als jedes Tier.'],
  8: ['Tag 8. Hinter jeder geöffneten Baumreihe wird der Wald fremder: Nebel, Dornen, Schatten. Und jede Höhle reicht tiefer hinab.'],
  9: ['Tag 9. Tarek war heute Nacht wieder „auf seiner Runde“. Seine Schuhe sind voller Betonstaub.'],
  12: ['Tag 12. Ustadh Idris hat Tareks Notizbuch gefunden: Pläne eines alten Weltkriegsbunkers — direkt unter dem Lager, links neben dem Schmiede-Zelt.', 'Tarek ist verschwunden. Links neben der Schmiede steht eine Luke offen.', '★ Der Verräter ist enttarnt. Steig hinab und rette Yunus — bevor Tag 14 endet.'],
};
const CHAPTER_START = { 4: 'hoehle', 5: 'hoehle3' };

/* -------------------------------------------------------------- DIALOGE */
const DIALOG = {
  tarek: ['Was guckst du? Ich hab zu tun.', 'Dieses Lager … ich war auch mal Camper hier. Damals hat mir keiner zugehört.', 'Der Wald nachts? Haha. Viel Glück.', 'Halt dich aus Sachen raus, die dich nichts angehen.'],
  bag: ['Ein Schlafsack. Riecht nach Lagerfeuer.', 'Ein Schlafsack mit einer Taschenlampe darauf.', 'Jemand hat hier ein Comicheft liegen lassen.'],
  pack: ['Ein Rucksack: Wechselsachen, ein Koran in Reißverschlusshülle, Taschenlampe.', 'Ein Rucksack voller Süßigkeiten. Pssst.', 'Ein Rucksack mit einem Brief von zu Hause.'],
  nap: ['Du schließt kurz die Augen. Draußen zwitschert ein Vogel.', 'Zehn Minuten Ruhe — mehr braucht es nicht.', 'Du döst weg und wachst erfrischt auf. Die Uhr steht still, du nicht.'],
  napCooldown: 'Du bist gerade erst aufgewacht. Später noch einmal.',
  caught: [{ who: 'Ustadh Idris', text: 'Was ist das da in deiner Hand? Das ist im Lager verboten — das weißt du genau!' }],
  roleReport: 'Lager-Bericht',
  kidsDay: ['Spielst du nachher mit uns Volleyball?', 'Ich hab Heimweh … ein bisschen.', 'Musa schnarcht. Echt laut.', 'Darf ich heute Abend am Feuer sitzen?', 'Weißt du, wo Yunus ist?'],
  kidsNight: ['Psst … ich kann nicht schlafen.', 'Draußen knackt es dauernd.', 'Bleibst du kurz hier, bis ich eingeschlafen bin?'],
};
/* Der Eremit sitzt im nördlichen Wald an einen Baum gelehnt. Mit jedem Gespräch (hermitTalkCount) wird er deutlicher. */
const HERMIT = {
  stages: [
    [{ who: 'Der Eremit', text: 'Setz dich. Der Baum hält mich, und ich halte das Wort. Mehr braucht ein alter Mann nicht.' }, { who: 'Der Eremit', text: 'Die Bäume flüstern, wenn der Mond tief steht. Hör nicht hin. Hör hindurch.' }],
    [{ who: 'Der Eremit', text: 'Wer nachts ruft, will nicht, dass man antwortet. Er will, dass man allein geht.' }],
    [{ who: 'Der Eremit', text: 'Ich habe einst die Dunkelheit gerufen und geglaubt, sie gehorcht mir. Sie gehorcht niemandem. Nur das Wort hält sie fern.' }],
    [{ who: 'Der Eremit', text: 'Unter euren Zelten schläft Beton, älter als eure Väter. Er hat Ohren.' }],
    [{ who: 'Der Eremit', text: 'Ein Junge wurde einst vergessen, hier im Wald, in einer langen Nacht. Vergessene vergessen nicht.' }],
    [{ who: 'Der Eremit', text: 'Einer von euch trägt Erde an den Schuhen, die es oben nicht gibt. Grau. Kalkig. Wie Mörtel.' }],
    [{ who: 'Der Eremit', text: 'Die Luke liegt hinter dem Feuer des Schmieds. Wenn die Zeit kommt, geht zu dritt — und geht mit dem Vers.' }],
  ],
  tips: [
    { when: 'night', text: 'Nachts sind sie zahlreicher und gieriger. Zu zweit, besser zu dritt.' },
    { when: 'cave', text: 'Eine Kerze reicht für den Eingang. Weiter unten brauchst du mehr: Fackel, Öllampe, Laterne — und ganz unten ein Licht wie der Tag.' },
    { when: 'cave', text: 'Die Höhlen führen nur nach unten. Kein Irrweg, nur Dunkelheit. Am Grund wartet, was den Weg bewacht.' },
    { when: 'forest2', text: 'Jedes Teil, das ihr aus der Tiefe holt, öffnet eine Reihe Bäume. Der Wald dahinter ist älter und böser.' },
    { text: 'Die Besessenen zucken, bevor sie losstürmen. Siehst du das Zucken, sei bereit.' },
    { text: 'Ein besessener Mensch kommt immer allein. Er braucht keine Hilfe.' },
    { text: 'Der mit dem Schild ruft sie zu sich. Lass ihn rufen — und schlag zu, während sie ihn anstarren.' },
    { text: 'Ein Nickerchen im Schlafsack gibt Kraft zurück, ohne dass der Tag vergeht.' },
    { text: 'Was im Lager verboten ist, hat einen Grund. Und wer heimlich trinkt, wird irgendwann gesehen.' },
  ],
  repeat: { who: 'Der Eremit', text: 'Geh mit Allah. Und komm zurück, wenn dir die Dunkelheit zu nahe kommt.' },
};

/* ------------------------------------------------------- NPCs & PALETTEN */
const PAL = {
  leader: { skin: '#c48a5c', hair: '#222', shirt: '#3a5a7a', pants: '#2a2a33', beard: '#2a2a2a', hat: '#f2efe6', style: 'parted' },
  sage1: { skin: '#c9946a', hair: '#ddd', shirt: '#f2efe6', beard: '#e8e8e8', hat: '#f8f6ee', style: 'turban' },
  sage2: { skin: '#a87650', hair: '#bbb', shirt: '#d9cfb8', beard: '#cfcfcf', hat: '#f8f6ee', style: 'kufi' },
  saver: { skin: '#b98258', hair: '#888', shirt: '#2c5a46', beard: '#9a9a9a', hat: '#e6c35a', style: 'kufi' },
  nurse: { skin: '#d6a274', hair: '#3a2010', shirt: '#cfe3e8', pants: '#5a6e78', style: 'curls' },
  cook: { skin: '#c08050', hair: '#2a1a10', shirt: '#f4f1ea', pants: '#6a5a48', beard: '#2a1a10', style: 'toque' },
  smith: { skin: '#a8714a', hair: '#1a1a1a', shirt: '#5a3a2a', pants: '#2a2a2a', beard: '#1a1a1a', hat: '#8a2a24', style: 'bandana' },
  tarek: { skin: '#c89064', hair: '#141414', shirt: '#45603a', pants: '#2b2b2b', style: 'slick' },
  camper: { skin: '#d4a072', hair: '#3a2412', shirt: '#c9573a', pants: '#3a4a6a', style: 'curls' },
  camper2: { skin: '#9a6a44', hair: '#111', shirt: '#3a8ac9', pants: '#444', style: 'buzz' },
  momo: { skin: '#c99068', hair: '#2a1a10', shirt: '#2a8a8a', pants: '#3a3a48', hat: '#d0603a', style: 'beanie' },
  yusuf: { skin: '#b8845a', hair: '#555', shirt: '#2f4f8a', pants: '#2f4f8a', beard: '#6a6a6a', style: 'receding' },
  dealer: { skin: '#a87a58', hair: '#26262c', shirt: '#2c2c34', pants: '#1e1e24', hat: '#26262c', style: 'hood' },
  angler: { skin: '#c9946a', hair: '#6a6a3a', shirt: '#4a6a3a', pants: '#3a4a5a', beard: '#8a8a8a', hat: '#7a8a4a', style: 'bucket' },
  hermit: { skin: '#b07a52', hair: '#9a9a9a', shirt: '#6a5a44', pants: '#4a3e30', beard: '#d8d8d8', beardLong: true, hat: '#e8e2d0', style: 'wild' },
};
const KIDS = [ // Camper-Kinder in den sieben Teilnehmer-Zelten
  { name: 'Ilyas', shirt: '#e0a030' }, { name: 'Musa', shirt: '#3a8ac9' }, { name: 'Adam', shirt: '#c9573a' }, { name: 'Hamza', shirt: '#5aa05a' },
  { name: 'Zakariya', shirt: '#a05ab0' }, { name: 'Idris jr.', shirt: '#d0d0c0' }, { name: 'Jonas', shirt: '#e06a8a' },
].map((k, i) => ({ ...k, id: 'kid' + i, pal: { skin: ['#d4a072', '#9a6a44', '#c99068', '#b8845a', '#e0b088', '#8a5a3a', '#c48a60'][i], hair: ['#3a2412', '#111', '#2a1a10', '#4a2a14', '#5a3a1a', '#111', '#c08a3a'][i], shirt: k.shirt, pants: '#3a4a6a', child: true,
    style: ['curls', 'fade', 'parted', 'cap', 'ponytail', 'buzz', 'messy'][i], hat: ['#000', '#000', '#000', '#c9573a', '#000', '#000', '#000'][i] } }));
const NPCS = {
  idris:    { name: 'Ustadh Idris', title: 'Lagerleiter', pal: 'leader', role: 'Leitung, vergibt Dienste, Vertrauen' },
  harun:    { name: 'Scheich Harun', title: 'Weiser', pal: 'sage1', role: 'Ayat al-Kursi, Rezitation' },
  mahmud:   { name: 'Scheich Mahmud', title: 'Weiser', pal: 'sage2', role: 'Spezielle Aufgaben' },
  saver:    { name: 'Der Speicher-Weise', title: 'Speicherpunkt', pal: 'saver', role: 'Speichern und Laden' },
  saleh:    { name: 'Bruder Saleh', title: 'Sanitäter', pal: 'nurse', role: 'Sanitätszelt, K.O.-Erwachen, Fundkiste' },
  yasin:    { name: 'Koch Yasin', title: 'Koch', pal: 'cook', role: 'Kochen, Sammelliste, Pilzsuppe' },
  mustafa:  { name: 'Schmied Mustafa', title: 'Schmied', pal: 'smith', role: 'Waffen, Rüstungen, Fackeln, Lager-Truhe' },
  yusuf:    { name: 'Onkel Yusuf', title: 'Hausmeister', pal: 'yusuf', role: 'Westliche Lichtung, Holz' },
  momo:     { name: 'Momo', title: 'Händler', pal: 'momo', role: 'Kofferraum-Laden' },
  dealer:   { name: 'Der Typ im Kapuzenpulli', title: 'Schwarzmarkt', pal: 'dealer', role: 'Verbotene Ware gegen Kronkorken' },
  angler:   { name: 'Fischer Hannes', title: 'Fischer', pal: 'angler', role: 'Angel, Angeltipps, Hinweis zum Buch' },
  hermit:   { name: 'Der Eremit', title: 'Der Mann im Wald', pal: 'hermit', role: 'Rätselhafte Hinweise' },
  tarek:    { name: 'Tarek', title: 'Betreuer', pal: 'tarek', role: 'Antagonist' },
  yunus:    { name: 'Yunus', title: 'Camper', pal: 'camper', role: 'Verschwindet in der Nacht von Tag 3' },
};
KIDS.forEach((k, i) => { NPCS[k.id] = { name: k.name, title: `Camper, Zelt ${i + 1}`, role: 'Kind im Teilnehmer-Zelt' }; });

Object.assign(D, { STORIES, GAS_EVENT, ITEMS, HOTBAR, LIGHT_ORDER, EDIBLE, RECIPES, KITCHEN, FORGE, SHOP_MOMO, BLACK_MARKET, TRUST, FISHING, ECON, QUESTS, BOARD_ORDER, SPECIAL_ORDER, DUNGEON_ORDER, SPECIAL_INTRO,
  STORY, CHAPTERS, CHAPTER_START, RIDDLE, AYAT, DAY_EVENTS, DIALOG, HERMIT, PAL, KIDS, NPCS });
})(typeof window !== 'undefined' ? window : globalThis);
