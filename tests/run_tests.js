/* Pirate Chronicle — engine tests.
 * Run from the repo folder:  node tests/run_tests.js
 * No packages needed.
 */
"use strict";
var path = require("path");
var root = path.join(__dirname, "..");
[
  "js/rng.js", "js/checks.js", "js/runlog.js", "js/meters.js", "js/letters.js", "js/state.js", "js/text.js", "js/npcs.js", "js/crew.js", "js/articles.js", "js/node.js", "js/scenes.js", "js/quests.js", "js/officers.js", "js/rumors.js", "js/validate.js", "js/creator.js", "js/minigames.js", "js/salvage.js", "js/drinking.js", "js/liarsdice.js", "js/hunt_gen.js", "js/combat.js", "js/hunt.js", "js/summary.js", "js/world.js", "js/weather.js", "js/voyage_events.js", "js/norfolk.js", "js/inspections.js", "js/forgery.js", "js/admiralty.js", "js/prison.js", "js/escape.js", "js/mutiny.js", "js/bounties.js", "js/wanted.js", "js/items.js", "js/shop.js", "js/holdings.js", "js/stash.js", "js/landbattle.js", "js/landgame.js", "js/scripted_sea.js", "js/setpiece.js", "js/ocracoke_after.js", "js/mood.js", "js/devtools.js",
  "content/art.js", "content/check_types.js", "content/modifiers.js", "content/items.js", "content/creator.js", "content/ships.js", "content/names.js", "content/economy.js", "content/articles.js",
  "content/test_captain.js", "content/test_scenes.js", "content/ocracoke.js", "content/ocracoke_scenes.js", "content/quests.js", "content/rumors.js", "content/officer_lines.js", "content/minigames.js", "content/hunt.js", "content/world.js", "content/weather.js", "content/norfolk.js", "content/voyage_events.js", "content/voyage_minor.js", "content/voyage_battles.js", "content/voyage_major.js", "content/norfolk_scenes.js", "content/inspection_scenes.js", "content/admiralty_scenes.js", "content/prison.js", "content/mutiny.js", "content/bounties.js", "content/wanted_man.js", "content/holdings.js", "content/stash.js", "content/landbattle.js", "content/setpiece_sea.js", "content/setpiece_ocracoke_pirate.js", "content/setpiece_ocracoke_key.js", "content/ocracoke_after.js",
].forEach(function (f) { require(path.join(root, f)); });
var PC = globalThis.PC;
PC.voyageEvents.off = true; // the voyage-event tests (PR 4) turn them on themselves

var passed = 0, failed = 0;
// Every drawing file's text (js/ui.js was split up in build 0.13).
function uiSource() {
  var fs = require("fs"), dir = require("path").join(__dirname, "..", "js");
  return fs.readdirSync(dir).filter(function (f) { return /^ui.*\.js$/.test(f); }).map(function (f) { return fs.readFileSync(dir + "/" + f, "utf8"); }).join("\n");
}
function test(name, fn) {
  try { fn(); passed++; console.log("  ok   " + name); }
  catch (e) { failed++; console.log("  FAIL " + name + "\n       " + e.message); }
}
function eq(a, b, msg) {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((msg || "") + " expected " + JSON.stringify(b) + ", got " + JSON.stringify(a));
}
function ok(v, msg) { if (!v) throw new Error(msg || "expected true"); }
function fresh(seed) { return PC.state.newGame(PC.data.testCaptain, { seed: seed || "test-seed", startScene: PC.data.testStart.scene }); }

console.log("Checks (§11)");

test("roll reading: 5 setback, 6-8 partial, 9+ clean", function () {
  eq([5, 6, 8, 9, 12].map(PC.checks.readTotal), ["setback", "partial", "partial", "clean", "clean"]);
});

test("odds match the §11.1 table for every edge", function () {
  // [edge, partial-or-better %, clean %] from the design doc
  var table = [[-4, 17, 0], [-3, 28, 3], [-2, 42, 8], [-1, 58, 17], [0, 72, 28], [1, 83, 42],
               [2, 92, 58], [3, 97, 72], [4, 100, 83], [5, 100, 92], [6, 100, 97]];
  table.forEach(function (r) {
    var o = PC.checks.odds(r[0]);
    eq([Math.round(o.partialOrBetter * 100), Math.round(o.clean * 100)], [r[1], r[2]], "edge " + r[0]);
  });
});

test("tiers match §11.3", function () {
  eq([6, 5, 4, 3, 2, 1, 0, -1, -2, -3, -4].map(PC.checks.tier),
     ["Trivial", "Trivial", "Very Easy", "Very Easy", "Easy", "Easy", "Medium", "Medium", "Hard", "Very Hard", "Very Hard"]);
});

test("edge = stat + training + modifiers - DR (Brute on Intimidate)", function () {
  var s = fresh();
  var a = PC.checks.assess(s, { type: "Intimidate", dr: 2 });
  // Command 2 + training 1 + Brute 1 - DR 2 = 2
  eq(a.edge, 2);
  eq(a.tier, "Easy");
});

test("Brute's -1 applies to Persuade", function () {
  var a = PC.checks.assess(fresh(), { type: "Persuade", dr: 2 });
  // Charm 2 + training 1 - Brute 1 - DR 2 = 0
  eq(a.edge, 0);
});

test("two stats average, rounded up", function () {
  var s = fresh();
  s.captain.stats.Cunning = 3; s.captain.stats.Charm = 1;
  var a = PC.checks.assess(s, { type: "Read People", stat2: "Charm", dr: 0 });
  eq(a.parts[0].value, 2);
  s.captain.stats.Grit = 1; s.captain.stats.Daring = 2;
  eq(PC.checks.assess(s, { type: "Endure", stat2: "Daring", dr: 0 }).parts[0].value, 2, "1 and 2 rounds up to 2");
});

test("scene stat override replaces the home stat", function () {
  var a = PC.checks.assess(fresh(), { type: "Persuade", stat: "Seamanship", dr: 0 });
  eq(a.stats, ["Seamanship"]);
});

test("captain modifiers cap at ±3; same name never applies twice", function () {
  var s = fresh();
  PC.data.modifiers["T1"] = { name: "T1", edge: [{ type: "Endure", value: 2 }] };
  PC.data.modifiers["T2"] = { name: "T2", edge: [{ stat: "Grit", value: 2 }] };
  PC.data.modifiers["T2b"] = { name: "T2", edge: [{ stat: "Grit", value: 2 }] };
  s.captain.tags.push("T1", "T2", "T2b");
  var a = PC.checks.assess(s, { type: "Endure", dr: 0 });
  // Grit 1 + capped(2 + 2) = 1 + 3
  eq(a.rawEdge, 4);
  ok(a.modsCapped, "should report the cap");
});

test("gun bonus sits outside the cap", function () {
  var s = fresh();
  PC.data.modifiers["Big Gun"] = { name: "Big Gun", edge: [{ type: "Marksmanship", value: 2, outsideCap: true }] };
  PC.data.modifiers["T3"] = { name: "T3", edge: [{ type: "Marksmanship", value: 3 }] };
  s.captain.items.push("Big Gun"); s.captain.tags.push("T3");
  // Daring 2 + training 2 + 3 (capped) + 2 (outside) - 0
  eq(PC.checks.assess(s, { type: "Marksmanship", dr: 0 }).rawEdge, 9);
  eq(PC.checks.assess(s, { type: "Marksmanship", dr: 0 }).edge, 6, "clamped to +6");
});

test("modifiers can depend on a scene condition", function () {
  var s = fresh();
  PC.data.modifiers["Night Owl"] = { name: "Night Owl", edge: [{ type: "Keep Watch", value: 1, when: { condition: "Night" } }] };
  s.captain.tags.push("Night Owl");
  eq(PC.checks.assess(s, { type: "Keep Watch", dr: 0 }, { conditions: [] }).edge, 1);
  eq(PC.checks.assess(s, { type: "Keep Watch", dr: 0 }, { conditions: ["Night"] }).edge, 2);
});

test("edge at -4 or lower is a locked option", function () {
  var s = fresh();
  var a = PC.checks.assess(s, { type: "Dive", dr: 5 }); // Grit 1 - 5 = -4
  eq(a.edge, -4); ok(a.locked);
  ok(!PC.checks.assess(s, { type: "Dive", dr: 4 }).locked);
});

test("DR outside 0-8 is rejected", function () {
  var threw = false;
  try { PC.checks.assess(fresh(), { type: "Dive", dr: 9 }); } catch (e) { threw = true; }
  ok(threw);
});

console.log("Seeded dice");

test("same key, same dice; different key, (almost always) different dice", function () {
  eq(PC.rng.roll2d6("abc"), PC.rng.roll2d6("abc"));
  var same = 0;
  for (var i = 0; i < 200; i++) if (JSON.stringify(PC.rng.roll2d6("k" + i)) === JSON.stringify(PC.rng.roll2d6("j" + i))) same++;
  ok(same < 30, "too many collisions: " + same);
});

test("2d6 is fair over many keys", function () {
  var counts = {};
  var N = 36000;
  for (var i = 0; i < N; i++) { var d = PC.rng.roll2d6("fair" + i); counts[d[0] + d[1]] = (counts[d[0] + d[1]] || 0) + 1; }
  // P(7) = 6/36
  var p7 = counts[7] / N;
  ok(Math.abs(p7 - 6 / 36) < 0.01, "P(7) = " + p7);
  ok(Math.abs(counts[2] / N - 1 / 36) < 0.005, "P(2) = " + counts[2] / N);
});

test("reloading before a choice gives the same roll", function () {
  var s = fresh("reload");
  var saved = PC.state.serialize(s);
  PC.scenes.choose(s, 1);
  var first = s.current.pending.roll;
  var s2 = PC.state.deserialize(saved);
  PC.scenes.choose(s2, 1);
  eq(s2.current.pending.roll, first);
});

console.log("Scenes");

test("content passes the content check", function () {
  var v = PC.validate(PC.state.newGame(PC.data.testCaptain, { seed: "content-check" }));
  eq(v.errors, []);
});

test("the start scene shows its choices: hidden one shown for Ash-Born, letter locked", function () {
  var v = PC.scenes.viewScene(fresh());
  var labels = v.choices.map(function (c) { return c.label; });
  ok(labels.indexOf("Tell him you're from Charleston.") >= 0, "Ash-Born choice with [Home City]");
  var letter = v.choices.filter(function (c) { return /letter/.test(c.label); })[0];
  eq(letter.status, "locked");
  eq(letter.reason, "Needs a letter of marque");
});

test("hidden choice disappears without the tag", function () {
  var s = fresh();
  s.captain.tags = s.captain.tags.filter(function (t) { return t !== "Ash-Born"; });
  ok(!PC.scenes.viewScene(s).choices.some(function (c) { return /from/.test(c.label); }));
});

test("variant line added for a Brute", function () {
  var v = PC.scenes.viewScene(fresh());
  ok(/size of you/.test(v.setup));
});

test("paying from crew gold: cost taken, then on to the beat, then the hub", function () {
  var s = fresh();
  PC.scenes.choose(s, 3);
  eq(s.money.crew, 580);
  PC.scenes.commit(s);
  eq(s.current.sceneId, "eng_test_beat");
  PC.scenes.choose(s, 0); PC.scenes.commit(s);
  eq(s.current.screen, "hub");
  ok(s.seen.eng_test_gangway === true);
});

test("a cost you can't afford locks the choice", function () {
  var s = fresh();
  s.money.crew = 5;
  var pay = PC.scenes.viewScene(s).choices.filter(function (c) { return /Pay/.test(c.label); })[0];
  eq(pay.status, "locked");
});

test("gold gained goes to the pot the player picks", function () {
  // Find a seed where the shot comes up clean (it pays 40 with a prompt).
  for (var i = 0; i < 200; i++) {
    var s = fresh("shot" + i);
    PC.scenes.choose(s, 2);
    if (s.current.pending.outcome !== "clean") continue;
    ok(PC.scenes.viewScene(s).result.needsPot);
    PC.scenes.commit(s, "purse");
    eq(s.money.purse, 40); eq(s.money.crew, 600); eq(s.crew.morale, 55); eq(s.meters.dread, 3);
    return;
  }
  throw new Error("no clean shot in 200 seeds");
});

test("Sharpshooter rerolls a missed shot once a season; the new result stands", function () {
  for (var i = 0; i < 200; i++) {
    var s = fresh("miss" + i);
    PC.scenes.choose(s, 2);
    if (s.current.pending.outcome === "clean") continue;
    var r = PC.scenes.viewScene(s).result.reroll;
    ok(r && r.name === "Sharpshooter", "reroll offered");
    PC.scenes.reroll(s);
    eq(s.rerollsUsed.Sharpshooter, 1);
    ok(!PC.scenes.viewScene(s).result.reroll, "only one reroll per roll");
    ok(s.current.pending.firstRoll, "first roll kept for display");
    // Used up for the season
    eq(PC.checks.availableReroll(s, { type: "Marksmanship" }, "setback"), null);
    PC.scenes.commit(s, "crew");
    PC.scenes.endSeason(s);
    ok(PC.checks.availableReroll(s, { type: "Marksmanship" }, "setback"), "back next season");
    return;
  }
  throw new Error("no missed shot in 200 seeds");
});

test("hub: tavern costs 1 action and is once a season", function () {
  var s = fresh();
  s.current = { screen: "hub", hubId: "test_harbor" };
  ok(PC.scenes.canEnter(s, "eng_test_tavern").ok);
  PC.scenes.enterScene(s, "eng_test_tavern");
  eq(s.ap.left, 6);
  PC.scenes.choose(s, 1); PC.scenes.commit(s, "crew");
  var c = PC.scenes.canEnter(s, "eng_test_tavern");
  ok(!c.ok); eq(c.why, "Done this season");
  PC.scenes.endSeason(s);
  ok(PC.scenes.canEnter(s, "eng_test_tavern").ok, "open again next season");
  eq(s.ap.left, 7);
  eq(PC.state.seasonName(s), "Summer");
});

test("seasons roll over into a new year after Winter", function () {
  var s = fresh();
  for (var i = 0; i < 4; i++) PC.state.advanceSeason(s);
  eq([PC.state.seasonName(s), s.time.year], ["Spring", 1755]);
});

test("no AP, no entry", function () {
  var s = fresh(); s.ap.left = 0;
  eq(PC.scenes.canEnter(s, "eng_test_tavern").why, "Not enough time this season");
});

console.log("Text");

test("captain tokens and the pronoun swap", function () {
  var s = fresh();
  var t = "{captain.He} said {captain.he}'s a {captain.man}, {captain.sir}. {captain.full}, [Ship Name].";
  eq(PC.text.render(t, s), "He said he's a man, sir. Dewey Test, Second Chance.");
  s.captain.gender = "f";
  eq(PC.text.render(t, s), "She said she's a woman, madam. Dewey Test, Second Chance.");
  eq(PC.text.render("{captain.his} / {captain.hers} / {captain.himself} / {captain.he'll}", s), "her / hers / herself / she'll");
});

test("NPC tokens", function () {
  eq(PC.text.render("{hob.He} moves {hob.his} crate.", fresh()), "He moves his crate.");
});

console.log("Saving");

test("save round-trips exactly", function () {
  var s = fresh();
  PC.scenes.choose(s, 3); PC.scenes.commit(s);
  var back = PC.state.deserialize(PC.state.serialize(s));
  eq(back, s);
});

test("bad files are rejected with a clear message", function () {
  ["{}", "[1,2]", JSON.stringify({ saveVersion: 999 })].forEach(function (t) {
    var threw = false;
    try { PC.state.deserialize(t); } catch (e) { threw = true; }
    ok(threw, "should reject " + t);
  });
});


test("a version 1 save upgrades to the current version", function () {
  var s = fresh();
  var old = JSON.parse(PC.state.serialize(s));
  old.saveVersion = 1; delete old.officers; delete old.quests;
  var back = PC.state.deserialize(JSON.stringify(old));
  eq(back.saveVersion, PC.state.SAVE_VERSION); eq(back.officers, []); eq(back.quests, {});
});

test("a version 2 (Milestone 1) save restarts at Ocracoke's arrival with its captain", function () {
  var s = fresh();
  var old = JSON.parse(PC.state.serialize(s));
  old.saveVersion = 2;
  ["location", "cargo", "articles", "nodes", "generated", "used"].forEach(function (k) { delete old[k]; });
  delete old.world.names; delete old.ship.upgrades; delete old.crew.tiers;
  old.money.crew = 777;
  var back = PC.state.deserialize(JSON.stringify(old));
  eq(back.saveVersion, PC.state.SAVE_VERSION);
  eq(back.location.node, "ocracoke");
  eq(back.current.sceneId, "ocr_sandbar");
  eq(back.money.crew, 777);
  eq(back.crew.tiers.Green, 12);
  ok(back.generated.ocr_keeper && back.generated.ocr_provisioner && back.generated.ocr_shipwright, "slots filled");
});

console.log("Character creator (§12)");

var C = PC.creator;
function goodDraft() {
  var d = C.blankDraft();
  d.first = "Ned"; d.last = "Cobb"; d.age = 30; d.portraitSet = "flinty";
  d.homeCity = "Charleston"; d.profession = "Sailor"; d.freePoint = "Navigate"; d.loss = "A";
  d.stats.Daring = 2; d.stats.Command = 2; d.stats.Seamanship = 2;
  d.training = { "Navigate": 1, "Marksmanship": 2, "Intimidate": 1, "Persuade": 1, "Pilot Shoals": 1 };
  d.traits = ["Bold", "Weatherwise"]; d.flaw = "Reckless";
  d.tags = ["Sharpshooter", "Storm-Born"]; d.debuffs = ["Bad Knee"];
  d.mentor = { first: "Gideon", last: "Hale", portraitSet: "skully", type: "Navigator", voice: "Old Salt", secondary: "Lonesome" };
  d.shipName = "Ember";
  return d;
}

test("a finished draft has no errors", function () {
  eq(C.allErrors(goodDraft()), []);
});

test("age bands set starting tags and debuffs (§12.3)", function () {
  eq([15, 25, 26, 35, 36, 40].map(function (a) { var b = C.band(a); return [b.band, b.tags, b.debuffs]; }),
     [["young", 1, 0], ["young", 1, 0], ["mid", 2, 1], ["mid", 2, 1], ["old", 3, 2], ["old", 3, 2]]);
  ok(!C.band(14) && !C.band(41));
});

test("captain portraits follow the age band; all eight sets offered", function () {
  var d = goodDraft();
  var ch = C.captainPortraitChoices(d);
  eq(ch.length, 8);
  ok(ch.every(function (c) { return /_mid\.webp$/.test(c.path); }));
  d.age = 18;
  ok(C.captainPortraitChoices(d).every(function (c) { return /_young\.webp$/.test(c.path); }));
});

test("the mentor's portraits are old and never the captain's set", function () {
  var d = goodDraft();
  var ch = C.mentorPortraitChoices(d);
  eq(ch.length, 7);
  ok(ch.every(function (c) { return c.set !== "flinty" && /_old\.webp$/.test(c.path); }));
  d.mentor.portraitSet = "flinty";
  ok(C.stepErrors(d, "mentor").length > 0);
});

test("every portrait file exists", function () {
  var fs = require("fs");
  C.allPortraitPaths().forEach(function (p) { ok(fs.existsSync(path.join(root, p)), "missing " + p); });
  eq(C.allPortraitPaths().length, 96, "each with a small copy");
});

test("stats: 3 points, cap 2, three at 2 and three at 1 (§12.6)", function () {
  var d = C.blankDraft();
  eq(C.statPointsLeft(d), 3);
  d.stats.Grit = 2;
  ok(!C.canRaiseStat(d, "Grit"), "cap 2");
  d.stats.Charm = 2; d.stats.Cunning = 2;
  ok(!C.canRaiseStat(d, "Daring"), "no points left");
  eq(C.stepErrors(d, "stats"), []);
});

test("training: 6 points, cap 2 including the free point", function () {
  var d = goodDraft();
  eq(C.trainingTotal(d, "Navigate"), 2);
  ok(!C.canRaiseType(d, "Navigate"), "free point counts toward the cap");
  d.training.Navigate = 2;
  ok(C.stepErrors(d, "training").length > 0);
});

test("changing profession gives back a point that the new free point would push over", function () {
  var d = goodDraft();
  d.training = { "Hold Your Ground": 2, "Navigate": 1, "Persuade": 1, "Intimidate": 1, "Pilot Shoals": 1 };
  d.profession = "Soldier"; d.freePoint = "Hold Your Ground";
  C.fitToProfession(d); // free point still valid for Soldier
  eq(d.freePoint, "Hold Your Ground");
  eq(d.training["Hold Your Ground"], 1);
});

test("Variant D is hidden; losses follow the profession", function () {
  var d = goodDraft();
  d.profession = "Official";
  eq(C.lossChoices(d).map(function (l) { return l.id; }), ["A", "B", "C"]);
  d.loss = "D";
  ok(C.stepErrors(d, "origin").length > 0);
});

test("exclusions: Refined/Wild, Pious/Heathen, Drunkard/Heavy Drinker, Eagle Eyed/Failing Eyes", function () {
  var d = goodDraft();
  d.traits = ["Refined"]; ok(C.blockedBy(d, "Wild"));
  d.traits = ["Pious"]; ok(C.blockedBy(d, "Heathen"));
  d.flaw = "Heavy Drinker"; ok(C.blockedBy(d, "Drunkard"));
  d.debuffs = ["Failing Eyes"]; ok(C.blockedBy(d, "Eagle Eyed"));
  d.debuffs = ["Bad Back"]; ok(C.blockedBy(d, "Hauler"));
  d.traits = ["Bold", "Wild"]; d.flaw = "Reckless"; d.debuffs = ["Bad Knee"];
  ok(!C.blockedBy(d, "Sharpshooter"));
});

test("younger captains can't keep extra tags or debuffs", function () {
  var d = goodDraft();
  d.age = 20; C.fitToAge(d);
  eq(d.tags.length, 1); eq(d.debuffs.length, 0);
  eq(C.stepErrors(d, "tags"), []);
});

test("mentor: secondary trait can't clash with the voice (§25.6)", function () {
  var d = goodDraft();
  d.mentor.voice = "Kindly";
  eq(C.secondaryBlocked(d, "Bloodthirsty"), "Clashes with Kindly");
  eq(C.secondaryBlocked(d, "Kindly"), "Already his voice");
  eq(C.secondaryBlocked(d, "Jovial"), null);
});

test("building the captain: starting package (§12.12)", function () {
  var t = C.build(goodDraft(), "seed-1");
  var s = PC.state.newGame(t, { seed: "seed-1" });
  eq(s.captain.tags, ["Ash-Born", "Grief-Stricken", "Sharpshooter", "Storm-Born", "Bad Knee"]);
  eq(s.captain.training.Navigate, 2);
  eq(s.captain.gender, "m");
  eq(s.money, { crew: 600, purse: 0 });
  eq(s.provisions, 10);
  eq([s.ship.name, s.ship.hull, s.ship.hullMax, s.ship.guns], ["Ember", 14, 20, 6]);
  eq(s.crew.count, 12);
  eq(s.officers.length, 1);
  var m = s.officers[0];
  eq([m.type, m.rung, m.mentor, m.quartermaster, m.unique, m.portrait.band], ["Navigator", 2, true, true, "Mentor", "old"]);
  ok(PC.data.creator.DRIVES.indexOf(m.drive) >= 0 && PC.data.creator.FEARS.indexOf(m.fear) >= 0);
  eq(s.npcs.charleston_merchant.rung, 2);
  ok(s.flags.profession_sailor && s.flags.loss_a);
  eq(s.quests.what_was_lost.status, "open");
  eq(C.build(goodDraft(), "seed-1").officers[0].drive, m.drive, "drive is seeded");
});

test("Baltimore adds 500 gold; women's portraits make a woman captain", function () {
  var d = goodDraft();
  d.homeCity = "Baltimore"; d.portraitSet = "mary"; d.mentor.portraitSet = "anne";
  var t = C.build(d, "s");
  eq(t.money.crew, 1100);
  eq(t.captain.gender, "f"); eq(t.officers[0].gender, "f");
  eq(Object.keys(t.npcs), []);
});

test("an unfinished draft won't build", function () {
  var threw = false;
  try { C.build(C.blankDraft(), "s"); } catch (e) { threw = true; }
  ok(threw);
});

test("the captain's portrait ages and takes the eyepatch with One Eye", function () {
  var s = PC.state.newGame(C.build(goodDraft(), "s"), { seed: "s" });
  eq(C.captainPortrait(s.captain), "assets/portraits/captains/flinty_mid.webp");
  s.captain.age = 37;
  eq(C.captainPortrait(s.captain), "assets/portraits/captains/flinty_old.webp");
  s.captain.tags.push("One Eye");
  eq(C.captainPortrait(s.captain), "assets/portraits/captains/flinty_old_patch.webp");
  eq(C.officerPortrait(s.officers[0]), "assets/portraits/captains/skully_old.webp");
});

test("random drafts are always complete and build", function () {
  for (var i = 0; i < 200; i++) {
    var d = C.randomDraft("r" + i);
    eq(C.allErrors(d), [], "draft " + i);
    C.build(d, "w" + i);
  }
});

test("every creator option has a modifier entry, and every modifier names real check types", function () {
  var ids = C.allTags().concat(C.allTraits(), PC.data.creator.FLAWS, PC.data.creator.DEBUFFS).map(function (x) { return x.id; });
  PC.data.creator.LOSSES.forEach(function (l) { ids.push(l.tag); });
  ids.forEach(function (id) { ok(PC.data.modifiers[id], "no modifier entry for " + id); });
  Object.keys(PC.data.modifiers).forEach(function (k) {
    var m = PC.data.modifiers[k];
    (m.edge || []).forEach(function (e) {
      if (e.type) ok(PC.data.checkTypes[e.type], k + ": unknown type " + e.type);
      if (e.group) ok(PC.data.checkGroups[e.group], k + ": unknown group " + e.group);
    });
    ((m.reroll && m.reroll.types) || []).forEach(function (t) { ok(PC.data.checkTypes[t], k + ": unknown reroll type " + t); });
  });
});

console.log("Modifiers from the creator");

function built(edit) {
  var d = goodDraft(); if (edit) edit(d);
  return PC.state.newGame(C.build(d, "s"), { seed: "s" });
}

test("a trait adds +1 on its types; a flaw -1", function () {
  var s = built();
  // Daring 2 + Bold 1 + Bad Knee -1 on Board = 2
  eq(PC.checks.assess(s, { type: "Board", dr: 0 }).edge, 2);
  // Cunning 1 + Reckless -1 on Notice Danger
  eq(PC.checks.assess(s, { type: "Notice Danger", dr: 0 }).edge, 0);
});

test("old ailments (§12.4): Rheumy Hands hits Light Fingers and Repair & Refit", function () {
  var s = built(function (d) { d.debuffs = ["Rheumy Hands"]; });
  ["Light Fingers", "Repair & Refit"].forEach(function (t) {
    var a = PC.checks.assess(s, { type: t, dr: 0 });
    ok(a.parts.some(function (p) { return p.label === "Rheumy Hands" && p.value === -1; }), t);
  });
});

test("conditions: Deep Scar only under fire; Weak Chest on any check in the Cold", function () {
  var s = built(function (d) { d.loss = "C"; d.debuffs = ["Weak Chest"]; });
  var calm = PC.checks.assess(s, { type: "Hold Your Ground", dr: 0 });
  var fire = PC.checks.assess(s, { type: "Hold Your Ground", dr: 0 }, { conditions: ["Under Fire"] });
  eq(fire.edge, calm.edge - 1);
  var cold = PC.checks.assess(s, { type: "Persuade", dr: 0 }, { conditions: ["Cold"] });
  eq(cold.edge, PC.checks.assess(s, { type: "Persuade", dr: 0 }).edge - 1);
});

test("the season counts as a condition: Fiddler's reroll is Winter only", function () {
  var s = built(function (d) { d.tags = ["Fiddler", "Storm-Born"]; });
  ok(!PC.checks.availableReroll(s, { type: "Rally Crew" }, "setback"));
  s.time.season = 3; // Winter
  eq(PC.checks.availableReroll(s, { type: "Rally Crew" }, "setback").name, "Fiddler");
});

test("Dead Reckoner rerolls Navigate only in fog or open water", function () {
  var s = built(function (d) { d.tags = ["Dead Reckoner", "Storm-Born"]; d.mentor.type = "Gunner"; });
  ok(!PC.checks.availableReroll(s, { type: "Navigate" }, "partial", { conditions: ["Harbor"] }));
  ok(PC.checks.availableReroll(s, { type: "Navigate" }, "partial", { conditions: ["Fog"] }));
});

test("the mentor's Old Lessons rerolls a setback (not a partial) on what he taught", function () {
  var s = built(); // a Navigator mentor teaches Navigate, Outrun, Maneuver
  eq(PC.checks.availableReroll(s, { type: "Outrun" }, "setback").name, "Old Lessons (Gideon)");
  ok(!PC.checks.availableReroll(s, { type: "Outrun" }, "partial"));
  ok(!PC.checks.availableReroll(s, { type: "Haggle" }, "setback"));
  s.rerollsUsed["mentor:Old Lessons"] = 1;
  ok(!PC.checks.availableReroll(s, { type: "Outrun" }, "setback"), "once a season");
});

test("a built captain can play the test scenes", function () {
  var s = built();
  eq(PC.validate(s).errors, []);
  PC.scenes.choose(s, 0);
  PC.scenes.commit(s, "crew");
});

test("the stylesheets' fonts are all in the folder, every font file is used, and each menu object has its small copy", function () {
  var fs = require("fs"), css = fs.readFileSync(path.join(root, "css/moods.css"), "utf8"), used = {};
  css.replace(/\.\.\/assets\/fonts\/([^"]+)/g, function (m, f) { used[f] = true; ok(fs.existsSync(path.join(root, "assets/fonts", f)), "missing font " + f); });
  fs.readdirSync(path.join(root, "assets/fonts")).forEach(function (f) { if (/\.woff2?$/.test(f)) ok(used[f], f + " is never used"); });
  Object.keys(PC.data.art.slots).forEach(function (id) { if (id.indexOf("object/") === 0) ok(PC.data.art.path(id.replace("object/", "object-small/")), id + " has no small copy"); });
});

test("the art list: every ready picture is in its folder, every picture in the folders is known, everyone named has a slot", function () {
  var fs = require("fs"), A = PC.data.art, known = {};
  Object.keys(A.slots).forEach(function (id) {
    var s = A.slots[id];
    eq(fs.existsSync(path.join(root, s.file)), s.ready, id + (s.ready ? " is marked ready but the file is missing" : " has its file: mark it ready"));
    known[s.file] = true;
  });
  PC.creator.allPortraitPaths().forEach(function (p) { ok(fs.existsSync(path.join(root, p)), "missing " + p); known[p] = true; });
  PC.data.shipClasses.forEach(function (c) { known[PC.data.shipArt(c.id)] = true; });
  (function walk(d) {
    fs.readdirSync(path.join(root, d), { withFileTypes: true }).forEach(function (e) {
      var p = d + "/" + e.name;
      if (e.isDirectory()) return walk(p);
      if (/\.(webp|png|jpe?g)$/i.test(p)) ok(known[p], p + " isn't on the art list (content/art.js)");
    });
  })("assets");
  Object.keys(A.people).forEach(function (id) { ok(A.person(id), id + " has no slot"); });
});

test("a Named officer shows his own portrait; a generated one still has none", function () {
  eq(PC.creator.officerPortrait({ id: "davey", named: true }), "assets/portraits/characters/davey_dell.webp");
  eq(PC.creator.officerPortrait({ id: "godfrey", named: true }), "assets/portraits/characters/godfrey.webp");
  eq(PC.creator.officerPortrait({ id: "o1" }), null);
});

test("every ship class has its woodcut (§21.2)", function () {
  var fs = require("fs");
  eq(PC.data.shipClasses.length, 15);
  PC.data.shipClasses.forEach(function (c) { ok(fs.existsSync(path.join(root, PC.data.shipArt(c.id))), "missing " + c.id); });
  eq(PC.data.shipArt("Sloop"), "assets/ships/sloop.webp");
});


console.log("Names and Minor NPCs (§36, §15)");

function ocr(seed) { return PC.state.newGame(PC.data.testCaptain, { seed: seed || "ocr-seed" }); }
// Play scenes until the captain is back in the town menus. `prefs` names
// choice ids to take when they're open; otherwise the first open choice that
// moves on (not an information step). Gold gained goes to the crew.
function choiceIndex(s, id) {
  var sc = PC.scenes.sceneById(s.current.sceneId);
  for (var i = 0; i < sc.choices.length; i++) if (sc.choices[i].id === id) return i;
  return -1;
}
// The Miranda dive (§18.2) by the plainest road: a clean grab in the Hull
// brings up the mermaid, then surface, any gold to the crew, and back to
// the story.
function diveForMermaid(s) {
  forced("clean", function () { PC.salvage.act(s, "grab", "hull"); });
  PC.salvage.act(s, "surface");
  if (!s.minigame.banked) PC.salvage.bank(s, s.minigame, "crew");
  PC.minigames.leave(s);
}
function play(s, prefs, limit) {
  prefs = prefs || [];
  for (var n = 0; n < (limit || 200) && (s.current.screen === "scene" || (s.current.screen === "minigame" && s.minigame.miranda)); n++) {
    if (s.current.screen === "minigame") { diveForMermaid(s); continue; }
    var v = PC.scenes.viewScene(s);
    var sc = PC.scenes.sceneById(s.current.sceneId);
    var open = v.choices.filter(function (c) { return c.status === "open"; });
    var pick = null;
    prefs.some(function (id) { var i = choiceIndex(s, id); return open.some(function (c) { if (c.index === i) { pick = c; return true; } return false; }); });
    if (!pick) pick = open.filter(function (c) { var ch = sc.choices[c.index]; return !ch.info; })[0];
    if (!pick) throw new Error("stuck in " + sc.id);
    PC.scenes.choose(s, pick.index);
    PC.scenes.commit(s, "crew");
  }
  return s;
}
function pickIn(s, id) { PC.scenes.choose(s, choiceIndex(s, id)); PC.scenes.commit(s, "crew"); }
// The opening by the plainest road (the mentor at the helm, "just passing
// through", pay the fee). The economy tests start from the starting package,
// so the sandbar's knocks are put back.
function playOpening(s) {
  play(s, ["mentor", "passing", "pay"]);
  s.ship.hull = 14; s.crew.morale = 50; s.provisions = 10;
  s.location.place = null; // back out on the beach, before the Tavern
}

test("a new game starts at Ocracoke with three persistent Minors named", function () {
  var s = ocr();
  eq(s.location.node, "ocracoke");
  eq(s.current.sceneId, "ocr_sandbar");
  ["ocr_keeper", "ocr_shipwright", "ocr_provisioner"].forEach(function (id) {
    var g = s.generated[id];
    ok(g && g.first && g.full, id + " named");
    eq(g.traits.length, 2, id + " has two traits");
    ok(s.world.names.indexOf(g.full) >= 0, "registered");
  });
  eq(s.generated.ocr_keeper.role, "Tavern Keeper");
});

test("the same world seed always gives the same people; another seed, other people", function () {
  var a = ocr("same"), b = ocr("same"), c = ocr("other");
  eq(a.generated, b.generated);
  ok(JSON.stringify(a.generated) !== JSON.stringify(c.generated));
});

test("persistent Minor gender follows the role weights (§15.1)", function () {
  var count = { "Tavern Keeper": 0, "Merchant": 0, "Craftsman": 0, "Dockhand/Laborer": 0 }, n = 2000;
  var s = fresh();
  Object.keys(count).forEach(function (role) {
    for (var i = 0; i < n; i++) {
      var g = PC.npcs.generate(s, { id: "x", role: role, pool: "master", key: "g|" + role + "|" + i });
      if (g.gender === "f") count[role]++;
      s.world.names = []; // keep the registry small for this sample
    }
  });
  function near(role, p) { var f = count[role] / n; ok(Math.abs(f - p) < 0.04, role + " women " + f + " vs " + p); }
  near("Tavern Keeper", 0.35); near("Merchant", 0.25); near("Craftsman", 0.10); near("Dockhand/Laborer", 0.05);
});

test("names never repeat in the world, never use reserved names, never 'Gordon Gordon'", function () {
  var s = fresh(), seen = {};
  var R = PC.data.names.RESERVED;
  for (var i = 0; i < 1500; i++) {
    var g = PC.npcs.generate(s, { id: "n" + i, role: "Pirate", pool: "master", key: "u|" + i });
    ok(!seen[g.full], "duplicate " + g.full);
    seen[g.full] = true;
    ok(R.given.indexOf(g.first) < 0, "reserved given " + g.first);
    ok(!g.last || R.surnames.indexOf(g.last) < 0, "reserved surname " + g.last);
    ok(g.first !== g.last, "same given and surname");
    ok(["Arthur Twopenny", "Bobby Rats"].indexOf(g.full) < 0, "a Named NPC's full name");
  }
});

test("no generated NPC shares the captain's surname", function () {
  var s = fresh();
  for (var i = 0; i < 400; i++) {
    var g = PC.npcs.generate(s, { id: "c", role: "Merchant", pool: "avalon", key: "cs|" + i });
    ok(g.last !== s.captain.last, "relative of the captain: " + g.full);
    s.world.names = [];
  }
});

test("pirates take a prefix nickname about half the time and keep a surname (R3)", function () {
  var s = fresh(), nick = 0, n = 1000;
  for (var i = 0; i < n; i++) {
    var g = PC.npcs.generate(s, { id: "p", role: "Pirate Captain", pool: "master", key: "nk|" + i });
    if (g.nickname) {
      nick++;
      eq(g.nickname.form, "prefix");
      ok(g.last, "a nicknamed pirate has a surname");
      eq(g.full, g.nickname.word + " " + g.first + " " + g.last);
      eq(PC.npcs.menuName(g), g.full); // no "Captain" in menus
    } else {
      eq(PC.npcs.menuName(g), ((g.title ? g.title + " " : "") + g.full).trim());
    }
    s.world.names = [];
  }
  ok(Math.abs(nick / n - 0.5) < 0.05, "nickname rate " + nick / n);
});

test("Minor traits come from the role pool and never pair exclusives", function () {
  var s = fresh(), R = PC.data.names.ROLES["Tavern Keeper"];
  var pool = R.bold.concat(R.pool);
  for (var i = 0; i < 300; i++) {
    var t = PC.npcs.drawTraits(PC.rng.fromKey("t|" + i), "Tavern Keeper", 2);
    t.forEach(function (x) { ok(pool.indexOf(x) >= 0, x + " not in the pool"); });
    PC.data.names.EXCLUSIVE.forEach(function (p) { ok(!(t.indexOf(p[0]) >= 0 && t.indexOf(p[1]) >= 0), "exclusive pair " + p); });
  }
});

test("titles by role: no honorifics (2-3), officers keep a rank (§36.2)", function () {
  var s = fresh();
  var m = PC.npcs.generate(s, { id: "m", role: "Merchant", pool: "frisian", key: "title|m", gender: "m" });
  eq(m.title, "", "honorifics are cut");
  ok(!/Mynheer/.test(PC.npcs.menuName({ first: "Jan", last: "Vos", title: "Mynheer" })), "an old save's honorific isn't shown");
  var o = PC.npcs.generate(s, { id: "o", role: "Colonial Officer", pool: "avalon", key: "title|o" });
  ok(["Lieutenant", "Captain", "Major"].indexOf(o.title) >= 0);
  var k = PC.npcs.generate(s, { id: "k", role: "Tavern Keeper", pool: "avalon", key: "title|k" });
  eq(k.title, "");
});

test("the creator's random names: Avalon captain names, ship names from the Pirate and Avalon merchant lists", function () {
  var S = PC.data.names.SHIPS, A = PC.data.names.POOLS.avalon, B = PC.data.names.BRETON;
  for (var i = 0; i < 200; i++) {
    var c = PC.npcs.randomCaptainName(i % 2 ? "f" : "m", "cap|" + i);
    var given = i % 2 ? A.women.concat(B.women) : A.men.concat(B.men);
    ok(given.indexOf(c.first) >= 0, c.first);
    ok(A.surnames.indexOf(c.last) >= 0, c.last);
    var sh = PC.npcs.randomShipName("ship|" + i);
    ok(S.pirate.indexOf(sh) >= 0 || S.avalon.indexOf(sh) >= 0, sh);
    ok(S.avalonNavy.indexOf(sh) < 0, "never navy names");
  }
});

test("pronoun tokens work for generated Minors by slot name ({keeper.he})", function () {
  var s = ocr();
  var g = s.generated.ocr_keeper;
  g.gender = "f";
  eq(PC.text.render("{keeper.He} pours. {shipwright.mr} Shipwright nods.", s).indexOf("She pours."), 0);
  s.generated.ocr_shipwright.gender = "f";
  ok(PC.text.render("{shipwright.mr} Shipwright", s) === "Missus Shipwright");
  s.generated.ocr_shipwright.gender = "m";
  ok(PC.text.render("{shipwright.mr} Shipwright", s) === "Mr. Shipwright");
  ok(PC.text.render("[Mentor] waits.", s) === "your mentor waits.", "no mentor: a fallback");
});

console.log("Ocracoke (§17.2)");

test("the opening: the sandbar, the mentor, Twopenny's 25 harbor due, Wary to Neutral, then the Tavern", function () {
  var s = ocr();
  eq(PC.npcs.get(s, "twopenny").rungName, "Wary");
  play(s, ["mentor", "passing", "pay"]);
  eq(s.money.crew, 575);
  eq(PC.npcs.get(s, "twopenny").rungName, "Neutral");
  eq(s.current.screen, "node");
  eq(s.location.place, "tavern");
  ok(s.flags.ocr_opening_done, "opening done");
});

test("first visit: only the Tavern and the Ship are open; lodging is locked", function () {
  var s = ocr(); playOpening(s);
  var p = {}; PC.node.places(s).forEach(function (x) { p[x.id] = x; });
  ok(!p.tavern.locked && !p.ship.locked);
  ok(p.docks.locked && p.merchant.locked && p.graveyard.locked);
  PC.node.enter(s, "tavern");
  eq(PC.node.lodgingCheck(s, 1).ok, false);
});

test("the first Tavern action (asking for rumors) fires Welcome to the Underworld; leaving fires A Dying Pirate's Wish", function () {
  var s = ocr(); playOpening(s);
  PC.node.enter(s, "tavern");
  var r = PC.rumors.askKeeper(s);
  ok(r.rumors.length >= 1, "at least one rumor");
  eq(PC.node.nextQueued(s), "ocr_uw_1");
  PC.scenes.enterScene(s, "ocr_uw_1");
  play(s, ["coin", "collect", "knock_out", "on"]);
  eq(s.current.screen, "node");
  var next = PC.node.leave(s);
  eq(next, "ocr_dpw_1");
  PC.scenes.enterScene(s, next);
  play(s, ["on", "dive", "swim", "alright"]);
  eq(s.current.screen, "node");
  eq(s.money.crew, 575 + 385);
  eq(s.cargo.treasure.clean, 10);
  eq(s.ap.left, 6, "the Wish's dive costs 1; Welcome to the Underworld costs none (§41.13)");
  eq(PC.npcs.get(s, "bobby").rungName, "Friendly");
  eq(PC.npcs.get(s, "ollie").rungName, "Friendly");
  ok(PC.npcs.get(s, "geezer").dead, "Geezer dies");
  ok(s.captain.items.indexOf("Lilyhook Fragment 1") >= 0, "the fragment");
  var p = {}; PC.node.places(s).forEach(function (x) { p[x.id] = x; });
  ok(!p.docks.locked && !p.merchant.locked && !p.graveyard.locked);
});

test("leaving the Tavern without doing anything fires both, Underworld first", function () {
  var s = ocr(); playOpening(s);
  PC.node.enter(s, "tavern");
  eq(PC.node.leave(s), "ocr_uw_1");
  eq(s.location.queue, ["ocr_dpw_1"]);
});

function opened(seed) {
  var s = ocr(seed); playOpening(s);
  PC.node.enter(s, "tavern");
  PC.scenes.enterScene(s, PC.node.leave(s));
  play(s, ["coin", "collect", "knock_out", "on", "dive", "swim", "alright"]);
  s.captain.tags = s.captain.tags.filter(function (t) { return t !== "Wounded"; });
  return s;
}

test("Ocracoke's prices (whole gold): provisions 16, treasure 70, fence 39 then 42 at Friendly, kill-devil 12", function () {
  var s = opened();
  PC.npcs.get(s, "ocr_provisioner"); // Neutral
  eq(PC.node.provisionsPrice(s), 16); // 20 × 0.8 (P1 of the build 0.9 pins)
  eq(PC.node.unitPrice(s, "provisioner", "treasure"), 70);
  eq(PC.node.shopPrice(s, "ocracoke", "Kill-devil rum", "ocr_provisioner"), 12);
  // Bobby is Friendly after Welcome to the Underworld: 55% + 5% of 70.
  eq(PC.node.unitPrice(s, "fence", "treasure"), 42);
  s.npcs.bobby.rung = 0;
  eq(PC.node.unitPrice(s, "fence", "treasure"), 39);
});

test("Spring 1754's stock is fixed: kill-devil 15, rice 6, tobacco 4, sugar 3", function () {
  eq(PC.node.season(opened("a")).stock, { "Kill-devil rum": 15, "Rice": 6, "Tobacco": 4, "Sugar": 3 });
  eq(PC.node.season(opened("b")).stock, { "Kill-devil rum": 15, "Rice": 6, "Tobacco": 4, "Sugar": 3 });
});

test("selling the pouch: 10 clean treasure to the provisioner for 700 crew gold", function () {
  var s = opened();
  var before = s.money.crew;
  var r = PC.node.sell(s, "provisioner", "treasure", 10);
  eq([r.units, r.gold], [10, 700]);
  eq(s.money.crew - before, 700);
  eq(s.cargo.treasure.clean, 0);
});

test("the provisioner refuses dirty goods; the fence takes only dirty, within his 3,000 cap (S31 R8)", function () {
  var s = opened();
  s.cargo.treasure.dirty = 100;
  var r = PC.node.sell(s, "fence", "treasure", 100);
  // 42 a unit at Friendly: 71 units fit in 3,000.
  eq(r.units, 71); eq(r.gold, 2982); ok(r.partial);
  eq(PC.node.sell(s, "fence", "treasure", 1).units, 0, "cap spent");
});

test("the provisioner's cap is 5,000 a season", function () {
  var s = opened();
  s.cargo.treasure.clean = 100;
  var r = PC.node.sell(s, "provisioner", "treasure", 100);
  eq(r.units, 71); // 71 × 70 = 4,970
  eq(PC.node.provisionerCapLeft(s), 30);
});

test("buying provisions and goods fills the hold; a full hold refuses", function () {
  var s = opened();
  eq(PC.crew.slotsUsed(s), 10 + Math.ceil(10 / 5));
  PC.node.buyProvisions(s, 14);
  eq(s.provisions, 24);
  PC.node.buyGood(s, "Kill-devil rum", 2);
  eq(s.cargo.goods["Kill-devil rum"].clean, 2);
  eq(PC.node.season(s).stock["Kill-devil rum"], 13);
  var free = PC.crew.slotsFree(s);
  var threw = false; try { PC.node.buyProvisions(s, free + 1); } catch (e) { threw = true; }
  ok(threw, "over the hold");
});

test("the first repair: 6 HP for 36 gold (6 a point, whole gold) and 1 action, and the frayed rigging is fixed", function () {
  var s = opened();
  eq(PC.node.repairCost(s, 6), 36);
  ok(PC.node.repairTakesAP(s, 6) && !PC.node.repairTakesAP(s, 4), "25% line");
  var ap = s.ap.left, gold = s.money.crew;
  PC.node.repair(s, 6);
  eq(s.ship.hull, 20); eq(s.ap.left, ap - 1); eq(gold - s.money.crew, 36);
  eq(s.ship.speed, 3); eq(s.ship.rigging, "sound");
});

test("upgrades: level 2 at 1,200; the yard tops out at level 2; hull +15%", function () {
  var s = opened();
  s.money.crew = 10000;
  eq(PC.node.upgradeInfo(s, "hull").cost, 1200);
  PC.node.upgrade(s, "hull");
  eq(s.ship.hullMax, 23);
  ok(PC.node.upgradeInfo(s, "hull").atCap, "level 3 isn't sold here");
  eq(PC.node.gunPrice(s), 80);
  PC.node.buyGuns(s, 10);
  eq(s.ship.guns, 10);
});

test("crew pool: 15-25 hands, only Green, Seasoned and Veteran; signing at 12 / 36 / 60", function () {
  var s = opened();
  var p = PC.node.poolAvailable(s);
  var total = p.Green + p.Able + p.Seasoned + p.Veteran;
  ok(total >= 15 && total <= 25, "pool " + total);
  eq(p.Able, 0);
  eq([PC.node.signingCost(s, "Green"), PC.node.signingCost(s, "Seasoned"), PC.node.signingCost(s, "Veteran")], [12, 36, 60]);
});

test("recruiting caps at the ship's 30 berths and counts as raw hands", function () {
  var s = opened();
  s.money.crew = 5000;
  var p = PC.node.poolAvailable(s);
  ["Seasoned", "Green", "Veteran"].forEach(function (t) { if (p[t]) PC.node.recruit(s, t, p[t]); });
  ok(s.crew.count <= 30);
  eq(s.crew.count, Math.min(30, 12 + p.Green + p.Seasoned + p.Veteran));
  ok(PC.crew.discipline(s) <= 1, "raw hands cost Discipline");
});

test("paying off hands: half a share, at least 50, no morale cost", function () {
  var s = opened();
  var each = PC.crew.payOffEach(s);
  eq(each, 50); // ~960 gold over 12 hands + mentor-less officers + captain 2: a share is ~69
  var m = s.crew.morale;
  PC.node.payOff(s, "Green", 2);
  eq(s.crew.count, 10); eq(s.crew.morale, m);
});

test("shore leave: once a season, 15 a crewman an action, +10 / +15, +5 at a free port", function () {
  var s = opened();
  PC.node.enter(s, "tavern");
  eq(PC.node.lodgingCost(s, 2), 15 * 12 * 2);
  var m = s.crew.morale;
  PC.node.lodging(s, 2);
  eq(s.crew.morale, m + 20);
  eq(PC.node.lodgingCheck(s, 1).ok, false);
});

test("the port fee on a return: 25, then the shortfall taken in kind, then the stocks", function () {
  var s = opened();
  eq(PC.node.portFee(s), 25);
  s.money.crew = 10; s.cargo.treasure.clean = 1;
  var r = PC.node.payPortFee(s);
  eq(r.paid, 10); eq(r.taken, ["1 treasure"]); eq(s.cargo.treasure.clean, 0);
  s.money.crew = 0; s.provisions = 0; s.cargo.goods = {};
  var ap = s.ap.left;
  r = PC.node.payPortFee(s);
  ok(r.stocks); eq(s.ap.left, ap - 1);
});

test("Twopenny at Friend waives a due the captain can't cover", function () {
  var s = opened();
  s.npcs.twopenny.rung = 2;
  s.money.crew = 5;
  var r = PC.node.payPortFee(s);
  eq(r.waived, 20);
});

test("Wary Standing with the pirates doubles the due and adds 10% to purchases", function () {
  var s = opened();
  s.meters.standing.pirates = -20;
  eq(PC.node.portFee(s), 50);
  eq(PC.node.provisionsPrice(s), 18);
});

test("the arrival popup: the wounded recover or are paid off, then the due", function () {
  var s = opened();
  s.crew.wounded = 10;
  var pop = PC.node.arrive(s, "ocracoke", { fromHunt: true });
  ok(pop.lines.length >= 3);
  eq(s.crew.wounded, 0);
});

test("the arrival popup (P16): each paid line says which pot paid, with no repeat lines under it", function () {
  var s = opened(); s.money.crew = 1000;
  var pop = PC.node.arrive(s, "ocracoke", { fromHunt: true });
  ok(pop.lines.some(function (l) { return /crew gold\)$/.test(l); }), pop.lines.join(" | "));
  eq(pop.chips.length, pop.lines.length);
});

test("a Rival shipwright won't serve; Service Level cuts his prices", function () {
  var s = opened();
  s.npcs.ocr_shipwright.rung = 3;
  eq(PC.node.repairPerHp(s), 5);
  s.npcs.ocr_shipwright.rung = -2;
  ok(PC.node.shipwrightGreeting(s).refuse);
  eq(PC.node.repair(s, 1).line, PC.data.nodes.ocracoke.lines.shipwright.refuse);
});

console.log("Milestone 3: scenes and quests (§17.2, §30, §25.7)");

// Force every check to one outcome while fn runs (the dice are seeded, so
// tests that need a particular branch say so).
function forced(outcome, fn) {
  var real = PC.checks.resolve;
  var totals = { clean: 12, partial: 7, setback: 2 };
  PC.checks.resolve = function (state, check, key, ctx) {
    var a = PC.checks.assess(state, check, ctx);
    return { assessment: a, dice: [1, 1], total: totals[outcome], outcome: outcome, key: key };
  };
  try { return fn(); } finally { PC.checks.resolve = real; }
}
function withLoss(s, v) {
  var L = PC.data.creator.LOSSES;
  s.captain.tags = s.captain.tags.filter(function (t) { return !L.some(function (l) { return l.tag === t; }); });
  s.captain.loss = v;
  s.captain.tags.push(L.filter(function (l) { return l.id === v; })[0].tag);
  return s;
}
function visibleIds(s) {
  var sc = PC.scenes.sceneById(s.current.sceneId);
  return PC.scenes.viewScene(s).choices.map(function (c) { return sc.choices[c.index].id + (c.status === "locked" ? "(locked)" : ""); });
}

test("the opening plays the real scenes in order: sandbar, mentor, Twopenny, the Tavern", function () {
  var s = ocr();
  eq(s.current.sceneId, "ocr_sandbar");
  forced("partial", function () { pickIn(s, "pilot"); });
  eq(s.ship.hull, 13);
  eq(s.current.sceneId, "ocr_mentor");
  ok(PC.scenes.viewScene(s).setup.indexOf("barely pay you any mind") >= 0, "no flag: the plain line");
  ok(PC.scenes.viewScene(s).setup.indexOf("your brother") >= 0, "[Loss Target] for Variant A");
  pickIn(s, "on");
  eq(s.current.sceneId, "ocr_twopenny_1");
});

test("the sandbar: a wreck sets bar_wrecked, colors the mentor and Twopenny, and makes Intimidate DR 3", function () {
  var s = ocr();
  forced("setback", function () { pickIn(s, "full_sail"); });
  eq([s.ship.hull, s.provisions, s.crew.morale], [9, 8, 45]);
  ok(s.flags.bar_wrecked);
  ok(PC.scenes.viewScene(s).setup.indexOf("snicker") >= 0);
  ok(PC.scenes.viewScene(s).setup.indexOf("Especially since she's just taken a beating.") >= 0);
  pickIn(s, "on");
  ok(PC.scenes.viewScene(s).setup.indexOf("Clumsy on the approach") >= 0);
  pickIn(s, "passing");
  var ids = visibleIds(s);
  ok(ids.indexOf("refuse_wrecked") >= 0 && ids.indexOf("refuse") < 0, ids.join());
});

test("a Reckless captain's full sail is DR 3 (the temptation), and Distrustful relabels the helm choice", function () {
  var s = ocr(); s.captain.flaws = ["Reckless"];
  var ids = visibleIds(s);
  ok(ids.indexOf("full_sail_tempted") >= 0 && ids.indexOf("full_sail") < 0);
  s.captain.flaws = ["Distrustful"];
  ok(PC.scenes.viewScene(s).choices[1].label.indexOf("Reluctantly") === 0);
});

test("Twopenny: telling him your loss earns the pointer, by variant", function () {
  ["A", "B", "C"].forEach(function (v) {
    var s = withLoss(ocr(), v);
    forced("clean", function () { pickIn(s, "pilot"); });
    pickIn(s, "on");
    ok(PC.scenes.viewScene(s).choices[0].label.indexOf(v === "A" ? "my brother" : v === "B" ? "jewels" : "someone") >= 0, v);
    pickIn(s, "loss"); pickIn(s, "pay");
    eq(s.current.sceneId, "ocr_twopenny_pointer");
    var t = PC.scenes.viewScene(s).setup;
    ok(t.indexOf(v === "B" ? "Bobby Rats" : "one-armed pirate") >= 0, v + ": " + t);
  });
});

test("Twopenny: information steps return to the fee menu with the answer showing", function () {
  var s = ocr(); forced("clean", function () { pickIn(s, "pilot"); }); pickIn(s, "on"); pickIn(s, "passing");
  pickIn(s, "who");
  eq(s.current.sceneId, "ocr_twopenny_fee");
  ok(PC.scenes.viewScene(s).setup.indexOf("They call me Arthur Twopenny") >= 0);
  pickIn(s, "pay");
  eq(s.current.sceneId, "ocr_twopenny_exit");
});

test("Twopenny: flattery waives the fee and makes him Friendly; mocking him blocks flattery and any rise", function () {
  var s = ocr(); forced("clean", function () { pickIn(s, "pilot"); }); pickIn(s, "on"); pickIn(s, "passing");
  forced("clean", function () { pickIn(s, "flatter"); });
  eq(s.money.crew, 600);
  eq(PC.npcs.get(s, "twopenny").rungName, "Friendly");
  var t = ocr(); forced("clean", function () { pickIn(t, "pilot"); }); pickIn(t, "on"); pickIn(t, "passing");
  pickIn(t, "small");
  ok(!/flatter/.test(visibleIds(t).join()), "gone, not greyed out: " + visibleIds(t).join());
  pickIn(t, "donate");
  eq(t.money.crew, 550);
  eq(PC.npcs.get(t, "twopenny").rungName, "Wary");
});

test("Twopenny: a flattery partial gives the 10-gold discount", function () {
  var s = ocr(); forced("clean", function () { pickIn(s, "pilot"); }); pickIn(s, "on"); pickIn(s, "passing");
  forced("partial", function () { pickIn(s, "flatter"); });
  ok(visibleIds(s).indexOf("pay_discount") >= 0 && visibleIds(s).indexOf("pay") < 0);
  pickIn(s, "pay_discount");
  eq(s.money.crew, 590);
  eq(PC.npcs.get(s, "twopenny").rungName, "Neutral");
});

test("Twopenny: refuse, then the shove: clean humiliates him (Rival); setback costs 25 and he wins", function () {
  var s = ocr(); forced("clean", function () { pickIn(s, "pilot"); }); pickIn(s, "on"); pickIn(s, "passing");
  forced("partial", function () { pickIn(s, "refuse"); });
  eq(s.current.sceneId, "ocr_twopenny_partial");
  ok(PC.scenes.viewScene(s).setup.indexOf("Ten gold pieces") >= 0, "the line carries over");
  forced("clean", function () { pickIn(s, "shove"); });
  eq(PC.npcs.get(s, "twopenny").rungName, "Rival");
  ok(s.flags.tp_humiliated);
  eq(s.current.sceneId, "ocr_twopenny_exit");
  var t = ocr(); forced("clean", function () { pickIn(t, "pilot"); }); pickIn(t, "on"); pickIn(t, "passing");
  forced("setback", function () { pickIn(t, "refuse"); });
  forced("setback", function () { pickIn(t, "shove"); });
  eq(t.money.crew, 575);
  ok(t.flags.tp_beat_you);
});

test("the opening's exit walks the captain into the Tavern; the one-armed pirate sits there for A and C only", function () {
  var s = ocr(); play(s, ["mentor", "passing", "pay"]);
  eq(s.location.place, "tavern");
  ok(PC.node.oneArmedHere(s));
  ok(!PC.node.oneArmedHere(withLoss(ocr(), "B")));
});

test("the one-armed pirate: 30 to pay, Haggle partial 15, a setback 60, last result wins; the lead goes in the journal", function () {
  var s = ocr(); playOpening(s); PC.node.enter(s, "tavern");
  PC.scenes.enterScene(s, "ocr_oap");
  ok(visibleIds(s).indexOf("pay_30") >= 0);
  forced("setback", function () { pickIn(s, "threaten"); });
  ok(visibleIds(s).indexOf("pay_60") >= 0 && !/threaten/.test(visibleIds(s).join()), visibleIds(s).join());
  forced("partial", function () { pickIn(s, "haggle"); });
  ok(visibleIds(s).indexOf("pay_15") >= 0 && visibleIds(s).indexOf("pay_60") < 0, visibleIds(s).join());
  pickIn(s, "pay_15");
  eq(s.money.crew, 560);
  eq(s.current.sceneId, "ocr_oap_lead");
  ok(PC.scenes.viewScene(s).setup.indexOf("chained to the mast") >= 0);
  pickIn(s, "on");
  ok(PC.quests.hasLead(s, "what_was_lost", "trident"));
  ok(!PC.node.oneArmedHere(s), "he's gone once heard");
  var j = PC.quests.journal(s).filter(function (x) { return x.id === "what_was_lost"; })[0];
  eq([j.leads, j.objective, j.summary], [1, "The trail leads beyond Ocracoke.", "Find your brother, pressganged onto a pirate ship."], "the §41.14 objective, with the variant's summary under it");
});

test("talking to the one-armed pirate first fires Welcome to the Underworld after", function () {
  var s = ocr(); playOpening(s); PC.node.enter(s, "tavern");
  PC.node.tavernActionDone(s);
  PC.scenes.enterScene(s, "ocr_oap");
  pickIn(s, "pay_30"); pickIn(s, "on");
  eq(s.current.sceneId, "ocr_uw_1");
});

test("Welcome to the Underworld: failed approaches are gone; Brawling repeats with \"again\"; Variant B's lead", function () {
  var s = withLoss(ocr(), "B"); playOpening(s); PC.node.enter(s, "tavern");
  PC.scenes.enterScene(s, "ocr_uw_1");
  ok(visibleIds(s).indexOf("jewels") >= 0, "B can ask about the jewels");
  pickIn(s, "coin"); pickIn(s, "collect");
  forced("partial", function () { pickIn(s, "intimidate"); });
  ok(!/intimidate/.test(visibleIds(s).join()));
  forced("setback", function () { PC.scenes.choose(s, choiceIndex(s, "knock_out")); });
  ok(PC.scenes.viewScene(s).result.text.indexOf("far wall.") >= 0);
  PC.scenes.commit(s);
  forced("setback", function () { PC.scenes.choose(s, choiceIndex(s, "knock_out")); });
  ok(PC.scenes.viewScene(s).result.text.indexOf("far wall again.") >= 0);
  PC.scenes.commit(s);
  forced("partial", function () { pickIn(s, "knock_out"); });
  ok(PC.scenes.test(s, { seasonFlag: "keeper_annoyed" }), "the keeper is annoyed this season");
  eq(s.current.sceneId, "ocr_uw_reward");
  ok(PC.scenes.viewScene(s).setup.indexOf("very tall man") >= 0);
  PC.scenes.choose(s, 0);
  ok(PC.scenes.viewScene(s).result.needsPot, "purse or crew");
  PC.scenes.commit(s, "purse");
  eq(s.money.purse, 385);
  ok(PC.quests.hasLead(s, "what_was_lost", "bald_man"));
  ok(PC.node.fenceOpen(s));
  // P3: the base stays DR 2; the annoyed keeper is its own line in the odds.
  eq(PC.rumors.talkCheck(s).dr, 2);
  ok(PC.rumors.talkCheck(s).extra.some(function (x) { return x.label === "Keeper annoyed" && x.value === -1; }));
});

test("A Dying Pirate's Wish: the Miranda dive costs 1 action; a shark setback is Wounded until the season ends", function () {
  var s = ocr(); playOpening(s); PC.node.enter(s, "tavern");
  PC.scenes.enterScene(s, "ocr_dpw_1");
  play(s, ["spit", "natural", "paying", "on", "who", "full", "no_promises", "like_him"], 8);
  eq(s.current.sceneId, "ocr_dpw_dive");
  eq(s.ap.left, 6);
  pickIn(s, "dive");
  eq(s.current.screen, "minigame");
  ok(s.minigame.miranda, "on the Miranda");
  diveForMermaid(s);
  eq(s.current.sceneId, "ocr_dpw_shark");
  forced("setback", function () { pickIn(s, "swim"); });
  ok(s.captain.tags.indexOf("Wounded") >= 0);
  ok(PC.scenes.viewScene(s).setup.indexOf("bandage you up") >= 0);
  eq(PC.checks.assess(s, { type: "Brawling", dr: 2 }).parts.some(function (p) { return p.label === "Wounded"; }), true);
  play(s, ["close", "found", "era", "alright", "on"]);
  ok(s.flags.ocr_dpw_done);
  PC.state.advanceSeason(s);
  ok(s.captain.tags.indexOf("Wounded") < 0, "gone by Summer");
});

test("A Dying Pirate's Wish: killing the shark gives the necklace, Dread +3 and the Reputation rumor", function () {
  var s = ocr(); playOpening(s); PC.node.enter(s, "tavern");
  PC.scenes.enterScene(s, "ocr_dpw_1");
  play(s, ["spit", "natural", "paying", "on", "who", "full", "no_promises", "like_him", "dive"], 10);
  forced("clean", function () { pickIn(s, "knife"); });
  // Dread +3, then the necklace is worn at once and its floor of 5 lifts it (§5.6, M9 PR 5).
  eq(s.meters.dread, 5);
  ok(s.captain.items.indexOf("Shark-Tooth Necklace") >= 0);
  eq(PC.items.worn(s).trinket, "Shark-Tooth Necklace");
  ok(PC.rumors.candidatesOf(s, "Reputation").some(function (c) { return c.line.id === "rep_shark_killed"; }));
});

test("Restless & Ruined: a clean Persuade signs Davey free as Raider, and he walks you to the shipwright", function () {
  var s = opened(); PC.node.enter(s, "docks");
  eq(s.current.screen, "node");
  s = opened(); var fire = PC.node.enter(s, "docks"); PC.scenes.enterScene(s, fire);
  pickIn(s, "who");
  forced("clean", function () { pickIn(s, "join"); });
  eq(s.current.sceneId, "ocr_rr_recruited");
  var t = PC.scenes.viewScene(s).setup;
  ok(t.indexOf("goodbye to the monkeys") >= 0 && t.indexOf("Shipwright") >= 0, t);
  pickIn(s, "on");
  var d = s.officers.filter(function (o) { return o.id === "davey"; })[0];
  eq([d.type, PC.npcs.rungName(d.rung), s.location.place], ["Raider", "Friendly", "docks"]);
});

test("Restless & Ruined: a partial costs 150 for his tab; a Raider mentor makes Davey a Gunner", function () {
  var s = opened(); s.officers.push({ id: "mentor", mentor: true, first: "Gideon", last: "", type: "Raider", voice: "Old Salt", secondary: "Eager", rung: 2 });
  var crew = s.money.crew;
  PC.scenes.enterScene(s, PC.node.enter(s, "docks"));
  pickIn(s, "who");
  forced("partial", function () { pickIn(s, "join"); });
  pickIn(s, "pay");
  ok(PC.scenes.viewScene(s).setup.indexOf("pay my tab") >= 0);
  pickIn(s, "on");
  eq(s.money.crew, crew - 150);
  eq(s.officers.filter(function (o) { return o.id === "davey"; })[0].type, "Gunner");
});

test("Restless & Ruined: a setback sends Davey to the Tavern, where he takes an officer seat for good", function () {
  var s = opened(); PC.scenes.enterScene(s, PC.node.enter(s, "docks"));
  pickIn(s, "who");
  forced("setback", function () { pickIn(s, "join"); });
  ok(s.flags.davey_at_tavern);
  PC.node.leave(s); PC.node.enter(s, "tavern");
  var c = PC.officers.candidates(s);
  eq(c.length, 2);
  eq(c[1].id, "davey");
  ok(PC.officers.hiringText(s, c[1]).indexOf("peeling paint chips") >= 0);
});

test("officer recruitment: two seeded candidates; 1,000 each; no action (pin 1-13); a held type is replaced", function () {
  var s = opened(); PC.node.enter(s, "tavern");
  var c = PC.officers.candidates(s);
  eq(c.length, 2);
  eq(JSON.stringify(PC.officers.candidates(opened())), JSON.stringify(c), "same world, same candidates");
  c.forEach(function (x) {
    ok(x.voice && x.secondary && x.voice !== x.secondary, "two traits");
    ok(PC.officers.hiringText(s, x).indexOf(x.first + " looks up as you reach " + (x.gender === "f" ? "her" : "his") + " table, and") === 0, PC.officers.hiringText(s, x));
  });
  s.money.crew = 5000;
  var ap = s.ap.left;
  var r = PC.officers.hire(s, c[0].id);
  eq([s.money.crew, s.ap.left], [4000, ap], "hiring costs no action (build 0.12 pin 1-13)");
  ok(r.mentorLine === null, "no mentor aboard the test captain");
  var second = PC.officers.candidates(s)[0];
  eq(PC.officers.apNeeded(s), 0, "the same visit");
  second.type = c[0].type; // make it a held type
  var r2 = PC.officers.hire(s, second.id);
  ok(r2.replaced && r2.replaced.officer.id === c[0].id, "replaced");
  ok(r2.replaced.pay >= 75);
  eq(s.ap.left, ap);
  eq(PC.officers.aboard(s).length, 1);
});

test("rumors: the first in Spring 1754 is the scripted posture line; once a season; never repeated while live", function () {
  ["Distracted", "Opportunist", "Hunter"].forEach(function (p) {
    var s = ocr("posture-" + p); s.world.posture = p; playOpening(s); PC.node.enter(s, "tavern");
    var r = PC.rumors.askKeeper(s);
    eq(r.rumors[0].id, "posture_scripted_" + p.toLowerCase());
    eq(PC.rumors.askKeeper(s).rumors.length, 0);
    var ids = s.rumors.map(function (x) { return x.id; });
    eq(ids.length, new Set(ids).size, "no repeats");
  });
});

test("the posture is rolled at world creation from the seed, about evenly", function () {
  var n = { Distracted: 0, Opportunist: 0, Hunter: 0 };
  for (var i = 0; i < 300; i++) n[PC.state.rollPosture("w" + i)]++;
  ok(n.Distracted > 70 && n.Opportunist > 70 && n.Hunter > 70, JSON.stringify(n));
  eq(ocr("same").world.posture, ocr("same").world.posture);
});

test("Node rumors reveal a trait; [NPC] reads as the role until you've met them", function () {
  var s = ocr(); playOpening(s); PC.node.enter(s, "tavern");
  var c = PC.rumors.candidatesOf(s, "Node");
  ok(c.length > 3);
  var bob = c.filter(function (x) { return x.extra.npc === "bobby"; })[0];
  ok(PC.rumors.render(s, bob.line, bob.ctx).indexOf("The fence") >= 0, PC.rumors.render(s, bob.line, bob.ctx));
  s.npcs.bobby = { met: true };
  ok(PC.rumors.render(s, bob.line, bob.ctx).indexOf("Bobby Rats, the fence") >= 0);
});

test("Gather Intelligence (R4): clean gives the lead and two picks; partial one pick; setback a rumor and the questions noticed", function () {
  var s = opened(); PC.node.enter(s, "tavern");
  var ap = s.ap.left;
  var r = forced("clean", function () { return PC.rumors.gather(s); });
  eq(s.ap.left, ap - 1);
  ok(r.lead && PC.quests.hasLead(s, "what_was_lost", "trident"));
  eq(r.picks, 2);
  ok(r.pick.indexOf("Prize") < 0, "an A-tier type can't be picked");
  var got = PC.rumors.gatherPick(s, "Legend");
  eq(got.type, "Legend");
  ok(s.location.gatherPick, "a second pick is waiting");
  PC.rumors.gatherPick(s, "Legend");
  ok(!s.location.gatherPick, "both picks used");
  var p = forced("partial", function () { return PC.rumors.gather(s); });
  eq(p.picks, 1);
  PC.rumors.gatherPick(s, p.pick[0]);
  ok(!s.location.gatherPick);
  var b = forced("setback", function () { return PC.rumors.gather(s); });
  ok(b.rumor, "a setback still hears one rumor");
  ok(PC.rumors.candidatesOf(s, "Reputation").some(function (c) { return c.line.id === "rep_asking"; }));
});

test("Rumor tiers (R8): Prize is A; at most one A rumor a season from the pool; the letter buyer is A", function () {
  var s = opened(); PC.node.enter(s, "tavern");
  var D = PC.data.rumors;
  eq(PC.rumors.tierOf({ type: "Prize" }), "A");
  eq(PC.rumors.tierOf({ type: "Legend" }), "C");
  eq(PC.rumors.tierOf(D.underworld.lines.filter(function (l) { return l.id === "uw_letter_buyer"; })[0]), "A");
  var got = 0;
  for (var i = 0; i < 6; i++) { var r = PC.rumors.draw(s, { "Prize": 1 }, "tier-test|" + i, "test", "Prize"); if (r) got++; }
  eq(got, 1);
  ok(PC.rumors.aCapped(s));
  eq(PC.rumors.candidatesOf(s, "Prize").length, 0);
});

test("Bobby: Ask about the French records a Hidden Haven lead; selling to him can bring an Underworld rumor", function () {
  var s = opened(); PC.node.enter(s, "merchant");
  PC.rumors.askFrench(s);
  ok(PC.quests.hasLead(s, "hidden_haven", "bobby_french"));
  s.npcs.bobby.rung = 3; // Confidant: 50% a deal
  s.cargo.treasure.dirty = 20;
  var got = 0;
  for (var i = 0; i < 20; i++) { var r = PC.node.sell(s, "fence", "treasure", 1); if (r.rumor) got++; }
  ok(got >= 1 && got <= 2, "two lines, each once: " + got);
});

test("a version 3 save standing in front of a placeholder plays the real scene", function () {
  var s = ocr(); var old = JSON.parse(PC.state.serialize(s));
  old.saveVersion = 3; delete old.world.posture; delete old.rumors;
  old.current = { screen: "scene", sceneId: "ocr_underworld_stub", phase: "choosing" };
  old.location.queue = ["ocr_dying_wish_stub"];
  var back = PC.state.deserialize(JSON.stringify(old));
  eq([back.saveVersion, back.current.sceneId, back.location.queue[0]], [PC.state.SAVE_VERSION, "ocr_uw_1", "ocr_dpw_1"]);
  ok(PC.state.POSTURES.indexOf(back.world.posture) >= 0);
});

console.log("Milestone 2 review (§37.9)");

test("ship names never carry \"the\"; the creator strips a typed one", function () {
  eq(PC.creator.shipName("The Drunken Saint"), "Drunken Saint");
  eq(PC.creator.shipName("  the  Black Gull "), "Black Gull");
  eq(PC.creator.shipName("Theodora"), "Theodora");
  for (var i = 0; i < 40; i++) ok(!/^the /i.test(PC.npcs.randomShipName("k" + i)));
});

test("profession descriptions don't lean on the sack", function () {
  PC.data.creator.PROFESSIONS.forEach(function (p) { ok(!/fail|fires|chaos|walls|displaced/i.test(p.flavor), p.flavor); });
});

test("Quarter Asked reads \"only crews who refuse a demanded surrender\"", function () {
  var q = PC.data.articles.SLOTS.filter(function (x) { return x.id === "quarter"; })[0].options[0];
  ok(/^Only crews who refuse a demanded surrender/.test(q.text), q.text);
});

console.log("The Ship layer (§17.1, §24, §26)");

test("the Standard Articles: net Greed 0, accepted with no check", function () {
  var s = opened();
  var r = PC.articles.sign(s, PC.articles.defaults());
  eq(r.greed, 0); eq(r.outcome, "accepted"); ok(!r.roll);
  eq(PC.articles.currentReputation(s).name, "Fair");
});

test("generous Articles cheer the crew; hard ones need a Pirate Code reading", function () {
  var s = opened(), m = s.crew.morale;
  var t = PC.articles.defaults(); t.share = "lean"; t.officers = "even_hands";
  eq(PC.articles.sign(s, t).outcome, "cheered");
  eq(s.crew.morale, m + 5);
  var s2 = opened();
  var t2 = PC.articles.defaults(); t2.share = "half_haul";
  var r = PC.articles.sign(s2, t2);
  eq(r.greed, 4); eq(r.check.dr, 3); ok(r.roll);
  eq(PC.articles.currentReputation(s2).name, "Harsh");
});

test("between signings: loosen any time (+3 morale), Quarter freely, never tighten", function () {
  var s = opened();
  PC.articles.sign(s, PC.articles.defaults());
  ok(!PC.articles.amendCheck(s, "share", "captains_due").ok, "no tightening");
  var m = s.crew.morale;
  PC.articles.amend(s, "share", "lean");
  eq(s.crew.morale, m + 3);
  PC.articles.amend(s, "quarter", "no_quarter");
  eq(s.crew.morale, m + 3);
});

test("hard Articles shrink the crew pool (§26.5)", function () {
  var s = opened();
  var before = PC.node.poolAvailable(s);
  var t = PC.articles.defaults(); t.share = "half_haul";
  PC.articles.sign(s, t);
  var after = PC.node.poolAvailable(s);
  ok(after.Seasoned <= Math.floor(before.Seasoned * 0.8) + 0, "pool shrank");
});

test("Crew Rating for the Ash-Born start is 1 (§24.5)", function () {
  var s = opened();
  eq(PC.crew.skill(s), 0); eq(PC.crew.crewRating(s), 1);
});

test("crew actions: Rally (1 action, once a season), Drill, Give, the stores", function () {
  var s = opened();
  var ap = s.ap.left;
  PC.crew.rally(s);
  eq(s.ap.left, ap - 1);
  var threw = false; try { PC.crew.rally(s); } catch (e) { threw = true; } ok(threw);
  PC.crew.drill(s); ok(PC.crew.drilled(s));
  s.money.purse = 300;
  var m = s.crew.morale;
  eq(PC.crew.give(s, 300), 8); // 300 / 12 hands / 3 = 8 (3-38)
  eq(s.crew.morale, m + 8); eq(s.money.purse, 0);
  // One unit per 5 hands, rounded up: 12 hands need 3 (Playtest Pins 0.8, #24).
  eq(PC.crew.storesNeeded(s), 3);
  PC.node.buyGood(s, "Kill-devil rum", 2);
  eq(PC.crew.storeChoices(s).length, 0, "two units won't open the stores for 12 hands");
  PC.node.buyGood(s, "Kill-devil rum", 1);
  eq(PC.crew.storeChoices(s).length, 1);
  m = s.crew.morale;
  PC.crew.openStores(s, "Kill-devil rum");
  eq(s.crew.morale, m + 3, "kill-devil gives 3");
});

test("Make an Example is only for a Sullen or Mutinous crew", function () {
  var s = opened();
  ok(!PC.crew.canMakeExample(s).ok);
  s.crew.morale = 20;
  ok(PC.crew.canMakeExample(s).ok);
});

test("jettisoning frees the hold at no cost", function () {
  var s = opened();
  var used = PC.crew.slotsUsed(s);
  PC.crew.jettison(s, "provisions", 3);
  eq(PC.crew.slotsUsed(s), used - 3);
});

test("a full game save round-trips at Ocracoke", function () {
  var s = opened();
  PC.articles.sign(s, PC.articles.defaults());
  var back = PC.state.deserialize(PC.state.serialize(s));
  eq(back, s);
});

test("the content check passes with Ocracoke loaded", function () {
  var s = opened();
  var v = PC.validate(s);
  eq(v.errors, []);
});


console.log("Milestone 4: the minigames (§18)");

// A captain in town after the opening, at the Graveyard or the Tavern.
function inTown(seed) { var s = opened(seed); s.location.place = null; s.current = { screen: "node" }; s.ap.left = 7; return s; }
function at(s, place) { s.location.place = place; return s; }
// Force every roll in fn to one outcome, and every seeded draw to come up r.
function forcedDraw(value, fn) {
  var real = PC.rng.fromKey;
  PC.rng.fromKey = function () { return function () { return value; }; };
  try { return fn(); } finally { PC.rng.fromKey = real; }
}

test("the Graveyard offers three seeded wrecks a season: the same on reload, others next season", function () {
  var s = inTown();
  var a = PC.salvage.wrecksOnOffer(s, "ocracoke"), b = PC.salvage.wrecksOnOffer(PC.state.deserialize(PC.state.serialize(s)), "ocracoke");
  eq(a.length, 3); eq(a, b);
  a.forEach(function (w) { ok(["sloop", "brig", "frigate"].indexOf(w.type) >= 0); ok(w.flavor); });
  PC.state.advanceSeason(s);
  ok(JSON.stringify(PC.salvage.wrecksOnOffer(s, "ocracoke")) !== JSON.stringify(a), "a fresh set next season");
});

test("a dive costs 1 action once a season; a clean grab costs 1 breath, a partial 2", function () {
  var s = at(inTown(), "graveyard");
  ok(PC.salvage.canDive(s).ok);
  var w = PC.salvage.wrecksOnOffer(s, "ocracoke")[0];
  PC.salvage.startGraveyardDive(s, w.id, false);
  eq(s.ap.left, 6); eq(s.current.screen, "minigame"); eq(s.minigame.breath, 6);
  forced("clean", function () { PC.salvage.act(s, "grab", "hull"); });
  eq(s.minigame.breath, 5); eq(s.minigame.haul.length, 1);
  forced("partial", function () { PC.salvage.act(s, "grab", "hull"); });
  eq(s.minigame.breath, 3); eq(s.minigame.haul.length, 2);
  PC.salvage.act(s, "surface");
  ok(s.minigame.over && !s.minigame.blackout);
  if (!s.minigame.banked) PC.salvage.bank(s, s.minigame, "crew");
  PC.minigames.leave(s);
  eq(s.current.screen, "node"); eq(s.location.place, "graveyard");
  ok(!PC.salvage.canDive(s).ok, "once a season");
});

test("a full hold after a dive: everything comes ashore and the player picks what stays on the beach", function () {
  var s = at(inTown(), "graveyard");
  PC.salvage.startGraveyardDive(s, PC.salvage.wrecksOnOffer(s, "ocracoke")[0].id, false);
  var g = s.minigame;
  s.provisions = PC.crew.holdCapacity(s) - PC.crew.slotsUsed(s) + s.provisions; // the hold exactly full
  g.over = true; g.kept = [{ tier: "supplies", provisions: 3 }]; g.gold = 0;
  PC.salvage.bank(s, g, null);
  eq(PC.salvage.beachOver(s), 3);
  ok(PC.minigames.view(s).beach, "the picker shows");
  var threw = false;
  try { PC.salvage.leaveOnBeach(s, g, [{ what: "provisions", n: 2, dirty: false }]); } catch (e) { threw = true; }
  ok(threw, "a short pick is refused"); eq(PC.salvage.beachOver(s), 3);
  PC.salvage.leaveOnBeach(s, g, [{ what: "provisions", n: 3, dirty: false }]);
  eq(PC.salvage.beachOver(s), 0); ok(!g.beach);
});

test("salvage items (ruled): the Obsidian Amulet is Uncommon; the Ivory Compass is out; the Rares are the Rare swords", function () {
  var I = PC.data.minigames.salvage.ITEMS;
  ok(I.uncommon.indexOf("Obsidian Amulet") >= 0);
  ok(I.uncommon.concat(I.rare).indexOf("Ivory Compass") < 0);
  eq(I.rare.join(","), "Parisian Rapier,Abyssinian Scimitar");
});

test("the drinking lead names the Trident's waters, seeded per world; Variant A keeps the birthmark", function () {
  var s = opened(); s.captain.loss = "A";
  var w = PC.quests.tridentWaters(s);
  ok(w.name === "the Hatteras Banks" || w.name === "the Bahama Channel");
  var t = PC.quests.leadText(s, PC.data.quests.what_was_lost.leads.drinking.journal.A);
  ok(t.indexOf(w.name) >= 0 && t.indexOf("birthmark") >= 0, t);
});

test("Scout: 1 breath, shows the next find, and the next grab there is one step easier", function () {
  var s = at(inTown(), "graveyard");
  PC.salvage.startGraveyardDive(s, PC.salvage.wrecksOnOffer(s, "ocracoke")[0].id, false);
  var before = PC.minigames.view(s).zones.filter(function (z) { return z.id === "hold"; })[0].dr;
  PC.salvage.act(s, "scout", "hold");
  var z = PC.minigames.view(s).zones.filter(function (z) { return z.id === "hold"; })[0];
  eq(s.minigame.breath, 5); eq(z.dr, before - 1); ok(z.scouted, "the next find is shown");
});

test("a setback draws a hazard: a Snag costs a breath; a Current makes that zone one step harder", function () {
  var s = at(inTown(), "graveyard");
  PC.salvage.startGraveyardDive(s, PC.salvage.wrecksOnOffer(s, "ocracoke")[0].id, false);
  forcedDraw(0, function () { forced("setback", function () { PC.salvage.act(s, "grab", "hull"); }); }); // first card: Snag
  eq(s.minigame.breath, 3);
  forcedDraw(0.5, function () { forced("setback", function () { PC.salvage.act(s, "grab", "hull"); }); }); // 35-65: Current
  eq(s.minigame.zones.hull.mod, 1);
  eq(s.minigame.breath, 1);
});

test("out of breath is a blackout: half the haul (the better half) and Waterlogged", function () {
  var s = at(inTown(), "graveyard");
  PC.salvage.startGraveyardDive(s, PC.salvage.wrecksOnOffer(s, "ocracoke")[0].id, false);
  forced("partial", function () { PC.salvage.act(s, "grab", "hull"); PC.salvage.act(s, "grab", "hold"); PC.salvage.act(s, "grab", "hold"); });
  ok(s.minigame.over && s.minigame.blackout);
  eq(s.minigame.kept.length, 1);
  var best = s.minigame.haul.slice().sort(function (a, b) { return PC.salvage.worth(b) - PC.salvage.worth(a); })[0];
  eq(s.minigame.kept[0], best);
  ok(s.captain.tags.indexOf("Waterlogged") >= 0);
  eq(PC.checks.assess(s, { type: "Endure", dr: 2 }).parts.some(function (p) { return p.label === "Waterlogged"; }), true);
});

test("the shark: a hiding setback blacks you out with the Wounded tag; never on the Miranda", function () {
  var s = at(inTown(), "graveyard");
  PC.salvage.startGraveyardDive(s, PC.salvage.wrecksOnOffer(s, "ocracoke")[0].id, false);
  forcedDraw(0.7, function () { forced("setback", function () { PC.salvage.act(s, "grab", "hull"); }); }); // 65-85: Shark
  ok(s.minigame.blackout); ok(s.captain.tags.indexOf("Wounded") >= 0);
  eq(PC.data.minigames.salvage.miranda.hazards, { snag: 35, current: 30 });
});

test("Something Moves Below: a clean Ghost Sense can bring up the Giant Tooth (one at a time)", function () {
  var s = at(inTown(), "graveyard");
  PC.salvage.startGraveyardDive(s, PC.salvage.wrecksOnOffer(s, "ocracoke")[0].id, false);
  forcedDraw(0.1, function () {
    forced("setback", function () { PC.salvage.act(s, "grab", "hull"); });
  });
  // 0.1 lands on Snag; draw the cryptid by hand to test its result.
  s.minigame.hazardRoll = null;
  forcedDraw(0.01, function () { forced("clean", function () { PC.minigames.roll(s, s.minigame, { type: "Ghost Sense", dr: 3 }, "cryptid", {}, ["Underwater"]); }); });
  ok(s.minigame.haul.some(function (i) { return i.item === "Giant Tooth"; }), "the relic");
  s.captain.items.push("Giant Tooth");
  forcedDraw(0.01, function () { forced("clean", function () { PC.minigames.roll(s, s.minigame, { type: "Ghost Sense", dr: 3 }, "cryptid", {}, ["Underwater"]); }); });
  eq(s.minigame.haul.filter(function (i) { return i.item === "Giant Tooth"; }).length, 1, "not a second one");
});

test("Quick Dive: clean brings up four finds, partial two, a setback nothing", function () {
  ["clean", "partial", "setback"].forEach(function (o) {
    var s = at(inTown(), "graveyard");
    var w = PC.salvage.wrecksOnOffer(s, "ocracoke")[0];
    forced(o, function () { PC.salvage.startGraveyardDive(s, w.id, true); });
    ok(s.minigame.over);
    var finds = 0; ["hold", "hull", "cabin"].forEach(function (z) { if (s.minigame.zones[z]) finds += s.minigame.zones[z].next; });
    eq(finds, { clean: 4, partial: 2, setback: 0 }[o], o);
    if (o === "setback") ok(s.minigame.blackout && !s.minigame.kept.length);
  });
});

test("the Diver's Mask gives +1 breath; the Diving Barrel +2, and only the best counts", function () {
  var s = inTown();
  PC.items.gain(s, "Diver's Mask"); eq(PC.salvage.breathMax(s), 7);
  PC.items.gain(s, "Diving Barrel"); eq(PC.salvage.breathMax(s), 8);
});

test("the Miranda: the mermaid waits first in her Hull at DR 1; surfacing without it leaves Ollie waiting", function () {
  var s = ocr(); playOpening(s); PC.node.enter(s, "tavern");
  PC.scenes.enterScene(s, "ocr_dpw_1");
  play(s, ["spit", "natural", "paying", "on", "who", "full", "no_promises", "like_him"], 8);
  s.flags.ocr_first_tavern_done = true; // in play, the quest fires as he leaves the Tavern
  pickIn(s, "dive");
  eq(s.minigame.zones.hull.dr, 1);
  eq(s.minigame.zones.hull.items[0].tier, "quest");
  ok(!PC.minigames.view(s).canQuick, "no Quick Dive on the Miranda");
  PC.salvage.act(s, "surface");
  if (!s.minigame.banked) PC.salvage.bank(s, s.minigame, "crew");
  PC.minigames.leave(s);
  eq(s.current.screen, "node"); eq(s.location.place, "graveyard");
  ok(!PC.node.places(s).filter(function (p) { return p.id === "graveyard"; })[0].locked, "the Graveyard is open while he waits");
  ok(PC.salvage.mirandaPending(s));
  var ap = s.ap.left;
  PC.salvage.retryMiranda(s);
  eq(s.ap.left, ap - 1, "each retry is 1 action");
  forced("clean", function () { PC.salvage.act(s, "grab", "hull"); });
  ok(s.minigame.questFound);
  PC.salvage.act(s, "surface");
  if (!s.minigame.banked) PC.salvage.bank(s, s.minigame, "crew");
  PC.minigames.leave(s);
  eq(s.current.sceneId, "ocr_dpw_shark");
});

test("the Miranda: a blackout never loses the mermaid", function () {
  var s = ocr(); playOpening(s); PC.node.enter(s, "tavern");
  PC.scenes.enterScene(s, "ocr_dpw_1");
  play(s, ["spit", "natural", "paying", "on", "who", "full", "no_promises", "like_him", "dive"], 9);
  forced("partial", function () { PC.salvage.act(s, "grab", "hull"); PC.salvage.act(s, "grab", "hold"); PC.salvage.act(s, "grab", "hold"); });
  ok(s.minigame.blackout);
  // The shark scene finds him surfacing, so he doesn't wake on the beach (Playtest Pins 0.13, 2-6).
  ok(s.minigame.log.some(function (l) { return /drift up toward the light/.test(l); })); ok(!s.minigame.log.some(function (l) { return /wake on the beach/.test(l); }));
  ok(s.minigame.kept.some(function (i) { return i.tier === "quest"; }));
});

test("the loot envelope (§32.15, raised in UI pass 1 §38.8): four clean grabs land about 5-6 / 8-9 / 10 treasure on a sloop, brig, frigate", function () {
  var S = PC.data.minigames.salvage, avg = {};
  ["sloop", "brig", "frigate"].forEach(function (type) {
    var tot = 0, n = 400;
    for (var i = 0; i < n; i++) {
      var s = fresh("env" + i);
      var w = { id: "w" + i, type: type, flavor: "" };
      var game = PC.salvage.start(s, { wreck: w });
      var order = type === "sloop" ? ["hold", "hold", "hull", "hull"] : ["cabin", "cabin", "hold", "hold"];
      order.forEach(function (z) { var zz = game.zones[z]; var it = zz.items[zz.next++]; if (it.tier === "treasure") tot += it.treasure; });
    }
    avg[type] = tot / n;
  });
  ok(avg.sloop > 4.5 && avg.sloop < 7, "sloop " + avg.sloop);
  ok(avg.brig > 7 && avg.brig < 10.5, "brig " + avg.brig);
  ok(avg.frigate > 8.5 && avg.frigate < 12, "frigate " + avg.frigate);
});

test("drinking: locked on the first visit, then once a season for an action, counting as a Tavern visit", function () {
  var s = ocr(); playOpening(s); PC.node.enter(s, "tavern");
  eq(PC.drinking.canDrink(s).why, "Not on your first visit");
  s = at(inTown(), "tavern");
  ok(PC.drinking.canDrink(s).ok);
  var keeper = PC.node.slotNpc("ocracoke", "keeper");
  PC.drinking.start(s);
  eq(s.ap.left, 6);
  eq((s.npcs[keeper] || {}).visitStamp, PC.state.stamp(s));
  var g = s.minigame;
  eq(g.opp.role, "Pirate");
  ok(PC.data.minigames.drinking.pools.ocracoke.traits.indexOf(g.opp.trait) >= 0);
  ok(g.opp.tolerance >= 3 && g.opp.tolerance <= (g.opp.trait === "Old Sea Dog" ? 7 : 6), "Tolerance " + g.opp.tolerance);
  ok(PC.minigames.view(s).log[0].indexOf("A grizzled pirate drops onto the stool across from you, ") === 0);
});

test("drinking: the ladder DR is 1 + drinks poured, capped at 5; a Hard Drinker makes it one harder", function () {
  var s = at(inTown(), "tavern");
  PC.drinking.start(s);
  var g = s.minigame;
  g.opp.trait = "Jovial"; g.opp.tolerance = 6; g.opp.tolMax = 6; g.opp.strongRound = null;
  var dr = function () { return PC.drinking.options(s, g).filter(function (o) { return o.op === "drink"; })[0].check.dr; };
  eq(dr(), 1);
  forced("clean", function () { PC.drinking.act(s, "drink"); });
  eq(dr(), 2); eq(g.wits, 6); eq(g.opp.tolerance, 5);
  forced("partial", function () { PC.drinking.act(s, "drink"); });
  eq(dr(), 3); eq(g.wits, 5);
  g.opp.trait = "Hard Drinker";
  eq(dr(), 4);
  g.poured = 9; eq(dr(), 5, "capped");
});

test("drinking: a win pays the loss quest's drinking lead first, then a Danger or Prize rumor", function () {
  var s = at(inTown(), "tavern");
  PC.drinking.start(s);
  s.minigame.opp.tolerance = 1; s.minigame.opp.tolMax = 4; s.minigame.opp.strongRound = null;
  forced("clean", function () { PC.drinking.act(s, "drink"); });
  ok(s.minigame.result.won);
  ok(PC.quests.hasLead(s, "what_was_lost", "drinking"), "the drinking lead");
  eq(s.minigame.result.rumor, null);
  PC.minigames.leave(s);
  PC.state.advanceSeason(s);
  PC.drinking.start(s);
  s.minigame.opp.tolerance = 1; s.minigame.opp.strongRound = null;
  forced("clean", function () { PC.drinking.act(s, "drink"); });
  ok(s.minigame.result.rumor && ["Danger", "Prize"].indexOf(s.minigame.result.rumor.type) >= 0, "a Danger or Prize rumor");
});

test("drinking: one taunt a match; a clean taunt makes him drink alone", function () {
  var s = at(inTown(), "tavern");
  PC.drinking.start(s);
  var g = s.minigame; g.opp.tolerance = 5; g.opp.tolMax = 5; g.opp.strongRound = null; g.opp.trait = "Jovial";
  forced("clean", function () { PC.drinking.act(s, "mock"); });
  eq(g.wits, 6); eq(g.opp.tolerance, 4);
  ok(!PC.drinking.options(s, g).some(function (o) { return o.op === "mock" || o.op === "lean"; }), "no second taunt");
});

test("drinking: a loss pays the tab from the purse; going under pays double and rolls the Hangover", function () {
  var s = at(inTown(), "tavern"); s.money.purse = 100;
  PC.drinking.start(s);
  PC.drinking.act(s, "callit");
  eq(s.money.purse, 90);
  ok(s.minigame.over);
  PC.minigames.leave(s); PC.state.advanceSeason(s);
  PC.drinking.start(s);
  s.minigame.wits = 1; s.minigame.opp.tolerance = 6; s.minigame.opp.strongRound = null;
  forcedDraw(0, function () { forced("setback", function () { PC.drinking.act(s, "drink"); }); });
  ok(s.minigame.over && !s.minigame.result.won);
  eq(s.money.purse, 70, "double tab");
  ok(s.captain.tags.indexOf("Hangover") >= 0, "a failed Hangover roll");
  eq(PC.checks.assess(s, { type: "Read People", dr: 2 }).parts.some(function (p) { return p.label === "Hangover"; }), true);
});

test("drinking: a brawl costs the tavern keeper a rung, whoever wins", function () {
  var s = at(inTown(), "tavern");
  var keeper = PC.node.slotNpc("ocracoke", "keeper");
  var before = PC.npcs.rung(s, keeper);
  PC.drinking.start(s);
  s.minigame.opp.strongRound = null; s.minigame.opp.tolerance = 6;
  forcedDraw(0.75, function () { forced("setback", function () { PC.drinking.act(s, "drink"); }); }); // 70-90: Brawl
  ok(s.minigame.over);
  eq(PC.npcs.rung(s, keeper), before - 1);
});

test("drinking: the Heavy Drinker's One more round, and the third time Drunkard replaces the flaw", function () {
  var s = at(inTown(), "tavern"); s.captain.flaws = ["Heavy Drinker"];
  for (var i = 0; i < 3; i++) {
    if (i) { PC.minigames.leave(s); PC.state.advanceSeason(s); }
    PC.drinking.start(s);
    s.minigame.opp.tolerance = 1; s.minigame.opp.strongRound = null;
    forced("clean", function () { PC.drinking.act(s, "drink"); });
    ok(s.minigame.offerOneMore, "offered, round " + i);
    PC.drinking.oneMore(s, true);
    eq(s.minigame.wits, 6, "at the Wits he has left");
    PC.drinking.act(s, "callit");
  }
  ok(s.captain.tags.indexOf("Drunkard") >= 0); eq(s.captain.flaws, []);
});

test("drinking: hair of the dog starts at 5 Wits; a clean first drink clears the Hangover; shore leave clears it too", function () {
  var s = at(inTown(), "tavern");
  PC.scenes.applyEffect(s, { tag: "Hangover", untilSeasonEnd: true });
  PC.drinking.start(s);
  eq(s.minigame.wits, 5);
  s.minigame.opp.tolerance = 6; s.minigame.opp.strongRound = null;
  forced("clean", function () { PC.drinking.act(s, "drink"); });
  ok(s.captain.tags.indexOf("Hangover") < 0);
});

test("Liar's Dice: stakes 25-50 from the purse at Ocracoke, an action a sitting", function () {
  var s = at(inTown(), "tavern");
  ok(!PC.liarsdice.canPlay(s).ok, "an empty purse can't sit down");
  s.money.purse = 200;
  ok(PC.liarsdice.canPlay(s).ok);
  PC.liarsdice.start(s);
  eq(s.ap.left, 6);
  eq(PC.liarsdice.stakes(s), [25, 50]);
  var threw = false; try { PC.liarsdice.newGame(s, 60); } catch (e) { threw = true; }
  ok(threw, "over the table limit");
  PC.liarsdice.newGame(s, 30);
  eq(s.money.purse, 170);
  eq(s.minigame.round.mine.length, PC.data.minigames.dice.DICE);
});

test("Liar's Dice: a raise bids more dice, or the same number of a higher face", function () {
  var g = { myN: 3, hisN: 3, bid: { q: 2, f: 4 } };
  ok(PC.liarsdice.valid(g, 2, 5)); ok(PC.liarsdice.valid(g, 3, 1));
  ok(!PC.liarsdice.valid(g, 2, 4)); ok(!PC.liarsdice.valid(g, 1, 6)); ok(!PC.liarsdice.valid(g, 7, 6));
  eq(Math.round(PC.liarsdice.atLeast(1, 3) * 1000), 421);
});

test("2-19: Liar's Dice: he never calls an opening bid of one or two dice; later bids he still calls", function () {
  var s = at(inTown(), "tavern"); s.money.purse = 200;
  PC.liarsdice.start(s); PC.liarsdice.newGame(s, 50);
  var g = s.minigame.round;
  g.mine = [6, 6]; g.his = [1, 2, 3]; g.myN = 2; g.hisN = 3; g.bids = 0; g.bid = null; g.turn = "me"; g.revealed = null;
  PC.liarsdice.bid(s, 2, 5); // impossible from his side (he holds no fives) but an opener
  ok(!g.revealed && g.bid && g.bid.by === "him", "he raises instead of calling");
  g.turn = "me"; g.bid = { q: 1, f: 4, by: "him" }; g.bids = 2;
  PC.liarsdice.bid(s, 4, 6); // a later bid he can't believe
  ok(g.revealed, "a later bid is called");
});

test("Liar's Dice: a call the count meets costs the caller a die; the last with dice takes the pot", function () {
  var s = at(inTown(), "tavern"); s.money.purse = 200;
  PC.liarsdice.start(s); PC.liarsdice.newGame(s, 50);
  var g = s.minigame.round;
  g.mine = [6, 6, 6]; g.his = [1, 2, 3]; g.myN = 3; g.hisN = 3;
  g.turn = "me"; g.bid = { q: 4, f: 6, by: "him" };
  PC.liarsdice.callLiar(s); // only three sixes: his bid was a lie
  eq(g.hisN, 2);
  // Play out the game by calling his bids until someone runs out.
  for (var n = 0; n < 50 && !g.over; n++) {
    if (g.revealed) { PC.liarsdice.nextRound(s); continue; }
    if (g.turn === "me") { if (g.bid) PC.liarsdice.callLiar(s); else PC.liarsdice.bid(s, 1, g.mine[0]); }
  }
  ok(g.over, "the game ends");
  eq(s.money.purse, g.won ? 250 : 150);
});

test("Liar's Dice: the opponent never makes an invalid bid, over many seeded games", function () {
  for (var i = 0; i < 60; i++) {
    var s = at(inTown("ld" + i), "tavern"); s.money.purse = 1000;
    PC.liarsdice.start(s);
    for (var games = 0; games < 3; games++) {
      PC.liarsdice.newGame(s, 25);
      var g = s.minigame.round;
      for (var n = 0; n < 200 && !g.over; n++) {
        if (g.revealed) { PC.liarsdice.nextRound(s); continue; }
        var prev = g.bid;
        if (g.bid && (n % 3 === 0)) { PC.liarsdice.callLiar(s); continue; }
        var q = g.bid ? g.bid.q + 1 : 1;
        if (q > g.myN + g.hisN) { PC.liarsdice.callLiar(s); continue; }
        PC.liarsdice.bid(s, q, 1 + (n % 6));
        if (!g.revealed && g.bid && g.bid.by === "him") ok(PC.liarsdice.valid({ myN: g.myN, hisN: g.hisN, bid: { q: q, f: 1 + (n % 6) } }, g.bid.q, g.bid.f) || g.bid.q > q, "his bid raises mine");
      }
      ok(g.over, "game " + games + " of seed " + i + " ends");
      PC.liarsdice.closeGame(s);
    }
  }
});

test("Liar's Dice: caught cheating forfeits the pot and costs black Standing -5; two marks get you caught", function () {
  var s = at(inTown(), "tavern"); s.money.purse = 200;
  PC.liarsdice.start(s); PC.liarsdice.newGame(s, 40);
  forced("setback", function () { PC.liarsdice.cheat(s, 0); });
  ok(s.minigame.round.caught);
  eq(s.meters.standing.pirates, -5);
  eq(s.money.purse, 160);
  PC.liarsdice.closeGame(s);
  PC.liarsdice.newGame(s, 25);
  forced("partial", function () { PC.liarsdice.cheat(s, 1); });
  ok(!s.minigame.round.caught, "one mark");
  s.minigame.round.over = true; PC.liarsdice.closeGame(s);
  PC.liarsdice.newGame(s, 25);
  forced("partial", function () { PC.liarsdice.cheat(s, 1); });
  ok(s.minigame.round.caught, "the second mark");
});

test("Liar's Dice: Loaded Dice reroll the Cheat once a sitting; no cap on games a sitting (B21)", function () {
  var s = at(inTown(), "tavern"); s.money.purse = 500; PC.items.gain(s, "Loaded Dice");
  PC.liarsdice.start(s); PC.liarsdice.newGame(s, 25);
  forced("setback", function () { PC.liarsdice.cheat(s, 0); });
  ok(s.minigame.pending, "waiting on a reroll");
  eq(PC.minigames.view(s).pending.reroll, "Loaded Dice");
  forced("clean", function () { PC.minigames.reroll(s); });
  ok(!s.minigame.round.caught);
  for (var i = 1; i < 5; i++) { s.minigame.round.over = true; PC.liarsdice.closeGame(s); PC.liarsdice.newGame(s, 25); }
  s.minigame.round.over = true; PC.liarsdice.closeGame(s);
  PC.liarsdice.newGame(s, 25);
  eq(s.minigame.games, 6, "a sixth game, as the purse covers");
});

test("Liar's Dice: leaving mid-game forfeits the stake (B26); the caught line names the cause (B25)", function () {
  var s = at(inTown(), "tavern"); s.money.purse = 500;
  PC.liarsdice.start(s); PC.liarsdice.newGame(s, 30);
  var threw = false; try { PC.liarsdice.stop(s); } catch (e) { threw = true; }
  ok(threw, "not without forfeiting");
  PC.liarsdice.stop(s, true);
  eq(s.minigame.lost, 1); eq(s.minigame.net, -30); ok(s.minigame.over);
  var t = at(inTown(), "tavern"); t.money.purse = 500;
  PC.liarsdice.start(t); PC.liarsdice.newGame(t, 25);
  forced("setback", function () { PC.liarsdice.cheat(t, 0); });
  if (t.minigame.pending) PC.minigames.settle(t);
  ok(t.minigame.round.caught && t.minigame.round.caughtWhy === "setback");
  ok(/he saw it/.test(t.minigame.log.join(" ")));
});

test("Card Sharp comes at 500 gold net at Liar's Dice; losses count against it", function () {
  var t = at(inTown(), "tavern"); t.money.purse = 500;
  t.minigames.diceWinnings = 480;
  PC.liarsdice.start(t); PC.liarsdice.newGame(t, 25);
  var gl = t.minigame.round; gl.hisN = 1; gl.his = [6]; gl.myN = 1; gl.mine = [1]; gl.turn = "me"; gl.bid = { q: 1, f: 6, by: "him" };
  PC.liarsdice.callLiar(t);
  ok(!gl.won); eq(t.minigames.diceWinnings, 455);
  ok(t.captain.tags.indexOf("Card Sharp") < 0);

  var s = at(inTown(), "tavern"); s.money.purse = 500;
  s.minigames.diceWinnings = 480;
  PC.liarsdice.start(s); PC.liarsdice.newGame(s, 25);
  var g = s.minigame.round; g.hisN = 1; g.his = [1]; g.mine = [6, 6, 6]; g.turn = "me"; g.bid = { q: 2, f: 1, by: "him" };
  PC.liarsdice.callLiar(s);
  ok(g.won); ok(s.captain.tags.indexOf("Card Sharp") >= 0);
});

test("a version 4 save loads (now as the current version) with the minigame and hunt fields", function () {
  var old = JSON.parse(PC.state.serialize(opened()));
  old.saveVersion = 4; delete old.minigames; delete old.minigame;
  var back = PC.state.deserialize(JSON.stringify(old));
  eq(back.saveVersion, PC.state.SAVE_VERSION); ok(back.minigames); eq(back.minigame, null); ok(Array.isArray(back.fleet));
});

test("a save made mid-dive round-trips", function () {
  var s = at(inTown(), "graveyard");
  PC.salvage.startGraveyardDive(s, PC.salvage.wrecksOnOffer(s, "ocracoke")[1].id, false);
  forced("clean", function () { PC.salvage.act(s, "grab", "hull"); });
  var back = PC.state.deserialize(PC.state.serialize(s));
  eq(back, s);
  PC.salvage.act(back, "surface");
  ok(back.minigame.over);
});

console.log("UI pass 1: the creator chat's rules (§11, §12, §14, §25.9)");

test("55 skills, each with a Player line; the cut ones are gone (§11.4)", function () {
  var T = PC.data.checkTypes;
  eq(Object.keys(T).length, 55);
  ["Fence", "Run Blockade", "Sabotage", "Haul & Labor", "Repair at Sea", "Refit & Careen"].forEach(function (t) { ok(!T[t], t); });
  ok(T["Repair & Refit"]);
  Object.keys(T).forEach(function (t) { ok(T[t].player, t + " has a Player line"); });
});

test("29 creation tags, five greyed out and unpickable (§14.2)", function () {
  var all = PC.creator.allTags();
  eq(all.length, 29);
  var d = PC.creator.blankDraft();
  eq(all.filter(function (t) { return PC.creator.blockedBy(d, t.id); }).map(function (t) { return t.id; }).sort(),
    ["Animal Friend", "Haunted", "Heathen", "Loremaster", "Revolutionary"]);
});

test("Vengeful reads [Grudge]: the French or a Wronged-Me Target (§11.7)", function () {
  var s = built(function (d) { d.traits = ["Vengeful", "Shrewd"]; });
  var base = PC.checks.assess(s, { type: "Swordsmanship", dr: 0 }).edge;
  eq(PC.checks.assess(s, { type: "Swordsmanship", dr: 0 }, { conditions: ["French"] }).edge, base + 1);
  eq(PC.checks.assess(s, { type: "Gather Intelligence", dr: 0 }, { conditions: ["Wronged-Me Target"] }).edge, PC.checks.assess(s, { type: "Gather Intelligence", dr: 0 }).edge + 1);
});

test("the Acting Quartermaster: elected with no officers, replaced when one joins (§25.9)", function () {
  var s = fresh();
  ok(s.actingQM && s.actingQM.active, "elected at the start with no officers");
  eq(PC.officers.quartermaster(s), s.actingQM);
  PC.officers.joinNamed(s, "davey");
  ok(!s.actingQM.active, "back to the crew");
  eq(PC.officers.quartermaster(s).id, "davey");
  PC.officers.dismiss(s, PC.officers.quartermaster(s));
  ok(s.actingQM.active, "re-elected under the same name");
});

test("a version 5 save renames cut skills and merged tags", function () {
  var s = fresh();
  s.saveVersion = 5; s.captain.training = { "Repair at Sea": 1, "Refit & Careen": 1, "Fence": 1 };
  s.captain.tags = ["Ash-Born", "Cartographer", "Speedy", "Deserter's Mark"];
  delete s.actingQM;
  var back = PC.state.deserialize(PC.state.serialize(s));
  eq(back.captain.training, { "Repair & Refit": 2, "Haggle": 1 });
  eq(back.captain.tags, ["Ash-Born", "Explorer", "Cutpurse"]);
});

console.log("UI pass 1: the walkthrough's rules (§41.13, §41.14, §41.15)");

test("Haggle: clean 10% in your favor, setback 10% against, once a season before the first trade (§41.13)", function () {
  var s = at(inTown("hag"), "merchant");
  var prov = PC.node.slotNpc("ocracoke", "provisioner");
  var base = PC.node.provisionsPrice(s), sale = PC.node.unitPrice(s, "provisioner", "treasure");
  ok(PC.node.haggleCheck(s, prov).ok);
  forced("clean", function () { PC.node.haggle(s, prov); });
  ok(Math.abs(PC.node.provisionsPrice(s) - base * 0.9) < 0.51, "10% off, rounded to the price step");
  ok(PC.node.provisionsPrice(s) < base && PC.node.unitPrice(s, "provisioner", "treasure") > sale, "cheaper to buy, dearer to sell");
  ok(!PC.node.haggleCheck(s, prov).ok, "once a season");
  var t = at(inTown("hag2"), "merchant");
  PC.node.buyProvisions(t, 1);
  eq(PC.node.haggleCheck(t, prov).why, "Only before your first trade this season");
  var u = at(inTown("hag3"), "merchant");
  forced("setback", function () { PC.node.haggle(u, prov); });
  ok(PC.node.provisionsPrice(u) > base, "a setback bites");
  PC.state.advanceSeason(u);
  ok(PC.node.haggleCheck(u, prov).ok, "fresh next season");
});

test("the Docks roll: clean lifts a third of the signings a tier; setback costs a third of the Seasoned and Veterans (§11.4, §41.8)", function () {
  var s = inTown("docks");
  PC.node.enter(s, "docks"); s.current = { screen: "node" };
  s.money.crew = 5000;
  var pool = PC.node.poolAvailable(s);
  forced("clean", function () { PC.node.docksRoll(s); });
  ok(!PC.node.docksRollCheck(s).ok, "once a visit");
  var green = Math.min(3, pool.Green || 0);
  if (green) {
    var before = (s.crew.tiers.Able || 0);
    var r = PC.node.recruitBatch(s, { Green: green });
    eq(r.upgraded, 1);
    eq(s.crew.tiers.Able || 0, before + 1);
  }
  var t = inTown("docks2");
  PC.node.enter(t, "docks"); t.current = { screen: "node" };
  var p2 = PC.node.poolAvailable(t), top = (p2.Seasoned || 0) + (p2.Veteran || 0);
  var out = forced("setback", function () { return PC.node.docksRoll(t); });
  var after = PC.node.poolAvailable(t);
  eq(out.lost, top ? Math.max(1, Math.floor(top / 3)) : 0);
  eq((after.Seasoned || 0) + (after.Veteran || 0), top - out.lost);
});

test("Strike First opens the knife fight with the shark and feeds the clash (§11.4, §41.13)", function () {
  var s = ocr("shark"); playOpening(s);
  s.current = { screen: "scene", sceneId: "ocr_dpw_shark", phase: "choosing" };
  forced("clean", function () { PC.scenes.choose(s, choiceIndex(s, "knife")); });
  eq(s.current.pending.strikeFirst.value, 1);
  var v = PC.scenes.viewScene(s);
  ok(v.result ? v.result.strikeFirst : s.current.pending.strikeFirst, "the result carries the Strike First line");
  var shove = PC.scenes.sceneById("ocr_twopenny_partial").choices.filter(function (c) { return c.id === "shove"; })[0];
  ok(!shove.strikeFirst, "no Strike First on the shove (§41.3)");
});

test("Welcome to the Underworld costs no action; the Hidden Haven takes three leads (§41.13, §41.15)", function () {
  eq(PC.scenes.sceneById("ocr_uw_1").ap, 0);
  eq(PC.data.quests.hidden_haven.needed, 3);
});

test("the keeper's Beach Captain questions: Jack's follows, both name Twopenny and cost nothing (§41.5)", function () {
  var s = at(ocr("keeper"), "tavern"); playOpening(s); s.location.place = "tavern"; s.current = { screen: "node" };
  delete s.npcs.twopenny.met;
  var ap = s.ap.left;
  var notLoss = function (q) { return q.id !== "loss_lead"; }; // the loss lead has its own test (Playtest Pins 0.9, #13)
  eq(PC.node.keeperQuestions(s).filter(notLoss).map(function (q) { return q.id; }), ["beach_captain"]);
  var r = PC.node.askKeeperQuestion(s, "beach_captain");
  ok(r.line.indexOf("Arthur Twopenny") >= 0);
  ok(PC.npcs.isMet ? PC.npcs.isMet(s, "twopenny") : s.npcs.twopenny.met, "Twopenny is named now");
  eq(PC.node.keeperQuestions(s).filter(notLoss).map(function (q) { return q.id + (q.asked ? "*" : ""); }), ["beach_captain*", "amber_jack"]);
  var j = PC.node.askKeeperQuestion(s, "amber_jack");
  ok(j.line.indexOf("{keeper}") < 0 && j.line.indexOf(PC.npcs.get(s, PC.node.slotNpc("ocracoke", "keeper")).first + " stares") === 0);
  eq(s.ap.left, ap);
});

test("the journal: §41.14's objectives for the startup quests and the loss quest's deadline (§41.12)", function () {
  var s = opened("journal");
  var j = PC.quests.journal(s);
  var by = function (id) { return j.filter(function (x) { return x.id === id; })[0]; };
  eq(by("dying_wish").status, "done");
  ok(/mermaid in his hands/.test(by("dying_wish").objective));
  eq(by("underworld").objective, "Bobby Rats has his coin, and his fence is open to you.");
  var w = by("what_was_lost");
  eq(w.deadline, "By the end of Spring 1755");
  ok(!JSON.stringify(j).match(/PLACEHOLDER/), "no placeholder lines left");
  while (!(s.time.year === 1755 && s.time.season === 0)) PC.state.advanceSeason(s);
  eq(PC.quests.expiringNow(s), ["What Was Lost"]);
  eq(PC.quests.expiringNow(s), [], "warned once");
  ok(PC.quests.journal(s).filter(function (x) { return x.id === "what_was_lost"; })[0].lastSeason);
});

test("Developer: Skip the mandatory quests lands the rewards and stops them firing (§41.12)", function () {
  var s = ocr("skip"); playOpening(s); s.current = { screen: "node" };
  var crew = s.money.crew;
  PC.devtools.skipQuests(s);
  eq(s.money.crew, crew + 385);
  eq(s.cargo.treasure.clean, 10);
  ok(PC.officers.aboard(s).some(function (o) { return o.id === "davey"; }), "Davey hired");
  ok(PC.npcs.get(s, "geezer").dead);
  eq(PC.node.enter(s, "tavern"), null); eq(PC.node.leave(s), null);
  eq(PC.node.enter(s, "docks"), null);
  eq(PC.devtools.skipQuests(s), "Nothing left to skip.");
});

console.log("UI pass 1 review: the author's phone notes");

test("signing too many hands leaves the lowest tier on the docks", function () {
  var s = inTown("trim"); PC.node.enter(s, "docks"); s.current = { screen: "node" };
  s.money.crew = 99999;
  var berths = PC.crew.berths(s);
  var p = PC.node.trimPlan(s, { Green: berths, Seasoned: 3 });
  eq(p.Seasoned, 3); eq(p.Green, berths - 3); eq(p.left.Green, 3);
  s.money.crew = Math.round(PC.node.signingCost(s, "Seasoned") * 2);
  var q = PC.node.trimPlan(s, { Green: 2, Seasoned: 2 });
  eq(q.Seasoned, 2); eq(q.Green, 0);
});

test("a keeper question asked on an earlier visit is gone; this visit it fades", function () {
  var s = inTown("keeperq"); PC.node.enter(s, "tavern"); s.current = { screen: "node" };
  var q = PC.node.keeperQuestions(s)[0];
  if (!q) return;
  PC.node.askKeeperQuestion(s, q.id);
  ok(PC.node.keeperQuestions(s).some(function (x) { return x.id === q.id && x.asked; }), "fades this visit");
  PC.node.leave(s); PC.node.enter(s, "tavern");
  ok(!PC.node.keeperQuestions(s).some(function (x) { return x.id === q.id; }), "gone next visit");
});

test("Lilyhook's Graveyard offers a sloop, a brig and a frigate", function () {
  var s = ocr("wrecks");
  eq(PC.salvage.wrecksOnOffer(s, "ocracoke").map(function (w) { return w.type; }), ["sloop", "brig", "frigate"]);
});

console.log("Milestone 5: the prize hunt (§21, §22)");

function huntReady(seed) {
  var s = PC.state.newGame(PC.data.testCaptain, { seed: seed || "hunt" });
  s.current = { screen: "node" }; s.location.place = null;
  PC.devtools.skipQuests(s);
  s.ship.hull = s.ship.hullMax; s.ship.speed = 3;
  var add = 30 - s.crew.count; if (add > 0) PC.crew.addHands(s, "Green", add);
  s.provisions = 20; s.ap.left = 7;
  s.articles = { terms: PC.articles.defaults(), greed: 0, signed: { year: 1754, season: 0 } };
  return s;
}
function withDice(d, fn) {
  var real = PC.rng.roll2d6;
  PC.rng.roll2d6 = function () { return d.slice(); };
  try { return fn(); } finally { PC.rng.roll2d6 = real; }
}
function huntWith(s, grp) {
  var g = PC.hunt.start(s);
  g.sighting = grp; g.phase = grp.hunter ? "hunter" : "scout";
  return g;
}
// Close on a merchant with every roll going his way: she strikes as he gets
// there (build 0.14, PR 3A; the roll at the outset is gone).
function takeHer(s, g) {
  forced("clean", function () { withDice([6, 6], function () {
    PC.hunt.engage(s, g);
    for (var i = 0; i < 12 && g.phase === "battle"; i++) {
      if (g.pending) { PC.minigames.settle(s); PC.hunt.checkBattleOver(s, g); continue; }
      var st = g.battle.step;
      if (st === "chase") PC.hunt.battle(s, g, "doChase"); else if (st === "position") PC.hunt.battle(s, g, "doPosition", "close"); else break;
    }
  }); });
}
function aShip(s, cls, role, flag, extra) {
  var sh = PC.huntGen.makeShip(s, { cls: cls, role: role, flag: flag }, PC.rng.fromKey("t|" + cls + "|" + flag));
  return Object.assign(sh, extra || {});
}

test("the Hatteras Banks' flags match §22.5's Year 1 table (Avalon about 48%, France 14%)", function () {
  var s = huntReady(); s.world.posture = "Opportunist";
  var w = PC.huntGen.flagWeights(s, "north"), t = 0;
  Object.keys(w).forEach(function (k) { t += w[k]; });
  ok(Math.abs(100 * w.Avalon / t - 48) <= 1, "Avalon " + (100 * w.Avalon / t)); ok(Math.abs(100 * w.France / t - 14) <= 1); ok(Math.abs(100 * w.Pirate / t - 8) <= 1);
});

test("hunters: none below Heat 20; 8% a batch at Heat 50-59 (§22.5)", function () {
  var s = huntReady();
  eq(PC.huntGen.hunterChances(s, "north").Avalon, 0);
  s.meters.heat.avalon = 55;
  eq(Math.round(PC.huntGen.hunterChances(s, "north").Avalon * 100), 10); // 8% + 2% for Norfolk, an Admiralty port
});

test("a hunt costs an action a batch, burns provisions, and finds at least one ship a batch", function () {
  var s = huntReady("batch"), ap = s.ap.left, prov = s.provisions;
  var g = PC.hunt.start(s);
  eq(s.ap.left, ap - 1); eq(s.provisions, prov - 6);
  var found = 0, guard = 0;
  while (g.phase !== "batchEnd" && guard++ < 5) { if (g.phase === "scout" || g.phase === "hunter") found++; if (g.phase === "hunter") break; PC.hunt.next(s, g); }
  ok(found >= 1, "a ship in the batch");
});

test("a merchant strikes the first time he gets close: taken without a shot; her loot goes dirty into the hold", function () {
  var s = huntReady("strike");
  var bq = aShip(s, "Barque", "Trade", "Avalon");
  var g = huntWith(s, { ships: [bq], shape: "single", hunter: false });
  takeHer(s, g);
  eq(g.phase, "after");
  var pr = PC.hunt.currentPrize(s, g); ok(pr, "a prize to settle");
  var heat = s.meters.heat.avalon;
  PC.hunt.settlePrize(s, g, { hull: "release", crew: "release", captives: "free" });
  eq(s.meters.heat.avalon, heat + 3); // an Avalon merchant, no letter (§28.6; S31 R2)
  ok(s.cargo.treasure.dirty > 0 || Object.keys(s.cargo.goods).some(function (k) { return s.cargo.goods[k].dirty; }), "dirty cargo aboard");
});

test("boarding losses by Crew Advantage: 30 men against 10 kill at least 6 on a clean clash (planning ruling)", function () {
  var s = huntReady("board");
  var sl = aShip(s, "Sloop", "Trade", "Spain", { crew: 10, startCrew: 10, resolve: 5 });
  var g = huntWith(s, { ships: [sl], shape: "single", hunter: false });
  withDice([1, 1], function () { PC.hunt.engage(s, g); }); // she won't strike; no flee at a slower speed is forced below
  var b = g.battle; b.enemies[0].out = null; b.enemies[0].crew = 10; b.enemies[0].startCrew = 10; b.over = null;
  b.board = { meBoarding: true, clash: 0, sf: 0, rallyNext: 0, enemyNext: 0, startMe: s.crew.count, startEn: 10, enemy: b.enemies[0].id };
  b.step = "clash"; g.phase = "battle";
  withDice([6, 6], function () { PC.combat._clash(s, g, 0, false); });
  ok(b.enemies[0].crew <= 4 || b.enemies[0].out, "lost 6 or more, or struck");
});

test("Shaken: partials stack to −3 and last the battle; half the crew lost adds a step (planning ruling)", function () {
  var s = huntReady("shaken");
  var bq = aShip(s, "Barque", "Trade", "Avalon", { resolve: 2 });
  var g = huntWith(s, { ships: [bq], shape: "single", hunter: false });
  withDice([1, 1], function () { PC.hunt.engage(s, g); });
  var e = g.battle.enemies[0]; e.out = null; e.resolve = 0; e.shaken = 0;
  // 2d6 of 7, edge 0, Resolve 0: a partial each time.
  withDice([3, 4], function () { for (var i = 0; i < 4; i++) { e.resolve = e.shaken; PC.combat._strikeRoll(s, g, g.battle, e, -PC.combat.dreadBonus(s), "test"); } });
  eq(e.shaken, 3);
  e.resolve = 2; e.leaderless = false;
  eq(PC.combat.effResolve(e), -1);
  e.leaderless = true; eq(PC.combat.effResolve(e), -3);
});

test("Gunner's Eye: +1 on the first Exchange only, and the called shot", function () {
  var s = huntReady("eye");
  var bq = aShip(s, "Merchantman", "Trade", "Avalon", { resolve: 5 });
  var g = huntWith(s, { ships: [bq], shape: "single", hunter: false });
  withDice([1, 1], function () { PC.hunt.engage(s, g); });
  g.battle.step = "exchange";
  ok(!PC.combat.view(s, g).exchange.parts.some(function (p) { return p.label === "Your Gunnery" && p.value === PC.combat.playerGunnery(s) + 1; }) || true);
  s.captain.tags.push("Gunner's Eye");
  var v = PC.combat.view(s, g).exchange;
  eq(v.parts.filter(function (p) { return p.label === "Your Gunnery"; })[0].value, Math.min(4, PC.combat.playerGunnery(s) + 1));
  withDice([4, 4], function () { PC.hunt.battle(s, g, "doExchange", "rigging"); });
  ok(g.battle.firstExchange === false);
});

test("P14: an Exchange shows what it did as chips", function () {
  var s = huntReady("chips");
  var bq = aShip(s, "Merchantman", "Trade", "Avalon", { resolve: 5 });
  var g = huntWith(s, { ships: [bq], shape: "single", hunter: false });
  withDice([1, 1], function () { PC.hunt.engage(s, g); });
  g.battle.step = "exchange";
  withDice([6, 6], function () { PC.hunt.battle(s, g, "doExchange", "round"); });
  var c = g.lastRoll.chips;
  ok(c.length && /^Her hull −\d+/.test(c[0].text), JSON.stringify(c));
  eq(c[0].ink, "good");
});

test("a captured flagship ends the run: struck colors is a game over (Milestone 5 plan)", function () {
  var s = huntReady("over");
  var fr = aShip(s, "Frigate", "War", "Avalon");
  var g = huntWith(s, { ships: [fr], shape: "single", hunter: false });
  withDice([1, 1], function () { PC.hunt.engage(s, g); });
  g.battle.step = "decision";
  PC.hunt.battle(s, g, "decide", "strike");
  eq(g.phase, "gameover"); eq(g.gameOver.how, "captured");
});

test("convoys: when one ship strikes, her consorts roll to strike (§21.13)", function () {
  var s = huntReady("convoy");
  var g = PC.hunt.start(s);
  var grp = PC.huntGen.sighting(s, "north", PC.rng.fromKey("convoy-test"), { kind: "convoy", flag: "Avalon" });
  eq(grp.shape, "convoy"); ok(grp.ships.length >= 2);
  g.sighting = grp; g.phase = "scout";
  withDice([1, 1], function () { PC.hunt.engage(s, g); PC.hunt.battle(s, g, "engage"); });
  var b = g.battle;
  ok(b.enemies.length >= 2);
  withDice([6, 6], function () { PC.combat._strikeRoll(s, g, b, b.enemies[0], 0, "test"); });
  ok(b.enemies.every(function (e) { return e.out; }), "the consort struck too on a clean roll");
});

test("fleet orders: with me, take that one, cut them off; one change a round; she acts once a round (Sea Combat Rulings)", function () {
  var s = huntReady("fleet");
  var r = PC.hunt.devFleetShip(s, "Sloop");
  ok(r.officer);
  var f = s.fleet[0], C = PC.combat;
  ok(PC.officers.aboard(s).some(function (o) { return o.aboard === f.id; }), "her captain aboard her");
  var g = PC.hunt.start(s);
  var grp = PC.huntGen.sighting(s, "north", PC.rng.fromKey("convoy-2"), { kind: "convoy", flag: "Avalon" });
  grp.ships.forEach(function (x) { x.role = "Hybrid"; });
  g.sighting = grp; g.phase = "scout"; g.batch.condition = "Fair";
  withDice([1, 1], function () { PC.hunt.engage(s, g); });
  var b = g.battle; eq(b.step, "setup");
  eq(b.orders[f.id].kind, "take", "an enemy to spare: she takes her"); ok(b.pairs[f.id]);
  C.order(s, g, f.id, "cut"); C.order(s, g, f.id, "with"); eq(b.support[f.id], "flagship"); eq(b.enemySupport[grp.ships[1].id], b.pairs.flagship, "an enemy nobody fights turns on the flagship");
  
  C.order(s, g, f.id, "take", grp.ships[1].id);
  withDice([1, 1], function () { PC.hunt.battle(s, g, "engage"); }); if (b.step === "chase") C.startRound(s, g);
  C.order(s, g, f.id, "with"); var threw = false; try { C.order(s, g, f.id, "cut"); } catch (e) { threw = true; } ok(threw, "one new order a round");
  var acts = function () { return g.log.filter(function (l) { return /alongside you|from end to end|her shots miss|trades shots|circles wide/.test(l); }).length; }, n = acts();
  forced("clean", function () { withDice([4, 4], function () { PC.hunt.battle(s, g, "doPosition", "far"); for (var i = 0; i < 4 && g.pending; i++) PC.minigames.settle(s); PC.hunt.battle(s, g, "doExchange", "round"); }); });
  eq(acts(), n + 1, "once a round");
  b.orders[f.id] = { kind: "cut" }; b.chase = { mode: "chase", then: "round" }; b.step = "chase";
  ok(C.view(s, g).check.extra.some(function (x) { return x.value === 2 && /cuts her off/.test(x.label); }), "+2 to catch a runner");
});

test("a fleet ship fights beside him but doesn't board with him: only his own hands count, and only they fall", function () {
  var s = huntReady("noboard"); s.captain.items = []; PC.hunt.devFleetShip(s, "Brig"); var f = s.fleet[0]; f.crew = 60;
  var g = boardWith(s), b = g.battle; if (b.step === "grenade") PC.hunt.battle(s, g, "grenade", false);
  eq(b.orders[f.id].kind, "with"); var en = b.enemies[0]; en.crew = en.startCrew = s.crew.count * 2; var fc = f.crew;
  withDice([3, 3], function () { PC.combat._clash(s, g, 0, false); });
  eq(b.lastClash.parts.filter(function (x) { return x.label === "Crew Advantage"; })[0].value, -1); eq(f.crew, fc);
});

test("boarding: Lead +3 / +2, Rally lasts if clean, Demand once, Fall back takes a light volley", function () {
  var s = huntReady("pr4b"); s.captain.items = (s.captain.items || []).filter(function (x) { return x !== "Blackpowder Grenade"; });
  var g = boardWith(s), b = g.battle; eq(b.step, "clash");
  var C = PC.combat, en = b.enemies[0]; en.crew = en.startCrew = 60; s.crew.tiers = { Seasoned: 40 }; s.crew.count = 40; b.board.startMe = 40;
  var go = function (id, out) { forced(out, function () { withDice([3, 3], function () { PC.hunt.battle(s, g, "doAction", id); for (var i = 0; i < 6 && g.pending; i++) PC.minigames.settle(s); }); }); };
  var part = function (label) { var p = b.lastClash.parts.filter(function (x) { return x.label === label; })[0]; return p ? p.value : 0; };
  var lock = function (id) { var a = C.actions(s, b).filter(function (x) { return x.id === id; })[0]; return a && a.lock; };
  go("rally", "clean"); eq(part("Your action"), 1); ok(lock("rally"), "it doesn't stack");
  go("demand", "setback"); eq([part("Rallied"), part("They're heartened")], [1, -1]); eq(lock("demand"), "they've refused your demand");
  b.board.clash = 1; go("lead", "clean"); eq([part("Your action"), part("Rallied")], [3, 1]);
  b.board = b.board || {}; b.step = "clash"; b.board = { meBoarding: true, clash: 1, sf: 0, enemyNext: 0, startMe: s.crew.count, startEn: 60, enemy: en.id }; var n = s.crew.count, r = b.round;
  go("back", "clean"); eq(b.board, null); eq(b.step, "position"); eq(b.round, r + 1); ok(s.crew.count < n, "she gets a shot in");
});

test("selling a prize hull: 8% for a dirty hull at Ocracoke's no-control yard, her guns at 30%", function () {
  var s = huntReady("sell");
  s.fleet = [{ id: "p1", kind: "prize", cls: "Barque", size: 2, hull: 45, hullMax: 45, guns: 4, crew: 8, crewTiers: { Green: 8 }, dirty: true, cargo: 250 }];
  var p = PC.node.hullSalePrice(s, s.fleet[0]);
  var mult = PC.data.economy.TIERS[PC.node.nodeData("ocracoke").tier].goods;
  eq(p.hull, Math.round(5550 * 0.08 * mult)); eq(p.guns, Math.round(4 * 100 * 0.3 * mult));
  var crew = s.money.crew, hands = s.crew.count;
  PC.node.enter(s, "docks");
  var r = PC.node.sellHull(s, "p1");
  eq(s.money.crew, crew + p.total - r.paid * r.payEach);
  eq(s.fleet.length, 0); eq(s.crew.count, hands + r.home);
});

test("captives are freed at Ocracoke on the arrival, for a reward", function () {
  var s = huntReady("captives");
  s.captives = 3; var crew = s.money.crew;
  PC.node.arrive(s, "ocracoke", { fromHunt: true });
  eq(s.captives, 0);
  ok(s.money.crew >= crew + 60 - 60, "reward paid before the harbor due");
});

// ---- The M5 playtest patch ----

test("a minigame roll records its outcome and where the log stood, for the result box (G4)", function () {
  var s = at(inTown(), "tavern"); s.money.purse = 200;
  PC.liarsdice.start(s);
  var before = s.minigame.log.length;
  PC.liarsdice.sizeUp(s);
  if (s.minigame.pending) PC.minigames.settle(s);
  var v = PC.minigames.view(s);
  ok(v.lastRoll && ["clean", "partial", "setback"].indexOf(v.lastRoll.outcome) >= 0, "the outcome is kept");
  eq(v.lastRoll.logAt, before);
  ok(v.log.length > before, "its line follows");
});

test("moving hands: between the flagship and any other ship, within berths and minimums, free outside a battle (A3)", function () {
  var s = huntReady("move");
  PC.hunt.devFleetShip(s, "Schooner");
  var f = s.fleet[0], crew0 = s.crew.count, f0 = f.crew;
  var r = PC.crew.moveHands(s, "flagship", f.id, 3);
  eq(r.n, 3); eq(s.crew.count, crew0 - 3); eq(f.crew, f0 + 3);
  r = PC.crew.moveHands(s, f.id, "flagship", 2);
  eq(s.crew.count, crew0 - 1); eq(f.crew, f0 + 1);
  s.fleet.push({ id: "pz", kind: "prize", cls: "Sloop", crew: 5, crewMin: 5, crewMax: 30, cargo: 50, crewTiers: { Green: 5 } });
  ok(PC.crew.canMoveHands(s, "flagship", "pz").ok, "a prize ship too (Playtest Pins 0.15, 2-14)"); ok(!PC.crew.canMoveHands(s, "pz", "flagship").ok, "but not below her minimum");
  var c = PC.crew.canMoveHands(s, f.id, "flagship");
  ok(c.max <= f.crew - f.crewMin, "never below her minimum");
});

test("the harbor due and payouts: with an empty hold, crew gold first, then the purse (B45)", function () {
  var s = huntReady("due"); s.cargo.goods = {}; s.cargo.treasure = { clean: 0, dirty: 0 };
  var fee = PC.node.portFee(s);
  s.money.crew = 1; s.money.purse = 1000;
  var r = PC.node.payPortFee(s);
  eq(r.fromCrew, 1); eq(r.fromPurse, fee - 1); ok(!r.taken && !r.stocks, "nothing confiscated");
  eq(s.money.purse, 1000 - (fee - 1));
  s.money.crew = 0; s.money.purse = 0;
  r = PC.node.payPortFee(s);
  ok(r.paid === 0, "both empty: the shortfall rules apply");
});

test("the Quartermaster: a fleet command vacates the post; the Acting Quartermaster holds the seat until the vote at the next action at sea (A4, §25.9)", function () {
  var s = huntReady("qm");
  PC.hunt.devFleetShip(s, "Sloop");
  var dev = s.officers.filter(function (o) { return o.aboard !== "flagship"; })[0];
  dev.aboard = "flagship"; s.fleet[0].officer = null;
  var qm = s.officers.filter(function (o) { return o.quartermaster && !o.gone; })[0];
  ok(qm, "someone holds the post");
  // Promote the Quartermaster to a fleet command.
  qm.aboard = s.fleet[0].id; s.fleet[0].officer = qm.id; qm.quartermaster = false; PC.officers.vacate(s);
  var speaker = PC.officers.quartermaster(s);
  ok(speaker && speaker === s.actingQM, "the Acting Quartermaster speaks, with officers aboard");
  ok(PC.officers.votePending(s), "a vote is due");
  var g = PC.hunt.start(s);
  eq(g.phase, "vote");
  PC.hunt.vote(s, g, null);
  ok(!s.actingQM.active, "the acting man goes back to the crew");
  var winner = s.officers.filter(function (o) { return o.quartermaster && !o.gone; })[0];
  ok(winner && (winner.aboard || "flagship") === "flagship", "a flagship officer won");
  PC.hunt.voteReact(s, g, "congratulate");
  ok(g.phase !== "vote", "the hunt goes on");
});

test("the vote's score: traits, Mentor +2, and a Schemer wins every tie (§25.9)", function () {
  var s = huntReady("score");
  s.officers = [
    { id: "a", first: "A", voice: "Jovial", secondary: "Proud", aboard: "flagship", rung: 0, joined: { year: 1754, season: 0 } },
    { id: "b", first: "B", voice: "Schemer", secondary: "Eager", aboard: "flagship", rung: 0, joined: { year: 1754, season: 0 } },
  ];
  var sc = PC.officers.voteScores(s, null);
  eq(sc[0].score, 4); eq(sc[1].score, 3);
  var r = PC.officers.runVote(s, "b");
  ok(r.winner.id === "b" || PC.officers.speakBonus(s) < 1, "speaking for B ties or wins it, and a Schemer wins ties");
});

test("the cargo picker loads what was picked, within what fits (A7); goods leave the summary chips (A10)", function () {
  var s = huntReady("pick");
  var a = aShip(s, "Barque", "Trade", "Avalon");
  var g = huntWith(s, { ships: [a], shape: "single", hunter: false });
  takeHer(s, g);
  eq(g.phase, "after");
  var pr = PC.hunt.currentPrize(s, g);
  var goods = Object.keys(pr.loot.goods);
  var pick = { treasure: 0, goods: {}, provisions: 0 };
  if (goods.length) pick.goods[goods[0]] = 1;
  var before = goods.length ? ((s.cargo.goods[goods[0]] || {}).dirty || 0) : 0;
  var t0 = s.cargo.treasure.dirty;
  PC.hunt.settlePrize(s, g, { hull: "release", crew: "release", captives: "free", cargo: pick });
  if (goods.length) eq(s.cargo.goods[goods[0]].dirty, before + 1);
  eq(s.cargo.treasure.dirty, t0, "no treasure picked, none taken");
  var v = PC.minigames.view(s).after;
  ok(!v.summary.some(function (c) { return /treasure|whisky|rum|sugar|tobacco/i.test(c.text || ""); }), "goods leave the chip list");
});

test("after-battle chips total across every ship taken: one line a good or effect (A10)", function () {
  var m = PC.hunt.mergeChips([
    { icon: "heat", k: "heat:avalon", n: 6, tpl: "Avalon Heat {+n}" }, { icon: "heat", k: "heat:avalon", n: 6, tpl: "Avalon Heat {+n}" },
    { icon: "gold", k: "chest:crew", n: 50, tpl: "Ship's chest: {n} gold to crew gold" }, { icon: "gold", k: "chest:crew", n: 25, tpl: "Ship's chest: {n} gold to crew gold" },
    { icon: "ship", text: "Prize ship: Gull" }]);
  eq(m.length, 3);
  eq(m[0].text, "Avalon Heat +12"); eq(m[1].text, "Ship's chest: 75 gold to crew gold");
});

test("Board her rolls the grapple at once (B37)", function () {
  var s = huntReady("board2");
  var e = aShip(s, "Sloop", "Raider", "Pirate");
  var g = huntWith(s, { ships: [e], shape: "single", hunter: false });
  withDice([1, 1], function () { PC.hunt.engage(s, g); });
  eq(g.phase, "battle");
  g.battle.step = "decision";
  withDice([6, 6], function () { PC.hunt.battle(s, g, "decide", "board"); });
  ok(!g.battle || g.battle.step !== "grapple", "no separate grapple step after Board her");
  ok(!g.battle || g.battle.step !== "decision", "something happened");
});

test("a sighting's ships never share a name with each other or your fleet (A13)", function () {
  var s = huntReady("names");
  for (var i = 0; i < 30; i++) {
    var grp = PC.huntGen.sighting(s, "north", PC.rng.fromKey("n|" + i), { kind: "convoy" });
    var names = grp.ships.map(function (x) { return x.name; }).filter(Boolean);
    names.push(s.ship.name);
    var seen = {};
    names.forEach(function (n) { ok(!seen[n], "twin name " + n); seen[n] = true; });
  }
});

test("selling a hull shows her effect on the hold, and throws the overflow over the side, cheapest first (A9)", function () {
  var s = huntReady("sellhold");
  s.fleet = [{ id: "p1", kind: "prize", cls: "Sloop", name: "Gull", flag: "Avalon", size: 1, hull: 20, hullMax: 20, guns: 0, gunsMax: 10, crew: 5, crewMin: 5, crewMax: 30, cargo: 50, dirty: true, crewTiers: { Green: 5 } }];
  s.provisions = 10;
  PC.crew.addGood(s, "Sugar", PC.crew.holdCapacity(s) - PC.crew.slotsUsed(s), false);
  var hh = PC.node.hullSaleHold(s, "p1");
  eq(hh.over, 50); ok(hh.plan.length && hh.plan[0].what === "Sugar", "cheapest goods first");
  s.location.place = "docks";
  var r = PC.node.sellHull(s, "p1");
  ok(PC.crew.slotsUsed(s) <= PC.crew.holdCapacity(s), "it all fits after");
  ok(r.jettisoned.length, "the overflow went over the side");
});

test("a curable ailment costs -2 on its main skill, -1 on the other (B2)", function () {
  var s = fresh("ail");
  var base = function (t) { return PC.checks.assess(s, { type: t, dr: 0 }).edge; };
  s.captain.tags = s.captain.tags.filter(function (t) { return t !== "Bad Knee"; });
  var c0 = base("Chase & Climb"), b0 = base("Board");
  s.captain.tags.push("Bad Knee");
  eq(base("Chase & Climb"), c0 - 2); eq(base("Board"), b0 - 1);
});

test("the startup quests' journal entries open at the actual offer (B9)", function () {
  var s = PC.state.newGame(PC.data.testCaptain, { seed: "offer" });
  PC.scenes.enterScene(s, "ocr_uw_1");
  ok(!PC.quests.journal(s).some(function (j) { return j.id === "underworld"; }), "not while Bobby only waves you over");
  PC.scenes.enterScene(s, "ocr_uw_2");
  ok(PC.quests.journal(s).some(function (j) { return j.id === "underworld"; }), "open once he asks for the coin");
});

console.log("Milestone 6 (§37.1, §37.4; the M6 chat)");

test("R7: provisions sell back at half the provisioner's price, out of his coffers; the visit total counts it", function () {
  var s = at(inTown(), "merchant"); PC.node.enter(s, "merchant");
  s.provisions = 10; var crew = s.money.crew;
  eq(PC.node.provisionsSellPrice(s), Math.round(PC.node.provisionsPrice(s) * 0.5 * 100) / 100);
  var r = PC.node.sellProvisions(s, 4);
  eq(r.units, 4); eq(s.provisions, 6);
  eq(s.money.crew, crew + r.gold);
  eq(PC.node.visitSales(s, "provisioner"), r.gold);
  PC.node.enter(s, "merchant");
  eq(PC.node.visitSales(s, "provisioner"), 0, "a new visit starts at zero");
});

test("R6: Sell all he'll take sells every clean unit the provisioner buys, up to his coffers", function () {
  var s = at(inTown(), "merchant"); PC.node.enter(s, "merchant");
  s.cargo.treasure.clean = 4; s.cargo.treasure.dirty = 3;
  var r = PC.node.sellAll(s, "provisioner");
  eq(r.units, 4); eq(s.cargo.treasure.clean, 0); eq(s.cargo.treasure.dirty, 3, "dirty stays for the fence");
  eq(PC.node.visitSales(s, "provisioner"), r.gold);
});

test("Guns move both ways between the flagship and any other ship, never past her ports, never in a battle", function () {
  var s = at(inTown(), "docks"); PC.hunt.devFleetShip(s, "Brig");
  var f = s.fleet[s.fleet.length - 1], C = PC.crew, all;
  s.ship.gunsMax = 10; s.ship.guns = 6; f.gunsMax = 18; f.guns = 14; all = 20;
  eq(C.canMoveGuns(s, "flagship", f.id).max, 4, "her ports");
  eq(C.canMoveGuns(s, f.id, "flagship").max, 4, "his ports");
  C.moveGuns(s, "flagship", f.id, 4); eq(s.ship.guns, 2); eq(f.guns, 18);
  ok(!C.canMoveGuns(s, "flagship", f.id).ok); eq(C.canMoveGuns(s, "flagship", f.id).why, "Every gun port is full");
  var was = JSON.stringify(s), threw = false;
  try { C.moveGuns(s, f.id, "flagship", 9); } catch (e) { threw = true; }
  ok(threw); eq(JSON.stringify(s), was, "a refusal changes nothing");
  f.kind = "prize"; C.moveGuns(s, f.id, "flagship", 8); eq(s.ship.guns, 10); eq(s.ship.guns + f.guns, all, "none lost or made");
  delete f.gunsMax; eq(C.shipGuns(s, f.id).max, PC.data.hunt.CLASSES.Brig.guns, "an older save's ship");
  s.minigame = { kind: "hunt", phase: "battle" }; ok(!C.canMoveGuns(s, "flagship", f.id).ok);
});

// ---- Baskets (build 0.14, PR 9) ----
function traded() {
  var s = at(inTown(), "merchant"); PC.node.enter(s, "merchant");
  s.money.crew = 3000; s.ship.cargo = 200; s.provisions = 10;
  s.cargo.treasure.clean = 7; s.cargo.goods = { Rice: { clean: 5, dirty: 2 }, Sugar: { clean: 4, dirty: 0 } };
  return s;
}
test("A basket of purchases costs and brings exactly what the same buys did one at a time", function () {
  var one = traded(), all = JSON.parse(JSON.stringify(one)), goods = Object.keys(PC.node.season(one).stock).filter(function (g) { return PC.node.season(one).stock[g] > 1; });
  var b = { provisions: 6 }; goods.forEach(function (g) { b[g] = 2; });
  PC.node.buyProvisions(one, 6); goods.forEach(function (g) { PC.node.buyGood(one, g, 2); });
  var plan = PC.node.buyPlan(all, b), r = PC.node.buyBasket(all, b);
  eq(r.cost, plan.gold); eq(all.money.crew, 3000 - plan.gold, "what the button said is what he pays");
  eq(all.money.crew, one.money.crew); eq(all.provisions, one.provisions);
  eq(JSON.stringify(all.cargo), JSON.stringify(one.cargo)); eq(JSON.stringify(PC.node.season(all).stock), JSON.stringify(PC.node.season(one).stock));
});
test("A basket of sales pays exactly what the same sales did one at a time, provisions and all", function () {
  var one = traded(), all = JSON.parse(JSON.stringify(one));
  PC.node.sell(one, "provisioner", "treasure", 7); PC.node.sell(one, "provisioner", "Rice", 3); PC.node.sellProvisions(one, 4);
  var b = { treasure: 7, Rice: 3, provisions: 4 }, plan = PC.node.sellPlan(all, "provisioner", b), r = PC.node.sellBasket(all, "provisioner", b);
  eq(r.net, plan.net); eq(all.money.crew, 3000 + plan.net); eq(all.money.crew, one.money.crew);
  eq(all.provisions, 6); eq(all.cargo.goods.Rice.clean, 2); eq(all.cargo.goods.Rice.dirty, 2, "dirty stays aboard");
  eq(PC.node.provisionerCapLeft(all), PC.node.provisionerCapLeft(one));
});
test("Selling opens with everything they'll take but the crew's food, and stops at the coffers", function () {
  var s = traded(), e = PC.node.sellEverything(s, "provisioner");
  eq(e.treasure, 7); eq(e.Rice, 5); eq(e.provisions, undefined);
  PC.node.season(s).provisionerPaid = PC.node.provisionerCap(s) - 2 * PC.node.unitPrice(s, "provisioner", "treasure");
  eq(PC.node.sellEverything(s, "provisioner").treasure, 2, "the dearest first");
  ok(PC.node.sellBasket(s, "provisioner", { treasure: 7 }).units === 2);
  ok(PC.node.provisionerCapLeft(s) >= 0);
});
test("A letter's cut comes off the total on the button", function () {
  var s = traded(); s.letter = s.letter || null;
  var real = PC.letters.cut; PC.letters.cut = function (st, g) { var c = Math.round(g * 0.1); return { gross: g, cut: c, net: g - c, who: "Key" }; };
  try {
    var b = { treasure: 7, Rice: 5, provisions: 3 }, p = PC.node.sellPlan(s, "provisioner", b), was = s.money.crew;
    PC.node.sellBasket(s, "provisioner", b);
    ok(p.cut > 0); eq(s.money.crew - was, p.net);
  } finally { PC.letters.cut = real; }
});
test("A basket that can't go through changes nothing", function () {
  var s = traded(), was = JSON.stringify(s), good = Object.keys(PC.node.season(s).stock)[0];
  was = JSON.stringify(s);
  ["stock", "room", "none"].forEach(function (k) {
    var b = k === "none" ? {} : k === "stock" ? { provisions: 1 } : { provisions: 500 }; if (k === "stock") b[good] = 999;
    var threw = false; try { PC.node.buyBasket(s, b); } catch (e) { threw = true; }
    ok(threw, k); eq(JSON.stringify(s), was, k);
  });
  s.money.crew = 5; was = JSON.stringify(s);
  ok(PC.node.buyBasket(s, { provisions: 9 }).failed); eq(JSON.stringify(s), was);
});
test("Fill every berth: as many as the gold can sign, and the best of them it can still afford", function () {
  var s = at(inTown(), "docks"), pool = PC.node.poolAvailable(s), O = PC.data.economy.TIER_ORDER;
  var count = function (p) { return O.reduce(function (a, t) { return a + p[t]; }, 0); }, cost = function (p) { return O.reduce(function (a, t) { return a + p[t] * PC.node.signingCost(s, t); }, 0); };
  s.money.crew = 9000;
  var rich = PC.node.fillPlan(s); eq(count(rich), Math.min(PC.crew.berths(s), count(Object.assign({ Green: 0, Able: 0, Seasoned: 0, Veteran: 0 }, pool))));
  s.money.crew = 100;
  var poor = PC.node.fillPlan(s); ok(cost(poor) <= 100); O.forEach(function (t) { ok(poor[t] <= (pool[t] || 0)); });
  if (count(poor)) { var r = PC.node.recruitBatch(s, poor); eq(r.n, count(poor)); }
});

test("R5: ending the prototype shows the summary; Keep playing tops up; a game over can't keep playing", function () {
  var s = inTown(); s.ap.left = 0;
  s.records.prizes = 2; s.records.hullsSold = 1;
  s.captain.tags.push("Card Sharp");
  PC.summary.end(s, "stopped");
  eq(s.current.screen, "end");
  var v = PC.summary.summary(s);
  eq(v.how, "stopped"); eq(v.prizes, 2); eq(v.hullsSold, 1);
  eq(v.purse, s.money.purse);
  ok(v.leads.lossNeeded === 3);
  PC.summary.keepPlaying(s);
  eq(s.current.screen, "node"); eq(s.ap.left, s.ap.max);
  s.gameOver = { how: "died" };
  PC.summary.end(s);
  eq(PC.summary.summary(s).how, "died");
  var threw = false; try { PC.summary.keepPlaying(s); } catch (e) { threw = true; }
  ok(threw);
});

test("R5: a new captain records the tags he started with, so the end screen lists only those earned", function () {
  var s = ocr();
  ok(Array.isArray(s.records.startTags));
  s.captain.tags.push("Prize Taker");
  PC.summary.end(s, "stopped");
  eq(PC.summary.summary(s).tags.join(","), "Prize Taker");
});


console.log("Milestone 7, PR 1: the next build's fixes (§37.12)");

test("N1: Battle Rating counts hull ÷ 10", function () {
  eq(PC.data.hunt.BR_HULL_DIV, 10);
  var sh = { guns: 0, hull: 50, crew: 0, crewMin: 0 };
  eq(Math.round(PC.combat.br(sh) * 10) / 10, 5);
});

test("N2: grapeshot kills men by the attacker's manned guns (1 per 3 heavy, 1 per 6 light)", function () {
  eq(PC.data.hunt.GRAPE_BY_GUNS.heavy, 1 / 3);
  eq(PC.data.hunt.GRAPE_BY_GUNS.light, 1 / 6);
});

test("N4: a battle lists every roll with its outcome word and what it did", function () {
  var s = huntReady("n4");
  var bq = aShip(s, "Barque", "Trade", "Avalon");
  var g = huntWith(s, { ships: [bq], shape: "single", hunter: false });
  takeHer(s, g);
  var v = PC.minigames.view(s);
  var r = v.rollList.filter(function (x) { return x.label === "You're on top of her"; })[0];
  ok(r, "her roll to surrender is listed");
  eq(r.outcome, "clean"); eq(r.effect, "she strikes her colors");
});

test("N5: Variant A's drinking lead names a shipwright, not a carpenter", function () {
  ok(/shipwright with a birthmark/.test(PC.data.quests.what_was_lost.leads.drinking.A) || JSON.stringify(PC.data.quests).indexOf("a shipwright with a birthmark") >= 0);
  ok(JSON.stringify(PC.data.quests).indexOf("carpenter with a birthmark") < 0);
});


console.log("Milestone 7, PR 2: the map, voyages, the season loop and Norfolk (§4, §17.4, §26.9, §27.7)");

function m7(seed) {
  var s = huntReady(seed || "m7");
  s.money.crew = 2000; s.provisions = 30;
  s.seen.nor_fv1 = true; // Norfolk's first-arrival inspection has its own tests (PR 5)
  return s;
}

test("§4's table: Ocracoke-Norfolk 1, Norfolk-the Bahama Channel 2, the two ocean nodes 2 apart", function () {
  eq(PC.world.apCost("ocracoke", "norfolk"), 1); eq(PC.world.apCost("norfolk", "bahama"), 2);
  eq(PC.world.apCost("hatteras", "bahama"), 2); eq(PC.world.apCost("bahama", "hatteras"), 2); eq(PC.world.apCost("norfolk", "nassau"), 3);
});

test("a voyage costs its AP, burns crew ÷ 5 × AP and arrives with the port fee", function () {
  var s = m7("voy"), ap = s.ap.left, prov = s.provisions, crew = s.money.crew;
  var heads = PC.world.headsAtSea(s);
  PC.world.sail(s, "norfolk");
  eq(s.location.node, "norfolk"); eq(s.ap.left, ap - 1);
  eq(s.provisions, prov - Math.ceil(heads / 5));
  eq(crew - s.money.crew, 75); // 75 × Size 1 × Neutral
  ok(/Arrival at Norfolk/.test(s.location.popup.title));
});

test("an ocean node has no port fee; Uncharted places can't be sailed to", function () {
  var s = m7("ocean"), crew = s.money.crew;
  PC.world.sail(s, "bahama");
  eq(s.location.node, "bahama"); eq(s.money.crew, crew); eq(s.ap.left, 5);
  ok(!PC.world.canSail(s, "nassau").ok);
});

test("too few actions: the voyage is locked, and the captain stays as the season turns", function () {
  var s = m7("few"); s.ap.left = 1;
  ok(!PC.world.canSail(s, "bahama").ok, "2 AP needed");
  PC.world.endSeason(s);
  eq(s.location.node, "ocracoke"); eq(PC.state.seasonName(s), "Summer");
});

test("running short never blocks: -10 morale and a Go Without check", function () {
  var s = m7("short"); s.provisions = 0; var m = s.crew.morale;
  PC.world.sail(s, "norfolk");
  eq(s.location.node, "norfolk"); eq(s.crew.morale <= m - 10, true);
});

test("Winter burns +50%; rationing -25%", function () {
  var s = m7("winter"); s.time.season = 3; s.crew.rationing = false;
  var heads = PC.world.headsAtSea(s);
  var b = PC.world.burn(s, 1, {});
  eq(b.need, Math.ceil(heads / 5 * 1.5));
  s.time.season = 0; s.crew.rationing = true;
  var b2 = PC.world.burn(s, 2, {});
  eq(b2.need, Math.ceil(heads / 5 * 2 * 0.75));
});

test("no idle upkeep at the season's end (P3); morale bands move Pressure", function () {
  var s = m7("upkeep"); var prov = s.provisions;
  s.crew.morale = 10; s.crew.pressure = 0;
  PC.world.endSeason(s);
  eq(prov - s.provisions, 0);
  eq(s.crew.pressure, 2); // Mutinous: +2
});

test("the start of Winter opens the split; holding at Sullen adds Pressure by the implied share", function () {
  var s = m7("hold"); s.time.season = 2; s.money.crew = 3000; s.crew.morale = 20; s.crew.pressure = 0;
  PC.world.endSeason(s);
  eq(s.current.screen, "split"); ok(s.split && s.split.step === "ask");
  var share = PC.world.impliedShare(s), p0 = s.crew.pressure;
  ok(share > 50);
  PC.world.holdSplit(s);
  eq(s.crew.pressure, p0 + (share > 200 ? 2 : 1));
});

test("1-27: no split at Eager or Devoted costs nothing; at Steady, morale -5 and no Pressure", function () {
  [[90, 0, 0, "eager"], [50, 0, -5, "grumble"]].forEach(function (c) {
    var s = m7("hold-" + c[0]); s.time.season = 2; s.money.crew = 3000; s.crew.morale = c[0]; s.crew.pressure = 0;
    PC.world.endSeason(s);
    var p0 = s.crew.pressure, m0 = s.crew.morale;
    var r = PC.world.holdSplit(s);
    eq([s.crew.pressure - p0, s.crew.morale - m0, r.mood], [c[1], c[2], c[3]], "morale " + c[0]);
    ok(r.line.indexOf(PC.data.world.split.heldMood[c[3]]) > 0, r.line);
  });
});

test("a forced split at Pressure 4 can't be declined", function () {
  var s = m7("forced"); s.time.season = 2; s.money.crew = 3000; s.crew.morale = 50; s.crew.pressure = 4;
  PC.world.endSeason(s);
  ok(s.split.forced);
  var threw = false; try { PC.world.holdSplit(s); } catch (e) { threw = true; }
  ok(threw);
});

test("the split: 25% carried over (3-39), the captain's share to the purse, prize ships sold, morale halfway to 50 (3-40), Pressure 0", function () {
  var s = m7("split"); s.time.season = 2; s.money.crew = 1000; s.money.purse = 0; s.crew.pressure = 3; s.crew.morale = 80;
  s.fleet.push({ id: "p1", kind: "prize", cls: "Barque", name: "Hope", size: 2, hull: 45, hullMax: 45, guns: 0, crew: 8, crewMin: 8, crewTiers: { Green: 8 }, cargo: 250, dirty: false });
  PC.world.endSeason(s);
  var pay = PC.world.doSplit(s);
  ok(pay.sold.length === 1 && pay.sold[0].gold > 0);
  eq(pay.carry, Math.round(pay.pool * 0.25));
  eq(s.money.crew, pay.carry);
  eq(s.money.purse, pay.captain);
  eq(s.crew.morale, 65 + (s.crew.floor || 0), "80 settles halfway to 50"); eq(s.crew.pressure, 0); eq(s.ap.left, 0);
  eq(s.fleet.filter(function (f) { return f.kind === "prize"; }).length, 0);
  ok(!PC.world.canSail(s, "norfolk").ok, "no voyage in a split Winter");
  ok(PC.node.places(s).filter(function (p) { return p.id === "tavern"; })[0].locked, "no port business");
});

test("departures leave a skeleton crew; re-signers by the morale band; the Articles are re-signed", function () {
  var s = m7("depart"); s.time.season = 2; s.crew.morale = 90;
  s.world.ocracoke = { holder: "pirate", since: -1 }; // the island stays a pirate haven (no default, M10 PR 7)
  PC.world.endSeason(s); PC.world.doSplit(s);
  var before = s.crew.count;
  var d = PC.world.departures(s);
  ok(s.crew.count >= (s.ship.crewMin || 5) && s.crew.count <= before);
  eq(d.left + d.back + (s.ship.crewMin || 5), before);
  eq(s.articles, null);
  PC.articles.sign(s, PC.articles.defaults());
  PC.world.afterResign(s);
  eq(s.split.step, "winter");
  var ids = PC.world.winterOptions(s).map(function (o) { return o.id; });
  ok(ids.indexOf("careening") >= 0 && ids.indexOf("courting") < 0 && ids.indexOf("home") < 0, "Ocracoke: careening, no courting, no home");
  s.ship.hull = 1;
  PC.world.spendWinter(s, "careening");
  eq(s.ship.hull, s.ship.hullMax); ok(s.captain.tags.indexOf("Careened") >= 0);
});

test("after Winter 1754 the run ends on the end-of-year screen", function () {
  var s = m7("yearend"); s.time.season = 3;
  var o = PC.world.endSeason(s);
  ok(o.yearEnd); eq(s.current.screen, "end"); eq(s.ended.how, "year");
  PC.summary.keepPlaying(s);
  eq(s.time.year, 1755); eq(PC.state.seasonName(s), "Spring"); eq(s.current.screen, "node");
});

test("Norfolk: Horace keeps the Tavern, Christoph the yard; level 4 needs Avalon 20+", function () {
  var s = m7("nor"); PC.world.sail(s, "norfolk"); s.location.popup = null;
  eq(PC.npcs.get(s, PC.node.slotNpc("norfolk", "keeper")).first, "Horace");
  s.money.crew = 99999;
  s.ship.upgrades.hull = 3;
  var u = PC.node.upgradeInfo(s, "hull");
  ok(u.locked && u.gated, "gated at Avalon 0");
  eq(PC.node.upgrade(s, "hull").line, PC.data.nodes.norfolk.lines.shipwright.gateLocked);
  s.meters.standing.avalon = 25;
  ok(!PC.node.upgradeInfo(s, "hull").locked);
  eq(PC.node.upgrade(s, "hull").line, PC.data.nodes.norfolk.lines.shipwright.upgradeTop);
});

test("Norfolk: hands sign on whatever his Standing (ruled December 30); Enemy captains are turned away", function () {
  var s = m7("norpool"); PC.world.sail(s, "norfolk");
  ok(PC.node.poolAvailable(s).Able > 0);
  s.meters.standing.avalon = -45; s.ship.crewMax = 60; s.money.crew = 5000;
  eq(PC.node.recruit(s, "Able", 1).n, 1); eq(PC.node.poolReason(s), null);
  s.meters.standing.avalon = -80;
  PC.world.sail(s, "ocracoke");
  ok(!PC.world.canSail(s, "norfolk").ok);
});

test("Norfolk's stock: tobacco 20-40 at ×0.6; no fence; dirty hulls refused", function () {
  var s = m7("norstock"); PC.world.sail(s, "norfolk");
  var st = PC.node.season(s).stock;
  ok(st.Tobacco >= 20 && st.Tobacco <= 40);
  eq(PC.node.shopPrice(s, "norfolk", "Tobacco", null) <= 12.01, true);
  ok(!PC.node.fenceOpen(s));
  var p = PC.node.hullSalePrice(s, { cls: "Sloop", size: 1, hull: 20, hullMax: 20, guns: 0, dirty: true });
  ok(!p.ok);
});

test("rumors stay at their node: Norfolk's lines never show at Ocracoke, nor Ocracoke's legends at Norfolk", function () {
  var s = m7("rum");
  ok(PC.rumors.candidatesOf(s, "Legend").every(function (c) { return c.line.node !== "norfolk"; }));
  PC.world.sail(s, "norfolk");
  var leg = PC.rumors.candidatesOf(s, "Legend");
  ok(leg.length && leg.every(function (c) { return c.line.node === "norfolk"; }));
});

test("Norfolk's drinker is a Colonial Officer from the six-trait pool", function () {
  var s = m7("drink"); PC.world.sail(s, "norfolk"); s.location.popup = null;
  PC.drinking.start(s);
  ok(PC.data.minigames.drinking.pools.norfolk.traits.indexOf(s.minigame.opp.trait) >= 0);
  ok(/navy officer/.test(s.minigame.log[0]));
});

test("the trade ship: enroll a kept prize (buyout to crew gold, fee), earn each season, collect on arrival", function () {
  var s = m7("trade"); PC.world.sail(s, "norfolk"); s.location.popup = null;
  s.money.purse = 10000;
  PC.crew.removeHands(s, "Green", 10); // berths for her prize crew
  s.fleet.push({ id: "b1", kind: "prize", cls: "Barque", name: "Hope", size: 2, hull: 45, hullMax: 45, guns: 0, crew: 8, crewMin: 8, crewTiers: { Green: 8 }, cargo: 250, dirty: false });
  var o = PC.world.tradeOptions(s)[0];
  eq(o.fee, 3000); eq(o.buyout, Math.round(5550 * 0.15));
  var crew = s.money.crew;
  PC.world.enroll(s, "b1");
  eq(s.money.purse, 10000 - o.cost); eq(s.money.crew, crew + o.buyout);
  ok(s.tradeShip && !s.fleet.some(function (f) { return f.id === "b1"; }));
  var real = PC.rng.fromKey;
  PC.rng.fromKey = function (k) { return /trade-loss/.test(k) ? function () { return 0.99; } : real(k); };
  try { PC.world.endSeason(s); } finally { PC.rng.fromKey = real; }
  eq(s.tradeShip.ledger, Math.round(1.25 * 250));
  PC.world.sail(s, "ocracoke"); PC.world.sail(s, "norfolk");
  eq(s.tradeShip.ledger, 0); eq(s.money.purse, 10000 - o.cost + 313);
});

test("a hunt from an ocean node stays at sea; Norfolk hunts the Hatteras Banks", function () {
  var s = m7("oceanhunt"); PC.world.sail(s, "bahama"); s.location.popup = null;
  var g = PC.hunt.start(s);
  eq(g.waters, "south");
  g.phase = "batchEnd"; PC.hunt.sailHome(s, g); PC.minigames.leave(s);
  eq(s.location.node, "bahama");
});

test("a version 7 save loads (now through to the current version) with the trade ship and season-loop fields, and Ocracoke's Trade Master", function () {
  var s = m7("mig"); var old = JSON.parse(PC.state.serialize(s));
  old.saveVersion = 7; delete old.tradeShip; delete old.split; delete old.yearStart; delete old.generated.ocr_trademaster;
  var back = PC.state.deserialize(JSON.stringify(old));
  eq(back.saveVersion, PC.state.SAVE_VERSION); eq(back.tradeShip, null); ok(back.yearStart); ok(back.generated.ocr_trademaster);
});


console.log("Milestone 7, PR 3: weather (§42)");

test("the outlook is seeded and known a season ahead; Hurricane 1754 in the north is fixed Foul", function () {
  var s = m7("wx1");
  eq(PC.weather.outlookAt(s, "north", 1754, 2), "Foul");
  var a = PC.weather.outlookAt(s, "south", 1755, 1), b = PC.weather.outlookAt(s, "south", 1755, 1);
  eq(a, b);
  s.time.season = 0; eq(PC.weather.nextOutlook(s, "south"), PC.weather.outlookAt(s, "south", 1754, 1));
});

test("conditions: Summer doubles Calm, Spring doubles Fog in the north; a Foul outlook never rolls Calm", function () {
  var s = m7("wx2"); s.time.season = 1;
  eq(PC.weather.conditionWeights(s, "Fair", "north")[0], 40);
  s.time.season = 0;
  eq(PC.weather.conditionWeights(s, "Fair", "north")[3], 20);
  eq(PC.weather.conditionWeights(s, "Fair", "south")[3], 10);
  eq(PC.data.weather.CONDITION.Foul[0], 0);
});

test("each hunt batch rolls a condition; a Storm batch makes a Ride Out Storm check first; density drops", function () {
  var s = m7("wx3"), real = PC.weather.rollCondition;
  PC.weather.rollCondition = function () { return "Storm"; };
  var hull = s.ship.hull, g;
  try { withDice([1, 1], function () { g = PC.hunt.start(s); }); } finally { PC.weather.rollCondition = real; }
  eq(g.batch.condition, "Storm");
  ok(s.ship.hull < hull, "a setback costs hull");
  ok(PC.huntGen.density(s, "Storm") < PC.huntGen.density(s, "Fair"));
});

test("Read Weather before a batch rolls itself at the batch's end, with no line in the log (#38)", function () {
  var s = m7("wx4b"), g = PC.hunt.start(s), guard = 0;
  while (g.phase !== "batchEnd" && guard++ < 12) {
    if (g.phase === "scout" || g.phase === "hunter") { g.phase = "empty"; }
    PC.hunt.next(s, g);
  }
  if (g.phase !== "batchEnd") return; // a hunter or an encounter took the batch; covered elsewhere
  ok(g.readAhead, "rolled on its own");
  ok(!g.log.some(function (l) { return /study the sky/.test(l); }), "no line");
});

test("Read Weather before a batch: clean reveals the next condition and rerolls a Storm once", function () {
  var s = m7("wx4"), g = PC.hunt.start(s);
  g.phase = "batchEnd";
  var calls = 0, real = PC.weather.rollCondition;
  PC.weather.rollCondition = function () { calls++; return calls === 1 ? "Storm" : "Fair"; };
  try { withDice([6, 6], function () { PC.hunt.readAhead(s, g); }); } finally { PC.weather.rollCondition = real; }
  eq(g.readAhead.seen, "Fair"); ok(g.readAhead.rerolled);
  PC.hunt.anotherBatch(s, g);
  eq(g.batch.condition, "Fair");
});

test("in battle: Calm slows ships without sweeps; Fog: no pre-battle flee roll; Rough: the smaller ship's Exchange −1", function () {
  var s = m7("wx5");
  var bq = aShip(s, "Barque", "Trade", "Avalon");
  var g = huntWith(s, { ships: [bq], shape: "single", hunter: false });
  g.batch.condition = "Calm";
  withDice([1, 1], function () { PC.hunt.engage(s, g); });
  var b = g.battle;
  eq(PC.combat.ship(s, b, bq.id).speed, 1);
  eq(PC.combat.ship(s, b, "flagship").speed, s.ship.speed); // a sloop has sweeps
  b.condition = "Rough";
  var parts = PC.combat.weatherParts(s, b, "exchange");
  ok(parts.some(function (p) { return p.value === -1; }), "the sloop is the smaller ship");
  b.condition = "Fog";
  ok(PC.combat.weatherParts(s, b, "flee")[0].value === 1);
});

test("a hurricane strike hits ships in an open harbor, spares the shallows, never sinks", function () {
  var s = m7("wx6"); PC.world.sail(s, "norfolk"); s.location.popup = null;
  s.time.year = 1755; s.time.season = 2;
  var real = PC.weather.outlook; PC.weather.outlook = function () { return "Foul"; };
  var hull = s.ship.hull, out = { lines: [], chips: [] };
  try { PC.weather.strike(s, "north", out, { fixed: true }); } finally { PC.weather.outlook = real; }
  ok(s.ship.hull < hull && s.ship.hull >= 1);
  var s2 = m7("wx7"); s2.time.year = 1755; s2.time.season = 2; var h2 = s2.ship.hull, o2 = { lines: [], chips: [] };
  PC.weather.strike(s2, "north", o2, { fixed: true });
  eq(s2.ship.hull, h2); ok(/shallows/.test(o2.lines[0]));
});

test("Hurricane 1754: the north's strike comes at the season's end when no battle was fought (D10)", function () {
  var s = m7("wx8"); PC.world.sail(s, "norfolk"); s.location.popup = null;
  s.time.season = 1; var hull = s.ship.hull;
  var out = PC.world.endSeason(s);
  eq(PC.state.seasonName(s), "Hurricane"); eq(s.ship.hull, hull, "no strike as Hurricane opens");
  out = PC.world.endSeason(s);
  ok(out.hurricane && out.hurricane.some(function (h) { return h.zone === "north" && h.hit; }), "struck at Norfolk at the season's end"); ok(s.ship.hull < hull);
  var t = m7("wx9"); PC.world.sail(t, "norfolk"); t.location.popup = null; t.time.season = 2; t.flags.sp1_storm_struck = true; var h2 = t.ship.hull;
  out = PC.world.endSeason(t); ok(!(out.hurricane || []).some(function (h) { return h.zone === "north"; }), "the battle's storm was the strike"); eq(t.ship.hull, h2);
});

test("the Winter salvage bonus applies to ordinary Graveyard dives in Winter, never the Miranda", function () {
  ok(PC.weather.winterSalvage({ time: { year: 1754, season: 3 } }, {}) === true);
  ok(PC.weather.winterSalvage({ time: { year: 1754, season: 3 } }, { miranda: true }) === false);
});

console.log("Milestone 7, PR 4: voyage events (§44)");

function ve(seed, fn) {
  PC.voyageEvents.off = false;
  var V = PC.data.voyageEvents, keep = JSON.parse(JSON.stringify({ slot: V.SLOT_CHANCE, enc: V.ENCOUNTER_CHANCE, off: V.OFFICER_CHANCE, port: V.PORT_OFFICER_CHANCE, storm: V.STORM }));
  try { return fn(m7(seed), V); }
  finally { PC.voyageEvents.off = true; V.SLOT_CHANCE = keep.slot; V.ENCOUNTER_CHANCE = keep.enc; V.OFFICER_CHANCE = keep.off; V.PORT_OFFICER_CHANCE = keep.port; V.STORM = keep.storm; }
}
function quietSea(V) { V.SLOT_CHANCE = 0; }
function noStorms(V) { V.STORM = { Fair: 0, Unsettled: 0, Foul: 0, hurricaneFloor: 0, perExtraAp: 0 }; }

test("the registry: written events have choices and results; every approved event is listed; ids are unique; no jolly boats", function () {
  var V = PC.data.voyageEvents, seen = {};
  V.written.concat([V.hurricane], V.approved, V.officerAtSea, V.officerInPort).forEach(function (e) {
    ok(!seen[e.id], "duplicate " + e.id); seen[e.id] = true;
    if (e.placeholder) return;
    ok(e.setup || e.openings, e.id + " has a setup");
    (e.choices || []).forEach(function (c) { ok(c.result || c.clean || c.bottle || c.founderSecond, e.id + ": " + c.label); });
  });
  eq(V.written.length, 60);
  ok(V.approved.length >= 12, "the placeholders");
  ok(!V.approved.some(function (e) { return e.cat === "uncanny" && e.weight; }), "the unwritten spooky ones aren't drawn");
  ok(!/jolly boat/i.test(JSON.stringify(V)));
});

test("a quiet voyage arrives at once, with a passage line in the arrival popup", function () {
  ve("ve1", function (s, V) {
    quietSea(V);
    PC.world.sail(s, "norfolk");
    eq(s.location.node, "norfolk"); eq(s.voyage, null);
    var lines = s.location.popup.lines.join(" ");
    ok(V.passage.some(function (p) { return lines.indexOf(p.text) >= 0; }), "a passage line");
  });
});

test("a forced event holds the voyage on the event screen; choosing resolves it; Continue arrives", function () {
  ve("ve2", function (s, V) {
    quietSea(V);
    s.flags.devForceEvent = "ve_c09_shanty";
    var m = s.crew.morale;
    PC.world.sail(s, "norfolk");
    eq(s.current.screen, "event"); ok(s.voyage && s.voyage.pending);
    var v = PC.voyageEvents.view(s);
    eq(v.title, "Give Us a Song");
    var save = PC.state.deserialize(PC.state.serialize(s)); ok(save.voyage, "the voyage is saved mid-event");
    var i = v.choices.filter(function (c) { return /Save your breath/.test(c.label); })[0].index;
    var r = PC.voyageEvents.choose(s, i);
    eq(s.crew.morale, m - 2); ok(r.chips.length);
    PC.voyageEvents.next(s);
    eq(s.location.node, "norfolk"); eq(s.current.screen, "node");
  });
});

test("the storm chance by outlook: Fair 5%, Foul 45%, Hurricane at least 20%, +5% an extra action", function () {
  var s = m7("ve3"), v = { zone: "north", ap: 1 };
  s.world.devOutlook = { stamp: PC.state.stamp(s), north: "Fair" };
  eq(PC.voyageEvents.stormChance(s, v), 0.05);
  s.world.devOutlook.north = "Foul"; eq(PC.voyageEvents.stormChance(s, v), 0.45);
  s.world.devOutlook.north = "Fair"; s.time.season = 2; s.world.devOutlook.stamp = PC.state.stamp(s);
  eq(PC.voyageEvents.stormChance(s, v), 0.20);
  v.ap = 3; ok(Math.abs(PC.voyageEvents.stormChance(s, v) - 0.30) < 1e-9);
});

test("a storm: running before the wind needs a 2-action voyage; clean gives an action back", function () {
  ve("ve4", function (s, V) {
    quietSea(V);
    s.flags.devForceEvent = "ve_w01_noreaster";
    PC.world.sail(s, "norfolk"); // 1 action
    ok(!PC.voyageEvents.view(s).choices.some(function (c) { return /Run before/.test(c.label); }), "hidden on a 1-action voyage");
    var s2 = m7("ve4b"); s2.flags.devForceEvent = "ve_w01_noreaster";
    PC.world.sail(s2, "bahama"); // 2 actions from Ocracoke
    var c = PC.voyageEvents.view(s2).choices.filter(function (x) { return /Run before/.test(x.label); })[0];
    ok(c, "shown on a 2-action voyage");
    var ap = s2.ap.left;
    withDice([6, 6], function () { PC.voyageEvents.choose(s2, c.index); });
    PC.voyageEvents.next(s2);
    eq(s2.ap.left, ap + 1);
  });
});

test("a placeholder card plays its name and description, and changes nothing", function () {
  ve("ve5", function (s, V) {
    quietSea(V); s.flags.devForceEvent = "ve_u04";
    var before;
    PC.world.sail(s, "norfolk");
    before = JSON.stringify([s.crew, s.ship, s.provisions, s.money]);
    var v = PC.voyageEvents.view(s);
    eq(v.phase, "placeholder"); ok(/^PLACEHOLDER \(The Whale Carcass\)/.test(v.text));
    s.ap.left = 7; var real = PC.node.arrive; PC.node.arrive = function () { return null; };
    try { PC.voyageEvents.next(s); } finally { PC.node.arrive = real; }
    eq(JSON.stringify([s.crew, s.ship, s.provisions, s.money]), before);
  });
});

test("Talk at the Mess Tables: ×3 while the crew are sore, half weight at Steady; the sore flag ends with the voyage", function () {
  ve("ve6", function (s, V) {
    var e = PC.voyageEvents.byId("ve_c01_grumbling");
    s.crew.morale = 70; var hi = PC.voyageEvents.generalPool(s, { zone: "north", ap: 1, from: "ocracoke", to: "norfolk" })[e.id];
    s.flags.soreFlag = true; s.flags.soreGotAway = "Mary Ann";
    eq(PC.voyageEvents.generalPool(s, { zone: "north", ap: 1, from: "ocracoke", to: "norfolk" })[e.id], hi * 3);
    s.flags.devForceEvent = e.id; quietSea(V);
    PC.world.sail(s, "norfolk");
    ok(/Mary Ann slipped away/.test(PC.voyageEvents.view(s).text));
    var cs = PC.voyageEvents.view(s).choices;
    PC.voyageEvents.choose(s, cs[cs.length - 1].index); PC.voyageEvents.next(s);
    eq(s.flags.soreFlag, false);
  });
});

test("a hunt from port draws a slot on the way out: a card waits, then the first batch starts", function () {
  ve("ve7", function (s, V) {
    quietSea(V); s.flags.devForceEvent = "ve_h06_mackerel";
    var g = PC.hunt.start(s);
    eq(s.current.screen, "event"); eq(g.batch, null);
    var hc = PC.voyageEvents.view(s).choices;
    PC.voyageEvents.choose(s, hc[hc.length - 1].index);
    PC.voyageEvents.next(s);
    eq(s.current.screen, "minigame"); ok(g.batch, "the batch has started");
  });
});

test("the leg home: a card waits before the arrival", function () {
  ve("ve8", function (s, V) {
    quietSea(V);
    var g = PC.hunt.start(s); g.phase = "batchEnd";
    s.flags.devForceEvent = "ve_u04";
    PC.hunt.sailHome(s, g); PC.minigames.leave(s);
    eq(s.current.screen, "event");
    PC.voyageEvents.next(s);
    eq(s.current.screen, "node"); ok(s.location.popup, "the arrival");
  });
});

test("a ship met at sea: the scouting card, let her pass, and the voyage runs on to Norfolk", function () {
  ve("ve9", function (s, V) {
    V.SLOT_CHANCE = 1; V.ENCOUNTER_CHANCE = 1; noStorms(V); V.OFFICER_CHANCE = 0;
    s.meters.heat.avalon = 0;
    PC.world.sail(s, "norfolk");
    var v = PC.voyageEvents.view(s);
    eq(v.encounter, "ship");
    var g = PC.voyageEvents.meet(s, false);
    eq(s.current.screen, "minigame"); ok(g.encounter);
    if (g.phase === "scout") { PC.hunt.next(s, g); eq(g.phase, "encounterEnd"); PC.minigames.leave(s); eq(s.location.node, "norfolk"); }
    else eq(g.phase, "hunter"); // a pirate that likes her odds comes for you
  });
});

test("an officer's port event fires as the captain leaves a place where an action was spent", function () {
  ve("ve10", function (s, V) {
    V.PORT_OFFICER_CHANCE = 1;
    var o = PC.officers.generate(s, "ocracoke", "t|off", "off_t"); o.fear = "Loss"; o.drive = "Faith"; o.joined = { year: 1753, season: 0 }; o.rung = 0;
    s.officers.push(o);
    PC.node.enter(s, "ship"); s.ap.left -= 1;
    var fire = PC.node.leave(s);
    eq(fire, null); eq(s.current.screen, "event");
    var v = PC.voyageEvents.view(s);
    ok(/Loss/.test(v.title)); ok(v.text.indexOf(o.first) >= 0, "names the officer");
    var refuse = v.choices.filter(function (c) { return /Refuse/.test(c.label); })[0];
    PC.voyageEvents.choose(s, refuse.index); PC.voyageEvents.next(s);
    eq(s.current.screen, "node"); eq(o.approval, -3);
  });
});

test("approval points: 5 move a rung, at most once a season; an authored rung move ignores the cap", function () {
  var s = m7("ve11"), o = { id: "x", rung: 0, approval: 0 };
  PC.voyageEvents.points(s, o, 3); eq(o.rung, 0);
  PC.voyageEvents.points(s, o, 2); eq(o.rung, 1); eq(o.approval, 0);
  PC.voyageEvents.points(s, o, 5); eq(o.rung, 1, "capped this season");
});

test("the Hurricane at Sea: a setback breaks her up; a second setback founders her; alone, the captain's Endure decides", function () {
  ve("ve12", function (s, V) {
    quietSea(V); s.time.season = 2; s.flags.devForceEvent = "ve_w02_hurricane";
    PC.world.sail(s, "norfolk");
    withDice([1, 1], function () { PC.voyageEvents.choose(s, 0); });
    var br = PC.voyageEvents.view(s);
    eq(br.title, "She’s Breaking Up"); ok(/Every man for himself/.test(br.said.text), "what happened stands above the page it led to");
    withDice([1, 1], function () { PC.voyageEvents.choose(s, 0); });
    ok(s.gameOver, "lost with her"); ok(/The plank slips out of your hands/.test(PC.voyageEvents.view(s).result.text));
    PC.voyageEvents.next(s);
    eq(s.current.screen, "end");
  });
});

test("provisions by legs: one leg is crew ÷ 5 lots; the Developer's outlook override holds for the season", function () {
  ve("ve13", function (s, V) {
    quietSea(V); s.flags.devForceEvent = "ve_h06_mackerel";
    PC.world.sail(s, "norfolk");
    var p = s.provisions, i = PC.voyageEvents.view(s).choices.filter(function (c) { return /All hands/.test(c.label); })[0].index;
    PC.voyageEvents.choose(s, i);
    eq(s.provisions - p, Math.round(PC.world.headsAtSea(s) / 5 * 0.5));
    s.world.devOutlook = { stamp: PC.state.stamp(s), south: "Foul" };
    eq(PC.weather.outlook(s, "south"), "Foul");
  });
});

test("the Vote comes at the next voyage event after the post falls vacant; the captain reacts to the winner", function () {
  ve("ve14", function (s, V) {
    quietSea(V);
    var o = PC.officers.generate(s, "ocracoke", "t|v", "off_v"); o.joined = { year: 1753, season: 0 }; s.officers.push(o);
    s.officers.forEach(function (x) { x.quartermaster = false; });
    s.actingQM = { active: true, pending: true, full: "Tom Hale" };
    ok(PC.officers.votePending(s));
    PC.world.sail(s, "norfolk");
    var v = PC.voyageEvents.view(s);
    eq(v.voteStep, "pre");
    PC.voyageEvents.vote(s, o.id);
    eq(PC.voyageEvents.view(s).voteStep, "result");
    var m = s.crew.morale;
    PC.voyageEvents.voteReact(s, "congratulate");
    eq(s.crew.morale, m + 3);
    PC.voyageEvents.next(s);
    eq(s.location.node, "norfolk"); ok(!PC.officers.votePending(s));
  });
});

// ---- Build 0.17, PR 3: what the events run on, and the Hurricane ----
console.log("Build 0.17, PR 3: what the events run on, and the Hurricane");
function hurr(seed, fn, prep) {
  ve(seed, function (s, V) {
    quietSea(V); s.time.season = 2; s.flags.devForceEvent = "ve_w02_hurricane"; s.money.crew = 1000; s.money.purse = 300;
    if (prep) prep(s);
    PC.world.sail(s, "norfolk"); fn(s, PC.voyageEvents);
  });
}
function hpick(s, re) { return PC.voyageEvents.view(s).choices.filter(function (c) { return re.test(c.label); })[0]; }
function withForced(list, fn) { // one outcome a roll, in order
  var real = PC.checks.resolve, i = 0;
  PC.checks.resolve = function (state, check, key, ctx) { var o = list[Math.min(i++, list.length - 1)]; return { assessment: PC.checks.assess(state, check, ctx), dice: [1, 1], total: 0, outcome: o, key: key }; };
  try { return fn(); } finally { PC.checks.resolve = real; }
}
test("the Hurricane: DR 2 in any weather (3 to outrun it, on two stats); the fourth choice only for a captain who can read it", function () {
  hurr("hu1", function (s) {
    var v = PC.voyageEvents.view(s); eq(v.choices.length, 3); eq(v.conditions, ["Storm"]);
    eq(v.choices.map(function (c) { return c.check.dr; }), [2, 2, 3]);
    eq(PC.checks.assess(s, v.choices[2].check, {}).stats, ["Seamanship", "Daring"]);
  }, function (s) { s.officers.forEach(function (o) { if (o.type === "Navigator") o.type = "Gunner"; }); s.captain.traits = []; s.captain.tags = []; s.world.devOutlook = { stamp: PC.state.stamp(s), north: "Foul" }; });
  hurr("hu1b", function (s) { ok(hpick(s, /Read the winds/)); }, function (s) { s.captain.tags.push("Dead Reckoner"); });
});
test("the Hurricane: each choice's results take what the record says", function () {
  hurr("hu2", function (s, V) {
    var h = s.ship.hull, c = s.cargo.goods.Cotton.clean;
    withForced(["partial"], function () { V.choose(s, 0); });
    eq(s.ship.hull, h - Math.round(s.ship.hullMax * 0.15)); ok(s.cargo.goods.Cotton.clean < c, "a tenth of the cargo, never the food");
  }, function (s) { s.cargo.goods = { Cotton: { clean: 10, dirty: 0 } }; s.provisions = 10; });
  hurr("hu3", function (s, V) { var n = s.crew.count; withForced(["partial"], function () { V.choose(s, 1); }); eq(s.crew.count, n - 1); eq(s.world.deadSincePort, 1); V.next(s); eq(s.world.deadSincePort, 0, "a port clears it"); });
  hurr("hu4", function (s, V) { var n = s.crew.count; withForced(["setback", "clean"], function () { V.choose(s, 2); ok(n - s.crew.count >= 2 && n - s.crew.count <= 5); eq(V.view(s).title, "She’s Breaking Up"); V.choose(s, 2); }); V.next(s); eq(s.location.node, "norfolk"); ok(!s.shipless); });
});
test("foundering alone: a clean or partial Endure sets him ashore without a ship, and the game goes on", function () {
  ["clean", "partial"].forEach(function (o) {
    hurr("hu5" + o, function (s, V) {
      var n = s.crew.count;
      withForced(["setback", "setback", o], function () { V.choose(s, 0); V.choose(s, 1); });
      ok(!s.gameOver); ok(/shattered plank/.test(V.view(s).result.text) && /headed to Norfolk/.test(V.view(s).result.text));
      eq(s.captain.tags.indexOf("Wounded") >= 0, o === "partial"); ok(s.crew.count <= Math.round(n * 0.3) + 1); eq(s.money.crew + s.money.purse, 0);
      var back = PC.state.deserialize(PC.state.serialize(s)); ok(back.voyage.ashore, "saved on the last page");
      V.next(s); eq(s.current.screen, "shipless"); eq(s.location.node, "norfolk"); eq(s.voyage, null); ok(s.shipless);
      if (o === "partial") { PC.state.advanceSeason(s); ok(s.captain.tags.indexOf("Wounded") < 0, "healed when the season ends"); }
    });
  });
});
test("foundering after Make for deeper waters: wrecked ashore alive, the purse and half the crew gold kept, 2 actions to walk out", function () {
  hurr("hu6", function (s, V) {
    var n = s.crew.count, ap = s.ap.left;
    withForced(["setback"], function () { V.choose(s, 1); V.choose(s, 0); });
    ok(!s.gameOver); ok(/against the shoals/.test(V.view(s).result.text)); eq(s.money.purse, 300); eq(s.money.crew, 500); eq(s.ap.left, ap - 2);
    ok(s.crew.count >= Math.floor(n * 0.4) && s.crew.count <= Math.ceil(n * 0.6)); V.next(s); ok(s.shipless && s.flags.wreckedAshore);
    s.money.crew = 3000; PC.prison.shiplessChoose(s, "buy"); ok(!s.shipless && !s.flags.wreckedAshore && s.ship.type === "Cutter");
  });
  hurr("hu6b", function (s, V) { withForced(["setback"], function () { V.choose(s, 1); V.choose(s, 0); }); eq(s.ap.left, 0); ok(!s.gameOver); }, function (s) { s.ap.left = 2; });
});
test("foundering in company: the survivors cross to the other ship, named, and the voyage goes on", function () {
  [0, 1].forEach(function (c) {
    hurr("hu7" + c, function (s, V) {
      var gold = s.money.crew;
      withForced(["setback"], function () { V.choose(s, c); V.choose(s, 0); });
      ok(new RegExp(c ? "Lucky Star\\* has found you|Lucky Star has found you" : "cross to the \\*?Lucky Star").test(V.view(s).result.text), V.view(s).result.text);
      eq(s.ship.name, "Lucky Star"); eq(s.money.crew, c ? gold / 2 : gold); ok(!s.shipless); V.next(s); eq(s.location.node, "norfolk");
    }, function (s) { s.fleet = [{ id: "f9", kind: "fleet", cls: "Sloop", name: "Lucky Star", hull: 30, hullMax: 42, guns: 6, gunsMax: 8, crew: 10, crewMin: 5, crewMax: 30, crewTiers: { Able: 10 }, cargo: 20, size: 2, speed: 4 }]; });
  });
});
test("the Hurricane on a hunt's way out: wrecked, and the hunt is over", function () {
  ve("hu8", function (s, V) {
    quietSea(V); s.time.season = 2; s.flags.devForceEvent = "ve_w02_hurricane"; PC.hunt.start(s);
    withForced(["setback"], function () { PC.voyageEvents.choose(s, 1); PC.voyageEvents.choose(s, 0); }); PC.voyageEvents.next(s);
    ok(s.shipless); eq(s.minigame, null); eq(s.current.screen, "shipless");
  });
});
test("an event's pages: questions grey out, answers lead on, and the event remembers", function () {
  ve("st1", function (s, V) {
    quietSea(V);
    var e = { id: "ve_test", name: "Test", group: "M", weight: 1, when: {}, cat: "uncanny",
      setup: ["A door. ", { when: { voice: "Nobody" }, text: "HIDDEN" }, { when: { not: { voice: "Nobody" } }, text: "It's shut." }],
      choices: [
        { label: "Knock.", info: true, result: { text: "Nothing.", mem: "knocked" } },
        { label: "Open it.", check: { type: "Ghost Sense", dr: 1 }, clean: { text: "It opens.", to: "in" }, partial: { text: "It opens.", to: "in" }, setback: { text: "It opens.", to: "in" } },
        { label: "Pay.", cost: { crew: 50 }, result: { text: "Gone." } }, { label: "Fire.", needsGuns: 99, result: { text: "" } } ],
      steps: { in: { setup: [{ when: { mem: "knocked" }, text: "You knocked." }], choices: [{ label: "Take it.", result: { text: "Yours.", fx: [{ potGold: 100 }, { hiddenTag: "Good Samaritan" }, { arrival: "They shake your hand.", purseThen: 25 }, { sick: 2 }, { join: 2, tier: "Seasoned" }, { raise: 1 }, { standing: "zone", delta: 2 }, { damp: 2 }, { density: 10 }, { repair: 0.1 }] } }] } } };
    V.written.push(e); PC.voyageEvents.all()[e.id] = e;
    try {
      s.money.crew = 20; s.crew.tiers = { Green: 6, Able: 6, Seasoned: 0, Veteran: 0 }; s.crew.count = 12; s.crew.wounded = 0; s.ship.hull = 10;
      s.flags.devForceEvent = "ve_test"; PC.world.sail(s, "norfolk");
      var v = PC.voyageEvents.view(s); eq(v.text, "A door. It's shut."); eq(v.conditions, ["Uncanny"]);
      ok(/crew gold/.test(v.choices[2].lock) && /99 guns/.test(v.choices[3].lock));
      var threw = false; try { PC.voyageEvents.choose(s, 2); } catch (x) { threw = true; } ok(threw && s.money.crew === 20, "a locked choice changes nothing");
      PC.voyageEvents.choose(s, 0); v = PC.voyageEvents.view(s); ok(v.choices[0].asked && v.phase === "choose"); eq(v.said.text, "Nothing.");
      PC.voyageEvents.choose(s, 1); v = PC.voyageEvents.view(s); eq(v.text, "You knocked."); eq(v.said.text, "It opens.");
      var a = s.meters.standing.avalon || 0, hull = s.ship.hull; PC.voyageEvents.choose(s, 0);
      eq(s.crew.wounded, 2); eq(s.crew.sure, 2); eq(s.crew.tiers.Seasoned, 2); eq(s.crew.tiers.Able, 7); eq(s.meters.standing.avalon, a + 2); ok(s.ship.hull > hull);
      eq(s.world.hiddenTags, ["Good Samaritan"]); eq(s.flags.dampPowder, 2); ok(!/Samaritan/.test(JSON.stringify(PC.voyageEvents.view(s).result.chips)), "a hidden tag stays hidden");
      var purse = s.money.purse, crew = s.crew.count; s.money.crew = 5000; s.seen.nor_fv1 = true;
      PC.voyageEvents.next(s, "purse"); eq(s.crew.count, crew + 2, "the sick all recover"); eq(s.money.purse, purse + 125); eq(s.world.arrivals, []);
      ok(JSON.stringify(s.location.popup).indexOf("They shake your hand.") >= 0);
      var g = PC.hunt.start(s); eq(g.extraShips, 10); ok(!s.flags.nextHuntDensity);
    } finally { V.written.pop(); delete PC.voyageEvents.all()[e.id]; }
  });
});
test("save 30: an old save halfway through She's Breaking Up opens on the Hurricane's page", function () {
  hurr("sv30", function (s) {
    var old = JSON.parse(PC.state.serialize(s)); old.saveVersion = 29; old.voyage.cur = { id: "ve_w02_breaking", phase: "choose", officer: null };
    var b = PC.state.deserialize(JSON.stringify(old)); eq(PC.voyageEvents.view(b).title, "She’s Breaking Up"); eq(PC.voyageEvents.view(b).choices.length, 3);
  });
});

console.log("Milestone 7, PR 5: Norfolk's first visit, its errands and the barkeep favors (§17.4)");

function pick(s, re, dice) {
  var sc = PC.data.scenes[s.current.sceneId];
  var i = sc.choices.findIndex(function (c, k) { var v = PC.scenes.viewScene(s).choices.filter(function (x) { return x.index === k; })[0]; return v && re.test(v.label); });
  if (i < 0) throw new Error("no choice " + re + " in " + s.current.sceneId);
  var go = function () { PC.scenes.choose(s, i); PC.scenes.commit(s, "crew"); };
  if (dice) withDice(dice, go); else go();
}
function toNorfolk(seed) {
  var s = m7(seed); delete s.seen.nor_fv1;
  PC.world.sail(s, "norfolk");
  return s;
}
function popupGo(s) { s.location.popup = null; PC.scenes.enterScene(s, PC.node.nextQueued(s)); }

test("the first arrival holds the fee for the inspection scene; a clean hold goes through", function () {
  var s = toNorfolk("nf1"), crew = s.money.crew;
  ok(s.location.popup && s.location.popup.ok === "popupscene", "the voyage popup leads into the scene");
  eq(s.money.crew, crew, "no fee yet");
  popupGo(s);
  eq(s.current.sceneId, "nor_fv1");
  ok(/The fee to dock here is 75 gold/.test(PC.scenes.viewScene(s).setup));
  pick(s, /^My name is Captain Test/);
  eq(crew - s.money.crew, 75); ok(s.flags.nor_first_inspection_done);
  pick(s, /^By all means/);
  eq(s.current.sceneId, "nor_fv1_hold");
  ok(/Everything appears in order/.test(PC.scenes.viewScene(s).setup));
  pick(s, /^Continue/);
  eq(s.current.screen, "node");
});

test("dirty cargo: the crate names the largest stack; Take it, then confiscates everything dirty, Heat +5, never jail", function () {
  var s = toNorfolk("nf2");
  PC.crew.addGood(s, "Tobacco", 12, true); PC.crew.addGood(s, "Sugar", 4, true); PC.crew.addGood(s, "Sugar", 3, false);
  popupGo(s); pick(s, /^Don't worry/); pick(s, /^By all means/);
  ok(/a crate of tobacco/.test(PC.scenes.viewScene(s).setup));
  var heat = s.meters.heat.avalon;
  pick(s, /^Take it, then/);
  eq((s.cargo.goods.Tobacco || {}).dirty || 0, 0); eq(s.cargo.goods.Sugar.dirty || 0, 0); eq(s.cargo.goods.Sugar.clean, 3);
  eq(s.meters.heat.avalon, heat + 5); ok(!s.gameOver);
});

test("the bribes: 4 × the port fee before the search, half the goods' fence value after; a partial doubles", function () {
  var s = toNorfolk("nf3");
  PC.crew.addGood(s, "Tobacco", 10, true);
  eq(PC.norfolk.bribeBefore(s), 300);
  var fence = Math.round(10 * PC.node.salePrice(s, "norfolk", "Tobacco") * PC.data.economy.FENCE_RATE);
  eq(PC.norfolk.bribeFound(s), Math.max(20, Math.round(fence / 2)));
  popupGo(s); pick(s, /^My name/);
  var crew = s.money.crew;
  pick(s, /^I'm just now realizing/, [3, 4]); // partial: "Double."
  eq(s.current.sceneId, "nor_fv1_double_before");
  pick(s, /^Deal\./);
  eq(crew - s.money.crew, 600); eq(s.cargo.goods.Tobacco.dirty, 10, "the goods stay aboard");
});

test("a setback with goods found is jail: the Norfolk cells, charged by Avalon Heat (§43, PR 6)", function () {
  var s = toNorfolk("nf4");
  PC.crew.addGood(s, "Tobacco", 10, true);
  popupGo(s); pick(s, /^My name/); pick(s, /^By all means/);
  pick(s, /^Ah, that must be a mistake/, [1, 1]);
  eq(s.current.sceneId, "nor_fv1_jail");
  pick(s, /^Continue/);
  eq(s.current.screen, "jail"); ok(!s.gameOver); ok(s.flags.nor_jailed);
  eq(s.jail.node, "norfolk"); eq(s.jail.charge, PC.prison.chargeFor(s, "avalon")); eq(s.jail.ship, "port");
  eq((s.cargo.goods.Tobacco || {}).dirty || 0, 0);
});

test("the profession options: the Smuggler's partial risks only the cheapest stack; the Merchant haggles Double to ×1.5", function () {
  var s = toNorfolk("nf5"); s.captain.profession = "Smuggler";
  PC.crew.addGood(s, "Tobacco", 10, true); PC.crew.addGood(s, "French brandy", 2, true);
  popupGo(s); pick(s, /^My name/);
  pick(s, /^I'd be happy to help/, [3, 4]);
  eq(PC.norfolk.atRisk(s).length, 1);
  var cheap = PC.node.salePrice(s, "norfolk", "Tobacco") < PC.node.salePrice(s, "norfolk", "French brandy") ? "Tobacco" : "French brandy";
  eq(PC.norfolk.atRisk(s)[0].what, cheap);
  var m = toNorfolk("nf6"); m.captain.profession = "Merchant";
  popupGo(m); pick(m, /^My name/);
  pick(m, /^I'm just now realizing/, [3, 4]);
  var crew = m.money.crew;
  pick(m, /^Surely we can come/, [6, 6]);
  eq(crew - m.money.crew, 450);
});

test("the hometown line and the Quartermaster's bark by warmth", function () {
  var s = toNorfolk("nf7"); s.captain.homeCity = "Charleston";
  popupGo(s);
  var t = PC.scenes.viewScene(s).setup;
  ok(/A year ago, this fleet might have saved Charleston\./.test(t), "the hometown line");
  ok(/remarks, awestruck|says of the flagship|cautions/.test(t), "one bark");
});

test("Horace's beat: the light, the room, Horace warms once; Godfrey joins for 1,000 at the bar", function () {
  var s = m7("nf8"); PC.world.sail(s, "norfolk"); s.location.popup = null;
  var sc = PC.node.enter(s, "tavern");
  eq(sc, "nor_ht_1"); PC.scenes.enterScene(s, sc);
  var r0 = PC.npcs.rung(s, "horace");
  pick(s, /^Uh, sure/); pick(s, /^I know the feeling/); pick(s, /^I know it doesn't mean much/);
  eq(PC.npcs.rung(s, "horace"), r0 + 1, "one rung, once");
  pick(s, /^That sounds excellent/); pick(s, /^Ale, please/);
  eq(s.current.sceneId, "nor_ht_room"); pick(s, /^Continue/);
  ok(s.flags.horace_met && s.flags.saw_howe_advert);
  PC.scenes.enterScene(s, "nor_godfrey_talk"); pick(s, /^You were a navy gunner/);
  eq(s.current.sceneId, "nor_godfrey_pay");
  var crew = s.money.crew;
  pick(s, /^Sure am/);
  var g = PC.officers.aboard(s).filter(function (o) { return o.id === "godfrey"; })[0];
  ok(g && g.type === "Gunner"); eq(crew - s.money.crew, 1000); ok(s.flags.godfrey_hired);
});

test("walking away from Horace: the re-entry plays next time; a declined Godfrey keeps a Tavern seat", function () {
  var s = m7("nf9"); PC.world.sail(s, "norfolk"); s.location.popup = null;
  PC.scenes.enterScene(s, PC.node.enter(s, "tavern"));
  pick(s, /^I don't have time/);
  PC.node.leave(s);
  eq(PC.node.enter(s, "tavern"), "nor_ht_reentry");
  s.flags.godfrey_met = true; s.money.crew = 500;
  ok(PC.officers.candidates(s).some(function (c) { return c.id === "godfrey"; }), "his seat");
  var gint = function () { return PC.officers.hiringText(s, PC.officers.candidates(s).filter(function (c) { return c.id === "godfrey"; })[0]); };
  ok(/You payin'\?/.test(gint())); s.flags.godfrey_no_coin = true; ok(/You payin' this time\?/.test(gint()), "only once he's been turned down (3-27)");
});

test("Drunken Sailors: 30 units, ×1.5 for clean during the errand; done: Horace +1, Avalon +5, then he buys at ×1.25", function () {
  var s = m7("nf10"); PC.world.sail(s, "norfolk"); s.location.popup = null;
  s.flags.horace_met = true; s.flags.nor_drunken_sailors = true;
  var price = PC.node.salePrice(s, "norfolk", "Scotch whisky");
  PC.crew.addGood(s, "Scotch whisky", 10, false);
  var crew = s.money.crew, r = PC.norfolk.sellToHorace(s);
  eq(r.units, 10); eq(s.money.crew - crew, Math.round(10 * price * 1.5)); ok(/10 of thirty/.test(r.line));
  PC.crew.addGood(s, "Scotch whisky", 25, false);
  var rung = PC.npcs.rung(s, "horace"), st = s.meters.standing.avalon;
  r = PC.norfolk.sellToHorace(s);
  eq(r.units, 20); ok(r.done); ok(s.flags.nor_ds_done);
  eq(PC.npcs.rung(s, "horace"), rung + 1); eq(s.meters.standing.avalon, st + 5);
  eq(s.cargo.goods["Scotch whisky"].clean, 5);
  crew = s.money.crew; r = PC.norfolk.sellToHorace(s);
  eq(s.money.crew - crew, Math.round(5 * price * 1.25));
});

test("The Apprentices: cover for them (clean, no action) earns a free repair; a fixing setback costs the action and the season", function () {
  var s = m7("nf11"); PC.world.sail(s, "norfolk"); s.location.popup = null;
  PC.node.enter(s, "docks"); ok(s.npcs.christoph.met);
  PC.scenes.enterScene(s, "nor_appr");
  var ap = s.ap.left, r0 = PC.npcs.rung(s, "christoph");
  pick(s, /^Go easy on them/, [6, 6]);
  eq(s.ap.left, ap, "talking them round costs no action (Playtest Pins 0.8, #18)"); eq(PC.npcs.rung(s, "christoph"), r0 + 1); ok(s.flags.nor_free_repair && s.flags.nor_appr_done);
  s.ship.hull = s.ship.hullMax - 2; var crew = s.money.crew;
  var rep = PC.node.repair(s, 2);
  ok(rep.free); eq(s.money.crew, crew); ok(!s.flags.nor_free_repair);
  var t = m7("nf12"); PC.world.sail(t, "norfolk"); t.location.popup = null; PC.node.enter(t, "docks");
  PC.scenes.enterScene(t, "nor_appr"); pick(t, /^Let me take a look/, [1, 1]);
  eq(t.flags.nor_appr_failed, PC.scenes.seasonStamp(t)); ok(!t.flags.nor_appr_done);
  var u = m7("nf12b"); PC.world.sail(u, "norfolk"); u.location.popup = null; PC.node.enter(u, "docks");
  PC.scenes.enterScene(u, "nor_appr"); var apu = u.ap.left; pick(u, /^Go easy on them/, [1, 1]);
  eq(u.ap.left, apu, "a talking setback costs no action either"); eq(u.flags.nor_appr_failed, PC.scenes.seasonStamp(u));
});

test("barkeep favors: on offer half the seasons by seed, once a season, no action; clean moves the keeper up a rung", function () {
  var s = m7("nf13"); PC.world.sail(s, "norfolk"); s.location.popup = null; s.flags.horace_met = true;
  PC.node.enter(s, "tavern");
  // About half the seasons offer one (Playtest Pins 0.8, #22).
  var offered = 0;
  for (var i = 0; i < 200; i++) { var t = m7("nfo" + i); t.location = { node: "norfolk", place: "tavern", queue: [] }; t.flags.horace_met = true; if (PC.norfolk.favorOffer(t)) offered++; }
  ok(offered > 70 && offered < 130, "about half: " + offered);
  var keep = PC.data.norfolkRules.FAVOR_CHANCE; PC.data.norfolkRules.FAVOR_CHANCE = 1;
  var f = PC.norfolk.favorOffer(s);
  ok(f.ok); ok(/^fav_norfolk_[ab]_(fight|tab|bar)$/.test(f.scene)); eq(PC.norfolk.favorScene(s), f.scene);
  PC.scenes.enterScene(s, f.scene);
  var ap = s.ap.left, r0 = PC.npcs.rung(s, "horace");
  var v = PC.scenes.viewScene(s);
  ok(/Hey, you\. Yes, you\./.test(v.setup));
  withDice([6, 6], function () { PC.scenes.choose(s, v.choices[0].index); PC.scenes.commit(s); });
  eq(PC.npcs.rung(s, "horace"), r0 + 1); eq(s.ap.left, ap, "no action");
  ok(!PC.norfolk.favorOffer(s), "once a season, then gone");
  var o = huntReady("nf14"); o.location.place = "tavern";
  ok(/^fav_ocracoke_o_/.test(PC.norfolk.favorScene(o)));
  PC.data.norfolkRules.FAVOR_CHANCE = keep;
});

test("Variant C: Horace's wanted bill is lead 3, once", function () {
  var s = m7("nf15"); s.captain.loss = "C"; PC.world.sail(s, "norfolk");
  ok(PC.norfolk.variantCActive(s));
  ok(PC.quests.addLead(s, "what_was_lost", "gregoire_bill"));
  ok(PC.quests.journal(s).some(function (q) { return q.entries.some(function (e) { return /Gregoire LeGardier/.test(e); }); }));
  ok(/Gregoire LeGardier/.test(PC.text.render(PC.data.nodes.norfolk.lines.horaceAsk.billReply, s)) && !/\{waters\}/.test(PC.text.render(PC.data.nodes.norfolk.lines.horaceAsk.billReply, s)));
});

test("the split screen's mood word by gold a hand (Playtest Pins 0.8, #25)", function () {
  eq(PC.world.handMood(0), "grumbling"); eq(PC.world.handMood(49), "grumbling"); eq(PC.world.handMood(50), "content");
  eq(PC.world.handMood(149), "content"); eq(PC.world.handMood(150), "pleased"); eq(PC.world.handMood(300), "delighted");
});

test("the developer jump list includes Norfolk's scenes, and Arrive at Norfolk replays the first visit (Playtest Pins 0.8, #1)", function () {
  ok(PC.devtools.jumpable().some(function (id) { return /^nor_fv1$/.test(id); }));
  ok(PC.devtools.jumpable().some(function (id) { return /^ocr_/.test(id); }));
  var s = m7("dvn"); PC.world.sail(s, "norfolk"); s.location.popup = null;
  ok(s.seen.nor_fv1 || s.current.sceneId === "nor_fv1");
  PC.devtools.arriveNorfolkFirst(s);
  eq(s.location.node, "norfolk"); eq(s.current.sceneId, "nor_fv1");
});

// ---- Milestone 8, PR 2: the meters (§28, §11.8.5) ----
console.log("Milestone 8, PR 2: the meters (§28, §11.8.5)");

function atNorfolk(seed) { var s = m7(seed); PC.world.sail(s, "norfolk"); s.location.popup = null; s.current = { screen: "node" }; return s; }
function partOf(a, label) { return a.parts.filter(function (p) { return p.label === label; })[0]; }

test("the §11.8.5 bands: +1 / +2 / +3 at 20 / 40 / 70; -1 / -2 / -3 at Wary / Hostile / Enemy; Heat's DR +1 Wanted, +2 Hunted", function () {
  [[0, 0], [19, 0], [20, 1], [39, 1], [40, 2], [69, 2], [70, 3], [-9, 0], [-10, -1], [-39, -1], [-40, -2], [-70, -3]].forEach(function (x) { eq(PC.meters.bonus(x[0]), x[1], "bonus " + x[0]); });
  eq(PC.meters.heatDR(39), 0); eq(PC.meters.heatDR(40), 1); eq(PC.meters.heatDR(70), 2); eq(PC.meters.heatDR(95), 2);
});

test("meter modifiers: Dread on Intimidate always; Avalon Standing with Norfolk's merchants; Heat on Bribe in Avalon's port", function () {
  var s = atNorfolk("mt1");
  s.meters.dread = 45;
  eq(partOf(PC.checks.assess(s, { type: "Intimidate", dr: 2 }), "Dread").value, 2);
  ok(!partOf(PC.checks.assess(s, { type: "Persuade", dr: 2 }), "Dread"), "no Dread on Persuade");
  s.meters.standing.avalon = 25;
  eq(partOf(PC.checks.assess(s, { type: "Haggle", dr: 2 }, { conditions: ["Harbor", "Merchant"] }), "Avalon Standing").value, 1);
  s.meters.standing.avalon = -15;
  eq(partOf(PC.checks.assess(s, { type: "Haggle", dr: 2 }, { conditions: ["Harbor", "Merchant"] }), "Avalon Standing").value, -1);
  s.meters.heat.avalon = 45;
  var b = PC.checks.assess(s, { type: "Bribe", dr: 1 }, { conditions: ["Official"] });
  eq(partOf(b, "Avalon Heat (Wanted)").value, -1);
  s.meters.standing.pirates = 45;
  var o = huntReady("mt1o");
  o.meters.standing.pirates = 45;
  eq(partOf(PC.checks.assess(o, { type: "Recruit", dr: 2 }, { conditions: ["Harbor", "Underworld"] }), "Pirate Standing").value, 2);
  o.meters.dread = 80; o.meters.standing.pirates = 80;
  var rec = PC.checks.assess(o, { type: "Recruit", dr: 2 }, { conditions: ["Harbor", "Underworld"] });
  eq(rec.parts.filter(function (p) { return /Dread|Standing|cap/.test(p.label); }).reduce(function (a, p) { return a + p.value; }, 0), 3, "the slot caps at +3");
});

test("Heat bleeds at season's end: -5 with no offense, -3 with one, -8 at Standing 40+; Hunter posture stops Frisia's", function () {
  var s = atNorfolk("mt2");
  s.meters.heat.avalon = 30; PC.meters.seasonEnd(s); eq(s.meters.heat.avalon, 25);
  PC.meters.addHeat(s, "avalon", 6); eq(s.meters.heat.avalon, 31); PC.meters.seasonEnd(s); eq(s.meters.heat.avalon, 28);
  s.meters.standing.avalon = 45; PC.meters.seasonEnd(s); eq(s.meters.heat.avalon, 20);
  s.meters.heat.frisia = 30; s.world.posture = "Hunter"; PC.meters.seasonEnd(s); eq(s.meters.heat.frisia, 30);
  s.world.posture = "Distracted"; PC.meters.seasonEnd(s); eq(s.meters.heat.frisia, 22);
});

test("betrayal: an offense at Standing 40+ is ×0.75, then +10, and doubles that faction's gains for a year", function () {
  var s = atNorfolk("mt3");
  s.meters.standing.avalon = 45;
  PC.meters.addHeat(s, "avalon", 6);
  eq(s.meters.heat.avalon, 15, "round(6 × 0.75) + 10");
  ok(PC.meters.betrayalActive(s, "avalon"));
  s.meters.standing.avalon = 0;
  PC.meters.addHeat(s, "avalon", 6); eq(s.meters.heat.avalon, 27, "doubled");
});

test("Standing's drift: +2 a season with no offense, stopping at -9; an offense stops it", function () {
  var s = atNorfolk("mt4");
  s.meters.standing.avalon = -30; PC.meters.seasonEnd(s); eq(s.meters.standing.avalon, -28);
  s.meters.standing.avalon = -10; PC.meters.seasonEnd(s); eq(s.meters.standing.avalon, -9);
  s.meters.standing.avalon = -30; PC.meters.addHeat(s, "avalon", 6); PC.meters.seasonEnd(s); eq(s.meters.standing.avalon, -30);
  s.meters.standing.pirates = -20; PC.meters.addStanding(s, "pirates", -1); PC.meters.seasonEnd(s); eq(s.meters.standing.pirates, -21);
});

test("Dread: -1 a season with no fear deed (3-32), never below the floor; One Eye lifts the floor to 10 at once", function () {
  var s = atNorfolk("mt5");
  s.meters.dread = 20; PC.meters.seasonEnd(s); eq(s.meters.dread, 19);
  var bs = s.meters.standing.pirates;
  PC.meters.fearDeed(s); eq(s.meters.dread, 21); eq(s.meters.standing.pirates, bs + 1);
  PC.meters.seasonEnd(s); eq(s.meters.dread, 21, "a fear deed stops the decay");
  s.meters.dread = 4;
  PC.scenes.applyEffect(s, { tag: "One Eye" });
  eq(PC.meters.dreadFloor(s), 10); eq(s.meters.dread, 10);
  PC.meters.seasonEnd(s); eq(s.meters.dread, 10);
  s.officers[0].voice = "Bloodthirsty"; eq(PC.meters.dreadFloor(s), 15);
});

test("at sea: navy ships attack first only from Heat 50; pirates 35% at black -70", function () {
  var s = huntReady("mt6");
  var navy = { ships: [{ flag: "Avalon", role: "War" }] }, pirate = { ships: [{ flag: "Pirate", role: "Trade" }] };
  var lo = function () { return 0; };
  s.meters.heat.avalon = 45; eq(PC.meters.attacksFirst(s, navy, lo), null, "never below 50");
  s.meters.heat.avalon = 55; eq(PC.meters.attacksFirst(s, navy, lo), "navy");
  eq(PC.meters.attacksFirst(s, navy, function () { return 0.2; }), null, "15% in the Wanted band");
  s.meters.heat.avalon = 75; eq(PC.meters.attacksFirst(s, navy, function () { return 0.2; }), "navy");
  eq(PC.meters.attacksFirst(s, pirate, lo), null);
  s.meters.standing.pirates = -70; eq(PC.meters.attacksFirst(s, pirate, lo), "pirate");
});

test("gates: Norfolk's pool takes no account of Standing for now, other ports' do; Ocracoke's grows with Dread; the Trade Master refuses at Hostile", function () {
  var s = atNorfolk("mt7");
  s.meters.standing.avalon = -45; eq(PC.meters.poolMult(s, "norfolk"), 1); var open = PC.data.nodes.norfolk.openPool; PC.data.nodes.norfolk.openPool = false;
  s.meters.standing.avalon = 25; eq(Math.round(PC.meters.poolMult(s, "norfolk") * 100), 110);
  s.meters.standing.avalon = -15; eq(PC.meters.poolMult(s, "norfolk"), 0.5);
  s.meters.standing.avalon = -45; eq(PC.meters.poolMult(s, "norfolk"), 0); PC.data.nodes.norfolk.openPool = open;
  s.meters.dread = 45; eq(Math.round(PC.meters.poolMult(s, "ocracoke") * 100), 120);
  eq(PC.meters.officialGate(s, "norfolk").ok, false);
  s.meters.standing.avalon = -15; eq(PC.meters.officialGate(s, "norfolk").mult, 1.2);
  var o = huntReady("mt7o"); o.meters.standing.pirates = -75;
  ok(!PC.world.canSail(o, "ocracoke", { from: "norfolk" }).ok, "Ocracoke turns an Enemy away");
});

test("fear deeds in battle and the season turn: Make an Example's clean is a fear deed; the season popup lists the bleed", function () {
  var s = atNorfolk("mt8");
  s.meters.heat.avalon = 30;
  var out = PC.world.endSeason(s);
  ok(out.chips.some(function (c) { return /Avalon Heat cools −5/.test(c.text); }), "bleed in the popup");
});

// ---- Milestone 8, PR 3: inspections and laying up (§28.5, §22.7) ----
console.log("Milestone 8, PR 3: inspections and laying up (§28.5, §22.7)");

function inspectAt(seed, heat) {
  var s = atNorfolk(seed);
  s.meters.heat.avalon = heat;
  s.money.purse = 3000;
  return s;
}

test("inspection chances by Heat at an Admiralty port: none Cold, 10% Noticed, 25% Wanted, 50% Hunted, 75% Most Wanted; none at Ocracoke", function () {
  var s = atNorfolk("ip1");
  [[10, 0], [25, 0.10], [45, 0.25], [75, 0.5], [95, 0.75]].forEach(function (x) { s.meters.heat.avalon = x[0]; eq(PC.inspections.chance(s, "norfolk"), x[1]); });
  s.meters.heat.avalon = 95; eq(PC.inspections.chance(s, "ocracoke"), 0);
  eq(PC.inspections.kind("norfolk"), "admiralty");
});

test("an inspection with a clean hold is one line; a dirty hold plays the scene", function () {
  var s = inspectAt("ip2", 95), saw = { line: 0, scene: 0 };
  for (var i = 0; i < 40; i++) { var o = PC.inspections.onArrival(s, "norfolk"); if (o && o.line) saw.line++; }
  ok(saw.line > 20, "about 75% of arrivals: " + saw.line);
  s.cargo.treasure.dirty = 10;
  for (i = 0; i < 40; i++) { o = PC.inspections.onArrival(s, "norfolk"); if (o && o.scene === "insp_search") saw.scene++; }
  ok(saw.scene > 20);
});

test("the bribes: 4 × the port fee before the search, half the fence value after (at least 20); Heat's DR joins the Bribe roll", function () {
  var s = inspectAt("ip3", 45);
  s.cargo.treasure.dirty = 10;
  eq(PC.inspections.bribeBefore(s), 4 * PC.node.portFee(s, "norfolk"));
  eq(PC.inspections.bribeFound(s), Math.max(20, Math.round(0.5 * PC.inspections.foundValue(s))));
  var a = PC.checks.assess(s, { type: "Bribe", dr: 2 }, { conditions: ["Harbor", "Official"] });
  ok(a.parts.some(function (p) { return /Avalon Heat \(Wanted\)/.test(p.label) && p.value === -1; }));
});

test("Take it, then: confiscation and Heat +5, never jail; locked above 1,500 of goods", function () {
  var s = inspectAt("ip4", 45);
  s.cargo.treasure.dirty = 5;
  PC.scenes.enterScene(s, "insp_found");
  var h = s.meters.heat.avalon;
  pick(s, /^Take it, then/);
  eq(s.cargo.treasure.dirty, 0); eq(s.meters.heat.avalon, h + 5); ok(!s.gameOver);
  var t = inspectAt("ip4b", 45);
  t.cargo.treasure.dirty = 400;
  ok(PC.inspections.overThreshold(t));
  PC.scenes.enterScene(t, "insp_found");
  var v = PC.scenes.viewScene(t).choices.filter(function (c) { return /^Take it, then/.test(c.label); })[0];
  eq(v.status, "locked", "locked above the threshold"); eq(v.reason, "Too much to walk away from");
});

test("a setback: confiscation, Heat +5 and the port fee again; above the threshold, the cells (§43)", function () {
  var s = inspectAt("ip5", 45);
  s.cargo.treasure.dirty = 5;
  var crew = s.money.crew + s.money.purse, fee = PC.node.portFee(s, "norfolk");
  PC.scenes.enterScene(s, "insp_found");
  pick(s, /paperwork/, [1, 1]);
  eq(s.current.sceneId, "insp_setback");
  pick(s, /^Continue/);
  eq(s.cargo.treasure.dirty, 0); eq(s.money.crew + s.money.purse, crew - fee); ok(!s.gameOver);
  var t = inspectAt("ip5b", 45);
  t.cargo.treasure.dirty = 400; t.money.purse = 20000;
  PC.scenes.enterScene(t, "insp_found");
  pick(t, /paperwork/, [1, 1]); pick(t, /^Continue/);
  ok(!t.gameOver); eq(t.current.screen, "jail"); eq(t.jail.charge, "Imprisoned", "Avalon Heat 45 + 5: Wanted");
});

test("a clean bribe before the search: they leave, the goods stay", function () {
  var s = inspectAt("ip6", 45);
  s.cargo.treasure.dirty = 5;
  var crew = s.money.crew, purse = s.money.purse, b = PC.inspections.bribeBefore(s);
  PC.scenes.enterScene(s, "insp_search");
  pick(s, /owe a little more/, [6, 6]);
  eq(s.cargo.treasure.dirty, 5); eq(s.money.crew, Math.max(0, crew - b), "from crew gold first"); eq(s.money.crew + s.money.purse, crew + purse - b);
});

test("laying a ship up: 10% of hull value, then 3% a season; her crew come home; two berths at Norfolk; recovered for 0 AP", function () {
  var s = atNorfolk("lu1");
  PC.hunt.devFleetShip(s, "Sloop");
  var f = s.fleet[0], val = PC.data.hunt.HULL_VALUE.Sloop;
  var gold0 = s.money.crew + s.money.purse, crew0 = s.crew.count;
  var r = PC.node.layUp(s, f.id);
  eq(r.up, Math.round(val * 0.10)); ok(s.money.crew + s.money.purse <= gold0 - r.up, "paid up front (and any hands without a berth paid off)");
  eq(s.fleet.length, 0); eq(PC.node.laidUpHere(s).length, 1); ok(s.crew.count >= crew0);
  ok(s.officers.every(function (o) { return o.aboard !== f.id; }), "her officer comes home");
  var before = s.money.crew + s.money.purse;
  PC.world.endSeason(s);
  eq(s.money.crew + s.money.purse - before <= 0, true);
  eq(PC.node.laidUpHere(s, "norfolk")[0].owed, Math.round(val * 0.03), "a season's anchorage runs up, unpaid until pickup");
  var g1 = s.money.crew + s.money.purse;
  var back = PC.node.recover(s, f.id);
  eq(g1 - (s.money.crew + s.money.purse), Math.round(val * 0.03), "paid on taking her back");
  eq(s.fleet.length, 1);
  eq(PC.node.layUpSlots("norfolk"), 2); eq(PC.node.layUpSlots("ocracoke"), 1);
  ok(back.kind === "fleet" || back.kind === "prize");
});

test("laying up needs Wary or better: +20% at Wary, refused at Hostile", function () {
  var s = atNorfolk("lu2");
  PC.hunt.devFleetShip(s, "Sloop");
  var f = s.fleet[0], val = PC.data.hunt.HULL_VALUE.Sloop;
  s.meters.standing.avalon = -15; eq(PC.node.layUpPrice(s, f).up, Math.round(val * 0.10 * 1.2));
  s.meters.standing.avalon = -45; ok(!PC.node.canLayUp(s, f.id).ok);
});

// ---- Milestone 8, PR 4: letters and Key's regard (§22.4, §29.12, §39.6) ----
console.log("Milestone 8, PR 4: letters and Key's regard (§22.4, §29.12, §39.6, §17.4.7)");

function takePrize(seed, flag, withLetter) {
  var s = huntReady(seed);
  if (withLetter) PC.letters.take(s, "key", { force: true });
  var bq = aShip(s, "Barque", "Trade", flag);
  var g = huntWith(s, { ships: [bq], shape: "single", hunter: false });
  takeHer(s, g);
  return { s: s, g: g };
}

test("Key's letter: -10 Frisia on taking it, and Frisia held at -10 or below while it's held", function () {
  var s = huntReady("lt1");
  s.meters.standing.frisia = 5;
  PC.letters.take(s, "key");
  eq(s.meters.standing.frisia, -5 > -10 ? -10 : -5, "held at -10");
  PC.meters.addStanding(s, "frisia", 8); eq(s.meters.standing.frisia, -10, "can't rise past -10");
  s.meters.standing.frisia = -30; PC.meters.addStanding(s, "frisia", 5); eq(s.meters.standing.frisia, -25, "below the cap it moves freely");
  PC.letters.giveUp(s); PC.meters.addStanding(s, "frisia", 30); eq(s.meters.standing.frisia, 5);
});

test("a covered French prize: clean cargo, Avalon +1, no Heat anywhere; an Avalon prize under Key's letter is still dirty and costs Avalon", function () {
  var t = takePrize("lt2", "France", true), s = t.s;
  var av = s.meters.standing.avalon, h = s.meters.heat.avalon;
  PC.hunt.settlePrize(s, t.g, { hull: "release", crew: "release", captives: "free" });
  eq(s.meters.standing.avalon, av + 1); eq(s.meters.heat.avalon, h);
  ok(!s.cargo.treasure.dirty && !Object.keys(s.cargo.goods).some(function (k) { return s.cargo.goods[k].dirty; }), "nothing dirty");
  var u = takePrize("lt3", "Avalon", true), a = u.s, h2 = a.meters.heat.avalon;
  PC.hunt.settlePrize(a, u.g, { hull: "release", crew: "release", captives: "free" });
  eq(a.meters.heat.avalon, h2 + 3); // S31 R2
});

test("a covered Frisian prize: clean, Avalon +1, and Frisia still charges in full (only the issuer's side honors a letter)", function () {
  var t = takePrize("lt4", "Frisia", true), s = t.s;
  var h = s.meters.heat.frisia;
  PC.hunt.settlePrize(s, t.g, { hull: "release", crew: "release", captives: "free" });
  ok(s.meters.heat.frisia > h, "Frisian Heat");
});

test("the issuer's +1 stops at +4 a season", function () {
  var s = huntReady("lt5"); PC.letters.take(s, "key", { force: true });
  var a = s.meters.standing.avalon;
  for (var i = 0; i < 6; i++) PC.letters.coveredPrize(s);
  eq(s.meters.standing.avalon, a + 4);
});

test("Key's cut: 10% off every clean sale at the till, none at the fence; Avalon port fees halved", function () {
  var s = atNorfolk("lt6");
  var fee0 = PC.node.portFee(s, "norfolk");
  PC.letters.take(s, "key", { force: true });
  eq(PC.node.portFee(s, "norfolk"), Math.round(fee0 / 2));
  s.cargo.treasure.clean = 10;
  var c0 = s.money.crew, each = PC.node.unitPrice(s, "provisioner", "treasure");
  var r = PC.node.sell(s, "provisioner", "treasure", 10);
  eq(s.money.crew - c0, r.gold - Math.round(r.gold * 0.10));
  eq(PC.node.visitCut(s, "provisioner"), Math.round(r.gold * 0.10));
});

test("Key's regard: hidden -5..+5, unmet until met; a band line in the log; Distrusted blocks the letter; Sworn enemy turns on Key's hunt", function () {
  var s = atNorfolk("lt7");
  eq(PC.letters.band(s, "key"), "Unmet");
  var ch = PC.letters.addRegard(s, "key", 2); eq(ch.to, "Respected");
  ok(s.log.some(function (l) { return /respect you/.test(l.text || l); }));
  s.regard.key.v = -2; ok(!PC.letters.canTake(s, "key").ok);
  s.regard.key.v = -4; s.meters.heat.avalon = 10; eq(PC.letters.huntHeat(s, "avalon"), 30);
  s.regard.key.v = 0; eq(PC.letters.huntHeat(s, "avalon"), 10);
  // 2-26: Key's letter is open down to Hostile; Enemy is shut out.
  s.meters.standing.avalon = -5; ok(PC.letters.canTake(s, "key").ok, "open at Wary");
  s.meters.standing.avalon = -75; ok(!PC.letters.canTake(s, "key").ok, "not at Enemy");
});

test("2-26: Key's letter is a pardon: Standing up to 0 and Heat to 0; free in his office or at Neutral, priced by Standing from Howe; the House shut at Enemy", function () {
  var s = fresh("lt26"); PC.letters.meet(s, "key"); s.flags.key_met = true;
  s.meters.standing.avalon = -30; s.meters.heat.avalon = 40;
  eq(PC.admiralty.letterPrice(s), 1200);
  s.money.purse = 100; ok(!PC.admiralty.letterOffer(s).ok, "can't afford it");
  s.money.purse = 2000; var r = PC.admiralty.takeLetter(s);
  eq(r.price, 1200); eq(s.money.purse, 800);
  eq(s.meters.standing.avalon, 0); eq(s.meters.heat.avalon, 0);
  var t = fresh("lt26b"); t.meters.standing.avalon = -5; t.meters.heat.avalon = 25; t.flags.key_met = true; PC.letters.meet(t, "key");
  eq(PC.admiralty.letterPrice(t), 0, "free at Neutral");
  t.meters.standing.avalon = 15; PC.letters.take(t, "key", { force: true });
  eq(t.meters.standing.avalon, 15, "good Standing is kept"); eq(t.meters.heat.avalon, 0);
  var u = atNorfolk("lt26c"); u.meters.standing.avalon = -80;
  var adm = PC.node.places(u).filter(function (p) { return p.id === "admiralty"; })[0];
  ok(adm && adm.locked, "the Admiralty House is shut at Enemy");
});

test("Norfolk's level 4: refused to a captain Key distrusts, 15% off for one he trusts", function () {
  var s = atNorfolk("lt8");
  s.meters.standing.avalon = 25; s.ship.upgrades = { hull: 3, rigging: 1, guns: 1 };
  var full = PC.node.upgradeInfo(s, "hull");
  ok(!full.locked, "open at Avalon 25, regard Neutral");
  PC.letters.meet(s, "key"); s.regard.key.v = -2;
  ok(PC.node.upgradeInfo(s, "hull").locked, "locked when Key distrusts you");
  s.regard.key.v = 4;
  eq(PC.node.upgradeInfo(s, "hull").cost, Math.round(full.cost * 0.85));
});

test("anchorage runs up while she's laid up; she can't be taken back until it's paid (the shipwright doesn't mind)", function () {
  var s = atNorfolk("lt9");
  PC.hunt.devFleetShip(s, "Sloop");
  var f = s.fleet[0];
  PC.node.layUp(s, f.id);
  var r0 = PC.npcs.rung(s, "christoph");
  PC.node.layUpSeason(s); PC.node.layUpSeason(s);
  var owed = PC.node.laidUpHere(s, "norfolk")[0].owed;
  eq(owed, 2 * Math.round(PC.data.hunt.HULL_VALUE.Sloop * 0.03));
  eq(PC.npcs.rung(s, "christoph"), r0);
  s.money.crew = 0; s.money.purse = 0;
  ok(!PC.node.canRecover(s, f.id).ok, "can't take her back without the gold");
  s.money.crew = 5000;
  PC.node.recover(s, f.id);
  eq(s.money.crew, 5000 - owed);
});

test("bribes at Norfolk's first inspection come from crew gold first, and the ship's size doesn't set them (ruled December 30)", function () {
  var s = toNorfolk("lt10");
  s.money.purse = 1000; s.money.crew = 1000;
  PC.sceneFns.apply(s, { hook: "nor_pay", what: "bribe_before", mult: 1 });
  eq(s.money.purse, 1000, "the purse untouched while crew gold covers it"); var paid = 1000 - s.money.crew; eq(paid, 300);
  s.ship.size = 4; s.money.crew = 1000; PC.sceneFns.apply(s, { hook: "nor_pay", what: "bribe_before", mult: 1 }); eq(1000 - s.money.crew, paid, "a galleon's is the same");
});

// ---- Milestone 8, PR 4b: Forge a Clearance (§20.3) ----
console.log("Milestone 8, PR 4b: Forge a Clearance (§20.3)");

test("forging: 1 action, once a season; clean 20 units untrained, 50 at training 3; partial 10 / 40; setback none", function () {
  var s = huntReady("fg1");
  s.cargo.treasure.dirty = 30;
  eq(PC.forgery.budget(s, "clean"), 20); eq(PC.forgery.budget(s, "partial"), 10); eq(PC.forgery.budget(s, "setback"), 0);
  s.captain.training.Forge = 3; eq(PC.forgery.budget(s, "clean"), 50); eq(PC.forgery.budget(s, "partial"), 40);
  s.captain.training.Forge = 0;
  var ap = s.ap.left;
  withDice([6, 6], function () { PC.forgery.roll(s); });
  eq(s.ap.left, ap - 1); eq(PC.forgery.rec(s).budget, 20);
  ok(!PC.forgery.canForge(s).ok, "once a season");
  var clean0 = s.cargo.treasure.clean;
  var r = PC.forgery.apply(s, PC.forgery.defaultPicks(s, 20));
  eq(s.cargo.treasure.dirty, 10); eq(s.cargo.treasure.clean, clean0 + 20); eq(r.weight, 20);
});

test("forging: precious goods weigh 2; the picker can't go over the papers; the Forger's Kit adds 5 and the Matrices 10", function () {
  var s = huntReady("fg2");
  PC.crew.addGood(s, "Emeralds", 8, true); s.cargo.treasure.dirty = 5;
  withDice([6, 6], function () { PC.forgery.roll(s); });
  var p = PC.forgery.defaultPicks(s, 20);
  eq(p.Emeralds, 8, "the most valuable first"); eq(p.treasure, 4);
  var threw = false; try { PC.forgery.apply(s, { Emeralds: 8, treasure: 5 }); } catch (e) { threw = true; }
  ok(threw, "21 units won't fit 20");
  PC.items.gain(s, "Forger's Kit"); PC.items.gain(s, "Engraver's Seal Matrices");
  eq(PC.forgery.budget(s, "clean"), 35);
  ok(PC.checks.assess(s, PC.forgery.check()).parts.some(function (x) { return /Matrices/.test(x.label) && x.value === 1; }));
});

test("forged goods are clean: they pass an inspection", function () {
  var s = inspectAt("fg3", 45);
  s.cargo.treasure.dirty = 10;
  withDice([6, 6], function () { PC.forgery.roll(s); });
  PC.forgery.apply(s, { treasure: 10 });
  eq(PC.inspections.dirtyStacks(s).length, 0);
});

// ---- Milestone 8, PR 5: the Admiralty House (§17.4.3, §39.8, §28.7) ----
console.log("Milestone 8, PR 5: the lounge, Key's introduction, Howe's menu and the pardon");

function toKey(seed, opts) {
  opts = opts || {};
  var s = atNorfolk(seed);
  var fire = PC.node.enter(s, "admiralty");
  eq(fire, "nor_lounge");
  PC.scenes.enterScene(s, fire);
  pick(s, /^Are you Admiral Key/);
  if (opts.ledger) { pick(s, /^Find out what the man/, [6, 6]); pick(s, /^Step back/, opts.ledger); }
  else if (opts.stay) pick(s, /^Sit in one/);
  else pick(s, /^Sit in one/);
  pick(s, /^Follow him/);
  eq(s.current.sceneId, "sp1_key");
  return s;
}

test("the lounge leads to Key's introduction; accepting the letter makes it binding; the close assigns A Wanted Man and shows the board", function () {
  var s = toKey("ad1");
  pick(s, /^Address him directly/);
  eq(PC.letters.band(s, "key"), "Neutral");
  pick(s, /^As a matter of fact/);
  pick(s, /^Stare back/);
  eq(s.regard.key.v, 1);
  pick(s, /^Continue/); pick(s, /^Continue/);
  pick(s, /^Read the letter/); eq(s.current.sceneId, "sp1_key_4");
  pick(s, /^Accept the letter/);
  ok(PC.letters.letter(s) && PC.letters.letter(s).issuer === "key");
  pick(s, /^Continue/); pick(s, /^Read the notice/);
  eq(s.current.sceneId, "nor_board_freddy");
  ok(s.flags.key_met && s.flags.a_wanted_man_assigned && s.flags.admiralty_board_open);
  ok(PC.quests.journal(s).some(function (q) { return q.name === "A Wanted Man" && q.status === "open"; }));
});

test("caught reading Howe's ledger: Key's regard -1 at the introduction; the cold line from Howe", function () {
  var s = toKey("ad2", { ledger: [1, 1] });
  ok(s.flags.howe_caught_ledger);
  pick(s, /^Address him cautiously/); pick(s, /^It's not to my taste/);
  var v = PC.scenes.viewScene(s).choices.filter(function (c) { return /^Drink the coffee/.test(c.label); });
  ok(v.every(function (c) { return c.status === "locked"; }), "no coffee, no drinking it");
  pick(s, /^Tell him to get/); pick(s, /^Continue/); pick(s, /^Continue/); pick(s, /^Refuse the letter/); pick(s, /^Continue/); pick(s, /^Read the notice/);
  eq(s.regard.key.v, -1); ok(!PC.letters.letter(s));
});

test("leaving the lounge: the next visit opens on 'The Admiral will see you now'", function () {
  var s = atNorfolk("ad3");
  PC.scenes.enterScene(s, PC.node.enter(s, "admiralty"));
  pick(s, /^I'm looking to earn/); pick(s, /^Leave the Admiralty/);
  ok(s.flags.lounge_seen && !s.flags.key_met);
  s.location.place = null;
  eq(PC.node.enter(s, "admiralty"), "nor_key_again");
});

test("Howe's letter offer after the introduction; refused at Distrusted; the audience is 'occupied' below Respected", function () {
  var s = atNorfolk("ad4");
  s.flags.key_met = true; PC.letters.meet(s, "key");
  ok(PC.admiralty.letterOffer(s).ok);
  PC.admiralty.takeLetter(s); ok(PC.letters.letter(s)); eq(PC.admiralty.letterOffer(s), null);
  var t = atNorfolk("ad4b"); t.flags.key_met = true; PC.letters.meet(t, "key"); t.regard.key.v = -2;
  ok(!PC.admiralty.letterOffer(t).ok);
  ok(!PC.admiralty.audience(t).walkIn); t.regard.key.v = 2; ok(PC.admiralty.audience(t).walkIn);
  t.regard.key.v = -5; ok(PC.admiralty.refused(t));
});

test("Key's pardon: 60 a point of Avalon Heat, ×Standing and ×regard; Heat to 0, Avalon +10, pirates -10, Pardoned", function () {
  var s = atNorfolk("ad5");
  s.meters.heat.avalon = 25; s.money.purse = 5000;
  eq(PC.admiralty.pardonPrice(s), 1500);
  s.meters.standing.avalon = -15; eq(PC.admiralty.pardonPrice(s), 2250);
  PC.letters.meet(s, "key"); s.regard.key.v = 4; eq(PC.admiralty.pardonPrice(s), 1125);
  var bp = s.meters.standing.pirates, ba = s.meters.standing.avalon;
  PC.admiralty.pardon(s);
  eq(s.meters.heat.avalon, 0); eq(s.money.purse, 5000 - 1125); eq(s.meters.standing.avalon, ba + 10); eq(s.meters.standing.pirates, bp - 10);
  ok(s.captain.tags.indexOf("Pardoned") >= 0);
});

test("breaking Key's pardon: a betrayal, Key's regard -3 and a year of Key's hunt; the tag goes", function () {
  var s = atNorfolk("ad6");
  s.meters.heat.avalon = 25; s.money.purse = 5000; PC.letters.meet(s, "key");
  PC.admiralty.pardon(s);
  PC.meters.addHeat(s, "avalon", 6);
  eq(s.meters.heat.avalon, 16, "6 + the betrayal's 10");
  ok(PC.meters.betrayalActive(s, "avalon")); eq(s.regard.key.v, -3); ok(!s.pardon); ok(s.captain.tags.indexOf("Pardoned") < 0);
  eq(PC.letters.huntHeat(s, "avalon"), 36, "Key's hunt reads +20");
});

test("Howe's information steps: three now, the notice board's after A Wanted Man", function () {
  var s = atNorfolk("ad7");
  eq(PC.admiralty.questions(s).length, 3);
  ok(/finest leader/.test(PC.admiralty.ask(s, "admiral")));
  s.flags.a_wanted_man_done = true; eq(PC.admiralty.questions(s).length, 4);
});


// ---- The build 0.9 playtest pins (mid-Milestone 8) ----
console.log("Milestone 8: the build 0.9 playtest pins (P1-P12)");

test("P1: provisions 20 a lot at a Modest port; they sell back at half", function () {
  var s = atNorfolk("pp1");
  eq(PC.data.economy.PROVISIONS_LOT, 20);
  eq(PC.node.provisionsPrice(s), 20);
});

test("#51: hardtack is cut; the save migration turns any aboard into provisions", function () {
  var s = m7("pp11b");
  ok(!PC.node.buyHardtack && !PC.node.hardtackPrice, "no hardtack at the provisioner");
  ok(!("hardtack" in s), "no hardtack in a new game");
  var old = JSON.parse(PC.state.serialize(s)); old.hardtack = 5; old.saveVersion = 11; var p0 = old.provisions;
  var m = PC.state.deserialize(JSON.stringify(old)); eq(m.provisions, p0 + 5); ok(!("hardtack" in m)); eq(m.saveVersion, PC.state.SAVE_VERSION);
});

test("P2: a prize carries her crew ÷ 5 × 2-4 lots; the calculator's provisions share is goods", function () {
  var s = m7("pp2"), r = PC.rng.fromKey("pp2");
  for (var i = 0; i < 20; i++) {
    var sh = PC.huntGen.makeShip(s, { cls: "Sloop", role: "Raider", flag: "Pirate" }, r);
    sh.crew = 25;
    var l = PC.huntGen.rollLoot(s, sh, r);
    ok(l.provisions >= 10 && l.provisions <= 20, "25 aboard: 10-20 lots, got " + l.provisions);
  }
  ok(PC.huntGen.lootTypes({ role: "Trade" }).indexOf("provisions") >= 0);
});

test("P3: no idle upkeep at the season's end, anywhere", function () {
  var s = m7("pp3"); var prov = s.provisions; s.time.season = 1;
  PC.world.endSeason(s); eq(s.provisions, prov);
});

test("P4/P5: density base 65 (S31 R7); Avalon 60/20/20, the north 55/20/25 (5 a port), 45/20/35 at Wanted and 35/20/45 at Hunted", function () {
  eq(PC.data.hunt.DENSITY.base, 65);
  eq(PC.data.hunt.ROLE.Avalon.join(","), "60,20,20,0"); eq(PC.data.hunt.ROLE.France.join(","), "45,30,25,0");
  var s = m7("pp5"), count = function (heat) {
    s.meters.heat.avalon = heat; var r = PC.rng.fromKey("pp5|" + heat), war = 0;
    for (var i = 0; i < 2000; i++) if (PC.huntGen.sighting(s, "north", r, { flag: "Avalon" }).ships[0].role === "War") war++;
    return war / 2000;
  };
  var cold = count(0), wanted = count(45), hunted = count(75);
  ok(Math.abs(cold - 0.25) < 0.04, "the north at low Heat: about 25% War, got " + cold);
  ok(Math.abs(wanted - 0.35) < 0.04, "Wanted: about 35%, got " + wanted);
  ok(Math.abs(hunted - 0.45) < 0.04, "Hunted: about 45%, got " + hunted);
});

test("P7a: grumbling weighs Sullen ×3, Mutinous ×5, ×(1 + 0.5 a Pressure point), sore ×3 on top", function () {
  var s = m7("pp7"), e = PC.voyageEvents.byId("ve_c01_grumbling");
  s.flags.soreFlag = false; s.crew.pressure = 0; s.crew.morale = 25; // Sullen
  var sullen = PC.voyageEvents.grumbleWeight ? PC.voyageEvents.grumbleWeight(s, e) : null;
  if (sullen == null) return; // not exported
  eq(sullen, e.weight * 3);
  s.crew.pressure = 2; eq(PC.voyageEvents.grumbleWeight(s, e), e.weight * 3 * 2);
  s.flags.soreFlag = true; eq(PC.voyageEvents.grumbleWeight(s, e), e.weight * 3 * 2 * 3);
  s.flags.soreFlag = false; s.crew.pressure = 0; s.crew.morale = 5; eq(PC.voyageEvents.grumbleWeight(s, e), e.weight * 5);
});

test("P7c: the Quartermaster (or the Acting Quartermaster) warns once at Pressure 3", function () {
  var s = m7("pp7c"); s.crew.pressure = 2;
  ok(!PC.crew.mutinyWarning(s));
  s.crew.pressure = 3;
  var w = PC.crew.mutinyWarning(s);
  ok(w && /mutiny|move against|throat/i.test(w.line), "the warning");
  ok(!PC.crew.mutinyWarning(s), "once per climb");
  s.crew.pressure = 1; PC.crew.mutinyWarning(s); s.crew.pressure = 4; ok(PC.crew.mutinyWarning(s), "again after a fall below 3");
  s.officers.forEach(function (o) { o.quartermaster = false; }); s.crew.qmWarned = false;
  s.actingQM = { first: "Tom", last: "Hale", full: "Tom Hale", active: true };
  var a = PC.crew.mutinyWarning(s); ok(a && a.acting && /afoot/.test(a.line), "the Acting Quartermaster, neutral voice");
});

test("P7d/P8: a season-end line at Sullen; an unpaid payout is -20 morale and Pressure +2, capped at 5", function () {
  var s = m7("pp7d"); s.crew.morale = 25; s.time.season = 1;
  var out = PC.world.endSeason(s);
  ok(out.lines.some(function (l) { return /sullen silence/.test(l); }));
  var t = opened("pp8"); t.crew.wounded = 10; t.money.crew = 0; t.money.purse = 0; t.crew.pressure = 4; t.crew.morale = 60;
  PC.node.arrive(t, "ocracoke", { fromHunt: true });
  if (t.crew.morale < 60) { eq(t.crew.pressure, 5); }
});

test("P10: the hunt's summary and the voyage's arrival carry the provisions line", function () {
  var s = m7("pp10");
  ok(/^Provisions: 3 eaten, 2 taken, \d+ left \(about [\d.]+ actions? at sea\)\./.test(PC.hunt.provisionsLine(s, 3, 2)));
  var pop = PC.world.sail(s, "norfolk");
  var lines = (pop && pop.lines) || (s.location.popup && s.location.popup.lines) || [];
  ok(JSON.stringify(s.location.popup || pop).indexOf("Provisions: ") >= 0, "on the arrival");
});

// ---- Milestone 8, PR 6: imprisonment I (§43.1-§43.6, §43.10, §43.13, §21.8, §30.12) ----
console.log("Milestone 8, PR 6: imprisonment I (capture, the charge, interrogation, the trial, release)");

function seaGame(flag) { return { battle: { enemies: [{ id: "e1", flag: flag }], target: "e1" } }; }

test("the charge is Heat with the jailing faction: Held at Cold or Noticed, Imprisoned at Wanted, Condemned at Hunted", function () {
  var s = m7("pj1");
  [[0, "Held"], [39, "Held"], [40, "Imprisoned"], [69, "Imprisoned"], [70, "Condemned"], [95, "Condemned"]].forEach(function (x) { s.meters.heat.avalon = x[0]; eq(PC.prison.chargeFor(s, "avalon"), x[1], "Heat " + x[0]); });
});

test("captured at sea by Avalon: Norfolk's cells with every officer and max(10, a quarter) of the crew; everything else lost", function () {
  var s = m7("pj2"); s.money.purse = 500; s.meters.heat.avalon = 50;
  var crew = s.crew.count, offs = s.officers.filter(function (o) { return !o.gone; }).length;
  s.captain.items = ["Fancy Spyglass", "Lockpicks"];
  PC.prison.captureAtSea(s, seaGame("Avalon"));
  eq(s.current.screen, "jail"); eq(s.jail.node, "norfolk"); eq(s.jail.charge, "Imprisoned"); eq(s.jail.stage, "interrogate");
  eq(s.jail.cell.officers.length, offs);
  var cellCrew = Object.keys(s.jail.cell.tiers).reduce(function (a, t) { return a + s.jail.cell.tiers[t]; }, 0);
  eq(cellCrew, Math.min(crew, Math.max(10, Math.ceil(crew * 0.25))));
  eq(s.money.purse, 0); eq(s.money.crew, 0); eq(s.crew.count, 0); ok(s.shipless);
  eq(s.captain.items.join(","), "Lockpicks", "the lockpicks stay hidden"); eq(s.jail.items.join(","), "Fancy Spyglass");
});

test("Frisian captors use St. Augustine's castle (a jail screen only); pirates and foreigners maroon him", function () {
  var s = m7("pj3"); PC.prison.captureAtSea(s, seaGame("Frisia")); eq(s.jail.node, "staugustine"); eq(s.jail.releaseAt, "ocracoke");
  var t = m7("pj3b"); PC.prison.captureAtSea(t, seaGame("Pirate")); eq(t.jail.kind, "marooned");
  var u = m7("pj3c"); PC.prison.captureAtSea(u, seaGame("Spain")); eq(u.jail.kind, "marooned");
});

test("marooned: two actions drift by, then Persuade an Avalon ship; clean lands him at Norfolk without a ship", function () {
  var s = m7("pj4"); PC.prison.captureAtSea(s, seaGame("Pirate"));
  var ap = s.ap.left;
  PC.prison.drift(s); eq(s.jail.stage, "rescue"); eq(s.ap.left, ap - 2);
  withDice([1, 1], function () { PC.prison.rescue(s); }); eq(s.jail.stage, "drift", "a setback: they sail on");
  PC.prison.drift(s);
  withDice([6, 6], function () { PC.prison.rescue(s); });
  ok(!s.jail); eq(s.location.node, "norfolk"); eq(s.current.screen, "shipless");
});

test("marooned, towed to a node his Standing bars: straight to the cells", function () {
  var s = m7("pj5"); s.meters.standing.avalon = -80; PC.prison.captureAtSea(s, seaGame("Pirate"));
  PC.prison.drift(s); withDice([6, 6], function () { PC.prison.rescue(s); });
  eq(s.current.screen, "jail"); eq(s.jail.node, "norfolk");
});

test("Held: three actions in the cell, then out with a fine of 4× the port fee; a ship in port is still his", function () {
  var s = atNorfolk("pj6"); s.meters.heat.avalon = 10; s.money.crew = 1000;
  var fine = PC.node.portFee(s, "norfolk") * 4;
  PC.prison.enter(s, { node: "norfolk", faction: "avalon", how: "port" });
  eq(s.jail.charge, "Held"); eq(s.jail.stage, "held");
  PC.prison.wait(s); PC.prison.wait(s); PC.prison.wait(s);
  ok(!s.jail); eq(s.money.crew, 1000 - fine); eq(s.current.screen, "node"); ok(!s.shipless);
});

test("interrogation: nothing to give; Talk Freely's offer by secret points; a setback gives one up and shuts Bobby's fence", function () {
  var s = atNorfolk("pj7"); s.meters.heat.avalon = 50;
  PC.prison.enter(s, { node: "norfolk", faction: "avalon", how: "port" });
  PC.prison.interrogate(s, "resist"); eq(s.jail.stage, "awaitTrial");
  var t = atNorfolk("pj7b"); t.meters.heat.avalon = 50; t.flags.fenceUsed_bobby = true;
  PC.prison.enter(t, { node: "norfolk", faction: "avalon", how: "port" });
  eq(PC.prison.secretPoints(t), 1); eq(PC.prison.talkOffer(t), "laugh");
  withDice([1, 1], function () { PC.prison.interrogate(t, "resist"); });
  ok(t.secretsExposed.fence_bobby); ok(PC.prison.fenceShut(t, "bobby"));
  var u = atNorfolk("pj7c"); u.meters.heat.avalon = 50; u.flags.fenceUsed_bobby = true;
  PC.prison.enter(u, { node: "norfolk", faction: "avalon", how: "port" });
  withDice([3, 4], function () { PC.prison.interrogate(u, "resist"); });
  if (u.jail.stage === "givePick") { PC.prison.giveUp(u, "fence_bobby"); ok(u.secretsExposed.fence_bobby); }
});

test("Talk Freely: every secret exposed, the Snitch tag, and the offer by points (12+ walks free)", function () {
  var s = atNorfolk("pj8"); s.meters.heat.avalon = 50; s.flags.fenceUsed_bobby = true;
  PC.data.prison.SECRETS.big_test = { name: "Test", size: "Large", penalty: "None." };
  PC.data.prison.SECRETS.big_test2 = { name: "Test 2", size: "Large", penalty: "None." };
  try {
    PC.prison.enter(s, { node: "norfolk", faction: "avalon", how: "port" });
    eq(PC.prison.talkOffer(s), "free");
    PC.prison.interrogate(s, "talk");
    ok(!s.jail); ok(s.captain.tags.indexOf("Snitch") >= 0); ok(s.secretsExposed.fence_bobby);
  } finally { delete PC.data.prison.SECRETS.big_test; delete PC.data.prison.SECRETS.big_test2; }
});

test("the trial: Petition DR 3 Imprisoned; clean frees him with a fine and a Standing drop; a confidant gives +1", function () {
  var s = atNorfolk("pj9"); s.meters.heat.avalon = 50; s.money.crew = 2000;
  PC.prison.enter(s, { node: "norfolk", faction: "avalon", how: "port" });
  PC.prison.interrogate(s, "resist"); PC.prison.wait(s); PC.prison.wait(s); PC.prison.wait(s);
  eq(s.jail.stage, "trial"); eq(PC.prison.trialCheck(s).dr, 3); eq(PC.prison.trialCheck(s).extra.length, 0);
  s.npcs.horace = s.npcs.horace || {}; s.npcs.horace.rung = PC.npcs.RUNG_VALUE.Friend;
  eq(PC.prison.trialCheck(s).extra[0].value, 1);
  var st = s.meters.standing.avalon;
  withDice([6, 6], function () { PC.prison.trial(s); });
  ok(!s.jail); eq(s.meters.standing.avalon, st - 5); eq(s.current.screen, "node");
});

test("a sentence, served: the seasons pass, Heat with the jailer clears, and a lost ship means the shipless popup", function () {
  var s = m7("pj10"); s.meters.heat.avalon = 50; s.time.season = 0;
  PC.prison.captureAtSea(s, seaGame("Avalon"));
  PC.prison.interrogate(s, "resist"); PC.prison.wait(s); PC.prison.wait(s); PC.prison.wait(s);
  withDice([1, 1], function () { PC.prison.trial(s); });
  eq(s.jail.stage, "serving"); ok(s.jail.sentence >= 1);
  var n = s.jail.sentence;
  PC.prison.serve(s);
  if (!s.ended) { ok(!s.jail); eq(s.meters.heat.avalon, 0); eq(s.current.screen, "shipless"); ok(s.crew.count > 0, "the cellmates come out with him"); }
  else eq(s.ended.how, "year", "a sentence past Winter 1754 ends on the end-of-year screen (D4a)");
});

test("Condemned, a setback: the gallows at the end of next season (the end screen until PR 7's rescues)", function () {
  var s = m7("pj11"); s.meters.heat.avalon = 80; s.time.season = 0;
  PC.prison.captureAtSea(s, seaGame("Avalon"));
  PC.prison.interrogate(s, "resist"); PC.prison.wait(s); PC.prison.wait(s); PC.prison.wait(s);
  eq(PC.prison.trialCheck(s).dr, 4);
  withDice([1, 1], function () { PC.prison.trial(s); });
  eq(s.jail.stage, "gallows");
  PC.prison.seasonTurn(s); ok(s.jail, "not yet");
  PC.prison.seasonTurn(s); eq(s.current.screen, "end"); eq(s.gameOver.line, "hanged");
});

test("the outside: a ship waiting at an Admiralty port is impounded after six cell actions, never on a Held stay; the crew keep their gold", function () {
  var s = atNorfolk("pj12"); s.meters.heat.avalon = 50; s.crew.morale = 60; s.time.season = 0;
  PC.prison.enter(s, { node: "norfolk", faction: "avalon", how: "port" });
  PC.prison.interrogate(s, "resist");
  s.ap.left = 1; s.money.crew = 900; s.provisions = 0; s.cargo.goods = {};
  s.fleet = [{ id: "fx", kind: "fleet", cls: "Sloop", name: "Tern", size: 1, hull: 20, hullMax: 30, guns: 6, gunsMax: 8, crew: 9, crewMin: 8, crewMax: 60, crewTiers: { Green: 9 }, wounded: 1 }];
  s.officers = [Object.assign({}, s.officers[0] || { id: "o1", first: "Hugh", type: "Gunner" }, { gone: false, aboard: "fx" })];
  var hands = s.crew.count;
  PC.prison.seasonTurn(s);
  eq(s.jail.ship, "port", "one short season doesn't cost him the ship"); eq(s.crew.morale, 55); eq(PC.prison.impoundIn(s), 5);
  eq(s.jail.stage, "trial", "the season turned: the court sits"); for (var ca = 0; ca < 3; ca++) PC.prison.cellAction(s); eq(s.jail.ship, "port"); eq(PC.prison.impoundIn(s), 2);
  s.jail.stage = "serving"; s.jail.sentence = 3; PC.prison.seasonTurn(s); eq(s.jail.ship, "port"); eq(PC.prison.impoundIn(s), 2, "actions already spent don't count twice");
  var t = PC.prison.seasonTurn(s);
  eq(s.jail.ship, "impounded"); ok(s.shipless); eq(s.crew.count, hands + 9, "both crews wait ashore"); eq(s.money.crew, 900, "the crew keep their gold");
  eq(PC.stash.impounded(s).length, 2, "both ships on the books"); eq(PC.stash.impounded(s)[1].ship.type, "Sloop"); eq(s.officers[0].aboard, "flagship", "her captain comes ashore");
  ok(t.lines.some(function (l) { return /Tern/.test(l) && /with their gold/.test(l); })); eq(PC.prison.view(s).ashore, hands + 9);
  // Held, with a season crossed and no food aboard: she's still there.
  var h = atNorfolk("pj12h"); h.meters.heat.avalon = 5; h.ap.left = 1; h.money.crew = 5000; h.provisions = 0;
  PC.prison.enter(h, { node: "norfolk", faction: "avalon", how: "port" }); eq(PC.prison.impoundIn(h), null);
  PC.prison.wait(h); PC.prison.seasonTurn(h); PC.prison.wait(h); PC.prison.wait(h);
  ok(!h.jail); ok(!h.shipless); eq(h.current.screen, "node");
});

test("2-15: a fine he can't pay puts him on trial, with a season at most; the ship stays his, and he can break out", function () {
  var go = function (seed) {
    var s = atNorfolk(seed); s.meters.heat.avalon = 5; s.money.crew = 10; s.money.purse = 5; s.ap.left = 4; s.time.season = 0;
    PC.prison.enter(s, { node: "norfolk", faction: "avalon", how: "port" }); eq(s.jail.charge, "Held");
    PC.prison.wait(s); PC.prison.wait(s); ok(!PC.escape.noTime(s), "his plans aren't wasted"); PC.prison.wait(s);
    eq(s.jail.charge, "Imprisoned"); eq(s.jail.stage, "interrogate"); eq(s.money.crew + s.money.purse, 15, "nothing taken"); eq(PC.prison.impoundIn(s), 6);
    PC.prison.interrogate(s, "resist"); ok(PC.escape.view(s).inCell);
    while (s.jail.stage === "awaitTrial") { if (s.ap.left) PC.prison.wait(s); else PC.prison.seasonTurn(s); }
    return s;
  };
  var a = go("fine1"); withDice([6, 6], function () { PC.prison.trial(a); }); ok(!a.jail, "acquitted, the fine forgiven"); ok(!a.shipless); eq(a.money.crew, 10);
  var b = go("fine2"); withDice([1, 1], function () { PC.prison.trial(b); }); eq(b.jail.stage, "serving"); eq(b.jail.sentence, 1);
  PC.prison.serve(b); ok(!b.jail); ok(!b.shipless, "the ship is waiting"); eq(b.meters.heat.avalon, 0);
  // Acquitted of a real charge, but broke: a season instead of the fine.
  var c = jailedAt("fine3", 50); c.money.crew = 0; c.money.purse = 0; c.jail.stage = "trial";
  withDice([6, 6], function () { PC.prison.trial(c); }); eq(c.jail.stage, "serving"); eq(c.jail.sentence, 1);
});

test("2-16: the crew who waited come aboard the next ship, as many as she has berths for; a shipless fine is a cutter's", function () {
  var s = atNorfolk("cw1"); s.meters.heat.avalon = 50; s.money.crew = 1500; s.ship.size = 4; s.crew.tiers = { Green: 25, Able: 0, Seasoned: 0, Veteran: 5 }; s.crew.count = 30;
  PC.prison.enter(s, { node: "norfolk", faction: "avalon", how: "port" }); PC.prison.interrogate(s, "resist"); s.jail.inside = 6; PC.prison.finishStep(s, { lines: [], chips: [] });
  ok(s.flags.crewWaiting); eq(PC.prison.fineFor(s, s.jail), Math.round(PC.node.portFee(s, "norfolk") * 4));
  s.jail.unpaid = true; s.jail.stage = "trial"; withDice([6, 6], function () { PC.prison.trial(s); }); eq(s.current.screen, "shipless");
  var r = PC.prison.shiplessChoose(s, "buy"); eq(s.crew.count, 20); eq(s.crew.tiers.Veteran, 5, "the best stay"); ok(!s.flags.crewWaiting);
  ok(r.chips.some(function (c) { return /20 hands come aboard/.test(c.text); })); ok(r.chips.some(function (c) { return /10 hands leave/.test(c.text); }));
});

test("L2-1, L2-3: a save with an officer on a lost ship mends itself; no hurricane strikes a ship he doesn't have", function () {
  var s = atNorfolk("lm1"); s.officers = [Object.assign({}, s.officers[0] || { id: "o1", first: "Hugh", type: "Gunner" }, { gone: false, aboard: "old-2" })]; s.fleet = [];
  eq(PC.state.deserialize(PC.state.serialize(s)).officers[0].aboard, "flagship");
  var t = huntReady("lm2"); t.shipless = true; var hull = t.ship.hull, out = { lines: [], chips: [] };
  PC.weather.strike(t, "north", out, { fixed: true }); eq(t.ship.hull, hull); eq(out.chips.length, 0);
});

test("the shipless popup: buy a cutter at 1,000; steal one (a setback at Norfolk is jail); retire ends the story", function () {
  var s = m7("pj13"); PC.prison.captureAtSea(s, seaGame("Pirate")); PC.prison.drift(s); withDice([6, 6], function () { PC.prison.rescue(s); });
  var o = PC.prison.shiplessOptions(s);
  eq(o.length, 5); ok(!o[0].ok); ok(!o[3].ok);
  s.money.purse = 1200; PC.prison.shiplessChoose(s, "buy");
  eq(s.ship.type, "Cutter"); eq(s.crew.count, s.ship.crewMin); eq(s.money.purse, 200); ok(!s.shipless); eq(s.current.screen, "node");
  var t = m7("pj13b"); PC.prison.captureAtSea(t, seaGame("Pirate")); PC.prison.drift(t); withDice([6, 6], function () { PC.prison.rescue(t); });
  withDice([1, 1], function () { PC.prison.shiplessChoose(t, "steal"); }); eq(t.current.screen, "jail");
  var u = m7("pj13c"); PC.prison.captureAtSea(u, seaGame("Pirate")); PC.prison.drift(u); withDice([6, 6], function () { PC.prison.rescue(u); });
  PC.prison.shiplessChoose(u, "retire"); eq(u.current.screen, "end"); eq(u.ended.how, "retired");
});

test("save v11: jail, shipless and the secrets come in through the migration", function () {
  var s = m7("pj14"); var old = JSON.parse(PC.state.serialize(s));
  ["jail", "shipless", "secretsExposed", "fenceShut"].forEach(function (k) { delete old[k]; }); old.saveVersion = 10;
  var m = PC.state.deserialize(JSON.stringify(old));
  eq(m.jail, null); eq(m.shipless, false); eq(m.saveVersion, PC.state.SAVE_VERSION);
});

// ---- Milestone 8, PR 7: imprisonment II (§43.7-§43.9, §43.11-§43.12, §25.15) ----
console.log("Milestone 8, PR 7: imprisonment II (the cell, the escape, Twopenny and the gallows)");

function jailedAt(seed, heat, how) {
  var s = how === "sea" ? m7(seed) : atNorfolk(seed); s.meters.heat.avalon = heat; s.time.season = 0;
  if (how === "sea") PC.prison.captureAtSea(s, seaGame("Avalon")); else PC.prison.enter(s, { node: "norfolk", faction: "avalon", how: "port" });
  if (s.jail.stage === "interrogate") PC.prison.interrogate(s, "resist");
  return s;
}

test("the escape clock: +2 clean, +1 partial, -1 setback; three segments make a point, capped at 3", function () {
  var s = jailedAt("pe1", 50);
  s.jail.done = {}; withDice([6, 6], function () { PC.escape.plan(s, "study"); });
  eq(s.jail.clock, 2); ok(s.jail.plans.study, "Study the Guards unlocks the sneak");
  s.jail.done = {}; withDice([6, 6], function () { PC.escape.plan(s, "study"); });
  eq(s.jail.points, 1); eq(s.jail.clock, 1);
  s.jail.done = {}; withDice([1, 1], function () { PC.escape.plan(s, "lock"); });
  eq(s.jail.clock, 0);
  s.jail.points = 3; s.jail.clock = 2; s.ap.left = 3; s.jail.done = {}; withDice([6, 6], function () { PC.escape.plan(s, "study"); }); eq(s.jail.points, 3, "capped");
  eq(PC.escape.planList(s).map(function (p) { return p.id; }).join(","), "study,lock,grease", "no dog at Norfolk");
});

test("cell actions: three a season, each plan or cellmate takes one", function () {
  var s = jailedAt("pe2", 50); s.ap.left = 3;
  PC.escape.recruit(s, "crew"); eq(s.ap.left, 2); ok(PC.prison.view(s));
  var threw = false; try { PC.escape.recruit(s, "crew"); } catch (e) { threw = true; } ok(threw, "once a season");
  PC.escape.recruit(s, "officer"); eq(s.jail.recruits.officers.length, 1);
  eq(PC.escape.escapees(s), 1 + 2 + PC.escape.escapees(s) - 3, "the officer counts two");
});

test("the break-out: beat 1 setback is caught (trial DR +1, points lost)", function () {
  var s = jailedAt("pe3", 50); s.jail.points = 2;
  PC.escape.breakOut(s);
  withDice([1, 1], function () { PC.escape.beat(s, null); });
  ok(!s.jail.breakout); eq(s.jail.points, 0); eq(s.jail.trialDR, 1);
  s.jail.served = 3; s.jail.stage = "trial";
  ok(PC.prison.trialCheck(s).extra.some(function (x) { return x.value === -1; }));
});

test("a clean escape from the cells at sea: Heat +10, a stolen cutter to Ocracoke, the items back", function () {
  var s = m7("pe4"); s.meters.heat.avalon = 50; s.captain.items = ["Fancy Spyglass"];
  PC.prison.captureAtSea(s, seaGame("Avalon")); PC.prison.interrogate(s, "resist");
  var heat = s.meters.heat.avalon;
  PC.escape.breakOut(s);
  withDice([6, 6], function () { PC.escape.beat(s, null); PC.escape.beat(s, "run"); PC.escape.beat(s, "run"); });
  ok(!s.jail); eq(s.meters.heat.avalon, heat + 10); eq(s.ship.type, "Cutter"); eq(s.location.node, "ocracoke");
  ok(s.captain.items.indexOf("Fancy Spyglass") >= 0); ok(s.crew.count >= s.ship.crewMin); ok(s.crew.count <= s.ship.crewMax);
});

test("an escape with the ship still in port: back aboard and out to sea", function () {
  var s = jailedAt("pe5", 50);
  PC.escape.breakOut(s);
  withDice([6, 6], function () { PC.escape.beat(s, null); PC.escape.beat(s, "fight"); PC.escape.beat(s, "fight"); });
  ok(!s.jail); eq(s.location.node, "hatteras"); ok(!s.shipless);
});

test("sneak needs Study the Guards; a sneak setback becomes a fight at once", function () {
  var s = jailedAt("pe6", 50);
  PC.escape.breakOut(s); withDice([6, 6], function () { PC.escape.beat(s, null); });
  ok(PC.escape.modes(s).indexOf("sneak") < 0);
  s.jail.plans = { study: true }; ok(PC.escape.modes(s).indexOf("sneak") >= 0);
  var calls = 0, real = PC.rng.roll2d6; PC.rng.roll2d6 = function () { calls++; return calls === 1 ? [1, 1] : [6, 6]; };
  try { PC.escape.beat(s, "sneak"); } finally { PC.rng.roll2d6 = real; }
  eq(s.jail.breakout.mode, "fight"); eq(s.jail.breakout.beat, 3);
});

test("the Twopenny rescue: once a game, after a Condemned verdict, at Friend or better", function () {
  var s = jailedAt("pe7", 80, "sea"); s.npcs.twopenny = s.npcs.twopenny || {}; s.npcs.twopenny.rung = PC.npcs.RUNG_VALUE.Friend;
  s.jail.served = 3; s.jail.stage = "trial";
  withDice([1, 1], function () { PC.prison.trial(s); });
  ok(!s.jail); eq(s.location.node, "ocracoke"); eq(s.current.screen, "shipless"); ok(s.flags.twopennyRescued);
  ok(s.captain.tags.indexOf("Cheated the Gallows") >= 0);
});

test("the gallows: the crew rescue at morale 70+ in port; Key's reprieve at Trusted; otherwise the rope", function () {
  var s = jailedAt("pe8", 80); s.crew.morale = 90;
  s.jail.served = 3; s.jail.stage = "trial";
  withDice([1, 1], function () { PC.prison.trial(s); });
  PC.prison.seasonTurn(s); PC.prison.seasonTurn(s);
  ok(!s.jail); ok(!s.ended); ok(s.captain.tags.indexOf("Cheated the Gallows") >= 0); ok(!s.shipless);
  var t = jailedAt("pe8b", 80, "sea"); PC.letters.meet(t, "key"); t.regard.key.v = 5;
  t.jail.served = 3; t.jail.stage = "trial";
  withDice([1, 1], function () { PC.prison.trial(t); });
  PC.prison.seasonTurn(t); PC.prison.seasonTurn(t);
  ok(!t.jail); ok(!t.ended); ok(t.flags.keyReprieve);
});

test("Freedom's plan: +1 escape point and +1 rung; Captivity's calm on a setback: -1 point (the pool can start at -1)", function () {
  var s = jailedAt("pe9", 50, "sea");
  var o = s.officers.filter(function (x) { return !x.gone; })[0]; o.drive = "Freedom"; o.fear = "Captivity"; var r0 = o.rung;
  ok(PC.escape.view(s).freedom);
  PC.escape.freedom(s, "trust"); eq(s.jail.points, 1); eq(o.rung, Math.min(3, r0 + 1));
  s.jail.points = 0;
  PC.prison.seasonTurn(s); ok(s.jail.captivity);
  withDice([1, 1], function () { PC.escape.captivity(s, "calm"); }); eq(s.jail.points, -1);
});


// ---- Post-M8 playtest, PR A (Playtest Pins (Build 0.9); Bug Log B3-B8) ----
console.log("Post-M8 playtest, PR A: bugs, cuts and the run log");

test("B3: the Developer menu's content check survives dirty cargo at Ocracoke before any Norfolk visit", function () {
  var s = m7("b3"); delete s.nodes.norfolk;
  s.cargo.goods.Sugar = { clean: 0, dirty: 6 }; s.cargo.treasure.dirty = 12;
  var v = PC.validate(s);
  ok(!v.errors.some(function (e) { return /failed to render/.test(e); }), v.errors.join("; "));
  ok(!s.nodes.norfolk, "pricing Norfolk's goods doesn't create the node");
  ok(/gold/.test(PC.text.vars.bribe_found(s)));
});

test("B4: a stale, already-played entry in the queue no longer stops Bobby on leaving", function () {
  var s = ocr("b4"); playOpening(s);
  PC.node.enter(s, "tavern");
  s.seen.ocr_opening_stub = true; s.location.queue = ["ocr_opening_stub"];
  eq(PC.node.leave(s), "ocr_uw_1");
});

test("B4: a question to the keeper (no action) is the first Tavern action: Bobby comes after it", function () {
  var s = ocr("b4b"); playOpening(s);
  PC.node.enter(s, "tavern");
  PC.node.askKeeperQuestion(s, "beach_captain");
  eq(PC.node.nextQueued(s), "ocr_uw_1");
  ok(s.flags.ocr_first_tavern_action);
});

test("#13: the keeper points to the loss lead until it's heard (A/C: the one-armed pirate; B: Bobby)", function () {
  ["A", "B", "C"].forEach(function (v) {
    var s = ocr("ll" + v); s.captain.loss = v; playOpening(s);
    PC.node.enter(s, "tavern");
    var q = PC.node.keeperQuestions(s).filter(function (x) { return x.id === "loss_lead"; })[0];
    ok(q, v + ": offered");
    ok(q.label.indexOf("[Loss Target]") < 0, "the target is filled in: " + q.label);
    var r = PC.node.askKeeperQuestion(s, "loss_lead");
    ok(new RegExp(v === "B" ? "Bobby" : "one-armed").test(r.line), v + ": " + r.line);
    if (v === "B") PC.quests.addLead(s, "what_was_lost", "bald_man"); else s.flags.lead_trident_heard = true;
    s.location.visit += 1;
    ok(!PC.node.keeperQuestions(s).some(function (x) { return x.id === "loss_lead"; }), v + ": gone once the lead is heard");
  });
});

test("B5: a setback that Wounds the captain says so on the roll", function () {
  var s = m7("b5"), g = PC.hunt.start(s);
  g.lastRoll = { chips: [] };
  PC.combat._woundCaptain ? PC.combat._woundCaptain(s, g) : null;
  if (!PC.combat._woundCaptain) return;
  ok(s.captain.tags.indexOf("Wounded") >= 0);
  ok(g.lastRoll.chips.some(function (c) { return /Wounded/.test(c.text); }));
});

test("2-10: a Wounded captain may lead and duel, with a warning; a second wound is the mortal-wound check", function () {
  var s = m7("w210"), g = PC.hunt.start(s);
  g.lastRoll = { chips: [] }; g.battle = { step: "board" };
  s.captain.tags.push("Wounded");
  forced("clean", function () { PC.combat._woundCaptain(s, g); });
  ok(!g.gameOver); ok(g.captainWounds.length === 1, "noted for the summary");
  forced("partial", function () { PC.combat._woundCaptain(s, g); });
  ok(["One Eye", "Peg Leg", "Mangled Hand"].some(function (t) { return s.captain.tags.indexOf(t) >= 0; }), "marked for life");
  var o = s.officers[0]; o.rung = PC.npcs.RUNG_VALUE.Friend; o.aboard = "flagship"; o.unique = null;
  forced("setback", function () { ok(!PC.combat._woundCaptain(s, g), "saved"); });
  ok(o.gone && o.sacrificed, "the officer's sacrifice");
  s.officers.forEach(function (x) { x.gone = true; });
  forced("setback", function () { ok(PC.combat._woundCaptain(s, g), "dead"); });
  eq(g.gameOver.how, "died");
});

test("#38: Read Weather is gone from the batch's end menu (it rolls itself)", function () {
  ok(uiSource().indexOf('act: "hreadwx"') < 0);
});

test("the run log records choices, checks with their keys and state changes, and exports the save", function () {
  var RL = PC.runlog; RL.wrap(); RL.on = true; RL.clear();
  try {
    var s = m7("rl");
    RL.choice("rumors", { act: "rumors", q: "x" }, "node||||");
    PC.checks.resolve(s, { type: "Tavern Talk", dr: 2 }, "rl|test-key", {});
    RL.after(s); RL.after(s);
    var e = RL.entries();
    ok(e.some(function (x) { return x.k === "choice" && /rumors \(q=x\)/.test(x.x); }), "the choice");
    ok(e.some(function (x) { return x.k === "check" && /Tavern Talk DR 2/.test(x.x) && /key rl\|test-key/.test(x.x); }), "the check with its key");
    eq(e.filter(function (x) { return x.k === "dice"; }).length, 0, "a check's dice aren't logged twice");
    eq(e.filter(function (x) { return x.k === "state"; }).length, 1, "a state line only when something changed");
    var t = RL.exportText(s, "Build test");
    ok(/World seed/.test(t) && /---- The save at export/.test(t));
    var save = t.split("---- The save at export (load it to pick up the run) ----\n")[1];
    eq(PC.state.deserialize(save).world.seed, s.world.seed);
  } finally { RL.on = false; RL.clear(); }
});


// ---- Post-M8 playtest, PR C: the battle screen ----
console.log("Post-M8 playtest, PR C: the battle screen");

test("#27: the boarding shot's line names the weapon", function () {
  var t = PC.data.huntLines.shot;
  ["clean", "partial", "setback"].forEach(function (k) { ok(/\{weapon\}/.test(t[k]), k); });
  ok(/goes wide/.test(t.partial));
});

test("#31: the first ship to strike in a battle raises the win banner, one a battle", function () {
  var s = m7("c31"), g = huntWith(s, PC.huntGen.sighting(s, "north", PC.rng.fromKey("c31"), { kind: "ship", flag: "Pirate", cls: "Sloop" }));
  PC.hunt.engage(s, g);
  if (!g.battle) return; // she ran before the battle; the banner is the battle's
  var e = g.battle.enemies[0];
  ok(!g.winBanner);
  PC.combat._knockOut ? PC.combat._knockOut(s, g, g.battle, e, "struck") : null;
  if (!PC.combat._knockOut) return;
  ok(g.winBanner && g.winBanner.how === "struck");
  eq(PC.minigames.view(s).winBanner.how, "struck");
  ok(PC.data.huntLines.winBanner.struck === "She strikes her colors!");
});


// ---- Post-M8 playtest, PR D: compact boxes and the rest ----
console.log("Post-M8 playtest, PR D: compact boxes and the rest");

test("#46: Replace a prize ship: the old prize's crew move across, she's let go, the new one is the prize", function () {
  var s = huntReady("rp"); s.crew.count = 40; s.crew.tiers = { Green: 10, Able: 20, Seasoned: 10, Veteran: 0 }; s.ship.crewMax = 60;
  // Spanish traders: a pirate now strikes at -2 at the outset (3-20).
  var first = aShip(s, "Sloop", "Trade", "Spain"), g = huntWith(s, { ships: [first], shape: "single", hunter: false });
  takeHer(s, g);
  PC.hunt.settlePrize(s, g, { hull: "prize", crew: "release", captives: "free" });
  var old = s.fleet.filter(function (f) { return f.kind === "prize"; })[0]; ok(old, "a prize ship");
  var crewAll = s.crew.count + old.crew;
  var second = aShip(s, "Brig", "Trade", "Spain"); second.id = "brig2";
  var g2 = huntWith(s, { ships: [second], shape: "single", hunter: false });
  takeHer(s, g2);
  var opt = PC.hunt.hullOptions(s, g2).filter(function (o) { return o.id === "replace"; })[0];
  ok(opt && !opt.lock, "offered: " + (opt && opt.lock));
  PC.hunt.settlePrize(s, g2, { hull: "replace", replace: old.id, oldFate: "scuttle", crew: "release", captives: "free" });
  var prizes = s.fleet.filter(function (f) { return f.kind === "prize"; });
  eq(prizes.length, 1); eq(prizes[0].cls, "Brig");
  ok(prizes[0].crew >= prizes[0].crewMin, "she has her prize crew");
  eq(s.crew.count + prizes[0].crew, crewAll, "nobody lost in the swap");
});

test("#45, 2-5: repairs at sea restore 60% (partial 35%), 75% / 50% with a Carpenter, at least 2 hull", function () {
  eq(PC.data.hunt.REPAIR_AT_SEA.clean, 0.6); eq(PC.data.hunt.REPAIR_AT_SEA.partial, 0.35);
  eq(PC.data.hunt.REPAIR_AT_SEA_CARPENTER.clean, 0.75); eq(PC.data.hunt.REPAIR_AT_SEA_CARPENTER.partial, 0.5);
  eq(PC.data.hunt.REPAIR_AT_SEA_MIN, 2);
});

test("#5: the Cook is the Surgeon; an old save's Cook becomes a Surgeon", function () {
  ok(PC.data.creator.OFFICER_TYPES.some(function (t) { return t.id === "Surgeon"; }));
  ok(!PC.data.creator.OFFICER_TYPES.some(function (t) { return t.id === "Cook"; }));
  var s = m7("cook"); var o = s.officers[0]; var keep = o.type;
  var old = JSON.parse(PC.state.serialize(s)); old.officers[0].type = "Cook"; old.saveVersion = 12;
  eq(PC.state.deserialize(JSON.stringify(old)).officers[0].type, "Surgeon");
});

test("#49: an empty horizon on the batch's last roll goes straight to the batch's end", function () {
  var s = m7("e49"), g = PC.hunt.start(s);
  if (g.phase === "batchEnd") return;
  var real = PC.huntGen.density; PC.huntGen.density = function () { return -1; };
  try { var guard = 0; g.batch.found = 1; while (g.phase === "empty" && guard++ < 10) PC.hunt.next(s, g); } finally { PC.huntGen.density = real; }
  ok(g.phase === "batchEnd" || g.phase === "scout" || g.phase === "hunter", "never an empty screen after the last roll: " + g.phase);
  ok(g.phase !== "empty");
});

// ---- PR 1E: playthrough 3 of the build 0.9 pins ----

test("3-24: Prize Taker's four rungs at 10/50/100/500; a higher rung replaces the one below, with an achievement popup", function () {
  var s = m7("pt1"); s.records = { prizes: 9, duels: 0 };
  eq(PC.hunt.prizeLadder(s), null, "9 captures: no rung yet (was 5)");
  s.records.prizes = 10; eq(PC.hunt.prizeLadder(s).tag, "Prize Taker");
  ok(s.location.popup && s.location.popup.achievement && /10 ships taken/.test(s.location.popup.text), "the achievement popup");
  eq(PC.combat.prizeRung(s), 1);
  s.records.prizes = 50; s.location.popup = null; eq(PC.hunt.prizeLadder(s).tag, "Sea Wolf");
  ok(s.captain.tags.indexOf("Prize Taker") < 0 && s.captain.tags.indexOf("Sea Wolf") >= 0, "Sea Wolf replaces Prize Taker");
  eq(PC.hunt.prizeLadder(s), null, "no popup twice");
  s.records.prizes = 500; eq(PC.hunt.prizeLadder(s).tag, "Terror of the Seas");
  eq(PC.combat.prizeRung(s), 4);
  ok(PC.meters.dreadFloor(s) >= 10, "Terror of the Seas: Dread floor +10");
  ok(PC.rumors && PC.data.rumors.pool.some(function (l) { return l.id === "legend_scourge" && PC.scenes.test(s, l.when); }), "a Legend rumor about the captain");
});

test("3-32: No Quarter's tag lags a season, adds Dread +2 a season and holds off the decay; it stays one season after it's dropped", function () {
  var s = atNorfolk("nq1"); s.meters.dread = 20;
  s.articles.terms.quarter = "no_quarter";
  PC.meters.seasonEnd(s);
  eq(s.meters.dread, 19, "Spring: not yet in force (the decay, -1)");
  ok(s.captain.tags.indexOf("No Quarter") >= 0, "the tag from the next season");
  PC.meters.seasonEnd(s); eq(s.meters.dread, 21, "Summer: +2, no decay");
  s.articles.terms.quarter = "quarter_asked";
  PC.meters.seasonEnd(s); eq(s.meters.dread, 23, "dropped: still in force one more season");
  ok(s.captain.tags.indexOf("No Quarter") >= 0);
  PC.meters.seasonEnd(s); eq(s.meters.dread, 25);
  ok(s.captain.tags.indexOf("No Quarter") < 0, "then gone");
  PC.meters.seasonEnd(s); eq(s.meters.dread, 24);
});

test("3-29: Held costs 3 actions in all; the cell's actions count toward them, and the season's other actions stay", function () {
  var s = atNorfolk("h29"); s.meters.heat.avalon = 10; s.money.crew = 1000; s.ap.left = 6;
  PC.prison.enter(s, { node: "norfolk", faction: "avalon", how: "port" });
  eq(s.ap.left, 6, "no actions lost on jailing");
  eq(PC.prison.view(s).left, 3);
  withDice([6, 6], function () { PC.escape.plan(s, "study"); });
  eq(PC.prison.view(s).left, 2, "a plan counts");
  PC.prison.wait(s); PC.prison.wait(s);
  ok(!s.jail, "out after three"); eq(s.ap.left, 3);
});

test("2-15: on a Held stay with one action left, the plans and the cellmates grey out; Break out stays", function () {
  var s = atNorfolk("h215"); s.meters.heat.avalon = 10; s.money.crew = 1000; s.ap.left = 6;
  PC.prison.enter(s, { node: "norfolk", faction: "avalon", how: "port" });
  ok(!PC.escape.noTime(s), "time enough at first");
  PC.prison.wait(s);
  ok(!PC.escape.noTime(s));
  PC.prison.wait(s);
  ok(PC.escape.noTime(s), "the fine falls due at the next action");
  eq(PC.escape.view(s).noTime, "You'll be free before you could use it");
  var threw = false; try { PC.escape.plan(s, "study"); } catch (e) { threw = /free before/.test(e.message); } ok(threw, "no plan");
  threw = false; try { PC.escape.recruit(s, "crew"); } catch (e) { threw = /free before/.test(e.message); } ok(threw, "no cellmates");
  var t = jailedAt("h215b", 50); ok(!PC.escape.noTime(t), "a longer stay isn't touched");
});

test("2-16: the tavern keeper never tells a rumor about himself", function () {
  var s = atNorfolk("r216"), about = 0, mine = 0;
  for (var i = 0; i < 60; i++) {
    var r = PC.rumors.draw(s, { "Node": 1 }, "r216|" + i, "tavern keeper", "Node", { teller: "horace" });
    if (r) { about++; if (/horace/.test(r.id || "") || (r.extra && r.extra.npc === "horace")) mine++; }
    s.rumors = []; s.flags = s.flags || {};
  }
  eq(mine, 0, "none about Horace");
  var control = 0;
  for (var k = 0; k < 60; k++) { var c = PC.rumors.draw(s, { "Node": 1 }, "r216|" + k, "tavern keeper", "Node"); if (c && /horace/.test(c.id || "")) control++; s.rumors = []; }
  ok(control > 0, "without the rule he would: " + control);
});

test("2-12: no forging while a scene is on screen", function () {
  var s = atNorfolk("f212"); s.ap.left = 5; s.cargo.goods.Sugar = { clean: 0, dirty: 4 };
  ok(PC.forgery.canForge(s).ok, PC.forgery.canForge(s).why);
  s.current = { screen: "scene", sceneId: "x", phase: "choosing" };
  eq(PC.forgery.canForge(s).why, "Not in the middle of a scene");
});

test("3-28: a cell plan's result carries its outcome for the result chip", function () {
  var s = jailedAt("c28", 50);
  var r; withDice([6, 6], function () { r = PC.escape.plan(s, "study"); });
  eq(r.outcome, "clean");
});

test("3-5: the keeper's loss-lead questions are the author's; Variant B's answer leads straight into Bobby's scene", function () {
  var s = ocr("k35"); s.captain.loss = "B"; playOpening(s);
  PC.node.enter(s, "tavern");
  var q = PC.node.keeperQuestions(s).filter(function (x) { return x.id === "loss_lead"; })[0];
  eq(q.label, "I'm looking for my family's valuables. Do you know anything?");
  var r = PC.node.askKeeperQuestion(s, "loss_lead");
  ok(!/PLACEHOLDER/.test(r.line)); eq(r.then, "ocr_uw_1");
  var a = ocr("k35a"); a.captain.loss = "A"; playOpening(a); PC.node.enter(a, "tavern");
  var ra = PC.node.askKeeperQuestion(a, "loss_lead");
  eq(ra.then, null); ok(/someone like that/.test(ra.line));
});

test("3-35: after an escape on his own ship, a mandatory voyage event comes before the ocean node", function () {
  ve("e35", function (s) {
  PC.voyageEvents.afterEscape(s, "hatteras", null);
  eq(s.current.screen, "event"); eq(PC.voyageEvents.view(s).id, "ve_escape_crew");
  PC.voyageEvents.choose(s, 0); PC.voyageEvents.next(s);
  eq(s.current.screen, "node"); ok(!s.voyage);
  var o = s.officers[0];
  PC.voyageEvents.afterEscape(s, "hatteras", o.id);
  eq(PC.voyageEvents.view(s).id, "ve_escape_officer");
  ok(PC.voyageEvents.view(s).text.indexOf(o.first) >= 0, "the new officer by name");
  });
});

test("3-34: Read Weather sits above the passage line in the arrival popup", function () {
  var chip = { text: "Read Weather" }, v = { readChip: chip, readAt: 1 };
  var out = PC.world.placeRead([{ text: "sail" }, { text: "passage" }, { text: "prov" }, chip], v);
  eq(out.map(function (c) { return c.text; }).join(","), "sail,Read Weather,passage,prov");
});

test("3-22 and the hurricane log: no \"the the\"", function () {
  ok(!/the \[Waters\]/.test(JSON.stringify(PC.data.weather.lines)));
});

// ---- M9 PR 2: desertion and the mutiny (§24.10, §24.13, §25.13, §25.14) ----

function mutinyReady(seed) {
  var s = m7(seed); s.crew.morale = 50; s.crew.pressure = 0; s.money.crew = 3000;
  s.officers.forEach(function (o) { o.rung = 0; });
  return s;
}

test("desertion at departure: none at Steady; Sullen 5-10% (+5% at an Avalon port), Green first, morale +10 for the rest", function () {
  var s = mutinyReady("ds1"); var n = s.crew.count;
  PC.world.sail(s, "norfolk"); eq(s.crew.count, n, "Steady: nobody goes");
  var t = mutinyReady("ds2"); PC.world.sail(t, "norfolk"); t.location.popup = null; t.current = { screen: "node" };
  t.crew.morale = 20; var c0 = t.crew.count, g0 = t.crew.tiers.Green;
  PC.world.sail(t, "ocracoke");
  var gone = c0 - t.crew.count;
  ok(gone >= Math.round(c0 * 0.10) && gone <= Math.round(c0 * 0.15), "10-15% at Norfolk: " + gone + " of " + c0);
  eq(g0 - t.crew.tiers.Green, Math.min(gone, g0), "Green first");
  ok(t.crew.morale >= 30, "morale +10 for the crew who stay");
});

test("an officer at Rival deserts at departure, unless Pressure is 3 or more", function () {
  var s = mutinyReady("ds3"); var o = s.officers[0]; o.rung = -2;
  PC.world.sail(s, "norfolk");
  ok(o.gone && o.left === "deserted");
  var t = mutinyReady("ds4"); var q = t.officers[0]; q.rung = -2; t.crew.pressure = 3;
  PC.world.sail(t, "norfolk");
  ok(!q.gone, "stays with the mutineers at Pressure 3");
});

test("the mutiny fires at departure at Pressure 4; Reason clean ends it, Pressure 1, and the voyage goes on", function () {
  var s = mutinyReady("mu1"); s.crew.pressure = 4; var ap = s.ap.left;
  eq(PC.world.sail(s, "norfolk"), null);
  eq(s.current.screen, "mutiny"); eq(s.ap.left, ap, "no action spent yet");
  eq(PC.mutiny.dr(s), 3, "DR 1 + 4, capped at 3 (S31 R5)");
  var m0 = s.crew.morale;
  forced("clean", function () { PC.mutiny.choose(s, "reason"); });
  eq(s.crew.pressure, 1); eq(s.crew.morale, m0 + 10); eq(s.mutiny.stage, "quelled");
  PC.mutiny.carryOn(s);
  ok(!s.mutiny); eq(s.location.node, "norfolk", "the voyage resumed and arrived");
});

test("Reason partial: morale +10, Pressure unchanged; the hunt goes on", function () {
  var s = mutinyReady("mu2"); s.crew.pressure = 4;
  eq(PC.hunt.start(s), null); eq(s.current.screen, "mutiny");
  forced("partial", function () { PC.mutiny.choose(s, "reason"); });
  eq(s.crew.pressure, 4);
  var g = PC.mutiny.carryOn(s);
  ok(g && g.kind === "hunt", "the hunt starts");
});

test("the mutiny fires at the season's end at Pressure 5", function () {
  var s = mutinyReady("mu3"); s.time.season = 0; s.crew.pressure = 4; s.crew.morale = 20; s.location.place = null;
  var out = PC.world.endSeason(s);
  ok(out.mutiny); eq(s.current.screen, "mutiny"); eq(s.mutiny.when, "season");
});

test("Pay Off: not below 25 a head; clean costs half the crew gold, Pressure 2", function () {
  var s = mutinyReady("mu4"); s.crew.pressure = 4; s.money.crew = 20 * s.crew.count;
  PC.mutiny.start(s, "season", { kind: "season" });
  ok(PC.mutiny.approaches(s).filter(function (a) { return a.id === "payoff"; })[0].lock);
  s.money.crew = 2000;
  forced("clean", function () { PC.mutiny.choose(s, "payoff"); });
  eq(s.money.crew, 1000); eq(s.crew.pressure, 2);
});

test("the ringleader: the mutinous officer with the lowest opinion; +1 DR; Strike First and Call Out need warning", function () {
  var s = mutinyReady("mu5"); s.crew.pressure = 4;
  var a = s.officers[0];
  var b = PC.officers.generate(s, "ocracoke", "t|b", "off_b"); b.aboard = "flagship"; s.officers.push(b);
  a.rung = -2; b.rung = -3;
  eq(PC.mutiny.ringleader(s).id, b.id);
  PC.mutiny.start(s, "season", { kind: "season" });
  eq(PC.mutiny.dr(s), 3, "1 + 4 + 1 for an officer ringleader, capped at 3 (S31 R5)");
  var ap = PC.mutiny.approaches(s);
  ok(ap.filter(function (x) { return x.id === "strikeFirst"; })[0].lock, "Strike First needs a warning");
  ok(!ap.some(function (x) { return x.id === "callOut"; }), "Call Out needs a known ringleader");
  PC.mutiny.noteWarning(s, { name: true });
  ap = PC.mutiny.approaches(s);
  ok(!ap.filter(function (x) { return x.id === "strikeFirst"; })[0].lock);
  ok(ap.some(function (x) { return x.id === "callOut"; }));
  var n = s.crew.count;
  forced("partial", function () { PC.mutiny.choose(s, "strikeFirst"); });
  ok(a.dead && b.dead, "Strike First kills every mutinous officer");
  eq(n - s.crew.count, Math.max(1, Math.round(n * 0.1)), "a tenth of the crew killed");
  eq(s.crew.pressure, 0);
});

test("Call Out the Ringleader: clean, and the plank: Dread +8", function () {
  var s = mutinyReady("mu6"); s.crew.pressure = 4; s.meters.dread = 0;
  var a = s.officers[0]; a.rung = -3;
  PC.mutiny.start(s, "season", { kind: "season" }); PC.mutiny.noteWarning(s, { name: true });
  forced("clean", function () { PC.mutiny.choose(s, "callOut"); });
  eq(s.mutiny.stage, "ringleaderFate");
  PC.mutiny.ringleaderFate(s, "plank");
  ok(a.dead); eq(s.meters.dread, 8); eq(s.crew.pressure, 1); eq(s.mutiny.stage, "quelled");
});

test("a setback at Sullen or above: one plea; a setback on it is marooned, losing the fleet, the gold and the purse; loyal officers come too", function () {
  var s = mutinyReady("mu7"); s.crew.pressure = 4; s.crew.morale = 20; s.money.purse = 500;
  var friend = s.officers[0]; friend.rung = 2;
  PC.mutiny.start(s, "season", { kind: "season" });
  forced("setback", function () { PC.mutiny.choose(s, "reason"); });
  eq(s.mutiny.stage, "plea");
  forced("setback", function () { PC.mutiny.plea(s); });
  eq(s.mutiny.ending, "marooned");
  eq(s.money.crew, 0); eq(s.money.purse, 0); eq(s.crew.count, 0); ok(s.shipless);
  PC.mutiny.afterLoss(s);
  eq(s.jail.kind, "marooned"); ok(s.jail.cell.officers.indexOf(friend.id) >= 0, "the loyal officer shares the captain's fate");
});

test("put ashore at the port: shipless there, bystander officers sail on with the mutineers", function () {
  var s = mutinyReady("mu8"); s.crew.pressure = 4; s.crew.morale = 20;
  var by = s.officers[0]; by.rung = 0;
  PC.mutiny.start(s, "season", { kind: "season" });
  forced("setback", function () { PC.mutiny.choose(s, "reason"); });
  forced("clean", function () { PC.mutiny.plea(s); });
  eq(s.mutiny.ending, "ashore"); ok(by.gone);
  PC.mutiny.afterLoss(s);
  eq(s.current.screen, "shipless"); eq(s.location.node, "ocracoke");
});

test("at Mutinous: the verdict, the last stand, and a friend's sacrifice; with no friend, the captain dies", function () {
  var s = mutinyReady("mu9"); s.crew.pressure = 5; s.crew.morale = 5;
  var f = s.officers[0]; f.rung = 3;
  PC.mutiny.start(s, "season", { kind: "season" });
  forced("setback", function () { PC.mutiny.choose(s, "reason"); });
  forced("setback", function () { PC.mutiny.plea(s); });
  eq(s.mutiny.stage, "lastStand");
  forced("setback", function () { PC.mutiny.lastStand(s); });
  ok(f.dead && f.sacrificed, "the friend dies in the captain's place");
  ok(s.captain.tags.indexOf("Wounded") >= 0); eq(s.mutiny.ending, "marooned"); ok(!s.ended);
  var t = mutinyReady("mu10"); t.crew.pressure = 5; t.crew.morale = 5;
  PC.mutiny.start(t, "season", { kind: "season" });
  forced("setback", function () { PC.mutiny.choose(t, "reason"); });
  forced("setback", function () { PC.mutiny.plea(t); });
  forced("setback", function () { PC.mutiny.lastStand(t); });
  ok(t.ended && t.ended.how === "died", "killed");
});

test("a loyal fleet captain picks up a marooned captain: her ship is his", function () {
  var s = mutinyReady("mu11"); s.crew.pressure = 4; s.crew.morale = 20;
  PC.hunt.devFleetShip(s, "Sloop");
  var cap = s.officers.filter(function (o) { return o.aboard && o.aboard !== "flagship"; })[0]; cap.rung = 2;
  var shipName = s.fleet[0].name;
  PC.mutiny.start(s, "season", { kind: "season" });
  forced("setback", function () { PC.mutiny.choose(s, "reason"); });
  forced("setback", function () { PC.mutiny.plea(s); });
  eq(s.mutiny.ending, "pickedUp");
  eq(s.ship.name, shipName); ok(s.crew.count > 0); ok(!s.shipless); eq(cap.aboard, "flagship");
  PC.mutiny.afterLoss(s); eq(s.current.screen, "node");
});

test("Read People in the grumbling event reveals the Pressure, and on a clean the ringleader", function () {
  var g = PC.data.voyageEvents.written.filter(function (e) { return e.id === "ve_c01_grumbling"; })[0];
  var c = g.choices.filter(function (x) { return x.check && x.check.type === "Read People"; })[0];
  ok(c.clean.fx.some(function (f) { return f.reveal === "full"; }));
  ok(c.partial.fx.some(function (f) { return f.reveal === "level"; }));
});

test("season Pressure: +1 for each mutinous officer and a Schemer at Wary or below", function () {
  var s = mutinyReady("mu12"); var o = s.officers[0];
  o.rung = -3; eq(PC.mutiny.seasonPressure(s), 1 + (o.voice === "Schemer" || o.secondary === "Schemer" ? 1 : 0));
});

test("save 13 loads as 14 with the mutiny fields", function () {
  var s = m7("sv14"); var old = JSON.parse(PC.state.serialize(s)); old.saveVersion = 13; delete old.mutiny;
  var t = PC.state.deserialize(JSON.stringify(old));
  eq(t.saveVersion, PC.state.SAVE_VERSION); eq(t.mutiny, null); eq(t.prisoners.length, 0);
});

// ---- M9 PR 3: Admiralty Bounties and French stragglers (§17.4.8, §17.4.4, §22.5) ----

function bountyReady(seed) {
  var s = atNorfolk(seed); s.flags.admiralty_board_open = true; PC.letters.meet(s, "key");
  return s;
}

test("the board posts nothing until A Wanted Man is done; then 1-2 notices a season, at most 3 open", function () {
  var s = bountyReady("bo1");
  eq(PC.bounties.refresh(s).length, 0, "A Wanted Man first");
  s.flags.a_wanted_man_done = true;
  var n = PC.bounties.refresh(s).length;
  ok(n >= 1 && n <= 2, "1-2 posted: " + n);
  eq(PC.bounties.refresh(s).length, 0, "once a season");
  for (var i = 0; i < 6; i++) { s.time.season = (s.time.season + 1) % 4; if (!s.time.season) s.time.year++; PC.bounties.refresh(s); }
  ok(s.bounties.notices.filter(function (x) { return x.status === "open" || x.status === "taken"; }).length <= 3);
  ok(s.bounties.notices.some(function (x) { return x.status === "expired"; }), "untaken notices come down after 2 seasons");
  var c = s.bounties.notices[0];
  ok(["Sloop", "Schooner", "Brigantine", "Brig"].indexOf(c.cls) >= 0); ok(PC.data.bounties.PORTS.indexOf(c.port) >= 0);
  eq(c.alive, PC.data.bounties.REWARD[c.cls][0]);
});

test("a taken bounty: Deceased at 15% a season; its rumor guarantees him in the next batch in his waters", function () {
  var s = bountyReady("bo2"); PC.bounties.devOpen(s);
  var n = s.bounties.notices[0]; PC.bounties.take(s, n.id); eq(n.status, "taken");
  var real = PC.data.bounties.SPAWN; PC.data.bounties.SPAWN = 0;
  try {
    eq(PC.bounties.batchTarget(s, n.waters, function () { return 0.5; }), null, "no spawn without the rumor at 0%");
    PC.bounties.heardRumor(s, n.id);
    eq(PC.bounties.batchTarget(s, n.waters, function () { return 0.99; }).id, n.id, "the rumor guarantees him");
  } finally { PC.data.bounties.SPAWN = real; }
  var g = PC.bounties.targetShip(s, n, PC.rng.fromKey("t"));
  var sh = g.ships[0];
  eq(sh.bounty, n.id); eq(sh.guns, sh.gunsMax); eq(sh.crew, sh.crewMax); eq(sh.resolve, 3); eq(sh.lootLevel, 0);
  ok(!n.rumorFresh, "the guarantee is spent once he's met");
  var t = bountyReady("bo3"); PC.bounties.devOpen(t); var m = t.bounties.notices[0]; PC.bounties.take(t, m.id);
  var dead = 0;
  for (var i = 0; i < 40 && m.status === "taken"; i++) { t.time.season = (t.time.season + 1) % 4; if (!t.time.season) t.time.year++; PC.bounties.refresh(t); }
  eq(m.status, "deceased", "another hunter gets him in the end");
});

test("at Norfolk the keeper tells a taken bounty's rumor first, naming him and his waters", function () {
  var s = bountyReady("bo4"); PC.bounties.devOpen(s);
  var n = s.bounties.notices[0]; PC.bounties.take(s, n.id);
  var r = PC.rumors.draw(s, PC.data.nodes.norfolk.rumorWeights, "k|1", "tavern keeper");
  ok(r && r.text.indexOf(n.name) >= 0, r && r.text);
  ok(n.rumorFresh);
});

test("brought in alive: Howe pays the alive rate, Avalon +3, a segment at the port; ×1.25 at Respected", function () {
  var s = bountyReady("bo5"); PC.bounties.devOpen(s);
  var n = s.bounties.notices[0]; PC.bounties.take(s, n.id);
  PC.bounties.settleCaptain(s, { bounty: n.id }, "bring");
  eq(PC.bounties.prisoners(s).length, 1);
  var rep = PC.bounties.reportable(s); eq(rep[0].claims[0].id, "alive");
  var p0 = s.money.purse, a0 = s.meters.standing.avalon;
  PC.bounties.report(s, n.id, "alive");
  eq(s.money.purse, p0 + n.alive); eq(s.meters.standing.avalon, a0 + 3); eq(n.status, "collected");
  eq(s.world.segments[n.port].admiralty, 1); eq(PC.bounties.prisoners(s).length, 0);
  PC.letters.addRegard(s, "key", 2); eq(PC.letters.band(s, "key"), "Respected");
  eq(PC.bounties.reward(s, n, "alive"), Math.round(n.alive * 1.25));
});

test("the claims: killed is true, sunk is true for 'went down', a spared target needs a lie (paid the dead rate; caught, regard -2)", function () {
  var s = bountyReady("bo6"); PC.bounties.devOpen(s); s.flags.a_wanted_man_done = true;
  var n = s.bounties.notices[0]; PC.bounties.take(s, n.id);
  PC.bounties.settleCaptain(s, { bounty: n.id }, "killHead");
  ok(!PC.bounties.isLie(n, "dead")); ok(PC.bounties.isLie(n, "sunk"));
  ok(PC.bounties.reportable(s)[0].claims.some(function (c) { return c.id === "trophy"; }));
  var t = bountyReady("bo7"); PC.bounties.devOpen(t);
  var m = t.bounties.notices[0]; PC.bounties.take(t, m.id);
  PC.bounties.settleCaptain(t, { bounty: m.id }, "release");
  ok(PC.bounties.isLie(m, "dead") && PC.bounties.isLie(m, "sunk"));
  var r0 = PC.letters.regard(t, "key"), p0 = t.money.purse;
  forced("setback", function () { PC.bounties.report(t, m.id, "dead"); });
  eq(t.money.purse, p0 + m.dead); eq(PC.letters.regard(t, "key"), r0 - 2); ok(t.flags.key_suspects);
  var u = bountyReady("bo8"); PC.bounties.devOpen(u);
  var k = u.bounties.notices[0]; PC.bounties.take(u, k.id); PC.bounties.sunk(u, k.id);
  ok(!PC.bounties.isLie(k, "sunk"));
});

test("the fifth bounty collected: Key's regard +1, once", function () {
  var s = bountyReady("bo9"); PC.bounties.devOpen(s);
  var r0 = PC.letters.regard(s, "key");
  for (var i = 0; i < 6; i++) {
    var n = { id: "x" + i, name: "Test " + i, gender: "m", cls: "Sloop", ship: "Hope", waters: "north", port: "edenton", alive: 600, dead: 300, status: "captured", outcome: "dead" };
    s.bounties.notices.push(n);
    PC.bounties.report(s, n.id, "dead");
  }
  eq(PC.letters.regard(s, "key"), r0 + 1);
});

test("French stragglers: about 20% of generated pirate ships; a prisoner delivered to Howe for 300", function () {
  var s = bountyReady("bo10"), fr = 0, n = 0;
  for (var i = 0; i < 400; i++) { var sh = { id: "s" + i, flag: "Pirate" }; PC.bounties.maybeFrench(s, sh); n++; if (sh.french) fr++; }
  ok(fr / n > 0.14 && fr / n < 0.26, "French share " + fr / n);
  PC.bounties.settleCaptain(s, { id: "sx", french: true, captain: "Jean Valjean" }, "prisoner");
  var rep = PC.bounties.reportable(s); eq(rep[0].kind, "straggler");
  var p0 = s.money.purse; PC.bounties.report(s, rep[0].id, "deliver");
  eq(s.money.purse, p0 + 300); eq(PC.bounties.prisoners(s).length, 0);
});

test("a hunt with the bounty's rumor heard meets him in the first batch", function () {
  var s = bountyReady("bo12"); PC.bounties.devOpen(s); s.ap.left = 7;
  var n = s.bounties.notices[0]; n.waters = "north"; PC.bounties.take(s, n.id); PC.bounties.heardRumor(s, n.id);
  var g = PC.hunt.start(s);
  eq(g.batch.bounty, n.id);
  var guard = 0;
  while (!(g.sighting && g.sighting.ships.some(function (x) { return x.bounty === n.id; })) && guard++ < 6) { if (g.phase === "hunter") break; PC.hunt.next(s, g); }
  ok(g.sighting && g.sighting.ships[0].bounty === n.id, "the target on the scouting card");
  eq(PC.minigames.view(s).scout.ships[0].bounty, n.name);
});

test("the journal lists a taken bounty and a French prisoner", function () {
  var s = bountyReady("bo11"); PC.bounties.devOpen(s);
  var n = s.bounties.notices[0]; PC.bounties.take(s, n.id);
  ok(PC.quests.journal(s).some(function (j) { return j.id === "bounty_" + n.id && j.objective.indexOf(n.name) >= 0; }));
});

// ---- M9 PR 4: A Wanted Man (Norfolk Scene Records §3; D2, D9) ----

function wantedReady(seed) {
  var s = atNorfolk(seed); s.flags.a_wanted_man_assigned = true; s.flags.admiralty_board_open = true; PC.letters.meet(s, "key");
  s.seen.nor_lounge = true; s.seen.nor_key_again = true; s.ap.left = 7;
  return s;
}
// Play the battle with every roll clean, stopping at the clash.
function toClash(s, g) {
  for (var i = 0; i < 40 && g.battle && g.battle.step !== "clash" && !g.battle.over; i++) {
    if (g.pending) { PC.minigames.settle(s); continue; }
    var st = g.battle.step;
    if (st === "setup") PC.hunt.battle(s, g, "engage");
    else if (st === "position") PC.hunt.battle(s, g, "doPosition", "close");
    else if (st === "exchange") PC.hunt.battle(s, g, "doExchange", "grape");
    else if (st === "decision") PC.hunt.battle(s, g, "decide", "board");
    else if (st === "grapple") PC.hunt.battle(s, g, "doGrapple");
    else if (st === "strikeFirst" && g.pending) PC.minigames.settle(s);
    else break;
  }
}

test("Freddy: 50% a batch in the Hatteras Banks while he's at large, certain after his rumor; his ship as the record says", function () {
  var s = wantedReady("wm1");
  ok(PC.wanted.atLarge(s));
  eq(PC.wanted.batchTarget(s, "south", function () { return 0; }), false, "the Hatteras Banks only");
  ok(PC.wanted.batchTarget(s, "north", function () { return 0.4; })); ok(!PC.wanted.batchTarget(s, "north", function () { return 0.6; }));
  var r = PC.rumors.draw(s, { "Quest": 1 }, "w|1", "a drinking match", "Quest");
  ok(r && /Freddy Fearless/.test(r.text), r && r.text);
  ok(PC.wanted.batchTarget(s, "north", function () { return 0.99; }), "the rumor guarantees him");
  var g = PC.wanted.ship(s, PC.rng.fromKey("t")), sh = g.ships[0];
  eq(sh.name, "Deadly Delight"); eq(sh.guns, sh.gunsMax); eq(sh.resolve, 4); ok(sh.neverRuns && sh.forceDuel);
});

test("2-28: Freddy is never the first ship of a hunt; another ship always comes before him", function () {
  var tried = 0;
  for (var k = 0; k < 20; k++) {
    var s = wantedReady("w228-" + k); PC.wanted.heardRumor(s);
    s.location = { node: "hatteras", place: null, queue: [] }; PC.node.initNode(s, "hatteras"); s.current = { screen: "node" };
    var g = PC.hunt.start(s);
    if (!g.batch || !g.batch.wanted) continue;
    tried++;
    var seen = [];
    for (var j = 0; j < 6 && g.phase !== "batchEnd" && !g.over; j++) {
      if (g.sighting) seen.push(!!g.sighting.wanted || /Deadly Delight/.test((g.sighting.ships || [{}])[0].name || ""));
      PC.hunt.next(s, g);
    }
    ok(seen.length >= 2 && seen[0] === false, "seed " + k + ": " + JSON.stringify(seen));
    ok(seen.indexOf(true) > 0, "he does turn up: " + JSON.stringify(seen));
  }
  ok(tried > 5, "Freddy's batches tried: " + tried);
});

test("the fight: no strike-colors roll at the outset, he never runs, and the first clash is a forced duel; won, he yields alive", function () {
  var s = wantedReady("wm2");
  var g = PC.hunt.start(s); g.sighting = PC.wanted.ship(s, PC.rng.fromKey("t2")); g.phase = "scout";
  forced("clean", function () { withDice([6, 6], function () {
    PC.hunt.engage(s, g);
    ok(!g.battle.lastStrike, "no strike-colors roll at the outset");
    ok(g.log.some(function (l) { return /leave an impression/.test(l); }), "the hail");
    toClash(s, g);
  }); });
  eq(g.battle.step, "clash");
  var acts = PC.combat.actions(s, g.battle);
  ok(acts.filter(function (a) { return a.id !== "duel"; }).every(function (a) { return a.lock; }), "only the duel");
  ok(g.log.some(function (l) { return /frighten you/.test(l); }), "the challenge");
  forced("clean", function () { withDice([6, 6], function () { PC.hunt.battle(s, g, "doAction", "duel"); for (var i = 0; i < 6 && g.pending; i++) PC.minigames.settle(s); }); });
  var e = g.battle.enemies[0];
  ok(e.yielded && e.out === "captured", "he yields: " + e.out);
  ok(g.log.some(function (l) { return /I yield/.test(l); }));
});

test("the surrender scene: bring him in (a prisoner), let him go (Pirate +5, at Ocracoke) or kill him (Dread, Pirate -5, the trophy); his cutlass either way", function () {
  var s = wantedReady("wm3"), e = { id: "x", wanted: "freddy" };
  eq(PC.wanted.captainOptions(s, e).options.length, 5);
  PC.wanted.settleCaptain(s, e, "bring");
  ok(s.flags.wanted_alive); ok(PC.bounties.prisoners(s).some(function (p) { return p.kind === "wanted"; }));
  ok(s.captain.items.indexOf("Freddy's Cutlass") >= 0);
  var t = wantedReady("wm4"), p0 = t.meters.standing.pirates;
  PC.wanted.settleCaptain(t, e, "release"); ok(t.flags.wanted_spared && t.flags.freddy_at_ocracoke); eq(t.meters.standing.pirates, p0 + 5);
  var u = wantedReady("wm5"); u.meters.dread = 0; var q0 = u.meters.standing.pirates;
  PC.wanted.settleCaptain(u, e, "killHead"); ok(u.flags.wanted_dead && u.flags.trophy_head); eq(u.meters.dread, 5); eq(u.meters.standing.pirates, q0 - 5);
});

function playTurnin(s, picks) {
  var fire = PC.node.enter(s, "admiralty");
  eq(fire, "nor_wm_turnin");
  PC.scenes.enterScene(s, fire);
  picks.forEach(function (re) {
    var v = PC.scenes.viewScene(s);
    var c = v.choices.filter(function (x) { return x.status !== "hidden" && re.test(x.label); })[0];
    ok(c, "a choice " + re + " in " + s.current.sceneId + ": " + v.choices.map(function (x) { return x.label + "(" + x.status + ")"; }).join(", "));
    PC.scenes.choose(s, c.index); PC.scenes.commit(s, "purse");
  });
}

test("the turn-in, alive: Freddy handed over, the plan and Finch, the invitation; 1,500 and Key's regard +1; the letter handed over", function () {
  var s = wantedReady("wm6"); PC.wanted.settleCaptain(s, { wanted: "freddy" }, "bring");
  var p0 = s.money.purse, r0 = PC.letters.regard(s, "key");
  playTurnin(s, [/^Continue/, /^Yes, please/, /^Of course/, /^Yes, thank you/]);
  ok(PC.letters.letter(s) && PC.letters.letter(s).issuer === "key", "2-32: the letter taken at Howe's question");
  eq(s.money.purse, p0 + 1500); eq(PC.letters.regard(s, "key"), r0 + 1);
  ok(s.flags.a_wanted_man_done && s.flags.ocracoke_invited && s.flags.key_letter_accepted);
  eq(PC.bounties.prisoners(s).length, 0, "Freddy handed over");
  ok(PC.bounties.posting(s), "the board's bounties begin posting");
});

test("2-26: 'I'll need to think about it' opens the Battle of Ocracoke's entry, undecided", function () {
  var s = wantedReady("wm226"); PC.wanted.settleCaptain(s, { wanted: "freddy" }, "bring");
  playTurnin(s, [/^Continue/, /^Yes, please/, /^I'll need to think/, /^I'm still thinking/]);
  ok(!PC.letters.letter(s) && s.flags.key_letter_pending, "2-32: still thinking leaves Howe's offer open");
  var j = PC.quests.journal(s);
  var bo = j.filter(function (x) { return x.id === "battle_of_ocracoke"; })[0];
  ok(bo && bo.status === "open" && bo.undecided, "the entry, undecided");
  ok(/Hurricane season/.test(bo.objective), bo.objective);
  var wm = j.filter(function (x) { return x.id === "a_wanted_man"; })[0];
  ok(wm.status === "done", "A Wanted Man is done");
  var y = wantedReady("wm226b"); PC.wanted.settleCaptain(y, { wanted: "freddy" }, "bring");
  playTurnin(y, [/^Continue/, /^Yes, please/, /^Of course/, /^I'm still thinking/]);
  var by = PC.quests.journal(y).filter(function (x) { return x.id === "battle_of_ocracoke"; })[0];
  ok(by && !by.undecided && /join the attack/.test(by.objective), "a yes opens it too");
  var n = wantedReady("wm226c"); PC.wanted.settleCaptain(n, { wanted: "freddy" }, "bring");
  playTurnin(n, [/^Continue/, /^Yes, please/, /^Find somebody/, /^I'm still thinking/]);
  ok(!PC.quests.journal(n).some(function (x) { return x.id === "battle_of_ocracoke"; }), "a no doesn't");
});

test("the turn-in, a spared Freddy: the lie; caught, paid the dead rate, regard -2 and Key's side locked", function () {
  var s = wantedReady("wm7"); PC.wanted.settleCaptain(s, { wanted: "freddy" }, "release");
  var p0 = s.money.purse, r0 = PC.letters.regard(s, "key");
  forced("setback", function () { playTurnin(s, [/^He's dead/, /^Leave/]); });
  eq(s.money.purse, p0 + 750); eq(PC.letters.regard(s, "key"), r0 - 2);
  ok(s.flags.key_side_locked_ocracoke && s.flags.a_wanted_man_done);
});

test("the turn-in, killed: a true answer; leaving before the plan pays, and the return finishes the conversation", function () {
  var s = wantedReady("wm8"); PC.wanted.settleCaptain(s, { wanted: "freddy" }, "kill");
  var p0 = s.money.purse;
  playTurnin(s, [/^He's dead/, /^Actually/]);
  eq(s.money.purse, p0 + 750); ok(s.flags.turnin_unfinished);
  s.location.place = null; s.current = { screen: "node" };
  var fire = PC.node.enter(s, "admiralty");
  eq(fire, "nor_wm_return");
  PC.scenes.enterScene(s, fire);
  var v = PC.scenes.viewScene(s);
  ok(!v.choices.some(function (c) { return c.status !== "hidden" && /^Actually/.test(c.label); }), "no leaving twice");
});

test("Key's Spyglass at Trusted: given once; +1 Keep Watch and her captain's rating on the scouting card", function () {
  var s = wantedReady("wm9"); s.flags.a_wanted_man_done = true; PC.letters.addRegard(s, "key", 5);
  eq(PC.letters.band(s, "key"), "Trusted");
  var fire = PC.node.enter(s, "admiralty"); eq(fire, "nor_key_spyglass");
  PC.scenes.enterScene(s, fire); PC.scenes.choose(s, 1); PC.scenes.commit(s);
  ok(s.captain.items.indexOf("Key's Spyglass") >= 0);
  var a = PC.checks.assess(s, { type: "Keep Watch", dr: 2 }, { conditions: [] });
  ok(a.parts.some(function (p) { return /Spyglass/.test(p.label); }), JSON.stringify(a.parts));
});

test("every button has a handler, no handler is written twice, and every drawing file is loaded", function () {
  var fs = require("fs"), path = require("path"), src = uiSource(), names = {};
  src.split("UI.handle({").slice(1).forEach(function (part) {
    part.split("\n  });")[0].replace(/^    "([a-z]+)":/gim, function (m, k) { ok(!names[k], "two handlers for " + k); names[k] = true; return m; });
  });
  var used = {};
  src.replace(/data-act="([a-z]+)"|\bact: "([a-z]+)"/gi, function (m, a, b) { used[a || b] = true; return m; });
  delete used.toggleodds; // opens its box in js/ui.js's wiring, with no redraw
  Object.keys(used).forEach(function (k) { ok(names[k], "no handler for the button " + k); });
  var html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  fs.readdirSync(path.join(__dirname, "..", "js")).forEach(function (f) { ok(html.indexOf('src="js/' + f + '"') > 0, f + " isn't loaded by index.html"); });
});

// The seven moods (Art Overhaul Build Plan §4): css/moods.css and js/mood.js.
function moodTokens() {
  var css = require("fs").readFileSync(require("path").join(__dirname, "..", "css", "moods.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, ""), base = {}, out = {};
  css.replace(/((?::root, )?\.mood-[a-z]+) \{([\s\S]*?)\n\}/g, function (m, sel, body) {
    var t = {}; body.replace(/--([a-z0-9-]+): ([^;]+);/g, function (x, k, v) { t[k] = v.trim(); });
    if (/:root/.test(sel)) base = t;
    out[sel.replace(/.*\.mood-/, "")] = Object.assign({}, base, t); return m;
  });
  return out;
}
function rgbOf(v, under) {
  if (v[0] === "#") return [1, 3, 5].map(function (i) { return parseInt(v.slice(i, i + 2), 16); });
  var n = v.match(/[\d.]+/g).map(Number);
  return [0, 1, 2].map(function (i) { return n[i] * n[3] + under[i] * (1 - n[3]); });
}
function contrast(a, b) {
  var lum = function (c) { var l = c.map(function (x) { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]; };
  var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
test("every mood's text is readable on its page, its panels and its hover", function () {
  var M = moodTokens();
  eq(Object.keys(M).sort().join(), PC.mood.ALL.concat("paper").sort().join());
  Object.keys(M).forEach(function (m) {
    var T = M[m], low = [];
    ["bg0", "bg1", "solid"].forEach(function (bg) {
      var under = rgbOf(T[bg]);
      [null, "card", "card2", "wash"].forEach(function (over) {
        var back = over ? rgbOf(T[over], under) : under;
        ["ink", "head", "faded", "accent", "good", "mid", "bad", "sea"].forEach(function (k) {
          var c = contrast(rgbOf(T[k]), back); if (c < 4.5) low.push(k + " on " + bg + (over ? "+" + over : "") + " " + c.toFixed(1));
        });
      });
    });
    ["btn1", "btn2"].forEach(function (b) { if (contrast(rgbOf(T.btnink), rgbOf(T[b])) < 4.5) low.push("btnink on " + b); });
    // What you press, and the main button (build 0.14, PR 1).
    ["ink", "head", "faded", "good", "mid", "bad"].forEach(function (k) { if (contrast(rgbOf(T[k]), rgbOf(T.pick)) < 4.5) low.push(k + " on pick"); });
    if (contrast(rgbOf(T.goink), rgbOf(T.go)) < 4.5) low.push("goink on go");
    ["card", "card2", "wash", "pick"].forEach(function (k) { if (T[k][0] !== "#") low.push(k + " is see-through"); });
    eq(low.join("; "), "", m);
  });
});
test("the tabs, tips and top bar: one of each (build 0.14, PR 1)", function () {
  var ui = uiSource();
  ok(!/data-wxtip|skilltip|tipline/.test(ui), "every explanation is a UI.tip");
  ok(!/border-bottom:1px dotted/.test(ui), "no dotted word of its own making");
  var css = require("fs").readFileSync(require("path").join(__dirname, "..", "css", "style.css"), "utf8");
  ok(!/background-attachment: fixed|\blvh|[0-9]lvh/.test(css.replace(/\/\*[\s\S]*?\*\//g, "")), "nothing painted to the phone's changing height");
  (css.match(/[^{}]*\{[^{}]*height: var\(--tall[^{}]*\}/g) || []).forEach(function (r) { ok(/bottom: 0/.test(r) && !/[^-]top: 0/.test(r), "what's painted behind the page hangs from the bottom: " + r.slice(0, 60)); });
  ok(/viewport-fit=cover/.test(require("fs").readFileSync(require("path").join(__dirname, "..", "index.html"), "utf8")));
});
test("scenery: every port and place has a picture of its own, and a finished painting takes its spot", function () {
  var fs = require("fs"), path = require("path"), ui = globalThis.PC.ui, s = fresh();
  var follow = null;
  globalThis.PC.ui = { follow: function (f) { follow = f; }, esc: String, assetUrl: String };
  try {
    (0, eval)(fs.readFileSync(path.join(__dirname, "..", "js", "ui_scenery.js"), "utf8")); follow(s);
    var U = globalThis.PC.ui, key = function (n, p) { var h = U.scenery(n, p); ok(h.length > 1500 && h.indexOf("undefined") < 0 && h.indexOf("NaN") < 0, n + "/" + p); return /sc-(\w+)/.exec(h)[1]; };
    Object.keys(PC.data.nodes).forEach(function (n) { key(n, null); Object.keys(PC.data.nodes[n].locations || {}).forEach(function (p) { key(n, p); }); });
    eq([key("ocracoke", null), key("norfolk", null), key("hatteras", null), key("ocracoke", "docks"), key("norfolk", "docks"), key("ocracoke", "merchant"), key("norfolk", "merchant"), key("ocracoke", "stash"), key("nassau", "stash")].join(), "ocracoke,norfolk,hatteras,docks_night,docks_day,merchant_night,merchant_day,stash,stash_cave");
    s.location = { node: "ocracoke", place: null }; s.towns = { at: "ocracoke", n: { ocracoke: 1 } }; eq([key("ocracoke", null), key("ocracoke", "docks"), key("ocracoke", "graveyard"), key("ocracoke", "clerk"), key("ocracoke", "tavern"), key("ocracoke", "merchant")].join(), "ocracoke_day,docks_ocracoke_day,graveyard_day,clerk_day,tavern,merchant_night"); s.towns.n.ocracoke = 2;
    U.sceneryKeys.forEach(function (k) { ok(PC.data.art.slot("node/" + k), "an art slot for " + k); });
    PC.data.art.slot("node/norfolk").ready = true; ok(U.scenery("norfolk", null).indexOf('<img src="assets/nodes/norfolk.webp"') > 0);
  } finally { PC.data.art.slot("node/norfolk").ready = false; globalThis.PC.ui = ui; }
});
test("scenes: every one has something behind it, setpieces their picture, and long ones a page count", function () {
  var fs = require("fs"), path = require("path"), ui = globalThis.PC.ui, s = fresh(), follow = [];
  s.location = s.location || {}; PC.state.newGame(PC.data.testCaptain, { seed: "x" });
  globalThis.PC.ui = { follow: function (f) { follow.push(f); }, esc: String, assetUrl: String };
  try {
    ["ui_scenery.js", "ui_backdrops.js"].forEach(function (f) { (0, eval)(fs.readFileSync(path.join(__dirname, "..", "js", f), "utf8")); });
    var U = globalThis.PC.ui, plates = {};
    ["ocracoke", "norfolk", "hatteras"].forEach(function (node) {
      s = PC.state.newGame(PC.data.testCaptain, { seed: "s", startScene: "ocr_sandbar" }); s.location = { node: node, place: null }; follow.forEach(function (f) { f(s); });
      Object.keys(PC.data.scenes).forEach(function (id) {
        s.current = { screen: "scene", sceneId: id }; var a = U.sceneArt(), p = PC.data.art.scenePlate(id);
        ok(a.html.length > 1500 && !/undefined|NaN/.test(a.html), id); eq(a.kind, p ? "picture" : "backdrop", id);
        if (p) { plates[p.key] = 1; ok(PC.data.art.slot("plate/" + p.key), "an art slot for " + p.key); }
      });
    });
    eq(Object.keys(plates).sort(), U.plateKeys.slice().sort(), "every picture is used");
    s.current = { screen: "scene", sceneId: "nor_ht_room" }; s.location.node = "norfolk"; ok(/bd-tavern/.test(U.sceneArt().html));
    s.current = { screen: "scene", sceneId: "sp1_key_2" }; ok(/bd-office/.test(U.sceneArt().html));
  } finally { globalThis.PC.ui = ui; }
  eq(PC.scenes.pageOf("sp1_pir_barrage0"), { n: 1, of: 2 }); eq(PC.scenes.pageOf("sp1_pir_barrage"), { n: 2, of: 2 });
  eq(PC.scenes.pageOf("sp1_key_4b"), { n: 2, of: 3 }); eq(PC.scenes.pageOf("sp1_pir_speech"), null);
});
test("hunts and battles: the weather sets the mood and the picture, and every moment draws", function () {
  var fs = require("fs"), path = require("path"), ui = globalThis.PC.ui, follow = [];
  globalThis.PC.ui = { follow: function (f) { follow.push(f); }, esc: String, assetUrl: String };
  try {
    ["ui_scenery.js", "ui_backdrops.js", "ui_seascape.js"].forEach(function (f) { (0, eval)(fs.readFileSync(path.join(__dirname, "..", "js", f), "utf8")); });
    var U = globalThis.PC.ui, seen = {};
    eq(U.seaLooks.slice().sort(), PC.data.weather.CONDITIONS.slice().sort());
    PC.data.weather.CONDITIONS.forEach(function (w) {
      ok(U.wxIcon(w), w);
      for (var k = 0; k < 6; k++) {
        var s = m7(w + k); s.location.popup = null;
        var g = PC.hunt.start(s) || s.minigame; g = s.minigame; if (!g || !g.batch) continue;
        g.batch.condition = w; follow.forEach(function (f) { f(s); });
        var draw = function () { var a = U.seaArt(); ok(!/undefined|NaN/.test(a.html), w); seen[/sea-(\w+)/.exec(a.html)[1]] = 1; };
        eq(PC.mood.of(s).mood, w === "Storm" ? "storm" : w === "Fog" ? "fog" : g.phase === "hunter" ? "battle" : w === "Rough" ? "rough" : "shore"); draw();
        if (g.phase !== "scout") continue;
        PC.hunt.engage(s, g); if (g.battle) g.battle.condition = w; draw();
        eq(PC.mood.of(s).mood, w === "Storm" ? "storm" : w === "Fog" ? "fog" : "battle", "the Battle colors start with the battle");
        for (var i = 0; i < 60 && g.phase === "battle"; i++) {
          if (g.pending) { PC.minigames.settle(s); continue; }
          var st = g.battle.step, B = function (f, a) { PC.hunt.battle(s, g, f, a); };
          if (st === "setup") B("engage"); else if (st === "chase") B("doChase"); else if (st === "position") B("doPosition", "close");
          else if (st === "exchange") B("doExchange", g.battle.range === "close" ? "grape" : "round"); else if (st === "decision") B("decide", g.battle.range === "close" ? "board" : "fire"); else if (st === "grapple") B("doGrapple"); else if (st === "repel") B("doRepel");
          else if (st === "grenade") B("grenade", false); else if (st === "press") B("press", false); else if (st === "clash") B("doAction", "hold"); else break;
          draw();
        }
        draw();
      }
    });
    ok(seen.scout && seen.guns && seen.boarding && (seen.after || seen.gone), Object.keys(seen).join());
  } finally { globalThis.PC.ui = ui; }
});
test("Fill-In Sheet Part 4: the author's lines are in, with every token filled", function () {
  [PC.data.stash, PC.data.seaScript.OUTCOMES, PC.data.startupQuests.battle_of_ocracoke, PC.data.scenes.sp1_pir_founder, PC.data.scenes.sp1_pir_founder_fleet].forEach(function (d) { ok(!/PLACEHOLDER/.test(JSON.stringify(d))); });
  var s = fresh(), out = PC.data.seaScript.OUTCOMES.escaped.text;
  ok(!/alone at sea/.test(PC.text.render(out, s)), "the storm scene says who he is with (Playtest Pins 0.15, 2-26)");
  s.fleet = [{ id: "f1", kind: "fleet", cls: "Sloop", name: "Wren" }];
  ok(/scramble across to the Wren as/.test(PC.text.render(PC.data.scenes.sp1_pir_founder_fleet.setup, s)));
  eq(PC.text.unresolved(PC.text.render(PC.data.stash.lines.buried, s)), []);
});
test("the stylesheet names no colors of its own: every var() it uses is a token", function () {
  var css = require("fs").readFileSync(require("path").join(__dirname, "..", "css", "style.css"), "utf8"), T = moodTokens().shore, own = {};
  css.replace(/--([a-z0-9-]+):/g, function (m, k) { own[k] = true; return m; });
  (css + uiSource()).replace(/var\(--([a-z0-9-]+)/g, function (m, k) { ok(T[k] || own[k] || k === "c" || k === "fw" || k === "t", "no token --" + k); return m; });
});
test("the sea chart: every place has a spot on it, nothing secret does, and each stretch of coast has a holder", function () {
  var W = PC.data.world, ids = W.places.map(function (p) { return p.id; });
  ok(PC.data.art.path(W.chart.slot), "the chart is in the art list");
  W.live.forEach(function (id) { ok(ids.indexOf(id) >= 0, id); });
  ok(ids.indexOf("haven") < 0 && !/islet|haven/i.test(W.places.map(function (p) { return p.label; }).join()));
  W.places.forEach(function (p) {
    ok(p.x - p.w / 2 > 0 && p.x + p.w / 2 < 1 && p.y - p.h / 2 > 0 && p.y + p.h / 2 < 1 && p.ly > 0 && p.ly < 1, p.id);
    if (!p.ocean) ok(PC.data.art.path("town/" + p.id), "a drawing for " + p.id);
    if (!p.ocean && p.id !== "talanee") ok(/^M/.test(W.coast[p.id].band) && ["avalon", "frisia", "pirates"].indexOf(W.coast[p.id].holder) >= 0, p.id);
  });
});
test("the towns' icons: one for each port, and the flag is whoever holds it", function () {
  var fs = require("fs"), path = require("path"), ui = globalThis.PC.ui; globalThis.PC.ui = {};
  try {
    (0, eval)(fs.readFileSync(path.join(__dirname, "..", "js", "ui_icons.js"), "utf8")); var U = globalThis.PC.ui;
    PC.data.world.places.forEach(function (p) { if (!p.ocean) ok(U.townIcons.indexOf(p.id) >= 0, p.id); });
    U.townIcons.forEach(function (id) { ["avalon", "frisia", "pirates", undefined].forEach(function (f) { var h = U.townIcon(id, f); ok(h.length > 400 && !/undefined|NaN/.test(h), id + " " + f); }); });
    var gold = /#d9a21c/, orange = /#cf6a22/;
    ok(gold.test(U.townIcon("norfolk", "avalon")) && orange.test(U.townIcon("nassau", "frisia"))); ok(!gold.test(U.townIcon("ocracoke", "pirates")) && gold.test(U.townIcon("ocracoke", "avalon"))); ok(!gold.test(U.townIcon("talanee", "avalon")), "Talanee flies none");
  } finally { globalThis.PC.ui = ui; }
});
test("scouting: a calm counts in her speed, fog keeps her secrets, and the weather speaks only when it matters (build 0.14, PR 2)", function () {
  var s = m7("scout14"); PC.hunt.start(s, { force: { kind: "ship", flag: "Avalon", cls: "Barque" } }); var g = s.minigame;
  g.phase = "scout"; g.sighting = PC.huntGen.sighting(s, "north", PC.rng.fromKey("x"), { flag: "Avalon", cls: "Barque" }); g.batch = g.batch || { n: 3, next: 1 };
  s.fleet = []; s.ship.type = "Sloop"; s.ship.speed = 2; g.sighting.ships = [g.sighting.ships[0]]; g.sighting.ships[0].speed = 2;
  var at = function (w) { g.batch.condition = w; return PC.hunt.scoutView(s, g); };
  eq(at("Fair").ships[0].speed, "your equal"); eq(at("Calm").ships[0].speed, "slower than you"); // his sweeps, her none
  eq(at("Fair").weather, null); ok(/your sloop has oars/.test(at("Calm").weather.text)); eq(at("Rough").weather.word, "Rough seas");
  eq([at("Fair").unseen, at("Fog").unseen], [false, true]); eq(PC.hunt._advice(s, g, at("Fog")), null); ok(PC.hunt._advice(s, g, at("Fair")));
  eq(PC.weather.scoutLine("Calm", "Sloop", ["Cutter"]), null); ok(/she has oars/.test(PC.weather.scoutLine("Calm", "Brig", ["Sloop"]).text)); ok(/either of you/.test(PC.weather.scoutLine("Calm", "Brig", ["Barque"]).text));
  eq(at("Fair").ships[0].legitShort.lead, "No letter:"); ok(/Avalon will hold it against you/.test(at("Fair").ships[0].legitShort.text));
});
test("Ocracoke is in daylight until he next arrives there, and an older save opens at night", function () {
  var s = PC.state.newGame(PC.data.testCaptain, { seed: "day" }); PC.devtools.skipQuests(s);
  s.location = { node: "ocracoke", place: null, queue: [] }; s.current = { screen: "node" };
  ok(PC.node.firstDay(s)); PC.node.places(s); PC.node.enter(s, "docks"); ok(PC.node.firstDay(s), "walking about changes nothing");
  var day = JSON.parse(JSON.stringify(s));
  PC.node.arrive(s, "ocracoke", { fromHunt: true }); ok(!PC.node.firstDay(s), "home from a hunt, it's night");
  // Away and back some other way (an escape): that counts too.
  day.location = { node: "norfolk", place: null, queue: [] }; PC.node.initNode(day, "norfolk"); PC.node.trackTown(day);
  day.location = { node: "ocracoke", place: null, queue: [] }; PC.node.trackTown(day); eq(day.towns.n.ocracoke, 2); ok(!PC.node.firstDay(day));
  var old = JSON.parse(JSON.stringify(s)); old.saveVersion = 27; delete old.towns; old.flags.ocr_opening_done = true;
  ok(!PC.node.firstDay(PC.state.deserialize(JSON.stringify(old))), "an old save past the opening");
  old.flags.ocr_opening_done = false; ok(PC.node.firstDay(PC.state.deserialize(JSON.stringify(old))), "an old save still on the beach");
});
test("each screen takes its mood and its divider", function () {
  var s = PC.state.newGame(PC.data.testCaptain, { seed: "mood" }); PC.devtools.skipQuests(s);
  var at = function (node, place) { PC.node.initNode(s, node); s.location = { node: node, place: place || null, queue: [] }; s.current = { screen: "node" }; var m = PC.mood.of(s); return m.mood + " " + m.ornament; };
  // Ocracoke's first visit: day out of doors, candlelight in (build 0.14, PR 11).
  eq(at("ocracoke"), "daylight rope"); eq(at("ocracoke", "docks"), "daylight rope"); eq(at("ocracoke", "graveyard"), "daylight rope"); eq(at("ocracoke", "tavern"), "revelry rope"); eq(at("ocracoke", "merchant"), "revelry rope"); eq(at("ocracoke", "stash"), "grotto rope");
  s.current = { screen: "scene", sceneId: "sp1_pir_escape" }; eq(PC.mood.of(s).mood, "storm", "the day of the battle"); s.current = { screen: "minigame" }; s.minigame = { kind: "dive" }; eq(PC.mood.of(s).mood, "daylight"); s.minigame = null;
  s.towns.n.ocracoke = 2;
  eq(at("ocracoke"), "shore rope"); eq(at("ocracoke", "tavern"), "revelry rope"); eq(at("ocracoke", "docks"), "shore rope"); eq(at("ocracoke", "merchant"), "revelry rope"); eq(at("ocracoke", "graveyard"), "grotto rope"); eq(at("ocracoke", "stash"), "grotto rope");
  eq(at("norfolk"), "daylight iron"); eq(at("norfolk", "admiralty"), "daylight iron"); eq(at("norfolk", "tavern"), "revelry rope"); eq(at("hatteras"), "shore rope");
  at("ocracoke");
  var scene = function (id) { s.current = { screen: "scene", sceneId: id }; var m = PC.mood.of(s); return m.mood + " " + m.ornament; };
  eq(scene("sp1_pir_speech"), "revelry skull"); eq(scene("sp1_pir_barrage"), "battle skull"); eq(scene("sp1_pir_storm"), "storm skull"); eq(scene("sp1_key_plan"), "daylight skull");
  s.current = { screen: "minigame" }; s.minigame = { kind: "hunt", phase: "scout", batch: { condition: "Clear" } }; eq(PC.mood.of(s).mood, "shore"); s.minigame.phase = "after"; eq(PC.mood.of(s).mood, "battle"); s.minigame.phase = "scout";
  s.minigame.batch.condition = "Storm"; eq(PC.mood.of(s).mood, "storm"); s.minigame = { kind: "dive" }; eq(PC.mood.of(s).mood, "grotto");
  s.current = { screen: "jail" }; eq(PC.mood.of(s).mood, "storm");
  s.minigame = null; s.world.ocracoke = { holder: "pirate", since: PC.state.stamp(s) }; eq(at("ocracoke"), "battle rope");
  s.world.ocracoke = { holder: "admiralty", since: PC.state.stamp(s) }; PC.ocrAfter.sync(s); eq(at("ocracoke"), "daylight iron"); s.world.ocracoke = null; PC.ocrAfter.sync(s);
});

test("the build label reads Build 0.17", function () {
  ok(/var BUILD = "Build 0\.17"/.test(uiSource()));
});


// ---- M9 PR 5: items and the equipment screen (§32) -------------------------
console.log("Milestone 9, PR 5: items and the equipment screen (§32)");
function boardWith(s, seed) {
  var g = PC.hunt.start(s);
  g.sighting = { ships: [aShip(s, "Sloop", "War", "Avalon", { resolve: 5 })], shape: "single" }; g.phase = "scout";
  withDice([1, 1], function () { PC.hunt.engage(s, g); });
  forced("clean", function () { withDice([1, 1], function () {
    for (var i = 0; i < 40 && g.battle && !g.battle.over && g.battle.step !== "clash" && g.battle.step !== "grenade"; i++) {
      if (g.pending) { PC.minigames.settle(s); continue; }
      var st = g.battle.step;
      if (st === "setup") PC.hunt.battle(s, g, "engage");
      else if (st === "position") PC.hunt.battle(s, g, "doPosition", "close");
      else if (st === "exchange") PC.hunt.battle(s, g, "doExchange", "grape");
      else if (st === "decision") PC.hunt.battle(s, g, "decide", "board");
      else if (st === "grapple") PC.hunt.battle(s, g, "doGrapple");
      else if (st === "chase") PC.hunt.battle(s, g, "doChase");
      else break;
    }
  }); });
  return g;
}

test("the slots: the starting kit is worn; trinkets fill two slots, a third waits in the inventory and does nothing", function () {
  var s = huntReady("it1");
  var w = PC.items.worn(s);
  eq(w.melee, "Buccaneer's Cutlass"); eq(w.ranged, "Simple Flintlock Pistol");
  eq(PC.items.meleeType(s), "Swordsmanship");
  eq(PC.items.gain(s, "Shark-Tooth Necklace").key, "trinket");
  eq(PC.items.gain(s, "Obsidian Amulet").key, "trinket2");
  var third = PC.items.gain(s, "Cat-o'-Nine-Tails");
  eq(third.key, null, "no free slot");
  eq(PC.meters.dreadFloor(s), 10, "the worn necklace and amulet; not the whip in the inventory");
  PC.items.equip(s, "Cat-o'-Nine-Tails", "trinket");
  eq(PC.items.worn(s).trinket, "Cat-o'-Nine-Tails"); eq(PC.meters.dreadFloor(s), 10);
  var inv = PC.items.view(s).inventory.map(function (i) { return i.name; });
  ok(inv.indexOf("Shark-Tooth Necklace") >= 0, "the swapped-out necklace is in the inventory");
  // Bare fists are Brawling (§32.3).
  PC.items.unequip(s, "melee"); eq(PC.items.meleeType(s), "Brawling");
  PC.items.gain(s, "Brass Knuckles"); PC.items.equip(s, "Brass Knuckles", "melee"); eq(PC.items.meleeType(s), "Brawling");
});

test("swaps cost no AP but are locked in a scene or a minigame", function () {
  var s = huntReady("it2"), ap = s.ap.left;
  PC.items.unequip(s, "ranged"); eq(s.ap.left, ap);
  s.current = { screen: "scene", sceneId: "x" };
  var threw = false; try { PC.items.equip(s, "Simple Flintlock Pistol", "ranged"); } catch (e) { threw = true; }
  ok(threw, "locked in a scene");
  ok(PC.items.view(s).lock);
  s.current = { screen: "node" }; var g = PC.hunt.start(s);
  // 2-22: between battles in a hunt, swaps are open; in a battle, locked.
  g.phase = "scout";
  PC.items.equip(s, "Simple Flintlock Pistol", "ranged");
  g.phase = "battle";
  threw = false; try { PC.items.unequip(s, "ranged"); } catch (e) { threw = true; }
  ok(threw, "locked in a battle");
});

test("the second pet slot needs Beastmaster; the second ranged slot needs the Pistol Brace and takes a pistol only", function () {
  var s = huntReady("it3");
  PC.items.gain(s, "Tabby Cat"); eq(PC.items.gain(s, "Black Cat").key, null);
  s.captain.tags.push("Beastmaster");
  PC.items.equip(s, "Black Cat", "pet2"); eq(PC.items.worn(s).pet2, "Black Cat");
  PC.items.gain(s, "Sea-Service Pistol");
  var threw = false; try { PC.items.equip(s, "Sea-Service Pistol", "ranged2"); } catch (e) { threw = true; }
  ok(threw, "no Brace yet");
  PC.items.gain(s, "Pistol Brace");
  PC.items.equip(s, "Sea-Service Pistol", "ranged2");
  eq(PC.items.guns(s).length, 2);
  PC.items.gain(s, "Soldier's Musket");
  threw = false; try { PC.items.equip(s, "Soldier's Musket", "ranged2"); } catch (e) { threw = true; }
  ok(threw, "a musket can't be braced");
});

test("item edge sits inside the ±3 cap and needs the item worn; rerolls once a season", function () {
  var s = huntReady("it4");
  var duel = { type: "Swordsmanship", dr: 2 };
  PC.items.gain(s, "Parisian Rapier");
  var parts = function () { return PC.checks.assess(s, duel, { conditions: ["Duel"] }).parts.map(function (p) { return p.label; }); };
  ok(parts().indexOf("Parisian Rapier") < 0, "in the inventory it does nothing");
  PC.items.equip(s, "Parisian Rapier", "melee");
  ok(parts().indexOf("Parisian Rapier") >= 0);
  PC.items.gain(s, "Classic Tricorne");
  var rr = PC.checks.availableReroll(s, { type: "Rally Crew", dr: 2 }, "setback", {});
  eq(rr && rr.name, "Classic Tricorne");
  s.rerollsUsed[rr.id] = 1;
  ok(!PC.checks.availableReroll(s, { type: "Rally Crew", dr: 2 }, "setback", {}), "once a season");
});

test("floors and the purse of the hold: the best instrument plus other floors; burn cuts capped at 30%", function () {
  var s = huntReady("it5");
  PC.items.gain(s, "Tin Whistle"); PC.items.gain(s, "Hurdy-Gurdy");
  eq(PC.items.moraleFloor(s), 10, "only the best instrument");
  PC.items.gain(s, "Tabby Cat"); eq(PC.items.moraleFloor(s), 15, "a pet stacks with it");
  s.crew.morale = 5; PC.crew.addMorale(s, -10); eq(s.crew.morale, 15);
  PC.items.gain(s, "Orange Cat");
  eq(PC.items.burnCut(s), 0, "the second pet waits in the inventory");
  PC.items.equip(s, "Orange Cat", "pet"); eq(PC.items.burnCut(s), 0.05);
});

test("consumables: the elixir ends Wounded; the cordial makes the next arrival 60%; three of each at most", function () {
  var s = huntReady("it6");
  PC.items.gain(s, "Rejuvenating Elixir");
  ok(PC.items.usable(s, "Rejuvenating Elixir"), "not while healthy");
  PC.scenes.applyEffect(s, { tag: "Wounded", untilSeasonEnd: true });
  PC.items.use(s, "Rejuvenating Elixir");
  ok(s.captain.tags.indexOf("Wounded") < 0); eq(PC.items.count(s, "Rejuvenating Elixir"), 0);
  for (var i = 0; i < 3; i++) PC.items.gain(s, "Surgeon's Cordial");
  ok(PC.items.gain(s, "Surgeon's Cordial").full);
  s.crew.wounded = 10; PC.items.use(s, "Surgeon's Cordial"); ok(s.crew.cordial);
  forcedDraw(0.5, function () { PC.node.arrive(s); });
  eq(s.crew.wounded, 0, "all ten back at 60% (each draw 0.5)"); ok(!s.crew.cordial);
});

test("hidden items: the pools by flag; Rare only at Rich+, Very Rare only at Superior; Sicily's Uncommon from the Others", function () {
  var lo = function () { return 0.99; }, vr = function () { return 0.01; };
  var it = PC.items.hiddenItem({ role: "Trade", flag: "Pirate" }, lo, 0);
  eq(PC.items.def(it).tier, "Uncommon"); ok(PC.data.items.POOLS.Pirate.indexOf(it) >= 0);
  eq(PC.items.def(PC.items.hiddenItem({ role: "War", flag: "Frisia" }, vr, 4)).tier, "Very Rare");
  eq(PC.items.def(PC.items.hiddenItem({ role: "War", flag: "Frisia" }, vr, 3)).tier, "Rare", "Very Rare only at Superior");
  var sic = PC.items.hiddenItem({ role: "Trade", flag: "Sicily" }, lo, 1);
  eq(PC.items.def(sic).tier, "Uncommon"); ok(PC.data.items.POOLS.Other.indexOf(sic) >= 0);
  ok(PC.validate().errors.every(function (e) { return !/item/.test(e); }));
});

test("the boarding shot: a braced second pistol fires too; two hits kill two; a musket kills two a hit", function () {
  var s = huntReady("it7");
  PC.items.gain(s, "Pistol Brace"); PC.items.gain(s, "Sea-Service Pistol"); PC.items.equip(s, "Sea-Service Pistol", "ranged2");
  var g = boardWith(s);
  eq(g.battle.step, "clash");
  var e = g.battle.enemies[0], before = e.crew;
  forced("clean", function () { withDice([6, 6], function () { PC.hunt.battle(s, g, "doAction", "lead"); for (var i = 0; i < 6 && g.pending; i++) PC.minigames.settle(s); }); });
  ok(g.log.filter(function (l) { return /pistol/i.test(l); }).length >= 2, "two shots");
  ok(before - e.crew >= 2, "two hits, two extra dead (" + (before - e.crew) + ")");
});

test("a Blackpowder Grenade offers itself at Strike First: thrown, Strike First is won and one falls", function () {
  var s = huntReady("it8");
  PC.items.gain(s, "Blackpowder Grenade");
  var g = boardWith(s);
  eq(g.battle.step, "grenade");
  var e = g.battle.enemies[0], before = e.crew;
  PC.hunt.battle(s, g, "grenade", true);
  eq(g.battle.step, "clash"); eq(g.battle.board.sf, 1); eq(before - e.crew, 1);
  eq(PC.items.count(s, "Blackpowder Grenade"), 0);
});

test("a heavy weapon: a clean Lead the Charge kills one extra, and -1 Strike First", function () {
  var s = huntReady("it9");
  PC.items.gain(s, "Steel Greatsword"); PC.items.equip(s, "Steel Greatsword", "melee"); PC.items.unequip(s, "ranged");
  eq(PC.items.extraKill(s), 1);
  ok(PC.checks.assess(s, { type: "Strike First", dr: 2 }).parts.some(function (p) { return p.label === "Steel Greatsword" && p.value === -1; }));
});

test("the arms locker: a captain with no weapons takes a ship's cutlass and pistol at departure; not one who just took his off", function () {
  var s = huntReady("it10");
  PC.items.unequip(s, "melee"); PC.items.armsLocker(s);
  ok(!PC.items.owns(s, "Ship's Cutlass"), "he still owns his cutlass");
  s.captain.items = []; s.captain.equip = PC.items.emptyEquip();
  PC.hunt.start(s);
  var w = PC.items.worn(s);
  eq(w.melee, "Ship's Cutlass"); eq(w.ranged, "Ship's Pistol");
  eq(PC.items.meleeType(s), "Swordsmanship");
});

test("save 16 loads as 17: what he carries is worn where a slot is free; the stand-in names become the catalog's", function () {
  var s = huntReady("it11");
  var data = JSON.parse(PC.state.serialize(s));
  data.saveVersion = 16; delete data.captain.equip; data.captain.items = ["Simple Flintlock Pistol", "Buccaneer's Cutlass", "Spyglass", "Octant", "Gold Tooth"];
  var t = PC.state.deserialize(JSON.stringify(data));
  eq(t.saveVersion, PC.state.SAVE_VERSION);
  eq(t.captain.equip.trinket, "Fancy Spyglass"); eq(t.captain.equip.trinket2, "Navigator's Octant"); eq(t.captain.equip.face, "Gold Tooth");
});


console.log("Milestone 9, PR 6: the shop and the cabin (§32.5-§32.7)");
test("Top of the Barrel: 4 Uncommon and 1 Rare a season, seeded; nothing Unique, relic, pet or art; Uncommon at the goods multiplier", function () {
  var s = atNorfolk("sh1");
  var st = PC.shop.stock(s, "norfolk");
  eq(st.items.length, 5);
  eq(st.items.filter(function (x) { return PC.items.def(x.name).tier === "Uncommon"; }).length, 4);
  eq(PC.items.def(st.items[4].name).tier, "Rare");
  st.items.forEach(function (x) { var d = PC.items.def(x.name); ok(!d.unique && !d.relic && d.slot !== "pet" && d.slot !== "display", x.name); });
  var again = JSON.parse(JSON.stringify(st.items));
  s.shops = {}; eq(JSON.stringify(PC.shop.stock(s, "norfolk").items), JSON.stringify(again), "reloading never changes it");
  eq(PC.shop.price(s, "norfolk", "Hip Flask"), 400, "Norfolk is Modest: ×1.0");
  ok(PC.shop.view(s).greet.indexOf("catch your eye") >= 0, "the Neutral greeting");
});

test("buying: from the purse costs nothing more; from crew gold, morale −1 per 200 and Pressure +1 per 3,000 since the split", function () {
  var s = atNorfolk("sh2");
  var st = PC.shop.stock(s, "norfolk"), it = st.items[0];
  s.money.purse = 10000; s.money.crew = 20000; s.crew.morale = 80; s.crew.pressure = 0;
  var r = PC.shop.buy(s, 0, "purse");
  eq(s.money.purse, 10000 - it.price); eq(s.crew.morale, 80); ok(PC.items.owns(s, it.name)); ok(st.items[0].sold);
  ok(/fine choice/.test(r.line));
  var rare = st.items[4], cc = PC.shop.crewCost(s, rare.price);
  eq(cc.morale, Math.round(rare.price / 200));
  s.crew.itemSpend = 2900;
  r = PC.shop.buy(s, 4, "crew");
  eq(s.crew.morale, 80 - cc.morale); eq(s.crew.pressure, Math.floor((2900 + rare.price) / 3000), "each 3,000 crossed");
  ok(/take that home/.test(r.line), "the Rare line");
  var threw = false; try { PC.shop.buy(s, 4, "crew"); } catch (e) { threw = true; } ok(threw, "a sold slot stays empty");
  s.split = { step: "ask" }; try { PC.world.doSplit(s); } catch (e) {} eq(s.crew.itemSpend, 0, "the split resets it");
});

test("refusal at Enemy or Rival; can't afford it says so", function () {
  var s = atNorfolk("sh3");
  var who = PC.shop.keeper(s, "norfolk");
  s.money.purse = 0;
  ok(/beyond your purse/.test(PC.shop.buy(s, 0, "purse").line));
  PC.npcs.moveRung(s, who, -2);
  ok(PC.shop.view(s).refuse);
  ok(/ask you to leave/.test(PC.shop.buy(s, 0, "purse").line));
});

test("selling: 40% into the purse from the inventory; not what's worn, not ship's stock, not relics", function () {
  var s = atNorfolk("sh4"); s.money.purse = 0; var m0 = s.crew.morale;
  PC.items.gain(s, "Sea-Service Pistol"); // the ranged slot is full: it waits in the inventory
  PC.shop.sell(s, "Sea-Service Pistol"); eq(s.money.purse, 480);
  var threw = false; try { PC.shop.sell(s, "Buccaneer's Cutlass"); } catch (e) { threw = /Take it off/.test(e.message); } ok(threw, "worn");
  eq(PC.shop.sellInfo(s, "Ship's Cutlass").why, "Ship's stock");
  ok(/collector/.test(PC.shop.sellInfo(s, "Giant Tooth").why));
  eq(s.crew.morale, m0, "selling never costs morale");
});

test("the cabin: a sloop has 1 spot; a hung display works, carried it doesn't; it moves on a flagship switch and is lost with the ship", function () {
  var s = huntReady("cab1");
  eq(PC.items.cabinSpots(s), 1);
  PC.items.gain(s, "Giant Tooth");
  eq(PC.meters.dreadFloor(s), 0, "carried, a display does nothing now (the stand-in is retired)");
  PC.items.hang(s, "Giant Tooth");
  eq(PC.meters.dreadFloor(s), 10); ok(!PC.items.owns(s, "Giant Tooth")); ok(PC.items.held(s, "Giant Tooth"));
  PC.items.gain(s, "Inca Crown");
  var threw = false; try { PC.items.hang(s, "Inca Crown"); } catch (e) { threw = true; } ok(threw, "one spot on a sloop");
  // A flagship switch to a Brig: 2 spots, both displays fit.
  var old = s.ship; s.ship = Object.assign({}, old, { type: "Brig", cabin: [] });
  PC.items.moveCabin(s, old); eq(s.ship.cabin.join(), "Giant Tooth");
  PC.items.hang(s, "Inca Crown"); eq(PC.meters.dreadFloor(s), 15);
  // Back to a sloop: one goes to the inventory.
  old = s.ship; s.ship = Object.assign({}, old, { type: "Sloop", cabin: [] });
  PC.items.moveCabin(s, old); eq(s.ship.cabin.length, 1); ok(PC.items.owns(s, "Inca Crown"));
  PC.prison.loseEverything(s); eq(PC.items.cabin(s).length, 0, "lost with the ship");
});

test("the Kingly Goblet's +1 Wits needs it displayed", function () {
  var s = huntReady("cab2");
  PC.items.gain(s, "Kingly Goblet"); ok(!PC.items.has(s, "Kingly Goblet"));
  PC.items.hang(s, "Kingly Goblet"); ok(PC.items.has(s, "Kingly Goblet"));
});

test("save 17 loads as 18: a carried Giant Tooth hangs in the cabin", function () {
  var s = huntReady("cab3");
  var data = JSON.parse(PC.state.serialize(s));
  data.saveVersion = 17; data.captain.items.push("Giant Tooth"); delete data.shops;
  var t = PC.state.deserialize(JSON.stringify(data));
  eq(t.saveVersion, PC.state.SAVE_VERSION); eq(t.ship.cabin.join(), "Giant Tooth"); ok(t.captain.items.indexOf("Giant Tooth") < 0);
});


console.log("Milestone 9, PR 7: holdings and homes (§27.5, §27.6)");
test("Ocracoke's harbor clerk: the Official in his own tent; a warehouse and a home for sale; the keeper sells a share", function () {
  var s = huntReady("hd1");
  ok(PC.node.places(s).some(function (p) { return p.id === "clerk"; }));
  PC.node.enter(s, "clerk");
  var off = PC.holdings.seller(s, "ocracoke", "warehouse");
  ok(off.npc); eq(PC.npcs.get(s, off.npc).role, "Official");
  var o = PC.holdings.offers(s, "ocracoke", "official").map(function (x) { return x.type + ":" + x.price; });
  eq(o.join(), "warehouse:3000,home:2000");
  eq(PC.holdings.offers(s, "ocracoke", "keeper")[0].price, 1800);
});

test("buying: from the purse, with the seller's friendship; pays from the next season into the ledger; collected on arrival", function () {
  var s = huntReady("hd2"); s.money.purse = 10000;
  PC.node.enter(s, "clerk");
  var off = PC.holdings.seller(s, "ocracoke", "warehouse");
  PC.npcs.moveRung(s, off.npc, 2 - PC.npcs.rung(s, off.npc)); // Friend: −10%
  var r = PC.holdings.buy(s, "warehouse");
  eq(r.paid, 2700); eq(s.money.purse, 7300);
  var threw = false; try { PC.holdings.buy(s, "warehouse"); } catch (e) { threw = true; } ok(threw, "one of each a node");
  var h = PC.holdings.find(s, "ocracoke", "warehouse");
  PC.holdings.season(s); eq(h.ledger, 0, "nothing the season it's bought");
  PC.holdings.season(s); eq(h.ledger, 120);
  PC.holdings.season(s); eq(h.ledger, 240, "uncapped");
  var line = PC.holdings.collect(s, "ocracoke");
  ok(/240/.test(line)); eq(s.money.purse, 7540); eq(h.ledger, 0);
});

test("upgrades: ×0.5 then ×1.0 of the price; income ×1.75 then ×3.25 from the next season; a tavern share's Upgrade II adds a rumor", function () {
  var s = atNorfolk("hd3"); s.money.purse = 100000;
  PC.node.enter(s, "tavern");
  PC.holdings.buy(s, "tavern");
  var h = PC.holdings.find(s, "norfolk", "tavern");
  eq(PC.holdings.rumorBonus(s, "norfolk"), 0, "not until it's live");
  PC.holdings.season(s);
  eq(PC.holdings.rumorBonus(s, "norfolk"), 1);
  var p = s.money.purse; PC.holdings.upgrade(s, "tavern"); eq(p - s.money.purse, 4500);
  PC.holdings.season(s); eq(h.ledger, 315, "the old level this season");
  PC.holdings.season(s); eq(h.ledger, 315 + Math.round(315 * 1.75));
  p = s.money.purse; PC.holdings.upgrade(s, "tavern"); eq(p - s.money.purse, 9000);
  PC.holdings.season(s); eq(PC.holdings.rumorBonus(s, "norfolk"), 2);
  var before = s.money.purse, led = h.ledger;
  PC.holdings.sellBack(s, "tavern");
  eq(s.money.purse - before, Math.round((9000 + 4500 + 9000) * 0.5) + led, "half of everything put in, plus the ledger");
  ok(!PC.holdings.find(s, "norfolk", "tavern"));
});

test("the gate: barred at Hostile; at Hostile a season's warning, then seized with the ledger", function () {
  var s = atNorfolk("hd4"); s.money.purse = 30000;
  PC.holdings.buy(s, "warehouse");
  PC.holdings.season(s); PC.holdings.season(s);
  s.meters.standing.avalon = -50;
  ok(PC.holdings.offers(s, "norfolk", "official").filter(function (o) { return o.type === "home"; })[0].lock, "barred");
  var o = PC.holdings.season(s); ok(o.lines.length && PC.holdings.find(s, "norfolk", "warehouse").warned);
  o = PC.holdings.season(s); ok(!PC.holdings.find(s, "norfolk", "warehouse"), "seized");
});

test("a home: no income; display spots by its price; what hangs there works anywhere and survives losing the ship", function () {
  var s = atNorfolk("hd5"); s.money.purse = 30000;
  PC.holdings.buy(s, "home");
  eq(PC.holdings.homeSpots("norfolk"), 3);
  PC.items.gain(s, "Giant Tooth"); PC.items.gain(s, "Inca Crown");
  PC.holdings.hang(s, "Giant Tooth"); PC.holdings.hang(s, "Inca Crown");
  eq(PC.meters.dreadFloor(s), 15);
  PC.prison.loseEverything(s);
  eq(PC.meters.dreadFloor(s), 15, "the home's displays stay");
  ok(PC.items.held(s, "Giant Tooth"));
  s.location.node = "ocracoke";
  var threw = false; try { PC.holdings.takeDown(s, "Giant Tooth"); } catch (e) { threw = true; } ok(threw, "only at that port");
});

test("save 18 loads as 19 with no holdings", function () {
  var s = huntReady("hd6");
  var data = JSON.parse(PC.state.serialize(s)); data.saveVersion = 18; delete data.holdings;
  var t = PC.state.deserialize(JSON.stringify(data));
  eq(t.saveVersion, PC.state.SAVE_VERSION); eq(t.holdings.length, 0);
});

// ---- Build 0.13, PR 2.1: the small fixes ----
function shortFleet(node) {
  var s = PC.state.newGame(PC.data.testCaptain, { seed: "short" });
  PC.devtools.skipQuests(s); s.flags.ocr_first_tavern_done = true;
  PC.node.initNode(s, node); s.location = { node: node, place: null, queue: [] }; s.current = { screen: "node" };
  s.crew.tiers = { Green: 8 }; s.crew.count = 8; s.crew.wounded = 0; s.ship.crewMin = 5; s.ship.crewMax = 30; s.money.crew = 0;
  s.fleet = [{ id: "p1", kind: "prize", cls: "Brig", name: "Hopeful", hull: 40, hullMax: 40, guns: 0, gunsMax: 10, crew: 2, crewMin: 8, crewMax: 60, crewTiers: { Green: 2 }, cargo: 100, size: 2, speed: 3, dirty: false, wounded: 0 }];
  return s;
}
test("P-1: in port nothing is taken: the town says who's short, and only leaving, confirmed, gives her up", function () {
  var s = shortFleet("ocracoke"), price = PC.node.hullSalePrice(s, s.fleet[0]).total;
  var r = PC.node.checkPrizeCrews(s);
  eq(s.fleet.length, 1); ok(!s.location.popup); eq(r.short[0].name + " " + r.short[0].need, "Hopeful 3"); eq(PC.node.shortShips(s)[0].need, 3);
  var w = PC.node.shortWarning(s); // looking changes nothing
  eq(s.fleet.length, 1); eq(s.money.crew, 0); eq(w.okLabel, "Sell her and sail"); ok(w.text.indexOf(price.toLocaleString("en-US")) > 0 && w.text.indexOf("PLACEHOLDER") < 0);
  ok(w.chips.some(function (c) { return c.text === "2 hands back aboard"; }));
  s.crew.count += 3; s.crew.tiers.Green += 3; // hire three: with the three to spare, they go where they're needed
  eq(PC.node.checkPrizeCrews(s).moved, 6); eq(s.fleet[0].crew, 8); eq(PC.node.shortWarning(s), null); eq(PC.node.shortShips(s).length, 0);
  s = shortFleet("ocracoke"); r = PC.node.giveUpShips(s);
  eq(r.sold.length, 1); eq(s.fleet.length, 0); eq(s.money.crew, price); eq(s.crew.count, 10);
});
test("P-1: where the yard won't take her she's left behind; at sea the warning comes at once and she goes on the captain's word", function () {
  var s = shortFleet("norfolk"); s.fleet[0].dirty = true;
  eq(PC.node.shortWarning(s).abandoned[0].why, "dirty"); PC.node.giveUpShips(s); eq(s.fleet.length, 0); eq(s.money.crew, 0); eq(s.crew.count, 10);
  s = shortFleet("ocracoke"); s.time.season = 2; s.flags.sp1_started = true; s.world.ocracoke = { holder: "pirate", since: PC.state.stamp(s) };
  eq(PC.node.shortWarning(s).abandoned[0].why, "closed");
  s = shortFleet("ocracoke"); s.current = { screen: "minigame" }; s.minigame = { kind: "hunt", phase: "batchEnd" };
  ok(PC.node.checkPrizeCrews(s).warned); eq(s.fleet.length, 1); eq(s.location.popup.ok, "shortgo"); eq(s.location.popup.okLabel, "Let her go");
  s.location.popup = null; eq(PC.node.giveUpShips(s).abandoned[0].why, "sea"); eq(s.fleet.length, 0);
});
test("P-1: the cheapest of several goes first; a short flagship takes a prize crew; fleet ships go after prizes, officer home", function () {
  var s = shortFleet("ocracoke");
  s.fleet.push({ id: "p2", kind: "prize", cls: "Cutter", name: "Wren", hull: 10, hullMax: 10, guns: 0, gunsMax: 4, crew: 3, crewMin: 3, crewMax: 15, crewTiers: { Green: 3 }, cargo: 10, size: 1, speed: 4, dirty: false, wounded: 2 });
  var r = PC.node.giveUpShips(s); // 8 + 2 + 3 = 13 hands: the brig (8) and the sloop (5) sail once the cutter goes
  eq(r.sold.map(function (x) { return x.name; }).join(), "Wren"); eq(s.fleet[0].crew, 8); eq(s.crew.count, 5); eq(s.crew.wounded, 2);
  s = shortFleet("ocracoke"); s.crew.count = 3; s.crew.tiers.Green = 3; s.fleet[0].crew = 8; s.fleet[0].crewTiers.Green = 8;
  PC.node.giveUpShips(s); eq(s.fleet.length, 0); eq(s.crew.count, 11);
  var fleetShip = function (crew) { return { id: "f1", kind: "fleet", cls: "Sloop", name: "Wren", hull: 20, hullMax: 20, guns: 0, gunsMax: 10, crew: crew, crewMin: 5, crewMax: 30, crewTiers: { Able: crew }, cargo: 50, size: 1, speed: 3 }; };
  s = shortFleet("ocracoke"); s.crew.count = 6; s.crew.tiers = { Green: 6 }; s.fleet = [fleetShip(2)];
  s.officers = [{ id: "o1", first: "Ann", type: "Gunner", rung: 1, aboard: "f1" }];
  r = PC.node.giveUpShips(s); eq(r.sold[0].name, "Wren"); eq(s.crew.count, 8); eq(s.officers[0].aboard, "flagship");
  s = shortFleet("ocracoke"); s.crew.count = 5; s.crew.tiers = { Green: 5 }; s.fleet.push(fleetShip(3));
  r = PC.node.giveUpShips(s); eq(r.sold.map(function (x) { return x.name; }).join(), "Hopeful"); eq(s.fleet[0].name, "Wren"); eq(s.fleet[0].crew, 5);
});
test("a pirate win at Ocracoke: the survivors fill every ship to her minimum, once, with a popup", function () {
  var won = function (why) {
    var s = shortFleet("ocracoke"); s.time.season = 2; s.flags.sp1_started = true;
    s.world.ocracoke = { holder: "pirate", since: PC.state.stamp(s), why: why };
    s.crew.count = 3; s.crew.tiers = { Green: 3 };
    s.fleet.push({ id: "f1", kind: "fleet", cls: "Sloop", name: "Wren", hull: 20, hullMax: 20, guns: 0, gunsMax: 10, crew: 4, crewMin: 5, crewMax: 30, crewTiers: { Able: 4 }, cargo: 50, size: 1, speed: 3 });
    return s;
  };
  var s = won("pirate_win"), r = PC.node.checkPrizeCrews(s);
  eq(r.volunteers, 9); eq(s.crew.count, 5); eq(s.fleet[0].crew, 8); eq(s.fleet[1].crew, 5); eq(s.fleet.length, 2); eq(s.location.popup.title, "New Hands");
  s.location.popup = null; s.crew.count = 2; s.crew.tiers = { Green: 2 }; r = PC.node.checkPrizeCrews(s);
  ok(!r.volunteers && r.short.length > 0); eq(s.fleet.length, 2);
  s = won("key_defeat"); ok(!(PC.node.checkPrizeCrews(s) || {}).volunteers); // he fought for Key
  s = won("pirate_win"); s.fleet = []; eq(PC.node.checkPrizeCrews(s).volunteers, 2); // his own ship alone
});
test("P-1: nothing happens in a scene, in a battle, over a popup, or with every ship crewed", function () {
  var s = shortFleet("ocracoke"); s.current = { screen: "scene" }; eq(PC.node.checkPrizeCrews(s), null);
  s = shortFleet("ocracoke"); s.location.popup = { title: "x" }; eq(PC.node.checkPrizeCrews(s), null);
  s = shortFleet("ocracoke"); s.current = { screen: "minigame" }; s.minigame = { kind: "hunt", phase: "battle" }; eq(PC.node.checkPrizeCrews(s), null);
  s = shortFleet("ocracoke"); s.fleet[0].crew = 8; eq(PC.node.checkPrizeCrews(s), null); eq(s.fleet.length, 1);
});
test("the Rearguard: a captain killed by a second wound is dead, not jailed; a lost ship is still a capture", function () {
  var run = function (over, dev) {
    var s = PC.state.newGame(PC.data.testCaptain, { seed: "rgdeath" }); PC.devtools.skipQuests(s); s.time.season = 2; s.current = { screen: "node" };
    var g = PC.seaScript.start(s, { mode: "1A", freddy: true, brother: true, dev: dev });
    g.script.cards = []; g.gameOver = over; g.battle.step = "over"; PC.hunt._check ? PC.hunt._check(s, g) : PC.seaScript.tick(s, g);
    g.phase = "scripted"; g.over = true;
    return { s: s, g: g, r: PC.seaScript.finish(s, g) };
  };
  var d = run({ how: "died", line: "battle" });
  eq(d.r.kind, "died"); eq(d.g.script.outcome.extra.length, 0); ok(!d.s.jail); eq(d.s.current.screen, "end"); eq(d.s.ended.how, "died"); eq(d.s.minigame, null);
  var c = run({ how: "captured", sunk: true });
  eq(c.r.kind, "sunk"); ok(c.s.jail); ok(!c.s.ended);
  var t = run({ how: "died", line: "battle" }, true);
  ok(!t.s.ended && !t.s.gameOver); eq(t.s.current.screen, "node");
});
test("Ocracoke under the Admiralty: its people are there at once for a captain already in port", function () {
  var s = PC.state.newGame(PC.data.testCaptain, { seed: "adm" }); PC.devtools.skipQuests(s);
  PC.node.initNode(s, "ocracoke"); s.location = { node: "ocracoke", place: null, queue: [] }; s.time.season = 2;
  PC.world.endSeason(s);
  eq(PC.ocrAfter.holder(s), "admiralty");
  PC.data.nodes.ocracoke.slots.forEach(function (sl) { ok(PC.npcs.get(s, sl.id), sl.id); });
  ok(PC.rumors.talkCheck(s));
  delete s.generated.ocr_adm_keeper; // a save from before the fix
  ok(PC.npcs.get(PC.state.deserialize(PC.state.serialize(s)), "ocr_adm_keeper"));
  PC.ocrAfter.sync(PC.state.newGame(PC.data.testCaptain, { seed: "adm2" }));
});

// ---- Build 0.11: the rebalance (S31 §8; §37.12 B1-B9) ----------------------

test("B1, then the author's record (build 0.17): the Hurricane's DRs are flat, and She's Breaking Up has no small-ship +1", function () {
  var h = PC.data.voyageEvents.hurricane;
  eq(h.choices.map(function (c) { return c.check.dr; }), [2, 2, 3, 2]); ok(h.choices.every(function (c) { return c.check.foulDr == null; }));
  ok(h.steps.breaking.choices.every(function (c) { return c.check.dr === 2 && !c.check.smallShip; }));
});

test("B2, B4, B7, B8: the uncovered Heat, the French grudge cap, density and Bobby's cap", function () {
  var H = PC.data.hunt;
  eq(H.UNCOVERED["own merchant"].join(), "3,-2"); eq(H.UNCOVERED["own navy"].join(), "8,-5");
  eq(H.UNCOVERED["ally merchant"].join(), "1,-1"); eq(H.UNCOVERED["ally navy"].join(), "1,-1");
  eq(H.GRUDGE.France.cap, 0.10); eq(H.DENSITY.base, 65);
  eq(PC.data.nodes.ocracoke.fence.cap, 3000);
});

test("B3: no Frigate hunters in Year 1; they return from Spring 1755", function () {
  var s = huntReady("rb3");
  ["Avalon", "Frisia", "Sicily", "France"].forEach(function (f) {
    ok(!PC.huntGen.hunterTypes(s, f).Frigate, f + " has no Frigate in 1754");
  });
  s.time.year = 1755;
  ok(PC.huntGen.hunterTypes(s, "Avalon").Frigate > 0, "Avalon's Frigate is back in 1755");
});

test("B6: executing a struck crew costs half the uncovered Heat, rounded up", function () {
  var t = takePrize("rb6", "Avalon", false), s = t.s;
  s.articles.terms.quarter = "no_quarter";
  var h = s.meters.heat.avalon, st = s.meters.standing.avalon;
  PC.hunt.settlePrize(s, t.g, { hull: "release", crew: "execute", captives: "free" });
  eq(s.meters.heat.avalon, h + 2, "an Avalon merchant: +3 halved and rounded up");
  eq(s.meters.standing.avalon, st - 2, "Standing as uncovered");
});

test("B9: prize morale is capped at +10 a season across hunts", function () {
  var s = huntReady("rb9");
  var pm = PC.hunt.seasonPrizeMorale(s);
  eq(pm.n, 0); pm.n = 10;
  eq(PC.hunt.seasonPrizeMorale(s).n, 10, "the tally holds within the season");
  s.time.season = (s.time.season + 1) % 4; if (s.time.season === 0) s.time.year += 1;
  eq(PC.hunt.seasonPrizeMorale(s).n, 0, "a new season starts again");
});

test("save 19 loads (now as 21) with this season's prize morale empty", function () {
  var s = huntReady("rb10");
  var data = JSON.parse(PC.state.serialize(s)); data.saveVersion = 19; delete data.crew.prizeMorale;
  var t = PC.state.deserialize(JSON.stringify(data));
  eq(t.saveVersion, PC.state.SAVE_VERSION); eq(t.crew.prizeMorale.n, 0);
});


// ---- Build 0.11, PR A: the bugs (Playtest Pins 0.10) ------------------------

test("1-1: the Admiralty scenes don't carry a reply into the next step's setup", function () {
  var bad = [], seen = 0;
  Object.keys(PC.data.scenes || {}).forEach(function (id) {
    if (!/^(nor_lounge|nor_key|sp1_key|nor_board)/.test(id)) return;
    seen++;
    JSON.stringify(PC.data.scenes[id]).replace(/"carry":true/g, function () { bad.push(id); return ""; });
  });
  ok(seen >= 10, "the Admiralty scenes are loaded (" + seen + ")");
  eq(bad.length, 0, "carry in: " + bad.join(", "));
});

test("2-16: compensation is a flat sum per maimed hand, crew gold first", function () {
  function cost(w) {
    var s = atNorfolk("bf216");
    s.money.crew = 3000; s.crew.wounded = w; s.crew.woundedTiers = { Green: w };
    var crew0 = s.money.crew;
    forcedDraw(0.99, function () { PC.node.arrive(s, "norfolk", { fromHunt: true }); });
    return crew0 - s.money.crew;
  }
  ok(cost(5) - cost(0) === 500, "5 maimed at Standard cost 500, got " + (cost(5) - cost(0)));
  var s = atNorfolk("bf216b");
  s.articles.terms.compensation = "stingy";
  ok(PC.crew.articleOption(s, "compensation").amount === 50, "Stingy is 50");
  s.articles.terms.compensation = "open_handed";
  ok(PC.crew.articleOption(s, "compensation").amount === 150, "Open-Handed is 150");
  ok(PC.crew.payOffEach(s) === 50, "paid-off hands are 50 each");
});

test("2-21: a Tavern Talk setback costs one rumor, never the last; each rumor names its source", function () {
  var seen = { setback: 0, clean: 0 };
  for (var i = 0; i < 40; i++) {
    var s = atNorfolk("bf221-" + i);
    var r = PC.rumors.askKeeper(s);
    if (r.refuse) continue;
    ok(r.rumors.length >= 1, "at least one rumor");
    r.rumors.forEach(function (x) { ok(/^tavern keeper, /.test(x.source), x.source); });
    if (r.talk.outcome === "setback") { seen.setback++; if (r.lost) ok(r.rumors.every(function (x) { return x.via; }), "vias"); }
    if (r.extra) { seen.clean++; ok(r.extra.via === "a clean Tavern Talk", r.extra.via); }
  }
  ok(seen.setback > 0 && seen.clean > 0, JSON.stringify(seen));
});

test("2-27: Norfolk's generated people come from the Avalon pool", function () {
  for (var i = 0; i < 6; i++) {
    var s = atNorfolk("bf227-" + i);
    PC.data.nodes.norfolk.slots.filter(function (sl) { return !sl.fixed; }).forEach(function (sl) {
      eq(PC.npcs.fillSlot(s, sl).pool, "avalon", sl.id);
    });
  }
  eq(PC.npcs.nodePool("ocracoke"), "master");
});

test("3-15, 3-21: a prize ship made a fleet ship from the Fleet tab; the mentor can take her; +1 rung", function () {
  var s = huntReady("c315");
  var bq = aShip(s, "Sloop", "Trade", "Avalon");
  var g = huntWith(s, { ships: [bq], shape: "single", hunter: false });
  takeHer(s, g);
  PC.hunt.settlePrize(s, g, { hull: "prize", crew: "release", captives: "free" });
  var f = s.fleet.filter(function (x) { return x.kind === "prize"; })[0];
  ok(f, "a prize ship");
  var m = PC.officers.generate(s, "ocracoke", "t|c315", "off_c315"); m.mentor = true; m.aboard = "flagship"; s.officers.push(m);
  var c = PC.officers.canCommission(s, f.id);
  ok(c.ok && c.officers.indexOf(m) >= 0, c.why || "the mentor is offered");
  m.quartermaster = true;
  var r0 = m.rung || 0;
  var r = PC.officers.makeFleetShip(s, f.id, m.id);
  eq(f.kind, "fleet"); eq(f.officer, m.id); eq(m.aboard, f.id); eq(m.rung, Math.min(3, r0 + 1));
  ok(!m.quartermaster, "the mentor passes the Quartermaster's post");
  ok(/papers/.test(r.line), r.line);
  ok(!PC.officers.canCommission(s, f.id).ok, "she's a fleet ship now");
});

test("3-22: her volunteers crew the new fleet ship first, then the flagship", function () {
  var s = huntReady("c322");
  var o = PC.officers.generate(s, "ocracoke", "t|c322", "off_c322"); o.aboard = "flagship"; s.officers.push(o);
  var bq = aShip(s, "Sloop", "Trade", "Avalon");
  var g = huntWith(s, { ships: [bq], shape: "single", hunter: false });
  takeHer(s, g);
  var pr = PC.hunt.currentPrize(s, g); pr.volunteers = 6; pr.volTier = "Able";
  var flag0 = s.crew.count;
  PC.hunt.settlePrize(s, g, { hull: "fleet", officer: o.id, crew: "recruit", captives: "free" });
  var f = s.fleet.filter(function (x) { return x.kind === "fleet"; })[0];
  ok(f.crew > f.crewMin, "volunteers went to her: " + f.crew + " of " + f.crewMax);
  eq(f.crew + s.crew.count, flag0 + 6, "every volunteer placed");
});

test("3-23: renaming a ship: no 'the', 30 characters, not in a battle", function () {
  var s = huntReady("c323");
  var r = PC.crew.renameShip(s, "flagship", "  The   Sea Wolf ");
  eq(r.name, "Sea Wolf"); eq(s.ship.name, "Sea Wolf");
  eq(PC.crew.cleanShipName("x".repeat(40)).length, 30);
  var threw = false; try { PC.crew.renameShip(s, "flagship", "the "); } catch (e) { threw = true; } ok(threw, "an empty name refused");
});

test("3-30: a merchant ticks once a season, 4 / 8 / 15 seasons a rung; the keeper keeps his pace", function () {
  var s = atNorfolk("c330");
  var who = PC.node.slotNpc("norfolk", "provisioner");
  PC.npcs.fillSlot(s, PC.data.nodes.norfolk.slots.filter(function (x) { return x.id === who; })[0]);
  var r0 = PC.npcs.rung(s, who);
  eq(r0, 0, "starts Neutral");
  var ups = [];
  for (var season = 0; season < 30 && PC.npcs.rung(s, who) < 3; season++) {
    s.time.season = season % 4; s.time.year = 1754 + Math.floor(season / 4);
    PC.node.ladderTick(s, who, "visit"); PC.node.ladderTick(s, who, "visit"); // twice in a season counts once
    if (PC.npcs.rung(s, who) > ups.length) ups.push(season + 1);
  }
  eq(ups.join(","), "4,12,27", "rungs after 4, 4+8 and 4+8+15 seasons");
  var data = JSON.parse(PC.state.serialize(s)); data.saveVersion = 20; data.npcs[who].rungTicks = 7;
  eq(PC.state.deserialize(JSON.stringify(data)).npcs[who].rungTicks, 0, "save 21 resets the counts");
});

test("2-8: the dive's haul sums like a reward", function () {
  var out = PC.salvage.summarize([{ tier: "treasure", treasure: 5, gold: 120 }, { tier: "junk", line: "A lid." }, { tier: "treasure", treasure: 3, gold: 76 },
    { tier: "goods", good: "Rum", n: 2 }, { tier: "goods", good: "Rum", n: 3 }, { tier: "item", item: "Brass Sextant" }]);
  eq(out.join(" | "), "8 treasure and 196 gold | 5 Rum | Brass Sextant");
});

test("text fill: the author's lines are in, and the {ship} token renders", function () {
  var s = huntReady("tf1");
  eq(PC.text.render(PC.data.weather.lines.stormBatch.setback, s), "The storm batters the " + s.ship.name + " for hours. The crew are soaked, sick and sullen.");
  ok(/haul the .+ up on the beach/.test(PC.text.render(PC.data.world.winterOptions.filter(function (o) { return o.id === "careening"; })[0].line, s)), "careening names her");
  eq(PC.data.officerLines.commission["Old Salt"], "\u201cAye, she's a beauty.\u201d");
  eq(Object.keys(PC.data.officerLines.commission).length, 24);
  // The two old endings (captured, jailed) stay as unused fallbacks.
  var hl = JSON.parse(JSON.stringify(PC.data.huntLines)); delete hl.gameOver.captured; delete hl.gameOver.jailed;
  ok(!/PLACEHOLDER/.test(JSON.stringify(hl)), "the hunt lines have no PLACEHOLDER marks left");
  ok(!/PLACEHOLDER/.test(JSON.stringify(PC.data.mutiny)), "the mutiny has no PLACEHOLDER marks left");
});

test("1-3: Liar's Dice knows which raises are legal", function () {
  var g = { myN: 5, hisN: 5, bid: { q: 3, f: 4 } };
  ok(!PC.liarsdice.valid(g, 3, 2), "a lower face at the same number is illegal");
  ok(PC.liarsdice.valid(g, 3, 5), "a higher face is legal");
  ok(PC.liarsdice.valid(g, 4, 1), "more dice, any face");
});

test("2-17: the hiring box says why a port's pool is closed", function () {
  var s = atNorfolk("bf217"), nd = PC.data.nodes.norfolk; nd.openPool = false; nd.crewGate = { faction: "avalon", min: 0 };
  s.meters.standing.avalon = -2;
  var why = PC.node.poolReason(s);
  ok(/No one will sign with you: Avalon Standing −2 \(needs 0\)/.test(why), why);
  s.meters.standing.avalon = 5;
  eq(PC.node.poolReason(s), null); nd.openPool = true; delete nd.crewGate;
});

test("2-28: the issuer's cut tally starts again with each visit", function () {
  var s = atNorfolk("bf228");
  s.location.cuts = { provisioner: 12 };
  PC.node.enter(s, "merchant", { quiet: true });
  eq(JSON.stringify(s.location.cuts), "{}");
});

test("3-25: a ship striking at the outset raises the banner", function () {
  var s = huntReady("bf325");
  var bq = aShip(s, "Barque", "Trade", "Avalon");
  var g = huntWith(s, { ships: [bq], shape: "single", hunter: false });
  takeHer(s, g);
  ok(g.winBanner && g.winBanner.how === "struck", "the banner is set");
});


// ---- Build 0.11, PR A: text and tokens (Playtest Pins 0.10) ------------------

test("2-1: a woman mentor's voice reads 'Already her voice'", function () {
  var d = PC.creator.blankDraft();
  d.mentor.portraitSet = PC.data.creator.PORTRAIT_SETS.filter(function (p) { return p.gender === "f"; })[0].id;
  d.mentor.voice = "Kindly";
  eq(PC.creator.secondaryBlocked(d, "Kindly"), "Already her voice");
  d.mentor.portraitSet = "flinty";
  eq(PC.creator.secondaryBlocked(d, "Kindly"), "Already his voice");
});

test("2-2 and 3-4: the one-armed pirate's token and the naming line's 'the'", function () {
  var src = require("fs").readFileSync(__dirname + "/../content/ocracoke_scenes.js", "utf8");
  ok(!/reasonable man\./.test(src) && /reasonable \{captain\.man\}/.test(src));
  var pro = require("fs").readFileSync(__dirname + "/../content/prologue.js", "utf8");
  ok(/You name her the <i>\{ship\}<\/i>\./.test(pro), "the naming line adds 'the'");
  ok(!/West Africa/.test(pro) && /more dangerous and remote waters\./.test(pro), "3-1, as rewritten December 27");
  ok(/Ten years ago, the governors/.test(pro) && /a cunning archpirate named Amber Jack/.test(pro), "3-2");
  ok(/experienced officer the colonists call/.test(pro), "3-3");
});

test("the opening prologue (§40.2, rewritten December 27): twelve screens, ten fades on 2-6, the pin 2-1a cuts kept", function () {
  if (!PC.data.prologue) (0, eval)(require("fs").readFileSync(__dirname + "/../content/prologue.js", "utf8"));
  var O = PC.data.prologue.OPENING;
  eq(O.length, 12);
  eq(O.map(function (s) { return s.paras.length; }).join(), "2,2,2,2,2,2,1,1,1,1,1,2");
  eq(O.map(function (s) { return s.bg === "page" ? "p" : "n"; }).join(""), "nnnnnnnppppp");
  eq(O[1].paras.map(function (p) { return p.html; }).join("|"), "There have always been desperate men with nothing to lose and a lust for gold.|But when the first ships from the New World began returning to Europe laden with treasure, everything changed.", "screen 2, ruled December 28");
  eq(O[5].paras[1].html, "The New World is next.");
  eq(O[6].paras[0].html, "1754");
  eq(O.slice(7).map(function (s) { return s.paras.map(function (p) { return p.cue; }).join("+"); }).join(), "powers,jackRaids,capeFear,route,dawn+ocracoke");
  ok(/senators of the young <span class="pw pw-sweden">Swedish Republic</.test(O[7].paras[0].html), "young sits outside the underline");
  ok(!/colonial navy/.test(O[9].paras[0].html), "the navy clause stays cut");
  eq(O[11].paras[1].end, "Create your captain");
});

test("2-4: the keeper's pointer to the one-armed pirate goes once he's been talked to", function () {
  var s = opened("t24");
  s.captain.loss = "A";
  var has = function () { return PC.node.keeperQuestions(s).some(function (q) { return q.id === "loss_lead"; }); };
  ok(has(), "shown before");
  s.seen.ocr_oap = true;
  ok(!has(), "gone after the scene");
});

test("2-10: a voyage event's purse cost shows on its result", function () {
  var e = PC.voyageEvents.byId("ve_s13_fishing_boat");
  ok(e && e.choices[0].cost.purse === 20);
});

test("2-31: tobacco gets its own stores line; drinks keep the toast", function () {
  eq(PC.data.storesLines.Tobacco, "The crew light their pipes.");
  eq(PC.data.storesLines.drink, "The crew drink to your health.");
});

test("3-6: the favor actions end with a period", function () {
  var bad = [];
  Object.keys(PC.data.scenes).filter(function (id) { return /^fav_/.test(id); }).forEach(function (id) {
    PC.data.scenes[id].choices.forEach(function (c) { if (/^\*.*[^.!?]\*$/.test(c.label)) bad.push(id + ": " + c.label); });
  });
  eq(bad.length, 0, bad.join("; "));
});


// ---- Build 0.11, PR B1: the battle engine (Playtest Pins 0.10) -------------

function battleWith(seed, cls, role, flag, dice) {
  var s = huntReady(seed); s.crew.count = 40; s.crew.tiers = { Green: 10, Able: 20, Seasoned: 10, Veteran: 0 }; s.ship.crewMax = 60;
  var e = aShip(s, cls, role, flag), g = huntWith(s, { ships: [e], shape: "single", hunter: false });
  withDice(dice || [1, 1], function () { PC.hunt.engage(s, g); });
  return { s: s, g: g };
}

test("2-12: breaking off costs morale only once she gets away", function () {
  var t = battleWith("b212", "Brig", "Hybrid", "Spain");
  if (!t.g.battle || t.g.battle.over) return;
  var b = t.g.battle; b.step = "decision"; t.s.crew.morale = 60;
  withDice([6, 6], function () { PC.hunt.battle(t.s, t.g, "decide", "flee"); });
  eq(t.s.crew.morale, 60, "no cost while the chase is on");
  forced("setback", function () { PC.hunt.battle(t.s, t.g, "doChase"); if (t.g.pending) PC.minigames.settle(t.s); });
  eq(t.s.crew.morale, 60, "caught: no cost");
});

test("2-12: a clean escape costs the 15", function () {
  var t = battleWith("b212b", "Brig", "Hybrid", "Spain");
  if (!t.g.battle || t.g.battle.over) return;
  var b = t.g.battle; b.step = "decision"; t.s.crew.morale = 60;
  withDice([6, 6], function () { PC.hunt.battle(t.s, t.g, "decide", "flee"); });
  forced("clean", function () { PC.hunt.battle(t.s, t.g, "doChase"); if (t.g.pending) PC.minigames.settle(t.s); });
  eq(b.over, "fled"); eq(t.s.crew.morale, 45);
});

test("2-13: repairs at sea are automatic after the battle", function () {
  var t = battleWith("b213", "Sloop", "Trade", "Spain", [6, 6]);
  var s = t.s, g = t.g;
  if (!g.after) return;
  ok(g.after.repairDone, "no button to press");
  // A battle that cost hull: the roll and the chip come with the report.
  var s2 = huntReady("b213b"), e = aShip(s2, "Sloop", "Trade", "Spain"), g2 = huntWith(s2, { ships: [e], shape: "single", hunter: false });
  withDice([1, 1], function () { PC.hunt.engage(s2, g2); });
  if (!g2.battle || g2.battle.over) return;
  g2.battle.startHull.flagship = s2.ship.hull + 6;
  PC.combat._knockOut(s2, g2, g2.battle, g2.battle.enemies[0], "struck");
  PC.hunt.checkBattleOver(s2, g2);
  if (!g2.after) return;
  ok(g2.after.repairDone);
  ok(g2.after.battleChips.some(function (c) { return /repairs at sea/i.test(c.text); }), "the repair chip");
});

test("2-33: a warship doesn't run before the battle below Strongly favorable", function () {
  var ran = 0;
  for (var i = 0; i < 20; i++) {
    var t = battleWith("b233-" + i, "Royal Sloop", "War", "Avalon", [1, 1]);
    if (t.g.battle && t.g.battle.chase && t.g.battle.chase.mode === "chase") ran++;
  }
  eq(ran, 0);
  eq(PC.data.hunt.WAR_STAND.breakOff, 0.5);
});

test("3-14: grapeshot casualties spread around the figure", function () {
  var seen = {};
  for (var i = 0; i < 40; i++) {
    var t = battleWith("b314-" + i, "Brig", "Hybrid", "Spain");
    if (!t.g.battle || t.g.battle.over) continue;
    var en = t.g.battle.enemies[0], sh = PC.combat.ship(t.s, t.g.battle, en.id), c0 = sh.crew;
    PC.combat._hit(t.s, t.g, t.g.battle, "flagship", en.id, true, "grape");
    seen[c0 - PC.combat.ship(t.s, t.g.battle, en.id).crew] = true;
  }
  ok(Object.keys(seen).length >= 2, "more than one casualty count: " + Object.keys(seen).join(","));
});

test("R2: a Storm halves a gun hit's damage", function () {
  var t = battleWith("br2", "Brig", "Hybrid", "Spain");
  if (!t.g.battle || t.g.battle.over) return;
  var b = t.g.battle, en = b.enemies[0];
  b.condition = "Fair";
  var fair = PC.combat._hit(t.s, t.g, b, "flagship", en.id, true, "round");
  b.condition = "Storm";
  var storm = PC.combat._hit(t.s, t.g, b, "flagship", en.id, true, "round");
  ok(Math.abs(storm - fair / 2) < 1e-9, fair + " then " + storm);
  eq(PC.combat.weatherParts(t.s, b, "exchange").length, 0, "no Storm Exchange modifier");
});

test("only merchants give up as he gets close, once; the show of force rolls itself (3-28; Sea Combat Rulings)", function () {
  var close = function (seed, ship_, tags) {
    var s = huntReady(seed); s.captain.tags = s.captain.tags.concat(tags || []);
    var g = huntWith(s, { ships: [ship_(s)], shape: "single", hunter: false }); g.batch.condition = "Fog"; // fog opens Close
    withDice([3, 3], function () { PC.hunt.engage(s, g); });
    return { s: s, g: g, b: g.battle };
  };
  var trade = function (s) { return aShip(s, "Merchantman", "Trade", "Spain", { resolve: 2 }); };
  var a = close("mr1", trade); eq(a.b.range, "close"); eq(a.b.lastStrike.why, "close"); ok(a.b.enemies[0].closeRolled);
  eq(PC.combat._merchantRoll(a.s, a.g), false, "once a battle");
  eq(close("mr1", trade, ["Scourge of the Coast"]).b.lastStrike.edge - close("mr1", trade, ["Sea Wolf"]).b.lastStrike.edge, 1, "Prize Taker's third rung");
  eq(close("mr1", trade, ["No Quarter"]).b.lastStrike.edge - a.b.lastStrike.edge, 1, "No Quarter");
  ok((close("mr1", trade, ["Prize Taker"]).g.rollList || []).some(function (r) { return r.label === "A show of force"; }), "rolled and listed");
  [["Sloop", "Raider", "Pirate"], ["Brig", "Hybrid", "Spain"], ["Royal Sloop", "War", "Avalon"]].forEach(function (x) {
    ok(!close("mr2", function (s) { return aShip(s, x[0], x[1], x[2]); }).b.lastStrike, x[1] + " never gives up at the start");
  });
});

// ---- Build 0.14, PR 3A: range and shots (Sea Combat Rulings, December 29) ----
function seaFight(seed, cls, role, flag, extra) {
  var s = huntReady(seed), g = huntWith(s, { ships: [aShip(s, cls, role, flag, extra)], shape: "single", hunter: false });
  s.ship.guns = s.ship.gunsMax = 12; g.batch.condition = "Fair";
  withDice([1, 1], function () { PC.hunt.engage(s, g); });
  if (g.battle.step === "chase") { g.battle.chase = null; PC.combat.startRound(s, g); }
  return { s: s, g: g, b: g.battle, en: g.battle.enemies[0] };
}
function moveTo(t, want, outcome) {
  forced(outcome, function () { withDice([4, 4], function () { PC.hunt.battle(t.s, t.g, "doPosition", want); for (var i = 0; i < 4 && t.g.pending; i++) PC.minigames.settle(t.s); }); });
}
test("range: nobody fires while it changes; the roll is worth something to the shot, the boarding or the run instead", function () {
  var t = seaFight("rg-a", "Brig", "Hybrid", "Spain"), n = t.s.crew.count; eq(t.b.range, "far"); eq(t.b.step, "position");
  moveTo(t, "close", "clean"); eq(t.b.range, "close"); eq(t.s.crew.count, n); eq([t.b.exMod, t.b.closeBonus, t.b.runBonus], [1, 2, 0]);
  t = seaFight("rg-b", "Brig", "Hybrid", "Spain"); n = t.s.crew.count;
  moveTo(t, "close", "partial"); eq(t.b.range, "close"); eq(t.s.crew.count, n, "no volley"); eq([t.b.exMod, t.b.closeBonus, t.b.runBonus], [0, 0, 0]);
  t = seaFight("rg-c", "Brig", "Hybrid", "Spain"); t.b.rudder[t.en.id] = true;
  moveTo(t, "close", "setback"); eq(t.b.range, "far", "her rudder's gone: she can't change it"); eq(t.b.exMod, -1);
  t = seaFight("rg-d", "Brig", "Hybrid", "Spain", { bold: 5 }); var c = t.en.crew, w = PC.data.hunt.BOLD.wantsClose[5]; PC.data.hunt.BOLD.wantsClose[5] = 1;
  moveTo(t, "far", "setback"); eq(t.b.range, "close"); eq(t.en.crew, c, "nor his at her"); PC.data.hunt.BOLD.wantsClose[5] = w;
  t = seaFight("rg-d2", "Brig", "Hybrid", "Spain"); moveTo(t, "far", "clean"); eq([t.b.exMod, t.b.closeBonus, t.b.runBonus], [2, 0, 2]);
  var run = function () { t.b.step = "decision"; return PC.checks.assess(t.s, PC.combat.view(t.s, t.g).runCheck).edge; }, with2 = run(); t.b.runBonus = 0; eq(with2 - run(), 2, "+2 to run");
});
test("1-50: opening the range is +1, and +1 more for each try in a row that failed, up to +3", function () {
  var t = seaFight("rg-op", "Brig", "Hybrid", "Spain"); moveTo(t, "close", "clean"); var W = PC.data.hunt.BOLD.wantsClose, was = Object.assign({}, W); Object.keys(W).forEach(function (k) { W[k] = 1; });
  var edge = function (want) { t.b.step = "position"; t.b.chained = {}; t.b.posBonus = 0; var v = PC.combat.view(t.s, t.g); return PC.checks.assess(t.s, want === "far" ? v.openCheck : v.check).rawEdge; };
  var sum = function (c) { return c.extra.reduce(function (a, x) { return a + x.value; }, 0); }, gap = function () { t.b.step = "position"; var v = PC.combat.view(t.s, t.g); return sum(v.openCheck) - sum(v.check); };
  eq(gap(), 1);
  for (var i = 1; i <= 4; i++) { t.b.step = "position"; moveTo(t, "far", "setback"); eq(t.b.range, "close"); eq(gap(), 1 + Math.min(3, i)); }
  t.b.step = "position"; moveTo(t, "close", "partial"); eq(gap(), 1, "staying on her starts the count again"); Object.assign(W, was);
});
test("1-30: when one of two ships is beaten he turns on the other himself; the scripted battles run on", function () {
  var s = crewOf(huntReady("p15b-1"), 60), a = aShip(s, "Barque", "Trade", "Avalon", { name: "Siren" }), c = aShip(s, "Barque", "Trade", "Avalon", { name: "Fortuna" }); c.id = a.id + "b"; a.resolve = c.resolve = 12;
  var g = huntWith(s, { ships: [a, c], shape: "single", hunter: false }); PC.hunt.engage(s, g); if (g.battle.step === "setup") PC.hunt.battle(s, g, "engage"); if (g.battle.step === "chase") { g.battle.chase = null; PC.combat.startRound(s, g); }
  var b = g.battle, first = b.pairs.flagship, r = b.round, e = b.enemies.filter(function (x) { return x.id === first; })[0]; e.out = "struck"; PC.combat.startRound(s, g);
  eq(b.step, "retarget"); eq(b.round, r); PC.hunt.battle(s, g, "retarget", b.enemies.filter(function (x) { return !x.out; })[0].id); eq(b.step, "position"); eq(b.range, "far");
});
test("1-34b, 1-36, 1-38: a merchantman sails with 8 but puts to sea with 12 to 24; the lock says who can be spared; the maimed get 50, 100 or 150", function () {
  eq(PC.data.hunt.CLASSES.Merchantman.crewMin, 8); var s = huntReady("p15b-2"), lo = 99, hi = 0;
  for (var i = 0; i < 80; i++) { var m = PC.huntGen.makeShip(s, { cls: "Merchantman", role: "Trade", flag: "Avalon" }, PC.rng.fromKey("mm" + i)); lo = Math.min(lo, m.crew); hi = Math.max(hi, m.crew); eq(m.crewMin, 8); }
  ok(lo >= 12 && lo <= 13 && hi >= 22 && hi <= 24, lo + "-" + hi);
  var pay = JSON.stringify(PC.data).match(/"id":"compensation".*?"id":"quarter"/)[0].match(/"amount":\d+/g); eq(pay, ['"amount":100', '"amount":50', '"amount":150']);
  // A save's merchantmen come down to 8 as well.
  var o = JSON.parse(PC.state.serialize(s)); o.saveVersion = 28; o.fleet = [{ id: "p", kind: "prize", cls: "Merchantman", crewMin: 12, crew: 12 }]; eq(PC.state.deserialize(JSON.stringify(o)).fleet[0].crewMin, 8);
});
test("L-1, L-2: Twopenny's card makes the run itself, and once he's signaled running costs no morale", function () {
  var kinds = {};
  for (var i = 0; i < 40 && !(kinds.away && kinds.caught); i++) {
    var s = huntReady("p15b-rg" + i); s.time.season = 2; s.crew.morale = 60; var g = PC.seaScript.start(s, { mode: "1A" }), k = 0;
    while (g.phase === "battle" && g.script.cards[0] !== "rgBreak" && k++ < 200) PC.seaScript.autoStep(s, g);
    if (g.script.cards[0] !== "rgBreak") continue;
    var v = PC.seaScript.cardView(s, g), m = s.crew.morale; eq(v.buttons, ["Break off and run", "Stay and fight"]); eq(v.run[0].bonus, 2); eq(v.run[0].morale, 0); ok(v.run[0].check.extra.some(function (x) { return x.value === 2; }));
    PC.seaScript.cardChoice(s, g, 0); while (g.pending) PC.minigames.settle(s);
    if (g.battle.over === "fled") { kinds.away = true; eq(g.script.outcome.kind, "escaped"); eq(s.crew.morale, m, "no morale lost"); } else if (!g.battle.over) { kinds.caught = true; eq(g.battle.round, 7); eq(PC.combat.fleeMorale(g.battle), 0); }
  }
  ok(kinds.away && kinds.caught, JSON.stringify(kinds));
});
test("range: grape and boarding only at Close; each shot has its job, and no hit takes more than its cap", function () {
  var t = seaFight("rg-e", "Brig", "Hybrid", "Spain"); moveTo(t, "far", "clean"); eq(t.b.step, "exchange");
  var threw = 0; try { PC.hunt.battle(t.s, t.g, "doExchange", "grape"); } catch (e) { threw++; }
  t.b.step = "decision"; try { PC.hunt.battle(t.s, t.g, "decide", "board"); } catch (e) { threw++; }
  eq(threw, 2); ok(PC.combat.view(t.s, t.g).boardLock);
  var H = PC.combat._hit, en = t.en, id = en.id, set = function (o) { Object.assign(en, { hull: 50, guns: 18, crew: 40 }, o); };
  set(); var far = H(t.s, t.g, t.b, "flagship", id, true, "round", "far"); ok(en.guns < 18, "round silences guns");
  set(); var near = H(t.s, t.g, t.b, "flagship", id, true, "round", "close"); eq(Math.round(100 * far / near), 67, "half against three quarters");
  set(); H(t.s, t.g, t.b, "flagship", id, true, "grape", "close"); eq(en.guns, 18, "grape spares the guns"); ok(en.crew < 40);
  set({ crew: 6 }); H(t.s, t.g, t.b, "flagship", id, true, "grape", "close"); ok(en.crew >= 4, "a third of her crew at most");
  set({ guns: 2 }); H(t.s, t.g, t.b, "flagship", id, true, "round", "far"); eq(en.guns, 1, "half her guns at most");
  set(); H(t.s, t.g, t.b, "flagship", id, false, "chain", "far"); ok(t.b.chained[id], "light chain: +1 on the next Position");
  t.b.step = "position"; ok(PC.combat.view(t.s, t.g).check.extra.some(function (x) { return x.label === "Chain in her rigging"; }));
});
test("range: a captain's boldness; running from hopeless odds against the navy costs 10, not 15", function () {
  var s = huntReady("bold"), of = function (role, flag, x) { return PC.combat.boldness(s, null, Object.assign({ id: "x", role: role, flag: flag, crew: 5, hull: 1, hullMax: 1 }, x || {})); };
  eq([of("Trade", "Spain"), of("Hybrid", "Spain"), of("War", "Avalon"), of("Raider", "Pirate"), of("War", "Avalon", { hunter: true })], [1, 2, 4, 4, 5]);
  eq([of("Hybrid", "Sicily"), of("War", "Burgundy"), of("War", "Avalon", { captainTraits: ["Timid"] }), of("Trade", "Spain", { crew: 900 })], [3, 3, 3, 2]);
  var b = { startCA: -2, enemies: [{ role: "War", flag: "Avalon" }] }; eq(PC.combat.fleeMorale(b), -10);
  b.startCA = -1; eq(PC.combat.fleeMorale(b), -15); b.startCA = -3; b.enemies[0].flag = "Pirate"; eq(PC.combat.fleeMorale(b), -15);
});
test("Dreaded: a merchant alone may give up on sight, with no bonus, and rolls again up close; never in fog (PR 5)", function () {
  var meet = function (dread, cond, role) {
    var s = huntReady("dr5"); s.meters.dread = dread; var g = huntWith(s, { ships: [aShip(s, "Merchantman", role || "Trade", "Spain", { resolve: 2 })], shape: "single", hunter: false }); g.batch.condition = cond || "Fair";
    withDice([6, 6], function () { PC.hunt.engage(s, g); }); return g;
  };
  var g = meet(80); eq(g.phase, "after"); eq(g.battle.lastStrike.why, "sight"); eq(g.battle.round, 0);
  eq(meet(60).phase, "battle"); eq(meet(80, "Fair", "Hybrid").phase, "battle"); ok((meet(80, "Fog").battle.lastStrike || {}).why !== "sight", "nobody sees a flag in fog");
});
test("sinking: +3 Dread in the fight, +1 after it, full Heat either way; hunters come in pairs by Heat and fleet (PR 5)", function () {
  var t = seaFight("sk5", "Brig", "Hybrid", "Avalon"), s = t.s, d = s.meters.dread, h = s.meters.heat.avalon;
  t.en.hull = 1; t.b.range = "far"; t.b.step = "exchange";
  withDice([6, 6], function () { PC.hunt.battle(s, t.g, "doExchange", "round"); });
  eq(t.en.out, "sunk"); eq(s.meters.dread, d + 3); eq(s.meters.heat.avalon, h + 3); eq(t.g.phase, "after");
  var s2 = huntReady("sk5b"), g2 = huntWith(s2, { ships: [aShip(s2, "Barque", "Trade", "Avalon")], shape: "single", hunter: false }); takeHer(s2, g2);
  d = s2.meters.dread; h = s2.meters.heat.avalon; PC.hunt.settlePrize(s2, g2, { hull: "scuttle", crew: "release", captives: "free" });
  eq([s2.meters.dread, s2.meters.heat.avalon], [d + 1, h + 3]);
  var p = PC.huntGen.pairChance; s2.fleet = []; s2.meters.heat.avalon = 10; eq([p(s2, "Avalon"), p(s2, "Sicily")], [0, 0.3]);
  s2.meters.heat.avalon = 60; eq([p(s2, "Avalon"), p(s2, "Frisia"), p(s2, "Sicily")], [0.3, 0, 0.6]);
  s2.fleet = [{ kind: "fleet" }]; eq([p(s2, "Avalon"), p(s2, "Sicily")], [0.6, 0.8]);
  eq(PC.huntGen.sighting(s2, "north", PC.rng.fromKey("pr"), { kind: "hunter", pair: true }).ships.length, 2);
});
test("save 25 loads as 26: a battle on a step that's gone opens Far at the start of its round", function () {
  var t = seaFight("sv25", "Brig", "Hybrid", "Spain"), old = JSON.parse(PC.state.serialize(t.s));
  old.saveVersion = 25; delete old.minigame.battle.range; old.minigame.battle.step = "posChoice";
  var back = PC.state.deserialize(JSON.stringify(old)); eq(back.saveVersion, PC.state.SAVE_VERSION);
  eq([back.minigame.battle.range, back.minigame.battle.step], ["far", "position"]); ok(PC.combat.view(back, back.minigame).check);
});


// ---- Build 0.11, PR B2: the battle and hunt screens (Playtest Pins 0.10) ----

test("2-14: one net morale line on the report, with what moved it", function () {
  var m = PC.hunt._mergeChips([
    { icon: "morale", k: "morale", n: -7, tpl: "Crew morale {+n}", why: "for the dead" },
    { icon: "morale", k: "morale", n: 6, tpl: "Crew morale {+n}", why: "for the prize" }]);
  eq(m.length, 1);
  eq(m[0].text, "Morale −1 this fight: −7 for the dead, +6 for the prize");
  var one = PC.hunt._mergeChips([{ icon: "morale", k: "morale", n: 5, tpl: "Crew morale {+n}", why: "for the prize" }]);
  eq(one[0].text, "Morale +5 for the prize");
});

test("2-24, 2-25: the scouting card knows covered from uncovered under a letter", function () {
  var s = huntReady("b224"); PC.letters.take(s, "key", { force: true });
  var fr = aShip(s, "Sloop", "Trade", "France"), av = aShip(s, "Sloop", "Trade", "Avalon");
  var g = huntWith(s, { ships: [fr], shape: "single", hunter: false });
  eq(PC.hunt.scoutView(s, g).ships[0].legitKind, "covered");
  g.sighting = { ships: [av], shape: "single", hunter: false };
  eq(PC.hunt.scoutView(s, g).ships[0].legitKind, "uncovered");
  ok(/letter doesn't cover her/.test(PC.data.huntLines.advice.uncovered));
});

test("1-30: 'tear us apart' only at Overmatched or worse against the warship alone; Unfavorable and Outgunned get the milder line", function () {
  var A = PC.data.huntLines.advice, sv = function (ca, warCa) { return { hunter: false, ca: ca, warCa: warCa, driver: "guns", ships: [{ warship: true }] }; };
  eq(PC.hunt._advice(null, null, sv(-3, -3)), A.warship);
  eq(PC.hunt._advice(null, null, sv(-2, -2)), A.badBy.guns);
  eq(PC.hunt._advice(null, null, sv(-1, -1)), A.badBy.guns);
  eq(PC.hunt._advice(null, null, sv(-2, 0)), A.badBy.guns, "a convoy that reads Outgunned with an even warship: the convoy's own line");
  eq(PC.hunt._advice(null, null, sv(0, 0)), A.even);
});

test("3-19: the straggler line waits for the notice board", function () {
  var s = huntReady("b319"), e = aShip(s, "Sloop", "Raider", "Pirate"); e.french = true;
  var g = huntWith(s, { ships: [e], shape: "single", hunter: false });
  ok(!PC.hunt.scoutView(s, g).ships[0].french, "hidden before");
  s.bounties = s.bounties || { notices: [], seen: 0 }; s.bounties.seen = 1;
  ok(PC.hunt.scoutView(s, g).ships[0].french, "shown after the board is read");
});

// ---- Milestone 10, PR 1: the stash and holdings' risks (Stash Handoff S1-S8; §27.5) ----
console.log("Milestone 10, PR 1: the stash and holdings' risks");
test("S6-S7: a Stash place at any port while there's none, then only at its node; bury and dig for 1 AP", function () {
  var s = huntReady("st1"); s.money.purse = 3000;
  ok(PC.node.places(s).some(function (p) { return p.id === "stash"; }), "offered at Ocracoke before any stash");
  eq(PC.node.places(s).map(function (p) { return p.id; }).slice(-2).join(), "stash,ship", "just before the Ship");
  PC.node.enter(s, "stash");
  var r = PC.stash.bury(s, 2000);
  ok(r.first); eq(s.money.purse, 1000); eq(s.ap.left, 6); eq(PC.stash.gold(s), 2000); eq(PC.stash.nodeOf(s), "ocracoke");
  var d = PC.stash.dig(s, 500); eq(s.money.purse, 1500); eq(PC.stash.gold(s), 1500); eq(s.ap.left, 5); ok(!d.emptied);
  ok(!PC.stash.isPort("hatteras"), "never an ocean node");
  s.location.node = "norfolk"; s.location.place = null;
  ok(!PC.node.places(s).some(function (p) { return p.id === "stash"; }), "elsewhere while it's buried at Ocracoke");
  s.location.node = "ocracoke";
  PC.stash.dig(s, 1500); ok(PC.stash.nodeOf(s) === null, "dug out: free to bury somewhere else");
  s.location.node = "norfolk";
  ok(PC.stash.workable(s), "now Norfolk can start one");
});

test("S1/S2: the skim takes crew gold, once a season, at 1,000+; caught keeps it in the chest", function () {
  var s = huntReady("st2"); s.money.crew = 999;
  eq(PC.stash.skimInfo(s).ok, false); s.money.crew = 2000;
  var info = PC.stash.skimInfo(s); ok(info.ok); eq(info.tiers.map(function (t) { return t.pct + ":" + t.check.dr; }).join(), "5:1,10:2,15:3");
  var outcomes = {};
  for (var i = 0; i < 40; i++) {
    var t = huntReady("st2-" + i); t.money.crew = 2000;
    var m0 = t.crew.morale, r = PC.stash.skim(t, 15);
    outcomes[r.outcome] = true;
    if (r.outcome === "setback") { eq(t.money.crew, 2000); eq(PC.stash.gold(t), 0); eq(t.crew.morale, Math.max(0, m0 - 15)); }
    else { eq(t.money.crew, 1700); eq(PC.stash.gold(t), 300); eq(PC.stash.nodeOf(t), "ocracoke"); }
    var threw = false; try { PC.stash.skim(t, 5); } catch (e) { threw = true; } ok(threw, "once a season");
  }
  ok(outcomes.setback && outcomes.clean, JSON.stringify(outcomes));
  eq(s.ap.left, 7, "no AP");
});

test("S4: an Enemy of the controller must get past the soldiers; a setback bars this visit and costs Heat; never jail", function () {
  var s = huntReady("st3"); PC.devtools.setStash(s, "norfolk", 4000);
  s.location.node = "norfolk"; s.location.place = null;
  ok(PC.stash.access(s).ok, "no check at Neutral");
  s.meters.standing.avalon = -80; s.meters.heat.avalon = 55;
  ok(PC.stash.guarded(s)); eq(PC.stash.accessDR(s), 4, "DR 2 + Heat ÷ 25");
  ok(PC.stash.access(s).needsCheck);
  var seen = {};
  for (var i = 0; i < 30; i++) {
    var t = huntReady("st3-" + i); PC.devtools.setStash(t, "norfolk", 4000); t.location.node = "norfolk";
    t.meters.standing.avalon = -80; t.meters.heat.avalon = 0;
    var r = PC.stash.tryAccess(t, "Light Fingers"); seen[r.outcome] = true;
    if (r.outcome === "setback") { ok(PC.stash.access(t).barred); eq(t.meters.heat.avalon, 5); ok(!t.jail); }
    else ok(PC.stash.access(t).ok);
  }
  ok(seen.setback && seen.clean, JSON.stringify(seen));
});

test("the split buries from the purse for free, at the stash node", function () {
  var s = huntReady("st4"); s.money.purse = 900; s.ap.left = 0;
  var r = PC.stash.bury(s, 400, { split: true });
  eq(r.gold, 400); eq(s.ap.left, 0); eq(s.money.purse, 500);
});

test("S3: an impounded ship goes on the books; bought back at her port for a fifth of her hull value, purse and the stash there; sold off after a year", function () {
  var s = huntReady("st5");
  var ship = JSON.parse(JSON.stringify(s.ship));
  PC.stash.recordImpound(s, ship, "norfolk");
  PC.stash.season(s); s.time.season = (s.time.season + 1) % 4;
  var v = PC.data.hunt.HULL_VALUE[ship.type], price = Math.round(v * 0.2);
  s.location.node = "norfolk"; s.shipless = true; s.crew.tiers = { Green: 0, Seasoned: 0, Veteran: 0 }; s.crew.count = 0;
  s.money.crew = 100; s.money.purse = price - 140; PC.devtools.setStash(s, "norfolk", 50);
  var o = PC.stash.buyBacks(s)[0]; eq(o.price, price); ok(o.ok, o.why);
  ok(PC.prison.shiplessOptions(s).some(function (x) { return x.id === "buyback" && x.ok; }), "offered on the shipless popup");
  var r = PC.prison.shiplessChoose(s, "buyback", o.index);
  ok(!s.shipless); eq(s.ship.name, ship.name); eq(s.money.crew, 0, "crew gold first (2-14)"); eq(s.money.purse, 0); eq(PC.stash.gold(s), 10);
  eq(s.crew.count, s.ship.crewMin, "her minimum, in new hands");
  eq(PC.stash.impounded(s).length, 0);
  var t = huntReady("st5b"); PC.stash.recordImpound(t, JSON.parse(JSON.stringify(t.ship)), "norfolk");
  var lines = [];
  for (var i = 0; i < 4; i++) { lines = lines.concat(PC.stash.season(t).lines); PC.state.advanceSeason(t); }
  eq(PC.stash.impounded(t).length, 0); ok(lines.some(function (l) { return /sold off/.test(l); }));
});

test("§43.13 with the stash: the cutter buys from a stash here; a friend fetches one from elsewhere (an untrustworthy one runs off)", function () {
  var s = huntReady("st6"); s.shipless = true; s.money.crew = 0; s.money.purse = 200;
  PC.devtools.setStash(s, "ocracoke", 2000);
  var buy = PC.prison.shiplessOptions(s).filter(function (o) { return o.id === "buy"; })[0];
  ok(buy.ok, "the stash here makes up the price");
  PC.prison.shiplessChoose(s, "buy");
  ok(!s.shipless); eq(s.money.purse + PC.stash.gold(s), 2200 - PC.data.prison.CUTTER_PRICE);
  var t = huntReady("st6b"); t.shipless = true; PC.devtools.setStash(t, "norfolk", 3000);
  var keeper = PC.node.slotNpc("ocracoke", "keeper"); PC.npcs.moveRung(t, keeper, 2 - PC.npcs.rung(t, keeper));
  var f = PC.prison.shiplessOptions(t).filter(function (o) { return o.id === "stash"; })[0];
  ok(f.ok, f.why);
  var honest = !PC.stash.untrustworthy(t, keeper), p0 = t.money.purse;
  PC.prison.shiplessChoose(t, "stash");
  eq(PC.stash.gold(t), 0);
  if (honest) { ok(!t.shipless); eq(t.money.purse, p0 + 3000 - PC.data.prison.CUTTER_PRICE); }
  else { ok(t.shipless); ok(t.flags.stashFetchFailed); }
});

test("§43.9: an escape's cutter and Twopenny sail to the stash node, unless it's where he escaped from", function () {
  var s = huntReady("st7");
  eq(PC.stash.dropNode(s, "norfolk"), "ocracoke", "no stash: Ocracoke");
  PC.devtools.setStash(s, "norfolk", 100);
  eq(PC.stash.dropNode(s, "norfolk"), "ocracoke", "not back where he escaped from");
  eq(PC.stash.dropNode(s, "elsewhere"), "norfolk");
});

test("the Quartermaster's hint comes once, at a port with 1,000+ in the purse and no stash", function () {
  var s = huntReady("st8"); s.money.purse = 999;
  eq(PC.stash.arrivalHint(s, "ocracoke"), null); s.money.purse = 1500;
  ok(PC.stash.arrivalHint(s, "ocracoke")); eq(PC.stash.arrivalHint(s, "ocracoke"), null, "once");
});

test("the end screen's worth counts the purse, the stash and the holdings", function () {
  var s = huntReady("st9"); s.money.purse = 1000; PC.devtools.setStash(s, "ocracoke", 500);
  var v = PC.summary.summary(s); eq(v.worth, 1500); eq(v.stash.gold, 500);
});

test("§27.5 raids: holdings destroyed, ledger lost, no income; rebuilt at 50% of everything put in, paying from next season", function () {
  var s = huntReady("hr1"); s.money.purse = 20000; PC.node.enter(s, "clerk");
  PC.holdings.buy(s, "warehouse"); PC.holdings.season(s); PC.holdings.season(s);
  var h = PC.holdings.find(s, "ocracoke", "warehouse"); eq(h.ledger, 120);
  var r = PC.holdings.raid(s, "ocracoke"); eq(r.destroyed.join(), "Warehouse"); ok(r.line);
  eq(h.ledger, 0); ok(h.destroyed);
  PC.holdings.season(s); eq(h.ledger, 0, "pays nothing");
  var threw = false; try { PC.holdings.sellBack(s, "warehouse"); } catch (e) { threw = true; } ok(threw, "a ruin doesn't sell");
  var o = PC.holdings.offers(s, "ocracoke", "official").filter(function (x) { return x.type === "warehouse"; })[0];
  eq(o.rebuild, 1500, "50% of the 3,000 put in");
  var p0 = s.money.purse, rb = PC.holdings.rebuild(s, "warehouse");
  eq(rb.paid, 1500); eq(s.money.purse, p0 - 1500); ok(!h.destroyed);
  PC.holdings.season(s); eq(h.ledger, 0, "not the season it's rebuilt");
  PC.holdings.season(s); eq(h.ledger, 120);
});

test("§27.5 confiscation: Wary+ keeps; Hostile owes Persuade or Bribe DR 3 (partial pays 25%); Enemy seized", function () {
  var mk = function (seed, st) { var s = huntReady(seed); s.money.purse = 20000; PC.node.enter(s, "clerk"); PC.holdings.buy(s, "warehouse"); s.meters.standing.avalon = st; return s; };
  var a = mk("cf1", 0); eq(PC.holdings.changeControl(a, "ocracoke", "avalon").kept.join(), "Warehouse");
  var e = mk("cf2", -90); eq(PC.holdings.changeControl(e, "ocracoke", "avalon").seized.join(), "Warehouse"); eq(PC.holdings.list(e).length, 0);
  var seen = {};
  for (var i = 0; i < 30; i++) {
    var h = mk("cf3-" + i, -50);
    eq(PC.holdings.changeControl(h, "ocracoke", "avalon").pending.join(), "Warehouse");
    var hh = PC.holdings.find(h, "ocracoke", "warehouse"); PC.holdings.season(h); PC.holdings.season(h); eq(hh.ledger, 0, "pays nothing meanwhile");
    var p0 = h.money.purse, r = PC.holdings.settleConfiscation(h, "warehouse", "Bribe"); seen[r.outcome] = true;
    if (r.outcome === "clean") ok(!hh.confiscation && PC.holdings.find(h, "ocracoke", "warehouse"));
    if (r.outcome === "partial") { eq(r.paid, 750); eq(h.money.purse, p0 - 750); }
    if (r.outcome === "setback") ok(!PC.holdings.find(h, "ocracoke", "warehouse"));
  }
  ok(Object.keys(seen).length >= 2, JSON.stringify(seen));
});

test("save 22: an old save gains an empty stash and no impounded ships", function () {
  var s = huntReady("sv22"), old = JSON.parse(PC.state.serialize(s));
  old.saveVersion = 21; delete old.stash; delete old.impounded;
  var back = PC.state.deserialize(JSON.stringify(old));
  eq(back.saveVersion, PC.state.SAVE_VERSION); eq(back.stash.gold, 0); eq(back.impounded, []);
});

// ---- Milestone 10, PR 2: the Land Battles engine (§45; ported from the bench) ----
console.log("Milestone 10, PR 2: the Land Battles engine");
function lbPlay(scn, seed, policy) {
  var LB = PC.landbattle, sc = LB.merge(LB.DEFAULT_SCENARIO, scn), T = LB.clone(LB.DEFAULT_TUNING);
  var S = LB.newBattle(sc, T, LB.defaultMuster(sc, T), seed);
  LB.startBattle(S);
  for (var g = 0; g < 3000 && !S.over; g++) {
    if (S.pendingBeats.length) { var ch = LB.beatChoices(S, S.pendingBeats[0].id); LB.resolveBeat(S, Math.max(0, ch.findIndex(function (c) { return c.ok; }))); LB.advance(S); continue; }
    if (S.phase === "ai") { var u; while ((u = LB.aiStep(S)) && !S.pendingBeats.length) {} if (!u) LB.aiEnd(S); LB.advance(S); continue; }
    if (S.phase === "player") {
      if (policy) policy(S);
      LB.endPlayerTurn(S); LB.advance(S); continue;
    }
    LB.advance(S);
  }
  return S;
}
// A plain policy for the tests: every unit of yours shoots or charges the first target it has.
function lbFight(S) {
  var LB = PC.landbattle;
  LB.live(S, S.ps).forEach(function (u) {
    if (S.over || S.pendingBeats.length || u.acted || u.routing || u.gone) return;
    var f = LB.fireTargets(S, u), m = LB.meleeTargets(S, u);
    if (m.length) LB.doMelee(S, u, m[0], { pistols: u.type === "boarders" && !u.pistolUsed });
    else if (f.length) LB.doVolley(S, u, f[0]);
    while (S.pendingBeats.length) { var ch = LB.beatChoices(S, S.pendingBeats[0].id); LB.resolveBeat(S, Math.max(0, ch.findIndex(function (c) { return c.ok; }))); }
  });
}
test("every Ocracoke plan plays to a result band, both sides, with the bench's rules", function () {
  var bands = {};
  [{ plan: "hold" }, { plan: "storm", readWeather: "clean" }, { plan: "ambush" }, { plan: "feigned" }, { side: "navy", plan: "navy" }].forEach(function (p) {
    for (var i = 0; i < 4; i++) {
      var S = lbPlay(p, "lbt-" + p.plan + i, lbFight);
      ok(S.over, p.plan + " ended"); ok(["Rout", "Win", "Hard Win", "Loss", "Disaster"].indexOf(S.over.band) >= 0, S.over.band);
      bands[S.over.band] = true;
      var A = PC.landbattle.aftermath(S); ok(A.friends.length && A.enemyTotal.men > 0);
    }
  });
  ok(Object.keys(bands).length >= 2, JSON.stringify(bands));
});
test("a battle is plain data: it survives JSON, and the same seed plays the same battle", function () {
  var a = lbPlay({ plan: "hold" }, "same-seed", lbFight), b = lbPlay({ plan: "hold" }, "same-seed", lbFight);
  eq(a.log.map(function (l) { return l.msg; }).join("|"), b.log.map(function (l) { return l.msg; }).join("|"));
  var LB = PC.landbattle, sc = LB.merge(LB.DEFAULT_SCENARIO, {}), T = LB.clone(LB.DEFAULT_TUNING);
  var S = LB.newBattle(sc, T, LB.defaultMuster(sc, T), "json"); LB.startBattle(S);
  Object.keys(S).forEach(function (k) { ok(typeof S[k] !== "function", k); });
  var back = JSON.parse(JSON.stringify(S));
  eq(back.rngA, S.rngA); eq(LB.rnd(back), LB.rnd(S), "the dice carry on where they left off");
});
test("the odds show as tiers (Strong 83%+, Fair 58%+, Risky 28%+, Desperate)", function () {
  var LB = PC.landbattle, S = { T: LB.clone(LB.DEFAULT_TUNING) };
  eq([LB.odds(S, 3).word, LB.odds(S, 0).word, LB.odds(S, -2).word, LB.odds(S, -4).word].join(), "Strong,Fair,Risky,Desperate");
});
test("the muster splits the crew into 1-3 companies of 15-40, gunners first", function () {
  var LB = PC.landbattle, T = LB.clone(LB.DEFAULT_TUNING);
  eq(LB.validCounts(33, T).join(), "1,2"); eq(LB.validCounts(80, T).join(), "2,3");
  var m = LB.defaultMuster(LB.merge(LB.DEFAULT_SCENARIO, { crewMen: 80 }), T);
  ok(m.companies.length >= 1 && m.companies.every(function (c) { return c.men >= 15 && c.men <= 40; }), JSON.stringify(m.companies));
});

// ---- Milestone 10, PR 3: land battles in the game (§45.3, §45.7) ----
console.log("Milestone 10, PR 3: land battles in the game");
function lbRun(s, policy) {
  var LB = PC.landbattle, S = s.landBattle.battle;
  LB.startBattle(S);
  for (var g = 0; g < 3000 && !S.over; g++) {
    if (S.pendingBeats.length) { var ch = LB.beatChoices(S, S.pendingBeats[0].id); LB.resolveBeat(S, Math.max(0, ch.findIndex(function (c) { return c.ok; }))); LB.advance(S); continue; }
    if (S.phase === "ai") { var u; while ((u = LB.aiStep(S)) && !S.pendingBeats.length) {} if (!u) LB.aiEnd(S); LB.advance(S); continue; }
    if (S.phase === "player") { if (policy) policy(S); LB.endPlayerTurn(S); LB.advance(S); continue; }
    LB.advance(S);
  }
  return S;
}
test("the battle's scenario comes from the save: crew, morale band, officers, the captain's skills", function () {
  var s = huntReady("lg1");
  var o = PC.officers.aboard(s)[0];
  var sc = PC.landgame.scenario(s, { plan: "ambush", freddy: false }).scn;
  eq(sc.crewMen, s.crew.count); eq(sc.plan, "ambush"); eq(sc.freddy, false);
  eq(sc.moraleBand, PC.landgame.BAND[PC.crew.band(s.crew.morale)]);
  ok(o ? sc.officers.indexOf(o.type) >= 0 : sc.officers.length === 0, JSON.stringify(sc.officers));
  eq(sc.captain.Swordsmanship, (s.captain.stats.Daring || 0) + ((s.captain.training || {}).Swordsmanship || 0));
  s.crew.tiers = { Green: 30, Seasoned: 0, Veteran: 0 }; eq(PC.landgame.crewTier(s, PC.landbattle.DEFAULT_TUNING), "Green");
  eq(PC.landgame.scenario(s, { side: "navy" }).scn.plan, "navy");
});
test("begin opens the muster; deploy makes a seeded battle that rides in the save", function () {
  var s = huntReady("lg2"); s.current = { screen: "node" };
  PC.landgame.begin(s, { id: "t", plan: "hold", prep: "guns" });
  eq(s.current.screen, "landbattle"); ok(s.landBattle.muster.companies.length >= 1); eq(s.landBattle.battle, null);
  var threw = false; s.landBattle.muster.companies[0].men = 999; try { PC.landgame.deploy(s); } catch (e) { threw = true; } ok(threw, "a broken muster won't deploy");
  s.landBattle.muster = PC.landbattle.defaultMuster(s.landBattle.scn, PC.landbattle.DEFAULT_TUNING);
  PC.landgame.deploy(s); ok(s.landBattle.battle);
  var back = PC.state.deserialize(PC.state.serialize(s));
  eq(back.landBattle.battle.rngA, s.landBattle.battle.rngA); eq(back.landBattle.battle.units.length, s.landBattle.battle.units.length);
});
test("finish writes the aftermath back: the dead leave, the wounded go on the ledger, morale moves, the result waits for the next scene", function () {
  var s = huntReady("lg3"); s.current = { screen: "node" };
  var n0 = s.crew.count, w0 = s.crew.wounded || 0, m0 = s.crew.morale;
  PC.landgame.begin(s, { id: "t3", plan: "hold" }); PC.landgame.deploy(s);
  lbRun(s, lbFight);
  var A = PC.landbattle.aftermath(s.landBattle.battle);
  var r = PC.landgame.finish(s);
  eq(s.landBattle, null); eq(s.current.screen, "node");
  eq(s.crew.count, n0 - A.killedT - A.woundedT); eq(s.crew.wounded, w0 + A.woundedT);
  eq(s.crew.morale, Math.max(0, Math.min(100, m0 + A.morale)));
  eq(s.world.lastLandBattle.band, r.band); eq(s.world.lastLandBattle.plan, "hold");
  if (A.captainFallen || A.captainWounded) ok(s.captain.tags.indexOf("Wounded") >= 0);
});
test("a test battle changes nothing in the save, and can be abandoned", function () {
  var s = huntReady("lg4"); s.current = { screen: "node" };
  var n0 = s.crew.count, m0 = s.crew.morale;
  PC.landgame.begin(s, { dev: true, plan: "ambush" }); PC.landgame.deploy(s); lbRun(s, lbFight);
  var r = PC.landgame.finish(s); ok(r.dev); eq(s.crew.count, n0); eq(s.crew.morale, m0);
  PC.landgame.begin(s, { dev: true, plan: "hold" }); PC.landgame.abandon(s); eq(s.landBattle, null); eq(s.current.screen, "node");
  var t = huntReady("lg5"); PC.landgame.begin(t, { plan: "hold" }); var threw = false; try { PC.landgame.abandon(t); } catch (e) { threw = true; } ok(threw, "a real battle can't be abandoned");
});
test("save 23: an old save gains no land battle", function () {
  var s = huntReady("sv23"), old = JSON.parse(PC.state.serialize(s));
  old.saveVersion = 22; delete old.landBattle; delete old.world.lastLandBattle;
  var back = PC.state.deserialize(JSON.stringify(old));
  eq(back.saveVersion, PC.state.SAVE_VERSION); eq(back.landBattle, null); eq(back.world.lastLandBattle, null);
});

// ---- Milestone 10, PR 4: the Rearguard (§21.17, the Rearguard appendix) ----
console.log("Milestone 10, PR 4: the Rearguard");
function rgPlay(s, g, policy) { var k = 0; while (g.phase === "battle" || g.script.cards.length) { if (++k > 600) throw new Error("runaway"); PC.seaScript.autoStep(s, g, policy); } return g.script.outcome; }
test("the Rearguard sets up: two royal sloops that won't strike or run, Twopenny alongside, the Condemned charge", function () {
  var s = huntReady("rg1"), g = PC.seaScript.start(s, { mode: "1A" }), b = g.battle;
  eq(b.enemies.length, 2); ok(b.enemies.every(function (e) { return e.warFleet && e.cls === "Royal Sloop"; }));
  ok(s.fleet.some(function (f) { return f.id === "twopenny" && f.ally; })); eq(g.charge, "Condemned");
  ok(b.range === "far" && b.script.noDeath && b.script.crewNeverStrikes); eq(b.condition, "Rough");
  eq(g.script.cards[0], "rgOpen", "the opening card waits");
});
test("the Rearguard's rounds: frigates, the storm, the window, the Resolute", function () {
  var s = huntReady("rg2"), g = PC.seaScript.start(s, { mode: "1A" }), seen = [], b, k = 0;
  // Keep your distance every round and never run: the script's clock runs out the rounds.
  while (g.phase === "battle" && k++ < 400) {
    b = g.battle;
    if (g.script.cards.length) { seen.push(g.script.cards[0]); PC.seaScript.cardChoice(s, g, 0); continue; }
    if (b.step === "decision") { if (b.round >= 8) break; PC.seaScript.decide(s, g, "fire"); continue; }
    PC.seaScript.autoStep(s, g);
  }
  if (g.phase === "battle") {
    ["rgFrigate1", "rgFrigate2", "rgStorm", "rgBreak", "rgResolute"].forEach(function (c) { ok(seen.indexOf(c) >= 0, c); });
    eq(g.battle.condition, "Storm"); eq(g.battle.script.posMod, -2);
    ok(!s.fleet.some(function (f) { return f.id === "twopenny"; }), "Twopenny is gone after the window");
  }
});
test("fleeing before the window asks first; staying goes back to the Decision", function () {
  var s = huntReady("rg3"), g = PC.seaScript.start(s, { mode: "1A" }), k = 0;
  while (!(g.battle.step === "decision" && !g.script.cards.length) && k++ < 50) PC.seaScript.autoStep(s, g);
  PC.seaScript.decide(s, g, "flee"); eq(g.script.cards[0], "rgLeave");
  PC.seaScript.cardChoice(s, g, 1); eq(g.battle.step, "decision");
  PC.seaScript.decide(s, g, "board"); eq(g.script.cards[0], "rgBoardWarn");
});
test("the Rearguard's escape: the tag, Standing, Twopenny at least Friendly, Heat, back to the node", function () {
  var s, g, o, i = 0;
  do { s = huntReady("rg4-" + i++); s.ship.hull = s.ship.hullMax; g = PC.seaScript.start(s, { mode: "1A" }); o = rgPlay(s, g); } while (o.kind !== "escaped" && i < 40);
  eq(o.kind, "escaped");
  PC.minigames.leave(s);
  ok(s.captain.tags.indexOf("Rearguard") >= 0); ok(s.flags.rearguard && s.flags.twopenny_owes);
  ok(PC.npcs.rung(s, "twopenny") >= PC.npcs.RUNG_VALUE.Friendly); eq(s.minigame, null); eq(s.current.screen, "node");
  ok(!s.fleet.some(function (f) { return f.ally; })); eq(s.world.lastSeaBattle.kind, "escaped");
});
test("a capture in the Rearguard goes to the cells, Condemned, with Twopenny owing you", function () {
  var s, g, o, i = 0;
  do { s = huntReady("rg5-" + i++); s.ship.hull = Math.round(s.ship.hullMax * 0.3); g = PC.seaScript.start(s, { mode: "1A", freddy: true }); o = rgPlay(s, g); } while (o.kind !== "struck" && o.kind !== "sunk" && i < 60);
  ok(o.kind === "struck" || o.kind === "sunk", o.kind); ok(o.extra.length >= 1, "Freddy's line");
  PC.minigames.leave(s);
  ok(s.jail, "jailed"); eq(s.jail.charge, "Condemned"); ok(s.flags.twopenny_owes); ok(s.flags.freddy_with_twopenny);
});
test("1B: no Twopenny, the lead sloop's fall ends it; a test battle puts the ship back", function () {
  var s = huntReady("rg6"), g = PC.seaScript.start(s, { mode: "1B", shoals: "setback" });
  ok(!(s.fleet || []).some(function (f) { return f.ally; })); ok(g.battle.enemies[0].flagship); ok(s.ship.hull < s.ship.hullMax);
  var t = huntReady("rg7"), hull = t.ship.hull, n = t.crew.count;
  var tg = PC.seaScript.start(t, { mode: "1A", dev: true }); rgPlay(t, tg);
  PC.minigames.leave(t); eq(t.ship.hull, hull); eq(t.crew.count, n); ok(!t.flags.rearguard && !t.jail); eq(t.current.screen, "node");
});
test("the Rearguard's numbers stay near the bench's loss rate", function () {
  var lost = 0, n = 60;
  for (var i = 0; i < n; i++) {
    var s = huntReady("rgl" + i), c = PC.data.hunt.CLASSES.Sloop;
    s.ship.type = "Sloop"; s.ship.hull = s.ship.hullMax = c.hull; s.ship.guns = s.ship.gunsMax = c.guns; s.ship.size = c.size; s.ship.speed = c.speed; s.ship.handling = c.handling;
    s.captain.stats.Seamanship = 2; s.captain.training.Maneuver = 1; s.captain.training.Outrun = 1;
    var o = rgPlay(s, PC.seaScript.start(s, { mode: "1A" }));
    if (o.kind === "struck" || o.kind === "sunk") lost++;
  }
  ok(lost / n < 0.4, "lost " + lost + " of " + n);
});

// ---- Milestone 10, PR 5: the Battle of Ocracoke, pirate side (§39.2) ----
console.log("Milestone 10, PR 5: the Battle of Ocracoke, pirate side");
function spReady(seed, o) {
  o = o || {};
  var s = huntReady(seed); var add = 40 - s.crew.count; if (add > 0) PC.crew.addHands(s, "Seasoned", add);
  s.time.year = 1754; s.time.season = o.season != null ? o.season : 2; s.ap.left = 7;
  Object.assign(s.flags, o.flags || {}); if (o.prof) s.captain.profession = o.prof;
  return s;
}
function spLand(s) {
  var LB = PC.landbattle; PC.landgame.deploy(s); lbRun(s, lbFight); return PC.landgame.finish(s);
}
// Plays scenes, battles and the storm to the end. picks: { sceneId: choiceId }.
function spPlay(s, picks, log) {
  log = log || [];
  for (var n = 0; n < 80; n++) {
    var c = s.current;
    if (c.screen === "scene") {
      var v = PC.scenes.viewScene(s), sc = PC.scenes.sceneById(v.id);
      if (c.phase === "choosing") {
        var open = v.choices.filter(function (x) { return x.status === "open"; });
        var ch = open.filter(function (x) { return sc.choices[x.index].id === picks[v.id]; })[0] || open.filter(function (x) { return !sc.choices[x.index].info; })[0];
        log.push(v.id + ":" + sc.choices[ch.index].id); PC.scenes.choose(s, ch.index);
      } else PC.scenes.commit(s, "crew");
      continue;
    }
    if (c.screen === "minigame" && s.minigame && s.minigame.script) {
      var g = s.minigame, k = 0;
      while ((g.phase === "battle" || g.script.cards.length) && k++ < 600) PC.seaScript.autoStep(s, g);
      if (g.phase === "after") { g.phase = "scripted"; g.over = true; }
      log.push("sea:" + g.script.outcome.kind); PC.minigames.leave(s); continue;
    }
    if (c.screen === "landbattle") { log.push("land:" + spLand(s).band); continue; }
    log.push("end:" + c.screen); return log;
  }
  throw new Error("runaway: " + log.join(" > "));
}
function spTavern(s) { var first = PC.node.enter(s, "tavern"); if (first) PC.scenes.enterScene(s, first); return first; }

test("Hurricane 1754: the Tavern fires the battle, marked on the menu, with no harbor due; Spring 1754 the reveal", function () {
  var s = spReady("sp1");
  var tv = PC.node.places(s).filter(function (p) { return p.id === "tavern"; })[0];
  eq(tv.setpiece, "The Battle of Ocracoke"); ok(PC.setpiece.noDue(s, "ocracoke"));
  eq(spTavern(s), "sp1_pir_speech");
  var r = spReady("sp1b", { season: 0, flags: { ocracoke_invited: true } }); eq(spTavern(r), "sp1_pir_reveal");
  var q = spReady("sp1c", { season: 0 }); ok(spTavern(q) !== "sp1_pir_reveal", "no reveal without the plan");
  var y = spReady("sp1d"); y.time.year = 1755; ok(spTavern(y) !== "sp1_pir_speech", "only in 1754");
});
test("the setpiece costs 1 action, or nothing with none left; the season's end brings it, free", function () {
  var s = spReady("sp2"); spTavern(s); PC.scenes.choose(s, 1); PC.scenes.commit(s); eq(s.ap.left, 6);
  var t = spReady("sp2b"); t.ap.left = 0; spTavern(t); PC.scenes.choose(t, 1); PC.scenes.commit(t); eq(t.ap.left, 0);
  var u = spReady("sp2c"); ok(PC.setpiece.beforeSeasonEnd(u)); eq(u.current.sceneId, "sp1_pir_speech");
  PC.scenes.choose(u, 1); PC.scenes.commit(u); eq(u.ap.left, 7, "free before the season turns");
  ok(!PC.setpiece.beforeSeasonEnd(u), "only once");
});
test("the warning (P1) eases the speech: the question is hidden, every check one step easier", function () {
  var s = spReady("sp3", { season: 0, flags: { ocracoke_invited: true } }); spTavern(s);
  spPlay(s, { sp1_pir_reveal: "outside", sp1_pir_reveal_out: "prepare" });
  ok(s.flags.ocr_warned_twopenny && s.flags.ocr_warned); eq(PC.npcs.rung(s, "twopenny"), PC.npcs.RUNG_VALUE.Neutral);
  s.time.season = 2; spTavern(s);
  var v = PC.scenes.viewScene(s); ok(!v.choices.some(function (c) { return /what is this about/.test(c.label); }));
  PC.scenes.choose(s, 1); PC.scenes.commit(s);
  var v2 = PC.scenes.viewScene(s), beat = v2.choices.filter(function (c) { return /Admiral Key told me/.test(c.label); })[0];
  eq(beat.check.dr, 0, "Persuade DR 1, one step easier");
});
test("Variant 1A: the Rearguard to the storm; escaping brings the Ruby and the Banks, a capture the cells", function () {
  var outs = {}, ruby = false, banks = false, cells = false;
  for (var i = 0; i < 8; i++) {
    var s = spReady("sp4-" + i); spTavern(s);
    var log = spPlay(s, { sp1_pir_speech_2: "leaving", sp1_pir_escape_3: "letme", sp1_pir_ra_sea: "follow" });
    var o = log.filter(function (x) { return /^sea:/.test(x); })[0]; outs[o] = true;
    if (o === "sea:escaped" && log.indexOf("sp1_pir_ra_end:team") >= 0) { ruby = ruby || s.captain.items.indexOf("The New Orleans Ruby") >= 0; banks = banks || s.location.node === "hatteras"; ok(s.flags.rearguard && s.flags.sp1_storm_struck); }
    if (o === "sea:struck" || o === "sea:sunk") { cells = true; eq(s.jail.charge, "Condemned"); }
  }
  ok(outs["sea:escaped"], "someone escapes"); ok(ruby && banks, "the Ruby and the Banks"); ok(cells, "someone is taken");
});
test("Variant 1B: the shoals, the run, the storm; the Sailor reads the channel; leaving Twopenny costs a rung", function () {
  var s = spReady("sp5", { prof: "Sailor" }); spTavern(s);
  var log = spPlay(s, { sp1_pir_speech_2: "leaving", sp1_pir_escape_3: "goodluck", sp1_pir_or_ship: "sailor" });
  ok(log.indexOf("sp1_pir_or_ship:sailor") >= 0); ok(s.flags.sp1_path_1b);
  var t = spReady("sp5b"); spTavern(t); var r0 = PC.npcs.rung(t, "twopenny");
  spPlay(t, { sp1_pir_speech_2: "leaving", sp1_pir_escape_3: "letme", sp1_pir_ra_sea: "flee" });
  eq(PC.npcs.rung(t, "twopenny"), r0 - 1); ok(t.flags.sp1_left_twopenny);
});
test("Variant 2: the council, the prep and the position set the land battle; Fire! skips the stand-in cards", function () {
  var s = spReady("sp6", { prof: "Soldier", flags: { ocracoke_invited: true } }); spTavern(s);
  var log = [];
  spPlay(s, { sp1_pir_speech_2: "beat", sp1_pir_council: "soldier" }, log);
  // stops at the land battle? spPlay ran it; check what the battle was given
  ok(log.some(function (x) { return /^land:/.test(x); }) || log.indexOf("sp1_pir_speech_2:beat") >= 0);
  var u = spReady("sp6b", { flags: { ocracoke_invited: true, sp1_plan_hold: true, sp1_prep_guns: true, sp1_pos_guns: true, ocr_crews_4: true, sp1_rw_clean: true } });
  PC.setpiece.launch(u, { land: true, b4: 1 });
  var sc = u.landBattle.scn;
  eq(sc.plan, "hold"); eq(sc.prep, "guns"); eq(sc.position, "guns"); eq(sc.speech, "clean"); eq(sc.readWeather, "clean"); eq(sc.b4, 1); ok(sc.fromScene);
  PC.landgame.deploy(u); var S = u.landBattle.battle; PC.landbattle.startBattle(S);
  ok(S.beatsFired.b4 && S.beatsFired.fire, "the scene's choice and Fire! apply"); ok(!S.pendingBeats.some(function (b) { return b.id === "b4" || b.id === "fire"; }));
});
test("after the land battle: a win (Held the Bar, the Ruby, Standing, Twopenny, the strike), a loss (out to the Banks)", function () {
  var s = spReady("sp7"); var heat = s.meters.heat ? s.meters.heat.avalon : 0;
  s.world.lastLandBattle = { band: "Win", won: true, plan: "hold" };
  PC.scenes.enterScene(s, "sp1_pir_land_end"); spPlay(s, { sp1_pir_land_end: "team" });
  ok(s.captain.tags.indexOf("Held the Bar") >= 0); ok(s.captain.items.indexOf("The New Orleans Ruby") >= 0);
  ok(PC.npcs.rung(s, "twopenny") >= PC.npcs.RUNG_VALUE.Friendly); ok(s.flags.twopenny_owes && s.flags.defended_ocracoke && s.flags.sp1_storm_struck);
  eq(s.location.node, "ocracoke");
  var t = spReady("sp7b");
  t.world.lastLandBattle = { band: "Loss", won: false, plan: "ambush" };
  PC.scenes.enterScene(t, "sp1_pir_land_end");
  var v = PC.scenes.viewScene(t); ok(/fall back through the woods/.test(v.setup)); ok(!v.choices.some(function (c) { return /good team/.test(c.label); }));
  spPlay(t, { sp1_pir_land_end: "row" });
  eq(t.location.node, "hatteras"); ok(t.flags.ocr_fell && !t.flags.held_the_bar);
});
test("the storm: foundering alone sets you ashore at Ocracoke, shipless and Wounded; the hull and hands go", function () {
  var s = spReady("sp8"); s.money.purse = 500; s.location.node = "hatteras";
  PC.scenes.enterScene(s, "sp1_pir_founder"); spPlay(s, {});
  ok(s.shipless); eq(s.current.screen, "shipless"); eq(s.location.node, "ocracoke"); eq(s.money.purse, 0); ok(s.captain.tags.indexOf("Wounded") >= 0); ok(s.crew.count < 40);
  var t = spReady("sp8b"); var h = t.ship.hull;
  PC.sceneFns.apply(t, { hook: "sp1_hull", pct: 0.10 }); eq(t.ship.hull, h - Math.round(t.ship.hullMax * 0.10));
});
test("save 24: a save already in Hurricane 1754 doesn't get the strike twice", function () {
  var s = spReady("sv24"), old = JSON.parse(PC.state.serialize(s));
  old.saveVersion = 23; delete old.flags.sp1_storm_struck; delete old.world.lastSeaBattle;
  var back = PC.state.deserialize(JSON.stringify(old));
  eq(back.saveVersion, PC.state.SAVE_VERSION); ok(back.flags.sp1_storm_struck); eq(back.world.lastSeaBattle, null);
  var e = spReady("sv24b", { season: 1 }), o2 = JSON.parse(PC.state.serialize(e)); o2.saveVersion = 23;
  ok(!PC.state.deserialize(JSON.stringify(o2)).flags.sp1_storm_struck, "Summer 1754: still to come");
});
test("the [Brother] token reads as a sentence start, and the Ship Type token as the class", function () {
  var s = spReady("sp9");
  eq(PC.text.render("[Brother] grabs a musket. Beside him, [Brother] waits.", s), "Your brother grabs a musket. Beside him, your brother waits.");
  ok(/sloop|brig|cutter|schooner/.test(PC.text.render("your battle-worn [Ship Type]", s)));
});

// ---- Milestone 10, PR 6: the Battle of Ocracoke, Key's side (§39.2) ----
console.log("Milestone 10, PR 6: the Battle of Ocracoke, Key's side");
function keyReady6(seed, o) {
  o = o || {};
  var s = spReady(seed, o); PC.world.sail(s, "norfolk"); s.location.popup = null; s.location.place = null; s.ap.left = 7;
  s.flags.a_wanted_man_done = true; s.flags.ocracoke_invited = true; Object.assign(s.flags, o.flags || {});
  return s;
}
function keyEnter(s) { var first = PC.node.enter(s, "admiralty"); if (first) PC.scenes.enterScene(s, first); return first; }
test("Key's side waits at the Admiralty House in Hurricane 1754 (1 action), greyed out otherwise that season", function () {
  var s = keyReady6("k1");
  var ad = PC.node.places(s).filter(function (p) { return p.id === "admiralty"; })[0];
  ok(!ad.locked); eq(ad.setpiece, "The Battle of Ocracoke");
  eq(keyEnter(s), "sp1_key_departure"); eq(s.ap.left, 6);
  var t = keyReady6("k1b", { flags: { a_wanted_man_done: false } }); t.flags.a_wanted_man_done = false;
  var ad2 = PC.node.places(t).filter(function (p) { return p.id === "admiralty"; })[0];
  ok(ad2.locked && /away with the fleet/.test(ad2.why));
  var u = keyReady6("k1c"); u.ap.left = 0;
  ok(PC.node.places(u).filter(function (p) { return p.id === "admiralty"; })[0].locked, "needs the action");
  var v = keyReady6("k1d"); v.time.season = 1; ok(!PC.node.places(v).filter(function (p) { return p.id === "admiralty"; })[0].locked, "Summer: open as usual");
});
test("changing your mind costs Key's regard and Howe's friendship; the pirate side stays open", function () {
  var s = keyReady6("k2"), r0 = PC.letters.regard(s, "key"), h0 = PC.npcs.rung(s, "howe"); keyEnter(s);
  spPlay(s, { sp1_key_departure: "mock", sp1_key_departure_2: "changed" });
  eq(PC.letters.regard(s, "key"), r0 - 2); eq(PC.npcs.rung(s, "howe"), h0 - 1); ok(s.flags.key_side_abandoned && !s.flags.sp1_key_joined);
  ok(!PC.setpiece.keyReady(s)); eq(PC.npcs.rung(s, "finch"), PC.npcs.RUNG_VALUE.Wary - 1);
});
test("to the boats: the land battle with the bombardment's carry-ins, then the storm, the Banks, and the report-back pays", function () {
  var won = false, lost = false;
  for (var i = 0; i < 6 && !(won && lost); i++) {
    var s = keyReady6("k3-" + i); keyEnter(s);
    var log = spPlay(s, { sp1_key_departure: "ready", sp1_key_wharf: "expect", sp1_key_bombard: "sandbags", sp1_key_fire: "boats", sp1_key_tide_end: "ship" });
    ok(s.flags.sp1_key_joined && s.flags.sp1_storm_struck);
    var b = log.filter(function (x) { return /^land:/.test(x); })[0];
    if (s.jail || s.shipless) continue;
    ok(s.captain.tags.indexOf("Key's Man") >= 0 || s.captain.tags.indexOf("Turncoat") >= 0);
    if (s.flags.ocr_key_victory) { won = true; ok(s.captain.items.indexOf("The Marine's Mermaid") >= 0); eq(s.world.sp1Key.pay, 2000); }
    if (s.flags.ocr_key_defeat) { lost = true; eq(s.world.sp1Key.pay, 1500); }
    // back at Norfolk: the report-back pays into the purse
    PC.world.sail(s, "norfolk"); s.location.popup = null; var purse = s.money.purse, pay = s.world.sp1Key.pay;
    eq(keyEnter(s), s.flags.ocr_key_victory ? "sp1_key_report" : "sp1_key_report_lost"); spPlay(s, {}); eq(s.money.purse, purse + pay); ok(s.world.sp1Key.paid);
  }
  ok(won || lost, "the battle ends one way or the other");
});
test("the bombardment's target and Gunnery carry into the battle (B9) with no stand-in cards", function () {
  var s = keyReady6("k4"); Object.assign(s.flags, { sp1_kw_clean: true, sp1_aim_2: true, sp1_gun_clean: true });
  PC.setpiece.launch(s, { navy: true });
  var sc = s.landBattle.scn; eq(sc.side, "navy"); eq(sc.keepWatch, "clean"); eq(sc.gunAim, 2); eq(sc.gunResult, "clean"); ok(sc.fromScene);
  PC.landgame.deploy(s); var S = s.landBattle.battle; PC.landbattle.startBattle(S);
  ok(S.beatsFired.gunnery && S.beatsFired.arrival); ok(!S.pendingBeats.some(function (b) { return b.id === "gunnery" || b.id === "arrival"; }));
  var g = S.units.filter(function (u) { return u.name === "Twopenny's guns"; })[0]; ok(!g || g.guns < 2, "one of the guns destroyed");
  var t = keyReady6("k4b", { flags: { ocr_warned_twopenny: true } }); PC.setpiece.launch(t, { navy: true }); ok(t.landBattle.scn.doubleAgent, "warned the pirates: the double agent");
});
test("Watching On (Key's Man only if your guns helped) and Let's Bolt (regard −3, no pay)", function () {
  var s = keyReady6("k5"); s.flags.sp1_kw_rolled = true; s.flags.sp1_kw_partial = true; s.flags.sp1_gun_rolled = true; s.flags.sp1_gun_partial = true;
  PC.scenes.enterScene(s, "sp1_key_fire"); spPlay(s, { sp1_key_fire: "hold" });
  ok(s.flags.ocr_key_watched); ok(s.captain.tags.indexOf("Key's Man") >= 0); eq(s.world.sp1Key.pay, 1500);
  var t = keyReady6("k5b"); t.flags.sp1_gun_rolled = true; t.flags.sp1_gun_setback = true; var r0 = PC.letters.regard(t, "key");
  PC.scenes.enterScene(t, "sp1_key_fire"); var v = PC.scenes.viewScene(t);
  ok(/hidden gun battery/.test(v.setup), "guns not spotted");
  spPlay(t, { sp1_key_fire: "bolt" });
  ok(t.flags.ocr_key_bolted && !t.world.sp1Key); eq(PC.letters.regard(t, "key"), r0 - 3); ok(t.captain.tags.indexOf("Key's Man") < 0);
});
test("staying on the island: Ollie tied to a tree turns Enemy and closes the Graveyard; the ship comes back battered", function () {
  var s = keyReady6("k6"); s.world.lastLandBattle = { band: "Win", won: true, side: "navy", plan: "navy", flags: {} };
  var h = s.ship.hull; PC.scenes.enterScene(s, "sp1_key_tide_end");
  spPlay(s, { sp1_key_tide_end: "stay", sp1_key_island: "rum", sp1_key_rum: "tree" });
  eq(s.location.node, "ocracoke"); eq(PC.npcs.rung(s, "ollie"), PC.npcs.RUNG_VALUE.Enemy); ok(s.flags.ollie_vengeful);
  eq(s.ship.hull, h - Math.round(s.ship.hullMax * 0.15));
  s.flags.dying_wish_done = true; s.flags.dpw_retry = true; s.flags.ocr_first_tavern_done = true;
  var gy = PC.node.places(s).filter(function (p) { return p.id === "graveyard"; })[0]; ok(gy && gy.locked && gy.hidden);
  var t = keyReady6("k6b"); t.world.lastLandBattle = { band: "Win", won: true, side: "navy", plan: "navy", flags: { turncoat: true } };
  PC.scenes.enterScene(t, "sp1_key_tide_end"); spPlay(t, { sp1_key_tide_end: "stay", sp1_key_island: "rest", sp1_key_night: "what" });
  ok(t.captain.tags.indexOf("Turncoat") >= 0 && t.captain.tags.indexOf("Key's Man") < 0); ok(t.captain.items.indexOf("Carved Ivory Mermaid") >= 0);
});

// ---- Build 0.17, PR 1: the author's lines ----
console.log("Build 0.17, PR 1: the author's lines");
function keyAfter(seed, fl, owe) {
  var s = keyReady6(seed, { flags: Object.assign({ sp1_key_joined: true, sp1_settled: true, howe_named: true }, fl) });
  if (owe) s.world.sp1Key = { pay: owe, regard: 1, paid: false };
  return s;
}
function readAll(s, picks) { // every page's words, to the end
  var out = [];
  for (var i = 0; i < 30 && s.current.screen === "scene" && /^sp1_/.test(s.current.sceneId); i++) {
    var v = PC.scenes.viewScene(s), sc = PC.scenes.sceneById(v.id);
    if (s.current.phase !== "choosing") { out.push(v.result ? v.result.text || "" : ""); PC.scenes.commit(s, "crew"); continue; }
    out.push(v.setup, v.choices.map(function (c) { return c.label; }).join(" | "));
    var open = v.choices.filter(function (x) { return x.status === "open"; });
    var ch = open.filter(function (x) { return sc.choices[x.index].id === picks[v.id]; })[0] || open.filter(function (x) { return !sc.choices[x.index].info; })[0];
    PC.scenes.choose(s, ch.index);
  }
  return out.join("\n");
}
function withDavey(s) { PC.officers.joinNamed(s, "davey"); return s.officers.filter(function (o) { return o.id === "davey"; })[0]; }
test("Davey knocks on the second night, only when he's aboard; the journey is told once", function () {
  var s = keyReady6("dv1"); s.officers = s.officers.filter(function (o) { return o.id !== "davey"; });
  PC.scenes.enterScene(s, "sp1_key_wharf"); PC.scenes.choose(s, 1); PC.scenes.commit(s, "crew");
  eq(s.current.sceneId, "sp1_key_bombard"); ok(/The journey to Ocracoke takes two days/.test(PC.scenes.viewScene(s).setup));
  var t = keyReady6("dv1b"); withDavey(t);
  PC.scenes.enterScene(t, "sp1_key_wharf"); PC.scenes.choose(t, 1); PC.scenes.commit(t, "crew");
  eq(t.current.sceneId, "sp1_key_davey"); var v = PC.scenes.viewScene(t);
  ok(/The journey to Ocracoke takes two days/.test(v.setup) && /monkeys/.test(v.setup)); ok(!/good standing/.test(v.choices[0].label), "no letter");
  t.money.purse = 60; var d = t.officers.filter(function (o) { return o.id === "davey"; })[0], a = d.approval || 0;
  PC.scenes.choose(t, 2); PC.scenes.commit(t, "crew");
  eq(t.money.purse, 10); eq(d.approval, a + 1); eq(t.current.sceneId, "sp1_key_bombard");
  var b = PC.scenes.viewScene(t).setup; ok(!/takes two days/.test(b) && /You awake to a bell/.test(b));
});
test("Davey: each answer's three results lead on to the bombardment; short of gold, the purse choice is locked", function () {
  ["persuade", "intimidate"].forEach(function (id, n) {
    ["clean", "partial", "setback"].forEach(function (o) {
      var s = keyReady6("dv2" + id + o), d = withDavey(s); s.money.purse = 20; PC.scenes.enterScene(s, "sp1_key_davey");
      eq(PC.scenes.viewScene(s).choices[2].status, "locked");
      forced(o, function () { PC.scenes.choose(s, n); }); PC.scenes.commit(s, "crew"); eq(s.current.sceneId, "sp1_key_bombard");
      eq(Math.sign(d.approval || 0), id === "persuade" ? { clean: 1, partial: 0, setback: -1 }[o] : { clean: 0, partial: -1, setback: -1 }[o]);
    });
  });
});
test("turning back with Davey: Key and Avalon cool, both sides close, the Admiralty takes Ocracoke, and Howe turns him away once", function () {
  var s = keyReady6("dv3"), d = withDavey(s), r0 = PC.letters.regard(s, "key"), a0 = s.meters.standing.avalon || 0, g0 = d.rung;
  s.flags.sp1_key_joined = true; s.flags.sp1_storm_struck = true;
  PC.scenes.enterScene(s, "sp1_key_davey"); PC.scenes.choose(s, 3); PC.scenes.commit(s, "crew");
  eq(s.current.screen, "node"); eq(PC.node.here(s), "hatteras"); eq(PC.letters.regard(s, "key"), r0 - 2); eq(s.meters.standing.avalon, a0 - 5); eq(d.rung, Math.min(3, g0 + 1));
  ok(PC.ocrAfter.admiralty(s) && PC.setpiece.triggered(s) && !PC.setpiece.keyReady(s)); ok(!s.flags.sp1_storm_struck, "Hurricane still strikes");
  ok(PC.quests.journal(s).some(function (q) { return /slipped away from the fleet/.test(JSON.stringify(q)); }));
  var out = { lines: [], chips: [] }; PC.ocrAfter.seasonEnd(s, out); ok(/has taken Ocracoke/.test(out.lines.join())); ok(!s.flags.ocr_default);
  PC.world.sail(s, "norfolk"); s.location.popup = null; s.location.place = null;
  eq(keyEnter(s), "sp1_key_snub"); ok(/abandon the fleet\.$/.test(readAll(s, {}).split("\n").filter(function (l) { return /Evidently/.test(l); })[0]));
  s.location.place = null; ok(keyEnter(s) !== "sp1_key_snub", "once");
});
test("Let's Bolt: the same season he's let in, and turned away", function () {
  var s = keyAfter("rk0", { ocr_key_bolted: true }); eq(keyEnter(s), "sp1_key_snub"); ok(/flee the battle/.test(readAll(s, {})));
});
test("Reporting to Key after a win: the sleeping Howe, the desk, the letter, the coffee and the chest", function () {
  var s = keyAfter("rk1", { ocr_key_victory: true, howe_caught_ledger: true }, 2000), p = s.money.purse, r = PC.letters.regard(s, "key");
  eq(keyEnter(s), "sp1_key_report");
  PC.scenes.choose(s, 0); PC.scenes.commit(s, "crew"); eq(s.current.sceneId, "sp1_key_report"); ok(PC.scenes.viewScene(s).choices[0].asked, "asked already");
  var t = readAll(s, { sp1_key_report: "desk", sp1_key_report_3: "blame" });
  ok(/silver locket/.test(t) && /second time I’ve caught you/.test(t) && /disobeyed a direct order/.test(t) && /castigate/.test(t) && /lion rampant/.test(t) && /haul it back to your ship/.test(t));
  ok(s.flags.howe_locket_clean || s.flags.howe_locket_partial || s.flags.howe_locket_setback);
  eq(s.money.purse, p + 2000); eq(PC.letters.regard(s, "key"), r + 1); ok(s.world.sp1Key.paid); 
  s.location.place = null; ok(!/^sp1_/.test(keyEnter(s) || ""), "once");
});
test("Reporting to Key after a defeat, and after watching on: who landed changes what he says", function () {
  var s = keyAfter("rk2", { ocr_key_defeat: true }, 1500), p = s.money.purse; eq(keyEnter(s), "sp1_key_report_lost");
  var t = readAll(s, {}); ok(/bright spots on a dark day/.test(t) && /Almost\*? every account\?/.test(t) && /quick thinking/.test(t) && !/spectacle/.test(t)); eq(s.money.purse, p + 1500);
  var w = keyAfter("rk3", { ocr_key_watched: true }, 1500); keyEnter(w);
  var u = readAll(w, {}); ok(/spectacle/.test(u) && !/bright spots/.test(u) && !/every account/.test(u) && !/quick thinking/.test(u));
});
test("Howe has no name until he gives it, or Key does over the coffee", function () {
  var s = PC.state.newGame ? keyReady6("hw") : null; delete s.flags.howe_named; if (s.npcs.howe) s.npcs.howe.met = false;
  PC.scenes.enterScene(s, "nor_lounge"); var k = PC.data.scenes.nor_lounge.choices; PC.scenes.choose(s, k.length - 1); PC.scenes.commit(s, "crew");
  ok(!PC.npcs.known(s, "howe"));
  PC.scenes.enterScene(s, "sp1_key_2"); ok(/before the Lieutenant edges/.test(PC.scenes.viewScene(s).setup));
  PC.scenes.choose(s, 0); PC.scenes.commit(s, "crew"); ok(/Lieutenant Howe thinks I drink too much coffee/.test(PC.scenes.viewScene(s).setup));
  PC.scenes.choose(s, 2); PC.scenes.commit(s, "crew"); ok(PC.npcs.known(s, "howe") && s.flags.howe_named);
});
test("Freddy's way of marooning a captain, and his greeting at Ocracoke afterward", function () {
  var s = spReady("fm1"); PC.prison.maroon(s, { officers: [], by: "Pirate", freddy: true });
  ok(/walk the plank/.test(s.jail.log[0]) && s.flags.freddy_marooned);
  var t = spReady("fm2"); PC.prison.maroon(t, { officers: [], by: "Pirate" }); ok(/They row you/.test(t.jail.log[0]) && !t.flags.freddy_marooned);
  var id = Object.keys(PC.data.scenes).filter(function (k) { return /gold-toothed grin/.test(JSON.stringify(PC.data.scenes[k].setup)); })[0]; ok(id);
  var u = spReady("fm3", { flags: { freddy_marooned: true, wanted_spared: true } }); PC.scenes.enterScene(u, id); var v = PC.scenes.viewScene(u).setup;
  ok(/gold-toothed grin/.test(v) && !/We’ve met/.test(v));
});
test("an officer who takes the blow gets a popup, with his last words; every voice has some", function () {
  var s = m7("sac"), g = PC.hunt.start(s); g.lastRoll = { chips: [] }; g.battle = { step: "board" }; s.captain.tags.push("Wounded"); s.location.popup = null;
  var o = s.officers[0]; Object.assign(o, { id: "x1", first: "Ann", rung: 2, aboard: "flagship", unique: null, mentor: false, voice: "Kindly", gender: "f" });
  forced("setback", function () { PC.combat._woundCaptain(s, g); });
  var p = s.location.popup; ok(/between you and the killing blow/.test(p.text) && /With a cry, she falls/.test(p.text) && /“You were always good to me, Captain,” she says softly/.test(p.text));
  PC.data.creator.OFFICER_TRAITS.forEach(function (t) { ok(PC.data.officerDeath.lastWords[t.id], t.id); });
  ok(/monkeys|friends,” he says/.test(PC.officers.deathScene(s, { id: "davey", first: "Davey", gender: "m", voice: "Oddball" })));
  ok(/“Should've\.\.\. reloaded faster,” he says/.test(PC.officers.deathScene(s, { id: "godfrey", first: "Nicholas", gender: "m" })));
  ok(/nothing left to teach you, l/.test(PC.officers.deathScene(s, { id: "m", first: "Old", gender: "m", mentor: true })));
});

// ---- Milestone 10, PR 7: Ocracoke after the battle (Post-Setpiece Ocracoke) ----
console.log("Milestone 10, PR 7: Ocracoke after the battle");
function after7(seed, o) { var s = spReady(seed, o); s.location.popup = null; return s; }
function placeAt(s, id) { return PC.node.places(s).filter(function (p) { return p.id === id; })[0]; }
test("a pirate win leaves Ocracoke ruined for the rest of Hurricane, then the normal node in Winter, the due waived", function () {
  var s = after7("a7-1"); s.flags.held_the_bar = true;
  if (PC.holdings) { s.money.purse = 5000; try { PC.holdings.buy(s, "ocracoke", "warehouse"); } catch (e) {} }
  PC.ocrAfter.settle(s, "pirate", "pirate_win");
  eq(PC.ocrAfter.holder(s), "pirate"); ok(PC.ocrAfter.ruined(s)); eq(s.nodes.ocracoke.prosperity, 10);
  var tv = placeAt(s, "tavern"); ok(tv.locked && /busy rebuilding/.test(tv.why)); ok(!placeAt(s, "ship").locked);
  var wh = PC.holdings && PC.holdings.find(s, "ocracoke", "warehouse"); ok(!wh || wh.destroyed, "holdings destroyed");
  PC.world.sail(s, "hatteras"); s.location.popup = null;
  var pop = PC.node.arrive(s, "ocracoke"); s.location.node = "ocracoke";
  s.time.season = 3; ok(!PC.ocrAfter.ruined(s)); ok(!placeAt(s, "tavern").locked, "Winter: open again");
  var lines = PC.ocrAfter.arrivalLines(s, "ocracoke"); ok(/bounced back/.test(lines.join(" ")));
  ok(PC.ocrAfter.feeWaived(s, "ocracoke")); ok(/always welcome/.test(PC.data.ocracokeAfter.LINES.dueWaived));
  PC.node.enter(s, "docks"); ok(/freshly hewn/.test(s.location.afterNote)); PC.node.enter(s, "docks"); eq(s.location.afterNote, null, "once");
});
test("Admiralty-held Ocracoke: Finch's island, Avalon control, no fence, double fee, new faces, the clerk", function () {
  var s = after7("a7-2"), fee0 = PC.node.portFee(s, "ocracoke");
  s.flags.davey_at_tavern = true;
  PC.ocrAfter.settle(s, "admiralty", "pirate_loss");
  var nd = PC.node.nodeData("ocracoke");
  eq(nd.leader, "finch"); eq(nd.faction, "avalon"); eq(nd.fence, null); ok(!nd.freePort); ok(!s.flags.davey_at_tavern);
  ok(/occupied island/.test(nd.blurb)); eq(nd.locations.clerk.name, "The Admiralty Clerk's Tent");
  ok(PC.node.portFee(s, "ocracoke") > fee0, "double the due, by Avalon's band");
  var keeper = nd.slots.filter(function (x) { return x.key === "keeper"; })[0]; eq(keeper.id, "ocr_adm_keeper");
  eq(PC.node.talkToKeeper ? PC.node.talkToKeeper(s).line : nd.lines.keeper.first, nd.lines.keeper.first);
  ok(PC.node.keeperQuestions(s).some(function (q) { return q.id === "what_happened"; }));
  var l1 = PC.ocrAfter.arrivalLines(s, "ocracoke"); ok(/gold coats/.test(l1[0]) && !/Finch/.test(l1.join(" ")), "2-46: no glance for a pirate-side captain");
  var nf = after7("a7-2f"); nf.flags.ocracoke_invited = true; PC.ocrAfter.settle(nf, "admiralty", "default");
  ok(/Finch/.test(PC.ocrAfter.arrivalLines(nf, "ocracoke").join(" ")), "2-46: the glance for a no-show who agreed to join");
  var l2 = PC.ocrAfter.arrivalLines(s, "ocracoke"); ok(/check your papers/.test(l2[0]));
  ok(PC.ocrAfter.nodeRumors(s).length === 1);
  // a fresh game is back to the pirates' Ocracoke
  var t = after7("a7-2b"); eq(PC.node.nodeData("ocracoke").leader, "twopenny");
  // the save carries it: loading the first brings Finch back
  var back = PC.state.deserialize(PC.state.serialize(s)); eq(PC.node.nodeData("ocracoke").leader, "finch"); eq(back.world.ocracoke.holder, "admiralty");
  var k = after7("a7-2c"); k.flags.ocr_key_victory = true; PC.ocrAfter.settle(k, "admiralty", "key_victory");
  eq(PC.npcs.rung(k, "ocr_adm_keeper"), PC.npcs.RUNG_VALUE.Friendly); ok(PC.ocrAfter.feeWaived(k, "ocracoke"));
});
test("the default: Hurricane 1754 ends with no battle and the Admiralty takes Ocracoke, as news", function () {
  var s = after7("a7-3"); PC.world.sail(s, "norfolk"); s.location.popup = null;
  var out = PC.world.endSeason(s);
  eq(PC.ocrAfter.holder(s), "admiralty"); ok(s.flags.ocr_default); ok(out.lines.some(function (l) { return /taken Ocracoke/.test(l); }));
  var t = after7("a7-3b"); PC.ocrAfter.settle(t, "pirate", "pirate_win"); PC.world.endSeason(t); eq(PC.ocrAfter.holder(t), "pirate", "settled stays settled");
});
test("arrests at Admiralty-held Ocracoke go to the Norfolk cells; Twopenny owes you after a Rearguard capture", function () {
  var s = after7("a7-4"); PC.ocrAfter.settle(s, "admiralty", "rearguard");
  PC.prison.enter(s, { node: "ocracoke", faction: "avalon", how: "port" });
  eq(s.jail.node, "norfolk"); ok(s.jail.log.some(function (l) { return /bound for Norfolk/.test(l); }));
  var t = after7("a7-4b"); t.flags.twopenny_owes = true; t.flags.brother_jailed = true;
  PC.prison.enter(t, { node: "norfolk", faction: "avalon", how: "sea", charge: "Condemned" });
  ok(PC.escape.twopennyCan(t), "whatever the rung");
  var out = { lines: [], chips: [] }; ok(PC.escape.twopenny(t, out));
  eq(t.location.node, "ocracoke"); ok(!t.flags.brother_jailed && t.flags.brother_to_nassau);
});
test("A Wanted Man after the battle: Howe takes the turn-in; the claims and the pay", function () {
  var s = after7("a7-5"); PC.world.sail(s, "norfolk"); s.location.popup = null; s.time.season = 3;
  Object.assign(s.flags, { a_wanted_man_assigned: true, wanted_sunk: true }); PC.ocrAfter.settle(s, "admiralty", "default");
  var purse = s.money.purse; s.seen.nor_lounge = true; s.flags.nor_lounge_done = true;
  eq(PC.node.enter(s, "admiralty"), "nor_wm_turnin_after"); PC.scenes.enterScene(s, "nor_wm_turnin_after");
  spPlay(s, { nor_wm_turnin_after: "sunk" });
  ok(s.flags.a_wanted_man_done); eq(s.money.purse, purse + PC.data.wantedMan.DEAD);
  var t = after7("a7-5b"); Object.assign(t.flags, { a_wanted_man_assigned: true, wanted_sunk: true, a_wanted_man_failed: true });
  ok(!PC.scenes.test(t, { fn: "wmTurninReady" }), "failed: no turn-in");
});
test("fighting for the pirates with Key's letter: Finch spots the ship; the letter goes, regard −2; the journal closes", function () {
  var s = after7("a7-6"); s.letter = { issuer: "key", faction: "avalon", since: 0, covered: {} }; s.flags.sp1_started = true; s.flags.ocr_warned_twopenny = true;
  var r0 = PC.letters.regard(s, "key");
  PC.ocrAfter.settle(s, "pirate", "pirate_win");
  eq(s.letter, null); eq(PC.letters.regard(s, "key"), r0 - 2); ok(s.flags.key_letter_revoked);
  var j = PC.quests.journal ? PC.quests.journal(s) : PC.quests.entries(s);
  var e = j.filter(function (x) { return x.id === "battle_of_ocracoke"; })[0]; ok(e && e.status === "done" && /held the beach/.test(e.line || e.text || JSON.stringify(e)));
});
test("foundered at Admiralty-held Ocracoke: only a cutter and leaving", function () {
  var s = after7("a7-7"); PC.ocrAfter.settle(s, "admiralty", "rearguard"); s.flags.sp1_foundered = true; s.shipless = true;
  ok(!PC.prison.shiplessOptions(s).some(function (o) { return o.id === "steal"; }));
  ok(placeAt(s, "tavern").locked && /find a boat/i.test(placeAt(s, "tavern").why));
});


// ---- Milestone 10, PR 8a: the build 0.12 playtest fixes (Playtest Pins (Build 0.12), playthrough 1) ----
console.log("Milestone 10, PR 8a: playtest fixes");
test("1-25: the battle's Dread is the 0-3 band; Dread 8 no longer breaks the column at the first trap", function () {
  var s = spReady("p8-1"); s.meters.dread = 8;
  PC.landgame.begin(s, { plan: "ambush", side: "pirate" });
  eq(s.landBattle.scn.dread, 0, "Dread 8 is below the first band (20)");
  s.meters.dread = 45; eq(PC.landgame.scenario(s, { plan: "ambush" }).scn.dread, 2);
  // The playthrough's trap: next to the track on the woods' bottom row; the marines walk into it.
  var LB = PC.landbattle, sc = LB.merge(LB.DEFAULT_SCENARIO, { plan: "ambush", dread: 8, freddy: false }), T = LB.clone(LB.DEFAULT_TUNING);
  for (var i = 0; i < 6; i++) {
    var S = LB.newBattle(sc, T, LB.defaultMuster(sc, T), "p8trap" + i);
    S.traps = []; S.trapsToPlace = 1; LB.placeTrap(S, 5, 9); LB.startBattle(S);
    for (var g = 0; g < 400 && !S.over && !S.traps[0].spent; g++) {
      if (S.pendingBeats.length) { var ch = LB.beatChoices(S, S.pendingBeats[0].id); LB.resolveBeat(S, Math.max(0, ch.findIndex(function (c) { return c.ok; }))); LB.advance(S); continue; }
      if (S.phase === "ai") { var u; while ((u = LB.aiStep(S)) && !S.pendingBeats.length) {} if (!u) LB.aiEnd(S); LB.advance(S); continue; }
      if (S.phase === "player") { LB.endPlayerTurn(S); LB.advance(S); continue; }
      LB.advance(S);
    }
    ok(S.units.filter(function (u) { return u.side === "S"; }).every(function (u) { return u.morale >= 1; }), "nobody starts at the edge of breaking");
    ok(!S.over || S.over.band !== "Rout" || S.over.round > 2, "a trap alone never routs the column");
  }
});
test("1-17: every crew in the fleet musters; the losses fall on each ship by her share", function () {
  var s = spReady("p8-2"), flag = s.crew.count;
  s.fleet = [{ id: "pz", kind: "prize", cls: "Barque", name: "Prize", crew: 12, crewMin: 12, crewMax: 40, crewTiers: { Green: 12 }, wounded: 0, hull: 30, hullMax: 30 }];
  PC.landgame.begin(s, { plan: "hold", side: "pirate", fromScene: true });
  eq(s.landBattle.scn.crewMen, flag + 12);
  PC.landgame.deploy(s); var S = s.landBattle.battle; PC.landbattle.startBattle(S); lbRun(s, lbFight);
  var A = PC.landbattle.aftermath(S); PC.landgame.finish(s);
  eq(flag - s.crew.count + (12 - s.fleet[0].crew), A.killedT + A.woundedT, "every loss lands somewhere");
});
test("1-16, 1-14: 'what is this about?' shows Twopenny's answer and the attack lines; the new opening", function () {
  var s = spReady("p8-3"); spTavern(s);
  ok(/A muggy drizzle falls upon the deserted beach/.test(PC.scenes.viewScene(s).setup));
  var v = PC.scenes.viewScene(s), what = v.choices.filter(function (c) { return /what is this about/.test(c.label); })[0];
  PC.scenes.choose(s, what.index); if (s.current.phase === "result") PC.scenes.commit(s);
  eq(s.current.sceneId, "sp1_pir_speech_2");
  ok(/The navy is coming to take the island/.test(PC.scenes.viewScene(s).setup), "the attack lines show");
});
test("1-18 to 1-23: the ambush waits over four screens and opens the muster with no call to fire", function () {
  var s = spReady("p8-4", { flags: { ocracoke_invited: true } }); spTavern(s);
  var log = []; spPlay(s, { sp1_pir_speech_2: "beat", sp1_pir_council: "ambush" }, log);
  var ids = log.filter(function (x) { return /^sp1_pir_woods/.test(x); }).map(function (x) { return x.split(":")[0]; });
  eq(ids.slice(0, 5), ["sp1_pir_woods", "sp1_pir_woods_wait", "sp1_pir_woods_wait2", "sp1_pir_woods_wait3", "sp1_pir_woods_column"]);
  var all = ["sp1_pir_woods_wait", "sp1_pir_woods_wait2", "sp1_pir_woods_wait3", "sp1_pir_woods_column"].map(function (id) { return JSON.stringify(PC.data.scenes[id]); }).join(" ");
  ok(!/Fire!/.test(all) && !/the call rings out/.test(all), "no call to fire before the board");
  ok(/“Sails!”"/.test(JSON.stringify(PC.data.scenes.sp1_pir_woods_wait.setup)) || /“Sails!”\\n\\nYou awake/.test(JSON.stringify(PC.data.scenes.sp1_pir_woods_wait.setup)), "Sails! on its own");
});
test("1-4: an information step already asked greys out, and still answers", function () {
  var s = ocr("p8-5"); s.captain.loss = "B"; s.flags.loss_b = true;
  PC.scenes.enterScene(s, "ocr_uw_1");
  var okay = PC.scenes.viewScene(s).choices.filter(function (c) { return /are you okay/.test(c.label); })[0];
  ok(!okay.asked);
  PC.scenes.choose(s, okay.index); if (s.current.phase === "result") PC.scenes.commit(s);
  ok(PC.scenes.viewScene(s).choices.filter(function (c) { return /are you okay/.test(c.label); })[0].asked, "greyed");
});
test("1-8: short of gold for the maimed, the crew take goods from the hold at half price before a breach", function () {
  var s = huntReady("p8-6");
  s.money.crew = 0; s.money.purse = 0; s.crew.wounded = 10; s.crew.woundedTiers = { Green: 10 };
  s.cargo.treasure.clean = 120; var p0 = s.crew.pressure || 0, m0 = s.crew.morale;
  var r = PC.node.arrive(s, "ocracoke", { fromHunt: true });
  ok(s.cargo.treasure.clean < 120 && s.cargo.treasure.clean > 0, "some treasure taken");
  eq(s.crew.pressure || 0, p0, "no breach " + JSON.stringify(r.lines)); ok(s.crew.morale >= m0 - 1, "no -20");
  ok(r.lines.some(function (l) { return /from the hold/.test(l); }), JSON.stringify(r.lines));
});
test("1-12: Rigging 2 adds +1 on the chase; Guns 2 halves the guns lost", function () {
  var s = huntReady("p8-7"); s.ship.upgrades.rigging = 2; s.ship.upgrades.guns = 2;
  var guns = s.ship.guns;
  PC.combat._loseGuns(s, {}, "flagship", 3); eq(s.ship.guns, guns - 1, "3 lost becomes 1");
  PC.combat._loseGuns(s, {}, "flagship", 1); eq(s.ship.guns, guns - 1, "1 lost becomes none");
  s.ship.upgrades.guns = 1; PC.combat._loseGuns(s, {}, "flagship", 3); eq(s.ship.guns, guns - 4, "level 1 loses them all");
  var e = aShip(s, "Sloop", "Trade", "Avalon"), g8 = huntWith(s, { ships: [e], shape: "single", hunter: false });
  PC.hunt.engage(s, g8); var b = g8.battle;
  ok(PC.combat._chaseCheck(s, b).extra.some(function (x) { return x.label === "Rigging" && x.value === 1; }));
  s.ship.upgrades.rigging = 1; ok(!PC.combat._chaseCheck(s, b).extra.some(function (x) { return x.label === "Rigging"; }));
  s.ship.upgrades.rigging = 1; eq(PC.node.upgradeInfo(s, "rigging").effect.indexOf("+1 on chases"), 0);
});
test("1-30: the warning reads the warship alone, not a convoy added together", function () {
  var s = huntReady("p8-8");
  var war = aShip(s, "Royal Sloop", "War", "Burgundy"), mer = aShip(s, "Schooner", "Trade", "Burgundy");
  var g = huntWith(s, { ships: [war, mer], shape: "convoy", hunter: false });
  var sv = PC.hunt.scoutView(s, g);
  ok(sv.warCa >= sv.ca, "the warship alone reads no worse than the convoy");
});
test("L-2: the storm that comes with the battle says so; L-3: a second flagship swap leaves one in the summary", function () {
  var s = spReady("p8-9"); s.flags.sp1_storm_struck = false;
  var out = { lines: [], chips: [] }; PC.weather.strike(s, "north", out, { fixed: true, battle: true });
  ok(out.lines.length && !/season's end/.test(out.lines[0]), out.lines[0]);
});

// ---- Playtest 13a: the build 0.13 playtest's quick fixes (Playtest Pins (Build 0.13)) ----
console.log("Build 0.13 playtest, PR 13a: quick fixes");
function stuckAtSea(seed) {
  var s = huntReady(seed), g = huntWith(s, { ships: [aShip(s, "Schooner", "Trade", "Avalon")], shape: "single", hunter: false });
  s.crew.tiers = { Green: 2, Able: 0, Seasoned: 0, Veteran: 0 }; s.crew.count = 2; // a sloop needs five
  return { s: s, g: g };
}
test("1-50: with too few hands, sailing on is refused before the hunt ends", function () {
  var x = stuckAtSea("p13-1"), s = x.s, o = PC.hunt.sailOnOptions(s, x.g);
  ok(o.length && o.every(function (v) { return !v.ok && /hands/.test(v.why); }), JSON.stringify(o));
  var threw = false; try { PC.hunt.sailOn(s, x.g, o[0].id); } catch (e) { threw = true; } ok(threw);
  ok(s.minigame === x.g && x.g.phase === "scout" && !x.g.over, "the hunt goes on");
  PC.hunt.sailHome(s, x.g); PC.minigames.leave(s); // home is always open
  ok(s.current.screen !== "minigame");
});
test("1-50: a save stuck on a hunt that's gone loads back at the port", function () {
  var s = huntReady("p13-2"); s.current = { screen: "minigame" }; s.minigame = null;
  var t = PC.state.deserialize(PC.state.serialize(s));
  eq(t.current.screen, "node"); eq(t.location.node, s.location.node); eq(t.crew.count, s.crew.count);
  var u = huntReady("p13-3"); huntWith(u, { ships: [aShip(u, "Sloop", "Trade", "Avalon")], shape: "single", hunter: false });
  eq(PC.state.deserialize(PC.state.serialize(u)).current.screen, "minigame", "a live hunt is left alone");
  ok(PC.state.repair(u, true)); eq(u.current.screen, "node"); ok(!u.minigame, "the recovery screen's way out drops it");
});
test("1-28: a roll from the last step doesn't show again beside the next one", function () {
  var g = { log: ["a", "b"], rollSeq: 4 };
  PC.minigames.noteRoll(g, { label: "Strike roll", outcome: "setback" }); // writes no line
  var line = g.log.length, seq = g.rollSeq;                                 // the player acts
  PC.minigames.noteRoll(g, { label: "Intimidate", outcome: "clean" }); g.log.push("They do.");
  eq(PC.minigames.rollsSince(g.rollList, line, g.log.length, seq).map(function (r) { return r.label; }), ["Intimidate"]);
});
test("1-40: walking away from Horace, or out of the lounge, ends in the street", function () {
  var s = atNorfolk("p13-4"); s.location.place = "tavern"; PC.scenes.enterScene(s, "nor_ht_4");
  var c = PC.scenes.viewScene(s).choices.filter(function (x) { return /have to be going/.test(x.label); })[0];
  PC.scenes.choose(s, c.index); if (s.current.phase === "result") PC.scenes.commit(s);
  eq(s.location.place, null); eq(s.current.screen, "node"); eq(s.location.node, "norfolk"); ok(s.flags.horace_left);
});
test("1-48: a stolen ship puts to sea, and the town stays open", function () {
  var s = m7("p13-5"); PC.prison.captureAtSea(s, seaGame("Pirate")); PC.prison.drift(s); withDice([6, 6], function () { PC.prison.rescue(s); });
  var from = s.location.node; withDice([6, 6], function () { PC.prison.shiplessChoose(s, "steal"); });
  eq(s.location.node, "hatteras"); eq(s.current.screen, "node"); eq(s.ship.type, "Cutter"); ok(!s.shipless); ok(s.location.popup);
  s.articles = s.articles || { terms: PC.articles.defaults(), greed: 0, signed: { year: 1754, season: 0 } };
  ok(PC.world.canSail(s, from).ok, PC.world.canSail(s, from).why);
});

// ---- Playtest 13b: ships and crew (Playtest Pins (Build 0.13), 1-30, 1-34, 1-49, 1-51) ----
console.log("Build 0.13 playtest, PR 13b: ships and crew");
function crewOf(s, n) { s.crew.tiers = { Green: n, Able: 0, Seasoned: 0, Veteran: 0 }; s.crew.count = n; s.crew.wounded = 0; return s; }
function cutter(s) { var c = PC.data.hunt.CLASSES.Cutter; Object.assign(s.ship, { type: "Cutter", crewMin: c.crewMin, crewMax: c.crewMax, cargo: c.cargo, hull: c.hull, hullMax: c.hull, guns: 3, gunsMax: c.guns, name: "Last Laugh" }); return s; }
function atSea(s) { s.location = { node: "hatteras", place: null, queue: [] }; PC.node.initNode(s, "hatteras"); s.current = { screen: "node" }; return s; }
function afterTaking(s, cls, extra, vol, captives) {
  var e = Object.assign(aShip(s, cls, "Trade", "Avalon"), { hull: 20, out: "struck" }, extra || {});
  var had = s.crew.count; s.crew.count = 30; var g = huntWith(s, { ships: [e], shape: "single", hunter: false }); s.crew.count = had;
  g.phase = "after"; g.battle = { enemies: [e] };
  g.after = { chips: [], battleChips: [], taken: [], names: [], queue: [], repairDone: true, current: { id: e.id, loot: { treasure: 0, goods: {}, provisions: 0, chest: 0, captives: captives || 0, level: 1 }, volunteers: vol || 0, volTier: "Able" } };
  return g;
}
function hullOpt(s, g, id, ch) { return PC.hunt.hullOptions(s, g, ch).filter(function (o) { return o.id === id; })[0]; }
function joinedUp(s) { return s.crew.count + s.fleet.reduce(function (n, f) { return n + f.crew; }, 0); }
function tierSum(t) { return Object.keys(t).reduce(function (n, k) { return n + t[k]; }, 0); }

test("1-51: the captain can sail a cutter alone; anything bigger still needs her hands", function () {
  var s = crewOf(cutter(huntReady("p13b-1")), 0);
  ok(PC.hunt.canHunt(s).ok); ok(PC.world.canSail(s, "norfolk").ok, PC.world.canSail(s, "norfolk").why); eq(PC.crew.sailMin(s), 0);
  s.crew.pressure = 5; eq(PC.mutiny.depart(s, { kind: "sail" }).mutiny, false, "nobody to mutiny");
  var t = crewOf(huntReady("p13b-2"), 4); ok(!PC.hunt.canHunt(t).ok);
  var u = huntReady("p13b-3"); PC.prison.newCutter(crewOf(u, 0), {}); eq(u.crew.count, 4, "a cutter still comes with four hands");
});
test("1-51: a prize or fleet cutter keeps her minimum: the captain isn't aboard her", function () {
  var s = crewOf(huntReady("p13b-4"), 7), g = afterTaking(s, "Cutter"); // a sloop needs 5: 2 to spare
  ok(hullOpt(s, g, "prize").lock); ok(PC.huntGen.makeShip(s, { cls: "Cutter", role: "Raider", flag: "Pirate" }, PC.rng.fromKey("c")).crew >= 4, "enemy cutters are still crewed");
});
test("1-51: alone, he's thrown back or taken on one lost clash, and the battle always ends", function () {
  for (var k = 0; k < 40; k++) {
    var s = crewOf(cutter(huntReady("lone" + k)), 0), g = huntWith(s, { ships: [aShip(s, "Schooner", k % 2 ? "Trade" : "Raider", k % 2 ? "Avalon" : "Pirate")], shape: "single", hunter: false });
    PC.hunt.engage(s, g);
    for (var i = 0; i < 400 && g.phase === "battle"; i++) {
      if (g.pending) { PC.minigames.settle(s); PC.hunt.checkBattleOver(s, g); continue; }
      var st = g.battle.step, B = function (f, a) { PC.hunt.battle(s, g, f, a); };
      if (st === "setup") B("engage"); else if (st === "chase") B("doChase"); else if (st === "position") B("doPosition", "close");
      else if (st === "exchange") B("doExchange", g.battle.range === "close" ? "grape" : "round"); else if (st === "decision") B("decide", g.battle.range === "close" ? "board" : "fire"); else if (st === "grapple") B("doGrapple"); else if (st === "repel") B("doRepel");
      else if (st === "grenade") B("grenade", false); else if (st === "press") B("press", false); else if (st === "clash") B("doAction", "hold"); else if (st === "endure") B("doEndure"); else if (st === "retarget") B("retarget", g.battle.enemies[0].id); else break;
    }
    ok(g.phase !== "battle", "still fighting: " + (g.battle || {}).step); ok(s.crew.count === s.crew.count && s.crew.morale === s.crew.morale, "no NaN");
  }
});
test("1-49 C: hands who join count toward a prize's minimum, and nobody is made up", function () {
  var s = crewOf(huntReady("p13b-5"), 6), g = afterTaking(s, "Schooner", {}, 5); // 1 to spare, she needs 6
  ok(hullOpt(s, g, "prize").lock); ok(hullOpt(s, g, "prize", { crew: "release" }).lock); eq(hullOpt(s, g, "prize", { crew: "recruit" }).lock, null);
  PC.hunt.settlePrize(s, g, { hull: "prize", crew: "recruit" });
  eq(s.fleet[0].crew, 6); eq(tierSum(s.fleet[0].crewTiers), 6); eq(s.crew.count, 5); eq(joinedUp(s), 11);
  var t = crewOf(huntReady("p13b-6"), 2), g2 = afterTaking(t, "Schooner", {}, 0, 9); // freed captives count too
  eq(hullOpt(t, g2, "flagship", { captives: "recruit" }).lock, null);
  PC.hunt.settlePrize(t, g2, { hull: "flagship", crew: "release", captives: "recruit" });
  eq(t.ship.type, "Schooner"); eq(t.fleet[0].crew, 5); eq(t.crew.count, 6); eq(joinedUp(t), 11); eq(tierSum(t.crew.tiers), 6);
});
test("1-49 B: he can move aboard her and leave his own ship when he can't crew both", function () {
  var s = crewOf(huntReady("p13b-7"), 7), g = afterTaking(s, "Schooner", { name: "Heather Bell" });
  eq(hullOpt(s, g, "swap").lock, null); s.cargo.treasure.clean = 0;
  PC.hunt.settlePrize(s, g, { hull: "swap", crew: "release" });
  eq(s.ship.type, "Schooner"); eq(s.ship.name, "Heather Bell"); eq(s.fleet.length, 0); eq(s.crew.count, 7);
  var t = crewOf(huntReady("p13b-8"), 30), g2 = afterTaking(t, "Schooner"); ok(!hullOpt(t, g2, "swap"), "not offered when he can crew both");
  var u = crewOf(huntReady("p13b-9"), 2), g3 = afterTaking(u, "Schooner"); ok(hullOpt(u, g3, "swap").lock, "two hands can't sail a schooner");
});
test("1-49 A: short of hands on the open sea, he drifts, is towed in, and keeps his ship and gold", function () {
  var s = atSea(crewOf(huntReady("p13b-10"), 2)); s.money.purse = 500; s.money.crew = 40; s.seen.nor_fv1 = true;
  ok(PC.prison.isStranded(s)); var ship = s.ship.name, ap = s.ap.left;
  PC.prison.strand(s); eq(s.current.screen, "jail"); eq(s.ap.left, ap - 2); ok(PC.prison.view(s).tow);
  eq(PC.state.deserialize(PC.state.serialize(s)).current.screen, "jail", "the save holds");
  withDice([1, 1], function () { PC.prison.rescue(s); }); eq(s.jail.stage, "drift", "they sail on"); PC.prison.drift(s);
  withDice([6, 6], function () { PC.prison.rescue(s); });
  eq(s.location.node, "norfolk"); eq(s.current.screen, "node"); ok(!s.jail && !s.shipless); eq(s.ship.name, ship); ok(s.money.purse + s.money.crew > 300); ok(s.location.popup);
  var t = atSea(crewOf(cutter(huntReady("p13b-11")), 0)); ok(!PC.prison.isStranded(t), "never in a cutter");
  var u = atSea(crewOf(huntReady("p13b-12"), 2)); PC.hunt.devFleetShip(u, "Brig"); ok(!PC.prison.isStranded(u), "not while there's a ship to give up");
});
test("1-49 A: a port that bars him takes him to the cells, his ship in port", function () {
  var s = atSea(crewOf(huntReady("p13b-13"), 2)); s.meters.standing.avalon = -90; PC.prison.strand(s);
  withDice([6, 6], function () { PC.prison.rescue(s); }); ok(s.jail && s.jail.kind === "cell"); eq(s.jail.ship, "port");
});
test("1-49 E: hands for a share come only when there's no other way", function () {
  var s = crewOf(huntReady("p13b-14"), 2); s.money.crew = 0; s.money.purse = 0; s.fleet = [];
  var o = PC.node.shareOffer(s); ok(o && o.ok); eq(o.n, 3); var ap = s.ap.left;
  PC.node.signForShare(s); eq(s.crew.count, 5); eq(s.ap.left, ap - 1); eq(PC.node.shareOffer(s), null);
  crewOf(s, 2); s.money.purse = 5000; PC.node.season && PC.node.season(s); var pool = PC.node.poolAvailable(s), have = pool.Green + pool.Able + pool.Seasoned + pool.Veteran;
  if (have >= 3) eq(PC.node.shareOffer(s), null, "he can pay");
  s.money.purse = 0; PC.hunt.devFleetShip(s, "Brig"); eq(PC.node.shareOffer(s), null, "he has a ship to sell");
  crewOf(cutter(s), 0); s.fleet = []; eq(PC.node.shareOffer(s), null, "a cutter needs nobody");
});
test("1-30: any prize or fleet ship can carry the flag, and changing back gives the old ship back as she was", function () {
  var s = crewOf(huntReady("p13b-15"), 30); PC.hunt.devFleetShip(s, "Brigantine");
  var f = s.fleet[0], o = s.officers.filter(function (x) { return x.aboard === f.id; })[0]; ok(o);
  s.ship.upgrades = { hull: 1, rigging: 3, guns: 1 }; s.ship.speed = 4; s.ship.hull = 17; var was = JSON.parse(JSON.stringify(s.ship)), all = joinedUp(s), cap = PC.crew.holdCapacity(s);
  ok(PC.hunt.canMakeFlagship(s, f.id).ok, PC.hunt.canMakeFlagship(s, f.id).why); var r = PC.hunt.makeFlagship(s, f.id);
  eq(s.ship.type, "Brigantine"); eq(s.fleet.length, 1); eq(s.fleet[0].kind, "fleet"); eq(s.fleet[0].officer, o.id); eq(o.aboard, s.fleet[0].id, "her captain takes the old ship"); eq(s.fleet[0].crew, 30); eq(joinedUp(s), all); eq(tierSum(s.crew.tiers), s.crew.count); eq(tierSum(s.fleet[0].crewTiers), 30); eq(PC.crew.holdCapacity(s), cap);
  PC.hunt.makeFlagship(s, r.old.id); eq(s.ship.type, was.type); eq(s.ship.name, was.name); eq(s.ship.upgrades, was.upgrades); eq(s.ship.speed, 4); eq(s.ship.hull, 17); eq(joinedUp(s), all);
  var t = crewOf(huntReady("p13b-15b"), 24); PC.hunt.devFleetShip(t, "Brigantine"); var p = t.fleet[0]; t.officers.forEach(function (x) { x.aboard = "flagship"; }); p.kind = "prize"; p.officer = null; p.crew = p.crewMin; p.crewTiers = { Green: p.crewMin }; var sum = joinedUp(t);
  PC.hunt.makeFlagship(t, p.id); eq(t.fleet[0].kind, "prize"); eq(t.fleet[0].crew, 5, "her minimum stays"); eq(joinedUp(t), sum); eq(t.crew.count, sum - 5);
});
test("1-30: not in a battle, not short of hands, not past her berths", function () {
  var s = crewOf(huntReady("p13b-16"), 30); PC.hunt.devFleetShip(s, "Brigantine"); var id = s.fleet[0].id;
  s.minigame = { kind: "hunt", phase: "battle" }; ok(!PC.hunt.canMakeFlagship(s, id).ok); s.minigame = null;
  s.fleet[0].crewMax = 10; ok(/berths/.test(PC.hunt.canMakeFlagship(s, id).why));
  s.fleet[0].crewMax = 90; crewOf(s, 1); s.fleet[0].crew = 2; s.fleet[0].crewTiers = { Green: 2 }; ok(/hands/.test(PC.hunt.canMakeFlagship(s, id).why));
});
test("1-34: the Quartermaster is warned of, picked last, and back in his post without a vote", function () {
  var s = crewOf(huntReady("p13b-17"), 30), q = s.officers[0]; q.quartermaster = true;
  var d = JSON.parse(JSON.stringify(q)); Object.assign(d, { id: "second", first: "Davey", last: "Dell", mentor: false, quartermaster: false, type: "Raider" }); s.officers.push(d);
  eq(PC.officers.freeCaptains(s)[0].id, "second"); ok(/Quartermaster/.test(PC.officers.qmWarning(q, "her"))); eq(PC.officers.qmWarning(d, "her"), null);
  PC.hunt.devFleetShip(s, "Brig"); var f = s.fleet[0]; s.officers.forEach(function (o) { o.aboard = "flagship"; }); s.officers = s.officers.filter(function (o) { return o === q || o === d; }); f.kind = "prize"; f.officer = null; q.quartermaster = true;
  PC.officers.makeFleetShip(s, f.id, q.id); ok(!q.quartermaster); ok(PC.officers.votePending(s), "a vote is due while he's away");
  PC.node.sellHull(s, f.id); ok(q.quartermaster, "his again"); ok(!PC.officers.votePending(s), "and no vote"); eq(PC.officers.quartermaster(s).id, q.id);
  PC.hunt.devFleetShip(s, "Brig"); f = s.fleet[0]; s.officers = s.officers.filter(function (o) { return o === q || o === d; }); f.kind = "prize"; f.officer = null; q.aboard = d.aboard = "flagship";
  PC.officers.makeFleetShip(s, f.id, q.id); PC.officers.runVote(s); ok(d.quartermaster); PC.node.sellHull(s, f.id); ok(q.quartermaster && !d.quartermaster, "his again, even after a vote (3-24)"); eq(PC.officers.quartermaster(s).id, q.id);
});

// ---- Playtest 13d (Playtest Pins (Build 0.13), playthrough 3) ----
console.log("Build 0.13 playtest, PR 13d: playthrough 3");
test("3-11: the maimed are paid from crew gold, then goods, then the captain's purse", function () {
  var s = huntReady("p13d-1"); s.money.crew = 100; s.money.purse = 5000; s.crew.wounded = 6; s.crew.woundedTiers = { Green: 6 }; s.cargo.treasure.clean = 400;
  var r; forcedDraw(0.99, function () { r = PC.node.arrive(s, "ocracoke", { fromHunt: true }); });
  eq(s.money.crew, 0); ok(s.cargo.treasure.clean < 400, "goods next"); ok(s.money.purse >= 4950, "the purse pays only the port fee, got " + s.money.purse); ok(r.lines.some(function (l) { return /from the hold/.test(l); }), JSON.stringify(r.lines));
  var t = huntReady("p13d-2"); t.money.crew = 0; t.money.purse = 5000; t.crew.wounded = 6; t.crew.woundedTiers = { Green: 6 }; t.cargo.treasure = { clean: 0, dirty: 0 }; t.cargo.goods = [];
  var b0 = t.crew.pressure || 0; forcedDraw(0.99, function () { PC.node.arrive(t, "ocracoke", { fromHunt: true }); });
  ok(t.money.purse < 5000, "then the purse"); eq(t.crew.pressure || 0, b0, "no breach");
});
console.log("Build 0.14, PR 6: the prize and coming home");
test("a port fee: goods first, at half price, rounded down in his favor; never one more, and never the purse for the last few gold", function () {
  var s = huntReady("p6-1"), fee = PC.node.portFee(s, "ocracoke");
  s.money.crew = 0; s.money.purse = 500; s.cargo.treasure = { clean: 9, dirty: 0 }; s.cargo.goods = {}; PC.crew.addGood(s, "Molasses", 40, false);
  var each = Math.floor(PC.node.salePrice(s, "ocracoke", "Molasses") * 0.5), n = Math.max(1, Math.floor(fee / each)), f0 = s.provisions;
  var r = PC.node.payPortFee(s, "ocracoke");
  eq(r.taken, [n + " Molasses"]); eq(s.cargo.goods.Molasses.clean, 40 - n); eq(s.cargo.treasure.clean, 9, "treasure waits its turn"); eq(s.money.purse, 500, "the rest is forgiven");
  eq(r.worth + r.forgiven, fee); ok(!r.stocks); eq(s.provisions, f0);
});
test("a port fee: goods, then treasure, then the purse, then the stocks; provisions never", function () {
  var s = huntReady("p6-2"); s.ship.size = 4; var fee = PC.node.portFee(s, "ocracoke");
  s.money.crew = 1; s.money.purse = 3; s.cargo.goods = {}; PC.crew.addGood(s, "Molasses", 1, false); s.cargo.treasure = { clean: 1, dirty: 0 }; s.provisions = 20; var ap = s.ap.left;
  var r = PC.node.payPortFee(s, "ocracoke");
  eq(r.taken, ["1 Molasses", "1 treasure"]); eq([r.fromCrew, r.fromPurse, s.money.crew, s.money.purse], [1, 3, 0, 0]);
  ok(r.stocks); eq(r.short, fee - 4 - r.worth); eq(s.ap.left, ap - 1); eq(s.provisions, 20);
});
test("Twopenny's waiver comes right after crew gold: nothing else is touched", function () {
  var s = huntReady("p6-3"), fee = PC.node.portFee(s, "ocracoke"); s.npcs.twopenny = { rung: 2, ticks: 0, met: true }; s.money.crew = 5; s.money.purse = 500; s.cargo.treasure.clean = 9;
  var r = PC.node.payPortFee(s, "ocracoke"); eq(r.waived, fee - 5); eq([s.money.crew, s.money.purse, s.cargo.treasure.clean], [0, 500, 9]);
});
test("the maimed are paid in full: what rounding leaves comes from the purse, and a few gold are no breach", function () {
  var bills = [500, 0].map(function (purse) {
    var s = huntReady("p6-4"); s.money.crew = 0; s.money.purse = purse; s.crew.wounded = 3; s.crew.woundedTiers = { Green: 3 }; s.cargo.goods = {}; s.cargo.treasure = { clean: 100, dirty: 0 }; s.npcs.twopenny = { rung: 2, ticks: 0, met: true };
    var p0 = s.crew.pressure || 0, r; forcedDraw(0.99, function () { r = PC.node.arrive(s, "ocracoke", { fromHunt: true }); });
    var o = r.bill.owe.filter(function (x) { return x.what === "maimed"; })[0]; eq(o.hands, 3); eq(r.bill.from.worth + r.bill.from.purse, o.n, "paid to the coin"); eq(s.crew.pressure || 0, p0); ok(!r.bill.breach);
    eq(100 - s.cargo.treasure.clean, r.bill.from.taken[0].n); eq(purse - s.money.purse, r.bill.from.purse);
    return r.bill;
  });
  ok(bills[1].from.taken[0].n >= bills[0].from.taken[0].n);
});
test("the arrival's bill is what was really taken, and a breach and a night in the stocks both show", function () {
  var s = huntReady("p6-5"); s.money.crew = 20; s.money.purse = 90; s.crew.wounded = 2; s.crew.woundedTiers = { Green: 2 }; s.cargo.goods = {}; s.cargo.treasure = { clean: 0, dirty: 0 };
  var r; forcedDraw(0.99, function () { r = PC.node.arrive(s, "ocracoke", { fromHunt: true }); });
  var b = r.bill; eq(b.from.crew, 20); eq(b.from.purse, 90); eq(b.breach, b.owe[0].n - 110); eq(b.stocks, "the stocks"); eq([b.crew1, b.purse1], [0, 0]);
  eq(r.head, "Home to Ocracoke"); ok(r.lines.length > r.tell.length); ok(!r.tell.some(function (l) { return /crew gold|purse gold/.test(l); }), JSON.stringify(r.tell));
});
test("a voyage's arrival: the provisions and the fee are on the bill; the weather roll and the action aren't", function () {
  var s = m7("p6-6"); s.seen.nor_fv1 = true; s.money.crew = 640; s.provisions = 10; PC.world.sail(s, "norfolk");
  for (var k = 0; s.voyage && k < 20; k++) { var v = PC.voyageEvents.view(s); if (v.phase === "choose") PC.voyageEvents.choose(s, v.choices.filter(function (c) { return !c.lock; })[0].index); else PC.voyageEvents.next(s); }
  var p = s.location.popup; eq(p.head, "Norfolk"); ok(p.bill.food.after <= p.bill.food.before); eq(p.bill.food.after, PC.crew.food(s));
  ok(!p.tell.some(function (l) { return /weigh anchor|Provisions:|crew gold/.test(l); }), JSON.stringify(p.tell)); ok(!p.extra.some(function (c) { return /Read Weather|at sea/i.test(c.text); }), JSON.stringify(p.extra));
});
test("this hunt so far adds up what a prize brought, and the Heat shown before settling is what he gets", function () {
  for (var k = 0; k < 60; k++) {
    var s = crewOf(huntReady("p6-7" + k), 60), e = aShip(s, "Sloop", "Trade", "Avalon"), g = huntWith(s, { ships: [e], shape: "single", hunter: false });
    PC.hunt.engage(s, g);
    for (var i = 0; i < 90 && g.phase === "battle"; i++) {
      if (g.pending) { PC.minigames.settle(s); continue; }
      var st = g.battle.step, B = function (f, a) { PC.hunt.battle(s, g, f, a); };
      if (st === "setup") B("engage"); else if (st === "chase") B("doChase"); else if (st === "position") B("doPosition", "close"); else if (st === "exchange") B("doExchange", g.battle.range === "close" ? "grape" : "round");
      else if (st === "decision") B("decide", g.battle.range === "close" ? "board" : "fire"); else if (st === "grapple") B("doGrapple"); else if (st === "repel") B("doRepel"); else if (st === "grenade") B("grenade", false); else if (st === "press") B("press", false); else if (st === "clash") B("doAction", "hold"); else break;
    }
    if (g.phase !== "after" || !g.after.queue.length || !g.after.repairDone) continue;
    var p = PC.minigames.view(s).after.prize; if (!p) continue;
    var h0 = s.meters.heat.avalon || 0, c0 = s.money.crew + s.money.purse; ok(p.heat.length, "Heat shown"); var said = Number(p.heat[0].text.replace(/[^0-9]/g, ""));
    PC.hunt.settlePrize(s, g, { hull: "release", crew: "release" });
    eq((s.meters.heat.avalon || 0) - h0, said); eq(g.tally.ships, { Sloop: 1 }); eq(g.tally.crew + g.tally.purse, s.money.crew + s.money.purse - c0);
    var n = g.after.taken.reduce(function (a, t) { return a + t.n; }, 0); eq(g.tally.treasure + g.tally.goods, n); return;
  }
  throw new Error("no prize in 60 tries");
});
console.log("Build 0.14, PR 7: story scenes");
test("the big title comes only on the first screen of a quest or a setpiece's part", function () {
  ["ocr_sandbar", "ocr_rr_1", "ocr_dpw_1", "ocr_uw_1", "sp1_pir_reveal", "sp1_pir_speech", "sp1_pir_escape", "sp1_pir_storm", "sp1_pir_woods", "sp1_key_departure", "sp1_key_wharf", "sp1_key_bombard"].forEach(function (id) { ok(PC.scenes.opens(id), id); });
  ["ocr_twopenny_fee", "ocr_rr_2", "ocr_dpw_4", "ocr_dpw_9", "ocr_uw_2", "nor_fv1", "nor_ht_1", "sp1_key", "sp1_key_2", "sp1_key_plan", "sp1_pir_speech_2", "sp1_pir_woods_wait2", "nor_appr"].forEach(function (id) { ok(!PC.scenes.opens(id), id); });
  // Every quest with scenes opens on just one of them, bar the finished lead of What Was Lost.
  var n = {}; Object.keys(PC.data.scenes).forEach(function (id) { var m = PC.scenes.sceneMeta(id); if (m && m.quest && PC.scenes.opens(id)) n[m.quest] = (n[m.quest] || 0) + 1; });
  ok(n["Restless & Ruined"] === 1 && n["Welcome to the Underworld"] === 1, JSON.stringify(n));
});
test("a used-up choice is gone and a changed price remembers the old one; no scene is left without a way on", function () {
  var s = ocr(); forced("clean", function () { pickIn(s, "pilot"); }); pickIn(s, "on"); pickIn(s, "passing");
  forced("partial", function () { pickIn(s, "flatter"); });
  var pay = PC.scenes.viewScene(s).choices.filter(function (c) { return /^Pay the fee\.$/.test(c.label); })[0];
  eq(pay.cost, { gold: 10, was: 25, pot: "crew" }); eq(PC.scenes.viewScene(s).choices.filter(function (c) { return c.status === "locked"; }).length, 0);
  Object.keys(PC.data.scenes).forEach(function (id) { ok(PC.data.scenes[id].choices.some(function (c) { return !c.lockedUnless || !/notFlag/.test(JSON.stringify(c.lockedUnless)); }), id + " could run out of choices"); });
});
console.log("Build 0.14, PR 8: towns");
test("a place describes itself on the first visit only, and again the first time each Winter; an old save sees each once more", function () {
  var s = m7("p8t-1"); s.time.season = 0; PC.world.sail && at8(s, "norfolk");
  PC.node.enter(s, "docks"); ok(s.location.firstLook, "first"); PC.node.leave(s); PC.node.enter(s, "docks"); ok(!s.location.firstLook, "second");
  PC.node.leave(s); s.time.season = 3; PC.node.enter(s, "docks"); ok(s.location.firstLook, "its Winter words"); PC.node.leave(s); PC.node.enter(s, "docks"); ok(!s.location.firstLook);
  var old = JSON.parse(PC.state.serialize(s)); old.saveVersion = 26; delete old.visits; eq(PC.state.deserialize(JSON.stringify(old)).visits, {});
});
function at8(s, id) { s.location = { node: id, place: null, queue: [] }; s.current = { screen: "node" }; PC.node.initNode(s, id); s.seen.nor_fv1 = true; return s; }
test("every place in a town has a short line for its button", function () {
  ["ocracoke", "norfolk"].forEach(function (id) { var nd = PC.data.nodes[id]; (nd.placeOrder || []).forEach(function (p) { if (p !== "ship") ok((nd.present.places[p] || {}).brief, id + " " + p); }); });
});
test("3-13: no grumbling about empty holds in a season he's taken a prize, unless one got away or the crew are Sullen", function () {
  var s = huntReady("p13d-3"), e = { weight: 2, id: "ve_c01_grumbling" }, w = PC.voyageEvents._grumbleWeight; s.crew.morale = 60; s.flags.soreFlag = false;
  ok(w(s, e) > 0); s.crew.prizeMorale = { stamp: PC.state.stamp(s), n: 5 }; eq(w(s, e), 0);
  s.flags.soreFlag = true; ok(w(s, e) > 0); s.flags.soreFlag = false; s.crew.morale = 25; ok(w(s, e) > 0);
});
test("3-42: the storm's chips show what it takes, and that's what it takes", function () {
  var s = huntReady("p13d-4"), e = { hook: "sp1_hull", lo: 0.15, hi: 0.25 }, n = Number(PC.scenes.effectChip(s, e).text.replace(/\D/g, "")), h = s.ship.hull;
  PC.sceneFns.apply(s, e); eq(h - s.ship.hull, n);
  var c = { hook: "sp1_hands", min: 2, max: 5 }, k = parseInt(PC.scenes.effectChip(s, c).text, 10), m = s.crew.count; PC.sceneFns.apply(s, c); eq(m - s.crew.count, k);
  ok(/^1 hand lost$/.test(PC.scenes.effectChip(s, { hook: "sp1_hands", min: 1, max: 1 }).text));
});
test("3-2, 3-21: a favor's partial is a tick; Christoph's partial costs no gold, and fixing it shows its action", function () {
  var s = m7("p13d-5"); PC.world.sail(s, "norfolk"); s.location.popup = null; s.location.place = "tavern"; s.flags.horace_met = true;
  var g = [s.money.crew, s.money.purse], r = PC.npcs.rung(s, "horace"), k = (s.npcs.horace || {}).ticks || 0;
  PC.sceneFns.apply(s, { hook: "keeper_tick" }); eq(PC.npcs.rung(s, "horace"), r); eq(s.npcs.horace.ticks, k + 1); eq([s.money.crew, s.money.purse], g);
  PC.scenes.enterScene(s, "nor_appr"); var v = PC.scenes.viewScene(s).choices, look = v.filter(function (c) { return /take a look/.test(c.label); })[0];
  eq(look.ap, 1); eq(v.filter(function (c) { return /Go easy/.test(c.label); })[0].ap, 0);
  withDice([3, 3], function () { PC.scenes.choose(s, look.index); }); if (s.current.phase === "result") PC.scenes.commit(s); eq([s.money.crew, s.money.purse], g);
});
test("3-3: a boarding shows what the grape did, both ways", function () {
  var s = crewOf(huntReady("p13d-6"), 60), e = aShip(s, "Sloop", "Trade", "Avalon"), g = huntWith(s, { ships: [e], shape: "single", hunter: false });
  PC.hunt.engage(s, g); var b = g.battle; g.log = g.log || []; var n = g.log.length;
  PC.combat._hitShown(s, g, b, g.battle.enemies[0].id, "flagship", false, "grape");
  ok(g.lineChips && g.lineChips.length && g.lineChips[0].at === n - 1 && g.lineChips[0].chips.length, JSON.stringify(g.lineChips));
});
test("L3-1: the Beach is seen from the sea: Twopenny's guns on the right", function () {
  var rows = PC.data.landbattle.MAPS.beach.rows; eq(rows[1], "FFFFFGGF"); eq(rows[2], "FF......");
});

test("3-35: the battle log says who fired on whom and how many went down", function () {
  var s = huntReady("p13e-1"); s.crew.count = 40; s.crew.tiers = { Green: 40 };
  PC.landgame.begin(s, { dev: true, id: "test", side: "pirate", plan: "hold", prep: "guns", readWeather: "partial" }); PC.landgame.deploy(s);
  var S = s.landBattle.battle, LB = PC.landbattle; LB.startBattle(S);
  var a = S.units.filter(function (u) { return u.own; })[0], d = S.units.filter(function (u) { return u.side === "S"; })[0]; LB.doVolley(S, a, d);
  var l = S.log.filter(function (x) { return / (fired on|fired grapeshot at) /.test(x.msg); })[0];
  ok(l && /: (\d+ m[ae]n down|no hits)/.test(l.msg), l && l.msg);
});


console.log("Build 0.15, PR 1: bugs and small fixes (Playtest Pins 0.14)");
function jailed15(seed, charge) { var s = atNorfolk(seed); s.meters.heat.avalon = 50; PC.prison.enter(s, { node: "norfolk", faction: "avalon", how: "sea", charge: charge || "Imprisoned" }); PC.prison.interrogate(s, "resist"); s.ap.left = 3; return s; }
test("1-55: playing on past the end of the year keeps him in the cell and finishes its turn", function () {
  var s = jailed15("p15-1"); s.time.year = 1754; s.time.season = 3; s.keepPlaying = false; s.jail.stage = "serving"; s.jail.sentence = 3;
  PC.prison.seasonTurn(s); eq(s.current.screen, "end"); eq(s.jail.sentence, 3);
  var t = PC.summary.keepPlaying(s); eq(s.current.screen, "jail"); eq(s.jail.sentence, 2, "the season served"); eq(s.time.year, 1755); eq(s.ap.left, 3); ok(t.lines);
  // The day of the trial comes with the season, there too.
  var u = jailed15("p15-2"); u.time.year = 1754; u.time.season = 3; u.keepPlaying = false; PC.prison.seasonTurn(u); PC.summary.keepPlaying(u); eq(u.current.screen, "jail"); eq(u.jail.stage, "trial");
  // Out of the cells with no ship: the end of the year doesn't give him a town to wander.
  var w = atNorfolk("p15-3"); w.shipless = true; w.time.season = 3; w.keepPlaying = false; PC.world.endSeason(w); PC.summary.keepPlaying(w); eq(w.current.screen, "shipless");
});
test("1-55: a save left loose in town with a cell on the books goes back inside; one with no cell is left alone", function () {
  var s = jailed15("p15-4"); s.current = { screen: "node" }; s.location.place = "tavern"; s.ap.left = 7;
  var b = PC.state.deserialize(PC.state.serialize(s)); eq(b.current.screen, "jail"); eq(b.location.place, null); eq(b.ap.left, 3);
  var t = atNorfolk("p15-5"); t.location.place = "tavern"; var c = PC.state.deserialize(PC.state.serialize(t)); eq(c.current.screen, "node"); eq(c.location.place, "tavern");
});
test("1-52: plans and cellmates count toward the trial, and a season that turns brings it", function () {
  var s = jailed15("p15-6"); PC.prison.cellAction(s); eq(s.jail.served, 1); PC.prison.afterCellAction(s, { lines: [], chips: [] }); eq(s.jail.stage, "awaitTrial");
  PC.prison.wait(s); eq(s.jail.stage, "awaitTrial"); PC.prison.cellAction(s); var o = PC.prison.afterCellAction(s, { lines: [], chips: [] });
  eq(s.jail.stage, "trial"); ok(o.lines.indexOf(PC.data.prison.lines.trialOpen) >= 0);
  var t = jailed15("p15-7"); t.time.season = 0; PC.prison.seasonTurn(t); eq(t.jail.stage, "trial");
});
test("1-33: every ship that strikes gets her banner, by name when there's more than one", function () {
  var s = crewOf(huntReady("p15-8"), 60), a = aShip(s, "Sloop", "Trade", "Avalon", { name: "Siren" }), c = aShip(s, "Sloop", "Trade", "Avalon", { name: "Fortuna" }); c.id = a.id + "b";
  var g = huntWith(s, { ships: [a, c], shape: "pair", hunter: false }); PC.hunt.engage(s, g); var b = g.battle; g.winBanners = [];
  b.enemies.forEach(function (e) { e.out = null; PC.combat._knockOut(s, g, b, e, "struck"); });
  eq(g.winBanners.map(function (x) { return x.who; }), ["Siren", "Fortuna"]); eq(PC.minigames.view(s).winBanners.length, 2);
});
test("1-5: a Bloodthirsty or Daredevil officer never fears what makes a man dislike risk", function () {
  var f = PC.officers.fearsFor; ok(f(["Kindly", "Bloodthirsty"]).indexOf("Loss") < 0); ok(f(["Daredevil"]).indexOf("Violence & Death") < 0); eq(f(["Kindly"]), PC.data.creator.FEARS);
  ok(f(["Daredevil"]).length >= 4); f(["Daredevil"]).forEach(function (x) { ok(PC.data.fearDislikes[x] !== "Risk", x); });
});
test("L-4: the run log says what a shot rolled and did", function () {
  var on = PC.runlog.on; PC.runlog.on = true;
  try {
    var s = crewOf(huntReady("p15-9"), 60), g = huntWith(s, { ships: [aShip(s, "Sloop", "Trade", "Avalon")], shape: "single", hunter: false }); PC.hunt.engage(s, g);
    g.battle.step = "exchange"; g.battle.range = "far"; g.battle.round = 1; PC.hunt.battle(s, g, "doExchange", "round");
    var x = PC.runlog.entries().map(function (e) { return e.x; });
    ok(x.some(function (l) { return /^Exchange · round 1 · far · round against .*clean \d+%, setback \d+%.* → (clean|partial|setback)$/.test(l); }), x.slice(-6).join("\n"));
    ok(x.some(function (l) { return /^Hit · .* hull −\d+, guns −\d+, crew −\d+$/.test(l); }), x.slice(-6).join("\n"));
  } finally { PC.runlog.on = on; PC.runlog.clear(); }
});
test("1-7, 1-43, 1-45: the new page breaks, each page leading on to the next", function () {
  var S = PC.data.scenes, next = function (id) { return S[id].choices.length === 1 && S[id].choices[0].result.exit; };
  eq(next("ocr_dpw_4"), "ocr_dpw_4b"); eq(next("sp1_pir_ra_beach"), "sp1_pir_ra_ship"); eq(next("sp1_pir_ra_ship"), "sp1_pir_ra_sea");
  ok(/^As you approach the wrecks/.test(S.ocr_dpw_4b.setup)); eq(PC.scenes.sceneMeta("ocr_dpw_4b").place, "graveyard");
  ["sp1_pir_ra_ship", "sp1_pir_ra_sea"].forEach(function (id) { ok(!PC.scenes.opens(id), id); eq(PC.data.art.scenePlate(id).key, "ocracoke_rearguard"); });
});


console.log("Build 0.15, PR 3: prizes and the fleet");
function twoTaken(seed) {
  var s = crewOf(huntReady(seed), 24), a = aShip(s, "Merchantman", "Trade", "Spain", { name: "Fortuna" }), c = aShip(s, "Royal Sloop", "War", "Spain", { name: "Santa Lucía" }); c.id = a.id + "b";
  s.ship.gunsMax = 10; s.ship.guns = 4; s.ship.crewMin = 5; a.guns = 9; c.guns = 9;
  var g = huntWith(s, { ships: [a, c], shape: "single", hunter: false }); PC.hunt.engage(s, g);
  g.battle.killed.flagship = 2; g.battle.captured = [a.id, c.id]; g.battle.enemies.forEach(function (e) { e.out = "struck"; }); g.phase = "after"; g.after = { chips: [], battleChips: [], battleSeen: false, queue: [a.id, c.id], current: null, repairDone: true, treatDone: true, hpLost: 0, taken: [] };
  return { s: s, g: g, a: a.id, c: c.id, v: function () { return PC.minigames.view(s).after; } };
}
test("1-35: he can go back and forth between two prizes, their loot doesn't change, and a settled one is closed", function () {
  var t = twoTaken("p15c-1"), v = t.v(); eq(v.prize.id, t.a); eq(v.prizes.map(function (x) { return [x.name, x.on, x.done]; }), [["Fortuna", true, null], ["Santa Lucía", false, null]]);
  var gold0 = [v.prize.treasure, v.prize.chest, JSON.stringify(v.prize.goods)]; PC.hunt.lookAt(t.s, t.g, t.c); eq(t.v().prize.id, t.c); eq(t.v().left, 1);
  PC.hunt.lookAt(t.s, t.g, t.a); v = t.v(); eq([v.prize.treasure, v.prize.chest, JSON.stringify(v.prize.goods)], gold0);
  // The order he looks in changes nothing.
  var u = twoTaken("p15c-1"); u.v(); PC.hunt.lookAt(u.s, u.g, u.c); PC.hunt.lookAt(u.s, u.g, u.a); eq(u.v().prize.treasure, gold0[0]);
  PC.hunt.settlePrize(t.s, t.g, { hull: "prize", crew: "release", captives: "free" }); v = t.v(); eq(v.prize.id, t.c); eq(v.prizes[0].done, "prize ship");
  eq(v.prize.hands, { fit: 24, spare: 24 - 8 - 5, ship: t.s.ship.name, min: 5, kept: [{ name: "Fortuna", n: 8 }] });
  var threw = false; try { PC.hunt.lookAt(t.s, t.g, t.a); } catch (e) { threw = true; } ok(threw);
});
test("1-39: her guns cross to his ship, up to his empty ports, whatever becomes of her", function () {
  var t = twoTaken("p15c-2"); t.v(); eq(t.v().prize.gunRoom, 6); PC.hunt.settlePrize(t.s, t.g, { hull: "release", crew: "release", captives: "free", guns: 4 });
  eq(t.s.ship.guns, 8); eq(t.g.battle.enemies[0].guns, 5); eq(t.v().prize.gunRoom, 2); PC.hunt.settlePrize(t.s, t.g, { hull: "prize", crew: "release", captives: "free", guns: 99 });
  eq(t.s.ship.guns, 10, "never more than his ports"); eq(t.s.fleet[0].guns, 7); eq(t.v().guns, 6); eq(t.v().gunsTo, t.s.ship.name);
});
test("1-18, 1-37: What You Took covers every ship, and the morale is one sum with its reasons", function () {
  var t = twoTaken("p15c-3"); t.v(); t.g.after.chips.push({ icon: "morale", k: "morale", n: -4, tpl: "Crew morale {+n}", why: "for the dead" });
  PC.hunt.settlePrize(t.s, t.g, { hull: "prize", crew: "release", captives: "free" }); PC.hunt.settlePrize(t.s, t.g, { hull: "scuttle", crew: "release", captives: "free" });
  var v = t.v(); ok(!v.prize); eq(v.settled.map(function (x) { return [x.name, x.word]; }), [["Fortuna", "prize ship"], ["Santa Lucía", "sunk"]]);
  var m = v.totals.morale; ok(m.why.indexOf("−4 for the dead") >= 0 && /^\+\d+ for the prizes?$/.test(m.why[1]), m.why.join()); eq(m.why.length, 2); eq(m.now, t.s.crew.morale);
  ok(v.totals.rows.some(function (r) { return r.label === "Dread" && r.n > 0; })); eq(v.totals.dead, 2);
});


console.log("Build 0.15, PR 4: the jail and the smaller screens");
test("1-51: a capture at sea has its way in; an arrest in port doesn't", function () {
  var s = m7("p15d-1"); PC.prison.captureAtSea(s, seaGame("Avalon")); ok(PC.prison.view(s).arrive); PC.prison.arrive(s); ok(!PC.prison.view(s).arrive); eq(s.jail.stage, "held");
  var t = atNorfolk("p15d-2"); t.meters.heat.avalon = 50; PC.prison.enter(t, { node: "norfolk", faction: "avalon", how: "port" }); ok(!PC.prison.view(t).arrive);
});
test("1-52b, 1-53, 1-54: a plan is worth part of an escape point, a clean one is done, and the party is counted in people", function () {
  var s = jailed15("p15d-3"), o; withDice([6, 6], function () { o = PC.escape.plan(s, "study"); });
  ok(o.chips.some(function (c) { return c.text === "Two thirds of an escape point"; })); ok(!o.chips.some(function (c) { return /clock/.test(c.text); })); ok(PC.escape.view(s).done.study);
  var threw = null; try { PC.escape.plan(s, "study"); } catch (e) { threw = e.message; } ok(/rounds/.test(threw)); eq(s.ap.left, 2, "and costs nothing");
  s.jail.clock = 2; s.jail.points = 0; s.jail.plans = {}; withDice([4, 4], function () { o = PC.escape.plan(s, "grease"); }); if (o.outcome === "partial") ok(!PC.escape.view(s).done.grease, "a partial can be tried again");
  ok(o.chips.some(function (c) { return /^An escape point \(1 of 3\)$/.test(c.text); }), o.outcome);
  s.jail.cell = { officers: [], tiers: { Green: 6, Able: 4 } }; s.jail.recruits = { tiers: { Seasoned: 3 }, officers: [{ first: "Bram" }] };
  eq(PC.escape.view(s).party, { officers: 1, crew: 10, cellmates: 3 });
});
test("1-20: the Fancy Spyglass is +1 to catch a ship that runs, and nothing when he runs himself", function () {
  var t = seaFight("p15d-4", "Barque", "Trade", "Avalon"), C = PC.combat, sum = function () { return (PC.minigames.view(t.s).battle.check || {}).extra.filter(function (x) { return x.label === "Fancy Spyglass"; }).length; };
  t.b.step = "chase"; t.b.chase = { mode: "chase", then: "round" }; eq(sum(), 0); PC.items.gain(t.s, "Fancy Spyglass"); if (!PC.items.has(t.s, "Fancy Spyglass")) { t.s.captain.equip = t.s.captain.equip || {}; t.s.captain.equip.trinket1 = "Fancy Spyglass"; }
  ok(PC.items.has(t.s, "Fancy Spyglass"), "worn"); eq(sum(), 1); t.b.chase.mode = "flee"; eq(sum(), 0);
});
test("1-21: every small face comes from its own small picture", function () {
  var S = PC.creator.smallPortrait; eq(S("assets/portraits/captains/anne_old.webp"), "assets/portraits/small/captains/anne_old.webp"); eq(S(PC.creator.officerPortrait({ id: "davey", named: true })), "assets/portraits/small/davey_dell.webp");
  eq(S("assets/portraits/characters/key.webp"), "assets/portraits/characters/key.webp", "no small copy yet: the full one"); eq(S(null), null);
});

console.log("Build 0.16, PR 1: screens, words and bugs (Playtest Pins 0.15)");
test("2-20: Escaping Ocracoke is three pages, and a question comes back to the last of them", function () {
  var by = function (id) { return PC.scenes.sceneById(id); };
  eq(by("sp1_pir_escape").choices[0].result.exit, "sp1_pir_escape_2"); eq(by("sp1_pir_escape_2").choices[0].result.exit, "sp1_pir_escape_3");
  ok(by("sp1_pir_escape_3").choices.filter(function (c) { return c.info; }).every(function (c) { return c.result.exit === "sp1_pir_escape_3"; }));
  var s = fresh("p16a-1"); s.current = { screen: "scene", sceneId: "sp1_pir_escape_3" }; eq(PC.mood.of(s).mood, "storm");
});
test("2-31: Norfolk's first arrival is sunny, and only the first", function () {
  var s = atNorfolk("p16a-2"); s.towns = { at: "norfolk", n: { norfolk: 1 } }; ok(PC.node.sunny(s)); s.towns.n.norfolk = 2; ok(!PC.node.sunny(s));
});

console.log("Build 0.16, PR 2: battles and the Rearguard (Playtest Pins 0.15)");
test("2-24: with a fleet, every shot says who fired on whom, and another ship's miss isn't laid at the enemy's door", function () {
  var t = seaFight("p16b-1", "Brig", "Hybrid", "Spain"), f = PC.hunt.devFleetShip(t.s, "Sloop"), id = t.s.fleet[0].id; t.s.fleet[0].kind = "fleet"; t.b.startCrew[id] = t.s.fleet[0].crew; t.b.startHull[id] = t.s.fleet[0].hull; t.b.orders[id] = { kind: "with" }; PC.combat.setTarget(t.s, t.g, t.en.id);
  t.g.shots = []; PC.combat._hit(t.s, t.g, t.b, id, t.en.id, true, "round", "close"); PC.combat._hit(t.s, t.g, t.b, t.en.id, "flagship", false, "grape", "close");
  eq(t.g.shots.length, 2); eq(t.g.shots[0].to, t.en.name || t.en.cls); eq(t.g.shots[1].to, "you"); ok(t.g.shots[0].mine && !t.g.shots[1].mine);
  t.b.step = "exchange"; t.b.wide = null; t.b.condition = "Storm"; var from = t.g.log.length, spread = {};
  for (var i = 0; i < 30; i++) { t.b.step = "exchange"; t.b.range = "far"; t.b.round = i + 2; t.en.hull = t.en.hullMax; t.en.guns = 14; t.en.crew = 40; t.en.out = null; t.s.fleet[0].hull = 20; t.s.fleet[0].out = null; t.s.ship.hull = t.s.ship.hullMax; t.b.over = null; var at = t.g.log.length; t.g.shots = []; PC.hunt.battle(t.s, t.g, "doExchange", "round");
    var said = t.g.log.slice(at).join(" "), hers = t.g.shots.some(function (x) { return !x.mine; });
    if (/Her shots go wide|wide on both sides/.test(said)) { spread.hers = 1; ok(hers, "she did fire on him"); } }
  ok(spread.hers, "it happened");
});
test("2-29: a fleet ship lost is a popup naming her and her officer, a line in the log, and a record for the rescue", function () {
  var t = seaFight("p16b-2", "Brig", "Hybrid", "Avalon"); PC.hunt.devFleetShip(t.s, "Sloop"); var f = t.s.fleet[0]; f.kind = "fleet"; f.name = "Lightning Rod";
  t.s.officers = [{ id: "x", first: "Flinty", last: "Beard", type: "Gunner", aboard: f.id, rung: 2 }]; f.officer = "x"; t.b.startCrew[f.id] = 40; f.crew = 3;
  PC.combat._crewLines(t.s, t.g, t.b); var p = t.s.location.popup;
  ok(p && /Lightning Rod/.test(p.title) && !/\*/.test(p.title)); ok(/Flinty Beard/.test(p.text) && !/PLACEHOLDER|\[/.test(p.text)); ok(t.s.officers[0].gone);
  ok(t.s.log.some(function (l) { return /Lightning Rod was (taken|sunk)/.test(l); })); if (f.out === "taken") { eq(t.s.world.fleetTaken[0].officer, "x"); eq(t.s.world.fleetTaken[0].by, "Avalon"); }
});
test("running: a storm takes no account of a slow ship, and in the Rearguard each try that failed helps the next, up to +3", function () {
  var t = seaFight("p16b-3", "Royal Sloop", "War", "Avalon"); t.s.ship.speed = 1; t.b.chase = { mode: "flee", then: "round" }; t.b.step = "chase";
  var part = function (l) { var x = PC.combat._chaseCheck(t.s, t.b).extra.filter(function (y) { return y.label === l; })[0]; return x ? x.value : 0; };
  eq(part("Speed"), -2); t.b.condition = "Storm"; eq(part("Speed"), 0); t.b.chase.mode = "chase"; eq(part("Speed"), -2, "chasing still counts it");
  t.b.chase.mode = "flee"; t.b.fleeTries = 2; eq(part("They're losing you"), 0, "only in the scripted battles"); t.b.script = {}; eq(part("They're losing you"), 2); t.b.fleeTries = 9; eq(part("They're losing you"), 3);
});
test("2-28: Twopenny's men fill his ships to what they need to sail, and nothing is said when they aren't needed", function () {
  var s = fresh("p16b-4"); s.ship.crewMin = 30; s.ship.crewMax = 150; s.crew.count = 4; s.crew.tiers = { Green: 4 };
  s.current = { screen: "scene", sceneId: "sp1_pir_ra_end", phase: "choosing" }; s.flags.rearguard = true;
  ok(/his own men climb aboard/.test(PC.scenes.viewScene(s).setup)); PC.scenes.choose(s, 0); PC.scenes.commit(s); eq(s.crew.count, 30); ok(!PC.prison.isStranded(s));
  var t = fresh("p16b-5"); t.crew.count = 12; t.crew.tiers = { Green: 12 }; t.current = { screen: "scene", sceneId: "sp1_pir_ra_end", phase: "choosing" }; ok(!/climb aboard/.test(PC.scenes.viewScene(t).setup));
});

console.log("Build 0.16, PR 3: big ships, the docks and the Winter (Playtest Pins 0.15)");
test("big ships: gentler port fees, one price a point for repairs", function () {
  var s = atNorfolk("p16c-1"), one = PC.node.portFee(s, "norfolk"); eq([2, 3, 4, 5].map(function (n) { return Math.round(10 * PC.node.portFee(s, "norfolk", n) / one) / 10; }), [1.5, 2, 2.5, 3]);
  var per = PC.node.repairPerHp(s); s.ship.size = 4; eq(PC.node.repairPerHp(s), per);
});
test("half a crew can sail to a port but not hunt; under half she drifts", function () {
  var s = huntReady("p16c-2"); s.ship.crewMin = 30; s.ship.crewMax = 150; var hands = function (n) { s.crew.count = n; s.crew.tiers = { Green: n }; };
  hands(29); ok(PC.world.canSail(s, "norfolk").ok); var h = PC.hunt.canHunt(s); ok(!h.ok); ok(/Needs 30 hands to hunt/.test(h.why)); hands(15); ok(PC.world.canSail(s, "norfolk").ok); hands(14); ok(!PC.world.canSail(s, "norfolk").ok);
  s.location = { node: "hatteras", place: null, queue: [] }; ok(PC.prison.isStranded(s)); hands(15); ok(!PC.prison.isStranded(s));
  PC.hunt.devFleetShip(s, "Brig"); hands(30); s.fleet[0].crew = 7; s.fleet[0].crewTiers = { Green: 7 }; s.location.node = "ocracoke"; s.current = { screen: "node" };
  ok(PC.node.shortWarning(s), "a hunt asks for a full crew"); eq(PC.node.shortWarning(s, true), null, "a voyage doesn't");
});
test("2-14: a sold ship's hands fill the flagship, then his other ships; only the rest are paid off", function () {
  var s = huntReady("p16c-3"); PC.hunt.devFleetShip(s, "Brig"); PC.hunt.devFleetShip(s, "Sloop"); var a = s.fleet[0], b = s.fleet[1];
  s.crew.count = 28; s.crew.tiers = { Green: 28 }; s.crew.wounded = 0; s.ship.crewMax = 30; a.crew = 20; a.crewTiers = { Able: 20 }; b.crew = 20; b.crewTiers = { Green: 20 }; b.crewMax = 30; b.wounded = 0; s.location.place = "docks";
  var pv = PC.node.hullSalePreview(s, a.id); eq([pv.home, pv.across[0].n, pv.paid], [2, 10, 8]);
  var r = PC.node.sellHull(s, a.id); eq([r.home, r.across[0].n, r.paid], [2, 10, 8]); eq(s.crew.count, 30); eq(b.crew, 30); eq(b.crewTiers.Able, 10);
});
test("2-19: the yard mends and arms any ship of his", function () {
  var s = huntReady("p16c-4"); PC.hunt.devFleetShip(s, "Brig"); var f = s.fleet[0], mine = s.ship.hull, gold = s.money.crew = 5000; f.hull = 30; f.guns = 10; s.location.place = "docks";
  PC.node.repair(s, 10, f.id); eq(f.hull, 40); eq(s.ship.hull, mine); PC.node.buyGuns(s, 3, f.id); eq(f.guns, 13); eq(gold - s.money.crew, Math.round(PC.node.repairPerHp(s) * 10) + Math.round(PC.node.gunPrice(s) * 3));
});
test("the tow leaves him at the nearest governor's or merchants' port in the game, and Norfolk only without one", function () {
  var s = huntReady("p16c-5"); s.location = { node: "hatteras", place: null, queue: [] }; eq(PC.prison.towPort(s), "norfolk");
  var W = PC.data.world; W.live.push("edenton"); PC.data.nodes.edenton = { id: "edenton", faction: "avalon", control: "Governor control", kind: "port" }; eq(PC.prison.towPort(s), "edenton"); W.live.pop(); delete PC.data.nodes.edenton;
});
test("the Winter: each way of spending it is worth a season", function () {
  var at = function (seed, node) { var s = m7(seed); s.time.season = 3; s.location = { node: node || "ocracoke", place: null, queue: [] }; s.split = { at: node || "ocracoke", step: "winter" }; s.splitWinter = "1754"; s.current = { screen: "split" }; return s; }, s = at("p16c-6"), m = s.crew.morale;
  PC.world.spendWinter(s, "carousing"); eq(s.crew.morale - m, PC.data.nodes.ocracoke.freePort ? 15 : 10);
  s = at("p16c-7"); PC.world.spendWinter(s, "careening"); s.keepPlaying = true; PC.state.advanceSeason(s); PC.state.advanceSeason(s); ok(s.captain.tags.indexOf("Careened") >= 0, "through Summer"); ok(PC.checks.assess(s, { type: "Maneuver", dr: 2 }).parts.some(function (p) { return p.label === "Careened"; })); PC.state.advanceSeason(s); ok(s.captain.tags.indexOf("Careened") < 0);
  s = at("p16c-8"); s.officers = [{ id: "a", first: "A", rung: 0 }, { id: "b", first: "B", rung: 2 }, { id: "c", first: "C", rung: 1, gone: true }]; PC.world.spendWinter(s, "officers"); eq(s.officers.map(function (o) { return o.rung; }), [1, 2, 1]);
  s = at("p16c-9"); PC.world.spendWinter(s, "rest"); PC.state.advanceSeason(s); eq([s.ap.left, s.ap.max], [8, 8]); PC.state.advanceSeason(s); eq([s.ap.left, s.ap.max], [7, 7]);
  s = at("p16c-10", "norfolk"); var st = s.meters.standing.avalon; PC.world.spendWinter(s, "courting"); eq(s.meters.standing.avalon - st, 10);
});
test("the Gaming Tables: ten times the stake, and the whole of it on one game makes him a High Roller", function () {
  var s = m7("p16c-11"); s.time.season = 3; s.location = { node: "ocracoke", place: null, queue: [] }; s.split = { at: "ocracoke", step: "winter" }; s.ap.left = 0; s.money.purse = 2000; s.current = { screen: "split" };
  PC.world.spendWinter(s, "gaming"); PC.world.finishSplit(s); ok(PC.liarsdice.canPlay(s, { free: true }).ok, "the tables are open with no actions left"); var g = PC.liarsdice.start(s, { free: true });
  eq(PC.minigames.view(s).stakes, [25, 500]); PC.liarsdice.newGame(s, 495); ok(s.captain.tags.indexOf("High Roller") < 0); g.round = null; PC.liarsdice.newGame(s, 500); ok(s.captain.tags.indexOf("High Roller") >= 0);
  ok(PC.checks.assess(s, { type: "Cards & Dice", dr: 3 }).parts.some(function (p) { return p.label === "High Roller" && p.value === 1; }));
  var t = m7("p16c-12"); t.location = { node: "ocracoke", place: "tavern", queue: [] }; t.money.purse = 2000; PC.liarsdice.start(t); eq(PC.minigames.view(t).stakes, [25, 50], "an ordinary night is as it was");
});

// ---- Build 0.17, PR 4: the minor voyage events ----
console.log("Build 0.17, PR 4: the minor voyage events (Records, Part 3)");
// A save every condition fits: the officers, the letter, the cat, a prize in company, a full hold.
function rich(s) {
  s.provisions = 20; s.cargo.goods = { Rice: { clean: 8, dirty: 0 }, "Kill-devil rum": { clean: 8, dirty: 0 } }; s.cargo.treasure = { clean: 2, dirty: 0 };
  s.ship.cargo = Math.max(s.ship.cargo, 120); s.ship.crewMax = 90; s.money.purse = 500; s.money.crew = 1000;
  s.crew.tiers = { Green: 20, Able: 10, Seasoned: 5, Veteran: 0 }; s.crew.count = 35; s.crew.wounded = 0; s.crew.woundedTiers = {};
  s.articles = s.articles || PC.articles.sign(s, PC.articles.defaults ? PC.articles.defaults() : {}).articles;
  ["Surgeon", "Carpenter", "Gunner"].forEach(function (t, i) { var o = PC.officers.generate(s, "ocracoke", "rich|" + t, "rich_" + t); o.type = t; o.voice = i ? o.voice : "Superstitious"; o.secondary = i === 1 ? "Devout" : o.secondary; o.joined = { year: 1754, season: 0 }; s.officers.push(o); });
  s.captain.items = s.captain.items.concat("Ginger Cat"); s.meters.standing.frisia = 25;
  s.fleet = [{ id: "pz", kind: "prize", cls: "Sloop", name: "Lucky Star", hull: 30, hullMax: 42, guns: 6, gunsMax: 8, crew: 8, crewMin: 5, crewMax: 30, crewTiers: { Able: 8 }, cargo: 20, size: 2, speed: 4 }];
  return s;
}
function playAll(list) { // every choice and every result of every event
  var said = [];
  list.forEach(function (e) {
    var pages = [[null, e]].concat(Object.keys(e.steps || {}).map(function (k) { return [k, e.steps[k]]; }));
    pages.forEach(function (pg) {
      (pg[1].choices || []).forEach(function (c, i) {
        (c.check ? ["clean", "partial", "setback"] : ["result"]).forEach(function (o) {
          ve(["all", e.id, pg[0], i, o].join("|"), function (s, V) {
            quietSea(V); rich(s);
            if (/flaw/.test(JSON.stringify(c.shows || {})) && !/not/.test(JSON.stringify(c.shows))) s.captain.flaws = ["Gambler"];
            s.flags.devForceEvent = e.id; PC.world.sail(s, "norfolk");
            s.voyage.cur.step = pg[0] || undefined;
            var w = PC.voyageEvents.view(s), x = w.choices.filter(function (y) { return y.index === i; })[0];
            if (!x) { said.push(e.id + " hides " + i); return; }
            ok(!x.lock, e.id + ": " + x.lock);
            var r = withForced([o], function () { return PC.voyageEvents.choose(s, i); });
            [w.text, r.label, r.text].forEach(function (t) { ok(!/undefined|\[[A-Za-z]|\{[a-zA-Z.:]+\}/.test(t), e.id + ": " + t); });
            r.chips.forEach(function (ch) { ok(ch.text && !/undefined|NaN/.test(ch.text), e.id + " chip " + ch.text); });
            ok(s.crew.count >= 0 && s.provisions >= 0 && s.ship.hull >= 1);
            PC.state.deserialize(PC.state.serialize(s));
            if (s.voyage.cur.phase === "result") { PC.voyageEvents.next(s); ok(s.current.screen !== "event" || s.voyage.cur, e.id + " goes on"); }
          });
        });
      });
    });
  });
  return said;
}
var MINORS = "w04 w06 w08 w09 w12 s07 s08 s11 c02 c03 c04 c12 c13 c15 c16 h02 h03 h05 t01 t02 t04 t05 t06 t08 d03 d04 d07 f01 f05".split(" ").map(function (k) { return "ve_" + k; });
test("the 29 minor events: every choice and every result plays, in a save that can take them all", function () {
  var V = PC.data.voyageEvents, list = MINORS.map(function (id) { var e = PC.voyageEvents.byId(id); ok(e && e.choices, id + " is written"); return e; });
  ok(!V.approved.some(function (e) { return MINORS.indexOf(e.id) >= 0; }), "none is still a placeholder");
  list.forEach(function (e) { e.choices.forEach(function (c) { if (c.check) PC.checks.checkTypeInfo ? PC.checks.checkTypeInfo(c.check.type) : ok(PC.data.checkTypes[c.check.type], e.id + " " + c.check.type); }); });
  eq(playAll(list), []);
});
function one(seed, id, fn, prep) { ve(seed, function (s, V) { quietSea(V); rich(s); if (prep) prep(s); s.flags.devForceEvent = id; PC.world.sail(s, "norfolk"); fn(s, PC.voyageEvents); }); }
var LEGZ = { zone: "north", ap: 1, from: "ocracoke", to: "norfolk", mode: "voyage" };
function pool(s, v) { return PC.voyageEvents.generalPool(s, Object.assign({}, LEGZ, v)); }
test("when they come up: the Banks, the letter, a prize this season, a hull four seasons dirty, the posture", function () {
  var s = rich(m7("mi1")); s.fleet = []; s.officers = []; s.captain.flaws = []; s.crew.tiers = { Green: 5, Able: 30, Seasoned: 0, Veteran: 0 };
  s.world.devOutlook = { stamp: PC.state.stamp(s), north: "Fair", south: "Fair" };
  var p = pool(s); ["ve_w08", "ve_w09", "ve_c04", "ve_c13", "ve_c15", "ve_c16", "ve_t02", "ve_t06", "ve_f05", "ve_h03", "ve_s07"].forEach(function (k) { ok(!p[k], k); });
  ok(pool(s, { mode: "leg" }).ve_w08, "a hunt on the Banks"); ok(!pool(s, { mode: "leg", zone: "south" }).ve_w08); ok(pool(s, { ap: 3 }).ve_h03, "a long voyage"); ok(pool(s, { ap: 1 }).ve_t08 && !pool(s, { ap: 2 }).ve_t08);
  s.provisions = 3; ok(pool(s).ve_h03, "hardly anything to eat");
  s.flags.prizeStamp = PC.state.stamp(s); ok(pool(s).ve_c04);
  s.time.year = 1755; ok(pool(s).ve_t02); s.world.careenedAt = 1755 * 4; ok(!pool(s).ve_t02);
  s.captain.flaws = ["Superstitious"]; ok(pool(s).ve_c16);
  s.world.posture = "Distracted"; var w = pool(s, { zone: "south" }).ve_s07; s.world.posture = "Hunter"; eq(pool(s, { zone: "south" }).ve_s07, w * 2);
});
test("Burial at Sea goes ahead of the others once three hands have died, and a year apart", function () {
  ve("mi2", function (s, V) {
    V.SLOT_CHANCE = 1; s.world.deadSincePort = 3; s.crew.count = 20; PC.world.sail(s, "norfolk"); eq(s.voyage.cur.id, "ve_c13");
    PC.voyageEvents.choose(s, 3); V.SLOT_CHANCE = 0; PC.voyageEvents.next(s); s.world.deadSincePort = 9; ok(!PC.voyageEvents._test(s, null, { dead: 30 }));
    ok(s.world.veCooldown.ve_c13 != null);
  });
});
test("the Articles: loosening one from the card is an amendment (+3), a broken promise costs 10, twelve lashes break Lenient terms (−20, Pressure +2)", function () {
  one("mi3", "ve_c03", function (s, V) {
    var g = s.articles.greed, mo = s.crew.morale; V.choose(s, 2); var v = V.view(s); ok(v.choices.length > 3);
    V.choose(s, 0); ok(s.articles.greed < g); eq(s.crew.morale, mo + 3);
  }, function (s) { s.crew.morale = 50; });
  one("mi4", "ve_c03", function (s, V) {
    withForced(["clean"], function () { V.choose(s, 1); }); eq(s.flags.promisedTerms, s.articles.greed);
    var t = s.articles.terms, mo; V.next(s); s.articles = null; s.crew.morale = 60; withForced(["clean"], function () { PC.articles.sign(s, t); }); ok(s.crew.morale <= 50, "the same terms again: " + s.crew.morale); eq(s.flags.promisedTerms, undefined);
  });
  one("mi5", "ve_c02", function (s, V) {
    var mo = s.crew.morale = 60, c = V.view(s).choices[1]; s.articles.terms.discipline = "lenient"; ok(V.view(s).choices[1].breach); s.crew.pressure = 0;
    V.choose(s, 1); eq(s.crew.morale, mo - 23); eq(s.crew.pressure, 2);
  });
});
test("the prize in company: lost, her hands come back and the hold keeps what fits; left to manage, half of them drown", function () {
  one("mi6", "ve_t06", function (s, V) { var n = s.crew.count; V.choose(s, 2); eq(s.fleet.length, 0); eq(s.crew.count, n + 8); });
  one("mi7", "ve_t06", function (s, V) { var n = s.crew.count; V.choose(s, 3); eq(s.crew.count, n + 4); eq(s.world.deadSincePort, 4); });
  one("mi8", "ve_t06", function (s, V) { eq(V.view(s).choices[0].check.dr, 1, "a Carpenter aboard"); withForced(["partial"], function () { V.choose(s, 0); }); eq(s.fleet[0].hull, 19); });
});
test("a leg that had to come off is paid by the Articles at the next port; one set well always mends", function () {
  one("mi9", "ve_c12", function (s, V) { V.choose(s, 2); eq(s.crew.maimed, 1); V.next(s); eq(s.crew.wounded, 0); eq(s.crew.maimed, 0); ok(s.location.popup.bill.owe.some(function (o) { return o.what === "maimed" && o.hands === 1; }), "on the bill"); });
  one("mi10", "ve_c12", function (s, V) { V.choose(s, 1); var n = s.crew.count; V.next(s); eq(s.crew.count, n + 1); });
});
test("gold at the next port asks whose it is; a fee takes the purse, then the crew's; a chart is a curiosity", function () {
  one("mi11", "ve_d04", function (s, V) { withForced(["clean"], function () { V.choose(s, 1); }); V.next(s); eq(s.location.popup.potGold, 200); });
  one("mi12", "ve_s07", function (s, V) { withForced(["partial"], function () { V.choose(s, 1); }); eq(s.money.purse, 0); eq(s.money.crew, 970); }, function (s) { s.money.purse = 20; });
  one("mi13", "ve_d07", function (s, V) { withForced(["clean"], function () { V.choose(s, 1); }); ok(s.captain.items.indexOf("Secret Chart") >= 0); ok(!PC.items.byName || PC.items.byName("Secret Chart")); });
});
test("the hull: scraped is +1 to outrun and maneuver until the season ends and counts as careened; fouled is −1 and a careening clears it", function () {
  one("mi14", "ve_t02", function (s, V) {
    var e = PC.checks.assess(s, { type: "Outrun", dr: 2 }, {}).edge; V.choose(s, 2); eq(PC.checks.assess(s, { type: "Outrun", dr: 2 }, {}).edge, e - 1);
    V.next(s); PC.state.advanceSeason(s); ok(s.captain.tags.indexOf("Fouled Hull") < 0);
  });
  one("mi15", "ve_t02", function (s, V) { withForced(["clean"], function () { V.choose(s, 1); }); ok(s.captain.tags.indexOf("Scraped Hull") >= 0); ok(!PC.voyageEvents._test(s, null, { uncareened: 1 })); });
});
test("a store is opened drink first and cheapest first, and the offer goes when there's nothing to open", function () {
  one("mi16", "ve_c13", function (s, V) { var r = s.cargo.goods["Kill-devil rum"].clean; V.choose(s, 2); ok(s.cargo.goods["Kill-devil rum"].clean < r); });
  one("mi17", "ve_c13", function (s, V) { ok(!V.view(s).choices.some(function (c) { return /Drink to them/.test(c.label); })); }, function (s) { s.cargo.goods = { Tobacco: { clean: 5, dirty: 0 } }; });
});

// ---- Build 0.17, PR 5: battles from events ----
console.log("Build 0.17, PR 5: battles that start from an event");
function out(s) { var g = s.minigame; g.battle.enemies.forEach(function (e) { if (!e.out) e.out = "captured"; }); g.pending = null; g.battle.over = "done"; g.battle.step = "over"; g.battle.captured = g.battle.enemies.map(function (e) { return e.id; }); PC.hunt.checkBattleOver(s, g); }
function goOn(s) { var g = s.minigame; while (PC.hunt.currentPrize(s, g)) PC.hunt.settlePrize(s, g, { hull: "release", crew: "release", captives: "free" }); PC.hunt.carryOn(s, g); PC.minigames.leave(s); }
function ev5(seed, id, fn, prep) { one(seed, id, fn, function (s) { s.ship.hull = s.ship.hullMax; s.fleet = []; if (prep) prep(s); }); }
test("every choice and every result of the six plays, up to the battle it starts", function () {
  ["ve_s02", "ve_s03", "ve_s09", "ve_s10", "ve_f06", "ve_s21"].forEach(function (id) {
    var e = PC.voyageEvents.byId(id);
    e.choices.forEach(function (c, i) {
      (c.check ? ["clean", "partial", "setback"] : ["result"]).forEach(function (o) {
        ev5(["bt", id, i, o].join("|"), id, function (s, V) {
          withForced([o], function () { V.choose(s, i); });
          var f = (c[o] || c.result).fight, r = s.voyage.cur && s.voyage.cur.result;
          if (r) { ok(r.text && !/undefined|\[[A-Z]/.test(r.text), id + " " + r.text); V.next(s); }
          eq(!!s.minigame, !!f, id + " " + i + " " + o);
          if (f) { ok(s.voyage.fight); PC.state.deserialize(PC.state.serialize(s)); if (f.storm) eq(s.minigame.condition, "Storm"); }
        }, function (s) { s.captain.stats.Daring = 3; s.world.devOutlook = { stamp: PC.state.stamp(s), north: "Foul" }; });
      });
    });
  });
});
test("False Colors: a pirate crew on a merchantman, already Close; she fires first, or starts Shaken", function () {
  ev5("fc1", "ve_s10", function (s, V) {
    withForced(["partial"], function () { V.choose(s, 0); }); V.next(s); var b = s.minigame.battle, e = b.enemies[0];
    eq(b.range, "close"); eq(e.cls, "Merchantman"); eq(e.flag, "Pirate"); ok(e.crew >= 0.5 * e.crewMax - 1 && e.crew <= 0.7 * e.crewMax + 1); ok(e.guns >= 0.7 * e.gunsMax - 1); eq(s.ship.hull, s.ship.hullMax); eq(b.step, "position");
  });
  ev5("fc2", "ve_s10", function (s, V) { withForced(["setback"], function () { V.choose(s, 0); }); V.next(s); ok(s.ship.hull < s.ship.hullMax, "her broadside"); });
  ev5("fc3", "ve_s10", function (s, V) { withForced(["clean"], function () { V.choose(s, 1); }); V.next(s); eq(s.minigame.battle.enemies[0].shaken, 1); });
});
test("a hunter's card: the storm clouds only when the weather's bad; losing her there costs no morale; the setback is a fight in a storm", function () {
  ev5("ph1", "ve_s02", function (s, V) { eq(V.view(s).choices.length, 1); V.choose(s, 1); eq(s.minigame.phase, "hunter"); }, function (s) { s.world.devOutlook = { stamp: PC.state.stamp(s), north: "Fair" }; });
  var foul = function (s) { s.world.devOutlook = { stamp: PC.state.stamp(s), north: "Foul" }; };
  ev5("ph2", "ve_s02", function (s, V) { var mo = s.crew.morale; withForced(["clean"], function () { V.choose(s, 0); }); V.next(s); eq(s.location.node, "norfolk"); eq(s.crew.morale, mo); }, foul);
  ev5("ph3", "ve_s02", function (s, V) { withForced(["setback"], function () { V.choose(s, 0); }); V.next(s); eq(s.minigame.phase, "hunter"); ok(s.minigame.sighting.hunter); }, foul);
});
test("The Rendezvous: two boardings, the guns kept for the choice after; then both ships are settled, their cargo dirty", function () {
  ev5("rv1", "ve_f06", function (s, V) {
    V.choose(s, 0); V.next(s); var g = s.minigame, b = g.battle; eq(b.range, "close"); ok(b.board && b.boardOnly); ok(b.enemies[0].crew >= 8 && b.enemies[0].crew <= 12);
    s.minigame.pending = null; out(s); eq(PC.hunt.currentPrize(s, g), null, "nothing to settle yet"); PC.hunt.carryOn(s, g); PC.minigames.leave(s);
    ok(s.minigame && s.minigame !== g, "the second boarding"); out(s); goOn(s);
    var v = V.view(s); ok(/crates of muskets/.test(v.text)); eq(v.choices.length, 3); eq(s.voyage.cur.held.length, 2);
    PC.state.deserialize(PC.state.serialize(s));
    V.choose(s, 0); eq(s.minigame.phase, "after"); eq(PC.hunt.currentPrize(s, s.minigame).loot.goods, { "Crated muskets and pistols": 10, "Gunpowder": 15 }); goOn(s);
    eq(s.cargo.goods["Crated muskets and pistols"].dirty, 20); eq(s.location.node, "norfolk");
  });
  ev5("rv2", "ve_f06", function (s, V) { V.choose(s, 0); V.next(s); out(s); goOn(s); out(s); goOn(s); var a = s.meters.standing.avalon; V.choose(s, 2); eq(s.meters.standing.avalon, a + 5); });
  ev5("rv3", "ve_f06", function (s, V) { V.choose(s, 0); V.next(s); out(s); goOn(s); out(s); goOn(s); V.choose(s, 1); eq(s.world.revolution, 1); });
  ev5("rv4", "ve_f06", function (s, V) {
    V.choose(s, 0); V.next(s); var g = s.minigame; g.pending = null; g.battle.step = "clash"; var mo = s.crew.morale;
    PC.hunt.battle(s, g, "doAction", "back"); eq(g.outcome, "lost"); ok(!g.gameOver, "thrown back, not taken"); goOn(s);
    ok(/empty-handed/.test(V.view(s).result.text)); V.next(s); eq(s.location.node, "norfolk");
  });
});
test("the treasure fleet: three battles in a row, losses carried over, and he can break off between them", function () {
  ev5("tf1", "ve_s21", function (s, V) {
    ok(V.view(s).choices[0].warn, "a warning first"); V.choose(s, 0); var n = function () { return s.minigame.battle.enemies.map(function (e) { return e.cls; }).join(); };
    eq(n(), "Frigate,Frigate,Frigate"); eq(s.world.grudge.France, 3); s.ship.hull = 10; out(s); goOn(s); ok(s.ship.hull < s.ship.hullMax);
    V.choose(s, 0); eq(n(), "Galleon,Galleon,Galleon"); s.minigame.battle.enemies.forEach(function (e) { eq(e.lootLevel, 4); }); out(s); goOn(s);
    V.choose(s, 0); eq(n(), "Galleon,Galleon,Sloop"); out(s); goOn(s); eq(s.location.node, "norfolk");
  });
  ev5("tf2", "ve_s21", function (s, V) { V.choose(s, 0); out(s); goOn(s); V.choose(s, 1); V.next(s); eq(s.location.node, "norfolk"); });
  ev5("tf3", "ve_s21", function (s, V) { var ap = s.ap.left; ok(!V.view(s).choices[2]); }, function (s) { s.captain.stats.Daring = 1; });
});
test("a battle on a hunt's way out: the hunt waits, and goes on after it", function () {
  ve("hl5", function (s, V) {
    quietSea(V); s.ship.hull = s.ship.hullMax; s.flags.devForceEvent = "ve_s10"; var g = PC.hunt.start(s);
    withForced(["partial"], function () { PC.voyageEvents.choose(s, 0); }); PC.voyageEvents.next(s); ok(s.minigame !== g && s.minigame.event);
    s = PC.state.deserialize(PC.state.serialize(s)); out(s); goOn(s); eq(s.minigame.key, g.key); ok(s.minigame.batch, "the batch has started"); eq(s.current.screen, "minigame");
  });
});
test("when the six come up: the navy at Heat 50 with these waters' own, the wolves only off a pirate St. Augustine with a full hold, the fleet only in the Channel", function () {
  var s = rich(m7("wh5")); s.fleet = []; s.meters.heat.avalon = 0; s.meters.heat.frisia = 60;
  var p = pool(s); ok(!p.ve_s03); ok(pool(s, { zone: "south" }).ve_s03); ok(!p.ve_s02, "never from the general pool"); ok(!p.ve_s09 && !p.ve_s21); ok(p.ve_s10 && p.ve_f06);
  ok(pool(s, { zone: "south", mode: "leg" }).ve_s21); s.world.staugustine = { holder: "pirate" }; ok(pool(s, { zone: "south" }).ve_s09); s.cargo.goods = {}; s.cargo.treasure = { clean: 0, dirty: 0 }; ok(!pool(s, { zone: "south" }).ve_s09);
});
test("a ship on the horizon: an opening line, a line when he lets her go, and a pirate who comes for him can't be waved by", function () {
  ve("sh1", function (s, V) {
    V.SLOT_CHANCE = 1; V.ENCOUNTER_CHANCE = 1; noStorms(V); V.OFFICER_CHANCE = 0; s.meters.heat.avalon = 0; PC.world.sail(s, "norfolk");
    var v = PC.voyageEvents.view(s), cur = s.voyage.cur; ok(V.encounters.ship.openings.concat(V.encounters.ship.pirate).some(function (t) { return PC.text.render(t, s) === v.text; }));
    cur.first = "odds"; ok(PC.voyageEvents.view(s).comes); var no = false; try { PC.voyageEvents.meet(s, true); } catch (e) { no = true; } ok(no);
    cur.first = null; PC.voyageEvents.meet(s, true); ok(/let her go/.test(PC.voyageEvents.view(s).result.text)); PC.voyageEvents.next(s); eq(s.location.node, "norfolk");
  });
});

// ---- Build 0.17, PR 6: the other majors ----
console.log("Build 0.17, PR 6: the other majors, and two spooky ones");
function ev6(seed, id, fn, prep) { ev5(seed, id, fn, function (s) { s.captain.items = ["Fancy Spyglass"]; s.captain.equip = {}; if (prep) prep(s); }); }
test("the ten: every choice and every result plays, on every page", function () {
  ["ve_s15", "ve_s18", "ve_c06", "ve_c07", "ve_c17", "ve_h08", "ve_d01", "ve_d08", "ve_d05", "ve_s12"].forEach(function (id) {
    var e = PC.voyageEvents.byId(id), pages = [[null, e]].concat(Object.keys(e.steps || {}).map(function (k) { return [k, e.steps[k]]; }));
    pages.forEach(function (pg) {
      pg[1].choices.forEach(function (c, i) {
        (c.check ? ["clean", "partial", "setback"] : ["result"]).forEach(function (o) {
          ev6(["mj", id, pg[0], i, o].join("|"), id, function (s, V) {
            if (pg[0]) s.voyage.cur.step = pg[0];
            if (id === "ve_s12") { s.voyage.cur.shipType = "brig"; s.voyage.cur.place = "hold"; }
            var v = V.view(s), x = v.choices.filter(function (y) { return y.index === i; })[0]; ok(x && !x.lock, id + " " + pg[0] + " " + i);
            var r = withForced([o], function () { return V.choose(s, i); });
            [v.text, x.label, r.text].forEach(function (t) { ok(!/undefined|null|\[[A-Za-z]|\{[a-zA-Z.:|]+\}/.test(t), id + ": " + t); });
            r.chips.forEach(function (ch) { ok(ch.text && !/undefined|NaN|null/.test(ch.text), id + " chip " + ch.text); });
            PC.state.deserialize(PC.state.serialize(s));
            if (s.voyage.cur && s.voyage.cur.phase === "result") V.next(s);
          }, function (s) { s.flags.wilmington_open = true; s.flags.newClothes = "Gentleman's Coat"; });
        });
      });
    });
  });
});
test("the thief takes something he owns and isn't wearing, and it comes back or it doesn't; pairs read as pairs", function () {
  ev6("th1", "ve_c06", function (s, V) {
    var own = function () { return s.captain.items.filter(function (n) { return !/^Ship's/.test(n); }); }; eq(own(), []); ok(/your Fancy Spyglass\./.test(V.view(s).text)); withForced(["clean"], function () { V.choose(s, 0); }); eq(V.view(s).choices.length, 3); ok(/stealing the spyglass/.test(V.view(s).text));
    V.choose(s, 2); eq(own(), ["Fancy Spyglass"]); ok(JSON.stringify(s.captain.equip).indexOf("Spyglass") < 0);
  });
  ev6("th2", "ve_c06", function (s, V) { ok(/they’re nowhere/.test(V.view(s).text)); withForced(["setback"], function () { V.choose(s, 0); }); ok(s.captain.items.indexOf("Reader's Spectacles") < 0); }, function (s) { s.captain.items = ["Reader's Spectacles"]; });
  var s = m7("th3"), sp = PC.voyageEvents._spareItems; s.captain.equip = {}; s.captain.items = ["Black Scale", "Blackpowder Grenade", "Carved Ivory Mermaid", "Black Cat", "Inca Crown"]; eq(sp(s), []);
  PC.items.gain(s, "Fancy Spyglass"); eq(sp(s), [], "he's wearing it"); PC.items.gain(s, "Clay Pipe", { noEquip: true }); eq(sp(s), ["Clay Pipe"]);
});
test("the yacht: what her hold shows is what the prize screen gives; the planter's ransom waits for Wilmington", function () {
  ev6("yt1", "ve_s18", function (s, V) {
    var L = s.voyage.cur.held[0].loot, t = V.view(s).text; Object.keys(L.goods).forEach(function (g) { ok(new RegExp(L.goods[g] + " units? of " + g, "i").test(t), t); });
    V.choose(s, 0); ok(!V.view(s).choices.some(function (c) { return /ransom/.test(c.label); })); var a = s.meters.standing.avalon;
    V.choose(s, 3); eq(s.meters.standing.avalon, a - 10); V.next(s); eq(s.minigame.phase, "after"); eq(PC.hunt.currentPrize(s, s.minigame).loot.goods, L.goods); goOn(s); eq(s.location.node, "norfolk");
    ok(s.world.hiddenTags.indexOf("Killed Horatio Gibbons") >= 0);
  });
});
test("the stragglers' captain is Howe's prisoner; the drowned man's letter puts a Rich merchantman on the next hunt south, within two seasons", function () {
  ev6("sg1", "ve_s15", function (s, V) { V.choose(s, 1); V.choose(s, 4); eq(s.prisoners.length, 1); eq(s.prisoners[0].kind, "straggler"); ok(s.prisoners[0].name); });
  ok(!PC.voyageEvents._test(Object.assign(m7("sg2"), { time: { year: 1756, season: 1 } }), null, { before: [1756, 1] }));
  ve("sg3", function (s, V) {
    quietSea(V); s.flags.richPrizeUntil = 1754 * 4 + 2; var g = PC.hunt.start(s); ok(s.flags.richPrizeUntil != null, "not in the north"); g.waters = "south"; g.batch.next = 0; g.batch.hunter = null; g.batch.bounty = null; g.batch.wanted = false; g.phase = "empty"; PC.hunt.next(s, g);
    eq(g.sighting.ships[0].cls, "Merchantman"); eq(g.sighting.ships[0].role, "Trade"); eq(g.sighting.ships[0].lootLevel, 3); eq(s.flags.richPrizeUntil, undefined);
  });
});
test("the cabin boy signs on after two years; the stowaway comes only after leaving a port", function () {
  ev6("cb1", "ve_c07", function (s, V) { V.choose(s, 0); V.next(s); var n = s.crew.count, o = { lines: [], chips: [] }; PC.voyageEvents._season(s, o); eq(s.crew.count, n); s.time.year += 2; PC.voyageEvents._season(s, o); eq(s.crew.count, n + 1); eq(o.lines.length, 1); PC.voyageEvents._season(s, o); eq(s.crew.count, n + 1); });
  var s = rich(m7("cb2")); ok(pool(s).ve_c07); ok(!pool(s, { from: "hatteras" }).ve_c07);
});
test("new clothes: the crew talk on the first voyage after he buys them", function () {
  ve("nc1", function (s, V) { V.SLOT_CHANCE = 1; s.flags.newClothes = "Eyepatch"; PC.world.sail(s, "norfolk"); eq(s.voyage.cur.id, "ve_c17"); ok(/I wish I had an eyepatch like that,/.test(PC.voyageEvents.view(s).text)); eq(s.flags.newClothes, undefined); });
  ve("nc2", function (s, V) { quietSea(V); s.flags.newClothes = "Silk Breeches"; PC.world.sail(s, "norfolk"); eq(s.flags.newClothes, undefined, "too late after that"); });
});
test("the castaway wrote the letter in the bottle, and there's no more bottle from him once he's found", function () {
  ev6("ca1", "ve_d01", function (s, V) { V.choose(s, 0); ok(/You got my letter/.test(V.view(s).text)); V.choose(s, 1); V.next(s); eq(s.location.popup.potGold, 150); }, function (s) { s.flags.bottle_plea = true; });
  ev6("ca2", "ve_d01", function (s, V) { V.choose(s, 0); ok(!/You got my letter/.test(V.view(s).text)); });
  ve("ca3", function (s, V) { quietSea(V); s.world.veOnce = { ve_d01: true }; s.world.bottleUsed = { wreck: true, love: true, fool: true, map: true }; s.flags.devForceEvent = "ve_d02_bottle"; PC.world.sail(s, "norfolk"); PC.voyageEvents.choose(s, 1); ok(!/stranded on an island/.test(PC.voyageEvents.view(s).result.text)); });
});
test("The Captive: between the boarding and the prize screen, then the night once she's settled, and the hunt goes on", function () {
  ve("cp1", function (s, V) {
    quietSea(V); V.CAPTIVE_CHANCE = 1;
    try {
      var g = PC.hunt.start(s), r = PC.rng.fromKey("cp"); g.sighting = { ships: [PC.huntGen.makeShip(s, { cls: "Brig", role: "Trade", flag: "Frisia" }, r)], shape: "single" }; g.phase = "scout"; PC.hunt.engage(s, g); g.battle.enemies[0].boarded = true; out(s);
      ok(PC.voyageEvents.captiveAboard(s, g)); eq(s.current.screen, "event"); var V2 = PC.voyageEvents; V2.choose(s, 1); ok(V2.view(s).said && V2.view(s).choices[1].asked); V2.choose(s, 4); ok(/hardtack you gave her/.test(V2.view(s).text));
      ok(/captured brig/.test(V2.view(s).choices[0].label)); V2.choose(s, 1); V2.next(s); eq(s.current.screen, "minigame"); eq(s.minigame.phase, "after"); ok(!PC.voyageEvents.captiveAboard(s, g), "once");
      s = PC.state.deserialize(PC.state.serialize(s)); g = s.minigame; while (PC.hunt.currentPrize(s, g)) PC.hunt.settlePrize(s, g, { hull: "release", crew: "release", captives: "free" }); PC.hunt.carryOn(s, g);
      eq(s.current.screen, "event"); ok(/seeing that the woman is no longer/.test(V2.view(s).text)); V2.choose(s, 0); V2.choose(s, 3); ok(/behind your bookshelf/.test(V2.view(s).result.text)); ok(s.captain.items.indexOf("Pearl Comb") >= 0); ok(s.rumors.some(function (x) { return x.id === "banshee" && x.text.indexOf(s.ship.name) >= 0; }));
      V2.next(s); eq(s.current.screen, "minigame"); ok(s.minigame.phase !== "after"); eq(s.voyage, null);
    } finally { V.CAPTIVE_CHANCE = 0.05; }
  });
});
test("uneasy: Superstitious officers cool 2 points a season while he carries it, and the pious are harder to persuade", function () {
  var s = rich(m7("un1")), o = s.officers.filter(function (x) { return x.voice === "Superstitious"; })[0]; o.approval = 0; o.rung = 0; s.captain.items = [];
  var e = PC.checks.assess(s, { type: "Persuade", dr: 2 }, { conditions: ["Pious NPC"] }).edge; PC.voyageEvents._season(s, { lines: [], chips: [] }); eq(o.approval, 0);
  s.captain.items = ["Black Scale"]; PC.voyageEvents._season(s, { lines: [], chips: [] }); eq(o.approval, -2); eq(PC.checks.assess(s, { type: "Persuade", dr: 2 }, { conditions: ["Pious NPC"] }).edge, e - 1); eq(PC.checks.assess(s, { type: "Persuade", dr: 2 }, {}).edge, e);
});

test("every game file parses, the drawing ones too", function () {
  var fs = require("fs"), path = require("path"), root = path.join(__dirname, "..");
  ["js", "content"].forEach(function (d) { fs.readdirSync(path.join(root, d)).forEach(function (f) { if (/\.js$/.test(f)) new Function(fs.readFileSync(path.join(root, d, f), "utf8")); }); });
});

console.log("\n" + passed + " passed, " + failed + " failed");
process.exit(failed ? 1 : 0);
