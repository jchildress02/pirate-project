/* Pirate Chronicle — drawing the screen: the character creator.
 *
 * The creator's steps, from portrait to review.
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});
  var UI = PC.ui;
  var state; UI.follow(function (s) { state = s; });
  var esc = UI.esc, menuHtml = UI.menuHtml, aOrAn = UI.aOrAn, assetUrl = UI.assetUrl, signed = UI.signed,
    gold = UI.gold;


  // ---- The character creator (§12) --------------------------------------
  // The rules are in js/creator.js; this only draws the steps. The draft is
  // kept in the browser too, so a refresh doesn't lose a half-made captain.

  UI.creating = false;
  var draft = null;
  UI.stepIndex = 0;
  var DRAFT_KEY = "pirate-chronicle-draft";

  function saveDraft() {
    try { globalThis.localStorage.setItem(DRAFT_KEY, JSON.stringify({ draft: draft, step: UI.stepIndex })); } catch (e) { /* ignore */ }
  }
  function loadDraft() {
    try { var t = globalThis.localStorage.getItem(DRAFT_KEY); return t ? JSON.parse(t) : null; } catch (e) { return null; }
  }
  function clearDraft() { try { globalThis.localStorage.removeItem(DRAFT_KEY); } catch (e) { /* ignore */ } }

  function startCreator() {
    var saved = loadDraft();
    draft = saved && saved.draft ? saved.draft : PC.creator.blankDraft();
    UI.stepIndex = saved && typeof saved.step === "number" ? Math.min(saved.step, PC.creator.STEPS.length - 1) : 0;
    // A draft from before the Creator chat may hold a scrapped loss or a cut skill.
    if (draft.loss && !PC.creator.lossById(draft.loss)) draft.loss = null;
    Object.keys(draft.training || {}).forEach(function (t) { if (!PC.data.checkTypes[t]) delete draft.training[t]; });
    if (draft.freePoint && !PC.data.checkTypes[draft.freePoint]) draft.freePoint = null;
    PC.creator.fitToProfession(draft);
    draft.tags = (draft.tags || []).filter(function (t) { return PC.creator.entry(t) && !PC.creator.blockedBy({ tags: [], debuffs: [], traits: [], flaw: null }, t); });
    draft.shown = draft.shown || { captain: [], mentor: [], ship: [] };
    UI.creating = true; freshView();
  }

  function stepId() { return PC.creator.STEPS[UI.stepIndex].id; }

  // Read and write "mentor.first"-style paths on the draft.
  function getField(path) {
    return path.split(".").reduce(function (o, k) { return o == null ? o : o[k]; }, draft);
  }
  function setField(path, value) {
    var keys = path.split("."), o = draft;
    for (var i = 0; i < keys.length - 1; i++) o = o[keys[i]];
    o[keys[keys.length - 1]] = value;
  }

  // What's folded or turned to inside a step: never saved, fresh on every step.
  var view = {};
  function freshView() { view = { tab: 0, stat: PC.checks.STATS[0], row: null, faces: false }; }
  freshView();

  var ROPE = '<svg class="ropeline" viewBox="0 0 1000 20" preserveAspectRatio="none" aria-hidden="true"><path d="M0 10C40 3 80 17 120 10S200 3 240 10S320 17 360 10S440 3 480 10S560 17 600 10S680 3 720 10S800 17 840 10S920 3 1000 10" fill="none" stroke="#3a2412" stroke-width="8" vector-effect="non-scaling-stroke"/><path d="M0 10C40 3 80 17 120 10S200 3 240 10S320 17 360 10S440 3 480 10S560 17 600 10S680 3 720 10S800 17 840 10S920 3 1000 10" fill="none" stroke="#c8a070" stroke-width="5" vector-effect="non-scaling-stroke"/><path d="M0 10C40 3 80 17 120 10S200 3 240 10S320 17 360 10S440 3 480 10S560 17 600 10S680 3 720 10S800 17 840 10S920 3 1000 10" fill="none" stroke="#7a5a36" stroke-width="5" stroke-dasharray="2 7" vector-effect="non-scaling-stroke"/></svg>';

  // One screen high: the rope, the title and what's still to pick stay put at
  // the top, Back and Next at the bottom, and only the step itself scrolls
  // (build 0.14, PR 13; Menu Design Rulings, "The prologue and the creator").
  function drawCreator() {
    var C = PC.creator, n = C.STEPS.length, id = stepId(), last = UI.stepIndex === n - 1;
    var ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
    // The knotted rope: a knot a step, gold where you are, brass where you've finished.
    var steps = C.STEPS.map(function (s, i) {
      var done = s.id === "review" ? !C.allErrors(draft).length : !C.stepErrors(draft, s.id).length;
      return '<li class="' + (i === UI.stepIndex ? "on " : "") + (done ? "done" : "") + '"><button data-act="gostep" data-i="' + i + '" aria-label="Step ' + (i + 1) + ": " + esc(s.title) + (done ? ", done" : "") + '"' + (i === UI.stepIndex ? ' aria-current="step"' : "") + '><i class="knot">' + ROMAN[i] + "</i><span>" + esc(s.title) + "</span></button></li>";
    }).join("");
    var was = UI.root.querySelector(".crmain"), key = id + view.tab, y = was && was.dataset.key === key ? was.scrollTop : 0;
    var step = STEP[id](); // may settle a default pick (the portrait in view)
    var need = step.need || [], errs = last || need.length || step.left ? [] : C.stepErrors(draft, id);
    var still = need.length ? "Still to pick: " + (need.length > 1 ? need.slice(0, -1).join(", ") + " and " + need[need.length - 1] : need[0]) : errs.join(" ");
    var tabs = step.tabs ? '<div class="crtabs" role="tablist">' + step.tabs.map(function (t, i) { return '<button role="tab" aria-selected="' + (i === view.tab) + '" class="' + (i === view.tab ? "on" : "") + '" data-act="crtab" data-i="' + i + '">' + t[0] + " <small>" + t[1] + "</small></button>"; }).join("") + "</div>" : "";
    // Each portrait shows once, so the first step and the review need no card beside them.
    var aside = id === "portrait" || last ? "" : '<aside class="preview">' + previewCard() + "</aside>";
    UI.liveTotals = [];
    UI.root.innerHTML = UI.frame('<main class="stage creator">' + UI.drawBackdrop("table") +
      '<div class="crbar"><ol class="rope">' + ROPE + steps + '</ol><div class="crlinks"><button data-act="surprise" title="Fill every step at random">Surprise Me</button><button data-act="resetdraft">Start over</button><button data-act="quit">Title</button></div></div>' +
      '<div class="creator-body' + (aside ? "" : " alone") + '"><section class="cstep cstep-' + id + '"><div class="crhead"><h2 class="title">' + esc(C.STEPS[UI.stepIndex].title) + "</h2>" + (step.count ? '<span class="crcount' + (step.left ? " some" : "") + '">' + step.count + "</span>" : "") +
      (still ? '<p class="still" role="status">' + esc(still) + "</p>" : "") + (step.line ? '<p class="crline">' + step.line + "</p>" : "") + tabs + '</div><div class="crmain" data-key="' + key + '">' + step.body + "</div></section>" + aside + "</div>" +
      '<div class="crnav">' + (UI.stepIndex > 0 ? '<button class="second" data-act="back">Back</button>' : "") + (last ? '<button class="primary" data-act="begin"' + (C.allErrors(draft).length ? " disabled" : "") + ">Set Sail</button>" : '<button data-act="next" class="primary">Next</button>') + "</div></main>", { mood: "revelry", ornament: "rope" }) + menuHtml();
    UI.wire();
    var main = UI.root.querySelector(".crmain"), open = view.show && main.querySelector(".fold.open");
    main.scrollTop = open ? open.offsetTop - main.offsetTop : y;
    view.show = false;
  }

  function faceOf(set, band, cls, alt) { return set ? '<img class="' + cls + '" src="' + assetUrl(PC.creator.portraitPath(set, band, false)) + '" alt="' + esc(alt || "") + '">' : ""; }
  function captainFace(cls) { return faceOf(PC.creator.band(draft.age) ? draft.portraitSet : null, PC.creator.portraitBand(draft.age).band, cls, "Your captain"); }
  function captainName() { return (String(draft.first || "") + " " + String(draft.last || "")).trim(); }
  function mentorName() { return (String(draft.mentor.first || "") + " " + String(draft.mentor.last || "")).trim(); }

  // The captain so far, beside most steps on a wide screen; the review has it on a phone.
  function previewCard() {
    var bits = [draft.age].concat(draft.homeCity ? ["Ash-Born of " + draft.homeCity] : [], draft.profession ? ["once " + aOrAn(draft.profession.toLowerCase())] : []);
    return (captainFace("preview-portrait brassed") || '<div class="preview-portrait empty">No portrait yet</div>') +
      '<p class="capname">' + esc(captainName() || "Your captain") + '</p><p class="capbits">' + esc(bits.join(", ")) + '</p><div class="pstats">' +
      PC.checks.STATS.map(function (s) { return '<div class="strow"><span>' + esc(s) + "</span>" + UI.statPips(draft.stats[s]) + "</div>"; }).join("") + "</div>";
  }

  function textField(label, path, max) {
    return '<label class="field"><span>' + esc(label) + '</span><input type="text" data-field="' + path + '" value="' + esc(getField(path)) + '" maxlength="' + max + '"></label>';
  }

  // Something to pick: its name, what it does, a tick when it's yours. Once
  // the picks are used up the rest fade; tap yours again to give it back.
  // o: { toggle, max, unpick, blocked (the reason), full }
  function pickRow(field, value, text, o) {
    o = o || {};
    var got = getField(field), on = o.toggle ? got.indexOf(value) >= 0 : got === value, off = !on && (o.blocked || (o.toggle && o.full));
    return '<button class="pickrow' + (on ? " on" : o.blocked ? " locked" : o.full ? " dim" : "") + '" data-act="' + (o.toggle ? "toggle" : "pick") + '" data-field="' + field + '" data-value="' + esc(value) + '" aria-pressed="' + on + '"' +
      (o.max ? ' data-max="' + o.max + '"' : "") + (o.unpick ? ' data-unpick="1"' : "") + (off ? " disabled" : "") + "><span><b>" + esc(o.name || value) + "</b>" + (text ? "<small>" + esc(text) + "</small>" : "") + (!on && o.blocked ? '<small class="why">' + esc(o.blocked) + "</small>" : "") + "</span>" + (on ? '<i aria-hidden="true">✓</i>' : "") + "</button>";
  }
  function group(name, rows) { return '<p class="grp">' + esc(name) + "</p>" + rows.join(""); }

  // A row that folds open, one at a time (the skills on a phone, the mentor).
  function fold(what, key, open, name, note, right, body) {
    return '<section class="fold' + (open ? " open" : "") + '"><button class="foldhead" data-act="crfold" data-w="' + what + '" data-k="' + esc(key) + '" aria-expanded="' + open + '"><span><b>' + esc(name) + "</b>" + (note ? " <small>" + note + "</small>" : "") + "</span><span>" + right + '<i aria-hidden="true">' + (open ? "▾" : "▸") + '</i></span></button><div class="foldbody">' + body + "</div></section>";
  }

  function minus(t) { return t.replace(/(^|\s)-(?=\d)/g, "$1−"); }
  var plural = function (n, one) { return n === 1 ? one : one + "s"; }, NUM = ["No", "One", "Two", "Three"];

  // Every portrait once, in brass (build plan PR 11). No set names on screen
  // (§12.2): they're numbered, for a screen reader.
  function portraits(choices, field, label) {
    var cur = getField(field);
    return '<div class="pgrid">' + choices.map(function (c, i) {
      return '<button class="pf' + (c.set === cur ? " on" : "") + '" data-act="pick" data-field="' + field + '" data-value="' + esc(c.set) + '" aria-pressed="' + (c.set === cur) + '" aria-label="' + esc(label) + " " + (i + 1) + ' of ' + choices.length + '"><img src="' + assetUrl(c.path) + '" alt=""></button>';
    }).join("") + "</div>";
  }

  var STAT_TEXT = {
    Cunning: "Wits, planning, deception", Daring: "Nerve to act first and take risks", Command: "Leading groups",
    Seamanship: "Sailing and ship craft", Charm: "Winning individuals", Grit: "Endurance and will",
  };

  function stepper(act, key, value, canDown, canUp) {
    return '<button class="pm" data-act="' + act + '" data-key="' + esc(key) + '" data-d="-1"' + (canDown ? "" : " disabled") + ' aria-label="Lower ' + esc(key) + '">−</button>' + value +
      '<button class="pm" data-act="' + act + '" data-key="' + esc(key) + '" data-d="1"' + (canUp ? "" : " disabled") + ' aria-label="Raise ' + esc(key) + '">+</button>';
  }
  function left(n) { return n ? n + " " + plural(n, "point") + " left" : "All points spent"; }

  // Each step gives { body, line (a sentence under the title), count (beside
  // it), left (points still to spend), need (what's still to pick, always in
  // view), tabs }.
  var STEP = {
    // Portrait and age (§12.2). The line says only what this age gives.
    portrait: function () {
      var C = PC.creator, b = C.band(draft.age), choices = C.captainPortraitChoices(draft), age = Number(draft.age) || 25;
      if (choices.length && !choices.some(function (c) { return c.set === draft.portraitSet; })) draft.portraitSet = choices[0].set; // what you see is what you pick
      return { body: '<div class="portraitstep">' + portraits(choices, "portraitSet", "Portrait") + '<div><label class="crbox agepanel"><span class="ageline"><b>Age</b><b class="agenum">' + age + '</b></span><input class="age" type="range" min="15" max="40" step="1" value="' + age + '" data-act="age" aria-label="Age"><span class="ageends"><span>15</span><span>40</span></span>' +
        (b ? "<b>" + NUM[b.tags] + " starting " + plural(b.tags, "tag") + "</b><span>" + NUM[b.debuffs] + " old " + (b.debuffs === 1 ? "ailment" : "ailments") + "</span>" : "") + "</label>" +
        '<p class="crnote">Your portrait ages with you, and an eyepatch replaces it if you lose an eye.</p></div></div>' };
    },

    name: function () {
      return { body: '<div class="crbox"><div class="row2">' + textField("First name", "first", 24) + textField("Last name", "last", 24) + '</div><button class="secondary" data-act="randname">Random name</button></div>' };
    },

    // Origin (§12.5): home city, old trade and one of its skills, what the fire took.
    origin: function () {
      var C = PC.creator, Dc = PC.data.creator, trade = C.professionById(draft.profession), need = [];
      if (!draft.homeCity) need.push("a home city");
      if (!trade) need.push("your old trade"); else if (!draft.freePoint) need.push("your old trade's skill");
      if (!C.lossById(draft.loss)) need.push("what the fire took");
      return { need: need, line: "<b>Ash-Born.</b> " + esc(Dc.ORIGINS[0].text), body: '<div class="picks">' + Dc.HOME_CITIES.map(function (c) { return pickRow("homeCity", c.id, c.burned + " " + c.effect); }).join("") + "</div>" +
        '<h3>Your old trade</h3><div class="trades">' + Dc.PROFESSIONS.map(function (p) { return '<button class="pickrow' + (draft.profession === p.id ? " on" : "") + '" data-act="trade" data-prof="' + esc(p.id) + '" aria-pressed="' + (draft.profession === p.id) + '"><b>' + esc(p.id) + "</b></button>"; }).join("") + "</div>" +
        (trade ? '<p class="crline">It gave you a free point in one of these:</p><div class="picks two">' + trade.free.map(function (t) { return pickRow("freePoint", t, PC.data.checkTypes[t].player); }).join("") + "</div>" : "") +
        '<h3>What the fire took</h3><p class="crline">Each loss weighs on you, and each can be won back—if you can find who took it.</p><div class="picks">' + C.lossChoices(draft).map(function (l) { return pickRow("loss", l.id, l.text + " " + l.tag + ": " + l.penalty + ".", { name: l.name }); }).join("") + "</div>" };
    },

    stats: function () {
      var C = PC.creator;
      return { left: C.statPointsLeft(draft) > 0, count: left(C.statPointsLeft(draft)), line: "Every stat starts at 1, and can go to 2. A stat adds to every roll in its family.", body: '<div class="crbox statrows">' + PC.checks.STATS.map(function (s) {
        return '<div class="statrow"><span><b>' + esc(s) + "</b><small>" + esc(STAT_TEXT[s]) + "</small></span>" + stepper("stat", s, UI.statPips(draft.stats[s]), C.canLowerStat(draft, s), C.canRaiseStat(draft, s)) + "</div>";
      }).join("") + "</div>" };
    },

    // Skills (§12.6): folded by stat on a phone, one open at a time; all open on a wide screen.
    training: function () {
      var C = PC.creator, fam = {};
      Object.keys(PC.data.checkTypes).forEach(function (t) { var s = PC.data.checkTypes[t].stat; (fam[s] = fam[s] || []).push(t); });
      return { left: C.trainingLeft(draft) > 0, count: left(C.trainingLeft(draft)), line: "At most 2 in one skill. The last number is your bonus on every roll." + (draft.freePoint ? " Your old trade's free point is in <b>" + esc(draft.freePoint) + "</b>." : ""), body: '<div class="skillfolds">' + PC.checks.STATS.map(function (s) {
        var pts = fam[s].reduce(function (a, t) { return a + C.trainingTotal(draft, t); }, 0);
        return fold("stat", s, view.stat === s, s, "stat " + draft.stats[s], pts ? '<em>+' + pts + " trained</em> " : "", fam[s].map(function (t) {
          var n = C.trainingTotal(draft, t);
          return '<div class="skillrow' + (n ? " on" : "") + '">' + UI.tip(esc(t), PC.data.checkTypes[t].player, t) + stepper("train", t, "<b>" + n + "</b>", C.canLowerType(draft, t), C.canRaiseType(draft, t)) + '<b class="bonus">' + signed(draft.stats[s] + n) + "</b></div>";
        }).join(""));
      }).join("") + "</div>" };
    },

    character: function () {
      var C = PC.creator, Dc = PC.data.creator, max = Dc.START.traitCount, got = draft.traits.length, need = [];
      if (got < max) need.push(got ? "1 more trait" : max + " traits");
      if (!draft.flaw) need.push("a flaw");
      return { need: need, tabs: [["Traits", got + " of " + max], ["Flaw", (draft.flaw ? 1 : 0) + " of 1"]], body: view.tab
        ? '<p class="crline">Your flaw costs −1, and tempts you at the worst moments.</p><div class="picks">' + Dc.FLAWS.map(function (f) { return pickRow("flaw", f.id, f.text, { blocked: C.blockedBy(draft, f.id), full: !!draft.flaw, unpick: true }); }).join("") + "</div>"
        : '<div class="picks">' + Dc.TRAIT_GROUPS.map(function (g) { return group(g.group, g.traits.map(function (t) { return pickRow("traits", t.id, t.text, { toggle: true, max: max, blocked: C.blockedBy(draft, t.id), full: got >= max }); })); }).join("") + "</div>" };
    },

    tags: function () {
      var C = PC.creator, Dc = PC.data.creator, n = C.tagsAllowed(draft), d = C.debuffsRequired(draft), loss = C.lossById(draft.loss), t = draft.tags.length, a = draft.debuffs.length, need = [];
      if (t < n) need.push(t ? n - t + " more " + plural(n - t, "tag") : n === 1 ? "a tag" : n + " tags");
      if (a < d) need.push(a ? "1 more old ailment" : d === 1 ? "an old ailment" : d + " old ailments");
      return { need: need, count: d ? "" : t + " of " + n, tabs: d ? [["Tags", t + " of " + n], ["Old ailments", a + " of " + d]] : null, body: view.tab && d
        ? '<p class="crline">The years leave their mark. Some can be cured, for a price.</p><div class="picks">' + Dc.DEBUFFS.map(function (x) { return pickRow("debuffs", x.id, x.text + ". " + x.life + ".", { toggle: true, max: d, blocked: C.blockedBy(draft, x.id), full: a >= d }); }).join("") + "</div>"
        : '<p class="crline">What people say about you. Already yours: <b>Ash-Born</b>' + (loss ? " and <b>" + esc(loss.tag) + "</b>" : "") + '. These don\'t count.</p><div class="picks">' + Dc.TAG_GROUPS.map(function (g) { return group(g.group, g.tags.map(function (x) { return pickRow("tags", x.id, x.text, { toggle: true, max: n, blocked: C.blockedBy(draft, x.id), full: t >= n }); })); }).join("") + "</div>" };
    },

    // The mentor (§12.9): face and name, then three rows that open one at a time.
    mentor: function () {
      var C = PC.creator, Dc = PC.data.creator, m = draft.mentor, choices = C.mentorPortraitChoices(draft), need = [];
      if (!m.portraitSet || !choices.some(function (c) { return c.set === m.portraitSet; })) m.portraitSet = choices[0].set;
      if (!String(m.first || "").trim()) need.push("a name");
      if (!m.type) need.push("a type");
      if (!m.voice) need.push("a voice trait");
      if (!m.secondary) need.push("a second trait");
      if (view.row === null) view.row = !m.type ? "type" : !m.voice ? "voice" : !m.secondary ? "secondary" : "";
      var traits = function (field, block) {
        return '<div class="picks">' + [["warm", "Warm"], ["neutral", "Steady"], ["cold", "Dark"]].map(function (w) {
          return group(w[1], Dc.OFFICER_TRAITS.filter(function (t) { return t.warmth === w[0]; }).map(function (t) {
            return pickRow("mentor." + field, t.id, minus(t.hook) + ". Likes " + t.likes + ", dislikes " + t.dislikes + ".", { blocked: block ? block(t.id) : null, full: !!m[field], unpick: true });
          }));
        }).join("") + "</div>";
      };
      var row = function (k, name, body) { return fold("row", k, view.row === k, name, "", m[k] ? "<b>" + esc(m[k]) + "</b> " : '<span class="still">Still to pick</span> ', view.row === k ? body : ""); };
      return { need: need, line: "An old hand who sailed with you out of the ashes: your first officer, and already a friend. Once a season, you can reroll a failed check in something your mentor taught you.", body:
        '<div class="crbox mentorface">' + faceOf(m.portraitSet, "old", "brassed", "Your mentor") + '<div><div class="row2">' + textField("First name", "mentor.first", 24) + textField("Last name", "mentor.last", 24) + '</div><div class="actions"><button class="secondary" data-act="randmentor">Random name</button><button class="secondary" data-act="crfaces" aria-expanded="' + view.faces + '">' + (view.faces ? "Keep this face" : "Change face") + "</button></div></div></div>" + (view.faces ? portraits(choices, "mentor.portraitSet", "Mentor portrait") : "") +
        row("type", "Type", '<div class="picks">' + Dc.OFFICER_TYPES.map(function (t) { return pickRow("mentor.type", t.id, minus(t.perk) + ". Teaches: " + t.lessons + "."); }).join("") + "</div>") +
        row("voice", "Voice trait", '<p class="crline">How your mentor talks and what they care about.</p>' + traits("voice")) +
        row("secondary", "Second trait", m.voice ? traits("secondary", function (id) { return C.secondaryBlocked(draft, id); }) : '<p class="crline">Pick a voice trait first.</p>') +
        '<p class="crnote">Your mentor\'s drive and fear are rolled when the game begins, and stay hidden until you learn them.</p>' };
    },

    ship: function () {
      return { body: '<div class="crbox shipstep"><img class="brassed" src="' + assetUrl(PC.data.shipArt("Sloop")) + '" alt="A sloop"><div><p>She\'s battered and half-armed, but she\'s yours: 14 of 20 hull strength, 6 of 10 guns, a shallow draft for the shoals, and twelve green hands.</p>' +
        textField("Her name", "shipName", 34) + '<button class="secondary" data-act="randship">Random name</button><p class="crnote">Leave off “the”; the game adds it (“the Drunken Saint”).</p></div></div>' };
    },

    // Review (§12.11): both faces, a row a step with its Change link, the money.
    review: function () {
      var C = PC.creator, errs = C.allErrors(draft), loss = C.lossById(draft.loss), city = C.cityById(draft.homeCity), m = draft.mentor, ship = C.shipName(draft.shipName);
      var go = function (step, words) { var i = C.STEPS.map(function (s) { return s.id; }).indexOf(step); return '<button class="line" data-act="gostep" data-i="' + i + '"' + (words ? "" : ' aria-label="Change: ' + esc(C.STEPS[i].title) + '"') + ">" + esc(words || "Change") + "</button>"; };
      var row = function (name, step, words) { return '<div class="revrow"><span>' + esc(name) + "</span><span>" + words + "</span>" + go(step) + "</div>"; };
      var fig = function (img, who, role, step) { return "<div>" + img + '<span><b class="capname">' + esc(who || "No name yet") + "</b><small>" + esc(role) + "</small>" + go(step) + "</span></div>"; };
      var high = PC.checks.STATS.filter(function (s) { return draft.stats[s] > 1; }).map(function (s) { return s + " " + draft.stats[s]; });
      var skills = Object.keys(PC.data.checkTypes).filter(function (t) { return C.trainingTotal(draft, t); }).map(function (t) { return t + " +" + C.trainingTotal(draft, t); });
      var list = function (l) { return esc(l.join(", ") || "None yet"); };
      return { body: (errs.length ? '<div class="crbox"><b class="still">Still to do</b>' + errs.map(function (e) { return '<p class="todoline">' + go(e.step, C.STEPS.filter(function (s) { return s.id === e.step; })[0].title) + " " + esc(e.message) + "</p>"; }).join("") + "</div>" : "") +
        '<div class="revfaces">' + fig(captainFace("brassed"), captainName(), draft.age + ", captain", captainName() ? "portrait" : "name") + fig(faceOf(m.portraitSet, "old", "brassed", "Your mentor"), mentorName(), "your mentor", "mentor") + "</div>" +
        '<div class="crbox revrows">' + row("Name", "name", list(captainName() ? [captainName()] : [])) +
        row("Origin", "origin", "Ash-Born of " + esc(draft.homeCity || "?") + ", once " + esc(aOrAn((draft.profession || "?").toLowerCase()))) +
        row("Lost", "origin", { A: "Your brother", B: "Your family’s fortune", C: "Your health" }[draft.loss] || "Nothing yet") +
        row("Stats", "stats", high.length ? list(high) + ", the rest 1" : "All 1") + row("Skills", "training", list(skills)) +
        row("Traits", "character", list(draft.traits)) + row("Flaw", "character", list(draft.flaw ? [draft.flaw] : [])) +
        row("Tags", "tags", list(["Ash-Born"].concat(loss ? [loss.tag] : [], draft.tags))) + (draft.debuffs.length || C.debuffsRequired(draft) ? row(draft.debuffs.length > 1 ? "Ailments" : "Ailment", "tags", list(draft.debuffs)) : "") +
        row("Mentor", "mentor", list([m.type, m.voice, m.secondary].filter(Boolean))) + row("Ship", "ship", ship ? "The <i>" + esc(ship) + "</i>, a battered sloop" : "No name yet") + "</div>" +
        '<p class="crnote">You start with <b>' + gold(600 + (city && city.gold ? city.gold : 0)) + " gold in the ship's chest</b> (the crew's, until it's split) and <b>nothing in your own purse</b>, plus 10 lots of provisions, " + esc(PC.data.creator.START.startKit) + ". <b>No one knows your name yet.</b></p>" };
    },
  };

  // A random-name draw that doesn't repeat until the pool is used up (§36.2).
  function remember(kind, name) {
    draft.shown = draft.shown || { captain: [], mentor: [], ship: [] };
    draft.shown[kind] = (draft.shown[kind] || []).concat([name]);
  }

  function wireFields() {
    UI.root.querySelectorAll("input[data-field]").forEach(function (el) {
      var path = el.dataset.field;
      el.addEventListener("input", function () {
        setField(path, el.value);
        saveDraft();
      });
    });
  }

  // ---- What the buttons do ----

  UI.handle({
    "gostep": function (el) { UI.stepIndex = Number(el.dataset.i); freshView(); },
    "next": function () { if (UI.stepIndex < PC.creator.STEPS.length - 1) UI.stepIndex += 1; freshView(); },
    "back": function () { if (UI.stepIndex > 0) UI.stepIndex -= 1; freshView(); },
    "crtab": function (el) { view.tab = Number(el.dataset.i); },
    "crfold": function (el) { var w = el.dataset.w; view[w] = view[w] === el.dataset.k ? "" : el.dataset.k; view.show = !!view[w]; },
    "crfaces": function () { view.faces = !view.faces; },
    "age": function (el) {
      draft.age = Math.round(Number(el.value));
      PC.creator.fitToAge(draft);
    },
    "trade": function (el) {
      draft.profession = el.dataset.prof;
      PC.creator.fitToProfession(draft); // a new trade gives its own free point
    },
    "pick": function (el) {
      var f = el.dataset.field, v = el.dataset.value;
      if (el.dataset.unpick && getField(f) === v) v = null; // tap a pick again to clear it
      setField(f, v);
      if (f === "mentor.voice" && !v) draft.mentor.secondary = null;
      if (f === "freePoint") PC.creator.fitToProfession(draft); // it may push a skill over the cap
      if (f === "mentor.voice" && draft.mentor.secondary && PC.creator.secondaryBlocked(draft, draft.mentor.secondary)) draft.mentor.secondary = null;
      // The mentor's next empty row opens as this one is filled.
      if (v && (f === "mentor.type" || f === "mentor.voice")) { var nx = !draft.mentor.voice ? "voice" : !draft.mentor.secondary ? "secondary" : ""; if (nx) { view.row = nx; view.show = true; } }
    },
    "toggle": function (el) {
      var list = getField(el.dataset.field), v = el.dataset.value, max = Number(el.dataset.max || 99);
      var i = list.indexOf(v);
      if (i >= 0) list.splice(i, 1);
      else if (list.length < max) list.push(v);
    },
    "stat": function (el) {
      var s = el.dataset.key, d = Number(el.dataset.d);
      if (d > 0 && PC.creator.canRaiseStat(draft, s)) draft.stats[s] += 1;
      if (d < 0 && PC.creator.canLowerStat(draft, s)) draft.stats[s] -= 1;
    },
    "train": function (el) {
      var t = el.dataset.key, d = Number(el.dataset.d);
      if (d > 0 && PC.creator.canRaiseType(draft, t)) draft.training[t] = (draft.training[t] || 0) + 1;
      if (d < 0 && PC.creator.canLowerType(draft, t)) { draft.training[t] -= 1; if (!draft.training[t]) delete draft.training[t]; }
    },
    "surprise": function () {
      var key = "surprise|" + PC.rng.newWorldSeed();
      var shown = draft && draft.shown;
      draft = PC.creator.randomDraft(key);
      draft.shown = shown || { captain: [], mentor: [], ship: [] };
      var n = PC.npcs.randomCaptainName(PC.creator.setById(draft.portraitSet).gender, key + "|name", draft.shown.captain);
      draft.first = n.first; draft.last = n.last;
      draft.shipName = PC.npcs.randomShipName(key + "|ship", null, draft.shown.ship) || PC.npcs.randomShipName(key + "|ship");
      UI.stepIndex = PC.creator.STEPS.length - 1; freshView();
    },
    "resetdraft": function () { draft = PC.creator.blankDraft(); draft.shown = { captain: [], mentor: [], ship: [] }; UI.stepIndex = 0; freshView(); },
    // The random-name buttons (§36.2): no repeats until the pool is used up.
    "randname": function () {
      var g = draft.portraitSet ? PC.creator.setById(draft.portraitSet).gender : "m";
      var n = PC.npcs.randomCaptainName(g, "captain-name|" + PC.rng.newWorldSeed(), (draft.shown || {}).captain);
      draft.first = n.first; draft.last = n.last; remember("captain", n.first + " " + n.last);
    },
    "randmentor": function () {
      var set = draft.mentor.portraitSet ? PC.creator.setById(draft.mentor.portraitSet) : null;
      var key = "mentor-name|" + PC.rng.newWorldSeed();
      for (var i = 0; i < 10; i++) {
        var n = PC.npcs.randomCaptainName(set ? set.gender : "m", key + "|" + i, (draft.shown || {}).mentor);
        if (n.last !== draft.last) { draft.mentor.first = n.first; draft.mentor.last = n.last; remember("mentor", n.first + " " + n.last); break; }
      }
    },
    "randship": function () {
      var key = "ship-name|" + PC.rng.newWorldSeed();
      var n = PC.npcs.randomShipName(key, null, (draft.shown || {}).ship);
      if (!n) { draft.shown.ship = []; n = PC.npcs.randomShipName(key, null, []); }
      draft.shipName = n; remember("ship", n);
    },
    // Set sail: the closing prologue plays, then the beach (§40.4).
    "begin": function () {
      var seed = PC.rng.newWorldSeed();
      var template = PC.creator.build(draft, seed);
      var built = PC.state.newGame(template, { seed: seed });
      if (PC.runlog) PC.runlog.newRun(built);
      PC.state.addLog(built, "— Spring 1754 begins. —");
      PC.state.addLog(built, "The quest What Was Lost is open (until the end of Spring 1755).");
      var m = (built.officers || []).filter(function (o) { return o.mentor; })[0];
      UI.creating = false;
      clearDraft();
      PC.state.saveToBrowser(built);
      UI.prologue = { kind: "closing", game: built, home: built.captain.homeCity, tokens: {
        city: built.captain.homeCity, loss: PC.data.prologue.LOSS_WORDS[built.captain.loss] || "what was lost",
        mentor: m ? m.first : "your mentor", "mentor.he": m && m.gender === "f" ? "she" : "he", "mentor.He": m && m.gender === "f" ? "She" : "He",
        ship: built.ship.name } };
    },
  });

  // For the files after this one.
  Object.assign(UI, { saveDraft: saveDraft, drawCreator: drawCreator, startCreator: startCreator,
    wireFields: wireFields });
})();
