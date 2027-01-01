// 沙沙推塔隊：規則層（不碰畫面）。
// 連線時只有房主跑這份規則，客人只送指令、收畫面快照，所以不用逐位元同步。
// 所有數值都在 data/tuning.json。
import { rng, clamp } from '../../rts/js/util.js';
import { findPath, lineFree } from '../../rts/js/path.js';

export const SKEYS = ['Q', 'W', 'R'];
export const LANES = ['top', 'mid', 'bot'];
const DT_VIS = 0.2;

const d2 = (ax, ay, bx, by) => (ax - bx) * (ax - bx) + (ay - by) * (ay - by);
export const dist = (a, b) => Math.sqrt(d2(a.x, a.y, b.x, b.y));
const lv = (v, l) => (Array.isArray(v) ? v[clamp(l - 1, 0, v.length - 1)] : v);
export { lv as atLevel };

// ================== 地圖 ==================
export function polyLen(pts) { let s = 0; for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return s; }
export function pointAlong(pts, d) {
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], L = Math.hypot(bx - ax, by - ay);
    if (d <= L) { const k = d / L; return [ax + (bx - ax) * k, ay + (by - ay) * k]; }
    d -= L;
  }
  return pts[pts.length - 1].slice();
}
export function distToPoly(pts, x, y) {
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
    const vx = bx - ax, vy = by - ay, L = vx * vx + vy * vy;
    const k = clamp(((x - ax) * vx + (y - ay) * vy) / L, 0, 1);
    const dd = d2(x, y, ax + vx * k, ay + vy * k);
    if (dd < best) best = dd;
  }
  return Math.sqrt(best);
}
export const isRiver = (x, y) => Math.abs(y - x) < 150 && x > 120 && x < 3480;
export function lanePts(T, lane, team) { const p = T.lanes[lane].pts; return team === 0 ? p : p.slice().reverse(); }

export function buildMap(T) {
  const S = T.world.size, C = T.world.cell, N = Math.ceil(S / C);
  const R = rng(T.world.seed);
  const obs = [];
  const camps = T.neutral.camps;
  const bases = T.teams.map((t) => t.base);
  const lanes = LANES.map((l) => T.lanes[l].pts);
  const okSpot = (x, y, r) => {
    if (x < 90 || y < 90 || x > S - 90 || y > S - 90) return true; // 邊界樹牆，可以放
    for (const p of lanes) if (distToPoly(p, x, y) < 200 + r) return false;
    for (const b of bases) if (Math.hypot(x - b[0], y - b[1]) < 640) return false;
    for (const c of camps) if (Math.hypot(x - c.x, y - c.y) < 250 + r) return false;
    if (Math.abs(y - x) < 190 + r) return false; // 小溪兩岸留路
    for (const o of obs) if (Math.hypot(x - o.x, y - o.y) < o.r + r + 70) return false;
    return true;
  };
  // 森林：叢林區放樹叢、岩石、仙人掌
  for (let tries = 0; tries < 2600 && obs.length < 150; tries++) {
    const x = 160 + R() * (S - 320), y = 160 + R() * (S - 320);
    const r = 42 + R() * 42;
    if (!okSpot(x, y, r)) continue;
    const k = R();
    obs.push({ x, y, r, kind: k < 0.55 ? 'tree' : k < 0.8 ? 'rock' : 'cactus', v: R() });
  }
  // 四邊的樹牆
  for (let i = 0; i < S; i += 110) {
    for (const [x, y] of [[i, 30], [i, S - 30], [30, i], [S - 30, i]]) if (T.teams.every((t) => Math.hypot(x - t.fountain[0], y - t.fountain[1]) > 420)) obs.push({ x: x + (R() - 0.5) * 30, y: y + (R() - 0.5) * 30, r: 70, kind: 'tree', v: R(), edge: true });
  }
  const blocked = new Uint8Array(N * N);
  for (const o of obs) {
    const rr = o.r * 0.82;
    const x0 = Math.floor((o.x - rr) / C), x1 = Math.floor((o.x + rr) / C), y0 = Math.floor((o.y - rr) / C), y1 = Math.floor((o.y + rr) / C);
    for (let ty = Math.max(0, y0); ty <= Math.min(N - 1, y1); ty++) for (let tx = Math.max(0, x0); tx <= Math.min(N - 1, x1); tx++) {
      const cx = (tx + 0.5) * C, cy = (ty + 0.5) * C;
      if (d2(cx, cy, o.x, o.y) < rr * rr) blocked[ty * N + tx] = 1;
    }
  }
  return { S, C, N, obs, blocked };
}

// ================== 建立一場遊戲 ==================
// slots: [{ team, hero, ctrl: 'human'|'bot'|'remote', name }]
export function createGame(T, opts = {}) {
  const map = buildMap(T);
  const G = {
    T, map, t: 0, nextId: 1, ents: [], byId: new Map(), events: [], over: false, winner: -1,
    rand: rng(opts.seed || 12345), diff: opts.diff || 'normal', teams: [0, 1].map(() => ({ kills: 0, reinfCd: 0, reinf: { top: 0, mid: 0, bot: 0 } })),
    waveN: 0, spawnQ: [], nextWave: T.creeps.firstWave, vis: [new Set(), new Set()], visT: 0, camps: [], streak: new Map(), firstBlood: false,
    opts,
  };
  // 建築
  for (let team = 0; team < 2; team++) {
    const [bx, by] = T.teams[team].base;
    add(G, { kind: 'core', team, x: bx, y: by, r: 95, hp: T.towers.core.hp, maxHp: T.towers.core.hp, armor: T.towers.core.armor, name: T.towers.core.name });
    for (const lane of LANES) {
      const pts = lanePts(T, lane, team), L = polyLen(pts);
      for (const tier of ['t1', 't2']) {
        const d = T.towers[tier];
        let [x, y] = pointAlong(pts, L * d.at);
        // 塔放在路邊一點點，不擋路
        const [nx, ny] = pointAlong(pts, L * d.at + 30); const vx = nx - x, vy = ny - y, vl = Math.hypot(vx, vy) || 1;
        x += (-vy / vl) * 70 * (team ? -1 : 1); y += (vx / vl) * 70 * (team ? -1 : 1);
        add(G, { kind: 'tower', tier, lane, team, x, y, r: 55, hp: d.hp, maxHp: d.hp, armor: d.armor, atk: d.atk, cd: d.cd, range: d.range, atkT: 0, name: d.name, target: 0 });
      }
    }
  }
  // 野怪營地
  T.neutral.camps.forEach((c, i) => G.camps.push({ i, x: c.x, y: c.y, kind: c.kind, ids: [], respawnAt: 30, foes: new Map(), pat: 1, back: false, hitT: 0 }));
  // 英雄
  const slots = opts.slots || defaultSlots(T, opts.hero || 'sasa');
  G.heroes = slots.map((s, i) => spawnHero(G, s, i));
  G.me = G.heroes.find((h) => h.ctrl === 'human') || G.heroes[0];
  updateVision(G);
  return G;
}

export function defaultSlots(T, myHero, n = 5) {
  const all = Object.keys(T.heroes);
  const rest = all.filter((k) => k !== myHero);
  const R = rng((Date.now() & 0xffff) + 7);
  for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
  const slots = [{ team: 0, hero: myHero, ctrl: 'human' }];
  for (let i = 0; i < n - 1; i++) slots.push({ team: 0, hero: rest[i], ctrl: 'bot' });
  for (let i = 0; i < n; i++) slots.push({ team: 1, hero: rest[(n - 1 + i) % rest.length], ctrl: 'bot' });
  return slots;
}

function add(G, e) {
  e.id = G.nextId++; e.dead = false; e.dmgBy = e.dmgBy || null;
  G.ents.push(e); G.byId.set(e.id, e);
  return e;
}
export function get(G, id) { const e = G.byId.get(id); return e && !e.dead ? e : null; }

function spawnHero(G, s, i) {
  const T = G.T, d = T.heroes[s.hero];
  const [fx, fy] = T.teams[s.team].fountain;
  const h = add(G, {
    kind: 'hero', key: s.hero, name: d.name, team: s.team, ctrl: s.ctrl, pname: s.name || '', slot: i,
    x: fx + (s.team ? -1 : 1) * (60 + (i % 5) * 40), y: fy + (s.team ? 1 : -1) * (60 + (i % 5) * 30), r: d.r,
    level: 1, xp: 0, gold: T.hero.startGold, items: [], stash: [], skills: { Q: 0, W: 0, R: 0 }, pts: 1, cdT: { Q: 0, W: 0, R: 0 },
    kills: 0, deaths: 0, assists: 0, lh: 0, dmgDone: 0, atkT: 0, wind: 0, target: 0, order: null, path: [], joy: null,
    stunT: 0, rootT: 0, slows: [], buffs: [], shield: 0, shieldT: 0, respawnT: 0, recallT: 0, hits: 0, nextHit: 0, combo: null, dash: null,
    pending: null, face: s.team ? -1 : 1, moving: false, calmT: 0, lane: s.lane || null, hotT: 0,
  });
  recalc(G, h); h.hp = h.maxHp; h.mp = h.maxMp;
  return h;
}

// ================== 能力值 ==================
export function itemDef(G, id) { return G.T.items[id]; }
export function recalc(G, h) {
  const T = G.T, d = T.heroes[h.key], P = T.hero.statPerLv, L = h.level - 1;
  let hp = d.hp + P.hp * L, mp = d.mp + P.mp * L, atk = d.atk + P.atk * L, armor = d.armor + P.armor * L;
  let speed = d.speed, as = 0, mpRegen = T.hero.mpRegen, hpRegen = T.hero.hpRegen, lifesteal = 0, reflect = 0, crit = 0, critMul = 1, cdr = d.passive.cdr || 0, spell = 0, sight = T.hero.sight + (d.passive.sight || 0);
  if (h.level >= 12) { hp += T.hero.bonusLv12.hp; atk += T.hero.bonusLv12.atk; }
  for (const it of h.items) {
    const I = T.items[it.id]; if (!I) continue;
    hp += I.hp || 0; mp += I.mp || 0; atk += I.atk || 0; armor += I.armor || 0; speed += I.speed || 0; as += I.as || 0;
    mpRegen += I.mpRegen || 0; hpRegen += I.hpRegen || 0; lifesteal += I.lifesteal || 0; reflect += I.reflect || 0;
    if (I.crit) { crit = Math.max(crit, I.crit); critMul = Math.max(critMul, I.critMul); }
    cdr += I.cdr || 0; spell += I.spell || 0;
  }
  const oldMax = h.maxHp || hp, oldMp = h.maxMp || mp;
  Object.assign(h, { maxHp: hp, maxMp: mp, atk, armor, baseSpeed: speed, as, mpRegen, hpRegen, lifesteal, reflectI: reflect, crit, critMul, cdr: Math.min(0.4, cdr), spell, sight, range: d.range, cd: d.cd });
  if (h.hp != null) { h.hp = Math.min(hp, h.hp + Math.max(0, hp - oldMax)); h.mp = Math.min(mp, h.mp + Math.max(0, mp - oldMp)); }
}
const buffSum = (u, k) => { let s = 0; for (const b of u.buffs || []) s += b[k] || 0; return s; };
const hasBuff = (u, k) => (u.buffs || []).some((b) => b[k]);
export function armorOf(u) { return (u.armor || 0) + buffSum(u, 'armor'); }
export function speedOf(G, u) {
  let s = u.kind === 'hero' ? u.baseSpeed : u.speed;
  if (u.kind === 'hero') {
    s *= 1 + buffSum(u, 'speed');
    const d = G.T.heroes[u.key];
    if (d.passive.calmSpeed && u.calmT >= d.passive.calmTime) s *= 1 + d.passive.calmSpeed;
  }
  if (!hasBuff(u, 'unslow')) { let m = 0; for (const sl of u.slows || []) if (sl.until > G.t) m = Math.max(m, sl.amt); s *= 1 - m; }
  return s;
}
export function atkInterval(G, u) {
  if (u.kind !== 'hero') return u.cd;
  let as = u.as;
  const p = G.T.heroes[u.key].passive;
  if (p.lowHp && u.hp < u.maxHp * p.lowHp) as += p.lowHpAs;
  return u.cd / (1 + as);
}
export const isStunned = (G, u) => u.stunT > 0;
export function invisible(u) { return u.kind === 'hero' && hasBuff(u, 'invis'); }
function cdOf(G, h, k) { return lv(G.T.heroes[h.key][k].cd, h.skills[k]) * (1 - h.cdr); }

// ================== 視野 ==================
export function updateVision(G) {
  for (let team = 0; team < 2; team++) {
    const V = G.vis[team]; V.clear();
    const eyes = [];
    for (const e of G.ents) {
      if (e.dead || e.team !== team) continue;
      if (e.kind === 'hero') { if (e.respawnT <= 0) eyes.push([e.x, e.y, e.sight]); } else if (e.kind === 'creep') eyes.push([e.x, e.y, G.T.creeps[e.type].sight]);
      else if (e.kind === 'tower') eyes.push([e.x, e.y, 900]);
      else if (e.kind === 'core') eyes.push([e.x, e.y, 1000]);
    }
    const [fx, fy] = G.T.teams[team].fountain; eyes.push([fx, fy, 900]);
    G.eyes = G.eyes || [[], []]; G.eyes[team] = eyes;
    for (const e of G.ents) {
      if (e.dead) continue;
      if (e.team === team || e.kind === 'tower' || e.kind === 'core') { V.add(e.id); continue; }
      if (invisible(e)) continue;
      for (const [x, y, r] of eyes) if (d2(x, y, e.x, e.y) < r * r) { V.add(e.id); break; }
    }
  }
}
export const canSee = (G, team, e) => e && G.vis[team].has(e.id);

// ================== 移動 ==================
export function blockedAt(G, x, y) {
  const { C, N, blocked } = G.map; const tx = Math.floor(x / C), ty = Math.floor(y / C);
  return tx < 0 || ty < 0 || tx >= N || ty >= N || !!blocked[ty * N + tx];
}
function tryMove(G, u, nx, ny) {
  if (!blockedAt(G, nx, ny)) { u.x = nx; u.y = ny; return true; }
  if (!blockedAt(G, nx, u.y)) { u.x = nx; return true; }
  if (!blockedAt(G, u.x, ny)) { u.y = ny; return true; }
  return false;
}
function planPath(G, u, x, y) {
  const { C, N, blocked } = G.map;
  if (lineFree(blocked, N, C, u.x, u.y, x, y, 14)) { u.path = [[x, y]]; return; }
  const sx = clamp(Math.floor(u.x / C), 0, N - 1), sy = clamp(Math.floor(u.y / C), 0, N - 1);
  let gx = clamp(Math.floor(x / C), 0, N - 1), gy = clamp(Math.floor(y / C), 0, N - 1);
  const cells = findPath(blocked, N, sx, sy, new Set([gy * N + gx]), gx, gy, 5000);
  const raw = cells.map((i) => [(i % N + 0.5) * C, (((i / N) | 0) + 0.5) * C]);
  if (!blockedAt(G, x, y)) raw.push([x, y]);
  // 拉直
  const out = []; let ax = u.x, ay = u.y, i = 0;
  while (i < raw.length) {
    let j = raw.length - 1;
    while (j > i && !lineFree(blocked, N, C, ax, ay, raw[j][0], raw[j][1], 14)) j--;
    out.push(raw[j]); [ax, ay] = raw[j]; i = j + 1;
  }
  u.path = out.length ? out : [[x, y]]; // 找不到路（目標在樹裡）就直直走，撞到會停
}
// 往某點走一步；回傳是否已到
function stepToward(G, u, x, y, dt, stopDist = 8) {
  if (u.rootT > 0 || u.stunT > 0) return false;
  const key = ((x / 40) | 0) + ',' + ((y / 40) | 0);
  if (u.pathKey !== key || !u.path || !u.path.length) { u.pathKey = key; if (u.kind === 'hero' || u.kind === 'neutral') planPath(G, u, x, y); else u.path = [[x, y]]; }
  let [wx, wy] = u.path[0];
  let dx = wx - u.x, dy = wy - u.y, dd = Math.hypot(dx, dy);
  if (u.path.length === 1) { const fd = Math.hypot(x - u.x, y - u.y); if (fd <= stopDist) { u.moving = false; return true; } }
  if (dd < 12 && u.path.length > 1) { u.path.shift(); [wx, wy] = u.path[0]; dx = wx - u.x; dy = wy - u.y; dd = Math.hypot(dx, dy); }
  const sp = speedOf(G, u) * dt;
  const k = Math.min(1, sp / (dd || 1));
  const ok = tryMove(G, u, u.x + dx * k, u.y + dy * k);
  if (!ok) u.pathKey = '';
  if (Math.abs(dx) > 2) u.face = dx > 0 ? 1 : -1;
  u.moving = true;
  return false;
}

// ================== 傷害 ==================
function protectedBuilding(G, e) {
  if (e.kind === 'tower' && e.tier === 't2') return G.ents.some((o) => !o.dead && o.kind === 'tower' && o.team === e.team && o.lane === e.lane && o.tier === 't1');
  if (e.kind === 'core') return !G.teams[e.team].lostT2;
  return false;
}
export { protectedBuilding };
const heroOf = (G, src) => (src ? (src.kind === 'hero' ? src : src.owner ? get(G, src.owner) || G.byId.get(src.owner) : null) : null);

export function damage(G, src, tgt, amt, kind = 'atk', opts = {}) {
  if (!tgt || tgt.dead || amt <= 0) return 0;
  if (tgt.kind === 'hero' && tgt.respawnT > 0) return 0;
  if ((tgt.kind === 'tower' || tgt.kind === 'core') && protectedBuilding(G, tgt)) { G.events.push({ e: 'immune', id: tgt.id, x: tgt.x, y: tgt.y }); return 0; }
  const sh = heroOf(G, src);
  // 沙堡防偷拆：英雄打塔時，旁邊沒有自己的小兵幫忙扛，只打得出 40%
  if (sh && kind !== 'pure' && (tgt.kind === 'tower' || tgt.kind === 'core') && !G.ents.some((c) => !c.dead && c.kind === 'creep' && c.team === sh.team && d2(c.x, c.y, tgt.x, tgt.y) < 700 * 700)) amt *= G.T.towers.noCreepMul;
  if (kind === 'atk') { const a = armorOf(tgt); amt *= a >= 0 ? 1 - (0.06 * a) / (1 + 0.06 * a) : 1.05; }
  if (kind === 'spell' && sh) amt *= 1 + (sh.spell || 0);
  if (sh && sh.team !== tgt.team && sh.ctrl === 'bot' && sh.kind === 'hero') amt *= G.T.ai[(sh.ai && sh.ai.diff) || G.diff].dmg;
  amt *= 1 - Math.min(0.8, buffSum(tgt, 'dr'));
  if (tgt.shield > 0) { const a = Math.min(tgt.shield, amt); tgt.shield -= a; amt -= a; }
  amt = Math.max(0, amt);
  tgt.hp -= amt;
  if (tgt.kind === 'hero') { tgt.calmT = 0; if (tgt.recallT > 0) { tgt.recallT = 0; G.events.push({ e: 'recallStop', id: tgt.id }); } }
  if (sh) {
    sh.dmgDone += amt;
    if (tgt.kind === 'hero') { tgt.dmgBy = tgt.dmgBy || new Map(); tgt.dmgBy.set(sh.id, G.t); sh.hotT = G.t; if (kind === 'atk' || opts.targeted) callForHelp(G, sh, tgt); }
    if (kind === 'atk' && sh.lifesteal) sh.hp = Math.min(sh.maxHp, sh.hp + amt * sh.lifesteal);
    if (kind === 'spell' && G.T.heroes[sh.key].passive.manaOnHit && opts.skill) sh.mp = Math.min(sh.maxMp, sh.mp + G.T.heroes[sh.key].passive.manaOnHit);
  }
  // 反彈
  if (kind === 'atk' && src && src.kind !== 'proj' && !opts.noReflect && tgt.kind === 'hero') {
    const rf = (tgt.reflectI || 0) + buffSum(tgt, 'reflect');
    if (rf > 0 && !src.dead && (src.kind === 'hero' || src.kind === 'creep' || src.kind === 'neutral')) damage(G, tgt, src, amt * rf, 'pure', { noReflect: true });
  } else if (kind === 'atk' && opts.reflectFrom && tgt.kind === 'hero') {
    const rf = (tgt.reflectI || 0) + buffSum(tgt, 'reflect'), real = get(G, opts.reflectFrom);
    if (rf > 0 && real) damage(G, tgt, real, amt * rf, 'pure', { noReflect: true });
  }
  if (amt >= 1) G.events.push({ e: 'hit', id: tgt.id, amt: Math.round(amt), crit: !!opts.crit, spell: kind === 'spell', x: tgt.x, y: tgt.y, by: sh ? sh.id : 0, team: tgt.team });
  // 中立怪：被打就反擊
  if (tgt.kind === 'neutral' && sh) provoke(G, tgt, sh);
  if (tgt.kind === 'creep' && sh && sh.team !== tgt.team) tgt.lastHeroHit = G.t;
  if (tgt.hp <= 0) kill(G, tgt, src);
  return amt;
}

function shareXp(G, team, x, y, amt) {
  const near = G.heroes.filter((h) => h.team === team && h.respawnT <= 0 && d2(h.x, h.y, x, y) < G.T.hero.xpRange ** 2);
  if (!near.length) return;
  for (const h of near) addXp(G, h, amt / near.length * (near.length > 1 ? 1.15 : 1));
}
export function addXp(G, h, amt) {
  const tab = G.T.hero.xpTable; h.xp += amt;
  while (h.level < tab.length && h.xp >= tab[h.level]) {
    h.level++; h.pts++; recalc(G, h);
    G.events.push({ e: 'lvl', id: h.id, lv: h.level, x: h.x, y: h.y });
  }
}
function giveGold(G, h, amt, x, y) { if (!h || amt <= 0) return; h.gold += amt; G.events.push({ e: 'gold', id: h.id, amt: Math.round(amt), x, y }); }

function kill(G, v, src) {
  if (v.dead) return;
  const T = G.T, killer = heroOf(G, src);
  if (v.kind === 'hero') {
    v.hp = 0; v.deaths++; v.respawnT = T.hero.respawnBase + T.hero.respawnPerLv * v.level; v.buffs = []; v.slows = []; v.stunT = 0; v.rootT = 0; v.dash = null; v.combo = null; v.casting = null; v.castQ = null; v.order = null; v.recallT = 0; v.shield = 0;
    const killTeam = 1 - v.team;
    G.teams[killTeam].kills++;
    const assists = [];
    if (v.dmgBy) for (const [id, t] of v.dmgBy) if (G.t - t < 10 && (!killer || id !== killer.id)) { const a = G.byId.get(id); if (a && a.team !== v.team) assists.push(a); }
    v.dmgBy = null;
    let streak = 0;
    if (killer && killer.team !== v.team) {
      killer.kills++; streak = (G.streak.get(killer.id) || 0) + 1; G.streak.set(killer.id, streak);
      giveGold(G, killer, T.hero.killGold + T.hero.killGoldPerLv * v.level + Math.min(300, (G.streak.get(v.id) || 0) * 50), v.x, v.y);
    }
    G.streak.set(v.id, 0);
    for (const a of assists) { a.assists++; giveGold(G, a, T.hero.assistGold, v.x, v.y); }
    shareXp(G, killTeam, v.x, v.y, T.hero.killXp + T.hero.killXpPerLv * v.level);
    const first = !G.firstBlood && !!killer; if (first) G.firstBlood = true;
    G.events.push({ e: 'kill', victim: v.id, killer: killer ? killer.id : 0, by: src && !killer ? src.kind : '', streak, first, assists: assists.map((a) => a.id), x: v.x, y: v.y });
    return; // 英雄不移除，等復活
  }
  v.dead = true; v.hp = 0;
  if (v.kind === 'creep' || v.kind === 'neutral') {
    const def = v.kind === 'creep' ? T.creeps[v.type] : T.neutral[v.type];
    if (killer && killer.team !== v.team) {
      const extra = T.heroes[killer.key].passive.lastHitGold || 0;
      giveGold(G, killer, def.gold * (v.kind === 'creep' ? 1 + G.waveN * 0.004 : 1) + extra, v.x, v.y); killer.lh++;
    }
    if (v.kind === 'creep') shareXp(G, 1 - v.team, v.x, v.y, def.xp);
    else if (killer) shareXp(G, killer.team, v.x, v.y, def.xp);
    G.events.push({ e: 'die', id: v.id, kind: v.kind, type: v.type, team: v.team, x: v.x, y: v.y });
  } else if (v.kind === 'tower') {
    const team = 1 - v.team;
    if (v.tier === 't2') G.teams[v.team].lostT2 = (G.teams[v.team].lostT2 || 0) + 1;
    for (const h of G.heroes) if (h.team === team) giveGold(G, h, T.towers.goldTeam, h.x, h.y);
    if (killer && killer.team === team) giveGold(G, killer, T.towers.goldLast, v.x, v.y);
    G.events.push({ e: 'tower', id: v.id, team: v.team, lane: v.lane, tier: v.tier, x: v.x, y: v.y, killer: killer ? killer.id : 0 });
  } else if (v.kind === 'core') {
    G.events.push({ e: 'core', id: v.id, team: v.team, x: v.x, y: v.y });
    G.over = true; G.winner = 1 - v.team; G.endT = G.t;
  }
}
export function hurt(G, e, amt) { return damage(G, null, e, amt, 'pure'); }

function heal(G, u, amt) { if (!u || u.dead || amt <= 0) return; const b = u.hp; u.hp = Math.min(u.maxHp, u.hp + amt); if (u.hp - b >= 1) G.events.push({ e: 'heal', id: u.id, amt: Math.round(u.hp - b), x: u.x, y: u.y }); }
function stun(G, u, t) { if (u.kind === 'tower' || u.kind === 'core') return; u.stunT = Math.max(u.stunT, t); u.wind = 0; if (u.kind === 'hero') { u.recallT = 0; if (u.dash) u.dash = null; } G.events.push({ e: 'stun', id: u.id, t }); }
function slow(G, u, amt, t) { u.slows = (u.slows || []).filter((s) => s.until > G.t); u.slows.push({ amt, until: G.t + t }); }

// ================== 小兵、野怪 ==================
function spawnCreep(G, team, lane, type, n = 0) {
  const T = G.T, d = T.creeps[type], pts = lanePts(T, lane, team);
  const grow = 1 + T.creeps.growPerMin * (G.t / 60);
  // 走路時左右錯開一點點，排成隊伍又不會疊在一起
  const off = (n % 2 ? 1 : -1) * (type === 'heavy' ? 0 : type === 'ranged' ? 16 : 24);
  const [x, y] = pointAlong(pts, 230);
  return add(G, { kind: 'creep', type, team, lane, off, x, y, r: d.r, hp: d.hp * grow, maxHp: d.hp * grow, atk: d.atk * grow, cd: d.cd, range: d.range, speed: d.speed, armor: d.armor, atkT: 0.3 + G.rand() * 0.3, wind: 0, target: 0, stunT: 0, rootT: 0, slows: [], buffs: [], face: team ? -1 : 1, thinkT: G.rand() * 0.2, prio: 9, stuckT: 0, skip: 0, skipT: 0, help: 0, helpT: 0 });
}
function spawnWave(G) {
  const T = G.T, C = T.creeps; G.waveN++;
  for (let team = 0; team < 2; team++) for (const lane of LANES) {
    const list = C.wave.slice();
    if (G.waveN % C.heavyEvery === 0) list.push('heavy');
    const r = G.teams[team].reinf[lane]; for (let i = 0; i < r; i++) list.push('heavy');
    G.teams[team].reinf[lane] = 0;
    // 一隻接一隻走出來：近戰在前、大塊頭在中間、遠程在後面，走到前線就是一條隊伍
    const rank = { melee: 0, heavy: 1, ranged: 2 };
    list.sort((a, b) => rank[a] - rank[b]).forEach((ty, i) => G.spawnQ.push({ at: G.t + i * (C.spawnGap || 0), team, lane, ty, i }));
  }
  G.events.push({ e: 'wave', n: G.waveN });
}
function spawnCamp(G, c) {
  const T = G.T; c.ids = []; c.foes = new Map(); c.pat = 1; c.back = false; c.hitT = 0;
  for (const g of T.neutral[c.kind]) for (let i = 0; i < g.n; i++) {
    const d = T.neutral[g.u], a = (i / g.n) * Math.PI * 2 + c.i, rr = g.n > 1 ? 55 : 0;
    const e = add(G, { kind: 'neutral', type: g.u, team: 2, camp: c.i, hx: c.x + Math.cos(a) * rr, hy: c.y + Math.sin(a) * rr, x: c.x + Math.cos(a) * rr, y: c.y + Math.sin(a) * rr, r: d.r, hp: d.hp, maxHp: d.hp, atk: d.atk, cd: d.cd, range: d.range, speed: d.speed, armor: d.armor, atkT: 0, wind: 0, target: 0, aggro: 0, stunT: 0, rootT: 0, slows: [], buffs: [], face: 1 });
    c.ids.push(e.id);
  }
}

// ================== 攻擊 ==================
export function attackRange(G, u, t) { return u.range + u.r + (t ? t.r : 0); }
export function isEnemy(a, b) { return a.team !== b.team; }
export function targetable(G, u, t) {
  if (!t || t.dead) return false;
  if (t.kind === 'hero' && (t.respawnT > 0)) return false;
  if (t.kind === 'proj' || t.kind === 'courier') return false;
  if (u.team === 2 || t.team === 2) return true;
  return t.team !== u.team && canSee(G, u.team, t);
}
function doAttack(G, u, t, dt) {
  // 回傳 true 表示在攻擊範圍內（不用再走）
  const R = attackRange(G, u, t);
  const dd = Math.sqrt(d2(u.x, u.y, t.x, t.y));
  if (u.wind > 0) {
    u.wind -= dt;
    if (u.wind <= 0) {
      if (dd <= R + 80) fireAt(G, u, t);
      u.atkT = atkInterval(G, u);
    }
    return true;
  }
  if (dd > R) return false;
  if (Math.abs(t.x - u.x) > 2) u.face = t.x > u.x ? 1 : -1;
  if (u.atkT <= 0 && u.stunT <= 0) { u.wind = Math.max(0.12, atkInterval(G, u) * 0.28); u.windT = u.wind; u.windTarget = t.id; G.events.push({ e: 'swing', id: u.id, tgt: t.id, w: +u.wind.toFixed(2) }); }
  return true;
}
function fireAt(G, u, t) {
  u.hitOn = t.id; u.hitAt = G.t; // 小兵 AI 用：誰正在打誰
  let amt = u.atk, crit = false, extra = 0;
  if (u.kind === 'hero') {
    // 隱身打出第一下
    const inv = u.buffs.find((b) => b.invis);
    if (inv) { extra += inv.bonusHit || 0; u.buffs = u.buffs.filter((b) => b !== inv); }
    if (u.nextHit) { amt *= 1 + u.nextHit; u.nextHit = 0; }
    const p = G.T.heroes[u.key].passive;
    u.hits++;
    if (p.critEvery && u.hits % p.critEvery === 0) { amt *= p.critMul; crit = true; }
    else if (p.critChance && G.rand() < p.critChance) { amt *= p.critMul; crit = true; }
    else if (u.crit && G.rand() < u.crit) { amt *= u.critMul; crit = true; }
    if (p.vsBuilding && (t.kind === 'tower' || t.kind === 'core')) amt *= p.vsBuilding;
  } else if (u.kind === 'creep' && G.T.creeps[u.type].vsBuilding && (t.kind === 'tower' || t.kind === 'core')) amt *= G.T.creeps[u.type].vsBuilding;
  const d = u.kind === 'hero' ? G.T.heroes[u.key] : u.kind === 'creep' ? G.T.creeps[u.type] : u.kind === 'neutral' ? G.T.neutral[u.type] : null;
  const projSpeed = u.kind === 'tower' ? 1100 : u.kind === 'fountain' ? 1400 : d && d.proj;
  if (projSpeed) {
    add(G, { kind: 'proj', pk: 'homing', team: u.team, owner: u.kind === 'hero' ? u.id : 0, src: u.id, srcKind: u.kind, x: u.x, y: u.y - (u.kind === 'tower' ? 90 : 30), r: 0, tgt: t.id, speed: projSpeed, amt, extra, crit, shot: d && d.shot ? d.shot : u.kind === 'tower' ? 'tower' : u.kind === 'creep' ? 'pebble' : 'spore', hp: 1, maxHp: 1 });
  } else {
    damage(G, u, t, amt, 'atk', { crit });
    if (extra) damage(G, u, t, extra, 'spell');
  }
  G.events.push({ e: 'atk', id: u.id, tgt: t.id, ranged: !!projSpeed });
}

// ================== 指令 ==================
export function applyCmd(G, c) {
  const h = get(G, c.h) || G.byId.get(c.h);
  if (!h || h.kind !== 'hero' || G.over) return;
  if (c.c === 'learn') return learn(G, h, c.k);
  if (c.c === 'buy') return buy(G, h, c.i);
  if (c.c === 'use') return useItem(G, h, c.s | 0);
  if (c.c === 'reinf') return reinforce(G, h, c.lane);
  if (h.respawnT > 0) return;
  const cancelRecall = () => { if (h.recallT > 0) { h.recallT = 0; G.events.push({ e: 'recallStop', id: h.id }); } };
  switch (c.c) {
    case 'move': cancelRecall(); h.order = { t: 'move', x: c.x, y: c.y }; h.pending = null; h.joy = null; h.pathKey = ''; break;
    case 'amove': cancelRecall(); h.order = { t: 'amove', x: c.x, y: c.y }; h.pending = null; h.joy = null; h.pathKey = ''; break;
    case 'attack': { const t = get(G, c.t); if (t && targetable(G, h, t)) { cancelRecall(); h.order = { t: 'attack', id: t.id }; h.pending = null; h.pathKey = ''; } break; }
    case 'smart': { const t = smartTarget(G, h); if (t) { cancelRecall(); h.order = { t: 'attack', id: t.id, smart: true }; h.pending = null; } else G.events.push({ e: 'err', id: h.id, why: 'noTarget' }); break; }
    case 'stop': h.order = null; h.pending = null; h.joy = null; h.wind = 0; break;
    case 'joy': { const l = Math.hypot(c.x, c.y); if (l > 0.15) { cancelRecall(); h.joy = [c.x / l, c.y / l]; h.order = null; h.pending = null; } else h.joy = null; break; }
    case 'cast': cast(G, h, c.k, c.x, c.y, c.t | 0); break;
    case 'recall': if (h.recallT <= 0) { h.recallT = G.T.hero.recall; h.order = null; h.joy = null; G.events.push({ e: 'recall', id: h.id }); } break;
  }
}
export function smartTarget(G, h) {
  const R = h.range + 260;
  let best = null, bs = -1e9;
  for (const e of G.ents) {
    if (e.dead || !targetable(G, h, e) || e.kind === 'proj') continue;
    const dd = Math.sqrt(d2(h.x, h.y, e.x, e.y));
    if (dd > Math.max(R, 760)) continue;
    let s = -dd;
    const myHit = h.atk * (1 - (0.06 * armorOf(e)) / (1 + 0.06 * armorOf(e)));
    if ((e.kind === 'creep' || e.kind === 'neutral') && e.hp <= myHit * 1.05) s += 900; // 能補刀優先
    else if (e.kind === 'hero') s += dd < R + 120 ? 600 : 150;
    else if ((e.kind === 'tower' || e.kind === 'core') && !protectedBuilding(G, e)) s += 200;
    if (s > bs) { bs = s; best = e; }
  }
  return best;
}

export function learn(G, h, k) {
  if (h.pts <= 0 || !SKEYS.includes(k)) return false;
  const max = k === 'R' ? 3 : 4, cur = h.skills[k];
  if (cur >= max) return false;
  if (k === 'R' && h.level < [6, 9, 12][cur]) return false;
  if (k !== 'R' && h.level < cur * 2 + 1) return false; // 1、3、5、7 級才能點到 1～4 級
  h.skills[k]++; h.pts--; G.events.push({ e: 'learn', id: h.id, k });
  return true;
}
export function canLearn(G, h, k) {
  if (h.pts <= 0) return false;
  const cur = h.skills[k];
  if (k === 'R') return cur < 3 && h.level >= [6, 9, 12][cur];
  return cur < 4 && h.level >= cur * 2 + 1;
}
export function whyCant(G, h, k) {
  const L = h.skills[k];
  if (!L) return 'unlearned';
  if (h.respawnT > 0) return 'dead';
  if (h.stunT > 0) return 'stunned';
  if (h.cdT[k] > 0) return 'cd';
  const d = G.T.heroes[h.key][k];
  if (h.mp < lv(d.mp, L)) return 'mana';
  return '';
}

// 施放技能（x, y：瞄準點；tid：點到的單位）
export function cast(G, h, k, x, y, tid) {
  const why = whyCant(G, h, k);
  // 上一招還在起手：先記著，出手後馬上接（連按才順）
  if (h.casting && !why) { h.castQ = { k, x, y, tid }; return true; }
  if (why) { G.events.push({ e: 'err', id: h.id, why, k }); return false; }
  const L = h.skills[k], d = G.T.heroes[h.key][k];
  const R = d.range || 0;
  let dx = x - h.x, dy = y - h.y, dl = Math.hypot(dx, dy);
  if (dl < 1) { dx = h.face; dy = 0; dl = 1; }
  const ux = dx / dl, uy = dy / dl;
  // 指定單位的技能：太遠就先走過去
  if (d.type === 'target') {
    let t = get(G, tid);
    if (!t || !isEnemyUnit(G, h, t)) t = pickNear(G, h, x, y, (R || 200) + 300, true);
    if (!t) { G.events.push({ e: 'err', id: h.id, why: 'noTarget', k }); return false; }
    if (Math.sqrt(d2(h.x, h.y, t.x, t.y)) > R + h.r + t.r + 10) { h.pending = { k, tid: t.id }; h.order = { t: 'attack', id: t.id }; return true; }
    return doCast(G, h, k, L, d, t.x, t.y, t);
  }
  let px = x, py = y;
  if (R && dl > R) { px = h.x + ux * R; py = h.y + uy * R; }
  return doCast(G, h, k, L, d, px, py, null, ux, uy);
}
function isEnemyUnit(G, h, t) { return t.team !== h.team && t.kind !== 'proj' && t.kind !== 'courier' && t.kind !== 'tower' && t.kind !== 'core' && targetable(G, h, t); }
function pickNear(G, h, x, y, R, heroFirst) {
  let best = null, bs = Infinity;
  for (const e of G.ents) {
    if (e.dead || !isEnemyUnit(G, h, e)) continue;
    const dd = Math.sqrt(d2(h.x, h.y, e.x, e.y));
    if (dd > R) continue;
    const s = Math.sqrt(d2(x, y, e.x, e.y)) + (heroFirst && e.kind !== 'hero' ? 600 : 0);
    if (s < bs) { bs = s; best = e; }
  }
  return best;
}
function enemiesIn(G, team, x, y, r) {
  const out = [];
  for (const e of G.ents) {
    if (e.dead || e.team === team || e.kind === 'proj' || e.kind === 'courier' || e.kind === 'tower' || e.kind === 'core') continue;
    if (e.kind === 'hero' && e.respawnT > 0) continue;
    const rr = r + e.r;
    if (d2(x, y, e.x, e.y) < rr * rr) out.push(e);
  }
  return out;
}
export { enemiesIn };
function applyHit(G, h, e, d, L, extra = {}) {
  const dmg = lv(d.dmg, L);
  if (dmg) damage(G, h, e, dmg, 'spell', { skill: true, targeted: !!extra.targeted });
  if (e.dead || (e.kind === 'hero' && e.respawnT > 0)) return;
  if (d.stun) stun(G, e, lv(d.stun, L));
  if (d.slow) slow(G, e, d.slow, d.slowDur || 2);
  if (d.root) { e.rootT = Math.max(e.rootT || 0, lv(d.root, L)); G.events.push({ e: 'root', id: e.id, t: lv(d.root, L) }); }
  if (extra.knock) { const dx = e.x - extra.kx, dy = e.y - extra.ky, l = Math.hypot(dx, dy) || 1; for (let i = 0; i < 6; i++) tryMove(G, e, e.x + (dx / l) * extra.knock / 6, e.y + (dy / l) * extra.knock / 6); }
}
// 起手時間：要丟、要拍地、要抱人的招式先擺動作再出手（數值在 tuning.json 的 hero.castTime）；衝刺、瞬移、強化是馬上生效
export function castTimeOf(T, d, k) {
  const C = T.hero.castTime || {}; const c = C[d.type] || 0;
  return c ? c + (k === 'R' ? C.ultExtra || 0 : 0) : 0;
}
function doCast(G, h, k, L, d, x, y, t, ux = 0, uy = 0) {
  h.mp -= lv(d.mp, L); h.cdT[k] = cdOf(G, h, k); h.pending = null; h.calmT = 0;
  if (h.recallT > 0) h.recallT = 0;
  // 出手會現身
  if (d.type !== 'buff' || !d.invis) h.buffs = h.buffs.filter((b) => !b.invis);
  if (Math.abs(x - h.x) > 4) h.face = x > h.x ? 1 : -1;
  G.events.push({ e: 'cast', id: h.id, k, x, y, type: d.type, hero: h.key, ult: k === 'R', ct: castTimeOf(G.T, d, k) });
  h.wind = 0;
  const ct = castTimeOf(G.T, d, k);
  if (ct > 0) { h.casting = { k, L, x, y, tid: t ? t.id : 0, ux, uy, left: ct }; h.moving = false; return true; }
  return release(G, h, k, L, d, x, y, t, ux, uy);
}
// 起手結束，真的放出來。起手中被暈不會取消（精力已經付了），只有倒下才會
function stepCasting(G, h, dt) {
  const c = h.casting; c.left -= dt; h.moving = false;
  if (c.left > 1e-6) return;
  h.casting = null;
  const d = G.T.heroes[h.key][c.k];
  let t = c.tid ? get(G, c.tid) : null;
  if (d.type === 'target' && (!t || (t.kind === 'hero' && t.respawnT > 0))) {
    t = pickNear(G, h, c.x, c.y, (d.range || 0) + h.r + 30, true);
    if (!t) { h.cdT[c.k] = 0; h.mp = Math.min(h.maxMp, h.mp + lv(d.mp, c.L)); return; } // 目標先倒了：退還
  }
  G.events.push({ e: 'release', id: h.id, k: c.k });
  release(G, h, c.k, c.L, d, t ? t.x : c.x, t ? t.y : c.y, t, c.ux, c.uy);
  const q = h.castQ; h.castQ = null;
  if (q) cast(G, h, q.k, q.x, q.y, q.tid);
}
function release(G, h, k, L, d, x, y, t, ux, uy) {
  switch (d.type) {
    case 'dash': {
      const len = Math.hypot(x - h.x, y - h.y) || 1, vx = (x - h.x) / len, vy = (y - h.y) / len;
      h.dash = { vx, vy, left: Math.max(len, d.range * 0.5), speed: 1500, hit: new Set(), k, L };
      h.order = null; h.wind = 0; // 搖桿不清掉：手指還按著，衝完要繼續跑
      if (d.nextHit) h.nextHit = lv(d.nextHit, L);
      break;
    }
    case 'blink': {
      let bx = x, by = y;
      for (let i = 0; i < 10 && blockedAt(G, bx, by); i++) { bx = h.x + (bx - h.x) * 0.85; by = h.y + (by - h.y) * 0.85; }
      G.events.push({ e: 'blink', id: h.id, x0: h.x, y0: h.y, x: bx, y: by });
      h.x = bx; h.y = by; h.order = null; h.path = [];
      break;
    }
    case 'self_aoe': {
      for (const e of enemiesIn(G, h.team, h.x, h.y, d.radius)) applyHit(G, h, e, d, L);
      G.events.push({ e: 'boom', x: h.x, y: h.y, r: d.radius, hero: h.key, k, team: h.team });
      break;
    }
    case 'point_aoe': {
      add(G, { kind: 'zone', team: h.team, owner: h.id, x, y, r: 0, radius: d.radius, fire: G.t + (d.delay || 0), fired: false, until: G.t + (d.delay || 0) + (d.dotDur || 0) + 0.01, tick: 0, k, L, hero: h.key, hp: 1, maxHp: 1 });
      break;
    }
    case 'line': {
      add(G, { kind: 'proj', pk: 'line', team: h.team, owner: h.id, x: h.x, y: h.y - 20, vx: ux, vy: uy, speed: d.speed, left: d.range, width: d.width, hit: new Set(), k, L, hero: h.key, r: 0, hp: 1, maxHp: 1 });
      break;
    }
    case 'cone': {
      const base = Math.atan2(uy, ux), shared = new Map();
      for (let i = 0; i < d.count; i++) {
        const a = base + (i / (d.count - 1) - 0.5) * d.spread;
        add(G, { kind: 'proj', pk: 'line', team: h.team, owner: h.id, x: h.x, y: h.y - 20, vx: Math.cos(a), vy: Math.sin(a), speed: d.speed * (0.92 + 0.16 * ((i * 7) % 5) / 4), left: d.range, width: 46, hit: new Set(), shared, maxHits: d.maxHits, firstOnly: true, k, L, hero: h.key, r: 0, hp: 1, maxHp: 1, delay: i * 0.035 });
      }
      break;
    }
    case 'buff': {
      const dur = lv(d.dur, L);
      const b = { k, until: G.t + dur, src: h.key };
      if (d.speed) b.speed = d.speed;
      if (d.dr) b.dr = lv(d.dr, L);
      if (d.reflect) b.reflect = lv(d.reflect, L);
      if (d.armor) b.armor = d.armor;
      if (d.unslow) b.unslow = true;
      if (d.invis) { b.invis = true; b.bonusHit = lv(d.bonusHit, L); h.target = 0; if (h.order && h.order.t === 'attack') h.order = null; }
      if (d.heal) b.hot = lv(d.heal, L) / dur;
      if (d.spin) b.aura = { dps: lv(d.spin.dps, L), radius: d.spin.radius, kind: 'spin' };
      if (d.zone) b.aura = { dps: lv(d.zone.dps, L), radius: d.zone.radius, slow: d.zone.slow, kind: 'snow' };
      h.buffs = h.buffs.filter((o) => o.k !== k); h.buffs.push(b);
      break;
    }
    case 'ally_shield': {
      let best = h, bs = h.hp / h.maxHp;
      const pt = get(G, 0);
      void pt;
      for (const a of G.heroes) {
        if (a.team !== h.team || a.respawnT > 0 || d2(a.x, a.y, h.x, h.y) > d.range * d.range) continue;
        const near = d2(a.x, a.y, x, y) < 120 * 120 ? -1 : 0; // 瞄準點附近的隊友優先
        const s = a.hp / a.maxHp + near;
        if (s < bs) { bs = s; best = a; }
      }
      best.shield = Math.max(best.shield, lv(d.shield, L)); best.shieldT = G.t + d.dur;
      G.events.push({ e: 'shield', id: best.id, from: h.id });
      break;
    }
    case 'ally_heal': {
      for (const a of G.heroes) if (a.team === h.team && a.respawnT <= 0 && d2(a.x, a.y, h.x, h.y) < d.radius * d.radius) heal(G, a, lv(d.heal, L));
      G.events.push({ e: 'healAoe', x: h.x, y: h.y, r: d.radius, hero: h.key });
      break;
    }
    case 'target': {
      if (d.blinkTo != null) { // 數值檔寫 0（貼到身邊），不能只看真假，不然永遠不會撲過去
        const a = Math.atan2(h.y - t.y, h.x - t.x), rr = t.r + h.r + 8;
        let bx = t.x + Math.cos(a) * rr, by = t.y + Math.sin(a) * rr;
        if (blockedAt(G, bx, by)) { bx = t.x; by = t.y; }
        G.events.push({ e: 'blink', id: h.id, x0: h.x, y0: h.y, x: bx, y: by }); h.x = bx; h.y = by; h.path = [];
      }
      if (d.hits > 1) { h.combo = { tid: t.id, left: d.hits, next: 0, k, L }; }
      else applyHit(G, h, t, d, L, { targeted: true });
      h.order = { t: 'attack', id: t.id };
      break;
    }
  }
  return true;
}

// ================== 商店 ==================
export function nearShop(G, h) { const [fx, fy] = G.T.teams[h.team].fountain; return h.respawnT > 0 || d2(h.x, h.y, fx, fy) < G.T.fountain.shopRange ** 2; }
const countOf = (list, id) => list.reduce((s, it) => s + (it.id === id ? it.n || 1 : 0), 0);
// 算買一件東西要花多少（有的零件不用再買）
export function priceFor(G, h, id) {
  const I = G.T.items[id]; if (!I) return { cost: Infinity, use: [] };
  if (!I.from) return { cost: I.cost, use: [] };
  const have = {}; for (const it of h.items.concat(h.stash)) have[it.id] = (have[it.id] || 0) + (it.n || 1);
  let cost = I.cost; const use = [];
  for (const p of I.from) { if (have[p] > 0) { have[p]--; use.push(p); } else cost += G.T.items[p].cost; }
  return { cost, use };
}
export function buy(G, h, id) {
  const I = Object.hasOwn(G.T.items, id) ? G.T.items[id] : null; if (!I || G.over) return false;
  const { cost, use } = priceFor(G, h, id);
  if (h.gold < cost) { G.events.push({ e: 'err', id: h.id, why: 'gold' }); return false; }
  const here = nearShop(G, h);
  // 拿走用掉的零件
  for (const p of use) {
    let i = h.items.findIndex((it) => it.id === p);
    if (i >= 0) h.items.splice(i, 1); else { i = h.stash.findIndex((it) => it.id === p); if (i >= 0) h.stash.splice(i, 1); }
  }
  const dest = here ? h.items : h.stash;
  if (I.stack) {
    const s = dest.find((it) => it.id === id && it.n < I.stack);
    if (s) s.n++; else if (here && h.items.length >= 6) { restore(h, use, here); G.events.push({ e: 'err', id: h.id, why: 'full' }); return false; } else dest.push({ id, n: 1 });
  } else {
    if (here && h.items.length >= 6) { restore(h, use, here); G.events.push({ e: 'err', id: h.id, why: 'full' }); return false; }
    dest.push({ id, n: 1 });
  }
  h.gold -= cost;
  recalc(G, h);
  G.events.push({ e: 'buy', id: h.id, item: id, here });
  if (!here) sendCourier(G, h);
  return true;
}
function restore(h, use, here) { for (const p of use) (here ? h.items : h.stash).push({ id: p, n: 1 }); }
function pickStash(G, h) {
  const keep = [];
  for (const it of h.stash) {
    const I = G.T.items[it.id];
    const s = I.stack && h.items.find((o) => o.id === it.id && o.n + it.n <= I.stack);
    if (s) s.n += it.n; else if (h.items.length < 6) h.items.push(it); else keep.push(it);
  }
  const got = keep.length !== h.stash.length;
  h.stash = keep;
  if (got) { recalc(G, h); G.events.push({ e: 'deliver', id: h.id, x: h.x, y: h.y }); }
}
function sendCourier(G, h) {
  if (G.ents.some((e) => !e.dead && e.kind === 'courier' && e.hid === h.id)) return;
  const [fx, fy] = G.T.teams[h.team].fountain;
  add(G, { kind: 'courier', team: h.team, hid: h.id, x: fx, y: fy, r: 14, hp: 1, maxHp: 1, face: 1, back: false });
}
function useItem(G, h, s) {
  const it = h.items[s]; if (!it || h.respawnT > 0) return;
  const I = G.T.items[it.id]; if (!I.use) return;
  const b = { k: 'item_' + it.id, until: G.t + I.use.dur };
  if (I.use.heal) b.hot = I.use.heal / I.use.dur;
  if (I.use.mana) b.mot = I.use.mana / I.use.dur;
  h.buffs = h.buffs.filter((o) => o.k !== b.k); h.buffs.push(b);
  it.n--; if (it.n <= 0) h.items.splice(s, 1);
  G.events.push({ e: 'use', id: h.id, item: it.id });
}
export function reinforce(G, h, lane) {
  const R = G.T.reinforce, tm = G.teams[h.team];
  if (!LANES.includes(lane)) return false;
  if (tm.reinfCd > G.t) { G.events.push({ e: 'err', id: h.id, why: 'reinfCd' }); return false; }
  if (h.gold < R.cost) { G.events.push({ e: 'err', id: h.id, why: 'gold' }); return false; }
  h.gold -= R.cost; tm.reinf[lane] += R.count; tm.reinfCd = G.t + R.cooldown;
  G.events.push({ e: 'reinf', id: h.id, team: h.team, lane });
  return true;
}

// ================== 每一格 ==================
export function step(G, dt, cmds = []) {
  if (G.over) return;
  G.t += dt;
  for (const c of cmds) applyCmd(G, c);
  const T = G.T;
  if (G.t >= G.nextWave) { spawnWave(G); G.nextWave += T.creeps.every; }
  if (G.spawnQ.length) G.spawnQ = G.spawnQ.filter((q) => { if (q.at > G.t) return true; spawnCreep(G, q.team, q.lane, q.ty, q.i); return false; });
  for (const c of G.camps) {
    stepCamp(G, c, dt);
    const alive = c.ids.some((id) => get(G, id));
    if (!alive && c.ids.length && !c.respawnAt) c.respawnAt = G.t + T.neutral.respawn;
    if (c.respawnAt && G.t >= c.respawnAt) {
      const busy = G.heroes.some((h) => h.respawnT <= 0 && d2(h.x, h.y, c.x, c.y) < 500 * 500);
      if (!busy) { spawnCamp(G, c); c.respawnAt = 0; }
    }
  }
  for (const e of G.ents) {
    if (e.dead) continue;
    if (e.kind === 'hero') stepHero(G, e, dt);
    else if (e.kind === 'creep') stepCreep(G, e, dt);
    else if (e.kind === 'neutral') stepNeutral(G, e, dt);
    else if (e.kind === 'tower') stepTower(G, e, dt);
    else if (e.kind === 'core') { if (e.hp < e.maxHp) e.hp = Math.min(e.maxHp, e.hp + T.towers.core.regen * dt); }
    else if (e.kind === 'proj') stepProj(G, e, dt);
    else if (e.kind === 'zone') stepZone(G, e, dt);
    else if (e.kind === 'courier') stepCourier(G, e, dt);
  }
  stepFountains(G, dt);
  separate(G);
  G.visT -= dt; if (G.visT <= 0) { updateVision(G); G.visT = DT_VIS; }
  // 清掉死掉的東西（英雄不清）
  if (G.ents.length > 400 || (G.t * 30 | 0) % 30 === 0) {
    G.ents = G.ents.filter((e) => !e.dead || e.kind === 'hero');
    for (const [id, e] of G.byId) if (e.dead && e.kind !== 'hero' && G.t - (e.deadAt || (e.deadAt = G.t)) > 3) G.byId.delete(id);
  }
}

function stepFountains(G, dt) {
  const F = G.T.fountain;
  G.fountainCd = G.fountainCd || [0, 0];
  for (let team = 0; team < 2; team++) {
    const [fx, fy] = G.T.teams[team].fountain;
    for (const h of G.heroes) {
      if (h.respawnT > 0) continue;
      const dd = d2(h.x, h.y, fx, fy);
      if (h.team === team && dd < F.radius * F.radius) { h.hp = Math.min(h.maxHp, h.hp + h.maxHp * F.healPct * dt); h.mp = Math.min(h.maxMp, h.mp + h.maxMp * F.manaPct * dt); }
    }
    G.fountainCd[team] -= dt;
    if (G.fountainCd[team] <= 0) {
      const t = G.ents.find((e) => !e.dead && e.team !== team && e.team !== 2 && e.kind === 'hero' && e.respawnT <= 0 && d2(e.x, e.y, fx, fy) < F.range * F.range);
      if (t) { G.fountainCd[team] = F.cd; add(G, { kind: 'proj', pk: 'homing', team, owner: 0, src: 0, srcKind: 'fountain', x: fx, y: fy - 60, r: 0, tgt: t.id, speed: 1500, amt: F.atk, shot: 'tower', hp: 1, maxHp: 1 }); }
    }
  }
}

function stepHero(G, h, dt) {
  const T = G.T;
  if (h.respawnT > 0) {
    h.respawnT -= dt;
    if (h.respawnT <= 0) {
      const [fx, fy] = T.teams[h.team].fountain;
      h.respawnT = 0; h.hp = h.maxHp; h.mp = h.maxMp; h.x = fx + (h.team ? -1 : 1) * 90; h.y = fy + (h.team ? 1 : -1) * 90; h.order = null; h.joy = null; h.path = [];
      G.events.push({ e: 'respawn', id: h.id });
    }
    return;
  }
  if (h.stash.length && nearShop(G, h)) pickStash(G, h);
  // 計時
  for (const k of SKEYS) if (h.cdT[k] > 0) h.cdT[k] = Math.max(0, h.cdT[k] - dt);
  h.atkT -= dt; h.calmT += dt;
  if (h.stunT > 0) h.stunT = Math.max(0, h.stunT - dt);
  if (h.rootT > 0) h.rootT = Math.max(0, h.rootT - dt);
  if (h.shield > 0 && G.t > h.shieldT) h.shield = 0;
  const p = T.heroes[h.key].passive;
  let regen = h.hpRegen + (p.riverRegen && isRiver(h.x, h.y) ? p.riverRegen : 0);
  for (const b of h.buffs) { if (b.hot) regen += b.hot; if (b.mot) h.mp = Math.min(h.maxMp, h.mp + b.mot * dt); }
  h.hp = Math.min(h.maxHp, h.hp + regen * dt); h.mp = Math.min(h.maxMp, h.mp + h.mpRegen * dt);
  // 光環（旋風、暴風雪）每 0.25 秒打一次
  for (const b of h.buffs) if (b.aura) {
    b.tick = (b.tick || 0) - dt;
    if (b.tick <= 0) { b.tick = 0.25; for (const e of enemiesIn(G, h.team, h.x, h.y, b.aura.radius)) { damage(G, h, e, b.aura.dps * 0.25, 'spell', { skill: true }); if (b.aura.slow) slow(G, e, b.aura.slow, 0.6); } }
  }
  const before = h.buffs.length; h.buffs = h.buffs.filter((b) => b.until > G.t); if (h.buffs.length !== before) G.events.push({ e: 'buffEnd', id: h.id });
  // 回家
  if (h.recallT > 0) {
    h.recallT -= dt;
    if (h.recallT <= 0) { const [fx, fy] = T.teams[h.team].fountain; G.events.push({ e: 'recallDone', id: h.id, x0: h.x, y0: h.y }); h.x = fx + (h.team ? -1 : 1) * 80; h.y = fy + (h.team ? 1 : -1) * 80; h.recallT = 0; h.path = []; }
    return;
  }
  // 衝刺
  if (h.dash) {
    const D = h.dash, d = T.heroes[h.key][D.k], s = Math.min(D.left, D.speed * dt);
    const ok = tryMove(G, h, h.x + D.vx * s, h.y + D.vy * s);
    D.left -= s;
    if (d.width) for (const e of enemiesIn(G, h.team, h.x, h.y, d.width / 2 + h.r)) {
      if (D.hit.has(e.id)) continue; D.hit.add(e.id);
      applyHit(G, h, e, d, D.L);
      if (d.stopAtHero && e.kind === 'hero') { stun(G, e, lv(d.stunHero, D.L)); D.left = 0; h.order = { t: 'attack', id: e.id }; G.events.push({ e: 'bonk', x: e.x, y: e.y }); break; }
    }
    if (D.left <= 0 || !ok) {
      if (d.landRadius) { for (const e of enemiesIn(G, h.team, h.x, h.y, d.landRadius)) applyHit(G, h, e, d, D.L); G.events.push({ e: 'boom', x: h.x, y: h.y, r: d.landRadius, hero: h.key, k: D.k, team: h.team }); }
      h.dash = null; h.path = [];
    }
    h.face = D.vx >= 0 ? 1 : -1; h.moving = true;
    return;
  }
  // 連續抓
  if (h.combo) {
    const c = h.combo, t = get(G, c.tid);
    if (!t || (t.kind === 'hero' && t.respawnT > 0) || h.stunT > 0) h.combo = null;
    else {
      c.next -= dt;
      if (c.next <= 0) { applyHit(G, h, t, T.heroes[h.key][c.k], c.L, { targeted: true }); G.events.push({ e: 'claw', id: h.id, tgt: t.id, x: t.x, y: t.y }); c.left--; c.next = T.heroes[h.key][c.k].hitGap || 0.2; if (c.left <= 0) h.combo = null; }
      return;
    }
  }
  if (h.casting) { stepCasting(G, h, dt); return; }
  if (h.stunT > 0) { h.moving = false; return; }
  // 等著要放的技能
  if (h.pending) {
    const t = get(G, h.pending.tid), d = T.heroes[h.key][h.pending.k];
    if (!t || !targetable(G, h, t)) h.pending = null;
    else if (Math.sqrt(d2(h.x, h.y, t.x, t.y)) <= d.range + h.r + t.r + 10) { const k = h.pending.k; h.pending = null; cast(G, h, k, t.x, t.y, t.id); return; }
  }
  // 搖桿
  if (h.joy) {
    if (h.rootT <= 0) {
      const sp = speedOf(G, h) * dt;
      tryMove(G, h, h.x + h.joy[0] * sp, h.y + h.joy[1] * sp);
      if (Math.abs(h.joy[0]) > 0.1) h.face = h.joy[0] > 0 ? 1 : -1;
      h.moving = true;
    }
    h.wind = 0;
    return;
  }
  const o = h.order;
  h.moving = false;
  if (o && o.t === 'move') { if (stepToward(G, h, o.x, o.y, dt)) h.order = null; return; }
  let tgt = o && o.t === 'attack' ? get(G, o.id) : null;
  if (o && o.t === 'attack' && (!tgt || !targetable(G, h, tgt) || (tgt.kind === 'hero' && tgt.respawnT > 0))) { h.order = null; tgt = null; h.wind = 0; }
  if (!tgt && !hasBuff(h, 'invis')) {
    // 沒事做（或攻擊移動中）：打附近的敵人
    const R = o && o.t === 'amove' ? 650 : h.range + h.r + 60;
    tgt = autoTarget(G, h, R);
    if (o && o.t === 'amove' && !tgt) { if (stepToward(G, h, o.x, o.y, dt)) h.order = null; return; }
  }
  if (tgt) {
    if ((tgt.kind === 'tower' || tgt.kind === 'core') && protectedBuilding(G, tgt) && o && o.t === 'attack') { /* 打不動也照打，畫面會提示 */ }
    if (!doAttack(G, h, tgt, dt)) {
      if (o && (o.t === 'attack' || o.t === 'amove')) stepToward(G, h, tgt.x, tgt.y, dt, h.range + h.r + tgt.r - 10);
      else h.wind = 0;
    }
  } else h.wind = 0;
}
function autoTarget(G, u, R) {
  let best = null, bs = Infinity;
  for (const e of G.ents) {
    if (e.dead || e.kind === 'proj' || e.kind === 'zone' || e.kind === 'courier') continue;
    if (!targetable(G, u, e)) continue;
    if (e.kind === 'neutral' && u.kind === 'hero' && !(u.order && u.order.t === 'amove')) continue;
    const dd = Math.sqrt(d2(u.x, u.y, e.x, e.y)) - e.r;
    if (dd > R) continue;
    const s = dd + (e.kind === 'tower' || e.kind === 'core' ? 300 : 0);
    if (s < bs) { bs = s; best = e; }
  }
  return best;
}

// ---------- 小兵的腦袋 ----------
// 每 0.25 秒想一次，照「優先順序」挑目標，只會換到更優先的，同級不換（才不會一直改變心意）：
//   1 正在打我方英雄的敵方英雄（英雄被打會呼救，附近的小兵一起轉頭幫忙）
//   2 正在打我方英雄的敵方小兵   3 正在打我方小兵的敵方小兵   4 正在打我方小兵的沙堡
//   5 最近的敵方小兵   6 最近的建築   7 最近的敵方英雄
// 用技能範圍掃到英雄不會引來小兵，普攻和指定目標的技能才會。
const LEASH0 = { notice: 420, chase: 520, lane: 420, see: 520, help: 620, helpSec: 2.2, giveUp: 3 };
const leashOf = (G) => ({ ...LEASH0, ...(G.T.creeps.leash || {}) }); // 瀏覽器還留著舊的數值檔時補上缺的

// 英雄打英雄 → 被打的那一邊，附近的小兵過來幫忙
function callForHelp(G, bad, victim) {
  const LE = leashOf(G);
  for (const c of G.ents) {
    if (c.dead || c.kind !== 'creep' || c.team !== victim.team) continue;
    if (d2(c.x, c.y, victim.x, victim.y) > LE.help * LE.help && d2(c.x, c.y, bad.x, bad.y) > LE.help * LE.help) continue;
    // 已經有一個在追就追到底，不要兩個人輪流打就把小兵耍得團團轉
    if (c.helpT > G.t && c.help !== bad.id) continue;
    if (c.helpT <= G.t) c.thinkT = Math.min(c.thinkT, 0.05 + G.rand() * 0.15); // 大家幾乎同時轉頭，但有一點點先後
    c.help = bad.id; c.helpT = G.t + LE.helpSec;
  }
}
function creepPrio(G, c, e, dd, LE) {
  const reach = dd < c.range + c.r + e.r + 170; // 太遠的不值得特地換過去
  const busy = e.hitOn && G.t - e.hitAt < 1.6 ? G.byId.get(e.hitOn) : null;
  const onMine = busy && !busy.dead && busy.team === c.team ? busy.kind : '';
  if (e.kind === 'hero') {
    if (c.stray) return 0;
    if (c.help === e.id && c.helpT > G.t && dd < LE.chase) return 1;
    return dd < LE.notice ? 7 : 0;
  }
  if (e.kind === 'creep') return reach && onMine === 'hero' ? 2 : reach && onMine === 'creep' ? 3 : 5;
  if (e.kind === 'tower' || e.kind === 'core') return protectedBuilding(G, e) ? 0 : reach && onMine === 'creep' ? 4 : 6;
  return 0;
}
function pickCreepTarget(G, c, cur, LE) {
  let best = null, bp = cur ? c.prio : 9, bs = Infinity;
  const crowd = new Map(); // 每個目標已經有幾個自己人圍著：太擠就挑旁邊那隻
  if (c.range < 200) for (const o of G.ents) if (o !== c && !o.dead && o.kind === 'creep' && o.team === c.team && o.range < 200 && o.target) crowd.set(o.target, (crowd.get(o.target) || 0) + 1);
  for (const e of G.ents) {
    if (e.dead || e === cur || e.team === c.team || e.team === 2 || !(e.kind === 'creep' || e.kind === 'hero' || e.kind === 'tower' || e.kind === 'core')) continue;
    if (e.id === c.skip && c.skipT > G.t) continue;
    if (!targetable(G, c, e)) continue;
    const dd = Math.sqrt(d2(c.x, c.y, e.x, e.y));
    if (dd - e.r > LE.see && !(c.help === e.id && c.helpT > G.t)) continue;
    const p = creepPrio(G, c, e, dd, LE);
    if (!p || p > bp || (cur && p >= bp)) continue;
    const s = dd - e.r + (e.kind === 'creep' ? Math.max(0, (crowd.get(e.id) || 0) - 1) * 70 : 0);
    if (p < bp || s < bs) { bp = p; bs = s; best = e; }
  }
  if (best && bp === 1) G.events.push({ e: 'alert', id: c.id, x: c.x, y: c.y });
  if (best) { c.target = best.id; c.prio = bp; c.stuckT = 0; c.slot = null; return best; }
  return cur;
}
// 圍攻的站位：繞著目標排開，不擠成一團。遠程排在後面、也左右散開
function creepSlot(G, c, t) {
  const rad = c.range + c.r + t.r - 10, gap = (c.r * 2 + 8) / rad;
  const base = Math.atan2(c.y - t.y, c.x - t.x), used = [];
  for (const o of G.ents) if (o !== c && !o.dead && o.kind === 'creep' && o.team === c.team && o.target === t.id && o.slot != null && Math.abs(o.range - c.range) < 60) used.push(o.slot);
  const diff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  for (let i = 0; i < 9; i++) {
    const a = base + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * gap;
    if (blockedAt(G, t.x + Math.cos(a) * rad, t.y + Math.sin(a) * rad)) continue;
    if (used.every((u) => diff(u, a) >= gap * 0.95)) return a;
  }
  return base;
}
// 小兵走路：朝目標點走，前面有自己人站著就從旁邊繞，不推人
function creepWalk(G, c, x, y, dt) {
  if (c.rootT > 0) return;
  let dx = x - c.x, dy = y - c.y; const L = Math.hypot(dx, dy);
  if (L < 3) { c.moving = false; return; }
  dx /= L; dy /= L;
  let ax = 0, ay = 0;
  for (const o of c.near || []) {
    if (o.dead || o === c) continue;
    const ox = o.x - c.x, oy = o.y - c.y, dd = Math.hypot(ox, oy) || 1, room = c.r + o.r + 16;
    const ahead = (ox * dx + oy * dy) / dd;
    if (dd > room || ahead < 0.25 || L < dd) continue;
    const side = (dx * oy - dy * ox) > 0 || ((dx * oy === dy * ox) && c.id % 2) ? -1 : 1, w = (1 - dd / room) * 1.6 + 0.35;
    ax += -dy * side * w; ay += dx * side * w;
  }
  dx += ax; dy += ay; const n = Math.hypot(dx, dy) || 1;
  // 轉彎要圓一點，不要一格一格折來折去
  const k = Math.min(1, dt * 12); c.dx = (c.dx ?? dx / n) + (dx / n - (c.dx ?? dx / n)) * k; c.dy = (c.dy ?? dy / n) + (dy / n - (c.dy ?? dy / n)) * k;
  const sp = Math.min(speedOf(G, c) * dt, L);
  tryMove(G, c, c.x + c.dx * sp, c.y + c.dy * sp);
  if (Math.abs(c.dx) > 0.15) c.face = c.dx > 0 ? 1 : -1;
  c.moving = true;
}
// 人在路上的哪裡（走了多遠）：打完架直接回到最近的路上往前走，不會回頭找轉彎點
function laneProgress(pts, x, y) {
  let best = Infinity, at = 0, acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], vx = pts[i][0] - ax, vy = pts[i][1] - ay, L = Math.hypot(vx, vy) || 1;
    const k = clamp(((x - ax) * vx + (y - ay) * vy) / (L * L), 0, 1), dd = d2(x, y, ax + vx * k, ay + vy * k);
    if (dd < best) { best = dd; at = acc + k * L; }
    acc += L;
  }
  return at;
}
function stepCreep(G, c, dt) {
  c.atkT -= dt;
  if (c.stunT > 0) { c.stunT -= dt; c.wind = 0; c.moving = false; return; }
  if (c.rootT > 0) c.rootT -= dt;
  c.thinkT -= dt;
  const LE = leashOf(G);
  let t = get(G, c.target);
  if (c.target && (!t || !targetable(G, c, t) || d2(c.x, c.y, t.x, t.y) > 900 * 900)) { t = null; c.target = 0; c.prio = 9; c.slot = null; if (c.wind <= 0) c.thinkT = 0; } // 目標倒了馬上找下一個
  if (c.thinkT <= 0 && !(t && c.wind > 0)) { // 手已經舉起來就打完這一下再想
    c.thinkT = 0.25;
    c.near = G.ents.filter((o) => o !== c && !o.dead && o.kind === 'creep' && o.team === c.team && d2(o.x, o.y, c.x, c.y) < 140 * 140);
    c.stray = distToPoly(G.T.lanes[c.lane].pts, c.x, c.y) > LE.lane;
    if (t && t.kind === 'hero') {
      // 追英雄只追一小段：人跑遠了、或自己離開路太遠，就放手回路上
      if (c.stray || d2(c.x, c.y, t.x, t.y) > LE.chase * LE.chase) { t = null; c.target = 0; c.prio = 9; }
      else if (c.prio === 1 && c.helpT <= G.t) c.prio = 7; // 他停手了：變回最不重要的目標，旁邊有小兵就回去打小兵
    }
    // 追了好一陣子都打不到：先放棄這個，找別的
    if (t && c.stuckT > LE.giveUp) { c.skip = t.id; c.skipT = G.t + 3; t = null; c.target = 0; c.prio = 9; }
    // 正在拆沙堡時不理呼救，專心拆
    const sieging = t && (t.kind === 'tower' || t.kind === 'core') && d2(c.x, c.y, t.x, t.y) <= attackRange(G, c, t) ** 2;
    if (sieging && c.help) c.helpT = 0;
    t = pickCreepTarget(G, c, t, LE);
    if (t && c.slot == null) c.slot = creepSlot(G, c, t);
  }
  if (t) {
    const rad = c.range + c.r + t.r - 10, a = c.slot ?? Math.atan2(c.y - t.y, c.x - t.x);
    const inR = d2(c.x, c.y, t.x, t.y) <= attackRange(G, c, t) ** 2;
    // 打得到了，但跟旁邊的人疊在一起：再挪一下站到自己的位置（最多挪 0.8 秒就開打）
    if (inR && c.wind <= 0 && c.atkT <= 0.35 && (c.fixT || 0) < 0.8 && (c.near || []).some((o) => !o.dead && !o.moving && o.id < c.id && d2(o.x, o.y, c.x, c.y) < ((c.r + o.r) * 0.95) ** 2)) {
      c.fixT = (c.fixT || 0) + dt; creepWalk(G, c, t.x + Math.cos(a) * rad, t.y + Math.sin(a) * rad, dt); return;
    }
    if (doAttack(G, c, t, dt)) { c.moving = false; c.stuckT = 0; return; }
    c.fixT = 0; c.wind = 0; c.stuckT += dt;
    creepWalk(G, c, t.x + Math.cos(a) * rad, t.y + Math.sin(a) * rad, dt);
    return;
  }
  c.wind = 0; c.fixT = 0;
  const pts = lanePts(G.T, c.lane, c.team), at = laneProgress(pts, c.x, c.y);
  const [x0, y0] = pointAlong(pts, at + 150), [x1, y1] = pointAlong(pts, at + 190);
  const l = Math.hypot(x1 - x0, y1 - y0);
  if (l < 1) creepWalk(G, c, x1, y1, dt); else creepWalk(G, c, x0 - ((y1 - y0) / l) * c.off, y0 + ((x1 - x0) / l) * c.off, dt);
}

// ---------- 野怪的腦袋 ----------
// 整個營地共用一份「耐心」：被引出地盤、或打一打人跑掉，耐心就一直掉，掉完全體回家補血、不再理人。
function provoke(G, n, h) {
  const c = G.camps[n.camp]; if (!c) return;
  // 回家路上又被打：已經回到地盤裡才會再回頭打（在外面打它沒用，不能一路風箏）
  if (c.back) { if (d2(n.x, n.y, c.x, c.y) > (G.T.neutral.leash * 0.5) ** 2) return; c.back = false; c.pat = 0.5; }
  if (!c.foes.size) for (const id of c.ids) { const o = get(G, id); if (o) o.wakeT = o === n ? 0 : 0.12 + G.rand() * 0.2; } // 被打的先跳起來，同伴慢半拍
  if (!c.foes.size) G.events.push({ e: 'alert', id: n.id, x: n.x, y: n.y });
  c.foes.set(h.id, G.t); c.hitT = G.t;
}
function stepCamp(G, c, dt) {
  if (!c.foes.size) {
    // 全部走回家了才算重來
    if (c.back || c.pat < 1) { if (c.ids.every((id) => { const n = get(G, id); return !n || d2(n.x, n.y, n.hx, n.hy) < 20 * 20; })) { c.back = false; c.pat = 1; } }
    return;
  }
  const mates = c.ids.map((id) => get(G, id)).filter(Boolean);
  if (!mates.length) { c.foes.clear(); return; }
  for (const id of [...c.foes.keys()]) { const h = get(G, id); if (!h || h.respawnT > 0) c.foes.delete(id); }
  const out = Math.max(...mates.map((n) => Math.hypot(n.x - c.x, n.y - c.y))) / G.T.neutral.leash;
  const calm = G.t - c.hitT;
  if (out > 0.75) c.pat -= dt * (0.35 + Math.max(0, out - 0.75) * 3); // 離家越遠掉越快
  else if (calm > 3) c.pat -= dt * 0.4;
  else c.pat = Math.min(1, c.pat + dt * 0.25);
  if (c.pat <= 0 || !c.foes.size) { c.back = true; c.foes.clear(); for (const n of mates) { n.aggro = 0; n.wind = 0; } }
}
function stepNeutral(G, n, dt) {
  n.atkT -= dt;
  if (n.stunT > 0) { n.stunT -= dt; n.wind = 0; n.moving = false; return; }
  if (n.rootT > 0) n.rootT -= dt;
  const c = G.camps[n.camp];
  if (!c.foes.size) {
    n.aggro = 0; n.wind = 0;
    // 回家並補血：走路時慢慢補，到家快快補
    if (stepToward(G, n, n.hx, n.hy, dt * (c.back ? 1.25 : 1), 6)) { n.hp = Math.min(n.maxHp, n.hp + n.maxHp * 0.25 * dt); n.moving = false; }
    else n.hp = Math.min(n.maxHp, n.hp + n.maxHp * 0.06 * dt);
    return;
  }
  if (n.wakeT > 0) { n.wakeT -= dt; return; }
  // 打最近的那個；要明顯比較近才換人
  let t = get(G, n.aggro); if (t && !c.foes.has(t.id)) t = null;
  if (n.wind <= 0) {
    let bd = t ? Math.sqrt(d2(n.x, n.y, t.x, t.y)) - 90 : Infinity;
    for (const id of c.foes.keys()) { const h = get(G, id); if (!h || h === t || invisible(h)) continue; const dd = Math.sqrt(d2(n.x, n.y, h.x, h.y)); if (dd < bd) { bd = dd; t = h; } }
  }
  if (!t || invisible(t)) { n.aggro = 0; n.wind = 0; n.moving = false; return; }
  n.aggro = t.id;
  if (doAttack(G, n, t, dt)) n.moving = false;
  else { n.wind = 0; stepToward(G, n, t.x, t.y, dt, n.range + n.r + t.r - 8); }
}

function stepTower(G, tw, dt) {
  tw.atkT -= dt;
  let t = get(G, tw.target);
  const R = tw.range;
  const inR = (e) => e && !e.dead && d2(tw.x, tw.y, e.x, e.y) < (R + e.r) ** 2 && targetable(G, tw, e);
  if (!inR(t)) { t = null; tw.target = 0; }
  // 有人在塔下打我方英雄：換打他
  const bully = G.heroes.find((h) => h.team !== tw.team && h.respawnT <= 0 && inR(h) && h.hotT && G.t - h.hotT < 1.5 && lastHitHero(G, h, tw.team));
  if (bully && (!t || t.kind !== 'hero')) { t = bully; tw.target = bully.id; }
  if (!t) {
    let best = null, bs = Infinity;
    for (const e of G.ents) {
      if (e.dead || e.team === tw.team || e.team === 2 || !(e.kind === 'creep' || e.kind === 'hero')) continue;
      if (!inR(e)) continue;
      // 先打大塊頭，再打近戰、遠程，最後才是英雄；同一種挑最近的
      const s = d2(tw.x, tw.y, e.x, e.y) + (e.kind === 'hero' ? 4e6 : e.type === 'heavy' ? 0 : e.type === 'melee' ? 1e6 : 2e6);
      if (s < bs) { bs = s; best = e; }
    }
    if (best) { t = best; tw.target = best.id; }
  }
  if (t && tw.atkT <= 0) { tw.atkT = tw.cd; fireAt(G, tw, t); }
}
function lastHitHero(G, h, team) { return G.heroes.some((o) => o.team === team && o.dmgBy && o.dmgBy.get(h.id) && G.t - o.dmgBy.get(h.id) < 1.5); }

function stepProj(G, p, dt) {
  if (p.delay > 0) { p.delay -= dt; return; }
  if (p.pk === 'homing') {
    const t = G.byId.get(p.tgt);
    if (!t || t.dead || (t.kind === 'hero' && t.respawnT > 0)) { p.dead = true; return; }
    const ty = t.y - (t.kind === 'tower' ? 50 : t.kind === 'core' ? 60 : 20);
    const dx = t.x - p.x, dy = ty - p.y, dd = Math.hypot(dx, dy), s = p.speed * dt;
    if (dd <= s + 10) {
      p.dead = true;
      const src = G.byId.get(p.src);
      const owner = p.owner ? G.byId.get(p.owner) : null;
      const who = owner || (src && !src.dead ? src : { kind: 'proj', team: p.team, dead: false });
      damage(G, who, t, p.amt, p.srcKind === 'fountain' ? 'pure' : 'atk', { crit: p.crit, noReflect: true, reflectFrom: src && (src.kind === 'hero' || src.kind === 'creep' || src.kind === 'neutral') ? src.id : 0 });
      if (p.extra) damage(G, who, t, p.extra, 'spell');
      return;
    }
    p.x += (dx / dd) * s; p.y += (dy / dd) * s; p.vx = dx / dd; p.vy = dy / dd;
    return;
  }
  // 直線技能
  const h = G.byId.get(p.owner), d = G.T.heroes[p.hero][p.k];
  const s = Math.min(p.left, p.speed * dt);
  p.x += p.vx * s; p.y += p.vy * s; p.left -= s;
  for (const e of enemiesIn(G, p.team, p.x, p.y + 20, p.width / 2)) {
    if (p.hit.has(e.id)) continue;
    if (p.shared) { const n = p.shared.get(e.id) || 0; if (n >= p.maxHits) continue; p.shared.set(e.id, n + 1); }
    p.hit.add(e.id);
    if (h) {
      applyHit(G, h, e, d, p.L, d.knock ? { knock: d.knock, kx: p.x - p.vx * 60, ky: p.y - p.vy * 60 } : {});
      if (d.pull && !e.dead && e.kind !== 'tower') {
        const dx = h.x - e.x, dy = h.y - e.y, l = Math.hypot(dx, dy) || 1, pull = Math.min(d.pull, l - h.r - e.r - 10);
        for (let i = 0; i < 8; i++) tryMove(G, e, e.x + (dx / l) * pull / 8, e.y + (dy / l) * pull / 8);
        G.events.push({ e: 'pull', id: e.id, from: h.id });
      }
    }
    if (d.firstOnly || p.firstOnly) { p.dead = true; G.events.push({ e: 'pop', x: p.x, y: p.y, hero: p.hero }); return; }
  }
  if (p.left <= 0 || blockedAt(G, p.x, p.y) && p.hero !== 'gaga') p.dead = true;
}

function stepZone(G, z, dt) {
  const h = G.byId.get(z.owner), d = G.T.heroes[z.hero][z.k];
  if (!z.fired && G.t >= z.fire) {
    z.fired = true;
    if (h) for (const e of enemiesIn(G, z.team, z.x, z.y, z.radius)) { if (d.dmg || d.stun || d.slow) applyHit(G, h, e, d, z.L); }
    G.events.push({ e: 'boom', x: z.x, y: z.y, r: z.radius, hero: z.hero, k: z.k, team: z.team });
  }
  if (z.fired && d.dot && h) {
    z.tick -= dt;
    if (z.tick <= 0) { z.tick = 0.5; for (const e of enemiesIn(G, z.team, z.x, z.y, z.radius)) damage(G, h, e, lv(d.dot, z.L) * 0.5, 'spell', { skill: false }); }
  }
  if (G.t >= z.until) z.dead = true;
}

function stepCourier(G, c, dt) {
  const h = G.byId.get(c.hid);
  const [fx, fy] = G.T.teams[c.team].fountain;
  const sp = G.T.courier.speed * dt;
  let tx, ty;
  if (!c.back && h && h.respawnT <= 0 && h.stash.length) { tx = h.x; ty = h.y - 40; } else { c.back = true; tx = fx; ty = fy; }
  const dx = tx - c.x, dy = ty - c.y, dd = Math.hypot(dx, dy);
  if (dd < sp + 30) {
    if (!c.back && h) {
      // 送到：塞進背包（滿了就先放家裡倉庫，回家再拿）
      pickStash(G, h);
      c.back = true;
    } else if (c.back) { c.dead = true; }
    return;
  }
  c.x += (dx / dd) * sp; c.y += (dy / dd) * sp; c.face = dx >= 0 ? 1 : -1;
}

function separate(G) {
  const L = G.ents.filter((e) => !e.dead && (e.kind === 'creep' || e.kind === 'hero' || e.kind === 'neutral') && !(e.kind === 'hero' && (e.respawnT > 0 || e.dash)));
  const C = 120, grid = new Map();
  for (const e of L) { const k = ((e.x / C) | 0) * 1000 + ((e.y / C) | 0); let a = grid.get(k); if (!a) grid.set(k, (a = [])); a.push(e); }
  for (const e of L) {
    const gx = (e.x / C) | 0, gy = (e.y / C) | 0;
    for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
      const a = grid.get((gx + ox) * 1000 + gy + oy); if (!a) continue;
      for (const o of a) {
        if (o.id <= e.id) continue;
        const rr = (e.r + o.r) * 0.8, dx = o.x - e.x, dy = o.y - e.y, dd = dx * dx + dy * dy;
        if (dd >= rr * rr || dd < 0.01) continue;
        const dl = Math.sqrt(dd), push = (rr - dl) * 0.35;
        const we = e.kind === 'hero' && o.kind !== 'hero' ? 0.25 : 0.5, wo = 1 - we;
        tryMove(G, e, e.x - (dx / dl) * push * we * 2, e.y - (dy / dl) * push * we * 2);
        tryMove(G, o, o.x + (dx / dl) * push * wo * 2, o.y + (dy / dl) * push * wo * 2);
      }
    }
  }
}

// ================== 連線快照（房主 → 客人） ==================
const R1 = (v) => Math.round(v);
export function snapshot(G) {
  const E = [];
  for (const e of G.ents) {
    if (e.dead && e.kind !== 'hero') continue;
    if (e.kind === 'hero') continue;
    const o = [e.id, e.kind, e.team, R1(e.x), R1(e.y), R1(e.hp), R1(e.maxHp)];
    if (e.kind === 'creep' || e.kind === 'neutral') o.push(e.type, e.face, e.moving ? 1 : 0, e.stunT > 0 ? 1 : 0, e.wind > 0 ? 1 : 0);
    else if (e.kind === 'tower') o.push(e.tier, e.lane, e.target);
    else if (e.kind === 'proj') o.push(e.pk, e.shot || e.hero || '', R1((e.vx || 0) * 100), R1((e.vy || 0) * 100), e.k || '', e.delay > 0 ? 1 : 0, e.owner || 0);
    else if (e.kind === 'zone') o.push(e.hero, e.k, e.radius, e.fired ? 1 : 0, R1((e.fire - G.t) * 100));
    else if (e.kind === 'courier') o.push(e.face);
    E.push(o);
  }
  const H = G.heroes.map((h) => ({
    id: h.id, key: h.key, team: h.team, ctrl: h.ctrl, pname: h.pname, x: R1(h.x), y: R1(h.y), hp: R1(h.hp), maxHp: R1(h.maxHp), mp: R1(h.mp), maxMp: R1(h.maxMp),
    level: h.level, xp: R1(h.xp), gold: R1(h.gold), items: h.items, stash: h.stash, skills: h.skills, pts: h.pts, cdT: { Q: +h.cdT.Q.toFixed(1), W: +h.cdT.W.toFixed(1), R: +h.cdT.R.toFixed(1) },
    kills: h.kills, deaths: h.deaths, assists: h.assists, lh: h.lh, respawnT: +h.respawnT.toFixed(1), recallT: +h.recallT.toFixed(1), stunT: +h.stunT.toFixed(2), rootT: +h.rootT.toFixed(2),
    shield: R1(h.shield), face: h.face, moving: h.moving ? 1 : 0, wind: h.wind > 0 ? 1 : 0, dash: h.dash ? 1 : 0, atk: R1(h.atk), armor: +armorOf(h).toFixed(1), range: h.range, speed: R1(speedOf(G, h)), sight: h.sight,
    buffs: h.buffs.map((b) => ({ k: b.k, until: +(b.until - G.t).toFixed(1), invis: b.invis ? 1 : 0, aura: b.aura ? b.aura.kind : '', r: b.aura ? b.aura.radius : 0, src: b.src || '' })),
    cdr: h.cdr, spell: h.spell, as: h.as, dmgDone: R1(h.dmgDone),
  }));
  return { t: +G.t.toFixed(2), E, H, teams: G.teams.map((t) => ({ kills: t.kills, reinfCd: +(t.reinfCd - G.t).toFixed(1), lostT2: t.lostT2 || 0 })), vis: G.vis.map((v) => [...v]), over: G.over, winner: G.winner, waveN: G.waveN, nextWave: +(G.nextWave - G.t).toFixed(1) };
}
