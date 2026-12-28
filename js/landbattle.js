/* Pirate Chronicle — Land Battles: the engine (§45; the Land Battles Handoff
 * (Bench rulings) R1-R11, the muster, Key's side; the Ocracoke Beat Cards'
 * logic; Milestone 10, PR 2).
 *
 * Ported from the Land Battles test bench (v2.1, December 12) with its rules
 * unchanged: the 8 x 12 grid, terrain, Boarders / Marksmen / marines /
 * batteries, turns, volleys and melee with directional flanks, grapeshot,
 * pistols with a charge, move-then-fire, shots through the trees, morale,
 * rally by a unit's own leader, rout, break points, result bands, the
 * scripted marines and pirates, the beat cards' effects, the muster and the
 * aftermath. Numbers, maps and card text are in content/landbattle.js.
 *
 * The engine never touches the DOM; js/ui_land.js draws it. This file keeps
 * the bench's modern JavaScript (const, arrows) rather than the older style
 * of the rest of js/: rewriting 1,200 tested lines by hand would risk
 * changing the rules.
 */
(function () {
  'use strict';
  var PC = (globalThis.PC = globalThis.PC || {});
  function D() { return PC.data.landbattle; }
  PC.landbattle = (function () {
  const W = 8, H = 12;
  const DIRS = [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];

  // ---------- helpers ----------
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function merge(base, over) {
    const out = clone(base);
    (function m(a, b) { for (const k in b) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object' && !Array.isArray(a[k])) m(a[k], b[k]); else if (k in a) a[k] = Array.isArray(b[k]) ? clone(b[k]) : b[k]; } })(out, over || {});
    return out;
  }
  // The battle's dice (mulberry32). The state lives on the battle (S.rngA)
  // so a battle saved mid-fight resumes with the same dice; the seed comes
  // from the game's seeded keys (PC.rng), never Math.random().
  function rnd(S) { let a = S.rngA | 0; a = a + 0x6D2B79F5 | 0; S.rngA = a; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  function seedOf(key) { return typeof key === 'number' ? key >>> 0 : PC.rng.hashString(String(key)) >>> 0; }
  const inb = (x, y) => x >= 0 && x < W && y >= 0 && y < H;
  const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
  const key = (x, y) => x + ',' + y;
  function terr(S, x, y) { return D().TERRAIN[S.grid[y][x]]; }
  function unitAt(S, x, y) { return S.units.find(u => !u.gone && u.x === x && u.y === y); }
  function log(S, msg, cls) { S.log.push({ r: S.round, msg, cls: cls || '' }); }
  function fx(S, o) { S.fx.push(o); }
  function roll2(S) { return 2 + Math.floor(rnd(S) * 6) + Math.floor(rnd(S) * 6); }
  function resOf(S, total) { return total >= S.T.dice.cleanAt ? 'clean' : total >= S.T.dice.partialAt ? 'partial' : 'setback'; }
  function check(S, mod) { const r = roll2(S); return { roll: r, mod, total: r + mod, res: resOf(S, r + mod) }; }
  function pAtLeast(n) { let c = 0; for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) if (a + b >= n) c++; return c / 36; }
  function odds(S, mod) {
    const p = pAtLeast(S.T.dice.partialAt - mod), pc = pAtLeast(S.T.dice.cleanAt - mod);
    const word = p >= 0.83 ? 'Strong' : p >= 0.58 ? 'Fair' : p >= 0.28 ? 'Risky' : 'Desperate';
    const loose = x => x >= 0.97 ? 'almost always' : x <= 0.03 ? 'almost never' : '~' + Math.round(x * 20) * 5 + '%';
    return { word, p, pc, mod, hit: loose(p), clean: loose(pc) };
  }
  function moraleWord(m) { return m >= 7 ? 'Steady' : m >= 4 ? 'Shaken' : m >= 1 ? 'Wavering' : 'Broken'; }
  function byId(S, id) { return S.units.find(u => u.id === id); }
  function live(S, side) { return S.units.filter(u => !u.gone && (!side || u.side === side)); }
  function friendsAdj(S, u) { return live(S, u.side).filter(o => o !== u && cheb(o, u) === 1); }
  function captainUnit(S) { const u = byId(S, S.captain.unitId); return u && !u.gone && !S.captain.fallen ? u : null; }
  function isCaptain(S, u) { return !S.captain.fallen && u.id === S.captain.unitId; }
  function capSkill(S, name) {
    if (S.captain.fallen) return 0;
    const v = Math.min(S.T.dice.captainSkillCap, S.scn.captain[name] || 0);
    return S.captain.wounded ? v - S.T.dice.woundedSkillPenalty : v;
  }
  function hasOff(u, t) { return (u.officers || []).includes(t); }
  function isVisibleTo(S, viewerSide, u) {
    if (u.gone) return false;
    if (u.side === viewerSide) return true;
    if (u.hidden) return false;
    return !(u.flanker && !u.revealed);
  }
  function mine(S, u) { return u.side === S.ps; }

  // ---------- LOS: counts forest tiles a shot passes through ----------
  function treesBetween(S, a, b) {
    let x0 = a.x, y0 = a.y; const x1 = b.x, y1 = b.y;
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy, n = 0;
    while (true) {
      if (x0 === x1 && y0 === y1) return n;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
      if (x0 === x1 && y0 === y1) return n;
      if (terr(S, x0, y0).blocks) n++;
    }
  }

  // ---------- movement ----------
  function stepCost(S, u, x, y, opts) {
    const t = terr(S, x, y);
    if (t.impass) return Infinity;
    if (u.inBoat) return (t.water || t.wade) ? 1 : Infinity;
    if (t.water) return (opts && opts.routing) ? 1 : Infinity;
    if (opts && opts.cols && !opts.cols.includes(x)) return Infinity;
    if (t.hides && u.scouts) return 1;
    return t.cost;
  }
  function adjVisibleEnemy(S, u, x, y) {
    return S.units.some(o => !o.gone && o.side !== u.side && !o.routing && !o.inBoat && isVisibleTo(S, u.side, o) && Math.max(Math.abs(o.x - x), Math.abs(o.y - y)) === 1);
  }
  function reachable(S, u, mp, opts) {
    opts = opts || {};
    const res = new Map(); res.set(key(u.x, u.y), { c: 0, p: null });
    const pq = [[0, u.x, u.y]];
    while (pq.length) {
      pq.sort((a, b) => a[0] - b[0]);
      const [c, x, y] = pq.shift();
      if (res.get(key(x, y)).c < c) continue;
      if (x !== u.x || y !== u.y) {
        if (!opts.ignoreZoc && !u.inBoat && adjVisibleEnemy(S, u, x, y)) continue;
        if (u.inBoat && terr(S, x, y).wade) continue;
      }
      for (const [dx, dy] of DIRS) {
        const nx = x + dx, ny = y + dy;
        if (!inb(nx, ny)) continue;
        const sc = stepCost(S, u, nx, ny, opts);
        if (sc === Infinity) continue;
        const nc = c + sc;
        if (nc > mp) continue;
        const o = unitAt(S, nx, ny);
        if (o && o !== u) continue;
        const nk = key(nx, ny);
        if (!res.has(nk) || res.get(nk).c > nc) { res.set(nk, { c: nc, p: key(x, y) }); pq.push([nc, nx, ny]); }
      }
    }
    return res;
  }
  function distField(S, u, goals, opts) {
    const d = Array.from({ length: H }, () => Array(W).fill(Infinity));
    const pq = [];
    for (const [x, y] of goals) { if (stepCost(S, u, x, y, opts) !== Infinity || (x === u.x && y === u.y)) { d[y][x] = 0; pq.push([0, x, y]); } }
    while (pq.length) {
      pq.sort((a, b) => a[0] - b[0]);
      const [c, x, y] = pq.shift();
      if (d[y][x] < c) continue;
      const enter = stepCost(S, u, x, y, opts);
      const ec = enter === Infinity ? 99 : enter;
      for (const [dx, dy] of DIRS) {
        const nx = x + dx, ny = y + dy;
        if (!inb(nx, ny)) continue;
        if (stepCost(S, u, nx, ny, opts) === Infinity && !(nx === u.x && ny === u.y)) continue;
        const nc = c + ec;
        if (nc < d[ny][nx]) { d[ny][nx] = nc; pq.push([nc, nx, ny]); }
      }
    }
    return d;
  }
  function moveOf(S, u) {
    if (u.inBoat) return S.navy ? S.T.beach.boatMove : S.scn.plan === 'storm' ? S.T.beach.stormBoatMove : S.rain ? 1 : S.T.beach.boatMove;
    if (u.side === 'S' && S.mapId === 'woods' && !S.sprung && !u.flankerRole) return S.scn.plan === 'feigned' ? S.T.woods.feignedMarchMove : S.T.woods.marchMove;
    return S.T.units[u.type].move;
  }
  function pathTo(R, k) { const p = []; while (k) { p.unshift(k); k = R.get(k).p; } return p.slice(1).map(s => s.split(',').map(Number)); }
  function walk(S, u, steps) {
    const from = { x: u.x, y: u.y };
    let stopped = false;
    for (const [x, y] of steps) {
      u.x = x; u.y = y;
      const t = terr(S, x, y);
      if (!u.inBoat && t.water) { u.inBoat = true; }
      if (u.inBoat && t.wade) { u.inBoat = false; u.landedRound = S.round; log(S, `${u.name} wades ashore.`); stopped = true; }
      const trap = S.traps.find(tr => !tr.spent && tr.x === x && tr.y === y);
      if (trap && u.side === 'S') {
        trap.spent = true; stopped = true;
        const dmg = Math.max(1, Math.round(u.maxHp * S.T.woods.trapPct));
        log(S, `${u.name} springs a trap!`, 'bad');
        applyDamage(S, u, dmg, S.T.woods.trapMorale - 1, null, false);
        trigger(S, 'trap', { unit: u.id });
      }
      if (revealAround(S, u)) stopped = true;
      if (stopped || u.gone) break;
    }
    fx(S, { t: 'move', id: u.id, from });
    if (S.navy) navyProximity(S);
    return stopped;
  }
  function navyProximity(S) {
    const cu = captainUnit(S), tp = S.units.find(o => o.twopenny && !o.gone);
    if (cu && !cu.inBoat) { const br = S.units.find(o => o.brother && !o.gone && o.side !== cu.side); if (br && cheb(cu, br) <= 4) trigger(S, 'brotherNavy', { unit: br.id }); }
    if (!cu || !tp || cu.inBoat) return;
    if (S.scn.doubleAgent && cheb(cu, tp) <= 3) trigger(S, 'doubleAgent', {});
    if (cheb(cu, tp) <= 1) trigger(S, 'twopennyChase', {});
  }
  function revealAround(S, u) {
    let any = false;
    const quiet = S.mapId === 'woods' && !S.sprung && S.flags.wellHidden;
    for (const o of S.units) {
      if (o.gone || o.side === u.side || cheb(o, u) !== 1) continue;
      if (o.side === 'P' && o.hidden && !quiet && !o.aiHold) { reveal(S, o); any = true; }
      if (o.side === 'S' && o.flanker && !o.revealed) { reveal(S, o); any = true; }
    }
    if (u.side === 'P' && u.hidden && !quiet && !u.aiHold && S.units.some(o => !o.gone && o.side === 'S' && cheb(o, u) === 1)) { reveal(S, u); any = true; }
    if (u.side === 'S' && u.flanker && !u.revealed && S.units.some(o => !o.gone && o.side === 'P' && cheb(o, u) === 1)) { reveal(S, u); any = true; }
    return any;
  }
  function reveal(S, u) {
    if (u.side === 'P') {
      if (!u.hidden) return; u.hidden = false; log(S, `${u.name} is spotted.`);
      if (u.freddy) trigger(S, S.navy ? 'freddyNavy' : 'freddy', { unit: u.id });
      if (S.mapId === 'woods') spring(S);
    } else {
      if (u.revealed) return; u.revealed = true; u.flanker = false;
      const near = live(S, 'P').find(o => cheb(o, u) === 1);
      log(S, 'Flankers burst out of the west woods!', 'bad');
      trigger(S, 'flankers', { unit: near ? near.id : null });
    }
  }
  function spring(S) {
    if (S.mapId !== 'woods' || S.sprung) return;
    S.sprung = true; log(S, 'The ambush is sprung!', 'big');
    trigger(S, 'sprung', {});
  }

  // ---------- combat math ----------
  function rangeOf(S, u) { return u.type === 'boarders' ? 1 : S.T.units[u.type].range; }
  function canAct(S, u) { return !(u.gone || u.routing || u.acted || u.inBoat || u.landedRound === S.round); }
  function canFire(S, u) {
    if (!canAct(S, u)) return false;
    if (terr(S, u.x, u.y).wade) return false;
    if (u.type === 'boarders') return false; // pistols go with the charge
    return true;
  }
  function fireTargets(S, u) {
    if (!canFire(S, u)) return [];
    const r = rangeOf(S, u);
    return S.units.filter(o => !o.gone && o.side !== u.side && isVisibleTo(S, u.side, o) && cheb(o, u) <= r);
  }
  function meleeTargets(S, u) {
    if (!canAct(S, u)) return [];
    return S.units.filter(o => !o.gone && o.side !== u.side && !o.inBoat && isVisibleTo(S, u.side, o) && cheb(o, u) === 1);
  }
  function dirIndex(a, d) { return ((Math.round(Math.atan2(Math.sign(a.y - d.y), Math.sign(a.x - d.x)) / (Math.PI / 4)) % 8) + 8) % 8; }
  function flankInfo(S, a, d) {
    const i = dirIndex(a, d); let best = 0;
    for (const p of d.hitDirs || []) { const df = Math.min(Math.abs(i - p), 8 - Math.abs(i - p)); if (df > best) best = df; }
    const F = S.T.flank;
    if (best >= 4) return { kind: 'rear', roll: F.rearRoll, dmg: F.rearDamage, morale: F.rearMorale, label: 'From behind' };
    if (best >= 2) return { kind: 'flank', roll: F.flankRoll, dmg: F.flankDamage, morale: 0, label: 'Flank' };
    return null;
  }
  function coverAt(S, d) {
    const t = terr(S, d.x, d.y); let shoot = t.shoot, def = t.def;
    if (S.zig.some(([x, y]) => x === d.x && y === d.y) && S.grid[d.y][d.x] === 'X') { shoot -= S.T.mods.zigzagExtra; def += S.T.mods.zigzagExtra; }
    return { shoot, def, name: t.name };
  }
  function volleyParts(S, a, d, opts) {
    opts = opts || {};
    const M = S.T.mods, P = [];
    const add = (l, v) => { if (v) P.push([l, v]); };
    add('Crew', a.edge);
    const cv = coverAt(S, d); add(cv.name, cv.shoot);
    const r = rangeOf(S, a), dist = cheb(a, d);
    if (!opts.ignoreRange && r > 1 && dist > Math.ceil(r / 2)) add('Long range', M.longRange);
    const tr = opts.ignoreRange ? 0 : treesBetween(S, a, d);
    if (tr) add(`Through ${tr} trees`, Math.max(M.throughTreesMax, tr * M.throughTrees));
    if (a.type === 'marksmen' && a.moved) add('Moved first', M.moveThenFire);
    if (isCaptain(S, a)) add('You', a.type === 'battery' ? capSkill(S, 'Gunnery') : capSkill(S, 'Marksmanship'));
    if (a.type === 'battery' && hasOff(a, 'Gunner')) add('Gunner', M.gunner);
    if (a.own && a.type === 'marksmen' && S.scn.tags.formerMarines) add('Former Marines', M.formerMarines);
    if (a.own && a.type === 'battery' && S.scn.tags.irishGunners) add('Irish Gunners', M.irishGunners);
    if (a.own && !S.navy && a.type === 'marksmen' && a.firstVolley && S.scn.prep === 'muskets') add('Muskets prep', M.prepBonus);
    if (opts.strikeFirst) add('Strike First', M.strikeFirst);
    if (S.mapId === 'woods' && a.side === 'P' && !S.sprung) add('Unaware column', M.unaware);
    if (S.mapId === 'woods' && a.side === 'P' && S.flags.silent && !S.flags.silentUsed) add('Silent wait', M.silentFirstVolley);
    if (S.flags.keepFiring && S.flags.keepFiring === a.id) add('Keep firing', 1);
    if (S.rain && (a.type === 'marksmen' || a.type === 'marines') && !(S.flags.dryPowder && isCaptain(S, a))) add('Rain', M.rain);
    const f = flankInfo(S, a, d); if (f) add(f.label, f.roll);
    return { parts: P, total: P.reduce((s, p) => s + p[1], 0), flank: f };
  }
  function meleeParts(S, a, d, opts) {
    opts = opts || {};
    const M = S.T.mods, P = [];
    const add = (l, v) => { if (v) P.push([l, v]); };
    add('Crew', a.edge);
    if (isCaptain(S, a) && a.type !== 'battery') add('You', capSkill(S, 'Swordsmanship'));
    if (hasOff(a, 'Raider')) add('Raider', M.raider);
    if (a.own && !S.navy && a.type === 'boarders' && a.firstClash && S.scn.prep === 'close') add('Close-quarters prep', M.prepBonus);
    if (opts.pistols) add('Pistols', M.pistolCharge);
    if (a.type === 'boarders' && terr(S, d.x, d.y).wade) add('Into the surf', M.surfCharge);
    const cv = coverAt(S, d); add(cv.name, -cv.def);
    if (a.type === 'battery') add('Gunners in melee', S.T.units.battery.meleePenalty);
    if (d.type === 'battery') add('Charging guns', -S.T.units.battery.meleePenalty);
    if (S.T.rules.opposedMeleeEdge) add('Their crew', -d.edge);
    const f = flankInfo(S, a, d); if (f) add(f.label, f.roll);
    return { parts: P, total: P.reduce((s, p) => s + p[1], 0), flank: f };
  }
  function firingGuns(u) { return Math.ceil(u.guns * u.hp / u.maxHp); }
  function volleyDamage(S, a, d, res, opts) {
    const D = S.T.damage; opts = opts || {};
    const f = flankInfo(S, a, d), fm = f ? f.dmg : 1;
    if (res === 'setback') return 0;
    if (a.type === 'battery') {
      const guns = firingGuns(a);
      let g = res === 'clean' ? guns * D.gunHpClean : Math.ceil(guns * D.gunHpClean / 2);
      if (opts.grape || cheb(a, d) <= D.grapeRange) g *= D.grapeMult;
      return Math.max(D.minHit, Math.round(g * fm));
    }
    const share = res === 'clean' ? D.volleyClean : D.volleyPartial;
    const mult = a.type === 'boarders' ? 1 : S.T.units[a.type].volleyMult;
    return Math.max(D.minHit, Math.round(a.hp * share * mult * fm));
  }
  function meleeDamage(S, a, d, res) {
    const D = S.T.damage, am = S.T.units[a.type].meleeMult, dm = S.T.units[d.type].meleeMult;
    const f = flankInfo(S, a, d), fm = f ? f.dmg : 1;
    if (res === 'clean') return [Math.max(D.minHit, Math.round(a.hp * D.meleeClean * am * fm)), Math.max(D.minHit, Math.round(d.hp * D.meleeCleanBack * dm))];
    if (res === 'partial') return [Math.max(D.minHit, Math.round(a.hp * D.meleePartial * am * fm)), Math.max(D.minHit, Math.round(d.hp * D.meleePartial * dm))];
    return [0, Math.max(D.minHit, Math.round(d.hp * D.meleeSetbackBack * dm))];
  }
  function previewVolley(S, a, d, opts) {
    const m = volleyParts(S, a, d, opts);
    const grape = a.type === 'battery' && ((opts && opts.grape) || cheb(a, d) <= S.T.damage.grapeRange);
    return { mod: m, odds: odds(S, m.total), clean: volleyDamage(S, a, d, 'clean', opts), partial: volleyDamage(S, a, d, 'partial', opts), grape, flank: m.flank };
  }
  function previewMelee(S, a, d, opts) {
    const m = meleeParts(S, a, d, opts);
    // pistols: preview the charge only
    return { mod: m, odds: odds(S, m.total), clean: meleeDamage(S, a, d, 'clean'), partial: meleeDamage(S, a, d, 'partial'), setback: meleeDamage(S, a, d, 'setback'), flank: m.flank };
  }
  // One plain line an action (Playtest Pins 0.13, 3-35): who, whom, and the men it cost.
  const down = n => n ? `${n} ${n === 1 ? 'man' : 'men'} down` : 'no hits';
  const called = (u, start) => u.own && / company$/.test(u.name) ? `${start ? 'Your' : 'your'} ${u.name.toLowerCase()}` : !start && u.own ? u.name.replace(/^Your/, 'your') : u.name;
  // Green is good for the player: their clean hit reads red, and their miss green.
  const tone = (S, a, res) => a.side === S.ps ? res : { clean: 'setback', setback: 'clean' }[res] || res;
  const MELEE_WORDS = { clean: 'drove them back', partial: 'traded blows', setback: 'was thrown back' };

  function doVolley(S, a, d, opts) {
    opts = opts || {};
    const T = S.T;
    const wasUnaware = S.mapId === 'woods' && a.side === 'P' && !S.sprung;
    const m = volleyParts(S, a, d, opts);
    const c = check(S, m.total);
    const dmg = volleyDamage(S, a, d, c.res, opts);
    let extra = 0;
    const grape = a.type === 'battery' && (opts.grape || cheb(a, d) <= T.damage.grapeRange);
    if (dmg && grape && d.inBoat) extra += T.morale.grapeBoatExtra;
    if (dmg && wasUnaware) extra += T.mods.unawareMoraleExtra;
    if (dmg && S.scn.plan === 'feigned' && d.side === 'S' && d.firstHit) extra += T.woods.feignedMoraleExtra;
    if (dmg && m.flank) extra += m.flank.morale;
    const dev = T.dev.showNumbers ? ` [${c.roll}${m.total >= 0 ? '+' : ''}${m.total}=${c.total}]` : '';
    const fired = opts.pistol ? 'fired pistols at' : grape ? 'fired grapeshot at' : 'fired on';
    log(S, `${called(a, true)} ${fired} ${called(d)}: ${down(Math.min(dmg, d.hp))}${m.flank && dmg ? `, ${m.flank.label.toLowerCase()}` : ''}.${dev}`, tone(S, a, c.res));
    fx(S, { t: 'smoke', x: a.x, y: a.y, big: a.type === 'battery' });
    a.firstVolley = false;
    if (a.side === 'P' && S.flags.silent) S.flags.silentUsed = true;
    if (S.flags.keepFiring === a.id) S.flags.keepFiring = null;
    if (opts.pistol) a.pistolUsed = true;
    if (!opts.noAct) a.acted = true;
    if (a.side === 'P' && a.hidden) {
      if (a.own && S.scn.tags.nativeScouts && !a.scoutUsed) a.scoutUsed = true; else reveal(S, a);
    }
    if (a.side === 'P' && S.mapId === 'woods') spring(S);
    if (dmg) { d.firstHit = false; d.hitDirs.push(dirIndex(a, d)); applyDamage(S, d, dmg, extra, a, false); }
    else fx(S, { t: 'miss', id: d.id });
    checkEnd(S);
    return c;
  }
  function doMelee(S, a, d, opts) {
    opts = opts || {};
    let pist = false;
    if (opts.pistols && !a.pistolUsed && a.type === 'boarders') {
      doVolley(S, a, d, { noAct: true, pistol: true });
      pist = true;
      if (d.gone || S.over || d.routing) { a.acted = true; return null; }
    }
    const m = meleeParts(S, a, d, { pistols: pist });
    const c = check(S, m.total);
    const [toD, toA] = meleeDamage(S, a, d, c.res);
    const dev = S.T.dev.showNumbers ? ` [${c.roll}${m.total >= 0 ? '+' : ''}${m.total}=${c.total}]` : '';
    log(S, `${called(a, true)} charged ${called(d)}${m.flank && toD ? ` (${m.flank.label.toLowerCase()})` : ''} and ${MELEE_WORDS[c.res]}: ${Math.min(toD, d.hp)} of theirs down, ${Math.min(toA, a.hp)} of ${a.side === S.ps ? 'yours' : 'its own'}.${dev}`, tone(S, a, c.res));
    fx(S, { t: 'clash', x: d.x, y: d.y });
    a.firstClash = false; a.acted = true;
    if (a.side === 'P' && a.hidden) reveal(S, a);
    if (a.side === 'P' && S.mapId === 'woods') spring(S);
    if (toD) { d.hitDirs.push(dirIndex(a, d)); applyDamage(S, d, toD, m.flank ? m.flank.morale : 0, a, true); }
    if (toA) applyDamage(S, a, toA, 0, d, true);
    if (c.res === 'setback' && a.own) officerRisk(S, a);
    if (c.res !== 'clean' && d.own) officerRisk(S, d);
    const cu = captainUnit(S);
    if (cu && ((a === cu && d.command) || (d === cu && a.command))) trigger(S, 'duel', { enemy: (a.command ? a : d).id });
    checkEnd(S);
    return c;
  }
  function officerRisk(S, u) {
    if (!u.officers || !u.officers.length) return;
    if (rnd(S) < 0.1) { const o = u.officers[Math.floor(rnd(S) * u.officers.length)]; log(S, `Your ${o} is wounded in the fighting (${u.name}).`, 'bad'); S.officerWounds.push(o); }
  }
  function applyDamage(S, u, dmg, extraMorale, src, melee) {
    if (u.gone) return;
    u.hp = Math.max(0, u.hp - dmg);
    fx(S, { t: 'dmg', id: u.id, n: dmg });
    if (melee && isCaptain(S, u)) S.endurePending = true;
    if (u.hp <= 0) {
      u.gone = true; u.destroyed = true; log(S, `${u.name} is cut to pieces.`, 'big');
      onBreak(S, u);
      return;
    }
    const ml = Math.max(1, Math.floor(dmg / u.maxHp * 10 * S.T.morale.perTenPct)) + (extraMorale || 0);
    setMorale(S, u, u.morale - ml);
    if (u.brother && u.own && !S.navy) trigger(S, 'brother', { unit: u.id });
  }
  function bumpMorale(S, u, n) { setMorale(S, u, u.morale + n); }
  function setMorale(S, u, m) {
    if (u.gone) return;
    const was = u.morale;
    u.morale = Math.max(0, Math.min(10, m));
    if (u.morale <= 0 && !u.routing) {
      u.routing = true; log(S, `${u.name} breaks and runs!`, 'big');
      if (u.side === 'S') S.anyMarineRouted = true;
      onBreak(S, u);
    }
    if (!S.navy && u.side === 'P' && u.morale > 0 && u.morale <= 3 && was > 3 && !u.twopenny) {
      const tp = S.units.find(o => o.twopenny && !o.gone && !o.routing);
      if (tp) trigger(S, 'waver', { unit: u.id });
    }
  }
  function onBreak(S, u) {
    for (const f of friendsAdj(S, u)) setMorale(S, f, f.morale - S.T.morale.adjBreak);
    if (u.id === S.captain.unitId && !S.captain.fallen) {
      for (const f of live(S, u.side)) if (f !== u) setMorale(S, f, f.morale - S.T.morale.captainLoss);
    }
  }
  function resolveEndure(S) {
    if (!S.endurePending) return;
    S.endurePending = false;
    if (S.captain.fallen) return;
    const c = check(S, capSkill(S, 'Endure'));
    if (c.res === 'setback' || (c.res === 'partial' && S.captain.wounded)) {
      S.captain.fallen = true;
      log(S, 'You are struck down and carried from the field!', 'big');
      const cu = byId(S, S.captain.unitId);
      for (const f of live(S, S.ps)) if (f !== cu) setMorale(S, f, f.morale - S.T.morale.captainLoss);
      trigger(S, 'captainDown', {});
    } else if (c.res === 'partial') {
      S.captain.wounded = true;
      log(S, 'You are wounded, but you stay on your feet.', 'bad');
      trigger(S, 'captainWounded', {});
    }
  }

  // ---------- rally / rum ----------
  function rallyEdge(S, u) { if (isCaptain(S, u)) return capSkill(S, 'Leadership'); return u.rallyEdge == null ? null : u.rallyEdge; }
  function canRally(S, u) {
    if (u.gone || u.acted || u.inBoat) return false;
    if (rallyEdge(S, u) == null) return false;
    return u.routing || u.morale < 10;
  }
  function doRally(S, u) {
    const c = check(S, rallyEdge(S, u));
    if (c.res === 'clean') { u.routing = false; bumpMorale(S, u, S.T.morale.rallyClean); log(S, `${u.name} rallies and steadies.`, 'clean'); }
    else if (c.res === 'partial') { bumpMorale(S, u, S.T.morale.rallyPartial); log(S, `${u.name} is shouted back into some order${u.routing ? ', but still runs' : ''}.`, 'partial'); }
    else log(S, `${u.name}'s leaders try to rally them, but nobody listens.`, 'setback');
    u.acted = true; u.rallied = true;
    return c;
  }
  function canCallBack(S, u) { return S.navy && S.flags.callBackReady && !S.flags.callBackUsed && isCaptain(S, u) && !u.gone && !u.routing && S.phase === 'player'; }
  function callBackTargets(S, u) { return live(S, 'S').filter(m => !m.own && cheb(m, u) <= S.T.navy.arrivalRange); }
  function doCallBack(S, u) {
    S.flags.callBackUsed = true;
    const ms = callBackTargets(S, u);
    for (const m of ms) { m.routing = false; m.morale = Math.max(1, m.morale); bumpMorale(S, m, S.T.navy.arrivalMorale); }
    log(S, ms.length ? `The marines see you coming and turn back around: ${ms.length} compan${ms.length === 1 ? 'y steadies' : 'ies steady'} (+${S.T.navy.arrivalMorale}).` : 'You shout for the marines to rally, but none are close enough to hear.', ms.length ? 'clean' : 'setback');
  }
  function canRum(S, u) { return !u.gone && !u.routing && !u.acted && hasOff(u, 'Cooper') && !S.rumUsed[u.id]; }
  function doRum(S, u) {
    S.rumUsed[u.id] = true;
    [u, ...friendsAdj(S, u)].forEach(f => bumpMorale(S, f, S.T.morale.rum));
    log(S, `The Cooper breaks out the rum for ${u.name} and its neighbours (+${S.T.morale.rum} morale).`, 'clean');
    u.acted = true;
  }

  // ---------- beats ----------
  function trigger(S, id, ctx) {
    if (S.beatsFired[id]) return;
    if ((id === 'brother' || id === 'brotherNavy') && !S.scn.brother) return;
    S.beatsFired[id] = true;
    S.pendingBeats.push({ id, ctx: ctx || {} });
  }
  function pctHit(S, pred, pct) { for (const u of live(S, 'P')) if (pred(u)) { const d = Math.max(1, Math.round(u.maxHp * pct)); u.hp = Math.max(1, u.hp - d); fx(S, { t: 'dmg', id: u.id, n: d }); } }
  const onX = S => u => S.grid[u.y][u.x] === 'X';
  const BEAT_LOGIC = {
    b4: [
      { hint: 'Rain won\'t touch your own company for the rest of the battle.', apply: S => { S.flags.dryPowder = true; log(S, 'Dry powder: the rain won\'t touch your company.'); } },
      { hint: 'The knocked-out sandbag tiles are restored.', apply: S => { S.knockedOut.forEach(([x, y]) => S.grid[y][x] = 'X'); S.knockedOut = []; log(S, 'The knocked-out sandbags are shored back up.'); } },
      { hint: '+1 morale to your unit and every unit next to it.', apply: S => { const cu = captainUnit(S); if (cu) [cu, ...friendsAdj(S, cu)].forEach(u => bumpMorale(S, u, 1)); log(S, 'You walk the line: +1 morale around you.'); } },
    ],
    fire: [{ hint: 'A free volley at the boats before round 1: +1 to every shot, and the guns fire grapeshot.', apply: S => scriptedFire(S) }],
    sand: [
      { check: 'Grit', hint: 'Grit. Clean: +2 morale to your shakiest unit. Partial: +1. Setback: your shakiest unit −1.', apply: (S, r) => { const u = live(S, 'P').sort((a, b) => a.morale - b.morale)[0]; if (!u) return; const n = r === 'clean' ? 2 : r === 'partial' ? 1 : -1; if (n > 0) bumpMorale(S, u, n); else setMorale(S, u, u.morale - 1); log(S, n > 0 ? `${u.name} holds steady (+${n}).` : `${u.name} listens to the pipes instead (−1).`, r); } },
      { check: 'Marksmanship', avail: S => { const cu = captainUnit(S); return !!cu && (cu.type === 'marksmen' || cu.type === 'battery'); }, need: 'Needs you on a musket or the guns.', hint: 'Marksmanship. Clean: the piper falls; the landed marine company −2 morale. Partial: −1. Setback: your shakiest unit −1.', apply: (S, r, ctx) => {
        const e = byId(S, ctx.unit);
        if (r === 'setback') { const u = live(S, 'P').sort((a, b) => a.morale - b.morale)[0]; if (u) setMorale(S, u, u.morale - 1); log(S, 'The shot goes high, and the piper plays louder.', 'setback'); return; }
        if (e && !e.gone) setMorale(S, e, e.morale - (r === 'clean' ? 2 : 1));
        if (r === 'clean') S.flags.piperShot = true;
        log(S, r === 'clean' ? 'The piper drops into the surf, and the pipes go quiet (−2).' : 'The shot rattles the piper (−1).', r);
      } },
      { hint: 'Nothing happens.', apply: () => {} },
    ],
    rain: [{ hint: 'From now on: Marksmen and marines −1 to fire, boats move 1.', apply: () => {} }],
    waver: [{ hint: '+3 morale, and it stops running. Happens once.', apply: (S, r, ctx) => { const u = byId(S, ctx.unit); if (u && !u.gone) { u.routing = false; bumpMorale(S, u, 3); log(S, `Twopenny rallies ${u.name} (+3) and charges out ahead.`, 'clean'); } } }],
    duel: [
      { check: 'Swordsmanship', hint: 'Swordsmanship. Clean: his company −4 morale and −1 to its rolls. Partial: his −2, yours +1. Setback: yours −2, and you may be wounded.', apply: (S, r, ctx) => {
        const e = byId(S, ctx.enemy), cu = captainUnit(S);
        if (r === 'clean') { if (e && !e.gone) { setMorale(S, e, e.morale - 4); e.edge -= 1; } S.flags.lieutenantDown = true; log(S, 'The lieutenant falls to your blade. His company reels.', 'clean'); }
        else if (r === 'partial') { if (e && !e.gone) setMorale(S, e, e.morale - 2); if (cu) bumpMorale(S, cu, 1); log(S, 'You trade cuts, and his men drag the lieutenant back.', 'partial'); }
        else { if (cu) setMorale(S, cu, cu.morale - 2); S.endurePending = true; log(S, 'The lieutenant gets the better of you.', 'setback'); }
      } },
      { hint: 'Your company −1 morale.', apply: S => { const cu = captainUnit(S); if (cu) setMorale(S, cu, cu.morale - 1); log(S, 'You stay with your men. A few of them look at you sideways.'); } },
    ],
    woodsWait: [
      { check: 'Leadership', hint: 'Leadership', /* pin 1-24: the check's name only; the outcomes show after the roll */ apply: (S, r) => {
        if (r === 'clean') { S.flags.wellHidden = true; S.flags.silent = true; log(S, 'Not a sound. They won\'t see you until you fire.'); }
        else if (r === 'partial') { S.flags.wellHidden = true; log(S, 'They\'re quiet enough. They won\'t see you until you fire.'); }
        else { S.flags.hothead = true; log(S, 'A hothead fires early!', 'bad'); }
      } },
    ],
    sprung: [
      { check: 'ReadPeople', hint: 'Read People. Clean: you spot any flankers, and learn the column breaks if the lieutenant\'s company does. Partial: you learn how it breaks.', apply: (S, r) => {
        if (r === 'clean') { S.units.filter(u => u.side === 'S' && u.flanker && !u.revealed).forEach(u => { u.revealed = true; u.flanker = false; }); log(S, 'They\'ll break if the lieutenant\'s company breaks. And there are flankers in the west woods.', 'clean'); }
        else if (r === 'partial') log(S, 'They\'ll break if the lieutenant\'s company breaks.', 'partial');
        else log(S, 'You can\'t tell what they\'ll do.', 'setback');
      } },
      { hint: '+1 to your company\'s next volley.', apply: S => { const cu = captainUnit(S); if (cu) { S.flags.keepFiring = cu.id; log(S, 'Keep firing: +1 to your next volley.'); } } },
    ],
    trap: [{ hint: '', apply: () => {} }],
    flankers: [{ hint: '', apply: () => {} }],
    freddy: [{ hint: 'Every marine company within 2 tiles of his crew −1 morale.', apply: (S, r, ctx) => { const f = byId(S, ctx.unit); if (!f) return; const hit = S.units.filter(o => !o.gone && o.side === 'S' && !o.inBoat && cheb(o, f) <= 2); hit.forEach(o => setMorale(S, o, o.morale - 1)); if (hit.length) log(S, `Freddy's charge shakes ${hit.length} marine compan${hit.length === 1 ? 'y' : 'ies'} (−1).`); } }],
    brother: [
      { hint: 'You take command of his company: your bonuses move with you, along with any blow aimed at you. Costs no action.', apply: (S, r, ctx) => { S.flags.brotherSaved = true; const u = byId(S, ctx.unit); if (u && !u.gone && !S.captain.fallen && S.captain.unitId !== u.id) { S.captain.unitId = u.id; fx(S, { t: 'move', id: u.id, from: { x: u.x, y: u.y } }); log(S, `You pull your brother clear and take command of ${u.name}.`); } else log(S, 'You pull your brother clear.'); } },
      { hint: 'Nothing on the board. He comes out of the battle wounded.', apply: S => { S.flags.brotherSaved = false; log(S, 'You hold the line.'); } },
    ],
    gunnery: [
      { check: 'Gunnery', ship: true, hint: 'Ship\'s Gunnery. Clean: pirates on the sandbags −5% HP. Partial: −3%.', apply: (S, r) => { if (r !== 'setback') pctHit(S, onX(S), r === 'clean' ? 0.05 : 0.03); } },
      { check: 'Gunnery', ship: true, avail: S => S.scn.keepWatch !== 'setback', need: 'Needs a clean or partial Keep Watch.', hint: 'Ship\'s Gunnery. Clean: units on the line −10% HP and one sandbag tile knocked out. Partial: −5%.', apply: (S, r) => {
        if (r === 'setback') return;
        pctHit(S, onX(S), r === 'clean' ? 0.10 : 0.05);
        if (r === 'clean') { const t = S.lineTiles.find(([x, y]) => S.grid[y][x] === 'X'); if (t) { S.grid[t[1]][t[0]] = 'R'; log(S, 'A sandbag position is blown apart.'); } }
      } },
      { check: 'Gunnery', ship: true, avail: S => S.scn.keepWatch === 'clean', need: 'Needs a clean Keep Watch.', hint: 'Ship\'s Gunnery. Clean: one of Twopenny\'s two guns destroyed. Partial: his battery starts at 75%.', apply: (S, r) => {
        const g = S.units.find(u => u.name === "Twopenny's guns"); if (!g || r === 'setback') return;
        if (r === 'clean') { g.guns = Math.max(1, g.guns - 1); g.maxHp = g.hp = Math.max(1, g.hp - 2); g.men = Math.max(1, g.men - 2); log(S, 'One of the treeline guns is smashed.', 'clean'); }
        else { g.hp = Math.max(1, Math.round(g.maxHp * 0.75)); log(S, 'Your shot rattles the treeline battery.', 'partial'); }
      } },
    ],
    arrival: [{ hint: 'Once this battle, your own company can call the marines back: every marine company within 4 tiles of it stops running and gets +2 morale. It\'s a free action, usable from the boats.', apply: S => {
      S.base.P = live(S, 'P').reduce((a, u) => a + u.hp, 0);
      S.flags.callBackReady = true;
    } }],
    doubleAgent: [{ hint: 'Twopenny goes down two rungs. You earn Turncoat, not Key\'s Man.', apply: S => { S.flags.turncoat = true; log(S, 'Twopenny saw you. (Turncoat.)', 'bad'); } }],
    freddyNavy: [{ hint: 'He fights fiercely. If you told Key he was dead, you\'re exposed: Key\'s regard −2.', apply: S => { if (S.scn.wantedManLie) { S.flags.exposed = true; log(S, 'Freddy is very much alive. Key will hear of it (regard −2).', 'bad'); } } }],
    twopennyChase: [{ hint: 'He can\'t be caught. (No effect on the board.)', apply: S => { S.flags.twopennyEscaped = true; } }],
    brotherNavy: [{ hint: 'No effect. He leaves with the pirates; the after-battle scene notes it.', apply: S => { S.flags.brotherSeen = true; } }],
    captainWounded: [{ hint: `Your skills count 1 lower for the rest of the battle. Another wound will take you out of it.`, apply: () => {} }],
    captainDown: [{ hint: 'Every unit on your side lost 2 morale, and your company loses your bonuses.', apply: () => {} }],
  };
  function beatChoices(S, id) { return BEAT_LOGIC[id].map(c => ({ hint: c.hint, check: c.check, ok: c.avail ? c.avail(S) : true, need: c.need })); }
  function resolveBeat(S, choice) {
    const b = S.pendingBeats.shift();
    if (!b) return null;
    let ch = BEAT_LOGIC[b.id][choice] || BEAT_LOGIC[b.id][0];
    if (ch.avail && !ch.avail(S)) ch = BEAT_LOGIC[b.id][0];
    let c = null;
    if (ch.check) {
      const mod = ch.ship ? (S.scn.shipGunnery || 0) : capSkill(S, ch.check);
      c = check(S, mod); log(S, `${ch.check} check: ${c.res}${S.T.dev.showNumbers ? ` [${c.roll}+${c.mod}]` : ''}.`, c.res);
    }
    ch.apply(S, c ? c.res : null, b.ctx);
    checkEnd(S);
    return { beat: b, check: c, choice: Math.max(0, BEAT_LOGIC[b.id].indexOf(ch)) };
  }
  function scriptedFire(S) {
    const shooters = live(S, 'P').filter(u => (u.type === 'marksmen' || u.type === 'battery') && !u.hidden);
    let i = 0;
    for (const a of shooters) {
      const tgts = live(S, 'S').filter(u => u.inBoat);
      if (!tgts.length || S.over) break;
      const d = tgts[i++ % tgts.length];
      doVolley(S, a, d, { strikeFirst: true, ignoreRange: S.T.rules.fireIgnoresRange, grape: a.type === 'battery', noAct: true });
    }
  }

  // ---------- muster ----------
  function musterInfo(scn, T) {
    const navy = scn.side === 'navy';
    const woods = !navy && (scn.plan === 'ambush' || scn.plan === 'feigned');
    const guns = !navy && !woods && scn.prep === 'guns' ? 2 : 0;
    const gunners = guns * T.muster.menPerGun;
    return { navy, woods, guns, gunners, available: Math.max(0, scn.crewMen - gunners) };
  }
  function validCounts(avail, T) {
    const out = [];
    for (let n = 1; n <= 3; n++) {
      if (n > 1 && avail / n < T.muster.minCompany) continue;
      if (avail / n > T.muster.maxCompany && n < 3) continue;
      out.push(n);
    }
    return out.length ? out : [1];
  }
  function splitMen(avail, n, T) {
    const each = Math.min(T.muster.maxCompany, Math.floor(avail / n));
    const sizes = Array(n).fill(each);
    let rest = Math.min(avail, n * T.muster.maxCompany) - each * n;
    for (let i = 0; rest > 0; i = (i + 1) % n) { if (sizes[i] < T.muster.maxCompany) { sizes[i]++; rest--; } }
    return sizes;
  }
  function defaultMuster(scn, T) {
    const info = musterInfo(scn, T);
    const n = validCounts(info.available, T)[0];
    const sizes = splitMen(info.available, n, T);
    const types = n === 1 ? ['boarders'] : n === 2 ? ['boarders', 'marksmen'] : ['boarders', 'marksmen', 'marksmen'];
    const companies = sizes.map((men, i) => ({ men, type: types[i], officers: [-1, -1] }));
    const bat = [-1, -1];
    const offs = scn.officers.map((t, i) => [t, i]).filter(([t]) => t);
    for (const [t, i] of offs) {
      if (t === 'Gunner' && info.guns && bat[0] < 0) { bat[0] = i; continue; }
      const c = companies.find(c => c.officers.includes(-1) && c.officers.filter(x => x >= 0).length === Math.min(...companies.map(k => k.officers.filter(x => x >= 0).length)));
      if (c) c.officers[c.officers.indexOf(-1)] = i;
    }
    const capIdx = Math.max(0, companies.findIndex(c => c.type === 'marksmen'));
    return { count: n, companies, batteryOfficers: bat, captainCompany: capIdx };
  }
  function musterProblems(m, scn, T) {
    const info = musterInfo(scn, T), P = [];
    const sum = m.companies.reduce((s, c) => s + c.men, 0);
    if (sum > info.available) P.push(`The companies need ${sum} men, but only ${info.available} are free${info.gunners ? ` after ${info.gunners} go to the guns` : ''}.`);
    m.companies.forEach((c, i) => {
      if (c.men > T.muster.maxCompany) P.push(`Company ${i + 1} is over the ${T.muster.maxCompany}-man limit.`);
      if (m.companies.length > 1 && c.men < T.muster.minCompany) P.push(`Company ${i + 1} is under the ${T.muster.minCompany}-man minimum.`);
      if (c.men < 1) P.push(`Company ${i + 1} is empty.`);
    });
    return { problems: P, aboard: Math.max(0, info.available - sum), info };
  }

  // ---------- setup ----------
  function mkUnit(S, o) {
    // Unit ids count on the battle, so a battle resumed from a save keeps them unique.
    const u = Object.assign({ id: 'u' + (S.uid = (S.uid || 0) + 1), side: 'P', own: false, ally: false, name: '', short: '', type: 'boarders', men: 20, edge: 0, morale: 7, officers: [], leaders: [], guns: 0, x: -1, y: -1, hidden: false, inBoat: false, routing: false, gone: false, routedOff: false, moved: false, acted: false, pistolUsed: false, firstClash: true, firstVolley: true, firstHit: true, landedRound: -99, revealed: true, flanker: false, command: false, rallyEdge: null, hitDirs: [] }, o);
    u.maxHp = u.hp = Math.max(1, Math.round(u.men));
    if (u.type === 'battery') u.pistolUsed = true;
    u.morale = Math.max(0, Math.min(10, u.morale));
    S.units.push(u);
    return u;
  }
  function newBattle(scnIn, tuningIn, musterIn, seed) {
    const T = merge(D().DEFAULT_TUNING, tuningIn), scn = merge(D().DEFAULT_SCENARIO, scnIn);
    if (scnIn && scnIn.officers) scn.officers = clone(scnIn.officers);
    const navy = scn.side === 'navy';
    if (!navy && scn.plan === 'storm' && scn.readWeather !== 'clean') scn.plan = 'hold';
    if (navy) scn.plan = 'navy';
    const mapId = navy ? 'beach' : (scn.plan === 'ambush' || scn.plan === 'feigned') ? 'woods' : 'beach';
    let muster = musterIn ? clone(musterIn) : defaultMuster(scn, T);
    if (musterProblems(muster, scn, T).problems.length) muster = defaultMuster(scn, T);
    const S = {
      T, scn, muster, mapId, navy, ps: navy ? 'S' : 'P', as: navy ? 'P' : 'S', map: D().MAPS[mapId], rngA: seedOf(seed == null ? 'landbattle' : seed), seed,
      grid: D().MAPS[mapId].rows.map(r => r.split('')), units: [], round: 0, phase: 'deploy', log: [], fx: [], flags: {}, beatsFired: {}, pendingBeats: [],
      traps: [], trapsToPlace: 0, barricades: 0, knockedOut: [], lineTiles: clone(D().MAPS[mapId].line), zig: (!navy && scn.professions.soldier) ? clone(D().MAPS[mapId].zigzag) : [],
      captain: { unitId: null, fallen: false, wounded: false }, rumUsed: {}, rain: false, sprung: false, seq: [], over: null, spawnQueue: [], officerWounds: [], anyMarineRouted: false, aiQueue: [], base: {},
    };
    if (navy) buildNavy(S); else buildPirate(S);
    autoDeploy(S);
    const allOff = live(S, S.ps).flatMap(u => u.officers || []);
    if (!navy && allOff.includes('Carpenter') && mapId === 'beach') S.barricades = 1;
    if (mapId === 'woods') S.trapsToPlace = T.woods.traps + (allOff.includes('Carpenter') ? T.woods.carpenterTraps : 0) + (scn.professions.thief ? T.woods.thiefTraps : 0);
    // break-point bases
    const sumMax = side => S.units.filter(u => u.side === side).reduce((s, u) => s + u.maxHp, 0);
    const sumHp = side => S.units.filter(u => u.side === side).reduce((s, u) => s + u.hp, 0);
    if (navy) { S.base.P = sumMax('P'); S.base.S = sumHp('S'); }
    else { S.base.P = sumMax('P'); if (T.rules.breakCountsWholeForce) S.base.S = sumMax('S') + S.spawnQueue.reduce((s, q) => s + q.o.men, 0); }
    log(S, navy ? "Key's side: the collapsing landing." : `${planName(scn.plan)}: ${S.map.name.toLowerCase()} map.`, 'big');
    if (allOff.includes('Navigator')) log(S, navigatorNote(S), 'note');
    return S;
  }
  function planName(p) { return { hold: 'Hold the beach', storm: 'Storm plan', ambush: 'Ambush', feigned: 'Feigned retreat', navy: "Key's side" }[p]; }
  function navigatorNote(S) {
    if (S.navy) return 'Navigator: the pirates hold the sandbag line, with guns at the left treeline. The right-hand woods look too quiet.';
    return S.mapId === 'beach' ? `Navigator: wave one lands this turn on the left, centre and right; wave two follows on turn ${S.T.beach.wave2Turn}.`
      : 'Navigator: the column will march straight up the track.';
  }
  function ownUnits(S, side) {
    const sc = S.scn, T = S.T, m = S.muster, info = musterInfo(sc, T);
    const pe = T.edge[sc.crewTier] || 0, pm = T.morale[sc.moraleBand] || 7;
    const offName = i => (i >= 0 && sc.officers[i]) ? sc.officers[i] : null;
    const base = { side, own: true, edge: pe, morale: pm };
    let bat = null;
    if (info.guns) {
      const offs = m.batteryOfficers.map(offName).filter(Boolean);
      bat = mkUnit(S, Object.assign({}, base, { name: 'Your guns', short: 'Guns', type: 'battery', guns: info.guns, men: info.gunners, officers: offs, rallyEdge: offs.length ? T.leaders.officer : null }));
    }
    const names = ['First', 'Second', 'Third'];
    const comps = m.companies.map((c, i) => {
      const offs = c.officers.map(offName).filter(Boolean);
      return mkUnit(S, Object.assign({}, base, { name: names[i] + ' company', short: ['1st', '2nd', '3rd'][i], type: c.type, men: c.men, officers: offs, scouts: sc.tags.nativeScouts, rallyEdge: offs.length ? T.leaders.officer : null, inBoat: side === 'S' }));
    });
    return { bat, comps };
  }
  function buildPirate(S) {
    const sc = S.scn, T = S.T, F = T.forces;
    const { bat, comps } = ownUnits(S, 'P');
    mkUnit(S, { side: 'P', ally: true, name: "Twopenny's crew", short: 'Twopenny', type: 'boarders', men: F.twopennyMen, edge: T.edge[F.twopennyTier] || 0, morale: T.morale.twopenny, rallyEdge: T.leaders.twopenny, twopenny: true, leaders: ['Twopenny'] });
    mkUnit(S, { side: 'P', ally: true, name: "Twopenny's guns", short: 'TP guns', type: 'battery', guns: F.twopennyGuns, men: F.twopennyGuns * T.muster.menPerGun, edge: T.edge[F.twopennyTier] || 0, morale: T.morale.twopenny });
    let bands = sc.speech === 'clean' ? 2 : 1, freddy = null;
    if (sc.freddy) { freddy = mkUnit(S, { side: 'P', ally: true, name: "Freddy's crew", short: 'Freddy', type: 'boarders', men: F.freddyMen, edge: T.edge[F.freddyTier] || 0, morale: T.morale.freddy, rallyEdge: T.leaders.freddy, freddy: true, leaders: ['Freddy'] }); bands--; }
    for (let i = 0; i < bands; i++) mkUnit(S, { side: 'P', ally: true, name: 'Ocracoke band ' + (i + 1), short: 'Band ' + (i + 1), type: 'boarders', men: F.bandMen, edge: T.edge[F.bandTier] || 0, morale: T.morale.band, rallyEdge: T.leaders.bandCaptain, leaders: ['band captain'] });
    let cu = null;
    if (sc.position === 'guns') cu = bat || S.units.find(u => u.name === "Twopenny's guns");
    else if (sc.position === 'freddy' && freddy) cu = freddy;
    else cu = comps[S.muster.captainCompany] || comps[0];
    S.captain.unitId = cu.id;
    if (sc.brother) (comps.find(u => u.type === 'marksmen') || comps[0]).brother = true;
    // Scots
    const me = T.edge[F.marineTier] || 1, dread = Math.max(0, Math.min(3, sc.dread || 0)); // the 0-3 band (§45.3), never the raw meter
    if (S.mapId === 'beach') {
      const w1 = [[6, 8], [4, 8], [1, 8]], w2 = [[6, 11], [4, 11], [1, 11]];
      for (let i = 0; i < Math.min(3, F.marineCompanies); i++) {
        const cmd = i === 1;
        const u = mkUnit(S, { side: 'S', name: cmd ? "Lieutenant's company" : 'Marine company ' + (i + 1), short: cmd ? 'Lt.' : 'M' + (i + 1), type: 'marines', men: F.marineMen, edge: me, morale: (cmd ? T.morale.command : T.morale.marines) - dread, command: cmd, inBoat: true, leaders: cmd ? ['the lieutenant'] : [] });
        u.x = w1[i][0]; u.y = w1[i][1];
      }
      for (let i = 3; i < F.marineCompanies; i++) S.spawnQueue.push({ round: T.beach.wave2Turn, at: w2[(i - 3) % 3], o: { side: 'S', name: 'Marine company ' + (i + 1), short: 'M' + (i + 1), type: 'marines', men: F.marineMen, edge: me, morale: T.morale.marines - dread, inBoat: true }, wave2: true });
    } else {
      const fast = sc.plan === 'feigned';
      const entries = [[4, 11], [3, 11], [5, 11], [2, 11], [6, 11]];
      const list = [];
      for (let i = 0; i < F.woodsCompanies; i++) list.push({ side: 'S', name: 'Marine company ' + (i + 1), short: 'M' + (i + 1), type: 'marines', men: F.marineMen, edge: me, morale: T.morale.marines - dread });
      list.splice(1, 0, { side: 'S', name: "Lieutenant's company", short: 'Lt.', type: 'marines', men: F.marineMen, edge: me, morale: T.morale.command - dread, command: true, leaders: ['the lieutenant'] });
      list.forEach((o, i) => S.spawnQueue.push({ round: fast ? 1 : (i < 3 ? 1 : 2), at: entries[i % entries.length], o }));
      if (!fast) S.spawnQueue.push({ round: 1, at: [0, 11], o: { side: 'S', name: 'Flanking company', short: 'Flank', type: 'marines', men: F.marineMen, edge: me, morale: T.morale.marines - dread, flanker: !sc.flankersRevealed, revealed: !!sc.flankersRevealed, flankerRole: true } });
    }
  }
  function buildNavy(S) {
    const sc = S.scn, T = S.T, F = T.forces, N = T.navy;
    // pirates (AI)
    const tp = mkUnit(S, { side: 'P', name: "Twopenny's crew", short: 'Twopenny', type: 'boarders', men: F.twopennyMen, edge: T.edge[F.twopennyTier] || 0, morale: T.morale.twopenny, rallyEdge: T.leaders.twopenny, twopenny: true, leaders: ['Twopenny'] });
    const tg = mkUnit(S, { side: 'P', name: "Twopenny's guns", short: 'TP guns', type: 'battery', guns: F.twopennyGuns, men: F.twopennyGuns * T.muster.menPerGun, edge: T.edge[F.twopennyTier] || 0, morale: T.morale.twopenny });
    let n = sc.doubleAgent ? 3 : 2;
    const bandTypes = ['marksmen', 'boarders', 'marksmen'];
    const bands = [];
    let fr = null;
    if (sc.freddy) { fr = mkUnit(S, { side: 'P', name: "Freddy's crew", short: 'Freddy', type: 'boarders', men: F.freddyMen, edge: T.edge[F.freddyTier] || 0, morale: T.morale.freddy, rallyEdge: T.leaders.freddy, freddy: true, leaders: ['Freddy'], hidden: true, aiHold: true }); n--; }
    for (let i = 0; i < n; i++) bands.push(mkUnit(S, { side: 'P', name: 'Pirate band ' + (i + 1), short: 'Band ' + (i + 1), type: bandTypes[i], men: F.bandMen, edge: T.edge[F.bandTier] || 0, morale: T.morale.band, rallyEdge: T.leaders.bandCaptain, leaders: ['band captain'] }));
    if (sc.brother) (bands.find(b => b.type === 'marksmen') || bands[0]).brother = true;
    const place = (u, x, y) => { u.x = x; u.y = y; };
    place(tp, 4, 3); place(tg, 6, 1); if (fr) place(fr, 1, 2);
    const spots = [[5, 3], [2, 3], [7, 3], [3, 2]];
    bands.forEach((b, i) => place(b, ...spots[i]));
    // marines (Key's, player-commanded)
    const me = T.edge[F.marineTier] || 1;
    const pos = [[6, 5], [4, 4], [2, 5], [5, 6], [3, 7], [1, 6]];
    for (let i = 0; i < N.marineCompanies; i++) {
      const thompson = i === 1;
      const u = mkUnit(S, { side: 'S', ally: true, name: thompson ? "Thompson's company" : 'Marine company ' + (i + 1), short: thompson ? 'Thomp.' : 'M' + (i + 1), type: 'marines', men: F.marineMen, edge: me, morale: 1 + Math.floor(rnd(S) * N.marineMoraleMax) });
      u.hp = Math.max(1, Math.round(u.maxHp * (N.marineHpMin + rnd(S) * (N.marineHpMax - N.marineHpMin))));
      if (thompson) u.morale = 2;
      place(u, ...pos[i % pos.length]);
    }
    const marines = S.units.filter(u => u.side === 'S');
    marines.slice().sort((a, b) => b.y - a.y).slice(0, N.routingAtStart).forEach(u => { u.routing = true; u.morale = 1; });
    // player's own crew in boats
    const { comps } = ownUnits(S, 'S');
    const boats = [[6, 11], [4, 11], [1, 11]];
    comps.forEach((c, i) => { c.inBoat = true; place(c, ...boats[i]); });
    S.captain.unitId = (comps[S.muster.captainCompany] || comps[0]).id;
    S.rain = true;
  }
  function deployOk(S, u, x, y) {
    if (!inb(x, y) || u.side !== S.ps) return false;
    const c = S.grid[y][x], t = D().TERRAIN[c];
    if (S.navy) return !!u.own && t.water && !t.impass && y >= 10;
    if (t.impass || t.water || t.wade) return false;
    if (S.mapId === 'beach') {
      if (u.type === 'battery') return c === 'G' || (y === 2 && c !== 'F');
      return y <= 3 && c !== 'G';
    }
    if (u.type === 'battery') return y >= 1 && y <= 8 && c === '.';
    return y >= 1 && y <= 8 && c === 'F';
  }
  function autoDeploy(S) {
    if (S.navy) return;
    const P = live(S, 'P');
    const take = (u, prefs) => { for (const [x, y] of prefs) if (deployOk(S, u, x, y) && !unitAt(S, x, y)) { u.x = x; u.y = y; return true; } return false; };
    const all = []; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) all.push([x, y]);
    if (S.mapId === 'beach') {
      const line = [[5, 3], [4, 3], [7, 3], [2, 3], [6, 3], [3, 3]], behind = [[4, 2], [6, 2], [3, 2], [5, 2], [2, 2], [7, 2]];
      for (const u of P) {
        if (u.type === 'battery') { take(u, u.own ? [[5, 1], [6, 1]] : [[6, 1], [5, 1]]) || take(u, all); continue; }
        if (u.freddy) { take(u, [[1, 2], [0, 2], [1, 3], [0, 1]]) || take(u, all); u.hidden = true; continue; }
        if (u.type === 'marksmen') take(u, line) || take(u, behind) || take(u, all);
        else take(u, behind) || take(u, line) || take(u, all);
      }
    } else {
      const prefs = [[3, 6], [5, 6], [3, 8], [5, 8], [5, 4], [2, 4], [3, 5], [5, 5], [2, 7], [6, 7], [6, 3], [1, 6]];
      for (const u of P) {
        if (u.type === 'battery') { take(u, [[2, 3], [4, 1], [3, 7], [5, 7]]) || take(u, all); continue; }
        take(u, prefs) || take(u, all);
      }
    }
  }
  function deployMove(S, u, x, y) {
    if (S.phase !== 'deploy' || !deployOk(S, u, x, y)) return false;
    const o = unitAt(S, x, y);
    if (o && o !== u) { if (!deployOk(S, o, u.x, u.y)) return false; o.x = u.x; o.y = u.y; }
    u.x = x; u.y = y; return true;
  }
  function placeTrap(S, x, y) {
    if (S.grid[y][x] !== 'F' || y < 1) return false;
    const ex = S.traps.findIndex(t => t.x === x && t.y === y);
    if (ex >= 0) { S.traps.splice(ex, 1); S.trapsToPlace++; return true; }
    if (S.trapsToPlace <= 0) return false;
    S.traps.push({ x, y, spent: false }); S.trapsToPlace--; return true;
  }
  function placeBarricade(S, x, y) {
    if (S.barricades <= 0) return false;
    const c = S.grid[y][x];
    if (!(c === '.' || c === 'R') || y < 2 || y > 4 || unitAt(S, x, y) && false) return false;
    S.grid[y][x] = 'X'; S.barricades--; S.lineTiles.push([x, y]);
    return true;
  }

  // ---------- flow ----------
  function startBattle(S) {
    for (const u of live(S, 'P')) if (S.mapId === 'woods' && S.grid[u.y][u.x] === 'F') u.hidden = true;
    if (S.navy) S.seq = ['barrage1', 'gunnery', 'barrage2', 'arrival', 'round'];
    else if (S.mapId === 'beach') S.seq = ['barrage1', 'b4', 'barrage2', 'fireCard', 'round'];
    else S.seq = (S.scn.plan === 'feigned' ? ['feignedBarrage'] : []).concat(['woodsWait', 'round']);
    S.phase = 'pre';
    advance(S);
  }
  function advance(S) {
    while (!S.pendingBeats.length && !S.over) {
      if (S.phase === 'player' || S.phase === 'ai') return;
      const step = S.seq.shift();
      if (!step) return;
      runStep(S, step);
    }
  }
  function barrage(S, pct, tiles, morale) {
    for (const u of live(S, 'P')) {
      const c = S.grid[u.y][u.x];
      if (!tiles.includes(c)) continue;
      const dmg = Math.max(1, Math.round(u.maxHp * pct));
      u.hp = Math.max(1, u.hp - dmg);
      fx(S, { t: 'dmg', id: u.id, n: dmg });
      if (morale) setMorale(S, u, u.morale - morale);
    }
  }
  function runStep(S, step) {
    const T = S.T;
    if (step === 'barrage1') {
      log(S, `The squadron opens fire: the first barrage. Everyone outside the forest loses ${Math.round(T.beach.barrage1Pct * 100)}% and ${T.morale.barrage1} morale.`, 'big');
      barrage(S, T.beach.barrage1Pct, ['X', '.', 'R'], T.morale.barrage1);
      const line = S.lineTiles.filter(([x, y]) => S.grid[y][x] === 'X');
      for (let i = 0; i < T.beach.sandbagsKnockedOut && line.length; i++) {
        const j = Math.floor(rnd(S) * line.length); const [x, y] = line.splice(j, 1)[0];
        S.grid[y][x] = 'R'; S.knockedOut.push([x, y]);
      }
      log(S, `${S.knockedOut.length} sandbag tiles are knocked out and turn to rubble. They still count as the line.`);
    } else if (step === 'b4') {
      // From the game's scene (M10 PR 5): the scene already asked between
      // the barrages, so its choice applies here with no card.
      if (S.scn.fromScene) { BEAT_LOGIC.b4[S.scn.b4 || 0].apply(S); S.beatsFired.b4 = true; } else trigger(S, 'b4');
    }
    // From Key's side's scenes (M10 PR 6): the bombardment scene already
    // chose the target and rolled the ship's Gunnery, and Turning the Tide
    // told the boats going in, so no card shows.
    else if (step === 'gunnery') { if (S.scn.fromScene) { BEAT_LOGIC.gunnery[S.scn.gunAim || 0].apply(S, S.scn.gunResult || 'setback'); S.beatsFired.gunnery = true; checkEnd(S); } else trigger(S, 'gunnery'); }
    else if (step === 'arrival') { if (S.scn.fromScene) { BEAT_LOGIC.arrival[0].apply(S); S.beatsFired.arrival = true; } else trigger(S, 'arrival'); }
    else if (step === 'barrage2') { log(S, `The second barrage, as the boats come through the shoals: units on the sandbags lose ${Math.round(T.beach.barrage2Pct * 100)}%.`, 'big'); barrage(S, T.beach.barrage2Pct, ['X'], 0); }
    else if (step === 'fireCard') { if (S.scn.fromScene) { S.beatsFired.fire = true; scriptedFire(S); } else trigger(S, 'fire'); } // the scene says "Fire!"
    else if (step === 'feignedBarrage') { log(S, `You take the opening barrage before falling back: everyone loses ${Math.round(T.woods.feignedBarragePct * 100)}%.`, 'big'); barrage(S, T.woods.feignedBarragePct, Object.keys(D().TERRAIN), 0); }
    else if (step === 'woodsWait') trigger(S, 'woodsWait');
    else if (step === 'round') {
      S.round++;
      if (!S.navy) {
        const rt = T.beach.rainTurn - (S.scn.readWeather === 'partial' ? 1 : 0);
        if (S.round === rt && (S.mapId === 'beach' || T.rules.rainOnWoods)) { S.rain = true; log(S, 'The rain comes down in sheets.', 'big'); trigger(S, 'rain'); }
      }
      S.seq.unshift(...(S.navy ? ['player', 'ai'] : ['ai', 'player']), 'endRound');
    } else if (step === 'ai') aiBegin(S);
    else if (step === 'player') startPlayerTurn(S);
    else if (step === 'endRound') endRound(S);
  }
  function resetHits(S) { for (const u of S.units) u.hitDirs = []; }
  function startPlayerTurn(S) {
    S.phase = 'player';
    resetHits(S);
    for (const u of live(S, S.ps)) { u.moved = false; u.acted = false; u.waited = false; u.rallied = false; if (u.skipNext) { u.acted = true; u.skipNext = false; } }
    checkEnd(S);
  }
  function endPlayerTurn(S) {
    if (S.phase !== 'player') return;
    for (const u of live(S, S.ps).filter(u => u.routing)) routeMove(S, u);
    resolveEndure(S);
    if (!S.over) S.phase = 'pre';
    sideTurnEnd(S, S.ps);
    checkEnd(S);
    advance(S);
  }
  function endRound(S) {
    if (S.over) return;
    if (S.round >= turnLimit(S)) {
      if (S.navy) finish(S, 'P', 'The storm closes in, and you order the retreat to the boats.');
      else if (S.mapId === 'beach') finish(S, 'P', 'The fleet must leave before the storm: the Scots withdraw.');
      else finish(S, 'S', 'The column pushes through to the village.');
    } else S.seq.push('round');
  }
  function turnLimit(S) { return S.navy ? S.T.navy.turnLimit : S.mapId === 'beach' ? (S.scn.plan === 'storm' ? S.T.beach.stormTurnLimit : S.T.beach.turnLimit) : S.T.woods.turnLimit; }
  function sideTurnEnd(S, side) {
    if (S.over || side !== 'S') return;
    if (S.mapId === 'beach') {
      const held = S.lineTiles.filter(([x, y]) => { const o = unitAt(S, x, y); return o && o.side === 'S' && !o.routing; }).length;
      const need = S.navy ? S.T.navy.lineTakeTiles : S.T.beach.lineFallTiles;
      if (held >= need) finish(S, 'S', S.navy ? `Your side holds ${held} tiles of the sandbag line: the pirates break and scatter into the woods.` : `The marines hold ${held} tiles of the firing line: the line falls.`);
    } else {
      const n = S.units.filter(u => u.side === 'S' && u.reachedNorth).length;
      if (n >= S.T.woods.northEdgeCompanies) finish(S, 'S', `${n} marine companies break through to the village.`);
    }
  }
  function aiBegin(S) {
    S.phase = 'ai';
    resetHits(S);
    if (S.as === 'S') {
      for (const q of S.spawnQueue.slice()) {
        if (q.round > S.round) continue;
        if (q.wave2 && S.scn.plan === 'storm' && S.anyMarineRouted) { S.spawnQueue.splice(S.spawnQueue.indexOf(q), 1); if (S.base.S) S.base.S -= q.o.men; log(S, 'With a company already broken, wave two stays aboard.', 'note'); continue; }
        if (unitAt(S, q.at[0], q.at[1])) continue;
        const u = mkUnit(S, q.o); u.x = q.at[0]; u.y = q.at[1];
        S.spawnQueue.splice(S.spawnQueue.indexOf(q), 1);
        if (q.wave2) log(S, `${u.name} rows in with the second wave.`);
      }
      if (S.flags.hothead && !S.flags.hotheadDone) {
        S.flags.hotheadDone = true; S.sprung = true;
        const h = live(S, 'P').find(u => u.hidden && u.own); if (h) { h.hidden = false; }
        log(S, 'The early shot gives you away: the column is ready.', 'bad');
      }
    }
    for (const u of live(S, S.as)) { u.moved = false; u.acted = false; }
    S.aiQueue = live(S, S.as).sort((a, b) => S.as === 'S' ? a.y - b.y : b.y - a.y).map(u => u.id);
  }
  function aiStep(S) {
    while (S.aiQueue.length) {
      const u = byId(S, S.aiQueue.shift());
      if (!u || u.gone || S.over) continue;
      if (S.as === 'S') scotsUnit(S, u); else pirateUnit(S, u);
      checkEnd(S);
      return u;
    }
    return null;
  }
  function aiEnd(S) {
    resolveEndure(S);
    sideTurnEnd(S, S.as);
    checkEnd(S);
    if (!S.over) S.phase = 'pre';
  }
  function scotsUnit(S, u) {
    if (u.routing) { routeMove(S, u); return; }
    if (u.inBoat) { boatMove(S, u); return; }
    if (u.landedRound === S.round) return;
    if (u.flanker && !u.revealed) { flankerMove(S, u); return; }
    if (S.mapId === 'woods' && !S.sprung && !u.flankerRole) { goToward(S, u, northRow(), moveOf(S, u)); if (u.y === 0) u.reachedNorth = true; return; }
    aware(S, u);
    if (S.mapId === 'woods' && u.y === 0 && !u.gone && !u.routing) u.reachedNorth = true;
  }
  function northRow() { const a = []; for (let x = 0; x < W; x++) a.push([x, 0]); return a; }
  function goToward(S, u, goals, mp, opts) {
    const R = reachable(S, u, mp, opts);
    const d = distField(S, u, goals, opts);
    let best = key(u.x, u.y), bv = d[u.y][u.x], bc = 0;
    for (const [k, v] of R) { const [x, y] = k.split(',').map(Number); const dv = d[y][x]; if (dv < bv || (dv === bv && v.c < bc)) { best = k; bv = dv; bc = v.c; } }
    if (best !== key(u.x, u.y)) { walk(S, u, pathTo(R, best)); u.moved = true; }
  }
  function flankerMove(S, u) {
    goToward(S, u, northRow().filter(([x]) => x <= 1), S.T.units.marines.move, { cols: [0, 1] });
    if (!u.revealed) return;
    const f = meleeTargets(S, u); if (f.length) doMelee(S, u, f.sort((a, b) => a.hp - b.hp)[0]);
  }
  function boatMove(S, u) {
    const mp = moveOf(S, u);
    const goals = []; for (let x = 0; x < W; x++) goals.push([x, 8]);
    if (u.y !== 8) goToward(S, u, goals, mp);
    if (u.y === 8 && !u.gone) {
      for (const dx of [0, -1, 1]) {
        const x = u.x + dx;
        if (inb(x, 7) && !unitAt(S, x, 7)) { const from = { x: u.x, y: u.y }; u.x = x; u.y = 7; u.inBoat = false; u.landedRound = S.round; log(S, `${u.name} wades ashore.`); fx(S, { t: 'move', id: u.id, from }); revealAround(S, u); if (!S.flags.landed) { S.flags.landed = true; trigger(S, 'sand', { unit: u.id }); } break; }
      }
    }
  }
  function pickTarget(S, arr) { return arr.slice().sort((a, b) => (onLine(S, b) - onLine(S, a)) || (a.hp - b.hp))[0]; }
  function aware(S, u) {
    const foes = () => S.units.filter(o => !o.gone && o.side !== u.side && !o.inBoat && isVisibleTo(S, u.side, o));
    let adj = meleeTargets(S, u);
    if (adj.length) { doMelee(S, u, pickTarget(S, adj)); return; }
    const mp = moveOf(S, u);
    const R = reachable(S, u, mp);
    let dest = null;
    if (S.mapId === 'beach') {
      const free = S.lineTiles.filter(([x, y]) => R.has(key(x, y)) && !(x === u.x && y === u.y));
      if (free.length) dest = key(...free.sort((a, b) => R.get(key(...a)).c - R.get(key(...b)).c)[0]);
    }
    if (!dest) {
      let bs = -Infinity;
      const F = foes();
      for (const [k, v] of R) {
        const [x, y] = k.split(',').map(Number);
        const af = F.filter(f => Math.max(Math.abs(f.x - x), Math.abs(f.y - y)) === 1);
        if (!af.length) continue;
        const s = 10 - v.c + (af.some(f => onLine(S, f)) ? 2 : 0) - Math.min(...af.map(f => f.hp)) / 50;
        if (s > bs) { bs = s; dest = k; }
      }
    }
    if (dest && dest !== key(u.x, u.y)) { walk(S, u, pathTo(R, dest)); u.moved = true; }
    else if (!dest) {
      const F = foes();
      let goals;
      if (S.mapId === 'beach') goals = S.lineTiles;
      else if (F.length) { goals = []; for (const f of F) for (const [dx, dy] of DIRS) if (inb(f.x + dx, f.y + dy)) goals.push([f.x + dx, f.y + dy]); }
      else goals = northRow();
      goToward(S, u, goals, mp);
    }
    if (u.gone || S.over || u.landedRound === S.round) return;
    adj = meleeTargets(S, u);
    if (adj.length) { doMelee(S, u, pickTarget(S, adj)); return; }
    const ft = fireTargets(S, u);
    if (ft.length) doVolley(S, u, ft.sort((a, b) => volleyParts(S, u, b).total - volleyParts(S, u, a).total || a.hp - b.hp)[0]);
  }
  // pirate defenders (navy side)
  function pirateUnit(S, u) {
    if (u.routing) { routeMove(S, u); return; }
    if (u.freddy && u.aiHold) {
      const near = live(S, 'S').some(o => !o.inBoat && cheb(o, u) <= 2);
      if (S.round >= S.T.navy.freddyTurn || near) { u.aiHold = false; u.hidden = false; log(S, "Freddy's crew bursts out of the trees!", 'big'); trigger(S, 'freddyNavy', { unit: u.id }); }
      else return;
    }
    if (u.rallyEdge != null && u.morale <= 3) { doRally(S, u); return; }
    if (u.type === 'battery') { const t = fireTargets(S, u); if (t.length) doVolley(S, u, t.sort((a, b) => cheb(a, u) - cheb(b, u) || a.hp - b.hp)[0]); return; }
    const adj = meleeTargets(S, u);
    if (adj.length) {
      const t = adj.sort((a, b) => a.hp - b.hp)[0];
      if (u.type === 'marksmen' && canFire(S, u)) doVolley(S, u, t);
      else doMelee(S, u, t, { pistols: !u.pistolUsed });
      return;
    }
    if (u.type === 'boarders') {
      const foes = live(S, 'S').filter(o => !o.inBoat && (u.freddy || o.y <= 5));
      if (foes.length) {
        const R = reachable(S, u, S.T.units.boarders.move);
        let best = null, bs = -Infinity;
        for (const [k, v] of R) {
          const [x, y] = k.split(',').map(Number);
          const af = foes.filter(o => Math.max(Math.abs(o.x - x), Math.abs(o.y - y)) === 1);
          if (!af.length) continue;
          const s = 10 - v.c - Math.min(...af.map(o => o.hp)) / 20 + (af.some(o => o.routing) ? 2 : 0);
          if (s > bs) { bs = s; best = k; }
        }
        if (best) {
          if (best !== key(u.x, u.y)) { walk(S, u, pathTo(R, best)); u.moved = true; }
          const m = meleeTargets(S, u); if (m.length) doMelee(S, u, m.sort((a, b) => a.hp - b.hp)[0], { pistols: !u.pistolUsed });
        }
      }
      return;
    }
    const ft = fireTargets(S, u);
    if (ft.length) doVolley(S, u, ft.sort((a, b) => volleyParts(S, u, b).total - volleyParts(S, u, a).total || a.hp - b.hp)[0]);
  }
  function onLine(S, u) { return S.lineTiles.some(([x, y]) => x === u.x && y === u.y) ? 1 : 0; }
  function retreatGoals(S, u) {
    const g = [];
    if (u.side === 'S') { for (let x = 0; x < W; x++) g.push([x, 11]); }
    else if (S.mapId === 'beach') for (let x = 0; x < W; x++) g.push([x, 0]);
    else for (let y = 0; y < H; y++) { g.push([0, y]); g.push([7, y]); }
    return g;
  }
  function routeMove(S, u) {
    const goals = retreatGoals(S, u);
    const onGoal = () => goals.some(([x, y]) => x === u.x && y === u.y);
    if (onGoal()) { leave(S, u); return; }
    const mp = u.inBoat ? Math.max(1, moveOf(S, u)) : (S.T.units[u.type].move || 1);
    const opts = { ignoreZoc: true, routing: true };
    const R = reachable(S, u, mp, opts), d = distField(S, u, goals, opts);
    let best = key(u.x, u.y), bv = d[u.y][u.x];
    for (const [k] of R) { const [x, y] = k.split(',').map(Number); if (d[y][x] < bv) { bv = d[y][x]; best = k; } }
    if (best !== key(u.x, u.y)) walk(S, u, pathTo(R, best));
    if (!u.gone && onGoal()) leave(S, u);
  }
  function leave(S, u) { u.gone = true; u.routedOff = true; log(S, `${u.name} ${u.side === 'S' ? (S.mapId === 'beach' ? 'rows away' : 'flees down the track') : 'flees the field'}.`); }

  // ---------- end ----------
  function sideLoss(S, side) {
    const us = S.units.filter(u => u.side === side);
    let present = 0;
    for (const u of us) { if (!u.gone) present += u.hp; else if (u.routedOff && !S.T.rules.routedOffCountsLost) present += u.hp; }
    let base = S.base[side];
    if (base == null) base = us.reduce((s, u) => s + u.maxHp, 0);
    else if (side === 'S' && !S.navy) present += S.spawnQueue.reduce((s, q) => s + q.o.men, 0);
    return { lost: Math.max(0, base - present), max: base };
  }
  function breakFrac(S, side) {
    if (S.navy) return side === 'P' ? S.T.navy.breakPirates : S.T.navy.breakKey;
    const b = S.mapId === 'beach' ? S.T.beach : S.T.woods; return side === 'P' ? b.breakPirates : b.breakScots;
  }
  function checkEnd(S) {
    if (S.over || S.phase === 'deploy') return;
    const s = sideLoss(S, 'S'), p = sideLoss(S, 'P');
    if (S.navy) {
      if (p.lost / p.max >= breakFrac(S, 'P')) return finish(S, 'S', 'The pirates reach their break point and scatter into the woods.');
      if (s.lost / s.max >= breakFrac(S, 'S')) return finish(S, 'P', 'Your side reaches its break point, and you order the retreat to the boats.');
      return;
    }
    if (s.max > 0 && s.lost / s.max >= breakFrac(S, 'S')) return finish(S, 'P', 'The Scots reach their break point and run for the boats.');
    if (S.mapId === 'woods') { const cmd = S.units.find(u => u.command); if (cmd && (cmd.routing || cmd.gone)) return finish(S, 'P', "The lieutenant's company breaks, and the column falls back to the boats."); }
    if (p.lost / p.max >= breakFrac(S, 'P')) return finish(S, 'S', 'Your side reaches its break point.');
    if (!live(S, 'S').length && S.spawnQueue.length === 0 && S.round > 0) return finish(S, 'P', 'No marines are left on the field.');
  }
  function finish(S, winner, reason) {
    if (S.over) return;
    const p = sideLoss(S, S.ps);
    const frac = p.lost / p.max;
    const won = winner === S.ps;
    let band;
    if (won) band = /break point|breaks|scatter/.test(reason) && S.round < S.T.bands.routBefore ? 'Rout' : frac < S.T.bands.hardWinAt ? 'Win' : 'Hard Win';
    else {
      const comps = S.units.filter(u => u.own && u.type !== 'battery');
      const allRouted = comps.every(u => u.routing || u.gone);
      band = (S.captain.fallen || allRouted) ? 'Disaster' : 'Loss';
    }
    S.over = { winner, won, reason, band, lostFrac: frac, round: S.round };
    S.phase = 'over';
    for (const u of live(S, winner === 'P' ? 'S' : 'P')) u.routing = true;
    log(S, `${reason} Result: ${band}.`, 'big');
  }
  function aftermath(S) {
    const A = S.T.aftermath;
    let lostTotal = 0, killedT = 0, woundedT = 0;
    const surgeon = S.units.some(u => u.own && hasOff(u, 'Surgeon'));
    const row = u => {
      const lost = Math.round(u.men * (1 - u.hp / u.maxHp));
      let killed = Math.round(lost * A.killedShare), wounded = lost - killed;
      if (u.own && surgeon) { const s = Math.round(killed * A.surgeonShift); killed -= s; wounded += s; }
      if (u.own) { lostTotal += lost; killedT += killed; woundedT += wounded; }
      return { name: u.name, own: u.own, side: u.side, men: u.men, lost, killed, wounded, status: u.destroyed ? 'cut to pieces' : u.routedOff ? 'fled the field' : u.routing ? 'routed' : moraleWord(u.morale) };
    };
    const friends = S.units.filter(u => u.side === S.ps).map(row);
    const enemies = S.units.filter(u => u.side === S.as).map(row);
    const band = S.over ? S.over.band : '-';
    const casualty = -Math.min(A.casualtyMoraleCap, Math.floor(lostTotal / A.casualtyMoralePer));
    const bandMod = A[band.replace(' ', '')] || 0;
    const sum = rows => rows.reduce((a, r) => ({ lost: a.lost + r.lost, killed: a.killed + r.killed, wounded: a.wounded + r.wounded, men: a.men + r.men }), { lost: 0, killed: 0, wounded: 0, men: 0 });
    return { friends, enemies, enemyTotal: sum(enemies), lostTotal, killedT, woundedT, casualty, bandMod, morale: casualty + bandMod, band, surgeon, officerWounds: S.officerWounds, captainFallen: S.captain.fallen, captainWounded: S.captain.wounded, flags: S.flags };
  }

  // ---------- player API ----------
  function playerMove(S, u, x, y) {
    if (S.phase !== 'player' || u.side !== S.ps || u.moved || u.acted || u.routing || u.type === 'battery') return false;
    const R = reachable(S, u, moveOf(S, u));
    const k = key(x, y); if (!R.has(k) || k === key(u.x, u.y)) return false;
    walk(S, u, pathTo(R, k)); u.moved = true;
    checkEnd(S);
    return true;
  }
  function playerReach(S, u) {
    if (S.phase !== 'player' || u.side !== S.ps || u.moved || u.acted || u.routing || u.type === 'battery' || u.landedRound === S.round) return new Map();
    return reachable(S, u, moveOf(S, u));
  }
  function rangeTiles(S, u) {
    if (u.type === 'boarders' || u.inBoat) return [];
    const r = rangeOf(S, u), out = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if ((x !== u.x || y !== u.y) && Math.max(Math.abs(x - u.x), Math.abs(y - u.y)) <= r) out.push([x, y]);
    return out;
  }

  return {
    W, H, BEAT_LOGIC,
    get TERRAIN() { return D().TERRAIN; }, get MAPS() { return D().MAPS; }, get DEFAULT_TUNING() { return D().DEFAULT_TUNING; },
    get DEFAULT_SCENARIO() { return D().DEFAULT_SCENARIO; }, get DEFAULT_BEAT_TEXT() { return D().DEFAULT_BEAT_TEXT; }, get OFFICER_TYPES() { return D().OFFICER_TYPES; },
    rnd, seedOf,
    clone, merge, newBattle, startBattle, advance, resolveBeat, beatChoices, endPlayerTurn, playerMove, playerReach, rangeTiles,
    fireTargets, meleeTargets, doVolley, doMelee, previewVolley, previewMelee, odds, canFire, canRally, doRally, rallyEdge, canRum, doRum, canCallBack, callBackTargets, doCallBack,
    deployMove, deployOk, placeTrap, placeBarricade, unitAt, live, cheb, moraleWord, sideLoss, breakFrac, turnLimit, aftermath, isVisibleTo, captainUnit, isCaptain, planName, terr, checkEnd,
    aiStep, aiEnd, musterInfo, validCounts, splitMen, defaultMuster, musterProblems, coverAt,
  };
  })();
})();
