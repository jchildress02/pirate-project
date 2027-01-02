/* Imprisonment (§43): the numbers, the jails and every line. Every number
 * is a placeholder (the Tuning Table lists them); every line marked
 * PLACEHOLDER is the author's to write (the imprisonment scene records,
 * §43.15; PH28 of the Milestone 8 build plan).
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});
  PC.data = PC.data || {};

  PC.data.prison = {
    // ---- Numbers (§43.4-§43.6, §43.10, §43.13) ----
    CELL_AP: 3,                  // cell actions a season (§43.7)
    HELD_AP: 3,                  // Held: three actions lost (§43.4)
    TRIAL_AP: 3,                 // held three actions, then tried (§43.6)
    FINE_FEES: 4,                // a fine of 4× the port fee
    UNPAID_SENTENCE: 1,          // seasons, for a captain who's in for a fine he can't pay (ruled December 28, 2026: light)
    IMPOUND_AP: 6,               // cell actions before the Admiralty impounds his ship; never while Held (ruled December 28, 2026; the number is a DEFAULT)
    TRIAL_DR: { Imprisoned: 3, Condemned: 4 },
    SENTENCE: { Imprisoned: { partial: [1, 3], setback: [2, 5] }, Condemned: { partial: [4, 8] } },
    ACQUIT_STANDING: -5,         // Imprisoned, clean: freed with a fine and a Standing drop (DEFAULT: -5)
    CONFIDANT_BONUS: 1,
    JUDGE_TRAITS: { Merciful: -1, Forgiving: -1, Ruthless: 1, Vengeful: 1 }, // ±1 season (§43.6)
    INTERROGATION_DR: 2,         // Resist Interrogation (DEFAULT: §43.5 names no DR)
    TALK_FREELY: { free: 12, drop: 6 }, // secret points: 12+ walks free; 6-11 drops a tier
    CAPTURED_CREW: { min: 10, share: 0.25 }, // into the cell with the captain (§43.3)
    OUTSIDE_MORALE: -5,          // a season, while the crew wait in port (§43.10)
    CREW_LEAVE_MORALE: 15,       // below this (Mutinous) they sail without you (DEFAULT)
    MAROON_AP: 2,                // the stranded-rescue loop (§21.8)
    RESCUE_DR: 2,                // Persuade to be taken in tow (DEFAULT: §21.8 names no DR)
    RESCUE_PRICE_FEES: 2,        // a partial: they help for a price (DEFAULT: 2× the port fee; Haggle not built)
    CUTTER_PRICE: 1000,          // buy a cutter outright (§43.13)
    CUTTER_PROVISIONS: 4,        // lots aboard a new cutter (DEFAULT)
    SHABBY_HULL: 0.6,            // Work in town: a shabby cutter (DEFAULT: 60% hull)
    STEAL_DR: 2,                 // the urchin heist (DEFAULT: Light Fingers, DR 2)
    STEAL_HEAT: 5,
    FENCE_SHUT: [1, 2],          // seasons an exposed fence is shut (§30.12)

    // Who jails, and where (§43.2; D4 of the M8 build plan). Captors not
    // listed maroon the captain (§43.1).
    CAPTORS: {
      Avalon: { node: "norfolk", faction: "avalon" },
      Frisia: { node: "staugustine", faction: "frisia", releaseAt: "ocracoke" }, // a jail screen only until St. Augustine is built (D4b)
    },
    // The node jails (§43.14). Only the live ones and St. Augustine's
    // stand-in are listed.
    JAILS: {
      norfolk: { name: "The Admiralty House Cells", judge: "key", admiralty: true, guard: "Wealthy" },
      staugustine: { name: "The Castle Dungeon", judge: null, admiralty: false, guard: "Modest", standIn: true },
    },
    // Which NPCs may never speak for you at a trial (§43.6).
    NO_TESTIMONY: ["bobby"],

    // The Secrets tab (§30.12): the Slice's starter list, the live entries.
    SECRETS: {
      fence_bobby: { name: "Bobby Rats is your fence", size: "Small", penalty: "Bobby's fence shuts for 1-2 seasons.", fence: "bobby" },
    },
    SECRET_POINTS: { Small: 1, Medium: 3, Large: 6 },

    // ---- Imprisonment II (§43.7-§43.12; Milestone 8, PR 7) ----
    escape: {
      PLAN_DR: 2,               // the plans (DEFAULT: §43.7 names the checks, not their DRs)
      LOCK_DR_BARE: 4,          // Work the Lock without Lockpicks: "a hard check"
      CLOCK: 3,                 // segments (§43.8)
      POINTS_CAP: 3,
      CELLMATES: [2, 4],        // hands a Work the Cellmates recruits (DEFAULT; a third Veterans)
      BEAT1_DR: 1,              // the cell: the easiest check
      SNEAK_DR: 3,              // hard
      RUN_DR: 2,                // moderate
      GUARD_DR: { "Very poor": 1, "Poor": 1, "Modest": 2, "Wealthy": 3 }, // the fight, by the guard tier (node prosperity)
      HEAT: 10,                 // a successful escape (§43.9)
      CUTTER_GOLD: 50,          // "a little crew gold" aboard the stolen cutter (DEFAULT)
      FEVER: 0.15,              // jail fever a season (§43.7)
      RESCUE_MORALE: 70,        // the crew's rescue at the gallows (§43.12)
      lines: {
        plan: {
          study: { clean: "You learn the guards' rounds to the minute.", partial: "You learn a little of the guards' habits.", setback: "A guard catches you watching him." },
          lock: { clean: "The lock gives with a soft click. You leave it looking shut.", partial: "The lock nearly gives.", setback: "The pick snaps in the lock, and the noise brings a guard." },
          dog: { clean: "The dog licks your hand through the bars.", partial: "The dog stops growling, mostly.", setback: "The dog barks the whole jail awake." },
          grease: { clean: "The jailer pockets your coin and tells you what's upstairs.", partial: "The jailer takes the coin and says little.", setback: "The jailer takes your coin and laughs. Then he walks off." },
        },
        cellmatesCrew: "[number] of the men in the next cell will come with you, if you can get them out.",
        cellmatesOfficer: "[Name], a [Type] by trade, wants in on whatever you're planning.",
        beat1: { lock: "The cell door that you worked on swings open.", dog: "The dog wags its tail as you slip past.", watch: "You wait for the change of watch." },
        beat1Done: "You're out of the cell.",
        beat1Fail: "The door won't budge.",
        beat: {
          sneak: { clean: "You slip past unseen.", partial: "Someone shouts. Run!", setback: "A guard steps right into your path." },
          run: { clean: "You run, and nobody can catch you.", partial: "You make it, but not everyone does.", setback: "They cut you off." },
          fight: { clean: "You fight your way through.", partial: "You fight your way through, but it costs you.", setback: "A club catches you across the head." },
        },
        caught: "They drag you back to the cell.",
        escaped: "PLACEHOLDER: You're out, and the night swallows you.",
        ownShip: "Your ship is waiting. You cut her cable and slip out on the tide.",
        cutter: "You steal a cutter from the harbor and sail for [Place].",
        fever: "Jail fever runs through the cells.",
        freedom: {
          setup: "[Name] leans close. \"I know a way out of here, Captain. Trust me.\"",
          trust: "You nod your head, and [Name] puts his plan into motion.",
          wait: "[Name] seems disappointed, but doesn't press the matter further.",
          better: "[Name] nods. \"Your plan, then, Captain.\"",
        },
        captivity: {
          setup: "[Name] is pacing the cell, shouting at the walls.",
          calm: "You grab [Name] in a bear hug until he calms down.",
          calmFail: "You grab [Name] in a bear hug, but he continues shouting. He shuts up when the guards come down to investigate the noise.",
          shut: "[Name] stops sobbing and instead just whimpers softly for the next few hours.",
          knock: "You grab a loose chunk of brick and smash it over [Name]'s head. He hits the cold floor of the cell, unconscious. When he wakes up, he remains completely silent, huddled in the corner of the cell.",
        },
        twopenny: "That night, you hear a familiar voice at the window. It's Twopenny, with a rope and a grin.",
        crewRescue: "One by one, your crewmen push through the crowd. They cut you free and fight their way back to the docks.",
        keyReprieve: "A rider arrives at the last second and holds a letter aloft. You've been granted a reprieve.",
      },
    },

    lines: {
      // The ways in
      capturedSea: "Your ship is taken. They put you in irons with what's left of your crew.",
      // The way to the cells after a capture at sea (1-51). The author's (Fill-In Sheet 5, 12A).
      arrive: [
        "They throw you in the hold of the warship that defeated you, with what's left of your crew. For two days there's nothing but the dark, the bilge, and the groan of the hull.",
        "Then the hatch opens, and you're in the naval town of Norfolk. Marines march you and your crew up from the wharf in chains while a crowd gathers to jeer. They take you down a stone staircase beneath the Admiralty House, and a cell door slams shut behind you.",
      ],
      arriveElsewhere: "Then the hatch opens. They march you up from the wharf in chains, and a cell door slams shut behind you.",
      capturedPort: "The soldiers march you off to the cells.",
      marooned: "They row you to a small island and leave you there with a pistol, some shot, a bottle of rum, and a jug of brackish water.",
      // Freddy has his own way of doing it (Fill-In Sheet 5, 6B); it replaces the line above.
      maroonedFreddy: "Freddy and his crew sail toward a small spit of sand before making you walk the plank at the tip of a sword. They laugh raucously as you tiptoe toward the edge. Finally, you step off and plunge into the water below, then swim the short distance to the island. You're left with nothing but the clothes on your back.",
      maroonedOfficers: "[Officers] wade ashore beside you.",
      // The charge (§43.4)
      charge: {
        Held: "\"You'll cool your heels here a while, then pay what you owe.\"",
        Imprisoned: "\"You'll stand trial for your crimes.\"",
        Condemned: "\"Piracy on the high seas. You'll hang for it, if the court agrees.\"",
      },
      // Interrogation (§43.5)
      interrogation: "They take you to a windowless room. A man with a ledger wants names.",
      noSecrets: "You don't know anything worthwhile, and after a while they even believe it.",
      resist: { clean: "You give them nothing.", partial: "You let one small thing slip, to make them stop.", setback: "They get something out of you." },
      talkOffer: { free: "\"Tell us everything, and you walk out of here.\"", drop: "\"Tell us everything, and we'll go easier on you.\"", laugh: "They laugh. What you know isn't worth a lighter sentence." },
      talkWarning: "Talking freely exposes every secret you hold, and every exposure has its cost. You'll be known as a snitch.",
      talked: "You tell them everything. The clerk's pen scratches for an hour.",
      // The cell
      cellWait: "The hours crawl by in the dark.",
      // The trial (§43.6)
      trialOpen: "They bring you up to the court in chains.",
      confidant: "[Name] stands up in the gallery to speak for you.",
      verdict: {
        Condemned: { clean: "\"You've got the wrong man!\" And somehow, they believe you.", partial: "The court spares your neck: [n] seasons in prison.", setback: "The judge pronounces the sentence: you'll hang at the end of next season." },
        Imprisoned: { clean: "The court lets you go, with a fine to remember them by.", partial: "[n] seasons in prison.", setback: "[n] seasons in prison." },
      },
      // The outside (§43.10)
      outsideMorale: "Your crew wait for you in port. Morale −5.",
      crewScattered: "Your crew have given up on you and scattered along the waterfront.",
      crewSailed: "Your crew gave up waiting. The [Ship] has sailed without you.",
      // Fill-In Sheet 5, 8D.
      impounded: "The local officials have impounded the *[Ship]*, along with her cargo and provisions. Your crew manage to sneak off with their gold.",
      impoundedFleet: "The local officials have impounded your ships, along with their cargo and provisions: [Ships]. Your crew manage to sneak off with their gold.",
      // Release
      released: "The door swings open. You're free.",
      servedHeat: "Your debt to [Faction] is paid: Heat with them falls to 0.",
      fined: "Fined [gold] gold.",
      // A fine he can't pay (2-15; Fill-In Sheet 5, 8C and 8E).
      cantPay: "You can't pay the fine. The door swings shut again, and this time there's talk of a trial.",
      acquittedCantPay: "The magistrate lets you off with a fine, but you can't pay it. He assigns you instead to a work crew at the docks to pay off your fine in hard labor.",
      forgiven: "The magistrate decides to let you go with a warning.",
      hanged: "The trapdoor opens.",
      // The stranded-rescue loop (§21.8)
      drift: "The days drag on. You watch the horizon for a sail.",
      rescueSail: "A sail! An Avalon merchantman heaves to and puts a boat in the water.",
      rescue: { clean: "They take you aboard, no questions asked.", partial: "They'll take you, for a price.", setback: "They take one look at you and sail on." },
      towed: "They drop you off at [Place].",
      barred: "They hand you straight to the harbor guard.",
      // Short of hands aboard his own ship (§21.8; Playtest Pins 0.13, 1-49).
      // The first line is the author's, from the setpiece's storm; the rest are
      // Fill-In Sheet 5, 7A to 7D.
      stranded: "With too few hands left to work the sails, the [Ship] drifts helplessly for several days before spotting sails on the horizon.",
      tow: {
        again: "You drift on, watching the horizon for another sail.",
        rescue: { clean: "They throw you a line and tow you toward the nearest port, no questions asked.", partial: "They'll tow you into port, for a price.", setback: "They take one look at you and sail on." },
        towed: "They tow you as far as [Place] and cut you loose.",
      },
      // The shipless popup (§43.13)
      // Set ashore from a wreck (build 0.17).
      shiplessWreck: "PLACEHOLDER: You're alive, but you've got no ship and very little else.",
      shipless: "You're free, but you've got no ship and very little else.",
      // The crew who waited for him ashore (2-16; Fill-In Sheet 5, 8B).
      crewWaiting: "Your crew never left. They're waiting for you on the docks.",
      crewBack: "Your crew come aboard, glad to have a deck under them again.",
      boughtCutter: "You count out the gold, and a battered little cutter is yours.",
      steal: { clean: "Four grubby urchins lead you down to the docks after dark. Before long, you're sailing off aboard a small cutter.", partial: "You get the cutter out, but the harbor watch sees you go.", setback: "The watch catches you halfway up the gangplank." },
      stocks: "You spend a night in the stocks.",
      worked: "A season of hard work buys you a shabby little cutter. It's not much, but she'll sail.",
      retired: "You hang up your cutlass.",
    },
  };
})();
