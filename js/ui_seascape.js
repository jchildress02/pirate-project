/* Pirate Chronicle — drawing the screen: the sea beside a hunt or a battle.
 *
 * Art Overhaul Build Plan, PR 7. One picture (820 × 800, like a town's),
 * drawn from what's happening: the weather sets the sky, the light and the
 * water; the ships met are drawn by class and flag; and the moment sets the
 * view (a sail on the horizon from your deck, a gun battle, the two decks
 * locked together, a struck prize).
 *
 *   UI.seaArt()        { kind: "picture", html } for the hunt screen
 *   UI.wxIcon(word)    a weather word's icon
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});
  var UI = PC.ui;
  var state; UI.follow(function (s) { state = s; });
  var K = UI.kit, P = UI.people, rect = K.rect, path = K.path, g = K.g, at = K.at, scatter = K.scatter, swell = K.swell;

  // ---- The weather ----
  // sky, the light low over the water, the three swells, their height, hulls and sails.
  var LOOK = {
    Fair: { sky: [[0, "#12070d"], [0.34, "#5a1a1c"], [0.58, "#e0743c"]], sun: [520, 440, 34, "#ffd9a0"], sea: ["#4a1a1a", "#33100f", "#1d0908"], amp: 8, glint: "#ffb070", hull: "#0c0506", sail: "#a8705a", cloud: "#2a0d10" },
    Calm: { sky: [[0, "#1a0d14"], [0.32, "#6a2f2c"], [0.58, "#f2a868"]], sun: [520, 426, 42, "#ffe6b8"], sea: ["#6a3224", "#4a2019", "#2a100d"], amp: 2, glint: "#ffd09a", hull: "#120809", sail: "#c08a6a", cloud: "#4a1f20" },
    Rough: { sky: [[0, "#0a0506"], [0.36, "#34100f"], [0.6, "#96402a"]], sun: null, sea: ["#46181a", "#2e0e10", "#1a0809"], amp: 24, glint: "#e08a5a", hull: "#0a0405", sail: "#8a5a4a", cloud: "#170809", spray: "#e8c0a8" },
    Fog: { sky: [[0, "#2a3238"], [0.4, "#5c686f"], [0.6, "#8d989d"]], sun: [540, 330, 40, "#c4ccce"], sea: ["#66737a", "#4c585f", "#333d43"], amp: 6, glint: "#b8c4c8", hull: "#39444b", sail: "#77858c", cloud: "#77848b", fog: true },
    Storm: { sky: [[0, "#080b0e"], [0.4, "#1d252c"], [0.6, "#4a5661"]], sun: null, sea: ["#1c4152", "#12303f", "#0a2029"], amp: 34, glint: "#9fd8ff", hull: "#080c0f", sail: "#4a5660", cloud: "#0a0d10", spray: "#d5e5ea", bolt: true },
  };

  // Looking for a prize: by moonlight in fair and calm weather, a green-grey
  // sea when it's rough (the battle's red skies wait for the battle, 1-26).
  var NIGHT = {
    Fair: { sky: [[0, "#050a12"], [0.36, "#0f2a3e"], [0.6, "#2f6076"]], sun: [500, 214, 40, "#ece8d8"], moon: true, sea: ["#1b4558", "#123245", "#0a1c29"], amp: 8, glint: "#d5e4ea", hull: "#050a10", sail: "#8298a4", cloud: "#0b1a28" },
    Calm: { sky: [[0, "#070d16"], [0.36, "#15364b"], [0.6, "#4a7f92"]], sun: [500, 224, 48, "#f3efdf"], moon: true, sea: ["#265567", "#173a4c", "#0c222f"], amp: 2, glint: "#e6eff0", hull: "#060c12", sail: "#93a9b2", cloud: "#10263a" },
    Rough: { sky: [[0, "#060c0d"], [0.36, "#1a3331"], [0.6, "#5b7a6c"]], sun: null, sea: ["#28544d", "#183c38", "#0b2322"], amp: 24, glint: "#b9d2c4", hull: "#050b0b", sail: "#74897f", cloud: "#0d1c1c", spray: "#d3e4d8" },
  };

  // A ship by her class and flag: small ones are fore-and-aft rigged, the rest square.
  function ship(cls, flag, L, how) {
    var c = PC.data.hunt.CLASSES[cls] || { size: 1 }, look = (PC.data.hunt.FLAG_LOOK || {})[flag], col = flag === "Pirate" ? "#0a0606" : look && look.color && look.color[0] === "#" ? look.color : null;
    var big = c.size >= 2, k = big ? 0.62 + Math.min(4, c.size - 2) * 0.13 : 0.9;
    if (how === "struck") return { k: k, svg: K.furled(L.hull, L.sail) };
    if (!big) return { k: k, svg: K.sloop(L.hull, L.sail, 1) + (col ? path("M0 -98C10 -106 20 -92 34 -100V-84C22 -78 10 -92 0 -84Z", col, ' class="flagfly"') : "") };
    return { k: k, svg: K.frigate(L.hull, L.sail, null, col) };
  }

  function waters(L, y, inner) {
    var o = swell(y, L.sea[0], 0.96, "surf slow", L.amp) + (L.spray ? swell(y + 5, L.spray, 0.16, "surf slow", L.amp) : "");
    return o + (inner || "") + swell(y + 86, L.sea[1], 0.97, "surf", L.amp * 1.25) + (L.spray ? swell(y + 91, L.spray, 0.1, "surf", L.amp * 1.25) : "") + swell(y + 178, L.sea[2], 0.98, "surf slow", L.amp * 1.4);
  }
  function backdrop(L, id) {
    return K.sky(id, L.sky) + (L.sun ? '<circle cx="' + L.sun[0] + '" cy="' + L.sun[1] + '" r="' + L.sun[2] * 5.5 + '" fill="url(#' + (L.fog || L.moon ? "scMoon" : "scWarm") + ')"/><circle cx="' + L.sun[0] + '" cy="' + L.sun[1] + '" r="' + L.sun[2] + '" fill="' + L.sun[3] + '"' + (L.fog ? ' opacity=".5"' : "") + "/>" : "") +
      g('<ellipse cx="260" cy="130" rx="300" ry="' + (L.amp > 20 ? 80 : 26) + '"/><ellipse cx="650" cy="96" rx="310" ry="' + (L.amp > 20 ? 86 : 30) + '"/><ellipse cx="500" cy="232" rx="240" ry="' + (L.amp > 20 ? 44 : 16) + '"/>', 'fill="' + L.cloud + '" opacity="' + (L.fog ? 0.35 : 0.72) + '" class="cloud"') +
      (L.bolt ? '<path class="bolt" d="M660 70L616 214L654 206L590 380L672 196L638 202L694 70Z" fill="#cfe9ff"/>' : "") + rect(0, 476, 820, 330, L.sea[0]) + (L.sun ? K.glitter(L.sun[0], 484, L.amp < 5 ? 720 : 600, L.glint, L.amp < 5 ? 0.35 : 0.8) : "");
  }
  function mist(L, n) { return L.fog ? g('<ellipse cx="300" cy="500" rx="460" ry="46"/><ellipse cx="640" cy="560" rx="420" ry="52"/><ellipse cx="420" cy="' + (n || 640) + '" rx="480" ry="60"/>', 'fill="#c4ced2" opacity=".34" class="fog"') : ""; }
  function heave(L, inner, late) { return g(inner, 'class="ride' + (L.amp > 20 ? " rough" : "") + (late ? " late" : "") + '"'); }

  // Your own rail, a gun and the lookout, in the foreground.
  function ownDeck(L, crew) {
    var dark = L.fog ? "#1d2429" : "#0a0506", wood = L.fog ? "#2a3238" : "#1c0f0b";
    return path("M250 800L330 706L820 668V800Z", wood) + path("M318 712L820 672V654L310 694Z", dark) + scatter(10, 2, function (a, b, i) { return rect(350 + i * 50, 704 - i * 4, 11, 44, dark); }) + [470, 640].map(function (x, i) { return path("M" + x + " " + (706 - i * 13) + "L" + (x + 150) + " 60", "none", ' stroke="' + dark + '" stroke-width="4"'); }).join("") +
      (crew ? at(560, 764, 1.7, P.man(dark, null, path("M10 -88L62 -98L63 -91L12 -80Z", dark) + path("M8 -62L40 -92", "none", ' stroke="' + dark + '" stroke-width="7" stroke-linecap="round"'))) + at(740, 772, 1.35, P.cannon(dark, dark)) : "");
  }

  function drawScout(L, ships) {
    var spots = ships.length > 2 ? [[600, 520], [440, 508], [730, 512]] : ships.length > 1 ? [[620, 524], [430, 508]] : [[590, 526]];
    var far = ships.slice(0, 3).map(function (s, i) { var d = ship(s.cls, L.fog ? null : s.flag, L); return heave(L, at(spots[i][0], spots[i][1], d.k * 0.78, d.svg, i % 2 === 0), i); }).join("");
    return backdrop(L, "seaS") + g(far, L.fog ? 'opacity=".5"' : "") + waters(L, 548) + mist(L) + ownDeck(L, true);
  }
  function drawGuns(L, mine, foes) {
    var live = foes.filter(function (e) { return !e.out; }).slice(0, 3); if (!live.length) live = foes.slice(0, 1);
    var spots = [[670, 532], [470, 508], [772, 500]];
    var enemy = live.map(function (s, i) { var d = ship(s.cls, L.fog ? s.flag : s.flag, L), k = d.k * (i ? 0.72 : 1.12); return heave(L, at(spots[i][0], spots[i][1], k, d.svg, true), i) + at(spots[i][0] - 50 * k, spots[i][1] + 2, 1.1 * k, P.burst(1.1 + i * 1.6)) + at(spots[i][0] + 30 * k, spots[i][1] + 3, 0.9 * k, P.burst(1.5 + i)); }).join("");
    var me = ship(mine ? mine.cls : "Sloop", null, L), hurt = mine && mine.hull < mine.hullMax * 0.5;
    var own = (hurt ? path("M470 620C450 560 510 520 480 430S520 320 490 260H570C540 330 580 430 550 510S570 580 530 620Z", L.cloud, ' opacity=".7" class="smokecol"') : "") + heave(L, at(490, 634, me.k * 1.4, me.svg), true) + at(544, 636, 1.3, P.burst(3));
    return backdrop(L, "seaG") + g(enemy, L.fog ? 'opacity=".72"' : "") + waters(L, 560, own) + g('<ellipse cx="560" cy="560" rx="260" ry="34"/><ellipse cx="420" cy="690" rx="230" ry="30"/>', 'fill="' + (L.fog ? "#c4ced2" : "#d9b49a") + '" opacity=".18" class="fog"') + at(540, 640, 0.8, P.splash(L.spray || "#f0c8a8")) + mist(L, 720);
  }
  function drawBoarding(L) {
    var d = L.fog ? "#1d2429" : "#0a0506", w = L.fog ? "#2f383e" : "#24120d", far = L.fog ? "#566168" : "#3a1a16";
    var man = function (x, y, s, f, arm) { return at(x, y, s, P.man(d, null, path(arm || "M12 -62L52 -100", "none", ' stroke="' + d + '" stroke-width="5" stroke-linecap="round"') + path("M44 -92L66 -122", "none", ' stroke="#d8d0c0" stroke-width="4"')), f); };
    return backdrop(L, "seaB") + rect(560, 0, 26, 600, far) + rect(420, 120, 300, 14, far) + path("M426 134H714Q690 280 708 380H436Q452 280 426 134Z", L.sail, ' opacity=".8"') + path("M250 560L820 520V640L250 670Z", far) + path("M250 548L820 508V522L250 562Z", d) + scatter(12, 3, function (a, b, i) { return rect(270 + i * 48, 560 - i * 3.4, 10, 40, d); }) +
      [[430, 560, 1.15, 1], [520, 552, 1.2, 0], [620, 548, 1.15, 1], [710, 540, 1.2, 0]].map(function (m) { return man(m[0], m[1], m[2], m[3]); }).join("") + g('<ellipse cx="560" cy="520" rx="260" ry="40"/>', 'fill="#d9b49a" opacity=".2" class="fog"') +
      // Grapples across, then your own deck and boarders.
      path("M380 690Q440 560 500 548M520 680Q590 560 640 540M660 676Q720 560 770 530", "none", ' stroke="#b89a6a" stroke-width="4"') + path("M230 800L300 690L820 650V800Z", w) + path("M290 696L820 654V638L282 678Z", d) + [[380, 758, 1.6, 0], [640, 770, 1.65, 0], [760, 756, 1.5, 1]].map(function (m) { return man(m[0], m[1], m[2], m[3]); }).join("") + at(510, 772, 1.8, P.man("#1f6f6a", "#0c0606", rect(-15, -42, 30, 6, "#b8352a") + path("M14 -64L50 -100", "none", ' stroke="#1f6f6a" stroke-width="7" stroke-linecap="round"') + path("M46 -96L78 -132", "none", ' stroke="#e8e0d0" stroke-width="5"'))) + at(600, 560, 0.9, P.burst(2)) + at(450, 520, 0.8, P.burst(3.6));
  }
  function drawAfter(L, foe) {
    var d = ship(foe ? foe.cls : "Brig", null, L, "struck");
    return backdrop(L, "seaA") + heave(L, at(600, 552, d.k * 1.25, '<g transform="rotate(-6)">' + d.svg + "</g>" + path("M8 -150C20 -158 30 -144 46 -152V-128C32 -122 20 -138 8 -130Z", "#efe6d2", ' class="flagfly"'), true)) + path("M560 520C540 440 600 400 570 310S610 180 580 120H660C630 200 670 290 640 370S660 470 620 520Z", L.cloud, ' opacity=".55" class="smokecol"') + waters(L, 572, g(at(420, 640, 0.75, P.rowboat(L.fog ? "#4a565d" : "#3a1f18", L.fog ? "#2a3238" : "#0c0606")), 'class="ride late"')) + mist(L) + ownDeck(L, false);
  }

  UI.seaCondition = function (game) { return (game.battle && game.phase === "battle" && game.battle.condition) || (game.batch && game.batch.condition) || game.condition || "Fair"; };
  UI.seaArt = function () {
    var game = state.minigame, b = game.battle, ph = game.phase;
    var cond = UI.seaCondition(game), L = LOOK[cond] || LOOK.Fair, key, svg;
    var H = PC.minigames.view(state); H = H.hunt || H;
    var end = ph === "scripted" && game.script && game.script.outcome && game.script.outcome.kind;
    if (end === "died" || end === "sunk") ph = "gameover"; // how a setpiece battle ends (§21.17)
    if (ph === "battle" && b && H.battle) {
      var vb = H.battle, boarding = /^(clash|grenade|repel|endure)$/.test(vb.step) || (vb.board && !vb.board.over && vb.step === "clash");
      var foes = vb.enemies.filter(function (e) { return e.out !== "offstage"; }).sort(function (x, y) { return (y.id === vb.target) - (x.id === vb.target); });
      key = boarding ? "boarding" : "guns"; svg = boarding ? drawBoarding(L) : drawGuns(L, vb.mine[0], foes);
    } else if (ph === "after" && game.after && !(game.after.queue || []).length && !game.after.current && !(game.after.names || []).length) {
      key = "gone"; svg = drawScout(L, []); // she got away, or went down
    } else if (ph === "after" || end === "struck" || (ph === "scripted" && !end)) {
      var p = game.after && game.after.queue && (game.after.current || game.after.queue[0]);
      key = "after"; svg = drawAfter(L, p && p.cls ? p : (b && b.enemies && b.enemies[0]) || null);
    } else if (end && ph !== "gameover") { key = "clear"; svg = drawScout(LOOK.Storm, []); cond = "Storm"; }
    else if (ph === "gameover") { key = "founder"; svg = UI.plateSvg("founder"); }
    else { key = "scout"; svg = drawScout((ph !== "hunter" && NIGHT[cond]) || L, H.scout && H.scout.ships ? H.scout.ships : []); }
    return { kind: "picture", html: '<div class="scenery sea-' + key + " wx-is-" + cond.toLowerCase() + '" style="--t:-' + (performance.now() / 1000).toFixed(2) + 's" aria-hidden="true"><svg viewBox="0 0 820 800" preserveAspectRatio="xMaxYMid slice">' + K.LIGHTS + svg + "</svg>" + (cond === "Storm" || ph === "gameover" ? '<div class="rain"></div><div class="flash"></div>' : "") + "</div>" };
  };

  // ---- The weather icons (§42.10), in the ink around them ----
  var CLOUD = '<path d="M7 16.500a4 4 0 0 1-.4-8 5.500 5.500 0 0 1 10.600-.9A4.500 4.500 0 0 1 17.500 16.500Z" fill="currentColor" fill-opacity=".28" stroke="currentColor" stroke-width="1.500" stroke-linejoin="round"/>';
  var WAVE = function (y, a) { return '<path d="M2 ' + y + "q2.5 " + -a + " 5 0t5 0 5 0 5 0" + '"/>'; };
  var ICON = {
    Fair: '<circle cx="12" cy="12" r="4.600" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"/>',
    Unsettled: '<circle cx="16.500" cy="7" r="3.400" fill="currentColor"/><path d="M16.500 1.500v1M22 7h-1M20.500 3l-.8.800" stroke="currentColor" stroke-width="1.600" stroke-linecap="round"/>' + CLOUD,
    Foul: CLOUD + '<path d="M8 19l-1 3M16 19l-1 3" stroke="currentColor" stroke-width="1.600" stroke-linecap="round"/><path d="M12.500 13l-2.500 5h2.500l-1.500 5 4.500-6.500h-2.700l1.700-3.500z" fill="currentColor"/>',
    Calm: '<circle cx="12" cy="9" r="4" fill="currentColor"/><path d="M2 16h20M5 20h14" stroke="currentColor" stroke-width="1.800" stroke-linecap="round"/>',
    Rough: '<g fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round">' + WAVE(8, 6) + WAVE(14, 6) + WAVE(20, 6) + "</g>",
    Fog: '<path d="M3 6h13M7 10.500h14M2 15h15M7 19.500h13" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  };
  ICON.Storm = ICON.Foul;
  UI.wxIcon = function (word, size) { return ICON[word] ? '<svg class="wxi" width="' + (size || 16) + '" height="' + (size || 16) + '" viewBox="0 0 24 24" aria-hidden="true">' + ICON[word] + "</svg>" : ""; };
  UI.seaLooks = Object.keys(LOOK);
  UI.drawSea = { scout: drawScout, guns: drawGuns, boarding: drawBoarding, after: drawAfter, LOOK: LOOK, NIGHT: NIGHT };
})();
