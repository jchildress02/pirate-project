/* Pirate Chronicle — drawing the screen: the frame around every screen.
 *
 * The title screen, the top bar, the left-hand strip, the phone's tab bar and the end screen.
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});
  var UI = PC.ui;
  var state; UI.follow(function (s) { state = s; });
  var gold = UI.gold, esc = UI.esc, prose = UI.prose, assetUrl = UI.assetUrl, sil = UI.sil, settings = UI.settings,
    DIVIDER = UI.DIVIDER, BUILD = UI.BUILD, plural = UI.plural, ic = UI.ic, meters = UI.meters,
    officerFace = UI.officerFace;


  // ---- The frame -----------------------------------------------------------

  // The expiry warning (§41.12): at the start of the season a quest
  // expires, a popup, and a dot on the Journal button until it is opened.
  function expiryWarning() {
    if (!state.location || state.location.popup) return;
    var names = PC.quests.expiringNow(state);
    if (!names.length) return;
    state.journalDot = true;
    state.location.popup = { title: "Running out of time", chips: [],
      text: names.map(function (n) { return n + " must be done by the end of this season."; }).join("\n\n") };
  }

  // ---- The end of the prototype (§37.1; the M6 chat's R5) ----
  // One screen for stopping, being captured and dying (it absorbs the old
  // game over screen).

  function drawEnd() {
    var v = PC.summary.summary(state);
    var c = state.captain, pic = PC.creator.captainPortrait(c);
    var L = PC.data.endLines;
    var Y = PC.data.world.yearEnd;
    var head = v.how === "year" ? Y.title.replace(/\[year\]/g, state.time.year) : v.how === "stopped" ? L.title : L.overTitle;
    var meter = function (n) { return (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n); };
    var st = v.standing || {}, ht = v.heat || {};
    var rows = [
      ["Your purse", gold(v.purse) + " gold"], ["Crew gold", gold(v.crew) + " gold"],
      ["Your stash", v.stash && v.stash.gold ? gold(v.stash.gold) + " gold, buried at " + esc(v.stash.at) : "Nothing buried"],
      ["Your worth", gold(v.worth) + " gold" + ' <span class="note">(your purse, your stash' + (v.holdingsWorth ? ", and " + gold(v.holdingsWorth) + " in holdings at what they'd sell back for" : "") + ")</span>"],
      ["Prizes taken", String(v.prizes)], ["Hulls sold", String(v.hullsSold)],
      ["Standing", "Avalon " + meter(st.avalon || 0) + " · Frisia " + meter(st.frisia || 0) + " · Pirates " + meter(st.pirates || 0)],
      ["Heat", "Avalon " + (ht.avalon || 0) + " · Frisia " + (ht.frisia || 0)],
      ["Dread", String(v.dread)],
      [v.tagsAreNew ? "Tags earned" : "Tags", v.tags.length ? esc(v.tags.join(", ")) : "None"],
      ["Leads", "What Was Lost " + v.leads.loss + " of " + v.leads.lossNeeded + " · The Hidden Haven " + v.leads.haven + " of " + v.leads.havenNeeded],
    ];
    // The year's recap (Milestone 7; its words are the author's to write, PH7).
    if (v.how === "year" && v.year) rows.unshift(["This year", "Prizes taken " + v.year.prizes + " · your purse " + (v.year.purse >= 0 ? "+" : "−") + gold(Math.abs(v.year.purse)) +
      " · " + (v.year.split ? "the crew split in Winter" : "no split") + (v.year.tradeShip ? " · trade ship: the " + esc(v.year.tradeShip) : "") + " · ports: " + esc(v.year.visited.join(", "))]);
    var how = v.how === "stopped" || v.how === "year" ? "" : '<div class="prose dropcap">' + prose(PC.data.huntLines.gameOver[(state.gameOver && PC.data.huntLines.gameOver[state.gameOver.line]) ? state.gameOver.line : v.how === "died" ? "died" : "captured"]) + "</div>";
    // Alive, the ship sails on in the fog; dead, a grave by the water. The account is the logbook's last spread.
    var gone = v.how !== "stopped" && v.how !== "year";
    UI.root.innerHTML = UI.frame('<main class="stage titlestage endstage">' + UI.drawBackdrop(gone ? "grave" : "title") + '<div class="endscreen"><div class="book mood-paper"><div class="pg left"><p class="sc kick">' + esc(v.season) + "</p>" +
      '<h2 class="pgh big">' + esc(head) + '</h2><div class="endwho">' + (pic ? '<img class="brassed" src="' + assetUrl(pic) + '" alt="">' : sil(120, 180)) +
      '<div><p class="endname">' + esc(v.captain) + '</p><p class="note">Captain of the ' + esc(v.ship.name) + "<br>" + esc(v.ship.type) + "</p>" + (v.reputation ? "<p><i>" + esc(v.reputation) + "</i></p>" : "") + "</div></div>" + how +
      '<p class="note">' + esc(v.how === "year" ? Y.note : v.how === "stopped" ? L.note : L.overNote) + "</p>" +
      '<div class="actions"><button class="primary" data-act="quit">Return to title</button>' +
      (settings.dev && v.how === "stopped" ? '<button class="secondary" data-act="keepplaying">Developer: keep playing (actions topped up)</button>' : "") +
      (settings.dev && v.how === "year" ? '<button class="secondary" data-act="keepplaying">Developer: keep playing into ' + (state.time.year + 1) + "</button>" : "") + "</div></div>" +
      '<div class="pg right"><h3 class="pgh">The reckoning</h3><table class="reckon">' + rows.map(function (r) { return "<tr><th>" + esc(r[0]) + "</th><td>" + r[1] + "</td></tr>"; }).join("") + "</table></div></div></div></main>", { mood: gone ? "storm" : "shore", ornament: "rope" }) +
      UI.popupHtml() + UI.menuHtml();
    UI.wire();
  }

  // The banner when the season's actions are spent (R5): free actions like
  // selling still work, and the player ends the prototype when ready.
  // Milestone 7: the season turns here (§4). Free actions still work first.
  function noActionsBanner() {
    if (!state || state.ap.left > 0 || state.current.screen !== "node") return "";
    var split = PC.world.splitWinter(state);
    return '<div class="notice" style="margin:0 0 10px"><b>' + (split ? "The split takes the whole Winter." : "No actions left.") + "</b> " +
      (split ? "" : "You can still do anything that costs no action, like selling. ") +
      '<button class="primary" data-act="endseason" style="margin-left:6px">' + esc(endSeasonLabel()) + "</button></div>";
  }
  // Ships in port without the hands to sail (P-1): said, never acted on.
  function shortNotice() {
    if (!state || state.current.screen !== "node") return "";
    var L = PC.data.shortPrize.notice.replace(/^PLACEHOLDER: /, "");
    return PC.node.shortShips(state).map(function (s) {
      return '<div class="notice warn" style="margin:0 0 10px">' + prose(L.replace("[Ship]", "*" + s.name + "*").replace("[N]", s.need + " more hand" + (s.need === 1 ? "" : "s"))) + "</div>";
    }).join("");
  }
  function endSeasonLabel() {
    var last = PC.state.seasonName(state) === "Winter" && !state.keepPlaying;
    return last ? "End the Winter and the year" : "End the season";
  }

  // ---- Title screen (§41.2) ----

  // A ship in fog under the moon, the choices down the left (build plan PR 11).
  // The build number is in Settings.
  var CROSSBONES = '<svg class="crossbones" viewBox="0 0 300 34" aria-hidden="true"><path d="M0 17H112M188 17H300" stroke="var(--accent)" stroke-width="1.6"/><path d="M124 29L176 5M124 5L176 29" stroke="var(--faded)" stroke-width="3" stroke-linecap="round"/><path d="M150 3C139 3 135 10 135 15.500C135 20 138 22 139.500 26H160.500C162 22 165 20 165 15.500C165 10 161 3 150 3Z" fill="var(--head)"/><ellipse cx="144.500" cy="15.500" rx="3.300" ry="3.900" fill="var(--bg0)"/><ellipse cx="155.500" cy="15.500" rx="3.300" ry="3.900" fill="var(--bg0)"/><path d="M146 26V22.500M150 26V22.500M154 26V22.500" stroke="var(--bg0)" stroke-width="1.300"/></svg>';
  function drawTitle() {
    UI.liveTotals = [];
    var save = PC.state.loadFromBrowser(), rows = "";
    var row = function (act, name, sub, more) { return '<button class="mb' + (more || "") + '" data-act="' + act + '"' + (act === "openmenu" ? ' data-menu="settings"' : "") + "><b>" + name + "</b>" + (sub ? "<small>" + sub + "</small>" : "") + "</button>"; };
    if (save) {
      var c = save.captain, at = save.location && save.location.node ? PC.world.placeName(save.location.node) : "";
      var pic = PC.creator.captainPortrait(c);
      rows += '<button class="mb cont" data-act="continue">' + (pic ? '<img src="' + assetUrl(pic) + '" alt="">' : "") + "<span><b>Continue</b><small>Captain " + esc((c.first + " " + c.last).trim()) + " · <i>" + esc(save.ship.name) + "</i><br>" +
        esc(PC.state.seasonName(save)) + " " + save.time.year + (at ? " · " + esc(at) : "") + "</small></span></button>";
    }
    rows += row("new", "New Captain", "", save ? "" : " first") + row("quickask", "Quick Start", "A ready-made captain, straight to the beach") + row("import", "Load a Save") + row("openmenu", "Settings");
    UI.root.innerHTML = UI.frame('<main class="stage titlestage">' + UI.drawBackdrop("title") + '<div class="title-screen"><h1>Pirate<br>Chronicle</h1>' + CROSSBONES + '<nav class="title-buttons">' + rows + "</nav></div></main>", { mood: "shore", ornament: "rope" }) + UI.menuHtml();
    UI.wire();
  }

  // ---- The top bar (§38.5, §41.12) ----

  function apPips(preview) {
    var out = "";
    for (var i = 0; i < state.ap.max; i++) out += '<i class="pip' + (i < state.ap.left ? " on" : "") + '" data-pip="' + i + '"></i>';
    return out + '<span class="count">' + state.ap.left + " of " + plural(state.ap.max, "action") + "</span>";
  }

  // The letter the captain sails under, with the Saved stamp beside it
  // (§41.12). Bug Log B9: it read "No letter" whatever the captain held.
  // Key's seal is red wax, an anchor under a thistle (§38.3).
  var NO_WAX = '<svg class="wax" viewBox="0 0 34 34" aria-hidden="true"><circle cx="17" cy="17" r="14" fill="none" stroke="var(--accent)" stroke-width="1.2" stroke-dasharray="2 2"/><circle cx="17" cy="17" r="9" fill="none" stroke="var(--accent)" stroke-width=".8"/><path d="M12 17h10M17 12v10" stroke="var(--accent)" stroke-width=".8"/></svg>';
  var KEY_WAX = '<svg class="wax" viewBox="0 0 34 34" aria-hidden="true"><path d="M17 2.5c3 1.2 4.6-.6 7.2 1.4s1.3 4 3.4 5.9 3.8 1.6 3.9 4.9-1.8 3.6-1.4 6.5 2.1 3.9.2 6.4-3.6 1.4-6 3-2.6 3.3-5.8 3.3-3.7-1.9-6.3-3.2-4.5-.6-5.8-3.3.6-4.4.2-6.9S2.3 18 3 14.7s3.3-2.6 4.7-5.2S8.3 4.6 11 3.3s3 .1 6-.8z" fill="#8e2a1a" stroke="#5c1a10" stroke-width=".8"/>' +
    '<circle cx="17" cy="17.5" r="10.5" fill="none" stroke="#c4553f" stroke-width=".7" opacity=".7"/>' +
    '<path d="M17 9.2c-1.6 0-2.2 1.4-1.6 2.6-1.3-.6-2.6.4-2 1.7.5 1 1.7 1.1 2.4.6v.9h2.4v-.9c.7.5 1.9.4 2.4-.6.6-1.3-.7-2.3-2-1.7.6-1.2 0-2.6-1.6-2.6z" fill="#f0c2a8" opacity=".9"/>' +
    '<path d="M17 15.6v9.6M14.6 17.4h4.8M12.3 22.2c.8 2.3 2.6 3.4 4.7 3.4s3.9-1.1 4.7-3.4M12.3 22.2l-1 1.2M21.7 22.2l1 1.2" fill="none" stroke="#f0c2a8" stroke-width="1.3" stroke-linecap="round"/></svg>';
  function seal() {
    var l = PC.letters && PC.letters.letter(state), is = l ? PC.letters.issuer(l.issuer) : null;
    var title = is ? is.name + "'s letter of marque: " + is.covers.join(", ") + " ships are lawful prizes, with clean cargo. " + is.name + " takes " + Math.round(is.cut * 100) + "% of every clean sale; " + is.factionName + "'s port fees are halved."
      : "No letter of marque: you sail under no flag but your own.";
    var wax = is && l.issuer === "key" ? KEY_WAX : NO_WAX;
    var label = is ? (is.factionName === "Avalon" ? "Avalon" : is.factionName) : "No letter";
    // The Saved stamp ticks after every action (§41.12): it flashes as it
    // lands so it reads as a save, and says so on hover (B29).
    return '<span class="seal">' + '<span title="' + esc(title) + '" style="display:inline-flex;align-items:center;gap:10px">' + wax + '<span class="letter">' + esc(label) + '</span></span>' +
      '<span class="stamp' + (UI.stampFlash ? " flash" : "") + '" title="Saved automatically after every action">Saved</span></span>';
  }

  // Purse, crew gold, hands aboard / room, provisions. A phone takes the
  // shorter names. What each means, and what the crew eat, is a tap away
  // (Menu Design Rulings, "in town": 1-22, 1-31, 2-12).
  var COIN = '<svg class="coin" viewBox="0 0 14 14" aria-hidden="true"><circle cx="7" cy="7" r="6" fill="#d9a441" stroke="#7a5410" stroke-width="1.5"/><circle cx="7" cy="7" r="3" fill="none" stroke="#7a5410"/></svg>';
  function barStats() {
    var c = state.crew, sh = state.ship;
    var crew = c.count + (c.wounded || 0);
    var food = PC.crew.food(state), feeds = state.location && PC.world && PC.world.apOfFood ? PC.world.apOfFood(state) : null;
    var low = feeds != null && feeds < 2; // red at 1 action at sea or less (2-29)
    var item = function (cls, coin, label, short, val, title, text) {
      return '<span class="bstat ' + cls + '">' + UI.tip((coin ? COIN : "") + '<span class="bl">' + label + '</span><span class="bs">' + short + "</span> <b>" + val + "</b>", text, title, "plain") + "</span>";
    };
    return '<span class="barstats">' +
      item("b-purse", 1, "Purse", "Purse", gold(state.money.purse), "Your purse", "Your own gold.") +
      item("b-crewgold", 1, "Crew gold", "Crew", gold(state.money.crew), "Crew gold", "The crew's shared gold: wages, food, repairs.") +
      (state.shipless ? "" : item("b-crew", 0, "Hands", "Hands", crew + "/" + sh.crewMax, "Hands", plural(crew, "hand") + " aboard your flagship" + (c.wounded ? " (" + c.wounded + " wounded)" : "") + ", with room for " + sh.crewMax + ". " + UI.sailWords("She needs at least ", " to sail.").replace(/^you can sail her alone$/, "You can sail her alone."))) +
      item("b-prov" + (low ? " low" : ""), 0, "Provisions", "Provisions", food, "Provisions", foodTip(food, feeds)) +
      "</span>";
  }
  function foodTip(food, feeds) {
    if (feeds == null) return plural(food, "lot") + " aboard.";
    var per = Math.ceil(PC.world.headsAtSea(state) / 5 * (PC.state.seasonName(state) === "Winter" ? 1.5 : 1)), n = Math.floor(feeds);
    return "Each action at sea eats about " + plural(per, "lot") + ". " + (n < 1 ? "You don't have enough for one." : "You have enough for " + (n === 1 ? "1 more action." : n + "."));
  }

  // ---- The seven objects (the overhaul handoff §2) ----
  // The menus as things on the captain's table: a row in the top right on a
  // desktop, along the bottom on a phone. data-tab opens a menu at a tab.
  var OBJECTS = [["journal", "Journal", "journal", "quests"], ["rumors", "Rumors", "rumors"], ["captain", "Captain", "captain"], ["notes", "Notes", "journal", "notes"],
    ["ship", "Ship", "ship", "crew"], ["articles", "Articles", "ship", "articles"], ["menu", "Menu", "menu"]];

  // What's new since the last screen, for the glints: a rumor heard, gold
  // come in. Kept here, never in the save.
  var seen = null;
  UI.follow(function () { seen = null; UI.rumorDot = false; });
  function glints() {
    var now = { gold: state.money.purse + state.money.crew, rumors: (state.rumors || []).length };
    var g = { purse: !!seen && now.gold > seen.gold };
    if (seen && now.rumors > seen.rumors) UI.rumorDot = true;
    if (UI.menu === "rumors") UI.rumorDot = false;
    seen = now;
    return g;
  }
  function objectRow(only) {
    var open = UI.menu === "journal" && UI.journalTab() === "notes" ? "notes" : UI.menu === "ship" && UI.shipTab() === "articles" ? "articles" : UI.menu;
    return (only ? only.map(function (k) { return OBJECTS.filter(function (o) { return o[0] === k; })[0]; }) : OBJECTS).map(function (o) {
      var fresh = o[0] === "journal" ? state.journalDot : o[0] === "rumors" ? UI.rumorDot : false;
      var pic = PC.data.art.path((only ? "object/" : "object-small/") + o[0]);
      return '<button class="tobj tobj-' + o[0] + (open === o[0] ? " on" : "") + (fresh ? " fresh" : "") + '" data-act="openmenu" data-menu="' + o[2] + '"' + (o[3] ? ' data-tab="' + o[3] + '"' : "") +
        (fresh ? ' title="Something new"' : "") + ">" + (pic ? '<img src="' + assetUrl(pic) + '" alt=""' + (only ? ' loading="lazy"' : "") + '>' : ic(o[0] === "rumors" ? "rumor" : o[0] === "articles" ? "journal" : o[0])) +
        "<span>" + o[1] + "</span>" + (fresh ? '<i class="newdot" aria-hidden="true"></i>' : "") + "</button>";
    }).join("");
  }

  // The same objects, big, on the captain's table (js/ui_map.js).
  UI.tableObjects = objectRow;

  UI.stampFlash = false;
  // The season and actions with the seal beside them, and one slim line of
  // what you have to spend and feed, on every screen (D1).
  function topBar() {
    var g = glints();
    return '<header class="topbar"><div class="tb-left"><div class="line1"><span class="when">' + esc(PC.state.seasonName(state)) + " " + state.time.year + "</span>" +
      '<span class="pips" title="Actions left this season">' + apPips() + "</span>" + seal() + "</div>" +
      '<div class="line2' + (g.purse ? " glint" : "") + '">' + barStats() + "</div></div>" +
      '<nav class="objects" aria-label="Menus">' + objectRow() + "</nav></header>";
  }

  // ---- Shared by the Captain and Ship menus ----

  function lrow(label, value) { return "<tr><th>" + esc(label) + "</th><td>" + value + "</td></tr>"; }

  function aboard() { return (state.officers || []).filter(function (o) { return !o.gone; }); }

  function officerRole(o) {
    var f = o.aboard && o.aboard !== "flagship" ? (state.fleet || []).filter(function (x) { return x.id === o.aboard; })[0] : null;
    return [o.mentor ? "Mentor" : null, o.quartermaster ? "Quartermaster" : null, f ? "Captain of the " + (f.name || f.cls) : null].filter(Boolean).join(" · ");
  }

  function relWord(n) { return '<span class="rel rel-' + esc(n) + '">' + esc(n) + "</span>"; }

  // The Ship opens over any screen, mid-hunt and mid-battle included (A1, B27).
  function tabBar() { return '<nav class="tabbar" aria-label="Menus">' + objectRow() + "</nav>"; }

  // ---- What the buttons do ----

  UI.handle({
    "endgameover": function () { PC.minigames.leave(state); UI.menu = null; PC.summary.end(state); },
    "keepplaying": function () { var t = PC.summary.keepPlaying(state); if (t) UI.jailSay = t; },
  });

  // For the files after this one.
  Object.assign(UI, { COIN: COIN, drawTitle: drawTitle, expiryWarning: expiryWarning, drawEnd: drawEnd,
    noActionsBanner: noActionsBanner, shortNotice: shortNotice, topBar: topBar, tabBar: tabBar,
    lrow: lrow, aboard: aboard, relWord: relWord, endSeasonLabel: endSeasonLabel, officerRole: officerRole, seal: seal });
})();
