// 霉霉幫（劇情、守護模式的反派）：守巢＋定時一波一波往最近的對手推
// 只用 G.rand 與寫死的方向表，連線時兩邊算出來一樣。
import { addUnit, aiOrderAttackMove, nearestFreeTile, edgeDist, foe, coreOf, DIRS } from './sim.js';

const d2 = (ax, ay, bx, by) => (ax - bx) * (ax - bx) + (ay - by) * (ay - by);

export function moldInit(G, P) {
  const D = G.tuning.ai.difficulty[P.diffKey || G.diffKey];
  P.ai = { nextWave: D.firstWave, wave: 0, scouted: false, refillAt: 0, raged: false, warned: false, waves: true };
  const nest = coreOf(G, P.i);
  const g = G.tuning.ai.guards;
  for (const [type, n] of Object.entries(g)) for (let i = 0; i < n; i++) spawnGuard(G, P, nest, type);
}

function spawnNear(G, P, b, type) {
  const T = G.T;
  const d = DIRS[(G.rand() * 16) | 0];
  const [fx, fy] = nearestFreeTile(G, Math.round(b.tx + b.w / 2 + d[0] * (b.w / 2 + 1.2)), Math.round(b.ty + b.h / 2 + d[1] * (b.h / 2 + 1.2)));
  const u = addUnit(G, type, P.i, (fx + 0.5) * T, (fy + 0.5) * T);
  u.born = G.t;
  return u;
}

function spawnGuard(G, P, nest, type) {
  if (!nest) return null;
  const u = spawnNear(G, P, nest, type);
  u.role = 'guard';
  const d = DIRS[(G.rand() * 16) | 0];
  u.home = { x: nest.x + d[0] * 150 - 40, y: nest.y + d[1] * 120 + 60 };
  u.order = { type: 'move', x: u.home.x, y: u.home.y };
  return u;
}

// 先找對手的主堡，沒有就找最近的建築
function targetFor(G, P, from) {
  let best = null, bd = Infinity;
  for (const Q of G.players) {
    if (Q.defeated || !foe(G, P.i, Q.i)) continue;
    const c = coreOf(G, Q.i);
    if (c) { const d = d2(c.x, c.y, from.x, from.y); if (d < bd) { bd = d; best = c; } }
  }
  if (best) return best;
  for (const e of G.list) if (!e.dead && e.kind === 'building' && foe(G, P.i, e.team)) { const d = d2(e.x, e.y, from.x, from.y); if (d < bd) { bd = d; best = e; } }
  return best;
}

export function waveComposition(G, P, n) {
  const D = G.tuning.ai.difficulty[P.diffKey || G.diffKey];
  const s = D.size;
  let maxAge = 1;
  for (const Q of G.players) if (foe(G, P.i, Q.i)) maxAge = Math.max(maxAge, Q.age);
  const ageBoost = maxAge - 1;
  const blob = Math.round((2 + 1.0 * n) * s);
  const shroom = Math.round((n * 0.55 + ageBoost * 0.5) * s);
  const golem = n >= 4 ? Math.round(((n - 3) * 0.5 + ageBoost * 0.5) * s) : (ageBoost >= 1 && n >= 3 ? 1 : 0);
  const total = blob + shroom + golem;
  const cap = 26;
  const k = total > cap ? cap / total : 1;
  return { blob: Math.max(1, Math.round(blob * k)), shroom: Math.round(shroom * k), golem: Math.round(golem * k) };
}

export function moldStep(G, P, dt) {
  const A = P.ai;
  if (!A || G.over) return;
  const nest = coreOf(G, P.i);
  if (!nest) return;
  const D = G.tuning.ai.difficulty[P.diffKey || G.diffKey];

  if (A.waves && !A.scouted && G.t >= G.tuning.ai.scoutAt) {
    A.scouted = true;
    const u = spawnNear(G, P, nest, 'blob');
    const tg = targetFor(G, P, nest);
    if (tg) aiOrderAttackMove(G, u, tg.x + 60, tg.y - 80);
    u.role = 'wave';
  }
  if (A.waves && !A.warned && G.t >= A.nextWave - 20) {
    A.warned = true;
    G.events.push({ type: 'waveSoon', n: A.wave + 1, in: Math.round(A.nextWave - G.t), p: P.i });
  }
  if (A.waves && G.t >= A.nextWave) {
    A.wave++;
    A.warned = false;
    A.nextWave = G.t + D.interval;
    const comp = waveComposition(G, P, A.wave);
    const spawners = G.list.filter((e) => !e.dead && e.type === 'spawner' && e.team === P.i);
    const srcs = spawners.length ? spawners : [nest];
    const mul = spawners.length ? 1 : 0.6;
    const tg = targetFor(G, P, nest);
    let i = 0, cx = 0, cy = 0, n = 0;
    for (const [type, cnt] of Object.entries(comp)) {
      for (let k = 0; k < Math.round(cnt * mul); k++) {
        const s = srcs[i++ % srcs.length];
        const u = spawnNear(G, P, s, type);
        u.role = 'wave';
        if (tg) aiOrderAttackMove(G, u, tg.x + (G.rand() - 0.5) * 80, tg.y + (G.rand() - 0.5) * 80);
        cx += u.x; cy += u.y; n++;
      }
    }
    G.events.push({ type: 'wave', n: A.wave, x: n ? cx / n : nest.x, y: n ? cy / n : nest.y, count: n, p: P.i });
  }

  const aggro = G.tuning.ai.aggroR;
  for (const u of G.list) {
    if (u.dead || u.team !== P.i || u.kind !== 'unit') continue;
    if (u.role === 'wave' && !u.order) {
      const tg = targetFor(G, P, u);
      if (tg) aiOrderAttackMove(G, u, tg.x, tg.y);
    }
    if (u.role === 'guard' && (!u.order || u.order.type === 'move')) {
      let threat = null, bd = aggro;
      for (const e of G.list) {
        if (e.dead || e.kind === 'res' || !foe(G, P.i, e.team)) continue;
        const dd = Math.sqrt(d2(e.x, e.y, u.home.x, u.home.y));
        const d = Math.min(edgeDist(G, nest, e) + nest.r, dd);
        if (d < bd) { bd = d; threat = e; }
      }
      if (threat) u.order = { type: 'attack', id: threat.id };
      else if (!u.order && d2(u.x, u.y, u.home.x, u.home.y) > 3600) u.order = { type: 'move', x: u.home.x, y: u.home.y };
    }
  }

  if (G.t >= A.refillAt) {
    A.refillAt = G.t + G.tuning.ai.guardRefill;
    const g = G.tuning.ai.guards;
    for (const [type, n] of Object.entries(g)) {
      const have = G.list.filter((e) => !e.dead && e.team === P.i && e.role === 'guard' && e.type === type).length;
      if (have < n) spawnGuard(G, P, nest, type);
    }
  }

  if (!A.raged && nest.hp < nest.maxHp * 0.5) {
    A.raged = true;
    for (let k = 0; k < 4; k++) { const u = spawnGuard(G, P, nest, k < 3 ? 'blob' : 'golem'); u.order = null; }
    G.events.push({ type: 'nestRage', x: nest.x, y: nest.y, p: P.i });
  }
  void dt;
}
