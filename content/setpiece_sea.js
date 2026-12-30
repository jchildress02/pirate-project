/* Pirate Chronicle — the scripted setpiece sea battle: numbers, cards and
 * lines (§21.17; the Rearguard Sea Battle appendix S1-S19 and §2, with the
 * author's final card text; Milestone 10, PR 4). Ported from the Rearguard
 * sea battle bench (December 13). Numbers are placeholders (the Tuning
 * Table's Rearguard block). [Quartermaster] and [Brother] are filled in at
 * play. SCN_DEFAULTS is the bench's own test scenario (Developer only).
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});
  PC.data = PC.data || {};
  var D = (PC.data.seaScript = {});

  D.NUM = {
    windowRound: 6, stormRound: 4, frigate1: 3, frigate2: 5, pressurePer: 1, pressureCap: 2,
    windowBonus: 2, resoluteDR: 3, resoluteGuns: 56, stormDmg: 0.5, tpBonus: 2, tpFloor: 0.5,
    rsRating: 3, rsGunnery: 2, rsResolve: 4,
  };
  D.SCN_DEFAULTS = {
    mode: "1A", ship: "Sloop", crew: 30, seamanship: 2, trManeuver: 1, trOutrun: 1, trRide: 0,
    gunsLevel: 1, navigator: false, freddy: false, brother: false, shoals: "clean", seed: "",
  };

  // Card and line text: the defaults are the examples in the Rearguard card text doc.
  D.CARDS = {
    rgOpen: { title: "Into the Teeth", trigger: "Round 1, before the first Position", effect: "None. The Quartermaster's warning against boarding.",
      text: "[Quartermaster] grabs you by the shoulder and points portside. \"Two royal sloops, Captain, and they're closing fast. We should try to keep our distance.\"",
      buttons: [{ label: "Understood.", after: "" }], variants: { freddy: "Freddy spits his cigar over the rail. \"Time for a good fight. Looking forward to it.\"" } },
    rgStorm: { title: "The Storm Breaks", trigger: "Start of round 4 (both 1A and 1B)", effect: "Rough to Storm: every gun hit halved both ways, firearms -1, breaking away rolls Ride Out Storm.",
      text: "As the squall intensifies, waves break over the bow and your gunners struggle to keep their feet.",
      buttons: [{ label: "Hold on.", after: "" }], variants: { brother: "[Brother] ties a rope around his waist and hangs on to the railing with white knuckles." } },
    rgFrigate1: { title: "A Frigate", trigger: "Start of round 3", effect: "Position -1 from now on.",
      text: "Behind the sloops, a bigger set of sails emerges from the pouring rain. A frigate, and she's closing fast.",
      buttons: [{ label: "Keep your distance.", after: "" }], variants: {} },
    rgFrigate2: { title: "Another Frigate", trigger: "Start of round 5", effect: "Position -2 in all.",
      text: "A second frigate looms up behind the first. The distance between you is shrinking fast.",
      buttons: [{ label: "Not much longer.", after: "" }], variants: {} },
    rgBreak: { title: "Twopenny Breaks Away", trigger: "Start of round 6", effect: "The window: +2 to break away this round. Twopenny escapes; his royal sloop, if still in the fight, backs the duel against you.",
      text: "Twopenny's two-coin flag dips twice, the signal. His sloop turns south and disappears into the squall. Now's your chance.",
      // The first button makes the run itself (ruled December 30, 2026: Playtest Pins 0.14, L-1).
      buttons: [{ label: "Break off and run", after: "", run: true }, { label: "Stay and fight", after: "", note: "you can still run later, at worse odds" }],
      variants: { turns: "The royal sloop he was engaged with swings around and begins heading straight for you.", freddy: "\"There goes the little man,\" Freddy laughs, blood pouring down his face from a fresh wound." } },
    rgResolute: { title: "The Resolute", trigger: "Start of round 7, if you're still in the fight", effect: "From now on she fires at the start of each round: Maneuver DR 3 (no Handling). Clean miss, partial near miss, setback a light hit (7 HP in the Storm) and 1-3 hands.",
      text: "The rain parts for a moment and you spot the colossal ship of the line closing the distance, her gunports open and ready to fire.",
      buttons: [{ label: "Brace yourselves!", after: "" }], variants: {} },
    rgFreddy: { title: "Freddy Wants a Fight", trigger: "Freddy aboard, round 2's Decision", effect: "1: Board her now, Freddy +1 on the first clash. 2: nothing.",
      text: "Freddy chews on his cigar, twirling his cutlass between his fingers. \"Get me in close. I'll cut 'em all down.\"",
      buttons: [{ label: "Let Freddy lead the boarding party.", after: "Freddy grins around his cigar and heads for the railing, cutlass in hand." },
                { label: "We'll keep our distance.", after: "Freddy shrugs. \"May not have a choice, with how quickly they're closing.\"" }], variants: {} },
    rgBrother: { title: "Your Brother", trigger: "Brother aboard, the first heavy hit on your ship", effect: "None.",
      text: "A ball smashes through the rail and [Brother] hits the deck. A moment later he's back on his feet, wide-eyed with his head on a swivel. A close call.",
      buttons: [{ label: "Carry on.", after: "" }], variants: {} },
    rgLeave: { title: "Leave Twopenny?", trigger: "You pick Flee before the window", effect: "Leave him: the flee goes ahead (fled early if it works). Stay: back to the Decision.",
      text: "[Quartermaster] frowns. \"If we run now, Twopenny's on his own. They'll tear him to shreds.\"",
      buttons: [{ label: "Leave him.", after: "" }, { label: "We stay.", after: "" }], variants: {} },
    rgBoardWarn: { title: "Tangled Up", trigger: "You pick Board her before the window", effect: "Board anyway, or back to the Decision.",
      text: "\"Captain, we can't get tangled up with her now! Those warships are getting too close!\"",
      buttons: [{ label: "Board anyway.", after: "" }, { label: "Stay clear.", after: "" }], variants: {} },
  };
  D.LINES = {
    windRises: "A strong gust fills your sails and the rain starts coming down sideways.",
    keep: "You keep the wind and the range. Their shots fall short.",
    longRange: "You can't shake them, but you manage to keep your distance.",
    caught: "They've got the wind on you, and they're closing fast.",
    resMiss: "A broadside from the massive ship of the line drops well short of you, the cannonballs disappearing into the green waves.",
    resNear: "The ship of the line fires a full broadside that screams overhead and rips through your rigging, but misses the hull.",
    resHit: "A broadside from the ship of the line screams across the deck, and you watch as several of your hands are torn to shreds.",
    rsStrikes: "Her colors come down. There's no time to take her, so you leave her tossing in the swells.",
    rsSinks: "The sloop rolls over in the heavy seas and disappears beneath the waves.",
    tpClean: "Twopenny's guns rake the enemy's bow, and you see the silhouettes of several men going over the side.",
    tpSetback: "A broadside rips through Twopenny's rigging, but the valiant sloop keeps going.",
    b1First: "The two sloops are on you before you're clear of the shoals, and their first broadside crashes into your stern.",
    b1Open: "The two royal sloops split up to come at you from either side.",
    b1LeadFalls: "With the other sloop in the pair gone, the other takes in her sail and opens up the distance.",
    freddyCaught: "Freddy leaps over the side. That's the last you see of him.",
    brotherCaught: "[Brother] is shackled beside you. \"Well, at least we'll hang together, brother.\"",
  };
  // Switching targets (S13): the bench's placeholder line, now the game's.
  D.LINES.switchTarget = "You swing around to go after the sloop that's been hounding Twopenny.";
  // The end-of-battle screen (S12; M10 PR 4). The author's
  // lines (Fill-In Sheet Part 4): the scene after the battle
  // (PR 5's storm, the cells at Norfolk) tells the rest.
  D.OUTCOMES = {
    escaped: { title: "Clear of the Fleet", text: "The storm swallows you whole. When it spits you out, your [Ship or Fleet] is alone at sea." },
    fledEarly: { title: "You Left Him", text: "You turn and flee at full sail, leaving Twopenny to his fate. Nobody aboard says a word about it, but the men seem to speak more quietly when you're around." },
    won: { title: "Clear of the Fleet", text: "The last warship falls away behind you as the storm engulfs you." },
    struck: { title: "Colors Down", text: "There's nothing left to fight with. Defeated, your colors come down and the warships close in." },
    died: { title: "Killed in Battle" }, // the text is huntLines.gameOver.died
    sunk: { title: "Under", text: "Your ship is swallowed by the sea and brings your crew down with her. You manage to grab a piece of driftwood and stay afloat before the navy fishes you out and claps you in irons." },
  };
})();
