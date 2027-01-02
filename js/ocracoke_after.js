/* Pirate Chronicle — Ocracoke after the Battle of Ocracoke (Post-Setpiece
 * Ocracoke, Part 1; Milestone 10, PR 7).
 *
 * state.world.ocracoke = { holder: "pirate" | "admiralty", since, why } once
 * the battle (or the default) has settled who holds the island (1.1).
 *   settle(state, holder, why): both states' changes (1.2): prosperity to 10,
 *     holdings destroyed as in a raid; the Admiralty's (1.4): Davey gone, the
 *     new Minors Friendly for a captain who helped take it; a letter of Key's
 *     revoked if its holder fought for the pirates (§39.2 cross-loyalties).
 *   sync(state): swaps the Admiralty-held node record (content/ocracoke_after.js)
 *     in for Ocracoke's, and the drinking and dice pools with it. It runs
 *     whenever a save is made or loaded and on arriving, entering and
 *     listing the places, so the record always matches the save in hand.
 *   The default (1.1): at the end of Hurricane 1754, with no battle fought,
 *     the Admiralty takes the island, as news.
 * Engine file: no DOM.
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});
  function D() { return PC.data.ocracokeAfter; }
  function L() { return D().LINES; }
  function rec(state) { return state.world && state.world.ocracoke; }
  function holder(state) { var r = rec(state); return r ? r.holder : null; }
  function admiralty(state) { return holder(state) === "admiralty"; }
  function stamp(state) { return PC.state.stamp(state); }

  // The rest of Hurricane 1754 after a pirate-held outcome: ruined.
  function ruined(state) { var r = rec(state); return !!(r && r.holder === "pirate" && r.since === stamp(state)); }
  // A captain who helped win doesn't pay the due here again (1.2).
  function feeWaived(state, id) {
    if (id !== "ocracoke") return false;
    var F = state.flags;
    return (holder(state) === "pirate" && !!F.held_the_bar) || (admiralty(state) && !!F.ocr_key_victory);
  }

  var POOLS = null;
  function sync(state) {
    if (!D() || !state || !state.world) return;
    var adm = admiralty(state);
    PC.data.nodes.ocracoke = adm ? D().ADMIRALTY : D().PIRATE;
    // Its people are drawn at once: the captain may be standing in port when it
    // changes hands, with no arrival to do it (the Tavern wouldn't open). This
    // also mends a save made before the fix.
    if (adm && state.nodes && state.nodes.ocracoke) D().ADMIRALTY.slots.forEach(function (sl) { PC.npcs.fillSlot(state, sl); });
    // The Colonial Officer drinks and dices here now (1.4).
    var mg = PC.data.minigames;
    ["drinking", "dice"].forEach(function (k) {
      var g = mg && mg[k];
      if (!g || !g.pools) return;
      POOLS = POOLS || {};
      if (!(k in POOLS)) POOLS[k] = g.pools.ocracoke;
      g.pools.ocracoke = adm ? g.pools.norfolk : POOLS[k];
    });
  }

  // ---- Settling the island (1.1-1.4) ------------------------------------------------
  function settle(state, who, why) {
    if (rec(state)) return false;
    state.world.ocracoke = { holder: who, since: stamp(state), why: why || null };
    var F = state.flags;
    F.sp1_settled = true;
    // Both states (1.2): prosperity to the bottom; holdings destroyed as in a raid.
    if (state.nodes && state.nodes.ocracoke) state.nodes.ocracoke.prosperity = 10;
    if (PC.holdings && PC.holdings.raid) PC.holdings.raid(state, "ocracoke");
    // The captain who fought for the pirates holding Key's letter (§39.2):
    // Finch identifies the ship; the letter is revoked, Key's regard −2.
    if (F.sp1_started && !F.sp1_key_joined && PC.letters && state.letter && state.letter.issuer === "key") {
      PC.letters.giveUp(state);
      PC.letters.addRegard(state, "key", -2);
      F.key_letter_revoked = true;
      PC.state.addLog(state, "Finch identified your ship at Ocracoke. Key's letter is revoked.");
    }
    if (who === "admiralty") {
      // Davey disappears unless he's aboard (pinned: St. Augustine, after Jack).
      if (F.davey_at_tavern) { F.davey_at_tavern = false; F.davey_gone = true; }
      sync(state);
      // The new keeper, provisioner and shipwright: Friendly for a captain
      // who helped take the island, otherwise Neutral.
      if (F.ocr_key_victory) D().ADMIRALTY.slots.forEach(function (sl) {
        if (sl.id.indexOf("ocr_adm_") !== 0) return;
        PC.npcs.fillSlot(state, sl);
        PC.npcs.moveRung(state, sl.id, PC.npcs.RUNG_VALUE.Friendly - PC.npcs.rung(state, sl.id));
      });
    } else sync(state);
    PC.state.addLog(state, "Ocracoke is " + (who === "admiralty" ? "held by the Admiralty" : "still in pirate hands, in ruins") + ".");
    return true;
  }

  // ---- The places (1.3, 1.5) --------------------------------------------------------
  // A lock and tooltip for a place, or null.
  function placeLock(state, place) {
    if (!state.location || state.location.node !== "ocracoke" || place === "ship") return null;
    if (ruined(state)) return L().ruinedTooltip;
    // The foundered captain's stand-in landing under the Admiralty: only a
    // cutter and leaving (1.5).
    if (admiralty(state) && state.shipless && state.flags.sp1_foundered) return L().founderedTooltip;
    return null;
  }
  function blurb(state) {
    if (ruined(state)) return L().ruinedBlurb;
    return null;
  }

  // ---- Arrival lines (2.1-2.3) ---------------------------------------------------------
  // The line that opens the arrival popup, or null for the usual.
  function arrivalLines(state, id) {
    if (id !== "ocracoke" || !rec(state)) return [];
    var seen = (state.seen = state.seen || {}), out = [];
    if (ruined(state)) return [L().ruinedArrival];
    if (holder(state) === "pirate") {
      if (PC.state.seasonName(state) === "Winter" && !seen.ocr_after_winter) { seen.ocr_after_winter = true; out.push(L().winterFirst); }
      return out;
    }
    if (!seen.ocr_adm_first) {
      seen.ocr_adm_first = true;
      out.push(state.flags.ocr_key_victory ? L().admFirstHelped : L().admFirst);
      // Finch's glance only for a captain who agreed to join Key's attack and
      // never came (Playtest Pins 0.12, 2-46).
      if (state.flags.ocracoke_invited && (!state.flags.sp1_key_joined || state.flags.sp1_key_deserted)) out.push(L().finch);
    } else out.push(L().admLater);
    return out;
  }
  // The Winter Docks line, once (2.2).
  function docksLine(state) {
    if (holder(state) !== "pirate" || PC.state.seasonName(state) !== "Winter" || state.time.year !== 1754) return null;
    var seen = (state.seen = state.seen || {});
    if (seen.ocr_after_docks) return null;
    seen.ocr_after_docks = true;
    return L().winterDocks;
  }

  // ---- The default (1.1) ---------------------------------------------------------------
  // The end of Hurricane 1754 with no battle fought: the Admiralty takes it.
  function seasonEnd(state, out) {
    if (PC.state.seasonName(state) !== "Hurricane" || state.time.year !== 1754) return;
    // He turned back from the attack (Davey's scene): it's settled, but the news is still to come.
    var turned = state.flags.sp1_key_deserted && rec(state) && !(state.seen || {}).ocr_adm_first;
    if (rec(state) && !turned) return;
    if (!turned) { state.flags.ocr_default = true; settle(state, "admiralty", "default"); }
    out.lines.push(L().defaultNews);
    if (out.chips) out.chips.push({ icon: "port", text: "Ocracoke falls to the Admiralty", ink: "bad" });
  }

  // Freddy, aboard after outrunning the fleet, leaves at the next port (P3, 1B).
  function freddyLeaves(state) {
    if (!state.flags.freddy_left_angry || !state.flags.freddy_aboard) return null;
    state.flags.freddy_aboard = false;
    return L().freddyLeaves;
  }

  // The Finch rumor at Admiralty-held Ocracoke (2.7).
  function nodeRumors(state) {
    if (!admiralty(state) || PC.node.here(state) !== "ocracoke") return [];
    return [{ line: { id: "node_finch_commander", type: "Node", text: L().finchRumor } }];
  }

  if (PC.world && PC.world.hook) PC.world.hook("beforeUpkeep", seasonEnd);

  PC.ocrAfter = {
    holder: holder, admiralty: admiralty, ruined: ruined, feeWaived: feeWaived, sync: sync, settle: settle,
    placeLock: placeLock, blurb: blurb, arrivalLines: arrivalLines, docksLine: docksLine, seasonEnd: seasonEnd,
    freddyLeaves: freddyLeaves, nodeRumors: nodeRumors,
  };
})();
