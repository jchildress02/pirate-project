/* Pirate Chronicle — drawing the screen: the minigames.
 *
 * Diving, the drinking contest and Liar's Dice.
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});
  var UI = PC.ui;
  var state; UI.follow(function (s) { state = s; });
  var rollBadge = UI.rollBadge, prose = UI.prose, chips = UI.chips, rbox = UI.rbox, OUTCOME = UI.OUTCOME,
    shape = UI.shape, esc = UI.esc, badge = UI.badge, diceLine = UI.diceLine, N = UI.N, opts = UI.opts, opt = UI.opt,
    gold = UI.gold, plural = UI.plural, dirtyName = UI.dirtyName, qstep = UI.qstep, markLog = UI.markLog,
    val = UI.val, qty = UI.qty, confirmFirst = UI.confirmFirst;

  // What a minigame roll is called in its result box (B22: "Size him up").
  var OP_NAME = { size: "Size him up", cheat: "The Cheat", grab: "Grab", quick: "Quick Dive", repair: "Repairs at sea", grapple: "The grapple", repel: "Repel boarders",
    chase: "The chase", show: "A show of force", position: "Position", strikeFirst: "Strike First", endure: "Hold on", drink: "Drink", strong: "The strong stuff", vote: "The vote" };
  // The latest move's lines, in the roll's color-coded box when a roll made
  // them (G4); the screen scrolls here (G1).
  // Battle text drops its PLACEHOLDER marks (#28 of the build 0.9 pins): the
  // author flags lines that don't work instead.
  function noPh(t) { return String(t || "").replace(/^PLACEHOLDER:\s*/, "").replace(/\[PLACEHOLDER\]\s*/g, ""); }

  // A check's name beside its line (3-19, 3-20 of the build 0.9 pins): no
  // leading "The" ("Clean Clash", not "Clean The clash"), and a strike roll
  // is just "Strike roll", so the tag stays on its line.
  function tagName(r) {
    var n = String(OP_NAME[r.op] || r.label || "");
    if (/^Strike roll/.test(n)) return "Strike roll";
    return n.replace(/^The (\w)/, function (m, c) { return c.toUpperCase(); });
  }

  function mgLatest(lines, v) {
    if (v && v.kind === "hunt") return UI.huntLatest(lines, v);
    var fresh = lines.slice(Math.min(UI.mgMark, lines.length)).filter(function (l) { return l; });
    var lr = v ? UI.freshRolls([v.lastRoll], lines)[0] || null : null;
    if (!fresh.length && !lr) return "";
    var key = "mg:" + (v ? v.kind : "") + ":" + lines.length + ":" + (lr ? lr.seq : 0);
    var inner = (lr ? rollBadge(lr.outcome, OP_NAME[lr.op] || lr.type) : "") + fresh.map(function (l) { return prose(l); }).join("") + (lr && lr.chips && lr.chips.length ? chips(lr.chips) : "") +
      rollList(v, lines);
    return rbox(lr ? lr.outcome : null, inner, key, "mglatest");
  }
  // N4 (§37.12): in a battle, every roll since the player's last move, one
  // line each: the roll, the outcome word, and what it did.
  var OUT_WORD = { clean: "Clean", partial: "Partial", setback: "Setback" };
  function rollList(v, lines) {
    if (!v || v.kind !== "hunt") return "";
    var rs = UI.freshRolls(v.rollList, lines);
    if (!rs.length) return "";
    return '<ul class="rolllist">' + rs.map(function (r) {
      var o = OUTCOME[r.outcome];
      return '<li><span class="tier ' + (o ? o[1] : "t-mid") + '">' + shape(o ? o[1] : "t-mid") + esc(OUT_WORD[r.outcome] || r.outcome) + "</span> " +
        "<b>" + esc(OP_NAME[r.op] || r.label) + "</b>" + (r.effect ? ": " + esc(r.effect) : "") + "</li>";
    }).join("") + "</ul>";
  }
  function mgLog(lines, hunt) {
    var old = lines.slice(0, Math.min(UI.mgMark, lines.length)).slice(-6);
    return old.length ? '<div class="mglog">' + old.map(function (l) { return l ? prose(hunt ? noPh(l) : l) : "<hr>"; }).join("") + "</div>" : "";
  }

  function gpips(n, max, cls) {
    var out = "";
    for (var i = 0; i < max; i++) out += '<i class="' + (i < n ? "on" : "") + '" data-gpip="' + i + '"></i>';
    return '<span class="gpips ' + (cls || "") + '">' + out + "</span>";
  }

  function mgPending(p) {
    if (!p) return "";
    return '<p class="you-chose">' + esc(p.type) + "</p>" + rbox(p.outcome, badge(p.outcome) + diceLine(p.roll), "pend:" + p.type + ":" + (p.roll && p.roll.dice ? p.roll.dice.join(",") : "")) +
      '<div class="actions"><button class="secondary" data-act="mgreroll">Reroll (' + esc(p.reroll) + ')</button><button class="primary" data-act="mgaccept">Accept it</button></div>';
  }

  function mgHead(line, title) { return '<div class="where" data-land="head">' + esc(line) + '</div><h2 class="title">' + esc(title) + "</h2>"; }

  function tavernWhere() {
    var nd = state.location ? N().nodeData(N().here(state)) : null;
    var pl = nd && nd.present && nd.present.places.tavern;
    return nd ? nd.name + " · " + (pl ? pl.heading : "The Tavern") : "The Tavern";
  }

  // Every game is laid out the same (build plan PR 10): the picture you play in
  // beside its words. On a phone: what you know, the picture, what you can do.
  // res: what came of the last move, above the picture (the dive, 1-24).
  function layout(side, know, scene, act, res) {
    return '<div class="gamegrid ' + side + '"><div class="gknow">' + know + "</div>" + (res != null ? '<div class="gside"><div class="gres">' + res + "</div>" + scene + "</div>" : scene) + '<div class="gdo">' + act + "</div></div>";
  }
  function minigamePanel() {
    var v = PC.minigames.view(state);
    if (v.kind === "hunt") v.hunt = v; // the hunt's own view rides on the minigame view
    return '<div class="mg-' + v.kind + '">' + ({ dive: divePanel, drink: drinkPanel, dice: dicePanel, hunt: UI.huntPanel })[v.kind](v) + "</div>";
  }

  // The dive (§41.10): the wreck, with Hull, Hold and Cabin to work.
  function divePanel(v) {
    var head = mgHead("Ocracoke · Lilyhook's Graveyard", v.title);
    var sel = UI.diveZone && v.zones.filter(function (z) { return z.id === UI.diveZone && z.left > 0; })[0];
    // P6: after a dive action the breath gauge lands at the top.
    var know = '<div class="gauges" data-anchor="dive"><div class="gauge"><span class="lbl">Breath · ' + v.breath + " of " + v.breathMax + "</span>" + gpips(v.breath, v.breathMax, "breath") + "</div></div>";
    // Grab, Scout and Surface sit right under the breath they cost, in view
    // whatever was picked (Playtest Pins 0.13, 1-19).
    if (!v.over && !v.pending) {
      know += '<div class="divedo">' + (sel ? '<div class="hotmenu"><p class="sc" style="margin:0 0 6px">The ' + esc(sel.name) + "</p>" + opts([
          opt({ act: "mgdive", attrs: 'data-op="grab" data-zone="' + sel.id + '" data-cost-breath="1"', label: "Grab", check: sel.assess, meta: "Clean costs 1 breath, partial 2, setback 2 and a hazard" }),
          opt({ act: "mgdive", attrs: 'data-op="scout" data-zone="' + sel.id + '" data-cost-breath="1"', label: "Scout", meta: "1 breath: see the next find, and the next grab here is one step easier" }),
        ]) + "</div>" : '<p class="note">Pick a part of the wreck to work.</p>') +
        '<div class="actions"><button class="secondary surface" data-act="mgdive" data-op="surface" data-ask="' + (v.breath >= 3 && v.zones.some(function (z) { return z.left > 0; }) ? v.breath : "") + '">Surface</button>' + (v.canQuick ? '<button class="secondary" data-act="mgquick">Quick Dive instead</button>' : "") + "</div></div>";
    }
    if (!v.over) know += '<p class="arms"><span class="lbl">In your arms</span>' + (v.haul && v.haul.length ? (v.haulSum || v.haul).map(esc).join(", ") : '<i class="faded">Nothing yet</i>') + "</p>";
    var res = mgLatest(v.log, v);
    var scene = UI.wreckScene(v, sel ? sel.id : null), act = "";
    if (v.pending) act = mgPending(v.pending);
    else if (v.over) {
      act = '<div class="h4">' + (v.blackout ? "What you kept" : "Your haul") + "</div>";
      // Summed like a reward (2-8): "8 treasure and 196 gold", items by name.
      var kept = ((v.blackout ? v.keptSum : v.haulSum) || v.kept || v.haul || []).map(function (k) { return { icon: /treasure|gold|coin/i.test(k) ? "treasure" : "item", text: k, ink: "mid" }; });
      var lost = (v.blackout ? (v.lostSum || []) : []).map(function (k) { return { icon: "item", html: "<s>" + esc(k) + "</s>" }; });
      act += kept.length || lost.length ? chips(kept.concat(lost)) : '<p class="note">Nothing.</p>';
      if (v.needsPot) act += '<p style="font-size:20px;margin:16px 0 10px">Where does the ' + gold(v.gold) + ' gold go?</p><div class="actions"><button class="primary" data-act="mgbank" data-pot="purse">Into your purse · ' + gold(v.gold) + "</button>" +
        '<button class="secondary" data-act="mgbank" data-pot="crew">Share it with the crew · ' + gold(v.gold) + "</button></div>";
      else if (v.beach) act += beachPicker(v.beach);
      else return head + layout("right", know, scene, act + '<div class="actions"><button class="primary" data-top="1" data-act="mgleave">Continue</button></div>', res);
      return head + layout("right", know, scene, act, res);
    }
    return head + layout("right", know, scene, act + mgLog(v.log), res);
  }

  // A full hold after a dive (ruled November 18): the player picks what
  // stays on the beach. Filled in with the default (cheapest goods, then
  // provisions, then treasure) to change as he likes.
  function beachPicker(bch) {
    var rows = [{ what: "provisions", label: "Provisions lots", n: state.provisions, dirty: false }];
    ["clean", "dirty"].forEach(function (k) { if (state.cargo.treasure[k]) rows.push({ what: "treasure", label: "Treasure", n: state.cargo.treasure[k], dirty: k === "dirty" }); });
    Object.keys(state.cargo.goods).forEach(function (g) {
      ["clean", "dirty"].forEach(function (k) { var n = state.cargo.goods[g][k]; if (n) rows.push({ what: g, label: g, n: n, dirty: k === "dirty" }); });
    });
    var planned = function (r) { var p = bch.plan.filter(function (x) { return x.what === r.what && !!x.dirty === r.dirty; })[0]; return p ? p.n : 0; };
    return '<div class="svc" data-result="beach"><h4>No room for it all</h4><p class="small">Your hold is ' + plural(bch.over, "slot") + " over. Choose what stays on the beach. Treasure packs five to a cargo slot.</p>" +
      '<table class="grid"><tr><th>Cargo</th><th>Aboard</th><th>Leave on the beach</th></tr>' + rows.map(function (r, i) {
        return "<tr><td>" + dirtyName(r.label, r.dirty) + "</td><td>" + r.n + "</td><td>" + (r.n ? qstep("q-beach-" + i, planned(r), r.n, 0) : "") +
          '<span hidden data-beach-row="' + i + '" data-what="' + esc(r.what) + '" data-dirty="' + (r.dirty ? 1 : 0) + '"></span></td></tr>';
      }).join("") + "</table>" +
      '<div class="actions"><button class="primary" data-act="beachleave">Leave these on the beach</button></div></div>';
  }
  UI.diveZone = null;

  // Under the Table (§41.6): him, his hands, your tankard and the rum.
  function drinkPanel(v) {
    var head = mgHead(tavernWhere() + " · Under the Table", v.opponent);
    var know = '<p class="small gmeta">' + esc(v.role) + (v.trait ? " · " + esc(v.trait) : "") + " · Round " + v.round + " · the tab " + v.tab + " gold</p>" +
      '<div class="gauges"><div class="gauge"><span class="lbl">Your Wits · ' + v.wits + " of " + v.witsMax + "</span>" + gpips(v.wits, v.witsMax) + "</div>" +
      '<div class="gauge"><span class="lbl">Him</span><span class="big">' + esc(v.state) + "</span>" + (v.tolerance ? '<span class="small"> · Tolerance ' + esc(v.tolerance) + "</span>" : "") + "</div></div>" + mgLatest(v.log, v);
    var scene = UI.drinkTable(v, UI.drinkSpot), act = "";
    if (v.pending) act = mgPending(v.pending);
    else if (v.offerOneMore) act = '<p class="notice">Heavy Drinker: another pirate wants a go. Play on with the Wits you have left, for another rumor?</p>' +
        '<div class="actions"><button class="secondary" data-act="mgonemore" data-yes="1">One more round</button><button class="primary" data-act="mgonemore" data-yes="0">Call it a night</button></div>';
    else if (!v.over) {
      var by = {};
      v.options.forEach(function (o) { by[o.op] = o; });
      var NOTE = { drink: "Clean costs no Wits, partial 1, setback 2 and a mishap", strong: "Counts as two drinks for him. Clean 0 Wits, partial 2, setback 3 and a mishap",
        size: "Once, before the first drink. Clean names his trait and Tolerance", mock: "One taunt a match: he drinks alone", lean: "One taunt a match: he drinks alone",
        throw: "Starts a brawl", callit: "A loss: you pay the tab" };
      var taunts = ["mock", "lean", "throw"].filter(function (k) { return by[k]; });
      var pick = UI.drinkSpot === "hands" ? taunts : UI.drinkSpot && by[UI.drinkSpot] ? [UI.drinkSpot] : [];
      if (v.mustStrong) act += '<p class="notice">The strong stuff, or call it a night.</p>';
      if (pick.length) {
        act += '<div class="hotmenu">' + opts(pick.map(function (k) {
          var o = by[k];
          return opt({ act: "mgdrink", attrs: 'data-op="' + o.op + '"', label: o.label, check: o.assess || null, meta: NOTE[o.op], opener: o.op === "throw" ? { kind: "flaw", name: "Hot-Tempered" } : null });
        })) + "</div>";
      } else act += '<p class="note">' + (taunts.length ? "Pick the tankard, the rum or his hands." : "Pick the tankard or the rum.") + "</p>";
      act += '<div class="actions">' + (by.size ? '<button class="secondary" data-act="mgdrink" data-op="size" title="' + esc(NOTE.size) + '">Size him up</button>' : "") +
        (by.callit ? '<button class="secondary" data-act="mgdrink" data-op="callit" title="' + esc(NOTE.callit) + '">Call it a night</button>' : "") + "</div>";
    } else {
      var r = v.result || {}, list = [];
      if (r.tab) list.push({ icon: "gold", text: "You paid the " + r.tab + "-gold tab", ink: "mid" });
      if (r.lead) list.push({ icon: "lead", text: "A new lead · Journal updated", ink: "oxblood" });
      if (r.rumor) list.push({ icon: "rumor", text: "Added to your Rumors." });
      if (r.item) list.push({ icon: "item", text: "Found: " + r.item });
      if (r.hangover) list.push({ icon: "cond", text: "Hangover until next season", ink: "bad" });
      return head + layout("left", know, scene, '<div class="h4">' + (r.won ? "You won" : r.how === "draw" ? "A draw" : "You lost") + "</div>" + chips(list) +
        '<div class="actions"><button class="primary" data-top="1" data-act="mgleave">Continue</button></div>' + mgLog(v.log));
    }
    return head + layout("left", know, scene, act + mgLog(v.log));
  }
  UI.drinkSpot = null;

  // ---- The prize hunt (§22.3, §22.10, §38.5; Milestone 5) ----
  // The rules are in js/hunt.js and js/combat.js; this draws them.

  var CA_INK = { "3": "t-good", "2": "t-good", "1": "t-good", "0": "t-mid", "-1": "t-bad", "-2": "t-bad", "-3": "t-bad", "-4": "t-bad" };
  function caWord(b) { return '<span class="tier ' + (CA_INK[String(b)] || "t-mid") + '">' + shape(CA_INK[String(b)] || "t-mid") + esc(PC.combat.caName(b)) + "</span>"; }

  // The stake he's typed stays while he sizes the man up, and for the next game (Playtest Pins 0.15, 2-11).
  var stake = null;
  function stakeBox(v, most) { return Math.max(v.stakes[0], Math.min(most, stake == null ? v.stakes[0] : stake)); }
  function keepStake() { var b = document.getElementById("q-stake"); if (b) stake = Math.floor(Number(b.value)) || null; }

  // Liar's Dice (§41.6): the round table, "at least [n] showing [face]".
  function dicePanel(v) {
    var head = mgHead(tavernWhere() + " · Liar's Dice", v.opponent);
    // No cap on games a sitting (B21): games played and the running tally.
    var know = '<p class="small gmeta">' + plural(v.games, "game") + " played · won " + v.won + ", lost " + v.lost + " · net " + (v.net >= 0 ? "+" : "−") + Math.abs(v.net) + " gold" + (v.round ? " · <b>" + v.round.stake + " gold a side</b>" : "") + "</p>";
    var scene = UI.diceTable(v), g = v.round, put = function (k, a) { return head + layout("left", know + (k || ""), scene, a); };
    if (v.pending) return put("", mgPending(v.pending) + mgLog(v.log));
    if (!g) {
      var html = "";
      if (v.over) return put(mgLatest(v.log, v), '<div class="actions"><button class="primary" data-top="1" data-act="mgleave">Leave the table</button></div>' + mgLog(v.log));
      if (v.canSize) html += opts([opt({ act: "mgsize", label: "Size him up", check: v.sizeAssess, meta: "Once a sitting" })]);
      if (v.canStart) {
        // The stake stepper moves in fives (B24).
        var smax = Math.min(v.stakes[1], Math.floor(v.purse));
        smax = v.stakes[0] + Math.floor((smax - v.stakes[0]) / v.stakeStep) * v.stakeStep;
        html += '<div class="svc"><h4>The stake</h4><div class="buyrow">' + qstep("q-stake", stakeBox(v, smax), smax, v.stakes[0], v.stakes[1] > 200, v.stakeStep) +
          '<button class="primary" data-act="mgstake" data-for="q-stake">Play a game</button></div><p class="note">Stake ' + v.stakes[0] + "-" + v.stakes[1] + " gold from your purse; the winner takes both stakes.</p></div>";
      }
      return put(mgLatest(v.log, v), html + '<div class="actions"><button class="secondary" data-act="mgstop" data-top="1">Leave the table</button></div>' + mgLog(v.log));
    }
    var said = g.history.length ? '<div class="mglog bids">' + g.history.slice(-5).map(function (h) { return "<p>" + esc(h) + "</p>"; }).join("") + "</div>" : "";
    if (g.over) return put(said, '<p class="notice" data-result="dice-end:' + v.games + '">' + (g.caught ? (g.caughtWhy === "marks" ? "Second mark: he's had enough. " : "Setback: he saw it. ") + "Caught cheating: the pot is his, and the pirates think less of you." : g.won ? "You take the pot: " + g.stake * 2 + " gold." : "He takes the pot.") + "</p>" +
        '<div class="actions"><button class="primary" data-top="1" data-act="mgclosegame">Continue</button></div>');
    if (g.revealed) return put(said, '<div class="actions"><button class="primary" data-act="mgnextround">Next round</button></div>');
    // The smallest legal raise opens the stepper and faces.
    var q = g.bid ? g.bid.q : 1, f = g.bid ? Math.min(6, g.bid.f + 1) : 1;
    if (g.bid && g.bid.f >= 6) { q += 1; f = 1; }
    var act = '<div class="svc yourbid"><h4>Your bid</h4><div class="buyrow"><span>At least</span>' + qstep("bid-q", q, g.total, 1) + '</div><div class="buyrow"><span>showing</span><input type="hidden" id="bid-f" value="' + f + '"><span class="faces">' + [1, 2, 3, 4, 5, 6].map(function (n) {
        return '<button type="button" class="' + (n === f ? "on" : "") + '" data-face="' + n + '" aria-label="' + n + '">' + UI.gameDie(n, "sm") + "</button>";
      }).join("") + "</span></div>" +
      '<div class="actions"><button class="primary" data-act="mgbid">' + (g.bid ? "Raise" : "Bid") + "</button>" + (g.bid ? '<button class="primary liar" data-act="mgliar">Liar!</button>' : "") + "</div></div>";
    // Cheating, made clear (B25): what each outcome does, and the marks.
    var marks = v.marks || 0;
    var susp = '<span class="susp" title="Suspicion: ' + marks + ' of 2 marks. Two and you\'re caught.">' + [0, 1].map(function (i) { return '<i class="' + (i < marks ? "on" : "") + '"></i>'; }).join("") + "</span>";
    if (!g.cheated) {
      act += '<details class="svc"><summary class="sc" style="cursor:pointer;color:var(--faded)">Cheat: peek under his cup (once a game) · suspicion ' + susp + " " + marks + " of 2</summary>" +
        opts([opt({ act: "nop", label: "Peek at a die", check: v.cheatAssess, meta: "Clean: you see the die, and he's none the wiser. Partial: you see it, but he's suspicious: a suspicion mark (two marks and you're caught). Setback: caught at once: the pot and Standing with the pirates are lost." })]) +
        '<div class="actions">' + g.his.map(function (d, i) { return '<button class="secondary" data-act="mgcheat" data-i="' + i + '">Die ' + (i + 1) + "</button>"; }).join("") + "</div></details>";
    } else if (marks) act += '<p class="small">Suspicion ' + susp + " " + marks + " of 2: one more mark and you're caught.</p>";
    // Leaving mid-game forfeits the stake: a warning first (B26, G7).
    return put(said, act + '<div class="actions"><button class="secondary" data-act="mgstop" data-midgame="1">Leave the table</button></div>');
  }

  // ---- What the buttons do ----

  UI.handle({
    // ---- The minigames (§18) ----
    "drink": function () { UI.drinkSpot = null; UI.mgMark = 0; PC.drinking.start(state); },
    "dice": function () { UI.mgMark = 0; stake = null; PC.liarsdice.start(state); },
    "divewreck": function (el) { UI.diveZone = null; UI.mgMark = 0; PC.salvage.startGraveyardDive(state, el.dataset.wreck, false); },
    "divequick": function (el) { UI.diveZone = null; UI.mgMark = 0; PC.salvage.startGraveyardDive(state, el.dataset.wreck, true); },
    "miranda": function () { UI.diveZone = null; UI.mgMark = 0; PC.salvage.retryMiranda(state); },
    "divezone": function (el) { UI.diveZone = el.dataset.zone; },
    "drinkspot": function (el) { UI.drinkSpot = UI.drinkSpot === el.dataset.spot ? null : el.dataset.spot; },
    "mgdive": function (el) {
      // Coming up with breath to spare is asked first (Playtest Pins 0.15, 2-2).
      if (el.dataset.ask && confirmFirst(el, "Surface already?", "You have " + el.dataset.ask + " breaths left, and there's more down here. Once you surface, the dive is over.", "Surface")) return;
      markLog(); PC.salvage.act(state, el.dataset.op, el.dataset.zone); },
    "beachleave": function () {
      var picks = [];
      UI.root.querySelectorAll("[data-beach-row]").forEach(function (sp) {
        picks.push({ what: sp.dataset.what, dirty: sp.dataset.dirty === "1", n: val("q-beach-" + sp.dataset.beachRow) });
      });
      markLog();
      PC.salvage.leaveOnBeach(state, state.minigame, picks);
    },
    "mgquick": function () { markLog(); PC.salvage.quickDive(state); },
    "mgbank": function (el) { PC.salvage.bank(state, state.minigame, el.dataset.pot); },
    "mgdrink": function (el) { markLog(); PC.drinking.act(state, el.dataset.op); UI.drinkSpot = null; },
    "mgonemore": function (el) { markLog(); PC.drinking.oneMore(state, el.dataset.yes === "1"); },
    "mgreroll": function () { PC.minigames.reroll(state); },
    "mgaccept": function () { PC.minigames.settle(state); },
    "mgleave": function () { UI.diveZone = null; UI.drinkSpot = null; PC.minigames.leave(state); },
    "mgsize": function () { keepStake(); markLog(); PC.liarsdice.sizeUp(state); },
    "mgstake": function (el) { keepStake(); markLog(); PC.liarsdice.newGame(state, qty(el)); },
    "mgbid": function () { markLog(); PC.liarsdice.bid(state, Number(document.getElementById("bid-q").value), Number(document.getElementById("bid-f").value)); },
    "mgliar": function () { markLog(); PC.liarsdice.callLiar(state); },
    "mgcheat": function (el) { markLog(); PC.liarsdice.cheat(state, Number(el.dataset.i)); },
    "mgnextround": function () { markLog(); PC.liarsdice.nextRound(state); },
    "mgclosegame": function () { markLog(); PC.liarsdice.closeGame(state); },
    // Leave the table in one click between games; mid-game, warn first:
    // the stake on the table is forfeit (B26, G7).
    "mgstop": function (el) {
      var g = state.minigame && state.minigame.round;
      if (g && !g.over) {
        if (confirmFirst(el, "Leave mid-game?", "Leave now and you forfeit the " + g.stake + " gold on the table.", "Forfeit and leave")) return;
        PC.liarsdice.stop(state, true);
      } else { markLog(); PC.liarsdice.stop(state); }
      UI.diveZone = null; UI.drinkSpot = null;
      PC.minigames.leave(state);
    },
  });

  // For the files after this one.
  Object.assign(UI, { minigamePanel: minigamePanel, OUT_WORD: OUT_WORD, tagName: tagName, noPh: noPh, mgHead: mgHead,
    mgLatest: mgLatest, mgPending: mgPending, mgLog: mgLog, caWord: caWord });
})();
