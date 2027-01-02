/* Voyage events that can end in a battle (build 0.17, PR 5): the ships met at sea
 * from Voyage Event Records Part 3, and The Rendezvous and The French Treasure Fleet
 * from Part 2. The words are the author's; lines marked PLACEHOLDER aren't. The
 * shorthand is content/voyage_minor.js's; what a `fight` can say is listed in
 * js/voyage_events.js ("Battles from an event").
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {}), D = PC.data.voyageEvents, R = D.make.R, N = D.make.N, E = D.make.E;

  function fight(choice, outcome, f) { (outcome === "result" ? choice.result : choice[outcome]).fight = f; return choice; }
  var HALF = { prov: -0.5 }, m = function (n) { return { morale: n }; }, hull = function (p) { return { hullPct: -p / 100 }; };
  var STORMY = { shows: { test: { outlook: ["Unsettled", "Foul"] } } };

  // ---- Running for the storm: a hunter's card and a navy ship's ----
  function stormClouds(approval, f) {
    return fight(R("Run for the storm clouds.", ["Ride Out Storm", 3], approval,
      ["The rain closes behind you like a curtain. When it lifts, the sea is empty."],
      ["You lose her in the rain, along with a good piece of your rail.", hull(10)],
      ["You come out the other side of the rain, and the other ship is still on your tail."], STORMY), "setback", f);
  }
  // Pirate Hunter Closing comes from the encounter check, never the general pool (weight 0).
  var hunter = E("S02", "Pirate Hunter Closing", "ships", 0, {},
    "She isn't flying a merchant's colors, and she isn't sailing like a merchant either. Every time you change course, so does she.\n\n[Quartermaster] lowers the spyglass. \"I'd say she's here for us, Captain.\"", [
    stormClouds(["Risk", "Retreat"], { hunter: true, storm: true }),
    fight(N("Turn and fight her.", ["Defiance"], ""), "result", { hunter: true }),
  ], { cooldown: 0 });

  var NAVY = { ships: [{ warship: true, flag: "zone" }] };
  var navy = E("S03", "Navy Ship Bears Down", "ships", 6, { test: { zoneHeat: 50 } },
    "She's big and well-armed, and she's turning toward you. A gun goes off, and a cannonball drops into the sea well ahead of your bow: a warning shot.", [
    fight(R("Stop and talk your way out of it.", ["Bluff & Disguise", 3, { drIf: { test: { zoneHeat: 70 }, dr: 4 } }], ["Deceit"],
      ["A young lieutenant looks over your papers and wishes you a pleasant voyage."],
      ["A young lieutenant looks over your papers. He doesn't believe a word of what you’re saying, but he does believe in gold.", { toll: 100 }],
      ["A young lieutenant looks over your papers. He asks you to wait right there while he fetches a few marines from his ship."]), "setback", NAVY),
    fight(R("Run for it.", ["Outrun", 3], ["Retreat"],
      ["She's big, but she's slow. By sunset she's a speck on the horizon, before you lose her entirely."],
      ["She puts a few holes in your stern before you're out of range.", hull(10)],
      ["She keeps on you all afternoon, then closes in."]), "setback", NAVY),
    stormClouds(["Risk"], Object.assign({ storm: true }, NAVY)),
    fight(N("Run out the guns.", ["Defiance"], "She turns to fight."), "result", NAVY),
  ]);

  var wolves = function (n) { return { ships: [{ cls: "Sloop", role: "Raider", flag: "Pirate", n: n }] }; };
  var pack = E("S09", "Wolf Pack", "ships", 8, { zone: "south", test: { wolves: true, minCargo: 10 } },
    "You spot a sloop flying a black flag at dawn, and another joins her by noon. They hang back just out of range, the way dogs follow a butcher's cart.\n\nThey can see how low you're sitting in the water.", [
    fight(fight(R("Turn around and run out the guns.", ["Intimidate", 2], ["Defiance"],
      ["You come about to face them, and they both remember somewhere else to be.", m(3)],
      ["One of them loses her nerve. The other is either very brave or very stupid."],
      ["They look at your guns. They look at each other. They do the math, and they like their odds."]), "partial", wolves(1)), "setback", wolves(2)),
    fight(R("Put out the lanterns and slip away at midnight.", ["Ship Concealment", 2], ["Caution"],
      ["In the morning, there's nobody behind you but gulls."],
      ["You lose them, then spend a day working out where you are.", HALF],
      ["Your crew make too much noise overnight, and you’re unable to lose them."]), "setback", wolves(2)),
    N("Throw some of the cargo over the side.", ["Retreat"], "They stop to fish it out of the water. You don't stay to watch.", [{ cargoLost: 0.2 }, m(-3)]),
  ]);

  // A merchantman with a pirate crew, already Close: 50-70% of her most hands, 70-100% of her guns (ruled January 2, 2027).
  var trick = function (x) { return Object.assign({ ships: [{ cls: "Merchantman", role: "Raider", flag: "Pirate", crew: [0.5, 0.7], guns: [0.7, 1], lootRole: "Trade" }], range: "close" }, x); };
  var colors = E("S10", "False Colors", "ships", 3, {},
    "A merchantman is sailing a little too close. Her captain waves. Her crew wave.\n\nThere are quite a lot of them for a merchant's crew, and none of them seem to be doing any work.", [
    fight(fight(R("Take a closer look at her.", ["Keep Watch", 2], ["Caution"],
      ["Under the fresh paint, you can just make out her gunports. You run out your own guns, and she turns away as if she's forgotten something at home.", m(2)],
      ["You spot the gunports just as they swing open."],
      ["She looks all right to you. Then her flag comes down, and a black one goes up."]), "partial", trick()), "setback", trick({ first: true })),
    fight(fight(fight(R("Wave back, and pretend you haven't noticed a thing.", ["Plan & Ambush", 2], ["Deceit", "Glory"],
      ["You wait until her men are lined up at the rail with their hooks in their hands. Then you open your own gunports all at once."],
      ["She opens her gunports, but you're ready for her."],
      ["She gets the jump on you and fires off a full broadside as she raises the black flag."]), "clean", trick({ shaken: 1 })), "partial", trick()), "setback", trick({ first: true })),
    N("Turn away, and keep turning away.", ["Retreat"], "She follows you for an hour, then gives up.", [HALF]),
  ]);

  // ---- The Rendezvous: two boardings, one after the other, and then what to do with the guns ----
  var LOST = { text: "You pull your men back and sail away empty-handed.", fx: [m(-5)] };
  var smugglers = function (then) { return { ships: [{ cls: "Sloop", role: "Hybrid", flag: "Frisia", crew: [8, 12], level: 1, hold: { "Crated muskets and pistols": 10, "Gunpowder": 15 }, contraband: true, neverRuns: true }], board: true, hold: true, clear: true, then: { won: then, lost: LOST } }; };
  var rendezvous = E("F06", "The Rendezvous", "world", 3, { once: true },
    "The lookout spots two Frisian-flagged sloops tethered together in the distance. As you get closer, you see through your spyglass that a battle is unfolding on the decks of both ships.\n\n“Those sloops are riding low in the water, Captain,” says [Quartermaster]. “They look like smuggling ships. And it doesn’t seem like things are going to plan.”", [
    fight(N("Capture both ships.", ["Risk", "Plunder"], "You pull your ship alongside the two sloops as the battle rages on both decks. As you do, the crews who were fighting each other all turn to fight you."), "result", smugglers({ fight: smugglers("won") })),
    N("Sail away.", ["Caution"], "You let the battle unfold. You don’t want to get in the middle of whatever that was."),
  ], { group: "M", steps: { won: {
    setup: "The holds of both ships are filled to the brim with crates of muskets and barrels of shot and powder.\n\nOne of the captured men says they were hired to smuggle the guns into Charleston. Another, from the crew of the other ship, swears there’s an officer in Norfolk who’ll pay twice as much and won’t ask questions.",
    choices: [
      fight(N("Confiscate the payload of both ships. You’ll decide what happens with the cargo.", ["Plunder"], ""), "result", { settle: "held", clear: true }),
      N("Let them continue on to Charleston.", ["Defiance"], "You let the half of the captured crew that insists the guns are intended for Charleston go, with both ships and their cargo. They promise to put in a good word with their buyer.", [{ revolution: 1 }]),
      N("Let them deliver the weapons to Norfolk.", ["Order"], "You let the half of the captured crew that wants to sell the guns in Norfolk go, with both ships and their cargo. They promise to put in a good word with the Admiralty.", [{ standing: "avalon", delta: 5 }]),
    ] } } });

  // ---- The French Treasure Fleet: three battles in a row; what's lost stays lost ----
  var FR = function (cls, n, x) { return Object.assign({ cls: cls, role: "War", flag: "France", n: n, neverRuns: true }, x); };
  var GALLEONS = function (n) { return FR("Galleon", n, { level: 4, lootRole: "Trade" }); };
  var against = function (ships, won) { return { ships: ships, clear: true, then: won ? { won: won } : {} }; };
  var onward = function (setup, next) {
    return { setup: setup, choices: [
      fight(N("PLACEHOLDER: Press on. There's more where that came from.", ["Risk", "Glory"], ""), "result", next),
      N("PLACEHOLDER: Break off, and keep what you've taken.", ["Caution"], "PLACEHOLDER: You turn away before their guns can find the range. Nobody aboard says you should have stayed."),
    ] };
  };
  var treasure = E("S21", "The French Treasure Fleet", "ships", 1, { once: true, seasons: ["Spring", "Summer"], test: { channel: true } },
    "The lookout spots several sets of sails on the horizon. Five large treasure galleons, from the looks of it, flying French flags, escorted by three frigates and several sloops.\n\n“If I didn’t know any better,” says [Quartermaster], “I’d say that’s the French treasure fleet, bound for Bordeaux. Won’t find many richer prizes than that. But her escort will fight us to the death, that’s for certain. It won’t be easy.”", [
    fight(N("Full sails! We’ll be rich by nightfall, boys.", ["Risk", "Glory"], "", [{ grudge: "France", n: 3 }], { warn: { title: "Attack the treasure fleet?", text: "PLACEHOLDER: Three frigates first, then five galleons with fifty guns apiece. They won't run, and they won't give up. If your ship is taken or sunk, so are you.", ok: "Attack" } }), "result", against([FR("Frigate", 3)], "escort_beaten")),
    N("That fleet is far too strong for us to take on. We’ll have to let it go.", ["Caution"], "PLACEHOLDER: The men line the rail and watch a fortune sail by, until the last of it is over the horizon.", [m(-1)]),
    N("Follow it and wait for them to break formation.", ["Risk"], "They never do, the well-drilled ships sailing close together on their way across the Atlantic. Too bad.", [], { shows: { test: { stat: ["Daring", 2] } }, needsAp: 1, spendAp: 1 }),
  ], { group: "M", steps: {
    escort_beaten: onward("PLACEHOLDER: The last of the frigates is out of the fight. Ahead of you the galleons crowd together, slow and heavy, and three of them turn their guns your way.", against([GALLEONS(3)], "galleons_beaten")),
    galleons_beaten: onward("PLACEHOLDER: Three galleons are yours. The last two are running for the open Atlantic with a sloop to guard them.", against([GALLEONS(2), FR("Sloop", 1)], null)),
  } });

  D.written.push(hunter, navy, pack, colors, rendezvous, treasure);
})();
