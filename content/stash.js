/* Pirate Chronicle — the stash: numbers and lines (§20.8, §27.2, §43.10,
 * §43.13; the Stash Handoff (M10), S1-S8; Milestone 10, PR 1).
 *
 * Numbers are placeholders (the Tuning Table's "stash numbers" line, §13.2).
 * The lines are the author's (Placeholder Fill-In Sheet Part 4).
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
    BUYBACK_SHARE: 0.2,           // of her hull value (ruled December 28, 2026)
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
      blurb: "Your chest is buried beneath a gnarled tree, some distance away from the town. Right where you left it.",
      blurbNew: "There are many hidden places here where a man could bury his treasure.",
    },

    lines: {
      buried: "You and [Quartermaster] dig by lantern light. The chest goes in heavier than it came out.",
      firstBuried: "You pick your spot and bury the chest several feet below the earth. Your stash is here now.",
      dug: "You dig up the chest and count out what you need.",
      emptied: "You dig up the chest and take every coin. There's nothing buried here now.",
      splitBuried: "While the crew drink their shares, you slip away and bury part of yours.",
      skim: {
        clean: "A little off the top, while the Quartermaster's back is turned. Nobody notices.",
        partial: "You pocket a few pieces, but a few of the hands eye you suspiciously afterward.",
        setback: "\"Hands out of the chest, Captain,\" someone barks. Half the crew saw you. The gold goes back, and the grumbling starts.",
      },
      access: {
        intro: "A patrol of the town guard passes just past your hiding spot. You'll need to get there without being spotted.",
        clean: "Nobody stops you. The chest is right where you left it.",
        partial: "A few close calls, but you manage to reach the chest and dig it up without being seen.",
        setback: "The patrol notices you, and chases you off. You'll have to leave your buried treasure behind for now.",
        barred: "You were turned back from your stash this visit. Try again when you next arrive.",
      },
      hint: "[Quartermaster] eyes your purse. \"That's a lot of gold to carry around, Captain. Ever think of burying some of it somewhere safe?\"",
      variantB: "[Quartermaster] leans in close. \"That's a lot of gold, Captain. Might be worth burying it somewhere safe. Greed makes a man do terrible things.\"",
      buyback: {
        offer: "\"The [Ship]? We've still got her. Pay what it's cost us to keep her here, and she's yours again.\"",
        bought: "The clerk stamps the papers, and the [Ship] is yours again. Her old crew are long gone.",
        boughtCrew: "The clerk stamps the papers, and the [Ship] is yours again.",
        soldOff: "Word comes from [Place]: the impounded [Ship] has been sold off. She's gone for good.",
      },
      fetch: {
        brought: "For several months, you wonder if [Name] is coming back. Finally, he does, and he's got your chest. You dig into the stash to buy a small cutter and set sail.",
        ranOff: "[Name] never comes back. Neither does your gold.",
      },
    },
  };
})();
