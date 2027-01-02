/* Pirate Chronicle — the battles voyage events start (build 0.17, PR 5), played
 * automatically through the events themselves.
 *
 *   node tools/event_fights.js [fights a captain] [--only text]
 *
 * The eight playtest captains (tools/captains.js), each in three ships: a sloop
 * with 30 Green hands, a brig with 60 Able, and a frigate with 110 Able and
 * a brig in company, and a 3rd rate with 450 Seasoned and a frigate. Won means every
 * battle of the event; "battles won" is how far a chain got. Directions, not decimals: the simulated captain plays simply.
 */
"use strict";
var path = require("path"), fs = require("fs"), root = path.join(__dirname, "..");
var lists = fs.readFileSync(path.join(root, "tests/run_tests.js"), "utf8").match(/\[\s*\n\s*"js\/rng\.js"[\s\S]*?\]\.forEach/)[0];
lists.match(/"[^"]+\.js"/g).forEach(function (f) { require(path.join(root, f.slice(1, -1))); });
var PC = globalThis.PC, CAPTAIN = require("./sea_captain.js"), C8 = require("./captains.js");
var argv = process.argv.slice(2), N = Number(argv[0]) || 40, oi = argv.indexOf("--only"), ONLY = oi >= 0 ? argv[oi + 1].toLowerCase() : "";
var SHIPS = [["Sloop", 30, "Green"], ["Brig", 60, "Able"], ["Frigate", 110, "Able", "Brig"], ["3rd Rate", 450, "Seasoned", "Frigate"]];
var FIGHTS = [
  ["Navy Ship Bears Down", "ve_s03", 3, "result"], ["Wolf Pack, one sloop", "ve_s09", 0, "partial"], ["Wolf Pack, two", "ve_s09", 0, "setback"],
  ["False Colors, ready for her", "ve_s10", 0, "partial"], ["False Colors, she fires first", "ve_s10", 0, "setback"], ["False Colors, she's Shaken", "ve_s10", 1, "clean"],
  ["The Rendezvous", "ve_f06", 0, "result"], ["The French Treasure Fleet", "ve_s21", 0, "result"],
];
function captain(cp, seed, S) {
  var s = PC.state.newGame(PC.creator.build(C8.draftFor(cp)), { seed: seed });
  s.current = { screen: "node" }; s.location.place = null; PC.devtools.skipQuests(s);
  var c = PC.data.hunt.CLASSES[S[0]], sh = s.ship;
  sh.type = S[0]; sh.hull = sh.hullMax = c.hull; sh.guns = sh.gunsMax = c.guns; sh.size = c.size; sh.speed = c.speed; sh.cargo = c.cargo;
  sh.handling = c.handling; sh.crewMax = c.crewMax; sh.crewMin = c.crewMin; sh.rigging = "sound";
  if (S[1] > s.crew.count) PC.crew.addHands(s, S[2], S[1] - s.crew.count);
  s.crew.morale = 55; s.provisions = 20; s.ap.left = 7; s.time.year = 1755; s.fleet = [];
  s.articles = { terms: PC.articles.defaults(), greed: 0, signed: { year: 1754, season: 0 } };
  if (S[3]) { var f = PC.data.hunt.CLASSES[S[3]]; s.fleet.push({ id: "consort", kind: "fleet", cls: S[3], name: "Consort", role: f.role, size: f.size, hull: f.hull, hullMax: f.hull, guns: f.guns, gunsMax: f.guns, crew: Math.round(f.crewMax * 0.8), crewMin: f.crewMin, crewMax: f.crewMax, cargo: f.cargo, speed: f.speed, handling: f.handling, crewTiers: { Able: Math.round(f.crewMax * 0.8) }, wounded: 0 }); }
  return s;
}
function forced(o, fn) { var real = PC.checks.resolve; PC.checks.resolve = function (st, c, k, x) { return { assessment: PC.checks.assess(st, c, x), dice: [1, 1], total: 0, outcome: o, key: k }; }; try { return fn(); } finally { PC.checks.resolve = real; } }
console.log(N + " fights for each of 8 captains\n\n| Battle | His ship | Won | Ship lost | Ran or thrown back | Hands lost | Gold of treasure and goods taken |\n| --- | --- | --- | --- | --- | --- | --- |");
FIGHTS.filter(function (x) { return x[0].toLowerCase().indexOf(ONLY) >= 0; }).forEach(function (F) {
  SHIPS.forEach(function (S) {
    var t = { n: 0, won: 0, lost: 0, gone: 0, men: 0, worth: 0, links: {} };
    C8.CAPTAINS.forEach(function (cp) {
      for (var i = 0; i < N; i++) {
        var s = captain(cp, "ev" + i, S), V = PC.data.voyageEvents, keep = V.SLOT_CHANCE, links = 0, k = 0, ran = false; PC.voyageEvents.off = false;
        V.SLOT_CHANCE = 0; s.flags.devForceEvent = F[1];
        var men = s.crew.count, gold = s.money.crew;
        PC.world.sail(s, "norfolk"); if (/^ve_s09|^ve_s21/.test(F[1])) s.voyage.zone = s.voyage.waters = "south";
        forced(F[3], function () { PC.voyageEvents.choose(s, F[2]); });
        if (s.voyage.cur) PC.voyageEvents.next(s);
        var g, over = null;
        while (!over) {
          if (++k > 2000) throw new Error("runaway: " + F[0] + " " + s.current.screen);
          g = s.minigame;
          if (!g) { // between battles, or done
            if (!s.voyage || !s.voyage.cur) { over = "done"; break; }
            var c = s.voyage.cur;
            if (c.phase === "result") { ran = true; PC.voyageEvents.next(s); continue; }
            PC.voyageEvents.choose(s, 0); if (s.voyage && s.voyage.cur && s.voyage.cur.phase === "result") PC.voyageEvents.next(s);
            continue;
          }
          if (g.gameOver) { over = "lost"; break; }
          if (g.pending) { PC.minigames.settle(s); PC.hunt.checkBattleOver(s, g); continue; }
          if (g.phase === "battle") { CAPTAIN.step(PC, s, g, PC.combat.view(s, g), { plan: "soften", fight: -9, board: 0.6, hull: 0.4, men: 0.4 }); continue; }
          if (g.phase === "after") {
            var v = PC.minigames.view(s);
            if (v.after && v.after.prize) { var lo = g.after.current.loot; t.worth += lo.treasure * PC.data.economy.TREASURE_UNIT + Object.keys(lo.goods).reduce(function (a, x) { return a + lo.goods[x] * PC.data.goods[x].base; }, 0) || 0; PC.hunt.settlePrize(s, g, { hull: "release", crew: "release", captives: "free" }); continue; }
            if (g.outcome === "won") links++; else ran = true;
            PC.hunt.carryOn(s, g); continue;
          }
          if (g.over) { PC.minigames.leave(s); continue; }
          throw new Error("stuck at " + g.phase);
        }
        t.n++; t.men += men - s.crew.count; t.links[links] = (t.links[links] || 0) + 1;
        if (over === "lost") t.lost++; else if (ran) t.gone++; else t.won++;
        V.SLOT_CHANCE = keep;
      }
    });
    var pc = function (x) { return Math.round(100 * x / t.n) + "%"; };
    console.log("| " + [F[0], S[0] + " " + S[1] + (S[3] ? " + " + S[3] : ""), pc(t.won), pc(t.lost), pc(t.gone), (t.men / t.n).toFixed(1), Math.round(t.worth / t.n).toLocaleString("en-US")].join(" | ") + " |" + (/Treasure/.test(F[0]) ? "  battles won: " + JSON.stringify(t.links) : ""));
  });
});
