/* Pirate Chronicle — drawing the screen: towns.
 *
 * A town and its places (Tavern, Docks, Merchant, Admiralty House, clerk, stash, graveyard),
 * open water, and the Winter split.
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});
  var UI = PC.ui;
  var state; UI.follow(function (s) { state = s; });
  var INK = UI.INK, N = UI.N, nodeHead = UI.nodeHead, sayFor = UI.sayFor, prose = UI.prose, esc = UI.esc,
    DIVIDER = UI.DIVIDER, opt = UI.opt, opts = UI.opts, endSeasonLabel = UI.endSeasonLabel,
    plural = UI.plural, inline = UI.inline, gold = UI.gold, chips = UI.chips, qstep = UI.qstep,
    totalSlot = UI.totalSlot, val = UI.val, joinQuotes = UI.joinQuotes, dirtyName = UI.dirtyName,
    settings = UI.settings, nameCard = UI.nameCard, apText = UI.apText, who = UI.who, castFrame = UI.castFrame,
    sil = UI.sil, assetUrl = UI.assetUrl, afford = UI.afford, rbox = UI.rbox, rollBadge = UI.rollBadge, ic = UI.ic,
    CARET = UI.CARET, tierWord = UI.tierWord, titleCase = UI.titleCase, enterPlace = UI.enterPlace, say = UI.say,
    firstName = UI.firstName, textChip = UI.textChip, confirmFirst = UI.confirmFirst, goldChip = UI.goldChip,
    qty = UI.qty, bought = UI.bought, toast = UI.toast, moraleChip = UI.moraleChip, seasonTurn = UI.seasonTurn,
    holdAct = UI.holdAct;


  // Who holds the town, in words, and its flag (1-38).
  var CONTROL = { "Admiralty control": ["Avalon (Scottish) · Admiralty", "avalon"], "Open water": ["Open water", "sea"], "No control": ["no one's flag", "none"], "Pirate control": ["the pirates' flag", "pirates"], "Frisian control": ["Frisia", "frisia"], "Avalon control": ["Avalon", "avalon"] };
  function flagSvg(ink) {
    return '<svg class="flag" viewBox="0 0 22 15" aria-hidden="true"><rect width="22" height="15" fill="' + ({ frisia: "#d07a2c", avalon: "#d9a92a", pirates: "#15120f" }[ink] || "#efe3c6") + '"/>' +
      (ink === "none" ? '<path d="M0 0L22 15M22 0L0 15" stroke="var(--faded)" stroke-width=".8"/>' : "") + "</svg>";
  }

  function nodePanel() {
    var nd = N().nodeData(N().here(state));
    var place = state.location.place;
    if (!place) return townPanel(nd);
    if (UI.atBoard()) return boardPanel();
    // One way out, at the top (Menu Design Rulings, in town).
    var html = '<button class="secondary wayout" data-act="leaveplace">‹ ' + esc(nd.name) + "</button>" + nodeHead(place);
    var loc = place === "stash" ? stashLoc() : nd.locations[place];
    // A scene is waiting (Welcome to the Underworld after the first Tavern
    // action): let the player read what was just said, then go on.
    if ((state.location.queue || []).some(function (q) { return !state.seen[q]; })) {
      return html + sayFor(state.location.say ? state.location.say.to : null) + '<div class="actions"><button class="primary" data-top="1" data-act="nextqueued">Continue</button></div>';
    }
    // A place describes itself on the first visit, then goes straight to business.
    var tells = state.location.afterNote || (state.location.firstLook !== false ? (isWinter() && loc.winter ? loc.winter : loc.blurb) : "");
    if (tells) html += '<div class="prose blurb">' + prose(tells) + "</div>";
    return html + ({ tavern: tavernMenu, docks: docksMenu, merchant: merchantMenu, graveyard: graveyardMenu, ship: UI.shipMenu, admiralty: admiraltyMenu, clerk: clerkMenu, stash: stashMenu })[place]();
  }

  // What's open inside a place (never saved): which counter he stands at,
  // whether he's reading the notice board, and which way the stash's gold goes.
  // A new visit starts fresh.
  function view() {
    var k = [N().here(state), state.location.place, state.location.visit].join("/");
    if (!UI.placeView || UI.placeView.k !== k) UI.placeView = { k: k };
    return UI.placeView;
  }
  UI.atBoard = function () { return !!(state && state.location && state.location.place === "admiralty" && state.flags.admiralty_board_open && view().board); };

  // The counters (build plan PR 9): the people and business of a place side by
  // side, one open at a time. Each is { key, name, role, npc, body }.
  // A tab can be a person (npc) or part of the room: then `to` is who its answers are said to.
  function counters(list, cls) {
    list = list.filter(Boolean);
    var v = view(), said = state.location.say && state.location.say.to;
    var at = list.filter(function (c) { return c.key === v.counter; })[0] || list.filter(function (c) { return said && (c.npc || c.to) === said; })[0] || list[0];
    v.counter = at.key;
    var known = at.npc && (state.npcs[at.npc] || {}).knownTraits || [];
    // Something said by a person at another counter still shows here (a hull sold, say).
    var stray = said && said !== (at.npc || at.to) ? list.filter(function (c) { return (c.npc || c.to) === said; })[0] : null;
    return '<nav class="ctabs' + (cls ? " " + cls : "") + '">' + list.map(function (c) {
      var n = c.npc && PC.npcs.get(state, c.npc);
      return '<button class="ctab' + (c === at ? " on" : "") + '" data-act="counter" data-key="' + esc(c.key) + '"' + (c === at ? ' aria-current="true"' : "") + "><b>" + esc(c.name || UI.npcName(c.npc)) + '</b><span class="role">' + esc(c.role) + "</span>" + (n && !c.name ? UI.relWord(n.rungName) : "") + "</button>";
    }).join("") + '</nav><section class="counter">' + (stray ? sayFor(said) : "") + (known.length && !at.name ? '<p class="note" style="margin:0 0 6px">' + esc(known.join(", ")) + "</p>" : "") + at.body + "</section>";
  }

  // The town screen (§41.4): the control line, then Town, Your ship, To sea.
  // An ocean node (Milestone 7) has only the Ship and To sea.
  function isWinter() { return PC.state.seasonName(state) === "Winter"; }
  // One woodcut-style icon per place on the node menu (Playtest Pins 0.10,
  // 3-12): drawn in code, thick-and-thin strokes in the page's ink. These
  // are Claude's glyphs, for the author to tweak or replace with art.
  var PLACE_ICON = {
    tavern: '<path d="M7 9h10v11a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2z" /><path d="M17 11h2.5a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H17" /><path d="M6.5 9c0-2.2 1.6-3 3-2.4C10 5 12.6 4.6 13.8 6c1.4-.8 3.6 0 3.4 3" /><path d="M10 12v7M14 12v7" stroke-width="1"/>',
    docks: '<circle cx="12" cy="5" r="2"/><path d="M12 7v15M8 10h8" /><path d="M4.5 14c.5 4.5 4 7.5 7.5 7.5s7-3 7.5-7.5" /><path d="M4.5 14l-1.8 2M4.5 14l2.2 1.4M19.5 14l1.8 2M19.5 14l-2.2 1.4" stroke-width="1.2"/>',
    merchant: '<path d="M12 3v18M7 21h10M4 7h16" /><path d="M12 4.2l-.8-1.2h1.6z" stroke-width="1"/><path d="M6 7l-3 7h6zM18 7l-3 7h6z" stroke-width="1.1"/><path d="M3 14a3 2 0 0 0 6 0M15 14a3 2 0 0 0 6 0" />',
    graveyard: '<circle cx="12" cy="12" r="5.5"/><circle cx="12" cy="12" r="1.6"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4M5.3 5.3l2.8 2.8M15.9 15.9l2.8 2.8M5.3 18.7l2.8-2.8M15.9 8.1l2.8-2.8" />',
    clerk: '<path d="M19.5 3c-6 1.5-10 6.5-11.5 13.5l1.6.4C11.5 11 15 6.5 19.5 3z" /><path d="M19.5 3c-1 4.5-4.5 9-9.9 13.9" stroke-width="1"/><path d="M8 16.5L6 21M4 21h9" />',
    admiralty: '<path d="M6 22V3" /><path d="M6 4c3-1.5 5 1.5 8 0s4-1 5-.5v8c-1-.5-2-1-5 .5s-5-1.5-8 0" /><path d="M9.5 6.5l5 4M14.5 6.5l-5 4" stroke-width="1"/><path d="M3.5 22h5" />',
    stash: '<path d="M3.5 10h17v9.5a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1z" /><path d="M3.5 10c0-3.6 3.8-5.5 8.5-5.5s8.5 1.9 8.5 5.5" /><path d="M3.5 13.5h17" stroke-width="1"/><rect x="10.4" y="12" width="3.2" height="3.6" rx=".5" stroke-width="1.2"/><path d="M8 5.2v4.8M16 5.2v4.8" stroke-width="1"/>',
    ship: '<path d="M3 16h18l-2.5 4.5h-13z" /><path d="M12 3v13M12 4l6 9h-6M12 6l-5 7h5" stroke-width="1.2"/>',
  };
  function placeIcon(id) {
    var g = PLACE_ICON[id];
    return g ? '<svg class="placeicon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + g + "</svg>" : "";
  }

  // The town (3a, 3b): who holds it, its description, the places as buttons
  // two across, then the two ways out to sea and, small, the season's end.
  function townPanel(nd) {
    if (nd.kind === "ocean") return oceanPanel(nd);
    var c = CONTROL[nd.control] || [nd.control, "none"], pres = nd.present || { places: {} };
    var held = [nd.freePort ? "Free port" : null, c[0], String(pres.prosperityWord || nd.tier).toLowerCase()].filter(Boolean).join(" · ");
    var ps = N().places(state).filter(function (p) { return !p.hidden && p.id !== "ship"; }), whys = ps.filter(function (p) { return p.locked; }).map(function (p) { return p.why; });
    // Shut for one and the same reason: it's said once, above them.
    var same = whys.length > 1 && whys.every(function (w) { return w === whys[0]; }) ? whys[0] : null;
    return townHead(flagSvg(c[1]) + "<span>" + esc(held) + "</span>", nd.name, (PC.ocrAfter && state.location.node === "ocracoke" && PC.ocrAfter.blurb(state)) || (isWinter() && nd.winterBlurb ? nd.winterBlurb : nd.blurb)) +
      (same ? '<p class="whyshut">' + esc(same) + "</p>" : "") + '<div class="places">' + ps.map(function (p) { return placeButton(p, pres, same); }).join("") + "</div>" + toSea(nd);
  }
  function townHead(line, name, text) {
    return '<div class="ctrl">' + line + '</div><h2 class="title town">' + esc(name) + '</h2><div class="prose blurb">' + prose(text) + "</div>";
  }
  function placeButton(p, pres, same) {
    var pl = pres.places[p.id] || p.pres || {}, brief = (p.id === "merchant" && N().fenceOpen(state) && pl.briefFence) || pl.brief || "";
    // The setpiece's mark (§39.2): crossed swords and its name.
    if (p.setpiece) brief = "⚔ " + p.setpiece;
    return '<button class="placebtn' + (p.locked ? " shut" : "") + (p.setpiece ? " marked" : "") + '" data-act="goplace" data-place="' + p.id + '"' + (p.locked ? " disabled" : "") + ">" + placeIcon(p.id) +
      "<span><b>" + esc(pl.short || pl.heading || p.name) + "</b>" + (p.locked && same ? "" : "<small>" + esc(p.locked ? p.why : brief) + "</small>") + "</span></button>";
  }

  // Hunt for Prizes and Set Sail (§41.4; side by side, 1-39), and the season's
  // end as a line under them. Leaving without Articles fires the first signing (§40.5).
  function toSea(nd) {
    var pres = nd.present || {}, signed = !!state.articles, split = signed && PC.world.splitWinter(state), c = signed ? PC.hunt.canHunt(state) : { ok: true };
    var big = function (cls, attrs, label, note, lock) { return '<button class="' + (lock ? "second" : cls) + '" ' + attrs + (lock ? " disabled" : "") + ">" + label + "<small>" + esc(lock || note) + "</small></button>"; };
    return '<div class="tosea">' + (isWinter() && pres.huntWinter && c.ok ? '<p class="small">' + esc(pres.huntWinter) + "</p>" : "") + '<div class="bothbig">' +
      big("primary", signed ? 'data-act="hunt" data-cost-ap="1"' : 'data-act="firstsigning" data-then="hunt"', "Hunt for Prizes", signed ? "1 action" : "sign the Articles first", c.ok ? null : c.why) +
      big("primary sail", signed ? 'data-act="openmap"' : 'data-act="firstsigning" data-then="sail"', "Set Sail", signed ? "open the chart" : "sign the Articles first", split ? "The split takes the whole Winter" : null) + "</div>" + seasonFooter() + "</div>";
  }

  // Open water (§4): no places, only the way on.
  function oceanPanel(nd) {
    var html = townHead("<span>Open water · " + (nd.zone === "south" ? "south" : "north") + "</span>", nd.title || nd.name, nd.blurb);
    // Too few hands to go anywhere (§21.8): the only thing to do is wait for a sail.
    if (PC.prison.isStranded(state)) return html + '<div class="tosea"><p class="redbox">You don\'t have the hands to sail her.</p><button class="primary" data-act="jstrand">Drift, and wait for a sail<small>' + PC.data.prison.MAROON_AP + " actions pass; somebody may tow you in</small></button>" + seasonFooter() + "</div>";
    return html + toSea(nd);
  }

  // The season's end, by choice (§4: a captain with too few actions for
  // the voyage he wants stays where he is as the season turns).
  function seasonFooter() {
    return state.ap.left ? '<button class="line" data-act="endseason">' + endSeasonLabel() + "</button>" : "";
  }

  // ---- The Winter split (§26.9, §26.10) ------------------------------------------

  function splitPanel() {
    var sp = state.split, S = PC.data.world.split;
    if (!sp) return "";
    var nd = N().nodeData(N().here(state));
    var html = UI.turnHead(nd.title || nd.name, S.title, sp.step === "ask");
    if (sp.step === "ask") {
      html += '<div class="prose dropcap">' + prose(S.ask) + "</div>";
      var rd = PC.world.qmReading(state), share = PC.world.impliedShare(state);
      html += '<div class="svc"><h4>The Quartermaster</h4>' + (rd ? '<p><b>' + esc(rd.who) + ":</b> " + inline(rd.line) + "</p>" : '<p class="note">No Quartermaster to read the crew\'s mood.</p>') +
        '<p class="small">If they split today, each share would be about <b>' + gold(share) + " gold</b> of crew gold (" + gold(state.money.crew) + " in the chest, less the " + Math.round(PC.data.world.CARRYOVER * 100) + "% carried over).</p></div>";
      if (sp.forced) html += '<p class="notice warn">' + inline(S.forced) + "</p>";
      var hp = PC.world.holdPressure(state);
      html += opts([
        opt({ act: "splitgo", label: "Split the gold", meta: "Takes the whole Winter: all 7 actions, no voyage, no port business. Prize ships are sold, every man takes his share, most of the crew go ashore." }),
        opt({ act: "splithold", label: "No split this Winter", meta: hp ? "The crew won't like waiting with this much gold in the chest." : "Not enough gold in the chest to be worth splitting.", lock: sp.forced ? "The crew won't take no for an answer" : null }),
      ]);
      return html;
    }
    if (sp.step === "payout") {
      var p = sp.payout;
      html += '<div class="prose">' + prose(S.payout) + "</div>";
      html += '<table class="grid">' + (p.sold.length ? p.sold.map(function (x) { return "<tr><td>Sold the " + esc(x.name) + '</td><td>+' + gold(x.gold) + "</td></tr>"; }).join("") : "") +
        "<tr><td>The chest</td><td>" + gold(p.pool) + "</td></tr><tr><td>Held back for next time (" + Math.round(PC.data.world.CARRYOVER * 100) + "%)</td><td>" + gold(p.carry) + "</td></tr>" +
        "<tr><td>One share</td><td>" + gold(p.one) + "</td></tr><tr><td>Your share, into your purse</td><td>+" + gold(p.captain) + "</td></tr>" +
        "<tr><td>Your officers</td><td>" + gold(p.officers) + "</td></tr><tr><td>" + plural(p.handsN, "hand") + "</td><td>" + gold(p.hands) + "</td></tr></table>";
      html += '<p>' + esc(S.perHand.replace("{gold}", gold(p.one)).replace("{mood}", PC.world.handMood(p.one))) + "</p>";
      html += chips([{ icon: "morale", text: "Crew morale reset to " + state.crew.morale }, { icon: "pressure", text: "The crew's grievances are settled" }, { icon: "ap", text: "The Winter's 7 actions are spent" }]);
      return html + '<div class="actions"><button class="primary" data-act="splitdepart" data-top="1">Continue</button></div>';
    }
    if (sp.step === "resign") {
      var dd = sp.departed || {};
      html += '<div class="prose">' + prose(S.departures) + "</div>" +
        '<p>' + esc(S.crewLine.replace("{skeleton}", dd.skeleton || 0).replace("{left}", dd.left || 0).replace("{back}", dd.back || 0).replace("{aboard}", state.crew.count)) + "</p>" +
        chips([{ icon: "officer", text: plural(dd.left || 0, "hand") + " went ashore for good", ink: "bad" }, { icon: "officer", text: plural(dd.back || 0, "hand") + " signed on again", ink: "good" }, { icon: "officer", text: plural(state.crew.count, "hand") + " aboard your flagship" }]);
      html += '<div class="prose">' + prose(S.resign) + "</div>";
      if (!state.articles) return html + '<div class="actions"><button class="primary" data-act="splitarticles">Draw up the Articles</button></div>';
      return html + '<p class="note">The Articles are signed.</p><div class="actions"><button class="primary" data-act="splitvote" data-top="1">Continue</button></div>';
    }
    if (sp.step === "winter") {
      if (sp.vote) html += '<div class="prose">' + prose(S.vote) + "</div>" + chips([{ icon: "officer", text: sp.vote.winner + " is your Quartermaster" }]);
      html += '<h3 class="sc" style="margin:14px 0 6px">' + esc(S.winter) + "</h3>";
      var types = PC.rumors.gatherTypes(state);
      html += opts(PC.world.winterOptions(state).map(function (o) {
        var meta = { carousing: "Crew morale +" + (nd.freePort ? "15" : "10") + ". Revelry.", careening: "The hull fully repaired, free; +1 Outrun and +1 Maneuver through Summer.", officers: "Every officer warms to you a full step, as far as Friend.",
          ear: "Three free rumors at the start of Spring, of the kind you pick.", courting: "+10 Standing with " + (nd.faction === "avalon" ? "Avalon" : "Frisia") + ".", gaming: "One Liar's Dice session, stakes from your purse: up to " + gold(PC.liarsdice.stakes(state)[1] * PC.data.minigames.dice.WINTER_STAKES) + " gold a game. Revelry.",
          rest: "Clears Wounded, Fevered and Hangover. 8 actions in Spring, not 7." }[o.id] || "";
        // Its kinds are buttons of their own, under it (Playtest Pins 0.15, 2-35).
        if (o.id === "ear") return earCard({ act: "nop", label: o.label, meta: meta, lines: '<div class="kinds"><span>Pick a kind:</span>' + types.map(function (t) { return '<button class="secondary" data-act="winterpick" data-opt="ear" data-type="' + esc(t) + '">' + esc(t) + "</button>"; }).join("") + "</div>" });
        return opt({ act: "winterpick", attrs: 'data-opt="' + o.id + '"', label: o.label, meta: meta });
      }));
      return html;
    }
    if (sp.step === "done") {
      var w = sp.spent;
      html += UI.saidLine(w.label) + '<div class="prose">' + prose(w.line) + "</div>" + chips(w.chips) + '<div class="prose">' + prose(S.done) + "</div>";
      // The stash (split step 5, §20.8): purse to stash, free, only at the stash node.
      if (PC.stash && PC.stash.workable(state) && PC.stash.access(state).ok) {
        var cb = PC.stash.canBury(state, { split: true });
        html += '<div class="svc"><h4>The stash</h4><p class="small">' + (PC.stash.isHere(state) ? gold(PC.stash.gold(state)) + " gold buried here." : "Nothing buried yet: bury some and your stash is here.") +
          " Burying during the split costs no action." + (sp.buried ? " You've buried " + gold(sp.buried) + " this Winter." : "") + "</p>" +
          (cb.ok ? '<div class="buyrow">' + qstep("q-sbury", Math.min(cb.max, 1000), cb.max, 1, true) + '<button class="secondary" data-act="splitbury" data-for="q-sbury">' +
            totalSlot(function () { return "Bury " + gold(val("q-sbury")) + " from your purse"; }, "") + "</button></div>" : '<p class="note">' + esc(cb.why) + "</p>") + "</div>";
      }
      return html + '<div class="actions"><button class="primary" data-act="splitdone" data-top="1">Continue</button></div>';
    }
    return html;
  }

  // ---- Top of the Barrel, Norfolk's item merchant (§32.5, §32.7; M9 PR 6) ------------
  function itemShopCard() {
    var v = PC.shop.view(state);
    if (!v) return null;
    var who = v.who, html = '<p class="note" style="margin:0 0 6px">' + esc(v.blurb) + "</p>";
    var said = state.location.say && state.location.say.to === who;
    html += said ? sayFor(who) : '<div class="say">' + inline(v.opening && !v.refuse ? joinQuotes(v.greet, v.opening) : v.greet) + "</div>";
    var here_ = function (body) { return { key: "m:items", npc: who, name: firstName(who), role: v.name, body: body }; };
    if (v.refuse) return here_(html);
    if (v.soldOut && !said) html += '<p class="small">' + inline(v.soldOut) + "</p>";
    html += '<div class="wares">' + v.items.map(function (it) {
      if (it.sold) return '<div class="ware sold"><b>' + esc(it.name) + '</b><span class="note">Sold</span></div>';
      var crewNote = "From crew gold: morale −" + it.crew.morale + (it.crew.pressure ? ", Pressure +" + it.crew.pressure : "");
      var lock = it.full ? "You carry three already" : null;
      return '<div class="ware"><b>' + esc(it.name) + '</b><span class="note">' + esc(it.tier) + " · " + esc(PC.data.items.SLOT_NAMES[it.slot] || (it.slot === "inventory" ? "Kept in the inventory" : it.slot)) + "</span>" +
        '<span class="small what">' + esc(it.effect) + (it.inert ? ' <span class="note">(' + esc(it.inert) + ")</span>" : "") + "</span>" +
        '<span class="pay"><button class="secondary" data-act="shopbuy" data-i="' + it.i + '" data-from="purse"' + (lock || !it.purseOk ? " disabled" : "") + ">" + gold(it.price) + " from your purse</button>" +
        '<button class="secondary" data-act="shopbuy" data-i="' + it.i + '" data-from="crew"' + (lock || !it.crewOk ? " disabled" : "") + ' title="' + esc(crewNote) + '">' + gold(it.price) + " crew gold</button></span>" +
        '<span class="note">' + esc(lock || crewNote) + "</span></div>";
    }).join("") + "</div>";
    // Selling (§32.5): what's in the inventory, at 40%, into the purse.
    var inv = PC.items.view(state).inventory.map(function (it) { return { it: it, info: PC.shop.sellInfo(state, it.name) }; }).filter(function (x) { return x.info && !x.info.why; });
    if (inv.length) html += '<div class="h4" style="margin-top:10px">Sell to the shop</div><p class="note" style="margin:0 0 4px">Forty percent of its price, into your purse. Take off what you\'re wearing first.</p>' +
      inv.map(function (x) { return '<div class="buyrow"><span>' + esc(x.it.name) + (x.it.count > 1 ? " ×" + x.it.count : "") + '</span> <button class="secondary" data-act="shopsell" data-item="' + esc(x.it.name) + '">Sell · ' + gold(x.info.gold) + "</button></div>"; }).join("");
    return here_(html + '<p class="note">The shelves restock every season. Buying from crew gold costs the crew\'s goodwill: −1 morale per 200 gold, and Pressure +1 for every 3,000 spent on yourself since the last split.</p>');
  }

  // ---- The Trade Master (§27.7) ------------------------------------------------------
  function tradeMasterCard() {
    var id = N().here(state), who = N().slotNpc(id, "trademaster");
    if (!who) return null;
    var L = N().nodeData(id).lines.trademaster;
    var ts = state.tradeShip;
    var html = "";
    var g = PC.npcs.serviceLevel(state, who) == null ? L.refuse : ts && ts.node === id ? L.already : L.greet;
    html += state.location.say && state.location.say.to === who ? sayFor(who) : '<div class="say">' + inline(g) + "</div>";
    if (ts) html += '<p class="small">Your trade ship: <b>' + esc(ts.ship.name || ts.ship.cls) + "</b>, enrolled at " + esc(PC.world.placeName(ts.node)) + " · earns about " + gold(PC.world.tradeIncome(ts.ship, ts.node)) + " gold a season · " + gold(ts.ledger || 0) + " waiting to collect.</p>";
    var list = PC.world.tradeOptions(state);
    if (!list.length) html += '<p class="note">' + (ts ? "Bring in another kept prize to swap her." : inline(L.offer) + " You have no kept prize ship to enroll.") + "</p>";
    else {
      html += '<p class="small">' + (ts ? "Swap her for a kept prize: you pay only what the new ship costs over what you put into the old one, and the old one rejoins your fleet." : inline(L.offer)) + "</p>";
      html += list.map(function (o) {
        return '<div class="buyrow" style="flex-wrap:wrap"><span><b>' + dirtyName(o.name, o.dirty) + '</b> <span class="note">' + esc(o.cls + " · " + o.cargo + " cargo · earns about " + o.income + " a season") + "</span></span> " +
          '<button class="secondary" data-act="enroll" data-ship="' + esc(o.id) + '"' + (o.lock ? " disabled" : "") + ">" + (o.swap ? "Swap · " : "Enroll · ") + gold(o.due) + " from your purse</button>" +
          (o.lock ? '<span class="lock">' + esc(o.lock) + "</span>" : "") + "</div>" +
          '<p class="note" style="margin:2px 0 8px">Buyout ' + gold(o.buyout) + " (into crew gold, a gift to the crew) + the fee " + gold(o.fee) + (o.swap ? "; you've put " + gold(o.cost - o.due) + " in already" : "") + ".</p>";
      }).join("");
    }
    return { key: "m:trade", npc: who, name: firstName(who), role: "trade master", body: html + '<p class="note">Earnings wait here until you come back for them. A trade ship can be lost at sea (worse in Hurricane season).</p>' };
  }

  function notInPrototype() { return settings.dev ? "Not in the prototype (the hunt arrives in Milestone 5)" : "Not in the prototype"; }

  // ---- Tavern (§41.5) ----

  // Three tabs (3g-3i): the keeper, the room, and officers for hire.
  function tavernMenu() {
    var id = N().here(state), keeper = N().slotNpc(id, "keeper"), room = roomList(), seats = N().tavernServiceCheck(state, 0).ok ? PC.officers.candidates(state).length : 0;
    var todo = room.filter(function (o) { return !o.lock; }).length;
    return counters([
      { key: "keeper", npc: keeper, name: firstName(keeper), role: "the keeper", body: keeperBody(id, keeper) },
      { key: "room", to: "around", name: "The Room", role: todo ? plural(todo, "thing") + " to do" : "nothing now", body: roomBody(room) },
      { key: "hire", to: "officers", name: "For Hire", role: seats ? plural(seats, "officer") : "nobody now", body: officersBlock() },
    ], "three");
  }

  function keeperBody(id, keeper) {
    var L = N().nodeData(id).lines.keeper, first = !N().firstTavernDone(state), asked = PC.rumors.keeperAsked(state);
    var html = '<div class="block">' + nameCard(keeper) + sayFor(keeper);
    if (first) html += '<p class="note">This is your first visit to the Tavern. Ask ' + esc(PC.npcs.get(state, keeper).first) + " for rumors" +
      (N().oneArmedHere(state) ? ", talk to the one-armed pirate in the room" : "") + ", or leave; the rest opens once your first visit is done.</p>";
    html += opts([opt({ act: "rumors", label: "“" + L.askRumors + "”", check: asked ? null : PC.checks.assess(state, PC.rumors.talkCheck(state), { conditions: ["Harbor"] }), done: asked,
      meta: asked ? "You've heard this season's rumors." : null, odds: "Clean: one more rumor. Setback: one fewer." })]
      // The keeper's other questions (§38.11, §41.5).
      .concat(N().keeperQuestions(state).map(function (q) { return opt({ act: "keeperq", attrs: 'data-q="' + esc(q.id) + '"', label: "“" + q.label + "”", done: q.asked }); }))) + "</div>" + nodeExtras("tavern");
    // Lodging (§24.12): Shore Leave and Long Shore Leave.
    html += '<div class="block"><h3>Lodging for the crew</h3>' + opts([1, 2].map(function (ap) {
      var c = N().lodgingCheck(state, ap), gain = (ap === 2 ? 15 : 10) + (N().nodeData(id).freePort ? 5 : 0);
      return opt({ act: "lodging", attrs: 'data-ap="' + ap + '"', label: ap === 2 ? "Long Shore Leave" : "Shore Leave", ap: ap, cost: gold(N().lodgingCost(state, ap)) + " crew gold",
        meta: "morale +" + gain + " · " + plural(ap, "action"), lock: c.ok ? null : c.why });
    })) + "</div>";
    return html + (first ? "" : '<div class="block">' + holdingsBlock("keeper") + "</div>");
  }

  // What there is to do in the room.
  function roomList() {
    var id = N().here(state), list = [], D = PC.data.minigames.drinking;
    if (N().oneArmedHere(state)) list.push({ act: "oneArmed", label: "Talk to the one-armed pirate", meta: "he sits with his mates, drinking" });
    var dk = PC.drinking.canDrink(state);
    list.push({ act: "drink", label: "Under the Table", ap: 1, cost: "1 action", meta: "out-drink " + ({ "Colonial Officer": "a navy officer", "Pirate": "a pirate" }[(D.pools[id] || {}).role] || "a local") + " for a rumor; the loser pays " + D.TAB[N().nodeData(id).tier], lock: dk.ok ? null : dk.why });
    var lp = PC.liarsdice.canPlay(state), st = PC.liarsdice.stakes(state);
    list.push({ act: "dice", label: "Liar's Dice", ap: 1, cost: "1 action", meta: st[0] + " to " + st[1] + " a game, from your purse", lock: lp.ok ? null : lp.why });
    var gi = N().tavernServiceCheck(state, 1);
    list.push({ act: "gather", label: "Gather Intelligence", ap: 1, meta: "ask around for rumors · 1 action", odds: "Clean: two rumors, you pick the kinds. Partial: one, you pick the kind. Setback: one, and people notice you asking.",
      check: gi.ok ? PC.checks.assess(state, PC.rumors.gatherCheck(state), { conditions: ["Harbor"] }) : null, lock: gi.ok ? null : gi.why });
    return list;
  }
  function roomBody(list) {
    var html = '<div class="block">' + sayFor("around");
    // Gather Intelligence: pick what to hear about right in its result (#15 of the build 0.9 pins).
    if (state.location.gatherPick) {
      var gpl = state.location.gatherPick.left || 1;
      html += '<div class="hotmenu"><h3>What do you want to hear about?' + (gpl > 1 ? " (" + gpl + " picks)" : "") + '</h3><div class="actions" style="margin:6px 0 0">' + PC.rumors.gatherTypes(state).map(function (t) {
        return '<button class="secondary" data-act="gatherpick" data-type="' + esc(t) + '">' + esc(t) + "</button>";
      }).join("") + "</div></div>";
    }
    return html + opts(list.map(opt)) + "</div>";
  }

  // Norfolk's own entries and the barkeep favor (Milestone 7, PR 5; records
  // §7 and §10, §16.6). The rules are in js/norfolk.js.
  function nodeExtras(place) {
    var id = N().here(state), f = state.flags, list = [];
    if (place === "tavern") {
      var fav = PC.norfolk.favorOffer(state);
      if (fav) list.push(opt({ act: "enter", attrs: 'data-scene="' + esc(fav.scene) + '"', label: "A favor for " + esc(PC.npcs.get(state, who("keeper")).first),
        meta: PC.text.render("once a season; do it well and {keeper.he} thinks better of you", state), lock: fav.ok ? null : fav.why }));
      if (id === "norfolk" && f.horace_met) {
        var NL = N().nodeData(id).lines;
        if (!f.nor_drunken_sailors) list.push(opt({ act: "dsask", label: f.asked_horace_help ? NL.drunkenSailors.askAgain : NL.drunkenSailors.ask }));
        var have = PC.norfolk.liquorAboard(state).reduce(function (a, x) { return a + x.n; }, 0);
        if (f.nor_drunken_sailors) list.push(opt({ act: "horacesell", label: PC.norfolk.dsOpen(state) ? "Bring Horace your good liquor" : "Sell Horace good liquor",
          meta: (PC.norfolk.dsOpen(state) ? "Drunken Sailors: " + PC.norfolk.delivered(state) + " of 30 delivered. He pays half again Norfolk's price for clean liquor, the plain price for dirty." :
            "A quarter over Norfolk's price for clean liquor, the plain price for dirty.") + " " + plural(have, "unit") + " aboard" + (PC.norfolk.pendragonOpen(state) ? " (no wine)" : "") + ".",
          lock: have ? null : "No good liquor aboard" }));
        list.push(opt({ act: "horaceask", attrs: 'data-q="advert"', label: NL.horaceAsk.advert, done: !!f.asked_horace_advert })); // greyed once asked (2-17)
        if (PC.norfolk.variantCActive(state) && !f.gregoire_bill_lead) list.push(opt({ act: "horaceask", attrs: 'data-q="bill"', label: NL.horaceAsk.bill }));
        if (!f.godfrey_hired && !PC.officers.aboard(state).some(function (o) { return o.id === "godfrey"; })) {
          list.push(opt({ act: "enter", attrs: 'data-scene="' + (f.godfrey_met ? "nor_godfrey_pay" : "nor_godfrey_talk") + '"', label: f.godfrey_met ? NL.horaceAsk.godfreyAgain : NL.horaceAsk.godfrey }));
        }
      }
    }
    if (!list.length) return "";
    return '<div class="block">' + (place === "tavern" ? "" : "<h3>Around the yard</h3>") + opts(list) + "</div>";
  }

  // The Apprentices' opening question sits right under Christoph's line
  // (Playtest Pins 0.8, #17). Talking them round costs no action (#18).
  function apprenticesOpt() {
    var id = N().here(state), f = state.flags;
    if (id !== "norfolk" || !(state.npcs.christoph || {}).met || f.nor_appr_done) return "";
    var failed = f.nor_appr_failed === PC.scenes.seasonStamp(state);
    return opts([opt({ act: "enter", attrs: 'data-scene="nor_appr"', label: "“" + N().nodeData(id).lines.apprentices.opening + "”",
      meta: "The Apprentices", lock: failed ? "Christoph wants you away from his ship until next season" : null })]);
  }

  // How he stands with someone, once it's more than Neutral.
  function warmth(id) { var w = PC.npcs.get(state, id).rungName; return w === "Neutral" ? "" : UI.relWord(w); }

  var LETTER_DOES = "Frisian Standing drops 10 and stays at −10 or below while you hold it. Ships of France, Sicily, Spain, Frisia and Ireland become lawful prizes, with clean cargo. The Admiral takes 10% of every clean sale. Your Avalon Heat is cleared, and your Avalon Standing rises to at least 0. It's binding once taken.";

  // The Admiralty House (§17.4.3; js/admiralty.js): Lieutenant Howe's menu.
  function admiraltyMenu() {
    var A = PC.admiralty, LA = N().nodeData("norfolk").lines.admiralty, f = state.flags;
    // His greeting, or what he last said. No portrait, like the other counters.
    var html = '<div class="block"><p class="host"><b>Lieutenant Howe</b>, flag lieutenant' + warmth("howe") + "</p>" +
      (state.location.say && state.location.say.to === "howe" ? sayFor("howe") : '<p class="greet">' + inline(PC.text.render(A.greeting(state), state)) + "</p>");
    if (A.refused(state)) return html + '<p class="note">Lieutenant Howe won\'t deal with you.</p></div>';
    var list = [];
    // The board is by the door; reading it takes nothing.
    if (f.admiralty_board_open) {
      var up = (f.a_wanted_man_done ? 0 : 1) + (PC.bounties && PC.bounties.posting(state) ? PC.bounties.board(state).cards.length : 0);
      list.push(opt({ act: "boardopen", label: "Read the Notice Board", cost: up ? plural(up, "notice") : null }));
    }
    // An audience with the Admiral.
    list.push(opt({ act: "keyaudience", label: "“" + LA.askAudience + "”", meta: PC.letters.band(state, "key") === "Respected" || PC.letters.band(state, "key") === "Trusted" ? "he'll see you" : null }));
    // Key's letter: Howe's standing offer.
    var lo = A.letterOffer(state);
    if (lo) list.push(opt({ act: "keyletter", label: "“Yes, I'd like my letter.”", cost: lo.price ? gold(lo.price) + " purse gold" : null, meta: "a letter of marque from Admiral Key · " + UI.tip("what it does", LETTER_DOES, "Admiral Key's letter"), lock: lo.ok ? null : lo.why }));
    // Key's pardon.
    var pc = A.canPardon(state), price = A.pardonPrice(state);
    if (state.meters.heat.avalon > 0) list.push(opt({ act: "pardonask", label: "“" + LA.pardonAsk + "”",
      cost: price != null ? gold(price) + " purse gold" : null,
      meta: "clears your Avalon Heat (" + state.meters.heat.avalon + ") · " + UI.tip("the terms", "Avalon Standing +10, pirate Standing −10. Break it with a new offense against Avalon, and it's a betrayal.", "Key's pardon"),
      lock: pc.ok ? null : pc.why }));
    if (state.pardon) list.push(opt({ act: "nop", label: "You hold the Admiral's pardon.", meta: "any new offense against Avalon breaks it: a betrayal, and Key will hunt you for a year", done: true }));
    // Report a bounty (§17.4.3; M9 PR 3).
    var rep = PC.bounties ? PC.bounties.reportable(state) : [];
    if (!rep.length) list.push(opt({ act: "nop", label: "Report a bounty", lock: "Nothing to report yet" }));
    html += opts(list);
    if (rep.length) {
      html += "<h3>Report a bounty</h3>" + rep.map(function (x) {
        return '<p class="small" style="margin:6px 0 2px"><b>' + esc(x.name) + "</b>" + (x.kind === "straggler" ? " · a French straggler" : "") + "</p>" + opts(x.claims.map(function (c) {
          return opt({ act: "bountyreport", attrs: 'data-id="' + esc(x.id) + '" data-claim="' + esc(c.id) + '"', label: "“" + c.label + "”",
            check: c.lie ? PC.checks.assess(state, PC.bounties.lieCheck(state), { conditions: ["Official"] }) : null,
            meta: c.lie ? "a lie: paid the dead rate either way; caught, the Admiral will hear of it" : x.kind === "straggler" ? PC.data.bounties.STRAGGLER_REWARD + " gold" : c.id === "alive" ? "the alive rate" : "the dead rate" });
        }));
      }).join("");
    }
    // Ask Lieutenant Howe...
    html += "<h3>Ask Lieutenant Howe</h3>" + opts(A.questions(state).map(function (q) {
      return opt({ act: "howeask", attrs: 'data-q="' + esc(q.id) + '"', label: "“" + q.label + "”", done: q.asked });
    })) + "</div>";
    return html;
  }

  // The notice board (§17.4.8; from the end of Key's introduction): a page of
  // its own in the Admiralty House, the notices pinned side by side (2-19).
  function boardPanel() {
    var LA = N().nodeData("norfolk").lines.admiralty, f = state.flags;
    var html = '<div class="boardhead"><button class="secondary" data-act="boardclose">‹ Back</button><h2 class="title">The Notice Board</h2></div>' +
      (!view().boardFirst ? "" : '<p class="prose">' + esc(LA.boardBlurb) + "</p>") +
      (state.location.say && state.location.say.to === "howe" ? '<div class="block">' + sayFor("howe") + "</div>" : "");
    var freddy = f.a_wanted_man_done ? "" : notice({ face: '<img class="wface" src="' + assetUrl(PC.data.art.path("small/freddy_kane")) + '" alt="Portrait of Frederick Kane">', name: "Frederick Kane", as: "called “Freddy Fearless”", alive: "1,500", dead: "750",
      text: "For piracy against the shipping of Avalon. A known associate of Amber Jack. Last seen near Ocracoke. Sails the <i>Deadly Delight</i>, a well-armed sloop.", state: "taken", stateText: "Assigned to you, by Key's own seal" });
    var posting = PC.bounties && PC.bounties.posting(state);
    return html + '<div class="corkboard"><div class="brass">By Order of the Admiralty</div>' + (posting ? bountyCards(freddy) : '<div class="board">' + freddy + "</div>" + '<p class="boardnote mood-paper">' + esc(LA.boardMore) + "</p>") + "</div>";
  }

  // One notice: the face, the name and the reward side by side, then the crime.
  function notice(o) {
    return '<div class="notice pinned mood-paper"><div class="bface">' + o.face + '<p class="bname">' + esc(o.name) + "<span>" + esc(o.as) + '</span><span class="reward"><b>' + o.alive + " alive</b> " + o.dead + " dead</span></p></div>" +
      "<p>" + o.text + "</p>" + (o.act || "") + (o.stateText ? '<p class="bstate s-' + o.state + '">' + (o.state === "taken" || o.state === "collected" ? "✓ " : "") + esc(o.stateText) + "</p>" : "") + "</div>";
  }

  // The notice board's generated notices (§17.4.8; M9 PR 3): parchment
  // cards with the silhouette ("Likeness unknown"), crimes, waters, ship,
  // reward and a status stamp; Take the bounty or Leave it.
  var STAMP = { open: "", taken: "Assigned to you", captured: "Assigned to you", collected: "Collected", deceased: "Deceased", expired: "Gone" };
  function bountyCards(first) {
    var Bn = PC.bounties, bd = Bn.board(state), BL = PC.data.bounties.lines, html = "";
    if (bd.fresh) html += '<p class="small"><i>' + esc(BL.fresh) + "</i></p>";
    if (bd.empty) html += '<p class="note">' + esc(BL.empty) + "</p>";
    html += '<div class="board">' + (first || "") + bd.cards.map(function (n) {
      var w = PC.data.hunt.WATERS[n.waters].name;
      return notice({ face: sil(56, 68), name: n.name, as: "likeness unknown", alive: gold(Bn.reward(state, n, "alive")), dead: gold(Bn.reward(state, n, "dead")),
        text: "For piracy near " + esc(PC.world.placeName(n.port)) + ". Last seen in " + esc(w) + ". Sails the <i>" + esc(n.ship) + "</i>, a " + esc(n.cls.toLowerCase()) + "." + (n.note ? "</p><p>" + esc(n.note) : ""),
        state: n.status === "captured" ? "taken" : n.status, stateText: STAMP[n.status] == null ? n.status : STAMP[n.status],
        act: n.status === "open" ? '<button class="primary" data-act="bountytake" data-id="' + esc(n.id) + '">Take the bounty</button>' : "" });
    }).join("") + "</div>";
    Bn.seen(state);
    return html;
  }

  // Officer recruitment (§25.7): two seats a season.
  function officersBlock() {
    var html = '<div class="block">' + sayFor("officers");
    var chk = N().tavernServiceCheck(state, 0);
    if (!chk.ok) return html + '<p class="note">' + esc(chk.why) + ".</p></div>";
    PC.officers.candidates(state).forEach(function (c) {
      var held = PC.officers.holding(state, c.type);
      var hc = PC.officers.hireCheck(state, c);
      html += '<section class="hire"><div class="hface">' + (c.named ? castFrame(c.id, { w: 66, known: true }) : sil(66, 80)) + "<div><h3>" + esc(c.full || (c.first + " " + c.last)) + '</h3><span class="faded">' + esc(c.type) + ", " + c.age + "</span></div></div>" +
        '<div class="prose">' + prose(PC.officers.hiringText(state, c)) + "</div>" +
        (held ? '<p class="note">Hiring ' + esc(c.first) + " replaces " + esc(held.first) + (held.mentor ? ", your mentor," : "") + " (your " + esc(held.type) + "), who is dismissed with " + PC.officers.dismissPay(state) + " crew gold.</p>" : "") +
        '<button class="' + (hc.ok ? "primary" : "second") + '" data-act="hireofficer" data-officer="' + esc(c.id) + '"' + (PC.officers.apNeeded(state) ? ' data-cost-ap="1"' : "") + (hc.ok ? "" : " disabled") + ">Hire " + esc(c.first) + "<small>" + (hc.ok ? gold(PC.officers.FEE) + " crew gold" + (PC.officers.apNeeded(state) ? " · 1 action" : "") : esc(hc.why)) + "</small></button></section>";
    });
    return html + "</div>";
  }

  // ---- Docks (§41.8) ----

  var TIER_TIP = {
    Green: "New to the sea. Counts 0 toward the crew's Skill.",
    Able: "A trained sailor. Counts 1 toward the crew's Skill.",
    Seasoned: "Has weathered fights and storms. Counts 2 toward the crew's Skill.",
    Veteran: "A hardened hand. Counts 3 toward the crew's Skill.",
  };

  // ---- Trade rows and baskets (build 0.14, PR 9; Menu Design Rulings 3c-3f, 4g) ----
  // One row a thing: its name, a coin beside its price, how many there are, and
  // a stepper whose number can be typed. What's in the boxes is kept for the
  // visit (view().box), so a haggle or a look at another tab doesn't empty them.
  function boxed(id, other) { var b = view().box || {}; return b[id] != null ? b[id] : other || 0; }
  UI.keepBox = function (box) {
    if (!state || !state.location || !state.location.place || !/^q-/.test(box.id)) return;
    var v = view(); (v.box = v.box || {})[box.id] = Math.floor(Number(box.value)) || 0;
  };
  function emptyBoxes(prefix) { var b = view().box || {}; Object.keys(b).forEach(function (k) { if (k.indexOf(prefix) === 0) delete b[k]; }); }
  function each(n) { return UI.COIN + gold(n) + " each"; }
  // ten: +10 in place of Max, for what's bought by the dozen (Playtest Pins 0.15, 2-12).
  function trow(o) {
    return '<div class="trow"><span class="tn"><b>' + o.name + "</b>" + (o.tag || "") + "<small><span>" + o.price + "</span> <span>" + esc(o.left) + "</span></small></span>" +
      (o.lock ? '<span class="note">' + esc(o.lock) + "</span>" : '<span class="withmax">' + qstep(o.id, o.n, o.max, 0) + '<button type="button" class="maxin" data-step="' + o.id + '" data-d="' + (o.ten ? '10" aria-label="Ten more">+10' : 'max">Max') + '</button></span>') + (o.after || "") + "</div>";
  }
  // Fills several boxes in one tap: Sell all, Clear, Fill every berth.
  function fillBtn(label, map) { return '<button type="button" class="secondary" data-fill="' + esc(JSON.stringify(map)) + '">' + label + "</button>"; }
  function zeros(ids) { var m = {}; ids.forEach(function (i) { m[i] = 0; }); return m; }
  // The one button under a basket: off while there's nothing in it.
  function basketBtn(act, attrs, words) {
    return '<div class="tradefoot"><button class="primary" data-act="' + act + '" ' + attrs + ">" + totalSlot(function () {
      var w = words(), btn = document.querySelector('.tradefoot [data-act="' + act + '"]');
      if (btn) btn.disabled = !w.ok;
      return w.html;
    }, "") + "</button></div>";
  }
  function twoTabs(act, list, on) {
    return '<nav class="twotabs">' + list.map(function (m) { return '<button class="' + (m[0] === on ? "on" : "") + '" data-act="' + act + '" data-mode="' + m[0] + '"' + (m[0] === on ? ' aria-current="true"' : "") + ">" + m[1] + "</button>"; }).join("") + "</nav>";
  }
  function afterRow(label, fn) { return '<div class="after"><span>' + label + "</span>" + totalSlot(function () { return "<b>" + fn() + "</b>"; }, "") + "</div>"; }

  function hullBar(sh) {
    var pct = Math.round(100 * sh.hull / sh.hullMax);
    return '<span class="hbar" role="img" aria-label="Hull ' + Math.round(sh.hull) + " of " + sh.hullMax + '"><i style="width:' + pct + '%"></i></span>';
  }
  // A ship at the yard: her woodcut, her name, her hull, one line of the rest.
  // stats: a line of her figures, for the Fleet page (Playtest Pins 0.15, 2-18).
  function yardShip(cls, name, sh, line, stats) {
    var art = PC.data.shipArt(cls);
    return '<div class="yardship">' + (art ? '<img src="' + assetUrl(art) + '" alt="">' : "") + "<div><b>" + name + "</b>" + hullBar(sh) +
      "<small>Hull " + Math.round(sh.hull) + " of " + sh.hullMax + " · " + line + "</small>" + (stats ? '<small class="shipstats">' + stats + "</small>" : "") + "</div></div>";
  }

  function levelPips(u, cap) {
    var out = "";
    for (var i = 1; i <= 5; i++) out += i <= u.level ? "●" : "<i>○</i>";
    return UI.tip(out, "Level " + u.level + " of 5. This yard works up to level " + Math.min(5, cap) + ".", u.name, "plain pips");
  }

  function docksMenu() {
    var id = N().here(state), wright = N().slotNpc(id, "shipwright");
    var fl = (state.fleet || []).filter(function (f) { return !f.out && !f.ally; });
    var harbor = null, hcfg = PC.data.holdings.NODES[id];
    // Norfolk's Harbormaster sits at the Docks: the warehouse and the home (§27.5).
    if (hcfg && hcfg.official.place === "docks") {
      var off = PC.holdings.seller(state, id, "warehouse");
      harbor = { key: "harbor", npc: off.npc, name: firstName(off.npc), role: "harbormaster", body: officialSay(id, off) + holdingsBlock("official") };
    }
    var list = [{ key: "yard", npc: wright, name: firstName(wright), role: "shipwright", body: yardBody(id, wright) },
      { key: "hands", to: "hands", name: "Hands", role: (state.crew.count + (state.crew.wounded || 0)) + " of " + state.ship.crewMax, body: handsBody() },
      { key: "ships", name: "Your Ships", role: fl.length ? plural(fl.length, "other") : "no others", body: shipsBody(fl) }, harbor].filter(Boolean);
    return counters(list, list.length === 3 ? "three" : "four") + nodeExtras("docks");
  }
  function keeperSay(who, line) { return state.location.say && state.location.say.to === who ? sayFor(who) : '<p class="greet">' + inline(line) + " " + warmth(who) + "</p>"; }

  // The shipwright: the whole repair is the main button, a part of it a line.
  function yardBody(id, wright) {
    var sh = state.ship, g = N().shipwrightGreeting(state);
    var html = keeperSay(wright, g.line) + apprenticesOpt();
    if (g.refuse) return html;
    html += yardShip(sh.type, esc(sh.name), sh, sh.guns + " of " + sh.gunsMax + " guns" + (sh.rigging === "frayed" ? " · frayed rigging" : ""));
    var missing = sh.hullMax - sh.hull, per = N().repairPerHp(state);
    if (missing > 0) {
      // Christoph's free repair (Playtest Pins 0.10, 1-4): the price says so.
      var free = !!state.flags.nor_free_repair && id === "norfolk";
      var cost = function (n) { return free ? "free (Christoph owes you one)" : gold(N().repairCost(state, n)) + " crew gold"; };
      var ap = N().repairTakesAP(state, missing), none = ap && state.ap.left < 1, broke = !free && N().repairCost(state, missing) > state.money.crew;
      html += '<button class="primary wide" data-act="repair" data-all="1"' + (ap ? ' data-cost-ap="1"' : "") + (none ? " disabled" : "") + ">Repair everything<small>" + cost(missing) + (ap ? " · 1 action" : "") + (none ? ", and you have none left" : "") + "</small></button>";
      var most = free ? missing : Math.max(1, Math.min(missing, afford(per))), big = Math.ceil(0.25 * sh.hullMax);
      html += '<details class="part"' + (none || broke ? " open" : "") + '><summary>Repair only part of it…</summary><div class="buyrow">' + qstep("q-repair", most, missing) +
        '<button class="secondary" data-act="repair" data-for="q-repair">' + totalSlot(function () { var n = val("q-repair"); return "Repair " + n + " · " + cost(n) + (N().repairTakesAP(state, n) ? " · 1 action" : ""); }, "") + "</button></div>" +
        '<p class="note">' + (free ? "Your next repair here is free, whatever its size." : each(per).replace(" each", " a point.")) + " " + big + " points or more takes an action." + (sh.rigging === "frayed" ? " Any repair fixes the frayed rigging." : "") + "</p></details>";
    } else html += '<p class="note">Her hull is sound. Nothing to fix.</p>';
    var cap = N().nodeData(id).yardMax;
    html += '<h3 class="trade">Ship Upgrades</h3><div class="trows">' + ["hull", "rigging", "guns"].map(function (t) {
      var u = N().upgradeInfo(state, t);
      return '<div class="trow"><span class="tn"><b>' + esc(u.name) + "</b> " + levelPips(u, cap) + "<small>" + esc(u.locked || u.effect) + "</small></span>" +
        (u.locked ? "" : '<button class="secondary buy" data-act="upgrade" data-track="' + t + '" aria-label="' + esc(u.name) + " level " + u.next + ", " + gold(u.cost) + ' crew gold">' + UI.COIN + "<b>" + gold(u.cost) + "</b></button>") + "</div>";
    }).join("");
    var room = sh.gunsMax - sh.guns, gp = N().gunPrice(state), most_ = Math.min(room, afford(gp));
    html += trow({ id: "q-guns", name: "Guns", price: each(gp), left: "room for " + room, n: Math.max(1, most_), max: Math.max(1, most_), lock: room <= 0 ? "Every port is full" : most_ <= 0 ? "Not enough crew gold" : null,
      after: room > 0 && most_ > 0 ? '<button class="secondary buy" data-act="guns" data-for="q-guns" title="Buy these guns">' + UI.COIN + totalSlot(function () { var b = document.querySelector('[data-act="guns"]'), n = val("q-guns"); if (b) b.disabled = !n; return "<b>" + gold(n * gp) + "</b>"; }, "") + "</button>" : "" });
    return html + "</div>";
  }

  // Mending and arming any other ship of his, right here (Playtest Pins 0.15, 2-19).
  function shipWork(f) {
    if (N().shipwrightGreeting(state).refuse) return "";
    var gap = Math.round(f.hullMax - f.hull), per = N().repairPerHp(state, f.id), most = Math.min(gap, afford(per)), rid = "q-fix-" + f.id, gid = "q-arm-" + f.id;
    var room = Math.max(0, (f.gunsMax || 0) - (f.guns || 0)), gp = N().gunPrice(state), guns = Math.min(room, afford(gp)), bigOne = function (n) { return N().repairTakesAP(state, n, f.id); };
    var buy = function (act, box, price, words) {
      return '<button class="secondary buy" data-act="' + act + '" data-for="' + box + '" data-ship="' + esc(f.id) + '" aria-label="' + words + '">' + UI.COIN + totalSlot(function () { var n = val(box), b = document.querySelector('[data-act="' + act + '"][data-for="' + box + '"]'); if (b) b.disabled = !n || (act === "repair" && bigOne(n) && state.ap.left < 1); return "<b>" + gold(Math.round(n * price)) + "</b>" + (act === "repair" && bigOne(n) ? " · 1 action" : ""); }, "") + "</button>";
    };
    return '<h3 class="trade">Work on Her</h3><div class="trows">' +
      trow({ id: rid, name: "Repairs", price: each(per).replace(" each", " a point"), left: gap > 0 ? gap + " to mend" : "sound", n: Math.max(1, most), max: Math.max(1, most), lock: gap <= 0 ? "Nothing to fix" : most <= 0 ? "Not enough crew gold" : null, after: gap > 0 && most > 0 ? buy("repair", rid, per, "Repair her") : "" }) +
      trow({ id: gid, name: "Guns", price: each(gp), left: "room for " + room, n: Math.max(1, guns), max: Math.max(1, guns), lock: room <= 0 ? "Every port is full" : guns <= 0 ? "Not enough crew gold" : null, after: room > 0 && guns > 0 ? buy("guns", gid, gp, "Buy guns for her") : "" }) + "</div>";
  }

  // His other ships, one open at a time: selling her is the main button (1-32),
  // with what it costs him said plainly; laying her up and moving guns beside.
  function shipsBody(fl) {
    var html = "", v = view(), kind = function (f) { return f.kind === "fleet" ? "fleet ship" : "prize ship"; };
    if (!fl.length) html += '<p class="note">You have no other ships. A prize you keep can be sold or laid up here.</p>';
    var f = fl.filter(function (x) { return x.id === v.ship; })[0] || fl[0];
    if (fl.length > 1) html += '<div class="shippick">' + fl.map(function (x) { return '<button class="secondary' + (x === f ? " on" : "") + '" data-act="yardship" data-ship="' + esc(x.id) + '"' + (x === f ? ' aria-current="true"' : "") + ">" + dirtyName(x.name || x.cls, x.dirty, false, true) + "</button>"; }).join("") + "</div>";
    if (f) {
      var p = N().hullSalePrice(state, f), hh = N().hullSaleHold(state, f.id), lu = N().canLayUp(state, f.id), pr = lu.price || N().layUpPrice(state, f);
      html += yardShip(f.cls, dirtyName(f.name || f.cls, f.dirty, false, true), f, (f.name ? f.cls.toLowerCase() + ", " : "") + kind(f) + " · " + plural(f.guns, "gun") + " · " + plural(f.crew || 0, "hand"));
      html += '<button class="primary wide" data-act="sellhull" data-ship="' + esc(f.id) + '"' + (p.ok ? "" : " disabled") + ">Sell her" + (p.ok ? " · " + gold(p.total) : "<small>" + esc(p.why) + "</small>") + "</button>";
      if (p.ok) html += '<p class="small cost2">You lose <b>' + hh.loses + " of your " + hh.capBefore + " hold</b>" + (hh.over ? ', and <b class="bad">' + hh.over + " slots of cargo go over the side</b>" : "") + "." + (f.crew ? " Her " + plural(f.crew, "hand") + (f.crew === 1 ? " goes" : " go") + " to your flagship, then to any other ship with room; the rest are paid off." : "") + "</p>";
      html += '<div class="bothbig small2"><button class="second" data-act="layup" data-ship="' + esc(f.id) + '"' + (lu.ok ? "" : " disabled") + ">Lay her up<small>" + (lu.ok ? gold(pr.up) + " now, " + gold(pr.season) + " a season" : esc(lu.why)) + "</small></button>" +
        '<button class="second" data-act="fleetopen" data-ship="' + esc(f.id) + '">Move hands and guns<small>either way, free</small></button></div>' + shipWork(f);
    }
    // Impounded here (§43.10): buy one back, from crew gold, then the purse.
    var held = PC.stash ? PC.stash.buyBacks(state) : [];
    if (held.length) html += '<h3 class="trade">Held by the Admiralty</h3><p class="note">A ship you buy back joins you as a prize ship, with hands from your flagship.</p><div class="trows">' +
      held.map(function (b) {
        return '<div class="trow"><span class="tn"><b>' + esc(b.name) + "</b><small>" + esc(b.type + " · " + plural(b.seasonsLeft, "season") + " left before she's sold off") + (b.ok ? "" : "<br>" + esc(b.why)) + "</small></span>" +
          '<button class="secondary buy" data-act="buyback" data-index="' + b.index + '"' + (b.ok ? "" : " disabled") + ">Buy her back · <b>" + gold(b.price) + "</b></button></div>";
      }).join("") + "</div>";
    // At anchor here (§22.7): take a laid-up ship back, 0 AP.
    var laid = N().laidUpHere(state), slots = N().layUpSlots(N().here(state)), leftover = Math.max(0, slots - laid.length);
    html += '<h3 class="trade">' + UI.tip("At anchor here", "A laid-up ship burns nothing, is safe from hurricanes, and stays here until you take her back. Her anchorage is paid then.", "At anchor", "plain") + "</h3>" +
      (laid.length ? '<div class="trows">' + laid.map(function (l) {
        var r = N().canRecover(state, l.ship.id);
        return '<div class="trow"><span class="tn"><b>' + dirtyName(l.ship.name || l.ship.cls, l.ship.dirty, false, true) + "</b><small>" + esc(l.ship.cls + " · needs " + plural(l.ship.crewMin || 0, "hand") + (l.owed ? " · " + gold(l.owed) + " owed when you take her back" : "")) + (r.ok ? "" : "<br>" + esc(r.why)) + "</small></span>" +
          '<button class="secondary buy" data-act="recover" data-ship="' + esc(l.ship.id) + '"' + (r.ok ? "" : " disabled") + ">Take her back</button></div>";
      }).join("") + "</div>" : "") + '<p class="note">' + (laid.length ? "" : "Nothing laid up. ") + (leftover ? "Room for " + leftover + (laid.length ? " more" : "") + "." : "No room for another.") + "</p>";
    // What each ship adds to the hold (A8 of the M5 playtest), for whoever wants the sum.
    if (fl.length) html += '<details class="part"><summary>The hold, ship by ship…</summary>' + holdBarHtml(holdNow()) + '<table class="grid"><tr><th>Ship</th><th>Adds</th></tr>' +
      PC.crew.holdByShip(state).map(function (h) { return "<tr><td>" + (h.id === "flagship" ? "<i>" + esc(h.name) + "</i>, your flagship" : dirtyName(h.name, h.dirty, false, true)) + "</td><td>" + h.cargo + "</td></tr>"; }).join("") + "</table></details>";
    return html;
  }

  // Hands for hire (§24.7, §41.8; Menu Design Rulings 4g): one basket.
  function handsBody() {
    var sh = state.ship, avail = N().poolAvailable(state), berths = PC.crew.berths(state), aboard_ = state.crew.count + (state.crew.wounded || 0);
    var html = sayFor("hands") + docksRollBlock();
    // His other ships' crews (P9 of the build 0.9 playtest pins), when he has any.
    var fl = (state.fleet || []).filter(function (f) { return !f.out && !f.ally; });
    html += '<p class="small">' + (fl.length || state.crew.wounded ? "<i>" + esc(sh.name) + "</i>: " + aboard_ + " of " + sh.crewMax + (state.crew.wounded ? ", " + state.crew.wounded + " wounded" : "") + fl.map(function (f) { return " · " + esc(f.name || f.cls) + ": " + (f.crew || 0) + " of " + (f.crewMax || f.crew || 0) + (f.crewMin ? " (min " + f.crewMin + ")" : ""); }).join("") + ". " : "") + (UI.sailWords("Min ", " to sail her.").replace(/^you can sail her alone$/, "You can sail her alone.")) + "</p>";
    // Broke and short of hands: men who'll come for a share (1-49).
    var share = N().shareOffer(state);
    if (share) html += '<p class="notice warn">You need ' + plural(share.n, "more hand") + " to sail, and you can't afford to sign them.</p>" +
      opts([opt({ act: "signshare", label: "Offer them a share instead of pay", ap: share.ap || null, cost: share.ap ? "1 action" : null, meta: plural(share.n, "Green hand") + ", for nothing up front.", lock: share.ok ? null : share.why })]);
    var tiers = PC.data.economy.TIER_ORDER.filter(function (t) { return avail[t] || (N().season(state).pool[t]); });
    var why = N().poolReason(state); // 2-17: say why the pool is closed or thin
    if (why) html += '<p class="note">' + esc(why) + "</p>";
    if (!tiers.length) { if (!why) html += '<p class="note">Nobody is looking for a berth.</p>'; }
    else {
      var bid = function (t) { return "q-hire-" + t; }, ids = tiers.map(bid);
      var ask = function () { var a = {}; tiers.forEach(function (t) { a[t] = val(bid(t)); }); return a; };
      var sum = function () { var p = N().trimPlan(state, ask()), n = 0, c = 0; tiers.forEach(function (t) { n += p[t]; c += p[t] * N().signingCost(state, t); }); return { n: n, cost: c }; };
      // A box stops at what the berths and crew gold leave after the others (B34).
      tiers.forEach(function (t) {
        UI.liveMax[bid(t)] = function () {
          var b = berths, g = state.money.crew;
          tiers.forEach(function (u) { if (u !== t) { var n = val(bid(u)); b -= n; g -= n * N().signingCost(state, u); } });
          return Math.max(0, Math.min(avail[t], b, Math.floor(g / N().signingCost(state, t) + 1e-9)));
        };
      });
      html += '<div class="trows">' + tiers.map(function (t) {
        var c = N().signingCost(state, t), max = Math.min(avail[t], berths, afford(c));
        return trow({ id: bid(t), name: UI.tip(t, TIER_TIP[t] || "", t, "plain"), price: each(c), left: avail[t] + " waiting", n: boxed(bid(t)), max: max, lock: max > 0 ? null : !avail[t] ? "None left" : !berths ? "No berths" : "Not enough crew gold" });
      }).join("") + "</div>";
      var fill = {}, fp = N().fillPlan(state); tiers.forEach(function (t) { fill[bid(t)] = fp[t] || 0; });
      html += '<div class="tools"><span></span>' + fillBtn("Fill every berth", fill) + fillBtn("Clear", zeros(ids)) + "</div>";
      html += afterRow("Berths after", function () { return (aboard_ + sum().n) + " of " + sh.crewMax; }) +
        // P9: what the food aboard feeds at the new crew size.
        afterRow("Your " + PC.crew.food(state) + " provisions feed them for", function () { var heads = PC.world.headsAtSea(state) + sum().n; return wholeActions(PC.world.apOfFood(state, heads)); });
      html += basketBtn("signhands", 'data-tiers="' + tiers.join(",") + '"', function () { var x = sum(); return { ok: x.n > 0, html: "Sign " + plural(x.n, "hand") + " · " + gold(x.cost) }; });
    }
    // Put hands ashore (§24.7)
    var have = PC.data.economy.TIER_ORDER.filter(function (t) { return state.crew.tiers[t]; }), off = PC.crew.payOffEach(state);
    if (have.length) html += '<details class="part"><summary>Put hands ashore…</summary><p class="small">Each leaves with ' + off + ' crew gold. No hard feelings.</p><div class="trows">' + have.map(function (t) {
      return '<div class="trow"><span class="tn"><b>' + t + "</b><small>" + state.crew.tiers[t] + " aboard</small></span>" + qstep("q-off-" + t, 1, state.crew.tiers[t]) + '<button class="secondary buy" data-act="payoff" data-tier="' + t + '" data-for="q-off-' + t + '">Ashore</button></div>';
    }).join("") + "</div></details>";
    return html;
  }

  // ---- Holdings (§27.5, §27.6; M9 PR 7) -----------------------------------------------
  function officialSay(id, off) {
    if (state.location.say && state.location.say.to === off.npc) return sayFor(off.npc);
    var sl = PC.npcs.serviceLevel(state, off.npc);
    return '<div class="say">' + inline(sl == null ? off.lines.refuse : (off.lines.greet[String(sl)] || off.lines.greet["0"])) + "</div>";
  }
  // The rows a seller offers here: buy, upgrade, sell back.
  function holdingsBlock(sellerKey) {
    var id = N().here(state), cfg = PC.data.holdings.NODES[id];
    if (!cfg) return "";
    var list = PC.holdings.offers(state, id, sellerKey);
    if (!list.length) return "";
    var s = PC.holdings.seller(state, id, list[0].type), L = s.lines;
    var all = list.every(function (o) { return o.owned; }) && L.allSold;
    var html = '<div class="svc"><h4>' + (sellerKey === "keeper" ? "A share in the tavern" : "Property for sale") + '</h4><p class="small">' + inline(all ? L.allSold : L.offered) + "</p>";
    html += list.map(function (o) {
      if (!o.owned) {
        var what = o.type === "home" ? "no income; " + plural(PC.holdings.homeSpots(id), "display spot") + " for art, curios and relics, which work wherever you are" :
          "about " + gold(o.income) + " gold a season" + (o.type === "tavern" ? ", and a free rumor" : "") + ", from next season";
        return opts([opt({ act: "holdbuy", attrs: 'data-type="' + o.type + '"', label: o.type === "tavern" ? "Buy a share" : (o.type === "home" ? "Buy a " : "Buy the ") + o.name.toLowerCase(), cost: gold(o.price) + " purse gold", meta: what, lock: o.lock ? what.charAt(0).toUpperCase() + what.slice(1) + ". " + o.lock : null })]);
      }
      var h = o.holding;
      if (h.destroyed) return '<div class="buyrow" style="flex-wrap:wrap"><span style="flex:1 1 320px"><b style="font-weight:normal">Your ' + esc(o.name.toLowerCase()) + '</b> <span class="note">· in ruins · pays nothing</span></span> ' +
        '<button class="secondary" data-act="holdrebuild" data-type="' + o.type + '"' + (o.lock || o.rebuildLock ? " disabled" : "") + ">Rebuild · " + gold(o.rebuild) + "</button> " +
        '<button class="link" data-act="holdabandon" data-type="' + o.type + '">Leave it</button>' +
        '<span class="note" style="flex-basis:100%">Rebuilt at half of everything you put in, at today\'s prices; back at its full level, paying from next season. A ruin sells back for nothing.' + (o.rebuildLock ? " " + esc(o.rebuildLock) : "") + "</span>" +
        (o.lock ? '<span class="lock" style="flex-basis:100%">' + esc(o.lock) + "</span>" : "") + "</div>";
      if (h.confiscation) return '<div class="buyrow" style="flex-wrap:wrap"><span style="flex:1 1 320px"><b style="font-weight:normal">Your ' + esc(o.name.toLowerCase()) + '</b> <span class="note">· the new owners dispute it · pays nothing until settled</span></span>' +
        o.confiscation.checks.map(function (c) { return ' <button class="secondary" data-act="holdconf" data-type="' + o.type + '" data-check="' + c.type + '">' + esc(c.type) + "</button>"; }).join("") +
        '<span class="note" style="flex-basis:100%">' + esc(o.confiscation.checks.map(function (c) { return c.type; }).join(" or ")) + ", DR " + o.confiscation.checks[0].dr + ". Clean: you keep it. Partial: you keep it for " + gold(o.confiscation.fee) + " gold from your purse. Setback: it's seized.</span></div>";
      var row = '<div class="buyrow" style="flex-wrap:wrap"><span style="flex:1 1 320px"><b style="font-weight:normal">Your ' + esc(o.name.toLowerCase()) + "</b>" +
        (o.type === "home" ? "" : ' <span class="note">· ' + (h.level ? "upgrades " + h.level + " of 2" : "no upgrades") + " · " + (h.on ? gold(PC.holdings.income(h)) + " a season" : "pays from next season") + (h.ledger ? " · " + gold(h.ledger) + " waiting" : "") + "</span>") + "</span>";
      if (o.upgrade) row += ' <button class="secondary" data-act="holdup" data-type="' + o.type + '"' + (o.lock || o.upgrade.lock ? " disabled" : "") + ">" + esc(o.upgrade.name.replace(/^PLACEHOLDER: /, "")) + " · " + gold(o.upgrade.price) + "</button>";
      row += ' <button class="link" data-act="holdsell" data-type="' + o.type + '">Sell it back · ' + gold(o.sellBack) + "</button>";
      if (o.upgrade) row += '<span class="note" style="flex-basis:100%">' + (o.upgrade.name.indexOf("PLACEHOLDER") === 0 ? "[PLACEHOLDER name] " : "") + "Upgrade " + o.upgrade.n + ": " + gold(o.upgrade.income) + " a season from the season after" + (o.type === "tavern" && o.upgrade.n === 2 ? ", and one more rumor" : "") + "." + (o.upgrade.lock ? " " + esc(o.upgrade.lock) : "") + "</span>";
      if (o.lock) row += '<span class="lock" style="flex-basis:100%">' + esc(o.lock) + "</span>";
      return row + "</div>";
    }).join("");
    return html + '<p class="small">' + UI.tip("What if it goes wrong?", "Selling back pays half of everything you've put in, at today's prices, plus what's waiting. If your Standing here falls to Hostile, you get one season's warning before your holdings are seized. A raid on the town destroys them; they can be rebuilt.", "Owning property") + "</p></div>";
  }
  function clerkMenu() {
    var id = N().here(state), off = PC.holdings.seller(state, id, "warehouse");
    return '<div class="block">' + nameCard(off.npc, "Harbor Clerk") + officialSay(id, off) + holdingsBlock("official") + "</div>" + nodeExtras("clerk");
  }

  // ---- The stash (§20.8, §27.2; the Stash Handoff S1-S7; M10 PR 1) ----------
  function stashLoc() {
    var L = PC.data.stash.location, has = PC.stash.isHere(state);
    return { name: L.name, blurb: has ? L.blurb : L.blurbNew };
  }
  function stashMenu() {
    var S = PC.stash, a = S.access(state), here_ = S.isHere(state), g = S.gold(state);
    var html = sayFor(null);
    // S4: soldiers between the captain and the chest (Enemy with the controller).
    if (!a.ok && a.needsCheck) {
      html += '<div class="svc"><h4>Getting to it</h4><p class="small">' + inline(PC.data.stash.lines.access.intro) + "</p>" +
        opts(["Bribe", "Light Fingers"].map(function (t) {
          return opt({ act: "stashaccess", attrs: 'data-type="' + t + '"', label: t === "Bribe" ? "Grease a few palms" : "Slip past the patrols", check: PC.checks.assess(state, S.accessCheck(state, t), { conditions: ["Town"] }),
            meta: "Setback: Avalon or Frisian Heat +" + PC.data.stash.ACCESS_SETBACK_HEAT + ", and no stash this visit. Never jail." });
        })) + "</div>";
      return html;
    }
    if (!a.ok) return html + '<p class="notice warn">' + esc(a.why) + "</p>";
    var cb = S.canBury(state), cd = here_ ? S.canDig(state) : null, dig = here_ && view().stash === "dig", can = dig ? cd : cb, box = dig ? "q-dig" : "q-bury";
    if (here_) html += twoTabs("stashmode", [["bury", "Bury"], ["dig", "Dig Up"]], dig ? "dig" : "bury");
    else html += '<p class="small">Nothing buried yet. Bury gold from your purse and your stash is here. It\'s safe from anything that happens at sea, but you can only reach it here.</p>';
    var move = function () { return can.ok ? (dig ? -1 : 1) * val(box) : 0; };
    var pile = function (cls, label, n, sign) {
      return '<div class="pile ' + cls + '"><span class="lab">' + label + "</span>" + totalSlot(function () { return "<b>" + gold(n + sign * move()) + "</b>"; }, "") + "<small>" + gold(n) + " now</small></div>";
    };
    if (can.ok) html += '<div class="stashnum">' + qstep(box, boxed(box, dig ? can.max : Math.min(can.max, 1000)), can.max, 1, false, Math.min(50, can.max)) + fillBtn("All", (function () { var m = {}; m[box] = can.max; return m; })()) + "</div>";
    html += '<div class="piles">' + pile("", "Your purse after", state.money.purse, -1) + pile("buried", "Buried after", here_ ? g : 0, 1) + "</div>";
    html += can.ok ? '<button class="primary wide" data-act="' + (dig ? "stashdig" : "stashbury") + '" data-for="' + box + '" data-cost-ap="1">' + totalSlot(function () { return (dig ? "Dig up " : "Bury ") + gold(val(box)); }, "") + "<small>1 action</small></button>" : '<p class="note">' + esc(can.why) + "</p>";
    if (dig && can.ok) html += '<p class="note">Dig it all up and you can bury it somewhere else.</p>';
    var sk = S.skimInfo(state);
    if (sk) {
      html += '<h3 class="trade">Skim the Crew\'s Chest</h3><p class="small">Once a season, straight into the stash. ' + UI.tip("What if you're caught?", "The gold stays put and the crew won't forget it: you lose morale, and Pressure rises. The more you take, the harder it is to hide. What each costs is behind its odds.", "Caught skimming") + "</p>";
      html += sk.ok ? opts(sk.tiers.map(function (t) {
        return opt({ act: "stashskim", attrs: 'data-pct="' + t.pct + '"', label: "Take " + gold(t.gold), cost: t.pct + "% of it", check: PC.checks.assess(state, t.check, { conditions: ["Ship"] }),
          odds: "Caught: morale " + String(t.morale).replace("-", "−") + ", Pressure +" + t.pressure + "." + (PC.data.stash.SKIM_PARTIAL_MORALE ? " Partial: you get the gold, but morale " + String(PC.data.stash.SKIM_PARTIAL_MORALE).replace("-", "−") + "." : "") });
      })) : '<p class="note">' + esc(sk.why) + "</p>";
    }
    return html;
  }

  // ---- Optional rolls (§41.1): marked optional, every outcome stated ----

  // Haggle (§11.4 as changed by §41.13): once per merchant per season,
  // before the first trade there.
  function haggleBlock(npc) {
    var c = N().haggleCheck(state, npc), h = (N().season(state).haggle || {})[npc];
    if (h) {
      var pct = Math.round(Math.abs(N().HAGGLE[h]) * 100);
      // The result stands out as a result (the author's phone notes).
      return rbox(h, '<p style="margin:0"><b>' + (N().HAGGLE[h] > 0 ? "You talked the prices down" : "The haggling went badly") + ":</b> prices " + pct + "% " +
        (N().HAGGLE[h] > 0 ? "in your favor" : "against you") + " here this season.</p>", "haggle:" + npc + ":" + h + ":" + PC.state.stamp(state), "slim");
    }
    if (!c.ok) return "";
    return opts([opt({ act: "haggle", attrs: 'data-npc="' + esc(npc) + '"', label: "Haggle first", cost: "once a season",
      check: PC.checks.assess(state, N().haggleRoll(state, npc), { conditions: N().haggleConditions(state, npc) }),
      odds: "Before your first trade here. Clean: prices 10% better. Partial: 5% better. Setback: 10% worse, for the season." })]);
  }

  // The Docks roll (§11.4, §41.8): once a visit, before signing.
  function docksRollBlock() {
    var d = state.location.docksRoll;
    if (d && d.visit === state.location.visit) {
      var t = d.outcome === "clean" ? "a third of the hands you sign come aboard a tier better" + (d.upgraded ? " (" + d.upgraded + " so far)" : "") :
        d.outcome === "setback" ? (d.lost ? plural(d.lost, "Seasoned or Veteran hand") + " signed elsewhere" : "nobody worth losing was waiting") : "the hands are what they look like";
      return rbox(d.outcome, '<p class="small" style="margin:0"><b>Sized up the hands:</b> ' + esc(t) + ".</p>", null, "slim");
    }
    var c = N().docksRollCheck(state);
    if (!c.ok) return "";
    return opts([opt({ act: "docksroll", label: "Size them up", cost: "once a visit",
      check: PC.checks.assess(state, N().docksCheck(state), { conditions: N().docksConditions(state) }),
      odds: "Before you sign. Clean: a third of the hands you sign come a tier better. Setback: a third of the pool's Seasoned and Veteran hands are gone." })]);
  }

  // ---- Merchant (§41.9) ----

  // The hold as a stacked bar (§21.15; A6-A8 of the M5 playtest):
  // provisions, goods, treasure (five units a slot), then whatever is being
  // taken on (hatched), then the free space. extra: { slots, label } for
  // the cargo picker; cap overrides the capacity (a hull being kept).
  var HOLD_INK = { prov: "var(--sea)", goods: "var(--faded)", treasure: "var(--gilt)", dirtyT: "var(--accent)", add: "var(--good)", over: "var(--bad)" };
  function holdBarHtml(o) {
    var per = PC.data.economy.TREASURE_PER_SLOT;
    var cap = o.cap, tSlots = Math.ceil(o.treasure / per), used = o.prov + o.goods + tSlots + (o.add || 0);
    var scale = Math.max(cap, used, 1);
    var seg = function (n, color, label, cls) { return n > 0 ? '<i class="' + (cls || "") + '" title="' + esc(label + ": " + n) + '" style="width:' + (100 * n / scale) + "%;background:" + color + '"></i>' : ""; };
    var tD = o.treasure ? tSlots * (o.treasureDirty || 0) / o.treasure : 0;
    var over = used - cap;
    return '<div class="holdbar">' + seg(o.prov, HOLD_INK.prov, "Provisions") + seg(o.goods, HOLD_INK.goods, "Goods") + seg(tSlots - tD, HOLD_INK.treasure, "Treasure") + seg(tD, HOLD_INK.dirtyT, "Dirty treasure") +
      seg(Math.min(o.add || 0, Math.max(0, cap - (used - (o.add || 0)))), HOLD_INK.add, o.addLabel || "Taking on", "new") + seg(Math.max(0, over), HOLD_INK.over, "Over the hold", "new") + "</div>" +
      '<div class="holdkey"><span><b style="background:' + HOLD_INK.prov + '"></b>Provisions ' + o.prov + "</span><span><b style=\"background:" + HOLD_INK.goods + '"></b>Goods ' + o.goods + "</span>" +
      '<span><b style="background:' + HOLD_INK.treasure + '"></b>Treasure ' + o.treasure + (o.treasureDirty ? " (" + o.treasureDirty + " dirty)" : "") + "</span>" +
      (o.add ? '<span><b class="new" style="background:' + HOLD_INK.add + '"></b>' + esc(o.addLabel || "Taking on") + " " + o.add + "</span>" : "") +
      "<span>Hold " + used + " of " + cap + " · " + (over > 0 ? '<i class="over">' + over + " over</i>" : Math.max(0, cap - used) + " free") + "</span></div>";
  }
  function holdNow() {
    return { cap: PC.crew.holdCapacity(state), prov: PC.crew.food(state), goods: PC.crew.goodsUnits(state), treasure: PC.crew.treasureUnits(state), treasureDirty: state.cargo.treasure.dirty || 0 };
  }

  // "12 lots".
  function wholeActions(a) {
    var n = Math.floor(a + 1e-9);
    if (n < 1) return a > 0 ? "less than 1 action" : "0 actions";
    return n + (n === 1 ? " action" : " actions");
  }
  function foodWords() { return PC.crew.food(state) + " lots"; }

  // Provisions as time at sea, short form for the strip: "4 actions".
  // Provisions read in whole actions at sea, no tilde or half (2-5).
  function seaTime(lots) {
    return wholeActions(lots * 5 / Math.max(1, state.crew.count + (state.crew.wounded || 0))) + " at sea";
  }
  function timeAtSea(lots) {
    return wholeActions(lots * 5 / Math.max(1, state.crew.count)) + " at sea for your " + state.crew.count + " hands";
  }

  function demandTag(g) {
    var d = N().demandOf(state, N().here(state), g);
    if (d === "Wants" || d === "Craves") return ' <span class="tnote good">wanted here</span>';
    if (d === "Glutted") return ' <span class="tnote bad">glutted</span>';
    return "";
  }
  var STORES = '<span class="tip plain" tabindex="0" data-tip="Your crew eats or drinks this." style="color:var(--faded)">' + ic("prov").replace("<svg", '<svg style="width:16px;height:16px;vertical-align:-2px"') + "</span>";

  function merchantMenu() {
    var id = N().here(state), prov = N().slotNpc(id, "provisioner"), g = N().greeting(state, id, prov, "provisioner");
    var html = keeperSay(prov, g.line);
    if (!g.refuse) {
      var sell = view().trade === "sell";
      html += haggleBlock(prov) + twoTabs("trademode", [["buy", "Buy"], ["sell", "Sell"]], sell ? "sell" : "buy") + (sell ? sellBody("provisioner") : buyBody(id, prov));
    }
    var list = [{ key: "m:prov", npc: prov, name: firstName(prov), role: "provisioner", body: html }];
    if (N().fenceOpen(state)) {
      var f = N().nodeData(id).fence, fg = N().greeting(state, id, f.npc, "fence");
      html = keeperSay(f.npc, fg.line);
      if (!fg.refuse) html += haggleBlock(f.npc) + sellBody("fence") + (state.flags.bobby_french_heard ? "" : opts([opt({ act: "askfrench", label: "Ask about the French" })]));
      list.push({ key: "m:fence", npc: f.npc, name: UI.npcName(f.npc), role: "fence", body: html });
    }
    list = list.concat([itemShopCard(), tradeMasterCard()]).filter(Boolean);
    return counters(list, list.length === 3 ? "three" : list.length > 3 ? "four" : "");
  }

  // What's under a merchant's list: the food and the hold as they'd be after.
  function afterTrade(sign, plan) {
    var h = holdNow(), per = PC.data.economy.TREASURE_PER_SLOT;
    return '<div class="aftertrade">' + totalSlot(function () {
      var food = h.prov, goods = h.goods, tr = h.treasure;
      plan().rows.forEach(function (r) { if (r.what === "provisions") food += sign * r.n; else if (r.what === "treasure") tr += sign * r.n; else goods += sign * r.n; });
      var used = food + goods + Math.ceil(tr / per);
      return '<span class="after"><span>Provisions after: <b>' + food + "</b></span><span>Hold after: <b>" + used + " of " + h.cap + "</b></span></span>" +
        '<span class="hbar"><i style="width:' + Math.min(100, Math.round(100 * used / Math.max(1, h.cap))) + '%"></i></span>' +
        (sign > 0 && used >= h.cap ? '<b class="full">The hold is full.</b>' : "");
    }, "") + "</div>";
  }
  function goodNote(g, buying) {
    var made = buying && (N().nodeData(N().here(state)).market.produces || {})[g];
    return (made ? ' <span class="tnote good">cheap here</span>' : demandTag(g)) + ((PC.data.goods[g] || {}).stores ? " " + STORES : "");
  }

  // Buying: provisions are a row like any other (§41.9; Menu Design Rulings 3c).
  function buyBody(id, prov) {
    var stock = N().season(state).stock, free = PC.crew.slotsFree(state);
    var rows = [{ what: "provisions", name: UI.tip("Provisions", "One feeds 5 hands for an action at sea. The " + PC.crew.food(state) + " aboard are " + timeAtSea(PC.crew.food(state)) + ".", "Provisions", "plain"), each: N().provisionsPrice(state), have: Infinity, left: PC.crew.food(state) + " aboard" }]
      .concat(Object.keys(stock).map(function (w) { return { what: w, name: esc(w), each: N().shopPrice(state, id, w, prov), have: stock[w], left: stock[w] + " left", tag: goodNote(w, true) }; }));
    rows.forEach(function (r) { r.id = "q-buy-" + slug(r.what); });
    var plan = function () { var b = {}; rows.forEach(function (r) { b[r.what] = val(r.id); }); return N().buyPlan(state, b); };
    rows.forEach(function (r) {
      UI.liveMax[r.id] = function () {
        var room = free, g = state.money.crew;
        rows.forEach(function (o) { if (o !== r) { var n = val(o.id); room -= n; g -= n * o.each; } });
        return Math.max(0, Math.min(r.have, room, Math.floor(g / r.each + 1e-9)));
      };
    });
    return '<div class="tools"><span>Tap a number to type it</span>' + fillBtn("Clear", zeros(rows.map(function (r) { return r.id; }))) + "</div>" +
      '<div class="trows">' + rows.map(function (r) {
        var max = Math.min(r.have, free, afford(r.each));
        return trow({ id: r.id, name: r.name, tag: r.tag ? " " + r.tag : "", price: each(r.each), left: r.left, n: boxed(r.id), max: max, ten: true, lock: max > 0 ? null : !r.have ? "Sold out" : !free ? "No room" : "Not enough crew gold" });
      }).join("") + "</div>" + afterTrade(1, plan) +
      basketBtn("buybasket", "", function () { var p = plan(); return { ok: p.units > 0 && p.fits && p.pays, html: "Buy · " + gold(p.gold) + "<small>from crew gold</small>" }; });
  }

  // Selling, to the provisioner (clean cargo and the crew's food) or the fence
  // (dirty). It opens with everything they'll take but the food (R6).
  function sellBody(buyer) {
    var fence = buyer === "fence", id = N().here(state), said = state.location.said || {};
    var who_ = PC.npcs.get(state, fence ? N().nodeData(id).fence.npc : N().slotNpc(id, "provisioner")), she = who_ && who_.gender === "f" ? "She" : "He";
    var left = fence ? N().fenceCapLeft(state) : N().provisionerCapLeft(state), all = N().sellEverything(state, buyer), pre = "q-sell-" + buyer + "-", sold = (view().sold || {})[buyer];
    var rows = N().sellable(state, buyer).map(function (r) {
      var t = r.what === "treasure", p = r.what === "provisions";
      return { what: r.what, have: r.have, id: pre + slug(r.what), each: p ? N().provisionsSellPrice(state) : N().unitPrice(state, buyer, r.what), name: p ? "Provisions" : dirtyName(t ? "Treasure" : r.what, fence), tag: t || p ? "" : " " + goodNote(r.what) };
    });
    var other = !fence && hasCargo("dirty") && !said.offerdirty ? opts([opt({ act: "offerdirty", label: "Offer dirty goods" })]) : fence && hasCargo("clean") && !said.offerclean ? opts([opt({ act: "offerclean", label: "Offer him clean goods" })]) : "";
    if (!rows.length) return '<p class="note">Nothing aboard ' + (fence ? "for him. He buys dirty treasure and goods only" : "to sell here") + ".</p>" + other;
    var plan = function () { var b = {}; rows.forEach(function (r) { b[r.what] = val(r.id); }); return N().sellPlan(state, buyer, b); };
    rows.forEach(function (r) {
      UI.liveMax[r.id] = function () {
        var c = left;
        rows.forEach(function (o) { if (o !== r) c -= val(o.id) * o.each; });
        return Math.max(0, Math.min(r.have, r.each > 0 ? Math.floor(c / r.each + 1e-9) : 0));
      };
    });
    var fill = zeros(rows.map(function (r) { return r.id; })); rows.forEach(function (r) { if (all[r.what]) fill[r.id] = all[r.what]; });
    var letter = !fence && PC.letters.letter(state), issuer = letter && PC.letters.issuer(letter.issuer);
    return '<div class="tools"><span>' + she + " can spend " + gold(left) + "</span>" + fillBtn("Sell all", fill) + fillBtn("Clear", zeros(Object.keys(fill))) + "</div>" +
      '<div class="trows">' + rows.map(function (r) {
        var max = Math.min(r.have, r.each > 0 ? Math.floor(left / r.each + 1e-9) : 0);
        return trow({ id: r.id, name: r.name, tag: r.tag, price: each(r.each), left: r.have + " aboard", n: boxed(r.id, sold ? 0 : all[r.what]), max: max, lock: max > 0 ? null : r.each > 0 ? she + " can't pay for one" : she + " has no use for it" });
      }).join("") + "</div>" + afterTrade(-1, plan) +
      (issuer ? '<p class="note">' + esc(issuer.name) + " takes " + Math.round(issuer.cut * 100) + "% of every clean sale. The total is what's left.</p>" : "") +
      basketBtn("sellbasket", 'data-buyer="' + buyer + '"', function () { var p = plan(); return { ok: p.units > 0, html: "Sell · " + gold(p.net) + "<small>to crew gold</small>" }; }) + other;
  }

  function earCard(o) { return '<li class="choice earcard"><b>' + esc(o.label) + '</b><div class="meta">' + o.meta + "</div>" + o.lines + "</li>"; }
  function hasCargo(kind) {
    if (state.cargo.treasure[kind]) return true;
    return Object.keys(state.cargo.goods).some(function (g) { return state.cargo.goods[g][kind]; });
  }

  function slug(s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-"); }

  // ---- Lilyhook's Graveyard (§41.10) ----

  function zoneTiers(type) {
    var S = PC.data.minigames.salvage;
    return S.ZONES[type].map(function (z) {
      var a = PC.checks.assess(state, { type: "Dive", dr: S.ZONE_DR[z] }, { conditions: ["Underwater"] });
      return esc(S.ZONE_NAMES[z]) + " " + tierWord(a.tier);
    }).join(" · ");
  }

  function graveyardMenu() {
    var S = PC.data.minigames.salvage;
    var greet = (S.greetings || {})[String(Math.max(-1, Math.min(3, PC.npcs.rung(state, "ollie"))))] || (S.greetings || {})["0"] || "";
    // Ollie's Winter line, the first Graveyard visit each Winter (§42.8).
    if (state.location.ollieWinter) greet = PC.data.weather.lines.ollieWinter;
    var html = '<div class="block"><p class="host"><b>Ollie Flanagan</b>, dive host' + warmth("ollie") + '</p><p class="greet">' + inline(greet) + "</p>";
    // A Dying Pirate's Wish: the Miranda is the only wreck until the mermaid comes up (§18.2).
    if (PC.salvage.mirandaPending(state)) {
      var rc = PC.salvage.canRetryMiranda(state);
      return html + '<div class="wreckcard"><h3>The <i>Miranda</i></h3><p>' + esc(S.miranda.flavor) + "</p><p>Ollie waits on the beach. Geezer's mermaid is still down there.</p>" +
        '<button class="' + (rc.ok ? "primary" : "second") + '" data-act="miranda" data-cost-ap="1"' + (rc.ok ? "" : " disabled") + ">Dive for the mermaid again<small>" + (rc.ok ? "1 action" : esc(rc.why)) + "</small></button></div></div>";
    }
    var cd = PC.salvage.canDive(state);
    var wrecks = PC.salvage.wrecksOnOffer(state, "ocracoke");
    if (state.location.firstLook) html += '<p class="note">' + esc(S.lines.offered) + (wrecks.some(function (w) { return w.type === "frigate"; }) ? " " + esc(S.lines.frigate) : "") + "</p>";
    if (!cd.ok) html += '<p class="redbox">' + esc(cd.why) + "</p>";
    wrecks.forEach(function (w) {
      var go = function (cls, act, label) { return '<button class="' + (cd.ok ? cls : "second") + '" data-act="' + act + '" data-cost-ap="1" data-wreck="' + esc(w.id) + '"' + (cd.ok ? "" : " disabled") + ">" + label + " <small>1 action</small></button>"; };
      html += '<div class="wreckcard"><h3>A ' + esc(titleCase(w.type)) + "</h3><p>" + esc(w.flavor) + '</p><p class="tiers">' + zoneTiers(w.type) + '</p><div class="bothbig">' + go("primary", "divewreck", "Dive") + go("second", "divequick", "Quick dive") + "</div></div>";
    });
    return html + "</div>";
  }

  // ---- What the buttons do ----

  UI.handle({
    "counter": function (el) { view().counter = el.dataset.key; },
    "stashmode": function (el) { view().stash = el.dataset.mode; state.location.say = null; },
    "boardopen": function () { var v = view(), vs = (state.visits = state.visits || {}); v.board = true; v.boardFirst = !vs["norfolk/board"]; vs["norfolk/board"] = 1; state.location.say = null; },
    "boardclose": function () { view().board = false; state.location.say = null; },
    "goplace": function (el) { UI.placeView = null; if (state.current.screen === "node") enterPlace(el.dataset.place); },
    "leaveplace": function () {
      UI.placeView = null;
      state.location.say = null;
      var fire = N().leave(state);
      if (fire) PC.scenes.enterScene(state, fire);
    },
    // The Tavern Talk: the captain's line shows between the keeper's
    // greeting and the rumors (the M3 review, §37.9).
    "rumors": function () {
      var id = who("keeper");
      var g = N().talkToKeeper(state);
      var r = PC.rumors.askKeeper(state);
      var L = N().nodeData(N().here(state)).lines.keeper;
      if (r.refuse) { say(id, firstName(id), r.line); return; }
      // Asked again this season (the greyed button is still tappable).
      if (r.again) { say(id, firstName(id), r.line); return; }
      var heard = r.rumors.map(function (x) { return x.text; });
      // One quote, running on: "I did hear one other thing... [rumor]" (the author, UI pass 1 review).
      if (r.extra) heard.push(joinQuotes(r.extraLine, r.extra.text));
      // No "Welcome back." between your question and the rumor (B8).
      var greet = /^\s*"?Welcome back\.?"?\s*$/.test(g.line || "") ? null : g.line;
      say(id, firstName(id), greet, null, heard, { ask: L.askRumors, heardNote: heard.length ? "Added to your Rumors." : null,
        outcome: r.talk.outcome, rollType: "Tavern Talk",
        chips: [heard.length ? { icon: "rumor", text: plural(heard.length, "rumor") + " heard" } : null,
          textChip("rumor", r.lost ? "One rumor fewer: the Tavern Talk went badly" : null, "bad"),
          state.settings.showDice ? { icon: "ap", text: "Dice " + r.talk.dice.join(" + ") + ", edge " + r.talk.edge } : null] });
    },
    // The keeper's other questions (§41.5): information only, no action.
    // The Admiralty House (js/admiralty.js).
    "keyaudience": function () {
      var r = PC.admiralty.audience(state), LA = N().nodeData("norfolk").lines.admiralty;
      say("howe", r.walkIn ? "Admiral Key" : "Lieutenant Howe", r.lines.join("\n\n"), null, null, { ask: LA.askAudience });
    },
    "keyletter": function (el) {
      var LA = N().nodeData("norfolk").lines.admiralty;
      // The popup's Go back is "I'll have to think about it" (Howe's declined line is for the scene).
      if (confirmFirst(el, "Take Admiral Key's letter?", "A letter is binding. Frisian Standing drops 10 and stays at −10 or below while you hold it, and the Admiral takes 10% of every clean sale. Ships of France, Sicily, Spain, Frisia and Ireland become lawful prizes, with clean cargo. Your Avalon Heat is cleared and your Avalon Standing rises to at least 0." + (PC.admiralty.letterPrice(state) ? "\n\n" + gold(PC.admiralty.letterPrice(state)) + " gold from your purse." : ""), "Take the letter")) return;
      var r = PC.admiralty.takeLetter(state);
      say("howe", "Lieutenant Howe", r.line, null, null, { chips: [textChip("tag", "Admiral Key's letter of marque")].concat(r.price ? [goldChip(-r.price, "purse")] : []) });
    },
    "pardonask": function (el) {
      var LA = N().nodeData("norfolk").lines.admiralty, A = PC.admiralty, c = A.canPardon(state);
      if (!c.ok) { say("howe", "Lieutenant Howe", c.line || ("\"" + c.why + ".\"")); return; }
      var terms = LA.pardonIn + "\n\n" + LA.pardonTerms.replace("[cost]", gold(c.price));
      if (confirmFirst(el, "Admiral Key's pardon", PC.text.render(terms, state).replace(/\*/g, "") + "\n\n" + gold(c.price) + " gold from your purse.", "Accept his terms")) return;
      var r = A.pardon(state);
      say("howe", "Admiral Key", terms + "\n\n" + r.line, null, null, { ask: LA.pardonAsk, chips: [goldChip(-r.price, "purse"), textChip("heat", "Avalon Heat cleared (" + r.heat + ")", "good"), textChip("standing", "Avalon Standing +10", "avalon"), textChip("standing", "Pirate Standing −10", "pirates"), textChip("tag", "New tag: Pardoned")] });
    },
    "howeask": function (el) {
      var q = PC.admiralty.questions(state).filter(function (x) { return x.id === el.dataset.q; })[0];
      say("howe", "Lieutenant Howe", PC.admiralty.ask(state, el.dataset.q), null, null, { ask: q.label });
    },
    "keeperq": function (el) {
      var id = who("keeper");
      var r = N().askKeeperQuestion(state, el.dataset.q);
      if (r.refuse) { say(id, firstName(id), r.line); return; }
      // 3-5: Variant B's answer leads straight into Bobby's scene (Welcome
      // to the Underworld), the keeper's answer shown above it.
      if (r.then && PC.scenes.canEnter(state, r.then).ok) {
        state.location.queue = (state.location.queue || []).filter(function (q) { return q !== r.then; });
        PC.scenes.enterScene(state, r.then);
        state.current.lead = { label: "“" + r.label + "”", outcome: "result", text: r.line, chips: [] };
        return;
      }
      say(id, firstName(id), r.line, null, null, { ask: r.label });
    },
    "gather": function () {
      var r = PC.rumors.gather(state);
      var heard = [];
      if (r.lead) heard.push(r.lead);
      if (r.rumor) heard.push(r.rumor.text);
      say("around", null, { clean: "You ask around town, and people talk.", partial: "You ask around town and pick up a rumor.", setback: "You ask around town. You hear one thing, but people notice you asking." }[r.outcome],
        r.picks ? (r.picks > 1 ? "Pick the two things you want to hear about." : "Pick what you want to hear about.") : null, heard, { heardNote: heard.length ? "Added to your Rumors." : null, outcome: r.outcome, rollType: "Gather Intelligence",
          chips: [{ icon: "ap", text: "1 action" }, heard.length ? { icon: "rumor", text: plural(heard.length, "rumor") + " heard" } : null] });
    },
    "gatherpick": function (el) {
      var r = PC.rumors.gatherPick(state, el.dataset.type);
      var prev = state.location.say || {};
      say("around", prev.who, prev.line, null, (prev.heard || []).concat(r ? [r.text] : []), { heardNote: "Added to your Rumors." });
    },
    "hireofficer": function (el) {
      // Hiring into a filled slot dismisses the incumbent: warn first (G7);
      // the mentor can be replaced too, and the warning says so (B19).
      var c = PC.officers.candidates(state).filter(function (x) { return x.id === el.dataset.officer; })[0];
      var held = c ? PC.officers.holding(state, c.type) : null;
      if (held && confirmFirst(el, "Dismiss " + held.first + "?",
        "Hiring " + c.first + " replaces " + (held.first + " " + (held.last || "")).trim() + ", your " + held.type +
        (held.mentor || held.quartermaster ? " (" + [held.mentor ? "your mentor" : null, held.quartermaster ? "your Quartermaster" : null].filter(Boolean).join(" and ") + ")" : "") +
        ". " + (held.gender === "f" ? "She" : "He") + " is dismissed with " + PC.officers.dismissPay(state) + " crew gold and leaves the ship." +
        (held.mentor ? "\n\nYour mentor won't be back." : ""), "Hire " + c.first)) return;
      var r = PC.officers.hire(state, el.dataset.officer);
      var o = r.officer;
      var note = (r.replaced ? r.replaced.officer.first + " is dismissed with " + r.replaced.pay + " crew gold: " + r.replaced.line + " " : "") +
        (r.mentorLine ? "[Mentor]: " + r.mentorLine : "");
      say("officers", null, (o.first + " " + (o.last || "")).trim() + " signs on as your " + o.type + ".", PC.text.render(note, state) || null);
    },
    "askfrench": function () {
      var f = N().nodeData(N().here(state)).fence.npc;
      say(f, firstName(f), PC.rumors.askFrench(state), null, null, { chips: [{ icon: "lead", text: "A new lead · the Hidden Haven · Journal updated", ink: "oxblood" }] });
    },
    "offerclean": function () {
      var f = N().nodeData(N().here(state)).fence.npc;
      state.location.said = state.location.said || {}; state.location.said.offerclean = true;
      say(f, firstName(f), N().nodeData(N().here(state)).lines.fence.offeredClean);
    },
    "offerdirty": function () {
      var prov = who("provisioner");
      state.location.said = state.location.said || {}; state.location.said.offerdirty = true;
      say(prov, firstName(prov), N().nodeData(N().here(state)).lines.provisioner.dirty);
    },
    "lodging": function (el) {
      var id = who("keeper");
      var r = N().lodging(state, Number(el.dataset.ap));
      say(id, firstName(id), r.line, null, null, { chips: [{ icon: "morale", text: "Crew morale +" + r.morale }] });
    },
    "repair": function (el) {
      var id = who("shipwright");
      var hp = el.dataset.all ? state.ship.hullMax - state.ship.hull : qty(el), hers = el.dataset.ship || null;
      var r = N().repair(state, hp, hers);
      say(id, firstName(id), r.line, null, null, r.failed ? null : { chips: [textChip("hull", "Hull +" + hp, "good"), goldChip(-(r.cost || 0)), r.fixedRigging ? textChip("hull", "Frayed rigging fixed: Speed " + state.ship.speed, "good") : null] });
      bought(r, "Repaired " + hp + " hull");
    },
    "upgrade": function (el) { var id = who("shipwright"); var r = N().upgrade(state, el.dataset.track); say(id, firstName(id), r.line, null, null, r.failed ? null : { chips: [goldChip(-(r.cost || 0))] }); bought(r, "Upgrade bought"); },
    "guns": function (el) { var id = who("shipwright"); var n = qty(el); var r = N().buyGuns(state, n, el.dataset.ship || null); say(id, firstName(id), r.line, null, null, r.failed ? null : { chips: [textChip("hull", "+" + plural(n, "gun"), "good"), goldChip(-(r.cost || 0))] }); bought(r, "Bought " + plural(n, "gun")); },
    // One Sign button for every tier (§41.8).
    "signshare": function () { var r = N().signForShare(state); say("hands", null, r.line, null, null, { chips: [textChip("officer", "+" + plural(r.n, "Green hand"), "good")] }); },
    "signhands": function (el) {
      var plan = {};
      el.dataset.tiers.split(",").forEach(function (t) { plan[t] = val("q-hire-" + t); });
      var r = N().recruitBatch(state, plan);
      var leftOn = r.left ? Object.keys(r.left).map(function (t) { return r.left[t] + " " + t; }) : [];
      say("hands", null, r.line, r.n ? (r.upgraded ? plural(r.upgraded, "of them turns", "of them turn") + " out better than they looked." : "") +
        (leftOn.length ? " No room for " + leftOn.join(", ") + "." : "") || null : null, null, r.n ? { chips: [textChip("officer", "+" + plural(r.n, "hand"), "good"), goldChip(-r.cost)] } : null);
      if (r.n) emptyBoxes("q-hire-");
      if (r.n) toast("Signed " + plural(r.n, "hand") + " · −" + gold(r.cost) + " crew gold");
    },
    "docksroll": function () {
      var r = N().docksRoll(state);
      say("hands", null, "You walk the docks and size up who's looking for a berth.", null, null,
        { outcome: r.outcome, rollType: "Size up the hands", chips: state.settings.showDice ? [{ icon: "ap", text: "Dice " + r.dice.join(" + ") + ", edge " + r.edge }] : null });
    },
    "haggle": function (el) {
      // The result stays as a box at the top of the block (§41.9, G4).
      var r = N().haggle(state, el.dataset.npc);
      state.location.say = null;
      if (state.settings.showDice) toast("Haggle: dice " + r.dice.join(" + ") + ", edge " + r.edge);
    },
    "payoff": function (el) { var n = qty(el); var r = N().payOff(state, el.dataset.tier, n); say("hands", null, r.line, null, null, { chips: [textChip("officer", "−" + plural(n, "hand")), goldChip(-r.cost)] }); bought(r, plural(n, "hand") + " put ashore"); },
    "trademode": function (el) { view().trade = el.dataset.mode; state.location.say = null; },
    "yardship": function (el) { view().ship = el.dataset.ship; },
    // A whole basket, bought or sold in one press (build 0.14, PR 9).
    "buybasket": function () {
      var id = who("provisioner"), b = {};
      ["provisions"].concat(Object.keys(N().season(state).stock)).forEach(function (w) { b[w] = val("q-buy-" + slug(w)); });
      var r = N().buyBasket(state, b);
      if (r.cost) { emptyBoxes("q-buy-"); toast("Bought " + plural(r.units, "unit") + " · −" + gold(r.cost) + " crew gold"); }
      say(id, firstName(id), r.line, null, null, r.cost ? { chips: r.rows.map(function (x) { return textChip(x.what === "provisions" ? "prov" : "treasure", "+" + x.n + " " + x.what, "good"); }).concat([goldChip(-r.cost)]) } : null);
    },
    "sellbasket": function (el) {
      var buyer = el.dataset.buyer, pre = "q-sell-" + buyer + "-", b = {};
      N().sellable(state, buyer).forEach(function (r) { b[r.what] = val(pre + slug(r.what)); });
      var r = N().sellBasket(state, buyer, b), id = buyer === "fence" ? N().nodeData(N().here(state)).fence.npc : who("provisioner");
      if (!r.units && !r.line) throw new Error("Choose something to sell.");
      // What he held back stays held back: the list opens empty after a sale.
      if (r.units) { emptyBoxes(pre); var v = view(); (v.sold = v.sold || {})[buyer] = 1; toast("Sold " + plural(r.units, "unit") + " · +" + gold(r.net) + " crew gold"); }
      say(id, firstName(id), r.line, null, r.rumor ? [r.rumor.leadIn + " " + r.rumor.rumor.text] : null,
        { heardNote: r.rumor ? "Added to your Rumors." : null, chips: r.units ? r.rows.map(function (x) { return { icon: x.what === "provisions" ? "prov" : "treasure", html: "Sold " + x.n + " " + (x.what === "provisions" ? "provisions" : dirtyName(x.what, buyer === "fence")) }; }).concat([goldChip(r.net), r.cut ? textChip("gold", gold(r.cut) + " to the letter's issuer") : null]) : [] });
    },
    "stores": function (el) {
      var g = el.dataset.good, info = PC.data.goods[g] || {}, SL = PC.data.storesLines;
      var line = SL[g] || (info.kind === "drink" ? SL.drink : SL.other); // 2-31: its own line for a store that isn't drink
      var m = PC.crew.openStores(state, g); say("ship:stores", null, line, null, null, { chips: [moraleChip(m)] });
    },
    "dsask": function () {
      var id = who("keeper"), D = N().nodeData("norfolk").lines.drunkenSailors;
      var again = state.flags.asked_horace_help;
      state.flags.nor_drunken_sailors = true;
      PC.state.addLog(state, "Journal: Drunken Sailors. " + D.objective);
      state.journalDot = true;
      say(id, firstName(id), again ? D.replyAgain : D.reply, null, null, { ask: again ? D.askAgain : D.ask });
    },
    "horacesell": function () {
      var id = who("keeper"), HL = N().nodeData("norfolk").lines.horaceLiquor;
      var r = PC.norfolk.sellToHorace(state);
      say(id, firstName(id), r.line, null, null, { ask: HL.open, chips: r.gold ? [{ icon: "gold", text: "+" + gold(r.gold) + " crew gold for " + plural(r.units, "unit") }] : null });
    },
    "horaceask": function (el) {
      var id = who("keeper"), A = N().nodeData("norfolk").lines.horaceAsk;
      if (el.dataset.q === "bill") {
        PC.quests.addLead(state, "what_was_lost", "gregoire_bill");
        state.flags.gregoire_bill_lead = true;
        say(id, firstName(id), A.billReply, null, null, { ask: A.bill, heardNote: "A lead · Journal updated." });
        return;
      }
      state.flags.asked_horace_advert = true;
      say(id, firstName(id), A.advertReply, null, null, { ask: A.advert });
    },
    "endseason": function (el) {
      if (!state.location) { PC.scenes.endSeason(state); return; }
      // Hurricane 1754 at Ocracoke, not yet gone in: the battle comes to you first, free (§39.2).
      if (PC.setpiece && PC.setpiece.beforeSeasonEnd(state)) { toast("The Battle of Ocracoke can't wait"); return; }
      if (state.ap.left > 0 && confirmFirst(el, endSeasonLabel() + "?", "You still have " + plural(state.ap.left, "action") + " this season. They don't carry over.", endSeasonLabel())) return;
      seasonTurn(PC.world.endSeason(state));
    },
    "splitgo": function () { PC.world.doSplit(state); },
    "splithold": function () {
      var r = PC.world.holdSplit(state);
      state.location.popup = { title: "No split this Winter", text: r.line, chips: [r.pressure ? { icon: "pressure", text: "Pressure +" + r.pressure, ink: "bad" } : null, r.morale ? { icon: "morale", text: "Morale " + r.morale, ink: "bad" } : null].filter(Boolean) };
    },
    "splitdepart": function () { PC.world.departures(state); UI.articleDraft = state.split && state.split.oldTerms ? JSON.parse(JSON.stringify(state.split.oldTerms)) : null; },
    "splitarticles": function () { UI.menu = "ship"; state.location.tab = "articles"; state.location.say = null; },
    "splitvote": function () { PC.world.afterResign(state); },
    "winterpick": function (el) { PC.world.spendWinter(state, el.dataset.opt, { type: el.dataset.type }); },
    "splitdone": function () {
      var gaming = state.split && state.split.spent && state.split.spent.id === "gaming";
      PC.world.finishSplit(state);
      if (gaming && PC.liarsdice.canPlay(state, { free: true }).ok) { UI.mgMark = 0; PC.liarsdice.start(state, { free: true }); }
    },
    "holdbuy": function (el) { holdAct(el, PC.holdings.buy); },
    "holdup": function (el) { holdAct(el, PC.holdings.upgrade); },
    "holdsell": function (el) { holdAct(el, PC.holdings.sellBack); },
    "holdrebuild": function (el) { holdAct(el, PC.holdings.rebuild); },
    "holdabandon": function (el) { if (confirmFirst(el, "Leave it in ruins?", "It's gone for good, and everything you put into it with it.", "Leave it")) return; holdAct(el, PC.holdings.abandon); },
    "holdconf": function (el) {
      var id = N().here(state), s = PC.holdings.seller(state, id, el.dataset.type);
      var r = PC.holdings.settleConfiscation(state, el.dataset.type, el.dataset.check);
      say(s.npc, firstName(s.npc), r.line, null, null, { outcome: r.outcome, rollType: el.dataset.check, chips: r.paid ? [goldChip(-r.paid, "purse")] : r.seized ? [textChip("gold", "Seized", "bad")] : null });
    },
    // The stash (M10 PR 1).
    "stashbury": function (el) { var r = PC.stash.bury(state, qty(el)); emptyBoxes("q-bury"); say(null, null, r.line, null, null, { chips: [goldChip(-r.gold, "purse"), textChip("treasure", gold(r.total) + " gold in your stash", "good")] }); },
    "stashdig": function (el) { var r = PC.stash.dig(state, qty(el)); emptyBoxes("q-dig"); say(null, null, r.line, null, null, { chips: [goldChip(r.gold, "purse"), textChip("treasure", r.emptied ? "Nothing left buried" : gold(r.total) + " gold still buried")] }); },
    "stashskim": function (el) { var r = PC.stash.skim(state, el.dataset.pct); say(null, null, r.line, null, null, { outcome: r.outcome, rollType: "Light Fingers", chips: r.chips }); },
    "stashaccess": function (el) { var r = PC.stash.tryAccess(state, el.dataset.type); say(null, null, r.line, null, null, { outcome: r.outcome, rollType: el.dataset.type, chips: r.chips }); },
    "splitbury": function (el) { var r = PC.stash.bury(state, qty(el), { split: true }); state.split.buried = (state.split.buried || 0) + r.gold; toast("Buried " + gold(r.gold) + " gold · " + gold(r.total) + " in your stash"); },
    "homehang": function (el) { PC.holdings.hang(state, el.dataset.item); },
    "hometake": function (el) { PC.holdings.takeDown(state, el.dataset.item); },
    "shopbuy": function (el) {
      var who_ = PC.shop.keeper(state, N().here(state));
      var r = PC.shop.buy(state, Number(el.dataset.i), el.dataset.from);
      say(who_, firstName(who_), r.line, null, null, r.chips ? { chips: r.chips } : null);
    },
    "shopsell": function (el) {
      var who_ = PC.shop.keeper(state, N().here(state));
      var r = PC.shop.sell(state, el.dataset.item);
      say(who_, firstName(who_), r.line, null, null, { chips: r.chips });
    },
    "enroll": function (el) {
      var who_ = N().slotNpc(N().here(state), "trademaster");
      var r = PC.world.enroll(state, el.dataset.ship);
      say(who_, firstName(who_), r.line, r.failed ? r.why : null, null, r.failed ? null : { chips: [goldChip(-r.paid, "purse"), r.buyPart ? goldChip(r.buyPart) : null, r.morale ? moraleChip(r.morale) : null,
        r.home ? textChip("officer", plural(r.home, "hand") + " back aboard") : null, r.old ? textChip("ship", "The " + r.old + " rejoins your fleet") : null] });
    },
    "bountytake": function (el) { say("howe", "Lieutenant Howe", PC.bounties.take(state, el.dataset.id)); },
    "bountyreport": function (el) {
      var r = PC.bounties.report(state, el.dataset.id, el.dataset.claim);
      say("howe", "Lieutenant Howe", r.lines.join("\n\n"), null, null, r.outcome ? { chips: r.chips, outcome: r.outcome, rollType: "Bluff & Disguise" } : { chips: r.chips });
    },
  });

  // For the files after this one.
  Object.assign(UI, { yardShip: yardShip, nodePanel: nodePanel, splitPanel: splitPanel, wholeActions: wholeActions, foodWords: foodWords,
    timeAtSea: timeAtSea, placeIcon: placeIcon, CONTROL: CONTROL, flagSvg: flagSvg, holdBarHtml: holdBarHtml,
    holdNow: holdNow, TIER_TIP: TIER_TIP, STORES: STORES, seaTime: seaTime, isWinter: isWinter });
})();
