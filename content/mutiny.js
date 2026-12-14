/* Pirate Chronicle — the mutiny's numbers and lines (§24.10, §24.13,
 * §25.13, §25.14; Milestone 9, PR 2).
 *
 * Every line here is a PLACEHOLDER for the author (PH33): each approach,
 * the plea, the crew's verdict, the last stand and the endings. The
 * numbers are the docs' placeholders.
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});
  PC.data = PC.data || {};

  PC.data.mutiny = {
    // ---- Desertion at departure (§24.10) ----
    DESERT: { Sullen: [0.05, 0.10], Mutinous: [0.15, 0.25] },
    DESERT_FACTION_PORT: 0.05,   // departing an Avalon or Frisian port
    DESERT_GO_WITHOUT: 0.10,     // after a Go Without setback (§20.6)
    DESERT_MORALE: 10,           // the crew who stay

    // ---- When it fires (§24.13) ----
    FIRE_AT_DEPARTURE: 4,
    FIRE_AT_SEASON_END: 5,

    // ---- The roll: DR = 1 + Pressure − Dread bonus (+1 for an officer
    // ringleader), capped at 3 (S31 R5, B5; was 5). DEFAULT: the
    // ringleader's +1 counts inside the cap.
    DR_MAX: 3,
    RINGLEADER_DR: 1,            // an officer ringleader (§25.14)
    LOYAL_EDGE_MAX: 2,           // +1 a loyal officer, at most +2

    // ---- The approaches ----
    REASON_MORALE: 10,
    PAY_OFF_MIN_HEAD: 25,        // not offered below 25 crew gold a head
    PAY_OFF_SHARE: { clean: 0.5, partial: 0.75 },
    EXAMPLE_MORALE: -10,         // a partial
    EXAMPLE_DREAD: 3,            // a clean (§28.8)
    STRIKE_FIRST_MORALE: -10,    // a clean
    STRIKE_FIRST_DREAD: 5,       // §28.8
    STRIKE_FIRST_KILLED: 0.10,   // a partial: 10% of the crew
    RINGLEADER_KILL_DREAD: 5,    // Call Out, when the ringleader dies (§28.8)
    RINGLEADER_ASHORE_DREAD: 2,  // DEFAULT: "Dread up" read as a fear deed
    PLANK_DREAD: 8,              // §25.14

    lines: {
      fires: {
        departure: "The men form in a semicircle around you with menace in their eyes.",
        season: "You wake to voices on deck. The crew have gathered at the mast, and the talk stops when you climb the ladder.",
      },
      ringleaderSpeaks: "[Name] steps out of the crowd. \"We're done, Captain. The men have had enough, and they've chosen me to say so.\"",
      crewSpeaks: "A hand at the front speaks for the rest. \"We're done, Captain. The men have had enough.\"",
      loyal: "[Names] [stand] at your shoulder.",
      approaches: {
        reason: { clean: "They listen. By the end, the grumbling has turned to nods.", partial: "They let you talk, and they go back to work. For now.", setback: "They've heard enough. It's time for action." },
        payoff: { clean: "The chest comes up on deck, and the grumbling stops at the first chink of gold.", partial: "They take the gold, and more of it than you'd hoped. But they take it.", setback: "They take the gold, and they take the ship too." },
        example: { clean: "You drag the loudest of them to the mast. Nobody else says a word.", partial: "The example is made. The men obey, but they hate you for it.", setback: "You reach for the loudest of them, and the crowd closes around him." },
        strikeFirst: { clean: "You strike before they're ready. The ringleaders are in irons before the rest know what's happening.", partial: "It's bloody work, and there are bodies on the deck when it's done. But it's done.", setback: "They were ready for you." },
        callOut: { clean: "[Name] goes down on the deck, your blade at his throat.", partial: "[Name] drops his blade. \"You win,\" he says. \"I'll leave at the next port. I'm done.\"", setback: "[Name]'s blade opens your side, and the crew roar." },
      },
      ringleaderFate: {
        kill: "[Name] goes down and doesn't get up.",
        ashore: "[Name] will go ashore at the next port, with nothing but the clothes on his back.",
        plank: "The crew bind [Name]'s hands and run a plank out over the side. You tie a weight to his ankle and he walks off, disappearing into the abyss below.",
      },
      officersKilled: "[Names] [lie] dead on the deck.",
      setbackPlea: "The crew have the deck, and the guns, and you. There's one chance left to talk your way out of this alive.",
      verdict: "The crew are past talking. They'll give you their verdict, but you may plead your case first.",
      plea: { clean: "They'll set you ashore, alive.", partial: "They'll put you off the ship, but not where you'd like.", setback: "Nobody is listening any more." },
      lastStand: "They come for you. You draw your blade.",
      lastStandResult: { clean: "You cut your way to the boat and row toward the shore, bleeding heavily.", partial: "You fight until they overwhelm you. Your vision goes black, and you wake in a boat with no oars on the endless blue expanse of the sea.", setback: "There are too many of them." },
      sacrifice: "Suddenly, [Name] throws himself between you and the killing blow. With a cry, he falls at your feet.",
      killed: "The crew you led cut you down on your own deck.",
      ashore: "The ship's boat sets you on the beach at [Place]. Your ship sails off without you.",
      marooned: "They leave you on a spit of sand with a cask of water and a pistol with one shot.",
      pickedUp: "Before the day is out, the [Ship] comes about and picks you up. [Name] meets you at the rail.",
      lost: "The mutineers sail off with every ship, all the cargo, the crew's gold and your purse.",
      quelled: "The mutiny is over.",
      again: "The men go back to work, but nothing is settled. They'll be back.",
      // Desertion (§24.10, §25.13).
      deserted: "[n] slipped away in the night, and the hands who stayed are glad to see the back of them.",
      officerDeserted: "[Name]'s hammock is empty, and his sea chest is gone.",
      fleetDeserted: "At first light the [Ship] is gone from her mooring. So is [Name].",
      tooFew: "There aren't enough hands left to sail her. You'll need to sign more before you leave.",
    },
  };
})();
