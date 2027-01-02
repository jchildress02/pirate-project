/* Pirate Chronicle — the Battle of Ocracoke, pirate side (§39.2; the
 * Ocracoke Setpiece Scene Records Part 1; Milestone 10, PR 5).
 *
 * The author's language is final (with the agreed fixes); the effects and
 * numbers are the records' placeholders. Bracketed variant lines are text
 * pieces shown under a condition (js/scenes.js textOf). The engine side
 * (firing, the battles, the storm's effects) is js/setpiece.js.
 *
 *   P1 Revealing the Attack   sp1_pir_reveal, _out, _keeper, _keeper2
 *   P2 Twopenny's Speech      sp1_pir_speech, sp1_pir_speech_2
 *   P3 Variant 1              sp1_pir_escape, sp1_pir_ra_beach, _ra_ship, _ra_sea (1A), sp1_pir_or_ship (1B)
 *   the storm                 sp1_pir_storm, sp1_pir_storm_breaking, sp1_pir_ra_end, sp1_pir_or_end
 *   P4 Variant 2              sp1_pir_council, sp1_pir_prep, sp1_pir_position, sp1_pir_barrage,
 *                             sp1_pir_woods, sp1_pir_woods_wait (2, 3, _column), sp1_pir_land_end
 *
 * Tokens: {keeper.first} is the tavern keeper ([Keeper] in the records),
 * [Ship Name], [Ship Type], [Quartermaster], [Brother], {captain.last}.
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});
  PC.data = PC.data || {};
  PC.data.scenes = PC.data.scenes || {};

  function P() { return Array.prototype.slice.call(arguments).join("\n\n"); }
  function W(when, text) { return { when: when, text: text }; }
  var fl = function (n) { return { flag: n }; }, nf = function (n) { return { notFlag: n }; }, fn = function (n) { return { fn: n }; };
  var FREDDY = fn("sp1_freddyPresent"), BROTHER = fl("brother_present"), PLAN = fn("sp1_planKnown"), WARNED = fn("sp1_warned");
  var WOMAN = { gender: "f" }, MAN = { not: { gender: "f" } };
  var HURRICANE_1754 = [{ season: "Hurricane" }, { minYear: 1754 }, { maxYear: 1754 }];
  var BEACH = { not: fn("sp1_woods") };
  var T = function (delta, atLeast) { return { hook: "sp1_twopenny", delta: delta, atLeast: atLeast }; };
  var TO_BANKS = { hook: "sp1_to", node: "hatteras" };

  // ---- Shared blocks (stored once; Part 1 §2) -------------------------------------
  var NECKLACE = [
    "“I’ll pay you back in full one day, but for now, I’d like you to have this.”",
  ];
  var RUBY_GIVE = P(
    "“I’ve been holding onto that since Amber Jack and I sacked New Orleans. I was saving it for the girl of my dreams. But since it seems like I ain’t going to find her anytime soon, it’s yours now.”");
  var RUBY_STAMMER = [
    W(MAN, "“Not that you’re the girl of my dreams,” he stammers. “Go sell it or something. I don’t care. Just… thanks, Captain.”"),
    W(WOMAN, "“Not that—I mean, I’m not saying you’re—” he stammers. “Go sell it or something. I don’t care. Just… thanks, Captain.”"),
  ];
  // The three replies to Twopenny's thanks (1A, 2A, 2B): approval Honor / Glory / Defiance.
  function thanks(effects, text, exit) {
    return [
      { id: "team", label: "Thanks, Twopenny. We make a good team.", approval: ["Honor"], result: { text: text, effects: effects, exit: exit } },
      { id: "recognized", label: "Glad my contribution is being recognized.", approval: ["Glory"], result: { text: text, effects: effects, exit: exit } },
      { id: "run", label: "Ugh, I should have run when I had the chance.", approval: ["Defiance"], result: { text: text, effects: effects, exit: exit } },
    ];
  }
  // The storm's success text, first paragraph (both paths); sp1_storm's
  // partial line follows it.
  // Key's side (PR 6) has its own first paragraph; the storm's other scenes are shared.
  var KEY = fl("sp1_key_joined");
  var STORM_PARA1 = [W({ not: KEY }, "You fight the storm for the next two days as it smashes your battle-worn [Ship Type]. Your crew works heroically to pump water from the hold, patch up any holes, and keep her afloat."),
    W({ all: [{ not: KEY }, fl("freddy_aboard")] }, " Freddy Fearless proves his name, as he takes on the most dangerous jobs atop the rigging without a second thought."),
    W(KEY, "You fight the sea for the next two days as the raging tempest batters your [Ship Name]. Your crew works heroically to pump water from the hold, patch up any holes, and keep her afloat.")];
  var STORM_PARTIAL = "The [Ship Name] comes out the other side with a cracked mast, knee-deep seawater in the hold, and two fewer hands than she went in with.";
  var STRANDED = "With too few hands left to work the sails, the [Ship Name] drifts helplessly for several days before spotting sails on the horizon.";
  // Where the storm's survivors go next: the Rearguard's reunion, or the run's end.
  var AFTER_STORM = [{ when: KEY, to: "sp1_key_storm_end" }, { when: fl("rearguard"), to: "sp1_pir_ra_end" }, "sp1_pir_or_end"];

  var S = {};
  // sp1_storm's check (Part 1 §2), shared by both sides' storm scenes.
  function stormChoice() {
    return { id: "ride", label: "Ride out the storm.", check: { type: "Ride Out Storm", dr: 3, bonusWhen: [{ when: fl("freddy_aboard"), label: "Freddy Fearless", value: 1 }] },
      outcomes: {
        clean: { text: STORM_PARA1, effects: [{ hook: "sp1_hull", pct: 0.05 }], exit: AFTER_STORM },
        partial: { text: STORM_PARA1.concat(["\n\n" + STORM_PARTIAL]), effects: [{ hook: "sp1_hull", pct: 0.10 }, { hook: "sp1_hands", min: 2, max: 2 }], exit: AFTER_STORM },
        setback: { text: "", exit: "sp1_pir_storm_breaking" },
      } };
  }

  // ==== P1: Revealing the Attack (Spring or Summer 1754) ============================
  S.sp1_pir_reveal = {
    id: "sp1_pir_reveal", kind: "choice", title: "Revealing the Attack", where: "Ocracoke, the Tavern", ap: 0, repeat: "once",
    firesWhen: { all: [{ season: ["Spring", "Summer"] }, { minYear: 1754 }, { maxYear: 1754 }, PLAN] },
    cast: ["twopenny"],
    auto: { type: "Read People", dr: 2, flag: "sp1_rp" },
    setup: [
      P("You enter the tavern to find the Beach Captain, Arthur Twopenny, leaning on the bar in a heated argument with the tavern keeper. Despite the heat, Twopenny still wears his long black coat and trademark gull-feathered hat. The argument does appear to be somewhat one-sided, with Twopenny red-faced and steaming, and {keeper.first} appearing bored.",
        "“...the rum! Why is the rum gone?” Twopenny accuses the tavern keeper as you stride in. {keeper.first} shrugs, before Twopenny turns and notices you."),
      "\n\n",
      W({ not: fn("sp1_twopennyRival") }, "“Ah, Captain {captain.last}!” Twopenny greets you, adjusting his eyepatch. “I regret to inform you that this joke of a tavern keeper has lost two entire barrels of rum, so if you were hoping for a drink, you’d best look elsewhere.”"),
      W(fn("sp1_twopennyRival"), "“Just perfect. More fools to keep me company,” Twopenny remarks. “I regret to inform you that this joke of a tavern keeper has lost two entire barrels of rum. I hope you’re better behaved when you’re sober.”"),
      "\n\n“The rum was stolen,” {keeper.first} corrects him.",
      W(fl("sp1_rp_clean"), " From the tavern keeper’s nonchalant demeanor, it seems like there may be more to the story."),
    ],
    choices: [
      { id: "outside", label: "Twopenny, there’s something I need to tell you. Preferably not here.",
        result: { text: "He raises an eyebrow above his eyepatch and glances around nervously, before clearing his throat. “Ah yes, important business I’m sure. Let’s talk outside.” He throws a poisonous glance in the tavern keeper’s direction as you leave.", exit: "sp1_pir_reveal_out" } },
      { id: "insult", label: "You’re a short man with a shorter temper. My business is with {keeper.first}.",
        result: { text: "Twopenny huffs and storms out the door. As soon as he leaves, {keeper.first} leans in and whispers, “The rum isn’t really gone. Me and a few of the boys just wanted to see how red his face can get. Now, what can I do for you?”", exit: "sp1_pir_reveal_keeper", carry: true } },
      { id: "rum", label: "Is the rum really stolen, or was it given away?",
        result: { text: P("“Some ruffians probably ran away with it into the woods overnight. Probably drank it all by now.” Twopenny huffs and storms out the door, seemingly aware he won’t be getting the answers he’s looking for.",
          "As soon as he leaves, {keeper.first} leans in and whispers, “The rum isn’t really gone. Me and a few of the boys just wanted to see how red his face can get. Now, what can I do for you?”"), exit: "sp1_pir_reveal_keeper", carry: true } },
    ],
  };
  S.sp1_pir_reveal_out = {
    id: "sp1_pir_reveal_out", kind: "choice", title: "Revealing the Attack", where: "Ocracoke, outside the Tavern", ap: 0, repeat: "once", cast: ["twopenny"],
    setup: "“Now, what’s so important?” he asks quietly once you’re clear of the tavern.",
    choices: [
      { id: "prepare", label: "The navy is planning to attack Ocracoke. We need to prepare.",
        result: { text: "Twopenny strokes his rough brown beard thoughtfully. “If what you say is true, we’ve got a lot of work to do. Come back after the end of summer, once I’ve gathered more crews. Thank you for telling me. The advance notice means we can be better prepared for the battle to come.”",
          effects: [T(1), { flag: "ocr_warned_twopenny" }, { flag: "ocr_warned" }], exit: "hub" } },
      { id: "evacuate", label: "Admiral Key is sending a squadron to attack Ocracoke. We need to evacuate.",
        result: { text: P("Twopenny’s face goes red at once. “Evacuate? Evacuate?! I should have you hanged for cowardice. If the navy is coming, we’ll be here to meet them, and we’ll fight tenaciously for every inch of the beach.”",
          "He glances over at the ragged pirates lounging on the beach. “Of course, I’ll need to whip the boys back into shape. Come back after the end of summer once we’re ready.”"),
          effects: [{ flag: "ocr_warned_evac" }], exit: "hub" } },
      { id: "nevermind", label: "Actually, never mind.",
        result: { text: "“Oh, wasting my time, then? Get out of here before I put you in the stocks!”", effects: [T(-1)], exit: "hub" } },
    ],
  };
  S.sp1_pir_reveal_keeper = {
    id: "sp1_pir_reveal_keeper", kind: "choice", title: "Revealing the Attack", where: "Ocracoke, the Tavern", ap: 0, repeat: "once",
    setup: "{keeper.first} wipes down the bar.",
    choices: [
      { id: "tell", label: "“The navy is planning to attack the island.”",
        result: { text: "{keeper.first} winces. “Well, that’s bad news. Guess I should start packing up. It was a good run.”", exit: "sp1_pir_reveal_keeper2", carry: true } },
    ],
  };
  var KEEPER_REGARDLESS_P = "“Regardless, I’ll share the news with the lads. Some of them may stick around after the end of summer to die with you.”";
  S.sp1_pir_reveal_keeper2 = {
    id: "sp1_pir_reveal_keeper2", kind: "check", title: "Revealing the Attack", where: "Ocracoke, the Tavern", ap: 0, repeat: "once",
    setup: "",
    choices: [
      { id: "defense", label: "What are you talking about? We should be preparing a defense!",
        result: { text: "He shrugs. “If you say so. I’ll share the news with the lads and see what they want to do. Come back after the end of the summer, once we’ve gathered a few more crews.”", exit: "hub" } },
      { id: "persuade", label: "I know all about their plan. We can defend the island.", check: { type: "Persuade", dr: 2 },
        outcomes: {
          clean: { text: "He seems pleasantly surprised. “Well, in that case, I’ll let the lads know. Come back after the end of summer, once we’ve gathered a few more crews.”", effects: [{ flag: "ocr_warned_keeper" }, { flag: "ocr_warned" }], exit: "hub" },
          partial: { text: P("He furrows his brow. “I won’t ask how you acquired that information. But good luck convincing the others. Come back after the end of summer to make your case.”", KEEPER_REGARDLESS_P), exit: "hub" },
          setback: { text: P("“Good luck with that. I plan to be halfway to Nassau by the time the navy gets here.”", KEEPER_REGARDLESS_P), exit: "hub" },
        } },
      { id: "intimidate", label: "We’ll be defending the island with our lives. If you run, I’ll smash those bottles over your head until I get bored.", check: { type: "Intimidate", dr: 2 },
        outcomes: {
          clean: { text: "His eyes widen and he steps back from the bar, throwing his hands up. “Okay, okay, calm down. I’ll let the lads know. Come back after the end of summer once we’ve gathered a few more crews.”", effects: [{ flag: "ocr_warned_keeper" }, { flag: "ocr_warned" }, { dread: 3 }], exit: "hub" },
          partial: { text: P("He furrows his brow. “I’ll hold off on packing for now, I suppose. But good luck convincing any of this lot to join you.”", "“Regardless, I’ll share the news with the boys. Come back after the end of summer, once we’ve gathered a few more crews.”"), exit: "hub" },
          setback: { text: P("He rolls his eyes. “Guess I’ll pack up the bottles first.”", "“Regardless, I’ll tell the lads so they’ve got a chance to pack up too. Who knows, some of them might even stick around after the end of summer to die with you.”"), exit: "hub" },
        } },
      { id: "nohope", label: "You’re right. This sorry lot has no hope of winning.",
        result: { text: P("He nods in agreement. “Sad but true. It was different when Amber Jack was around.”", "“Regardless, come back after the end of the summer if you want to say your goodbyes to our little pirate paradise.”"), exit: "hub" } },
    ],
  };

  // ==== P2: Twopenny's Speech (Hurricane 1754) ========================================
  var START = { hook: "sp1_start" };
  S.sp1_pir_speech = {
    id: "sp1_pir_speech", kind: "choice", title: "Twopenny’s Speech", where: "Ocracoke, the Tavern", ap: 0, repeat: "once",
    firesWhen: { all: HURRICANE_1754.concat([nf("sp1_key_joined"), nf("sp1_started")]) },
    cast: ["twopenny"], setpiece: true,
    setup: [
      P("A muggy drizzle falls upon the deserted beach. The pirates’ sloops bob up and down in the harbor with nobody aboard. As you walk the beach, you hear a man’s muffled shouting carrying through the thin walls of the tavern.",
        "You push open the doors to a gust of hot air, and find that every pirate in town seems to be here. A colorful crowd of thieves, corsairs, and swashbucklers is packed wall-to-wall, the sweaty mass of pirates radiating all its corresponding smells.",
        "Most sit casually, facing away from the door, listening to an aggressive speech from the red-faced Beach Captain, Arthur Twopenny. He’s standing on a table on the far side of the room, a second gull feather in his hat now, still wearing his long black coat despite the oppressive heat. You walk into what appears to be a rant in progress."),
      "\n\n“...shameful! Disgraceful!” Twopenny points an accusatory finger out at the room. ",
      W({ not: WARNED }, "“Cowards, all of you! You aren’t fit to fly the black!"),
      W(WARNED, "“Cowards, all of you! I dragged you all here and now you just want to run? You aren’t fit to fly the black!"),
      " And when Jack comes back, he’ll hang every one of you!”\n\n",
      P("“Jack ain’t coming back,” responds a voice from amongst the pirates. A murmur spreads across the crowd. Twopenny only seems to become more agitated.",
        "“I’ll tell you right now, if you think Amber Jack isn’t coming back, you are dead wrong!” he bellows. “None of you - none of you - know him like I do. He is coming back! And when he does, you’ll all have to answer for your cowardice!” His voice dips into a slight quiver at the end. It seems that he’s attempting to convince himself as much as the assembled buccaneers.",
        "Then, he notices you.",
        "“Captain {captain.last}!” he shouts over at you. “You’re just in time. Talk some sense into these cowards!” Every face in the tavern turns to look at you."),
      W(BROTHER, " At the back of the tavern, [Brother] catches your eye. He looks frightened."),
    ],
    choices: [
      { id: "what", label: "Uh, what is this about?", hiddenUnless: { not: WARNED },
        result: { text: "Twopenny furrows his brow. “You haven’t heard?”", effects: [START], exit: "sp1_pir_speech_2" } },
      { id: "right", label: "He’s right, Amber Jack will come back.",
        result: { text: "Twopenny smiles. “See? I’m not the only one who knows the truth.”", effects: [START], exit: "sp1_pir_speech_2" } },
      { id: "nevermet", label: "Don’t ask me. Never met the guy.",
        result: { text: "Twopenny’s face turns sour. “If you had, you’d know he’d do anything for his men.”", effects: [START], exit: "sp1_pir_speech_2" } },
      { id: "whocares", label: "Who cares?",
        result: { text: "“Who cares?! I care!” shouts Twopenny, now incandescent with anger. “We all should care!”", effects: [START], exit: "sp1_pir_speech_2" } },
    ],
  };
  // The rally's results: clean 4 crews, partial 3 → Variant 2; setback → Variant 1, sided.
  function rally(clean, partial, setback, cleanFx) {
    return {
      clean: { text: clean, effects: [{ flag: "ocr_crews_4" }, { flag: "sided_with_twopenny" }].concat(cleanFx || []), exit: "sp1_pir_council" },
      partial: { text: partial, effects: [{ flag: "ocr_crews_3" }, { flag: "sided_with_twopenny" }], exit: "sp1_pir_council" },
      setback: { text: setback, effects: [{ flag: "sided_with_twopenny" }], exit: "sp1_pir_escape" },
    };
  }
  S.sp1_pir_speech_2 = {
    id: "sp1_pir_speech_2", kind: "check", title: "Twopenny’s Speech", where: "Ocracoke, the Tavern", ap: 0, repeat: "once", cast: ["twopenny"], setpiece: true,
    setup: [
      "“The navy is coming to take the island,” Twopenny tells you. “And this lily-livered lot wants to pack up and run!” Some of the assembled pirates appear unmoved, while others cast their eyes dejectedly at the floor.",
      W({ all: [fn("sp1_sawFleet"), { not: PLAN }] }, "\n\nYou’ve seen the fleet at anchor in Norfolk. If any part of it comes here in force, these pirates are in for the fight of their lives."),
      W(PLAN, "\n\nYou know what Admiral Key is planning. One ship of the line, a squadron of support ships, and two hundred marines. But their commander struck you as rather lacking."),
      W({ all: [{ not: fn("sp1_sawFleet") }, { not: PLAN }] }, "\n\nYou’ve heard that the fleet that’s just arrived in Norfolk is fearsome. At the same time, the Scottish navy isn’t exactly known for its competence."),
    ],
    choices: [
      { id: "beat", label: "I know all about their plan, and what’s coming. Admiral Key told me himself. It’s a strong force, but their commander is nothing special. They wouldn’t have the stomach for a hard fight.",
        hiddenUnless: PLAN, check: { type: "Persuade", dr: 1, easierWhen: WARNED },
        outcomes: rally(
          "The pirates seem heartened by your words. Twopenny appears surprised, then grins. “See?” he says. “We’ve had a man on the inside the whole time! We know all about their plan, and we’ll be ready for them.”",
          "Some of the pirates grumble, but most seem heartened to know what they’d be facing. “Fortune favors us, lads!” Twopenny shouts, drawing the crowd back in. “Captain {captain.last} knows what they’re planning, and we can throw them back into the sea!”",
          "The pirates appear skeptical. “And why would Key tell you his plans?” one of them shouts. “You’re full of shit,” yells another. The pirates begin to get up and brush past you as they walk out of the tavern.") },
      { id: "doomed", label: "I’ve been to Norfolk, and I know all about their plan. The island is doomed. We should leave while we can.", hiddenUnless: PLAN,
        result: { text: "“Liar!” Twopenny shouts at you. “You’re just a coward like the rest of them!” One by one at first, then in large groups, the pirates get up and walk out of the tavern as Twopenny continues shouting after them.", effects: [T(-1)], exit: "sp1_pir_escape" } },
      { id: "threaten", label: "You’re all weak. Once we finish with the navy, I’ll find any man who ran and strangle him myself.",
        check: { type: "Intimidate", dr: 2, easierWhen: WARNED },
        outcomes: rally(
          "None of the pirates want to make eye contact with you. But none of them move. Twopenny smiles at you and nods.",
          "You spot a few of the pirates whispering to each other, and a handful of eye rolls, but many seem suitably intimidated.",
          "Your threat is met by incredulous laughter, as the pirates get up and begin to walk out the door. Twopenny begins shouting again, but they don’t seem to care.", [{ dread: 3 }]) },
      { id: "together", label: "Think about it—if we run, they’ll just hunt us down one by one and we’ll have nowhere to go. If we fight together, we may have a chance.",
        check: { type: "Persuade", dr: 2, orType: "Leadership", easierWhen: WARNED },
        outcomes: rally(
          "A gentle murmur of agreement runs through the crowd. “{captain.He}’s right,” you hear one of the pirates say. “If we scatter now, we’ll just be cut to pieces later,” another pipes up. Twopenny nods his thanks at you.",
          "The pirates seem uncertain, but it’s clear your words have swayed some. A handful of pirates get up and leave, but most stay.",
          "The mass of pirates begins shouting back at you. “We don’t stand a chance,” one of the pirates cries. Before you can get another word in, the pirates start to walk out the door.") },
      { id: "evacuate", label: "They’re right. There’s no hope of resisting the navy. We should all get out of here.",
        result: { text: "A murmur spreads across the room as many of the pirates begin to get up and leave. Twopenny starts shouting again. “Any man who leaves here is a traitor! I’ll give Jack every single one of your names!” His threats don’t seem to have an effect. Nevertheless, he shouts himself hoarse, until he’s left completely alone in the tavern.", effects: [T(-1)], exit: "sp1_pir_escape" } },
      { id: "leaving", label: "I don’t care what happens. I’m leaving.",
        result: { text: "You’re followed by most of the pirates, as Twopenny begins shouting again.", exit: "sp1_pir_escape" } },
    ],
  };

  // ==== P3: Variant 1, Escaping Ocracoke ===============================================
  function info(id, label, text) { return { id: id, label: label, info: true, result: { text: text, exit: "sp1_pir_escape_3" } }; }
  // Three pages (the author's page breaks: Playtest Pins 0.15, 2-20).
  function escPage(id, setup, choices) { return { id: id, kind: "choice", title: "Escaping Ocracoke", where: "Ocracoke, the beach", ap: 0, repeat: "once", cast: ["twopenny"], setpiece: true, setup: setup, choices: choices }; }
  S.sp1_pir_escape = escPage("sp1_pir_escape", [
      P("You and the crowd of pirates stop in your tracks just outside the tavern as you look out at the sea. The navy is already here.",
        "Approaching from the northeast are several large sets of white sails under a sheet of dark clouds. There look to be around a dozen ships in all, and they’re heading toward you, small in the distance for now, but soon to be pouring cannonfire into the harbor and any ships attempting to leave it."),
    ], [{ id: "on", label: "Continue", result: { text: "", effects: [], exit: "sp1_pir_escape_2" } }]);
  S.sp1_pir_escape_2 = escPage("sp1_pir_escape_2", [
      P("Panic immediately sets in as the pirates run to their ships, desperate to leave before the enemy arrives. The chaotic mass of pirates careens down the beach, stumbling over and crashing into each other like a herd of trapped buffalo.",
        "In the commotion, you turn and see that Twopenny has run out onto the beach next to you. He’s seeing what everyone else is seeing, but if he’s afraid, he doesn’t show it. Instead, his face is fixed in steely determination as he stares at the ships on the horizon and a light rain begins to fall."),
      "\n\n",
      W(fl("sided_with_twopenny"), P("“Thanks for your help in there,” he says gently. His anger appears to have evaporated, replaced by an eerie calm.",
        "He scans the panicked herd of pirates scattering across the beach. “Look at them. They may appear pathetic now, but you should have seen them when Jack was around.” A note of sadness enters his voice. “When they had a purpose, they were fearsome. Now, they’re hopeless.”")),
      W(nf("sided_with_twopenny"), "“Too late to run now,” he says through gritted teeth, before turning to look at you. “You should join those gutless cowards running down the beach. You’d fit right in.”"),
    ], [{ id: "on", label: "Continue", result: { text: "", effects: [], exit: "sp1_pir_escape_3" } }]);
  S.sp1_pir_escape_3 = escPage("sp1_pir_escape_3", [
      P("“They’re not going to make it far,” he says coldly. “By the time they make it out of the shoals, the fastest of those warships will be pouring fire on them. Then the heavy ships will arrive and rip apart any of our boys who haven’t made it out. They don’t stand a chance.”",
        "“Unless I lead the fleet away.”"),
    ], [
      info("why", "Why would they go after you?", "He starts to speak, then stops himself. “They have orders to take me alive. I’m sure of it,” he says carefully."),
      info("help", "None of them listened to you. Why would you help them?", "“It’s something Jack said to me once. ‘Take care of them when I’m gone,’ he told me. He loved those boys, and they’re in my care now. So I’m going to do everything I can to keep ‘em alive, even if they don’t deserve it.”"),
      info("alone", "You’re going to take on that fleet by yourself?", "“There are still a few men who’d listen to me. Not enough to make a difference back there in the tavern, but enough to crew my sloop.”"),
      info("crazy", "Are you crazy?", "He shrugs. “Maybe. But I’d rather die helping my men than running like a coward.”"),
      { id: "letme", label: "Let me help you.",
        result: { text: "A smile creeps across his face, then he nods. “Let’s make a name for ourselves, then.”",
          effects: [{ flag: "ocr_rearguard_agreed" }, { flag: "freddy_aboard", when: FREDDY }, { hook: "sp1_wm_fail", when: { all: [FREDDY, fn("sp1_bountyHeld")] } }], exit: "sp1_pir_ra_beach" } },
      { id: "goodluck", label: "Good luck with that, then.",
        result: { text: "He nods solemnly as you run back down the beach to rejoin your crew.", exit: "sp1_pir_or_ship" } },
    ]);

  var RUN_SOUTH = P("A strong northerly wind immediately catches in your sails and drives you south. Unfortunately, the navy is using that same wind to close in.",
    "As you and the other pirates sail in the opposite direction, you see a single, small sloop sailing directly past the fleet. The two-coin flag atop its mast indicates that it’s Arthur Twopenny’s ship, heading into the teeth of the Scottish navy. You see several of the largest ships turn away from you to chase him.",
    "As Twopenny’s ship fades from view in the thickening rain and the rest of the pirates scatter, you look behind you to find two royal sloops bearing down.");

  // 1A: the Rearguard, on three pages (the author's page breaks: Playtest Pins 0.14, 1-43, 1-45).
  function onward(to) { return [{ id: "on", label: "Continue", result: { text: "", effects: [], exit: to } }]; }
  function raPage(id, where, setup, choices) {
    return { id: id, kind: "choice", title: "Rearguard Action", where: where, ap: 0, repeat: "once", cast: ["twopenny"], setpiece: true, setup: setup, choices: choices };
  }
  S.sp1_pir_ra_beach = {
    id: "sp1_pir_ra_beach", kind: "choice", title: "Rearguard Action", where: "Ocracoke, the beach", ap: 0, repeat: "once", cast: ["twopenny"], setpiece: true,
    setup: [
      W(FREDDY, [
        "As you and Twopenny head down the beach, you see crews frantically jumping into their skiffs and rowing out to the assorted sloops anchored just offshore. In the midst of the chaos, however, a scarred, heavily-tattooed pirate with a clean bald head and golden hoop earrings is smoking a fat cigar, seemingly unbothered by the scene unfolding around him. Twopenny seems to recognize him.\n\n",
        "“Ah! Freddy Fearless,” Twopenny addresses him. “Just the man I was hoping to see. Freddy, this is Captain {captain.last}.” ",
        // The captain he marooned (Fill-In Sheet 5, 6D), one who let him go, or a stranger.
        W(fl("freddy_marooned"), "Freddy smiles a gold-toothed grin as you approach. “Thought we’d seen the last of you,” he says. “Let bygones be bygones, I say.”"),
        W({ all: [nf("freddy_marooned"), { not: fn("sp1_freddyMet") }] }, "Freddy grunts a greeting."), W({ all: [nf("freddy_marooned"), fn("sp1_freddyMet")] }, "“We’ve met,” Freddy grunts."), "\n\n",
        P("“Where’s your crew?” Twopenny asks.",
          "“They ran,” Freddy says matter-of-factly. “Took the boat with ’em.”",
          "Twopenny scrunches his face. “Well, Captain {captain.last} and I are preparing to mount a heroic rearguard action, if you’d like to join us.”",
          "“Aye,” Freddy says quickly. “I’d relish the chance.”"), "\n\n"]),
      "“I’ll rally as many men as I can and head out to my sloop,” Twopenny says. “Captain {captain.last}, ", W(FREDDY, "take Freddy, "), "join your crew and follow me out of the shallows. Then we’ll lead that fleet away into open water.”\n\n",
      "He gives you one last word of advice. “Don’t get too close to the warships, and don’t get tangled up. We just need to buy time.”",
    ],
    choices: onward("sp1_pir_ra_ship"),
  };
  S.sp1_pir_ra_ship = raPage("sp1_pir_ra_ship", "Ocracoke, the harbor", [
      "You reach your ship as a light rain starts to fall, the sky above seeming to blacken by the minute. ",
      W(BROTHER, "[Brother] is already on deck when you climb aboard, helping the hands haul in the anchor. "),
      "The first pirate sloops begin to escape the shallows through narrow channels as the fleet of warships continues to bear down.\n\n",
      P("The increasingly choppy waves make it difficult to see where the sandbars end and the channels begin. As one unfortunate sloop runs aground, you realize that the experienced captains who know these waters are at a distinct advantage.",
        "You spy Twopenny barking orders aboard his sloop, which is beginning to move. His distinct flag—two coins, one red and one white, on a black field—flutters with purpose in the strengthening wind.",
        "Twopenny quickly cuts a path through the shallows, separate from the main channel into the harbor where the other pirates are beginning to bunch up, and you follow him out easily. Other ships seem to notice and try to turn around to follow you, which just makes the pileup worse. By the time you and Twopenny emerge into open water, only about half the pirates’ ships have managed to escape the shallows."),
    ], onward("sp1_pir_ra_sea"));
  S.sp1_pir_ra_sea = raPage("sp1_pir_ra_sea", "Off Ocracoke", [
      P("You hear the first, faint booms of cannonfire as the warships at the front of the naval column open fire at distance. The cannonballs splash harmlessly into the water ahead of you. Range-finding shots, for now.",
        "The unfortunate ships still stuck behind you seem like they’ll take a while yet to work their way out of the shallows. On your right, the lucky pirates that escaped first are making a beeline south with the help of a strong northerly wind. But the fleet ahead of you is making use of that same wind to rapidly close in, led by a handful of sloops, with two larger frigates behind them. Lurking at the tail-end of the column is a huge ship of the line, its outline a pale grey against the black clouds overhead.",
        "Twopenny’s sloop charges east at an angle to the approaching fleet, hoping to turn the column away from the ships stuck in the shallows to follow him into the open sea."),
    ], [
      { id: "follow", label: "Follow Twopenny and order your men to prepare for battle.", approval: ["Glory", "Risk"],
        result: { text: "", effects: [{ minigame: { sea: "1A" } }], exit: "hub" } },
      { id: "flee", label: "Never mind, I’m out of here. Flee south with the other pirates.", approval: ["Caution"],
        result: { text: RUN_SOUTH, effects: [T(-1), { flag: "sp1_left_twopenny" }, { minigame: { sea: "1B", shoals: "clean" } }], exit: "hub" } },
    ]);

  // 1B: Outrunning the Fleet, through the shoals.
  S.sp1_pir_or_ship = {
    id: "sp1_pir_or_ship", kind: "check", title: "Outrunning the Fleet", where: "Ocracoke, the harbor", ap: 0, repeat: "once", setpiece: true,
    setup: P("You reach your ship as a light rain starts to fall, the sky above seeming to blacken by the minute. The first pirate sloops begin to escape the shallows through narrow channels as the fleet of warships continues to bear down.",
      "The increasingly choppy waves make it difficult to see where the sandbars end and the channels begin. As one unfortunate sloop runs aground, you realize that the experienced captains who know these waters are at a distinct advantage."),
    choices: [
      { id: "sailor", label: "Read the channel by the water’s color.", hiddenUnless: { profession: "Sailor" },
        result: { text: P("Your years at sea pay off. You determine where the water is darkest and thread your way through it cleanly.", RUN_SOUTH), effects: [{ minigame: { sea: "1B", shoals: "clean" } }], exit: "hub" } },
      { id: "shoals", label: "Find a way through the shoals.", check: { type: "Small Boat Handling", dr: 2 },
        outcomes: {
          clean: { text: P("You find a channel separate from where the other pirates are beginning to pile up and squirt out onto the open ocean.", RUN_SOUTH), effects: [{ minigame: { sea: "1B", shoals: "clean" } }], exit: "hub" },
          partial: { text: P("The [Ship Name] jolts as you skid over a sandbar, but you manage to make it out onto the open sea.", RUN_SOUTH), effects: [{ minigame: { sea: "1B", shoals: "partial" } }], exit: "hub" },
          setback: { text: P("You get stuck in a narrow channel as the pirate ships pile up around you. You attempt to maneuver for what seems like ages, until the navy’s cannonfire begins pouring in. Finally, a large wave carries you and the other pirates over the sandbar onto the open sea.", RUN_SOUTH), effects: [{ minigame: { sea: "1B", shoals: "setback" } }], exit: "hub" },
        } },
    ],
  };

  // ==== The shared storm (sp1_storm, Part 1 §2) ==========================================
  var LEFT_1A = fl("ocr_rearguard_fled"), LEFT_1B = fl("sp1_left_twopenny");
  S.sp1_pir_storm = {
    id: "sp1_pir_storm", kind: "check", title: "The Storm", where: "At sea, off Ocracoke", ap: 0, repeat: "once", setpiece: true, conditions: ["Storm"],
    setup: [
      W(fl("rearguard"), "A torrential rain pours down as you and Twopenny crash over the heaving waves, away from the fleet of warships that’s rapidly disappearing behind you. You’ve lost sight of the rest of the pirates, but you can only hope they made it out.\n\n"),
      W(LEFT_1A, "You leave Twopenny behind to fight the warships alone. You’ve done what you can. He’s on his own now.\n\n"),
      W({ all: [LEFT_1B, { not: LEFT_1A }] }, "You leave Twopenny behind to face the warships on his own. You’ve done enough.\n\n"),
      "With the battle behind you, the storm is now your enemy.",
    ],
    choices: [stormChoice()],
  };
  // "She's breaking up" (§44.7, VE-W02's step): a second roll, three approaches.
  function breakingUp(id, label, type, small) {
    var survived = { text: STORM_PARA1.concat([W({ all: [fn("sp1_shortHanded"), { not: fl("rearguard") }] }, "\n\n" + STRANDED)]),
      effects: [{ hook: "sp1_hull", lo: 0.15, hi: 0.25 }, { hook: "sp1_hands", min: 2, max: 5 }], exit: AFTER_STORM };
    return { id: id, label: label, check: { type: type, dr: 3, smallShipDr: small ? 1 : 0, bonusWhen: [{ when: fl("freddy_aboard"), label: "Freddy Fearless", value: 1 }] },
      outcomes: { clean: survived, partial: survived, setback: { text: "", exit: [{ when: fn("sp1_hasFleet"), to: "sp1_pir_founder_fleet" }, "sp1_pir_founder"] } } };
  }
  S.sp1_pir_storm_breaking = {
    id: "sp1_pir_storm_breaking", kind: "check", title: "She’s Breaking Up", where: "At sea, off Ocracoke", ap: 0, repeat: "once", setpiece: true, conditions: ["Storm"],
    setup: "", // VE-W02's step text, filled in below from content/voyage_events.js
    choices: [
      breakingUp("hold", "Hold her together.", "Ride Out Storm", true),
      breakingUp("shore", "Shore her up from below.", "Repair & Refit", false),
      breakingUp("pumps", "Keep the men at the pumps.", "Leadership", false),
    ],
  };
  // She founders. With a fleet: the survivors cross over, and the path's
  // last line follows (Fill-In Sheet Part 4).
  S.sp1_pir_founder_fleet = {
    id: "sp1_pir_founder_fleet", kind: "choice", title: "She Founders", where: "At sea, off Ocracoke", ap: 0, repeat: "once", setpiece: true,
    setup: "After a long battle against the elements, the [Ship Name] begins to sink. Your men quickly scramble across to the [New Flagship] as you watch her go down.",
    choices: [{ id: "on", label: "Continue", result: { text: "", effects: [{ hook: "sp1_founder" }], exit: AFTER_STORM } }],
  };
  S.sp1_pir_founder = {
    id: "sp1_pir_founder", kind: "choice", title: "She Founders", where: "At sea, off Ocracoke", ap: 0, repeat: "once", setpiece: true,
    setup: P("The storm tosses the [Ship Name] violently for two days and suffers immense damage as colossal waves smash over the deck and the roaring wind buffets you and your men. You and your crew struggle desperately to bail water out of the hold and keep her head-on against the waves, while every hour it seems the call of “man overboard!” rings out. Little by little, she begins to sink deeper into the water, until finally, a gigantic wave as high as her mast collides with her hull, ripping apart her mainmast, and tosses the [Ship Name] sideways.",
      "You’re thrown from the deck, along with the rest of your crew, and plunge into the murky depths. As you’re tossed in all directions by the waves, you manage to grab onto a large wooden plank from the shattered deck, and hold on for dear life, taking every opportunity to get your head above water and take a deep breath.",
      "For what seems like days, you’re at the mercy of the storm. All you can do is hold onto your plank and try to remain afloat.",
      "Finally, the storm clears, the winds die down, and the sea calms. You are alive, but alone. Climbing aboard your shattered plank, you float aimlessly across the blue-green sea for another full day, throat caking with thirst and skin beginning to blister and crack under the bright sun.",
      "At last, you spot a pair of sails on the horizon. You wave your arms frantically as they come closer, and the ship seems to spot you. She’s a Frisian-flagged merchantman, and her crew haul you aboard and provide you with desperately needed food and water. They’re headed to Nassau and resolve to drop you there upon arrival."),
    choices: [{ id: "ashore", label: "Continue",
      // Nassau isn't live: the stand-in sets him ashore at Ocracoke (Post-Setpiece §1.5), with a placeholder last line.
      result: { text: [W({ not: fn("sp1_admHeld") }, "The merchantman deposits you and any other men they managed to fish out on the other side of Ocracoke Island. It’s a long, quiet walk back to the beach."),
        // Post-Setpiece 2.7: the stand-in landing under the Admiralty.
        W(fn("sp1_admHeld"), "The locals who fished you out of the water set you ashore. The marines occupying the island don't pay you much mind. You'll need to find a boat.")], effects: [{ hook: "sp1_founder" }], exit: "hub" } }],
  };

  // The Rearguard's end: Twopenny's reunion, the Ruby, the goodbyes.
  var RA_GOODBYE = [
    W(fl("freddy_aboard"), P("At that moment, Freddy Fearless walks up. “I don’t mean to interrupt this sickening performance, but I’ve got a score to settle with my old crew. Twopenny, can I hitch a ride with you?”",
      "Twopenny shrugs. “Don’t see why not. I feel sorry for those cowards.”") + "\n\n"),
    W(BROTHER, "“A life at sea isn’t for me, {captain.first},” says [Brother]. “Twopenny says he can find work for me in Nassau. Find me there. Hopefully I’ll be back on my feet in no time.” He climbs down into Twopenny’s boat.\n\n"),
    "You say your goodbyes to Arthur Twopenny and go your separate ways, for now.",
  ];
  S.sp1_pir_ra_end = {
    id: "sp1_pir_ra_end", kind: "choice", title: "Rearguard Action", where: "At sea, off the Hatteras Banks", ap: 0, repeat: "once", cast: ["twopenny"], setpiece: true,
    setup: [
      P("When the storm finally clears and the water calms, the [Ship Name] is intact, and you’ve survived. Off in the distance, you spot Twopenny’s two-coin flag still flying strong atop his sloop. You let out the sail and close the distance.",
        "His crew is as battered as yours, but they’ve survived. Twopenny is all smiles as he rows over to the [Ship Name] in his ship’s boat.") + "\n\n",
      // Playtest Pins 0.15, 2-28 (approved): his crew make up the hands, before anything about being short of them.
      W(fn("sp1_anyShort"), "He looks along your deck, counting what’s left of your crew, and for a moment the smile slips. “You can’t sail her with that.” He whistles, and a boatload of his own men climb aboard.\n\n"),
      P("“We made it! Of course we did!” He slaps you hard on the shoulder. “I couldn’t have done it without you. Well, I could have. But I’m glad I didn’t!”",
        "“I’ll never forget this, Captain {captain.last}. I’ll pay you back in full one day, but for now, I’d like you to have this.”",
        "He hands you a magnificent jeweled necklace, glittering with diamonds, with a large ruby inlaid in its center.", RUBY_GIVE) + "\n\n",
    ].concat(RUBY_STAMMER),
    choices: thanks([{ item: "The New Orleans Ruby" }, { hook: "sp1_topup" }, { flag: "freddy_with_twopenny", when: fl("freddy_aboard") }, TO_BANKS], RA_GOODBYE, "hub"),
  };
  // Outrunning the fleet (or leaving Twopenny early): the run's end.
  S.sp1_pir_or_end = {
    id: "sp1_pir_or_end", kind: "choice", title: "Outrunning the Fleet", where: "At sea, off the Hatteras Banks", ap: 0, repeat: "once", setpiece: true,
    setup: [
      "When the storm finally clears and the water calms, the [Ship Name] is intact, and you’ve survived.",
      W(fl("freddy_aboard"), "\n\nFreddy Fearless approaches you, seething with anger. “I’ve known very few captains who were as weak as you. Let me off at the next port and hope that you never see me again.” He storms off."),
      W(BROTHER, "\n\n“A life at sea isn’t for me, {captain.first},” says [Brother] at the rail. “Twopenny says he can find work for me in Nassau. Find me there. Hopefully I’ll be back on my feet in no time.”"),
    ],
    choices: [{ id: "on", label: "Continue", result: { text: "",
      effects: [{ flag: "freddy_left_angry", when: fl("freddy_aboard") }, { flag: "brother_to_nassau", when: BROTHER },
        { hook: "sp1_stranded", when: fn("sp1_shortHanded") }, { hook: "sp1_to", node: "hatteras", when: { not: fn("sp1_shortHanded") } }], exit: "hub" } }],
  };

  // ==== P4: Variant 2, the Landing Beaches ================================================
  var AGREED = "With you and Twopenny in agreement, the other captains sign on to the plan. You all decide to move your ships to the opposite side of the island, to allow for escape should the island be overrun.";
  S.sp1_pir_council = {
    id: "sp1_pir_council", kind: "choice", title: "The Landing Beaches", where: "Ocracoke, the Tavern", ap: 0, repeat: "once", cast: ["twopenny"], setpiece: true,
    auto: { type: "Read Weather", dr: 3, flag: "sp1_rw" },
    setup: [
      "You’ve managed to get enough of the pirates to stay to mount a defense. ",
      W(fl("ocr_crews_4"), "Four"), W(nf("ocr_crews_4"), "Three"), " crews in total, including ",
      W({ not: FREDDY }, "yours and Twopenny’s."), W(FREDDY, "yours, Twopenny’s, and a particularly experienced crew led by a bald, tattooed pirate with a scarred face called Freddy Fearless."),
      "\n\nThe captains and quartermasters of each crew gather later in the day in the tavern to discuss how best to repel the impending attack.",
      W(PLAN, " You inform the assembled pirates that the navy is sending a squadron led by the ship of the line Resolute and carrying two hundred marines, meaning that you’ll be outnumbered approximately two to one. You add that they’re expecting the defenders to run away at the first sight of the flagship and that their commander doesn’t seem prepared for a tough fight."),
      "\n\nTwopenny gives a short, animated speech about the importance of unity in the face of danger. He then lays out multiple plans for the defense of the island and asks for your opinion.\n\n",
      W(fl("sp1_rw_clean"), "You’ve seen the clouds darkening outside and sense that there’s a bad storm coming. They won’t be able to remain near the shallows for long without risking disaster."),
      W(fl("sp1_rw_partial"), "You expect the weather to be poor, possibly affecting the accuracy of their gunners."),
      W(fl("sp1_rw_setback"), "You reckon the clouds will blow over by morning. On a clear day, the fleet will be able to pour cannonfire on the beach."),
    ],
    choices: [
      { id: "soldier", label: "Dig the firing line in a reverse “V” shape to funnel the marines into the middle.", hiddenUnless: { all: [{ profession: "Soldier" }, nf("sp1_soldier")] }, info: true,
        result: { text: "Twopenny nods. “Glad we’ve got a real soldier with us.”", effects: [{ flag: "sp1_soldier" }], exit: "sp1_pir_council" } },
      { id: "hold", label: "The enemy will be exposed as they navigate their boats through the shoals. We should contest the landings and fight for the beach, even under fire from their fleet.",
        result: { text: AGREED, effects: [{ flag: "sp1_plan_hold" }], exit: "sp1_pir_prep" } },
      { id: "ambush", label: "We know this island better than they do. We should let the marines land on the beach, then ambush them in the woods, where their fleet can’t help them.",
        result: { text: AGREED, effects: [{ flag: "sp1_plan_ambush" }], exit: "sp1_pir_woods" } },
      { id: "storm", label: "A storm is coming, making the shallows dangerous for large ships. We just need to hold the beach long enough for them to retreat or be shipwrecked.", hiddenUnless: fl("sp1_rw_clean"),
        result: { text: AGREED, effects: [{ flag: "sp1_plan_storm" }], exit: "sp1_pir_prep" } },
      { id: "feigned", label: "The enemy is expecting us to run. We should pretend to retreat, then ambush them in the woods.", hiddenUnless: PLAN,
        result: { text: AGREED, effects: [{ flag: "sp1_plan_feigned" }], exit: "sp1_pir_prep" } },
    ],
  };
  var FEIGNED = fl("sp1_plan_feigned"), HOLDING = { not: FEIGNED };
  // 2A: Ocracoke Beach (holding the beach, the storm plan, or feigning retreat).
  S.sp1_pir_prep = {
    id: "sp1_pir_prep", kind: "choice", title: "Ocracoke Beach", where: "Ocracoke, the beach", ap: 0, repeat: "once", cast: ["twopenny"], setpiece: true,
    setup: [
      W(HOLDING, "You and the other pirates spend the remainder of the day preparing the beach."),
      W(FEIGNED, "You and the other pirates spend the remainder of the day preparing your defensive positions in the woods. Twopenny’s men dig a series of spike-bottomed pits along the deer track that cuts across the island, hiding them well with leaves and brush."),
      "\n\nWith a significant amount of effort, Twopenny and his crew manage to offload two heavy guns from their sloop and move them ",
      W(HOLDING, "back into the treeline."), W(FEIGNED, "back into the woods."),
      " The other captains distribute muskets to their crews, along with all the powder and ammunition they can find. Most of the men fill sandbags and stack them in firing lines.",
      W(FREDDY, " Freddy Fearless and his crew sharpen their swords and axes, along with breaking open a cask of rum."),
    ],
    choices: [
      { id: "close", label: "Prepare your men for hand-to-hand combat.", result: { text: "Your men sharpen their weapons and practice sparring with one another in preparation for a bloody close-quarters battle.", effects: [{ flag: "sp1_prep_close" }], exit: "sp1_pir_position" } },
      { id: "muskets", label: "Make sure your men are equipped with muskets, and know how to use them.", result: { text: "Your men ensure that their muskets are working and sighted, and practice reloading all afternoon.", effects: [{ flag: "sp1_prep_muskets" }], exit: "sp1_pir_position" } },
      { id: "guns", label: "Bring as many of your guns as possible onto the beach.", result: { text: "With great effort, your men haul two guns onto the beach to join Twopenny’s in the tree line.", effects: [{ flag: "sp1_prep_guns" }], exit: "sp1_pir_position" } },
    ],
  };
  S.sp1_pir_position = {
    id: "sp1_pir_position", kind: "choice", title: "Ocracoke Beach", where: "Ocracoke, the beach", ap: 0, repeat: "once", cast: ["twopenny"], setpiece: true,
    setup: [
      P("You and the other pirates catch what little sleep you can overnight as a light rain begins to fall on the island.",
        "You awake to the call: Sails!",
        "Approaching from the northeast are several large sets of white sails under a sheet of dark clouds. There look to be around a dozen ships in all, and they’re heading directly for the beach. Around you, the pirates assemble behind their firing lines as the gunners load up the cannons at the edge of the treeline."),
      W(BROTHER, " [Brother] grabs a musket from the pile and settles in next to you, compulsively checking his powder horn and flint over and over again."),
      W(FREDDY, " Freddy Fearless’ crew lies in wait on the far right flank of the beach, their faces painted with dark mud."),
    ],
    choices: [
      { id: "musket", label: "Grab a musket and get into position behind the sandbags.", result: { text: "", effects: [{ flag: "sp1_pos_musket" }], exit: "sp1_pir_barrage0" } },
      { id: "guns", label: "Join the gunners behind the cannons.", hiddenUnless: HOLDING, result: { text: "", effects: [{ flag: "sp1_pos_guns" }], exit: "sp1_pir_barrage0" } },
      { id: "freddy", label: "Hide with Freddy’s crew.", hiddenUnless: FREDDY, result: { text: "", effects: [{ flag: "sp1_pos_freddy" }], exit: "sp1_pir_barrage0" } },
    ],
  };
  var POS_M = fl("sp1_pos_musket"), POS_G = fl("sp1_pos_guns"), POS_F = fl("sp1_pos_freddy");
  var SECOND_BARRAGE = [
    "You watch as the larger frigates and that tremendous ship of the line begin lowering boats into the water, and filling those boats with gold-coated marines.\n\n",
    "Once filled to the brim, the boats begin rowing in formation through the shoals toward the beach as the fleet’s guns open up once more, sailing over the top of the marines and screaming again into your positions along the beach.\n\n",
    W(POS_M, "More men die around you as you wait the agonizingly long time it takes for the marines to get close enough to fire upon. You peek above your sandbags and see that the marines are now clear of the shoals and rowing into the harbor. The packed boats are now ripe for your return fire."),
    W(POS_G, "The navy’s gunners appear to spot your now-exposed cannons and concentrate fire on your position. As the marine-filled boats wind their way through the wrecks littering the shallows, the hail of fire doesn’t let up. However, not even one of the navy’s shots hits the cannons, you, Twopenny, or any of your gunners, with most sailing high into the woods behind you. The barrage lets up slightly as the small boats filled with marines clear the shoals and row into the harbor."),
    W(POS_F, "Again, you watch as the fire pours onto the beach, particularly toward the now-exposed cannons. However, the navy doesn’t manage to hit much more than it did the first time, with most shots sailing high into the woods or burying themselves in the sand. The naval guns finally fall silent to avoid friendly fire as the small boats filled with marines clear the shoals and row into the harbor."),
    "\n\n“Fire!”\n\nTwopenny gives the order, and your firing line opens up with a crackling volley.",
  ];
  // Page break after "...a sickening crunch of wood and metal." (Playtest Pins 0.12, 2-38).
  S.sp1_pir_barrage0 = {
    id: "sp1_pir_barrage0", kind: "choice", title: "Ocracoke Beach", where: "Ocracoke, the beach", ap: 0, repeat: "once", cast: ["twopenny"], setpiece: true,
    setup: [
      P("The warships line up in a long column as they begin their approach to the beach. The first in the column, a frigate, turns and opens fire. The first shots are low, dropping harmlessly into the shallow water. The next volley sails high and crashes into the woods.",
        "But as the following ships form up and pour more fire upon the beach, the smattering of inaccurate shots turns into a torrential downpour of iron. The final ship in the column is a huge, three-masted ship of the line, and when it adds its thirty-gun broadside to the chorus, the beach itself appears to explode in high plumes of sand and splintered wood.",
        "For several minutes, the beach churns and erupts as the shacks along the shore are obliterated by the oppressive fire. Several of your defenders are blown to bits, one after another, as the hail of cannonfire marches ceaselessly up and down the line. The warehouse along the docks falls into the harbor with a sickening crunch of wood and metal.") + "\n\n",
    ],
    choices: [{ id: "on", label: "Continue.", result: { text: "", exit: "sp1_pir_barrage" } }],
  };
  S.sp1_pir_barrage = {
    id: "sp1_pir_barrage", kind: "choice", title: "Ocracoke Beach", where: "Ocracoke, the beach", ap: 0, repeat: "once", cast: ["twopenny"], setpiece: true,
    setup: [
      W(POS_M, "You and the other pirates lie helplessly behind the sandbags, praying that one of the cannonballs annihilating the beach doesn’t find you. Several balls smash through the bags above you, spraying sand everywhere but not otherwise causing any harm."),
      W(POS_G, "You and Twopenny wait with the hidden cannons on the left side of the beach as cannonfire rakes the treeline. You dive onto your bellies when cannonballs begin smashing into the nearby trees, sending them thundering down all around you. Fortunately, none of the trees fall on you."),
      W(POS_F, "You and Freddy’s crew hide in the woods to the far side of the beach as the navy focuses its fire on the firing lines in the center. You watch as the town is torn to shreds. Next to you, a buccaneer with a serrated axe and a crazed look begins twitching uncomfortably. You do your best to avoid eye contact."),
      "\n\nFinally, the cannons grow silent, and the devastated town sits still. The treeline has been pushed back several feet, as the trees along its edge have been torn down. Nothing remains of the shacks that once littered the beach, save sad piles of rubble. The wailing of dying men carries through the air as their comrades attempt to pull them back into the woods and tend their wounds.\n\n",
      "However, most of the defenders appear to be unharmed, if ", W(FEIGNED, "shaken."), W(HOLDING, "shaken, and your two cannons remain intact, though now exposed due to the felling of the trees."),
      " Scattered, heavy raindrops begin to fall, as if to wash the beach of its carnage.",
      W(FEIGNED, "\n\n“Fall back!” Twopenny yells, and, without being asked twice, the pirates take off running back into the woods. As you look over your shoulder, you see the larger frigates and that tremendous ship of the line begin lowering boats into the water, and filling those boats with gold-coated marines."),
    ],
    choices: [
      // Between the barrages (B4): Caution / Honor / Glory. Each opens on its own line:
      // Playtest Pins 0.12, 2-41; Fill-In Sheet Part 5, slots 3A-3C.
      { id: "dry", label: [W(POS_G, "Ensure your cannon is dry."), W({ not: POS_G }, "Ensure your musket is dry.")], hiddenUnless: HOLDING, approval: ["Caution"],
        result: { text: [[W(POS_G, "You pull a tarp over the powder. Whatever the rain does, your gun will fire."), W({ not: POS_G }, "You wipe down your flint and pan and tuck your powder horn under your coat. Whatever the rain does, your musket will fire.")], "\n\n", SECOND_BARRAGE], effects: [{ minigame: { land: true, b4: 0 } }], exit: "hub" } },
      { id: "repair", label: "Repair your defenses.", hiddenUnless: HOLDING, approval: ["Honor"],
        result: { text: ["You and the men drag the burst sandbags back into line and pack fresh sand into the gaps.", "\n\n", SECOND_BARRAGE], effects: [{ minigame: { land: true, b4: 1 } }], exit: "hub" } },
      { id: "rally", label: "Rally the men.", hiddenUnless: HOLDING, approval: ["Glory"],
        result: { text: ["You walk the line, clapping shoulders and calling out names. The men grip their weapons a little tighter.", "\n\n", SECOND_BARRAGE], effects: [{ minigame: { land: true, b4: 2 } }], exit: "hub" } },
      // The feigned retreat picks up in Variant 2B.
      { id: "fallback", label: "Continue.", hiddenUnless: FEIGNED, result: { text: "", exit: "sp1_pir_woods_wait" } },
    ],
  };

  // 2B: Ambush.
  S.sp1_pir_woods = {
    id: "sp1_pir_woods", kind: "choice", title: "Ambush", where: "Ocracoke, the woods", ap: 0, repeat: "once", cast: ["twopenny"], setpiece: true,
    setup: "You and the other pirates spend the remainder of the day setting a variety of devious traps in the forest behind the beach, including hidden pits filled with sharp wooden stakes, tripwire-triggered falling logs, and camouflaged firing lines on either side of the deer track running through the woods.",
    choices: [
      { id: "thief", label: "Rig the traps yourself.", hiddenUnless: { all: [{ profession: "Thief" }, nf("sp1_thief")] }, info: true,
        result: { text: "You’ve got some expertise in laying traps, and you bring that knowledge to bear in crafting devious devices for use against the invading marines.", effects: [{ flag: "sp1_thief" }], exit: "sp1_pir_woods" } },
      { id: "on", label: "Continue", result: { text: "", exit: "sp1_pir_woods_wait" } },
    ],
  };
  // Split into four screens and the call cut (build 0.12 playtest pins 1-18
  // to 1-20, 1-23): the ambush itself happens on the board, so the last
  // screen ends as the column walks into the woods and the muster opens.
  var WOODS_GO = { minigame: { land: true } };
  var COLUMN = "You hear the cracking of brush as the first of the gold-coated marines appears down the track. They’re marching carefully in a single-file column, eyes darting nervously in all directions. They must be wondering where you are.";
  S.sp1_pir_woods_wait = {
    id: "sp1_pir_woods_wait", kind: "choice", title: "Ambush", where: "Ocracoke, the woods", ap: 0, repeat: "once", cast: ["twopenny"], setpiece: true,
    setup: [
      W(HOLDING, P("You and the other pirates catch what little sleep you can overnight as a light rain begins to fall on the island.",
        "“Sails!”",
        "You awake to the call, and you and the pirates quickly evacuate the town and melt back into the woods to wait for the arrival of the marines.")),
      W(FEIGNED, P("You and the other defenders take up your agreed-upon positions in the woods to wait for the Scottish marines.",
        "You hear the cracking of brush as the first of the gold-coated marines appears down the track. They’re marching slowly in a single-file column, bunched closely together, at relative ease, thinking you’ve fled.")),
    ],
    choices: [
      { id: "on", label: "Continue", hiddenUnless: HOLDING, result: { text: "", exit: "sp1_pir_woods_wait2" } },
      { id: "fire", label: "Continue", hiddenUnless: FEIGNED, result: { text: "", effects: [WOODS_GO], exit: "hub" } },
    ],
  };
  S.sp1_pir_woods_wait2 = {
    id: "sp1_pir_woods_wait2", kind: "choice", title: "Ambush", where: "Ocracoke, the woods", ap: 0, repeat: "once", cast: ["twopenny"], setpiece: true,
    setup: "You wait in your hidden positions for the better part of the morning as your advance scouts bring back a steady drumbeat of news of the enemy fleet’s approach. Finally, the booming of an intense coordinated cannonade echoes across the island to signal the fleet’s arrival. You can only wonder what’s happening to the empty shacks on the beach as the fire continues unabated for several minutes.",
    choices: [{ id: "on", label: "Continue", result: { text: "", exit: "sp1_pir_woods_wait3" } }],
  };
  S.sp1_pir_woods_wait3 = {
    id: "sp1_pir_woods_wait3", kind: "choice", title: "Ambush", where: "Ocracoke, the woods", ap: 0, repeat: "once", cast: ["twopenny"], setpiece: true,
    setup: "When the cannonfire stops, your scouts bring back news that the marines are loading onto their boats and rowing into the harbor. The final preparations are made, the traps checked, the muskets loaded, and the men take up their hidden positions, clutching their weapons tightly in anticipation.",
    choices: [{ id: "on", label: "Continue", result: { text: "", exit: "sp1_pir_woods_column" } }],
  };
  S.sp1_pir_woods_column = {
    id: "sp1_pir_woods_column", kind: "choice", title: "Ambush", where: "Ocracoke, the woods", ap: 0, repeat: "once", cast: ["twopenny"], setpiece: true,
    setup: COLUMN,
    choices: [{ id: "fire", label: "Continue", result: { text: "", effects: [WOODS_GO], exit: "hub" } }],
  };

  // After the land battle (2A and 2B): the retreat, or the celebration.
  var WON = fn("sp1_won"), LOST = { not: fn("sp1_won") }, WOODS = fn("sp1_woods");
  var HARD = fn("sp1_band:Hard Win"), DISASTER = fn("sp1_band:Disaster");
  // Ocracoke's prosperity after the battle is PR 7's (Post-Setpiece §1.1 sets it to 10,
  // which supersedes the records' -15 / -25).
  var LOSS_FX = [{ hook: "sp1_settle", holder: "admiralty", why: "pirate_loss" }, { flag: "defended_ocracoke" }, { flag: "ocr_fell" }, { standing: { faction: "pirates", delta: 5 } }, { heat: { faction: "avalon", delta: 15 } },
    // Fighting for the pirates costs Avalon Standing, mirroring the pirate gain (Playtest Pins 0.12, 2-44).
    { standing: { faction: "avalon", delta: -5 } },
    { hook: "sp1_strike" }, TO_BANKS];
  var WIN_FX = [{ hook: "sp1_settle", holder: "pirate", why: "pirate_win" }, { tag: "Held the Bar", when: { not: HARD } }, { flag: "held_the_bar", when: { not: HARD } }, { flag: "defended_ocracoke" }, { flag: "ocr_pirate_victory" },
    { standing: { faction: "pirates", delta: 20 }, when: { not: HARD } }, { standing: { faction: "pirates", delta: 10 }, when: HARD },
    T(1, "Friendly"), { item: "The New Orleans Ruby" }, { flag: "twopenny_owes" }, { heat: { faction: "avalon", delta: 15 } },
    { standing: { faction: "avalon", delta: -20 }, when: { not: HARD } }, { standing: { faction: "avalon", delta: -10 }, when: HARD }, // 2-44
    { hook: "sp1_strike" }];
  var CELEBRATE = [W(WOODS, "With the battle concluded and the structures on the beach lying in ruins, you"), W({ not: WOODS }, "With the battle concluded, you"),
    " and the other pirates pitch tents back in the woods to wait out the storm. For all the damage the navy brought to Ocracoke, the rum mercifully survived, and despite a night of pouring rain and fierce winds whipping at your tents, you all manage to celebrate properly."];
  S.sp1_pir_land_end = {
    id: "sp1_pir_land_end", kind: "check", title: "The Landing Beaches", where: "Ocracoke", ap: 0, repeat: "once", cast: ["twopenny"], setpiece: true,
    setup: [
      // The retreat (shared; lead-ins as variants).
      W({ all: [LOST, DISASTER] }, "You don’t remember the panicked retreat. You wake up on the beach on the opposite side of the island, with [Quartermaster] pressing a wet rag against a gash on your forehead.\n\n"),
      W({ all: [LOST, { not: DISASTER }, { not: WOODS }] }, "Beaten, you and the remaining pirates fall back into the woods. The exhausted marines, however, don’t appear keen to pursue after such a hard-fought battle, allowing you to escape into the dense thickets beyond the beach.\n\n"),
      W({ all: [LOST, { not: DISASTER }, WOODS] }, "Beaten, you and the remaining pirates fall back through the woods. The exhausted marines, however, don’t appear keen to pursue after such a hard-fought battle, allowing you to escape into the dense thickets beyond the beach.\n\n"),
      // A Disaster wakes on the beach: its own lines (Playtest Pins 0.12, 2-43).
      W({ all: [LOST, DISASTER] }, ["You look up and find your ships sitting just offshore, right where you placed them for this eventuality. ",
        "As the remaining defenders begin to row out to their ships"]),
      W({ all: [LOST, { not: DISASTER }] }, ["You emerge on the opposite end of the island to find your ships sitting there, right where you placed them for this eventuality. ",
        W({ not: WOODS }, "As the men begin to row out to their ships"), W(WOODS, "As the men begin to row out to them")]),
      W(LOST, [ ", you notice Twopenny, bloodied and bruised, sitting on the beach with his head in his hands."]),
      // The victory (shared; lead-ins as variants).
      W({ all: [WON, { not: WOODS }] }, "A cheer goes up as the marines clamber onto their boats and row back out to the fleet through the rough waters. The pouring rain engulfs you, but none of the victorious defenders seem to care. Many exhausted pirates collapse on the beach among the dead and dying."),
      W({ all: [WON, { not: WOODS }, HARD] }, " The cheer is small and thin. Too many of the island’s defenders lie dead on the beach."),
      W({ all: [WON, WOODS] }, P("A cheer goes up as the battered marines flee, dragging their wounded back toward the beach.",
        "The rain is pouring through the dense canopy now, but none of the victorious defenders seem to care. Many exhausted pirates collapse along the path, among the dead and dying.")),
      W({ all: [WON, WOODS, HARD] }, " The cheer is small and thin. Too many of the island’s defenders lie dead in the woods."),
      W({ all: [WON, WOODS] }, "\n\nYou and a small band follow the marines back to the beach to find them rowing back to their ships across the rough waters of the harbor. The large warships beyond the shoals toss and turn violently as the storm picks up. They’ll need to depart soon, or risk being dashed against the shallows."),
      W(WON, ["\n\n", W({ not: WOODS }, "Twopenny finds you watching the marines row away, and throws an arm around your shoulder."), W(WOODS, "Twopenny finds you watching at the edge of the treeline, and throws an arm around your shoulder."), "\n\n",
        P("“We did it. The navy landed on our shores, and we drove them back. I can’t wait to tell this story to Jack when he returns.”",
          "He looks over at you with a childish grin under his ragged brown beard. “We couldn’t have done it without you, Captain {captain.last}. I won’t forget it.”",
          "He drops his arm from your shoulder and reaches it under his shirt.", NECKLACE[0],
          "He pulls out a magnificent jeweled necklace, glittering with diamonds, with a large ruby inlaid in its center, and hands it to you.", RUBY_GIVE), "\n\n"].concat(RUBY_STAMMER)),
    ],
    choices: thanks(WIN_FX, CELEBRATE, "hub").map(function (c) { c.hiddenUnless = WON; return c; }).concat([
      { id: "comfort", label: "Comfort Twopenny.", hiddenUnless: LOST,
        result: { text: P("You sit next to Twopenny on the beach for a long while and try to raise his spirits. He did the best he could, despite the difficult circumstances. He finally looks up at you and wipes his tear-filled eyes.",
          "“You’re right, after all. We’ve lost the battle, not the war. Jack will be back soon.” He looks out wistfully over the open sea. “Thank you for your help. I won’t forget it.”",
          "You give him a pat on the shoulder, and head out to your ship to rejoin your crew."), effects: LOSS_FX.concat([T(1)]), exit: "hub" } },
      { id: "inspire", label: "Inspire the men—it’s a temporary setback, not a total defeat.", hiddenUnless: LOST, check: { type: "Rally Crew", dr: 2 },
        outcomes: {
          clean: { text: "Your words seem to hearten the defeated pirates, and they hold their heads higher as they return to their ships.", effects: LOSS_FX.concat([{ flag: "ocr_defeat_rallied" }]), exit: "hub" },
          partial: { text: "A few of the exhausted pirates nod, but most ignore you as they row out to their ships.", effects: LOSS_FX.concat([{ flag: "ocr_defeat_rallied" }]), exit: "hub" },
          setback: { text: "If any of the pirates heard you, they don’t show it, instead rowing out solemnly to their ships.", effects: LOSS_FX, exit: "hub" },
        } },
      { id: "row", label: "Row out and board your ship.", hiddenUnless: LOST,
        result: { text: "You leave Ocracoke Island behind as you sail away, wondering what you could have done differently.", effects: LOSS_FX, exit: "hub" } },
    ]),
  };

  Object.keys(S).forEach(function (k) { PC.data.scenes[k] = S[k]; });

  // "She's breaking up": VE-W02's step text (§44 appendix).
  if (PC.data.voyageEvents && PC.data.voyageEvents.breakingUp) S.sp1_pir_storm_breaking.setup = PC.data.voyageEvents.breakingUp.setup;

  // The Tavern fires the setpiece (Part 1 §1): the speech in Hurricane 1754,
  // the reveal in Spring or Summer. They go ahead of the Tavern's own
  // first-entry scenes.
  PC.data.nodes = PC.data.nodes || {};
  if (PC.data.nodes.ocracoke) {
    var FE = (PC.data.nodes.ocracoke.firstEntry = PC.data.nodes.ocracoke.firstEntry || {});
    FE.tavern = ["sp1_pir_speech", "sp1_pir_reveal"].concat(FE.tavern || []);
  }

  PC.data.setpiece = { RUBY: "The New Orleans Ruby", stormChoice: stormChoice };
})();
