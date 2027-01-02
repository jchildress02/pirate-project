/* Pirate Chronicle — imprisonment I (§43.1-§43.6, §43.10, §43.13, §21.8,
 * §30.12; Milestone 8, PR 6): the ways in, where captors take you, capture
 * at sea, the charge by Heat, the Secrets tab and interrogation, the trial,
 * serving your time, the outside, the marooned loop and the shipless popup.
 * The cell's plans, the break-out, Twopenny and the gallows' rescues are
 * PR 7. Numbers and lines: content/prison.js. No screen code here.
 *
 * state.jail (null when free):
 *   { kind: "cell"|"marooned", node, faction, name, charge, stage, served,
 *     sentence, gallows, ship: "port"|"lost"|"impounded"|"sailed",
 *     cell: { officers: [ids], tiers: {} }, items: [], outside: [], log: [],
 *     since, releaseAt, interrogated, pick, trial, ... }
 * state.shipless: true while the captain has no ship.
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});
  function P() { return PC.data.prison; }
  function L() { return P().lines; }
  function stamp(state) { return PC.state.stamp(state); }
  function key(state, what) { return [state.world.seed, stamp(state), "jail", what, state.rolls.jail = (state.rolls.jail || 0) + 1].join("|"); }
  function between(r, lo, hi) { return lo + Math.floor(r() * (hi - lo + 1)); }
  var FACTION_NAME = { avalon: "Avalon", frisia: "Frisia" };
  var TIERS = ["Held", "Imprisoned", "Condemned"];

  // ---- Secrets (§30.12) ----------------------------------------------------------

  // The captain's live secrets: the Slice's starter list, where it applies.
  function secrets(state) {
    var out = [], S = P().SECRETS, ex = state.secretsExposed || {};
    Object.keys(S).forEach(function (id) {
      var s = S[id];
      if (s.fence && !(state.flags["fenceUsed_" + s.fence])) return;
      out.push({ id: id, name: s.name, size: s.size, points: P().SECRET_POINTS[s.size] || 1, penalty: s.penalty, exposed: !!ex[id] });
    });
    return out;
  }
  function liveSecrets(state) { return secrets(state).filter(function (s) { return !s.exposed; }); }
  function secretPoints(state) { return liveSecrets(state).reduce(function (a, s) { return a + s.points; }, 0); }

  // Seasons count as an index so "shut until" compares simply.
  function seasonIndex(state) { return state.time.year * 4 + state.time.season; }

  function expose(state, id) {
    var s = P().SECRETS[id];
    if (!s) return null;
    state.secretsExposed = state.secretsExposed || {};
    state.secretsExposed[id] = stamp(state);
    var line = s.name + " is out.";
    if (s.fence) {
      var r = PC.rng.fromKey(key(state, "fence-shut"));
      var n = between(r, P().FENCE_SHUT[0], P().FENCE_SHUT[1]);
      state.fenceShut = state.fenceShut || {};
      state.fenceShut[s.fence] = seasonIndex(state) + n;
      line += " " + s.penalty.replace("1-2 seasons", n === 1 ? "a season" : n + " seasons");
    }
    PC.state.addLog(state, "Secret exposed: " + s.name + ".");
    return line;
  }

  // An exposed fence is shut for a season or two (§30.12).
  function fenceShut(state, npc) { var u = (state.fenceShut || {})[npc]; return u != null && seasonIndex(state) < u; }

  // ---- The charge (§43.4) ----------------------------------------------------------

  function chargeFor(state, faction) {
    var b = PC.meters.heatBand((state.meters.heat || {})[faction] || 0);
    return b === "Cold" || b === "Noticed" ? "Held" : b === "Wanted" ? "Imprisoned" : "Condemned";
  }

  // Who jails, and where (§43.2): Avalon at Norfolk, Frisia at St.
  // Augustine's castle (a jail screen only, D4b); anyone else maroons him.
  function captorFor(flag) { return P().CAPTORS[flag] || null; }

  function jailInfo(node) { return P().JAILS[node] || { name: "The Cells", judge: null, admiralty: false }; }

  function fineFor(state, j) {
    var node = PC.data.nodes[j.node] ? j.node : "norfolk";
    try { return Math.round(PC.node.portFee(state, node) * P().FINE_FEES); } catch (e) { return 200; }
  }

  // ---- Going in -----------------------------------------------------------------------

  // Items taken at the cell door: all but concealable weapons and Lockpicks
  // (§43.3), returned on release.
  function concealable(id) {
    var m = PC.data.modifiers[id] || {};
    var d = PC.items && PC.items.def(id);
    return !!m.concealable || !!(d && d.concealable) || /knife|dagger|stiletto|lockpick/i.test(id);
  }
  function takeItems(state) {
    var c = state.captain, keep = [], took = [];
    (c.items || []).forEach(function (id) { (concealable(id) ? keep : took).push(id); });
    c.items = keep;
    return took;
  }

  // Put the captain in a cell. o: { node, faction, how: "sea"|"port"|"tow",
  // cell: { officers, tiers } (sea), lines: [] }.
  function enter(state, o) {
    // Arrested at Admiralty-held Ocracoke: rowed out to the Norfolk cells
    // (Post-Setpiece 1.4, M10 PR 7).
    if (o.node === "ocracoke" && PC.ocrAfter && PC.ocrAfter.admiralty(state)) {
      o.node = "norfolk"; o.faction = "avalon";
      o.lines = (o.lines || []).concat([PC.data.ocracokeAfter.LINES.arrested]);
    }
    var info = jailInfo(o.node);
    var charge = o.charge || chargeFor(state, o.faction);
    var j = {
      kind: "cell", node: o.node, faction: o.faction, name: info.name, charge: charge, how: o.how,
      stage: charge === "Held" ? "held" : "interrogate", served: 0, sentence: 0, gallows: null,
      ship: o.how === "port" ? "port" : "lost", cell: o.cell || { officers: [], tiers: {} },
      items: takeItems(state), outside: [], log: (o.lines || []).slice(), since: stamp(state),
      releaseAt: (P().CAPTORS[FACTION_NAME[o.faction]] || {}).releaseAt || null, inside: 0,
    };
    j.log.push(o.how === "port" ? L().capturedPort : L().capturedSea);
    if (o.how === "sea") j.arrive = true; // a page of its own on the way in (Playtest Pins 0.14, 1-51)
    j.log.push(L().charge[charge]);
    state.jail = j;
    state.jailPending = null;
    state.gameOver = null;
    if (j.ship !== "port") state.shipless = true;
    if (PC.data.nodes[o.node]) { state.location = { node: o.node, place: null, queue: [] }; PC.node.initNode(state, o.node); }
    // Held costs 3 actions in all, spent as the cell's actions (3-29 of the
    // build 0.9 pins); the season's other actions stay. A longer stay keeps
    // the cell's 3 a season (§43.7).
    if (charge !== "Held") state.ap.left = Math.min(state.ap.left, P().CELL_AP);
    state.current = { screen: "jail" };
    PC.state.addLog(state, "Jailed in " + info.name + " (" + charge + ").");
    return j;
  }

  // A scene that ends in jail (Norfolk's beat 1, an inspection over the
  // threshold) leaves a pending jailing; the scene's "end" exit lands here.
  function fromScene(state) {
    var p = state.jailPending;
    if (!p) return false;
    enter(state, { node: p.node, faction: p.faction, how: "port" });
    return true;
  }

  // Capture at sea (§43.3): officers and 10 hands (or a quarter of the crew,
  // whichever is more) go into the cell with him; the purse, cargo, crew
  // gold and every ship are lost. Pirate and foreign captors maroon him.
  function captureAtSea(state, game) {
    var b = game.battle, lead = b ? (b.enemies.filter(function (e) { return e.id === b.target; })[0] || b.enemies[0]) : null;
    var flag = lead ? lead.flag : "Avalon";
    var cap = captorFor(flag);
    var officers = (state.officers || []).filter(function (o) { return !o.gone; }).map(function (o) { o.aboard = "flagship"; return o.id; });
    var C = P().CAPTURED_CREW, n = Math.min(state.crew.count, Math.max(C.min, Math.ceil(state.crew.count * C.share)));
    var tiers = {};
    PC.data.economy.TIER_ORDER.slice().reverse().forEach(function (t) { var k = Math.min(n, state.crew.tiers[t] || 0); if (k) { tiers[t] = k; n -= k; } });
    loseEverything(state);
    state.minigame = null; state.voyage = null;
    if (!cap) return maroon(state, { officers: officers, by: flag, freddy: !!(b && b.enemies.some(function (e) { return e.wanted === "freddy"; })) });
    PC.state.addLog(state, "Captured at sea by " + (flag === "Avalon" ? "an Avalon ship" : "a Frisian ship") + ".");
    // A setpiece capture can set the charge (the Rearguard: always Condemned, §39.2).
    return enter(state, { node: cap.node, faction: cap.faction, how: "sea", charge: game.charge || undefined, cell: { officers: officers, tiers: tiers } });
  }

  // The purse, crew gold, cargo, the crew and every ship (§43.3).
  function loseEverything(state) {
    state.money.purse = 0; state.money.crew = 0;
    state.cargo = { goods: {}, treasure: { clean: 0, dirty: 0 } };
    state.provisions = 0;
    if (PC.items) PC.items.loseCabin(state); // the cabin goes with the ship (§32.6)
    state.fleet = [];
    var c = state.crew;
    PC.data.economy.TIER_ORDER.forEach(function (t) { c.tiers[t] = 0; });
    state.flags.crewWaiting = false;
    c.count = 0; c.wounded = 0; c.woundedTiers = {}; c.raw = 0;
    state.captives = 0;
    state.shipless = true;
    if (state.actingQM) state.actingQM.active = false;
  }

  // ---- Interrogation (§43.5) -------------------------------------------------------

  function talkOffer(state) {
    var p = secretPoints(state), T = P().TALK_FREELY;
    return p >= T.free ? "free" : p >= T.drop ? "drop" : "laugh";
  }

  function interrogate(state, how) {
    var j = state.jail;
    if (!j || j.stage !== "interrogate") throw new Error("Not the moment for that.");
    var live = liveSecrets(state), out = { lines: [], chips: [] };
    if (!live.length) { out.lines.push(L().noSecrets); return toTrialWait(state, out); }
    if (how === "talk") {
      var offer = talkOffer(state);
      if (offer === "laugh") throw new Error("They'd laugh at what you've got.");
      live.forEach(function (s) { var l = expose(state, s.id); if (l) out.chips.push({ icon: "rumor", text: l, ink: "bad" }); });
      if (state.captain.tags.indexOf("Snitch") < 0) state.captain.tags.push("Snitch");
      out.lines.push(L().talked);
      out.chips.push({ icon: "person", text: "Tag earned: Snitch", ink: "bad" });
      if (offer === "free") { j.log.push(L().talked); return release(state, { walk: true, lines: out.lines, chips: out.chips }); }
      j.charge = TIERS[Math.max(0, TIERS.indexOf(j.charge) - 1)];
      out.chips.push({ icon: "person", text: "The charge drops to " + j.charge, ink: "good" });
      if (j.charge === "Held") { j.stage = "held"; j.interrogated = true; return finishStep(state, out); }
      return toTrialWait(state, out);
    }
    var r = PC.checks.resolve(state, { type: "Resist Interrogation", dr: P().INTERROGATION_DR }, key(state, "resist"), { conditions: [] });
    out.outcome = r.outcome;
    out.lines.push(L().resist[r.outcome]);
    if (r.outcome === "partial") {
      var small = live.filter(function (s) { return s.size === "Small"; });
      if (small.length) { j.stage = "givePick"; j.pick = small.map(function (s) { return s.id; }); return finishStep(state, out); }
    }
    if (r.outcome === "setback") {
      var pick = live[Math.floor(PC.rng.fromKey(key(state, "secret"))() * live.length)];
      var l = expose(state, pick.id);
      if (l) out.chips.push({ icon: "rumor", text: l, ink: "bad" });
    }
    return toTrialWait(state, out);
  }

  // A partial: the player gives up one Small secret of his choosing.
  function giveUp(state, id) {
    var j = state.jail;
    if (!j || j.stage !== "givePick" || (j.pick || []).indexOf(id) < 0) throw new Error("Not the moment for that.");
    var out = { lines: [], chips: [] }, l = expose(state, id);
    if (l) out.chips.push({ icon: "rumor", text: l, ink: "bad" });
    j.pick = null;
    return toTrialWait(state, out);
  }

  function toTrialWait(state, out) {
    var j = state.jail;
    j.interrogated = true;
    j.stage = "awaitTrial";
    return finishStep(state, out);
  }

  // ---- The impound (§43.10) ----------------------------------------------------------
  // Ruled December 28, 2026: a Held stay never costs him the ship; a longer
  // one does, once he's spent enough actions inside. Every cell action counts,
  // and a season that turns counts whatever he hadn't used of it.
  function impoundIn(state) {
    var j = state.jail;
    if (!j || j.kind !== "cell" || j.ship !== "port" || j.charge === "Held" || !jailInfo(j.node).admiralty) return null;
    return Math.max(0, P().IMPOUND_AP - (j.inside || 0));
  }
  // The flagship and every ship with her go on the books for a buy-back; their
  // crews and officers come ashore to wait, and the crew keep their gold.
  function impound(state, out) {
    var j = state.jail, fleet = (state.fleet || []).filter(function (f) { return !f.ally; });
    j.ship = "impounded";
    j.impounded = JSON.parse(JSON.stringify(state.ship));
    if (PC.stash) PC.stash.recordImpound(state, j.impounded, j.node);
    fleet.forEach(function (f) {
      if (PC.stash) PC.stash.recordImpound(state, PC.hunt.asFlagship(f), j.node);
      var t = f.crewTiers || { Green: f.crew || 0 };
      Object.keys(t).forEach(function (k) { state.crew.tiers[k] = (state.crew.tiers[k] || 0) + t[k]; state.crew.count += t[k]; });
      if (f.wounded) {
        state.crew.wounded = (state.crew.wounded || 0) + f.wounded;
        state.crew.woundedTiers = state.crew.woundedTiers || {}; state.crew.woundedTiers.Green = (state.crew.woundedTiers.Green || 0) + f.wounded;
      }
    });
    (state.officers || []).forEach(function (o) { if (!o.gone) o.aboard = "flagship"; });
    state.fleet = [];
    state.cargo = { goods: {}, treasure: { clean: 0, dirty: 0 } }; state.provisions = 0;
    state.shipless = true;
    if (state.crew.count > 0) state.flags.crewWaiting = true;
    var names = [state.ship.name].concat(fleet.map(function (f) { return f.name || f.cls; }));
    var line = fleet.length ? L().impoundedFleet.replace("[Ships]", names.map(function (n) { return "the *" + n + "*"; }).join(", ")) : L().impounded.replace("[Ship]", state.ship.name);
    j.outside.push(line);
    out.lines.push(line);
    PC.state.addLog(state, "Impounded at " + PC.world.placeName(j.node) + ": " + names.join(", ") + ".");
  }

  function finishStep(state, out) {
    var j = state.jail;
    if (j && !j.breakout && impoundIn(state) === 0) impound(state, out);
    if (j) { (out.lines || []).forEach(function (l) { j.log.push(l); }); (out.chips || []).forEach(function (c) { j.log.push(c.text); }); }
    return out;
  }

  // ---- Time in the cell -----------------------------------------------------------

  // Wait out an action in the cell (Held, or awaiting trial).
  function wait(state) {
    var j = state.jail;
    if (!j || (j.stage !== "held" && j.stage !== "awaitTrial")) throw new Error("Not the moment for that.");
    if (j.stage === "held" && j.served >= P().HELD_AP) return heldDone(state, { lines: [], chips: [] }); // the time's served: the fine, and out
    if (state.ap.left < 1) throw new Error("No actions left this season: let the season turn.");
    state.ap.left -= 1;
    j.served += 1;
    j.inside = (j.inside || 0) + 1;
    var out = { lines: [L().cellWait], chips: [] };
    if (j.stage === "held" && j.served >= P().HELD_AP) return heldDone(state, out);
    if (j.served >= P().TRIAL_AP) trialDue(state, out);
    return finishStep(state, out);
  }

  // Any cell action (a plan, the cellmates, a break-out) costs an action,
  // and counts toward Held's three (3-29 of the build 0.9 pins) or the wait
  // for a trial (Playtest Pins 0.14, 1-52), just as waiting does.
  function cellAction(state) {
    var j = state.jail;
    state.ap.left -= 1;
    if (j) j.inside = (j.inside || 0) + 1;
    if (j && (j.stage === "held" || j.stage === "awaitTrial")) j.served += 1;
  }
  // The day of the trial: once he's waited it out, or the season turns.
  function trialDue(state, out) {
    var j = state.jail;
    if (!j || j.stage !== "awaitTrial" || j.breakout) return;
    j.stage = "trial";
    out.lines.push(L().trialOpen);
  }
  // After a cell action: Held's three spent with no break-out under way,
  // the fine and out; the wait for a trial over, the court.
  function afterCellAction(state, out) {
    var j = state.jail;
    if (j && j.stage === "held" && j.served >= P().HELD_AP && !j.breakout) return heldDone(state, out);
    if (j && j.served >= P().TRIAL_AP) trialDue(state, out);
    return finishStep(state, out);
  }

  function canPayFine(state) { return !!state.jail && PC.crew.canPay(state, fineFor(state, state.jail)); }

  // Held: three actions lost, then out with a fine of 4× the port fee. If he
  // can't pay it (ruled December 28, 2026) the charge goes up a tier: he
  // stands trial as Imprisoned, though the sentence is light (j.unpaid).
  // Nothing is taken from him, and he can still break out.
  function heldDone(state, out) {
    var j = state.jail, fine = fineFor(state, j);
    if (!canPayFine(state)) {
      j.charge = "Imprisoned"; j.unpaid = true; j.served = 0; j.inside = 0;
      state.ap.left = Math.min(state.ap.left, P().CELL_AP);
      out.lines.push(L().cantPay);
      out.chips.push({ icon: "gold", text: "You can't pay the fine of " + fine + " gold", ink: "bad" });
      out.chips.push({ icon: "person", text: "The charge rises to Imprisoned", ink: "bad" });
      if (j.interrogated) return toTrialWait(state, out);
      j.stage = "interrogate";
      return finishStep(state, out);
    }
    var paid = PC.crew.payFrom(state, fine);
    out.chips.push({ icon: "gold", text: L().fined.replace("[gold]", String(paid.crew + paid.purse)), ink: "bad" });
    return release(state, { lines: out.lines, chips: out.chips });
  }

  // The season turns with the captain inside: the world moves on (§43.10).
  function seasonTurn(state) {
    var j = state.jail;
    if (!j) throw new Error("You're not in a cell.");
    if (j.kind === "cell") j.inside = (j.inside || 0) + Math.max(0, Math.min(P().CELL_AP, state.ap.left));
    var turn = PC.world.endSeason(state);
    var out = { lines: [], chips: [], turn: turn };
    if (state.ended) return out; // past Winter 1754: the end-of-year screen (D4a); afterTurn picks it up if he plays on
    return afterTurn(state, out);
  }
  // The rest of the jail's turn, once the calendar has moved: here from
  // seasonTurn, or from Keep playing after the end of the year, which used
  // to drop him in the street (Playtest Pins 0.14, 1-55).
  function afterTurn(state, out) {
    var j = state.jail, turn = out.turn || {};
    if (state.split) { state.split = null; out.lines.push("No split this Winter: the captain is in the cells."); }
    state.current = { screen: j.kind === "marooned" ? "jail" : "jail" };
    state.ap.left = j.kind === "marooned" ? state.ap.max : P().CELL_AP;
    if (j.kind === "cell") outsideSeason(state, out);
    trialDue(state, out);
    if (j.stage === "serving") {
      j.sentence = Math.max(0, j.sentence - 1);
      if (!j.sentence) { out.served = true; served(state, out); }
    }
    if (state.jail && PC.escape) PC.escape.seasonInCell(state, out); // jail fever, the Captivity beat (PR 7)
    if (state.jail && j.stage === "gallows") {
      if (j.gallows <= seasonIndex(state)) {
        // The crew's rescue or a patron's reprieve, else the rope (§43.12).
        var saved = PC.escape ? PC.escape.atGallows(state, out) : false;
        if (!saved) { out.hanged = true; hang(state); }
      }
    }
    (turn.lines || []).forEach(function (l) { if (state.jail) state.jail.outside.push(l); });
    if (state.jail) finishStep(state, out);
    return out;
  }

  // The outside (§43.10): a ship in port waits with the Quartermaster at
  // -5 morale a season; the crew sail without you when morale falls to
  // Mutinous or the food runs out, but never on a Held stay, nor from an
  // Admiralty port, which holds her until it impounds her (impound, above).
  // Officers at Friend or better wait ashore for him, the rest sail with the crew.
  function outsideSeason(state, out) {
    var j = state.jail;
    if (j.ship === "impounded" && state.crew.count > 0) {
      PC.crew.addMorale(state, P().OUTSIDE_MORALE);
      j.outside.push(L().outsideMorale);
      if (state.crew.morale < P().CREW_LEAVE_MORALE) { j.outside.push(L().crewScattered); shipGone(state, false); j.ship = "lost"; }
      return;
    }
    if (j.ship !== "port") return;
    PC.crew.addMorale(state, P().OUTSIDE_MORALE);
    j.outside.push(L().outsideMorale);
    var fill = function (l) { return l.replace("[Ship]", state.ship.name); };
    if (j.charge === "Held" || jailInfo(j.node).admiralty) return;
    if (state.crew.morale < P().CREW_LEAVE_MORALE || PC.crew.food(state) <= 0) {
      j.ship = "sailed";
      j.outside.push(fill(L().crewSailed));
      out.chips.push({ icon: "hull", text: "Your crew sailed without you", ink: "bad" });
      shipGone(state, true);
    }
  }

  // She's gone: the crew with her (sailed) or scattered (impounded), the
  // cargo and crew gold with her; loyal officers stay ashore.
  function shipGone(state, sailed) {
    var keep = (state.officers || []).filter(function (o) { return !o.gone && o.rung >= PC.npcs.RUNG_VALUE.Friend; }).map(function (o) { return o.id; });
    (state.officers || []).forEach(function (o) { if (!o.gone && keep.indexOf(o.id) < 0) { o.gone = true; o.goneWhy = sailed ? "sailed without you" : "scattered"; } });
    state.jail.cell.officers = (state.jail.cell.officers || []).concat(keep.filter(function (id) { return (state.jail.cell.officers || []).indexOf(id) < 0; }));
    var purse = state.money.purse;
    loseEverything(state);
    state.money.purse = purse; // the captain's purse isn't aboard
  }

  // ---- The trial (§43.6) ------------------------------------------------------------

  // A Friend or better at the jail's node who isn't an Underworld figure.
  function confidant(state, node) {
    var nd = PC.data.nodes[node];
    if (!nd) return null;
    var ids = nd.slots.map(function (s) { return PC.node.slotNpc(node, s.key); }).filter(Boolean);
    var best = null;
    ids.forEach(function (id) {
      if (P().NO_TESTIMONY.indexOf(id) >= 0) return;
      var n = PC.npcs.get(state, id);
      if (n && !n.dead && n.rung >= PC.npcs.RUNG_VALUE.Friend && !best) best = id;
    });
    return best;
  }

  function judgeShift(state, node) {
    var id = jailInfo(node).judge, d = id ? ((PC.data.npcs || {})[id] || (state.generated || {})[id]) : null;
    var n = 0;
    ((d && d.traits) || []).forEach(function (t) { n += P().JUDGE_TRAITS[t] || 0; });
    return Math.max(-1, Math.min(1, n));
  }

  function trialCheck(state) {
    var j = state.jail, extra = [], c = confidant(state, j.node);
    if (c) extra.push({ label: npcName(state, c) + " speaks for you", value: P().CONFIDANT_BONUS });
    if (j.trialDR) extra.push({ label: "Caught trying to escape", value: -j.trialDR });
    return { type: "Petition", dr: P().TRIAL_DR[j.charge], extra: extra };
  }

  function npcName(state, id) {
    var g = (state.generated || {})[id] || (PC.data.npcs || {})[id] || {};
    return g.full || [g.first, g.last].filter(Boolean).join(" ") || id;
  }

  function trial(state) {
    var j = state.jail;
    if (!j || j.stage !== "trial") throw new Error("Not the moment for that.");
    var c = confidant(state, j.node), out = { lines: [], chips: [] };
    if (c) out.lines.push(L().confidant.replace("[Name]", npcName(state, c)));
    var r = PC.checks.resolve(state, trialCheck(state), key(state, "trial"), { conditions: ["Official"] });
    out.outcome = r.outcome;
    var V = L().verdict[j.charge][r.outcome], S = P().SENTENCE[j.charge], rnd = PC.rng.fromKey(key(state, "sentence"));
    if (r.outcome === "clean" && j.unpaid) {
      // He's in for the fine alone: the court forgives it.
      out.lines.push(L().forgiven);
      return release(state, { lines: out.lines, chips: out.chips, acquitted: true });
    }
    if (r.outcome === "clean") {
      var broke = j.charge === "Imprisoned" && !canPayFine(state);
      out.lines.push(broke ? L().acquittedCantPay : V);
      if (j.charge === "Imprisoned") {
        PC.meters.addStanding(state, j.faction, P().ACQUIT_STANDING);
        out.chips.push({ icon: "standing", text: FACTION_NAME[j.faction] + " Standing " + P().ACQUIT_STANDING, ink: "bad" });
        // A fine he can't pay becomes a short stay (DEFAULT, from the same ruling).
        if (broke) return sentence(state, P().UNPAID_SENTENCE, out);
        var paid = PC.crew.payFrom(state, fineFor(state, j));
        out.chips.push({ icon: "gold", text: L().fined.replace("[gold]", String(paid.crew + paid.purse)), ink: "bad" });
      }
      return release(state, { lines: out.lines, chips: out.chips, acquitted: true });
    }
    if (j.charge === "Condemned" && r.outcome === "setback") {
      j.stage = "gallows";
      j.gallows = seasonIndex(state) + 2; // hanged as next season ends (the clock reads +2 then)
      out.lines.push(V);
      finishStep(state, out);
      if (PC.escape && PC.escape.twopenny(state, out)) return out; // once a game, before any cell action (§43.11)
      return out;
    }
    var range = S[r.outcome], n = between(rnd, range[0], range[1]) + judgeShift(state, j.node);
    n = j.unpaid ? P().UNPAID_SENTENCE : Math.max(1, n);
    out.lines.push(V.replace("[n] seasons", n === 1 ? "1 season" : n + " seasons"));
    return sentence(state, n, out);
  }

  function sentence(state, n, out) {
    var j = state.jail;
    j.stage = "serving"; j.sentence = n; j.sentenced = n;
    out.chips.push({ icon: "person", text: "Sentenced to " + n + " season" + (n === 1 ? "" : "s"), ink: "bad" });
    return finishStep(state, out);
  }

  // Serve your time: fast-forward the seasons (§43.6). Stops at the end of
  // the year (D4a) or the gallows.
  function serve(state) {
    var j = state.jail;
    if (!j || j.stage !== "serving") throw new Error("Not the moment for that.");
    var out = { lines: [], chips: [], seasons: 0 };
    while (state.jail && state.jail.stage === "serving" && !state.ended && out.seasons < 40) {
      var t = seasonTurn(state);
      out.seasons += 1;
      if (t.served) { out.released = true; out.popup = t.popup; }
    }
    return out;
  }

  // The full sentence served: Heat with the jailing faction is cleared.
  function served(state, out) {
    var j = state.jail;
    state.meters.heat[j.faction] = 0;
    out.chips.push({ icon: "heat", text: L().servedHeat.replace("[Faction]", FACTION_NAME[j.faction]), ink: "good" });
    var r = release(state, { lines: [], chips: out.chips, served: true });
    out.popup = r.popup;
  }

  function hang(state) {
    var j = state.jail;
    j.log.push(L().hanged);
    state.jail = null;
    state.gameOver = { how: "died", line: "hanged" };
    PC.state.addLog(state, "Hanged at " + j.name + ".");
    PC.summary.end(state);
  }

  // ---- Release ----------------------------------------------------------------------

  // Out: the items back, the cellmates with him, then the ship in port, or
  // the shipless popup (§43.13). Returns { popup } for the summary.
  function release(state, o) {
    o = o || {};
    var j = state.jail;
    state.captain.items = (state.captain.items || []).concat(j.items || []);
    // Cellmates: the officers rejoin; the hands come out with him (DEFAULT).
    (j.cell.officers || []).forEach(function (id) { var of = (state.officers || []).filter(function (x) { return x.id === id; })[0]; if (of) { of.gone = false; of.aboard = "flagship"; } });
    Object.keys(j.cell.tiers || {}).forEach(function (t) { if (j.cell.tiers[t]) PC.crew.addHands(state, t, j.cell.tiers[t]); });
    var at = j.releaseAt || j.node;
    if (!PC.data.nodes[at]) at = "ocracoke";
    var lines = [L().released].concat(o.lines || []);
    var all = lines.concat(j.outside.length ? ["While you were inside:"].concat(j.outside) : []);
    var popup = { title: "Free", text: all.join("\n\n"), lines: all, chips: o.chips || [] };
    var shipHere = j.ship === "port";
    state.jail = null;
    state.location = { node: at, place: null, queue: [] };
    PC.node.initNode(state, at);
    state.location.popup = popup;
    PC.state.addLog(state, "Released from " + j.name + ".");
    if (shipHere) { state.shipless = false; state.current = { screen: "node" }; return { popup: popup }; }
    state.shipless = true;
    state.current = { screen: "shipless" };
    return { popup: popup };
  }

  // ---- Marooned (§21.8, §24.13) ----------------------------------------------------

  function maroon(state, o) {
    o = o || {};
    if (o.freddy) state.flags.freddy_marooned = true; // he remembers, at Ocracoke
    var j = { kind: "marooned", stage: "drift", node: null, faction: "avalon", name: "Marooned", charge: null, served: 0,
      cell: { officers: o.officers || [], tiers: {} }, items: [], outside: [], log: [o.freddy ? L().maroonedFreddy : L().marooned], tries: 0, since: stamp(state), ship: "lost" };
    if (j.cell.officers.length) j.log.push(L().maroonedOfficers.replace("[Officers]", j.cell.officers.map(function (id) { var x = state.officers.filter(function (q) { return q.id === id; })[0]; return x ? x.first : id; }).join(" and ")));
    state.jail = j;
    state.shipless = true;
    state.gameOver = null;
    state.current = { screen: "jail" };
    PC.state.addLog(state, "Marooned" + (o.by ? " by a " + o.by + " ship" : "") + ".");
    return j;
  }

  // Stranded (§21.8, ruled December 27): out on the open sea without the hands
  // to sail, and no other ship to give up for hers. The marooned loop, aboard
  // his own ship: she's towed in with him, and he keeps all he has.
  function isStranded(state) {
    if (!state.location || !state.ship || state.jail || state.shipless || state.gameOver || state.minigame || !PC.node.isOcean(PC.node.here(state))) return false;
    return state.crew.count < PC.crew.limpMin(state) && !(state.fleet || []).some(function (f) { return !f.out && !f.ally; });
  }
  function strand(state) {
    if (!isStranded(state)) throw new Error("You can still sail her.");
    var j = { kind: "marooned", tow: true, stage: "drift", node: null, faction: "avalon", name: "Adrift", charge: null, served: 0,
      cell: { officers: (state.officers || []).filter(function (o) { return !o.gone; }).map(function (o) { return o.id; }), tiers: {} },
      items: [], outside: [], log: [], tries: 0, since: stamp(state), ship: "tow" };
    state.jail = j;
    state.location.popup = null;
    state.current = { screen: "jail" };
    PC.state.addLog(state, "Adrift: too few hands to sail the " + state.ship.name + ".");
    return drift(state);
  }

  // Two actions pass, then a sail (D4c: an Avalon ship, towing to Norfolk).
  function drift(state) {
    var j = state.jail;
    if (!j || j.kind !== "marooned" || j.stage !== "drift") throw new Error("Not the moment for that.");
    var need = P().MAROON_AP, out = { lines: [j.tow ? (j.tries ? L().tow.again : L().stranded.replace("[Ship]", "*" + state.ship.name + "*")) : L().drift], chips: [] };
    while (need > 0) {
      if (state.ap.left < 1) { var t = seasonTurn(state); if (state.ended) return out; out.lines = out.lines.concat(t.lines); continue; }
      state.ap.left -= 1; need -= 1;
    }
    j.stage = "rescue";
    if (!j.tow || j.tries) out.lines.push(L().rescueSail);
    return finishStep(state, out);
  }

  function rescueCheck(state) {
    var j = state.jail, extra = [];
    var friend = (state.officers || []).some(function (o) { return !o.gone && (j.cell.officers || []).indexOf(o.id) >= 0 && o.rung >= PC.npcs.RUNG_VALUE.Friend; });
    if (friend) extra.push({ label: "An officer at Friend or better", value: 1 });
    return { type: "Persuade", dr: P().RESCUE_DR, extra: extra };
  }

  // Where a passing trader leaves him (ruled December 30): the nearest port in
  // the game that a governor or the merchants hold, never the Admiralty's own;
  // Norfolk only while there's no other.
  function towPort(state) {
    var from = state.location && state.location.node, best = null, W = PC.data.world, spot = function (id) { return W.places.filter(function (p) { return p.id === id; })[0]; };
    var a = spot(from) || spot("hatteras");
    W.live.forEach(function (id) {
      var n = PC.data.nodes[id], p = spot(id);
      if (!n || !p || n.kind === "ocean" || n.faction !== "avalon" || !/Governor|Merchant/.test(n.control || "")) return;
      var far = PC.world.apCost(from, id) * 10 + Math.hypot(p.x - a.x, p.y - a.y);
      if (!best || far < best.far) best = { id: id, far: far };
    });
    return best ? best.id : "norfolk";
  }

  function rescue(state) {
    var j = state.jail;
    if (!j || j.kind !== "marooned" || j.stage !== "rescue") throw new Error("Not the moment for that.");
    var r = PC.checks.resolve(state, rescueCheck(state), key(state, "rescue"), { conditions: [] });
    var out = { lines: [(j.tow ? L().tow : L()).rescue[r.outcome]], chips: [], outcome: r.outcome };
    j.tries += 1;
    if (r.outcome === "setback") { j.stage = "drift"; return finishStep(state, out); }
    var to = towPort(state);
    if (r.outcome === "partial") {
      // A price (DEFAULT: 2× the port fee; Haggle isn't built for it): what
      // he has, if not all of it.
      var price = Math.round(PC.node.portFee(state, to) * P().RESCUE_PRICE_FEES), paid = PC.crew.payFrom(state, price, true);
      out.chips.push({ icon: "gold", text: "The price of a passage: " + (paid.crew + paid.purse) + " gold" + (paid.short ? " (all you had)" : ""), ink: "bad" });
    }
    var officers = j.cell.officers || [];
    state.jail = null;
    out.lines.push((j.tow ? L().tow : L()).towed.replace("[Place]", PC.world.placeName(to)));
    // A node his Standing bars means jail (§21.8, §43.1).
    var nd = PC.data.nodes[to];
    if (nd.closedAt && PC.node.standingBand(state, nd.faction).name === nd.closedAt) {
      out.lines.push(L().barred);
      enter(state, { node: to, faction: nd.faction, how: j.tow ? "port" : "tow", cell: { officers: officers, tiers: {} }, lines: out.lines });
      return out;
    }
    state.location = { node: to, place: null, queue: [] };
    PC.node.initNode(state, to);
    if (j.tow) {
      // Her own ship under her: an ordinary arrival, with the port fee (§21.8).
      state.current = { screen: "node" };
      PC.state.addLog(state, "Towed in to " + PC.world.placeName(to) + ".");
      PC.node.arrive(state, to, { voyage: { lines: out.lines, chips: out.chips } });
      return out;
    }
    state.location.popup = { title: PC.world.placeName(to), text: out.lines.join("\n\n"), lines: out.lines, chips: out.chips };
    state.shipless = true;
    state.current = { screen: "shipless" };
    return out;
  }

  // ---- The shipless popup (§43.13) -----------------------------------------------

  // Gold on hand: crew gold and the purse, and the stash when it's buried
  // right here (§43.13, M10 PR 1).
  function stashHere(state) { return PC.stash && PC.stash.isHere(state) && PC.stash.access(state).ok ? PC.stash.gold(state) : 0; }
  function onHand(state) { return state.money.crew + state.money.purse + stashHere(state); }

  function shiplessOptions(state) {
    var friend = PC.stash ? PC.stash.friendHere(state) : null, sg = PC.stash ? PC.stash.gold(state) : 0, away = PC.stash && sg && !PC.stash.isHere(state);
    var out = [
      { id: "buy", label: "Buy a cutter outright", cost: P().CUTTER_PRICE, ok: onHand(state) >= P().CUTTER_PRICE, why: onHand(state) >= P().CUTTER_PRICE ? null : "Needs " + P().CUTTER_PRICE + " gold on hand" + (sg && !stashHere(state) ? " (your stash is elsewhere)" : "") },
      { id: "steal", label: "Steal a ship", check: { type: "Light Fingers", dr: P().STEAL_DR }, ok: true },
      { id: "work", label: "Work in town", ok: true, meta: "A season passes." },
      { id: "stash", label: "Send someone for the stash", ok: !!(friend && away && sg >= P().CUTTER_PRICE && !state.flags.stashFetchFailed),
        why: !sg ? "You have no stash" : !away ? "Your stash is here: dig it up yourself" : !friend ? "No friend here to send" : sg < P().CUTTER_PRICE ? "Your stash won't buy a cutter" : state.flags.stashFetchFailed ? "Your last messenger never came back" : null, friend: friend },
      { id: "retire", label: "Retire", ok: true },
    ];
    // The foundered stand-in at Admiralty-held Ocracoke (1.5): no stealing
    // a ship under the marines' noses. (Working in town stays, so a
    // captain with nothing left can still get off the island.)
    if (state.location && state.location.node === "ocracoke" && state.flags.sp1_foundered && PC.ocrAfter && PC.ocrAfter.admiralty(state)) {
      out = out.filter(function (o) { return o.id !== "steal"; });
    }
    // An impounded ship on the books here (S3): buy her back.
    if (PC.stash) PC.stash.buyBacks(state).forEach(function (b) {
      out.unshift({ id: "buyback", index: b.index, label: "Buy back the " + b.name, cost: b.price, ok: b.ok, why: b.why, buyback: b });
    });
    return out;
  }

  // A cutter with her minimum crew (Green hands topping up whoever came
  // out of the cell with him), a few lots of food and nothing else.
  function newCutter(state, opts) {
    opts = opts || {};
    var c = PC.data.hunt.CLASSES.Cutter;
    var hull = Math.max(1, Math.round(c.hull * (opts.shabby ? P().SHABBY_HULL : 1)));
    var names = (PC.data.names.SHIPS || {}).pirate || ["Second Wind"];
    var nm = names[Math.floor(PC.rng.fromKey(key(state, "cutter-name"))() * names.length)];
    state.ship = { name: nm, type: "Cutter", hull: hull, hullMax: c.hull, baseHull: c.hull, guns: Math.round(c.guns / 2), gunsMax: c.guns, cargo: c.cargo, size: c.size,
      crewMin: c.crewMin, crewMax: c.crewMax, speed: c.speed, speedMax: c.speed, handling: c.handling, rigging: "sound", upgrades: { hull: 1, rigging: 1, guns: 1 }, dirty: !!opts.dirty };
    fitCrew(state);
    if (state.crew.count < c.crewMin) PC.crew.addHands(state, "Green", c.crewMin - state.crew.count);
    state.provisions = Math.max(state.provisions, P().CUTTER_PROVISIONS);
    state.shipless = false;
    delete state.flags.wreckedAshore;
    state.current = { screen: "node" };
    PC.officers.ensureQuartermaster && PC.officers.ensureQuartermaster(state);
    PC.state.addLog(state, "A new ship: the cutter " + nm + ".");
    return state.ship;
  }

  // A ship again: the crew who waited ashore come aboard, as many as she
  // has berths for (2-16 of the build 0.13 pins).
  function crewBack(state, before, out) {
    if (!state.flags.crewWaiting || state.shipless || state.jail) return;
    state.flags.crewWaiting = false;
    var lost = Math.max(0, before - state.crew.count), n = before - lost;
    if (n <= 0) return;
    out.lines.push(L().crewBack);
    out.chips.push({ icon: "person", text: n + (n === 1 ? " hand comes" : " hands come") + " aboard", ink: "good" });
    if (lost) out.chips.push({ icon: "person", text: lost + (lost === 1 ? " hand leaves" : " hands leave") + ": no berth for " + (lost === 1 ? "him" : "them"), ink: "bad" });
  }
  // Hands beyond her berths are lost (DEFAULT), the greenest first.
  function fitCrew(state) {
    var over = state.crew.count - state.ship.crewMax;
    PC.data.economy.TIER_ORDER.forEach(function (t) { if (over > 0) { var k = Math.min(over, state.crew.tiers[t] || 0); if (k) { PC.crew.removeHands(state, t, k); over -= k; } } });
  }

  function shiplessChoose(state, id, index) {
    var before = state.crew.count;
    if (!state.shipless) throw new Error("You have a ship.");
    var opt = shiplessOptions(state).filter(function (o) { return o.id === id; })[0];
    if (id === "buyback") {
      var bb = PC.stash.buyBack(state, index);
      delete state.flags.wreckedAshore;
      var o2 = { lines: [bb.line], chips: [{ icon: "gold", text: "−" + bb.price + " gold" + (bb.fromStash ? " (" + bb.fromStash + " from your stash)" : ""), ink: "mid" }] };
      fitCrew(state);
      crewBack(state, before, o2);
      if (state.location) state.location.popup = { title: "A ship of your own", text: o2.lines.join("\n\n"), lines: o2.lines, chips: o2.chips };
      return o2;
    }
    if (!opt || !opt.ok) throw new Error(opt ? opt.why : "Not an option.");
    var out = { lines: [], chips: [] };
    if (id === "buy") {
      // The stash here makes up what crew gold and the purse can't (§43.13).
      var short = Math.max(0, P().CUTTER_PRICE - state.money.crew - state.money.purse);
      if (short) { var sst = PC.stash.get(state); sst.gold -= short; if (sst.gold <= 0) { sst.gold = 0; sst.node = null; } }
      var paid = PC.crew.payFrom(state, P().CUTTER_PRICE - short);
      paid.purse += short;
      newCutter(state);
      out.lines.push(L().boughtCutter);
      out.chips.push({ icon: "gold", text: "−" + (paid.crew + paid.purse) + " gold", ink: "mid" });
    } else if (id === "steal") {
      var r = PC.checks.resolve(state, opt.check, key(state, "steal"), { conditions: ["Town"] });
      out.outcome = r.outcome;
      out.lines.push(L().steal[r.outcome]);
      var nd = PC.node.nodeData(PC.node.here(state));
      if (r.outcome !== "setback") {
        newCutter(state, { dirty: true });
        // She puts straight to sea (Playtest Pins 0.13, 1-48): the nearest
        // open water, as an escape on his own ship does (§43.9). The town
        // stays open to him. PIN: with more nodes live, a stolen ship locks
        // the town for the rest of the season.
        var at = PC.node.here(state), sea = PC.world.zoneOf(at) === "south" ? "bahama" : "hatteras";
        state.location = { node: sea, place: null, queue: [] };
        PC.node.initNode(state, sea);
        PC.state.addLog(state, "Slipped out of " + PC.world.placeName(at) + " in a stolen cutter.");
        if (r.outcome === "partial" && (nd.faction === "avalon" || nd.faction === "frisia")) { PC.meters.addHeat(state, nd.faction, P().STEAL_HEAT); out.chips.push({ icon: "heat", text: FACTION_NAME[nd.faction] + " Heat +" + P().STEAL_HEAT, ink: "bad" }); }
      } else if (nd.faction === "avalon" || nd.faction === "frisia") {
        enter(state, { node: PC.node.here(state), faction: nd.faction, how: "tow", lines: out.lines });
      } else {
        // No jail here (Ocracoke has the stocks, §43.14): a night in them, an action lost.
        out.lines.push(L().stocks);
        state.ap.left = Math.max(0, state.ap.left - 1);
      }
    } else if (id === "work") {
      var t = PC.world.endSeason(state);
      if (state.ended) return out;
      state.split = null;
      newCutter(state, { shabby: true });
      out.lines.push(L().worked);
      out.lines = out.lines.concat(t.lines || []);
    } else if (id === "stash") {
      // A season passes while the friend fetches it (§43.13). He buys a used
      // cutter from it and brings the rest; an untrustworthy one runs off
      // with it all, and the other choices stay open.
      var who = PC.npcs.get(state, opt.friend), nm = who ? who.first : "Your friend";
      var t2 = PC.world.endSeason(state);
      if (state.ended) return out;
      state.split = null;
      var ss = PC.stash.get(state);
      if (PC.stash.untrustworthy(state, opt.friend)) {
        out.lines.push(PC.data.stash.lines.fetch.ranOff.replace("[Name]", nm));
        out.chips.push({ icon: "gold", text: "Your stash is gone: " + ss.gold + " gold", ink: "bad" });
        PC.state.addLog(state, nm + " ran off with your stash (" + ss.gold + " gold).");
        ss.gold = 0; ss.node = null;
        state.flags.stashFetchFailed = true;
      } else {
        var rest = ss.gold - P().CUTTER_PRICE;
        ss.gold = 0; ss.node = null;
        state.money.purse += rest;
        newCutter(state);
        out.lines.push(PC.data.stash.lines.fetch.brought.replace("[Name]", nm).replace(/\bhe\b/g, who && who.gender === "f" ? "she" : "he"));
        out.chips.push({ icon: "gold", text: "+" + rest + " gold to your purse, after the cutter", ink: "good" });
        PC.state.addLog(state, nm + " brought your stash; a cutter bought from it.");
      }
      out.lines = out.lines.concat(t2.lines || []);
    } else if (id === "retire") {
      state.gameOver = { how: "retired", line: "retired" };
      PC.state.addLog(state, "Retired.");
      PC.summary.end(state, "retired");
      return out;
    }
    crewBack(state, before, out);
    if (state.location && !state.ended) state.location.popup = { title: state.shipless ? "Still ashore" : "A ship of your own", text: out.lines.join("\n\n"), lines: out.lines, chips: out.chips };
    return out;
  }

  // ---- The screen's view ------------------------------------------------------------

  // The way in is read: on to the cell.
  function arrive(state) { if (state.jail) delete state.jail.arrive; }

  function view(state) {
    var j = state.jail;
    if (!j) return null;
    var v = { kind: j.kind, name: j.name, charge: j.charge, stage: j.stage, served: j.served, sentence: j.sentence, log: j.log.slice(-12), ap: state.ap.left,
      faction: FACTION_NAME[j.faction], ship: j.ship, standIn: !!(P().JAILS[j.node] || {}).standIn };
    if (j.stage === "interrogate") { v.secrets = liveSecrets(state); v.points = secretPoints(state); v.offer = talkOffer(state); v.resist = { type: "Resist Interrogation", dr: P().INTERROGATION_DR }; }
    if (j.stage === "givePick") v.pick = (j.pick || []).map(function (id) { return { id: id, name: P().SECRETS[id].name, penalty: P().SECRETS[id].penalty }; });
    if (j.stage === "held") { v.left = Math.max(0, P().HELD_AP - j.served); v.canPay = canPayFine(state); v.fine = fineFor(state, j); }
    if (j.kind === "cell") { v.impoundIn = impoundIn(state); v.ashore = state.flags.crewWaiting ? state.crew.count : 0; v.unpaid = !!j.unpaid; }
    if (j.stage === "awaitTrial") v.left = P().TRIAL_AP - j.served;
    if (j.stage === "trial") { v.trialCheck = trialCheck(state); var c = confidant(state, j.node); v.confidant = c ? npcName(state, c) : null; v.judgeShift = judgeShift(state, j.node); }
    if (j.stage === "gallows") v.gallowsIn = j.gallows - seasonIndex(state);
    v.tow = !!j.tow;
    v.arrive = !!j.arrive; v.node = j.node;
    if (j.kind === "marooned" && j.stage === "rescue") v.rescueCheck = rescueCheck(state);
    return v;
  }

  PC.prison = {
    arrive: arrive, towPort: towPort, afterTurn: afterTurn, cellAction: cellAction, afterCellAction: afterCellAction, loseEverything: loseEverything,
    secrets: secrets, liveSecrets: liveSecrets, secretPoints: secretPoints, expose: expose, fenceShut: fenceShut, seasonIndex: seasonIndex,
    chargeFor: chargeFor, captorFor: captorFor, enter: enter, fromScene: fromScene, captureAtSea: captureAtSea,
    talkOffer: talkOffer, interrogate: interrogate, giveUp: giveUp, wait: wait, seasonTurn: seasonTurn,
    confidant: confidant, judgeShift: judgeShift, trialCheck: trialCheck, trial: trial, serve: serve, release: release,
    fineFor: fineFor, canPayFine: canPayFine, impound: impound, impoundIn: impoundIn,
    maroon: maroon, isStranded: isStranded, strand: strand, drift: drift, rescue: rescue, rescueCheck: rescueCheck,
    shiplessOptions: shiplessOptions, shiplessChoose: shiplessChoose, newCutter: newCutter, view: view,
    jailInfo: jailInfo, finishStep: finishStep, hang: hang, npcName: npcName, takeItems: takeItems, FACTION_NAME: FACTION_NAME,
  };
})();
