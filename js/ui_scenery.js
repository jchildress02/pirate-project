/* Pirate Chronicle — drawing the screen: scenery.
 *
 * The picture beside a town's words (Art Overhaul Build Plan, PR 5): drawn in
 * code, moving a little, until the author's painting for that place is in the
 * art list (content/art.js, "node/<name>"), which then takes its spot.
 *
 *   UI.scenery(node, place)   the picture's HTML for where the captain stands
 *
 * Every drawing is 820 × 800, its subject on the right and in the middle
 * third: a desktop fades its left edge into the page, a phone shows the
 * middle band across the top. Colors here are the picture's own.
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});
  var UI = PC.ui;
  var state; UI.follow(function (s) { state = s; });
  var esc = UI.esc, assetUrl = UI.assetUrl;

  // ---- Pieces ----
  function sky(id, stops) {
    return '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1">' + stops.map(function (s) { return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"/>'; }).join("") + '</linearGradient></defs><rect width="820" height="800" fill="url(#' + id + ')"/>';
  }
  function rect(x, y, w, h, f, more) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + f + '"' + (more || "") + "/>"; }
  function path(d, f, more) { return '<path d="' + d + '" fill="' + f + '"' + (more || "") + "/>"; }
  function g(inner, attrs) { return "<g " + (attrs || "") + ">" + inner + "</g>"; }
  function at(x, y, s, inner, flip) { return '<g transform="translate(' + x + " " + y + ") scale(" + (flip ? -s : s) + " " + s + ')">' + inner + "</g>"; }
  // The same scatter every time, from a small counter.
  function scatter(n, seed, f) { var o = "", a = seed; for (var i = 0; i < n; i++) { a = (a * 9301 + 49297) % 233280; var x = a / 233280; a = (a * 9301 + 49297) % 233280; o += f(x, a / 233280, i); } return o; }
  function stars(n, seed, y) { return g(scatter(n, seed, function (a, b, i) { return '<circle class="tw' + (i % 3) + '" cx="' + Math.round(a * 820) + '" cy="' + Math.round(b * y) + '" r="' + (0.8 + (i % 4) * 0.3).toFixed(1) + '"/>'; }), 'fill="#e9ecdf"'); }
  function moon(x, y, r, tint) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r * 5.5 + '" fill="url(#scMoon)"' + (tint ? ' opacity=".9"' : "") + '/><circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + (tint || "#f0f1e4") + '"/><g fill="#000" opacity=".07"><circle cx="' + (x - r * 0.3) + '" cy="' + (y - r * 0.25) + '" r="' + r * 0.22 + '"/><circle cx="' + (x + r * 0.3) + '" cy="' + (y + r * 0.25) + '" r="' + r * 0.3 + '"/><circle cx="' + (x - r * 0.1) + '" cy="' + (y + r * 0.5) + '" r="' + r * 0.14 + '"/></g>'; }
  // Light lying on the water under it.
  function glitter(x, y0, y1, col, spread) {
    var o = "", k = 0;
    for (var y = y0; y < y1; y += 11) { var w = 22 + (y - y0) * spread + (k * 37 % 40); o += '<rect class="sh' + (k % 3) + '" x="' + Math.round(x - w / 2 + (k * 53 % 30) - 15) + '" y="' + y + '" width="' + Math.round(w) + '" height="' + (2 + k % 2) + '" rx="1"/>'; k++; }
    return g(o, 'fill="' + col + '"');
  }
  function swell(y, col, op, cls, amp) {
    var d = "M-60 " + y, a = amp || 7; for (var x = -60; x < 900; x += 60) d += "q15 -" + a + " 30 0t30 0";
    return path(d + "V830H-60Z", col, ' opacity="' + op + '" class="' + (cls || "") + '"');
  }
  function sloop(hull, sail, light) {
    return path("M-46 0C-40 14 -30 20 -24 20H30C40 18 46 6 50 -6Z", hull) + rect(-4, -98, 4, 98, hull) + path("M50 -6L78 -16L76 -12Z", hull) +
      path("M2 -94C26 -70 40 -40 46 -12H2Z", sail) + path("M-6 -84C-20 -60 -34 -34 -38 -8H-6Z", sail, ' opacity=".85"') + (light ? '<circle class="lamp" cx="-34" cy="-4" r="3" fill="#ffcf73"/>' : "");
  }
  function frigate(hull, sail, stripe, flag) {
    var m = function (x, h) { return rect(x - 2, -h, 4, h, hull) + [0.92, 0.62, 0.34].map(function (k, i) { var w = 26 + i * 12, y = -h * k; return path("M" + (x - w) + " " + y + "H" + (x + w) + "Q" + (x + w - 4) + " " + (y + h * 0.13) + " " + (x + w + 2) + " " + (y + h * 0.25) + "H" + (x - w - 2) + "Q" + (x - w + 4) + " " + (y + h * 0.13) + " " + (x - w) + " " + y + "Z", sail); }).join(""); };
    return path("M-118 -22C-112 6 -100 26 -88 30H96C112 22 122 0 128 -24L96 -16H-90Z", hull) + (stripe ? rect(-104, 0, 214, 9, stripe) + scatter(11, 7, function (a, b, i) { return rect(-94 + i * 18, 1, 8, 7, hull); }) : "") + path("M128 -24L176 -50L174 -44Z", hull) + m(-62, 150) + m(6, 178) + m(70, 146) +
      (flag ? path("M8 -178C20 -186 30 -172 46 -180V-160C30 -154 20 -168 8 -160Z", flag, ' class="flagfly"') : "");
  }
  function furled(hull, spar) {
    return path("M-118 -22C-112 6 -100 26 -88 30H96C112 22 122 0 128 -24L96 -16H-90Z", hull) + path("M128 -24L176 -50L174 -44Z", hull) + [-62, 6, 70].map(function (x, i) { var h = [150, 178, 146][i]; return rect(x - 2, -h, 4, h, hull) + [0.9, 0.62, 0.36].map(function (k, n) { var w = 24 + n * 12; return rect(x - w, -h * k, w * 2, 3, spar || hull) + path("M" + (x - w) + " " + (-h * k + 3) + "q" + w + " 9 " + w * 2 + " 0Z", spar || hull); }).join("") + path("M" + x + " " + -h + "L" + (x - 40) + " -20M" + x + " " + -h + "L" + (x + 40) + " -20", "none", ' stroke="' + hull + '" stroke-width="1"'); }).join("");
  }
  function palm(col) {
    var f = function (dx, dy, c) { return "M0 -150Q" + dx * 0.5 + " " + (-150 + dy - 34) + " " + dx + " " + (-150 + dy) + "Q" + dx * 0.55 + " " + (-150 + dy - 12 + c) + " 0 -146Z"; };
    return path("M-6 0C-2 -60 -10 -110 -2 -150H4C0 -104 10 -56 8 0Z", col) + g(path(f(74, 14, 0) + f(-74, 18, 0) + f(58, -26, 2) + f(-60, -20, 2) + f(40, 44, 4) + f(-44, 46, 4) + f(14, -48, 0), col), 'class="sway"');
  }
  function shack(col, roof, win) {
    return path("M-52 0V-56H52V0Z", col) + path("M-64 -52L-8 -96L66 -54L58 -48L-8 -84L-58 -46Z", roof) + path("M-52 -56L-8 -88L52 -56Z", col) + (win ? rect(-34, -40, 18, 20, win, ' class="lamp"') + path("M-25 -40V-20M-34 -30H-16", "none", ' stroke="' + col + '" stroke-width="2"') : "") + rect(10, -38, 22, 38, win ? "#1a0f08" : roof, ' opacity=".8"') + (win ? rect(14, -34, 14, 34, win, ' opacity=".35" class="lamp"') : "");
  }
  // A bonfire that crackles in place (never jumps about).
  function fire() {
    return '<ellipse cx="0" cy="-14" rx="190" ry="110" fill="url(#scWarm)" class="glow"/><path d="M-26 4L24 -6M-22 -6L26 5M-12 7L10 -9" stroke="#2a160a" stroke-width="7" stroke-linecap="round"/>' +
      '<g class="flames"><path d="M-17 0C-26 -22 -10 -34 -13 -56C2 -42 8 -36 9 -50C24 -30 24 -12 15 0Z" fill="#e8641e"/><path d="M-10 0C-15 -14 -5 -24 -6 -38C6 -28 14 -14 9 0Z" fill="#ffab3d"/><path d="M-4 0C-7 -9 0 -14 0 -22C6 -14 7 -6 4 0Z" fill="#fff0b8"/></g>';
  }
  function oats(col) { return '<g class="sway" fill="none" stroke="' + col + '" stroke-width="2.4" stroke-linecap="round"><path d="M0 0Q-4 -30 -16 -52M4 0Q4 -34 2 -62M9 0Q14 -30 26 -50M14 0Q22 -20 40 -32"/></g>'; }
  function barrel(c, band) { return path("M-22 0C-28 -20 -28 -34 -22 -54H22C28 -34 28 -20 22 0Z", c) + path("M-25 -14Q0 -8 25 -14V-20Q0 -14 -25 -20ZM-25 -36Q0 -30 25 -36V-42Q0 -36 -25 -42Z", band) + '<ellipse cx="0" cy="-54" rx="22" ry="6" fill="' + band + '"/>'; }
  function crate(c, d) { return rect(-28, -46, 56, 46, c) + path("M-28 -46H28V-39H-28ZM-28 -7H28V0H-28ZM-28 -46H-21V0H-28ZM21 -46H28V0H21ZM-21 -39L21 -7V-15L-13 -39Z", d); }
  function lantern(on) { return path("M-1.500 -60V-30", "none", ' stroke="#1a0e08" stroke-width="2.500"') + '<circle cx="0" cy="-14" r="110" fill="url(#scWarm)" class="glow"/>' + path("M-10 -26H10L13 0H-13Z", on || "#ffc760", ' class="lamp"') + path("M-14 0H14V5H-14ZM-12 -30H12V-25H-12ZM-10 -26L-13 0M10 -26L13 0M0 -26V0", "#1a0e08", ' stroke="#1a0e08" stroke-width="2"'); }
  function tent(c, shade, light) { return path("M-90 0L-4 -118L88 0Z", c) + path("M-4 -118L88 0H26Z", shade) + path("M-22 0L-4 -82L18 0Z", light || "#1a0f08", light ? ' class="lamp"' : "") + path("M-4 -118V-138", "none", ' stroke="' + shade + '" stroke-width="4"'); }
  function gull(x, y, s) { return at(x, y, s, '<path class="gull" d="M-18 0Q-9 -11 0 0Q9 -11 18 0" fill="none" stroke="#3a2347" stroke-width="3" stroke-linecap="round"/>'); }

  // The soft lights every drawing shares: r = warm, m = moon.
  function light(id, col, a) { return '<radialGradient id="' + id + '"><stop offset="0" stop-color="' + col + '" stop-opacity="' + a + '"/><stop offset=".45" stop-color="' + col + '" stop-opacity="' + a * 0.36 + '"/><stop offset="1" stop-color="' + col + '" stop-opacity="0"/></radialGradient>'; }
  var LIGHTS = "<defs>" + light("scWarm", "#ffa040", 0.62) + light("scMoon", "#cfdde0", 0.5) + light("scSmoke", "#dcbe96", 0.16) + "</defs>";

  // ---- The places ----
  var NIGHT = [[0, "#03060c"], [0.42, "#0b1d2e"], [0.62, "#1c4055"]];
  function beachNight(inner, id) {
    return sky(id, NIGHT) + stars(46, 11, 330) + moon(590, 168, 44) + path("M0 470Q120 440 230 462T470 456T820 468V500H0Z", "#081723") + rect(0, 478, 820, 170, "#0f2b3d") + glitter(590, 486, 606, "#e4e6da", 0.75) + inner;
  }
  // Ocracoke in the light: the first visit's bright day, and the grey day of the
  // battle (Menu Design Rulings 5a-5f). The same beach, its colors from c.
  var BRIGHT = { sky: [[0, "#4fa6d8"], [0.6, "#cfe8ea"]], land: "#6aa67c", sea: "#2c96b6", foam: "#d6eaf0", sand: "#eed9a2", sand2: "#d8b97e", palm: "#2f7a4c", oat: "#6d8a4a", wood: ["#a87440", "#b38a58", "#8a6848"], line: "#6a4424", roof: ["#74482c", "#7a5a38", "#6a4436"], door: "#2a1a12", sail: "#f7efda" };
  var GREY = { sky: [[0, "#2b343b"], [0.35, "#4b5862"], [0.6, "#8a989c"]], land: "#4c625c", sea: "#3a5866", foam: "#aab6bc", sand: "#a69a7e", sand2: "#83775e", palm: "#2e4a3e", oat: "#5a6a4c", wood: ["#7e6c58", "#736657", "#6e6258"], line: "#4a3e32", roof: ["#54483c", "#5c5040", "#4a4038"], door: "#211a16", sail: "#c9cac2" };
  function pirateSloop(c, hull) { return sloop(hull || "#5a3420", c.sail) + path("M0 -100C14 -106 22 -94 38 -99V-79C22 -74 14 -86 0 -80Z", "#15100e", ' class="flagfly"') + '<circle cx="18" cy="-90" r="4.5" fill="#f4ead2"/>'; }
  function hut(c, i, flip) {
    return path("M-52 0V-54L0 -96L52 -54V0Z", c.wood[i]) + path("M-52 -14H52M-52 -28H52M-52 -42H52", "none", ' stroke="' + c.line + '" stroke-width="1.6" opacity=".7"') + path("M-68 -54L0 -100L68 -54L62 -46L0 -88L-62 -46Z", c.roof[i]) + rect(flip ? -36 : 12, -38, 22, 38, c.door) + rect(flip ? 14 : -34, -40, 18, 17, c.door);
  }
  function person(coat, face, belt) { return path("M-13 0V-36L-16 -70Q0 -84 16 -70L13 -36V0H3V-32H-3V0Z", coat) + rect(-14, -40, 28, 5, belt || "#f4ead2") + '<circle cx="0" cy="-88" r="10" fill="' + face + '"/>' + path("M-20 -92H20L10 -106H-10Z", "#2a1d2a"); }
  function coldFire(c) { return '<ellipse cx="0" cy="4" rx="42" ry="9" fill="' + c.line + '" opacity=".4"/>' + path("M-34 -8L34 6M-32 7L32 -8M-12 8L14 -14", "none", ' stroke="' + c.line + '" stroke-width="9" stroke-linecap="round"'); }
  function clouds(list) { return g(list.map(function (e) { return '<ellipse cx="' + e[0] + '" cy="' + e[1] + '" rx="' + e[2] + '" ry="' + e[3] + '"/>'; }).join(""), 'fill="#fff" opacity=".84" class="cloud"'); }
  function shoreDay(c, id) {
    return path("M0 470Q120 446 230 462T470 458T820 466V500H0Z", c.land) + rect(0, 474, 820, 170, c.sea) + (c === BRIGHT ? glitter(560, 482, 600, "#f0fafc", 0.8) : g([530, 574].map(function (y) { return swell(y, c.foam, 0.5, "surf", 14) + swell(y + 8, c.sea, 1, "", 14); }).join("")));
  }
  var DRAW = {
    ocracoke_day: function () {
      var c = BRIGHT;
      return sky("scOcD", c.sky) + clouds([[520, 120, 110, 20], [590, 103, 66, 22], [260, 200, 90, 14], [760, 210, 80, 14]]) + gull(430, 248, 0.9) + gull(486, 222, 0.7) + gull(610, 298, 0.6) + shoreDay(c) +
        at(702, 506, 1.02, pirateSloop(c, "#4a2c1c"), 1) + at(466, 494, 0.6, pirateSloop(c), 1) + at(336, 486, 0.36, sloop("#5a3420", c.sail)) + swell(612, c.foam, 1, "surf", 6) +
        path("M0 640C160 616 330 622 480 640S740 652 820 638V800H0Z", c.sand) + path("M0 706C140 684 300 694 430 710S690 716 820 704V800H0Z", c.sand2) +
        at(166, 652, 0.7, hut(c, 1)) + at(250, 654, 1.02, hut(c, 0)) + at(394, 650, 0.82, hut(c, 2, 1)) + at(113, 684, 1.05, palm(c.palm)) + at(331, 660, 0.95, palm(c.palm)) + at(783, 668, 1.22, palm(c.palm), 1) +
        at(480, 744, 0.75, barrel("#8a5f38", "#4a321c")) + at(560, 724, 1, coldFire(c)) + at(656, 742, 0.7, crate("#b08a56", "#7a5a36")) + at(500, 752, 0.95, person("#1f7a86", "#8a5a3c")) + at(612, 746, 0.95, person("#c4372a", "#c99c77")) + at(66, 770, 1, oats(c.oat)) + at(742, 780, 1, oats(c.oat));
    },
    docks_ocracoke_day: function () { return docks(false, true); },
    clerk_day: function () {
      var c = BRIGHT;
      return sky("scClD", c.sky) + clouds([[600, 110, 100, 18], [250, 170, 80, 13]]) + gull(420, 230, 0.8) + shoreDay(c) + at(300, 490, 0.42, pirateSloop(c), 1) + swell(612, c.foam, 1, "surf", 6) + path("M0 640C160 616 330 622 480 640S740 652 820 638V800H0Z", c.sand) + path("M0 716C140 694 300 704 430 720S690 726 820 712V800H0Z", c.sand2) +
        at(560, 720, 2.1, tent("#f1e3c0", "#cdb98c", "#6a5136")) + at(556, 712, 1, path("M-50 0V-8H50V0ZM-40 0V26M40 0V26", "#5a3a20", ' stroke="#5a3a20" stroke-width="6"') + path("M-30 -8L-26 -18H20L26 -8Z", "#fffaf0") + path("M20 -18Q34 -40 44 -56Q34 -34 24 -18Z", "#efe3c4")) + at(690, 738, 1, crate("#b08a56", "#7a5a36")) + at(740, 746, 0.9, crate("#a07c4a", "#6a4c2c")) + at(300, 672, 0.95, palm(c.palm)) + at(70, 770, 1, oats(c.oat));
    },
    graveyard_day: function () {
      return sky("scGrD", [[0, "#4fa6d8"], [0.6, "#cfe8ea"]]) + clouds([[560, 110, 110, 18], [330, 170, 80, 12]]) + gull(560, 208, 0.9) + gull(620, 188, 0.7) + rect(0, 486, 820, 320, "#2c96b6") + glitter(520, 494, 560, "#f0fafc", 0.8) + sunk(360, 512, 0.62, -14, 1, "#6e5a46") + sunk(520, 508, 0.42, 6, 0, "#7e6c58") + sunk(710, 520, 1.05, 12, 0, "#5a422f") + swell(552, "#2388a6", 0.86, "surf slow", 7) +
        sunk(610, 640, 0.9, -20, 0, "#4a3324") + swell(650, "#3eaab6", 0.88, "surf", 9) + swell(700, "#c6e6e8", 1, "surf", 6) + path("M0 720C160 690 330 700 480 722S740 736 820 716V800H0Z", "#eed9a2") + at(268, 752, 1.1, tent("#f6eedb", "#d3c29c", "#6a5136")) + at(380, 768, 0.85, person("#1f7a86", "#c99c77")) + at(440, 770, 0.8, barrel("#8a5f38", "#4a321c"));
    },
    ocracoke: function () {
      return beachNight(at(716, 492, 1, sloop("#050b12", "#17303f", 1)) + at(466, 494, 0.62, sloop("#07101a", "#1b3646", 1), 1) + at(336, 486, 0.4, sloop("#081320", "#1b3646"), 1) +
        g(swell(612, "#dfe6da", 0.5, "surf", 6) + swell(620, "#6b6a50", 1, "", 5), "") + path("M0 640C160 616 330 622 480 640S740 652 820 638V800H0Z", "#a99668") + path("M0 700C140 676 300 690 430 706S690 716 820 700V800H0Z", "#7c6b48") +
        at(250, 652, 1.02, shack("#0a0d13", "#05080d", "#ffcf73")) + at(392, 648, 0.82, shack("#0c1118", "#060a10", "#ffb95a"), 1) + at(168, 650, 0.7, shack("#080b11", "#04070b")) + at(330, 656, 0.9, palm("#05090f")) + at(778, 668, 1.25, palm("#04070c"), 1) +
        at(560, 724, 1.05, fire()) + at(480, 742, 0.7, barrel("#2a1a0f", "#140b06")) + at(648, 738, 0.62, barrel("#2a1a0f", "#140b06")) +
        // Two pirates by the fire.
        path("M604 726C602 700 610 690 618 690S634 702 632 726ZM610 684a9 9 0 1 1 16 0M600 682Q618 668 636 682Z", "#0b0d12") + path("M506 728C504 704 510 694 518 694S532 706 530 728ZM510 690a8 8 0 1 1 15 0Z", "#0b0d12") + at(70, 760, 1, oats("#2e3b2c")) + at(742, 772, 1.1, oats("#2e3b2c")), "scOcr");
    },
    ocracoke_ruined: function () {
      return sky("scRuin", [[0, "#070304"], [0.4, "#2a0a08"], [0.64, "#7a2413"]]) + stars(16, 5, 200) + path("M380 470C350 380 420 330 390 240S440 90 400 0H560C520 100 600 160 560 260S600 400 560 470Z", "#120708", ' opacity=".75" class="smokecol"') + path("M640 470C620 400 680 360 660 280S700 120 690 0H790C760 120 800 200 770 300S780 420 760 470Z", "#120708", ' opacity=".6" class="smokecol"') +
        path("M0 470Q200 446 420 462T820 460V500H0Z", "#1a0606") + rect(0, 478, 820, 170, "#2a0c0c") + glitter(520, 490, 604, "#ff8a4a", 1.1) + at(700, 520, 0.9, g(furled("#0a0404", "#120606"), 'transform="rotate(-16)"')) + swell(612, "#c98a6a", 0.35, "surf", 6) +
        path("M0 640C160 616 330 622 480 640S740 652 820 638V800H0Z", "#4a2f22") + path("M0 706C140 684 300 694 430 710S690 716 820 704V800H0Z", "#2c1a14") +
        [[230, 650, 1], [400, 654, 0.8], [600, 662, 0.9]].map(function (p) { return at(p[0], p[1], p[2], path("M-52 0V-44L-40 -56L-34 -30L-22 -62L-10 -24L6 -58L12 -20L30 -48L52 -30V0Z", "#0a0505") + path("M-60 -36L40 -84L44 -78L-56 -30Z", "#0e0707") + rect(-26, -20, 14, 16, "#ff7a2a", ' class="lamp" opacity=".7"')); }).join("") +
        at(330, 716, 0.7, fire()) + at(690, 728, 0.55, fire()) + at(500, 744, 0.8, g(barrel("#1c0f0a", "#0c0605"), 'transform="rotate(78)"')) + at(778, 672, 1.1, path("M-6 0C-2 -60 -10 -96 -2 -128L6 -118C0 -90 10 -50 8 0Z", "#080404")) + embers(20);
    },
    ocracoke_admiralty: function () {
      return sky("scAdm", [[0, "#5aaccf"], [0.6, "#cfe8ea"]]) + g('<ellipse cx="520" cy="120" rx="110" ry="20"/><ellipse cx="590" cy="104" rx="66" ry="22"/><ellipse cx="260" cy="190" rx="90" ry="14"/><ellipse cx="760" cy="210" rx="80" ry="14"/>', 'fill="#fff" opacity=".8" class="cloud"') + gull(430, 210, 0.8) + gull(480, 180, 0.6) +
        rect(0, 462, 820, 190, "#2c8fb0") + glitter(560, 470, 600, "#e8f6fa", 0.9) + at(640, 492, 0.86, frigate("#33203c", "#f7efda", "#d9a92a", "#d9a92a")) + at(300, 480, 0.44, frigate("#3a2a48", "#f7efda", "#d9a92a", "#d9a92a"), 1) + swell(608, "#ffffff", 0.75, "surf", 6) +
        path("M0 636C160 612 330 618 480 636S740 648 820 634V800H0Z", "#ecd6a0") + path("M0 712C140 690 300 700 430 716S690 722 820 710V800H0Z", "#d8b97e") +
        at(260, 668, 0.95, tent("#f6eed8", "#d3c19a", "#6a5136")) + at(420, 664, 0.72, tent("#f6eed8", "#d3c19a", "#6a5136")) + at(700, 684, 1.05, tent("#f6eed8", "#d3c19a", "#6a5136")) + rect(548, 480, 6, 210, "#5a3e24") + path("M554 484C580 470 604 500 640 484V536C604 552 580 522 554 536Z", "#d9a92a", ' class="flagfly"') + path("M572 498L620 524M572 524L620 498", "none", ' stroke="#8a5f10" stroke-width="5"') +
        [[566, 730], [596, 734], [626, 730]].map(function (p) { return at(p[0], p[1], 1, path("M-9 0V-30Q0 -40 9 -30V0Z", "#d9a92a") + '<circle cx="0" cy="-41" r="6.500" fill="#caa07c"/>' + path("M-10 -45H10L6 -52H-6Z", "#2a2230") + path("M10 0V-58", "none", ' stroke="#4a3826" stroke-width="3"')); }).join("") + at(120, 690, 0.9, palm("#2f6e46")) + at(780, 660, 1, palm("#2f6e46"), 1) + at(330, 750, 0.8, crate("#b08a56", "#7a5a36")) + at(380, 756, 0.7, barrel("#8a5f38", "#4a321c"));
    },
    norfolk: function () {
      var win = function (x, y) { return rect(x, y, 30, 50, "#f4ead2") + rect(x + 3, y + 3, 24, 44, "#6f8ea0") + path("M" + (x + 15) + " " + (y + 3) + "V" + (y + 47) + "M" + (x + 3) + " " + (y + 25) + "H" + (x + 27), "none", ' stroke="#f4ead2" stroke-width="3"') + rect(x - 9, y, 9, 50, "#3f8f5a") + rect(x + 30, y, 9, 50, "#3f8f5a"); };
      return sky("scNor", [[0, "#4fa8d0"], [0.6, "#c4e4ea"]]) + g('<ellipse cx="600" cy="110" rx="96" ry="20"/><ellipse cx="660" cy="94" rx="60" ry="20"/><ellipse cx="770" cy="180" rx="66" ry="14"/><ellipse cx="420" cy="70" rx="70" ry="12"/>', 'fill="#fff" opacity=".85" class="cloud"') + gull(520, 190, 0.9) + gull(570, 160, 0.7) + gull(700, 250, 0.6) +
        path("M380 470Q520 436 820 450V480H380Z", "#5f9f72") + rect(0, 466, 820, 160, "#2c8fb0") + glitter(680, 474, 600, "#e8f6fa", 0.8) + at(690, 508, 1.02, frigate("#3a2347", "#f7efda", "#d9a92a", "#d9a92a")) + at(516, 486, 0.4, frigate("#4a3358", "#f4ead2", null, "#d9a92a"), 1) +
        // The brick front, iron balcony and green shutters.
        path("M60 340L210 286L360 340ZM300 350L404 306L510 350Z", "#6a3a26") + rect(70, 338, 280, 330, "#b2603c") + rect(350, 348, 150, 320, "#c9a06a") + scatter(60, 3, function (a, b) { return rect(74 + Math.round(a * 16) * 17, 344 + Math.round(b * 26) * 12, 14, 4, "#9a4f30", ' opacity=".5"'); }) + win(100, 372) + win(176, 372) + win(252, 372) + win(376, 384) + win(444, 384) +
        rect(60, 466, 300, 8, "#2e1d10") + g('<path d="M66 474V516M106 474V516M146 474V516M186 474V516M226 474V516M266 474V516M306 474V516M352 474V516M60 516H360"/><path d="M66 498q20-18 40 0q20-18 40 0q20-18 40 0q20-18 40 0q20-18 40 0q20-18 40 0q22-18 46 0"/>', 'fill="none" stroke="#2e1d10" stroke-width="2.600"') + win(112, 548) + win(264, 548) + rect(180, 548, 52, 120, "#4a2a1a") + path("M176 548Q206 516 236 548Z", "#f4ead2") + rect(376, 470, 110, 14, "#c4372a") + path("M370 484H492L484 508Q474 498 464 508T444 508T424 508T404 508T384 508Z", "#e0503e") + rect(392, 530, 76, 138, "#5a3a24") +
        path("M0 662L820 640V800H0Z", "#dcc091") + path("M0 740L820 712V800H0Z", "#b99768") + scatter(26, 9, function (a, b) { return '<ellipse cx="' + Math.round(a * 820) + '" cy="' + Math.round(690 + b * 100) + '" rx="13" ry="4" fill="#a58556" opacity=".5"/>'; }) +
        at(560, 690, 1, path("M-60 0H60V-8H-60ZM-48 0V40M48 0V40", "#5a3a24", ' stroke="#5a3a24" stroke-width="7"')) + at(530, 682, 0.8, crate("#b08a56", "#7a5a36")) + at(585, 682, 0.8, barrel("#8a5f38", "#4a321c")) + '<ellipse cx="752" cy="640" rx="60" ry="52" fill="#3f8f5a"/><ellipse cx="792" cy="612" rx="54" ry="54" fill="#4f9f68"/>' + rect(760, 660, 12, 70, "#5a3a24") +
        // A lady in scarlet and a sailor in teal: the pops of color.
        at(430, 750, 1.05, path("M-30 0C-22 -40 -14 -52 -8 -56C-12 -70 -6 -80 0 -80S12 -70 8 -56C14 -52 22 -40 30 0Z", "#c4372a") + '<circle cx="0" cy="-90" r="10" fill="#c99c77"/>' + path("M-18 -94Q0 -112 18 -94Q0 -98 -18 -94Z", "#2a1d2a")) + at(660, 766, 1.05, path("M-13 0V-36L-16 -70Q0 -84 16 -70L13 -36V0H3V-32H-3V0Z", "#1f7a86") + rect(-14, -40, 28, 5, "#f4ead2") + '<circle cx="0" cy="-90" r="10" fill="#8a5a3c"/>' + path("M-20 -94H20L10 -108H-10Z", "#2a1d2a"));
    },
    hatteras: function () { return openSea("scHat", NIGHT, 600, 180, "#e4e6da", ["#0f2b3d", "#0b2131", "#071622"], "#0a1b28", true); },
    bahama: function () { return openSea("scBah", [[0, "#050a1c"], [0.4, "#15274a"], [0.62, "#3d5a78"]], 520, 220, "#f3e6c0", ["#155067", "#0f3d52", "#0a2a3a"], "#0d2436", false); },
    tavern: function () {
      var planks = scatter(14, 4, function (a, b, i) { return rect(i * 60, 0, 56, 800, i % 2 ? "#2a180c" : "#321d0f") + rect(i * 60 + 8 + a * 34, 0, 2, 800, "#1c0f07", ' opacity=".6"'); });
      return rect(0, 0, 820, 800, "#150b06") + planks + rect(0, 0, 820, 70, "#1a0e07") + rect(0, 66, 820, 12, "#0d0603") + g('<circle cx="600" cy="570" r="430" fill="url(#scWarm)"/>', 'class="glow"') +
        // The hearth.
        path("M470 690V430Q470 392 510 392H690Q730 392 730 430V690Z", "#4a3a30") + scatter(34, 6, function (a, b, i) { var x = 476 + (i % 6) * 43, y = 398 + Math.floor(i / 6) * 46; return rect(x + (Math.floor(i / 6) % 2) * 12, y, 36, 38, i % 3 ? "#5a483a" : "#665244", ' rx="6"'); }) + path("M516 690V520Q516 464 600 464T684 520V690Z", "#0a0503") + at(600, 682, 1.5, fire()) + rect(452, 376, 296, 22, "#3a2212") + at(500, 376, 0.42, barrel("#6b4226", "#b8862b")) + at(560, 376, 1, path("M-9 0V-28L-4 -34V-46H4V-34L9 -28V0Z", "#2f4a3a")) + at(590, 376, 1, path("M-9 0V-28L-4 -34V-46H4V-34L9 -28V0Z", "#5a2a1a")) + at(660, 376, 0.9, path("M-16 0C-20 -10 -24 -18 -24 -28C-24 -46 -10 -52 0 -52S24 -46 24 -28C24 -18 20 -10 16 0Z", "#e6d8b8") + '<circle cx="-9" cy="-28" r="6" fill="#150b06"/><circle cx="9" cy="-28" r="6" fill="#150b06"/>') +
        g(at(330, 190, 1.15, lantern()), 'class="swing" style="transform-origin:330px 120px"') + g(at(760, 170, 0.95, lantern()), 'class="swing slow" style="transform-origin:760px 110px"') +
        rect(0, 690, 820, 110, "#1f1209") + path("M0 690H820M0 730H820M0 772H820", "none", ' stroke="#110804" stroke-width="4"') +
        // A table with a card game going, and drinkers against the light.
        path("M250 640H470V656H250ZM268 656L256 770M452 656L464 770", "#1a0d06", ' stroke="#1a0d06" stroke-width="10"') + at(320, 640, 0.5, barrel("#6b4226", "#b8862b")) + at(400, 640, 0.4, barrel("#6b4226", "#b8862b")) + at(362, 638, 1, path("M-5 0V-22H5V0Z", "#e6d8b8") + '<path class="flames" d="M-4 -22C-6 -30 0 -34 0 -42C6 -34 6 -28 4 -22Z" fill="#ffc760"/>') +
        path("M206 770C200 700 214 650 240 640C226 628 226 600 246 598S270 624 258 640C284 650 292 690 290 770ZM214 602Q246 580 280 604Q246 594 214 602Z", "#0c0603") + path("M486 770C482 706 470 660 446 648C456 636 456 610 438 608S414 632 426 648C408 660 412 700 414 770Z", "#0f0804") + path("M776 780C782 690 768 620 734 606C748 590 746 556 722 554S694 590 708 606C680 624 676 700 682 780ZM688 562L754 548L742 534L704 542Z", "#0a0502") + smoke();
    },
    tent: function () {
      return rect(0, 0, 820, 800, "#1c120a") + path("M0 0H820V250Q610 120 410 40Q210 120 0 250Z", "#5a472c") + path("M410 40L0 250V800H820V250Z", "#7a6340") + path("M410 40V800M410 40L150 800M410 40L670 800M410 40L0 520M410 40L820 520", "none", ' stroke="#5a472c" stroke-width="5"') + g('<circle cx="560" cy="430" r="430" fill="url(#scWarm)"/>', 'class="glow"') + g(at(560, 330, 1.6, lantern()), 'class="swing" style="transform-origin:560px 230px"') + rect(402, 40, 16, 760, "#3a2614") +
        path("M0 690H820V800H0Z", "#a88a58") + path("M0 720Q300 700 820 730V800H0Z", "#8a6f44") + path("M470 610H760V628H470ZM490 628V740M740 628V740", "#3a2212", ' stroke="#3a2212" stroke-width="12"') + at(540, 610, 0.66, barrel("#6b4226", "#b8862b")) + at(640, 610, 1, path("M-46 0V-10H46V0ZM-40 -10L-34 -24H40L46 -10Z", "#e6d8b8")) + at(706, 610, 1, path("M-9 0V-28L-4 -34V-46H4V-34L9 -28V0Z", "#2f4a3a")) + at(250, 740, 1.1, crate("#7a5a36", "#4a321c")) + at(310, 752, 1, barrel("#6b4226", "#3a2212")) + at(200, 760, 1, barrel("#5a3a20", "#2a180c"));
    },
    docks_night: function () { return docks(true); },
    docks_day: function () { return docks(false); },
    merchant_night: function () {
      return rect(0, 0, 820, 800, "#120a05") + scatter(14, 8, function (a, b, i) { return rect(i * 60, 0, 57, 800, i % 2 ? "#24150b" : "#2b190d"); }) + g('<circle cx="560" cy="300" r="430" fill="url(#scWarm)"/>', 'class="glow"') + shelves("#1a0e07") + g(at(560, 200, 1.5, lantern()), 'class="swing" style="transform-origin:560px 110px"') +
        path("M300 600H820V640H300ZM320 640H820V800H320Z", "#3a2312") + path("M300 600H820V610H300Z", "#5a3a20") + scales(520, 600) + at(690, 600, 0.8, crate("#8a6a42", "#5a4026")) + at(760, 600, 0.75, barrel("#7a5232", "#b8862b")) + at(400, 600, 1, path("M-30 0C-38 -26 -24 -46 -8 -50L-12 -62H14L10 -50C28 -44 38 -24 30 0Z", "#a88a5a")) + at(250, 792, 1.7, barrel("#5a3a20", "#2a180c")) + at(170, 800, 1.5, barrel("#4a2f1a", "#221208"));
    },
    merchant_day: function () {
      return sky("scMkt", [[0, "#5fb2d4"], [0.55, "#d9ece6"]]) + g('<ellipse cx="640" cy="90" rx="90" ry="18"/><ellipse cx="380" cy="130" rx="70" ry="12"/>', 'fill="#fff" opacity=".85" class="cloud"') + rect(0, 440, 820, 60, "#5d9fa4") + at(250, 460, 0.42, frigate("#4a3358", "#f4ead2", null, "#d9a92a")) + path("M0 492H820V800H0Z", "#e6d0a0") + path("M0 700Q400 676 820 706V800H0Z", "#cdb079") +
        [["#c4372a", 430, 1.05], ["#2c8fb0", 690, 1.2]].map(function (s) { return at(s[1], 660, s[2], rect(-120, -220, 8, 220, "#5a3e24") + rect(112, -220, 8, 220, "#5a3e24") + path("M-140 -230H140L120 -170Q105 -154 90 -170T60 -170T30 -170T0 -170T-30 -170T-60 -170T-90 -170T-120 -170Z", s[0]) + [-105, -45, 15, 75].map(function (x) { return path("M" + (x - 12) + " -230H" + (x + 18) + "L" + (x + 15) + " -166Q" + x + " -152 " + (x - 15) + " -168Z", "#f7efda"); }).join("") + rect(-124, -84, 248, 84, "#8a6238") + rect(-130, -92, 260, 14, "#a87a48")); }).join("") +
        at(370, 562, 0.8, crate("#b8864a", "#7a5530")) + scatter(9, 2, function (a, b, i) { return '<circle cx="' + (420 + (i % 5) * 18) + '" cy="' + (552 - Math.floor(i / 5) * 14) + '" r="10" fill="' + (i % 2 ? "#d9742a" : "#c4372a") + '"/>'; }) + scatter(8, 5, function (a, b, i) { return '<ellipse cx="' + (620 + i * 22) + '" cy="' + (546 - (i % 2) * 8) + '" rx="12" ry="9" fill="' + (i % 2 ? "#3f8f5a" : "#d9a92a") + '"/>'; }) +
        at(540, 716, 1.1, barrel("#8a5f38", "#4a321c")) + at(590, 726, 1, crate("#b08a56", "#7a5a36")) + at(290, 730, 1.1, path("M-13 0V-36L-16 -70Q0 -84 16 -70L13 -36V0H3V-32H-3V0Z", "#1f7a86") + '<circle cx="0" cy="-90" r="10" fill="#8a5a3c"/>' + path("M-20 -94H20L10 -108H-10Z", "#2a1d2a")) + at(790, 770, 1.3, path("M-30 0C-22 -40 -14 -52 -8 -56C-12 -70 -6 -80 0 -80S12 -70 8 -56C14 -52 22 -40 30 0Z", "#7a3f86") + '<circle cx="0" cy="-90" r="10" fill="#c99c77"/>');
    },
    clerk: function () {
      return beachNight(swell(612, "#dfe6da", 0.45, "surf", 6) + path("M0 640C160 616 330 622 480 640S740 652 820 638V800H0Z", "#9c8a5e") + path("M0 716C140 694 300 704 430 720S690 726 820 712V800H0Z", "#6f5f3f") + g('<circle cx="560" cy="600" r="300" fill="url(#scWarm)"/>', 'class="glow"') + at(560, 720, 2.1, tent("#cdb98c", "#8f7b52", "#ffcf7a")) + at(556, 712, 1, path("M-50 0V-8H50V0ZM-40 0V26M40 0V26", "#3a2212", ' stroke="#3a2212" stroke-width="6"') + path("M-30 -8L-26 -18H20L26 -8Z", "#f2e8d0") + path("M20 -18Q34 -40 44 -56Q34 -34 24 -18Z", "#efe3c4")) + at(690, 738, 1, crate("#5a4026", "#2e1d10")) + at(740, 746, 0.9, crate("#5a4026", "#2e1d10")) + at(300, 672, 0.9, palm("#05090f")) + at(400, 740, 0.9, lantern()), "scClk");
    },
    graveyard: function () {
      var wreck = function (x, y, s, r, flip) { return at(x, y, s, '<g transform="rotate(' + r + ')">' + path("M-110 0C-104 20 -90 34 -76 36H84C104 28 116 4 122 -20L90 -10L70 -26L40 -10L10 -24L-20 -8L-60 -22Z", "#0a0614") + [-58, 6, 64].map(function (m, i) { var h = [150, 200, 120][i]; return rect(m - 3, -h, 5, h, "#0a0614") + rect(m - 34 + i * 4, -h * 0.8, 66 - i * 8, 4, "#0a0614", ' transform="rotate(' + (i * 9 - 8) + " " + m + " " + -h * 0.8 + ')"') + path("M" + m + " " + -h * 0.78 + "l24 6l-6 34l-10 -12l-4 22l-10 -26Z", "#2b1f42", ' opacity=".8" class="sway"'); }).join("") + "</g>", flip); };
      return sky("scGrv", [[0, "#06030f"], [0.4, "#1f0f38"], [0.64, "#4b2a70"]]) + stars(34, 21, 300) + moon(520, 180, 40, "#efe2fb") + rect(0, 486, 820, 320, "#1a0f30") + glitter(520, 494, 640, "#e6cff6", 0.8) + wreck(700, 520, 1.05, 12) + wreck(360, 512, 0.62, -14, 1) + wreck(520, 508, 0.42, 6) + swell(548, "#241640", 0.9, "surf slow", 7) + wreck(610, 640, 0.9, -20) + swell(650, "#160c2a", 0.94, "surf", 9) + path("M0 720C160 690 330 700 480 722S740 736 820 716V800H0Z", "#3a2c4a") + at(260, 742, 1.05, tent("#7a6a86", "#4a3d5c", "#ffcf7a")) + at(350, 756, 0.8, lantern()) + scatter(12, 13, function (a, b, i) { return '<circle class="fly" style="--d:-' + (i * 0.7).toFixed(1) + 's" cx="' + Math.round(230 + a * 560) + '" cy="' + Math.round(520 + b * 200) + '" r="2.400" fill="#f4d27a"/>'; }) + g('<ellipse cx="300" cy="560" rx="420" ry="26"/><ellipse cx="640" cy="600" rx="380" ry="22"/>', 'fill="#c9b6e6" opacity=".10" class="fog"');
    },
    admiralty: function () {
      var win = function (x, y, h) { return rect(x, y, 40, h, "#f7efda") + rect(x + 4, y + 4, 32, h - 8, "#6f8ea0") + path("M" + (x + 20) + " " + (y + 4) + "V" + (y + h - 4) + "M" + (x + 4) + " " + (y + h / 3) + "H" + (x + 36) + "M" + (x + 4) + " " + (y + h * 2 / 3) + "H" + (x + 36), "none", ' stroke="#f7efda" stroke-width="3"'); };
      return sky("scAdmH", [[0, "#4fa8d0"], [0.6, "#cbe7ea"]]) + g('<ellipse cx="300" cy="120" rx="90" ry="18"/><ellipse cx="730" cy="90" rx="84" ry="18"/>', 'fill="#fff" opacity=".85" class="cloud"') + rect(230, 300, 590, 390, "#a8543a") + scatter(120, 3, function (a, b) { return rect(234 + Math.round(a * 33) * 17, 306 + Math.round(b * 30) * 12, 14, 4, "#8e4430", ' opacity=".5"'); }) + rect(220, 286, 600, 20, "#f4ead2") + path("M400 286L560 190L720 286Z", "#f4ead2") + path("M430 280L560 204L690 280Z", "#dcc9a0") + '<circle cx="560" cy="250" r="20" fill="#d9a92a"/>' + path("M560 236V264M548 244H572M546 256Q560 272 574 256", "none", ' stroke="#6a4a10" stroke-width="3"') +
        [250, 320, 740, 790].map(function (x) { return win(x, 336, 100) + win(x, 500, 110); }).join("") + [410, 470, 640, 700].map(function (x) { return rect(x - 11, 306, 24, 384, "#f7efda") + rect(x + 6, 306, 7, 384, "#d9c69c") + rect(x - 16, 306, 34, 12, "#f4ead2") + rect(x - 16, 676, 34, 14, "#f4ead2"); }).join("") + rect(512, 500, 96, 190, "#4a2416") + path("M506 500Q560 440 614 500Z", "#f7efda") + path("M560 506V690M520 540H552V600H520ZM568 540H600V600H568Z", "none", ' stroke="#2e140a" stroke-width="4"') + '<circle cx="568" cy="606" r="4" fill="#d9a92a"/>' + win(534, 340, 100) +
        rect(556, 60, 7, 132, "#5a3e24") + path("M563 66C596 50 624 88 670 68V126C624 146 596 108 563 124Z", "#d9a92a", ' class="flagfly"') + path("M584 80L650 112M584 112L650 80", "none", ' stroke="#8a5f10" stroke-width="6"') + path("M0 690H820V800H0Z", "#d8bd8c") + path("M380 690H740L770 716H350ZM340 716H780L810 742H310Z", "#efe3c4") + path("M350 716H770V722H350ZM310 742H810V750H310Z", "#b99f70") +
        [[470, 752], [660, 752]].map(function (p) { return at(p[0], p[1], 1.25, path("M-12 0V-34L-15 -68Q0 -80 15 -68L12 -34V0Z", "#d9a92a") + rect(-15, -40, 30, 5, "#f7efda") + '<circle cx="0" cy="-84" r="9" fill="#caa07c"/>' + path("M-16 -88H16L9 -100H-9Z", "#2a2230") + path("M20 2V-104", "none", ' stroke="#4a3826" stroke-width="4"')); }).join("") + '<ellipse cx="250" cy="676" rx="44" ry="40" fill="#3f8f5a"/><ellipse cx="300" cy="690" rx="34" ry="26" fill="#4f9f68"/>' + at(300, 780, 1.2, path("M-13 0V-36L-16 -70Q0 -84 16 -70L13 -36V0H3V-32H-3V0Z", "#3a2347") + '<circle cx="0" cy="-90" r="10" fill="#c99c77"/>' + rect(10, -66, 22, 16, "#f7efda"));
    },
    // The stash (ruled December 26): a gnarled tree in a dark wood, everywhere but Nassau's cave.
    stash: function () {
      var trunk = function (x, w, c, lean) { return path("M" + (x - w) + " 720C" + (x - w * 0.6) + " 500 " + (x - w * 0.7 + lean) + " 260 " + (x - w * 0.5 + lean) + " 0H" + (x + w * 0.5 + lean) + "C" + (x + w * 0.6 + lean) + " 260 " + (x + w * 0.7) + " 500 " + (x + w) + " 720Z", c); };
      var moss = function (x, y, n, c) { return '<g class="sway" style="transform-origin:' + x + "px " + y + 'px" stroke="' + c + '" stroke-width="4" fill="none" stroke-linecap="round">' + scatter(n, Math.round(x), function (a, b, i) { var q = x + (i - n / 2) * 9; return '<path d="M' + q + " " + y + "q" + (a * 8 - 4).toFixed(1) + " " + (24 + b * 22).toFixed(0) + " " + (a * 6 - 3).toFixed(1) + " " + (44 + b * 46).toFixed(0) + '"/>'; }) + "</g>"; };
      var bark = "#1a1018", edge = "#34213a";
      return sky("scWood", [[0, "#07040e"], [0.45, "#1b1030"], [0.8, "#2e1b45"]]) + stars(20, 29, 260) + moon(655, 196, 36, "#efe2fb") +
        // The wood, paler the further off.
        [[300, 13, 20], [372, 10, -8], [470, 12, 10], [640, 11, -12], [735, 14, 14], [800, 10, 4]].map(function (p) { return trunk(p[0], p[1], "#2a1a3e", p[2]); }).join("") + path("M200 0H820V130Q770 180 720 128Q670 190 610 136Q560 186 500 130Q440 190 380 134Q320 184 200 120Z", "#120a20") +
        [[250, 22, 16], [420, 18, -14], [782, 24, -10]].map(function (p) { return trunk(p[0], p[1], "#150c22", p[2]); }).join("") + path("M0 0H820V70Q760 130 690 76Q620 140 540 84Q450 144 370 82Q290 140 0 90Z", "#0a0613") +
        path("M0 690Q160 650 330 668T640 654T820 670V800H0Z", "#150c1c") + '<ellipse cx="600" cy="640" rx="330" ry="210" fill="url(#scWarm)" class="glow"/>' +
        // The tree itself, limbs twisted, its roots over the chest.
        path("M470 706C516 672 524 610 512 540C502 470 520 420 486 372C462 338 410 330 366 352C404 312 460 306 496 330C494 280 462 232 412 214C470 210 522 252 534 312C552 262 546 206 582 150C590 212 570 262 578 318C604 280 652 256 716 262C668 278 628 306 612 352C640 340 676 344 704 372C662 366 622 384 610 424C596 480 610 560 626 610C640 656 676 684 734 706Z", bark, ' stroke="' + edge + '" stroke-width="3"') +
        path("M544 670C552 600 534 540 544 470C548 430 540 400 546 366M574 668C586 590 566 520 578 452C582 424 574 396 580 372M526 650C532 610 526 580 528 556M600 640C598 600 588 570 590 540", "none", ' stroke="' + edge + '" stroke-width="4" stroke-linecap="round"') + path("M546 500C540 476 556 462 566 470S578 508 564 524S548 516 546 500Z", "#07040b") +
        path("M476 704C430 700 396 716 352 744C410 728 450 730 500 722ZM728 704C776 706 800 720 820 738V750C780 730 740 728 690 722ZM520 690C500 720 470 744 430 768C486 756 530 734 556 700ZM640 690C660 724 700 748 744 768C686 760 640 738 612 700Z", bark, ' stroke="' + edge + '" stroke-width="2.5"') +
        moss(410, 214, 7, "#3d3350") + moss(384, 346, 6, "#3d3350") + moss(690, 264, 8, "#3d3350") + moss(690, 368, 5, "#3d3350") + moss(560, 190, 3, "#3d3350") +
        g(at(664, 330, 1.05, lantern()), 'class="swing" style="transform-origin:664px 272px"') +
        // The hole between the roots, the chest in it, a spade left standing.
        '<ellipse cx="582" cy="744" rx="118" ry="30" fill="#07040b"/>' + at(582, 748, 1.12, path("M-60 0V-40H60V0Z", "#5a3418") + path("M-60 -40C-60 -74 -30 -80 0 -80S60 -74 60 -40Z", "#6b4020") + path("M-60 -44H60V-36H-60ZM-44 0V-68M44 0V-68", "#d9a441", ' stroke="#d9a441" stroke-width="6"') + rect(-9, -50, 18, 20, "#f4d27a") + rect(-2, -44, 4, 9, "#3a2008")) + path("M464 756Q520 734 582 746T700 754Q720 772 700 780H470Q450 770 464 756Z", "#20131f") +
        scatter(11, 13, function (a, b, i) { return '<ellipse cx="' + Math.round(500 + a * 170) + '" cy="' + Math.round(756 + b * 14) + '" rx="8" ry="3.500" fill="' + (i % 2 ? "#e0b04e" : "#b8862b") + '"/>'; }) + at(424, 764, 1, path("M-4 0V-118H4V0Z", "#6b4a2a") + rect(-15, -124, 30, 8, "#6b4a2a") + path("M-17 -4H17V22Q0 44 -17 22Z", "#8f95a0")) +
        scatter(8, 41, function (a, b, i) { return '<path class="glint" style="--d:-' + (i * 0.7).toFixed(1) + 's" d="M0 -7L2 -2L7 0L2 2L0 7L-2 2L-7 0L-2 -2Z" fill="#fff0b0" transform="translate(' + Math.round(480 + a * 220) + " " + Math.round(690 + b * 70) + ')"/>'; }) + at(330, 770, 1.1, oats("#2c2036")) + at(776, 776, 1.2, oats("#2c2036"));
    },
    stash_cave: function () {
      return rect(0, 0, 820, 800, "#080411") + path("M0 0H820V800H0Z", "#1a0e2c") + path("M0 0H820V260C760 200 700 250 640 180S520 210 470 130S330 190 260 120S90 190 0 140Z", "#0a0514") + path("M0 800V560C60 520 90 600 150 590S250 700 330 690S520 720 600 690S740 640 820 560V800Z", "#120820") + g('<ellipse cx="560" cy="590" rx="380" ry="260" fill="url(#scWarm)"/>', 'class="glow"') +
        [[300, 118, 80], [430, 150, 60], [690, 196, 90], [770, 230, 60]].map(function (p) { return path("M" + (p[0] - 16) + " " + p[1] + "L" + p[0] + " " + (p[1] + p[2]) + "L" + (p[0] + 16) + " " + p[1] + "Z", "#0a0514"); }).join("") + path("M400 700C450 640 520 620 570 626S690 660 730 706Z", "#8a5f1c") + scatter(70, 17, function (a, b, i) { var x = 420 + a * 290, y = 704 - b * 74 * (1 - Math.abs(a - 0.5) * 1.6); return '<ellipse cx="' + x.toFixed(0) + '" cy="' + y.toFixed(0) + '" rx="10" ry="4.500" fill="' + (i % 3 ? "#d9a441" : "#f4d27a") + '" stroke="#7a5414" stroke-width="1"/>'; }) +
        at(570, 660, 1.5, path("M-60 0V-40H60V0Z", "#5a3418") + path("M-60 -40C-60 -74 -30 -80 0 -80S60 -74 60 -40Z", "#6b4020") + path("M-60 -44H60V-36H-60ZM-44 0V-68M44 0V-68", "#d9a441", ' stroke="#d9a441" stroke-width="6"') + rect(-9, -50, 18, 20, "#f4d27a") + rect(-2, -44, 4, 9, "#3a2008")) + scatter(9, 23, function (a, b, i) { return '<path class="glint" style="--d:-' + (i * 0.6).toFixed(1) + 's" d="M0 -9L2 -2L9 0L2 2L0 9L-2 2L-9 0L-2 -2Z" transform="translate(' + Math.round(430 + a * 270) + " " + Math.round(630 + b * 66) + ')" fill="#fff6d0"/>'; }) +
        at(330, 742, 1.2, path("M-20 0C-20 -30 -14 -44 0 -44S20 -30 20 0Z", "#cdbfa0") + path("M-16 -48C-20 -56 -22 -62 -22 -70C-22 -86 -10 -92 0 -92S22 -86 22 -70C22 -62 20 -56 16 -48Z", "#e6d8b8") + '<circle cx="-8" cy="-70" r="6" fill="#120820"/><circle cx="8" cy="-70" r="6" fill="#120820"/>' + path("M-14 -34H14M-16 -24H16M-16 -14H16", "none", ' stroke="#8a7a5a" stroke-width="3"')) + at(760, 740, 1, lantern());
    },
  };
  // A wreck by day, brown wood and pale rags of sail.
  function sunk(x, y, s, r, flip, c) {
    return at(x, y, s, '<g transform="rotate(' + r + ')">' + path("M-110 0C-104 20 -90 34 -76 36H84C104 28 116 4 122 -20L90 -10L70 -26L40 -10L10 -24L-20 -8L-60 -22Z", c) + [-58, 6, 64].map(function (m, i) { var h = [150, 200, 120][i]; return rect(m - 3, -h, 5, h - 10, c) + rect(m - 34 + i * 4, -h * 0.8, 66 - i * 8, 4, c, ' transform="rotate(' + (i * 9 - 8) + " " + m + " " + -h * 0.8 + ')"') + path("M" + m + " " + -h * 0.78 + "l24 6l-6 34l-10 -12l-4 22l-10 -26Z", "#e8dfc8", ' opacity=".94" class="sway"'); }).join("") + "</g>", flip);
  }
  function openSea(id, skyStops, mx, my, light, seas, hull, north) {
    return sky(id, skyStops) + stars(60, north ? 31 : 47, 380) + moon(mx, my, north ? 46 : 38, north ? null : "#f6ebcb") + (north ? g('<ellipse cx="240" cy="300" rx="260" ry="20"/><ellipse cx="720" cy="340" rx="220" ry="16"/>', 'fill="#0a1824" opacity=".7" class="cloud"') : g('<ellipse cx="700" cy="360" rx="180" ry="30"/><ellipse cx="640" cy="336" rx="90" ry="34"/><ellipse cx="220" cy="380" rx="150" ry="20"/>', 'fill="#223a5c" opacity=".7" class="cloud"')) +
      rect(0, 470, 820, 340, seas[0]) + glitter(mx, 478, 690, light, 0.7) + (north ? "" : path("M60 474Q120 456 190 474ZM700 476Q750 462 820 474Z", "#0d2436")) + g(at(620, 540, 1.12, frigate(hull, north ? "#7f9aa2" : "#c9bd9a")), 'class="ride"') + swell(566, seas[1], 0.92, "surf slow", 9) + g(at(300, 600, 0.6, sloop(hull, north ? "#6b8791" : "#b8ac8a", 1), 1), 'class="ride late"') + swell(626, seas[1], 0.95, "surf", 12) + swell(700, seas[2], 0.96, "surf slow", 15) + g(swell(702, light, 0.12, "surf slow", 15), "");
  }
  function docks(night, pirates) {
    var wood = night ? "#1c1209" : "#7a5a36", dark = night ? "#0e0804" : "#4a3420", hull = night ? "#060b12" : "#3a2347";
    var posts = [[120, 700], [250, 676], [380, 654], [500, 634], [600, 618]].map(function (p, i) { return rect(p[0], p[1] - 56, 18 - i * 2, 160, dark) + rect(p[0] - 3, p[1] - 62, 24 - i * 2, 9, wood); }).join("");
    return (night ? sky("scDkN", NIGHT) + stars(40, 19, 320) + moon(420, 150, 36) : sky("scDkD", [[0, "#4fa8d0"], [0.6, "#c4e4ea"]]) + g('<ellipse cx="300" cy="110" rx="90" ry="16"/><ellipse cx="660" cy="80" rx="70" ry="14"/>', 'fill="#fff" opacity=".85" class="cloud"') + gull(300, 230, 0.9) + gull(350, 200, 0.7)) +
      rect(0, 486, 820, 330, night ? "#0f2b3d" : "#2c8fb0") + glitter(night ? 420 : 500, 494, 640, night ? "#e4e6da" : "#e8f6fa", 0.8) + at(660, 560, 1.5, furled(hull, night ? "#0b1620" : "#d9c69c")) + at(250, 500, 0.5, night ? sloop("#07101a", "#1b3646", 1) : pirates ? pirateSloop(BRIGHT) : frigate("#4a3358", "#f4ead2", "#d9a92a", "#d9a92a"), pirates) + swell(600, night ? "#0b2131" : "#257f9e", 0.9, "surf slow", 7) +
      path("M0 730L640 588H700L820 640V700L300 800H0Z", wood) + scatter(12, 5, function (a, b, i) { return path("M" + (40 + i * 54) + " " + (724 - i * 12) + "L" + (150 + i * 58) + " 800", "none", ' stroke="' + dark + '" stroke-width="3"'); }) + path("M0 730L640 588H700V596L0 746Z", dark, ' opacity=".6"') + posts + at(430, 712, 1.1, crate(night ? "#3a2614" : "#b08a56", night ? "#1c1209" : "#7a5a36")) + at(500, 722, 1, barrel(night ? "#3a2614" : "#8a5f38", night ? "#1c1209" : "#4a321c")) + at(476, 664, 0.8, crate(night ? "#33210f" : "#a07c4a", night ? "#1c1209" : "#6a4c2c")) +
      (night ? at(262, 640, 1.1, lantern()) + at(610, 580, 0.8, lantern()) : "") + at(350, 742, 1.25, path("M-13 0V-36L-16 -70Q0 -84 16 -70L13 -36V0H3V-32H-3V0Z", night ? "#0b0f15" : "#c4372a") + '<circle cx="0" cy="-90" r="10" fill="' + (night ? "#10151c" : "#8a5a3c") + '"/>' + path("M-20 -94H20L10 -108H-10Z", night ? "#070a0f" : "#2a1d2a")) + g('<path d="M700 600q30 20 24 50q-4 22 -30 16" />', 'fill="none" stroke="' + (night ? "#6b5636" : "#c8a870") + '" stroke-width="6"');
  }
  function shelves(c) {
    return [250, 350, 450].map(function (y, k) { return rect(330, y, 490, 12, c) + scatter(9, k * 7 + 3, function (a, b, i) { var x = 352 + i * 52, t = (i + k) % 4; return at(x, y, 1, t === 0 ? path("M-9 0V-28L-4 -34V-46H4V-34L9 -28V0Z", i % 2 ? "#2f4a3a" : "#4a2a1a") : t === 1 ? path("M-16 0V-30H16V0Z", "#4a331c") + rect(-16, -24, 32, 5, "#2a180c") : t === 2 ? path("M-14 0C-20 -14 -14 -28 -6 -30H6C14 -28 20 -14 14 0Z", "#8a6e44") : path("M-10 0V-22H10V0Z", "#6b4a2a") + '<ellipse cx="0" cy="-22" rx="10" ry="4" fill="#8a6e44"/>'); }); }).join("");
  }
  function scales(x, y) { return at(x, y, 1.1, path("M-3 0V-96H3V0ZM-22 0H22V-7H-22ZM-58 -92H58V-87H-58Z", "#c9973a") + '<path d="M-56 -88L-76 -40M-56 -88L-36 -40M56 -88L36 -34M56 -88L76 -34" stroke="#c9973a" stroke-width="2"/>' + path("M-80 -40H-32Q-40 -24 -56 -24T-80 -40ZM32 -34H80Q72 -18 56 -18T32 -34Z", "#e0b04e")); }
  function smoke() { return g('<circle cx="330" cy="640" r="150"/><circle cx="520" cy="560" r="190"/><circle cx="700" cy="640" r="140"/>', 'fill="url(#scSmoke)" class="smokes"'); }
  function embers(n) { return scatter(n, 29, function (a, b, i) { return '<circle class="ember" style="--d:-' + (b * 6).toFixed(1) + "s;animation-duration:" + (4 + a * 4).toFixed(1) + 's" cx="' + Math.round(180 + a * 620) + '" cy="700" r="' + (1.4 + (i % 3) * 0.7).toFixed(1) + '" fill="' + (i % 2 ? "#ffb066" : "#ff7a2a") + '"/>'; }); }

  // ---- Which picture ----
  function keyOf(node, place) {
    var A = PC.ocrAfter, first = PC.node.firstDay(state, node), ruin = node === "ocracoke" && A && A.ruined(state), adm = node === "ocracoke" && A && A.admiralty(state);
    if (!place || place === "ship") return first ? "ocracoke_day" : ruin ? "ocracoke_ruined" : adm ? "ocracoke_admiralty" : DRAW[node] ? node : "hatteras";
    if (place === "stash") return node === "nassau" ? "stash_cave" : "stash";
    if (first && (place === "graveyard" || place === "clerk")) return place + "_day";
    if (place === "graveyard" || place === "admiralty") return place;
    if (place === "clerk") return adm ? "tent" : "clerk";
    if (adm && (place === "tavern" || place === "merchant")) return "tent";
    if (place === "tavern") return "tavern";
    var day = node === "norfolk" || adm;
    if (place === "docks") return first ? "docks_ocracoke_day" : day ? "docks_day" : "docks_night";
    if (place === "merchant") return day ? "merchant_day" : "merchant_night";
    return DRAW[node] ? node : "hatteras";
  }
  // Open air, where the weather shows; the rest are indoors.
  function outdoors(place, k) { return !place || ["ship", "docks", "graveyard", "clerk", "admiralty"].indexOf(place) >= 0 || k === "merchant_day"; }
  UI.scenery = function (node, place) {
    var k = keyOf(node, place), art = PC.data.art.path("node/" + k);
    // The first visit is fair, whatever the season's weather is doing.
    var foul = !PC.node.firstDay(state, node) && outdoors(place, k) && PC.weather && PC.weather.outlook(state, PC.weather.zoneHere(state)) === "Foul";
    // The page is redrawn at every press: --t keeps the movement where it was.
    return '<div class="scenery sc-' + k + '" style="--t:-' + (performance.now() / 1000).toFixed(2) + 's" aria-hidden="true">' +
      (art ? '<img src="' + assetUrl(art) + '" alt="">' : '<svg viewBox="0 0 820 800" preserveAspectRatio="xMidYMid slice">' + LIGHTS + DRAW[k]() + "</svg>") +
      (foul ? '<div class="rain"></div><div class="flash"></div>' : "") + "</div>";
  };
  UI.sceneryKeys = Object.keys(DRAW);
  UI.outdoors = outdoors;
  UI.sceneryKey = keyOf;
  // The pieces, for the scenes' pictures and backdrops (js/ui_backdrops.js).
  UI.kit = { sky: sky, rect: rect, path: path, g: g, at: at, scatter: scatter, stars: stars, moon: moon, glitter: glitter, swell: swell, sloop: sloop, frigate: frigate, furled: furled,
    palm: palm, shack: shack, fire: fire, oats: oats, barrel: barrel, crate: crate, lantern: lantern, tent: tent, gull: gull, embers: embers, LIGHTS: LIGHTS, BRIGHT: BRIGHT, GREY: GREY, hut: hut, pirateSloop: pirateSloop, person: person, coldFire: coldFire, clouds: clouds, shoreDay: shoreDay, sunk: sunk, NIGHT: NIGHT, DRAW: DRAW };
})();
