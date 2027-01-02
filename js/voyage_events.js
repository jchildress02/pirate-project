/* Pirate Chronicle — voyage events (§44; Milestone 7, PR 4).
 *
 * One slot per AP a voyage costs, each firing 75% of the time. A slot
 * draws, in order (§44.4): forced events; the storm check (once a voyage);
 * the encounter check (pirate hunters at half the batch chance, other
 * ships); the officer events (25% a voyage, only when a trigger is met);
 * the general pool by weight; or a quiet passage line. Hunt legs draw one
 * slot out and one back (no encounters; one storm check a trip). Port
 * events come due as AP is spent in a place and fire when the captain
 * leaves it (§44.3).
 *
 * A card that needs the player puts the voyage on hold (state.voyage)
 * and the screen shows it ("event"); choosing resolves it and the voyage
 * runs on. Nothing here touches the screen.
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});

  function V() { return PC.data.voyageEvents; }
  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
  function stamp(state) { return PC.state.stamp(state); }
  function seasonName(state) { return PC.state.seasonName(state); }
  function seasonIndex(state) { return state.time.year * 4 + state.time.season; }
  function plural(n, w) { return n + " " + w + (n === 1 ? "" : "s"); }
  function rnd(state, v, what) { return PC.rng.fromKey([state.world.seed, stamp(state), v.key, what].join("|")); }

  // ---- The registry ------------------------------------------------------------

  var BY_ID = null;
  function byId(id) {
    if (!BY_ID) {
      BY_ID = {};
      V().written.concat([V().hurricane], V().approved, V().officerAtSea, V().officerInPort, V().afterEscape || []).forEach(function (e) { BY_ID[e.id] = e; });
    }
    return BY_ID[id];
  }
  function all() { byId("x"); return BY_ID; }
  function isWritten(e) { return !!(e && e.choices || e && e.vote); }

  // ---- Officers ------------------------------------------------------------------

  function aboard(state) { return (state.officers || []).filter(function (o) { return !o.gone && (o.aboard || "flagship") === "flagship"; }); }
  function warmth(o) {
    if (o.warmth) return o.warmth;
    var t = (PC.data.creator.OFFICER_TRAITS || []).filter(function (x) { return x.id === o.voice; })[0];
    return t ? t.warmth : "neutral";
  }
  function seasonsAboard(state, o) {
    var j = o.joined || { year: 1754, season: 0 };
    return (state.time.year - j.year) * 4 + (state.time.season - j.season);
  }
  function hasVoice(state, v) { return aboard(state).filter(function (o) { return o.voice === v || o.secondary === v; })[0] || null; }
  function ofType(state, t) { return aboard(state).filter(function (o) { return o.type === t; })[0] || null; }
  function mentor(state) { return aboard(state).filter(function (o) { return o.mentor; })[0] || null; }
  function qm(state) { return PC.officers.quartermaster ? PC.officers.quartermaster(state) : null; }
  function oName(o) { return o ? (o.first || o.full || "").trim() : ""; }

  // Approval points (§25.5): 5 net points move a rung, at most one
  // point-driven rung a season; authored rung moves ignore the cap.
  function points(state, o, n) {
    if (!o) return;
    o.approval = (o.approval || 0) + n;
    if (Math.abs(o.approval) >= 5 && o.rungMovedStamp !== stamp(state)) {
      var d = o.approval > 0 ? 1 : -1;
      o.rung = clamp((o.rung || 0) + d, -3, 3);
      o.approval = 0;
      o.rungMovedStamp = stamp(state);
    }
  }
  function rung(state, o, n) { if (o) o.rung = clamp((o.rung || 0) + n, -3, 3); }

  // A condition on the save, for an event's `when.test`, a choice's `shows.test` and a
  // piece of text (build 0.17, PR 3). An object passes when every part does:
  //   flag / notFlag · type (an officer) · voice · trait or tag (the captain's, either
  //   list) · profession · mem / notMem (what this event remembers, cur.mem) · qm
  //   (the Quartermaster's warmth) · fleet · hidden (a hidden tag) · fromPort ·
  //   before ([year, season]) · spareItem · outlook (a list) · zoneHeat · stat ([stat, least]) · channel (the Bahama
  //   Channel) · flaw · letter (true, or whose) · standing ([faction, least]) · aloft ("prize" or
  //   "battle": one this season) · stores (true, or "drink": a store he can open) ·
  //   cat · chaplain · greed (at least) · minAp · foodUnder (legs) · uncareened (seasons) · banks (the
  //   Hatteras Banks) · posture · wolves (a pirate St. Augustine) ·
  //   minCargo (slots of goods and treasure) · dead (hands lost since the last port) ·
  //   all, any, not.
  function test(state, v, w) {
    if (!w) return true;
    var cap = state.captain, mem = (v && v.cur && v.cur.mem) || {};
    return Object.keys(w).every(function (k) {
      var x = w[k];
      switch (k) {
        case "flag": return !!state.flags[x];
        case "notFlag": return !state.flags[x];
        case "type": return !!ofType(state, x);
        case "voice": return !!hasVoice(state, x);
        case "trait": case "tag": return (cap.traits || []).concat(cap.tags || []).indexOf(x) >= 0;
        case "profession": return cap.profession === x;
        case "mem": return !!mem[x];
        case "notMem": return !mem[x];
        case "qm": return warmth(qm(state) || {}) === x;
        case "fleet": return !!company(state) === x;
        case "hidden": return (state.world.hiddenTags || []).indexOf(x) >= 0;
        case "fromPort": return !!v && (v.mode === "voyage" || v.mode === "leg" && v.dir === "out") && !PC.node.isOcean(v.from) === x;
        case "before": return seasonIndex(state) < x[0] * 4 + x[1];
        case "spareItem": return spareItems(state).length > 0;
        case "outlook": return x.indexOf(outlookOf(state, v)) >= 0;
        case "zoneHeat": return (state.meters.heat[factionOfZone(v.zone)] || 0) >= x;
        case "stat": return (cap.stats[x[0]] || 0) >= x[1];
        case "channel": return !!v && (v.mode === "leg" ? v.zone === "south" : v.from === "bahama" || v.to === "bahama") === x;
        case "flaw": return (cap.flaws || []).indexOf(x) >= 0;
        case "letter": var lt = PC.letters.letter(state); return x === true ? !!lt : !!lt && lt.faction === x;
        case "standing": return (state.meters.standing[x[0]] || 0) >= x[1];
        case "aloft": return x === "prize" ? state.flags.prizeStamp === stamp(state) : state.flags.foughtStamp === stamp(state);
        case "stores": return !PC.crew.usedThisSeason(state, "stores") && storeToOpen(state, x === "drink") != null;
        case "cat": return !!petCat(state);
        case "chaplain": return !!chaplain(state);
        case "greed": return !!state.articles && (state.articles.greed || 0) >= x;
        case "minAp": return !!v && v.ap >= x;
        case "foodUnder": return PC.crew.food(state) < legLots(state, x);
        case "uncareened": return seasonIndex(state) - (state.world.careenedAt != null ? state.world.careenedAt : 1754 * 4) >= x;
        case "banks": return !!v && (v.mode === "leg" ? v.zone === "north" : v.from === "hatteras" || v.to === "hatteras") === x;
        case "posture": return state.world.posture === x;
        case "wolves": return ((state.world.staugustine || {}).holder === "pirate") === x;
        case "minCargo": return cargoSlots(state) >= x;
        case "dead": return (state.world.deadSincePort || 0) >= Math.max(x, state.crew.count / 10);
        case "all": return x.every(function (y) { return test(state, v, y); });
        case "any": return x.some(function (y) { return test(state, v, y); });
        case "not": return !test(state, v, x);
      }
      throw new Error("Unknown condition in a voyage event: " + k);
    });
  }
  // What a thief would take (A Thief in the Cabin): an Uncommon or Rare thing he owns
  // and isn't wearing; never a relic, a keepsake, a one-of-a-kind or a consumable.
  function spareItems(state) {
    var C = PC.data.items.catalog, w = PC.items.worn(state), on = {};
    Object.keys(w).forEach(function (k) { on[w[k]] = (on[w[k]] || 0) + 1; });
    return (state.captain.items || []).filter(function (n) {
      var d = C[n];
      if (on[n]) { on[n] -= 1; return false; }
      return d && /^(Uncommon|Rare)$/.test(d.tier) && !d.relic && !d.unique && !d.consumable && d.slot !== "pet";
    });
  }
  // "cutlass" for a Buccaneer's Cutlass: its last word, unless the list knows better.
  function shortNoun(n) { return V().nouns[n] || n.split(" ").pop().toLowerCase(); }
  function plural_(n) { return n === "dice" || /s$/.test(n) && !/ss$/.test(n) && V().oneOf.indexOf(n) < 0; }
  function chaplain(state) { return aboard(state).filter(function (o) { return (o.flags || {}).chaplain; })[0] || null; }
  function petCat(state) { return (state.captain.items || []).filter(function (n) { return / Cat$/.test(n); })[0] || null; }
  // Every pet is a he or a she, the same all game (the handoff, §2.7).
  function petShe(state, name) { return PC.rng.fromKey([state.world.seed, "pet", name].join("|"))() < 0.5; }
  // What he'd open first: drink before tobacco, and the cheapest.
  function storeToOpen(state, drinkOnly) {
    var G = PC.data.goods, drink = function (x) { return G[x.good].kind === "drink" ? 0 : 1; };
    var list = PC.crew.storeChoices(state).filter(function (x) { return !drinkOnly || !drink(x); });
    list.sort(function (a, b) { return drink(a) - drink(b) || G[a.good].base - G[b.good].base; });
    return list[0] ? list[0].good : null;
  }
  // Text in pieces: a string, { when, text }, or a list of either.
  function textOf(state, v, t) {
    if (Array.isArray(t)) return t.map(function (p) { return textOf(state, v, p); }).join("");
    if (t && typeof t === "object") return test(state, v, t.when) ? textOf(state, v, t.text) : "";
    return t || "";
  }
  // The ship that can take him aboard if he loses his own: a fleet ship first, then a prize.
  function company(state) {
    var mine = function (k) { return (state.fleet || []).filter(function (f) { return f.kind === k && !f.out && !f.ally; })[0]; };
    return mine("fleet") || mine("prize") || null;
  }
  function cargoSlots(state) { return Math.max(0, PC.crew.slotsUsed(state) - PC.crew.food(state)); }
  // A storm came through these waters this season (Merchant in Distress, Floating Wreckage).
  function afterStorm(state, v) { return (state.world.stormSeen || {})[v.zone] === stamp(state); }

  // ---- Weights and conditions -------------------------------------------------------

  var BAND_ORDER = ["Mutinous", "Sullen", "Steady", "Eager", "Devoted"];
  function band(state) { return PC.crew.band(state.crew.morale); }

  function outlookOf(state, v) { return PC.weather ? PC.weather.outlook(state, v.zone) : "Fair"; }

  function eligible(state, v, e) {
    var w = e.when || {};
    var s = seasonName(state);
    if (w.seasons && w.seasons.indexOf(s) < 0) return false;
    if (w.zone && w.zone !== v.zone) return false;
    if (w.outlooks && w.outlooks.indexOf(outlookOf(state, v)) < 0) return false;
    if (w.maxAp && v.ap > w.maxAp) return false;
    if (w.northbound && !v.northbound) return false;
    if (w.minBand && BAND_ORDER.indexOf(band(state)) < BAND_ORDER.indexOf(w.minBand)) return false;
    if (w.minHeat && Math.max(state.meters.heat.avalon || 0, state.meters.heat.frisia || 0) < w.minHeat) return false;
    if (w.storesOpened && !PC.crew.usedThisSeason(state, "stores")) return false;
    if (w.greenCrew && (state.crew.tiers.Green || 0) < state.crew.count / 2) return false;
    if (w.voice && !hasVoice(state, w.voice)) return false;
    if (w.prizeShips && !(state.fleet || []).some(function (f) { return f.kind === "prize" && !f.out; })) return false;
    if (w.near && v.from !== w.near && v.to !== w.near) return false;
    if (w.minYear && state.time.year < w.minYear) return false;
    if (w.maxYear && state.time.year > w.maxYear) return false;
    if (w.greedAtLeast && !(state.articles && (state.articles.greed || 0) >= w.greedAtLeast)) return false;
    if (w.test && !test(state, v, w.test)) return false;
    if (w.once && (state.world.veOnce || {})[e.id]) return false;
    var cd = (state.world.veCooldown || {})[e.id];
    if (cd != null && seasonIndex(state) - cd < (e.cooldown || V().COOLDOWN)) return false;
    return true;
  }

  function weightOf(state, v, e) {
    if (e.grumbling) return grumbleWeight(state, e);
    var w = e.weight || 0, when = e.when || {};
    if (!w) return 0;
    var o = outlookOf(state, v);
    if (when.outlookMult && when.outlookMult[o]) w *= when.outlookMult[o];
    if (when.conditionMult && when.conditionMult[o]) w *= when.conditionMult[o];
    if (when.voiceMult) Object.keys(when.voiceMult).forEach(function (k) { if (hasVoice(state, k)) w *= when.voiceMult[k]; });
    if (when.officerMult) Object.keys(when.officerMult).forEach(function (k) { if (ofType(state, k)) w *= when.officerMult[k]; });
    if (when.postureMult && when.postureMult[state.world.posture]) w *= when.postureMult[state.world.posture];
    if (when.pressureMult && (state.crew.pressure || 0) >= 1) w *= when.pressureMult;
    if (when.lowHullMult && state.ship.hull < state.ship.hullMax / 2) w *= when.lowHullMult;
    if (when.afterStormMult && afterStorm(state, v)) w *= when.afterStormMult;
    if (when.afterHurricaneMult && state.flags.hurricaneZone === stamp(state) + "-" + v.zone) w *= when.afterHurricaneMult;
    return w;
  }

  // Talk at the Mess Tables (§44.9): high at Eager/Devoted (Steady at half
  // weight), low at Sullen or below. The build 0.9 playtest pins (P7a):
  // Sullen ×3, Mutinous ×5, then ×(1 + 0.5 a Pressure point); the sore
  // flag's ×3 still stacks.
  function grumbleWeight(state, e) {
    var b = band(state), w = e.weight;
    // Not in a season he's taken a prize, unless one got away or the crew are
    // Sullen or worse (Playtest Pins 0.13, 3-13).
    var pm = state.crew.prizeMorale;
    if (pm && pm.stamp === stamp(state) && pm.n > 0 && !state.flags.soreFlag && !grumbleLow(state)) return 0;
    if (b === "Steady") w *= 0.5;
    if (b === "Sullen") w *= 3;
    if (b === "Mutinous") w *= 5;
    w *= 1 + 0.5 * (state.crew.pressure || 0);
    if (state.flags.soreFlag) w *= 3;
    return w;
  }
  function grumbleLow(state) { var b = band(state); return b === "Sullen" || b === "Mutinous"; }

  function generalPool(state, v) {
    var out = {};
    all();
    V().written.concat(V().approved).forEach(function (e) {
      if (e.storm || e.forced || !eligible(state, v, e)) return;
      var w = weightOf(state, v, e);
      if (w > 0) out[e.id] = w;
    });
    return out;
  }

  // ---- Officer triggers (§25.15, §44.12.9) ---------------------------------------------

  function triggered(state, v, e) {
    if (e.trigger === "vote") return PC.officers.votePending(state) ? {} : null;
    if (e.trigger === "qmOpinion") {
      var q = qm(state);
      if (!q || q.full && !q.first || (q.rung != null && q.rung < 0) || q.ringleader) return null;
      if (state.used.bigMoraleLoss !== stamp(state) || state.used.qmOpinion === stamp(state)) return null;
      return { officer: q };
    }
    if (e.place && v.place !== e.place) return null;
    var pick = aboard(state).filter(function (o) {
      if (seasonsAboard(state, o) < 2) return false;
      if (e.trigger === "drive") return o.drive === e.drive && (o.rung || 0) >= 2 && !(o.done || {})["drive"];
      if (e.trigger === "fear") return o.fear === e.fear && (o.rung || 0) > -3 && !(o.done || {})["fear"];
      return false;
    })[0];
    if (!pick) return null;
    if (e.needs === "provisionsOut" && state.flags.provisionsRanOut !== stamp(state)) return null;
    if (e.needs === "executed" && state.flags.executedCrew !== stamp(state)) return null;
    if (e.needs === "standingLost" && !standingLost(state)) return null;
    if (e.needs === "signedGreen" && !((state.flags.lastPortGreen || 0) >= 5)) return null;
    return { officer: pick };
  }

  function standingLost(state) {
    var s0 = state.standingAtSeason || {};
    return Object.keys(state.meters.standing).some(function (f) { return (s0[f] != null ? s0[f] : state.meters.standing[f]) - state.meters.standing[f] >= 10; });
  }

  function officerCard(state, v, list) {
    if ((state.used.officerEvents || {})[stamp(state)] >= V().OFFICER_SEASON_CAP) return null;
    for (var i = 0; i < list.length; i++) {
      var t = triggered(state, v, list[i]);
      if (t) return { id: list[i].id, officer: t.officer ? t.officer.id : null };
    }
    return null;
  }
  function noteOfficerEvent(state) {
    var u = (state.used.officerEvents = state.used.officerEvents || {});
    u[stamp(state)] = (u[stamp(state)] || 0) + 1;
  }

  // ---- Storms (§44.7) -------------------------------------------------------------------

  function stormChance(state, v) {
    var S = V().STORM, o = outlookOf(state, v);
    var p = S[o] || 0;
    if (seasonName(state) === "Hurricane") p = Math.max(p, S.hurricaneFloor);
    p += S.perExtraAp * Math.max(0, v.ap - 1);
    return p;
  }

  function stormEvent(state, v, r) {
    if (seasonName(state) === "Hurricane" && r() < 0.5) return "ve_w02_hurricane";
    return seasonName(state) === "Summer" && v.zone === "south" ? "ve_w03_squall" : "ve_w01_noreaster";
  }

  // ---- The draw (§44.4) ------------------------------------------------------------------

  function drawSlot(state, v) {
    var r = rnd(state, v, "slot" + v.i);
    var read = { i: v.i };
    v.readout.push(read);
    // Forced: the Developer's forced event, then nothing else is scripted yet.
    if (state.flags.devForceEvent) {
      var fid = state.flags.devForceEvent; state.flags.devForceEvent = null;
      read.forced = fid;
      // A forced officer event picks its officer: the one it fits, or anyone aboard.
      var fe = byId(fid), fo = null;
      if (fe && fe.trigger && fe.trigger !== "vote") {
        fo = fe.trigger === "qmOpinion" ? qm(state) : aboard(state).filter(function (o) { return o.drive === fe.drive || o.fear === fe.fear; })[0] || aboard(state)[0];
      }
      return { card: { id: fid, officer: fo && fo.id || null } };
    }
    read.roll = r(); read.chance = V().SLOT_CHANCE;
    var fires = read.roll < V().SLOT_CHANCE;
    // The Vote is a duty, not a chance: the next event after the post falls vacant.
    if (PC.officers.votePending(state) && !v.voteDone) { v.voteDone = true; read.officer = "vo_vote"; return { card: { id: "vo_vote" } }; }
    if (!fires) { read.quiet = true; return { quiet: true }; }
    // An event that goes ahead of the others when its moment has come (Burial at Sea).
    var duty = V().written.filter(function (e) { return e.forced && eligible(state, v, e); })[0];
    if (duty) { read.event = duty.id; return { card: { id: duty.id } }; }
    // The storm check: once a voyage (one a hunt trip).
    if (!v.stormChecked) {
      v.stormChecked = true;
      var p = stormChance(state, v), sr = r();
      read.storm = { chance: p, roll: sr };
      var hit = sr < p;
      if (hit && v.read && v.read.outcome === "clean") { var again = r(); read.storm.redraw = again; hit = again < p; }
      if (hit) { read.event = stormEvent(state, v, r); return { card: { id: read.event } }; }
    }
    // The encounter check (voyages only; hunt legs roll ships in batches).
    if (v.mode === "voyage") {
      var enc = encounter(state, v, r, read);
      if (enc) return { card: enc };
    }
    // Officer events: one roll a voyage (25%), only when a trigger is met.
    if (!v.officerRolled) {
      v.officerRolled = true;
      var oc = officerCard(state, v, V().officerAtSea);
      read.officerChance = oc ? V().OFFICER_CHANCE : 0;
      if (oc && r() < V().OFFICER_CHANCE) { read.officer = oc.id; return { card: oc }; }
    }
    // The general pool.
    var pool = generalPool(state, v);
    read.weights = pool;
    if (!Object.keys(pool).length) { read.quiet = true; return { quiet: true }; }
    var id = PC.npcs.weighted(r, pool);
    read.event = id;
    return { card: { id: id } };
  }

  // Pirate hunters at half the batch chance, on the zone's faction (§44.8);
  // then other ships (the prize pipeline without the hunter and density
  // steps): a pirate engages first at Even or better for her.
  function encounter(state, v, r, read) {
    var ch = PC.huntGen.hunterChances(state, v.waters);
    var f = v.zone === "south" ? "Frisia" : "Avalon";
    var ph = (ch[f] || 0) / 2;
    read.hunter = { chance: ph };
    if (r() < ph) return { id: "ve_s02", flag: f };
    read.ship = { chance: V().ENCOUNTER_CHANCE };
    if (r() < V().ENCOUNTER_CHANCE) return { encounter: "ship" };
    return null;
  }

  // ---- Running a voyage ---------------------------------------------------------------------

  function newRun(state, base) {
    state.world.veSeq = (state.world.veSeq || 0) + 1;
    return Object.assign({ key: "ve" + state.world.veSeq, i: 0, readout: [], events: [], stormChecked: false, officerRolled: false, cur: null, pending: false, refund: 0 }, base);
  }

  // Called by PC.world.sail: one slot per AP. v carries from, to, ap,
  // lines and chips; we add slots and the Read Weather roll.
  function voyage(state, v) {
    if (PC.voyageEvents.off) return null; // the older tests sail without events
    var zone = PC.world.zoneOf(v.to);
    Object.assign(v, newRun(state, {}), v);
    v.mode = "voyage"; v.zone = zone; v.waters = zone; v.slots = Math.max(0, v.ap);
    var o = PC.world.place(v.from), d = PC.world.place(v.to);
    v.northbound = !!(o && d && d.x < o.x);
    if (PC.weather && v.slots) {
      v.read = PC.weather.autoRead(state, zone, [state.world.seed, stamp(state), v.key, "read"].join("|"));
      v.readChip = { icon: "dsea", text: "Read Weather: " + v.read.outcome + " · " + PC.weather.badge(v.read.outlook), ink: v.read.outcome === "setback" ? "mid" : null };
      v.chips.push(v.readChip);
      v.readAt = v.lines.length; // 3-34: shown above the passage lines
    }
    state.voyage = v;
    v.sync = true; run(state, v); v.sync = false;
  }

  // A hunt leg (§44.2): one slot out or back, from a port.
  function huntLeg(state, game, dir) {
    if (PC.voyageEvents.off) return null;
    if (PC.node.isOcean(game.home)) return null;
    var v = newRun(state, { mode: "leg", dir: dir, from: game.home, to: game.home, ap: 1, slots: 1, zone: game.waters, waters: game.waters,
      lines: [], chips: [], read: game.readWeather || null, stormChecked: !!game.stormChecked, officerRolled: !!game.officerRolled, game: game.key, home: game.home });
    state.voyage = v;
    v.sync = true; run(state, v); v.sync = false;
    game.officerRolled = game.officerRolled || v.officerRolled;
    game.stormChecked = game.stormChecked || v.stormChecked;
    return v;
  }

  // After an escape on his own ship (3-35): one mandatory card before the
  // ocean node, with the new officer if one came out of the cell.
  function afterEscape(state, sea, officerId) {
    if (PC.voyageEvents.off) return null;
    var v = newRun(state, { mode: "escape", from: sea, to: sea, ap: 0, slots: 0, zone: PC.world.zoneOf(sea), waters: PC.world.zoneOf(sea), lines: [], chips: [] });
    state.voyage = v;
    openCard(state, v, { id: officerId ? "ve_escape_officer" : "ve_escape_crew", officer: officerId || null });
    v.pending = true;
    state.current = { screen: "event" };
    return v;
  }

  function run(state, v) {
    while (v.i < v.slots) {
      var slot = drawSlot(state, v);
      v.i += 1;
      if (slot.quiet) { var pl = passage(state, v); if (pl) v.lines.push(pl); continue; }
      openCard(state, v, slot.card);
      if (v.cur) { v.pending = true; state.current = { screen: "event" }; return; }
    }
    v.pending = false;
    finish(state, v);
  }

  function openCard(state, v, card) {
    if (card.encounter) { v.cur = { encounter: card.encounter, phase: "choose" }; sightShip(state, v); return; }
    var e = byId(card.id);
    if (!e) return;
    if (e.trigger) noteOfficerEvent(state);
    // A Pressure-triggered event opens Strike First (§24.13; M9 PR 2).
    if (e.grumbling && (state.crew.pressure || 0) >= 1 && PC.mutiny) PC.mutiny.noteWarning(state);
    if (e.trigger === "qmOpinion") state.used.qmOpinion = stamp(state);
    if (card.officer) {
      var o = (state.officers || []).filter(function (x) { return x.id === card.officer; })[0];
      if (o) { o.done = o.done || {}; o.done[e.trigger] = true; }
    }
    v.cur = { id: e.id, officer: card.officer || null, flag: card.flag || null, phase: isWritten(e) ? "choose" : "placeholder" };
    // One opening of several, among those that fit.
    if (e.openings) {
      var fit = e.openings.filter(function (o) { return test(state, v, o.when); });
      v.cur.opening = e.openings.indexOf(fit[Math.floor(rnd(state, v, "opening" + v.i)() * fit.length)]);
    }
    prepare(state, v, e);
    if (e.vote) { v.cur.phase = "vote"; }
    v.events.push(e.id);
    var cd = (state.world.veCooldown = state.world.veCooldown || {});
    cd[e.id] = seasonIndex(state);
    if ((e.when || {}).once) (state.world.veOnce = state.world.veOnce || {})[e.id] = true;
    if (e.storm) {
      state.flags.firstStormSeen = state.flags.firstStormSeen || "pending";
      (state.world.stormSeen = state.world.stormSeen || {})[v.zone] = stamp(state);
    }
  }
  // What an event settles before its first page: a ship that gives up to him with her
  // hold, a stolen item, what's in an empty ship's hold, the clothes he bought.
  function prepare(state, v, e) {
    var P = e.prepare, cur = v.cur, r = rnd(state, v, "prepare" + v.i);
    if (!P) return;
    if (P.ships) { cur.held = fleetOf(state, v, r, P).ships; cur.held.forEach(function (s) { s.loot = PC.huntGen.rollLoot(state, s, r); s.loot.item = null; s.loot.captives = 0; }); }
    if (P.item) { var S = spareItems(state), n = S.length ? S[Math.floor(r() * S.length)] : null; if (n) { PC.items.lose(state, n); cur.item = n; } }
    if (P.find) {
      var k = r() < 0.5 ? "bulk" : "fine", G = PC.data.hunt.GOODS[v.zone === "south" ? "Frisia" : "Avalon"][k], x = P.find[k];
      cur.find = { good: G[Math.floor(r() * G.length)], n: x[0] + Math.floor(r() * (x[1] - x[0] + 1)) };
    }
    if (P.clothes) { cur.item = state.flags.newClothes || "Gentleman's Coat"; delete state.flags.newClothes; }
  }
  // "Rice" is rice in a sentence, but Scotch whisky keeps its capital.
  function lowerGood(g) { return /^(Scot|Frisian|French|Bengali|Burgundian|Ming|Nassau|Abyssinian)/.test(g) ? g : g.charAt(0).toLowerCase() + g.slice(1); }
  function holdWords(s) {
    var L = s && s.loot, out = L ? Object.keys(L.goods).map(function (g) { return plural(L.goods[g], "unit") + " of " + lowerGood(g); }) : [];
    if (L && L.treasure) out.push(plural(L.treasure, "piece") + " of treasure");
    if (L && L.provisions) out.push(plural(L.provisions, "lot") + " of provisions");
    return out.length > 1 ? out.slice(0, -1).join(", ") + " and " + out[out.length - 1] : out[0] || "nothing worth the trouble";
  }
  // A ship met at sea: who she is, whether she comes for him, and the opening line.
  function sightShip(state, v) {
    var cur = v.cur, O = V().encounters.ship.openings;
    cur.grp = PC.huntGen.sighting(state, v.waters, rnd(state, v, "encounter" + v.i));
    cur.condition = conditionFor(state, v);
    var first = PC.meters.attacksFirst(state, cur.grp, rnd(state, v, "attack-first" + v.i));
    cur.first = first || (PC.hunt.comesFirst(state, cur.grp, cur.condition) ? "odds" : null);
    cur.opening = Math.floor(rnd(state, v, "opening" + v.i)() * O.length);
  }
  function pirateComes(cur) { return cur.first === "odds" || cur.first === "pirate"; }
  function conditionFor(state, v) { return PC.weather ? PC.weather.rollCondition(state, v.zone, [state.world.seed, stamp(state), v.key, "enc-cond"].join("|")) : "Fair"; }
  // Where he is in the event: its own page, or one of its steps.
  function page(cur) { var e = byId(cur.id); return cur.step ? e.steps[cur.step] : e; }
  function choicesOf(state, pg) {
    if (pg.build !== "loosen") return pg.choices || [];
    // Every term he could loosen now (§26.6).
    var out = [];
    PC.data.articles.SLOTS.forEach(function (s) {
      if (s.noGreed) return;
      s.options.forEach(function (o) {
        if (PC.articles.amendCheck(state, s.id, o.id).ok) out.push({ label: s.name + ": " + o.label + ". " + o.text + ".", result: { text: pg.done, fx: [{ amend: [s.id, o.id] }] } });
      });
    });
    return out;
  }

  // The passage line for a quiet slot (§44 appendix §2): by outlook, then
  // zone and season; never the same line twice in a row.
  function passage(state, v) {
    var o = outlookOf(state, v), s = seasonName(state);
    var fits = V().passage.filter(function (p) {
      var w = p.when || {};
      return (!w.outlook || w.outlook === o) && (!w.zone || w.zone === v.zone) && (!w.season || w.season === s);
    });
    var last = state.world.lastPassage;
    var pool = fits.filter(function (p) { return p.text !== last; });
    if (!pool.length) pool = fits;
    var r = rnd(state, v, "passage" + v.i);
    var line = pool[Math.floor(r() * pool.length)];
    state.world.lastPassage = line ? line.text : null;
    return line ? line.text : null;
  }

  // The run is done. During the first, synchronous run (v.sync) the
  // caller goes on itself: world.sail arrives, hunt.start starts its batch.
  function finish(state, v) {
    state.world.lastReadout = v.readout;
    if (v.mode === "voyage") {
      // The sore flag lasts until the next voyage ends (§44.9).
      state.flags.soreFlag = false; state.flags.soreGotAway = null; delete state.flags.newClothes; // the first voyage only
      if (v.refund) { state.ap.left = Math.min(state.ap.max, state.ap.left + v.refund); v.refund = 0; }
      v.events.forEach(function (id) { var e = byId(id); if (e) v.chips.push({ icon: "dsea", text: "At sea: " + e.name }); });
      v.events = [];
      v.pending = false;
      if (v.sync) return;
      if (state.gameOver) { state.voyage = null; PC.summary.end(state); return; }
      PC.world.arriveFrom(state, v);
      return;
    }
    if (v.mode === "aside") { state.voyage = v.prev || null; state.current = { screen: "minigame" }; if (v.then) PC.hunt.carryOn(state, state.minigame); return; }
    state.voyage = null;
    if (v.mode === "leg") { PC.hunt.afterLeg(state, v); return; }
    if (v.mode === "escape") { state.current = { screen: "node" }; return; }
    if (v.mode === "port") {
      if (state.gameOver) { PC.summary.end(state); return; }
      state.current = { screen: "node" };
      var nx = PC.node.nextQueued(state);
      if (nx) PC.scenes.enterScene(state, nx);
    }
  }

  // ---- The card the screen shows -----------------------------------------------------------

  function tokens(state, v, text, ctx) {
    ctx = ctx || {};
    var o = ctx.officer || null;
    var warmOf = function (want) {
      var x = aboard(state).filter(function (a) { return want.indexOf(warmth(a)) >= 0; })[0];
      return x ? oName(x) : "one of the hands";
    };
    var q = qm(state), cur = v.cur || {};
    var fills = {
      "Quartermaster": q ? (q.first ? oName(q) : q.full) : "One of the hands",
      "Mentor": mentor(state) ? oName(mentor(state)) : "One of the old hands",
      "Name": oName(o), "A": oName(o),
      "Ship Name": ctx.gotAway || state.ship.name, "Ship": state.ship.name,
      "Node": PC.world.placeName(v.to === "hatteras" || v.to === "bahama" ? v.from : v.to).replace(/^the /, ""),
      "full item name": cur.item, "item": cur.item ? shortNoun(cur.item) : null, "an item": cur.item ? (plural_(shortNoun(cur.item)) ? "" : /^[aeiou]/.test(shortNoun(cur.item)) ? "an " : "a ") + shortNoun(cur.item) : null, "her hold": holdWords((cur.held || [])[0]),
      "find": cur.find ? cur.find.n + " crates of " + lowerGood(cur.find.good) : null, "ship type": cur.shipType || null, "place": cur.place || null,
      "Wreck Ship": "Santa Clara",
      "Prize Ship": (function (p) { return p ? p.name || p.cls : ""; })((state.fleet || []).filter(function (x) { return x.kind === "prize" && !x.out; })[0]),
      "She": petCat(state) && !petShe(state, petCat(state)) ? "He" : "She", "she": petCat(state) && !petShe(state, petCat(state)) ? "he" : "she",
    };
    var t = String(text || "").replace(/\[Officer:([^\]]+)\]/g, function (m, k) {
      if (k === "warm") return warmOf(["warm"]);
      if (k === "warm or neutral") return warmOf(["warm", "neutral"]);
      var byT = ofType(state, k) || hasVoice(state, k) || (k === "Devout" ? chaplain(state) : null);
      if (byT) return oName(byT);
      if (k === "Navigator") return fills.Mentor;
      if (k === "Carpenter") return fills.Quartermaster;
      if (k === "Shanty-Singer") return warmOf(["warm", "neutral"]);
      return "one of the hands";
    }).replace(/\[([A-Za-z ]+)\]/g, function (m, k) { return fills[k] != null ? fills[k] : m; });
    // A woman officer's pronouns (§33.3.12).
    var who = o || (/\{qm\./.test(t) ? q : null);
    var fem = who && who.gender === "f";
    t = t.replace(/\{(?:qm|officer)\.(He|he|His|his|Him|him)\}/g, function (m, f) {
      var map = { He: fem ? "She" : "He", he: fem ? "she" : "he", His: fem ? "Her" : "His", his: fem ? "her" : "his", Him: fem ? "Her" : "Him", him: fem ? "her" : "him" };
      return map[f];
    });
    // {it|them}: after an item that's one thing or a pair.
    var many = cur.item ? plural_(shortNoun(cur.item)) : false;
    t = t.replace(/\{([^|{}]*)\|([^|{}]*)\}/g, function (m, a, b) { return many ? b : a; });
    // {his:Gunner}: the pronoun of whoever [Officer:Gunner] turned out to be.
    t = t.replace(/\{(He|he|His|his|Him|him):([^}]+)\}/g, function (m, f, k) {
      var x = ofType(state, k) || hasVoice(state, k) || (k === "Devout" ? chaplain(state) : k === "Navigator" ? mentor(state) : k === "Carpenter" ? q : null);
      return x && x.gender === "f" ? { He: "She", he: "she", His: "Her", his: "her", Him: "Her", him: "her" }[f] : f;
    });
    if (fem && o) t = t.replace(/\b(he|his|him|He|His|Him|himself)\b/g, function (w) { return { he: "she", his: "her", him: "her", He: "She", His: "Her", Him: "Her", himself: "herself" }[w]; });
    t = t.replace(/(^|\.\s+|"\s*)one of the hands/g, function (m, a) { return a + "One of the hands"; });
    return PC.text.render(t, state);
  }

  function choiceShown(state, v, c) {
    var s = c.shows || {};
    if (s.minAp && v.ap < s.minAp) return false;
    if (s.sweeps && !(PC.weather && PC.weather.hasSweeps(state.ship.type))) return false;
    if (s.storesUnopened && PC.crew.usedThisSeason(state, "stores")) return false;
    if (s.low && !grumbleLow(state)) return false;
    if (s.test && !test(state, v, s.test)) return false;
    if (s.tag && (state.captain.tags || []).indexOf(s.tag) < 0) return false;
    return true;
  }

  function checkOf(state, v, c) {
    if (!c.check) return null;
    var ch = c.check, dr = ch.dr, extra = [];
    if (ch.foulDr != null && outlookOf(state, v) === "Foul") dr = ch.foulDr;
    if (ch.drIf && test(state, v, ch.drIf.test)) dr = ch.drIf.dr;
    if (ch.gunnerDr != null && ofType(state, "Gunner")) dr = ch.gunnerDr;
    if (ch.smallShip && (state.ship.size || 1) <= 2) extra.push({ label: "A small ship", value: ch.smallShip });
    if (ch.type === "Ride Out Storm") {
      if (v.read && (v.read.outcome === "clean" || v.read.outcome === "partial")) extra.push({ label: "Read Weather", value: 1 });
      if (aboard(state).some(function (o) { return o.type === "Navigator" && (o.level || 1) >= 2; })) extra.push({ label: "Navigator", value: 1 });
      if (hasVoice(state, "Old Salt")) extra.push({ label: "Old Salt aboard", value: 1 });
    }
    return { type: ch.type, dr: dr, stat: ch.stat, stat2: ch.stat2, extra: extra };
  }

  // What a roll in this event is made under.
  function conditionsOf(e) { return e.storm ? ["Storm"] : e.cat === "uncanny" ? ["Uncanny"] : []; }

  function view(state) {
    var v = state.voyage;
    if (!v || !v.cur) return null;
    var cur = v.cur;
    var where = v.mode === "port" ? PC.world.placeName(v.to) : v.mode === "escape" ? "At sea" : v.mode === "leg" || v.mode === "aside" ? "At sea · " + PC.data.hunt.WATERS[v.waters].name : "At sea · bound for " + PC.world.placeName(v.to);
    var out = { where: where, phase: cur.phase, mode: v.mode, slot: v.i, slots: v.slots };
    if (cur.encounter) {
      var E = V().encounters[cur.encounter];
      out.title = E.name; out.reg = E.reg; out.encounter = cur.encounter; out.comes = pirateComes(cur);
      out.text = tokens(state, v, out.comes ? E.pirate : E.openings[cur.opening || 0], {});
      if (cur.phase === "result") out.result = cur.result;
      return out;
    }
    var e = byId(cur.id), ctx = ctxOf(state, v);
    out.id = e.id; out.reg = e.reg || e.id; out.title = e.name; out.group = e.group;
    if (cur.phase === "placeholder") { out.text = "PLACEHOLDER (" + e.name + "): " + e.placeholder; return out; }
    if (cur.phase === "vote") return voteView(state, v, e, out);
    var pg = page(cur), setup = e.id === "ve_c01_grumbling" && state.flags.soreGotAway ? e.setupGotAway : cur.opening != null && !cur.step ? e.openings[cur.opening].text : pg.setup;
    if (pg.name) out.title = pg.name;
    out.conditions = conditionsOf(e);
    out.said = cur.said && (cur.said.text || cur.said.chips.length || cur.said.approval.length) ? cur.said : null; // what he just did, above the page it led to
    out.text = tokens(state, v, textOf(state, v, setup), ctx);
    if (e.trigger === "fear" && ctx.officer) out.text = tokens(state, v, "[Name]: \"" + V().fearLines[e.fear] + "\"", ctx) + "\n\n" + out.text;
    (cur.step ? [] : e.variants || []).forEach(function (x) {
      if (x.when.firstStorm && state.flags.firstStormSeen === "pending") out.text += "\n\n" + tokens(state, v, x.text, ctx);
      if (x.when.voice && hasVoice(state, x.when.voice)) out.text += "\n\n" + tokens(state, v, x.text, ctx);
    });
    if (cur.phase === "result") { out.result = cur.result; return out; }
    out.choices = choicesOf(state, pg).map(function (c, i) {
      if (!choiceShown(state, v, c)) return null;
      var label = c.labelBy ? c.labelBy[(state.articles && state.articles.terms.quarrels) || "captains_judgment"] : c.label;
      var lock = null;
      if (c.cost && c.cost.purse && state.money.purse < c.cost.purse) lock = "Needs " + c.cost.purse + " gold in your purse";
      if (c.needsPurse && state.money.purse < c.needsPurse) lock = "Needs " + c.needsPurse + " gold in your purse";
      if (c.needsAp && state.ap.left < c.needsAp) lock = "Needs an action";
      if (c.cost && c.cost.crew && state.money.crew < c.cost.crew) lock = "Needs " + c.cost.crew + " crew gold";
      if (c.needsGuns && state.ship.guns < c.needsGuns) lock = "Needs " + plural(c.needsGuns, "gun");
      if (c.needsBerth && !PC.crew.berths(state)) lock = "No free berths";
      return { index: i, label: tokens(state, v, textOf(state, v, label), ctx), check: checkOf(state, v, c), lock: lock, asked: asked(cur, i), warn: c.warn || null,
        breach: breaches(state, c), meta: (breaches(state, c) ? "Breaks your Lenient Articles." : null), cost: c.cost && c.cost.purse ? c.cost.purse + " purse gold" : c.cost && c.cost.crew ? c.cost.crew + " crew gold" : null };
    }).filter(Boolean);
    return out;
  }

  function breaches(state, c) { return !!(c.breachIf && state.articles && state.articles.terms.discipline === c.breachIf); }
  function asked(cur, i) { return (cur.asked || []).indexOf((cur.step || "") + ":" + i) >= 0; }

  function ctxOf(state, v) {
    var cur = v.cur || {};
    var o = cur.officer ? (state.officers || []).filter(function (x) { return x.id === cur.officer; })[0] : null;
    return { officer: o, gotAway: state.flags.soreGotAway || null, low: grumbleLow(state) };
  }

  function voteView(state, v, e, out) {
    var cur = v.cur;
    out.text = tokens(state, v, e.setup, {});
    if (!cur.vote) {
      out.candidates = PC.officers.voteScores(state, null).map(function (x) { return { id: x.id, name: x.name }; });
      out.voteStep = "pre";
    } else if (!cur.reacted) {
      out.voteStep = "result";
      out.winner = cur.vote.winner;
      out.text = "The crew gathers to elect a new Quartermaster. After deliberating for some time, they select " + cur.vote.winner + " to represent their interests.";
      out.reactions = Object.keys(V().voteReact).map(function (k) { return { id: k, label: V().voteReact[k].label }; });
    } else {
      out.voteStep = "done"; out.result = cur.result;
    }
    return out;
  }

  // ---- Choosing -------------------------------------------------------------------------

  function choose(state, index, opts) {
    var v = state.voyage;
    if (!v || !v.cur || v.cur.phase !== "choose") throw new Error("Nothing to choose.");
    var e = byId(v.cur.id), c = choicesOf(state, page(v.cur))[index], ctx = ctxOf(state, v);
    if (!c || !choiceShown(state, v, c)) throw new Error("No such choice.");
    var shut = view(state).choices.filter(function (x) { return x.index === index; })[0].lock;
    if (shut) throw new Error(shut + ".");
    if (c.cost && c.cost.purse) { if (state.money.purse < c.cost.purse) throw new Error("Not enough in your purse."); state.money.purse -= c.cost.purse; }
    if (c.cost && c.cost.crew) state.money.crew -= c.cost.crew;
    var res = { label: tokens(state, v, c.labelBy ? c.labelBy[(state.articles && state.articles.terms.quarrels) || "captains_judgment"] : textOf(state, v, c.label), ctx), approval: c.approval || [], chips: [], text: "" };
    // What it cost and from which pot, on every result (Playtest Pins 0.10, 2-10).
    if (c.cost && c.cost.purse) res.chips.push({ icon: "gold", text: "Paid " + c.cost.purse + " gold from your purse", ink: "bad" });
    if (c.cost && c.cost.crew) res.chips.push({ icon: "gold", text: "Paid " + c.cost.crew + " crew gold", ink: "bad" });
    if (c.bottle) return bottle(state, v, e, c, res);
    var outcome = null, branch;
    if (c.check) {
      var key = [state.world.seed, stamp(state), v.key, e.id, "check"].concat(v.cur.step ? [v.cur.step] : [], index).join("|");
      var r = PC.checks.resolve(state, checkOf(state, v, c), key, { conditions: conditionsOf(e) });
      outcome = r.outcome; res.roll = { dice: r.dice, edge: r.assessment.edge, total: r.total };
      branch = c[outcome];
    } else branch = c.result;
    res.outcome = outcome || "result";
    if (branch.mem) (v.cur.mem = v.cur.mem || {})[branch.mem] = true;
    res.text = tokens(state, v, textOf(state, v, branch.text), ctx);
    if (c.spendAp) { state.ap.left = Math.max(0, state.ap.left - c.spendAp); res.chips.push({ icon: "ap", text: plural(c.spendAp, "action") }); }
    applyAll(state, v, branch.fx || [], res, ctx);
    // Breaking the Articles costs the same every time (§26.7).
    if (breaches(state, c)) { res.chips.push({ icon: "cond", text: "You broke the Articles", ink: "bad" }); applyOne(state, v, { morale: -20 }, res, {}, null); applyOne(state, v, { pressure: 2 }, res, {}, null); }
    if (e.storm) state.flags.firstStormSeen = true;
    // Foundering (§44.7): the Hurricane at Sea's setback breaks her up; a
    // second setback, she founders.
    if (c.founderSecond) { if (outcome === "setback") founder(state, v, res); }
    // A question leaves him where he was; an answer can lead to another page. Either
    // way what happened stands above it. Otherwise the result is a page of its own.
    if (c.info || branch.to) {
      if (c.info && !asked(v.cur, index)) (v.cur.asked = v.cur.asked || []).push((v.cur.step || "") + ":" + index);
      if (branch.to) v.cur.step = branch.to;
      v.cur.said = res;
    } else {
      v.cur.phase = "result";
      v.cur.result = res;
    }
    if (branch.fight) { res.fight = branch.fight; if (!res.text) { PC.state.addLog(state, "At sea: " + e.name + " — " + res.label + "."); launch(state, res.fight); return res; } }
    PC.state.addLog(state, "At sea: " + e.name + " — " + res.label + (outcome ? " (" + outcome + ")" : "") + ".");
    return res;
  }

  function bottle(state, v, e, c, res) {
    var r = rnd(state, v, "bottle");
    var d = 1 + Math.floor(r() * 6);
    var used = (state.world.bottleUsed = state.world.bottleUsed || {});
    var key = d <= 2 ? "wreck" : d === 3 ? "love" : d === 4 ? "fool" : d === 5 ? "map" : "plea";
    if ((state.world.veOnce || {}).ve_d01) used.plea = true; // the castaway has been found
    if (used[key]) key = ["love", "fool", "wreck", "map", "plea"].filter(function (k) { return !used[k]; })[0] || "fool";
    used[key] = true;
    var R = e.results[key];
    res.text = tokens(state, v, R.text, {});
    if (R.check) {
      var rr = PC.checks.resolve(state, R.check, [state.world.seed, stamp(state), v.key, "bottle-map"].join("|"), { conditions: [] });
      res.outcome = rr.outcome; res.roll = { dice: rr.dice, edge: rr.assessment.edge };
      res.text += "\n\n" + R[rr.outcome].text;
      applyAll(state, v, R[rr.outcome].fx, res, {});
    } else {
      res.outcome = "result";
      applyAll(state, v, (R.fx || []).concat(c.bottle === "aloud" ? (R.aloud || []) : []), res, {});
    }
    v.cur.phase = "result"; v.cur.result = res;
    return res;
  }

  // The Vote (§25.9, §25.15): speak for a candidate or stay out of it, then
  // react to the result.
  function vote(state, speakFor) {
    var v = state.voyage;
    if (!v || !v.cur || v.cur.phase !== "vote" || v.cur.vote) throw new Error("Not the moment for that.");
    var r = PC.officers.runVote(state, speakFor || null, [state.world.seed, stamp(state), v.key, "vote"].join("|"));
    v.cur.vote = { winner: (r.winner.first + " " + (r.winner.last || "")).trim(), winnerId: r.winner.id, spokeFor: speakFor || null };
    return v.cur.vote;
  }
  function voteReact(state, id) {
    var v = state.voyage, R = V().voteReact[id];
    if (!v || !v.cur || !v.cur.vote || v.cur.reacted || !R) throw new Error("Not the moment for that.");
    var res = { label: R.label, approval: R.approval, chips: [], text: R.text, outcome: "result" };
    var w = (state.officers || []).filter(function (o) { return o.id === v.cur.vote.winnerId; })[0];
    applyAll(state, v, R.fx, res, { winner: w });
    v.cur.reacted = true; v.cur.result = res;
    return res;
  }

  // Continue after a result or a placeholder card: the voyage runs on.
  function next(state, pot) {
    var v = state.voyage;
    if (!v) return;
    // Gold he can keep or share (one result, one answer): the crew's unless he says so.
    var won = v.cur && v.cur.result && v.cur.result.potGold;
    if (won) { state.money[pot === "purse" ? "purse" : "crew"] += won; v.cur.result.potGold = 0; }
    if (v.cur && v.cur.result && v.cur.result.fight) { launch(state, v.cur.result.fight); return; }
    v.cur = null;
    if (v.ashore) { ashore(state, v); return; }
    if (state.gameOver) { v.slots = v.i; }
    run(state, v);
  }

  // An event in the middle of a hunt, with the hunt waiting (The Captive). then: the
  // hunt goes on with its next sighting when it's over.
  function aside(state, id, o) {
    var g = state.minigame, v = newRun(state, { mode: "aside", from: g.home, to: g.home, ap: 1, slots: 0, zone: g.waters, waters: g.waters, lines: [], chips: [], prev: state.voyage || null, then: !!o.then });
    state.voyage = v; state.current = { screen: "event" };
    openCard(state, v, { id: id });
    Object.assign(v.cur, o.cur || {});
    v.pending = true;
    return v;
  }
  // 5% after a boarding, with some of her crew alive to keep quiet about it, once a game.
  function captiveAboard(state, game) {
    var b = game.battle, e = byId("ve_s12");
    if (PC.voyageEvents.off || !e || game.swept || game.event || game.script || (state.world.veOnce || {})[e.id]) return null;
    game.swept = true;
    var x = b.enemies.filter(function (s) { return b.captured.indexOf(s.id) >= 0 && s.boarded && s.crew > 0 && !s.wanted && !s.bounty; })[0];
    if (!x || PC.rng.fromKey([state.world.seed, game.key, b.enemies[0].id, "captive"].join("|"))() >= V().CAPTIVE_CHANCE) return null;
    return aside(state, e.id, { cur: { shipType: x.cls.toLowerCase() } });
  }

  // ---- The season's turn ---------------------------------------------------------------
  // The cabin boy grows up; Superstitious officers cool while he carries something uneasy.
  function season(state, out) {
    var since = state.world.hiddenTagSince || {}, W = state.world;
    var boy = ["Cabin Boy, welcomed", "Cabin Boy, put to work"].filter(function (t) { return since[t] != null; })[0];
    if (boy && !W.cabinBoyGrown && seasonIndex(state) - since[boy] >= V().CABIN_BOY_SEASONS && PC.crew.berths(state) > 0) {
      W.cabinBoyGrown = true; PC.crew.addHands(state, "Able", 1); out.lines.push(V().lines.cabinBoy); out.chips.push({ icon: "officer", text: "1 Able hand joins", ink: "good" });
    }
    if (PC.items.uneasy(state).length) aboard(state).forEach(function (o) { if (o.voice === "Superstitious" || o.secondary === "Superstitious") points(state, o, -2); });
  }
  if (PC.world && PC.world.hook) PC.world.hook("afterTurn", season);

  // ---- Encounters -------------------------------------------------------------------------

  // Meet the ship: the hunt's scouting card and battle, run as a hunt game
  // with no batches; when it ends, the voyage runs on (PC.hunt).
  function meet(state, pass) {
    var v = state.voyage, cur = v && v.cur;
    if (!cur || !cur.encounter) throw new Error("No ship to meet.");
    if (pass) {
      if (pirateComes(cur)) throw new Error("She's coming for you.");
      cur.phase = "result";
      cur.result = { label: "Let her pass.", text: V().encounters.ship.pass, approval: ["Caution"], chips: [], outcome: "result" };
      return null;
    }
    if (!cur.grp) sightShip(state, v); // a save from before build 0.17's PR 5
    v.cur = null;
    return PC.hunt.startEncounter(state, cur.grp, { voyage: v.key, waters: v.waters, condition: cur.condition, home: v.from, first: cur.first });
  }

  // ---- Battles from an event (build 0.17, PR 5) ---------------------------------------
  // A fight is plain data on a result (`fight`):
  //   ships: [{ cls (or trade: true, a merchant's class by the year), role, flag
  //     ("zone" for the waters' own), n, crew and guns (numbers, or a share of her
  //     most), level (loot), hold (goods), contraband, neverRuns, warship }]
  //   range · first (she fires first) · shaken · board (a boarding and nothing else) ·
  //   hold (he decides about the ships afterwards) · storm · clear (never fog or a
  //   storm) · hunter (a pirate hunter, on the ordinary page with Fight or Run) ·
  //   settle (no fight: the ships held so far, or these, go to the prize screen) ·
  //   then: { won, lost, fled }: a page's id, another fight ({ fight }), or { text, fx }.
  function fleetOf(state, v, r, f) {
    var zone = v.zone === "south" ? "Frisia" : "Avalon", out = [];
    f.ships.forEach(function (d) {
      var flag = d.flag === "zone" ? zone : d.flag;
      if (d.warship) { out = out.concat(PC.huntGen.sighting(state, v.waters, r, { kind: "warship", flag: flag }).ships); return; }
      for (var i = 0; i < (d.n || 1); i++) {
        var cls = d.cls || PC.npcs.weighted(r, PC.data.hunt.TYPES.Trade[PC.huntGen.yearOf(state)]), s = PC.huntGen.makeShip(state, { cls: cls, role: d.role, flag: flag }, r);
        var pick = function (x, max) { return Math.max(1, Math.round((x[0] + r() * (x[1] - x[0])) * (x[1] <= 1 ? max : 1))); };
        if (d.crew) s.crew = s.startCrew = pick(d.crew, s.crewMax);
        if (d.guns) s.guns = Math.min(s.gunsMax, pick(d.guns, s.gunsMax));
        if (d.level != null) s.lootLevel = d.level;
        ["hold", "contraband", "neverRuns", "lootRole", "captain"].forEach(function (k) { if (d[k]) s[k] = d[k]; });
        out.push(s);
      }
    });
    return { ships: out, shape: out.length > 1 ? "convoy" : "single", hunter: false };
  }
  function launch(state, f) {
    var v = state.voyage, cur = v.cur, n = (v.fights = (v.fights || 0) + 1), r = rnd(state, v, "fight" + n);
    var cond = f.storm ? "Storm" : conditionFor(state, v);
    if (f.clear && (cond === "Fog" || cond === "Storm")) cond = "Fair";
    var o = { voyage: v.key, waters: v.waters, condition: cond, home: v.from, range: f.range, first: f.first, shaken: f.shaken, board: f.board, hold: f.hold, surrender: !!f.settle };
    v.fight = { cur: cur, then: f.then || {}, hunt: state.minigame || null }; // on a hunt's way out or home, the hunt waits
    v.cur = null;
    if (f.hunter) { delete o.first; return PC.hunt.startEncounter(state, PC.huntGen.sighting(state, v.waters, r, { kind: "hunter", flag: cur.flag || undefined }), Object.assign(o, { first: null })); }
    var grp = f.settle === "held" ? { ships: cur.held || [], shape: "single", hunter: false } : fleetOf(state, v, r, f);
    if (f.settle === "held") cur.held = [];
    return PC.hunt.startEvent(state, grp, o);
  }
  // The battle is over: back to the event it came from, or on with the voyage.
  function resume(state, game) {
    var v = state.voyage;
    if (!v) return;
    state.current = { screen: "event" };
    var F = v.fight, to = F && game ? F.then[game.outcome] || (game.outcome === "fled" ? F.then.lost : null) : null;
    v.fight = null;
    if (F && F.hunt) state.minigame = F.hunt;
    if (!to) { run(state, v); return; }
    var cur = (v.cur = F.cur);
    cur.held = (cur.held || []).concat(game.held || []);
    cur.said = null; cur.result = null;
    if (to.fight) { launch(state, to.fight); return; }
    if (typeof to === "string") { cur.step = to; cur.phase = "choose"; return; }
    var res = { label: "", text: tokens(state, v, textOf(state, v, to.text), ctxOf(state, v)), approval: [], chips: [], outcome: "result" };
    applyAll(state, v, to.fx || [], res, ctxOf(state, v));
    cur.phase = "result"; cur.result = res;
  }

  // ---- Effects ----------------------------------------------------------------------------

  function legLots(state, legs) { return Math.round(PC.world.headsAtSea(state) / 5 * legs); }

  function loseCrew(state, n) {
    var c = state.crew, lost = 0;
    PC.data.economy.TIER_ORDER.forEach(function (t) { var k = Math.min(n - lost, c.tiers[t] || 0); if (k > 0) { c.tiers[t] -= k; c.count -= k; lost += k; } });
    PC.crew.noteDead(state, lost);
    return lost;
  }
  function wound(state, n) {
    var c = state.crew, done = 0;
    c.woundedTiers = c.woundedTiers || {};
    PC.data.economy.TIER_ORDER.forEach(function (t) { var k = Math.min(n - done, c.tiers[t] || 0); if (k > 0) { c.tiers[t] -= k; c.count -= k; c.wounded = (c.wounded || 0) + k; c.woundedTiers[t] = (c.woundedTiers[t] || 0) + k; done += k; } });
    return done;
  }

  // Goods and treasure only (never the food), the cheapest first. Returns the plan taken.
  function takeCargo(state, share) {
    var food = state.provisions;
    state.provisions = 0;
    var plan = PC.crew.jettisonPlan(state, Math.ceil(cargoSlots(state) * share));
    plan.forEach(function (x) { if (x.what === "treasure") state.cargo.treasure[x.dirty ? "dirty" : "clean"] -= x.n; else PC.crew.removeGood(state, x.what, x.n, x.dirty); });
    state.provisions = food;
    return plan;
  }
  var FACTION = { avalon: "Avalon", frisia: "Frisia", pirates: "Pirates" };

  function factionOfZone(zone) { return zone === "south" ? "frisia" : "avalon"; }

  var RUMOR_WEIGHTS = { B: { "Danger": 45, "Quest": 30, "Merchant": 25 }, C: { "World State": 45, "Node": 30, "Legend": 5, "Reputation": 20 }, Reputation: { "Reputation": 1 }, Legend: { "Legend": 1 } };

  function applyAll(state, v, fx, res, ctx) {
    var r = rnd(state, v, "fx" + v.i + (v.cur ? v.cur.id : ""));
    (fx || []).forEach(function (f) { if (test(state, v, f.when)) applyOne(state, v, f, res, ctx, r); });
  }

  function applyOne(state, v, f, res, ctx, r) {
    var chips = res.chips, sh = state.ship;
    var target = function () { return f.who === "qm" ? qm(state) : f.voice ? hasVoice(state, f.voice) : f.who === "winner" ? ctx.winner : ctx.officer; };
    if ("prov" in f) {
      var legs = f.prov * (f.fisherman && (state.captain.tags || []).indexOf("Fisherman") >= 0 ? 1.5 : 1);
      var n = legLots(state, Math.abs(legs));
      if (legs > 0) { n = Math.min(n, PC.crew.slotsFree(state)); state.provisions += n; if (n) chips.push({ icon: "prov", text: "+" + plural(n, "provisions lot"), ink: "good" }); }
      else { n = PC.crew.takeFood(state, n).total; if (n) chips.push({ icon: "prov", text: "−" + plural(n, "provisions lot"), ink: "mid" }); }
    }
    if ("provPct" in f) { var p = PC.crew.takeFood(state, Math.ceil(PC.crew.food(state) * Math.abs(f.provPct))).total; if (p) chips.push({ icon: "prov", text: "−" + plural(p, "provisions lot"), ink: "bad" }); }
    if ("morale" in f) {
      var m = f.morale;
      if (ctx.low && f.low != null) m = f.low;
      if (ctx.low && f.lowPressure) { state.crew.pressure = clamp((state.crew.pressure || 0) + f.lowPressure, 0, 5); chips.push({ icon: "pressure", text: "The crew's grievances grow", ink: "bad" }); m = 0; }
      if (f.shantySinger && hasVoice(state, "Shanty-Singer")) m = f.shantySinger;
      if (m) { PC.crew.addMorale(state, m); chips.push({ icon: "morale", text: "Crew morale " + (m > 0 ? "+" : "−") + Math.abs(m), ink: m > 0 ? "good" : "bad" }); }
    }
    if ("hullPct" in f) { var h = Math.max(1, Math.round(sh.hullMax * Math.abs(f.hullPct))); sh.hull = Math.max(1, sh.hull - h); chips.push({ icon: "hull", text: "Hull −" + h, ink: "bad" }); }
    if ("repair" in f) { var fixd = Math.min(sh.hullMax - sh.hull, Math.round(sh.hullMax * f.repair)); if (fixd > 0) { sh.hull += fixd; chips.push({ icon: "hull", text: "Hull +" + fixd, ink: "good" }); } }
    // Hands who join, as many as there are berths for.
    if ("join" in f) { var jn = Math.min(f.join, PC.crew.berths(state)); if (jn) { PC.crew.addHands(state, f.tier || "Able", jn); chips.push({ icon: "officer", text: plural(jn, (f.tier || "Able") + " hand") + (jn === 1 ? " joins" : " join"), ink: "good" }); } else chips.push({ icon: "officer", text: "No berth free for them", ink: "mid" }); }
    // Hands who learn: up a tier each, the greenest first.
    if ("raise" in f) {
      var T = PC.data.economy.TIER_ORDER, up = f.raise, went = {};
      T.slice(0, -1).forEach(function (t, i) { var k = Math.min(up, state.crew.tiers[t] || 0); if (k) { went[i] = k; up -= k; } });
      Object.keys(went).forEach(function (i) { i = Number(i); state.crew.tiers[T[i]] -= went[i]; state.crew.tiers[T[i + 1]] = (state.crew.tiers[T[i + 1]] || 0) + went[i]; chips.push({ icon: "officer", text: plural(went[i], T[i] + " hand") + (went[i] === 1 ? " becomes " : " become ") + T[i + 1], ink: "good" }); });
    }
    // Sick hands always recover; so does a hand whose leg was set well.
    if ("sick" in f) { var sk = wound(state, f.sick < 1 ? Math.max(1, Math.round(state.crew.count * f.sick)) : f.sick); state.crew.sure = (state.crew.sure || 0) + sk; if (sk) chips.push({ icon: "officer", text: plural(sk, "hand") + " sick", ink: "bad" }); }
    if (f.sure) state.crew.sure = (state.crew.sure || 0) + f.sure;
    if ("cargoLost" in f) { var cl = takeCargo(state, f.cargoLost); if (cl.length) chips.push({ icon: "treasure", text: (f.ruined ? "Ruined: " : "Over the side: ") + cl.map(function (x) { return x.n + " " + x.what; }).join(", "), ink: "bad" }); }
    if ("standing" in f) {
      var sf = f.standing === "zone" ? factionOfZone(v.zone) : f.standing === "issuer" ? (PC.letters.letter(state) || {}).faction : f.standing;
      if (sf) { PC.meters.addStanding(state, sf, f.delta); chips.push({ icon: "standing", text: (FACTION[sf] || sf) + " " + (f.delta > 0 ? "+" : "−") + Math.abs(f.delta), ink: f.delta > 0 ? "good" : "bad" }); }
    }
    if ("regard" in f) PC.letters.addRegard(state, f.regard, f.delta);
    if ("potGold" in f) res.potGold = (res.potGold || 0) + f.potGold;
    // A tag the player never sees, for a later scene to read.
    if ("hiddenTag" in f) { var ht = (state.world.hiddenTags = state.world.hiddenTags || []); if (ht.indexOf(f.hiddenTag) < 0) { ht.push(f.hiddenTag); (state.world.hiddenTagSince = state.world.hiddenTagSince || {})[f.hiddenTag] = seasonIndex(state); } }
    // A line (and what comes with it) at his next arrival in a port.
    if ("arrival" in f) (state.world.arrivals = state.world.arrivals || []).push({ line: tokens(state, v, f.arrival, ctx), purse: f.purseThen || 0, pot: f.potThen || 0 });
    // Damp powder: a worse Gunnery in his next battle (js/combat.js).
    if ("damp" in f) { state.flags.dampPowder = Math.max(state.flags.dampPowder || 0, f.damp); chips.push({ icon: "hull", text: "Damp powder: −" + f.damp + " Gunnery in your next battle", ink: "bad" }); }
    // More ships on his next hunt (js/hunt.js).
    if ("density" in f) { state.flags.nextHuntDensity = f.density; chips.push({ icon: "dsea", text: "More ships on your next hunt", ink: "good" }); }
    if (f.hullOrMorale) { if (r() < 0.5) applyOne(state, v, { hullPct: -0.05 }, res, ctx, r); else applyOne(state, v, { morale: -3 }, res, ctx, r); }
    if (f.stormTable) stormTable(state, v, res, r);
    if ("crewLost" in f) { var l = loseCrew(state, Array.isArray(f.crewLost) ? f.crewLost[0] + Math.floor(r() * (f.crewLost[1] - f.crewLost[0] + 1)) : f.crewLost); if (l) chips.push({ icon: "officer", text: plural(l, "hand") + " lost", ink: "bad" }); }
    if ("wounded" in f) { var w = wound(state, f.wounded); if (w) chips.push({ icon: "officer", text: plural(w, "hand") + " hurt", ink: "bad" }); }
    if ("purse" in f) { state.money.purse = Math.max(0, state.money.purse + f.purse); chips.push({ icon: "gold", text: (f.purse > 0 ? "+" : "−") + Math.abs(f.purse) + " your purse", ink: f.purse > 0 ? "good" : "mid" }); }
    if ("crewGold" in f) { state.money.crew = Math.max(0, state.money.crew + f.crewGold); chips.push({ icon: "gold", text: (f.crewGold > 0 ? "+" : "−") + Math.abs(f.crewGold) + " crew gold", ink: f.crewGold > 0 ? "good" : "mid" }); }
    if ("dread" in f) { PC.meters.addDread(state, f.dread); chips.push({ icon: "dread", text: "Dread +" + f.dread }); }
    if ("heatZone" in f) { var fz = factionOfZone(v.zone); PC.meters.addHeat(state, fz, f.heatZone); chips.push({ icon: "heat", text: (fz === "avalon" ? "Avalon" : "Frisian") + " Heat +" + f.heatZone, ink: "bad" }); }
    if ("heatHere" in f) { var nf = (PC.data.nodes[v.to] || {}).faction; var hf = nf === "frisia" ? "frisia" : "avalon"; PC.meters.addHeat(state, hf, f.heatHere); chips.push({ icon: "heat", text: (hf === "avalon" ? "Avalon" : "Frisian") + " Heat +" + f.heatHere, ink: "bad" }); }
    if ("pressure" in f) { state.crew.pressure = clamp((state.crew.pressure || 0) + f.pressure, 0, 5); chips.push({ icon: "pressure", text: f.pressure > 0 ? "The crew's grievances grow" : "The talk dies down", ink: f.pressure > 0 ? "bad" : "good" }); }
    // Read People in a Pressure event (§24.13, §25.14; M9 PR 2): a clean
    // result reveals how close the crew is and names an officer ringleader;
    // a partial only the level.
    if ("reveal" in f && PC.mutiny) {
      var pr = state.crew.pressure || 0;
      chips.push({ icon: "pressure", text: "How close the crew is to mutiny: " + pr + " of 5", ink: pr >= 3 ? "bad" : "mid" });
      if (f.reveal === "full") {
        var rl = PC.mutiny.noteWarning(state, { name: true });
        chips.push({ icon: "officer", text: rl ? "Behind it: " + (rl.first + " " + (rl.last || "")).trim() : "No officer is behind it", ink: rl ? "bad" : null });
      }
    }
    if ("rumor" in f) {
      var weights = RUMOR_WEIGHTS[f.rumor] || RUMOR_WEIGHTS.C;
      var rec = state.location ? PC.rumors.draw(state, weights, [state.world.seed, stamp(state), v.key, "rumor", v.i].concat(res.rumors ? [res.rumors] : []).join("|"), "at sea", null, { noA: true }) : null;
      res.rumors = (res.rumors || 0) + 1;
      chips.push({ icon: "rumor", text: rec ? "A rumor heard · added to your Rumors" : "Nothing new to hear", ink: rec ? null : "mid" });
    }
    if ("rumorLine" in f) {
      state.rumors.push({ id: f.rumorId || "bottle_wreck", type: "Legend", text: tokens(state, v, f.rumorLine, ctx), source: f.rumorFrom || "a bottle", heard: { year: state.time.year, season: state.time.season }, expires: null });
      chips.push({ icon: "rumor", text: "Added to your Rumors" });
    }
    if ("apRefund" in f) { v.refund = (v.refund || 0) + f.apRefund; chips.push({ icon: "ap", text: "+" + plural(f.apRefund, "action") + " back", ink: "good" }); }
    if ("flag" in f) state.flags[f.flag] = true;
    if ("tag" in f) {
      var tags = state.captain.tags;
      if (tags.indexOf(f.tag) < 0) tags.push(f.tag);
      state.captain.tagsUntil = state.captain.tagsUntil || {}; state.captain.tagsUntil[f.tag] = stamp(state);
      chips.push({ icon: "tag", text: f.tag + " (until the season ends)", ink: "bad" });
    }
    if (f.captainWounded) { PC.scenes.applyEffect(state, { tag: "Wounded", untilSeasonEnd: true }); chips.push({ icon: "person", text: "You're Wounded", ink: "bad" }); }
    if ("guns" in f) { var g = Math.min(sh.guns, Math.abs(f.guns)); sh.guns -= g; if (g) chips.push({ icon: "hull", text: plural(g, "gun") + " lost", ink: "bad" }); }
    if ("good" in f) {
      // "bulk" and "fine": whatever the waters' own ships carry, one kind at random.
      var gl = PC.data.hunt.GOODS[v.zone === "south" ? "Frisia" : "Avalon"][f.good], gk = gl ? gl[Math.floor(r() * gl.length)] : f.good, gw = Array.isArray(f.n) ? f.n[0] + Math.floor(r() * (f.n[1] - f.n[0] + 1)) : f.n;
      var gn = Math.min(gw, PC.crew.slotsFree(state));
      if (gn) { PC.crew.addGood(state, gk, gn, !!f.dirty); chips.push({ icon: "treasure", text: "+" + gn + " " + gk + (f.dirty ? " (dirty)" : ""), ink: "good" }); }
      if (gn < gw) chips.push({ icon: "cargo", text: gn ? "No room for the rest" : "No room in the hold", ink: "mid" });
    }
    if ("treasure" in f) { var tu = Math.min(f.treasure, PC.crew.treasureRoom(state)); if (tu) { state.cargo.treasure[f.dirty ? "dirty" : "clean"] += tu; chips.push({ icon: "treasure", text: "+" + tu + " " + (f.dirty ? "dirty" : "clean") + " treasure", ink: "good" }); } }
    if (f.openStores) {
      var ok = PC.crew.usedThisSeason(state, "stores") ? null : storeToOpen(state, !!f.drink);
      if (ok) { var gm = PC.crew.openStores(state, ok); chips.push({ icon: "morale", text: ok + " from the stores · morale +" + gm, ink: "good" }); }
    }
    // A sum he can't talk his way out of: the purse first, then the crew's.
    if ("toll" in f) { var tp = Math.min(state.money.purse, f.toll), tc = Math.min(state.money.crew, f.toll - tp); state.money.purse -= tp; state.money.crew -= tc; chips.push({ icon: "gold", text: "−" + (tp + tc) + " gold" + (tc ? tp ? " (" + tc + " of it the crew's)" : " of the crew's" : " from your purse"), ink: "bad" }); }
    // A hand who'll live, but is finished: he leaves at the next port, paid off (§26.3).
    if ("maim" in f) { var mm = wound(state, f.maim); state.crew.maimed = (state.crew.maimed || 0) + mm; if (mm) chips.push({ icon: "officer", text: plural(mm, "hand") + " maimed", ink: "bad" }); }
    if ("amend" in f) { var am = PC.articles.amend(state, f.amend[0], f.amend[1]); if (am.morale) chips.push({ icon: "morale", text: "Crew morale +" + am.morale, ink: "good" }); }
    // Better terms at the next signing, or he pays for it (js/articles.js).
    if (f.promiseTerms) { state.flags.promisedTerms = state.articles ? state.articles.greed : 0; chips.push({ icon: "cond", text: "A promise: better terms at the next signing", ink: "mid" }); }
    if (f.hullTag) {
      var ht2 = f.hullTag, tg2 = state.captain.tags, good = ht2 === "Scraped Hull";
      if (good) { state.world.careenedAt = seasonIndex(state); tg2 = state.captain.tags = tg2.filter(function (x) { return x !== "Fouled Hull"; }); }
      if (!good || tg2.indexOf("Careened") < 0) { PC.scenes.applyEffect(state, { tag: ht2, untilSeasonEnd: true }); chips.push({ icon: "hull", text: (good ? "+1" : "−1") + " Outrun and Maneuver (until the season ends)", ink: good ? "good" : "bad" }); }
    }
    // The first prize ship in company: damaged, or lost with a share of her crew.
    if (f.prizeShip) { var ps = (state.fleet || []).filter(function (x) { return x.kind === "prize" && !x.out; })[0];
      if (ps && f.prizeShip === "hull") { var ph = Math.min(ps.hull - 1, Math.round(ps.hullMax * f.pct)); ps.hull -= ph; chips.push({ icon: "hull", text: "The " + (ps.name || ps.cls) + ": hull −" + ph, ink: "bad" }); }
      else if (ps) PC.node.losePrize(state, ps, f.drown || 0).forEach(function (c) { chips.push(c); }); }
    // The Revolution's strength: hidden until its questline starts (pin: Charleston).
    if ("revolution" in f) state.world.revolution = (state.world.revolution || 0) + f.revolution;
    if ("grudge" in f) { var gr = PC.huntGen.grudge(state); gr[f.grudge] = (gr[f.grudge] || 0) + f.n; }
    if (f.itemBack && v.cur.item) { PC.items.gain(state, v.cur.item, { noEquip: true }); chips.push({ icon: "item", text: v.cur.item + ": recovered", ink: "good" }); }
    if (f.itemGone && v.cur.item) chips.push({ icon: "item", text: v.cur.item + ": gone", ink: "bad" });
    if (f.find && v.cur.find) applyOne(state, v, { good: v.cur.find.good, n: v.cur.find.n }, res, ctx, r);
    // A prisoner for Lieutenant Howe (§17.4.4).
    if (f.straggler) PC.bounties.takePrisoner(state).forEach(function (c) { chips.push(c); });
    // A Rich merchantman on his next hunt in the Bahama Channel, for two seasons (js/hunt.js).
    if (f.richPrize) state.flags.richPrizeUntil = seasonIndex(state) + 2;
    // Where the captive went: the night comes once the prize is settled (js/hunt.js).
    if (f.captive) { v.cur.place = f.captive; (state.minigame || {}).captive = { place: f.captive, mem: v.cur.mem || {} }; }
    if ("item" in f) { state.captain.items.push(f.item); chips.push({ icon: "item", text: f.item, ink: "good" }); }
    if ("points" in f) { var o1 = target(); if (o1) { points(state, o1, f.points); chips.push({ icon: "person", text: oName(o1) + (f.points > 0 ? " approves" : " disapproves") }); } }
    if ("rung" in f) { var o2 = target(); if (o2) { rung(state, o2, f.rung); chips.push({ icon: "person", text: oName(o2) + (f.rung > 0 ? " thinks better of you" : " thinks less of you"), ink: f.rung > 0 ? "good" : "bad" }); } }
    if ("officerFlag" in f) { var o3 = ctx.officer; if (o3) { o3.flags = o3.flags || {}; o3.flags[f.officerFlag] = true; } }
    if ("season" in f) chips.push({ icon: "officer", text: "The new hands are drilled hard (seasoning isn't built yet)", ink: "mid" });
    if ("spendAp" in f) { state.ap.left = Math.max(0, state.ap.left - f.spendAp); chips.push({ icon: "ap", text: plural(f.spendAp, "action") }); }
  }

  // The storm setback table (§44.7): one roll; Hurricane season hits harder.
  function stormTable(state, v, res, r) {
    var S = V().STORM_SETBACK, hur = seasonName(state) === "Hurricane", L = V().lines.stormTable;
    var d = 1 + Math.floor(r() * 4);
    if (d === 1) {
      var rng = hur ? S.hurricaneHull : S.hull, pct = rng[0] + r() * (rng[1] - rng[0]);
      res.text += "\n\n" + L.hull;
      applyOne(state, v, { hullPct: -pct }, res, {}, r);
    } else if (d === 2) {
      var hr = hur ? S.hurricaneHands : S.hands, n = hr[0] + Math.floor(r() * (hr[1] - hr[0] + 1));
      n = Math.min(n, Math.max(0, state.crew.count - 1));
      res.text += "\n\n" + L.hands.replace("[number]", n);
      applyOne(state, v, { crewLost: n }, res, {}, r);
    } else if (d === 3) {
      var plan = PC.crew.jettisonPlan(state, Math.max(1, Math.ceil(PC.crew.slotsUsed(state) * 0.15)));
      (plan || []).forEach(function (x) { if (x.what === "provisions") state.provisions -= x.n; else if (x.what === "treasure") state.cargo.treasure[x.dirty ? "dirty" : "clean"] -= x.n; else PC.crew.removeGood(state, x.what, x.n, x.dirty); });
      res.text += "\n\n" + L.cargo;
      res.chips.push({ icon: "treasure", text: (plan || []).length ? "Over the side: " + plan.map(function (x) { return x.n + " " + x.what; }).join(", ") : "Nothing worth throwing over", ink: "bad" });
    } else {
      state.ship.speed = Math.max(0, state.ship.speed - 1);
      state.ship.rigging = "frayed";
      res.text += "\n\n" + L.mast;
      res.chips.push({ icon: "hull", text: "Sprung mast: Speed −1 until a yard repair", ink: "bad" });
    }
  }

  // She founders (§44.7; the record's three endings). In company, the survivors
  // cross to another ship of his (a fleet ship, or a prize: DEFAULT). Alone, he's in
  // the water with a plank, and his Endure decides it (§21.8). After "Make for deeper
  // waters" she's wrecked on the shoals instead, and he always lives.
  function founder(state, v, res) {
    var F = V().FOUNDER, L = V().lines, r = rnd(state, v, "founder"), deep = !!(v.cur.mem || {}).deep, other = company(state);
    var put = function (t) { return tokens(state, v, t.replace(/\[New Flagship\]/g, other ? other.name || other.cls : "").replace(/\[Port\]/g, PC.world.placeName(port)), {}); };
    var port = PC.prison.towPort(state), between = function (x) { return x[0] + r() * (x[1] - x[0]); };
    var say = function (t) { res.text = (res.text ? res.text + "\n\n" : "") + put(t); };
    if (!deep && !other) {
      say(L.founderedAlone);
      var e = PC.checks.resolve(state, { type: "Endure", dr: 2 }, [state.world.seed, stamp(state), v.key, "founder-endure"].join("|"), { conditions: ["Storm"] });
      res.chips.push({ icon: "person", text: "Endure: " + { clean: "clean", partial: "partial success", setback: "setback" }[e.outcome], ink: e.outcome === "setback" ? "bad" : "mid" });
      if (e.outcome === "setback") { say(L.drowned); state.gameOver = { how: "died", line: "drowned" }; return; }
      say(L.rescued);
      if (e.outcome === "partial") applyOne(state, v, { captainWounded: true }, res, {}, r);
    } else say(deep ? L.wrecked + (other ? "\n\n" + L.wreckedFleet.replace(/^PLACEHOLDER: /, "") : "") : L.founderedFleet);
    var lost = loseShip(state, r, {
      to: other, crew: between(deep ? F.wreckCrewLost : other ? F.fleetCrewLost : [1 - F.aloneCrewSurvive[1], 1 - F.aloneCrewSurvive[0]]),
      officer: deep ? F.wreckOfficerLost : other ? F.fleetOfficerLost : 1 - F.aloneOfficerSurvive,
      crewGold: deep ? 0.5 : other ? 0 : 1, purse: !deep && !other,
    });
    res.chips.push({ icon: "hull", text: "The " + lost.ship + " is lost", ink: "bad" });
    if (lost.hands) res.chips.push({ icon: "officer", text: plural(lost.hands, "hand") + " lost", ink: "bad" });
    lost.officers.forEach(function (n) { res.chips.push({ icon: "officer", text: n + " is lost", ink: "bad" }); });
    if (lost.gold) res.chips.push({ icon: "gold", text: "−" + lost.gold.toLocaleString("en-US") + " gold", ink: "bad" });
    if (other) return;
    if (deep) { var walk = Math.min(state.ap.left, F.WRECK_AP); if (walk) { state.ap.left -= walk; res.chips.push({ icon: "ap", text: plural(walk, "action") + " to walk to " + PC.world.placeName(port), ink: "bad" }); } }
    v.ashore = port; // once he's read it
  }

  // His ship is gone. o.to: the ship of his that takes him aboard, or none; crew and
  // officer: the share of hands, and each officer's chance, lost with her; crewGold:
  // the share of crew gold lost; purse: whether the purse goes too. Used by the
  // Battle of Ocracoke's storm as well (js/setpiece.js).
  function loseShip(state, r, o) {
    var out = { ship: state.ship.name || state.ship.type, hands: 0, officers: [], gold: 0 };
    out.hands = loseCrew(state, Math.min(state.crew.count, Math.round(state.crew.count * o.crew)));
    (state.officers || []).forEach(function (x) {
      if (x.gone || (x.aboard || "flagship") !== "flagship" || r() >= o.officer) return;
      if (x.quartermaster) { x.quartermaster = false; PC.officers.vacate(state); }
      x.gone = true; x.goneHow = "lost at sea"; out.officers.push((x.first + " " + (x.last || "")).trim());
    });
    var cg = Math.round(state.money.crew * o.crewGold); state.money.crew -= cg; out.gold = cg;
    if (o.purse) { out.gold += state.money.purse; state.money.purse = 0; }
    if (PC.items) PC.items.loseCabin(state);
    if (o.to) { PC.hunt.promoteFleetShip(state, o.to); PC.officers.ensureQuartermaster(state); }
    else {
      state.crew.wounded = 0; state.crew.woundedTiers = {}; state.crew.sure = 0; state.captives = 0;
      state.cargo = { treasure: { clean: 0, dirty: 0 }, goods: {} }; state.provisions = 0;
    }
    PC.state.addLog(state, "The " + out.ship + " was lost in a storm" + (o.to ? "; the survivors crossed to the " + state.ship.name + "." : "."));
    return out;
  }

  // Set ashore without a ship (§43.13): the voyage, and any hunt it was part of, is over.
  function ashore(state, v) {
    state.world.lastReadout = v.readout;
    state.voyage = null; state.minigame = null;
    state.location = { node: v.ashore, place: null, queue: [] };
    PC.node.initNode(state, v.ashore);
    PC.node.trackTown(state, true);
    state.shipless = true; state.flags.wreckedAshore = true;
    state.current = { screen: "shipless" };
  }

  // ---- Port events (§44.3) -----------------------------------------------------------------

  // Leaving a place where AP was spent: an officer's port event may come due.
  function portLeave(state, place, apSpent) {
    if (PC.voyageEvents.off) return null;
    var id = state.location && state.location.node;
    if (!id || !apSpent || PC.node.isOcean(id) || id === "talanee" || id === "haven") return null;
    var v = newRun(state, { mode: "port", from: id, to: id, ap: 0, slots: 0, zone: PC.world.zoneOf(id), waters: PC.world.zoneOf(id), lines: [], chips: [], place: place });
    var oc = officerCard(state, v, V().officerInPort);
    if (!oc) return null;
    var r = rnd(state, v, "port");
    if (r() >= V().PORT_OFFICER_CHANCE) return null;
    openCard(state, v, oc);
    if (!v.cur) return null;
    v.pending = true;
    state.voyage = v;
    state.current = { screen: "event" };
    return v;
  }

  PC.voyageEvents = {
    afterEscape: afterEscape,
    byId: byId, all: all, isWritten: isWritten, voyage: voyage, huntLeg: huntLeg, run: run, view: view, choose: choose, next: next,
    _test: test, _textOf: textOf, loseShip: loseShip, conditionsOf: conditionsOf,
    vote: vote, voteReact: voteReact, launch: launch, aside: aside, captiveAboard: captiveAboard, _season: season, _spareItems: spareItems, _fleetOf: fleetOf, meet: meet, resume: resume, portLeave: portLeave,
    stormChance: stormChance, generalPool: generalPool, _grumbleWeight: grumbleWeight, triggered: triggered, passage: passage, points: points, finish: finish,
  };
})();
