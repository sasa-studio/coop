// 電腦英雄：跟玩家一樣只能下指令（走、打、放技能、買東西），連線時也由房主替它們想。
import { applyCmd, get, lanePts, canLearn, whyCant, atLevel, armorOf, protectedBuilding, blockedAt, SKEYS, priceFor, LANES } from './sim.js';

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
function myHitOn(h, e) { const a = armorOf(e); return h.atk * (1 - (0.06 * a) / (1 + 0.06 * a)); }

// ---- 沙堡紀律：電腦不衝塔、不追進塔下、不闖對面的沙浴池 ----
// 這座沙堡底下有幾隻自己的小兵在扛
function towerCover(G, h, tw) { let n = 0; for (const c of G.ents) if (!c.dead && c.kind === 'creep' && c.team === h.team && c.hp > tw.atk && D2(c, tw) < tw.range * tw.range) n++; return n; }
// 站在 (x,y) 會不會挨打：在敵方沙堡射程內，而且扛塔的小兵不到 2 隻（或它已經瞄準我）；對面的沙浴池永遠會打。
// strict：要去打塔下的英雄時用，一出手沙堡就會轉頭打我，所以有小兵扛也算危險。
function dangerAt(G, h, x, y, pad = 30, strict = false) {
  for (const t of G.ents) {
    if (t.dead || t.kind !== 'tower' || t.team === h.team) continue;
    if ((t.x - x) ** 2 + (t.y - y) ** 2 >= (t.range + pad) ** 2) continue;
    if (strict || t.target === h.id || towerCover(G, h, t) < 2) return t;
  }
  const F = G.T.fountain, [ex, ey] = G.T.teams[1 - h.team].fountain;
  if ((ex - x) ** 2 + (ey - y) ** 2 < (F.range + pad) ** 2) return { fountain: true, x: ex, y: ey, range: F.range };
  return null;
}
// 走過去打 t 的時候，腳會停在哪
function standAt(h, t) {
  const d = DIST(h, t) || 1, R = h.range + h.r + (t.r || 0) - 10;
  if (d <= R) return [h.x, h.y];
  const k = (d - R) / d;
  return [h.x + (t.x - h.x) * k, h.y + (t.y - h.y) * k];
}
// 可以去打這個英雄嗎：他躲在沙堡底下就不追，除非兩三下能收掉、自己血也夠
function fightOk(G, h, t, hp) {
  const [x, y] = standAt(h, t);
  const tw = dangerAt(G, h, x, y, h.r + 20, true);
  if (!tw) return true;
  return !tw.fountain && hp > 0.6 && t.hp < myHitOn(h, t) * 2.2 && DIST(h, t) < h.range + h.r + t.r + 160;
}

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
  if (atHome && (hp < 0.92 || h.mp < h.maxMp * 0.5)) {
    A.mode = 'lane'; A.why = 'home'; A.fight = null;
    // 有人追進家裡：沙浴池會幫忙打，站在池子射程裡還手，不要呆呆挨打
    const FR = T.fountain.range - 40;
    const near = visibleEnemies(G, h, h.range + h.r + 160, ['hero', 'creep']).filter((e) => (e.x - fx) ** 2 + (e.y - fy) ** 2 < FR * FR).sort((a, b) => a.hp - b.hp)[0];
    if (near) attack(G, h, near);
    else moveIfFar(G, h, fx + (h.team ? -150 : 150), fy + (h.team ? 150 : -150));
    return;
  }
  if (h.recallT > 0) {
    // 唸到一半有人靠近、或站的地方會挨塔打：改用走的（原地唸只會一直被打斷）
    if (visibleEnemies(G, h, 700, ['hero']).length || dangerAt(G, h, h.x, h.y, h.r + 60, true)) cmd(G, h, { c: 'move', x: fx, y: fy });
    return;
  }
  const foes = visibleEnemies(G, h, 950, ['hero']);
  // 撤退：一旦決定撤就撤到底（血回到一定程度才回頭），不要走兩步又回去
  if (A.mode !== 'retreat' && (hp < P.retreat || (h.mp < 40 && hp < 0.45))) A.mode = 'retreat';
  if (A.mode === 'retreat') {
    if (hp > P.retreat + 0.4 && !foes.length) A.mode = 'lane';
    else {
      // 還在敵方沙堡射程裡：先用最短的路退出去，出來了才談回家
      const dz = dangerAt(G, h, h.x, h.y, h.r + 30, true);
      A.why = 'retreat';
      if (dz) { escape(G, h, P, fx, fy); const [x, y] = leaveTower(G, h, dz); moveIfFar(G, h, x, y, 100); return; }
      // 兩秒沒挨打、附近沒敵人才原地唸回家；不然用走的
      if (h.calmT > 2 && !foes.length && !visibleEnemies(G, h, 650, ['creep', 'neutral']).length) { A.why = 'recall'; cmd(G, h, { c: 'recall' }); return; }
      escape(G, h, P, fx, fy);
      if (!goSafe(G, h, fx, fy, 200) && h.calmT > 1 && !foes.length) { A.why = 'recall'; cmd(G, h, { c: 'recall' }); }
      return;
    }
  }
  // 沙堡紀律：腳下會挨敵方沙堡（或對面沙浴池）打，就先退出射程。只有眼前的人剩一口氣才硬吃一兩下
  const tw = dangerAt(G, h, h.x, h.y, h.r + 30, hp < 0.4);
  if (tw) {
    const ft = A.fight ? get(G, A.fight) : null;
    const finish = ft && !tw.fountain && hp > 0.5 && ft.hp < myHitOn(h, ft) * 2.2 && DIST(h, ft) < h.range + h.r + ft.r + 120;
    if (!finish) {
      A.fight = null;
      if (hp < 0.5) escape(G, h, P, fx, fy);
      const [x, y] = leaveTower(G, h, tw);
      A.why = 'tower'; moveIfFar(G, h, x, y, 120);
      return;
    }
  }
  // 打架：決定打就至少打 2.5 秒，不要一直猶豫
  let fight = A.fight ? get(G, A.fight) : null;
  if (fight && (fight.respawnT > 0 || !G.vis[h.team].has(fight.id) || G.t > A.fightUntil || DIST(h, fight) > 1000)) fight = A.fight = null;
  // 對方躲進沙堡底下就放手，不追進去
  if (fight && !fightOk(G, h, fight, hp)) fight = A.fight = null;
  if (!fight && foes.length) {
    const target = foes.slice().sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp + (DIST(h, a) - DIST(h, b)) / 1500)[0];
    const allies = G.heroes.filter((a) => a.team === h.team && a.respawnT <= 0 && D2(a, target) < 1000 * 1000);
    const enemies = G.heroes.filter((a) => a.team !== h.team && a.respawnT <= 0 && G.vis[h.team].has(a.id) && D2(a, target) < 900 * 900);
    const power = (L) => L.reduce((s, a) => s + a.hp * (1 + a.level * 0.08) + (a.atk || 0) * 8, 0);
    const ratio = power(allies) / Math.max(1, power(enemies));
    const low = target.hp / target.maxHp;
    let good = ratio >= 1.05 || (low < 0.3 && hp > 0.4) || (ratio >= 0.85 && hp > 0.6 && low < 0.6);
    if (good && !fightOk(G, h, target, hp)) good = false;
    // 追不到的不追：離得遠、對方血又還多
    if (good && low > 0.35 && DIST(h, target) > h.range + 520) good = false;
    if (good) { fight = target; A.fight = target.id; A.fightUntil = G.t + 2.5 + G.rand(); }
    else if (DIST(h, target) < target.range + 260 && (ratio < 0.75 || hp < 0.5)) { A.backUntil = G.t + 1.5; A.threat = target.id; A.threatUntil = G.t + 5; }
  }
  if (fight) {
    useSkills(G, h, fight, P);
    A.why = 'fight'; attack(G, h, fight);
    return;
  }
  // 對面比較強：沿著路往回退一小段（不退過自己的沙堡），不要整路跑回塔下又跑回來
  if (A.backUntil > G.t) { if (hp < 0.45) escape(G, h, P, fx, fy); A.why = 'back'; const [x, y] = backPoint(G, h, lane); goSafe(G, h, x, y, 120); return; }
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

// 對面比較強時退到哪：沿著路往回 420，最多退到自己沙堡後面那個等兵點
function backPoint(G, h, lane) {
  const pts = lanePts(G.T, lane, h.team);
  const hold = along(pts, ...holdPoint(G, h, lane)), me = along(pts, h.x, h.y);
  return pointAt(pts, me > hold ? Math.max(hold, me - 420) : me);
}
// 從會打我的沙堡底下退出來：從塔心往外直直退到射程外（最短的路）；那邊出不去才沿著路退回自己這邊
function leaveTower(G, h, tw) {
  const [fx, fy] = G.T.teams[h.team].fountain;
  let dx = h.x - tw.x, dy = h.y - tw.y, d = Math.hypot(dx, dy);
  if (d < 1) { dx = fx - tw.x; dy = fy - tw.y; d = Math.hypot(dx, dy) || 1; }
  const R = tw.range + h.r + 150, a0 = Math.atan2(dy, dx);
  // 每個方向的出口都算一算：走出去要挨打多久＋出去之後離家多遠。
  // 平常就是直直往外退；人已經繞到沙堡後面（靠對方家那一側）時，寧可多挨一下往自己家那邊出去，不要越退越深
  let best = null, bs = Infinity;
  for (const off of [0, 0.45, -0.45, 0.9, -0.9, 1.4, -1.4, 2, -2, 2.6, -2.6, Math.PI]) {
    const x = tw.x + Math.cos(a0 + off) * R, y = tw.y + Math.sin(a0 + off) * R;
    if (blockedAt(G, x, y) || dangerAt(G, h, x, y, h.r + 30, true)) continue;
    if (Math.abs(off) < 1 && blockedAt(G, (x + h.x) / 2, (y + h.y) / 2)) continue;
    const c = Math.hypot(x - h.x, y - h.y) + 0.5 * Math.hypot(x - fx, y - fy);
    if (c < bs) { bs = c; best = [x, y]; }
  }
  if (best) return best;
  if (tw.fountain) return [fx, fy];
  const pts = lanePts(G.T, tw.lane, h.team);
  const s = along(pts, tw.x, tw.y) - tw.range - 170;
  return s > 200 ? pointAt(pts, s) : [fx, fy];
}
// 走過去的路上會穿過挨打的地方：目的地本身在裡面就走到圈外等（等小兵先進去扛）；
// 目的地安全、只是路會穿過去（例如人在敵方沙堡後面要回家），就沿著圈外繞。回傳有沒有路可走
function goSafe(G, h, x, y, tol = 110, strict = false) {
  const A = h.ai, pad = h.r + 40;
  const here = dangerAt(G, h, h.x, h.y, pad, strict);
  const hit = (px, py) => {
    const z = dangerAt(G, h, px, py, pad, strict);
    if (!z) return null;
    // 自己已經站在這一圈裡：往外走的那幾步不算危險（不然會站在原地挨打）
    if (here && (z === here || (z.fountain && here.fountain)) && (z.x - px) ** 2 + (z.y - py) ** 2 > (z.x - h.x) ** 2 + (z.y - h.y) ** 2 + 400) return null;
    return z;
  };
  const dx = x - h.x, dy = y - h.y, L = Math.hypot(dx, dy);
  const n = Math.max(1, Math.min(14, Math.ceil(L / 90)));
  let gx = h.x, gy = h.y, z = null;
  for (let i = 1; i <= n && !z; i++) {
    const px = h.x + (dx * i) / n, py = h.y + (dy * i) / n;
    z = hit(px, py);
    if (!z) { gx = px; gy = py; }
  }
  if (!z) { moveIfFar(G, h, x, y, tol); return true; }
  const edge = () => {
    if ((gx - h.x) ** 2 + (gy - h.y) ** 2 < 50 * 50) { if (h.order && h.order.t === 'move') cmd(G, h, { c: 'stop' }); return false; }
    moveIfFar(G, h, gx, gy, tol); return true;
  };
  if (hit(x, y)) return edge();
  const R = z.range + pad + 90, a0 = Math.atan2(h.y - z.y, h.x - z.x);
  let best = null, bs = Infinity;
  for (const sgn of [1, -1]) {
    const a = a0 + sgn * 0.55, wx = z.x + Math.cos(a) * R, wy = z.y + Math.sin(a) * R;
    if (blockedAt(G, wx, wy) || hit(wx, wy)) continue;
    // 選了一邊就繞到底，不要左右換來換去
    const c = Math.hypot(wx - x, wy - y) - (A.detour === sgn && A.detourUntil > G.t ? 500 : 0);
    if (c < bs) { bs = c; best = [wx, wy, sgn]; }
  }
  if (!best) return edge();
  A.detour = best[2]; A.detourUntil = G.t + 3;
  moveIfFar(G, h, best[0], best[1], 80);
  return true;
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
  const ahead = mine.map((c) => along(pts, c.x, c.y)).filter((s) => s > holdS - 100).sort((a, b) => b - a);
  const front = ahead.length > 0;
  const foes = visibleEnemies(G, h, 750, ['creep']);
  // 剛剛逼我後退的那個人還在附近：他打得到的地方先不要靠過去（不然退一步又走回去，一直來回）
  const A = h.ai, thr = A.threatUntil > G.t ? get(G, A.threat) : null;
  const zoneR = thr && thr.respawnT <= 0 && G.vis[h.team].has(thr.id) ? thr.range + thr.r + 300 : 0;
  const zoned = (x, y) => zoneR > 0 && (thr.x - x) ** 2 + (thr.y - y) ** 2 < zoneR * zoneR;
  // 正在打的小兵先打完
  const cur = h.order && h.order.t === 'attack' ? get(G, h.order.id) : null;
  const canKill = (e) => e.hp <= myHitOn(h, e) * (1.3 + (h.range > 250 ? 0.2 : 0));
  // 走過去打這隻小兵會不會站進沒人扛的沙堡射程（前期後期都一樣，不為了一隻小兵衝塔）
  const hp = h.hp / h.maxHp;
  const reach = (e) => { const [x, y] = standAt(h, e); return !dangerAt(G, h, x, y, h.r + 60, hp < 0.4) && !zoned(x, y); };
  if (cur && cur.kind === 'creep' && D2(cur, h) < 800 * 800 && reach(cur)) {
    // 打著的這隻還要很久，旁邊有一隻快死的就先去補
    const other = canKill(cur) ? null : foes.find((e) => e !== cur && canKill(e) && D2(e, h) < (h.range + 200) ** 2 && reach(e));
    if (!other || G.rand() > P.lastHit) return;
    h.ai.why = 'lasthit'; attack(G, h, other); return;
  }
  // 補刀優先；沒得補就打血最少的小兵（推線）
  if (foes.length) {
    const safe = foes.filter(reach);
    const kill = safe.filter(canKill).sort((a, b) => a.hp - b.hp)[0];
    if (kill && G.rand() < P.lastHit) { h.ai.why = 'lasthit'; attack(G, h, kill); return; }
    const t = safe.sort((a, b) => a.hp - b.hp)[0];
    if (t && (h.ai.diff !== 'easy' || G.rand() < 0.7)) { h.ai.why = 'creep'; attack(G, h, t); return; }
  }
  // 拆塔：自己的小兵在塔下扛
  const tws = enemyTowers(G, h.team).filter((t) => D2(t, h) < 1100 * 1100 && !protectedBuilding(G, t));
  for (const t of tws) {
    const tanks = mine.filter((c) => D2(c, t) < (t.kind === 'core' ? 600 : t.range) ** 2).length;
    const tget = t.target ? get(G, t.target) : null;
    if ((tanks >= 2 || t.kind === 'core') && !(tget && tget.id === h.id) && h.hp > h.maxHp * 0.45) {
      // 打大沙漏要從路的這一頭打，不要繞到沙浴池那一側挨轟
      if (dangerAt(G, h, ...standAt(h, t), h.r + 20)) {
        if (t.kind !== 'core') continue;
        const L = along(pts, t.x, t.y);
        const [x, y] = pointAt(pts, L - (h.range + h.r + t.r - 30));
        if (dangerAt(G, h, x, y, h.r + 20)) continue;
        if ((h.x - x) ** 2 + (h.y - y) ** 2 > 60 * 60) { h.ai.why = 'core'; moveIfFar(G, h, x, y, 40); return; }
      }
      h.ai.why = 'siege'; attack(G, h, t); return;
    }
  }
  if (front) {
    // 站在前線後面一點。前線取最前面三隻小兵的平均，小兵一死一活時位置才不會跳來跳去
    const top = ahead.slice(0, 3), sF = top.reduce((a, b) => a + b, 0) / top.length;
    let s = sF - (h.range > 250 ? 200 : 90);
    const at = (v) => { const [x, y] = pointAt(pts, v); return [x + (A.side ? 40 : -40), y + (A.side ? -30 : 30)]; };
    // 那個位置會挨塔打（小兵還沒進塔下扛）或有人守著，就再往後站
    let [x, y] = at(s);
    for (let i = 0; i < 5 && s > holdS - 100 && (dangerAt(G, h, x, y, h.r + 60, hp < 0.5) || zoned(x, y)); i++) { s -= 180; [x, y] = at(s); }
    // 已經站得差不多就不動（差一點點就跟著挪，看起來像在前後抖）
    const meS = along(pts, h.x, h.y), off = (h.x - x) ** 2 + (h.y - y) ** 2;
    A.why = 'follow';
    if (Math.abs(meS - s) < 150 && off < 280 * 280 && !(h.order && h.order.t === 'move')) return;
    goSafe(G, h, x, y, 130, hp < 0.5);
    return;
  }
  // 沒有小兵：打附近的野怪或回塔下等
  if (h.hp > h.maxHp * 0.6 && G.t > 60) {
    const camp = G.camps.find((c) => c.ids.some((id) => get(G, id)) && (c.x - h.x) ** 2 + (c.y - h.y) ** 2 < 1100 * 1100);
    if (camp) { const n = camp.ids.map((id) => get(G, id)).filter(Boolean).sort((a, b) => a.hp - b.hp)[0]; if (n) { h.ai.why = 'camp'; attack(G, h, n); return; } }
  }
  const [x, y] = holdPoint(G, h, lane);
  h.ai.why = 'hold'; goSafe(G, h, x + (h.ai.side ? 50 : -50), y, 140);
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
