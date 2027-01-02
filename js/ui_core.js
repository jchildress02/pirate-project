/* Pirate Chronicle — drawing the screen: the shared pieces.
 *
 * Words, icons, chips, bars, art frames, the roll badges and odds, scrolling, and the
 * helpers every screen uses. Also PC.ui itself: the parts share their functions through it.
 *
 * The look is §38 and what each screen holds is §41. The drawing files read
 * from the engine (PC.scenes, PC.checks, PC.node...) and call back into it;
 * no game rules live in any of them. How the files fit together:
 *   - Each takes what it needs from the files loaded before it at its head,
 *     and calls a later file's function as UI.name().
 *   - What a button does is an entry in UI.handlers, added by the file whose
 *     screen holds the button: UI.handle({ name: function (el) {...} }).
 *   - A value several files change lives on UI (UI.menu, UI.mgMark...).
 *   - The game being played is the plain `state` in every file. Only
 *     UI.setState() may replace it, so that all of them see the new one.
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});
  var UI = (PC.ui = PC.ui || {});

  var state = null;
  var followers = [];
  UI.setState = function (s) { state = s; followers.forEach(function (f) { f(s); }); return s; };
  UI.follow = function (f) { followers.push(f); f(state); };
  UI.handlers = {};
  UI.handle = function (more) { Object.keys(more).forEach(function (k) { UI.handlers[k] = more[k]; }); };

  UI.root = null;
  var BUILD = "Build 0.17";

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  // Paragraphs on blank lines; *stage business* in italics (§33.3.3).
  function prose(text) {
    return String(text || "").split(/\n\n+/).filter(Boolean).map(function (p) {
      return "<p>" + inline(p) + "</p>";
    }).join("");
  }
  function inline(t) { return esc(smart(t)).replace(/\*([^*]+)\*/g, "<em>$1</em>").replace(/\n/g, "<br>"); }

  // Printer's quotes: curly ones suit the page better than straight ones, so "this" becomes “this” and don't becomes don’t.
  function smart(t) {
    return String(t == null ? "" : t)
      .replace(/(^|[\s(\[\u2014-])"/g, "$1\u201c").replace(/"/g, "\u201d")
      .replace(/(^|[\s(\[\u2014-])'/g, "$1\u2018").replace(/'/g, "\u2019");
  }

  // Images: a file path, or the inlined copy in the single-file build.
  function assetUrl(path) { return esc((PC.assets && PC.assets[path]) || path); }

  // One "tap for the explanation", for any tag, term or figure: UI.tip(html, text, title)
  // marks the words, and wireTips (below) opens the card, on a tap, a key or a
  // hovering mouse. Not for words inside a button: the button wins.
  function tip(html, text, title, cls) {
    return text ? '<span class="tip' + (cls ? " " + cls : "") + '" tabindex="0" role="button" data-tip="' + esc(text) + '"' + (title ? ' data-tiptitle="' + esc(title) + '"' : "") + ">" + html + "</span>" : html;
  }
  var tipFor = null, tipHeld = false;
  function closeTip() { document.querySelectorAll(".tipbox").forEach(function (x) { x.remove(); }); tipFor = null; tipHeld = false; }
  function openTip(el) {
    closeTip();
    var box = document.createElement("div"), home = el.closest("[class*='mood-']"), mood = home && /mood-\w+/.exec(home.className);
    box.className = "tipbox " + (mood ? mood[0] : ""); box.setAttribute("role", "tooltip");
    box.innerHTML = (el.dataset.tiptitle ? "<b>" + esc(smart(el.dataset.tiptitle)) + "</b>" : "") + esc(smart(el.dataset.tip || el.dataset.hovertip));
    document.body.appendChild(box);
    var r = el.getBoundingClientRect(), b = box.getBoundingClientRect(), vw = document.documentElement.clientWidth, vh = globalThis.innerHeight;
    box.style.left = Math.round(Math.max(10, Math.min(vw - b.width - 10, r.left + r.width / 2 - b.width / 2))) + "px";
    box.style.top = Math.round(r.bottom + 8 + b.height < vh - 76 || r.top < b.height + 16 ? r.bottom + 8 : r.top - b.height - 8) + "px";
    tipFor = el;
  }
  var tipsWired = false;
  function wireTips() {
    closeTip(); // the page was redrawn: its card goes with it
    if (tipsWired) return;
    tipsWired = true;
    var at = function (ev) { var t = ev.target.closest && ev.target.closest("[data-tip]"); return t && !t.parentNode.closest("button, label, a") ? t : null; };
    // A whole button that explains itself when the mouse rests on it.
    var hov = function (ev) { return ev.target.closest && ev.target.closest("[data-hovertip]"); };
    // Caught on the way down, so a panel that stops its clicks can't hide one.
    document.addEventListener("click", function (ev) {
      var t = at(ev);
      if (!t) { if (tipFor) closeTip(); return; }
      ev.stopPropagation(); ev.preventDefault();
      if (tipFor === t && tipHeld) return closeTip();
      openTip(t); tipHeld = true;
    }, true);
    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape") return closeTip();
      var t = (ev.key === "Enter" || ev.key === " ") && at(ev);
      if (t && ev.target === t) { ev.preventDefault(); if (tipFor === t) closeTip(); else { openTip(t); tipHeld = true; } }
    });
    document.addEventListener("pointerover", function (ev) { var t = ev.pointerType === "mouse" && (at(ev) || hov(ev)); if (t && tipFor !== t) openTip(t); });
    document.addEventListener("pointerout", function (ev) { if (ev.pointerType === "mouse" && tipFor && !tipHeld && (at(ev) || hov(ev)) === tipFor && !tipFor.contains(ev.relatedTarget)) closeTip(); });
    document.addEventListener("scroll", function () { if (tipFor) closeTip(); }, { passive: true, capture: true });
  }

  // "a sailor", "an official"
  function aOrAn(word) { return (/^[aeiou]/i.test(word) ? "an " : "a ") + word; }
  function pct(x) { return Math.round(x * 100) + "%"; }
  function signed(n) { return (n > 0 ? "+" : n < 0 ? "−" : "±") + Math.abs(n); }
  function gold(n) { return (Math.round(n * 100) / 100).toLocaleString("en-US"); }
  function plural(n, one, many) { return n + " " + (n === 1 ? one : (many || one + "s")); }
  function titleCase(s) { return String(s).replace(/(^|\s)([a-z])/g, function (m, a, b) { return a + b.toUpperCase(); }); }

  // ---- Settings (kept in this browser, apart from any save; §41.2) -------

  var SETTINGS_KEY = "pirate-chronicle-settings";
  function loadSettings() {
    var s = { dev: false, reduceMotion: false };
    try { var t = JSON.parse(globalThis.localStorage.getItem(SETTINGS_KEY) || "{}"); Object.keys(t).forEach(function (k) { s[k] = t[k]; }); } catch (e) { /* ignore */ }
    return s;
  }
  var settings = loadSettings();
  function saveSettings() { try { globalThis.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) { /* ignore */ } }
  function reducedMotion() {
    if (settings.reduceMotion) return true;
    try { return globalThis.matchMedia && globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; }
  }

  // ---- Inks, icons and ornaments (§38.2, §38.6) ---------------------------

  var INK = { ink: "var(--ink)", faded: "var(--faded)", oxblood: "var(--accent)", good: "var(--good)", mid: "var(--mid)", bad: "var(--bad)",
    frisia: "var(--frisia)", avalon: "var(--avalon)", pirates: "var(--pirates)", sea: "var(--sea)", none: "var(--faded)" };
  var FACTION = { frisia: "Frisia", avalon: "Avalon", pirates: "Pirates" };

  var I = {
    gold: '<circle cx="10" cy="10" r="7.5"/><circle cx="10" cy="10" r="4.8"/><path d="M10 7.5v5"/>',
    treasure: '<path d="M3 9h14v8H3z"/><path d="M3 9q0-5 7-5t7 5"/><path d="M3 12h14"/><rect x="8.5" y="11" width="3" height="3"/>',
    prov: '<path d="M5 3h10q2 7 0 14H5q-2-7 0-14z"/><path d="M4 7h12M4 13h12"/>',
    hull: '<path d="M2 10h16l-3 6H5z"/><path d="M10 10V2l6 6h-6"/>',
    morale: '<circle cx="10" cy="10" r="7.5"/><path d="M6.5 11.5q3.5 3.5 7 0"/><path d="M7.5 7.5v1M12.5 7.5v1"/>',
    pressure: '<path d="M5 12a4 4 0 0 1 1-8a5 5 0 0 1 9 2a3 3 0 0 1 0 6z"/><path d="M10 12l-2 4h3l-2 3"/>',
    standing: '<path d="M5 18V2"/><path d="M5 3h10l-3 3.5L15 10H5z" fill="currentColor" fill-opacity=".85"/>',
    heat: '<path d="M10 2q5 5 4 10a4 4 0 0 1-8 0q0-3 2-5q0 3 2 3q1-4 0-8z" fill="currentColor" fill-opacity=".8"/>',
    dread: '<path d="M4 9a6 6 0 0 1 12 0v3l-2 1v3H6v-3l-2-1z"/><circle cx="7.5" cy="9.5" r="1.5"/><circle cx="12.5" cy="9.5" r="1.5"/><path d="M8.5 16v-2M11.5 16v-2"/>',
    rel: '<circle cx="6.5" cy="6" r="2.6"/><circle cx="13.5" cy="6" r="2.6"/><path d="M1.5 17q0-6 5-6q2.5 0 3.5 1.5q1-1.5 3.5-1.5q5 0 5 6"/><path d="M10 15.5l-1.2-1.1a.9.9 0 0 1 1.2-1.3a.9.9 0 0 1 1.2 1.3z" fill="currentColor"/>',
    officer: '<circle cx="8" cy="6" r="3"/><path d="M2 17q0-6 6-6t6 6"/><path d="M16 4v8M13.5 6.5L16 4l2.5 2.5"/>',
    person: '<circle cx="10" cy="6" r="3.2"/><path d="M3.5 17.5q0-6.5 6.5-6.5t6.5 6.5"/>',
    cond: '<path d="M3 13L13 3l4 4L7 17z"/><path d="M8 8l4 4M9 7l1 1M12 10l1 1"/>',
    // A wound (Playtest Pins 0.12, 2-8): a drop of blood.
    wound: '<path d="M10 2q6 7 6 11a6 6 0 0 1-12 0q0-4 6-11z" fill="currentColor" fill-opacity=".85"/>',
    tag: '<path d="M3 3h7l7 7l-7 7l-7-7z"/><circle cx="7" cy="7" r="1.5"/>',
    item: '<path d="M10 2l6 6l-6 10L4 8z"/><path d="M4 8h12M7 8l3 10l3-10"/>',
    rumor: '<path d="M4 3h10v14H6a2 2 0 0 1-2-2z"/><path d="M14 3a2 2 0 0 1 2 2v2h-2M7 7h5M7 10h5M7 13h3"/>',
    lead: '<circle cx="10" cy="10" r="7.5"/><path d="M10 4l2 6l-2 6l-2-6z"/>',
    clock: '<path d="M5 2h10M5 18h10M6 2q0 5 4 8q4-3 4-8M6 18q0-5 4-8q4 3 4 8"/>',
    port: '<path d="M4 18V7h12v11M4 7V3h2.5v2h2.5V3h2v2h2.5V3H16v4"/><path d="M8.5 18v-4a1.5 1.5 0 0 1 3 0v4"/>',
    dfear: '<circle cx="10" cy="10" r="8"/><path d="M6 9a4 4 0 0 1 8 0v2l-1.3.7V14H7.3v-2.3L6 11z" fill="currentColor" fill-opacity=".25"/><circle cx="8.3" cy="9.3" r="1"/><circle cx="11.7" cy="9.3" r="1"/>',
    dgood: '<circle cx="10" cy="10" r="8"/><path d="M10 14.5l-3.6-3.4a2.2 2.2 0 0 1 3.6-2.6a2.2 2.2 0 0 1 3.6 2.6z" fill="currentColor" fill-opacity=".35"/>',
    dsea: '<circle cx="10" cy="10" r="8"/><circle cx="10" cy="6.3" r="1.3"/><path d="M10 7.6v7.4M7.5 9.5h5M5.8 12.2q1.2 2.8 4.2 2.8t4.2-2.8"/>',
    ap: '<circle cx="10" cy="10" r="3.5"/><path d="M10 2v2.5M10 15.5V18M2 10h2.5M15.5 10H18M4.3 4.3l1.8 1.8M13.9 13.9l1.8 1.8M4.3 15.7l1.8-1.8M13.9 6.1l1.8-1.8"/>',
    journal: '<path d="M4 3h11v14H4z"/><path d="M7 3v14M9 7h4M9 10h4"/>',
    captain: '<path d="M3 8q7-6 14 0q-2 2-7 2t-7-2z"/><circle cx="10" cy="13" r="3"/><path d="M5 19q0-3 5-3t5 3"/>',
    notes: '<path d="M4 16l1-4L14 3l3 3l-9 9z"/><path d="M12 5l3 3"/>',
    menu: '<path d="M4 6h12M4 10h12M4 14h12"/>',
    ship: '<path d="M3 13h14l-3 4H6z"/><path d="M10 13V2M10 3l5 7h-5M10 4l-5 7h5"/>',
    up: '<path d="M4 13l6-7l6 7"/>',
    down: '<path d="M4 7l6 7l6-7"/>',
    x: '<path d="M5 5l10 10M15 5L5 15"/>',
  };
  function ic(k, cls, sw) {
    return '<svg' + (cls ? ' class="' + cls + '"' : "") + ' viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="' + (sw || 1.4) + '" stroke-linecap="round" stroke-linejoin="round">' + I[k] + "</svg>";
  }
  function med(k, ink) { return '<span class="med" style="color:' + (INK[ink] || INK.ink) + '">' + ic(k) + "</span>"; }
  function chip(c) { return '<li class="fx">' + med(c.icon, c.ink) + (c.html || esc(c.text)) + "</li>"; }
  function chips(list) { list = (list || []).filter(Boolean); return list.length ? '<ul class="effects">' + list.map(chip).join("") + "</ul>" : ""; }
  // Dirty goods, hulls and prizes (B44 of the M5 playtest): the name in
  // oxblood with a small black spot after it, never color alone; hover or
  // tap says what it means. Clean ones are unmarked.
  var DIRTY_TIP = "Dirty: only a fence will buy it.";
  // A ship is sold at a yard, not a fence (pin 1-9).
  var DIRTY_HULL_TIP = "Dirty: only a no-control yard or a fence will buy her.";
  function dirtyName(name, dirty, raw, hull) {
    var n = raw ? name : esc(name);
    return dirty ? '<span class="dirty tip plain" data-tip="' + (hull ? DIRTY_HULL_TIP : DIRTY_TIP) + '" tabindex="0">' + n + '<span class="spot" aria-label="dirty"> ●</span></span>' : n;
  }
  // Effect chips for the node's services (G4): gold, morale, hull.
  function goldChip(n, pot) { return n ? { icon: "gold", text: (n > 0 ? "+" : "−") + gold(Math.abs(n)) + " " + (pot === "purse" ? "your purse" : "crew gold"), ink: n > 0 ? "good" : "mid" } : null; }
  function moraleChip(n) { return n ? { icon: "morale", text: "Crew morale " + (n > 0 ? "+" : "−") + Math.abs(n), ink: n > 0 ? "good" : "bad" } : null; }
  function textChip(icon, text, ink) { return text ? { icon: icon, text: text, ink: ink || null } : null; }

  // The divider (§38 as replaced by the overhaul): rope, wrought iron, or a
  // skull over crossed cutlasses. All three are drawn; the screen's ornament
  // (js/mood.js) shows one (css .dv-*).
  var ROPE = (function () { var d = "M10 9"; for (var x = 10; x < 670; x += 20) d += "q5 -7 10 0t10 0"; return d; })();
  var DIVIDER = '<svg class="divider" viewBox="0 0 680 26" preserveAspectRatio="xMidYMid meet" aria-hidden="true">' +
    '<g class="dv dv-rope" transform="translate(0 4)"><path d="' + ROPE + '" fill="none" stroke="var(--gilt)" stroke-width="3.4" opacity=".75"/><path d="' + ROPE + '" fill="none" stroke="var(--bg0)" stroke-width=".9" stroke-dasharray="3 5"/></g>' +
    '<g class="dv dv-iron" fill="none" stroke="currentColor" stroke-width="1.8" transform="translate(0 2)"><path d="M60 11H296M384 11H620"/><path d="M296 11c10-11 26-11 26 0c0 7-10 7-10 1M384 11c-10-11-26-11-26 0c0 7 10 7 10 1"/><path d="M340 2l6 9l-6 9l-6-9z" fill="var(--gilt)"/></g>' +
    '<g class="dv dv-skull"><path d="M60 13H290M390 13H620" stroke="var(--rule)" stroke-width="1.4"/><path d="M302 5q30 4 62 19M378 5q-30 4-62 19" fill="none" stroke="var(--accent)" stroke-width="2.4" stroke-linecap="round"/><path d="M302 24l9-4M378 24l-9-4" stroke="var(--gilt)" stroke-width="3" stroke-linecap="round"/>' +
      '<path d="M340 2c-7 0-10 4.500-10 9c0 3 1.600 4.500 2.400 7.500h15.200c.8-3 2.400-4.500 2.400-7.500c0-4.500-3-9-10-9z" fill="var(--head)"/><circle cx="336.300" cy="11" r="2.300" fill="var(--bg0)"/><circle cx="343.700" cy="11" r="2.300" fill="var(--bg0)"/><path d="M336 18.500v4.500M340 18.500v4.500M344 18.500v4.500" stroke="var(--head)" stroke-width="2.600"/></g></svg>';
  var CARET = '<svg class="caret" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5L6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';

  // The generated officer's silhouette: hatched head and shoulders, no hat (§38.3).
  var silN = 0;
  function sil(w, h) {
    var id = "hx" + (silN++);
    return '<svg class="sil" viewBox="0 0 44 66" role="img" aria-label="No portrait yet" style="width:' + w + "px;height:" + h + 'px;background:var(--card2)">' +
      '<defs><pattern id="' + id + '" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="1.2" height="3" fill="var(--ink)"/></pattern></defs>' +
      '<ellipse cx="22" cy="27" rx="9" ry="11" fill="url(#' + id + ')"/><path d="M4 66Q4 46 22 43Q40 46 40 66Z" fill="url(#' + id + ')"/></svg>';
  }
  function officerFace(o, w, h) {
    var pic = PC.creator.smallPortrait(PC.creator.officerPortrait(o));
    return pic ? '<img src="' + assetUrl(pic) + '" alt="" style="width:' + w + "px;height:" + h + 'px">' : sil(w, h);
  }

  // Tier words carry a shape as well as a color (§38.2).
  var TIER_CLASS = { "Trivial": "t-good", "Very Easy": "t-good", "Easy": "t-good", "Medium": "t-mid", "Hard": "t-bad", "Very Hard": "t-bad" };
  var SHAPE = { "t-good": '<circle cx="6" cy="6" r="4.5" fill="currentColor"/>', "t-mid": '<path d="M6 1.5L10.5 6L6 10.5L1.5 6Z" fill="currentColor"/>', "t-bad": '<path d="M6 1.5L10.8 10.5H1.2Z" fill="currentColor"/>' };
  function shape(cls) { return '<svg viewBox="0 0 12 12" aria-hidden="true">' + SHAPE[cls] + "</svg>"; }
  function tierWord(t) { var c = TIER_CLASS[t] || "t-mid"; return '<span class="tier ' + c + '">' + shape(c) + esc(t) + "</span>"; }

  var OUTCOME = { clean: ["Clean success", "t-good"], partial: ["Partial success", "t-mid"], setback: ["Setback", "t-bad"] };
  function badge(outcome) {
    var o = OUTCOME[outcome];
    return o ? '<div class="badge ' + o[1] + '">' + shape(o[1]) + o[0] + "</div>" : "";
  }
  // The color-coded result box every roll gets (G4 of the M5 playtest):
  // the edge of the box carries the outcome's ink, the badge its word and
  // shape. key marks it as a result the screen scrolls to (G1).
  function rbox(outcome, inner, key, extraCls) {
    var o = OUTCOME[outcome];
    return '<div class="rbox ' + (o ? o[1].replace("t-", "o-") : "o-none") + (extraCls ? " " + extraCls : "") + '"' + (key ? ' data-result="' + esc(key) + '"' : "") + ">" + inner + "</div>";
  }
  // A roll's type and outcome in one line: "Size Him Up · Partial success".
  function rollBadge(outcome, type) {
    var o = OUTCOME[outcome];
    return o ? '<div class="badge ' + o[1] + '">' + shape(o[1]) + (type ? esc(type) + " · " : "") + o[0] + "</div>" : "";
  }

  // ---- Bands (§28.1, §28.4) ----------------------------------------------

  function standingBand(v) {
    return v >= 70 ? "Honored" : v >= 40 ? "Trusted" : v >= 20 ? "Favored" : v >= -9 ? "Neutral" : v >= -39 ? "Wary" : v >= -69 ? "Hostile" : "Enemy";
  }
  function heatBand(v) { return PC.meters.heatBand(v); }

  // Who's allied with whom, behind a tap under Faction Standing.
  function alliesBlock() {
    var S = PC.data.hunt.SIDES, row = function (fac, name) {
      var allies = Object.keys(S[fac]).filter(function (k) { return S[fac][k] === "ally"; });
      // "Frisia and its ally Ireland"; "allies" only for two or more (2-18).
      return "<li><b>" + name + "</b>" + (allies.length ? " and its all" + (allies.length > 1 ? "ies " : "y ") + allies.join(" and ") : "") + ": taking their ships costs " + name + " Standing and Heat.</li>";
    };
    return '<ul class="small allies">' + row("Avalon", "Avalon") + row("Frisia", "Frisia") +
      "<li><b>France and Spain</b> keep a grudge; <b>Sicily</b> sends hunters. Pirates are fair game for anyone.</li></ul>";
  }

  // Faction Standing (Menu Design Rulings 4a): a mark on a bar from −100 to
  // +100, red below Wary and green from Trusted up, then the band and number.
  function standingBar(f, v) {
    v = Math.max(-100, Math.min(100, Math.round(v || 0)));
    return '<div class="stand"><span>' + FACTION[f] + '</span><span class="stbar" role="img" aria-label="' + v + ' of 100"><i style="left:' + (50 + v / 2) + "%;background:" + INK[f] + '"></i></span><span class="stv"><b>' + standingBand(v) + "</b> " + (v < 0 ? "−" : "") + Math.abs(v) + "</span></div>";
  }
  function vbar(label, v, ink, sub) {
    return '<div class="vbar"><span class="tube" role="img" aria-label="' + v + ' of 100"><i style="height:' + Math.max(0, Math.min(100, v)) + "%;background:" + INK[ink] + '"></i></span><span class="vt">' + label + "<b>" + v + "</b><small>" + esc(sub) + "</small></span></div>";
  }
  function meters() {
    var m = state.meters, bonus = PC.meters.dreadBonus(state), floor = PC.meters.dreadFloor(state);
    return ["frisia", "avalon", "pirates"].map(function (f) { return standingBar(f, m.standing[f]); }).join("") + '<div class="vbars">' +
      // Dread's bonus and floor are behind its name (§11.8.5, §5.6).
      vbar(UI.tip("Dread", (bonus ? "It gives +" + bonus + " when a crew weighs giving up to you." : "Not enough yet to shake a crew.") + (floor ? " It never falls below " + floor + "." : ""), "Dread"), m.dread, "pirates", "of 100") +
      vbar("Frisian Heat", m.heat.frisia || 0, "frisia", heatBand(m.heat.frisia || 0)) + vbar("Avalon Heat", m.heat.avalon || 0, "avalon", heatBand(m.heat.avalon || 0)) + "</div>";
  }

  // ---- Save after every action; Continue returns to the top (§38.5) -----

  function screenKey() {
    if (UI.prologue) return "prologue";
    if (!state) return UI.creating ? "creator|" + UI.stepIndex : "title";
    var c = state.current || {}, l = state.location || {};
    return [c.screen, c.sceneId, c.phase, l.place, l.tab, state.minigame ? state.minigame.kind + (state.minigame.over ? "!" : "") : ""].join("|");
  }

  // Where the screen lands after an action: ONE rule, built once and used
  // by every screen (Playtest Pins (Build 0.9), PR B; clarified after the
  // scrolling playtest, November 24).
  //  1. The story keeps its place. Inside a place and its scenes (a choice,
  //     a result, Continue, one scene leading into the next, a scene opened
  //     from a place's menu, back to the place's menu), the screen puts the
  //     FIRST NEW LINE OF TEXT just under the sticky bar. The heading, the
  //     "where" line and the woodcut never count as new. If nothing new
  //     appears, the screen stays exactly where it is.
  //  2. Only a real change of scene setting jumps: walking into a place from
  //     the town menu, arriving at a port, starting a hunt or a minigame, a
  //     creator step. Those go to the top, or to the screen's landing spot
  //     (data-land): the hunt's "Hunting…" line on a new sighting, the two
  //     ships' header when a battle opens and on each new round, the
  //     after-battle report. The last spot on the screen wins.
  //  3. Back to the town menu returns to where the town menu was left.
  //  4. Menus: opening or closing one leaves the page where it was; inside a
  //     menu, a new line scrolls into view within the menu.
  //  Build 0.14, PR 7: a story screen (a scene, an event, the cells, the mutiny, the split) lands
  //     at its top, on the location line; what he said and what came of it are the first thing under it.
  // Four exceptions (playthrough 3 of the build 0.9 pins, ruled November 25):
  //  5. The creator never jumps inside a step: picks, the age slider and the
  //     mentor screen leave the page where it is, even when new text
  //     appears. Only a new step goes to the top.
  //  6. Minigames (the dive, Liar's Dice, the drinking match) land on the
  //     game's header ("Ocracoke · The Tavern · Liar's Dice") when they
  //     start. In the dive, after Scout or Grab, the result and the next
  //     choices both stay in view (Playtest Pins 0.10, 2-6).
  //  7. In a place with several boxes (the Merchant's provisioner and
  //     fence, the Docks' shipwright and hiring), the landing goes to the
  //     top of the box that changed, with its name header showing.
  //  8. Battle stays anchored on the side-by-side ships.
  var townScroll = 0;
  UI.menuReturn = null; // the menu an officer's Notes return to (pin 1-29)

  // What counts as a change of setting (rule 2). Scenes, voyage events and a
  // place's own menu are all "the story" at that port, so moving between
  // them is not a jump.
  function landKey() {
    if (UI.prologue) return "prologue";
    if (!state) return UI.creating ? "creator|" + UI.stepIndex : "title";
    var c = state.current || {}, l = state.location || {}, g = state.minigame, sub = "";
    if (g && g.kind === "hunt") {
      var a = g.after;
      sub = [g.phase === "battle" || g.phase === "after" ? g.phase : "look", g.batch ? g.batch.n + "." + g.batch.next : "", g.battle ? g.battle.round : "",
        a ? (a.repairDone ? 1 : 0) + ":" + (a.current ? a.current.id || "prize" : "") + ":" + (a.queue ? a.queue.length : "") : ""].join(",");
    }
    var story = c.screen === "scene" || c.screen === "event" || (c.screen === "node" && l.place);
    var where = story ? "story" : c.screen === "node" ? "town" : c.screen;
    return [where, l.node || "", g ? g.kind : "", sub].join("|");
  }

  // The lines on the screen, for spotting the first new one. Leaf blocks
  // only, so a long passage that gained a line doesn't count as all new.
  var LINE_SEL = "p, li, .say, h2, h3, h4, h5, .chips, .chip, table, .scout, .hotmenu, blockquote, .note, .where";
  function lineEls(scope) {
    if (!scope) return [];
    // Buttons and choices aren't "lines": the choice you just picked comes
    // back as a line of text, and that line is new.
    // The heading, the "where" line and the woodcut are the frame, not news.
    return Array.prototype.filter.call(scope.querySelectorAll(LINE_SEL), function (el) {
      return !el.querySelector(LINE_SEL) && !el.closest("button, .choice, .choices, .opts, .actions, [data-anchor], .banner, .plate") && !el.matches(".where, h2.title");
    });
  }
  function lineText(el) { return (el.textContent || "").replace(/\s+/g, " ").trim(); }
  function snapLines(scope) {
    var m = {};
    lineEls(scope).forEach(function (el) { var t = lineText(el); if (t) m[t] = (m[t] || 0) + 1; });
    return m;
  }
  function firstNewLine(scope, before) {
    var seen = {}, els = lineEls(scope);
    for (var i = 0; i < els.length; i++) {
      var t = lineText(els[i]);
      if (!t) continue;
      seen[t] = (seen[t] || 0) + 1;
      if (seen[t] > (before[t] || 0)) return els[i];
    }
    return null;
  }

  function stickyOffset() {
    var tb = UI.root && UI.root.querySelector(".topbar");
    if (!tb || typeof getComputedStyle === "undefined" || getComputedStyle(tb).position !== "sticky") return 8;
    return tb.getBoundingClientRect().height + 8;
  }
  function scrollToY(y) { try { globalThis.scrollTo(0, Math.max(0, Math.round(y))); } catch (e) { /* ignore */ } }
  // Put an element just under the sticky bar (inside a menu: at the menu's top).
  function scrollToAnchor(a) {
    var modal = a.closest(".modal");
    if (modal) { modal.scrollTop += a.getBoundingClientRect().top - modal.getBoundingClientRect().top - 16; return; }
    var y = a.getBoundingClientRect().top + (globalThis.scrollY || 0) - stickyOffset();
    // The line just above never peeks out under the bar (its y's and g's):
    // land at least far enough down to hide it completely.
    var bar = stickyOffset() - 8, prev = lineAbove(a);
    if (prev) y = Math.max(y, prev.getBoundingClientRect().bottom + (globalThis.scrollY || 0) - bar + 12); // +12: a woodcut's frame shadow reaches past its box
    y = Math.min(y, a.getBoundingClientRect().top + (globalThis.scrollY || 0) - bar); // never past the new line itself
    // A short page can't scroll far enough to bring the new line up: add
    // room at the bottom of the page so it can (gone at the next redraw).
    var doc = document.documentElement, short = y - (doc.scrollHeight - (globalThis.innerHeight || 0));
    var stage = UI.root.querySelector(".stage");
    if (short > 0 && stage) { var pad = document.createElement("div"); pad.className = "landpad"; pad.style.height = Math.ceil(short) + "px"; stage.appendChild(pad); }
    scrollToY(y);
  }
  function scrollTop() { scrollToY(0); }
  // The nearest line of text (or the woodcut) that ends above an element.
  function lineAbove(a) {
    var stage = UI.root.querySelector(".stage"), top = a.getBoundingClientRect().top, best = null, bb = -Infinity;
    if (!stage) return null;
    stage.querySelectorAll(LINE_SEL + ", .ribbon, [data-anchor], .banner, .plate, .choice").forEach(function (x) {
      if (x === a || x.contains(a) || a.contains(x)) return;
      var r = x.getBoundingClientRect();
      if (r.height && r.bottom <= top + 1 && r.bottom > bb) { bb = r.bottom; best = x; }
    });
    return best;
  }

  // The Captain and Ship pages start just under the bar, however tall it has grown.
  function fitFull() {
    var full = UI.root && UI.root.querySelector(".modal.full"), bar = UI.root && UI.root.querySelector(".topbar");
    if (full && bar) full.style.paddingTop = Math.ceil(bar.getBoundingClientRect().height + 12) + "px";
  }
  if (globalThis.addEventListener) globalThis.addEventListener("resize", fitFull);

  // Picks that leave the page exactly where it is (rule 4).
  var STAY_PUT = { artpick: 1 };
  // Presses that open or pick something right where they are: the button that
  // was pressed stays where it was on the screen (Playtest Pins 0.15, 2-7, 2-13).
  var HOLD = { fold: 1, captpick: 1, fleetsel: 1, yardship: 1 };
  function twin(el) {
    if (!el || !el.dataset) return null;
    return Array.prototype.filter.call(UI.root.querySelectorAll('[data-act="' + el.dataset.act + '"]'), function (b) {
      return ["k", "ship", "officer"].every(function (k) { return (b.dataset[k] || "") === (el.dataset[k] || ""); });
    })[0] || null;
  }
  function holdStill(snap, el, modal) {
    if (modal) modal.scrollTop = snap.panelTop; else scrollToY(snap.y);
    var b = twin(el); if (!b || snap.elTop == null) return;
    var d = b.getBoundingClientRect().top - snap.elTop;
    if (Math.abs(d) < 1) return;
    if (modal) modal.scrollTop += d; else scrollToY((globalThis.scrollY || 0) + d);
  }
  function land(snap, el) {
    var modal = UI.root.querySelector(".modal:not(.popup)");
    fitFull();
    // 3. Menus.
    if (UI.menu && UI.menu !== snap.menu) return;                       // a menu opened over the page
    if (!UI.menu && snap.menu) return;                               // a menu closed
    if (modal && UI.menu) {
      // Pin 1-6: a new Ship tab opens at the top, with the tab buttons in view.
      if (["shiptab", "captab", "openmenu"].indexOf(snap.act) >= 0) { modal.scrollTop = 0; return; }
      // The logbook: the entry you picked is the first page on a phone, the right one on a wide screen.
      if (snap.act === "questsel") { modal.scrollTop = 0; return; }
      if (HOLD[snap.act]) return holdStill(snap, el, modal);
      modal.scrollTop = snap.panelTop;
      if (UI.menu === "dev") return; // the Developer panel is all buttons: it never moves
      if (snap.stay) return; // rule 4: picking an Article leaves the page where it is (3-8)
      var mNew = firstNewLine(modal, snap.modalLines);
      if (mNew) scrollToAnchor(mNew);
      return;
    }
    if (HOLD[snap.act]) return holdStill(snap, el, null);
    // The counters and the stash's switch leave the page where it is; the notice board opens at its top.
    if (snap.act === "counter" || snap.act === "stashmode") return scrollToY(snap.y);
    if (snap.act === "boardopen" || snap.act === "boardclose") return scrollTop();
    // The captain's table: picking a port leaves the page where it is.
    if (state && state.current && state.current.screen === "map") return snap.scr === "map" ? scrollToY(snap.y) : scrollTop();
    var same = landKey() === snap.land;
    // A minigame beside its picture (PR 10): it all fits on a wide screen, so the page stays at the top.
    if (state && state.current && state.current.screen === "minigame" && state.minigame && state.minigame.kind !== "hunt" && ((globalThis.innerWidth || 0) > 1000 || state.minigame.kind === "dice")) return same ? scrollToY(snap.y) : scrollTop(); // a move never jumps the page (1-25)
    // 5. The creator, inside a step: stay exactly where it was.
    if (same && !state && UI.creating) return scrollToY(snap.y);
    // 6. Minigames: the game's header.
    if (same && state && state.current && state.current.screen === "minigame") {
      var mg = UI.root.querySelector(".stage .mg-dive, .stage .mg-dice, .stage .mg-drink");
      // The dive, after Scout or Grab (2-6): the result and the next
      // choices both stay in view; the header only when the dive starts.
      var dive = mg && mg.classList.contains("mg-dive") ? mg : null;
      var res = dive && dive.querySelector(".mglatest");
      // Build 0.12, 2-6: after every dive action the breath gauge lands at the top.
      var gauge = dive && dive.querySelector('[data-anchor="dive"]');
      if (res && gauge) return scrollToAnchor(gauge);
      if (res) {
        var next = dive.querySelector(".hotmenu") || dive.querySelector(".actions");
        var sy = globalThis.scrollY || 0, top = res.getBoundingClientRect().top + sy - stickyOffset();
        var want = next ? next.getBoundingClientRect().bottom + sy - (globalThis.innerHeight || 0) + 16 : top;
        return scrollToY(Math.max(0, Math.min(top, want)));
      }
      var head = mg && mg.querySelector(".where");
      if (head) return scrollToAnchor(head);
      // 8. Battle: the two sides' ships.
      var ships = state.minigame && state.minigame.phase === "battle" && UI.root.querySelector('.stage [data-land="battle"]');
      if (ships) return scrollToAnchor(ships);
    }
    // 2 and 3. A change of setting.
    if (!same) {
      // A minigame starting lands on its header (rule 6).
      var mgStart = state && state.current && state.current.screen === "minigame" && UI.root.querySelector(".stage .mg-dive .where, .stage .mg-dice .where, .stage .mg-drink .where");
      if (mgStart) return scrollToAnchor(mgStart);
      var placeNow = state && state.current && state.current.screen === "node" && state.location ? state.location.place : undefined;
      if (state && state.current && state.current.screen === "node" && !placeNow && snap.place !== undefined) return scrollToY(townScroll);
      var spots = UI.root.querySelectorAll(".stage [data-land]");
      return spots.length ? scrollToAnchor(spots[spots.length - 1]) : scrollTop();
    }
    // Build 0.12 pin 1-1: arriving in a place from a scene (Twopenny's exit
    // to the Tavern) lands on the place's title, not its first line of text.
    var nowPlace = state && state.current && state.current.screen === "node" && state.location ? state.location.place : null;
    if (nowPlace && (snap.scr !== "node" || snap.anyPlace !== nowPlace)) {
      var ptitle = UI.root.querySelector(".stage h2.title, .stage h2");
      if (ptitle) return scrollToAnchor(ptitle);
    }
    // 1. The story: the first new line of text, or stay put.
    var fresh = firstNewLine(UI.root.querySelector(".stage"), snap.lines);
    if (!fresh) return;
    // A story screen lands on its location line, with nothing cut off (1-15).
    if (state && state.current && /^(scene|event|jail|mutiny|split|shipless)$/.test(state.current.screen)) return scrollTop();
    // Pin 1-2: a new line inside someone's reply (the keeper's answers,
    // Bobby on the French) lands on the speaker's name card or box header,
    // so the name is never cut off above it.
    var said = fresh.closest && fresh.closest(".say");
    if (said) {
      var sb = said.closest(".block, .svc"), nc = sb && (sb.querySelector(":scope > .namecard") || boxHead(sb));
      return scrollToAnchor(nc && (nc.compareDocumentPosition(said) & 4) ? nc : said);
    }
    // 7. A place with several boxes: the top of the box that changed (the
    // one the click came from), its name header showing.
    if (snap.box && state && state.current && state.current.screen === "node") {
      var box = findBox(snap.box);
      if (box) return scrollToAnchor(box);
    }
    scrollToAnchor(fresh);
  }

  // The box a click came from (rule 7): its name header and place among the
  // place's boxes, so it can be found again after the redraw.
  // A box is a service card (.svc) or a titled block such as Hands on the
  // Docks (.block with its .h4 header; 3-7: hiring lands on its header).
  var BOX_SEL = ".svc, .block";
  function boxHead(box) { return box.querySelector(":scope > h4, :scope > .h4") || box.querySelector("h4, .h4"); }
  function boxOf(el) {
    var stage = UI.root.querySelector(".stage");
    var box = el && el.closest && el.closest(BOX_SEL);
    if (!stage || !box || !stage.contains(box)) return null;
    var all = Array.prototype.slice.call(stage.querySelectorAll(BOX_SEL));
    if (all.length < 2) return null;
    var h = boxHead(box);
    return { head: h ? lineText(h) : null, i: all.indexOf(box) };
  }
  function findBox(b) {
    var all = Array.prototype.slice.call(UI.root.querySelectorAll(".stage .svc, .stage .block"));
    if (b.head) { var m = all.filter(function (x) { var h = boxHead(x); return h && lineText(h) === b.head; })[0]; if (m) return m; }
    return all[b.i] || null;
  }

  function act(fn) {
    return function (el) {
      var before = screenKey();
      var modal = UI.root.querySelector(".modal:not(.popup)");
      var onNode = state && state.current && state.current.screen === "node" && state.location;
      var snap = { land: landKey(), menu: UI.menu, panelTop: modal ? modal.scrollTop : 0, place: onNode ? state.location.place : undefined,
        lines: snapLines(UI.root.querySelector(".stage")), modalLines: modal ? snapLines(modal) : {}, y: globalThis.scrollY || 0, box: onNode && state.location.place ? boxOf(el) : null,
        stay: !!(el && el.dataset && STAY_PUT[el.dataset.act]), elTop: el && el.getBoundingClientRect && el.isConnected ? el.getBoundingClientRect().top : null,
        scr: state && state.current ? state.current.screen : null, anyPlace: state && state.location ? state.location.place : null,
        act: el && el.dataset ? el.dataset.act : null };
      if (onNode && !state.location.place && !UI.menu) townScroll = globalThis.scrollY || 0;
      // The run log (Playtest Pins 0.9, PR A): the choice, then what changed.
      var RL = PC.runlog;
      if (RL && el && el.dataset) RL.choice(el.dataset.act || "?", el.dataset, before, (el.textContent || el.value || "").replace(/\s+/g, " ").trim().slice(0, 90));
      // A button that fails halfway puts the game back as it was before the
      // press, so a half-done change is never drawn or saved (Playtest Pins 0.13, 1-50).
      var kept = state ? PC.state.serialize(state) : null;
      try { fn.apply(null, arguments); }
      catch (e) {
        console.error(e); toast("Something went wrong: " + e.message);
        if (kept && state) UI.setState(PC.state.deserialize(kept));
      }
      // P-1: spare hands go where they're needed; at sea, a ship nobody can sail brings the warning.
      if (state) { var pc = PC.node.checkPrizeCrews(state); if (pc && pc.moved && !pc.lines.length) toast("Moved " + plural(pc.moved, "hand") + " so every ship can sail"); }
      if (state) PC.state.saveToBrowser(state);
      else if (UI.creating) UI.saveDraft();
      UI.stampFlash = !!state;
      UI.draw();
      UI.stampFlash = false;
      if (RL) { var nowKey = screenKey(); if (nowKey !== before) RL.screen(nowKey); RL.after(state); RL.save(); }
      land(snap, el);
    };
  }

  // The morale band changed since the last screen (P7b): a one-line notice.
  function moraleBandNotice() {
    if (!state.crew) return;
    var b = PC.crew.band(state.crew.morale);
    if (state.crew.bandSeen && state.crew.bandSeen !== b) {
      var msg = PC.data.world.lines.moraleBand.replace("{band}", b), t = document.querySelector(".toast");
      if (t) t.textContent += " · " + msg; else toast(msg); // don't wipe the action's own toast
    }
    state.crew.bandSeen = b;
  }

  // ---- Choices (§38.6, §41.1) -------------------------------------------------
  // One row for every kind of option: scene choices, node services and the
  // minigames. o: { act, attrs, label, check, meta, lock, ap, opener, done, html }

  // note: what the results do, for a choice whose own words are short ("Clean: two rumors…").
  function oddsBox(chk, note) {
    return '<div class="odds" hidden><div class="r"><span class="sc">' + esc(chk.type) + "</span><span>" + pct(chk.odds.partialOrBetter) + " success · " + pct(chk.odds.clean) + " clean</span></div>" +
      chk.parts.map(function (p) { return '<div class="r muted"><span>' + esc(p.label) + "</span><span>" + signed(p.value) + "</span></div>"; }).join("") +
      (chk.modsCapped ? '<div class="r muted"><span>Traits and tags are capped at ±3.</span><span></span></div>' : "") +
      (chk.rawEdge !== chk.edge ? '<div class="r muted"><span>Edge is clamped to −4…+6.</span><span></span></div>' : "") +
      '<div class="r tot"><span>Edge</span><span>' + signed(chk.edge) + "</span></div>" + (note ? '<p class="onote">' + note + "</p>" : "") + "</div>";
  }

  function manicule(op) {
    if (!op) return "";
    var title = op.kind === "flaw" ? "Your " + op.name + " streak" : "Your " + op.name;
    return '<span class="manicule ' + (op.kind === "flaw" ? "flaw" : "trait") + '" title="' + esc(title) + '" aria-label="' + esc(title) + '">☞</span> ';
  }

  function opt(o) {
    var locked = !!o.lock;
    var check = o.check && !locked ? o.check : null;
    return '<li class="choice' + (locked ? " locked" : "") + (o.done ? " done" : "") + '"><div class="row">' +
      '<button class="pick" data-act="' + o.act + '" ' + (o.info && !locked ? 'data-hovertip="' + esc(o.info) + '" ' : "") + (o.attrs || "") + (o.ap ? ' data-cost-ap="' + o.ap + '"' : "") + (locked ? " disabled" : "") + ">" +
      "<span>" + manicule(o.opener) + (o.html || inline(o.label)) + "</span>" + (o.cost && !locked ? '<span class="cost">' + o.cost + "</span>" : "") + "</button>" +
      (check ? '<button class="oddsbtn ' + (TIER_CLASS[check.tier] || "t-mid") + '" data-act="toggleodds" aria-expanded="false" aria-label="' + esc(check.tier) + '. How the odds add up"><span>' + tierWord(check.tier) + CARET + "</span></button>" : "") +
      // What it does, for a hover, or a tap on the mark (Playtest Pins 0.14, 1-14).
      (o.info && !locked ? '<span class="infobtn" tabindex="0" role="button" aria-label="What it does" data-tip="' + esc(o.info) + '">i</span>' : "") +
      "</div>" + (o.meta && !locked ? '<div class="meta">' + o.meta + "</div>" : "") + (locked ? '<div class="meta lock">' + esc(o.lock) + "</div>" : "") +
      (check ? oddsBox(check, o.odds) : "") + "</li>";
  }
  function opts(list) { return '<ol class="choices">' + list.filter(Boolean).join("") + "</ol>"; }
  function apText(n) { return n ? "(" + plural(n, "action") + ")" : "No action"; }

  // ---- Art slots (§38.3) ----

  // The labeled stand-in for a picture that isn't here yet (PC.data.art).
  function artStand(label, size) {
    return '<div class="frame"><span>Portrait<br>' + esc(label) + "<br><small>" + esc(size.join(" × ")) + "</small></span></div>";
  }
  // A character's portrait frame, unnamed until met (§41.1): a woodcut in the
  // printed frame, or a Legendary's color portrait in the gilt frame with its
  // nameplate, as in the prologue. opts: w (a smaller frame, in px), known
  // (his name is already on the screen beside it).
  function castFrame(id, o) {
    o = o || {};
    var art = PC.data.art.person(id), n = art && PC.npcs.get(state, id);
    if (!art) return "";
    var known = o.known || PC.npcs.known(state, id);
    var name = known ? art.label : (n && n.label ? titleCase(n.label.replace(/^the /, "")) : "A stranger");
    return '<div class="castframe' + (art.color ? " oil" : "") + (o.w ? " small" : "") + '"' + (o.w ? ' style="--fw:' + o.w + 'px"' : "") + ">" +
      (art.ready ? '<img class="frame" src="' + assetUrl(o.w ? PC.creator.smallPortrait(art.file) : art.file) + '" alt="' + esc(known ? "Portrait of " + art.label : "Portrait") + '">' : artStand(name, art.size)) +
      (o.w ? "" : '<div class="cap">' + esc(known ? name : "") + "</div>") + "</div>";
  }
  // A picture that fails to load (a missing or misnamed file) becomes a
  // labeled box instead of a broken image.
  function watchPictures(el) {
    el.addEventListener("error", function (ev) {
      var im = ev.target;
      if (!im || im.tagName !== "IMG" || !im.parentNode) return;
      var box = document.createElement("span"), cs = globalThis.getComputedStyle(im);
      box.className = (im.className ? im.className + " " : "") + "artmissing";
      box.style.cssText = im.style.cssText;
      if (cs.width && parseFloat(cs.width) > 30) box.style.width = cs.width;
      box.textContent = "Picture missing: " + String(im.getAttribute("src") || "").split("/").pop();
      im.parentNode.replaceChild(box, im);
    }, true);
  }

  // ---- Scenes ---------------------------------------------------------------

  function placeInfo(key) {
    var nd = state.location ? N().nodeData(N().here(state)) : null;
    var pl = nd && nd.present ? nd.present.places[key] : null;
    if (!pl && key === "stash" && PC.data.stash) pl = { heading: PC.data.stash.location.heading, banner: "your stash" };
    return { node: nd ? nd.name : "", heading: pl ? pl.heading : titleCase(key || ""), banner: pl ? pl.banner : key };
  }

  // ---- The node (§17, §41.4-§41.11) ----------------------------------------
  // The rules are in js/node.js, js/crew.js and js/articles.js; this only
  // draws them. Numbers come from steppers (§41.1), read when a button is
  // pressed (data-for names the box).

  function N() { return PC.node; }

  // How many of something crew gold can pay for (the steppers cap here, so
  // the player never has to do the sum; ruled November 14).
  function afford(each) { return each > 0 ? Math.floor(state.money.crew / each + 1e-9) : Infinity; }

  // A stepper (§41.1). Its running total lives in a total slot whose text
  // is rebuilt from the boxes as the numbers move, without a redraw.
  UI.liveTotals = [];
  UI.liveMax = {}; // a stepper's live cap, read when + or Max is pressed
  function qstep(id, value, max, min, withMax, step) {
    min = min == null ? 1 : min;
    step = step || 1;
    value = Math.max(min, Math.min(max, value));
    return '<span class="stepper"><button type="button" data-step="' + id + '" data-d="' + (-step) + '" aria-label="Fewer">−</button>' +
      '<input id="' + id + '" type="number" inputmode="numeric" min="' + min + '" max="' + max + '" step="' + step + '" value="' + value + '">' +
      '<button type="button" data-step="' + id + '" data-d="' + step + '" aria-label="More">+</button></span>' +
      // Max fills the box in one tap (the author's phone notes).
      (withMax && max > 1 ? '<button type="button" class="maxbtn" data-step="' + id + '" data-d="max">Max</button>' : "");
  }
  function totalSlot(fn, cls) {
    var id = "tot" + UI.liveTotals.length;
    UI.liveTotals.push({ id: id, fn: fn });
    return '<span class="' + (cls == null ? "total" : cls) + '" id="' + id + '"></span>';
  }
  function val(id) { var el = document.getElementById(id); return el ? Math.max(0, Math.floor(Number(el.value)) || 0) : 0; }
  function refreshTotals() {
    if (UI.syncHull) UI.syncHull();
    UI.liveTotals.forEach(function (t) { var el = document.getElementById(t.id); if (el) el.innerHTML = t.fn(); });
    syncBidFaces();
  }

  // Liar's Dice (Playtest Pins 0.10, 1-3): faces that would be an illegal
  // raise at the chosen quantity are greyed out; if the picked face becomes
  // illegal, the lowest legal one is picked; with none legal, Bid is off.
  function syncBidFaces() {
    var qBox = document.getElementById("bid-q"), fBox = document.getElementById("bid-f");
    var g = state && state.minigame && state.minigame.round;
    if (!qBox || !fBox || !g || !PC.liarsdice) return;
    var q = Math.floor(Number(qBox.value)) || 0, cur = Number(fBox.value), first = 0;
    document.querySelectorAll("[data-face]").forEach(function (b) {
      var ok = PC.liarsdice.valid(g, q, Number(b.dataset.face));
      b.disabled = !ok;
      if (ok && !first) first = Number(b.dataset.face);
    });
    if (!PC.liarsdice.valid(g, q, cur) && first) cur = first;
    fBox.value = cur;
    document.querySelectorAll("[data-face]").forEach(function (b) { b.classList.toggle("on", Number(b.dataset.face) === cur); });
    var bidBtn = document.querySelector('[data-act="mgbid"]');
    if (bidBtn) bidBtn.disabled = !PC.liarsdice.valid(g, q, cur);
  }

  function npcName(id) {
    var n = PC.npcs.get(state, id);
    return n ? PC.npcs.menuName(n) : id;
  }

  // A person's name card (§41.5): name, role, relationship word, known traits.
  function nameCard(id, roleWord) {
    var n = PC.npcs.get(state, id);
    if (!n) return "";
    var known = (state.npcs[n.id] || {}).knownTraits || [];
    return '<div class="namecard"><b>' + esc(npcName(id)) + "</b>" + (roleWord ? '<span class="role">' + esc(roleWord) + "</span>" : "") +
      UI.relWord(n.rungName) + (known.length ? '<span class="traits">' + esc(known.join(", ")) + "</span>" : "") + "</div>";
  }

  // What was last said, under the person it was said to (§41.1). Every
  // paragraph in the block keeps the same spacing (G6); a roll's outcome
  // colors the box and leads it with the badge (G4); it is a result the
  // screen scrolls to (G1).
  function sayParas(text) {
    return String(text || "").split(/\n\n+/).filter(Boolean).map(function (p) { return '<p class="sl">' + inline(p) + "</p>"; }).join("");
  }
  function sayFor(who) {
    var s = state.location.say;
    if (!s || (s.to || null) !== (who || null)) return "";
    var o = s.outcome && OUTCOME[s.outcome];
    var html = '<div class="say' + (o ? " rbox " + o[1].replace("t-", "o-") : "") + '" data-result="say:' + (state.location.sayN || 0) + '">';
    // As in a scene: what he said and how it went on one line (build 0.14, PR 8).
    // The speaker is named only when it isn't the person he's standing with.
    if (s.ask || o) html += UI.saidLine(s.ask ? "“" + s.ask + "”" : s.rollType, s.outcome);
    if (s.who && !(who && npcName(who).indexOf(s.who) >= 0)) html += '<div class="who">' + esc(s.who) + "</div>";
    if (s.line) html += sayParas(PC.text.render(s.line, state));
    if (s.heard && s.heard.length) html += '<ul class="heard">' + s.heard.map(function (h) { return "<li>" + inline(h) + "</li>"; }).join("") + "</ul>";
    if (s.heardNote) html += '<span class="snote">' + esc(s.heardNote) + "</span>";
    if (s.note) html += '<span class="snote">' + esc(s.note) + "</span>";
    if (s.chips && s.chips.length) html += chips(s.chips);
    return html + "</div>";
  }

  // to: the person the exchange belongs under (an NPC id), or null for the
  // place itself. who: the speaker's label.
  // Two quoted lines spoken as one: drop the first's closing quote and the
  // second's opening quote, so the ellipsis runs straight on.
  function joinQuotes(a, b) {
    var A = String(a).replace(/"\s*$/, ""), B = String(b).replace(/^\s*"/, "");
    return A + " " + B;
  }

  function say(to, who, line, note, heard, extra) {
    if (!state.location) { if (line) toast(PC.text.render(line, state).replace(/[“”"*]/g, "")); return; }
    state.location.sayN = (state.location.sayN || 0) + 1;
    state.location.say = { to: to || null, who: who || null, line: line || "", note: note || null, heard: heard || null };
    if (extra) Object.keys(extra).forEach(function (k) { state.location.say[k] = extra[k]; });
  }

  function nodeHead(key) {
    var pl = placeInfo(key);
    return '<h2 class="title">' + esc(pl.heading) + "</h2>";
  }

  // ---- The minigames (§18, §38.8, §41.6, §41.10) ----
  // The rules are in js/salvage.js, js/drinking.js and js/liarsdice.js.

  // The log: what the last move did stands out in a box at the top; the
  // lines before it sit faded below (the author's phone notes). mgMark is
  // where the log stood when the player last acted.
  // rollMark is the last roll he had seen: a roll that wrote no line sits
  // exactly on mgMark, so the line alone can't tell it from a new one (1-28).
  UI.mgMark = 0;
  var rollMark = null;
  function markLog() {
    var g = state && state.minigame;
    UI.mgMark = g && g.log ? g.log.length : 0;
    rollMark = g ? { game: g.kind + "|" + (g.key || ""), seq: g.rollSeq || 0 } : null;
  }
  // The rolls made since then: PC.minigames.rollsSince.
  function freshRolls(list, lines) {
    var g = state && state.minigame;
    return PC.minigames.rollsSince(list, UI.mgMark, lines.length, UI.mgMark && g && rollMark && rollMark.game === g.kind + "|" + (g.key || "") ? rollMark.seq : 0);
  }

  // ---- Node actions ----------------------------------------------------------

  function qty(el) {
    var box = el.dataset.for ? document.getElementById(el.dataset.for) : null;
    var n = el.dataset.qtyValue != null ? Math.floor(Number(el.dataset.qtyValue)) : box ? Math.floor(Number(box.value)) : 1;
    if (!(n > 0)) throw new Error("Choose a number above zero.");
    if (box && box.max && n > Number(box.max)) n = Number(box.max);
    return n;
  }

  function enterPlace(place) {
    var fire = N().enter(state, place);
    state.location.ollieWinter = false;
    if (place === "graveyard" && UI.isWinter() && state.flags.ollieWinterSeen !== PC.state.stamp(state)) { state.flags.ollieWinterSeen = PC.state.stamp(state); state.location.ollieWinter = true; }
    UI.diveZone = null; UI.drinkSpot = null;
    state.location.said = {}; state.location.bark = null; state.location.say = null;
    if (fire) PC.scenes.enterScene(state, fire);
  }

  function who(slot) { return N().slotNpc(N().here(state), slot); }
  function holdAct(el, fn) {
    var id = N().here(state), s = PC.holdings.seller(state, id, el.dataset.type);
    var r = fn(state, el.dataset.type);
    var ch = r.paid ? [goldChip(-r.paid, "purse")] : r.gold ? [goldChip(r.gold, "purse")] : null;
    say(s.npc, firstName(s.npc), r.line, r.failed ? r.why || null : null, null, ch ? { chips: ch } : null);
  }
  function firstName(id) { return PC.npcs.get(state, id).first; }

  // Warn before losing something (G7 of the M5 playtest): a popup with Go
  // back before an action that dismisses an officer, forces a jettison or
  // forfeits a stake. The button's data (and its stepper's number) wait
  // here until the player confirms; the handler then runs again, confirmed.
  var pendingConfirm = null;
  // Leaving port with a ship that can't be crewed asks first, and gives her
  // up only on the captain's word (P-1). True while he's being asked.
  // "at least 5 to sail", or that the captain can sail her alone (1-51).
  UI.sailWords = function (before, after) { var n = PC.crew.sailMin(state); return n ? before + n + after : "you can sail her alone"; };
  // limp: he's sailing for a port, where half a crew will do.
  function leaveAsks(el, limp) {
    if (PC.node.isOcean(PC.node.here(state))) return false;
    var w = PC.node.shortWarning(state, limp);
    if (!w) return false;
    if (confirmFirst(el, w.title, w.text, w.okLabel)) { state.location.popup.chips = w.chips; return true; }
    PC.node.giveUpShips(state, limp);
    return false;
  }
  function confirmFirst(el, title, text, okLabel) {
    if (el.dataset.confirmed || !state.location) return false;
    var data = {};
    Object.keys(el.dataset).forEach(function (k) { data[k] = el.dataset[k]; });
    if (data.for) { var box = document.getElementById(data.for); if (box) data.qtyValue = box.value; }
    pendingConfirm = { act: data.act, data: data, words: el.textContent || "" };
    state.location.popup = { title: title, text: text, chips: [], back: "confirmback", ok: "confirmok", okLabel: okLabel || "Go ahead" };
    return true;
  }

  // The season-turn popup (Milestone 7): what the turn did, then the new
  // season. After Winter 1754 the end-of-year screen shows instead.
  function seasonTurn(out) {
    UI.menu = null;
    if (out.yearEnd) return;
    var chipsList = out.chips.slice();
    if (out.earPick && state.location) {
      var w = (N().nodeData(N().here(state)).rumorWeights) || PC.data.nodes.ocracoke.rumorWeights;
      // Three of the kind he asked for, or as many as there are (Playtest Pins 0.15).
      for (var en = 0; en < 3; en++) {
      var r = PC.rumors.draw(state, w, [state.world.seed, PC.state.stamp(state), "ear", en].join("|"), "ear to the ground", out.earPick, { noA: true });
      if (!r) break;
      chipsList.push({ icon: "rumor", text: "Ear to the Ground: " + r.text.replace(/[“”"]/g, "") });
      }
    }
    var text = out.lines.filter(Boolean).join("\n\n");
    if (state.location) state.location.popup = { storm: (out.hurricane || []).some(function (h) { return !h.elsewhere; }), title: out.to ? out.to + " begins" : "The season turns", text: text || null, chips: chipsList.length ? chipsList : [{ icon: "clock", text: "The season turns." }] };
  }

  // A purchase lands with a toast, so a tap is never in doubt (the author's
  // phone notes: he bought twice the rum he meant to).
  function bought(r, what) {
    if (!r || r.failed || !r.cost) return;
    toast(what + " · −" + gold(r.cost) + " crew gold");
  }

  function toast(msg) {
    document.querySelectorAll(".toast").forEach(function (x) { x.remove(); }); // the newest replaces the last
    var t = document.createElement("div");
    t.className = "toast";
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 3500);
  }

  // ---- What the buttons do ----

  UI.handle({
    "confirmok": function () {
      var p = pendingConfirm;
      pendingConfirm = null;
      state.location.popup = null;
      if (!p || !UI.handlers[p.act]) return;
      p.data.confirmed = "1";
      // Pressed again without its button on the page, so it carries what a
      // handler may read: its words, and no box around it.
      UI.handlers[p.act]({ dataset: p.data, textContent: p.words || "", value: "", closest: function () { return null; } });
    },
    "shortgo": function () { state.location.popup = null; var r = PC.node.giveUpShips(state); if (r.abandoned.length) toast("You let the " + r.abandoned.map(function (x) { return x.name; }).join(" and the ") + " go"); },
    "confirmback": function () { pendingConfirm = null; state.location.popup = null; },
    "nop": function () {},
    "closepopup": function () { state.location.popup = null; },
    "popupscene": function () {
      state.location.popup = null;
      var nx = N().nextQueued(state);
      if (nx) PC.scenes.enterScene(state, nx);
    },
  });

  // For the files after this one.
  Object.assign(UI, { tip: tip, wireTips: wireTips, reducedMotion: reducedMotion, moraleBandNotice: moraleBandNotice,
    toast: toast, badge: badge, inline: inline, chips: chips, rbox: rbox, esc: esc, prose: prose,
    opts: opts, opt: opt, plural: plural, OUTCOME: OUTCOME, N: N, gold: gold, assetUrl: assetUrl, sil: sil,
    settings: settings, DIVIDER: DIVIDER, BUILD: BUILD, ic: ic, meters: meters, officerFace: officerFace,
    placeInfo: placeInfo, npcName: npcName, signed: signed, INK: INK, apText: apText,
    nodeHead: nodeHead, sayFor: sayFor, qstep: qstep, totalSlot: totalSlot, val: val, joinQuotes: joinQuotes,
    dirtyName: dirtyName, nameCard: nameCard, who: who, castFrame: castFrame, afford: afford, rollBadge: rollBadge,
    CARET: CARET, tierWord: tierWord, oddsBox: oddsBox, titleCase: titleCase, shape: shape, med: med, aOrAn: aOrAn,
    alliesBlock: alliesBlock, scrollTop: scrollTop, markLog: markLog, freshRolls: freshRolls, qty: qty, confirmFirst: confirmFirst, leaveAsks: leaveAsks, say: say,
    firstName: firstName, goldChip: goldChip, textChip: textChip, enterPlace: enterPlace, bought: bought,
    moraleChip: moraleChip, seasonTurn: seasonTurn, holdAct: holdAct, saveSettings: saveSettings, act: act,
    refreshTotals: refreshTotals, syncBidFaces: syncBidFaces, watchPictures: watchPictures });
})();
