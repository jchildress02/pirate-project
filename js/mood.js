/* Pirate Chronicle — which mood a screen takes (the Art Overhaul Build Plan §4).
 *
 *   PC.mood.of(state)   { mood, ornament } for the screen now showing
 *
 * The moods' colors are css/moods.css. The ornament is the divider: rope for
 * havens, iron for lawful ports, a skull and cutlasses for setpieces. Engine
 * side only: no DOM.
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});

  // The Battle of Ocracoke's scenes by where they happen; the rest is Battle.
  var SETPIECE = {
    revelry: /^sp1_pir_(reveal|speech|council)|^sp1_key_report_lost/, // and Key's office by candlelight, after a defeat
    daylight: /^sp1_key$|^sp1_key_(\d|close|departure|plan|wharf|report|snub)/,
    storm: /storm|founder|^sp1_pir_(escape(_\d)?|prep|position|ra_beach|ra_ship|ra_sea)$/, // the day of the battle: grey, black clouds, rain
    shore: /^sp1_pir_(or_end|ra_end)|^sp1_key_davey$/,
  };

  // A place in a town, or the town itself with no place.
  function place(state, node, p) {
    var nd = PC.data.nodes[node] || {};
    // Ocracoke's first visit: bright day out of doors, the Graveyard too. The wood the stash is in stays dark.
    var day = PC.node.firstDay(state, node);
    if (p === "stash" || (!day && (p === "graveyard" || p === "sandbar"))) return "grotto";
    if (p === "tavern") return "revelry";
    if (nd.kind === "ocean") return "shore";
    if (node === "ocracoke" && PC.ocrAfter && PC.ocrAfter.ruined(state)) return "battle";
    if (node === "norfolk" || (node === "ocracoke" && PC.ocrAfter && PC.ocrAfter.admiralty(state))) return "daylight";
    if (day && p !== "merchant") return "daylight";
    // Indoors by candlelight; everything out of doors is moonlit (the docks and the clerk's tent since PR 5).
    return p === "merchant" || p === "admiralty" ? "revelry" : "shore";
  }
  function here(state) { return state.location ? PC.node.here(state) : null; }

  // Looking for a prize takes its colors from the weather; the Battle colors
  // start with the battle (1-26). Storm and fog keep their own throughout.
  function hunt(g) {
    var cond = (g.battle && g.phase === "battle" && g.battle.condition) || (g.batch && g.batch.condition) || g.condition;
    if (cond === "Storm") return "storm";
    if (cond === "Fog") return "fog";
    if (!g.script && LOOKING.indexOf(g.phase) >= 0) return cond === "Rough" ? "rough" : "shore";
    return "battle";
  }
  var LOOKING = ["scout", "empty", "batchEnd"];
  function scene(state) {
    var id = state.current.sceneId || "", meta = (PC.scenes.sceneMeta && PC.scenes.sceneMeta(id)) || {};
    if (/^sp1_/.test(id)) {
      for (var m in SETPIECE) if (SETPIECE[m].test(id)) return m;
      return "battle";
    }
    return place(state, here(state) || "ocracoke", meta.place || (state.location && state.location.place));
  }

  function of(state) {
    var c = (state && state.current) || {}, g = state && state.minigame, m = "shore", orn = null;
    switch (c.screen) {
      case "node": m = place(state, here(state), state.location && state.location.place); break;
      case "map": case "split": m = "revelry"; break;
      case "jail": m = "storm"; orn = "iron"; break;
      case "shipless": m = place(state, here(state), null); break;
      case "landbattle": m = "battle"; orn = "skull"; break;
      case "mutiny": m = "battle"; break;
      case "event": m = /ve_w0[1-3]/.test(((state.voyage || {}).cur || {}).id || "") ? "storm" : "shore"; break;
      case "minigame":
        m = !g ? "shore" : g.kind === "hunt" ? hunt(g) : g.kind === "dive" ? (PC.node.firstDay(state) ? "daylight" : "grotto") : "revelry";
        if (g && g.script) orn = "skull";
        break;
      case "scene": m = scene(state); if (/^sp1_/.test(c.sceneId || "")) orn = "skull"; break;
    }
    return { mood: m, ornament: orn || (m === "daylight" && !PC.node.firstDay(state) ? "iron" : "rope") };
  }

  PC.mood = { of: of, place: place, ALL: ["shore", "bayou", "revelry", "grotto", "battle", "storm", "fog", "rough", "daylight"] };
})();
