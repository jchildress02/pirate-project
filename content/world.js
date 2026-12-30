/* The world map, the voyage table and the season loop's text (§4, §20.6,
 * §26.9-§26.10, §37.12).
 *
 * The map is the author's sea chart (north to the left). Its hotspots and
 * control bands are data below; js/ui_map.js draws them over the picture.
 *
 * Live places this build (§37.12, P1): Ocracoke, Norfolk, the Hatteras
 * Banks and the Bahama Channel. Everything else is Uncharted: drawn, not
 * sailable. Lilyhook's islet and the Hidden Haven are secret and not drawn.
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});
  PC.data = PC.data || {};
  PC.data.nodes = PC.data.nodes || {};

  // ---- The ocean nodes (§4): Hunt for Prizes only; no merchant, fee,
  // lodging or crew. Each is the seat of a weather zone (§42.2).
  PC.data.nodes.hatteras = {
    id: "hatteras", name: "the Hatteras Banks", title: "The Hatteras Banks", kind: "ocean", zone: "north", waters: "north",
    control: "Open water", faction: null,
    blurb: "Open water off the Outer Banks. Nothing here but the sea, the sandbars, and whatever ships pass by.",
    locations: { ship: { name: "The Ship", blurb: "Your ship rides the swell, out of sight of land." } },
    placeOrder: ["ship"],
    present: { places: { town: { heading: "The Hatteras Banks", banner: "open water off the Outer Banks" }, ship: { heading: "The Ship" } }, huntHint: "Hunt the Banks for prizes" },
    lines: {},
  };
  PC.data.nodes.bahama = {
    id: "bahama", name: "the Bahama Channel", title: "The Bahama Channel", kind: "ocean", zone: "south", waters: "south",
    control: "Open water", faction: null,
    blurb: "The warm blue channel between Florida and the Bahamas, where every ship bound for Europe from the Caribbean has to pass.",
    locations: { ship: { name: "The Ship", blurb: "Your ship rides the swell under a hot sun, out of sight of land." } },
    placeOrder: ["ship"],
    present: { places: { town: { heading: "The Bahama Channel", banner: "the Bahama Channel" }, ship: { heading: "The Ship" } }, huntHint: "Hunt the Channel for prizes" },
    lines: {},
  };

  PC.data.world = {
    // §37.12 P1: what can be sailed to in this build.
    live: ["ocracoke", "norfolk", "hatteras", "bahama"],

    // The places on the author's sea chart (the art list's map/world_chart,
    // 3000 × 2000, cleaned of its town drawings for build 0.14). x and y are the
    // middle of a town's icon, w and h its size, ly the height of its name, all
    // as fractions of the chart. Five names are still printed on the chart
    // (Edenton, Wilmington, Charleston, Savannah, St. Augustine): theirs has to
    // stay on top of the print. The two ocean nodes are lettered in over open
    // water. Lilyhook's islet and the Hidden Haven are secret: no spot here.
    // kind: port, ocean or secret. zone: the weather zone (§42.2).
    places: [
      { id: "norfolk", label: "Norfolk", x: 0.0941, y: 0.4594, w: 0.0660, h: 0.0990, ly: 0.5324, zone: "north" },
      { id: "edenton", label: "Edenton", x: 0.1960, y: 0.5278, w: 0.0660, h: 0.0990, ly: 0.6008, zone: "north" },
      { id: "ocracoke", label: "Ocracoke", x: 0.2942, y: 0.3718, w: 0.0660, h: 0.0990, ly: 0.4448, zone: "north" },
      { id: "wilmington", label: "Wilmington", x: 0.4575, y: 0.5232, w: 0.0660, h: 0.0990, ly: 0.5962, zone: "north" },
      { id: "talanee", label: "Talanee", x: 0.5472, y: 0.7015, w: 0.0660, h: 0.0990, ly: 0.7745, zone: "north", note: "upriver" },
      { id: "charleston", label: "Charleston", x: 0.6303, y: 0.6194, w: 0.0660, h: 0.0990, ly: 0.6924, zone: "south" },
      { id: "beaufort", label: "Beaufort", x: 0.7133, y: 0.6888, w: 0.0660, h: 0.0990, ly: 0.7618, zone: "south" },
      { id: "savannah", label: "Savannah", x: 0.7926, y: 0.6651, w: 0.0660, h: 0.0990, ly: 0.7381, zone: "south" },
      { id: "staugustine", label: "St. Augustine", x: 0.9059, y: 0.6651, w: 0.0660, h: 0.0990, ly: 0.7381, zone: "south" },
      { id: "nassau", label: "Nassau", x: 0.8946, y: 0.2891, w: 0.0660, h: 0.0990, ly: 0.2150, zone: "south" },
      { id: "hatteras", label: "The Hatteras Banks", x: 0.1530, y: 0.3000, w: 0.1500, h: 0.0420, ly: 0.3000, zone: "north", ocean: true },
      { id: "bahama", label: "The Bahama Channel", x: 0.8700, y: 0.4550, w: 0.1650, h: 0.0460, ly: 0.4550, zone: "south", ocean: true },
    ],
    chart: { w: 3000, h: 2000, slot: "map/world_chart" },
    // The season's weather, sealed on each stretch of water (§42.10; the only
    // place it shows in port). PLACEHOLDER words.
    seals: [
      { zone: "north", name: "North", x: 0.1530, y: 0.3480, where: "On the Hatteras Banks, and on the way to every port from Norfolk to Talanee." },
      { zone: "south", name: "South", x: 0.8700, y: 0.5030, where: "In the Bahama Channel, and on the way to every port from Charleston to Nassau." },
    ],
    // Who holds each stretch of coast in 1754, as a band 36 px deep on the
    // land side (SVG paths in chart pixels). Ocracoke's follows the game.
    coast: {
      norfolk: { holder: "avalon", band: "M84,1000L113,980L147,963L196,930L208,925L238,921L260,911L276,902L289,890L309,854L313,851L320,852L343,860L381,867L421,889L403,921L368,901L334,895L310,886L318,886L339,873L319,910L298,931L276,944L247,955L216,961L215,961L166,994L131,1012L104,1030Z" },
      edenton: { holder: "avalon", band: "M425,892L436,902L437,908L439,910L470,917L477,923L479,941L486,954L498,967L518,983L523,990L522,1015L525,1034L543,1082L551,1092L565,1104L578,1112L583,1114L588,1113L593,1107L603,1082L616,1076L621,1071L626,1028L634,1002L641,996L669,984L680,972L683,971L693,972L718,980L765,989L770,991L777,999L780,1014L782,1018L791,1021L805,1019L817,1014L824,1007L829,998L838,991L869,983L891,986L899,991L910,1003L919,1010L960,1022L968,1019L1023,983L1046,971L1061,966L1099,962L1110,968L1133,987L1156,995L1144,1029L1114,1018L1089,997L1098,998L1067,1002L1060,1004L1041,1014L987,1049L954,1057L906,1043L885,1030L875,1018L881,1021L872,1019L850,1025L856,1021L853,1028L837,1044L814,1054L789,1057L764,1048L745,1023L744,1013L748,1020L757,1024L709,1015L684,1006L684,1007L705,998L688,1015L658,1028L666,1018L661,1035L656,1077L635,1107L632,1103L626,1123L608,1143L581,1150L562,1145L543,1133L525,1118L510,1097L490,1044L487,1017L487,995L494,1010L474,994L456,975L444,950L444,936L459,951L430,945L403,919L407,923L402,919Z" },
      wilmington: { holder: "avalon", band: "M1162,996L1214,998L1226,1005L1243,1022L1258,1029L1291,1038L1326,1054L1370,1067L1388,1079L1400,1084L1440,1094L1461,1096L1474,1093L1486,1085L1509,1058L1514,1056L1518,1061L1530,1093L1536,1101L1565,1119L1608,1140L1593,1172L1548,1151L1515,1130L1497,1108L1485,1075L1502,1090L1535,1083L1511,1111L1489,1126L1462,1132L1433,1129L1390,1119L1369,1110L1357,1100L1314,1087L1279,1072L1246,1063L1221,1050L1203,1033L1209,1034L1160,1032Z" },
      charleston: { holder: "avalon", band: "M1812,1229L1833,1216L1841,1215L1845,1217L1848,1220L1850,1234L1870,1264L1872,1277L1883,1283L1896,1285L1901,1285L1896,1276L1900,1274L1922,1275L2006,1300L2035,1307L2027,1342L1997,1335L1913,1310L1901,1310L1932,1272L1937,1286L1892,1321L1871,1317L1843,1298L1838,1280L1818,1250L1813,1230L1822,1245L1838,1250L1849,1248L1830,1260Z" },
      beaufort: { holder: "avalon", band: "M2040,1308L2071,1316L2084,1323L2091,1332L2094,1343L2101,1352L2132,1371L2140,1381L2145,1376L2150,1368L2153,1358L2153,1340L2159,1336L2172,1335L2186,1337L2212,1349L2234,1349L2261,1353L2256,1388L2231,1385L2204,1384L2174,1371L2170,1371L2169,1370L2187,1350L2188,1362L2183,1381L2173,1399L2127,1414L2111,1400L2079,1381L2062,1359L2059,1349L2061,1351L2059,1350L2030,1343Z" },
      savannah: { holder: "avalon", band: "M2268,1354L2294,1357L2351,1359L2357,1358L2362,1355L2450,1365L2457,1367L2467,1372L2474,1385L2478,1388L2492,1391L2521,1390L2544,1384L2553,1418L2526,1425L2490,1427L2467,1422L2445,1406L2440,1397L2443,1400L2445,1401L2359,1391L2372,1391L2351,1395L2292,1393L2263,1390Z" },
      staugustine: { holder: "frisia", band: "M2548,1382L2566,1379L2582,1384L2596,1385L2658,1371L2676,1370L2701,1374L2715,1372L2750,1361L2781,1341L2796,1335L2865,1319L2915,1302L2927,1337L2874,1354L2806,1369L2799,1372L2765,1394L2724,1407L2699,1410L2674,1406L2664,1407L2602,1420L2574,1420L2563,1415L2554,1417Z" },
      ocracoke: { holder: "pirates", band: "M826,729L855,737L879,746L919,765L910,780L886,768L864,758L818,744Z" },
      nassau: { holder: "frisia", band: "M2445,542L2438,531L2438,525L2444,517L2438,505L2445,498L2441,489L2445,485L2453,481L2452,470L2455,466L2461,463L2457,459L2461,458L2469,461L2477,472L2468,486L2470,495L2470,503L2465,510L2464,517L2470,526L2458,535L2457,536L2459,540L2451,542L2446,542ZM2514,360L2518,360L2520,362L2529,360L2537,361L2548,367L2557,367L2563,369L2570,376L2582,376L2591,380L2593,384L2597,387L2601,393L2601,405L2608,413L2607,426L2602,429L2599,430L2597,424L2591,421L2586,415L2583,407L2572,404L2569,394L2559,392L2553,382L2544,378L2537,377L2526,369L2518,370L2514,365L2514,361ZM2633,751L2639,751L2625,745L2631,740L2618,730L2629,722L2625,710L2635,700L2632,687L2621,671L2631,659L2638,656L2649,644L2659,638L2657,633L2660,632L2675,636L2681,640L2681,643L2673,648L2681,660L2683,666L2685,685L2682,690L2676,696L2676,701L2672,706L2675,714L2674,718L2672,722L2670,735L2664,742L2664,745L2649,749L2652,752L2652,753L2635,752ZM2658,579L2658,569L2662,576L2666,563L2682,552L2687,554L2696,562L2705,564L2708,572L2710,572L2711,574L2708,593L2705,597L2702,597L2696,603L2693,601L2687,605L2685,603L2684,604L2681,604L2678,600L2675,604L2667,595L2661,595L2658,581ZM2730,440L2736,440L2742,445L2753,444L2759,452L2770,455L2777,461L2793,483L2793,488L2798,499L2796,509L2802,517L2800,519L2794,521L2792,518L2790,512L2784,503L2786,493L2777,484L2772,482L2769,470L2748,452L2732,449L2728,443L2729,441Z" },
    },

    // §4's voyage table, in AP (symmetric; the diagonal is 0).
    order: ["norfolk", "edenton", "ocracoke", "wilmington", "talanee", "charleston", "beaufort", "savannah", "staugustine", "nassau", "haven", "hatteras", "bahama"],
    ap: [
      // Nor Ede Ocr Wil Tal Cha Bea Sav StA Nas Hav Hat Bah
      [0, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 1, 2], // Norfolk
      [1, 0, 1, 1, 2, 2, 2, 2, 3, 3, 3, 1, 2], // Edenton
      [1, 1, 0, 1, 1, 1, 2, 2, 2, 2, 2, 1, 2], // Ocracoke
      [1, 1, 1, 0, 1, 1, 1, 2, 2, 2, 2, 1, 1], // Wilmington
      [2, 2, 1, 1, 0, 1, 1, 1, 2, 2, 2, 2, 1], // Talanee
      [2, 2, 1, 1, 1, 0, 1, 1, 2, 2, 2, 2, 1], // Charleston
      [2, 2, 2, 1, 1, 1, 0, 1, 1, 2, 2, 2, 1], // Beaufort
      [2, 2, 2, 2, 1, 1, 1, 0, 1, 1, 2, 2, 1], // Savannah
      [3, 3, 2, 2, 2, 2, 1, 1, 0, 1, 1, 2, 1], // St. Augustine
      [3, 3, 2, 2, 2, 2, 2, 1, 1, 0, 1, 2, 1], // Nassau
      [3, 3, 2, 2, 2, 2, 2, 2, 1, 1, 0, 2, 1], // the Hidden Haven
      [1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 0, 2], // the Hatteras Banks
      [2, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1, 2, 0], // the Bahama Channel
    ],

    // ---- Lines --------------------------------------------------------------
    lines: {
      uncharted: "Uncharted.", // PH9, Claude's stand-in
      sailFor: "You weigh anchor and set sail for [Place].",
      reachOcean: "You reach [Place].",
      hungry: "Your provisions run out at sea. The men begin to go hungry, and they grumble about it.",
      sick: "Hunger turns to sickness. [number] hands are unable to work.",
      // The Quartermaster's mutiny warning at Pressure 3 or more (§24.14, the
      // S25 appendix's lines); the Acting Quartermaster uses the neutral one (P7c).
      mutinyWarning: {
        warm: "\"Captain, the crew are preparing to move against you. I've got your back, whatever you decide.\"",
        neutral: "\"A mutiny is afoot. Thought you should know.\"",
        cold: "\"The crew are planning to slit your throat in your sleep. Better do something about it.\"",
      },
      // The season's end at a low band (P7d, PH31 for the author).
      seasonCrew: {
        Sullen: "The crew work in sullen silence as the season turns.",
        Mutinous: "As the season turns, the crew stop talking whenever you come near.",
      },
      // The morale band changed (P7b): one line, as the meters do.
      moraleBand: "The crew's mood is now {band}.",
      seasonTurns: "[Season] [Year] begins.",
      stayPut: "You stay where you are as the season turns.",
    },

    // ---- The Winter split (§26.9, §26.10). All text PLACEHOLDER (PH5).
    split: {
      title: "The Start of Winter",
      ask: "Winter is here, and the crew want to know if there'll be a split. A split shares out the crew's gold and takes the whole Winter: no voyages, no port business, all seven actions.",
      // The Quartermaster's reading (§26.9), by projected Pressure if the
      // captain holds. Three versions by his warmth are pinned for the
      // author (PH5); one stands in for all three.
      reading: { hold: "\"The men will hold.\"", grumbling: "\"There's grumbling.\"", trouble: "\"Trouble's coming.\"" },
      forced: "The crew won't wait any longer. They want their shares, and they want them now.",
      held: "You tell the crew there'll be no split this winter.",
      // How they take it, by morale (build 0.12 pin 1-27; PLACEHOLDER lines for the author).
      heldMood: { eager: "The crew are eager for another year to fatten their shares.", grumble: "The crew grumbles.", restless: "The crew grows restless.", small: "" },
      HOLD_STEADY_MORALE: -5,
      payout: "The prize ships are sold off and the crew's chest is opened on the deck. The Quartermaster counts out every man's share.",
      // Each hand's take and the mood word (Playtest Pins 0.8, #25; D1, placeholders).
      perHand: "Each hand takes away {gold} gold, and the hands are {mood}.",
      MOOD_BANDS: [{ min: 0, word: "grumbling" }, { min: 50, word: "content" }, { min: 150, word: "pleased" }, { min: 300, word: "delighted" }],
      // The skeleton crew stays; the rest go or come back (#26).
      crewLine: "{skeleton} stay aboard as the skeleton crew. {left} leave with their shares and {back} sign on again: {aboard} aboard.",
      departures: "With their shares in their pockets, most of the hands go ashore for good. A few come back to sign on again.",
      resign: "Your reformed crew gathers to sign the Articles again.",
      vote: "The crew vote on their Quartermaster again.",
      winter: "How did you spend the Winter?",
      done: "The winter passes.",
    },
    // §26.10, one pick. Each plays a short line in the node's flavor (PH5).
    winterOptions: [
      { id: "carousing", label: "Carousing", needs: "tavern", line: "You and the crew drink the Winter away. Nobody remembers much of it, which is probably for the best." },
      { id: "careening", label: "Careening", needs: "shallow", line: "You haul the {ship} up on the beach, scrape her bottom clean, and cover the hull with a fresh coat of tar. She'll be quicker come Spring." },
      { id: "officers", label: "Officers' Company", line: "You spend the long nights in your cabin with your officers, swapping stories over a bottle." },
      { id: "ear", label: "Ear to the Ground", line: "You spend the Winter keeping an ear out for any interesting news." },
      { id: "courting", label: "Courting Favor", needs: "faction", line: "You spend the Winter making yourself useful to the right people." },
      { id: "gaming", label: "The Gaming Tables", needs: "tavern", line: "You spend the winter gambling your share, partying a few deep-pocketed sailors from their gold." },
      { id: "rest", label: "Rest and Recovery", line: "You sleep late, eat well and let your body mend." },
      { id: "home", label: "Home and Hearth", needs: "home", line: "" }, // hidden until romance and homes exist
    ],
    // Re-signers by the morale band before the split (§26.9).
    RESIGN: { Mutinous: 0, Sullen: 0.10, Steady: 0.25, Eager: 0.40, Devoted: 0.60 },
    CARRYOVER: 0.25, // 3-39 of the build 0.9 pins (was 0.10)
    SPLIT_APPROVAL: 2, // DEFAULT: §25.5 names the split's approval points but no number

    // ---- The year-end screen (N6, PH7) ---------------------------------------
    yearEnd: {
      title: "The End of [year]",
      note: "PLACEHOLDER (N6): the author writes the end-of-year titles and notes after the next playthrough. This is where Milestone 7 ends: a full year in the Carolinas.",
    },
  };
})();
