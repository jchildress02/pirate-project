/* Pirate Chronicle — drawing the screen: scenes.
 *
 * Scenes and their results, events at sea, the cells and the break-out, the mutiny.
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});
  var UI = PC.ui;
  var state; UI.follow(function (s) { state = s; });
  var badge = UI.badge, inline = UI.inline, chips = UI.chips, rbox = UI.rbox, esc = UI.esc,
    prose = UI.prose, opts = UI.opts, opt = UI.opt, lrow = UI.lrow, plural = UI.plural, OUTCOME = UI.OUTCOME,
    N = UI.N, gold = UI.gold, placeInfo = UI.placeInfo, castFrames = UI.castFrames,
    DIVIDER = UI.DIVIDER, signed = UI.signed, aboard = UI.aboard, officerFace = UI.officerFace, INK = UI.INK,
    ic = UI.ic, apText = UI.apText, settings = UI.settings, confirmFirst = UI.confirmFirst;


  // ---- Imprisonment (§43; Milestone 8, PR 6) ----
  UI.jailSay = null; // the last step's lines and chips, shown above the choices
  var jailSeq = 0;
  UI.jailScreen = null;

  // ---- The mutiny (§24.13, §25.14; M9 PR 2) ----
  // The crew's demand, the five approaches, then (on a setback) the plea,
  // the crew's verdict and the last stand. Lines are PLACEHOLDERs (PH33).
  function mutinyResult(r) {
    if (!r) return "";
    var inner = badge(r.outcome) + '<div class="say">' + r.lines.map(function (l) { return inline(l); }).join("<br>") + "</div>" + chips(r.chips);
    return rbox(r.outcome, inner, "mutiny-" + r.approach + "-" + r.outcome);
  }
  function mutinyPanel() {
    var v = PC.mutiny.view(state);
    if (!v) return "";
    var html = storyHead(PC.state.seasonName(state) + " " + state.time.year + " · " + state.ship.name, "Mutiny") + '<div class="prose">' + prose(v.log.join("\n\n")) + "</div>";
    var side = '<p class="small">' + (v.loyal.length ? "With you: " + esc(v.loyal.join(", ")) + " (+" + Math.min(2, v.loyal.length) + " on your roll). " : "No officer stands with you. ") +
      (v.ringleader ? (v.ringleader.known ? "Leading them: <b>" + esc(v.ringleader.name) + "</b>." : "One of your officers is behind this, but you don't know which.") : "") + "</p>";
    if (v.stage === "approach") {
      return html + side + opts(v.approaches.map(function (a) {
        return opt({ act: "mutapproach", attrs: 'data-id="' + a.id + '"', label: a.label, check: a.lock ? null : PC.checks.assess(state, a.check, { conditions: [] }), meta: a.note, lock: a.lock });
      }));
    }
    html += mutinyResult(v.result);
    if (v.stage === "ringleaderFate") {
      return html + "<p>" + esc(v.ringleader ? v.ringleader.name : "He") + " is at your mercy.</p>" + opts([
        opt({ act: "mutfate", attrs: 'data-how="kill"', label: "Kill him", meta: "Dread +" + PC.data.mutiny.RINGLEADER_KILL_DREAD + "." }),
        opt({ act: "mutfate", attrs: 'data-how="ashore"', label: "Put him ashore at the next port", meta: "He leaves with nothing. Dread +" + PC.data.mutiny.RINGLEADER_ASHORE_DREAD + "." }),
        opt({ act: "mutfate", attrs: 'data-how="plank"', label: "Make him walk the plank", meta: "Dread +" + PC.data.mutiny.PLANK_DREAD + "." })]);
    }
    if (v.stage === "quelled") {
      var go = v.when === "departure" ? "Carry on" : "Back to work";
      return html + '<div class="actions"><button class="primary" data-act="mutcarry" data-top="1">' + go + "</button></div>";
    }
    if (v.stage === "plea" || v.stage === "lastStand" || v.stage === "over") html += mutinyResult(v.plea);
    if (v.stage === "plea") {
      return html + opts([opt({ act: "mutplea", label: "Plead your case", check: PC.checks.assess(state, v.pleaCheck, { conditions: [] }),
        meta: state.crew.morale < 15 ? "Clean: put ashore. Partial: marooned. Setback: they come for you." : "Clean or partial: put ashore. Setback: marooned." })]);
    }
    if (v.stage === "lastStand" || v.stage === "over") html += mutinyResult(v.stand);
    if (v.stage === "lastStand") {
      return html + opts([opt({ act: "mutstand", label: "Fight for your life", check: PC.checks.assess(state, v.standCheck, { conditions: [] }),
        meta: "Clean: you cut your way to a boat, Wounded. Partial: marooned, Wounded. Setback: killed, unless a friend gives his life for yours." })]);
    }
    return html + '<div class="actions"><button class="primary" data-act="mutafter" data-top="1">' + (v.ending === "marooned" ? "Alone on the sand" : "Continue") + "</button></div>";
  }

  function jailPanel() {
    var v = PC.prison.view(state);
    if (!v) return "";
    var J = PC.data.prison, html;
    if (v.kind === "marooned") {
      html = storyHead(PC.state.seasonName(state) + " " + state.time.year, v.tow ? "Adrift" : "Marooned") +
        // What just happened stands in its own box, not in the story above it too.
        (function () {
          var said = UI.jailSay ? (UI.jailSay.lines || []).concat((UI.jailSay.chips || []).map(function (c) { return c.text; })) : [];
          var told = v.log.slice(0, Math.max(0, v.log.length - said.length));
          return (told.length ? '<div class="prose dropcap">' + prose(told.join("\n\n")) + "</div>" : "") + jailResult();
        })();
      if (v.stage === "drift") html += opts([opt({ act: "jdrift", label: "Wait for a sail", meta: J.MAROON_AP + " actions pass." })]);
      else html += opts([opt({ act: "jrescue", label: v.tow ? "Hail her and ask for a tow" : "Hail her and ask to be taken aboard", check: PC.checks.assess(state, v.rescueCheck, { conditions: [] }),
        meta: v.tow ? "Clean: towed in to Norfolk. Partial: they want paying first. Setback: they sail on, and you wait again." : "Clean: taken aboard and landed at Norfolk. Partial: they want paying first. Setback: they sail on, and you wait again." })]);
      return html;
    }
    html = storyHead(PC.state.seasonName(state) + " " + state.time.year, v.name) +
      (v.standIn ? '<p class="note">St. Augustine isn\'t built yet: this cell stands in for its castle dungeon, and you\'ll be let go at Ocracoke.</p>' : "") +
      '<table class="ledger" style="max-width:520px">' + lrow("The charge", esc(v.charge || "")) + lrow("Cell actions left this season", String(v.ap)) +
      lrow("Your ship", { port: "waiting in port with your Quartermaster" + (v.impoundIn != null ? ". The Admiralty impounds her in " + plural(v.impoundIn, "more cell action") : ""), lost: "lost", impounded: "impounded", sailed: "gone: your crew sailed without you" }[v.ship] || "") +
      (v.ashore ? lrow("Your crew", plural(v.ashore, "hand") + " waiting for you ashore") : "") + "</table>" +
      (UI.jailSay ? jailResult() : '<div class="prose">' + prose(v.log.slice(-3).join("\n\n")) + "</div>");
    var turn = opt({ act: "jseason", label: "Let the season turn", meta: "The world goes on without you." });
    if (v.stage === "interrogate") {
      html += '<div class="prose">' + prose(J.lines.interrogation) + "</div>";
      if (!v.secrets.length) return html + opts([opt({ act: "jresist", label: "Tell them nothing", meta: "You have no secrets worth their trouble." })]);
      var offer = J.lines.talkOffer[v.offer];
      return html + '<p class="small">Your secrets: ' + v.secrets.map(function (x) { return esc(x.name) + " (" + x.size + ")"; }).join(", ") + " · " + plural(v.points, "point") + ".</p>" + opts([
        opt({ act: "jresist", label: "Resist", check: PC.checks.assess(state, v.resist, { conditions: [] }),
          meta: "Clean: nothing given up. Partial: you give up one small secret of your choosing. Setback: they take one at random." }),
        opt({ act: "jtalk", label: "Talk freely", meta: inline(offer) + " Exposes every secret, with every cost, and earns the Snitch tag.", lock: v.offer === "laugh" ? "What you know isn't worth a lighter sentence" : null }),
      ]);
    }
    if (v.stage === "givePick") return html + '<p>Give them one:</p>' + opts(v.pick.map(function (x) { return opt({ act: "jgive", attrs: 'data-id="' + esc(x.id) + '"', label: x.name, meta: "If exposed: " + esc(x.penalty) }); }));
    var ev = PC.escape ? PC.escape.view(state) : null;
    // An escape under way (§43.9) takes over the screen.
    if (ev && ev.breakout) return html + breakoutBlock(ev);
    var beats = ev ? officerBeats(ev) : "";
    if (beats) return html + beats;
    var escapeHtml = ev && ev.inCell ? escapeBlock(ev) : "";
    if (v.stage === "held" || v.stage === "awaitTrial") {
      var what = v.stage === "held" ? plural(v.left, "more action") + " here, then a fine of " + gold(v.fine) + " gold and you're out." + (v.canPay ? "" : " You can't pay it: they'd put you on trial instead.") : plural(v.left, "more action") + " until your trial.";
      // 3-29: Held's line counts down every cell action; at 0, pay the fine and go.
      if (v.stage === "held" && v.left <= 0) return html + opts([v.canPay ? opt({ act: "jwait", label: "Pay the fine and go", meta: gold(v.fine) + " gold." }) : opt({ act: "jwait", label: "Tell them you can't pay", meta: "The fine is " + gold(v.fine) + " gold. You'll stand trial instead." })]);
      return html + '<p class="small">' + esc(what) + "</p>" + opts([v.ap > 0 ? opt({ act: "jwait", label: "Wait", meta: "One cell action." }) : turn]) + escapeHtml;
    }
    if (v.stage === "trial") {
      return html + (v.confidant ? '<p class="small">' + esc(v.confidant) + " will speak for you: +1.</p>" : "") +
        (v.judgeShift ? '<p class="small">The judge is known to be ' + (v.judgeShift > 0 ? "harsh: a sentence runs a season longer." : "merciful: a sentence runs a season shorter.") + "</p>" : "") +
        opts([opt({ act: "jtrial", label: "Petition the court", check: PC.checks.assess(state, v.trialCheck, { conditions: ["Official"] }),
          meta: v.unpaid ? "Clean: free, and the fine forgiven. Partial or setback: " + plural(J.UNPAID_SENTENCE, "season") + " in prison." : v.charge === "Condemned" ? "Clean: free. Partial: 4-8 seasons in prison. Setback: the gallows at the end of next season." :
            "Clean: free, with a fine and a drop in " + esc(v.faction) + " Standing. Partial: 1-3 seasons. Setback: 2-5 seasons." })]);
    }
    if (v.stage === "serving") {
      return html + '<p class="small">' + plural(v.sentence, "season") + " left to serve. Serving the whole sentence clears your Heat with " + esc(v.faction) + ".</p>" +
        opts([opt({ act: "jserve", label: "Serve your time", meta: "The seasons pass. You'll see what happened outside when you're let out." }), turn]) + escapeHtml;
    }
    if (v.stage === "gallows") {
      return html + '<p class="notice warn">The gallows ' + (v.gallowsIn <= 1 ? "at the end of this season." : "at the end of next season.") + "</p>" + opts([turn]) + escapeHtml;
    }
    return html;
  }

  // The cell's actions (§43.7) and the escape clock (§43.8).
  function escapeBlock(ev) {
    var lock = ev.canAct.ok ? null : ev.canAct.why, late = lock || ev.noTime; // 2-15: no time left on a Held stay
    var rec = ev.recruits, recN = Object.keys(rec.tiers).reduce(function (a, k) { return a + rec.tiers[k]; }, 0);
    var dots = function (n, max) { var o = ""; for (var i = 0; i < max; i++) o += i < n ? "●" : "○"; return o; };
    return '<div class="svc"><h4>Planning an escape</h4><p class="small">The escape clock ' + dots(ev.clock, ev.clockMax) + " · escape points " + (ev.points < 0 ? "−1 (the guards are watching you)" : dots(ev.points, ev.pointsCap)) +
      " · " + plural(ev.escapees, "escapee") + " (each officer counts two)" + (recN || rec.officers.length ? " · cellmates waiting to come: " + [recN ? plural(recN, "hand") : null].concat(rec.officers.map(function (o) { return o.first + " (" + o.type + ")"; })).filter(Boolean).join(", ") : "") + ".</p>" +
      '<p class="note">Each plan fills the clock: +2 clean, +1 partial, −1 setback. A full clock is an escape point; spend one before a beat of the break-out for +1.</p></div>' +
      opts(ev.planList.map(function (p) {
        return opt({ act: "jplan", attrs: 'data-id="' + p.id + '"', label: p.label + (ev.plans[p.id] ? " ✓" : ""), check: p.assess, lock: late,
          meta: "One cell action. Unlocks " + esc(p.unlocks) + (p.note ? ". " + esc(p.note) : "") + "." });
      }).concat([
        opt({ act: "jrecruit", attrs: 'data-what="crew"', label: "Work the cellmates: a few hands", lock: late || (ev.usedCrew ? "Once a season" : null), meta: "One cell action. Seasoned and Veteran hands who join for free, if they get out with you." }),
        opt({ act: "jrecruit", attrs: 'data-what="officer"', label: "Work the cellmates: an officer", lock: late || (rec.officers.length ? "One a stay" : null), meta: "One cell action. An officer who joins for free, if he gets out with you." }),
        opt({ act: "jbreak", label: "Break out", lock: lock, meta: "One cell action, then three beats: the cell, the guards, the jail. Caught: your trial gets harder, or your sentence longer." }),
      ]));
  }

  function breakoutBlock(ev) {
    var b = ev.breakout, html = '<div class="svc"><h4>Breaking out · beat ' + b.beat + " of 3</h4>" +
      '<p class="small">Escape points: ' + Math.max(0, ev.points) + (b.spent ? " · one spent on this beat (+1)" : "") + ".</p></div>";
    var list = [];
    if (!b.spent && ev.points > 0) list.push(opt({ act: "jspend", label: "Spend an escape point", meta: "+1 on this beat." }));
    var M = { sneak: ["Sneak", "Hard. Clean: unseen. Partial: you're running now. Setback: a fight."], run: ["Run", "Moderate. Partial: you lose an officer. Setback: a fight."],
      fight: ["Fight", "By the guards here. Partial: you lose an officer and many hands. Setback: Wounded, then Endure: a setback is death; otherwise back to the cell."] };
    if (b.beat === 1) list.push(opt({ act: "jbeat", label: "Out of the cell", check: PC.checks.assess(state, b.check, { conditions: [] }), meta: "The easiest of the three. Setback: back in the cell, and your escape points are gone." }));
    else b.modes.forEach(function (m) { list.push(opt({ act: "jbeat", attrs: 'data-mode="' + m.id + '"', label: (b.beat === 3 ? "Keep going: " : "") + M[m.id][0], check: PC.checks.assess(state, m.check, { conditions: [] }), meta: M[m.id][1] })); });
    return html + opts(list);
  }

  // The Freedom and Captivity officers' beats in the cell (§25.15).
  function officerBeats(ev) {
    var F = PC.data.prison.escape.lines;
    if (ev.captivity) {
      var n = ev.captivity.first;
      return '<div class="prose">' + prose(F.captivity.setup.replace(/\[Name\]/g, n)) + "</div>" + opts([
        opt({ act: "jcapt", attrs: 'data-c="calm"', label: "Try to calm him", check: PC.checks.assess(state, { type: "Persuade", dr: 2 }, { conditions: [] }), meta: "Clean or partial: +1 rung. Setback: the guards come, and you lose an escape point." }),
        opt({ act: "jcapt", attrs: 'data-c="shut"', label: "Tell him to shut up, or you'll do it for him", meta: "He won't like it." }),
        opt({ act: "jcapt", attrs: 'data-c="knock"', label: "Knock him out", meta: "−1 rung, and he's Wounded." })]);
    }
    if (ev.freedom) {
      var f = ev.freedom.first;
      return '<div class="prose">' + prose(F.freedom.setup.replace(/\[Name\]/g, f)) + "</div>" + opts([
        opt({ act: "jfree", attrs: 'data-c="trust"', label: "Trust him and follow his lead", meta: "+1 escape point, +1 rung." }),
        opt({ act: "jfree", attrs: 'data-c="wait"', label: "Too risky. Wait.", meta: "He'll be disappointed." }),
        opt({ act: "jfree", attrs: 'data-c="better"', label: "Stand down: you've a better plan", meta: "He approves of a captain with a plan." })]);
    }
    return "";
  }

  function jailResult() {
    if (!UI.jailSay) return "";
    var h = (UI.jailSay.lines || []).length ? '<div class="say">' + (UI.jailSay.lines || []).map(inline).join("<br>") + "</div>" : "";
    // 3-28 of the build 0.9 pins: a cell action's roll gets the same result box and chip as everywhere else.
    if (OUTCOME[UI.jailSay.outcome]) return rbox(UI.jailSay.outcome, badge(UI.jailSay.outcome) + h + chips(UI.jailSay.chips), "jail-" + (jailSeq++));
    return h + chips(UI.jailSay.chips);
  }

  function shiplessPanel() {
    var nd = N().nodeData(N().here(state)), O = PC.prison.shiplessOptions(state), L = PC.data.prison.lines;
    var meta = { buy: "A used cutter with her minimum crew, today. " + gold(PC.data.prison.CUTTER_PRICE) + " gold from crew gold, then your purse.",
      steal: "Four little cutthroat urchins know a cutter nobody's watching. Clean: she's yours. Partial: yours, and Heat +" + PC.data.prison.STEAL_HEAT + ". Setback: caught.",
      work: "A season of hard work for a shabby cutter with a bare crew.", stash: "A friend here fetches your stash: a season. He buys a used cutter out of it and brings you the rest, if he's honest.", retire: "Your story ends here." };
    var waiting = state.flags.crewWaiting && state.crew.count > 0;
    if (waiting) meta.work = "A season of hard work for a shabby cutter.";
    if (waiting && state.crew.count > PC.data.hunt.CLASSES.Cutter.crewMax) meta.buy += " She has berths for " + PC.data.hunt.CLASSES.Cutter.crewMax + " of your crew.";
    if (PC.stash && PC.stash.isHere(state) && PC.stash.gold(state)) meta.buy += " Your stash here makes up the rest.";
    return storyHead(nd.name + " · " + PC.state.seasonName(state) + " " + state.time.year, "Without a Ship") +
      '<div class="prose dropcap">' + prose(L.shipless + (waiting ? "\n\n" + L.crewWaiting : "")) + "</div>" + jailResult() +
      '<p class="small">' + gold(state.money.crew + state.money.purse) + " gold on hand · " + plural(state.crew.count, "hand") + (waiting ? " waiting for you on the docks" : " with you") + ".</p>" +
      opts(O.map(function (o) {
        if (o.id === "buyback") return opt({ act: "jship", attrs: 'data-id="buyback" data-index="' + o.index + '"', label: o.label, lock: o.ok ? null : o.why,
          meta: inline(PC.data.stash.lines.buyback.offer.replace("[Ship]", o.buyback.name)) + " " + gold(o.buyback.price) + " gold, crew gold first" + (PC.stash.isHere(state) ? " (your stash can help pay)" : "") + "." + (waiting ? " " : " Her old crew are gone. ") + plural(o.buyback.seasonsLeft, "season") + " left before she's sold off." });
        return opt({ act: "jship", attrs: 'data-id="' + o.id + '"', label: o.label, check: o.check ? PC.checks.assess(state, o.check, { conditions: ["Town"] }) : null, meta: meta[o.id], lock: o.ok ? null : o.why });
      }));
  }

  // The top of a story screen: the place, the quest, the title and its rule.
  function storyHead(line, title, o) {
    o = o || {};
    return '<div class="scenehead" data-anchor="scene"><div class="where">' + esc(line) + "</div>" + (o.ribbon || "") + '<h2 class="title">' + esc(title) + "</h2>" + DIVIDER + "</div>";
  }

  // The heading names the place until the person is met (§38.5, §41.1).
  function sceneHead(v) {
    var meta = PC.scenes.sceneMeta(v.id) || {};
    var pl = placeInfo(meta.place);
    var who = meta.person && PC.npcs.known(state, meta.person) ? PC.npcs.get(state, meta.person) : null;
    var heading = meta.heading || (who ? (who.full || who.first + " " + who.last) : meta.place ? pl.heading : v.title);
    var s = PC.scenes.sceneById(v.id);
    var line = meta.place ? pl.node + (pl.heading && pl.heading !== heading ? " · " + pl.heading : "") : v.where;
    return { line: line, heading: heading, quest: meta.quest || null, ap: s.ap || 0, person: meta.person || null };
  }

  function scenePanel() {
    var v = PC.scenes.viewScene(state);
    var h = sceneHead(v);
    // P7: a scene step lands with its heading at the top. The portraits
    // hang beside the text on a wide screen, above it on a phone (§41.1).
    var frames = castFrames(v.id, h.person), page = v.phase === "choosing" ? PC.scenes.pageOf(v.id) : null;
    var html = storyHead(h.line, h.heading, { ribbon: h.quest ? '<div class="ribbon">' + esc(h.quest) + (h.ap ? '<span class="apnote">(' + plural(h.ap, "action") + ")</span>" : "") + "</div>" : "" }) +
      (frames ? '<div class="castcol onphone">' + frames + "</div>" : "");
    var body = "";
    if (v.phase === "choosing") {
      var lead = state.current.lead;
      if (lead) body += resultBits(lead, true);
      var fresh = state.current.again == null && !lead;
      body += '<div class="prose' + (fresh ? " dropcap" : "") + '">' + prose(v.setup) + "</div>";
      // An automatic check as the scene opened (M10 PR 5): Read People, Read Weather.
      if (v.auto && state.current.again == null) body += '<p class="note autochk">' + esc(v.auto.type) + " (automatic): " + badge(v.auto.outcome) + "</p>";
      body += opts(v.choices.map(function (c) {
        return opt({ act: "choose", attrs: 'data-i="' + c.index + '"', label: c.label, check: c.check, lock: c.status === "locked" ? c.reason : null, done: !!c.asked,
          ap: c.ap || null,
          meta: [c.ap ? apText(c.ap) : null, c.cost && c.cost.gold ? "Costs " + gold(c.cost.gold) + " gold from " + (c.cost.pot === "purse" ? "your purse" : "crew gold") : null].filter(Boolean).join(" ") || null, opener: c.opener });
      }));
      if (page) body += '<p class="pageno">' + page.n + " of " + page.of + "</p>";
    } else {
      body += resultPanel(v.result);
    }
    return '<div class="scene-cols"><div class="scene-main">' + html + body + "</div>" + (frames ? '<div class="castcol besides">' + frames + "</div>" : "") + "</div>";
  }

  function diceLine(roll) {
    if (!roll || !state.settings.showDice) return "";
    return '<div class="dice">Dice ' + roll.dice[0] + " + " + roll.dice[1] + ", edge " + signed(roll.edge) + " = " + roll.total + "</div>";
  }

  // Officer approval (§38.6): one chip an officer, his face with a single
  // up or down mark beside it, saying which trait or drive moved him
  // (B4, B5 of the M5 playtest). The chip's own icon stays plain ink.
  // A fear or drive he hasn't told you of is named as such only the first
  // time it shows (Playtest Pins 0.13, 2-7); after that you know what he
  // likes, so it's just the like or dislike. `key` is the result it showed on.
  function approvalChips(tags, key) {
    if (!tags || !tags.length) return [];
    return aboard().map(function (o) {
      var rx = PC.officers.reactions(o, tags);
      var up = rx.reduce(function (a, r) { return a + r.dir; }, 0);
      if (!up) return null;
      var shown = rx.filter(function (r) { return r.dir === (up > 0 ? 1 : -1); });
      // A hidden drive or fear that reacts to the same tag as a known trait
      // adds nothing on screen (Playtest Pins 0.8, #13/#20: Davey's Jovial
      // and his hidden drive both like revelry).
      var known = shown.filter(function (r) { return !r.hidden; }).map(function (r) { return r.tag + "|" + r.dir; });
      shown = shown.filter(function (r) { return !r.hidden || known.indexOf(r.tag + "|" + r.dir) < 0; });
      var why = shown.map(function (r) {
        if (r.hidden) {
          var told = o.hinted = o.hinted || {};
          if (!told[r.hidden]) told[r.hidden] = key;
          if (told[r.hidden] !== key) return (r.dir > 0 ? "likes " : "dislikes ") + r.tag;
        }
        var src = r.source || (r.hidden === "fear" ? "A fear " + (o.gender === "f" ? "she" : "he") + " hasn't told you" : r.hidden === "drive" ? "A drive " + (o.gender === "f" ? "she" : "he") + " hasn't told you" : "Their nature");
        return src + ": " + (r.dir > 0 ? "likes " : "dislikes ") + r.tag;
      }).join("; ");
      return { icon: "person", ink: "ink", html: '<span class="appr" title="' + esc(o.first + (up > 0 ? " approves" : " disapproves")) + '">' + officerFace(o, 22, 32) +
        '<span style="color:' + (up > 0 ? INK.good : INK.bad) + '">' + ic(up > 0 ? "up" : "down", "mark", 2) + "</span></span> " + esc(o.first) + " · " + esc(why) };
    }).filter(Boolean);
  }

  // Strike First (§11.4): the automatic opening roll of a close fight, in
  // the same result styling (§38.6).
  function strikeFirstLine(sf) {
    if (!sf) return "";
    // A scene's close fight is one clash (B15 of the M5 playtest).
    var t = sf.value > 0 ? "You strike first: +1 on the clash." : sf.value < 0 ? "It gets the jump: −1 to you on the clash." : "Neither of you gets the jump.";
    return '<p class="sfline" style="color:' + (sf.value > 0 ? INK.good : sf.value < 0 ? INK.bad : "inherit") + '">' + esc(t) +
      (state.settings.showDice && sf.dice ? ' <span class="note">(Strike First: dice ' + sf.dice.join(" + ") + ", edge " + sf.edge + ")</span>" : "") + "</p>";
  }

  // A scene's result (§38.6): what you chose, then a roll's result in its
  // color-coded box (G4); the screen scrolls here after the choice (G1).
  function resultBits(r, compact) {
    var key = (compact ? "lead:" : "res:") + (state.current.sceneId || "") + ":" + (r.choiceLabel || r.label || "") + ":" + (r.outcome || "") + ":" + (r.roll && r.roll.dice ? r.roll.dice.join(",") : "");
    var html = '<p class="you-chose">' + inline(r.choiceLabel || r.label) + "</p>";
    if (r.firstRoll) html += '<p class="note">First roll: ' + OUTCOME[r.firstRoll.outcome][0] + ". Rerolled with " + esc(r.firstRoll.by) + ".</p>";
    html += strikeFirstLine(r.strikeFirst);
    var inner = badge(r.outcome) + diceLine(r.roll);
    if (r.text) inner += '<div class="prose">' + prose(r.text) + "</div>";
    var list = (r.chips || []).slice();
    approvalChips(r.approval, r.choiceLabel || r.label || "").forEach(function (c) { list.push(c); });
    // #9 of the build 0.9 pins: on a wide screen, what came of it (effects,
    // officers' approval) sits beside the text instead of under it.
    if (list.length) inner = '<div class="rcols"><div class="rmain">' + inner + '</div><div class="rside">' + (compact ? "" : '<div class="h4" style="max-width:680px">What came of it</div>') + chips(list) + "</div></div>";
    html += OUTCOME[r.outcome] ? rbox(r.outcome, inner, key) : '<div data-result="' + esc(key) + '">' + inner + "</div>";
    return html + (compact ? DIVIDER : "");
  }

  function resultPanel(r) {
    var html = resultBits(r, false) + '<div class="actions">';
    if (r.reroll) html += '<button class="secondary" data-act="reroll">Reroll (' + esc(r.reroll.name) + ")</button>";
    if (r.needsPot) {
      html += '</div><p style="font-size:20px;margin:16px 0 10px">Where does the ' + gold(r.potGold) + ' gold go?</p><div class="actions">' +
        '<button data-act="commit" data-pot="purse" data-top="1" class="primary">Into your purse · ' + gold(r.potGold) + "</button>" +
        '<button data-act="commit" data-pot="crew" data-top="1" class="secondary">Share it with the crew · ' + gold(r.potGold) + "</button>";
    } else {
      html += '<button data-act="commit" data-top="1" class="primary">Continue</button>';
    }
    return html + "</div>";
  }

  // The engine's old test harbor (reachable from Developer only, §41.4).
  function hubPanel() {
    var h = PC.scenes.viewHub(state);
    return '<h2 class="title">' + esc(h.title) + '</h2><div class="prose">' + prose(h.text) + "</div>" +
      opts(h.entries.map(function (en) {
        return opt({ act: "enter", attrs: 'data-scene="' + esc(en.scene) + '"', label: en.label, ap: en.ap, meta: en.ap ? apText(en.ap) : null, lock: en.ok ? null : en.why });
      })) + '<div class="actions"><button class="secondary" data-act="endseason">End the season</button></div>';
  }

  // ---- Voyage events (§44): the card at sea, or in port as you leave ----

  function eventPanel() {
    var v = PC.voyageEvents.view(state);
    if (!v) return '<div class="actions"><button class="primary" data-act="evnext">Continue</button></div>';
    var html = storyHead(v.where, v.title);
    if (settings.dev) html += '<p class="note">' + esc((v.reg || "") + (v.slots ? " · slot " + v.slot + " of " + v.slots : "")) + "</p>";
    var cont = '<div class="actions"><button class="primary" data-top="1" data-act="evnext">Continue</button></div>';
    if (v.encounter) {
      html += '<div class="prose dropcap">' + prose(v.text) + "</div>";
      return html + '<div class="actions"><button class="primary" data-act="evmeet">' + (v.encounter === "hunter" ? "Face her" : "Close and look her over") + "</button>" +
        (v.encounter === "hunter" ? "" : '<button class="secondary" data-act="evpass">Let her pass</button>') + "</div>";
    }
    if (v.phase === "placeholder") return html + '<div class="prose dropcap">' + prose(v.text) + "</div>" + cont;
    if (v.phase === "vote") {
      html += '<div class="prose dropcap">' + prose(v.text) + "</div>";
      if (v.voteStep === "pre") {
        var bonus = PC.officers.speakBonus(state);
        return html + opts(v.candidates.map(function (c) { return opt({ act: "evvote", attrs: 'data-for-officer="' + esc(c.id) + '"', label: "Speak for " + c.name, meta: "Order · " + (bonus > 0 ? "+" + bonus : bonus) + " to the count" }); })
          .concat([opt({ act: "evvote", attrs: 'data-for-officer=""', label: "Stay out of it", meta: "The crew decide alone" })]));
      }
      if (v.voteStep === "result") return html + opts(v.reactions.map(function (r) { return opt({ act: "evreact", attrs: 'data-react="' + r.id + '"', label: r.label }); }));
      return html + resultBits(v.result, false) + cont;
    }
    html += '<div class="prose' + (v.phase === "choose" ? " dropcap" : "") + '">' + prose(v.text) + "</div>";
    if (v.phase === "result") return html + resultBits(v.result, false) + cont;
    return html + opts(v.choices.map(function (c) {
      var check = c.check ? PC.checks.assess(state, c.check, { conditions: [] }) : null;
      return opt({ act: "evchoose", attrs: 'data-i="' + c.index + '"', label: c.label, check: check, lock: c.lock, meta: c.meta ? esc(c.meta) : null });
    }));
  }

  // The Developer's readout of the last voyage's slots (§44).
  function devReadout() {
    var rd = (state.voyage && state.voyage.readout) || state.world.lastReadout || [];
    if (!rd.length) return '<p class="note">No voyage yet.</p>';
    var pct = function (x) { return Math.round(100 * x) + "%"; };
    return '<ul class="small">' + rd.map(function (s) {
      if (s.forced) return "<li>Slot " + (s.i + 1) + ": forced " + esc(s.forced) + "</li>";
      var bits = [];
      if (s.roll != null) bits.push("fires " + (s.roll < s.chance ? "yes" : "no") + " (" + s.roll.toFixed(2) + " vs " + pct(s.chance) + ")");
      if (s.storm) bits.push("storm " + pct(s.storm.chance) + " rolled " + s.storm.roll.toFixed(2) + (s.storm.redraw != null ? ", redrawn " + s.storm.redraw.toFixed(2) : ""));
      if (s.hunter) bits.push("hunter " + pct(s.hunter.chance));
      if (s.ship) bits.push("other ship " + pct(s.ship.chance));
      if (s.officerChance != null) bits.push("officer " + pct(s.officerChance));
      if (s.weights) bits.push("pool of " + Object.keys(s.weights).length);
      bits.push(s.officer ? "→ " + s.officer : s.event ? "→ " + s.event : s.quiet ? "→ quiet" : "→ a ship");
      return "<li>Slot " + (s.i + 1) + ": " + esc(bits.join(" · ")) + "</li>";
    }).join("") + "</ul>";
  }

  UI.storyHead = storyHead;

  // ---- What the buttons do ----

  UI.handle({
    "nextqueued": function () {
      var next = N().nextQueued(state);
      state.location.say = null;
      if (next) PC.scenes.enterScene(state, next);
    },
    "jstrand": function () { PC.prison.strand(state); UI.jailSay = null; },
    "jdrift": function () { UI.jailSay = PC.prison.drift(state); },
    "jrescue": function () { UI.jailSay = PC.prison.rescue(state); },
    "jresist": function () { UI.jailSay = PC.prison.interrogate(state, "resist"); },
    "jtalk": function (el) {
      if (confirmFirst(el, "Talk freely?", PC.data.prison.lines.talkWarning, "Tell them everything")) return;
      UI.jailSay = PC.prison.interrogate(state, "talk");
    },
    "jgive": function (el) { UI.jailSay = PC.prison.giveUp(state, el.dataset.id); },
    "jwait": function () { UI.jailSay = PC.prison.wait(state); },
    "jseason": function () { var t = PC.prison.seasonTurn(state); UI.jailSay = { lines: (t.turn && t.turn.lines || []).concat(t.lines || []), chips: t.chips }; },
    "jtrial": function () { UI.jailSay = PC.prison.trial(state); },
    "jserve": function () { UI.jailSay = PC.prison.serve(state); },
    "jship": function (el) {
      if (el.dataset.id === "retire" && confirmFirst(el, "Retire?", "You hang up your cutlass, and your story ends here.", "Retire")) return;
      UI.jailSay = PC.prison.shiplessChoose(state, el.dataset.id, el.dataset.index);
    },
    "jplan": function (el) { UI.jailSay = PC.escape.plan(state, el.dataset.id); },
    "jrecruit": function (el) { UI.jailSay = PC.escape.recruit(state, el.dataset.what); },
    "jbreak": function (el) {
      if (confirmFirst(el, "Break out?", "If you're caught, your trial gets harder (before it) or your sentence a season longer (after it), and your escape points are lost.", "Break out")) return;
      UI.jailSay = PC.escape.breakOut(state);
    },
    "jspend": function () { UI.jailSay = PC.escape.spendPoint(state); },
    "jbeat": function (el) { UI.jailSay = PC.escape.beat(state, el.dataset.mode || null); },
    "jfree": function (el) { UI.jailSay = PC.escape.freedom(state, el.dataset.c); },
    "jcapt": function (el) { UI.jailSay = PC.escape.captivity(state, el.dataset.c); },
    "choose": function (el) {
      PC.scenes.choose(state, Number(el.dataset.i));
      var r = PC.scenes.viewScene(state).result;
      // A beat's "carry on" with nothing to show goes straight through.
      if (r && r.outcome === "result" && !r.text && !r.chips.length) { PC.scenes.commit(state); return; }
      // A result that leads to more choices shows them on the same screen,
      // with no Continue in between (the M3 review: Davey's tab, Twopenny's
      // pay-or-shove; #12 of the build 0.9 pins: plain answers too, like
      // Twopenny's "my business does not concern you"). A result that ends
      // the scene keeps its Continue, so it can be read.
      if (r && !r.reroll && !r.needsPot) {
        var ex = PC.scenes.peekExit(state);
        if (ex && ex.to && PC.data.scenes[ex.to] && !ex.leaves) {
          var lead = { label: r.choiceLabel, outcome: r.outcome, roll: r.roll, strikeFirst: r.strikeFirst, text: ex.carry || ex.same ? null : r.text, chips: r.chips, approval: r.approval };
          PC.scenes.commit(state);
          if (state.current.screen === "scene") state.current.lead = lead;
        }
      }
    },
    "reroll": function () { PC.scenes.reroll(state); },
    "commit": function (el) { PC.scenes.commit(state, el.dataset.pot || null); },
    "enter": function (el) {
      var id = el.dataset.scene;
      if (PC.scenes.canEnter(state, id).ok) PC.scenes.enterScene(state, id);
    },
    "mutapproach": function (el) { PC.mutiny.choose(state, el.dataset.id); },
    "mutfate": function (el) { PC.mutiny.ringleaderFate(state, el.dataset.how); },
    "mutplea": function () { PC.mutiny.plea(state); },
    "mutstand": function () { PC.mutiny.lastStand(state); },
    "mutcarry": function () { UI.mgMark = 0; PC.mutiny.carryOn(state); },
    "mutafter": function () { PC.mutiny.afterLoss(state); },
    "evchoose": function (el) { PC.voyageEvents.choose(state, Number(el.dataset.i)); },
    "evnext": function () { PC.voyageEvents.next(state); },
    "evvote": function (el) { PC.voyageEvents.vote(state, el.dataset.forOfficer || null); },
    "evreact": function (el) { PC.voyageEvents.voteReact(state, el.dataset.react); },
    "evmeet": function () { PC.voyageEvents.meet(state, false); },
    "evpass": function () { PC.voyageEvents.meet(state, true); },
  });

  // For the files after this one.
  Object.assign(UI, { hubPanel: hubPanel, jailPanel: jailPanel, shiplessPanel: shiplessPanel,
    mutinyPanel: mutinyPanel, eventPanel: eventPanel, scenePanel: scenePanel, diceLine: diceLine,
    devReadout: devReadout });
})();
