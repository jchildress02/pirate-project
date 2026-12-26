/* Pirate Chronicle — whole campaigns, played automatically (§31, §37.6).
 *
 *   node tools/campaign_sim.js [runs] [--captain Name] [--no-ashore] [--seasons 12] [--why]
 *
 * Rebuilt in build 0.11 (PR 1b, §37.12 B10). The rebalancing chat's
 * original (November 26) was a chat download that was never committed;
 * this rebuild follows Simulations and Rebalance II §1, §2 and §6. It has
 * no --rulings block: the rulings are in the build.
 *
 * Eight playtest captains (S31 §2), each built in the real creator
 * (PC.creator.build), play 3-year campaigns (Spring 1754 to Winter 1756) on
 * the build's own engine: hunts from their home port with the hunt legs'
 * voyage events and storms, weather, battles, prizes, selling to the
 * provisioner and Bobby, Forge a Clearance, the shipwright (repairs, guns,
 * upgrades to level 3), hiring, the Articles, Winter splits or holding,
 * desertion and the mutiny, Key's letter, Admiralty bounties, arrival
 * inspections and port fees, and taking a better fighting ship as the
 * flagship. Voyage events and scenes pick the choice with the best edge.
 *
 * Time ashore (S31 §1): each captain spends 1-3 actions a season ashore as
 * a stand-in for quests, dives and scenes, paying §16.6's planning band
 * (150-450 a action) into the purse. --no-ashore is the stress test.
 *
 * Not played (as in S31): optional node scenes, rumors, minigames, the
 * stash, the Battle of Ocracoke, prison past the arrest (a captured or
 * jailed captain's campaign ends), officers beyond the mentor and Davey.
 * Also not played in this rebuild: items, the shop and holdings (S31 played
 * them lightly; they moved the purse a little, not survival).
 *
 * Its policies are a rebuild, not the original file's, so its numbers sit
 * close to S31's tables, not on them.
 */
"use strict";
var path = require("path");
var root = path.join(__dirname, "..");
[
  "js/rng.js", "js/checks.js", "js/meters.js", "js/letters.js", "js/state.js", "js/text.js", "js/npcs.js", "js/crew.js", "js/articles.js", "js/node.js", "js/scenes.js", "js/quests.js", "js/officers.js", "js/rumors.js", "js/validate.js", "js/creator.js", "js/minigames.js", "js/salvage.js", "js/drinking.js", "js/liarsdice.js", "js/hunt_gen.js", "js/combat.js", "js/hunt.js", "js/summary.js", "js/world.js", "js/weather.js", "js/voyage_events.js", "js/norfolk.js", "js/inspections.js", "js/forgery.js", "js/admiralty.js", "js/prison.js", "js/escape.js", "js/mutiny.js", "js/bounties.js", "js/wanted.js", "js/items.js", "js/shop.js", "js/holdings.js", "js/devtools.js",
  "content/art.js", "content/check_types.js", "content/modifiers.js", "content/items.js", "content/creator.js", "content/ships.js", "content/names.js", "content/economy.js", "content/articles.js",
  "content/test_captain.js", "content/test_scenes.js", "content/ocracoke.js", "content/ocracoke_scenes.js", "content/quests.js", "content/rumors.js", "content/officer_lines.js", "content/minigames.js", "content/hunt.js", "content/world.js", "content/weather.js", "content/voyage_events.js", "content/norfolk.js", "content/norfolk_scenes.js", "content/inspection_scenes.js", "content/admiralty_scenes.js", "content/prison.js", "content/mutiny.js", "content/bounties.js", "content/wanted_man.js", "content/holdings.js",
].forEach(function (f) { try { require(path.join(root, f)); } catch (e) { if (e.code !== "MODULE_NOT_FOUND") throw e; } });
var PC = globalThis.PC;

var argv = process.argv.slice(2);
function arg(name, dflt) { var i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : dflt; }
var RUNS = Number(argv[0]) || 150;
var ONLY = arg("--captain", null);
var ASHORE = argv.indexOf("--no-ashore") < 0;
var SEASONS = Number(arg("--seasons", 12));
var WHY = argv.indexOf("--why") >= 0;
var LABEL = arg("--label", "");
var TRACE = argv.indexOf("--trace") >= 0;

// ---- The eight captains (S31 §2) ------------------------------------------------
// training lists the creator's six points (cap 2); free is the profession's
// free point. eng: the worst odds (Combat Advantage) each captain will take
// on, by kind (null: never). ashore: actions a season ashore.

var CAPTAINS = [
  { name: "Flinty Beard", set: "flinty", age: 38, prof: "Sailor", free: "Ride Out Storm", stats: ["Command", "Seamanship", "Grit"],
    training: { Leadership: 2, Maneuver: 2, Navigate: 1, "Ride Out Storm": 1 }, traits: ["Weatherwise", "Loyal"], flaw: "Proud",
    tags: ["Storm-Born", "Gunner's Eye", "Dead Reckoner"], mentor: { type: "Navigator", voice: "Old Salt" },
    letter: true, base: "norfolk", eng: { Trade: -1, Hybrid: 0, War: 2, Pirate: 0 }, crew: "recruit", split: "yearly", ashore: 2, bounties: true },
  { name: "Dewey Test", set: "dewey", age: 22, prof: "Soldier", free: "Marksmanship", stats: ["Daring", "Charm", "Command"],
    training: { Swordsmanship: 2, Board: 2, Leadership: 1, Maneuver: 1 }, traits: ["Bold", "Idealist"], flaw: "Reckless",
    tags: ["Silver Tongue"], mentor: { type: "Raider", voice: "Daredevil" },
    letter: false, base: "ocracoke", eng: { Trade: -1, Hybrid: -1, War: 1, Pirate: -1 }, board: "bold", crew: "recruit", split: "pressure", ashore: 1 },
  { name: "Rat Bastard", set: "rat_bastard", age: 31, prof: "Merchant", free: "Haggle", stats: ["Cunning", "Charm", "Seamanship"],
    training: { Forge: 2, Outrun: 2, Haggle: 1, Appraise: 1 }, traits: ["Shrewd", "Hard Bargainer"], flaw: "Greedy",
    tags: ["Smuggler's Friend", "Hauler"], mentor: { type: "Navigator", voice: "Penny-Pincher" },
    letter: false, base: "ocracoke", eng: { Trade: 0, Hybrid: 1, War: null, Pirate: 1 }, crew: "recruit", split: "never", ashore: 2, forge: true, sellHulls: true,
    articles: { share: "captains_due", chest: "captains_chest" } },
  { name: "Gallant LeFleur", set: "gallant", age: 33, prof: "Aristocrat", free: "Swordsmanship", stats: ["Charm", "Daring", "Cunning"],
    training: { "Strike First": 2, Persuade: 2, Board: 1, Leadership: 1 }, traits: ["Refined", "Cool-Headed"], flaw: "Proud",
    tags: ["Silver Tongue", "Flatterer"], mentor: { type: "Navigator", voice: "By-the-Book" },
    letter: true, base: "norfolk", eng: { Trade: -1, Hybrid: 0, War: 2, Pirate: 0 }, crew: "release", split: "yearly", ashore: 2, bounties: true },
  { name: "Hugh Mungus", set: "hugh", age: 24, prof: "Soldier", free: "Hold Your Ground", stats: ["Daring", "Grit", "Command"],
    training: { Brawling: 2, Board: 2, Intimidate: 2 }, traits: ["Fearless", "Stubborn"], flaw: "Hot-Tempered",
    tags: ["Brute"], mentor: { type: "Raider", voice: "Bloodthirsty" },
    letter: false, base: "ocracoke", eng: { Trade: -2, Hybrid: -1, War: 1, Pirate: -1 }, board: "bold", crew: "recruit", split: "pressure", ashore: 1 },
  { name: "Skully Bones", set: "skully", age: 35, prof: "Soldier", free: "Marksmanship", stats: ["Command", "Daring", "Grit"],
    training: { Intimidate: 2, Board: 2, Leadership: 1, Discipline: 1 }, traits: ["Vengeful", "Stern"], flaw: "Glory-Hungry",
    tags: ["Brute", "Sharpshooter"], mentor: { type: "Raider", voice: "Frightening" },
    letter: false, base: "ocracoke", eng: { Trade: -1, Hybrid: 0, War: 2, Pirate: 0 }, board: "bold", crew: "execute", split: "pressure", ashore: 1,
    articles: { share: "captains_due", quarter: "no_quarter", discipline: "strict" } },
  { name: "Anne Reed", set: "anne", age: 19, prof: "Thief", free: "Chase & Climb", stats: ["Cunning", "Daring", "Seamanship"],
    training: { Forge: 2, Outrun: 2, Maneuver: 1, Navigate: 1 }, traits: ["Wary", "Inventive"], flaw: "Distrustful",
    tags: ["Cutpurse"], mentor: { type: "Navigator", voice: "Secretive" },
    letter: false, base: "ocracoke", eng: { Trade: 0, Hybrid: 1, War: null, Pirate: 1 }, crew: "recruit", split: "pressure", ashore: 2, forge: true },
  { name: "Mary Bonny", set: "mary", age: 30, prof: "Official", free: "Petition", stats: ["Charm", "Cunning", "Command"],
    training: { Persuade: 2, Haggle: 2, Leadership: 1, Navigate: 1 }, traits: ["Honest Face", "Shrewd"], flaw: "Easily Flattered",
    tags: ["Silver Tongue", "Investigator"], mentor: { type: "Navigator", voice: "Kindly" },
    letter: true, base: "norfolk", eng: { Trade: 0, Hybrid: 1, War: 2, Pirate: 1 }, crew: "recruit", split: "yearly", ashore: 3, bounties: true },
];

// Build a captain through the real creator.
function draftFor(cp) {
  var d = PC.creator.blankDraft(), D = PC.data.creator;
  var parts = cp.name.split(" ");
  d.first = parts[0]; d.last = parts.slice(1).join(" ");
  d.age = cp.age; d.portraitSet = cp.set; d.homeCity = "Charleston";
  d.profession = cp.prof; d.freePoint = cp.free; d.loss = "A";
  cp.stats.forEach(function (s) { d.stats[s] += 1; });
  d.training = Object.assign({}, cp.training);
  d.traits = cp.traits.slice(); d.flaw = cp.flaw; d.tags = cp.tags.slice();
  D.DEBUFFS.forEach(function (x) { if (d.debuffs.length < PC.creator.debuffsRequired(d) && !PC.creator.blockedBy(d, x.id)) d.debuffs.push(x.id); });
  var mset = PC.creator.mentorPortraitChoices(d)[0];
  d.mentor = { first: "Old", last: "Hand", portraitSet: mset.set, type: cp.mentor.type, voice: cp.mentor.voice, secondary: null };
  D.OFFICER_TRAITS.some(function (t) { if (t.id !== cp.mentor.voice && !PC.creator.secondaryBlocked(d, t.id)) { d.mentor.secondary = t.id; return true; } return false; });
  d.shipName = "Sim";
  var errs = PC.creator.allErrors(d);
  if (errs.length) throw new Error(cp.name + ": " + errs.map(function (e) { return e.message; }).join("; "));
  return d;
}

// ---- Helpers -------------------------------------------------------------------

function edgeOf(s, check, conds) { try { return PC.checks.assess(s, check, { conditions: conds || [] }).edge; } catch (e) { return -9; } }
function rnd(s, what) { return PC.rng.fromKey([s.world.seed, PC.state.stamp(s), "camp", what].join("|"))(); }
function year(s) { return s.time.year - 1753; } // 1754 is Year 1
function perAction(s) { return Math.ceil(PC.world.headsAtSea(s) / 5 * (PC.state.seasonName(s) === "Winter" ? 1.5 : 1)); }
function kindOf(x) { return x.hunter ? "Hunter" : x.role === "Pirate" || x.flag === "Pirate" ? "Pirate" : x.warship || x.role === "War" ? "War" : x.role === "Hybrid" ? "Hybrid" : "Trade"; }
function strength(sh) { return (sh.gunsMax || sh.guns || 0) + (sh.hullMax || sh.hull || 0) / 10; }

// Voyage events and leg cards: the choice with the best edge (S31 §1).
function playEvent(s) {
  var guard = 0;
  while (s.voyage && s.voyage.cur && guard++ < 40) {
    var v = PC.voyageEvents.view(s);
    if (!v) break;
    if (v.encounter) { // a ship met at sea: meet her and fight it out
      var g = PC.voyageEvents.meet(s, false);
      if (g) { var r = playHunt(s, g, true); if (r !== "ok") return r; }
      continue;
    }
    if (v.phase === "vote") {
      if (v.voteStep === "pre") PC.voyageEvents.vote(s, null);
      else if (v.voteStep === "result") PC.voyageEvents.voteReact(s, v.reactions[1] ? v.reactions[1].id : v.reactions[0].id);
      else PC.voyageEvents.next(s);
      continue;
    }
    EVENTS[v.id || v.encounter || "?"] = (EVENTS[v.id || v.encounter || "?"] || 0) + (v.phase === "choose" || v.encounter ? 1 : 0);
    if (v.phase === "choose" && v.choices && v.choices.length) {
      var best = null, be = -99;
      v.choices.forEach(function (c) {
        if (c.lock) return;
        var e = c.check ? edgeOf(s, c.check, []) : -0.5; // a choice with no roll ranks below an even roll
        if (e > be) { be = e; best = c; }
      });
      if (!best) best = v.choices[0];
      PC.voyageEvents.choose(s, best.index);
      continue;
    }
    PC.voyageEvents.next(s);
  }
  if (s.gameOver) return "over";
  return "ok";
}

// A scene queued at an arrival (inspections, port beats): the open choice
// with the best odds; a choice with no roll counts as certain.
function playScenes(s) {
  var guard = 0;
  var nx = PC.node.nextQueued(s);
  if (nx && (!s.current || s.current.screen !== "scene")) PC.scenes.enterScene(s, nx);
  while (s.current && s.current.screen === "scene" && guard++ < 30) {
    if (s.current.phase === "choosing") {
      var view = PC.scenes.viewScene(s), best = null, be = -99;
      view.choices.forEach(function (c, i) {
        if (c.status !== "open") return;
        var ch = PC.scenes.sceneById(s.current.sceneId).choices[c.index != null ? c.index : i];
        var e = ch && ch.check ? edgeOf(s, ch.check, []) : 3;
        if (ch && ch.cost && ch.cost.gold && s.money[ch.cost.pot || "crew"] < ch.cost.gold) return;
        if (e > be) { be = e; best = c.index != null ? c.index : i; }
      });
      if (best == null) { s.current = { screen: "node" }; break; }
      PC.scenes.choose(s, best);
    } else if (s.current.phase === "result") {
      PC.scenes.commit(s, "crew");
    } else break;
    if (s.current && s.current.screen === "minigame") { var g = s.minigame; if (g && g.kind === "hunt") { var r = playHunt(s, g, false); if (r !== "ok") return r; } else { s.minigame = null; s.current = { screen: "node" }; } }
    if (s.current && s.current.screen === "node") { var n2 = PC.node.nextQueued(s); if (n2) PC.scenes.enterScene(s, n2); }
  }
  if (s.current && s.current.screen === "scene") s.current = { screen: "node" };
  if (s.jail || s.gameOver) return "jailed";
  if (s.current && s.current.screen !== "node" && s.current.screen !== "event") s.current = { screen: "node" };
  if (s.location) { s.location.popup = null; }
  return "ok";
}

// The mutiny (§24.13): the approach with the best edge. A setback loses the ship.
function playMutiny(s) {
  var m = s.mutiny;
  if (!m) return "ok";
  STAT.mutinies++;
  var acts = PC.mutiny.approaches(s).filter(function (a) { return !a.lock; });
  var best = acts.sort(function (a, b) { return edgeOf(s, b.check) - edgeOf(s, a.check); })[0];
  var res = PC.mutiny.choose(s, best.id);
  if (s.mutiny && s.mutiny.stage === "ringleaderFate") PC.mutiny.ringleaderFate(s, "kill");
  if (!s.mutiny || s.mutiny.stage !== "quelled") { STAT.mutinyLost++; return "mutiny"; }
  s.mutiny = null; s.current = { screen: "node" };
  return "ok";
}

// ---- The hunt --------------------------------------------------------------------

function scoutOk(s, cp, sc) {
  if (sc.ships.length > 1 && sc.shape === "escort" && cp.eng.War == null) return false;
  var ok = true;
  sc.ships.forEach(function (x) {
    var k = kindOf(x), min = cp.eng[k === "Hunter" ? "War" : k];
    if (min == null || sc.ca < min) ok = false;
    // A letter captain leaves his issuer's side and its allies alone (S31 §6).
    if (cp.letter && k !== "Pirate" && !PC.letters.covers(s, x.flag)) ok = false;
  });
  return ok;
}

function battleStep(s, g, bv, cp) {
  var B = function (fn) { return PC.hunt.battle.apply(null, [s, g, fn].concat([].slice.call(arguments, 1))); };
  var en = bv.enemies.filter(function (e) { return e.id === bv.target; })[0] || bv.enemies.filter(function (e) { return !e.out; })[0];
  var me = bv.mine[0], ratio = en ? me.crew / Math.max(1, en.crew) : 1;
  var bold = cp.board === "bold";
  var wantBoard = ratio >= (bold ? 0.6 : 0.8) || (en && en.hull < en.hullMax / 2 && ratio >= 0.5);
  switch (bv.step) {
    case "setup": return B("engage");
    case "showOfForce": return B("showOfForce", true);
    case "hunterChoice": return B("hunterChoice", bv.ca >= (bold ? -1 : 0) ? "fight" : "flee");
    case "chase": return B("doChase");
    case "press": return B("press", true);
    case "position": return B("doPosition");
    case "posChoice": return B("choosePosition", wantBoard ? "close" : "rake");
    case "exchange": return B("doExchange", wantBoard ? "grape" : "round");
    case "decision":
      var fl = PC.combat.ship(s, g.battle, "flagship");
      if (me.hull < 0.65 * me.hullMax || me.crew < 0.5 * fl.startCrew) return B("decide", "flee");
      return B("decide", wantBoard ? "board" : "fire");
    case "grapple": return B("doGrapple");
    case "repel": return B("doRepel");
    case "clash":
      var acts = bv.actions.filter(function (a) { return !a.lock; });
      var pick = acts.filter(function (a) { return a.id === "lead"; })[0] || acts.filter(function (a) { return a.id === "demand"; })[0] || acts[0];
      return B("doAction", pick.id);
    case "retarget": return B("retarget", bv.enemies.filter(function (e) { return !e.out; })[0].id);
    case "endure": return B("doEndure");
  }
  throw new Error("battle stuck at " + bv.step);
}

function settle(s, g, v, cp) {
  var pr = v.after.prize, hopts = pr.hullOptions || [];
  var hull = "release";
  var fl = hopts.filter(function (o) { return o.id === "flagship" && !o.lock; })[0];
  // A fighting ship at least 25% stronger by guns + hull ÷ 10 (S31 §6).
  if (fl && pr.role !== "Trade" && strength({ gunsMax: pr.guns, hullMax: pr.hullMax }) >= 1.25 * strength(s.ship) && s.crew.count >= pr.crewMin + (s.ship.crewMin || 5) + 4) hull = "flagship";
  else if (cp.sellHulls && hopts.some(function (o) { return o.id === "prize" && !o.lock; })) hull = "prize";
  var crew = cp.crew === "execute" && pr.execute && !pr.execute.lock ? "execute" : cp.crew === "release" ? "release" : pr.volunteers ? "recruit" : "release";
  var cf = pr.captainFate ? (pr.captainFate.kind === "bounty" ? "bring" : "prisoner") : null;
  try { PC.hunt.settlePrize(s, g, { hull: hull, crew: crew, captives: "free", captain: cf }); }
  catch (e) { PC.hunt.settlePrize(s, g, { hull: "release", crew: pr.volunteers ? "recruit" : "release", captives: "free", captain: cf }); }
  if (hull === "flagship") STAT.swaps++;
}

// Play a hunt (or a ship met at sea) to its end. Returns "ok" or how it ended.
function playHunt(s, g, encounter) {
  var cp = CUR, steps = 0, meetKind = null, fight = null;
  var dc = s.crew.count, dg = s.money.crew;
  while (!g.over && steps++ < 600) {
    if (TRACE && (s.crew.count !== dc || s.money.crew !== dg)) { console.log("      [" + (PC.minigames.view(s) || {}).phase + (s.voyage && s.voyage.cur ? " event " + JSON.stringify(s.voyage.cur.id || s.voyage.cur.encounter) : "") + "] crew " + dc + "->" + s.crew.count + " gold " + dg + "->" + s.money.crew); dc = s.crew.count; dg = s.money.crew; }
    if (g.pending) { PC.minigames.settle(s); PC.hunt.checkBattleOver(s, g); continue; }
    if (s.voyage && s.voyage.cur) { var re = playEvent(s); if (re !== "ok") return re; if (s.gameOver) return "storm"; continue; }
    var v = PC.minigames.view(s);
    if (!v) break;
    if (v.phase === "gameover") { g.over = true; break; }
    if (v.phase === "vote") { if (g.vote.step === "pre") PC.hunt.vote(s, g, null); else PC.hunt.voteReact(s, g, Object.keys(PC.hunt.VOTE_REACT)[1]); continue; }
    if (v.phase === "empty") { PC.hunt.next(s, g); continue; }
    if (v.phase === "scout") {
      // A bounty target is taken at one band worse than his usual pirate odds.
      var bounty = v.scout.ships.some(function (x) { return x.bounty || x.wanted; }) && cp.eng.Pirate != null && v.scout.ca >= cp.eng.Pirate - 1;
      var sound = s.ship.hull >= 0.7 * s.ship.hullMax; // a damaged ship lets her pass
      if (sound && (bounty || scoutOk(s, cp, v.scout))) { meetKind = "chosen"; fight = { kind: kindOf(v.scout.ships[0]), ca: v.scout.ca }; PC.hunt.engage(s, g); }
      else if (encounter) { PC.hunt.engage ? PC.hunt.letPass ? PC.hunt.letPass(s, g) : PC.hunt.next(s, g) : null; }
      else PC.hunt.next(s, g);
      continue;
    }
    if (v.phase === "hunter") { meetKind = g.attackFirst === "navy" ? "navy" : "hunter"; fight = { kind: "Hunter", ca: v.scout ? v.scout.ca : (v.battle ? v.battle.ca : 0) }; PC.hunt.meetHunter(s, g); continue; }
    if (v.phase === "battle") { if (fight && fight.ca == null) fight.ca = v.battle.ca; battleStep(s, g, v.battle, cp); continue; }
    if (v.phase === "after") {
      if (fight) { noteFight(fight, true, false); fight = null; }
      if (!v.after.repairDone) { PC.hunt.doRepair(s, g); continue; }
      if (v.after.prize) { settle(s, g, v, cp); continue; }
      PC.hunt.carryOn(s, g); continue;
    }
    if (v.phase === "batchEnd") {
      var ok = s.ship.hull >= 0.7 * s.ship.hullMax && s.crew.count >= (s.ship.crewMin || 5) + 3 && PC.crew.slotsFree(s) > 5 && PC.crew.food(s) >= perAction(s);
      if (ok && v.canContinue && v.canContinue.ok) PC.hunt.anotherBatch(s, g); else PC.hunt.sailHome(s, g);
      continue;
    }
    if (v.phase === "home" || v.phase === "setout") { g.over = true; break; }
    throw new Error("stuck in " + v.phase);
  }
  if (fight) noteFight(fight, false, !!g.gameOver);
  if (g.gameOver && WHY) { var lb = g.battle, le = lb && lb.enemies && lb.enemies[0]; var k = (meetKind || "?") + ": " + (le ? (le.hunter ? "hunter " : "") + le.flag + " " + le.role + " " + le.cls : "?") + " · " + (lb && lb.lostHow) + " · " + g.gameOver.how; LOSSES[k] = (LOSSES[k] || 0) + 1; }
  if (g.gameOver) {
    s.minigame = null; s.voyage = null;
    return g.gameOver.how === "died" && g.gameOver.endure ? "sunk in a fight" : meetKind === "navy" ? "navy attacked first" : meetKind === "hunter" ? "taken by a hunter" : "taken in a fight he chose";
  }
  if (s.minigame === g) PC.minigames.leave(s);
  if (s.voyage && s.voyage.cur) { var r2 = playEvent(s); if (r2 !== "ok") return r2; }
  if (s.gameOver) return "over";
  return "ok";
}

function noteFight(f, ended, lost) {
  var k = f.kind + " " + (f.ca <= -2 ? "-2 or worse" : f.ca >= 2 ? "+2 or better" : (f.ca > 0 ? "+" : "") + f.ca);
  var r = FIGHTS[k] = FIGHTS[k] || { n: 0, lost: 0 };
  r.n++; if (lost) r.lost++;
}

// ---- A season in port --------------------------------------------------------------

function sales(s) {
  var c0 = s.money.crew;
  try { PC.node.sellAll(s, "provisioner"); } catch (e) { /* refused */ }
  if (PC.node.fenceOpen(s)) { try { PC.node.sellAll(s, "fence"); } catch (e) { /* refused */ } }
  (s.fleet || []).filter(function (f) { return f.kind === "prize" && !f.out; }).forEach(function (f) { try { PC.node.sellHull(s, f.id); } catch (e) { /* the yard won't */ } });
  var got = Math.max(0, s.money.crew - c0);
  SEASON.sales += got;
}

function refit(s, cp) {
  // Short of hands and crew gold: the purse tops up crew gold to hire
  // (Rat only to stay above the minimum).
  var short = cp.split === "never" ? s.crew.count < (s.ship.crewMin || 5) + 3 : s.crew.count < 0.7 * s.ship.crewMax;
  if (short && s.money.crew < 600 && s.money.purse > 0) PC.crew.give(s, Math.min(s.money.purse, 600 - s.money.crew));
  // Repairs, then guns, then upgrades to level 3, keeping food money back.
  var keep = perAction(s) * 3 * PC.node.provisionsPrice(s) + 50;
  var miss = s.ship.hullMax - s.ship.hull, per = PC.node.repairPerHp(s);
  var fix = Math.min(miss, Math.floor(Math.max(0, s.money.crew - keep) / per));
  if (fix > 0 && (!PC.node.repairTakesAP(s, fix) || s.ap.left >= 2)) { try { PC.node.repair(s, fix); } catch (e) { /* no action left */ } }
  // Hands: up to the berths, Able first, then Green.
  var want = Math.min(PC.crew.berths ? PC.crew.berths(s) : s.ship.crewMax, s.ship.crewMax) - s.crew.count;
  if (want > 0 && !PC.node.poolClosed(s)) {
    var pool = PC.node.poolAvailable(s);
    ["Veteran", "Seasoned", "Able", "Green"].forEach(function (t) {
      var n = Math.min(want, pool[t] || 0);
      while (n > 0 && s.money.crew - PC.node.signingCost(s, t) * n < keep) n--;
      if (n > 0) { try { var r = PC.node.recruit(s, t, n); if (!r || !r.failed) want -= n; } catch (e) { /* refused */ } }
    });
  }
  var guns = Math.min(s.ship.gunsMax - s.ship.guns, Math.floor(Math.max(0, s.money.crew - keep) / PC.node.gunPrice(s)));
  if (guns > 0) { try { PC.node.buyGuns(s, guns); } catch (e) { /* refused */ } }
  ["hull", "guns", "rigging"].forEach(function (t) {
    var u = PC.node.upgradeInfo(s, t);
    if (!u.locked && (s.ship.upgrades[t] || 1) < 3 && s.money.crew - u.cost > keep + 300) { try { PC.node.upgrade(s, t); } catch (e) { /* refused */ } }
  });
}

function food(s) {
  var want = perAction(s) * 3 - PC.crew.food(s);
  if (want <= 0) return;
  var room = PC.crew.slotsFree(s);
  if (room < want) { // the cheapest dirty goods over the side to make room
    Object.keys(s.cargo.goods).filter(function (k) { return s.cargo.goods[k].dirty; }).forEach(function (k) {
      var n = Math.min(want - PC.crew.slotsFree(s), s.cargo.goods[k].dirty);
      if (n > 0) { PC.crew.jettison(s, k, n, true); STAT.dumped += n; }
    });
  }
  var n = Math.min(want, PC.crew.slotsFree(s), Math.floor(s.money.crew / PC.node.provisionsPrice(s)));
  if (n > 0) { try { PC.node.buyProvisions(s, n); } catch (e) { /* refused */ } }
}

// The Quartermaster's warning answered (S31 §6): purse gold to the crew and
// a night ashore at Pressure 3 or more (Rat never does).
function calm(s, cp) {
  if ((s.crew.pressure || 0) < 3 || cp.split === "never") return;
  var gift = Math.min(s.money.purse, s.crew.count * 15);
  if (gift > 0) PC.crew.give(s, gift);
  try { if (s.ap.left >= 1 && PC.node.lodgingCheck(s, 1).ok) PC.node.lodging(s, 1); } catch (e) { /* no lodging */ }
}

function forge(s) {
  if (!PC.forgery.stacks(s).length || s.ap.left < 2) return;
  if (!PC.forgery.canForge(s).ok) return;
  var f = PC.forgery.roll(s);
  if (f.budget && !f.done) PC.forgery.apply(s, PC.forgery.defaultPicks(s, f.budget));
  sales(s);
}

function bounties(s) {
  // Rewards for captured targets, as Howe pays them (into the purse).
  ((s.bounties && s.bounties.notices) || []).forEach(function (n) {
    if (n.status === "captured" && !n.simPaid) { n.simPaid = true; var g = PC.bounties.reward(s, n, n.outcome === "alive" ? "alive" : "dead"); s.money.purse += g; SEASON.bounty += g; }
  });
  if (!PC.bounties.boardOpen(s)) return;
  var open = PC.bounties.board(s).cards.filter(function (n) { return n.status === "open" && (n.waters || "north") === "north"; })[0];
  var taken = ((s.bounties && s.bounties.notices) || []).some(function (n) { return n.status === "taken"; });
  if (open && !taken) { try { PC.bounties.take(s, open.id); } catch (e) { /* not open */ } }
}

function arrivedClean(s) {
  var r = playScenes(s);
  if (r !== "ok") return r;
  if (s.mutiny) { var m = playMutiny(s); if (m !== "ok") return m; }
  s.current = { screen: "node" };
  if (s.location) { s.location.place = null; s.location.popup = null; }
  return "ok";
}

// ---- A campaign ----------------------------------------------------------------------

var CUR = null, STAT = null, SEASON = null, FIGHTS = {}, EVENTS = {}, LOSSES = {};

function setup(cp, seed) {
  var d = draftFor(cp);
  var t = PC.creator.build(d, seed);
  var s = PC.state.newGame(t, { seed: seed });
  s.current = { screen: "node" }; s.location.place = null;
  PC.devtools.skipQuests(s); // the mandatory quests' rewards with their defaults (S31 §1)
  s.keepPlaying = true;
  var terms = PC.articles.defaults();
  Object.keys(cp.articles || {}).forEach(function (k) { terms[k] = cp.articles[k]; });
  s.articles = null;
  PC.articles.sign(s, terms);
  if (cp.base === "norfolk") {
    if (PC.devtools.arriveNorfolkFirst) { try { PC.devtools.arriveNorfolkFirst(s); } catch (e) { PC.world.sail(s, "norfolk"); } }
    var r = playEvent(s); arrivedClean(s);
  }
  if (cp.letter) { try { PC.letters.take(s, "key", { force: true }); } catch (e) { /* already */ } }
  if (cp.bounties) { s.flags.ocr_wm_done = true; PC.bounties.devOpen(s); }
  s.ap.left = s.ap.max;
  return s;
}

function runOne(cp, seed) {
  CUR = cp;
  var s = setup(cp, seed);
  var out = { end: null, endYear: null, salesY: [0, 0, 0], prizesY: [null, null, null], fortuneY: [null, null, null], heatY: [null, null, null], moraleY: [null, null, null], dreadY: [null, null, null], ship: null, splits: 0, mutinies: 0, mutinyLost: 0, swaps: 0, bounty: 0, dumped: 0 };
  STAT = out;
  for (var n = 0; n < SEASONS; n++) {
    var y = year(s) - 1;
    SEASON = { sales: 0, bounty: 0 };
    if (CUR.bounties) bounties(s);
    // Time ashore: the stand-in for quests, dives and scenes (S31 §1).
    var ash = ASHORE ? Math.min(cp.ashore, s.ap.left - 1) : 0;
    for (var a = 0; a < ash; a++) { s.ap.left--; s.money.purse += 150 + Math.floor(rnd(s, "ashore" + a) * 301); }
    if (cp.forge) forge(s);
    var guard = 0, end = null;
    while (s.ap.left >= 1 && guard++ < 12) {
      calm(s, cp);
      if (s.ap.left < 1) break;
      refit(s, cp); food(s);
      if (s.crew.count < (s.ship.crewMin || 5)) { end = "short-handed"; break; }
      if (PC.crew.food(s) < perAction(s)) {
        // Short of food money: the purse pays for a hunt's provisions.
        var need = (perAction(s) * 3 - PC.crew.food(s)) * PC.node.provisionsPrice(s) - s.money.crew;
        if (need > 0 && s.money.purse > 0) { PC.crew.give(s, Math.min(s.money.purse, need)); food(s); }
        if (PC.crew.food(s) < perAction(s)) {
          // Can't feed a hunt: two seasons in a row ends the campaign as broke.
          out.idleRun = (out.idleRun || 0) + 1;
          if (out.idleRun >= 2) end = "broke (no food money)";
          break;
        }
      }
      var g = PC.hunt.start(s);
      if (!g) {
        if (s.mutiny) { var mr = playMutiny(s); if (mr !== "ok") { end = mr; break; } g = PC.minigames.current(s) || s.minigame; if (!g) continue; }
        else { end = "short-handed"; break; }
      }
      var c0 = s.crew.count, g0 = s.money.crew, l0 = (s.log || []).length;
      out.idleRun = 0;
      var r = playHunt(s, g, false);
      if (TRACE) console.log("    hunt: " + r + ", crew " + c0 + " -> " + s.crew.count + " (+" + (s.crew.wounded || 0) + " wounded), gold " + g0 + " -> " + s.money.crew + ", prizes " + g.prizesTaken + (s.flags.firstStormSeen ? ", storm seen" : "") + "; log: " + (s.log || []).slice(l0).map(function (l) { return l.text || l; }).join(" / "));
      if (r !== "ok") { end = r; break; }
      var ar = arrivedClean(s);
      if (ar !== "ok") { end = ar === "jailed" ? "jailed at an inspection" : ar; break; }
      sales(s);
      if (CUR.bounties) bounties(s);
    }
    out.salesY[y] += SEASON.sales;
    if (TRACE) console.log("  " + PC.state.seasonName(s) + " " + s.time.year + ": end " + end + ", ap " + s.ap.left + ", crew " + s.crew.count + "/" + s.ship.crewMin + "-" + s.ship.crewMax + ", hull " + s.ship.hull + "/" + s.ship.hullMax + ", crew gold " + s.money.crew + ", purse " + s.money.purse + ", food " + PC.crew.food(s) + ", prizes " + (s.records.prizes || 0) + ", sales " + SEASON.sales + ", morale " + s.crew.morale + ", pressure " + s.crew.pressure + ", storms " + (s.flags.firstStormSeen ? "seen" : "-") + ", screen " + (s.current && s.current.screen));
    if (!end && (s.gameOver || s.jail)) end = s.gameOver ? (/drown|wreck/.test(s.gameOver.line || "") ? "storm" : "over") : "jailed";
    if (end && s.gameOver && /drowned|shipwrecked/.test(s.gameOver.line || "")) end = "storm";
    if (end) { out.end = /storm|drown|wreck/.test(end) ? "storm" : end; out.endYear = y + 1; break; }
    // The season's end, the Winter split and the mutiny at Pressure 5.
    var wasWinter = PC.state.seasonName(s) === "Winter";
    var ys = year(s) - 1;
    if (wasWinter) {
      out.prizesY[ys] = s.records.prizes || 0;
      out.fortuneY[ys] = s.money.purse;
      out.heatY[ys] = s.meters.heat.avalon || 0;
      out.moraleY[ys] = s.crew.morale; out.dreadY[ys] = s.meters.dread || 0;
    }
    PC.world.endSeason(s);
    if (s.split) {
      var doIt = s.split.forced || cp.split === "yearly" || (cp.split === "pressure" && (s.crew.pressure || 0) >= 2);
      if (doIt) { PC.world.doSplit(s); PC.world.finishSplit(s); out.splits++; } else PC.world.holdSplit(s);
    }
    if (s.mutiny) { var m2 = playMutiny(s); if (m2 !== "ok") { out.end = m2; out.endYear = ys + 1; break; } }
    if (s.gameOver) { out.end = "over"; out.endYear = ys + 1; break; }
    s.current = { screen: "node" };
  }
  out.ship = s.ship.type;
  return out;
}

// ---- Reporting --------------------------------------------------------------------------

function median(a) { a = a.filter(function (x) { return x != null; }).sort(function (x, y) { return x - y; }); return a.length ? a[Math.floor(a.length / 2)] : null; }
function fmt(n) { return n == null ? "—" : Math.round(n).toLocaleString("en-US"); }
function pct(n, d) { return d ? Math.round(100 * n / d) + "%" : "—"; }

var list = CAPTAINS.filter(function (c) { return !ONLY || c.name.toLowerCase().indexOf(ONLY.toLowerCase()) >= 0; });
console.log("Campaigns" + (LABEL ? " (" + LABEL + ")" : "") + ": " + RUNS + " a captain, " + SEASONS + " seasons" + (ASHORE ? ", with time ashore" : ", no time ashore (the stress test)"));
console.log("");
console.log("| Captain | Survives 3 years | Over in Year 1 | Sales a season Y1 / Y2 / Y3 | Prizes by Y1 / Y2 / Y3 | Fortune Y1 / Y2 / Y3 | Avalon Heat end Y1 / Y2 | Morale end Y1 |");
console.log("| --- | --- | --- | --- | --- | --- | --- | --- |");
var ENDS = {}, EXTRA = {};
list.forEach(function (cp) {
  var res = [];
  for (var i = 0; i < RUNS; i++) {
    if (arg("--only", null) != null && String(i) !== arg("--only", null)) continue;
    try { res.push(runOne(cp, "camp-" + cp.set + "-" + i)); if (WHY && res[res.length - 1].end === arg("--end", "")) console.log("  ends " + arg("--end", "") + ": run " + i); }
    catch (e) { if (WHY) console.log(cp.name + " " + i + ": " + e.stack.split("\n").slice(0, 3).join(" | ")); res.push({ end: "error", endYear: 1, salesY: [0, 0, 0], prizesY: [], fortuneY: [], heatY: [], moraleY: [], dreadY: [] }); }
  }
  var surv = res.filter(function (r) { return !r.end; }).length, y1 = res.filter(function (r) { return r.end && r.endYear === 1; }).length;
  // Sales a season: the year's sales ÷ 4, median of the campaigns that sailed the whole year.
  var salesY = [0, 1, 2].map(function (y) { return median(res.filter(function (r) { return !r.end || r.endYear > y + 1; }).map(function (r) { return r.salesY[y] / 4; })); });
  var prizes = [0, 1, 2].map(function (y) { return median(res.map(function (r) { return r.prizesY[y]; })); });
  var fortune = [0, 1, 2].map(function (y) { return median(res.map(function (r) { return r.fortuneY[y]; })); });
  var heat = [0, 1].map(function (y) { return median(res.map(function (r) { return r.heatY[y]; })); });
  var mor = median(res.map(function (r) { return r.moraleY[0]; }));
  console.log("| " + cp.name + " | **" + pct(surv, RUNS) + "** | " + pct(y1, RUNS) + " | " + salesY.map(fmt).join(" / ") + " | " + prizes.map(fmt).join(" / ") + " | " + fortune.map(fmt).join(" / ") + " | " + heat.map(fmt).join(" / ") + " | " + fmt(mor) + " |");
  var e = ENDS[cp.name] = {};
  res.forEach(function (r) { if (r.end) e[r.end] = (e[r.end] || 0) + 1; });
  EXTRA[cp.name] = { splits: res.reduce(function (a, r) { return a + (r.splits || 0); }, 0) / RUNS, mutinies: res.reduce(function (a, r) { return a + (r.mutinies || 0); }, 0) / RUNS,
    mutinyLost: res.reduce(function (a, r) { return a + (r.mutinyLost || 0); }, 0), swaps: res.reduce(function (a, r) { return a + (r.swaps || 0); }, 0) / RUNS,
    ships: res.filter(function (r) { return !r.end; }).reduce(function (a, r) { a[r.ship] = (a[r.ship] || 0) + 1; return a; }, {}) };
});
console.log("");
console.log("**How campaigns ended** (of " + RUNS + "):");
console.log("");
var kinds = ["storm", "taken by a hunter", "navy attacked first", "taken in a fight he chose", "sunk in a fight", "mutiny", "short-handed", "broke (no food money)", "jailed at an inspection"];
console.log("| Captain | " + kinds.join(" | ") + " | Other |");
console.log("| --- |" + kinds.map(function () { return " --- |"; }).join("") + " --- |");
Object.keys(ENDS).forEach(function (n) {
  var e = ENDS[n], other = Object.keys(e).filter(function (k) { return kinds.indexOf(k) < 0; }).map(function (k) { return e[k] + " " + k; }).join(", ");
  console.log("| " + n + " | " + kinds.map(function (k) { return e[k] || 0; }).join(" | ") + " | " + (other || 0) + " |");
});
console.log("");
console.log("**Other measures** (a campaign): splits, mutinies (and ships lost to them, in all), flagship swaps, survivors' ships at the end:");
console.log("");
Object.keys(EXTRA).forEach(function (n) {
  var x = EXTRA[n];
  console.log("- " + n + ": splits " + x.splits.toFixed(1) + ", mutinies " + x.mutinies.toFixed(2) + " (" + x.mutinyLost + " lost the ship), swaps " + x.swaps.toFixed(1) + ", ships " + JSON.stringify(x.ships));
});
console.log("");
console.log("**Fights by kind and odds** (all captains): fights, flagship lost");
console.log("");
Object.keys(FIGHTS).sort().forEach(function (k) { console.log("- " + k + ": " + FIGHTS[k].n + ", " + pct(FIGHTS[k].lost, FIGHTS[k].n)); });
if (WHY) { console.log(""); console.log("Voyage events played: " + JSON.stringify(EVENTS)); console.log("Lost to: " + JSON.stringify(LOSSES, null, 1)); }
