/* Pirate Chronicle — Land Battles in the game (§45.3, §45.7; the Land
 * Battles Handoff (Bench rulings) §3; Milestone 10, PR 3).
 *
 * The bridge between the save and the battle engine (js/landbattle.js):
 *   begin()    builds the battle's scenario from the save (crew, morale,
 *              Dread, officers, the captain's skills) plus what the scene
 *              that starts it decides (side, plan, Freddy, the brother,
 *              the prep, the captain's position...), and opens the muster.
 *   deploy()   turns the muster into a battle (seeded from PC.rng).
 *   finish()   writes the aftermath back: the dead leave the crew, the
 *              wounded join the wounded ledger, crew morale moves, officers
 *              and the captain can come out Wounded; the result is kept in
 *              state.world.lastLandBattle for the scene that comes next.
 *
 * state.landBattle: { setup, scn, muster, battle, back } while a battle is
 * on (save 23): the battle is plain data, so a save made mid-fight resumes.
 * Engine file: no DOM.
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});
  function LB() { return PC.landbattle; }

  // The game's morale bands onto the battle's (§24.2 → §45.3).
  var BAND = { Mutinous: "Mutinous", Sullen: "Low", Steady: "Steady", Eager: "High", Devoted: "Devoted" };
  // The captain's battle skills, by check type (§11): stat + training.
  var SKILLS = { Swordsmanship: "Swordsmanship", Marksmanship: "Marksmanship", Leadership: "Leadership", Endure: "Endure", ReadPeople: "Read People" };

  function skillOf(state, type) {
    var cap = state.captain, ct = PC.data.checkTypes[type];
    if (!ct) return 0;
    return ((cap.stats || {})[ct.stat] || 0) + ((cap.training || {})[type] || 0);
  }
  // The crew's quality as one tier: its average edge, nearest tier (DEFAULT).
  function crewTier(state, T) {
    var n = 0, sum = 0;
    // Every crew in the fleet musters (playtest pin 1-17), so the prize and
    // fleet ships' hands count toward the tier too.
    [state.crew.tiers || {}].concat(fleetShips(state).map(function (f) { return f.crewTiers || {}; })).forEach(function (tiers) {
      Object.keys(tiers).forEach(function (t) { var k = tiers[t] || 0; n += k; sum += k * (T.edge[t] || 0); });
    });
    if (!n) return "Seasoned";
    var avg = sum / n, best = "Seasoned", d = 99;
    Object.keys(T.edge).forEach(function (t) { var dd = Math.abs(T.edge[t] - avg); if (dd < d) { d = dd; best = t; } });
    return best;
  }
  function aboardOfficers(state) {
    // On the flagship (an officer captaining a fleet ship stays with her).
    return PC.officers.aboard(state).filter(function (o) { return !o.aboard || o.aboard === "flagship"; });
  }
  // The other ships' crews (prize and fleet ships; laid-up ships aren't in
  // the fleet). Build 0.12 playtest pin 1-17: in a battle at a node, every
  // crew in the fleet musters, with nobody left aboard.
  function fleetShips(state) { return (state.fleet || []).filter(function (f) { return (f.crew || 0) > 0; }); }
  function fleetMen(state) { return fleetShips(state).reduce(function (a, f) { return a + (f.crew || 0); }, 0); }
  // The battle's Dread modifier is the §11.8.5 band (0 to 3), not the raw
  // meter: Dread 8 took 8 off every marine's morale and broke the column at
  // the first trap (playtest pin 1-25).
  function dreadMod(state) { return PC.meters && PC.meters.dreadBonus ? PC.meters.dreadBonus(state) : 0; }
  function hasTag(state, t) { return (state.captain.tags || []).indexOf(t) >= 0 || ((state.crew && state.crew.tags) || []).indexOf(t) >= 0; }

  // setup: { id, side, plan, speech, readWeather, freddy, brother, prep,
  //   position, doubleAgent, keepWatch, shipGunnery, wantedManLie,
  //   professions: { soldier, thief }, flankersRevealed, dev, next }
  function scenario(state, setup) {
    setup = setup || {};
    var T = LB().DEFAULT_TUNING, offs = aboardOfficers(state);
    var cap = { Grit: (state.captain.stats || {}).Grit || 0, Gunnery: PC.combat && PC.combat.playerGunnery ? PC.combat.playerGunnery(state) : 0 };
    Object.keys(SKILLS).forEach(function (k) { cap[k] = skillOf(state, SKILLS[k]); });
    var prof = state.captain.profession;
    var scn = {
      side: setup.side === "navy" ? "navy" : "pirate",
      plan: setup.side === "navy" ? "navy" : setup.plan || "hold",
      crewMen: state.crew.count + fleetMen(state), crewTier: crewTier(state, T),
      moraleBand: BAND[PC.crew.band(state.crew.morale)] || "Steady",
      dread: dreadMod(state),
      officers: offs.map(function (o) { return o.type; }),
      captain: cap,
      tags: { formerMarines: hasTag(state, "Former Marines"), irishGunners: hasTag(state, "Irish Gunners"), nativeScouts: hasTag(state, "Native Scouts") },
      // The hidden profession choices belong to the scenes (PR 5); a test
      // battle takes them from the captain's profession.
      professions: setup.professions || (setup.dev ? { soldier: prof === "Soldier", thief: prof === "Thief" } : { soldier: false, thief: false }),
    };
    ["speech", "readWeather", "freddy", "brother", "prep", "position", "doubleAgent", "keepWatch", "shipGunnery", "wantedManLie", "flankersRevealed", "fromScene", "b4", "gunAim", "gunResult"].forEach(function (k) {
      if (setup[k] !== undefined) scn[k] = setup[k];
    });
    if (scn.shipGunnery === undefined) scn.shipGunnery = cap.Gunnery;
    return { scn: LB().merge(LB().DEFAULT_SCENARIO, scn), officerNames: offs.map(function (o) { return o.full || ((o.first || "") + " " + (o.last || "")).trim(); }), officerIds: offs.map(function (o) { return o.id; }) };
  }

  function begin(state, setup) {
    var sc = scenario(state, setup);
    var T = LB().DEFAULT_TUNING;
    state.landBattle = { setup: setup || {}, scn: sc.scn, officerNames: sc.officerNames, officerIds: sc.officerIds,
      muster: LB().defaultMuster(sc.scn, T), battle: null, back: state.current && state.current.screen !== "landbattle" ? state.current : { screen: "node" } };
    state.current = { screen: "landbattle" };
    PC.state.addLog(state, "Mustered for a land battle: " + LB().planName(sc.scn.plan) + ".");
    return state.landBattle;
  }
  function musterCheck(state) {
    var lb = state.landBattle;
    return LB().musterProblems(lb.muster, lb.scn, LB().DEFAULT_TUNING);
  }
  function deploy(state) {
    var lb = state.landBattle;
    if (!lb || lb.battle) throw new Error("No muster to deploy.");
    var pr = musterCheck(state);
    if (pr.problems.length) throw new Error(pr.problems[0]);
    var seed = [state.world.seed, PC.state.stamp(state), "landbattle", lb.setup.id || lb.scn.plan, (state.rolls.landbattle = (state.rolls.landbattle || 0) + 1)].join("|");
    lb.battle = LB().newBattle(lb.scn, {}, lb.muster, seed);
    // Officers show by name on the board (their jobs stay the engine's).
    lb.battle.officerNames = lb.officerNames;
    return lb.battle;
  }

  // The aftermath written back (§45.7). Killed hands leave the crew, the
  // greenest first (DEFAULT, as hands move between ships); the wounded go on
  // the wounded ledger until the next port (§24.9). Crew morale moves by the
  // battle's casualty and result numbers. A wounded officer (the engine
  // names the type) is the first of that type aboard. The captain wounded or
  // carried off is Wounded until the season ends, as after a boarding.
  function finish(state) {
    var lb = state.landBattle;
    if (!lb || !lb.battle || !lb.battle.over) throw new Error("The battle isn't over.");
    logProgress(state);
    var S = lb.battle, A = LB().aftermath(S), out = { band: A.band, won: S.over.won, lines: [], chips: [], dev: !!lb.setup.dev };
    if (!lb.setup.dev) {
      var total = state.crew.count + fleetMen(state);
      var killed = Math.min(A.killedT, total), wounded = Math.min(A.woundedT, total - killed);
      // The losses fall on each crew by its share of the men who fought
      // (pin 1-17): the flagship's share first, the rest ship by ship.
      var share = total ? state.crew.count / total : 1;
      var kF = Math.min(state.crew.count, Math.round(killed * share)), wF = Math.min(state.crew.count - kF, Math.round(wounded * share));
      if (kF) PC.hunt.takeHands(state, kF);
      if (wF) {
        var wt = PC.hunt.takeHands(state, wF);
        state.crew.wounded = (state.crew.wounded || 0) + wF;
        state.crew.woundedTiers = state.crew.woundedTiers || {};
        Object.keys(wt).forEach(function (k) { state.crew.woundedTiers[k] = (state.crew.woundedTiers[k] || 0) + wt[k]; });
      }
      var kLeft = killed - kF, wLeft = wounded - wF;
      fleetShips(state).forEach(function (f) {
        var k = Math.min(kLeft, f.crew); takeFleetHands(f, k); kLeft -= k;
        var w = Math.min(wLeft, f.crew); takeFleetHands(f, w); f.wounded = (f.wounded || 0) + w; wLeft -= w;
      });
      // Anything the shares couldn't place comes off the flagship.
      if (kLeft > 0) PC.hunt.takeHands(state, Math.min(kLeft, state.crew.count));
      if (killed) out.chips.push({ icon: "cond", text: killed + " killed", ink: "bad" });
      if (wounded) out.chips.push({ icon: "cond", text: wounded + " wounded (aboard until the next port)", ink: "mid" });
      if (A.morale) { PC.crew.addMorale(state, A.morale); out.chips.push({ icon: "morale", text: "Morale " + (A.morale > 0 ? "+" : "") + A.morale, ink: A.morale > 0 ? "good" : "bad" }); }
      var hurt = [];
      (A.officerWounds || []).forEach(function (type) {
        var o = aboardOfficers(state).filter(function (x) { return x.type === type && !x.wounded && hurt.indexOf(x) < 0; })[0];
        if (o) { o.wounded = true; hurt.push(o); out.chips.push({ icon: "cond", text: o.name + " wounded", ink: "bad" }); }
      });
      if (A.captainFallen || A.captainWounded) {
        PC.scenes.applyEffect(state, { tag: "Wounded", untilSeasonEnd: true });
        out.chips.push({ icon: "cond", text: "You're Wounded", ink: "bad" });
      }
      PC.state.addLog(state, "Land battle (" + LB().planName(lb.scn.plan) + "): " + A.band + ". " + killed + " killed, " + wounded + " wounded.");
    }
    // What the next scene reads (B17): the band, who won, the losses as a
    // share of HP, and the battle's own flags (brother saved, Twopenny
    // escaped, Freddy exposed...).
    state.world.lastLandBattle = { id: lb.setup.id || null, plan: lb.scn.plan, side: lb.scn.side, band: A.band, won: S.over.won, round: S.over.round,
      lostFrac: S.over.lostFrac, killed: A.killedT, wounded: A.woundedT, captainFallen: !!A.captainFallen, flags: JSON.parse(JSON.stringify(S.flags || {})), dev: !!lb.setup.dev };
    var next = lb.setup.next || lb.back || { screen: "node" };
    state.landBattle = null;
    state.current = next;
    return out;
  }
  // A prize or fleet ship's hands, greenest first (as PC.hunt.takeHands).
  function takeFleetHands(f, n) {
    if (!n) return;
    f.crew = Math.max(0, (f.crew || 0) - n);
    var tiers = f.crewTiers || {};
    PC.data.economy.TIER_ORDER.forEach(function (t) { var k = Math.min(n, tiers[t] || 0); if (k) { tiers[t] -= k; n -= k; } });
  }

  // The run log (playtest pin L-1): a land battle used to leave one line. Each
  // call writes what's new since the last: the seed and the muster once,
  // the traps and where every unit stands when the battle starts and at each
  // round, and every line of the battle's own log. Called whenever the board
  // saves, and at the end.
  function logProgress(state) {
    var RL = PC.runlog, lb = state && state.landBattle;
    if (!RL || !RL.on || !lb || !lb.battle) return;
    var S = lb.battle, put = function (t) { RL.note("Land battle · " + t); };
    if (!lb.logged) {
      lb.logged = { n: 0, round: -1, placed: false };
      put("seed " + S.seed + " · " + LB().planName(lb.scn.plan) + " · " + lb.scn.crewMen + " men · Dread " + lb.scn.dread + " · morale band " + lb.scn.moraleBand);
      put("muster: " + lb.muster.companies.map(function (c, i) { return (i + 1) + ") " + c.men + " " + c.type; }).join(", "));
    }
    var L = lb.logged;
    if (!L.placed && S.phase !== "deploy") {
      L.placed = true;
      if (S.traps && S.traps.length) put("traps at " + S.traps.map(function (t) { return "(" + t.x + "," + t.y + ")"; }).join(" "));
    }
    if (S.phase !== "deploy" && S.round !== L.round) {
      L.round = S.round;
      put("round " + S.round + " positions: " + S.units.filter(function (u) { return !u.gone; }).map(function (u) {
        return (u.short || u.name) + "@" + u.x + "," + u.y + " hp" + u.hp + " m" + u.morale + (u.routing ? " routing" : "") + (u.hidden ? " hidden" : "");
      }).join(" · "));
    }
    for (; L.n < S.log.length; L.n++) put("r" + S.log[L.n].r + " " + S.log[L.n].msg);
  }

  // Leave a test battle without a result (Developer only).
  function abandon(state) {
    var lb = state.landBattle;
    if (!lb) return;
    if (!lb.setup.dev) throw new Error("Only a test battle can be abandoned.");
    state.current = lb.back || { screen: "node" };
    state.landBattle = null;
  }

  PC.landgame = { scenario: scenario, begin: begin, musterCheck: musterCheck, deploy: deploy, finish: finish, abandon: abandon, logProgress: logProgress, crewTier: crewTier, BAND: BAND };
})();
