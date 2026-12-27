/* Pirate Chronicle — drawing the screen: the chart.
 *
 * The world map and its destination card.
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});
  var UI = PC.ui;
  var state; UI.follow(function (s) { state = s; });
  var esc = UI.esc, gold = UI.gold, placeIcon = UI.placeIcon, N = UI.N, assetUrl = UI.assetUrl, INK = UI.INK,
    CONTROL = UI.CONTROL, flagSvg = UI.flagSvg, plural = UI.plural;

  // ---- The captain's table and the sea chart (Art Overhaul Build Plan, PR 4) ----
  // Set Sail opens the table: the author's chart in the middle, lit by a skull
  // candle, with the menus around it as the objects they are. The picture is
  // the art list's; its hotspots and control bands are data (content/world.js).
  var mapSel = null;
  var scrollX = null; // where a phone's chart was scrolled to, kept over redraws

  // The stash's chest beside its node (S8): locked while the captain can't
  // get at it. Hover or tap for the gold and the reason.
  function stashChest(id) {
    if (!PC.stash || !PC.stash.isHere(state, id)) return "";
    var a = PC.stash.access(state), g = PC.stash.gold(state);
    var tip = "Your stash: " + gold(g) + " gold" + (a.ok ? "" : " (out of reach: " + a.why + ")");
    return '<span class="stashchest' + (a.ok ? "" : " locked") + '" title="' + esc(tip) + '">' + placeIcon("stash") + "</span>";
  }

  // Who holds a port, in the words the town screen uses, with its flag.
  function holder(n) {
    var c = CONTROL[n.control] || [n.control, "none"];
    return { ink: c[1], line: flagSvg(c[1]) + esc(c[0]) + (n.freePort ? " · Free Port" : "") + " · " + esc((n.present || {}).prosperityWord || n.tier) };
  }

  // The bands of color along the coast. Ocracoke turns gold with the Admiralty.
  function bands() {
    var W = PC.data.world, C = W.chart;
    return '<svg class="bands" viewBox="0 0 ' + C.w + " " + C.h + '" aria-hidden="true">' + Object.keys(W.coast).map(function (id) {
      var h = id === "ocracoke" && PC.ocrAfter && PC.ocrAfter.admiralty(state) ? "avalon" : W.coast[id].holder;
      return '<path class="band-' + h + '" d="' + W.coast[id].band + '"/>';
    }).join("") + "</svg>";
  }
  var TOKEN = '<svg class="token" viewBox="0 0 24 24" role="img" aria-label="You are here"><circle cx="12" cy="12" r="11" fill="#9e2a22" stroke="#5e140f" stroke-width="1.5"/><circle cx="12" cy="12" r="7.5" fill="none" stroke="#d9877d" stroke-width=".8"/>' +
    '<path d="M12 6v11M8.500 9h7M7.500 14c1 3 8 3 9 0" fill="none" stroke="#f0c9b8" stroke-width="1.600" stroke-linecap="round"/></svg>';

  // One place on the chart: a hotspot over its drawing and printed name.
  function spot(d) {
    var n = d.live ? PC.data.nodes[d.id] : null, top = d.y - d.h / 2, bottom = Math.max(d.y + d.h / 2, d.ly + 0.016);
    if (d.ly < d.y - d.h / 2) { top = d.ly - 0.016; bottom = d.y + d.h / 2; }
    var pct = function (v) { return (v * 100).toFixed(2) + "%"; };
    var tip = d.live ? (n.kind === "ocean" ? "Open water · hunting grounds" : holder(n).line) + '<span class="tcost">' + (d.here ? "You are here" : plural(d.cost, "action") + " away") + "</span>" : esc(PC.data.world.lines.uncharted);
    return '<button class="spot' + (d.ocean ? " ocean" : "") + (d.live ? " live" : " uncharted") + (d.here ? " here" : "") + (mapSel === d.id ? " sel" : "") + (d.x > 0.8 ? " east" : d.x < 0.2 ? " west" : "") + (top < 0.2 ? " high" : "") + (d.id === "ocracoke" || d.id === "nassau" ? " water" : "") +
      '" style="left:' + pct(d.x - d.w / 2) + ";top:" + pct(top) + ";width:" + pct(d.w) + ";height:" + pct(bottom - top) + '" data-act="mapsel" data-node="' + esc(d.id) + '" aria-label="' + esc(d.label + (d.live ? "" : ", uncharted")) + '">' +
      (d.ocean ? '<span class="sealab">' + esc(d.label) + "</span>" : '<span class="portlab" style="top:' + pct((d.ly - top) / (bottom - top)) + '">' + esc(d.label) + "</span>") + (d.here ? TOKEN : "") + stashChest(d.id) +
      '<span class="spottip"><b>' + esc(d.label) + "</b>" + tip + "</span></button>";
  }

  function mapPanel() {
    var here = N().here(state), nd = N().nodeData(here), W = PC.data.world;
    var dests = PC.world.destinations(state), art = PC.data.art.path(W.chart.slot);
    var sel = mapSel && dests.filter(function (d) { return d.id === mapSel; })[0];
    var name = nd.kind === "ocean" ? nd.title : nd.name, c = state.captain, sh = state.ship;
    return '<h2 class="sronly">The Chart</h2><div class="table">' + clutter() +
      '<nav class="things left" aria-label="On the table">' + UI.tableObjects(["journal", "articles", "captain"]) + "</nav>" +
      '<div class="chartspot"><div class="chartframe mood-paper"><div class="mapwrap"><div class="mapbox">' +
        (art ? '<img class="mapimg" src="' + assetUrl(art) + '" alt="A chart of the Carolina coast, from the Chesapeake to St. Augustine and the Bahamas">' : "") +
        bands() + dests.map(spot).join("") + "</div></div>" + CORNER.map(function (k) { return '<svg class="iron ' + k + '" viewBox="0 0 70 70" aria-hidden="true"><path d="M5 66C5 30 34 30 34 50C34 61 20 61 20 52M66 5C30 5 30 34 50 34C61 34 61 20 52 20M5 5L26 26" /><circle cx="27" cy="27" r="3.500"/></svg>'; }).join("") + "</div>" +
        '<div class="sailcard mood-paper' + (sel ? (sel.x < 0.4 ? " right" : "") : " idle") + '">' + (sel ? destCard(sel) : '<p class="note">Pick where to sail. A voyage costs actions by distance, and the crew eat on the way.</p>') + "</div></div>" +
      '<nav class="things right" aria-label="On the table">' + UI.tableObjects(["rumors", "notes", "ship", "menu"]) + "</nav>" +
      '<div class="tablefoot"><button class="secondary" data-act="closemap">‹ Back to ' + esc(name) + "</button>" +
        '<div class="plaque"><b>Captain ' + esc(c.last || c.first) + (state.shipless ? "" : " · the " + esc(sh.name)) + "</b><span>" +
        (state.shipless ? "" : "Hull " + Math.round(sh.hull) + " of " + sh.hullMax + " · ") + "Crew " + state.crew.count + " · Morale " + state.crew.morale + " · Purse " + gold(state.money.purse) + "</span></div></div></div>";
  }
  var CORNER = ["tl", "tr", "bl", "br"];

  // What else lies on the table. Only for looks.
  function clutter() {
    return '<svg class="candle" viewBox="0 0 90 120" aria-hidden="true"><path d="M45 54C28 54 22 66 22 76c0 10 6 14 8 22h30c2-8 8-12 8-22c0-10-6-22-23-22z" fill="#e6d8b8"/><path d="M30 98h30v5q-15 6-30 0z" fill="#cbb98f"/><path d="M37 98v7M45 99v7M53 98v7" stroke="#7a6844" stroke-width="1.500"/>' +
      '<ellipse cx="37" cy="76" rx="6" ry="7" fill="#1a0a06"/><ellipse cx="53" cy="76" rx="6" ry="7" fill="#1a0a06"/><path d="M45 83l-4 7h8z" fill="#1a0a06"/><path d="M36 56c0-10 4-14 9-16c5 2 9 6 9 16z" fill="#f2e8d0"/><path d="M38 54c-2 6-4 12-3 16M52 55c2 7 3 11 1 17" stroke="#f2e8d0" stroke-width="3" fill="none" stroke-linecap="round"/>' +
      '<path d="M45 40v-7" stroke="#1a0a06" stroke-width="1.500"/><g class="flame"><path d="M45 6C40 16 37 21 37 27a8 8 0 0 0 16 0C53 21 50 16 45 6z" fill="#ffc760"/><path d="M45 18c-2 5-3.500 7-3.500 10a3.500 3.500 0 0 0 7 0c0-3-1.500-5-3.500-10z" fill="#fff4d0"/></g></svg>' +
      '<svg class="ropecoil" viewBox="0 0 160 80" aria-hidden="true"><g fill="none" stroke="#b08a58" stroke-width="8"><ellipse cx="78" cy="42" rx="68" ry="29"/><ellipse cx="78" cy="42" rx="49" ry="20"/><ellipse cx="78" cy="42" rx="30" ry="11"/><path d="M142 52q14 10 10 24"/></g><g fill="none" stroke="#5e4424" stroke-width="8" stroke-dasharray="1.500 6"><ellipse cx="78" cy="42" rx="68" ry="29"/><ellipse cx="78" cy="42" rx="49" ry="20"/><ellipse cx="78" cy="42" rx="30" ry="11"/></g></svg>' +
      '<svg class="dividers" viewBox="0 0 90 110" aria-hidden="true"><path d="M45 14L16 104M45 14l29 90" stroke="#b8862b" stroke-width="5" stroke-linecap="round"/><path d="M19 95l-4 12M71 95l4 12" stroke="#d8d4c8" stroke-width="3"/><path d="M31 57q14 8 28 0" fill="none" stroke="#8a6420" stroke-width="3"/><circle cx="45" cy="13" r="8" fill="#d9a441" stroke="#6b4a10" stroke-width="2"/></svg>' +
      '<svg class="tankard" viewBox="0 0 80 80" aria-hidden="true"><path d="M14 18l3 50q19 9 38 0l3-50z" fill="#6b4226" stroke="#2a1608" stroke-width="2.500"/><path d="M15 34q21 8 42 0M17 56q19 8 38 0" fill="none" stroke="#b8862b" stroke-width="4"/><path d="M57 28q20 0 18 16t-20 14" fill="none" stroke="#2a1608" stroke-width="5"/><ellipse cx="36" cy="18" rx="22" ry="7" fill="#f2e8d0"/><path d="M16 18q-3 14 3 18q5-3 3-15" fill="#f2e8d0"/></svg>' +
      '<svg class="coins" viewBox="0 0 90 50" aria-hidden="true"><g fill="#d9a441" stroke="#6b4a10" stroke-width="1.500"><ellipse cx="26" cy="32" rx="15" ry="7"/><ellipse cx="26" cy="27" rx="15" ry="7"/><ellipse cx="26" cy="22" rx="15" ry="7"/><ellipse cx="54" cy="38" rx="15" ry="7"/><ellipse cx="72" cy="26" rx="13" ry="6"/></g><path d="M22 21h8M50 37h8M69 25h7" stroke="#8a6420" stroke-width="1.500"/></svg>';
  }

  // The sailing card: what the town screen's top line says, the cost from
  // here, and the weather outlook (weather, PR 3).
  function destCard(d) {
    var html = "<h3>" + esc(d.label) + stashChest(d.id) + "</h3>";
    if (!d.live) return html + '<p class="small">' + esc(PC.data.world.lines.uncharted) + "</p>";
    var n = PC.data.nodes[d.id], h = n.kind === "ocean" ? null : holder(n);
    html += h ? '<p class="small" style="color:' + INK[h.ink] + '">' + h.line + "</p>" : '<p class="small" style="color:' + INK.sea + '">Open water · hunting grounds · no port fee, no merchant, no crew</p>';
    if (PC.weather && PC.weather.outlookLine) html += '<p class="small">' + PC.weather.outlookLine(state, d.zone) + "</p>";
    if (d.here) return html + '<p class="small">You are here.</p>';
    html += '<p class="small">' + plural(d.cost, "action") + " from here · about " + plural(Math.ceil(PC.world.headsAtSea(state) / 5 * d.cost), "lot") + " of provisions" + (PC.state.seasonName(state) === "Winter" ? " (more in Winter)" : "") + "</p>";
    return html + '<div class="actions"><button class="primary" data-act="sail" data-node="' + esc(d.id) + '"' + (d.ok ? ' data-cost-ap="' + d.cost + '"' : " disabled") + ">Sail here" + (UI.devFreeSail ? " (free)" : "") + "</button>" +
      (d.ok ? "" : '<span class="lock">' + esc(d.why) + "</span>") + "</div>";
  }

  // After the redraw: a phone's chart goes back to where it was scrolled, or
  // to the captain's own port when it opens.
  UI.mapMounted = function () {
    var w = UI.root.querySelector(".mapwrap"), at = UI.root.querySelector(".spot.here");
    if (!w) return;
    w.scrollLeft = scrollX != null ? scrollX : at ? at.offsetLeft + at.offsetWidth / 2 - w.clientWidth / 2 : 0;
    scrollX = w.scrollLeft;
    w.addEventListener("scroll", function () { scrollX = w.scrollLeft; }, { passive: true });
  };

  // ---- What the buttons do ----

  UI.handle({
    // ---- Milestone 7: the chart, voyages, the season loop ----
    "openmap": function () { mapSel = null; scrollX = null; UI.menu = null; state.current = { screen: "map" }; },
    "closemap": function () { mapSel = null; state.current = { screen: "node" }; },
    "mapsel": function (el) { mapSel = mapSel === el.dataset.node ? null : el.dataset.node; },
    "sail": function (el) {
      var to = el.dataset.node;
      if (UI.leaveAsks(el)) return;
      mapSel = null;
      PC.world.sail(state, to, { free: UI.devFreeSail });
      if (state.current.screen === "map") state.current = { screen: "node" };
    },
    "hsailon": function (el) { PC.hunt.sailOn(state, state.minigame, el.dataset.dest); PC.minigames.leave(state); },
  });

  // For the files after this one.
  Object.assign(UI, { mapPanel: mapPanel });
})();
