/* Pirate Chronicle — one ship against another, many times over (build 0.14,
 * PR 3A; the table in Sea Combat Simulations, December 29).
 *
 *   node tools/matchup_sim.js [fights a captain] [--plan rush|soften|round] [--ship Sloop|Brig]
 *        [--only text] [--captain Name] [--weather Fair|Rough|Fog|Storm|Calm] [--fleet Sloop --hands 20 --order with|take|cut]
 *        [--gunner] [--dread 80]
 *
 * The eight playtest captains fight each opponent in an ordinary sloop (30
 * Green hands) or a brig (60 Able). Won is taken or sunk; the rest got away
 * or he ran. --gunner gives him a level 3 gun deck and a Gunner. The
 * author's own simulator was a separate file; this one is a rebuild on the
 * game's real rules, so compare directions, not decimals.
 */
"use strict";
var path = require("path"), fs = require("fs"), root = path.join(__dirname, "..");
var lists = fs.readFileSync(path.join(root, "tests/run_tests.js"), "utf8").match(/\[\s*\n\s*"js\/rng\.js"[\s\S]*?\]\.forEach/)[0];
lists.match(/"[^"]+\.js"/g).forEach(function (f) { require(path.join(root, f.slice(1, -1))); });
var PC = globalThis.PC, CAPTAIN = require("./sea_captain.js"), C8 = require("./captains.js");
var argv = process.argv.slice(2), N = Number(argv[0]) || 60;
function arg(n, d) { var i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; }
var PLAN = arg("--plan", "soften"), SHIP = arg("--ship", "Sloop"), ONLY = arg("--only", ""), WHO = arg("--captain", ""), WX = arg("--weather", "Fair");
var FLEET = arg("--fleet", null), HANDS = Number(arg("--hands", 20)), ORDER = arg("--order", null), GUNNER = argv.indexOf("--gunner") >= 0;

var mk = function (s, r, cls, role, flag, x) { return PC.huntGen.makeShip(s, Object.assign({ cls: cls, role: role, flag: flag }, x || {}), r); };
var hunter = function (cls, flag) { return function (s, r) { var h = PC.data.hunt.HUNTERS[flag || "Avalon"]; return mk(s, r, cls, "War", flag || "Avalon", { full: true, hunter: true, rating: h.rating, gunnery: h.gunnery, resolve: 5 }); }; };
var one = function (f) { return function (s, r) { return { ships: [f(s, r)], shape: "single" }; }; };
var OPP = [
  ["Merchant barque", one(function (s, r) { return mk(s, r, "Barque", "Trade", "Frisia"); })],
  ["Merchantman", one(function (s, r) { return mk(s, r, "Merchantman", "Trade", "Frisia"); })],
  ["West Indiaman", one(function (s, r) { return mk(s, r, "West Indiaman", "Trade", "Frisia"); })],
  ["Brigantine, armed trader", one(function (s, r) { return mk(s, r, "Brigantine", "Hybrid", "Frisia"); })],
  ["Brig, armed trader", one(function (s, r) { return mk(s, r, "Brig", "Hybrid", "Frisia"); })],
  ["Pirate sloop", one(function (s, r) { return mk(s, r, "Sloop", "Raider", "Pirate"); })],
  ["Pirate schooner", one(function (s, r) { return mk(s, r, "Schooner", "Raider", "Pirate"); })],
  ["Navy royal sloop", one(function (s, r) { return mk(s, r, "Royal Sloop", "War", "Avalon"); })],
  ["Navy frigate", one(function (s, r) { return mk(s, r, "Frigate", "War", "Avalon"); })],
  ["Hunter, royal sloop", one(hunter("Royal Sloop")), true],
  ["Hunter, brig", one(hunter("Brig")), true],
  ["Hunter, frigate", one(hunter("Frigate")), true],
  ["Two hunters, royal sloops", function (s, r) { return { ships: [hunter("Royal Sloop")(s, r), hunter("Royal Sloop")(s, r)], shape: "single", hunter: true }; }, true],
  ["Two hunters, Sicilian brigs", function (s, r) { return { ships: [hunter("Brig", "Sicily")(s, r), hunter("Brig", "Sicily")(s, r)], shape: "single", hunter: true }; }, true],
  ["Escorted merchantman", function (s, r) { var e = mk(s, r, "Royal Sloop", "War", "Frisia", { shape: "escort" }); e.escort = true; return { ships: [mk(s, r, "Merchantman", "Trade", "Frisia", { shape: "escort" }), e], shape: "escort" }; }],
  ["Deadly Delight", function (s, r) { s.flags.a_wanted_man_assigned = true; return PC.wanted.ship(s, r); }],
];

function captain(cp, seed) {
  var s = PC.state.newGame(PC.creator.build(C8.draftFor(cp)), { seed: seed });
  s.current = { screen: "node" }; s.location.place = null;
  PC.devtools.skipQuests(s);
  var c = PC.data.hunt.CLASSES[SHIP], sh = s.ship, want = SHIP === "Sloop" ? 30 : c.crewMax, tier = SHIP === "Sloop" ? "Green" : "Able";
  sh.type = SHIP; sh.hull = sh.hullMax = c.hull; sh.guns = sh.gunsMax = c.guns; sh.size = c.size; sh.speed = c.speed;
  sh.handling = c.handling; sh.crewMax = c.crewMax; sh.crewMin = c.crewMin; sh.rigging = "sound";
  if (want > s.crew.count) PC.crew.addHands(s, tier, want - s.crew.count);
  s.crew.morale = 55; s.meters.dread = Number(arg("--dread", s.meters.dread)); s.provisions = 20; s.ap.left = 7; s.time.year = 1755;
  s.articles = { terms: PC.articles.defaults(), greed: 0, signed: { year: 1754, season: 0 } };
  if (GUNNER) { sh.upgrades.guns = 3; s.officers.push({ id: "gunner", first: "Gun", last: "Ner", type: "Gunner", level: 1, aboard: "flagship", rung: 0, traits: [] }); }
  if (FLEET) {
    var f = PC.data.hunt.CLASSES[FLEET];
    s.fleet.push({ id: "consort", kind: "fleet", cls: FLEET, name: "Consort", role: f.role, size: f.size, hull: f.hull, hullMax: f.hull, guns: f.guns, gunsMax: f.guns, crew: HANDS, crewMin: f.crewMin, crewMax: f.crewMax, cargo: f.cargo, speed: f.speed, handling: f.handling, crewTiers: { Able: HANDS }, wounded: 0 });
  }
  return s;
}

var list = C8.CAPTAINS.filter(function (c) { return c.name.toLowerCase().indexOf(WHO.toLowerCase()) >= 0; });
console.log(SHIP + (FLEET ? " with a " + FLEET + " of " + HANDS + " hands" + (ORDER ? " (" + ORDER + ")" : "") : "") + ", plan " + PLAN + ", " + WX + ", " + N + " fights for each of " + list.length + " captains\n");
console.log("| Opponent | Won | Ship lost | Got away or ran | Struck as he closed | Rounds | Hands lost |\n| --- | --- | --- | --- | --- | --- | --- |");
OPP.filter(function (o) { return o[0].toLowerCase().indexOf(ONLY.toLowerCase()) >= 0; }).forEach(function (o) {
  var t = { won: 0, lost: 0, gone: 0, close: 0, rounds: 0, men: 0, n: 0 };
  list.forEach(function (cp) {
    for (var i = 0; i < N; i++) {
      var s = captain(cp, "m" + i), g = { kind: "hunt", key: "m" + i, waters: "north", zone: "north", apUsed: 1, batch: null, phase: "scout", sighting: null, battle: null, after: null,
        prizesTaken: 0, prizeMorale: 0, captives: 0, force: null, home: "ocracoke", condition: WX };
      PC.minigames.start(s, g, "node");
      g.sighting = o[1](s, PC.rng.fromKey([o[0], cp.name, i].join("|")));
      var men = s.crew.count, k = 0;
      if (o[2]) { g.phase = "hunter"; PC.hunt.meetHunter(s, g); } else PC.hunt.engage(s, g);
      if (FLEET && ORDER && PC.combat.order) PC.combat.order(s, g, "consort", ORDER);
      while (g.phase === "battle") {
        if (++k > 500) throw new Error("runaway fight");
        if (g.pending) { PC.minigames.settle(s); PC.hunt.checkBattleOver(s, g); continue; }
        CAPTAIN.step(PC, s, g, PC.combat.view(s, g), { plan: PLAN, fight: -9, board: Number(arg("--board", 0.6)), hull: Number(arg("--hull", 0.4)), men: 0.4 });
      }
      var b = g.battle; t.n++; t.rounds += b.round; t.men += men - s.crew.count;
      if (g.gameOver) t.lost++;
      else if (b.enemies.every(function (e) { return /^(struck|captured|sunk)$/.test(e.out); })) t.won++;
      else t.gone++;
      if (b.enemies.some(function (e) { return e.closeRolled && e.out === "struck"; }) && b.lastStrike && b.lastStrike.why === "close" && b.lastStrike.outcome === "clean") t.close++;
    }
  });
  var pc = function (x) { return Math.round(100 * x / t.n) + "%"; };
  console.log("| " + [o[0], pc(t.won), pc(t.lost), pc(t.gone), pc(t.close), (t.rounds / t.n).toFixed(1), (t.men / t.n).toFixed(1)].join(" | ") + " |");
});
