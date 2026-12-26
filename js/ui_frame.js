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
    UI.root.innerHTML = UI.frame('<div class="endscreen" style="padding:18px 16px 32px;max-width:720px;margin:0 auto">' + '<p class="sc" style="margin:0">' + esc(v.season) + "</p>" +
      '<h2 class="title">' + esc(head) + "</h2>" + how +
      '<div class="person" style="margin:12px 0">' + (pic ? '<img src="' + assetUrl(pic) + '" alt="" style="width:96px;height:auto">' : sil(72, 108)) +
      '<div class="pmain"><div class="namecard"><b>' + esc(v.captain) + '</b><span class="role">Captain of the ' + esc(v.ship.name) + " · " + esc(v.ship.type) + "</span></div>" +
      (v.reputation ? '<p class="small"><i>' + esc(v.reputation) + "</i></p>" : "") + "</div></div>" +
      '<table class="grid">' + rows.map(function (r) { return "<tr><td>" + esc(r[0]) + "</td><td>" + r[1] + "</td></tr>"; }).join("") + "</table>" +
      '<p class="note">' + esc(v.how === "year" ? Y.note : v.how === "stopped" ? L.note : L.overNote) + "</p>" +
      '<div class="actions"><button class="primary" data-act="quit">Return to title</button>' +
      (settings.dev && v.how === "stopped" ? '<button class="secondary" data-act="keepplaying">Developer: keep playing (actions topped up)</button>' : "") +
      (settings.dev && v.how === "year" ? '<button class="secondary" data-act="keepplaying">Developer: keep playing into ' + (state.time.year + 1) + "</button>" : "") + "</div></div>") +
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
  function endSeasonLabel() {
    var last = PC.state.seasonName(state) === "Winter" && !state.keepPlaying;
    return last ? "End the Winter and the year" : "End the season";
  }

  // ---- Title screen (§41.2) ----

  function drawTitle() {
    UI.liveTotals = [];
    var save = PC.state.loadFromBrowser();
    var cont = "";
    if (save) {
      var c = save.captain, pic = PC.creator.captainPortrait(c);
      cont = '<button class="contcard" data-act="continue">' + (pic ? '<img src="' + assetUrl(pic) + '" alt="">' : sil(60, 90)) +
        "<div><b>Continue</b><span>" + esc((c.first + " " + c.last).trim()) + " · <i>" + esc(save.ship.name) + "</i></span>" +
        "<span>" + esc(PC.state.seasonName(save)) + " " + save.time.year + "</span></div></button>";
    }
    UI.root.innerHTML = UI.frame('<div class="title-screen"><h1>Pirate Chronicle</h1><span class="wt">(working title)</span>' + DIVIDER +
      '<div class="title-buttons">' + cont +
      '<button data-act="new" class="' + (save ? "secondary" : "primary") + '">New game</button>' +
      '<button data-act="import" class="secondary">Load a save file</button>' +
      '<button data-act="openmenu" data-menu="settings" class="secondary">Settings</button>' +
      (settings.dev ? '<button data-act="quickask" class="secondary">Developer: quick start with the test captain</button>' : "") +
      '</div><p class="version">' + esc(BUILD) + "</p></div>") + UI.menuHtml();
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
  var NO_WAX = '<svg class="wax" viewBox="0 0 34 34" aria-hidden="true"><circle cx="17" cy="17" r="14" fill="rgba(122,36,22,.12)" stroke="#7a2416" stroke-width="1.2" stroke-dasharray="2 2"/><circle cx="17" cy="17" r="9" fill="none" stroke="#7a2416" stroke-width=".8"/><path d="M12 17h10M17 12v10" stroke="#7a2416" stroke-width=".8"/></svg>';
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

  // Purse · Crew gold · Crew aboard / room · Provisions (and about how many
  // actions at sea they feed). Compact on a phone.
  function barStats() {
    var c = state.crew, sh = state.ship;
    var crew = c.count + (c.wounded || 0);
    var food = PC.crew.food(state), feeds = state.location && PC.world && PC.world.apOfFood ? PC.world.apOfFood(state) : null;
    var item = function (cls, label, short, val, title) {
      return '<span class="bstat ' + cls + '" title="' + esc(title) + '"><span class="bl">' + label + '</span><span class="bs">' + short + "</span> " + val + "</span>";
    };
    return '<span class="barstats">' +
      item("b-purse", "Purse", "Purse", gold(state.money.purse), "Your own gold") +
      item("b-crewgold", "Crew gold", "Crew gold", gold(state.money.crew), "The crew's shared gold: wages, food, repairs") +
      (state.shipless ? "" : item("b-crew", "Crew", "Hands", crew + " / " + sh.crewMax, "Hands aboard your flagship" + (c.wounded ? " (" + c.wounded + " wounded)" : "") + " / room for " + sh.crewMax + " (at least " + (sh.crewMin || 0) + " to sail)")) +
      // Whole actions, no tilde (2-5); red at 1 action at sea or less (2-29).
      item("b-prov" + (feeds != null && feeds < 2 ? " low" : ""), "Provisions", "Food", food + (feeds != null ? ' <span class="bfeeds">(' + UI.wholeActions(feeds) + ")</span>" : ""), "Lots of provisions aboard, and how many whole actions at sea they feed" + (feeds != null && feeds < 2 ? ". Running low." : "")) +
      "</span>";
  }

  UI.stampFlash = false;
  function topBar() {
    var b = function (k, t, m) { return '<button class="menubtn' + (UI.menu === m ? " on" : "") + '" data-act="openmenu" data-menu="' + m + '">' + ic(k) + t + (m === "journal" ? jdot() : "") + "</button>"; };
    return '<header class="topbar"><div><span class="brand">Pirate Chronicle</span><span class="wt">(working title)</span></div>' +
      '<span class="when">' + esc(PC.state.seasonName(state)) + " " + state.time.year + "</span>" +
      '<span class="pips" title="Actions left this season">' + apPips() + "</span>" +
      (state.location && PC.weather ? UI.wxBadge(PC.weather.outlook(state, PC.weather.zoneHere(state)), "This season's weather here (" + PC.weather.zoneHere(state) + ")") : "") +
      // The sticky bar's numbers (Playtest Pins 0.9, items 17, 32, 50): what
      // you have to spend and feed, on every screen, phone and desktop.
      barStats() +
      '<span class="grow"></span>' + seal() +
      '<div class="line2">' + b("menu", "Menu", "menu") + b("journal", "Journal", "journal") + b("rumor", "Rumors", "rumors") + b("captain", "Captain", "captain") + b("ship", "Ship", "ship") + "</div></header>";
  }

  // ---- The captain strip (§38.5, §41.12) ----

  function lrow(label, value) { return "<tr><th>" + esc(label) + "</th><td>" + value + "</td></tr>"; }

  function aboard() { return (state.officers || []).filter(function (o) { return !o.gone; }); }

  function officerRole(o) {
    var f = o.aboard && o.aboard !== "flagship" ? (state.fleet || []).filter(function (x) { return x.id === o.aboard; })[0] : null;
    return [o.mentor ? "Mentor" : null, o.quartermaster ? "Quartermaster" : null, f ? "captains the " + (f.name || f.cls) : null].filter(Boolean).join(" · ");
  }

  function relWord(n) { return '<span class="rel rel-' + esc(n) + '">' + esc(n) + "</span>"; }

  function strip() {
    var c = state.captain, sh = state.ship;
    var pic = PC.creator.captainPortrait(c);
    var offs = aboard();
    return (pic ? '<img class="portrait" src="' + assetUrl(pic) + '" alt="Portrait of ' + esc(c.first) + '">' : "") +
      '<div class="xpline" aria-hidden="true"></div>' +
      '<p class="capname">' + esc((c.first + " " + c.last).trim()) + '</p><p class="muted" style="margin:3px 0 0;font-size:17.5px;font-style:italic">Age ' + c.age + "</p>" +
      '<table class="ledger">' + lrow("Your purse", gold(state.money.purse)) + lrow("Crew gold", gold(state.money.crew)) +
      (state.shipless ? lrow("Ship", "<i>none</i>") : lrow(sh.type, "<i>" + esc(sh.name) + "</i>") +
      lrow("Hull", Math.round(sh.hull) + " / " + sh.hullMax + '<div class="hbar" style="margin-left:auto;width:84px"><i style="width:' + Math.round(100 * sh.hull / sh.hullMax) + '%;background:#5e4528"></i></div>')) +
      // Crew with the wounded (A16, §38.5); provisions as lots under morale (P8).
      lrow("Crew", plural(state.crew.count, "hand") + (state.crew.wounded ? ' <span class="note">+ ' + state.crew.wounded + " wounded</span>" : "")) +
      lrow("Morale", state.crew.morale + ' · <span class="sc" style="font-size:16px">' + esc(PC.crew.band(state.crew.morale)) + "</span>") +
      // P8: provisions as lots, with time at sea in the tooltip.
      lrow("Provisions", '<span title="' + esc(UI.foodWords() + ": " + UI.timeAtSea(PC.crew.food(state))) + '">' + esc(String(PC.crew.food(state))) + "</span>") + "</table>" +
      '<button class="link fulllink" data-act="openmenu" data-menu="captain">Full captain sheet ›</button>' +
      meters(false) +
      '<div class="h4">Officers</div>' + offs.map(function (o) {
        return '<button class="off" data-act="openmenu" data-menu="officer:' + esc(o.id) + '">' + officerFace(o, 44, 66) +
          "<div><b>" + esc((o.first + " " + (o.last || "")).trim()) + "</b><span>" + esc(o.type + (officerRole(o) ? " · " + officerRole(o) : "")) + "</span>" +
          relWord(PC.npcs.rungName(o.rung)) + "</div></button>";
      }).join("") + actingQMCard();
  }

  // The Acting Quartermaster (§25.9): a crewman, shown with the silhouette.
  function actingQMCard() {
    var q = state.actingQM;
    if (!q || !q.active) return "";
    return '<div class="off">' + sil(44, 66) + "<div><b>" + esc(q.full) + "</b><span>Acting Quartermaster</span><span class=\"note\">One of the crew</span></div></div>";
  }

  function phoneStrip() {
    var c = state.captain, sh = state.ship, pic = PC.creator.captainPortrait(c);
    return '<button class="pstrip" data-act="openmenu" data-menu="captain">' + (pic ? '<img src="' + assetUrl(pic) + '" alt="">' : "") +
      '<span class="ptext"><b>' + esc((c.first + " " + c.last).trim()) + "</b> · <i>" + esc(state.shipless ? "no ship" : sh.name) + "</i><br>Purse · " + gold(state.money.purse) + " gold · Crew gold · " + gold(state.money.crew) +
      "<br>Hull " + Math.round(sh.hull) + "/" + sh.hullMax + " · " + plural(state.crew.count, "hand") + (state.crew.wounded ? " (+" + state.crew.wounded + " wounded)" : "") + " · Morale " + state.crew.morale + " " + esc(PC.crew.band(state.crew.morale)) + " · Provisions " + PC.crew.food(state) + '</span><span class="go">›</span></button>' +
      (aboard().length ? '<div class="pfaces">' + aboard().map(function (o) {
        return '<button class="link" data-act="openmenu" data-menu="officer:' + esc(o.id) + '" aria-label="' + esc(o.first) + '">' + officerFace(o, 30, 45) + "</button>";
      }).join("") + '<span class="note">Officers · tap for cards</span></div>' : "");
  }

  function jdot() { return state.journalDot ? '<span class="jdot" title="Something new in your Journal"></span>' : ""; }

  // The Ship opens over any screen, mid-hunt and mid-battle included (A1, B27).
  function tabBar() {
    var b = function (k, t, a, extra) { return '<button data-act="' + a + '"' + (extra || "") + ">" + ic(k) + t + "</button>"; };
    return '<nav class="tabbar">' + b("journal", "Journal" + jdot(), "openmenu", ' data-menu="journal"') + b("rumor", "Rumors", "openmenu", ' data-menu="rumors"') +
      b("captain", "Captain", "openmenu", ' data-menu="captain"') + b("ship", "Ship", "openmenu", ' data-menu="ship"') + b("menu", "Menu", "openmenu", ' data-menu="menu"') + "</nav>";
  }

  // ---- What the buttons do ----

  UI.handle({
    "endgameover": function () { PC.minigames.leave(state); UI.menu = null; PC.summary.end(state); },
    "keepplaying": function () { PC.summary.keepPlaying(state); },
  });

  // For the files after this one.
  Object.assign(UI, { drawTitle: drawTitle, expiryWarning: expiryWarning, drawEnd: drawEnd,
    noActionsBanner: noActionsBanner, topBar: topBar, phoneStrip: phoneStrip, strip: strip, tabBar: tabBar,
    lrow: lrow, aboard: aboard, relWord: relWord, endSeasonLabel: endSeasonLabel, officerRole: officerRole, seal: seal });
})();
