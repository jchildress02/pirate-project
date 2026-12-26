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
    var lr = v && v.lastRoll && v.lastRoll.logAt >= UI.mgMark && v.lastRoll.logAt <= lines.length ? v.lastRoll : null;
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
    var rs = (v.rollList || []).filter(function (r) { return r.logAt >= UI.mgMark && r.logAt <= lines.length; });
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

  function minigamePanel() {
    var v = PC.minigames.view(state);
    if (v.kind === "hunt") v.hunt = v; // the hunt's own view rides on the minigame view
    return '<div class="mg-' + v.kind + '">' + ({ dive: divePanel, drink: drinkPanel, dice: dicePanel, hunt: UI.huntPanel })[v.kind](v) + "</div>";
  }

  // The dive (§41.10): the clickable wreck with Hull, Hold and Cabin.
  var ZONE_POS = { hull: "left:5%;top:44%;width:28%;height:40%", hold: "left:37%;top:52%;width:28%;height:38%", cabin: "left:68%;top:28%;width:27%;height:40%" };

  function divePanel(v) {
    var html = mgHead("Ocracoke · Lilyhook's Graveyard", v.title) +
      // P6: after a dive action the breath gauge lands at the top.
      '<div class="gauges" data-anchor="dive"><div class="gauge"><span class="lbl">Breath</span>' + gpips(v.breath, v.breathMax, "breath") + ' <span class="small">' + v.breath + " of " + v.breathMax + "</span></div></div>";
    if (!v.over && v.haul && v.haul.length) html += '<p class="small" style="margin:0 0 6px"><b>In your arms:</b> ' + (v.haulSum || v.haul).map(esc).join(", ") + "</p>";
    html += mgLatest(v.log, v);
    if (v.pending) return html + mgPending(v.pending) + mgLog(v.log);
    if (!v.over) {
      var sel = UI.diveZone && v.zones.filter(function (z) { return z.id === UI.diveZone; })[0];
      html += '<div class="hotframe">' + v.zones.map(function (z) {
        var pos = ZONE_POS[z.id] || "left:10%;top:10%;width:25%;height:30%";
        return '<button class="hot' + (z.left <= 0 ? " off" : "") + (sel && sel.id === z.id ? " lit" : "") + '" style="' + pos + '" data-act="divezone" data-zone="' + z.id + '"' + (z.left <= 0 ? " disabled" : "") + ">" +
          esc(z.name) + '<span class="sub">' + (z.left > 0 ? z.left + " left" : "Picked clean") + (z.scouted ? "<br>next: " + esc(z.scouted) : "") + "</span></button>";
      }).join("") + '<span class="framelabel">Woodcut · a ' + esc(v.wreckType || "wreck") + " cutaway · 16 : 10 · 1600 × 1000</span></div>";
      if (sel && sel.left > 0) {
        html += '<div class="hotmenu"><p class="sc" style="margin:0 0 6px">The ' + esc(sel.name) + "</p>" + opts([
          opt({ act: "mgdive", attrs: 'data-op="grab" data-zone="' + sel.id + '" data-cost-breath="1"', label: "Grab", check: sel.assess, meta: "Clean costs 1 breath, partial 2, setback 2 and a hazard" }),
          opt({ act: "mgdive", attrs: 'data-op="scout" data-zone="' + sel.id + '" data-cost-breath="1"', label: "Scout", meta: "1 breath: see the next find, and the next grab here is one step easier" }),
        ]) + "</div>";
      } else html += '<p class="note">Pick a part of the wreck to work.</p>';
      html += '<div class="actions"><button class="primary" data-act="mgdive" data-op="surface">Surface</button>' + (v.canQuick ? '<button class="secondary" data-act="mgquick">Quick Dive instead</button>' : "") + "</div>";
      return html + mgLog(v.log);
    }
    html += '<div class="h4" style="max-width:680px">' + (v.blackout ? "What you kept" : "Your haul") + "</div>";
    // Summed like a reward (2-8): "8 treasure and 196 gold", items by name.
    var kept = ((v.blackout ? v.keptSum : v.haulSum) || v.kept || v.haul || []).map(function (k) { return { icon: /treasure|gold|coin/i.test(k) ? "treasure" : "item", text: k, ink: "mid" }; });
    var lostList = v.blackout ? (v.lostSum || []) : [];
    var lost = lostList.map(function (k) { return { icon: "item", html: "<s>" + esc(k) + "</s>" }; });
    html += kept.length || lost.length ? chips(kept.concat(lost)) : '<p class="note">Nothing.</p>';
    if (v.needsPot) {
      return html + '<p style="font-size:20px;margin:16px 0 10px">Where does the ' + gold(v.gold) + ' gold go?</p><div class="actions"><button class="primary" data-act="mgbank" data-pot="purse">Into your purse · ' + gold(v.gold) + "</button>" +
        '<button class="secondary" data-act="mgbank" data-pot="crew">Share it with the crew · ' + gold(v.gold) + "</button></div>";
    }
    if (v.beach) return html + beachPicker(v.beach);
    return html + '<div class="actions"><button class="primary" data-top="1" data-act="mgleave">Continue</button></div>';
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
    return '<div class="svc" data-result="beach"><h4>No room for it all</h4><p class="small">Your hold is ' + plural(bch.over, "slot") + " over. Choose what stays on the beach. Treasure packs five units to a slot.</p>" +
      '<table class="grid"><tr><th>Cargo</th><th>Aboard</th><th>Leave on the beach</th></tr>' + rows.map(function (r, i) {
        return "<tr><td>" + dirtyName(r.label, r.dirty) + "</td><td>" + r.n + "</td><td>" + (r.n ? qstep("q-beach-" + i, planned(r), r.n, 0) : "") +
          '<span hidden data-beach-row="' + i + '" data-what="' + esc(r.what) + '" data-dirty="' + (r.dirty ? 1 : 0) + '"></span></td></tr>';
      }).join("") + "</table>" +
      '<div class="actions"><button class="primary" data-act="beachleave">Leave these on the beach</button></div></div>';
  }
  UI.diveZone = null;

  // Under the Table (§41.6): the hotspot table.
  function drinkPanel(v) {
    var html = mgHead(tavernWhere() + " · Under the Table", v.opponent) +
      '<p class="small">Round ' + v.round + " · the tab " + v.tab + " gold</p>" +
      '<div class="namecard"><b style="font-size:22px">' + esc(v.opponent) + '</b><span class="role">' + esc(v.role) + "</span>" + (v.trait ? '<span class="traits">' + esc(v.trait) + "</span>" : "") + "</div>" +
      '<div class="gauges"><div class="gauge"><span class="lbl">Your Wits</span>' + gpips(v.wits, v.witsMax) + "</div>" +
      '<div class="gauge"><span class="lbl">Him</span><span class="big">' + esc(v.state) + "</span>" + (v.tolerance ? '<span class="small"> · Tolerance ' + esc(v.tolerance) + "</span>" : "") + "</div></div>";
    html += mgLatest(v.log, v);
    if (v.pending) return html + mgPending(v.pending) + mgLog(v.log);
    if (v.offerOneMore) {
      return html + mgLog(v.log) + '<p class="notice">Heavy Drinker: another pirate wants a go. Play on with the Wits you have left, for another rumor?</p>' +
        '<div class="actions"><button class="secondary" data-act="mgonemore" data-yes="1">One more round</button><button class="primary" data-act="mgonemore" data-yes="0">Call it a night</button></div>';
    }
    if (!v.over) {
      var by = {};
      v.options.forEach(function (o) { by[o.op] = o; });
      var NOTE = { drink: "Clean costs no Wits, partial 1, setback 2 and a mishap", strong: "Counts as two drinks for him. Clean 0 Wits, partial 2, setback 3 and a mishap",
        size: "Once, before the first drink. Clean names his trait and Tolerance", mock: "One taunt a match: he drinks alone", lean: "One taunt a match: he drinks alone",
        throw: "Starts a brawl", callit: "A loss: you pay the tab" };
      var spot = function (op, pos, label) {
        var o = by[op];
        return '<button class="hot' + (o ? "" : " off") + (UI.drinkSpot === op ? " lit" : "") + '" style="' + pos + '" data-act="drinkspot" data-spot="' + op + '"' + (o ? "" : " disabled") + ">" + label + "</button>";
      };
      var taunts = ["mock", "lean", "throw"].filter(function (k) { return by[k]; });
      html += '<div class="hotframe">' + spot("drink", "left:12%;top:38%;width:22%;height:34%", "The Tankard<span class=\"sub\">drink</span>") +
        spot("strong", "left:42%;top:30%;width:18%;height:44%", "The Rum Bottle<span class=\"sub\">the strong stuff</span>") +
        '<button class="hot' + (taunts.length ? "" : " off") + (UI.drinkSpot === "hands" ? " lit" : "") + '" style="left:66%;top:8%;width:28%;height:26%" data-act="drinkspot" data-spot="hands"' + (taunts.length ? "" : " disabled") + '>His Hands<span class="sub">taunt him</span></button>' +
        '<span class="framelabel">Woodcut · the drinking table · 16 : 10 · 1600 × 1000</span></div>';
      if (v.mustStrong) html += '<p class="notice">The strong stuff, or call it a night.</p>';
      var pick = UI.drinkSpot === "hands" ? taunts : UI.drinkSpot && by[UI.drinkSpot] ? [UI.drinkSpot] : [];
      if (pick.length) {
        html += '<div class="hotmenu">' + opts(pick.map(function (k) {
          var o = by[k];
          return opt({ act: "mgdrink", attrs: 'data-op="' + o.op + '"', label: o.label, check: o.assess || null, meta: NOTE[o.op], opener: o.op === "throw" ? { kind: "flaw", name: "Hot-Tempered" } : null });
        })) + "</div>";
      }
      html += '<div class="actions">' + (by.size ? '<button class="secondary" data-act="mgdrink" data-op="size">Size him up</button>' : "") +
        (by.callit ? '<button class="secondary" data-act="mgdrink" data-op="callit">Call it a night</button>' : "") + "</div>";
      return html + mgLog(v.log);
    }
    var r = v.result || {};
    var list = [];
    if (r.tab) list.push({ icon: "gold", text: "You paid the " + r.tab + "-gold tab", ink: "mid" });
    if (r.lead) list.push({ icon: "lead", text: "A new lead · Journal updated", ink: "oxblood" });
    if (r.rumor) list.push({ icon: "rumor", text: "Added to your Rumors." });
    if (r.item) list.push({ icon: "item", text: "Found: " + r.item });
    if (r.hangover) list.push({ icon: "cond", text: "Hangover until next season", ink: "bad" });
    return html + mgLog(v.log) + '<div class="h4" style="max-width:680px">' + (r.won ? "You won" : r.how === "draw" ? "A draw" : "You lost") + "</div>" + chips(list) +
      '<div class="actions"><button class="primary" data-top="1" data-act="mgleave">Continue</button></div>';
  }
  UI.drinkSpot = null;

  // ---- The prize hunt (§22.3, §22.10, §38.5; Milestone 5) ----
  // The rules are in js/hunt.js and js/combat.js; this draws them.

  var CA_INK = { "3": "t-good", "2": "t-good", "1": "t-good", "0": "t-mid", "-1": "t-bad", "-2": "t-bad", "-3": "t-bad", "-4": "t-bad" };
  function caWord(b) { return '<span class="tier ' + (CA_INK[String(b)] || "t-mid") + '">' + shape(CA_INK[String(b)] || "t-mid") + esc(PC.combat.caName(b)) + "</span>"; }

  // Liar's Dice (§41.6): drawn dice, cups, a bid stepper and tappable faces.
  var PIPS = { 1: [[50, 50]], 2: [[28, 28], [72, 72]], 3: [[26, 26], [50, 50], [74, 74]], 4: [[28, 28], [72, 28], [28, 72], [72, 72]], 5: [[26, 26], [74, 26], [50, 50], [26, 74], [74, 74]], 6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]] };
  function die(n, cls) {
    if (!n) return '<svg class="die ' + (cls || "") + '" viewBox="0 0 100 100" aria-label="A hidden die"><path d="M18 88L28 22Q50 10 72 22L82 88Z" fill="#5e4528" stroke="#2a1c10" stroke-width="3"/><ellipse cx="50" cy="88" rx="32" ry="7" fill="#4a3418"/></svg>';
    return '<svg class="die ' + (cls || "") + '" viewBox="0 0 100 100" aria-label="' + n + '"><rect x="6" y="6" width="88" height="88" rx="16" fill="#f3e9cf" stroke="#2a1c10" stroke-width="4"/>' +
      PIPS[n].map(function (p) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="9" fill="#2a1c10"/>'; }).join("") + "</svg>";
  }

  function dicePanel(v) {
    // The opponent's name card, smaller (B20).
    var html = '<div class="where">' + esc(tavernWhere()) + ' · Liar\'s Dice</div><h2 class="title smallname">' + esc(v.opponent) + "</h2>";
    // No cap on games a sitting (B21): games played and the running tally.
    var board = '<div class="scoreboard"><p class="sc" style="margin:0 0 4px">The scoreboard</p>' + plural(v.games, "game") + " played<br>Won " + v.won + " · lost " + v.lost +
      "<br>Net " + (v.net >= 0 ? "+" : "−") + Math.abs(v.net) + " gold<br>Your purse " + gold(v.purse) + "</div>";
    if (v.pending) return html + mgLog(v.log) + mgPending(v.pending);
    var g = v.round;
    if (!g) {
      html += '<div class="dicetable"><div class="felt"><span class="framelabel" style="position:static">Woodcut · the dice table, top-down · 16 : 10 · 1600 × 1000</span></div>' + board + "</div>" + mgLatest(v.log, v) + mgLog(v.log);
      if (v.over) return html + '<div class="actions"><button class="primary" data-top="1" data-act="mgleave">Leave the table</button></div>';
      var list = [];
      if (v.canSize) list.push(opt({ act: "mgsize", label: "Size him up", check: v.sizeAssess, meta: "Once a sitting" }));
      html += opts(list);
      if (v.canStart) {
        // The stake stepper moves in fives (B24).
        var smax = Math.min(v.stakes[1], Math.floor(v.purse));
        smax = v.stakes[0] + Math.floor((smax - v.stakes[0]) / v.stakeStep) * v.stakeStep;
        html += '<div class="svc"><h4>The stake</h4><div class="buyrow">' + qstep("q-stake", v.stakes[0], smax, v.stakes[0], false, v.stakeStep) +
          '<button class="primary" data-act="mgstake" data-for="q-stake">Play a game</button></div><p class="note">Stake ' + v.stakes[0] + "-" + v.stakes[1] + " gold from your purse; the winner takes both stakes.</p></div>";
      }
      return html + '<div class="actions"><button class="secondary" data-act="mgstop" data-top="1">Leave the table</button></div>';
    }
    var bidHtml = g.bid ? '<span class="bidbox">' + g.bid.q + " × " + die(g.bid.f, "sm") + "</span>" : '<span class="bidbox" style="font-size:18px">You open the bidding</span>';
    html += '<div class="dicetable"><div class="felt"><div class="cupsrow">' + g.his.map(function (d) { return die(d); }).join("") + '</div><div style="text-align:center">' + bidHtml +
      '<div class="small" style="margin-top:4px">' + g.total + " dice on the table</div></div>" +
      '<div class="cupsrow">' + g.mine.map(function (d) { return die(d); }).join("") + "</div></div>" + board + "</div>";
    if (g.history.length) html += '<div class="mglog">' + g.history.slice(-6).map(function (h) { return "<p>" + esc(h) + "</p>"; }).join("") + "</div>";
    if (g.over) {
      return html + '<p class="notice" data-result="dice-end:' + v.games + '">' + (g.caught ? (g.caughtWhy === "marks" ? "Second mark: he's had enough. " : "Setback: he saw it. ") + "Caught cheating: the pot is his, and the pirates think less of you." : g.won ? "You take the pot: " + g.stake * 2 + " gold." : "He takes the pot.") + "</p>" +
        '<div class="actions"><button class="primary" data-top="1" data-act="mgclosegame">Continue</button></div>';
    }
    if (g.revealed) return html + '<div class="actions"><button class="primary" data-act="mgnextround">Next round</button></div>';
    // The smallest legal raise opens the stepper and faces.
    var q = g.bid ? g.bid.q : 1, f = g.bid ? Math.min(6, g.bid.f + 1) : 1;
    if (g.bid && g.bid.f >= 6) { q += 1; f = 1; }
    html += '<div class="svc"><h4>Your bid</h4><div class="buyrow"><span class="small">At least</span>' + qstep("bid-q", q, g.total, 1) +
      '<span class="small">showing</span><input type="hidden" id="bid-f" value="' + f + '"><span class="faces">' + [1, 2, 3, 4, 5, 6].map(function (n) {
        return '<button type="button" class="' + (n === f ? "on" : "") + '" data-face="' + n + '" aria-label="' + n + '">' + die(n, "sm") + "</button>";
      }).join("") + "</span></div>" +
      '<div class="actions"><button class="primary" data-act="mgbid">Bid</button>' + (g.bid ? '<button class="secondary" data-act="mgliar">Call Liar!</button>' : "") + "</div></div>";
    // Cheating, made clear (B25): what each outcome does, and the marks.
    var marks = v.marks || 0;
    var susp = '<span class="susp" title="Suspicion: ' + marks + ' of 2 marks. Two and you\'re caught.">' + [0, 1].map(function (i) { return '<i class="' + (i < marks ? "on" : "") + '"></i>'; }).join("") + "</span>";
    if (!g.cheated) {
      html += '<details class="svc"><summary class="sc" style="cursor:pointer;color:var(--faded)">Cheat: peek under his cup (once a game) · suspicion ' + susp + " " + marks + " of 2</summary>" +
        opts([opt({ act: "nop", label: "Peek at a die", check: v.cheatAssess, meta: "Clean: you see the die, and he's none the wiser. Partial: you see it, but he's suspicious: a suspicion mark (two marks and you're caught). Setback: caught at once: the pot and Standing with the pirates are lost." })]) +
        '<div class="actions">' + g.his.map(function (d, i) { return '<button class="secondary" data-act="mgcheat" data-i="' + i + '">Die ' + (i + 1) + "</button>"; }).join("") + "</div></details>";
    } else if (marks) html += '<p class="small">Suspicion ' + susp + " " + marks + " of 2: one more mark and you're caught.</p>";
    // Leaving mid-game forfeits the stake: a warning first (B26, G7).
    html += '<div class="actions"><button class="secondary" data-act="mgstop" data-midgame="1">Leave the table</button></div>';
    return html;
  }

  // ---- What the buttons do ----

  UI.handle({
    // ---- The minigames (§18) ----
    "drink": function () { UI.drinkSpot = null; UI.mgMark = 0; PC.drinking.start(state); },
    "dice": function () { UI.mgMark = 0; PC.liarsdice.start(state); },
    "divewreck": function (el) { UI.diveZone = null; UI.mgMark = 0; PC.salvage.startGraveyardDive(state, el.dataset.wreck, false); },
    "divequick": function (el) { UI.diveZone = null; UI.mgMark = 0; PC.salvage.startGraveyardDive(state, el.dataset.wreck, true); },
    "miranda": function () { UI.diveZone = null; UI.mgMark = 0; PC.salvage.retryMiranda(state); },
    "divezone": function (el) { UI.diveZone = el.dataset.zone; },
    "drinkspot": function (el) { UI.drinkSpot = UI.drinkSpot === el.dataset.spot ? null : el.dataset.spot; },
    "mgdive": function (el) { markLog(); PC.salvage.act(state, el.dataset.op, el.dataset.zone); },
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
    "mgsize": function () { markLog(); PC.liarsdice.sizeUp(state); },
    "mgstake": function (el) { markLog(); PC.liarsdice.newGame(state, qty(el)); },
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
