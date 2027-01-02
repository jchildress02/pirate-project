/* Pirate Chronicle — the prize hunt (§22.1-§22.8, §37.3).
 *
 * Hunt for Prizes from Ocracoke's town screen: each action buys a batch of
 * three prize rolls in the Hatteras Banks; each sighting is scouted, then
 * engaged or let pass; a battle runs in js/combat.js; after it, the
 * captured ships, their cargo, captives and crews are settled; the hunt
 * ends by sailing home to Ocracoke (an arrival: the popup and the harbor
 * due). It runs as a minigame ("hunt") so rerolls and the log work the
 * same way as the dive and the drinking match.
 * No screen code here.
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});
  function H() { return PC.data.hunt; }
  function L() { return PC.data.huntLines; }
  function M() { return PC.minigames; }
  function G() { return PC.huntGen; }
  function C() { return PC.combat; }
  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
  function fleet(state) { return (state.fleet = state.fleet || []); }
  function plural(n, w) { return n + " " + w + (n === 1 ? "" : "s"); }

  // ---- Starting --------------------------------------------------------------

  // Half a crew can make a port but not hunt (ruled December 30).
  function tooFew(state) { return state.crew.count >= PC.crew.limpMin(state) ? "Needs " + PC.crew.sailMin(state) + " hands to hunt" : "Not enough hands to sail her"; }
  function canHunt(state) {
    if (!state.location) return { ok: false, why: "Only from a port" };
    if (!state.articles) return { ok: false, why: "Sign the Articles before you sail" };
    if (state.ap.left < 1) return { ok: false, why: "No actions left this season" };
    if (state.crew.count < PC.crew.sailMin(state)) return { ok: false, why: tooFew(state) };
    return { ok: true };
  }

  function start(state, opts) {
    opts = opts || {};
    var c = canHunt(state);
    if (!c.ok) throw new Error(c.why);
    // Departing a port: desertion, then the mutiny (§24.10, §24.13; M9 PR 2).
    var dep = null;
    if (!opts.departed && PC.items) PC.items.armsLocker(state); // the arms locker (3-30)
    if (!opts.departed && PC.mutiny && !PC.node.isOcean(state.location.node)) {
      dep = PC.mutiny.depart(state, { kind: "hunt", opts: opts });
      if (dep.mutiny || dep.blocked) return null;
    }
    var waters = H().HOME_WATERS[state.location.node] || PC.node.nodeData(state.location.node).waters || "north";
    var game = {
      kind: "hunt", key: "hunt-" + (state.rolls.hunt = (state.rolls.hunt || 0) + 1), waters: waters,
      apUsed: 0, batch: null, phase: "setout", sighting: null, battle: null, after: null,
      prizesTaken: 0, prizeMorale: 0, captives: 0, force: opts.force || null, home: state.location.node,
    };
    // A privateer sent the wrong way leaves more ships for this hunt (VE-F05).
    if (state.flags.nextHuntDensity) { game.extraShips = state.flags.nextHuntDensity; delete state.flags.nextHuntDensity; }
    M().start(state, game, "node");
    if (dep) dep.lines.forEach(function (l) { M().say(state, game, l); });
    M().say(state, game, L().setOut);
    // Read Weather rolls itself before a port hunt (§42.6); its result
    // rides on the hunt's storm check (voyage events, §44.7).
    game.zone = waters;
    if (!PC.node.isOcean(state.location.node)) {
      game.readWeather = PC.weather.autoRead(state, waters, [state.world.seed, PC.state.stamp(state), game.key, "read"].join("|"));
      M().noteRoll(game, { label: "Read Weather", outcome: game.readWeather.outcome, effect: { clean: "a storm on the way out is redrawn once, and +1 to ride one out", partial: "+1 to ride out a storm", setback: "no help from the sky" }[game.readWeather.outcome] });
    }
    var leg = PC.voyageEvents ? PC.voyageEvents.huntLeg(state, game, "out") : null;
    if (leg && leg.pending) return game; // an event first; afterLeg() starts the batch
    if (state.minigame !== game || game.over) return game;
    newBatch(state, game);
    return game;
  }

  // ---- The batch (§22.2) ------------------------------------------------------

  function provisionHeads(state) {
    var n = state.crew.count + (state.crew.wounded || 0) + (state.captives || 0);
    fleet(state).forEach(function (f) { if (!f.out) n += f.crew; });
    return n;
  }

  // Provisions burn by the hunt's actions: crew ÷ 5 lots an action (§20.6).
  // Short of provisions, the crew go hungry (DEFAULT: −10 morale).
  // Milestone 7: the same burn as a voyage (§20.6): Winter +50%, rationing
  // -25% with its Ration Stores check, and hunger's Go Without check.
  function burn(state, game) {
    var b = PC.world.burn(state, 1, {});
    game.provEaten = (game.provEaten || 0) + b.used; // the summary's provisions line (P10)
    b.lines.forEach(function (l) { M().say(state, game, l); });
    return b;
  }

  function newBatch(state, game) {
    if (state.ap.left < 1) throw new Error("No actions left this season.");
    if (game.apUsed >= H().MAX_AP) throw new Error("A hunt is at most three actions.");
    state.ap.left -= 1;
    game.apUsed += 1;
    burn(state, game);
    var r = M().rand(state, game, "batch");
    var force = game.force;
    var hunter = force && force.kind === "hunter" ? force.flag || "Avalon" : G().rollHunter(state, game.waters, r);
    // The batch's weather (§42.4): rolled now, or read ahead (§42.6).
    var cond = game.nextCondition || PC.weather.rollCondition(state, game.waters, M().key(state, game, "condition"));
    game.nextCondition = null; game.readAhead = null;
    game.batch = { n: H().ROLLS_PER_BATCH, next: 0, hunter: hunter, found: 0, force: force, condition: cond };
    // A taken Admiralty bounty in these waters (§17.4.8; M9 PR 3): its own
    // seeded draw, so the batch's other rolls don't shift.
    if (PC.bounties && !game.encounter) { var bt = PC.bounties.batchTarget(state, game.waters, PC.rng.fromKey(M().key(state, game, "bounty"))); if (bt) game.batch.bounty = bt.id; }
    // A Wanted Man's target in the Hatteras Banks (Norfolk Scene Records §3; M9 PR 4).
    if (PC.wanted && !game.encounter && PC.wanted.batchTarget(state, game.waters, PC.rng.fromKey(M().key(state, game, "wanted")))) game.batch.wanted = true;
    game.force = null;
    // #42 of the build 0.9 pins: no "The weather: …" line; the batch's weather chip says it.
    if (cond === "Storm") stormBatch(state, game);
    // A vacant Quartermaster's post is filled at the next voyage event
    // (§25.9): in the prototype, the next action at sea (DEFAULT). An older
    // save with the post empty is caught here too.
    PC.officers.ensureQuartermaster(state);
    if (PC.officers.votePending(state)) {
      game.vote = { step: "pre", candidates: PC.officers.voteScores(state, null).map(function (x) { return { id: x.id, name: x.name }; }) };
      game.phase = "vote";
      M().say(state, game, L().votePre || "The crew want a Quartermaster of their own choosing. They'll vote before the day is out.");
      return;
    }
    reveal(state, game);
  }

  // A Storm batch (§42.4): a Ride Out Storm check (DR 2) before its rolls.
  // Clean, no loss; partial -5% hull; setback -10% hull and -5 morale.
  function stormCheck(state) {
    var extra = [];
    var nav = (state.officers || []).some(function (o) { return !o.gone && o.type === "Navigator" && (o.aboard || "flagship") === "flagship" && (o.level || 1) >= 2; });
    if (nav) extra.push({ label: "Navigator", value: 1 });
    var salt = (state.officers || []).some(function (o) { return !o.gone && (o.voice === "Old Salt" || o.secondary === "Old Salt"); });
    if (salt) extra.push({ label: "Old Salt aboard", value: 1 }); // crew checks in storms, don't stack (§42.9)
    return { type: "Ride Out Storm", dr: PC.data.weather.STORM_BATCH_DR, extra: extra };
  }
  function stormBatch(state, game) {
    var r = PC.checks.resolve(state, stormCheck(state), M().key(state, game, "storm-batch"), { conditions: ["Storm"] });
    var sh = state.ship, lost = 0, morale = 0;
    if (r.outcome === "partial") lost = Math.max(1, Math.round(sh.hullMax * 0.05));
    if (r.outcome === "setback") { lost = Math.max(1, Math.round(sh.hullMax * 0.10)); morale = 5; }
    if (lost) sh.hull = Math.max(1, sh.hull - lost);
    if (morale) PC.crew.addMorale(state, -morale);
    M().say(state, game, PC.data.weather.lines.stormBatch[r.outcome]);
    M().noteRoll(game, { label: "Ride Out Storm", outcome: r.outcome, effect: lost ? "hull −" + lost + (morale ? ", morale −" + morale : "") : "no damage" });
    return r.outcome;
  }

  // Read Weather before a batch (§42.6): automatic since the build 0.9
  // playtest (#38). It rolls itself when a batch ends; the result shows only
  // as the next batch's weather chip (no line, no roll in the log).
  // Clean: see the next batch's condition, and reroll it once if Storm.
  // Partial: see it. Setback: nothing.
  function canReadAhead(state, game) { return game.phase === "batchEnd" && !game.readAhead && state.ap.left >= 1 && game.apUsed < H().MAX_AP; }
  function readAhead(state, game) {
    if (!canReadAhead(state, game)) throw new Error("Not the moment for that.");
    var r = PC.checks.resolve(state, PC.weather.readCheck(state, game.waters), M().key(state, game, "read-ahead"), { conditions: [] });
    var c = PC.weather.rollCondition(state, game.waters, M().key(state, game, "condition"));
    var rerolled = false;
    if (r.outcome === "clean" && c === "Storm") { c = PC.weather.rollCondition(state, game.waters, M().key(state, game, "condition-reroll")); rerolled = true; }
    game.nextCondition = c;
    game.readAhead = { outcome: r.outcome, seen: r.outcome !== "setback" ? c : null, rerolled: rerolled };
    return game.readAhead;
  }

  // ---- The Vote (§25.9, the template §25.15) ------------------------------------
  // The pre-vote beat: speak for a candidate (Order), or stay out of it.
  function vote(state, game, speakFor) {
    if (game.phase !== "vote" || !game.vote || game.vote.step !== "pre") throw new Error("Not the moment for that.");
    var r = PC.officers.runVote(state, speakFor || null, M().key(state, game, "vote"));
    game.vote.step = "result";
    game.vote.winner = { id: r.winner.id, name: (r.winner.first + " " + (r.winner.last || "")).trim() };
    game.vote.scores = r.scores;
    game.vote.spokeFor = speakFor || null;
    M().say(state, game, (L().voteResult || "The crew gathers to elect a new Quartermaster. After deliberating for some time, they select [Officer] to represent their interests.").replace("[Officer]", game.vote.winner.name));
    return r;
  }

  // The captain's reaction (§25.15): Congratulate (Honor), keep silent
  // (Caution), sulk (Retreat), or loudly disagree (Defiance). The tags are
  // recorded for the officers' approval; then the hunt goes on.
  var VOTE_REACT = { congratulate: ["Congratulate the winner", "Honor"], silent: ["Observe and keep silent", "Caution"], sulk: ["Sulk in your cabin", "Retreat"], disagree: ["Loudly disagree with the crew's decision", "Defiance"] };
  function voteReact(state, game, choice) {
    if (game.phase !== "vote" || !game.vote || game.vote.step !== "result") throw new Error("Not the moment for that.");
    var c = VOTE_REACT[choice] || VOTE_REACT.silent;
    var w = game.vote.winner.name;
    M().say(state, game, { congratulate: "You congratulate " + w + ". The crew made the right choice.", silent: "You watch but keep silent.",
      sulk: "You retire to your cabin and sulk.", disagree: "You tell the crew, loudly, that they got it wrong." }[choice] || "");
    game.lastApproval = { label: c[0], approval: [c[1]], at: game.log.length };
    game.vote = null;
    reveal(state, game);
  }

  // The next roll of the batch: a ship, or an empty horizon. At least one
  // roll in every batch finds a ship.
  function reveal(state, game) {
    if (game.encounter) { // a ship met on a voyage (§44.4): one sighting, then the voyage runs on
      game.phase = "encounterEnd"; game.over = true; game.sighting = null;
      M().say(state, game, "You put her behind you and carry on with your voyage.");
      return;
    }
    var b = game.batch, r = M().rand(state, game, "sighting");
    if (b.next >= b.n) { game.phase = "batchEnd"; game.sighting = null; if (canReadAhead(state, game)) readAhead(state, game); return; }
    var i = b.next; b.next += 1;
    var grp = null;
    var firstFree = b.hunter ? 1 : 0;
    // Freddy is never the first ship of a hunt (Playtest Pins 0.12, 2-28): the
    // batch's last roll, with a ship always found on the first free roll.
    var wantedSlot = Math.max(firstFree + 1, b.n - 1);
    if (b.wanted && !b.wantedShown && i === wantedSlot && PC.wanted.atLarge(state)) {
      b.wantedShown = true;
      grp = PC.wanted.ship(state, PC.rng.fromKey(M().key(state, game, "wanted-ship")));
    }
    else if (b.bounty && !b.bountyShown && i === firstFree && PC.bounties.notice(state, b.bounty) && PC.bounties.notice(state, b.bounty).status === "taken") {
      b.bountyShown = true;
      grp = PC.bounties.targetShip(state, PC.bounties.notice(state, b.bounty), PC.rng.fromKey(M().key(state, game, "bounty-ship")));
    }
    else if (i === 0 && b.hunter) grp = G().sighting(state, game.waters, r, { kind: "hunter", flag: b.hunter });
    // The drowned man's letter: her route, for two seasons (VE-D08).
    else if (i === firstFree && !b.force && game.waters === "south" && state.flags.richPrizeUntil != null) {
      var due = state.flags.richPrizeUntil >= state.time.year * 4 + state.time.season; delete state.flags.richPrizeUntil;
      grp = due ? G().sighting(state, game.waters, r, { kind: "ship", flag: "Frisia", cls: "Merchantman", role: "Trade" }) : G().sighting(state, game.waters, r);
      if (due) { grp.ships = [grp.ships[0]]; grp.shape = "single"; grp.ships[0].lootLevel = 3; M().say(state, game, L().letterShip || "PLACEHOLDER: There she is, just where the drowned man's letter said she'd be."); }
    }
    else if (b.force && i === 0) grp = G().sighting(state, game.waters, r, b.force);
    else if (r() < G().density(state, b.condition) + (game.extraShips || 0) / 100 || (i === b.n - 1 && !b.found) || (b.wanted && i === firstFree && !b.found)) grp = G().sighting(state, game.waters, r);
    if (grp) {
      b.found += 1; game.sighting = grp; game.phase = grp.hunter ? "hunter" : "scout";
      if (PC.runlog && PC.runlog.on) PC.runlog.note("Sighted · " + grp.ships.map(function (s) { return (s.name ? s.name + ", " : "") + s.flag + " " + s.cls + " (" + s.role + ", hull " + s.hull + ", guns " + s.guns + ", crew " + s.crew + ")"; }).join(" + ") + " · " + game.phase);
      // A navy ship at Heat 50+, or a pirate at black -70, may attack first (§28.1, §28.4).
      var first = PC.meters.attacksFirst(state, grp, r);
      if (first) { game.phase = "hunter"; game.attackFirst = first; M().say(state, game, PC.data.meterRules.lines[first === "navy" ? "navyAttacks" : "pirateAttacks"]); }
      else if (grp.hunter) M().say(state, game, grp.ships.length > 1 ? L().hunters.replace("[N]", grp.ships.length > 2 ? "Three" : "Two") : L().hunter); // no "Sail ho!" line (#42): the card shows her
    }
    else {
      game.sighting = null; game.phase = "empty"; M().say(state, game, L().empty[Math.floor(r() * L().empty.length)]);
      // #49: an empty horizon on the batch's last roll goes straight to Keep hunting / Head home.
      if (b.next >= b.n) { game.phase = "batchEnd"; if (canReadAhead(state, game)) readAhead(state, game); }
    }
  }

  function next(state, game) {
    if (game.phase !== "empty" && game.phase !== "scout") throw new Error("Not the moment for that.");
    if (game.phase === "scout") M().say(state, game, "You let her pass.");
    reveal(state, game);
  }

  // ---- Engaging ---------------------------------------------------------------

  function engage(state, game) {
    if (game.phase !== "scout") throw new Error("Not the moment for that.");
    game.phase = "battle";
    C().begin(state, game, game.sighting, "engage");
    checkBattleOver(state, game);
  }

  // Every battle move goes through here, so the hunt notices when the
  // battle ends (struck, fled, taken).
  function battle(state, game, fn) {
    if (game.phase !== "battle") throw new Error("Not the moment for that.");
    var args = [state, game].concat(Array.prototype.slice.call(arguments, 3));
    var r = C()[fn].apply(null, args);
    checkBattleOver(state, game);
    return r;
  }

  // Thought better of it, before the battle starts: back to the sighting.
  function standDown(state, game) {
    var b = game.battle;
    if (game.phase !== "battle" || !b || b.step !== "setup" || b.round) throw new Error("Not the moment for that.");
    game.log.length = b.log0; game.battle = null; game.phase = "scout";
  }

  function meetHunter(state, game) {
    if (game.phase !== "hunter") throw new Error("Not the moment for that.");
    game.phase = "battle";
    C().begin(state, game, game.sighting, "hunter");
  }

  // ---- The engine hooks ----------------------------------------------------------

  function settle(state, game, p) {
    if (p.op === "repair") return settleRepair(state, game, p);
    var r = C().settle(state, game, p);
    checkBattleOver(state, game);
    return r;
  }

  // Called after every battle action: has the battle ended?
  function checkBattleOver(state, game) {
    var b = game.battle;
    // A scripted setpiece battle (js/scripted_sea.js, M10 PR 4) runs its
    // round hooks and cards after every move. The Rearguard ends on its own
    // outcome screen (no prizes, S12); 1B goes through the ordinary after
    // the battle, and its exit hands back to the scene.
    if (game.script && PC.seaScript) {
      PC.seaScript.tick(state, game);
      if (b && game.phase === "battle" && b.step === "over" && (game.script.rear || game.gameOver)) { game.phase = "scripted"; game.over = true; return; }
    }
    if (!b || game.phase !== "battle" || b.step !== "over") return;
    if (game.gameOver) { game.phase = "gameover"; game.over = true; return; }
    afterBattle(state, game);
  }

  // Prize Taker's four rungs (3-24 of the build 0.9 pins). A higher rung
  // replaces the one below and keeps its effects (§5.4). Earning one is an
  // achievement: a big popup with its name, the capture count and its
  // effect (§5.8). Returns the rung earned, or null.
  function prizeLadder(state) {
    var ladder = H().PRIZE_LADDER, n = (state.records || {}).prizes || 0, tags = state.captain.tags;
    var have = PC.combat.prizeRung(state), reach = 0;
    ladder.forEach(function (r, i) { if (n >= r.at) reach = i + 1; });
    if (reach <= have) return null;
    ladder.forEach(function (r) { var i = tags.indexOf(r.tag); if (i >= 0) tags.splice(i, 1); });
    var rung = ladder[reach - 1];
    tags.push(rung.tag);
    PC.state.addLog(state, "Tag earned: " + rung.tag + " (" + n + " ships taken).");
    if (state.location) state.location.popup = { title: rung.tag, achievement: true, text: plural(n, "ship") + " taken.\n\n" + rung.effect, chips: [{ icon: "tag", text: "Tag earned: " + rung.tag, ink: "oxblood" }] };
    return rung;
  }

  // ---- After the battle (§21.15, §22.7) -------------------------------------------

  // The after-battle chips (A10 of the M5 playtest): chips with a merge key
  // (k) and an amount (n) are totalled across every ship taken, one line
  // per good or effect; tpl spells the line ({+n} signed, {n} plain;
  // tpl1 when n is 1).
  function mchip(icon, k, n, tpl, ink, tpl1) { return { icon: icon, k: k, n: n, tpl: tpl, tpl1: tpl1 || null, ink: ink || null, text: chipText({ n: n, tpl: tpl, tpl1: tpl1 }) }; }
  function chipText(c) {
    var t = c.n === 1 && c.tpl1 ? c.tpl1 : c.tpl;
    return t.replace("{+n}", (c.n > 0 ? "+" : c.n < 0 ? "−" : "±") + Math.abs(c.n)).replace("{n}", Math.abs(c.n));
  }
  function mergeChips(list) {
    var out = [], byKey = {};
    (list || []).forEach(function (c) {
      if (!c.k) { out.push(c); return; }
      var m = byKey[c.k];
      if (!m) { m = byKey[c.k] = Object.assign({}, c, { parts: [c] }); out.push(m); return; }
      m.n += c.n; m.parts.push(c);
    });
    var sg = function (n) { return (n > 0 ? "+" : n < 0 ? "−" : "±") + Math.abs(n); };
    return out.filter(function (c) { return !c.k || c.n || (c.k === "morale" && c.parts.length > 1); }).map(function (c) {
      if (!c.k) return c;
      var x = Object.assign({}, c, { text: chipText(c) });
      if (c.k === "morale") {
        x.ink = c.n > 0 ? "good" : c.n < 0 ? "bad" : null;
        // One net line with what moved it (Playtest Pins 0.10, 2-14):
        // "Morale −1 this fight: −7 for the dead, +6 for the prize".
        var why = c.parts.filter(function (p) { return p.n; }).map(function (p) { return sg(p.n) + " " + (p.why || "other"); });
        x.text = c.parts.length > 1 ? "Morale " + sg(c.n) + " this fight: " + why.join(", ") : "Morale " + sg(c.n) + (c.why ? " " + c.why : "");
      }
      delete x.parts;
      return x;
    });
  }

  function afterBattle(state, game) {
    var b = game.battle, chips = [], battleChips = [];
    // Hull points are whole numbers outside a battle (a part-point of
    // damage counts as a whole one).
    state.ship.hull = Math.max(0, Math.floor(state.ship.hull + 1e-9));
    fleet(state).forEach(function (f) { f.hull = Math.max(0, Math.floor(f.hull + 1e-9)); });
    var fought = b.round > 0 && b.fired !== false;
    // Morale: −1 for every 2% of the crew killed (§24.2).
    var killed = b.killed.flagship || 0;
    var start = b.startCrew.flagship || 1;
    var mloss = Math.floor(100 * killed / start / 2);
    if (mloss) { PC.crew.addMorale(state, -mloss); battleChips.push({ icon: "morale", text: "Morale −" + mloss + " for the dead", ink: "bad" }); chips.push(Object.assign(mchip("morale", "morale", -mloss, "Crew morale {+n}"), { why: "for the dead" })); }
    PC.crew.noteDead(state, killed);
    if (fought) state.flags.foughtStamp = PC.state.stamp(state);
    if (b.captured.length) state.flags.prizeStamp = PC.state.stamp(state);
    if (fought) delete state.flags.dampPowder; // damp powder lasts one battle (§44; build 0.17)
    if (killed) battleChips.push({ icon: "cond", text: plural(killed, "hand") + " killed", ink: "bad" });
    var w = Object.keys(b.woundedTiers).reduce(function (a, k) { return a + b.woundedTiers[k]; }, 0);
    if (w) battleChips.push({ icon: "cond", text: plural(w, "hand") + " wounded" });
    var tl = tally(game); tl.dead += killed; tl.hurt += w;
    // The captain's own wound in this battle shows in the summary too (Playtest Pins 0.12, 2-9).
    (game.captainWounds || []).forEach(function (t) { battleChips.push({ icon: "wound", text: t, ink: "bad" }); chips.push({ icon: "wound", text: t, ink: "bad" }); });
    game.captainWounds = [];
    // Track the wounded by tier for the arrival (§24.9).
    var wt = (state.crew.woundedTiers = state.crew.woundedTiers || {});
    Object.keys(b.woundedTiers).forEach(function (k) { wt[k] = (wt[k] || 0) + b.woundedTiers[k]; });
    var captured = b.captured.map(function (id) { return b.enemies.filter(function (e) { return e.id === id; })[0]; });
    // A bounty target who went down with his ship (§17.4.8).
    if (PC.bounties) b.enemies.forEach(function (e) { if (e.bounty && e.out === "sunk") PC.bounties.sunk(state, e.bounty); });
    if (PC.wanted) b.enemies.forEach(function (e) { if (e.wanted && e.out === "sunk") PC.wanted.sunk(state, e); });
    // Seasoning after a won battle (§24.3): not when she struck before any fighting.
    if (fought && captured.length) {
      var sr = M().rand(state, game, "season");
      var up = 0;
      [["Seasoned", "Veteran", 0.10], ["Able", "Seasoned", 0.20], ["Green", "Able", 0.25]].forEach(function (x) {
        var n = 0; for (var i = 0; i < (state.crew.tiers[x[0]] || 0); i++) if (sr() < x[2]) n++;
        if (n) { state.crew.tiers[x[0]] -= n; state.crew.tiers[x[1]] = (state.crew.tiers[x[1]] || 0) + n; up += n; }
      });
      if (up) battleChips.push({ icon: "morale", text: plural(up, "hand") + " seasoned a step", ink: "good" });
    }
    // Ships sent to the bottom in the fight (ruled December 29): Dread, and
    // the same Standing and Heat as taking her. The Rearguard has its own end.
    b.enemies.forEach(function (e) {
      if (e.out !== "sunk") return;
      PC.scenes.applyEffect(state, { dread: H().SINK_DREAD.fight });
      chips.push(mchip("dread", "dread", H().SINK_DREAD.fight, "Dread {+n}", "bad"));
      meterChips(state, e, false).forEach(function (c) { chips.push(c); });
    });
    // An event keeps them for its own choice (The Rendezvous).
    if (game.event) {
      game.outcome = b.over === "done" && b.enemies.some(function (e) { return /^(struck|captured|sunk)$/.test(e.out); }) ? "won" : b.over === "fled" ? "fled" : "lost";
      if (game.event.hold && captured.length) { game.held = captured.map(function (e) { e.out = null; return e; }); captured = []; b.captured = []; }
    }
    // Records: Prize Taker's ladder (3-24), Duelist at 3 duels won (§14.4).
    var rec = (state.records = state.records || { prizes: 0, duels: 0 });
    rec.duels += game.duelsWon || 0; game.duelsWon = 0;
    rec.prizes += captured.length;
    var rungUp = prizeLadder(state);
    if (rungUp) { chips.push({ icon: "tag", text: "New tag: " + rungUp.tag, ink: "oxblood" }); battleChips.push({ icon: "tag", text: "New tag: " + rungUp.tag + " (" + rec.prizes + " ships taken)", ink: "oxblood" }); }
    if (rec.duels >= H().DUELIST_AT && state.captain.tags.indexOf("Duelist") < 0) { state.captain.tags.push("Duelist"); chips.push({ icon: "tag", text: "New tag: Duelist", ink: "oxblood" }); }
    if (b.over === "fled") { if (b.fleeMorale !== 0) battleChips.push({ icon: "morale", text: "Morale −" + Math.abs(b.fleeMorale || H().FLEE_MORALE) + " for running", ink: "bad" }); chips.push(Object.assign(mchip("morale", "morale", b.fleeMorale || H().FLEE_MORALE, "Crew morale {+n}"), { why: "for running" })); }
    var hpLost = Math.max(0, b.startHull.flagship - state.ship.hull);
    // battleChips show once, on the first screen after the battle; chips
    // add up into the summary (A10).
    game.after = { chips: chips, battleChips: battleChips, battleSeen: false, queue: captured.map(function (e) { return e.id; }), current: null, repairDone: hpLost <= 0, treatDone: false, hpLost: hpLost, taken: [] };
    game.phase = "after";
    // Repairs at sea are automatic after every battle (Playtest Pins 0.10,
    // 2-13): rolled on their own, the result a chip on the report.
    if (hpLost > 0 && !game.gameOver) autoRepair(state, game);
    // Fleet ships lost in the fight leave the fleet.
    state.fleet = fleet(state).filter(function (f) { return !f.out; });
  }

  // Repair & Refit after the battle (§21.15): a Carpenter aboard gives +1,
  // and a bigger share of the hull back (#45).
  function hasCarpenter(state) { return (state.officers || []).some(function (o) { return !o.gone && (o.aboard || "flagship") === "flagship" && o.type === "Carpenter"; }); }
  function repairShares(state) { return hasCarpenter(state) ? H().REPAIR_AT_SEA_CARPENTER : H().REPAIR_AT_SEA; }
  function repairCheck(state) {
    var carp = hasCarpenter(state);
    return { type: "Repair & Refit", dr: 2, extra: carp ? [{ label: "Carpenter", value: 1 }] : [] };
  }

  function doRepair(state, game) {
    var a = game.after;
    if (!a || a.repairDone) throw new Error("Not the moment for that.");
    if (a.hpLost <= 0) { a.repairDone = true; return null; }
    return M().roll(state, game, repairCheck(state), "repair", {}, []);
  }

  function autoRepair(state, game) {
    var a = game.after;
    var r = PC.checks.resolve(state, repairCheck(state), M().key(state, game, "repair"), { conditions: [] });
    var share = repairShares(state)[r.outcome] || 0;
    var hp = share ? Math.min(a.hpLost, Math.max(H().REPAIR_AT_SEA_MIN || 1, Math.round(a.hpLost * share))) : 0;
    if (hp) state.ship.hull = Math.min(state.ship.hullMax, state.ship.hull + hp);
    a.repairDone = true;
    M().noteRoll(game, { label: "Repair & Refit", outcome: r.outcome, dice: r.dice, edge: r.assessment.edge,
      effect: hp ? "hull +" + hp : "no repairs" });
    M().say(state, game, L().repair[r.outcome] + (hp ? " (+" + hp + " hull)" : ""));
    a.battleChips.push({ icon: "hull", text: hp ? "Repaired at sea (" + r.outcome + "): hull +" + hp : "No repairs at sea (setback)", ink: hp ? "good" : null });
  }

  function settleRepair(state, game, p) {
    var a = game.after;
    a.repairDone = true;
    var share = repairShares(state)[p.outcome] || 0;
    var hp = share ? Math.min(a.hpLost, Math.max(H().REPAIR_AT_SEA_MIN || 1, Math.round(a.hpLost * share))) : 0;
    if (hp) state.ship.hull = Math.min(state.ship.hullMax, state.ship.hull + hp);
    M().say(state, game, L().repair[p.outcome] + (hp ? " (+" + hp + " hull)" : ""));
    var chip = { icon: "hull", text: hp ? "Repaired at sea: hull +" + hp : "No repairs at sea", ink: hp ? "good" : null };
    a.battleSeen = true;
    // Shown once, in the roll's result box (G4); not in the summary (A10).
    if (game.lastRoll) game.lastRoll.chips = [chip];
  }

  // Treat Wounds (§21.15): a Surgeon aboard (the Cook until the build 0.9 playtest, #5) rolls on a Wounded captain. Clean
  // clears it; partial eases it until port (DEFAULT: it stays, no edge).
  // DEFAULT: the Surgeon rolls at edge +1 (a level 1 officer's reading).
  function treat(state, game) {
    var a = game.after;
    a.treatDone = true;
    if ((state.captain.tags || []).indexOf("Wounded") < 0) return;
    var cook = (state.officers || []).some(function (o) { return !o.gone && (o.aboard || "flagship") === "flagship" && o.type === "Surgeon"; });
    if (!cook) return;
    var dice = PC.rng.roll2d6(M().key(state, game, "treat"));
    var out = PC.checks.readTotal(dice[0] + dice[1] + 1 - 2);
    M().say(state, game, L().treat[out]);
    // Bug Log B5: name the wound being treated, so the line never reads as
    // coming from nowhere.
    if (out === "clean") { PC.scenes.applyEffect(state, { tag: "Wounded", remove: true }); a.chips.push({ icon: "wound", text: "Your wound is treated: no longer Wounded" }); }
    else a.chips.push({ icon: "wound", text: "Still Wounded until the season ends", ink: "bad" });
  }

  // The captured ship he's looking at, with her loot rolled. Every ship's is
  // rolled the first time any of them shows, so he can go back and forth
  // between them before he settles one (Playtest Pins 0.14, 1-35) and the
  // order he looks in changes nothing.
  function currentPrize(state, game) {
    var a = game.after;
    if (!a) return null;
    a.rolled = a.rolled || {};
    if (a.current) a.rolled[a.current.id] = a.current;
    a.queue.forEach(function (id) { if (!a.rolled[id]) a.rolled[id] = rollPrize(state, game, id); });
    if (!a.current && a.queue.length) a.current = a.rolled[a.queue.shift()];
    return a.current;
  }
  // Look at another of them; the one he leaves waits, unsettled.
  function lookAt(state, game, id) {
    var a = game.after, cur = currentPrize(state, game);
    if (!cur || a.queue.indexOf(id) < 0) throw new Error("She's settled already.");
    a.queue = a.queue.filter(function (x) { return x !== id; }).concat([cur.id]);
    a.current = a.rolled[id];
  }
  function rollPrize(state, game, id) {
      var e = game.battle.enemies.filter(function (x) { return x.id === id; })[0];
      var loot = G().rollLoot(state, e, M().rand(state, game, "loot"));
      if (e.loot) loot = JSON.parse(JSON.stringify(e.loot)); // settled before he came aboard (the yacht)
      if (e.hold) { loot.goods = Object.assign({}, e.hold); loot.treasure = 0; loot.item = null; loot.captives = 0; } // a hold an event filled
      // A bounty target: Poor loot, and a 10% chance of an Uncommon item (§17.4.8).
      if (e.bounty) { var bn = PC.bounties.notice(state, e.bounty); loot.item = bn && bn.item ? PC.items.bountyItem(M().rand(state, game, "bountyitem")) : null; }
      if (e.wanted) loot.item = null; // his own item comes with the surrender scene (§3)
      // Porcelain broke on her heavy hits (§21.11).
      if (loot.goods["Ming porcelain"]) loot.goods["Ming porcelain"] = Math.round(loot.goods["Ming porcelain"] * Math.pow(1 - H().PORCELAIN_BREAK, e.heavyHits || 0));
      var vr = M().rand(state, game, "volunteers");
      var src = e.flag === "Pirate" ? "Pirate" : e.role;
      var V = H().VOLUNTEERS[src];
      var vol = 0;
      if (V && !e.hunter) {
        vol = 1 + Math.floor(vr() * V[0]);
        var band = PC.crew.band(state.crew.morale);
        if (band === "Eager" || band === "Devoted") vol += 1;
        if (C().dreadBonus(state) >= 2) vol += 1;
        vol = Math.min(vol, e.crew);
      }
      return { id: id, loot: loot, volunteers: vol, volTier: V ? V[1] : "Green" };
  }
  // Her guns for his own ship, whatever becomes of her (1-39): as many as he
  // has empty ports for.
  function gunsFor(state, e) { return Math.max(0, Math.min(e.guns || 0, (state.ship.gunsMax || 0) - (state.ship.guns || 0))); }

  function capturedShip(game, id) { return game.battle.enemies.filter(function (x) { return x.id === id; })[0]; }

  // What may be done with her hull now (§22.7).
  // ch: the crew and captives choices, since hands who join count toward a
  // ship's minimum (Playtest Pins 0.13, 1-49).
  function joining(state, game, ch) {
    var cur = currentPrize(state, game);
    return !cur || !ch ? 0 : (ch.crew === "recruit" ? cur.volunteers || 0 : 0) + (ch.captives === "recruit" ? cur.loot.captives || 0 : 0);
  }
  // Why he can't man her (Playtest Pins 0.14, 1-34b); the sum itself is at the
  // top of the page ("18 fit: Siren 10").
  function spareWords(state, need, spare) { return "Needs " + need + " hands; you can spare " + Math.max(0, spare); }
  function hullOptions(state, game, ch) {
    var cur = currentPrize(state, game);
    if (!cur) return [];
    var e = capturedShip(game, cur.id), extra = joining(state, game, ch);
    var prizes = fleet(state).filter(function (f) { return f.kind === "prize"; }).length;
    var fleets = fleet(state).filter(function (f) { return f.kind === "fleet"; }).length;
    var spare = state.crew.count + extra - PC.crew.sailMin(state);
    // The mentor can captain a fleet ship too (3-21, §25.11).
    var freeOfficers = PC.officers.freeCaptains(state);
    var out = [];
    var lockPrize = e.hull <= 0 ? "She's sinking" : prizes >= H().PRIZE_SHIP_CAP ? "At most " + H().PRIZE_SHIP_CAP + " prize ships" : spare < e.crewMin ? spareWords(state, e.crewMin, spare) : null;
    out.push({ id: "prize", label: "Keep her as a prize", note: e.crewMin + " of your hands sail her. She never fights, and the fleet keeps to her Speed (" + e.speed + ")", lock: lockPrize });
    var cap = fleetCap(state);
    var lockFleet = e.hull <= 0 ? "She's sinking" : fleets >= cap ? "Your fleet is at its cap (" + cap + " ship" + (cap === 1 ? "" : "s") + ")" : !freeOfficers.length ? "Needs an officer to captain her" : spare < e.crewMin ? spareWords(state, e.crewMin, spare) : null;
    out.push({ id: "fleet", label: "Make her a fleet ship", note: "An officer captains her, and she fights beside you", lock: lockFleet, officers: freeOfficers.map(function (o) { return { id: o.id, name: o.first + " " + (o.last || ""), type: o.type, qm: PC.officers.qmWarning(o, "her") }; }) });
    var lockFlag = e.hull <= 0 ? "She's sinking" : state.crew.count + extra < PC.crew.minAsFlagship(e.cls, e.crewMin) + (state.ship.crewMin || 5) ? "Not enough hands to crew both" : null;
    out.push({ id: "flagship", label: "Make her your flagship", note: "Your " + state.ship.type.toLowerCase() + " becomes the prize", lock: lockFlag });
    // Take her and leave yours (1-49): only when he can't crew both.
    if (lockFlag === "Not enough hands to crew both") {
      var needs = PC.crew.minAsFlagship(e.cls, e.crewMin), souls = state.crew.count + (state.crew.wounded || 0);
      out.push({ id: "swap", label: "Move aboard her and leave yours", note: "Everyone crosses to her, and the " + (state.ship.name || state.ship.type) + " is left behind for good",
        lock: state.crew.count + extra < needs ? "Not enough hands to sail her (" + needs + ")" : souls > e.crewMax ? "She has berths for only " + e.crewMax : null });
    }
    // #46 of the build 0.9 pins: swap one of your prize ships for this better capture.
    var olds = fleet(state).filter(function (f) { return f.kind === "prize" && !f.out; });
    if (olds.length) {
      var lockSwap = e.hull <= 0 ? "She's sinking" : null;
      var choices = olds.map(function (f) {
        var short = Math.max(0, e.crewMin - (f.crew || 0));
        var cap0 = PC.crew.holdCapacity(state), over = Math.max(0, PC.crew.slotsUsed(state) - (cap0 - (f.cargo || 0) + (e.cargo || 0)));
        return { id: f.id, name: (f.name ? f.name + " (" + f.cls + ")" : f.cls), crew: f.crew || 0, cargo: f.cargo || 0, short: short, over: over,
          lock: short > spare ? "Not enough hands: she needs " + e.crewMin + ", the " + (f.name || f.cls) + " has " + (f.crew || 0) : null };
      });
      if (!lockSwap && choices.every(function (c) { return c.lock; })) lockSwap = choices[0].lock;
      out.push({ id: "replace", label: "Replace a prize ship", note: "Her prize crew move across to this one, and her cargo joins the hold. Then you let the old one go, or sink her", lock: lockSwap, olds: choices });
    }
    out.push({ id: "release", label: "Let her go", note: "Her crew sail her home" });
    out.push({ id: "scuttle", label: "Sink her", note: "Dread +" + H().SINK_DREAD.after + ". Her crew take to the boats" });
    return out;
  }

  // The fleet cap (§21.9): base +1 support ship; Seasoned I and II +1 each.
  function fleetCap(state) {
    var t = state.captain.tags || [];
    return 1 + (t.indexOf("Seasoned I") >= 0 ? 1 : 0) + (t.indexOf("Seasoned II") >= 0 ? 1 : 0);
  }

  // The Quarter Article (§26.3): which crews may be executed.
  function canExecute(state, e) {
    var q = state.articles ? state.articles.terms.quarter : "quarter_asked";
    if (q === "no_quarter") return { ok: true, legal: true };
    if (q === "quarter_given") return { ok: true, legal: false, why: "Your Articles give quarter: this breaks them" };
    // Quarter Asked: only crews who refused a demanded surrender (§22.7).
    return e.refusedDemand ? { ok: true, legal: true } : { ok: true, legal: false, why: "She didn't refuse a demanded surrender: this breaks your Articles" };
  }

  // Extra recruits (volunteers, freed captives) go to this battle's new
  // ships first, in the order they were taken: a prize ship up to her
  // minimum, a fleet ship up to her full complement; the rest to the
  // flagship's berths (Playtest Pins 0.10, 3-22).
  function placeRecruits(state, game, tier, n) {
    var out = { total: 0, ships: [], flagship: 0 };
    ((game.after && game.after.newShips) || []).forEach(function (id) {
      var f = fleet(state).filter(function (x) { return x.id === id && !x.out; })[0];
      if (!f || n <= 0) return;
      var room = (f.kind === "fleet" ? f.crewMax : f.crewMin) - (f.crew || 0);
      var k = Math.min(n, Math.max(0, room));
      if (!k) return;
      f.crew = (f.crew || 0) + k;
      f.crewTiers = f.crewTiers || {}; f.crewTiers[tier] = (f.crewTiers[tier] || 0) + k;
      n -= k; out.total += k; out.ships.push({ id: id, name: f.name || f.cls, n: k });
    });
    var b = Math.min(n, PC.crew.berths(state));
    if (b > 0) { PC.crew.addHands(state, tier, b); out.total += b; out.flagship = b; }
    return out;
  }

  // Settle one captured ship. ch: { hull, officer?, crew: release|recruit|
  // execute, captives: free|recruit|leave }.
  // "This hunt so far" (4a, build 0.14 PR 6): what the page between two
  // actions adds up. Kept on the hunt, so it's gone when the hunt is.
  function tally(game) { return (game.tally = game.tally || { ships: {}, crew: 0, purse: 0, treasure: 0, goods: 0, dead: 0, hurt: 0 }); }

  function settlePrize(state, game, ch) {
    var cur = currentPrize(state, game);
    if (!cur) throw new Error("No prize to settle.");
    var e = capturedShip(game, cur.id), loot = cur.loot, chips = [];
    var opt = hullOptions(state, game, ch).filter(function (o) { return o.id === ch.hull; })[0];
    if (!opt) throw new Error("Choose what to do with her.");
    if (opt.lock) throw new Error(opt.lock);
    var name = e.name ? "the " + e.name : "the " + e.cls;
    // Her guns first, across to the ship he fought in (1-39).
    var gunsTaken = Math.max(0, Math.min(gunsFor(state, e), Math.floor(ch.guns || 0)));
    if (gunsTaken) { e.guns -= gunsTaken; state.ship.guns += gunsTaken; game.after.guns = (game.after.guns || 0) + gunsTaken; game.after.gunsTo = state.ship.name; PC.state.addLog(state, "Took " + plural(gunsTaken, "gun") + " from " + name + "."); }
    // Her crew (§22.7).
    var crewChoice = ch.crew || "release";
    if (crewChoice === "execute") {
      var ex = canExecute(state, e);
      state.flags.executedCrew = PC.state.stamp(state); // a Fear of Violence & Death trigger (§25.15)
      PC.scenes.applyEffect(state, { dread: H().EXECUTE_DREAD });
      PC.scenes.applyEffect(state, { standing: { faction: "pirates", delta: 1 } });
      chips.push(mchip("dread", "dread", H().EXECUTE_DREAD, "Dread {+n}", "bad"));
      chips.push(mchip("standing", "standing:pirates", 1, "Pirates Standing {+n}", "pirates"));
      if (!ex.legal) { PC.crew.addMorale(state, -20); state.crew.pressure = (state.crew.pressure || 0) + 2; chips.push(Object.assign(mchip("morale", "morale", -20, "Crew morale {+n}"), { why: "for breaking the Articles" })); chips.push(mchip("pressure", "pressure", 2, "Pressure {+n}: you broke the Articles", "bad")); }
      M().say(state, game, "Her crew go over the side. Nobody will report this one.");
    }
    // Her captain (§17.4.8, §17.4.4): a bounty target or a French straggler.
    if (e.wanted && PC.wanted) PC.wanted.settleCaptain(state, e, ch.captain).forEach(function (c) { chips.push(c); });
    else if (PC.bounties) PC.bounties.settleCaptain(state, e, ch.captain).forEach(function (c) { chips.push(c); });
    // Standing and Heat (§28.3, §28.6): no letter, so every prize but a
    // pirate is uncovered. An executed crew costs half the Heat (S31 R6).
    meterChips(state, e, crewChoice === "execute").forEach(function (c) { chips.push(c); });
    // The hull.
    var shipRec = null;
    if (ch.hull === "replace") {
      var sw = replacePrize(state, e, ch.replace, ch.oldFate);
      shipRec = sw.rec;
      // 3-22: the old prize, let go or scuttled, leaves "what you took".
      if (game.after.names) game.after.names = game.after.names.filter(function (n) { return String(n).indexOf(sw.oldName) < 0; });
      chips.push({ icon: "ship", text: "Prize ship: " + (e.name || e.cls) + " in place of the " + sw.oldName + (sw.oldFate === "scuttle" ? " (sunk)" : " (let go)") });
      if (sw.thrown.length) chips.push({ icon: "cond", text: "Over the side, for want of room: " + sw.thrown.map(function (x) { return x.n + " " + (x.what === "provisions" ? "provisions" : x.what); }).join(", "), ink: "bad" });
    } else if (ch.hull === "prize" || ch.hull === "fleet") {
      shipRec = toFleet(state, e, ch.hull, ch.officer);
      chips.push({ icon: "ship", text: (ch.hull === "prize" ? "Prize ship: " : "Fleet ship: ") + (e.name || e.cls) });
      if (shipRec.commission) { M().say(state, game, shipRec.commission); delete shipRec.commission; }
    } else if (ch.hull === "swap") {
      var left = state.ship.name || state.ship.type;
      var over = swapFlagship(state, e, true);
      M().say(state, game, PC.data.shortPrize.leaveYours.replace(/^PLACEHOLDER: /, "").replace(/\[Ship\]/g, "*" + left + "*"));
      chips.push({ icon: "ship", text: "New flagship: " + e.cls + (e.name ? " " + e.name : "") });
      chips.push({ icon: "hull", text: "Left behind: " + left, ink: "bad" });
      if (over.length) chips.push({ icon: "cond", text: "Over the side, for want of room: " + over.map(function (x) { return x.n + " " + x.what; }).join(", "), ink: "bad" });
      PC.state.addLog(state, "Moved aboard the " + e.cls + (e.name ? " " + e.name : "") + " and left the " + left + " behind.");
    } else if (ch.hull === "flagship") {
      shipRec = swapFlagship(state, e);
      // Pin L-3: a second swap in the same battle leaves only the flagship you
      // end with in the summary; the one you moved off becomes a prize ship.
      game.after.chips = game.after.chips.map(function (c) {
        return c && /^New flagship: /.test(c.text || "") ? Object.assign({}, c, { text: c.text.replace(/^New flagship: /, "Prize ship: ") }) : c;
      });
      chips.push({ icon: "ship", text: "New flagship: " + e.cls + (e.name ? " " + e.name : "") });
      PC.state.addLog(state, "Made the " + e.cls + (e.name ? " " + e.name : "") + " your flagship.");
    } else if (ch.hull === "scuttle") {
      PC.scenes.applyEffect(state, { dread: H().SINK_DREAD.after });
      chips.push({ icon: "ship", text: "Sunk: " + (e.name || e.cls) }, mchip("dread", "dread", H().SINK_DREAD.after, "Dread {+n}", "bad"));
      M().say(state, game, L().sinkHer);
    }
    // The ships taken in this battle, in the order they were taken (3-22).
    if (shipRec && (shipRec.kind === "prize" || shipRec.kind === "fleet")) (game.after.newShips = game.after.newShips || []).push(shipRec.id);
    // Her volunteers sign on after the hull is settled, so they can crew her (3-22).
    if (crewChoice === "recruit" && cur.volunteers) {
      var pv = placeRecruits(state, game, cur.volTier, cur.volunteers);
      if (pv.total) {
        chips.push(mchip("officer", "vol:" + cur.volTier, pv.total, "{n} " + cur.volTier + " volunteers sign on", "good", "1 " + cur.volTier + " volunteer signs on"));
        pv.ships.forEach(function (x) { chips.push({ icon: "officer", text: plural(x.n, "hand") + " to the " + x.name }); });
      } else chips.push({ icon: "cond", text: "No berths for her volunteers" });
    }
    // The ship's chest (§22.6): coin, always clean, by the Chest Article.
    var pot = state.articles && state.articles.terms.chest === "captains_chest" ? "purse" : "crew";
    state.money[pot] += loot.chest;
    if (loot.chest) chips.push(mchip("gold", "chest:" + pot, loot.chest, "Ship's chest: {n} gold to " + (pot === "purse" ? "your purse" : "crew gold"), "mid"));
    // Her cargo into the pooled hold: what the player picked (A7), or the
    // densest first when nothing was picked (the sim, §22.7).
    var dirty = !!e.contraband || !PC.letters.legitimate(state, e.flag); // clean if a pirate or covered by your letter (§22.4)
    var taken = ch.cargo ? loadPicked(state, loot, dirty, ch.cargo) : loadCargo(state, loot, dirty);
    // Goods leave the chip list (they were picked on the screen); provisions stay (A10).
    taken.forEach(function (t) { if (t.prov) chips.push(mchip("prov", "prov", t.prov, "+{n} provisions")); });
    var tl = tally(game);
    tl.ships[e.cls] = (tl.ships[e.cls] || 0) + 1; tl[pot] += loot.chest;
    taken.forEach(function (t) { if (!t.prov) tl[t.what === "treasure" ? "treasure" : "goods"] += t.n; });
    game.after.taken = (game.after.taken || []).concat(taken.filter(function (t) { return !t.prov && t.n; }));
    if (loot.item) chips.push(PC.items.chip(PC.items.gain(state, loot.item), "Found aboard"));
    // Captives (§22.7).
    if (loot.captives) {
      var cc = ch.captives || "free";
      if (cc === "free") { state.captives = (state.captives || 0) + loot.captives; chips.push(mchip("dgood", "captives", loot.captives, "{n} captives aboard, to be freed at a free port", null, "1 captive aboard, to be freed at a free port")); }
      else if (cc === "recruit") {
        var pc = placeRecruits(state, game, "Green", loot.captives /* all of them (Playtest Pins 0.12, 2-30) */);
        var k = pc.total;
        state.captives = (state.captives || 0) + (loot.captives - k);
        pc.ships.forEach(function (x) { chips.push({ icon: "officer", text: plural(x.n, "hand") + " to the " + x.name }); });
        // "3 captives freed: 2 join as Green hands, 1 waits for a free port" (3-18).
        var rest = loot.captives - k;
        chips.push({ icon: "morale", text: plural(loot.captives, "captive") + " freed: " + k + (k === 1 ? " joins" : " join") + " as Green " + (k === 1 ? "hand" : "hands") + (rest ? ", " + rest + (rest === 1 ? " waits" : " wait") + " for a free port" : "") });
      } else chips.push({ icon: "cond", text: "The captives stay with her" });
    }
    // Morale for a prize: +5, or +10 at Rich or Superior; at most +10 a
    // season, shared by every hunt and voyage prize in it (S31 R11, B9).
    var pm = seasonPrizeMorale(state);
    var gain = Math.min(loot.level >= 3 ? H().PRIZE_MORALE.big : H().PRIZE_MORALE.small, H().PRIZE_MORALE.cap - pm.n);
    if (gain > 0 && !e.hunter) { pm.n += gain; game.prizeMorale += gain; PC.crew.addMorale(state, gain); chips.push(Object.assign(mchip("morale", "morale", gain, "Crew morale {+n}"), { why: "for the prize" })); }
    game.prizesTaken += 1;
    // 3-22 of the build 0.9 pins: a ship scuttled or let go isn't one you
    // took; she leaves "what you took" and the log says what became of her.
    var kept = ch.hull !== "scuttle" && ch.hull !== "release";
    PC.state.addLog(state, (kept ? "Took " : ch.hull === "scuttle" ? "Plundered and sank " : "Plundered and let go ") + name + " (" + e.flag + " " + e.cls + ").");
    game.after.chips = game.after.chips.concat(chips);
    game.after.battleSeen = true;
    if (kept) game.after.names = (game.after.names || []).concat([name]);
    // What became of her, for the tabs and What You Took (1-37).
    game.after.settled = (game.after.settled || []).concat([{ id: e.id, name: e.name || null, cls: e.cls, flag: e.flag, hull: ch.hull }]);
    taken.forEach(function (t) { if (t.prov) game.after.prov = (game.after.prov || 0) + t.prov; });
    game.after.lastPrize = { name: name, chips: chips };
    game.after.current = null;
    return chips;
  }

  // An executed crew costs half the uncovered Heat, rounded up (S31 R6,
  // B6): "dead men tell tales, or somebody notices them missing." DEFAULT:
  // taking a hunter is halved the same way.
  function execHeat(n) { return Math.ceil(n / 2); }
  var EXEC_NOTE = " (half: an executed crew still leaves talk)";

  // This season's prize morale so far (S31 R11, B9): state.crew.prizeMorale
  // = { stamp, n }, reset when the season changes.
  function seasonPrizeMorale(state) {
    var st = PC.state.stamp(state), pm = state.crew.prizeMorale;
    if (!pm || pm.stamp !== st) pm = state.crew.prizeMorale = { stamp: st, n: 0 };
    return pm;
  }

  function meterChips(state, e, executed) {
    var out = [];
    if (e.hunter) {
      var hf = e.flag === "Avalon" ? "avalon" : e.flag === "Frisia" ? "frisia" : null;
      if (hf) {
        var hh = executed ? execHeat(H().HUNTER_TAKEN_HEAT) : H().HUNTER_TAKEN_HEAT;
        PC.scenes.applyEffect(state, { heat: { faction: hf, delta: hh } });
        out.push(mchip("heat", "heat:" + hf, hh, e.flag + " Heat {+n}" + (executed ? EXEC_NOTE : ""), hf));
      }
    } else {
      // A covered prize (§28.3): the issuer +1 (at most +4 a season) and
      // charges nothing; the other side still charges in full (§31.1).
      var l = PC.letters.letter(state), covered = PC.letters.covers(state, e.flag);
      if (covered) {
        var g1 = PC.letters.coveredPrize(state), isf = PC.letters.issuer(l.issuer);
        if (g1) out.push(mchip("standing", "standing:" + l.faction, g1, isf.factionName + " Standing {+n} (a lawful prize)", l.faction));
      }
      ["Avalon", "Frisia"].forEach(function (fac) {
        if (covered && fac.toLowerCase() === l.faction) return;
        var side = H().SIDES[fac][e.flag];
        if (!side) return;
        var kind = e.role === "War" ? "navy" : "merchant";
        var d = H().UNCOVERED[side + " " + kind], key = fac.toLowerCase();
        PC.scenes.applyEffect(state, { standing: { faction: key, delta: d[1] } });
        out.push(mchip("standing", "standing:" + key, d[1], fac + " Standing {+n}", key));
        {
          var wasB = PC.meters.betrayalActive(state, key), h0 = state.meters.heat[key] || 0;
          PC.scenes.applyEffect(state, { heat: { faction: key, delta: executed ? execHeat(d[0]) : d[0] } });
          var gained = (state.meters.heat[key] || 0) - h0;
          out.push(mchip("heat", "heat:" + key, gained, fac + " Heat {+n}" + (executed ? EXEC_NOTE : ""), key));
          if (!wasB && PC.meters.betrayalActive(state, key)) out.push({ icon: "heat", text: "Betrayal: " + fac + " remembers. Your Heat gains with them are doubled for a year.", ink: "bad" });
        }
      });
    }
    // France and Sicily keep grudge counters (§22.5); Spain feeds France's.
    var g = G().grudge(state);
    if (e.flag === "Sicily") g.Sicily += H().GRUDGE.Sicily.per;
    if (e.flag === "France") g.France += H().GRUDGE.France.per;
    if (e.flag === "Spain") g.France += H().GRUDGE.France.spain;
    return out;
  }

  // ---- The hold, pooled across every ship (§22.7) -------------------------------

  // Load what fits: treasure first (5 to a slot), then precious, fine and
  // bulk goods, then provisions. The rest stays in her hold.
  function loadCargo(state, loot, dirty) {
    var pick = { treasure: loot.treasure, goods: {}, provisions: loot.provisions };
    Object.keys(loot.goods).forEach(function (g) { pick.goods[g] = loot.goods[g]; });
    return loadPicked(state, loot, dirty, pick);
  }

  // Load what the player picked on the prize screen (A7), within what she
  // carries and what fits: treasure, then goods densest first, then
  // provisions. Returns [{ what, n, dirty, left, icon, text }].
  function loadPicked(state, loot, dirty, pick) {
    var out = [];
    var k = dirty ? "dirty" : "clean";
    var want = Math.max(0, Math.min(loot.treasure || 0, Math.floor(pick.treasure || 0)));
    var t = Math.min(want, PC.crew.treasureRoom(state));
    if (t > 0) state.cargo.treasure[k] += t;
    if (loot.treasure) out.push({ what: "treasure", n: t, dirty: dirty, left: loot.treasure - t, icon: "treasure", text: t + " " + (dirty ? "dirty " : "") + "treasure" + (t < loot.treasure ? " (" + (loot.treasure - t) + " left behind)" : "") });
    var goods = Object.keys(loot.goods).sort(function (a, b) { return PC.data.goods[b].base - PC.data.goods[a].base; });
    goods.forEach(function (g) {
      var w = Math.max(0, Math.min(loot.goods[g], Math.floor((pick.goods || {})[g] || 0)));
      var n = Math.min(w, PC.crew.slotsFree(state));
      if (n > 0) PC.crew.addGood(state, g, n, dirty);
      out.push({ what: g, n: n, dirty: dirty, left: loot.goods[g] - n, icon: "treasure", text: n + " " + (dirty ? "dirty " : "") + g + (n < loot.goods[g] ? " (" + (loot.goods[g] - n) + " left behind)" : "") });
    });
    var p = Math.min(loot.provisions || 0, Math.max(0, Math.floor(pick.provisions || 0)), PC.crew.slotsFree(state));
    if (p > 0) { state.provisions += p; if (state.minigame) state.minigame.provTaken = (state.minigame.provTaken || 0) + p; out.push({ what: "provisions", prov: p, n: p, icon: "prov", text: "+" + p + " provisions" }); }
    return out;
  }

  // A captured hull joins as a prize or fleet ship (§21.8). Her minimum
  // crew moves across from the flagship, the greenest hands first (DEFAULT).
  function takeHands(state, n) {
    var moved = {};
    PC.data.economy.TIER_ORDER.forEach(function (t) {
      var k = Math.min(n, state.crew.tiers[t] || 0);
      if (k) { PC.crew.removeHands(state, t, k); moved[t] = k; n -= k; }
    });
    return moved;
  }

  // What the flagship can spare her now; hands who join make up the rest (placeRecruits).
  function spareHands(state, n) { return Math.max(0, Math.min(n, state.crew.count - PC.crew.sailMin(state))); }

  function toFleet(state, e, kind, officerId) {
    var given = spareHands(state, e.crewMin), tiers = takeHands(state, given);
    var rec = { id: e.id, kind: kind, cls: e.cls, name: e.name, flag: e.flag, role: e.role, size: e.size, hull: Math.max(1, e.hull), hullMax: e.hullMax,
      guns: e.guns, gunsMax: e.gunsMax, crew: given, crewMin: e.crewMin, crewMax: e.crewMax, cargo: e.cargo, speed: e.speed,
      handling: e.handling, rating: 3, dirty: !PC.letters.legitimate(state, e.flag), crewTiers: tiers, wounded: 0 };
    var o = null;
    if (kind === "fleet") {
      o = (state.officers || []).filter(function (x) { return x.id === officerId && !x.gone && (x.aboard || "flagship") === "flagship"; })[0]
        || (state.officers || []).filter(function (x) { return !x.gone && (x.aboard || "flagship") === "flagship"; })[0];
      if (!o) throw new Error("Needs an officer to captain her.");
      rec.kind = "prize";
    }
    fleet(state).push(rec);
    // The Commission (§25.11): her papers, +1 rung; the Quartermaster's
    // post opens if he takes her (§25.9).
    if (o) rec.commission = PC.officers.commission(state, rec, o).line;
    return rec;
  }

  // Replace a prize ship with this capture (#46): the old prize's crew move
  // across (topped up from the flagship if she needs more, the extra back to
  // the flagship's berths), her cargo stays in the pooled hold (what no
  // longer fits goes over the side), and the old prize is let go or scuttled.
  function replacePrize(state, e, oldId, oldFate) {
    var old = fleet(state).filter(function (f) { return f.id === oldId && f.kind === "prize"; })[0];
    if (!old) throw new Error("Pick the prize ship she replaces.");
    var tiers = {}, n = 0;
    Object.keys(old.crewTiers || { Green: old.crew }).forEach(function (t) { var k = (old.crewTiers || { Green: old.crew })[t] || 0; if (k) { tiers[t] = k; n += k; } });
    state.fleet = fleet(state).filter(function (f) { return f !== old; });
    if (n < e.crewMin) {
      var more = takeHands(state, spareHands(state, e.crewMin - n));
      Object.keys(more).forEach(function (t) { tiers[t] = (tiers[t] || 0) + more[t]; n += more[t]; });
    }
    var extra = Math.max(0, n - (e.crewMax || n));
    PC.data.economy.TIER_ORDER.slice().reverse().forEach(function (t) {
      if (!extra || !tiers[t]) return;
      var k = Math.min(extra, tiers[t], PC.crew.berths(state));
      if (k) { tiers[t] -= k; n -= k; extra -= k; PC.crew.addHands(state, t, k); }
    });
    var rec = { id: e.id, kind: "prize", cls: e.cls, name: e.name, flag: e.flag, role: e.role, size: e.size, hull: Math.max(1, e.hull), hullMax: e.hullMax,
      guns: e.guns, gunsMax: e.gunsMax, crew: n, crewMin: e.crewMin, crewMax: e.crewMax, cargo: e.cargo, speed: e.speed,
      handling: e.handling, rating: 3, dirty: !PC.letters.legitimate(state, e.flag), crewTiers: tiers, wounded: 0 };
    fleet(state).push(rec);
    var thrown = PC.crew.jettisonOverflow(state);
    PC.state.addLog(state, (oldFate === "scuttle" ? "Sank" : "Let go") + " the prize " + (old.name || old.cls) + " for the " + (e.name || e.cls) + ".");
    return { rec: rec, oldName: old.name || old.cls, oldFate: oldFate === "scuttle" ? "scuttle" : "release", thrown: thrown };
  }

  // Make a captured ship the flagship (0 AP, §22.7). The old flagship
  // becomes a prize ship with her minimum crew aboard.
  // leave: the old flagship is left behind instead (1-49); returns what went over the side.
  function oldFlagship(state, hands) {
    var old = state.ship, oc = H().CLASSES[old.type] || {}, own = JSON.parse(JSON.stringify(old)), min = old.crewMin || 5;
    delete own.cabin;
    // asFlagship: her upgrades and rigging, for when she's the flagship again (1-30).
    return { asFlagship: own, id: "old-" + (state.world.shipSeq = (state.world.shipSeq || 0) + 1), kind: "prize", cls: old.type, name: old.name, flag: "Pirate", role: oc.role || "Raider",
      size: old.size, hull: old.hull, hullMax: old.hullMax, guns: old.guns, gunsMax: old.gunsMax, crew: hands, crewMin: min,
      crewMax: old.crewMax, cargo: old.cargo, speed: old.speed, handling: oc.handling, dirty: !!old.dirty, mine: true, crewTiers: takeHands(state, hands), wounded: 0, upgrades: old.upgrades };
  }
  function swapFlagship(state, e, leave) {
    var old = state.ship, oldRec = null;
    if (!leave) { oldRec = oldFlagship(state, Math.min(old.crewMin || 5, state.crew.count)); fleet(state).push(oldRec); }
    var c = H().CLASSES[e.cls];
    state.ship = {
      name: e.name || e.cls, type: e.cls, hull: Math.max(1, Math.round(e.hull)), hullMax: c.hull, baseHull: c.hull, guns: e.guns, gunsMax: c.guns,
      cargo: c.cargo, size: c.size, crewMin: c.crewMin, crewMax: c.crewMax, speed: c.speed, speedMax: c.speed, handling: c.handling,
      rigging: "sound", upgrades: { hull: 1, rigging: 1, guns: 1 }, dirty: !PC.letters.legitimate(state, e.flag), prizeOf: e.flag,
    };
    if (PC.items) PC.items.moveCabin(state, old); // the displays move with him (§32.6)
    return leave ? PC.crew.jettisonOverflow(state) : oldRec;
  }

  // Any prize or fleet ship can be made the flagship from the Fleet tab,
  // except during a battle (ruled December 27, Playtest Pins 0.13, 1-30). Free.
  // From a prize ship: the old flagship becomes the prize ship, with her
  // minimum crew, and everyone else crosses. From a fleet ship: her captain and
  // he trade places, each crew stays with its own ship, and the old flagship is
  // a fleet ship under the same captain (DEFAULT).
  function canMakeFlagship(state, fid) {
    var g = state.minigame, f = fleet(state).filter(function (x) { return x.id === fid && !x.out && !x.ally; })[0];
    if (!f) return { ok: false, why: "No such ship" };
    if (g && g.kind === "hunt") {
      if (g.script || g.phase === "battle" || g.phase === "hunter") return { ok: false, why: "Not during a battle" };
      if (g.phase === "after" && currentPrize(state, g)) return { ok: false, why: "Settle the prize first" };
    }
    if (state.jail || state.shipless) return { ok: false, why: "Not from here" };
    var keep = state.ship.crewMin || 5, all = state.crew.count + (f.crew || 0), need = keep + PC.crew.minAsFlagship(f.cls, f.crewMin);
    if (all < need) return { ok: false, why: "Not enough hands to crew both (" + need + ")" };
    // Trading places, her own crew stays aboard (evened out if either is short).
    var trade = f.kind === "fleet" && !!f.officer, bring = trade ? Math.max(need - keep, Math.min(f.crew || 0, all - keep)) : all - keep;
    var souls = bring + (state.crew.wounded || 0) + (f.wounded || 0);
    if (souls > f.crewMax) return { ok: false, why: "She has berths for " + f.crewMax + ", and you'd bring " + souls };
    return { ok: true, ship: f, keep: all - bring, trade: trade };
  }
  function makeFlagship(state, fid) {
    var c = canMakeFlagship(state, fid);
    if (!c.ok) throw new Error(c.why);
    var f = c.ship, old = state.ship, rec = oldFlagship(state, 0);
    fleet(state).push(rec); // before she changes places, so the hold is never short
    if (f.wounded) {
      state.crew.wounded = (state.crew.wounded || 0) + f.wounded;
      state.crew.woundedTiers = state.crew.woundedTiers || {}; state.crew.woundedTiers.Green = (state.crew.woundedTiers.Green || 0) + f.wounded; f.wounded = 0;
    }
    var officer = c.trade ? (state.officers || []).filter(function (o) { return o.id === f.officer && !o.gone; })[0] : null, mine = JSON.parse(JSON.stringify(state.crew.tiers));
    promoteFleetShip(state, f);
    if (f.asFlagship) Object.assign(state.ship, f.asFlagship, { name: f.name || f.cls, hull: state.ship.hull, guns: state.ship.guns, dirty: !!f.dirty });
    if (officer) {
      // The old crew stay where they were, as far as the numbers go.
      officer.aboard = rec.id; rec.kind = "fleet"; rec.officer = officer.id;
      var left = c.keep, stay = {};
      PC.data.economy.TIER_ORDER.slice().reverse().forEach(function (t) { var k = Math.min(left, mine[t] || 0); if (k) { PC.crew.removeHands(state, t, k); stay[t] = k; left -= k; } });
      var rest = left ? takeHands(state, left) : {};
      Object.keys(rest).forEach(function (t) { stay[t] = (stay[t] || 0) + rest[t]; });
      rec.crewTiers = stay;
    } else rec.crewTiers = takeHands(state, c.keep);
    rec.crew = c.keep;
    if (PC.items) PC.items.moveCabin(state, old);
    PC.officers.restoreQuartermaster(state);
    PC.state.addLog(state, "Moved your flag to the " + state.ship.type + " " + state.ship.name + ". The " + rec.name + (officer ? " is " + officer.first + "'s now." : " is a prize ship now."));
    return { ship: state.ship, old: rec, captain: officer ? officer.first : null };
  }

  // ---- Ending the hunt -----------------------------------------------------------

  function canContinue(state, game) {
    if (game.phase === "after" && (currentPrize(state, game) || !game.after.repairDone)) return { ok: false, why: "Settle the prize first" };
    if (state.crew.count < PC.crew.sailMin(state)) return { ok: false, why: tooFew(state) };
    if (game.batch && game.batch.next < game.batch.n) return { ok: true, more: true };
    if (state.ap.left < 1) return { ok: false, why: "No actions left this season" };
    if (game.apUsed >= H().MAX_AP) return { ok: false, why: "A hunt is at most three actions" };
    return { ok: true };
  }

  // Done with the battle and its prizes: on to the batch's next roll.
  function carryOn(state, game) {
    if (game.phase !== "after") throw new Error("Not the moment for that.");
    if (!game.after.repairDone) throw new Error("Make your repairs first.");
    if (currentPrize(state, game)) throw new Error("Settle the prize first.");
    if (!game.after.treatDone) treat(state, game);
    // The night with the captive aboard, before anything else (VE-S12).
    if (game.captive) { var cp = game.captive; game.captive = null; PC.voyageEvents.aside(state, "ve_s12", { then: true, cur: { step: "night", place: cp.place, mem: cp.mem } }); return; }
    // A scripted battle (1B) ends here: no more sightings, back to the scene.
    if (game.event) { game.battle = null; game.after = null; game.sighting = null; game.phase = "encounterEnd"; game.over = true; return; } // the event goes on (js/voyage_events.js)
    if (game.script) { game.after = null; game.phase = "scripted"; game.over = true; return; }
    game.battle = null; game.after = null; game.sighting = null;
    reveal(state, game);
  }

  function anotherBatch(state, game) {
    if (game.phase !== "batchEnd") throw new Error("Not the moment for that.");
    newBatch(state, game);
  }

  // Sail home (§22.1): the return is an arrival. Unrolled sightings can be
  // given up to end early.
  function sailHome(state, game) {
    if (["batchEnd", "empty", "scout"].indexOf(game.phase) < 0) throw new Error("Not the moment for that.");
    // Fleet ships' wounded come home with the rest (DEFAULT: they join the
    // flagship's wounded for the arrival).
    fleet(state).forEach(function (f) { if (f.wounded) { state.crew.wounded += f.wounded; state.crew.woundedTiers = state.crew.woundedTiers || {}; state.crew.woundedTiers.Green = (state.crew.woundedTiers.Green || 0) + f.wounded; f.wounded = 0; } });
    // Ocracoke's own line; elsewhere the port's return line (§17.4.9).
    var hn = PC.node.nodeData(game.home);
    M().say(state, game, game.home === "ocracoke" ? L().home : hn.kind === "ocean" ? "You call off the hunt and head back for port." : (hn.lines.arrival || {}).back || L().home);
    game.phase = "home"; game.over = true;
    M().say(state, game, provisionsLine(state, game.provEaten || 0, game.provTaken || 0));
    PC.state.addLog(state, "Back at " + PC.node.nodeData(game.home).name + " from the hunt: " + plural(game.prizesTaken, "prize") + " taken.");
  }

  // "Provisions: X eaten, Y taken, Z left (about N actions at sea)." (P10)
  function provisionsLine(state, eaten, taken) {
    var left = PC.crew.food(state), ap = PC.world.apOfFood(state);
    return "Provisions: " + eaten + " eaten" + (taken != null ? ", " + taken + " taken" : "") + ", " + left + " left (about " + (ap === 1 ? "1 action" : ap + " actions") + " at sea).";
  }

  // The hunt ends: home to the port it left from (an arrival: the popup and
  // the port fee), back on the open sea at an ocean node, or sailing on to
  // another place from the hunting grounds (§4, §22.1).
  function exit(state, game) {
    if (game.script && PC.seaScript) { PC.seaScript.finish(state, game); return null; }
    if (game.phase === "gameover") {
      // Taken at sea: the cells or a marooning (§43.3, Milestone 8 PR 6).
      if (game.gameOver && game.gameOver.how === "captured" && PC.prison) { PC.prison.captureAtSea(state, game); return null; }
      state.gameOver = game.gameOver; if (game.encounter) state.voyage = null; return "node";
    }
    if (game.encounter) { // back to the voyage it interrupted (§44.4)
      state.minigame = null;
      PC.voyageEvents.resume(state, game);
      return null;
    }
    if (game.sailOn) {
      var from = OCEAN_OF[game.waters] || "hatteras";
      state.minigame = null;
      PC.world.sail(state, game.sailOn, { from: from });
      return null; // the voyage has set the screen
    }
    if (PC.node.isOcean(game.home)) {
      state.location.popup = { title: PC.node.nodeData(game.home).title, lines: [], chips: [{ icon: "port", text: "The hunt is over. You're still out on " + PC.node.nodeData(game.home).name + "." }] };
      return "node";
    }
    // The leg back (§44.2): one event slot before the arrival.
    var leg = PC.voyageEvents ? PC.voyageEvents.huntLeg(state, game, "back") : null;
    if (leg && leg.pending) return null; // afterLeg() arrives when it's done
    PC.node.arrive(state, game.home, { fromHunt: true, voyage: leg && leg.lines.length ? { lines: leg.lines, chips: [] } : undefined });
    return "node";
  }
  var OCEAN_OF = { north: "hatteras", south: "bahama" };

  // Sail on from the hunting grounds instead of going home (§22.1): the
  // voyage starts at the waters' ocean node (assumption, flagged).
  function sailOnOptions(state, game) {
    var from = OCEAN_OF[game.waters] || "hatteras";
    return PC.data.world.live.filter(function (id) { return id !== game.home && id !== from; }).map(function (id) {
      // The voyage's own rules, asked before the hunt ends: too few hands, a
      // closed port or too few actions locks the button (Playtest Pins 0.13,
      // 1-50; a refusal after the hunt was over left no screen to draw).
      var c = PC.world.canSail(state, id, { from: from });
      return { id: id, name: PC.world.placeName(id), cost: PC.world.apCost(from, id), ok: c.ok, why: c.ok ? null : c.why };
    });
  }
  function sailOn(state, game, dest) {
    if (["batchEnd", "empty", "scout"].indexOf(game.phase) < 0) throw new Error("Not the moment for that.");
    var o = sailOnOptions(state, game).filter(function (x) { return x.id === dest; })[0];
    if (!o || !o.ok) throw new Error(o ? o.why : "You can't sail there.");
    sailHome(state, game);
    game.sailOn = dest;
  }

  // ---- The view ----------------------------------------------------------------------

  // The lookout's second line: how bold her captain looks (10A-10C).
  function boldLine(state, s) {
    var n = C().boldness(state, null, s), B = PC.data.huntLines.bold;
    return n <= 2 ? B.cautious : n === 3 ? B.steady : B.bold;
  }

  function scoutView(state, game) {
    var g = game.sighting;
    if (!g) return null;
    var cond = game.batch ? game.batch.condition : game.condition || null;
    var me = 0; ["flagship"].concat(fleet(state).filter(function (f) { return f.kind === "fleet"; }).map(function (f) { return f.id; }))
      .forEach(function (id) { me += C().br(C().ship(state, null, id)); });
    var them = g.ships.reduce(function (a, s) { return a + C().br(s); }, 0);
    var ca = C().caBand(me / Math.max(1, them));
    var myGuns = state.ship.guns;
    // The warship warning reads each warship on her own, not a convoy's
    // ships added together (build 0.12 playtest pin 1-30): the worst band
    // against any one warship in sight.
    var warCa = null;
    g.ships.forEach(function (s) { if (s.role === "War" || s.hunter) { var c = C().caBand(me / Math.max(1, C().br(s))); warCa = warCa == null ? c : Math.min(warCa, c); } });
    return {
      // In fog he sees her class and no more: the screen keeps the rest back,
      // and the Quartermaster can't judge her either (§42.4).
      unseen: cond === "Fog", weather: PC.weather.scoutLine(cond, state.ship.type, g.ships.map(function (s) { return s.cls; })),
      hunter: g.hunter, shape: g.shape, ca: ca, caName: C().caName(ca), driver: brDriver(state, g.ships), warCa: warCa,
      ships: g.ships.map(function (s) {
        var lt = G().lootTypes(s), sp = C().speedsIn(state, cond, s);
        return { id: s.id, cls: s.cls, role: s.role, flag: s.flag, name: s.name, escort: !!s.escort,
          guns: s.guns <= 4 ? "a handful" : s.guns <= myGuns ? "about as many as yours" : s.guns <= myGuns * 2 ? "more than yours" : "far more than yours",
          gunsRange: G().range(s.guns), crewRange: G().range(s.crew), hull: G().hullWord(s),
          speed: sp.hers > sp.mine ? "faster than you" : sp.hers === sp.mine ? "your equal" : "slower than you",
          ca: C().caBand(me / Math.max(1, C().br(s))),
          handling: s.handling > (C().ship(state, null, "flagship").handling) ? "nimbler" : s.handling < C().ship(state, null, "flagship").handling ? "clumsier" : "as nimble",
          draft: s.draft, cue: s.cue, boldLine: boldLine(state, s), bounty: s.bounty ? (PC.bounties.notice(state, s.bounty) || {}).name || null : null, wanted: s.wanted ? s.captain : null,
          // The straggler line waits until the notice board has been read (3-19).
          rating: PC.items.has(state, "Key's Spyglass") ? s.rating : null, french: !!s.french && !!(state.bounties && state.bounties.seen > 0), lootTypes: lt, loot: H().LEVELS[s.lootLevel], warship: s.role === "War" || s.hunter,
          legit: legitLine(state, s), legitKind: legitKind(state, s), legitShort: legitShort(state, s) };
      }),
    };
  }

  // P12a: which part of Battle Rating puts her ahead (guns, hull or crew),
  // so the Quartermaster names the real reason. The same sums as br().
  function brDriver(state, ships) {
    var mine = ["flagship"].concat(fleet(state).filter(function (f) { return f.kind === "fleet"; }).map(function (f) { return f.id; }))
      .map(function (id) { return C().ship(state, null, id); });
    function part(list, k) {
      return list.reduce(function (a, s) { return a + (k === "guns" ? C().manned(s) : k === "hull" ? s.hull / (PC.data.hunt.BR_HULL_DIV || 5) : s.crew / 5); }, 0);
    }
    var best = null, gap = 0;
    ["guns", "hull", "crew"].forEach(function (k) {
      var d = part(ships, k) - part(mine, k);
      if (d > gap) { gap = d; best = k; }
    });
    return best;
  }

  // Covered, uncovered under a letter, a pirate, or no letter at all: how
  // the card colors the line (Playtest Pins 0.10, 2-24, 2-25).
  function legitKind(state, s) {
    if (s.flag === "Pirate") return "pirate";
    var l = PC.letters.letter(state);
    if (!l) return "none";
    return PC.letters.covers(state, s.flag) ? "covered" : "uncovered";
  }

  // The scouting card's line on whether she's a lawful prize (§22.4).
  function legitLine(state, s) {
    if (s.flag === "Pirate") return "A pirate: always fair game, and her cargo is clean.";
    var l = PC.letters.letter(state);
    if (l && PC.letters.covers(state, s.flag)) {
      var is = PC.letters.issuer(l.issuer);
      var other = (is.faction === "avalon" && (s.flag === "Frisia" || s.flag === "Ireland")) ? " Frisia doesn't honor your letter: taking her still costs Frisian Standing and Heat." : "";
      return "Your letter covers her: a lawful prize, and her cargo is clean. " + is.factionName + " Standing +1." + other;
    }
    return (l ? "Your letter doesn't cover her" : "You hold no letter") + ": her cargo will be dirty, and " + meterNote(s, state);
  }

  // The same in a few words for the scouting screen (PLACEHOLDER, Claude's):
  // what she is to him, then what taking her means. The whole line is a tap away.
  function legitShort(state, s) {
    if (s.flag === "Pirate") return { lead: "A pirate:", text: "always fair game, and her cargo is clean." };
    var l = PC.letters.letter(state), who = { Avalon: "Avalon", Burgundy: "Avalon, her ally,", Sweden: "Avalon, her ally,", Frisia: "Frisia", Ireland: "Frisia, her ally," }[s.flag];
    if (l && PC.letters.covers(state, s.flag)) return { lead: "Your letter covers her:", text: "a lawful prize, and her cargo is clean." + (PC.letters.issuer(l.issuer).faction === "avalon" && /Frisia/.test(who) ? " Frisia will still hold it against you." : "") };
    var f = s.flag === "Frisia" || s.flag === "Ireland" ? "frisia" : who ? "avalon" : null;
    return { lead: l ? "Your letter doesn't cover her:" : "No letter:", text: "dirty cargo, and " + (who ? who + " will hold it against you." : s.flag === "Sicily" ? "Sicily will send hunters after you." : /France|Spain/.test(s.flag) ? "France will remember it." : "nobody here will mind.") + (f ? betrayalNote(state, f) : "") };
  }

  // A prize against a faction you stand at 40+ with is a betrayal (§28.6):
  // the scouting card says so before you engage.
  function betrayalNote(state, f) {
    if (!state || (state.meters.standing[f] || 0) < 40) return "";
    return " Betrayal: you stand high with " + (f === "avalon" ? "Avalon" : "Frisia") + ", so taking her costs +" + PC.data.meterRules.BETRAYAL_HEAT + " Heat on top, and doubles your Heat gains with them for a year.";
  }
  function meterNote(s, state) {
    // #36 of the build 0.9 pins: an ally's ship names the alliance.
    if (s.flag === "Burgundy" || s.flag === "Sweden") return s.flag + " is Avalon's ally: taking her costs Avalon Standing and Heat." + betrayalNote(state, "avalon");
    if (s.flag === "Ireland") return "Ireland is Frisia's ally: taking her costs Frisian Standing and Heat." + betrayalNote(state, "frisia");
    if (s.flag === "Avalon") return "taking her costs Avalon Standing and Heat." + betrayalNote(state, "avalon");
    if (s.flag === "Frisia") return "taking her costs Frisian Standing and Heat." + betrayalNote(state, "frisia");
    if (s.flag === "France" || s.flag === "Spain") return "France will remember it.";
    if (s.flag === "Sicily") return "Sicily will send hunters after you.";
    return "nobody here will mind.";
  }

  function advice(state, game, sv) {
    if (!sv) return null;
    var A = L().advice;
    if (sv.hunter) return A.hunter;
    if (sv.unseen) return null; // nothing to go on in this murk
    // "She'll tear us apart" only when her Battle Rating is at least double
    // yours (Outgunned or worse); a warship that plainly outguns you gets
    // the milder line (Playtest Pins 0.10, 2-32; §21.3).
    // Build 0.12 pin 1-30: the loud warning only at Overmatched or worse
    // (her BR at least 3× yours), read against the warship alone; at
    // Unfavorable or Outgunned the milder line.
    var war = sv.warCa != null;
    if (war && sv.warCa <= -3) return A.warship;
    if (war && sv.warCa <= -1) return (A.badBy && A.badBy.guns) || A.bad;
    if (sv.ca >= 1) return A.good;
    if (sv.ca === 0) return A.even;
    // P12a: name what puts her ahead.
    return (sv.driver && A.badBy && A.badBy[sv.driver]) || A.bad;
  }

  function view(state, game) {
    var sv = game.sighting && (game.phase === "scout" || game.phase === "hunter") ? scoutView(state, game) : null;
    var cur = game.phase === "after" ? currentPrize(state, game) : null;
    var qm = PC.officers.quartermaster ? PC.officers.quartermaster(state) : null;
    return {
      phase: game.phase, apUsed: game.apUsed, apLeft: state.ap.left, maxAp: H().MAX_AP,
      vote: game.vote || null, lastApproval: game.lastApproval || null,
      batch: game.batch ? { n: game.batch.n, next: game.batch.next } : null,
      condition: game.batch ? game.batch.condition : game.condition || null, outlook: PC.weather.outlook(state, game.waters),
      canReadAhead: canReadAhead(state, game), readAhead: game.readAhead || null,
      readCheck: PC.weather.readCheck(state, game.waters),
      waters: H().WATERS[game.waters].name, scout: sv, advice: advice(state, game, sv), qm: qm ? qm.first || qm.full : null,
      battle: game.battle && game.phase === "battle" ? C().view(state, game) : null,
      after: game.after ? {
        chips: game.after.chips, summary: mergeChips(game.after.chips), battleChips: game.after.battleSeen ? [] : (game.after.battleChips || []),
        taken: mergeTaken(game.after.taken || []), names: game.after.names || [],
        repairDone: game.after.repairDone, hpLost: game.after.hpLost, repairCheck: repairCheck(state),
        prize: cur ? prizeView(state, game, cur) : null, lastPrize: game.after.lastPrize || null, left: game.after.queue.length,
        prizes: prizeList(state, game), settled: (game.after.settled || []).map(function (x) { return settledView(state, game, x); }), guns: game.after.guns || 0, gunsTo: game.after.gunsTo || null, prov: game.after.prov || 0, totals: afterTotals(state, game),
      } : null,
      encounter: !!game.encounter, pirateFirst: !!game.pirateFirst,
      canContinue: canContinue(state, game), prizesTaken: game.prizesTaken, gameOver: game.gameOver || null,
      holdFree: PC.crew.slotsFree(state), holdMax: PC.crew.holdCapacity(state),
    };
  }

  // Cargo taken across every ship, one line a good (A10): 50 + 25 tobacco = 75.
  function mergeTaken(list) {
    var by = {}, out = [];
    list.forEach(function (t) { var key = t.what + (t.dirty ? "|d" : ""); if (!by[key]) { by[key] = { what: t.what, n: 0, dirty: t.dirty }; out.push(by[key]); } by[key].n += t.n; });
    return out.filter(function (t) { return t.n; });
  }

  // Every hull option, with what locks it under each choice for her crew and
  // captives ("release|free", "recruit|free"...), so the screen can answer as
  // he picks. lock: under the choices the screen opens on.
  function prizeHullOptions(state, game, e) {
    var by = {}, order = [];
    ["release", "recruit"].forEach(function (c) { ["free", "recruit"].forEach(function (k) {
      hullOptions(state, game, { crew: c, captives: k }).forEach(function (o) {
        if (!by[o.id]) { by[o.id] = Object.assign({}, o, { locks: {}, hidden: {} }); order.push(o.id); }
        by[o.id].locks[c + "|" + k] = o.lock || null;
        (o.olds || []).forEach(function (x, i) { var y = by[o.id].olds[i]; (y.locks = y.locks || {})[c + "|" + k] = x.lock || null; });
      });
    }); });
    order.sort(function (a, b) { return HULL_ORDER.indexOf(a) - HULL_ORDER.indexOf(b); });
    return order.map(function (id) {
      var o = by[id];
      ["release|free", "release|recruit", "recruit|free", "recruit|recruit"].forEach(function (k) { if (!(k in o.locks)) o.hidden[k] = true; });
      if (o.hidden["release|free"]) o.lock = "Not needed";
      // Keeping her hull adds her hold to the pool before her cargo comes across (A7).
      o.addsHold = id === "prize" || id === "fleet" || id === "flagship" ? e.cargo || 0 : id === "swap" ? (e.cargo || 0) - (state.ship.cargo || 0) : 0;
      if (id === "replace" && o.olds && o.olds[0]) o.addsHold = (e.cargo || 0) - o.olds[0].cargo; // with the first old prize picked
      return o;
    });
  }
  var HULL_ORDER = ["release", "prize", "fleet", "flagship", "swap", "replace", "scuttle"];

  // Every ship taken in this battle, in the order she was taken: the tabs.
  function prizeList(state, game) {
    var a = game.after, done = {}, cur = a.current && a.current.id;
    (a.settled || []).forEach(function (x) { done[x.id] = settledView(state, game, x); });
    return game.battle.captured.map(function (id) { var e = capturedShip(game, id); return e && { id: id, name: e.name, cls: e.cls, flag: e.flag, on: id === cur, done: done[id] ? done[id].word : null }; }).filter(Boolean);
  }
  // What a settled ship is to him now. A later choice can change it: the
  // flagship he moved off is a prize ship, one he replaced is gone.
  function settledView(state, game, x) {
    var f = fleet(state).filter(function (y) { return y.id === x.id && !y.out; })[0], out = { id: x.id, name: x.name, cls: x.cls };
    if (f) { out.word = f.kind === "fleet" ? "fleet ship" : "prize ship"; out.hands = f.crew || 0; out.hold = f.cargo || 0; }
    else if (x.hull === "scuttle") out.word = "sunk";
    else if (x.hull === "release" || x.hull === "prize" || x.hull === "fleet" || x.hull === "replace") out.word = "let go";
    else { out.word = "your flagship"; out.hands = state.crew.count; out.hold = state.ship.cargo || 0; }
    return out;
  }
  // The battle and its prizes added up (1-18, 1-37): one line for each thing
  // that moved, and why where more than one thing moved it.
  function afterTotals(state, game) {
    var b = game.battle, a = game.after, m = { n: 0, why: [], now: state.crew.morale }, rows = [], by = {};
    (a.chips || []).forEach(function (c) {
      if (c.k === "morale") { m.n += c.n; m.why.push((c.n > 0 ? "+" : "−") + Math.abs(c.n) + " " + (c.why || "other")); return; }
      if (!/^(heat|standing|dread|pressure)/.test(c.k || "")) return;
      var label = c.k === "dread" ? "Dread" : c.k === "pressure" ? "Pressure" : c.tpl.split(" {+n}")[0];
      if (!by[c.k]) rows.push(by[c.k] = { k: c.k, label: label, n: 0 });
      by[c.k].n += c.n;
    });
    // Two prizes' "for the prize" read as one reason.
    var pr = (a.chips || []).filter(function (c) { return c.k === "morale" && c.why === "for the prize"; });
    if (pr.length > 1) { m.why = m.why.filter(function (w) { return !/ for the prize$/.test(w); }).concat(["+" + pr.reduce(function (n, c) { return n + c.n; }, 0) + " for the prizes"]); }
    var chest = (a.chips || []).filter(function (c) { return /^chest:/.test(c.k || ""); });
    return { dead: b && b.killed.flagship || 0, hurt: b ? Object.keys(b.woundedTiers).reduce(function (n, k) { return n + b.woundedTiers[k]; }, 0) : 0, morale: m,
      gold: chest.reduce(function (n, c) { return n + c.n; }, 0), pot: chest[0] ? chest[0].k.slice(6) : null, rows: rows.filter(function (r) { return r.n; }),
      // What no line above says: a tag, a wound, who joined, what went over the side.
      other: mergeChips((a.battleChips || []).filter(function (c) { return /^(tag|wound|hull)$/.test(c.icon) || / seasoned a step$/.test(c.text); }).concat(a.chips.filter(function (c) { return !/^(morale|heat|standing|dread|pressure|chest)/.test(c.k || "") && !/^(ship|prov|tag|wound)$/.test(c.icon) && !/^New flagship|^Prize ship/.test(c.text || ""); }))) };
  }
  // Who can be spared, at the top of the page: "18 fit: Siren 10, Fortuna 8".
  function handsView(state, game) {
    var min = PC.crew.sailMin(state), kept = ((game.after || {}).newShips || []).map(function (id) { return fleet(state).filter(function (f) { return f.id === id && !f.out; })[0]; }).filter(Boolean);
    return { fit: state.crew.count + kept.reduce(function (n, f) { return n + (f.crew || 0); }, 0), spare: Math.max(0, state.crew.count - min), ship: state.ship.name || state.ship.type, min: min, kept: kept.map(function (f) { return { name: f.name || f.cls, n: f.crew || 0 }; }) };
  }

  function prizeView(state, game, cur) {
    var e = capturedShip(game, cur.id), l = cur.loot;
    return {
      hands: handsView(state, game), gunRoom: gunsFor(state, e), gunsMax: e.gunsMax, myGuns: state.ship.guns, myGunsMax: state.ship.gunsMax, myShip: state.ship.name || state.ship.type,
      id: e.id, cls: e.cls, name: e.name, flag: e.flag, role: e.role, captain: e.captain, title: e.title, level: H().LEVELS[l.level],
      hull: Math.round(e.hull), hullMax: e.hullMax, guns: e.guns, crew: e.crew, crewMin: e.crewMin, cargo: e.cargo,
      treasure: l.treasure, goods: l.goods, provisions: l.provisions, chest: l.chest, captives: l.captives,
      volunteers: cur.volunteers, volTier: cur.volTier, execute: canExecute(state, e), captainFate: e.wanted && PC.wanted ? PC.wanted.captainOptions(state, e) : PC.bounties ? PC.bounties.captainOptions(state, e) : null, hullOptions: prizeHullOptions(state, game, e),
      dirty: !PC.letters.legitimate(state, e.flag),
      // The Heat she'll cost, worked out on a copy, so it's what he'll get.
      heat: meterChips(JSON.parse(JSON.stringify(state)), e, false).filter(function (c) { return c.icon === "heat" || /Heat/.test(c.text || ""); }),
      // The hold as it stands, for the cargo picker's stacked bar (A7, B42).
      hold: { cap: PC.crew.holdCapacity(state), provisions: state.provisions, goods: PC.crew.goodsUnits(state), treasure: PC.crew.treasureUnits(state), per: PC.data.economy.TREASURE_PER_SLOT },
    };
  }

  // The roll list's "what it did" for a checked roll (N4).
  function rollEffect(state, game, op, outcome) {
    if (op === "repair") return { clean: "a quarter of the damage patched", partial: "a tenth of the damage patched", setback: "nothing to show for it" }[outcome];
    return C().rollEffect(state, game, op, outcome);
  }

  M().register("hunt", { settle: settle, view: view, exit: exit, rollEffect: rollEffect });

  // ---- Developer tools (§37.2) ------------------------------------------------------

  // Spawn a fleet ship with a generated officer-captain (Milestone 5 plan).
  function devFleetShip(state, cls) {
    cls = cls || "Sloop";
    var c = H().CLASSES[cls];
    var id = "dev" + (state.world.shipSeq = (state.world.shipSeq || 0) + 1);
    var o = PC.officers.generate(state, PC.node.here(state), [state.world.seed, "devfleet", id].join("|"), "off_" + id);
    o.aboard = id; o.joined = { year: state.time.year, season: state.time.season };
    state.officers.push(o);
    var crew = Math.max(c.crewMin, Math.round(c.crewMax * 0.6));
    var pool = PC.data.names.SHIPS.pirate, taken = [state.ship.name].concat(fleet(state).map(function (f) { return f.name; }));
    var nm = null;
    for (var i = 0; i < pool.length && (!nm || taken.indexOf(nm) >= 0); i++) nm = pool[(state.world.shipSeq * 7 + i) % pool.length];
    fleet(state).push({ id: id, kind: "fleet", cls: cls, name: nm,
      flag: "Pirate", role: c.role, size: c.size, hull: c.hull, hullMax: c.hull, guns: c.guns, gunsMax: c.guns, crew: crew, crewMin: c.crewMin,
      crewMax: c.crewMax, cargo: c.cargo, speed: c.speed, handling: c.handling, officer: o.id, dirty: false, crewTiers: { Able: crew }, wounded: 0, dev: true });
    return { ship: cls, officer: o.first + " " + (o.last || "") };
  }

  // ---- Voyage events on the hunt's legs (§44.2) ---------------------------------------

  // A hunt leg's events are done. Out: the quiet lines go in the hunt's log
  // and (if the leg waited on a card) the first batch starts. Back: the
  // arrival, with the leg's lines first.
  function afterLeg(state, v) {
    var game = state.minigame;
    if (state.gameOver) { state.minigame = null; PC.summary.end(state); return; }
    if (v.dir === "out") {
      if (!game || game.key !== v.game) return;
      v.lines.forEach(function (l) { M().say(state, game, l); });
      state.current = { screen: "minigame" };
      if (!v.sync) newBatch(state, game);
      return;
    }
    if (v.sync) return; // exit() goes on to the arrival
    PC.node.arrive(state, v.home, { fromHunt: true, voyage: v.lines.length ? { lines: v.lines, chips: [] } : undefined });
    state.current = { screen: "node" };
  }

  // A ship met on a voyage (§44.4, §44.8): the hunt's scouting card and
  // battle, with no batches and no actions; the voyage runs on after.
  // DEFAULT: a pirate engages first when the odds are Even or better for
  // her (§44.4); she plays as a hunter would (no strike, no run before).
  function startEncounter(state, grp, o) {
    var game = {
      kind: "hunt", key: "enc-" + (state.rolls.hunt = (state.rolls.hunt || 0) + 1), waters: o.waters, zone: o.waters,
      apUsed: H().MAX_AP, batch: null, phase: grp.hunter ? "hunter" : "scout", sighting: grp, battle: null, after: null,
      prizesTaken: 0, prizeMorale: 0, captives: 0, force: null, home: o.home, encounter: o.voyage, condition: o.condition,
    };
    M().start(state, game, "node");
    var first = o.first !== undefined ? o.first : PC.meters.attacksFirst(state, grp, M().rand(state, game, "attack-first"));
    if (first === "odds") { game.phase = "hunter"; game.pirateFirst = true; M().say(state, game, L().blackFlag || "She runs up the black flag."); return game; }
    if (first) { game.phase = "hunter"; game.attackFirst = first; M().say(state, game, PC.data.meterRules.lines[first === "navy" ? "navyAttacks" : "pirateAttacks"]); return game; }
    if (!grp.hunter && grp.ships[0].flag === "Pirate") {
      var sv = scoutView(state, game);
      if (sv && sv.ca <= 0 && o.first !== "odds") { game.phase = "hunter"; game.pirateFirst = true; M().say(state, game, "She's a pirate, and she likes her odds. She's coming for you."); return game; }
    }
    M().say(state, game, grp.hunter ? L().hunter : L().sail);
    return game;
  }

  // Does this pirate come for him before he's decided anything (§44.4)?
  function comesFirst(state, grp, condition) {
    if (grp.hunter || grp.ships[0].flag !== "Pirate") return false;
    var sv = scoutView(state, { sighting: grp, condition: condition });
    return !!sv && sv.ca <= 0;
  }

  // A battle an event starts, or ships that gave up to it (o.surrender): a hunt game
  // with no batches; when it's over the event goes on (build 0.17, PR 5).
  function startEvent(state, grp, o) {
    var game = {
      kind: "hunt", key: "enc-" + (state.rolls.hunt = (state.rolls.hunt || 0) + 1), waters: o.waters, zone: o.waters,
      apUsed: H().MAX_AP, batch: null, phase: "battle", sighting: grp, battle: null, after: null,
      prizesTaken: 0, prizeMorale: 0, captives: 0, force: null, home: o.home, encounter: o.voyage, condition: o.condition,
      event: { hold: !!o.hold },
    };
    M().start(state, game, "node");
    C().begin(state, game, grp, "hunter");
    if (o.surrender) C().surrendered(state, game); else C().openEvent(state, game, o);
    checkBattleOver(state, game);
    return game;
  }

  // The flagship founders with a fleet ship in company (§44.7): the fleet
  // ship becomes the flagship and the survivors cross to her. DEFAULT: the
  // cargo was the fleet's and stays, down to what her hold can carry.
  function promoteFleetShip(state, rec) {
    state.fleet = fleet(state).filter(function (f) { return f !== rec; });
    state.ship = asFlagship(rec);
    var t = rec.crewTiers || { Green: rec.crew || 0 };
    Object.keys(t).forEach(function (k) { state.crew.tiers[k] = (state.crew.tiers[k] || 0) + t[k]; state.crew.count += t[k]; });
    (state.officers || []).forEach(function (o) { if (!o.gone && o.aboard === rec.id) o.aboard = "flagship"; });
    PC.crew.jettisonOverflow(state);
    return state.ship;
  }
  // A fleet ship's record as a flagship's.
  function asFlagship(rec) {
    var c = H().CLASSES[rec.cls] || {};
    return {
      name: rec.name || rec.cls, type: rec.cls, hull: Math.max(1, Math.round(rec.hull)), hullMax: rec.hullMax || c.hull, baseHull: c.hull || rec.hullMax,
      guns: rec.guns, gunsMax: rec.gunsMax || c.guns, cargo: rec.cargo != null ? c.cargo : c.cargo, size: rec.size || c.size, crewMin: rec.crewMin || c.crewMin,
      crewMax: rec.crewMax || c.crewMax, speed: rec.speed || c.speed, speedMax: c.speed || rec.speed, handling: rec.handling != null ? rec.handling : c.handling,
      rigging: "sound", upgrades: rec.upgrades || { hull: 1, rigging: 1, guns: 1 }, dirty: !!rec.dirty, prizeOf: rec.flag,
    };
  }

  PC.hunt = {
    lookAt: lookAt, gunsFor: gunsFor,
    _mergeChips: mergeChips, _advice: advice, scoutView: scoutView, // for the tests
    seasonPrizeMorale: seasonPrizeMorale,
    prizeLadder: prizeLadder,
    canHunt: canHunt, start: start, battle: battle, next: next, engage: engage, meetHunter: meetHunter, standDown: standDown, vote: vote, voteReact: voteReact, VOTE_REACT: VOTE_REACT,
    takeHands: takeHands, doRepair: doRepair, settlePrize: settlePrize, carryOn: carryOn, anotherBatch: anotherBatch, sailHome: sailHome, sailOnOptions: sailOnOptions, sailOn: sailOn,
    canReadAhead: canReadAhead, readAhead: readAhead, stormCheck: stormCheck, repairShares: repairShares,
    hullOptions: hullOptions, fleetCap: fleetCap, devFleetShip: devFleetShip, checkBattleOver: checkBattleOver,
    loadCargo: loadCargo, loadPicked: loadPicked, currentPrize: currentPrize, mergeChips: mergeChips,
    afterLeg: afterLeg, provisionsLine: provisionsLine, startEncounter: startEncounter, startEvent: startEvent, comesFirst: comesFirst, promoteFleetShip: promoteFleetShip, asFlagship: asFlagship, canMakeFlagship: canMakeFlagship, makeFlagship: makeFlagship,
  };
})();
