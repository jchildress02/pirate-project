/* Pirate Chronicle — drawing the screen: what's behind a scene.
 *
 * Art Overhaul Build Plan, PR 6. Two kinds, both drawn in code and moving a
 * little:
 *   a backdrop   behind an everyday scene's centered column: 1440 × 900, with
 *                its subjects at the two edges and nothing in the middle
 *   a picture    beside a setpiece's words, laid out like a town's (820 × 800);
 *                the art list's "plate/<name>" takes its spot once it's ready
 *
 *   UI.sceneArt(state)   { kind: "picture" | "backdrop", html } for the screen
 *
 * Which scene has a picture is PC.data.art.scenePlate (content/art.js).
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});
  var UI = PC.ui;
  var state; UI.follow(function (s) { state = s; });
  var K = UI.kit, assetUrl = UI.assetUrl;
  var rect = K.rect, path = K.path, g = K.g, at = K.at, scatter = K.scatter, swell = K.swell, sloop = K.sloop, frigate = K.frigate,
    furled = K.furled, palm = K.palm, shack = K.shack, fire = K.fire, barrel = K.barrel, crate = K.crate, lantern = K.lantern, tent = K.tent;

  // A wide sky (the kit's is 820 across), stars and swells over the full width.
  function wideSky(id, stops) {
    return '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1">' + stops.map(function (s) { return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"/>'; }).join("") + '</linearGradient></defs><rect width="1440" height="900" fill="url(#' + id + ')"/>';
  }
  function wideStars(n, seed, y) { return g(scatter(n, seed, function (a, b, i) { return '<circle class="tw' + (i % 3) + '" cx="' + Math.round(a * 1440) + '" cy="' + Math.round(b * y) + '" r="' + (0.8 + (i % 4) * 0.3).toFixed(1) + '"/>'; }), 'fill="#e9ecdf"'); }
  function wide(y, col, op, cls, amp) { return '<g transform="scale(1.8 1)">' + swell(y, col, op, cls, amp).replace("V830", "V930") + "</g>"; }
  function puff(x, y, r, col, op, cls) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + col + '" opacity="' + op + '"' + (cls ? ' class="' + cls + '"' : "") + "/>"; }

  // People, in outline.
  function man(col, hat, extra) { return path("M-13 0V-36L-16 -70Q0 -84 16 -70L13 -36V0H3V-32H-3V0Z", col) + '<circle cx="0" cy="-90" r="10" fill="' + col + '"/>' + path("M-20 -94H20L10 -108H-10Z", hat || col) + (extra || ""); }
  function marine(coat, dark, face) { return path("M-12 0V-34L-15 -68Q0 -80 15 -68L12 -34V0H3V-30H-3V0Z", coat) + rect(-15, -40, 30, 5, dark) + '<circle cx="0" cy="-84" r="9" fill="' + face + '"/>' + path("M-16 -88H16L9 -100H-9Z", dark) + path("M18 -30L30 -112", "none", ' stroke="' + dark + '" stroke-width="4"'); }
  function pine(h, c) { return rect(-h * 0.03, -h, h * 0.06, h, c) + [0.3, 0.48, 0.66, 0.84].map(function (k, i) { var w = h * (0.2 - i * 0.036); return path("M" + -w + " " + -h * k + "Q0 " + -h * (k + 0.06) + " " + w + " " + -h * k + "L0 " + -h * (k + 0.24) + "Z", c); }).join(""); }
  function oak(s, c) { return path("M-26 0C-14 -90 -40 -150 -96 -196L-80 -206C-36 -176 -14 -160 -4 -196C-8 -236 -30 -262 -52 -280L-40 -290C-8 -262 8 -240 12 -206C30 -190 62 -206 92 -238L104 -228C76 -186 38 -150 28 -110C22 -70 26 -30 36 0Z", c) + g('<ellipse cx="-96" cy="-226" rx="84" ry="46"/><ellipse cx="0" cy="-296" rx="110" ry="56"/><ellipse cx="104" cy="-244" rx="78" ry="44"/>', 'fill="' + c + '"') + g('<path d="M-130 -196q-8 40 4 74M-70 -190q6 44 -4 84M40 -250q8 40 -2 78M120 -210q-6 40 4 70"/>', 'class="sway" fill="none" stroke="' + c + '" stroke-width="6"'); }
  function cannon(c, w) { return path("M-46 -34L44 -46L46 -30L-44 -14Z", c) + '<circle cx="-46" cy="-24" r="12" fill="' + c + '"/><circle cx="-26" cy="-10" r="14" fill="' + w + '"/><circle cx="14" cy="-10" r="14" fill="' + w + '"/>' + rect(-40, -20, 66, 9, w); }
  function bags(n, c, d) { var o = ""; for (var r = 0; r < 3; r++) for (var i = 0; i < n - r; i++) o += '<ellipse cx="' + (i * 40 + r * 20) + '" cy="' + (-10 - r * 17) + '" rx="22" ry="10" fill="' + ((i + r) % 2 ? c : d) + '"/>'; return o; }
  function burst(d) { return '<g class="shot" style="--d:-' + d + 's"><circle r="70" fill="url(#scWarm)"/><circle r="13" fill="#ffd9a0"/></g>'; }
  function splash(c) { return path("M-16 0C-20 -40 -10 -80 -4 -110C0 -80 4 -90 8 -124C10 -86 20 -44 16 0Z", c, ' opacity=".7"'); }
  function rowboat(coat, dark) { return path("M-70 -12H72C64 8 52 14 44 14H-46C-58 12 -66 2 -70 -12Z", dark) + [-46, -22, 2, 26, 50].map(function (x) { return path("M" + (x - 9) + " -10V-32Q" + x + " -42 " + (x + 9) + " -32V-10Z", coat) + '<circle cx="' + x + '" cy="-44" r="7" fill="#7a5a48"/>' + path("M" + (x - 11) + " -47H" + (x + 11) + "L" + (x + 6) + " -56H" + (x - 6) + "Z", dark); }).join("") + path("M-30 -6L-52 26M10 -6L-10 26M44 -6L26 26", "none", ' stroke="' + dark + '" stroke-width="4"'); }
  function skullLantern() { return path("M0 -90V0", "none", ' stroke="#120805" stroke-width="3"') + '<circle cy="22" r="130" fill="url(#scWarm)" class="glow"/>' + path("M0 0C-20 0 -27 13 -27 27C-27 39 -20 42 -18 51H18C20 42 27 39 27 27C27 13 20 0 0 0Z", "#e6d8b8") + '<ellipse cx="-10" cy="27" rx="7" ry="8" fill="#ffb347" class="lamp"/><ellipse cx="10" cy="27" rx="7" ry="8" fill="#ffb347" class="lamp"/>' + path("M-4 39L0 33L4 39Z", "#3a2010") + path("M-9 47V51M-3 47V51M3 47V51M9 47V51", "none", ' stroke="#3a2010" stroke-width="2"'); }
  function sconce() { return '<circle cx="54" cy="44" r="170" fill="url(#scWarm)" class="glow"/>' + path("M10 120H60C80 120 80 90 60 90C48 90 48 104 58 104M10 80V160", "none", ' stroke="#120608" stroke-width="5"') + rect(48, 56, 18, 34, "#e6d8b8") + '<g class="flames"><ellipse cx="57" cy="44" rx="7" ry="13" fill="#ffc760"/></g>'; }
  function shelf(seed) { return rect(0, 0, 250, 11, "#120a05") + scatter(7, seed, function (a, b, i) { var x = 22 + i * 34, t = (i + seed) % 3; return at(x, 0, 1.1, t === 0 ? path("M-9 0V-28L-4 -34V-46H4V-34L9 -28V0Z", "#0c0704") + rect(-6, -26, 3, 20, "#f0c46a", ' opacity=".35"') : t === 1 ? path("M-14 0V-28Q0 -38 14 -28V0Z", "#0c0704") : path("M-10 0V-22H10V0Z", "#0c0704") + path("M10 -18Q20 -12 10 -5", "none", ' stroke="#0c0704" stroke-width="3"')); }); }

  var OCEAN = [[0, "#03060c"], [0.46, "#0b1d2e"], [0.64, "#1c4055"]], STORM = [[0, "#080b0e"], [0.45, "#1d252c"], [0.66, "#46525c"]];

  // ---- The backdrops ----
  var WIDE = {
    tavern: function () {
      var wall = function (x0) { return scatter(6, 4, function (a, b, i) { return rect(x0 + i * 62, 0, 58, 900, i % 2 ? "#2a180c" : "#33200f") + rect(x0 + i * 62 + 8 + a * 36, 0, 2, 900, "#1a0d06"); }); };
      return rect(0, 0, 1440, 900, "#140b06") + wall(0) + wall(1068) + rect(372, 0, 696, 900, "#1a0f08") + rect(0, 74, 1440, 12, "#0d0603") + at(60, 330, 1, sconce()) + at(1380, 330, 1, sconce(), 1) + g(at(1190, 176, 1.05, skullLantern()), 'class="swing" style="transform-origin:1190px 86px"') +
        at(26, 640, 1, shelf(1)) + at(1164, 640, 1, shelf(2)) + at(110, 890, 1.7, barrel("#4a2c17", "#8a6426")) + at(230, 896, 1.35, barrel("#3e2412", "#8a6426")) + at(1330, 890, 1.7, barrel("#4a2c17", "#8a6426")) +
        g('<circle cx="340" cy="760" r="190"/><circle cx="720" cy="830" r="260"/><circle cx="1080" cy="780" r="200"/>', 'fill="url(#scSmoke)" class="smokes"');
    },
    beach: function () { return shoreNight(true); },
    // Ocracoke's first visit, by day (Menu Design Rulings 5a).
    beach_day: function () {
      var c = K.BRIGHT;
      return wideSky("bdBcD", c.sky) + K.clouds([[230, 130, 130, 22], [310, 112, 76, 24], [1210, 150, 150, 24], [1120, 250, 100, 14], [700, 80, 90, 12]]) + K.gull(270, 270, 1) + K.gull(330, 240, 0.8) + K.gull(1150, 330, 0.9) + path("M0 540Q200 512 420 532T840 526T1440 536V570H0Z", c.land) + rect(0, 552, 1440, 180, c.sea) + at(1130, 0, 1, g(K.glitter(0, 560, 684, "#f0fafc", 0.7))) + at(1230, 604, 1.25, K.pirateSloop(c, "#4a2c1c"), 1) + at(320, 574, 0.7, K.pirateSloop(c)) + at(980, 560, 0.4, sloop("#5a3420", c.sail), 1) +
        wide(692, c.foam, 1, "surf", 6) + path("M0 716C300 690 560 700 820 718S1260 730 1440 714V900H0Z", c.sand) + path("M0 790C260 766 560 780 780 796S1240 806 1440 790V900H0Z", c.sand2) + at(150, 744, 1.3, K.hut(c, 0)) + at(310, 738, 0.95, K.hut(c, 2, 1)) + at(1230, 818, 1.3, K.coldFire(c)) + at(1322, 842, 1, barrel("#8a5f38", "#4a321c")) + at(1160, 836, 1.35, K.person("#1f7a86", "#8a5a3c")) + at(1290, 830, 1.35, K.person("#c4372a", "#c99c77")) + at(40, 774, 1.6, palm(c.palm)) + at(1396, 774, 1.7, palm(c.palm), 1) + at(90, 880, 1.4, K.oats(c.oat));
    },
    grave_day: function () {
      return wideSky("bdGrD", K.BRIGHT.sky) + K.clouds([[260, 120, 130, 20], [1180, 160, 150, 22], [700, 90, 90, 12]]) + K.gull(250, 250, 1) + K.gull(1160, 300, 0.9) + rect(0, 556, 1440, 350, K.BRIGHT.sea) + at(1130, 0, 1, g(K.glitter(0, 566, 660, "#f0fafc", 0.7))) + K.sunk(330, 596, 0.7, -12, 1, "#7e6c58") + K.sunk(1120, 592, 0.7, 9, 0, "#7e6c58") + K.sunk(150, 640, 1.5, 11, 1, "#5a422f") + K.sunk(1300, 640, 1.6, -9, 0, "#5a422f") + wide(676, "#2388a6", 0.9, "surf slow", 8) + wide(752, "#3eaab6", 0.92, "surf", 10) + wide(812, "#c6e6e8", 1, "surf", 6) + path("M0 836C260 806 560 818 780 834S1240 846 1440 828V900H0Z", K.BRIGHT.sand) + at(1240, 884, 1.2, tent("#f6eedb", "#d3c29c", "#6a5136")) + at(180, 890, 1.1, barrel("#8a5f38", "#4a321c"));
    },
    // A spit of sand with nobody on it.
    isle: function () { return shoreNight(false); },
    ruin: function () {
      return wideSky("bdRui", [[0, "#070304"], [0.45, "#2a0a08"], [0.66, "#7a2413"]]) + path("M140 540C110 420 190 340 150 220S210 60 170 0H330C290 120 350 200 310 320S360 460 320 540Z", "#120708", ' opacity=".75" class="smokecol"') + path("M1130 540C1100 440 1180 380 1150 280S1210 100 1190 0H1330C1300 130 1350 220 1310 330S1340 470 1310 540Z", "#120708", ' opacity=".7" class="smokecol"') + rect(0, 552, 1440, 180, "#2a0c0c") + wide(692, "#c98a6a", 0.35, "surf", 6) + path("M0 716C300 690 560 700 820 718S1260 730 1440 714V900H0Z", "#4a2f22") + path("M0 790C260 766 560 780 780 796S1240 806 1440 790V900H0Z", "#2c1a14") +
        [[150, 740, 1.3], [310, 746, 0.9], [1180, 752, 1.2], [1340, 746, 1]].map(function (p) { return at(p[0], p[1], p[2], path("M-52 0V-44L-40 -56L-34 -30L-22 -62L-10 -24L6 -58L12 -20L30 -48L52 -30V0Z", "#0a0505") + path("M-60 -36L40 -84L44 -78L-56 -30Z", "#0e0707")); }).join("") + at(230, 800, 0.9, fire()) + at(1260, 810, 0.9, fire()) + g(K.embers(12)) + at(620, 60, 1, K.embers(12));
    },
    harbor: function () {
      var dock = function (f) { return at(f ? 1440 : 0, 0, 1, path("M0 760L330 700V716L0 790Z", "#7a5a36") + path("M0 776L330 712V724L0 900Z", "#5a4026") + [40, 150, 260].map(function (x, i) { return rect(x, 690 - i * 14, 20, 200, "#4a3420") + rect(x - 4, 682 - i * 14, 28, 10, "#8a6a42"); }).join(""), f); };
      return wideSky("bdHar", [[0, "#7cc0da"], [0.62, "#dcecea"]]) + g('<ellipse cx="180" cy="150" rx="120" ry="22"/><ellipse cx="260" cy="130" rx="70" ry="24"/><ellipse cx="1250" cy="120" rx="130" ry="24"/><ellipse cx="1180" cy="230" rx="90" ry="14"/>', 'fill="#fff" opacity=".9" class="cloud"') + K.gull(250, 260, 1) + K.gull(310, 230, 0.8) + K.gull(1180, 330, 0.9) + path("M0 560Q160 526 420 552T1000 552T1440 540V580H0Z", "#7fb089") + rect(0, 566, 1440, 340, "#4a9db8") + at(1230, 604, 1.25, frigate("#3a2347", "#f7efda", "#d9a92a", "#d9a92a")) + at(170, 600, 1.05, furled("#4a3358", "#c9b48a")) + wide(660, "#3f90ab", 0.9, "surf slow", 8) + dock() + dock(1) + at(120, 762, 1.2, crate("#b08a56", "#7a5a36")) + at(200, 752, 1.05, barrel("#8a5f38", "#4a321c")) + at(1300, 760, 1.3, man("#1f7a86", "#2a1d2a")) + at(1380, 772, 1.2, crate("#b08a56", "#7a5a36"));
    },
    office: function () {
      var win = function (x) { return rect(x - 16, 84, 232, 460, "#a9804a") + rect(x, 100, 200, 430, "#a8d8e8") + rect(x, 380, 200, 150, "#5aa6bf") + at(x + 110, 404, 0.42, frigate("#3a2347", "#f7efda", "#d9a92a", "#d9a92a")) + path("M" + (x + 100) + " 100V530M" + x + " 210H" + (x + 200) + "M" + x + " 320H" + (x + 200) + "M" + x + " 430H" + (x + 200), "none", ' stroke="#f7efda" stroke-width="8"') + path("M" + (x - 34) + " 70H" + (x + 40) + "C" + (x + 34) + " 240 " + (x - 6) + " 330 " + (x - 40) + " 380V560H" + (x - 50) + "V70Z", "#b04a3a", ' class="sway"') + path("M" + (x + 234) + " 70H" + (x + 160) + "C" + (x + 166) + " 240 " + (x + 206) + " 330 " + (x + 240) + " 380V560H" + (x + 250) + "V70Z", "#b04a3a", ' class="sway"') + rect(x - 60, 58, 320, 16, "#7a5426"); };
      return rect(0, 0, 1440, 900, "#ecdcb8") + rect(0, 600, 1440, 220, "#c9a46a") + scatter(12, 3, function (a, b, i) { return rect(i * 124 + 14, 628, 96, 160, "#b8925a") + rect(i * 124 + 22, 636, 80, 144, "#d0ac72"); }) + rect(0, 590, 1440, 14, "#a57d44") + rect(0, 820, 1440, 80, "#a8804c") + win(76) + win(1166) + path("M76 530L-60 900H360L276 530Z", "#fff6d8", ' opacity=".28"') + path("M1166 530L1080 900H1500L1366 530Z", "#fff6d8", ' opacity=".28"') +
        // A globe, ledgers, and an armchair.
        at(120, 850, 1.3, path("M-40 0L-8 -60H8L40 0H26L0 -44L-26 0Z", "#5a3a1e") + '<circle cx="0" cy="-104" r="48" fill="#6fa8b4"/>' + path("M-30 -130C-10 -146 6 -136 2 -122C-6 -110 -22 -112 -26 -98C-36 -104 -38 -120 -30 -130ZM10 -106C26 -112 42 -100 38 -86C28 -74 16 -84 12 -92Z", "#c9b06a") + path("M-54 -104A54 54 0 0 0 54 -104", "none", ' stroke="#7a5426" stroke-width="6"')) + at(250, 856, 1, [0, 1, 2, 3, 4].map(function (i) { return rect(-44 + (i % 2) * 8, -22 * (i + 1), 88, 20, ["#8a3a2e", "#3f6f7a", "#7a5a2e", "#5a4a72", "#8a3a2e"][i]) + rect(38 + (i % 2) * 8, -22 * (i + 1) + 3, 5, 14, "#f7efda"); }).join("")) +
        at(1300, 866, 1.25, path("M-90 0V-90Q-90 -120 -66 -118V-180Q0 -230 66 -180V-118Q90 -120 90 -90V0H72V-14H-72V0Z", "#3f7f8f") + path("M-60 -56H60V-24H-60Z", "#59a0b0") + path("M-58 -72V-170Q0 -212 58 -170V-72Z", "#4c90a0"));
    },
    // Key's office late in the evening (Reporting to Key after a defeat): the same room by candlelight.
    office_night: function () {
      return WIDE.office().replace(/#a8d8e8/g, "#0b1d2e").replace(/#5aa6bf/g, "#0f2b3d").replace(/#fff6d8/g, "#1a0d05") + rect(0, 0, 1440, 900, "#1a0d05", ' opacity=".62"') +
        [[250, 740], [1180, 760]].map(function (p) { return '<circle cx="' + p[0] + '" cy="' + (p[1] - 50) + '" r="300" fill="url(#scWarm)" class="glow"/>' + at(p[0], p[1], 1.1, path("M-10 0H10V-34H-10Z", "#e6d8b8") + '<g class="flames"><ellipse cx="0" cy="-44" rx="5" ry="11" fill="#ffc760"/></g>'); }).join("");
    },
    grave: function () {
      var mast = function (x, y, h, r) { return '<g transform="translate(' + x + " " + y + ") rotate(" + r + ')">' + rect(-5, -h, 10, h, "#0a0614") + rect(-60, -h * 0.8, 120, 6, "#0a0614", ' transform="rotate(8)"') + rect(-42, -h * 0.55, 84, 5, "#0a0614", ' transform="rotate(-6)"') + path("M4 " + -h * 0.78 + "l54 12l-10 70l-18 -26l-8 40l-18 -50Z", "#2b1f42", ' class="sway"') + "</g>"; };
      return wideSky("bdGrv", [[0, "#06030f"], [0.42, "#1f0f38"], [0.64, "#4b2a70"]]) + wideStars(50, 21, 340) + K.moon(1200, 170, 44, "#efe2fb") + rect(0, 556, 1440, 350, "#1a0f30") + at(1200, 0, 1, g(K.glitter(0, 566, 720, "#e6cff6", 0.7))) + mast(90, 640, 400, -9) + mast(230, 610, 290, 11) + mast(330, 600, 170, -16) + mast(1130, 604, 220, 14) + mast(1250, 630, 320, -7) + mast(1380, 650, 430, 9) + path("M0 660C60 620 200 616 300 650L280 690H20Z", "#0a0614") + path("M1150 664C1240 620 1380 624 1440 650V700H1180Z", "#0a0614") + wide(672, "#241640", 0.92, "surf slow", 8) + wide(752, "#160c2a", 0.95, "surf", 11) + path("M0 836C260 806 560 818 780 834S1240 846 1440 828V900H0Z", "#3a2c4a") + scatter(16, 13, function (a, b, i) { return '<circle class="fly" style="--d:-' + (i * 0.7).toFixed(1) + 's" cx="' + Math.round(a < 0.5 ? a * 660 : 1100 + (a - 0.5) * 660) + '" cy="' + Math.round(560 + b * 260) + '" r="2.8" fill="#f4d27a"/>'; }) + at(1180, 868, 1.1, lantern()) + g('<ellipse cx="300" cy="640" rx="620" ry="34"/><ellipse cx="1140" cy="700" rx="560" ry="30"/>', 'fill="#c9b6e6" opacity=".10" class="fog"');
    },
    sea: function () {
      return wideSky("bdSea", OCEAN) + wideStars(70, 31, 420) + K.moon(210, 170, 44) + g('<ellipse cx="1180" cy="330" rx="300" ry="20"/><ellipse cx="260" cy="380" rx="260" ry="16"/>', 'fill="#0a1824" opacity=".7" class="cloud"') + rect(0, 560, 1440, 350, "#0f2b3d") + at(210, 0, 1, g(K.glitter(0, 568, 780, "#e4e6da", 0.6))) + g(at(1250, 640, 1.35, frigate("#0a1b28", "#7f9aa2")), 'class="ride"') + wide(664, "#0b2131", 0.92, "surf slow", 10) + wide(740, "#0a1c2a", 0.95, "surf", 13) + wide(826, "#071622", 0.97, "surf slow", 16);
    },
    storm: function () {
      return wideSky("bdSto", STORM) + g('<ellipse cx="200" cy="120" rx="360" ry="90"/><ellipse cx="700" cy="70" rx="420" ry="80"/><ellipse cx="1240" cy="130" rx="380" ry="96"/>', 'fill="#0a0d10" opacity=".8" class="cloud"') + '<path class="bolt" d="M1210 60L1170 190L1206 184L1150 330L1222 172L1190 178L1240 60Z" fill="#cfe9ff"/>' + rect(0, 560, 1440, 350, "#123040") + g(at(1230, 650, 1.3, '<g transform="rotate(-11)">' + furled("#0a0f13", "#2a3138") + "</g>"), 'class="ride rough"') + '<g transform="scale(1.8 1)">' + swell(640, "#1c4152", 0.95, "surf", 26).replace("V830", "V930") + swell(645, "#c9dbe0", 0.22, "surf", 26) + swell(730, "#12303f", 0.96, "surf slow", 34).replace("V830", "V930") + swell(820, "#0a2029", 0.98, "surf", 40).replace("V830", "V930") + "</g>";
    },
    // The woods behind Ocracoke, for the land battle there.
    thicket: function () {
      var trees = function (x0, f) { return [[20, 640, 560], [120, 620, 440], [230, 612, 500], [330, 604, 380]].map(function (t) { return at(f ? 1440 - t[0] : t[0], t[1], 1, pine(t[2], "#1c0c0a")); }).join("") + at(f ? 1370 : 70, 790, 1.7, oak(1, "#090405"), f); };
      return wideSky("bdThk", [[0, "#050304"], [0.5, "#1f0c0a"], [0.8, "#4a1a12"]]) + trees(0) + trees(0, 1) + path("M0 640Q360 600 720 624T1440 616V900H0Z", "#1a0c08") + g('<ellipse cx="300" cy="640" rx="520" ry="44"/><ellipse cx="1140" cy="620" rx="500" ry="40"/>', 'fill="#c98a6a" opacity=".12" class="fog"') + path("M0 780Q360 744 720 770T1440 756V900H0Z", "#0c0605");
    },
    cell: function () {
      var wall = scatter(70, 9, function (a, b, i) { var r = Math.floor(i / 10), c = i % 10; return rect(c * 150 - (r % 2 ? 75 : 0) + 4, r * 118 + 4, 142, 110, ["#1c2329", "#20282f", "#192026"][(i * 7) % 3], ' rx="8"'); });
      return rect(0, 0, 1440, 900, "#0d1216") + wall + path("M150 130L-80 900H560L330 130Z", "#cfe0ea", ' opacity=".07" class="lamp"') + rect(140, 90, 200, 190, "#0a0d10") + rect(152, 102, 176, 166, "#5b7486") + K.moon(280, 150, 22) + [180, 220, 260, 300].map(function (x) { return rect(x - 5, 96, 10, 180, "#07090b"); }).join("") + rect(146, 176, 188, 10, "#07090b") +
        // The door, its grille and chains, and a torch beyond it.
        rect(1150, 210, 230, 610, "#0a0705") + rect(1162, 222, 206, 598, "#33200f") + [1162, 1214, 1266, 1318].map(function (x) { return rect(x, 222, 4, 598, "#1a0f07"); }).join("") + rect(1162, 300, 206, 18, "#101417") + rect(1162, 690, 206, 18, "#101417") + rect(1218, 350, 94, 90, "#ffb14a", ' class="lamp" opacity=".75"') + [1236, 1262, 1288].map(function (x) { return rect(x, 350, 8, 90, "#0a0d10"); }).join("") + '<circle cx="1265" cy="395" r="230" fill="url(#scWarm)" class="glow"/>' + rect(1340, 520, 18, 40, "#101417") +
        path("M0 820H1440V900H0Z", "#0a0e11") + g(scatter(60, 5, function (a, b) { var x = a * 360, y = 836 + b * 44; return '<path d="M' + x.toFixed(0) + " " + y.toFixed(0) + "l" + (20 + b * 30).toFixed(0) + " " + (-14 + a * 20).toFixed(0) + '"/>'; }), 'stroke="#8a7644" stroke-width="3" opacity=".8"') + g('<path d="M60 420q-12 60 10 110t0 90"/><circle cx="66" cy="640" r="20"/><path d="M110 420q12 50 -6 96t4 80"/><circle cx="110" cy="614" r="20"/>', 'fill="none" stroke="#5a656e" stroke-width="7" stroke-dasharray="14 5"') + rect(1040, 800, 70, 44, "#3a2614") + rect(1034, 792, 82, 12, "#5a3a20");
    },
    // The title: a ship in fog under the moon (the art list's ui/title replaces it).
    title: function () {
      var sail = function (x, y1, y2, a, b) { return path("M" + (x - a) + " " + y1 + "Q" + x + " " + (y1 + 7) + " " + (x + a) + " " + y1 + "C" + (x + b + 26) + " " + (y1 + (y2 - y1) * 0.35) + " " + (x + b + 24) + " " + (y1 + (y2 - y1) * 0.75) + " " + (x + b) + " " + y2 + "Q" + (x + 10) + " " + (y2 - 20) + " " + (x - b) + " " + y2 + "C" + (x - b + 16) + " " + (y1 + (y2 - y1) * 0.7) + " " + (x - a + 14) + " " + (y1 + (y2 - y1) * 0.35) + " " + (x - a) + " " + y1 + "Z", "url(#ttSail)", ' stroke="#6f8d99" stroke-opacity=".5" stroke-width="1.4"') + rect(x - a - 8, y1 - 3, a * 2 + 16, 4, "#070d14"); };
      var mast = function (x, h, k) { return rect(x - 4, -h, 8, h - 50, "#070d14") + sail(x, -h + 26 * k, -h + 96 * k, 34 * k, 48 * k) + sail(x, -h + 104 * k, -h + 198 * k, 54 * k, 68 * k) + sail(x, -h + 208 * k, -84, 72 * k, 80 * k) + path("M" + (x - 46) + " -60L" + x + " " + (-h + 90) + "L" + (x + 46) + " -60M" + (x - 26) + " -60L" + x + " " + (-h + 90) + "L" + (x + 26) + " -60", "none", ' stroke="#070d14" stroke-width="1.4" opacity=".8"'); };
      var ship = path("M276 -82L410 -146L412 -140L284 -70Z", "#070d14") + path("M396 -136L166 -300L212 -98ZM346 -114L160 -210L196 -86Z", "url(#ttSail)", ' stroke="#6f8d99" stroke-opacity=".45" stroke-width="1.3"') + path("M-162 -200L-262 -176L-282 -92L-168 -84Z", "url(#ttSail)", ' stroke="#6f8d99" stroke-opacity=".45" stroke-width="1.3"') +
        path("M404 -142L146 -366L-6 -424L-160 -346L-280 -110", "none", ' stroke="#070d14" stroke-width="1.6"') + mast(-160, 346, 0.84) + mast(-10, 430, 1) + mast(146, 372, 0.88) +
        path("M-10 -430C10 -442 28 -424 54 -434V-398C30 -390 14 -406 -10 -396Z", "#05080d", ' class="flagfly"') +
        path("M-292 -112L-262 -106L-250 -78L-112 -62L124 -60L240 -74L290 -90C274 -42 250 -6 214 14H-236C-264 -20 -284 -64 -292 -112Z", "#070d14") + path("M-268 -78L-112 -44L126 -42L258 -58", "none", ' stroke="#3b5866" stroke-width="2" opacity=".7"') + [-214, -172, -128, -84, -40, 4, 48, 92, 136, 180].map(function (x) { return rect(x, -34, 15, 13, "#010306", ' stroke="#2b4450" stroke-width="1.5"'); }).join("") +
        [-282, -268, -254].map(function (x, i) { return rect(x, -92 + i * 3, 9, 12, "#ffcf73", ' class="lamp"'); }).join("") + '<circle cx="-296" cy="-124" r="70" fill="url(#scWarm)" class="glow"/><circle cx="-296" cy="-124" r="6" fill="#ffe0a0" class="lamp"/>';
      var fog = function (cx, cy, rx, ry, o, late) { return '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry + '" fill="url(#ttFog)" opacity="' + o + '" class="fog" style="--d:-' + late + 's"/>'; };
      return '<defs><linearGradient id="ttSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#02050a"/><stop offset=".55" stop-color="#0d2233"/><stop offset=".67" stop-color="#17374a"/><stop offset=".675" stop-color="#0c2030"/><stop offset="1" stop-color="#03070d"/></linearGradient><linearGradient id="ttSail" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#101f2c"/><stop offset=".7" stop-color="#24404f"/><stop offset="1" stop-color="#47626e"/></linearGradient><radialGradient id="ttFog"><stop offset="0" stop-color="#c4dbe0"/><stop offset="1" stop-color="#c4dbe0" stop-opacity="0"/></radialGradient></defs>' +
        rect(0, 0, 1440, 900, "url(#ttSky)") + wideStars(60, 17, 420) + '<circle cx="1180" cy="180" r="330" fill="url(#scMoon)"/><circle cx="1180" cy="180" r="58" fill="#eef0e4"/><g fill="#000" opacity=".07"><circle cx="1162" cy="168" r="13"/><circle cx="1198" cy="194" r="17"/><circle cx="1190" cy="152" r="7"/></g>' +
        fog(1050, 470, 620, 110, 0.2, 9) + g(scatter(24, 5, function (a, b, i) { var w = 34 + i * 7; return '<rect class="sh' + i % 3 + '" x="' + (1180 - w / 2 + (a - 0.5) * 60).toFixed(0) + '" y="' + (618 + i * 11) + '" width="' + w + '" height="' + (2 + i % 2) + '" rx="1"/>'; }), 'fill="#e4e6da"') +
        '<g class="ride"><g transform="translate(946 668)">' + ship + '</g></g><ellipse cx="946" cy="690" rx="320" ry="20" fill="#02050a" opacity=".7"/>' + fog(820, 640, 560, 70, 0.26, 21) + fog(1180, 730, 640, 100, 0.2, 3) + fog(640, 810, 760, 120, 0.13, 30) + path("M0 742Q90 730 180 742T360 742T540 742T720 742T900 742T1080 742T1260 742T1440 742V900H0Z", "#02060b", ' opacity=".5" class="surf slow"');
    },
    // Below decks: hammocks slung from the beams, barrels, a swinging lantern (the Ship menu).
    hold: function () {
      var ham = function (x, w, c, late) { return '<g class="ride' + (late ? " late" : "") + '">' + path("M" + x + " 150C" + (x + w * 0.25) + " 262 " + (x + w * 0.75) + " 262 " + (x + w) + " 150C" + (x + w * 0.76) + " 222 " + (x + w * 0.24) + " 222 " + x + " 150Z", c) + path("M" + x + " 150C" + (x + w * 0.25) + " 244 " + (x + w * 0.75) + " 244 " + (x + w) + " 150", "none", ' stroke="#6b5434" stroke-width="4"') + "</g>"; };
      return rect(0, 0, 1440, 900, "#1a0f08") + scatter(9, 4, function (a, b, i) { return rect(0, i * 104, 1440, 98, i % 2 ? "#26170b" : "#2c1b0e"); }) + '<ellipse cx="720" cy="330" rx="760" ry="470" fill="url(#scWarm)" opacity=".55" class="glow"/>' + rect(0, 0, 1440, 34, "#0e0704") + rect(0, 128, 1440, 22, "#150b05") + [150, 520, 900, 1270].map(function (x) { return rect(x, 0, 40, 900, "#170c06") + rect(x + 6, 0, 5, 900, "#2a190c"); }).join("") +
        path("M0 0C56 320 56 580 0 900ZM1440 0C1384 320 1384 580 1440 900Z", "#0b0503") + ham(196, 316, "#8a7458") + ham(566, 326, "#77634a", 1) + ham(946, 316, "#6b5a40") + g(at(1130, 214, 1.5, lantern()), 'class="swing" style="transform-origin:1130px 34px"') +
        at(70, 892, 1.9, barrel("#5a3a20", "#2a1a0c")) + at(160, 896, 1.5, barrel("#4a2e18", "#22140a")) + at(1370, 892, 1.9, barrel("#5a3a20", "#2a1a0c")) + at(1282, 896, 1.5, crate("#4a2f1a", "#2a190c")) + at(1300, 826, 1, crate("#573a20", "#2a190c"));
    },
    // The captain's table in the dark, for his own sheet.
    table: function () {
      return rect(0, 0, 1440, 900, "#1c1008") + scatter(12, 6, function (a, b, i) { return rect(i * 122, 0, 118, 900, i % 2 ? "#3a2313" : "#412816") + path("M" + (i * 122 + 20 + a * 60) + " 0Q" + (i * 122 + 60) + " " + (300 + b * 300) + " " + (i * 122 + 30 + b * 60) + " 900", "none", ' stroke="#2a180c" stroke-width="2"'); }) + '<ellipse cx="330" cy="300" rx="620" ry="520" fill="url(#scWarm)" class="glow"/>' +
        at(1296, 760, 1.5, path("M-14 0H14V-60H-14Z", "#e6d8b8") + '<g class="flames"><ellipse cx="0" cy="-76" rx="8" ry="16" fill="#ffc760"/></g><ellipse cx="0" cy="4" rx="38" ry="10" fill="#b8862b"/>') + g(scatter(9, 11, function (a, b, i) { return '<ellipse cx="' + (1130 + a * 150).toFixed(0) + '" cy="' + (790 + b * 74).toFixed(0) + '" rx="17" ry="8" fill="' + (i % 2 ? "#d9a441" : "#f0c46a") + '" stroke="#7a5414" stroke-width="2"/>'; }));
    },
    deck: function () { return deck(false); },
    chest: function () { return deck(true); },
  };
  function shoreNight(town) {
      return wideSky("bdBch", OCEAN) + wideStars(60, 11, 400) + K.moon(1190, 170, 46) + path("M0 540Q200 510 420 532T840 526T1440 536V570H0Z", "#081723") + rect(0, 552, 1440, 180, "#0f2b3d") + at(1190, 0, 1, g(K.glitter(0, 560, 690, "#e4e6da", 0.7))) + (town ? at(1060, 562, 0.8, sloop("#07101a", "#1b3646", 1)) + at(300, 558, 0.55, sloop("#07101a", "#1b3646"), 1) : "") +
        wide(692, "#dfe6da", 0.5, "surf", 6) + path("M0 716C300 690 560 700 820 718S1260 730 1440 714V900H0Z", "#8f7e58") + path("M0 790C260 766 560 780 780 796S1240 806 1440 790V900H0Z", "#66593c") + (town ? at(150, 742, 1.3, shack("#0a0d13", "#05080d", "#ffcf73")) + at(300, 736, 0.9, shack("#0c1118", "#060a10", "#ffb95a"), 1) + at(1230, 812, 1.2, fire()) + at(1330, 838, 0.9, barrel("#2a1a0f", "#140b06")) : at(230, 770, 1, crate("#2a1a0f", "#140b06")) + at(1250, 800, 1, man("#080b10"))) + at(40, 770, 1.6, palm("#04070c")) + at(1392, 770, 1.7, palm("#04070c"), 1) + at(90, 878, 1.4, K.oats("#2e3b2c")) + at(1120, 890, 1.3, K.oats("#2e3b2c"));
  }
  function deck(chest) {
    var rig = function (x, f) { return at(x, 0, 1, rect(-16, 0, 32, 760, "#120b07") + rect(-190, 120, 380, 14, "#120b07") + path("M-186 134H186Q160 240 176 340H-176Q-160 240 -186 134Z", chest ? "#5a4a38" : "#3a2622", ' opacity=".85"') + [0, 1, 2, 3, 4].map(function (i) { return path("M0 60L" + (90 + i * 34) + " 760", "none", ' stroke="#120b07" stroke-width="3"'); }).join("") + [200, 280, 360, 440, 520, 600, 680].map(function (y) { var k = (y - 60) / 700; return path("M" + 90 * k + " " + y + "H" + 226 * k, "none", ' stroke="#120b07" stroke-width="3"'); }).join(""), f); };
    var crowd = function (x0) { return [0, 1, 2, 3, 4].map(function (i) { return at(x0 + i * 62, 806 + (i % 2) * 16, 1.5 + (i % 3) * 0.12, man("#0a0605")); }).join(""); };
    return wideSky("bdDek", chest ? [[0, "#0b0f18"], [0.7, "#2c3446"]] : [[0, "#070304"], [0.7, "#3a1210"]]) + wideStars(40, 27, 420) + rect(0, 600, 1440, 120, chest ? "#101a26" : "#1a0808") + rig(150) + rig(1290, 1) + rect(0, 660, 1440, 14, "#1a100a") + scatter(24, 2, function (a, b, i) { return rect(i * 62 + 8, 674, 12, 60, "#1a100a"); }) + path("M0 730H1440V900H0Z", chest ? "#3a2616" : "#24120c") + [760, 800, 850].map(function (y) { return path("M0 " + y + "H1440", "none", ' stroke="#120a06" stroke-width="4"'); }).join("") + at(330, 560, 1.4, lantern()) + at(1110, 560, 1.4, lantern()) +
      (chest ? at(150, 850, 1.7, path("M-60 0V-40H60V0Z", "#5a3418") + path("M-60 -40L-74 -86H46L60 -40Z", "#6b4020") + path("M-60 -44H60V-36H-60ZM-44 0V-40M44 0V-40", "#d9a441", ' stroke="#d9a441" stroke-width="6"') + scatter(22, 7, function (a, b, i) { return '<ellipse cx="' + (-50 + a * 100).toFixed(0) + '" cy="' + (-44 - b * 14).toFixed(0) + '" rx="9" ry="4" fill="' + (i % 2 ? "#d9a441" : "#f4d27a") + '"/>'; }) + scatter(5, 23, function (a, b, i) { return '<path class="glint" style="--d:-' + i * 0.9 + 's" d="M0 -9L2 -2L9 0L2 2L0 9L-2 2L-9 0L-2 -2Z" transform="translate(' + (-44 + a * 88).toFixed(0) + " " + (-58 + b * 10).toFixed(0) + ')" fill="#fff6d0"/>'; })) + at(1250, 862, 1.5, barrel("#4a2c17", "#8a6426")) + at(1330, 872, 1.6, man("#0c0806")) + at(1180, 868, 1.5, man("#0c0806")) :
        crowd(30) + at(1190, 838, 1.6, man("#0a0605")) + at(1290, 842, 1.65, man("#0a0605")) + at(1380, 836, 1.55, man("#0a0605")) + path("M60 640L74 560M190 650L214 556M318 640L330 566", "none", ' stroke="#0a0605" stroke-width="7"'));
  }

  // ---- The setpieces' pictures ----
  var REDSKY = [[0, "#070304"], [0.4, "#2c0909"], [0.62, "#7a1f16"]];
  function fleet(y, col, flash) { return [[250, 0.34], [370, 0.4], [500, 0.48], [650, 0.6]].map(function (s, i) { return at(s[0], y + i * 5, s[1], frigate(col, i % 2 ? "#5a3a34" : "#6b463c")) + (flash ? at(s[0] - 30 * s[1] * 2, y + i * 5 - 2, s[1] * 1.3, burst(i * 1.3 + 0.4)) + at(s[0] + 40 * s[1], y + i * 5, s[1] * 1.1, burst(i * 1.7 + 1.2)) : ""); }).join(""); }
  function shore(c1, c2) { return path("M0 640C160 616 330 622 480 640S740 652 820 638V800H0Z", c1) + path("M0 706C140 684 300 694 430 710S690 716 820 704V800H0Z", c2); }
  function redSea(id) { return K.sky(id, REDSKY) + g('<ellipse cx="320" cy="170" rx="300" ry="70"/><ellipse cx="640" cy="110" rx="280" ry="70"/><ellipse cx="560" cy="250" rx="240" ry="40"/>', 'fill="#120606" opacity=".7" class="cloud"') + rect(0, 478, 820, 170, "#2a0c0e") + K.glitter(520, 488, 606, "#ff9a5a", 1.4); }
  var PLATE = {
    // The day of the battle (5e): the first visit's beach gone grey, the clouds
    // black, the Admiralty's sails coming on and the pirates running for their boats.
    ocracoke_rearguard: function () {
      var c = K.GREY;
      return K.sky("plFle", c.sky) + g('<ellipse cx="150" cy="90" rx="330" ry="94"/><ellipse cx="620" cy="70" rx="360" ry="100"/><ellipse cx="470" cy="186" rx="260" ry="50"/>', 'fill="#20272d" opacity=".93" class="cloud"') + g('<ellipse cx="660" cy="330" rx="280" ry="30"/>', 'fill="#a3aeb2" opacity=".5" class="cloud"') +
        path("M0 470Q120 446 230 462T470 458T820 466V500H0Z", c.land) + rect(0, 474, 820, 170, c.sea) + [[520, 0.13], [562, 0.16], [606, 0.15], [652, 0.2], [704, 0.18], [752, 0.23], [798, 0.2]].map(function (p) { return at(p[0], 476, p[1], frigate("#26303a", "#eef0ea")); }).join("") +
        g(swell(532, c.foam, 0.5, "surf", 13) + swell(541, c.sea, 1, "surf", 13) + swell(576, c.foam, 0.5, "surf slow", 13) + swell(585, "#34505d", 1, "surf slow", 13)) + at(470, 540, 0.62, K.pirateSloop(c), 1) + at(340, 520, 0.4, sloop("#5a3420", c.sail)) + swell(612, c.foam, 1, "surf", 7) +
        path("M0 640C160 616 330 622 480 640S740 652 820 638V800H0Z", c.sand) + path("M0 706C140 684 300 694 430 710S690 716 820 704V800H0Z", c.sand2) + at(166, 652, 0.7, K.hut(c, 1)) + at(250, 654, 1.02, K.hut(c, 0)) + at(394, 650, 0.82, K.hut(c, 2, 1)) + at(113, 684, 1.05, palm(c.palm)) + at(331, 660, 0.95, palm(c.palm)) + at(783, 668, 1.22, palm(c.palm), 1) +
        at(450, 744, 0.75, barrel("#6a5440", "#3f3226")) + at(540, 738, 0.8, K.coldFire(c)) + [[470, 672, 0.6, "#54443c", "#8a6a54"], [520, 676, 0.62, "#3f5a60", "#7a5a48"], [586, 680, 0.66, "#6a3e38", "#a58268"], [648, 686, 0.7, "#4c4a44", "#7a5a48"]].map(function (p) { return at(p[0], p[1], p[2], '<g transform="rotate(9)">' + K.person(p[3], p[4], "#8a8272") + "</g>"); }).join("") +
        at(612, 754, 1.02, K.person("#5e3f3c", "#a58268", "#d8d4c6")) + at(682, 760, 1.02, K.person("#37606a", "#7a5646", "#d8d4c6")) + at(66, 770, 1, K.oats(c.oat)) + at(748, 784, 1, K.oats(c.oat));
    },
    ocracoke_barrage: function () {
      return redSea("plBar") + fleet(498, "#0a0506", true) + at(420, 612, 0.8, splash("#d9b0a0")) + at(690, 618, 0.7, splash("#d9b0a0")) + swell(612, "#c98a6a", 0.35, "surf", 6) + shore("#4a2c20", "#2c1812") + [[250, 660, 1.15], [430, 652, 0.85]].map(function (p) { return at(p[0], p[1], p[2], path("M-52 0V-44L-40 -56L-34 -30L-22 -62L-10 -24L6 -58L12 -20L30 -48L52 -30V0Z", "#0a0505")); }).join("") + at(250, 660, 1.3, fire()) + at(436, 654, 0.9, fire()) + path("M560 700C540 620 570 560 548 500C590 540 600 520 620 470C628 540 660 560 640 640C664 610 676 620 684 600C690 660 676 690 668 708Z", "#6b4630", ' opacity=".85" class="shot" style="--d:-2.2s"') + at(320, 744, 1.05, bags(5, "#4a3426", "#3a281e")) + at(640, 752, 1.1, cannon("#0a0606", "#1c0f0a")) + at(520, 750, 1.1, path("M-40 0Q-36 -34 0 -36Q30 -36 34 -14L46 0Z", "#0c0606") + '<circle cx="-34" cy="-22" r="11" fill="#0c0606"/>') + at(400, 752, 1, path("M-40 0Q-36 -34 0 -36Q30 -36 34 -14L46 0Z", "#1f4f4c") + '<circle cx="-34" cy="-22" r="11" fill="#0c0606"/>') + K.embers(26);
    },
    ocracoke_bombard: function () {
      // From the squadron: Ocracoke burning on the horizon, the guns at the rail.
      return redSea("plBom") + path("M120 488Q300 452 470 466T820 476V500H120Z", "#0c0506") + [[330, 470, 0.5], [420, 466, 0.42], [560, 470, 0.55], [660, 474, 0.4]].map(function (p) { return at(p[0], p[1], p[2], fire()); }).join("") + path("M300 460C280 380 340 330 310 230S360 80 330 0H470C430 100 490 170 450 270S480 400 440 464Z", "#120708", ' opacity=".7" class="smokecol"') + at(300, 540, 0.55, frigate("#0a0506", "#7a5448", "#b07a2a")) + at(270, 540, 0.9, burst(0.6)) + at(700, 560, 0.8, frigate("#0a0506", "#7a5448", "#b07a2a")) + at(650, 558, 1.1, burst(2.4)) + swell(600, "#1c0809", 0.94, "surf slow", 9) + path("M0 690H820V800H0Z", "#2a160c") + rect(0, 660, 820, 16, "#1a0d07") + scatter(14, 2, function (a, b, i) { return rect(i * 62 + 10, 676, 12, 40, "#1a0d07"); }) + at(400, 768, 1.5, cannon("#0a0606", "#3a2214"), 1) + at(640, 772, 1.6, cannon("#0a0606", "#3a2214"), 1) + at(520, 778, 1.3, marine("#b8862b", "#140a06", "#6b4a36")) + at(760, 782, 1.35, marine("#b8862b", "#140a06", "#6b4a36")) + K.embers(12);
    },
    ocracoke_landing: function () {
      return redSea("plLan") + fleet(494, "#0a0506") + at(330, 574, 0.8, rowboat("#a5762a", "#0c0606")) + at(560, 590, 0.95, rowboat("#b8862b", "#0c0606")) + at(740, 566, 0.7, rowboat("#a5762a", "#0c0606")) + swell(616, "#c98a6a", 0.35, "surf", 6) + shore("#4a2c20", "#2c1812") + [[600, 676, 0.95], [660, 682, 1], [720, 680, 0.95], [774, 690, 1.05]].map(function (p) { return at(p[0], p[1], p[2], marine("#b8862b", "#140a06", "#6b4a36"), 1); }).join("") + at(280, 744, 1.1, bags(6, "#4a3426", "#3a281e")) + [[310, 706, 1.05], [370, 700, 1.05]].map(function (p) { return at(p[0], p[1], p[2], man("#0c0606", null, path("M10 -60L60 -66", "none", ' stroke="#0c0606" stroke-width="5"'))) + at(p[0] + 66, p[1] - 68, 0.5, burst(p[0] % 7)); }).join("") + at(440, 734, 1.2, man("#1f6f6a", "#0c0606", path("M14 -64L46 -100", "none", ' stroke="#c8c0b0" stroke-width="4"'))) + g('<ellipse cx="420" cy="650" rx="260" ry="34"/><ellipse cx="680" cy="630" rx="220" ry="26"/>', 'fill="#c99a80" opacity=".16" class="fog"') + K.embers(16);
    },
    ocracoke_woods: function () {
      var trees = [[70, 640, 520], [180, 620, 420], [290, 610, 470], [420, 604, 400], [540, 606, 460], [660, 612, 430], [790, 626, 520]];
      return K.sky("plWoo", [[0, "#050304"], [0.5, "#1f0c0a"], [0.8, "#4a1a12"]]) + trees.map(function (t) { return at(t[0], t[1], 1, pine(t[2], "#1c0c0a")); }).join("") + g('<ellipse cx="380" cy="600" rx="420" ry="40"/><ellipse cx="640" cy="560" rx="300" ry="26"/>', 'fill="#c98a6a" opacity=".12" class="fog"') + path("M0 610Q220 586 430 606T820 600V800H0Z", "#1a0c08") +
        // The marines' column, coming up the track.
        [0, 1, 2, 3, 4].map(function (i) { return at(470 + i * 44, 640 - i * 7, 0.72 - i * 0.05, marine("#a5762a", "#120806", "#5a3e2e"), 1); }).join("") + at(760, 740, 1.35, oak(1, "#090405")) + at(210, 730, 1.05, oak(1, "#0b0506"), 1) + path("M0 716Q200 690 400 712T820 700V800H0Z", "#0c0605") + [[300, 730, 1.1], [372, 740, 1.15], [640, 736, 1.15]].map(function (p) { return at(p[0], p[1], p[2], path("M-30 0Q-30 -44 -4 -50Q22 -46 26 0Z", "#060303") + '<circle cx="0" cy="-60" r="11" fill="#060303"/>' + path("M-20 -64H20L10 -76H-10Z", "#060303") + path("M8 -38L66 -52", "none", ' stroke="#060303" stroke-width="5"')); }).join("") + scatter(7, 5, function (a, b, i) { return at(250 + i * 86, 772 + b * 16, 1, path("M-20 0Q-16 -26 -26 -40Q-8 -30 -4 0ZM0 0Q2 -34 14 -50Q14 -24 8 0ZM12 0Q22 -22 38 -28Q26 -10 22 0Z", "#070303")); });
    },
    storm: function () {
      return K.sky("plSto", STORM) + g('<ellipse cx="260" cy="110" rx="300" ry="80"/><ellipse cx="640" cy="90" rx="320" ry="90"/><ellipse cx="480" cy="210" rx="260" ry="46"/>', 'fill="#090c0f" opacity=".82" class="cloud"') + '<path class="bolt" d="M640 80L596 220L634 212L574 372L650 200L616 206L672 80Z" fill="#cfe9ff"/>' + rect(0, 480, 820, 330, "#123040") + g(at(520, 560, 1.35, '<g transform="rotate(-13)">' + furled("#0a0f13", "#39444c") + path("M8 -172C24 -184 40 -166 62 -176V-152C40 -144 24 -160 8 -150Z", "#0a0f13", ' class="flagfly"') + "</g>"), 'class="ride rough"') + swell(560, "#1c4152", 0.95, "surf", 28) + swell(566, "#d5e5ea", 0.28, "surf", 28) + at(380, 610, 1, splash("#c9dbe0")) + swell(650, "#12303f", 0.96, "surf slow", 38) + swell(656, "#d5e5ea", 0.16, "surf slow", 38) + swell(748, "#0a2029", 0.98, "surf", 44);
    },
    founder: function () {
      return K.sky("plFou", STORM) + g('<ellipse cx="260" cy="110" rx="300" ry="80"/><ellipse cx="640" cy="90" rx="320" ry="90"/>', 'fill="#090c0f" opacity=".82" class="cloud"') + '<path class="bolt" d="M320 80L286 200L316 194L270 330L330 186L302 190L344 80Z" fill="#cfe9ff"/>' + rect(0, 480, 820, 330, "#123040") + at(560, 610, 1.5, '<g transform="rotate(-38)">' + furled("#0a0f13", "#39444c") + "</g>") + swell(580, "#1c4152", 0.96, "surf", 26) + swell(586, "#d5e5ea", 0.28, "surf", 26) + g(at(350, 650, 0.9, path("M-70 -12H72C64 8 52 14 44 14H-46C-58 12 -66 2 -70 -12Z", "#0a0f13") + [-40, -10, 22, 48].map(function (x) { return '<circle cx="' + x + '" cy="-34" r="8" fill="#0a0f13"/>' + path("M" + (x - 10) + " -8V-22Q" + x + " -32 " + (x + 10) + " -22V-8Z", "#0a0f13"); }).join("")), 'class="ride late"') + at(640, 684, 1, '<g transform="rotate(12)">' + rect(-70, -8, 140, 12, "#1c1510") + "</g>") + swell(676, "#12303f", 0.96, "surf slow", 34) + swell(752, "#0a2029", 0.98, "surf", 40);
    },
    calm: function () {
      return K.sky("plCal", [[0, "#1c2c3e"], [0.42, "#7a6a72"], [0.6, "#e0a56a"]]) + '<circle cx="560" cy="456" r="230" fill="url(#scWarm)"/><circle cx="560" cy="462" r="40" fill="#ffe6b0"/>' + g('<ellipse cx="300" cy="200" rx="260" ry="26"/><ellipse cx="680" cy="150" rx="220" ry="22"/><ellipse cx="520" cy="300" rx="200" ry="14"/>', 'fill="#2a3340" opacity=".55" class="cloud"') + rect(0, 478, 820, 330, "#2c4656") + K.glitter(560, 484, 690, "#ffd9a0", 0.8) + g(at(660, 560, 1.15, furled("#101820", "#7a6a5a")), 'class="ride"') + g(at(370, 566, 0.7, sloop("#101820", "#b8a88a"), 1), 'class="ride late"') + swell(590, "#243c4b", 0.92, "surf slow", 7) + swell(660, "#1b303d", 0.95, "surf", 9) + swell(736, "#12232e", 0.97, "surf slow", 11) + at(450, 690, 0.9, '<g transform="rotate(-6)">' + rect(-60, -7, 120, 10, "#3a2a1c") + "</g>");
    },
    norfolk_wharf: function () {
      return K.sky("plWha", [[0, "#7f97a4"], [0.6, "#d3d9d2"]]) + g('<ellipse cx="280" cy="120" rx="260" ry="44"/><ellipse cx="640" cy="90" rx="280" ry="50"/><ellipse cx="500" cy="210" rx="240" ry="26"/>', 'fill="#eef0ea" opacity=".8" class="cloud"') + K.gull(350, 250, 0.9) + K.gull(410, 226, 0.7) + rect(0, 478, 820, 180, "#4d8194") + at(300, 500, 0.5, frigate("#3a2a48", "#f4ead2", "#d9a92a", "#d9a92a")) + at(440, 508, 0.6, furled("#3a2a48", "#cbb98e")) + at(650, 590, 1.75, furled("#33203c", "#e0cfa4") + rect(-104, -4, 214, 8, "#d9a92a") + rect(-100, 12, 206, 8, "#d9a92a") + path("M8 -178C24 -190 40 -170 66 -184V-154C40 -144 24 -162 8 -152Z", "#d9a92a", ' class="flagfly"')) + swell(612, "#437587", 0.9, "surf slow", 6) + path("M0 664L820 640V800H0Z", "#b8925e") + scatter(14, 2, function (a, b, i) { return path("M" + (i * 64) + " 662L" + (i * 72 - 60) + " 800", "none", ' stroke="#8a6a42" stroke-width="3"'); }) + [250, 420, 590, 760].map(function (x) { return rect(x, 610, 18, 70, "#5a4026"); }).join("") + at(300, 730, 1.1, crate("#a57d4a", "#6a4c2c")) + at(356, 742, 1, barrel("#8a5f38", "#4a321c")) + at(330, 684, 0.8, crate("#b08a56", "#7a5a36")) + [[480, 744, 1.2], [536, 752, 1.22], [592, 746, 1.2]].map(function (p) { return at(p[0], p[1], p[2], marine("#d9a92a", "#2a2230", "#caa07c")); }).join("") + at(700, 764, 1.35, man("#3a4a6a", "#2a1d2a", '<circle cx="0" cy="-90" r="10" fill="#c99c77"/>' + rect(-15, -42, 30, 5, "#f7efda")));
    },
    ocracoke_camp: function () {
      return K.sky("plCam", [[0, "#050304"], [0.5, "#1f0c0c"], [0.7, "#3c1712"]]) + g('<ellipse cx="280" cy="130" rx="300" ry="70"/><ellipse cx="640" cy="100" rx="300" ry="76"/>', 'fill="#0a0506" opacity=".8" class="cloud"') + [[80, 560, 380], [700, 556, 420], [790, 566, 470], [250, 552, 330]].map(function (t) { return at(t[0], t[1], 1, pine(t[2], "#120808")); }).join("") + path("M0 600Q220 570 430 590T820 584V800H0Z", "#2a1610") + at(300, 670, 1.15, tent("#8a6a4a", "#5a422e", "#ffb95a")) + at(700, 676, 1.2, tent("#8a6a4a", "#5a422e", "#ffb95a")) + at(505, 640, 0.8, tent("#6a5038", "#46321f", "#e89a48")) + path("M0 706Q200 684 420 704T820 696V800H0Z", "#1c0e0a") + at(500, 738, 1.25, fire()) + at(610, 752, 0.95, barrel("#5a3618", "#8a6426")) + at(660, 758, 0.85, barrel("#5a3618", "#8a6426")) + [[400, 748, 1.15], [350, 756, 1.1]].map(function (p) { return at(p[0], p[1], p[2], marine("#b8862b", "#140a06", "#6b4a36")); }).join("") + at(580, 766, 1.1, man("#0c0606"));
    },
    geezer: function () { return PC.node.firstDay(state) ? K.DRAW.graveyard_day() : K.DRAW.graveyard(); },
  };

  // Rough weather in a drawing: rain, and the far-off flash.
  function weather() { return '<div class="rain"></div><div class="flash"></div>'; }
  function clock() { return ' style="--t:-' + (performance.now() / 1000).toFixed(2) + 's" aria-hidden="true">'; }
  function picture(key, wet) {
    var art = PC.data.art.path("plate/" + key);
    return '<div class="scenery pl-' + key + '"' + clock() + (art ? '<img src="' + assetUrl(art) + '" alt="">' : '<svg viewBox="0 0 820 800" preserveAspectRatio="xMidYMid slice">' + K.LIGHTS + PLATE[key]() + "</svg>") + (wet ? weather() : "") + "</div>";
  }
  function backdrop(key, wet) {
    var file = key === "title" && PC.data.art.path("ui/title");
    if (file) return '<div class="backdrop bd-title" style="background:url(' + UI.assetUrl(file) + ') center/cover"></div>';
    return '<div class="backdrop bd-' + key + '"' + clock() + '<svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">' + K.LIGHTS + WIDE[key]() + "</svg>" + (wet ? weather() : "") + "</div>";
  }

  // The backdrop for a spot in a port.
  function spotKey(node, place) {
    var k = UI.sceneryKey(node, place), A = PC.ocrAfter;
    if (place === "tavern" && k !== "tent") return "tavern";
    var first = PC.node.firstDay(state, node);
    if (first && place === "graveyard") return "grave_day";
    if (place === "graveyard" || place === "stash") return "grave";
    if (place === "admiralty" || place === "lounge") return "office";
    if ((PC.data.nodes[node] || {}).kind === "ocean") return "sea";
    if (node === "ocracoke" && A && A.ruined(state)) return "ruin";
    if (first) return "beach_day";
    return node === "norfolk" || k === "tent" || (node === "ocracoke" && A && A.admiralty(state)) ? "harbor" : "beach";
  }
  function foul() { return PC.weather && state.location && !PC.node.sunny(state) && PC.weather.outlook(state, PC.weather.zoneHere(state)) === "Foul"; }

  UI.sceneArt = function () {
    var c = state.current, node = state.location ? PC.node.here(state) : "ocracoke", k, ev;
    if (c.screen === "jail") k = state.jail && state.jail.kind === "marooned" ? (state.jail.tow ? "sea" : "isle") : "cell";
    else if (c.screen === "mutiny") k = "deck";
    else if (c.screen === "split") k = "chest";
    else if (c.screen === "shipless") k = spotKey(node, null);
    else if (c.screen === "landbattle") return { kind: "backdrop", html: backdrop(PC.uiLand.inWoods(state) ? "thicket" : "ruin", true) };
    else if (c.screen === "minigame") return UI.seaArt();
    else if (c.screen === "event") {
      ev = ((state.voyage || {}).cur || {}).id || "";
      k = /^ve_w0[1-3]/.test(ev) ? "storm" : /^ve_(c\d|h01|t03)/.test(ev) ? "deck" : "sea";
    } else {
      var id = c.sceneId || "", plate = PC.data.art.scenePlate(id), meta = PC.scenes.sceneMeta(id) || {};
      if (plate) return { kind: "picture", html: picture(plate.key, plate.wet) };
      var where = (PC.scenes.sceneById(id) || {}).where || "";
      k = meta.place ? spotKey(node, meta.place) : /tavern/i.test(where) && !/outside/i.test(where) ? "tavern" : /Admiralty House/.test(where) ? (/^sp1_key_report_lost/.test(id) ? "office_night" : "office") : /^At sea|^Off /.test(where) ? "sea" : spotKey(node, null);
      if (/Outside/.test(meta.heading || "")) k = spotKey(node, null);
    }
    return { kind: "backdrop", html: backdrop(k, k === "storm" || (/^(beach|ruin|harbor|sea|grave)$/.test(k) && foul())) + strip(k, node, c.screen === "scene" && (PC.scenes.sceneMeta(c.sceneId || "") || {}).place) };
  };

  // On a phone or in a narrow window the backdrop gives way to a thin strip of
  // the place across the top: the town's own picture where there is one, the
  // sea or the storm, or a slice of the backdrop.
  var SLICE = { office_night: "0 655 480 96", cell: "960 350 480 96", deck: "0 600 480 96", chest: "0 670 480 96", isle: "960 680 480 96" };
  function strip(k, node, place) {
    var html = k === "storm" ? picture("storm", true) : k === "sea" ? UI.scenery("hatteras", null) : k === "ruin" ? UI.scenery("ocracoke", null) :
      SLICE[k] ? '<div class="scenery slice"' + clock() + '<svg viewBox="' + SLICE[k] + '" preserveAspectRatio="xMidYMid slice">' + K.LIGHTS + WIDE[k]() + "</svg></div>" :
      UI.scenery(node, k === "tavern" ? "tavern" : k === "office" ? "admiralty" : /^grave/.test(k) ? "graveyard" : /^(docks|merchant|clerk)$/.test(place) ? place : null);
    // The backdrop draws with the same names for its lights: these get their own.
    return '<div class="storystrip st-' + k + '">' + html.replace(/\bid="(\w+)"/g, 'id="$1x"').replace(/url\(#(\w+)\)/g, "url(#$1x)") + "</div>";
  }
  // Your cabin (§32.6), its display spots on the wall with what hangs there:
  // a strip across the top of its page.
  function cabinArt(spots, held) {
    var frame = function (i) {
      var x = 700 + (i - (spots - 1) / 2) * 190, it = held[i];
      return rect(x - 66, 66, 132, 104, "#6a4a1c") + rect(x - 60, 72, 120, 92, it ? "#1d2f36" : "#1a0f08") + rect(x - 60, 72, 120, 92, "none", ' stroke="#d9a441" stroke-width="2"') + (it ? '<circle cx="' + x + '" cy="' + 112 + '" r="70" fill="url(#scWarm)" class="glow"/>' + path("M" + (x - 22) + " 142L" + x + " 88L" + (x + 22) + " 142Q" + x + " 154 " + (x - 22) + " 142Z", "#e0b04e") + '<circle cx="' + x + '" cy="98" r="9" fill="#f4d27a"/>' : "");
    };
    var frames = ""; for (var i = 0; i < spots; i++) frames += frame(i);
    return '<svg viewBox="0 0 1200 320" preserveAspectRatio="xMidYMid slice">' + K.LIGHTS + rect(0, 0, 1200, 320, "#24140a") + scatter(20, 5, function (a, b, i) { return rect(i * 61, 0, 58, 320, i % 2 ? "#2e1b0e" : "#352012"); }) +
      // Stern windows over the sea at night, a desk with a chart, a bunk, a chest.
      path("M60 40H430L410 220H80Z", "#120a05") + path("M74 50H416L398 210H92Z", "#0b1d2e") + path("M84 150H406L398 210H92Z", "#0f2b3d") + '<circle cx="330" cy="88" r="17" fill="#f0f1e4"/>' + g(at(0, 0, 1, scatter(6, 3, function (a, b, i) { return '<rect class="sh' + i % 3 + '" x="' + (306 + a * 24).toFixed(0) + '" y="' + (158 + i * 8) + '" width="' + (30 + b * 24).toFixed(0) + '" height="3" fill="#e4e6da"/>'; }))) + path("M160 50L166 210M245 50V210M330 50L324 210M80 118H410", "none", ' stroke="#3a2412" stroke-width="7"') + frames + rect(0, 262, 1200, 58, "#170c06") +
      path("M480 238H760V252H480ZM498 252V310M742 252V310", "#4a2c17", ' stroke="#4a2c17" stroke-width="12"') + path("M530 238L560 220H690L710 238Z", "#e6d2a6") + path("M574 232Q610 222 640 230T690 226", "none", ' stroke="#7a2416" stroke-width="2.5"') + at(736, 238, 0.7, path("M-10 0H10V-34H-10Z", "#e6d8b8") + '<g class="flames"><ellipse cx="0" cy="-44" rx="5" ry="10" fill="#ffc760"/></g>') + '<circle cx="736" cy="206" r="120" fill="url(#scWarm)" class="glow"/>' +
      path("M880 214H1180V300H880Z", "#3a2212") + path("M888 196Q1030 178 1172 196V232H888Z", "#7a2a22") + path("M888 190H950V214H888Z", "#e6d8b8") + at(830, 300, 0.8, path("M-60 0V-40H60V0Z", "#5a3418") + path("M-60 -40C-60 -66 60 -66 60 -40Z", "#6b4020") + rect(-60, -44, 120, 8, "#d9a441")) + g(at(1090, 96, 0.8, lantern()), 'class="swing" style="transform-origin:1090px 40px"') + "</svg>";
  }
  UI.cabinArt = cabinArt;
  UI.backdropKeys = Object.keys(WIDE); UI.plateKeys = Object.keys(PLATE);
  UI.drawBackdrop = backdrop; UI.drawPlate = picture;
  UI.plateSvg = function (key) { return PLATE[key](); };
  UI.people = { man: man, marine: marine, cannon: cannon, burst: burst, splash: splash, rowboat: rowboat };
})();
