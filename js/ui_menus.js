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
    STORES = UI.STORES, OUTCOME = UI.OUTCOME, ic = UI.ic, settings = UI.settings,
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
  // The head of a full page: a name, one line under it, the close button beside.
  function pageHead(title, sub, pic) {
    return '<header class="mhead">' + (pic ? '<img src="' + assetUrl(PC.creator.smallPortrait(pic)) + '" alt="">' : "") + "<div><h2>" + esc(title) + '</h2><p class="msub">' + sub + "</p></div></header>";
  }
  // What's folded open on these pages: never saved, forgotten when the page closes.
  var fold = null;
  function menuShip() {
    if (!state.location) return "<h2>The Ship</h2><p class=\"note\">Only in port.</p>";
    if (state.shipless || state.jail) return "<h2>The Ship</h2><p class=\"note\">" + (state.jail ? "You're in no position to give orders." : "You have no ship.") + "</p>";
    var lock = shipLock(false), tab = shipTabNow(), fl = myFleet();
    var away = lock ? " · " + esc(lock) + ": you can look, but nothing changes." : state.current.screen !== "node" ? " · Away from port: what takes an action waits until you're back." : "";
    return (tab === "fleet" ? pageHead("Your Fleet", plural(1 + fl.length, "ship") + (fl.length ? " · Speed " + PC.combat.speedsIn(state, "Fair", state.ship).mine + " together" : "") + " · hold " + PC.crew.slotsUsed(state) + " of " + PC.crew.holdCapacity(state) + away)
      : pageHead(state.ship.name, "Your " + esc(state.ship.type.toLowerCase()) + (tab === "cargo" && !lock ? ' · <button class="link" data-act="fold" data-k="rename:flagship">rename her</button>' : "") + away)) + shipMenu();
  }
  function myFleet() { return (state.fleet || []).filter(function (f) { return !f.out && !f.ally; }); }
  function shipTabNow() { var tab = state.location.tab || (state.articles ? "crew" : "articles"); return tab === "officers" ? "crew" : tab; }

  function shipMenu() {
    var tab = shipTabNow();
    return tabRow(SHIP_TABS, tab, "shiptab") + '<div class="mpage mp-' + tab + '">' + barkHtml() + sayFor("ship") + ({ articles: articlesTab, crew: crewTab, fleet: fleetTab, cargo: cargoTab, cabin: cabinTab })[tab]() + "</div>";
  }

  // An officer's bark: a small card in the corner of the screen (§38.6).
  function barkHtml() {
    var b = state.location && state.location.bark;
    if (!b) return "";
    var o = aboard().filter(function (x) { return x.id === b.id; })[0];
    if (!o) return "";
    return '<div class="bark" style="position:relative;right:auto;top:auto;width:auto;max-width:560px;margin:4px 0 12px">' + officerFace(o, 40, 50) +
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
      "<li>" + (rd.cheer ? "The crew will cheer: morale +" + rd.cheer + "." : rd.dr == null ? "The crew will accept these terms." : "These terms have to be read out to the crew: a Pirate Code check.") + "</li>" +
      "<li>In port: " + (rep.pool === 1 ? "word of fair terms; crew pools as usual." : "crew pools " + (rep.pool > 1 ? "+" : "−") + Math.abs(Math.round((rep.pool - 1) * 100)) + "% at every port.") + "</li>" +
      "<li>You can always loosen a term. Harder terms wait for the Winter split.</li></ul>" + "</div></div>";
    if (!signed_) {
      // The read-out is a note on Sign the Articles, not a button of its own (#18 of the build 0.9 pins).
      html += '<div class="actions"><button class="primary" data-act="artask"' + lockAttr(shipLock(false)) + '>Sign the Articles</button><button class="secondary" data-act="artreset">Reset to Standard</button></div>' +
        (check ? '<p class="note" style="margin:6px 0 0">A check follows: reading the Articles to the crew, Pirate Code (' + tierWord(check.tier) + ").</p>" : "");
    }
    return html;
  }

  // The crew (4b): four figures, the officers as rows, then what he can do with
  // the crew. What a roll's results do is behind its odds.
  function crewTab() {
    var c = state.crew, C = PC.crew, sh = state.ship, food = C.food(state), L = shipLock(true), F = shipLock(false), noAp = !state.ap.left ? "No actions left this season" : null;
    var fig = function (label, n, sub) { return '<div class="fig"><span>' + label + "</span><b>" + n + "</b> <small>" + sub + "</small></div>"; };
    var left = '<div class="figs">' + fig("Hands", c.count, "of " + sh.crewMax + (c.wounded ? ", " + c.wounded + " wounded" : ", " + UI.sailWords("min ", "").replace("you can sail her alone", "none needed"))) + fig("Morale", c.morale, esc(C.band(c.morale).toLowerCase())) +
      fig("Crew gold", gold(state.money.crew), gold(Math.round(C.oneShare(state))) + " a share") + fig("Provisions", food, esc(state.location && PC.world.apOfFood ? UI.wholeActions(PC.world.apOfFood(state)) : seaTime(food))) + "</div>" +
      "<h3>Officers</h3>" + officersRow();
    // Prisoners and captives (§17.4.4; M9 PR 3): listed together; a prisoner can be released or killed.
    var pris = PC.bounties ? PC.bounties.prisoners(state) : [];
    if (pris.length || state.captives) left += "<h3>Prisoners and Captives</h3>" + (state.captives ? '<p class="small">' + plural(state.captives, "captive") + " aboard, to be freed at a free port for a reward.</p>" : "") + '<div class="trows">' +
      pris.map(function (p) {
        return '<div class="trow"><span class="tn"><b>' + esc(p.name) + "</b><small>" + (p.kind === "bounty" ? "wanted by the Admiralty: Lieutenant Howe pays the alive rate" : p.kind === "wanted" ? "the Admiral's man: bring him to the Admiralty House in Norfolk" : "a French straggler: Lieutenant Howe pays " + PC.data.bounties.STRAGGLER_REWARD) + "</small></span>" +
          '<button class="secondary buy" data-act="prisrelease" data-id="' + esc(p.id) + '">Let him go</button><button class="secondary buy" data-act="priskill" data-id="' + esc(p.id) + '">Kill him</button></div>';
      }).join("") + "</div>";
    var has = PC.data.economy.TIER_ORDER.filter(function (t) { return c.tiers[t]; });
    var right = "<h3>The Crew</h3>" + '<p class="crewline">' + has.map(function (t) { return UI.tip(c.tiers[t] + " " + t, TIER_TIP[t], t); }).join(", ") + " · " +
      UI.tip("Skill " + C.skill(state), "The average worth of your hands, from Green (0) to Veteran (3)." + (c.raw > 0.25 * c.count ? " It's 1 lower this season: over a quarter of the crew are raw." : " It drops by 1 in a season when raw hands are over a quarter of the crew."), "Skill") + " · " +
      UI.tip("Discipline " + C.discipline(state), "How well the crew follow orders. Your Quartermaster, Strict Articles and making an example all feed it.", "Discipline") + " · " +
      UI.tip("Crew Rating " + C.crewRating(state), "Skill and Discipline together: what the crew add in a fight.", "Crew Rating") + (C.drilled(state) ? " · guns drilled" : "") + "</p>";
    var rallied = C.usedThisSeason(state, "rally"), drilled = C.usedThisSeason(state, "drill"), ex = C.canMakeExample(state), R = PC.data.meterRules, purse = state.money.purse, giving = fold === "give" && purse > 0 && !F;
    right += sayFor("ship:crew") + sayFor("ship:give") + opts([
      opt({ act: "rally", label: "Rally the crew", ap: 1, cost: "1 action", check: rallied ? null : PC.checks.assess(state, C.rallyCheck(state)), meta: "Lifts morale. Once a season.", odds: "Clean: morale +10. Partial: +5. Setback: nothing.",
        lock: L || (rallied ? "Done this season" : noAp) }),
      opt({ act: "drill", label: "Drill the guns", ap: 1, cost: "1 action", meta: "+1 Gunnery for the rest of the season.", lock: L || (drilled ? "Done this season" : C.skill(state) >= 2 ? "They're skilled enough already" : noAp) }),
      opt({ act: "fold", attrs: 'data-k="give" aria-expanded="' + giving + '"', label: "Give them gold", meta: "From your purse, for morale.", lock: F || (purse > 0 ? null : "Your purse is empty") }),
    ]);
    if (giving) right += '<div class="unfold"><div class="buyrow">' + qstep("q-give", Math.min(purse, c.count * 5 * 2), purse, 1, true, Math.min(10, purse)) + '<button class="secondary" data-act="give" data-for="q-give">' +
      totalSlot(function () { var n = val("q-give"); return "Give " + gold(n) + " · morale +" + (n > 0 ? C.giftMorale(state, n) : 0); }, "") + '</button></div><p class="note">+1 morale for every ' + R.GIFT_GOLD_PER_MORALE + " gold a head, at most +10 a gift and +15 a season.</p></div>";
    right += opts([
      opt({ act: "rationing", label: "Cut the rations", cost: c.rationing ? "on" : "off", meta: c.rationing ? "The crew eat a quarter less. Press again to lift it." : "The crew eat a quarter less, and may resent it: a Ration Stores check each season says how much.", lock: F }),
      opt({ act: "example", label: "Make an example", check: ex.ok ? PC.checks.assess(state, { type: "Discipline", dr: 2 }) : null, meta: "Punish a troublemaker. Once a season.",
        odds: "Clean: Pressure −2, Discipline +1 for the season, Dread up. Partial: Pressure −1, morale −5. Setback: morale −5.", lock: F || (ex.ok ? null : ex.why) }),
    ]);
    return '<div class="mcols"><div>' + left + "</div><div>" + right + "</div></div>";
  }

  // The Fleet view (A2-A3 of the M5 playtest): every ship you hold, her
  // captain, the hands aboard and what she adds to the pooled hold. Hands
  // move between the flagship and fleet ships, free, outside a battle.
  // Rename a ship (3-23): free, in port or at sea, never in a battle.
  function renameRow(id, name) {
    if (fold !== "rename:" + id || shipLock(false)) return "";
    return '<div class="unfold"><div class="buyrow"><input type="text" class="namebox" id="rn-' + esc(id) + '" maxlength="' + PC.crew.NAME_MAX + '" value="' + esc(name) + '" aria-label="Her new name">' +
      '<button class="secondary" data-act="renameship" data-ship="' + esc(id) + '">Rename her</button></div><p class="note">No "the": the log adds its own.</p></div>';
  }

  // The fleet (4d; redone in build 0.15, PR 3, mockups 9g-9i): the flagship,
  // then every other ship. Each opens to all he can do with her: carry the
  // flag, a captain, a new name, and the hands and guns moving both ways.
  // Her figures, without opening her (Playtest Pins 0.15, 2-15, 2-18).
  function figures(crew, most, hurt, min, speed, hold) {
    return crew + " of " + (most || crew) + " hands" + (hurt ? ", " + hurt + " wounded" : "") + (min ? " (min " + min + ")" : "") + " · Speed " + speed + " · hold " + (hold || 0);
  }
  var fleetSel = null, captPick = null;
  function fleetTab() {
    var fl = myFleet(), sh = state.ship, lk = shipLock(false);
    var name = function (o) { return esc((o.first + " " + (o.last || "")).trim()); };
    var on = aboard().filter(function (o) { return (o.aboard || "flagship") === "flagship"; });
    var flag = UI.yardShip(sh.type, esc(sh.name), sh, "your flagship · " + esc(sh.type.toLowerCase()) + (on.length ? " · " + plural(on.length, "officer") + " aboard" : ""),
      figures(state.crew.count, sh.crewMax, state.crew.wounded, PC.crew.sailMin(state), sh.speed, sh.cargo));
    if (!fl.length) return sayFor("ship:fleet") + '<div class="shipcards">' + flag + '</div><p class="note">No other ships yet. After a battle you can keep a captured ship as a prize ship (her hold joins yours) or a fleet ship (an officer captains her and she fights beside you).</p>';
    var f = fleetSel === "none" ? null : fl.filter(function (x) { return x.id === fleetSel; })[0] || fl[0];
    return sayFor("ship:fleet") + '<div class="fleetcols"><div>' + flag + '<p class="note flead">Open a ship to see what you can do with her. Moving hands and guns is free, any time but in a battle.</p></div><div class="fships">' + fl.map(function (x) {
      var capt = x.officer ? (state.officers || []).filter(function (o) { return o.id === x.officer && !o.gone; })[0] : null, open = x === f;
      return '<section class="fship' + (open ? " open" : "") + '"><button type="button" class="fhead_" data-act="fleetsel" data-ship="' + esc(x.id) + '" aria-expanded="' + open + '">' +
        UI.yardShip(x.cls, dirtyName(x.name || x.cls, x.dirty, false, true), x, (x.kind === "fleet" ? "fleet ship · " + (capt ? name(capt) + ", " + esc(capt.type) : "no captain") : "prize ship") + (x.name ? " · " + esc(x.cls.toLowerCase()) : "") + "", figures(x.crew || 0, x.crewMax, x.wounded, x.crewMin, x.speed, x.cargo)) + UI.CARET + "</button>" + (open ? shipOrders(x, lk, name) : "") + "</section>";
    }).join("") + "</div></div>";
  }
  // What a ship is like to sail and to keep, beside the one he has (Playtest
  // Pins 0.15, B-4): a big ship is a project, and says so before he takes her.
  function flagFacts(s) {
    var E = PC.data.economy, home = N().here(state), nd = N().nodeData(home), min = PC.crew.minAsFlagship(s.cls, s.crewMin);
    var c = PC.data.hunt.CLASSES[s.cls] || {}, or = function (v, d) { return v == null || isNaN(v) ? d || 0 : v; };
    if (nd.kind === "ocean" || !nd.portFeeBase) { home = "ocracoke"; nd = N().nodeData(home); }
    return { speed: or(s.speed, c.speed), handling: or(s.handling, c.handling), min: min, half: PC.crew.half(min), crewMax: or(s.crewMax, c.crewMax), guns: or(s.gunsMax, c.guns), hold: or(s.cargo, c.cargo), hull: or(s.hullMax, c.hull), fee: N().portFee(state, home, s.size || c.size || 1), port: nd.name, repair: or(s.hullMax, c.hull) * E.REPAIR_PER_HP };
  }
  function flagCompare(f) {
    var sh = state.ship, a = flagFacts({ cls: sh.type, crewMin: sh.crewMin, speed: sh.speed, handling: sh.handling, crewMax: sh.crewMax, gunsMax: sh.gunsMax, cargo: sh.cargo, hullMax: sh.hullMax, size: sh.size }), b = flagFacts(f);
    var line = function (what, k, more) { var x = a[k], y = b[k]; return '<tr><td>' + what + "</td><td>" + gold(x) + "</td><td><b" + (x === y ? "" : ' class="' + ((more ? y > x : y < x) ? "good" : "bad") + '"') + ">" + gold(y) + "</b></td></tr>"; };
    return '<table class="grid"><tr><th></th><th>' + esc(sh.name) + "</th><th>" + esc(f.name || f.cls) + "</th></tr>" + line("Speed", "speed", true) + line("Handling", "handling", true) + line("Hands to hunt", "min") + line("Hands to make port", "half") + line("Hull", "hull", true) + line("Gun ports", "guns", true) + line("Berths", "crewMax", true) + line("Hold", "hold", true) +
      line("Port fee, " + esc(b.port), "fee") + line("Full repair, about", "repair") + "</table>";
  }
  UI.flagFacts = flagFacts;
  function shipOrders(f, lk, name) {
    // Any ship can carry the flag (1-30).
    var fg = PC.hunt.canMakeFlagship(state, f.id), why = lk || (fg.ok ? null : fg.why), prize = f.kind !== "fleet", cc = prize ? PC.officers.canCommission(state, f.id) : null, noC = prize ? lk || (cc.ok ? null : cc.why) : null, asking = prize && !noC && fold === "captain:" + f.id, moving = !why && fold === "flag:" + f.id;
    var html = '<div class="fbody"><div class="fbtns' + (prize ? " odd" : "") + '"><button class="second' + (moving ? " on" : "") + '" data-act="fold" data-k="flag:' + esc(f.id) + '" aria-expanded="' + moving + '"' + (why ? " disabled" : "") + ">Make her your flagship" + (why ? "<small>" + esc(why) + "</small>" : "") + "</button>" +
      (prize ? '<button class="second' + (asking ? " on" : "") + '" data-act="fold" data-k="captain:' + esc(f.id) + '" aria-expanded="' + asking + '"' + (noC ? " disabled" : "") + ">Make her a fleet ship" + (noC ? "<small>" + esc(noC) + "</small>" : "") + "</button>" : "") +
      '<button class="second" data-act="fold" data-k="rename:' + esc(f.id) + '"' + (lk ? " disabled" : "") + ">Rename her</button></div>" + renameRow(f.id, f.name || "");
    if (moving) html += '<div class="unfold flagcmp">' + flagCompare(f) + '<button class="primary" data-act="makeflag" data-ship="' + esc(f.id) + '">Move your flag to the ' + esc(f.name || f.cls.toLowerCase()) + "</button></div>";
    if (asking) {
      // An officer from the flagship captains her (3-15). The Quartermaster is said to give up his post right here (1-34).
      var o = cc.officers.filter(function (x) { return x.id === captPick; })[0] || cc.officers[0], warn = PC.officers.qmWarning(o, "the " + (f.name || f.cls));
      html += '<div class="whocapt"><h3>Who captains her?</h3>' + cc.officers.map(function (x) {
        return '<button type="button" class="captopt' + (x === o ? " on" : "") + '" data-act="captpick" data-officer="' + esc(x.id) + '" aria-pressed="' + (x === o) + '"><span><b>' + name(x) + "</b><small>" + esc(x.type) + (x.mentor ? ", your mentor" : "") + (x.quartermaster ? ", your Quartermaster" : "") + "</small></span></button>";
      }).join("") + (warn ? '<p class="warn">' + esc(warn) + "</p>" : "") + '<p class="note">She fights beside you then. Her captain gains a rung, and his berth on your flagship opens.</p>' +
        '<button class="primary" data-act="makefleet" data-ship="' + esc(f.id) + '" data-officer="' + esc(o.id) + '">Give ' + name(o) + " the " + esc(f.name || f.cls.toLowerCase()) + "</button></div>";
    }
    return html + movePanel(f, dirtyName(f.name || f.cls, false, false, true), lk) + "</div>";
  }

  // Hands and guns in one place (4d). The arrow points at the ship that gets
  // them. Each box is what she'd have; the flagship's number follows it.
  function movePanel(f, her, lk) {
    var C = PC.crew, both = function (can) { return { to: can(state, "flagship", f.id), back: can(state, f.id, "flagship") }; };
    var hands = both(C.canMoveHands), guns = both(C.canMoveGuns), g = C.shipGuns(state, f.id), sh = state.ship, count = state.crew.count;
    // The hands each needs just to sail, under her count (ruled December 30, 2026).
    var needs = function (n) { return n ? '<small class="needs">min ' + n + "</small>" : ""; };
    var row = function (what, id, have, mine, myMax, herMax, can, myMin, herMin) {
      var ok = !lk && (can.to.ok || can.back.ok);
      var whyNot = can.to.why === can.back.why ? can.to.why : "To her: " + (can.to.why || "").toLowerCase() + ". Back: " + (can.back.why || "").toLowerCase();
      var arrow = function (d, label, glyph) { return ok ? '<button type="button" class="arr" data-step="' + id + '" data-d="' + d + '" aria-label="' + label + '">' + glyph + "</button>" : '<span class="arr off" aria-hidden="true">' + glyph + "</span>"; };
      return '<div class="mvrow"><span class="mvw">' + what + '</span><span class="mvn">' + totalSlot(function () { return "<b>" + (mine + have - (ok ? val(id) : have)) + "</b>"; }, "") + "<small>of " + myMax + "</small>" + needs(myMin) + "</span>" +
        arrow(-1, "Bring one to your flagship", "◂") + '<span class="mvto">move</span>' + arrow(1, "Send one to her", "▸") +
        '<span class="mvn">' + (ok ? '<input id="' + id + '" type="number" inputmode="numeric" aria-label="' + what + ' aboard her" min="' + (have - can.back.max) + '" max="' + (have + can.to.max) + '" value="' + have + '">' : "<b>" + have + "</b>") + "<small>of " + herMax + "</small>" + needs(herMin) + "</span></div>" +
        (ok || lk ? "" : '<p class="note">' + esc(whyNot) + ".</p>");
    };
    var hid = "q-mv-" + f.id, gid = "q-gn-" + f.id;
    var say_ = function () {
      var h = document.getElementById(hid) ? val(hid) - f.crew : 0, n = document.getElementById(gid) ? val(gid) - g.guns : 0, btn = document.querySelector('[data-act="movefleet"]'), to = function (d) { return " to the " + (d > 0 ? (f.name ? "<i>" + esc(f.name) + "</i>" : esc(f.cls.toLowerCase())) : "<i>" + esc(sh.name) + "</i>"); };
      if (btn) btn.disabled = !h && !n;
      if (!h && !n) return "Nothing to move yet";
      if (h && n && (h > 0) === (n > 0)) return "Move " + plural(Math.abs(h), "hand") + " and " + plural(Math.abs(n), "gun") + to(h);
      return "Move " + [h ? plural(Math.abs(h), "hand") + to(h) : "", n ? plural(Math.abs(n), "gun") + to(n) : ""].filter(Boolean).join(" and ");
    };
    return '<div class="mvbox stepper"><div class="mvhead"><b>' + esc(sh.name) + "</b><b>" + her + "</b></div>" +
      row("Hands", hid, f.crew, count, sh.crewMax, f.crewMax, hands, C.sailMin(state), f.crewMin || 0) + row("Guns", gid, g.guns, sh.guns, sh.gunsMax, g.max, guns) +
      '<button class="primary wide" data-act="movefleet" data-ship="' + esc(f.id) + '"' + (lk ? " disabled" : "") + ">" + (lk ? esc(lk) : totalSlot(say_, "")) + "</button></div>" +
(hands.to.ok || hands.back.ok ? '<p class="note">Your greenest hands go first.</p>' : "");
  }

  function officerCard(o, full) {
    var t = PC.data.creator.OFFICER_TYPES.filter(function (x) { return x.id === o.type; })[0];
    var traits = [o.voice, o.secondary, o.third, o.unique && o.unique !== o.voice ? o.unique : null].filter(Boolean);
    return '<div class="person" style="margin:12px 0">' + officerFace(o, 80, 100) + '<div class="pmain"><div class="namecard"><b>' + esc((o.first + " " + (o.last || "")).trim()) + "</b>" +
      '<span class="role">' + esc(o.type + (officerRole(o) ? " · " + officerRole(o) : "")) + "</span>" + relWord(PC.npcs.rungName(o.rung)) + "</div>" +
      (traits.length ? '<p class="small" style="margin:0"><i>' + esc(traits.join(", ")) + "</i></p>" : "") +
      (t ? '<p class="small" style="margin:2px 0">' + esc(t.perk) + "</p>" : "") +
      (o.mentor && t ? '<p class="small" style="margin:2px 0">Old Lessons: ' + esc(t.lessons) + "</p>" : "") +
      (full ? "" : '<button class="link small" data-act="openmenu" data-menu="officer:' + esc(o.id) + '">Notes ›</button>') + "</div></div>";
  }

  // The officers aboard as rows; a row opens his notes (pin 1-29: they close back here).
  function officersRow() {
    var list = aboard(), T = PC.data.creator.OFFICER_TYPES;
    var row = function (o) {
      var ty = T.filter(function (x) { return x.id === o.type; })[0], role = officerRole(o);
      return '<button class="orow" data-act="openmenu" data-menu="officer:' + esc(o.id) + '">' + officerFace(o, 62, 76) + '<span class="ot"><b>' + esc((o.first + " " + (o.last || "")).trim()) + "</b><span>" + esc(o.type + (role ? " · " + role : "")) + "</span>" + (ty ? "<small>" + esc(ty.perk) + "</small>" : "") + "</span>" + relWord(PC.npcs.rungName(o.rung)) + "</button>";
    };
    var q = state.actingQM && state.actingQM.active ? '<div class="orow still">' + sil(62, 76) + '<span class="ot"><b>' + esc(state.actingQM.full) + "</b><span>Acting Quartermaster</span><small>The crew elected one of their own. No bonuses; a real officer wins the next vote.</small></span></div>" : "";
    var types = {}; list.forEach(function (o) { types[o.type] = 1; });
    var open = T.filter(function (t) { return !types[t.id]; });
    return '<div class="orows">' + q + list.map(row).join("") + '</div><p class="note">' + (open.length ? UI.tip(plural(open.length, "empty berth"), "You can have one of each kind. Still wanted: " + open.map(function (t) { return t.id; }).join(", ") + ". Hiring a kind you already have replaces the old one.", "Officers") + ". Hire officers at a tavern." : "Every officer's berth is filled.") + "</p>";
  }

  // The ship (4c): her figures, what's in the hold, and the two jobs he can do once a season.
  function cargoTab() {
    var sh = state.ship, hp = Math.max(0, Math.min(100, 100 * sh.hull / sh.hullMax)), lk = shipLock(false);
    var line = function (k, v) { return '<div class="kv"><span>' + k + "</span><b>" + v + "</b></div>"; };
    var html = renameRow("flagship", sh.name) + '<div class="mcols"><div><div class="shipfig">' + shipArtHtml(sh.type, false, 2) + '<div><span class="hbar" role="img" aria-label="Hull ' + Math.round(hp) + ' percent"><i style="width:' + hp + "%;background:" + (hp < 50 ? "var(--bad)" : "var(--accent)") + '"></i></span>' +
      line("Hull", Math.round(sh.hull) + " of " + sh.hullMax) + line("Guns", sh.guns + " of " + sh.gunsMax) + line("Speed", sh.speed) + (sh.rigging === "frayed" ? line("Rigging", "frayed") : "") + "</div></div>";
    html += '<div class="holdhead"><h3>In the Hold</h3><b>' + PC.crew.slotsUsed(state) + " of " + PC.crew.holdCapacity(state) + "</b></div>" + holdBarHtml(holdNow());
    var rows = [{ what: "provisions", label: "Provisions", n: state.provisions, dirty: false }];
    ["clean", "dirty"].forEach(function (k) { if (state.cargo.treasure[k]) rows.push({ what: "treasure", label: UI.tip("Treasure", "Treasure packs five to a cargo slot.", "Treasure", "plain"), n: state.cargo.treasure[k], dirty: k === "dirty" }); });
    Object.keys(state.cargo.goods).forEach(function (g) { ["clean", "dirty"].forEach(function (k) { var n = state.cargo.goods[g][k]; if (n) rows.push({ what: g, label: esc(g), n: n, dirty: k === "dirty" }); }); });
    html += '<div class="trows">' + rows.map(function (r) {
      var k = "jet:" + r.what + ":" + (r.dirty ? 1 : 0), info = PC.data.goods[r.what], open = fold === k && r.n > 0 && !lk;
      return '<div class="trow"><span class="tn"><b>' + (r.dirty ? dirtyName(r.what === "treasure" ? "Treasure" : r.what, true) : r.label) + "</b>" + (info && info.stores ? " " + STORES : "") + '</span><b class="have">' + r.n + "</b>" + (r.n ? '<button class="secondary buy" data-act="fold" data-k="' + esc(k) + '" aria-expanded="' + open + '"' + lockAttr(lk) + ">Throw overboard</button>" : "") + "</div>" +
        (open ? '<div class="unfold"><div class="buyrow">' + qstep("q-jet", 1, r.n, 1, true) + '<button class="secondary" data-act="jettison" data-what="' + esc(r.what) + '" data-dirty="' + (r.dirty ? 1 : 0) + '" data-for="q-jet" data-big="' + (r.what === "treasure" ? 1 : 0) + '">' + totalSlot(function () { return "Throw " + val("q-jet") + " overboard"; }, "") + "</button></div></div>" : "");
    }).join("") + "</div></div><div><h3>Once a Season</h3>" + sayFor("ship:stores") + forgeBlock();
    // Open the stores (§24.12).
    var used = PC.crew.usedThisSeason(state, "stores"), choices = PC.crew.storeChoices(state), need = PC.crew.storesNeeded(state), locked = lk || (used ? "Opened this season" : choices.length ? null : "You need " + need + " drink or tobacco for " + plural(state.crew.count, "hand"));
    html += opts(locked ? [opt({ act: "stores", label: "Open the stores", lock: locked })] : choices.map(function (c) {
      return opt({ act: "stores", attrs: 'data-good="' + esc(c.good) + '"', label: "Open the " + c.good.toLowerCase(), cost: need + " of it", meta: "For the crew: morale +" + c.morale + "." });
    }));
    return html + "</div></div>";
  }

  // Forge a Clearance (§20.3): roll first, then pick what to clear.
  function forgeBlock() {
    var FG = PC.forgery, f = FG.rec(state), stk = FG.stacks(state);
    var html = '<div class="svc"><h4>Forged Papers</h4>';
    if (!f) {
      var c = FG.canForge(state);
      return opts([opt({ act: "forge", label: "Forge a Clearance", ap: 1, cost: "1 action", check: c.ok ? PC.checks.assess(state, FG.check(), { conditions: [] }) : null, meta: "Makes dirty cargo clean, in port or at sea.",
        odds: "Clean: papers for about " + FG.budget(state, "clean") + " units. Partial: about " + FG.budget(state, "partial") + ". Setback: they won't pass, and this season's try is spent. Precious goods take two units each.", lock: c.ok ? (shipLock(false) || null) : c.why })]);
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

  // The logbook (§41.12; build plan PR 9): one open book for the Journal, Rumors
  // and Notes, turned by its ribbons (the Log is in the Developer menu, 2-4). Left page: what there is;
  // right page: the one you're reading.
  var questSel = null;
  function logbook(on, left, right) {
    var ribs = [["quests", "Journal", "journal"], ["rumors", "Rumors", "rumors"], ["notes", "Notes", "journal"]];
    return '<h2 class="srh">' + ribs.filter(function (b) { return b[0] === on; })[0][1] + '</h2><div class="logbook lb-' + on + '"><nav class="ribs">' + ribs.map(function (b) {
      return '<button class="rib rib-' + b[0] + (b[0] === on ? " on" : "") + '" data-act="openmenu" data-menu="' + b[2] + '" data-tab="' + b[0] + '"' + (b[0] === on ? ' aria-current="true"' : "") + "><span>" + b[1] + "</span></button>";
    }).join("") + '</nav><div class="book mood-paper"><div class="pg left">' + left + '</div><div class="pg right">' + right + "</div></div></div>";
  }
  function entry(act, id, on, name, sub) {
    return '<button class="entry' + (on ? " on" : "") + '" data-act="' + act + '" data-id="' + esc(id) + '"' + (on ? ' aria-current="true"' : "") + "><b>" + name + "</b>" + (sub ? '<span class="small">' + sub + "</span>" : "") + "</button>";
  }
  function menuJournal() {
    if (journalTab === "notes") return logbookNotes(); // Notes moved into the Journal (B27)
    var q = PC.quests.journal(state), id = function (j) { return j.id || j.name; };
    var open = q.filter(function (j) { return j.status !== "done"; }), done = q.filter(function (j) { return j.status === "done"; });
    var j = q.filter(function (x) { return id(x) === questSel; })[0] || open[0] || done[0];
    var row = function (x) { return entry("questsel", id(x), x === j, esc(x.name), x.deadline && x.status !== "done" ? '<span class="dl' + (x.lastSeason ? " last" : "") + '">' + esc(x.deadline) + "</span>" : ""); };
    return logbook("quests", '<div class="under' + (open.length === 1 && open[0] === j ? " one" : "") + '"><h3 class="pgh">Under way</h3>' + (open.length ? open.map(row).join("") : '<p class="note">No quests open.</p>') + "</div>" + (done.length ? '<h3 class="pgh lesser">Done</h3><div class="donelist">' + done.map(row).join("") + "</div>" : ""),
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
  // The letter of marque, shown as a state, not a tag (§28.7); what it does is a tap away.
  function letterLine() {
    var l = PC.letters.letter(state);
    if (!l) return '<p class="letterline"><b>' + UI.tip("No letter", "A letter of marque makes some nations' ships lawful prizes. Without one, every prize but a pirate is dirty: only a fence buys her cargo, and her nation holds it against you.", "Letter of marque") + ":</b> every prize but a pirate is dirty</p>";
    var is = PC.letters.issuer(l.issuer);
    return '<p class="letterline"><b>' + UI.tip(esc(is.name) + "'s letter", "Ships of " + is.covers.join(", ") + " are lawful prizes: their cargo is clean, and " + is.factionName + " gains +1 Standing a prize (at most +4 a season). " + is.name + " takes " + Math.round(is.cut * 100) + "% of every clean sale. " + is.factionName + "'s port fees are halved. " +
      (is.factionName === "Avalon" ? "Frisian" : "Avalon") + " Standing stays at −10 or below while you hold it.", "Letter of marque") + ":</b> " + esc(is.covers.join(", ")) + " are lawful prizes</p>";
  }

  // How the meters move, in plain words (§28; the author asked that the
  // offense and betrayal rules be clear to the player).
  function angry() {
    return ["avalon", "frisia"].filter(function (f) { return PC.meters.betrayalActive(state, f); }).map(function (f) {
      return '<p class="notice warn">' + (f === "avalon" ? "Avalon" : "Frisia") + " is still angry about your betrayal: Heat gains with them are doubled.</p>";
    }).join("");
  }
  function meterHelp() {
    var R = PC.data.meterRules;
    return "<p><b>Heat</b> cools every season: −" + R.BLEED.mid.clean + " (−" + R.BLEED.high.clean + " if they think well of you, −" + R.BLEED.low.clean + " if they hate you). " +
      "In a season when you gain Heat with a faction (an <b>offense</b>, like taking one of their ships), it cools less: −" + R.BLEED.mid.offense + ". Executing a crew leaves no witnesses, so it gains no Heat and is no offense.</p>" +
      "<p><b>Betrayal:</b> an offense against a faction you stand at 40 or more with costs +" + R.BETRAYAL_HEAT + " Heat on top, and doubles your Heat gains with them for a year. The scouting card warns you first.</p>" +
      "<p><b>Standing</b> below Neutral mends by " + R.DRIFT + " a season with no offense against that faction, up to Neutral's edge (−9).</p>" +
      "<p><b>Dread</b> fades by " + R.DREAD_DECAY + " a season unless you do something fearsome (a ship striking without a fight, winning a duel, an execution, making an example), and never below its floor.</p>";
  }

  var CAP_TABS = [["overview", "Overview"], ["skills", "Skills"], ["traits", "Traits & Tags", "Traits"], ["items", "Items & Clothes", "Items"], ["holdings", "Holdings"], ["officers", "Officers"]], capTab = "overview";
  function menuCaptain() {
    var c = state.captain;
    var page = { overview: capOverview, skills: skillsBlock, traits: capTraits, items: equipBlock, holdings: holdingsPanel, officers: officersRow }[capTab]();
    return pageHead((c.first + " " + c.last).trim(), c.age + ", Ash-Born of " + esc(c.homeCity) + (state.shipless || state.jail ? "" : '<span class="wideonly"> · captain of the ' + esc(state.ship.name) + "</span>"), PC.creator.captainPortrait(c)) +
      tabRow(CAP_TABS, capTab, "captab") + '<div class="mpage cp-' + capTab + '">' + page + "</div>";
  }
  function capTraitGroups() {
    var c = state.captain, bad = c.debuffs || [];
    return [["Traits", c.traits || [], ""], [(c.flaws || []).length > 1 ? "Flaws" : "Flaw", c.flaws || [], "bad"], ["Old ailments", bad, "bad"], ["Tags", (c.tags || []).filter(function (t) { return bad.indexOf(t) < 0; }), ""]].filter(function (x) { return x[1].length; });
  }
  function capOverview() {
    var c = state.captain, fb = function (k, label) { return '<button class="line" data-act="fold" data-k="' + k + '" aria-expanded="' + (fold === k) + '">' + label + "</button>"; };
    return '<div class="mcols"><div><h3>Stats</h3><div class="stats2">' + PC.checks.STATS.map(function (s) { return '<div class="strow"><span>' + esc(s) + "</span>" + statPips(c.stats[s]) + "</div>"; }).join("") + "</div>" +
      capTraitGroups().map(function (x) { return "<h3>" + x[0] + '</h3><p class="tagline' + (x[2] ? " bad" : "") + '">' + x[1].map(function (n) { var m = modLine(n); return m ? UI.tip(esc(n), m, n) : esc(n); }).join(" · ") + "</p>"; }).join("") + letterLine() +
      "</div><div><h3>Faction Standing</h3>" + meters() + angry() + '<div class="folds">' + fb("moves", "How these move") + fb("allies", "Who's allied with whom") + "</div>" +
      (fold === "moves" ? '<div class="unfold small">' + meterHelp() + "</div>" : fold === "allies" ? '<div class="unfold">' + alliesBlock() + "</div>" : "") + "</div></div>";
  }
  function capTraits() {
    // What he lost and what he did before, which nothing else on these pages says.
    var c = state.captain, loss = (PC.data.creator.LOSSES || []).filter(function (l) { return l.id === c.loss; })[0], was = [loss ? loss.name : null, c.profession ? "once " + aOrAn(c.profession.toLowerCase()) : null].filter(Boolean).join(", ");
    return (was ? '<p class="small">' + esc(was) + ".</p>" : "") + capTraitGroups().map(function (x) {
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
      (p.potGold ? '<h3 class="potask">Where does the ' + gold(p.potGold) + ' gold go?</h3><div class="bothbig"><button class="primary" data-act="arrivalpot" data-pot="purse">Your purse</button><button class="second" data-act="arrivalpot" data-pot="crew">The crew</button></div>' :
      '<div class="actions"><button class="primary" data-act="' + (p.ok || "closepopup") + '">' + esc(p.okLabel || (p.ok || b.sea ? "Continue" : "Go ashore")) + "</button></div>") + "</div></div>";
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
    "shiptab": function (el) { fold = null; state.location.tab = el.dataset.tab; state.location.say = null; state.location.bark = null; },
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
    "give": function (el) { var n = qty(el); var m = PC.crew.give(state, n); fold = null; say("ship:give", null, "The gold goes into the crew's chest.", null, null, { chips: [goldChip(-n, "purse"), goldChip(n), moraleChip(m) || textChip("morale", "No change in morale")] }); },
    "rationing": function () { PC.crew.toggleRationing(state); toast(state.crew.rationing ? "Rations cut" : "Full rations again"); },
    "jettison": function (el) {
      var n = qty(el);
      if ((el.dataset.big === "1" || n > 3) && !jettisonOk) { jettisonOk = { what: el.dataset.what, n: n, dirty: el.dataset.dirty === "1" };
        state.location.popup = { title: "Throw it overboard?", text: "Throw " + n + " " + (el.dataset.what === "provisions" ? "lots of provisions" : el.dataset.what) + " overboard? It can't be fished back out.", chips: [], back: "jetcancel", ok: "jetconfirm", okLabel: "Throw it overboard" };
        return; }
      PC.crew.jettison(state, el.dataset.what, n, el.dataset.dirty === "1"); fold = null;
    },
    "jetconfirm": function () { var j = jettisonOk; jettisonOk = null; state.location.popup = null; if (j) { PC.crew.jettison(state, j.what, j.n, j.dirty); fold = null; } },
    // Gold someone he brought in hands over: his or the crew's, then ashore as usual.
    "arrivalpot": function (el) {
      var p = state.location.popup;
      state.money[el.dataset.pot === "purse" ? "purse" : "crew"] += p.potGold; p.potGold = 0;
      UI.handlers[p.ok || "closepopup"](el);
    },
    "jetcancel": function () { jettisonOk = null; state.location.popup = null; },
    "renameship": function (el) {
      var box = document.getElementById("rn-" + el.dataset.ship);
      var r = PC.crew.renameShip(state, el.dataset.ship, box ? box.value : "");
      fold = null;
      toast("She's the " + r.name + " now");
    },
    "makeflag": function (el) {
      var r = PC.hunt.makeFlagship(state, el.dataset.ship);
      say("ship:fleet", null, "You move your flag to the *" + r.ship.name + "*.", null, null, { chips: [textChip("ship", "New flagship: " + r.ship.name, "good"), textChip("ship", r.old.name + (r.captain ? ": " + r.captain + " commands her now" : " is a prize ship now"))] });
    },
    "makefleet": function (el) {
      var pick = el.dataset.officer || null;
      fold = null; captPick = null;
      var r = PC.officers.makeFleetShip(state, el.dataset.ship, pick);
      say("ship:fleet", null, r.line, null, null, { chips: [textChip("ship", "Fleet ship: " + (function (f) { return f ? f.name || f.cls : ""; })((state.fleet || []).filter(function (x) { return x.id === el.dataset.ship; })[0])),
        textChip("officer", (r.officer.first + " " + (r.officer.last || "")).trim() + " +1 rung"),
        r.passed.length ? textChip("officer", r.passed.join(", ") + " −1 rung: passed over", "bad") : null] });
    },
    // Hands and guns in one press (4d). Both are checked before either moves.
    "movefleet": function (el) {
      var id = el.dataset.ship, f = myFleet().filter(function (x) { return x.id === id; })[0], C = PC.crew, hb = document.getElementById("q-mv-" + id), gb = document.getElementById("q-gn-" + id);
      var h = hb ? val("q-mv-" + id) - f.crew : 0, n = gb ? val("q-gn-" + id) - C.shipGuns(state, id).guns : 0, way = function (d) { return d > 0 ? ["flagship", id] : [id, "flagship"]; };
      if (!h && !n) throw new Error("Choose what to move first.");
      [[h, C.canMoveHands], [n, C.canMoveGuns]].forEach(function (x) { if (!x[0]) return; var w = way(x[0]), c = x[1](state, w[0], w[1]); if (!c.ok || c.max < Math.abs(x[0])) throw new Error(c.why || "There isn't room for that many."); });
      var name = "the " + (f.name || f.cls), told = [], ch = [];
      if (h) { var r = C.moveHands(state, way(h)[0], way(h)[1], Math.abs(h)); told.push(plural(r.n, "hand") + (h > 0 ? " to " + name : " back to your flagship")); ch.push(textChip("officer", Object.keys(r.tiers).map(function (t) { return r.tiers[t] + " " + t; }).join(", "))); }
      if (n) { C.moveGuns(state, way(n)[0], way(n)[1], Math.abs(n)); told.push(plural(Math.abs(n), "gun") + (n > 0 ? " to " + name : " to your flagship")); ch.push(textChip("hull", plural(Math.abs(n), "gun") + " moved")); }
      say("ship:fleet", null, "Moved " + told.join(", and ") + ".", null, null, { chips: ch });
    },
    "fleetsel": function (el) { var fl = myFleet(), open = fleetSel === "none" ? null : fl.some(function (x) { return x.id === fleetSel; }) ? fleetSel : (fl[0] || {}).id; fleetSel = open === el.dataset.ship ? "none" : el.dataset.ship; fold = null; captPick = null; },
    "captpick": function (el) { captPick = el.dataset.officer; },
    // From the Docks: the same place, with her picked.
    "fleetopen": function (el) { UI.menuReturn = null; UI.menu = "ship"; state.location.tab = "fleet"; fleetSel = el.dataset.ship; fold = null; },
    "fold": function (el) { fold = fold === el.dataset.k ? null : el.dataset.k; },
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
    "captab": function (el) { capTab = el.dataset.tab; fold = null; },
    "openmenu": function (el) {
      signThen = null; fold = null;
      // The lit object puts its menu away again.
      if (el.classList && el.classList.contains("tobj") && el.classList.contains("on")) { UI.menu = null; UI.menuReturn = null; return; }
      if (/^officer:/.test(el.dataset.menu || "") && UI.menu === "captain") { UI.menuReturn = "captain"; UI.menu = el.dataset.menu; return; }
      // Pin 1-29: an officer's Notes opened from the Ship menu close back to it.
      UI.menuReturn = UI.menu === "ship" && /^officer:/.test(el.dataset.menu || "") ? "ship" : null;
      UI.menu = el.dataset.menu;
      if (UI.menu === "journal") { journalTab = el.dataset.tab || "quests"; questSel = null; if (journalTab !== "notes") state.journalDot = false; }
      if (UI.menu === "ship" && el.dataset.tab && state.location) state.location.tab = el.dataset.tab;
      if (UI.menu === "ship" && state.location) { if (state.location.say && /^ship/.test(state.location.say.to || "")) state.location.say = null; state.location.bark = null; }
    },
    "closemenu": function () { signThen = null; fold = null; UI.menu = UI.menuReturn && /^officer:/.test(UI.menu || "") ? UI.menuReturn : null; UI.menuReturn = null; },
    "questsel": function (el) { questSel = el.dataset.id; },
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
