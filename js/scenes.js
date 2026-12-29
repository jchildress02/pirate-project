/* Pirate Chronicle — the scene runner.
 *
 * Scenes are data (content/*.js), written to the §33 template:
 *   setup text, 2-4 choices, each with an optional check and outcomes
 *   (clean / partial / setback, or a single result), effects, and an exit.
 * This file reads that data, rolls checks, applies effects and moves on.
 * It never touches the screen; ui.js asks it what to show.
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});

  function sceneById(id) {
    var s = PC.data.scenes[id];
    if (!s) throw new Error("Unknown scene: " + id);
    return s;
  }

  // ---- Conditions ------------------------------------------------------
  // Used by "fires when", choice gates (locked / hidden) and variant lines.
  //   { flag: "x" }            flag is true
  //   { notFlag: "x" }         flag is not true
  //   { tag: "Brute" }         captain has the tag (also trait / flaw / item)
  //   { trait: "..." } { flaw: "..." } { item: "..." }
  //   { notTag: "..." }
  //   { season: "Spring" }     or a list: { season: ["Spring", "Summer"] }
  //   { gold: { pot: "crew", atLeast: 20 } }
  //   { gender: "f" }          the captain's
  //   { loss: "A" } or { loss: ["A", "C"] }   the captain's loss variant (§12.5)
  //   { seasonFlag: "x" }      a flag set this season (keeper_annoyed)
  //   { rungAtLeast: { npc, rung: "Friend" } }
  //   { all: [...] } { any: [...] } { not: {...} }
  function test(state, cond) {
    if (!cond) return true;
    if (Array.isArray(cond)) return cond.every(function (c) { return test(state, c); });
    var c = state.captain;
    if (cond.all) return cond.all.every(function (x) { return test(state, x); });
    if (cond.any) return cond.any.some(function (x) { return test(state, x); });
    if (cond.not) return !test(state, cond.not);
    if (cond.flag) return state.flags[cond.flag] === true;
    if (cond.seasonFlag) return state.flags[cond.seasonFlag] === seasonStamp(state);
    if (cond.loss) return (Array.isArray(cond.loss) ? cond.loss : [cond.loss]).indexOf(c.loss) >= 0;
    if (cond.rungAtLeast) return PC.npcs.rung(state, cond.rungAtLeast.npc) >= PC.npcs.RUNG_VALUE[cond.rungAtLeast.rung];
    if (cond.notFlag) return state.flags[cond.notFlag] !== true;
    if (cond.tag) return (c.tags || []).indexOf(cond.tag) >= 0;
    if (cond.notTag) return (c.tags || []).indexOf(cond.notTag) < 0;
    if (cond.trait) return (c.traits || []).indexOf(cond.trait) >= 0;
    if (cond.flaw) return (c.flaws || []).indexOf(cond.flaw) >= 0;
    if (cond.item) return (c.items || []).indexOf(cond.item) >= 0;
    if (cond.gender) return c.gender === cond.gender;
    if (cond.season) {
      var s = PC.state.seasonName(state);
      return Array.isArray(cond.season) ? cond.season.indexOf(s) >= 0 : cond.season === s;
    }
    if (cond.gold) return (state.money[cond.gold.pot] || 0) >= cond.gold.atLeast;
    if (cond.minYear) return state.time.year >= cond.minYear;
    if (cond.maxYear) return state.time.year <= cond.maxYear;
    if (cond.node) return !!(state.location && state.location.node === cond.node);
    if (cond.profession) return c.profession === cond.profession;
    // A node's own test, by name (js/norfolk.js): { fn: "dirtyAtRisk" }, { fn: "afford:bribe_before:2" }.
    if (cond.fn) { if (!PC.sceneFns) throw new Error("No scene functions loaded"); return !!PC.sceneFns.cond(state, cond.fn); }
    throw new Error("Unknown condition: " + JSON.stringify(cond));
  }

  // ---- Entering and leaving scenes ------------------------------------

  function canEnter(state, id) {
    var s = sceneById(id);
    if (s.repeat !== "season" && s.repeat !== "always" && state.seen[id]) return { ok: false, why: "Already done" };
    if (s.repeat === "season" && state.seen[id] === seasonStamp(state)) return { ok: false, why: "Done this season" };
    if (!test(state, s.firesWhen)) return { ok: false, why: "Not available" };
    if ((s.ap || 0) > state.ap.left) return { ok: false, why: "Not enough time this season" };
    return { ok: true };
  }

  function seasonStamp(state) { return state.time.year + "-" + state.time.season; }

  // How a scene is presented (its place, quest ribbon and person; §41.1),
  // from the node's content. A scene where a person gives a name marks
  // them met as it opens.
  function sceneMeta(id) {
    var nodes = PC.data.nodes || {};
    for (var k in nodes) {
      var p = nodes[k].present;
      if (p && p.scenes && p.scenes[id]) return p.scenes[id];
    }
    return null;
  }

  // A long scene cut into pages: scenes joined by nothing but Continue
  // (the author's page breaks). { n, of } for the page count, or null.
  function onlyContinue(id) {
    var s = (PC.data.scenes || {})[id], c = s && s.choices && s.choices.length === 1 ? s.choices[0] : null;
    if (!c || c.check || c.cost || !/^Continue\.?$/.test(c.label || "")) return null;
    var to = c.result && c.result.exit;
    return typeof to === "string" && PC.data.scenes[to] ? to : null;
  }
  function pageOf(id) {
    var first = id, seen = {}, n = 1, of, prev, k, at;
    do { prev = null; seen[first] = true; for (k in PC.data.scenes) if (!seen[k] && onlyContinue(k) === first) { prev = k; break; } if (prev) { first = prev; n++; } } while (prev);
    for (at = id, of = n, seen = {}; (at = onlyContinue(at)) && !seen[at]; of++) seen[at] = true;
    return of > 1 ? { n: n, of: of } : null;
  }

  function enterScene(state, id) {
    var s = sceneById(id);
    var meta = sceneMeta(id);
    if (meta && meta.namedIn && meta.person) (state.npcs[meta.person] = state.npcs[meta.person] || {}).met = true;
    if (s.ap) state.ap.left = Math.max(0, state.ap.left - s.ap); // a scene that fires on its own never blocks on time
    state.current = { screen: "scene", sceneId: id, phase: "choosing", pending: null };
    // An automatic check (M10 PR 5: Read People in P1, Read Weather at the
    // council): rolled once as the scene opens, its outcome kept as flags
    // <flag>_clean / _partial / _setback for the text and choices to read.
    if (s.auto && !state.flags[s.auto.flag + "_rolled"]) {
      var ar;
      // cleanIf: a hidden profession that counts as a clean (the Sailor's Keep Watch, N2).
      if (s.auto.cleanIf && test(state, s.auto.cleanIf)) ar = { outcome: "clean" };
      // crew: "gunnery": the ship's Gunnery (§21.4) as a crew check against the DR (N2's fire).
      else if (s.auto.crew === "gunnery") {
        var dice = PC.rng.roll2d6(rollKey(state, s.id, "auto"));
        ar = { outcome: PC.checks.readTotal(dice[0] + dice[1] + PC.combat.playerGunnery(state) - s.auto.dr) };
      } else ar = PC.checks.resolve(state, { type: s.auto.type, dr: s.auto.dr }, rollKey(state, s.id, "auto"), { conditions: s.conditions || [] });
      ["clean", "partial", "setback"].forEach(function (o) { state.flags[s.auto.flag + "_" + o] = ar.outcome === o; });
      state.flags[s.auto.flag + "_rolled"] = true;
      state.current.auto = { type: s.auto.type, outcome: ar.outcome };
      PC.state.addLog(state, s.auto.type + " (automatic): " + ar.outcome + ".");
    }
  }

  // An exit is a scene id, "hub", or a list of { when, to } tried in order
  // with a plain id as the fallback (the pointer only if he told his loss).
  function resolveExit(state, exit) {
    if (!Array.isArray(exit)) return exit;
    for (var i = 0; i < exit.length; i++) {
      var e = exit[i];
      if (typeof e === "string") return e;
      if (test(state, e.when)) return e.to;
    }
    return "hub";
  }

  // "town" means out of the place he's in, to the town's menu.
  // "hub" means back to where the captain is: the node's menus (and any
  // scene queued to fire there next, §17.2), or the engine's test harbor.
  function goTo(state, exit) {
    if (exit === "end") {
      if (PC.prison && PC.prison.fromScene(state)) return; // jail (§43, Milestone 8 PR 6)
      return PC.summary.end(state);
    }
    // "town": he walks away from the place he was in (Playtest Pins 0.13, 1-40).
    if (exit === "town" && PC.node && state.location && state.location.place) {
      state.current = { screen: "node" };
      var waiting = PC.node.leave(state);
      if (waiting) enterScene(state, waiting);
      return;
    }
    if (!exit || exit === "hub" || exit === "town") {
      // Shipless at a node (foundered in the Battle of Ocracoke's storm,
      // M10 PR 5): the shipless popup (§43.13).
      if (state.shipless && state.location && state.location.node && !state.jail) { state.current = { screen: "shipless" }; return; }
      if (state.location && state.location.node) {
        var next = PC.node ? PC.node.nextQueued(state) : null;
        if (next) return enterScene(state, next);
        state.current = { screen: "node" };
        return;
      }
      state.current = { screen: "hub", hubId: (PC.data.testStart || {}).hub || "test_harbor" };
      return;
    }
    enterScene(state, exit);
  }

  // ---- What the player sees -------------------------------------------

  // Scene text can be a string, or a list of pieces where some pieces only
  // show under a condition: ["Always. ", { when: { flag: "x" }, text: "Only with x." }].
  // This is how an author's bracketed variant lines ([bar_wrecked] ...) are filed.
  function textOf(state, t) {
    if (t == null) return "";
    if (typeof t === "string") return t;
    if (Array.isArray(t)) return t.map(function (p) { return textOf(state, p); }).join("");
    if (typeof t === "object") return test(state, t.when) ? textOf(state, t.text) : "";
    return String(t);
  }

  function setupText(state, s) {
    // Back at the same menu after an information step: the answer stands in
    // for the setup, so the player isn't shown the whole scene again.
    if (state.current.again != null) return PC.text.render(state.current.again, state);
    var text = textOf(state, s.setup);
    (s.variants || []).forEach(function (v) {
      if (!test(state, v.when)) return;
      if (v.replace) text = text.split(v.replace).join(v.line);
      else text = text + "\n\n" + v.line;
    });
    return PC.text.render(text, state);
  }

  function costProblem(state, cost) {
    if (!cost) return null;
    if (cost.gold && (state.money[cost.pot || "crew"] || 0) < cost.gold) {
      return "Needs " + cost.gold + " gold (" + (cost.pot === "purse" ? "your purse" : "crew gold") + ")";
    }
    return null;
  }

  function opener(state, cond) {
    if (!cond) return null;
    if (Array.isArray(cond)) { for (var i = 0; i < cond.length; i++) { var a = opener(state, cond[i]); if (a) return a; } return null; }
    if (cond.all || cond.any) return opener(state, cond.all || cond.any);
    var c = state.captain;
    if (cond.flaw && (c.flaws || []).indexOf(cond.flaw) >= 0) return { kind: "flaw", name: cond.flaw };
    if (cond.trait && (c.traits || []).indexOf(cond.trait) >= 0) return { kind: "trait", name: cond.trait };
    if (cond.tag && (c.tags || []).indexOf(cond.tag) >= 0) return { kind: "trait", name: cond.tag };
    if (cond.profession && c.profession === cond.profession) return { kind: "trait", name: cond.profession };
    return null;
  }

  function onlyNots(c) { return Array.isArray(c) ? c.every(onlyNots) : c.all ? onlyNots(c.all) : !!c && Object.keys(c).join() === "notFlag"; }

  // The first screen of a quest or of a setpiece's part: the only ones with a
  // big title and a large first letter (1-36). A quest's is the scene nothing
  // else in it leads to; a setpiece's, the one that no scene of the same name
  // leads to. The landing at Ocracoke opens the game; the wharf opens the
  // Admiralty's attack (mockup 1a).
  var OPENS = { ocr_sandbar: true, sp1_key_wharf: true }, opened = null;
  function opens(id) {
    if (OPENS[id]) return true;
    if (!opened) {
      opened = {};
      var S = PC.data.scenes, group = function (k) { var m = sceneMeta(k); return m && m.quest ? "q:" + m.quest : /^sp1_(pir|key)_[a-z]/.test(k) && !/^sp1_key_close/.test(k) ? "s:" + S[k].title : null; };
      for (var k in S) if (group(k)) opened[k] = true;
      for (k in S) JSON.stringify((S[k].choices || []).map(function (c) { return [c.exit, c.result && c.result.exit, Object.keys(c.outcomes || {}).map(function (o) { return c.outcomes[o].exit; })]; })).replace(/"([a-z0-9_]+)"/g, function (all, to) { if (S[to] && to !== k && group(to) && group(to) === group(k)) opened[to] = false; return all; });
    }
    return !!opened[id];
  }

  function choiceView(state, s, ch, index) {
    var v = { index: index, label: PC.text.render(textOf(state, ch.label), state), status: "open", reason: null, check: null, cost: ch.cost || null };
    // What it takes in actions, however it goes (Playtest Pins 0.13, 3-21).
    v.ap = 0;
    (ch.outcomes ? [ch.outcomes.clean, ch.outcomes.partial, ch.outcomes.setback] : [ch.result]).forEach(function (o) {
      (o && Array.isArray(o.effects) ? o.effects : []).forEach(function (e) { if (e && e.ap < 0) v.ap = Math.max(v.ap, -e.ap); });
    });
    if (ch.hiddenUnless && !test(state, ch.hiddenUnless)) v.status = "hidden";
    // Used up (locked only by something he's done): gone, not greyed out (Menu Design Rulings, a story scene).
    else if (ch.lockedUnless && onlyNots(ch.lockedUnless) && !test(state, ch.lockedUnless)) v.status = "hidden";
    else if (ch.lockedUnless && !test(state, ch.lockedUnless)) { v.status = "locked"; v.reason = ch.lockedReason || "Locked"; }
    else {
      var cp = costProblem(state, ch.cost);
      if (cp) { v.status = "locked"; v.reason = cp; }
    }
    // An option opened by the captain's own flaw, trait or tag gets a
    // manicule on screen (§41.1), so the player sees it is in character.
    if (v.status !== "hidden" && ch.hiddenUnless) v.opener = opener(state, ch.hiddenUnless);
    if (v.status === "open" && state.current && state.current.sceneId === s.id && (state.current.asked || []).indexOf(index) >= 0) v.asked = true;
    if (ch.check && v.status !== "hidden") {
      v.check = PC.checks.assess(state, liveCheck(state, s, ch), { conditions: s.conditions || [] });
      if (v.status === "open" && v.check.locked) { v.status = "locked"; v.reason = "Needs a tag or a clock"; }
    }
    return v;
  }

  function viewScene(state) {
    var s = sceneById(state.current.sceneId);
    var view = {
      id: s.id, kind: s.kind, title: s.title || "", where: s.where || "",
      setup: setupText(state, s),
      choices: s.choices.map(function (ch, i) { return choiceView(state, s, ch, i); })
                        .filter(function (c) { return c.status !== "hidden"; }),
      phase: state.current.phase,
      result: null,
    };
    if (state.current.auto) view.auto = state.current.auto; // an automatic check as the scene opened
    if (state.current.phase === "result") view.result = resultView(state, s);
    return view;
  }

  function outcomeFor(ch, outcome) {
    if (!ch.check) return ch.result;
    return ch.outcomes[outcome];
  }

  function resultView(state, s) {
    var p = state.current.pending;
    var ch = s.choices[p.choiceIndex];
    var o = outcomeFor(ch, p.outcome);
    var reroll = ch.check ? PC.checks.availableReroll(state, liveCheck(state, s, ch), p.outcome, { conditions: s.conditions || [] }) : null;
    if (p.rerolled) reroll = null; // at most one reroll per roll
    var live = (o.effects || []).filter(function (e) { return test(state, e.when); });
    return {
      chips: live.map(function (e) { return effectChip(state, e); }).filter(Boolean),
      strikeFirst: p.strikeFirst || null,
      approval: ch.approval || [],
      info: !!(ch.info || s.info),
      choiceLabel: PC.text.render(textOf(state, ch.label), state),
      outcome: p.outcome, // "clean" | "partial" | "setback" | "result"
      roll: p.roll || null,
      firstRoll: p.firstRoll || null,
      text: PC.text.render(textOf(state, o.text), state),
      effects: (o.effects || []).filter(function (e) { return test(state, e.when); }).map(function (e) { return describeEffect(state, e); }),
      needsPot: (o.effects || []).some(function (e) { return e.gold > 0 && (!e.pot || e.pot === "prompt") && test(state, e.when); }),
      potGold: live.reduce(function (n, e) { return n + (e.gold > 0 && (!e.pot || e.pot === "prompt") ? e.gold : 0); }, 0),
      reroll: reroll,
    };
  }

  // ---- Making a choice -------------------------------------------------

  function rollKey(state, sceneId, choiceId) {
    var point = sceneId + "|" + choiceId;
    var n = state.rolls[point] || 0;
    state.rolls[point] = n + 1;
    return [state.world.seed, state.time.year, state.time.season, point, n].join("|");
  }

  function choose(state, index) {
    if (state.current.phase !== "choosing") throw new Error("Not choosing right now.");
    var s = sceneById(state.current.sceneId);
    var ch = s.choices[index];
    if (!ch) throw new Error("No such choice.");
    var v = choiceView(state, s, ch, index);
    if (v.status !== "open") throw new Error("That choice is " + v.status + ".");

    if (ch.cost && ch.cost.gold) state.money[ch.cost.pot || "crew"] -= ch.cost.gold;

    var pending = { choiceIndex: index, outcome: "result" };
    if (ch.check) {
      // Strike First opens every close fight (§11.4): an automatic roll,
      // never a choice. Clean +1 on the first clash, setback +1 to the foe.
      if (ch.strikeFirst) {
        var sf = PC.checks.resolve(state, { type: "Strike First", dr: ch.strikeFirst.dr || 2 }, rollKey(state, s.id, (ch.id || index) + "-strike"), { conditions: s.conditions || [] });
        pending.strikeFirst = { outcome: sf.outcome, value: sf.outcome === "clean" ? 1 : sf.outcome === "setback" ? -1 : 0, dice: sf.dice, edge: sf.assessment.edge };
      }
      var key = rollKey(state, s.id, ch.id || index);
      var lc = liveCheck(state, s, ch);
      var r = PC.checks.resolve(state, withStrike(lc, pending), key, { conditions: s.conditions || [] });
      pending.outcome = r.outcome;
      pending.roll = { dice: r.dice, total: r.total, edge: r.assessment.edge, tier: r.assessment.tier, type: lc.type };
      pending.key = key;
    }
    state.current.phase = "result";
    state.current.pending = pending;
  }

  // The check as it stands right now (M10 PR 5, the setpiece's extras):
  //   easierWhen: cond   one step easier (DR -1) when it holds (the warning, §39.2)
  //   orType: "Leadership"  a second approach: the better of the two is rolled
  //   bonusWhen: [{ when, label, value }]  a named bonus (Freddy +1 in the storm)
  //   smallShipDr: n     +n to the DR on a Size 1-2 ship ("She's breaking up")
  function liveCheck(state, s, ch) {
    var c = ch.check;
    if (!c.easierWhen && !c.orType && !c.bonusWhen && !c.smallShipDr) return c;
    var out = {}; Object.keys(c).forEach(function (k) { out[k] = c[k]; });
    if (c.easierWhen && test(state, c.easierWhen)) out.dr = Math.max(0, out.dr - 1);
    if (c.smallShipDr && state.ship && (state.ship.size || 1) <= 2) out.dr += c.smallShipDr;
    if (c.bonusWhen) out.extra = (c.extra || []).concat(c.bonusWhen.filter(function (b) { return test(state, b.when); }).map(function (b) { return { label: b.label, value: b.value }; }));
    if (c.orType) {
      var ctx = { conditions: s.conditions || [] }, alt = {}; Object.keys(out).forEach(function (k) { alt[k] = out[k]; });
      alt.type = c.orType; delete alt.stat;
      if (PC.checks.assess(state, alt, ctx).edge > PC.checks.assess(state, out, ctx).edge) out = alt;
    }
    return out;
  }

  function withStrike(check, p) {
    if (!p || !p.strikeFirst || !p.strikeFirst.value) return check;
    var c = {}; Object.keys(check).forEach(function (k) { c[k] = check[k]; });
    c.extra = (check.extra || []).concat([{ label: "Strike First", value: p.strikeFirst.value }]);
    return c;
  }

  function reroll(state) {
    var s = sceneById(state.current.sceneId);
    var p = state.current.pending;
    var ch = s.choices[p.choiceIndex];
    var lc = liveCheck(state, s, ch);
    var r = PC.checks.availableReroll(state, lc, p.outcome, { conditions: s.conditions || [] });
    if (!r || p.rerolled) throw new Error("No reroll available.");
    state.rerollsUsed[r.id] = (state.rerollsUsed[r.id] || 0) + 1;
    var res = PC.checks.resolve(state, withStrike(lc, p), p.key + "|reroll", { conditions: s.conditions || [] });
    p.firstRoll = { roll: p.roll, outcome: p.outcome, by: r.name };
    p.outcome = res.outcome; // the new result stands
    p.roll = { dice: res.dice, total: res.total, edge: res.assessment.edge, tier: res.assessment.tier, type: lc.type };
    p.rerolled = true;
  }

  // Where the pending result goes next, without applying anything: the
  // screen uses it to show a check result and the next menu together
  // (the M3 review, §37.9: Davey's tab, Twopenny's pay-or-shove).
  function peekExit(state) {
    var s = sceneById(state.current.sceneId);
    var p = state.current.pending;
    if (!p) return null;
    var o = outcomeFor(s.choices[p.choiceIndex], p.outcome);
    // leaves: the outcome walks the captain somewhere or starts a minigame.
    var leaves = (o.effects || []).some(function (e) { return ("goPlace" in e || "minigame" in e) && test(state, e.when); });
    return { to: resolveExit(state, o.exit), carry: !!o.carry, same: resolveExit(state, o.exit) === s.id, leaves: leaves };
  }

  // Apply the outcome's effects and follow its exit. `pot` answers the
  // purse-or-crew prompt for any gold gained ("purse" or "crew").
  function commit(state, pot) {
    var s = sceneById(state.current.sceneId);
    var p = state.current.pending;
    var ch = s.choices[p.choiceIndex];
    var o = outcomeFor(ch, p.outcome);
    PC.state.addLog(state, PC.text.render(textOf(state, ch.label), state) + " — " + labelFor(p.outcome));
    var text = PC.text.render(textOf(state, o.text), state);
    var exit = resolveExit(state, o.exit); // read before the effects change the flags
    var after = [];
    var live = (o.effects || []).filter(function (e) { return test(state, e.when); }); // judged before any applies
    live.forEach(function (e) {
      if ("goPlace" in e || "minigame" in e) { after.push(e); return; }
      var line = applyEffect(state, e, pot);
      if (line) PC.state.addLog(state, "  " + line);
    });
    state.seen[s.id] = s.repeat === "season" ? seasonStamp(state) : true;
    if (exit === s.id) {
      // Back to the same menu (an information step, or a failed approach
      // that greys out): the answer stays on screen above the choices.
      // Pin 1-4: an information step already asked greys out (still tappable).
      var asked = (state.current.asked || []).slice();
      if ((ch.info || s.info) && asked.indexOf(p.choiceIndex) < 0) asked.push(p.choiceIndex);
      state.current = { screen: "scene", sceneId: s.id, phase: "choosing", pending: null, again: text || state.current.again || null, asked: asked.length ? asked : undefined };
    } else {
      goTo(state, exit);
      // carry: the next menu opens on this result's line (Twopenny's "Ten
      // gold pieces, this time only" stays above PAY and the shove).
      if (o.carry && state.current.screen === "scene") state.current.again = text;
    }
    // Walk the captain somewhere once the scene ends (Twopenny's exit: to the Tavern).
    after.forEach(function (e) {
      if ("minigame" in e) { startMinigame(state, e.minigame); return; }
      if (PC.node && state.current.screen === "node") PC.node.enter(state, e.goPlace, { quiet: false });
    });
  }

  // A scene that hands over to a minigame (A Dying Pirate's Wish's dive on
  // the Miranda, §18.2). The minigame decides where the story goes next.
  function startMinigame(state, mg) {
    if (mg === "miranda") return PC.salvage.start(state, { miranda: true, back: "node" });
    if (mg && typeof mg === "object" && PC.setpiece) return PC.setpiece.launch(state, mg); // the setpiece's battles (M10 PR 5)
    throw new Error("Unknown minigame: " + mg);
  }

  function labelFor(outcome) {
    return { clean: "clean success", partial: "partial success", setback: "setback", result: "done" }[outcome];
  }

  // ---- Effects (§33.1.4) ----------------------------------------------

  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
  function signed(n) { return (n > 0 ? "+" : "") + n; }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  var FACTIONS = { frisia: "Frisia", avalon: "Avalon", pirates: "the pirates" };

  function describeEffect(state, e) {
    if ("gold" in e) {
      var where = e.pot === "purse" ? " (your purse)" : e.pot === "crew" ? " (crew gold)" : "";
      return (e.gold > 0 ? "+" : "") + e.gold + " gold" + where;
    }
    if ("provisions" in e) return "Provisions " + signed(e.provisions);
    if ("treasure" in e) return signed(e.treasure) + " " + (e.dirty ? "dirty" : "clean") + " treasure";
    if ("hull" in e) return "Hull " + signed(e.hull);
    if ("morale" in e) return "Crew morale " + signed(e.morale);
    if ("pressure" in e) return "Crew pressure " + signed(e.pressure);
    if ("dread" in e) return "Dread " + signed(e.dread);
    if ("standing" in e) return "Standing with " + FACTIONS[e.standing.faction] + " " + signed(e.standing.delta);
    if ("heat" in e) return "Heat with " + FACTIONS[e.heat.faction] + " " + signed(e.heat.delta);
    if ("ladder" in e) {
      var n = PC.data.npcs[e.ladder.npc];
      return (n ? n.first : e.ladder.npc) + (e.ladder.delta > 0 ? " warms to you" : " cools on you");
    }
    if ("rung" in e) {
      var rn = PC.npcs ? PC.npcs.get(state, e.rung.npc) : null;
      return (rn ? rn.first : e.rung.npc) + ": " + e.rung.set;
    }
    if ("join" in e) { var jn = PC.data.npcs[e.join]; return (jn ? jn.first + " " + jn.last : e.join) + " joins your officers"; }
    if ("lead" in e) return "Lead recorded in your journal";
    if ("dies" in e || "seasonFlag" in e || "meet" in e || "hook" in e) return null;
    if ("tag" in e) return e.tell === false ? null : (e.remove ? "Lost tag: " : "New tag: ") + e.tag + (e.untilSeasonEnd ? " (until the end of the season)" : "");
    if ("item" in e) return "Gained: " + e.item;
    if ("ap" in e) return "Time " + signed(e.ap);
    if ("flag" in e) return null; // flags are silent
    return null;
  }

  // The same effect as a chip for the result screen (§38.6): an icon key, a
  // short line and an ink. Flags, meetings, deaths and regard stay off the
  // screen (a death stays in the text, §41.1). Read before the effect lands,
  // so a relationship chip names where the person ends up ("now Friendly").
  var INKS = { frisia: "frisia", avalon: "avalon", pirates: "pirates" };
  var FACTION_NAME = { frisia: "Frisia", avalon: "Avalon", pirates: "Pirates" };
  function effectChip(state, e) {
    if ("hook" in e) return PC.sceneFns ? PC.sceneFns.chip(state, e) : null;
    if ("gold" in e) return { icon: "gold", text: (e.gold > 0 ? "+" : "−") + Math.abs(e.gold) + " gold" + (e.pot === "purse" ? " · your purse" : e.pot === "crew" ? " · crew gold" : ""), ink: "mid" };
    if ("provisions" in e) return { icon: "prov", text: "Provisions " + signed(e.provisions) };
    if ("treasure" in e) return { icon: "treasure", text: signed(e.treasure) + " " + (e.dirty ? "dirty" : "clean") + " treasure", ink: "mid" };
    if ("hull" in e) return { icon: "hull", text: "Hull " + signed(e.hull) };
    if ("morale" in e) return { icon: "morale", text: "Crew morale " + signed(e.morale) };
    if ("pressure" in e) return { icon: "pressure", text: "Pressure " + signed(e.pressure) };
    if ("dread" in e) return { icon: "dread", text: "Dread " + signed(e.dread), ink: "pirates" };
    if ("standing" in e) return { icon: "standing", text: FACTION_NAME[e.standing.faction] + " " + signed(e.standing.delta), ink: INKS[e.standing.faction] };
    if ("heat" in e) return { icon: "heat", text: FACTION_NAME[e.heat.faction] + " Heat " + signed(e.heat.delta), ink: INKS[e.heat.faction] };
    if ("ladder" in e || "rung" in e) {
      var who = "ladder" in e ? e.ladder.npc : e.rung.npc;
      var n = PC.npcs ? PC.npcs.get(state, who) : null;
      var to = "ladder" in e ? Math.max(-3, Math.min(3, (n ? n.rung : 0) + e.ladder.delta)) : PC.npcs.RUNG_VALUE[e.rung.set];
      var up = "ladder" in e ? e.ladder.delta > 0 : to >= (n ? n.rung : 0);
      var name = n ? (n.full || n.first) : who;
      if (PC.npcs && PC.npcs.known && !PC.npcs.known(state, who)) name = n && n.label ? cap(n.label) : name;
      return { icon: "rel", text: name + " · now " + PC.npcs.rungName(to), ink: up ? "good" : "bad" };
    }
    if ("join" in e) { var jn = PC.data.npcs[e.join]; return { icon: "officer", text: (jn ? jn.first + " " + jn.last : e.join) + " joins your officers", ink: "good" }; }
    if ("lead" in e) return { icon: "lead", text: "A new lead · Journal updated", ink: "oxblood" };
    if ("tag" in e) return e.tell === false ? null : { icon: "tag", text: (e.remove ? "Lost: " : "New tag: ") + e.tag + (e.untilSeasonEnd ? " (this season)" : "") };
    if ("item" in e) return { icon: "item", text: "Gained: " + e.item };
    if ("ap" in e) return { icon: "ap", text: (e.ap < 0 ? "Costs " + Math.abs(e.ap) + " action" + (e.ap < -1 ? "s" : "") : "+" + e.ap + " action" + (e.ap > 1 ? "s" : "")), ink: "oxblood" };
    return null;
  }

  function applyEffect(state, e, pot) {
    // A node's own effect, by name (js/norfolk.js): the port fee, a bribe,
    // confiscation, an officer joining.
    if ("hook" in e) return PC.sceneFns.apply(state, e);
    if ("gold" in e) {
      var p = e.pot && e.pot !== "prompt" ? e.pot : (pot || "crew");
      state.money[p] = (state.money[p] || 0) + e.gold;
      return (e.gold > 0 ? "+" : "") + e.gold + " gold to " + (p === "purse" ? "your purse" : "crew gold");
    }
    if ("provisions" in e) { if (e.provisions >= 0) state.provisions += e.provisions; else PC.crew.takeFood(state, -e.provisions); }
    else if ("treasure" in e) {
      // Treasure goes into the hold (§20.3). A purse-or-crew prompt for
      // treasure rewards (§33.1.4) waits for the selling milestone.
      var k = e.dirty ? "dirty" : "clean";
      state.cargo.treasure[k] = Math.max(0, state.cargo.treasure[k] + e.treasure);
    }
    else if ("hull" in e) { state.ship.hull = clamp(state.ship.hull + e.hull, 0, state.ship.hullMax); }
    else if ("morale" in e) { state.crew.morale = clamp(state.crew.morale + e.morale, 0, 100); }
    else if ("pressure" in e) { state.crew.pressure = Math.max(0, state.crew.pressure + e.pressure); }
    // The meters go through js/meters.js, which tracks the season's offenses
    // and fear deeds (§28.6, §28.8).
    else if ("dread" in e) { if (PC.meters) PC.meters.addDread(state, e.dread); else state.meters.dread = clamp(state.meters.dread + e.dread, 0, 100); }
    else if ("standing" in e) {
      var f = e.standing.faction;
      if (PC.meters) PC.meters.addStanding(state, f, e.standing.delta); else state.meters.standing[f] = clamp(state.meters.standing[f] + e.standing.delta, -100, 100);
    }
    else if ("heat" in e) {
      var h = e.heat.faction;
      if (PC.meters) PC.meters.addHeat(state, h, e.heat.delta); else state.meters.heat[h] = clamp((state.meters.heat[h] || 0) + e.heat.delta, 0, 100);
    }
    else if ("ladder" in e) {
      if (PC.npcs) PC.npcs.moveRung(state, e.ladder.npc, e.ladder.delta);
      else {
        var npc = (state.npcs[e.ladder.npc] = state.npcs[e.ladder.npc] || { rung: 0 });
        npc.rung += e.ladder.delta;
      }
    }
    else if ("tag" in e) {
      var tags = state.captain.tags;
      var i = tags.indexOf(e.tag);
      if (e.remove) { if (i >= 0) tags.splice(i, 1); }
      else if (i < 0) tags.push(e.tag);
      // A temporary tag that lapses when the season turns (§5.3).
      if (e.untilSeasonEnd && !e.remove) { state.captain.tagsUntil = state.captain.tagsUntil || {}; state.captain.tagsUntil[e.tag] = seasonStamp(state); }
      if (PC.meters) PC.meters.liftToFloor(state); // a floor tag lifts Dread at once (§5.6)
    }
    else if ("rung" in e) {
      // Set an NPC's rung outright ("Twopenny Friendly", §15.6).
      var want = PC.npcs.RUNG_VALUE[e.rung.set];
      PC.npcs.moveRung(state, e.rung.npc, want - PC.npcs.rung(state, e.rung.npc));
    }
    else if ("join" in e) { PC.officers.joinNamed(state, e.join); }
    else if ("lead" in e) { PC.quests.addLead(state, e.lead.quest, e.lead.id); }
    else if ("dies" in e) { var dn = (state.npcs[e.dies] = state.npcs[e.dies] || {}); dn.dead = true; return null; }
    else if ("meet" in e) { var mn = (state.npcs[e.meet] = state.npcs[e.meet] || {}); mn.met = true; return null; }
    else if ("seasonFlag" in e) { state.flags[e.seasonFlag] = seasonStamp(state); return null; }
    else if ("item" in e) { if (PC.items) PC.items.gain(state, e.item); else state.captain.items.push(e.item); }
    else if ("ap" in e) { state.ap.left = Math.max(0, state.ap.left + e.ap); }
    else if ("flag" in e) { state.flags[e.flag] = e.value !== false; return null; }
    else return "[engine note: this effect isn't built yet: " + JSON.stringify(e) + "]";
    return describeEffect(state, e);
  }

  // ---- The hub (a placeholder location menu) --------------------------

  function viewHub(state) {
    var hub = PC.data.hubs[state.current.hubId || (PC.data.testStart || {}).hub];
    return {
      title: hub.title,
      text: PC.text.render(hub.text, state),
      entries: hub.entries.map(function (en) {
        var ce = canEnter(state, en.scene);
        var s = sceneById(en.scene);
        return { label: en.label, scene: en.scene, ap: s.ap || 0, ok: ce.ok, why: ce.why || null };
      }).filter(function (en) { return en.ok || en.why !== "Not available"; }),
    };
  }

  function endSeason(state) {
    PC.state.advanceSeason(state);
    goTo(state, "hub");
  }

  // ---- A node's own tests, effects and values (js/norfolk.js) -----------------
  // Registered by name so scenes stay data: { fn: "afford:bribe_before:2" }
  // (the name, then its arguments) and { hook: "nor_pay", what, mult }.
  var FNS = { conds: {}, hooks: {} };
  PC.sceneFns = {
    addCond: function (name, f) { FNS.conds[name] = f; },
    addHook: function (name, h) { FNS.hooks[name] = h; },
    hasHook: function (name) { return !!FNS.hooks[name]; },
    cond: function (state, spec) {
      var parts = String(spec).split(":"), f = FNS.conds[parts[0]];
      if (!f) throw new Error("Unknown scene test: " + parts[0]);
      return f.apply(null, [state].concat(parts.slice(1)));
    },
    apply: function (state, e) {
      var h = FNS.hooks[e.hook];
      if (!h) throw new Error("Unknown scene hook: " + e.hook);
      return h.apply(state, e) || null;
    },
    chip: function (state, e) { var h = FNS.hooks[e.hook]; return h && h.chip ? h.chip(state, e) : null; },
  };

  PC.scenes = {
    test: test,
    seasonStamp: seasonStamp,
    textOf: textOf,
    resolveExit: resolveExit,
    sceneById: sceneById,
    canEnter: canEnter,
    enterScene: enterScene,
    viewScene: viewScene,
    viewHub: viewHub,
    choose: choose,
    reroll: reroll,
    commit: commit,
    endSeason: endSeason,
    applyEffect: applyEffect,
    effectChip: effectChip,
    sceneMeta: sceneMeta, pageOf: pageOf, opens: opens,
    peekExit: peekExit,
  };
})();
