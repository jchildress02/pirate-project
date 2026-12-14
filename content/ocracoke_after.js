/* Pirate Chronicle — Ocracoke after the battle (the Post-Setpiece Ocracoke
 * rulings and lines, December 13; Milestone 10, PR 7).
 *
 * Two after-states, Year 1 only (the rest of Hurricane 1754 and Winter 1754):
 *   pirate-held: ruined for the rest of Hurricane, the normal node in Winter;
 *   Admiralty-held: Commodore Finch's occupied island, its own node record
 *     (ADMIRALTY below), swapped in for Ocracoke's by js/ocracoke_after.js.
 * The author's lines are final (Part 2). Loads after every other content
 * file, so the Admiralty record starts as a copy of Ocracoke as built.
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});
  PC.data = PC.data || {};
  var O = PC.data.nodes.ocracoke, N = PC.data.nodes.norfolk;

  var LINES = {
    // 2.1 Pirate-held: the rest of Hurricane 1754.
    ruinedBlurb: "The town lies in ruins following the recent battle. Some of the locals have gotten to work rebuilding the shacks along the beach. It shouldn't take them long.",
    ruinedTooltip: "Everyone is busy rebuilding. Come back next season.",
    ruinedArrival: "Pirates pick through the rubble along the beach for any materials still usable. A few of them wave as you come ashore.",
    // 2.2 Pirate-held: Winter 1754.
    winterFirst: "The ramshackle town has quickly bounced back, with the shacks along the beach rebuilt from the wreckage.",
    winterDocks: "The dock has been rebuilt with freshly hewn lumber and is filled with new faces. They've all heard about the battle and are brimming with excitement.",
    dueWaived: "\"Welcome back! You're always welcome here.\"",
    // 2.3 Admiralty-held: arrival and fees.
    admFirstHelped: "Marines in gold coats stand guard on a new dock, as the gold flag of Scotland flies over the beach. An officer spots you approaching and salutes. \"Welcome back, Captain.\"",
    admFirst: "Marines in gold coats stand guard on a new dock, as the gold flag of Scotland flies over the beach.",
    admLater: "The occupying marines check your papers at the end of the dock and wave you through.",
    admFeePaid: "A wiry bureaucrat counts your coins and deposits them in a small chest.",
    finch: "Commodore Finch watches from outside a large tent. You make eye contact, and he quickly looks away.",
    inspection: "An officer and four marines block your way off the dock. \"Routine inspection, Captain. Commodore's orders.\"",
    arrested: "Your hands are bound and you're rowed out to a royal sloop bound for Norfolk. Your crew watches helplessly from the beach.",
    // 2.7 News, rumors and the stand-in.
    defaultNews: "You receive word that Admiral Key's fleet has taken Ocracoke and driven out the pirates. Nobody's seen any of them since.",
    finchRumor: "\"Commodore Finch is the new commander on Ocracoke. Real sour fellow.\"",
    founderedAdm: "The locals who fished you out of the water set you ashore. The marines occupying the island don't pay you much mind. You'll need to find a boat.",
    founderedTooltip: "Best not to linger here. Find a boat and get off this island.",
    // Freddy leaves at the next port (Scene Records Part 1 §5, 1B). PLACEHOLDER.
    freddyLeaves: "PLACEHOLDER: Freddy Fearless stomps down the gangplank without a word or a backward glance.",
  };

  // ---- The Admiralty-held node (1.4, 2.3-2.6) ------------------------------------------
  // A copy of Ocracoke as built, with the occupation's changes.
  var A = JSON.parse(JSON.stringify(O));
  A.control = "Admiralty control";      // Avalon; locked for the Slice, like Norfolk (1.4)
  A.faction = "avalon";
  A.haven = false;
  A.leader = "finch";
  A.freePort = false;                   // no captive release; Lodging loses the free-port +5
  A.portFeeBase = O.portFeeBase * 2;    // double the normal fee (× Size × the Avalon band), halved by Key's letter
  A.dueWaivedBy = null;
  A.fence = null;                       // Bobby is gone until Jack takes St. Augustine
  A.namePool = "avalon";
  A.officerTypeWeights = N.officerTypeWeights; // recruitment leans ex-navy
  A.rumorWeights = N.rumorWeights;      // Norfolk's mix
  A.crewPool = { min: 8, max: 12, mix: { Green: 50, Seasoned: 40, Veteran: 10 } }; // placeholder (Q1)
  A.closedAt = N.closedAt;
  A.drinkerPool = "norfolk";            // the Colonial Officer
  A.firstTavernFlag = null;
  A.firstEntry = {};
  A.blurb = "An occupied island ringed with shipwrecks. Military tents stand where the pirates' shacks once did, and gold-coated marines patrol the beach.";
  A.winterBlurb = null;
  A.locations.tavern.blurb = "The old tavern has been replaced by a large tent. Several off-duty marines head inside.";
  A.locations.docks.blurb = "A new dock of freshly hewn timber juts out over the harbor.";
  A.locations.merchant.blurb = "A navy quartermaster's tent, stacked with barrels of salt pork and hardtack.";
  A.locations.clerk = { name: "The Admiralty Clerk's Tent", blurb: "The harbor clerk's old tent, now flying the gold flag." };
  A.present.places.merchant = { heading: "The Merchant", banner: "the navy quartermaster's tent", hint: "Provisions and goods" };
  A.present.places.clerk = { heading: "The Admiralty Clerk's Tent", banner: "the Admiralty clerk's tent", hint: "Property and holdings" };
  A.present.places.tavern.banner = "the tavern tent";
  // New keeper, provisioner, shipwright and clerk: fresh Minors, fresh ladders.
  A.slots = O.slots.map(function (s) {
    var c = JSON.parse(JSON.stringify(s));
    if (["keeper", "shipwright", "provisioner", "official"].indexOf(s.key) >= 0) c.id = "ocr_adm_" + s.key;
    if (s.key === "official") c.label = "the Admiralty clerk";
    return c;
  });
  // 2.5 The new NPCs.
  A.lines.keeper.first = "\"If you run up a tab, the navy will make sure you pay it.\"";
  A.lines.keeper.questions = [
    { id: "what_happened", label: "What happened here?", line: "\"The navy arrived and drove out the riffraff. Good riddance, I say.\"" },
  ];
  // Variant B's lead moves to the keeper while Bobby is gone (1.4).
  A.lines.keeper.lossLead.B = "\"Before the navy came, I saw someone like that. Said he was headed for Edenton.\"";
  A.lines.keeper.lossLead.leadEffects = { B: [{ lead: { quest: "what_was_lost", id: "bald_man" } }, { flag: "lead_bald_man_heard" }] };
  A.lines.provisioner.first = "\"Navy stock at navy prices. What do you need to requisition?\"";
  A.lines.provisioner.dirty = "\"Are you crazy? We're being watched by a half-dozen marines.\"";
  A.lines.shipwright.first = "\"Can't you see I'm busy? These navy ships won't repair themselves. Make it quick.\"";
  // 2.6 The Admiralty clerk.
  A.lines.clerk = {
    greet: { "-1": "\"Keep it brief.\"", "0": "\"You have business with the Admiralty?\"", "1": "\"Captain. What do you need?\"", "2": "\"Captain. What do you need?\"", "3": "\"Welcome, Captain. Need anything?\"" },
    refuse: "\"The Admiralty doesn't do business with the likes of you. Begone.\"",
    offered: "\"The Admiralty's administering the town now. We've got a few lots available.\"",
    bought: { warehouse: "\"Good to have some gold flowing into town.\"", home: "\"Our first local landowner!\"" },
    rebuilt: "\"We can get the navy carpenters to rebuild it.\"",
    upgraded: O.lines.clerk.upgraded,
    soldBack: "\"Half what you paid. Admiralty rates.\"",
    locked: "\"Nothing for the likes of you. Best look elsewhere.\"",
    broke: "\"Come back when you've got the gold.\"",
    allSold: O.lines.clerk.allSold,
  };
  // 2.3 The fee lines; the stocks are gone (an unpaid fee is an arrest).
  A.lines.arrival.duePaid = LINES.admFeePaid;
  A.lines.arrival.dueWaived = LINES.dueWaived;
  A.lines.arrival.stocks = LINES.arrested;

  PC.data.ocracokeAfter = { LINES: LINES, PIRATE: O, ADMIRALTY: A };
})();

/* A Wanted Man's turn-in after the Battle of Ocracoke (Norfolk Scene Records
 * §3, stage 4, "AFTER THE BATTLE OF OCRACOKE"; M10 PR 7): Lieutenant Howe at
 * his desk. The author's language; the claims as before the battle. */
(function () {
  "use strict";
  var PC = globalThis.PC, WM = PC.data.wantedMan;
  var ALIVE = { flag: "wanted_alive" }, SPARED = { flag: "wanted_spared" };
  var HEAD = { flag: "trophy_head" }, HAND = { flag: "trophy_hand" }, TROPHY = { any: [HEAD, HAND] };
  var CLOSE = "\n\n“The Admiral will be pleased to hear of your success. Keep an eye on the notice board for future bounties.”\n\nYou depart the Admiralty House richer than when you entered.";
  var POUCH = "\n\nThe Lieutenant places a hefty pouch of gold on the desk.";
  var DONE = [{ flag: "wm_paid" }, { flag: "a_wanted_man_done" }];
  var PAY_DEAD = { gold: WM.DEAD, pot: "purse" }, UP = { hook: "key_regard", delta: 1 };
  function R(text, fx) { return { text: text, effects: fx, exit: "hub" }; }
  function truth(id, label, line, when) {
    return { id: id, label: label, hiddenUnless: when, result: R(line + POUCH + CLOSE, [PAY_DEAD, UP].concat(DONE)) };
  }
  // A lie (Bluff & Disguise): clean as the truth; partial, Key suspects; setback, regard −2 instead (no lock after the battle).
  function lie(id, label) {
    return { id: id, label: label, hiddenUnless: SPARED, approval: ["Deceit"], check: { type: "Bluff & Disguise", dr: 2 },
      outcomes: {
        clean: R("“Good. I’m sure we won’t be seeing him again.”" + POUCH + CLOSE, [PAY_DEAD, UP].concat(DONE)),
        partial: R("He narrows his eyes. “Good.”" + POUCH + CLOSE, [PAY_DEAD, UP, { flag: "key_suspects" }].concat(DONE)),
        setback: R("He purses his lips. “I see. I certainly hope he won’t be seen again.”" + POUCH + CLOSE, [PAY_DEAD, { hook: "key_regard", delta: -2 }, { flag: "key_suspects" }].concat(DONE)),
      } };
  }
  var NOT_SPARED = function (f) { return { all: [{ not: ALIVE }, { not: SPARED }, f] }; };
  PC.data.scenes.nor_wm_turnin_after = {
    id: "nor_wm_turnin_after", kind: "check", title: "A Wanted Man", where: "Norfolk, the Admiralty House", ap: 0, repeat: "once", cast: ["howe"],
    firesWhen: { all: [{ fn: "wmTurninReady" }, { flag: "sp1_settled" }] },
    setup: ["You find the Lieutenant at his desk, and he looks up from his ledger as you enter.\n\n",
      { when: ALIVE, text: "“Ah! This must be Freddy Fearless,” he says, standing up. “Well done indeed! I’ll take him off your hands.”" },
      { when: { not: ALIVE }, text: "“Ah! You’re back. What of Freddy Fearless?” he asks, standing up." }],
    choices: [
      { id: "hand", label: "Continue", hiddenUnless: ALIVE,
        result: R("You hand the shackled prisoner over as the Lieutenant places a hefty pouch of gold on the desk." + CLOSE, [{ hook: "wm_hand_over" }, { gold: WM.ALIVE, pot: "purse" }, UP].concat(DONE)) },
      truth("dead", "He’s dead.", "“Excellent work,” he says hesitantly. “I’m sure we won’t be seeing him again.”", NOT_SPARED({ flag: "wanted_dead" })),
      lie("dead_lie", "He’s dead."),
      truth("sunk", "He went down with his ship.", "“Good. I’m sure we won’t be seeing him again.”", NOT_SPARED({ flag: "wanted_sunk" })),
      lie("sunk_lie", "He went down with his ship."),
      { id: "throw_head", label: "Throw the head onto the desk.", hiddenUnless: HEAD, approval: ["Cruelty"],
        result: R("The Lieutenant’s eyes widen with horror.\n\n“Oh. That’s, erm...quite sufficient.” He gingerly moves the head to the floor and wipes the desk down with a handkerchief.\n\nThe Lieutenant places a hefty pouch of gold on the desk where the head was." + CLOSE, [PAY_DEAD, UP].concat(DONE)) },
      { id: "throw_hand", label: "Throw the hand onto the desk.", hiddenUnless: HAND, approval: ["Cruelty"],
        result: R("The Lieutenant’s eyes widen with horror.\n\n“Oh. That’s, erm...quite sufficient.” He gingerly moves the hand to the floor and wipes the desk down with a handkerchief.\n\nThe Lieutenant places a hefty pouch of gold on the desk where the hand was." + CLOSE, [PAY_DEAD, UP].concat(DONE)) },
      { id: "proof", label: "He’s dead. I have proof, if you require it.", hiddenUnless: TROPHY,
        result: R("“That won’t be necessary,” responds the Lieutenant, a bit flustered. “I’ll trust your word until proven otherwise.”" + POUCH + CLOSE, [PAY_DEAD, UP].concat(DONE)) },
    ],
  };
  var FE = (PC.data.nodes.norfolk.firstEntry = PC.data.nodes.norfolk.firstEntry || {});
  FE.admiralty = (FE.admiralty || []).concat(["nor_wm_turnin_after"]);
})();
