// 沙漏紀元：遊戲規則（純邏輯，不碰畫面；node 測試直接跑這支）
import { rng, dist, clamp } from './util.js';
import { generateMap, LAYOUT, T_SAND } from './map.js';
import { findPath, lineFree } from './path.js';
import { aiInit, aiStep } from './ai.js';

const RES_KEYS = ['food', 'wood', 'sand'];

export function createGame(tuning, opts = {}) {
  const map = generateMap(tuning);
  const N = map.N, T = tuning.map.tile;
  const G = {
    tuning, N, T, map, t: 0,
    blocked: new Uint8Array(N * N),     // 走不過去
    placeBlock: new Uint8Array(N * N),  // 不能蓋房子
    ents: new Map(), list: [], nextId: 1,
    proj: [],
    res: { food: tuning.start.food, wood: tuning.start.wood, sand: tuning.start.sand },
    age: 1, researched: new Set(),
    pop: 0, popCap: 0,
    vis: new Uint8Array(N * N), explored: new Uint8Array(N * N), visT: 0,
    events: [],
    rand: rng((opts.seed ?? tuning.map.seed) + 99),
    diffKey: opts.difficulty || 'normal',
    diff: tuning.ai.difficulty[opts.difficulty || 'normal'],
    over: null,
    heroId: 0, heroDeadAt: -1, skillReadyAt: 0,
    wonderEnd: -1,
    stats: { trained: 0, killed: 0, lost: 0, built: 0, gathered: { food: 0, wood: 0, sand: 0 } },
    pathBudget: 0,
    revealAll: !!opts.revealAll,
  };
  for (let i = 0; i < N * N; i++) if (map.terrain[i] !== T_SAND) { G.blocked[i] = 1; G.placeBlock[i] = 1; }
  for (const r of map.res) addRes(G, r.type, r.tx, r.ty);

  // 我方開局
  const pt = LAYOUT.playerTower;
  const tower = addBuilding(G, 'tower', 0, pt.tx, pt.ty, 1);
  for (let i = 0; i < tuning.start.workers; i++) {
    const a = -0.6 + i * 0.55;
    addUnit(G, 'worker', 0, tower.x + Math.cos(a) * 110, tower.y + Math.sin(a) * 100 - 10);
  }
  const hero = addUnit(G, 'hero', 0, tower.x + 120, tower.y - 70);
  G.heroId = hero.id;

  // 霉霉幫開局
  const en = LAYOUT.enemyNest;
  addBuilding(G, 'nest', 1, en.tx, en.ty, 1);
  for (const s of LAYOUT.spawners) addBuilding(G, 'spawner', 1, s.tx, s.ty, 1);
  for (const s of LAYOUT.sporeTowers) addBuilding(G, 'sporetower', 1, s.tx, s.ty, 1);
  aiInit(G);
  recount(G);
  updateVision(G, true);
  return G;
}

// ---------- 建立實體 ----------
export function addUnit(G, type, team, x, y) {
  const d = G.tuning.units[type];
  const hpMul = team === 1 ? G.diff.hp : 1;
  const u = {
    id: G.nextId++, kind: 'unit', type, team, x, y, vx: 0, vy: 0,
    hp: Math.round(d.hp * hpMul), maxHp: Math.round(d.hp * hpMul), r: d.r,
    order: null, path: [], pi: 0, pathKey: '', repathAt: 0, stuckT: 0, lastX: x, lastY: y, stuckN: 0,
    carry: { res: null, n: 0 }, gatherAcc: 0, cdT: 0, scanT: G.rand() * 0.4,
    face: 1, moving: false, animT: G.rand() * 10, hitT: -9, atkT: -9, born: G.t, dead: false,
    role: null, home: null,
  };
  G.ents.set(u.id, u); G.list.push(u);
  return u;
}

export function addBuilding(G, type, team, tx, ty, built = 0) {
  const d = G.tuning.buildings[type];
  const T = G.T;
  const hpMul = team === 1 ? G.diff.hp : 1;
  const maxHp = Math.round(d.hp * hpMul);
  const b = {
    id: G.nextId++, kind: 'building', type, team, tx, ty, w: d.w, h: d.h,
    x: (tx + d.w / 2) * T, y: (ty + d.h / 2) * T, r: Math.min(d.w, d.h) * T / 2,
    hp: built >= 1 ? maxHp : Math.max(1, Math.round(maxHp * 0.05)), maxHp, built, builders: 0,
    queue: [], rally: null, cdT: 0, farmer: 0, hitT: -9, born: G.t, doneAt: built >= 1 ? G.t - 10 : -1, dead: false,
  };
  for (let y = ty; y < ty + d.h; y++) for (let x = tx; x < tx + d.w; x++) {
    const i = y * G.N + x;
    G.placeBlock[i] = 1;
    if (!d.farm) G.blocked[i] = 1;
  }
  G.ents.set(b.id, b); G.list.push(b);
  return b;
}

function addRes(G, type, tx, ty) {
  const d = G.tuning.resources[type];
  const T = G.T;
  const e = {
    id: G.nextId++, kind: 'res', type, res: d.res, amount: d.amount, max: d.amount,
    tx, ty, x: (tx + 0.5) * T, y: (ty + 0.5) * T, r: 15, team: -1, hitT: -9, dead: false,
    v: G.rand(),
  };
  G.blocked[ty * G.N + tx] = 1; G.placeBlock[ty * G.N + tx] = 1;
  G.ents.set(e.id, e); G.list.push(e);
  return e;
}

// ---------- 數值（含研究加成） ----------
export function udef(G, u) { return G.tuning.units[u.type]; }
export function atkOf(G, u) {
  const d = udef(G, u);
  let a = d.atk;
  if (u.team === 0 && G.researched.has('spikes') && d.range === 0 && u.type !== 'worker') a += 2;
  return a;
}
export function armorOf(G, e) {
  if (e.kind !== 'unit') return e.team === 0 ? 1 : 1;
  const d = udef(G, e);
  return d.armor + (e.team === 0 && G.researched.has('shell') ? 1 : 0);
}
export function rangeOf(G, u) {
  const d = udef(G, u);
  return d.range + (u.type === 'frog' && G.researched.has('longshot') ? 45 : 0);
}
export function sightOf(G, e) {
  if (e.kind === 'unit') return udef(G, e).sight;
  if (e.kind === 'building') return G.tuning.buildings[e.type].sight * (e.built >= 1 ? 1 : 0.5);
  return 0;
}

// ---------- 小工具 ----------
export const alive = (e) => e && !e.dead;
export function get(G, id) { const e = G.ents.get(id); return e && !e.dead ? e : null; }
export function tileOf(G, x, y) { return [clamp(Math.floor(x / G.T), 0, G.N - 1), clamp(Math.floor(y / G.T), 0, G.N - 1)]; }
function emit(G, ev) { G.events.push(ev); }

export function edgeDist(G, u, e) {
  if (e.kind === 'building') {
    const T = G.T;
    const x0 = e.tx * T, y0 = e.ty * T, x1 = x0 + e.w * T, y1 = y0 + e.h * T;
    const dx = Math.max(x0 - u.x, 0, u.x - x1), dy = Math.max(y0 - u.y, 0, u.y - y1);
    return Math.hypot(dx, dy) - u.r;
  }
  return dist(u.x, u.y, e.x, e.y) - (e.r || 14) - (u.r || 0);
}

function goalTilesFor(G, e, from) {
  const N = G.N, s = new Set();
  if (e.kind === 'building') {
    if (G.tuning.buildings[e.type].farm) {
      for (let y = e.ty; y < e.ty + e.h; y++) for (let x = e.tx; x < e.tx + e.w; x++) s.add(y * N + x);
      return s;
    }
    for (let y = e.ty - 1; y <= e.ty + e.h; y++) for (let x = e.tx - 1; x <= e.tx + e.w; x++) {
      if (x < 0 || y < 0 || x >= N || y >= N) continue;
      if (x >= e.tx && x < e.tx + e.w && y >= e.ty && y < e.ty + e.h) continue;
      if (!G.blocked[y * N + x]) s.add(y * N + x);
    }
  } else if (e.kind === 'res') {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = e.tx + dx, y = e.ty + dy;
      if ((dx || dy) && x >= 0 && y >= 0 && x < N && y < N && !G.blocked[y * N + x]) s.add(y * N + x);
    }
  } else {
    const [tx, ty] = tileOf(G, e.x, e.y);
    s.add(ty * N + tx);
  }
  if (!s.size && from) { const [tx, ty] = tileOf(G, from.x, from.y); s.add(ty * N + tx); }
  return s;
}

export function nearestFreeTile(G, tx, ty, maxR = 8) {
  const N = G.N;
  if (tx >= 0 && ty >= 0 && tx < N && ty < N && !G.blocked[ty * N + tx]) return [tx, ty];
  for (let r = 1; r <= maxR; r++) {
    let best = null, bd = 1e9;
    for (let y = ty - r; y <= ty + r; y++) for (let x = tx - r; x <= tx + r; x++) {
      if (Math.max(Math.abs(x - tx), Math.abs(y - ty)) !== r) continue;
      if (x < 0 || y < 0 || x >= N || y >= N || G.blocked[y * N + x]) continue;
      const d = Math.hypot(x - tx, y - ty);
      if (d < bd) { bd = d; best = [x, y]; }
    }
    if (best) return best;
  }
  return [tx, ty];
}

// ---------- 移動 ----------
function setPath(G, u, goals, hx, hy, key) {
  if (G.pathBudget <= 0) { u.repathAt = G.t + 0.05; return false; }
  G.pathBudget--;
  const [sx, sy] = tileOf(G, u.x, u.y);
  u.path = findPath(G.blocked, G.N, sx, sy, goals, hx, hy);
  u.pi = 0; u.pathKey = key; u.repathAt = G.t + 2.5; u.stuckT = 0;
  return true;
}

// 走向一個點；回傳是否到了
function goPoint(G, u, x, y, stop, dt) {
  const d = dist(u.x, u.y, x, y);
  if (d <= stop) { brake(G, u, dt); return true; }
  const T = G.T;
  if (d < T * 7 && lineFree(G.blocked, G.N, T, u.x, u.y, x, y, u.r * 0.7)) {
    u.path = []; u.pathKey = '';
    steer(G, u, x, y, dt, d, stop);
    return false;
  }
  const key = 'p' + Math.round(x) + ',' + Math.round(y);
  if (u.pathKey !== key || G.t > u.repathAt) {
    const [tx, ty] = nearestFreeTile(G, ...tileOf(G, x, y));
    if (!setPath(G, u, new Set([ty * G.N + tx]), tx, ty, key) && u.pathKey !== key) { brake(G, u, dt); return false; }
  }
  follow(G, u, x, y, stop, dt);
  return false;
}

// 走到某個實體旁邊；回傳是否碰得到（含射程）
function approach(G, u, e, range, dt) {
  const ed = edgeDist(G, u, e);
  const isFarm = e.kind === 'building' && G.tuning.buildings[e.type].farm;
  if (isFarm) {
    const fx = e.x + (u.id % 3 - 1) * 10, fy = e.y + 6;
    return goPoint(G, u, fx, fy, 8, dt);
  }
  if (ed <= range + 6) { brake(G, u, dt); return true; }
  const T = G.T;
  const d = dist(u.x, u.y, e.x, e.y);
  const [ax, ay] = aimPoint(G, u, e);
  if (d < T * 7 && lineFree(G.blocked, G.N, T, u.x, u.y, ax, ay, 2)) {
    u.path = []; u.pathKey = '';
    steer(G, u, e.x, e.y, dt, ed - range + 30, 0);
    return false;
  }
  const key = 'e' + e.id + (e.kind === 'unit' ? ':' + Math.floor(e.x / T) + ',' + Math.floor(e.y / T) : '');
  const moved = u.pathKey !== key;
  if ((moved && (e.kind !== 'unit' || G.t > u.repathAt - 2.0)) || G.t > u.repathAt || !u.path.length) {
    const [hx, hy] = tileOf(G, e.x, e.y);
    setPath(G, u, goalTilesFor(G, e, u), hx, hy, key);
  }
  follow(G, u, e.x, e.y, 0, dt, true);
  return false;
}

// 目標身上離 u 最近、再往 u 拉一點的點（看不看得到用）
function aimPoint(G, u, e) {
  if (e.kind === 'building') {
    const T = G.T, x0 = e.tx * T, y0 = e.ty * T;
    const cx = clamp(u.x, x0, x0 + e.w * T), cy = clamp(u.y, y0, y0 + e.h * T);
    const dx = u.x - cx, dy = u.y - cy, d = Math.hypot(dx, dy) || 1;
    return [cx + dx / d * 3, cy + dy / d * 3];
  }
  const dx = u.x - e.x, dy = u.y - e.y, d = Math.hypot(dx, dy) || 1;
  const rr = e.kind === 'res' ? G.T * 0.55 : 0;
  return [e.x + dx / d * rr, e.y + dy / d * rr];
}

function follow(G, u, fx, fy, stop, dt, toEntity = false) {
  const T = G.T;
  if (!u.path.length || u.pi >= u.path.length) {
    steer(G, u, fx, fy, dt, toEntity ? 60 : dist(u.x, u.y, fx, fy), stop);
    return;
  }
  // 拉直：下一個點看得到就跳過
  while (u.pi + 1 < u.path.length) {
    const n = u.path[u.pi + 1];
    if (lineFree(G.blocked, G.N, T, u.x, u.y, (n % G.N + 0.5) * T, (((n / G.N) | 0) + 0.5) * T, u.r * 0.7)) u.pi++;
    else break;
  }
  const last = u.pi === u.path.length - 1;
  const w = u.path[u.pi];
  let wx = (w % G.N + 0.5) * T, wy = (((w / G.N) | 0) + 0.5) * T;
  if (last && !toEntity) { wx = fx; wy = fy; }
  const d = dist(u.x, u.y, wx, wy);
  if (d < (last ? Math.max(stop, 4) : T * 0.45)) { u.pi++; if (u.pi >= u.path.length && toEntity) { steer(G, u, fx, fy, dt, 60, 0); return; } }
  steer(G, u, wx, wy, dt, last ? d : 999, last ? stop : 0);
}

function steer(G, u, x, y, dt, remain, stop) {
  const sp = udef(G, u).speed * (u.slowUntil > G.t ? 0.6 : 1);
  const dx = x - u.x, dy = y - u.y, d = Math.hypot(dx, dy) || 1;
  // 快到時慢下來（不是線性停住）
  const k = clamp((remain - stop) / 40, 0.25, 1);
  const tvx = dx / d * sp * k, tvy = dy / d * sp * k;
  const a = Math.min(1, G.tuning.feel.accel * dt);
  u.vx += (tvx - u.vx) * a; u.vy += (tvy - u.vy) * a;
  integrate(G, u, dt);
}

function brake(G, u, dt) {
  const a = Math.min(1, G.tuning.feel.accel * 1.4 * dt);
  u.vx -= u.vx * a; u.vy -= u.vy * a;
  if (Math.abs(u.vx) + Math.abs(u.vy) < 2) { u.vx = 0; u.vy = 0; }
  integrate(G, u, dt);
}

function solidAt(G, x, y) {
  const tx = Math.floor(x / G.T), ty = Math.floor(y / G.T);
  if (tx < 0 || ty < 0 || tx >= G.N || ty >= G.N) return true;
  return G.blocked[ty * G.N + tx] === 1;
}

function integrate(G, u, dt) {
  const rr = u.r * 0.6;
  let nx = u.x + u.vx * dt, ny = u.y + u.vy * dt;
  if (solidAt(G, nx + Math.sign(u.vx) * rr, u.y)) { nx = u.x; u.vx *= 0.3; }
  if (solidAt(G, nx, ny + Math.sign(u.vy) * rr)) { ny = u.y; u.vy *= 0.3; }
  u.x = nx; u.y = ny;
  const sp = Math.hypot(u.vx, u.vy);
  u.moving = sp > 8;
  if (Math.abs(u.vx) > 6) u.face = u.vx > 0 ? 1 : -1;
}

// ---------- 指令（介面呼叫） ----------
function ownUnits(G, ids) { return ids.map((id) => get(G, id)).filter((u) => u && u.kind === 'unit' && u.team === 0); }

export function formation(n, x, y, spacing = 30) {
  const pts = [];
  const cols = Math.ceil(Math.sqrt(n));
  for (let i = 0; i < n; i++) {
    const c = i % cols, r = Math.floor(i / cols);
    pts.push([x + (c - (cols - 1) / 2) * spacing + (r % 2) * 6, y + (r - (Math.ceil(n / cols) - 1) / 2) * spacing]);
  }
  return pts;
}

export function cmdMove(G, ids, x, y, attackMove = false) {
  const us = ownUnits(G, ids);
  if (!us.length) return;
  const pts = formation(us.length, x, y);
  // 依距離配對，避免交叉
  const cx = us.reduce((s, u) => s + u.x, 0) / us.length, cy = us.reduce((s, u) => s + u.y, 0) / us.length;
  const ang = Math.atan2(y - cy, x - cx);
  const proj = (px, py) => (px - x) * Math.cos(ang) + (py - y) * Math.sin(ang);
  const perp = (px, py) => -(px - x) * Math.sin(ang) + (py - y) * Math.cos(ang);
  const su = [...us].sort((a, b) => perp(a.x - cx + x, a.y - cy + y) - perp(b.x - cx + x, b.y - cy + y));
  const sp = [...pts].sort((a, b) => perp(a[0], a[1]) - perp(b[0], b[1]));
  su.forEach((u, i) => {
    const [px, py] = sp[i];
    u.order = { type: attackMove ? 'amove' : 'move', x: px, y: py };
    u.path = []; u.pathKey = '';
  });
  void proj;
  emit(G, { type: attackMove ? 'cmdAttack' : 'cmdMove', x, y });
}

export function cmdStop(G, ids) {
  for (const u of ownUnits(G, ids)) { u.order = null; u.path = []; }
}

export function cmdSmart(G, ids, x, y, targetId) {
  const us = ownUnits(G, ids);
  if (!us.length) return;
  const t = targetId ? get(G, targetId) : null;
  if (!t) return cmdMove(G, ids, x, y, false);
  const rest = [];
  for (const u of us) {
    if (t.team === 1) { u.order = { type: 'attack', id: t.id, forced: true }; continue; }
    if (u.type === 'worker') {
      if (t.kind === 'res') { u.order = { type: 'gather', id: t.id }; continue; }
      if (t.kind === 'building' && t.team === 0) {
        if (t.built < 1) { u.order = { type: 'build', id: t.id }; continue; }
        const bd = G.tuning.buildings[t.type];
        if (bd.farm) { u.order = { type: 'gather', id: t.id }; continue; }
        if (bd.drop && u.carry.n > 0) { u.order = { type: 'return', back: 0, drop: t.id }; continue; }
      }
    }
    rest.push(u.id);
  }
  if (t.team === 1) emit(G, { type: 'cmdAttack', x: t.x, y: t.y, id: t.id });
  else if (rest.length < us.length) emit(G, { type: 'cmdWork', x: t.x, y: t.y, id: t.id });
  if (rest.length) cmdMove(G, rest, x, y, false);
}

export function canAfford(G, cost) { return !cost || RES_KEYS.every((k) => (G.res[k] || 0) >= (cost[k] || 0)); }
function pay(G, cost) { if (cost) for (const k of RES_KEYS) G.res[k] -= cost[k] || 0; }
function refund(G, cost) { if (cost) for (const k of RES_KEYS) G.res[k] += cost[k] || 0; }

export function canPlace(G, type, tx, ty) {
  const d = G.tuning.buildings[type];
  const N = G.N;
  if (tx < 0 || ty < 0 || tx + d.w > N || ty + d.h > N) return false;
  for (let y = ty; y < ty + d.h; y++) for (let x = tx; x < tx + d.w; x++) {
    const i = y * N + x;
    if (G.placeBlock[i] || !G.explored[i]) return false;
  }
  // 不能蓋在敵人身上
  for (const e of G.list) {
    if (e.dead || e.kind !== 'unit' || e.team !== 1) continue;
    if (e.x > tx * G.T - 10 && e.x < (tx + d.w) * G.T + 10 && e.y > ty * G.T - 10 && e.y < (ty + d.h) * G.T + 10) return false;
  }
  return true;
}

export function whyCant(G, kind, id) {
  const d = kind === 'unit' ? G.tuning.units[id] : kind === 'building' ? G.tuning.buildings[id] : G.tuning.research[id];
  if (kind === 'research' && (id === 'age2' || id === 'age3')) {
    const ad = G.tuning.ages[id === 'age2' ? 1 : 2];
    if (G.age < ad.id - 1) return '需要先到' + G.tuning.ages[ad.id - 2].name;
    if (G.age >= ad.id) return '已經是' + ad.name;
    if (!canAfford(G, ad.cost)) return '資源不夠';
    return '';
  }
  if (d.age && G.age < d.age) return '需要' + G.tuning.ages[d.age - 1].name;
  if (kind === 'research' && G.researched.has(id)) return '已經研究過';
  if (!canAfford(G, d.cost)) return '資源不夠';
  return '';
}

export function cmdBuild(G, type, tx, ty, ids) {
  const d = G.tuning.buildings[type];
  if (whyCant(G, 'building', type)) return null;
  if (!canPlace(G, type, tx, ty)) return null;
  pay(G, d.cost);
  const b = addBuilding(G, type, 0, tx, ty, 0);
  // 擋在地基上的自己人往外推
  for (const u of G.list) {
    if (u.dead || u.kind !== 'unit') continue;
    if (d.farm) continue;
    const ix = u.x > tx * G.T - 4 && u.x < (tx + d.w) * G.T + 4, iy = u.y > ty * G.T - 4 && u.y < (ty + d.h) * G.T + 4;
    if (ix && iy) {
      const [fx, fy] = nearestFreeTile(G, ...tileOf(G, u.x, u.y));
      u.x = (fx + 0.5) * G.T; u.y = (fy + 0.5) * G.T;
    }
  }
  for (const u of ownUnits(G, ids)) if (u.type === 'worker') { u.order = { type: 'build', id: b.id }; u.path = []; u.pathKey = ''; }
  emit(G, { type: 'placed', id: b.id, x: b.x, y: b.y });
  return b;
}

export function cmdTrain(G, bid, type) {
  const b = get(G, bid);
  if (!b || b.team !== 0 || b.built < 1) return false;
  const bd = G.tuning.buildings[b.type];
  if (!bd.trains || !bd.trains.includes(type)) return false;
  if (b.queue.length >= 5) return false;
  if (whyCant(G, 'unit', type)) return false;
  const d = G.tuning.units[type];
  pay(G, d.cost);
  b.queue.push({ kind: 'unit', id: type, t: 0, total: d.time, cost: d.cost });
  return true;
}

export function cmdResearch(G, bid, rid) {
  const b = get(G, bid);
  if (!b || b.team !== 0 || b.built < 1) return false;
  const r = G.tuning.research[rid];
  if (!r || r.at !== b.type) return false;
  if (whyCant(G, 'research', rid)) return false;
  if (G.list.some((e) => !e.dead && e.queue && e.queue.some((q) => q.id === rid))) return false;
  let cost = r.cost, time = r.time;
  if (rid === 'age2' || rid === 'age3') { const ad = G.tuning.ages[rid === 'age2' ? 1 : 2]; cost = ad.cost; time = ad.time; }
  if (b.queue.length >= 5) return false;
  pay(G, cost);
  b.queue.push({ kind: 'research', id: rid, t: 0, total: time, cost });
  return true;
}

export function cmdCancel(G, bid, i) {
  const b = get(G, bid);
  if (!b || !b.queue[i]) return;
  refund(G, b.queue[i].cost);
  b.queue.splice(i, 1);
}

export function cmdRally(G, bid, x, y, targetId = 0) {
  const b = get(G, bid);
  if (!b || b.team !== 0) return;
  b.rally = { x, y, id: targetId || 0 };
  emit(G, { type: 'cmdRally', x, y });
}

export function cmdSkill(G) {
  const h = get(G, G.heroId);
  if (!h || G.t < G.skillReadyAt) return false;
  const sk = G.tuning.units.hero.skill;
  const big = G.age >= 3 ? 1.3 : 1;
  const R = sk.r * big;
  G.skillReadyAt = G.t + sk.cd;
  for (const e of G.list) {
    if (e.dead || e.team !== 1) continue;
    const d = edgeDist(G, h, e) + h.r;
    if (d > R) continue;
    damage(G, h, e, sk.dmg * big, true);
    if (e.kind === 'unit') {
      const a = Math.atan2(e.y - h.y, e.x - h.x);
      e.vx += Math.cos(a) * sk.push * 6; e.vy += Math.sin(a) * sk.push * 6;
      e.slowUntil = G.t + 2;
    }
  }
  emit(G, { type: 'skill', x: h.x, y: h.y, r: R });
  return true;
}

// ---------- 傷害 ----------
function damage(G, src, tgt, amount, pure = false) {
  if (tgt.dead) return;
  let dmg = amount;
  const sd = src && src.kind === 'unit' ? udef(G, src) : null;
  if (sd && sd.bonus && sd.bonus[tgt.type]) dmg *= sd.bonus[tgt.type];
  if (sd && sd.bonusBuilding && tgt.kind === 'building') dmg *= sd.bonusBuilding;
  if (!pure) dmg = Math.max(1, dmg - armorOf(G, tgt));
  tgt.hp -= dmg; tgt.hitT = G.t;
  emit(G, { type: 'hit', x: tgt.x, y: tgt.y, team: tgt.team, id: tgt.id, kind: tgt.kind, dmg: Math.round(dmg) });
  // 被打的人會還手
  if (tgt.kind === 'unit' && src && !src.dead && src.team !== tgt.team) {
    const o = tgt.order;
    const busy = o && (o.type === 'attack' || (o.type === 'move' && tgt.team === 0));
    if (!busy && (tgt.type !== 'worker' || !o)) tgt.order = { type: 'attack', id: src.id, back: o };
  }
  if (tgt.team === 0 && G.t - (G.lastAlarm || -99) > 12) {
    G.lastAlarm = G.t;
    emit(G, { type: 'underAttack', x: tgt.x, y: tgt.y });
  }
  if (tgt.hp <= 0) kill(G, tgt, src);
}

function kill(G, e, src) {
  e.dead = true; e.hp = 0;
  emit(G, { type: 'die', id: e.id, x: e.x, y: e.y, team: e.team, kind: e.kind, etype: e.type, face: e.face });
  if (e.kind === 'building') {
    const d = G.tuning.buildings[e.type];
    for (let y = e.ty; y < e.ty + e.h; y++) for (let x = e.tx; x < e.tx + e.w; x++) { G.blocked[y * G.N + x] = 0; G.placeBlock[y * G.N + x] = 0; }
    for (const q of e.queue) if (e.team === 0 && q.cost) refund(G, q.cost);
    e.queue = [];
    if (e.type === 'tower' && e.team === 0) end(G, false, 'tower');
    if (e.type === 'nest') end(G, true, 'nest');
    if (e.type === 'hourglass') G.wonderEnd = -1;
    void d;
  }
  if (e.kind === 'unit') {
    if (e.team === 1 && src && src.team === 0) G.stats.killed++;
    if (e.team === 0) G.stats.lost++;
    if (e.id === G.heroId) { G.heroDeadAt = G.t; emit(G, { type: 'heroDown' }); }
  }
  recount(G);
}

function end(G, win, reason) {
  if (G.over) return;
  G.over = { win, reason, t: G.t };
  emit(G, { type: 'over', win, reason });
}

function recount(G) {
  let pop = 0, cap = 0;
  for (const e of G.list) {
    if (e.dead || e.team !== 0) continue;
    if (e.kind === 'unit') pop += udef(G, e).pop;
    else if (e.kind === 'building' && e.built >= 1) cap += G.tuning.buildings[e.type].pop || 0;
  }
  G.pop = pop; G.popCap = Math.min(G.tuning.popMax, cap);
}

// ---------- 視野 ----------
export function updateVision(G, force = false) {
  if (!force && G.t < G.visT) return;
  G.visT = G.t + 0.2;
  const N = G.N, T = G.T;
  G.vis.fill(0);
  if (G.revealAll) { G.vis.fill(1); G.explored.fill(1); return; }
  for (const e of G.list) {
    if (e.dead || e.team !== 0) continue;
    const s = sightOf(G, e) / T;
    if (!s) continue;
    const cx = e.x / T, cy = e.y / T;
    const r2 = s * s;
    for (let y = Math.max(0, Math.floor(cy - s)); y <= Math.min(N - 1, Math.ceil(cy + s)); y++) {
      for (let x = Math.max(0, Math.floor(cx - s)); x <= Math.min(N - 1, Math.ceil(cx + s)); x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
        if (dx * dx + dy * dy <= r2) { G.vis[y * N + x] = 1; G.explored[y * N + x] = 1; }
      }
    }
  }
}
export function visibleToPlayer(G, e) {
  if (e.team === 0) return true;
  if (e.kind === 'building' || e.kind === 'res') {
    for (let y = e.ty; y < e.ty + (e.h || 1); y++) for (let x = e.tx; x < e.tx + (e.w || 1); x++) if (G.vis[y * G.N + x]) return true;
    return false;
  }
  const [tx, ty] = tileOf(G, e.x, e.y);
  return G.vis[ty * G.N + tx] === 1;
}
export function exploredForPlayer(G, e) {
  if (e.team === 0) return true;
  if (e.kind === 'unit') return visibleToPlayer(G, e);
  for (let y = e.ty; y < e.ty + (e.h || 1); y++) for (let x = e.tx; x < e.tx + (e.w || 1); x++) if (G.explored[y * G.N + x]) return true;
  return false;
}

// ---------- 找目標 ----------
export function nearestEnemy(G, u, radius, filter) {
  let best = null, bd = radius;
  for (const e of G.list) {
    if (e.dead || e.team === u.team || e.team < 0) continue;
    if (filter && !filter(e)) continue;
    if (u.team === 0 && !visibleToPlayer(G, e)) continue;
    let d = edgeDist(G, u, e);
    if (e.kind === 'building') d += 60;      // 先打會動的
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}

function nearestRes(G, x, y, resKey, maxD, exclude) {
  let best = null, bd = maxD;
  for (const e of G.list) {
    if (e.dead || e.kind !== 'res' || e.res !== resKey || e.id === exclude) continue;
    if (!G.explored[e.ty * G.N + e.tx]) continue;
    const d = dist(x, y, e.x, e.y);
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}

function nearestDrop(G, u, resKey) {
  let best = null, bd = Infinity;
  for (const e of G.list) {
    if (e.dead || e.kind !== 'building' || e.team !== u.team || e.built < 1) continue;
    const d0 = G.tuning.buildings[e.type].drop;
    if (!d0 || !d0.includes(resKey)) continue;
    const d = edgeDist(G, u, e);
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}

// ---------- 每格更新 ----------
export function step(G, dt) {
  if (G.over && G.t > G.over.t + 0.1) { G.t += dt; return; }
  G.t += dt;
  G.pathBudget = 14;
  for (const e of G.list) {
    if (e.dead) continue;
    if (e.kind === 'unit') stepUnit(G, e, dt);
    else if (e.kind === 'building') stepBuilding(G, e, dt);
  }
  separate(G, dt);
  stepProj(G, dt);
  aiStep(G, dt);
  heroRespawn(G);
  if (G.wonderEnd > 0 && G.t >= G.wonderEnd) end(G, true, 'wonder');
  updateVision(G);
  // 清屍體（保留 id 對照給畫面用一小段時間）
  if (G.list.length > 40 && (G.t * 4 | 0) % 8 === 0) {
    const keep = [];
    for (const e of G.list) { if (e.dead) G.ents.delete(e.id); else keep.push(e); }
    G.list = keep;
  }
}

function heroRespawn(G) {
  if (G.heroDeadAt < 0) return;
  if (G.t - G.heroDeadAt < G.tuning.units.hero.respawn) return;
  const tw = G.list.find((e) => !e.dead && e.type === 'tower' && e.team === 0);
  if (!tw) return;
  const [fx, fy] = nearestFreeTile(G, tw.tx + 4, tw.ty + 2);
  const h = addUnit(G, 'hero', 0, (fx + 0.5) * G.T, (fy + 0.5) * G.T);
  G.heroId = h.id; G.heroDeadAt = -1;
  emit(G, { type: 'heroBack', id: h.id, x: h.x, y: h.y });
  recount(G);
}

function inAura(G, u) {
  const h = get(G, G.heroId);
  if (!h || u.team !== 0) return false;
  return dist(h.x, h.y, u.x, u.y) < G.tuning.units.hero.auraR;
}

function stepUnit(G, u, dt) {
  u.animT += dt;
  u.cdT -= dt;
  const d = udef(G, u);
  // 英雄光環：回血
  if (u.team === 0 && u.hp < u.maxHp && u.id !== G.heroId && inAura(G, u)) u.hp = Math.min(u.maxHp, u.hp + G.tuning.units.hero.auraRegen * dt);
  if (u.id === G.heroId && u.hp < u.maxHp && G.t - u.hitT > 6) u.hp = Math.min(u.maxHp, u.hp + 1.5 * dt);

  let o = u.order;
  // 自動找架打：沒事做、或攻擊移動中
  u.scanT -= dt;
  if (u.scanT <= 0) {
    u.scanT = 0.35;
    const canFight = d.atk > 0 && u.type !== 'worker';
    if (canFight && (!o || o.type === 'amove' || (o.type === 'attack' && !o.forced && !get(G, o.id)))) {
      const tgt = nearestEnemy(G, u, d.sight * (o && o.type === 'amove' ? 0.8 : 0.7));
      if (tgt) { u.order = { type: 'attack', id: tgt.id, back: o && o.type === 'amove' ? o : null }; o = u.order; }
    }
  }
  if (!o) { brake(G, u, dt); stuckCheck(G, u, dt, false); return; }

  switch (o.type) {
    case 'move': {
      if (goPoint(G, u, o.x, o.y, 6, dt)) u.order = null;
      break;
    }
    case 'amove': {
      if (goPoint(G, u, o.x, o.y, 10, dt)) u.order = null;
      break;
    }
    case 'attack': {
      const t = get(G, o.id);
      if (!t || (u.team === 0 && t.team === 1 && t.kind === 'unit' && !visibleToPlayer(G, t))) { u.order = o.back || null; break; }
      // 追太遠就放棄（不是玩家下令的）
      if (!o.forced && u.role === 'guard' && u.home && dist(u.x, u.y, u.home.x, u.home.y) > 650) { u.order = { type: 'move', x: u.home.x, y: u.home.y }; break; }
      const rng = rangeOf(G, u);
      if (approach(G, u, t, rng, dt)) {
        if (t.x !== u.x) u.face = t.x > u.x ? 1 : -1;
        if (u.cdT <= 0) {
          u.cdT = d.cd; u.atkT = G.t;
          const a = atkOf(G, u);
          if (d.projectile) {
            G.proj.push({ x: u.x + u.face * 8, y: u.y - 14, sx: u.x, sy: u.y - 14, tid: t.id, src: u.id, team: u.team, dmg: a, type: d.projectile, speed: 360, t0: G.t, tx: t.x, ty: t.y });
            emit(G, { type: 'shoot', x: u.x, y: u.y, ptype: d.projectile, team: u.team });
          } else {
            damage(G, u, t, a);
            emit(G, { type: 'melee', x: t.x, y: t.y, team: u.team, utype: u.type });
          }
        }
      }
      break;
    }
    case 'gather': {
      if (u.type !== 'worker') { u.order = null; break; }
      const t = get(G, o.id);
      const farm = t && t.kind === 'building';
      if (!t || (farm && t.built < 1)) { // 資源沒了：找附近同類
        const nr = o.res ? nearestRes(G, u.x, u.y, o.res, G.T * 9) : null;
        if (nr) o.id = nr.id; else u.order = u.carry.n > 0 ? { type: 'return', back: 0 } : null;
        break;
      }
      const resKey = farm ? 'food' : t.res;
      o.res = resKey;
      if (farm) {
        if (t.farmer && t.farmer !== u.id && get(G, t.farmer) && get(G, t.farmer).order && get(G, t.farmer).order.id === t.id) {
          const other = G.list.find((f) => !f.dead && f.kind === 'building' && f.team === 0 && f.built >= 1 && G.tuning.buildings[f.type].farm && (!f.farmer || !get(G, f.farmer) || get(G, f.farmer).order?.id !== f.id));
          if (other) o.id = other.id; else u.order = null;
          break;
        }
        t.farmer = u.id;
      }
      if (u.carry.res && u.carry.res !== resKey && u.carry.n > 0) { u.order = { type: 'return', back: t.id, res: resKey }; break; }
      if (u.carry.n >= G.tuning.gather.carry) { u.order = { type: 'return', back: t.id, res: resKey }; break; }
      if (approach(G, u, t, 0, dt)) {
        if (t.x !== u.x && !farm) u.face = t.x > u.x ? 1 : -1;
        const rate = (farm ? G.tuning.gather.farm : G.tuning.gather[resKey]) * (inAura(G, u) ? G.tuning.units.hero.auraGather : 1);
        u.gatherAcc += rate * dt;
        u.working = G.t;
        while (u.gatherAcc >= 1) {
          u.gatherAcc -= 1;
          u.carry.res = resKey; u.carry.n++;
          if (!farm) {
            t.amount--; t.hitT = G.t;
            if (t.amount <= 0) {
              t.dead = true; G.blocked[t.ty * G.N + t.tx] = 0; G.placeBlock[t.ty * G.N + t.tx] = 0;
              emit(G, { type: 'depleted', x: t.x, y: t.y, rtype: t.type });
              break;
            }
          }
        }
        if (u.carry.n >= G.tuning.gather.carry) u.order = { type: 'return', back: t.dead ? 0 : t.id, res: resKey };
      }
      break;
    }
    case 'return': {
      const resKey = u.carry.res;
      if (!resKey || u.carry.n <= 0) { u.order = o.back ? { type: 'gather', id: o.back, res: o.res } : null; break; }
      const drop = (o.drop && get(G, o.drop)) || nearestDrop(G, u, resKey);
      if (!drop) { u.order = null; break; }
      o.drop = drop.id;
      if (approach(G, u, drop, 0, dt)) {
        G.res[resKey] += u.carry.n;
        G.stats.gathered[resKey] += u.carry.n;
        emit(G, { type: 'deposit', x: u.x, y: u.y - 20, res: resKey, n: u.carry.n });
        u.carry.n = 0; u.carry.res = null;
        const back = get(G, o.back);
        if (back) u.order = { type: 'gather', id: back.id, res: o.res };
        else {
          const nr = o.res ? nearestRes(G, u.x, u.y, o.res, G.T * 12) : null;
          u.order = nr ? { type: 'gather', id: nr.id, res: o.res } : null;
        }
      }
      break;
    }
    case 'build': {
      const b = get(G, o.id);
      if (!b || b.built >= 1) { u.order = null; break; }
      if (approach(G, u, b, 0, dt)) {
        b.builders++; u.working = G.t;
        if (b.x !== u.x) u.face = b.x > u.x ? 1 : -1;
      }
      break;
    }
  }
  stuckCheck(G, u, dt, true);
}

function stuckCheck(G, u, dt, active) {
  u.stuckT += dt;
  if (u.stuckT < 1) return;
  const moved = dist(u.x, u.y, u.lastX, u.lastY);
  u.lastX = u.x; u.lastY = u.y; u.stuckT = 0;
  if (!active || !u.order) { u.stuckN = 0; return; }
  if (moved < 3 && (Math.abs(u.vx) + Math.abs(u.vy) > 4 || u.path.length)) {
    u.stuckN++;
    u.repathAt = 0;
    if (u.stuckN >= 3 && (u.order.type === 'move' || u.order.type === 'amove')) { u.order = null; u.stuckN = 0; }
  } else u.stuckN = 0;
}

function stepBuilding(G, b, dt) {
  const bd = G.tuning.buildings[b.type];
  if (b.built < 1) {
    if (b.builders > 0) {
      const rate = Math.pow(b.builders, 0.75) / bd.time;
      const add = Math.min(rate * dt, 1 - b.built);
      b.built += add;
      b.hp = Math.min(b.maxHp, b.hp + add * b.maxHp * 0.95);
      if (b.built >= 0.9999) {
        b.built = 1; b.doneAt = G.t;
        G.stats.built++;
        emit(G, { type: 'built', id: b.id, x: b.x, y: b.y, btype: b.type });
        recount(G);
        onBuilt(G, b);
      }
    }
    b.builders = 0;
    return;
  }
  b.builders = 0;
  // 生產佇列
  const q = b.queue[0];
  if (q) {
    if (q.kind === 'unit') {
      const ud = G.tuning.units[q.id];
      if (G.pop + ud.pop > G.popCap) {
        if (!q.blocked) { q.blocked = true; emit(G, { type: 'popBlocked' }); }
      } else {
        q.blocked = false;
        q.t += dt;
        if (q.t >= q.total) { b.queue.shift(); spawnFrom(G, b, q.id); }
      }
    } else {
      q.t += dt;
      if (q.t >= q.total) { b.queue.shift(); finishResearch(G, q.id); }
    }
  }
  // 塔會攻擊
  if (bd.atk) {
    b.cdT -= dt;
    if (b.cdT <= 0) {
      const fake = { x: b.x, y: b.y, r: b.r, team: b.team, kind: 'building' };
      let best = null, bdist = bd.range;
      for (const e of G.list) {
        if (e.dead || e.kind !== 'unit' || e.team === b.team) continue;
        if (b.team === 0 && !visibleToPlayer(G, e)) continue;
        const d = dist(e.x, e.y, b.x, b.y) - e.r;
        if (d < bdist) { bdist = d; best = e; }
      }
      void fake;
      if (best) {
        b.cdT = bd.cd;
        const range = bd.range + (b.team === 0 && G.age >= 3 ? 30 : 0);
        if (bdist <= range) {
          G.proj.push({ x: b.x, y: b.y - b.h * G.T * 0.55, sx: b.x, sy: b.y - b.h * G.T * 0.55, tid: best.id, src: b.id, team: b.team, dmg: bd.atk, type: bd.projectile || 'sandball', speed: 400, t0: G.t, tx: best.x, ty: best.y });
          emit(G, { type: 'shoot', x: b.x, y: b.y, ptype: bd.projectile || 'sandball', team: b.team });
        }
      } else b.cdT = 0.3;
    }
  }
}

function onBuilt(G, b) {
  const bd = G.tuning.buildings[b.type];
  if (bd.wonder) { G.wonderEnd = G.t + bd.wonder; emit(G, { type: 'wonder', x: b.x, y: b.y }); }
  // 蓋好的工人：果園就直接去種、倉庫就去採附近資源，其他找下一個工地
  for (const u of G.list) {
    if (u.dead || u.kind !== 'unit' || !u.order || u.order.type !== 'build' || u.order.id !== b.id) continue;
    if (bd.farm && !b.farmer) { u.order = { type: 'gather', id: b.id }; b.farmer = u.id; continue; }
    const next = G.list.find((e) => !e.dead && e.kind === 'building' && e.team === 0 && e.built < 1 && dist(e.x, e.y, u.x, u.y) < G.T * 8);
    if (next) { u.order = { type: 'build', id: next.id }; continue; }
    if (b.type === 'storage') {
      let best = null, bdd = G.T * 8;
      for (const e of G.list) if (!e.dead && e.kind === 'res' && G.explored[e.ty * G.N + e.tx]) { const d = dist(e.x, e.y, b.x, b.y); if (d < bdd) { bdd = d; best = e; } }
      if (best) { u.order = { type: 'gather', id: best.id, res: best.res }; continue; }
    }
    u.order = null;
  }
}

function spawnFrom(G, b, type) {
  const T = G.T;
  // 往集結點那一側出生
  const tgt = b.rally || { x: b.x + T * 3, y: b.y + T };
  const a = Math.atan2(tgt.y - b.y, tgt.x - b.x);
  const ox = Math.round(b.tx + b.w / 2 + Math.cos(a) * (b.w / 2 + 0.8) - 0.5);
  const oy = Math.round(b.ty + b.h / 2 + Math.sin(a) * (b.h / 2 + 0.8) - 0.5);
  const [fx, fy] = nearestFreeTile(G, ox, oy);
  const u = addUnit(G, type, 0, (fx + 0.5) * T, (fy + 0.5) * T);
  u.born = G.t;
  G.stats.trained++;
  recount(G);
  emit(G, { type: 'trained', id: u.id, utype: type, x: u.x, y: u.y });
  if (b.rally) {
    const rt = b.rally.id ? get(G, b.rally.id) : null;
    if (rt && type === 'worker' && (rt.kind === 'res' || (rt.kind === 'building' && G.tuning.buildings[rt.type].farm))) u.order = { type: 'gather', id: rt.id, res: rt.res };
    else u.order = { type: 'move', x: b.rally.x + (G.rand() - 0.5) * 30, y: b.rally.y + (G.rand() - 0.5) * 30 };
  }
}

function finishResearch(G, rid) {
  if (rid === 'age2') G.age = 2;
  else if (rid === 'age3') G.age = 3;
  else G.researched.add(rid);
  emit(G, { type: 'research', id: rid, age: G.age });
}

function separate(G, dt) {
  const units = G.list.filter((e) => !e.dead && e.kind === 'unit');
  const cell = 48, grid = new Map();
  for (const u of units) {
    const k = ((u.x / cell) | 0) * 1000 + ((u.y / cell) | 0);
    let a = grid.get(k); if (!a) grid.set(k, (a = [])); a.push(u);
  }
  const F = G.tuning.feel.sepForce;
  for (const u of units) {
    const cx = (u.x / cell) | 0, cy = (u.y / cell) | 0;
    for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gy = cy - 1; gy <= cy + 1; gy++) {
      const a = grid.get(gx * 1000 + gy); if (!a) continue;
      for (const v of a) {
        if (v.id <= u.id) continue;
        const dx = v.x - u.x, dy = v.y - u.y, d = Math.hypot(dx, dy) || 0.01;
        const min = (u.r + v.r) * 0.85;
        if (d >= min) continue;
        const push = (min - d) / min * F * dt;
        const nx = dx / d, ny = dy / d;
        // 正在幹活的人比較不會被推走
        const wu = u.working > G.t - 0.3 ? 0.25 : u.moving ? 0.6 : 1;
        const wv = v.working > G.t - 0.3 ? 0.25 : v.moving ? 0.6 : 1;
        nudge(G, u, -nx * push * wu, -ny * push * wu);
        nudge(G, v, nx * push * wv, ny * push * wv);
      }
    }
  }
}
function nudge(G, u, dx, dy) {
  if (!solidAt(G, u.x + dx, u.y)) u.x += dx;
  if (!solidAt(G, u.x, u.y + dy)) u.y += dy;
}

function stepProj(G, dt) {
  const keep = [];
  for (const p of G.proj) {
    const t = get(G, p.tid);
    if (t) { p.tx = t.x; p.ty = t.y - (t.kind === 'building' ? 10 : 8); }
    const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy);
    const s = p.speed * dt;
    if (d <= s + 4) {
      if (t) damage(G, get(G, p.src) || { team: p.team, kind: 'building', dead: true }, t, p.dmg);
      emit(G, { type: 'splash', x: p.tx, y: p.ty, ptype: p.type });
      continue;
    }
    p.x += dx / d * s; p.y += dy / d * s;
    keep.push(p);
  }
  G.proj = keep;
}

// 給 AI 用
export function aiOrderAttackMove(G, u, x, y) { u.order = { type: 'amove', x, y }; u.path = []; u.pathKey = ''; }
export { recount, damage };
