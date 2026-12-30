/* Pirate Chronicle — drawing the screen: putting it together.
 *
 * Which screen to draw, saves and loading, the prologue's hand-over, wiring the buttons, and start.
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});
  var UI = PC.ui;
  var state; UI.follow(function (s) { state = s; });
  var reducedMotion = UI.reducedMotion, drawCreator = UI.drawCreator, drawTitle = UI.drawTitle,
    expiryWarning = UI.expiryWarning, moraleBandNotice = UI.moraleBandNotice, drawEnd = UI.drawEnd,
    hubPanel = UI.hubPanel, noActionsBanner = UI.noActionsBanner, nodePanel = UI.nodePanel,
    minigamePanel = UI.minigamePanel, mapPanel = UI.mapPanel, splitPanel = UI.splitPanel, jailPanel = UI.jailPanel,
    shiplessPanel = UI.shiplessPanel, mutinyPanel = UI.mutinyPanel, eventPanel = UI.eventPanel,
    scenePanel = UI.scenePanel, topBar = UI.topBar, tabBar = UI.tabBar,
    popupHtml = UI.popupHtml, menuHtml = UI.menuHtml, toast = UI.toast, startCreator = UI.startCreator,
    scrollTop = UI.scrollTop, esc = UI.esc, confirmFirst = UI.confirmFirst, plural = UI.plural,
    wireFields = UI.wireFields, act = UI.act, refreshTotals = UI.refreshTotals, syncBidFaces = UI.syncBidFaces,
    watchPictures = UI.watchPictures, BUILD = UI.BUILD;


  // Every screen sits on its mood's night (or day): css/moods.css.
  function frame(inner, look) {
    // The Captain and Ship menus bring their own candlelight, the bar included.
    if (state && UI.fullMenu()) look = { mood: "revelry", ornament: "rope" };
    look = look || (state && PC.mood.of(state)) || { mood: "shore", ornament: "rope" };
    document.documentElement.className = "mood-" + look.mood + (reducedMotion() ? " reduce-motion" : "");
    // The phone colors its own bars to match (2-1: a white strip under a dark page).
    var tint = document.querySelector('meta[name="theme-color"]');
    if (tint) tint.content = getComputedStyle(document.documentElement).getPropertyValue("--solid").trim() || tint.content;
    return '<div class="desk mood-' + look.mood + " orn-" + look.ornament + (state && state.current ? " scr-" + state.current.screen : "") + (reducedMotion() ? " reduce-motion" : "") + '"><div class="page">' + inner + "</div></div>";
  }

  function stageKind(screen, art) {
    return screen === "node" ? (UI.atBoard() ? " inside atboard" : state.location.place ? " inside" : " town") : screen === "landbattle" ? " backdrop land" : screen === "minigame" && !art ? " game" : screen === "minigame" ? " picture hunt" + (UI.fighting() ? " scouting fighting" : UI.scouting() && !state.minigame.pending ? " scouting" : UI.prizing() ? " scouting" + UI.prizing() : "") : art ? " story " + art.kind + (UI.storyOpens ? " opening" : "") : "";
  }
  // Every draw goes through here. A screen that can't be drawn gives way to
  // the recovery screen, never to dead buttons (Playtest Pins 0.13, 1-52).
  function draw() {
    notePlaying();
    try { drawScreen(); }
    catch (e) {
      console.error(e);
      if (!state) throw e;
      drawRecovery(e);
    }
  }
  function drawRecovery(e) {
    UI.menu = null;
    UI.root.innerHTML = frame('<main class="stage st-recovery"><h2 class="title">Something Broke</h2><div class="prose"><p>The game couldn\'t draw this screen. Your captain is safe.</p>' +
      "<p>Export the run log first and attach it in the playtest chat. Then get back to safety: whatever was happening here is dropped, and you carry on from where you last stood.</p></div>" +
      '<div class="actions"><button class="primary" data-act="recover-go">Get back to safety</button><button class="secondary" data-act="runlogexport">Export the run log</button><button class="secondary" data-act="runlogcopy">Copy the run log</button><button class="secondary" data-act="export">Save file</button></div>' +
      '<p class="note">' + esc(e && e.message || String(e)) + "</p></main>", { mood: "revelry", ornament: "rope" }) + dialogHtml();
    wire();
  }
  function drawScreen() {
    if (UI.prologue) return drawPrologue();
    if (!state && UI.creating) return drawCreator();
    if (!state) return drawTitle();
    UI.liveTotals = []; UI.liveMax = {};
    expiryWarning();
    moraleBandNotice();
    var screen = state.current.screen;
    if (screen !== UI.jailScreen) { if (UI.jailScreen === "jail" || UI.jailScreen === "shipless") UI.jailSay = null; UI.jailScreen = screen; }
    if (screen === "end") return drawEnd();
    UI.storyOpens = false;
    var content = screen === "hub" ? hubPanel() : screen === "node" ? noActionsBanner() + UI.shortNotice() + nodePanel() : screen === "minigame" ? minigamePanel() :
      screen === "map" ? mapPanel() : screen === "landbattle" && PC.uiLand ? PC.uiLand.panel() : screen === "split" ? splitPanel() : screen === "jail" ? jailPanel() : screen === "shipless" ? shiplessPanel() : screen === "mutiny" && PC.mutiny ? mutinyPanel() : screen === "event" && PC.voyageEvents ? eventPanel() : scenePanel();
    // A story screen has something behind it: a picture beside a setpiece, a backdrop behind the rest.
    var art = /^(scene|event|jail|shipless|mutiny|split|landbattle)$/.test(screen) || (screen === "minigame" && state.minigame && state.minigame.kind === "hunt") ? UI.sceneArt() : null;
    // Over a backdrop the words sit on a solid panel; beside a picture they need none.
    if (art && art.kind === "backdrop" && screen !== "landbattle") content = '<div class="storypanel">' + content + "</div>";
    UI.root.innerHTML = frame(topBar() + '<main class="stage st-' + screen + stageKind(screen, art) + '">' + (screen === "node" ? UI.scenery(PC.node.here(state), state.location.place) : art ? art.html : screen === "minigame" ? UI.gameBack(state.minigame.kind, Object.assign({ day: PC.node.firstDay(state) }, PC.minigames.view(state))) : "") + content + "</main>" + tabBar()) +
      popupHtml() + UI.huntSheetHtml() + UI.orderSheetHtml() + menuHtml();
    wire();
    if (screen === "map") UI.mapMounted();
    // The land battle draws its own box (js/ui_land.js; M10 PR 2-3).
    if (screen === "landbattle" && PC.uiLand) PC.uiLand.mount(UI.root.querySelector("#lb-root"), state, LAND_HOOKS);
  }

  // The land battle's hooks back into the game (M10 PR 3): keep the save
  // current, write the aftermath back, or drop a test battle.
  var LAND_HOOKS = {
    save: function () { if (state) { PC.landgame.logProgress(state); PC.state.saveToBrowser(state); } },
    done: function () {
      var r = PC.landgame.finish(state);
      if (r.dev) toast("Test battle: " + r.band + ". Nothing changed in your save.");
      else if (state.location && (r.chips.length || r.lines.length)) state.location.popup = { title: "After the battle: " + r.band, text: r.lines.join("\n\n"), lines: r.lines, chips: r.chips };
      PC.state.saveToBrowser(state); draw();
    },
    abandon: function () { if (state.landBattle) PC.landgame.abandon(state); else state.current = { screen: "node" }; PC.state.saveToBrowser(state); draw(); },
  };

  // ---- The prologues (§40) ----
  // The opening plays after New game and before the creator; the closing
  // after Set sail and before the beach. The screens are js/prologue.js.
  UI.prologue = null;
  function drawPrologue() {
    var p = UI.prologue;
    if (p.running) return;
    p.running = true;
    PC.prologue.play(UI.root, {
      kind: p.kind, reduce: reducedMotion(), tokens: p.tokens || {}, home: p.home,
      assetUrl: function (path) { return (PC.assets && PC.assets[path]) || path; }, wood: UI.drawBackdrop("table"),
      onDone: function () {
        UI.prologue = null;
        if (p.kind === "opening") startCreator();
        else UI.setState(p.game);
        draw(); scrollTop();
      },
    });
  }

  // ---- Save files (in-page dialogs: some hosts block downloads and pop-ups) ----


  function saveFileName() {
    var c = state.captain;
    return "pirate-chronicle-" + (c.first + "-" + c.last).toLowerCase().replace(/[^a-z0-9]+/g, "-") +
      "-" + PC.state.seasonName(state).toLowerCase() + "-" + state.time.year + ".json";
  }

  function downloadSave() {
    try {
      var blob = new Blob([PC.state.serialize(state)], { type: "application/json" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = saveFileName();
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 0);
      toast("Save file downloaded. (If nothing appeared, use Copy instead.)");
    } catch (e) { toast("Downloads are blocked here. Use Copy instead."); }
  }

  function copySave() {
    var text = PC.state.serialize(state);
    var done = function () { toast("Save copied. Paste it into a text file to keep it."); };
    try {
      navigator.clipboard.writeText(text).then(done, function () { selectSaveText(); });
    } catch (e) { selectSaveText(); }
  }

  function selectSaveText() {
    var ta = document.querySelector(".savetext");
    if (ta) { ta.focus(); ta.select(); }
    toast("Select all the text in the box and copy it.");
  }

  function loadSaveText(text) {
    try {
      UI.setState(PC.state.deserialize(String(text).trim()));
      PC.state.saveToBrowser(state);
      dialog = null; UI.menu = null; UI.creating = false;
      toast("Save loaded.");
    } catch (e) { toast("Couldn't load that save: " + e.message); }
    draw();
  }

  function pickSaveFile(input) {
    var f = input.files && input.files[0];
    if (!f) return;
    var reader = new FileReader();
    reader.onload = function () { loadSaveText(reader.result); };
    reader.readAsText(f);
  }

  function dialogHtml() {
    if (dialog === "export") {
      return '<div class="modal popup orn-rope" data-act="closedialog"><div class="panel popcard mood-paper" onclick="event.stopPropagation()">' +
        "<h2>Save file</h2><p>Keep your game outside this browser. Download it, or copy it and paste it into a text file.</p>" +
        '<textarea class="savetext" readonly>' + esc(PC.state.serialize(state)) + "</textarea>" +
        '<div class="actions"><button data-act="download" class="primary">Download</button><button data-act="copy" class="secondary">Copy</button><button data-act="closedialog" class="secondary">Close</button></div>' +
        "</div></div>";
    }
    if (dialog === "import") {
      return '<div class="modal popup orn-rope" data-act="closedialog"><div class="panel popcard mood-paper" onclick="event.stopPropagation()">' +
        "<h2>Load a save</h2><p>Choose a save file, or paste a copied save into the box.</p>" +
        '<p><input type="file" accept=".json,.txt,application/json,text/plain" data-act="pickfile"></p>' +
        '<textarea class="savetext pastebox" placeholder="Paste a save here"></textarea>' +
        '<div class="actions"><button data-act="loadpasted" class="primary">Load pasted save</button><button data-act="closedialog" class="secondary">Cancel</button></div>' +
        "</div></div>";
    }
    if (dialog === "confirmquick") {
      return '<div class="modal popup orn-rope" data-act="closedialog"><div class="panel popcard mood-paper" onclick="event.stopPropagation()">' +
        "<h2>Quick start?</h2><p>The test captain replaces the game saved in this browser. Use Save file first if you want to keep it.</p>" +
        '<div class="actions"><button data-act="quickstart" class="primary">Quick start</button><button data-act="closedialog" class="secondary">Cancel</button></div>' +
        "</div></div>";
    }
    if (dialog === "confirmnew") {
      return '<div class="modal popup orn-rope" data-act="closedialog"><div class="panel popcard mood-paper" onclick="event.stopPropagation()">' +
        "<h2>Start a new game?</h2><p>The game saved in this browser will be replaced. Use Save file first if you want to keep it.</p>" +
        '<div class="actions"><button data-act="newconfirmed" class="primary">Start a new game</button><button data-act="closedialog" class="secondary">Cancel</button></div>' +
        "</div></div>";
    }
    return "";
  }


  // Text boxes update the draft as you type, without redrawing (so the
  // cursor stays put). Age redraws on change: it moves the portrait band.
  function wireNotes() {
    UI.root.querySelectorAll("textarea[data-note]").forEach(function (el) {
      el.addEventListener("input", function () {
        state.notes = state.notes || {};
        state.notes[el.dataset.note] = el.value;
        PC.state.saveToBrowser(state);
      });
    });
  }

  var dialog = null;

  // The pips dim to preview an option's cost on hover or focus (§41.1).
  function previewAP(n) {
    var pips = UI.root.querySelectorAll(".topbar .pip.on");
    // B1 (Bug Log): the dimmed pip's class is "pip-prev". It used to be
    // "preview", which the creator's preview card also styles (a 290px
    // panel), so hovering any option that costs an action swelled a pip and
    // pushed the page down under the cursor.
    pips.forEach(function (p, i) { p.classList.toggle("pip-prev", n > 0 && i >= pips.length - n); p.classList.toggle("on", !(n > 0 && i >= pips.length - n)); });
  }
  function clearPreview() { UI.root.querySelectorAll(".topbar .pip.pip-prev").forEach(function (p) { p.classList.remove("pip-prev"); p.classList.add("on"); }); }

  // Press feedback: a button darkens the moment a finger or mouse goes down,
  // before the click redraws the screen (the author's phone notes).
  var pressWired = false;
  function wirePress() {
    if (pressWired || typeof document === "undefined") return;
    pressWired = true;
    var on = function (ev) { var b = ev.target.closest && ev.target.closest("button, .hot"); if (b) b.classList.add("pressing"); };
    var off = function () { document.querySelectorAll(".pressing").forEach(function (b) { b.classList.remove("pressing"); }); };
    document.addEventListener("pointerdown", on, { passive: true });
    document.addEventListener("pointerup", function () { setTimeout(off, 120); }, { passive: true });
    document.addEventListener("pointercancel", off, { passive: true });
  }

  function wire() {
    wirePress();
    UI.wireTips();
    wireFields();
    if (state) wireNotes();
    UI.root.querySelectorAll("[data-act]").forEach(function (el) {
      var name = el.dataset.act;
      // Odds open and close in place, with no redraw (§38.6).
      if (name === "toggleodds") {
        el.addEventListener("click", function () {
          var box = el.closest(".choice, .ask").querySelector(".odds");
          if (box) box.hidden = !box.hidden;
          el.querySelector(".caret").style.transform = box && !box.hidden ? "rotate(180deg)" : "";
          el.setAttribute("aria-expanded", String(!!box && !box.hidden));
        });
        return;
      }
      var h = UI.handlers[name];
      if (!h) return;
      var evt = el.tagName === "INPUT" ? "change" : "click";
      el.addEventListener(evt, function (ev) {
        if (el.classList.contains("modal") && ev.target !== el) return;
        // These redraw (or not) themselves: file reads finish later, and
        // copy/download must not rebuild the dialog under the user.
        if (name === "pickfile" || name === "loadpasted" || name === "copy" || name === "download" || name === "runlogexport" || name === "runlogcopy") { h(el); return; }
        act(h)(el);
      });
    });
    // Steppers (§41.1): move the number and the running totals, no redraw.
    // Holding − or + runs, and runs faster the longer it's held (build 0.14, PR 9).
    var boxCap = function (box) { return UI.liveMax[box.id] ? Math.min(Number(box.max), UI.liveMax[box.id]()) : Number(box.max); };
    var stepBy = function (b, times) {
      var box = document.getElementById(b.dataset.step), was = Math.floor(Number(box.value)) || 0, cap = boxCap(box);
      var n = b.dataset.d === "max" ? cap : was + Number(b.dataset.d) * (times || 1);
      if (Number(b.dataset.d) > 0) n = Math.min(n, Math.max(cap, was));
      box.value = Math.max(Number(box.min), Math.min(Number(box.max), n));
      UI.keepBox(box);
      refreshTotals();
      return Number(box.value) !== was;
    };
    UI.root.querySelectorAll("[data-step]").forEach(function (b) {
      var timer = null, ran = 0;
      var stop = function () { clearTimeout(timer); timer = null; };
      var run = function () {
        if (!b.isConnected || !stepBy(b, ran > 40 ? 10 : ran > 15 ? 3 : 1)) { ran = ran || 1; return stop(); }
        ran++;
        timer = setTimeout(run, 70);
      };
      b.addEventListener("pointerdown", function (ev) { if (ev.button || b.dataset.d === "max") return; stop(); ran = 0; timer = setTimeout(run, 380); });
      ["pointerup", "pointercancel", "pointerleave"].forEach(function (e) { b.addEventListener(e, stop); });
      b.addEventListener("contextmenu", function (ev) { ev.preventDefault(); });
      // The click after a hold isn't one more step.
      b.addEventListener("click", function () { stop(); if (ran) { ran = 0; return; } stepBy(b); });
    });
    // Sell all, Clear, Fill every berth, All: several boxes in one tap.
    UI.root.querySelectorAll("[data-fill]").forEach(function (b) {
      b.addEventListener("click", function () {
        var map = JSON.parse(b.dataset.fill);
        Object.keys(map).forEach(function (id) { var box = document.getElementById(id); if (box) { box.value = Math.max(Number(box.min), Math.min(Number(box.max), map[id])); UI.keepBox(box); } });
        refreshTotals();
      });
    });
    UI.root.querySelectorAll(".stepper input").forEach(function (box) {
      // Pin 1-5: a number typed past the box's maximum snaps to it at once.
      box.addEventListener("input", function () {
        if (box.max !== "" && Number(box.value) > boxCap(box)) box.value = boxCap(box);
        UI.keepBox(box);
        refreshTotals();
      });
      box.addEventListener("change", function () {
        var n = Math.floor(Number(box.value)) || 0;
        box.value = Math.max(Number(box.min), Math.min(Number(box.max), n));
        UI.keepBox(box);
        refreshTotals();
      });
      box.addEventListener("focus", function () { box.select(); }); // tap a number, type over it
    });
    // Liar's Dice faces (§41.6).
    UI.root.querySelectorAll("[data-face]").forEach(function (b) {
      b.addEventListener("click", function () {
        if (b.disabled) return;
        document.getElementById("bid-f").value = b.dataset.face;
        UI.root.querySelectorAll("[data-face]").forEach(function (x) { x.classList.toggle("on", x === b); });
        syncBidFaces();
      });
    });
    syncBidFaces();
    // Action costs preview on the pips (§41.1).
    if (state) {
      UI.root.querySelectorAll("[data-cost-ap]").forEach(function (el) {
        var n = Number(el.dataset.costAp);
        el.addEventListener("mouseenter", function () { previewAP(n); });
        el.addEventListener("focus", function () { previewAP(n); });
        el.addEventListener("mouseleave", clearPreview);
        el.addEventListener("blur", clearPreview);
      });
      // The dive's breath gauge previews a grab or a scout (§41.10).
      UI.root.querySelectorAll("[data-cost-breath]").forEach(function (el) {
        var on = function () {
          var pips = UI.root.querySelectorAll(".breath i.on");
          if (pips.length) pips[pips.length - 1].classList.add("prev");
        };
        var off = function () { UI.root.querySelectorAll(".breath i.prev").forEach(function (p) { p.classList.remove("prev"); }); };
        el.addEventListener("mouseenter", on); el.addEventListener("focus", on);
        el.addEventListener("mouseleave", off); el.addEventListener("blur", off);
      });
    }
    // Take all on a prize's cargo (#35): every stepper to its top.
    UI.root.querySelectorAll("[data-takeall]").forEach(function (b) {
      b.addEventListener("click", function () {
        b.dataset.takeall.split(" ").forEach(function (id) { var box = document.getElementById(id); if (box) box.value = box.max; });
        refreshTotals();
      });
    });
    // The rows of the prize screen open one at a time (build 0.14, PR 6).
    UI.root.querySelectorAll("[data-prow]").forEach(function (b) {
      b.addEventListener("click", function () {
        var mine = b.parentNode, open = !mine.classList.contains("open");
        UI.root.querySelectorAll(".prow").forEach(function (w) { var on = w === mine && open; w.classList.toggle("open", on); w.querySelector(".prowh").setAttribute("aria-expanded", on); });
        UI.prow = open ? { id: mine.dataset.prize, key: b.dataset.prow } : null;
      });
    });
    // The italic line under a choice picks it too (the author's phone notes).
    UI.root.querySelectorAll(".choice .meta:not(.lock)").forEach(function (m) {
      var pick = m.parentNode.querySelector(".pick");
      if (!pick || pick.disabled) return;
      m.classList.add("tappable");
      m.addEventListener("click", function (ev) { if (!ev.target.closest(".tip")) pick.click(); });
    });
    // Clicks inside a menu panel don't close it.
    UI.root.querySelectorAll("[data-stop]").forEach(function (p) { p.addEventListener("click", function (ev) { ev.stopPropagation(); }); });
    // The prize screen's hull choice moves the hold bar (A7).
    UI.root.querySelectorAll('input[type="radio"]').forEach(function (r) { r.addEventListener("change", refreshTotals); });
    UI.root.querySelectorAll(".hofficer").forEach(function (r) { r.addEventListener("change", refreshTotals); });
    // Collapsed cards remember being open across redraws (A12, B46).
    UI.root.querySelectorAll("details[data-keep]").forEach(function (d) { d.addEventListener("toggle", function () { keepOpen[d.dataset.keep] = d.open; }); });
    refreshTotals();
  }
  var keepOpen = (UI.keepOpen = {});

  // The height of what's painted behind the page on a phone (css --tall): the
  // whole screen's, read again only when the phone is turned, so scrolling can
  // never change it.
  var heldWidth = 0;
  function holdHeight() {
    var w = document.documentElement.clientWidth, st = document.documentElement.style;
    if (w === heldWidth) return;
    heldWidth = w;
    if (w <= 1080 && (w <= 760 || globalThis.matchMedia("(hover: none)").matches)) st.setProperty("--tall", Math.max(globalThis.screen.height || 0, globalThis.innerHeight) + "px");
    else st.removeProperty("--tall");
  }

  function start(rootEl) {
    UI.root = rootEl;
    holdHeight();
    globalThis.addEventListener("resize", holdHeight);
    startRunLog();
    watchPictures(document);
    // A refresh in the middle of a game goes straight back to it (Playtest
    // Pins 0.13, 2-2); a new visit still opens on the title.
    if (playing()) { var back = PC.state.loadFromBrowser(); if (back) UI.setState(back); }
    draw();
  }
  // This tab's own note that a game is on: it lasts through a refresh and goes with the tab.
  var PLAYING = "pirate-playing";
  function playing() { try { return globalThis.sessionStorage.getItem(PLAYING) === "1"; } catch (e) { return false; } }
  function notePlaying() { try { if (state) globalThis.sessionStorage.setItem(PLAYING, "1"); else globalThis.sessionStorage.removeItem(PLAYING); } catch (e) { /* storage blocked */ } }

  // The run log (Playtest Pins 0.9, PR A): it records from the moment the
  // game opens. Errors, failed pictures and console errors go in too, so a
  // playtest's bug comes with its trail.
  function startRunLog() {
    var RL = PC.runlog;
    if (!RL || typeof globalThis.addEventListener !== "function") return;
    RL.start();
    RL.note("Game opened · " + BUILD);
    globalThis.addEventListener("error", function (ev) {
      var t = ev && ev.target;
      if (t && t.tagName === "IMG") { RL.error("A picture failed to load: " + (t.getAttribute("alt") || "") + " · " + String(t.getAttribute("src") || "").slice(0, 80)); RL.save(); return; }
      RL.error((ev.message || "error") + (ev.filename ? " at " + ev.filename.split("/").pop() + ":" + ev.lineno : "") + (ev.error && ev.error.stack ? "\n" + ev.error.stack : "")); RL.save();
    }, true);
    globalThis.addEventListener("unhandledrejection", function (ev) { RL.error("Unhandled: " + (ev.reason && ev.reason.stack || ev.reason)); RL.save(); });
    var ce = console.error;
    console.error = function () {
      try { RL.error(Array.prototype.map.call(arguments, function (a) { return a && a.stack ? a.stack : String(a); }).join(" ")); RL.save(); } catch (e) { /* never let the log break the game */ }
      return ce.apply(console, arguments);
    };
  }

  function downloadRunLog() {
    var text = PC.runlog.exportText(state, BUILD);
    try {
      var blob = new Blob([text], { type: "text/plain" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "pirate-chronicle-run-log-" + (state && state.world ? state.world.seed : "none") + ".txt";
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 0);
      toast("Run log downloaded. Attach it in the playtest chat. (If nothing appeared, use Copy instead.)");
    } catch (e) { toast("Downloads are blocked here. Use Copy instead."); }
  }
  function copyRunLog() {
    var text = PC.runlog.exportText(state, BUILD);
    try { globalThis.navigator.clipboard.writeText(text).then(function () { toast("Run log copied. Paste it into the playtest chat."); }, function () { toast("Copying is blocked here. Use Export instead."); }); }
    catch (e) { toast("Copying is blocked here. Use Export instead."); }
  }

  // ---- What the buttons do ----

  UI.handle({
    "continue": function () { UI.setState(PC.state.loadFromBrowser()); UI.menu = null; },
    "new": function () {
      if (PC.state.loadFromBrowser()) { dialog = "confirmnew"; return; }
      UI.handlers.newconfirmed();
    },
    "newconfirmed": function () {
      dialog = null; UI.menu = null;
      UI.prologue = { kind: "opening" };
    },
    // Quick start lives in Developer and warns before it replaces a save (§41.2).
    "quickask": function () {
      if (PC.state.loadFromBrowser()) { dialog = "confirmquick"; return; }
      UI.handlers.quickstart();
    },
    "quickstart": function () {
      dialog = null; UI.menu = null;
      // Quick start brings the test mentor, Jesse Dew (Playtest Pins 0.8, #3).
      UI.setState(PC.state.newGame(Object.assign({}, PC.data.testCaptain, { officers: [PC.data.testMentor] })));
      if (PC.runlog) PC.runlog.newRun(state);
      PC.state.addLog(state, "— Spring 1754 begins. —");
    },
    // The recovery screen's way out.
    "recover-go": function () {
      PC.state.repair(state, true);
      if (PC.runlog) PC.runlog.note("Recovered: back to " + (state.location ? state.location.node : "the title") + ".");
      if (!state.location) { UI.setState(null); return; }
      toast("Back on your feet, Captain.");
    },
    "quit": function () { UI.setState(null); UI.creating = false; UI.menu = null; },
    // The end of the prototype (R5).
    "endproto": function (el) {
      UI.menu = null;
      if (state.ap.left > 0 && confirmFirst(el, "End the prototype?", "You still have " + plural(state.ap.left, "action") + " this season. End the run here?")) return;
      UI.menu = null; PC.summary.end(state, "stopped");
    },
    "export": function () { dialog = "export"; },
    "import": function () { dialog = "import"; },
    "closedialog": function () { dialog = null; },
    "download": downloadSave,
    "runlogexport": downloadRunLog,
    "runlogcopy": copyRunLog,
    "runlogclear": function () { PC.runlog.clear(); toast("Run log cleared."); },
    "copy": copySave,
    "pickfile": pickSaveFile,
    "loadpasted": function () { var t = document.querySelector(".pastebox").value; if (t.trim()) loadSaveText(t); else toast("Paste a save first."); },
  });

  // For the files after this one.
  Object.assign(UI, { draw: draw, frame: frame, wire: wire, keepOpen: keepOpen, dialogHtml: dialogHtml });
  UI.start = start;
})();
