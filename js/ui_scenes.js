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
    N = UI.N, gold = UI.gold, placeInfo = UI.placeInfo,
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
    return saidLine(r.label, r.outcome, "mutiny-" + r.approach + "-" + r.outcome) + '<div class="prose">' + prose(r.lines.join("\n\n")) + "</div>" + chips(r.chips);
  }
  function mutinyPanel() {
    var v = PC.mutiny.view(state);
    if (!v) return "";
    var html = turnHead(state.ship.name || state.ship.type, "Mutiny", v.stage === "approach") + (v.result ? "" : '<div class="prose dropcap">' + prose(v.log.join("\n\n")) + "</div>");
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
      html = turnHead("", v.tow ? "Adrift" : "Marooned", !UI.jailSay) +
        // What just happened stands in its own box, not in the story above it too.
        (function () {
          var said = UI.jailSay ? (UI.jailSay.lines || []).concat((UI.jailSay.chips || []).map(function (c) { return c.text; })) : [];
          var told = v.log.slice(0, Math.max(0, v.log.length - said.length));
          return UI.jailSay ? jailResult() : told.length ? '<div class="prose dropcap">' + prose(told.join("\n\n")) + "</div>" : "";
        })();
      if (v.stage === "drift") html += opts([opt({ act: "jdrift", label: "Wait for a sail", meta: J.MAROON_AP + " actions pass." })]);
      else html += opts([opt({ act: "jrescue", label: v.tow ? "Hail her and ask for a tow" : "Hail her and ask to be taken aboard", check: PC.checks.assess(state, v.rescueCheck, { conditions: [] }),
        meta: v.tow ? "Clean: towed in to Norfolk. Partial: they want paying first. Setback: they sail on, and you wait again." : "Clean: taken aboard and landed at Norfolk. Partial: they want paying first. Setback: they sail on, and you wait again." })]);
      return html;
    }
    // The way there from a lost battle: a page of its own (1-51).
    if (v.arrive) return storyHead("In irons", v.node === "norfolk" ? "The Norfolk Cells" : v.name) + '<div class="prose dropcap">' + prose(v.node === "norfolk" ? J.lines.arrive.join("\n\n") : J.lines.arrive[0] + "\n\n" + J.lines.arriveElsewhere) + "</div>" +
      '<div class="actions"><button class="primary" data-act="jarrive" data-top="1">Continue</button></div>';
    html = storyHead((v.standIn ? "" : "Norfolk · ") + v.name) + jailResult() +
      (v.standIn ? '<p class="note">St. Augustine isn\'t built yet: this cell stands in for its castle dungeon, and you\'ll be let go at Ocracoke.</p>' : "") +
      '<table class="ledger" style="max-width:520px">' + lrow("The charge", esc(v.charge || "")) + lrow("Cell actions left this season", String(v.ap)) +
      lrow("Your ship", { port: "waiting in port with your Quartermaster" + (v.impoundIn != null ? ". The Admiralty impounds her in " + plural(v.impoundIn, "more cell action") : ""), lost: "lost", impounded: "impounded", sailed: "gone: your crew sailed without you" }[v.ship] || "") +
      (v.ashore ? lrow("Your crew", plural(v.ashore, "hand") + " waiting for you ashore") : "") + "</table>" +
      (UI.jailSay ? "" : '<div class="prose">' + prose(v.log.slice(-3).filter(function (l) { return l !== J.lines.capturedSea; }).join("\n\n")) + "</div>");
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
    // Escape points alone, part-filled as plans come off (1-52b); then who
    // comes with him, counted as people (1-54).
    var pip = function (part) { var a = 2 * Math.PI * part, x = (9 + 7 * Math.sin(a)).toFixed(2), y = (9 - 7 * Math.cos(a)).toFixed(2); return '<svg class="epip" viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="7" fill="none" stroke="currentColor" stroke-width="1.5"/>' + (part >= 1 ? '<circle cx="9" cy="9" r="7" fill="currentColor"/>' : part > 0 ? '<path d="M9 9V2A7 7 0 ' + (part > 0.5 ? 1 : 0) + " 1 " + x + " " + y + 'Z" fill="currentColor"/>' : "") + "</svg>"; };
    var pips = ""; for (var i = 0; i < ev.pointsCap; i++) pips += pip(i < ev.points ? 1 : i === Math.max(0, ev.points) ? ev.clock / ev.clockMax : 0);
    var P_ = ev.party, who_ = ["You"].concat(P_.officers ? [plural(P_.officers, "officer")] : [], P_.crew ? [P_.crew + " of your crew"] : [], P_.cellmates ? [plural(P_.cellmates, "cellmate")] : []);
    var total = 1 + P_.officers + P_.crew + P_.cellmates;
    return '<div class="svc escplan"><h4>Planning an escape</h4><p class="eprow"><span>' + UI.tip("Escape points", "Spend one for +1 on any part of the break-out. A clean plan earns two thirds of a point, a partial a third, and a setback loses a third.", "Escape points") + '</span><span class="epips" role="img" aria-label="' + Math.max(0, ev.points) + " of " + ev.pointsCap + (ev.clock ? ", and " + ev.clock + " thirds" : "") + '">' + pips + "</span></p>" + (ev.points < 0 ? '<p class="note">The guards are watching you: −1 on the way out of the cell.</p>' : "") +
      '<p class="eprow"><span>' + UI.tip("Going with you", ev.escapees >= 8 ? "A party this big fights better (+1) and sneaks worse (−1)." : ev.escapees <= 3 ? "A party this small sneaks better (+1)." : "Neither few enough to sneak well nor enough to win a fight.", "Your party") + "</span><b>" + (total > 1 ? total + ": " : "") + who_.join(", ") + "</b></p></div>" +
      opts(ev.planList.map(function (p) {
        return opt({ act: "jplan", attrs: 'data-id="' + p.id + '"', label: p.label + (ev.plans[p.id] ? " ✓" : ""), check: p.assess, lock: ev.done[p.id] ? ev.doneWords[p.id] : late,
          meta: "One cell action. " + (ev.plans[p.id] ? "Again, for more of an escape point" : "Unlocks " + esc(p.unlocks)) + (p.note ? ". " + esc(p.note) : "") + "." });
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
    var r = UI.jailSay;
    if (!r) return "";
    var head = saidLine(r.said, r.outcome, "jail-" + (jailSeq++)), lines = (r.lines || []).length ? '<div class="prose">' + prose(r.lines.join("\n\n")) + "</div>" : "";
    return !lines && !(r.chips || []).length ? head : rbox(OUTCOME[r.outcome] ? r.outcome : null, head + lines + chips(r.chips), null, "saidbox");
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
    return turnHead(nd.name, "Without a Ship", !UI.jailSay) + jailResult() +
      '<div class="prose' + (UI.jailSay ? "" : " dropcap") + '">' + prose((state.flags.wreckedAshore ? L.shiplessWreck.replace(/^PLACEHOLDER: /, "") : L.shipless) + (waiting ? "\n\n" + L.crewWaiting : "")) + "</div>" +
      '<p class="small">' + gold(state.money.crew + state.money.purse) + " gold on hand · " + plural(state.crew.count, "hand") + (waiting ? " waiting for you on the docks" : " with you") + ".</p>" +
      opts(O.map(function (o) {
        if (o.id === "buyback") return opt({ act: "jship", attrs: 'data-id="buyback" data-index="' + o.index + '"', label: o.label, lock: o.ok ? null : o.why,
          meta: inline(PC.data.stash.lines.buyback.offer.replace("[Ship]", o.buyback.name)) + " " + gold(o.buyback.price) + " gold, crew gold first" + (PC.stash.isHere(state) ? " (your stash can help pay)" : "") + "." + (waiting ? " " : " Her old crew are gone. ") + plural(o.buyback.seasonsLeft, "season") + " left before she's sold off." });
        return opt({ act: "jship", attrs: 'data-id="' + o.id + '"', label: o.label, check: o.check ? PC.checks.assess(state, o.check, { conditions: ["Town"] }) : null, meta: meta[o.id], lock: o.ok ? null : o.why });
      }));
  }

  // The top of a story screen: a small line saying where you are, always. The
  // big title and the large first letter come only on the first screen of a
  // quest, a setpiece or another turn in the story (1-36). UI.storyOpens tells
  // the page, so a phone can give an opening the taller picture.
  UI.storyOpens = false;
  function storyHead(line, title) {
    UI.storyOpens = !!title;
    return '<div class="scenehead" data-anchor="scene">' + (line ? '<div class="where">' + esc(line) + "</div>" : "") + (title ? '<h2 class="title">' + esc(title) + "</h2>" : "") + "</div>";
  }
  // For a screen with no place of its own: its name moves up into the line once it has opened.
  function turnHead(line, title, opens) { return opens ? storyHead(line, title) : storyHead(line ? line + " · " + title : title); }

  // "Norfolk, the military wharf" reads "Norfolk · The military wharf".
  function whereLine(v) {
    var meta = PC.scenes.sceneMeta(v.id) || {}, pl = placeInfo(meta.place), head = meta.heading || pl.heading;
    if (meta.place) return pl.node + (head && head !== pl.node ? " · " + head : "");
    return String(v.where || "").replace(/, (.)/, function (m, c) { return " · " + c.toUpperCase(); }).split(" · ").map(UI.titleCase).join(" · ");
  }

  // What a choice costs, on its right: gold (with the old price struck out if
  // it has changed) and actions. A price the scene's own words end with, "Deal.
  // (50 gold)", moves there too.
  var PRICE = /\s*\(([\d,]+ (?:crew )?gold)\)(\.?)$/;
  function costOf(c) {
    var g = c.cost && c.cost.gold ? (c.cost.was ? "<s>" + gold(c.cost.was) + "</s> " : "") + gold(c.cost.gold) + (c.cost.pot === "purse" ? " purse gold" : " crew gold") : "", m = PRICE.exec(c.label);
    return [c.ap ? plural(c.ap, "action") : "", g || (m ? esc(m[1]) : "")].filter(Boolean).join(" · ");
  }
  // In a storm the choices name their checks: Ride Out Storm and Repair & Refit
  // both rest on Seamanship, so the odds alone don't tell them apart (Playtest Pins 0.15, 2-27).
  function named(check, all) {
    return check && all.some(function (c) { return c.check && c.check.type === "Ride Out Storm"; }) ? esc(check.type) : null;
  }
  var CONT = /^Continue\.?$/;
  function bare(label) { return String(label || "").replace(PRICE, "$2"); }

  function scenePanel() {
    var v = PC.scenes.viewScene(state), s = PC.scenes.sceneById(v.id), choosing = v.phase === "choosing", page = choosing ? PC.scenes.pageOf(v.id) : null;
    var lead = choosing && state.current.lead, fresh = choosing && state.current.again == null && !lead, opening = fresh && PC.scenes.opens(v.id);
    var html = storyHead(whereLine(v) + (s.ap && fresh ? " (" + plural(s.ap, "action") + ")" : ""), opening ? v.title : null);
    if (!choosing) return html + resultPanel(v.result);
    var said = lead ? resultBits(lead) : { head: "", tail: "" };
    // What came of his last choice, all of it, in a box above the new words (1-3, 1-4).
    html += saidBox(said, lead) + '<div class="prose' + (opening ? " dropcap" : "") + '">' + prose(v.setup) + "</div>";
    // An automatic check as the scene opened (M10 PR 5): Read People, Read Weather.
    if (v.auto && state.current.again == null) html += '<p class="note autochk">' + esc(v.auto.type) + " (automatic): " + badge(v.auto.outcome) + "</p>";
    // A lone "Continue" is the page's main button, not a choice.
    if (v.choices.length === 1 && CONT.test(v.choices[0].label) && v.choices[0].status === "open") html += '<div class="actions"><button class="primary" data-act="choose" data-i="' + v.choices[0].index + '" data-top="1">Continue</button></div>';
    else html += opts(v.choices.map(function (c) {
      return opt({ act: "choose", attrs: 'data-i="' + c.index + '"', label: bare(c.label), check: c.check, lock: c.status === "locked" ? c.reason : null, done: !!c.asked, ap: c.ap || null, cost: costOf(c), opener: c.opener, meta: named(c.check, v.choices) });
    }));
    return html + (page ? '<p class="pageno">' + page.n + " of " + page.of + "</p>" : "");
  }

  function diceLine(roll) {
    if (!roll || !state.settings.showDice) return "";
    return '<div class="dice">Dice ' + roll.dice[0] + " + " + roll.dice[1] + ", edge " + signed(roll.edge) + " = " + roll.total + "</div>";
  }

  // Officer approval (§38.6): one line an officer, "Davey dislikes deceit", his
  // name in green or red; a tap says which trait or drive moved him.
  // A fear or drive he hasn't told you of is named as such only the first
  // time it shows (Playtest Pins 0.13, 2-7); after that you know what he
  // likes, so it's just the like or dislike. `key` is the result it showed on.
  function approvalLines(tags, key) {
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
      var words = [], why = shown.map(function (r) {
        var what = (r.dir > 0 ? "likes " : "dislikes ") + String(r.tag).toLowerCase();
        if (words.indexOf(what) < 0) words.push(what);
        if (r.hidden) {
          var told = o.hinted = o.hinted || {};
          if (!told[r.hidden]) told[r.hidden] = key;
          if (told[r.hidden] !== key) return "";
        }
        return r.source || (r.hidden === "fear" ? "A fear " + (o.gender === "f" ? "she" : "he") + " hasn't told you" : r.hidden === "drive" ? "A drive " + (o.gender === "f" ? "she" : "he") + " hasn't told you" : "Their nature");
      }).filter(Boolean).join("; ");
      var line = "<b" + (up > 0 ? ' class="good"' : ' class="bad"') + ">" + esc(o.first) + "</b> " + esc(words.join(", "));
      return '<p class="appr">' + UI.tip(line, why, o.first + (up > 0 ? " approves" : " disapproves"), "plain") + "</p>";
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

  // After a choice: what he said and how it came out, on one line; then the
  // text; then who minded, and what it did. { head, tail }, so a scene that
  // goes straight on can put its own next words between them.
  var WORD = { clean: "Clean", partial: "Partial", setback: "Setback" };
  function outcomeWord(o) { return OUTCOME[o] ? '<b class="outword ' + OUTCOME[o][1] + '">' + UI.shape(OUTCOME[o][1]) + WORD[o] + "</b>" : ""; }
  function saidLine(label, outcome, key) {
    if (CONT.test(label || "")) label = "";
    return label || OUTCOME[outcome] ? '<div class="saidline"' + (key ? ' data-result="' + esc(key) + '"' : "") + '><span>' + inline(bare(label)) + "</span>" + outcomeWord(outcome) + "</div>" : "";
  }
  function resultBits(r) {
    var label = r.choiceLabel || r.label || "", key = "res:" + (state.current.sceneId || "") + ":" + label + ":" + (r.outcome || "") + ":" + (r.roll && r.roll.dice ? r.roll.dice.join(",") : "");
    var head = saidLine(label, r.outcome, key);
    if (r.firstRoll) head += '<p class="note">First roll: ' + OUTCOME[r.firstRoll.outcome][0] + ". Rerolled with " + esc(r.firstRoll.by) + ".</p>";
    head += strikeFirstLine(r.strikeFirst) + diceLine(r.roll) + (r.text ? '<div class="prose">' + prose(r.text) + "</div>" : "");
    return { head: head, tail: approvalLines(r.approval, label).join("") + chips(r.chips) };
  }

  // The result, its effects and who minded, together. With nothing but the
  // words he chose there's nothing to box.
  function saidBox(b, r) {
    if (!r) return "";
    return !r.text && !b.tail && !r.outcome ? b.head : rbox(OUTCOME[r.outcome] ? r.outcome : null, b.head + b.tail, null, "saidbox");
  }
  function allBits(r) { var b = resultBits(r); return b.head + b.tail; }

  function resultPanel(r) {
    var b = resultBits(r), html = b.head + b.tail;
    if (r.needsPot) {
      html += '<h3 class="potask">Where does the ' + gold(r.potGold) + ' gold go?</h3><div class="bothbig"><button data-act="commit" data-pot="purse" data-top="1" class="primary">Your purse</button>' +
        '<button data-act="commit" data-pot="crew" data-top="1" class="second">The crew</button></div>';
    } else html += '<div class="actions"><button data-act="commit" data-top="1" class="primary">Continue</button></div>';
    return html + (r.reroll ? '<div class="actions"><button class="secondary" data-act="reroll">Reroll (' + esc(r.reroll.name) + ")</button></div>" : "");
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
    var html = storyHead(v.where + " · " + v.title);
    if (settings.dev) html += '<p class="note">' + esc((v.reg || "") + (v.slots ? " · slot " + v.slot + " of " + v.slots : "")) + "</p>";
    var cont = '<div class="actions"><button class="primary" data-top="1" data-act="evnext">Continue</button></div>';
    if (v.encounter && v.phase !== "result") {
      html += '<div class="prose">' + prose(v.text) + "</div>";
      return html + '<div class="' + (v.comes ? "actions" : "bothbig") + '"><button class="primary" data-act="evmeet">' + (v.comes ? "Face her" : "Close and look her over") + "</button>" +
        (v.comes ? "" : '<button class="second" data-act="evpass">Let her pass</button>') + "</div>";
    }
    if (v.phase === "placeholder") return html + '<div class="prose">' + prose(v.text) + "</div>" + cont;
    if (v.phase === "vote") {
      html += '<div class="prose">' + prose(v.text) + "</div>";
      if (v.voteStep === "pre") {
        var bonus = PC.officers.speakBonus(state);
        return html + opts(v.candidates.map(function (c) { return opt({ act: "evvote", attrs: 'data-for-officer="' + esc(c.id) + '"', label: "Speak for " + c.name, meta: "Order · " + (bonus > 0 ? "+" + bonus : bonus) + " to the count" }); })
          .concat([opt({ act: "evvote", attrs: 'data-for-officer=""', label: "Stay out of it", meta: "The crew decide alone" })]));
      }
      if (v.voteStep === "result") return html + opts(v.reactions.map(function (r) { return opt({ act: "evreact", attrs: 'data-react="' + r.id + '"', label: r.label }); }));
      return html + allBits(v.result) + cont;
    }
    if (v.phase === "result") {
      if (v.result.potGold) cont = '<h3 class="potask">Where does the ' + gold(v.result.potGold) + ' gold go?</h3><div class="bothbig"><button data-act="evnext" data-pot="purse" data-top="1" class="primary">Your purse</button>' +
        '<button data-act="evnext" data-pot="crew" data-top="1" class="second">The crew</button></div>';
      return html + allBits(v.result) + cont;
    }
    // What he just did, above the page it led to (or the question he asked).
    if (v.said) html += saidBox(resultBits(v.said), v.said);
    html += '<div class="prose">' + prose(v.text) + "</div>";
    return html + opts(v.choices.map(function (c) {
      var check = c.check ? PC.checks.assess(state, c.check, { conditions: v.conditions || [] }) : null;
      return opt({ act: "evchoose", attrs: 'data-i="' + c.index + '"', label: c.label, check: check, lock: c.lock, done: c.asked, meta: [named(check, v.choices), c.meta ? esc(c.meta) : ""].filter(Boolean).join(" · ") || null, cost: c.cost || null });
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

  UI.storyHead = storyHead; UI.turnHead = turnHead; UI.saidLine = saidLine;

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
    "jarrive": function () { PC.prison.arrive(state); UI.jailSay = null; },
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
        // Words in the middle of the page to words beside a picture, or back:
        // the answer would jump sideways, so it's read first (Playtest Pins 0.14, 1-8).
        var art = PC.data.art.scenePlate, jumps = r.text && ex && ex.to && !art(state.current.sceneId) !== !art(ex.to);
        if (ex && ex.to && PC.data.scenes[ex.to] && !ex.leaves && !jumps) {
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
    "evchoose": function (el) {
      var i = Number(el.dataset.i), c = PC.voyageEvents.view(state).choices.filter(function (x) { return x.index === i; })[0];
      if (c && c.breach && confirmFirst(el, "Break the Articles?", PC.data.voyageEvents.lines.breach, "Do it anyway")) return; // §26.7
      if (c && c.warn && confirmFirst(el, c.warn.title, c.warn.text, c.warn.ok)) return;
      PC.voyageEvents.choose(state, i);
    },
    "evnext": function (el) { PC.voyageEvents.next(state, el.dataset.pot); },
    "evvote": function (el) { PC.voyageEvents.vote(state, el.dataset.forOfficer || null); },
    "evreact": function (el) { PC.voyageEvents.voteReact(state, el.dataset.react); },
    "evmeet": function () { PC.voyageEvents.meet(state, false); },
    "evpass": function () { PC.voyageEvents.meet(state, true); },
  });
  // In the cells, what he chose stands above what came of it, as in a scene.
  Object.keys(UI.handlers).filter(function (k) { return /^j[a-z]/.test(k) && !/^jail/.test(k); }).forEach(function (k) {
    var fn = UI.handlers[k];
    UI.handlers[k] = function (el) {
      var pick = el && el.querySelector && el.querySelector("span"), said = pick ? pick.textContent.replace(/ ✓$/, "") : "", was = UI.jailSay;
      fn.apply(null, arguments);
      if (UI.jailSay && UI.jailSay !== was && said) UI.jailSay.said = said;
    };
  });


  // For the files after this one.
  Object.assign(UI, { hubPanel: hubPanel, jailPanel: jailPanel, shiplessPanel: shiplessPanel,
    mutinyPanel: mutinyPanel, eventPanel: eventPanel, scenePanel: scenePanel, diceLine: diceLine,
    devReadout: devReadout });
})();
