// 霉霉幫的電腦對手：守巢＋定時一波一波往沙丘鎮推
import { addUnit, get, aiOrderAttackMove, nearestFreeTile, edgeDist } from './sim.js';
import { dist } from './util.js';

export function aiInit(G) {
  const A = (G.ai = { nextWave: G.diff.firstWave, wave: 0, scouted: false, refillAt: 0, raged: false, warned: false });
  const nest = enemyNest(G);
  const g = G.tuning.ai.guards;
  for (const [type, n] of Object.entries(g)) for (let i = 0; i < n; i++) spawnGuard(G, nest, type);
  void A;
}

function enemyNest(G) { return G.list.find((e) => !e.dead && e.type === 'nest'); }

function spawnNear(G, b, type) {
  const T = G.T;
  const a = G.rand() * Math.PI * 2;
  const [fx, fy] = nearestFreeTile(G, Math.round(b.tx + b.w / 2 + Math.cos(a) * (b.w / 2 + 1.2)), Math.round(b.ty + b.h / 2 + Math.sin(a) * (b.h / 2 + 1.2)));
  const u = addUnit(G, type, 1, (fx + 0.5) * T, (fy + 0.5) * T);
  u.born = G.t;
  return u;
}

function spawnGuard(G, nest, type) {
  if (!nest) return null;
  const u = spawnNear(G, nest, type);
  u.role = 'guard';
  const a = G.rand() * Math.PI * 2;
  u.home = { x: nest.x + Math.cos(a) * 150 - 40, y: nest.y + Math.sin(a) * 120 + 60 };
  u.order = { type: 'move', x: u.home.x, y: u.home.y };
  return u;
}

function playerTarget(G, from) {
  // 先找沙漏塔，其次最近的建築
  const tw = G.list.find((e) => !e.dead && e.type === 'tower' && e.team === 0);
  if (tw) return tw;
  let best = null, bd = Infinity;
  for (const e of G.list) if (!e.dead && e.team === 0 && e.kind === 'building') { const d = dist(e.x, e.y, from.x, from.y); if (d < bd) { bd = d; best = e; } }
  return best;
}

export function waveComposition(G, n) {
  const s = G.diff.size;
  const ageBoost = G.age - 1;
  const blob = Math.round((2 + 1.0 * n) * s);
  const shroom = Math.round((n * 0.55 + ageBoost * 0.5) * s);
  const golem = n >= 4 ? Math.round(((n - 3) * 0.5 + ageBoost * 0.5) * s) : (ageBoost >= 1 && n >= 3 ? 1 : 0);
  let total = blob + shroom + golem;
  const cap = 26;
  const k = total > cap ? cap / total : 1;
  return { blob: Math.max(1, Math.round(blob * k)), shroom: Math.round(shroom * k), golem: Math.round(golem * k) };
}

export function aiStep(G, dt) {
  const A = G.ai;
  if (!A || G.over) return;
  const nest = enemyNest(G);
  if (!nest) return;

  // 一隻偵查
  if (!A.scouted && G.t >= G.tuning.ai.scoutAt) {
    A.scouted = true;
    const u = spawnNear(G, nest, 'blob');
    const tg = playerTarget(G, nest);
    if (tg) aiOrderAttackMove(G, u, tg.x + 60, tg.y - 80);
    u.role = 'wave';
  }

  // 預告
  if (!A.warned && G.t >= A.nextWave - 20) {
    A.warned = true;
    G.events.push({ type: 'waveSoon', n: A.wave + 1, in: Math.round(A.nextWave - G.t) });
  }

  // 一波
  if (G.t >= A.nextWave) {
    A.wave++;
    A.warned = false;
    A.nextWave = G.t + G.diff.interval;
    const comp = waveComposition(G, A.wave);
    const spawners = G.list.filter((e) => !e.dead && e.type === 'spawner');
    const srcs = spawners.length ? spawners : [nest];
    // 菇菇窩被拆了就少一點
    const mul = spawners.length ? 1 : 0.6;
    const tg = playerTarget(G, nest);
    let i = 0, cx = 0, cy = 0, n = 0;
    for (const [type, cnt] of Object.entries(comp)) {
      for (let k = 0; k < Math.round(cnt * mul); k++) {
        const s = srcs[i++ % srcs.length];
        const u = spawnNear(G, s, type);
        u.role = 'wave';
        if (tg) aiOrderAttackMove(G, u, tg.x + (G.rand() - 0.5) * 80, tg.y + (G.rand() - 0.5) * 80);
        cx += u.x; cy += u.y; n++;
      }
    }
    G.events.push({ type: 'wave', n: A.wave, x: n ? cx / n : nest.x, y: n ? cy / n : nest.y, count: n });
  }

  // 波次的人：目標死了就找下一個
  for (const u of G.list) {
    if (u.dead || u.team !== 1 || u.kind !== 'unit') continue;
    if (u.role === 'wave' && !u.order) {
      const tg = playerTarget(G, u);
      if (tg) aiOrderAttackMove(G, u, tg.x, tg.y);
    }
    if (u.role === 'guard' && (!u.order || u.order.type === 'move')) {
      // 有人靠近老巢就衝出去
      let threat = null, bd = G.tuning.ai.aggroR;
      for (const e of G.list) {
        if (e.dead || e.team !== 0) continue;
        const d = Math.min(edgeDist(G, nest, e) + nest.r, dist(e.x, e.y, u.home.x, u.home.y));
        if (d < bd) { bd = d; threat = e; }
      }
      if (threat) u.order = { type: 'attack', id: threat.id };
      else if (!u.order && dist(u.x, u.y, u.home.x, u.home.y) > 60) u.order = { type: 'move', x: u.home.x, y: u.home.y };
    }
  }

  // 補守衛
  if (G.t >= A.refillAt) {
    A.refillAt = G.t + G.tuning.ai.guardRefill;
    const g = G.tuning.ai.guards;
    for (const [type, n] of Object.entries(g)) {
      const have = G.list.filter((e) => !e.dead && e.team === 1 && e.role === 'guard' && e.type === type).length;
      if (have < n) spawnGuard(G, nest, type);
    }
  }

  // 老巢半血：爆出一群
  if (!A.raged && nest.hp < nest.maxHp * 0.5) {
    A.raged = true;
    for (let k = 0; k < 4; k++) { const u = spawnGuard(G, nest, k < 3 ? 'blob' : 'golem'); u.order = null; }
    G.events.push({ type: 'nestRage', x: nest.x, y: nest.y });
  }
  void get; void dt;
}
