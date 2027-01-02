/* Pirate Chronicle — the Battle of Ocracoke, Key's side (§39.2; the Ocracoke
 * Setpiece Scene Records Part 2; Milestone 10, PR 6).
 *
 * The author's language is final (with the agreed fixes); the effects are
 * the records' placeholders. The storm's scenes are shared with the pirate
 * side (content/setpiece_ocracoke_pirate.js); the engine side is
 * js/setpiece.js.
 *
 *   N1 Departure        sp1_key_departure, _departure_2, _plan, _wharf
 *   N2 The Bombardment  sp1_key_bombard, sp1_key_fire
 *   N3 Turning the Tide sp1_key_tide_end, sp1_key_island, sp1_key_rum, sp1_key_night
 *   N4                  Watching On and Let's Bolt (results of N2, into the storm)
 *   the storm           sp1_key_storm, sp1_key_storm_end
 *   the second night    sp1_key_davey (only with Davey aboard)
 *   Reporting to Key    sp1_key_report…, sp1_key_report_lost…, sp1_key_snub
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});
  PC.data = PC.data || {};
  PC.data.scenes = PC.data.scenes || {};
  PC.data.npcs = PC.data.npcs || {};

  // Commodore Finch (Named; tall, older, blonde, beady-eyed, a crooked nose). He
  // starts Wary of privateers. First name unwritten.
  PC.data.npcs.finch = { first: "Commodore", last: "Finch", gender: "m", role: "Colonial Officer", startRung: "Wary", traits: ["Suspicious", "Proud"], node: "norfolk", label: "the Commodore" };

  function P() { return Array.prototype.slice.call(arguments).join("\n\n"); }
  function W(when, text) { return { when: when, text: text }; }
  var fl = function (n) { return { flag: n }; }, nf = function (n) { return { notFlag: n }; }, fn = function (n) { return { fn: n }; };
  var BROTHER = fl("brother_present");
  var R = function (npc, delta) { return { ladder: { npc: npc, delta: delta } }; };
  var REGARD = function (d) { return { hook: "key_regard", delta: d }; };
  var KW_CLEAN = fl("sp1_kw_clean"), KW_PARTIAL = fl("sp1_kw_partial"), KW_SEEN = { any: [KW_CLEAN, KW_PARTIAL] };
  var GUN_OK = { any: [fl("sp1_gun_clean"), fl("sp1_gun_partial")] };
  var WON = fn("sp1_won"), HARD = fn("sp1_band:Hard Win"), DISASTER = fn("sp1_band:Disaster");
  var TURNCOAT = fn("sp1_lbFlag:turncoat"), EXPOSED = fn("sp1_lbFlag:exposed");

  var S = {};
  var KEY_SCENE = function (id, title, where, o) {
    var s = { id: id, kind: "choice", title: title, where: where, ap: 0, repeat: "once", setpiece: true };
    Object.keys(o).forEach(function (k) { s[k] = o[k]; });
    return s;
  };

  // ==== N1: Departure ============================================================
  S.sp1_key_departure = KEY_SCENE("sp1_key_departure", "Departure", "Norfolk, the Admiralty House", {
    ap: 1, cast: ["key", "finch", "howe"],
    firesWhen: { fn: "sp1_keyReady" },
    setup: P("You return to the Admiralty House on a dim, overcast morning. The stately interior of the lounge is cast in a grey pall, feeling closer to a funeral parlor than the warm, sweet-scented refuge you remember. The spacious room sits silent, empty, and still, as a museum without guests.",
      "The door on the far side suddenly opens, and the flash of gold coats immediately changes the complexion of the room. A half-dozen Scottish naval officers, dressed in cleanly pressed uniforms, stride out, talking hurriedly and quietly among themselves.",
      "At the head of the group is Admiral Key. He’s more put-together than last you saw him, with an elegant white powdered wig and tricorne hat atop his head, but his brow is furrowed in concern. He seems to be ticking off a list to the man alongside him, a tall, thin officer you recognize as Commodore Finch. Behind them, you recognize only Lieutenant Howe among the other officers, each of whom is adorned with medals and finery.",
      "As they walk through the lounge, Admiral Key looks up and spots you by the door. His look of concern gives way to a bright smile as he stops the group of officers.",
      "“Ah, Captain {captain.last}! You’re just in time. You remember Commodore Finch, I presume?” The Commodore scrunches his crooked nose, clearly displeased by your arrival."),
    choices: [
      { id: "ready", label: "I do. Is the attack ready to proceed?", result: { text: "The Admiral nods briskly.", exit: "sp1_key_departure_2" } },
      { id: "mock", label: "How could I forget a face like that? Good to see you again, Commodore.",
        result: { text: "Admiral Key smirks slightly as the Commodore narrows his eyes at you. Behind them, Lieutenant Howe stifles a laugh.", effects: [R("finch", -1)], exit: "sp1_key_departure_2" } },
      { id: "forget", label: "I don’t recall.",
        result: { text: "The Commodore narrows his eyes at you, but Admiral Key doesn’t seem to make note of it.", effects: [R("finch", -1)], exit: "sp1_key_departure_2" } },
    ],
  });
  S.sp1_key_departure_2 = KEY_SCENE("sp1_key_departure_2", "Departure", "Norfolk, the Admiralty House", {
    cast: ["key", "finch", "howe"],
    setup: "“We’re just about to send the squadron off,” says the Admiral. “Join us—we’ll fill you in on the way.”",
    choices: [
      { id: "eager", label: "Excellent. I’m eager to hear the plan.", result: { text: "", exit: "sp1_key_plan" } },
      // Information: the pay (1,500 on return, +500 on a win, at the report-back).
      { id: "pay", label: "We’ll need to discuss my compensation first.", info: true, hiddenUnless: nf("sp1_key_paytalk"),
        result: { text: "The officers all seem somewhat amused at the quaint demand. “I’d expect nothing less,” Admiral Key says. “There’s a heaping pile of gold waiting for you upon your return. As well as my gratitude.”", effects: [{ flag: "sp1_key_paytalk" }], exit: "sp1_key_departure_2" } },
      { id: "changed", label: "Actually, I’ve changed my mind. Go on without me.",
        result: { text: P("The Admiral clenches his jaw in a rare display of displeasure with you. “Well, it seems that I have misjudged you,” he says tersely. “Get out of our way, then.”",
          "The group walks briskly past you on their way to the docks. Only Lieutenant Howe looks back at you, and he has sadness written across his face."),
          effects: [REGARD(-2), R("howe", -1), { flag: "key_side_abandoned" }], exit: "hub" } },
    ],
  });
  function ask(id, label, text, fx) { return { id: id, label: label, info: true, result: { text: text, effects: fx || [], exit: "sp1_key_plan" } }; }
  S.sp1_key_plan = KEY_SCENE("sp1_key_plan", "Departure", "Norfolk, on the way to the military wharf", {
    cast: ["key", "finch", "howe"],
    setup: P("The Admiral talks quickly as you join the group of officers on their way to the restricted military docks that sit separately from the bustling trading berths.",
      "“The plan is as simple as it gets,” he begins, with a quick glance at the Commodore. “Once the squadron is in position outside the shallows, the battle will commence with a shore bombardment to clear any structures or defenses along the beach. Any ships in the harbor shall be sunk to clear a path for the landing boats. We don’t expect the pirates to answer with any significant firepower of their own.”",
      "“Once the beach is clear, Captain Thompson’s marines will embark and row through the shallows, land on the beach, and clear the island of any pirates who remain.” He nods back at a grizzled, broad-shouldered officer behind you by way of introduction. Captain Thompson responds only with a curt nod.",
      "“Quarter is to be given,” Admiral Key continues. “Any who surrender are to be arrested and brought back to Norfolk for trial. This is a direct order.”",
      "His voice grows quieter. “Additionally, we believe the pirates are being led by a man known as Arthur Twopenny. You are to take him alive and bring him directly to me. And be careful: Twopenny and the rest of Captain Shore’s boys are crafty and experienced. Don’t underestimate them.”",
      "“As for you,” the Admiral says, meeting your eyes, “your ship is to support the shore bombardment and pursue any pirates who attempt to escape by sea. But remember, Commodore Finch is in command, and you will follow his orders precisely.”",
      "“Any questions?”"),
    choices: [
      ask("shore", "“Captain Shore’s boys?” What does that mean?", "A hint of sadness flickers across the Admiral’s face. He starts to speak, but Lieutenant Howe behind you cuts him off. “Shore is Amber Jack’s real name,” the Lieutenant interjects. “The Admiral doesn’t care for the nickname.” Admiral Key remains silent.", [{ flag: "heard_captain_shore" }]),
      ask("twopenny", "Arthur Twopenny, the Beach Captain? We’ve met, actually.", "The Admiral smirks. “He’s a real character. But don’t let that fool you, he’s as cutthroat as the rest of them.” He seems to catch himself. “Or so I’ve heard.”"),
      ask("ship", "I won’t be joining the landings? I’m just supposed to stay on my ship?", "The Admiral purses his lips. “Commodore Finch requested that the marines lead the landings, and I’ve granted that request. He’s still…skeptical of your loyalties. But I know you’ll prove him wrong.” You hear the Commodore scoff, but the Admiral makes no mention of it."),
      ask("weather", "The weather is looking a bit sour. Are you concerned at all?", "“Not if the landings proceed as planned. It’s dreary, yes, but it will be a while yet before any storm rolls in. By then, the island will be secured and the ships anchored well away from the shallows.”"),
      { id: "sail", label: "I’m ready to sail.", result: { text: "", exit: "sp1_key_wharf" } },
    ],
  });
  // Boarding: Key's side is joined (the pirate side closes), and the storm
  // that follows is Hurricane 1754's strike (D10).
  var BOARD = [{ flag: "sp1_key_joined" }, { flag: "sp1_storm_struck" }];
  var SHAKE = "\n\nWith that, the Admiral shakes your hand and you join your crew aboard the [Ship Name].";
  // Davey, if he's aboard, knocks on the second night.
  var TO_SEA = [{ when: fn("sp1_daveyAboard"), to: "sp1_key_davey" }, "sp1_key_bombard"];
  S.sp1_key_wharf = KEY_SCENE("sp1_key_wharf", "Departure", "Norfolk, the military wharf", {
    cast: ["key"],
    setup: P("The military wharf is a hive of activity as the final supplies are loaded onto the ships of the assault squadron. And if the wharf is a hive, the Resolute is the queen, a majestic ship of the line with hundreds of sailors and marines already aboard. As you pass her, Admiral Key stops and shakes the Commodore’s hand. “Do your duty,” he commands, and the Commodore marches up the gangplank, followed by Captain Thompson of the marines.",
      "The other officers who had been accompanying you board the squadron’s other ships in short order—frigates, royal sloops, and a few slower transports—leaving you with Admiral Key at the edge of the wharf. He lets out a deep sigh.",
      "“It surely hasn’t escaped your attention that your position is somewhat unique. But you’re not only the sole privateer joining this attack. You’re the only privateer Avalon has. The captains that Deadman didn’t sink last year have all but disappeared.”",
      "“We need this win to show that Scotland is still a side worth backing. My fleet can’t be everywhere at once. We need new privateers to join our cause, and I need you to be the model that inspires others to follow.”",
      "“If you do, I’ll see to it that you’re the richest privateer on this side of the world.”"),
    choices: [
      { id: "expect", label: "I’m certain I will live up to your expectations, sir.",
        result: { text: "He smiles warmly. “You continue to surprise me, Captain. If only we had more like you.”" + SHAKE, effects: BOARD.concat([REGARD(1)]), exit: TO_SEA } },
      { id: "gold", label: "“Richest privateer” is the only part that interests me. I’ll do whatever you need as long as the gold keeps coming.",
        result: { text: "He laughs. “I’d expect nothing less. But a financial bond is as strong as any, and the Crown pays its debts.”" + SHAKE, effects: BOARD, exit: TO_SEA } },
      { id: "fence", label: "In truth, I’m still on the fence myself. But I’ll back you for now.",
        result: { text: "If he’s concerned, he doesn’t show it. “You’re making the right choice,” he assures you. “I know we can prove it to you.”" + SHAKE, effects: BOARD, exit: TO_SEA } },
      { id: "speeches", label: "Spare me the speeches. Just make sure you have my gold ready when we get back.",
        result: { text: "He flashes a gentle smile. “Fine, no more speeches. Go on then, off to your ship.”" + SHAKE, effects: BOARD, exit: TO_SEA } },
    ],
  });

  // ==== The second night: Davey's doubts (Fill-In Sheet Part 5, slot 9A) ==============
  var JOURNEY = "The journey to Ocracoke takes two days across the choppy waters of the Atlantic. You follow closely behind the warships in the [Ship Name] as the Commodore maintains a steady course aboard the Resolute. Your crew makes the journey in tense silence as they await the battle to come.";
  var DAVEY = function (n) { return { hook: "sp1_davey", points: n }; }, TALKED = { flag: "sp1_davey_talked" };
  function dk(text, fx) { return { text: text, effects: [TALKED].concat(fx || []), exit: "sp1_key_bombard" }; }
  S.sp1_key_davey = KEY_SCENE("sp1_key_davey", "Departure", "At sea, on the way to Ocracoke", {
    kind: "check", cast: ["davey"],
    setup: P(JOURNEY,
      "On the second night, you hear a knock on the door of your cabin. It’s Davey, who requests a word, lowering his head to get in under the doorframe.",
      "“Captain, I’m beginning to have second thoughts about this. I know the navy is paying well, but destroying Ocracoke doesn’t sit right with me. I still have friends there. And where will the monkeys go?”"),
    choices: [
      // A captain who never took Key's letter isn't a privateer (default).
      { id: "persuade", approval: ["Honor"], check: { type: "Persuade", dr: 2 },
        label: [W(fn("sp1_keyLetter"), "We aren’t pirates anymore, we’re privateers in good standing. "), W({ not: fn("sp1_keyLetter") }, "We aren’t pirates anymore. "), "This is the price for not having to look over our shoulders at every port."],
        outcomes: {
          clean: dk("Davey nods. “I trust you, Captain. It does feel good to be a law-abiding citizen for a change.”", [DAVEY(2)]),
          partial: dk("Davey nods, deep in thought. “I trust you, Captain. But I don’t trust the navy. As long as you remember to put the crew first, I’ll still follow you.”"),
          setback: dk("Davey shakes his head. “It makes me sad, Captain. But I trust you. Just remember to put the crew first.” He walks out without another word.", [DAVEY(-2)]),
        } },
      { id: "intimidate", label: "You’ll do as I say. This is the way it has to be.", approval: ["Order"], check: { type: "Intimidate", dr: 2 },
        outcomes: {
          clean: dk("Davey nods and takes a step back. “Sorry, Captain, I didn’t mean to question you. I’ll go back to my post.”"),
          partial: dk("Davey takes a step back. “Sorry, Captain. It’s just…it makes me sad, that’s all.” He leaves without another word.", [DAVEY(-2)]),
          setback: dk("“I’m not the only one who thinks so, Captain. I just felt like I should tell you.” He leaves without another word.", [DAVEY(-3)]),
        } },
      // Generosity, his liked tag.
      { id: "gold", label: "I understand, Davey. Would some gold ease your worries?", approval: ["Generosity"], cost: { gold: 50, pot: "purse" },
        result: dk("He stuffs the pouch of gold in his shirt. “I suppose so. But I still don’t trust the navy. Remember to always put the crew first.”", [DAVEY(1)]) },
      // Turning back (ruled January 1, 2027): both sides close, and the Admiralty takes Ocracoke without him.
      { id: "leave", label: "You’re right, Davey. I’ve been having reservations myself. Tell the crew we’re leaving.", approval: ["Retreat"],
        result: { text: P("He smiles wide. “I’m glad you agree, Captain. The men will be happy to hear it.”", "That night, you quietly slip away from the fleet and head for open water."),
          effects: [TALKED, { hook: "sp1_desert" }, DAVEY(5), REGARD(-2), { standing: { faction: "avalon", delta: -5 } }, { hook: "sp1_to", node: "hatteras" }], exit: "hub" } },
    ],
  });

  // ==== N2: The Bombardment =========================================================
  S.sp1_key_bombard = KEY_SCENE("sp1_key_bombard", "The Bombardment", "Off Ocracoke", {
    auto: { type: "Keep Watch", dr: 2, flag: "sp1_kw", cleanIf: { profession: "Sailor" } },
    setup: [
      W(nf("sp1_davey_talked"), JOURNEY + "\n\n"),
      P("You awake to a bell on the third day and find the sky black. A light rain is beginning to fall from the ominous clouds above, and your crew are taking measures to keep the powder dry. The bell from the Resolute signals the final approach to Ocracoke, and as you look off the bow, you spot the narrow, forested island, and the wrecks jutting out from the treacherous shoals.",
        "It wasn’t long ago that you were navigating through those shallows for the first time. It certainly feels different now, with a fleet of warships carrying soldiers with murderous intent blowing in alongside you. Through your spyglass, you see that the beach appears completely deserted. Did they know you were coming? Did they already run?",
        "The Commodore signals to each ship to form up into a column for the approach, with you at the tail end. As the front of the column, led by a large frigate, enters range of the beach and turns to starboard just outside the shallows, the opening salvo begins.",
        "The first shots are low, dropping harmlessly into the shallow water. The next volley sails high and crashes into the woods. But as the following ships in the column form up and pour in more fire, the smattering of inaccurate shots turns into a furious gale running up and down the length of the beach. In a matter of moments, the deafening broadsides obliterate every structure on the beach, creating a haze of sand and smoke. Your ears pop painfully as the Resolute opens up with a tremendous broadside that strikes the treeline like a bolt of lightning, shattering the large, leafy oak trees that run along the edge of the beach.",
        "As the [Ship Name], the last in the column, enters range and your crew prepare to fire, you scan the beach with your spyglass once again.") + "\n\n",
      W({ profession: "Sailor" }, "You know exactly where you’d hide guns on that beach. And looking through your spyglass, there they are. "),
      W(KW_CLEAN, ["As you peer past the beach, you discern what appears to be two cannons peeking out of the treeline on the right flank. You also spot movement behind a row of sandbags that runs between the rubble of the buildings.",
        W(fn("sp1_freddyPresent"), " And on the far left, a glint of steel in the woods.")]),
      W(KW_PARTIAL, "As you peer through the smoke, you see sandbags piled up between the rubble of the buildings. The defenders are presumably lying down behind them, making themselves a difficult target."),
      W(fl("sp1_kw_setback"), "You can’t discern much through the sand, smoke, and rubble. But what you can see of the beach appears to be completely devoid of any movement."),
      "\n\n“Captain!” shouts [Quartermaster] over the thundering of the allied guns. “We’re prepared to fire on your order!”",
    ],
    choices: [
      { id: "fire", label: "Fire!", result: { text: "", effects: [{ flag: "sp1_aim_0" }], exit: "sp1_key_fire" } },
      { id: "sandbags", label: "Aim at the sandbags between the buildings!", hiddenUnless: KW_SEEN, result: { text: "", effects: [{ flag: "sp1_aim_1" }], exit: "sp1_key_fire" } },
      { id: "cannons", label: "Aim at those cannons in the treeline!", hiddenUnless: KW_CLEAN, result: { text: "", effects: [{ flag: "sp1_aim_2" }], exit: "sp1_key_fire" } },
    ],
  });
  var GUNS_SPOTTED = KW_CLEAN, ONE_DOWN = { all: [fl("sp1_aim_2"), fl("sp1_gun_clean")] };
  // N4: the storm's lead-ins, carried into sp1_key_storm.
  var WATCHING = P("You hold your position and watch as the marines continue to be slaughtered on the beach for what seems like ages. Their return fire grows sparse, then ceases entirely as the bloodied remnants of the two hundred marines who landed on the beach clamber back onto their boats and begin rowing back toward the fleet across the choppy waters of the harbor.",
    "The order finally comes to open fire and the fleet unloads a furious volley on the defenders, who duck once again behind their defenses or run back into the dense woods. The fire is much less accurate now, however, as a torrential rain pours forth and the sea begins to heave. The rough waters soon disrupt the formation and the warships begin to pull away from the beach as the last marines climb back aboard the Resolute.",
    "A new order comes from the flagship: retreat.",
    "The storm is only getting worse, and staying here risks wrecking the fleet and its glimmering warships into the shoals. Your crew lets out the sail and heads for open water, soon losing sight of the rest of the fleet through the downpour.");
  var BOLTING = P("Your crew lets out the sail as you turn the [Ship Name] away from the beach toward open water.",
    "The crews of the other ships, preoccupied with the battle unfolding on the beach, don’t seem to notice at first. Even after they realize what you’re doing, none of them break off to pursue. All you hear instead is a series of expletives shouted from the deck of the Resolute, quickly drowned out by the crackle of musketfire from the beach and the intensifying rain.",
    "You soon lose sight of the fleet as you head for open water. Soon after, the sky opens up and a torrential rain pours forth. As the sea begins to toss your ship in all directions, you realize that heading out for open water may have been smarter than waiting to be dashed into the shoals. You order your crew to bring in the sails and prepare to ride out the storm.");
  S.sp1_key_fire = KEY_SCENE("sp1_key_fire", "The Bombardment", "Off Ocracoke", {
    auto: { crew: "gunnery", type: "Your ship's Gunnery", dr: 2, flag: "sp1_gun" },
    setup: [
      "The [Ship Name]’s batteries open up and join the chorus of fire pummeling the beach. ",
      W(fl("sp1_gun_clean"), "Your gunners hit their mark, pounding the target mercilessly."),
      W(fl("sp1_gun_partial"), "Several of your shots hit their intended target, but most sail high."),
      W(fl("sp1_gun_setback"), "You can’t make out where your shots land through the smoke."),
      "\n\nFor several minutes, you and the rest of the fleet continue pouring devastating fire up and down the beach. You watch on as the town is torn to shreds and ",
      W(fn("sp1_ownsWarehouse"), "your own warehouse along the docks"), W({ not: fn("sp1_ownsWarehouse") }, "the warehouse along the docks"),
      " falls into the harbor with a sickening crunch of wood and metal.\n\n",
      P("Finally, the order comes from the Resolute to cease fire, and the devastated town sits still. The treeline has been pushed back several feet, as the trees along the beach’s edge have been torn down. Nothing remains of the shacks that once littered the beach, save sad piles of rubble.",
        "In the absence of cannonfire, a new sound carries through the air—the wailing of dying men. Through your spyglass, you see several pirates emerge from their hiding places along the beach to pull their wounded comrades back into the woods. Scattered, heavy raindrops begin to fall, as if to wash the beach of its carnage.",
        "You look through the wisps of smoke over to the Resolute to see that the tremendous warship has begun lowering over a dozen boats into the water, and filling those boats with gold-coated marines.",
        "Once filled to the brim, the boats begin rowing in formation through the shoals toward the beach. The signal comes to open fire once again, and you join the fleet’s cannonade once more.",
        "As the marines navigate through the shoals in their boats and enter the harbor, the island’s defenders continue to hold their fire. Meanwhile, several shots from the fleet land concerningly close to the densely packed boats. You receive another signal from the Resolute to hold fire as the marines begin their final approach to the beach."),
      "\n\nAt that exact moment, the pirates emerge from hiding behind lines of sandbags along the beach and unleash a devastating volley of accurate musketfire. ",
      W({ all: [GUNS_SPOTTED, ONE_DOWN] }, "The remaining gun in the treeline fires a volley of grapeshot that rips apart a full boat of marines."),
      W({ all: [GUNS_SPOTTED, { not: ONE_DOWN }] }, "The guns in the treeline fire a volley of grapeshot that rips apart a full boat of marines."),
      W({ not: GUNS_SPOTTED }, "A hidden gun battery behind the treeline fires a volley of grapeshot that rips apart a full boat of marines."),
      " You watch on as the marines begin desperately spilling out of their boats into the surf and wading ashore in the face of another fierce volley.\n\n",
      P("It quickly becomes apparent that a disaster is beginning to unfold. With the pirates entrenched behind their lines of sandbags, and the marines too close to the enemy for the fleet’s guns to return fire, the battle devolves into a back-and-forth of musket volleys that rapidly thin the disorganized and scattered marines, many of whom are still wading through the surf, struggling with waterlogged muskets, or helping their wounded comrades. The small groups of marines that form up to charge are quickly ripped apart by coordinated fire from the defenders. Amongst the dense thickets of smoke, you catch a glimpse of the gull-feathered hat of the Beach Captain hurrying up and down the line.",
        "You don’t see any sign of the marines’ commander, Captain Thompson, on the beach. You look over at the Resolute and see Commodore Finch engaged in a heated argument with several of his officers.") + "\n\n",
      // The Quartermaster by temperament (warm / neutral / cold).
      W(fn("qmWarmth:warm"), "“This is a massacre!” cries [Quartermaster]. “We should get down there and help them!”"),
      W(fn("qmWarmth:neutral"), "“This is going very badly,” [Quartermaster] observes, clearly rattled by what {quartermaster.he}’s witnessing."),
      W(fn("qmWarmth:cold"), "“Those marines are getting torn to shreds,” [Quartermaster] observes coldly. “Somebody should do something.”"),
    ],
    choices: [
      { id: "boats", label: "To the boats! We’ll lead the charge ourselves.", approval: ["Glory", "Risk"],
        result: { text: "Your crew gathers their weapons and scrambles into the boats. In only a matter of minutes, you and your men have rowed furiously through the shallows and entered the harbor, with a hail of musketballs whizzing overhead.",
          effects: [R("finch", -1), { flag: "ocr_gunnery_sandbags", when: { all: [fl("sp1_aim_1"), GUN_OK] } }, { flag: "ocr_gun_destroyed", when: ONE_DOWN }, { minigame: { navy: true } }], exit: "hub" } },
      { id: "signal", label: "Signal to the Resolute asking for permission to go in.", info: true, hiddenUnless: nf("sp1_key_signalled"),
        result: { text: "A response doesn’t come, as Commodore Finch appears preoccupied with his argument. The officer holding the signaling flags aboard the Resolute appears to shrug.", effects: [{ flag: "sp1_key_signalled" }], exit: "sp1_key_fire" } },
      // N4 Watching On: Key's Man only if your guns helped (a clean or partial Gunnery).
      { id: "hold", label: "Hold fast, men. This is their problem, not ours.", approval: ["Caution"],
        result: { text: "", effects: [{ flag: "ocr_key_watched" }, { hook: "sp1_settle", holder: "pirate", why: "key_watched" }, { tag: "Key's Man", when: GUN_OK }, { standing: { faction: "avalon", delta: 5 } }, { hook: "sp1_key_owe", pay: 1500 }], exit: "sp1_key_storm" } },
      // N4 Let's Bolt (Honor officers disapprove: recorded only, D11).
      { id: "bolt", label: "The battle’s already lost. Let’s get out of here.", approval: ["Caution"],
        result: { text: "", effects: [{ flag: "ocr_key_bolted" }, { hook: "sp1_settle", holder: "pirate", why: "key_bolted" }, REGARD(-3), { standing: { faction: "avalon", delta: -10 } }], exit: "sp1_key_storm" } },
    ],
  });

  // ==== N3: Turning the Tide (after the land battle) =================================
  var VICTORY_FX = [{ flag: "ocr_key_victory" }, { hook: "sp1_settle", holder: "admiralty", why: "key_victory" }, { tag: "Key's Man", when: { not: TURNCOAT } }, { tag: "Turncoat", when: TURNCOAT },
    { standing: { faction: "avalon", delta: 20 } }, { standing: { faction: "pirates", delta: -10 } },
    // Twopenny saw you either way (the captain's unit is at the front); the card's −2 replaces this one.
    R("twopenny", -2), { hook: "sp1_key_owe", pay: 2000, regard: 2 }, { hook: "sp1_key_owe", regard: -2, when: EXPOSED }];
  var DEFEAT_FX = [{ flag: "ocr_key_defeat" }, { hook: "sp1_settle", holder: "pirate", why: "key_defeat" }, { tag: "Key's Man", when: { not: TURNCOAT } }, { tag: "Turncoat", when: TURNCOAT },
    { standing: { faction: "avalon", delta: 10 } }, { ladder: { npc: "twopenny", delta: -2 }, when: TURNCOAT },
    { hook: "sp1_key_owe", pay: 1500, regard: 1 }, { hook: "sp1_key_owe", regard: -2, when: EXPOSED }];
  var DEFEAT_AFTER = P("The young marine remains silent as the boat pulls up beside the Resolute and he, along with the other surviving marines, clambers back aboard. You and your crew reach your own ship shortly afterward as a torrential rain pours forth and the sea heaves violently. You struggle to hold your grip on the net as you climb back aboard the [Ship Name], and upon reaching the deck, you see that the rough waters have disrupted the fleet’s formation, with the warships beginning to pull away from the island in disorder.",
    "A new order comes from the flagship: retreat.",
    "The storm is only getting worse, and staying here risks wrecking the fleet and its glimmering warships into the shoals. Your crew lets out the sail and heads for open water, soon losing sight of the rest of the fleet through the downpour.");
  S.sp1_key_tide_end = KEY_SCENE("sp1_key_tide_end", "Turning the Tide", "Ocracoke, the beach", {
    setup: [
      W(WON, ["A cheer goes up from the bloodied marines on the beach as the remaining pirates scatter into the woods. Moments later, the cheer is joined by a roar from the sailors aboard the fleet anchored offshore. The Resolute fires a salute over the treetops hailing your victory as your weary men collapse onto the sand.",
        W(HARD, " The marines’ cheer is muted amongst the gold-coated corpses that litter the beach."),
        W(BROTHER, "\n\nYou search everywhere for your brother, but can’t find him anywhere."), "\n\n",
        P("The taste of victory is short-lived, however, as a torrential rain begins to pour forth and the sea beyond the shoals begins to heave violently. Your thoughts turn to the storm, which is only getting worse. Any ship that stays near the shoals risks being dashed against them.",
          "Several of the frigates dispatch their boats, ferrying supplies and additional ammunition to you and the marines occupying the beach. The crews work quickly to unload the crates and ferry the wounded back to the ships. An officer from one of the frigates confirms that the fleet will be leaving soon, but that the marines have been ordered to occupy the island and finish off any remaining pirates.")]),
      W({ not: WON }, [
        W(DISASTER, "Someone drags you into a boat, and you wake back on board the [Ship Name]."),
        W({ not: DISASTER }, "You’ve done all you can, but your men and the weary marines have reached their limit. You gather any survivors you can and scramble back to the boats. When you’ve cleared the beach, the guns of the fleet open back up and the musketfire ceases, as the defenders are forced to duck once again behind their defenses or run back into the dense woods under the oppressive cannonade."),
        "\n\n",
        P("As you row back out of the shallows, the marines in your boat appear completely broken, with most either staring into the distance or tending to their many wounds. Your remaining crewmen are similarly battered. One young marine sitting in your boat, however, meets your gaze, with tears in his eyes.",
          "“Thank you for helping,” he says through cracked lips. “I’m sorry we couldn’t do more.”")]),
    ],
    choices: [
      { id: "ship", label: "Say your goodbyes to the marines and row back to the [Ship Name] to ride out the storm.", hiddenUnless: WON,
        result: { text: "", effects: VICTORY_FX.concat([{ item: "The Marine's Mermaid" }, { flag: "sp1_key_toship" }]), exit: "sp1_key_storm" } },
      { id: "stay", label: "Remain on the island with the marines and dispatch a skeleton crew to take the [Ship Name] out to deeper waters.", hiddenUnless: WON,
        result: { text: "", effects: VICTORY_FX.concat([{ flag: "sp1_key_stayed" }]), exit: "sp1_key_island" } },
      // The young marine (defeat): Honor / Defiance / Caution.
      { id: "brave", label: "Keep your head up, lad. We lost, but we still fought bravely. That matters.", hiddenUnless: { not: WON }, approval: ["Honor"],
        result: { text: "", effects: DEFEAT_FX, exit: "sp1_key_storm" } },
      { id: "superiors", label: "The attack was doomed from the start. The fault lies with your superiors, not with you.", hiddenUnless: { not: WON }, approval: ["Defiance"],
        result: { text: "", effects: DEFEAT_FX, exit: "sp1_key_storm" } },
      { id: "disaster", label: "This whole thing was a disaster, and I wish I had never been a part of it.", hiddenUnless: { not: WON }, approval: ["Caution"],
        result: { text: "", effects: DEFEAT_FX, exit: "sp1_key_storm" } },
    ],
  });
  // Staying on the island: no extra AP (ruled); the ship rides it out with a
  // skeleton crew (hull −15%) and comes back to Ocracoke, under the Admiralty.
  var STORM_BREAKS = "After two long days, the storm finally breaks and the sun bathes the island in light as the birds begin to sing. The [Ship Name] arrives soon after, battered by the storm but intact, with every man accounted for.";
  var ISLAND_END = [{ hook: "sp1_hull", pct: 0.15 }, { hook: "sp1_to", node: "ocracoke" }];
  S.sp1_key_island = KEY_SCENE("sp1_key_island", "Turning the Tide", "Ocracoke, the woods", {
    setup: "You send off a small portion of your crew to sail the [Ship Name] to the safety of deeper water. You quickly lose sight of her as the marines and remainder of your crew scramble under the dense forest canopy for a respite from the storm.",
    choices: [
      { id: "hunt", label: "Take a party into the woods to hunt down the fleeing pirates.", info: true, hiddenUnless: nf("ocr_pirates_pursued"),
        result: { text: P("Regardless of the weather, the pirates can’t have gotten far. You cobble together a small party consisting of your officers and the small handful of uninjured marines to go looking for them.",
          "You cross the island from end to end as a fierce wind rips through the forest and the trees bend and groan. When you reach the opposite shore, you catch the faintest glimpse of a sloop’s stern, rolling across the rough waves on its way to open water. The pirates have fled."), effects: [{ flag: "ocr_pirates_pursued" }], exit: "sp1_key_island" } },
      { id: "rum", label: "Crack open the rum. Your victory must be celebrated.",
        result: { text: "", effects: [{ flag: "sp1_key_rum" }], exit: "sp1_key_rum" } },
      { id: "rest", label: "Let the men rest. They’ve earned it.",
        result: { text: "", exit: "sp1_key_night" } },
    ],
  });
  S.sp1_key_rum = KEY_SCENE("sp1_key_rum", "Turning the Tide", "Ocracoke, the tents", {
    cast: ["ollie"], setup: ["The supplies dropped on the beach contain enough rum for every man to drink his fill ten times over. Through the howling storm, you and the men use large sheets of canvas and the readily available wooden rubble to create several large makeshift tents, anchored to the strongest trees along the edge of the beach, and begin to celebrate.\n\n",
          "For two days, you and your small occupying army drink rum, share stories, and sing loudly. You send out occasional foraging parties, who report that the pirates appear to have left the island entirely.",
          W(nf("ocr_pirates_pursued"), " You can only imagine they had their escape well-planned in advance and their ships anchored on the opposite side of the island."), "\n\n",
          "On the second day, a rain-drenched foraging party returns with a prisoner. When they enter the tent, you immediately recognize who they’ve found. It’s Ollie Flanagan, Geezer’s boy. His eyes grow wide when he sees you, and he smiles faintly."],
    choices: [
      { id: "welcome", label: "This is all just a big misunderstanding. Ollie, welcome to the party!",
        result: { text: P("Bygones become bygones, and Ollie fits right in. He’s got the best stories out of anyone, told to him by his late father Geezer. The marines seem particularly intrigued by the stories about the first Battle of Ocracoke, the one that sank Captain Lilyhook’s fleet.", STORM_BREAKS),
          effects: [R("ollie", 1)].concat(ISLAND_END), exit: "hub" } },
      { id: "letgo", label: "Let him go. He’s just a local.",
        result: { text: P("Ollie immediately runs off, back out into the storm. You’re not sure whether he’s returning to his tent by the wrecks or to another hiding place.", STORM_BREAKS), effects: ISLAND_END, exit: "hub" } },
      { id: "tree", label: "He’s a pirate spy. Strap him to a tree outside and keep a close eye on him.", approval: ["Cruelty"],
        result: { text: P("Ollie kicks and screams as your men tie him to a tree outside. The drunken marines share a laugh at Ollie’s expense as the storm lashes him mercilessly, but eventually they lose interest and return inside. When you check a few minutes later, Ollie is gone, the rope apparently gnawed clean through.", STORM_BREAKS),
          effects: [{ hook: "sp1_ollie_enemy" }, { dread: 3 }].concat(ISLAND_END), exit: "hub" } },
    ],
  });
  var MERMAID = "Ollie reaches into his pocket and pulls out his father’s ivory mermaid figurine, the one you retrieved from the wrecks. “I’m giving this to you as a peace offering. I don’t want any trouble.”\n\nYou take the mermaid, and Ollie quietly rushes out of the tent without another word.";
  S.sp1_key_night = KEY_SCENE("sp1_key_night", "Turning the Tide", "Ocracoke, the tents", {
    cast: ["ollie"], setup: P("Through the howling storm, you and the men use large sheets of canvas and the readily available wooden rubble to create several large makeshift tents, anchored to the strongest trees along the edge of the beach. With the task done, sleep overcomes every man, aided by a few cups of rum.",
          "You’re awoken by a finger jabbing your cheek. As your eyes open, you see that it’s Ollie Flanagan, Geezer’s boy, and he’s soaking wet. Around you, your small occupying army continues to snore loudly as the storm rages outside."),
    choices: [
      { id: "what", label: "Ollie? What are you doing here?",
        result: { text: P("“I live here, remember?” he whispers.", MERMAID, STORM_BREAKS), effects: [{ item: "Carved Ivory Mermaid" }].concat(ISLAND_END), exit: "hub" } },
      { id: "want", label: "Oh, it’s you. What do you want?",
        result: { text: P("“The pirates are gone,” he whispers, “But I hope you’ll let me stay here.”", MERMAID, STORM_BREAKS), effects: [{ item: "Carved Ivory Mermaid" }].concat(ISLAND_END), exit: "hub" } },
      { id: "sleep", label: "Leave me alone, I’m sleeping.",
        result: { text: P("He pouts, then leaves the tent without another word, walking back out into the storm.", STORM_BREAKS), effects: ISLAND_END, exit: "hub" } },
    ],
  });

  var TOSHIP = P("As you shake hands with the grateful marines, you feel one of them press a small object into the palm of your hand. You look down to find that it’s a small necklace, finely carved from whalebone, depicting a long-haired mermaid. It reminds you very much of the trinket you retrieved for Geezer Flanagan when you first arrived here at Ocracoke. The necklace is a token of gratitude, carved with care during the long days at sea.",
          "With that, you join your crew and row back out to your ship. Your men let out the sail and you head for open water, soon losing sight of the rest of the fleet through the downpour.");

  // ==== The storm (sp1_storm, shared) ===================================================
  S.sp1_key_storm = KEY_SCENE("sp1_key_storm", "The Storm", "At sea, off Ocracoke", {
    kind: "check", conditions: ["Storm"],
    // The lead-in by the path that ends at sea.
    setup: [W(fl("sp1_key_toship"), TOSHIP), W(fl("ocr_key_defeat"), DEFEAT_AFTER), W(fl("ocr_key_watched"), WATCHING), W(fl("ocr_key_bolted"), BOLTING)],
    choices: [PC.data.setpiece.stormChoice()],
  });
  S.sp1_key_storm_end = KEY_SCENE("sp1_key_storm_end", "The Storm", "At sea, off the Hatteras Banks", {
    setup: ["When the sea calms and the sun finally peeks out from behind the clouds, you finally find a moment to catch your breath. ",
      W(fl("ocr_key_victory"), "As you scan the surrounding sea, you don’t see any sign of the rest of the fleet. You wonder if they all managed to make it back to Norfolk."),
      W({ any: [fl("ocr_key_defeat"), fl("ocr_key_watched")] }, "As you scan the surrounding sea, you don’t see any sign of the rest of the fleet. You wonder if any of those magnificent warships will be returning to Norfolk."),
      W(fl("ocr_key_bolted"), "You wonder what happened to the fleet back at Ocracoke, and those marines who were trapped on the beach.")],
    choices: [{ id: "on", label: "Continue", result: { text: "",
      effects: [{ hook: "sp1_stranded", when: fn("sp1_shortHanded") }, { hook: "sp1_to", node: "hatteras", when: { not: fn("sp1_shortHanded") } }], exit: "hub" } }],
  });

  // ==== Reporting to Key (the author's final text, January 1, 2027) =====================
  // It pays what the battle left owing (1,500, or 2,000 for a win) and applies the
  // regard Key hears of, on the last page. Howe's report of the snooping happens
  // offscreen and costs nothing (ruled).
  //   victory              sp1_key_report, _desk, _2 to _5
  //   defeat, watching on  sp1_key_report_lost, _2 to _4
  //   Let's Bolt, or turned back with Davey   sp1_key_snub, once
  var LOUNGE = "Norfolk, the Admiralty House lounge", OFFICE = "Norfolk, the Admiralty House: Key's office";
  function report(id, where, o) { S[id] = KEY_SCENE(id, "Reporting to Key", where, Object.assign({ cast: ["key"] }, o)); }
  function go(id, label, text, to, approval) { return { id: id, label: label, approval: approval || [], result: { text: text, exit: to } }; }
  function next(to) { return [go("on", "Continue.", "", to)]; }
  function take(text) { return [{ id: "take", label: "Take the gold.", result: { text: text, effects: [{ hook: "sp1_key_report" }], exit: "hub" } }]; }

  report("sp1_key_report", LOUNGE, {
    cast: ["howe"], firesWhen: { all: [{ fn: "sp1_keyReport" }, fl("ocr_key_victory")] },
    setup: "You walk into the Admiralty House to find Lieutenant Howe asleep in one of the big, plush armchairs in the lounge. His youthful face appears positively blissful, fixed in a soft smile as he dreams.",
    choices: [
      { id: "clear", label: "Clear your throat.", info: true, result: { text: "He mumbles something incomprehensible but remains asleep.", exit: "sp1_key_report" } },
      go("poke", "Poke him.", "He startles awake. “Oh, Captain {captain.last}!” he exclaims, straightening himself up. “Admiral Key has been expecting you. Come with me.” He hurries away up the stairs, casting a sheepish look over his shoulder to see if you’re following.", "sp1_key_report_2"),
      go("desk", "Search his desk.", "", "sp1_key_report_desk", ["Deceit"]),
      go("pass", "Leave him alone and head up to the Admiral’s office yourself.", "You walk straight past the sleeping Lieutenant and head up the stairs.", "sp1_key_report_2"),
    ],
  });
  // The woman in the locket is Elizabeth Clarke (Lore Ledger); nothing says so yet.
  report("sp1_key_report_desk", LOUNGE, {
    cast: ["howe"], auto: { type: "Read People", dr: 2, flag: "howe_locket" },
    setup: [
      P("Ledgers and office supplies, mostly. But you do find, in the top drawer, a silver locket sitting atop a small pile of opened, sweet-scented letters. Inside the locket is a painted portrait of a young, freckled blonde woman in an elegant light blue dress.",
        "“Hey, put that back!”",
        "Lieutenant Howe has woken up, and he does not look pleased as he storms over. He grabs the locket and stows it in his breast pocket. “You should know better than to go through other people’s things."),
      W(fl("howe_caught_ledger"), " This is now the second time I’ve caught you snooping around. I’ll have to report this to the Admiral."),
      "”\n\n“Regardless, Admiral Key is waiting to see you,” he huffs. “Come with me.”",
      W(fl("howe_locket_clean"), "\n\nHe’s a little *too* embarrassed for a man who keeps his sweetheart’s locket in a drawer. Whoever the woman in the locket is, he clearly doesn’t want it to be public knowledge."),
      W(fl("howe_locket_partial"), "\n\nHis red face betrays his embarrassment. It appears that the Lieutenant has a special someone."),
    ],
    choices: [go("on", "Follow him.", "", "sp1_key_report_2")],
  });
  report("sp1_key_report_2", OFFICE, {
    setup: P("Admiral Key is in his office, hunched over his charts, and he narrows his eyes as you walk in, grabbing a letter from the edge of the table.",
      "“I’ve read the Commodore’s report on the battle,” he says as he opens it.",
      "“Ahem. *‘Captain {captain.last} disobeyed a direct order, recklessly embarking {captain.his} crew and rowing onto the beach behind the marines. This action threatened not only the integrity of the operation but the very reputation of the Scottish navy. I recommend that {captain.he} be reprimanded in the strictest possible terms.’*”",
      "The Admiral pauses for a moment as you digest the report.",
      "“However, I have received very different reports from the other captains in the squadron. Those reports say that, in spite of the bloody disaster unfolding on the beach, you and your men saved the day.”",
      "Finally, he cracks a smile. “I’m inclined to believe them.”"),
    choices: next("sp1_key_report_3"),
  });
  report("sp1_key_report_3", OFFICE, {
    setup: "Over coffee, you recount your version of events to Admiral Key as he listens intently.",
    choices: [
      go("factual", "Give a factual account of the battle.", "He nods along as you give your report in clear, unambiguous terms.", "sp1_key_report_4", ["Honor"]),
      go("heroism", "Focus on your personal heroism.", "He smiles through your account, seemingly impressed.", "sp1_key_report_4", ["Glory"]),
      go("marines", "Express sadness for the lost marines.", "He has a far-off look in his eyes as you speak.", "sp1_key_report_4", ["Mercy"]),
      go("blame", "Blame the Commodore.", "He makes no indication of his feelings as you castigate the Commodore for his inaction.", "sp1_key_report_4", ["Defiance"]),
    ],
  });
  report("sp1_key_report_4", OFFICE, {
    setup: P("“The pirates put up more of a fight than we had any right to expect,” he admits as you finish. “I underestimated them, and many good men paid the price. But if it weren’t for your quick thinking, it would have been far worse.”",
      "The Admiral places a heavy wooden chest atop his desk and opens it in front of you. It’s filled to the brim with gleaming gold coins, stamped with the lion rampant of Scotland.",
      "“The Crown is grateful for your service,” he says."),
    choices: next("sp1_key_report_5"),
  });
  report("sp1_key_report_5", OFFICE, {
    setup: "“I’ve got more plans to draw up,” he says. “Some very interesting intelligence has just arrived, but we’re not quite ready to act yet. Come back soon if you’re keen to earn more gold.”",
    choices: take("You grab the chest of gold off the table and haul it back to your ship."),
  });

  // Defeat, or watching on.
  var LANDED = nf("ocr_key_watched");
  report("sp1_key_report_lost", LOUNGE, {
    cast: ["howe"], firesWhen: { all: [{ fn: "sp1_keyReport" }, nf("ocr_key_victory")] },
    setup: P("You arrive at the Admiralty House in the late evening. The lounge is lit by dim candlelight, casting long shadows across the room. Lieutenant Howe’s desk sits empty. Behind it, the door is cracked open, and you hear voices carrying through it from upstairs.",
      "You ascend the winding stairs, and as you reach the top, you bump into Lieutenant Howe. The young officer has dark bags under his eyes.",
      "“Ah! Apologies, I didn’t see you there.” Once he realizes that it’s you, he looks back over his shoulder down the hallway.",
      "“The Admiral’s expecting you,” he says in a hushed voice, before rushing off down the stairs."),
    choices: next("sp1_key_report_lost_2"),
  });
  report("sp1_key_report_lost_2", OFFICE, {
    setup: P("You approach the door to the Admiral’s office carefully. Peering inside, you see that he’s facing away from the door, staring out the window, wearing his simple white shirt. The office seems even more cluttered than you remember.",
      "“Come in,” he says.",
      "The Admiral turns to face you as you enter, and he looks about ten years older than when you last saw him. But the hard lines on his face suddenly soften as he recognizes you.",
      "“Oh, Captain {captain.last}. I wasn’t sure we’d be seeing you again.”"),
    choices: [
      go("okay", "Are you okay?", "“Never been better,” he says sarcastically.", "sp1_key_report_lost_3", ["Mercy"]),
      go("heard", "I suppose you heard what happened?", "“I have,” he says tersely.", "sp1_key_report_lost_3"),
      go("disaster", "That was a disaster! What were you thinking?", "He doesn’t respond, instead staring off into the distance.", "sp1_key_report_lost_3", ["Defiance"]),
      go("gold", "Where’s my gold?", "He purses his lips. “Ah, yes. Your gold.”", "sp1_key_report_lost_3", ["Plunder"]),
    ],
  });
  report("sp1_key_report_lost_3", OFFICE, {
    setup: [
      W(LANDED, "“I’ve read the reports,” he says softly. “By almost every account, you were one of the few bright spots on a dark day.”"),
      W(fl("ocr_key_watched"), "“You did what was asked of you. I’m sorry you had to witness that…spectacle.”"),
      "\n\nHe places a heavy wooden chest atop his desk.\n\n“Your payment.”",
    ],
    choices: [
      Object.assign(go("almost", "*Almost* every account?", "“All the accounts that matter. Commodore Finch has been relieved of command.”", "sp1_key_report_lost_4"), { hiddenUnless: LANDED }),
      go("sorry", "I’m sorry I couldn’t do more.", "“No. The fault lies with me.”", "sp1_key_report_lost_4", ["Honor"]),
      go("paid", "Win or lose, it never hurts to get paid.", "“I wish I could have your attitude. Unfortunately, gold is the least of my concerns.”", "sp1_key_report_lost_4", ["Plunder"]),
      go("thanks", "A “thank you” would be nice.", "“That’s what the money is for,” the Admiral replies coldly.", "sp1_key_report_lost_4", ["Defiance"]),
      go("silent", "Stay silent.", "", "sp1_key_report_lost_4", ["Caution"]),
    ],
  });
  report("sp1_key_report_lost_4", OFFICE, {
    setup: [
      "“The pirates put up more of a fight than I expected,” he admits. “I underestimated them, and many good men paid the price.", W(LANDED, " But if it weren’t for your quick thinking, it would have been far worse."),
      "”\n\n",
      P("“Your service to the Crown is deeply appreciated,” he continues. “I’m afraid we will have need of it again before long. I am prepared to pay very well for it, given all that has transpired.”",
        "The Admiral sighs heavily and returns to looking out the window.",
        "“Rough waters to begin our journey,” he muses aloud. “But we didn’t lose a single ship. Our work has only just begun.”"),
    ],
    choices: take("Without another word, you take your chest of gold and haul it down to your ship."),
  });

  // Let's Bolt, or turned back with Davey: turned away, once.
  report("sp1_key_snub", LOUNGE, {
    cast: ["howe"], firesWhen: { any: [fl("ocr_key_bolted"), fl("sp1_key_deserted")] },
    setup: ["Lieutenant Howe seems surprised to see you. He quickly informs you that Admiral Key is indisposed, before directing your attention to the notice board.\n\nEvidently, he’s in no mood to see you after your decision to ",
      W(fl("ocr_key_bolted"), "flee the battle."), W(nf("ocr_key_bolted"), "abandon the fleet.")],
    choices: [go("on", "Continue.", "", "hub")],
  });

  Object.keys(S).forEach(function (k) { PC.data.scenes[k] = S[k]; });

  // The Admiralty House fires Key's side (and the report-back) ahead of its other scenes.
  if (PC.data.nodes && PC.data.nodes.norfolk) {
    var FE = (PC.data.nodes.norfolk.firstEntry = PC.data.nodes.norfolk.firstEntry || {});
    FE.admiralty = ["sp1_key_departure", "sp1_key_report", "sp1_key_report_lost", "sp1_key_snub"].concat(FE.admiralty || []);
  }
})();
