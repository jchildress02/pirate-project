/* Pirate Chronicle — drawing the screen: the minigames' pictures.
 *
 * The table, the drinking match and the wreck you play in (Art Overhaul Build
 * Plan, PR 10), drawn from what the game says right now: the dice under his
 * cup, how he's holding his drink, what's left in the hold.
 *
 *   UI.gameBack(kind, v)   what fills the page behind the game
 *   UI.diceTable(v)        Liar's Dice: the round table, cup and dice
 *   UI.drinkTable(v, sel)  the drinking match: him, his hands, your tankard, the rum
 *   UI.wreckScene(v, sel)  the dive: the wreck and its two or three places to work
 *   UI.wreckThumb(type)    a small wreck, for the Graveyard's list
 *
 * Each scene is an SVG with real buttons laid over it by percentages, so it
 * scales as one piece. Colors here are the picture's own.
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});
  var UI = PC.ui, K = UI.kit;
  var esc = UI.esc, plural = UI.plural;
  var rect = K.rect, path = K.path, g = K.g, at = K.at, scatter = K.scatter;
  var SPOTS = ["", "ones", "twos", "threes", "fours", "fives", "sixes"];

  function clock() { return "--t:-" + (performance.now() / 1000).toFixed(2) + "s"; }
  function svg(w, h, inner) { return '<svg viewBox="0 0 ' + w + " " + h + '" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' + K.LIGHTS + inner + "</svg>"; }
  function candle(x, y, s) { return at(x, y, s || 1, '<circle cx="0" cy="-60" r="230" fill="url(#scWarm)" class="glow"/>' + path("M-26 0Q0 12 26 0L20 -8H-20Z", "#b8862b") + path("M-11 -4V-46Q0 -52 11 -46V-4Z", "#e6d8b8") + path("M8 -44Q16 -34 11 -20", "none", ' stroke="#f4ead2" stroke-width="4" stroke-linecap="round"') + '<g class="flames">' + path("M-6 -48C-10 -62 -1 -68 0 -82C8 -70 9 -60 6 -48Z", "#ff9a3a") + path("M-3 -48C-5 -56 0 -60 0 -68C4 -60 5 -54 3 -48Z", "#fff0b8") + "</g>"); }

  // ---- Behind the games ----
  function gameBack(kind, v) {
    if (kind === "dive") {
      var low = v && v.breathMax ? 1 - v.breath / v.breathMax : 0;
      return '<div class="backdrop game deep" style="' + clock() + '" aria-hidden="true">' + svg(1440, 900, '<defs><linearGradient id="gmSea" x1="0" y1="0" x2="0" y2="1">' + (v && v.day ? ["#a9e0e4", "#74c2d0", "#4fa6ba", "#3a8ea4"] : ["#1f5a6a", "#0e3240", "#071a24", "#040c12"]).map(function (c, i) { return '<stop offset="' + [0, 0.42, 0.78, 1][i] + '" stop-color="' + c + '"/>'; }).join("") + '</linearGradient></defs>' + rect(0, 0, 1440, 900, "url(#gmSea)") +
        [["M520 0H620L800 900H650Z", 0], ["M860 0H930L1050 900H930Z", -1.7], ["M1140 0H1190L1330 900H1240Z", -3.2]].map(function (r) { return path(r[0], "#cfeee8", ' class="ray" style="--d:' + r[1] + 's"'); }).join("") +
        path("M0 800C240 770 460 790 720 778S1180 790 1440 776V900H0Z", v && v.day ? "#c2b98c" : "#12231f") + path("M0 850C340 832 780 846 1440 832V900H0Z", v && v.day ? "#d8c892" : "#1d2d25")) + '<i class="dark" style="opacity:' + (low * 0.72).toFixed(2) + '"></i></div>';
    }
    return '<div class="backdrop game" style="' + clock() + '" aria-hidden="true">' + svg(1440, 900, rect(0, 0, 1440, 900, "#120a05") + scatter(26, 5, function (a, b, i) { return rect(i * 56, 0, 53, 900, i % 2 ? "#1f1209" : "#25160b") + rect(i * 56 + 8 + a * 30, 0, 2, 900, "#160c06"); }) + '<ellipse cx="560" cy="420" rx="820" ry="560" fill="url(#scWarm)" opacity=".75" class="glow"/>') + "</div>";
  }

  // ---- Liar's Dice ----
  var PIPS = { 1: [[43, 43]], 2: [[24, 24], [62, 62]], 3: [[22, 22], [43, 43], [64, 64]], 4: [[24, 24], [62, 24], [24, 62], [62, 62]], 5: [[22, 22], [64, 22], [43, 43], [22, 64], [64, 64]], 6: [[24, 20], [62, 20], [24, 43], [62, 43], [24, 66], [62, 66]] };
  function die(n, cls, hot, turn) {
    return '<svg class="die ' + (cls || "") + '" viewBox="0 0 86 86" role="img" aria-label="' + n + '"' + (turn ? ' style="rotate:' + turn + 'deg"' : "") + '><rect x="3" y="3" width="80" height="80" rx="15" fill="#f2e8d0" stroke="#8a6a3a" stroke-width="2.500"/><path d="M8 66Q43 84 78 66V70Q76 80 66 80H20Q10 80 8 70Z" fill="#d6c49a" opacity=".75"/>' +
      PIPS[n].map(function (p) { return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="8" fill="' + (hot ? "#a3281b" : "#24150a") + '"/>'; }).join("") + "</svg>";
  }
  // His leather cup, mouth down, seen a little from above.
  function cup(cls) {
    return '<svg class="cup ' + (cls || "") + '" viewBox="0 0 150 140" aria-hidden="true"><ellipse cx="80" cy="122" rx="66" ry="15" fill="#000" opacity=".4"/><path d="M16 112L34 30Q75 12 116 30L134 112Q75 138 16 112Z" fill="#4a2e18" stroke="#1a0e06" stroke-width="3"/><path d="M34 30Q75 12 116 30Q75 48 34 30Z" fill="#5e3d22" stroke="#1a0e06" stroke-width="2.500"/><path d="M19 100Q75 124 131 100L133 110Q75 136 17 110Z" fill="#7a5a36"/><path d="M30 48Q75 66 120 48" fill="none" stroke="#7a5a36" stroke-width="2.500" stroke-dasharray="7 5"/>' +
      '<path d="M62 78C58 74 57 60 75 60S92 74 88 78C88 82 86 84 85 88H65C64 84 62 82 62 78Z" fill="#d9c69c" opacity=".75"/><circle cx="69" cy="74" r="3.600" fill="#3a2412"/><circle cx="81" cy="74" r="3.600" fill="#3a2412"/></svg>';
  }
  var TURN = [-6, 4, -2, 7, -4, 3];
  function diceTable(v) {
    var r = v.round, bidF = r && r.bid ? r.bid.f : 0;
    var top = svg(760, 640, '<defs><radialGradient id="gmTop" cx=".5" cy=".42"><stop offset="0" stop-color="#9a6436"/><stop offset=".55" stop-color="#6b4226"/><stop offset=".86" stop-color="#42281a"/><stop offset="1" stop-color="#24150c"/></radialGradient></defs><ellipse cx="380" cy="348" rx="372" ry="284" fill="#000" opacity=".5"/><ellipse cx="380" cy="326" rx="368" ry="282" fill="#1a0e06"/><ellipse cx="380" cy="318" rx="362" ry="276" fill="url(#gmTop)"/>' +
      g([-210, -150, -92, -34, 24, 84, 146, 206].map(function (d, i) { var w = Math.sqrt(1 - Math.pow(d / 276, 2)) * 356; return '<path d="M' + (380 - w).toFixed(0) + " " + (318 + d) + "Q380 " + (318 + d + (i % 2 ? 8 : -7)) + " " + (380 + w).toFixed(0) + " " + (318 + d) + '"/>'; }).join(""), 'fill="none" stroke="#3a2110" stroke-width="2.500" opacity=".55"') + '<ellipse cx="380" cy="318" rx="346" ry="261" fill="none" stroke="#c08a4c" stroke-width="2" opacity=".35"/>' +
      '<ellipse cx="596" cy="196" rx="32" ry="12" fill="none" stroke="#3a2110" stroke-width="4" opacity=".5"/>' + candle(146, 236, 0.95) +
      // The stake: both players' coins.
      (r ? g(scatter(Math.min(18, 5 + Math.round(r.stake / 5)), 23, function (a, b, i) { return '<ellipse cx="' + (590 + a * 74).toFixed(0) + '" cy="' + (322 - (i % 5) * 7 + b * 26).toFixed(0) + '" rx="15" ry="7" fill="' + (i % 2 ? "#d9a441" : "#f0c46a") + '" stroke="#7a5414" stroke-width="2"/>'; })) : ""));
    var html = '<div class="gamescene dicescene" style="' + clock() + '">' + top;
    if (!r) return html + '<div class="dcrow his">' + cup() + '</div><div class="dcrow mine">' + [5, 2, 6].map(function (n, i) { return die(n, "big", false, TURN[i] * 3); }).join("") + "</div></div>";
    var known = r.his.filter(Boolean), hidden = r.his.length - known.length;
    html += '<p class="dclab top">' + esc(v.opponent) + " · " + plural(r.his.length, "die", "dice") + (hidden ? " under his cup" : "") + "</p>" +
      '<div class="dcrow his">' + (hidden ? cup(!r.history.length ? "rattle" : "") : "") + r.his.map(function (d, i) { return d ? die(d, hidden ? "peek" : "big", r.revealed && d === bidF, TURN[(i + 2) % 6]) : ""; }).join("") + "</div>" +
      '<div class="dcbid">' + (r.bid ? "<b>" + r.bid.q + " ×</b>" + die(r.bid.f) + '<span class="srh">' + SPOTS[r.bid.f] + "</span>" : '<span class="open">You open the bidding</span>') + "</div>" +
      '<div class="dcrow mine">' + r.mine.map(function (d, i) { return die(d, "big", d === bidF, TURN[i % 6]); }).join("") + "</div>" +
      '<p class="dclab low">Your dice' + (bidF && r.mine.indexOf(bidF) >= 0 ? " · " + SPOTS[bidF] + " in red" : "") + (r.revealed || r.over ? "" : " · " + r.total + " on the table") + "</p>";
    return html + "</div>";
  }

  // ---- The drinking match ----
  // How he sits: upright, swaying to one side, or all but on the table.
  var POSE = { Steady: { lean: 0, drop: 0, head: 0 }, Wobbling: { lean: 5, drop: 8, head: 11 }, "Done For": { lean: -4, drop: 44, head: -21 } };
  function him(state) {
    var p = POSE[state] || POSE.Steady, y = p.drop, skin = "#8f6644", dark = "#140c07", edge = "#4a301c", out = state === "Done For";
    var head = '<g transform="rotate(' + p.head + ' 500 236) translate(0 ' + y + ')">' + path("M484 226H516V262H484Z", "#6f4d32") + path("M456 178C454 146 474 132 500 132S546 146 544 178C544 214 524 238 500 238S456 214 456 178Z", skin) +
      // Beard, hat, earring; the eyes go with the drink.
      path("M458 188C462 214 472 206 482 208Q500 200 518 208C528 206 538 214 542 188C548 226 528 262 500 264S452 226 458 188Z", "#24150c") + path("M484 214Q500 " + (out ? 226 : 220) + " 516 214Q500 " + (out ? 236 : 224) + " 484 214Z", "#5a1f16") + path("M494 182L488 202Q498 208 506 202Z", "#79543a") +
      (out ? path("M470 182Q479 188 488 182M512 182Q521 188 530 182", "none", ' stroke="#24150c" stroke-width="3.500" stroke-linecap="round"') : '<g fill="#f2e8d0"><ellipse cx="479" cy="180" rx="8" ry="' + (state === "Wobbling" ? 3.6 : 5.6) + '"/><ellipse cx="521" cy="180" rx="8" ry="' + (state === "Wobbling" ? 5 : 5.6) + '"/></g><g fill="#1a0f08"><circle cx="' + (state === "Wobbling" ? 483 : 479) + '" cy="181" r="3.300"/><circle cx="' + (state === "Wobbling" ? 518 : 521) + '" cy="181" r="3.300"/></g>') +
      path("M466 " + (out ? 172 : 168) + "L490 172M510 172L534 " + (out ? 172 : 168), "none", ' stroke="#24150c" stroke-width="5" stroke-linecap="round"') + (state !== "Steady" ? '<g fill="#b04a30" opacity=".42"><circle cx="468" cy="197" r="10"/><circle cx="532" cy="197" r="10"/><circle cx="500" cy="200" r="9"/></g>' : "") +
      path("M416 164C440 142 468 152 500 152S560 142 584 164C566 118 548 92 500 92S434 118 416 164Z", dark, ' stroke="' + edge + '" stroke-width="2.500"') + path("M424 160Q500 132 576 160", "none", ' stroke="#8a6420" stroke-width="3"') + '<circle cx="455" cy="206" r="5" fill="none" stroke="#e0b04e" stroke-width="2.500"/></g>';
    // One line from shoulder to elbow to wrist, the hands lying on the table.
    var arm = function (s) {
      var X = function (n) { return 500 + s * n; };
      return path("M" + X(78) + " " + (272 + y) + "C" + X(136) + " " + (286 + y) + " " + X(158) + " " + (346 + y * 0.6) + " " + X(150) + " 388C" + X(144) + " 416 " + X(112) + " 426 " + X(76) + " 426L" + X(70) + " 396C" + X(96) + " 392 " + X(104) + " 384 " + X(102) + " 366C" + X(100) + " 344 " + X(86) + " 326 " + X(58) + " " + (318 + y * 0.6) + "Z", "#23170f", ' stroke="' + edge + '" stroke-width="2.500"') +
        path("M" + X(80) + " 393L" + X(72) + " 393L" + X(66) + " 429L" + X(82) + " 429Z", "#cdbb92") + path("M" + X(72) + " 397C" + X(52) + " 392 " + X(34) + " 398 " + X(24) + " 408C" + X(20) + " 414 " + X(24) + " 420 " + X(32) + " 420C" + X(44) + " 428 " + X(60) + " 430 " + X(70) + " 426Z", skin, ' stroke="#4a301e" stroke-width="2"') +
        path("M" + X(26) + " 412L" + X(46) + " 409M" + X(30) + " 419L" + X(49) + " 416M" + X(40) + " 425L" + X(55) + " 422", "none", ' stroke="#4a301e" stroke-width="2" stroke-linecap="round"');
    };
    var body = '<g transform="rotate(' + p.lean + ' 500 420)">' + path("M412 430C404 " + (340 + y) + " 416 " + (276 + y) + " 462 " + (258 + y) + "Q500 " + (248 + y) + " 538 " + (258 + y) + "C584 " + (276 + y) + " 596 " + (340 + y) + " 588 430Z", "#1b110a", ' stroke="' + edge + '" stroke-width="2.500"') + path("M476 " + (258 + y) + "L500 " + (338 + y * 0.5) + "L524 " + (258 + y) + "Q500 " + (272 + y) + " 476 " + (258 + y) + "Z", "#d9c69c") + path("M470 " + (256 + y) + "Q500 " + (278 + y) + " 530 " + (256 + y) + "L526 " + (246 + y) + "H474Z", "#8a2a1f") + head + "</g>";
    return { body: body, arms: arm(-1) + arm(1) };
  }
  function tankard(empty) {
    return path("M-46 -140H46L40 0H-40Z", "#7a5a36", ' stroke="#2a1608" stroke-width="3"') + path("M-24 -138L-21 -2M0 -138V-2M24 -138L21 -2", "none", ' stroke="#3a2412" stroke-width="2"') + path("M-45 -116H45V-107H-44ZM-41 -28H41L40 -19H-40Z", "#b8862b") + path("M44 -112C88 -112 88 -38 41 -38", "none", ' stroke="#2a1608" stroke-width="11"') + path("M44 -112C86 -112 86 -38 41 -38", "none", ' stroke="#5a3e22" stroke-width="5"') +
      (empty ? '<ellipse cx="0" cy="-140" rx="46" ry="11" fill="#1a0e06"/>' : '<ellipse cx="0" cy="-140" rx="47" ry="12" fill="#f2e8d0"/>' + path("M-44 -140C-40 -158 -20 -154 -8 -150C6 -164 30 -158 44 -140C48 -122 34 -124 32 -134H-30C-34 -120 -46 -124 -44 -140Z", "#f2e8d0"));
  }
  function rum() {
    return rect(-11, -224, 22, 22, "#5a3a20") + path("M-13 -204H13L15 -152C44 -138 46 -118 46 -102V-10C46 -2 -46 -2 -46 -10V-102C-46 -118 -44 -138 -15 -152Z", "#2f4a24", ' stroke="#142008" stroke-width="3"') + path("M-43 -66Q0 -74 43 -64V-11C43 -5 -43 -5 -43 -11Z", "#8a4a1c", ' opacity=".7"') + path("M-34 -110Q-37 -60 -34 -24", "none", ' stroke="#a9c58e" stroke-width="4" opacity=".5" stroke-linecap="round"') + rect(-36, -98, 72, 56, "#e6d8b8") + path("M-14 -78C-14 -92 14 -92 14 -78C14 -70 10 -69 9 -64H-9C-10 -69 -14 -70 -14 -78ZM-16 -58L16 -48M16 -58L-16 -48", "#24150a", ' stroke="#24150a" stroke-width="3"');
  }
  function drinkTable(v, sel) {
    var by = {}; (v.options || []).forEach(function (o) { by[o.op] = o; });
    var lost = v.witsMax ? (v.witsMax - v.wits) / v.witsMax : 0, sway = lost >= 0.8 ? 3 : lost >= 0.5 ? 2 : lost > 0.15 ? 1 : 0;
    var empties = Math.min(6, Math.max(0, v.round - 1));
    // The table goes in front of his body but under his hands, so it's drawn between them.
    var table = path("M0 392Q500 372 1000 392V660H0Z", "#6b4226") + path("M0 392Q500 372 1000 392V404Q500 384 0 404Z", "#8f5f38") + [446, 506, 572, 632].map(function (y, i) { return path("M0 " + y + "Q500 " + (y - 14) + " 1000 " + y, "none", ' stroke="#3f2614" stroke-width="' + (2.5 + i * 0.6) + '"'); }).join("") + '<ellipse cx="500" cy="520" rx="420" ry="150" fill="url(#scWarm)" class="glow"/>' +
      '<g fill="none" stroke="#3f2614" stroke-width="4" opacity=".6"><ellipse cx="360" cy="590" rx="44" ry="14"/><ellipse cx="690" cy="470" rx="34" ry="10"/></g>';
    var pic = him(v.state);
    var art = svg(1000, 660, scatter(20, 9, function (a, b, i) { return rect(i * 52, 0, 49, 440, i % 2 ? "#2a190d" : "#322012"); }) + rect(0, 0, 1000, 26, "#150b05") + '<circle cx="500" cy="300" r="430" fill="url(#scWarm)" class="glow"/>' +
      g(at(180, 170, 1.1, K.lantern()), 'class="swing" style="transform-origin:180px 90px"') + g(at(840, 150, 0.9, K.lantern()), 'class="swing slow" style="transform-origin:840px 80px"') +
      path("M20 420C16 350 40 312 76 304C62 290 64 258 86 256S112 288 98 304C132 312 148 356 146 420ZM856 420C850 352 868 318 902 308C888 294 890 262 912 260S938 292 924 308C958 318 976 356 974 420Z", "#120a05") +
      pic.body + table + pic.arms + candle(500, 520, 0.8) +
      // What's been drunk so far.
      [0, 1, 2, 3, 4, 5].slice(0, empties).map(function (i) { return at(64 + (i % 3) * 58, 500 - Math.floor(i / 3) * 66, 0.46, tankard(true)); }).join(""));
    var spot = function (act, on, cls, label, sub, inner) {
      return '<button class="ghot ' + cls + (on ? "" : " off") + (sel === act ? " lit" : "") + '" data-act="drinkspot" data-spot="' + act + '"' + (on ? "" : " disabled") + ">" + inner + '<span class="gl"><b>' + label + '</b> <span class="gsub">' + sub + "</span></span></button>";
    };
    var taunts = ["mock", "lean", "throw"].some(function (k) { return by[k]; });
    return '<div class="gamescene drinkscene sway' + sway + '" style="' + clock() + '"><div class="swayer">' + art + (v.over || v.offerOneMore ? "" :
      spot("hands", taunts, "g-hands", "His Hands", "taunt him", "") + spot("drink", !!by.drink, "g-tank", "The Tankard", "drink", '<svg viewBox="-60 -170 160 180" aria-hidden="true">' + tankard(false) + "</svg>") + spot("strong", !!by.strong, "g-rum", "The Rum", "the strong stuff", '<svg viewBox="-60 -230 120 236" aria-hidden="true">' + rum() + "</svg>")) + "</div></div>";
  }

  // ---- The wreck ----
  // Bow to the left, stern to the right, lying a little over. Each ship opens
  // the same two or three places: the hole in her hull, the hold, the cabin.
  var SHIP = { sloop: { k: 0.8, masts: [500], cabin: false }, brig: { k: 1, masts: [420, 640], cabin: true }, frigate: { k: 1.08, masts: [340, 520, 690], cabin: true, ports: true } };
  function hull(type, left) {
    var s = SHIP[type] || SHIP.brig, has = function (z) { return !left || left[z] == null || left[z] > 0; };
    var stern = s.cabin ? "L812 250L902 226L926 268L912 420C896 500 850 540 780 548" : "L850 306L868 330C862 440 830 520 780 548";
    var out = s.masts.map(function (x, i) { var h = [150, 210, 120][i % 3]; return '<g transform="rotate(' + [-16, 9, 24][i % 3] + " " + x + ' 330)">' + rect(x - 7, 330 - h, 14, h, "#241c12") + path("M" + (x - 7) + " " + (330 - h) + "L" + (x - 2) + " " + (318 - h) + "L" + (x + 2) + " " + (332 - h) + "L" + (x + 7) + " " + (322 - h) + "V" + (340 - h) + "H" + (x - 7) + "Z", "#241c12") + (i === 1 || s.masts.length === 1 ? rect(x - 70, 330 - h * 0.62, 132, 8, "#241c12", ' transform="rotate(-9 ' + x + " " + (330 - h * 0.62) + ')"') + path("M" + (x - 52) + " " + (344 - h * 0.62) + "Q" + (x - 20) + " " + (400 - h * 0.62) + " " + (x - 34) + " " + (430 - h * 0.62) + "L" + (x + 14) + " " + (398 - h * 0.62) + "L" + (x + 34) + " " + (338 - h * 0.62) + "Z", "#4a5a54", ' opacity=".55" class="sway"') : "") + "</g>"; }).join("");
    out += path("M96 300C150 322 210 330 300 332L" + (s.cabin ? "690 330" : "740 326") + stern + "C560 566 360 566 270 548C180 520 120 420 96 300Z", "#2c2418", ' stroke="#0a0804" stroke-width="5"') + path("M96 300L10 252L16 244L108 288Z", "#2c2418", ' stroke="#0a0804" stroke-width="4"') +
      path("M118 356C260 384 620 388 " + (s.cabin ? 908 : 856) + " 356M138 410C270 440 620 446 " + (s.cabin ? 906 : 846) + " 412M176 468C300 498 620 502 " + (s.cabin ? 884 : 826) + " 470", "none", ' stroke="#4a3d28" stroke-width="4"') + (s.ports ? [180, 236, 652, 706, 760].map(function (x) { return rect(x, 346, 26, 22, "#05080a", ' stroke="#5a4a30" stroke-width="3"'); }).join("") : "");
    // The hole in her side, ribs showing.
    out += path("M196 400L232 382L268 396L312 378L338 412L326 456L342 492L296 512L252 498L214 508L196 470L206 436Z", "#04090c", ' stroke="#0a0804" stroke-width="4"') + path("M232 384V502M268 392V504M304 380V508", "none", ' stroke="#4a3d28" stroke-width="7"') + (has("hull") ? at(272, 500, 0.62, K.barrel("#4a3420", "#7a5a2a")) + at(318, 498, 0.5, K.crate("#5a4024", "#3a2814")) : "");
    // The hold, cut open: barrels, crates, and something bright while any's left.
    out += path("M420 392Q520 376 618 392L632 512Q520 534 408 512Z", "#05090c", ' stroke="#0a0804" stroke-width="4"') + path("M414 452Q520 440 626 452", "none", ' stroke="#3a2e1c" stroke-width="7"') + (has("hold") ? '<ellipse cx="520" cy="500" rx="120" ry="52" fill="url(#scWarm)" opacity=".7"/>' + at(458, 516, 0.8, K.barrel("#5a3e24", "#8a6a30")) + at(586, 514, 0.85, K.crate("#6b4c2a", "#40290f")) + at(524, 518, 0.72, path("M-60 0V-40H60V0Z", "#5a3418") + path("M-60 -40C-60 -74 -30 -80 0 -80S60 -74 60 -40Z", "#6b4020") + path("M-60 -44H60V-36H-60Z", "#d9a441") + rect(-9, -50, 18, 20, "#f4d27a")) + glint(500, 470, 4, 11) : "");
    if (s.cabin) out += path("M724 286L888 256L900 392Q812 412 724 398Z", "#070b10", ' stroke="#0a0804" stroke-width="4"') + (has("cabin") ? '<ellipse cx="812" cy="344" rx="96" ry="62" fill="url(#scWarm)" opacity=".55"/>' : "") + [738, 780, 822, 862].map(function (x, i) { var y = 296 - i * 7; return rect(x, y, 26, 44, has("cabin") ? "#4f5a3c" : "#101a1e", ' stroke="#6a5630" stroke-width="4"') + path("M" + (x + 13) + " " + y + "v44M" + x + " " + (y + 22) + "h26", "none", ' stroke="#6a5630" stroke-width="2.500"'); }).join("") + (has("cabin") ? path("M752 392V372H800V390ZM824 390L834 366H846L858 388Z", "#7a5a30") + glint(800, 372, 3, 31) : "") + path("M716 280L900 246L904 258L720 294Z", "#8a6a34") + path("M894 268Q936 280 926 330Q922 350 906 352", "none", ' stroke="#5a4a30" stroke-width="7"');
    // Weed and barnacles.
    return '<g transform="translate(500 420) scale(' + s.k + ") rotate(" + (type === "sloop" ? -11 : -6) + ') translate(-500 -420)">' + out + scatter(26, 19, function (a, b) { return '<circle cx="' + (150 + a * 680).toFixed(0) + '" cy="' + (520 + b * 26).toFixed(0) + '" r="' + (3 + b * 3).toFixed(1) + '" fill="#6f7f70" opacity=".6"/>'; }) + "</g>";
  }
  function glint(x, y, n, seed) { return scatter(n, seed, function (a, b, i) { return '<path class="glint" style="--d:-' + (i * 1.3).toFixed(1) + 's" d="M0 -9L2 -2L9 0L2 2L0 9L-2 2L-9 0L-2 -2Z" fill="#fff0b0" transform="translate(' + (x + a * 60).toFixed(0) + " " + (y + b * 30).toFixed(0) + ')"/>'; }); }
  function kelp(x, y, h, c, d) { return '<g class="sway" style="--d:-' + d + 's">' + path("M" + x + " " + y + "C" + (x - 16) + " " + (y - h * 0.4) + " " + (x + 20) + " " + (y - h * 0.6) + " " + x + " " + (y - h) + "C" + (x + 34) + " " + (y - h * 0.62) + " " + (x + 8) + " " + (y - h * 0.36) + " " + (x + 22) + " " + y + "Z", c) + "</g>"; }
  function coral(x, y, s, c) { return at(x, y, s, '<path d="M0 0C-4 -26 -22 -30 -20 -54M0 0C2 -30 -2 -44 6 -66M0 0C8 -22 26 -26 26 -48M-14 -30Q-34 -34 -34 -48M16 -24Q38 -22 42 -36" fill="none" stroke="' + c + '" stroke-width="8" stroke-linecap="round"/>'); }
  function fish(x, y, s, c, flip) { return at(x, y, s, '<path d="M-16 0Q0 -11 16 0L26 -8V8L16 0Q0 11 -16 0Z" fill="' + c + '"/>', flip); }
  // You, by the light coming down, near whatever you're working on.
  function diver(x, y) {
    return '<g class="ride">' + at(x, y, 0.92, path("M-10 -6C-34 -22 -58 -26 -84 -22L-86 -14C-62 -14 -40 -8 -16 8ZM-8 6C-30 6 -52 14 -74 28L-68 34C-48 24 -28 18 -6 16Z", "#4a3a2a") + path("M-14 -12C10 -20 34 -16 50 -6L46 12C28 18 4 20 -14 14Z", "#d9c9a4") + path("M44 -8C62 -4 76 8 92 24L86 30C70 18 58 12 42 8Z", "#a97c58") + path("M40 6C50 20 62 30 78 40L72 46C54 38 42 28 30 12Z", "#a97c58") + '<circle cx="62" cy="-13" r="11" fill="#a97c58"/>' + path("M52 -20C54 -30 70 -30 74 -18C66 -22 58 -20 50 -12C44 -14 38 -20 30 -22C40 -26 48 -24 52 -20Z", "#8a2a1f")) + "</g>" + bubbles(x + 60, y - 24, 5, 0);
  }
  function bubbles(x, y, n, d) { var o = ""; for (var i = 0; i < n; i++) o += '<circle class="bub" style="--d:-' + (d + i * 1.15).toFixed(2) + 's" cx="' + (x + (i * 7) % 18) + '" cy="' + y + '" r="' + (3 + (i % 3) * 1.6).toFixed(1) + '"/>'; return o; }
  // Where each place's button sits on the picture, in percent.
  var ZONES = { sloop: { hull: "left:18%;top:58%;width:24%;height:27%", hold: "left:42.500%;top:54%;width:23%;height:27%" }, brig: { hull: "left:17%;top:60%;width:21%;height:28%", hold: "left:41%;top:56%;width:23%;height:29%", cabin: "left:70%;top:30%;width:22%;height:32%" }, frigate: { hull: "left:14%;top:61%;width:22%;height:30%", hold: "left:40%;top:57%;width:25%;height:31%", cabin: "left:71%;top:29%;width:24%;height:33%" } };
  var AT = { hull: [150, 330], hold: [380, 300], cabin: [660, 170] };
  function wreckArt(type, left, who) {
    return svg(1000, 640, coral(90, 606, 1.1, "#c86a70") + coral(930, 596, 1.3, "#b85a78") + kelp(56, 640, 210, "#24432c", 1) + kelp(86, 640, 150, "#2f5336", 2.6) + '<ellipse cx="500" cy="590" rx="430" ry="38" fill="#030a0e" opacity=".55"/>' + hull(type, left) + path("M-20 640C60 612 150 592 330 594S640 584 780 592S940 612 1020 640V660H-20Z", "#1c352b") + path("M120 640C240 616 420 622 560 614S820 620 900 640Z", "#274437") + kelp(906, 640, 240, "#24432c", 3.4) + kelp(948, 640, 170, "#2f5336", 0.6) + kelp(470, 640, 80, "#2f5336", 4) + coral(690, 620, 0.7, "#c86a70") + path("M214 622a18 14 0 0 1 36 0q-18 7 -36 0ZM232 608v14M222 611l5 12M242 611l-5 12", "#d9b89a", ' stroke="#8a6a50" stroke-width="2"') +
      '<g class="cloud">' + fish(210, 130, 1, "#7fb0b4") + fish(250, 150, 0.8, "#6a9ca2") + fish(184, 158, 0.75, "#6a9ca2") + fish(280, 122, 0.7, "#7fb0b4") + fish(780, 96, 0.8, "#6a9ca2", 1) + "</g>" + bubbles(300, 480, 4, 0.4) + bubbles(560, 470, 4, 2.2) + (who ? diver(who[0], who[1]) : ""));
  }
  function wreckScene(v, sel) {
    var type = ZONES[v.wreckType] ? v.wreckType : "brig", left = {};
    v.zones.forEach(function (z) { left[z.id] = z.left; });
    return '<div class="gamescene wreckscene" style="' + clock() + '">' + wreckArt(type, left, v.over ? null : AT[sel] || [400, 90]) + (v.over ? "" : v.zones.map(function (z) {
      return '<button class="ghot zone' + (z.left <= 0 ? " off" : "") + (sel === z.id ? " lit" : "") + '" style="' + (ZONES[type][z.id] || "left:10%;top:10%;width:25%;height:30%") + '" data-act="divezone" data-zone="' + z.id + '"' + (z.left <= 0 ? " disabled" : "") + '><span class="gl"><b>' + esc(z.name) + "</b> " + (z.left > 0 ? z.left + " left" : "picked clean") + (z.scouted ? '<span class="gsub"><br>next: ' + esc(z.scouted) + "</span>" : "") + "</span></button>";
    }).join("")) + "</div>";
  }
  function wreckThumb(type) { return '<div class="gamescene wthumb" style="' + clock() + '">' + wreckArt(SHIP[type] ? type : "brig", null, null) + "</div>"; }

  Object.assign(UI, { gameBack: gameBack, diceTable: diceTable, drinkTable: drinkTable, wreckScene: wreckScene, wreckThumb: wreckThumb, gameDie: die });
})();
