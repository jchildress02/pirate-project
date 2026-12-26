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

  // ---- The chart (§41.4, §38.8; Milestone 7) -----------------------------------
  // A PLACEHOLDER map drawn in code from the author's layout guide: north to
  // the left, the coast running left to right. The hotspots are data
  // (content/world.js), laid over the picture by fraction, so the author's
  // art drops in by swapping the picture (PC.data.world.mapArt).
  var mapSel = null;
  var MAP_SVG = null;
  function mapSvg() {
    if (MAP_SVG) return MAP_SVG;
    var land = "#e6d3a3", ink = "#4a3418", sea = "#c9d6cf", sound = "#dbe2d7";
    var coast = "M0,598 L40,575 L75,552 L112,543 L138,512 L152,500 L176,507 L210,527 L236,541 L248,560 L262,585 L276,612 L283,642 L296,664 L318,674 L330,652 L342,612 L362,590 L382,580 L412,586 L440,606 L470,598 L494,590 L522,604 L556,612 L598,588 L636,576 L662,592 L702,600 L740,617 L782,632 L830,656 L878,664 L906,636 L922,666 L962,690 L1010,712 L1050,716 L1085,742 L1092,760 L1128,742 L1166,756 L1196,780 L1238,782 L1290,800 L1310,826 L1336,852 L1372,838 L1418,832 L1448,834 L1500,846 L1544,849 L1566,840 L1604,842 L1662,826 L1702,812 L1800,795 L1800,1200 L0,1200 Z";
    var chesapeake = "M0,350 L36,368 L70,392 L100,420 L124,442 L134,474 L94,472 L40,466 L0,462 Z";
    var soundPoly = "M0,462 L192,482 L300,430 L405,388 L460,420 L532,452 L652,560 L636,576 L598,588 L556,612 L522,604 L494,590 L470,598 L440,606 L412,586 L382,580 L362,590 L342,612 L330,652 L318,674 L296,664 L283,642 L276,612 L262,585 L248,560 L236,541 L210,527 L176,507 L152,500 L138,512 L112,543 L75,552 L40,575 L0,598 Z";
    var banks = '<path d="M195,486 L300,431 L398,390 Q420,384 436,396 L458,418" fill="none" stroke="' + ink + '" stroke-width="15" stroke-linecap="round"/>' +
      '<path d="M195,486 L300,431 L398,390 Q420,384 436,396 L458,418" fill="none" stroke="' + land + '" stroke-width="11" stroke-linecap="round"/>' +
      '<path d="M468,428 L528,452" fill="none" stroke="' + ink + '" stroke-width="15" stroke-linecap="round"/><path d="M468,428 L528,452" fill="none" stroke="' + land + '" stroke-width="11" stroke-linecap="round"/>' +
      '<path d="M546,462 L654,560" fill="none" stroke="' + ink + '" stroke-width="15" stroke-linecap="round"/><path d="M546,462 L654,560" fill="none" stroke="' + land + '" stroke-width="11" stroke-linecap="round"/>';
    var isle = function (cx, cy, rx, ry, rot) { return '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry + '" transform="rotate(' + rot + " " + cx + " " + cy + ')" fill="' + land + '" stroke="' + ink + '" stroke-width="2"/>'; };
    var isles = isle(1525, 158, 80, 12, 12) + isle(1676, 178, 66, 9, -14) + isle(1432, 310, 12, 64, 2) + isle(1700, 432, 26, 40, 6) + isle(1745, 308, 8, 36, -32) +
      isle(1611, 342, 16, 6, 0) + isle(1475, 204, 7, 5, 0) + isle(1566, 239, 5, 4, 0) + isle(1637, 263, 6, 5, 0) + isle(1731, 270, 6, 5, 0) + isle(1709, 288, 5, 4, 0) + isle(1548, 383, 6, 5, 0) + isle(1741, 360, 6, 5, 0) + isle(1781, 204, 6, 5, 0);
    var river = function (d) { return '<path d="' + d + '" fill="none" stroke="#5f8796" stroke-width="3"/>'; };
    var rivers = river("M836,656 C832,690 806,700 808,730 C802,760 786,780 788,810 C760,830 768,840 756,852") + river("M1088,760 C1060,770 1042,800 1020,806 C1018,830 990,836 958,860 C930,876 918,900 914,930 C900,940 886,950 880,962") +
      river("M1198,782 C1186,800 1164,830 1164,860 C1150,880 1160,900 1152,912") + river("M1222,782 C1222,820 1228,850 1258,862 L1260,900") + river("M1418,836 C1432,850 1430,870 1414,882 C1398,920 1384,960 1380,1000 C1370,1020 1344,1030 1342,1050 C1350,1060 1350,1070 1346,1080");
    var lbl = function (x, y, t, size, style) { return '<text x="' + x + '" y="' + y + '" font-family="IM Fell English, Georgia, serif" font-size="' + (size || 22) + '" fill="' + ink + '"' + (style ? ' font-style="italic"' : "") + ' text-anchor="middle">' + t + "</text>"; };
    MAP_SVG = '<svg class="mapsvg" viewBox="0 0 1800 1200" preserveAspectRatio="xMidYMid meet" role="img" aria-label="A placeholder chart of the Carolina coast">' +
      '<defs><pattern id="mapwave" width="60" height="30" patternUnits="userSpaceOnUse"><path d="M0,15 Q15,5 30,15 T60,15" fill="none" stroke="#9fb4ad" stroke-width="1"/></pattern></defs>' +
      '<rect width="1800" height="1200" fill="' + sea + '"/><rect width="1800" height="1200" fill="url(#mapwave)" opacity=".5"/>' +
      '<path d="' + soundPoly + '" fill="' + sound + '"/>' +
      '<path d="' + chesapeake + '" fill="' + land + '" stroke="' + ink + '" stroke-width="2.5"/>' +
      '<path d="' + coast + '" fill="' + land + '" stroke="' + ink + '" stroke-width="2.5"/>' + banks + isles + rivers +
      '<ellipse cx="207" cy="636" rx="60" ry="36" fill="#a29c70" opacity=".75"/>' +
      '<ellipse cx="450" cy="204" rx="180" ry="96" fill="none" stroke="#7a2416" stroke-width="3" stroke-dasharray="10 8"/>' +
      '<ellipse cx="1530" cy="624" rx="180" ry="96" fill="none" stroke="#7a2416" stroke-width="3" stroke-dasharray="10 8"/>' +
      lbl(62, 505, "Chesapeake Bay", 19, true) + lbl(324, 528, "Pamlico Sound", 19, true) + lbl(423, 350, "Cape Hatteras", 18, true) + lbl(968, 620, "Cape Fear", 18, true) + lbl(207, 703, "Great Dismal Swamp", 17, true) +
      lbl(540, 1040, "The Carolinas", 34, true) + lbl(1650, 1172, "The French gulf shore lies beyond", 17, true) +
      '<g transform="translate(60,60)"><path d="M100,0 L0,0" stroke="' + ink + '" stroke-width="3"/><path d="M0,0 L14,-8 L14,8 Z" fill="' + ink + '"/>' + lbl(48, 44, "NORTH", 22) + "</g>" +
      "</svg>";
    return MAP_SVG;
  }

  // The stash's chest beside its node (S8): a tooltip with the amount, dimmed
  // while soldiers stand between the captain and it (S4).
  function stashChest(id) {
    if (!PC.stash || PC.stash.nodeOf(state) !== id) return "";
    var locked = PC.stash.guarded(state, id);
    return ' <span class="stashchest' + (locked ? " locked" : "") + '" title="' + esc("Your stash: " + gold(PC.stash.gold(state)) + " gold" + (locked ? " (guarded: you're an Enemy here)" : "")) + '">' +
      placeIcon("stash") + "</span>";
  }

  function mapPanel() {
    var here = N().here(state), nd = N().nodeData(here);
    var dests = PC.world.destinations(state);
    var html = '<div class="where">' + esc((nd.kind === "ocean" ? nd.title : nd.name) + " · Set Sail") + '</div><h2 class="title">The Chart</h2>' +
      '<p class="note" style="max-width:680px">Pick where to sail. A voyage costs 1-3 actions by distance and burns provisions on the way. Uncharted places aren\'t on your charts yet.</p>';
    var art = PC.data.world.mapArt;
    html += '<div class="mapwrap mood-paper"><div class="mapbox">' + (art ? '<img class="mapimg" src="' + assetUrl(art) + '" alt="">' : mapSvg());
    dests.forEach(function (d) {
      var cls = "mapnode" + (d.ocean ? " ocean" : "") + (d.live ? " live" : " uncharted") + (d.here ? " here" : "") + (mapSel === d.id ? " sel" : "");
      html += '<button class="' + cls + '" style="left:' + (d.x * 100) + "%;top:" + (d.y * 100) + '%" data-act="mapsel" data-node="' + esc(d.id) + '" title="' + esc(d.live ? d.label : d.label + ": " + PC.data.world.lines.uncharted) + '">' +
        '<span class="dot"></span><span class="lab"' + (d.labelDx || d.labelDy ? ' style="transform:translate(' + d.labelDx + "px," + d.labelDy + 'px)"' : "") + ">" + esc(d.label) + (d.here ? " (here)" : "") + stashChest(d.id) + "</span></button>";
    });
    html += "</div></div>";
    var sel = mapSel && dests.filter(function (d) { return d.id === mapSel; })[0];
    if (sel) html += destCard(sel);
    else html += '<p class="note">Tap a place on the chart.</p>';
    html += '<div class="actions"><button class="secondary" data-act="closemap">‹ Back to ' + esc(nd.kind === "ocean" ? nd.title : nd.name) + "</button></div>";
    return html;
  }

  // The destination card: what the town screen's top line says, the cost
  // from here, and the weather outlook (weather, PR 3).
  function destCard(d) {
    var html = '<div class="svc destcard"><h4>' + esc(d.label) + stashChest(d.id) + "</h4>";
    if (!d.live) return html + '<p class="small">' + esc(PC.data.world.lines.uncharted) + "</p></div>";
    var n = PC.data.nodes[d.id];
    if (n.kind === "ocean") html += '<p class="small" style="color:' + INK.sea + '">Open water · hunting grounds · no port fee, no merchant, no crew</p>';
    else {
      var c = CONTROL[n.control] || [n.control, "none"];
      html += '<p class="small" style="color:' + INK[c[1]] + '">' + flagSvg(c[1]) + esc(c[0]) + (n.freePort ? " · Free Port" : "") + " · " + esc((n.present || {}).prosperityWord || n.tier) + "</p>";
    }
    if (PC.weather && PC.weather.outlookLine) html += '<p class="small">' + PC.weather.outlookLine(state, d.zone) + "</p>";
    if (d.here) return html + '<p class="small">You are here.</p></div>';
    html += '<p class="small">' + plural(d.cost, "action") + " from here · about " + Math.ceil(PC.world.headsAtSea(state) / 5 * d.cost) + " provisions lots" + (PC.state.seasonName(state) === "Winter" ? " (more in Winter)" : "") + "</p>";
    html += '<div class="actions" style="margin-top:6px"><button class="primary" data-act="sail" data-node="' + esc(d.id) + '"' + (d.ok ? ' data-cost-ap="' + d.cost + '"' : " disabled") + ">Sail for " + esc(n.kind === "ocean" ? n.title : n.name) + (UI.devFreeSail ? " (free)" : "") + "</button>" +
      (d.ok ? "" : '<span class="lock">' + esc(d.why) + "</span>") + "</div></div>";
    return html;
  }

  // ---- What the buttons do ----

  UI.handle({
    // ---- Milestone 7: the chart, voyages, the season loop ----
    "openmap": function () { mapSel = null; UI.menu = null; state.current = { screen: "map" }; },
    "closemap": function () { mapSel = null; state.current = { screen: "node" }; },
    "mapsel": function (el) { mapSel = mapSel === el.dataset.node ? null : el.dataset.node; },
    "sail": function (el) {
      var to = el.dataset.node;
      mapSel = null;
      PC.world.sail(state, to, { free: UI.devFreeSail });
      if (state.current.screen === "map") state.current = { screen: "node" };
    },
    "hsailon": function (el) { PC.hunt.sailOn(state, state.minigame, el.dataset.dest); PC.minigames.leave(state); },
  });

  // For the files after this one.
  Object.assign(UI, { mapPanel: mapPanel });
})();
