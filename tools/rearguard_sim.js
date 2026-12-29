/* Pirate Chronicle — the Rearguard's loss rate (M10 PR 4; the Rearguard
 * appendix S18, "target 15-25% for a starter sloop").
 *
 *   node tools/rearguard_sim.js [battles] [--1b] [--run | --rush] [--freddy] [--brother]
 *
 * Plays the scripted battle the way the bench's Run 1,000 does: a starter
 * sloop, 30 Green hands, Seamanship 2, Maneuver and Outrun training 1. The
 * Rearguard player keeps their distance (--rush closes in), fires round
 * shot, never boards, and breaks away when the window opens. --1b plays
 * Outrun the fleet instead ("fight" boards with enough hands and runs at
 * half hull; --run flees at once).
 */
"use strict";
var path = require("path"), fs = require("fs");
var root = path.join(__dirname, "..");
// The same files the tests load, in the same order.
var lists = fs.readFileSync(path.join(root, "tests/run_tests.js"), "utf8").match(/\[\s*\n\s*"js\/rng\.js"[\s\S]*?\]\.forEach/)[0];
lists.match(/"[^"]+\.js"/g).forEach(function (f) { require(path.join(root, f.slice(1, -1))); });
var PC = globalThis.PC;

var N = Number(process.argv[2]) || 1000;
var flag = function (f) { return process.argv.indexOf(f) >= 0; };
var mode = flag("--1b") ? "1B" : "1A", policy = flag("--run") ? "run" : flag("--rush") ? "rush" : "fight";

function starter(seed) {
  var s = PC.state.newGame(PC.data.testCaptain, { seed: seed });
  s.current = { screen: "node" }; s.location.place = null;
  PC.devtools.skipQuests(s);
  var c = PC.data.hunt.CLASSES.Sloop, sh = s.ship;
  sh.type = "Sloop"; sh.hull = sh.hullMax = c.hull; sh.guns = sh.gunsMax = c.guns; sh.size = c.size; sh.speed = c.speed;
  sh.handling = c.handling; sh.crewMax = c.crewMax; sh.crewMin = c.crewMin; sh.rigging = "sound";
  var add = 30 - s.crew.count; if (add > 0) PC.crew.addHands(s, "Green", add);
  s.crew.morale = 60; s.provisions = 20; s.ap.left = 7; s.time.year = 1754; s.time.season = 2;
  s.articles = { terms: PC.articles.defaults(), greed: 0, signed: { year: 1754, season: 0 } };
  s.captain.stats.Seamanship = 2;
  s.captain.training = Object.assign({}, s.captain.training, { Maneuver: 1, Outrun: 1, "Ride Out Storm": 0 });
  return s;
}

var tally = {}, rounds = 0;
for (var i = 0; i < N; i++) {
  var s = starter("rg" + i);
  var g = PC.seaScript.start(s, { mode: mode, freddy: flag("--freddy"), brother: flag("--brother"), shoals: "clean" });
  var k = 0;
  while (g.phase === "battle" || g.script.cards.length) { if (++k > 600) throw new Error("runaway battle rg" + i); PC.seaScript.autoStep(s, g, policy); }
  var o = g.script.outcome;
  tally[o.kind] = (tally[o.kind] || 0) + 1; rounds += o.round;
}
var lost = (tally.struck || 0) + (tally.sunk || 0) + (tally.died || 0);
console.log(mode + (mode === "1B" ? " (" + policy + ")" : "") + ", " + N + " battles");
Object.keys(tally).sort().forEach(function (k) { console.log("  " + k + ": " + tally[k] + " (" + (100 * tally[k] / N).toFixed(1) + "%)"); });
console.log("  lost: " + (100 * lost / N).toFixed(1) + "%" + (mode === "1A" ? " (target 15-25% for a starter sloop, S18)" : "") + "; average rounds " + (rounds / N).toFixed(1));
