/* Pirate Chronicle — the stash and the impounded ship's buy-back (§20.8,
 * §27.2, §43.10, §43.13; the Stash Handoff (M10), S1-S8; Milestone 10, PR 1).
 *
 * state.stash: { node, gold, skimStamp, hinted, bPrompted }
 *   One stash, buried at one port node. Bury or dig any amount for 1 AP at
 *   that node (free during the split). The first burial starts it wherever
 *   the captain is; digging it all up frees him to bury it somewhere else.
 *   Never stolen, reachable only at its node.
 * state.impounded: [{ ship, node, since }]
 *   Ships the Admiralty impounded (§43.10). Bought back at that port for
 *   a fifth of her hull value, from crew gold, then the purse (and the stash
 *   if it's buried there), for four seasons; then she's sold off (S3).
 *
 * Engine file: no DOM.
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});

  function D() { return PC.data.stash; }
  function here(state) { return state.location && state.location.node; }
  function nd(id) { return PC.data.nodes[id]; }
  function stamp(state) { return PC.state.stamp(state); }
  function key(state, what) { return [state.world.seed, stamp(state), "stash", what, state.rolls.stash = (state.rolls.stash || 0) + 1].join("|"); }

  function get(state) {
    if (!state.stash) state.stash = { node: null, gold: 0, skimStamp: null, hinted: false, bPrompted: false };
    return state.stash;
  }
  function gold(state) { return state.stash ? state.stash.gold || 0 : 0; }
  function nodeOf(state) { return state.stash && state.stash.gold > 0 ? state.stash.node : null; }

  // S6: any port node (Talanee and the Hidden Haven included), never an
  // ocean hunt node.
  function isPort(id) { var n = nd(id); return !!(n && n.kind !== "ocean" && n.locations); }

  // The stash can be worked here: a port, and either no stash yet or this
  // is its node.
  function workable(state, id) {
    id = id || here(state);
    if (!isPort(id)) return false;
    var at = nodeOf(state);
    return !at || at === id;
  }
  function isHere(state, id) { return nodeOf(state) === (id || here(state)); }

  // ---- S4: reaching it where the captain is an Enemy of the controller ----
  // Under §28.1 only the Enemy band bars entry, so only that band needs the
  // check. A node with no controller never does.
  function controller(id) { var n = nd(id); return n && (n.faction === "avalon" || n.faction === "frisia") ? n.faction : null; }
  function guarded(state, id) {
    id = id || here(state);
    var f = controller(id);
    return !!(f && isHere(state, id) && PC.node.standingBand(state, f).name === "Enemy");
  }
  function accessDR(state, id) {
    var f = controller(id || here(state));
    return D().ACCESS_DR + Math.floor(((state.meters.heat || {})[f] || 0) / D().ACCESS_HEAT_STEP);
  }
  function accessCheck(state, type) { return { type: type === "Bribe" ? "Bribe" : "Light Fingers", dr: accessDR(state) }; }
  // Open this visit: no check needed, or the check already passed.
  function access(state) {
    if (!state.location) return { ok: false, why: "Not in port" };
    if (!guarded(state)) return { ok: true };
    if (state.location.stashBarred) return { ok: false, barred: true, why: D().lines.access.barred };
    if (state.location.stashAccess) return { ok: true };
    return { ok: false, needsCheck: true, why: "Soldiers stand between you and the chest" };
  }
  function tryAccess(state, type) {
    if (!guarded(state)) throw new Error("Nothing stands in your way.");
    var a = access(state);
    if (a.ok || a.barred) throw new Error(a.ok ? "You've already reached it." : a.why);
    var chk = accessCheck(state, type);
    var r = PC.checks.resolve(state, chk, key(state, "access"), { conditions: ["Town"] });
    var out = { outcome: r.outcome, line: D().lines.access[r.outcome], chips: [] };
    if (r.outcome === "setback") {
      state.location.stashBarred = true;
      var f = controller(here(state));
      PC.meters.addHeat(state, f, D().ACCESS_SETBACK_HEAT);
      out.chips.push({ icon: "heat", text: PC.prison.FACTION_NAME[f] + " Heat +" + D().ACCESS_SETBACK_HEAT, ink: "bad" });
    } else state.location.stashAccess = true;
    PC.state.addLog(state, "Tried for the stash (" + chk.type + "): " + r.outcome + ".");
    return out;
  }

  // ---- Burying and digging (1 AP; free during the split) -------------------
  function canBury(state, opts) {
    opts = opts || {};
    if (!workable(state)) return { ok: false, why: isPort(here(state)) ? "Your stash is buried at " + PC.world.placeName(nodeOf(state)) : "Not here" };
    var a = access(state);
    if (!a.ok) return { ok: false, why: a.why };
    if (!opts.split && state.ap.left < 1) return { ok: false, why: "No actions left this season" };
    if (state.money.purse <= 0) return { ok: false, why: "Your purse is empty" };
    return { ok: true, max: state.money.purse };
  }
  function bury(state, amount, opts) {
    opts = opts || {};
    var c = canBury(state, opts);
    if (!c.ok) throw new Error(c.why);
    amount = Math.min(Math.max(1, Math.floor(amount)), state.money.purse);
    var s = get(state), first = !nodeOf(state);
    if (!opts.split) PC.crew.spendAP(state, 1);
    state.money.purse -= amount;
    s.node = here(state);
    s.gold += amount;
    PC.state.addLog(state, "Buried " + amount + " gold in your stash at " + PC.world.placeName(s.node) + (opts.split ? " (the split)" : "") + ".");
    return { gold: amount, total: s.gold, first: first, line: PC.text.render(opts.split ? D().lines.splitBuried : first ? D().lines.firstBuried : D().lines.buried, state) };
  }
  function canDig(state) {
    if (!isHere(state)) return { ok: false, why: "Nothing buried here" };
    var a = access(state);
    if (!a.ok) return { ok: false, why: a.why };
    if (state.ap.left < 1) return { ok: false, why: "No actions left this season" };
    return { ok: true, max: gold(state) };
  }
  function dig(state, amount) {
    var c = canDig(state);
    if (!c.ok) throw new Error(c.why);
    var s = get(state);
    amount = Math.min(Math.max(1, Math.floor(amount)), s.gold);
    PC.crew.spendAP(state, 1);
    s.gold -= amount;
    state.money.purse += amount;
    var emptied = s.gold <= 0;
    if (emptied) { s.gold = 0; s.node = null; }
    PC.state.addLog(state, "Dug up " + amount + " gold from your stash" + (emptied ? ", emptying it" : "") + ".");
    return { gold: amount, total: s.gold, emptied: emptied, line: emptied ? D().lines.emptied : D().lines.dug };
  }

  // ---- S1/S2: skimming crew gold ----------------------------------------
  // At the stash node (or where the first burial would start it), with
  // 1,000+ crew gold, once a season, no AP. Light Fingers by the share.
  function skimInfo(state) {
    if (!workable(state)) return null;
    var a = access(state);
    var used = get(state).skimStamp === stamp(state);
    var low = state.money.crew < D().SKIM_MIN;
    return {
      ok: a.ok && !used && !low,
      why: !a.ok ? a.why : used ? "Once a season" : low ? "Needs " + D().SKIM_MIN + " crew gold in the chest" : null,
      tiers: D().SKIM.map(function (t) { return { pct: t.pct, gold: Math.round(state.money.crew * t.pct / 100), check: { type: "Light Fingers", dr: t.dr }, morale: t.morale, pressure: t.pressure }; }),
    };
  }
  function skim(state, pct) {
    var info = skimInfo(state);
    if (!info || !info.ok) throw new Error(info ? info.why : "Not here.");
    var t = info.tiers.filter(function (x) { return x.pct === Number(pct); })[0];
    if (!t) throw new Error("No such share.");
    var s = get(state);
    s.skimStamp = stamp(state);
    var r = PC.checks.resolve(state, t.check, key(state, "skim"), { conditions: ["Ship"] });
    var out = { outcome: r.outcome, line: D().lines.skim[r.outcome], chips: [], gold: 0 };
    if (r.outcome === "setback") {
      // Caught: the gold stays where it was.
      PC.crew.addMorale(state, t.morale);
      state.crew.pressure = Math.min(5, (state.crew.pressure || 0) + t.pressure);
      out.chips.push({ icon: "morale", text: "Morale " + t.morale, ink: "bad" }, { icon: "pressure", text: "Pressure +" + t.pressure, ink: "bad" });
      PC.state.addLog(state, "Caught skimming the crew's chest.");
      return out;
    }
    state.money.crew -= t.gold;
    s.node = here(state);
    s.gold += t.gold;
    out.gold = t.gold;
    out.chips.push({ icon: "gold", text: "−" + t.gold + " crew gold", ink: "mid" }, { icon: "treasure", text: "+" + t.gold + " in your stash", ink: "good" });
    if (r.outcome === "partial" && D().SKIM_PARTIAL_MORALE) {
      PC.crew.addMorale(state, D().SKIM_PARTIAL_MORALE);
      out.chips.push({ icon: "morale", text: "Morale " + D().SKIM_PARTIAL_MORALE, ink: "bad" });
    }
    PC.state.addLog(state, "Skimmed " + t.gold + " gold from the crew's chest into your stash.");
    return out;
  }

  // ---- Teaching it (the handoff's defaults; PLACEHOLDER lines) -----------
  // The Quartermaster's hint: once, on arrival at a port with 1,000+ in the
  // purse and no stash yet.
  function arrivalHint(state, id) {
    var s = get(state);
    if (s.hinted || nodeOf(state) || !isPort(id) || state.money.purse < D().HINT_PURSE) return null;
    s.hinted = true;
    return PC.text.render(D().lines.hint, state);
  }
  // Variant B's family chest (§12.5): when its gold lands in the purse, the
  // mentor or Quartermaster suggests burying it, once. The chest's recovery
  // isn't built yet; the loss quest's climax calls this.
  function variantBPrompt(state) {
    var s = get(state);
    if (s.bPrompted) return null;
    s.bPrompted = true;
    s.hinted = true; // the general hint would only repeat it
    return PC.text.render(D().lines.variantB, state);
  }

  // ---- S3: the impounded ship -------------------------------------------
  function hullValue(ship) { return PC.data.hunt.HULL_VALUE[ship.type || ship.cls] || 0; }
  function impounded(state) { return (state.impounded = state.impounded || []); }
  // Called by the prison when an Admiralty port impounds the flagship.
  function recordImpound(state, ship, node) {
    impounded(state).push({ ship: ship, node: node, since: PC.prison.seasonIndex(state) });
  }
  // The crew's rescue at the gallows retakes her (§43.12): off the books.
  function clearImpound(state, ship) {
    state.impounded = impounded(state).filter(function (r) { return r.ship !== ship && !(ship && r.ship.name === ship.name && r.ship.type === ship.type); });
  }
  // Ruled December 28, 2026: a fifth of her hull value, and no anchorage.
  function buyBackPrice(rec) { return Math.round(hullValue(rec.ship) * D().BUYBACK_SHARE); }
  function stashPays(state, node) { return isHere(state, node) ? gold(state) : 0; }
  function buyBacks(state, id) {
    id = id || here(state);
    return impounded(state).map(function (rec, i) {
      if (rec.node !== id) return null;
      var price = buyBackPrice(rec), have = state.money.crew + state.money.purse + stashPays(state, id);
      var o = { index: i, name: rec.ship.name, type: rec.ship.type, price: price,
        seasonsLeft: Math.max(0, D().BUYBACK_SEASONS - (PC.prison.seasonIndex(state) - rec.since)), ok: true, why: null };
      var prizes = (state.fleet || []).filter(function (f) { return f.kind === "prize" && !f.ally; }).length, cap = PC.data.hunt.PRIZE_SHIP_CAP;
      if (!state.shipless && prizes >= cap) { o.ok = false; o.why = "At most " + cap + " prize ships"; }
      else if (have < price) { o.ok = false; o.why = "Needs " + price + " gold"; }
      else if (!state.shipless && state.crew.count - PC.crew.sailMin(state) < (rec.ship.crewMin || 0)) { o.ok = false; o.why = "Needs " + rec.ship.crewMin + " hands to spare from your flagship"; }
      return o;
    }).filter(Boolean);
  }
  // Shipless: she's his flagship again, with her minimum crew of Green hands
  // (the cutter's rule, §43.13). With a ship: she joins as a prize ship,
  // crewed from the flagship (DEFAULT). Her old crew never come back.
  function buyBack(state, index) {
    var o = buyBacks(state).filter(function (x) { return x.index === Number(index); })[0];
    if (!o) throw new Error("She isn't on the books here.");
    if (!o.ok) throw new Error(o.why);
    var rec = impounded(state)[o.index];
    // Crew gold first, then the purse, then a stash buried here (ruled December 28, 2026).
    var paid = PC.crew.payFrom(state, o.price, true), fromPurse = paid.purse, fromStash = paid.short;
    if (fromStash) { var s = get(state); s.gold -= fromStash; if (s.gold <= 0) { s.gold = 0; s.node = null; } }
    state.impounded = impounded(state).filter(function (r) { return r !== rec; });
    var ship = rec.ship, asFlag = !!state.shipless, waiting = asFlag && !!state.flags.crewWaiting;
    if (asFlag) {
      state.ship = ship;
      ship.dirty = !!ship.dirty;
      if (state.crew.count < (ship.crewMin || 0)) PC.crew.addHands(state, "Green", (ship.crewMin || 0) - state.crew.count);
      state.shipless = false;
      if (state.current && state.current.screen === "shipless") state.current = { screen: "node" };
      PC.officers.ensureQuartermaster && PC.officers.ensureQuartermaster(state);
    } else {
      var c = PC.data.hunt.CLASSES[ship.type] || {};
      state.fleet = state.fleet || [];
      state.fleet.push({ id: "bought-" + (state.world.shipSeq = (state.world.shipSeq || 0) + 1), kind: "prize", cls: ship.type, name: ship.name, flag: "Pirate", role: c.role || "Raider",
        size: ship.size, hull: ship.hull, hullMax: ship.hullMax, guns: ship.guns, gunsMax: ship.gunsMax, crew: ship.crewMin, crewMin: ship.crewMin,
        crewMax: ship.crewMax, cargo: ship.cargo, speed: ship.speed, handling: c.handling, dirty: !!ship.dirty, mine: true, crewTiers: PC.hunt.takeHands(state, ship.crewMin), wounded: 0, upgrades: ship.upgrades });
    }
    PC.state.addLog(state, "Bought back the " + ship.name + " for " + o.price + " gold.");
    return { price: o.price, fromCrew: paid.crew, fromPurse: fromPurse, fromStash: fromStash, asFlagship: asFlag, line: D().lines.buyback[waiting ? "boughtCrew" : "bought"].replace("[Ship]", ship.name) };
  }
  // Each season's end: after a year she's sold off (S3).
  function season(state) {
    var out = { lines: [], chips: [] };
    var now = PC.prison.seasonIndex(state) + 1; // the season about to begin
    impounded(state).slice().forEach(function (rec) {
      if (now - rec.since >= D().BUYBACK_SEASONS) {
        state.impounded = impounded(state).filter(function (r) { return r !== rec; });
        out.lines.push(D().lines.buyback.soldOff.replace("[Ship]", rec.ship.name).replace("[Place]", PC.world.placeName(rec.node)));
        PC.state.addLog(state, "The impounded " + rec.ship.name + " was sold off.");
        return;
      }
    });
    return out;
  }

  // ---- §43.13: a friend sent for the stash -------------------------------
  // A Friend or better NPC at this node fetches it over a season: he buys a
  // used cutter from it and keeps the rest for you. Untrustworthy traits
  // run off with it (and the other choices stay open).
  function friendHere(state) {
    var id = here(state), n = nd(id) || {};
    return (n.slots || []).map(function (s) { return PC.node.slotNpc(id, s.key); }).filter(function (x) {
      var p = x && PC.npcs.get(state, x); return p && p.rung >= PC.npcs.RUNG_VALUE.Friend;
    })[0] || null;
  }
  function untrustworthy(state, npc) {
    var p = PC.npcs.get(state, npc), t = (p && p.traits) || [];
    return t.some(function (x) { return D().UNTRUSTWORTHY.indexOf(x) >= 0; });
  }

  // Where an escape's stolen cutter or Twopenny drops the captain (§43.9,
  // §43.11): the stash node, unless there's none, it bars him, or it's the
  // node he just left; then the nearest node with no control (Ocracoke).
  function dropNode(state, from) {
    var at = nodeOf(state), n = at && nd(at);
    var barred = n && n.closedAt && PC.node.standingBand(state, n.faction).name === n.closedAt;
    if (at && !barred && at !== from) return at;
    return "ocracoke";
  }

  // The stash's line on the end screen and in the captain's worth (§27.9).
  function worth(state) { return gold(state); }

  PC.stash = {
    get: get, gold: gold, nodeOf: nodeOf, isPort: isPort, workable: workable, isHere: isHere,
    guarded: guarded, access: access, accessCheck: accessCheck, accessDR: accessDR, tryAccess: tryAccess,
    canBury: canBury, bury: bury, canDig: canDig, dig: dig, skimInfo: skimInfo, skim: skim,
    arrivalHint: arrivalHint, variantBPrompt: variantBPrompt,
    impounded: impounded, recordImpound: recordImpound, clearImpound: clearImpound, buyBacks: buyBacks, buyBack: buyBack, buyBackPrice: buyBackPrice, hullValue: hullValue, season: season,
    friendHere: friendHere, untrustworthy: untrustworthy, worth: worth, dropNode: dropNode,
  };
})();
