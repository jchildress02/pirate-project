/* Pirate Chronicle — drawing the screen: the Developer panel.
 *
 * Everything behind the Developer switch.
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});
  var UI = PC.ui;
  var state; UI.follow(function (s) { state = s; });
  var esc = UI.esc, N = UI.N, devReadout = UI.devReadout, gold = UI.gold, toast = UI.toast, seasonTurn = UI.seasonTurn;


  // A Developer test battle (M10 PR 2-3): the muster and the battle as the
  // setpiece will run them, from this captain's crew; nothing comes back.
  function startTestBattle(opts) {
    PC.landgame.begin(state, { dev: true, id: "test", side: opts.plan === "navy" ? "navy" : "pirate", plan: opts.plan, freddy: opts.freddy, brother: opts.brother,
      prep: opts.plan === "hold" || opts.plan === "storm" ? "guns" : "muskets", readWeather: opts.plan === "storm" ? "clean" : "partial" });
  }
  UI.devFreeSail = false;
  UI.devForce = null; // the Developer panel's next sighting (Milestone 5)

  // ---- Developer (§41.12): hidden unless Developer mode is on ----

  function logBySeason() {
    var groups = [];
    state.log.forEach(function (l) {
      var m = /^— (.+) begins\. —$/.exec(l);
      if (m || !groups.length) groups.push({ title: m ? m[1] : "Before", lines: [] });
      if (!m) groups[groups.length - 1].lines.push(l.trim());
    });
    return groups.reverse().map(function (g) { return "<p><b>" + esc(g.title) + "</b></p>" + (g.lines.length ? '<ul class="small">' + g.lines.reverse().map(function (l) { return "<li>" + esc(l) + "</li>"; }).join("") + "</ul>" : '<p class="note">Nothing yet.</p>'); }).join("");
  }
  function menuDev() {
    var v = PC.validate(state);
    var list = function (arr) { return arr.length ? '<ul class="small">' + arr.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>" : '<p class="note">None.</p>'; };
    var grp = function (t, body) { return '<div class="devgroup"><span class="sc">' + t + "</span>" + body + "</div>"; };
    var b = function (a, t, extra) { return '<button class="secondary" data-act="' + a + '"' + (extra || "") + ">" + t + "</button>"; };
    var here = state.location ? N().nodeData(N().here(state)) : null;
    return "<h2>Developer</h2>" + '<div class="devgrid">' +
      grp("Display", '<label class="tog"><input type="checkbox" data-act="toggledice"' + (state.settings.showDice ? " checked" : "") + "> Show the dice on results</label>" +
        '<label class="tog"><input type="checkbox" data-act="togglegender"' + (state.captain.gender === "f" ? " checked" : "") + "> Woman captain (tests the pronoun swap)</label>") +
      grp("Time", '<div class="actions">' + b("addap", "+1 action") + b("fillap", "Top up actions") + b("devnewseason", "End the season now") + b("tohub", "Back to the town menu") + "</div>" +
        (state.location ? '<p class="small">Skip to (every turn runs; a Winter on the way is held, no split): ' + PC.state.SEASONS.map(function (n, i) { return b("devskipto", n, ' data-season="' + i + '"'); }).join("") + "</p>" : "")) +
      (state.location ? grp("Milestone 7", '<label class="tog"><input type="checkbox" data-act="devfreesail"' + (UI.devFreeSail ? " checked" : "") + "> Sail anywhere live at 0 actions</label>" +
 '<p class="small">Force the next voyage event: <select class="devevent">' + Object.keys(PC.voyageEvents ? (function () { PC.voyageEvents.byId("x"); return PC.voyageEvents.all(); })() : {}).sort().map(function (id) {
          return '<option value="' + esc(id) + '">' + esc(id + (PC.voyageEvents.isWritten(PC.voyageEvents.byId(id)) ? "" : " (placeholder)")) + "</option>"; }).join("") + "</select> " + b("devevent", "Force") +
          (state.flags.devForceEvent ? ' <span class="note">Next: ' + esc(state.flags.devForceEvent) + "</span>" : "") + "</p>" +
        '<p class="small">This season\'s outlook: ' + ["north", "south"].map(function (z) { return (z === "north" ? "North " : " · South ") + ["Fair", "Unsettled", "Foul"].map(function (o) {
          return '<button class="' + (PC.weather.outlook(state, z) === o ? "primary" : "secondary") + '" data-act="devoutlook" data-zone="' + z + '" data-o="' + o + '">' + o + "</button>"; }).join(""); }).join("") + "</p>" +
        '<div class="small">The last voyage\'s slots:' + devReadout() + "</div>" +
        '<p class="small">Avalon Standing (' + (state.meters.standing.avalon || 0) + "): " + [-75, -45, 0, 25].map(function (v) { return b("devstanding", String(v), ' data-f="avalon" data-v="' + v + '"'); }).join("") + "</p>" +
        // Milestone 8: the letter and Key's regard (hidden in play).
        '<p class="small">Key\'s letter: ' + (PC.letters.letter(state) ? "held " + b("devletter", "Take it away", ' data-on="0"') : "none " + b("devletter", "Give it", ' data-on="1"')) +
        " · Key's regard (" + (state.regard && state.regard.key ? state.regard.key.v + ", " + PC.letters.band(state, "key") : "unmet") + "): " + [-5, -2, 0, 2, 4].map(function (v) { return b("devregard", String(v), ' data-v="' + v + '"'); }).join("") + "</p>") : "") +
      (state.location ? grp("Money and cargo", '<div class="actions">' + b("devgold", "+500 crew gold") + b("devpurse", "+500 purse") + b("devtreasure", "+10 clean treasure", ' data-dirty="0"') +
        b("devtreasure", "+10 dirty treasure", ' data-dirty="1"') + b("devdamage", "Damage the hull (−5)") + b("devarrive", "The arrival popup (back from a hunt, 4 wounded)") + "</div>" +
        // M10 PR 1: the stash and holdings' risks.
        '<p class="small">Set stash: <select class="devstashnode">' + Object.keys(PC.data.nodes).filter(function (id) { return PC.stash.isPort(id); }).map(function (id) {
          return '<option value="' + esc(id) + '"' + (id === N().here(state) ? " selected" : "") + ">" + esc(PC.data.nodes[id].name) + "</option>"; }).join("") + '</select> <input class="devstashgold" type="number" min="0" step="100" value="' + (PC.stash.gold(state) || 1000) + '" style="width:7em"> ' +
          b("devstash", "Set") + (PC.stash.gold(state) ? ' <span class="note">Now: ' + gold(PC.stash.gold(state)) + " at " + esc(PC.world.placeName(PC.stash.nodeOf(state))) + "</span>" : "") + "</p>" +
        '<p class="small">Holdings here: ' + b("devraid", "Raid the town (destroy them)") + b("devcontrol", "Change control to Avalon", ' data-f="avalon"') + "</p>") : "") +
      (state.location && PC.uiLand ? grp("Land battle (test)", '<p class="small">Plan: <select class="devlbplan">' +
        [["hold", "Hold the beach"], ["storm", "Storm plan (beach)"], ["ambush", "Ambush (woods)"], ["feigned", "Feigned retreat (woods)"], ["navy", "Key's side (beach)"]].map(function (o) { return '<option value="' + o[0] + '">' + o[1] + "</option>"; }).join("") +
        '</select> <label><input type="checkbox" class="devlbfreddy" checked> Freddy</label> <label><input type="checkbox" class="devlbbrother"> Your brother</label> ' + b("devlandbattle", "Fight it") + "</p>" +
        '<p class="note">Your own crew, officers and skills, through the muster. A test only: nothing comes back to your save.</p>') : "") +
      (state.location && !state.minigame && PC.seaScript ? grp("Sea setpiece (test)", '<p class="small"><select class="devrgmode"><option value="1A">The Rearguard (1A)</option><option value="1B">Outrun the fleet (1B)</option></select> ' +
        '<label><input type="checkbox" class="devrgfreddy"> Freddy</label> <label><input type="checkbox" class="devrgbrother"> Your brother</label> ' + b("devrearguard", "Fight it") + "</p>" +
        '<p class="note">Your own ship and crew. A test only: your ship and crew are put back after, and nothing else is written.</p>') : "") +
      (state.location ? grp("Story", (PC.devtools && PC.devtools.skipQuests ? '<div class="actions">' + b("devskip", "Skip the mandatory quests") + "</div>" : "") +
        '<p class="small">Loss variant: ' + ["A", "B", "C"].map(function (x) { return '<button class="' + (state.captain.loss === x ? "primary" : "secondary") + '" data-act="devloss" data-loss="' + x + '">' + x + "</button>"; }).join(" ") +
        " · Frisian posture: " + PC.state.POSTURES.map(function (p) { return '<button class="' + (state.world.posture === p ? "primary" : "secondary") + '" data-act="devposture" data-posture="' + p + '">' + p + "</button>"; }).join(" ") + "</p>" +
        '<p class="small">Jump to a scene: <select class="devscene">' + PC.devtools.jumpable().map(function (id) {
          return '<option value="' + esc(id) + '">' + esc(id) + "</option>";
        }).join("") + "</select> " + b("devjump", "Go") + "</p>" +
        '<div class="actions">' + b("devnorfolk", "Arrive at Norfolk (first visit)") + "</div>" +
        // Milestone 8, PR 6: imprisonment.
        '<p class="small">Jail at Norfolk, ship in port: ' + ["Held", "Imprisoned", "Condemned"].map(function (c) { return b("devjail", c, ' data-charge="' + c + '"'); }).join("") +
        " · Taken at sea by: " + ["Avalon", "Frisia", "Pirate"].map(function (f) { return b("devcaptured", f, ' data-flag="' + f + '"'); }).join("") +
        " · " + b("devsecret", "Make Bobby a secret") + (state.jail ? " · " + b("devclock", "Fill the escape points") + b("devtrial", "Skip to the trial") : "") + "</p>") : "") +
      (state.location ? grp("The hunt", '<p class="small">Next sighting: ' + b("devforce", "Avalon hunter", ' data-kind="hunter" data-flag="Avalon"') + b("devforce", "Two Avalon hunters", ' data-kind="hunter" data-flag="Avalon" data-pair="1"') + b("devforce", "Frisian hunter", ' data-kind="hunter" data-flag="Frisia"') +
        b("devforce", "Sicilian hunter", ' data-kind="hunter" data-flag="Sicily"') + b("devforce", "French hunter", ' data-kind="hunter" data-flag="France"') + b("devforce", "Convoy", ' data-kind="convoy"') +
        b("devforce", "Escorted merchant", ' data-kind="escort"') + b("devforce", "Warship", ' data-kind="warship"') + b("devforce", "Pirate sloop", ' data-kind="ship" data-flag="Pirate" data-cls="Sloop"') + "</p>" +
        '<p class="small">Add a fleet ship (generated officer-captain): ' + ["Sloop", "Schooner", "Brigantine", "Brig"].map(function (c) { return b("devfleet", c, ' data-cls="' + c + '"'); }).join("") + "</p>" +
        // P8: the crew's hidden numbers.
        '<p class="small">Crew: morale ' + state.crew.morale + " (" + esc(PC.crew.band(state.crew.morale)) + ") · Pressure " + (state.crew.pressure || 0) + " of 5 (mutiny fires at 4 on departure, 5 at season end; not built yet) · set Pressure: " +
          [0, 2, 3, 4, 5].map(function (v) { return b("devpressure", String(v), ' data-v="' + v + '"'); }).join("") + " " + b("devmutiny", "Fire a mutiny now") + " " + b("devbounties", "Open the bounty board (skip A Wanted Man)") + " " + b("devfreddy", "Freddy: assign him and hear his rumor") + "</p>" +
        '<p class="small">Avalon Heat: ' + [0, 25, 55, 85].map(function (h) { return b("devheat", String(h), ' data-f="avalon" data-v="' + h + '"'); }).join("") + " · Frisian Heat: " + [0, 55, 85].map(function (h) { return b("devheat", String(h), ' data-f="frisia" data-v="' + h + '"'); }).join("") +
        " · " + b("devfullcrew", "Full crew, guns and hull") + "</p>") : "") +
      grp("Run log", '<p class="small">Every choice, roll (with its seed), screen and change this run, and any error: ' + (PC.runlog ? PC.runlog.count() : 0) + " entries. Export it and attach the file in the playtest chat.</p>" +
        '<div class="actions">' + b("runlogexport", "Export the run log") + b("runlogcopy", "Copy it") + b("runlogclear", "Clear it") + "</div>") +
      // The Log (2-4): what the Journal used to show, by season, newest first.
      grp("The log", '<details data-keep="dev-log"><summary class="small">' + state.log.length + " lines</summary>" + logBySeason() + "</details>") +
      grp("Start", '<div class="actions">' + b("quickask", "Quick start with the test captain") + "</div>") +
      grp("Info", '<p class="small">World seed ' + esc(state.world.seed) + " · save version " + state.saveVersion + "</p>" +
        (here ? '<details data-keep="dev-people"><summary class="small">' + esc(here.name || here.title || "") + "'s people this world</summary><p class=\"small\">" + (here.slots || []).map(function (sl) {
          // Fixed Named NPCs (Horace, Christoph) live in PC.data.npcs, not state.generated (Bug Log B2).
          var g = state.generated[sl.id] || (PC.data.npcs || {})[sl.id];
          if (!g) return esc(sl.label + ": (none)");
          var full = g.full || [g.first, g.last].filter(Boolean).join(" ");
          return esc(sl.label + ": " + full + " (" + (g.gender === "f" ? "woman" : "man") + (g.age ? ", " + g.age : "") + "; " + (g.traits || []).join(", ") + ")" + (sl.fixed ? " · Named" : "")); }).join(" · ") + "</p></details>" : "") +
        "<p><b>Content check: errors</b></p>" + list(v.errors) +
        // The warnings are notes for Claude, about a hundred of them: folded away (Playtest Pins 0.13, 2-22).
        (v.warnings.length ? '<details data-keep="dev-warnings"><summary class="small">' + v.warnings.length + " warnings (notes for Claude)</summary>" + list(v.warnings) + "</details>" : "")) + "</div>";
  }

  // ---- What the buttons do ----

  UI.handle({
    "devclock": function () { PC.devtools.fillClock(state); },
    "devtrial": function () { PC.devtools.toTrial(state); },
    "toggledice": function () { state.settings.showDice = !state.settings.showDice; },
    "togglegender": function () { state.captain.gender = state.captain.gender === "f" ? "m" : "f"; },
    "addap": function () { state.ap.left = Math.min(state.ap.max, state.ap.left + 1); },
    "tohub": function () {
      if (state.location) { state.current = { screen: "node" }; state.location.place = null; }
      else state.current = { screen: "hub", hubId: PC.data.testStart.hub };
      UI.menu = null;
    },
    "fillap": function () { state.ap.left = state.ap.max; },
    "devgold": function () { state.money.crew += 500; },
    "devpurse": function () { state.money.purse += 500; },
    "devrearguard": function () {
      UI.mgMark = 0;
      PC.seaScript.start(state, { mode: document.querySelector(".devrgmode").value, freddy: document.querySelector(".devrgfreddy").checked, brother: document.querySelector(".devrgbrother").checked, dev: true });
      UI.menu = null;
    },
    "devlandbattle": function () {
      startTestBattle({ plan: document.querySelector(".devlbplan").value, freddy: document.querySelector(".devlbfreddy").checked, brother: document.querySelector(".devlbbrother").checked });
      UI.menu = null;
    },
    "devstash": function () { PC.devtools.setStash(state, document.querySelector(".devstashnode").value, document.querySelector(".devstashgold").value); toast("Stash set"); },
    "devraid": function () { var r = PC.devtools.raidHere(state); toast(r.destroyed.length ? "Destroyed: " + r.destroyed.join(", ") : "No holdings here"); },
    "devcontrol": function (el) { var r = PC.devtools.controlHere(state, el.dataset.f); toast("Kept " + r.kept.length + " · to settle " + r.pending.length + " · seized " + r.seized.length); },
    "devtreasure": function (el) { state.cargo.treasure[el.dataset.dirty === "1" ? "dirty" : "clean"] += 10; },
    "devdamage": function () { state.ship.hull = Math.max(1, state.ship.hull - 5); },
    "devskip": function () { var r = PC.devtools.skipQuests(state); toast(r); },
    // Switch the loss variant (§12.5): the tag, the flag and the quest follow.
    "devloss": function (el) {
      var c = state.captain, v = el.dataset.loss;
      var L = PC.data.creator.LOSSES;
      L.forEach(function (l) { var i = c.tags.indexOf(l.tag); if (i >= 0) c.tags.splice(i, 1); delete state.flags["loss_" + l.id.toLowerCase()]; });
      c.loss = v;
      c.tags.splice(1, 0, L.filter(function (l) { return l.id === v; })[0].tag);
      state.flags["loss_" + v.toLowerCase()] = true;
      PC.quests.record(state, "what_was_lost").variant = v;
    },
    "devposture": function (el) { state.world.posture = el.dataset.posture; },
    // The hunt's Developer tools (Milestone 5 plan, §2C).
    "devforce": function (el) {
      var f = { kind: el.dataset.kind, flag: el.dataset.flag || null, cls: el.dataset.cls || null, pair: el.dataset.kind === "hunter" ? !!el.dataset.pair : null };
      if (state.minigame && state.minigame.kind === "hunt") { state.minigame.force = f; toast("The next batch starts with that ship."); }
      else { UI.devForce = f; toast("Your next hunt starts with that ship."); }
    },
    "devfleet": function (el) { var r = PC.hunt.devFleetShip(state, el.dataset.cls); toast("A " + r.ship + " joins your fleet under " + r.officer + "."); },
    "devheat": function (el) { state.meters.heat[el.dataset.f] = Number(el.dataset.v); },
    "devjail": function (el) { PC.devtools.jail(state, el.dataset.charge); UI.menu = null; },
    "devcaptured": function (el) { PC.devtools.captured(state, el.dataset.flag); UI.menu = null; },
    "devsecret": function () { state.flags.fenceUsed_bobby = true; },
    "devfreddy": function () { state.flags.a_wanted_man_assigned = true; state.flags.admiralty_board_open = true; PC.wanted.heardRumor(state); toast("Freddy Fearless is in the next hunt batch on the Hatteras Banks."); },
    "devbounties": function () { var n = PC.bounties.devOpen(state); toast(n.length ? n.length + " notices posted on the Norfolk board." : "The board is open; no new notices this season."); },
    "devmutiny": function () { UI.menu = null; PC.mutiny.devFire(state); },
    "devpressure": function (el) { state.crew.pressure = Number(el.dataset.v); if (state.crew.pressure < 3) state.crew.qmWarned = false; },
    "devfullcrew": function () { var add = state.ship.crewMax - state.crew.count - (state.crew.wounded || 0); if (add > 0) PC.crew.addHands(state, "Able", add); state.ship.hull = state.ship.hullMax; state.ship.guns = state.ship.gunsMax; },
    "devjump": function () {
      PC.devtools.jumpTo(state, document.querySelector(".devscene").value);
      UI.menu = null;
    },
    "devnorfolk": function () { UI.menu = null; PC.devtools.arriveNorfolkFirst(state); },
    "devnewseason": function () {
      UI.menu = null;
      if (!state.location) { PC.scenes.endSeason(state); return; }
      if (state.split) PC.world.finishSplit(state);
      seasonTurn(PC.world.endSeason(state));
    },
    "devskipto": function (el) { UI.menu = null; if (!state.location) return; var o = PC.world.devSkipTo(state, Number(el.dataset.season)); if (o) seasonTurn(o); },
    "devevent": function () { var sel = document.querySelector(".devevent"); if (sel) state.flags.devForceEvent = sel.value; },
    "devoutlook": function (el) {
      var w = state.world, st = PC.state.stamp(state);
      if (!w.devOutlook || w.devOutlook.stamp !== st) w.devOutlook = { stamp: st };
      w.devOutlook[el.dataset.zone] = el.dataset.o;
    },
    "devfreesail": function () { UI.devFreeSail = !UI.devFreeSail; },
    "devletter": function (el) { if (el.dataset.on === "1") PC.letters.take(state, "key", { force: true }); else PC.letters.giveUp(state); },
    "devregard": function (el) { PC.letters.meet(state, "key"); state.regard.key.v = Number(el.dataset.v); },
    "devstanding": function (el) { state.meters.standing[el.dataset.f] = Number(el.dataset.v); },
    "devarrive": function () {
      var n = Math.min(4, state.crew.tiers.Green || 0);
      if (n) { PC.crew.removeHands(state, "Green", n); state.crew.wounded += n; }
      PC.node.arrive(state, PC.node.here(state), { fromHunt: true });
      UI.menu = null;
    },
  });

  // For the files after this one.
  Object.assign(UI, { menuDev: menuDev });
})();
