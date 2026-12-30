/* The prize hunt's numbers (§21, §22) and its placeholder lines.
 *
 * Every number here is a placeholder the playtests will tune (the Tuning
 * Table lists them). Lines marked PLACEHOLDER are Claude's, for the author
 * to rewrite or keep (Milestone 5 plan, §1). js/hunt_gen.js, js/combat.js
 * and js/hunt.js read this file; nothing here rolls dice.
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});
  PC.data = PC.data || {};

  // §21.2: the 15 classes. [role, size, hull, guns max, crew min, crew max,
  // cargo, speed, handling, draft]
  var CLASS_ROWS = {
    "Cutter": ["Raider", 1, 15, 6, 4, 20, 40, 4, 4, "Shallow"],
    "Sloop": ["Raider", 1, 20, 10, 5, 30, 50, 3, 4, "Shallow"],
    "Schooner": ["Raider", 1, 25, 12, 6, 35, 80, 4, 3, "Shallow"],
    "Royal Sloop": ["War", 2, 35, 16, 8, 45, 70, 3, 3, "Medium"],
    "Brigantine": ["Hybrid", 2, 40, 14, 10, 50, 150, 3, 3, "Medium"],
    "Barque": ["Trade", 2, 45, 10, 8, 40, 250, 2, 2, "Medium"],
    "Brig": ["Hybrid", 2, 50, 18, 12, 60, 180, 3, 2, "Medium"],
    "Merchantman": ["Trade", 3, 70, 16, 8, 60, 450, 2, 1, "Deep"],
    "Frigate": ["War", 3, 110, 36, 25, 120, 300, 3, 2, "Deep"],
    "Galleon": ["War", 4, 150, 50, 30, 150, 750, 1, 0, "Deep"],
    "West Indiaman": ["Trade", 4, 120, 30, 20, 110, 1000, 1, 1, "Deep"],
    "4th Rate": ["War", 4, 170, 56, 40, 160, 450, 2, 1, "Deep"],
    "3rd Rate": ["War", 5, 220, 74, 55, 200, 550, 2, 1, "Deep"],
    "2nd Rate": ["War", 5, 270, 90, 70, 230, 650, 1, 0, "Deep"],
    "1st Rate": ["War", 5, 320, 100, 80, 250, 700, 1, 0, "Deep"],
  };
  var CLASSES = {};
  Object.keys(CLASS_ROWS).forEach(function (k) {
    var r = CLASS_ROWS[k];
    CLASSES[k] = { id: k, role: r[0], size: r[1], hull: r[2], guns: r[3], crewMin: r[4], crewMax: r[5], cargo: r[6], speed: r[7], handling: r[8], draft: r[9] };
  });

  PC.data.hunt = {
    CLASSES: CLASSES,
    // Her own crew, when it isn't her minimum to double it: a merchantman can
    // be sailed by 8 (ruled December 30, 1-36) but still puts to sea with 12-24.
    MANNED_FROM: { "Merchantman": 12 },

    // §22.7: hull value = 150 × full BR + 10 × cargo − 100 × max guns.
    HULL_VALUE: {
      "Cutter": 1750, "Sloop": 2500, "Schooner": 3200, "Royal Sloop": 3900, "Brigantine": 4900, "Barque": 5550, "Brig": 6000,
      "Merchantman": 9200, "Frigate": 11700, "4th Rate": 17200, "West Indiaman": 18400, "Galleon": 19000, "3rd Rate": 21800,
      "2nd Rate": 26000, "1st Rate": 29100,
    },
    HULL_SALE: { clean: 0.15, dirty: 0.08 }, // §22.7; Ocracoke's yard is no-control, so it buys both
    LOOSE_GUN_SALE: 0.30,

    // ---- The hunt loop (§22.2) ----
    ROLLS_PER_BATCH: 3,
    MAX_AP: 3,
    // The prototype hunts Ocracoke's waters: the Hatteras Banks (§37.3).
    HOME_WATERS: { ocracoke: "north" },

    // ---- Step 1: pirate hunters (§22.5) ----
    HEAT_CURVE: [[20, 0], [40, 0.02], [50, 0.04], [60, 0.08], [70, 0.12], [80, 0.18], [90, 0.28], [101, 0.40]],
    AVALON_HUNTER_PER_ADMIRALTY_PORT: 0.02,
    FRISIAN_HUNTER_POSTURE: { Hunter: 2, Opportunist: 1, Distracted: 0.5 },
    FRISIAN_HUNTER_NORTH: 0.5,
    GRUDGE: { Sicily: { per: 2, chance: 0.03, cap: 0.30 }, France: { per: 1, spain: 0.5, chance: 0.02, cap: 0.10 } },
    HUNTERS: {
      Avalon: { types: { "Royal Sloop": 45, "Frigate": 30, "Brig": 25 }, rating: 3, gunnery: 2 },
      Frisia: { types: { "Frigate": 45, "Royal Sloop": 35, "Brigantine": 20 }, rating: 3, gunnery: 2 },
      Sicily: { types: { "Frigate": 70, "Brig": 30 }, rating: 4, gunnery: 3 },
      France: { types: { "Brigantine": 40, "Brig": 30, "Frigate": 30 }, rating: 3, gunnery: 2 },
    },
    // Hunters in pairs (ruled December 29), by how many of these hold: he has
    // a fleet ship, and he's wanted (Heat 60+). A lone sloop is meant to run.
    HUNTER_PAIRS: { heat: 60, chance: [0, 0.30, 0.60], Sicily: [0.30, 0.60, 0.80] },
    // Year 1 hunters: no Frigates (S31 R3, B3; the tables are the ruled
    // default, the Frigate's weight dropped and the rest kept in proportion).
    // Only the classes differ; rating, gunnery and pairing come from HUNTERS.
    // The full tables return from Spring 1755. Hunters only: navy ships
    // attacking first at Heat 50+ keep their usual classes.
    HUNTERS_Y1: {
      until: 1755,
      Avalon: { "Royal Sloop": 64, "Brig": 36 },
      Frisia: { "Royal Sloop": 64, "Brigantine": 36 },
      Sicily: { "Brig": 100 },
      France: { "Brigantine": 57, "Brig": 43 },
    },

    // ---- Step 2: density ----
    DENSITY: { base: 65, min: 45, max: 90, season: { Spring: 10, Summer: 5, Hurricane: -15, Winter: -10 } },

    // ---- Step 3: shape (Trade only; pirates never) ----
    // Escorts up from 3 / 5 / 7% (ruled December 29).
    SHAPE: { 1: { convoy: 0.03, escort: 0.05 }, 2: { convoy: 0.04, escort: 0.10 }, 3: { convoy: 0.05, escort: 0.15 }, springBonus: 0.03 },

    // ---- Step 4: flag weights (§22.5) ----
    WATERS: {
      north: { name: "the Hatteras Banks", ports: [
        { id: "norfolk", faction: "Avalon", admiralty: true }, { id: "edenton", faction: "Avalon" },
        { id: "wilmington", faction: "Avalon" }, { id: "ocracoke", faction: "pirate haven" } ],
        france: 20, spain: 10, swedenExtra: 5, irelandExtra: 0 },
      south: { name: "the Bahama Channel", ports: [
        { id: "charleston", faction: "Avalon" }, { id: "beaufort", faction: "Avalon" }, { id: "savannah", faction: "Avalon" },
        { id: "staugustine", faction: "Frisia" }, { id: "nassau", faction: "Frisia" } ],
        france: 30, spain: 13, swedenExtra: 0, irelandExtra: 10 },
    },
    PORT_WEIGHT: { "Avalon": 20, "Frisia": 20, "pirate haven": 12, "pirate port": 20 },
    BASE_FLAGS: { Avalon: 10, Frisia: 10, Sicily: 1 },
    ALLY_SHARE: { Ireland: ["Frisia", 0.2], Burgundy: ["Avalon", 0.1], Sweden: ["Avalon", 0.1] },
    FRISIA_POSTURE: { Distracted: 0.75, Opportunist: 1, Hunter: 1.25 },

    // ---- Step 5: role by flag [Trade, Hybrid, War, Raider] ----
    // Avalon and France changed by the build 0.9 playtest pins (P5).
    // Each Admiralty-held port in the waters moves 5 Avalon points Trade →
    // War (ruled: P5, confirmed November 24 in the M9 chat), so the north,
    // with Norfolk its one Admiralty port, reads 55/20/25 at low Heat.
    // Avalon Heat moves 10 more at Wanted (40+) and 10 more at Hunted (70+):
    // 45/20/35 at Wanted, 35/20/45 at Hunted.
    ADMIRALTY_ROLE_SHIFT: 5,
    // Flags on enemy ships (P6 of the build 0.9 playtest pins): a swatch
    // color and the word for the nation, always shown together (§41.1).
    // PROPOSED colors, for the author's approval.
    FLAG_LOOK: {
      Avalon: { color: "#8a6414", adj: "Avalon" }, Frisia: { color: "#a14c17", adj: "Frisian" },
      France: { color: "#24407a", adj: "French" }, Spain: { color: "#9c1f24", adj: "Spanish" },
      Ireland: { color: "#2f6b3a", adj: "Irish" }, Sicily: { color: "#5e2f6e", adj: "Sicilian" },
      Burgundy: { color: "#6e1f33", adj: "Burgundian" }, Sweden: { color: "#4f86b0", adj: "Swedish" },
      Pirate: { color: "#1c1a18", adj: "Pirate" },
    },
    // The role in plain words, after the nation: "Avalon navy", "Frisian merchant".
    ROLE_WORD: { War: "navy", Trade: "merchant", Hybrid: "armed trader", Raider: "raider" },
    // A prize's food (P2): her crew aboard ÷ per × lo-hi lots, rolled.
    PRIZE_FOOD: { per: 5, lo: 2, hi: 4 },
    AVALON_HEAT_ROLE: [[40, 10], [70, 10]],
    ROLE: {
      Avalon: [60, 20, 20, 0], Frisia: [60, 20, 20, 0], Ireland: [40, 30, 30, 0], Spain: [60, 25, 15, 0],
      Sweden: [50, 30, 20, 0], Burgundy: [85, 10, 5, 0], Sicily: [100, 0, 0, 0], France: [45, 30, 25, 0], Pirate: [0, 30, 0, 70],
    },

    // ---- Step 6: type by role ----
    TYPES: {
      Raider: { "Cutter": 30, "Sloop": 45, "Schooner": 25 },
      Hybrid: { "Brigantine": 50, "Brig": 50 },
      Trade: {
        1: { "Sloop": 20, "Schooner": 10, "Barque": 30, "Merchantman": 30, "West Indiaman": 7, "Galleon": 3 },
        2: { "Sloop": 15, "Schooner": 10, "Barque": 30, "Merchantman": 32, "West Indiaman": 9, "Galleon": 4 },
        3: { "Sloop": 10, "Schooner": 10, "Barque": 27, "Merchantman": 35, "West Indiaman": 12, "Galleon": 6 },
      },
      War: { "Royal Sloop": 55, "Frigate": 42, "4th Rate": 2.5, "3rd Rate": 0.5 }, // Era 1
    },

    // ---- Step 7: fit-out [guns lo, hi], crew, hull ----
    FITOUT: {
      Trade: { guns: [0.3, 0.6], crew: "minToDouble", hull: [1, 1] },
      Hybrid: { guns: [0.6, 0.9], crew: [0.5, 0.8], hull: [0.9, 1] },
      War: { guns: [0.9, 1], crew: [0.8, 1], hull: [1, 1] },
      Raider: { guns: [0.7, 1], crew: [0.7, 1], hull: [0.8, 1] },
    },
    RATING: { Trade: 2, Hybrid: 3, Raider: 3, War: 3 },
    GUNNERY: { Trade: 0, Hybrid: 1, Raider: 1, War: 2 },
    RESOLVE: { Trade: [1, 2], Hybrid: [2, 3], War: [3, 4], Raider: [3, 3] },

    // ---- The loot calculator (§22.6) ----
    LEVELS: ["Poor", "Modest", "Good", "Rich", "Superior"],
    LEVEL_BASE: { War: 0, Raider: "0or1", Hybrid: 1, Trade: 2 },
    FILL: {
      1: [[0.03, 0.07], [0.07, 0.14], [0.14, 0.21], [0.21, 0.32], [0.32, 0.42]],
      2: [[0.04, 0.085], [0.085, 0.17], [0.17, 0.255], [0.255, 0.38], [0.38, 0.51]],
      3: [[0.05, 0.10], [0.10, 0.20], [0.20, 0.30], [0.30, 0.45], [0.45, 0.60]],
    },
    // Shares of the filled slots: [provisions, bulk, fine, treasure]
    COMP: { Trade: { 1: [10, 77.5, 10, 2.5], 2: [10, 75, 12, 3], 3: [10, 72, 14, 4] }, Hybrid: [20, 61.5, 12, 6.5], War: [50, 37.5, 5, 7.5], Raider: [20, 42.5, 20, 17.5] },
    FINE_MULT: { Burgundy: 2, Sicily: 3 },
    CHEST_BASE: 30, CHEST_MULT: [0.5, 1, 2, 4, 8],
    CAPTIVES: { Trade: 0.10, Hybrid: 0.08, War: 0.05, Raider: 0.20 },
    HIDDEN_ITEM: [0, 0.01, 0.03, 0.06, 0.10], HIDDEN_ITEM_SICILY: 0.05,
    // Which goods each flag carries (§22.6 step 3). A flag with no precious
    // list keeps that share as treasure.
    GOODS: {
      Avalon: { bulk: ["Rice", "Tobacco", "Indigo", "Cotton", "Furs and hides", "Kill-devil rum", "Scottish broadcloth"], fine: ["Scotch whisky", "Ming tea", "Bengali muslin and calico"], precious: [] },
      Frisia: { bulk: ["Sugar", "Molasses", "Rice", "Cotton", "Plantation rum", "Mahogany and logwood", "Cocoa", "Coffee", "Frisian genever"], fine: ["Frisian linen and lace", "Pepper", "Cinnamon", "Tortoiseshell", "Ming porcelain"], precious: ["Pearls", "Gold dust", "Emeralds"] },
      France: { bulk: ["Rice", "Sugar", "Molasses", "Cotton", "Tobacco", "Cocoa", "Indigo", "Furs and hides", "Mahogany and logwood"], fine: ["French wine", "French brandy", "Cochineal", "Vanilla"], precious: ["Silver bars"] },
      Spain: { bulk: ["Sugar", "Tobacco", "Furs and hides", "Cotton"], fine: ["Cochineal"], precious: ["Silver bars"] },
      Burgundy: { bulk: ["Scottish broadcloth"], fine: ["Burgundian velvet and brocade", "Frisian linen and lace", "Bengali muslin and calico", "Ming silk"], precious: [] },
      Sicily: { bulk: ["Coffee"], fine: ["Ming silk", "Ming porcelain", "Ming lacquerware", "Ming tea", "Bengali muslin and calico", "Pepper", "Abyssinian ivory"], precious: ["Bengali gems"] },
      Sweden: { bulk: ["Furs and hides"], fine: ["Coffee", "Pepper"], precious: [] },
      Ireland: { bulk: ["Frisian genever", "Sugar"], fine: ["Frisian linen and lace"], precious: [] },
      Pirate: { bulk: ["Rice", "Sugar", "Tobacco", "Kill-devil rum", "Cotton", "Furs and hides", "Cocoa"], fine: ["French brandy", "Pepper", "Frisian linen and lace", "Cinnamon", "Ming silk"], precious: ["Pearls", "Silver bars"] },
    },
    // Precious only at Superior in the Slice's Year 1 (from Year 2 at Rich too).

    // ---- Combat (§21.3-§21.13) ----
    CA_BANDS: [[3, 3], [2, 2], [1.35, 1], [0.75, 0], [0.5, -1], [0.33, -2], [0.2, -3]], // else -4
    CA_NAMES: { "3": "Overwhelming", "2": "Strongly favorable", "1": "Favorable", "0": "Even", "-1": "Unfavorable", "-2": "Outgunned", "-3": "Overmatched", "-4": "Hopeless" },
    FLEE_TABLE: { "2": 0.80, "1": 0.60, "0": 0.35, "-1": 0.15, "-2": 0.05 },
    FLEE_CA_BONUS: { "2": 0.15, "3": 0.25 },
    HEAVY: 0.5, LIGHT: 0.25,
    SHOT_MULT: { round: 1, chain: 0.5, grape: 0.25, rigging: 0.5, rudder: 0.5 },
    CREW_HIT: { heavy: 0.04, light: 0.02 },
    // ---- Range (build 0.14, PR 3A; Sea Combat Rulings, December 29) ----
    RANGE: {
      HULL: { far: 0.5, close: 0.75 },           // the share of a hit's hull damage that lands
      // What the Position roll gives, for this round only (ruled December 30,
      // Playtest Pins 0.14, 1-28; nobody fires while the range changes): on the
      // shot, on the grapple when he wants her Close, on running when he wants her Far.
      POS: { close: { clean: 1, partial: 0, setback: -1 }, far: { clean: 2, partial: 0, setback: -1 } },
      CLOSE_BOARD: 2, OPEN_RUN: 2,
      OPEN: 1, OPEN_TRY: 1, OPEN_TRY_CAP: 3, FLEE_TRY_CAP: 3,     // opening the range from Close: easier, and easier again for each try in a row that failed (1-50)
      WIDE: 0.5, WIDE_IN: ["Fog", "Storm"],      // at Far, each hit's chance to go wide in these
      MERCHANT_STRIKE: 2,                        // a merchant's strike roll the first time he gets Close
      SIGHT_DREAD: 70,                           // Dreaded: from this Dread, she also rolls on sight, without that bonus
    },
    // Round shot silences guns: per manned gun, by the hit. From Far a heavy
    // hit silences one more for each point of Gunnery.
    // A third fewer than they were (Playtest Pins 0.15, 2-17).
    ROUND_GUNS: { heavy: 1 / 6, light: 1 / 12 },
    HIT_CAP: { guns: 1 / 2, crew: 1 / 3 },       // no single hit takes more of a ship than this
    // Her captain's boldness, 1-5: whether he closes and boards.
    BOLD: {
      Trade: 1, Hybrid: 2, pirate: 4, War: 4, Raider: 4, hunter: 5,
      flag: { Sicily: 1, Burgundy: -1 }, trait: { Fearless: 1, Reckless: 1, Bold: 0, Timid: -1 },
      hurtAt: 0.5,                               // the captain's hull lost before she takes heart
      wantsClose: { 1: 0.05, 2: 0.25, 3: 0.5, 4: 0.75, 5: 0.95 },
      boardsAt: { 1: 5, 2: 4, 3: 3, 4: 2, 5: 1 }, // the crew advantage she wants before boarding (one less once he's hurt; pirates two less)
    },
    // Running from the navy or a hunter costs less when the odds were this
    // bad (whole-fleet band) as the battle began (default; confirm).
    // Fleet orders and boarding (build 0.14, PR 4).
    ORDERS: { cutOff: 2, drawsFire: 0.25 },    // +2 to catch a runner; the chance her fire falls on the ship beside him
    LEAD: { clean: 3, partial: 2, setback: 0 }, // Lead the Charge (default; confirm)
    FLEE_WISE: { atMost: -2, morale: -10 },
    // Balance-check knobs (Milestone 6; P12b, P13). The defaults keep the
    // rules as built; tools/hunt_sim.js tries the proposals before a ruling.
    BR_HULL_DIV: 10,          // Battle Rating counts hull ÷ this (N1, §21.3; built at 5)
    GRAPE_BY_GUNS: { heavy: 1 / 3, light: 1 / 6 }, // N2 (§21.11): grapeshot kills 1 man per 3 manned guns on a heavy hit, 1 per 6 on a light one
    PORCELAIN_BREAK: 0.10,
    CREW_LINE: 0.25,
    FATE: [[1, "sunk"], [0.75, 0.5], [0.5, 0.25]],
    FLAGSHIP_FATE_FROM: 0.75,
    // Warships stand and fight (Playtest Pins 0.10, 2-33; D3; for the
    // rebalancing list): no pre-battle run below this whole-fleet CA, and
    // they break off at this share of hull or crew lost.
    WAR_STAND: { fleePreMinCA: 2, breakOff: 0.5 },
    // Grapeshot casualties spread around the figure (3-14; default).
    GRAPE_SPREAD: [0.5, 1.5],
    // A Storm halves every gun hit and its crew losses, both ways (R2; D4).
    STORM_DMG: 0.5,
    TAKE_PRIZES_CAPTURE: 0.8,   // DEFAULT: "mostly captured" under Take Prizes
    SINK_THEM_CAPTURE: 0.2,     // DEFAULT: "mostly sunk" under Sink Them
    SHOT_WEIGHTS: {
      Trade: { round: 25, chain: 70, grape: 5 }, Hybrid: { round: 50, chain: 30, grape: 20 },
      War: { round: 20, chain: 5, grape: 75 }, Pirate: { round: 5, chain: 10, grape: 85 }, // Close; at Far the grape is left out
      boarding: { round: 15, chain: 15, grape: 70 },
    },
    SUPPORT: { brShare: 0.25, perkCap: 2, maxSupporters: 2, supportCaptain: { 1: 0, 2: 1, 3: 1, 4: 2 } },

    // Boarding losses by Crew Advantage (Milestone 5 planning, §1): the
    // winner's band sets the loser's loss on a clean clash.
    BOARD_LOSS: { "-4": [0.15, 1], "-3": [0.15, 1], "-2": [0.15, 1], "-1": [0.15, 1], "0": [0.15, 1], "1": [0.20, 2], "2": [0.30, 4], "3": [0.40, 6] },
    CLASH_PARTIAL_BIG: 0.04, CLASH_SETBACK: 0.08,
    // Shaken (Milestone 5 planning, §1): −1 Resolve a step, the whole
    // battle, at most 3; one more step at half the crew lost.
    SHAKEN_CAP: 3, SHAKEN_STRIKE_PCT: 0.10,
    LEADERLESS: 2,
    // #45 of the build 0.9 pins: repairs at sea were too weak. With a Carpenter aboard, the higher shares.
    // Playtest Pins 0.12, 2-5: still weak on a 20-hull sloop. Raised, with a floor of 2 hull on any repair.
    REPAIR_AT_SEA: { clean: 0.60, partial: 0.35 },
    REPAIR_AT_SEA_CARPENTER: { clean: 0.75, partial: 0.50 },
    REPAIR_AT_SEA_MIN: 2,
    // The mortal-wound check (§11.9; Playtest Pins 0.12, 2-10): a second wound while Wounded.
    MORTAL_WOUND: { dr: 4, marks: ["One Eye", "Peg Leg", "Mangled Hand"] },
    VOLUNTEERS: { Trade: [3, "Green"], Hybrid: [4, "Able"], Pirate: [6, "Seasoned"] },
    PRIZE_MORALE: { small: 5, big: 10, cap: 10 }, // cap: a season, not a hunt (S31 R11, B9)
    FLEE_MORALE: -15,
    PRIZE_SHIP_CAP: 3,
    // Prize Taker's four rungs (3-24 of the build 0.9 pins): a higher rung
    // replaces the one below and keeps its effects (§5.4). Counts are
    // placeholders (Tuning Table). All four built now, past §5.4's tier II
    // Slice cap (ruled).
    PRIZE_LADDER: [
      { at: 10, tag: "Prize Taker", effect: "The first time you get close to a merchant, you make a show of force. A clean result gives +1 on her roll to surrender." },
      { at: 50, tag: "Sea Wolf", effect: "Your show of force also gives +1 on a partial." },
      { at: 100, tag: "Scourge of the Coast", effect: "+1 on every merchant's roll to surrender when you get close. Your name has become a legend in the taverns." },
      { at: 500, tag: "Terror of the Seas", effect: "Trade ships strike on a partial as well as a clean. Dread floor +10." },
    ],
    PRIZE_TAKER_AT: 10, DUELIST_AT: 3,
    EXECUTE_DREAD: 3,
    SINK_DREAD: { fight: 3, after: 1 }, // sunk in the fight, or after it with her crew in the boats (ruled December 29)
    // Standing and Heat per prize (§28.3, §28.6), as the simulator: [Heat, Standing]
    UNCOVERED: { "own merchant": [3, -2], "own navy": [8, -5], "ally merchant": [1, -1], "ally navy": [1, -1] }, // S31 R2 (B2)
    HUNTER_TAKEN_HEAT: 10,
    SIDES: { Avalon: { Avalon: "own", Burgundy: "ally", Sweden: "ally" }, Frisia: { Frisia: "own", Ireland: "ally" } },
    CAPTIVE_REWARD: 20, // DEFAULT: crew gold a head, freed at a free port (§20.9 gives no figure)
    // Rally, Hold the Deck: no DR in the docs; DEFAULT: the enemy captain's rating.
  };

  // ---- Placeholder lines (PLACEHOLDER: Claude's, for the author) ----------
  PC.data.huntLines = {
    // The battle with a pirate opens on her black flag (P6; PH32 for the author).
    blackFlag: "She runs up the black flag.",
    setOut: "You weigh anchor and sail into the open sea, keeping your eyes on the horizon.",
    empty: [
      "Nothing but grey water and a gull or two.",
      "The lookout calls out a sail, then takes it back. Just a whitecap.",
      "An empty horizon. The hands mutter and go back to their work.",
    ],
    sail: "\"Sail ho!\" The lookout points off the bow.",
    hunter: "She's already coming about to meet you. A hunter, and she's seen you.",
    // The lookout's cue about the captain and crew (§22.3): by Resolve.
    cue: {
      1: ["The captain keeps glancing at your gunports. He looks nervous.", "Her hands are already looking at the boats."],
      2: ["They look steady and are going about their business.", "A few men stand at the rail, watching you closely."],
      3: ["She runs her guns out, ready for a fight.", "She holds her course like she means it."],
      4: ["A disciplined crew, with an officer pacing the quarterdeck.", "You hear drums beating across the water."],
      5: ["She runs out every gun she has and her crew mans their stations.", "A hard crew under a hard captain."],
    },
    hull: { sound: "sound", damaged: "damaged", low: "low in the water" },
    // Fill-In Sheet Part 5, section 10 (10A-10N, 10T): stand-ins, PLACEHOLDER, the author's to write.
    struckClose: "Her captain takes one look down your guns, and her flag comes down.",
    bold: { cautious: "Her captain is keeping his distance.", steady: "Her captain watches you, and holds his course.", bold: "Her captain has turned straight for you." },
    tooFar: "too far away",
    wide: { yours: "Your shots go wide.", hers: "Her shots go wide.", both: "Shots go wide on both sides." },
    wavers: "Her colors dip, then go back up. Her crew is wavering.",
    runs: "She crowds on sail and runs.",
    stays: "She makes no move to run.",
    caught: { clean: "You run her down and take the weather gauge.", partial: "You run her down, but she keeps the wind.", setback: "She outruns you. The gap opens and she's gone." },
    fled: { clean: "The wind fills your sails as you leave your enemy behind.", partial: "You get away, but not before she lands a parting shot on your stern.", setback: "She runs you down. There's no escaping this fight." },
    pressed: "You stay close behind, giving up time you could spend searching.",
    position: {
      closeClean: "You're on her before her gunners can swing their guns around.",
      closeIn: "You close in until you can see the whites of their eyes.", // PLACEHOLDER (no volley any more, 1-28)
      slips: "You try to close in, but she slips away from you.",
      keep: "You take the wind and keep her at a distance.",
      caught: "You try to pull away, but she cuts across your bow.",
      stay: "She twists and turns, but you stay right beside her.",
      slipsClose: "You try to stay on her, but she breaks away.",
      open: "You break away, and the gap between you grows.",
      shaken: "She outmaneuvers you and you take the worse angle.", // the same range, the worse of it (the author's old line)
    },
    exchange: { clean: "Your broadside tears into her and her answer falls short.", partial: "The two ships trade broadsides, both taking hits.", setback: "Her broadside slams into you before you can get off a shot." },
    theirShot: { round: "they're firing round shot", chain: "they're loading chain!", grape: "they're loading grape!" },
    disarmed: "Her last gun falls silent.",
    struck: "Her colors come down. She's yours.",
    crewBroken: "Her crew throws down their arms. She's yours.",
    knockedOut: { captured: "She's a wreck, wallowing and helpless. Her colors come down.", sunk: "She rolls over and goes down, taking her cargo with her." },
    enemyBoards: "She swings alongside and grapples! They're coming over the rail.",
    grapple: { clean: "The grapples bite and your crew pours over her rail.", partial: "You get across, but she sweeps your deck with a parting volley.", setback: "They cut your grapples and the ships drift apart." },
    repel: { clean: "You cut her grapples and give her a parting volley as she veers off.", partial: "They make it aboard, but your swivel gunners take a few down as they do.", setback: "They're over the rail before you can fire off a volley." },
    clash: { clean: "Your crew drives them back.", partial: "The fighting surges back and forth; both sides lose men.", setback: "They push your crew back to the rail." },
    fallBack: "Both crews fall back to their own decks, and the grapples are cut.",
    repelled: "Your boarding party is thrown back.",
    overrun: "They've taken your deck.",
    lead: { clean: "You lead the charge and your men pile in behind you.", partial: "You lead the charge and carve out a foothold.", setback: "A blade finds you as you lead the charge." },
    rally: { clean: "Your crew roars back at you.", partial: "The men steady at your shout.", setback: "Your shout is lost in the din." },
    hold: { clean: "Your crew forms an unbreakable line on the deck.", partial: "Your crew holds the line, barely.", setback: "The line buckles." },
    // PLACEHOLDER lines (2-10): the mortal-wound check.
    mortal: {
      clean: "A second blade finds you. You stagger, but stay on your feet.",
      partial: "A second wound drops you to the deck. You'll live, but you'll carry it the rest of your days.",
      setback: "A second wound drops you to the deck, and this time you don't get up.",
      sacrifice: "[Name] throws himself between you and the blow, and falls in your place.",
    },
    duel: { clean: "You beat their captain to his knees. His crew sees it.", partial: "You trade cuts with their captain until the melee pulls you apart.", setback: "Their captain's blade opens your arm, and his crew cheers." },
    // The Quartermaster's vote (§25.9, §25.15): the result is the S25 appendix's text.
    votePre: "The crew want a Quartermaster of their own choosing. They'll vote before the day is out.",
    voteResult: "The crew gathers to elect a new Quartermaster. After deliberating for some time, they select [Officer] to represent their interests.",
    demand: { clean: "\"Throw down your arms!\" They do. Her colors come down, and she's yours.", partial: "\"Throw down your arms!\" Some of them hesitate.", setback: "\"Throw down your arms!\" They laugh at you." },
    // #27 of the build 0.9 pins: the line names the weapon ({weapon}: the captain's best gun, lowercase).
    shot: { clean: "You fire your {weapon} and a man drops.", partial: "You fire your {weapon}, but the shot goes wide.", setback: "You fire your {weapon}, but it misfires." },
    // #31: the win, unmistakable. A banner across the result when she strikes or is taken.
    winBanner: { struck: "She strikes her colors!", captured: "She's yours!" },
    strikeFirst: { clean: "You strike first: +1 on the first clash.", partial: "Neither side gets the jump.", setback: "They strike first: +1 to them on the first clash." },
    flee: "You break off and run.",
    youStrike: "You haul down your colors.",
    lost: "Your flagship is taken.",
    sinking: "Your flagship is going down.",
    repair: { clean: "The crew patches her up well.", partial: "You stop the worst of the leaks.", setback: "The patches won't hold. She'll need a real shipwright." },
    treat: { clean: "The surgeon stitches you up properly. You'll live.", partial: "The surgeon does what he can. It'll hold until port.", setback: "The surgeon shakes his head. Your wound will have to heal on its own." }, // #5: the author rewords these
    hunters: "Your lookout yells and points. [N] hunters, coming straight for you.", // PLACEHOLDER (mockup 8k)
    // Fill-In Sheet Part 5, 10S and 10U: stand-ins, PLACEHOLDER.
    sinkHer: "Her crew row clear as she goes down. By nightfall there's nothing left of her.",
    struckSight: "Somebody aboard knows your flag. Hers comes down before you've fired a shot.",
    // Fill-In Sheet Part 5, 10O-10R: stand-ins, PLACEHOLDER.
    // By how her shot went (Playtest Pins 0.15, 2-16; PLACEHOLDER but for the partials).
    orders: { with: { clean: "{ship} rakes {target} from end to end.", partial: "{ship} pours her fire into {target} alongside you.", setback: "{ship} fires on {target}, but her shots miss." },
      take: { clean: "{ship} lands a full broadside on {target}.", partial: "{ship} trades shots with {target}.", setback: "{ship} fires on {target} and misses, and takes a broadside in return." }, cut: "{ship} circles wide, waiting for someone to run." },
    drawsFire: "The enemy's shot slams into {ship} instead.",
    cutLoose: "You call your men back and cut the ropes. She fires into you as you pull away.",
    home: "You bring her back across the sandbar into Ocracoke.",
    gameOver: {
      captured: "PLACEHOLDER: Irons, a dark hold and a long voyage to a gallows or a prison hulk. Your story ends here, for now.",
      died: "You sink down to the murky depths, claimed by the sea.",
      // Milestone 7: the Norfolk cells (until §43, Milestone 8) and the sea (§44.7).
      jailed: "PLACEHOLDER: The cell door slams shut behind you. Imprisonment comes with Milestone 8; until then, your story ends here.",
      drowned: "The sea takes you, and your story ends.",
      // Milestone 8, PR 6 (§43): the gallows and retiring (D4d: the end screen until inheritance).
      hanged: "The crowd falls silent as the trapdoor opens. Your story ends here.",
      retired: "You hang up your cutlass. Your story ends here.",
      shipwrecked: "You wash ashore with nothing but the clothes on your back. A captain with no ship comes in a later milestone; for now, your story ends here.",
    },
    // The Quartermaster's advice (§24.14): {qm} is his first name.
    advice: {
      warship: "\"That's a warship, Captain. At these odds she'll tear us apart. Let her go.\"",
      good: "\"She's a fat one and she's no match for us. I say we take her.\"",
      even: "\"It'd be a fair fight. Your call, Captain.\"",
      bad: "\"She's more than a match for us, Captain. I'd think hard before taking her on.\"",
      // P12a: the bad-odds line names what puts her ahead (Battle Rating's
      // guns, hull or crew).
      badBy: {
        guns: "\"She outguns us, Captain. I'd think hard before taking her on.\"",
        hull: "\"She's built stout, Captain. Our guns will take a long while to hurt her. I'd think hard before taking her on.\"",
        crew: "\"She's got more hands than we do, Captain. I'd think hard before taking her on.\"",
      },
      hunter: "\"She's here for us, Captain. Fight or run, but decide quick.\"",
      // A ship outside the letter, or under the issuer's own flag (2-24).
      uncovered: "\"Our letter doesn't cover her, Captain. Taking her is an act of piracy.\"",
      board: "\"We've the numbers for it. Get us alongside and we'll take her deck.\"",
      closeNow: "\"She's lost half her guns, Captain. Now's the time to get in close.\"", // PLACEHOLDER (mockup 8l)
      fire: "\"Keep her at range and pound her. We don't have the men to board.\"",
      run: "\"We're taking a beating, Captain. It might be time to cut and run.\"",
      grape: "\"Grapeshot will thin her crew before we board.\"",
      chain: "\"Chain will slow her down if she tries to run.\"",
    },
  };
  // The end-of-prototype screen (§37.1; the M6 chat's R5). PLACEHOLDERs.
  PC.data.endLines = {
    title: "The end of the prototype",
    overTitle: "Your story ends here.",
    note: "That's as far as the prototype goes. Thanks for playing!",
    overNote: "This is the end of the run for the prototype. Heirs come in a later build.",
    nobody: "Nobody is talking about you. Yet.",
  };

  // The pirates left at Ocracoke who sign on after a win there, up to every
  // ship's minimum. They join as the greenest tier (DEFAULT).
  // A fleet ship lost in a battle (Playtest Pins 0.15, 2-29; PLACEHOLDER, the author's to write).
  PC.data.fleetLost = {
    takenTitle: "The [Ship] Is Taken", sunkTitle: "The [Ship] Is Sunk", manyTitle: "Your Fleet Is Broken",
    taken: "PLACEHOLDER: The [Ship] has nothing left to fight with. Her colors come down, and the enemy's boats are already pulling toward her.",
    sunk: "PLACEHOLDER: The [Ship] rolls onto her side, and the sea closes over her.",
    officerTaken: "PLACEHOLDER: [Officer] was in command of her. The last you see of him, he's on her deck with his hands up. They've taken him alive.",
    officerLost: "PLACEHOLDER: [Officer] was in command of her. You don't see him in the water.",
  };
  PC.data.volunteers = {
    title: "New Hands",
    tier: "Green",
    text: "PLACEHOLDER: You've lost too many men to sail. A handful of the pirates left on the beach have no ship to go back to, and they ask to come aboard.",
  };

  // A prize or fleet ship without the hands to sail (P-1): the warning, and
  // the town's notice. [Ship] is her name, [N] the price or the hands short.
  PC.data.shortPrize = {
    // The ways out of having too few hands (Playtest Pins 0.13, 1-49; Fill-In Sheet 5, 7E and 7F).
    leaveYours: "PLACEHOLDER: You haven't the hands for both ships. Your crew carries what it can across, and you leave the [Ship] to the sea.",
    forShare: "PLACEHOLDER: You can't pay them, but a few men at the docks have nowhere better to be. They'll sail for a share of the next prize.",
    title: "Not Enough Hands",
    notice: "PLACEHOLDER: The [Ship] needs [N] to put to sea. Hire them before you leave, or you'll have to give her up.",
    sold: "PLACEHOLDER: You don't have the hands to sail the [Ship]. Go back and hire more, or sell her to the yard for [N] gold.",
    sea: "PLACEHOLDER: You don't have the hands left to sail the [Ship]. You'll have to bring her crew back aboard and let her go.",
    closed: "PLACEHOLDER: You don't have the hands to sail the [Ship], and the yard is closed. Go back, or leave her where she lies.",
    refuses: "PLACEHOLDER: You don't have the hands to sail the [Ship], and the shipwright won't deal with you. Go back and hire more, or leave her where she lies.",
    dirty: "PLACEHOLDER: You don't have the hands to sail the [Ship], and this yard won't touch a dirty hull. Go back and hire more, or leave her where she lies.",
    noYard: "PLACEHOLDER: You don't have the hands to sail the [Ship], and there's no yard here to buy her. Go back, or leave her where she lies.",
    okSell: "Sell her and sail", okLeave: "Leave her and sail", okMany: "Give them up and sail", okSea: "Let her go",
  };
})();
