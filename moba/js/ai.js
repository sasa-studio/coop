// 電腦英雄：跟玩家一樣只能下指令（走、打、放技能、買東西），連線時也由房主替它們想。
import { applyCmd, get, lanePts, canLearn, whyCant, atLevel, armorOf, protectedBuilding, SKEYS, priceFor, LANES } from './sim.js';

const D2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
const DIST = (a, b) => Math.sqrt(D2(a, b));
const LANE_ORDER = ['mid', 'top', 'bot', 'top', 'bot'];

export function aiInit(G) {
  // 難度只套在「玩家的對手」：自己隊上的電腦隊友一律普通，不會因為選輕鬆就變笨
  const humanTeams = new Set(G.heroes.filter((h) => h.ctrl !== 'bot').map((h) => h.team));
  for (let team = 0; team < 2; team++) {
    const hs = G.heroes.filter((h) => h.team === team);
    // 玩家固定走中路以外的路會亂，所以電腦照順序補位：玩家當第一位
    const cnt = {};
    hs.forEach((h, i) => { if (!h.lane) h.lane = LANE_ORDER[i % 5]; cnt[h.lane] = (cnt[h.lane] || 0) + 1; h.ai = { diff: humanTeams.size === 1 && humanTeams.has(team) ? 'normal' : G.diff, next: 0.5 + i * 0.13, buildI: 0, mode: 'lane', side: cnt[h.lane] % 2, fight: null, fightUntil: 0, backUntil: 0, lx: h.x, ly: h.y, stillT: 0 }; });
  }
}

function cmd(G, h, c) { applyCmd(G, { ...c, h: h.id }); }
function moveIfFar(G, h, x, y, tol = 90) {
  const o = h.order;
  if (o && o.t === 'move' && (o.x - x) ** 2 + (o.y - y) ** 2 < tol * tol) return;
  if ((h.x - x) ** 2 + (h.y - y) ** 2 < 40 * 40) return;
  cmd(G, h, { c: 'move', x, y });
}
function attack(G, h, t) { if (!h.order || h.order.t !== 'attack' || h.order.id !== t.id) cmd(G, h, { c: 'attack', t: t.id }); }

function visibleEnemies(G, h, R, kinds) {
  const V = G.vis[h.team], out = [];
  for (const e of G.ents) {
    if (e.dead || e.team === h.team || !V.has(e.id) || !kinds.includes(e.kind)) continue;
    if (e.kind === 'hero' && e.respawnT > 0) continue;
    if (D2(h, e) < R * R) out.push(e);
  }
  return out;
}
const enemyTowers = (G, team) => G.ents.filter((e) => !e.dead && (e.kind === 'tower' || e.kind === 'core') && e.team !== team);
function underEnemyTower(G, h, x, y, pad = 40) {
  for (const t of enemyTowers(G, h.team)) if (t.kind === 'tower' && (t.x - x) ** 2 + (t.y - y) ** 2 < (t.range + pad) ** 2) return t;
  return null;
}
function myHitOn(h, e) { const a = armorOf(e); return h.atk * (1 - (0.06 * a) / (1 + 0.06 * a)); }

export function aiStep(G, dt) {
  for (const h of G.heroes) {
    if (h.ctrl !== 'bot') continue;
    const A = h.ai;
    // 保險：有命令卻卡住 2.5 秒（沒走也沒出手）就重新想
    if (h.order && h.respawnT <= 0 && h.wind <= 0 && (h.x - A.lx) ** 2 + (h.y - A.ly) ** 2 < 4) { A.stillT = (A.stillT || 0) + dt; if (A.stillT > 2.5) { A.stillT = 0; A.fight = null; A.backUntil = 0; cmd(G, h, { c: 'stop' }); A.next = 0; } }
    else { A.stillT = 0; A.lx = h.x; A.ly = h.y; }
    A.next -= dt;
    if (A.next > 0) continue;
    const P = G.T.ai[A.diff || G.diff];
    h.ai.next = P.react * (0.7 + G.rand() * 0.6);
    think(G, h, P);
  }
}

function think(G, h, P) {
  const T = G.T, A = h.ai;
  // 點技能、買東西（死了也可以）
  if (h.pts > 0) for (const k of ['R', 'Q', 'W', 'Q', 'W']) if (canLearn(G, h, k)) { cmd(G, h, { c: 'learn', k }); break; }
  shop(G, h);
  if (h.respawnT > 0) { A.mode = 'lane'; A.fight = null; return; }
  // 後期一起推
  const late = G.t > (h.ai.diff === 'easy' ? 14 : 10) * 60;
  const lane = late ? pushLane(G, h) : h.lane;
  const [fx, fy] = T.teams[h.team].fountain;
  const hp = h.hp / h.maxHp, atHome = (h.x - fx) ** 2 + (h.y - fy) ** 2 < 600 * 600;
  // 在家補血：補到快滿才出門
  if (atHome && (hp < 0.92 || h.mp < h.maxMp * 0.5)) { A.mode = 'lane'; moveIfFar(G, h, fx + (h.team ? -150 : 150), fy + (h.team ? 150 : -150)); return; }
  if (h.recallT > 0) {
    if (visibleEnemies(G, h, 700, ['hero']).length) cmd(G, h, { c: 'move', x: fx, y: fy });
    return;
  }
  const foes = visibleEnemies(G, h, 950, ['hero']);
  // 撤退：一旦決定撤就撤到底（血回到一定程度才回頭），不要走兩步又回去
  if (A.mode !== 'retreat' && (hp < P.retreat || (h.mp < 40 && hp < 0.45))) A.mode = 'retreat';
  if (A.mode === 'retreat') {
    if (hp > P.retreat + 0.4 && !foes.length) A.mode = 'lane';
    else {
      if (!foes.length && !visibleEnemies(G, h, 650, ['creep', 'neutral']).length) { cmd(G, h, { c: 'recall' }); return; }
      escape(G, h, P, fx, fy);
      moveIfFar(G, h, fx, fy, 200);
      return;
    }
  }
  // 打架：決定打就至少打 2.5 秒，不要一直猶豫
  let fight = A.fight ? get(G, A.fight) : null;
  if (fight && (fight.respawnT > 0 || !G.vis[h.team].has(fight.id) || G.t > A.fightUntil || DIST(h, fight) > 1100)) fight = A.fight = null;
  if (!fight && foes.length) {
    const target = foes.slice().sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp + (DIST(h, a) - DIST(h, b)) / 1500)[0];
    const allies = G.heroes.filter((a) => a.team === h.team && a.respawnT <= 0 && D2(a, target) < 1000 * 1000);
    const enemies = G.heroes.filter((a) => a.team !== h.team && a.respawnT <= 0 && G.vis[h.team].has(a.id) && D2(a, target) < 900 * 900);
    const power = (L) => L.reduce((s, a) => s + a.hp * (1 + a.level * 0.08) + (a.atk || 0) * 8, 0);
    const tw = underEnemyTower(G, h, target.x, target.y, 30);
    const ratio = power(allies) / Math.max(1, power(enemies));
    let good = ratio >= 1.05 || (target.hp / target.maxHp < 0.3 && hp > 0.4) || (ratio >= 0.85 && hp > 0.6 && target.hp / target.maxHp < 0.6);
    if (tw && !(target.hp / target.maxHp < 0.2 && hp > 0.6)) good = false;
    if (good) { fight = target; A.fight = target.id; A.fightUntil = G.t + 2.5 + G.rand(); }
    else if (DIST(h, target) < target.range + 260 && (ratio < 0.75 || hp < 0.5)) { A.backUntil = G.t + 1.5; }
  }
  if (fight) {
    useSkills(G, h, fight, P);
    attack(G, h, fight);
    return;
  }
  // 對面比較強：先退到自己塔附近一下
  if (A.backUntil > G.t) { escape(G, h, P, fx, fy); const [x, y] = holdPoint(G, h, lane); moveIfFar(G, h, x, y, 120); return; }
  // 幫隊友補血、上護盾
  if (G.rand() < P.skill) supportSkills(G, h);
  laning(G, h, P, lane, late);
}

// 沿著路走了多遠（拿來比誰在前面）
function along(pts, x, y) {
  let best = Infinity, at = 0, acc = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1], dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1;
    const k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (L * L)));
    const d = (ax + dx * k - x) ** 2 + (ay + dy * k - y) ** 2;
    if (d < best) { best = d; at = acc + k * L; }
    acc += L;
  }
  return at;
}
function pointAt(pts, s) {
  let acc = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1], L = Math.hypot(bx - ax, by - ay) || 1;
    if (acc + L >= s) { const k = (s - acc) / L; return [ax + (bx - ax) * k, ay + (by - ay) * k]; }
    acc += L;
  }
  return pts[pts.length - 1];
}
// 等小兵的位置：自己這一路最前面還活著的塔後面一點
function holdPoint(G, h, lane) {
  const pts = lanePts(G.T, lane, h.team);
  const tws = G.ents.filter((e) => !e.dead && e.kind === 'tower' && e.team === h.team && e.lane === lane);
  let s = 500;
  for (const t of tws) s = Math.max(s, along(pts, t.x, t.y) - 140);
  return pointAt(pts, s);
}

function pushLane(G, h) {
  // 找敵方還沒破、離我們最近的那一路
  let best = h.lane, bs = Infinity;
  for (const l of LANES) {
    const tw = G.ents.filter((e) => !e.dead && e.kind === 'tower' && e.team !== h.team && e.lane === l);
    const s = tw.length ? tw.length * 1000 + Math.min(...tw.map((t) => t.hp)) : 500;
    if (s < bs) { bs = s; best = l; }
  }
  return best;
}

function escape(G, h, P, fx, fy) {
  if (G.rand() > P.skill) return;
  const d = G.T.heroes[h.key];
  for (const k of SKEYS) {
    const s = d[k];
    if (whyCant(G, h, k)) continue;
    if (s.type === 'blink' || (s.type === 'dash' && !s.stopAtHero)) { cmd(G, h, { c: 'cast', k, x: fx, y: fy }); return; }
    if (s.type === 'buff' && (s.dr || s.invis || s.heal || s.speed)) { cmd(G, h, { c: 'cast', k, x: h.x, y: h.y }); return; }
  }
}

function useSkills(G, h, t, P) {
  if (G.rand() > P.skill) return;
  const d = G.T.heroes[h.key], dd = DIST(h, t);
  const lead = 0.25 * (P.skill);
  const tx = t.x + (t.moving && t.order && t.order.x != null ? Math.sign(t.order.x - t.x) * 40 * lead : 0), ty = t.y;
  for (const k of ['R', 'Q', 'W']) {
    if (whyCant(G, h, k)) continue;
    const s = d[k], L = h.skills[k];
    let go = false;
    switch (s.type) {
      case 'dash': go = !s.nextHit && dd < s.range + 40 && (s.width || s.landRadius); break;
      case 'line': go = dd < s.range * 0.9; break;
      case 'cone': go = dd < s.range * 0.8; break;
      case 'point_aoe': go = dd < s.range + s.radius * 0.4; break;
      case 'target': go = dd < s.range + 260; break;
      case 'self_aoe': go = dd < s.radius * 0.85; break;
      case 'buff': go = s.spin || s.zone ? dd < (s.spin || s.zone).radius * 0.9 : s.invis ? dd < 900 && dd > 300 : s.dr || s.reflect ? h.hp < h.maxHp * 0.75 && dd < 500 : s.heal ? h.hp < h.maxHp * 0.6 : false; break;
      case 'ally_heal': go = h.hp < h.maxHp * 0.6; break;
      case 'ally_shield': go = h.hp < h.maxHp * 0.7 && dd < 700; break;
    }
    // 大絕只對英雄、而且值得的時候用
    if (go && k === 'R' && t.hp < atLevel(s.dmg || 0, L) * 0.3 && t.hp / t.maxHp < 0.1) go = false;
    if (go) { cmd(G, h, { c: 'cast', k, x: tx, y: ty, t: t.id }); return; }
  }
}

function supportSkills(G, h) {
  const d = G.T.heroes[h.key];
  for (const k of ['W', 'Q']) {
    const s = d[k];
    if (whyCant(G, h, k)) continue;
    if (s.type === 'ally_heal' || s.type === 'ally_shield') {
      const R = s.radius || s.range;
      const hurtAlly = G.heroes.find((a) => a.team === h.team && a.respawnT <= 0 && a.hp < a.maxHp * 0.55 && D2(a, h) < R * R);
      if (hurtAlly) { cmd(G, h, { c: 'cast', k, x: hurtAlly.x, y: hurtAlly.y, t: hurtAlly.id }); return; }
    }
  }
}

function laning(G, h, P, lane, late) {
  const pts = lanePts(G.T, lane, h.team);
  // 我方這一路最前面的小兵
  const mine = G.ents.filter((e) => !e.dead && e.kind === 'creep' && e.team === h.team && e.lane === lane);
  const holdS = along(pts, ...holdPoint(G, h, lane));
  const front = mine.map((c) => [c, along(pts, c.x, c.y)]).filter(([, s]) => s > holdS - 100).sort((a, b) => b[1] - a[1]).map(([c]) => c)[0];
  const foes = visibleEnemies(G, h, 750, ['creep']);
  // 正在打的小兵先打完
  const cur = h.order && h.order.t === 'attack' ? get(G, h.order.id) : null;
  const canKill = (e) => e.hp <= myHitOn(h, e) * (1.3 + (h.range > 250 ? 0.2 : 0));
  if (cur && cur.kind === 'creep' && D2(cur, h) < 800 * 800 && !underEnemyTower(G, h, cur.x, cur.y, 0)) {
    // 打著的這隻還要很久，旁邊有一隻快死的就先去補
    const other = canKill(cur) ? null : foes.find((e) => e !== cur && canKill(e) && D2(e, h) < (h.range + 200) ** 2 && !underEnemyTower(G, h, e.x, e.y, 0));
    if (!other || G.rand() > P.lastHit) return;
    attack(G, h, other); return;
  }
  // 補刀優先；沒得補就打血最少的小兵（推線）
  if (foes.length) {
    const safe = foes.filter((e) => !underEnemyTower(G, h, e.x, e.y, 0) || late);
    const kill = safe.filter(canKill).sort((a, b) => a.hp - b.hp)[0];
    if (kill && G.rand() < P.lastHit) { attack(G, h, kill); return; }
    const t = safe.sort((a, b) => a.hp - b.hp)[0];
    if (t && (h.ai.diff !== 'easy' || G.rand() < 0.7)) { attack(G, h, t); return; }
  }
  // 拆塔：自己的小兵在塔下扛
  const tws = enemyTowers(G, h.team).filter((t) => D2(t, h) < 1100 * 1100 && !protectedBuilding(G, t));
  for (const t of tws) {
    const tanks = mine.filter((c) => D2(c, t) < (t.kind === 'core' ? 600 : t.range) ** 2).length;
    const tget = t.target ? get(G, t.target) : null;
    if ((tanks >= 2 || t.kind === 'core') && !(tget && tget.id === h.id) && h.hp > h.maxHp * 0.45) { attack(G, h, t); return; }
  }
  if (front) {
    // 站在最前面小兵後面一點
    const back = pts[0];
    const vx = back[0] - front.x, vy = back[1] - front.y, l = Math.hypot(vx, vy) || 1;
    const stand = h.range > 250 ? 170 : 60;
    let x = front.x + (vx / l) * stand + (h.ai.side ? 40 : -40), y = front.y + (vy / l) * stand;
    const tw = underEnemyTower(G, h, x, y, 60);
    if (tw && mine.filter((c) => D2(c, tw) < tw.range ** 2).length < 2) { x = front.x + (vx / l) * (stand + 360); y = front.y + (vy / l) * (stand + 360); }
    moveIfFar(G, h, x, y, 110);
    return;
  }
  // 沒有小兵：打附近的野怪或回塔下等
  if (h.hp > h.maxHp * 0.6 && G.t > 60) {
    const camp = G.camps.find((c) => c.ids.some((id) => get(G, id)) && (c.x - h.x) ** 2 + (c.y - h.y) ** 2 < 1100 * 1100);
    if (camp) { const n = camp.ids.map((id) => get(G, id)).filter(Boolean).sort((a, b) => a.hp - b.hp)[0]; if (n) { attack(G, h, n); return; } }
  }
  const [x, y] = holdPoint(G, h, lane);
  moveIfFar(G, h, x + (h.ai.side ? 50 : -50), y, 140);
}

function shop(G, h) {
  const T = G.T, list = T.builds[T.heroBuild[h.key]];
  if (!list) return;
  // 回血果子：血少又沒有就買
  const i = h.ai.buildI;
  if (i >= list.length) {
    // 出完裝：有錢就叫援軍
    if (h.gold > 900 && G.teams[h.team].reinfCd <= G.t && h.respawnT <= 0) cmd(G, h, { c: 'reinf', lane: h.lane });
    return;
  }
  const id = list[i];
  const { cost } = priceFor(G, h, id);
  if (h.gold >= cost) {
    const n = h.items.length + h.stash.length;
    const I = T.items[id];
    if (n >= 6 && !I.from) { h.ai.buildI++; return; }
    cmd(G, h, { c: 'buy', i: id });
    h.ai.buildI++;
  }
  // 喝果子
  if (h.respawnT <= 0 && h.hp < h.maxHp * 0.55 && !h.buffs.some((b) => b.k === 'item_fruit')) {
    const s = h.items.findIndex((it) => it.id === 'fruit');
    if (s >= 0) cmd(G, h, { c: 'use', s });
  }
  if (h.respawnT <= 0 && h.mp < h.maxMp * 0.3 && !h.buffs.some((b) => b.k === 'item_tea')) {
    const s = h.items.findIndex((it) => it.id === 'tea');
    if (s >= 0) cmd(G, h, { c: 'use', s });
  }
}
