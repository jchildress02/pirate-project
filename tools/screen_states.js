/* The screen walk's list (tools/screens.py): how to reach each screen.
 *
 * Loaded into the game's own page by the walk, never by the game. Each entry
 * is [name, set-up, clicks, expect]. The set-up starts from a new game with
 * the test captain (fixed seed) and changes the state; "title" screens have
 * none. The clicks are buttons pressed in order once the save is loaded.
 * expect is text that must be on the screen, so a set-up that quietly lands
 * somewhere else fails the walk instead of taking the wrong picture.
 */
(function () {
  "use strict";
  var PC = globalThis.PC;

  function base() {
    var s = PC.state.newGame(PC.data.testCaptain, { seed: "screens" });
    PC.devtools.skipQuests(s);
    s.flags.ocr_first_tavern_done = true;
    s.articles = { terms: PC.articles.defaults(), greed: 0, signed: { year: 1754, season: 0 } };
    s.money.crew = 5000; s.money.purse = 900;
    s.world.veOnce = { ve_s12: true }; // no captive turns up in the middle of another screen
    at(s, "ocracoke");
    s.towns = { at: "ocracoke", n: { ocracoke: 2 } }; // past the first visit, so it's night
    return s;
  }
  // Ocracoke's first visit, by day.
  function first() { var s = base(); s.towns.n.ocracoke = 1; return s; }
  // Stand in a node (and a place) with everything there already seen.
  function at(s, node, place) {
    PC.node.initNode(s, node);
    s.location = { node: node, place: place || null, queue: [] };
    s.current = { screen: "node" };
    Object.keys(PC.data.scenes).forEach(function (id) { if (/^(ocr_|nor_|sp1_key)/.test(id)) s.seen[id] = true; });
    return s;
  }
  function met(s) { [].slice.call(arguments, 1).forEach(function (id) { (s.npcs[id] = s.npcs[id] || {}).met = true; }); return s; }
  // A voyage to Norfolk that meets one event, with a prize in company.
  function event(id, prep) {
    var s = base(); PC.hunt.devFleetShip(s, "Brig"); s.fleet.forEach(function (f) { f.kind = "prize"; });
    if (prep) prep(s);
    s.flags.devForceEvent = id; PC.world.sail(s, "norfolk"); return s;
  }
  // The battle an event starts (with a partial, where there's a roll), and a battle won and settled.
  function eventFight(id, i) {
    var s = event(id, function (x) { x.ship.hull = x.ship.hullMax; }), real = PC.checks.resolve; s.fleet = [];
    PC.checks.resolve = function (st, c, k, x) { return { assessment: PC.checks.assess(st, c, x), dice: [3, 4], total: 7, outcome: "partial", key: k }; };
    try { PC.voyageEvents.choose(s, i); } finally { PC.checks.resolve = real; }
    if (!s.minigame) PC.voyageEvents.next(s);
    return s;
  }
  function winAndSettle(s) {
    var g = s.minigame, b = g.battle; g.pending = null;
    b.enemies.forEach(function (e) { e.out = "captured"; }); b.over = "done"; b.step = "over"; b.captured = b.enemies.map(function (e) { return e.id; }); PC.hunt.checkBattleOver(s, g);
    while (PC.hunt.currentPrize(s, g)) PC.hunt.settlePrize(s, g, { hull: "release", crew: "release", captives: "free" });
    PC.hunt.carryOn(s, g); PC.minigames.leave(s);
  }
  // The Captive, found aboard a ship just boarded.
  function captive() {
    var s = hunt(base(), { kind: "ship", flag: "Frisia", cls: "Brig", role: "Trade" }), g = s.minigame, D = PC.data.voyageEvents, was = D.CAPTIVE_CHANCE;
    PC.hunt.engage(s, g); var b = g.battle; g.pending = null; b.enemies.forEach(function (e) { e.out = "captured"; e.boarded = true; }); b.over = "done"; b.step = "over"; b.captured = b.enemies.map(function (e) { return e.id; }); PC.hunt.checkBattleOver(s, g);
    s.world.veOnce = {}; D.CAPTIVE_CHANCE = 1; PC.voyageEvents.captiveAboard(s, g); D.CAPTIVE_CHANCE = was; return s;
  }
  // A hurricane played with its rolls set: picks are the choices, and every roll fails
  // but the Endure at the end, when there is one.
  function hurricane(picks, n) {
    var s = base(), real = PC.checks.resolve; s.time.season = 2; s.fleet = []; s.flags.devForceEvent = "ve_w02_hurricane"; PC.world.sail(s, "norfolk");
    PC.checks.resolve = function (st, ch, key, ctx) { return { assessment: PC.checks.assess(st, ch, ctx), dice: [1, 2], total: 3, outcome: ch.type === "Endure" ? "clean" : "setback", key: key }; };
    try { for (var i = 0; i < n; i++) PC.voyageEvents.choose(s, picks[i]); } finally { PC.checks.resolve = real; }
    return s;
  }

  function scene(s, id, node) { at(s, node || "ocracoke"); PC.scenes.enterScene(s, id); return s; }
  // Home from a hunt with this much crew gold and purse, and all that's hurt maimed.
  function bill(crew, purse, goods) {
    for (var k = 0; k < 60; k++) {
      var s = base(); s.world.seed = "bill" + k; s.money.crew = crew; s.money.purse = purse; s.cargo.treasure = { clean: 0, dirty: 0 }; s.cargo.goods = {}; Object.keys(goods).forEach(function (g) { PC.crew.addGood(s, g, goods[g], false); });
      s.crew.wounded = 3; s.crew.woundedTiers = { Green: 3 };
      var p = PC.node.arrive(s, "ocracoke", { fromHunt: true });
      if (p.bill.owe[0].hands === 2) return s;
    }
    throw new Error("no bill");
  }
  function voyage(crew, purse) {
    var s = base(); s.world.seed = "v4"; s.seen.nor_fv1 = true; s.money.crew = crew; s.money.purse = purse; s.cargo.goods = {}; s.cargo.treasure = { clean: 0, dirty: 0 }; s.provisions = 10; at(s, "ocracoke"); PC.world.sail(s, "norfolk");
    for (var k = 0; s.voyage && k < 20; k++) { var v = PC.voyageEvents.view(s); if (v.phase === "choose") PC.voyageEvents.choose(s, v.choices.filter(function (c) { return !c.lock; })[0].index); else PC.voyageEvents.next(s); }
    return s;
  }
  function norfolk(s, place) {
    ["key_met", "a_wanted_man_assigned", "admiralty_board_open", "godfrey_met", "horace_met"].forEach(function (f) { s.flags[f] = true; });
    met(s, "howe", "key", "horace");
    return at(s, "norfolk", place);
  }
  // A quiet passage out: nothing happens on the way to the hunting ground.
  function quietly(f) { var V = PC.data.voyageEvents, c = V.SLOT_CHANCE; V.SLOT_CHANCE = 0; try { return f(); } finally { V.SLOT_CHANCE = c; } }
  function hunt(s, force) { quietly(function () { PC.hunt.start(s, { force: force || { kind: "ship", flag: "Pirate", cls: "Sloop" } }); }); return s; }
  var town = '[data-place="%"]';
  function go(p) { return town.replace("%", p); }
  function counter(k) { return '[data-act="counter"][data-key="' + k + '"]'; }
  function loaded() { var s = base(), g = Object.keys(PC.data.goods).slice(0, 3); g.forEach(function (x, i) { s.cargo.goods[x] = { clean: 2 + i, dirty: 3 }; }); s.cargo.treasure.dirty = 6; return s; }
  function menu(m) { return '[data-act="openmenu"][data-menu="' + m + '"]'; }
  function ctab(t) { return '[data-act="captab"][data-tab="' + t + '"]'; }
  function tab(t) { return '[data-act="shiptab"][data-tab="' + t + '"]'; }

  function shortBrig() {
    var s = base(); PC.hunt.devFleetShip(s, "Brig"); s.fleet[0].kind = "prize"; s.fleet[0].officer = null; (s.officers || []).forEach(function (o) { o.aboard = "flagship"; });
    s.fleet[0].crew = 1; s.fleet[0].crewTiers = { Green: 1 }; s.crew.count = 6; s.crew.tiers = { Green: 6 }; return s;
  }

  // A captain who has done well: a full table of officers, a brig, things on the wall.
  function rich() {
    var s = base(), o = s.officers[0], T = PC.data.creator.OFFICER_TYPES, D = PC.data.items.catalog;
    T.filter(function (x) { return x.id !== o.type; }).slice(0, 4).forEach(function (x, i) { var n = JSON.parse(JSON.stringify(o)); n.id = "test_" + i; n.first = "Bartholomew"; n.last = "Tidewater"; n.type = x.id; n.role = null; n.portrait = null; n.mentor = false; s.officers.push(n); });
    s.ship.type = "Galleon"; s.ship.cabin = Object.keys(D).filter(function (k) { return D[k].slot === "display"; }).slice(0, 2);
    s.meters.standing.frisia = 80; s.meters.standing.avalon = -72; s.meters.standing.pirates = 45; s.meters.heat = s.meters.heat || {}; s.meters.heat.avalon = 60; s.meters.dread = 4;
    PC.hunt.devFleetShip(s, "Brig"); PC.hunt.devFleetShip(s, "Frigate");
    s.money.purse = 90000; ["warehouse", "home"].forEach(function (h) { PC.holdings.buy(s, h); });
    return s;
  }

  // A fight stopped where stop(game) says (build 0.14, PR 3B). o: ships (the
  // sighting), hands, fleet (a class), want (the range he picks), cond, order.
  function fight(stop, o) {
    o = o || {};
    for (var k = 0; k < 200; k++) {
      var s = base(); s.world.seed = (o.seed || "fight") + k; s.crew.tiers = { Seasoned: o.hands || 26 }; s.crew.count = o.hands || 26;
      s.ship.hull = s.ship.hullMax; s.ship.guns = s.ship.gunsMax;
      if (o.fleet) { PC.hunt.devFleetShip(s, o.fleet); s.fleet[0].name = "Thieving Magpie"; }
      hunt(s); var g = s.minigame, B = function (f, a) { PC.hunt.battle(s, g, f, a); };
      g.batch.condition = o.cond || "Fair"; g.phase = "scout"; g.attackFirst = null;
      var r = PC.rng.fromKey("fight" + k), list = o.ships || [["Royal Sloop", "War", "Avalon"]];
      g.sighting = { ships: list.map(function (x) { var e = PC.huntGen.makeShip(s, Object.assign({ cls: x[0], role: x[1], flag: x[2], shape: o.shape || "single" }, x[3] || {}), r); if (x[3] && x[3].escort) e.escort = true; return e; }).map(function (e, i) { e.name = e.role === "War" ? ["Vigilant", "Defiance"][i % 2] : ["Orkney Lass", "Scarlet Pasture", "Two Brothers"][i % 3]; return e; }), shape: o.shape || "single", hunter: !!o.hunter };
      if (o.sighting) return s;
      if (o.hunter) { g.phase = "hunter"; PC.hunt.meetHunter(s, g); } else PC.hunt.engage(s, g);
      for (var i = 0; i < 90; i++) {
        if (stop(g)) return s;
        if (g.phase !== "battle") break;
        if (g.pending) { PC.minigames.settle(s); PC.hunt.checkBattleOver(s, g); continue; }
        var st = g.battle.step, close = g.battle.range === "close";
        if (st === "setup") B("engage"); else if (st === "hunterChoice") B("hunterChoice", "fight"); else if (st === "chase") B("doChase"); else if (st === "press") B("press", false); else if (st === "position") B("doPosition", o.want || "close");
        else if (st === "exchange") B("doExchange", close ? "grape" : "round"); else if (st === "decision") B("decide", close && o.want !== "far" ? "board" : "fire"); else if (st === "grapple") B("doGrapple"); else if (st === "repel") B("doRepel");
        else if (st === "grenade") B("grenade", false); else if (st === "clash") B("doAction", "hold"); else if (st === "retarget") B("retarget", g.battle.enemies.filter(function (e) { return !e.out; })[0].id); else break;
      }
    }
    throw new Error("that fight never came");
  }
  var ESC = [["Merchantman", "Trade", "Avalon"], ["Royal Sloop", "War", "Avalon", { escort: true }]], HUN = [["Royal Sloop", "War", "Avalon", { hunter: true, full: true }], ["Royal Sloop", "War", "Avalon", { hunter: true, full: true }]];
  function step(name, range, round) { return function (g) { return g.phase === "battle" && !g.pending && g.battle.step === name && (!range || g.battle.range === range) && (!round || g.battle.round >= round); }; }

  // A merchantman and her escort both taken, some of his own guns and hands lost.
  function twoPrizes() {
    var s = fight(function (g) { return g.phase === "after" && g.battle.captured.length > 1 && g.battle.killed.flagship; }, { shape: "escort", hands: 34, ships: [["Merchantman", "Trade", "Spain", { name: "Fortuna" }], ["Royal Sloop", "War", "Spain", { escort: true, name: "Santa Lucía" }]] });
    s.ship.name = "Siren"; s.ship.type = "Brigantine"; s.ship.gunsMax = 14; s.ship.guns = 11; s.ship.crewMin = 10; s.ship.crewMax = 50; s.crew.count = 18; s.crew.tiers = { Green: 10, Able: 8 };
    return s;
  }

  // A fight won: straight to the screens after it.
  function afterBattle() {
    for (var k = 0; k < 80; k++) {
      var s = base(); s.world.seed = "prize" + k; s.crew.tiers = { Veteran: 30 }; s.crew.count = 30; hunt(s);
      var g = s.minigame, B = function (f, a) { PC.hunt.battle(s, g, f, a); };
      if (g.phase !== "scout") continue;
      PC.hunt.engage(s, g);
      for (var i = 0; i < 90 && g.phase === "battle"; i++) {
        if (g.pending) { PC.minigames.settle(s); continue; }
        var st = g.battle.step;
        if (st === "setup") B("engage"); else if (st === "chase") B("doChase"); else if (st === "position") B("doPosition", "close");
        else if (st === "exchange") B("doExchange", g.battle.range === "close" ? "grape" : "round"); else if (st === "decision") B("decide", g.battle.range === "close" ? "board" : "fire"); else if (st === "grapple") B("doGrapple"); else if (st === "repel") B("doRepel");
        else if (st === "grenade") B("grenade", false); else if (st === "press") B("press", false); else if (st === "clash") B("doAction", "hold"); else break;
      }
      if (g.phase === "after" && (g.after.queue || []).length) return s;
    }
    throw new Error("no fight won");
  }
  // Jailed at Norfolk long enough for the Admiralty to impound his ships.
  function impounded() { var s = norfolk(base()); PC.hunt.devFleetShip(s, "Sloop"); PC.devtools.jail(s, "Imprisoned"); s.jail.stage = "serving"; s.jail.sentence = 2; s.jail.inside = 6; PC.prison.finishStep(s, { lines: [], chips: [] }); return s; }
  function weather(w, force) { var s = hunt(base(), force); s.minigame.batch.condition = w; if (s.minigame.battle) s.minigame.battle.condition = w; return s; }

  // The prologue, a number of taps in.
  function press(n) { var c = ['[data-act="new"]']; while (n--) c.push("#pstage"); return c; }
  var L = [
    ["title", null, [], "New Captain"],
    ["title-continue", base, null, "Continue"],
    ["settings", null, ['[data-act="titlesettings"], [data-act="openmenu"][data-menu="settings"], button:has-text("Settings")'], "educed motion"],
    ["end-died", function () { var s = base(); PC.summary.end(s, "died"); return s; }, [], "The reckoning"],
    ["prologue", null, ['[data-act="new"]'], null],
    ["prologue-2", null, press(2), "returning to Europe laden"],
    ["prologue-powers", null, press(12), "last great hotbeds"], ["prologue-jack", null, press(13), "Ten years ago"], ["prologue-deadman", null, press(14), "Two years ago"],
    ["prologue-route", null, press(15), "Baltimore fell first"], ["prologue-dawn", null, press(16), "As 1754 dawns"], ["prologue-ocracoke", null, press(17), "Create your captain"],

    ["ocracoke", base, [], "Hunt for Prizes"],
    ["day-town", first, [], "Hunt for Prizes"],
    ["day-docks", first, [go("docks")], "Ship Upgrades"],
    ["day-graveyard", first, [go("graveyard")], "dive host"],
    ["day-clerk", first, [go("clerk")], null],
    ["day-stash", first, [go("stash")], "Nothing buried yet"],
    ["day-merchant", first, [go("merchant")], "provisioner"],
    ["day-sandbar", function () { var s = first(); s.seen = {}; PC.scenes.enterScene(s, "ocr_sandbar"); return s; }, [], null],
    ["day-geezer", function () { var s = first(); PC.scenes.enterScene(s, "ocr_dpw_9"); return s; }, [], null],
    ["day-dive", function () { var s = first(); s.location.place = "graveyard"; PC.salvage.startGraveyardDive(s, PC.salvage.wrecksOnOffer(s, "ocracoke")[0].id, false); return s; }, [], null],
    ["day-foul", function () { var s = first(); s.time.season = 2; return s; }, [], "Hunt for Prizes"],
    ["battle-day-escape", function () { return scene(base(), "sp1_pir_escape"); }, [], "already here"],
    ["battle-day-prep", function () { return scene(base(), "sp1_pir_prep"); }, [], "preparing"],
    ["ocracoke-arrival-popup", function () { var s = base(); s.crew.wounded = 2; PC.node.arrive(s, "ocracoke", { fromHunt: true }); return s; }, [], null],
    // The bills (build 0.14, PR 6): crew gold covers it, the hold, the purse, not enough, a voyage's.
    ["arrival-bill-paid", function () { return bill(760, 310, { "Scotch whisky": 5 }); }, [], "Go ashore"],
    ["arrival-bill-cargo", function () { return bill(140, 310, { "Scotch whisky": 5, Indigo: 30 }); }, [], "taken from your hold"],
    ["arrival-bill-purse", function () { return bill(140, 900, {}); }, [], "Left in your purse"],
    ["arrival-bill-short", function () { return bill(20, 90, {}); }, [], "broke the Articles"],
    ["arrival-voyage", function () { return voyage(640, 310); }, [], "The voyage"],
    ["arrival-voyage-short", function () { return voyage(20, 0); }, [], "Port fee"],
    ["ocracoke-tavern", base, [go("tavern")], "Lodging for the crew"],
    ["ocracoke-tavern-room", base, [go("tavern"), counter("room")], "Gather Intelligence"],
    ["ocracoke-tavern-hire", base, [go("tavern"), counter("hire")], "crew gold"],
    ["ocracoke-tavern-heard", base, [go("tavern"), '[data-act="rumors"]'], "Added to your Rumors"],
    ["ocracoke-tavern-gathered", base, [go("tavern"), counter("room"), '[data-act="gather"]'], null],
    ["ocracoke-tavern-again", base, [go("tavern"), '[data-act="leaveplace"]', go("tavern")], "Lodging for the crew"],
    ["ocracoke-first", function () { var s = base(); s.flags.ocr_first_tavern_done = false; delete s.flags.ocr_first_tavern_done; return s; }, [], "Hunt for Prizes"],
    ["ocracoke-stranded", function () { var s = base(); at(s, "hatteras"); s.crew.tiers = { Green: 2 }; s.crew.count = 2; return s; }, [], "Drift, and wait"],
    ["ocracoke-winter", function () { var s = base(); s.time.season = 3; return s; }, [], "Set Sail"],
    ["ocracoke-docks", base, [go("docks")], "Ship Upgrades"],
    ["ocracoke-docks-hands", base, [go("docks"), counter("hands")], "Berths after"],
    ["ocracoke-docks-ships", function () { var s = base(); PC.hunt.devFleetShip(s, "Brig"); return s; }, [go("docks"), counter("ships")], "At anchor here"],
    ["ocracoke-trade", base, [go("merchant"), counter("m:trade")], "trade master"],
    ["ocracoke-fence", loaded, [go("merchant"), counter("m:fence")], "can spend"],
    ["ocracoke-selling", loaded, [go("merchant"), '[data-act="trademode"][data-mode="sell"]'], "can spend"],
    ["ocracoke-sold", loaded, [go("merchant"), '[data-act="trademode"][data-mode="sell"]', '[data-act="sellbasket"]'], "Sold"],
    ["ocracoke-merchant-again", base, [go("merchant"), '[data-act="leaveplace"]', go("merchant")], "provisioner"],
    ["ocracoke-docks-again", base, [go("docks"), '[data-act="leaveplace"]', go("docks")], "Ship Upgrades"],
    ["ocracoke-basket", base, [go("merchant"), '.trow [data-d="1"]', '.trow [data-d="1"]'], "from crew gold"],
    ["ocracoke-docks-filled", base, [go("docks"), counter("hands"), '[data-fill]'], "Berths after"],
    ["ocracoke-docks-signed", base, [go("docks"), counter("hands"), '[data-fill]', '[data-act="signhands"]'], "Berths after"],
    ["ocracoke-docks-damaged", function () { var s = base(); s.ship.hull = 9; s.ship.guns = 6; s.ship.rigging = "frayed"; return s; }, [go("docks"), ".part summary"], "Repair everything"],
    ["ocracoke-docks-fleet", function () { var s = base(); PC.hunt.devFleetShip(s, "Brig"); PC.hunt.devFleetShip(s, "Sloop"); return s; }, [go("docks"), counter("ships")], "Sell her"],
    ["norfolk-selling", function () { return norfolk(loaded()); }, [go("merchant"), '[data-act="trademode"][data-mode="sell"]'], "can spend"],
    ["ocracoke-stash-new", base, [go("stash")], "Nothing buried yet"],
    ["ocracoke-stash-dig", function () { var s = base(); PC.devtools.setStash(s, "ocracoke", 400); return s; }, [go("stash"), '[data-act="stashmode"][data-mode="dig"]'], "Dig up 400"],
    ["ocracoke-merchant", base, [go("merchant")], "provisioner"],
    ["ocracoke-graveyard", base, [go("graveyard")], "dive host"],
    ["ocracoke-clerk", base, [go("clerk")], null],
    ["ocracoke-stash", function () { var s = base(); PC.devtools.setStash(s, "ocracoke", 400); return s; }, [go("stash")], "Your Stash"],
    ["ocracoke-battle-waiting", function () { var s = base(); s.time.season = 2; s.flags.ocracoke_invited = true; return s; }, [], "Battle of Ocracoke"],
    ["ocracoke-ruined", function () { var s = base(); s.time.season = 2; s.flags.sp1_started = true; PC.ocrAfter.settle(s, "pirate", "ocr_pirate_victory"); return at(s, "ocracoke"); }, [], "ruins"],
    ["ocracoke-admiralty", function () { var s = base(); s.time.season = 2; s.flags.sp1_started = true; PC.ocrAfter.settle(s, "admiralty", "ocr_key_victory"); return at(s, "ocracoke"); }, [], "Admiralty"],

    ["norfolk", function () { return norfolk(base()); }, [], "Hunt for Prizes"],
    ["norfolk-admiralty", function () { return norfolk(base()); }, [go("admiralty")], "Notice Board"],
    ["norfolk-asked", function () { return norfolk(base()); }, [go("admiralty"), '[data-act="howeask"]'], "leader"],
    ["norfolk-tavern", function () { return norfolk(base()); }, [go("tavern")], "Lodging for the crew"],
    ["norfolk-dockyard", function () { return norfolk(base()); }, [go("docks")], "Ship Upgrades"],
    ["norfolk-harbormaster", function () { return norfolk(base()); }, [go("docks"), counter("harbor")], "Property for sale"],
    ["norfolk-shop", function () { return norfolk(base()); }, [go("merchant"), counter("m:items")], "crew gold"],
    ["norfolk-board", function () { return norfolk(base()); }, [go("admiralty"), '[data-act="boardopen"]'], "By Order of the Admiralty"],
    ["norfolk-merchant", function () { return norfolk(base()); }, [go("merchant")], null],
    ["norfolk-bounties", function () { var s = norfolk(base()); PC.bounties.devOpen(s); return s; }, [go("admiralty"), '[data-act="boardopen"]'], "Take the bounty"],

    ["sea-hatteras", function () { return at(base(), "hatteras"); }, [], "Open water"],
    ["sea-bahama", function () { return at(base(), "bahama"); }, [], "Open water"],
    ["map", base, ['[data-act="openmap"]'], "The Hatteras Banks"],
    ["map-admiralty", function () { var s = base(); s.time.season = 2; s.flags.sp1_started = true; PC.ocrAfter.settle(s, "admiralty", "ocr_key_victory"); s.time.season = 3; return at(s, "norfolk"); }, ['[data-act="openmap"]', '[data-act="mapsel"][data-node="ocracoke"]'], "Sail to Ocracoke"],
    ["map-uncharted", base, ['[data-act="openmap"]', '[data-act="mapsel"][data-node="edenton"]'], "Uncharted"],
    ["map-ocean", base, ['[data-act="openmap"]', '[data-act="mapsel"][data-node="hatteras"]'], "Sail to the Hatteras Banks"],
    ["map-weather", base, ['[data-act="openmap"]', '.wxseal, .wxplate'], null],
    ["map-norfolk", function () { var s = base(); PC.devtools.setStash(s, "ocracoke", 400); return s; }, ['[data-act="openmap"]', '[data-act="mapsel"][data-node="norfolk"]'], "Sail to Norfolk"],

    ["scene-first-visit", function () { var s = base(); return scene(s, "ocr_twopenny_fee"); }, [], "The Beach"],
    ["scene-asked", function () { return scene(base(), "ocr_twopenny_fee"); }, ['[data-act="choose"]:has-text("who made you Captain")'], "The Freedom Fund"],
    ["scene-quest-opening", function () { return scene(base(), "ocr_rr_1"); }, [], "Restless & Ruined"],
    ["scene-landing", function () { return scene(base(), "ocr_sandbar"); }, [], "Ocracoke"],
    ["scene-ends", function () { var s = base(); return scene(s, "ocr_twopenny_fee"); }, ['[data-act="choose"]:has-text("make a donation")'], null],
    ["scene-pot", function () { var s = met(base(), "bobby"); return scene(s, "ocr_uw_reward"); }, ['[data-act="choose"]'], "gold go?"],
    ["jail-said", function () { var s = norfolk(base()); PC.devtools.jail(s, "Imprisoned"); return s; }, ['[data-act="jresist"]'], "Tell them nothing"],
    ["mutiny-said", function () { var s = base(); PC.mutiny.devFire(s); return s; }, ['[data-act="mutapproach"][data-id="payoff"]'], "Pay them off"],
    ["event-said", function () { var s = base(); s.flags.devForceEvent = "ve_w01_noreaster"; PC.world.sail(s, "norfolk"); return s; }, ['[data-act="evchoose"]'], "Take in sail"],
    ["scene-roll-result", function () { return scene(base(), "ocr_twopenny_fee"); }, ['[data-act="choose"]:has-text("strong leader")'], null],
    ["scene-key", function () { return scene(norfolk(base()), "sp1_key_2", "norfolk"); }, [], "The Admiralty House"],
    ["scene-speech", function () { var s = met(base(), "twopenny"); s.time.season = 2; return scene(s, "sp1_pir_speech"); }, [], "Twopenny"],
    ["scene-dying-wish", function () { return scene(met(base(), "geezer"), "ocr_dpw_9"); }, [], "Graveyard"],
    // A setpiece's pictures, and one long scene's page count.
    ["set-escape", function () { var s = met(base(), "twopenny"); s.time.season = 2; return scene(s, "sp1_pir_escape"); }, [], null],
    ["set-barrage", function () { var s = met(base(), "twopenny"); s.time.season = 2; return scene(s, "sp1_pir_barrage0"); }, [], "1 of 2"],
    ["set-woods", function () { var s = met(base(), "twopenny"); s.time.season = 2; return scene(s, "sp1_pir_woods_wait2"); }, [], "1 of 3"],
    ["set-storm", function () { var s = met(base(), "twopenny"); s.time.season = 2; s.flags.rearguard = true; return scene(s, "sp1_pir_storm"); }, [], null],
    ["set-storm-result", function () { var s = met(base(), "twopenny"); s.time.season = 2; s.flags.rearguard = true; return scene(s, "sp1_pir_storm"); }, ['[data-act="choose"]'], "Off the Hatteras Banks"],
    ["set-founder", function () { var s = base(); s.time.season = 2; return scene(s, "sp1_pir_founder"); }, [], null],
    ["set-calm", function () { var s = met(base(), "twopenny"); s.time.season = 2; s.flags.rearguard = true; return scene(s, "sp1_pir_ra_end"); }, [], null],
    ["set-bombard", function () { var s = norfolk(base()); s.time.season = 2; s.flags.sp1_key_joined = true; return scene(s, "sp1_key_bombard", "norfolk"); }, [], null],
    ["davey-doubts", function () { var s = norfolk(base()); s.time.season = 2; s.flags.sp1_key_joined = true; s.money.purse = 200; PC.officers.joinNamed(s, "davey"); return scene(s, "sp1_key_davey", "norfolk"); }, [], "monkeys"],
    ["key-report", function () { var s = norfolk(base()); s.time.season = 2; s.flags.ocr_key_victory = true; return scene(s, "sp1_key_report", "norfolk"); }, [], "plush armchairs"],
    ["key-report-desk", function () { var s = norfolk(base()); s.time.season = 2; s.flags.ocr_key_victory = true; return scene(s, "sp1_key_report_desk", "norfolk"); }, [], "silver locket"],
    ["key-report-letter", function () { var s = norfolk(base()); s.time.season = 2; return scene(s, "sp1_key_report_2", "norfolk"); }, [], "reprimanded"],
    ["key-report-lost", function () { var s = norfolk(base()); s.time.season = 2; return scene(s, "sp1_key_report_lost_3", "norfolk"); }, [], "every account"],
    ["key-snub", function () { var s = norfolk(base()); s.time.season = 2; s.flags.ocr_key_bolted = true; return scene(s, "sp1_key_snub", "norfolk"); }, [], "flee the battle"],
    ["officer-sacrifice", function () { var s = base(), o = s.officers[0]; s.location.popup = { title: o.first + " " + (o.last || "") + " is dead", text: PC.officers.sacrificeLine(o) + "\n\n" + PC.officers.deathScene(s, o), chips: [{ icon: "wound", text: o.first + " took the blow meant for you", ink: "bad" }] }; return s; }, [], "killing blow"],
    ["set-wharf", function () { var s = norfolk(base()); s.time.season = 2; return scene(s, "sp1_key_wharf", "norfolk"); }, [], null],
    ["set-camp", function () { var s = norfolk(base()); s.time.season = 2; s.flags.sp1_key_joined = true; return scene(s, "sp1_key_rum", "norfolk"); }, [], null],
    ["set-landing", function () { var s = norfolk(base()); s.time.season = 2; s.flags.sp1_key_joined = true; return scene(s, "sp1_key_tide_end", "norfolk"); }, [], null],
    ["hurricane-popup", function () { var s = base(); s.time.season = 2; s.flags.sp1_started = true; return s; }, ['[data-act="endseason"]', '[data-act="confirmok"]'], "begins"],
    ["shipless", function () { var s = base(); s.ship.lost = true; s.shipless = { why: "lost" }; s.current = { screen: "shipless" }; return s; }, [], "Without a Ship"],
    ["marooned", function () { var s = base(); PC.prison.maroon ? PC.prison.maroon(s) : null; return s; }, [], null],
    ["hurricane", function () { var s = base(); s.time.season = 2; s.flags.devForceEvent = "ve_w02_hurricane"; PC.world.sail(s, "norfolk"); return s; }, [], "She’s a hurricane"],
    ["hurricane-breaking", function () { return hurricane([0, 0], 1); }, [], "minutes, not hours"],
    ["hurricane-plank", function () { return hurricane([0, 0, 1], 2); }, [], "shattered plank"],
    ["hurricane-wrecked", function () { return hurricane([1, 0], 2); }, [], "against the shoals"],
    ["hurricane-ashore", function () { var s = hurricane([1, 0], 2); PC.voyageEvents.next(s); return s; }, [], "You’re alive"],
    ["voyage-event", function () { var s = base(); s.flags.devForceEvent = "ve_w01_noreaster"; PC.world.sail(s, "norfolk"); return s; }, [], "Nor’easter"],

    ["minor-omen", function () { return event("ve_c16"); }, [], "death coming"],
    ["minor-fight", function () { return event("ve_w09"); }, ['[data-act="evchoose"]'], "burning sail"],
    ["minor-articles", function () { return event("ve_c03"); }, ['[data-act="evchoose"]:has-text("Pick up a pen")'], "Which one"],
    ["minor-lashes", function () { var s = event("ve_c02"); s.articles.terms.discipline = "lenient"; return s; }, ['[data-act="evchoose"]:has-text("Twelve lashes")'], "Break the Articles"],
    ["minor-prize", function () { return event("ve_t06"); }, ['[data-act="evchoose"]:has-text("let her sink")'], "Lost the"],
    ["minor-rob", function () { return event("ve_s11"); }, ['[data-act="evchoose"]:has-text("Rob her")'], "good barrels"],
    ["minor-ransom", function () { var s = event("ve_d04"); s.world.arrivals = [{ line: "The captain’s employers pay for him.", purse: 0, pot: 200 }]; PC.voyageEvents.choose(s, 3); PC.voyageEvents.next(s); return s; }, [], "Where does the 200 gold go"],

    ["fight-hunter-card", function () { return event("ve_s02", function (s) { s.world.devOutlook = { stamp: PC.state.stamp(s), north: "Foul", south: "Foul" }; }); }, [], "storm clouds"],
    ["fight-false-colors", function () { return eventFight("ve_s10", 1, 1); }, [], "Close"],
    ["fight-rendezvous", function () { var s = eventFight("ve_f06", 0); s.minigame.pending = null; s.minigame.battle.step = "clash"; return s; }, [], "Fall back"],
    ["fight-rendezvous-won", function () { var s = eventFight("ve_f06", 0); winAndSettle(s); winAndSettle(s); return s; }, [], "Confiscate"],
    ["fight-rendezvous-settle", function () { var s = eventFight("ve_f06", 0); winAndSettle(s); winAndSettle(s); PC.voyageEvents.choose(s, 0); return s; }, [], "Crated muskets"],
    ["fight-treasure-warning", function () { return event("ve_s21"); }, ['[data-act="evchoose"]:has-text("Full sails")'], "Attack the treasure fleet"],
    ["fight-treasure-between", function () { var s = event("ve_s21"); PC.voyageEvents.choose(s, 0); winAndSettle(s); return s; }, [], "Press on"],
    ["fight-let-her-pass", function () { var V = PC.data.voyageEvents, a = V.SLOT_CHANCE, b = V.ENCOUNTER_CHANCE, c = V.STORM; V.SLOT_CHANCE = V.ENCOUNTER_CHANCE = 1; V.STORM = { Fair: 0, Unsettled: 0, Foul: 0, hurricaneFloor: 0, perExtraAp: 0 }; var s = base(); s.meters.heat.avalon = 0; PC.world.sail(s, "norfolk"); V.SLOT_CHANCE = a; V.ENCOUNTER_CHANCE = b; V.STORM = c; s.voyage.cur.first = null; return s; }, ['[data-act="evpass"]'], "You let her go"],

    ["major-stragglers", function () { return event("ve_s15"); }, ['[data-act="evchoose"]:has-text("Board her")'], "four men"],
    ["major-yacht", function () { return event("ve_s18"); }, [], "turn up"],
    ["major-yacht-settle", function () { return event("ve_s18"); }, ['[data-act="evchoose"]:has-text("paranoid")'], "Her cargo"],
    ["major-thief", function () { return event("ve_c06", function (s) { s.captain.items = ["Buccaneer's Cutlass"]; s.captain.equip = {}; }); }, [], "Cutlass"],
    ["major-coat", function () { return event("ve_c17", function (s) { s.flags.newClothes = "Gentleman's Coat"; }); }, [], "pompous ass"],
    ["major-empty-ship", function () { return event("ve_d05"); }, ['[data-act="evchoose"]:has-text("survivors")'], "rats"],
    ["major-captive", function () { return captive(); }, ['[data-act="evchoose"]:has-text("food")'], "hardtack"],
    ["major-captive-night", function () { var s = captive(); PC.voyageEvents.choose(s, 4); PC.voyageEvents.choose(s, 1); PC.voyageEvents.next(s); var g = s.minigame; while (PC.hunt.currentPrize(s, g)) PC.hunt.settlePrize(s, g, { hull: "release", crew: "release", captives: "free" }); PC.hunt.carryOn(s, g); return s; }, ['[data-act="evchoose"]:has-text("scream")'], "never mind"],

    ["hunt-scout", function () { return weather("Fair", { kind: "ship", flag: "Avalon", cls: "Barque" }); }, [], "No letter"],
    ["hunt-convoy", function () { return weather("Fair", { kind: "convoy" }); }, [], "in convoy"],
    ["hunt-escort", function () { return weather("Fair", { kind: "escort", flag: "Avalon" }); }, [], "her escort"],
    ["hunt-fog", function () { return weather("Fog"); }, [], "Nation unknown"],
    ["hunt-bounty", function () { var s = weather("Fair"); s.minigame.sighting.ships[0].wanted = true; return s; }, [], "Wanted"],
    ["hunt-empty", function () { var s = weather("Fair"); s.minigame.phase = "empty"; s.minigame.sighting = null; return s; }, [], "Keep searching"],
    ["hunt-end-sheet", function () { return weather("Fair"); }, ['[data-act="huntsheet"]'], "Stay on the hunt"],
    ["hunt-fold", function () { return weather("Fair"); }, [".sfold > summary"], "Guns"],
    ["hunt-hunter", function () { return hunt(base(), { kind: "hunter", flag: "Avalon" }); }, [], null],
    ["hunt-fair", function () { return weather("Fair"); }, [], "Fair"],
    ["hunt-calm", function () { return weather("Calm"); }, [], "Calm"],
    ["hunt-rough", function () { return weather("Rough"); }, [], "Rough seas"],
    ["hunt-storm", function () { return weather("Storm"); }, [], "half the damage"],
    // The fleet's orders before a battle (Playtest Pins 0.13, 3-7), and a choice that costs an action (3-21).
    ["battle-orders", function () { var s = weather("Clear"); PC.hunt.devFleetShip(s, "Brig"); s.fleet.forEach(function (f) { f.kind = "fleet"; }); return s; }, ['[data-act="hengage"]'], "Take her"],
    ["scene-apprentices", function () { return scene(norfolk(base()), "nor_appr", "norfolk"); }, [], "1 action"],
    ["battle-storm", function () { return weather("Storm"); }, ['[data-act="hengage"]'], "Storm"],
    ["battle-fair", function () { return weather("Fair"); }, ['[data-act="hengage"]', '[data-act="hb"]:not([disabled])'], null],
    ["land-woods", function () { var s = base(); PC.landgame.begin(s, { dev: true, id: "test", side: "pirate", plan: "feigned", prep: "guns", readWeather: "partial" }); PC.landgame.deploy(s); return s; }, [], null],
    ["sea-range-far", function () { return fight(step("position", "far"), { want: "far" }); }, [], "Pick your range"],
    ["sea-range-close", function () { return fight(step("position", "close", 2)); }, [], "Stay on her"],
    ["sea-shot-far", function () { return fight(step("position", "far"), { want: "far", seed: "sf" }); }, ['[data-arg="far"]'], "Pick your shot"],
    ["sea-shot-close", function () { return fight(step("position", "far"), { want: "far", seed: "sc" }); }, ['[data-arg="close"]'], "Pick your shot"],
    ["sea-now-far", function () { return fight(step("exchange", "far"), { want: "far", seed: "nf" }); }, ['[data-arg="round"]'], "What now?"],
    ["sea-now-close", function () { return fight(step("exchange", "close"), { seed: "nc" }); }, ['[data-arg="grape"]'], null],
    ["sea-odds", function () { return fight(step("position", "far"), { want: "far" }); }, ['[data-act="toggleodds"]'], "Edge"],
    ["sea-storm", function () { return fight(step("exchange", "far"), { want: "far", cond: "Storm" }); }, ['[data-arg="chain"]'], "What now?"],
    ["sea-won", function () { return fight(function (g) { return g.phase === "after" && g.battle.captured.length && g.battle.lastStrike && g.battle.lastStrike.why === "close"; }, { ships: [["Barque", "Trade", "Avalon"]] }); }, [], "Take her"],
    ["sea-fleet", function () { return fight(step("position", "far", 2), { want: "far", fleet: "Sloop", hands: 30, shape: "escort", ships: [["Merchantman", "Trade", "Avalon"], ["Royal Sloop", "War", "Avalon", { escort: true }]] }); }, [], "Thieving Magpie"],
    ["sea-three", function () { return fight(step("position", "far", 1), { want: "far", hands: 30, shape: "convoy", ships: [["Sloop", "Trade", "Avalon"], ["Sloop", "Trade", "Avalon"], ["Sloop", "Trade", "Avalon"]] }); }, [], "Firing on you too"],
    // Playtest Pins 0.15: a line a shot with a fleet, a fleet ship lost, Twopenny's top-up.
    ["sea-fleet-shots", function () { return fight(step("decision", "far", 2), { want: "far", fleet: "Sloop", hands: 30, shape: "escort", ships: ESC }); }, [], "Thieving Magpie →"],
    ["sea-fleet-lost", function () { var s = fight(step("decision", "far", 2), { want: "far", fleet: "Sloop", hands: 30, shape: "escort", ships: ESC }); s.fleet[0].crew = 1; PC.combat._crewLines(s, s.minigame, s.minigame.battle); return s; }, [], "Thieving Magpie Is"],
    ["set-topup", function () { var s = met(base(), "twopenny"); s.time.season = 2; s.flags.rearguard = true; s.crew.count = 2; s.crew.tiers = { Green: 2 }; return scene(s, "sp1_pir_ra_end"); }, [], "climb aboard"],
    ["sea-orders", function () { return fight(step("setup"), { fleet: "Sloop", hands: 30, shape: "escort", ships: ESC }); }, [], "Before you attack"],
    ["sea-orders-pick", function () { return fight(step("setup"), { fleet: "Sloop", hands: 30, shape: "escort", ships: ESC }); }, ['[data-kind="cut"]', '[data-act="hb"][data-fn="setTarget"]'], "Cut them off"],
    ["sea-orders-one", function () { return fight(step("setup"), { fleet: "Sloop", hands: 30, ships: [["Barque", "Trade", "Avalon"]] }); }, [], "When she's beaten?"],
    ["sea-new-order", function () { return fight(step("position", "far", 2), { want: "far", fleet: "Sloop", hands: 30, shape: "escort", ships: ESC }); }, ['[data-act="ordersheet"]'], "Give the order"],
    ["sea-hunters", function () { return fight(step("hunterChoice"), { fleet: "Sloop", hands: 30, hunter: true, ships: HUN }); }, [], "They've seen you"],
    ["sea-hunters-alone", function () { return fight(step("hunterChoice"), { hunter: true, ships: HUN }); }, [], "They've seen you"],
    ["sea-hunters-fog", function () { return fight(step("hunterChoice"), { hunter: true, ships: HUN, cond: "Fog" }); }, [], "Can't tell"],
    ["sea-board", function () { return fight(function (g) { return step("clash")(g) && g.battle.board.clash === 1 && g.battle.board.meBoarding; }, { hands: 30 }); }, [], "Fall back"],
    ["sea-board-next", function () { return fight(function (g) { return step("clash")(g) && g.battle.board.clash === 0 && g.battle.board.meBoarding; }, { hands: 30 }); }, ['[data-arg="demand"]'], null],
    ["sea-sunk", function () { var s = fight(step("exchange", "far"), { want: "far", ships: [["Brig", "Hybrid", "Avalon"]] }), e = s.minigame.battle.enemies[0]; e.hull = 1; s.minigame.battle.exMod = 9; return s; }, ['[data-arg="round"]'], null],
    ["sea-run", function () { return fight(step("position", "far", 2), { want: "far", seed: "rn" }); }, ['[data-arg="far"]', '[data-arg="round"]', '[data-arg="flee"]'], null],
    ["battle-start", function () { return hunt(base()); }, ['[data-act="hengage"]'], "Hatteras"],
    ["battle-later", function () { return hunt(base()); }, ['[data-act="hengage"]', '[data-act="hb"]:not([disabled])', '[data-act="hb"]:not([disabled])', '[data-act="hb"]:not([disabled])'], null],
    ["rearguard", function () { var s = base(); s.time.season = 2; PC.seaScript.start(s, { mode: "1A", dev: true }); return s; }, [], "Rearguard"],
    // Build 0.15, PR 1 (Playtest Pins 0.14): the new pages, Ollie's answer kept to its own page, Twopenny's guns, two ships struck, officers' likes a line each.
    ["wrecks-page", function () { return scene(first(), "ocr_dpw_4b"); }, [], "As you approach the wrecks"],
    ["ollie-answer", function () { return scene(first(), "ocr_dpw_8"); }, ['.pick[data-i="1"]'], "casts his eyes downward"],
    ["rearguard-page-2", function () { return scene(base(), "sp1_pir_ra_ship"); }, [], "unfortunate sloop"],
    ["rearguard-page-3", function () { return scene(base(), "sp1_pir_ra_sea"); }, [], "Range-finding shots"],
    ["rearguard-twopenny", function () {
      for (var k = 0; k < 20; k++) {
        var s = base(); s.world.seed = "tp" + k; s.time.season = 2; var g = PC.seaScript.start(s, { mode: "1A", dev: true });
        for (var i = 0; i < 40 && !g.over; i++) { PC.seaScript.autoStep(s, g); if (g.battle.step === "decision" && !g.pending && !g.script.cards.length && g.log.indexOf(PC.data.seaScript.LINES.tpClean) >= g.log.length - 3) return s; }
      }
      throw new Error("Twopenny never hit her");
    }, [], "the silhouettes of several men"],
    ["rearguard-away", function () {
      var s = base(); s.time.season = 2; var g = PC.seaScript.start(s, { mode: "1A", dev: true });
      for (var k = 0; k < 30; k++) { s = base(); s.world.seed = "aw" + k; s.time.season = 2; s.ship.hull = s.ship.hullMax = 60; g = PC.seaScript.start(s, { mode: "1A", dev: true }); for (var i = 0; i < 90 && g.phase === "battle" && g.script.cards[0] !== "rgBreak"; i++) PC.seaScript.autoStep(s, g); if (g.script.cards[0] === "rgBreak") return s; }
      throw new Error("never got to the signal");
    }, [], "Stay and fight"],
    ["sea-turn", function () { return fight(function (g) { return g.phase === "battle" && g.battle.step === "retarget"; }, { shape: "escort", hands: 60, ships: ESC }); }, [], "still fighting"],
    // Two ships to settle (build 0.15, PR 3; mockups 9a-9f).
    ["prizes-two", function () { return twoPrizes(); }, ['[data-act="hwon"]'], "Both ships are yours"],
    ["prizes-guns", function () { return twoPrizes(); }, ['[data-act="hwon"]', '[data-prow="guns"]:visible, h3:has-text("Her guns")', '[data-step="pk-guns"][data-d="max"]'], "Take max"],
    ["prizes-second", function () { return twoPrizes(); }, ['[data-act="hwon"]', '[data-prow="hull"]:visible, h3:has-text("Her ship")', 'label:has([value="prize"])', '[data-act="hprize"]', '[data-prow="hull"]:visible, h3:has-text("Her ship")'], "prize ship"],
    // What he'd picked on her is still there when he comes back from the other.
    ["prizes-back", function () { return twoPrizes(); }, ['[data-act="hwon"]', '[data-prow="hull"]:visible, h3:has-text("Her ship")', 'label:has([value="prize"])', '.ptab:not(.on)', '.ptab:not(.on)'], "Siren 10, Orkney Lass 8"],
    ["prizes-took", function () { return twoPrizes(); }, ['[data-act="hwon"]', '[data-prow="hull"]:visible, h3:has-text("Her ship")', 'label:has([value="prize"])', '[data-prow="guns"]:visible, h3:has-text("Her guns")', '[data-step="pk-guns"][data-d="max"]', '[data-act="hprize"]', '[data-act="hprize"]'], "What you took"],
    ["sea-won-two", function () { return fight(function (g) { return g.phase === "after" && g.battle.captured.length > 1; }, { shape: "convoy", hands: 30, ships: [["Barque", "Trade", "Avalon", { name: "Siren" }], ["Barque", "Trade", "Avalon", { name: "Fortuna" }]] }); }, [], "Take them"],
    // A wounded captain leads the charge: the warning, then "Do it anyway".
    ["battle-prize", function () { return afterBattle(0); }, ['[data-act="hwon"]'], null],
    ["prize-crew", function () { return afterBattle(0); }, ['[data-act="hwon"]', '[data-prow="crew"]:visible, h3:has-text("Her crew")'], "Settle the"],
    ["prize-ship", function () { return afterBattle(0); }, ['[data-act="hwon"]', '[data-prow="hull"]:visible, h3:has-text("Her ship")'], "Make her your flagship"],
    ["prize-busy", function () { var s = afterBattle(0), g = s.minigame; PC.hunt.devFleetShip(s, "Brig"); s.fleet[0].kind = "prize"; PC.minigames.view(s); g.after.current.loot.captives = 3; g.after.battleSeen = false; s.crew.tiers = { Green: 60 }; s.crew.count = 60; s.ship.crewMax = 90; return s; }, ['[data-act="hwon"]', '[data-prow="hull"]:visible, h3:has-text("Her ship")'], "captives aboard"],
    ["prize-freddy", function () { var s = afterBattle(0), b = s.minigame.battle; s.minigame.battle.captured.forEach(function (id) { b.enemies.filter(function (e) { return e.id === id; })[0].wanted = Object.keys(PC.data.wantedMan.targets)[0]; }); return s; }, ['[data-act="hwon"]'], "Her captain"],
    ["hunt-between", function () { var s = hunt(base()), g = s.minigame; g.phase = "batchEnd"; g.battle = null; g.tally = { ships: { Barque: 1, Sloop: 2 }, crew: 120, purse: 0, treasure: 6, goods: 41, dead: 2, hurt: 2 }; s.provisions = 5; return s; }, [], "This hunt so far"],
    ["hunt-between-last", function () { var s = hunt(base()), g = s.minigame; g.phase = "batchEnd"; g.battle = null; g.apUsed = 3; s.provisions = 0; s.cargo.goods = {}; return s; }, [], "at most three actions"],
    ["hunt-between-sheet", function () { var s = hunt(base()), g = s.minigame; g.phase = "batchEnd"; g.battle = null; return s; }, ['[data-act="huntsheet"]'], "Go back"],
    ["battle-prize-settle", function () { return afterBattle(0); }, ['[data-act="hwon"]', '[data-act="hprize"]'], null],
    // Few hands: what joins opens her hull's choices, or he leaves his own ship (Playtest Pins 0.13).
    ["battle-prize-short", function () { var s = afterBattle(0); s.crew.tiers = { Green: 3 }; s.crew.count = 3; s.minigame.after.current && (s.minigame.after.current.volunteers = 8); return s; }, ['[data-act="hwon"]', '[data-act="hrepair"], [data-act="hprize"], input[value="recruit"]'], null],
    ["adrift", function () { var s = base(); at(s, "hatteras"); s.crew.tiers = { Green: 2 }; s.crew.count = 2; return s; }, [], "Drift, and wait for a sail"],
    ["adrift-sail", function () { var s = base(); at(s, "hatteras"); s.crew.tiers = { Green: 2 }; s.crew.count = 2; return s; }, ['[data-act="jstrand"]'], "ask for a tow"],
    ["docks-share", function () { var s = base(); at(s, "ocracoke"); s.crew.tiers = { Green: 2 }; s.crew.count = 2; s.money.crew = 0; s.money.purse = 0; return s; }, [go("docks"), counter("hands")], "Offer them a share"],
    ["fleet-quartermaster", function () { var s = base(); PC.hunt.devFleetShip(s, "Brig"); s.fleet[0].kind = "prize"; s.fleet[0].officer = null; s.officers.forEach(function (o) { o.aboard = "flagship"; }); s.officers = s.officers.slice(0, 1); s.officers[0].quartermaster = true; return s; }, [menu("ship"), tab("fleet"), '[data-k^="captain:"]'], "Who captains her"],
    ["battle-wounded-charge", function () {
      for (var k = 0; k < 40; k++) {
        var s = base(); s.world.seed = "charge" + k; s.crew.tiers = { Seasoned: 30 }; s.crew.count = 30; hunt(s);
        var g = s.minigame, B = function (f, a) { PC.hunt.battle(s, g, f, a); };
        if (g.phase !== "scout") continue;
        PC.hunt.engage(s, g);
        for (var i = 0; i < 60 && g.phase === "battle" && g.battle.step !== "clash"; i++) {
          if (g.pending) { PC.minigames.settle(s); continue; }
          var st = g.battle.step;
          if (st === "setup") B("engage"); else if (st === "chase") B("doChase"); else if (st === "position") B("doPosition", "close");
          else if (st === "exchange") B("doExchange", "round"); else if (st === "decision") B("decide", g.battle.range === "close" ? "board" : "fire"); else if (st === "grapple") B("doGrapple"); else if (st === "repel") B("doRepel");
          else if (st === "grenade") B("grenade", false); else if (st === "press") B("press", false); else break;
        }
        if (g.phase === "battle" && g.battle.step === "clash") { s.captain.tags.push("Wounded"); return s; }
      }
      throw new Error("no boarding fight found");
    }, ['[data-act="hb"][data-warn]', '[data-act="confirmok"]'], null],
    ["rearguard-killed", function () {
      var s = base(); s.time.season = 2; var g = PC.seaScript.start(s, { mode: "1A" });
      g.script.cards = []; g.gameOver = { how: "died", line: "battle" }; g.battle.step = "over"; PC.seaScript.tick(s, g); g.phase = "scripted"; g.over = true; return s;
    }, [], "Killed in Battle"],
    ["short-ship-in-port", function () { return shortBrig(); }, [], "needs 10 more hands"],
    ["short-ship-leaving", function () { return shortBrig(); }, ['[data-act="hunt"]'], "Sell her and sail"],
    ["short-ship-leaves", function () { return shortBrig(); }, ['[data-act="hunt"]', '[data-act="confirmok"]'], "At sea"],
    ["short-ship-at-sea", function () { var s = shortBrig(); at(s, "hatteras"); return s; }, [], "Let her go"],
    ["ocracoke-volunteers", function () {
      var s = base(); s.time.season = 2; s.flags.sp1_started = true; PC.ocrAfter.settle(s, "pirate", "pirate_win"); at(s, "ocracoke");
      s.crew.count = 2; s.crew.tiers = { Green: 2 }; return s;
    }, [], "New Hands"],
    ["land-muster", function () { var s = base(); PC.landgame.begin(s, { dev: true, id: "test", side: "pirate", plan: "hold", prep: "guns", readWeather: "partial" }); return s; }, [], null],
    ["land-fight", function () { var s = base(); s.crew.count = 28; s.crew.tiers = { Green: 28 }; PC.landgame.begin(s, { dev: true, id: "test", side: "pirate", plan: "hold", prep: "guns", readWeather: "partial" }); PC.landgame.deploy(s); return s; }, ['[data-a="start"]'], null],
    ["land-battle", function () { var s = base(); PC.landgame.begin(s, { dev: true, id: "test", side: "pirate", plan: "hold", prep: "guns", readWeather: "partial" }); PC.landgame.deploy(s); return s; }, [], null],

    ["dive", function () { var s = base(); s.location.place = "graveyard"; PC.salvage.startGraveyardDive(s, PC.salvage.wrecksOnOffer(s, "ocracoke")[1].id, false); return s; }, [], "Breath"],
    ["recovery", function () { var s = base(); s.current = { screen: "minigame" }; s.minigame = null; return s; }, [], "The Tavern"],
    ["dive-working", function () { var s = base(); s.location.place = "graveyard"; PC.salvage.startGraveyardDive(s, PC.salvage.wrecksOnOffer(s, "ocracoke")[0].id, false); return s; }, ['[data-act="divezone"][data-zone="hold"]', '[data-act="mgdive"][data-op="scout"]'], "You make out"],
    ["dive-brig", function () { var s = base(); s.location.place = "graveyard"; PC.salvage.startGraveyardDive(s, PC.salvage.wrecksOnOffer(s, "ocracoke")[1].id, false); s.minigame.wreck.type = "brig"; s.minigame.breath = 2; return s; }, ['[data-act="divezone"]'], "Grab"],
    ["dive-frigate", function () { var s = base(); s.location.place = "graveyard"; PC.salvage.startGraveyardDive(s, PC.salvage.wrecksOnOffer(s, "ocracoke")[1].id, false); s.minigame.wreck.type = "frigate"; return s; }, [], "Breath"],
    ["drinking-late", function () { var s = base(); s.location.place = "tavern"; PC.drinking.start(s); var g = s.minigame; g.wits = 2; g.round = 5; g.poured = 4; g.opp.tolerance = 1; return s; }, ['[data-act="drinkspot"][data-spot="hands"]'], "Mock him"],
    ["drinking-wobbling", function () { var s = base(); s.location.place = "tavern"; PC.drinking.start(s); var g = s.minigame; g.wits = 4; g.round = 3; g.poured = 2; g.opp.tolMax = 6; g.opp.tolerance = 3; return s; }, ['[data-act="drinkspot"][data-spot="strong"]'], "strong stuff"],
    ["liars-dice-bid", function () { var s = base(); s.location.place = "tavern"; PC.liarsdice.start(s); PC.liarsdice.newGame(s, 25); return s; }, ['[data-act="mgbid"]'], null],
    ["liars-dice-shown", function () { var s = base(); s.location.place = "tavern"; PC.liarsdice.start(s); PC.liarsdice.newGame(s, 25); PC.liarsdice.bid(s, 1, 2); if (!s.minigame.round.revealed) PC.liarsdice.callLiar(s); return s; }, [], null],
    ["drinking", function () { var s = base(); s.location.place = "tavern"; PC.drinking.start(s); return s; }, [], "Wits"],
    ["liars-dice", function () { var s = base(); s.location.place = "tavern"; PC.liarsdice.start(s); return s; }, [], null],

    // Playtest Pins 0.15: how he spent the Winter, the storm's named checks, coming up early from a dive, selling a ship by name.
    ["winter-how", function () { var s = base(); s.time.season = 3; s.split = { at: "ocracoke", step: "winter", vote: null }; s.splitWinter = "1754-3"; s.current = { screen: "split" }; return s; }, [], "Pick a kind"],
    ["set-storm-breaking", function () { var s = met(base(), "twopenny"); s.time.season = 2; s.flags.rearguard = true; return scene(s, "sp1_pir_storm_breaking"); }, [], "Repair & Refit"],
    ["set-escape-3", function () { var s = met(base(), "twopenny"); s.time.season = 2; return scene(s, "sp1_pir_escape_3"); }, [], "Let me help you"],
    ["dive-surface-ask", function () { var s = base(); s.location.place = "graveyard"; PC.salvage.startGraveyardDive(s, PC.salvage.wrecksOnOffer(s, "ocracoke")[1].id, false); return s; }, ['[data-op="surface"]'], "Surface already?"],
    ["docks-sell-ask", function () { var s = base(); PC.hunt.devFleetShip(s, "Brig"); s.fleet[0].name = "Testy Waters"; return s; }, [go("docks"), counter("ships"), '[data-act="sellhull"]'], "Sell the Testy Waters?"],
    ["fleet-rename", function () { var s = base(); PC.hunt.devFleetShip(s, "Brig"); return s; }, [menu("ship"), tab("fleet"), '.fbtns [data-k^="rename:"]'], "adds its own"],
    ["winter-tables", function () { var s = base(); s.time.season = 3; s.money.purse = 900; s.location.place = null; PC.liarsdice.start(s, { free: true }); return s; }, [], "25-500 gold"],
    ["fleet-flag", function () { var s = base(); PC.hunt.devFleetShip(s, "Galleon"); return s; }, [menu("ship"), tab("fleet"), '.fbtns [data-k^="flag:"]'], "Hands to make port"],
    ["docks-half-crew", function () { var s = base(); s.ship.crewMin = 20; s.ship.crewMax = 60; return s; }, [], "hands to hunt"],
    ["winter-split", function () { var s = base(); s.time.season = 2; s.ap.left = 0; s.flags.sp1_done = true; PC.world.endSeason(s); return s; }, [], null],
    ["jail", function () { var s = norfolk(base()); PC.devtools.jail(s, "Imprisoned"); return s; }, [], null],
    // Build 0.15, PR 4: the way in from a lost battle, and the plans' escape points and party.
    ["jail-arrive", function () { var s = norfolk(base()); PC.prison.captureAtSea(s, { battle: { enemies: [{ id: "x", flag: "Avalon" }], target: "x" }, charge: "Condemned" }); return s; }, [], "the hatch opens"],
    ["jail-plans", function () { var s = norfolk(base()); PC.devtools.jail(s, "Imprisoned"); s.jail.stage = "serving"; s.jail.sentence = 3; s.jail.cell = { officers: s.officers.map(function (o) { return o.id; }), tiers: { Green: 7, Able: 3 } }; s.jail.points = 1; s.jail.clock = 2; s.jail.plans = { study: true, grease: true }; s.jail.done = { study: true }; s.jail.recruits = { tiers: { Seasoned: 3 }, officers: [] }; return s; }, [], "You've timed the guards' rounds"],
    ["scene-lead", function () { var s = base(); s.officers.forEach(function (o) { o.likes = (o.likes || []).concat(["Glory", "Risk"]); }); return scene(s, "ocr_sandbar"); }, ['.pick:has-text("Pilot her through ")'], "likes glory"],
    ["jail-held", function () { var s = norfolk(base()); s.money.crew = 5000; PC.devtools.jail(s, "Held"); return s; }, [], "and you're out"],
    ["jail-held-broke", function () { var s = norfolk(base()); s.money.crew = 0; s.money.purse = 0; PC.devtools.jail(s, "Held"); return s; }, ['[data-act="jwait"]', '[data-act="jwait"]', '[data-act="jwait"]'], "rises to Imprisoned"],
    ["jail-impounded", function () { return impounded(); }, [], "waiting for you ashore"],
    ["shipless-waiting", function () { var s = impounded(); PC.prison.release(s, { lines: [], chips: [] }); return s; }, [], "impounded"],
    ["shipless-waiting-choices", function () { var s = impounded(); PC.prison.release(s, { lines: [], chips: [] }); s.location.popup = null; return s; }, [], "waiting for you on the docks"],
    ["norfolk-impounded", function () { var s = impounded(); PC.prison.release(s, { lines: [], chips: [] }); s.money.purse = 9000; PC.prison.shiplessChoose(s, "buy"); s.location.popup = null; return s; }, [go("docks"), counter("ships")], "Held by the Admiralty"],
    ["mutiny", function () { var s = base(); PC.mutiny.devFire(s); return s; }, [], "Mutiny"],
    ["end", function () { var s = base(); PC.summary.end(s, "stopped"); return s; }, [], null],

    ["menu-main", base, [menu("menu")], "Save file"],
    ["menu-journal", base, [menu("journal")], "Journal"],
    ["menu-journal-notes", base, [menu("journal"), '.rib[data-tab="notes"]'], "Your officers"],
    ["menu-rumors", base, [menu("rumors")], "Rumors"],
    ["menu-captain", base, [menu("captain")], "Captain"],
    ["menu-captain-skills", base, [menu("captain"), ctab("skills")], "Marksmanship"],
    ["menu-captain-traits", base, [menu("captain"), ctab("traits")], "Tags"],
    ["menu-captain-items", base, [menu("captain"), ctab("items")], "Inventory"],
    ["menu-captain-holdings", base, [menu("captain"), ctab("holdings")], "Holdings"],
    ["menu-captain-officers", base, [menu("captain"), ctab("officers")], "Davey"],
    ["menu-captain-norfolk", function () { return norfolk(base()); }, [menu("captain")], "Standing"],
    ["menu-ship-unsigned", function () { var s = base(); s.articles = null; return s; }, [menu("ship")], "Sign the Articles"],
    ["menu-captain-moves", base, [menu("captain"), '[data-k="moves"]'], "cools every season"],
    ["menu-captain-allies", base, [menu("captain"), '[data-k="allies"]'], "keep a grudge"],
    ["menu-ship-give", base, [menu("ship"), tab("crew"), '[data-k="give"]'], "gold a head"],
    ["menu-ship-overboard", base, [menu("ship"), tab("cargo"), '[data-k="jet:treasure:0"]'], "overboard"],
    ["menu-ship-rename", base, [menu("ship"), tab("cargo"), '[data-k="rename:flagship"]'], "adds its own"],
    ["menu-ship-moving", function () { var s = base(); PC.hunt.devFleetShip(s, "Brig"); s.crew.count = 26; s.crew.tiers = { Green: 26 }; s.fleet[s.fleet.length - 1].guns = 14; return s; }, [menu("ship"), tab("fleet"), '.mvrow [aria-label="Send one to her"]', '.mvrow + .mvrow [aria-label="Send one to her"]'], "Move 1 hand and 1 gun"],
    ["menu-journal-two", function () { var s = base(); s.flags.a_wanted_man_assigned = true; return s; }, [menu("journal")], "A Wanted Man"],
    ["rich-captain", rich, [menu("captain")], "Honored"],
    ["rich-holdings", rich, [menu("captain"), ctab("holdings")], "Ocracoke"],
    ["rich-crew", rich, [menu("ship")], "Tidewater"],
    ["rich-cabin", rich, [menu("ship"), tab("cabin")], "Display spots"],
    ["rich-fleet", rich, [menu("ship"), tab("fleet")], "frigate"],
    ["menu-officer", base, [menu("ship"), tab("crew"), '[data-act="openmenu"][data-menu^="officer:"]'], null],
    ["menu-ship-articles", base, [menu("ship"), tab("articles")], "Quarter"],
    ["menu-ship-crew", base, [menu("ship"), tab("crew")], "Morale"],
    ["menu-ship-fleet", function () { var s = base(); PC.hunt.devFleetShip(s, "Brig"); s.crew.count = 26; s.crew.tiers = { Green: 26 }; return s; }, [menu("ship"), tab("fleet")], "flagship"],
    ["menu-ship-cargo", base, [menu("ship"), tab("cargo")], "Hold"],
    ["menu-ship-cabin", base, [menu("ship"), tab("cabin")], "Cabin"],
  ];
  // The Developer panel at every node (Playtest 2's pin 2-45: it broke at sea).
  Object.keys(PC.data.nodes).forEach(function (id) {
    L.push(["dev-" + id, function () { return id === "norfolk" ? norfolk(base()) : at(base(), id); }, [menu("menu"), menu("dev")], "Developer"]);
  });
  // The creator's steps, from a filled-in draft.
  PC.creator.STEPS.forEach(function (st, i) { L.push(["creator-" + (i + 1) + "-" + st.id, { creator: i }, [], null]); });
  L.push(["prologue-closing", { creator: 9 }, ['[data-act="begin"]'], "you realize you"], ["prologue-closing-sail", { creator: 9 }, ['[data-act="begin"]', "#pstage", "#pstage", "#pstage", "#pstage"], "leave what"]);
  // The same steps with something open, or something still to pick.
  L.push(["creator-origin-new", { creator: 2, edit: function (d) { d.homeCity = d.profession = d.freePoint = d.loss = null; } }, ['[data-prof="Sailor"]'], "Still to pick: a home city, your old trade's skill"],
    ["creator-skills-open", { creator: 4, edit: function (d) { d.training = {}; } }, ['[data-w="stat"][data-k="Daring"]'], "points left"],
    ["creator-no-flaw", { creator: 5, edit: function (d) { d.flaw = null; } }, [], "Still to pick: a flaw"],
    ["creator-flaws", { creator: 5, edit: function (d) { d.flaw = null; } }, ['[data-act="crtab"][data-i="1"]'], "Easily Flattered"],
    ["creator-ailments", { creator: 6, edit: function (d) { d.age = 38; } }, ['[data-act="crtab"][data-i="1"]'], "2 more tags and 2 old ailments"],
    ["creator-mentor-open", { creator: 7, edit: function (d) { d.mentor.type = d.mentor.voice = d.mentor.secondary = null; } }, ['[data-value="Cooper"]'], "Likes Revelry"],
    ["creator-mentor-faces", { creator: 7 }, ['[data-act="crfaces"]'], "Keep this face"],
    ["creator-unfinished", { creator: 9, edit: function (d) { d.first = d.last = ""; d.flaw = null; } }, [], "Still to do"]);

  // A finished captain for the creator, the same every time.
  globalThis.screenDraft = function (name) {
    var kind = L.filter(function (x) { return x[0] === name; })[0][1], step = kind.creator;
    var d = PC.creator.randomDraft("screens");
    d.shown = { captain: [], mentor: [], ship: [] };
    d.first = "Anna"; d.last = "Reyes"; d.shipName = "Sea Glass";
    if (kind.edit) kind.edit(d);
    return JSON.stringify({ draft: d, step: step });
  };
  globalThis.SCREENS = L;
  globalThis.screenSave = function (name) {
    var e = L.filter(function (x) { return x[0] === name; })[0];
    return typeof e[1] === "function" ? PC.state.serialize(e[1]()) : null;
  };
})();
