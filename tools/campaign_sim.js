/* Pirate Chronicle — whole campaigns, played automatically (§31, §37.6).
 *
 *   node tools/campaign_sim.js [runs] [--captain Name] [--no-ashore] [--seasons 12] [--why] [--plain]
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
 * Since build 0.17 he runs his ships as a player does: he keeps a fleet ship
 * under an officer (hiring one when he has none to spare), arms, mends and
 * mans her, sells her for a stronger one, moves to a better fighting ship
 * whenever he can crew her (leaving his own behind if he can't crew both),
 * and turns down a bounty at worse than even odds. --plain is the captain of
 * builds 0.11 to 0.16, who did none of it: run both to read older tables.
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
  "content/test_captain.js", "content/test_scenes.js", "content/ocracoke.js", "content/ocracoke_scenes.js", "content/quests.js", "content/rumors.js", "content/officer_lines.js", "content/minigames.js", "content/hunt.js", "content/world.js", "content/weather.js", "content/voyage_events.js", "content/voyage_minor.js", "content/voyage_battles.js", "content/voyage_major.js", "content/norfolk.js", "content/norfolk_scenes.js", "content/inspection_scenes.js", "content/admiralty_scenes.js", "content/prison.js", "content/mutiny.js", "content/bounties.js", "content/wanted_man.js", "content/holdings.js",
].forEach(function (f) { try { require(path.join(root, f)); } catch (e) { if (e.code !== "MODULE_NOT_FOUND") throw e; } });
var PC = globalThis.PC;
// The Battle of Ocracoke isn't played here, so nobody has taken the island.
["sp1_atAdmOcracoke", "sp1_admHeld"].forEach(function (k) { PC.sceneFns.addCond(k, function () { return false; }); });

var CAPTAIN = require("./sea_captain.js"), CAPTAINS = require("./captains.js").CAPTAINS, draftFor = require("./captains.js").draftFor;
var argv = process.argv.slice(2);
function arg(name, dflt) { var i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : dflt; }
var RUNS = Number(argv[0]) || 150;
var ONLY = arg("--captain", null);
var ASHORE = argv.indexOf("--no-ashore") < 0;
var SEASONS = Number(arg("--seasons", 12));
var WHY = argv.indexOf("--why") >= 0;
var PLAIN = argv.indexOf("--plain") >= 0;
var LABEL = arg("--label", "");
var TRACE = argv.indexOf("--trace") >= 0;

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
  while (s.voyage && guard++ < 40) {
    // A battle the event started (build 0.17, PR 5).
    if (s.minigame && s.minigame.event && !s.minigame.over) { var rf = playHunt(s, s.minigame, true); if (rf !== "ok") return rf; continue; }
    if (!s.voyage.cur) break;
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
        if (c.lock || c.asked || c.breach || c.warn) return; // he keeps his Articles, and leaves the treasure fleet alone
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
  return s.shipless ? "wrecked" : "ok";
}

// Set ashore without a ship (build 0.17): he buys a cutter when he can, and works
// in town till then, two seasons at most.
function shipAgain(s) {
  for (var i = 0; i < 8 && s.shipless; i++) {
    var o = PC.prison.shiplessOptions(s), buy = o.filter(function (x) { return x.id === "buy" && x.ok; })[0];
    PC.prison.shiplessChoose(s, buy ? "buy" : "work");
    if (s.jail || s.gameOver || s.ended) return false;
    if (s.location) s.location.popup = null;
  }
  return !s.shipless;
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

// ---- His ships (not with --plain) ----------------------------------------------------

function fleetShips(s) { return (s.fleet || []).filter(function (f) { return f.kind === "fleet" && !f.out && !f.ally; }); }
// An officer to spare: never the Quartermaster, whose post would fall open.
function spareOfficer(s) { return PC.officers.freeCaptains(s).filter(function (o) { return !o.quartermaster; })[0] || null; }
function fighter(f) { return { gunsMax: f.gunsMax || f.guns, hullMax: f.hullMax }; }
// Worth keeping beside him: she can take a fight, not just watch one.
function worthKeeping(s, role, sh) { return role !== "Trade" && strength(sh) >= 0.5 * strength(s.ship); }

// In port: the officer, the commission, then her repairs, guns and hands.
function tendFleet(s, keep) {
  var mine = fleetShips(s), ready = (s.fleet || []).filter(function (f) { return f.kind === "prize" && f.keep && !f.out; }).sort(function (a, b) { return strength(fighter(b)) - strength(fighter(a)); })[0];
  if (ready && !mine.length) {
    if (!spareOfficer(s) && s.money.crew > PC.officers.FEE + keep + 300) {
      var at = s.location.place, c = PC.officers.candidates(s)[0];
      s.location.place = "tavern";
      try { if (c) PC.officers.hire(s, c.id); } catch (e) { /* not today */ }
      s.location.place = at;
    }
    var o = spareOfficer(s);
    if (o && PC.officers.canCommission(s, ready.id).ok) { PC.officers.makeFleetShip(s, ready.id, o.id); STAT.fleet++; }
    else ready.keep = false; // nobody to captain her: she's sold with the rest
  } else if (ready) ready.keep = false;
  fleetShips(s).forEach(function (f) {
    var fix = Math.min(f.hullMax - f.hull, Math.floor(Math.max(0, s.money.crew - keep) / PC.node.repairPerHp(s, f.id)));
    if (fix > 0 && (!PC.node.repairTakesAP(s, fix, f.id) || s.ap.left >= 2)) { try { PC.node.repair(s, fix, f.id); } catch (e) { /* no action left */ } }
    var guns = Math.min(f.gunsMax - f.guns, Math.floor(Math.max(0, s.money.crew - keep) / PC.node.gunPrice(s)));
    if (guns > 0) { try { PC.node.buyGuns(s, guns, f.id); } catch (e) { /* refused */ } }
  });
}
function manFleet(s) {
  fleetShips(s).forEach(function (f) {
    var want = Math.round(0.75 * f.crewMax) - f.crew, can = PC.crew.canMoveHands(s, "flagship", f.id);
    var spare = s.crew.count - Math.round(0.75 * s.ship.crewMax), n = Math.min(want, can.max || 0, Math.max(spare, f.crewMin - f.crew));
    if (can.ok && n > 0) PC.crew.moveHands(s, "flagship", f.id, n);
  });
}

// Before he sails: every ship to her minimum, giving up what he can't man. What
// he needs to sail comes before food money, out of the purse too; with no gold for
// hands, they sign for a share.
function muster(s) {
  if ((s.fleet || []).length) PC.node.giveUpShips(s);
  var need = function () { return (s.ship.crewMin || 5) - s.crew.count; };
  if (need() > 0 && !PC.node.poolClosed(s)) {
    var pool = PC.node.poolAvailable(s);
    ["Green", "Able", "Seasoned", "Veteran"].forEach(function (t) {
      var n = Math.min(need(), pool[t] || 0), cost = n > 0 ? Math.ceil(PC.node.signingCost(s, t) * n) : 0;
      if (n <= 0) return;
      if (s.money.crew < cost && s.money.purse) PC.crew.give(s, Math.min(s.money.purse, cost - s.money.crew));
      try { PC.node.recruit(s, t, n); } catch (e) { /* refused */ }
    });
  }
  if (need() > 0 && PC.node.shareOffer(s)) PC.node.signForShare(s);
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
  var bold = cp.board === "bold";
  return CAPTAIN.step(PC, s, g, bv, { plan: bold ? "rush" : "soften", board: bold ? 0.6 : 0.8, hull: 0.65, fight: bold ? -1 : 0 });
}

function settle(s, g, v, cp) {
  if (PC.voyageEvents.captiveAboard(s, g)) { playEvent(s); if (s.minigame !== g || !PC.hunt.currentPrize(s, g)) return; }
  var pr = v.after.prize, hopts = pr.hullOptions || [];
  var hull = "release";
  var fl = hopts.filter(function (o) { return o.id === "flagship" && !o.lock; })[0];
  // A fighting ship at least 25% stronger by guns + hull ÷ 10 (S31 §6).
  if (fl && pr.role !== "Trade" && strength({ gunsMax: PLAIN ? pr.guns : pr.gunsMax || pr.guns, hullMax: pr.hullMax }) >= 1.25 * strength(s.ship) && s.crew.count >= pr.crewMin + (s.ship.crewMin || 5) + (PLAIN ? 4 : 0)) hull = "flagship";
  if (!PLAIN && hull === "release") hull = keepHull(s, pr, hopts) || hull;
  if (hull === "release" && cp.sellHulls && hopts.some(function (o) { return o.id === "prize" && !o.lock; })) hull = "prize";
  var crew = cp.crew === "execute" && pr.execute && !pr.execute.lock ? "execute" : cp.crew === "release" ? "release" : pr.volunteers ? "recruit" : "release";
  var cf = pr.captainFate ? (pr.captainFate.kind === "bounty" ? "bring" : "prisoner") : null;
  try { PC.hunt.settlePrize(s, g, { hull: hull, crew: crew, captives: "free", captain: cf }); }
  catch (e) { PC.hunt.settlePrize(s, g, { hull: "release", crew: pr.volunteers ? "recruit" : "release", captives: "free", captain: cf }); }
  if (hull === "flagship" || hull === "swap") STAT.swaps++;
  var got = (s.fleet || [])[(s.fleet || []).length - 1];
  // His old flagship, or a capture kept for the fleet: an officer gets her in port.
  if (!PLAIN && got && got.kind === "prize" && (hull === "flagship" || (hull === "prize" && worthKeeping(s, pr.role, fighter(got)))) && !fleetShips(s).length) got.keep = true;
}

// Move to a better ship he can crew, or keep her for the fleet.
function keepHull(s, pr, hopts) {
  var open = function (id) { return hopts.some(function (o) { return o.id === id && !o.lock; }); };
  var sh = fighter(pr); // her ports, not the guns left: the yard can fill them
  if (pr.role !== "Trade" && strength(sh) >= 1.25 * strength(s.ship) && open("swap") && s.crew.count >= pr.crewMin) return "swap";
  var has = fleetShips(s).length || (s.fleet || []).some(function (f) { return f.keep && !f.out; });
  if (has || !worthKeeping(s, pr.role, sh) || s.crew.count < pr.crewMin + (s.ship.crewMin || 5) + 4) return null;
  return open("prize") ? "prize" : null;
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
      // A bounty target: even odds or better (with --plain, one band worse than his usual pirate odds).
      var bounty = v.scout.ships.some(function (x) { return x.bounty || x.wanted; }) && cp.eng.Pirate != null && v.scout.ca >= (PLAIN ? cp.eng.Pirate - 1 : 0);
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
  (s.fleet || []).filter(function (f) { return f.kind === "prize" && !f.out && !f.keep; }).forEach(function (f) { try { PC.node.sellHull(s, f.id); } catch (e) { /* the yard won't */ } });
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
  if (!PLAIN) tendFleet(s, keep);
  // Hands: up to the berths, Able first, then Green; the fleet ship's too.
  var fleetWant = PLAIN ? 0 : fleetShips(s).reduce(function (n, f) { return n + Math.max(0, Math.round(0.75 * f.crewMax) - f.crew); }, 0);
  if (fleetWant) manFleet(s);
  var want = Math.min(PC.crew.berths ? PC.crew.berths(s) : s.ship.crewMax, s.ship.crewMax) - s.crew.count;
  if (want > 0 && !PC.node.poolClosed(s)) {
    var pool = PC.node.poolAvailable(s);
    ["Veteran", "Seasoned", "Able", "Green"].forEach(function (t) {
      var n = Math.min(want, pool[t] || 0);
      while (n > 0 && s.money.crew - PC.node.signingCost(s, t) * n < keep) n--;
      if (n > 0) { try { var r = PC.node.recruit(s, t, n); if (!r || !r.failed) want -= n; } catch (e) { /* refused */ } }
    });
  }
  if (!PLAIN && fleetShips(s).length) manFleet(s);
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
  var out = { end: null, endYear: null, salesY: [0, 0, 0], prizesY: [null, null, null], fortuneY: [null, null, null], heatY: [null, null, null], moraleY: [null, null, null], dreadY: [null, null, null], ship: null, splits: 0, mutinies: 0, mutinyLost: 0, swaps: 0, fleet: 0, bounty: 0, dumped: 0 };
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
      if (!PLAIN) {
        muster(s);
        if (s.ap.left < 1) break;
        // Nobody left to hire this season: he waits for the next, once.
        if (s.crew.count < (s.ship.crewMin || 5)) { out.idleRun = (out.idleRun || 0) + 1; if (out.idleRun >= 2) end = "short-handed"; break; }
      }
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
        else if (!PLAIN) continue; // too many deserted as he cast off: he musters again
        else { end = "short-handed"; break; }
      }
      var c0 = s.crew.count, g0 = s.money.crew, l0 = (s.log || []).length;
      out.idleRun = 0;
      var r = playHunt(s, g, false);
      if (TRACE) console.log("    hunt: " + r + ", crew " + c0 + " -> " + s.crew.count + " (+" + (s.crew.wounded || 0) + " wounded), gold " + g0 + " -> " + s.money.crew + ", prizes " + g.prizesTaken + (s.flags.firstStormSeen ? ", storm seen" : "") + "; log: " + (s.log || []).slice(l0).map(function (l) { return l.text || l; }).join(" / "));
      if (r === "wrecked") { out.wrecks = (out.wrecks || 0) + 1; if (!shipAgain(s)) { end = "storm"; break; } s.current = { screen: "node" }; continue; }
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
    fleet: res.reduce(function (a, r) { return a + (r.fleet || 0); }, 0) / RUNS,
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
  console.log("- " + n + ": splits " + x.splits.toFixed(1) + ", mutinies " + x.mutinies.toFixed(2) + " (" + x.mutinyLost + " lost the ship), swaps " + x.swaps.toFixed(1) + ", fleet ships kept " + x.fleet.toFixed(1) + ", ships " + JSON.stringify(x.ships));
});
console.log("");
console.log("**Fights by kind and odds** (all captains): fights, flagship lost");
console.log("");
Object.keys(FIGHTS).sort().forEach(function (k) { console.log("- " + k + ": " + FIGHTS[k].n + ", " + pct(FIGHTS[k].lost, FIGHTS[k].n)); });
if (WHY) { console.log(""); console.log("Voyage events played: " + JSON.stringify(EVENTS)); console.log("Lost to: " + JSON.stringify(LOSSES, null, 1)); }
