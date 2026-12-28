/* Pirate Chronicle — the Land Battles board (§45.8; the Land Battles
 * Handoff (Bench rulings) §1 and R9-R11; Milestone 10, PR 2).
 *
 * Draws a battle from js/landbattle.js: the top bar (round, whose turn,
 * each side's losses against its break point), the 8 x 12 board with unit
 * badges, range outlines and lit moves, damage pop-ups, smoke and clashes,
 * the unit card with its odds and damage before you commit, the enemy's
 * turn one unit at a time with a Skip button, beat cards as a card over the
 * board (result lines after a check), and the aftermath.
 *
 * Ported from the bench's own screen. The game's draw() puts an empty
 * <div id="lb-root"> on the "landbattle" screen and calls mount(); from then
 * on this file redraws only its own box, so animations aren't cut off.
 * The battle lives in the save (state.landBattle, js/landgame.js): before
 * it's deployed this box shows the muster (PR 3); hooks.save() keeps the
 * save current after every move, and hooks.done() hands the result back.
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});
  var LB = function () { return PC.landbattle; };

  var S = null, ctx = null, root = null, game = null, hooks = {};
  var lastFrom = null; // where in the log the last action's lines start
  var sel = null, target = null, mode = null, tileInfo = null, busy = false, skipAi = false, usePistols = true, actingId = null;

  var TYPE_NAME = { boarders: "Boarders", marksmen: "Marksmen", battery: "Cannon battery", marines: "Marines" };
  var PHASE = { deploy: "Deploy", pre: "Before the fight", player: "Your turn", ai: "", over: "Battle over" };
  var ICONS =
    '<svg width="0" height="0" style="position:absolute" aria-hidden="true">' +
    '<symbol id="lbi-boarders" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 4l12 12M20 4L8 16"/><path d="M13 18l5-5M6 13l5 5"/><path d="M17 17l3 3M7 17l-3 3"/></g></symbol>' +
    '<symbol id="lbi-marksmen" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M7 17L21 3"/></g><path d="M2 20l3-6 5 4-3 4z" fill="currentColor"/><path d="M10 13l2 2" stroke="currentColor" stroke-width="2"/></symbol>' +
    '<symbol id="lbi-marines" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M7 17L18 6"/></g><path d="M17.5 6.5L23 1" stroke="currentColor" stroke-width="1.3"/><path d="M2 20l3-6 5 4-3 4z" fill="currentColor"/></symbol>' +
    '<symbol id="lbi-battery" viewBox="0 0 24 24"><path d="M5 15L20 7l1.5 3L8 18z" fill="currentColor"/><circle cx="8" cy="18" r="3.6" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="8" cy="18" r="1" fill="currentColor"/></symbol></svg>';

  function $(id) { return root ? root.querySelector("#lb-" + id) : null; }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function reduced() { try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } }
  function icon(t) { return '<svg aria-hidden="true"><use href="#lbi-' + t + '"/></svg>'; }
  function mword(u) { return u.routing ? "Routing" : LB().moraleWord(u.morale); }
  function mspan(u) { return '<b class="m-' + mword(u) + '">' + mword(u) + (S.T.dev.showNumbers ? " (" + u.morale + ")" : "") + "</b>"; }
  function sign(n) { return (n > 0 ? "+" : "") + n; }
  function unit(id) { return S.units.find(function (u) { return u.id === id; }); }
  function tokens(t) {
    var b = game && game.captain && game.captain.brother, qm = game && PC.officers && PC.officers.quartermaster ? PC.officers.quartermaster(game) : null;
    return String(t || "").replace(/(^|[.!?]["\u201d]?\s+)\[Brother\]/g, function (m, pre) { return pre + (b && (b.first || b.name) ? (b.first || b.name) : "Your brother"); }).replace(/\[Brother\]/g, b && (b.first || b.name) ? (b.first || b.name) : "your brother").replace(/\[Quartermaster\]/g, qm && qm.first ? qm.first : "your Quartermaster");
  }
  function save() { if (hooks.save) hooks.save(); }

  // ---- Mounting and leaving ----------------------------------------------
  function panel() { return '<div class="lb" id="lb-root"></div>'; }
  // hooks: { save(), done(), abandon() } from js/ui.js.
  function mount(el, st, h) {
    root = el; game = st; hooks = h || {};
    var lb = st && st.landBattle;
    ctx = lb ? { dev: !!lb.setup.dev, exitLabel: lb.setup.dev ? "Back to the game" : "Continue" } : null;
    if (!lb) {
      S = null;
      root.innerHTML = '<p class="note">No battle in progress.</p><div class="actions"><button class="secondary" data-lb="exit">Back</button></div>';
      root.onclick = function (e) { if (e.target.closest("[data-lb=exit]") && hooks.abandon) hooks.abandon(); };
      return;
    }
    if (!lb.battle) { S = null; return renderMuster(lb); }
    if (S !== lb.battle) { S = lb.battle; lastFrom = null; sel = target = mode = tileInfo = null; busy = false; actingId = null; }
    root.onclick = null;
    root.innerHTML = ICONS +
      '<div class="lb-wrap"><div class="lb-left"><div class="lb-top" id="lb-top"></div>' +
      '<div class="lb-boardwrap"><div class="lb-board" id="lb-board" role="grid" aria-label="Battle map"></div><div class="lb-layer" id="lb-units"></div><div class="lb-layer" id="lb-fx"></div></div>' +
      '<div class="lb-legend" id="lb-legend"></div></div>' +
      // The last action's result, then what you can do, then the round in order (Playtest Pins 0.13, 3-35 to 3-37).
      '<div class="lb-right"><div class="lb-last" id="lb-last" aria-live="polite"></div><div class="lb-panel" id="lb-panel"></div>' +
      '<div class="lb-round" id="lb-round"></div>' +
      '<details class="lb-log"><summary>The full battle log</summary><div class="lb-loglist" id="lb-loglist"></div></details></div></div>' +
      '<div class="lb-modal" id="lb-modal" role="dialog" aria-modal="true"><div class="lb-card mood-paper" id="lb-card"></div></div>';
    $("board").addEventListener("click", boardClick);
    $("panel").addEventListener("click", panelClick);
    $("panel").addEventListener("change", function (e) { if (e.target.id === "lb-pistols") { usePistols = e.target.checked; render(); } });
    render();
    // A remount (the game redrew the page, or a save was loaded) mid-card or
    // mid-turn picks up again.
    if (!busy && (S.pendingBeats.length || S.phase === "ai")) after();
    else if (S.over && S.shownAfter) showAftermath();
  }
  function exit() {
    S = null; root = null;
    if (hooks.done) hooks.done();
  }

  // ---- The muster (§45.3; the Bench rulings §3) ------------------------------
  var TYPE_JOB = { Raider: "+1 in melee", Gunner: "+1 with guns", Navigator: "shows the enemy's opening plan", Carpenter: "a barricade (or 2 more traps in the woods)",
    Cooper: "a rum ration, +2 morale once", Surgeon: "a quarter of the dead become wounded afterwards" };
  function renderMuster(lb) {
    var L = LB(), T = L.DEFAULT_TUNING, scn = lb.scn, m = lb.muster, info = L.musterInfo(scn, T);
    var counts = L.validCounts(info.available, T), pr = L.musterProblems(m, scn, T);
    var used = {};
    m.companies.forEach(function (c) { c.officers.forEach(function (i) { if (i >= 0) used[i] = 1; }); });
    m.batteryOfficers.forEach(function (i) { if (i >= 0) used[i] = 1; });
    var offName = function (i) { return (lb.officerNames[i] || "") + " (" + scn.officers[i] + ")"; };
    var offOpts = function (cur) {
      return ['<option value="-1">No officer</option>'].concat(scn.officers.map(function (t, i) {
        return t && (!used[i] || i === cur) ? '<option value="' + i + '"' + (i === cur ? " selected" : "") + ">" + esc(offName(i)) + "</option>" : "";
      })).join("");
    };
    var capChoice = scn.side === "navy" || scn.position === "musket";
    var where = { guns: "on the guns", freddy: "with Freddy" }[scn.position];
    var h = ICONS + '<div class="lb-muster"><div class="where">' + esc(L.planName(scn.plan)) + '</div><h2 class="title">Muster</h2>' +
      '<p class="small">' + scn.crewMen + " hands" + (info.gunners ? " · " + info.gunners + " to the guns" : "") + " · <b>" + info.available + " to split into companies</b> of " + T.muster.minCompany + "–" + T.muster.maxCompany + " men.</p>";
    if (info.guns) h += '<div class="svc"><h4>' + icon("battery").replace("<svg", '<svg class="lb-ico"') + ' Your guns</h4><p class="small">' + info.guns + " of your guns go ashore to the treeline beside Twopenny's, crewed by " + info.gunners + ' men.</p>' +
      '<div class="lb-row2"><label>Officer <select data-b="0">' + offOpts(m.batteryOfficers[0]) + '</select></label><label>Second officer <select data-b="1">' + offOpts(m.batteryOfficers[1]) + "</select></label></div></div>";
    h += '<div class="lb-seg" role="group" aria-label="Companies"><span>Companies:</span>' + [1, 2, 3].map(function (n) {
      return '<button class="' + (m.companies.length === n ? "primary" : "secondary") + '" data-n="' + n + '"' + (counts.indexOf(n) >= 0 ? "" : " disabled") + ">" + n + "</button>";
    }).join("") + "</div>" + '<p class="note">' + (counts.length === 1 ? "Your crew fills " + counts[0] + " compan" + (counts[0] === 1 ? "y" : "ies") + "." : "A greyed count would leave companies outside the size limits.") + "</p>";
    h += '<div class="lb-cos">';
    m.companies.forEach(function (c, i) {
      h += '<div class="svc"><h4>' + icon(c.type).replace("<svg", '<svg class="lb-ico"') + " " + ["First", "Second", "Third"][i] + " company</h4>" +
        '<div class="buyrow"><span class="stepper"><button type="button" data-dec="' + i + '" aria-label="Fewer men">−</button><input type="number" data-men="' + i + '" value="' + c.men + '" min="1" max="' + T.muster.maxCompany + '"><button type="button" data-inc="' + i + '" aria-label="More men">+</button></span> men</div>' +
        '<div class="lb-seg"><button class="' + (c.type === "boarders" ? "primary" : "secondary") + '" data-type="' + i + ':boarders">Boarders</button><button class="' + (c.type === "marksmen" ? "primary" : "secondary") + '" data-type="' + i + ':marksmen">Marksmen</button></div>' +
        '<div class="lb-row2"><label>Officer <select data-o="' + i + ':0">' + offOpts(c.officers[0]) + '</select></label><label>Second officer <select data-o="' + i + ':1">' + offOpts(c.officers[1]) + "</select></label></div>" +
        (capChoice ? '<label class="lb-tog"><input type="radio" name="lbcap" data-cap="' + i + '"' + (m.captainCompany === i ? " checked" : "") + "> You lead this company</label>" : "") + "</div>";
    });
    h += "</div>";
    if (!capChoice) h += '<p class="small">You stand ' + where + ", as you chose before the battle.</p>";
    var jobs = scn.officers.map(function (t, i) { return t && TYPE_JOB[t] ? "<b>" + esc(lb.officerNames[i] || t) + "</b> (" + esc(t) + "): " + TYPE_JOB[t] : ""; }).filter(Boolean);
    h += '<p class="small">' + (jobs.length ? "Your officers' jobs: " + jobs.join(" · ") + ". Any officer lets a unit rally." : "No officers aboard: your companies can't rally once they break.") + "</p>";
    // Pin 1-21: "goes ashore" only fits the boats; the pirates are already on the island.
    var allIn = scn.side === "navy" ? "Every man goes ashore." : (scn.plan === "ambush" || scn.plan === "feigned") ? "Every man takes to the woods." : "Every man stands to the beach.";
    h += "<p>" + (pr.aboard ? "<b>" + pr.aboard + " men</b> stay aboard as a ship's guard." : allIn) + "</p>";
    if (pr.problems.length) h += '<ul class="lb-probs">' + pr.problems.map(function (p) { return "<li>" + esc(p) + "</li>"; }).join("") + "</ul>";
    h += '<div class="actions"><button class="primary" data-m="go"' + (pr.problems.length ? " disabled" : "") + '>To the field</button><button class="secondary" data-m="even">Even split</button><button class="secondary" data-m="reset">Start over</button>' +
      (lb.setup.dev ? '<button class="link" data-m="abandon">Abandon the test</button>' : "") + "</div></div>";
    root.innerHTML = h;
    root.onclick = musterClick;
    root.onchange = musterChange;
  }
  function setCount(lb, n) {
    var L = LB(), T = L.DEFAULT_TUNING, m = lb.muster, info = L.musterInfo(lb.scn, T);
    var sizes = L.splitMen(info.available, n, T), old = m.companies;
    var types = n === 1 ? ["boarders"] : n === 2 ? ["boarders", "marksmen"] : ["boarders", "marksmen", "marksmen"];
    var freed = [];
    old.slice(n).forEach(function (c) { c.officers.forEach(function (i) { if (i >= 0) freed.push(i); }); });
    m.companies = sizes.map(function (men, i) { return old[i] ? Object.assign({}, old[i], { men: men }) : { men: men, type: types[i], officers: [-1, -1] }; });
    freed.forEach(function (o) { var c = m.companies.filter(function (c) { return c.officers.indexOf(-1) >= 0; })[0]; if (c) c.officers[c.officers.indexOf(-1)] = o; });
    if (m.captainCompany >= n) m.captainCompany = 0;
  }
  function musterClick(e) {
    var lb = game && game.landBattle; if (!lb || lb.battle) return;
    var b = e.target.closest("button,input[type=radio]"); if (!b || b.disabled) return;
    var m = lb.muster, T = LB().DEFAULT_TUNING;
    if (b.dataset.n) setCount(lb, +b.dataset.n);
    else if (b.dataset.dec) { var c = m.companies[+b.dataset.dec]; c.men = Math.max(1, c.men - 1); }
    else if (b.dataset.inc) { var c2 = m.companies[+b.dataset.inc]; c2.men = Math.min(T.muster.maxCompany, c2.men + 1); }
    else if (b.dataset.type) { var p = b.dataset.type.split(":"); m.companies[+p[0]].type = p[1]; }
    else if (b.dataset.cap) m.captainCompany = +b.dataset.cap;
    else if (b.dataset.m === "even") setCount(lb, m.companies.length);
    else if (b.dataset.m === "reset") lb.muster = LB().defaultMuster(lb.scn, T);
    else if (b.dataset.m === "abandon") { root.onclick = root.onchange = null; if (hooks.abandon) hooks.abandon(); return; }
    else if (b.dataset.m === "go") {
      root.onclick = root.onchange = null; PC.landgame.deploy(game); save(); mount(root, game, hooks);
      // Pin 1-22: the battle opens at the top of the page, not where the muster's button was.
      if (typeof window !== "undefined" && window.scrollTo) window.scrollTo(0, 0);
      return;
    }
    else return;
    save(); renderMuster(lb);
  }
  function musterChange(e) {
    var lb = game && game.landBattle; if (!lb || lb.battle) return;
    var el = e.target, m = lb.muster;
    if (el.dataset.men) m.companies[+el.dataset.men].men = Math.max(1, +el.value || 1);
    else if (el.dataset.o) { var p = el.dataset.o.split(":").map(Number); m.companies[p[0]].officers[p[1]] = +el.value; }
    else if (el.dataset.b) m.batteryOfficers[+el.dataset.b] = +el.value;
    else return;
    save(); renderMuster(lb);
  }

  // ---- Drawing ---------------------------------------------------------------
  function render() {
    if (!S || !root || !$("top")) return;
    renderTop(); renderBoard(); renderUnits(); renderPanel(); renderLog();
  }
  function renderLegend() {
    var L = S.navy ? [["#183a5e", "Your crew"], ["#4a6f9e", "Key's marines"], ["#7a2318", "Pirates"]] : [["#7a2318", "Your crew"], ["#9a5a1c", "Pirate allies"], ["#22406a", "Marines"]];
    $("legend").innerHTML = L.map(function (p) { return '<span style="--c:' + p[0] + '">' + p[1] + "</span>"; }).join("") +
      '<span style="--c:#d9c27a">Steady</span><span style="--c:#e08a2c">Shaken</span><span style="--c:#e0321f">Wavering</span><span style="--c:#e6b450">★ you · ● the line</span>';
  }
  function renderTop() {
    renderLegend();
    var bar = function (side, label) {
      var l = LB().sideLoss(S, side), bf = LB().breakFrac(S, side), brk = Math.round(l.max * bf);
      return '<div class="lb-hp"><span>' + label + '</span><div class="lb-bar"><i style="width:' + Math.min(100, l.lost / l.max * 100) + '%"></i><b style="left:' + (bf * 100) + '%" title="Break point"></b></div><span>' + l.lost + " lost · breaks at " + brk + "</span></div>";
    };
    var extra = [];
    if (S.rain) extra.push("Rain");
    if (S.mapId === "woods") extra.push(S.sprung ? "Ambush sprung" : "Column unaware");
    var cap = S.captain.fallen ? '<b class="m-Broken">You: carried off</b>' : S.captain.wounded ? '<b class="m-Wavering">You: wounded</b>' : '<span class="m-Steady">You: on your feet</span>';
    var who = S.phase === "ai" ? (S.navy ? "The pirates' turn" : "The marines' turn") : PHASE[S.phase];
    $("top").innerHTML = '<div class="row"><b>' + (S.round ? "Round " + S.round + " of " + LB().turnLimit(S) : esc(LB().planName(S.scn.plan))) + "</b><span>" + who + (extra.length ? " · " + extra.join(" · ") : "") + "</span></div>" +
      bar(S.ps, S.navy ? "Key's side" : "Pirates") + bar(S.as, S.navy ? "Pirates" : "Scots") +
      '<div class="row"><span class="kv">' + cap + '</span><span class="kv">' + (S.navy ? "Take 3 sandbag tiles or break them" : S.mapId === "beach" ? "Hold the line until the storm" : "Stop the column") + "</span></div>";
  }
  function tileCls(c) { return { ".": "dot", "=": "eq" }[c] || c; }
  function renderBoard() {
    var su = sel ? unit(sel) : null;
    var reach = su && S.phase === "player" && !busy ? LB().playerReach(S, su) : new Map();
    var tg = new Set(), inr = new Set();
    if (su && S.phase === "player") {
      LB().fireTargets(S, su).concat(LB().meleeTargets(S, su)).forEach(function (o) { tg.add(o.id); });
      LB().rangeTiles(S, su).forEach(function (p) { inr.add(p[0] + "," + p[1]); });
    }
    var h = "";
    for (var y = 0; y < LB().H; y++) for (var x = 0; x < LB().W; x++) {
      var c = S.grid[y][x], k = x + "," + y, cls = ["t", "t-" + tileCls(c)];
      if (S.lineTiles.some(function (p) { return p[0] === x && p[1] === y; })) cls.push("line");
      if (inr.has(k)) cls.push("inr");
      if (reach.has(k) && !(su.x === x && su.y === y)) cls.push("reach");
      if (S.phase === "deploy" && su && LB().deployOk(S, su, x, y)) cls.push("depl");
      var u = LB().unitAt(S, x, y);
      if (u && tg.has(u.id) && LB().isVisibleTo(S, S.ps, u)) cls.push("tgt");
      if (target && u && u.id === target) cls.push("pick");
      var trap = S.traps.find(function (t) { return t.x === x && t.y === y; });
      h += '<div class="' + cls.join(" ") + '" data-x="' + x + '" data-y="' + y + '" title="' + esc(LB().TERRAIN[c].name) + '">' + (trap ? '<span class="trap' + (trap.spent ? " spent" : "") + '">✕</span>' : "") + "</div>";
    }
    $("board").innerHTML = h;
  }
  function pct(x, n) { return (x * 100 / n) + "%"; }
  function unitEl(u) {
    var el = root.querySelector("#lbU" + u.id);
    if (!el) {
      el = document.createElement("div"); el.id = "lbU" + u.id; el.className = "u"; el.innerHTML = '<div class="b"></div>';
      $("units").appendChild(el); el.style.left = pct(u.x, LB().W); el.style.top = pct(u.y, LB().H);
    }
    return el;
  }
  function renderUnits() {
    S.units.forEach(function (u) {
      var vis = !u.gone && u.x >= 0 && LB().isVisibleTo(S, S.ps, u);
      var el = root.querySelector("#lbU" + u.id);
      if (!vis) { if (el) { el.style.opacity = 0; setTimeout(function () { if (el.parentNode && (u.gone || !LB().isVisibleTo(S, S.ps, u))) el.remove(); }, 350); } return; }
      var e = unitEl(u);
      e.style.opacity = 1; e.style.left = pct(u.x, LB().W); e.style.top = pct(u.y, LB().H);
      var side = (u.side !== S.ps ? "E" : u.own ? "O" : "A") + (S.navy ? "n" : "p");
      var m = u.morale >= 7 ? "m7" : u.morale >= 4 ? "m4" : u.morale >= 1 ? "m1" : "m0";
      var cl = ["u", side];
      if (u.hidden) cl.push("hid");
      if (u.side === S.ps && u.acted && S.phase === "player") cl.push("done");
      if (u.routing) cl.push("rout"); if (u.inBoat) cl.push("boat"); if (u.id === sel) cl.push("sel"); if (u.id === target) cl.push("aim"); if (u.id === actingId) cl.push("acting");
      e.className = cl.join(" ");
      e.firstChild.className = "b " + m + (u.type === "battery" ? " gun" : "");
      e.firstChild.innerHTML = '<span class="s">' + icon(u.type) + (mark(u) ? "<b>" + esc(mark(u)) + "</b>" : "") + '</span><span class="h">' + u.hp + "</span>" + (LB().isCaptain(S, u) ? '<span class="cap">★</span>' : "");
    });
  }
  function drainFx() {
    var F = S.fx.splice(0), fxl = $("fx");
    if (!fxl || reduced()) return;
    F.forEach(function (f) {
      var p;
      if (f.t === "dmg" || f.t === "miss") {
        var u = unit(f.id); if (!u) return;
        p = document.createElement("div"); p.className = "pop" + (f.t === "miss" ? " miss" : "");
        p.textContent = f.t === "miss" ? "miss" : "−" + f.n;
        p.style.left = pct(u.x + 0.5, LB().W); p.style.top = pct(u.y + 0.1, LB().H);
        fxl.appendChild(p); setTimeout(function () { p.remove(); }, 1400);
      } else if (f.t === "smoke") {
        p = document.createElement("div"); p.className = "smoke" + (f.big ? " big" : ""); p.innerHTML = "<i></i><i></i><i></i>";
        p.style.left = pct(f.x, LB().W); p.style.top = pct(f.y - 0.3, LB().H);
        fxl.appendChild(p); setTimeout(function () { p.remove(); }, 1900);
      } else if (f.t === "clash") {
        p = document.createElement("div"); p.className = "clash";
        p.style.left = pct(f.x, LB().W); p.style.top = pct(f.y, LB().H);
        fxl.appendChild(p); setTimeout(function () { p.remove(); }, 500);
      }
    });
  }
  function terrainLine(x, y) {
    var t = LB().TERRAIN[S.grid[y][x]];
    var z = S.zig.some(function (p) { return p[0] === x && p[1] === y; }) && S.grid[y][x] === "X" ? " Zigzag position: a further −1 to shots and +1 to defend." : "";
    var line = S.lineTiles.some(function (p) { return p[0] === x && p[1] === y; }) ? " Part of the line." : "";
    return "<b>" + esc(t.name) + ".</b> " + esc(t.note) + z + line;
  }
  // A unit's mark on the map: its number, by side and color; T and F for
  // Twopenny and Freddy; guns show the cannon alone (3-34). Its card has the full name.
  function mark(u) {
    if (u.type === "battery") return "";
    if (u.twopenny) return "T"; if (u.freddy) return "F";
    var n = /\d+/.exec(u.short || "");
    return n ? n[0] : (u.short || u.name).replace(/\W/g, "").slice(0, 2);
  }
  function unitCard(u) {
    var lead = [LB().isCaptain(S, u) ? "You" + (S.captain.wounded ? " (wounded)" : "") : ""].concat(u.officers || [], u.leaders || []).filter(Boolean);
    var bits = [];
    if (u.type === "battery") bits.push(Math.ceil(u.guns * u.hp / u.maxHp) + " of " + u.guns + " guns firing");
    if (u.type === "boarders") bits.push(u.pistolUsed ? "Pistols spent" : "Pistols loaded (one volley a battle, fired with a charge)");
    if (u.hidden) bits.push(S.flags.wellHidden && !S.sprung ? "Hidden: unseen until it fires" : "Hidden");
    if (LB().canCallBack(S, u)) bits.push("Can call the marines back");
    if (u.inBoat) bits.push("In a boat: can't shoot, +1 to be hit");
    if (u.landedRound === S.round) bits.push("Just waded ashore: can't act this turn");
    if (u.routing && u.side === S.ps) bits.push(LB().rallyEdge(S, u) == null ? "Routing: runs at the end of your turn (no leader to rally it)" : "Routing: runs at the end of your turn unless rallied");
    if (u.side === S.ps && S.phase === "player") bits.push(u.acted ? "Has acted" : u.moved ? "Has moved" : "Ready");
    return "<h4>" + icon(u.type).replace("<svg", '<svg class="lb-ico"') + " " + esc(u.name) + "</h4>" +
      '<div class="kv">' + TYPE_NAME[u.type] + " · HP <b>" + u.hp + "</b>/" + u.maxHp + " · " + mspan(u) + "</div>" +
      '<div class="kv">' + (lead.length ? "Led by " + esc(lead.join(", ")) : "No leader: can't rally") + "</div>" +
      '<div class="kv">' + bits.map(esc).join(" · ") + "</div>" +
      '<div class="kv">' + terrainLine(u.x, u.y) + "</div>";
  }
  // A shot's odds in a shot's words (3-38); charges and rallies keep the game's own.
  var SHOT = { Strong: "Sure shot", Fair: "Good shot", Risky: "Poor shot", Desperate: "Long shot" };
  function oddsText(o, shot) { return (shot ? SHOT[o.word] || o.word : o.word) + " · hits " + o.hit + ", clean " + o.clean; }
  function modsText(parts) { return parts.length ? parts.map(function (p) { return p[0] + " " + sign(p[1]); }).join(", ") : "No modifiers"; }
  function flankNote(f) { return f ? " · <b>" + f.label + ": ×" + (f.kind === "rear" ? S.T.flank.rearDamage : S.T.flank.flankDamage) + " damage" + (f.morale ? ", +" + f.morale + " morale lost" : "") + "</b>" : ""; }
  function btn(a, cls, inner, dis) { return '<button data-a="' + a + '" class="' + cls + (cls.indexOf("act") < 0 ? "" : "") + '"' + (dis ? " disabled" : "") + ">" + inner + "</button>"; }
  function renderPanel() {
    var P = $("panel"), h = "", u, acts;
    if (S.phase === "deploy") {
      u = sel ? unit(sel) : null;
      h = "<h4>Deploy</h4><p class=\"small\">Tap a unit to pick it up, tap a lit tile to put it down (tapping another unit swaps them; tapping it again lets go). " +
        (S.navy ? "Your boats start at the harbor's edge." : S.mapId === "beach" ? "Rows 1–4, guns at the treeline. The barrage hits everything outside the forest." : "Companies on forest tiles in rows 2–9 start hidden; guns on open tiles.") + "</p>";
      if (u) h += unitCard(u); else if (tileInfo) h += '<div class="kv">' + terrainLine(tileInfo[0], tileInfo[1]) + "</div>";
      acts = [];
      if (S.mapId === "woods") acts.push(btn("trap", mode === "trap" ? "primary" : "secondary", "Lay traps (" + S.trapsToPlace + " left" + (S.traps.length ? ", tap one to lift it" : "") + ")"));
      if (S.barricades > 0) acts.push(btn("barr", mode === "barr" ? "primary" : "secondary", "Carpenter's barricade: one sandbag tile in rows 3–5"));
      acts.push(btn("start", "primary", "Start the battle"));
      if (ctx && ctx.dev) acts.push(btn("abandon", "secondary", "Abandon the test"));
      P.innerHTML = h + '<div class="lb-acts">' + acts.join("") + "</div>"; return;
    }
    if (S.phase === "over") {
      P.innerHTML = "<h4>" + esc(S.over.band) + "</h4><p>" + esc(S.over.reason) + '</p><div class="lb-acts">' + btn("after", "primary", "The aftermath") + "</div>";
      return;
    }
    if (busy && S.phase !== "ai") { P.innerHTML = '<p class="small">…</p>'; return; }
    if (S.phase === "ai") {
      P.innerHTML = "<h4>" + (S.navy ? "The pirates move" : "The marines move") + '</h4><p class="small">One unit at a time.</p><div class="lb-acts">' + btn("skip", "secondary", "Skip to the end of their turn") + "</div>";
      return;
    }
    if (S.phase !== "player") { P.innerHTML = '<p class="small">…</p>'; return; }
    u = sel ? unit(sel) : null;
    if (!u) {
      h += '<p class="small">Tap one of your units.</p>';
      if (tileInfo) { var o = LB().unitAt(S, tileInfo[0], tileInfo[1]); h += o && LB().isVisibleTo(S, S.ps, o) ? unitCard(o) : '<div class="kv">' + terrainLine(tileInfo[0], tileInfo[1]) + "</div>"; }
    } else if (u.side !== S.ps) {
      h += unitCard(u);
    } else {
      h += unitCard(u);
      acts = [];
      if (target) {
        var t = unit(target);
        h += '<div class="kv">Target: <b>' + esc(t.name) + "</b>, HP " + t.hp + ", " + mspan(t) + ", on " + esc(LB().TERRAIN[S.grid[t.y][t.x]].name.toLowerCase()) + "</div>";
        if (LB().fireTargets(S, u).indexOf(t) >= 0) {
          var pv = LB().previewVolley(S, u, t);
          acts.push(btn("fire", "primary act", '<span class="l">' + (pv.grape ? "Fire grapeshot (×" + S.T.damage.grapeMult + ")" : "Fire") + " · " + oddsText(pv.odds, true) + '</span><span class="d">Clean −' + pv.clean + " · partial −" + pv.partial + " · setback nothing" + flankNote(pv.flank) + '</span><span class="mods">' + modsText(pv.mod.parts) + "</span>"));
        }
        if (LB().meleeTargets(S, u).indexOf(t) >= 0) {
          var pist = u.type === "boarders" && !u.pistolUsed && usePistols;
          var pm = LB().previewMelee(S, u, t, { pistols: pist }), pvs = "";
          if (pist) { var v = LB().previewVolley(S, u, t); pvs = '<span class="d">Pistols first: ' + oddsText(v.odds, true) + ", clean −" + v.clean + " · partial −" + v.partial + "</span>"; }
          acts.push(btn("charge", "primary act", '<span class="l">Charge' + (pist ? " with pistols" : "") + " · " + oddsText(pm.odds) + "</span>" + pvs +
            '<span class="d">Clean: them −' + pm.clean[0] + ", you −" + pm.clean[1] + " · partial: them −" + pm.partial[0] + ", you −" + pm.partial[1] + " · setback: you −" + pm.setback[1] + flankNote(pm.flank) + '</span><span class="mods">' + modsText(pm.mod.parts) + "</span>"));
          if (u.type === "boarders" && !u.pistolUsed) acts.push('<label class="lb-tog"><input type="checkbox" id="lb-pistols"' + (usePistols ? " checked" : "") + "> Fire pistols as we charge (+1, one use per battle)</label>");
        }
        if (!acts.length) h += '<p class="small">' + (u.acted ? "This unit has already acted." : "Out of reach. Move closer, or pick another target.") + "</p>";
      }
      if (!u.gone) {
        var re = LB().rallyEdge(S, u);
        if (re == null) acts.push(btn("x", "secondary act", '<span class="l">Rally</span><span class="d">No leader in this unit</span>', true));
        else if (LB().canRally(S, u)) acts.push(btn("rally", "secondary act", '<span class="l">Rally · ' + oddsText(LB().odds(S, re)) + '</span><span class="d">Clean: +' + S.T.morale.rallyClean + " morale and stops a rout · partial: +" + S.T.morale.rallyPartial + "</span>"));
        if (LB().canCallBack(S, u)) acts.push(btn("callback", "secondary act", '<span class="l">Call the marines back</span><span class="d">Once a battle, free: marine companies within ' + S.T.navy.arrivalRange + " tiles of this company stop running and get +" + S.T.navy.arrivalMorale + " morale. " + LB().callBackTargets(S, u).length + " in reach now.</span>"));
        if (LB().canRum(S, u)) acts.push(btn("rum", "secondary act", '<span class="l">Rum ration</span><span class="d">+' + S.T.morale.rum + " morale to this unit and every unit next to it. Once a battle.</span>"));
        if (!u.acted && !u.routing) acts.push(btn("wait", "secondary", "Done with this unit"));
        else if (u.waited) acts.push(btn("unwait", "secondary", "Undo: not done yet"));
      }
      h += '<div class="lb-acts">' + acts.join("") + "</div>";
    }
    var left = LB().live(S, S.ps).filter(function (x) { return !x.acted && !x.routing && !x.gone; }).length;
    h += '<div class="lb-acts"><p class="small lb-left2">' + (left ? "<b>" + left + "</b> still to act" : "Everyone has acted") + "</p>" + btn("end", "primary", "End turn") + "</div>";
    P.innerHTML = h;
  }
  function renderLog() {
    var L = S.log, line = function (l) { return '<div class="' + l.cls + '">' + esc(tokens(l.msg)) + "</div>"; };
    var from = lastFrom != null && lastFrom < L.length ? lastFrom : Math.max(0, L.length - 1);
    $("last").innerHTML = L.slice(from).map(line).join("") || '<span class="small">What happens shows here.</span>';
    // Everything since you last ended your turn, oldest first (their turn, then yours so far).
    var turn = L.slice(S.turnFrom || 0);
    $("round").innerHTML = turn.length > 1 && S.phase !== "deploy" ? '<div class="h4">' + (S.turnFrom ? "Since your last turn" : "So far") + "</div>" + turn.map(line).join("") : "";
    $("loglist").innerHTML = L.slice().reverse().map(function (l) { return '<div class="' + l.cls + '">R' + l.r + " · " + esc(tokens(l.msg)) + "</div>"; }).join("");
  }

  // ---- Input -------------------------------------------------------------------
  function boardClick(e) {
    var t = e.target.closest(".t"); if (!t || !S || busy) return;
    var x = +t.dataset.x, y = +t.dataset.y, u = LB().unitAt(S, x, y), vis = u && LB().isVisibleTo(S, S.ps, u);
    if (S.phase === "deploy") {
      tileInfo = [x, y];
      setTimeout(save, 0); // placements ride in the save
      if (mode === "trap") { LB().placeTrap(S, x, y); render(); return; }
      if (mode === "barr") { if (LB().placeBarricade(S, x, y)) mode = null; render(); return; }
      if (sel && vis && u.id === sel) { sel = null; render(); return; }
      if (sel && unit(sel) && (!u || u.id !== sel) && LB().deployMove(S, unit(sel), x, y)) { render(); return; }
      sel = vis && u.side === S.ps && LB().deployOk(S, u, u.x, u.y) ? u.id : null;
      render(); return;
    }
    if (S.phase !== "player") { tileInfo = [x, y]; render(); return; }
    if (vis) {
      if (u.side === S.ps) { if (sel === u.id && !target) sel = null; else { sel = u.id; target = null; } tileInfo = null; }
      else if (sel && unit(sel).side === S.ps) target = u.id;
      else { sel = u.id; target = null; }
      render(); return;
    }
    var logAt = S.log.length;
    if (sel && unit(sel).side === S.ps && LB().playerMove(S, unit(sel), x, y)) { target = null; if (S.log.length > logAt) lastFrom = logAt; after(); return; }
    tileInfo = [x, y]; sel = null; target = null;
    render();
  }
  function panelClick(e) {
    var b = e.target.closest("button"); if (!b || b.disabled) return;
    var a = b.dataset.a, u = sel && unit(sel), t = target && unit(target);
    if (a === "skip") { skipAi = true; return; }
    if (busy) return;
    if (a === "start") { sel = null; mode = null; LB().startBattle(S); after(); return; }
    if (a === "abandon") { if (hooks.abandon) { S = null; hooks.abandon(); } return; }
    if (a === "trap") { mode = mode === "trap" ? null : "trap"; render(); return; }
    if (a === "barr") { mode = mode === "barr" ? null : "barr"; render(); return; }
    if (a === "after") { showAftermath(); return; }
    if (a === "end") { sel = target = null; S.turnFrom = lastFrom = S.log.length; LB().endPlayerTurn(S); after(); return; }
    if (!u) return;
    lastFrom = a === "wait" || a === "unwait" ? lastFrom : S.log.length;
    if (a === "fire") { LB().doVolley(S, u, t); target = null; }
    if (a === "charge") { LB().doMelee(S, u, t, { pistols: u.type === "boarders" && !u.pistolUsed && usePistols }); target = null; }
    if (a === "rally") LB().doRally(S, u);
    if (a === "rum") LB().doRum(S, u);
    if (a === "callback") LB().doCallBack(S, u);
    if (a === "wait") { u.acted = true; u.waited = true; }
    if (a === "unwait") { u.acted = false; u.waited = false; }
    after();
  }

  // Run the battle forward: cards first, then the enemy's turn one unit at a
  // time (R10), until it's the player's move again.
  function after() {
    if (busy) { render(); return Promise.resolve(); }
    busy = true;
    var mine = S;
    function loop(guard) {
      if (S !== mine || !root) return Promise.resolve();
      render(); drainFx();
      if (guard > 500) return Promise.resolve();
      if (S.pendingBeats.length) return beatModal().then(function () { LB().advance(S); return loop(guard + 1); });
      if (S.phase === "ai") return aiAnimate().then(function () { LB().advance(S); return loop(guard + 1); });
      LB().advance(S);
      if (S.pendingBeats.length || S.phase === "ai") return loop(guard + 1);
      return Promise.resolve();
    }
    return loop(0).then(function () {
      busy = false; actingId = null;
      save();
      if (S !== mine || !root) return;
      render(); drainFx();
      if (S.over && !S.shownAfter) { S.shownAfter = true; return sleep(700).then(showAftermath); }
    }, function (err) { busy = false; throw err; });
  }
  function aiAnimate() {
    skipAi = false;
    function step() {
      if (!S || S.phase !== "ai") return Promise.resolve();
      var at = S.log.length, u = LB().aiStep(S);
      if (S.log.length > at) lastFrom = at;
      if (!u) { LB().aiEnd(S); return Promise.resolve(); }
      actingId = u.id;
      render(); drainFx();
      return (skipAi || reduced() ? Promise.resolve() : sleep(S.T.dev.aiDelayMs)).then(function () {
        function beats() { return S.pendingBeats.length ? beatModal().then(function () { render(); return beats(); }) : Promise.resolve(); }
        return beats();
      }).then(function () { return S.over ? null : step(); });
    }
    return step().then(function () { actingId = null; });
  }

  // ---- Cards and the aftermath ----------------------------------------------------
  function openModal(h) { $("card").innerHTML = h; $("modal").classList.add("on"); var f = $("card").querySelector("button:not(:disabled)"); if (f) f.focus(); }
  function closeModal() { if ($("modal")) $("modal").classList.remove("on"); if ($("card")) $("card").onclick = null; }
  function beatModal() {
    return new Promise(function (resolve) {
      var b = S.pendingBeats[0], beatText = LB().DEFAULT_BEAT_TEXT;
      var tx = beatText[b.id] || { title: b.id, text: "", choices: [] };
      var name = b.ctx && b.ctx.unit && unit(b.ctx.unit) ? unit(b.ctx.unit).name : "A company";
      var ch = LB().beatChoices(S, b.id);
      var btns = ch.map(function (c, i) {
        return '<button data-c="' + i + '" class="' + (i === 0 && c.ok ? "primary" : "secondary") + '"' + (c.ok ? "" : " disabled") + "><b>" + esc(tokens((tx.choices && tx.choices[i]) || "Choice " + (i + 1))) + "</b>" +
          (c.hint ? '<span class="d">' + esc(c.ok ? c.hint : c.need + " " + c.hint) + "</span>" : "") + "</button>";
      }).join("");
      var fill = function (s) { return esc(tokens(s)).replace(/\{unit\}/g, esc(name)); };
      openModal("<h2>" + esc(tx.title) + "</h2><p>" + fill(tx.text) + '</p><div class="lb-acts">' + btns + "</div>");
      $("card").onclick = function (e) {
        var bt = e.target.closest("button"); if (!bt || bt.disabled) return;
        if (bt.dataset.c != null) {
          var r = LB().resolveBeat(S, +bt.dataset.c);
          if (r && r.check) {
            var word = { clean: "Clean success", partial: "Partial success", setback: "Setback" }[r.check.res];
            var rt = (((tx.results || {})["c" + r.choice] || {})[r.check.res] || "").trim();
            var msgs = rt ? fill(rt) : S.log.slice(-2).map(function (l) { return esc(tokens(l.msg)); }).join("<br>");
            $("card").innerHTML = '<h2 class="lb-' + r.check.res + '">' + word + "</h2><p>" + msgs + '</p><div class="lb-acts"><button class="primary" data-k="1">Continue</button></div>';
            $("card").querySelector("button").focus();
          } else {
            var lt = (((tx.results || {})["c" + (r ? r.choice : 0)] || {}).line || "").trim();
            if (lt) { $("card").innerHTML = "<h2>" + esc(tx.title) + "</h2><p>" + fill(lt) + '</p><div class="lb-acts"><button class="primary" data-k="1">Continue</button></div>'; $("card").querySelector("button").focus(); }
            else { closeModal(); resolve(); }
          }
        } else if (bt.dataset.k) { closeModal(); resolve(); }
      };
    });
  }
  function table(rows) {
    return '<table class="lb-table"><thead><tr><th>Unit</th><th>Men</th><th>Lost (killed / wounded)</th><th>At the end</th></tr></thead><tbody>' +
      rows.map(function (r) { return "<tr><td>" + esc(r.name) + "</td><td>" + r.men + "</td><td>" + r.lost + " (" + r.killed + " / " + r.wounded + ")</td><td>" + esc(r.status) + "</td></tr>"; }).join("") + "</tbody></table>";
  }
  function showAftermath() {
    if (!S || !root || !$("card")) return; // left already
    var A = LB().aftermath(S), et = A.enemyTotal;
    openModal("<h2>" + esc(A.band) + " · " + S.over.round + (S.over.round === 1 ? " Round" : " Rounds") + "</h2><p>" + esc(S.over.reason) + "</p><h3>Your side</h3>" + table(A.friends) +
      "<p>Your crew: " + A.lostTotal + " lost (" + A.killedT + " killed, " + A.woundedT + " wounded" + (A.surgeon ? ", after the Surgeon" : "") + "). Crew morale " + sign(A.casualty) + " for casualties, " + sign(A.bandMod) + " for the result: <b>" + sign(A.morale) + "</b>.</p>" +
      (A.captainFallen ? '<p class="lb-setback">You were carried from the field Wounded.</p>' : A.captainWounded ? '<p class="lb-setback">You came through it Wounded.</p>' : "") +
      (A.officerWounds.length ? "<p>Officers wounded: " + esc(A.officerWounds.join(", ")) + ".</p>" : "") +
      "<h3>" + (S.navy ? "The pirates" : "The marines") + ": " + et.lost + " of " + et.men + " lost (" + et.killed + " killed, " + et.wounded + " wounded)</h3>" + table(A.enemies) +
      (ctx && ctx.dev ? '<p class="note">A test battle: nothing here touches your crew or your save.</p>' : "") +
      '<div class="lb-acts"><button class="primary" data-k="exit">' + esc(ctx && ctx.exitLabel || "Continue") + '</button><button class="secondary" data-k="close">Look at the board</button></div>');
    $("card").onclick = function (e) {
      var b = e.target.closest("button"); if (!b) return;
      if (b.dataset.k === "exit") { closeModal(); exit(); }
      if (b.dataset.k === "close") closeModal();
    };
  }

  PC.uiLand = { panel: panel, mount: mount, battle: function () { return S; },
    // Which backdrop: the woods' plans fight behind the beach.
    inWoods: function (state) { var p = JSON.stringify((state && state.landBattle && (state.landBattle.setup || state.landBattle.scn)) || {}); return /"plan":"(woods|ambush|feigned)"/.test(p); } };
})();
