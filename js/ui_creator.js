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
    UI.creating = true;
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

  function drawCreator() {
    var C = PC.creator;
    var n = C.STEPS.length, ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
    // The knotted rope: a knot a step, gold where you are, brass where you've finished.
    var steps = C.STEPS.map(function (s, i) {
      var done = s.id === "review" ? !C.allErrors(draft).length : !C.stepErrors(draft, s.id).length;
      return '<li class="' + (i === UI.stepIndex ? "on " : "") + (done ? "done" : "") + '"><button data-act="gostep" data-i="' + i + '" aria-label="Step ' + (i + 1) + ": " + esc(s.title) + (done ? ", done" : "") + '"' + (i === UI.stepIndex ? ' aria-current="step"' : "") + '><i class="knot">' + ROMAN[i] + "</i><span>" + esc(s.title) + "</span></button></li>";
    }).join("");
    var body = creatorStep(); // may settle a default pick (the portrait in view)
    var errs = C.stepErrors(draft, stepId());
    var last = UI.stepIndex === n - 1, id = stepId();
    // Each portrait shows once, so the first step and the review need no card beside them.
    var aside = id === "portrait" || id === "review" ? "" : '<aside class="preview">' + previewCard() + "</aside>";
    UI.liveTotals = [];
    UI.root.innerHTML = UI.frame('<main class="stage creator">' + UI.drawBackdrop("table") +
      '<div class="crbar"><ol class="rope">' + ROPE + steps + '</ol><div class="crlinks"><button data-act="resetdraft">Start over</button><button data-act="quit">Title</button></div></div>' +
      '<div class="creator-body' + (aside ? "" : " alone") + '"><section class="cstep cstep-' + id + '"><p class="sc kick stepno">Step ' + (UI.stepIndex + 1) + " of " + n + "</p>" + body + "</section>" + aside + "</div>" +
      (errs.length && !last ? '<ul class="todo">' + errs.map(function (m) { return "<li>" + esc(m) + "</li>"; }).join("") + "</ul>" : "") +
      '<div class="step-nav"><div class="actions">' + (UI.stepIndex > 0 ? '<button class="secondary" data-act="back">Back</button>' : "") + (last ? '<button class="primary" data-act="begin"' + (C.allErrors(draft).length ? " disabled" : "") + ">Set sail</button>" : '<button data-act="next" class="primary">Next</button>') +
      '<button class="secondary" data-act="surprise" title="Fill every step at random">Surprise Me</button></div></div></main>', { mood: "revelry", ornament: "rope" }) + menuHtml();
    UI.wire();
  }

  var ROPE = '<svg class="ropeline" viewBox="0 0 1000 20" preserveAspectRatio="none" aria-hidden="true"><path d="M0 10C40 3 80 17 120 10S200 3 240 10S320 17 360 10S440 3 480 10S560 17 600 10S680 3 720 10S800 17 840 10S920 3 1000 10" fill="none" stroke="#3a2412" stroke-width="8" vector-effect="non-scaling-stroke"/><path d="M0 10C40 3 80 17 120 10S200 3 240 10S320 17 360 10S440 3 480 10S560 17 600 10S680 3 720 10S800 17 840 10S920 3 1000 10" fill="none" stroke="#c8a070" stroke-width="5" vector-effect="non-scaling-stroke"/><path d="M0 10C40 3 80 17 120 10S200 3 240 10S320 17 360 10S440 3 480 10S560 17 600 10S680 3 720 10S800 17 840 10S920 3 1000 10" fill="none" stroke="#7a5a36" stroke-width="5" stroke-dasharray="2 7" vector-effect="non-scaling-stroke"/></svg>';

  // The live captain card beside most steps.
  function previewCard() {
    var C = PC.creator;
    var b = C.band(draft.age);
    var pic = draft.portraitSet && b ? C.portraitPath(draft.portraitSet, C.portraitBand(draft.age).band, false) : null;
    var name = (String(draft.first || "") + " " + String(draft.last || "")).trim() || "Your captain";
    var bits = [];
    if (b) bits.push("Age " + draft.age);
    if (draft.homeCity) bits.push("Ash-Born of " + draft.homeCity);
    if (draft.profession) bits.push("once " + aOrAn(draft.profession.toLowerCase()));
    var loss = C.lossById(draft.loss);
    var stats = PC.checks.STATS.map(function (s) { return '<div class="strow"><span>' + esc(s) + "</span>" + UI.statPips(draft.stats[s]) + "</div>"; }).join("");
    var tags = ["Ash-Born"].concat(loss ? [loss.tag] : [], draft.tags);
    return (pic ? '<img class="preview-portrait brassed" src="' + assetUrl(pic) + '" alt="">' : '<div class="preview-portrait empty">No portrait yet</div>') +
      '<p class="capname" style="margin-top:4px">' + esc(name) + "</p>" +
      '<p class="note" style="margin:2px 0 8px">' + esc(bits.join(" · ")) + "</p>" +
      '<div class="pstats">' + stats + "</div>" +
      (draft.traits.length || draft.flaw ? '<p class="small"><span class="sc">Traits:</span> ' + esc(draft.traits.join(", ")) + (draft.flaw ? ' · <span class="manicule flaw" style="font-size:16px">☞</span> ' + esc(draft.flaw) : "") + "</p>" : "") +
      '<p class="small"><span class="sc">Tags:</span> ' + esc(tags.join(", ")) + "</p>" +
      (draft.debuffs.length ? '<p class="small"><span class="sc">Old ailments:</span> ' + esc(draft.debuffs.join(", ")) + "</p>" : "") +
      (draft.shipName ? '<p class="small"><span class="sc">Ship:</span> <i>' + esc(PC.creator.shipName(draft.shipName)) + "</i></p>" : "");
  }

  function creatorStep() {
    switch (stepId()) {
      case "portrait": return stepPortrait();
      case "name": return stepName();
      case "origin": return stepOrigin();
      case "stats": return stepStats();
      case "training": return stepTraining();
      case "character": return stepCharacter();
      case "tags": return stepTags();
      case "mentor": return stepMentor();
      case "ship": return stepShip();
      default: return stepReview();
    }
  }

  function head(title, line) { return '<h2 class="title">' + title + "</h2>" + (line ? '<p class="note" style="font-size:19px;max-width:680px">' + line + "</p>" : ""); }

  function textField(label, path, opts) {
    opts = opts || {};
    return '<label class="field"><span>' + esc(label) + "</span>" +
      '<input type="' + (opts.type || "text") + '" data-field="' + path + '" value="' + esc(getField(path)) + '"' +
      (opts.max ? ' maxlength="' + opts.max + '"' : "") + (opts.min != null ? ' min="' + opts.min + '"' : "") +
      (opts.maxNum != null ? ' max="' + opts.maxNum + '"' : "") + (opts.redraw ? ' data-redraw="1"' : "") +
      (opts.placeholder ? ' placeholder="' + esc(opts.placeholder) + '"' : "") + "></label>";
  }

  // A pickable card. `act` is pick (one value) or toggle (a list).
  function card(act, field, value, title, body, opts) {
    opts = opts || {};
    var on = act === "pick" ? getField(field) === value : (getField(field) || []).indexOf(value) >= 0;
    var blocked = !on && (opts.blocked || opts.full);
    return '<button class="card' + (on ? " on" : "") + (blocked ? " blocked" : "") + '" data-act="' + act + '"' + (opts.unpick ? ' data-unpick="1"' : "") + ' data-field="' + field + '" data-value="' + esc(value) + '"' +
      (opts.max ? ' data-max="' + opts.max + '"' : "") + (blocked ? " disabled" : "") + ' aria-pressed="' + on + '">' +
      "<b>" + esc(title) + "</b>" + (body ? '<span class="small">' + esc(body) + "</span>" : "") + (opts.extra || "") +
      (!on && opts.blocked ? '<span class="small lock">' + esc(opts.blocked) + "</span>" : "") + "</button>";
  }

  function ailmentLine(n) { return n === 0 ? "no old ailments" : n === 1 ? "one old ailment" : "two old ailments"; }
  function tagLine(n) { return ["", "one starting tag", "two starting tags", "three starting tags"][n]; }

  // Portrait and age (§12.2): the slider, its band line, the cycler.
  function stepPortrait() {
    var C = PC.creator;
    var b = C.band(draft.age);
    var choices = C.captainPortraitChoices(draft);
    if (choices.length && !choices.some(function (c) { return c.set === draft.portraitSet; })) draft.portraitSet = choices[0].set; // what you see is what you pick
    var age = Number(draft.age) || 25;
    var track = "linear-gradient(90deg, var(--good) 0 " + (100 * 10.5 / 25) + "%, var(--mid) 0 " + (100 * 20.5 / 25) + "%, var(--bad) 0)";
    return head("Your captain") + '<div class="portraitstep">' + portraits(choices, "portraitSet", "Portrait") + '<div class="agepanel">' +
      '<label class="field"><span class="ageline"><b>Age</b><b class="agenum">' + age + '</b></span><span class="sliderwrap"><input class="slider" type="range" min="15" max="40" step="1" value="' + age + '" data-act="age" aria-label="Age" style="background:' + track + '">' +
      // Labeled ticks on the track (B1 of the M5 playtest).
      '<span class="ticks" aria-hidden="true">' + [15, 20, 25, 30, 35, 40].map(function (t) { return '<i style="left:' + (100 * (t - 15) / 25) + '%"><b></b>' + t + "</i>"; }).join("") + "</span></span></label>" +
      '<p class="sc bandline">' + (b ? tagLine(b.tags) + ", " + ailmentLine(b.debuffs) : "") + "</p>" +
      '<p class="note">15–25: one starting tag. 26–35: two tags and one old ailment. 36–40: three tags and two old ailments.</p>' +
      '<p class="note">Your portrait ages with you, and an eyepatch replaces it if you lose an eye.</p></div></div>';
  }

  // Every portrait once, in brass (build plan PR 11). No set names on screen
  // (§12.2): they're numbered, for a screen reader.
  function portraits(choices, field, label) {
    var cur = getField(field);
    return '<div class="pgrid">' + choices.map(function (c, i) {
      return '<button class="pf' + (c.set === cur ? " on" : "") + '" data-act="pick" data-field="' + field + '" data-value="' + esc(c.set) + '" aria-pressed="' + (c.set === cur) + '" aria-label="' + esc(label) + " " + (i + 1) + ' of ' + choices.length + '"><img src="' + assetUrl(c.path) + '" alt=""></button>';
    }).join("") + "</div>";
  }

  function stepName() {
    return head("Name") + '<div class="row2">' + textField("First name", "first", { max: 24 }) + textField("Last name", "last", { max: 24 }) + "</div>" +
      '<p><button class="secondary" data-act="randname">Random name</button></p>';
  }

  // Origin (§12.5): the origin cards, home city, old trade, what the fire took.
  function stepOrigin() {
    var C = PC.creator, Dc = PC.data.creator;
    var html = '<div class="cards">' + Dc.ORIGINS.map(function (o) {
      return o.locked ? '<button class="card blocked" disabled><b>' + esc(o.id) + '</b><span class="small lock">' + esc(o.locked) + "</span></button>"
        : '<div class="card on"><b>' + esc(o.id) + "</b></div>";
    }).join("") + "</div>";
    html += '<h3>Ash-Born</h3><p class="note">' + esc(Dc.ORIGINS[0].text) + "</p>" +
      '<div class="cards">' + Dc.HOME_CITIES.map(function (c) { return card("pick", "homeCity", c.id, c.id, null, { extra: '<span class="small"><i>' + esc(c.burned) + "</i> " + esc(c.effect) + "</span>" }); }).join("") + "</div>";
    html += '<h3>Your old trade</h3><p class="note">What you did before the fire. Pick one of its two skills for a free point of training.</p>' +
      '<div class="cards profgrid">' + Dc.PROFESSIONS.map(function (p) {
        var on = draft.profession === p.id;
        return '<div class="card' + (on ? " on" : "") + '"><b>' + esc(p.id) + '</b><span class="actions" style="margin-top:6px">' + p.free.map(function (t) {
          var pick = on && draft.freePoint === t;
          return '<button class="' + (pick ? "primary" : "secondary") + '" style="font-size:16px;padding:4px 10px;min-height:36px" data-act="trade" data-prof="' + esc(p.id) + '" data-skill="' + esc(t) + '" title="' + esc(PC.data.checkTypes[t].player) + '">' + esc(t) + "</button>";
        }).join("") + "</span></div>";
      }).join("") + "</div>";
    html += '<h3>What the fire took</h3><p class="note">Each loss weighs on you, and each can be won back—if you can find who took it.</p>' +
      '<div class="cards">' + C.lossChoices(draft).map(function (l) {
        return card("pick", "loss", l.id, l.name, l.text, { extra: '<span class="small lock" style="color:var(--accent)">' + esc(l.tag) + ": " + esc(l.penalty) + "</span>" });
      }).join("") + "</div>";
    return head("Origin") + html;
  }

  var STAT_TEXT = {
    Cunning: "Wits, planning, deception", Daring: "Nerve to act first and take risks", Command: "Leading groups",
    Seamanship: "Sailing and ship craft", Charm: "Winning individuals", Grit: "Endurance and will",
  };

  function stepper(act, key, value, canDown, canUp, extra) {
    return '<span class="stepper"><button data-act="' + act + '" data-key="' + esc(key) + '" data-d="-1"' + (canDown ? "" : " disabled") + ' aria-label="Lower">−</button>' +
      "<b>" + value + "</b>" +
      '<button data-act="' + act + '" data-key="' + esc(key) + '" data-d="1"' + (canUp ? "" : " disabled") + ' aria-label="Raise">+</button>' + (extra || "") + "</span>";
  }

  // The stats screen's text stays as built (§12.6).
  function stepStats() {
    var C = PC.creator;
    var left = C.statPointsLeft(draft);
    return head("Stats", "Every stat starts at 1. Spend <b>" + left + "</b> more point" + (left === 1 ? "" : "s") + ", at most 2 in a stat. A stat adds to every check in its family.") +
      '<table class="alloc">' + PC.checks.STATS.map(function (s) {
        return "<tr><th>" + esc(s) + '<br><span class="note">' + esc(STAT_TEXT[s]) + "</span></th><td>" +
          stepper("stat", s, draft.stats[s], C.canLowerStat(draft, s), C.canRaiseStat(draft, s)) + '</td><td class="edge">' + UI.statPips(draft.stats[s]) + "</td></tr>";
      }).join("") + "</table>";
  }

  function familyTypes() {
    var fam = {};
    PC.checks.STATS.forEach(function (s) { fam[s] = []; });
    Object.keys(PC.data.checkTypes).forEach(function (t) { fam[PC.data.checkTypes[t].stat].push(t); });
    return fam;
  }

  var touch = (function () { try { return globalThis.matchMedia && globalThis.matchMedia("(hover: none)").matches; } catch (e) { return false; } })();

  // Skills (§12.6): the counter pinned on top, groups by stat, the bonus
  // on each row, the free point as a gilt pip, the Player line on hover/tap.
  function stepTraining() {
    var C = PC.creator;
    var left = C.trainingLeft(draft);
    var fam = familyTypes();
    var html = head("Training") +
      '<div class="notice points">' + (left ? "<b>" + left + "</b> point" + (left === 1 ? "" : "s") + " left to spend." : "All points spent.") + "</div>" +
      '<p class="note" style="font-size:19px;max-width:680px">Some things you learned the hard way. Spend <b>6 points</b> on the skills you know best—no more than 2 in any one.' +
      (draft.freePoint ? " Your old trade's free point is already in <b>" + esc(draft.freePoint) + "</b>." : "") + "</p>" +
      '<p class="note" style="max-width:680px">Your bonus is the stat plus your training, and it\'s added to every roll of that skill. With +3 or better, most everyday tasks are easy.</p>' +
      '<p class="note">' + (touch ? "Tap a skill for details." : "Hover over a skill for details.") + "</p>";
    return html + '<div class="traingrid">' + PC.checks.STATS.map(function (s) {
      return '<section><div class="h4">' + esc(s) + " " + draft.stats[s] + " · " + esc(STAT_TEXT[s].toLowerCase()) + "</div>" +
        '<table class="alloc small-rows">' + fam[s].map(function (t) {
          var free = draft.freePoint === t ? ' <span title="Your old trade\'s free point" style="display:inline-block;width:11px;height:11px;border-radius:50%;background:var(--gilt);border:1px solid var(--gilt);vertical-align:middle"></span>' : "";
          return '<tr><th><span class="skilltip" tabindex="0" title="' + esc(PC.data.checkTypes[t].player) + '" style="border-bottom:1px dotted">' + esc(t) + "</span>" + free +
            '<span class="note tipline" hidden>' + esc(PC.data.checkTypes[t].player) + "</span></th><td>" +
            stepper("train", t, C.trainingTotal(draft, t), C.canLowerType(draft, t), C.canRaiseType(draft, t)) +
            '</td><td class="edge">' + signed(draft.stats[s] + C.trainingTotal(draft, t)) + "</td></tr>";
        }).join("") + "</table></section>";
    }).join("") + "</div>";
  }

  // The officer-lean line (§12.7): which officers warm to this pick.
  function leanLine(id) {
    var tag = (PC.data.officerLeaning || {})[id];
    return tag ? '<span class="small" style="color:var(--sea)"><i>Officers who value ' + esc(tag) + " warm to this</i></span>" : "";
  }

  function stepCharacter() {
    var C = PC.creator, Dc = PC.data.creator;
    var html = head("Traits and flaw", "Pick two traits and one flaw. Traits give +1 to their skills; your flaw costs −1 and tempts you at the worst moments. Your officers will judge you by them.") +
      "<h3>Traits (" + draft.traits.length + " of " + Dc.START.traitCount + ")</h3>";
    Dc.TRAIT_GROUPS.forEach(function (g) {
      html += "<h4>" + esc(g.group) + '</h4><div class="cards small-cards">' + g.traits.map(function (t) {
        var full = draft.traits.length >= Dc.START.traitCount && draft.traits.indexOf(t.id) < 0;
        return card("toggle", "traits", t.id, t.id, t.text, { max: Dc.START.traitCount, blocked: C.blockedBy(draft, t.id), full: full, extra: leanLine(t.id) });
      }).join("") + "</div>";
    });
    html += "<h3>Flaw</h3>" + '<div class="cards small-cards">' + Dc.FLAWS.map(function (f) {
      // Once a flaw is picked the others grey out, as the traits do (#4); tap yours again to change it.
      return card("pick", "flaw", f.id, f.id, f.text, { blocked: C.blockedBy(draft, f.id), full: !!draft.flaw && draft.flaw !== f.id, unpick: true, extra: leanLine(f.id) });
    }).join("") + "</div>";
    return html;
  }

  function stepTags() {
    var C = PC.creator, Dc = PC.data.creator;
    var n = C.tagsAllowed(draft), d = C.debuffsRequired(draft);
    var loss = C.lossById(draft.loss);
    var words = ["", "one", "two", "three"];
    var html = head("Tags", "What people say about you: what you're known for, and your quirks. Your years give you <b>" + words[n] + "</b>.") +
      '<p class="small">Already yours: <b>Ash-Born</b>' + (loss ? ", <b>" + esc(loss.tag) + "</b> (" + esc(loss.name.toLowerCase()) + ")" : "") + ". These don't count.</p>" +
      "<h3>Tags (" + draft.tags.length + " of " + n + ")</h3>";
    Dc.TAG_GROUPS.forEach(function (g) {
      html += "<h4>" + esc(g.group) + '</h4><div class="cards small-cards">' + g.tags.map(function (t) {
        var full = draft.tags.length >= n && draft.tags.indexOf(t.id) < 0;
        return card("toggle", "tags", t.id, t.id, t.text, { max: n, blocked: C.blockedBy(draft, t.id), full: full });
      }).join("") + "</div>";
    });
    if (d) {
      html += "<h3>Old ailments (" + draft.debuffs.length + " of " + d + ')</h3><p class="note">The years leave their mark. Pick <b>' + words[d] + "</b>. Some can be cured, for a price.</p>" +
        '<div class="cards small-cards">' + Dc.DEBUFFS.map(function (x) {
          var full = draft.debuffs.length >= d && draft.debuffs.indexOf(x.id) < 0;
          return card("toggle", "debuffs", x.id, x.id, x.text, { max: d, blocked: C.blockedBy(draft, x.id), full: full, extra: '<span class="small sc" style="color:' + (x.life === "Curable" ? "var(--good)" : "var(--accent)") + '">' + esc(x.life) + "</span>" });
        }).join("") + "</div>";
    }
    return html;
  }

  function stepMentor() {
    var C = PC.creator, Dc = PC.data.creator;
    var choices = C.mentorPortraitChoices(draft);
    if (!draft.mentor.portraitSet || !choices.some(function (c) { return c.set === draft.mentor.portraitSet; })) draft.mentor.portraitSet = choices[0].set;
    var html = head("Your mentor", "An old hand who sailed with you out of the ashes: your first officer, your first Quartermaster, and already a friend. Once a season, you can reroll a failed check in something your mentor taught you.") +
      '<div class="row2">' + textField("Mentor's first name", "mentor.first", { max: 24 }) + textField("Last name", "mentor.last", { max: 24 }) + "</div>" +
      '<p><button class="secondary" data-act="randmentor">Random name</button></p>' +
      portraits(choices, "mentor.portraitSet", "Mentor portrait") +
      "<h3>Type</h3>" + '<div class="cards">' + Dc.OFFICER_TYPES.map(function (t) {
        return card("pick", "mentor.type", t.id, t.id, t.perk + ". Teaches: " + t.lessons + ".");
      }).join("") + "</div>";
    // Two labeled groups, each its own color (Playtest Pins 0.8, #4). Once
    // one is picked the rest of that group grey out; tap the pick again to
    // clear it.
    function traitCards(field, blockFn) {
      var picked = getField(field);
      return ["warm", "neutral", "cold"].map(function (w) {
        return "<h4>" + { warm: "Warm", neutral: "Steady", cold: "Dark" }[w] + '</h4><div class="cards small-cards">' +
          Dc.OFFICER_TRAITS.filter(function (t) { return t.warmth === w; }).map(function (t) {
            return card("pick", field, t.id, t.id, t.hook + ". Likes " + t.likes + ", dislikes " + t.dislikes + ".",
              { blocked: blockFn ? blockFn(t.id) : null, full: !!picked && picked !== t.id, unpick: true });
          }).join("") + "</div>";
      }).join("");
    }
    var picks = function (v) { return v ? ' <span class="note">· picked: ' + esc(v) + " (tap it again to change)</span>" : ""; };
    html += '<div class="traitgroup voice"><h3>Voice trait (pick 1)' + picks(draft.mentor.voice) + '</h3><p class="note">How your mentor talks and what they care about.</p>' + traitCards("mentor.voice") + "</div>" +
      '<div class="traitgroup secondary"><h3>Secondary trait (pick 1)' + picks(draft.mentor.secondary) + "</h3>" + (draft.mentor.voice ? traitCards("mentor.secondary", function (id) { return C.secondaryBlocked(draft, id); }) : '<p class="note">Pick a voice trait first.</p>') + "</div>" +
      '<p class="note">Your mentor\'s drive and fear are rolled when the game begins, and stay hidden until you learn them.</p>';
    return html;
  }

  function stepShip() {
    return head("Your ship") + '<div class="ship-plate"><img class="ship-art brassed" src="' + assetUrl(PC.data.shipArt("Sloop")) + '" alt="A sloop">' +
      '<p class="note" style="font-size:19px">She\'s battered and half-armed, but she\'s yours: 14 of 20 hull strength, 6 of 10 guns, a shallow draft for the shoals, and twelve green hands.</p></div>' +
      textField("Her name", "shipName", { max: 34 }) +
      '<p><button class="secondary" data-act="randship">Random name</button></p>' +
      '<p class="note">Leave off “the”; the game adds it (“the Drunken Saint”).</p>';
  }

  // Review (§12.11): both portraits, sections with Change links, the money.
  function stepReview() {
    var C = PC.creator;
    var errs = C.allErrors(draft);
    var loss = C.lossById(draft.loss), city = C.cityById(draft.homeCity);
    function sec(title, step, body) {
      var i = C.STEPS.map(function (s) { return s.id; }).indexOf(step);
      return '<div class="review-sec"><h3>' + esc(title) + ' <button class="link" data-act="gostep" data-i="' + i + '">Change</button></h3>' + body + "</div>";
    }
    var training = Object.keys(PC.data.checkTypes).filter(function (t) { return C.trainingTotal(draft, t); })
      .map(function (t) { return esc(t) + " +" + C.trainingTotal(draft, t); }).join(", ");
    var m = draft.mentor;
    var b = C.band(draft.age);
    var cap = draft.portraitSet && b ? C.portraitPath(draft.portraitSet, C.portraitBand(draft.age).band, false) : null;
    var men = m.portraitSet ? C.portraitPath(m.portraitSet, "old", false) : null;
    var html = head("Review");
    if (errs.length) {
      html += '<div class="todo"><p><b>Still to do:</b></p><ul>' + errs.map(function (e) {
        var i = C.STEPS.map(function (s) { return s.id; }).indexOf(e.step);
        return '<li><button class="link" data-act="gostep" data-i="' + i + '">' + esc(C.STEPS[i].title) + "</button>: " + esc(e.message) + "</li>";
      }).join("") + "</ul></div>";
    }
    var fig = function (src, who, role) { return src ? '<figure><img class="brassed" src="' + assetUrl(src) + '" alt=""><figcaption><b>' + esc(who || "?") + "</b>" + role + "</figcaption></figure>" : ""; };
    html += '<div class="reviewgrid"><div class="reviewfaces">' + fig(cap, (String(draft.first || "") + " " + String(draft.last || "")).trim(), "You") + fig(men, (String(m.first || "") + " " + String(m.last || "")).trim(), "Your mentor") + '</div><div class="reviewsecs">';
    html += sec("Your captain", "portrait", "<p>Age " + esc(draft.age) + "</p>") +
      sec("Name", "name", "<p>" + esc((String(draft.first) + " " + String(draft.last)).trim() || "?") + "</p>") +
      sec("Origin", "origin", "<p>Ash-Born of " + esc(draft.homeCity || "?") + (city ? ' <span class="note">(' + esc(city.effect) + ")</span>" : "") +
        "<br>Once " + esc(aOrAn((draft.profession || "?").toLowerCase())) + (draft.freePoint ? ", free point in " + esc(draft.freePoint) : "") +
        "<br>" + (loss ? esc(loss.name) + ": " + esc(loss.tag) + ' <span class="note">(' + esc(loss.penalty) + ")</span>" : "Nothing lost yet") + "</p>") +
      sec("Stats", "stats", "<p>" + PC.checks.STATS.map(function (s) { return esc(s) + " " + draft.stats[s]; }).join(" · ") + "</p>") +
      sec("Skills", "training", "<p>" + (training || "None") + "</p>") +
      sec("Traits and flaw", "character", "<p>" + esc(draft.traits.join(", ") || "None") + (draft.flaw ? "; flaw: " + esc(draft.flaw) : "") + "</p>") +
      sec("Tags", "tags", "<p>Ash-Born" + (loss ? ", " + esc(loss.tag) : "") + (draft.tags.length ? ", " + esc(draft.tags.join(", ")) : "") +
        (draft.debuffs.length ? '<br><span class="note">Old ailments:</span> ' + esc(draft.debuffs.join(", ")) : "") + "</p>") +
      sec("Your mentor", "mentor", "<p>" + esc((String(m.first) + " " + String(m.last)).trim() || "?") + (m.type ? ", " + esc(m.type) : "") +
        (m.voice ? "<br>" + esc(m.voice) + (m.secondary ? ", " + esc(m.secondary) : "") : "") + "</p>") +
      sec("Your ship", "ship", "<p>" + (PC.creator.shipName(draft.shipName) ? "The <i>" + esc(PC.creator.shipName(draft.shipName)) + "</i>" : "?") + ", a battered sloop</p>") + "</div></div>" +
      '<p class="startline">You start with <b>' + gold(600 + (city && city.gold ? city.gold : 0)) + " gold in the ship's chest</b> (the crew's, until it's split) and <b>nothing in your own purse</b>, plus 10 lots of provisions, " + esc(PC.data.creator.START.startKit) + ". <b>No one knows your name yet.</b></p>";
    return html;
  }

  // A random-name draw that doesn't repeat until the pool is used up (§36.2).
  function remember(kind, name) {
    draft.shown = draft.shown || { captain: [], mentor: [], ship: [] };
    draft.shown[kind] = (draft.shown[kind] || []).concat([name]);
  }

  function wireFields() {
    UI.root.querySelectorAll("input[data-field]").forEach(function (el) {
      var path = el.dataset.field;
      el.addEventListener("input", function () {
        setField(path, el.type === "number" ? el.value : el.value);
        saveDraft();
      });
      if (el.dataset.redraw) {
        el.addEventListener("change", function () {
          var n = Math.round(Number(el.value));
          if (n >= 15 && n <= 40) {
            setField(path, n);
            PC.creator.fitToAge(draft);
          }
          saveDraft();
          UI.draw();
        });
      }
    });
  }

  // ---- What the buttons do ----

  UI.handle({
    "gostep": function (el) { UI.stepIndex = Number(el.dataset.i); },
    "next": function () { if (UI.stepIndex < PC.creator.STEPS.length - 1) UI.stepIndex += 1; },
    "back": function () { if (UI.stepIndex > 0) UI.stepIndex -= 1; },
    "age": function (el) {
      draft.age = Math.round(Number(el.value));
      PC.creator.fitToAge(draft);
    },
    "trade": function (el) {
      draft.profession = el.dataset.prof;
      draft.freePoint = el.dataset.skill;
      PC.creator.fitToProfession(draft);
    },
    "pick": function (el) {
      var f = el.dataset.field, v = el.dataset.value;
      if (el.dataset.unpick && getField(f) === v) v = null; // tap a pick again to clear it
      setField(f, v);
      if (f === "mentor.voice" && !v) draft.mentor.secondary = null;
      if (f === "profession") PC.creator.fitToProfession(draft);
      if (f === "mentor.voice" && draft.mentor.secondary && PC.creator.secondaryBlocked(draft, draft.mentor.secondary)) draft.mentor.secondary = null;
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
      UI.stepIndex = PC.creator.STEPS.length - 1;
    },
    "resetdraft": function () { draft = PC.creator.blankDraft(); draft.shown = { captain: [], mentor: [], ship: [] }; UI.stepIndex = 0; },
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
