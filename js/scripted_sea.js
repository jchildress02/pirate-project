/* Pirate Chronicle — the scripted setpiece sea battle (§21.17; the Rearguard
 * Sea Battle appendix S1-S19; Milestone 10, PR 4).
 *
 * Ported from the Rearguard sea battle bench's controller (rg.js). It runs
 * on the ordinary battle engine (js/combat.js) through the hooks the
 * appendix's §5 lists, set on battle.script, and keeps its own state as
 * plain data on the hunt game (game.script), so a save made mid-battle
 * resumes. Two modes:
 *   1A  the Rearguard: you and Twopenny's sloop (an ally that can't be lost)
 *       against two royal sloops; frigates arrive, the storm breaks, the
 *       window opens on round 6, then the Resolute fires each round.
 *   1B  outrunning the fleet: two royal sloops, ordinary rules; when the
 *       lead sloop falls the other breaks off.
 * The script is data (content/setpiece_sea.js), so St. Augustine's sea
 * phase can reuse the engine hooks with its own numbers and cards.
 *
 * start(state, setup) opens it; tick() runs after every battle move (via
 * PC.hunt.battle); finish() applies the outcome (§3 of the appendix) and
 * hands back to the scene, or to the cells at Norfolk on a capture.
 * Engine file: no DOM.
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});
  function D() { return PC.data.seaScript; }
  function H() { return PC.data.hunt; }
  function M() { return PC.minigames; }

  function fill(state, t) {
    var qm = PC.officers.quartermaster ? PC.officers.quartermaster(state) : null, qmName = qm && qm.first ? qm.first : (state.actingQM && state.actingQM.first) || "Your Quartermaster";
    var b = state.captain.brother;
    // At the start of a sentence the stand-in is "Your brother".
    return String(t || "").replace(/\[Quartermaster\]/g, qmName).replace(/(^|[.!?]["\u201d]?\s+)\[Brother\]/g, function (m, pre) { return pre + (b && b.first ? b.first : "Your brother"); })
      .replace(/\[Brother\]/g, b && b.first ? b.first : "your brother")
      .replace(/\[Ship\]/g, state.ship ? state.ship.name : "your ship");
  }
  function say(state, game, line) { if (line) M().say(state, game, fill(state, line)); }
  function gsOf(game) { return game && game.script; }
  function queue(gs, id) { if (gs.shown[id]) return; gs.shown[id] = true; gs.cards.push(id); }
  function tp(state) { return (state.fleet || []).filter(function (f) { return f.id === "twopenny"; })[0]; }

  // setup: { mode: "1A" | "1B", freddy, brother, shoals ("clean" | "partial"
  //   | "setback", 1B only), id, next }
  function start(state, setup) {
    setup = setup || {};
    var N = D().NUM, rear = setup.mode !== "1B";
    var game = {
      kind: "hunt", key: "rg-" + (state.rolls.hunt = (state.rolls.hunt || 0) + 1), waters: "north", zone: "north",
      apUsed: H().MAX_AP, batch: null, phase: "scout", sighting: null, battle: null, after: null,
      prizesTaken: 0, prizeMorale: 0, captives: 0, force: null, home: state.location ? state.location.node : "ocracoke",
      script: { mode: rear ? "1A" : "1B", rear: rear, freddy: !!setup.freddy, brother: !!setup.brother, setup: setup,
        cards: [], shown: {}, lastRound: 0, lastSeq: 0, outSeen: {}, heavySeen: 0, outcome: null },
    };
    // A Developer test battle (setup.dev) puts the ship and crew back after.
    if (setup.dev) game.script.devSnap = JSON.stringify({ ship: state.ship, crew: state.crew, fleet: state.fleet || [] });
    M().start(state, game, "node");
    var r = M().rand(state, game, "rg");
    var rs = function (lead) {
      var e = PC.huntGen.makeShip(state, { cls: "Royal Sloop", role: "War", flag: "Avalon", full: true, rating: N.rsRating, gunnery: N.rsGunnery, resolve: N.rsResolve }, r);
      if (rear) { e.warFleet = true; }
      else { e.noFleePre = true; if (lead) e.flagship = true; }
      return e;
    };
    var ships = [rs(true), rs(false)];
    // The Resolute is the ship of the line (S8): a sloop doesn't share her
    // name, and the two sloops don't share one (the navy's pool is small).
    ships.forEach(function (e, i) {
      if (e.name !== "Resolute" && !(i && e.name === ships[0].name)) return;
      e.name = null;
      e.name = ["Valiant", "Defiance", "Intrepid", "Unicorn"].filter(function (n) { return !ships.some(function (o) { return o.name === n; }); })[0] || "Defiance";
    });
    if (rear) {
      // Twopenny's sloop (S3): a fleet ship that can't be lost, gone at the window.
      state.fleet = state.fleet || [];
      state.fleet.push({ id: "twopenny", kind: "fleet", cls: "Sloop", name: "Twopenny's sloop", flag: "Pirate", role: "Raider", size: 1, hull: 20, hullMax: 20,
        guns: 10, gunsMax: 10, crew: 30, crewMin: 5, crewMax: 30, cargo: 50, speed: 3, handling: 4, crewTiers: { Seasoned: 30 }, wounded: 0,
        ally: true, captainBonus: N.tpBonus });
    } else if (setup.shoals === "partial" || setup.shoals === "setback") {
      // The shoals check is the scene's (PR 5); its hull damage lands here.
      state.ship.hull = Math.max(1, Math.round(state.ship.hull - (setup.shoals === "setback" ? 0.15 : 0.10) * state.ship.hullMax));
    }
    game.sighting = { ships: ships, shape: "single", hunter: false };
    game.condition = "Rough";
    PC.hunt.engage(state, game);
    var b = game.battle;
    b.condition = "Rough";
    b.script = {
      crewNeverStrikes: true, noDeath: true,
      allyLines: { clean: fill(state, D().LINES.tpClean), setback: fill(state, D().LINES.tpSetback) },
      // The author's own lines for keeping away, and for being caught (1A).
      posLines: rear ? { keepPartial: D().LINES.longRange, caught: D().LINES.caught } : null,
      posMod: 0, posModLabel: "Frigates closing", fleeBonus: 0, fleeBonusLabel: "The storm covers you", freddyBoard: false,
    };
    game.charge = "Condemned"; // captured here, Key wants them all hanged (§39.2)
    if (!rear) {
      if (setup.shoals === "setback") { PC.combat._hit(state, game, b, ships[0].id, "flagship", false, "round"); b.posBonus = -1; say(state, game, D().LINES.b1First); }
      else say(state, game, D().LINES.b1Open);
    }
    if (b.step === "setup") PC.hunt.battle(state, game, "engage");
    else tick(state, game);
    return game;
  }

  // After every battle move: the script's round hooks, cards, the end.
  function tick(state, game) {
    var gs = gsOf(game), b = game.battle, N = D().NUM;
    if (!gs || !b) return;
    var t = tp(state);
    if (t) { t.hull = Math.max(t.hull, N.tpFloor * t.hullMax); t.crew = Math.max(t.crew, Math.ceil(N.tpFloor * 30)); t.out = null; } // S3's floor
    // Your brother's card: the first heavy hit on your ship.
    if (gs.brother && (b.heavyHitsTaken || 0) > gs.heavySeen) { gs.heavySeen = b.heavyHitsTaken; queue(gs, "rgBrother"); }
    // Royal sloops struck or sunk.
    b.enemies.forEach(function (e) {
      if (!e.out || gs.outSeen[e.id] || e.id === "resolute") return;
      gs.outSeen[e.id] = true;
      if (gs.rear) say(state, game, e.out === "sunk" ? D().LINES.rsSinks : (e.out === "struck" || e.out === "captured") ? D().LINES.rsStrikes : null);
      else if (e.flagship && b.enemies.some(function (o) { return !o.out; })) {
        // 1B (S15): when the lead sloop falls, the other breaks off and you're clear.
        say(state, game, D().LINES.b1LeadFalls);
        b.enemies.forEach(function (o) { if (!o.out) o.out = "fled"; });
        if (!b.over) { b.over = "done"; b.step = "over"; }
      }
    });
    if (gs.rear && b.step === "over" && !b.over) b.over = "done";
    if (b.step === "position" && b.round !== gs.lastRound) { gs.lastRound = b.round; roundStart(state, game, b.round); b = game.battle; }
    if (b.step === "decision" && b.round === 2 && gs.freddy && gs.rear && !gs.shown.rgFreddy && !b.over) queue(gs, "rgFreddy");
    if (!gs.outcome && (game.gameOver || b.step === "over")) gs.outcome = outcome(state, game);
  }

  function roundStart(state, game, n) {
    var gs = gsOf(game), b = game.battle, N = D().NUM;
    b.condition = n >= N.stormRound ? "Storm" : "Rough"; // S2
    if (n === N.stormRound) queue(gs, "rgStorm");
    if (!gs.rear) return;
    if (n === 1) queue(gs, "rgOpen");
    if (n === 2) say(state, game, D().LINES.windRises);
    var nf = (n >= N.frigate1 ? 1 : 0) + (n >= N.frigate2 ? 1 : 0);
    b.script.posMod = -Math.min(N.pressureCap, nf * N.pressurePer); // S4
    if (n === N.frigate1) queue(gs, "rgFrigate1");
    if (n === N.frigate2) queue(gs, "rgFrigate2");
    b.script.fleeBonus = n === N.windowRound ? N.windowBonus : 0; // S7
    if (n >= N.windowRound) b.script.freeRun = true; // he's signaled: running is the plan, and costs no morale (L-2)
    if (n === N.windowRound && tp(state)) {
      var hisFoe = b.pairs.twopenny;
      state.fleet = state.fleet.filter(function (f) { return f.id !== "twopenny"; });
      delete b.pairs.twopenny; if (b.support) delete b.support.twopenny;
      gs.twopennyGone = true;
      gs.foeTurns = !!(hisFoe && b.enemies.some(function (e) { return e.id === hisFoe && !e.out; }));
      if (b.pairs.flagship && b.enemies.some(function (e) { return e.id === b.pairs.flagship && !e.out; })) PC.combat.setTarget(state, game, b.pairs.flagship);
      else if (b.enemies.some(function (e) { return !e.out; })) PC.combat.setTarget(state, game, b.enemies.filter(function (e) { return !e.out; })[0].id);
      queue(gs, "rgBreak");
    }
    if (n === N.windowRound + 1) queue(gs, "rgResolute");
    if (n > N.windowRound) resoluteFires(state, game);
  }

  // The Resolute (S8): Maneuver DR 3, no Handling. Setback: a light hit of
  // her guns (halved in the Storm) and 1-3 hands.
  function resoluteFires(state, game) {
    var b = game.battle, N = D().NUM;
    var res = PC.checks.resolve(state, { type: "Maneuver", dr: N.resoluteDR }, [state.world.seed, game.key, "resolute", b.round].join("|"), {});
    M().noteRoll(game, { label: "The Resolute fires (Maneuver)", outcome: res.outcome, effect: { clean: "a miss", partial: "a near miss", setback: "a hit" }[res.outcome] });
    if (res.outcome === "setback") {
      var res2 = b.enemies.filter(function (e) { return e.id === "resolute"; })[0];
      if (!res2) b.enemies.push({ id: "resolute", cls: "4th Rate", name: "Resolute", role: "War", flag: "Avalon", size: 4, hull: 170, hullMax: 170, guns: N.resoluteGuns, gunsMax: N.resoluteGuns,
        crew: 160, startCrew: 160, crewMax: 160, speed: 2, handling: 1, rating: 3, gunnery: 2, resolve: 5, out: "offstage", shaken: 0 });
      else res2.guns = N.resoluteGuns;
      PC.combat._hit(state, game, b, "resolute", "flagship", false, "round");
      PC.combat._loseCrew(state, game, b, "flagship", 1 + Math.floor(M().rand(state, game, "resCrew" + b.round)() * 3));
      say(state, game, D().LINES.resHit);
      if (state.ship.hull <= 0) { b.over = "lost"; b.lostHow = "sunk"; b.step = "over"; game.gameOver = { how: "captured", sunk: true }; }
    } else say(state, game, res.outcome === "partial" ? D().LINES.resNear : D().LINES.resMiss);
  }

  // ---- The player's moves ----------------------------------------------------------
  // The Decision, with the Rearguard's confirms before the window (S7):
  // fleeing asks Leave Twopenny?, boarding asks Tangled Up.
  function decide(state, game, what) {
    var gs = gsOf(game), b = game.battle;
    if (gs.rear && b.round < D().NUM.windowRound && what === "flee" && !gs.confirmedLeave) { gs.cards.push("rgLeave"); return; }
    if (gs.rear && b.round < D().NUM.windowRound && what === "board" && !gs.confirmedBoard) { gs.cards.push("rgBoardWarn"); return; }
    gs.confirmedLeave = false; gs.confirmedBoard = false;
    PC.hunt.battle(state, game, "decide", what);
  }
  // Switching targets (S13): at the start of a round, before the window,
  // you can go after the sloop fighting Twopenny; he takes yours.
  function canSwitch(state, game) {
    var gs = gsOf(game), b = game.battle;
    return !!(gs && gs.rear && b && b.step === "position" && b.pairs.twopenny && b.enemies.some(function (e) { return e.id === b.pairs.twopenny && !e.out; }));
  }
  function switchTarget(state, game) {
    if (!canSwitch(state, game)) throw new Error("Not now.");
    var b = game.battle, mine = b.pairs.flagship, his = b.pairs.twopenny;
    b.pairs.flagship = his; b.pairs.twopenny = mine; b.target = his; b.orders.twopenny = { kind: "take", foe: mine }; b.range = "far"; // a new target starts Far again
    say(state, game, D().LINES.switchTarget);
  }

  // ---- Cards -------------------------------------------------------------------------
  function cardView(state, game) {
    var gs = gsOf(game);
    if (!gs || !gs.cards.length) return null;
    var id = gs.cards[0], c = D().CARDS[id], t = c.text, v = c.variants || {};
    if (id === "rgOpen" && gs.freddy && v.freddy) t += " " + v.freddy;
    if (id === "rgStorm" && gs.brother && v.brother) t += " " + v.brother;
    if (id === "rgBreak") { if (gs.foeTurns && v.turns) t += " " + v.turns; if (gs.freddy && v.freddy) t += " " + v.freddy; }
    return { id: id, title: c.title, text: fill(state, t), buttons: c.buttons.map(function (x) { return x.label; }),
      // A button that runs: its odds and what helps, and a word on the other (L-1).
      run: c.buttons.map(function (x) { return x.run ? { check: PC.combat.view(state, game).fleeNow, bonus: game.battle.script.fleeBonus || 0, morale: PC.combat.fleeMorale(game.battle) } : null; }), notes: c.buttons.map(function (x) { return x.note || null; }) };
  }
  // A card's button: its line after, then its effect.
  function cardChoice(state, game, i) {
    var gs = gsOf(game), id = gs.cards.shift(), c = D().CARDS[id], btn = c.buttons[i] || c.buttons[0];
    if (btn && btn.after) say(state, game, btn.after);
    var b = game.battle;
    if (id === "rgFreddy" && i === 0) { 
      // Close, he boards now; from Far he's ready, and leads whenever you do.
      b.script.freddyBoard = true;
      if (b.range === "close") { gs.confirmedBoard = true; return decide(state, game, "board"); }
    }
    // Twopenny's signal: the button is the run itself, at once (L-1).
    if (btn && btn.run) {
      b.step = "decision";
      PC.hunt.battle(state, game, "decide", "flee");
      if (b.step === "chase") PC.hunt.battle(state, game, "doChase");
      if (!game.pending) tick(state, game);
      return;
    }
    if (id === "rgLeave" && i === 0) { gs.confirmedLeave = true; return decide(state, game, "flee"); }
    if (id === "rgBoardWarn" && i === 0) { gs.confirmedBoard = true; return decide(state, game, "board"); }
    tick(state, game);
  }

  // ---- The end (the appendix's §3) ----------------------------------------------------
  function outcome(state, game) {
    var gs = gsOf(game), b = game.battle, o = { round: b.round, extra: [] };
    if (game.gameOver) {
      // A second wound can kill the captain here too (ruled December 26). A
      // ship lost under him is still a capture: the navy wants him to hang.
      o.kind = game.gameOver.how === "died" ? "died" : game.gameOver.sunk || b.lostHow === "sunk" ? "sunk" : "struck";
      if (o.kind !== "died" && gs.freddy && gs.rear) o.extra.push(fill(state, D().LINES.freddyCaught));
      if (o.kind !== "died" && gs.brother) o.extra.push(fill(state, D().LINES.brotherCaught));
    } else if (b.over === "fled") o.kind = gs.rear && b.round < D().NUM.windowRound ? "fledEarly" : "escaped";
    else o.kind = gs.rear ? "escaped" : "won";
    o.mode = gs.mode;
    return o;
  }

  function twopennyRung(state, d, atLeast) {
    var id = "twopenny";
    if (!PC.npcs.get(state, id)) return;
    PC.npcs.moveRung(state, id, d);
    if (atLeast != null && PC.npcs.rung(state, id) < atLeast) PC.npcs.moveRung(state, id, atLeast - PC.npcs.rung(state, id));
  }
  // Applies the outcome's effects (placeholders, the appendix §3) and
  // hands back: to the scene that started it (setup.next; PR 5 plays the
  // storm), or to the cells at Norfolk on a capture.
  function finish(state, game) {
    var gs = gsOf(game), o = gs.outcome;
    if (!o) throw new Error("The battle isn't over.");
    var F = state.flags, chips = [];
    if (gs.setup.dev) {
      var snap = JSON.parse(gs.devSnap);
      state.ship = snap.ship; state.crew = snap.crew; state.fleet = snap.fleet;
      PC.state.addLog(state, "Rearguard test (" + gs.mode + "): " + o.kind + " in round " + o.round + ". Nothing written back.");
      state.minigame = null; state.current = { screen: "node" };
      return { kind: o.kind, chips: [], dev: true };
    }
    var heat = function (n) { PC.meters.addHeat(state, "avalon", n); chips.push({ icon: "heat", text: "Avalon Heat +" + n, ink: "bad" }); };
    state.fleet = (state.fleet || []).filter(function (f) { return !f.ally; });
    if (gs.rear && o.kind === "escaped") {
      if (state.captain.tags.indexOf("Rearguard") < 0) state.captain.tags.push("Rearguard");
      PC.meters.addStanding(state, "pirates", 10); chips.push({ icon: "tag", text: "Rearguard", ink: "good" }, { icon: "tag", text: "Pirate Standing +10", ink: "good" });
      twopennyRung(state, 1, PC.npcs.RUNG_VALUE.Friendly);
      heat(15);
      // Avalon Standing -10, mirroring the pirate gain (Playtest Pins 0.12, 2-44).
      PC.meters.addStanding(state, "avalon", -10); chips.push({ icon: "tag", text: "Avalon Standing −10", ink: "bad" });
      F.rearguard = true; F.twopenny_owes = true;
    } else if (o.kind === "fledEarly") {
      twopennyRung(state, -1);
      heat(5);
      F.ocr_rearguard_fled = true;
      if (gs.freddy) F.freddy_left_angry = true;
    } else if (o.kind === "struck" || o.kind === "sunk") {
      F.twopenny_owes = true;
      twopennyRung(state, 1);
      PC.meters.addHeat(state, "avalon", 15);
      if (gs.freddy) F.freddy_with_twopenny = true; // over the side to Twopenny's boat (S16)
      if (gs.brother) F.brother_jailed = true;      // jailed with you; Twopenny's rescue frees him
    }
    if (o.kind === "escaped" || o.kind === "won") F[gs.rear ? "ocr_rearguard_escaped" : "ocr_outran"] = true;
    state.world.lastSeaBattle = { id: gs.setup.id || null, mode: gs.mode, kind: o.kind, round: o.round, hull: state.ship ? Math.round(100 * state.ship.hull / state.ship.hullMax) : 0, crew: state.crew.count };
    PC.state.addLog(state, "The " + (gs.rear ? "Rearguard" : "run from the fleet") + ": " + o.kind + " (round " + o.round + ").");
    if (o.kind === "died") {
      state.gameOver = game.gameOver; state.minigame = null;
      PC.summary.end(state);
      return { kind: o.kind, chips: chips, died: true };
    }
    if (o.kind === "struck" || o.kind === "sunk") {
      PC.prison.captureAtSea(state, game); // charge Condemned (game.charge)
      return { kind: o.kind, chips: chips, captured: true };
    }
    state.minigame = null;
    // setup.next: the scene that picks up after the battle (PR 5's storm), or the node.
    if (gs.setup.next) PC.scenes.enterScene(state, gs.setup.next);
    else state.current = { screen: "node" };
    return { kind: o.kind, chips: chips };
  }

  // The bench's autoplayer (Run 1,000): the tests and tools/hunt_sim.js
  // --rearguard use it. Policy: keep your distance before the window, then run.
  function autoStep(state, game, policy) {
    var gs = gsOf(game), b = game.battle;
    if (gs.cards.length) return cardChoice(state, game, gs.cards[0] === "rgFreddy" ? 1 : 0);
    if (game.pending) { M().settle(state); PC.hunt.checkBattleOver(state, game); tick(state, game); return; }
    var bat = function (fn, a) { PC.hunt.battle(state, game, fn, a); };
    switch (b.step) {
      case "setup": return bat("engage");
      case "hunterChoice": return bat("hunterChoice", "fight");
      case "chase": return bat("doChase");
      case "press": return bat("press", false);
      case "position":
        // The Rearguard keeps away ("rush" closes in, for the numbers); 1B's captain closes when he has the men.
        var foe = b.enemies.filter(function (e) { return e.id === b.pairs.flagship; })[0];
        return bat("doPosition", policy === "rush" || (!gs.rear && policy !== "run" && foe && state.crew.count >= 0.9 * foe.crew) ? "close" : "far");
      case "exchange": return bat("doExchange", "round");
      case "decision":
        if (gs.rear) return decide(state, game, b.round >= D().NUM.windowRound ? "flee" : "fire");
        if (policy === "run") return decide(state, game, "flee");
        var en = b.enemies.filter(function (e) { return e.id === b.pairs.flagship; })[0];
        if (state.ship.hull < 0.5 * state.ship.hullMax) return decide(state, game, "flee");
        return decide(state, game, en && b.range === "close" && state.crew.count >= 0.9 * en.crew ? "board" : "fire");
      case "grapple": return bat("doGrapple");
      case "repel": return bat("doRepel");
      case "grenade": return bat("grenade", false);
      case "clash":
        var acts = PC.combat.actions(state, b).filter(function (a) { return !a.lock; });
        // A Wounded captain heeds the warning: a second wound can kill him.
        var safe = acts.filter(function (a) { return !a.warn; }); if (safe.length) acts = safe;
        return bat("doAction", (acts.filter(function (a) { return a.id === "lead"; })[0] || acts[0]).id);
      case "retarget": return bat("retarget", b.enemies.filter(function (e) { return !e.out; })[0].id);
      case "endure": return bat("doEndure");
    }
    throw new Error("autoplay stuck at " + b.step);
  }

  PC.seaScript = { start: start, tick: tick, decide: decide, canSwitch: canSwitch, switchTarget: switchTarget,
    cardView: cardView, cardChoice: cardChoice, finish: finish, autoStep: autoStep, outcome: outcome };
})();
