/* Pirate Chronicle — drawing the screen: the menus.
 *
 * Ship, Captain, Journal, Rumors, officers, settings, and the popup.
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});
  var UI = PC.ui;
  var state; UI.follow(function (s) { state = s; });
  var esc = UI.esc, sayFor = UI.sayFor, aboard = UI.aboard, officerFace = UI.officerFace, inline = UI.inline,
    prose = UI.prose, tierWord = UI.tierWord, TIER_TIP = UI.TIER_TIP, plural = UI.plural, lrow = UI.lrow,
    gold = UI.gold, opts = UI.opts, opt = UI.opt, apText = UI.apText, qstep = UI.qstep, totalSlot = UI.totalSlot,
    val = UI.val, holdBarHtml = UI.holdBarHtml, holdNow = UI.holdNow, dirtyName = UI.dirtyName,
    shipArtHtml = UI.shipArtHtml, officerRole = UI.officerRole, relWord = UI.relWord, sil = UI.sil,
    holdBar = UI.holdBar, STORES = UI.STORES, OUTCOME = UI.OUTCOME, ic = UI.ic, settings = UI.settings,
    signed = UI.signed, CARET = UI.CARET, assetUrl = UI.assetUrl, aOrAn = UI.aOrAn, foodWords = UI.foodWords,
    seaTime = UI.seaTime, meters = UI.meters, alliesBlock = UI.alliesBlock, seal = UI.seal, N = UI.N,
    chips = UI.chips, say = UI.say, textChip = UI.textChip, moraleChip = UI.moraleChip, qty = UI.qty,
    goldChip = UI.goldChip, DIVIDER = UI.DIVIDER, toast = UI.toast, saveSettings = UI.saveSettings;


  // ---- The Ship (§41.11) ----

  // The overhaul's five pages. "officers" (an old save's tab) opens the crew's page; "cargo" is The Ship.
  var SHIP_TABS = [["crew", "Crew & Officers", "Crew"], ["cargo", "The Ship"], ["fleet", "Fleet"], ["articles", "Articles"], ["cabin", "Your Cabin", "Cabin"]];
  function tabRow(tabs, on, act) {
    return '<nav class="mtabs">' + tabs.map(function (t) { return '<button class="mtab' + (t[0] === on ? " on" : "") + '" data-act="' + act + '" data-tab="' + t[0] + '"' + (t[0] === on ? ' aria-current="true"' : "") + ">" + (t[2] ? '<span class="tl">' + esc(t[1]) + '</span><span class="ts">' + esc(t[2]) + "</span>" : esc(t[1])) + "</button>"; }).join("") + "</nav>";
  }
  // The diamond pips a stat is shown in (four, or as many as he has).
  function statPips(n) { var o = ""; for (var i = 0; i < Math.max(4, n); i++) o += '<i class="spip' + (i < n ? " on" : "") + '"></i>'; return '<span class="spips" title="' + n + '">' + o + "</span>"; }

  // The Ship as a menu over any screen (A1, B27). In a battle it can be
  // read but nothing changes; away from port (a scene, a minigame, the
  // hunt) the actions that cost an action wait for port; the free ones
  // work (A3: free whenever no battle is being fought).
  function inBattle() { var g = state.minigame; return !!(g && state.current.screen === "minigame" && g.kind === "hunt" && g.phase === "battle"); }
  function shipLock(costsAP) {
    if (!state.location) return "Only in port";
    if (inBattle()) return "Not during a battle";
    if (costsAP && state.current.screen !== "node") return "Only in port";
    return null;
  }
  function lockAttr(lock) { return lock ? ' disabled title="' + esc(lock) + '"' : ""; }
  function menuShip() {
    if (!state.location) return "<h2>The Ship</h2><p class=\"note\">Only in port.</p>";
    if (state.shipless || state.jail) return "<h2>The Ship</h2><p class=\"note\">" + (state.jail ? "You're in no position to give orders." : "You have no ship.") + "</p>";
    var lock = shipLock(false);
    return "<h2>" + esc(state.ship.name) + "</h2>" + '<p class="msub">Your ' + esc(state.ship.type.toLowerCase()) +
      (lock ? " · " + esc(lock) + ": you can look, but nothing changes." : state.current.screen !== "node" ? " · Away from port: what takes an action waits until you're back." : "") + "</p>" + shipMenu();
  }

  function shipMenu() {
    var tab = state.location.tab || (state.articles ? "crew" : "articles");
    if (tab === "officers") tab = "crew";
    return tabRow(SHIP_TABS, tab, "shiptab") + '<div class="mpage mp-' + tab + '">' + barkHtml() + sayFor("ship") + ({ articles: articlesTab, crew: crewTab, fleet: fleetTab, cargo: cargoTab, cabin: cabinTab })[tab]() + "</div>";
  }

  // An officer's bark: a small card in the corner of the screen (§38.6).
  function barkHtml() {
    var b = state.location && state.location.bark;
    if (!b) return "";
    var o = aboard().filter(function (x) { return x.id === b.id; })[0];
    if (!o) return "";
    return '<div class="bark" style="position:relative;right:auto;top:auto;width:auto;max-width:560px;margin:4px 0 12px">' + officerFace(o, 34, 50) +
      "<div><b style=\"font-weight:normal\">" + esc(o.first) + ":</b> " + inline(b.line) + "</div></div>";
  }

  UI.articleDraft = null;
  var PURPOSE = { share: "Your cut of every haul.", officers: "What your officers and fleet captains take.", compensation: "What the maimed and the dismissed are paid.",
    quarter: "Whether captives may be executed.", discipline: "How hard you may drive the crew.", quarrels: "How feuds between officers are settled.", chest: "Where a prize's ship's chest goes." };

  function greedWord(n) { return n == null ? "" : n < 0 ? '<span style="color:var(--good)">Generous</span>' : n > 0 ? '<span style="color:var(--bad)">Harsh</span>' : "Fair"; }

  // The Greed gauge: a needle across Generous · Fair · Harsh · Cruel.
  function greedGauge(g) {
    var R = PC.data.articles.REPUTATION;
    var lo = -4, bands = R.map(function (r, i) { var from = i ? R[i - 1].max + 1 : lo; return { name: r.name, from: from, to: Math.min(r.max, 9) }; });
    var bi = 0; bands.forEach(function (b, i) { if (g >= b.from) bi = i; });
    var b = bands[bi], frac = b.to > b.from ? (Math.max(b.from, Math.min(b.to, g)) - b.from) / (b.to - b.from) : 0.5;
    var ang = Math.PI * (1 - (bi + 0.15 + 0.7 * frac) / 4);
    var cx = 120, cy = 110, r = 90;
    var arc = function (i, color) {
      var a0 = Math.PI * (1 - i / 4), a1 = Math.PI * (1 - (i + 1) / 4);
      return '<path d="M' + (cx + r * Math.cos(a0)) + " " + (cy - r * Math.sin(a0)) + " A" + r + " " + r + " 0 0 1 " + (cx + r * Math.cos(a1)) + " " + (cy - r * Math.sin(a1)) + '" stroke="' + color + '" stroke-width="16" fill="none"/>';
    };
    var lab = function (i, t) { var a = Math.PI * (1 - (i + 0.5) / 4); return '<text x="' + (cx + (r + 22) * Math.cos(a)) + '" y="' + (cy - (r + 22) * Math.sin(a) + 4) + '" text-anchor="middle" font-family="Spectral, Georgia, serif" font-size="13" fill="var(--faded)">' + t + "</text>"; };
    return '<svg viewBox="-34 0 308 130" style="width:300px;max-width:100%" role="img" aria-label="Greed: ' + esc(b.name) + '">' +
      arc(0, "var(--good)") + arc(1, "var(--rule)") + arc(2, "#a8604a") + arc(3, "var(--bad)") + lab(0, "Generous") + lab(1, "Fair") + lab(2, "Harsh") + lab(3, "Cruel") +
      '<line x1="' + cx + '" y1="' + cy + '" x2="' + (cx + (r - 8) * Math.cos(ang)) + '" y2="' + (cy - (r - 8) * Math.sin(ang)) + '" stroke="var(--ink)" stroke-width="3" stroke-linecap="round"/><circle cx="' + cx + '" cy="' + cy + '" r="6" fill="var(--accent)"/></svg>';
  }

  function articlesTab() {
    var A = PC.data.articles;
    var signed_ = !!state.articles;
    var terms = signed_ ? state.articles.terms : (UI.articleDraft = UI.articleDraft || PC.articles.defaults());
    var g = signed_ ? state.articles.greed : PC.articles.greed(terms);
    var rd = PC.articles.readingFor(g), rep = PC.articles.reputation(g);
    var html = signed_ ? '<p class="small">Signed ' + esc(PC.state.SEASONS[state.articles.signed.season]) + " " + state.articles.signed.year + ".</p>" + sayFor("ship:articles") :
      '<div class="prose dropcap">' + prose(PC.data.firstSigning) + "</div>" +
      '<p class="small">You set the terms; the crew holds you to every word. The Standard terms are fair. Signing costs no action.</p>';
    html += '<div class="artgrid">' + A.SLOTS.map(function (s) {
      return '<div class="svc"><h4 style="margin-bottom:0">' + esc(s.name) + '</h4><p class="note" style="margin:0 0 6px">' + esc(PURPOSE[s.id] || "") +
        (s.noGreed ? " No Greed · change any time." : "") + '</p><div class="opts">' + s.options.map(function (o) {
          var on = terms[s.id] === o.id;
          var c = signed_ && !on ? PC.articles.amendCheck(state, s.id, o.id) : null;
          if (c && c.ok && shipLock(false)) c = { ok: false, why: shipLock(false) };
          var tip = o.greed != null ? "Greed " + (o.greed > 0 ? "+" : "") + o.greed : "";
          return '<button class="opt' + (on ? " on" : "") + '"' + (signed_ && (on || !c.ok) ? " disabled" : "") + ' title="' + esc(tip) + '" data-act="' + (signed_ ? "artamend" : "artpick") + '" data-slot="' + s.id + '" data-opt="' + o.id + '">' +
            "<b>" + esc(o.label) + (o.id === "no_quarter" ? ' <span class="rel">tag: No Quarter</span>' : "") + "</b>" +
            '<span class="small">' + esc(o.text) + (s.noGreed ? "" : " · " + greedWord(o.greed)) + (c && c.ok && c.morale ? " · +" + c.morale + " morale" : "") + "</span>" +
            (c && !c.ok ? '<span class="small lock">' + esc(c.why) + "</span>" : "") + "</button>";
        }).join("") + "</div></div>";
    }).join("") + "</div>";
    var check = !signed_ && rd.dr != null ? PC.checks.assess(state, { type: "Pirate Code", dr: rd.dr }) : null;
    html += '<div class="svc" style="display:flex;gap:20px;flex-wrap:wrap;align-items:center">' + greedGauge(g) + '<div style="flex:1;min-width:220px"><p class="sc" style="margin:0">Greed: ' + esc(rep.name) + "</p>" +
      '<ul class="small" style="padding-left:1.1em;margin:4px 0">' +
      "<li>" + (rd.cheer ? "The crew will cheer: morale +" + rd.cheer + "." : rd.dr == null ? "The crew will accept these terms." : "Terms this harsh have to be read out to the crew: a Pirate Code check.") + "</li>" +
      "<li>In port: " + (rep.pool === 1 ? "word of fair terms; crew pools as usual." : "crew pools " + (rep.pool > 1 ? "+" : "−") + Math.abs(Math.round((rep.pool - 1) * 100)) + "% at every port.") + "</li>" +
      "<li>You can always loosen a term. Harder terms wait for the Winter split.</li></ul>" + "</div></div>";
    if (!signed_) {
      // The read-out is a note on Sign the Articles, not a button of its own (#18 of the build 0.9 pins).
      html += '<div class="actions"><button class="primary" data-act="artask"' + lockAttr(shipLock(false)) + '>Sign the Articles</button><button class="secondary" data-act="artreset">Reset to Standard</button></div>' +
        (check ? '<p class="note" style="margin:6px 0 0">A check follows: reading the Articles to the crew, Pirate Code (' + tierWord(check.tier) + ").</p>" : "");
    }
    return html;
  }

  function crewTab() {
    var c = state.crew, C = PC.crew, sh = state.ship;
    var colors = { Green: "var(--rule)", Able: "var(--gilt)", Seasoned: "var(--faded)", Veteran: "var(--ink)" };
    var bar = '<div class="hbar" style="height:18px;display:flex;max-width:680px">' + PC.data.economy.TIER_ORDER.map(function (t) {
      var n = c.tiers[t] || 0;
      return n ? '<i title="' + n + " " + t + '" style="position:static;display:inline-block;height:100%;width:' + (100 * n / sh.crewMax) + "%;background:" + colors[t] + '"></i>' : "";
    }).join("") + (c.wounded ? '<i title="' + c.wounded + ' wounded" style="position:static;display:inline-block;height:100%;width:' + (100 * c.wounded / sh.crewMax) + '%;background:repeating-linear-gradient(45deg,var(--bad) 0 2px,transparent 2px 5px)"></i>' : "") + "</div>";
    var food = PC.crew.food(state), num = function (label, n, sub, bar) { return '<div class="bignum"><span class="lab">' + label + "</span><b>" + n + "</b>" + (bar || "") + (sub ? '<span class="small">' + sub + "</span>" : "") + "</div>"; };
    var html = '<div class="bignums">' + num("Hands", c.count + ' <small>of ' + sh.crewMax + "</small>", c.wounded ? c.wounded + " wounded" : UI.sailWords("at least ", " to sail")) +
      num("Morale", c.morale, esc(C.band(c.morale)), '<div class="hbar"><i style="width:' + c.morale + '%;background:var(--good)"></i></div>') + num("Crew gold", gold(state.money.crew), "one share: " + gold(Math.round(C.oneShare(state)))) + num("Provisions", food, esc(state.location && PC.world.apOfFood ? UI.wholeActions(PC.world.apOfFood(state)) + " at sea" : seaTime(food))) + "</div>" +
      '<div class="lab">Officers</div>' + officersRow() + '<div class="mcols"><div>';
    html += '<div class="svc"><h4>Hands · ' + c.count + " of " + sh.crewMax + (c.wounded ? " · " + c.wounded + " wounded" : "") + "</h4>" + bar +
      '<p class="small">' + PC.data.economy.TIER_ORDER.filter(function (t) { return c.tiers[t]; }).map(function (t) { return '<span class="tip" tabindex="0" data-tip="' + esc(TIER_TIP[t]) + '">' + c.tiers[t] + " " + t + "</span>"; }).join(" · ") + "</p></div>";
    // Prisoners and captives (§17.4.4; M9 PR 3): listed together; a prisoner can be released or killed.
    var pris = PC.bounties ? PC.bounties.prisoners(state) : [];
    if (pris.length || state.captives) html += '<div class="svc"><h4>Prisoners and captives</h4>' +
      (state.captives ? '<p class="small">' + plural(state.captives, "captive") + " aboard, to be freed at a free port for a reward.</p>" : "") +
      pris.map(function (p) {
        return '<p class="small" style="margin:4px 0"><b>' + esc(p.name) + "</b> · " + (p.kind === "bounty" ? "wanted by the Admiralty: Lieutenant Howe pays the alive rate" : p.kind === "wanted" ? "the Admiral's man: bring him to the Admiralty House in Norfolk" : "a French straggler: Lieutenant Howe pays " + PC.data.bounties.STRAGGLER_REWARD) +
          ' <button class="secondary" data-act="prisrelease" data-id="' + esc(p.id) + '">Let him go</button> <button class="secondary" data-act="priskill" data-id="' + esc(p.id) + '">Kill him</button></p>';
      }).join("") + "</div>";
    html += '<table class="ledger wide">' +
      '<tr><th><span class="tip" tabindex="0" data-tip="The average worth of your hands (Green 0 to Veteran 3), less 1 in a season when raw hands are over a quarter of the crew.">Skill</span></th><td>' + C.skill(state) + (c.raw > 0.25 * c.count ? ' <span class="note">(raw hands this season: −1)</span>' : "") + "</td></tr>" +
      '<tr><th><span class="tip" tabindex="0" data-tip="How well the crew follow orders. Fed by your Quartermaster, Strict Articles and Make an Example.">Discipline</span></th><td>' + C.discipline(state) + "</td></tr>" +
      '<tr><th><span class="tip" tabindex="0" data-tip="Skill and Discipline together: what the crew adds in a fight.">Crew Rating</span></th><td>' + C.crewRating(state) + "</td></tr>" +
      lrow("Guns drilled", C.drilled(state) ? "Yes" : "No") + "</table>";
    var acts = html; html = "";
    var rallyUsed = C.usedThisSeason(state, "rally"), drillUsed = C.usedThisSeason(state, "drill");
    var ex = C.canMakeExample(state);
    html += sayFor("ship:crew") + opts([
      opt({ act: "rally", label: "Rally the crew " + apText(1), ap: 1, check: rallyUsed ? null : PC.checks.assess(state, C.rallyCheck(state)), meta: "Morale +5 on a partial, +10 on a clean result. Once a season.",
        lock: shipLock(true) || (rallyUsed ? "Done this season" : !state.ap.left ? "No actions left this season" : null) }),
      opt({ act: "drill", label: "Drill the guns " + apText(1), ap: 1, meta: C.skill(state) >= 2 ? "Your hands are already drilled." : "The crew count as drilled (+1 Gunnery) for the rest of the season. Once a season.",
        lock: shipLock(true) || (drillUsed ? "Done this season" : C.skill(state) >= 2 ? "Already drilled" : !state.ap.left ? "No actions left this season" : null) }),
      opt({ act: "example", label: "Make an example of a troublemaker", check: ex.ok ? PC.checks.assess(state, { type: "Discipline", dr: 2 }) : null,
        meta: "Once a season, only when the crew is Sullen or Mutinous. Clean: Pressure −2, Discipline +1 for the season, Dread up. Partial: Pressure −1, morale −5. Setback: morale −5.", lock: shipLock(false) || (ex.ok ? null : ex.why) }),
    ]);
    var right = html, giveMax = state.money.purse;
    html = acts;
    html += '<div class="svc"><h4>Give to the crew</h4>' + sayFor("ship:give") + '<p class="small">Move gold from your purse into crew gold: +1 morale for every ' + PC.data.meterRules.GIFT_GOLD_PER_MORALE + ' gold a head (at most +10 a gift, +15 a season).</p>' +
      // The purse beside the stepper (B33).
      (giveMax > 0 ? '<div class="buyrow"><span class="small">Your purse: <b>' + gold(state.money.purse) + "</b></span>" + qstep("q-give", Math.min(giveMax, c.count * 5 * 2), giveMax) + '<button class="secondary" data-act="give" data-for="q-give"' + lockAttr(shipLock(false)) + '>Give</button> ' +
        totalSlot(function () { var n = val("q-give"); return gold(n) + " gold · morale +" + (n > 0 ? PC.crew.giftMorale(state, n) : 0); }) + "</div>" : '<p class="note">Your purse is empty.</p>') + "</div>";
    html += '<div class="svc"><h4>Rationing</h4><p class="small">' + (c.rationing ? "On: provisions burn 25% slower, and a Ration Stores check each season sets the cost to morale." : "Off.") + "</p>" +
      '<button class="secondary" data-act="rationing"' + lockAttr(shipLock(false)) + ">" + (c.rationing ? "Lift rationing" : "Order rationing") + "</button></div>";
    return html + "</div><div>" + right + "</div></div>";
  }

  // The Fleet view (A2-A3 of the M5 playtest): every ship you hold, her
  // captain, the hands aboard and what she adds to the pooled hold. Hands
  // move between the flagship and fleet ships, free, outside a battle.
  // Rename a ship (3-23): free, in port or at sea, never in a battle.
  function renameRow(id, name) {
    var lk = shipLock(false);
    return '<details class="rename" style="margin-top:4px"><summary class="small" style="cursor:pointer;color:var(--faded)">Rename her</summary><div class="buyrow" style="margin:4px 0">' +
      '<input type="text" id="rn-' + esc(id) + '" maxlength="' + PC.crew.NAME_MAX + '" value="' + esc(name) + '" style="font:inherit;padding:4px 6px;max-width:240px">' +
      '<button class="secondary" data-act="renameship" data-ship="' + esc(id) + '"' + lockAttr(lk) + '>Rename</button></div><p class="note" style="margin:0">No "the": the log adds its own.</p></details>';
  }

  function fleetTab() {
    var fl = (state.fleet || []).filter(function (f) { return !f.out && !f.ally; });
    var cap = PC.crew.holdCapacity(state);
    var html = '<div class="mstrip">' + UI.fleetArt([{ cls: state.ship.type }].concat(fl)) + "</div>" + '<div class="svc"><h4>The hold</h4>' + holdBarHtml(holdNow()) + '<p class="small">One shared hold: every ship adds her space to the total. ' +
      PC.crew.holdByShip(state).map(function (h) { return (h.id === "flagship" ? "<i>" + esc(h.name) + "</i>" : dirtyName(h.name, h.dirty, false, true)) + " " + h.cargo; }).join(" + ") + " = " + cap + ".</p></div>";
    html += sayFor("ship:fleet");
    var sh = state.ship, c = state.crew;
    var offsOn = function (id) { return aboard().filter(function (o) { return (o.aboard || "flagship") === id; }); };
    html += '<div class="fleetship">' + shipArtHtml(sh.type) + '<div class="pmain"><b><i>' + esc(sh.name) + '</i></b> <span class="note">' + esc(sh.type) + " · your flagship</span>" +
      '<p class="small" style="margin:2px 0">Crew ' + c.count + " of " + sh.crewMax + " (" + UI.sailWords("at least ", "") + ")" + (c.wounded ? " · " + c.wounded + " wounded" : "") +
      " · hull " + Math.round(sh.hull) + "/" + sh.hullMax + " · " + sh.guns + " guns · hold " + sh.cargo + "</p>" +
      (offsOn("flagship").length ? '<p class="small" style="margin:0">Officers aboard: ' + offsOn("flagship").map(function (o) { return esc(o.first + " " + (o.last || "")) + (o.quartermaster ? " (Quartermaster)" : ""); }).join(", ") + "</p>" : "") + renameRow("flagship", sh.name) + "</div></div>";
    if (!fl.length) return html + '<p class="note">No other ships yet. After a battle you can keep a captured ship as a prize ship (her hold joins yours) or a fleet ship (an officer captains her and she fights beside you).</p>';
    fl.forEach(function (f) {
      var capt = f.officer ? (state.officers || []).filter(function (o) { return o.id === f.officer && !o.gone; })[0] : null;
      html += '<div class="fleetship">' + shipArtHtml(f.cls) + '<div class="pmain"><b>' + dirtyName(f.name || f.cls, f.dirty, false, true) + '</b> <span class="note">' + esc(f.cls) + " · " + (f.kind === "fleet" ? "fleet ship" : "prize ship") + "</span>" +
        '<p class="small" style="margin:2px 0">' + (f.kind === "fleet" ? "Captain: " + (capt ? esc(capt.first + " " + (capt.last || "")) + " (" + esc(capt.type) + ")" : "none") + " · " : "") +
        "Crew " + f.crew + " of " + f.crewMax + " (at least " + f.crewMin + ")" + (f.wounded ? " · " + f.wounded + " wounded" : "") + " · hull " + Math.round(f.hull) + "/" + f.hullMax + " · " + f.guns + " guns · adds " + (f.cargo || 0) + " to the hold</p>";
      // Any ship can carry the flag (1-30).
      var fg = PC.hunt.canMakeFlagship(state, f.id), fgl = shipLock(false);
      html += '<div class="buyrow" style="margin:6px 0 0">' + (fg.ok && !fgl ? '<button class="secondary" data-act="makeflag" data-ship="' + esc(f.id) + '">Make her your flagship</button>' : '<span class="note">Make her your flagship: ' + esc(fgl || fg.why) + "</span>") + "</div>";
      if (f.kind === "fleet") {
        var to = PC.crew.canMoveHands(state, "flagship", f.id), back = PC.crew.canMoveHands(state, f.id, "flagship");
        // One row both ways (3-45): the box is the hands aboard her, and the flagship's count follows it.
        var mid = "q-mv-" + f.id;
        if (to.ok || back.ok) {
          html += '<div class="buyrow handrow" style="margin:4px 0"><span>Flagship ' + UI.totalSlot(function () { return "<b>" + (state.crew.count + f.crew - val(mid)) + "</b>"; }, "") + "</span><span>" + dirtyName(f.name || f.cls, false, false, true) + "</span>" +
            qstep(mid, f.crew, f.crew + (to.ok ? to.max : 0), f.crew - (back.ok ? back.max : 0)) +
            '<button class="secondary" data-act="movehands" data-ship="' + esc(f.id) + '" data-for="' + esc(mid) + '">Move hands</button></div>' +
            '<p class="note" style="margin:4px 0 0">Free, outside a battle. The greenest hands move first.</p>';
        } else html += '<p class="note" style="margin:4px 0">No hands can move: ' + esc(to.why === back.why ? to.why : "from the flagship, " + to.why.toLowerCase() + "; from her, " + back.why.toLowerCase()) + ".</p>";
      } else {
        html += '<p class="note" style="margin:2px 0 0">A prize ship keeps exactly her minimum crew until she\'s sold.</p>';
        // Make her a fleet ship (3-15): an officer from the flagship captains her.
        var cc = PC.officers.canCommission(state, f.id), lk = shipLock(false);
        html += '<div class="buyrow" style="margin:6px 0 0">' + (cc.ok && !lk ? '<select id="fc-' + esc(f.id) + '">' + cc.officers.map(function (o) {
          return '<option value="' + esc(o.id) + '">' + esc((o.first + " " + (o.last || "")).trim() + " (" + o.type + (o.mentor ? ", your mentor" : "") + (o.quartermaster ? ", Quartermaster" : "") + ")") + "</option>"; }).join("") + "</select>" +
          '<button class="secondary" data-act="makefleet" data-ship="' + esc(f.id) + '">Make her a fleet ship</button>' : '<span class="note">Make her a fleet ship: ' + esc(lk || cc.why) + "</span>") + "</div>" +
          (cc.ok && !lk ? '<p class="note" style="margin:2px 0 0">Free. Her captain gains a rung; his flagship slot opens.</p>' : "");
      }
      html += renameRow(f.id, f.name || "");
      html += "</div></div>";
    });
    return html;
  }

  function officerCard(o, full) {
    var t = PC.data.creator.OFFICER_TYPES.filter(function (x) { return x.id === o.type; })[0];
    var traits = [o.voice, o.secondary, o.third, o.unique && o.unique !== o.voice ? o.unique : null].filter(Boolean);
    return '<div class="person" style="margin:12px 0">' + officerFace(o, 72, 108) + '<div class="pmain"><div class="namecard"><b>' + esc((o.first + " " + (o.last || "")).trim()) + "</b>" +
      '<span class="role">' + esc(o.type + (officerRole(o) ? " · " + officerRole(o) : "")) + "</span>" + relWord(PC.npcs.rungName(o.rung)) + "</div>" +
      (traits.length ? '<p class="small" style="margin:0"><i>' + esc(traits.join(", ")) + "</i></p>" : "") +
      (t ? '<p class="small" style="margin:2px 0">' + esc(t.perk) + "</p>" : "") +
      (o.mentor && t ? '<p class="small" style="margin:2px 0">Old Lessons: ' + esc(t.lessons) + "</p>" : "") +
      (full ? "" : '<button class="link small" data-act="openmenu" data-menu="officer:' + esc(o.id) + '">Notes ›</button>') + "</div></div>";
  }

  // The officers aboard as a row of cards; a card opens his notes (pin 1-29: they close back here).
  function officersRow() {
    var list = aboard(), T = PC.data.creator.OFFICER_TYPES;
    var card = function (o) {
      var ty = T.filter(function (x) { return x.id === o.type; })[0], traits = [o.voice, o.secondary, o.third, o.unique && o.unique !== o.voice ? o.unique : null].filter(Boolean);
      return '<button class="ocard" data-act="openmenu" data-menu="officer:' + esc(o.id) + '">' + officerFace(o, 88, 132) + "<b>" + esc((o.first + " " + (o.last || "")).trim()) + '</b><span class="role">' + esc(o.type + (officerRole(o) ? " · " + officerRole(o) : "")) + "</span>" + relWord(PC.npcs.rungName(o.rung)) +
        (traits.length ? '<span class="small"><i>' + esc(traits.join(", ")) + "</i></span>" : "") + (ty ? '<span class="small">' + esc(ty.perk) + "</span>" : "") + (o.mentor && ty ? '<span class="small">Old Lessons: ' + esc(ty.lessons) + "</span>" : "") + "</button>";
    };
    var q = state.actingQM && state.actingQM.active ? '<div class="ocard still">' + sil(88, 132) + "<b>" + esc(state.actingQM.full) + '</b><span class="role">Acting Quartermaster</span><span class="small">With no officers aboard, the crew elected one of their own. No bonuses; a real officer wins the next vote.</span></div>' : "";
    return '<div class="ocards">' + q + list.map(card).join("") + '<div class="ocard still empty">' + sil(88, 132) + '<b>Empty berth</b><span class="small">Hire an officer at a Tavern: 1,000 crew gold. One of each type; a new hire of a type you hold replaces the old one.</span></div></div>';
  }

  function cargoTab() {
    var sh = state.ship, hp = Math.max(0, Math.min(100, 100 * sh.hull / sh.hullMax));
    var html = '<div class="mcols shipcols"><div><div class="shipface">' + shipArtHtml(sh.type, false, 2.1) + '</div><p class="shipname">' + esc(sh.name) + '</p><p class="note" style="margin:0 0 8px">' + esc(sh.type) + "</p>" +
      '<div class="meterrow"><span>Hull</span><span class="sc">' + Math.round(sh.hull) + " of " + sh.hullMax + '</span></div><div class="hbar" style="height:10px"><i style="width:' + hp + "%;background:" + (hp < 50 ? "var(--bad)" : "var(--good)") + '"></i></div>' +
      '<table class="ledger">' + lrow("Speed", sh.speed) + lrow("Guns", sh.guns + " of " + sh.gunsMax) + lrow("Hold", PC.crew.slotsUsed(state) + " of " + PC.crew.holdCapacity(state)) + lrow("Crew Rating", PC.crew.crewRating(state)) + "</table>" + renameRow("flagship", sh.name) + "</div><div>";
    html += '<div class="lab">Cargo</div>' + holdBarHtml(holdNow()) + '<p class="small">Treasure packs five units to a slot. Every ship\'s hold adds to one total (see Fleet).</p>';
    var rows = [{ what: "provisions", label: "Provisions lots", n: state.provisions, dirty: false }];
    ["clean", "dirty"].forEach(function (k) { if (state.cargo.treasure[k]) rows.push({ what: "treasure", label: "Treasure", n: state.cargo.treasure[k], dirty: k === "dirty" }); });
    Object.keys(state.cargo.goods).forEach(function (g) {
      ["clean", "dirty"].forEach(function (k) { var n = state.cargo.goods[g][k]; if (n) rows.push({ what: g, label: g, n: n, dirty: k === "dirty" }); });
    });
    html += '<table class="grid"><tr><th>Cargo</th><th>Aboard</th><th>Jettison</th></tr>' + rows.map(function (r, i) {
      var info = PC.data.goods[r.what];
      return "<tr><td>" + dirtyName(r.label, r.dirty) + (info && info.stores ? " " + STORES : "") + "</td><td>" + r.n + "</td><td>" + (r.n ? '<div class="buyrow">' + qstep("q-jet-" + i, 1, r.n) +
        '<button class="secondary" data-act="jettison" data-what="' + esc(r.what) + '" data-dirty="' + (r.dirty ? 1 : 0) + '" data-for="q-jet-' + i + '" data-big="' + (r.what === "treasure" ? 1 : 0) + '"' + lockAttr(shipLock(false)) + '>Over the side</button></div>' : "") + "</td></tr>";
    }).join("") + "</table>";
    html += forgeBlock();
    var used = PC.crew.usedThisSeason(state, "stores");
    var choices = PC.crew.storeChoices(state);
    var need = PC.crew.storesNeeded(state);
    html += '<div class="svc"><h4>' + STORES + " Open the stores</h4>" + sayFor("ship:stores") + "<p class=\"small\">Once a season: " + plural(need, "unit") + " of drink or tobacco for your " + state.crew.count + " hands.</p>" +
      (used ? '<p class="note">Opened this season.</p>' : !choices.length ? '<p class="note">Not enough drink or tobacco aboard.</p>' :
        '<div class="actions">' + choices.map(function (c) { return '<button class="secondary" data-act="stores" data-good="' + esc(c.good) + '"' + lockAttr(shipLock(false)) + '>Open the ' + esc(c.good.toLowerCase()) + " (+" + c.morale + " morale)</button>"; }).join("") + "</div>") + "</div>";
    return html + "</div></div>";
  }

  // Forge a Clearance (§20.3): roll first, then pick what to clear.
  function forgeBlock() {
    var FG = PC.forgery, f = FG.rec(state), stk = FG.stacks(state);
    var html = '<div class="svc"><h4>Forge a Clearance</h4><p class="small">Once a season, 1 action, in port or at sea. Forged papers make dirty cargo clean: it passes inspections and sells to any merchant. ' +
      "Precious goods take two units of papers each.</p>";
    if (!f) {
      var c = FG.canForge(state);
      return html + opts([opt({ act: "forge", label: "Forge the papers " + apText(1), ap: 1, check: c.ok ? PC.checks.assess(state, FG.check(), { conditions: [] }) : null,
        meta: "Clean: about " + FG.budget(state, "clean") + " units. Partial: about " + FG.budget(state, "partial") + ". Setback: the papers won't pass, and this season's try is spent.", lock: c.ok ? (shipLock(false) || null) : c.why })]) + "</div>";
    }
    html += '<p class="' + OUTCOME[f.outcome][1] + '"><b>' + OUTCOME[f.outcome][0] + "</b>" + (f.rerolled ? " (rerolled with " + esc(f.rerolled) + ")" : "") +
      (state.settings.showDice && f.dice ? ' <span class="note">(dice ' + f.dice.join(" + ") + ", edge " + f.edge + ")</span>" : "") + "</p>";
    var rr = FG.rerollAvailable(state);
    if (rr) html += '<div class="actions"><button class="secondary" data-act="forgereroll">Reroll (' + esc(rr.name) + ")</button></div>";
    if (f.applied) return html + '<p class="note">Cleared this season: ' + esc(f.applied.join(", ") || "nothing") + ".</p></div>";
    if (f.done || !f.budget) return html + '<p class="note">No papers that would pass this season.</p></div>';
    if (!stk.length) return html + '<p class="note">Nothing dirty aboard any more.</p></div>';
    var picks = FG.defaultPicks(state, f.budget);
    html += '<p class="small">Your papers cover <b>' + f.budget + " units</b>. Pick what to clear (most valuable first):</p>" +
      '<table class="grid"><tr><th>Dirty cargo</th><th>Aboard</th><th>Clear</th></tr>' + stk.map(function (s, i) {
        return "<tr><td>" + dirtyName(s.what === "treasure" ? "Treasure" : s.what, true) + (s.weight > 1 ? ' <span class="note">(' + s.weight + " units each)</span>" : "") + "</td><td>" + s.n + "</td><td>" +
          qstep("q-forge-" + i, picks[s.what] || 0, s.n, 0) + '<input type="hidden" class="forgewhat" data-i="' + i + '" value="' + esc(s.what) + '"></td></tr>';
      }).join("") + "</table>" +
      '<p class="small">' + totalSlot(function () {
        var used = 0; stk.forEach(function (s, i) { used += val("q-forge-" + i) * s.weight; });
        return used > f.budget ? '<b style="color:var(--bad)">' + used + " of " + f.budget + " units: too many</b>" : used + " of " + f.budget + " units";
      }) + "</p>" +
      '<div class="actions"><button class="primary" data-act="forgeapply"' + lockAttr(state.current.screen === "scene" ? "Not in the middle of a scene" : null) + '>Make them clean</button></div>';
    return html + "</div>";
  }

  // The cabin's display spots (§32.6; M9 PR 6): what hangs there works
  // wherever you are; it goes down with the ship.
  function cabinBlock() {
    var v = PC.items.view(state), lk = v.lock;
    if (!v.cabinSpots) return '<p class="note">You have no ship, so no cabin.</p>';
    var rows = [];
    for (var i = 0; i < v.cabinSpots; i++) {
      var c = v.cabin[i];
      rows.push(lrow("Spot " + (i + 1), c ? "<b style=\"font-weight:normal\">" + esc(c.name) + '</b> <span class="note">' + esc(c.tier || "") + '</span><br><span class="small">' + esc(c.effect || "") + (c.inert ? ' <span class="note">(' + esc(c.inert) + ")</span>" : "") + "</span>" +
        (lk ? "" : ' <button class="link" data-act="takedown" data-item="' + esc(c.name) + '">Take down</button>') : '<span class="note">Empty</span>'));
    }
    var can = v.inventory.filter(function (it) { return it.hang; });
    return '<div class="h4">Display spots · ' + v.cabin.length + " of " + v.cabinSpots + "</div>" + (lk ? '<p class="notice">' + esc(lk) + "</p>" : "") +
      '<table class="ledger wide">' + rows.join("") + "</table>" +
      (can.length ? '<p class="small">' + can.map(function (it) {
        return esc(it.name) + (lk ? "" : it.hang.why ? ' <span class="note">(' + esc(it.hang.why) + ")</span>" : ' <button class="link" data-act="hang" data-item="' + esc(it.name) + '">Hang it here</button>');
      }).join(" · ") + "</p>" : '<p class="note">Art, display curios and relics hang here. Buy or find one, and hang it from the cabin or your captain sheet.</p>') +
      '<p class="note">What hangs here works wherever you go, as long as you have your flagship. If she\'s sunk, struck or taken, it\'s lost with her. A bigger ship has more spots (a sloop 1, a brig 2, a galleon 3).</p>';
  }

  function cabinTab() {
    var v = PC.items.view(state);
    return (v.cabinSpots ? '<div class="mstrip">' + UI.cabinArt(v.cabinSpots, v.cabin) + "</div>" : "") + cabinBlock();
  }

  // ---- The always-available menus (§38.5, §41.12) ---------------------------
  // Journal, Rumors, Captain, Notes and Menu open over any screen, mid-scene
  // included. They change nothing in the game but the notes.

  UI.menu = null;
  var journalTab = "quests";
  var showAllSkills = false;

  // The menus that fill the page: Captain, Ship, and the logbook (Journal, Log, Rumors, Notes; PR 9).
  UI.statPips = statPips;
  UI.fullMenu = function () { return ["captain", "ship", "journal", "rumors", "notes"].indexOf(UI.menu) >= 0; };
  function menuHtml() {
    if (!UI.menu) return UI.dialogHtml();
    var body;
    try { body = menuBody(); } catch (err) {
      // A menu that fails to draw closes instead of jamming every redraw (Bug Log B2).
      if (globalThis.console) console.error(err);
      UI.menu = null;
      return UI.dialogHtml();
    }
    // Captain and Ship fill the page under the bar, the menu objects still in reach (build plan PR 8).
    if (state && UI.fullMenu()) {
      return '<div class="modal full mood-revelry orn-rope">' + UI.drawBackdrop(UI.menu === "ship" ? "hold" : "table") + '<div class="fullmenu menu-' + UI.menu + '"><button class="secondary close" data-act="closemenu" aria-label="Close">' + ic("x") + "</button>" + body + "</div></div>" + UI.dialogHtml();
    }
    return '<div class="modal mood-revelry orn-rope" data-act="closemenu"><div class="panel woodpanel' + (UI.menu === "captain" || UI.menu === "dev" || UI.menu === "ship" ? " wide" : "") + '" data-stop="1">' +
      '<button class="secondary close" data-act="closemenu" aria-label="Close">' + ic("x") + "</button>" + body + "</div></div>" + UI.dialogHtml();
  }

  function menuBody() {
    return UI.menu === "menu" ? menuMain() : UI.menu === "settings" ? menuSettings() : !state ? "" :
      UI.menu === "journal" ? menuJournal() : UI.menu === "rumors" ? menuRumors() : UI.menu === "captain" ? menuCaptain() : UI.menu === "notes" ? menuNotes() : UI.menu === "ship" ? menuShip() :
      UI.menu === "dev" ? UI.menuDev() : UI.menu.indexOf("officer:") === 0 ? menuOfficer(UI.menu.slice(8)) : "";
  }

  function menuMain() {
    return "<h2>Menu</h2>" + '<div class="title-buttons" style="margin:10px 0">' +
      (state ? '<button class="secondary" data-act="export">Save file</button>' : "") +
      '<button class="secondary" data-act="import">Load file</button>' +
      '<button class="secondary" data-act="openmenu" data-menu="settings">Settings</button>' +
      (state && settings.dev ? '<button class="secondary" data-act="openmenu" data-menu="dev">Developer</button>' : "") +
      (state && state.current.screen === "node" ? '<button class="secondary" data-act="endproto">End the prototype</button>' : "") +
      (state ? '<button class="secondary" data-act="quit">Title</button>' : "") + "</div>" +
      (state ? '<p class="note">The game saves itself after every action.</p>' : "");
  }

  function menuSettings() {
    return "<h2>Settings</h2>" +
      '<label class="tog"><input type="checkbox" data-act="setreduce"' + (settings.reduceMotion ? " checked" : "") + "> Reduced motion</label>" +
      '<label class="tog"><input type="checkbox" data-act="setdev"' + (settings.dev ? " checked" : "") + "> Developer mode</label>" +
      '<p class="note">Developer mode shows the testing tools in the Menu. Reduced motion also follows your device setting.</p>' +
      '<div class="actions"><button class="primary" data-act="' + (state ? "openmenu" : "closemenu") + '" data-menu="menu">Done</button></div><p class="note version">' + esc(UI.BUILD) + "</p>";
  }

  // The logbook (§41.12; build plan PR 9): one open book for the Journal, the
  // Log, Rumors and Notes, turned by its ribbons. Left page: what there is;
  // right page: the one you're reading.
  var questSel = null, logSel = null;
  function logbook(on, left, right) {
    var ribs = [["quests", "Journal", "journal"], ["log", "Log", "journal"], ["rumors", "Rumors", "rumors"], ["notes", "Notes", "journal"]];
    return '<h2 class="srh">' + ribs.filter(function (b) { return b[0] === on; })[0][1] + '</h2><div class="logbook"><nav class="ribs">' + ribs.map(function (b) {
      return '<button class="rib rib-' + b[0] + (b[0] === on ? " on" : "") + '" data-act="openmenu" data-menu="' + b[2] + '" data-tab="' + b[0] + '"' + (b[0] === on ? ' aria-current="true"' : "") + "><span>" + b[1] + "</span></button>";
    }).join("") + '</nav><div class="book mood-paper"><div class="pg left">' + left + '</div><div class="pg right">' + right + "</div></div></div>";
  }
  function entry(act, id, on, name, sub) {
    return '<button class="entry' + (on ? " on" : "") + '" data-act="' + act + '" data-id="' + esc(id) + '"' + (on ? ' aria-current="true"' : "") + "><b>" + name + "</b>" + (sub ? '<span class="small">' + sub + "</span>" : "") + "</button>";
  }
  function menuJournal() {
    if (journalTab === "notes") return logbookNotes(); // Notes moved into the Journal (B27)
    if (journalTab === "log") {
      var groups = [], cur = null;
      state.log.forEach(function (l) {
        var m = /^— (.+) begins\. —$/.exec(l);
        if (m || !cur) { cur = { title: m ? m[1] : "Before", lines: [] }; groups.push(cur); if (m) return; }
        cur.lines.push(l);
      });
      groups.reverse();
      var g = groups.filter(function (x) { return x.title === logSel; })[0] || groups[0];
      return logbook("log", '<h3 class="pgh">The Log</h3>' + (groups.length ? groups.map(function (x) { return entry("logsel", x.title, x === g, esc(x.title), plural(x.lines.length, "entry", "entries")); }).join("") : '<p class="note">Nothing yet.</p>'),
        g ? '<h3 class="pgh">' + esc(g.title) + "</h3>" + (g.lines.length ? '<ul class="lines">' + g.lines.slice().reverse().map(function (l) { return "<li>" + esc(l.trim()) + "</li>"; }).join("") + "</ul>" : '<p class="note">Nothing yet.</p>') : "");
    }
    var q = PC.quests.journal(state), id = function (j) { return j.id || j.name; };
    var open = q.filter(function (j) { return j.status !== "done"; }), done = q.filter(function (j) { return j.status === "done"; });
    var j = q.filter(function (x) { return id(x) === questSel; })[0] || open[0] || done[0];
    var row = function (x) { return entry("questsel", id(x), x === j, esc(x.name), x.deadline && x.status !== "done" ? '<span class="dl' + (x.lastSeason ? " last" : "") + '">' + esc(x.deadline) + "</span>" : ""); };
    return logbook("quests", '<h3 class="pgh">Under way</h3>' + (open.length ? open.map(row).join("") : '<p class="note">No quests open.</p>') + (done.length ? '<h3 class="pgh lesser">Done</h3><div class="donelist">' + done.map(row).join("") + "</div>" : ""),
      !j ? "" : '<h3 class="pgh big">' + esc(j.name) + "</h3>" + (j.status === "done" ? '<p class="sc kick">Done</p>' : j.deadline ? '<p class="sc kick">' + esc(j.deadline) + "</p>" : "") +
        (j.objective ? '<p class="obj"><i class="box"></i><span>' + inline(j.objective) + "</span></p>" : "") + (j.summary ? "<p>" + inline(j.summary) + "</p>" : "") +
        (j.needed ? '<p class="small">Leads: ' + j.leads + " of " + j.needed + "</p>" : "") +
        (j.entries.length ? '<ul class="lines">' + j.entries.map(function (e) { return "<li>" + inline(e) + "</li>"; }).join("") + "</ul>" : "") +
        (j.beyond ? '<p class="small"><i>' + esc(j.beyond) + "</i></p>" : ""));
  }

  // Rumors (§41.12): the leads tracker and secrets on the left, what's been heard on the right, by type.
  function menuRumors() {
    var q = PC.quests.journal(state).filter(function (j) { return j.needed && j.status !== "done"; });
    // The Secrets (§30.12): what interrogators could take from you.
    var sec = PC.prison ? PC.prison.secrets(state) : [];
    var left = (q.length ? '<h3 class="pgh">Leads</h3>' + q.map(function (j) { return "<p>" + esc(j.name) + ": " + j.leads + " of " + j.needed + "</p>"; }).join("") : "") +
      '<h3 class="pgh' + (q.length ? " lesser" : "") + '">Secrets</h3>' + (sec.length ? '<ul class="lines">' + sec.map(function (x) {
        return "<li>" + esc(x.name) + ' <span class="note">(' + esc(x.size) + ", " + plural(x.points, "point") + (x.exposed ? "; exposed" : "; if exposed: " + x.penalty) + ")</span></li>";
      }).join("") + "</ul>" : '<p class="note">None yet. Some things you do become secrets: your fences, for one.</p>');
    var live = PC.rumors.liveRumors(state), types = {};
    live.forEach(function (r) { (types[r.type] = types[r.type] || []).push(r); });
    return logbook("rumors", left, '<h3 class="pgh">What you\'ve heard</h3>' + (live.length ? Object.keys(types).map(function (t) {
      return '<p class="sc kick">' + esc(t) + '</p><ul class="lines">' + types[t].map(function (r) {
        return "<li>" + inline(r.text) + ' <span class="note">(' + esc(r.source) + (r.expires != null ? "; good until the end of " + esc(PC.state.SEASONS[r.expires % 4]) + " " + Math.floor(r.expires / 4) : "") + ")</span></li>";
      }).join("") + "</ul>";
    }).join("") : '<p class="note">Nothing heard yet.</p>'));
  }

  // A modifier's effect in one line, from its record (content/modifiers.js).
  function modLine(name) {
    var m = (PC.data.modifiers || {})[name];
    if (!m) return "";
    var bits = (m.edge || []).map(function (e) {
      var what = e.type || e.stat || (e.group ? e.group + " checks" : e.any ? "every check" : "");
      var when = e.when ? " (" + (e.when.condition || (e.when.anyOf || []).join(" or ")) + ")" : "";
      return signed(e.value) + " " + what + when;
    });
    if (m.reroll) bits.push("reroll " + m.reroll.types.join(" or ") + " once a season");
    if (!bits.length && m.note) bits.push(m.note);
    return bits.join("; ");
  }

  function skillsBlock() {
    var c = state.captain, T = PC.data.checkTypes, all = Object.keys(T);
    var html = "";
    PC.checks.STATS.forEach(function (s) {
      var list = all.filter(function (t) { return T[t].stat === s; }).map(function (t) {
        var a = PC.checks.assess(state, { type: t, dr: 0 });
        var mod = a.parts.filter(function (p) { return !/^(Cunning|Daring|Command|Seamanship|Charm|Grit)$/.test(p.label) && !/training|Difficulty/i.test(p.label); }).length;
        return { t: t, total: a.edge, trained: (c.training || {})[t] || 0, mod: mod, player: T[t].player };
      }).filter(function (x) { return showAllSkills || x.trained || x.mod; });
      html += '<div class="skillcol"><p class="skillhead">' + esc(s) + statPips(c.stats[s]) + '</p><table class="ledger">' + (list.length ? "" : '<tr><td class="note" style="text-align:left">Nothing special</td></tr>') + list.map(function (x) {
        return '<tr><th><span' + (x.player ? ' class="tip" tabindex="0" data-tip="' + esc(x.player) + '"' : "") + ">" + esc(x.t) + "</span>" + (x.trained ? ' <span class="note">trained +' + x.trained + "</span>" : "") + "</th><td>" + signed(x.total) + "</td></tr>";
      }).join("") + "</table></div>";
    });
    return '<div class="skillgrid">' + html + "</div>" + '<p><button class="link" data-act="allskills">' + (showAllSkills ? "Show only my skills" : "Show all " + Object.keys(T).length) + "</button></p>";
  }

  // The full captain sheet (§41.12).
  // The letter of marque, shown as a state, not a tag (§28.7).
  function letterLine() {
    var l = PC.letters.letter(state);
    if (!l) return '<p class="small" style="margin-top:10px"><b>Letter of marque:</b> none. Every prize but a pirate is dirty.</p>';
    var is = PC.letters.issuer(l.issuer);
    return '<p class="small" style="margin-top:10px"><b>Letter of marque:</b> ' + esc(is.name) + "'s. Covers " + esc(is.covers.join(", ")) + " ships: their cargo is clean, and " + esc(is.factionName) +
      " gains +1 Standing a prize (at most +4 a season). " + esc(is.name) + " takes " + Math.round(is.cut * 100) + "% of every clean sale; " + esc(is.factionName) + "'s port fees are halved; " +
      esc(is.factionName === "Avalon" ? "Frisian" : "Avalon") + " Standing stays at −10 or below while you hold it.</p>";
  }

  // How the meters move, in plain words (§28; the author asked that the
  // offense and betrayal rules be clear to the player).
  function meterHelp() {
    var R = PC.data.meterRules, b = [];
    ["avalon", "frisia"].forEach(function (f) {
      if (PC.meters.betrayalActive(state, f)) b.push((f === "avalon" ? "Avalon" : "Frisia") + " is still angry about your betrayal: Heat gains with them are doubled.");
    });
    return '<details class="card2" style="margin-top:10px"><summary><b>How these move</b>' + CARET + '</summary><div class="inner small">' +
      "<p><b>Heat</b> cools every season: −" + R.BLEED.mid.clean + " (−" + R.BLEED.high.clean + " if they think well of you, −" + R.BLEED.low.clean + " if they hate you). " +
      "In a season when you gain Heat with a faction (an <b>offense</b>, like taking one of their ships), it cools less: −" + R.BLEED.mid.offense + ". Executing a crew leaves no witnesses, so it gains no Heat and is no offense.</p>" +
      "<p><b>Betrayal:</b> an offense against a faction you stand at 40 or more with costs +" + R.BETRAYAL_HEAT + " Heat on top, and doubles your Heat gains with them for a year. The scouting card warns you first.</p>" +
      "<p><b>Standing</b> below Neutral mends by " + R.DRIFT + " a season with no offense against that faction, up to Neutral's edge (−9).</p>" +
      "<p><b>Dread</b> fades by " + R.DREAD_DECAY + " a season unless you do something fearsome (a ship striking without a fight, winning a duel, an execution, Make an Example), and never below your Dread floor.</p>" +
      b.map(function (x) { return '<p class="notice warn">' + esc(x) + "</p>"; }).join("") + "</div></details>";
  }

  var CAP_TABS = [["overview", "Overview"], ["skills", "Skills"], ["traits", "Traits & Tags", "Traits"], ["items", "Items & Clothes", "Items"], ["holdings", "Holdings"], ["officers", "Officers"]], capTab = "overview";
  var CURL = '<svg viewBox="0 0 80 26" aria-hidden="true"><path d="M40 14C24 2 10 8 16 18C22 24 32 18 28 11M40 14C56 2 70 8 64 18C58 24 48 18 52 11" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M40 6l5 7-5 7-5-7z" fill="currentColor"/></svg>';
  function menuCaptain() {
    var c = state.captain, pic = PC.creator.captainPortrait(c);
    var loss = (PC.data.creator.LOSSES || []).filter(function (l) { return l.id === c.loss; })[0];
    var side = '<aside class="capside"><div class="oval">' + (pic ? '<img src="' + assetUrl(pic) + '" alt="">' : "") + '<span class="curl top">' + CURL + '</span><span class="curl low">' + CURL + '</span></div><div class="capwho"><p class="capfull">' + esc((c.first + " " + c.last).trim()) + "</p>" +
      '<p class="capline">Age ' + c.age + " · Ash-Born of " + esc(c.homeCity) + (c.profession ? " · once " + esc(aOrAn(c.profession.toLowerCase())) : "") + (loss ? "<br>" + esc(loss.name) : "") + (state.shipless || state.jail ? "" : "<br>Captain of the <i>" + esc(state.ship.name) + "</i>") + "</p></div></aside>";
    var page = { overview: capOverview, skills: skillsBlock, traits: capTraits, items: equipBlock, holdings: holdingsPanel, officers: officersRow }[capTab]();
    return '<h2 class="srh">Captain</h2><div class="capcols">' + side + '<div class="capmain">' + tabRow(CAP_TABS, capTab, "captab") + '<div class="mpage cp-' + capTab + '">' + page + "</div></div></div>";
  }
  function capTraitGroups() {
    var c = state.captain, bad = c.debuffs || [];
    return [["Traits", c.traits || [], ""], [(c.flaws || []).length > 1 ? "Flaws" : "Flaw", c.flaws || [], "bad"], ["Old ailments", bad, "bad"], ["Tags", (c.tags || []).filter(function (t) { return bad.indexOf(t) < 0; }), ""]].filter(function (x) { return x[1].length; });
  }
  function capOverview() {
    var c = state.captain;
    return '<div class="mcols"><div><div class="lab">Stats</div>' + PC.checks.STATS.map(function (s) { return '<div class="strow"><span>' + esc(s) + "</span>" + statPips(c.stats[s]) + "</div>"; }).join("") +
      capTraitGroups().map(function (x) { return '<div class="capgroup"><span class="lab">' + x[0] + "</span><p" + (x[2] ? ' class="bad"' : "") + ">" + x[1].map(function (n) { var m = modLine(n); return "<span" + (m ? ' class="tip" tabindex="0" data-tip="' + esc(m) + '"' : "") + ">" + esc(n) + "</span>"; }).join(" · ") + "</p></div>"; }).join("") + letterLine() + alliesBlock() +
      '</div><div><div class="purseline"><div class="bignum"><span class="lab">Purse</span><b>' + gold(state.money.purse) + "</b></div>" + (PC.stash && PC.stash.gold(state) ? '<div class="bignum"><span class="lab">Stash</span><b>' + gold(PC.stash.gold(state)) + '</b><span class="small">buried at ' + esc(PC.world.placeName(PC.stash.nodeOf(state))) + "</span></div>" : "") + "</div>" +
      meters(true) + meterHelp() + "</div></div>";
  }
  function capTraits() {
    return capTraitGroups().map(function (x) {
      return '<div class="lab">' + x[0] + '</div><ul class="traitlist">' + x[1].map(function (n) { return "<li" + (x[2] ? ' class="flawed"' : "") + "><b>" + esc(n) + '</b><span class="small">' + esc(modLine(n) || "") + "</span></li>"; }).join("") + "</ul>";
    }).join("");
  }

  // The equipment screen (§32.3, §41.12; M9 PR 5): the slots, then the
  // inventory. Swaps are free, but not in a battle, a minigame or a scene.
  function equipBlock() {
    var v = PC.items.view(state), lk = v.lock;
    var tierNote = function (t) { return t ? ' <span class="note">' + esc(t) + "</span>" : ""; };
    var slots = v.slots.map(function (s) {
      var val = s.item ? "<b style=\"font-weight:normal\">" + esc(s.item) + "</b>" + tierNote(s.tier) + '<br><span class="small">' + esc(s.effect || "") + (s.inert ? ' <span class="note">(' + esc(s.inert) + ")</span>" : "") + "</span>" +
        (lk ? "" : ' <button class="link" data-act="unequip" data-key="' + s.key + '">Take off</button>')
        : '<span class="note">' + esc(s.note || "Empty") + "</span>";
      return '<div class="eslot' + (s.item ? "" : " none") + '"><span class="lab">' + esc(s.name) + "</span><div>" + val + "</div></div>";
    }).join("");
    var inv = v.inventory.map(function (it) {
      var btns = "";
      if (!lk) {
        btns = it.keys.map(function (k) {
          return '<button class="link" data-act="equip" data-item="' + esc(it.name) + '" data-key="' + k.key + '">' + (k.holds ? "Wear as " + esc(k.name) + " (for the " + esc(k.holds) + ")" : "Wear" + (it.keys.length > 1 ? " as " + esc(k.name) : "")) + "</button>";
        }).join(" ");
        var hm = state.location && PC.holdings.home(state, N().here(state));
        if (it.hang && hm) btns += hm.display.length < PC.holdings.homeSpots(hm.node) ? ' <button class="link" data-act="homehang" data-item="' + esc(it.name) + '">Hang it at your home here</button>' : ' <span class="note">Your home here is full</span>';
        if (it.hang) btns += it.hang.why ? ' <span class="note">' + esc(it.hang.why) + "</span>" : ' <button class="link" data-act="hang" data-item="' + esc(it.name) + '">Hang it in the cabin</button>';
        if (it.use) btns += it.use.why ? ' <span class="note">' + esc(it.use.why) + "</span>" : ' <button class="primary" data-act="useitem" data-item="' + esc(it.name) + '">Use</button>';
      }
      var how = it.slot === "display" ? "works while it hangs in your cabin" : it.works && it.tier ? "works from the inventory" : "";
      return '<li><b style="font-weight:normal">' + esc(it.name) + (it.count > 1 ? " ×" + it.count : "") + "</b>" + tierNote(it.tier) +
        (it.effect ? '<br><span class="small">' + esc(it.effect) + (it.inert ? ' <span class="note">(' + esc(it.inert) + ")</span>" : "") + "</span>" : "") +
        (how ? ' <span class="note">· ' + esc(how) + "</span>" : "") + (btns ? '<div class="small" style="margin:2px 0 8px;display:flex;gap:14px;flex-wrap:wrap">' + btns + "</div>" : "") + "</li>";
    }).join("");
    return '<div class="lab">What you wear</div>' + (lk ? '<p class="notice">' + esc(lk) + "</p>" : "") +
      '<p class="small" style="margin:2px 0">In a boarding you fight with <b style="font-weight:normal">' + esc(v.melee) + "</b>" + (v.guns.length ? " and fire the " + esc(v.guns.join(" and the ")) : ", with no gun for the boarding shot") + ".</p>" +
      '<div class="eslots">' + slots + "</div>" +
      '<div class="lab">Inventory</div>' + (inv ? '<ul class="traitlist inv">' + inv + "</ul>" : '<p class="small">Nothing else.</p>') +
      (v.cabin.length ? '<p class="small">In your cabin: ' + esc(v.cabin.map(function (c) { return c.name; }).join(", ")) + ".</p>" : "") +
      '<p class="note">Only what you wear works, except the Pistol Brace, what you use, and what hangs in your cabin. Changing costs no actions.</p>';
  }

  // The Holdings panel (D5): each holding by port, the trade ship beside them.
  function holdingsPanel() {
    var v = PC.holdings.view(state), here_ = state.location && N().here(state);
    var rows = v.rows.map(function (r) {
      var val = esc(r.name) + (r.type === "home" ? ' <span class="note">· ' + r.display.length + " of " + r.spots + " display spots" + (r.display.length ? ": " + esc(r.display.join(", ")) : "") + "</span>" +
        (r.node === here_ ? r.display.map(function (n) { return ' <button class="link" data-act="hometake" data-item="' + esc(n) + '">Take down the ' + esc(n) + "</button>"; }).join("") : "") :
        ' <span class="note">· ' + (r.level ? esc(r.upgrades.join(", ")) : "no upgrades") + " · " + (r.on ? gold(r.income) + " a season" + (r.pending ? " (the upgrade pays from next season)" : "") : "pays from next season") + " · " + gold(r.ledger) + " waiting</span>");
      if (r.destroyed) val = esc(r.name) + ' <span class="note">· in ruins: rebuild it at ' + esc(r.nodeName) + "</span>";
      if (r.confiscation) val += ' <span class="lock">The new owners dispute it: settle it at ' + esc(r.nodeName) + "</span>";
      if (r.warned) val += ' <span class="lock">Seized next season unless your Standing recovers</span>';
      return lrow(r.nodeName, val);
    });
    // The stash's balance (S7).
    if (PC.stash && PC.stash.gold(state)) rows.unshift(lrow("Your stash", gold(PC.stash.gold(state)) + ' gold <span class="note">· buried at ' + esc(PC.world.placeName(PC.stash.nodeOf(state))) + "</span>"));
    if (v.trade) rows.push(lrow("Trade ship", "The " + esc(v.trade.name) + ' <span class="note">· enrolled at ' + esc(v.trade.node) + " · about " + gold(v.trade.income) + " a season · " + gold(v.trade.ledger) + " waiting</span>"));
    return '<div class="lab">Holdings</div>' + (rows.length ? '<table class="ledger wide">' + rows.join("") + "</table>" : '<p class="small">None yet.</p>') +
      '<p class="note">Earnings wait at each port and come to your purse when you arrive there.</p>';
  }

  function menuNotes() { return logbookNotes(); }
  function logbookNotes() {
    var notes = state.notes || {};
    var box = function (p) { return '<div class="notebox"><h4>' + esc(p.name) + '</h4><textarea class="note-box" rows="4" data-note="' + esc(p.id) + '" placeholder="' + esc(p.ph) + '">' + esc(notes[p.id] || "") + "</textarea></div>"; };
    var crew = aboard().map(function (o) { return { id: "officer:" + o.id, name: (o.first + " " + (o.last || "")).trim() + " (" + o.type + ")", ph: "Who are they to you?" }; });
    return logbook("notes", '<h3 class="pgh">Notes</h3><p class="note">Your own notes. Nothing in the game reads them; they travel with your save.</p>' +
      [{ id: "voyage", name: "The voyage", ph: "What's happened, what's next" }, { id: "captain", name: (state.captain.first + " " + state.captain.last).trim() + " (your captain)", ph: "Who are they to you?" }].map(box).join(""),
      '<h3 class="pgh">Your officers</h3>' + (crew.length ? crew.map(box).join("") : '<p class="note">Nobody aboard yet.</p>'));
  }

  function menuOfficer(id) {
    var o = (state.officers || []).filter(function (x) { return x.id === id; })[0];
    if (!o) return "<h2>Officer</h2><p class=\"note\">No longer aboard.</p>";
    var notes = state.notes || {};
    return "<h2>" + esc(o.type) + "</h2>" + officerCard(o, true) +
      '<div class="svc"><h4>Your notes</h4><textarea class="note-box" rows="3" data-note="officer:' + esc(o.id) + '" placeholder="Who are they to you?">' + esc(notes["officer:" + o.id] || "") + "</textarea></div>";
  }

  // ---- Popups ----

  // The popup's wax: a skull over crossed bones (the overhaul's popup mockup).
  var WAX = '<svg class="popwax" viewBox="0 0 70 70" aria-hidden="true"><circle cx="35" cy="35" r="30" fill="#8a2a1f"/><circle cx="35" cy="35" r="22" fill="none" stroke="#5a1a12" stroke-width="2"/><path d="M35 20C27 20 24 26 24 31c0 4 3 6 4 9h14c1-3 4-5 4-9c0-5-3-11-11-11z" fill="#f0c8a8"/><ellipse cx="31" cy="31" rx="3" ry="3.500" fill="#5a1a12"/><ellipse cx="39" cy="31" rx="3" ry="3.500" fill="#5a1a12"/><path d="M26 48l18-6M26 42l18 6" stroke="#f0c8a8" stroke-width="2.500"/></svg>';
  // Coming home, or in from a voyage (Prize hunting 4b-4e; captain page 4j):
  // what's left to say, then the sums, as PC.node.arrive counted them. Where
  // the money came from is only spelled out when crew gold didn't cover it.
  function billHtml(p) {
    var b = p.bill, f = b.from || {}, F = b.food, owed = b.owe || [];
    var plain = !f.purse && !(f.taken || []).length && !b.breach && !b.stocks, maimed = owed.some(function (o) { return o.what === "maimed"; });
    var row = function (k, n, note, cls) { return '<div class="brow' + (cls ? " " + cls : "") + '"><b>' + esc(k) + '</b><b class="bn">' + n + "</b>" + (note ? "<small>" + esc(note) + "</small>" : "") + "</div>"; };
    var arrow = function (a, z) { return gold(a) + ' <span aria-label="to">→</span> ' + gold(z); };
    var owe = owed.map(function (o) {
      return o.what === "maimed" ? row(plural(o.hands, "hand") + " maimed", gold(o.n), "paid off and put ashore, " + gold(o.each) + (o.hands > 1 ? " each" : "")) :
        row("Port fee", gold(o.n), o.waived ? (o.n ? "the rest is waived" : "waived") : o.forgiven ? "they let the last " + o.forgiven + " go" : plain && !maimed ? "from crew gold" : "");
    }).join("");
    var html = (p.tell || []).map(function (l) { return "<p>" + prose(l).replace(/^<p>|<\/p>$/g, "") + "</p>"; }).join("") + chips(p.extra);
    if (F) html += "<h3>The voyage</h3>" + row("Provisions", arrow(F.before, F.after), F.ate ? "the crew ate " + F.ate : "");
    if (owe) html += (F && plain && !maimed ? "" : "<h3>You owe</h3>") + owe;
    if (owe && plain) { if (f.crew) html += row("Crew gold", arrow(b.crew0, b.crew1), "", "sum"); }
    else if (owe) {
      html += "<h3>It came from</h3>" + (b.crew0 ? row("Crew gold", gold(f.crew), b.crew1 ? "" : "all of it") : row("Crew gold", "0", "there was none")) +
        (f.taken.length ? row(f.taken.map(function (t) { return t.n + " " + t.what; }).join(", "), gold(f.worth), "taken from your hold at half price", "red") : "") +
        (f.purse ? row("Your purse", gold(f.purse), b.purse1 ? (f.taken.length ? "" : "nothing in the hold to take") : "all of it", "red") : "") +
        (b.breach || b.stocks ? "" : row(f.purse ? "Left in your purse" : "Your purse, untouched", gold(b.purse1), "", "sum"));
    }
    if (b.breach) html += '<p class="redbox"><b>You broke the Articles.</b> The maimed are still owed ' + gold(b.breach) + ". Morale −20, and the crew are closer to mutiny.</p>";
    if (b.stocks) html += '<p class="linebox"><b>You can\'t pay the port fee.</b> A night in ' + esc(b.stocks) + " costs you 1 action.</p>";
    return '<div class="modal popup orn-rope"><div class="panel popcard mood-paper bill">' + WAX + "<h2>" + esc(p.head || p.title) + "</h2>" + html +
      '<div class="actions"><button class="primary" data-act="' + (p.ok || "closepopup") + '">' + esc(p.okLabel || (p.ok || b.sea ? "Continue" : "Go ashore")) + "</button></div></div></div>";
  }

  function popupHtml() {
    var p = state.location && state.location.popup;
    if (!p) return "";
    var list = (p.chips || p.lines.map(function (l) { return { icon: "rumor", text: l }; }));
    // 3-24: an earned rung is an achievement, shown big.
    if (p.achievement) return '<div class="modal popup orn-rope"><div class="panel popcard mood-paper achievement">' + WAX + '<div class="ach-kicker">Achievement</div><h2 class="ach-title">' + esc(p.title) + "</h2>" + (p.text ? '<div class="prose">' + prose(p.text) + "</div>" : "") +
      '<div class="actions"><button class="primary" data-act="closepopup">Continue</button></div></div></div>';
    if (p.bill) return billHtml(p);
    return '<div class="modal popup orn-rope' + (p.storm ? " stormy" : "") + '">' + (p.storm ? UI.drawBackdrop("storm", true) : "") + '<div class="panel popcard mood-paper">' + WAX + "<h2>" + esc(p.title) + "</h2>" + DIVIDER + (p.text ? '<div class="prose">' + prose(p.text) + "</div>" : "") + chips(list) +
      '<div class="actions">' + (p.back ? '<button class="second" data-act="' + p.back + '">Go back</button>' : "") +
      '<button class="primary" data-act="' + (p.ok || "closepopup") + '">' + esc(p.okLabel || "Continue") + "</button></div></div></div>";
  }
  var jettisonOk = null;
  var signThen = null; // where he was going when the Articles stopped him

  // ---- What the buttons do ----

  UI.handle({
    "shiptab": function (el) { state.location.tab = el.dataset.tab; state.location.say = null; state.location.bark = null; },
    "artpick": function (el) { UI.articleDraft = UI.articleDraft || PC.articles.defaults(); UI.articleDraft[el.dataset.slot] = el.dataset.opt; },
    "artreset": function () { UI.articleDraft = PC.articles.defaults(); },
    // The Articles popup comes before signing, with a way back (§38.7).
    "artask": function () {
      state.location.popup = { title: "Sign the Articles?", text: "You can loosen a term at any time, and the crew will thank you for it.\n\nHarder terms have to wait for the next split. A split is when the crew takes its shares and may sign new Articles, and splits happen only at the start of Winter.",
        chips: [], back: "closepopup", ok: "artsign", okLabel: "Sign them" };
    },
    "artsign": function () {
      state.location.popup = null;
      var r = PC.articles.sign(state, UI.articleDraft || PC.articles.defaults());
      UI.articleDraft = null;
      var text = { accepted: "The crew file up and put their names to it.", cheered: "The crew cheer as they sign.", clean: "You read the terms out and the crew sign without a murmur.", partial: "The crew sign, but there's grumbling.", setback: "The crew sign with sour faces." }[r.outcome];
      var mt = aboard().filter(function (o) { return o.mentor; })[0];
      say("ship:articles", null, text, null, null, { outcome: OUTCOME[r.outcome] ? r.outcome : null, rollType: "Pirate Code", chips: r.effects.map(function (e) { return textChip(/morale/i.test(e) ? "morale" : "pressure", e, /−|-/.test(e) || /pressure/i.test(e) ? "bad" : "good"); }) });
      if (mt && !state.flags.mentor_first_articles) { state.flags.mentor_first_articles = true; state.location.bark = { id: mt.id, line: PC.data.officerLines.mentorFirstArticles }; }
      state.location.tab = "articles";
      if (signThen) {
        var sd = state.location.say || {}, bk = state.location.bark;
        state.location.popup = { title: "The Articles are signed", text: text + (bk ? "\n\n" + (mt.first || "") + ": " + (/^["“]/.test(bk.line) ? bk.line : "“" + bk.line + "”") : ""), lines: [], chips: sd.chips || [],
          ok: "signedgo", okLabel: signThen === "sail" ? "Set sail" : "Begin the hunt" };
        state.location.say = null; state.location.bark = null;
      }
      // Re-signed at the split (§26.9): back to the split screen.
      if (state.split && state.split.step === "resign") { UI.menu = null; state.location.say = null; }
    },
    "artamend": function (el) { var c = PC.articles.amend(state, el.dataset.slot, el.dataset.opt); say("ship:articles", null, "The Articles are read out to the crew.", null, null, { chips: [moraleChip(c.morale)] }); },
    "rally": function () { var r = PC.crew.rally(state); say("ship:crew", null, { clean: "The men roar back at you.", partial: "A few cheers, and some nods.", setback: "The speech falls flat." }[r.outcome], null, null, { outcome: r.outcome, rollType: "Rally Crew", chips: [textChip("ap", "1 action"), moraleChip(r.gain) || textChip("morale", "No change in morale")] }); },
    "drill": function () { PC.crew.drill(state); say("ship:crew", null, "The guns run in and out until the crew can do it in their sleep.", null, null, { chips: [textChip("ap", "1 action"), textChip("hull", "Guns drilled for the rest of the season", "good")] }); },
    "example": function () {
      var r = PC.crew.makeExample(state, "Discipline");
      var fx = { clean: [textChip("pressure", "Pressure −2", "good"), textChip("dread", "Dread +3"), textChip("officer", "Discipline +1 this season", "good")], partial: [textChip("pressure", "Pressure −1", "good"), moraleChip(-5)], setback: [moraleChip(-5)] }[r.outcome];
      say("ship:crew", null, "You make an example of a troublemaker.", null, null, { outcome: r.outcome, rollType: "Discipline", chips: fx });
    },
    "give": function (el) { var n = qty(el); var m = PC.crew.give(state, n); say("ship:give", null, "The gold goes into the crew's chest.", null, null, { chips: [goldChip(-n, "purse"), goldChip(n), moraleChip(m) || textChip("morale", "No change in morale")] }); },
    "rationing": function () { PC.crew.toggleRationing(state); },
    "jettison": function (el) {
      var n = qty(el);
      if ((el.dataset.big === "1" || n > 3) && !jettisonOk) { jettisonOk = { what: el.dataset.what, n: n, dirty: el.dataset.dirty === "1" };
        state.location.popup = { title: "Over the side?", text: "Throw " + n + " " + (el.dataset.what === "provisions" ? "lots of provisions" : el.dataset.what) + " overboard? It can't be fished back out.", chips: [], back: "jetcancel", ok: "jetconfirm", okLabel: "Over the side" };
        return; }
      PC.crew.jettison(state, el.dataset.what, n, el.dataset.dirty === "1");
    },
    "jetconfirm": function () { var j = jettisonOk; jettisonOk = null; state.location.popup = null; if (j) PC.crew.jettison(state, j.what, j.n, j.dirty); },
    "jetcancel": function () { jettisonOk = null; state.location.popup = null; },
    "renameship": function (el) {
      var box = document.getElementById("rn-" + el.dataset.ship);
      var r = PC.crew.renameShip(state, el.dataset.ship, box ? box.value : "");
      toast("She's the " + r.name + " now");
    },
    "makeflag": function (el) {
      var r = PC.hunt.makeFlagship(state, el.dataset.ship);
      say("ship:fleet", null, "You move your flag to the *" + r.ship.name + "*.", null, null, { chips: [textChip("ship", "New flagship: " + r.ship.name, "good"), textChip("ship", r.old.name + (r.captain ? ": " + r.captain + " commands her now" : " is a prize ship now"))] });
    },
    "makefleet": function (el) {
      var sel = document.getElementById("fc-" + el.dataset.ship), pick = el.dataset.officer || (sel ? sel.value : null);
      // The Quartermaster gives up his post for a ship: said first (1-34).
      var o = aboard().filter(function (x) { return x.id === pick; })[0], ship = (state.fleet || []).filter(function (x) { return x.id === el.dataset.ship; })[0];
      var warn = o && ship ? PC.officers.qmWarning(o, "the *" + (ship.name || ship.cls) + "*") : null;
      if (warn) { el.dataset.officer = pick; if (UI.confirmFirst(el, "Give up your Quartermaster?", warn, "Give " + (o.gender === "f" ? "her" : "him") + " the ship")) return; }
      var r = PC.officers.makeFleetShip(state, el.dataset.ship, pick);
      say("ship:fleet", null, r.line, null, null, { chips: [textChip("ship", "Fleet ship: " + (function (f) { return f ? f.name || f.cls : ""; })((state.fleet || []).filter(function (x) { return x.id === el.dataset.ship; })[0])),
        textChip("officer", (r.officer.first + " " + (r.officer.last || "")).trim() + " +1 rung"),
        r.passed.length ? textChip("officer", r.passed.join(", ") + " −1 rung: passed over", "bad") : null] });
    },
    "movehands": function (el) {
      var f = (state.fleet || []).filter(function (x) { return x.id === el.dataset.ship; })[0];
      var d = val(el.dataset.for) - f.crew;
      if (!d) throw new Error("Set how many hands you want aboard her first.");
      var toFlag = d < 0, r = PC.crew.moveHands(state, toFlag ? f.id : "flagship", toFlag ? "flagship" : f.id, Math.abs(d));
      say("ship:fleet", null, plural(r.n, "hand") + (toFlag ? " come back aboard the flagship from the " : " go across to the ") + (f ? f.name || f.cls : "ship") + ".", null, null,
        { chips: [textChip("officer", Object.keys(r.tiers).map(function (t) { return r.tiers[t] + " " + t; }).join(", "))] });
    },
    "forge": function () { var f = PC.forgery.roll(state); toast(f.outcome === "setback" ? "The papers won't pass" : "Papers for " + f.budget + " units"); },
    "forgereroll": function () { PC.forgery.reroll(state); },
    "forgeapply": function () {
      var picks = {};
      document.querySelectorAll(".forgewhat").forEach(function (el) { picks[el.value] = val("q-forge-" + el.dataset.i); });
      var r = PC.forgery.apply(state, picks);
      toast(r.cleared.length ? "Cleared: " + r.cleared.join(", ") : "Nothing cleared");
    },
    "hang": function (el) { PC.items.hang(state, el.dataset.item); },
    "takedown": function (el) { PC.items.takeDown(state, el.dataset.item); },
    // Set Sail or Hunt, pressed before the Articles: he signs, then goes on
    // to whichever it was (Playtest Pins 0.13, 1-25).
    "signedgo": function (el) {
      var then = signThen;
      signThen = null; state.location.popup = null; UI.menu = null;
      if (then === "sail") UI.handlers.openmap(el);
      else if (then === "hunt") { var h = PC.hunt.canHunt(state); if (h.ok) { var hb = document.createElement("button"); hb.dataset.act = "hunt"; hb.textContent = "Hunt for Prizes"; UI.handlers.hunt(hb); } else toast(h.why); }
    },
    "firstsigning": function (el) {
      signThen = el.dataset.then || null;
      UI.menu = "ship";
      state.location.tab = "articles";
      state.location.say = null; state.location.bark = null;
    },
    "captab": function (el) { capTab = el.dataset.tab; },
    "openmenu": function (el) {
      signThen = null;
      // The lit object puts its menu away again.
      if (el.classList && el.classList.contains("tobj") && el.classList.contains("on")) { UI.menu = null; UI.menuReturn = null; return; }
      if (/^officer:/.test(el.dataset.menu || "") && UI.menu === "captain") { UI.menuReturn = "captain"; UI.menu = el.dataset.menu; return; }
      // Pin 1-29: an officer's Notes opened from the Ship menu close back to it.
      UI.menuReturn = UI.menu === "ship" && /^officer:/.test(el.dataset.menu || "") ? "ship" : null;
      UI.menu = el.dataset.menu;
      if (UI.menu === "journal") { journalTab = el.dataset.tab || "quests"; questSel = logSel = null; if (journalTab !== "notes") state.journalDot = false; }
      if (UI.menu === "ship" && el.dataset.tab && state.location) state.location.tab = el.dataset.tab;
      if (UI.menu === "ship" && state.location) { if (state.location.say && /^ship/.test(state.location.say.to || "")) state.location.say = null; state.location.bark = null; }
    },
    "closemenu": function () { signThen = null; UI.menu = UI.menuReturn && /^officer:/.test(UI.menu || "") ? UI.menuReturn : null; UI.menuReturn = null; },
    "questsel": function (el) { questSel = el.dataset.id; },
    "logsel": function (el) { logSel = el.dataset.id; },
    "allskills": function () { showAllSkills = !showAllSkills; },
    "setreduce": function () { settings.reduceMotion = !settings.reduceMotion; saveSettings(); },
    "setdev": function () { settings.dev = !settings.dev; saveSettings(); },
    "equip": function (el) { PC.items.equip(state, el.dataset.item, el.dataset.key); },
    "unequip": function (el) { PC.items.unequip(state, el.dataset.key); },
    "useitem": function (el) { toast(PC.items.use(state, el.dataset.item)); },
    "prisrelease": function (el) { var r = PC.bounties.releasePrisoner(state, el.dataset.id, false); toast(r.lines.join(" ")); },
    "priskill": function (el) { var r = PC.bounties.releasePrisoner(state, el.dataset.id, true); toast(r.lines.join(" ")); },
  });

  // For the files after this one.
  UI.journalTab = function () { return journalTab; };
  UI.shipTab = function () { return state && state.location ? state.location.tab || (state.articles ? "crew" : "articles") : null; };
  Object.assign(UI, { popupHtml: popupHtml, menuHtml: menuHtml, shipMenu: shipMenu, lockAttr: lockAttr });
})();
