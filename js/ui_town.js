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


  var CONTROL = { "Admiralty control": ["Admiralty Control", "avalon"], "Open water": ["Open Water", "sea"], "No control": ["No Control", "none"], "Pirate control": ["Pirate Control", "pirates"], "Frisian control": ["Frisian Control", "frisia"], "Avalon control": ["Avalon Control", "avalon"] };
  function flagSvg(ink) {
    return '<svg class="flag" viewBox="0 0 22 15" aria-hidden="true"><rect width="22" height="15" fill="' + ({ frisia: "#d07a2c", avalon: "#d9a92a", pirates: "#15120f" }[ink] || "#efe3c6") + '"/>' +
      (ink === "none" ? '<path d="M0 0L22 15M22 0L0 15" stroke="var(--faded)" stroke-width=".8"/>' : "") + "</svg>";
  }

  function nodePanel() {
    var nd = N().nodeData(N().here(state));
    var place = state.location.place;
    if (!place) return townPanel(nd);
    if (UI.atBoard()) return boardPanel();
    var html = nodeHead(place);
    var loc = place === "stash" ? stashLoc() : nd.locations[place];
    // A scene is waiting (Welcome to the Underworld after the first Tavern
    // action): let the player read what was just said, then go on.
    if ((state.location.queue || []).some(function (q) { return !state.seen[q]; })) {
      return html + sayFor(state.location.say ? state.location.say.to : null) + '<div class="actions"><button class="primary" data-top="1" data-act="nextqueued">Continue</button></div>';
    }
    html += '<div class="prose dropcap">' + prose(state.location.afterNote || (isWinter() && loc.winter ? loc.winter : loc.blurb)) + '</div><div style="clear:both"></div>';
    var back = function (top) { return '<div class="actions"' + (top ? ' style="margin:0 0 6px"' : "") + '><button class="secondary" data-act="leaveplace">‹ Back to ' + esc(nd.name) + "</button></div>"; };
    html = back(true) + html;
    html += ({ tavern: tavernMenu, docks: docksMenu, merchant: merchantMenu, graveyard: graveyardMenu, ship: UI.shipMenu, admiralty: admiraltyMenu, clerk: clerkMenu, stash: stashMenu })[place]();
    return html + DIVIDER + back(false);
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
  function counters(list) {
    list = list.filter(Boolean);
    var v = view(), said = state.location.say && state.location.say.to;
    var at = list.filter(function (c) { return c.key === v.counter; })[0] || list.filter(function (c) { return said && c.npc === said; })[0] || list[0];
    v.counter = at.key;
    var known = at.npc && (state.npcs[at.npc] || {}).knownTraits || [];
    // Something said by a person at another counter still shows here (a hull sold, say).
    var stray = said && said !== at.npc ? list.filter(function (c) { return c.npc === said; })[0] : null;
    return '<nav class="ctabs">' + list.map(function (c) {
      var n = c.npc && PC.npcs.get(state, c.npc);
      return '<button class="ctab' + (c === at ? " on" : "") + '" data-act="counter" data-key="' + esc(c.key) + '"' + (c === at ? ' aria-current="true"' : "") + "><b>" + esc(n ? UI.npcName(c.npc) : c.name) + '</b><span class="role">' + esc(c.role) + "</span>" + (n ? UI.relWord(n.rungName) : "") + "</button>";
    }).join("") + '</nav><section class="counter">' + (stray ? sayFor(said) : "") + (known.length ? '<p class="note" style="margin:0 0 6px">' + esc(known.join(", ")) + "</p>" : "") + at.body + "</section>";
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

  function townPanel(nd) {
    if (nd.kind === "ocean") return oceanPanel(nd);
    var c = CONTROL[nd.control] || [nd.control, "none"];
    var pres = nd.present || { places: {} };
    var html = '<div class="ctrl" style="color:' + INK[c[1]] + '">' + flagSvg(c[1]) + esc(c[0]) + (nd.freePort ? " · Free Port" : "") + " · " + esc(pres.prosperityWord || nd.tier) + "</div>" +
      '<h2 class="title town">' + esc(nd.name) + "</h2>" + DIVIDER + '<div class="prose blurb">' + prose((PC.ocrAfter && state.location.node === "ocracoke" && PC.ocrAfter.blurb(state)) || (isWinter() && nd.winterBlurb ? nd.winterBlurb : nd.blurb)) + '</div><div style="clear:both"></div>';
    var ps = N().places(state).filter(function (p) { return !p.hidden; });
    var row = function (p) {
      var pl = pres.places[p.id] || p.pres || {};
      var hint = pl.hint ? pl.hint + (p.id === "merchant" && N().fenceOpen(state) && pl.hintFence ? ", " + pl.hintFence : "") : null;
      var label = placeIcon(p.id) + esc(pl.heading || p.name);
      // The setpiece's icon (§39.2): crossed swords and its name.
      if (p.setpiece) { label += ' <span class="sptag" title="A setpiece">⚔ ' + esc(p.setpiece) + "</span>"; }
      if (p.id === "ship") return opt({ act: "openmenu", attrs: 'data-menu="ship"', html: label, meta: hint ? esc(hint) : null });
      return opt({ act: "goplace", attrs: 'data-place="' + p.id + '"', html: label, meta: hint ? esc(hint) : null, lock: p.locked ? p.why : null });
    };
    html += places(ps.map(row)) + toSea(nd);
    return html + seasonFooter();
  }

  // Hunt for Prizes and Set Sail (§41.4). Leaving without Articles fires
  // the first signing (§40.5).
  // A town's places: a plain list on the dark, not boxes.
  function places(list) { return '<div class="locs">' + opts(list) + "</div>"; }
  function toSea(nd) {
    var pres = nd.present || {};
    var waters = PC.data.hunt.WATERS[PC.data.hunt.HOME_WATERS[nd.id] || nd.waters || "north"].name;
    var hunt;
    if (!state.articles) hunt = opt({ act: "firstsigning", attrs: 'data-then="hunt"', label: "Hunt for Prizes", meta: "Sign the Articles before you sail" });
    else {
      var c = PC.hunt.canHunt(state);
      var tail = nd.kind === "ocean" ? "you stay out at sea when it's done" : "back to " + nd.name + " for free (the port fee again)";
      hunt = opt({ act: "hunt", label: "Hunt for Prizes", ap: 1, meta: esc((isWinter() && pres.huntWinter ? pres.huntWinter + " " : "") + "1 action a batch of sightings, up to 3 · " + waters + " · " + tail), lock: c.ok ? null : c.why });
    }
    var split = state.articles && PC.world.splitWinter(state);
    return '<div class="locs sea">' + opts([hunt]) + '</div><div class="setsail"><button class="primary" data-act="' + (state.articles ? "openmap" : 'firstsigning" data-then="sail') + '"' + (split ? " disabled" : "") + '>Set Sail</button><span class="' + (split ? "bad" : "faded") + '">' +
      (split ? "The split takes the whole Winter" : state.articles ? "The chart: Ocracoke, Norfolk and the open sea" : "The chart · sign the Articles before you sail") + "</span></div>";
  }

  function oceanPanel(nd) {
    var pres = nd.present || { places: {} };
    var html = '<div class="ctrl" style="color:' + INK.sea + '">Open Water · the ' + esc(nd.zone === "south" ? "south" : "north") + " weather zone</div>" +
      '<h2 class="title town">' + esc(nd.title || nd.name) + "</h2>" + DIVIDER + '<div class="prose blurb">' + prose(nd.blurb) + '</div><div style="clear:both"></div>';
    html += places([opt({ act: "openmenu", attrs: 'data-menu="ship"', html: placeIcon("ship") + "The Ship", meta: "Your ship, crew and cargo" })]) +
      // Too few hands to go anywhere (§21.8): the only thing to do is wait for a sail.
      (PC.prison.isStranded(state) ? '<p class="notice warn">You don\'t have the hands to sail her.</p>' + '<div class="locs sea">' + opts([opt({ act: "jstrand", label: "Drift, and wait for a sail", meta: PC.data.prison.MAROON_AP + " actions pass. Somebody may tow you in." })]) + "</div>" : toSea(nd));
    return html + seasonFooter();
  }

  // The season's end, by choice (§4: a captain with too few actions for
  // the voyage he wants stays where he is as the season turns).
  function seasonFooter() {
    if (!state.ap.left) return "";
    return '<div class="seasonend"><button class="secondary" data-act="endseason">' + endSeasonLabel() + '</button><span class="faded">You have ' + plural(state.ap.left, "action") + " left.</span></div>";
  }

  // ---- The Winter split (§26.9, §26.10) ------------------------------------------

  function splitPanel() {
    var sp = state.split, S = PC.data.world.split;
    if (!sp) return "";
    var nd = N().nodeData(N().here(state));
    var html = UI.storyHead((nd.title || nd.name) + " · Winter " + state.time.year, S.title);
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
        var meta = { carousing: "Crew morale +5" + (nd.freePort ? ", +5 more at a free port" : "") + ". Revelry.", careening: "The hull fully repaired, free; +1 Outrun in Spring.", officers: "Every officer warms to you a little.",
          ear: "A free rumor at the start of Spring, of the kind you pick.", courting: "+3 Standing with " + (nd.faction === "avalon" ? "Avalon" : "Frisia") + ".", gaming: "One Liar's Dice session, stakes from your purse. Revelry.",
          rest: "Clears Wounded, Fevered and Hangover." }[o.id] || "";
        if (o.id === "ear") return opt({ act: "nop", label: o.label, meta: meta, html: esc(o.label) + ' <span class="note">· pick a kind:</span> ' + types.map(function (t) { return '<button class="secondary" data-act="winterpick" data-opt="ear" data-type="' + esc(t) + '">' + esc(t) + "</button>"; }).join(" ") });
        return opt({ act: "winterpick", attrs: 'data-opt="' + o.id + '"', label: o.label, meta: meta });
      }));
      return html;
    }
    if (sp.step === "done") {
      var w = sp.spent;
      html += '<p class="you-chose">' + esc(w.label) + '</p><div class="prose">' + prose(w.line) + "</div>" + chips(w.chips) + '<div class="prose">' + prose(S.done) + "</div>";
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
    var here_ = function (body) { return { key: "m:items", npc: who, role: v.name, body: body }; };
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
    return { key: "m:trade", npc: who, role: "Trade Master", body: html + '<p class="note">Earnings wait here until you come back for them. A trade ship can be lost at sea (worse in Hurricane season).</p>' };
  }

  function notInPrototype() { return settings.dev ? "Not in the prototype (the hunt arrives in Milestone 5)" : "Not in the prototype"; }

  // ---- Tavern (§41.5) ----

  function tavernMenu() {
    var id = N().here(state);
    var keeper = N().slotNpc(id, "keeper");
    var L = N().nodeData(id).lines.keeper;
    var first = !N().firstTavernDone(state);
    var asked = PC.rumors.keeperAsked(state);
    var talk = PC.checks.assess(state, PC.rumors.talkCheck(state), { conditions: ["Harbor"] });
    var html = '<div class="block">' + nameCard(keeper, "Tavern Keeper") + sayFor(keeper);
    var list = [opt({ act: "rumors", label: "“" + L.askRumors + "”", check: asked ? null : talk, done: asked,
      meta: asked ? "You've heard this season's rumors." : "No action. A clean Tavern Talk gets one more." })];
    // The keeper's other questions (§38.11, §41.5).
    N().keeperQuestions(state).forEach(function (q) {
      list.push(opt({ act: "keeperq", attrs: 'data-q="' + esc(q.id) + '"', label: "“" + q.label + "”", meta: "No action", done: q.asked }));
    });
    html += opts(list);
    // Lodging (§24.12): Shore Leave and Long Shore Leave.
    html += '<p class="note" style="margin:14px 0 6px">“' + esc(L.lodgingAsk) + '”</p>' + opts([1, 2].map(function (ap) {
      var c = N().lodgingCheck(state, ap);
      var gain = (ap === 2 ? 15 : 10) + (N().nodeData(id).freePort ? 5 : 0);
      return opt({ act: "lodging", attrs: 'data-ap="' + ap + '"', label: (ap === 2 ? "Long Shore Leave " : "Shore Leave ") + apText(ap), ap: ap,
        meta: gold(N().lodgingCost(state, ap)) + " crew gold · morale +" + gain, lock: c.ok ? null : c.why });
    })) + "</div>";
    if (first) {
      html += '<p class="note" style="max-width:680px">This is your first visit to the Tavern. Ask ' + esc(PC.npcs.get(state, keeper).first) + " for rumors" +
        (N().oneArmedHere(state) ? ", talk to the one-armed pirate" : "") + ", or leave; the rest opens once your first visit is done.</p>";
    }
    // "At the bar" sits above the patrons and officers (Playtest Pins 0.8, #21).
    html += nodeExtras("tavern");
    // The tavern share comes last in the keeper's menu, after his favors and
    // trade (Playtest Pins 0.10, 3-5).
    if (!first) html += '<div class="block">' + holdingsBlock("keeper") + "</div>";
    html += DIVIDER + '<div class="block"><div class="h4">Around the Tavern</div>' + sayFor("around");
    // Gather Intelligence: pick what to hear about right in its result (#15 of the build 0.9 pins).
    if (state.location.gatherPick) {
      var gpl = state.location.gatherPick.left || 1;
      html += '<div class="hotmenu"><p class="sc" style="margin:0 0 6px">What do you want to hear about?' + (gpl > 1 ? " (" + gpl + " picks)" : "") + '</p><div class="actions" style="margin:0">' + PC.rumors.gatherTypes(state).map(function (t) {
        return '<button class="secondary" data-act="gatherpick" data-type="' + esc(t) + '">' + esc(t) + "</button>";
      }).join("") + "</div></div>";
    }
    var list2 = [];
    if (N().oneArmedHere(state)) list2.push(opt({ act: "oneArmed", label: "Talk to the one-armed pirate", meta: "He sits with his mates, drinking." }));
    var dk = PC.drinking.canDrink(state);
    list2.push(opt({ act: "drink", label: "Under the Table " + apText(1), ap: 1, meta: "Drink with " + ({ "Colonial Officer": "a navy officer", "Pirate": "a pirate" }[(PC.data.minigames.drinking.pools[id] || {}).role] || "a local") + ". Once a season; the loser pays the " + PC.data.minigames.drinking.TAB[N().nodeData(id).tier] + "-gold tab from your purse. Win a rumor.", lock: dk.ok ? null : dk.why }));
    var lp = PC.liarsdice.canPlay(state), st = PC.liarsdice.stakes(state);
    list2.push(opt({ act: "dice", label: "Liar's Dice " + apText(1), ap: 1, meta: "As many games a sitting as your purse covers, " + st[0] + "-" + st[1] + " gold a game from your purse.", lock: lp.ok ? null : lp.why }));
    var gi = N().tavernServiceCheck(state, 1);
    list2.push(opt({ act: "gather", label: "Gather Intelligence " + apText(1), ap: 1, meta: "Ask around town. Clean: two rumors, you pick both kinds. Partial: one, you pick the kind. Setback: one rumor, and people notice you asking.",
      check: gi.ok ? PC.checks.assess(state, PC.rumors.gatherCheck(state), { conditions: ["Harbor"] }) : null, lock: gi.ok ? null : gi.why }));
    html += opts(list2);
    return html + "</div>" + DIVIDER + officersBlock();
  }

  // Norfolk's own entries and the barkeep favor (Milestone 7, PR 5; records
  // §7 and §10, §16.6). The rules are in js/norfolk.js.
  function nodeExtras(place) {
    var id = N().here(state), f = state.flags, list = [];
    if (place === "tavern") {
      var fav = PC.norfolk.favorOffer(state);
      if (fav) list.push(opt({ act: "enter", attrs: 'data-scene="' + esc(fav.scene) + '"', label: "A favor for " + esc(PC.npcs.get(state, who("keeper")).first),
        meta: PC.text.render("Once a season · no action. Clean: {keeper.he} thinks better of you. Partial: the same, at a cost.", state), lock: fav.ok ? null : fav.why }));
      if (id === "norfolk" && f.horace_met) {
        var NL = N().nodeData(id).lines;
        if (!f.nor_drunken_sailors) list.push(opt({ act: "dsask", label: f.asked_horace_help ? NL.drunkenSailors.askAgain : NL.drunkenSailors.ask, meta: "No action" }));
        var have = PC.norfolk.liquorAboard(state).reduce(function (a, x) { return a + x.n; }, 0);
        if (f.nor_drunken_sailors) list.push(opt({ act: "horacesell", label: PC.norfolk.dsOpen(state) ? "Bring Horace your good liquor" : "Sell Horace good liquor",
          meta: (PC.norfolk.dsOpen(state) ? "Drunken Sailors: " + PC.norfolk.delivered(state) + " of 30 delivered. He pays half again Norfolk's price for clean liquor, the plain price for dirty." :
            "A quarter over Norfolk's price for clean liquor, the plain price for dirty.") + " No action · " + plural(have, "unit") + " aboard" + (PC.norfolk.pendragonOpen(state) ? " (no wine)" : "") + ".",
          lock: have ? null : "No good liquor aboard" }));
        list.push(opt({ act: "horaceask", attrs: 'data-q="advert"', label: NL.horaceAsk.advert, meta: "No action", done: !!f.asked_horace_advert })); // greyed once asked (2-17)
        if (PC.norfolk.variantCActive(state) && !f.gregoire_bill_lead) list.push(opt({ act: "horaceask", attrs: 'data-q="bill"', label: NL.horaceAsk.bill, meta: "No action" }));
        if (!f.godfrey_hired && !PC.officers.aboard(state).some(function (o) { return o.id === "godfrey"; })) {
          list.push(opt({ act: "enter", attrs: 'data-scene="' + (f.godfrey_met ? "nor_godfrey_pay" : "nor_godfrey_talk") + '"', label: f.godfrey_met ? NL.horaceAsk.godfreyAgain : NL.horaceAsk.godfrey, meta: "No action" }));
        }
      }
    }
    if (!list.length) return "";
    return DIVIDER + '<div class="block"><div class="h4">' + (place === "tavern" ? "At the bar" : "Around the yard") + "</div>" + opts(list) + "</div>";
  }

  // The Apprentices' opening question sits right under Christoph's line
  // (Playtest Pins 0.8, #17). Talking them round costs no action (#18).
  function apprenticesOpt() {
    var id = N().here(state), f = state.flags;
    if (id !== "norfolk" || !(state.npcs.christoph || {}).met || f.nor_appr_done) return "";
    var failed = f.nor_appr_failed === PC.scenes.seasonStamp(state);
    return opts([opt({ act: "enter", attrs: 'data-scene="nor_appr"', label: "“" + N().nodeData(id).lines.apprentices.opening + "”",
      meta: "The Apprentices · talking him round costs no action; fixing it yourself, 1", lock: failed ? "Christoph wants you away from his ship until next season" : null })]);
  }

  // The Admiralty House (§17.4.3; js/admiralty.js): Lieutenant Howe's menu.
  function admiraltyMenu() {
    var A = PC.admiralty, LA = N().nodeData("norfolk").lines.admiralty, f = state.flags;
    var html = '<div class="block"><div class="person">' + castFrame("howe", { w: 100 }) + '<div class="pmain">' + nameCard("howe", "Flag Lieutenant");
    html += (state.location.say && state.location.say.to === "howe" ? sayFor("howe") : '<div class="say">' + inline(PC.text.render(A.greeting(state), state)) + "</div>") + "</div></div>";
    if (A.refused(state)) return html + '<p class="note">Lieutenant Howe won\'t deal with you.</p></div>';
    var list = [];
    // The board is by the door; reading it takes nothing.
    if (f.admiralty_board_open) {
      var up = (f.a_wanted_man_done ? 0 : 1) + (PC.bounties && PC.bounties.posting(state) ? PC.bounties.board(state).cards.length : 0);
      list.push(opt({ act: "boardopen", label: "Read the Notice Board", meta: "No action" + (up ? " · " + plural(up, "notice") + " pinned up" : "") }));
    }
    // An audience with the Admiral.
    list.push(opt({ act: "keyaudience", label: "“" + LA.askAudience + "”", meta: PC.letters.band(state, "key") === "Respected" || PC.letters.band(state, "key") === "Trusted" ? "No action. He'll see you." : "No action. Through the Lieutenant." }));
    // Key's letter: Howe's standing offer.
    var lo = A.letterOffer(state);
    if (lo) list.push(opt({ act: "keyletter", label: "“Yes, I'd like my letter.”", meta: "Admiral Key's letter of marque (see the captain sheet for what it does). " + (lo.price ? gold(lo.price) + " gold from your purse. " : "") + "Clears your Avalon Heat and lifts Avalon Standing to at least 0. " + (lo.ok ? "Binding once taken." : ""), lock: lo.ok ? null : lo.why }));
    // Key's pardon.
    var pc = A.canPardon(state), price = A.pardonPrice(state);
    if (state.meters.heat.avalon > 0) list.push(opt({ act: "pardonask", label: "“" + LA.pardonAsk + "”",
      meta: "Clears your Avalon Heat (" + state.meters.heat.avalon + ")" + (price != null ? " for " + gold(price) + " gold from your purse" : "") + ". Avalon Standing +10, pirate Standing −10. Break it with a new offense against Avalon, and it's a betrayal.",
      lock: pc.ok ? null : pc.why }));
    if (state.pardon) list.push(opt({ act: "nop", label: "You hold the Admiral's pardon.", meta: "Any new offense against Avalon breaks it: a betrayal, and Key will hunt you for a year.", done: true }));
    // Report a bounty (§17.4.3; M9 PR 3).
    var rep = PC.bounties ? PC.bounties.reportable(state) : [];
    if (!rep.length) list.push(opt({ act: "bountynone", label: "Report a bounty", meta: "No action. Nothing to report yet." }));
    html += opts(list);
    if (rep.length) {
      html += '<p class="note" style="margin:14px 0 6px">Report a bounty</p>' + rep.map(function (x) {
        return '<p class="small" style="margin:6px 0 2px"><b>' + esc(x.name) + "</b>" + (x.kind === "straggler" ? " · a French straggler" : "") + "</p>" + opts(x.claims.map(function (c) {
          return opt({ act: "bountyreport", attrs: 'data-id="' + esc(x.id) + '" data-claim="' + esc(c.id) + '"', label: "“" + c.label + "”",
            check: c.lie ? PC.checks.assess(state, PC.bounties.lieCheck(state), { conditions: ["Official"] }) : null,
            meta: c.lie ? "A lie: Bluff & Disguise. Paid the dead rate either way; caught, the Admiral will hear of it." : x.kind === "straggler" ? PC.data.bounties.STRAGGLER_REWARD + " gold." : c.id === "alive" ? "The alive rate." : "The dead rate." });
        }));
      }).join("");
    }
    // Ask Lieutenant Howe...
    html += '<p class="note" style="margin:14px 0 6px">Ask Lieutenant Howe…</p>' + opts(A.questions(state).map(function (q) {
      return opt({ act: "howeask", attrs: 'data-q="' + esc(q.id) + '"', label: "“" + q.label + "”", meta: "No action", done: q.asked });
    })) + "</div>";
    return html;
  }

  // The notice board (§17.4.8; from the end of Key's introduction): a page of
  // its own in the Admiralty House, the notices pinned side by side (2-19).
  function boardPanel() {
    var LA = N().nodeData("norfolk").lines.admiralty, f = state.flags;
    var html = '<div class="actions" style="margin:0 0 6px"><button class="secondary" data-act="boardclose">‹ Back to the Admiralty House</button></div>' +
      '<div class="where">' + esc(UI.placeInfo("admiralty").node + " · " + UI.placeInfo("admiralty").heading) + '</div><h2 class="title">The Notice Board</h2><p class="prose">' + esc(LA.boardBlurb) + "</p>" +
      (state.location.say && state.location.say.to === "howe" ? '<div class="block">' + sayFor("howe") + "</div>" : "");
    var freddy = f.a_wanted_man_done ? "" : '<div class="notice pinned mood-paper">' + '<div class="bface">' + castFrame("freddy", { w: 76, known: true }) + '<p class="bname">Frederick Kane<span>called “Freddy Fearless”</span></p></div><p class="sc">Wanted · by Order of the Admiralty of Avalon</p>' +
      '<p class="small">For piracy against the shipping of Avalon. A known associate of Amber Jack. Last seen near Ocracoke. Sails the <i>Deadly Delight</i>, a well-armed sloop.</p>' +
      '<p class="reward">1,500 gold alive<span>750 gold dead</span></p><p class="small">Key\'s wax seal · Assigned to Captain ' + esc(state.captain.last) + '</p><span class="sc stamp s-taken">Taken</span></div>';
    var posting = PC.bounties && PC.bounties.posting(state);
    return html + '<div class="corkboard"><div class="brass">By Order of the Admiralty</div>' + (posting ? bountyCards(freddy) : '<div class="board">' + freddy + "</div>" + '<p class="boardnote mood-paper">' + esc(LA.boardMore) + "</p>") + "</div>";
  }

  // The notice board's generated notices (§17.4.8; M9 PR 3): parchment
  // cards with the silhouette ("Likeness unknown"), crimes, waters, ship,
  // reward and a status stamp; Take the bounty or Leave it.
  var STAMP = { open: "Open", taken: "Taken", captured: "Taken", collected: "Collected", deceased: "Deceased", expired: "Gone" };
  function bountyCards(first) {
    var Bn = PC.bounties, bd = Bn.board(state), BL = PC.data.bounties.lines, html = "";
    if (bd.fresh) html += '<p class="small"><i>' + esc(BL.fresh) + "</i></p>";
    if (bd.empty) html += '<p class="note">' + esc(BL.empty) + "</p>";
    html += '<div class="board">' + (first || "") + bd.cards.map(function (n) {
      var w = PC.data.hunt.WATERS[n.waters].name;
      return '<div class="notice pinned mood-paper"><div class="bface">' + sil(56, 76) + '<p class="bname">' + esc(n.name) + '<span>Likeness unknown</span></p></div><p class="sc">Wanted · by Order of the Admiralty of Avalon</p>' +
        '<p class="small">For piracy near ' + esc(PC.world.placeName(n.port)) + ". Last seen in " + esc(w) + ". Sails the <i>" + esc(n.ship) + "</i>, a " + esc(n.cls.toLowerCase()) + ".</p>" +
        '<p class="reward">' + Bn.reward(state, n, "alive") + " gold alive<span>" + Bn.reward(state, n, "dead") + " gold dead</span></p>" +
        (n.note ? '<p class="small">' + esc(n.note) + "</p>" : "") +
        (n.status === "open" ? '<div class="actions"><button class="primary" data-act="bountytake" data-id="' + esc(n.id) + '">Take the bounty</button></div>' : "") +
        '<span class="sc stamp s-' + n.status + '">' + esc(STAMP[n.status] || n.status) + "</span></div>";
    }).join("") + "</div>";
    Bn.seen(state);
    return html;
  }

  // Officer recruitment (§25.7): two seats a season.
  function officersBlock() {
    var html = '<div class="block"><div class="h4">Officers for hire</div>' + sayFor("officers");
    var chk = N().tavernServiceCheck(state, 0);
    if (!chk.ok) return html + '<p class="note">' + esc(chk.why) + ".</p></div>";
    html += '<p class="note">Hiring takes no action.</p>';
    PC.officers.candidates(state).forEach(function (c) {
      var held = PC.officers.holding(state, c.type);
      var hc = PC.officers.hireCheck(state, c);
      var art = c.named ? castFrame(c.id, { w: 72, known: true }) : "";
      html += '<div class="person" style="margin:14px 0">' + (art || sil(72, 108)) +
        '<div class="pmain"><div class="namecard"><b>' + esc(c.full || (c.first + " " + c.last)) + '</b><span class="role">' + esc(c.type) + ", " + c.age + "</span></div>" +
        '<div class="prose" style="font-size:18.5px">' + prose(PC.officers.hiringText(state, c)) + "</div>" +
        (held ? '<p class="note">Hiring ' + esc(c.first) + " replaces " + esc(held.first) + (held.mentor ? ", your mentor," : "") + " (your " + esc(held.type) + "), who is dismissed with " + PC.officers.dismissPay(state) + " crew gold.</p>" : "") +
        '<div class="actions" style="margin-top:6px"><button class="primary" data-act="hireofficer" data-officer="' + esc(c.id) + '"' + (PC.officers.apNeeded(state) ? ' data-cost-ap="1"' : "") + (hc.ok ? "" : " disabled") + ">Hire " + esc(c.first) + " · " + gold(PC.officers.FEE) + " crew gold</button>" +
        (hc.ok ? "" : '<span class="lock">' + esc(hc.why) + "</span>") + "</div></div></div>";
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

  function hullBar(sh, w) {
    return '<span class="hbar" style="display:inline-block;width:' + (w || 120) + 'px;vertical-align:middle;margin:0 6px"><i style="width:' + Math.round(100 * sh.hull / sh.hullMax) + '%;background:var(--faded)"></i></span>';
  }

  function shipLine() {
    var sh = state.ship, art = PC.data.shipArt(sh.type);
    return '<div class="person" style="align-items:center;margin:8px 0 12px">' + (art ? '<img src="' + assetUrl(art) + '" alt="" style="width:72px;height:80px;object-fit:cover;border:1px solid var(--frame)">' : "") +
      '<div class="pmain"><b class="gp" style="font-size:22px;font-weight:normal"><i>' + esc(sh.name) + "</i></b>, your " + esc(sh.type.toLowerCase()) +
      '<br><span class="small">Hull ' + sh.hull + " of " + sh.hullMax + hullBar(sh) + " · " + sh.guns + " of " + sh.gunsMax + " guns · rigging " + (sh.rigging === "frayed" ? "Frayed" : "Sound") + "</span></div></div>";
  }

  function levelPips(u, cap) {
    var out = "";
    for (var i = 1; i <= 5; i++) {
      out += '<i style="display:inline-block;width:13px;height:13px;border-radius:50%;margin-right:4px;border:1.5px solid var(--frame);' + (i <= u.level ? "background:var(--faded);" : "") + (i === cap ? "box-shadow:0 0 0 2px var(--gilt);" : "") + '"' + (i === cap ? ' title="This yard tops out here"' : "") + "></i>";
    }
    return out;
  }

  function docksMenu() {
    var id = N().here(state), sh = state.ship;
    var wright = N().slotNpc(id, "shipwright");
    var g = N().shipwrightGreeting(state);
    var html = state.location.say && state.location.say.to === wright ? sayFor(wright) : '<div class="say">' + inline(g.line) + "</div>";
    html += apprenticesOpt();
    if (!g.refuse) {
      html += shipLine();
      var missing = sh.hullMax - sh.hull;
      var per = N().repairPerHp(state);
      html += '<div class="svc"><h4>Repairs</h4>';
      if (missing > 0) {
        // Christoph's free repair (Playtest Pins 0.10, 1-4): the price says so.
        var freeRep = !!state.flags.nor_free_repair && N().here(state) === "norfolk";
        var priceOf = function (n) { return freeRep ? "free (Christoph)" : gold(N().repairCost(state, n)) + " gold"; };
        var fix = freeRep ? missing : Math.max(1, Math.min(missing, afford(per)));
        html += '<div class="buyrow">' + qstep("q-repair", fix, fix) + '<button class="secondary" data-act="repair" data-for="q-repair">Repair</button> ' +
          totalSlot(function () { var n = val("q-repair"); return n + " points · " + priceOf(n) + (N().repairTakesAP(state, n) ? " · 1 action" : ""); }) + "</div>" +
          '<div class="actions" style="margin-top:8px"><button class="secondary" data-act="repair" data-all="1"' + (N().repairTakesAP(state, missing) ? ' data-cost-ap="1"' + UI.lockAttr(state.ap.left < 1 ? "No actions left this season" : null) : "") + ">Repair all · " + priceOf(missing) + (N().repairTakesAP(state, missing) ? " · 1 action" : "") + "</button></div>" +
          (state.flags.nor_free_repair && N().here(state) === "norfolk" ? '<p class="note">Christoph owes you one repair: your next one here is free.</p>' : "") +
          '<p class="note">' + gold(per) + " gold a point. A repair of " + Math.ceil(0.25 * sh.hullMax) + " points or more takes an action." + (sh.rigging === "frayed" ? " Any repair fixes the frayed rigging." : "") + "</p>";
      } else html += '<p class="note">Nothing to fix.</p>';
      html += "</div>";
      html += '<div class="svc"><h4>Upgrades</h4><div class="opts">' + ["hull", "rigging", "guns"].map(function (t) {
        var u = N().upgradeInfo(state, t);
        var cap = N().nodeData(id).yardMax;
        return '<div class="opt" style="cursor:default"><b class="sc">' + esc(u.name) + "</b><span>" + levelPips(u, cap) + "</span>" +
          (u.locked ? '<span class="small">' + esc(u.locked) + "</span>" : '<span class="small">Level ' + u.next + ": " + esc(u.effect) + '</span><button class="secondary" style="margin-top:6px" data-act="upgrade" data-track="' + t + '">Buy · ' + gold(u.cost) + " gold</button>") + "</div>";
      }).join("") + "</div></div>";
      var room = sh.gunsMax - sh.guns;
      var gunsMax = Math.min(room, afford(N().gunPrice(state)));
      html += '<div class="svc"><h4>Guns</h4><p class="small">' + sh.guns + " of " + sh.gunsMax + " guns · " + gold(N().gunPrice(state)) + " gold a gun.</p>" +
        (room <= 0 ? '<p class="note">Every gun port is full.</p>' : gunsMax > 0 ? '<div class="buyrow">' + qstep("q-guns", 1, gunsMax) + '<button class="secondary" data-act="guns" data-for="q-guns">Buy guns</button> ' +
          // P10: fill every port the purse can pay for.
          (gunsMax > 1 ? '<button class="secondary" data-act="guns" data-qty-value="' + gunsMax + '">Buy max (' + gunsMax + ')</button> ' : "") +
          totalSlot(function () { var n = val("q-guns"); return plural(n, "gun") + " · " + gold(n * N().gunPrice(state)) + " gold"; }) + "</div>" : '<p class="note">You can\'t pay for a gun right now.</p>') + "</div>";
    }
    var yard = html; html = "";
    // The whole hold, clearly (A8 of the M5 playtest): what each ship adds,
    // what's used and what's free.
    var fl = (state.fleet || []).filter(function (f) { return !f.out && !f.ally; });
    html += '<div class="svc"><h4>The hold</h4>' + holdBarHtml(holdNow()) + '<table class="grid"><tr><th>Ship</th><th>Adds</th></tr>' +
      PC.crew.holdByShip(state).map(function (h) { return "<tr><td>" + (h.id === "flagship" ? "<i>" + esc(h.name) + "</i>, your flagship" : dirtyName(h.name, h.dirty, false, true) + ' <span class="note">' + esc(h.cls + " · " + (h.kind === "fleet" ? "fleet ship" : "prize ship")) + "</span>") + "</td><td>" + h.cargo + "</td></tr>"; }).join("") +
      "<tr><th>Total</th><th>" + PC.crew.holdCapacity(state) + " · " + PC.crew.slotsUsed(state) + " used, " + PC.crew.slotsFree(state) + " free</th></tr></table></div>";
    // Your other ships: sell a prize hull, or strip her guns (§22.7, Milestone 5).
    if (fl.length) {
      html += '<div class="svc"><h4>Your other ships</h4>' + fl.map(function (f) {
        var p = N().hullSalePrice(state, f);
        var room = state.ship.gunsMax - state.ship.guns;
        var hh = N().hullSaleHold(state, f.id);
        return '<div class="buyrow" style="flex-wrap:wrap"><span><b>' + dirtyName(f.name || f.cls, f.dirty, false, true) + '</b> <span class="note">' + esc(f.cls + " · " + (f.kind === "fleet" ? "fleet ship" : "prize ship") +
          " · hull " + Math.round(f.hull) + "/" + f.hullMax + " · " + f.guns + " guns · " + f.crew + " aboard") + "</span></span> " +
          (p.ok ? '<button class="secondary" data-act="sellhull" data-ship="' + esc(f.id) + '">Sell her · ' + gold(p.total) + " gold</button>" : '<span class="note">' + esc(p.why) + "</span>") +
          (f.guns && room > 0 ? '<button class="secondary" data-act="stripguns" data-ship="' + esc(f.id) + '">Move ' + Math.min(f.guns, room) + " guns to your flagship</button>" : "") +
          // Lay her up at anchor (§22.7): 10% up front, 3% a season.
          (function () {
            var lu = N().canLayUp(state, f.id), pr = lu.price || N().layUpPrice(state, f);
            return lu.ok ? '<button class="secondary" data-act="layup" data-ship="' + esc(f.id) + '">Lay her up · ' + gold(pr.up) + " gold, plus " + gold(pr.season) + " a season when you take her back</button>"
              : '<span class="note">Lay her up: ' + esc(lu.why) + "</span>";
          })() + "</div>" +
          (p.ok ? '<p class="note" style="margin:2px 0 8px">Hull ' + gold(p.hull) + (p.repair ? " (after " + gold(p.repair) + " of repairs)" : "") + (p.cut ? ", less " + gold(p.cut) + " to your letter's issuer" : "") + " + guns " + gold(p.guns) + ". Her hands come back aboard; any without a berth are paid off." +
            // Her effect on the hold (A9).
            " The hold goes from " + hh.capBefore + " to " + hh.capAfter + " (" + hh.used + " used)" + (hh.over ? '; <b style="color:var(--bad)">' + hh.over + " slots won't fit and go over the side</b>" : "") + ".</p>" : "");
      }).join("") + "</div>";
    }
    // Impounded here (§43.10): buy one back, from the purse.
    var held = PC.stash ? PC.stash.buyBacks(state) : [];
    if (held.length) {
      html += '<div class="svc"><h4>Held by the Admiralty</h4><p class="small">Your impounded ships. A ship you buy back joins you as a prize ship, with hands from your flagship.</p>' +
        held.map(function (b) {
          return '<div class="buyrow" style="flex-wrap:wrap"><span><b><i>' + esc(b.name) + '</i></b> <span class="note">' + esc(b.type + " · " + plural(b.seasonsLeft, "season") + " left before she's sold off") + "</span></span> " +
            (b.ok ? '<button class="secondary" data-act="buyback" data-index="' + b.index + '">Buy her back · ' + gold(b.price) + " gold</button>" : '<span class="note">' + gold(b.price) + " gold. " + esc(b.why) + "</span>") + "</div>";
        }).join("") + "</div>";
    }
    // At anchor here (§22.7): take a laid-up ship back, 0 AP.
    var lu = N().laidUpHere(state);
    if (lu.length || fl.length) {
      html += '<div class="svc"><h4>At anchor here</h4><p class="small">Laid-up ships burn nothing, are safe from hurricanes and stay here until you take them back. ' +
        N().laidUpHere(state).length + " of " + N().layUpSlots(N().here(state)) + " berths used.</p>" +
        lu.map(function (l) {
          var r = N().canRecover(state, l.ship.id);
          return '<div class="buyrow" style="flex-wrap:wrap"><span><b>' + dirtyName(l.ship.name || l.ship.cls, l.ship.dirty, false, true) + '</b> <span class="note">' + esc(l.ship.cls + " · needs " + (l.ship.crewMin || 0) + " hands" + (l.owed ? " · anchorage so far " + l.owed + " gold, paid when you take her back" : "")) + "</span></span> " +
            (r.ok ? '<button class="secondary" data-act="recover" data-ship="' + esc(l.ship.id) + '">Take her back</button>' : '<span class="note">' + esc(r.why) + "</span>") + "</div>";
        }).join("") + "</div>";
    }
    var ships = html; html = "";
    // Hands on the Docks (§24.7, §41.8)
    var avail = N().poolAvailable(state);
    var berths = PC.crew.berths(state);
    html += '<div class="block"><div class="h4">Hands on the Docks</div>' + sayFor("hands") + docksRollBlock();
    // Crew and room (P9 of the build 0.9 playtest pins): each ship's crew
    // against her berths, and the room left on the flagship.
    html += '<p class="small">' + ["<i>" + esc(sh.name) + "</i>: crew " + (state.crew.count + (state.crew.wounded || 0)) + " / max " + sh.crewMax + " (" + UI.sailWords("minimum ", "") + ")" + (state.crew.wounded ? ", " + state.crew.wounded + " of them wounded" : "")]
      .concat((state.fleet || []).filter(function (f) { return !f.out && !f.ally; }).map(function (f) { return esc(f.name || f.cls) + ": crew " + (f.crew || 0) + " / max " + (f.crewMax || f.crew || 0) + " (minimum " + (f.crewMin || 0) + ")"; })).join(" · ") +
      " · <b>Room for " + berths + " more</b>.</p>";
    // Broke and short of hands: men who'll come for a share (1-49).
    var share = N().shareOffer(state);
    if (share) html += '<div class="svc"><p class="notice warn" style="margin:0 0 6px">You need ' + plural(share.n, "more hand") + " to sail, and you can't afford to sign them.</p>" +
      opts([opt({ act: "signshare", label: "Offer them a share instead of pay", ap: 1, meta: "1 action · " + plural(share.n, "Green hand") + ", for nothing up front.", lock: share.ok ? null : share.why })]) + "</div>";
    var tiers = PC.data.economy.TIER_ORDER.filter(function (t) { return avail[t] || (N().season(state).pool[t]); });
    var why = N().poolReason(state); // 2-17: say why the pool is closed or thin
    if (why) html += '<p class="note">' + esc(why) + "</p>";
    if (!tiers.length) { if (!why) html += '<p class="note">Nobody is looking for a berth.</p>'; }
    else {
      // Max fills only what the berths and crew gold leave after the other
      // tiers' numbers, so nobody is left on the docks (B34).
      tiers.forEach(function (t) {
        UI.liveMax["q-hire-" + t] = function () {
          var b = berths, g = state.money.crew;
          tiers.forEach(function (u) { if (u !== t) { var n = val("q-hire-" + u); b -= n; g -= n * N().signingCost(state, u); } });
          return Math.max(0, Math.min(avail[t], b, Math.floor(g / N().signingCost(state, t) + 1e-9)));
        };
      });
      html += '<table class="grid"><tr><th>Hands</th><th>Waiting</th><th>Each</th><th>Sign</th></tr>' + tiers.map(function (t) {
        var max = Math.min(avail[t], berths, afford(N().signingCost(state, t)));
        return '<tr><td><span title="' + esc(TIER_TIP[t] || "") + '" style="border-bottom:1px dotted">' + t + "</span></td><td>" + avail[t] + "</td><td>" + gold(N().signingCost(state, t)) + "</td><td>" +
          (max > 0 ? qstep("q-hire-" + t, 0, max, 0, true) : '<span class="note">' + (!avail[t] ? "None left" : !berths ? "No berths" : "Not enough crew gold") + "</span>") + "</td></tr>";
      }).join("") + "</table>";
      html += '<div class="actions">' + '<button class="primary" data-act="signhands" data-tiers="' + tiers.join(",") + '">' +
        totalSlot(function () {
          var n = 0, cost = 0, ask = {}, asked = 0;
          tiers.forEach(function (t) { ask[t] = val("q-hire-" + t); asked += ask[t]; });
          var p = N().trimPlan(state, ask);
          tiers.forEach(function (t) { n += p[t]; cost += p[t] * N().signingCost(state, t); });
          var cut = asked - n, btn = document.querySelector('[data-act="signhands"]');
          if (btn) btn.disabled = n < 1; // nobody chosen: nothing to sign
          return "Sign " + plural(n, "hand") + " · " + gold(cost) + " crew gold · " + (state.crew.count + n) + " of " + sh.crewMax + " berths" +
            (cut ? " (" + cut + " fewer: " + Object.keys(p.left).map(function (t) { return p.left[t] + " " + t; }).join(", ") + " stay on the docks)" : "");
        }, "") + "</button></div>" +
        // P9: what the food aboard feeds at the new crew size.
        '<p class="small">' + totalSlot(function () {
          var n = 0, ask = {};
          tiers.forEach(function (t) { ask[t] = val("q-hire-" + t); });
          var p = N().trimPlan(state, ask);
          tiers.forEach(function (t) { n += p[t]; });
          var heads = PC.world.headsAtSea(state) + n, ap = PC.world.apOfFood(state, heads);
          return "Provisions aboard: " + foodWords() + ", " + wholeActions(ap) + " at sea with " + heads + " aboard.";
        }) + "</p>";
    }
    // Put hands ashore (§24.7)
    var each = PC.crew.payOffEach(state);
    var have = PC.data.economy.TIER_ORDER.filter(function (t) { return state.crew.tiers[t]; });
    if (have.length) {
      html += '<details class="svc" style="margin-top:16px"><summary class="sc" style="cursor:pointer;color:var(--faded)">Put hands ashore</summary><p class="small">Each leaves with ' + each + " crew gold. No hard feelings.</p>" +
        '<table class="grid">' + have.map(function (t) {
          return "<tr><td>" + t + "</td><td>" + state.crew.tiers[t] + ' aboard</td><td><div class="buyrow">' + qstep("q-off-" + t, 1, state.crew.tiers[t]) +
            '<button class="secondary" data-act="payoff" data-tier="' + t + '" data-for="q-off-' + t + '">Put ashore</button></div></td></tr>';
        }).join("") + "</table></details>";
    }
    html += "</div>";
    var hands = html, harbor = null;
    // Norfolk's Harbormaster sits at the Docks: the warehouse and the home (§27.5).
    var hcfg = PC.data.holdings.NODES[id];
    if (hcfg && hcfg.official.place === "docks") {
      var off = PC.holdings.seller(state, id, "warehouse");
      harbor = { key: "harbor", npc: off.npc, role: "Harbormaster", body: officialSay(id, off) + holdingsBlock("official") };
    }
    return counters([{ key: "yard", npc: wright, role: "Shipwright", body: yard }, { key: "hands", name: "Hands for Hire", role: "Crew " + (state.crew.count + (state.crew.wounded || 0)) + " of " + sh.crewMax, body: hands },
      { key: "ships", name: "Your Ships", role: fl.length ? plural(fl.length, "other ship") + " and the hold" : "The hold and berths", body: ships }, harbor]) + nodeExtras("docks");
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
        var what = o.type === "home" ? "No income. " + PC.holdings.homeSpots(id) + " display spot" + (PC.holdings.homeSpots(id) > 1 ? "s" : "") + " for art, curios and relics; they work wherever you are." :
          "About " + gold(o.income) + " gold a season from next season" + (o.type === "tavern" ? ", and a free rumor when you ask the keeper" : "") + ".";
        return '<div class="buyrow" style="flex-wrap:wrap"><span style="flex:1 1 320px"><b style="font-weight:normal">' + esc(o.name) + '</b><br><span class="small">' + esc(what) + "</span></span> " +
          '<button class="secondary" data-act="holdbuy" data-type="' + o.type + '"' + (o.lock ? " disabled" : "") + ">Buy · " + gold(o.price) + " from your purse</button>" +
          (o.lock ? '<span class="lock" style="flex-basis:100%">' + esc(o.lock) + "</span>" : "") + "</div>";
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
    return html + '<p class="note">Selling back pays half of everything you\'ve put in, at today\'s prices, plus what\'s waiting. If your Standing here falls to Hostile, you get one season\'s warning before your holdings are seized. A raid on the town destroys them; they can be rebuilt.</p></div>';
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
    var cb = S.canBury(state), cd = here_ ? S.canDig(state) : null, v = view(), dig = here_ && v.stash === "dig";
    // The two piles, showing what they'd be after the number in the box.
    var move = function () { return dig ? (cd.ok ? -val("q-dig") : 0) : cb.ok ? val("q-bury") : 0; };
    var pile = function (cls, label, n, sign) {
      return '<div class="pile ' + cls + '"><span class="lab">' + label + "</span><b>" + gold(n) + "</b>" + totalSlot(function () { var m = move(); return m ? "then " + gold(n + sign * m) : "&nbsp;"; }, "then") + "</div>";
    };
    html += '<div class="piles">' + pile("", "Your purse", state.money.purse, -1) + pile("buried", "Buried here", here_ ? g : 0, 1) + "</div>" +
      '<p class="small">' + (here_ ? "Only you can reach it, and only here. Nobody can steal it, whatever happens to your ship." : "Nothing buried yet. Bury gold from your purse and your stash is here. It's safe from anything that happens at sea, but you can only reach it here.") + "</p>" +
      '<div class="svc stashdo"><h4 class="srh">Your gold</h4>' + (here_ ? '<div class="swap">' + [["bury", "Bury"], ["dig", "Dig up"]].map(function (m) { return '<button class="ctab' + ((m[0] === "dig") === dig ? " on" : "") + '" data-act="stashmode" data-mode="' + m[0] + '">' + m[1] + "</button>"; }).join("") + "</div>" : "");
    if (!dig) html += cb.ok ? '<div class="buyrow">' + qstep("q-bury", Math.min(cb.max, 1000), cb.max, 1, true) + '<button class="primary" data-act="stashbury" data-for="q-bury" data-cost-ap="1">' + totalSlot(function () { return "Bury " + gold(val("q-bury")) + " · 1 action"; }, "") + "</button></div>" : '<p class="note">' + esc(cb.why) + "</p>";
    else html += cd.ok ? '<div class="buyrow">' + qstep("q-dig", cd.max, cd.max, 1, true) + '<button class="primary" data-act="stashdig" data-for="q-dig" data-cost-ap="1">' + totalSlot(function () { return "Dig up " + gold(val("q-dig")) + " · 1 action"; }, "") + "</button></div>" +
      '<p class="small">Into your purse. Dig it all up and you can bury it somewhere else.</p>' : '<p class="note">' + esc(cd.why) + "</p>";
    html += '</div><div class="svc">';
    var sk = S.skimInfo(state);
    if (sk) {
      html += '<h4>Skim the crew\'s chest</h4><p class="small">A little off the top of crew gold (' + gold(state.money.crew) + "), straight into the stash. Once a season, no action. If you're caught, the gold stays put and the crew won't forget it.</p>";
      html += sk.ok ? opts(sk.tiers.map(function (t) {
        return opt({ act: "stashskim", attrs: 'data-pct="' + t.pct + '"', label: t.pct + "% · " + gold(t.gold) + " gold", check: PC.checks.assess(state, t.check, { conditions: ["Ship"] }),
          meta: "Caught: morale " + t.morale + ", Pressure +" + t.pressure + "." });
      })) : '<p class="note">' + esc(sk.why) + "</p>";
    }
    return html + "</div>";
  }

  // ---- Optional rolls (§41.1): marked optional, every outcome stated ----

  // Haggle (§11.4 as changed by §41.13): once per merchant per season,
  // before the first trade there.
  function haggleBlock(npc) {
    var c = N().haggleCheck(state, npc), h = (N().season(state).haggle || {})[npc];
    if (h) {
      var pct = Math.round(Math.abs(N().HAGGLE[h]) * 100);
      // The result stands out as a result (the author's phone notes).
      return rbox(h, rollBadge(h, "Haggle") + '<p style="margin:0"><b>' + (N().HAGGLE[h] > 0 ? "You talked the prices down" : "The haggling went badly") + ":</b> prices " + pct + "% " +
        (N().HAGGLE[h] > 0 ? "in your favor" : "against you") + " here this season.</p>", "haggle:" + npc + ":" + h + ":" + PC.state.stamp(state), "haggled");
    }
    if (!c.ok) return "";
    return opts([opt({ act: "haggle", attrs: 'data-npc="' + esc(npc) + '"', label: "Haggle (optional)",
      check: PC.checks.assess(state, N().haggleRoll(state, npc), { conditions: N().haggleConditions(state, npc) }),
      meta: "No action · once a season, before your first trade here. Clean: prices 10% in your favor. Partial: 5% in your favor. Setback: 10% against you." })]);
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
    return opts([opt({ act: "docksroll", label: "Size up the hands (optional)",
      check: PC.checks.assess(state, N().docksCheck(state), { conditions: N().docksConditions(state) }),
      meta: "No action · once a visit, before you sign. Clean: a third of the hands you sign come a tier better. Setback: a third of the pool's Seasoned and Veteran hands are gone." })]);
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
  function holdBar() {
    var manifest = [esc("Provisions: " + foodWords())].concat(Object.keys(state.cargo.goods).map(function (g) {
      var e = state.cargo.goods[g];
      return [e.clean ? esc(g) + ": " + e.clean : null, e.dirty ? dirtyName(g, true) + ": " + e.dirty : null].filter(Boolean).join(" · ");
    }).filter(Boolean), state.cargo.treasure.clean ? ["Treasure: " + state.cargo.treasure.clean] : [], state.cargo.treasure.dirty ? [dirtyName("Treasure", true) + ": " + state.cargo.treasure.dirty] : []);
    return '<details class="svc"><summary style="cursor:pointer;list-style:none">' + holdBarHtml(holdNow()) +
      ' <span class="note">tap for the manifest</span></summary><ul class="small">' + manifest.map(function (m) { return "<li>" + m + "</li>"; }).join("") + "</ul></details>";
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

  function coffers(left, cap, his) {
    return '<p class="small">' + esc(his) + " coffers: " + gold(left) + " of " + gold(cap) + ' left this season <span class="hbar" style="display:inline-block;width:110px;vertical-align:middle"><i style="width:' + Math.round(100 * left / Math.max(1, cap)) + '%;background:var(--gilt)"></i></span></p>';
  }

  function demandTag(g) {
    var d = N().demandOf(state, N().here(state), g);
    if (d === "Wants" || d === "Craves") return ' <span class="rel" style="color:var(--good)">Wanted</span>';
    if (d === "Glutted") return ' <span class="rel" style="color:var(--bad)">Glutted</span>';
    return "";
  }
  var STORES = '<span title="Your crew eats or drinks this" style="color:var(--faded)">' + ic("prov").replace("<svg", '<svg style="width:16px;height:16px;vertical-align:-2px"') + "</span>";

  function merchantMenu() {
    var id = N().here(state);
    var prov = N().slotNpc(id, "provisioner");
    var g = N().greeting(state, id, prov, "provisioner");
    var said = state.location.said || {};
    // Every merchant here as a collapsed card; open one to trade (B46).
    var html = state.location.say && state.location.say.to === prov ? sayFor(prov) : '<div class="say">' + inline(g.line) + "</div>";
    if (!g.refuse) {
      var free = PC.crew.slotsFree(state);
      html += haggleBlock(prov);
      var pp = N().provisionsPrice(state);
      var provMax = Math.min(free, afford(pp));
      // Buy and Sell look different (Playtest Pins 0.8, #8): own sub-headings,
      // Buy filled and Sell outlined, "You pay" / "They pay", and what you'd
      // have after the trade.
      var onHand = function () { return state.money.crew + state.money.purse; };
      html += '<div class="svc"><h4>Provisions</h4><p class="small">One lot feeds 5 hands for an action at sea. Aboard: ' + esc(foodWords()) + ", " + timeAtSea(PC.crew.food(state)) + ".</p>" +
        '<div class="twoside"><div><h5 class="sc">Buy</h5><p class="small">You pay ' + gold(pp) + " gold each.</p>" +
        (free <= 0 ? '<p class="note">The hold is full.</p>' : provMax > 0 ? '<div class="buyrow">' + qstep("q-prov", Math.min(provMax, 10), provMax) + '<button class="primary" data-act="buyprov" data-for="q-prov">' +
          totalSlot(function () { return "Buy · " + gold(val("q-prov") * pp); }, "") + "</button></div>" +
          '<p class="small">' + totalSlot(function () { var n = val("q-prov"); return "After: " + (PC.crew.food(state) + n) + " lots aboard (" + timeAtSea(PC.crew.food(state) + n) + ") · " + gold(onHand() - n * pp) + " left (purse and crew gold together)"; }) + "</p>" : '<p class="note">You can\'t pay for a lot right now.</p>') + "</div>" +
        // R7: provisions sell back at half his price, out of his coffers.
        (state.provisions > 0 ? (function () {
          var sp = N().provisionsSellPrice(state), cl = N().provisionerCapLeft(state);
          var smax = Math.max(1, Math.min(state.provisions, sp > 0 ? Math.floor(cl / sp + 1e-9) : 0));
          return '<div><h5 class="sc">Sell</h5><p class="small">They pay ' + gold(sp) + " gold each.</p>" +
            '<div class="buyrow">' + qstep("q-sellprov", 1, smax) + '<button class="secondary outline" data-act="sellprov" data-for="q-sellprov"' + (cl < sp ? " disabled" : "") + ">" +
            totalSlot(function () { return "Sell · " + gold(val("q-sellprov") * sp); }, "") + "</button></div>" +
            '<p class="small">' + totalSlot(function () { var n = val("q-sellprov"); return "After: " + Math.max(0, PC.crew.food(state) - n) + " lots aboard · " + gold(onHand() + n * sp) + " left (purse and crew gold together)"; }) + "</p></div>";
        })() : "") + "</div></div>";
      var stock = N().season(state).stock;
      html += '<div class="svc"><h4>For sale this season</h4><table class="grid"><tr><th>Goods</th><th>Left</th><th>Each</th><th>Buy</th></tr>' +
        Object.keys(stock).map(function (gname) {
          var price = N().shopPrice(state, id, gname, prov);
          var max = Math.min(stock[gname], free, afford(price));
          var info = PC.data.goods[gname], sid = "q-good-" + slug(gname);
          return "<tr><td>" + esc(gname) + (info && info.stores ? " " + STORES : "") + demandTag(gname) + "</td><td>" + stock[gname] + "</td><td>" + gold(price) + "</td><td>" +
            (max > 0 ? '<div class="buyrow">' + qstep(sid, 1, max) + '<button class="secondary" data-act="buygood" data-good="' + esc(gname) + '" data-for="' + sid + '">' +
              totalSlot(function () { return "Buy · " + gold(val(sid) * price); }, "") + "</button></div>" : '<span class="note">' + (stock[gname] ? "No room" : "Sold out") + "</span>") +
            "</td></tr>";
        }).join("") + "</table></div>";
      html += sellTable("provisioner", "Sell to " + PC.npcs.get(state, prov).first, N().provisionerCapLeft(state), N().provisionerCap(state), "clean");
      // Dialogue options are buttons, never links (G5).
      if (hasCargo("dirty") && !said.offerdirty) html += opts([opt({ act: "offerdirty", label: "Offer dirty goods", meta: "No action" })]);
    }
    var list = [{ key: "m:prov", npc: prov, role: "Provisioner", body: html }, itemShopCard(), tradeMasterCard()];
    if (N().fenceOpen(state)) {
      var f = N().nodeData(id).fence;
      var fg = N().greeting(state, id, f.npc, "fence");
      html = '<div class="person">' + castFrame(f.npc, { w: 100 }) +
        '<div class="pmain">' +
        (state.location.say && state.location.say.to === f.npc ? sayFor(f.npc) : '<div class="say">' + inline(fg.line) + "</div>") + "</div></div>";
      if (!fg.refuse) {
        html += haggleBlock(f.npc) + sellTable("fence", "Sell dirty goods", N().fenceCapLeft(state), f.cap, "dirty");
        var talk = [];
        if (!state.flags.bobby_french_heard) talk.push(opt({ act: "askfrench", label: "Ask about the French", meta: "No action" }));
        if (hasCargo("clean") && !said.offerclean) talk.push(opt({ act: "offerclean", label: "Offer him clean goods", meta: "No action" }));
        if (talk.length) html += opts(talk);
      }
      list.push({ key: "m:fence", npc: f.npc, role: "Fence", body: html });
    }
    return holdBar() + counters(list);
  }

  function hasCargo(kind) {
    if (state.cargo.treasure[kind]) return true;
    return Object.keys(state.cargo.goods).some(function (g) { return state.cargo.goods[g][kind]; });
  }

  function slug(s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-"); }

  function sellTable(buyer, title, capLeft, cap, kind) {
    var rows = [];
    if (state.cargo.treasure[kind]) rows.push({ what: "treasure", html: dirtyName("Treasure", kind === "dirty"), have: state.cargo.treasure[kind] });
    Object.keys(state.cargo.goods).forEach(function (g) {
      var n = state.cargo.goods[g][kind];
      if (n) rows.push({ what: g, html: dirtyName(g, kind === "dirty"), have: n });
    });
    var who_ = PC.npcs.get(state, buyer === "fence" ? N().nodeData(N().here(state)).fence.npc : N().slotNpc(N().here(state), "provisioner"));
    var his = who_ && who_.gender === "f" ? "Her" : "His";
    // R6: this visit's running total, and Sell all he'll take.
    var sold = N().visitSales(state, buyer);
    var html = '<div class="svc"><h4>' + esc(title) + '</h4><p class="small">' + (buyer === "fence" ? "Buys dirty treasure and goods only." : "Buys clean treasure and goods only.") + " Sales go to crew gold.</p>" + coffers(capLeft, cap, his) +
      (sold ? '<p class="small"><b>This visit: +' + gold(sold - N().visitCut(state, buyer)) + " crew gold</b>" +
        // The issuer's cut, deducted at the till (§29.12).
        (N().visitCut(state, buyer) ? ' <span class="note">(after ' + gold(N().visitCut(state, buyer)) + " to " + esc(PC.letters.issuer(PC.letters.letter(state).issuer).name) + "'s cut)</span>" : "") + "</p>" : "") +
      (buyer !== "fence" && PC.letters.letter(state) ? '<p class="note">' + esc(PC.letters.issuer(PC.letters.letter(state).issuer).name) + " takes " + Math.round(PC.letters.issuer(PC.letters.letter(state).issuer).cut * 100) + "% of every clean sale.</p>" : "");
    if (!rows.length) return html + '<p class="note">Nothing aboard ' + (buyer === "fence" ? "for him" : "to sell here") + ".</p></div>";
    html += '<div class="actions" style="margin:4px 0 8px"><button class="secondary" data-act="sellall" data-buyer="' + buyer + '"' + (capLeft <= 0 ? " disabled" : "") + ">Sell all " + (his === "Her" ? "she" : "he") + "'ll take</button></div>";
    return html + '<table class="grid"><tr><th>Cargo</th><th>Aboard</th><th>Pays</th><th>Sell</th></tr>' + rows.map(function (r) {
      var id = "q-sell-" + buyer + "-" + slug(r.what);
      var price = N().unitPrice(state, buyer, r.what);
      var max = Math.max(1, Math.min(r.have, price > 0 ? Math.floor(capLeft / price + 1e-9) : r.have));
      return "<tr><td>" + r.html + (r.what !== "treasure" ? demandTag(r.what) : "") + "</td><td>" + r.have + "</td><td>" + gold(price) + "</td><td>" +
        '<div class="buyrow">' + qstep(id, max, max) + '<button class="secondary" data-act="sell" data-buyer="' + buyer + '" data-what="' + esc(r.what) + '" data-for="' + id + '"' + (capLeft < price ? " disabled" : "") + ">" +
        totalSlot(function () { return "Sell · " + gold(val(id) * price); }, "") + "</button></div></td></tr>";
    }).join("") + "</table></div>";
  }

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
    var html = '<div class="block"><div class="person">' + castFrame("ollie", { w: 100 }) +
      '<div class="pmain">' + nameCard("ollie", "Dive host") + '<div class="say">' + inline(greet) + "</div></div></div>";
    // A Dying Pirate's Wish: the Miranda is the only wreck until the mermaid comes up (§18.2).
    if (PC.salvage.mirandaPending(state)) {
      var rc = PC.salvage.canRetryMiranda(state);
      return html + '<div class="wreck">' + UI.wreckThumb("brig") + '<div><h4>The <i>Miranda</i></h4><p class="small">' + esc(S.miranda.flavor) + "</p>" +
        '<p class="small">Ollie waits on the beach. Geezer\'s mermaid is still down there.</p>' +
        '<div class="actions"><button class="primary" data-act="miranda" data-cost-ap="1"' + (rc.ok ? "" : " disabled") + ">Dive for the mermaid again (1 action)</button>" +
        (rc.ok ? "" : '<span class="lock">' + esc(rc.why) + "</span>") + "</div></div></div></div>";
    }
    var cd = PC.salvage.canDive(state);
    var wrecks = PC.salvage.wrecksOnOffer(state, "ocracoke");
    html += '<p class="note">' + esc(S.lines.offered) + (wrecks.some(function (w) { return w.type === "frigate"; }) ? " " + esc(S.lines.frigate) : "") + "</p>";
    if (!cd.ok) html += '<p class="notice">' + esc(cd.why) + "</p>";
    wrecks.forEach(function (w) {
      html += '<div class="wreck">' + UI.wreckThumb(w.type) + "<div><h4>A " + esc(titleCase(w.type)) + "</h4>" + '<p class="small">' + esc(w.flavor) + "</p>" +
        '<p class="small">' + zoneTiers(w.type) + "</p>" +
        '<div class="actions" style="margin-top:6px"><button class="primary" data-act="divewreck" data-cost-ap="1" data-wreck="' + esc(w.id) + '"' + (cd.ok ? "" : " disabled") + ">Dive (1 action)</button>" +
        '<button class="secondary" data-act="divequick" data-cost-ap="1" data-wreck="' + esc(w.id) + '"' + (cd.ok ? "" : " disabled") + ">Quick Dive (1 action)</button></div></div></div>"; // the Dive / Quick Dive note is cut (2-7)
    });
    return html + "</div>";
  }

  // ---- What the buttons do ----

  UI.handle({
    "counter": function (el) { view().counter = el.dataset.key; },
    "stashmode": function (el) { view().stash = el.dataset.mode; state.location.say = null; },
    "boardopen": function () { view().board = true; state.location.say = null; },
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
      var hp = el.dataset.all ? state.ship.hullMax - state.ship.hull : qty(el);
      var r = N().repair(state, hp);
      say(id, firstName(id), r.line, null, null, r.failed ? null : { chips: [textChip("hull", "Hull +" + hp, "good"), goldChip(-(r.cost || 0)), r.fixedRigging ? textChip("hull", "Frayed rigging fixed: Speed " + state.ship.speed, "good") : null] });
      bought(r, "Repaired " + hp + " hull");
    },
    "upgrade": function (el) { var id = who("shipwright"); var r = N().upgrade(state, el.dataset.track); say(id, firstName(id), r.line, null, null, r.failed ? null : { chips: [goldChip(-(r.cost || 0))] }); bought(r, "Upgrade bought"); },
    "guns": function (el) { var id = who("shipwright"); var n = qty(el); var r = N().buyGuns(state, n); say(id, firstName(id), r.line, null, null, r.failed ? null : { chips: [textChip("hull", "+" + plural(n, "gun"), "good"), goldChip(-(r.cost || 0))] }); bought(r, "Bought " + plural(n, "gun")); },
    // One Sign button for every tier (§41.8).
    "signshare": function () { var r = N().signForShare(state); say("hands", null, r.line, null, null, { chips: [textChip("officer", "+" + plural(r.n, "Green hand"), "good")] }); },
    "signhands": function (el) {
      var plan = {};
      el.dataset.tiers.split(",").forEach(function (t) { plan[t] = val("q-hire-" + t); });
      var r = N().recruitBatch(state, plan);
      var leftOn = r.left ? Object.keys(r.left).map(function (t) { return r.left[t] + " " + t; }) : [];
      say("hands", null, r.line, r.n ? (r.upgraded ? plural(r.upgraded, "of them turns", "of them turn") + " out better than they looked." : "") +
        (leftOn.length ? " No room for " + leftOn.join(", ") + "." : "") || null : null, null, r.n ? { chips: [textChip("officer", "+" + plural(r.n, "hand"), "good"), goldChip(-r.cost)] } : null);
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
    "buyprov": function (el) { var id = who("provisioner"); var n = qty(el); var r = N().buyProvisions(state, n); say(id, firstName(id), r.line, null, null, r.cost ? { chips: [textChip("prov", "+" + n + " provisions", "good"), goldChip(-r.cost)] } : null); bought(r, "Bought " + n + " provisions"); },
    "buygood": function (el) { var id = who("provisioner"); var n = qty(el); var r = N().buyGood(state, el.dataset.good, n); say(id, firstName(id), r.line, null, null, r.cost ? { chips: [textChip("treasure", "+" + n + " " + el.dataset.good, "good"), goldChip(-r.cost)] } : null); bought(r, "Bought " + n + " " + el.dataset.good); },
    "sell": function (el) {
      var r = N().sell(state, el.dataset.buyer, el.dataset.what, qty(el));
      var id = el.dataset.buyer === "fence" ? N().nodeData(N().here(state)).fence.npc : who("provisioner");
      if (r.units) toast("Sold " + r.units + " · +" + gold(r.gold) + " crew gold");
      say(id, firstName(id), r.line, null, r.rumor ? [r.rumor.leadIn + " " + r.rumor.rumor.text] : null,
        { heardNote: r.rumor ? "Added to your Rumors." : null, chips: r.units ? [{ icon: "treasure", html: "Sold " + r.units + " " + dirtyName(el.dataset.what === "treasure" ? "treasure" : el.dataset.what, el.dataset.buyer === "fence") }, goldChip(r.gold)] : null });
    },
    "sellprov": function (el) {
      var r = N().sellProvisions(state, qty(el)), id = who("provisioner");
      if (r.units) toast("Sold " + plural(r.units, "lot") + " · +" + gold(r.gold) + " crew gold");
      say(id, firstName(id), r.line, null, null, { chips: r.units ? [{ icon: "treasure", text: "Sold " + plural(r.units, "provisions lot") }, goldChip(r.gold)] : [] });
    },
    "sellall": function (el) {
      var buyer = el.dataset.buyer;
      var r = N().sellAll(state, buyer);
      var id = buyer === "fence" ? N().nodeData(N().here(state)).fence.npc : who("provisioner");
      if (r.units) toast("Sold " + r.units + " · +" + gold(r.gold) + " crew gold");
      say(id, firstName(id), r.line, null, r.rumor ? [r.rumor.leadIn + " " + r.rumor.rumor.text] : null,
        { heardNote: r.rumor ? "Added to your Rumors." : null, chips: r.units ? [{ icon: "treasure", text: "Sold " + r.units + " units" }, goldChip(r.gold)] : [] });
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
    "stashbury": function (el) { var r = PC.stash.bury(state, qty(el)); say(null, null, r.line, null, null, { chips: [goldChip(-r.gold, "purse"), textChip("treasure", gold(r.total) + " gold in your stash", "good")] }); },
    "stashdig": function (el) { var r = PC.stash.dig(state, qty(el)); say(null, null, r.line, null, null, { chips: [goldChip(r.gold, "purse"), textChip("treasure", r.emptied ? "Nothing left buried" : gold(r.total) + " gold still buried")] }); },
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
    "bountynone": function () { say("howe", "Lieutenant Howe", PC.data.bounties.lines.nothing); },
    "bountyreport": function (el) {
      var r = PC.bounties.report(state, el.dataset.id, el.dataset.claim);
      say("howe", "Lieutenant Howe", r.lines.join("\n\n"), null, null, r.outcome ? { chips: r.chips, outcome: r.outcome, rollType: "Bluff & Disguise" } : { chips: r.chips });
    },
  });

  // For the files after this one.
  Object.assign(UI, { nodePanel: nodePanel, splitPanel: splitPanel, wholeActions: wholeActions, foodWords: foodWords,
    timeAtSea: timeAtSea, placeIcon: placeIcon, CONTROL: CONTROL, flagSvg: flagSvg, holdBarHtml: holdBarHtml,
    holdNow: holdNow, TIER_TIP: TIER_TIP, holdBar: holdBar, STORES: STORES, seaTime: seaTime, isWinter: isWinter });
})();
