/* Pirate Chronicle — drawing the screen: the hunt and sea battles.
 *
 * Sightings, the chase, battles, boarding, the prize and the scripted sea battles' screens.
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});
  var UI = PC.ui;
  var state; UI.follow(function (s) { state = s; });
  var OUTCOME = UI.OUTCOME, shape = UI.shape, esc = UI.esc, OUT_WORD = UI.OUT_WORD, tagName = UI.tagName,
    med = UI.med, inline = UI.inline, noPh = UI.noPh, chips = UI.chips, rbox = UI.rbox, assetUrl = UI.assetUrl,
    plural = UI.plural, dirtyName = UI.dirtyName, lrow = UI.lrow, N = UI.N, mgHead = UI.mgHead,
    mgLatest = UI.mgLatest, mgPending = UI.mgPending, mgLog = UI.mgLog, caWord = UI.caWord, opts = UI.opts,
    opt = UI.opt, prose = UI.prose, signed = UI.signed, holdBarHtml = UI.holdBarHtml, holdNow = UI.holdNow,
    gold = UI.gold, qstep = UI.qstep, totalSlot = UI.totalSlot, castFrame = UI.castFrame, val = UI.val,
    markLog = UI.markLog, confirmFirst = UI.confirmFirst, who = UI.who, say = UI.say, firstName = UI.firstName,
    goldChip = UI.goldChip, textChip = UI.textChip, toast = UI.toast;


  // The hunt's result box (#24, #29, #30, #31): each line of text with the
  // check it came from beside it ("You fire your pistol, but the shot goes
  // wide. · ◆ Partial Marksmanship"); no header over the box and no roll list
  // under it; a big banner when she strikes.
  function huntLatest(lines, v) {
    var from = Math.min(UI.mgMark, lines.length);
    var rs = UI.freshRolls(v.rollList, lines);
    var lr = UI.freshRolls([v.lastRoll], lines)[0] || null;
    var wb = v.winBanner && v.winBanner.at >= from && v.winBanner.at < lines.length ? v.winBanner : null;
    var hasLine = false;
    for (var k = from; k < lines.length; k++) if (lines[k]) hasLine = true;
    if (!hasLine && !rs.length && !lr && !wb) return "";
    var tag = function (r) {
      var o = OUTCOME[r.outcome];
      return ' <span class="rtag ' + (o ? o[1] : "t-mid") + '">' + shape(o ? o[1] : "t-mid") + esc(OUT_WORD[r.outcome] || r.outcome) + " " + esc(tagName(r)) + "</span>";
    };
    // A strike roll that ends the fight closes the list with its own short
    // line under the clash (3-21), whatever came before it (a refused demand).
    var strikeEnd = function (r) { return r.outcome === "clean" && /^(Strike roll|Call on her to strike)/.test(r.label || ""); };
    // When strike rolls don't end the fight, only the last one shows
    // (Playtest Pins 0.10, 2-11).
    var isStrike = function (r) { return /^Strike roll/.test(r.label || ""); };
    var lastStrike = null;
    rs.forEach(function (r) { if (isStrike(r)) lastStrike = r; });
    rs = rs.filter(function (r) { return !isStrike(r) || r === lastStrike; });
    var byAt = {};
    rs.forEach(function (r) { (byAt[r.logAt] = byAt[r.logAt] || []).push(r); });
    // 3-11 (Playtest Pins 0.10): the player's own roll's tag goes first on its
    // line, before a strike roll it led to; and a roll of the player's that
    // wrote no line sits beside the last line in the box, not alone.
    Object.keys(byAt).forEach(function (k) { byAt[k].sort(function (a, b) { return (b.mine ? 1 : 0) - (a.mine ? 1 : 0); }); });
    var lastLineAt = -1;
    for (var j = from; j <= lines.length; j++) {
      var hasText = j < lines.length && lines[j];
      if (hasText) lastLineAt = j;
      else if (byAt[j] && lastLineAt >= 0) {
        var orphans = byAt[j].filter(function (r) { return r.mine; });
        if (orphans.length) { byAt[lastLineAt] = (byAt[lastLineAt] || []).concat(orphans); byAt[j] = byAt[j].filter(function (r) { return !r.mine; }); }
      }
    }
    var out = wb ? '<div class="winbanner">' + esc(PC.data.huntLines.winBanner[wb.how] || "She's yours!") + "</div>" : "";
    for (var i = from; i <= lines.length; i++) {
      var here = byAt[i] || [], line = i < lines.length ? lines[i] : null;
      if (wb && i === wb.at) { line = null; } // the banner says it
      if (line) out += "<p>" + (/^Fear deed: /.test(line) ? med("dfear", "bad") + " " : "") + inline(noPh(line)) + here.map(tag).join("") + "</p>" +
        (state.minigame && state.minigame.lineChips || []).filter(function (c) { return c.at === i; }).map(function (c) { return chips(c.chips); }).join("");
      else here.forEach(function (r) {
        if (strikeEnd(r)) { out += "<p>She strikes her colors." + tag(r) + "</p>"; return; }
        // Pin 1-10: a convoy's strike roll names the ship that rolled it.
        var who = isStrike(r) && /^Strike roll, /.test(r.label || "") ? "Strike roll (the " + r.label.replace(/^Strike roll, /, "") + ")" : tagName(r);
        out += '<p class="small">' + esc(who + (r.effect ? ": " + r.effect : "")) + tag(r) + "</p>";
      });
    }
    if (lr && lr.chips && lr.chips.length) out += chips(lr.chips);
    var key = "mg:hunt:" + lines.length + ":" + (lr ? lr.seq : 0);
    return rbox(wb ? "clean" : lr ? lr.outcome : null, out, key, "mglatest" + (wb ? " won" : ""));
  }

  function shipArtHtml(cls, faded, scale) {
    var art = PC.data.shipArt(cls), c = PC.data.hunt.CLASSES[cls] || { size: 1 };
    var w = Math.round((70 + c.size * 26) * (scale || 1));
    return art ? '<img class="shipart" src="' + assetUrl(art) + '" alt="' + esc(cls) + '" style="width:' + w + "px" + (faded ? ";opacity:.4" : "") + '">' : "";
  }

  // A raw-edge roll shown like a check (the Exchange): tier and odds.
  function rawCheck(type, edge, parts) {
    return { type: type, tier: PC.checks.tier(edge), odds: PC.checks.odds(edge), parts: parts || [], edge: edge, rawEdge: edge };
  }
  function chk(c) { return c ? PC.checks.assess(state, c, { conditions: ["Battle"].concat(c.cond || []) }) : null; }

  function qmSays(line, v) {
    if (!line) return "";
    var who = v.qm || "Your Quartermaster";
    return '<div class="qm"><b>' + esc(who) + ', Quartermaster:</b> ' + inline(noPh(PC.text.render(line, state))) + "</div>";
  }

  function huntStatus(v) {
    var bits = v.encounter ? ["A ship met on your voyage"] : ["Action " + v.apUsed + " of up to " + v.maxAp];
    if (v.batch) bits.push("sighting " + Math.min(v.batch.next, v.batch.n) + " of " + v.batch.n + " this action");
    bits.push("hold " + (v.holdMax - v.holdFree) + " of " + v.holdMax);
    if (v.prizesTaken) bits.push(plural(v.prizesTaken, "prize") + " taken");
    return '<p class="small" style="margin:0 0 8px">' + esc(bits.join(" · ")) + "</p>";
  }

  // A hunt's heading: where, what, and the weather, big enough to set the
  // scene (handoff §4). Hover, or tap on a phone, for what it does (#43).
  function huntHead(line, title) {
    var w = UI.seaCondition(state.minigame), fx = (PC.data.weather.EFFECTS || {})[w] || "";
    return '<div class="hunthead"><div>' + mgHead(line, title) + '</div><div class="bigwx" tabindex="0" data-tip="' + esc(fx) + '">' + UI.wxIcon(w, 44) + "<b>" + esc(w) + "</b></div></div>";
  }

  // A weather word as a text badge (§42.10) until the art chat's icons.
  // The weather chip; hover (tap on a phone) says what it does (#43).
  function wxBadge(word, title) {
    if (!word || !PC.weather) return "";
    var fx = (PC.data.weather.EFFECTS || {})[word];
    return '<span class="wx wx-' + esc(String(word).toLowerCase()) + '" tabindex="0" data-tip="' + esc((title ? title + ". " : "") + (fx || "The weather")) + '">' + UI.wxIcon(word, 15) + esc(word) + "</span>";
  }

  // ---- Scouting (build 0.14, PR 2; Menu Design Rulings, "The prize-hunting
  // menus"): who she is, the odds, her loot and speed, whether she's a lawful
  // prize and the lookout's line. Guns, crew and hull fold away. In fog, only
  // her class (§42.4).
  UI.huntSheet = false; // the "End the hunt?" sheet is up: never saved

  function fact(label, html) { return '<div class="fact"><span>' + label + "</span>" + html + "</div>"; }
  var LOOT_INK = { Poor: "faded", Modest: "", Good: "t-mid", Rich: "t-mid", Superior: "t-good" };
  function facts(sv, lead) {
    var unk = '<b class="faded">Can\'t tell</b>', many = sv.ships.length > 1, her = many && sv.shape === "convoy" ? "Their" : "Her";
    if (sv.unseen) return '<div class="facts">' + fact("The odds", unk) + fact(her + " loot", unk) + fact(her + " speed", unk) + "</div>";
    var sp = { "faster than you": ["Faster", "t-bad"], "slower than you": ["Slower", "t-good"], "your equal": ["Your equal", ""] }[lead.speed];
    return '<div class="facts">' + fact(!many ? "The odds" : sv.ships.length > 2 ? "All of them" : "Both of them", caWord(sv.ca)) +
      fact(her + " loot", '<b class="' + LOOT_INK[lead.loot] + '">' + esc(lead.loot) + "</b>") + fact(her + " speed", '<b class="' + sp[1] + '">' + sp[0] + "</b>") + "</div>";
  }
  function plate(cls, small) {
    var art = PC.data.shipArt(cls);
    return art ? '<img class="splate' + (small ? " small" : "") + '" src="' + assetUrl(art) + '" alt="Woodcut of a ' + esc(cls.toLowerCase()) + '">' : "";
  }
  function anA(cls) { return UI.aOrAn(cls === "West Indiaman" ? cls : cls.toLowerCase()); }
  function strengths(s) {
    var cap = function (x) { return x.charAt(0).toUpperCase() + x.slice(1); };
    return "Guns " + s.gunsRange + " · Crew " + s.crewRange + " · Hull " + s.hull + " · " + cap(s.handling) + (s.rating != null ? " · Her captain's rating " + s.rating + " (Key's Spyglass)" : "");
  }
  function shipName(s) { return esc(s.name || cap1(anA(s.cls))); }
  function cap1(x) { return x.charAt(0).toUpperCase() + x.slice(1); }

  function scoutShips(sv) {
    var lead = sv.ships.filter(function (s) { return !s.escort; })[0] || sv.ships[0], html = "";
    if (sv.ships.length > 1) {
      html += sv.unseen ? '<p class="swho"><b>Nation unknown</b></p>' : '<p class="swho">' + flagTag(lead.flag, lead.role) + (sv.shape === "convoy" ? ", in convoy" : ", under escort") + "</p>";
      html += facts(sv, lead) + '<div class="sships">' + sv.ships.map(function (s) {
        return '<div class="sship">' + plate(s.cls, true) + '<div class="sname">' + (sv.unseen ? "<b>" + cap1(anA(s.cls)) + "</b>" : "<b>" + shipName(s) + '</b><span class="faded">' + esc(cap1(anA(s.cls).replace(/^an? /, ""))) + (s.escort ? ", her escort" : "") + "</span><span>" + (s.warship ? "A warship" : esc(s.loot) + " loot") + "</span>") + "</div>" + (sv.unseen ? "" : caWord(s.ca)) + "</div>";
      }).join("") + "</div>";
    } else {
      html += '<div class="splaterow">' + plate(lead.cls) + "<div>" + (sv.unseen ? '<span class="swho"><b>Nation unknown</b></span><h2 class="sname1">' + cap1(anA(lead.cls)) + "</h2>" :
        '<span class="swho">' + flagTag(lead.flag, lead.role) + '</span><h2 class="sname1">' + shipName(lead) + "</h2>" + (lead.name ? '<span class="faded">' + cap1(anA(lead.cls)) + "</span>" : "")) + "</div></div>" + facts(sv, lead);
    }
    if (sv.weather) html += '<p class="wxline"><b>' + esc(sv.weather.word) + ":</b> " + inline(sv.weather.text) + "</p>";
    if (sv.unseen) return html;
    // Whether she's a lawful prize: said once for ships under one flag.
    var kind = lead.legitKind, short = lead.legitShort, target = sv.ships.filter(function (s) { return s.bounty || s.wanted; })[0];
    if (target) html += '<p class="lawful t-good"><b>Wanted:</b> ' + esc(target.bounty || target.wanted) + (target.bounty ? ", on the Admiralty's notice." : ", assigned to you by the Admiral.") + " Her cargo is clean.</p>";
    else html += '<p class="lawful ' + (kind === "covered" || kind === "pirate" ? "t-good" : "t-bad") + '">' + (kind === "covered" || kind === "pirate" ? "" : '<svg class="bspot" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8" fill="#050505" stroke="currentColor" stroke-width="2"/></svg>') +
      "<span>" + UI.tip("<b>" + esc(short.lead) + "</b>", lead.legit) + " " + esc(short.text) + "</span></p>";
    if (sv.ships.some(function (s) { return s.french; })) html += '<p class="lawful t-good"><b>A French straggler:</b> Lieutenant Howe pays ' + PC.data.bounties.STRAGGLER_REWARD + " for her captain.</p>";
    html += '<p class="scue">' + inline(noPh(PC.text.render(lead.cue, state))) + "</p>";
    return html + '<details class="sfold" data-keep="scoutfold"' + (UI.keepOpen.scoutfold ? " open" : "") + "><summary>Guns, crew and hull</summary><div>" + sv.ships.map(function (s) { return "<p>" + (sv.ships.length > 1 ? "<b>" + esc(s.name || s.cls) + ":</b> " : "") + esc(strengths(s)) + "</p>"; }).join("") + "</div></details>";
  }

  // The Quartermaster speaks up only for a real warning: a warship that would
  // tear him apart (her strength at least 3 times his, pin 1-30), or a ship
  // outside the letter (2-24).
  function realWarning(sv, H) {
    if (sv.hunter) return qmWarns(H.advice, H);
    if (sv.unseen) return "";
    var A = PC.data.huntLines.advice;
    return sv.warCa != null && sv.warCa <= -3 ? qmWarns(A.warship, H) : sv.ships.some(function (s) { return s.legitKind === "uncovered"; }) ? qmWarns(A.uncovered, H) : "";
  }
  function qmWarns(line, v) { return line ? '<p class="qmwarn"><b>' + esc(v.qm || "Your Quartermaster") + ":</b> " + inline(noPh(PC.text.render(line, state))) + "</p>" : ""; }

  // Lines that only say what the screen already shows.
  function newsWorthTelling(lines) {
    var L = PC.data.huntLines, dull = [L.setOut, L.sail, L.hunter, "You let her pass."].concat(L.empty);
    return lines.slice(Math.min(UI.mgMark, lines.length)).some(function (l) { return l && dull.indexOf(l) < 0 && !/^Your journey passes uneventfully/.test(l); });
  }

  function scoutPanel(v, H) {
    var sv = H.scout, w = UI.seaCondition(state.minigame), fx = (PC.data.weather.EFFECTS || {})[w];
    var target = sv && !sv.unseen && sv.ships.some(function (s) { return s.bounty || s.wanted; });
    var html = '<div class="sctop"><span class="scwhere">' + esc(titled(H.waters)) + '</span><span class="scchip">' + (H.batch ? "Sighting " + Math.min(H.batch.next, H.batch.n) + " of " + H.batch.n : "Met on your voyage") + "</span></div>" +
      '<div class="wxpill' + (target ? " aside" : "") + '" tabindex="0" role="button"' + (fx ? ' data-tip="' + esc(fx) + '"' : "") + ">" + UI.wxIcon(w, 24) + esc(w) + "</div>" + (target ? POSTER : "") + '<div class="scbody">';
    if (newsWorthTelling(v.log)) html += mgLatest(v.log, v);
    if (H.phase === "empty") {
      var said = v.log.filter(function (l) { return PC.data.huntLines.empty.indexOf(l) >= 0; }).pop();
      html += '<p class="scempty">' + inline(noPh(said || "The horizon is empty.")) + "</p>";
    } else html += (sv.hunter ? '<p class="scempty">' + inline(noPh(PC.data.huntLines.hunter)) + "</p>" : "") + scoutShips(sv) + realWarning(sv, H);
    html += '</div><div class="scfoot">';
    if (H.phase === "hunter") return html + '<button class="primary" data-act="hhunter">Face ' + (sv.ships.length > 1 ? "them" : "her") + "</button></div>";
    html += H.phase === "empty" ? '<button class="primary" data-act="hnext">Keep searching</button>' :
      '<div class="bothbig"><button class="primary" data-act="hengage">Engage</button><button class="second" data-act="hnext">Let ' + (sv.ships.length > 1 ? "them" : "her") + " pass</button></div>";
    return html + (H.encounter ? "" : '<button class="line" data-act="huntsheet">End the hunt…</button>') + "</div>";
  }
  function titled(w) { return String(w).replace(/^the /, "The "); }
  // A bounty's target: a large Wanted poster on the picture (1-45).
  var POSTER = '<div class="poster" role="img" aria-label="Wanted"><b>Wanted</b><svg viewBox="0 0 40 36" aria-hidden="true"><path d="M20 4C10 4 5 11 5 18c0 5 2 8 6 10v5h18v-5c4-2 6-5 6-10C35 11 30 4 20 4z" fill="currentColor"/><g fill="var(--paper)"><circle cx="14" cy="19" r="4"/><circle cx="26" cy="19" r="4"/><path d="M20 23l-2.5 4h5zM15 33v-4M20 33v-4M25 33v-4" stroke="var(--paper)" stroke-width="1.5"/></g></svg></div>';

  // "End the hunt…": where he can sail from here, and what it costs.
  UI.huntSheetHtml = function () {
    var g = state && state.current && state.current.screen === "minigame" ? state.minigame : null;
    if (!g || g.kind !== "hunt" || g.pending || g.encounter || (g.phase !== "scout" && g.phase !== "empty")) UI.huntSheet = false;
    if (!UI.huntSheet) return "";
    var left = g.batch ? Math.max(0, g.batch.n - g.batch.next) : 0, home = N().nodeData(g.home || N().here(state));
    var row = function (attrs, name, cost, why) { return '<li class="choice' + (why ? " locked" : "") + '"><div class="row"><button class="pick" ' + attrs + (why ? " disabled" : "") + "><span>" + esc(name) + "</span>" + (why ? "" : '<span class="cost">' + esc(cost) + "</span>") + "</button></div>" + (why ? '<div class="meta lock">' + esc(why) + "</div>" : "") + "</li>"; };
    var fee = home.kind === "ocean" ? 0 : N().portFee(state, home.id);
    return '<div class="modal popup sheet mood-' + PC.mood.of(state).mood + '" data-act="huntsheet"><div class="sheetbox" role="dialog" aria-label="End the hunt?" data-stop="1"><h2>End the hunt?</h2>' + (left ? "<p>You give up the " + (left === 1 ? "1 sighting" : left + " sightings") + " left in this action.</p>" : "") +
      '<ol class="choices">' + row('data-act="hhome"', home.kind === "ocean" ? "Stop hunting" : "Sail home to " + home.name, home.kind === "ocean" ? "you stay at sea" : fee ? "port fee " + gold(fee) : "") +
      PC.hunt.sailOnOptions(state, g).map(function (o) { return row('data-act="hsailon" data-dest="' + esc(o.id) + '" data-cost-ap="' + o.cost + '"', "Sail to " + o.name, plural(o.cost, "action"), o.ok ? null : o.why || "Not now"); }).join("") +
      '</ol><button class="primary" data-act="huntsheet">Stay on the hunt</button></div></div>';
  };

  // Looking for a prize, one in sight or none: the scouting layout (css .scouting).
  UI.scouting = function () { var g = state && state.minigame; return !!(g && g.kind === "hunt" && !g.script && /^(scout|empty|hunter)$/.test(g.phase)); };

  function huntPanel(v) {
    var homeNd = N().nodeData(state.minigame.home || N().here(state));
    var homeLabel = homeNd.kind === "ocean" ? "Stop hunting" : "Sail home to " + homeNd.name;
    var H = v.hunt, sg = state.minigame.script;
    if (UI.scouting() && !v.pending) return scoutPanel(v, H);
    // A scripted setpiece battle has its own heading (M10 PR 4).
    var html = sg ? huntHead("Off Ocracoke · " + (sg.rear ? "The Rearguard" : "Outrunning the fleet"), H.phase === "after" ? "After the Battle" : "The Battle of Ocracoke") : huntHead(H.encounter ? "At sea · " + H.waters : (homeNd.kind === "ocean" ? homeNd.title : homeNd.name) + " · Hunting " + H.waters, H.phase === "battle" ? "Battle" : H.phase === "after" ? "After the Battle" : H.phase === "gameover" ? "Your Story Ends" : "Hunt for Prizes");
    if (H.phase === "gameover") return html + gameOverPanel(v);
    html += huntStatus(H);
    // In a battle the result sits under the two ships' stats, right above
    // the next choice (G3); elsewhere it leads the screen.
    if (H.phase === "battle") html += battleShips(H.battle);
    // After the battle, each step lands on its report (#48).
    if (H.phase === "after") html += '<div data-land="after"></div>';
    // 3-16: in a battle the Quartermaster's advice sits to the right of the
    // result box on a wide screen, so the ships and buttons stay in view.
    var latest = mgLatest(v.log, v);
    if (H.phase !== "battle" || v.pending) html += latest;
    if (v.pending) return html + mgPending(v.pending) + (H.phase === "battle" ? "" : mgLog(v.log, true));
    if (H.phase === "encounterEnd") {
      html += '<div class="actions"><button class="primary" data-top="1" data-act="mgleave">Back to your voyage</button></div>';
    } else if (H.phase === "vote") {
      html += votePanel(H.vote);
    } else if (H.phase === "battle" && scriptCard()) {
      html += latest + scriptCard();
    } else if (H.phase === "battle") {
      html += battlePanel(H.battle, H, latest);
    } else if (H.phase === "scripted") {
      html += scriptCard() || scriptEnd();
    } else if (H.phase === "after") {
      html += afterPanel(H.after, H);
    } else if (H.phase === "batchEnd") {
      // Read Weather rolls itself (#38): only the next batch's weather shows.
      if (H.readAhead && H.readAhead.seen) html += '<p class="small">Next batch: ' + wxBadge(H.readAhead.seen) + (H.readAhead.rerolled ? ' <span class="note">(you wait out a storm)</span>' : "") + "</p>";
      html += '<p>The horizon is empty for now.</p>' + foodAtSea() + '<div class="actions">' +
        (H.apLeft >= 1 && H.apUsed < H.maxAp ? '<button class="primary" data-act="hmore" data-cost-ap="1">Keep hunting (1 action)</button>' : '<span class="note">' + esc(H.apLeft < 1 ? "No actions left this season." : "A hunt is at most three actions.") + "</span>") +
        '<button class="secondary" data-act="hhome">' + esc(homeLabel) + "</button>" + sailOnButtons() + "</div>";
    }
    // The log hides during a battle and comes back after it (#25).
    return html + (H.phase === "battle" ? "" : mgLog(v.log, true));
  }

  // Sail on from the hunting grounds to another live place (§22.1).
  // #41 of the build 0.9 pins: before Keep hunting or Head home, what's
  // aboard to eat and what another action at sea will cost.
  function foodAtSea() {
    var heads = PC.world.headsAtSea(state), per = Math.ceil(heads / 5 * (PC.state.seasonName(state) === "Winter" ? 1.5 : 1));
    var food = PC.crew.food(state), left = Math.floor(food / Math.max(1, per));
    return '<div class="foodline' + (food < per ? " short" : left <= 1 ? " low" : "") + '"><b>Provisions ' + food + "</b> aboard · each action at sea eats about <b>" + per + "</b>" +
      (PC.state.seasonName(state) === "Winter" ? " (Winter)" : "") + " · enough for <b>" + (left === 1 ? "1 more action" : left + " more actions") + "</b>" +
      (food < per ? " · <b>not enough for another action: the crew go hungry</b>" : "") + "</div>";
  }

  function sailOnButtons() {
    var g = state.minigame;
    if (!g || g.kind !== "hunt") return "";
    return PC.hunt.sailOnOptions(state, g).map(function (o) {
      return '<button class="secondary" data-act="hsailon" data-dest="' + esc(o.id) + '"' + (o.ok ? ' data-cost-ap="' + o.cost + '"' : " disabled") + ' title="' + esc(o.ok ? "" : o.why) + '">Sail on to ' + esc(o.name) + " (" + plural(o.cost, "action") + ")</button>";
    }).join("");
  }

  // The Quartermaster's vote (§25.9, §25.15; A4 of the M5 playtest).
  function votePanel(vt) {
    if (!vt) return "";
    var aq = state.actingQM;
    if (vt.step === "pre") {
      var bonus = PC.officers.speakBonus(state);
      return '<div class="svc"><h4>The crew vote for a Quartermaster</h4><p class="small">' + (aq ? esc(aq.full) + " has held the seat since the post fell vacant. " : "") +
        "The officers aboard your flagship stand. You can speak for one of them (" + (bonus > 0 ? "+" + bonus : bonus) + " to their count with the crew " + esc(PC.crew.band(state.crew.morale)) + "), or stay out of it.</p></div>" +
        opts(vt.candidates.map(function (c) { return opt({ act: "hvote", attrs: 'data-for-officer="' + esc(c.id) + '"', label: "Speak for " + c.name, meta: "Order · " + (bonus > 0 ? "+" + bonus : bonus) + " to the count" }); })
          .concat([opt({ act: "hvote", attrs: 'data-for-officer=""', label: "Stay out of it", meta: "The crew decide alone" })]));
    }
    var R = PC.hunt.VOTE_REACT;
    return '<div class="svc"><h4>' + esc(vt.winner.name) + ' is your Quartermaster</h4><p class="small">' + vt.scores.map(function (x) { return esc(x.name) + " " + x.score; }).join(" · ") + "</p></div>" +
      opts(Object.keys(R).map(function (k) { return opt({ act: "hvotereact", attrs: 'data-react="' + k + '"', label: R[k][0] }); }));
  }

  // The flag (P6): a swatch, the nation in bold and the role in plain
  // words ("Pirate raider", "Avalon navy"). Never the color alone (§41.1).
  function flagTag(flag, role, big) {
    var H = PC.data.hunt, look = (H.FLAG_LOOK || {})[flag] || { color: "var(--faded)", adj: flag || "Unknown" };
    var word = flag === "Pirate" ? "raider" : (H.ROLE_WORD || {})[role] || "";
    return '<span class="flagtag' + (big ? " big" : "") + '"><svg class="flag" viewBox="0 0 22 15" aria-hidden="true"><rect width="22" height="15" fill="' + look.color + '"/>' +
      (flag === "Pirate" ? '<circle cx="11" cy="6.5" r="2.6" fill="var(--solid)"/><path d="M6.5 11.5l9-3M6.5 8.5l9 3" stroke="var(--solid)" stroke-width="1.1"/>' : "") +
      "</svg><b>" + esc(look.adj) + "</b>" + (word ? " " + esc(word) : "") + "</span>";
  }

  function shipRow(s, enemy, target) {
    var hp = s.hullMax ? Math.max(0, Math.round(100 * s.hull / s.hullMax)) : 0;
    var outWord = { struck: "struck", captured: "taken", sunk: "sunk", escaped: "escaped", taken: "taken", left: "left behind" }[s.out] || "";
    // Prize ships don't fight (§21.8), so they're drawn smaller (#39).
    var prize = !enemy && s.kind === "prize";
    // Prize cards are much smaller: one line, her art small, her hull as a
    // bar (Playtest Pins 0.10, 2-23, 3-27, 3-31).
    if (prize) return '<div class="bship prizeship' + (s.out ? " out" : "") + '">' + shipArtHtml(s.cls, !!s.out, 0.4) +
      '<div class="small"><b>' + esc(s.name ? s.name : "A " + s.cls) + '</b> <span class="note">' + esc(s.cls) + " · prize</span>" + (outWord ? ' <span class="badge-out">' + esc(outWord) + "</span>" : "") +
      '<div class="hbar" style="height:6px;max-width:120px;margin:2px 0"><i style="width:' + hp + "%;background:" + (hp < 50 ? "var(--bad)" : "var(--faded)") + '"></i></div></div></div>';
    return '<div class="bship' + (s.out ? " out" : "") + (target ? " target" : "") + (prize ? " prizeship" : "") + '">' + shipArtHtml(s.cls, !!s.out, prize ? 0.55 : 1) +
      '<div>' + (enemy ? flagTag(s.flag, s.role) + " " : "") + '<b>' + dirtyName(s.name ? s.name : "A " + s.cls, enemy && s.flag && s.flag !== "Pirate", false, true) + '</b> <span class="note">' + esc(s.cls + (s.kind === "prize" ? " · prize" : "") + (s.escort ? " · escort" : "")) + "</span>" +
      (outWord ? ' <span class="badge-out">' + esc(outWord) + "</span>" : "") +
      '<div class="hbar" style="height:9px;max-width:200px;margin:3px 0"><i style="width:' + hp + "%;background:" + (hp < 50 ? "var(--bad)" : "var(--faded)") + '"></i></div>' +
      // Her full stats sit in a drop-down (A12); hull and her state stay in view.
      (enemy ? '<span class="small">Hull ' + s.hull + "/" + s.hullMax + (s.shaken ? ' · <span style="color:var(--bad)">Shaken ' + s.shaken + "</span>" : "") + (s.leaderless ? ' · <span style="color:var(--bad)">Leaderless</span>' : "") + "</span>" +
        '<details class="stats" data-keep="en:' + esc(s.id) + '"' + (UI.keepOpen["en:" + s.id] ? " open" : "") + '><summary>Her stats</summary>Guns ' + s.guns + " · Crew " + s.crew + (s.speed != null ? " · Speed " + s.speed : "") + "</details>" :
        '<span class="small">Hull ' + s.hull + "/" + s.hullMax + " · Guns " + s.guns + " · Crew " + s.crew + (s.speed != null ? " · Speed " + s.speed : "") + "</span>") + "</div></div>";
  }

  function battleShips(b) {
    // The flagship, then fleet ships, then prize ships (3-27).
    var order = { flagship: 0, fleet: 1, prize: 2 };
    var mine = b.mine.slice().sort(function (x, y) { return (order[x.id === "flagship" ? "flagship" : x.kind] || 1) - (order[y.id === "flagship" ? "flagship" : y.kind] || 1); });
    var html = '<div class="battle" data-land="battle"><div class="bside"><div class="h4">Your side</div>' + mine.map(function (s) { return shipRow(s, false, false); }).join("") + "</div>" +
      '<div class="bside"><div class="h4">Theirs' + (b.enemies[0] ? " · " + flagTag(b.enemies[0].flag, b.enemies[0].role) : "") + '</div>' + b.enemies.filter(function (s) { return s.out !== "offstage"; }).map(function (s) { return shipRow(s, true, s.id === b.target); }).join("") + "</div></div>";
    if (b.ca != null) html += '<p class="sc" style="margin:6px 0">' + "Round " + Math.max(1, b.round) + " · the odds: " + caWord(b.ca) + (b.enemies.length > 1 ? " · whole fleet " + caWord(b.fleetCA) : "") + "</p>";
    return html;
  }

  // Battle decisions (#26 of the build 0.9 pins): the choices sit side by
  // side as strong buttons, one row (four make a 2×2), wrapping on a phone.
  function bopts(list) {
    list = list.filter(Boolean);
    return '<div class="bchoices n' + list.length + '">' + opts(list) + "</div>";
  }

  // Icons on the battle buttons (3-15, 3-18 of the build 0.9 pins). The
  // shots as ruled: round shot one ball, chain shot two balls on a chain,
  // grapeshot a cluster of three. The boarding actions' icons are Claude's
  // choice, for the author to tweak.
  var BI = function (body) { return '<svg class="bicon" viewBox="0 0 24 24" aria-hidden="true">' + body + "</svg>"; };
  var BICON = {
    "doExchange:round": BI('<circle cx="12" cy="12" r="7" fill="currentColor"/>'),
    "doExchange:chain": BI('<circle cx="5.5" cy="12" r="4" fill="currentColor"/><circle cx="18.5" cy="12" r="4" fill="currentColor"/><path d="M9.5 12h5" stroke="currentColor" stroke-width="1.6" stroke-dasharray="1.6 1.2"/>'),
    "doExchange:grape": BI('<circle cx="8" cy="15" r="4" fill="currentColor"/><circle cx="16" cy="15" r="4" fill="currentColor"/><circle cx="12" cy="8" r="4" fill="currentColor"/>'),
    "doExchange:rigging": BI('<circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2v6M12 16v6M2 12h6M16 12h6" stroke="currentColor" stroke-width="2"/>'),
    "doExchange:rudder": BI('<circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2v6M12 16v6M2 12h6M16 12h6" stroke="currentColor" stroke-width="2"/>'),
    "doAction:lead": BI('<path d="M4 20L17 7M17 7l1-4 3 3-4 1M6 15l3 3" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round"/>'),
    "doAction:rally": BI('<path d="M6 21V3" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M7 4h12l-3 4 3 4H7z" fill="currentColor"/>'),
    "doAction:hold": BI('<path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z" fill="currentColor"/>'),
    "doAction:duel": BI('<path d="M4 4l16 16M20 4L4 20" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M3 9l6-6M15 21l6-6M21 9l-6-6M9 21l-6-6" stroke="currentColor" stroke-width="1.4" opacity=".6"/>'),
    "doAction:demand": BI('<path d="M6 21V3" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M7 4h12v8H7z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M13 13v5M10.5 15.5L13 18l2.5-2.5" stroke="currentColor" stroke-width="1.8" fill="none"/>'),
  };

  // ---- The scripted setpiece battle (js/scripted_sea.js, M10 PR 4) ----
  // A card waiting (the storm, a frigate, Twopenny's signal), with its buttons.
  function scriptCard() {
    var g = state.minigame, c = g && g.script ? PC.seaScript.cardView(state, g) : null;
    if (!c) return "";
    return '<div class="svc rgcard"><h4>' + esc(c.title) + '</h4><div class="prose">' + prose(c.text) + "</div></div>" +
      '<div class="actions">' + c.buttons.map(function (l, i) { return '<button class="' + (i ? "secondary" : "primary") + '" data-act="rgcard" data-i="' + i + '">' + esc(l) + "</button>"; }).join("") + "</div>";
  }
  // The end of the battle (S12): what happened, then on to the next scene
  // or the cells.
  function scriptEnd() {
    var g = state.minigame, o = g.script.outcome || {}, t = PC.data.seaScript.OUTCOMES[o.kind] || { title: "", text: "" }, died = o.kind === "died";
    // A dead captain gets the ordinary ending (the author's line), then the end screen.
    if (died) t = { title: t.title, text: PC.data.huntLines.gameOver.died };
    return '<h3 class="title">' + esc(t.title) + '</h3><div class="prose dropcap">' + prose(PC.text.render(t.text, state)) + "</div>" +
      (o.extra || []).map(function (x) { return '<p class="prose">' + esc(x) + "</p>"; }).join("") +
      (g.script.setup.dev ? '<p class="note">A test battle: your ship and crew are put back.</p>' : "") +
      '<div class="actions"><button class="primary" data-top="1" data-act="mgleave">' + (died && !g.script.setup.dev ? "See how it ended" : "Continue") + "</button></div>";
  }

  function battlePanel(b, H, latest) {
    var html = "", qm = "";
    var B = function (fn, arg, label, cls, extra) { return '<button class="' + (cls || "secondary") + '" data-act="hb" data-fn="' + fn + '"' + (arg != null ? ' data-arg="' + esc(arg) + '"' : "") + (extra || "") + ">" + label + "</button>"; };
    var O = function (fn, arg, label, check, meta, lock, extra) {
      var ic = BICON[fn + ":" + arg];
      return opt({ act: "hb", attrs: 'data-fn="' + fn + '"' + (arg != null ? ' data-arg="' + esc(arg) + '"' : "") + (extra || ""), label: label, html: ic ? ic + inline(label) : null, check: check, meta: meta || null, lock: lock || null });
    };
    var A = PC.data.huntLines.advice, me = b.mine[0], en = b.enemies.filter(function (e) { return e.id === b.target; })[0];
    var rs = state.minigame.battle && state.minigame.battle.script; // a scripted setpiece (M10 PR 4)
    switch (b.step) {
      case "setup":
        // The setup's choices are quiet toggles, the chosen one filled; only
        // the start button keeps the strong style (Playtest Pins 0.10, 3-24).
        html += '<div class="svc"><h4>Before you close</h4><p class="small">Pick your flagship\'s target' + (b.mine.length > 1 ? " and what your fleet ships do" : "") + ".</p>" +
          '<p class="small">Your flagship takes: ' + b.enemies.map(function (e) { return '<button class="' + "toggle" + (b.target === e.id ? " on" : "") + '" data-act="hb" data-fn="setTarget" data-arg="' + e.id + '">' + esc(e.name || e.cls) + "</button>"; }).join(" ") + "</p>" +
          b.mine.filter(function (s) { return s.id !== "flagship" && s.kind === "fleet"; }).map(function (s) {
            var tgt = b.pairs[s.id], sup = b.support[s.id];
            return '<p class="small">' + esc(s.name || s.cls) + ": " + b.enemies.filter(function (e) { return e.id !== b.target; }).map(function (e) {
              return '<button class="' + "toggle" + (tgt === e.id ? " on" : "") + '" data-act="hassign" data-ship="' + s.id + '" data-what="' + e.id + '">Fight ' + esc(e.name || e.cls) + "</button>";
            }).join(" ") + ' <button class="' + "toggle" + (sup ? " on" : "") + '" data-act="hassign" data-ship="' + s.id + '" data-what="support">Support your flagship</button></p>';
          }).join("") +
          '<p class="small">Fleet order: ' + B("setFleetOrder", "take", "Take Prizes", "toggle" + (b.fleetOrder === "take" ? " on" : "")) + " " + B("setFleetOrder", "sink", "Sink Them", "toggle" + (b.fleetOrder === "sink" ? " on" : "")) + "</p></div>" +
          '<div class="actions">' + B("engage", null, "Close and call on her to strike", "primary") + "</div>";
        break;
      case "showOfForce":
        html += bopts([O("showOfForce", "yes", "A show of force (optional)", chk(b.check), PC.combat.prizeRung(state) >= 2 ? "Sea Wolf. Clean or partial: +1 on the strike roll. A setback: no harm done." : "Prize Taker. Clean: +1 on the strike roll. Anything else: no harm done."), O("showOfForce", "no", "Just call on her to strike", null, "No roll")]);
        break;
      case "hunterChoice":
        qm = qmSays(A.hunter, H); html += bopts([O("hunterChoice", "fight", "Fight her", null, "She won't strike or run before the battle."),
          O("hunterChoice", "flee", "Run for it", chk({ type: "Outrun", dr: en ? 3 : 3 }), "Clean: escaped. Partial: escaped with a parting hit. Setback: she catches you, +1 to her Position. Morale −15 if you get away.")]);
        break;
      case "chase": case "press":
        var fleeing = b.chaseMode === "flee";
        html += b.step === "press" ? '<p>She\'s pulling away. You\'re faster: you can keep after her, giving up your next sighting this action.</p>' + '<div class="actions">' + B("press", "yes", "Press the chase", "primary") + B("press", "no", "Let her go") + "</div>" :
          bopts([O("doChase", null, fleeing ? "Run for it" : "Give chase", chk(b.check), fleeing ? "Clean: escaped. Partial: escaped, with a parting hit. Setback: caught; she gets +1 to Position." : "Clean: caught, +1 to your first Position. Partial: caught. Setback: she gets away (unless you're faster and press the chase).")]);
        break;
      case "position":
        html += bopts([O("doPosition", null, "Work for position", chk(b.check), "Maneuver against her captain. Clean lets you Rake, Close or Open the range; partial +1 on the Exchange, setback −1.")]);
        // S13: before the window you can take on the sloop fighting Twopenny.
        if (rs && PC.seaScript.canSwitch(state, state.minigame)) html += '<div class="actions"><button class="secondary" data-act="rgswitch">Go after the sloop on Twopenny</button></div>';
        break;
      case "posChoice":
        html += '<p class="sc">You have the position. What now?</p>' + bopts([
          O("choosePosition", "rake", "Rake her", null, "+2 on this round's Exchange."),
          O("choosePosition", "close", "Close for boarding", chk(b.grappleCheck), "Skip the Exchange: the grapple rolls at once, +1."),
          O("choosePosition", "open", "Open the range", null, "Your next attempt to flee needs no roll.")].concat(
          // The Rearguard (S6): keep the wind and the range, no Exchange this round.
          rs && rs.keepDistance ? [O("choosePosition", "keep", "Keep your distance", null, "No Exchange this round: they can't hurt you, and you don't hurt them.")] : []));
        break;
      case "exchange":
        var ex = b.exchange, rc = rawCheck("Exchange", ex.edge, ex.parts);
        var shots = [["round", "Round shot", "Full damage. Sink or cripple her."], ["chain", "Chain shot", "Half damage; a heavy hit costs her 1 Speed. Stops a runner."], ["grape", "Grapeshot", "Quarter damage, double crew losses. Thins her crew before boarding and keeps the prize whole."]];
        if (b.gunnersEye) { shots.push(["rigging", "Called shot: her rigging", "Gunner's Eye. Half damage; a heavy hit costs her 1 Speed."]); shots.push(["rudder", "Called shot: her rudder", "Gunner's Eye. Half damage; a heavy hit costs her −1 on her next Position."]); }
        html += '<p class="sc" style="margin:4px 0">The Exchange · pick your shot</p>' + bopts(shots.map(function (x) { return O("doExchange", x[0], x[1], rc, x[2]); }));
        qm = qmSays(me && en && me.crew >= 0.75 * en.crew ? A.grape : en && en.speed >= me.speed ? A.chain : A.fire, H);
        break;
      case "decision":
        var hurt = me.hull < 0.6 * me.hullMax;
        qm = qmSays(hurt ? A.run : me.crew >= 0.75 * (en ? en.crew : 1) ? A.board : A.fire, H); html += bopts([
          O("decide", "fire", rs ? "Next round" : "Fire again", null, "A new round, starting with Position."),
          O("decide", "board", "Board her", chk(b.grappleCheck), "The grapple rolls at once. Clean: you're aboard. Partial: aboard, but she sweeps your deck with grape. Setback: they cut your grapples. Then up to three clashes."),
          O("decide", "flee", "Break off and run", null, (b.openRange ? "You opened the range: no roll needed." : "A chase: Outrun.") + " Morale −15 if you get away.")]) +
          // Strike your colors sits apart, smaller and muted: it ends the game (#26).
          '<div class="bstrike">' + opts([O("decide", "strike", "Strike your colors", null, "The battle is lost, and your story ends here.")]) + "</div>";
        break;
      case "grapple":
        html += bopts([O("doGrapple", null, "Grapple her", chk(b.check), "Clean: you're aboard. Partial: aboard, but she sweeps your deck with grape. Setback: they cut your grapples.")]);
        break;
      case "repel":
        html += '<p class="notice">She\'s coming alongside to board you.</p>' + bopts([O("doRepel", null, "Repel boarders", chk(b.check), "Clean: cut her grapples and rake her as she sheers off. Partial: they're aboard, but pay for it. Setback: they're aboard.")]);
        break;
      case "clash":
        var bd = b.board || {};
        html += '<p class="sc" style="margin:4px 0">' + (bd.meBoarding ? "On her deck" : "On your deck") + " · clash " + (bd.clash + 1) + " of 3" + (bd.sf && bd.clash === 0 ? " · " + esc(PC.data.huntLines.strikeFirst[bd.sf]) : "") + "</p>" +
          bopts(b.actions.map(function (a) { return O("doAction", a.id, a.label, chk(a.check), a.note + (a.warn ? ' <span class="lock">' + esc(a.warn) + "</span>" : ""), a.lock, a.warn ? ' data-warn="' + esc(a.warn) + '"' : ""); }));
        break;
      case "grenade":
        html += '<p class="sc" style="margin:4px 0">' + (b.board && b.board.meBoarding ? "Boarding her" : "She's boarding you") + "</p>" + bopts([
          O("grenade", "yes", "Throw a blackpowder grenade", null, "You win Strike First and one more of them falls. You have " + PC.items.count(state, "Blackpowder Grenade") + "."),
          O("grenade", "no", "Keep it", chk({ type: "Strike First", dr: Math.max(0, Math.min(8, en ? en.rating : 0)) }), "Roll Strike First as usual.")]);
        break;
      case "retarget":
        html += '<p class="sc">Your target is out of the fight. Who next?</p><div class="actions">' + b.enemies.filter(function (e) { return !e.out; }).map(function (e) { return B("retarget", e.id, esc(e.name || e.cls)); }).join("") + "</div>";
        break;
      case "endure":
        html += bopts([O("doEndure", null, "Hold on", chk(b.check), "Endure, as your ship goes down.")]);
        break;
    }
    if (state.settings.showDice && b.lastExchange) html += '<div class="dice">Last Exchange: dice ' + b.lastExchange.dice.join(" + ") + ", edge " + signed(b.lastExchange.edge) + " · " + b.lastExchange.outcome + "</div>";
    if (state.settings.showDice && b.lastClash) html += '<div class="dice">Last clash: dice ' + b.lastClash.dice.join(" + ") + ", edge " + signed(b.lastClash.edge) + " · " + b.lastClash.outcome + "</div>";
    latest = latest || "";
    if (qm) return (latest ? '<div class="beside bres"><div class="bmain">' + latest + '</div><div class="bside2">' + qm + "</div></div>" : qm) + html;
    return latest + html;
  }

  // After the battle (§21.15, §22.7; A7, A10, A11 of the M5 playtest).
  // The battle's own chips (the dead, the wounded, seasoning) show once, on
  // the first screen after it; repairs at sea show in their roll's box.
  function afterPanel(a, H) {
    var html = a.battleChips && a.battleChips.length ? '<div class="h4" style="max-width:680px">The battle</div>' + chips(a.battleChips) : "";
    if (!a.repairDone) {
      return html + opts([opt({ act: "hrepair", label: "Repairs at sea", check: chk(a.repairCheck), meta: (function () { var sh = PC.hunt.repairShares(state); return "Repair & Refit on the " + Math.round(a.hpLost) + " hull lost. Clean restores " + Math.round(sh.clean * 100) + "% of it, partial " + Math.round(sh.partial * 100) + "%."; })() })]);
    }
    if (a.prize) return html + prizeCard(a.prize, a);
    // The summary: every ship taken, one line a good or effect.
    html += '<div class="h4" style="max-width:680px">' + (a.names.length ? "What you took" : "After the fight") + "</div>";
    if (a.names.length) html += '<p class="small" style="margin:0 0 6px">' + esc(a.names.map(function (n) { return n.charAt(0).toUpperCase() + n.slice(1); }).join(", ")) + ".</p>";
    if (a.taken.length) html += '<p class="small" style="margin:0 0 6px"><b>Into the hold:</b> ' + a.taken.map(function (t) { return t.n + " " + dirtyName(t.what, t.dirty); }).join(", ") + "</p>";
    html += chips(a.summary) + holdBarHtml(holdNow());
    return html + '<div class="actions"><button class="primary" data-act="hcarry" data-top="1">Back to the hunt</button></div>';
  }

  // One struck ship, settled on one screen: her cargo (pick what to take,
  // watching the hold fill), her hull, her crew, her captives (A7, A11).
  var pickRows = [];
  function prizeCard(p, a) {
    pickRows = [];
    var title = p.name ? "The " + p.name : "A " + p.cls;
    var html = '<div class="svc prize"><h4 style="margin:0">' + dirtyName(title, p.dirty, false, true) + ' <span class="note">· ' + esc(p.flag + " " + p.cls + " · " + p.level) + "</span>" + (a.left ? ' <span class="note">· ' + a.left + " more to settle</span>" : "") + "</h4>" +
      (p.captain ? '<p class="small" style="margin:2px 0 8px">' + esc((p.title ? p.title + " " : "") + p.captain) + " hands over her papers. Her ship's chest holds " + gold(p.chest) + " gold.</p>" : '<p class="small" style="margin:2px 0 8px">Her ship\'s chest holds ' + gold(p.chest) + " gold.</p>");
    // Her cargo: what she carries, with steppers; defaults fill the free
    // space densest first, as before.
    var free = PC.crew.slotsFree(state), per = p.hold.per;
    var tRoom = PC.crew.treasureRoom(state);
    var rows = [];
    if (p.treasure) { var t0 = Math.min(p.treasure, tRoom); rows.push({ what: "treasure", label: "Treasure", have: p.treasure, def: t0 }); free -= Math.ceil((p.hold.treasure + t0) / per) - Math.ceil(p.hold.treasure / per); }
    Object.keys(p.goods).sort(function (x, y) { return PC.data.goods[y].base - PC.data.goods[x].base; }).forEach(function (g) {
      var d = Math.max(0, Math.min(p.goods[g], free)); free -= d; rows.push({ what: g, label: g, have: p.goods[g], def: d });
    });
    if (p.provisions) { var d = Math.max(0, Math.min(p.provisions, free)); free -= d; rows.push({ what: "provisions", label: "Provisions", have: p.provisions, def: d }); }
    if (rows.length) {
      html += '<div class="h4">Her cargo</div><table class="grid pickrow"><tr><th>Cargo</th><th>She carries</th><th>Take</th></tr>' + rows.map(function (r, i) {
        var id = "pk-" + i;
        pickRows.push({ id: id, what: r.what });
        return "<tr><td>" + dirtyName(r.label, p.dirty && r.what !== "provisions") + (r.what === "treasure" ? ' <span class="note">(five to a slot)</span>' : "") + "</td><td>" + r.have + "</td><td>" + qstep(id, r.def, r.have, 0, true) + "</td></tr>";
      }).join("") + "</table>" +
        // #35: everything she carries in one tap (what won't fit stays in her hold, and the bar says so).
        (rows.length > 1 ? '<div class="actions" style="margin:4px 0 6px"><button type="button" class="secondary maxbtn" data-takeall="' + rows.map(function (r, i) { return "pk-" + i; }).join(" ") + '">Take all</button></div>' : "");
      html += totalSlot(function () { return pickBar(p); }, "") + (p.dirty ? '<p class="note" style="margin:2px 0 6px">' + dirtyName("Dirty", true) + ": no letter covers her, so only a fence will buy her cargo.</p>" : "");
    } else html += '<p class="small">Nothing in her hold worth taking.</p>';
    var radio = function (name, val, label, note, lock, on) {
      return '<label class="pick' + (lock ? " locked" : "") + '"><input type="radio" name="' + name + '" value="' + esc(val) + '"' + (on ? " checked" : "") + (lock ? " disabled" : "") + "> <b>" + esc(label) + "</b>" +
        (note || lock ? '<span class="note"> · ' + esc(lock || note) + "</span>" : "") + "</label>";
    };
    // Her people first: hands who join count toward what her hull needs (Playtest Pins 0.13, 1-49).
    html += '<div class="h4">Her crew (' + p.crew + ")</div>" +
      radio("h-crew", "release", "Release them", null, null, true) +
      radio("h-crew", "recruit", "Recruit the willing", p.volunteers ? p.volunteers + " " + p.volTier + " hands want to sign on" : null, p.volunteers ? null : "Nobody wants to", false) +
      radio("h-crew", "execute", "Execute them", "Half the Heat, Dread +3" + (p.execute.legal ? "" : ". " + p.execute.why), null, false);
    if (p.captives) html += '<div class="h4">' + plural(p.captives, "captive") + " aboard her</div>" +
      radio("h-cap", "free", "Take them aboard to free them", "Freed at a free port for a reward", null, true) +
      radio("h-cap", "recruit", "Recruit them", "They all join as Green hands, as berths allow", null, false) +
      radio("h-cap", "leave", "Leave them with her", null, null, false);
    html += '<div class="h4">Her hull</div>' + p.hullOptions.map(function (o) {
      var off = o.id === "fleet" && o.officers.length ? ' <select class="hofficer">' + o.officers.map(function (x) { return '<option value="' + esc(x.id) + '" data-qm="' + esc(x.qm || "") + '">' + esc(x.name + " (" + x.type + (x.qm ? ", Quartermaster" : "") + ")") + "</option>"; }).join("") + '</select><p class="notice warn qmwarn" hidden></p>' : "";
      // #46: which prize she replaces, and what becomes of the old one.
      if (o.id === "replace" && o.olds) off = '<div class="swaprow small">In place of <select class="hreplace">' + o.olds.map(function (x) {
          return '<option value="' + esc(x.id) + '" data-locks="' + esc(JSON.stringify(x.locks || {})) + '"' + (x.lock ? " disabled" : "") + ">" + esc(x.name + " · crew " + x.crew + " · hold " + x.cargo + (x.over ? " · " + x.over + " would go over the side" : "") + (x.lock ? " · " + x.lock : "")) + "</option>";
        }).join("") + '</select> · then <label><input type="radio" name="h-oldfate" value="release" checked> let her go</label> <label><input type="radio" name="h-oldfate" value="scuttle"> scuttle her</label>' +
        (o.olds.some(function (x) { return x.over; }) ? '<p class="notice warn" style="margin:4px 0">Her hold is smaller than the one she replaces: what no longer fits goes over the side.</p>' : "") + "</div>";
      var note = o.addsHold && o.id !== "swap" ? "her hold adds " + o.addsHold + " · " + o.note : o.note;
      return '<div class="hullopt" data-locks="' + esc(JSON.stringify(o.locks)) + '" data-note="' + esc(note) + '">' + radio("h-hull", o.id, o.label, note, o.lock, o.id === "release") + (off ? '<div class="hullmore">' + off + "</div>" : "") + "</div>";
    }).join("");
    // Her captain (§17.4.8, §17.4.4): a bounty target or a French straggler.
    if (p.captainFate) html += '<div class="h4">Her captain, ' + esc(p.captainFate.name || "") + "</div>" + '<div class="person">' + (p.captainFate.person ? castFrame(p.captainFate.person, { w: 100, known: true }) : "") + '<p class="small pmain" style="margin:0 0 4px">' + inline(p.captainFate.setup) + "</p></div>" +
      p.captainFate.options.map(function (o, i) { return radio("h-capt", o.id, o.label, o.note, null, i === 0); }).join("");
    return html + '<div class="actions"><button class="primary" data-act="hprize">Settle her</button></div></div>';
  }

  // Her hull's choices follow the choices for her people: what a pick locks or
  // opens, and the Quartermaster's warning (1-34, 1-49).
  UI.syncHull = function () {
    var opts_ = document.querySelectorAll(".hullopt");
    if (!opts_.length) return;
    var on = function (n) { var x = document.querySelector('input[name="' + n + '"]:checked'); return x && x.value === "recruit" ? "recruit" : null; };
    var key = (on("h-crew") || "release") + "|" + (on("h-cap") || "free"), lost = false;
    opts_.forEach(function (d) {
      var locks = JSON.parse(d.dataset.locks), lock = locks[key], inp = d.querySelector('input[name="h-hull"]'), more = d.querySelector(".hullmore"), note = d.querySelector("label .note");
      d.hidden = !(key in locks);
      inp.disabled = d.hidden || !!lock;
      if (inp.disabled && inp.checked) { inp.checked = false; lost = true; }
      d.querySelector("label").classList.toggle("locked", !!lock);
      if (note) note.textContent = " · " + (lock || d.dataset.note);
      // What a hull choice needs (which prize to replace, who captains her) shows once it's picked (3-22).
      if (more) more.hidden = !!lock || !inp.checked;
      var olds = d.querySelector(".hreplace");
      if (olds) {
        [].forEach.call(olds.options, function (o) { o.disabled = !!JSON.parse(o.dataset.locks)[key]; });
        if (olds.options[olds.selectedIndex] && olds.options[olds.selectedIndex].disabled) { var first = [].filter.call(olds.options, function (o) { return !o.disabled; })[0]; if (first) olds.value = first.value; }
      }
      var sel = d.querySelector(".hofficer"), w = d.querySelector(".qmwarn");
      if (sel && w) { var q = sel.options[sel.selectedIndex] ? sel.options[sel.selectedIndex].dataset.qm : ""; w.textContent = q; w.hidden = !q || !inp.checked; }
    });
    if (lost) { var r = document.querySelector('input[name="h-hull"][value="release"]'); if (r) r.checked = true; }
  };

  // The stacked hold bar on the prize screen, live as the steppers and her
  // hull choice move (A7, B42).
  function pickBar(p) {
    var h = p.hold, add = 0, tPick = 0;
    pickRows.forEach(function (r) { var n = val(r.id); if (r.what === "treasure") tPick = n; else add += n; });
    var tAdd = Math.ceil((h.treasure + tPick) / h.per) - Math.ceil(h.treasure / h.per);
    var hullSel = document.querySelector('input[name="h-hull"]:checked');
    var opt = hullSel ? p.hullOptions.filter(function (o) { return o.id === hullSel.value; })[0] : null;
    var cap = h.cap + (opt ? opt.addsHold || 0 : 0);
    var used = h.provisions + h.goods + Math.ceil(h.treasure / h.per) + add + tAdd;
    return holdBarHtml({ cap: cap, prov: h.provisions, goods: h.goods, treasure: h.treasure, treasureDirty: state.cargo.treasure.dirty || 0, add: add + tAdd, addLabel: "Taking on" }) +
      (used > cap ? '<p class="notice warn" style="margin:4px 0">That\'s ' + (used - cap) + " more than the hold takes: what doesn't fit stays in her hold." + (p.hullOptions.some(function (o) { return o.addsHold && !o.lock; }) ? " Keeping her hull adds her hold to yours." : "") + "</p>" : "");
  }

  function gameOverPanel(v) {
    var go = v.hunt.gameOver || {};
    if (go.how === "captured" && PC.prison) return '<div class="prose dropcap">' + prose(PC.data.prison.lines.capturedSea) + "</div>" +
      '<div class="actions"><button class="primary" data-top="1" data-act="mgleave">Continue</button></div>';
    return '<div class="prose dropcap">' + prose(PC.data.huntLines.gameOver[go.how === "died" ? "died" : "captured"]) + "</div>" +
      '<div class="actions"><button class="primary" data-act="endgameover">See how it ended</button></div>';
  }

  // ---- What the buttons do ----

  UI.handle({
    // ---- The prize hunt (Milestone 5) ----
    "hunt": function (el) { if (UI.leaveAsks(el)) return; UI.mgMark = 0; var f = UI.devForce; UI.devForce = null; PC.hunt.start(state, { force: f }); },
    "huntsheet": function () { UI.huntSheet = !UI.huntSheet; },
    "hnext": function () { markLog(); PC.hunt.next(state, state.minigame); },
    "hengage": function () { markLog(); PC.hunt.engage(state, state.minigame); },
    "hhunter": function () { markLog(); PC.hunt.meetHunter(state, state.minigame); },
    "hb": function (el) {
      // Wounded, leading or dueling asks first (Playtest Pins 0.12, 2-10).
      if (el.dataset.warn && confirmFirst(el, el.textContent.trim(), el.dataset.warn, "Do it anyway")) return;
      markLog();
      var a = el.dataset.arg, fn = el.dataset.fn;
      if (fn === "showOfForce" || fn === "press" || fn === "grenade") a = a === "yes";
      // A scripted setpiece battle's Decision and Position go through its
      // controller (the Rearguard's confirms, Keep your distance; M10 PR 4).
      if (state.minigame.script && fn === "decide") return PC.seaScript.decide(state, state.minigame, a);
      if (state.minigame.script && fn === "choosePosition") return PC.seaScript.position(state, state.minigame, a);
      PC.hunt.battle(state, state.minigame, fn, a);
    },
    "rgcard": function (el) { markLog(); PC.seaScript.cardChoice(state, state.minigame, +el.dataset.i); },
    "rgswitch": function () { markLog(); PC.seaScript.switchTarget(state, state.minigame); },
    "hassign": function (el) { PC.hunt.battle(state, state.minigame, "assignFleetShip", el.dataset.ship, el.dataset.what); },
    "hvote": function (el) { markLog(); PC.hunt.vote(state, state.minigame, el.dataset.forOfficer || null); },
    "hvotereact": function (el) { markLog(); PC.hunt.voteReact(state, state.minigame, el.dataset.react); },
    "hrepair": function () { markLog(); PC.hunt.doRepair(state, state.minigame); },
    "hprize": function () {
      var pick = function (n, d) { var x = document.querySelector('input[name="' + n + '"]:checked'); return x ? x.value : d; };
      var off = document.querySelector(".hofficer");
      // The cargo picked on the screen (A7).
      var cargo = pickRows.length ? { treasure: 0, goods: {}, provisions: 0 } : null;
      pickRows.forEach(function (r) { var n = val(r.id); if (r.what === "treasure") cargo.treasure = n; else if (r.what === "provisions") cargo.provisions = n; else cargo.goods[r.what] = n; });
      markLog();
      var rp = document.querySelector(".hreplace");
      PC.hunt.settlePrize(state, state.minigame, { hull: pick("h-hull", "release"), crew: pick("h-crew", "release"), captives: pick("h-cap", "free"), officer: off ? off.value : null, cargo: cargo,
        replace: rp ? rp.value : null, oldFate: pick("h-oldfate", "release"), captain: pick("h-capt", null) });
    },
    "hcarry": function () { markLog(); PC.hunt.carryOn(state, state.minigame); },
    "hmore": function () { markLog(); PC.hunt.anotherBatch(state, state.minigame); },
    "hhome": function () { PC.hunt.sailHome(state, state.minigame); PC.minigames.leave(state); },
    "sellhull": function (el) {
      var id = who("shipwright");
      // A sale that leaves cargo with no room forces a jettison: warn first (A9, G7).
      var hh = N().hullSaleHold(state, el.dataset.ship);
      // Every hull sale confirms first, with her hands and the net (3-26).
      var pv = N().hullSalePreview(state, el.dataset.ship);
      if (pv) {
        var txt = (pv.home ? plural(pv.home, "hand") + " come" + (pv.home === 1 ? "s" : "") + " home" /* pin 1-11: no "Her" (it isn't her whole crew) */ : "None of her hands can come home") +
          (pv.paid ? "; " + pv.paid + " can't be berthed and " + (pv.paid === 1 ? "is" : "are") + " paid off (" + gold(pv.cost) + " gold)." : ".") +
          " Sale: " + gold(pv.sale) + ". Net: " + gold(pv.net) + ".";
        if (hh && hh.over) txt += "\n\nSelling her also takes " + hh.loses + " slots out of your hold. What's left won't fit, so this goes over the side:\n\n" +
          hh.plan.map(function (x) { return x.n + " " + (x.what === "provisions" ? "provisions lots" : x.what) + (x.dirty ? " (dirty)" : ""); }).join(", ") + "\n\nSell what you can first, or keep her.";
        if (confirmFirst(el, "Sell her?", txt, hh && hh.over ? "Sell her anyway" : "Sell her")) return;
      }
      var r = N().sellHull(state, el.dataset.ship);
      say(id, firstName(id), r.line, null, null, r.gold ? { chips: [goldChip(r.gold), r.home ? textChip("officer", plural(r.home, "hand") + " back aboard") : null, r.paid ? textChip("officer", plural(r.paid, "hand") + " paid off: no berths" + (r.paidFromPurse ? " (" + gold(r.paidFromPurse) + " from your purse)" : "")) : null]
          .concat((r.jettisoned || []).map(function (x) { return textChip("cond", x.n + " " + x.what + " over the side", "bad"); })) } : null);
      if (r.gold) toast("Sold her · +" + gold(r.gold) + " crew gold");
    },
    // Laying a ship up (§22.7): her hold leaves with her, so warn as a sale does.
    "layup": function (el) {
      var id = who("shipwright"), hh = N().hullSaleHold(state, el.dataset.ship);
      if (hh && hh.over && confirmFirst(el, "Throw cargo over the side?", "Laying her up takes " + hh.loses + " slots out of your hold. What's left won't fit, so this goes over the side:\n\n" +
        hh.plan.map(function (x) { return x.n + " " + (x.what === "provisions" ? "provisions lots" : x.what) + (x.dirty ? " (dirty)" : ""); }).join(", ") + "\n\nSell what you can first, or keep her with you.", "Lay her up anyway")) return;
      var r = N().layUp(state, el.dataset.ship);
      say(id, firstName(id), r.line, null, null, { chips: [goldChip(-r.up), textChip("ship", "Plus " + gold(r.season) + " gold a season, paid when you take her back"), r.home ? textChip("officer", plural(r.home, "hand") + " back aboard your flagship") : null,
        r.paidOff ? textChip("officer", plural(r.paidOff, "hand") + " paid off: no berths") : null].concat((r.jettisoned || []).map(function (x) { return textChip("cond", x.n + " " + x.what + " over the side", "bad"); })) });
    },
    // An impounded ship, bought back at the Docks (§43.10).
    "buyback": function (el) {
      var id = who("shipwright"), r = PC.stash.buyBack(state, el.dataset.index);
      say(id, firstName(id), r.line, null, null, { chips: [textChip("ship", "She sails with you again as a prize ship"), goldChip(-r.price)] });
    },
    "recover": function (el) {
      var id = who("shipwright"), r = N().recover(state, el.dataset.ship);
      say(id, firstName(id), r.line, null, null, { chips: [textChip("ship", "She sails with you again as a " + r.kind + " ship" + (r.officer ? " under " + r.officer : "")), r.owed ? textChip("gold", "−" + gold(r.owed) + " gold for her anchorage", "mid") : null] });
    },
    "stripguns": function (el) { var n = N().stripGuns(state, el.dataset.ship); toast(plural(n, "gun") + " moved to your flagship"); },
    "oneArmed": function () {
      N().tavernActionDone(state); // the first Tavern action (§17.2)
      PC.scenes.enterScene(state, "ocr_oap");
    },
  });

  // For the files after this one.
  Object.assign(UI, { wxBadge: wxBadge, huntLatest: huntLatest, huntPanel: huntPanel, shipArtHtml: shipArtHtml });
})();
