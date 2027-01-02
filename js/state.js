/* Pirate Chronicle — game state, saving and loading.
 *
 * The whole game lives in one plain object ("the world is the save file").
 * It is saved to the browser after every action, and can be exported to a
 * .json file and imported back.
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});

  var SAVE_VERSION = 30;
  var STORAGE_KEY = "pirate-chronicle-save";
  var SEASONS = ["Spring", "Summer", "Hurricane", "Winter"];
  var AP_PER_SEASON = 7; // §4; under review in playtesting

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  // A new game from a starting template: the character creator's build
  // (PC.creator.build), or the fixed test captain the engine tests use.
  function newGame(captainTemplate, opts) {
    opts = opts || {};
    var c = clone(captainTemplate);
    var startScene = opts.startScene || PC.data.start.scene;
    // A game that starts in a node (Ocracoke) lives there; the engine tests
    // start in the test harbor instead (location null).
    var startNode = opts.startScene ? (opts.node || null) : (opts.node || PC.data.start.node || null);
    var state = {
      saveVersion: SAVE_VERSION,
      world: { seed: opts.seed || PC.rng.newWorldSeed(), createdAt: new Date().toISOString() },
      time: { year: 1754, season: 0 }, // index into SEASONS
      ap: { max: AP_PER_SEASON, left: AP_PER_SEASON },
      captain: c.captain,
      money: c.money,           // { crew, purse } — §27
      provisions: c.provisions, // lots — §20.6
      visits: {},               // how often he's walked into each place, "ocracoke/tavern" (its description shows once; build 0.14 PR 8)
      jail: null, shipless: false, secretsExposed: {}, fenceShut: {}, // §43, §30.12 (M8 PR 6)
      ship: c.ship,
      crew: c.crew,
      meters: c.meters,         // Dread, Standing, Heat — §28
      officers: c.officers || [], // the mentor first (§25); rung 0 is Neutral, 2 Friend
      npcs: c.npcs || {},       // per-NPC deltas only (ladder rung, flags)
      flags: c.flags || {},
      quests: c.quests || {},   // open quests by id (the loss quest, §12.5)
      seen: {},                 // scenes finished (for "Once" scenes)
      rolls: {},                // how many times each roll point has fired
      rerollsUsed: {},          // per source, reset each season
      log: [],
      current: { screen: "scene", sceneId: startScene, phase: "choosing" },
      settings: { showDice: false },
    };
    addMilestone2Fields(state, startNode);
    state.towns = { at: startNode, n: {} }; // how often he's come to each town: Ocracoke's first visit is by day (build 0.14 PR 11)
    if (startNode) state.towns.n[startNode] = 1;
    addMilestone3Fields(state);
    addMilestone4Fields(state);
    addMilestone5Fields(state);
    addMilestone7Fields(state);
    addItemFields(state);
    state.holdings = state.holdings || [];
    if (PC.officers && state.world) PC.officers.ensureQuartermaster(state);
    // Ocracoke's after-state record follows the save in hand (M10 PR 7).
    if (PC.ocrAfter) PC.ocrAfter.sync(state);
    return state;
  }

  // Milestone 7: the map, voyages and the season loop (§4, §26.9, §27.7).
  // M9 PR 5: the equipment slots (§32.3). What's carried goes into its
  // slots; the M5 stand-in pool's short names become the catalog's.
  var ITEM_RENAMES = { Spyglass: "Fancy Spyglass", Octant: "Navigator's Octant" };
  function addItemFields(state) {
    var c = state.captain;
    if (!c) return;
    c.items = (c.items || []).map(function (n) { return ITEM_RENAMES[n] || n; });
    if (!c.equip && PC.items) PC.items.autoEquip(c);
  }

  function addMilestone7Fields(state) {
    if (state.tradeShip === undefined) state.tradeShip = null;   // §27.7
    if (state.split === undefined) state.split = null;           // the Winter split in progress (§26.9)
    if (state.splitWinter === undefined) state.splitWinter = null;
    if (state.voyage === undefined) state.voyage = null;
    state.yearStart = state.yearStart || { year: state.time.year, purse: state.money.purse, crew: state.money.crew, prizes: (state.records && state.records.prizes) || 0 };
    if (state.crew && state.crew.pressure == null) state.crew.pressure = 0;
    // A node's later-added slots (the Trade Master) fill now.
    if (state.location && state.location.node && PC.node) PC.node.initNode(state, state.location.node);
  }

  // UI pass 1 (the Creator chat, §11.4, §14.2): five skills cut or merged,
  // two tags merged, Deserter's Mark gone.
  var SKILL_RENAMES = { "Repair at Sea": "Repair & Refit", "Refit & Careen": "Repair & Refit", "Fence": "Haggle", "Run Blockade": "Outrun", "Sabotage": "Plan & Ambush", "Haul & Labor": "Endure" };
  var TAG_RENAMES = { "Cartographer": "Explorer", "Speedy": "Cutpurse", "Deserter's Mark": null };
  function renameSkillsAndTags(data) {
    var c = data.captain || {};
    var tr = c.training || {};
    Object.keys(SKILL_RENAMES).forEach(function (old) {
      if (!tr[old]) return;
      var to = SKILL_RENAMES[old];
      tr[to] = Math.min(3, (tr[to] || 0) + tr[old]);
      delete tr[old];
    });
    c.tags = (c.tags || []).map(function (t) { return t in TAG_RENAMES ? TAG_RENAMES[t] : t; })
      .filter(function (t, i, a) { return t && a.indexOf(t) === i; });
  }

  // Milestone 4: the minigames (§18). The game in play (state.minigame) and
  // what carries across sessions: Liar's Dice winnings toward Card Sharp,
  // the Heavy Drinker's "One more round" count, session counters.
  function addMilestone5Fields(state) {
    state.fleet = state.fleet || [];          // fleet and prize ships (§21.8)
    state.captives = state.captives || 0;     // captives aboard, to free at a free port (§22.7)
    state.records = state.records || { prizes: 0, duels: 0 }; // Prize Taker, Duelist (§14.4)
    // The end-of-prototype screen (R5): hulls sold, and the tags the captain
    // started with, so it can show the ones earned. Older saves don't know
    // their starting tags (null: the screen lists every tag).
    if (state.records.hullsSold == null) state.records.hullsSold = 0;
    if (state.records.startTags === undefined) state.records.startTags = state.log && state.log.length ? null : (state.captain.tags || []).slice();
    state.world.grudge = state.world.grudge || { France: 0, Sicily: 0 }; // §22.5
    state.gameOver = state.gameOver || null;
  }

  function addMilestone4Fields(state) {
    state.minigames = state.minigames || { diceWinnings: 0, oneMoreRounds: 0, drinkSessions: 0, diceSessions: 0 };
    if (state.minigame === undefined) state.minigame = null;
  }

  // Milestone 3: Frisia's posture, rolled at world creation (§8; equal odds
  // until §8 sets weights, ruled November 14), the rumors heard, and the
  // quest leads (§30).
  var POSTURES = ["Distracted", "Opportunist", "Hunter"];
  function rollPosture(seed) {
    var r = PC.rng.fromKey(seed + "|frisian-posture");
    return POSTURES[Math.floor(r() * POSTURES.length)];
  }
  function addMilestone3Fields(state) {
    state.world.posture = state.world.posture || rollPosture(state.world.seed);
    state.rumors = state.rumors || [];       // heard rumors, newest last (§30.12)
    state.quests = state.quests || {};
    state.officerVisit = state.officerVisit || null; // the Tavern visit an officer hire was paid for
  }

  // Milestone 2's placeholder beats were renamed when the real scenes came in.
  var STUB_TO_SCENE = {
    ocr_opening: "ocr_sandbar",
    ocr_underworld_stub: "ocr_uw_1",
    ocr_dying_wish_stub: "ocr_dpw_1",
    ocr_restless_stub: "ocr_rr_1",
  };

  // Milestone 2: the node, the hold, the ship's upgrades, the crew's tiers,
  // the Articles and the persistent Minors (§17, §21.6, §24, §26, §36).
  function addMilestone2Fields(state, node) {
    state.location = node ? { node: node, place: null } : null;
    state.cargo = state.cargo || { treasure: { clean: 0, dirty: 0 }, goods: {} };
    var sh = state.ship;
    sh.upgrades = sh.upgrades || { hull: 1, rigging: 1, guns: 1 };
    if (sh.baseHull == null) sh.baseHull = sh.hullMax;
    if (sh.cargo == null) sh.cargo = 50;
    if (sh.size == null) sh.size = 1;
    if (sh.crewMin == null) sh.crewMin = 5;
    if (sh.crewMax == null) sh.crewMax = 30;
    if (sh.speed == null) sh.speed = 2;
    if (sh.speedMax == null) sh.speedMax = 3;
    if (sh.rigging == null) sh.rigging = "frayed";
    var cr = state.crew;
    if (!cr.tiers) cr.tiers = { Green: cr.count };
    ["Green", "Able", "Seasoned", "Veteran"].forEach(function (t) { cr.tiers[t] = cr.tiers[t] || 0; });
    cr.wounded = cr.wounded || 0;
    cr.raw = cr.raw || 0;
    cr.floor = cr.floor || 0;
    cr.rationing = !!cr.rationing;
    state.articles = state.articles || null;
    state.mutiny = state.mutiny || null; // while a mutiny plays (M9 PR 2)
    state.prisoners = state.prisoners || []; // bounty targets and French captains held for Howe (M9 PR 3)
    state.nodes = state.nodes || {};
    state.generated = state.generated || {};
    state.world.names = state.world.names || [];
    state.used = state.used || {};       // once-a-season actions, by season stamp
    if (node && PC.node) PC.node.initNode(state, node);
  }

  function stamp(state) { return state.time.year + "-" + state.time.season; }

  function seasonName(state) { return SEASONS[state.time.season]; }

  function advanceSeason(state) {
    // Temporary tags that last "until the end of the season" lapse (§5.3).
    var until = (state.captain && state.captain.tagsUntil) || {};
    Object.keys(until).forEach(function (t) {
      if (until[t] !== stamp(state)) return;
      var i = state.captain.tags.indexOf(t);
      if (i >= 0) state.captain.tags.splice(i, 1);
      delete until[t];
    });
    state.time.season += 1;
    if (state.time.season >= SEASONS.length) { state.time.season = 0; state.time.year += 1; }
    // A Winter of rest is worth an action more in Spring (Playtest Pins 0.15).
    state.ap.max = AP_PER_SEASON + (state.flags && state.flags.rested === stamp(state) ? 1 : 0);
    state.ap.left = state.ap.max;
    state.rerollsUsed = {};
    if (state.time.season === 0) state.yearStart = { year: state.time.year, purse: state.money.purse, crew: state.money.crew, prizes: (state.records && state.records.prizes) || 0 };
    addLog(state, "— " + seasonName(state) + " " + state.time.year + " begins. —");
  }

  function addLog(state, line) {
    state.log.push(line);
    if (state.log.length > 200) state.log.splice(0, state.log.length - 200);
  }

  // ---- Saving ----------------------------------------------------------

  function serialize(state) { return JSON.stringify(state); }

  // Upgrade an old save to the current shape. Add a step here whenever the
  // save shape changes, so old saves keep loading.
  function migrate(data) {
    if (!data || typeof data !== "object") throw new Error("Not a save file.");
    if (typeof data.saveVersion !== "number") throw new Error("Not a Pirate Chronicle save file.");
    if (data.saveVersion > SAVE_VERSION) throw new Error("This save is from a newer version of the game.");
    if (data.saveVersion === 1) {
      // Version 2 (Milestone 1): officers, quests and the captain's portrait.
      data.officers = data.officers || [];
      data.quests = data.quests || {};
      data.saveVersion = 2;
    }
    if (data.saveVersion === 2) {
      // Version 3 (Milestone 2): Ocracoke. A Milestone 1 game was still in
      // the placeholder scenes, so its captain starts over at Ocracoke's
      // arrival with everything he had.
      addMilestone2Fields(data, PC.data.start.node || null);
      if (data.location) data.current = { screen: "scene", sceneId: PC.data.start.scene, phase: "choosing" };
      data.saveVersion = 3;
    }
    if (data.saveVersion === 3) {
      // Version 4 (Milestone 3): the real opening scenes. A captain who already
      // played a placeholder beat keeps what it paid; one standing in front
      // of a placeholder plays the real scene instead.
      addMilestone3Fields(data);
      if (data.current && STUB_TO_SCENE[data.current.sceneId]) data.current = { screen: "scene", sceneId: STUB_TO_SCENE[data.current.sceneId], phase: "choosing" };
      if (data.location && data.location.queue) data.location.queue = data.location.queue.map(function (q) { return STUB_TO_SCENE[q] || q; });
      data.saveVersion = 4;
    }
    if (data.saveVersion === 4) {
      // Version 5 (Milestone 4): the minigames. Nothing a version 4 save holds
      // changes; a captain standing at the stand-in dive plays the real one.
      addMilestone4Fields(data);
      data.saveVersion = 5;
    }
    if (data.saveVersion === 5) {
      // Version 6 (UI pass 1): the skill cuts and tag merges, and the
      // Acting Quartermaster when no officer is aboard (§25.9).
      renameSkillsAndTags(data);
      if (PC.officers && data.world) PC.officers.ensureQuartermaster(data);
      data.saveVersion = 6;
    }
    if (data.saveVersion === 6) {
      // Milestone 5: the fleet, captives aboard, prize records, grudges.
      addMilestone5Fields(data);
      data.saveVersion = 7;
    }
    if (data.saveVersion === 7) {
      // Milestone 7: voyages and the season loop; Ocracoke's Trade Master.
      addMilestone7Fields(data);
      data.saveVersion = 8;
    }
    if (data.saveVersion === 8) {
      // Milestone 8: letters of marque and Legendary regard (PR 4).
      data.regard = data.regard || {};
      data.letter = data.letter || null;
      data.saveVersion = 9;
    }
    if (data.saveVersion === 9) {
      // The build 0.9 playtest pins: hardtack (P11) and the morale band notice (P7).
      data.hardtack = data.hardtack || 0;
      data.saveVersion = 10;
    }
    if (data.saveVersion === 10) {
      // Milestone 8, PR 6: imprisonment (§43) and the Secrets tab (§30.12).
      data.jail = data.jail || null; data.shipless = !!data.shipless;
      data.secretsExposed = data.secretsExposed || {}; data.fenceShut = data.fenceShut || {};
      data.saveVersion = 11;
    }
    if (data.saveVersion === 11) {
      // The build 0.9 playtest (#51): hardtack is cut; any aboard becomes
      // ordinary provisions lots.
      data.provisions = (data.provisions || 0) + (data.hardtack || 0);
      delete data.hardtack;
      data.saveVersion = 12;
    }
    if (data.saveVersion === 12) {
      // The build 0.9 playtest (#5): the Cook is the Surgeon now.
      (data.officers || []).forEach(function (o) { if (o.type === "Cook") o.type = "Surgeon"; });
      (data.captain && data.captain.mentor && data.captain.mentor.type === "Cook") && (data.captain.mentor.type = "Surgeon");
      Object.keys(data.generated || {}).forEach(function (k) { var g = data.generated[k]; if (g && g.type === "Cook") g.type = "Surgeon"; });
      data.saveVersion = 13;
    }
    if (data.saveVersion === 13) {
      // M9 PR 2: the mutiny (state.mutiny while one plays; the crew's
      // warning signs and a known ringleader).
      data.mutiny = data.mutiny || null;
      if (data.crew) { data.crew.mutinySigns = !!data.crew.mutinySigns; data.crew.ringleaderKnown = data.crew.ringleaderKnown || null; }
      data.saveVersion = 14;
    }
    if (data.saveVersion === 14) {
      // M9 PR 3: the notice board's notices, prisoners aboard, and the
      // Admiralty segments the bounties record (D3).
      data.bounties = data.bounties || null;
      data.prisoners = data.prisoners || [];
      if (data.world) data.world.segments = data.world.segments || {};
      data.saveVersion = 15;
    }
    if (data.saveVersion === 15) {
      // M9 PR 4: A Wanted Man at sea (the rumor's guarantee).
      data.wanted = data.wanted || null;
      data.saveVersion = 16;
    }
    if (data.saveVersion === 16) {
      // M9 PR 5: items and the equipment screen. What he carries is worn
      // where a slot is free; the rest waits in the inventory.
      addItemFields(data);
      data.saveVersion = 17;
    }
    if (data.saveVersion === 17) {
      // M9 PR 6: the shop and the cabin. Displays he carried (the Giant
      // Tooth and the Kingly Goblet counted while carried) hang in the cabin
      // where there's a spot, so nothing he had stops working.
      data.shops = data.shops || {};
      if (data.crew) data.crew.itemSpend = data.crew.itemSpend || 0;
      if (data.ship && !data.shipless && PC.items) {
        data.ship.cabin = data.ship.cabin || [];
        ["Giant Tooth", "Kingly Goblet"].forEach(function (n) {
          var i = (data.captain.items || []).indexOf(n);
          if (i >= 0 && data.ship.cabin.length < PC.items.cabinSpots(data)) { data.captain.items.splice(i, 1); data.ship.cabin.push(n); }
        });
      }
      data.saveVersion = 18;
    }
    if (data.saveVersion === 18) {
      // M9 PR 7: holdings and homes (§27.5, §27.6).
      data.holdings = data.holdings || [];
      data.saveVersion = 19;
    }
    if (data.saveVersion === 19) {
      // Build 0.11, the rebalance (S31 R11, B9): prize morale is capped a
      // season, so the crew keeps this season's tally.
      if (data.crew) data.crew.prizeMorale = data.crew.prizeMorale || { stamp: null, n: 0 };
      data.saveVersion = 20;
    }
    if (data.saveVersion === 20) {
      // Build 0.11, C1 (3-30, D2): merchants, fences and craftsmen count
      // seasons toward their next rung, from the rung they're on now.
      // Every count starts again; nobody loses a rung.
      Object.keys(data.npcs || {}).forEach(function (id) { var d = data.npcs[id]; if (d && typeof d === "object") { d.rungTicks = 0; d.tickStamp = null; } });
      data.saveVersion = 21;
    }
    if (data.saveVersion === 21) {
      // Build 0.12, M10 PR 1: the stash and impounded ships on the books.
      // A ship impounded before this build stays lost (it wasn't recorded).
      data.stash = data.stash || { node: null, gold: 0, skimStamp: null, hinted: false, bPrompted: false };
      data.impounded = data.impounded || [];
      data.saveVersion = 22;
    }
    if (data.saveVersion === 22) {
      // M10 PR 3: a land battle rides in the save (state.landBattle), and the
      // last one's result waits for the scene after it.
      data.landBattle = data.landBattle || null;
      data.world.lastLandBattle = data.world.lastLandBattle || null;
      data.saveVersion = 23;
    }
    if (data.saveVersion === 23) {
      // M10 PR 5 (D10): Hurricane 1754's strike moved from the season's start
      // to the battle or the season's end. A save already in or past that
      // season had its strike at the start: it doesn't come twice.
      var t = data.time || {};
      if (t.year > 1754 || (t.year === 1754 && t.season >= 2)) data.flags.sp1_storm_struck = true;
      data.world.lastSeaBattle = data.world.lastSeaBattle || null;
      data.saveVersion = 24;
    }
    if (data.saveVersion === 24) {
      // M10 PR 7: who holds Ocracoke after the battle (Post-Setpiece 1.1);
      // what Key owes for his side of it (PR 6).
      data.world.ocracoke = data.world.ocracoke || null;
      data.world.sp1Key = data.world.sp1Key || null;
      data.saveVersion = 25;
    }
    if (data.saveVersion === 25) {
      // Build 0.14, PR 3A: a sea battle has a range. One already being fought
      // opens Far, and a step the new rules dropped goes back to the start
      // of its round.
      var sb = data.minigame && data.minigame.kind === "hunt" && data.minigame.battle;
      if (sb && !sb.range) {
        sb.range = sb.condition === "Fog" ? "close" : "far";
        if (/^(posChoice|strikePre|showOfForce)$/.test(sb.step)) { sb.step = "position"; sb.round = Math.max(1, sb.round || 0); }
        if (sb.step === "grapple" || sb.step === "repel" || sb.board) sb.range = "close";
        if (data.minigame.pending && data.minigame.pending.op === "show") data.minigame.pending = null;
      }
      data.saveVersion = 26;
    }
    if (data.saveVersion === 26) {
      // Version 27 (build 0.14, PR 8): a place's description shows only on the
      // first visit. An old save sees each one once more.
      data.visits = data.visits || {};
      data.saveVersion = 27;
    }
    if (data.saveVersion === 27) {
      // Version 28 (build 0.14, PR 11): how often he's come to each town. An
      // older save past Ocracoke's opening scene has had its day there.
      var been = {};
      Object.keys(data.nodes || {}).forEach(function (id) { been[id] = 2; });
      if (data.location && data.location.node && !been[data.location.node]) been[data.location.node] = 2;
      if (!(data.flags || {}).ocr_opening_done && been.ocracoke) been.ocracoke = 1;
      data.towns = { at: (data.location || {}).node || null, n: been };
      data.saveVersion = 28;
    }
    if (data.saveVersion === 28) {
      // Version 29 (build 0.15, PR 2): a merchantman can be sailed by 8 (was 12),
      // wherever the save keeps one.
      (function walk(x) {
        if (!x || typeof x !== "object") return;
        if ((x.cls === "Merchantman" || x.type === "Merchantman") && x.crewMin === 12) x.crewMin = 8;
        Object.keys(x).forEach(function (k) { walk(x[k]); });
      })(data);
      data.saveVersion = 29;
    }
    if (data.saveVersion === 29) {
      // Version 30 (build 0.17, PR 3): She's Breaking Up is a page of the Hurricane.
      var cur = data.voyage && data.voyage.cur, old = "ve_w02_breaking";
      if (cur && (cur.id === old || cur.queue === old)) data.voyage.cur = { id: "ve_w02_hurricane", step: "breaking", phase: cur.id === old && cur.phase === "result" ? "result" : "choose", result: cur.id === old ? cur.result : undefined };
      data.saveVersion = 30;
    }
    return data;
  }

  function deserialize(text) { var st = migrate(JSON.parse(text)); repair(st); if (PC.ocrAfter) PC.ocrAfter.sync(st); return st; }

  // A save whose screen has lost what it draws (a hunt that ended halfway, a
  // voyage with no voyage) goes back to where the captain is (Playtest Pins
  // 0.13, 1-50). force: the recovery screen's way out, which drops whatever
  // was going on even if it looks whole. Returns true if it changed anything.
  var NEEDS = { minigame: "minigame", event: "voyage", jail: "jail", split: "split", mutiny: "mutiny", landbattle: "landBattle" };
  function repair(st, force) {
    // An officer on the books of a ship that's gone comes back to the
    // captain (Playtest Pins 0.13, L2-1: a mentor lost with an impounded fleet).
    var afloat = (st.fleet || []).map(function (f) { return f.id; });
    (st.officers || []).forEach(function (o) { if (!o.gone && o.aboard && o.aboard !== "flagship" && afloat.indexOf(o.aboard) < 0) o.aboard = "flagship"; });
    var c = st.current, k = c && NEEDS[c.screen];
    if (!st.location || !st.location.node) return false;
    // Loose in a town while the game still holds him in a cell (Playtest Pins
    // 0.14, 1-55: playing on past the year's end): back inside, his season cut
    // to the cell's.
    if (!force && c && c.screen === "node" && st.jail && !st.ended) {
      st.current = { screen: "jail" }; st.location.place = null; st.location.popup = null;
      if (st.ap && st.jail.kind === "cell" && st.jail.charge !== "Held") st.ap.left = Math.min(st.ap.left, PC.data.prison.CELL_AP);
      return true;
    }
    if (!force && c && !(k && !st[k])) return false;
    if (force) {
      ["minigame", "voyage", "split", "mutiny", "landBattle"].forEach(function (x) { if (st[x]) st[x] = null; });
      st.location.place = null; st.location.popup = null;
    }
    st.current = { screen: st.jail && !(c && c.screen === "jail" && force) ? "jail" : st.shipless ? "shipless" : "node" };
    if (force && c && c.screen === "jail") st.jail = null;
    return true;
  }

  // Browser storage can be missing or blocked; never let that crash the game.
  function saveToBrowser(state) {
    try { globalThis.localStorage.setItem(STORAGE_KEY, serialize(state)); return true; }
    catch (e) { return false; }
  }

  function loadFromBrowser() {
    try {
      var t = globalThis.localStorage.getItem(STORAGE_KEY);
      return t ? deserialize(t) : null;
    } catch (e) { return null; }
  }

  function clearBrowserSave() {
    try { globalThis.localStorage.removeItem(STORAGE_KEY); } catch (e) { /* ignore */ }
  }

  PC.state = {
    SAVE_VERSION: SAVE_VERSION,
    SEASONS: SEASONS,
    POSTURES: POSTURES,
    rollPosture: rollPosture,
    newGame: newGame,
    seasonName: seasonName,
    stamp: stamp,
    advanceSeason: advanceSeason,
    addLog: addLog,
    serialize: serialize,
    repair: repair,
    deserialize: deserialize,
    saveToBrowser: saveToBrowser,
    loadFromBrowser: loadFromBrowser,
    clearBrowserSave: clearBrowserSave,
  };
})();
