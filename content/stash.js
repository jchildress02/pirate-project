/* Pirate Chronicle — the stash: numbers and lines (§20.8, §27.2, §43.10,
 * §43.13; the Stash Handoff (M10), S1-S8; Milestone 10, PR 1).
 *
 * Numbers are placeholders (the Tuning Table's "stash numbers" line, §13.2).
 * Every line marked PLACEHOLDER is a stand-in for the author (Placeholder
 * Fill-In Sheet Part 4).
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});
  PC.data = PC.data || {};

  PC.data.stash = {
    // S1/S2 (ruled; the author confirmed crew gold, December 14): skim
    // crew gold at the stash node, once a season, no AP.
    SKIM_MIN: 1000,               // crew gold needed before a skim is offered
    SKIM: [                       // the share skimmed, its DR, and the cost if caught
      { pct: 5, dr: 1, morale: -10, pressure: 2 },
      { pct: 10, dr: 2, morale: -15, pressure: 3 },
      { pct: 15, dr: 3, morale: -15, pressure: 3 },
    ],
    SKIM_PARTIAL_MORALE: -5,      // DEFAULT: a partial skim still lands, with whispers
    // S4: reaching a stash where the captain is an Enemy of the controller.
    ACCESS_DR: 2,                 // + Heat ÷ 25, rounded down
    ACCESS_HEAT_STEP: 25,
    ACCESS_SETBACK_HEAT: 5,
    // S3: the impounded ship's buy-back.
    BUYBACK_SEASONS: 4,           // one year, then she's sold off
    // §43.13: a friend sent for the stash. Traits that make him run off with it (DEFAULT list).
    UNTRUSTWORTHY: ["Greedy", "Corrupt", "Fickle", "Treacherous", "Disloyal"],
    // The QM's hint (a DEFAULT of the handoff): the first time the purse
    // holds this much at a port with no stash yet.
    HINT_PURSE: 1000,

    location: {
      name: "The Stash",
      heading: "Your Stash",
      hint: "Bury or dig up your gold",
      hintNew: "Bury some of your gold here",
      blurb: "PLACEHOLDER: Away from the town, under a twisted live oak only you could find again, a chest lies a few feet down.",
      blurbNew: "PLACEHOLDER: There are quiet places on this island where a man could bury a chest and nobody would ever know.",
    },

    lines: {
      buried: "PLACEHOLDER: You and a man you trust dig by lantern light. The chest goes in heavier than it came out.",
      firstBuried: "PLACEHOLDER: You pick your spot, count your paces, and bury the chest. Your stash is here now.",
      dug: "PLACEHOLDER: You dig up the chest and count out what you need.",
      emptied: "PLACEHOLDER: You dig up the chest and take every coin. There's nothing buried here now.",
      splitBuried: "PLACEHOLDER: While the crew drink their shares, you slip away and bury part of yours.",
      skim: {
        clean: "PLACEHOLDER: A little off the top, while the Quartermaster's back is turned. Nobody notices.",
        partial: "PLACEHOLDER: You get the gold away, but a few of the hands give you long looks afterward.",
        setback: "PLACEHOLDER: \"Counting the chest, Captain?\" Half the crew saw you. The gold goes back, and the grumbling starts.",
      },
      access: {
        intro: "PLACEHOLDER: Soldiers walk the road past your hiding place. You'll need to get past them to reach it.",
        clean: "PLACEHOLDER: Nobody stops you. The chest is right where you left it.",
        partial: "PLACEHOLDER: It costs you some nerve, but you reach the chest.",
        setback: "PLACEHOLDER: A patrol turns you back, and someone takes a good long look at your face. Not today.",
        barred: "You were turned back from your stash this visit. Try again when you next arrive.",
      },
      hint: "PLACEHOLDER: [Quartermaster] eyes your purse. \"That's a lot of gold to carry around, Captain. Ever think of burying some of it somewhere safe?\"",
      variantB: "PLACEHOLDER: [Quartermaster] leans in close. \"That's your family's money, Captain. Don't carry it to sea. Bury it somewhere only you know.\"",
      buyback: {
        offer: "PLACEHOLDER: \"The [Ship]? She's still on the books. Pay what she's worth and what she's run up at anchor, and she's yours again.\"",
        bought: "PLACEHOLDER: The clerk stamps the papers, and the [Ship] is yours again. Her old crew are long gone.",
        soldOff: "Word comes from [Place]: the impounded [Ship] has been sold off. She's gone for good.",
      },
      fetch: {
        brought: "PLACEHOLDER: [Name] comes back after a long season with your chest. You buy a used cutter out of it and keep the rest.",
        ranOff: "PLACEHOLDER: [Name] never comes back. Neither does your gold.",
      },
    },
  };
})();
