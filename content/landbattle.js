/* Pirate Chronicle — Land Battles: terrain, the Ocracoke maps, every number,
 * the dev scenario and the beat cards' text (§45; the Land Battles Handoff
 * (Bench rulings), the Ocracoke Beat Cards appendix; Milestone 10, PR 2).
 *
 * Ported from the Land Battles test bench (v2.1, December 12). The game is
 * now the source of truth for these numbers (D8); every number is a
 * placeholder for playtesting (the Tuning Table's Land Battles block).
 * Maps are 8 wide by 12 tall, row 0 at the top (the woods' far edge).
 * Terrain keys: . open sand, = track, R rubble/rough, F forest, S surf,
 * W water, X sandbags, B building, K wreck, G gun pit.
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});
  PC.data = PC.data || {};
  var D = (PC.data.landbattle = {});

  D.TERRAIN = {
    '.': { name: 'Open sand', cost: 1, shoot: 0, def: 0, note: 'No cover.' },
    '=': { name: 'Track', cost: 1, shoot: 0, def: 0, note: 'No cover. The column marches along it.' },
    'R': { name: 'Rubble / rough', cost: 2, shoot: -1, def: 0, note: 'Costs 2 to enter. −1 to shots at units here.' },
    'F': { name: 'Forest', cost: 2, shoot: -2, def: 0, blocks: true, hides: true, note: 'Costs 2 to enter. −2 to shots at units here, and −1 for each forest tile a shot passes through. Units here can hide.' },
    'S': { name: 'Surf', cost: 2, shoot: 1, def: 0, wade: true, note: 'Costs 2 to enter. Wading units can\'t shoot and are +1 to hit. Boarders charging into the surf get +1.' },
    'W': { name: 'Water', cost: 1, shoot: 1, def: 0, water: true, note: 'Boats only. Units in boats can\'t shoot and are +1 to hit.' },
    'X': { name: 'Sandbags', cost: 1, shoot: -2, def: 1, note: '−2 to shots at units here, +1 to defend in melee. Part of the firing line.' },
    'B': { name: 'Building', cost: 2, shoot: -2, def: 1, note: '−2 to shots at units here, +1 to defend in melee.' },
    'K': { name: 'Wreck', cost: Infinity, shoot: 0, def: 0, impass: true, note: 'Boats can\'t pass.' },
    'G': { name: 'Gun pit', cost: 1, shoot: 0, def: 0, note: 'The treeline battery. Its cover was felled by the barrage.' },
  };

  D.MAPS = {
    beach: {
      name: 'The Beach',
      // Seen from the sea, so the pirates' left (Twopenny's guns) is on the right (Playtest Pins 0.13, L3-1).
      rows: ['FFFFFFFF','FFFFFGGF','FF......','FFXRXXRX','....R..R','........','........','SSSSSSSS','WWWWWWWW','WWWWWWWW','KWWKWWKW','WWWWWWWW'],
      line: [[7,3],[5,3],[4,3],[2,3]],
      zigzag: [[5,3],[4,3]],
    },
    woods: {
      name: 'The Woods',
      rows: ['FF.==.FF','FFF=.FFF','FFF=FFFF','FF.=FFFF','FFF==FF.','F.FF=FFF','FFFF=FFF','FFF.=.FF','.FFF=FFF','FFFF=F.F','..F.=...','....=...'],
      line: [],
      zigzag: [],
    },
  };

  D.DEFAULT_TUNING = {
    dice: { cleanAt: 9, partialAt: 6, captainSkillCap: 2, woundedSkillPenalty: 1 },
    edge: { Green: -1, Ordinary: 0, Seasoned: 1, Veteran: 2 },
    damage: { volleyClean: 0.20, volleyPartial: 0.10, meleeClean: 0.20, meleeCleanBack: 0.05, meleePartial: 0.10, meleeSetbackBack: 0.10, minHit: 1, gunHpClean: 1, grapeMult: 3, grapeRange: 2 },
    units: {
      boarders: { move: 3, range: 1, volleyMult: 1, meleeMult: 1.25 },
      marksmen: { move: 2, range: 4, volleyMult: 1, meleeMult: 0.75 },
      marines: { move: 2, range: 3, volleyMult: 1, meleeMult: 1 },
      battery: { move: 0, range: 6, volleyMult: 1, meleeMult: 0.5, meleePenalty: -3 },
    },
    mods: { longRange: -1, moveThenFire: -2, throughTrees: -1, throughTreesMax: -3, pistolCharge: 1, surfCharge: 1, unaware: 2, unawareMoraleExtra: 1, rain: -1, strikeFirst: 1, prepBonus: 1, silentFirstVolley: 1, raider: 1, gunner: 1, formerMarines: 1, irishGunners: 1, zigzagExtra: 1 },
    flank: { flankRoll: 1, flankDamage: 1.25, rearRoll: 2, rearDamage: 1.5, rearMorale: 2 },
    morale: { Mutinous: 5, Low: 6, Steady: 7, High: 8, Devoted: 9, marines: 8, command: 9, twopenny: 8, band: 7, freddy: 9, perTenPct: 1, adjBreak: 1, captainLoss: 2, rallyClean: 3, rallyPartial: 1, rum: 2, grapeBoatExtra: 1, barrage1: 1 },
    leaders: { twopenny: 2, freddy: 1, bandCaptain: 0, officer: 0 },
    muster: { minCompany: 15, maxCompany: 40, menPerGun: 2 },
    forces: { twopennyMen: 30, twopennyTier: 'Seasoned', bandMen: 20, bandTier: 'Ordinary', freddyMen: 25, freddyTier: 'Veteran', twopennyGuns: 2, marineCompanies: 6, marineMen: 30 /* 33 before Playtest Pins 0.12, 2-42 */, marineTier: 'Seasoned', woodsCompanies: 4 },
    beach: { turnLimit: 10, stormTurnLimit: 8, breakScots: 0.5, breakPirates: 0.5, lineFallTiles: 3, wave2Turn: 3, rainTurn: 4, barrage1Pct: 0.10, barrage2Pct: 0.05, sandbagsKnockedOut: 2, boatMove: 2, stormBoatMove: 1 },
    woods: { turnLimit: 8, breakScots: 0.4, breakPirates: 0.5, northEdgeCompanies: 2, traps: 3, carpenterTraps: 2, thiefTraps: 1, trapPct: 0.15, trapMorale: 1, marchMove: 2, feignedMarchMove: 3, feignedBarragePct: 0.05, feignedMoraleExtra: 1 },
    navy: { turnLimit: 8, breakKey: 0.5, breakPirates: 0.5, lineTakeTiles: 3, marineCompanies: 4, marineHpMin: 0.4, marineHpMax: 0.65, marineMoraleMax: 4, routingAtStart: 2, arrivalRange: 4, arrivalMorale: 2, freddyTurn: 3 },
    bands: { routBefore: 6, hardWinAt: 0.40 },
    aftermath: { killedShare: 0.5, surgeonShift: 0.25, casualtyMoralePer: 5, casualtyMoraleCap: 10, Rout: 20, Win: 15, HardWin: 10, Loss: 0, Disaster: -5 },
    rules: { breakCountsWholeForce: true, fireIgnoresRange: true, opposedMeleeEdge: false, routedOffCountsLost: true, rainOnWoods: true },
    dev: { showNumbers: false, aiDelayMs: 650 },
  };

  D.OFFICER_TYPES = ['Raider', 'Gunner', 'Navigator', 'Carpenter', 'Cooper', 'Surgeon'];
  D.DEFAULT_SCENARIO = {
    side: 'pirate', plan: 'hold', speech: 'clean', readWeather: 'partial', freddy: true, brother: false,
    prep: 'muskets', position: 'musket',
    doubleAgent: false, keepWatch: 'partial', shipGunnery: 1, wantedManLie: false,
    crewMen: 80, crewTier: 'Seasoned', moraleBand: 'Steady', dread: 0,
    officers: ['Raider', 'Gunner', 'Cooper', 'Carpenter', '', ''],
    captain: { Swordsmanship: 1, Marksmanship: 1, Leadership: 1, Gunnery: 1, Endure: 1, Grit: 1, ReadPeople: 0 },
    tags: { formerMarines: false, irishGunners: false, nativeScouts: false },
    professions: { soldier: false, thief: false },
    flankersRevealed: false,
    // From the game's scene (M10 PR 5): the scene asked between the barrages (b4: its choice) and said "Fire!".
    fromScene: false, b4: 0,
    // Key's side (M10 PR 6): the bombardment's target (0 fire, 1 the sandbags, 2 the guns) and its Gunnery result.
    gunAim: 0, gunResult: null,
  };

  D.DEFAULT_BEAT_TEXT = {
    b4: { title: 'Between the barrages (scene stand-in)', text: 'Stand-in for the council scene\'s own choice between the barrages. In the game the scene\'s text and choices set this; no card shows.', choices: ['Ensure your musket is dry.', 'Repair your defenses.', 'Rally the men.'] },
    fire: { title: '"Fire!" (scene stand-in)', text: '\u201cFire!\u201d Twopenny gives the order, and your firing line opens up with a crackling volley.', choices: ['Continue'] },
    sand: { title: 'The piper', text: "As the first boat grinds onto the sand and the marines pour out, a piper begins playing an energetic tune on a set of bagpipes. He plants his feet in the shallows as the marines form up on the beach, and down your line, a few pirates' heads pop up over the sandbags to take a look.", choices: ['Steady the line.', 'Aim for the piper.', 'Let him play.'], results: { c0: { clean: 'You hurry up and down the line, slapping your men on the shoulder. Heads go back down behind the sandbags.', partial: 'Most of the men keep their heads down, but a few keep staring at the piper.', setback: "Nobody listens to you. They're all listening to the piper instead." }, c1: { clean: "You fire a single shot that zips through the marines' half-formed line, and the piper drops into the surf. His pipes let out a long, dying wail. The marines glance back nervously as the beach falls silent.", partial: "You fire a single shot that sails just over the piper's head. He flinches, and the tune falls apart. When he starts again, he plays softer.", setback: 'You fire a shot that sails clean over the piper and the assembling marines. He grins and plays louder.' } } },
    rain: { title: 'The rain comes', text: "The drizzle that's been falling since dawn turns into a downpour. Men on both sides curse as the powder in their musket pans turns to paste. Out in the harbor, the waves toss the last of the boats as they row for the beach.", choices: ['Carry on.'] },
    waver: { title: 'Twopenny', text: "As {unit} starts to fall back, Twopenny runs at them, red-faced, coat flapping in the wind and swinging his cutlass wildly. The men turn back to face the marines rather than the Beach Captain's wrath.", choices: ['Carry on.'] },
    duel: { title: 'The lieutenant', text: 'An officer shoves his way to the front of the fight, saber drawn, and cuts his way toward you. As your men edge back to clear space around him, they look to you nervously.', choices: ['Draw your sword and step toward him.', 'Stay with your men.'], results: { c0: { clean: 'A short clash of steel is all it takes. You knock his sword from his hand, open his face with a backhand cut, and run him through.', partial: 'You trade cuts until he falls back among his men. Your own men roar as you urge them forward.', setback: "He's quicker than you expected and drives you back. You lose your footing and stumble into your own men." } } },
    woodsWait: { title: 'Waiting in the trees', text: 'The first gold coats appear between the leaves as the marines trudge up the narrow deer track. Men hold their breath around you, waiting for the moment to strike.', choices: ['Raise a hand and hold them.'], results: { c0: { clean: "Nobody moves a muscle. The column marches past close enough to smell, with no idea you're lurking in the brush.", partial: 'A branch snaps, and several marines glance nervously into the trees. They march on, more warily.', setback: 'A shot cracks out of the trees, far too early. Your position is given away as the marine lieutenant begins barking orders. The column swings around and begins firing into the brush.' } } },
    sprung: { title: 'The ambush is sprung', text: "The woods erupt in flame and smoke. The marines scatter for cover as their officer's voice carries over the sound of gunfire, shouting orders, trying to pull the column back together.", choices: ['Watch how they move.', 'Keep firing, lads!'], results: { c0: { clean: 'Every marine keeps looking to the lieutenant for orders. Break his company, and they\'ll run. Then you spot something else: beyond the track, more gold coats moving up through the woods.', partial: 'Every marine keeps looking to the lieutenant for orders. Break his company, and they\'ll run.', setback: "Through the chaos and smoke, you can't make out much beyond the marines nearest you." } } },
    trap: { title: 'The first trap', text: 'A tripwire snaps, and a log the size of a mainmast comes swinging down out of the trees. It plows straight through a unit of marines as the rest dive out of the way.', choices: ['Carry on.'] },
    flankers: { title: 'Flankers!', text: 'With a shout, gold coats burst out of the undergrowth beside {unit}, bayonets fixed, charging from a flank nobody was watching. Your men spin around and scramble to fend them off.', choices: ['Carry on.'] },
    freddy: { title: 'Freddy Fearless', text: 'With a roar, Freddy Fearless and his pirates burst out of the trees and rush toward the startled marines. "Shred them to bits, boys!" Freddy bellows as he plunges into the fray.', choices: ['Carry on.'] },
    brother: { title: 'Your brother', text: "Through the smoke, you see [Brother] go down amid the defenders, clutching his leg. The fighting swallows him up.", choices: ['Get him out of there!', 'Hold the line.'], results: { c0: { line: 'You drag your brother out of the fighting. He grips your arm thankfully, before you take his place at the front of his company.' }, c1: { line: '' } } },
    gunnery: { title: 'Your guns (scene stand-in)', text: '\u201cCaptain!\u201d shouts [Quartermaster] over the thundering of the allied guns. \u201cWe\u2019re prepared to fire on your order!\u201d (Stand-in for the bombardment scene\'s own choice and Gunnery check; no card shows in the game.)', choices: ['Fire!', 'Aim at the sandbags between the buildings!', 'Aim at those cannons in the treeline!'], results: { c0: { clean: 'Your gunners hit their mark, pounding the target mercilessly.', partial: 'Several of your shots hit their intended target, but most sail high.', setback: "You can't make out where your shots land through the smoke." }, c1: { clean: 'Your gunners hit their mark, pounding the target mercilessly.', partial: 'Several of your shots hit their intended target, but most sail high.', setback: "You can't make out where your shots land through the smoke." }, c2: { clean: 'Your gunners hit their mark, pounding the target mercilessly.', partial: 'Several of your shots hit their intended target, but most sail high.', setback: "You can't make out where your shots land through the smoke." } } },
    arrival: { title: 'The boats go in (scene stand-in)', text: 'Your crew gathers their weapons and scrambles into the boats. In only a matter of minutes, you and your men have rowed furiously through the shallows and entered the harbor, with a hail of musketballs whizzing overhead. (Stand-in for the opening of Turning the Tide; no card shows in the game.)', choices: ['Carry on.'] },
    doubleAgent: { title: 'Twopenny sees you', text: 'Through the smoke, you lock eyes with Twopenny. "Two-faced bastard!" he shouts, before spitting into the sand. A cloud of smoke drifts between you, and he turns back to his men.', choices: ['Carry on.'] },
    freddyNavy: { title: 'Freddy Fearless', text: 'Freddy Fearless crashes out of the trees on your left, his crew roaring behind him. He spots you and grins around his cigar. "You! Should\'ve finished me when you had the chance. Freddy won\'t make the same mistake!"', choices: ['Meet him.'] },
    twopennyChase: { title: 'Twopenny', text: 'You\'re close enough to see the gull feathers in his hat. Twopenny glances back, grimaces, and ducks into the trees.', choices: ['Carry on.'] },
    brotherNavy: { title: 'Your brother', text: 'On the other side of the beach, you spot your brother, [Brother], fighting hard alongside the pirates. You lock eyes, and he wavers. For a heartbeat neither of you moves, before the battle carries you away from each other again.', choices: ['Carry on.'] },
    captainWounded: { title: "You're hit", text: "A blade plunges into your side. You fall back behind your men, clutching the wound, but you're still on your feet.", choices: ['Fight on.'] },
    captainDown: { title: 'You fall', text: 'The butt of a musket smashes you in the forehead, and your vision grows black. The sounds of battle drift away as you feel hands under your arms, dragging you back behind the line.', choices: ['Continue.'] },
  };

})();
