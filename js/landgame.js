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
    var tiers = state.crew.tiers || {}, n = 0, sum = 0;
    Object.keys(tiers).forEach(function (t) { var k = tiers[t] || 0; n += k; sum += k * (T.edge[t] || 0); });
    if (!n) return "Seasoned";
    var avg = sum / n, best = "Seasoned", d = 99;
    Object.keys(T.edge).forEach(function (t) { var dd = Math.abs(T.edge[t] - avg); if (dd < d) { d = dd; best = t; } });
    return best;
  }
  function aboardOfficers(state) {
    // On the flagship (an officer captaining a fleet ship stays with her).
    return PC.officers.aboard(state).filter(function (o) { return !o.aboard || o.aboard === "flagship"; });
  }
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
      crewMen: state.crew.count, crewTier: crewTier(state, T),
      moraleBand: BAND[PC.crew.band(state.crew.morale)] || "Steady",
      dread: (state.meters && state.meters.dread) || 0,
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
    var S = lb.battle, A = LB().aftermath(S), out = { band: A.band, won: S.over.won, lines: [], chips: [], dev: !!lb.setup.dev };
    if (!lb.setup.dev) {
      var killed = Math.min(A.killedT, state.crew.count), wounded = Math.min(A.woundedT, state.crew.count - killed);
      if (killed) PC.hunt.takeHands(state, killed);
      if (wounded) {
        var wt = PC.hunt.takeHands(state, wounded);
        state.crew.wounded = (state.crew.wounded || 0) + wounded;
        state.crew.woundedTiers = state.crew.woundedTiers || {};
        Object.keys(wt).forEach(function (k) { state.crew.woundedTiers[k] = (state.crew.woundedTiers[k] || 0) + wt[k]; });
      }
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
  // Leave a test battle without a result (Developer only).
  function abandon(state) {
    var lb = state.landBattle;
    if (!lb) return;
    if (!lb.setup.dev) throw new Error("Only a test battle can be abandoned.");
    state.current = lb.back || { screen: "node" };
    state.landBattle = null;
  }

  PC.landgame = { scenario: scenario, begin: begin, musterCheck: musterCheck, deploy: deploy, finish: finish, abandon: abandon, crewTier: crewTier, BAND: BAND };
})();
