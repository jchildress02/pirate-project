/* Pirate Chronicle — the simulated captain in a sea battle (build 0.14, PR 3A).
 * One captain for every simulator, so a change to the battle's steps is made
 * once. He plays simply: read his numbers as a direction, not exact odds.
 *
 * step(PC, state, game, battleView, opts) makes one choice.
 *   opts.plan   "rush"    close in and fire grape, then board
 *               "soften"  close on merchants; hold Far with round shot against
 *                         anyone else until half her guns are gone (default)
 *               "round"   never close by choice
 *   opts.board  the share of her crew he wants before boarding (default 0.75)
 *   opts.hull   he runs below this share of his hull (default 0.6)
 *   opts.men    ... or this share of his crew (default 0.5)
 *   opts.fight  the worst odds he'll fight a hunter at (default 0)
 *   opts.press  presses a chase (default true)
 *   opts.never  never runs (matchup tests)
 *   opts.count  called with "clash" and "boarding"
 */
"use strict";
module.exports = { step: function (PC, s, g, bv, opts) {
  opts = opts || {};
  var B = function () { return PC.hunt.battle.apply(null, [s, g].concat([].slice.call(arguments))); };
  var count = opts.count || function () {};
  var up = bv.enemies.filter(function (e) { return !e.out; });
  var en = bv.enemies.filter(function (e) { return e.id === bv.target && !e.out; })[0] || up[0];
  var rec = en && g.battle.enemies.filter(function (e) { return e.id === en.id; })[0];
  var me = bv.mine[0], ratio = en ? me.crew / Math.max(1, en.crew) : 1, plan = opts.plan || "soften";
  var wantBoard = ratio >= (opts.board || 0.75) || (en && en.hull < en.hullMax / 2 && ratio >= 0.5);
  var merchant = rec && rec.role === "Trade" && !rec.hunter && rec.flag !== "Pirate";
  var tame = rec && rec.guns <= 0.5 * (rec.startGuns || rec.guns || 1);
  var close = plan === "rush" || (plan === "soften" && (merchant || tame));
  switch (bv.step) {
    case "setup": return B("engage");
    case "hunterChoice": return B("hunterChoice", opts.never || bv.fleetCA >= (opts.fight || 0) ? "fight" : "flee");
    case "chase": return B("doChase");
    case "press": return B("press", opts.press !== false);
    case "position": return B("doPosition", close ? "close" : "far");
    case "exchange": return B("doExchange", bv.range === "close" && (wantBoard || plan === "rush") && plan !== "round" ? "grape" : "round");
    case "decision":
      var fl = PC.combat.ship(s, g.battle, "flagship");
      if (!opts.never && (me.hull < (opts.hull || 0.6) * me.hullMax || me.crew < (opts.men || 0.5) * fl.startCrew)) return B("decide", "flee");
      return B("decide", wantBoard && !bv.boardLock ? "board" : "fire");
    case "grapple": return B("doGrapple");
    case "repel": return B("doRepel");
    case "grenade": return B("grenade", true);
    case "clash":
      count("clash"); if (bv.board && bv.board.clash === 0) count("boarding");
      var acts = bv.actions.filter(function (a) { return !a.lock; });
      // A Wounded captain heeds the warning: a second wound can kill him.
      var safe = acts.filter(function (a) { return !a.warn; }); if (safe.length) acts = safe;
      var of = function (id) { return acts.filter(function (a) { return a.id === id; })[0]; };
      // Demand Surrender or the duel can end it at once: he takes the likelier
      // when his edge is good, and otherwise leads (or rallies, Wounded).
      var edge = function (a) { return PC.checks.assess(s, a.check, { conditions: ["Battle"].concat(a.check.cond || []) }).edge; };
      var end = [of("demand"), of("duel")].filter(Boolean).map(function (a) { return { a: a, e: edge(a) }; }).sort(function (x, y) { return y.e - x.e; })[0];
      if (end && end.e >= (opts.end == null ? 0 : opts.end)) return B("doAction", end.a.id);
      return B("doAction", (of("lead") || of("rally") || of("hold") || acts[0]).id);
    case "retarget": return B("retarget", up[0].id);
    case "endure": return B("doEndure");
  }
  throw new Error("battle stuck at " + bv.step);
} };
