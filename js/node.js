/* Pirate Chronicle — nodes: locations, first-visit locks, the services and
 * the arrival (§17, §20, §21.6, §24.7, §29). Ocracoke is the only node in
 * the prototype (§37).
 *
 * Every function here changes the state and returns what happened, so the
 * screen can show it; nothing here touches the screen.
 *
 * Who pays: running costs (provisions, repairs, guns, crew, lodging, the
 * harbor due, goods for the hold) come from crew gold, and sales go to crew
 * gold (§20.4, §27.1). The captain moves purse gold to the crew with "Give
 * to the crew" (§27.4).
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});

  function E() { return PC.data.economy; }
  function nodeData(id) { var n = PC.data.nodes[id]; if (!n) throw new Error("Unknown node: " + id); return n; }
  function here(state) { return state.location && state.location.node; }
  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
  // Prices are whole gold (the author's ruling, November 24).
  function money(n) { return Math.round(n); }

  // ---- The node's state ---------------------------------------------------

  // Safe to call again: a node's later-added slots (the Trade Master,
  // Milestone 7) fill on the next visit.
  function initNode(state, id) {
    if (PC.ocrAfter) PC.ocrAfter.sync(state); // Ocracoke's after-state record (M10 PR 7)
    var nd = nodeData(id);
    state.nodes[id] = state.nodes[id] || { prosperity: nd.prosperity, season: null };
    (nd.slots || []).forEach(function (s) { PC.npcs.fillSlot(state, s); });
  }
  function isOcean(id) { return nodeData(id).kind === "ocean"; }

  // Everything that resets each season: the stock, the crew pool, the
  // buyers' caps, what's been sold (§20.3, §24.7, §29.4).
  function season(state, id) {
    id = id || here(state);
    var ns = state.nodes[id];
    var st = PC.state.stamp(state);
    if (!ns.season || ns.season.stamp !== st) {
      var nd = nodeData(id);
      ns.season = {
        stamp: st,
        stock: rollStock(state, nd),
        pool: rollPool(state, nd),
        hired: { Green: 0, Able: 0, Seasoned: 0, Veteran: 0 },
        provisionerPaid: 0,   // gold paid out by the provisioner (his cap)
        fencePaid: 0,         // gold paid out by the fence (his cap)
        sold: {},             // units of each good sold here, for the glut rule
        soldGold: 0,          // for prosperity (§20.2)
        prosperityGained: 0,
        traded: {},           // gold traded with each merchant (the visit rule)
      };
    }
    return ns.season;
  }

  function tierOf(state, id) { return E().TIERS[nodeData(id || here(state)).tier]; }

  // ---- The market (§20.9, §29.4) ------------------------------------------

  function rollStock(state, nd) {
    var m = nd.market || {};
    var st = PC.state.stamp(state);
    if (m.fixed && m.fixed[st]) return JSON.parse(JSON.stringify(m.fixed[st]));
    var r = PC.rng.fromKey([state.world.seed, st, nd.id, "stock"].join("|"));
    var out = {};
    Object.keys(m.produces || {}).forEach(function (g) {
      var p = m.produces[g];
      out[g] = p.min + Math.floor(r() * (p.max - p.min + 1));
    });
    if (m.bulk) {
      var w = JSON.parse(JSON.stringify(m.bulk.weights));
      // A fixed count (Ocracoke: 3) or a range (Norfolk: 2-4 more, §17.4.5).
      var count = m.bulk.count != null ? m.bulk.count : m.bulk.countMin + Math.floor(r() * (m.bulk.countMax - m.bulk.countMin + 1));
      for (var i = 0; i < count && Object.keys(w).length; i++) {
        var g = PC.npcs.weighted(r, w);
        delete w[g];
        out[g] = m.bulk.min + Math.floor(r() * (m.bulk.max - m.bulk.min + 1));
      }
    }
    return out;
  }

  // The seeded ±10% a season on each good (§20.9).
  function drift(state, id, good) {
    var r = PC.rng.fromKey([state.world.seed, PC.state.stamp(state), id, "drift", good].join("|"));
    return 1 + (r() * 2 - 1) * E().DRIFT;
  }

  // Demand, stepped down a notch for each glut this season (§20.9).
  function demandOf(state, id, good) {
    var nd = nodeData(id);
    var base = (nd.market && nd.market.demand && nd.market.demand[good]) || "Normal";
    if (base === "Won't buy") return base;
    // Bug Log B3: a node never visited has no season yet; read its gluts as
    // none instead of creating it (the Developer menu's content check prices
    // Norfolk's goods before any visit).
    var ns = state.nodes[id];
    var sold = ns ? (season(state, id).sold[good] || 0) : 0;
    var steps = E().DEMAND_STEPS;
    var i = steps.indexOf(base) - Math.floor(sold / (E().GLUT_UNITS + 1));
    return steps[Math.max(0, i)];
  }

  // What a merchant here pays for one unit (§20.9): base × demand ×
  // goods-and-services × drift. World-state modifiers aren't built yet.
  function salePrice(state, id, good) {
    var info = PC.data.goods[good];
    if (!info) return 0;
    var d = demandOf(state, id, good);
    if (d === "Won't buy") return 0;
    return money(info.base * E().DEMAND[d] * tierOf(state, id).goods * drift(state, id, good));
  }

  // What the provisioner charges for one unit: produced goods at ×0.6 of
  // base, others at the node's sale price ×1.2 (§29.4).
  function shopPrice(state, id, good, npc) {
    var nd = nodeData(id);
    var info = PC.data.goods[good];
    var raw = nd.market.produces && nd.market.produces[good] ? info.base * E().PRODUCED_PRICE : salePrice(state, id, good) * E().SHOP_MARKUP;
    return money(raw * purchaseMult(state, id, npc, "merchant") * (1 - haggleShift(state, npc)));
  }

  // ---- Haggle (§11.4, changed by §41.13) ----------------------------------
  // One optional roll per merchant per season, before the first trade there:
  // clean 10% in your favor, partial 5%, setback 10% against you. It works at
  // fences too, and stacks with Standing and a friend's Service Level.
  var HAGGLE = { clean: 0.10, partial: 0.05, setback: -0.10 };
  var HAGGLE_DR = 2; // DEFAULT: §11.4 sets no DR for the Haggle roll

  function haggleShift(state, npc) {
    if (!npc || !state.nodes || !state.location) return 0;
    var h = (season(state).haggle || {})[npc];
    return h ? HAGGLE[h] : 0;
  }
  function dealt(state, npc) { var s = season(state); return !!((s.dealt || {})[npc] || (s.traded || {})[npc]); }
  function markDealt(state, npc) { var s = season(state); (s.dealt = s.dealt || {})[npc] = true; }

  function haggleCheck(state, npc) {
    var s = season(state);
    if ((s.haggle || {})[npc]) return { ok: false, done: true, why: "Haggled this season" };
    if (dealt(state, npc)) return { ok: false, why: "Only before your first trade this season" };
    if (PC.npcs.serviceLevel(state, npc) == null) return { ok: false, why: "He won't deal with you" };
    return { ok: true };
  }
  function haggleRoll(state, npc) { return { type: "Haggle", dr: HAGGLE_DR }; }
  function haggleConditions(state, npc) { return npc === (nodeData(here(state)).fence || {}).npc ? ["Harbor", "Underworld"] : ["Harbor", "Merchant"]; }

  function haggle(state, npc) {
    var c = haggleCheck(state, npc);
    if (!c.ok) throw new Error(c.why);
    var key = [state.world.seed, PC.state.stamp(state), "haggle", npc].join("|");
    var r = PC.checks.resolve(state, haggleRoll(state, npc), key, { conditions: haggleConditions(state, npc) });
    var s = season(state);
    (s.haggle = s.haggle || {})[npc] = r.outcome;
    PC.state.addLog(state, "Haggled with " + PC.npcs.get(state, npc).full + ": " + r.outcome + ".");
    return { outcome: r.outcome, shift: HAGGLE[r.outcome], dice: r.dice, edge: r.assessment.edge };
  }

  // ---- Prices, Service Level and Standing ---------------------------------

  function standingBand(state, faction) {
    var v = state.meters.standing[faction] || 0;
    var bands = E().STANDING_BANDS;
    for (var i = 0; i < bands.length; i++) if (v >= bands[i].min) return bands[i];
    return bands[bands.length - 1];
  }

  // Purchase multiplier: the NPC's Service Level (§15.6) and Wary or
  // Hostile Standing with the node's faction (+10%, §29.3).
  function purchaseMult(state, id, npc, kind) {
    var m = 1;
    if (npc) {
      var sl = PC.npcs.serviceLevel(state, npc);
      var step = kind === "craftsman" ? E().CRAFTSMAN_STEP : E().MERCHANT_BUY_STEP;
      if (sl != null) m *= 1 - step * sl;
    }
    var b = standingBand(state, nodeData(id).faction).name;
    if (b === "Wary" || b === "Hostile") m *= 1 + E().WARY_STANDING_SURCHARGE;
    return m;
  }

  // Standing sale bonus on clean sales to a faction's merchants (§28.1).
  function standingSaleBonus(state, id) {
    var b = standingBand(state, nodeData(id).faction).name;
    return { Favored: 0.05, Trusted: 0.10, Honored: 0.15 }[b] || 0;
  }

  // ---- The NPCs who serve here -------------------------------------------

  function slotNpc(id, key) {
    var s = (nodeData(id).slots || []).filter(function (x) { return x.key === key; })[0];
    return s ? s.id : null;
  }

  // A greeting by rung, or the refusal (Enemy and Rival refuse, §15.6).
  // A person met for the first time on this visit says their first-meeting
  // line instead (Christoph at the Dockyard, Part 4 §9).
  function greeting(state, id, who, linesKey) {
    var L = nodeData(id).lines[linesKey];
    var sl = PC.npcs.serviceLevel(state, who);
    if (sl == null) return { refuse: true, line: L.refuse };
    if (L.first && state.location && state.location.firstMeet === who && linesKey !== "keeper") return { refuse: false, line: L.first, first: true };
    return { refuse: false, line: L.greet[String(sl)] || L.greet["0"] };
  }

  // Merchants, fences and craftsmen (Playtest Pins 0.10, 3-30; §15.6,
  // §20.10): one tick for a season with a deal (a fence), 500+ gold traded
  // (a merchant) or a commission (a craftsman), however many lines that
  // season; 4 / 8 / 15 ticks to the next rung, counted from the current
  // rung (D2). Below Neutral, 4 a rung (a default).
  function seasonalRole(state, who) {
    var r = (PC.npcs.get(state, who) || {}).role || "";
    return r === "Merchant" || r === "Craftsman" || /Fence/.test(r);
  }
  function ticksToNext(rung) { var T = E().LADDER_TICKS; return rung >= 3 ? null : rung <= 0 ? T[0] : T[rung]; }
  function seasonalTick(state, who) {
    var d = (state.npcs[who] = state.npcs[who] || {});
    var st = PC.state.stamp(state);
    if (d.tickStamp === st) return false;
    d.tickStamp = st;
    var rung = PC.npcs.rung(state, who), need = ticksToNext(rung);
    if (need == null) return false;
    d.rungTicks = (d.rungTicks || 0) + 1;
    if (d.rungTicks >= need) { d.rungTicks = 0; d.movedStamp = st; PC.npcs.moveRung(state, who, 1); return true; }
    return false;
  }

  // Passive ladder moves (§15.6): +1 rung every 3 visits (or commissions),
  // at most one passive rung a season. Merchants, fences and craftsmen
  // tick once a season instead (3-30, above).
  function ladderTick(state, who, kind) {
    if (seasonalRole(state, who)) return seasonalTick(state, who);
    var d = (state.npcs[who] = state.npcs[who] || {});
    var st = PC.state.stamp(state);
    if (kind === "visit") {
      if (d.visitStamp === st) return false;
      d.visitStamp = st;
    }
    d.ticks = (d.ticks || 0) + 1;
    if (d.ticks % 3 === 0 && d.movedStamp !== st && PC.npcs.rung(state, who) < 3) {
      d.movedStamp = st;
      PC.npcs.moveRung(state, who, 1);
      return true;
    }
    return false;
  }

  // ---- Locations and first-visit locks (§17.2) ----------------------------

  var F = {
    opening: "ocr_opening_done",
    tavernDone: "ocr_first_tavern_done",
    tavernAction: "ocr_first_tavern_action",
    underworld: "ocr_underworld_done",
    dyingWish: "ocr_dpw_done",
    docks: "ocr_rr_done",
  };

  function flag(state, f) { return state.flags[f] === true; }

  // The node's places in menu order. Ocracoke's first-visit locks are its
  // own (§17.2); a place with a locked line shows as a locked row (the
  // Admiralty House in Milestone 7); a split Winter closes the town (§26.9).
  function places(state) {
    trackTown(state);
    if (PC.ocrAfter) PC.ocrAfter.sync(state);
    var id = here(state), nd = nodeData(id);
    var ocr = id === "ocracoke";
    var firstVisit = ocr && !flag(state, F.tavernDone);
    var split = PC.world && PC.world.splitWinter(state);
    var list = (nd.placeOrder || ["tavern", "docks", "merchant", "graveyard", "ship"]).map(function (p) {
      var loc = nd.locations[p];
      var out = { id: p, name: loc.name, locked: false, why: null };
      if (loc.locked) { out.locked = true; out.why = loc.locked; }
      else if (split && p !== "ship") { out.locked = true; out.why = "The split takes the whole Winter"; }
      else if (firstVisit && p !== "tavern" && p !== "ship") { out.locked = true; out.why = "Come back after your first visit to the Tavern"; }
      else if (ocr && p === "graveyard" && !flag(state, F.dyingWish) && !flag(state, "dpw_retry")) { out.locked = true; out.hidden = true; out.why = "Come back after A Dying Pirate's Wish"; }
      // Ocracoke after the battle (M10 PR 7): ruined for the rest of Hurricane,
      // or the foundered stand-in under the Admiralty (only a cutter and leaving).
      else if (ocr && PC.ocrAfter && PC.ocrAfter.placeLock(state, p)) { out.locked = true; out.why = PC.ocrAfter.placeLock(state, p); }
      // Ollie, tied to a tree on Key's side of the Battle of Ocracoke, closes it for good (N3).
      else if (ocr && p === "graveyard" && flag(state, "ollie_vengeful")) { out.locked = true; out.hidden = true; out.why = "Ollie won't take you diving again"; }
      // The setpiece's icon on the Tavern (§39.2, M10 PR 5).
      if (p === "tavern" && ocr && PC.setpiece && PC.setpiece.pending(state)) out.setpiece = PC.setpiece.pending(state);
      // Key's side waits at the Admiralty House, greyed out otherwise that season (M10 PR 6).
      // Shut to a captain at Enemy Standing with Avalon (2-26).
      if (p === "admiralty" && !out.locked && standingBand(state, "avalon").name === "Enemy") { out.locked = true; out.why = "The marines at the door won't let you in (Avalon Standing: Enemy)"; }
      if (p === "admiralty" && PC.setpiece && !out.locked) {
        var spl = PC.setpiece.placeLock(state, state.location.node, p);
        if (spl) { out.locked = true; out.why = spl; } else if (PC.setpiece.pending(state)) out.setpiece = PC.setpiece.pending(state);
      }
      return out;
    });
    // The stash (§20.8, S6-S7; M10 PR 1): at its node, or at any port while
    // there's none yet (the first burial starts it), just before the Ship.
    if (PC.stash && PC.stash.workable(state, id)) {
      var SL = PC.data.stash.location, has = PC.stash.isHere(state, id);
      var st = { id: "stash", name: SL.name, locked: false, why: null, pres: { heading: SL.heading, brief: has ? SL.brief : SL.briefNew, banner: "your stash" } };
      if (split) { st.locked = true; st.why = "The split takes the whole Winter (bury from the split instead)"; }
      else if (ocr && PC.ocrAfter && PC.ocrAfter.placeLock(state, "stash")) { st.locked = true; st.why = PC.ocrAfter.placeLock(state, "stash"); }
      else if (firstVisit) { st.locked = true; st.why = "Come back after your first visit to the Tavern"; }
      var at = list.map(function (x) { return x.id; }).indexOf("ship");
      list.splice(at < 0 ? list.length : at, 0, st);
    }
    return list;
  }

  // Entering a location. Returns a scene to play first, if one fires.
  function enter(state, place) {
    trackTown(state);
    if (PC.ocrAfter) PC.ocrAfter.sync(state);
    var p = places(state).filter(function (x) { return x.id === place; })[0];
    if (!p) throw new Error("No such place: " + place);
    if (p.locked) throw new Error(p.why);
    state.location.place = place;
    state.location.say = null;
    // The Winter Docks after the defense (Post-Setpiece 2.2): once, in place of the blurb.
    state.location.afterNote = place === "docks" && PC.ocrAfter ? PC.ocrAfter.docksLine(state) : null;
    // Each walk into a place is one visit (one action covers every officer
    // hire on a Tavern visit, §25.7).
    state.location.visit = (state.location.visit || 0) + 1;
    // Its description shows on the first visit only; a Winter one, the first
    // time each Winter (Menu Design Rulings, in town).
    var vs = (state.visits = state.visits || {}), vk = here(state) + "/" + place, loc0 = (nodeData(here(state)).locations || {})[place] || {};
    if (PC.state.seasonName(state) === "Winter" && loc0.winter) vk += "/winter " + state.time.year;
    vs[vk] = (vs[vk] || 0) + 1;
    state.location.firstLook = vs[vk] === 1;
    state.location.apAtEnter = state.ap.left; // port events come due by the AP spent here (§44.3)
    state.location.sales = {}; // this visit's sales by buyer (R6)
    state.location.cuts = {};  // and the issuer's cut on them (Playtest Pins 0.10, 2-28)
    var id = here(state);
    // The persistent Minors count as met once the captain walks into their
    // place; one met just now says a first-meeting line if he has one.
    state.location.firstMeet = null;
    (nodeData(id).slots || []).forEach(function (sl) {
      if (sl.place !== place) return;
      var d = (state.npcs[sl.id] = state.npcs[sl.id] || {});
      if (!d.met) state.location.firstMeet = sl.id;
      d.met = true;
    });
    if (id === "ocracoke" && place === "docks" && !flag(state, F.docks)) return "ocr_rr_1";
    // A node's own first-entry scenes (Norfolk's beat 2, PR 5).
    // A list: the first that can play (Horace's beat, then its re-entry).
    var fe = [].concat((nodeData(id).firstEntry || {})[place] || []);
    for (var i = 0; i < fe.length; i++) if (!state.seen[fe[i]] && PC.scenes.canEnter(state, fe[i]).ok) return fe[i];
    return null;
  }

  // Leaving a location. On the first Tavern visit, Welcome to the
  // Underworld fires on leaving if nothing was done, then A Dying
  // Pirate's Wish (§17.2).
  function leave(state) {
    var place = state.location.place;
    state.location.place = null;
    state.location.say = null;
    state.location.firstMeet = null;
    var queue = [];
    if (here(state) === "ocracoke" && place === "tavern" && !flag(state, F.tavernDone)) {
      state.flags[F.tavernDone] = true;
      // Bug Log B4: an old, already-played entry left in the queue used to
      // count as "something queued", so Bobby never came. Queue him unless
      // he's already waiting.
      if (!flag(state, F.underworld) && !uwWaiting(state)) queue.push("ocr_uw_1");
      if (!flag(state, F.dyingWish)) queue.push("ocr_dpw_1");
    }
    state.location.queue = (state.location.queue || []).concat(queue);
    var spent = Math.max(0, (state.location.apAtEnter != null ? state.location.apAtEnter : state.ap.left) - state.ap.left);
    state.location.apAtEnter = null;
    // An officer's port event fires as the captain leaves the place (§44.3);
    // the queued scenes wait until it's done.
    if (spent && PC.voyageEvents && !(state.location.queue || []).length && PC.voyageEvents.portLeave(state, place, spent)) return null;
    return nextQueued(state);
  }

  function nextQueued(state) {
    var q = state.location.queue || [];
    while (q.length) {
      var s = q.shift();
      if (!state.seen[s]) return s;
    }
    return null;
  }

  // The first Tavern action triggers Welcome to the Underworld right after
  // it resolves (§17.2). Any action counts, whatever its AP cost: a question
  // to the keeper, the rumors, a game, lodging (Bug Log B4).
  function uwWaiting(state) {
    return (state.location.queue || []).some(function (q) { return q === "ocr_uw_1" && !state.seen[q]; });
  }
  function tavernActionDone(state) {
    if (here(state) !== "ocracoke" || !state.location || state.location.place !== "tavern") return;
    if (flag(state, F.tavernDone) || flag(state, F.tavernAction)) return;
    state.flags[F.tavernAction] = true;
    // Drop entries already played, so a Continue only shows for Bobby.
    state.location.queue = (state.location.queue || []).filter(function (q) { return !state.seen[q]; });
    if (!flag(state, F.underworld) && !uwWaiting(state)) state.location.queue.push("ocr_uw_1");
  }

  // A season with an action spent at the Tavern is a visit for the keeper's
  // ladder (§30.4): lodging, officer recruitment, Gather Intelligence.
  function tavernVisit(state) {
    return ladderTick(state, slotNpc(here(state), "keeper"), "visit");
  }

  // The one-armed pirate sits in the Tavern for Variants A and C until his
  // lead is heard (§17.2).
  function oneArmedHere(state) {
    var loss = state.captain.loss;
    return (loss === "A" || loss === "C") && !flag(state, "lead_trident_heard");
  }

  // Officer recruitment and Gather Intelligence open after the first visit.
  function firstTavernDone(state) {
    var f = nodeData(here(state)).firstTavernFlag;
    if (f === undefined) f = F.tavernDone; // Ocracoke's
    return !f || flag(state, f);
  }

  function tavernServiceCheck(state, ap) {
    if (!firstTavernDone(state)) return { ok: false, why: "Not on your first visit" };
    if (ap && state.ap.left < ap) return { ok: false, why: "Not enough time this season" };
    return { ok: true };
  }

  // ---- The tavern keeper -----------------------------------------------------

  // ---- The keeper's questions (§38.11, §41.5) -----------------------------
  // Information only: no action, no Tavern action for §17.2's first-visit
  // trigger. Each can be asked once; answered ones fade (§41.1).
  function keeperQuestions(state) {
    var L = nodeData(here(state)).lines.keeper;
    var asked = (state.flags.keeperAsked = state.flags.keeperAsked || {});
    // Asked this visit: it fades. Asked on an earlier visit: it is gone (the
    // author's phone notes). asked[id] holds the visit it was asked on.
    var visit = state.location ? state.location.visit : null;
    var out = (L.questions || []).filter(function (q) { return (!q.after || asked[q.after]) && (!asked[q.id] || asked[q.id] === visit); })
      .map(function (q) { return { id: q.id, label: q.label, asked: !!asked[q.id] }; });
    // The loss lead (Playtest Pins 0.9, #13): until the variant's Ocracoke
    // lead is heard, the keeper can point the captain to it. Asked again on
    // any later visit.
    var ll = lossLeadQuestion(state);
    if (ll) out.push({ id: "loss_lead", label: PC.text.render(ll.label, state), asked: asked.loss_lead === visit });
    return out;
  }

  // The keeper's pointer to the loss quest's Ocracoke lead (#13): the
  // one-armed pirate for Variants A and C, Bobby Rats for B.
  function lossLeadQuestion(state) {
    var L = nodeData(here(state)).lines.keeper.lossLead;
    var loss = state.captain.loss;
    if (!L || !loss || !L[loss]) return null;
    var q = state.quests && state.quests.what_was_lost;
    if (q && q.status === "done") return null;
    var lead = loss === "B" ? "bald_man" : "trident";
    if (PC.quests.hasLead(state, "what_was_lost", lead) || (lead === "trident" && flag(state, "lead_trident_heard"))) return null;
    // Once the one-armed pirate has been talked to, the keeper's pointer to
    // him goes (Playtest Pins 0.10, 2-4).
    if (lead === "trident" && state.seen && state.seen.ocr_oap) return null;
    return { label: (L.labels && L.labels[loss]) || L.label, line: L[loss], then: loss === "B" && !flag(state, F.underworld) && !(L.leadEffects && L.leadEffects.B) ? "ocr_uw_1" : null };
  }

  function askKeeperQuestion(state, qid) {
    var id = here(state), who = slotNpc(id, "keeper");
    var q = (nodeData(id).lines.keeper.questions || []).filter(function (x) { return x.id === qid; })[0];
    if (!q && qid === "loss_lead") { var ll = lossLeadQuestion(state); if (ll) q = { id: qid, label: PC.text.render(ll.label, state), line: ll.line, then: ll.then }; }
    if (!q) throw new Error("He has nothing to say about that.");
    if (greeting(state, id, who, "keeper").refuse) return { refuse: true, line: nodeData(id).lines.keeper.refuse };
    state.npcs[who] = state.npcs[who] || {};
    state.npcs[who].met = true;
    (state.flags.keeperAsked = state.flags.keeperAsked || {})[qid] = state.location ? state.location.visit || true : true;
    if (q.meets) (state.npcs[q.meets] = state.npcs[q.meets] || {}).met = true;
    // A lead the keeper gives himself (Admiralty-held Ocracoke's Variant B, M10 PR 7).
    var le = qid === "loss_lead" && nodeData(id).lines.keeper.lossLead.leadEffects;
    if (le && le[state.captain.loss]) le[state.captain.loss].forEach(function (e) { PC.scenes.applyEffect(state, e); });
    tavernActionDone(state); // a question counts as the first Tavern action (Bug Log B4)
    return { label: q.label, line: PC.text.render(q.line.replace(/\{keeper\}/g, PC.npcs.get(state, who).first), state), then: q.then || null };
  }

  function talkToKeeper(state) {
    var id = here(state), who = slotNpc(id, "keeper");
    var L = nodeData(id).lines.keeper;
    var g = greeting(state, id, who, "keeper");
    var first = !state.npcs[who] || !state.npcs[who].met;
    state.npcs[who] = state.npcs[who] || {};
    state.npcs[who].met = true;
    return { refuse: g.refuse, line: g.refuse ? L.refuse : (first ? L.first : g.line) };
  }

  // ---- Shore leave (§24.12) ---------------------------------------------------

  function lodgingCost(state, ap) { return tierOf(state).lodging * state.crew.count * ap; }

  function lodgingCheck(state, ap) {
    if (!firstTavernDone(state)) return { ok: false, why: "Not on your first visit" };
    var who = slotNpc(here(state), "keeper");
    if (PC.npcs.serviceLevel(state, who) == null) return { ok: false, why: "The tavern keeper won't serve you" };
    if (PC.crew.usedThisSeason(state, "lodging")) return { ok: false, why: "Once a season" };
    if (state.ap.left < ap) return { ok: false, why: "Not enough time this season" };
    if (state.money.crew < lodgingCost(state, ap)) return { ok: false, why: "Needs " + lodgingCost(state, ap) + " crew gold" };
    return { ok: true };
  }

  function lodging(state, ap) {
    var c = lodgingCheck(state, ap);
    if (!c.ok) throw new Error(c.why);
    var cost = lodgingCost(state, ap);
    state.money.crew -= cost;
    PC.crew.spendAP(state, ap);
    PC.crew.markUsed(state, "lodging");
    var gain = (ap >= 2 ? 15 : 10) + (nodeData(here(state)).freePort ? 5 : 0);
    PC.crew.addMorale(state, gain);
    var tags = state.captain.tags, h = tags.indexOf("Hangover");
    if (h >= 0) tags.splice(h, 1);
    var who = slotNpc(here(state), "keeper");
    var up = ladderTick(state, who, "visit"); // a season with AP spent at the Tavern
    tavernActionDone(state);
    PC.state.addLog(state, "Shore leave for the crew: " + cost + " crew gold, " + ap + " action" + (ap > 1 ? "s" : "") + ", +" + gain + " morale.");
    var L = nodeData(here(state)).lines.keeper;
    // The Drunkard and Heavy Drinker temptations are not built yet.
    return { cost: cost, morale: gain, line: up ? L.rungUp : L.lodgingBought };
  }

  // ---- The provisioner (§17.2, §20.3, §29.4) --------------------------------

  function provisionsPrice(state) {
    var id = here(state);
    return money(E().PROVISIONS_LOT * tierOf(state).goods * purchaseMult(state, id, slotNpc(id, "provisioner"), "merchant") * (1 - haggleShift(state, slotNpc(id, "provisioner"))));
  }

  function provisionerCap(state) {
    var id = here(state), who = slotNpc(id, "provisioner");
    var sl = PC.npcs.serviceLevel(state, who) || 0;
    return Math.round(nodeData(id).provisionerCap * (1 + E().MERCHANT_CAP_STEP * sl));
  }

  function provisionerCapLeft(state) { return Math.max(0, provisionerCap(state) - season(state).provisionerPaid); }

  function noteTrade(state, who, gold, lines) {
    var s = season(state);
    markDealt(state, who);
    s.traded[who] = (s.traded[who] || 0) + gold;
    var up = false;
    if (s.traded[who] >= E().MERCHANT_VISIT_GOLD && s.traded[who] - gold < E().MERCHANT_VISIT_GOLD) up = ladderTick(state, who, "visit");
    return up ? lines.rungUp : null;
  }

  function buyProvisions(state, n, fixed) {
    n = Math.floor(n);
    if (n <= 0) throw new Error("Buy at least one lot.");
    var id = here(state), who = slotNpc(id, "provisioner");
    var L = nodeData(id).lines.provisioner;
    if (PC.npcs.serviceLevel(state, who) == null) return { line: L.refuse };
    if (n > PC.crew.slotsFree(state)) throw new Error("Not enough room in the hold.");
    var cost = Math.round((fixed != null ? fixed : provisionsPrice(state)) * n);
    if (state.money.crew < cost) return { line: L.broke, failed: true };
    state.money.crew -= cost;
    state.provisions += n;
    PC.state.addLog(state, "Bought " + n + " provisions lot" + (n > 1 ? "s" : "") + " for " + cost + " crew gold.");
    return { cost: cost, line: noteTrade(state, who, cost, L) || L.provisions };
  }



  function buyGood(state, good, n, fixed) {
    n = Math.floor(n);
    if (n <= 0) throw new Error("Buy at least one.");
    var id = here(state), who = slotNpc(id, "provisioner");
    var L = nodeData(id).lines.provisioner;
    if (PC.npcs.serviceLevel(state, who) == null) return { line: L.refuse };
    var s = season(state);
    if ((s.stock[good] || 0) < n) throw new Error("He doesn't have that many.");
    if (n > PC.crew.slotsFree(state)) throw new Error("Not enough room in the hold.");
    var cost = Math.round((fixed != null ? fixed : shopPrice(state, id, good, who)) * n);
    if (state.money.crew < cost) return { line: L.broke, failed: true };
    state.money.crew -= cost;
    s.stock[good] -= n;
    PC.crew.addGood(state, good, n, false);
    PC.state.addLog(state, "Bought " + n + " " + good + " for " + cost + " crew gold.");
    var prod = nodeData(id).market.produces && nodeData(id).market.produces[good];
    return { cost: cost, line: noteTrade(state, who, cost, L) || (prod && L.tobacco && good === "Tobacco" ? L.tobacco : L.goods) };
  }

  // What a buyer pays for one unit. "provisioner": clean only, with the
  // Service Level and Standing sale bonuses. "fence": dirty only, 55% of
  // the merchant price plus 5% a Service Level (§20.3, §15.6).
  function unitPrice(state, buyer, what) {
    var id = here(state);
    var base = what === "treasure" ? E().TREASURE_UNIT * tierOf(state).treasure : salePrice(state, id, what);
    if (buyer === "fence") {
      var f = nodeData(id).fence;
      var sl = PC.npcs.serviceLevel(state, f.npc) || 0;
      return money(base * (E().FENCE_RATE + E().FENCE_SL_STEP * sl) * (1 + haggleShift(state, f.npc)));
    }
    var who = slotNpc(id, "provisioner");
    var psl = PC.npcs.serviceLevel(state, who) || 0;
    return money(base * (1 + E().MERCHANT_SELL_STEP * psl + standingSaleBonus(state, id)) * (1 + haggleShift(state, who)));
  }

  function fenceOpen(state) {
    var f = nodeData(here(state)).fence;
    // An exposed fence is shut for a season or two (§30.12, PR 6).
    if (f && PC.prison && PC.prison.fenceShut(state, f.npc)) return false;
    return !!(f && flag(state, f.opensWith));
  }

  function fenceCapLeft(state) { return Math.max(0, nodeData(here(state)).fence.cap - season(state).fencePaid); }

  // Sell to the provisioner or the fence. Sells as many whole units as the
  // buyer's cap allows. Proceeds go to crew gold.
  function sell(state, buyer, what, n, fixed) {
    n = Math.floor(n);
    var id = here(state), nd = nodeData(id);
    var dirty = buyer === "fence";
    var L = dirty ? nd.lines.fence : nd.lines.provisioner;
    var who = dirty ? nd.fence.npc : slotNpc(id, "provisioner");
    if (dirty && !fenceOpen(state)) throw new Error("There's no fence here yet.");
    if (PC.npcs.serviceLevel(state, who) == null) return { line: L.refuse, units: 0, gold: 0 };
    var k = dirty ? "dirty" : "clean";
    var have = what === "treasure" ? state.cargo.treasure[k] : ((state.cargo.goods[what] || {})[k] || 0);
    if (n <= 0 || have < n) throw new Error("You don't have that many.");
    var each = fixed != null ? fixed : unitPrice(state, buyer, what);
    if (each <= 0) return { line: L.goodsSold ? "\"I've no use for that.\"" : L.nothing, units: 0, gold: 0 };
    var s = season(state);
    var capLeft = dirty ? fenceCapLeft(state) : provisionerCapLeft(state);
    var units = Math.min(n, Math.floor(capLeft / each));
    if (units <= 0) return { line: L.capReached, units: 0, gold: 0 };
    var gold = Math.round(each * units);
    if (what === "treasure") state.cargo.treasure[k] -= units;
    else { PC.crew.removeGood(state, what, units, dirty); s.sold[what] = (s.sold[what] || 0) + units; }
    // The issuer's cut comes off every clean sale at the till (§29.12).
    var ct = dirty ? { cut: 0, net: gold } : takeCut(state, buyer, gold);
    state.money.crew += ct.net;
    markDealt(state, who);
    noteSale(state, buyer, gold);
    if (dirty) s.fencePaid += gold; else s.provisionerPaid += gold;
    if (dirty) state.flags["fenceUsed_" + nd.fence.npc] = true; // a secret from now on (§30.12)
    // Selling here slowly raises prosperity (§20.2; fence sales count, assumption).
    s.soldGold += gold;
    var gain = Math.min(E().PROSPERITY_SEASON_CAP, Math.floor(s.soldGold / E().PROSPERITY_PER_SOLD)) - s.prosperityGained;
    if (gain > 0) { s.prosperityGained += gain; state.nodes[id].prosperity = clamp(state.nodes[id].prosperity + gain, 0, 100); }
    var label = what === "treasure" ? (dirty ? "dirty " : "") + "treasure" : (dirty ? "dirty " : "") + what;
    PC.state.addLog(state, "Sold " + units + " " + label + " to " + PC.npcs.get(state, who).full + " for " + gold + " gold" + (ct.cut ? " (" + ct.cut + " to " + ct.who + "'s cut)" : "") + ".");
    var line;
    if (dirty) {
      ladderTick(state, who, "deal") && (line = L.rungUp);
      line = line || (units < n ? L.capReached : (gold >= 0.6 * nd.fence.cap ? L.bigHaul : L.sold));
      var fr = PC.rumors ? PC.rumors.fenceDealRumor(state, who) : null; // a chance on each deal (§30.4)
      if (fr) return { units: units, gold: gold, line: line, partial: units < n, rumor: fr };
    } else {
      line = noteTrade(state, who, gold, L) || (units < n ? L.capReached : (what === "treasure" ? L.treasureSold : L.goodsSold));
    }
    return { units: units, gold: gold, line: line, partial: units < n };
  }

  // The issuer's cut on a clean sale (§29.12), noted for the buyer's card.
  function takeCut(state, buyer, gold) {
    var c = PC.letters ? PC.letters.cut(state, gold) : { cut: 0, net: gold };
    if (c.cut) { var cs = (state.location.cuts = state.location.cuts || {}); cs[buyer] = (cs[buyer] || 0) + c.cut; }
    return c;
  }
  function visitCut(state, buyer) { return ((state.location.cuts || {})[buyer]) || 0; }

  // This visit's sales to a buyer, for the running total on his card (R6).
  function noteSale(state, buyer, gold) {
    var s = (state.location.sales = state.location.sales || {});
    s[buyer] = (s[buyer] || 0) + gold;
  }
  function visitSales(state, buyer) { return ((state.location.sales || {})[buyer]) || 0; }

  // Provisions sell back to the provisioner at half his price, out of his
  // season's buying cap (ruled November 18, R7).
  function provisionsSellPrice(state) { return money(provisionsPrice(state) * E().PROVISIONS_SELL_SHARE); }

  function sellProvisions(state, n, fixed) {
    n = Math.floor(n);
    var id = here(state), who = slotNpc(id, "provisioner"), L = nodeData(id).lines.provisioner;
    if (PC.npcs.serviceLevel(state, who) == null) return { line: L.refuse, units: 0, gold: 0 };
    if (n <= 0 || state.provisions < n) throw new Error("You don't have that many.");
    var each = fixed != null ? fixed : provisionsSellPrice(state);
    var units = Math.min(n, each > 0 ? Math.floor(provisionerCapLeft(state) / each + 1e-9) : 0);
    if (units <= 0) return { line: L.capReached, units: 0, gold: 0 };
    var gold = Math.round(each * units);
    state.provisions -= units;
    state.money.crew += takeCut(state, "provisioner", gold).net;
    season(state).provisionerPaid += gold;
    noteSale(state, "provisioner", gold);
    PC.state.addLog(state, "Sold " + units + " provisions lot" + (units > 1 ? "s" : "") + " for " + gold + " crew gold.");
    return { units: units, gold: gold, line: noteTrade(state, who, gold, L) || (units < n ? L.capReached : L.goodsSold), partial: units < n };
  }



  // ---- Baskets (build 0.14, PR 9; Menu Design Rulings 3c, 3d) ----------------
  // One list, one total, one button. A basket is { what: how many }, where
  // what is a good's name, "treasure" or "provisions". Every price is the one
  // on the button when it's pressed: a merchant who warms to him halfway
  // through the list charges the new price from the next deal on.

  // What this buyer would take of a basket, the dearest first, until the
  // coffers run dry; what it comes to; and what the issuer's cut leaves.
  function sellPlan(state, buyer, basket) {
    var k = buyer === "fence" ? "dirty" : "clean";
    var left = buyer === "fence" ? fenceCapLeft(state) : provisionerCapLeft(state);
    var out = { rows: [], units: 0, gold: 0, cut: 0, net: 0, left: left };
    sellable(state, buyer).map(function (w) { return { what: w.what, have: w.have, each: w.what === "provisions" ? provisionsSellPrice(state) : unitPrice(state, buyer, w.what) }; })
      .sort(function (a, b) { return b.each - a.each; })
      .forEach(function (r) {
        var n = Math.min(Math.max(0, Math.floor(basket[r.what] || 0)), r.have);
        n = r.each > 0 ? Math.min(n, Math.floor(out.left / r.each + 1e-9)) : 0;
        if (!n) return;
        var g = Math.round(r.each * n), c = k === "clean" && PC.letters ? PC.letters.cut(state, g).cut : 0;
        out.rows.push({ what: r.what, n: n, each: r.each, gold: g });
        out.units += n; out.gold += g; out.cut += c; out.net += g - c; out.left -= g;
      });
    return out;
  }
  // Everything aboard this buyer deals in. Provisions come first; the fence doesn't want them.
  function sellable(state, buyer) {
    var k = buyer === "fence" ? "dirty" : "clean", rows = [];
    if (buyer !== "fence" && state.provisions > 0) rows.push({ what: "provisions", have: state.provisions });
    if (state.cargo.treasure[k]) rows.push({ what: "treasure", have: state.cargo.treasure[k] });
    Object.keys(state.cargo.goods).forEach(function (g) { var n = (state.cargo.goods[g] || {})[k]; if (n) rows.push({ what: g, have: n }); });
    return rows;
  }
  // The basket selling opens with: everything they'll take but the crew's food.
  function sellEverything(state, buyer) {
    var b = {};
    sellable(state, buyer).forEach(function (r) { if (r.what !== "provisions") b[r.what] = r.have; });
    var out = {};
    sellPlan(state, buyer, b).rows.forEach(function (r) { out[r.what] = r.n; });
    return out;
  }
  function sellBasket(state, buyer, basket) {
    var who = buyer === "fence" ? (nodeData(here(state)).fence || {}).npc : slotNpc(here(state), "provisioner");
    var L = buyer === "fence" ? nodeData(here(state)).lines.fence : nodeData(here(state)).lines.provisioner;
    if (buyer === "fence" && !fenceOpen(state)) throw new Error("There's no fence here yet.");
    if (PC.npcs.serviceLevel(state, who) == null) return { line: L.refuse, units: 0, gold: 0, net: 0 };
    var plan = sellPlan(state, buyer, basket);
    var best = null, up = null, rumor = null, short = false;
    Object.keys(basket).forEach(function (w) { var r = plan.rows.filter(function (x) { return x.what === w; })[0]; if (basket[w] > (r ? r.n : 0)) short = true; });
    plan.rows.forEach(function (r) {
      var x = r.what === "provisions" ? sellProvisions(state, r.n, r.each) : sell(state, buyer, r.what, r.n, r.each);
      if (x.line === L.rungUp) up = x.line;
      if (!best || r.gold > best.gold) best = { gold: r.gold, line: x.line };
      if (x.rumor) rumor = x.rumor;
    });
    return { units: plan.units, gold: plan.gold, cut: plan.cut, net: plan.net, rows: plan.rows, line: up || (short ? L.capReached : best && best.line), rumor: rumor, partial: short };
  }

  // What a basket of purchases costs and fills. ok says whether it can go through.
  function buyPlan(state, basket) {
    var id = here(state), who = slotNpc(id, "provisioner"), out = { rows: [], units: 0, gold: 0 };
    ["provisions"].concat(Object.keys(season(state).stock)).forEach(function (w) {
      var n = Math.max(0, Math.floor(basket[w] || 0));
      if (!n) return;
      var each = w === "provisions" ? provisionsPrice(state) : shopPrice(state, id, w, who);
      out.rows.push({ what: w, n: n, each: each, gold: Math.round(each * n) });
      out.units += n; out.gold += Math.round(each * n);
    });
    out.fits = out.units <= PC.crew.slotsFree(state);
    out.stocked = out.rows.every(function (r) { return r.what === "provisions" || r.n <= (season(state).stock[r.what] || 0); });
    out.pays = out.gold <= state.money.crew;
    return out;
  }
  function buyBasket(state, basket) {
    var L = nodeData(here(state)).lines.provisioner, plan = buyPlan(state, basket);
    if (PC.npcs.serviceLevel(state, slotNpc(here(state), "provisioner")) == null) return { line: L.refuse };
    if (!plan.units) throw new Error("Choose something to buy.");
    if (!plan.stocked) throw new Error("There isn't that much for sale.");
    if (!plan.fits) throw new Error("Not enough room in the hold.");
    if (!plan.pays) return { line: L.broke, failed: true };
    var best = null, up = null;
    plan.rows.forEach(function (r) {
      var x = r.what === "provisions" ? buyProvisions(state, r.n, r.each) : buyGood(state, r.what, r.n, r.each);
      if (x.line === L.rungUp) up = x.line;
      if (!best || r.gold > best.gold) best = { gold: r.gold, line: x.line };
    });
    return { cost: plan.gold, units: plan.units, rows: plan.rows, line: up || best.line };
  }

  // Sell all they'll take (R6), for the simulators. Provisions are left alone.
  function sellAll(state, buyer) { return sellBasket(state, buyer, sellEverything(state, buyer)); }


  function craftMult(state) {
    var id = here(state);
    return tierOf(state).goods * purchaseMult(state, id, slotNpc(id, "shipwright"), "craftsman");
  }

  // The ship at the yard: the flagship, or any other of his by id (Playtest Pins 0.15, 2-19).
  function atYard(state, fid) {
    if (!fid || fid === "flagship") return state.ship;
    var f = (state.fleet || []).filter(function (x) { return x.id === fid && !x.out && !x.ally; })[0];
    if (!f) throw new Error("No such ship.");
    return f;
  }
  function repairPerHp(state, fid) { return money(E().REPAIR_PER_HP * E().SIZE_REPAIR[atYard(state, fid).size || 1] * craftMult(state)); }
  function repairCost(state, hp, fid) { return Math.round(repairPerHp(state, fid) * hp); }
  function repairTakesAP(state, hp, fid) { return hp >= E().BIG_REPAIR_SHARE * atYard(state, fid).hullMax; }

  function shipwrightGreeting(state) { var id = here(state); return greeting(state, id, slotNpc(id, "shipwright"), "shipwright"); }

  function repair(state, hp, fid) {
    var id = here(state), L = nodeData(id).lines.shipwright;
    var sh = atYard(state, fid), other = sh !== state.ship;
    hp = Math.min(Math.floor(hp), sh.hullMax - sh.hull);
    if (shipwrightGreeting(state).refuse) return { line: L.refuse };
    if (hp <= 0) return { line: L.nothingToFix };
    var cost = repairCost(state, hp, fid);
    // The Apprentices' free repair (records §10): one repair on the house.
    var free = !other && id === "norfolk" && state.flags.nor_free_repair;
    if (free) cost = 0;
    var ap = repairTakesAP(state, hp, fid) ? 1 : 0;
    if (state.ap.left < ap) throw new Error("A big repair takes an action, and you have none left.");
    if (state.money.crew < cost) return { line: L.broke, failed: true };
    state.money.crew -= cost;
    if (ap) PC.crew.spendAP(state, ap);
    sh.hull += hp;
    var fixed = false;
    if (sh.rigging === "frayed") { sh.rigging = "sound"; sh.speed = sh.speedMax; fixed = true; } // §21.7
    var up = ladderTick(state, slotNpc(id, "shipwright"), "commission");
    PC.state.addLog(state, "Repaired " + hp + " hull" + (other ? " on the " + (sh.name || sh.cls) : "") + " for " + cost + " crew gold" + (ap ? " and an action" : "") + (fixed ? "; the frayed rigging is fixed too" : "") + ".");
    if (free) state.flags.nor_free_repair = false;
    return { cost: cost, ap: ap, fixedRigging: fixed, line: free ? L.freeRepair : ap ? L.bigRepair : L.repair, rungUp: up, free: free };
  }

  var TRACKS = { hull: "Hull", rigging: "Rigging", guns: "Gunnery" };

  function upgradeInfo(state, track) {
    var id = here(state), nd = nodeData(id);
    var cur = state.ship.upgrades[track];
    var next = cur + 1;
    var cap = nd.yardMax;
    var out = { track: track, name: TRACKS[track], level: cur, next: next };
    if (next > 5) { out.locked = "At the top level"; return out; }
    if (next > cap) { out.locked = "This yard tops out at level " + cap; out.atCap = true; return out; }
    // Norfolk's level 4 needs Avalon 20+ (§17.4.1).
    var gate = nd.yardGate;
    if (gate && next >= gate.level && (state.meters.standing[gate.faction] || 0) < gate.standing) {
      out.locked = "Level " + gate.level + " needs " + (gate.faction === "avalon" ? "Avalon" : gate.faction) + " Standing " + gate.standing + " or better";
      out.gated = true;
    }
    // Key's regard at Norfolk's level 4 (§17.4.7): never for a captain he
    // distrusts or has sworn against; 15% off at Trusted.
    var kb = gate && next >= gate.level && PC.letters ? PC.letters.band(state, "key") : null;
    if (kb === "Distrusted" || kb === "Sworn enemy") { out.locked = "Not for a captain the Admiral " + (kb === "Distrusted" ? "distrusts" : "has sworn against"); out.gated = true; }
    out.cost = Math.round(E().UPGRADE[next] * E().SIZE_UPGRADE[state.ship.size] * craftMult(state) * (kb === "Trusted" ? 1 - PC.data.letterRules.KEY_TRUSTED_YARD : 1));
    out.effect = track === "hull" ? "Max hull +" + (hullMaxAt(state, next) - state.ship.hullMax)
      : track === "rigging" ? (next === 2 ? "+1 on chases" + (state.ship.rigging === "frayed" ? "; fixes the frayed rigging" : "") : next === 3 ? "+1 Speed" : next === 5 ? "+1 Handling" : (state.ship.rigging === "frayed" ? "Fixes the frayed rigging" : "No change"))
      : (next === 2 ? "Half as many guns lost in battle" : next === 3 || next === 5 ? "+1 Gunnery" : "No change");
    return out;
  }

  function hullMaxAt(state, level) {
    return Math.round(state.ship.baseHull * (1 + E().HULL_PER_LEVEL * (level - 1)));
  }

  function upgrade(state, track) {
    var id = here(state), nd = nodeData(id), L = nd.lines.shipwright;
    if (shipwrightGreeting(state).refuse) return { line: L.refuse };
    var u = upgradeInfo(state, track);
    if (u.locked) return { line: u.atCap ? L.atCap : u.gated && L.gateLocked ? L.gateLocked : u.locked, failed: true };
    if (state.money.crew < u.cost) return { line: L.broke, failed: true };
    state.money.crew -= u.cost;
    var sh = state.ship;
    sh.upgrades[track] = u.next;
    if (track === "hull") {
      var add = hullMaxAt(state, u.next) - sh.hullMax;
      sh.hullMax += add;
      sh.hull += add; // the new planks come sound
    }
    if (track === "rigging") {
      if (sh.rigging === "frayed") { sh.rigging = "sound"; sh.speed = sh.speedMax; } // §21.7
      if (u.next === 3) { sh.speedMax += 1; sh.speed = sh.speedMax; }
    }
    ladderTick(state, slotNpc(id, "shipwright"), "commission");
    PC.state.addLog(state, "Bought " + u.name + " level " + u.next + " for " + u.cost + " crew gold.");
    return { cost: u.cost, line: u.next >= (nd.yardMax || 2) && L.upgradeTop ? L.upgradeTop : L.upgrade };
  }

  // ---- Selling a prize hull (§22.7, Milestone 5 plan) -------------------------
  // The yard pays 15% of hull value (8% for a dirty hull, only at a
  // no-control yard) × the node's sale multiplier, minus the repair cost of
  // her missing HP; her guns go at 30% of a gun's price. Her prize crew
  // come home; any the berths can't take are paid off.
  function hullSalePrice(state, f) {
    var id = here(state), nd = nodeData(id), H = PC.data.hunt;
    var dirty = !!f.dirty;
    if (dirty && nd.control !== "No control") return { ok: false, why: "This yard won't touch a dirty hull", line: (nd.lines.shipwright || {}).dirtyHull };
    var mult = tierOf(state).goods;
    var size = f.size || 1;
    var repair = Math.round(E().REPAIR_PER_HP * E().SIZE_REPAIR[size] * Math.max(0, f.hullMax - f.hull));
    var hull = Math.max(0, Math.round(H.HULL_VALUE[f.cls] * (dirty ? H.HULL_SALE.dirty : H.HULL_SALE.clean) * mult) - repair);
    var guns = Math.round(f.guns * E().GUN * H.LOOSE_GUN_SALE * mult);
    // A clean hull pays the issuer's cut; loose guns don't (§29.12).
    var cut = dirty || !PC.letters ? 0 : PC.letters.cut(state, hull).cut;
    return { ok: true, hull: hull, guns: guns, cut: cut, total: hull - cut + guns, dirty: dirty, repair: repair };
  }

  // What selling her does to the pooled hold (A9): the space she takes
  // away, and what would go over the side if the rest no longer fits.
  function hullSaleHold(state, fid) {
    var f = (state.fleet || []).filter(function (x) { return x.id === fid; })[0];
    if (!f) return null;
    var cap = PC.crew.holdCapacity(state), used = PC.crew.slotsUsed(state), after = cap - (f.cargo || 0);
    var over = Math.max(0, used - after);
    return { capBefore: cap, capAfter: after, used: used, loses: f.cargo || 0, over: over, plan: PC.crew.jettisonPlan(state, over) };
  }

  // What a hull sale will do, for the confirm before it (3-26): run on a
  // copy of the save so the berths are counted without her.
  function hullSalePreview(state, fid) {
    var copy = JSON.parse(JSON.stringify(state));
    var r = sellHull(copy, fid);
    if (!r.gold) return null;
    var cost = r.paid * r.payEach;
    return { home: r.home, across: r.across || [], paid: r.paid, each: r.payEach, cost: cost, sale: r.gold, net: r.gold - cost };
  }

  // A ship leaves the fleet: her captain-officer and her hands come back to
  // the flagship. Hands with no berth are paid off.
  function handsComeHome(state, f) {
    (state.officers || []).forEach(function (o) { if (o.aboard === f.id) o.aboard = "flagship"; });
    PC.officers.restoreQuartermaster(state);
    var home = 0, paid = 0, across = [], each = PC.crew.payOffEach(state);
    var tiers = f.crewTiers || { Green: f.crew };
    E().TIER_ORDER.forEach(function (t) {
      var n = tiers[t] || 0;
      var k = Math.min(n, PC.crew.berths(state));
      if (k) { state.crew.tiers[t] = (state.crew.tiers[t] || 0) + k; state.crew.count += k; home += k; }
      n -= k;
      // The flagship's full: any other ship of his with room takes them (Playtest Pins 0.15, 2-14).
      ourShips(state, "fleet").concat(ourShips(state, "prize")).forEach(function (o) {
        if (o === f || n <= 0) return;
        var c = PC.crew.shipCrew(state, o.id), m = Math.min(n, Math.max(0, (c.max || c.crew) - c.crew - c.wounded));
        if (!m) return;
        c.tiers[t] = (c.tiers[t] || 0) + m; o.crew += m; n -= m;
        var was = across.filter(function (x) { return x.id === o.id; })[0];
        if (was) was.n += m; else across.push({ id: o.id, name: o.name || o.cls, n: m });
      });
      paid += n;
    });
    return { home: home, paid: paid, across: across, each: each, paidOff: paid ? payDue(state, here(state), paid * each) : { crew: 0, purse: 0 } };
  }

  function sellHull(state, fid) {
    var f = (state.fleet || []).filter(function (x) { return x.id === fid; })[0];
    if (!f) throw new Error("No such ship.");
    if (shipwrightGreeting(state).refuse) return { line: nodeData(here(state)).lines.shipwright.refuse };
    var p = hullSalePrice(state, f);
    if (!p.ok) throw new Error(p.why);
    if (p.cut) { var cs = (state.location.cuts = state.location.cuts || {}); cs.yard = (cs.yard || 0) + p.cut; }
    state.money.crew += p.total;
    state.records.hullsSold = (state.records.hullsSold || 0) + 1; // the end screen (R5)
    state.fleet = state.fleet.filter(function (x) { return x !== f; });
    var hands = handsComeHome(state, f), home = hands.home, across = hands.across, paid = hands.paid, each = hands.each, paidOff = hands.paidOff;
    // What no longer fits in the smaller hold goes over the side (A9).
    var thrown = PC.crew.jettisonOverflow(state);
    PC.state.addLog(state, "Sold the " + f.cls + (f.name ? " " + f.name : "") + " to the yard for " + p.total + " crew gold.");
    return { gold: p.total, cut: p.cut, home: home, across: across, paid: paid, payEach: each, paidFromPurse: paidOff.purse, paidInGoods: paidOff.taken || [], jettisoned: thrown, line: nodeData(here(state)).lines.shipwright.hullSold || "PLACEHOLDER: \"I'll have my boys break her down for parts. Pleasure doing business.\"" };
  }

  // ---- Ships short of hands (P-1; the warnings ruled December 26) --------------
  // A prize or fleet ship below her minimum crew can't put to sea. Spare hands
  // are moved to her first (DEFAULT). If that isn't enough:
  //   In port nothing is taken: the town says who's short, the captain can hire,
  //   and only leaving asks him to give her up (sold at the yard if it's open to
  //   him and will take her hull, otherwise left behind). He confirms or goes back.
  //   At sea she has to be let go: a warning says so, and it happens when he
  //   confirms it.
  // Prize ships go before fleet ships, the cheapest first (DEFAULT).

  // The game checks whenever the captain stands in a node, or between ships
  // on a hunt; never in a scene, in a battle or over another popup.
  function prizeCrewMoment(state) {
    if (!state.location || !state.ship || state.jail || state.shipless || state.gameOver || state.ended || state.location.popup) return null;
    var g = state.minigame, scr = (state.current || {}).screen;
    if (scr === "node" && !g) return isOcean(here(state)) ? "sea" : "port";
    if (scr === "minigame" && g && g.kind === "hunt" && !g.script && ["empty", "scout", "batchEnd", "encounterEnd"].indexOf(g.phase) >= 0) return "sea";
    return null;
  }
  // Why the yard here won't buy her, or null if it will.
  function yardWontBuy(state, f) {
    if (!slotNpc(here(state), "shipwright")) return "noYard";
    var docks = places(state).filter(function (p) { return p.id === "docks"; })[0];
    if (!docks || docks.locked) return "closed";
    if (shipwrightGreeting(state).refuse) return "refuses";
    return hullSalePrice(state, f).ok ? null : "dirty";
  }
  // Fill a ship to her minimum from hands the flagship, then the fleet ships, can spare.
  // A prize ship gets all she needs or none.
  // limp: half her minimum is enough, to make a port but not to hunt (ruled December 30).
  function fillFromSpare(state, id) {
    var to = PC.crew.shipCrew(state, id), need = to.min - to.crew, moved = 0;
    var sources = ["flagship"].concat((state.fleet || []).filter(function (f) { return f.kind === "fleet" && !f.out && !f.ally; }).map(function (f) { return f.id; })).filter(function (src) { return src !== id; });
    var spare = sources.reduce(function (n, src) { var c = PC.crew.shipCrew(state, src); return n + Math.max(0, c.crew - c.min); }, 0);
    if (id !== "flagship" && spare < need) return { moved: 0, short: true };
    sources.forEach(function (src) {
      if (need <= 0) return;
      var from = PC.crew.shipCrew(state, src);
      E().TIER_ORDER.forEach(function (t) {
        var k = Math.min(need, from.tiers[t] || 0, Math.max(0, from.crew - from.min));
        if (k <= 0) return;
        from.tiers[t] -= k; to.tiers[t] = (to.tiers[t] || 0) + k; need -= k; moved += k; from.crew -= k;
        if (src === "flagship") state.crew.count -= k; else from.rec.crew -= k;
        if (id === "flagship") state.crew.count += k; else to.rec.crew += k;
      });
    });
    return { moved: moved, short: need > 0 };
  }
  // After the pirates win at Ocracoke with the captain on their side, some of
  // the survivors bring every ship of his back up to her minimum (ruled
  // December 26). Once, the first time he stands in the ruined town: the
  // docks are closed until next season, so there's nobody else to hire.
  // Every ship of the captain's filled to her minimum, for nothing: the
  // volunteers here, and Twopenny's men after the Rearguard (Playtest Pins 0.15, 2-28).
  function topUp(state, tier) {
    var out = { n: 0, chips: [] };
    ["flagship"].concat((state.fleet || []).filter(function (f) { return !f.out && !f.ally; }).map(function (f) { return f.id; })).forEach(function (id) {
      // A cutter gets her usual hands too, though he could sail her alone.
      var c = PC.crew.shipCrew(state, id), n = (id === "flagship" ? state.ship.crewMin || 5 : c.min) - c.crew;
      if (n <= 0) return;
      if (id === "flagship") PC.crew.addHands(state, tier, n);
      else { c.tiers[tier] = (c.tiers[tier] || 0) + n; c.rec.crew += n; }
      out.n += n;
      out.chips.push({ icon: "officer", text: "+" + n + " hand" + (n === 1 ? "" : "s") + ": the " + (c.rec ? c.rec.name || c.rec.cls : state.ship.name), ink: "good" });
    });
    return out;
  }
  function ocracokeVolunteers(state) {
    var A = PC.ocrAfter, rec = state.world && state.world.ocracoke;
    if (!A || here(state) !== "ocracoke" || !rec || rec.why !== "pirate_win" || rec.volunteers || !A.ruined(state)) return null;
    rec.volunteers = true;
    var L = PC.data.volunteers, up = topUp(state, L.tier), chips = up.chips, total = up.n;
    if (!total) return null;
    PC.state.addLog(state, total + " of the pirates left at Ocracoke signed on after the battle.");
    var text = L.text.replace(/^PLACEHOLDER: /, "");
    state.location.popup = { title: L.title, text: text, lines: [text], chips: chips };
    return { volunteers: total, moved: 0, sold: [], abandoned: [], lines: [text], chips: chips };
  }
  function ourShips(state, kind) { return (state.fleet || []).filter(function (f) { return f.kind === kind && !f.out && !f.ally; }); }
  // Move spare hands to whoever's short. Returns { moved, short: [{ id, name, need }] }.
  function fillShips(state, limp) {
    var out = { moved: 0, short: [] };
    ["flagship"].concat(ourShips(state, "fleet").concat(ourShips(state, "prize")).map(function (f) { return f.id; })).forEach(function (id) {
      var c = PC.crew.shipCrew(state, id);
      if (c.crew >= c.min) return;
      var r = fillFromSpare(state, id); out.moved += r.moved;
      if (r.short) { c = PC.crew.shipCrew(state, id); if (limp && c.crew >= PC.crew.half(c.min)) return; out.short.push({ id: id, name: c.rec ? c.rec.name || c.rec.cls : state.ship.name, need: c.min - c.crew }); }
    });
    // need is how many to hire: the hands already to spare count toward it.
    var spare = ["flagship"].concat(ourShips(state, "fleet").map(function (f) { return f.id; })).reduce(function (n, id) { var c = PC.crew.shipCrew(state, id); return n + Math.max(0, c.crew - c.min); }, 0);
    out.short.forEach(function (x) { var k = Math.min(spare, x.need - 1); x.need -= k; spare -= k; });
    return out;
  }
  // Give ships up until the rest can sail. Only ever on the captain's word.
  // limp: he's making for a port, so half a crew will do.
  function giveUpShips(state, limp) {
    var where = isOcean(here(state)) || (state.minigame && state.minigame.kind === "hunt") ? "sea" : "port";
    if (where === "sea") limp = true;
    var out = { sold: [], abandoned: [], moved: 0, lines: [], chips: [] };
    var value = function (f) { return PC.data.hunt.HULL_VALUE[f.cls] || 0; };
    for (;;) {
      var r = fillShips(state, limp), can = ourShips(state, "prize").length ? ourShips(state, "prize") : ourShips(state, "fleet");
      out.moved += r.moved;
      if (!r.short.length || !can.length) return out;
      var f = can.sort(function (a, b) { return value(a) - value(b); })[0];
      // Her wounded come aboard the flagship with the rest.
      if (f.wounded) {
        state.crew.wounded = (state.crew.wounded || 0) + f.wounded;
        state.crew.woundedTiers = state.crew.woundedTiers || {}; state.crew.woundedTiers.Green = (state.crew.woundedTiers.Green || 0) + f.wounded; f.wounded = 0;
      }
      dropPrize(state, f, where, out);
    }
  }
  // What giving up would do, worked out on a copy of the save: the warning's
  // text and chips. Null when every ship can sail, or there's none to give up.
  function shortWarning(state, limp) {
    var copy = JSON.parse(JSON.stringify(state)), r = giveUpShips(copy, limp);
    if (!r.lines.length) return null;
    var L = PC.data.shortPrize, sold = r.sold.length && !r.abandoned.length;
    return { title: L.title, text: r.lines.join("\n\n"), lines: r.lines, chips: r.chips, sold: r.sold, abandoned: r.abandoned,
      okLabel: r.sold.length + r.abandoned.length > 1 ? L.okMany : sold ? L.okSell : r.abandoned[0].why === "sea" ? L.okSea : L.okLeave };
  }
  // The ships that can't sail, for the town's notice. Port only: at sea the warning comes at once.
  function shortShips(state) {
    if (prizeCrewMoment(state) !== "port" || !(state.fleet || []).length) return [];
    return fillShips(JSON.parse(JSON.stringify(state))).short;
  }
  // After every press: volunteers at Ocracoke, spare hands moved, and at sea the warning.
  function checkPrizeCrews(state) {
    var where = prizeCrewMoment(state);
    if (!where) return null;
    var vol = ocracokeVolunteers(state);
    if (vol) return vol;
    if (!ourShips(state, "prize").length && !ourShips(state, "fleet").length) return null;
    var r = fillShips(state, where === "sea"), out = { moved: r.moved, short: r.short, lines: [], warned: false };
    if (r.moved) PC.state.addLog(state, "Moved " + r.moved + " hand" + (r.moved === 1 ? "" : "s") + " so every ship can sail.");
    if (where === "sea" && r.short.length) {
      var w = shortWarning(state);
      if (w) { state.location.popup = { title: w.title, text: w.text, lines: w.lines, chips: w.chips, ok: "shortgo", okLabel: w.okLabel }; out.warned = true; out.lines = w.lines; }
    }
    return r.moved || r.short.length ? out : null;
  }
  function dropPrize(state, f, where, out) {
    var L = PC.data.shortPrize, name = f.name || f.cls;
    var fill = function (t, n) { return t.replace(/^PLACEHOLDER: /, "").replace(/\[Ship\]/g, "*" + name + "*").replace(/\[N\]/g, n); };
    var why = where === "sea" ? "sea" : yardWontBuy(state, f), r;
    if (!why) {
      r = sellHull(state, f.id);
      out.sold.push({ name: name, gold: r.gold });
      out.lines.push(fill(L.sold, r.gold.toLocaleString("en-US")));
      out.chips.push({ icon: "gold", text: "+" + r.gold.toLocaleString("en-US") + " crew gold", ink: "good" });
      if (r.paid) out.chips.push({ icon: "gold", text: r.paid + " with no berth paid off: −" + (r.paid * r.payEach) + " gold", ink: "bad" });
    } else {
      state.fleet = state.fleet.filter(function (x) { return x !== f; });
      var h = handsComeHome(state, f);
      r = { home: h.home, jettisoned: PC.crew.jettisonOverflow(state) };
      out.abandoned.push({ name: name, why: why });
      out.lines.push(fill(L[why] || L.noYard));
      out.chips.push({ icon: "hull", text: "Lost the " + name, ink: "bad" });
      if (h.paid) out.chips.push({ icon: "gold", text: h.paid + " with no berth paid off: −" + (h.paidOff.crew + h.paidOff.purse) + " gold", ink: "bad" });
      PC.state.addLog(state, "Abandoned the " + f.cls + (f.name ? " " + f.name : "") + ": not enough hands to sail her.");
    }
    if (r.home) out.chips.push({ icon: "officer", text: r.home + " hand" + (r.home === 1 ? "" : "s") + " back aboard", ink: "good" });
    (r.jettisoned || []).forEach(function (x) { out.chips.push({ icon: "cargo", text: "Over the side: " + x.n + " " + x.what, ink: "bad" }); });
  }

  // A prize ship lost at sea (The Prize Crew Signals Distress): her crew come back but
  // for the share who drown, and the other ships keep what cargo they've room for.
  // Returns chips.
  function losePrize(state, f, drown) {
    var out = [{ icon: "hull", text: "Lost the " + (f.name || f.cls), ink: "bad" }], n = Math.round((f.crew || 0) * drown), t = f.crewTiers || (f.crewTiers = { Green: f.crew || 0 });
    if (n) { out.push({ icon: "officer", text: n + " hand" + (n === 1 ? "" : "s") + " drowned", ink: "bad" }); PC.crew.noteDead(state, n); }
    E().TIER_ORDER.forEach(function (k) { var d = Math.min(n, t[k] || 0); t[k] = (t[k] || 0) - d; f.crew -= d; n -= d; });
    state.fleet = state.fleet.filter(function (x) { return x !== f; });
    var h = handsComeHome(state, f);
    if (h.home) out.push({ icon: "officer", text: h.home + " hand" + (h.home === 1 ? "" : "s") + " back aboard", ink: "good" });
    if (h.paid) out.push({ icon: "gold", text: h.paid + " with no berth paid off: −" + (h.paidOff.crew + h.paidOff.purse) + " gold", ink: "bad" });
    (PC.crew.jettisonOverflow(state) || []).forEach(function (x) { out.push({ icon: "cargo", text: "Lost with her: " + x.n + " " + x.what, ink: "bad" }); });
    PC.state.addLog(state, "The " + f.cls + (f.name ? " " + f.name : "") + " went down at sea.");
    return out;
  }

  // ---- Laying a ship up at anchor (§22.7, §20.4, §28.2; Milestone 8, PR 3) ----
  // Any ship but the flagship, from the Docks: 10% of hull value up front
  // and 3% a season; Wary or better with the port's faction (+20% at Wary);
  // one slot per node, two at Norfolk. Her crew and officer come off (to the
  // flagship's berths, the rest paid off). She burns nothing, can't be
  // struck by a hurricane and doesn't sail with the fleet. Recovered at the
  // same port for 0 AP, crewed back to her minimum from the flagship.
  function layUpValue(f) { return PC.data.hunt.HULL_VALUE[f.cls] || 0; }
  function layUpSlots(id) { return nodeData(id).layUpSlots || E().LAYUP.SLOTS; }
  function laidUpHere(state, id) { return (state.laidUp || []).filter(function (l) { return l.node === (id || here(state)); }); }
  function layUpPrice(state, f) {
    var g = PC.meters.officialGate(state, here(state));
    return { up: Math.round(layUpValue(f) * E().LAYUP.UP * g.mult), season: Math.round(layUpValue(f) * E().LAYUP.SEASON * g.mult), gate: g };
  }
  function canLayUp(state, fid) {
    var f = (state.fleet || []).filter(function (x) { return x.id === fid; })[0];
    if (!f) return { ok: false, why: "No such ship" };
    if (shipwrightGreeting(state).refuse) return { ok: false, why: "The yard won't deal with you" };
    var p = layUpPrice(state, f);
    if (!p.gate.ok) return { ok: false, why: p.gate.why, price: p };
    if (laidUpHere(state).length >= layUpSlots(here(state))) return { ok: false, why: "The anchorage here is full (" + layUpSlots(here(state)) + (layUpSlots(here(state)) === 1 ? " ship" : " ships") + ")", line: (nodeData(here(state)).lines.shipwright || {}).slotsFull, price: p };
    if (!PC.crew.canPay(state, p.up)) return { ok: false, why: "Needs " + p.up + " gold", price: p };
    return { ok: true, price: p };
  }
  function layUp(state, fid) {
    var c = canLayUp(state, fid);
    if (!c.ok) throw new Error(c.why);
    var f = state.fleet.filter(function (x) { return x.id === fid; })[0];
    var paid = PC.crew.payFrom(state, c.price.up);
    state.fleet = state.fleet.filter(function (x) { return x !== f; });
    var wasFleet = f.kind === "fleet", officer = f.officer || null;
    var hands = handsComeHome(state, f), home = hands.home, paidOff = hands.paid;
    f.crew = 0; f.crewTiers = {};
    (state.laidUp = state.laidUp || []).push({ ship: f, node: here(state), wasFleet: wasFleet, officer: officer, owed: 0, since: PC.state.stamp(state) });
    var thrown = PC.crew.jettisonOverflow(state);
    PC.state.addLog(state, "Laid up the " + (f.name || f.cls) + " at " + nodeData(here(state)).name + " for " + c.price.up + " gold.");
    return { up: c.price.up, season: c.price.season, paid: paid, home: home, across: hands.across, paidOff: paidOff, jettisoned: thrown, line: (nodeData(here(state)).lines.shipwright || {}).laidUp || E().LAYUP.lines.laidUp };
  }
  function canRecover(state, fid) {
    var l = laidUpHere(state).filter(function (x) { return x.ship.id === fid; })[0];
    if (!l) return { ok: false, why: "She isn't laid up here" };
    if (l.owed && !PC.crew.canPay(state, l.owed)) return { ok: false, why: "Needs " + l.owed + " gold for her anchorage" };
    var spare = state.crew.count - PC.crew.sailMin(state);
    if (spare < (l.ship.crewMin || 0)) return { ok: false, why: "Needs " + l.ship.crewMin + " hands to spare from your flagship" };
    return { ok: true, rec: l };
  }
  // DEFAULT: a fleet ship comes back as a fleet ship if her old officer (or
  // another non-mentor officer on the flagship) can take her; otherwise as
  // a prize ship.
  function recover(state, fid) {
    var c = canRecover(state, fid);
    if (!c.ok) throw new Error(c.why);
    var l = c.rec, f = l.ship;
    if (l.owed) PC.crew.payFrom(state, l.owed);
    state.laidUp = state.laidUp.filter(function (x) { return x !== l; });
    var tiers = PC.hunt.takeHands(state, f.crewMin || 0);
    f.crewTiers = tiers; f.crew = f.crewMin || 0;
    var o = null;
    if (l.wasFleet) {
      o = (state.officers || []).filter(function (x) { return x.id === l.officer && !x.gone && (x.aboard || "flagship") === "flagship"; })[0]
        || (state.officers || []).filter(function (x) { return !x.gone && (x.aboard || "flagship") === "flagship"; })[0]; // the mentor too (3-21)
    }
    if (o) {
      f.kind = "fleet"; f.officer = o.id; o.aboard = f.id;
      if (o.quartermaster) { o.quartermaster = false; PC.officers.vacate(state, o); }
    } else { f.kind = "prize"; f.officer = null; }
    state.fleet = (state.fleet || []).concat([f]);
    PC.state.addLog(state, "Took the " + (f.name || f.cls) + " back from the anchorage" + (l.owed ? ", paying " + l.owed + " gold for her anchorage" : "") + ".");
    return { ship: f, kind: f.kind, officer: o ? o.first : null, owed: l.owed, line: (nodeData(l.node).lines.shipwright || {}).recovered || E().LAYUP.lines.recovered };
  }
  // The season's charge (§20.4): 3% of hull value, run up at each season's
  // end and paid when she's taken back (the author's ruling, November 24).
  // Until then nothing is owed anywhere else.
  function layUpSeason(state) {
    (state.laidUp || []).forEach(function (l) {
      var g = PC.meters.officialGate(state, l.node);
      l.owed = (l.owed || 0) + Math.round(layUpValue(l.ship) * E().LAYUP.SEASON * g.mult);
    });
    return [];
  }

  // Move a fleet or prize ship's guns to the flagship, free (§21.6).
  function gunPrice(state) { return money(E().GUN * craftMult(state)); }

  function buyGuns(state, n, fid) {
    var id = here(state), L = nodeData(id).lines.shipwright, sh = atYard(state, fid);
    n = Math.min(Math.floor(n), sh.gunsMax - sh.guns);
    if (shipwrightGreeting(state).refuse) return { line: L.refuse };
    if (n <= 0) return { line: "Every gun port already has a gun.", failed: true };
    var cost = Math.round(gunPrice(state) * n);
    if (state.money.crew < cost) return { line: L.broke, failed: true };
    state.money.crew -= cost;
    sh.guns += n;
    ladderTick(state, slotNpc(id, "shipwright"), "commission");
    PC.state.addLog(state, "Bought " + n + " gun" + (n > 1 ? "s" : "") + (sh !== state.ship ? " for the " + (sh.name || sh.cls) : "") + " for " + cost + " crew gold.");
    return { cost: cost, line: L.guns };
  }

  // ---- Crew recruitment and paying off hands (§24.7) -----------------------

  function rollPool(state, nd) {
    var p = nd.crewPool;
    if (!p) return { Green: 0, Able: 0, Seasoned: 0, Veteran: 0 };
    var r = PC.rng.fromKey([state.world.seed, PC.state.stamp(state), nd.id, "crewpool"].join("|"));
    var size = p.min + Math.floor(r() * (p.max - p.min + 1));
    var out = { Green: 0, Able: 0, Seasoned: 0, Veteran: 0 };
    for (var i = 0; i < size; i++) out[PC.npcs.weighted(r, p.mix)] += 1;
    return out;
  }

  // The pool's size this season after its modifiers: the Articles'
  // reputation (§26.5), and Dread at a pirate haven or Standing in an Avalon
  // or Frisian port (§24.7, §28.1: Wary halves it, Hostile and below none).
  function poolMult(state) {
    return PC.articles.currentReputation(state).pool * PC.meters.poolMult(state, here(state));
  }

  // A node can close its crew pool below a Standing (Norfolk: Avalon 0+).
  function poolClosed(state) {
    var g = nodeData(here(state)).crewGate;
    return !!(g && (state.meters.standing[g.faction] || 0) < g.min);
  }

  // Why the pool is closed or thin, in the player's words (Playtest Pins
  // 0.10, 2-17): a node's Standing gate, then Hostile or Wary Standing.
  function poolReason(state) {
    var id = here(state), nd = nodeData(id), g = nd.crewGate;
    var fac = function (f) { return f.charAt(0).toUpperCase() + f.slice(1); };
    var sign = function (v) { return v < 0 ? "−" + Math.abs(v) : String(v); };
    if (g && (state.meters.standing[g.faction] || 0) < g.min) {
      return "No one will sign with you: " + fac(g.faction) + " Standing " + sign(state.meters.standing[g.faction] || 0) + " (needs " + g.min + ")";
    }
    if (!nd.openPool && (nd.faction === "avalon" || nd.faction === "frisia")) {
      var v = state.meters.standing[nd.faction] || 0, b = standingBand(state, nd.faction).name;
      if (b === "Hostile" || b === "Enemy") return "No one will sign with you: " + fac(nd.faction) + " Standing " + sign(v) + " (" + b + ")";
      if (b === "Wary") return "Half the usual hands will talk to you: " + fac(nd.faction) + " Standing " + sign(v) + " (Wary)";
    }
    return null;
  }

  function poolAvailable(state) {
    var s = season(state);
    if (poolClosed(state)) return { Green: 0, Able: 0, Seasoned: 0, Veteran: 0 };
    var m = poolMult(state);
    var out = {};
    Object.keys(s.pool).forEach(function (t) { out[t] = Math.max(0, Math.floor(s.pool[t] * m) - s.hired[t] - ((s.lost || {})[t] || 0)); });
    return out;
  }

  // ---- The Docks roll (§11.4, §41.8) ----------------------------------------
  // One optional Recruit roll per Docks visit, before signing. Clean: a third
  // of the hands signed this visit come aboard a tier better (minimum 1).
  // Partial: the pool as listed. Setback: a third of the pool's Seasoned and
  // Veteran hands have signed elsewhere (minimum 1, if there are any).
  // Who the Docks roll talks to (§11.8.5): pirates at a haven (Dread and
  // black Standing count), townsfolk in an Avalon or Frisian port (that
  // faction's Standing counts).
  function docksConditions(state) {
    var nd = nodeData(here(state));
    return nd.faction === "avalon" || nd.faction === "frisia" ? ["Harbor", "Town"] : ["Harbor", "Underworld"];
  }
  var DOCKS_DR = 2; // DEFAULT: §11.4 sets no DR for the Docks roll
  var NEXT_TIER = { Green: "Able", Able: "Seasoned", Seasoned: "Veteran" };

  function docksRollCheck(state) {
    var d = state.location.docksRoll;
    if (d && d.visit === state.location.visit) return { ok: false, done: true, why: "Once a visit" };
    if (state.location.signedVisit != null && state.location.signedVisit === state.location.visit) return { ok: false, why: "Only before you sign" };
    return { ok: true };
  }
  function docksCheck() { return { type: "Recruit", dr: DOCKS_DR }; }

  function docksRoll(state) {
    var c = docksRollCheck(state);
    if (!c.ok) throw new Error(c.why);
    var key = [state.world.seed, PC.state.stamp(state), "docks-roll", state.location.visit].join("|");
    var r = PC.checks.resolve(state, docksCheck(), key, { conditions: docksConditions(state) });
    var out = { visit: state.location.visit, outcome: r.outcome, upgraded: 0, signed: 0, lost: 0, dice: r.dice, edge: r.assessment.edge };
    if (r.outcome === "setback") {
      var avail = poolAvailable(state), S = avail.Seasoned || 0, V = avail.Veteran || 0;
      if (S + V > 0) {
        var k = Math.max(1, Math.floor((S + V) / 3));
        var v = Math.min(V, Math.round(k * V / (S + V))), sn = Math.min(S, k - v);
        var s = season(state); s.lost = s.lost || {};
        s.lost.Seasoned = (s.lost.Seasoned || 0) + sn; s.lost.Veteran = (s.lost.Veteran || 0) + v;
        out.lost = sn + v;
      }
    }
    state.location.docksRoll = out;
    PC.state.addLog(state, "Sized up the hands on the docks: " + r.outcome + (out.lost ? " (" + out.lost + " signed elsewhere)" : "") + ".");
    return out;
  }

  // Sign several tiers at once (the one Sign button, §41.8). A clean Docks
  // roll lifts a third of this visit's signings a tier (lowest first).
  function recruitBatch(state, plan) {
    plan = trimPlan(state, plan);
    var tiers = E().TIER_ORDER.filter(function (t) { return plan[t] > 0; });
    if (!tiers.length) throw new Error("Choose how many hands to sign.");
    var n = 0, cost = 0, line = null, signed = [];
    tiers.forEach(function (t) {
      var r = recruit(state, t, plan[t]);
      if (r.n) { n += r.n; cost += r.cost; for (var i = 0; i < r.n; i++) signed.push(t); }
      line = r.line;
    });
    state.location.signedVisit = state.location.visit;
    var d = state.location.docksRoll, up = 0;
    if (d && d.visit === state.location.visit && d.outcome === "clean" && n) {
      d.signed += n;
      var owed = Math.max(1, Math.floor(d.signed / 3)) - d.upgraded;
      signed.sort(function (a, b) { return E().TIER_ORDER.indexOf(a) - E().TIER_ORDER.indexOf(b); });
      for (var j = 0; j < signed.length && up < owed; j++) {
        var to = NEXT_TIER[signed[j]];
        if (!to) continue;
        PC.crew.removeHands(state, signed[j], 1); PC.crew.addHands(state, to, 1); up++;
      }
      d.upgraded += up;
      if (up) PC.state.addLog(state, up + " of them turn out better than they looked.");
    }
    return { n: n, cost: cost, line: line, upgraded: up, left: plan.left };
  }

  // Too many hands for the berths or the crew gold: the lowest tiers asked
  // for are the ones left on the docks (the author's phone notes). Returns a
  // new plan, with .left saying how many of each tier were dropped.
  function trimPlan(state, plan) {
    var out = {}, left = {}, order = E().TIER_ORDER;
    order.forEach(function (t) { out[t] = Math.max(0, Math.floor(plan[t] || 0)); });
    var count = function () { return order.reduce(function (a, t) { return a + out[t]; }, 0); };
    var cost = function () { return order.reduce(function (a, t) { return a + (out[t] ? Math.round(signingCost(state, t) * out[t]) : 0); }, 0); };
    var berths = PC.crew.berths(state);
    for (var i = 0; i < order.length; i++) {
      var t = order[i];
      while (out[t] > 0 && (count() > berths || cost() > state.money.crew)) { out[t]--; left[t] = (left[t] || 0) + 1; }
    }
    out.left = left;
    return out;
  }

  // "Fill every berth": the best hands the crew gold can sign while still
  // filling as many berths as it can (build 0.14, PR 9).
  function fillPlan(state) {
    var order = E().TIER_ORDER, avail = poolAvailable(state), out = {}, gold = state.money.crew, berths = PC.crew.berths(state);
    var price = function (t) { return signingCost(state, t); };
    order.forEach(function (t) { out[t] = 0; });
    if (poolClosed(state)) return out;
    var cheap = order.slice().sort(function (a, b) { return price(a) - price(b); });
    cheap.forEach(function (t) { while (berths > 0 && out[t] < (avail[t] || 0) && price(t) <= gold) { out[t]++; berths--; gold -= price(t); } });
    // Then trade the least of them for the best, while the gold lasts.
    order.slice().reverse().forEach(function (best) {
      order.slice(0, order.indexOf(best)).forEach(function (less) {
        while (out[less] > 0 && out[best] < (avail[best] || 0) && price(best) - price(less) <= gold) { out[less]--; out[best]++; gold -= price(best) - price(less); }
      });
    });
    return out;
  }

  function signingCost(state, tier) {
    var id = here(state);
    var c = E().SIGNING[tier] * tierOf(state).goods * purchaseMult(state, id, null);
    if (PC.crew.band(state.crew.morale) === "Mutinous") c *= 2; // free ports sell at double (§24.7)
    return money(c);
  }

  function recruit(state, tier, n) {
    var L = nodeData(here(state)).lines.crew;
    n = Math.floor(n);
    if (n <= 0) throw new Error("Sign at least one hand.");
    if (poolClosed(state)) return { line: L.closed || L.empty, failed: true };
    var avail = poolAvailable(state)[tier] || 0;
    if (!avail) return { line: L.empty, failed: true };
    if (PC.crew.berths(state) <= 0) return { line: L.full, failed: true };
    n = Math.min(n, avail, PC.crew.berths(state));
    var cost = Math.round(signingCost(state, tier) * n);
    if (state.money.crew < cost) throw new Error("Needs " + cost + " crew gold.");
    state.money.crew -= cost;
    season(state).hired[tier] += n;
    PC.crew.addHands(state, tier, n);
    PC.state.addLog(state, "Signed " + n + " " + tier + " hand" + (n > 1 ? "s" : "") + " for " + cost + " crew gold.");
    return { n: n, cost: cost, line: PC.crew.band(state.crew.morale) === "Mutinous" ? L.doublePrice : L.signed };
  }

  // Hands for a share (ruled December 27, Playtest Pins 0.13, 1-49): the last
  // way off a dock. In port, short of the hands to sail, with no other ship
  // to sell and not the gold to sign enough: a few Green hands come for a share
  // of what's next. One action. Null whenever there's another way.
  function shareOffer(state) {
    if (state.shipless || isOcean(here(state)) || (state.fleet || []).some(function (f) { return !f.out && !f.ally; })) return null;
    var need = PC.crew.sailMin(state) - state.crew.count, left = need, cost = 0;
    if (need <= 0) return null;
    var pool = poolAvailable(state), gold = state.money.crew + state.money.purse + (PC.stash && PC.stash.isHere(state) && PC.stash.access(state).ok ? PC.stash.gold(state) : 0);
    E().TIER_ORDER.forEach(function (t) { var k = Math.min(left, pool[t] || 0); left -= k; cost += k * signingCost(state, t); });
    if (left <= 0 && cost <= gold) return null;
    return { n: need, ok: true, ap: state.ap.left >= 1 ? 1 : 0 }; // free with no actions left, so he never waits out a season for it
  }
  function signForShare(state) {
    var o = shareOffer(state);
    if (!o) throw new Error("You don't need to beg for hands.");
    if (o.ap) PC.crew.spendAP(state, 1);
    PC.crew.addHands(state, "Green", o.n);
    PC.state.addLog(state, o.n + " Green hand" + (o.n === 1 ? "" : "s") + " signed on for a share alone.");
    return { n: o.n, line: PC.data.shortPrize.forShare.replace(/^PLACEHOLDER: /, "") };
  }

  function payOff(state, tier, n) {
    var L = nodeData(here(state)).lines.crew;
    n = Math.floor(n);
    if (n <= 0) throw new Error("Pay off at least one hand.");
    var each = PC.crew.payOffEach(state);
    var cost = each * n;
    // Crew gold first, then the purse (B45 of the M5 playtest).
    if (!PC.crew.canPay(state, cost)) throw new Error("Needs " + cost + " gold (" + each + " a hand), and crew gold and your purse together fall short.");
    PC.crew.removeHands(state, tier, n);
    var paid = PC.crew.payFrom(state, cost);
    PC.state.addLog(state, "Paid off " + n + " " + tier + " hand" + (n > 1 ? "s" : "") + " at " + each + " each (" + cost + " gold" + (paid.purse ? ", " + paid.purse + " of it from your purse" : "") + ").");
    return { n: n, cost: cost, each: each, fromCrew: paid.crew, fromPurse: paid.purse, line: L.paidOff.replace("[number]", n) };
  }

  // ---- The arrival and the port fee (§17.1, §20.4, §24.9) ---------------------

  // size: what a ship of that size would pay; 1 for a bribe, which a ship doesn't set (ruled December 30).
  function portFee(state, id, size) {
    id = id || here(state);
    var nd = nodeData(id);
    // Halved at the letter issuer's ports (§20.4).
    // With no ship he's charged as a cutter's captain: a fine isn't set by a ship he's lost.
    return Math.round(nd.portFeeBase * E().SIZE_FEE[size || (state.shipless ? 1 : state.ship.size)] * standingBand(state, nd.faction).fee * (PC.letters ? PC.letters.feeMult(state, nd.faction) : 1));
  }

  // ---- What pays a debt when crew gold runs short (Menu Design Rulings, December 28-29) ----
  // Goods from the hold, the most valuable first, then treasure, then the
  // captain's purse. Goods and treasure count at half their local price, and
  // the count is rounded down in his favor. Provisions are never taken.

  // What's in the hold to pay with, in the order it goes.
  function payableHold(state, id) {
    var goods = [], treasure = [], tPrice = E().TREASURE_UNIT * tierOf(state, id).treasure;
    var half = function (price) { return Math.max(1, Math.floor(price * E().DEBT_IN_KIND)); };
    ["clean", "dirty"].forEach(function (k) {
      var pre = k === "dirty" ? "dirty " : "";
      if (state.cargo.treasure[k] > 0) treasure.push({ label: pre + "treasure", have: state.cargo.treasure[k], each: half(tPrice), take: function (n) { state.cargo.treasure[k] -= n; } });
      Object.keys(state.cargo.goods).forEach(function (g) {
        var have = (state.cargo.goods[g] || {})[k] || 0, pr = salePrice(state, id, g) || (PC.data.goods[g] ? PC.data.goods[g].base : 0);
        if (have > 0 && pr > 0) goods.push({ label: pre + g, have: have, each: half(pr), take: function (n) { PC.crew.removeGood(state, g, n, k === "dirty"); } });
      });
    });
    goods.sort(function (x, y) { return y.each - x.each; });
    return goods.concat(treasure);
  }

  // Pay `short` from the hold. `inFull` is for the crew's own money: what the
  // rounding leaves goes on to the next thing down the list. A port fee is
  // settled as soon as the next unit would be too much, and the last few gold
  // are forgiven (default); at least one unit is taken (default).
  // Returns { taken: ["3 Indigo"], worth (what it counted for), short, forgiven }.
  function takeFromHold(state, id, short, inFull) {
    var out = { taken: [], worth: 0, short: short, forgiven: 0 };
    payableHold(state, id).forEach(function (it) {
      if (out.short <= 0) return;
      var n = Math.min(it.have, Math.floor(out.short / it.each));
      if (!inFull && !n && !out.taken.length) n = 1;
      if (n) {
        var w = Math.min(out.short, n * it.each);
        it.take(n); out.worth += w; out.short -= w; out.taken.push(n + " " + it.label);
      }
      if (!inFull && n < it.have) { out.forgiven = out.short; out.short = 0; }
    });
    return out;
  }

  // The port fee (§17.2, §20.4). Crew gold pays first. Then a leader at Friend
  // or better lets the rest go (Twopenny; ruled December 29: before anything
  // else is touched). Then the hold, then the purse. Still short: a night in
  // the stocks, 1 action.
  function payPortFee(state, id) {
    id = id || here(state);
    var nd = nodeData(id), L = nd.lines.arrival;
    var fee = portFee(state, id);
    var out = { fee: fee, fromCrew: Math.min(state.money.crew, fee), fromPurse: 0 };
    state.money.crew -= out.fromCrew;
    var left = fee - out.fromCrew;
    if (left > 0 && nd.dueWaivedBy && PC.npcs.rung(state, nd.dueWaivedBy) >= 2) {
      out.paid = out.fromCrew; out.waived = left; out.lines = [L.dueWaived];
      return out;
    }
    if (left > 0) {
      var kind = takeFromHold(state, id, left, false);
      if (kind.taken.length) { out.taken = kind.taken; out.worth = kind.worth; out.forgiven = kind.forgiven; }
      out.fromPurse = Math.min(state.money.purse, kind.short);
      state.money.purse -= out.fromPurse;
      left = kind.short - out.fromPurse;
    }
    out.paid = out.fromCrew + out.fromPurse;
    var gold = out.paid ? " (" + paidFrom({ crew: out.fromCrew, purse: out.fromPurse }) + ")" : "";
    out.lines = [];
    if (out.taken) out.lines.push(L.dueShort.replace("[what they take]", out.taken.join(", ")) + gold);
    else if (left <= 0) out.lines.push(L.duePaid + (gold || " (0 gold)"));
    if (left > 0) {
      out.stocks = true; out.short = left;
      state.ap.left = Math.max(0, state.ap.left - 1);
      out.lines.push(L.stocks);
    }
    if (out.taken || out.stocks) PC.state.addLog(state, "Short of crew gold for the port fee" + (out.taken ? "; they took " + out.taken.join(", ") : "") + (out.stocks ? "; a night in the stocks (1 action lost)" : "") + ".");
    return out;
  }

  // What the crew are owed (the maimed's lump sums, hands paid off at a hull
  // sale), in the same order, and in full. Only if rounding left a little owed,
  // with the purse empty and something still in the hold, does one more unit go:
  // a few gold are no breach of the Articles.
  function payDue(state, id, amount) {
    var fromCrew = Math.min(state.money.crew, amount), left = amount - fromCrew;
    state.money.crew -= fromCrew;
    var kind = takeFromHold(state, id, left, true);
    var fromPurse = Math.min(state.money.purse, kind.short);
    state.money.purse -= fromPurse;
    var short = kind.short - fromPurse, last = short > 0 ? payableHold(state, id) : [];
    if (last.length) {
      last = last[last.length - 1];
      last.take(1); kind.worth += short; short = 0;
      var at = kind.taken.map(function (t) { return t.replace(/^\d+ /, ""); }).indexOf(last.label);
      if (at >= 0) kind.taken[at] = parseInt(kind.taken[at], 10) + 1 + " " + last.label; else kind.taken.push("1 " + last.label);
    }
    return { crew: fromCrew, purse: fromPurse, taken: kind.taken, worth: kind.worth, short: short };
  }

  // "1 wounded crewman returns to duty."
  function oneOf(line, n) { return n === 1 ? line.replace("crewmen return ", "crewman returns ").replace("crewmen are", "crewman is") : line; }

  // Every arrival (a hunt's return counts): the wounded, the maimed, the
  // captives, holdings, then the port fee (§24.9). Returns the popup. Its
  // `lines` say everything; `tell` is what's left to say beside the bill
  // (`bill`, below), which holds every sum (PR 6 of build 0.14).
  // ---- How often he's come to a town (build 0.14, PR 11) ----------------------
  // state.towns: { at: where he is, n: { ocracoke: 2 } }. Every arrival counts,
  // home from a hunt too; turning up some other way (an escape, a storm) counts
  // when the place changes.
  function trackTown(state, again) {
    var t = (state.towns = state.towns || { at: null, n: {} }), id = here(state);
    if (!id || (t.at === id && !again)) return;
    t.at = id; t.n[id] = (t.n[id] || 0) + 1;
  }
  // Fair weather in the picture, whatever the season's is doing: Ocracoke's
  // first day, and Norfolk's first arrival, where the fleet lies in the sun
  // (Playtest Pins 0.15, 2-31). Only for show too.
  function sunny(state, id) {
    id = id || here(state);
    return firstDay(state, id) || (id === "norfolk" && !!state.location && (((state.towns || {}).n || {})[id] || 0) <= 1);
  }
  // Ocracoke's first visit is in daylight (Menu Design Rulings, "Day and
  // weather"); it's night there from the next arrival on. Only for show: the
  // sailing weather is what it is.
  function firstDay(state, id) {
    id = id || here(state);
    return id === "ocracoke" && !!state.location && ((state.towns || {}).n || {})[id] === 1 && !(PC.ocrAfter && (PC.ocrAfter.ruined(state) || PC.ocrAfter.admiralty(state)));
  }

  function arrive(state, id, opts) {
    opts = opts || {};
    id = id || here(state);
    trackTown(state, true);
    if (PC.ocrAfter) PC.ocrAfter.sync(state);
    var nd = nodeData(id), L = nd.lines.arrival;
    var lines = [];
    var pre = [];
    if (opts.voyage) pre = opts.voyage.lines.slice();
    // The node's scripted first arrival (Norfolk's inspection, records §5):
    // it charges the fee itself, so the popup only carries the voyage.
    var firstScene = !opts.fromHunt && nd.firstArrival && !state.seen[nd.firstArrival] && PC.scenes.canEnter(state, nd.firstArrival).ok ? nd.firstArrival : null;
    if (opts.fromHunt) lines.push(L.back);
    else if (L.arrive && !firstScene) lines.push(L.arrive);
    // Ocracoke after the battle (M10 PR 7): the ruins, the occupation, Winter.
    if (PC.ocrAfter && !opts.fromHunt) lines = lines.concat(PC.ocrAfter.arrivalLines(state, id));
    var fl = PC.ocrAfter && PC.ocrAfter.freddyLeaves(state);
    if (fl) lines.push(fl);
    // What's waiting for him here comes in before anything is paid, so it can
    // pay (DEFAULT, build 0.14 PR 6; it came in after).
    var got = [];
    // Captives are freed at a free port, for a reward (§20.9, §22.7).
    if (state.captives && nd.freePort) {
      var reward = state.captives * PC.data.hunt.CAPTIVE_REWARD;
      state.money.crew += reward;
      got.push("You free " + state.captives + " captive" + (state.captives === 1 ? "" : "s") + ". They thank you with " + reward + " gold.");
      state.captives = 0;
    }
    // The trade ship's earnings (§27.7) and the holdings' ledger (§27.5) are collected here.
    var ledger = PC.world ? PC.world.collectLedger(state, id) : null;
    if (ledger) got.push("The Trade Master hands over your trade ship's earnings: " + ledger + " gold, into your purse.");
    var hl = PC.holdings ? PC.holdings.collect(state, id) : null;
    if (hl) got.push(hl);
    // Whoever he brought in goes ashore (voyage events), with what they leave him.
    var potGold = 0; // gold he can keep or share (the arrival's own buttons)
    (state.world.arrivals || []).forEach(function (a) { if (a.purse) state.money.purse += a.purse; potGold += a.pot || 0; got.push(a.line + (a.purse ? " (+" + a.purse + " gold, into your purse)" : "")); });
    state.world.arrivals = [];
    state.world.deadSincePort = 0;
    var c = state.crew;
    var bill = { hunt: !!opts.fromHunt, owe: [], from: { crew: 0, purse: 0, worth: 0, taken: [] }, crew0: state.money.crew, purse0: state.money.purse };
    var sums = []; // the lines the bill says in figures
    var from = function (p) {
      bill.from.crew += p.crew || 0; bill.from.purse += p.purse || 0; bill.from.worth += p.worth || 0;
      (p.taken || []).forEach(function (t) {
        var n = parseInt(t, 10), what = t.replace(/^\d+ /, ""), had = bill.from.taken.filter(function (x) { return x.what === what; })[0];
        if (had) had.n += n; else bill.from.taken.push({ n: n, what: what });
      });
    };
    if (c.wounded > 0) {
      var surgeon = (state.officers || []).some(function (o) { return !o.gone && o.type === "Surgeon" && o.aboard === "flagship"; });
      var W = PC.data.economy.WOUNDED, rate = surgeon ? W.surgeon : W.recover; // half of them (ruled December 29)
      // The Surgeon's Cordial: 80% at this arrival (§32.12, §24.9).
      if (c.cordial) { rate = PC.data.items.CORDIAL_RECOVERY; c.cordial = false; }
      var r = PC.rng.fromKey([state.world.seed, PC.state.stamp(state), id, "arrival", state.rolls.arrival = (state.rolls.arrival || 0) + 1].join("|"));
      var back = 0;
      // The sick, and a leg set well, recover for certain (voyage events).
      var sure = Math.min(c.sure || 0, c.wounded);
      var gone = Math.min(c.maimed || 0, c.wounded - sure); // a leg that had to come off
      for (var i = sure + gone; i < c.wounded; i++) if (r() < rate) back++;
      back += sure; c.sure = 0; c.maimed = 0;
      var maimed = c.wounded - back;
      // Recovered hands rejoin at their own tier (the hunt tracks the
      // wounded by tier, §24.9); any untracked rejoin as Green.
      if (back) {
        var wt = c.woundedTiers || {}, left = back;
        PC.data.economy.TIER_ORDER.slice().reverse().forEach(function (t) {
          var k = Math.min(left, wt[t] || 0); if (k) { c.tiers[t] += k; left -= k; }
        });
        c.tiers.Green += left;
        c.count += back; lines.push(oneOf(L.recovered.replace(/\[number\]/i, back), back));
      }
      c.wounded = 0; c.woundedTiers = {};
      if (maimed) {
        // A flat sum per maimed hand (2-16, §24.9).
        var each = PC.crew.articleOption(state, "compensation").amount;
        var cost = each * maimed;
        // Only if crew gold, the hold and the purse all fall short is it a
        // breach of the Articles.
        var due = payDue(state, id, cost);
        var goldPart = due.crew + due.purse ? paidFrom(due) + (due.taken.length || due.short ? " of " + cost : "") : due.taken.length ? "" : "nothing paid of " + cost;
        var goodsPart = due.taken.length ? "they take " + due.taken.join(", ") + " from the hold" + (goldPart ? " for the rest" : "") : "";
        from(due);
        bill.owe.push({ what: "maimed", hands: maimed, each: each, n: cost });
        if (due.short > 0) bill.breach = due.short;
        lines.push(oneOf(L.maimed.replace(/\[number\]/i, maimed), maimed) + " (" + [goldPart, goodsPart].filter(Boolean).join("; ") + ")" +
          (due.short > 0 ? " There isn't enough gold or goods to pay them their due: the crew call it a breach of the Articles." : ""));
        sums.push(lines[lines.length - 1]);
        if (due.short > 0) {
          PC.crew.addMorale(state, -20);
          c.pressure = Math.min(5, (c.pressure || 0) + 2); // §24.13: a breach of the Articles
        }
        if (due.taken.length) PC.state.addLog(state, "Short of crew gold for the maimed: the crew took " + due.taken.join(", ") + " from the hold.");
      }
    }
    // The Quartermaster's mutiny warning (P7c), when Pressure has reached 3.
    var warn = PC.crew.mutinyWarning(state);
    if (warn) lines.push(warn.line);
    lines = lines.concat(got);
    // The Quartermaster's stash hint, once (the Stash Handoff's default).
    var sh = PC.stash ? PC.stash.arrivalHint(state, id) : null;
    if (sh) lines.push(sh);
    // The popup: every line and chip, and what the screen shows of them.
    var card = function (all, ok) {
      var v = opts.voyage, quiet = sums.concat(v && v.quiet || [], opts.fromHunt ? [L.back] : []);
      bill.crew1 = state.money.crew; bill.purse1 = state.money.purse;
      if (v && v.eaten != null) bill.food = { before: v.food0 != null ? v.food0 : PC.crew.food(state) + v.eaten, after: PC.crew.food(state), ate: v.eaten };
      var p = { title: "Arrival at " + nd.name, head: opts.fromHunt ? "Home to " + nd.name : nd.name, lines: all,
        chips: PC.world.placeRead(all.map(function (l) { return { icon: "port", text: l }; }).concat(v ? v.chips : []), v),
        tell: all.filter(function (l) { return quiet.indexOf(l) < 0; }), extra: PC.world.voyageExtra(v), bill: bill };
      if (ok) p.ok = ok;
      if (potGold) p.potGold = potGold;
      return (state.location.popup = p);
    };
    if (firstScene) {
      state.location.queue = (state.location.queue || []).concat([firstScene]);
      var fall = pre.concat(lines);
      if (!fall.length && !(opts.voyage && opts.voyage.chips.length)) { state.location.popup = null; PC.scenes.enterScene(state, nextQueued(state)); return null; }
      return card(fall, "popupscene");
    }
    // No harbor due on the arrival that opens the Battle of Ocracoke (§39.2, M10 PR 5).
    var fee = PC.setpiece && PC.setpiece.noDue(state, id) ? { fee: 0, paid: 0, fromCrew: 0, fromPurse: 0, lines: [] }
      // Waived for good for a captain who helped win (Post-Setpiece 1.2).
      : PC.ocrAfter && PC.ocrAfter.feeWaived(state, id) ? { fee: 0, paid: 0, fromCrew: 0, fromPurse: 0, lines: [PC.data.ocracokeAfter.LINES.dueWaived] }
      : payPortFee(state, id);
    lines = lines.concat(fee.lines);
    if (fee.fee) {
      from({ crew: fee.fromCrew, purse: fee.fromPurse, taken: fee.taken, worth: fee.worth });
      bill.owe.push({ what: "fee", n: fee.waived ? fee.paid : fee.fee, waived: fee.waived || 0, forgiven: fee.forgiven || 0 });
      if (!fee.waived) sums = sums.concat(fee.lines);
      if (fee.stocks) bill.stocks = nd.feeNight || "the stocks";
    }
    // Under the Admiralty the stocks are gone: an unpaid due is an arrest,
    // and the cells are Norfolk's (1.4).
    if (fee.stocks && id === "ocracoke" && PC.ocrAfter && PC.ocrAfter.admiralty(state)) {
      PC.prison.enter(state, { node: "norfolk", faction: "avalon", how: "port", lines: pre.concat(lines) });
      return null;
    }
    // An arrival inspection (§28.5): a line for a clean hold, the scene for a
    // dirty one.
    var insp = PC.inspections ? PC.inspections.onArrival(state, id) : null;
    if (insp && insp.line) lines.push(insp.line);
    if (insp && insp.scene) {
      state.location.queue = (state.location.queue || []).concat([insp.scene]);
      return card(pre.concat(lines), "popupscene");
    }
    return card(pre.concat(lines));
  }

  // "40 crew gold", "30 crew gold, 10 purse gold" (P16).
  function paidFrom(p) {
    var parts = [];
    if (p.crew) parts.push(p.crew + " crew gold");
    if (p.purse) parts.push(p.purse + " purse gold");
    return parts.join(", ") || "0 gold";
  }

  PC.node = {
    losePrize: losePrize,
    sellProvisions: sellProvisions,
    provisionsSellPrice: provisionsSellPrice,
    sellAll: sellAll, trackTown: trackTown, firstDay: firstDay, sunny: sunny, topUp: topUp,
    sellPlan: sellPlan, sellable: sellable, sellEverything: sellEverything, sellBasket: sellBasket,
    buyPlan: buyPlan, buyBasket: buyBasket, fillPlan: fillPlan,
    visitSales: visitSales,
    FLAGS: F,
    keeperQuestions: keeperQuestions,
    hullSalePrice: hullSalePrice,
    sellHull: sellHull,
    hullSaleHold: hullSaleHold,
    askKeeperQuestion: askKeeperQuestion,
    haggleCheck: haggleCheck,
    haggleRoll: haggleRoll,
    haggleConditions: haggleConditions,
    haggle: haggle,
    haggleShift: haggleShift,
    HAGGLE: HAGGLE,
    docksRollCheck: docksRollCheck,
    docksCheck: docksCheck,
    docksRoll: docksRoll,
    recruitBatch: recruitBatch, shareOffer: shareOffer, signForShare: signForShare,
    trimPlan: trimPlan,
    initNode: initNode,
    isOcean: isOcean,
    poolClosed: poolClosed,
    firstTavernDone: firstTavernDone,
    season: season,
    tierOf: tierOf,
    nodeData: nodeData,
    here: here,
    salePrice: salePrice,
    shopPrice: shopPrice,
    demandOf: demandOf,
    standingBand: standingBand, docksConditions: docksConditions, takeCut: takeCut, visitCut: visitCut,
    layUpPrice: layUpPrice, canLayUp: canLayUp, layUp: layUp, laidUpHere: laidUpHere, layUpSlots: layUpSlots, canRecover: canRecover, recover: recover, layUpSeason: layUpSeason,
    purchaseMult: purchaseMult,
    slotNpc: slotNpc,
    greeting: greeting,
    places: places,
    enter: enter,
    leave: leave,
    nextQueued: nextQueued,
    tavernActionDone: tavernActionDone,
    tavernVisit: tavernVisit,
    oneArmedHere: oneArmedHere,
    tavernServiceCheck: tavernServiceCheck,
    ladderTick: ladderTick,
    talkToKeeper: talkToKeeper,
    lodgingCost: lodgingCost,
    lodgingCheck: lodgingCheck,
    lodging: lodging,
    provisionsPrice: provisionsPrice,
    provisionerCap: provisionerCap,
    provisionerCapLeft: provisionerCapLeft,
    buyProvisions: buyProvisions,
    buyGood: buyGood,
    unitPrice: unitPrice,
    fenceOpen: fenceOpen,
    fenceCapLeft: fenceCapLeft,
    sell: sell,
    repairPerHp: repairPerHp,
    repairCost: repairCost,
    repairTakesAP: repairTakesAP,
    shipwrightGreeting: shipwrightGreeting,
    repair: repair,
    upgradeInfo: upgradeInfo,
    upgrade: upgrade,
    gunPrice: gunPrice,
    buyGuns: buyGuns,
    poolAvailable: poolAvailable,
    poolReason: poolReason,
    signingCost: signingCost,
    recruit: recruit,
    payOff: payOff,
    ticksToNext: ticksToNext,
    hullSalePreview: hullSalePreview,
    checkPrizeCrews: checkPrizeCrews, shortShips: shortShips, shortWarning: shortWarning, giveUpShips: giveUpShips,
    portFee: portFee,
    payPortFee: payPortFee,
    arrive: arrive,
  };
})();
