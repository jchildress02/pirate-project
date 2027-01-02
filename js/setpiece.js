/* Pirate Chronicle — the Battle of Ocracoke's engine side (§39.2; the
 * Ocracoke Setpiece Scene Records; Milestone 10, PR 5).
 *
 * The scenes are data (content/setpiece_ocracoke_pirate.js). This file holds
 * what they can't say as data:
 *   - firing: the Tavern in Hurricane 1754 (1 AP, or free with none left), and
 *     free before the season turns if the captain is at Ocracoke and hasn't
 *     triggered it (beforeSeasonEnd); no harbor due on that arrival (noDue);
 *   - launch(): the battles the scenes start (a scene effect
 *     { minigame: { sea: "1A" | "1B" } } or { minigame: { land: true } }),
 *     built from the scene's flags, and their return to the next scene;
 *   - the scene tests (PC.sceneFns conds, "sp1_*") and effects (hooks):
 *     hull and hands lost to the storm, foundering, the stranded tow, the
 *     Hurricane 1754 strike with the battle (D10), Twopenny's rung with a
 *     floor, the move out to the Hatteras Banks.
 * Engine file: no DOM.
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});
  function D() { return PC.data.setpiece; }
  function stamp(state) { return PC.state.stamp(state); }
  function rnd(state, what) { return PC.rng.fromKey([state.world.seed, stamp(state), "sp1", what, state.rolls.sp1 = (state.rolls.sp1 || 0) + 1].join("|")); }
  // One roll a season for each: the chip can show what the storm will take before it's taken (3-42).
  function fixed(state, what) { return PC.rng.fromKey([state.world.seed, stamp(state), "sp1", what].join("|")); }
  function stormHull(state, e) {
    var pct = e.pct != null ? e.pct : e.lo + fixed(state, "hull")() * (e.hi - e.lo);
    return Math.max(1, Math.round(state.ship.hullMax * pct));
  }
  function stormHands(state, e) { return Math.min(state.crew.count, between(fixed(state, "hands"), e.min, e.max)); }
  function handsLost(n) { return n + (n === 1 ? " hand lost" : " hands lost"); }
  function between(r, lo, hi) { return lo + Math.floor(r() * (hi - lo + 1)); }

  // ---- What the scenes read -----------------------------------------------------
  function freddyPresent(state) {
    var F = state.flags;
    // Alive and at Ocracoke: let go after the Wanted Man, or never caught
    // (not killed, sunk, or in the hold / handed over).
    return !!(F.freddy_at_ocracoke || (!F.wanted_dead && !F.wanted_sunk && !F.wanted_alive));
  }
  function planKnown(state) { var F = state.flags; return !!(F.ocracoke_invited || F.ocracoke_declined || F.ocracoke_undecided); }
  function lastBand(state) { var lb = state.world.lastLandBattle; return lb ? lb.band : null; }
  function isHurricane1754(state) { return PC.state.seasonName(state) === "Hurricane" && state.time.year === 1754; }
  function triggered(state) { return !!(state.flags.sp1_started || state.flags.sp1_key_joined || state.flags.sp1_settled); }
  // Key's side opens (Part 2 §1): Hurricane 1754, A Wanted Man complete,
  // not locked out by a caught lie, and neither side taken yet.
  function keyReady(state) {
    var F = state.flags;
    return isHurricane1754(state) && !!F.a_wanted_man_done && !F.key_side_locked_ocracoke && !F.key_side_abandoned && !triggered(state);
  }

  function davey(state) { return PC.officers.aboard(state).filter(function (o) { return o.id === "davey" && (o.aboard || "flagship") === "flagship"; })[0] || null; }

  var CONDS = {
    sp1_freddyPresent: freddyPresent,
    sp1_freddyMet: function (state) { return !!state.flags.wanted_spared; },
    sp1_planKnown: planKnown,
    sp1_sawFleet: function (state) { return !!(state.nodes && state.nodes.norfolk); },
    sp1_warned: function (state) { return !!(state.flags.ocr_warned_twopenny || state.flags.ocr_warned_keeper); },
    sp1_bountyHeld: function (state) { return !!(state.flags.a_wanted_man_assigned && !state.flags.a_wanted_man_done); },
    sp1_twopennyRival: function (state) { return PC.npcs.rung(state, "twopenny") <= PC.npcs.RUNG_VALUE.Rival; },
    sp1_band: function (state, b) { return lastBand(state) === b; },
    sp1_won: function (state) { var lb = state.world.lastLandBattle; return !!(lb && lb.won); },
    sp1_woods: function (state) { var lb = state.world.lastLandBattle; return !!(lb && (lb.plan === "ambush" || lb.plan === "feigned")); },
    sp1_hasFleet: function (state) { return (state.fleet || []).some(function (f) { return f.kind === "fleet" && !f.out && !f.ally; }); },
    sp1_anyShort: function (state) { return PC.node.topUp(JSON.parse(JSON.stringify(state)), "Able").n > 0; },
    sp1_shortHanded: function (state) { return state.crew.count < PC.crew.limpMin(state); },
    // Key's side (PR 6).
    sp1_ownsWarehouse: function (state) { var h = PC.holdings && PC.holdings.find(state, "ocracoke", "warehouse"); return !!(h && !h.destroyed); },
    sp1_lbFlag: function (state, f) { var lb = state.world.lastLandBattle; return !!(lb && lb.flags && lb.flags[f]); },
    sp1_keyReady: function (state) { return keyReady(state); },
    sp1_keyReport: function (state) { var k = state.world.sp1Key; return !!(k && !k.paid); },
    sp1_daveyAboard: function (state) { return !!davey(state); },
    // He holds Key's letter now: a privateer in good standing.
    sp1_keyLetter: function (state) { var l = PC.letters && PC.letters.letter(state); return !!(l && l.issuer === "key"); },
    sp1_admHeld: function (state) { return !!(PC.ocrAfter && PC.ocrAfter.admiralty(state)); },
    sp1_atAdmOcracoke: function (state) { return !!(PC.ocrAfter && PC.ocrAfter.admiralty(state) && state.location && state.location.node === "ocracoke"); },
  };

  // ---- Firing (Part 1 §1) ---------------------------------------------------------
  // The arrival that opens the battle pays no harbor due.
  // The Admiralty House in Hurricane 1754 (Part 2 §1): Key's side waits
  // there (1 AP, needed), or the report-back afterwards; otherwise it's
  // greyed out this season, with Key away with the fleet.
  function placeLock(state, node, place) {
    if (node !== "norfolk" || place !== "admiralty" || !isHurricane1754(state)) return null;
    if (state.world.sp1Key && !state.world.sp1Key.paid) return null;
    // A captain who sailed with the fleet is back before Key's door closes: paid, or turned away.
    if (state.flags.sp1_key_joined && state.flags.sp1_settled) return null;
    if (keyReady(state)) return state.ap.left >= 1 ? null : "Joining the attack needs 1 action";
    return "Admiral Key is away with the fleet this season";
  }
  function noDue(state, id) { return id === "ocracoke" && isHurricane1754(state) && !triggered(state); }
  // Ending Hurricane 1754 at Ocracoke without having gone in: the speech
  // fires first, free. Returns true when it did (the season doesn't turn).
  function beforeSeasonEnd(state) {
    if (!state.location || state.location.node !== "ocracoke" || !isHurricane1754(state) || triggered(state)) return false;
    if (state.jail || state.shipless || state.minigame) return false;
    if (!PC.scenes.canEnter(state, "sp1_pir_speech").ok) return false;
    state.flags.sp1_free = true;
    state.location.place = "tavern";
    PC.scenes.enterScene(state, "sp1_pir_speech");
    return true;
  }

  // ---- The battles --------------------------------------------------------------
  // { sea: "1A" | "1B", shoals } or { land: true, b4 }: the scene's flags
  // fill in the rest.
  function launch(state, mg) {
    var F = state.flags;
    var freddy = !!F.freddy_aboard, brother = !!F.brother_present;
    if (mg.sea) {
      F[mg.sea === "1A" ? "sp1_path_1a" : "sp1_path_1b"] = true;
      // The pirates run: Ocracoke falls to the Admiralty (Post-Setpiece 1.1).
      if (PC.ocrAfter) PC.ocrAfter.settle(state, "admiralty", "rearguard");
      F.sp1_storm_struck = true; // the battle's storm is Hurricane 1754's strike (D10)
      return PC.seaScript.start(state, { id: "sp1_pir_" + mg.sea, mode: mg.sea, freddy: freddy, brother: brother, shoals: mg.shoals || "clean", next: "sp1_pir_storm" });
    }
    if (mg.land) {
      var plan = F.sp1_plan_storm ? "storm" : F.sp1_plan_feigned ? "feigned" : F.sp1_plan_ambush ? "ambush" : "hold";
      var rw = F.sp1_rw_clean ? "clean" : F.sp1_rw_partial ? "partial" : "setback";
      var woods = plan === "ambush" || plan === "feigned";
      var setup = {
        id: "sp1_pir", side: "pirate", plan: plan, speech: F.ocr_crews_4 ? "clean" : "partial", readWeather: rw,
        freddy: freddyPresent(state), brother: brother,
        prep: F.sp1_prep_close ? "close" : F.sp1_prep_guns ? "guns" : "muskets",
        position: woods ? "musket" : F.sp1_pos_guns ? "guns" : F.sp1_pos_freddy ? "freddy" : "musket",
        professions: { soldier: !!F.sp1_soldier && !woods, thief: !!F.sp1_thief },
        fromScene: true, b4: mg.b4 != null ? mg.b4 : 0,
        next: { screen: "scene", sceneId: "sp1_pir_land_end", phase: "choosing", pending: null },
      };
      return PC.landgame.begin(state, setup);
    }
    // Key's side (PR 6): the collapsing landing, with N2's carry-ins (B9).
    if (mg.navy) {
      var kw = F.sp1_kw_clean ? "clean" : F.sp1_kw_partial ? "partial" : "setback";
      var aim = F.sp1_aim_2 ? 2 : F.sp1_aim_1 ? 1 : 0;
      return PC.landgame.begin(state, {
        id: "sp1_key", side: "navy", keepWatch: kw, gunAim: aim, gunResult: F.sp1_gun_clean ? "clean" : F.sp1_gun_partial ? "partial" : "setback",
        // Warned the pirates, then fought for Key: four crews, and Twopenny may see you (B6a).
        doubleAgent: !!(F.ocr_warned_twopenny || F.ocr_warned_keeper), freddy: freddyPresent(state), brother: brother,
        // Told Key that Freddy was dead when he was spared (the Wanted Man's lie).
        wantedManLie: !!F.wanted_spared, fromScene: true,
        next: { screen: "scene", sceneId: "sp1_key_tide_end", phase: "choosing", pending: null },
      });
    }
    throw new Error("Unknown setpiece battle.");
  }

  // ---- Effects (hooks) ----------------------------------------------------------
  var F_ = PC.sceneFns;
  function hooks() {
    Object.keys(CONDS).forEach(function (k) { F_.addCond(k, CONDS[k]); });
    // The setpiece's 1 AP, or free with none left (Part 1 §1).
    F_.addHook("sp1_start", {
      apply: function (state) {
        state.flags.sp1_started = true;
        if (!state.flags.sp1_free && state.ap.left > 0) state.ap.left -= 1;
        return null;
      },
    });
    // Hull lost as a share of max: { pct } or { lo, hi }.
    F_.addHook("sp1_hull", {
      apply: function (state, e) {
        var n = stormHull(state, e);
        state.ship.hull = Math.max(1, state.ship.hull - n);
        state.world.sp1Hull = n;
        return "Hull −" + n;
      },
      chip: function (state, e) { return { icon: "hull", text: "Hull −" + stormHull(state, e), ink: "bad" }; },
    });
    // Hands lost overboard: { min, max }.
    F_.addHook("sp1_hands", {
      apply: function (state, e) {
        var n = stormHands(state, e);
        if (n) PC.hunt.takeHands(state, n);
        return handsLost(n);
      },
      chip: function (state, e) { return { icon: "cond", text: handsLost(stormHands(state, e)), ink: "bad" }; },
    });
    // Twopenny's rung, with a floor ("at least Friendly").
    F_.addHook("sp1_twopenny", {
      apply: function (state, e) {
        PC.npcs.moveRung(state, "twopenny", e.delta || 0);
        if (e.atLeast) { var floor = PC.npcs.RUNG_VALUE[e.atLeast], now = PC.npcs.rung(state, "twopenny"); if (now < floor) PC.npcs.moveRung(state, "twopenny", floor - now); }
        return null;
      },
      chip: function (state, e) { return { icon: "person", text: "Twopenny " + (e.delta > 0 ? "warms to you" : "cools toward you"), ink: e.delta > 0 ? "good" : "bad" }; },
    });
    // Twopenny's men fill his ships to what they need to sail (Playtest Pins 0.15, 2-28).
    F_.addHook("sp1_topup", {
      apply: function (state) { var up = PC.node.topUp(state, "Able"); return up.n ? up.n + " of Twopenny's men came aboard." : null; },
      chip: function (state) { var up = PC.node.topUp(JSON.parse(JSON.stringify(state)), "Able"); return up.n ? { icon: "officer", text: "+" + up.n + " hand" + (up.n === 1 ? "" : "s") + " from Twopenny's crew", ink: "good" } : null; },
    });
    // Out to the Hatteras Banks (the exits at sea).
    F_.addHook("sp1_to", {
      apply: function (state, e) {
        state.location = { node: e.node, place: null, queue: [] };
        PC.node.initNode(state, e.node);
        return null;
      },
    });
    // Hurricane 1754's strike, with the battle (D10).
    F_.addHook("sp1_strike", {
      apply: function (state) {
        if (state.flags.sp1_storm_struck) return null;
        state.flags.sp1_storm_struck = true;
        var out = { lines: [], chips: [] };
        // Fought in the battle, so the battle's own line, not the season's end (pin L-2).
        PC.weather.strike(state, "north", out, { fixed: true, battle: true });
        (out.lines || []).forEach(function (l) { PC.state.addLog(state, l); });
        return null;
      },
    });
    // Freddy's joining fails A Wanted Man with the bounty held (P3).
    F_.addHook("sp1_wm_fail", {
      // Fails on the spot, with the Keychain lock (Norfolk Scene Records §3, stage 4).
      apply: function (state) { state.flags.a_wanted_man_failed = true; state.flags.keychain_locked = true; PC.state.addLog(state, "A Wanted Man: failed (Freddy fights beside you)."); return null; },
      chip: function () { return { icon: "tag", text: "A Wanted Man: failed", ink: "bad" }; },
    });
    // Key's side: what the report-back owes (pay, and the regard Key hears
    // of there). Bolting and changing your mind are settled at once.
    F_.addHook("sp1_key_owe", {
      apply: function (state, e) {
        var k = (state.world.sp1Key = state.world.sp1Key || { pay: 0, regard: 0, paid: false });
        k.pay += e.pay || 0; k.regard += e.regard || 0;
        return null;
      },
      chip: function (state, e) { return e.pay ? { icon: "gold", text: e.pay + " gold owed at the Admiralty", ink: "good" } : null; },
    });
    // Davey's approval points on the second night (5 move him a rung).
    F_.addHook("sp1_davey", {
      apply: function (state, e) { PC.voyageEvents.points(state, davey(state), e.points); return null; },
      chip: function (state, e) { return { icon: "person", text: "Davey " + (e.points > 0 ? "warms to you" : "cools toward you"), ink: e.points > 0 ? "good" : "bad" }; },
    });
    // Turning back with him (ruled January 1, 2027): the Admiralty takes the island
    // without the captain, and he didn't ride out the battle's storm, so Hurricane's
    // own strike still comes at the season's end.
    F_.addHook("sp1_desert", {
      apply: function (state) {
        state.flags.sp1_key_deserted = true; state.flags.sp1_storm_struck = false;
        if (PC.ocrAfter) PC.ocrAfter.settle(state, "admiralty", "key_deserted");
        return null;
      },
    });
    // The report-back: the pay into the purse, the regard applied.
    F_.addHook("sp1_key_report", {
      apply: function (state) {
        var k = state.world.sp1Key;
        if (!k || k.paid) return null;
        state.money.purse += k.pay;
        if (k.regard) PC.letters.addRegard(state, "key", k.regard);
        k.paid = true;
        PC.state.addLog(state, "Reported to Admiral Key: " + k.pay + " gold.");
        return null;
      },
      chip: function (state) { var k = state.world.sp1Key; return k ? { icon: "gold", text: "+" + k.pay + " gold", ink: "good" } : null; },
    });
    // Ollie tied to a tree (N3): an Enemy for good; the Graveyard closes.
    F_.addHook("sp1_ollie_enemy", {
      apply: function (state) { var now = PC.npcs.rung(state, "ollie"); PC.npcs.moveRung(state, "ollie", PC.npcs.RUNG_VALUE.Enemy - now); state.flags.ollie_vengeful = true; return null; },
      chip: function () { return { icon: "person", text: "Ollie will remember this", ink: "bad" }; },
    });
    // Who holds Ocracoke after the battle (Post-Setpiece 1.1; js/ocracoke_after.js).
    F_.addHook("sp1_settle", { apply: function (state, e) { if (PC.ocrAfter) PC.ocrAfter.settle(state, e.holder, e.why); return null; } });
    // Ocracoke's prosperity after the battle (the effects tables).
    F_.addHook("sp1_prosperity", {
      apply: function (state, e) { var n = state.nodes.ocracoke; if (n) n.prosperity = Math.max(0, (n.prosperity || 0) + e.delta); return null; },
    });
    // Too few hands to work her: she drifts for days until a sail tows her
    // in (the stranded loop, §21.8). DEFAULT: 2 actions pass, then a tow to
    // Ocracoke, the nearest port to the Banks.
    F_.addHook("sp1_stranded", {
      apply: function (state) {
        var need = 2;
        while (need > 0 && state.ap.left > 0) { state.ap.left -= 1; need -= 1; }
        state.location = { node: "ocracoke", place: null, queue: [] };
        PC.node.initNode(state, "ocracoke");
        PC.state.addLog(state, "Adrift short-handed, then towed in to Ocracoke.");
        return null;
      },
      chip: function () { return { icon: "ap", text: "Adrift: 2 actions, then a tow to Ocracoke", ink: "bad" }; },
    });
    // She founders (§44.7). With a fleet the survivors cross to a fleet
    // ship; alone the captain can't die here: he's set ashore shipless and
    // Wounded. Nassau isn't live, so the stand-in is Ocracoke (Post-Setpiece
    // §1.5).
    F_.addHook("sp1_founder", {
      apply: function (state) {
        var FD = PC.data.voyageEvents.FOUNDER, r = rnd(state, "founder");
        var fleetShip = (state.fleet || []).filter(function (f) { return f.kind === "fleet" && !f.out && !f.ally; })[0];
        if (fleetShip) {
          var lost = Math.round(state.crew.count * (FD.fleetCrewLost[0] + r() * (FD.fleetCrewLost[1] - FD.fleetCrewLost[0])));
          if (lost) PC.hunt.takeHands(state, Math.min(lost, state.crew.count));
          (state.officers || []).forEach(function (o) { if (!o.gone && (o.aboard || "flagship") === "flagship" && r() < FD.fleetOfficerLost) { o.gone = true; o.goneHow = "lost at sea"; } });
          if (PC.items) PC.items.loseCabin(state);
          PC.hunt.promoteFleetShip(state, fleetShip);
          state.flags.sp1_foundered_fleet = true;
          PC.state.addLog(state, "The flagship foundered; the survivors crossed to the " + state.ship.name + ".");
          return null;
        }
        var keep = FD.aloneCrewSurvive[0] + r() * (FD.aloneCrewSurvive[1] - FD.aloneCrewSurvive[0]);
        var drown = state.crew.count - Math.round(state.crew.count * keep);
        if (drown > 0) PC.hunt.takeHands(state, drown);
        state.crew.wounded = 0; state.crew.woundedTiers = {};
        (state.officers || []).forEach(function (o) { if (!o.gone && r() >= FD.aloneOfficerSurvive) { o.gone = true; o.goneHow = "lost at sea"; } });
        state.cargo = { treasure: { clean: 0, dirty: 0 }, goods: {} };
        state.money.purse = 0; state.money.crew = 0;
        if (PC.items) PC.items.loseCabin(state);
        if (state.captain.tags.indexOf("Wounded") < 0) PC.scenes.applyEffect(state, { tag: "Wounded", untilSeasonEnd: true });
        state.flags.sp1_foundered = true;
        state.shipless = true;
        state.location = { node: "ocracoke", place: null, queue: [] };
        PC.node.initNode(state, "ocracoke");
        PC.state.addLog(state, "The flagship foundered in the storm. Set ashore at Ocracoke, shipless.");
        return null;
      },
      chip: function () { return { icon: "hull", text: "Your flagship founders", ink: "bad" }; },
    });
  }

  // The Tavern's setpiece marker: the battle (Hurricane 1754) or the
  // reveal (Spring or Summer 1754) is waiting there.
  function pending(state) {
    if (state.location && state.location.node === "norfolk") return keyPending(state);
    if (!state.location || state.location.node !== "ocracoke" || !PC.data.scenes.sp1_pir_speech) return null;
    if (PC.scenes.canEnter(state, "sp1_pir_speech").ok) return "The Battle of Ocracoke";
    if (PC.scenes.canEnter(state, "sp1_pir_reveal").ok) return "Something's brewing";
    return null;
  }
  function keyPending(state) {
    if (!state.location || state.location.node !== "norfolk") return null;
    if (keyReady(state) && state.ap.left >= 1) return "The Battle of Ocracoke";
    if (state.world.sp1Key && !state.world.sp1Key.paid) return "Report to Admiral Key";
    return null;
  }

  PC.setpiece = { pending: pending, placeLock: placeLock, keyReady: keyReady,
    freddyPresent: freddyPresent, planKnown: planKnown, noDue: noDue, beforeSeasonEnd: beforeSeasonEnd, launch: launch, triggered: triggered,
  };
  if (PC.sceneFns) hooks();
})();
