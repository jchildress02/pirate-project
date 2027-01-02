/* Pirate Chronicle — sea battles (§21.3-§21.16), with the Milestone 5
 * planning rulings: Shaken (stacking Resolve penalties) and boarding losses
 * by Crew Advantage.
 *
 * A battle lives in state.minigame.battle while a hunt is in play. The
 * player's flagship is state.ship and state.crew; fleet and prize ships are
 * in state.fleet; enemy ships are in battle.enemies. The battle moves step
 * by step: each player choice may roll one captain check (through
 * PC.minigames.roll, so rerolls work), and the engine then runs on until the
 * next choice. Ship and crew rolls (the Exchange, crew clashes, strike
 * rolls, background exchanges) are plain seeded 2d6 + edge.
 * Range (build 0.14, PR 3A; Sea Combat Rulings, December 29): b.range is
 * "far" or "close", between the flagship and her target. The captain picks
 * the range he wants and rolls; her captain wants one by his boldness
 * (boldness()). Every number is in content/hunt.js (RANGE and the rest).
 * No screen code here: js/ui_hunt.js draws view().
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});
  function H() { return PC.data.hunt; }
  function L() { return PC.data.huntLines; }
  function M() { return PC.minigames; }
  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }

  // ---- Small pieces ---------------------------------------------------------

  function rawRoll(state, game, what, edge) {
    var e = clamp(Math.round(edge), PC.checks.RULES.EDGE_MIN, PC.checks.RULES.EDGE_MAX);
    var dice = PC.rng.roll2d6(M().key(state, game, what));
    var total = dice[0] + dice[1] + e;
    return { outcome: PC.checks.readTotal(total), dice: dice, edge: e, total: total };
  }
  // The player's own raw rolls (the Exchange, a clash) get the same
  // color-coded result box as checked rolls (G4 of the M5 playtest).
  function markRoll(game, type, r) {
    game.rollSeq = (game.rollSeq || 0) + 1;
    game.lastRoll = { type: type, outcome: r.outcome, roll: { dice: r.dice, edge: r.edge, total: r.total }, logAt: game.log.length, seq: game.rollSeq, chips: [], op: type === "The Exchange" ? "exchange" : "clash" };
    M().noteRoll(game, { seq: game.rollSeq, label: type, outcome: r.outcome, op: game.lastRoll.op, mine: true });
  }
  // A roll the player doesn't make (a strike roll, a fleet ship's fight):
  // listed with its outcome and what it did (N4).
  function noteRaw(game, label, r, effect) { return M().noteRoll(game, { label: label, outcome: r.outcome, effect: effect }); }
  function chance(state, game, what, p) { return M().rand(state, game, what)() < p; }
  // Probabilistic rounding (§21.11): 4% of 12 men is 0 or 1, averaging right.
  function prnd(state, game, x) { var f = Math.floor(x); return f + (chance(state, game, "prnd", x - f) ? 1 : 0); }
  // Bug Log B6: the same line twice in a row (the clash and the strike roll
  // both reporting her colors coming down) is said once.
  function say(state, game, line) {
    if (line && game.log.length && game.log[game.log.length - 1] === PC.text.render(line, state)) return;
    M().say(state, game, line);
  }
  function fill(line, map) { return String(line).replace(/\{(\w+)\}/g, function (m, k) { return map[k] != null ? map[k] : m; }); }

  function caBand(ratio) {
    var B = H().CA_BANDS;
    for (var i = 0; i < B.length; i++) if (ratio >= B[i][0]) return B[i][1];
    return -4;
  }
  function caName(b) { return H().CA_NAMES[String(b)]; }

  function dreadBonus(state) { return PC.meters.dreadBonus(state); }

  // A fear deed in battle (§28.8): Dread +2 and pirate Standing +1, noted in
  // the battle log.
  function fearDeed(state, game, why) {
    var chips = PC.meters.fearDeed(state, null);
    if (chips.length) say(state, game, chips.map(function (c) { return c.text; }).join(" · ") + " (" + why + ").");
  }

  // ---- The player's ships ---------------------------------------------------

  function cls(id) { return H().CLASSES[id]; }
  function fleet(state) { return (state.fleet = state.fleet || []); }
  function fleetShip(state, id) { return fleet(state).filter(function (f) { return f.id === id; })[0] || null; }

  function onFlagship(state, type) {
    return (state.officers || []).some(function (o) { return !o.gone && (o.aboard || "flagship") === "flagship" && o.type === type; });
  }
  function gunQuality(state) { var g = (state.ship.upgrades || {}).guns || 1; return g >= 5 ? 2 : g >= 3 ? 1 : 0; }

  // Gunnery (§21.4): gun quality, a Gunner aboard, crew drill; clamp 0-4.
  // Gunner's Eye adds +1 on the first Exchange only (in exchange()).
  function playerGunnery(state) {
    var g = gunQuality(state) + (onFlagship(state, "Gunner") ? 1 : 0) + (PC.crew.drilled(state) ? 1 : 0) - (state.flags.dampPowder || 0);
    return clamp(g, 0, 4);
  }
  function hasTag(state, t) { return (state.captain.tags || []).indexOf(t) >= 0; }
  // Prize Taker's rung (3-24): 0 none, 1 Prize Taker ... 4 Terror of the Seas.
  function prizeRung(state) {
    var n = 0;
    (H().PRIZE_LADDER || []).forEach(function (r, i) { if (hasTag(state, r.tag)) n = Math.max(n, i + 1); });
    return n;
  }
  // The No Quarter tag (§26.8): no effect on war fleets and pirate hunters.
  function noQuarterOn(state, b) {
    return hasTag(state, "No Quarter") && !fightingEnemies(b).some(function (e) { return e.hunter || e.role === "War"; });
  }

  function flagshipHandling(state) {
    var c = cls(state.ship.type) || {};
    var h = state.ship.handling != null ? state.ship.handling : c.handling || 0;
    return h + (((state.ship.upgrades || {}).rigging || 1) >= 5 ? 1 : 0);
  }

  // A plain view of any ship in the battle, by id. The flagship reads the
  // live state; everything else is its own record.
  // Weather (§42.4): in a Calm every ship's Speed counts as 1, except ships
  // with sweeps (Cutter, Sloop, Royal Sloop, Schooner).
  function calmed(b, s) {
    if (!b || b.condition !== "Calm" || !s) return s;
    if (PC.weather && PC.weather.hasSweeps(s.cls)) return s;
    s.speed = Math.min(s.speed, 1);
    return s;
  }
  function ship(state, b, id) { return calmed(b, shipRaw(state, b, id)); }
  // Before a battle: both sides' Speed in this weather, for the scouting
  // screen (a calm slows every ship without sweeps).
  function speedsIn(state, cond, s) {
    var b = { condition: cond, speedLoss: {}, startCrew: {}, enemies: [] };
    return { mine: fleetSpeed(state, b), hers: calmed(b, Object.assign({}, s)).speed };
  }
  function shipRaw(state, b, id) {
    if (id === "flagship") {
      var sh = state.ship, c = cls(sh.type) || {};
      return {
        id: "flagship", mine: true, flagship: true, cls: sh.type, name: sh.name, role: c.role || "Raider", size: sh.size || c.size || 1,
        hull: sh.hull, hullMax: sh.hullMax, guns: sh.guns, gunsMax: sh.gunsMax, crew: state.crew.count, crewMin: sh.crewMin, crewMax: sh.crewMax,
        speed: Math.max(0, sh.speed - ((b && b.speedLoss && b.speedLoss.flagship) || 0)), handling: flagshipHandling(state),
        gunnery: playerGunnery(state), startCrew: b ? b.startCrew.flagship : state.crew.count,
      };
    }
    var f = fleetShip(state, id);
    if (f) {
      return Object.assign({}, f, { mine: true, speed: Math.max(0, f.speed - ((b && b.speedLoss && b.speedLoss[id]) || 0)),
        gunnery: 0, startCrew: b ? b.startCrew[id] : f.crew });
    }
    var e = b && b.enemies.filter(function (x) { return x.id === id; })[0];
    if (!e) return null;
    return Object.assign({}, e, { speed: Math.max(0, e.speed - ((b.speedLoss && b.speedLoss[id]) || 0)) });
  }

  function enemyRec(b, id) { return b.enemies.filter(function (x) { return x.id === id; })[0] || null; }

  function manned(s) { return Math.min(s.guns, Math.floor(s.crew / 2)); }
  function br(s) { return manned(s) + s.hull / (H().BR_HULL_DIV || 5) + s.crew / 5; }
  function hullLost(s) { return 1 - s.hull / s.hullMax; }
  function crewLost(s) { return s.startCrew ? 1 - s.crew / s.startCrew : 0; }

  // Fleet Speed: the slowest of the flagship, fleet ships and prize ships
  // (§21.8, §21.10).
  function fleetSpeed(state, b) {
    var sp = ship(state, b, "flagship").speed;
    fleet(state).forEach(function (f) { if (!f.out && !f.ally) sp = Math.min(sp, ship(state, b, f.id).speed); }); // a scripted ally (S3) never slows you
    return sp;
  }

  // ---- Mutating ships ------------------------------------------------------

  // Crew losses on the flagship fall across the tiers in proportion, 50/50
  // killed or wounded (§21.11). Returns { killed, wounded }.
  function hurtFlagship(state, game, b, n) {
    var c = state.crew, out = { killed: 0, wounded: 0 };
    n = Math.min(n, c.count);
    for (var i = 0; i < n; i++) {
      var r = M().rand(state, game, "casualty")();
      var x = r * c.count, tier = "Green";
      var order = PC.data.economy.TIER_ORDER;
      for (var t = 0; t < order.length; t++) { x -= c.tiers[order[t]] || 0; if (x < 0) { tier = order[t]; break; } }
      if (!c.tiers[tier]) tier = order.filter(function (k) { return c.tiers[k]; })[0];
      if (!tier) break;
      PC.crew.removeHands(state, tier, 1);
      if (M().rand(state, game, "wound")() < 0.5) { c.wounded = (c.wounded || 0) + 1; out.wounded++; b.woundedTiers[tier] = (b.woundedTiers[tier] || 0) + 1; }
      else out.killed++;
    }
    b.killed.flagship = (b.killed.flagship || 0) + out.killed;
    return out;
  }

  function loseCrew(state, game, b, id, n) {
    n = Math.max(0, Math.round(n));
    if (!n) return;
    if (id === "flagship") return hurtFlagship(state, game, b, n);
    var f = fleetShip(state, id) || enemyRec(b, id);
    var k = Math.min(n, f.crew);
    f.crew -= k;
    var w = 0;
    for (var i = 0; i < k; i++) if (chance(state, game, "wound", 0.5)) w++;
    f.wounded = (f.wounded || 0) + w;
    b.killed[id] = (b.killed[id] || 0) + (k - w);
  }

  function setHull(state, b, id, hp) {
    if (id === "flagship") state.ship.hull = Math.max(0, hp);
    else (fleetShip(state, id) || enemyRec(b, id)).hull = Math.max(0, hp);
  }
  function loseGuns(state, b, id, n) {
    // Guns level 2 or better: half as many guns lost, rounded down (build 0.12 pin 1-12).
    if (id === "flagship" && ((state.ship.upgrades || {}).guns || 1) >= 2) n = Math.floor(n / 2);
    if (id === "flagship") state.ship.guns = Math.max(0, state.ship.guns - n);
    else { var s = fleetShip(state, id) || enemyRec(b, id); s.guns = Math.max(0, s.guns - n); }
  }

  // One hit (§21.11; the shots' jobs ruled December 29). heavy: true/false.
  // shot: round, chain, grape, rigging, rudder. attacker and target are ids.
  // range: "far" or "close"; left out (a scripted broadside) the hull takes
  // it whole and the weather doesn't throw it wide.
  // Who fired on whom, and what it did: a line a shot, shown when more than two
  // ships are fighting (Playtest Pins 0.15, 2-24). at: the log line it goes with.
  function shotNote(state, game, b, attId, tgtId, shot, did) {
    var a = ship(state, b, attId), t = ship(state, b, tgtId), list = (game.shots = game.shots || []);
    if (!a || !t) return;
    var who = function (s, id, you) { return id === "flagship" ? you : s.name || s.cls; };
    list.push({ at: game.log.length, from: who(a, attId, "You"), to: who(t, tgtId, "you"), mine: !!a.mine, onMine: !!t.mine, shot: shot, hull: did ? did.hull : 0, guns: did ? did.guns : 0, crew: did ? did.crew : 0, missed: !did });
    if (list.length > 24) list.splice(0, list.length - 24);
  }
  function hit(state, game, b, attId, tgtId, heavy, shot, range) {
    var a = ship(state, b, attId), t = ship(state, b, tgtId), R = H().RANGE;
    if (!a || !t || a.guns <= 0) return 0;
    // Fog or a storm at Far: an even chance to go wide. A heavy hit lands as
    // a light one, and a light one misses.
    if (range === "far" && R.WIDE_IN.indexOf(b.condition) >= 0 && chance(state, game, "wide", R.WIDE)) {
      b.wide = b.wide || {}; b.wide[attId] = true;
      if (!heavy) { shotNote(state, game, b, attId, tgtId, shot, null); return 0; }
      heavy = false;
    }
    b.fired = true;
    // A Storm halves every gun hit and its crew losses, both ways (§42.4;
    // R2, ruled December 4; D4: the Rearguard appendix's scope).
    var storm = b.condition === "Storm" ? (H().STORM_DMG || 0.5) : 1;
    var guns = manned(a);
    var dmg = (heavy ? H().HEAVY : H().LIGHT) * guns * (H().SHOT_MULT[shot] || 1) * storm * (range ? R.HULL[range] : 1);
    var was = { hull: t.hull, guns: t.guns, crew: t.crew };
    setHull(state, b, tgtId, t.hull - dmg);
    var cl = heavy ? H().CREW_HIT.heavy : H().CREW_HIT.light;
    var want = t.crew * cl;
    if (shot === "grape") {
      want = guns * (heavy ? H().GRAPE_BY_GUNS.heavy : H().GRAPE_BY_GUNS.light);
      // Each grapeshot hit's casualties spread around the figure, ×0.5 to ×1.5
      // (§21.11; Playtest Pins 0.10, 3-14; default).
      var sp = H().GRAPE_SPREAD; want *= sp[0] + (sp[1] - sp[0]) * M().rand(state, game, "grapespread")();
    }
    var lost = prnd(state, game, want * storm);
    if (shot === "grape") lost = Math.max(1, lost);
    loseCrew(state, game, b, tgtId, Math.min(lost, Math.max(1, Math.floor(t.crew * H().HIT_CAP.crew))));
    // Only round shot silences guns: more of them from afar with a good Gunnery.
    if (shot === "round") {
      var g = guns * (heavy ? H().ROUND_GUNS.heavy : H().ROUND_GUNS.light) * storm;
      if (heavy && range === "far") g += clamp(a.gunnery || 0, 0, 4) * storm;
      loseGuns(state, b, tgtId, Math.min(prnd(state, game, g), Math.max(1, Math.floor(t.guns * H().HIT_CAP.guns))));
    }
    if (shot === "chain" || shot === "rigging") {
      if (heavy) b.speedLoss[tgtId] = (b.speedLoss[tgtId] || 0) + 1;
      else { b.chained = b.chained || {}; b.chained[tgtId] = true; } // +1 on the attacker's next Position
    }
    if (heavy) {
      if (shot === "rudder") b.rudder[tgtId] = true;
      if (tgtId === "flagship") { breakPorcelain(state); b.heavyHitsTaken = (b.heavyHitsTaken || 0) + 1; } // cards read it (S3 appendix: your brother)
      else { var e = enemyRec(b, tgtId); if (e) e.heavyHits = (e.heavyHits || 0) + 1; }
    }
    var is = ship(state, b, tgtId);
    shotNote(state, game, b, attId, tgtId, shot, { hull: Math.round(was.hull) - Math.round(is.hull), guns: was.guns - is.guns, crew: was.crew - is.crew });
    if (logging()) {
      runNote("Hit · " + runName(a) + " → " + runName(t) + " · " + (heavy ? "heavy " : "light ") + shot + (range ? " · " + range : "") + " · " + guns + " guns · hull −" + Math.round(was.hull - is.hull) + ", guns −" + (was.guns - is.guns) + ", crew −" + (was.crew - is.crew));
    }
    return dmg;
  }

  // The run log (L-4, Playtest Pins 0.14): what every shot rolled and did.
  function logging() { return !!(PC.runlog && PC.runlog.on); }
  function runNote(text) { if (logging()) PC.runlog.note(text); }
  function runName(s) { return s.name || s.cls; }

  // Ming porcelain: 10% of the units break on each heavy hit (§21.11).
  function breakPorcelain(state) {
    var g = state.cargo.goods["Ming porcelain"];
    if (!g) return;
    ["clean", "dirty"].forEach(function (k) { g[k] = Math.max(0, g[k] - Math.ceil(g[k] * H().PORCELAIN_BREAK)); });
  }

  // ---- Combat Advantage ------------------------------------------------------

  function supportersOf(b, side, targetId) {
    // My supporters back a duel by my ship id; enemy supporters back a duel
    // by their ship id.
    var map = side === "mine" ? b.support : b.enemySupport;
    return Object.keys(map).filter(function (k) { return map[k] === targetId; });
  }

  // Pairing CA for my ship myId against enemy enId, supporters counted at
  // 25% of their BR (§21.9).
  function pairCA(state, b, myId, enId) {
    var me = br(ship(state, b, myId)), them = br(ship(state, b, enId));
    supportersOf(b, "mine", myId).forEach(function (s) { var x = ship(state, b, s); if (x && !x.out) me += H().SUPPORT.brShare * br(x); });
    supportersOf(b, "enemy", enId).forEach(function (s) { var x = ship(state, b, s); if (x && !x.out) them += H().SUPPORT.brShare * br(x); });
    return caBand(me / Math.max(1, them));
  }

  function fightingEnemies(b) { return b.enemies.filter(function (e) { return !e.out; }); }
  function myFighters(state) { return ["flagship"].concat(fleet(state).filter(function (f) { return f.kind === "fleet" && !f.out; }).map(function (f) { return f.id; })); }

  // Whole-fleet CA (§21.3): every fighting ship's BR, prize ships excluded.
  function fleetCA(state, b) {
    var me = 0, them = 0;
    myFighters(state).forEach(function (id) { me += br(ship(state, b, id)); });
    fightingEnemies(b).forEach(function (e) { them += br(ship(state, b, e.id)); });
    return caBand(me / Math.max(1, them));
  }

  // The Exchange compares manned guns, not Battle Rating (ruled December 29).
  // Her consorts count at a quarter; a fleet ship of his fires for herself.
  function gunsBand(state, b, myId, enId) {
    var me = manned(ship(state, b, myId)), them = manned(ship(state, b, enId));
    supportersOf(b, "enemy", enId).forEach(function (s) { var x = ship(state, b, s); if (x && !x.out) them += H().SUPPORT.brShare * manned(x); });
    return caBand(me / Math.max(1, them));
  }

  function crewAdvantage(state, b, myId, enId) {
    var them = ship(state, b, enId);
    return caBand(ship(state, b, myId).crew / Math.max(1, them.crew));
  }

  // Perks for my flagship's duel from a ship told to fight with him (§21.9):
  // Raider +1 Position, War +1 Exchange; each capped at +2. She doesn't board
  // with him: her hands stay at her own guns (the author, December 29).
  function perk(state, b, kind) {
    var n = 0;
    supportersOf(b, "mine", "flagship").forEach(function (id) {
      var s = ship(state, b, id); if (!s || s.out) return;
      var role = s.perk || s.role;
      if (kind === "position" && role === "Raider") n++;
      if (kind === "exchange" && role === "War") n++;
    });
    return Math.min(H().SUPPORT.perkCap, n);
  }
  function enemyPerk(state, b, kind, enId) {
    var n = 0;
    supportersOf(b, "enemy", enId).forEach(function (id) {
      var s = ship(state, b, id); if (!s || s.out) return;
      if (kind === "position" && s.role === "Raider") n++;
      if (kind === "exchange" && s.role === "War") n++;
      if (kind === "board") n++;
    });
    return Math.min(H().SUPPORT.perkCap, n);
  }

  // ---- Resolve and strike rolls ---------------------------------------------

  function effResolve(e) { return e.resolve - (e.shaken || 0) - (e.leaderless ? H().LEADERLESS : 0); }

  function shake(e, n) { e.shaken = Math.min(H().SHAKEN_CAP, (e.shaken || 0) + (n || 1)); }

  // Half her crew lost: one more Shaken step, once (planning ruling).
  function checkHalfCrew(state, b, e) {
    var s = ship(state, b, e.id);
    if (!e.halfShaken && crewLost(s) >= 0.5) { e.halfShaken = true; shake(e, 1); }
  }

  // A strike roll: 2d6 + Dread bonus + edge − effective Resolve. Clean
  // strikes; a partial shakes her (planning ruling).
  function strikeRoll(state, game, b, e, edge, why) {
    // No Quarter: -1 on her strike rolls during the battle (§26.8).
    var r = rawRoll(state, game, "strike", dreadBonus(state) + edge - effResolve(e) - (noQuarterOn(state, b) ? 1 : 0));
    b.lastStrike = { ship: e.id, outcome: r.outcome, why: why, dice: r.dice, edge: r.edge };
    noteRaw(game, (why === "consort" ? "Strike roll, " : "Strike roll, ") + (e.name || e.cls), r,
      { clean: "she strikes her colors", partial: "she wavers but fights on (Shaken)", setback: "she fights on" }[r.outcome]);
    if (r.outcome === "clean") { if (e.named && !e.yielded) namedBark(state, game, b, "crewStrike"); knockOut(state, game, b, e, "struck"); return true; }
    if (r.outcome === "partial") { shake(e, 1); say(state, game, L().wavers); }
    return false;
  }

  // An enemy leaves the fight: struck, captured (crew broken, knocked out),
  // sunk or escaped. Triggers the convoy and flagship strike rolls (§21.13).
  // #31: the win banner shows with this step's result, one for every ship
  // that strikes or is taken (Playtest Pins 0.14, 1-33). `at` is the log line
  // it stands in for; who, when there was more than one ship to beat.
  function winBanner(game, b, e, how) {
    game.winBanner = { at: Math.max(0, game.log.length - 1), how: how, who: b.enemies.length > 1 ? e.name || e.cls : null };
    (game.winBanners = game.winBanners || []).push(game.winBanner);
  }
  function knockOut(state, game, b, e, how, quiet) {
    if (e.out) return;
    e.out = how;
    if (!quiet && (how === "struck" || how === "captured")) say(state, game, how === "struck" ? L().struck : L().crewBroken);
    if (how === "struck" || how === "captured") winBanner(game, b, e, how);
    if (how === "sunk") say(state, game, L().knockedOut.sunk);
    if (how === "sunk" && e.named && PC.wanted) { var kb = PC.wanted.bark(state, e, "killed"); if (kb) say(state, game, kb); }
    var taken = how === "struck" || how === "captured" || how === "sunk";
    if (!taken) return;
    var others = fightingEnemies(b);
    if (!others.length) return;
    repair(state, b);
    // A convoy has no flagship: any ship struck or taken, the others roll.
    // An escort counts as the escorted pair's flagship (DEFAULT).
    var trigger = e.shape === "convoy" || e.escort || e.flagship;
    if (!trigger) return;
    others.forEach(function (o) {
      if (o.out) return;
      var myId = pairOf(b, o.id);
      var edge = myId ? pairCA(state, b, myId, o.id) : fleetCA(state, b);
      strikeRoll(state, game, b, o, edge, "consort");
    });
  }

  function pairOf(b, enId) { return Object.keys(b.pairs).filter(function (k) { return b.pairs[k] === enId; })[0] || null; }

  // ---- Fate checks (§21.9) ----------------------------------------------------

  function fateCheck(state, game, b, id) {
    var s = ship(state, b, id);
    if (!s || s.out) return null;
    var lost = hullLost(s);
    if (lost >= 1) return id === "flagship" ? "sunk" : finishEnemyOrMine(state, game, b, id, "sunk");
    var from = id === "flagship" ? H().FLAGSHIP_FATE_FROM : 0.5;
    if (lost < from) return null;
    var p = lost >= 0.75 ? 0.5 : 0.25;
    if (!chance(state, game, "fate", p)) return null;
    if (id === "flagship") return "out";
    var cap = b.fleetOrder === "sink" ? H().SINK_THEM_CAPTURE : H().TAKE_PRIZES_CAPTURE;
    var how = chance(state, game, "fateHow", cap) ? "captured" : "sunk";
    if (s.mine) how = chance(state, game, "fateHow", 0.8) ? "captured" : "sunk"; // DEFAULT: the enemy takes her
    return finishEnemyOrMine(state, game, b, id, how);
  }

  function finishEnemyOrMine(state, game, b, id, how) {
    var e = enemyRec(b, id);
    if (e) { if (how === "captured") say(state, game, L().knockedOut.captured); knockOut(state, game, b, e, how); return how; }
    var f = fleetShip(state, id);
    if (f) {
      f.out = how === "sunk" ? "sunk" : "taken";
      say(state, game, "Your " + f.cls + (f.name ? " " + f.name : "") + (how === "sunk" ? " goes down." : " strikes her colors."));
      fleetLost(state, game, b, f, how);
      // Her officer-captain is lost with her (DEFAULT: the imprisonment chat).
      (state.officers || []).forEach(function (o) { if (o.aboard === id) { o.gone = true; o.goneWhy = how === "sunk" ? "lost with her ship" : "captured"; } });
      delete b.pairs[id]; delete b.support[id];
      repair(state, b); // whoever she was fighting turns on the flagship
      return how;
    }
    return null;
  }

  // A fleet ship lost stops the battle for a page of its own (Playtest Pins 0.15,
  // 2-29), and the save remembers who was taken, where and when, for the
  // rescue still to be written (pinned: the rumor comes with it).
  function fleetLost(state, game, b, f, how) {
    var F = PC.data.fleetLost, off = (state.officers || []).filter(function (o) { return o.aboard === f.id && !o.gone; })[0], sunk = how === "sunk";
    var foe = lead(b) || b.enemies[0] || {}, name = f.name || f.cls, man = off ? (off.first + " " + (off.last || "")).trim() : null;
    var put = function (t) { return t.replace(/^PLACEHOLDER: /, "").replace(/\[Ship\]/g, "*" + name + "*").replace(/\[Officer\]/g, man || ""); };
    var text = put(sunk ? F.sunk : F.taken) + (off ? "\n\n" + put(sunk ? F.officerLost : F.officerTaken) : ""), chips = [{ icon: "ship", text: (sunk ? "Sunk: the " : "Taken: the ") + name, ink: "bad" }];
    if (off) chips.push({ icon: "officer", text: (sunk ? "Lost: " : "Captured: ") + man, ink: "bad" });
    PC.state.addLog(state, "The " + name + (sunk ? " was sunk" : " was taken") + (off ? ", and " + man + (sunk ? " was lost with her" : " with her") : "") + ".");
    runNote("Fleet ship lost · " + name + " · " + how + (man ? " · " + man : ""));
    if (!sunk && state.world) (state.world.fleetTaken = state.world.fleetTaken || []).push({ ship: name, cls: f.cls, officer: off ? off.id : null, by: foe.flag || null, year: state.time.year, season: state.time.season });
    if (!state.location) return;
    var p = state.location.popup, title = (sunk ? F.sunkTitle : F.takenTitle).replace("[Ship]", name);
    if (p && p.lost) { p.title = F.manyTitle; p.text += "\n\n" + text; p.chips = p.chips.concat(chips); }
    else state.location.popup = { title: title, text: text, chips: chips, lost: true };
  }

  // The 25% crew line (§21.11), checked at the end of every beat.
  function crewLines(state, game, b) {
    fightingEnemies(b).forEach(function (e) {
      if (e.crew < H().CREW_LINE * e.startCrew) knockOut(state, game, b, e, "captured");
    });
    fleet(state).forEach(function (f) {
      if (f.kind === "fleet" && !f.out && !f.ally && f.crew < H().CREW_LINE * (b.startCrew[f.id] || f.crew)) finishEnemyOrMine(state, game, b, f.id, "captured");
    });
  }

  // A disarmed enemy rolls to strike at once, and at every Decision (§21.13).
  function disarmedChecks(state, game, b) {
    fightingEnemies(b).forEach(function (e) {
      if (e.guns > 0 || e.disarmedRolled) return;
      e.disarmedRolled = true;
      say(state, game, L().disarmed);
      var myId = pairOf(b, e.id);
      strikeRoll(state, game, b, e, myId ? pairCA(state, b, myId, e.id) : fleetCA(state, b), "disarmed");
    });
  }

  // ---- Starting a battle ------------------------------------------------------

  // grp: a sighting group from PC.huntGen. mode: "engage" (the player chose
  // to), "hunter" (she engaged the player).
  function begin(state, game, grp, mode) {
    var enemies = grp.ships.map(function (s) { return Object.assign({}, s, { shaken: 0, out: null, startCrew: s.crew, startHull: s.hull, startGuns: s.guns }); });
    if (grp.shape === "escort") enemies.forEach(function (e) { e.flagship = !!e.escort; });
    var b = {
      mode: mode, shape: grp.shape, round: 0, enemies: enemies, pairs: {}, support: {}, enemySupport: {},
      speedLoss: {}, rudder: {}, killed: {}, woundedTiers: {}, startCrew: { flagship: state.crew.count },
      startHull: { flagship: state.ship.hull }, firstExchange: true, fleetOrder: "take", range: "far", orders: {},
      dueled: false, posBonus: 0, step: null, over: null, captured: [], log0: game.log.length,
      // The weather (§42.4): the batch's condition, or the voyage's.
      condition: (game.batch && game.batch.condition) || game.condition || "Fair",
    };
    if (b.condition === "Fog") b.range = "close"; // met in fog, she's already close
    fleet(state).forEach(function (f) { b.startCrew[f.id] = f.crew; b.startHull[f.id] = f.hull; });
    b.startCA = fleetCA(state, b); // what running costs is settled by the odds as the battle began
    game.battle = b; game.winBanner = null; game.winBanners = [];
    // Pirates fly a black flag, and the battle opens saying so (P6).
    if (enemies[0] && enemies[0].flag === "Pirate" && PC.minigames) PC.minigames.say(state, game, (PC.data.huntLines.blackFlag || "She runs up the black flag."));
    // A Named opponent's hail (the boarding-dialogue slots, §3).
    if (PC.wanted && enemies[0] && enemies[0].named) { var hb = PC.wanted.bark(state, enemies[0], "hail"); if (hb) PC.minigames.say(state, game, hb); }
    // Default pairings: the flagship takes the escort or the first ship.
    var first = enemies.filter(function (e) { return e.escort; })[0] || enemies[0];
    autoPair(state, b, first.id);
    if (mode === "hunter") { b.step = "hunterChoice"; return b; }
    b.step = "setup";
    if (enemies.length === 1 && !fleet(state).some(function (f) { return f.kind === "fleet" && !f.out; })) enemyFleePre(state, game);
    return b;
  }

  // A battle an event starts (build 0.17, PR 5): already upon each other, with no
  // setup and no chance for her to run. o.range, o.shaken (steps), o.first (she gets a
  // broadside in), o.board: a boarding and nothing else, and throwing him back ends it.
  function openEvent(state, game, o) {
    var b = game.battle;
    b.event = true;
    if (o.range) b.range = o.range;
    if (o.shaken) b.enemies.forEach(function (e) { shake(e, o.shaken); });
    if (o.board) { b.boardOnly = true; b.range = "close"; b.round = 1; b.board = newBoard(state, b, true); toStrikeFirst(state, game); return; }
    if (o.first) { hitShown(state, game, b, lead(b).id, "flagship", false, "round", b.range); afterBeat(state, game); if (b.over) return; }
    startRound(state, game);
  }
  // Ships that gave up without a fight, to be settled like any prize.
  function surrendered(state, game) {
    var b = game.battle;
    b.event = true; b.fired = false; b.gaveUp = true;
    b.enemies.forEach(function (e) { e.out = "struck"; });
    endBattle(state, game);
  }
  // Thrown back from a boarding that was all the fight there was.
  function standOff(state, game) {
    var b = game.battle;
    b.board = null; b.over = "repelled"; b.step = "over";
    fightingEnemies(b).forEach(function (e) { e.out = "left"; });
  }

  // Who fights whom, from the flagship's target and each fleet ship's order
  // (ruled December 29): "with" fights beside him, "take" fights one enemy
  // alone, "cut" holds her fire and cuts off whoever runs. An enemy nobody is
  // fighting backs the duel against the flagship.
  function autoPair(state, b, target) {
    b.pairs = {}; b.support = {}; b.enemySupport = {}; b.orders = b.orders || {};
    var foes = fightingEnemies(b).map(function (e) { return e.id; });
    if (!foes.length) return;
    if (foes.indexOf(target) < 0) target = foes[0];
    b.pairs.flagship = target;
    var left = foes.filter(function (id) { return id !== target; });
    myFighters(state).filter(function (id) { return id !== "flagship"; }).forEach(function (id) {
      var o = b.orders[id];
      // No order yet: she takes an enemy of her own if there's one to spare.
      if (!o) o = b.orders[id] = left.length ? { kind: "take", foe: left[0] } : { kind: "with" };
      if (o.kind === "take" && left.indexOf(o.foe) < 0) {
        // Her enemy is beaten, or he's taken her for himself.
        if (left.length) o.foe = left[0]; else { o.kind = "with"; delete o.foe; }
      }
      if (o.kind === "take") { b.pairs[id] = o.foe; left = left.filter(function (x) { return x !== o.foe; }); }
      else if (o.kind === "with") b.support[id] = "flagship";
    });
    left.forEach(function (id) {
      if (supportersOf(b, "enemy", target).length < H().SUPPORT.maxSupporters) b.enemySupport[id] = target;
    });
  }
  function repair(state, b) { var e = lead(b); if (e && !e.out) autoPair(state, b, e.id); }

  // What a fleet ship can be told, and what she's doing now.
  function orderChoices(state, b, id) {
    var foes = fightingEnemies(b), t = lead(b), o = (b.orders || {})[id] || {}, f = fleetShip(state, id);
    if (!f || f.ally || f.out || !t) return null;
    var list = [{ kind: "with" }];
    foes.forEach(function (e) { if (e.id !== t.id) list.push({ kind: "take", foe: e.id, name: e.name || e.cls }); });
    list.push({ kind: "cut" });
    return { id: id, kind: o.kind, foe: o.foe || null, target: t.name || t.cls, choices: list, changed: !!b.round && o.round === b.round, before: !b.round };
  }
  // Give one: freely before the battle, once a round in it.
  function order(state, game, id, kind, foe) {
    var b = game.battle, c = orderChoices(state, b, id);
    if (!c) throw new Error("She doesn't take your orders.");
    if (c.changed) throw new Error("One new order a round.");
    if (kind === "take" && !foe) foe = (c.choices.filter(function (x) { return x.kind === "take"; })[0] || {}).foe;
    if (!c.choices.some(function (x) { return x.kind === kind && (kind !== "take" || x.foe === foe); })) throw new Error("She can't do that now.");
    b.orders[id] = { kind: kind, round: b.round || undefined };
    if (kind === "take") b.orders[id].foe = foe;
    autoPair(state, b, b.pairs.flagship);
  }

  function setTarget(state, game, enId) {
    var b = game.battle;
    if (!enemyRec(b, enId) || enemyRec(b, enId).out) throw new Error("She's out of the fight.");
    if (enId !== b.pairs.flagship && b.round) b.range = "far"; // a new target starts Far again (ruled December 29)
    autoPair(state, b, enId);
  }
  function lead(b) { return enemyRec(b, b.pairs.flagship); }

  // The show of force (3-28): automatic once Prize Taker is earned, rolled
  // before a merchant's strike roll and shown in the roll list.
  function autoShow(state, game, e) {
    if (prizeRung(state) < 1) return 0;
    var r = PC.checks.resolve(state, { type: "Intimidate", dr: clamp(effResolve(e), 0, 8) }, M().key(state, game, "show"), { conditions: [] });
    var bonus = r.outcome === "clean" || (r.outcome === "partial" && prizeRung(state) >= 2) ? 1 : 0;
    M().noteRoll(game, { label: "A show of force", outcome: r.outcome, dice: r.dice, edge: r.assessment.edge, effect: bonus ? "+1 on the strike roll" : "no harm done" });
    return bonus;
  }

  function isMerchant(e) { return e.role === "Trade" && !e.hunter && !e.escort && e.flag !== "Pirate"; }

  // Only merchants give up before the fighting turns (ruled December 29):
  // one roll, the first time the captain gets Close to her, after her volley.
  // It takes everything the old roll at the outset did: Dread, the show of
  // force, No Quarter's +1 and Prize Taker's top two rungs. Returns true if
  // she struck.
  // sight: a Dreaded captain's roll the moment she sees him (Dread 70 and up;
  // PR 5), with Dread and the odds alone. If she holds, she rolls again Close.
  function merchantRoll(state, game, sight) {
    var b = game.battle, e = lead(b);
    if (!e || e.out || !isMerchant(e)) return false;
    if (sight ? e.sightRolled : b.range !== "close" || e.closeRolled) return false;
    if (sight) e.sightRolled = true; else e.closeRolled = true;
    var edge = dreadBonus(state) + fleetCA(state, b) - effResolve(e);
    if (!sight) edge += H().RANGE.MERCHANT_STRIKE + autoShow(state, game, e) + (prizeRung(state) >= 3 ? 1 : 0) + (noQuarterOn(state, b) ? 1 : 0);
    var r = rawRoll(state, game, sight ? "strikeSight" : "strikeClose", edge);
    // Terror of the Seas: a trade ship strikes on a partial as well (3-24).
    if (r.outcome === "partial" && prizeRung(state) >= 4) r.outcome = "clean";
    b.lastStrike = { ship: e.id, outcome: r.outcome, why: sight ? "sight" : "close", dice: r.dice, edge: r.edge };
    noteRaw(game, sight ? "She knows your flag" : "You're on top of her", r, { clean: "she strikes her colors", partial: "she wavers but fights on (Shaken)", setback: "she fights on" }[r.outcome]);
    if (r.outcome === "partial") { shake(e, 1); say(state, game, L().wavers); }
    if (r.outcome !== "clean") return false;
    say(state, game, sight ? L().struckSight : L().struckClose);
    // A clean surrender from an armed ship is a fear deed (§28.8).
    if (ship(state, b, e.id).guns > 0) fearDeed(state, game, "she struck without a fight");
    knockOut(state, game, b, e, "struck", true);
    return true;
  }

  // Before the battle, she decides whether to run (§21.10). Hunters, war
  // fleets and an escorting warship never do.
  function enemyFleePre(state, game) {
    var b = game.battle;
    var foes = fightingEnemies(b);
    // Dreaded: a merchant with no escort may give up on sight. Not in fog.
    if (b.mode === "engage" && (state.meters || {}).dread >= H().RANGE.SIGHT_DREAD && b.condition !== "Fog" && !foes.some(function (e) { return !isMerchant(e); }) && merchantRoll(state, game, true)) {
      if (!fightingEnemies(b).length) return endBattle(state, game);
      autoPair(state, b, fightingEnemies(b)[0].id); foes = fightingEnemies(b);
    }
    if (foes.some(function (e) { return e.hunter || e.escort || e.neverRuns || e.noFleePre || e.warFleet; })) return startRound(state, game);
    if (b.condition === "Fog") return startRound(state, game); // a ship met in fog gets no pre-battle flee roll (§42.4)
    // Warships stand and fight (Playtest Pins 0.10, 2-33; D3): a navy or
    // privateer warship runs before the battle only when she's plainly
    // outclassed (your whole fleet at Strongly favorable or better).
    if (foes.every(function (e) { return e.role === "War"; }) && fleetCA(state, b) < H().WAR_STAND.fleePreMinCA) { say(state, game, L().stays); return startRound(state, game); }
    var theirSpeed = Math.min.apply(null, foes.map(function (e) { return ship(state, b, e.id).speed; }));
    var p = fleeChance(theirSpeed - fleetSpeed(state, b), fleetCA(state, b));
    if (!chance(state, game, "fleePre", p)) { say(state, game, L().stays); return startRound(state, game); }
    say(state, game, L().runs);
    b.chase = { mode: "chase", then: "round", pre: true };
    b.step = "chase";
  }

  function fleeChance(diff, ca) {
    var p = H().FLEE_TABLE[String(clamp(diff, -2, 2))];
    return p + (H().FLEE_CA_BONUS[String(ca)] || 0);
  }

  // ---- Rounds -------------------------------------------------------------------

  function startRound(state, game) {
    var b = game.battle;
    if (!fightingEnemies(b).length) return endBattle(state, game);
    if (!lead(b) || lead(b).out) { if (pickNextTarget(state, game)) return; }
    b.round += 1;
    b.pos = null; b.exMod = 0; b.closeBonus = 0; b.runBonus = 0; b.wide = null;
    b.step = "position";
    // A battle that opens Close (fog, a clean chase): a merchant may give up now.
    if (merchantRoll(state, game)) afterEnemyOut(state, game);
  }

  // The flagship's target is gone: the player picks the next (§21.9).
  function pickNextTarget(state, game) {
    var b = game.battle, foes = fightingEnemies(b);
    if (!foes.length) { endBattle(state, game); return true; }
    // One more: he turns on her himself, so it's clear who he's facing now
    // (Playtest Pins 0.14, 1-30). The scripted battles run on.
    if (foes.length === 1 && b.script) { setTarget(state, game, foes[0].id); return false; }
    b.step = "retarget";
    return true;
  }

  // ---- Weather in battle (§42.4) -------------------------------------------
  // Each returns parts for the player's roll; a Navigator at level 4 spares
  // his side Rough's and Fog's penalties and takes Storm's one smaller.
  function nav4(state) { return PC.weather && PC.weather.navigatorL4(state); }
  function weatherParts(state, b, kind) {
    var c = b.condition, out = [];
    if (!c || c === "Fair" || c === "Calm") return out;
    var me = ship(state, b, "flagship"), en = ship(state, b, b.pairs.flagship);
    if (!en) return out;
    if (c === "Rough") {
      if (kind === "exchange" && me.size !== en.size) {
        if (me.size < en.size && !nav4(state)) out.push({ label: "Rough seas (the smaller ship)", value: -1 });
        if (en.size < me.size) out.push({ label: "Rough seas (she's smaller)", value: 1 });
      }
      if (kind === "grapple" && !nav4(state)) out.push({ label: "Rough seas", value: -1 });
      if (kind === "repel") out.push({ label: "Rough seas (she boards)", value: 1 });
    }
    if (c === "Fog") {
      if (kind === "position" && me.speed !== en.speed) {
        if (me.speed > en.speed) out.push({ label: "Fog (you're faster)", value: 1 });
        else if (!nav4(state)) out.push({ label: "Fog (she's faster)", value: -1 });
      }
      if (kind === "flee") out.push({ label: "Fog (breaking off)", value: 1 });
    }
    if (c === "Storm") {
      // A Storm halves every gun hit instead (R2; D4, in hit()); the old
      // Exchange modifier and its Navigator exception are gone. Firearms
      // stay -1, the Navigator's level 4 taking it at 0.
      if (kind === "grapple" && !nav4(state)) out.push({ label: "Storm", value: -1 });
      if (kind === "repel") out.push({ label: "Storm (she boards)", value: 1 });
      if (kind === "firearms") out.push({ label: "Storm (firearms)", value: nav4(state) ? 0 : -1 });
    }
    return out.filter(function (x) { return x.value; });
  }

  // How bold her captain is, 1 to 5 (hidden): whether he closes and boards.
  // Resolve is when he gives up (ruled December 29). Worked out from what she
  // is, so an old save's ships have one too. b may be null (the lookout).
  function boldness(state, b, e) {
    var B = H().BOLD, s = b ? ship(state, b, e.id) : e, me = ship(state, b, "flagship");
    var n = e.bold != null ? e.bold : e.hunter ? B.hunter : e.flag === "Pirate" ? B.pirate : B[e.role] || 3;
    n += B.flag[e.flag] || 0;
    (e.captainTraits || []).forEach(function (t) { n += B.trait[t] || 0; });
    if (caBand(s.crew / Math.max(1, me.crew)) >= 1 || hullLost(me) >= B.hurtAt) n += 1;
    if (s.startGuns && s.guns < s.startGuns * 0.5) n -= 1;
    if (s.startGuns && s.guns < s.startGuns * 0.25) n -= 1;
    return clamp(n, 1, 5);
  }
  function herRange(state, game, b, e) {
    if (b.rudder[e.id]) return b.range; // her rudder's shot away: she can't change it
    return chance(state, game, "herRange", H().BOLD.wantsClose[boldness(state, b, e)]) ? "close" : "far";
  }

  // Beat 1: Position (Maneuver). The captain picks his range, then rolls
  // against her captain's rating: Speed counts at Far, Handling at Close.
  // want: opening the range from Close is its own, easier roll (1-50).
  function positionCheck(state, b, want) {
    var me = ship(state, b, "flagship"), en = ship(state, b, b.pairs.flagship);
    var far = b.range !== "close";
    var extra = [far ? { label: "Speed", value: clamp(me.speed - en.speed, -2, 2) } : { label: "Handling", value: clamp(me.handling - en.handling, -2, 2) }];
    if (onFlagship(state, "Navigator")) extra.push({ label: "Navigator", value: 1 });
    var pk = perk(state, b, "position") - enemyPerk(state, b, "position", en.id);
    if (pk) extra.push({ label: "Support", value: pk });
    if (b.posBonus) extra.push({ label: b.posBonus > 0 ? "Caught on your terms" : "They caught you", value: b.posBonus });
    if (b.chained && b.chained[en.id]) extra.push({ label: "Chain in her rigging", value: 1 });
    if (b.chained && b.chained.flagship) extra.push({ label: "Chain in your rigging", value: -1 });
    if (!far && want === "far") {
      var R = H().RANGE;
      extra.push({ label: "Opening the range", value: R.OPEN });
      extra.push({ label: "Pulling away", value: Math.min(R.OPEN_TRY_CAP, (b.openTries || 0) * R.OPEN_TRY) });
    }
    if (b.script && b.script.posMod) extra.push({ label: b.script.posModLabel || "Pressure", value: b.script.posMod }); // the frigates (S4)
    extra = extra.concat(weatherParts(state, b, "position"));
    return { type: "Maneuver", dr: clamp(en.rating, 0, 8), extra: extra.filter(function (x) { return x.value; }) };
  }

  // want: "close" or "far", the range he's after.
  function doPosition(state, game, want) {
    var b = game.battle;
    if (b.step !== "position") throw new Error("Not the moment for that.");
    if (want !== "close" && want !== "far") throw new Error("Pick your range.");
    b.want = want;
    return M().roll(state, game, positionCheck(state, b, want), "position", {}, ["Battle"]);
  }

  function settlePosition(state, game, p) {
    var b = game.battle, e = lead(b), was = b.range, want = b.want || "far", P = Object.assign({}, L().position, (b.script && b.script.posLines) || {});
    var hers = herRange(state, game, b, e), agreed = hers === want;
    b.posBonus = 0; b.chained = {}; delete b.rudder[e.id];
    b.pos = p.outcome;
    // Nobody fires while the range changes: the roll is worth something to
    // what he means to do there instead (ruled December 30, 1-28).
    b.exMod = H().RANGE.POS[want][p.outcome] || 0;
    b.closeBonus = p.outcome === "clean" && want === "close" ? H().RANGE.CLOSE_BOARD : 0;
    b.runBonus = p.outcome === "clean" && want === "far" ? H().RANGE.OPEN_RUN : 0;
    b.range = p.outcome === "setback" ? hers : want;
    b.openTries = want === "far" && was === "close" && b.range === "close" ? (b.openTries || 0) + 1 : 0;
    b.lastWant = want; b.lastRange = { from: was, to: b.range };
    if (want === "close" && was === "far") {
      say(state, game, b.range === "far" ? P.slips : p.outcome === "clean" ? P.closeClean : P.closeIn);
    } else if (want === "far" && was === "far") {
      if (b.range === "far") say(state, game, p.outcome === "setback" ? P.shaken : (p.outcome === "partial" && P.keepPartial) || P.keep);
      else say(state, game, P.caught);
    } else if (want === "close") say(state, game, b.range === "far" ? P.slipsClose : p.outcome === "setback" ? P.shaken : P.stay);
    else say(state, game, b.range === "far" ? (p.outcome === "setback" ? P.shaken : P.open) : P.caught);
    b.agreed = agreed;
    M().setRollEffect(game, rangeEffect(b, want, p.outcome));
    afterBeat(state, game);
    if (b.over || b.step === "retarget" || lead(b).out) { if (!b.over && b.step !== "retarget") afterEnemyOut(state, game); return; }
    if (merchantRoll(state, game)) return afterEnemyOut(state, game);
    b.step = "exchange";
  }
  function rangeEffect(b, want, outcome) {
    var n = H().RANGE.POS[want][outcome] || 0;
    return (b.range === want ? "your range" : "her range") + (n ? ", " + (n > 0 ? "+" : "−") + Math.abs(n) + " to this shot" : "") +
      (b.closeBonus ? ", +" + b.closeBonus + " to board" : b.runBonus ? ", +" + b.runBonus + " to run" : "");
  }

  // Beat 2: the Exchange. Each side picks a shot; the player rolls.
  // Gunnery and manned guns, at both ranges (ruled December 29).
  function exchangeEdge(state, b) {
    var me = ship(state, b, "flagship"), en = ship(state, b, b.pairs.flagship);
    var g = me.gunnery + (b.firstExchange && hasTag(state, "Gunner's Eye") ? 1 : 0);
    var parts = [
      { label: "Your Gunnery", value: clamp(g, 0, 4) }, { label: "Her Gunnery", value: -en.gunnery },
      { label: "Guns", value: gunsBand(state, b, "flagship", en.id) },
      { label: "Position", value: b.exMod || 0 },
      { label: "Support", value: perk(state, b, "exchange") - enemyPerk(state, b, "exchange", en.id) },
    ].concat(weatherParts(state, b, "exchange")).filter(function (x) { return x.value; });
    var edge = parts.reduce(function (a, x) { return a + x.value; }, 0);
    return { parts: parts, edge: clamp(edge, -4, 6) };
  }

  // A ship's numbers before and after a hit (P14).
  function sideSnap(state, b, id) {
    var s = ship(state, b, id);
    return { hull: s.hull, guns: s.guns, crew: s.crew, speed: s.speed };
  }
  // "Her hull −4 · 1 gun lost · 1 man down · Speed −1" as one chip. Her
  // losses read good for you; your own read bad.
  function exchangeChips(a, z, who, ink) {
    var parts = [];
    var dh = Math.round(z.hull - a.hull), dg = z.guns - a.guns, dc = z.crew - a.crew, ds = z.speed - a.speed;
    if (dh) parts.push(who + " hull " + (dh > 0 ? "+" : "−") + Math.abs(dh));
    if (dg) parts.push(Math.abs(dg) + " gun" + (Math.abs(dg) === 1 ? "" : "s") + " lost");
    if (dc) parts.push(Math.abs(dc) + (Math.abs(dc) === 1 ? " man" : " men") + " down");
    if (ds) parts.push("Speed " + (ds > 0 ? "+" : "−") + Math.abs(ds));
    if (!parts.length) return [];
    return [{ icon: "hull", text: parts.join(" · "), ink: ink }];
  }

  // A hit outside the Exchange (a grapple's parting volley, repelling
  // boarders), with what it did as chips under its line (Playtest Pins 0.13, 3-3).
  function hitShown(state, game, b, attId, tgtId, heavy, shot, range) {
    var mine = tgtId === "flagship", before = sideSnap(state, b, tgtId);
    hit(state, game, b, attId, tgtId, heavy, shot, range || "close");
    var c = exchangeChips(before, sideSnap(state, b, tgtId), mine ? "Your" : "Her", mine ? "bad" : "good");
    if (c.length) (game.lineChips = game.lineChips || []).push({ at: game.log.length - 1, chips: c });
  }

  // Her shot: grape only at Close, where warships, hunters and pirates
  // mostly load it (ruled December 29).
  function enemyShot(state, game, b, e) {
    var S = H().SHOT_WEIGHTS, kind = e.flag === "Pirate" ? "Pirate" : e.hunter ? "War" : S[e.role] ? e.role : "War";
    var w = Object.assign({}, e.willBoard && b.range === "close" && kind !== "Pirate" && kind !== "War" ? S.boarding : S[kind]);
    if (b.range !== "close") delete w.grape;
    return PC.huntGen.weighted(M().rand(state, game, "enshot"), w);
  }

  // Why a shot or a boarding can't be made from here, or null.
  function rangeLock(b, what) { return (what === "grape" || what === "board") && b.range !== "close" ? L().tooFar : null; }

  function doExchange(state, game, shot) {
    var b = game.battle;
    if (b.step !== "exchange") throw new Error("Not the moment for that.");
    if ((shot === "rigging" || shot === "rudder") && !hasTag(state, "Gunner's Eye")) throw new Error("Only a Gunner's Eye can call a shot.");
    if (rangeLock(b, shot)) throw new Error("She's too far away for that.");
    var en = lead(b), rg = b.range;
    b.wide = null;
    var theirs = enemyShot(state, game, b, en);
    var ed = exchangeEdge(state, b);
    var r = rawRoll(state, game, "exchange", ed.edge);
    runNote("Exchange · round " + b.round + " · " + rg + " · " + shot + " against " + theirs + " · " + PC.checks.tier(r.edge) + " (edge " + r.edge + ", clean " + Math.round(100 * PC.checks.odds(r.edge).clean) + "%, setback " + Math.round(100 * (1 - PC.checks.odds(r.edge).partialOrBetter)) + "%) · " + r.dice.join("+") + " = " + r.total + " → " + r.outcome);
    b.firstExchange = false;
    b.lastExchange = { outcome: r.outcome, dice: r.dice, edge: r.edge, mine: shot, theirs: theirs };
    markRoll(game, "The Exchange", r);
    M().setRollEffect(game, { clean: "your heavy hit lands", partial: "light hits both ways", setback: "her heavy hit lands" }[r.outcome]);
    say(state, game, L().exchange[r.outcome] + " (" + L().theirShot[theirs] + ")");
    var before = { me: sideSnap(state, b, "flagship"), her: sideSnap(state, b, en.id) };
    if (r.outcome === "clean") { hit(state, game, b, "flagship", en.id, true, shot, rg); shotNote(state, game, b, en.id, "flagship", theirs, null); }
    else {
      // A fleet ship fighting beside him can draw her fire.
      var at = "flagship", near = supportersOf(b, "mine", "flagship").filter(function (id) { var f = fleetShip(state, id); return f && !f.out && !f.ally; });
      if (near.length && chance(state, game, "drawsfire", H().ORDERS.drawsFire)) at = near[0];
      if (r.outcome === "partial") hit(state, game, b, "flagship", en.id, false, shot, rg);
      else shotNote(state, game, b, "flagship", en.id, shot, null);
      hit(state, game, b, en.id, at, r.outcome === "setback", theirs, rg);
      if (at !== "flagship") say(state, game, fill(L().drawsFire, { ship: shipSaid(fleetShip(state, at)).replace(/^(The|Your) /, function (m) { return m.toLowerCase(); }) }));
    }
    // Only these two: another ship's shot going wide is hers to answer for (2-24).
    var wy = b.wide && b.wide.flagship, wh = b.wide && b.wide[en.id];
    if (wy || wh) say(state, game, wy && wh ? L().wide.both : wy ? L().wide.yours : L().wide.hers);
    fleetActs(state, game);
    // P14: what the Exchange did, both sides, as chips under the result.
    if (game.lastRoll) game.lastRoll.chips = exchangeChips(before.her, sideSnap(state, b, en.id), "Her", "good")
      .concat(exchangeChips(before.me, sideSnap(state, b, "flagship"), "Your", "bad"));
    afterBeat(state, game);
    if (!b.over && b.step !== "retarget") b.step = "decision";
  }

  // After every beat: fate checks, the crew line, disarmed ships. Ends the
  // battle when one side is done.
  function afterBeat(state, game) {
    var b = game.battle;
    if (b.over) return;
    b.enemies.forEach(function (e) { if (!e.out) { fateCheck(state, game, b, e.id); checkHalfCrew(state, b, e); } });
    fleet(state).forEach(function (f) { if (f.kind === "fleet" && !f.out && !f.ally) fateCheck(state, game, b, f.id); });
    var mine = fateCheck(state, game, b, "flagship");
    if (mine === "sunk") return flagshipLost(state, game, "sunk");
    // In the setpiece the crew never strike on their own (S10): knocked out, she fights on.
    if (mine === "out" && !(b.script && b.script.crewNeverStrikes)) return flagshipLost(state, game, "out");
    crewLines(state, game, b);
    disarmedChecks(state, game, b);
    if (!fightingEnemies(b).length) return endBattle(state, game);
    if (lead(b) && lead(b).out) pickNextTarget(state, game);
  }

  // The fleet ships act once a round, after his shot (ruled December 29),
  // with real shots from their manned guns. Her captain's level helps, and a
  // Gunner in command one more.
  function shipSaid(s) { return s.ally ? s.name : s.name ? "The *" + s.name + "*" : "Your " + s.cls.toLowerCase(); }
  function fleetActs(state, game) {
    var b = game.battle;
    myFighters(state).forEach(function (myId) {
      if (myId === "flagship") return;
      var f = fleetShip(state, myId), o = (b.orders || {})[myId] || {}, beside = b.support[myId] === "flagship";
      if (!f || f.out || f.acted === b.log0 + "|" + b.round) return;
      f.acted = b.log0 + "|" + b.round;
      if (o.kind === "cut") { say(state, game, fill(L().orders.cut, { ship: shipSaid(f) })); return; }
      var e = beside ? lead(b) : enemyRec(b, b.pairs[myId]);
      if (!e || e.out || e.hull <= 0) return;
      var off = (state.officers || []).filter(function (x) { return x.aboard === myId && !x.gone; })[0];
      var sc = f.captainBonus != null ? f.captainBonus : (H().SUPPORT.supportCaptain[(off && off.level) || 1] || 0) + (off && off.type === "Gunner" ? 1 : 0);
      // Beside him she loads what he loaded, at his range. On her own she
      // fights close, with grape once she has the men.
      var rg = beside ? b.range : "close", mine = beside ? (b.lastExchange || {}).mine : f.crew >= 0.9 * e.crew && chance(state, game, "fleetshot", 0.5) ? "grape" : "round";
      if (!/^(round|chain|grape)$/.test(mine)) mine = "round";
      var r = rawRoll(state, game, "background", gunsBand(state, b, myId, e.id) + sc);
      var nr = noteRaw(game, (f.name || f.cls) + " against the " + (e.name || e.cls), r, beside ? { clean: "a heavy hit on her", partial: "a light hit on her", setback: "she misses" }[r.outcome] : { clean: "a heavy hit on her", partial: "light hits both ways", setback: "a heavy hit on your ship" }[r.outcome]);
      nr.fleet = true; // her line is one of the shots' lines (2-24)
      if (f.ally) nr.ally = f.name || f.cls; // a scripted ally's guns get a box of their own (1-46)
      if (r.outcome !== "setback") hit(state, game, b, myId, e.id, r.outcome === "clean", mine, rg);
      else shotNote(state, game, b, myId, e.id, mine, null);
      if (!beside) { if (r.outcome !== "clean") hit(state, game, b, e.id, myId, r.outcome === "setback", "round", rg); else shotNote(state, game, b, e.id, myId, "round", null); }
      var AL = (f.ally && b.script && b.script.allyLines) || {};
      nr.own = !!AL[r.outcome]; // the author's own words for her
      say(state, game, AL[r.outcome] || fill((beside ? L().orders.with : L().orders.take)[r.outcome], { ship: shipSaid(f), target: "the " + (e.name ? "*" + e.name + "*" : e.cls.toLowerCase()) }));
    });
  }

  // ---- Beat 3: the Decision (§21.11, §21.13) -------------------------------------

  // What the enemy means to do this Decision: "board", "flee", "strike" or
  // "fight". Reads her type's row in the §21.13 table.
  function enemyIntent(state, game, b, e) {
    var s = ship(state, b, e.id), me = ship(state, b, "flagship");
    var hl = hullLost(s), lost = (e.role === "Trade" || e.role === "Hybrid") && !e.hunter && e.flag !== "Pirate" ? Math.max(hl, crewLost(s)) : hl;
    var adv = caBand(s.crew / Math.max(1, me.crew)), myLost = hullLost(me);
    var row = { board: false, flee: false, strike: 0 };
    if (e.neverRuns) return b.range === "close" ? "board" : "fight"; // Freddy never runs (§3)
    // Only Close, and only if he's bold enough for the men he has.
    row.board = b.range === "close" && (adv >= H().BOLD.boardsAt[boldness(state, b, e)] - (e.flag === "Pirate" ? 2 : 0) - (myLost >= 0.25 ? 1 : 0) || (e.hunter && myLost >= 0.5));
    if (e.hunter) row.flee = !row.board && hl >= 0.75;
    else if (e.flag === "Pirate") row.flee = !row.board && hl >= 0.5 && s.speed >= fleetSpeed(state, b);
    else if (e.role === "War") {
      // She breaks off once the fight turns: hull or crew lost half (2-33, D3; was hull 75%).
      var wl = Math.max(hl, crewLost(s));
      // The navy fights or tries to escape: it never strikes of its own accord (ruled December 29).
      if (!row.board && wl >= H().WAR_STAND.breakOff) row.flee = true;
    }
    else if (e.role === "Hybrid") { row.strike = lost >= 0.75 ? 0.5 : lost >= 0.5 ? 0.25 : 0; row.flee = lost >= 0.5; }
    else { row.strike = lost >= 0.75 ? 0.75 : lost >= 0.5 ? 0.5 : lost >= 0.25 ? 0.25 : 0; row.flee = lost >= 0.25; }
    if (e.warFleet) { row.flee = false; row.strike = 0; } // the setpiece's fleet (S1)
    if (row.strike && !e.hunter && e.flag !== "Pirate") {
      var p = row.strike + 0.10 * (3 - e.resolve) + H().SHAKEN_STRIKE_PCT * (e.shaken || 0);
      if (chance(state, game, "enstrike", p)) return "strike";
    }
    if (e.guns <= 0 && !e.hunter && !e.warFleet) return "flee"; // a disarmed ship always runs (§21.13), but not the war fleet (S1)
    if (row.board) return "board";
    if (row.flee) {
      var fp = fleeChance(s.speed - fleetSpeed(state, b), pairCA(state, b, "flagship", e.id)) + (e.role === "Trade" ? 0.15 : 0);
      if (chance(state, game, "enflee", fp)) return "flee";
    }
    return "fight";
  }

  // The player's Decision: "fire", "board", "flee" or "strike".
  function decide(state, game, what) {
    var b = game.battle;
    if (b.step !== "decision") throw new Error("Not the moment for that.");
    var e = lead(b);
    if (rangeLock(b, what)) throw new Error("She's too far away for that.");
    // A disarmed enemy rolls to strike again at every Decision first.
    if (e.guns <= 0) { if (strikeRoll(state, game, b, e, pairCA(state, b, "flagship", e.id), "disarmed")) return afterEnemyOut(state, game); }
    if (what === "strike") { say(state, game, L().youStrike); return flagshipLost(state, game, "struck"); }
    if (what === "flee") {
      say(state, game, L().flee); // the morale cost lands only if she gets away (2-12)
      b.chase = { mode: "flee", then: "round" };
      b.step = "chase";
      return;
    }
    var intent = enemyIntent(state, game, b, e);
    e.willBoard = intent === "board";
    b.lastIntent = intent;
    if (intent === "strike") { knockOut(state, game, b, e, "struck"); return afterEnemyOut(state, game); } // knockOut says the line (Bug Log B6)
    if (intent === "flee") {
      say(state, game, L().runs);
      b.chase = { mode: "chase", then: what === "board" ? "grapple" : "round" };
      b.step = "chase";
      return;
    }
    if (intent === "board" && what === "board") {
      // Both board: they crash together, no grapple; the better Position
      // that round is the boarder (§21.19).
      b.board = newBoard(state, b, b.pos === "clean" || b.pos === "partial");
      return toStrikeFirst(state, game);
    }
    if (intent === "board") { say(state, game, L().enemyBoards); b.step = "repel"; return; }
    // Board her rolls the grapple directly: it's the only step after Board
    // (§21.12; B37 of the M5 playtest).
    if (what === "board") { b.step = "grapple"; return doGrapple(state, game); }
    startRound(state, game);
  }

  function afterEnemyOut(state, game) {
    var b = game.battle;
    if (b.over) return;
    if (!fightingEnemies(b).length) return endBattle(state, game);
    if (!pickNextTarget(state, game)) startRound(state, game);
  }

  // ---- Chases (§21.10, §22.8) ------------------------------------------------------

  function chaseCheck(state, b) {
    var en = ship(state, b, b.pairs.flagship);
    var fleeing = b.chaseMode === "flee" || (b.chase && b.chase.mode === "flee");
    var sp = clamp(fleetSpeed(state, b) - en.speed, -2, 2);
    // Running through a storm is seamanship: a slow ship is no worse off (Playtest Pins 0.15).
    if (fleeing && b.condition === "Storm") sp = Math.max(0, sp);
    var extra = [{ label: "Speed", value: sp }];
    if (onFlagship(state, "Navigator")) extra.push({ label: "Navigator", value: 1 });
    // Rigging level 2 or better: +1 on the chase, chasing or fleeing (build 0.12 pin 1-12).
    if (((state.ship.upgrades || {}).rigging || 1) >= 2) extra.push({ label: "Rigging", value: 1 });
    // It's easier to run from Far, for either side (ruled December 29).
    var far = b.range !== "close", rm = (far ? 1 : -1) * (fleeing ? 1 : -1);
    extra.push({ label: far ? "From far off" : "From close by", value: rm });
    // The Fancy Spyglass keeps her in sight (Playtest Pins 0.14, 1-20).
    if (!fleeing && PC.items && PC.items.has(state, "Fancy Spyglass")) extra.push({ label: "Fancy Spyglass", value: 1 });
    if (!fleeing) {
      var cutter = myFighters(state).filter(function (id) { return id !== "flagship" && ((b.orders || {})[id] || {}).kind === "cut"; })[0];
      if (cutter) extra.push({ label: (fleetShip(state, cutter).name || "Your fleet ship") + " cuts her off", value: H().ORDERS.cutOff });
    }
    // In the scripted battles every run that failed makes the next one easier.
    if (fleeing && b.script && b.fleeTries) extra.push({ label: "They're losing you", value: Math.min(H().RANGE.FLEE_TRY_CAP, b.fleeTries) });
    if (fleeing && b.runBonus) extra.push({ label: "The wind and the range", value: b.runBonus });
    if (fleeing) extra = extra.concat(weatherParts(state, b, "flee"));
    if (fleeing && b.script && b.script.fleeBonus) extra.push({ label: b.script.fleeBonusLabel || "The window", value: b.script.fleeBonus }); // S7
    // A fleeing ship may run into the storm (§42.4): Ride Out Storm in
    // place of Outrun.
    var type = fleeing && b.condition === "Storm" ? "Ride Out Storm" : "Outrun";
    return { type: type, dr: clamp(en.rating, 0, 8), extra: extra.filter(function (x) { return x.value; }) };
  }

  function doChase(state, game) {
    var b = game.battle;
    if (b.step !== "chase" && b.step !== "press") throw new Error("Not the moment for that.");
    b.step = "chase";
    return M().roll(state, game, chaseCheck(state, b), "chase", {}, []);
  }

  function settleChase(state, game, p) {
    var b = game.battle, c = b.chase;
    if (c.mode === "flee") return escape(state, game, p.outcome);
    say(state, game, L().caught[p.outcome]);
    if (p.outcome === "setback") {
      var faster = fleetSpeed(state, b) > ship(state, b, b.pairs.flagship).speed;
      if (faster && game.batch && game.batch.next < game.batch.n) { b.step = "press"; return; }
      return letHerGo(state, game);
    }
    // A clean chase brings him right up to her.
    if (p.outcome === "clean") { b.posBonus = 1; b.range = "close"; }
    if (c.then === "grapple") { b.step = "grapple"; return; }
    startRound(state, game);
  }

  // Pressing the chase spends the batch's next prize roll (§22.8).
  function press(state, game, yes) {
    var b = game.battle;
    if (b.step !== "press") throw new Error("Not the moment for that.");
    if (!yes) return letHerGo(state, game);
    game.batch.next += 1;
    say(state, game, L().pressed);
    return doChase(state, game);
  }

  function letHerGo(state, game) {
    var b = game.battle;
    fightingEnemies(b).forEach(function (e) { e.out = "escaped"; });
    // The prize got away: the crew are sore until the next voyage ends
    // (§44.9), and the mess-table talk names her (VE-C01).
    var gone = fightingEnemies(b)[0] || b.enemies.filter(function (e) { return e.out === "escaped"; })[0];
    state.flags.soreFlag = true; state.flags.soreGotAway = gone && gone.name ? gone.name : null;
    endBattle(state, game);
  }

  // The player flees: clean escapes, partial escapes with a parting light
  // hit, setback is caught (they get +1 to Position). Fleet ships try too.
  function escape(state, game, outcome) {
    var b = game.battle, en = lead(b);
    say(state, game, L().fled[outcome]);
    if (outcome === "setback") { b.fleeTries = (b.fleeTries || 0) + 1; b.posBonus = -1; startRound(state, game); return; }
    if (outcome === "partial" && en) hitShown(state, game, b, en.id, "flagship", false, "round", b.range);
    // Fleet ships flee by the speed table; those that fail are taken (DEFAULT).
    fleet(state).forEach(function (f) {
      if (f.kind !== "fleet" || f.out || f.ally) return; // a scripted ally leaves on her own (S3)
      var p = 1 - fleeChance((en ? ship(state, b, en.id).speed : 0) - ship(state, b, f.id).speed, 0);
      if (!chance(state, game, "fleetflee", p)) finishEnemyOrMine(state, game, b, f.id, "captured");
    });
    b.over = "fled";
    b.step = "over";
    b.fleeMorale = fleeMorale(b);
    PC.crew.addMorale(state, b.fleeMorale); // she got away: now it costs morale (§24.2; 2-12)
    fightingEnemies(b).forEach(function (e) { e.out = e.out || "left"; });
  }

  // What running costs: less from the navy or a hunter when the odds were
  // Outgunned or worse as the battle began (ruled December 29).
  function fleeMorale(b) {
    if (b.script && b.script.freeRun) return 0; // Twopenny has signaled: this is the plan (Playtest Pins 0.14, L-2)
    var R = H().FLEE_WISE, navy = b.enemies.some(function (e) { return e.hunter || (e.role === "War" && e.flag !== "Pirate"); });
    return navy && b.startCA != null && b.startCA <= R.atMost ? R.morale : H().FLEE_MORALE;
  }

  // A pirate hunter engages: fight or flee (§21.10).
  function hunterChoice(state, game, what) {
    var b = game.battle;
    if (b.step !== "hunterChoice") throw new Error("Not the moment for that.");
    if (what === "fight") return startRound(state, game);
    // Fleeing costs morale only once the escape succeeds (§24.2; Playtest
    // Pins 0.10, 2-12): escape() charges it.
    b.chase = { mode: "flee", then: "round" };
    b.step = "chase";
  }

  // ---- Boarding (§21.12) -------------------------------------------------------------

  function newBoard(state, b, meBoarding) {
    var e = lead(b); e.boarded = true;
    return { meBoarding: meBoarding, clash: 0, sf: 0, rallied: false, demanded: false, enemyNext: 0, shotDone: false,
      startMe: state.crew.count, startEn: e.crew, enemy: e.id };
  }

  function doGrapple(state, game) {
    var b = game.battle;
    if (b.step !== "grapple") throw new Error("Not the moment for that.");
    return M().roll(state, game, grappleCheck(state, b), "grapple", {}, ["Battle"]);
  }
  function grappleCheck(state, b) {
    return { type: "Board", dr: clamp(lead(b).rating, 0, 8), extra: (b.closeBonus ? [{ label: "Your range", value: b.closeBonus }] : []).concat(weatherParts(state, b, "grapple")) };
  }
  function repelCheck(state, b) { return { type: "Board", dr: clamp(lead(b).rating, 0, 8), extra: weatherParts(state, b, "repel") }; }
  // The chase he'd roll if he ran now.
  function runCheck(state, b) { return chaseCheck(state, Object.assign({}, b, { chase: { mode: "flee" } })); }

  function settleGrapple(state, game, p) {
    var b = game.battle, en = lead(b);
    b.closeBonus = 0;
    say(state, game, L().grapple[p.outcome]);
    if (p.outcome === "setback") { hitShown(state, game, b, en.id, "flagship", false, "grape"); afterBeat(state, game); if (!b.over && b.step !== "retarget") startRound(state, game); return; }
    if (p.outcome === "partial") hitShown(state, game, b, en.id, "flagship", false, "grape");
    b.board = newBoard(state, b, true);
    namedBark(state, game, b, "grapple");
    afterBeat(state, game);
    if (b.over) return;
    toStrikeFirst(state, game);
  }

  // Repel Boarders (§21.19): Board against her captain's rating.
  function doRepel(state, game) {
    var b = game.battle;
    if (b.step !== "repel") throw new Error("Not the moment for that.");
    return M().roll(state, game, repelCheck(state, b), "repel", {}, ["Battle", "Repel"]);
  }

  function settleRepel(state, game, p) {
    var b = game.battle, en = lead(b);
    say(state, game, L().repel[p.outcome]);
    if (p.outcome === "clean") { hitShown(state, game, b, "flagship", en.id, false, "grape"); afterBeat(state, game); if (!b.over && b.step !== "retarget") startRound(state, game); return; }
    if (p.outcome === "partial") hitShown(state, game, b, "flagship", en.id, false, "grape");
    b.board = newBoard(state, b, false);
    namedBark(state, game, b, "repel");
    afterBeat(state, game);
    if (b.over) return;
    toStrikeFirst(state, game);
  }

  // Strike First opens every boarding (§11.4): an automatic roll.
  function toStrikeFirst(state, game) {
    var b = game.battle;
    // A Blackpowder Grenade offers itself at the start of a boarding (§32.12).
    if (PC.items.count(state, "Blackpowder Grenade") > 0 && !b.board.grenadeAsked) { b.board.grenadeAsked = true; b.step = "grenade"; return null; }
    b.step = "strikeFirst";
    return M().roll(state, game, { type: "Strike First", dr: clamp(lead(b).rating, 0, 8) }, "strikeFirst", {}, ["Battle"]);
  }

  // Throw it: Strike First is won and one extra enemy falls; or keep it.
  function grenade(state, game, yes) {
    var b = game.battle;
    if (b.step !== "grenade") throw new Error("Not the moment for that.");
    if (!yes) { b.step = "strikeFirst"; return M().roll(state, game, { type: "Strike First", dr: clamp(lead(b).rating, 0, 8) }, "strikeFirst", {}, ["Battle"]); }
    PC.items.lose(state, "Blackpowder Grenade");
    say(state, game, PC.data.items.lines.grenade);
    loseCrew(state, game, b, lead(b).id, 1);
    PC.state.addLog(state, "Threw a blackpowder grenade.");
    return settleStrikeFirst(state, game, { outcome: "clean" });
  }

  function settleStrikeFirst(state, game, p) {
    var b = game.battle;
    b.board.sf = p.outcome === "clean" ? 1 : p.outcome === "setback" ? -1 : 0;
    b.board.sfOutcome = p.outcome;
    say(state, game, L().strikeFirst[p.outcome]);
    // He calls you out: the forced duel opens the first clash (§21.12, §3).
    if (lead(b) && lead(b).forceDuel && !b.dueled && !wounded(state)) namedBark(state, game, b, "challenge");
    b.step = "clash";
  }

  function wounded(state) { return hasTag(state, "Wounded"); }
  function namedBark(state, game, b, slot) {
    var e = lead(b);
    if (!PC.wanted || !e || !e.named) return;
    var line = PC.wanted.bark(state, e, slot);
    if (line) say(state, game, line);
  }
  // The worn melee weapon decides the skill (§32.3; js/items.js).
  function meleeType(state) { return PC.items.meleeType(state); }
  // The gun a shot is fired with, for its line (#27): "flintlock pistol".
  function gunName(g) {
    if (!g) return "pistol";
    return g.name === "Simple Flintlock Pistol" || g.name === "Ship's Pistol" ? "flintlock pistol" : g.name.toLowerCase();
  }
  // One boarding shot (§32.10): the gun's bonus sits outside the cap; a
  // Storm's firearms −1 spares the crossbow and the bow (§42.4).
  function shotCheck(state, b, g) {
    var wp = weatherParts(state, b, "firearms").filter(function () { return !g.def.stormProof; });
    return { type: "Marksmanship", dr: clamp(lead(b).rating, 0, 8), extra: (g.bonus ? [{ label: g.name, value: g.bonus }] : []).concat(wp) };
  }

  // Wounded, the captain may still lead and duel, at the risk of the mortal-wound check (2-10). PLACEHOLDER line.
  var WOUND_WARN = "You're already wounded. Another wound could kill you.";
  // The captain's five personal actions (§21.12), with what each needs.
  function actions(state, b) {
    var en = lead(b), bd = b.board, list = [];
    var dr = clamp(en.rating, 0, 8);
    var w = wounded(state);
    // A Named opponent forces a duel in the first clash (§21.12, §3).
    var forced = en.forceDuel && !b.dueled && !w && bd && bd.clash === 0;
    var fl = forced ? "He calls you out: the duel comes first" : null;
    list.push({ id: "lead", label: "Lead the charge", check: { type: meleeType(state), dr: dr, cond: ["Lead the Charge"] }, lock: fl, warn: w ? WOUND_WARN : null,
      note: "big help now; you may be hurt" });
    list.push({ id: "rally", label: "Rally the crew", check: { type: "Rally Crew", dr: dr, cond: ["Boarding Rally"] }, lock: fl || (bd && bd.rallied ? "they're already roaring" : null), note: "some help now; lasts if clean" });
    list.push({ id: "hold", label: "Hold the deck", check: { type: "Hold Your Ground", dr: dr }, lock: fl, note: "halves your losses" });
    list.push({ id: "duel", label: "Seek their captain", check: { type: meleeType(state), dr: dr, cond: ["Duel"] },
      lock: b.dueled ? "there's no second duel" : null, warn: w ? WOUND_WARN : null, note: en.named ? "he may yield; you may be hurt" : "she may strike; you may be hurt" });
    // Dread joins Intimidate through the meter modifiers now (§11.8.5).
    list.push({ id: "demand", label: "Demand surrender", check: { type: "Intimidate", dr: clamp(effResolve(en), 0, 8), cond: ["Demand Surrender"] },
      lock: fl || (bd && bd.demanded ? "they've refused your demand" : null), note: "it could end here; they may laugh" });
    // Cut the boarding short; she gets a shot in as he pulls away.
    if (bd && bd.meBoarding) list.push({ id: "back", label: "Fall back", check: null, lock: fl, note: b.boardOnly ? "pull your men back and leave; they get a shot in" : "cut loose; she gets a shot in" });
    return list;
  }

  function doAction(state, game, id) {
    var b = game.battle;
    if (b.step !== "clash") throw new Error("Not the moment for that.");
    var a = actions(state, b).filter(function (x) { return x.id === id; })[0];
    if (!a) throw new Error("Unknown action.");
    if (a.lock) throw new Error(a.lock);
    b.board.action = id;
    if (id === "back") {
      say(state, game, L().cutLoose);
      hitShown(state, game, b, lead(b).id, "flagship", false, "grape");
      b.board = null;
      afterBeat(state, game);
      if (b.boardOnly && !b.over) { standOff(state, game); return; }
      if (!b.over && b.step !== "retarget") startRound(state, game);
      return;
    }
    // The boarding shot: one Marksmanship shot a boarding, at the first
    // Lead the Charge or to open a duel (§21.12, §32.10).
    // With the Pistol Brace and a second pistol, the shot rolls twice.
    var gs = PC.items.guns(state);
    if ((id === "lead" || id === "duel") && !b.board.shotDone && gs.length) {
      b.board.shotDone = true;
      b.board.shotHits = 0;
      return M().roll(state, game, shotCheck(state, b, gs[0]), "shot", { then: id, gun: 0 }, ["Battle"]);
    }
    return rollAction(state, game, a);
  }

  // Duels and Lead the Charge carry their own condition, so items like the
  // Rare swords (§32.8) can read it.
  function rollAction(state, game, a) {
    var cond = ["Battle"].concat(a.check && a.check.cond || []);
    var check = a.check;
    // A hit opening a duel: +2 edge (+3 with the Mahogany Pistol); two hits
    // with the Brace double it (§32.10).
    var bd = game.battle.board;
    if (a.id === "duel" && bd && bd.shotHits) {
      var per = bd.shotBonus || 2;
      check = Object.assign({}, check, { extra: (check.extra || []).concat([{ label: "Your shot", value: per * bd.shotHits }]) });
      bd.shotHits = 0;
    }
    if (a.id === "duel" && bd) bd.shotKills = 0; // a shot opening a duel adds edge, not casualties
    return M().roll(state, game, check, "act_" + a.id, {}, cond);
  }

  function settleShot(state, game, p) {
    var b = game.battle;
    var gs = PC.items.guns(state), g = gs[p.data.gun || 0];
    say(state, game, String(L().shot[p.outcome]).replace(/\{weapon\}/g, gunName(g)));
    if (p.outcome === "clean" && g) {
      b.board.shotHits = (b.board.shotHits || 0) + 1;
      b.board.shotKills = (b.board.shotKills || 0) + (g.def.shotKills || 1);
      b.board.shotBonus = Math.max(b.board.shotBonus || 2, g.def.duelHit || 2);
    }
    // The braced second pistol fires next (§32.10).
    if ((p.data.gun || 0) === 0 && gs[1]) return M().roll(state, game, shotCheck(state, b, gs[1]), "shot", { then: p.data.then, gun: 1 }, ["Battle"]);
    var a = actions(state, b).filter(function (x) { return x.id === p.data.then; })[0];
    return rollAction(state, game, a);
  }

  // A setback that Wounds the captain says so on the roll's result (Bug Log
  // B5: the wound went unseen, so Treat Wounds after the battle looked like
  // it came from nowhere).
  // A second wound while Wounded is the mortal-wound check (§11.9; Playtest
  // Pins 0.12, 2-10): Endure DR 4 (−1 Bold). Clean: no lasting mark. Partial:
  // a permanent physical tag (§14.5). Setback: death, unless a Friend or
  // Confidant officer aboard makes the sacrifice (§25.12). Returns true if
  // the captain is dead and the battle over.
  function woundCaptain(state, game) {
    var already = hasTag(state, "Wounded");
    var chips = game.lastRoll ? game.lastRoll.chips : [];
    var note = function (t) { (game.captainWounds = game.captainWounds || []).push(t); };
    PC.scenes.applyEffect(state, { tag: "Wounded", untilSeasonEnd: true });
    if (!already) { chips.push({ icon: "wound", text: "You're Wounded (until the season ends)", ink: "bad" }); note("You were wounded (until the season ends)"); return false; }
    var W = H().MORTAL_WOUND;
    var dr = Math.max(1, W.dr - ((state.captain.traits || []).indexOf("Bold") >= 0 ? 1 : 0));
    var r = PC.checks.resolve(state, { type: "Endure", dr: dr }, M().key(state, game, "mortal"), { conditions: [] });
    M().noteRoll(game, { label: "Mortal wound (Endure)", outcome: r.outcome, dice: r.dice, edge: r.assessment.edge, effect: r.outcome === "clean" ? "you live" : r.outcome === "partial" ? "you live, marked for life" : "a fatal wound" });
    if (r.outcome === "clean") { say(state, game, L().mortal.clean); chips.push({ icon: "wound", text: "A second wound: you live", ink: "bad" }); note("A second wound: you live"); return false; }
    if (r.outcome === "partial") {
      var tags = state.captain.tags = state.captain.tags || [];
      var pool = W.marks.filter(function (t) { return tags.indexOf(t) < 0; });
      var mark = pool.length ? pool[Math.floor(M().rand(state, game, "mark")() * pool.length)] : null;
      if (mark) tags.push(mark);
      say(state, game, L().mortal.partial);
      chips.push({ icon: "wound", text: mark ? "A second wound: you live, but it leaves its mark (" + mark + ")" : "A second wound: you live", ink: "bad" });
      note(mark ? "A second wound: you live, marked (" + mark + ")" : "A second wound: you live");
      PC.state.addLog(state, "A second wound in battle" + (mark ? ": " + mark + "." : "."));
      return false;
    }
    // The sacrifice (§25.12): the warmest Friend or Confidant aboard who hasn't made it.
    var saver = (state.officers || []).filter(function (o) { return !o.gone && (o.aboard || "flagship") === "flagship" && o.rung >= PC.npcs.RUNG_VALUE.Friend && !o.sacrificed; })
      .sort(function (a, c) { return c.rung - a.rung; })[0];
    if (saver) {
      saver.sacrificed = true;
      var name = [saver.first, saver.last].filter(Boolean).join(" "), dies = saver.unique !== "Ironclad", text = PC.officers.sacrificeLine(saver);
      say(state, game, text);
      var took = { icon: "wound", text: name + " took the blow meant for you", ink: "bad" }, show = [took];
      if (dies) {
        text += "\n\n" + PC.officers.deathScene(state, saver);
        show.push({ icon: "morale", text: "Crew morale −" + PC.mutiny.killOfficer(state, saver, "died saving you in battle"), ink: "bad" });
      }
      chips.push(took); note(name + (dies ? " died taking" : " took") + " a blow meant for you");
      // A popup of its own over the battle (Fill-In Sheet 5, 11D), after one already open.
      if (state.location) {
        var pop = state.location.popup;
        if (pop) { pop.text += "\n\n" + text; pop.chips = (pop.chips || []).concat(show); }
        else state.location.popup = { title: dies ? "[Name] is dead".replace("[Name]", name) : name + " saves you", text: text, chips: show };
      }
      return false;
    }
    say(state, game, L().mortal.setback);
    if (game.battle) game.battle.step = "over";
    game.gameOver = { how: "died", line: "battle" };
    PC.state.addLog(state, "Killed in battle.");
    return true;
  }

  function settleAction(state, game, p) {
    var b = game.battle, bd = b.board, e = lead(b), id = p.op.slice(4);
    var mod = 0, hold = false;
    if (id === "lead") {
      say(state, game, L().lead[p.outcome]);
      // The boarding shot's hits (a musket kills two, §32.10).
      if (bd.shotKills) { loseCrew(state, game, b, e.id, bd.shotKills); bd.shotKills = 0; bd.shotHits = 0; }
      mod = H().LEAD[p.outcome] || 0;
      if (p.outcome === "setback" && woundCaptain(state, game)) return;
      // The heavy weapons and Freddy's Cutlass: a clean Lead the Charge kills
      // one extra enemy (§32.8, §32.9; the Barnacle Buster with Brute, §32.13).
      var xk = PC.items.extraKill(state);
      if (p.outcome === "clean" && xk) loseCrew(state, game, b, e.id, xk);
    } else if (id === "rally") {
      say(state, game, L().rally[p.outcome]);
      // Now, and for the rest of the boarding on a clean. It doesn't stack.
      if (p.outcome !== "setback") mod = 1;
      if (p.outcome === "clean") bd.rallied = true;
    } else if (id === "hold") {
      say(state, game, L().hold[p.outcome]);
      hold = p.outcome !== "setback";
    } else if (id === "duel") {
      b.dueled = true;
      if (p.outcome === "clean" && e.named) {
        // He yields, alive (§3): the ship is taken, and the surrender scene follows.
        game.duelsWon = (game.duelsWon || 0) + 1;
        namedBark(state, game, b, "duelWon"); namedBark(state, game, b, "crewBreak");
        e.yielded = true;
        knockOut(state, game, b, e, "captured", true);
        return afterBoardingOut(state, game);
      }
      if (p.outcome === "setback" && e.named) { say(state, game, L().duel.setback); namedBark(state, game, b, "duelLost"); if (woundCaptain(state, game)) return; bd.enemyNext += 1; return clash(state, game, mod, hold); }
      if (p.outcome === "clean") {
        say(state, game, L().duel.clean);
        game.duelsWon = (game.duelsWon || 0) + 1;
        fearDeed(state, game, "you cut down her captain"); // killing a captain in a duel (§28.8)
        e.leaderless = true;
        if (strikeRoll(state, game, b, e, crewAdvantage(state, b, "flagship", e.id), "duel")) return afterBoardingOut(state, game);
      } else if (p.outcome === "partial") say(state, game, L().duel.partial);
      else { say(state, game, L().duel.setback); if (woundCaptain(state, game)) return; bd.enemyNext += 1; }
    } else if (id === "demand") {
      // A clean demand shows only the surrender line (B40 of the M5 playtest).
      // Said even when it repeats the last line, so the Intimidate tag
      // always has its sentence (Playtest Pins 0.10, 3-11).
      M().say(state, game, L().demand[p.outcome]);
      if (p.outcome === "clean") { e.demanded = true; fearDeed(state, game, "they struck at your word"); knockOut(state, game, b, e, "struck", true); return afterBoardingOut(state, game); }
      e.refusedDemand = true; // the Quarter Asked Article's test (§22.7)
      bd.demanded = true; // once a boarding
      if (p.outcome === "partial") shake(e, 1);
      if (p.outcome === "setback") bd.enemyNext += 1;
    }
    return clash(state, game, mod, hold);
  }

  // The crew clash: 2d6 + Crew Rating + Crew Advantage + modifiers.
  function clash(state, game, mod, hold) {
    var b = game.battle, bd = b.board, e = lead(b);
    bd.clash += 1;
    var adv = crewAdvantage(state, b, "flagship", e.id);
    var parts = [
      { label: "Crew Rating", value: PC.crew.crewRating(state) }, { label: "Crew Advantage", value: adv },
      { label: "Raider aboard", value: onFlagship(state, "Raider") ? 1 : 0 },
      { label: "Ships alongside", value: -enemyPerk(state, b, "board", e.id) }, { label: e.captain ? e.captain + "'s crew" : "A hard crew", value: -(e.clashBonus || 0) },
      { label: "Your action", value: mod }, { label: "Rallied", value: bd.rallied && !(bd.action === "rally") ? 1 : 0 },
      { label: "Strike First", value: bd.clash === 1 ? bd.sf : 0 },
      { label: "Freddy leads the boarders", value: bd.clash === 1 && b.script && b.script.freddyBoard ? 1 : 0 }, { label: "They're heartened", value: -bd.enemyNext },
    ].filter(function (x) { return x.value; });
    bd.enemyNext = 0;
    var edge = parts.reduce(function (a, x) { return a + x.value; }, 0);
    var r = rawRoll(state, game, "clash", edge);
    b.lastClash = { outcome: r.outcome, dice: r.dice, edge: r.edge, parts: parts };
    markRoll(game, "The clash", r);
    M().setRollEffect(game, { clean: "your boarders cut hers down", partial: "men fall on both sides", setback: "her crew drive yours back" }[r.outcome]);
    say(state, game, L().clash[r.outcome]);
    var me = ship(state, b, "flagship"), them = ship(state, b, e.id);
    var lossFor = function (winnerAdv, loserCrew) {
      var row = H().BOARD_LOSS[String(clamp(winnerAdv, -4, 3))];
      return Math.min(loserCrew, Math.max(row[1], Math.round(loserCrew * row[0])));
    };
    if (r.outcome === "clean") {
      loseCrew(state, game, b, e.id, lossFor(adv, them.crew));
    } else if (r.outcome === "partial") {
      var half = function (a, crew) { return Math.max(1, Math.ceil(lossFor(a, crew) / 2)); };
      var small = function (crew) { return prnd(state, game, crew * H().CLASH_PARTIAL_BIG); };
      var myLoss = adv < 0 ? half(-adv, me.crew) : small(me.crew);
      var enLoss = adv > 0 ? half(adv, them.crew) : small(them.crew);
      if (adv === 0) { myLoss = small(me.crew); enLoss = small(them.crew); }
      if (hold) myLoss = Math.floor(myLoss / 2);
      loseCrew(state, game, b, "flagship", myLoss); loseCrew(state, game, b, e.id, enLoss);
    } else {
      var loss = adv < 0 ? lossFor(-adv, me.crew) : prnd(state, game, me.crew * H().CLASH_SETBACK);
      if (hold) loss = Math.floor(loss / 2);
      loseCrew(state, game, b, "flagship", loss);
    }
    checkHalfCrew(state, b, e);
    // Her crew broken, or a clean clash's strike roll (Crew Advantage).
    if (e.crew < H().CREW_LINE * e.startCrew) { knockOut(state, game, b, e, "captured"); return afterBoardingOut(state, game); }
    if (r.outcome === "clean" && !e.hunter) {
      if (strikeRoll(state, game, b, e, crewAdvantage(state, b, "flagship", e.id), "clash")) return afterBoardingOut(state, game);
    }
    // Alone from the start (a captain with no hands): one lost clash is enough
    // to throw him back, or to take him on his own deck (Playtest Pins 0.13, 1-51).
    if (state.crew.count < H().CREW_LINE * bd.startMe || (!bd.startMe && r.outcome === "setback")) {
      if (bd.meBoarding) { say(state, game, L().repelled); b.board = null; afterBeat(state, game); if (b.boardOnly && !b.over) { standOff(state, game); return; } if (!b.over && b.step !== "retarget") startRound(state, game); return; }
      say(state, game, L().overrun);
      return flagshipLost(state, game, "overrun");
    }
    afterBeat(state, game);
    if (b.over || b.step === "retarget") return;
    if (bd.clash >= 3 && !b.boardOnly) { say(state, game, L().fallBack); b.board = null; return startRound(state, game); }
    b.step = "clash";
  }

  function afterBoardingOut(state, game) {
    var b = game.battle;
    b.board = null;
    afterBeat(state, game);
    if (b.over || b.step === "retarget") return;
    afterEnemyOut(state, game);
  }

  // ---- Losing, and the end -------------------------------------------------------

  // The flagship is lost (§21.14): struck, overrun, knocked out or sunk.
  // In the prototype every one of these ends the run (Milestone 5 plan).
  function flagshipLost(state, game, how) {
    var b = game.battle;
    b.over = "lost"; b.lostHow = how;
    // No Endure roll when she sinks in the setpiece (S11): the navy fishes everyone out to hang them.
    if (how === "sunk" && b.script && b.script.noDeath) { say(state, game, L().sinking); b.step = "over"; game.gameOver = { how: "captured", sunk: true }; return; }
    if (how === "sunk" || (how === "out" && sinksAnyway(state, game, b))) {
      say(state, game, L().sinking);
      b.step = "endure";
      return;
    }
    say(state, game, L().lost);
    b.step = "over";
    game.gameOver = { how: "captured" };
  }

  // Pirates sink a knocked-out flagship 25% of the time; always if Bloody
  // (§21.9, accepted default). Everyone else takes her.
  function sinksAnyway(state, game, b) {
    var e = lead(b);
    if (!e || e.flag !== "Pirate") return false;
    return chance(state, game, "pirateSink", 0.25);
  }

  // The Endure check when the flagship sinks (§21.14).
  function doEndure(state, game) {
    var b = game.battle;
    if (b.step !== "endure") throw new Error("Not the moment for that.");
    return M().roll(state, game, { type: "Endure", dr: 2 }, "endure", {}, []);
  }
  function settleEndure(state, game, p) {
    var b = game.battle;
    b.step = "over";
    game.gameOver = { how: p.outcome === "setback" ? "died" : "captured", endure: p.outcome };
  }

  function endBattle(state, game) {
    var b = game.battle;
    if (b.over) return;
    b.over = "done";
    b.step = "over";
    b.captured = b.enemies.filter(function (e) { return e.out === "struck" || e.out === "captured"; }).map(function (e) { return e.id; });
  }

  function settle(state, game, p) {
    switch (p.op) {
      case "position": return settlePosition(state, game, p);
      case "chase": return settleChase(state, game, p);
      case "grapple": return settleGrapple(state, game, p);
      case "repel": return settleRepel(state, game, p);
      case "strikeFirst": return settleStrikeFirst(state, game, p);
      case "shot": return settleShot(state, game, p);
      case "endure": return settleEndure(state, game, p);
    }
    if (p.op.indexOf("act_") === 0) return settleAction(state, game, p);
    return null;
  }

  // What a checked battle roll did, for the roll list (N4). The words
  // follow each option's own note on the screen.
  var ROLL_EFFECT = {
    chase: { clean: "you catch her, up close", partial: "you catch her", setback: "she gets away" },
    flee: { clean: "you get away", partial: "you get away, with a parting hit", setback: "she catches you, +1 to her Position" },
    grapple: { clean: "you're aboard", partial: "you're aboard, but she sweeps your deck with grape", setback: "they cut your grapples" },
    repel: { clean: "you cut her grapples and rake her", partial: "they're aboard, but pay for it", setback: "they're aboard" },
    strikeFirst: { clean: "you get the jump: +1 on the first clash", partial: "neither side gets the jump", setback: "they get the jump: −1 on the first clash" },
    shot: { clean: "the shot finds its mark", partial: "a glancing hit", setback: "the shot goes wide" },
    endure: { clean: "you hold on", partial: "you hold on, barely", setback: "the sea takes you" },
  };
  function rollEffect(state, game, op, outcome) {
    var b = game.battle || {};
    var key = op === "chase" && b.chaseMode === "flee" ? "flee" : op;
    if (/^act_/.test(op)) return null; // a boarding action's own lines say what it did
    return (ROLL_EFFECT[key] || {})[outcome] || null;
  }

  function engage(state, game) {
    var b = game.battle;
    if (b.step !== "setup") throw new Error("Not the moment for that.");
    enemyFleePre(state, game);
  }

  // ---- What the screen shows ------------------------------------------------------

  function shipLine(state, b, id) {
    var s = ship(state, b, id);
    if (!s) return null;
    var e = enemyRec(b, id);
    return { id: id, cls: s.cls, name: s.name || null, flag: s.flag || null, hull: Math.round(s.hull), hullMax: s.hullMax, guns: s.guns, gunsMax: s.gunsMax, startGuns: s.startGuns || s.gunsMax,
      crew: s.crew, startCrew: s.startCrew, speed: s.speed, out: (e && e.out) || s.out || null, shaken: e ? e.shaken || 0 : 0, leaderless: e ? !!e.leaderless : false,
      captain: s.captain || null, title: s.title || null, mine: !!s.mine, kind: s.kind || null, escort: !!(e && e.escort), hunter: !!(e && e.hunter), role: s.role };
  }

  function view(state, game) {
    var b = game.battle;
    if (!b) return null;
    var en = lead(b);
    var v = {
      step: b.step, round: b.round, over: b.over, lostHow: b.lostHow || null, condition: b.condition || null,
      enemies: b.enemies.map(function (e) { return shipLine(state, b, e.id); }),
      mine: ["flagship"].concat(fleet(state).filter(function (f) { return !f.out || b.startCrew[f.id] != null; }).map(function (f) { return f.id; })).map(function (id) { return shipLine(state, b, id); }),
      target: b.pairs.flagship || null, pairs: b.pairs, support: b.support, enemySupport: b.enemySupport,
      ca: en && !en.out ? pairCA(state, b, "flagship", en.id) : null, fleetCA: fightingEnemies(b).length ? fleetCA(state, b) : null,
      fleetSpeed: fleetSpeed(state, b), range: b.range, lastRange: b.lastRange || null, fleeMorale: fleeMorale(b), grapeLock: rangeLock(b, "grape"), boardLock: rangeLock(b, "board"), exMod: b.exMod || 0, closeBonus: b.closeBonus || 0, runBonus: b.runBonus || 0, gunnersEye: hasTag(state, "Gunner's Eye"),
      lastExchange: b.lastExchange || null, lastClash: b.lastClash || null, lastStrike: b.lastStrike || null,
      board: b.board ? { clash: b.board.clash, meBoarding: b.board.meBoarding, sf: b.board.sfOutcome || null, only: !!b.boardOnly } : null,
      fleetOrder: b.fleetOrder, chaseMode: b.chase ? b.chase.mode : null,
      canPress: b.step === "press",
      orders: b.over ? [] : myFighters(state).filter(function (id) { return id !== "flagship"; }).map(function (id) { return orderChoices(state, b, id); }).filter(Boolean),
    };
    if (b.step === "position") v.check = positionCheck(state, b), v.openCheck = positionCheck(state, b, "far");
    if (b.step === "exchange") v.exchange = exchangeEdge(state, b);
    if (b.step === "grapple") v.check = grappleCheck(state, b);
    // The Decision's Board her shows the grapple's odds (B37), and Run its chase's.
    if (b.step === "decision" && en) { v.grappleCheck = grappleCheck(state, b); v.runCheck = runCheck(state, b); }
    if (b.script && en && !en.out) v.fleeNow = runCheck(state, b); // for a card that runs (the Rearguard's way out)
    if (b.step === "hunterChoice" && en) v.runCheck = runCheck(state, b);
    if (b.step === "repel") v.check = repelCheck(state, b);
    if (b.step === "chase" || b.step === "press") v.check = chaseCheck(state, b);
    if (b.step === "clash") v.actions = actions(state, b);
    if (b.step === "endure") v.check = { type: "Endure", dr: 2 };
    return v;
  }

  PC.combat = {
    openEvent: openEvent, surrendered: surrendered,
    rollEffect: rollEffect, prizeRung: prizeRung,
    _woundCaptain: woundCaptain, // for the tests (Bug Log B5)
    _knockOut: knockOut, // for the tests (#31)
    _loseGuns: loseGuns, _hitShown: hitShown, _chaseCheck: chaseCheck, // for the tests (pin 1-12)
    weatherParts: weatherParts,
    caBand: caBand, caName: caName, br: br, manned: manned, ship: ship, dreadBonus: dreadBonus, playerGunnery: playerGunnery,
    fleetSpeed: fleetSpeed, fleetCA: fleetCA, pairCA: pairCA, fleeChance: fleeChance, effResolve: effResolve,
    begin: begin, speedsIn: speedsIn, engage: engage, setTarget: setTarget, order: order, orderChoices: orderChoices, boldness: boldness, rangeLock: rangeLock, fleeMorale: fleeMorale, _merchantRoll: merchantRoll, _herRange: herRange, _isMerchant: isMerchant,
    hunterChoice: hunterChoice, doPosition: doPosition, doExchange: doExchange,
    decide: decide, doChase: doChase, press: press, doGrapple: doGrapple, doRepel: doRepel, doAction: doAction, grenade: grenade,
    doEndure: doEndure, startRound: startRound, settle: settle, view: view, actions: actions,
    setFleetOrder: function (state, game, o) { game.battle.fleetOrder = o === "sink" ? "sink" : "take"; },
    retarget: function (state, game, id) { var b = game.battle; if (b.step !== "retarget") throw new Error("Not the moment for that."); setTarget(state, game, id); startRound(state, game); },
    // exposed for tests
    _hit: hit, _crewLines: crewLines, _loseCrew: loseCrew, _strikeRoll: strikeRoll, _enemyIntent: enemyIntent, _clash: clash, _lead: lead,
  };
})();
