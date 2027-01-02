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


  // "Lightning Rod → Valiant   1 gun, 1 man": green for his side's hits, red for theirs.
  function shotRows(list) {
    var did = function (x) {
      return x.missed ? "missed" : [x.guns ? plural(x.guns, "gun") : "", x.crew ? x.crew + (x.crew === 1 ? " man" : " men") : "", x.hull ? x.hull + " hull" : ""].filter(Boolean).join(", ") || "barely a scratch";
    };
    return '<div class="shots">' + list.map(function (x) {
      return '<div class="shot' + (x.missed ? " miss" : x.mine ? " ours" : " theirs") + '"><span><b>' + esc(x.from) + "</b> → " + esc(x.to) + "</span><span>" + did(x) + "</span></div>";
    }).join("") + "</div>";
  }

  // The hunt's result box (#24, #29, #30, #31): each line of text with the
  // check it came from beside it ("You fire your pistol, but the shot goes
  // wide. · ◆ Partial Marksmanship"); no header over the box and no roll list
  // under it; a big banner when she strikes.
  function huntLatest(lines, v) {
    var from = Math.min(UI.mgMark, lines.length);
    var rs = UI.freshRolls(v.rollList, lines);
    var lr = UI.freshRolls([v.lastRoll], lines)[0] || null;
    var won = (v.winBanners || []).filter(function (x) { return x.at >= from && x.at < lines.length; }), wb = won[0] || null; // one a ship (1-33)
    var hasLine = false;
    for (var k = from; k < lines.length; k++) if (lines[k]) hasLine = true;
    if (!hasLine && !rs.length && !lr && !wb) return "";
    var fight = UI.fighting(); // the numbers float over the ships there, so the box keeps to the words
    // In a boarding every roll says its name (Playtest Pins 0.14, 1-15).
    var named = function (r) { return r.deck || /^(grapple|repel|strikeFirst)$/.test(r.op); };
    var tag = function (r) {
      var o = OUTCOME[r.outcome];
      if (fight && named(r)) return ' <span class="rtag plain ' + (o ? o[1] : "t-mid") + '">' + shape(o ? o[1] : "t-mid") + esc(tagName(r)) + ": " + esc(OUT_WORD[r.outcome] || r.outcome) + "</span>";
      if (fight) return ' <span class="rtag plain ' + (o ? o[1] : "t-mid") + '">' + shape(o ? o[1] : "t-mid") + esc(OUT_WORD[r.outcome] || r.outcome) + "</span>";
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
    rs = rs.filter(function (r) { return !isStrike(r) || (r === lastStrike && !(fight && !r.deck && r.outcome === "setback")); }); // "she fights on" goes without saying in a battle
    // An ally's guns (Twopenny's, in the Rearguard) stand in a box of their
    // own, or they read as yours (Playtest Pins 0.14, 1-46).
    // With more than two ships in it, who fired on whom is a line a shot (2-24);
    // the fleet ships' own sentences give way to it, but for the author's.
    var shots = fight && (state.minigame.shots || []).filter(function (x) { return x.at >= from && x.at <= lines.length; }) || [];
    var melee = shots.some(function (x) { return x.from !== "You" && x.to !== "you"; }), spoken = {};
    if (melee) rs.forEach(function (r) { if (r.fleet && !r.own) spoken[r.logAt] = 1; });
    if (melee) rs = rs.filter(function (r) { return !r.fleet || r.own; });
    var allied = rs.filter(function (r) { return r.ally; }), theirs = {};
    rs = rs.filter(function (r) { return !r.ally; });
    allied.forEach(function (r) { theirs[r.logAt] = r; });
    var byAt = {};
    rs.forEach(function (r) { (byAt[r.logAt] = byAt[r.logAt] || []).push(r); });
    // 3-11 (Playtest Pins 0.10): the player's own roll's tag goes first on its
    // line, before a strike roll it led to; and a roll of the player's that
    // wrote no line sits beside the last line in the box, not alone.
    Object.keys(byAt).forEach(function (k) { byAt[k].sort(function (a, b) { return (b.mine ? 1 : 0) - (a.mine ? 1 : 0); }); });
    var lastLineAt = -1;
    for (var j = from; j <= lines.length; j++) {
      var hasText = j < lines.length && lines[j];
      if (hasText && !theirs[j] && !spoken[j]) lastLineAt = j;
      else if (byAt[j] && lastLineAt >= 0) {
        var orphans = byAt[j].filter(function (r) { return r.mine; });
        if (orphans.length) { byAt[lastLineAt] = (byAt[lastLineAt] || []).concat(orphans); byAt[j] = byAt[j].filter(function (r) { return !r.mine; }); }
      }
    }
    var out = won.map(function (x) { return '<div class="winbanner">' + (x.who ? "<small>" + esc(x.who) + "</small>" : "") + esc(PC.data.huntLines.winBanner[x.how] || "She's yours!") + "</div>"; }).join("");
    for (var i = from; i <= lines.length; i++) {
      var here = byAt[i] || [], line = i < lines.length ? lines[i] : null;
      if (theirs[i] || spoken[i] || won.some(function (x) { return x.at === i; })) line = null; // its own box, or the banner, says it
      if (line) out += "<p>" + (/^Fear deed: /.test(line) ? med("dfear", "bad") + " " : "") + inline(noPh(line)) + here.map(tag).join("") + "</p>" +
        (!fight && state.minigame && state.minigame.lineChips || []).filter(function (c) { return c.at === i; }).map(function (c) { return chips(c.chips); }).join("");
      else here.forEach(function (r) {
        if (strikeEnd(r)) { out += "<p>She strikes her colors." + tag(r) + "</p>"; return; }
        // Pin 1-10: a convoy's strike roll names the ship that rolled it.
        var who = isStrike(r) && /^Strike roll, /.test(r.label || "") ? "Strike roll (the " + r.label.replace(/^Strike roll, /, "") + ")" : tagName(r);
        if (r.deck && isStrike(r) && r.effect) { out += "<p>" + esc(cap1(r.effect)) + "." + tag(r) + "</p>"; return; }
        out += '<p class="small">' + esc(who + (r.effect ? ": " + r.effect : "")) + tag(r) + "</p>";
      });
    }
    var lrc = (lr && lr.chips || []).filter(function (c) { return !fight || c.icon !== "hull"; });
    if (lrc.length) out += chips(lrc);
    var sb = fight && state.minigame.battle;
    // What the range roll is worth this round (ruled December 30, 1-28).
    var worth = !sb || sb.step !== "exchange" ? [] : [sb.exMod ? signed(sb.exMod) + " to this shot" : "", sb.closeBonus ? signed(sb.closeBonus) + " to board her" : "", sb.runBonus ? signed(sb.runBonus) + " to run" : ""].filter(Boolean);
    if (worth.length) out += '<p><span class="shotmod ' + (sb.exMod > 0 ? "t-good" : "t-bad") + '">' + worth.join(" · ") + "</span></p>";
    if (melee) out += shotRows(shots);
    var key = "mg:hunt:" + lines.length + ":" + (lr ? lr.seq : 0);
    return (out ? rbox(wb ? "clean" : lr ? lr.outcome : null, out, key, "mglatest" + (wb ? " won" : "")) : "") +
      allied.map(function (r) { return rbox(r.outcome, '<b class="allyname">' + esc(r.ally) + "</b><p>" + inline(noPh(lines[r.logAt] || r.effect || "")) + "</p>", key + ":ally" + r.logAt, "mglatest ally"); }).join("");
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
      html += sv.unseen ? '<p class="swho"><b>Nation unknown</b></p>' : '<p class="swho">' + flagTag(lead.flag, lead.role) + (sv.hunter ? ", hunting you" : sv.shape === "convoy" ? ", in convoy" : ", under escort") + "</p>";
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
    html += '<p class="scue">' + inline(noPh(PC.text.render(lead.cue, state))) + (lead.boldLine ? " " + esc(lead.boldLine) : "") + "</p>";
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
    var L = PC.data.huntLines, dull = [L.setOut, L.sail, L.hunter, "Your lookout yells and points. Two hunters, coming straight for you.", "You let her pass."].concat(L.empty);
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
    } else html += (sv.hunter ? '<p class="scempty">' + inline(noPh(sv.ships.length > 1 ? PC.data.huntLines.hunters.replace("[N]", "Two") : PC.data.huntLines.hunter)) + "</p>" : "") + scoutShips(sv) + realWarning(sv, H);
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
    if (!g || g.kind !== "hunt" || g.pending || g.encounter || !/^(scout|empty|batchEnd)$/.test(g.phase)) UI.huntSheet = false;
    if (!UI.huntSheet) return "";
    var left = g.batch ? Math.max(0, g.batch.n - g.batch.next) : 0, home = N().nodeData(g.home || N().here(state));
    var row = function (attrs, name, cost, why) { return '<li class="choice' + (why ? " locked" : "") + '"><div class="row"><button class="pick" ' + attrs + (why ? " disabled" : "") + "><span>" + esc(name) + "</span>" + (why ? "" : '<span class="cost">' + esc(cost) + "</span>") + "</button></div>" + (why ? '<div class="meta lock">' + esc(why) + "</div>" : "") + "</li>"; };
    var fee = home.kind === "ocean" ? 0 : N().portFee(state, home.id), between = g.phase === "batchEnd", ask = between ? "Sail somewhere else" : "End the hunt?";
    return '<div class="modal popup sheet mood-' + PC.mood.of(state).mood + '" data-act="huntsheet"><div class="sheetbox" role="dialog" aria-label="' + ask + '" data-stop="1"><h2>' + ask + "</h2>" + (left && !between ? "<p>You give up the " + (left === 1 ? "1 sighting" : left + " sightings") + " left in this action.</p>" : "") +
      '<ol class="choices">' + (between ? "" : row('data-act="hhome"', home.kind === "ocean" ? "Stop hunting" : "Sail home to " + home.name, home.kind === "ocean" ? "you stay at sea" : fee ? "port fee " + gold(fee) : "")) +
      PC.hunt.sailOnOptions(state, g).map(function (o) { return row('data-act="hsailon" data-dest="' + esc(o.id) + '" data-cost-ap="' + o.cost + '"', "Sail to " + o.name, plural(o.cost, "action"), o.ok ? null : o.why || "Not now"); }).join("") +
      '</ol><button class="primary" data-act="huntsheet">' + (between ? "Go back" : "Stay on the hunt") + '</button></div></div>';
  };

  // Looking for a prize, one in sight or none: the scouting layout (css .scouting).
  UI.scouting = function () { var g = state && state.minigame; return !!(g && g.kind === "hunt" && !g.script && /^(scout|empty|hunter)$/.test(g.phase)); };

  // ---- A sea battle (build 0.14, PR 3B; mockups 8a-8f, 8l, 2d): the two
  // ships and how far apart they are, what just happened, and what to do.
  // css .fighting, on top of the scouting layout.
  var fightWas = null, fightPlayed = null, wonSeen = null; // never saved
  function fightKey(g) { return g.key + "|" + (g.battle ? g.battle.log0 : ""); }
  // What every ship had before the last press, so what she lost can float up.
  function markFight() {
    markLog();
    var g = state.minigame, b = g && g.battle; if (!b) return;
    var was = {}, v = PC.combat.view(state, g);
    v.mine.concat(v.enemies).forEach(function (s) { was[s.id] = { hull: s.hull, guns: s.guns, crew: s.crew }; });
    fightWas = { key: fightKey(g), was: was};
  }
  // Won: the last word on the battle, then her prize screen (8f).
  function wonNow(g) {
    var b = g && g.battle, a = g && g.after;
    return !!(b && a && !b.gaveUp && g.phase === "after" && b.captured && b.captured.length && wonSeen !== fightKey(g) && !(a.names || []).length && a.queue.length + (a.current ? 1 : 0) === b.captured.length);
  }
  UI.seeWin = function (g) { wonSeen = fightKey(g); PC.voyageEvents.captiveAboard(state, g); };
  UI.fighting = function () { var g = state && state.current && state.current.screen === "minigame" && state.minigame; return !!(g && g.kind === "hunt" && g.battle && (g.phase === "battle" || wonNow(g))); };

  function pctOf(n, max) { return max ? Math.max(0, Math.min(100, 100 * n / max)) : 0; }
  function lostOf(s, k) { var w = fightWas && fightWas.key === fightKey(state.minigame) && fightWas.was[s.id]; return w ? Math.max(0, w[k] - s[k]) : 0; }
  function hullBar(s, right) {
    var now = pctOf(s.hull, s.hullMax), gone = pctOf(lostOf(s, "hull"), s.hullMax);
    var fill = '<i class="fill" style="width:' + now + '%"></i>', chunk = gone ? '<i class="chunk" style="width:' + gone + '%"></i>' : "";
    return '<div class="hb ' + (s.mine ? "mine" : "hers") + (right ? " right" : "") + '" role="img" aria-label="Hull ' + s.hull + " of " + s.hullMax + '">' + (right ? chunk + fill : fill + chunk) + "</div>";
  }
  function count(s, k) { var d = lostOf(s, k); return '<span class="vn"><b>' + s[k] + "</b>" + (d ? '<b class="lost">−' + d + "</b>" : "") + "</span>"; }
  function shipTip(s) {
    var word = s.mine ? "" : ((PC.data.hunt.FLAG_LOOK[s.flag] || {}).adj || "") + " " + (s.flag === "Pirate" ? "raider" : s.hunter ? "hunter" : PC.data.hunt.ROLE_WORD[s.role] || "") + ". ";
    return cap1(anA(s.cls)) + (word ? ", " + word.replace(/^\w/, function (c) { return c; }) : ". ") + "Hull " + s.hull + " of " + s.hullMax + " · Guns " + s.guns + " · Crew " + s.crew + " · Speed " + s.speed + (s.captain ? ". " + (s.mine ? "" : (s.title ? s.title + " " : "") + s.captain + " commands her.") : "");
  }
  function fname(s, cls) { return UI.tip(esc(s.name || cap1(anA(s.cls))), shipTip(s), s.name || cap1(anA(s.cls)), "vname" + (cls ? " " + cls : "")); }
  function mood(s) { var w = []; if (s.shaken) w.push("Shaken" + (s.shaken > 1 ? " " + s.shaken : "")); if (s.leaderless) w.push("Leaderless"); return w.join(" · "); }
  var LITTLE = function (cls) { return '<svg class="rship ' + cls + '" viewBox="0 0 38 30" aria-hidden="true"><path d="M3 20h32l-5 8H9z" fill="currentColor"/><path d="M18 2v17M18 3c7 2 10 8 10 14H18zM16 6C10 8 7 12 6 17h10z" fill="currentColor" stroke="currentColor"/></svg>'; };
  function rangeMark(b) {
    var close = b.range === "close", gap = close ? "" : "<i></i>";
    return '<div class="rmark' + (close ? " close" : "") + '" role="img" aria-label="Range: ' + (close ? "close" : "far") + '">' + LITTLE("mine") + gap + "<b>" + (close ? "Close" : "Far") + "</b>" + gap + LITTLE("hers") + "</div>";
  }
  function versus(b, me, en) {
    var m = mood(en), row = function (label, l, r) { return l + '<span class="vl">' + label + "</span>" + r; };
    return '<div class="versus"><div class="vgrid"><span class="right">' + fname(me) + "</span><span></span>" + "<span>" + fname(en) + (m ? '<small class="t-good">' + esc(m) + "</small>" : "") + "</span>" +
      row("Hull", hullBar(me, true), hullBar(en)) + row("Guns", count(me, "guns"), count(en, "guns")) + row("Crew", count(me, "crew"), count(en, "crew")) + "</div>" + (b.step === "over" ? "" : rangeMark(b)) + "</div>";
  }
  // A fleet ship and whoever she's fighting; then anyone else still about.
  function fleetCards(b, en) {
    var byId = {}, shown = {}; b.enemies.forEach(function (e) { byId[e.id] = e; }); shown[en.id] = true;
    var html = b.mine.filter(function (s) { return s.kind === "fleet" && s.id !== "flagship"; }).map(function (s) {
      var foe = byId[b.pairs[s.id]]; if (foe) shown[foe.id] = true;
      var gone = { sunk: "Sunk", taken: "Taken" }[s.out];
      return '<div class="fcard' + (gone ? " out" : "") + '"><div class="fhead"><div>' + fname(s, "small") + '<span class="forder">' + (gone || (foe && foe.id !== en.id ? "Fighting the " + esc(foe.name || foe.cls) : "Fighting beside you")) + "</span></div>" + UI.orderButton(b, s) + "</div>" +
        (gone ? "" : '<div class="fvs"><span class="right">' + s.guns + " guns · " + s.crew + ' crew</span><span class="vl">' + (foe && foe.id !== en.id ? "against" : "") + "</span><span>" + (foe && foe.id !== en.id ? foe.guns + " guns · " + foe.crew + " crew" : "") + "</span>" + hullBar(s, true) + "<span></span>" + (foe && foe.id !== en.id ? hullBar(foe) : "<span></span>") + "</div>") + "</div>";
    }).join("");
    var rest = b.enemies.filter(function (e) { return !e.out && !shown[e.id]; });
    return html + rest.map(function (e) { return '<div class="fcard also"><div>' + fname(e, "small") + '<span class="forder">Firing on you too</span></div>' + '<div class="alsob"><span>' + e.guns + " guns · " + e.crew + " crew</span>" + hullBar(e) + "</div></div>"; }).join("");
  }

  // ---- Fleet orders and boarding (build 0.14, PR 4; mockups 8g-8k, 2a) ----
  UI.orderSheet = null; var orderPick = null; // the ship being signaled, and the order picked: never saved
  UI.orderButton = function (b, s) {
    var o = (b.orders || []).filter(function (x) { return x.id === s.id; })[0];
    if (!o || o.before || b.step === "over") return "";
    return '<button class="secondary neworder" data-act="ordersheet" data-ship="' + esc(s.id) + '"' + (o.changed ? ' disabled title="One new order a round"' : "") + ">" + (o.changed ? "Signaled" : "New order") + "</button>";
  };
  // The orders as a list to pick from; act: what a tap does.
  function orderRows(o, act, on) {
    var hid = o.before && UI.seaCondition(state.minigame) === "Fog"; // he can't make out their names yet
    var word = function (c) { return c.kind === "with" ? ["Fight with me", "fires on " + (hid ? "your target" : "the *" + o.target + "*") + " alongside you"] : c.kind === "take" ? [hid ? "Take the other" : "Take the *" + c.name + "*", "fights her alone, one against one"] : ["Cut them off", "holds her fire; nobody gets away easily"]; };
    return '<div class="orders" role="radiogroup">' + o.choices.map(function (c) {
      var w = word(c), sel = on.kind === c.kind && (c.kind !== "take" || on.foe === c.foe);
      return '<button class="orow' + (sel ? " on" : "") + '" role="radio" aria-checked="' + sel + '" data-act="' + act + '" data-ship="' + esc(o.id) + '" data-kind="' + c.kind + '"' + (c.foe ? ' data-foe="' + esc(c.foe) + '"' : "") + '><i></i><span><b>' + inline(w[0]) + "</b><small>" + inline(w[1]) + "</small></span></button>";
    }).join("") + "</div>";
  }
  function fleetName(b, id) { var s = b.mine.filter(function (x) { return x.id === id; })[0] || {}; return s.name ? "<i>" + esc(s.name) + "</i>" : esc((s.cls || "ship").toLowerCase()); }
  UI.orderSheetHtml = function () {
    var g = state && state.minigame, id = UI.orderSheet;
    var o = id && UI.fighting() && !g.pending && g.phase === "battle" ? PC.combat.orderChoices(state, g.battle, id) : null;
    if (!o || o.changed) { UI.orderSheet = null; return ""; }
    var b = PC.combat.view(state, g);
    return '<div class="modal popup sheet mood-' + PC.mood.of(state).mood + '" data-act="ordersheet"><div class="sheetbox" role="dialog" aria-label="A new order" data-stop="1"><h2>Signal the ' + fleetName(b, id).replace(/<\/?i>/g, "") + "</h2><p>One new order a round. She acts on it at once.</p>" +
      orderRows(o, "orderpick", orderPick || o) + '<button class="primary" data-act="ordergive">Give the order</button><button class="line" data-act="ordersheet">Back</button></div></div>';
  };
  function toggles(list) { return '<div class="bothbig pick2">' + list.map(function (x) { return '<button class="second' + (x.on ? " on" : "") + '" aria-pressed="' + !!x.on + '" ' + x.attrs + ">" + esc(x.label) + "<small>" + esc(x.note) + "</small></button>"; }).join("") + "</div>"; }
  function role(e) { return e.escort ? "the escort" : e.hunter ? "a " + e.cls.toLowerCase() : "the " + e.cls.toLowerCase(); }

  // Before the battle, with a choice to make (8h): whom he takes on, and
  // what each fleet ship does. (One enemy: only "When she's beaten?", 2a.)
  function setupPanel(b) {
    var many = b.enemies.length > 1;
    if (!many) return ask("When she's beaten?") + '<p class="small">Your ' + (b.orders.map(function (o) { return fleetName(b, o.id); }).join(" and ") || "fleet ship") + (b.orders.length > 1 ? " fight" : " fights") + " beside you.</p>" +
      '<div class="bothbig"><button class="primary" data-act="hbeaten" data-what="take">Take her<small>usually a prize</small></button><button class="second" data-act="hbeaten" data-what="sink">Sink her<small>usually goes down</small></button></div><button class="line" data-act="hstanddown">Back</button>';
    return '<button class="primary" data-act="hb" data-fn="engage">Attack</button><button class="line" data-act="hstanddown">Back</button>';
  }
  function setupBody(b) {
    return '<h2 class="sname1">Before you attack</h2><h4 class="bq">You take on</h4>' + toggles(b.enemies.map(function (e) { return { on: e.id === b.target, label: b.condition === "Fog" ? cap1(anA(e.cls)) : e.name || e.cls, note: b.condition === "Fog" ? "nation unknown" : role(e), attrs: 'data-act="hb" data-fn="setTarget" data-arg="' + esc(e.id) + '"' }; })) +
      b.orders.map(function (o) { return '<h4 class="bq">Your ' + fleetName(b, o.id) + "</h4>" + orderRows(o, "horder", o); }).join("") +
      (b.orders.length ? '<h4 class="bq">Beaten ships</h4>' + toggles([["take", "Take them", "usually a prize"], ["sink", "Sink them", "usually go down"]].map(function (x) { return { on: b.fleetOrder === x[0], label: x[1], note: x[2], attrs: 'data-act="hb" data-fn="setFleetOrder" data-arg="' + x[0] + '"' }; })) : "");
  }
  // Hunters, or a ship that attacks first (8k): who they are, the odds, the
  // orders, and fight or run. In fog, only what they are.
  function huntersBody(b, H) {
    var g = state.minigame, sv = PC.hunt.scoutView(state, g), many = sv.ships.length > 1, unk = '<b class="faded">Can\'t tell</b>', lead = sv.ships[0];
    return '<h2 class="sname1">' + (many ? "They\'ve" : "She\'s") + ' seen you</h2><div class="versus hunters"><p class="swho">' + (sv.unseen ? "<b>Nation unknown</b>" : flagTag(lead.flag, lead.role).replace(/<\/b>.*?<\/span>$/, "</b> " + (sv.hunter ? "pirate hunter" + (many ? "s" : "") : lead.flag === "Pirate" ? "raider" : "navy") + "</span>")) + "</p>" +
      sv.ships.map(function (s) { return '<div class="hrow"><span>' + (sv.unseen ? cap1(anA(s.cls)) : (s.name ? "<i>" + esc(s.name) + "</i>, " + anA(s.cls) : cap1(anA(s.cls)))) + "</span>" + (sv.unseen ? unk : caWord(s.ca)) + "</div>"; }).join("") +
      (many ? '<div class="hrow all"><b>' + (sv.ships.length > 2 ? "All" : "Both") + ", against " + (b.orders.length ? "your " + ["two", "three", "four", "five"][b.orders.length - 1] : "you") + "</b>" + (sv.unseen ? unk : caWord(sv.ca)) + "</div>" : "") + "</div>" +
      b.orders.map(function (o) { return '<h4 class="bq">If you fight, your ' + fleetName(b, o.id) + " will</h4>" + orderRows(o, "horder", o); }).join("");
  }
  // On somebody's deck (8g).
  function crewCard(b, en) {
    return '<div class="versus"><div class="vgrid"><span class="right"><b class="vname">Your crew</b></span><span></span><span><b class="vname">Her crew</b>' + (mood(en) ? '<small class="t-good">' + esc(mood(en)) + "</small>" : "") + "</span>" +
      count(b.mine[0], "crew") + '<span class="vl">Hands</span>' + count(en, "crew") + "</div></div>";
  }

  // The question above the big buttons, with the odds they share.
  function ask(q, check, right) {
    return '<div class="ask"><div class="askrow"><h3>' + q + "</h3>" + (check ? '<button class="askodds" data-act="toggleodds" aria-expanded="false" aria-label="' + esc(check.tier) + '. How the odds add up">' + UI.tierWord(check.tier) + UI.CARET + "</button>" : right || "") + "</div>" + (check ? UI.oddsBox(check) : "") + "</div>";
  }
  // One big button: { fn, arg, label, note, kind: "primary" | "second", icon, check, lock, warn }.
  function big(o) {
    var at = 'data-act="hb" data-fn="' + o.fn + '"' + (o.arg != null ? ' data-arg="' + esc(o.arg) + '"' : "") + (o.warn ? ' data-warn="' + esc(o.warn) + '"' : "");
    return '<button class="' + (o.lock ? "second" : o.kind || "second") + (o.icon ? " iconed" : "") + '" ' + at + (o.lock ? " disabled" : "") + ">" + (o.icon ? BICON[o.icon] : "") + esc(o.label) + "<small>" + (o.lock ? esc(o.lock) : (o.check ? UI.tierWord(o.check.tier) + (o.note ? " · " : "") : "") + (o.note || "")) + "</small></button>";
  }
  function bigs(list, n) { return '<div class="bothbig' + (n ? " n" + n : "") + '">' + list.map(big).join("") + "</div>"; }
  // A slim one under them.
  function slim(o) {
    return '<button class="slimbtn" data-act="hb" data-fn="' + o.fn + '" data-arg="' + esc(o.arg) + '"' + (o.warn ? ' data-warn="' + esc(o.warn) + '"' : "") + "><b>" + esc(o.label) + "</b><span>" + (o.check ? UI.tierWord(o.check.tier) + " · " : "") + o.note + "</span></button>";
  }

  // The battle's over: the ships' numbers go, and who's his stays (1-33).
  function wonHead(b) {
    var took = state.minigame.battle.captured || [], names = b.enemies.filter(function (e) { return took.indexOf(e.id) >= 0; }).map(function (e) { return e.name ? "The " + esc(e.name) : cap1(anA(e.cls)); });
    // Her woodcut, so the page isn't a name over an empty space (Playtest Pins 0.15, 2-4).
    var first = b.enemies.filter(function (e) { return took.indexOf(e.id) >= 0; })[0], art = first && PC.data.shipArt(first.cls);
    return '<h2 class="sname1">' + names.map(function (n, i) { return i ? n.replace(/^(The|An?) /, function (m) { return m.toLowerCase(); }) : n; }).join(names.length > 2 ? ", " : " and ") + "</h2>" + (art ? '<img class="wonship" src="' + UI.assetUrl(art) + '" alt="">' : "");
  }

  function fightPanel(v, H) {
    var g = state.minigame, won = H.phase === "after", b = won ? PC.combat.view(state, g) : H.battle, sg = g.script;
    var me = b.mine[0], en = b.enemies.filter(function (e) { return e.id === b.target; })[0] || b.enemies[0], w = UI.seaCondition(g), fx = (PC.data.weather.EFFECTS || {})[w];
    // Straight from a save, the last few lines are enough.
    if (!UI.mgMark || UI.mgMark < g.battle.log0) UI.mgMark = Math.max(g.battle.log0, v.log.length - 3);
    var token = v.log.length + "|" + (g.rollSeq || 0), play = fightPlayed !== token; fightPlayed = token;
    var deck = b.board && /^(clash|grenade|strikeFirst)$/.test(b.step), body = won ? wonHead(b) : b.step === "retarget" ? fleetCards(b, { id: "" }) : b.step === "setup" && b.enemies.length > 1 ? setupBody(b) : b.step === "hunterChoice" ? huntersBody(b, H) : deck ? crewCard(b, en) : b.step === "setup" && b.condition === "Fog" ? '<h2 class="sname1">' + cap1(anA(en.cls)) + '</h2><p class="scempty">You can\'t make out more than that until you\'re on top of her.</p>' : versus(b, me, en) + (b.step === "setup" ? "" : fleetCards(b, en));
    // The way out (Twopenny's signal) is a page of its own, its buttons first
    // and what just happened under them, so nobody misses it (L-1).
    var card = !won && !v.pending && sg ? PC.seaScript.cardView(state, g) : null, wayOff = !!card && card.run.some(Boolean);
    var html = '<div class="sctop" data-land="battle"><span class="scwhere">' + esc(deck ? (b.board.meBoarding ? "On her deck" : "On your deck") : sg ? (sg.rear ? "The Rearguard" : "Off Ocracoke") : titled(H.waters)) + '</span><span class="scchip"><span class="fwx" tabindex="0" role="button" data-tip="' + esc(fx || "") + '">' + UI.wxIcon(w, 16) + esc(w) + "</span>" + (deck ? " · Clash " + (b.board.clash + 1) + (b.board.only ? "" : " of 3") : b.round ? " · Round " + b.round : "") + "</span></div>" +
      '<div class="scbody' + (play ? " fresh" : "") + (won ? " taken" : "") + '">';
    if (wayOff) return html + '<h2 class="sname1">' + esc(card.title) + '</h2></div><div class="scfoot waypage">' + scriptCard() + mgLatest(v.log, v) + "</div>";
    html += body + '</div><div class="scfoot">';
    if (v.pending) return html + mgPending(v.pending) + "</div>";
    html += mgLatest(v.log, v);
    if (won) return html + '<button class="primary" data-act="hwon" data-top="1">' + (g.after.queue.length + (g.after.current ? 1 : 0) > 1 ? "Take them" : "Take her") + "</button></div>";
    return html + (scriptCard() || battlePanel(b, H)) + "</div>";
  }

  function huntPanel(v) {
    var homeNd = N().nodeData(state.minigame.home || N().here(state));
    var H = v.hunt, sg = state.minigame.script;
    if (UI.scouting() && !v.pending) return scoutPanel(v, H);
    if (UI.fighting()) return fightPanel(v, H);
    if (UI.prizing()) { return H.phase === "after" ? afterPanel(H.after, H, v) : betweenPanel(v, H); }
    // A scripted setpiece battle has its own heading (M10 PR 4).
    var html = sg ? huntHead("Off Ocracoke · " + (sg.rear ? "The Rearguard" : "Outrunning the fleet"), H.phase === "after" ? "After the Battle" : "The Battle of Ocracoke") : huntHead(H.encounter ? "At sea · " + H.waters : (homeNd.kind === "ocean" ? homeNd.title : homeNd.name) + " · Hunting " + H.waters, H.phase === "after" ? "After the Battle" : H.phase === "gameover" ? "Your Story Ends" : "Hunt for Prizes");
    if (H.phase === "gameover") return html + gameOverPanel(v);
    html += huntStatus(H);
    html += mgLatest(v.log, v);
    if (v.pending) return html + mgPending(v.pending) + mgLog(v.log, true);
    if (H.phase === "encounterEnd") {
      html += '<div class="actions"><button class="primary" data-top="1" data-act="mgleave">Back to your voyage</button></div>';
    } else if (H.phase === "vote") {
      html += votePanel(H.vote);
    } else if (H.phase === "scripted") {
      html += scriptCard() || scriptEnd();
    }
    return html + mgLog(v.log, true);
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
    return '<div class="svc rgcard">' + (c.run.some(Boolean) ? "" : "<h4>" + esc(c.title) + "</h4>") + '<div class="prose">' + prose(c.text) + "</div></div>" +
      (c.run.some(Boolean) ? '<div class="wayoff">' + c.buttons.map(function (l, i) {
        var r = c.run[i];
        return '<button class="' + (r ? "primary" : "second") + '" data-act="rgcard" data-i="' + i + '">' + esc(l) + "<small>" + (r ? [r.check ? UI.tierWord(chk(r.check).tier) : "", r.bonus ? "+" + r.bonus + " this round only" : "", runCost(r.morale)].filter(Boolean).join(" · ") : esc(c.notes[i] || "")) + "</small></button>";
      }).join("") + "</div>" : '<div class="actions">' + c.buttons.map(function (l, i) { return '<button class="' + (i ? "secondary" : "primary") + '" data-act="rgcard" data-i="' + i + '">' + esc(l) + "</button>"; }).join("") + "</div>");
  }
  // What getting away would cost him, in words.
  function runCost(n, tail) { return n ? "−" + Math.abs(n) + " morale" + (tail || "") : "no morale lost"; }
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

  function battlePanel(b, H) {
    var html = "", qm = "";
    var B = function (fn, arg, label, cls, extra) { return '<button class="' + (cls || "secondary") + '" data-act="hb" data-fn="' + fn + '"' + (arg != null ? ' data-arg="' + esc(arg) + '"' : "") + (extra || "") + ">" + label + "</button>"; };
    var O = function (fn, arg, label, check, meta, lock, extra, info) {
      var ic = BICON[fn + ":" + arg];
      return opt({ act: "hb", attrs: 'data-fn="' + fn + '"' + (arg != null ? ' data-arg="' + esc(arg) + '"' : "") + (extra || ""), label: label, html: ic ? ic + inline(label) : null, check: check, meta: meta || null, lock: lock || null, info: info || null });
    };
    var A = PC.data.huntLines.advice, me = b.mine[0], en = b.enemies.filter(function (e) { return e.id === b.target; })[0];
    var rs = state.minigame.battle && state.minigame.battle.script; // a scripted setpiece (M10 PR 4)
    switch (b.step) {
      case "setup": html += setupPanel(b); break;
      case "hunterChoice":
        var more = b.enemies.length > 1;
        qm = qmSays(A.hunter, H);
        html += bigs([{ fn: "hunterChoice", arg: "fight", label: "Fight " + (more ? "them" : "her"), kind: "primary", note: more ? (b.condition === "Fog" ? "you take the nearest" : "you take the " + esc(en.name || en.cls)) : "to the end" },
          { fn: "hunterChoice", arg: "flee", label: "Run for it", check: chk(b.runCheck), note: runCost(b.fleeMorale) }]);
        break;
      case "chase": case "press":
        var fleeing = b.chaseMode === "flee";
        html += b.step === "press" ? ask("She's pulling away") + '<p class="small">You\'re faster. Keep after her, and you give up your next sighting this action.</p>' + bigs([{ fn: "press", arg: "yes", label: "Press the chase", kind: "primary" }, { fn: "press", arg: "no", label: "Let her go" }]) :
          fleeing ? ask("Run for it", chk(b.check)) + bigs([{ fn: "doChase", label: "Run for it", kind: "primary", note: "a setback and she catches you" }], 1) : ask("She's running", chk(b.check)) + bigs([{ fn: "doChase", label: "Give chase", kind: "primary", note: "clean, and you're right on top of her" }], 1);
        break;
      case "position":
        var far = b.range !== "close";
        // Close by, staying and pulling away are two different rolls (1-50), so each has its own odds.
        html += far ? ask("Pick your range", chk(b.check)) + bigs([
          { fn: "doPosition", arg: "close", label: "Close in", note: "near enough for grape and boarding", kind: "primary" }, { fn: "doPosition", arg: "far", label: "Keep your distance", note: "trade shots from here" }]) :
          ask("Pick your range") + '<div class="acts two">' + opts([O("doPosition", "close", "Stay on her", chk(b.check)), O("doPosition", "far", "Open the range", chk(b.openCheck))]) + "</div>";
        qm = en && en.guns * 2 <= en.startGuns && far ? qmSays(A.closeNow, H) : "";
        // S13: before the window you can take on the sloop fighting Twopenny.
        if (rs && PC.seaScript.canSwitch(state, state.minigame)) html += '<button class="slimbtn" data-act="rgswitch"><b>Go after the sloop on Twopenny</b><span>he takes yours</span></button>';
        break;
      case "exchange":
        var ex = b.exchange, rc = rawCheck("Exchange", ex.edge, ex.parts);
        var shots = [["round", "Round", "breaks guns and hull"], ["chain", "Chain", "slows her down"], ["grape", "Grape", "cuts down her crew", b.grapeLock]];
        if (b.gunnersEye) { shots.push(["rigging", "Her rigging", "Gunner's Eye: slows her down"]); shots.push(["rudder", "Her rudder", "Gunner's Eye: a heavy hit, and she can't change the range"]); }
        html += ask("Pick your shot", rc) + bigs(shots.map(function (x) { return { fn: "doExchange", arg: x[0], label: x[1], note: x[2], lock: x[3], kind: "primary", icon: "doExchange:" + x[0] }; }), shots.length > 3 ? 2 : 3);
        qm = qmSays(!b.grapeLock && me && en && me.crew >= 0.75 * en.crew ? A.grape : en && en.speed >= me.speed ? A.chain : A.fire, H);
        break;
      case "decision":
        var hurt = me.hull < 0.6 * me.hullMax;
        qm = qmSays(hurt ? A.run : !b.boardLock && me.crew >= 0.75 * (en ? en.crew : 1) ? A.board : A.fire, H);
        var fight = { fn: "decide", arg: "fire", label: "Fight on", note: "a new round", kind: b.boardLock ? "primary" : "second" }, board = { fn: "decide", arg: "board", label: "Board her", check: chk(b.grappleCheck), lock: b.boardLock, kind: "primary", note: en ? "to get across · " + me.crew + " of yours against " + en.crew : null };
        html += ask("What now?", null, '<button class="line" data-act="hb" data-fn="decide" data-arg="strike" data-warn="The battle is lost if you do. They\'ll take your ship, and you with her.">Strike your colors</button>') +
          bigs(b.boardLock ? [fight, board] : [board, fight]) + slim({ fn: "decide", arg: "flee", label: "Break off and run", check: chk(b.runCheck), note: runCost(b.fleeMorale, " if you get away") });
        break;
      case "grapple":
        html += ask("Alongside her", chk(b.check)) + bigs([{ fn: "doGrapple", label: "Board her", kind: "primary", note: "a partial costs you a volley" }], 1);
        break;
      case "repel":
        html += ask("She's boarding you", chk(b.check)) + bigs([{ fn: "doRepel", label: "Repel boarders", kind: "primary", note: "clean, and you cut her loose" }], 1);
        break;
      case "clash":
        html += ask("What do you do?") + '<div class="acts">' + opts(b.actions.filter(function (a) { return a.id !== "back"; }).map(function (a) { return O("doAction", a.id, a.label, chk(a.check), a.warn ? '<span class="lock">' + esc(a.warn) + "</span>" : null, a.lock, a.warn ? ' data-warn="' + esc(a.warn) + '"' : "", cap1(a.note) + "."); })) + "</div>";
        b.actions.forEach(function (a) { if (a.id === "back" && !a.lock) html += slim({ fn: "doAction", arg: "back", label: a.label, note: esc(a.note) }); });
        break;
      case "grenade":
        html += ask(b.board && b.board.meBoarding ? "Boarding her" : "She's boarding you") + bigs([
          { fn: "grenade", arg: "yes", label: "Throw a grenade", kind: "primary", note: "you strike first, and one more falls (you have " + PC.items.count(state, "Blackpowder Grenade") + ")" },
          { fn: "grenade", arg: "no", label: "Keep it", check: chk({ type: "Strike First", dr: Math.max(0, Math.min(8, en ? en.rating : 0)) }), note: "to strike first" }]);
        break;
      case "retarget":
        var on = b.enemies.filter(function (e) { return !e.out; });
        if (on.length === 1) { html += ask("The " + esc(on[0].name || on[0].cls) + " is still fighting") + bigs([{ fn: "retarget", arg: on[0].id, label: "Turn on her", kind: "primary", note: esc(on[0].cls.toLowerCase() + ", " + on[0].guns + " guns, " + on[0].crew + " crew") }], 1); break; }
        html += ask("Who next?") + bigs(b.enemies.filter(function (e) { return !e.out; }).map(function (e, i) { return { fn: "retarget", arg: e.id, label: e.name || e.cls, kind: i ? "second" : "primary", note: esc(e.cls.toLowerCase() + ", " + e.crew + " crew") }; }));
        break;
      case "endure":
        html += ask("Your ship is going down", chk(b.check)) + bigs([{ fn: "doEndure", label: "Hold on", kind: "primary" }], 1);
        break;
    }
    if (state.settings.showDice && b.lastExchange) html += '<div class="dice">Last Exchange: dice ' + b.lastExchange.dice.join(" + ") + ", edge " + signed(b.lastExchange.edge) + " · " + b.lastExchange.outcome + "</div>";
    if (state.settings.showDice && b.lastClash) html += '<div class="dice">Last clash: dice ' + b.lastClash.dice.join(" + ") + ", edge " + signed(b.lastClash.edge) + " · " + b.lastClash.outcome + "</div>";
    return html + qm;
  }

  // After the battle (§21.15, §22.7; A7, A10, A11 of the M5 playtest).
  // The battle's own chips (the dead, the wounded, seasoning) show once, on
  // the first screen after it; repairs at sea show in their roll's box.
  function afterPanel(a, H, v) {
    if (a.prize) return prizeCard(a.prize, a, H);
    // What he took from every ship, on one page (1-37), or how the fight left him.
    var top = '<div class="sctop" data-land="after"><span class="scwhere">' + esc(afterWhere(H)) + '</span><span class="scchip">After the battle</span></div><div class="scbody">';
    var on = '<button class="primary" data-act="hcarry" data-top="1">' + (state.minigame.script || H.encounter ? "Go on" : "Back to the hunt") + "</button></div>";
    if (a.settled.length) return top + tookPage(a, v) + '</div><div class="scfoot">' + on;
    var html = top + '<h2 class="sname1">After the fight</h2>' + mgLatest(v.log, v);
    // The battle's own (the dead, the hurt) when there was no prize screen to say it.
    html += chips((a.battleChips || []).filter(function (c) { return !/^(Morale|New tag)/.test(c.text); }).concat(a.summary || [])) + "</div>" + '<div class="scfoot">';
    if (!a.repairDone) return html + opts([opt({ act: "hrepair", label: "Repairs at sea", check: chk(a.repairCheck), meta: (function () { var sh = PC.hunt.repairShares(state); return "Repair & Refit on the " + Math.round(a.hpLost) + " hull lost. Clean restores " + Math.round(sh.clean * 100) + "% of it, partial " + Math.round(sh.partial * 100) + "%."; })() })]) + "</div>";
    return html + on;
  }
  // The ships and what became of each; what went into the hold; everything
  // else, the morale's reasons a tap or a hover away (1-18, 1-37).
  function tookPage(a, v) {
    var t = a.totals, sg = function (n) { return (n > 0 ? "+" : "−") + gold(Math.abs(n)); }, art = PC.data.shipArt;
    var line = function (k, val, cls) { return '<div class="sofar"><span>' + k + "</span><b" + (cls ? ' class="' + cls + '"' : "") + ">" + val + "</b></div>"; };
    var ships = a.settled.map(function (x) {
      var pic = art(x.cls), hold = x.word === "your flagship" ? "" : x.hold ? " · " + x.hold + " hold" : "";
      return '<div class="tship">' + (pic ? '<img src="' + assetUrl(pic) + '" alt="">' : "") + "<div><b>" + esc(x.name || cap1(anA(x.cls))) + "</b><span>" + esc(cap1(x.word)) + (x.hands ? " · " + plural(x.hands, "hand") + " aboard" : "") + hold + "</span></div></div>";
    }).join("");
    var cap = PC.crew.holdCapacity(state), used = PC.crew.slotsUsed(state);
    var into = a.taken.map(function (g) { return line(dirtyName(cap1(g.what), g.dirty), g.n); }).join("") + (a.prov ? line("Provisions", a.prov) : "") || "<p>Nothing.</p>";
    var rest = (t.gold ? line(t.pot === "purse" ? "Gold to your purse" : "Gold to the crew", "+" + gold(t.gold), "good") : "") +
      (a.guns ? line("Guns to the <i>" + esc(a.gunsTo) + "</i>", "+" + a.guns + (a.gunsTo === state.ship.name ? ", now " + state.ship.guns + " of " + state.ship.gunsMax : ""), "good") : "") +
      (t.dead || t.hurt ? line("Your hands", [t.dead ? t.dead + " dead" : "", t.hurt ? t.hurt + " wounded" : ""].filter(Boolean).join(", "), "bad") : "") +
      (t.morale.n || t.morale.why.length > 1 ? line("Morale", UI.tip((t.morale.n ? sg(t.morale.n) : "No change") + ", now " + t.morale.now, t.morale.why.join(", ") + ".", "Morale"), t.morale.n > 0 ? "good" : t.morale.n < 0 ? "bad" : "") : "") +
      t.rows.map(function (r) { var good = /^standing/.test(r.k) ? r.n > 0 : r.k === "dread" ? null : r.n < 0; return line(esc(r.label), sg(r.n), good == null ? "" : good ? "good" : "bad"); }).join("");
    return '<h2 class="sname1">What you took</h2>' + (newsWorthTelling(v.log) ? mgLatest(v.log, v) : "") + '<div class="tcols"><section><h3>' + (a.settled.length > 1 ? "Ships" : "The ship") + "</h3>" + ships + "</section><section><h3>Into the hold</h3>" + into +
      line("Your hold", used + " of " + cap + (used >= cap ? ", full" : ""), used >= cap ? "accent" : "") + '<span class="hbar thold"><i style="width:' + Math.min(100, Math.round(100 * used / Math.max(1, cap))) + '%"></i></span></section><section><h3>The rest</h3>' + rest + chips(t.other) + "</section></div>";
  }
  function afterWhere(H) { return state.minigame.script ? "Off Ocracoke" : titled(H.waters); }

  // One struck ship, settled on one page (Prize hunting 3a-3c): her crew and
  // her ship are rows that open, one at a time, each showing what's chosen;
  // her cargo is always open. On a wide screen all three stand side by side.
  // The rows open by themselves (js/ui.js, [data-prow]); css .prizing.
  var pickRows = [];
  UI.prow = null; // which row is open; never saved
  // What he'd picked on a ship he left for another of the battle's: kept until
  // he settles her; never saved. drawnPrize is the one on the screen.
  var drafts = null, drawnPrize = null;
  function keepDraft() {
    if (!drawnPrize) return;
    if (!drafts || drafts.game !== state.minigame.key) drafts = { game: state.minigame.key, by: {} };
    var m = drafts.by[drawnPrize.id] = {};
    document.querySelectorAll('.settling input[type="radio"]:checked').forEach(function (x) { m[x.name] = x.value; });
    document.querySelectorAll(".settling input[type=\"number\"]").forEach(function (x) { m[x.id] = Number(x.value) || 0; });
  }
  // A flag with nothing beside it.
  function flagOnly(flag) { return flagTag(flag, null).replace(/<\/svg>[\s\S]*$/, "</svg></span>"); }
  function prizeCard(p, a, H) {
    pickRows = [];
    if (UI.prow && UI.prow.id !== p.id) UI.prow = null;
    var many = a.prizes.length > 1, her = p.name || p.cls.toLowerCase(), left = drafts && drafts.game === state.minigame.key && drafts.by[p.id] || null;
    var was = function (n, dflt) { return left && left[n] != null ? left[n] : dflt; };
    // Two ships or more: a button for each at the top; one that's settled is
    // greyed, with what became of her (1-35).
    var tabs = !many ? "" : '<div class="ptabs" role="group" aria-label="Which ship">' + a.prizes.map(function (x) {
      return '<button type="button" class="ptab' + (x.on ? " on" : "") + '" data-act="hlook" data-id="' + esc(x.id) + '" aria-pressed="' + x.on + '"' + (x.done ? " disabled" : "") + ">" + flagOnly(x.flag) + "<span><b>" + esc(x.name || cap1(anA(x.cls))) + "</b><small>" + (x.done ? "✓ " + esc(x.done) : esc(x.cls.toLowerCase())) + "</small></span></button>";
    }).join("") + "</div>";
    var html = '<div class="sctop" data-land="after"><span class="scwhere">' + esc(afterWhere(H)) + '</span><span class="scchip">' + (many ? (a.left ? a.left + 1 + " to settle" : "The last one") : "The prize") + "</span></div>" +
      '<div class="scbody"><div class="ptop"><h2 class="sname1 yours">' + (many ? (a.prizes.length === 2 ? "Both ships are yours!" : "All " + (["", "", "", "three", "four", "five"][a.prizes.length] || a.prizes.length) + " ships are yours!") : esc((p.name ? "The " + p.name : cap1(anA(p.cls))) + " is yours!")) + "</h2>" + tabs + '<p class="spareline"></p></div>' +
      '<p class="swho">' + flagTag(p.flag, null) + "&nbsp;<span>" + esc(p.cls.toLowerCase()) + "</span>" + (p.dirty ? "&ensp;" + dirtyName("dirty", true, false, true) : "") + p.heat.map(function (c) { return '&ensp;<span class="bad">' + esc(c.text) + "</span>"; }).join("") + "</p>";

    // Her cargo: defaults fill the free space densest first, as before.
    var free = PC.crew.slotsFree(state), per = p.hold.per, tRoom = PC.crew.treasureRoom(state), rows = [];
    if (p.treasure) { var t0 = Math.min(p.treasure, tRoom); rows.push({ what: "treasure", label: "Treasure", have: p.treasure, def: t0 }); free -= Math.ceil((p.hold.treasure + t0) / per) - Math.ceil(p.hold.treasure / per); }
    Object.keys(p.goods).sort(function (x, y) { return PC.data.goods[y].base - PC.data.goods[x].base; }).forEach(function (g) {
      var d = Math.max(0, Math.min(p.goods[g], free)); free -= d; rows.push({ what: g, label: g, have: p.goods[g], def: d });
    });
    if (p.provisions) { var d = Math.max(0, Math.min(p.provisions, free)); free -= d; rows.push({ what: "provisions", label: "Provisions", have: p.provisions, def: d }); }
    var cargo = '<section class="pcargo"><div class="phead"><h3>Her cargo</h3>' +
      // #35: everything she carries in one tap (what won't fit stays in her hold, and the bar says so).
      (rows.length > 1 ? '<button type="button" class="secondary" data-takeall="' + rows.map(function (r, i) { return "pk-" + i; }).join(" ") + '">Take all</button>' : "") + "</div>" +
      (rows.length ? rows.map(function (r, i) {
        var id = "pk-" + i;
        pickRows.push({ id: id, what: r.what });
        return '<div class="pgood"><span>' + esc(r.label) + (r.what === "treasure" ? ' <span class="note">five to a cargo slot</span>' : "") + "</span>" +
          '<span class="stepper"><button type="button" data-step="' + id + '" data-d="-1" aria-label="Fewer">−</button><span class="ofn"><input id="' + id + '" type="number" inputmode="numeric" min="0" max="' + r.have + '" step="1" value="' + Math.min(r.have, was(id, r.def)) + '" aria-label="' + esc(r.label) + ' to take"> of ' + r.have + '</span><button type="button" data-step="' + id + '" data-d="1" aria-label="More">+</button><button type="button" class="maxin" data-step="' + id + '" data-d="max">Max</button></span></div>';
      }).join("") + totalSlot(function () { return pickBar(p); }, "pbar") : "<p>Nothing in her hold worth taking.</p>") + "</section>";

    var radio = function (name, val, label, note, lock, on) {
      if (left && left[name] != null) on = left[name] === val;
      return '<label class="pick' + (lock ? " locked" : "") + '"><input type="radio" name="' + name + '" value="' + esc(val) + '" data-said="' + esc(label) + '"' + (on ? " checked" : "") + (lock ? " disabled" : "") + "><span><b>" + esc(label) + "</b>" +
        (note || lock ? '<span class="note">' + esc(lock || note) + "</span>" : "") + "</span></label>";
    };
    var row = function (key, head, group, body) {
      return '<section class="prow' + (UI.prow && UI.prow.key === key ? " open" : "") + '" data-key="' + key + '" data-prize="' + esc(p.id) + '" data-group="' + group + '"><button type="button" class="prowh" data-prow="' + key + '" aria-expanded="' + !!(UI.prow && UI.prow.key === key) + '"><span class="ph">' + esc(head) + '</span><span class="pnow"></span>' + UI.CARET + '</button><h3>' + esc(head) + '</h3><div class="prowb">' + body + "</div></section>";
    };
    // Her people first: hands who join count toward what her hull needs (Playtest Pins 0.13, 1-49).
    var people = row("crew", "Her crew (" + p.crew + ")", "h-crew",
      radio("h-crew", "release", "Let them go", null, null, true) +
      radio("h-crew", "recruit", "Sign on the willing", p.volunteers ? p.volunteers + " " + p.volTier + (p.volunteers === 1 ? " hand" : " hands") : null, p.volunteers ? null : "Nobody wants to", false) +
      radio("h-crew", "execute", "Execute them", "Dread +3, and half the Heat" + (p.execute.legal ? "" : ". " + p.execute.why), null, false));
    // Her guns (1-39): the fleet menu's arrows, pointing at the ship that gets them.
    var gunsBody = p.gunRoom ? '<div class="mvbox stepper"><div class="mvhead"><b>' + esc(p.myShip) + "</b><b>" + esc(cap1(her)) + '</b></div><div class="mvrow guns"><span class="mvn">' + totalSlot(function () { return "<b>" + (p.myGuns + val("pk-guns")) + "</b>"; }, "") + "<small>of " + p.myGunsMax + '</small></span><button type="button" class="arr" data-step="pk-guns" data-d="1" aria-label="One gun to the ' + esc(p.myShip) + '">◂</button><button type="button" class="secondary" data-step="pk-guns" data-d="max">Take max</button><button type="button" class="arr" data-step="pk-guns" data-d="-1" aria-label="One gun back to her">▸</button><span class="mvn">' +
        totalSlot(function () { return "<b>" + (p.guns - val("pk-guns")) + "</b>"; }, "") + "<small>of " + p.gunsMax + '</small></span></div><input id="pk-guns" type="number" class="gunbox" tabindex="-1" aria-hidden="true" min="0" max="' + p.gunRoom + '" value="' + Math.min(p.gunRoom, was("pk-guns", 0)) + '"></div>' : '<p class="note">' + (p.guns ? "Every gun port on the <i>" + esc(p.myShip) + "</i> is full." : "She has no guns left.") + "</p>";
    var guns = row("guns", "Her guns", "", gunsBody);
    if (p.captives) people += row("captives", plural(p.captives, "captive") + " aboard", "h-cap",
      radio("h-cap", "free", "Free them in port", "Freed at a free port, for a reward", null, true) +
      radio("h-cap", "recruit", "Sign them on", "They all join as Green hands, as berths allow", null, false) +
      radio("h-cap", "leave", "Leave them with her", null, null, false));
    drawnPrize = p;
    var hull = row("hull", "Her ship", "h-hull", p.hullOptions.map(function (o) {
      var off = o.id === "fleet" && o.officers.length ? '<select class="hofficer" aria-label="Who captains her">' + o.officers.map(function (x) { return '<option value="' + esc(x.id) + '" data-qm="' + esc(x.qm || "") + '">' + esc(x.name + " (" + x.type + (x.qm ? ", Quartermaster" : "") + ")") + "</option>"; }).join("") + '</select><p class="notice warn qmwarn" hidden></p>' : "";
      // #46: which prize she replaces, and what becomes of the old one.
      if (o.id === "replace" && o.olds) off = '<div class="swaprow small">In place of <select class="hreplace">' + o.olds.map(function (x) {
          return '<option value="' + esc(x.id) + '" data-locks="' + esc(JSON.stringify(x.locks || {})) + '"' + (x.lock ? " disabled" : "") + ">" + esc(x.name + " · crew " + x.crew + " · hold " + x.cargo + (x.over ? " · " + x.over + " would go over the side" : "") + (x.lock ? " · " + x.lock : "")) + "</option>";
        }).join("") + '</select> · then <label><input type="radio" name="h-oldfate" value="release" checked> let her go</label> <label><input type="radio" name="h-oldfate" value="scuttle"> sink her</label>' +
        (o.olds.some(function (x) { return x.over; }) ? '<p class="notice warn" style="margin:4px 0">Her hold is smaller than the one she replaces: what no longer fits goes over the side.</p>' : "") + "</div>";
      var note = o.note + (o.addsHold && o.id !== "swap" ? ". " + (o.addsHold > 0 ? "+" : "−") + Math.abs(o.addsHold) + " hold" : "");
      // Before he moves his flag to her: what she's like to sail and to keep (B-4).
      if (o.id === "flagship" || o.id === "swap") { var ff = UI.flagFacts(Object.assign({}, PC.data.hunt.CLASSES[p.cls], { cls: p.cls, gunsMax: p.gunsMax, hullMax: p.hullMax })); note += ". Speed " + ff.speed + ", " + (ff.min || "no") + " hands to hunt, a " + gold(ff.fee) + " port fee at " + ff.port + ", about " + gold(ff.repair) + " for a full repair"; }
      return '<div class="hullopt" data-locks="' + esc(JSON.stringify(o.locks)) + '" data-note="' + esc(note) + '">' + radio("h-hull", o.id, o.label, note, o.lock, o.id === "release") + (off ? '<div class="hullmore">' + off + "</div>" : "") + "</div>";
    }).join(""));
    // Her captain (§17.4.8, §17.4.4): a bounty target or a French straggler. His words come first, so his part is always open.
    var fate = !p.captainFate ? "" : '<section class="pfate"><h3>Her captain, ' + esc(p.captainFate.name || "") + '</h3><div class="person">' + (p.captainFate.person ? castFrame(p.captainFate.person, { w: 84, known: true }) : "") + '<p class="pmain">' + inline(p.captainFate.setup) + "</p></div>" + '<div class="pfopts">' +
      p.captainFate.options.map(function (o, i) { return radio("h-capt", o.id, o.label, o.note, null, i === 0); }).join("") + "</div></section>";
    return html + fate + '<div class="pcols"><div class="pgrp">' + people + guns + '</div><div class="pgrp">' + hull + "</div>" + cargo + '</div></div><div class="scfoot"><button class="primary" data-act="hprize">Settle the ' + esc(her) + "</button></div>";
  }
  // ---- Between two actions (4a): this hunt so far, and hunt on or home ----
  function betweenPanel(v, H) {
    var g = state.minigame, home = N().nodeData(g.home || N().here(state)), t = g.tally || { ships: {}, crew: 0, purse: 0, treasure: 0, goods: 0, dead: 0, hurt: 0 }, w = UI.seaCondition(g);
    var cap = PC.crew.holdCapacity(state), used = PC.crew.slotsUsed(state), can = H.apLeft >= 1 && H.apUsed < H.maxAp;
    var line = function (k, val, cls) { return '<div class="sofar"><span>' + k + "</span><b" + (cls ? ' class="' + cls + '"' : "") + ">" + val + "</b></div>"; };
    var ships = Object.keys(t.ships).map(function (c) { return t.ships[c] + " " + c.toLowerCase() + (t.ships[c] > 1 ? "s" : ""); }).join(", ");
    var html = '<div class="sctop"><span class="scwhere">' + esc(titled(H.waters)) + '</span><span class="scchip">Action ' + H.apUsed + " of " + H.maxAp + '</span></div><div class="scbody"><h2 class="sname1">The horizon is empty</h2>';
    if (newsWorthTelling(v.log)) html += mgLatest(v.log, v);
    html += '<div class="sofarbox"><h3>This hunt so far</h3>' + line("Prizes", ships || "none") + (t.crew || !t.purse ? line("Crew gold", (t.crew ? "+" : "") + gold(t.crew), t.crew ? "good" : "") : "") + (t.purse ? line("Your purse", "+" + gold(t.purse), "good") : "") +
      line("Treasure", t.treasure) + line("Goods", t.goods) + (t.dead || t.hurt ? line("Hands", [t.dead ? t.dead + " dead" : "", t.hurt ? t.hurt + " wounded" : ""].filter(Boolean).join(", "), "bad") : "") + "</div>" +
      line("Your hold", used + " of " + cap + (used >= cap ? ", full" : ""), used >= cap ? "accent" : "");
    if (H.readAhead && H.readAhead.seen) html += line("The weather ahead", wxBadge(H.readAhead.seen));
    var per = Math.ceil(PC.world.headsAtSea(state) / 5 * (PC.state.seasonName(state) === "Winter" ? 1.5 : 1)), left = Math.floor(PC.crew.food(state) / Math.max(1, per));
    if (left <= 1) html += '<p class="redbox">' + (left ? "<b>Provisions feed one more action.</b> After that the crew go hungry." : "<b>Provisions won't feed another action.</b> The crew will go hungry.") + "</p>";
    html += '</div><div class="scfoot">' + (can ? '<button class="primary" data-act="hmore" data-cost-ap="1">Keep hunting<small>1 action</small></button>' : '<button class="second" disabled>Keep hunting<small>' + (H.apLeft < 1 ? "No actions left this season" : "A hunt is at most three actions") + "</small></button>") +
      '<button class="' + (can ? "second" : "primary") + '" data-act="hhome">' + esc(home.kind === "ocean" ? "Stop hunting" : "Sail home to " + home.name) + "</button>";
    return html + (PC.hunt.sailOnOptions(state, g).length ? '<button class="line" data-act="huntsheet">Sail somewhere else…</button>' : "") + "</div>";
  }
  // After a battle and between actions: the scouting layout too (css .prizing).
  UI.prizing = function () {
    var g = state && state.current && state.current.screen === "minigame" && state.minigame;
    if (!g || g.kind !== "hunt" || g.pending || UI.fighting()) return "";
    if (g.phase === "batchEnd") return " prizing";
    return g.phase === "after" ? " prizing" + (g.after.repairDone && (g.after.current || g.after.queue.length) || (g.after.settled || []).length ? " settling" : "") : "";
  };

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
      if (note) note.textContent = lock || d.dataset.note;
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
    // Who can be spared, with this ship's crew counted once she's kept (1-34b).
    var sp = document.querySelector(".spareline"), p = drawnPrize;
    if (sp && p) {
      var hs = p.hands, hp = (document.querySelector('input[name="h-hull"]:checked') || {}).value, need = hp === "prize" || hp === "fleet" ? p.crewMin : 0;
      var join = (on("h-crew") ? p.volunteers || 0 : 0) + (on("h-cap") ? p.captives || 0 : 0);
      var who_ = (hs.min ? [hs.ship + " " + hs.min] : []).concat(hs.kept.map(function (k) { return k.name + " " + k.n; })).concat(need ? [(p.name || p.cls) + " " + need] : []);
      sp.innerHTML = "<span>Hands to spare <b>" + Math.max(0, hs.spare + join - need) + "</b></span><small>" + esc(hs.fit + " fit" + (join ? ", " + join + " joining" : "") + (who_.length ? ": " + who_.join(", ") : "")) + "</small>";
    }
    // Each row says what's chosen in it.
    document.querySelectorAll(".prow").forEach(function (w) {
      var x = w.querySelector('input[name="' + w.dataset.group + '"]:checked'), now = w.querySelector(".pnow");
      if (now && w.dataset.key === "guns") { var gb = document.getElementById("pk-guns"), gn = gb ? Number(gb.value) || 0 : 0; now.textContent = !gb ? (drawnPrize && drawnPrize.guns ? "No room for more" : "None left") : gn ? "Take " + gn : "Leave them"; }
      else if (now) now.textContent = x ? x.dataset.said : "";
    });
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
    var over = used - cap;
    return '<div class="phead small"><span>Your hold after</span><b' + (over > 0 ? ' class="bad"' : "") + ">" + used + " of " + cap + (over > 0 ? "" : used === cap ? ", full" : "") + "</b></div>" + holdBarHtml({ cap: cap, prov: h.provisions, goods: h.goods, treasure: h.treasure, treasureDirty: state.cargo.treasure.dirty || 0, add: add + tAdd, addLabel: "Taking on" }) +
      (over > 0 ? '<p class="redbox">' + over + " too many: what doesn't fit stays with her." + (p.hullOptions.some(function (o) { return o.addsHold > 0 && !o.lock; }) ? " Keep her, and her hold joins yours." : "") + "</p>" : "");
  }

  function gameOverPanel(v) {
    var go = v.hunt.gameOver || {};
    if (go.how === "captured" && PC.prison) return '<div class="prose dropcap">' + prose(PC.data.prison.lines.capturedSea) + "</div>" +
      '<div class="actions"><button class="primary" data-top="1" data-act="mgleave">Continue</button></div>';
    return '<div class="prose dropcap">' + prose(PC.data.huntLines.gameOver[go.how === "died" ? "died" : "captured"]) + "</div>" +
      '<div class="actions"><button class="primary" data-act="endgameover">See how it ended</button></div>';
  }

  // Somebody who attacks first goes straight to fight or run, on one screen
  // (8k). A hunt that starts any other way shows her first, with "Face her".
  function faceThem() { var g = state.minigame; if (g && g.kind === "hunt" && g.phase === "hunter" && !g.pending) PC.hunt.meetHunter(state, g); }

  // ---- What the buttons do ----

  UI.handle({
    // ---- The prize hunt (Milestone 5) ----
    "hunt": function (el) { if (UI.leaveAsks(el)) return; UI.mgMark = 0; var f = UI.devForce; UI.devForce = null; PC.hunt.start(state, { force: f }); faceThem(); },
    "huntsheet": function () { UI.huntSheet = !UI.huntSheet; },
    "hnext": function () { markLog(); PC.hunt.next(state, state.minigame); faceThem(); },
    "hengage": function () { fightWas = null; markLog(); PC.hunt.engage(state, state.minigame); },
    "hhunter": function () { markLog(); PC.hunt.meetHunter(state, state.minigame); },
    "hwon": function () { markLog(); UI.seeWin(state.minigame); },
    "hb": function (el) {
      // Wounded, leading or dueling asks first (Playtest Pins 0.12, 2-10).
      if (el.dataset.warn && confirmFirst(el, el.textContent.trim(), el.dataset.warn, el.dataset.arg === "strike" ? "Strike your colors" : "Do it anyway")) return;
      markFight();
      var a = el.dataset.arg, fn = el.dataset.fn;
      if (fn === "press" || fn === "grenade") a = a === "yes";
      // A scripted setpiece battle's Decision goes through its
      // controller (the Rearguard's confirms; M10 PR 4).
      if (state.minigame.script && fn === "decide") return PC.seaScript.decide(state, state.minigame, a);
      PC.hunt.battle(state, state.minigame, fn, a);
    },
    "rgcard": function (el) { markFight(); PC.seaScript.cardChoice(state, state.minigame, +el.dataset.i); },
    "rgswitch": function () { markFight(); PC.seaScript.switchTarget(state, state.minigame); },
    "horder": function (el) { PC.hunt.battle(state, state.minigame, "order", el.dataset.ship, el.dataset.kind, el.dataset.foe); },
    "ordersheet": function (el) { UI.orderSheet = UI.orderSheet ? null : el.dataset.ship; orderPick = null; },
    "orderpick": function (el) { orderPick = { kind: el.dataset.kind, foe: el.dataset.foe }; },
    "ordergive": function () {
      var id = UI.orderSheet, now = PC.combat.orderChoices(state, state.minigame.battle, id), p = orderPick;
      UI.orderSheet = null; orderPick = null;
      if (p && now && (p.kind !== now.kind || (p.kind === "take" && p.foe !== now.foe))) PC.hunt.battle(state, state.minigame, "order", id, p.kind, p.foe);
    },
    "hbeaten": function (el) { fightWas = null; markLog(); PC.hunt.battle(state, state.minigame, "setFleetOrder", el.dataset.what); PC.hunt.battle(state, state.minigame, "engage"); },
    "hstanddown": function () { PC.hunt.standDown(state, state.minigame); markLog(); },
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
      drawnPrize = null; UI.prow = null;
      var rp = document.querySelector(".hreplace");
      PC.hunt.settlePrize(state, state.minigame, { hull: pick("h-hull", "release"), crew: pick("h-crew", "release"), captives: pick("h-cap", "free"), officer: off ? off.value : null, cargo: cargo,
        guns: document.getElementById("pk-guns") ? val("pk-guns") : 0, replace: rp ? rp.value : null, oldFate: pick("h-oldfate", "release"), captain: pick("h-capt", null) });
    },
    "hlook": function (el) { keepDraft(); markLog(); PC.hunt.lookAt(state, state.minigame, el.dataset.id); },
    "hcarry": function () { drafts = null; drawnPrize = null; markLog(); PC.hunt.carryOn(state, state.minigame); if (state.minigame.event && state.minigame.over) PC.minigames.leave(state); else faceThem(); },
    "hmore": function () { markLog(); PC.hunt.anotherBatch(state, state.minigame); faceThem(); },
    "hhome": function () { PC.hunt.sailHome(state, state.minigame); PC.minigames.leave(state); },
    "sellhull": function (el) {
      var id = who("shipwright");
      // A sale that leaves cargo with no room forces a jettison: warn first (A9, G7).
      var hh = N().hullSaleHold(state, el.dataset.ship);
      // Every hull sale confirms first, with her hands and the net (3-26).
      var pv = N().hullSalePreview(state, el.dataset.ship);
      if (pv) {
        // Her name in the question, so the right ship is sold (Playtest Pins 0.15, 2-9).
        var sold = (state.fleet || []).filter(function (x) { return x.id === el.dataset.ship; })[0] || {}, whom = "the " + (sold.name || String(sold.cls || "ship").toLowerCase());
        var txt = (pv.home ? plural(pv.home, "hand") + " come" + (pv.home === 1 ? "s" : "") + " home" /* pin 1-11: no "Her" (it isn't her whole crew) */ : "None of her hands can come home") +
          (pv.across.length ? ", and " + pv.across.map(function (x) { return x.n + " go to the " + x.name; }).join(", ") : "") + (pv.paid ? "; " + pv.paid + " can't be berthed and " + (pv.paid === 1 ? "is" : "are") + " paid off (" + gold(pv.cost) + " gold)." : ".") +
          " Sale: " + gold(pv.sale) + ". Net: " + gold(pv.net) + ".";
        if (hh && hh.over) txt += "\n\nSelling her also takes " + hh.loses + " slots out of your hold. What's left won't fit, so this goes over the side:\n\n" +
          hh.plan.map(function (x) { return x.n + " " + (x.what === "provisions" ? "provisions lots" : x.what) + (x.dirty ? " (dirty)" : ""); }).join(", ") + "\n\nSell what you can first, or keep her.";
        if (confirmFirst(el, "Sell " + whom + "?", txt, hh && hh.over ? "Sell her anyway" : "Sell her")) return;
      }
      var r = N().sellHull(state, el.dataset.ship);
      say(id, firstName(id), r.line, null, null, r.gold ? { chips: [goldChip(r.gold), r.home ? textChip("officer", plural(r.home, "hand") + " back aboard") : null].concat((r.across || []).map(function (x) { return textChip("officer", plural(x.n, "hand") + " to the " + x.name); })).concat([r.paid ? textChip("officer", plural(r.paid, "hand") + " paid off: no berths" + (r.paidFromPurse ? " (" + gold(r.paidFromPurse) + " from your purse)" : "") + (r.paidInGoods.length ? " (they took " + r.paidInGoods.join(", ") + ")" : "")) : null])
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
    "oneArmed": function () {
      N().tavernActionDone(state); // the first Tavern action (§17.2)
      PC.scenes.enterScene(state, "ocr_oap");
    },
  });

  // For the files after this one.
  Object.assign(UI, { wxBadge: wxBadge, huntLatest: huntLatest, huntPanel: huntPanel, shipArtHtml: shipArtHtml });
})();
