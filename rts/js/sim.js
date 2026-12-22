// 沙漏紀元：遊戲規則（純邏輯，不碰畫面；node 測試直接跑這支）
// 多玩家：每個實體的 team = 擁有者的玩家編號（0、1、2…），資源 team = -1。
// 玩家的 ally 一樣就是同一國。霉霉幫也是一個玩家（faction = 'mold'，由 ai.js 控制）。
// 連線對戰兩邊各跑一份，所以這支只用 + - * / 與 sqrt（各瀏覽器算出來一模一樣），亂數只用 G.rand。
import { clamp } from './util.js';
import { generateMap, T_SAND } from './map.js';
import { findPath, lineFree } from './path.js';
import { moldInit, moldStep } from './ai.js';
import { playerAiInit, playerAiStep } from './ai_player.js';
import { expandTuning, unitId, techFor, bindTuning } from './data.js';

export const RES_KEYS = ['food', 'wood', 'sand'];
const len = (x, y) => Math.sqrt(x * x + y * y);
const dist = (ax, ay, bx, by) => len(ax - bx, ay - by);
// 16 個方向（寫死的數字，不用 cos/sin）
export const DIRS = [[1, 0], [0.9239, 0.3827], [0.7071, 0.7071], [0.3827, 0.9239], [0, 1], [-0.3827, 0.9239], [-0.7071, 0.7071], [-0.9239, 0.3827],
  [-1, 0], [-0.9239, -0.3827], [-0.7071, -0.7071], [-0.3827, -0.9239], [0, -1], [0.3827, -0.9239], [0.7071, -0.7071], [0.9239, -0.3827]];

// ---------- 開局 ----------
// opts: { layout, players:[{faction, ctrl:'human'|'ai'|'mold'|'remote', diff, ally}], me, seed, revealAll, difficulty }
export function createGame(tuning, opts = {}) {
  expandTuning(tuning); bindTuning(tuning);
  const layout = opts.layout || 'dune';
  const map = generateMap(tuning, layout, opts.mapSeed);
  const N = map.N, T = tuning.map.tile;
  const diffKey = opts.difficulty || 'normal';
  const specs = opts.players || [{ faction: 'sand', ctrl: 'human' }, { faction: 'mold', ctrl: 'mold', diff: diffKey }];
  const G = {
    tuning, N, T, map, layout, t: 0, frame: 0,
    blocked: new Uint8Array(N * N), placeBlock: new Uint8Array(N * N),
    ents: new Map(), list: [], nextId: 1, proj: [], events: [],
    rs: ((opts.seed ?? tuning.map.seed) + 99) >>> 0,
    diffKey, diff: tuning.ai.difficulty[diffKey],
    over: null, pathBudget: 0, revealAll: !!opts.revealAll, me: opts.me || 0,
    players: [], mode: opts.mode || 'defense', mapSeed: opts.mapSeed,
  };
  G.rand = makeRand(G);
  for (let i = 0; i < N * N; i++) if (map.terrain[i] !== T_SAND) { G.blocked[i] = 1; G.placeBlock[i] = 1; }
  for (const r of map.res) addRes(G, r.type, r.tx, r.ty);

  specs.forEach((s, i) => {
    const P = {
      i, faction: s.faction, ctrl: s.ctrl || 'ai', ally: s.ally ?? i, name: s.name || '',
      res: { ...(s.res || tuning.start) }, age: 1, done: {},
      pop: 0, popCap: 0, heroId: 0, heroDeadAt: -1, skillReadyAt: 0, wonderEnd: -1,
      vis: new Uint8Array(N * N), explored: new Uint8Array(N * N), lastAlarm: -99,
      defeated: false, diffKey: s.diff || diffKey,
      stats: { trained: 0, killed: 0, lost: 0, built: 0, gathered: { food: 0, wood: 0, sand: 0 } },
      fx: null,
    };
    delete P.res.workers;
    G.players.push(P);
    computeFx(G, P);
  });
  G.visT = 0;

  G.players.forEach((P, i) => {
    if (opts.noSetup && opts.noSetup.includes(i)) return;
    if (P.faction === 'mold') { setupMold(G, P, specs[i].moldLayout || map.mold || moldAt(map.starts[i], N)); return; }
    const st = map.starts[i] || map.starts[0];
    const tower = addBuilding(G, 'tower', i, st.tx, st.ty, 1);
    const toward = len(N / 2 - st.tx, N / 2 - st.ty) || 1;
    const fx = (N / 2 - st.tx) / toward, fy = (N / 2 - st.ty) / toward;
    const nW = (specs[i].workers ?? tuning.start.workers);
    for (let k = 0; k < nW; k++) {
      const d = DIRS[(k * 3 + 1) % 16];
      const [ux, uy] = freeNear(G, tower.x + d[0] * 110 + fx * 40, tower.y + d[1] * 110 + fy * 40);
      addUnit(G, unitId(P.faction, 'worker'), i, ux, uy);
    }
    if (specs[i].hero !== false) {
      const [hx, hy] = freeNear(G, tower.x + fx * 140, tower.y + fy * 140);
      const h = addUnit(G, unitId(P.faction, 'hero'), i, hx, hy);
      P.heroId = h.id;
    }
  });
  G.players.forEach((P) => { if (P.ctrl === 'ai') playerAiInit(G, P); });
  recount(G);
  updateVision(G, true);
  return G;
}

function freeNear(G, x, y) {
  const [fx, fy] = nearestFreeTile(G, ...tileOf(G, x, y));
  return [(fx + 0.5) * G.T, (fy + 0.5) * G.T];
}
function moldAt(st, N) {
  // 對戰圖上放霉霉幫：在起點蓋大巢、旁邊兩座菇菇窩
  void N;
  return { nest: st, spawners: [{ tx: st.tx - 5, ty: st.ty + 1 }, { tx: st.tx + 1, ty: st.ty + 6 }], sporeTowers: [{ tx: st.tx - 3, ty: st.ty + 5 }] };
}
function setupMold(G, P, m) {
  let { tx, ty } = m.nest;
  for (let r = 0; r < 6 && !canPlaceRaw(G, 'nest', tx, ty); r++) { tx += r % 2 ? -r : r; ty += r % 2 ? r : -r; }
  addBuilding(G, 'nest', P.i, tx, ty, 1);
  // 菇菇窩、孢子塔：原位放不下就往旁邊找（最多 4 格）
  const near = (type, s) => {
    for (let r = 0; r <= 4; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      if (canPlaceRaw(G, type, s.tx + dx, s.ty + dy)) { addBuilding(G, type, P.i, s.tx + dx, s.ty + dy, 1); return; }
    }
  };
  for (const s of m.spawners || []) near('spawner', s);
  for (const s of m.sporeTowers || []) near('sporetower', s);
  moldInit(G, P);
}

function makeRand(G) {
  return function () {
    G.rs = (G.rs + 0x6D2B79F5) >>> 0;
    let t = G.rs;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- 研究效果（依完成的科技算一次存起來） ----------
function computeFx(G, P) {
  const t = G.tuning, f = t.factions[P.faction] || {}, m = f.mods || {};
  const fx = { atk: {}, armor: {}, range: {}, hp: {}, speed: {}, sight: 1, gather: { food: (m.gather || 1) * (m.gatherFood || 1), wood: m.gather || 1, sand: m.gather || 1 }, regen: m.regen || 0, aura: 1, towerRange: m.towerRange || 0, bhp: m.bhp || 1 };
  const roles = ['worker', 'melee', 'ranged', 'heavy', 'fast'];
  for (const rid in P.done) {
    const r = t.research[rid]; if (!r || !r.effects) continue;
    for (const e of r.effects) {
      const rs = e.roles || roles;
      switch (e.stat) {
        case 'atk': case 'armor': case 'range': for (const ro of rs) fx[e.stat][ro] = (fx[e.stat][ro] || 0) + e.add; break;
        case 'hp': case 'speed': for (const ro of rs) fx[e.stat][ro] = (fx[e.stat][ro] || 1) * e.mul; break;
        case 'sight': fx.sight *= e.mul; break;
        case 'gather': for (const k of e.res ? [e.res] : RES_KEYS) fx.gather[k] *= e.mul; break;
        case 'regen': fx.regen = (fx.regen || 0.5) * e.mul; break;
        case 'aura': fx.aura *= e.mul; break;
        case 'towerRange': fx.towerRange += e.add; break;
      }
    }
  }
  P.fx = fx;
}

// ---------- 建立實體 ----------
export function addUnit(G, type, team, x, y) {
  const d = G.tuning.units[type];
  const P = G.players[team];
  let hpMul = 1;
  if (P && P.faction === 'mold') hpMul = G.tuning.ai.difficulty[P.diffKey || G.diffKey].hp;
  else if (P && P.fx && P.fx.hp[d.role]) hpMul = P.fx.hp[d.role];
  const hp = Math.round(d.hp * hpMul);
  const u = {
    id: G.nextId++, kind: 'unit', type, team, x, y, vx: 0, vy: 0,
    hp, maxHp: hp, r: d.r,
    order: null, path: [], pi: 0, pathKey: '', repathAt: 0, stuckT: 0, lastX: x, lastY: y, stuckN: 0,
    carry: { res: null, n: 0 }, gatherAcc: 0, cdT: 0, scanT: G.rand() * 0.4,
    face: 1, moving: false, animT: G.rand() * 10, hitT: -9, atkT: -9, born: G.t, dead: false,
    role: null, home: null, slowUntil: 0, stunUntil: 0, hasteUntil: 0,
  };
  G.ents.set(u.id, u); G.list.push(u);
  return u;
}

export function addBuilding(G, type, team, tx, ty, built = 0) {
  const d = G.tuning.buildings[type];
  const T = G.T;
  const P = G.players[team];
  let hpMul = 1;
  if (P && P.faction === 'mold') hpMul = G.tuning.ai.difficulty[P.diffKey || G.diffKey].hp;
  else if (P && P.fx) hpMul = P.fx.bhp;
  const maxHp = Math.round(d.hp * hpMul);
  const b = {
    id: G.nextId++, kind: 'building', type, team, tx, ty, w: d.w, h: d.h,
    x: (tx + d.w / 2) * T, y: (ty + d.h / 2) * T, r: (d.w < d.h ? d.w : d.h) * T / 2,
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

// ---------- 敵我 ----------
export function foe(G, a, b) {
  if (a < 0 || b < 0 || a === b) return false;
  return G.players[a].ally !== G.players[b].ally;
}
export const isFoe = (G, e1, e2) => foe(G, e1.team, e2.team);
export function canSee(G, p, e) {
  const P = G.players[p];
  if (!P || P.faction === 'mold' || G.revealAll) return true;
  if (e.team === p) return true;
  if (e.kind === 'building' || e.kind === 'res') {
    for (let y = e.ty; y < e.ty + (e.h || 1); y++) for (let x = e.tx; x < e.tx + (e.w || 1); x++) if (P.vis[y * G.N + x]) return true;
    return false;
  }
  const tx = clamp(Math.floor(e.x / G.T), 0, G.N - 1), ty = clamp(Math.floor(e.y / G.T), 0, G.N - 1);
  return P.vis[ty * G.N + tx] === 1;
}
export function hasExplored(G, p, e) {
  const P = G.players[p];
  if (!P || G.revealAll || e.team === p) return true;
  if (e.kind === 'unit') return canSee(G, p, e);
  for (let y = e.ty; y < e.ty + (e.h || 1); y++) for (let x = e.tx; x < e.tx + (e.w || 1); x++) if (P.explored[y * G.N + x]) return true;
  return false;
}
// 畫面用：從 G.me 的角度
export const visibleToPlayer = (G, e) => canSee(G, G.me, e);
export const exploredForPlayer = (G, e) => hasExplored(G, G.me, e);

// ---------- 數值 ----------
export function udef(G, u) { return G.tuning.units[u.type]; }
const fxOf = (G, e) => (G.players[e.team] && G.players[e.team].fx) || null;
export function atkOf(G, u) {
  const d = udef(G, u), fx = fxOf(G, u);
  let a = d.atk + ((fx && fx.atk[d.role]) || 0);
  if (u.hasteUntil > G.t) a *= u.fury || 1.25;
  return a;
}
export function armorOf(G, e) {
  if (e.kind !== 'unit') return 1;
  const d = udef(G, e), fx = fxOf(G, e);
  let a = d.armor + ((fx && d.role !== 'hero' && fx.armor[d.role]) || 0);
  const h = auraHero(G, e);
  if (h && udef(G, h).auraArmor) a += udef(G, h).auraArmor;
  return a;
}
export function rangeOf(G, u) {
  const d = udef(G, u), fx = fxOf(G, u);
  return d.range + ((fx && fx.range[d.role]) || 0);
}
export function speedOf(G, u) {
  const d = udef(G, u), fx = fxOf(G, u);
  let s = d.speed * ((fx && fx.speed[d.role]) || 1);
  if (u.slowUntil > G.t) s *= 0.6;
  if (u.hasteUntil > G.t) s *= u.haste || 1.35;
  const h = auraHero(G, u);
  if (h && udef(G, h).auraSpeed) s *= udef(G, h).auraSpeed;
  return s;
}
export function sightOf(G, e) {
  const fx = fxOf(G, e);
  if (e.kind === 'unit') return udef(G, e).sight * (fx ? fx.sight : 1);
  if (e.kind === 'building') return G.tuning.buildings[e.type].sight * (e.built >= 1 ? 1 : 0.5) * (fx ? fx.sight : 1);
  return 0;
}
function towerRangeOf(G, b) {
  const bd = G.tuning.buildings[b.type], P = G.players[b.team];
  let r = bd.range;
  if (P && P.fx && (b.type === 'tower' || b.type === 'castle')) r += P.fx.towerRange;
  if (P && P.age >= 3 && P.faction !== 'mold') r += 30;
  return r;
}
export function auraR(G, h) { const P = G.players[h.team]; return udef(G, h).auraR * (P && P.fx ? P.fx.aura : 1); }
// u 身邊有沒有自己家的英雄（不含英雄自己）
function auraHero(G, u) {
  const P = G.players[u.team];
  if (!P || !P.heroId || P.heroId === u.id) return null;
  const h = G.ents.get(P.heroId);
  if (!h || h.dead) return null;
  const r = auraR(G, h);
  const dx = h.x - u.x, dy = h.y - u.y;
  return dx * dx + dy * dy < r * r ? h : null;
}

// ---------- 小工具 ----------
export const alive = (e) => e && !e.dead;
export function get(G, id) { const e = G.ents.get(id); return e && !e.dead ? e : null; }
export function tileOf(G, x, y) { return [clamp(Math.floor(x / G.T), 0, G.N - 1), clamp(Math.floor(y / G.T), 0, G.N - 1)]; }
function emit(G, ev) { G.events.push(ev); }
export function player(G, p = G.me) { return G.players[p]; }
export function coreOf(G, p) { const P = G.players[p]; const k = P && P.faction === 'mold' ? 'nest' : 'tower'; return G.list.find((e) => !e.dead && e.team === p && e.type === k) || null; }

export function edgeDist(G, u, e) {
  if (e.kind === 'building') {
    const T = G.T;
    const x0 = e.tx * T, y0 = e.ty * T, x1 = x0 + e.w * T, y1 = y0 + e.h * T;
    const dx = Math.max(x0 - u.x, 0, u.x - x1), dy = Math.max(y0 - u.y, 0, u.y - y1);
    return len(dx, dy) - (u.r || 0);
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
      const d = (x - tx) * (x - tx) + (y - ty) * (y - ty);
      if (d < bd) { bd = d; best = [x, y]; }
    }
    if (best) return best;
  }
  return [clamp(tx, 0, N - 1), clamp(ty, 0, N - 1)];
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

function aimPoint(G, u, e) {
  if (e.kind === 'building') {
    const T = G.T, x0 = e.tx * T, y0 = e.ty * T;
    const cx = clamp(u.x, x0, x0 + e.w * T), cy = clamp(u.y, y0, y0 + e.h * T);
    const dx = u.x - cx, dy = u.y - cy, d = len(dx, dy) || 1;
    return [cx + dx / d * 3, cy + dy / d * 3];
  }
  const dx = u.x - e.x, dy = u.y - e.y, d = len(dx, dy) || 1;
  const rr = e.kind === 'res' ? G.T * 0.55 : 0;
  return [e.x + dx / d * rr, e.y + dy / d * rr];
}

function follow(G, u, fx, fy, stop, dt, toEntity = false) {
  const T = G.T;
  if (!u.path.length || u.pi >= u.path.length) {
    steer(G, u, fx, fy, dt, toEntity ? 60 : dist(u.x, u.y, fx, fy), stop);
    return;
  }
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
  const sp = speedOf(G, u);
  const dx = x - u.x, dy = y - u.y, d = len(dx, dy) || 1;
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
  u.moving = Math.abs(u.vx) + Math.abs(u.vy) > 10;
  if (Math.abs(u.vx) > 6) u.face = u.vx > 0 ? 1 : -1;
}

// ---------- 指令（介面、電腦、連線都走這裡） ----------
function ownUnits(G, p, ids) { return ids.map((id) => get(G, id)).filter((u) => u && u.kind === 'unit' && u.team === p); }

export function formation(n, x, y, spacing = 30) {
  const pts = [];
  const cols = Math.ceil(Math.sqrt(n));
  for (let i = 0; i < n; i++) {
    const c = i % cols, r = Math.floor(i / cols);
    pts.push([x + (c - (cols - 1) / 2) * spacing + (r % 2) * 6, y + (r - (Math.ceil(n / cols) - 1) / 2) * spacing]);
  }
  return pts;
}

export function cmdMove(G, p, ids, x, y, attackMove = false) {
  const us = ownUnits(G, p, ids);
  if (!us.length) return;
  const pts = formation(us.length, x, y);
  const cx = us.reduce((s, u) => s + u.x, 0) / us.length, cy = us.reduce((s, u) => s + u.y, 0) / us.length;
  const dl = len(x - cx, y - cy) || 1, ux = (x - cx) / dl, uy = (y - cy) / dl;
  const perp = (px, py) => -(px - x) * uy + (py - y) * ux;
  const su = [...us].sort((a, b) => perp(a.x - cx + x, a.y - cy + y) - perp(b.x - cx + x, b.y - cy + y) || a.id - b.id);
  const sp = [...pts].sort((a, b) => perp(a[0], a[1]) - perp(b[0], b[1]));
  su.forEach((u, i) => {
    const [px, py] = sp[i];
    u.order = { type: attackMove ? 'amove' : 'move', x: px, y: py };
    u.path = []; u.pathKey = '';
  });
  emit(G, { type: attackMove ? 'cmdAttack' : 'cmdMove', x, y, p });
}

export function cmdStop(G, p, ids) {
  for (const u of ownUnits(G, p, ids)) { u.order = null; u.path = []; }
}

export function cmdSmart(G, p, ids, x, y, targetId) {
  const us = ownUnits(G, p, ids);
  if (!us.length) return;
  const t = targetId ? get(G, targetId) : null;
  if (!t) return cmdMove(G, p, ids, x, y, false);
  const rest = [];
  const hostile = foe(G, p, t.team);
  for (const u of us) {
    if (hostile) { u.order = { type: 'attack', id: t.id, forced: true }; continue; }
    if (udef(G, u).role === 'worker') {
      if (t.kind === 'res') { u.order = { type: 'gather', id: t.id }; continue; }
      if (t.kind === 'building' && t.team === p) {
        if (t.built < 1) { u.order = { type: 'build', id: t.id }; continue; }
        const bd = G.tuning.buildings[t.type];
        if (bd.farm) { u.order = { type: 'gather', id: t.id }; continue; }
        if (bd.drop && u.carry.n > 0) { u.order = { type: 'return', back: 0, drop: t.id }; continue; }
      }
    }
    rest.push(u.id);
  }
  if (hostile) emit(G, { type: 'cmdAttack', x: t.x, y: t.y, id: t.id, p });
  else if (rest.length < us.length) emit(G, { type: 'cmdWork', x: t.x, y: t.y, id: t.id, p });
  if (rest.length) cmdMove(G, p, rest, x, y, false);
}

export function canAfford(G, p, cost) { const r = G.players[p].res; return !cost || RES_KEYS.every((k) => (r[k] || 0) >= (cost[k] || 0)); }
function pay(G, p, cost) { if (cost) for (const k of RES_KEYS) G.players[p].res[k] -= cost[k] || 0; }
function refund(G, p, cost) { if (cost) for (const k of RES_KEYS) G.players[p].res[k] += cost[k] || 0; }

function canPlaceRaw(G, type, tx, ty) {
  const d = G.tuning.buildings[type], N = G.N;
  if (tx < 0 || ty < 0 || tx + d.w > N || ty + d.h > N) return false;
  for (let y = ty; y < ty + d.h; y++) for (let x = tx; x < tx + d.w; x++) if (G.placeBlock[y * N + x]) return false;
  return true;
}
export function canPlace(G, p, type, tx, ty) {
  if (!canPlaceRaw(G, type, tx, ty)) return false;
  const d = G.tuning.buildings[type], N = G.N, P = G.players[p];
  if (!G.revealAll) for (let y = ty; y < ty + d.h; y++) for (let x = tx; x < tx + d.w; x++) if (!P.explored[y * N + x]) return false;
  for (const e of G.list) {
    if (e.dead || e.kind !== 'unit' || !foe(G, p, e.team)) continue;
    if (e.x > tx * G.T - 10 && e.x < (tx + d.w) * G.T + 10 && e.y > ty * G.T - 10 && e.y < (ty + d.h) * G.T + 10) return false;
  }
  return true;
}

// 研究的實際花費與時間（升紀元用 ages 表）
export function researchCost(G, rid) {
  if (rid === 'age2' || rid === 'age3') { const ad = G.tuning.ages[rid === 'age2' ? 1 : 2]; return { cost: ad.cost, time: ad.time }; }
  const r = G.tuning.research[rid];
  return { cost: r.cost, time: r.time };
}

export function whyCant(G, p, kind, id) {
  const P = G.players[p];
  const t = G.tuning;
  if (kind === 'research' && (id === 'age2' || id === 'age3')) {
    const ad = t.ages[id === 'age2' ? 1 : 2];
    if (P.age < ad.id - 1) return '需要先到' + t.ages[ad.id - 2].name;
    if (P.age >= ad.id) return '已經是' + ad.name;
    if (!canAfford(G, p, ad.cost)) return '資源不夠';
    return '';
  }
  const d = kind === 'unit' ? t.units[id] : kind === 'building' ? t.buildings[id] : t.research[id];
  if (!d) return '沒有這個';
  if (d.age && P.age < d.age) return '需要' + t.ages[d.age - 1].name;
  if (kind === 'research' && P.done[id]) return '已經研究過';
  if (!canAfford(G, p, d.cost)) return '資源不夠';
  return '';
}

export function cmdBuild(G, p, type, tx, ty, ids) {
  const d = G.tuning.buildings[type];
  if (!d || d.faction === 'mold' || type === 'tower') return null;
  if (whyCant(G, p, 'building', type)) return null;
  if (!canPlace(G, p, type, tx, ty)) return null;
  pay(G, p, d.cost);
  const b = addBuilding(G, type, p, tx, ty, 0);
  for (const u of G.list) {
    if (u.dead || u.kind !== 'unit' || d.farm) continue;
    const ix = u.x > tx * G.T - 4 && u.x < (tx + d.w) * G.T + 4, iy = u.y > ty * G.T - 4 && u.y < (ty + d.h) * G.T + 4;
    if (ix && iy) {
      const [fx, fy] = nearestFreeTile(G, ...tileOf(G, u.x, u.y));
      u.x = (fx + 0.5) * G.T; u.y = (fy + 0.5) * G.T;
    }
  }
  for (const u of ownUnits(G, p, ids || [])) if (udef(G, u).role === 'worker') { u.order = { type: 'build', id: b.id }; u.path = []; u.pathKey = ''; }
  emit(G, { type: 'placed', id: b.id, x: b.x, y: b.y, p });
  return b;
}

// 介面上的「兵種槽」→ 這個陣營的單位 id
export function trainId(G, p, slot) {
  const P = G.players[p];
  if (G.tuning.units[slot]) return slot;
  return unitId(P.faction, slot);
}

export function cmdTrain(G, p, bid, slot) {
  const b = get(G, bid);
  if (!b || b.team !== p || b.built < 1) return false;
  const bd = G.tuning.buildings[b.type];
  if (!bd.trains || !bd.trains.includes(slot)) return false;
  if (b.queue.length >= 5) return false;
  const type = trainId(G, p, slot);
  if (whyCant(G, p, 'unit', type)) return false;
  const d = G.tuning.units[type];
  pay(G, p, d.cost);
  b.queue.push({ kind: 'unit', id: type, t: 0, total: d.time, cost: d.cost });
  return true;
}

// 研究槽（eco、tech1…）→ 這個陣營的科技 id
export function researchId(G, p, slot) {
  if (slot === 'age2' || slot === 'age3') return slot;
  if (G.tuning.research[slot]) return slot;
  return techFor(G.tuning, G.players[p].faction, slot);
}

export function cmdResearch(G, p, bid, slot) {
  const b = get(G, bid);
  if (!b || b.team !== p || b.built < 1) return false;
  const rid = researchId(G, p, slot);
  if (!rid) return false;
  const r = G.tuning.research[rid];
  const bd = G.tuning.buildings[b.type];
  if (!r || !(bd.research || []).includes(r.slot || rid)) return false;
  if (whyCant(G, p, 'research', rid)) return false;
  if (G.list.some((e) => !e.dead && e.team === p && e.queue && e.queue.some((q) => q.id === rid))) return false;
  const { cost, time } = researchCost(G, rid);
  if (b.queue.length >= 5) return false;
  pay(G, p, cost);
  b.queue.push({ kind: 'research', id: rid, t: 0, total: time, cost });
  return true;
}

export function cmdCancel(G, p, bid, i) {
  const b = get(G, bid);
  if (!b || b.team !== p || !b.queue[i]) return;
  refund(G, p, b.queue[i].cost);
  b.queue.splice(i, 1);
}

export function cmdRally(G, p, bid, x, y, targetId = 0) {
  const b = get(G, bid);
  if (!b || b.team !== p) return;
  b.rally = { x, y, id: targetId || 0 };
  emit(G, { type: 'cmdRally', x, y, p });
}

export function skillCd(G, p) { const P = G.players[p]; return Math.max(0, P.skillReadyAt - G.t); }

export function cmdSkill(G, p) {
  const P = G.players[p];
  const h = get(G, P.heroId);
  if (!h || G.t < P.skillReadyAt || h.stunUntil > G.t) return false;
  const hd = udef(G, h), sk = hd.skill;
  const big = P.age >= 3 ? 1.3 : 1;
  const R = sk.r * big;
  P.skillReadyAt = G.t + sk.cd;
  const near = (e, r) => edgeDist(G, h, e) + h.r <= r;
  for (const e of G.list) {
    if (e.dead || e.kind === 'res') continue;
    const hostile = foe(G, p, e.team);
    if (sk.kind === 'splash' && !hostile && e.kind === 'unit' && e.team >= 0 && !foe(G, p, e.team) && near(e, R)) {
      e.hp = Math.min(e.maxHp, e.hp + sk.heal * big);
      continue;
    }
    if (sk.kind === 'rally' && !hostile && e.kind === 'unit' && e.team === p && dist(h.x, h.y, e.x, e.y) < sk.rallyR * big) {
      e.hasteUntil = G.t + sk.dur; e.haste = sk.haste; e.fury = sk.fury;
      continue;
    }
    if (!hostile || !near(e, R)) continue;
    damage(G, h, e, sk.dmg * big, true);
    if (e.kind !== 'unit' || e.dead) continue;
    if (sk.kind === 'whirl') {
      const dx = e.x - h.x, dy = e.y - h.y, d = len(dx, dy) || 1;
      e.vx += dx / d * sk.push * 6; e.vy += dy / d * sk.push * 6;
      e.slowUntil = G.t + 2;
    } else if (sk.kind === 'quake') {
      e.stunUntil = G.t + sk.stun;
    } else if (sk.kind === 'splash') {
      e.slowUntil = G.t + 3;
    }
  }
  emit(G, { type: 'skill', x: h.x, y: h.y, r: sk.kind === 'rally' ? sk.rallyR * big : R, kind: sk.kind, p });
  return true;
}

// 一個指令物件 → 套用（連線、重播、測試共用）
export function applyCmd(G, c) {
  if (!c || !G.players[c.p] || G.players[c.p].defeated) return;
  const p = c.p;
  switch (c.c) {
    case 'move': return cmdMove(G, p, c.ids || [], +c.x, +c.y, !!c.am);
    case 'stop': return cmdStop(G, p, c.ids || []);
    case 'smart': return cmdSmart(G, p, c.ids || [], +c.x, +c.y, c.t | 0);
    case 'build': return cmdBuild(G, p, c.b, c.tx | 0, c.ty | 0, c.ids || []);
    case 'train': return cmdTrain(G, p, c.bid | 0, c.u);
    case 'research': return cmdResearch(G, p, c.bid | 0, c.r);
    case 'cancel': return cmdCancel(G, p, c.bid | 0, c.i | 0);
    case 'rally': return cmdRally(G, p, c.bid | 0, +c.x, +c.y, c.t | 0);
    case 'skill': return cmdSkill(G, p);
    case 'resign': return defeat(G, p, 'resign');
  }
}

// ---------- 傷害 ----------
function damage(G, src, tgt, amount, pure = false) {
  if (tgt.dead) return;
  let dmg = amount;
  const sd = src && src.kind === 'unit' ? G.tuning.units[src.type] : null;
  if (sd && tgt.kind === 'unit') {
    const td = G.tuning.units[tgt.type];
    if (sd.bonus && td && sd.bonus[td.role]) dmg *= sd.bonus[td.role];
  }
  if (sd && sd.bonusBuilding && tgt.kind === 'building') dmg *= sd.bonusBuilding;
  if (!pure) dmg = Math.max(1, dmg - armorOf(G, tgt));
  tgt.hp -= dmg; tgt.hitT = G.t;
  emit(G, { type: 'hit', x: tgt.x, y: tgt.y, team: tgt.team, id: tgt.id, kind: tgt.kind, dmg: Math.round(dmg) });
  if (tgt.kind === 'unit' && src && !src.dead && foe(G, src.team, tgt.team) && src.kind === 'unit') {
    const o = tgt.order;
    const P = G.players[tgt.team];
    const busy = o && (o.type === 'attack' || (o.type === 'move' && P.ctrl !== 'mold'));
    if (!busy && (udef(G, tgt).role !== 'worker' || !o)) tgt.order = { type: 'attack', id: src.id, back: o };
  }
  const TP = G.players[tgt.team];
  if (TP && G.t - TP.lastAlarm > 12) {
    TP.lastAlarm = G.t;
    emit(G, { type: 'underAttack', x: tgt.x, y: tgt.y, p: tgt.team });
  }
  if (tgt.hp <= 0) kill(G, tgt, src);
}

// 外部（劇情、測試）直接扣血用
export function hurt(G, e, amount) { damage(G, null, e, amount, true); }

function kill(G, e, src) {
  e.dead = true; e.hp = 0;
  emit(G, { type: 'die', id: e.id, x: e.x, y: e.y, team: e.team, kind: e.kind, etype: e.type, face: e.face, by: src ? src.team : -1 });
  if (e.kind === 'building') {
    for (let y = e.ty; y < e.ty + e.h; y++) for (let x = e.tx; x < e.tx + e.w; x++) { G.blocked[y * G.N + x] = 0; G.placeBlock[y * G.N + x] = 0; }
    for (const q of e.queue) if (q.cost) refund(G, e.team, q.cost);
    e.queue = [];
    const P = G.players[e.team];
    if (P && (e.type === 'tower' || e.type === 'nest')) defeat(G, e.team, 'core');
    if (P && e.type === 'hourglass') P.wonderEnd = -1;
  }
  if (e.kind === 'unit') {
    const P = G.players[e.team];
    if (P) P.stats.lost++;
    if (src && G.players[src.team] && foe(G, src.team, e.team)) G.players[src.team].stats.killed++;
    if (P && e.id === P.heroId) { P.heroDeadAt = G.t; emit(G, { type: 'heroDown', p: e.team }); }
  }
  recount(G);
}

export function defeat(G, p, reason) {
  const P = G.players[p];
  if (!P || P.defeated) return;
  P.defeated = true;
  for (const e of G.list) if (!e.dead && e.team === p && e.kind === 'building') e.queue = [];
  emit(G, { type: 'defeated', p, reason });
  const allies = new Set(G.players.filter((q) => !q.defeated).map((q) => q.ally));
  if (allies.size <= 1) end(G, allies.size ? [...allies][0] : -1, reason);
}

export function end(G, winAlly, reason) {
  if (G.over) return;
  const me = G.players[G.me];
  G.over = { winAlly, win: !!me && me.ally === winAlly, reason, t: G.t };
  emit(G, { type: 'over', win: G.over.win, winAlly, reason });
}

function recount(G) {
  for (const P of G.players) { P.pop = 0; P.popCap = 0; }
  for (const e of G.list) {
    if (e.dead || e.team < 0) continue;
    const P = G.players[e.team]; if (!P) continue;
    if (e.kind === 'unit') P.pop += G.tuning.units[e.type].pop || 0;
    else if (e.kind === 'building' && e.built >= 1) P.popCap += G.tuning.buildings[e.type].pop || 0;
  }
  for (const P of G.players) P.popCap = Math.min(G.tuning.popMax, P.popCap);
}

// ---------- 視野（每個玩家各一份） ----------
export function updateVision(G, force = false) {
  if (!force && G.t < G.visT) return;
  G.visT = G.t + 0.2;
  const N = G.N, T = G.T;
  for (const P of G.players) {
    if (P.faction === 'mold') continue;
    P.vis.fill(0);
    if (G.revealAll) { P.vis.fill(1); P.explored.fill(1); }
  }
  if (G.revealAll) return;
  for (const e of G.list) {
    if (e.dead || e.team < 0) continue;
    const P = G.players[e.team];
    if (!P || P.faction === 'mold') continue;
    const s = sightOf(G, e) / T;
    if (!s) continue;
    const cx = e.x / T, cy = e.y / T;
    const r2 = s * s;
    // 同一國共享視野
    const targets = G.players.filter((q) => q.ally === P.ally && q.faction !== 'mold');
    for (let y = Math.max(0, Math.floor(cy - s)); y <= Math.min(N - 1, Math.ceil(cy + s)); y++) {
      for (let x = Math.max(0, Math.floor(cx - s)); x <= Math.min(N - 1, Math.ceil(cx + s)); x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
        if (dx * dx + dy * dy <= r2) for (const q of targets) { q.vis[y * N + x] = 1; q.explored[y * N + x] = 1; }
      }
    }
  }
}

// ---------- 找目標 ----------
export function nearestEnemy(G, u, radius, filter) {
  let best = null, bd = radius;
  for (const e of G.list) {
    if (e.dead || e.kind === 'res' || !foe(G, u.team, e.team)) continue;
    if (filter && !filter(e)) continue;
    if (!canSee(G, u.team, e)) continue;
    let d = edgeDist(G, u, e);
    if (e.kind === 'building') d += 60;
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}

export function nearestRes(G, p, x, y, resKey, maxD, exclude) {
  let best = null, bd = maxD;
  const P = G.players[p];
  for (const e of G.list) {
    if (e.dead || e.kind !== 'res' || e.res !== resKey || e.id === exclude) continue;
    if (P && !G.revealAll && !P.explored[e.ty * G.N + e.tx]) continue;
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
export function step(G, dt, cmds) {
  if (cmds) for (const c of cmds) applyCmd(G, c);
  if (G.over && G.t > G.over.t + 0.1) { G.t += dt; G.frame++; return; }
  G.t += dt; G.frame++;
  G.pathBudget = 14 + 4 * Math.max(0, G.players.length - 2);
  for (const e of G.list) {
    if (e.dead) continue;
    if (e.kind === 'unit') stepUnit(G, e, dt);
    else if (e.kind === 'building') stepBuilding(G, e, dt);
  }
  separate(G, dt);
  stepProj(G, dt);
  for (const P of G.players) {
    if (P.defeated) continue;
    if (P.ctrl === 'mold') moldStep(G, P, dt);
    else if (P.ctrl === 'ai') playerAiStep(G, P, dt);
    heroRespawn(G, P);
    if (P.wonderEnd > 0 && G.t >= P.wonderEnd) end(G, P.ally, 'wonder');
  }
  if (G.mission && G.mission.step) G.mission.step(G, dt);
  updateVision(G);
  if (G.list.length > 40 && G.frame % 60 === 0) {
    const keep = [];
    for (const e of G.list) { if (e.dead) G.ents.delete(e.id); else keep.push(e); }
    G.list = keep;
  }
}

function heroRespawn(G, P) {
  if (P.heroDeadAt < 0) return;
  const id = unitId(P.faction, 'hero');
  if (!G.tuning.units[id]) return;
  if (G.t - P.heroDeadAt < G.tuning.units[id].respawn) return;
  const tw = coreOf(G, P.i);
  if (!tw) return;
  const [fx, fy] = nearestFreeTile(G, tw.tx + 4, tw.ty + 2);
  const h = addUnit(G, id, P.i, (fx + 0.5) * G.T, (fy + 0.5) * G.T);
  P.heroId = h.id; P.heroDeadAt = -1;
  emit(G, { type: 'heroBack', id: h.id, x: h.x, y: h.y, p: P.i });
  recount(G);
}

function stepUnit(G, u, dt) {
  u.animT += dt;
  u.cdT -= dt;
  const d = udef(G, u);
  const P = G.players[u.team];
  // 暈眩：什麼都不能做
  if (u.stunUntil > G.t) { brake(G, u, dt); return; }
  // 回血：英雄光環、陣營天賦、英雄自己
  if (u.hp < u.maxHp) {
    let regen = 0;
    if (d.role === 'hero') { if (G.t - u.hitT > 6) regen = 1.5; }
    else {
      const h = auraHero(G, u);
      if (h) regen += (udef(G, h).auraRegen || 0) * (P.fx ? P.fx.aura : 1);
      if (P && P.fx && P.fx.regen && G.t - u.hitT > 4) regen += P.fx.regen;
    }
    if (regen) u.hp = Math.min(u.maxHp, u.hp + regen * dt);
  }

  let o = u.order;
  u.scanT -= dt;
  if (u.scanT <= 0) {
    u.scanT = 0.35;
    const canFight = d.atk > 0 && d.role !== 'worker';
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
      if (!t || (t.kind === 'unit' && !canSee(G, u.team, t))) { u.order = o.back || null; break; }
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
      if (d.role !== 'worker') { u.order = null; break; }
      const t = get(G, o.id);
      const farm = t && t.kind === 'building';
      if (!t || (farm && (t.built < 1 || t.team !== u.team))) {
        const nr = o.res ? nearestRes(G, u.team, u.x, u.y, o.res, G.T * 9) : null;
        if (nr) o.id = nr.id; else u.order = u.carry.n > 0 ? { type: 'return', back: 0 } : null;
        break;
      }
      const resKey = farm ? 'food' : t.res;
      o.res = resKey;
      if (farm) {
        const cur = t.farmer && get(G, t.farmer);
        if (t.farmer && t.farmer !== u.id && cur && cur.order && cur.order.id === t.id) {
          const other = G.list.find((f) => !f.dead && f.kind === 'building' && f.team === u.team && f.built >= 1 && G.tuning.buildings[f.type].farm && (!f.farmer || !get(G, f.farmer) || (get(G, f.farmer).order || {}).id !== f.id));
          if (other) o.id = other.id; else u.order = null;
          break;
        }
        t.farmer = u.id;
      }
      if (u.carry.res && u.carry.res !== resKey && u.carry.n > 0) { u.order = { type: 'return', back: t.id, res: resKey }; break; }
      if (u.carry.n >= G.tuning.gather.carry) { u.order = { type: 'return', back: t.id, res: resKey }; break; }
      if (approach(G, u, t, 0, dt)) {
        if (t.x !== u.x && !farm) u.face = t.x > u.x ? 1 : -1;
        const h = auraHero(G, u);
        const aura = h && udef(G, h).auraGather ? udef(G, h).auraGather : 1;
        const aiMul = P && P.ctrl === 'ai' ? (G.tuning.ai.player[P.diffKey] || {}).gather || 1 : 1;
        const rate = (farm ? G.tuning.gather.farm : G.tuning.gather[resKey]) * aura * (P.fx ? P.fx.gather[resKey] : 1) * aiMul;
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
        P.res[resKey] += u.carry.n;
        P.stats.gathered[resKey] += u.carry.n;
        emit(G, { type: 'deposit', x: u.x, y: u.y - 20, res: resKey, n: u.carry.n, team: u.team });
        u.carry.n = 0; u.carry.res = null;
        const back = get(G, o.back);
        if (back) u.order = { type: 'gather', id: back.id, res: o.res };
        else {
          const nr = o.res ? nearestRes(G, u.team, u.x, u.y, o.res, G.T * 12) : null;
          u.order = nr ? { type: 'gather', id: nr.id, res: o.res } : null;
        }
      }
      break;
    }
    case 'build': {
      const b = get(G, o.id);
      if (!b || b.built >= 1 || b.team !== u.team) { u.order = null; break; }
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

// 幾個人一起蓋：n 的 0.75 次方（用開根號算，各瀏覽器一致）
const crew = (n) => Math.sqrt(n) * Math.sqrt(Math.sqrt(n));

function stepBuilding(G, b, dt) {
  const bd = G.tuning.buildings[b.type];
  const P = G.players[b.team];
  if (b.built < 1) {
    if (b.builders > 0) {
      const rate = crew(b.builders) / bd.time;
      const add = Math.min(rate * dt, 1 - b.built);
      b.built += add;
      b.hp = Math.min(b.maxHp, b.hp + add * b.maxHp * 0.95);
      if (b.built >= 0.9999) {
        b.built = 1; b.doneAt = G.t;
        P.stats.built++;
        emit(G, { type: 'built', id: b.id, x: b.x, y: b.y, btype: b.type, team: b.team });
        recount(G);
        onBuilt(G, b);
      }
    }
    b.builders = 0;
    return;
  }
  b.builders = 0;
  const q = b.queue[0];
  if (q && !P.defeated) {
    if (q.kind === 'unit') {
      const ud = G.tuning.units[q.id];
      if (P.pop + ud.pop > P.popCap) {
        if (!q.blocked) { q.blocked = true; emit(G, { type: 'popBlocked', p: b.team }); }
      } else {
        q.blocked = false;
        q.t += dt;
        if (q.t >= q.total) { b.queue.shift(); spawnFrom(G, b, q.id); }
      }
    } else {
      q.t += dt;
      if (q.t >= q.total) { b.queue.shift(); finishResearch(G, P, q.id, b); }
    }
  }
  if (bd.atk) {
    b.cdT -= dt;
    if (b.cdT <= 0) {
      const range = towerRangeOf(G, b);
      let best = null, bdist = range;
      for (const e of G.list) {
        if (e.dead || e.kind !== 'unit' || !foe(G, b.team, e.team)) continue;
        if (!canSee(G, b.team, e)) continue;
        const d = dist(e.x, e.y, b.x, b.y) - e.r;
        if (d < bdist) { bdist = d; best = e; }
      }
      if (best) {
        b.cdT = bd.cd;
        G.proj.push({ x: b.x, y: b.y - b.h * G.T * 0.55, sx: b.x, sy: b.y - b.h * G.T * 0.55, tid: best.id, src: b.id, team: b.team, dmg: bd.atk, type: bd.projectile || 'sandball', speed: 400, t0: G.t, tx: best.x, ty: best.y });
        emit(G, { type: 'shoot', x: b.x, y: b.y, ptype: bd.projectile || 'sandball', team: b.team });
      } else b.cdT = 0.3;
    }
  }
}

function onBuilt(G, b) {
  const bd = G.tuning.buildings[b.type];
  const P = G.players[b.team];
  if (bd.wonder) { P.wonderEnd = G.t + bd.wonder; emit(G, { type: 'wonder', x: b.x, y: b.y, team: b.team }); }
  for (const u of G.list) {
    if (u.dead || u.kind !== 'unit' || !u.order || u.order.type !== 'build' || u.order.id !== b.id) continue;
    if (bd.farm && !b.farmer) { u.order = { type: 'gather', id: b.id }; b.farmer = u.id; continue; }
    const next = G.list.find((e) => !e.dead && e.kind === 'building' && e.team === u.team && e.built < 1 && dist(e.x, e.y, u.x, u.y) < G.T * 8);
    if (next) { u.order = { type: 'build', id: next.id }; continue; }
    if (b.type === 'storage') {
      let best = null, bdd = G.T * 8;
      for (const e of G.list) if (!e.dead && e.kind === 'res' && (G.revealAll || P.explored[e.ty * G.N + e.tx])) { const d = dist(e.x, e.y, b.x, b.y); if (d < bdd) { bdd = d; best = e; } }
      if (best) { u.order = { type: 'gather', id: best.id, res: best.res }; continue; }
    }
    u.order = null;
  }
}

function spawnFrom(G, b, type) {
  const T = G.T;
  const tgt = b.rally || { x: b.x + T * 3, y: b.y + T };
  const dx = tgt.x - b.x, dy = tgt.y - b.y, dl = len(dx, dy) || 1;
  const ox = Math.round(b.tx + b.w / 2 + dx / dl * (b.w / 2 + 0.8) - 0.5);
  const oy = Math.round(b.ty + b.h / 2 + dy / dl * (b.h / 2 + 0.8) - 0.5);
  const [fx, fy] = nearestFreeTile(G, ox, oy);
  const u = addUnit(G, type, b.team, (fx + 0.5) * T, (fy + 0.5) * T);
  u.born = G.t;
  const P = G.players[b.team];
  P.stats.trained++;
  recount(G);
  emit(G, { type: 'trained', id: u.id, utype: type, x: u.x, y: u.y, team: b.team });
  if (b.rally) {
    const rt = b.rally.id ? get(G, b.rally.id) : null;
    const worker = G.tuning.units[type].role === 'worker';
    if (rt && worker && (rt.kind === 'res' || (rt.kind === 'building' && G.tuning.buildings[rt.type].farm))) u.order = { type: 'gather', id: rt.id, res: rt.res };
    else u.order = { type: 'move', x: b.rally.x + (G.rand() - 0.5) * 30, y: b.rally.y + (G.rand() - 0.5) * 30 };
  }
  return u;
}

function finishResearch(G, P, rid, b) {
  if (rid === 'age2') P.age = 2;
  else if (rid === 'age3') P.age = 3;
  else {
    P.done[rid] = 1;
    const oldHp = P.fx.hp;
    computeFx(G, P);
    // 血量科技：現有的小兵也一起變壯
    for (const e of G.list) {
      if (e.dead || e.team !== P.i || e.kind !== 'unit') continue;
      const role = udef(G, e).role;
      const k = (P.fx.hp[role] || 1) / (oldHp[role] || 1);
      if (k !== 1) { e.maxHp = Math.round(e.maxHp * k); e.hp = e.hp * k; }
    }
  }
  emit(G, { type: 'research', id: rid, age: P.age, p: P.i, x: b ? b.x : 0, y: b ? b.y : 0 });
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
        const dx = v.x - u.x, dy = v.y - u.y, d = len(dx, dy) || 0.01;
        const min = (u.r + v.r) * 0.85;
        if (d >= min) continue;
        const push = (min - d) / min * F * dt;
        const nx = dx / d, ny = dy / d;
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
    const dx = p.tx - p.x, dy = p.ty - p.y, d = len(dx, dy);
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

// ---------- 給電腦用 ----------
export function aiOrderAttackMove(G, u, x, y) { u.order = { type: 'amove', x, y }; u.path = []; u.pathKey = ''; }
export { recount, damage, spawnFrom, canPlaceRaw };

// ---------- 連線：狀態指紋、整包存讀 ----------
export function hashState(G) {
  let h = (G.frame * 2654435761) >>> 0;
  const mix = (v) => { h = Math.imul(h ^ (v | 0), 16777619) >>> 0; };
  for (const P of G.players) { mix(P.res.food * 4); mix(P.res.wood * 4); mix(P.res.sand * 4); mix(P.age); mix(P.pop); }
  for (const e of G.list) {
    if (e.dead) continue;
    mix(e.id); mix(e.x * 16); mix(e.y * 16); mix((e.hp || e.amount || 0) * 16);
  }
  mix(G.rs); mix(G.nextId); mix(G.proj.length);
  return h >>> 0;
}

const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return typeof btoa === 'function' ? btoa(s) : Buffer.from(s, 'binary').toString('base64'); };
const unb64 = (s) => { const bin = typeof atob === 'function' ? atob(s) : Buffer.from(s, 'base64').toString('binary'); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };

export function snapshot(G) {
  const players = G.players.map((P) => ({ ...P, vis: b64(P.vis), explored: b64(P.explored), fx: null, ai: P.ai ? { ...P.ai } : null }));
  return JSON.stringify({
    v: 1, layout: G.layout, mapSeed: G.mapSeed, t: G.t, frame: G.frame, rs: G.rs, nextId: G.nextId, me: G.me, mode: G.mode,
    diffKey: G.diffKey, over: G.over, revealAll: G.revealAll, visT: G.visT,
    blocked: b64(G.blocked), placeBlock: b64(G.placeBlock),
    list: G.list.filter((e) => !e.dead), proj: G.proj, players,
  });
}

export function restore(tuning, snap, me) {
  const s = typeof snap === 'string' ? JSON.parse(snap) : snap;
  expandTuning(tuning); bindTuning(tuning);
  const map = generateMap(tuning, s.layout, s.mapSeed);
  const G = {
    tuning, N: map.N, T: tuning.map.tile, map, layout: s.layout, mapSeed: s.mapSeed, t: s.t, frame: s.frame,
    blocked: unb64(s.blocked), placeBlock: unb64(s.placeBlock), ents: new Map(), list: s.list, nextId: s.nextId,
    proj: s.proj, events: [], rs: s.rs, diffKey: s.diffKey, diff: tuning.ai.difficulty[s.diffKey], over: s.over,
    pathBudget: 0, revealAll: s.revealAll, me: me ?? s.me, players: [], mode: s.mode, visT: s.visT,
  };
  G.rand = makeRand(G);
  for (const e of G.list) G.ents.set(e.id, e);
  G.players = s.players.map((P) => ({ ...P, vis: unb64(P.vis), explored: unb64(P.explored) }));
  for (const P of G.players) computeFx(G, P);
  return G;
}
