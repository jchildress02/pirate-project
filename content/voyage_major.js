/* Voyage events: the other majors, and the first two spooky ones (Voyage Event
 * Records Part 2, approved by the author January 1, 2027; build 0.17, PR 6). The
 * words are the author's; lines marked PLACEHOLDER aren't. The shorthand is
 * content/voyage_minor.js's. `to` on a choice leads to a page in `steps`; what the
 * event settles before its first page is `prepare` (js/voyage_events.js).
 *
 *   {it|them}   the second word when the item is a pair (spectacles, boots)
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {}), D = PC.data.voyageEvents, R = D.make.R, N = D.make.N, E = D.make.E;

  function to(choice, step, outcome) { (choice[outcome] || choice.result).to = step; return choice; }
  function fight(choice, f) { choice.result.fight = f; return choice; }
  function ask(label, text, more) { return Object.assign(N(label, [], text, [], more), { info: true }); } // a question: it greys out
  function major(id, name, cat, weight, when, setup, choices, more) { return E(id, name, cat, weight, when, setup, choices, Object.assign({ group: "M" }, more)); }
  var m = function (n) { return { morale: n }; }, HALF = { prov: -0.5 }, tag = function (t) { return { hiddenTag: t }; };

  // ---- Deadman's Stragglers ----
  var stragglers = major("S15", "Deadman’s Stragglers", "ships", 4, { once: true, test: { before: [1756, 1] } },
    ["Your lookout spots a ship with a broken mast, drifting aimlessly across the sea. She flies a black flag off her quarterdeck, but when you get close enough, the ship’s captain calls out to you in a thick French accent. These are clearly stragglers from Deadman’s fleet.",
      { when: { tag: "Ash-Born" }, text: " They sailed with the men who burned [Home City]." }], [
    N("Sink the ship.", ["Cruelty"], "They cry out in terror as your guns unleash a full broadside. She shatters, and you watch on as she and her crew are sent to the murky depths. Good riddance.", [{ dread: 3 }]),
    to(N("Board her and speak to them.", [], ""), "aboard"),
    N("Sail away. Never trust a Frenchman.", ["Retreat"], "You leave the helpless ship behind."),
  ], { steps: { aboard: {
    setup: "The Frenchmen hold their fire as you get close enough to board. You immediately notice that she’s only crewed by four men. One of them, his voice cracked with thirst, tells you that they were hit by a bad storm. They threw everything overboard to keep her afloat.",
    choices: [
      N("Recruit them. You could use experienced men.", ["Generosity"], "They join your crew, and although they don’t quite fit in, they quickly prove their worth through their strength and experience.", [{ join: 4, tier: "Seasoned" }, m(-3)], { needsBerth: true }),
      N("Bring them aboard and release them at the next port. If you were in their situation, you’d want someone to do the same for you.", ["Mercy"], "They board your ship gratefully.", [HALF, tag("Good Samaritan"), { arrival: "The four Frenchmen shake your hand, one after another, and disappear into town." }]),
      N("Give them some food and water, then leave.", ["Honor"], "You give them a few barrels of provisions, but decline to help them further. You’re content letting them be someone else’s problem, but you can’t leave them to die.", [HALF, tag("Good Samaritan")]),
      N("Leave them there.", ["Caution"], "You shrug, immune to their cries, and head back aboard your ship. You leave them behind, stranded, hoping another ship comes along before it’s too late.", [m(-2)]),
      N("Clap their captain in irons. Norfolk pays for Frenchmen.", ["Plunder"], "He goes without a fight. His three men watch you row him away, and none of them says a word.", [{ straggler: true }]),
    ] } } });

  // ---- The Rich Man's Yacht ----
  var SETTLE = { settle: "held", clear: true };
  var yacht = major("S18", "The Rich Man’s Yacht", "ships", 3, { once: true, zone: "north" },
    "Your lookouts spot a small schooner, which quickly lowers its colors as you approach. Her captain, a rotund man with a gray mustache, waves a friendly greeting.\n\n“We’re not looking for trouble, Captain!” he calls out. “Take what you’d like.”\n\nYour crew search her hold and turn up [her hold]. As you prepare to leave, however, [Quartermaster] approaches you.\n\n“I’ve got a strange feeling, Captain. Like they’re hiding something. We should interrogate the crew to find out.”", [
    to(N("I agree. Take the crew below one at a time and find out what they know.", [], ""), "gibbons"),
    fight(N("You’re being paranoid. Let’s get out of here.", ["Caution"], ""), SETTLE),
  ], { prepare: { ships: [{ cls: "Schooner", role: "Trade", flag: "Avalon", level: 1, captain: "Horatio Gibbons" }] }, steps: { gibbons: {
    setup: "[Quartermaster] returns shortly and pulls you aside. “I was right. That man with the mustache is Horatio Gibbons. He owns a large plantation near Wilmington, and he’s apparently close to the Governor. We could use this to our advantage.”",
    choices: [
      // Hidden until Wilmington is in the game (pin: his ransom quest).
      fight(N("Take him for ransom.", ["Plunder"], "Mr. Gibbons protests, but your men haul him aboard the [Ship Name]. His crew, however, don’t seem too broken up about it.", [tag("Holding Horatio Gibbons")], { shows: { test: { flag: "wilmington_open" } } }), SETTLE),
      N("Apologize profusely and let him go without taking anything.", ["Honor"], "Mr. Gibbons seems surprised, but grateful. “I’ll be sure to put in a good word for you when I get home.”", [{ standing: "avalon", delta: 5 }, tag("Spared Horatio Gibbons")]),
      fight(N("No special treatment—take what you can and let her go.", ["Order"], ""), SETTLE),
      fight(N("Plantation owners are scum—make him walk the plank.", ["Cruelty", "Defiance"], "Your crew laugh as you make the portly gentleman walk the plank with a cannonball tied to his ankle, blubbering a pathetic plea for mercy. Even his own crew watch on, looking slightly amused. With a poke of your sword, he flails his arms comically and falls off the plank, disappearing into the murky sea below.",
        [{ dread: 3 }, m(3), { standing: "avalon", delta: -10 }, { heatZone: 5 }, tag("Killed Horatio Gibbons")]), SETTLE),
    ] } } });

  // ---- A Thief in the Cabin ----
  var LENIENT = { breachIf: "lenient" }, GONE = { itemGone: true }, BACK = { itemBack: true };
  // What to do with a man who swears he didn't: the same three, however Jeffrey got there.
  var verdict = function () {
    return [
      N("There’s only one thing to do with a thief. Throw him over the side.", ["Cruelty"], "Your crew watch as you drag Jeffrey out of your cabin with tears in his eyes. He doesn’t stop protesting as you pass down your summary judgement and toss him into the murky water below. Your crew begin to grumble, until you break open Jeffrey’s locker and find the [item] inside. Problem solved.", [{ crewLost: 1 }, { dread: 3 }, BACK]),
      N("You’re certain it was him. Lash him until he tells you where he’s hidden the [item].", ["Order"], "Jeffrey takes his lashing with tears in his eyes as the other hands watch on. Twenty lashes in, he finally confesses. The crew break open his locker to find the [item] inside.", [BACK, m(-2)], LENIENT),
      N("You can’t prove anything. Let him go.", ["Mercy"], "Jeffrey thanks you profusely and runs off. You keep a closer eye on him from then on.", [GONE]),
    ];
  };
  var ONE_BY_ONE = "You take the hands into your cabin one by one and ask each of them a few pointed questions.";
  var thief = major("C06", "A Thief in the Cabin", "crew", 2, { once: true, test: { spareItem: true } },
    "You seem to have misplaced your [full item name]. You search for nearly an hour but {it’s|they’re} nowhere to be found in your cabin.\n\nYou swear you left {it|them} right over there last night. A thought crosses your mind—perhaps someone snuck in and took {it|them}.", [
    to(to(R("Question the crew.", ["Read People", 2], ["Order"],
      [ONE_BY_ONE], [ONE_BY_ONE],
      [ONE_BY_ONE + "\n\nEveryone has an alibi, with witnesses. If the crew are covering for the culprit, they give no indication. You’ll never know what happened to the [item].", GONE, m(-2)]), "confessed", "clean"), "suspected", "partial"),
    to(R("Gather the crew and threaten them with collective punishment unless the item turns up.", ["Intimidate", 2], ["Cruelty"],
      ["The [item] {is|are} in your cabin by the following morning, right where you left {it|them}.", BACK, m(-2)], [""],
      ["The crew don’t hand over the culprit, if there is one. You work them hard for days afterward, but you’ll never find out what happened to the [item].", GONE, m(-5)]), "accused", "partial"),
    N("You must have made a mistake. {It|They} will turn up eventually.", ["Caution"], "You never see the [item] again.", [GONE]),
  ], { prepare: { item: true }, steps: {
    confessed: { setup: "Several of your men mention having seen one of the newer hands, a bug-eyed young man named Jeffrey, on deck the previous night, even though he wasn’t on duty. Once you’ve got him in your cabin, you press Jeffrey hard, until he confesses to stealing the [item] and begins sobbing loudly.", choices: [
      N("Keelhaul him—stealing from the captain is a grave crime.", ["Cruelty"], "Poor Jeffrey doesn’t stop crying as you tie him up and drop him off the side of the ship. You have him repeatedly dragged from one side of the sharp, barnacle-encrusted hull to the other. He doesn’t survive.", [BACK, { crewLost: 1 }, { dread: 3 }, { pressure: -1 }, m(-3)], LENIENT),
      N("Give him the customary punishment of twenty lashes.", ["Order"], "Jeffrey takes his lashing with tears in his eyes as the other hands watch on. The crew seem to agree that the sentence was fair.", [BACK], LENIENT),
      N("Let him off with a warning.", ["Mercy"], "Jeffrey quietly returns the [item] without a word and the incident is forgotten. From then on, Jeffrey seems to work harder than the other hands. You hear later that some of the crew think you let him off too easy.", [BACK, { raise: 1 }, m(-3)]),
    ] },
    suspected: { setup: "Several of your men mention having seen one of the newer hands, a bug-eyed young man named Jeffrey, on deck the previous night, even though he wasn’t on duty. Once you’ve got him in your cabin, you press him hard, but he doesn’t relent. He swears he came up on deck because he was feeling a bit ill.", choices: verdict() },
    accused: { setup: "After much discussion, the crew turn over one of the newer hands, a bug-eyed young man named Jeffrey, who they claim to be the culprit. As you interrogate him in your cabin, Jeffrey desperately maintains his innocence with tears in his eyes.", choices: verdict() },
  } });

  // ---- The Stowaway ----
  var stowaway = major("C07", "The Stowaway", "crew", 4, { once: true, test: { fromPort: true } },
    "A few days after leaving port, you hear a commotion below decks. Shortly after, the crew haul an emaciated young boy up on deck. He doesn’t look older than twelve, and has open sores covering his face.\n\n“A stowaway,” one of the hands explains. “Must have snuck on before we left port.”\n\n“Please, sir!” the pale boy replies. “I ain’t took nothing, honest. Only two apples, that’s all. I was so hungry.”", [
    N("Perfect. I’m in need of a cabin boy.", ["Generosity"], "The boy smiles a wide grin. “I’ll work hard, I promise!” Your first order for him is to eat a full meal and get those sores checked out.", [m(3), tag("Cabin Boy, welcomed")]),
    N("No freeloaders here, boy. Get to work.", ["Order"], "The boy nods dutifully and salutes you. “Yes, sir.” [Quartermaster] sighs and gives him a few tasks to do.", [tag("Cabin Boy, put to work")]),
    N("You can stay for now, but you’re off the ship at the next port.", ["Mercy"], "The boy nods and casts his eyes downward. “I understand. I’ll stay out of the way.”", [m(1), { arrival: "The stowaway you found quietly slips away into town, never to be seen again." }]),
    N("We have no need of him. Throw him overboard.", ["Cruelty"], "The boy wriggles and screams as you toss his nearly weightless body into the sea. You watch as he swims to a nearby wooded island. He’s not your problem anymore.", [m(-5), tag("Stowaway’s Revenge")]),
  ]);

  // ---- The Captain's Fine Coat: the first voyage after he buys clothes ----
  var coat = major("C17", "The Captain’s Fine Coat", "crew", 0, { test: { flag: "newClothes" } },
    "As you walk the deck, you overhear an argument among several of your hands. It seems to be about your new clothes.\n\n“He looks like a pompous ass,” one says.\n\n“I wish I had [an item] like {that|those},” insists another.\n\nThe conversation stops when they catch you eavesdropping.", [
    N("You could all stand to be a bit more fashionable. Consider this an order to buy yourselves some new clothes.", ["Generosity"], "PLACEHOLDER: The argument about your clothes turns into an argument about theirs, and it lasts until the next port.", [{ crewGold: 100 }, m(5)], { cost: { purse: 100 } }),
    R("If I hear anyone insulting my choice of attire again, I’ll have him keelhauled. Understood?", ["Intimidate", 1], ["Cruelty"],
      ["The men nod and quickly scatter."],
      ["They nod and scatter, and go quiet whenever you walk past for the rest of the day.", m(-2)],
      ["They nod and scatter. A moment later, you hear somebody laughing.", m(-3)]),
    to(N("I’d like to know who called me a “pompous ass.”", [], ""), "who"),
    N("You’re entitled to your opinions. Carry on.", ["Honor"], "The men breathe out all at once as you walk away.", [m(2)]),
  ], { forced: true, prepare: { clothes: true }, steps: { who: { setup: "The men exchange a sideways glance. “Sorry, Captain, I didn’t mean it,” the offending hand confesses.", choices: [
    N("Hit him, hard.", ["Defiance"], "He falls backward onto the deck, cupping his bloody nose. The other hands stifle a laugh.", [m(2)]),
    N("You’ve just earned yourself ten lashes.", ["Order"], "He takes his punishment without a word.", [m(-3)], LENIENT),
    N("Let him off with a warning.", ["Mercy"], "You give him a stern look and walk off. He seems to work harder from then on.", [{ raise: 1 }]),
  ] } } });

  // ---- Turtle Island ----
  var turtles = major("H08", "Turtle Island", "health", 3, { zone: "south" },
    "As you sail past a small, wooded island, you spot a large group of sea turtles floating lazily off the starboard bow.\n\n“Seems like the turtles like it here,” says [Quartermaster]. “Must be hundreds of them. We could anchor here for a while and do some hunting. I’m sure the men would enjoy it.”", [
    N("Good idea. The men could do with a rest.", ["Revelry"], "You spend several days on the island, relaxing and eating turtle. The men seem rejuvenated, and you’ve got barrels of the meat to carry away.", [{ prov: 1 }, m(10)], { needsAp: 1, spendAp: 1 }),
    N("We can hunt for a day, but then we sail on.", ["Order"], "The men spend the rest of the day hunting turtles. You eat well that evening.", [{ prov: 0.5 }, m(2)]),
    N("We don’t have time for this. Back to your posts.", ["Caution"], "The men grumble, but you sail on.", [m(-3)]),
  ]);

  // ---- The Castaway ----
  // REMINDER (the handoff, pin): once Nassau or St. Augustine is live, "the next port" goes back to "the next Frisian port".
  var castaway = major("D01", "The Castaway", "discovery", 4, { once: true },
    "As you sail past a lonely spit of sand, your lookout spots a thin, bearded man waving his arms desperately.", [
    to(N("Let’s pick him up. We’d want someone to do the same for us.", [], ""), "aboard"),
    N("Sail away.", ["Caution"], "You leave the man behind to his fate.", [m(-2)]),
  ], { steps: { aboard: {
    setup: ["You send a boat to fetch the man and bring him aboard. He introduces himself as Abelard, and claims to have been a sailor on a Frisian warship that was lost in a storm.", { when: { flag: "bottle_plea" }, text: "\n\n“You got my letter,” he says, and starts to cry." }],
    choices: [
      N("Interrogate him. What does he know about the Frisians’ plans?", ["Order"], "He tells you everything he knows. In exchange, he asks to be let off at the next port.", [{ rumor: "B" }, { arrival: "Abelard, the castaway, disappears into town. You don’t see him again." }]),
      N("Feed him a meal and offer to drop him off at the next port.", ["Mercy"], "He eats hungrily, and doesn’t stop thanking you.", [{ arrival: "Abelard, the castaway, disappears into town. He returns a while later with a pouch of gold to thank you.", potThen: 150 }]),
      N("Accept him onto your crew.", ["Generosity"], "After a meal and a good night’s sleep, he gets to work. He clearly knows his way around a ship, and quickly fits in with the crew.", [{ join: 1, tier: "Veteran" }], { needsBerth: true }),
    ] } } });

  // ---- The Drowned Man's Letter (its sale to Maelis waits for Nassau: the flag maelis_letter) ----
  var letter = major("D08", "The Drowned Man’s Letter", "discovery", 4, { once: true },
    "Your crew fish a waterlogged corpse out of the sea. As you inspect his body, one of the hands finds an oilskin envelope in his coat pocket, with a folded letter inside. It’s addressed to Maelis Van Helsing, and details the route that a heavily-laden merchantman is planning to take through the Bahama Channel.", [
    N("Keep it, and tell nobody.", ["Deceit"], "You fold the letter into your own coat. As far as the crew know, the water ruined it.", [{ richPrize: true }, { flag: "maelis_letter" }]),
    N("Read the letter out to the crew.", ["Plunder"], "By the time you reach the end, they’re already arguing about how to spend it.", [{ richPrize: true }, m(3)]),
    N("Put it back in his pocket, and him back in the sea.", ["Faith"], "A few of the men take off their hats. Whatever he was carrying, he can keep it.", [m(1)]),
  ]);

  // ---- The Empty Ship (spooky) ----
  var SEARCH = { text: "You pull up alongside the abandoned ship and your crew carefully make their way aboard, weapons drawn.\n\nA thorough search turns up no signs of life, save for a handful of emaciated rats that have eaten through the last of her provisions. Her hold does contain, however, [find], which your crew carry back aboard your ship.\n\nNot one of your men will agree to sail her, so you cut the lines and let the ghost ship drift away. Your crew appear nervous for days afterward.",
    fx: [{ find: true }, { when: { not: { voice: "Devout" } }, morale: -2 }, { when: { voice: "Devout" }, morale: -1 }] };
  var search = function (label, approval) { return { label: label, approval: approval, result: SEARCH }; };
  var empty = major("D05", "The Empty Ship", "uncanny", 3, { once: true, outlookMult: { Unsettled: 2, Foul: 2 } },
    ["It’s a grey, overcast day when the lookout spots a set of sails on the horizon. She’s a merchantman, flying an unfamiliar flag of deep purple, with a golden cross.\n\nAs you peer through your spyglass, you don’t detect any sign of movement on deck.\n\n“She could be a ghost ship,” [Quartermaster] says when you share your observation. “A ship with nobody aboard. Some men say they’re cursed.",
      { when: { qm: "warm" }, text: " I pity the poor souls who crewed them.”" }, { when: { qm: "neutral" }, text: " I can’t say I disagree.”" }, { when: { qm: "cold" }, text: " An easy prize for anyone brave enough.”" }], [
    search("Change course to investigate further.", ["Risk"]),
    search("Let’s see if there’s anything on board we could take.", ["Plunder"]),
    search("We should search her for survivors.", ["Mercy"]),
    { label: "Steer clear.", approval: ["Caution", "Faith"], result: { text: ["You keep your course as the mysterious ship drifts into the distance.",
      { when: { voice: "Superstitious" }, text: " [Officer:Superstitious] thanks you later, informing you that boarding a ghost ship invites bad luck." },
      { when: { voice: "Devout", not: { voice: "Superstitious" } }, text: " [Officer:Devout] thanks you later, informing you that boarding a ghost ship invites demonic spirits." }],
      fx: [{ voice: "Superstitious", points: 1 }, { voice: "Devout", points: 1 }] } },
  ], { prepare: { find: { bulk: [5, 10], fine: [2, 6] } } });

  // ---- The Captive (spooky): in the middle of a hunt, after a boarding ----
  var VANISHED = ["\n\nIt’s as if she vanished into thin air.\n\nHowever, when you return to the corner where she had been sitting, you notice a small object, tucked away behind ", { when: { mem: "cabin" }, text: "your bookshelf" }, { when: { notMem: "cabin" }, text: "a barrel" },
    ". It’s a small comb, as smooth as ivory, but iridescent like a pearl.\n\nYou ask every member of your crew, but nobody else seems to have heard the scream. Only you. Your crew are unsettled for a while afterward, and some whisper that the ship was haunted by a banshee. Others whisper that it’s not the ship that’s haunted, only you.",
    { when: { voice: "Superstitious" }, text: " Whatever the case, [Officer:Superstitious] avoids you like the plague for days." }];
  var GONE_FX = [{ when: { not: { voice: "Devout" } }, morale: -5 }, { when: { voice: "Devout" }, morale: -2 }, { voice: "Superstitious", points: -1 }, { item: "Pearl Comb" },
    { rumorLine: "“They say there’s a banshee aboard the [Ship Name]. One scream in the night, and only the captain heard it.”", rumorId: "banshee", rumorFrom: "your own crew" }];
  var gone = function (label, text) { return { label: label, approval: [], result: { text: [].concat(text, VANISHED), fx: GONE_FX } }; };
  var LATER = " You’ll get back to her later. There’s still the other ship to deal with.";
  var captive = major("S12", "The Captive", "uncanny", 0, { once: true },
    "As your crew sweep the hold, you hear a call from down below. “Captain! You should come down here!”\n\nYou quickly descend below deck and spot your crew gathered round an open door. They part as you push your way to the door.\n\nInside, sitting against the back wall of a small closet and hugging her knees, is a woman with long, ragged black hair, wearing a stained white dress. She’s pale and emaciated, and she doesn’t look up.", [
    ask("Ask what she’s doing here.", "She doesn’t respond."),
    { label: "Offer her some food.", info: true, approval: [], result: { text: "You pull out a piece of hardtack and she grabs it with a skeletal hand. She begins to eat it silently.", mem: "fed" } },
    Object.assign(R("Take a closer look.", ["Ghost Sense", 2], [],
      ["You peer at the strange woman and sense that there’s something deeply unnatural about her. Her nails are long and clawlike, and the once-elegant dress hangs oddly around her bony shoulders."],
      ["There’s something very strange about this woman. It seems like she’s been on this ship for a long time. You can only imagine the horrors she’s been through."],
      ["The poor woman is clearly starving. Her skeletal visage is frightening, but you imagine she’ll look quite different after a week of food and water, and perhaps a bath and a haircut."]), { info: true }),
    N("Leave her be—something seems off about her.", ["Caution"], "You close the door and tell your crew to keep searching the hold. Her fate will be the same as the crew’s."),
    to(N("Bring her above deck.", ["Mercy"], ""), "deck"),
  ], { steps: {
    deck: { setup: ["You gently grab her arm, and she doesn’t resist. As you help her to her feet, you discover that she’s light as a feather, which you attribute to her obvious malnutrition.", { when: { mem: "fed" }, text: " She continues nibbling quietly on the hardtack you gave her." },
      "\n\nYou slowly lead her, stooped and shuffling, above deck, her long hair dragging on the floor. You hear the murmurs from your men as you lead her across the deck, and one of the captured crew, an old, toothless man, begins to laugh. He refuses to tell you what he finds funny."], choices: [
      Object.assign(ask("Interrogate the crew of the captured [ship type].", "None of the crew say a word about the woman, no matter how much you beat them. With each strike, the old man simply laughs harder. For her part, the strange woman stands to the side as your crew gawk. She remains dead silent."), { approval: ["Cruelty"] }),
      { label: "Take her to your cabin.", approval: [], result: { mem: "cabin", text: "She lets you take her into your cabin, and when you let go of her arm, she scrambles to the corner and sits down, hugging her knees exactly as she had in the much smaller closet you found her in." + LATER, fx: [{ captive: "cabin" }] } },
      { label: "Stash her in the [Ship Name]’s hold.", approval: [], result: { text: "She doesn’t protest as you lead her down into your own hold. When you release her arm, she scrambles to the far wall and sits down, hugging her knees exactly as she had in the much smaller closet you found her in." + LATER, fx: [{ captive: "hold" }] } },
    ] },
    night: { setup: ["Having decided what to do with the other ship and its crew, you return to the woman in your [place]. You and your crew make every attempt to get a word out of her, but she remains silent as the grave. She’ll only react when offered food or water, which she’ll grab and consume slowly without looking at the hand that gave it to her. Eventually, as the sun goes down, you give up and head to sleep.\n\nAs you sleep, a long, bone-chilling screech suddenly cuts into your ears like a jagged knife. You jolt awake and",
      { when: { mem: "cabin" }, text: ", seeing that the woman is no longer sitting in her corner," },
      " run out onto the deck, in the direction the sound came from.\n\nInstead of finding the strange woman on deck, however, you see only [Quartermaster] taking the night’s watch, leaning on the railing, gazing out at the sea. {qm.He} turns and immediately appears concerned. “Are you alright, Captain?”"], choices: [
      ask("Did you hear that?", "“Hear what?” {qm.he} replies, confused."),
      ask("Where did she go?", ["“Who? That woman we found? I thought she was in ", { when: { mem: "cabin" }, text: "your cabin.”" }, { when: { notMem: "cabin" }, text: "the hold.”" }]),
      ask("I heard someone scream.", [{ when: { qm: "warm" }, text: "“Sorry, Captain, I didn’t hear anything. Probably just a bad dream.”" }, { when: { qm: "neutral" }, text: "“If someone screamed, I certainly didn’t hear it.”" }, { when: { qm: "cold" }, text: "“I didn’t hear anything. Maybe you’re just going crazy.”" }]),
      gone("We need to find that woman.", ["[Quartermaster] agrees", { when: { qm: "cold" }, text: ", with a roll of {qm.his} eyes," }, " and you both scour every corner of the ship for nearly an hour. There’s no sign of her."]),
      gone("Uh, never mind.", "You return to your cabin and fall into a fitful sleep. When you awake the next day, the woman is gone. You and your crew scour the ship for the better part of an hour, but there’s no sign of her."),
    ] },
  } });

  D.written.push(stragglers, yacht, thief, stowaway, coat, turtles, castaway, letter, empty, captive);

  D.CAPTIVE_CHANCE = 0.05;     // after a boarding, once a game
  D.CABIN_BOY_SEASONS = 8;     // two years, and he signs on as an Able hand
  // An item's short name, where its last word won't do ("the longsword").
  D.nouns = {
    "Distinguished Quizzing Glass": "quizzing glass", "Silver Pocket Watch": "pocket watch", "Jeweled Pocket Watch": "pocket watch", "Cat-o'-Nine-Tails": "whip", "Slow-Match Beard": "false beard", "Gold Tooth": "gold tooth",
    "Clay Pipe": "pipe", "Bosun's Pipe": "pipe", "Raider's Greataxe": "greataxe", "Stone-Headed War Club": "war club", "Deerskin Hunting Shirt": "shirt", "Hip Flask": "flask", "Surgeon's Bag": "bag", "Forger's Kit": "forging kit", "Engraver's Seal Matrices": "seals",
    "The Mariner's Guide to the Winds": "book", "Prayer Book": "prayer book", "Map of the Gold Coast": "map", "Van Huyt's Island Landscape": "painting", "Portrait of Poppo von Rackel": "portrait", "Gilded Icon": "icon", "Diving Barrel": "diving barrel", "Ship's Fiddle": "fiddle",
    "Boarding Axe": "axe", "Loaded Dice": "dice", "Medicine Pouch": "pouch",
  };
  D.oneOf = []; // nouns that end in -s and are still one thing
})();
