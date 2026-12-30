/* Pirate Chronicle — drawing the screen: the towns' icons on the chart.
 *
 *   UI.townIcon(id, flag)   a town's landmark, flying "avalon", "frisia" or no flag
 *
 * The author approved these on December 29, 2026 (Menu Design Rulings, "The
 * town icons"; the canvas's IconSheet). Each is a few shapes on a 70 × 70
 * square, drawn twice: once fat and pale, so it stands clear of the chart, and
 * once in ink. A shape is a letter and its path: f filled with ink, p with the
 * pale, l an ink line and q a pale one (their width first), b pale with an ink
 * edge, c a dot, g and / a turned group. flag is where its pole stands: x, the
 * top, the foot, and -1 if it blows to the left. The Hidden Haven and Lilyhook's islet wait until they're found.
 */
(function () {
  "use strict";
  var PC = (globalThis.PC = globalThis.PC || {});
  var UI = PC.ui;
  var INK = "#2e1c0e", PALE = "#f8edd2", HALO = "#f6ead0", FLAG = { avalon: "#d9a21c", frisia: "#cf6a22" };
  var TOWN = {
    norfolk: { flag: [18, 1, 11], art: ["f M4 56Q32 51 60 56V59Q32 62 4 59Z", "f M8 42Q10 54 20 56H50Q58 52 60 40L50 43H16Z", "q 2 M17 47H53", "q 1.6 M20 42V52M29 43V53M38 43V53M47 43V52", "f M12 56L16 10H21L24 56H19L18.5 30L17 56Z", "f M14 10H52V15H14Z", "l 3 M20 26L34 15", "l 2.5 M46 15V32", "f M41 32H51V38H41Z"] },
    edenton: { flag: [32, -3, 6], art: ["f M4 56Q32 51 60 56V59Q32 62 4 59Z", "f M8 32H56V56H8Z", "f M5 33L32 21L59 33V36H5Z", "f M25 24V14H39V24Z", "f M24 14Q32 2 40 14Z", "p M13 40h4v8h-4z", "p M20 40h4v8h-4z", "p M40 40h4v8h-4z", "p M47 40h4v8h-4z", "p M28 56V44Q32 39 36 44V56Z", "p M29 17h2.5v5h-2.5z", "p M33 17h2.5v5h-2.5z"] },
    ocracoke: { flag: [17, 14, 28], art: ["f M4 56Q32 51 60 56V59Q32 62 4 59Z", "f M6 56V40H28V56Z", "f M2 41L17 27L32 41Z", "f M30 56V44H46V56Z", "f M27 45L38 34L49 45Z", "p M11 44h5v5h-5z", "p M20 56V46H25V56Z", "p M36 48h5v5h-5z", "f M50 56Q54 40 48 20L52 19Q58 40 55 56Z", "f M50 20Q42 10 32 16Q41 16 48 22Q38 22 36 31Q43 24 51 22Q56 25 58 33Q61 24 54 20Q60 17 64 20Q60 10 51 19Q48 9 41 7Q46 12 50 20Z"] },
    wilmington: { flag: [32, 2, 14], art: ["f M4 56Q32 51 60 56V59Q32 62 4 59Z", "f M6 28H58V56H6Z", "f M4 24H60V29H4Z", "f M17 25L32 13L47 25Z", "p M20 29H44V56H20Z", "f M20 29H24V56H20ZM27 29H30.5V56H27ZM33.5 29H37V56H33.5ZM40 29H44V56H40Z", "p M9 34h3.5v6h-3.5z", "p M14 34h3.5v6h-3.5z", "p M47 34h3.5v6h-3.5z", "p M52 34h3.5v6h-3.5z", "p M9 45h3.5v6h-3.5z", "p M14 45h3.5v6h-3.5z", "p M47 45h3.5v6h-3.5z", "p M52 45h3.5v6h-3.5z", "f M9 24V17H14V24ZM50 24V17H55V24Z"] },
    talanee: { art: ["f M4 56Q32 51 60 56V59Q32 62 4 59Z", "f M4 56V44Q6 27 32 27T60 44V56Z", "q 1.8 M12 56V38M22 56V32M42 56V32M52 56V38", "q 1.8 M5 46H59", "p M26 56V46Q32 38 38 46V56Z", "l 3 M32 24Q26 19 32 14T31 4", "l 2.2 M40 25Q36 21 40 17"] },
    charleston: { flag: [57, 28, 48, -1], art: ["f M4 56Q32 51 60 56V59Q32 62 4 59Z", "f M12 56V28H22V56ZM42 56V34H51V56Z", "f M10 28L17 4L24 28Z", "f M40 34L46.5 13L53 34Z", "f M22 56V40L32 32L42 40V56Z", "f M4 56V46H12V56ZM51 56V47H60V56Z", "p M15 33h4v6h-4z", "p M15 43h4v6h-4z", "p M44.5 39h4v6h-4z", "p M29 56V48Q32 43 35 48V56Z", "l 1.8 M17 5V-1M14.5 1.5H19.5M46.5 14V8M44 10.5H49"] },
    beaufort: { flag: [32, -3, 7], art: ["f M4 56Q32 51 60 56V59Q32 62 4 59Z", "f M27 56Q30 44 24 34L30 37L32 30L36 37L42 33Q36 44 39 56Q44 56 47 58H19Q23 56 27 56Z", "f M6 34Q-1 26 8 21Q8 11 20 13Q26 4 36 9Q48 5 51 15Q63 17 59 28Q61 36 51 35Q42 40 32 34Q20 40 6 34Z", "l 2.6 M10 34V44M16 36V48M46 36V48M53 35V44", "q 2 M15 24Q20 19 26 23M34 17Q41 14 45 20M38 28Q44 25 50 28"] },
    savannah: { flag: [15, 0, 12], art: ["f M4 56Q32 51 60 56V59Q32 62 4 59Z", "f M10 56V30L20 20L26 27L30 23L33 31L40 27V56Z", "f M12 27V11H18V22Z", "p M15 35h5v6h-5z", "p M26 35h5v6h-5z", "p M15 46h5v6h-5z", "p M26 56V46H33V56Z", "f M48 56Q51 42 48 30L51 30Q53 42 53 56Z", "l 2.4 M49.5 32Q47 22 41 18M49.5 32Q51 20 57 14M48.5 26L44 13M52 24L51 11M54.5 19L61 19M50.5 40L58 31"] },
    staugustine: { flag: [32, 13, 37], art: ["f M4 56Q32 51 60 56V59Q32 62 4 59Z", "f M2 56L6 34H20L22 40H42L44 34H58L62 56Z", "f M6 34V29H10V32H13V29H16V32H20V34ZM44 34V29H48V32H51V29H54V32H58V34ZM22 40V36H26V39H30V36H34V39H38V36H42V40Z", "p M27 56V49Q32 43 37 49V56Z", "p M10 41h3.5v5h-3.5z", "p M51 41h3.5v5h-3.5z", "q 1.8 M6 50H22M42 50H58"] },
    nassau: { flag: [46, 37, 56], art: ["f M4 56Q32 51 60 56V59Q32 62 4 59Z", "f M22 56L26 26H40L44 56Z", "f M24 27Q33 14 42 27Z", "p M30 56V47Q33 43 36 47V56Z", "p M31 35h4v5h-4z", "g rotate(38 33 24)", "f M32 24V1H34V24Z", "b 1.8 M34 3H41V19H34Z", "l 1.4 M34 8H41M34 13.5H41", "/", "g rotate(128 33 24)", "f M32 24V1H34V24Z", "b 1.8 M34 3H41V19H34Z", "l 1.4 M34 8H41M34 13.5H41", "/", "g rotate(218 33 24)", "f M32 24V1H34V24Z", "b 1.8 M34 3H41V19H34Z", "l 1.4 M34 8H41M34 13.5H41", "/", "g rotate(308 33 24)", "f M32 24V1H34V24Z", "b 1.8 M34 3H41V19H34Z", "l 1.4 M34 8H41M34 13.5H41", "/", "c 33 24 3.2"] },
    haven: { art: ["f M4 56Q32 51 60 56V59Q32 62 4 59Z", "f M6 56Q8 30 30 28Q54 27 58 56Z", "p M22 56Q22 40 32 40T43 56Z", "f M30 28Q33 20 30 10L34 9Q38 19 35 28Z", "f M31 10Q24 3 17 8Q24 8 29 12Q22 13 21 20Q27 14 32 12Q38 14 40 20Q42 13 36 11Q42 8 47 11Q42 3 33 9Z"] },
    islet: { art: ["l 2.5 M4 58q5 -4 10 0t10 0t10 0t10 0t10 0t6 0", "f M8 52L16 36L30 40L52 32L58 38Q52 50 40 53Z", "l 3.4 M24 40L15 8M40 37L36 12", "l 2.6 M10 17L24 13M31 20L44 17", "b 1.5 M15 14L24 14L20 27L17 22Z", "q 1.8 M16 46L48 40"] },
  };
  function shape(s, halo) {
    var k = s[0], rest = s.slice(2), w = 0, i;
    if (k === "/") return "</g>";
    if (k === "g") return '<g transform="' + rest + '">';
    if (k === "c") { i = rest.split(" "); return '<circle cx="' + i[0] + '" cy="' + i[1] + '" r="' + i[2] + '" fill="' + (halo || INK) + '"/>'; }
    if (/[lqb]/.test(k)) { i = rest.indexOf(" "); w = Number(rest.slice(0, i)); rest = rest.slice(i + 1); }
    var line = k === "l" || k === "q", ink = k === "q" ? PALE : INK;
    return '<path d="' + rest + '" fill="' + (line ? "none" : halo || (k === "f" ? INK : PALE)) + '"' + (w ? ' stroke="' + (halo || ink) + '" stroke-width="' + (halo ? w + 5 : w) + '"' : "") + "/>";
  }
  UI.townIcon = function (id, flag) {
    var t = TOWN[id];
    if (!t) return "";
    var art = t.art.slice(), F = t.flag && FLAG[flag] ? t.flag : null, pole = F && "l 2 M" + F[0] + " " + F[1] + "V" + F[2];
    var cloth = function (fill, edge, w) { return F ? '<path d="M' + F[0] + " " + F[1] + (F[3] ? "q-6 -3 -11 0t-8 -1v9q5 2 8 1t11 0z" : "q6 -3 11 0t8 -1v9q-5 2 -8 1t-11 0z") + '" fill="' + fill + '" stroke="' + edge + '" stroke-width="' + w + '"/>' : ""; };
    if (pole) art.push(pole);
    return '<svg class="townicon" viewBox="-3 -6 70 70" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round"><g stroke="' + HALO + '" stroke-width="5">' + art.map(function (s) { return shape(s, HALO); }).join("") + cloth(HALO, HALO, 6.5) + "</g>" +
      art.map(function (s) { return shape(s); }).join("") + cloth(FLAG[flag], INK, 1.5) + "</svg>";
  };
  UI.townIcons = Object.keys(TOWN);
})();
