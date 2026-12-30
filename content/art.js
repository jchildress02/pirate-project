/* The art list (§37.7, the Art Overhaul Build Plan PR 1): every picture slot
 * in the game, the file it wants, its size, and whether the file is here yet.
 *
 * To drop a new picture in: save it under the slot's file name in assets/,
 * then set ready to true. Until then the game shows a labeled stand-in, and
 * it does the same if a file ever goes missing. The captains' 48 portraits
 * and the ship woodcuts follow a naming rule, so they aren't listed one by one.
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});
  PC.data = PC.data || {};

  var slots = {};
  function add(kind, folder, size, rows) {
    rows.forEach(function (r) {
      slots[kind + "/" + r[0]] = { file: "assets/" + folder + "/" + r[0] + ".webp", size: size, label: r[1], ready: !!r[2], color: !!r[3] };
    });
  }

  // Characters (§38.3 as replaced by the overhaul handoff §5): woodcuts for
  // Named officers and main characters, color for Legendaries.
  add("character", "portraits/characters", [640, 960], [
    ["twopenny", "Arthur Twopenny", true],
    ["bobby_rats", "Bobby Rats", true],
    ["davey_dell", "Davey Dell", true],
    ["godfrey", "Nicholas Godfrey", true],
    ["howe", "Lieutenant Howe", true],
    ["finch", "Commodore Finch", true],
    ["freddy_kane", "Freddy Fearless", true],
    ["gauthier", "Philippe Gauthier", true],
    ["key", "Admiral Key", true, true],
    ["amber_jack_1745", "Amber Jack", true, true],
    ["deadman_1751", "Captain Deadman", true, true],
    ["amber_jack_1755", "Amber Jack", true, true], // waits for his Spring 1755 introduction (§39.7)
    ["ollie", "Ollie Flanagan"],
    ["geezer", "Geezer Flanagan"],
    ["horace", "Horace Daley"],
  ]);
  // Freddy's face for the notice board, already small: scaled down by the browser, the woodcut's lines turn to grain (1-42).
  add("small", "portraits/small", [258, 320], [["freddy_kane", "Freddy Fearless, small", true]]);
  // Named officers and captured captains, cut to the face for the crew page and the like (Playtest Pins 0.14, 1-21).
  add("small", "portraits/small", [160, 200], [["davey_dell", "Davey Dell, small", true], ["gauthier", "Philippe Gauthier, small", true]]);
  // The overhaul's art, by the build plan's §9. The objects (the top bar, the table) and the chart are in.
  add("object", "objects", [1024, 1024], [
    ["journal", "Logbook (Journal)", true], ["rumors", "Spyglass (Rumors)", true], ["captain", "Skull in a tricorn (Captain)", true], ["notes", "Inkwell and quill (Notes)", true],
    ["ship", "Ship in a bottle (Ship)", true], ["articles", "Sealed scroll (Articles)", true], ["menu", "Compass (Menu)", true],
  ]);
  // The same seven, small, for the top bar and the phone's bottom bar, so a phone doesn't load the big ones for a 38-pixel icon.
  add("object-small", "objects/small", [162, 162], ["journal", "rumors", "captain", "notes", "ship", "articles", "menu"].map(function (k) { return [k, slots["object/" + k].label + ", small", true]; }));
  add("node", "nodes", [1600, 1000], [["ocracoke", "Ocracoke by moonlight"], ["norfolk", "Norfolk by day"], ["beaufort", "Beaufort's bayou"],
    // Optional: until one is ready, js/ui_scenery.js draws the place.
    ["ocracoke_ruined", "Ocracoke after the battle"], ["ocracoke_admiralty", "Ocracoke under the Admiralty"], ["ocracoke_day", "Ocracoke by day (the first visit)"], ["docks_ocracoke_day", "Ocracoke's docks by day"], ["graveyard_day", "Lilyhook's Graveyard by day"], ["clerk_day", "The harbor clerk's tent by day"], ["hatteras", "The Hatteras Banks"], ["bahama", "The Bahama Channel"],
    ["tavern", "A tavern"], ["tent", "Inside an Admiralty tent"], ["docks_night", "The docks at night"], ["docks_day", "The dockyard by day"], ["merchant_night", "The provisioner's shack"], ["merchant_day", "The market"],
    ["clerk", "The harbor clerk's tent"], ["graveyard", "Lilyhook's Graveyard"], ["admiralty", "The Admiralty House"], ["stash", "The stash: a gnarled tree in a dark wood"], ["stash_cave", "Nassau's stash: a coral cave"]]);
  add("plate", "plates", [1500, 1000], [["ocracoke_barrage", "The barrage at Ocracoke"], ["ocracoke_landing", "The marines land at Ocracoke"], ["ocracoke_rearguard", "Ocracoke's beach on the day of the battle"],
    // Optional, like the places: js/ui_backdrops.js draws each one until it's ready.
    ["ocracoke_bombard", "The guns of the squadron"], ["ocracoke_woods", "The ambush in the woods"], ["ocracoke_camp", "The marines' camp"], ["storm", "The storm"], ["founder", "She founders"], ["calm", "After the storm"], ["norfolk_wharf", "The military wharf"], ["geezer", "Geezer's last moment"]]);
  add("ui", "ui", [1600, 1000], [["title", "The title screen"]]);
  add("map", "map", [3000, 2000], [["world_chart", "The sea chart", true]]);
  // Each town as the author drew it, cut from the first chart: big enough to see on the sailing card (1-33).
  add("town", "map/towns", [420, 260], [["norfolk", "Norfolk"], ["edenton", "Edenton"], ["ocracoke", "Ocracoke"], ["wilmington", "Wilmington"], ["talanee", "Talanee"], ["charleston", "Charleston"], ["beaufort", "Beaufort"], ["savannah", "Savannah"], ["staugustine", "St. Augustine"], ["nassau", "Nassau"]].map(function (t) { return [t[0], t[1] + ", drawn in full", true]; }));

  // Which character slot each person in the game uses.
  var PEOPLE = {
    twopenny: "twopenny", bobby: "bobby_rats", davey: "davey_dell", godfrey: "godfrey", howe: "howe", finch: "finch",
    freddy: "freddy_kane", gauthier: "gauthier", key: "key", ollie: "ollie", geezer: "geezer", horace: "horace",
  };

  // Scenes with a picture beside the words (the overhaul handoff §4: mostly
  // the setpieces; everyday scenes are text over a backdrop). [scene, plate, rain].
  var SCENE_PLATE = [
    [/^sp1_pir_(escape(_\d)?|prep|position|ra_beach|ra_ship|ra_sea)$/, "ocracoke_rearguard", true],
    [/^sp1_pir_barrage/, "ocracoke_barrage", true],
    [/^sp1_pir_land_end$|^sp1_key_tide_end$/, "ocracoke_landing", true],
    [/^sp1_pir_woods|^sp1_key_island$/, "ocracoke_woods", true],
    [/^sp1_key_(bombard|fire)$/, "ocracoke_bombard", true],
    [/^sp1_key_(rum|night)$/, "ocracoke_camp", true],
    [/^sp1_pir_(or_ship|storm|storm_breaking)$|^sp1_key_storm$/, "storm", true],
    [/^sp1_pir_founder/, "founder", true],
    [/^sp1_pir_(ra|or)_end$|^sp1_key_storm_end$/, "calm", false],
    [/^sp1_key_(plan|wharf)$/, "norfolk_wharf", false],
    [/^ocr_dpw_9$/, "geezer", false],
  ];

  PC.data.art = {
    scenePlate: function (id) { for (var i = 0; i < SCENE_PLATE.length; i++) if (SCENE_PLATE[i][0].test(id)) return { key: SCENE_PLATE[i][1], wet: SCENE_PLATE[i][2] }; return null; },
    slots: slots,
    people: PEOPLE,
    slot: function (id) { return slots[id] || null; },
    // A slot's file, or null while the art is still to come.
    path: function (id) { return slots[id] && slots[id].ready ? slots[id].file : null; },
    person: function (npc) { return PEOPLE[npc] ? slots["character/" + PEOPLE[npc]] : null; },
    captain: function (set, band, patch, small) { return "assets/portraits/" + (small ? "small/" : "") + "captains/" + set + "_" + band + (patch ? "_patch" : "") + ".webp"; },
    ship: function (art) { return "assets/ships/" + art + ".webp"; },
  };
})();
