/* Pirate Chronicle — the prologue screens (§40).
 *
 * Screen code, like js/ui.js: it draws the opening prologue before the
 * creator and the closing prologue after it, ported from the signed-off
 * preview (§40.1). The text and the chart's shapes are in content/prologue.js.
 *
 * Tap, click, Space, Enter or an arrow key advances; Back steps back a
 * paragraph; Skip is always there. Reduced motion (the Settings switch or
 * the device's) makes every fade instant.
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});
  var NS = "http://www.w3.org/2000/svg";

  // The sea chart's compass rose: sixteen points in a double ring, a lily at north.
  var ROSE = (function () {
    var o = '<circle r="31" fill="#eee0bb" stroke="#3a2a18" stroke-width="1"/><circle r="28" fill="none" stroke="#3a2a18" stroke-width=".6"/>', i, a, pt = function (ang, r) { return (Math.sin(ang) * r).toFixed(1) + "," + (-Math.cos(ang) * r).toFixed(1); };
    var ray = function (ang, len, w) { return '<path d="M0,0L' + pt(ang - w, len * 0.27) + "L" + pt(ang, len) + 'Z" fill="#3a2a18"/><path d="M0,0L' + pt(ang + w, len * 0.27) + "L" + pt(ang, len) + 'Z" fill="#f0e4c4" stroke="#3a2a18" stroke-width=".7"/>'; };
    for (i = 0; i < 8; i++) { a = (i + 0.5) * Math.PI / 4; o += '<path d="M0,0L' + pt(a, 28) + '" stroke="#3a2a18" stroke-width=".7"/>'; }
    for (i = 0; i < 4; i++) o += ray((i + 0.5) * Math.PI / 2, 30, 0.6);
    for (i = 0; i < 4; i++) o += ray(i * Math.PI / 2, 42, 0.62);
    return o + '<circle r="3" fill="#8a2a1f" stroke="#3a2a18" stroke-width=".7"/><path d="M0-55c3 4 3 7 0 11c-3-4-3-7 0-11ZM-1.500-45c-6 0-7-4-6-6c3 0 5 2 6 6ZM1.500-45c6 0 7-4 6-6c-3 0-5 2-6 6Z" fill="#3a2a18"/>';
  })();

  // opts: { kind: "opening" | "closing", reduce, tokens, home, assetUrl(path),
  //   wood (the captain's table behind the chart, as HTML), onDone() }
  function play(root, opts) {
    var D = PC.data.prologue, CH = D.CHART;
    var SCREENS = opts.kind === "closing" ? D.CLOSING : D.OPENING;
    var reduce = !!opts.reduce;
    var tok = opts.tokens || {};
    function fill(html) { return html.replace(/\{([a-zA-Z.]+)\}/g, function (m, k) { return tok[k] != null ? tok[k] : m; }); }

    root.innerHTML =
      '<div class="pro" id="pstage" aria-live="polite">' +
      '<div class="pro-page mood-revelry" id="ppage">' + (opts.wood || "") + '<div class="pro-layout"><div class="pro-mapbox">' +
      '<svg id="pmap" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Chart of the coast of North America in 1754"></svg>' +
      '</div><div class="pro-text" id="ptext"></div></div></div>' +
      '<div class="pro-night" id="pnight"><div class="pro-ntext"><div class="col" id="ntext"></div></div></div>' +
      '<button class="pro-chrome pro-back" id="pback" aria-label="Back">‹ Back</button>' +
      '<button class="pro-chrome pro-skip" id="pskip">Skip prologue</button>' +
      '<div class="pro-chrome pro-hint" id="phint"><span class="tri">▾</span> tap to continue</div></div>';

    var svg = root.querySelector("#pmap"), night = root.querySelector("#pnight"), page = root.querySelector("#ppage");
    var ntext = root.querySelector("#ntext"), ptext = root.querySelector("#ptext"), hint = root.querySelector("#phint"), stage = root.querySelector("#pstage");
    if (reduce) stage.classList.add("reduce-motion");

    // ---- The chart (a placeholder, drawn in code; §40.1) ----
    var K = 20, C = Math.cos(35 * Math.PI / 180), LON0 = -100, LAT0 = 53;
    function P(lon, lat) { return [(lon - LON0) * K * C, (LAT0 - lat) * K]; }
    function f1(n) { return n.toFixed(1); }
    function lin(pts, close) { return "M" + pts.map(function (p) { var q = P(p[0], p[1]); return f1(q[0]) + "," + f1(q[1]); }).join("L") + (close ? "Z" : ""); }
    function smooth(pts, close) {
      var q = pts.map(function (p) { return P(p[0], p[1]); }), n = q.length, d = "M" + f1(q[0][0]) + "," + f1(q[0][1]), last = close ? n : n - 1;
      for (var i = 0; i < last; i++) {
        var p0 = q[(i - 1 + n) % n], p1 = q[i], p2 = q[(i + 1) % n], p3 = q[(i + 2) % n];
        if (!close) { if (i === 0) p0 = p1; if (i + 2 >= n) p3 = p2; }
        d += "C" + f1(p1[0] + (p2[0] - p0[0]) / 6) + "," + f1(p1[1] + (p2[1] - p0[1]) / 6) + " " + f1(p2[0] - (p3[0] - p1[0]) / 6) + "," + f1(p2[1] - (p3[1] - p1[1]) / 6) + " " + f1(p2[0]) + "," + f1(p2[1]);
      }
      return d + (close ? "Z" : "");
    }
    function el(tag, a, parent, text) { var e = document.createElementNS(NS, tag); for (var k in a) e.setAttribute(k, a[k]); if (text != null) e.textContent = text; (parent || svg).appendChild(e); return e; }

    var landD = smooth(CH.MAINLAND, true) + Object.keys(CH.ISLANDS).map(function (k) { return smooth(CH.ISLANDS[k], true); }).join("");
    var bahD = CH.BAHAMAS.map(function (b) { var c = P(b[0], b[1]), rx = b[2] * K * C, ry = b[3] * K; return "M" + f1(c[0] - rx) + "," + f1(c[1]) + "a" + f1(rx) + "," + f1(ry) + " 0 1,0 " + f1(2 * rx) + ",0a" + f1(rx) + "," + f1(ry) + " 0 1,0 " + f1(-2 * rx) + ",0Z"; }).join("");
    var lakeD = CH.LAKES.map(function (l) { return smooth(l, true); }).join("");
    var defs = el("defs", {});
    var cp = el("clipPath", { id: "landclip" }, defs); el("path", { d: landD + bahD }, cp);
    var hf = el("pattern", { id: "hatchFr", width: 7, height: 7, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, defs);
    el("rect", { width: 7, height: 7, fill: "#eceef2" }, hf); el("line", { x1: 0, y1: 0, x2: 0, y2: 7, stroke: "#2f3f6b", "stroke-width": 1.7, "stroke-opacity": 0.62 }, hf);
    var sp = el("pattern", { id: "sea", width: 26, height: 9, patternUnits: "userSpaceOnUse" }, defs);
    el("path", { d: "M0,5 q3.25,-3 6.5,0 t6.5,0 t6.5,0 t6.5,0", fill: "none", stroke: "#8c6c3c", "stroke-width": 0.5, "stroke-opacity": 0.12 }, sp);
    el("rect", { x: -800, y: -400, width: 2400, height: 1600, fill: "#ede2c2" });
    el("rect", { x: -800, y: -400, width: 2400, height: 1600, fill: "url(#sea)" });
    // Rhumb lines fanning out from two roses, as on the author's sea chart.
    var rh = el("g", { stroke: "#5a4632", "stroke-width": 0.7, "stroke-opacity": 0.3, fill: "none" });
    [[-65, 32.5], [-93.5, 23.4]].forEach(function (o, k) {
      var c = P(o[0], o[1]);
      for (var i = 0; i < (k ? 16 : 32); i++) { var an = i * Math.PI / (k ? 8 : 16); el("path", { d: "M" + f1(c[0]) + "," + f1(c[1]) + "L" + f1(c[0] + Math.sin(an) * 1800) + "," + f1(c[1] - Math.cos(an) * 1800), "vector-effect": "non-scaling-stroke" }, rh); }
    });
    el("path", { d: landD + bahD, fill: "none", stroke: "#85745c", "stroke-width": 15, "stroke-opacity": 0.12, "stroke-linejoin": "round" });
    el("path", { d: landD + bahD, fill: "none", stroke: "#85745c", "stroke-width": 7, "stroke-opacity": 0.2, "stroke-linejoin": "round" });
    el("path", { d: landD + bahD, fill: "#e6d5a6" });
    var COL = { frisia: "#a14c17", avalon: "#8a6414", sweden: "#3e5f8a" };
    var tg = el("g", { "clip-path": "url(#landclip)" }), TERR_EL = {};
    ["sweden", "avalon", "france", "frisia"].forEach(function (k) {
      var grp = el("g", { "class": "terr" }, tg);
      el("path", { d: lin(CH.TERR[k], true), fill: k === "france" ? "url(#hatchFr)" : COL[k], "fill-opacity": k === "france" ? 0.95 : 0.5 }, grp);
      TERR_EL[k] = grp;
    });
    ["cuba", "jamaica", "puertoRico"].forEach(function (k) { el("path", { d: smooth(CH.ISLANDS[k], true), fill: COL.frisia, "fill-opacity": 0.5 }, TERR_EL.frisia); });
    el("path", { d: bahD, fill: COL.frisia, "fill-opacity": 0.6 }, TERR_EL.frisia);
    el("path", { d: lakeD, fill: "#ede2c2", stroke: "#3a2a18", "stroke-width": 1, "vector-effect": "non-scaling-stroke" });
    el("path", { d: landD + bahD, fill: "none", stroke: "#33241a", "stroke-width": 1.8, "stroke-linejoin": "round", "vector-effect": "non-scaling-stroke" });

    dressChart();
    // The chart's furniture: woods by latitude, soundings off the coast, the
    // ocean's name, ships and a rose. Seeded by position, so it never changes.
    function dressChart() {
      var seed = 7, rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      var inside = function (lon, lat, poly) { var c = false; for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) if ((poly[i][1] > lat) !== (poly[j][1] > lat) && lon < (poly[j][0] - poly[i][0]) * (lat - poly[i][1]) / (poly[j][1] - poly[i][1]) + poly[i][0]) c = !c; return c; };
      var near = function (lon, lat, d) { return CH.MAINLAND.some(function (p) { return Math.abs(p[0] - lon) < d && Math.abs(p[1] - lat) < d; }); };
      var KEEP = [[-76, 49.6, 7, 2.4], [-81.8, 36.8, 6.5, 2.2], [-99.2, 24, 5, 2]], woods = el("g", { fill: "none", stroke: "#4a3826", "stroke-width": 0.55, "stroke-opacity": 0.6, "stroke-linejoin": "round" }), deep = el("g", { fill: "#5a4632", "fill-opacity": 0.62, "font-size": 4.4, "text-anchor": "middle" });
      var TREE = { pine: "M0,-7L3,-3H1.500L4,1H-4L-1.500,-3H-3ZM0,1V3", round: "M-3,-1C-5,-4 -2,-7 0,-6C3,-7 5,-3 3,-1C2,1 -2,1 -3,-1ZM0,0V3", palm: "M0,3C1,0 0,-3 0,-4M0,-4C-2,-6 -4,-5 -5,-3M0,-4C2,-6 4,-5 5,-3M0,-4C-1,-7 -3,-7 -4,-6M0,-4C1,-7 3,-7 4,-6" };
      for (var i = 0, n = 0; i < 1600 && n < 330; i++) {
        var lon = -104 + rnd() * 44, lat = 17 + rnd() * 36;
        if (!inside(lon, lat, CH.MAINLAND) || near(lon, lat, 0.42) || CH.LAKES.some(function (l) { return inside(lon, lat, l); }) || KEEP.some(function (k) { return Math.abs(k[0] - lon) < k[2] && Math.abs(k[1] - lat) < k[3]; })) continue;
        var p = P(lon, lat), kind = lat < 31.5 ? "palm" : lat < 38 ? (rnd() < 0.6 ? "round" : "pine") : rnd() < 0.8 ? "pine" : "round";
        el("path", { d: TREE[kind], transform: "translate(" + f1(p[0]) + "," + f1(p[1]) + ") scale(" + (0.75 + rnd() * 0.4).toFixed(2) + ")" }, woods); n++;
      }
      for (i = 0, n = 0; i < 1500 && n < 130; i++) {
        lon = -98 + rnd() * 44; lat = 18 + rnd() * 30;
        if (inside(lon, lat, CH.MAINLAND) || !near(lon, lat, 2) || near(lon, lat, 0.3) || Object.keys(CH.ISLANDS).some(function (k) { return inside(lon, lat, CH.ISLANDS[k]); })) continue;
        p = P(lon, lat); el("text", { x: f1(p[0]), y: f1(p[1]) }, deep, String(3 + Math.floor(rnd() * 20))); n++;
      }
      var name = function (lon, lat, s, size) { var q = P(lon, lat); el("text", { x: q[0], y: q[1], "font-size": size, "letter-spacing": size * 0.24, fill: "#4a3826", "fill-opacity": 0.82, "text-anchor": "middle" }, null, s); };
      name(-62.4, 37.6, "THE WESTERN", 17); name(-62.4, 36.1, "OCEAN", 17); name(-89.5, 25.1, "Gulf of Mexico", 11);
      [[-69.4, 30.4, 0.7], [-57.6, 42, 0.9], [-84.3, 25.3, 0.5], [-72.4, 37.7, 0.5]].forEach(function (s) {
        var q = P(s[0], s[1]);
        el("path", { d: "M-15,2C-14,7 -11,10 -9,11H10C13,8 15,5 16,1L9,3H-9ZM16,1L24,-4M-7,2V-16M1,2V-21M9,2V-15M-12,-14Q-7,-12 -2,-14L-1,-7Q-7,-5 -13,-7ZM-13,-5Q-7,-3 -1,-5V1H-13ZM-5,-19Q1,-17 7,-19L8,-10Q1,-8 -6,-10ZM-6,-8Q1,-6 8,-8V0H-6ZM5,-13Q9,-11 14,-13L15,-6Q9,-4 4,-6ZM-18,14q3,-2 6,0t6,0t6,0t6,0t6,0t6,0", transform: "translate(" + f1(q[0]) + "," + f1(q[1]) + ") scale(" + s[2] + ")", fill: "#e6d5a6", stroke: "#33241a", "stroke-width": 1.1, "stroke-linejoin": "round" });
      });
      [[-65, 32.5, 0.72], [-93.5, 23.4, 0.3]].forEach(function (s) { var q = P(s[0], s[1]), r = el("g", { transform: "translate(" + f1(q[0]) + "," + f1(q[1]) + ") scale(" + s[2] + ")" }); r.innerHTML = ROSE; });
    }

    // Marks and labels are anchored at their point and counter-scaled as the
    // camera zooms, so they stay readable.
    var PINS = [];
    function pin(lon, lat, parent, cls) { var p = P(lon, lat); var gr = el("g", { "class": cls || "" }, parent || svg); PINS.push({ g: gr, x: p[0], y: p[1] }); return gr; }
    function txt(parent, s, x, y, size, fillc, cls, anchor) { return el("text", { x: x, y: y, "font-size": size, fill: fillc, "class": cls + " halo", "text-anchor": anchor || "middle" }, parent, s); }
    var LBL = {};
    function label(k, lon, lat, big, small) {
      var gr = pin(lon, lat, null, "terr"); LBL[k] = gr;
      var col = { sweden: "#2c4566", avalon: "#5c430b", france: "#2f3f6b", frisia: "#6e310d" }[k];
      txt(gr, big, 0, 0, 34, col, "lbl"); if (small) txt(gr, small, 0, 21, 16.5, col, "lbl sub");
    }
    label("sweden", -76, 50.2, "SWEDEN", "Vinland");
    label("avalon", -81.8, 37.4, "AVALON", "Scottish North America");
    label("france", -97.4, 24.9, "FRANCE", "Louisiana · Mexico");
    label("frisia", -75.4, 28.4, "FRISIA", "Florida · the Bahamas · Cuba");
    function flame(gr, col) { return el("path", { d: "M0,-13c4,6 9,9 4.5,14c-1.5,3 -7.5,3 -9,0c-3,-4.5 1.5,-8 4.5,-14Z", fill: col || "#c99f45", stroke: "#7a2416", "stroke-width": 1.1 }, gr); }
    var CITY = CH.CITY, mk = el("g", {});
    var gJack = el("g", { "class": "mk" }, mk);
    ["pensacola", "mobile", "neworleans", "galveston", "campeche", "belize"].forEach(function (c) { flame(pin(CITY[c][0], CITY[c][1], gJack)); });
    var vg = pin(CITY.veracruz[0], CITY.veracruz[1], gJack);
    el("path", { d: "M-6,-6L6,6M6,-6L-6,6", stroke: "#7a2416", "stroke-width": 2.4, "stroke-linecap": "round" }, vg);
    txt(vg, "Veracruz · repulsed, 1751", 0, -14, 15, "#2a1c10", "chip", "middle");
    txt(pin(-89.8, 26.4, gJack), "Amber Jack’s raids, 1745–1751", 0, 0, 17, "#2a1c10", "chip");
    var gCF = el("g", { "class": "mk" }, mk), cfg = pin(-77.45, 33.45, gCF);
    el("path", { d: "M-9,-9L9,9M9,-9L-9,9", stroke: "#7a2416", "stroke-width": 3.2, "stroke-linecap": "round" }, cfg);
    txt(cfg, "Battle of Cape Fear", 14, 0, 17, "#2a1c10", "chip", "start"); txt(cfg, "July 1752", 14, 18, 15, "#5e4528", "chip", "start");
    // Routes: Deadman's two legs, or the voyage home-to-Ocracoke.
    var LEGS = opts.kind === "closing" ? [CH.HOME_LEGS[opts.home] || CH.HOME_LEGS.Charleston] : CH.LEGS;
    var gRoute = el("g", {}, mk), routes = [];
    LEGS.forEach(function (leg, i) {
      var d = smooth(leg, false), m = el("mask", { id: "rm" + i, maskUnits: "userSpaceOnUse", x: -800, y: -400, width: 2400, height: 1600 }, defs);
      var r = el("path", { d: d, fill: "none", stroke: "#fff", "stroke-width": 14, "stroke-linecap": "round" }, m);
      el("path", { d: d, fill: "none", stroke: "#7a2416", "stroke-width": 3, "stroke-dasharray": "1 8", "stroke-linecap": "round", "vector-effect": "non-scaling-stroke", mask: "url(#rm" + i + ")" }, gRoute);
      routes.push(r);
    });
    var gRM = el("g", {}, mk), RM = {};
    function rmark(key, city, line1, line2, dx, dy, anchor) {
      var gr = el("g", { "class": "mk" }, gRM); var pg = pin(CITY[city][0], CITY[city][1], gr); flame(pg, "#c0472f");
      txt(pg, line1, dx, dy, 17, "#2a1c10", "chip", anchor); if (line2) txt(pg, line2, dx, dy + 18, 15, "#5e4528", "chip", anchor); RM[key] = gr;
    }
    if (opts.kind === "closing") {
      var hc = (opts.home || "Charleston").toLowerCase();
      rmark("home", hc, opts.home || "Charleston", null, hc === "baltimore" ? -12 : -12, hc === "charleston" ? -16 : 8, "end");
    } else {
      rmark("bal", "baltimore", "Baltimore", "September 1752", -12, -4, "end");
      rmark("sav", "savannah", "Savannah", "June 1753", -12, 10, "end");
      rmark("cha", "charleston", "Charleston", "June 1753", 10, -26, "start");
    }
    var gOcr = el("g", { "class": "mk" }, mk), og = pin(CITY.ocracoke[0], CITY.ocracoke[1], gOcr);
    el("circle", { r: 14, fill: "none", stroke: "#7a2416", "stroke-width": 1.8, "class": "ocr-glow" }, og); el("circle", { r: 4.5, fill: "#7a2416" }, og);
    txt(og, "Ocracoke", 20, 6, 19, "#2a1c10", "chip", "start");

    // ---- The camera ----
    function box(v) { var a = P(v[0], v[3]), b = P(v[1], v[2]); return [a[0], a[1], b[0] - a[0], b[1] - a[1]]; }
    var VIEWS = {}; Object.keys(CH.VIEWS).forEach(function (k) { VIEWS[k] = box(CH.VIEWS[k]); });
    var cam = null, camTarget = null, camAnim = null;
    function fitAspect(v) {
      var W = svg.clientWidth || 800, H = svg.clientHeight || 700, a = W / H, x = v[0], y = v[1], w = v[2], h = v[3];
      if (w / h < a) { var nw = h * a; x -= (nw - w) / 2; w = nw; } else { var nh = w / a; y -= (nh - h) / 2; h = nh; }
      return [x, y, w, h];
    }
    function applyCam(v) {
      // The small lines under the powers' names can't be read on a phone's full chart.
      svg.classList.toggle("tiny", (svg.clientWidth || 800) < 520 && v[2] > VIEWS.full[2] * 0.8);
      cam = v; svg.setAttribute("viewBox", v.map(f1).join(" "));
      var k = Math.pow(v[2] / VIEWS.full[2], 0.62);
      if ((svg.clientWidth || 800) < 520) k *= 1.25;
      PINS.forEach(function (p) { p.g.setAttribute("transform", "translate(" + f1(p.x) + "," + f1(p.y) + ") scale(" + k.toFixed(3) + ")"); });
    }
    function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
    function setCamera(name, animate) {
      camTarget = name; var to = fitAspect(VIEWS[name]); if (camAnim) cancelAnimationFrame(camAnim);
      if (!animate || !cam || reduce) { applyCam(to); return; }
      var from = cam.slice(), t0 = performance.now(), dur = 1600;
      (function step(now) { var t = Math.min(1, (now - t0) / dur), e = ease(t); applyCam(from.map(function (a, i) { return a + (to[i] - a) * e; })); if (t < 1) camAnim = requestAnimationFrame(step); else camAnim = null; })(t0);
    }
    function onResize() { if (camTarget) applyCam(fitAspect(VIEWS[camTarget])); }
    globalThis.addEventListener("resize", onResize);
    routes.forEach(function (r) { var L = r.getTotalLength(); r.style.strokeDasharray = L; r.style.strokeDashoffset = L; r.dataset.len = L; });

    // ---- Sequencing ----
    var timers = [];
    function later(fn, ms) { var id = setTimeout(function () { timers = timers.filter(function (x) { return x !== id; }); fn(); }, reduce ? 0 : ms); timers.push(id); }
    function finishTimers() { timers.forEach(function (id) { clearTimeout(id); }); timers = []; }
    var hintTimer = null;
    function showHintSoon(on) { clearTimeout(hintTimer); hint.classList.remove("in"); if (on) hintTimer = setTimeout(function () { hint.classList.add("in"); }, reduce ? 0 : 1500); }
    function animRoute(i, ms, onDone) {
      var r = routes[i], L = +r.dataset.len; r.style.transition = "none"; r.style.strokeDashoffset = L; r.getBoundingClientRect();
      r.style.transition = reduce ? "none" : "stroke-dashoffset " + ms + "ms ease-in-out"; r.style.strokeDashoffset = 0; if (onDone) later(onDone, ms);
    }
    function setRoute(i, on) { var r = routes[i]; r.style.transition = "none"; r.style.strokeDashoffset = on ? 0 : r.dataset.len; }
    function show(gr, on) { if (gr) gr.classList.toggle("in", !!on); }
    function lit(p, on) { var s = root.querySelector(".pw-" + p); if (s) s.classList.toggle("lit", on); }
    var powers = ["frisia", "avalon", "sweden", "france"];

    var ORDER = opts.kind === "closing" ? ["home", "sail"] : ["powers", "jackRaids", "capeFear", "route", "dawn", "ocracoke"];
    var CAMERA = opts.kind === "closing" ? { home: "home", sail: "home" } : { powers: "full", jackRaids: "gulf", capeFear: "capeFear", route: "route", dawn: "coast", ocracoke: "coast" };
    function applyState(cue, animate) {
      finishTimers();
      var n = cue ? ORDER.indexOf(cue) : -1;
      if (n >= 0) setCamera(CAMERA[cue], animate);
      if (opts.kind === "closing") {
        powers.forEach(function (p) { show(TERR_EL[p], n >= 0); show(LBL[p], false); });
        show(RM.home, n >= 0);
        if (n === 1 && animate) { setRoute(0, false); show(gOcr, false); animRoute(0, 3000, function () { show(gOcr, true); }); }
        else { setRoute(0, n >= 1); show(gOcr, n >= 1); }
        return;
      }
      if (n === 0 && animate) {
        powers.forEach(function (p, i) {
          show(TERR_EL[p], false); show(LBL[p], false); lit(p, false);
          later(function () { show(TERR_EL[p], true); show(LBL[p], true); lit(p, true); }, 700 + i * 1100);
        });
      } else powers.forEach(function (p) { show(TERR_EL[p], n >= 0); show(LBL[p], n >= 0); lit(p, n >= 0); });
      show(gJack, n === 1); show(gCF, n === 2);
      var R = [RM.bal, RM.sav, RM.cha];
      if (n === 3 && animate) {
        R.forEach(function (m) { show(m, false); }); [0, 1].forEach(function (i) { setRoute(i, false); });
        later(function () {
          animRoute(0, 2800, function () {
            show(RM.bal, true);
            later(function () { animRoute(1, 3200, function () { show(RM.cha, true); }); }, 700);
            later(function () { show(RM.sav, true); }, 700 + 2900);
          });
        }, 1200);
      } else { [0, 1].forEach(function (i) { setRoute(i, n >= 3); }); R.forEach(function (m) { show(m, n >= 3); }); }
      gRoute.style.transition = gRM.style.transition = "opacity 1s"; gRoute.style.opacity = n >= 4 ? 0.35 : 1; gRM.style.opacity = n >= 4 ? 0.4 : 1;
      show(gOcr, n >= 5);
    }

    var si = 0, pi = -1, busy = false, done = false;
    function lastCueUpTo(s, p) { var c = null; for (var i = 0; i <= s; i++) { var ps = SCREENS[i].paras, lim = i === s ? p : ps.length - 1; for (var j = 0; j <= lim; j++) if (ps[j] && ps[j].cue) c = ps[j].cue; } return c; }
    function setBg(bg) { var paper = bg === "page"; night.classList.toggle("gone", paper); page.classList.toggle("on", paper); stage.classList.toggle("paper", paper); }
    function boxFor() { return SCREENS[si].bg === "page" ? ptext : ntext; }
    function buildScreen() {
      var sc = SCREENS[si], bx = boxFor(), duo = null; ntext.innerHTML = ""; ptext.innerHTML = "";
      if (sc.portrait) {
        var f = document.createElement("figure"); f.className = "oil";
        f.innerHTML = '<div class="frame"><img alt="" src="' + opts.assetUrl(sc.portrait.src) + '"></div><figcaption>' + sc.portrait.cap + "<small>" + sc.portrait.sub + "</small></figcaption>";
        // The words keep to their own column, so none runs under the portrait (1-6).
        duo = document.createElement("div"); duo.className = "duo"; duo.appendChild(f); bx.appendChild(duo);
      }
      sc.paras.forEach(function (pa, i) {
        var p = document.createElement("p"); p.className = "t" + (pa.cls ? " " + pa.cls : ""); p.innerHTML = fill(pa.html); (duo && !i ? duo : bx).appendChild(p);
        if (pa.rule) {
          var r = document.createElementNS(NS, "svg"); r.setAttribute("viewBox", "0 0 220 18"); r.setAttribute("class", "year-rule");
          r.innerHTML = '<line x1="0" y1="9" x2="96" y2="9" stroke="#c99f45"/><path d="M110,3L116,9L110,15L104,9Z" fill="#7a2416" stroke="#c99f45" stroke-width=".8"/><line x1="124" y1="9" x2="220" y2="9" stroke="#c99f45"/>';
          bx.appendChild(r);
        }
      });
      var end = sc.paras.filter(function (x) { return x.end; })[0];
      if (end) {
        var b = document.createElement("div"); b.innerHTML = '<button class="pro-end" id="pend">' + end.end + "</button>"; bx.appendChild(b);
        b.querySelector("button").addEventListener("click", function (e) { e.stopPropagation(); finish(); });
      }
    }
    function revealPara(j, animate) {
      var bx = boxFor(), ps = bx.querySelectorAll("p.t");
      bx.getBoundingClientRect();
      requestAnimationFrame(function () {
        for (var k = 0; k < ps.length; k++) ps[k].classList.toggle("in", k <= j);
        var fig = bx.querySelector("figure.oil"); if (fig) fig.classList.add("in");
        var r = bx.querySelector(".year-rule"); if (r && SCREENS[si].paras[j] && SCREENS[si].paras[j].rule) r.classList.add("in");
      });
      var pa = SCREENS[si].paras[j];
      if (pa && pa.cue) applyState(pa.cue, animate); else if (SCREENS[si].bg === "page") applyState(lastCueUpTo(si, j), false);
      var eb = root.querySelector("#pend"); if (eb) eb.classList.toggle("show", !!(pa && pa.end));
      showHintSoon(!(pa && pa.end));
    }
    function revealWithPartner(animate) {
      revealPara(pi, animate);
      var nx = SCREENS[si].paras[pi + 1];
      if (nx && nx.with) { pi += 1; var keep = pi; later(function () { if (pi === keep) revealPara(keep, false); }, 1100); }
    }
    function enterScreen(ns, np, animate, first) {
      busy = true; finishTimers(); showHintSoon(false);
      if (!first) Array.prototype.forEach.call(boxFor().querySelectorAll("p.t,figure.oil"), function (p) { p.classList.remove("in"); });
      var bgChange = first || SCREENS[ns].bg !== SCREENS[si].bg;
      setTimeout(function () {
        si = ns; buildScreen(); setBg(SCREENS[si].bg);
        if (SCREENS[si].bg === "page" && !cam) applyCam(fitAspect(VIEWS[opts.kind === "closing" ? "home" : "full"]));
        if (SCREENS[si].bg !== "page" && opts.kind !== "closing") applyState(null, false);
        setTimeout(function () { pi = np; revealWithPartner(animate); busy = false; }, (!animate || reduce) ? 0 : (bgChange ? (first ? 700 : 900) : 150));
      }, (!animate || reduce || first) ? 0 : 900);
    }
    function advance() {
      if (busy || done) return;
      if (timers.length) {
        finishTimers(); var pa = SCREENS[si].paras[pi]; if (pa && pa.cue) applyState(pa.cue, false);
        Array.prototype.forEach.call(boxFor().querySelectorAll("p.t"), function (p, k) { if (k <= pi) p.classList.add("in"); });
        showHintSoon(true); return;
      }
      if (pi < SCREENS[si].paras.length - 1) { pi += 1; revealWithPartner(true); return; }
      if (si < SCREENS.length - 1) enterScreen(si + 1, 0, true);
    }
    function goBack() {
      if (busy) return; finishTimers();
      if (pi > 0 && !SCREENS[si].paras[pi].with) { pi -= 1; revealPara(pi, false); return; }
      if (si > 0) { var ns = si - 1; enterScreen(ns, SCREENS[ns].paras.length - 1, false); }
    }
    function cleanup() {
      done = true; finishTimers(); clearTimeout(hintTimer);
      globalThis.removeEventListener("resize", onResize);
      document.removeEventListener("keydown", onKey);
    }
    function finish() { if (done) return; cleanup(); opts.onDone(); }
    function onKey(e) {
      if (done) return;
      if ([" ", "Enter", "ArrowRight", "ArrowDown"].indexOf(e.key) >= 0) { e.preventDefault(); advance(); }
      if (["ArrowLeft", "ArrowUp", "Backspace"].indexOf(e.key) >= 0) { e.preventDefault(); goBack(); }
      if (e.key === "Escape") finish();
    }
    stage.addEventListener("click", function () { advance(); });
    root.querySelector("#pback").addEventListener("click", function (e) { e.stopPropagation(); goBack(); });
    root.querySelector("#pskip").addEventListener("click", function (e) { e.stopPropagation(); finish(); });
    document.addEventListener("keydown", onKey);
    if (opts.kind === "closing") root.querySelector("#pskip").textContent = "Skip";
    // A beat of darkness before the first words.
    setTimeout(function () { if (!done) enterScreen(0, 0, true, true); }, reduce ? 0 : 700);
    return { stop: cleanup };
  }

  PC.prologue = { play: play };
})();
