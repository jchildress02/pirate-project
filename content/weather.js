/* Weather (§42): the outlook and condition tables, their effects and the
 * popup lines. Every number is a placeholder (§42); the lines marked
 * PLACEHOLDER are §42.7's proposals, for the author to rewrite (PH4).
 * The rules are in js/weather.js.
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});
  PC.data = PC.data || {};

  PC.data.weather = {
    OUTLOOKS: ["Fair", "Unsettled", "Foul"],
    // §42.3 [Fair, Unsettled, Foul] by season and zone.
    OUTLOOK: {
      north: { Spring: [50, 40, 10], Summer: [70, 25, 5], Hurricane: [25, 40, 35], Winter: [30, 45, 25] },
      south: { Spring: [65, 30, 5], Summer: [60, 30, 10], Hurricane: [15, 40, 45], Winter: [65, 30, 5] },
    },
    FIXED: { "1754-2-north": "Foul" }, // Hurricane 1754 in the north (§42.3, the Battle of Ocracoke's storm)

    CONDITIONS: ["Calm", "Fair", "Rough", "Fog", "Storm"],
    // §42.4 [Calm, Fair, Rough, Fog, Storm] by outlook.
    CONDITION: { Fair: [20, 60, 10, 10, 0], Unsettled: [10, 35, 30, 15, 10], Foul: [0, 15, 40, 10, 35] },
    DENSITY: { Calm: -10, Fair: 0, Rough: -5, Fog: -10, Storm: -15 }, // points off §22.5's density
    SWEEPS: ["Cutter", "Sloop", "Royal Sloop", "Schooner"],             // Calm doesn't slow them

    READ_DR: { Fair: 1, Unsettled: 2, Foul: 3 },  // §42.6
    STORM_BATCH_DR: 2,                              // §42.4 Ride Out Storm before a Storm batch
    STRIKE: { Foul: 0.50, Unsettled: 0.15, Fair: 0 }, // §42.7
    STRIKE_HULL: [0.10, 0.20],
    SHELTERED: ["ocracoke", "edenton", "haven", "talanee"],
    WINTER_SALVAGE: { quantity: 1.25, goodFind: 5 }, // §42.8

    // What the weather does to a fight, one line while scouting; fair weather
    // has none, and so does a calm that changes nothing (Menu Design Rulings,
    // "Day and weather"). PLACEHOLDER lines, Claude's, for the author.
    // {ship} is his ship's class.
    SCOUT: {
      Calm: { mine: "she's becalmed, and your {ship} has oars.", hers: "you're becalmed, and she has oars.", neither: "there's no wind for either of you, so nobody's fast." },
      Rough: { differ: "the smaller ship shoots worse, and boarding is harder.", same: "boarding is harder." },
      Fog: "you'll only know who she is once you're on top of her.",
      Storm: "every gun does half the damage, and running away means riding it out.",
    },
    SCOUT_NAME: { Rough: "Rough seas" },
    // Text badges until the art chat's icons (§42.10).
    // #43 of the build 0.9 pins: what each weather word does, shown on hover (tap on a phone).
    EFFECTS: {
      Fair: "Fair outlook: mostly fair or calm days; no hurricane this season.",
      Unsettled: "Unsettled outlook: rough water, fog and the odd storm; a small chance of a hurricane.",
      Foul: "Foul outlook: storms and rough seas are common; a real chance of a hurricane. Make port before it hits.",
      Calm: "Calm: every ship's Speed counts as 1, except those with sweeps (cutters, sloops, royal sloops, schooners). Fewer ships about.",
      Rough: "Rough: the smaller ship takes −1 on the Exchange; grappling −1; boarders coming at you −1. Fewer ships about.",
      Fog: "Fog: you see only her class until the battle opens; the battle opens up close, and she can't run before it; far shots often go wide; the faster ship +1 to get her range; breaking off +1. Fewer ships about.",
      Storm: "Storm: a Ride Out Storm check before the batch (hull and morale at risk); every gun hit does half damage and kills half as many, both ways; far shots often go wide; firearms −1; running away means riding out the storm. Far fewer ships about.",
    },
    BADGE: { Fair: "☀ Fair", Unsettled: "☁ Unsettled", Foul: "⛈ Foul", Calm: "≈ Calm", Rough: "〰 Rough", Fog: "▒ Fog", Storm: "⛈ Storm" },

    lines: {
      // §42.7 (PLACEHOLDER, PH4: the author writes them).
      hit: "A hurricane tore through [Waters] at season's end. You took in the [Ship]'s sails and rode it out at anchor, but she'll need repairs.",
      spared: "A hurricane tore through [Waters] at season's end. Safely ensconced in the shallows, the [Ship] barely felt it.",
      elsewhere: "Word comes of a hurricane in [Waters].",
      // Hurricane 1754's fixed strike uses the season-end line (the author, December 2026).
      hitStart: "A hurricane tore through [Waters] at season's end. You took in the [Ship]'s sails and rode it out at anchor, but she'll need repairs.",
      // Hurricane 1754's storm when the captain fought in the Battle of Ocracoke:
      // it breaks over the battle, not at season's end (build 0.12 pin L-2; PLACEHOLDER).
      battleHit: "The storm that broke over the battle rages on through the night. The [Ship] rides it out at anchor, but she'll need repairs.",
      battleSpared: "The storm that broke over the battle rages on through the night. Safely ensconced in the shallows, the [Ship] barely feels it.",
      stormBatch: { clean: "The storm howls, but she rides it out.", partial: "The sea crashes across your deck, causing some damage. Nothing that can't be fixed.", setback: "The storm batters the {ship} for hours. The crew are soaked, sick and sullen." },
      // Ollie's line, the first Graveyard visit each Winter (§42.8; the author's line, final).
      ollieWinter: "Some new wrecks washed up with the latest storm. Should be some good finds out there.",
    },
  };
})();
