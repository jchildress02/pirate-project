/* Pirate Chronicle — the eight playtest captains (S31 §2), shared by
 * tools/campaign_sim.js and tools/matchup_sim.js. */
"use strict";
var PC = globalThis.PC;
// ---- The eight captains (S31 §2) ------------------------------------------------
// training lists the creator's six points (cap 2); free is the profession's
// free point. eng: the worst odds (Combat Advantage) each captain will take
// on, by kind (null: never). ashore: actions a season ashore.

var CAPTAINS = [
  { name: "Flinty Beard", set: "flinty", age: 38, prof: "Sailor", free: "Ride Out Storm", stats: ["Command", "Seamanship", "Grit"],
    training: { Leadership: 2, Maneuver: 2, Navigate: 1, "Ride Out Storm": 1 }, traits: ["Weatherwise", "Loyal"], flaw: "Proud",
    tags: ["Storm-Born", "Gunner's Eye", "Dead Reckoner"], mentor: { type: "Navigator", voice: "Old Salt" },
    letter: true, base: "norfolk", eng: { Trade: -1, Hybrid: 0, War: 2, Pirate: 0 }, crew: "recruit", split: "yearly", ashore: 2, bounties: true },
  { name: "Dewey Test", set: "dewey", age: 22, prof: "Soldier", free: "Marksmanship", stats: ["Daring", "Charm", "Command"],
    training: { Swordsmanship: 2, Board: 2, Leadership: 1, Maneuver: 1 }, traits: ["Bold", "Idealist"], flaw: "Reckless",
    tags: ["Silver Tongue"], mentor: { type: "Raider", voice: "Daredevil" },
    letter: false, base: "ocracoke", eng: { Trade: -1, Hybrid: -1, War: 1, Pirate: -1 }, board: "bold", crew: "recruit", split: "pressure", ashore: 1 },
  { name: "Rat Bastard", set: "rat_bastard", age: 31, prof: "Merchant", free: "Haggle", stats: ["Cunning", "Charm", "Seamanship"],
    training: { Forge: 2, Outrun: 2, Haggle: 1, Appraise: 1 }, traits: ["Shrewd", "Hard Bargainer"], flaw: "Greedy",
    tags: ["Smuggler's Friend", "Hauler"], mentor: { type: "Navigator", voice: "Penny-Pincher" },
    letter: false, base: "ocracoke", eng: { Trade: 0, Hybrid: 1, War: null, Pirate: 1 }, crew: "recruit", split: "never", ashore: 2, forge: true, sellHulls: true,
    articles: { share: "captains_due", chest: "captains_chest" } },
  { name: "Gallant LeFleur", set: "gallant", age: 33, prof: "Aristocrat", free: "Swordsmanship", stats: ["Charm", "Daring", "Cunning"],
    training: { "Strike First": 2, Persuade: 2, Board: 1, Leadership: 1 }, traits: ["Refined", "Cool-Headed"], flaw: "Proud",
    tags: ["Silver Tongue", "Flatterer"], mentor: { type: "Navigator", voice: "By-the-Book" },
    letter: true, base: "norfolk", eng: { Trade: -1, Hybrid: 0, War: 2, Pirate: 0 }, crew: "release", split: "yearly", ashore: 2, bounties: true },
  { name: "Hugh Mungus", set: "hugh", age: 24, prof: "Soldier", free: "Hold Your Ground", stats: ["Daring", "Grit", "Command"],
    training: { Brawling: 2, Board: 2, Intimidate: 2 }, traits: ["Fearless", "Stubborn"], flaw: "Hot-Tempered",
    tags: ["Brute"], mentor: { type: "Raider", voice: "Bloodthirsty" },
    letter: false, base: "ocracoke", eng: { Trade: -2, Hybrid: -1, War: 1, Pirate: -1 }, board: "bold", crew: "recruit", split: "pressure", ashore: 1 },
  { name: "Skully Bones", set: "skully", age: 35, prof: "Soldier", free: "Marksmanship", stats: ["Command", "Daring", "Grit"],
    training: { Intimidate: 2, Board: 2, Leadership: 1, Discipline: 1 }, traits: ["Vengeful", "Stern"], flaw: "Glory-Hungry",
    tags: ["Brute", "Sharpshooter"], mentor: { type: "Raider", voice: "Frightening" },
    letter: false, base: "ocracoke", eng: { Trade: -1, Hybrid: 0, War: 2, Pirate: 0 }, board: "bold", crew: "execute", split: "pressure", ashore: 1,
    articles: { share: "captains_due", quarter: "no_quarter", discipline: "strict" } },
  { name: "Anne Reed", set: "anne", age: 19, prof: "Thief", free: "Chase & Climb", stats: ["Cunning", "Daring", "Seamanship"],
    training: { Forge: 2, Outrun: 2, Maneuver: 1, Navigate: 1 }, traits: ["Wary", "Inventive"], flaw: "Distrustful",
    tags: ["Cutpurse"], mentor: { type: "Navigator", voice: "Secretive" },
    letter: false, base: "ocracoke", eng: { Trade: 0, Hybrid: 1, War: null, Pirate: 1 }, crew: "recruit", split: "pressure", ashore: 2, forge: true },
  { name: "Mary Bonny", set: "mary", age: 30, prof: "Official", free: "Petition", stats: ["Charm", "Cunning", "Command"],
    training: { Persuade: 2, Haggle: 2, Leadership: 1, Navigate: 1 }, traits: ["Honest Face", "Shrewd"], flaw: "Easily Flattered",
    tags: ["Silver Tongue", "Investigator"], mentor: { type: "Navigator", voice: "Kindly" },
    letter: true, base: "norfolk", eng: { Trade: 0, Hybrid: 1, War: 2, Pirate: 1 }, crew: "recruit", split: "yearly", ashore: 3, bounties: true },
];

// Build a captain through the real creator.
function draftFor(cp) {
  var d = PC.creator.blankDraft(), D = PC.data.creator;
  var parts = cp.name.split(" ");
  d.first = parts[0]; d.last = parts.slice(1).join(" ");
  d.age = cp.age; d.portraitSet = cp.set; d.homeCity = "Charleston";
  d.profession = cp.prof; d.freePoint = cp.free; d.loss = "A";
  cp.stats.forEach(function (s) { d.stats[s] += 1; });
  d.training = Object.assign({}, cp.training);
  d.traits = cp.traits.slice(); d.flaw = cp.flaw; d.tags = cp.tags.slice();
  D.DEBUFFS.forEach(function (x) { if (d.debuffs.length < PC.creator.debuffsRequired(d) && !PC.creator.blockedBy(d, x.id)) d.debuffs.push(x.id); });
  var mset = PC.creator.mentorPortraitChoices(d)[0];
  d.mentor = { first: "Old", last: "Hand", portraitSet: mset.set, type: cp.mentor.type, voice: cp.mentor.voice, secondary: null };
  D.OFFICER_TRAITS.some(function (t) { if (t.id !== cp.mentor.voice && !PC.creator.secondaryBlocked(d, t.id)) { d.mentor.secondary = t.id; return true; } return false; });
  d.shipName = "Sim";
  var errs = PC.creator.allErrors(d);
  if (errs.length) throw new Error(cp.name + ": " + errs.map(function (e) { return e.message; }).join("; "));
  return d;
}
module.exports = { CAPTAINS: CAPTAINS, draftFor: draftFor };
