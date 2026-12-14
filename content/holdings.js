/* Pirate Chronicle — holdings and homes (§27.5, §27.6; M9 PR 7).
 *
 * Numbers from §27.5's tables (placeholders, the Tuning Table). Prices and
 * income follow the node's current prosperity tier. Sellers: the Official
 * (warehouses and homes) and the tavern keeper (a tavern share). The
 * distiller's share waits for the distiller (D4).
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});
  PC.data = PC.data || {};

  PC.data.holdings = {
    TYPES: {
      warehouse: { name: "Warehouse", seller: "official",
        price: { "Very poor": 3000, "Poor": 7500, "Modest": 15000, "Wealthy": 37500 },
        income: { "Very poor": 120, "Poor": 300, "Modest": 600, "Wealthy": 1500 } },
      tavern: { name: "Tavern share", seller: "keeper",
        price: { "Very poor": 1800, "Poor": 4500, "Modest": 9000, "Wealthy": 22500 },
        income: { "Very poor": 63, "Poor": 160, "Modest": 315, "Wealthy": 790 }, rumors: 1 },
      home: { name: "Home", seller: "official",
        price: { "Very poor": 2000, "Poor": 5000, "Modest": 10000, "Wealthy": 25000 }, income: null },
    },
    // Two paid upgrades, in order (§27.5): cost × the current price; income × base.
    UPGRADE_COST: [0.5, 1.0],
    UPGRADE_INCOME: [1, 1.75, 3.25],
    // Upgrade names are placeholders (PH34; the author writes them).
    UPGRADE_NAMES: {
      warehouse: ["New Roof", "Second Floor"],
      tavern: ["A Bigger Cellar", "The Back Room (+1 rumor)"],
    },
    SELL_BACK: 0.5,             // 50% of everything put in, at the current tier (§27.5)
    REBUILD: 0.5,               // a destroyed holding: 50% of everything put in, at the current tier (§27.5)
    // A change of control (§27.5, placeholders): Hostile with the new
    // controller owes a check; a partial keeps it for 25% of everything put in.
    CONFISCATION_CHECKS: ["Persuade", "Bribe"],
    CONFISCATION_DR: 3,
    CONFISCATION_FEE: 0.25,
    FRIENDSHIP: { "-1": 0.05, "0": 0, "1": -0.05, "2": -0.10, "3": -0.15 }, // the seller's Service Level
    // Home display spots by the home's price (§32.6): 2,000 / 5,000 / 10,000 / 25,000+.
    HOME_SPOTS: { "Very poor": 1, "Poor": 2, "Modest": 3, "Wealthy": 4 },

    // Who sells what at each node, and where his card sits.
    NODES: {
      ocracoke: { official: { slot: "official", place: "clerk", lines: "clerk" }, keeper: { slot: "keeper", place: "tavern", lines: "keeperShare" }, types: ["warehouse", "tavern", "home"] },
      norfolk: { official: { npc: "snodgrass", place: "docks", lines: "harbormaster" }, keeper: { slot: "keeper", place: "tavern", lines: "keeperShare" }, types: ["warehouse", "tavern", "home"] },
    },

    lines: {
      ledger: "Your holdings here have earned {gold} gold since your last visit. It goes into your purse.",
      warn: "Word reaches you from {node}: with your Standing so low, your holdings there will be seized if nothing changes by next season.",
      seized: "Your holdings at {node} have been seized. Everything you put into them is gone.",
      // M10 PR 1 (PLACEHOLDER lines, the Fill-In Sheet Part 4).
      raided: "PLACEHOLDER: Your holdings at {node} lie in ruins. Whatever they'd earned is gone with them.",
      rebuilt: "PLACEHOLDER: \"We'll have it standing again by next season.\"",
      abandoned: "PLACEHOLDER: You leave the ruin to the gulls.",
      confiscated: "PLACEHOLDER: The new masters of {node} have taken your holdings there. Everything you put into them is gone.",
      confiscationOwed: "PLACEHOLDER: The new masters of {node} have questions about who owns what. Your holdings there pay nothing until you settle it in person.",
      confiscation: {
        clean: "PLACEHOLDER: \"Your papers seem to be in order. Keep it.\"",
        partial: "PLACEHOLDER: \"There's a fee for keeping it, of course.\" You pay {gold} gold, and the matter is closed.",
        cantPay: "PLACEHOLDER: \"The fee is {gold} gold.\" You don't have it. The property is seized.",
        setback: "PLACEHOLDER: \"This property is forfeit.\" Everything you put into it is gone.",
      },
    },
  };

  // ---- The sellers' lines ----
  var O = PC.data.nodes.ocracoke, N = PC.data.nodes.norfolk;
  // Ocracoke's harbor clerk (the author's ruling, M9 PR 7): the Official there.
  // Twopenny's planned tent becomes his. PLACEHOLDER lines throughout.
  O.lines.clerk = {
    greet: { "-1": "\"Oh. You. What is it?\"", "0": "\"Harbor business? I keep the books here, for whatever that's worth.\"", "1": "\"Captain! Come in.\"", "2": "\"Captain! Come in.\"", "3": "\"My best customer. Sit, sit.\"" },
    refuse: "\"I've got nothing for you. Out.\"",
    offered: "\"There's a roof or two for sale, if you don't mind the leaks.\"",
    bought: { warehouse: "\"The warehouse is yours. Try not to let the tide in.\"", home: "\"A home on Ocracoke. Brave of you.\"" },
    upgraded: "\"I'll get the work started. It'll be done by next season.\"",
    soldBack: "\"Half of what you put in. That's the going rate.\"",
    locked: "\"I can't sell to you.\"",
    broke: "\"Come back with the gold.\"",
    allSold: "\"You own everything I've got to sell.\"",
  };
  O.locations.clerk = { name: "Harbor Clerk's Tent", blurb: "A patched canvas tent above the dock, stacked with ledgers and damp maps. The harbor clerk keeps Ocracoke's books, such as they are." };
  O.present.places.clerk = { heading: "The Harbor Clerk's Tent", banner: "the harbor clerk's tent", hint: "A warehouse and a home for sale" };
  O.slots.push({ key: "official", id: "ocr_clerk", role: "Official", label: "the harbor clerk", place: "clerk", node: "ocracoke" });
  O.placeOrder = ["tavern", "docks", "merchant", "clerk", "graveyard", "ship"];

  // Norfolk's Harbormaster: the author's lines (Part 4, §9). The upgrade and
  // sell-back lines are PLACEHOLDER.
  N.lines.harbormaster = {
    greet: { "-1": "\"Can't you see I'm busy? Make it quick.\"", "0": "\"Can't you see I'm busy? Make it quick.\"", "1": "\"Can't you see I'm busy? Make it quick.\"", "2": "\"Can't you see I'm busy? Make it quick.\"", "3": "\"Can't you see I'm busy? Make it quick.\"" },
    refuse: "\"I'm afraid you'll need to look elsewhere.\"",
    offered: "\"Oh, yes. We've got a few places for sale.\"",
    bought: { warehouse: "\"A fine warehouse. It's dry, at the very least.\"", home: "\"A house of your own. Respectable, I suppose.\"" },
    upgraded: "\"The work will be done by next season. Don't hover.\"",
    soldBack: "\"Half what you paid. Take it or leave it.\"",
    locked: "\"I'm afraid you'll need to look elsewhere.\"",
    broke: "\"The price is firm. Any more talking, and I'll call the guard.\"",
    allSold: "\"You've bought everything I have. Pity. I was enjoying spending your gold.\"",
    earnings: "The official counts twice before handing it over.",
  };
  // The tavern keepers' share lines (PH34: Horace's to write; Ocracoke's too).
  var share = {
    offered: "\"A share in the place? For the right price, I could part with a piece.\"",
    bought: { tavern: "\"Welcome aboard, partner. Your cut comes every season.\"" },
    upgraded: "\"I'll have it done by next season.\"",
    soldBack: "\"Buying you out at half. No hard feelings.\"",
    locked: "\"Not with your name what it is around here.\"",
    broke: "\"You're a little short, friend.\"",
    refuse: null, // the keeper's own refusal line serves
  };
  O.lines.keeperShare = share;
  N.lines.keeperShare = share;
})();
