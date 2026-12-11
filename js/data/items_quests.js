/* =====================================================================
   js/data/items_quests.js — GEGENSTÄNDE, LÄDEN, AUFGABEN, STORY · V8.6
   Items (deklarativ), Küche, Schmiede (Waffe + Rüstung), Momo, Schwarzmarkt,
   die 8 Lager-Aufgaben der schwarzen 2×4-Tafel, Aufgaben der Weisen,
   Dungeon-Questreihe, Kapitel, Tagesereignisse, Dialoge, Eremit, NPCs.
   ===================================================================== */
(function (G) {
'use strict';
const D = G.CampRPG.data;

/* ---------------------------------------------------------------- ITEMS
   heal / en: sofort · party: alle · buff: 30-Min.-Buff · contraband: im Lager verboten · torch: Licht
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
  'Fackel':          { kind: 'light', desc: 'Licht im Dungeon, brennt 4 Minuten (T)', torch: { radius: 70, ms: 4 * 60 * 1000 } },
  'Pechfackel':      { kind: 'light', desc: 'Heller und länger: 9 Minuten (T)', torch: { radius: 96, ms: 9 * 60 * 1000 } },
  'Sturmlaterne':    { kind: 'light', desc: 'Wiederverwendbar, brennt 6 Minuten pro Feuerholz-Scheit (T)', torch: { radius: 88, ms: 6 * 60 * 1000, refuel: 'Feuerholz-Scheit' }, keep: true },
  'Angel':           { kind: 'tool', desc: 'Zum Angeln am See (ans Ufer stellen, aufs Wasser schauen, E)' },
  'Putz-Set':        { kind: 'tool', desc: 'Eimer, Bürste, Handschuhe — für das Sanitärhaus' },
  'Bolzenschneider': { kind: 'tool', desc: 'Öffnet verrostete Gitter in der Höhle — Abkürzung' },
  'Volleyball':      { kind: 'quest', desc: 'Gehört ans Beachvolleyballfeld' },
  'Kuscheltier':     { kind: 'quest', desc: 'Fundsache: ein zerdrückter Stoffhase' },
  'Taschenlampe':    { kind: 'quest', desc: 'Fundsache: Batterien fast leer' },
  'Kappe':           { kind: 'quest', desc: 'Fundsache: eine grüne Kappe, Name innen: „Musa“' },
  'Kronkorken':      { kind: 'currency', desc: 'Tauschware auf dem Schwarzmarkt' },
};
const HOTBAR = { size: 5, defaults: ['Datteln', 'Fackel', null, null, null] };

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
  crafts: [{ out: 'Fackel', need: { 'Feuerholz-Scheit': 1 }, money: 5 }],
};

/* -------------------------------------------------------------- LÄDEN */
const SHOP_MOMO = { name: 'Momos Kofferraum-Laden', npc: 'momo',
  note: 'Bis zum nächsten Aldi oder Lidl sind’s 20 Kilometer durch den Wald. Bei mir kostet’s halt ein bisschen mehr.',
  offers: [['Datteln', 12, 4], ['Gummibärchen', 18, 2], ['Eistee', 20, 1], ['Studentenfutter', 30, 3], ['Waldkräuter', 12, 2], ['Waldpilze', 15, 3], ['Beeren', 10, 2], ['Fackel', 25, 3]] };
const BLACK_MARKET = { name: 'Schwarzmarkt', npc: 'dealer', currency: 'Kronkorken',
  note: 'Psst. Geld nehm ich nicht — nur Kronkorken. Frag nicht, wofür.',
  offers: [
    { item: 'Energydrink', price: 7, desc: 'Teuer, aber stark: 30-Min.-Buff, mehr Spezialangriffe.' },
    { item: 'Pre-Workout-Pulver', price: 9, desc: 'Starker Kampfbuff für die ganze Gruppe.' },
    { item: 'Pechfackel', price: 4, desc: 'Fackel-Upgrade: heller und länger.' },
    { item: 'Sturmlaterne', price: 14, desc: 'Zum Wiederauffüllen mit Feuerholz.', once: true },
    { item: 'Wildhonig', price: 3, desc: 'Seltene Zutat für Honigfladen.' },
    { item: 'Bolzenschneider', price: 12, desc: 'Öffnet das Gitter in der Höhle.', once: true },
    { item: 'Rohes Eisenerz', price: 5, desc: 'Gibt’s sonst nur in der Höhle.' },
  ],
  rareWeaponPrice: [null, 20, 40], // Kronkorken für die nächste Waffen-Stufe (Index = aktuelle Stufe)
  risk: { suspicionPerTrade: 8, suspicionDecayPerDay: 12, suspicionMax: 100, catchBase: 0.15, catchPerSuspicion: 0.006, catchMax: 0.8, caughtTrustLoss: 15 } };
const TRUST = { start: 60, questGain: 2, low: 30, high: 80, lowRewardMult: 0.5, highRewardMult: 1.25 };
const FISHING = { npc: 'angler', rodPrice: 150, castsPerDay: 5, loot: [['Fisch', 0.5], ['Rohes Eisenerz', 0.08], ['Kronkorken', 0.12]] };
const ECON = { startMoney: 20, startItems: { 'Datteln': 3, 'Fackel': 1 } };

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
  // Dungeon-Questreihe (Kapitel 4 und 5)
  hoehle: { name: 'Die Höhle im Wald', dungeon: true, reward: { xp: 120, money: 50, items: { 'Fackel': 2 } }, steps: [
    { t: 'npc', id: 'mustafa', label: 'Bei Schmied Mustafa Fackeln abholen', msg: 'Schmied Mustafa: „Pech, Werg und ein guter Stiel. Brennt vier Minuten — nicht trödeln.“', give: { 'Fackel': 2 } },
    { t: 'reach', map: 'cave_1', label: 'Den Höhleneingang im Wald nördlich des Lagers finden' },
    { t: 'flag', flag: 'guardian', label: 'In der Tiefe der Höhle den Höhlenwächter besiegen' },
    { t: 'spot', ids: ['riddle'], label: 'Die Rätseltafel hinter dem Wächter lösen', msg: 'Die Tafel ist gelöst.' },
    { t: 'npc', id: 'harun', label: 'Scheich Harun von der Höhle berichten', msg: 'Scheich Harun: „Ein Weg in einen Wald, den niemand kennt … Und darin ein hohler Baum? Geht. Aber geht zusammen.“' }] },
  baum: { name: 'Der hohle Baum', dungeon: true, after: 'hoehle', reward: { xp: 180, money: 90, items: { 'Kronkorken': 4 } }, steps: [
    { t: 'reach', map: 'forest_2', label: 'Durch den Einsturz das zweite Waldstück betreten' },
    { t: 'spot', ids: ['ds1', 'ds2'], label: 'Zwei Dunkelstahl-Adern im Waldstück abbauen', msg: 'Ein Dunkelstahl-Barren, schwer und kalt.' },
    { t: 'reach', map: 'tree', label: 'Den Eingang im hohlen Baum finden' },
    { t: 'flag', flag: 'rootboar', label: 'Im Herz des Baumes den Wurzelkeiler besiegen' },
    { t: 'spot', ids: ['cache'], label: 'Das Versteck im Herz des Baumes untersuchen', msg: 'Ein Blechkasten: Skizzen eines Bunkers. Und das Zeichen, das du schon so oft gesehen hast.' },
    { t: 'npc', id: 'idris', label: 'Ustadh Idris die Skizzen zeigen', msg: 'Ustadh Idris: „Das ist Tareks Schrift. … Haltet die Augen offen. Bald wissen wir mehr.“' }] },
};
const BOARD_ORDER = ['volleyball', 'zeltkontrolle', 'kueche', 'sanitaer', 'moschee', 'fundsachen', 'zelte', 'weisen'];
const SPECIAL_ORDER = ['buch', 'wudu', 'wache'];
const DUNGEON_ORDER = ['hoehle', 'baum'];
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
  recruitFromDay: 5, caveFromDay: 5, forest2FromDay: 8, revealDay: 12, lastDay: 14,
};
const CHAPTERS = [
  { id: 1, name: 'Kapitel 1', title: 'Lager-Alltag', days: 'Tag 1–3' },
  { id: 2, name: 'Kapitel 2', title: 'Die Nacht des K.O.', days: 'Tag 3, Nacht' },
  { id: 3, name: 'Kapitel 3', title: 'Begleiter, Pilzsuppe & West-Lichtung', days: 'Tag 4' },
  { id: 4, name: 'Kapitel 4', title: 'Höhle 1', days: 'Tag 5–7' },
  { id: 5, name: 'Kapitel 5', title: 'Waldstück 2 & Baum-Dungeon', days: 'Tag 8–11' },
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
  8: ['Tag 8. Wo die Höhle eingestürzt ist, liegt ein zweites Waldstück, das auf keiner Karte steht. Darin: ein Baum, so dick wie ein Haus.'],
  9: ['Tag 9. Tarek war heute Nacht wieder „auf seiner Runde“. Seine Schuhe sind voller Betonstaub.'],
  12: ['Tag 12. Ustadh Idris hat Tareks Notizbuch gefunden: Pläne eines alten Weltkriegsbunkers — direkt unter dem Lager, hinter dem Schmiede-Zelt.', 'Tarek ist verschwunden. Hinter der Schmiede steht eine Luke offen.', '★ Der Verräter ist enttarnt. Steig hinab und rette Yunus — bevor Tag 14 endet.'],
};
const CHAPTER_START = { 4: 'hoehle', 5: 'baum' };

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
    { when: 'cave', text: 'In der Höhle wird es mit jedem Schritt dunkler. Ein Licht reicht nicht ewig — nimm zwei.' },
    { when: 'cave', text: 'Der Stein am Ende will keinen Mut. Er will einen Vers. Ihr kennt ihn seit der ersten Nacht.' },
    { when: 'forest2', text: 'Der hohle Baum atmet. Wo er am tiefsten atmet, hat jemand etwas versteckt.' },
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
  leader: { skin: '#c48a5c', hair: '#222', shirt: '#3a5a7a', pants: '#2a2a33', beard: '#2a2a2a', hat: '#f2efe6' },
  sage1: { skin: '#c9946a', hair: '#ddd', shirt: '#f2efe6', beard: '#e8e8e8', hat: '#f8f6ee' },
  sage2: { skin: '#a87650', hair: '#bbb', shirt: '#d9cfb8', beard: '#cfcfcf', hat: '#f8f6ee' },
  saver: { skin: '#b98258', hair: '#888', shirt: '#2c5a46', beard: '#9a9a9a', hat: '#e6c35a' },
  nurse: { skin: '#d6a274', hair: '#3a2010', shirt: '#cfe3e8', pants: '#5a6e78' },
  cook: { skin: '#c08050', hair: '#2a1a10', shirt: '#f4f1ea', pants: '#6a5a48', beard: '#2a1a10' },
  smith: { skin: '#a8714a', hair: '#1a1a1a', shirt: '#5a3a2a', pants: '#2a2a2a', beard: '#1a1a1a' },
  tarek: { skin: '#c89064', hair: '#141414', shirt: '#45603a', pants: '#2b2b2b' },
  camper: { skin: '#d4a072', hair: '#3a2412', shirt: '#c9573a', pants: '#3a4a6a' },
  camper2: { skin: '#9a6a44', hair: '#111', shirt: '#3a8ac9', pants: '#444' },
  momo: { skin: '#c99068', hair: '#2a1a10', shirt: '#2a8a8a', pants: '#3a3a48' },
  yusuf: { skin: '#b8845a', hair: '#555', shirt: '#2f4f8a', pants: '#2f4f8a', beard: '#6a6a6a' },
  dealer: { skin: '#a87a58', hair: '#26262c', shirt: '#2c2c34', pants: '#1e1e24', hat: '#26262c' },
  angler: { skin: '#c9946a', hair: '#6a6a3a', shirt: '#4a6a3a', pants: '#3a4a5a', beard: '#8a8a8a', hat: '#7a8a4a' },
  hermit: { skin: '#b07a52', hair: '#9a9a9a', shirt: '#6a5a44', pants: '#4a3e30', beard: '#d8d8d8', beardLong: true, hat: '#e8e2d0' },
};
const KIDS = [ // Camper-Kinder in den sieben Teilnehmer-Zelten
  { name: 'Ilyas', shirt: '#e0a030' }, { name: 'Musa', shirt: '#3a8ac9' }, { name: 'Adam', shirt: '#c9573a' }, { name: 'Hamza', shirt: '#5aa05a' },
  { name: 'Zakariya', shirt: '#a05ab0' }, { name: 'Idris jr.', shirt: '#d0d0c0' }, { name: 'Bilal jr.', shirt: '#e06a8a' },
].map((k, i) => ({ ...k, id: 'kid' + i, pal: { skin: ['#d4a072', '#9a6a44', '#c99068', '#b8845a', '#e0b088', '#8a5a3a', '#c48a60'][i], hair: ['#3a2412', '#111', '#2a1a10', '#4a2a14', '#5a3a1a', '#111', '#2a1a10'][i], shirt: k.shirt, pants: '#3a4a6a', child: true } }));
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

Object.assign(D, { ITEMS, HOTBAR, RECIPES, KITCHEN, FORGE, SHOP_MOMO, BLACK_MARKET, TRUST, FISHING, ECON, QUESTS, BOARD_ORDER, SPECIAL_ORDER, DUNGEON_ORDER, SPECIAL_INTRO,
  STORY, CHAPTERS, CHAPTER_START, RIDDLE, AYAT, DAY_EVENTS, DIALOG, HERMIT, PAL, KIDS, NPCS });
})(typeof window !== 'undefined' ? window : globalThis);
