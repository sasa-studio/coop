// 電腦對手（用陣營打）：跟玩家用同一套指令，蓋房子、採集、升紀元、練兵、打過來。
// 只用 G.rand，不用 Math.random／時間，連線時兩邊算出來一樣。
import { cmdTrain, cmdBuild, cmdResearch, cmdSmart, cmdMove, cmdSkill, canPlace, canAfford, whyCant, researchId, researchCost, foe, coreOf, nearestRes, get, udef, trainId } from './sim.js';

const d2 = (ax, ay, bx, by) => (ax - bx) * (ax - bx) + (ay - by) * (ay - by);
const BEATS = { melee: 'ranged', ranged: 'fast', fast: 'melee', heavy: 'ranged' }; // 「對方很多 X」→ 練 BEATS[X]

export function playerAiInit(G, P) {
  const D = G.tuning.ai.player[P.diffKey] || G.tuning.ai.player.normal;
  P.ai = { thinkT: 1 + P.i * 0.13, wave: 0, attackAt: D.attackAt, attacking: false, rally: null, lastSeen: {}, defendT: 0, armyGoal: null, buildFails: 0 };
}

function mine(G, P, pred) { return G.list.filter((e) => !e.dead && e.team === P.i && pred(e)); }
const role = (G, u) => udef(G, u).role;

export function playerAiStep(G, P, dt) {
  const A = P.ai;
  if (!A || G.over) return;
  const D = G.tuning.ai.player[P.diffKey] || G.tuning.ai.player.normal;
  A.thinkT -= dt;
  heroSkill(G, P);
  if (A.thinkT > 0) return;
  A.thinkT = 1 / D.apm;

  const core = coreOf(G, P.i);
  if (!core) return;
  const units = mine(G, P, (e) => e.kind === 'unit');
  const workers = units.filter((u) => role(G, u) === 'worker');
  const army = units.filter((u) => role(G, u) !== 'worker' && role(G, u) !== 'hero');
  const hero = get(G, P.heroId);
  const blds = mine(G, P, (e) => e.kind === 'building');
  const done = (t) => blds.filter((b) => b.type === t && b.built >= 1);
  const any = (t) => blds.filter((b) => b.type === t);
  const queued = (id) => blds.reduce((s, b) => s + b.queue.filter((q) => q.id === id).length, 0);
  const wid = trainId(G, P.i, 'worker');

  // ---------- 經濟 ----------
  const wantW = D.workers;
  const res = P.res;
  const saving = savingFor(G, P, workers.length, done('barracks').length, army.length, wantW);
  if (workers.length + queued(wid) < wantW && core.queue.length < 2 && canAffordKeep(G, P, G.tuning.units[wid].cost, saving)) cmdTrain(G, P.i, core.id, 'worker');

  // 房子
  const building = blds.some((b) => b.built < 1 && b.type === 'house');
  if (P.popCap < G.tuning.popMax && P.pop + 3 + core.queue.length >= P.popCap && !building) tryBuild(G, P, 'house', core, workers, 4, 11);

  // 營房
  const nb = any('barracks').length;
  // 最多幾間看難度（tuning ai.player.*.barracks）：輕鬆只蓋兩間，後期的兵才不會一波比一波多得太快
  if (nb < (D.barracks || 3) && ((nb === 0 && workers.length >= 7) || (nb === 1 && P.age >= 2 && workers.length >= 14 && res.wood > 250) || (nb === 2 && P.age >= 3 && res.wood > 400))) tryBuild(G, P, 'barracks', core, workers, 5, 12);

  // 倉庫：木頭／金沙離最近的放置點太遠
  if (any('storage').length < 3 && workers.length >= 6 && !blds.some((b) => b.built < 1 && b.type === 'storage')) {
    for (const k of ['wood', 'sand']) {
      const r = nearestRes(G, P.i, core.x, core.y, k, G.T * 22);
      if (!r) continue;
      const drops = blds.filter((b) => b.built >= 1 && G.tuning.buildings[b.type].drop);
      const near = drops.some((b) => d2(b.x, b.y, r.x, r.y) < (G.T * 7) * (G.T * 7));
      if (!near) { if (tryBuild(G, P, 'storage', r, workers, 2, 5)) break; }
    }
  }
  // 果園：附近的果叢快採完了
  const bushes = G.list.filter((e) => !e.dead && e.kind === 'res' && e.res === 'food' && (G.revealAll || P.explored[e.ty * G.N + e.tx]) && d2(e.x, e.y, core.x, core.y) < (G.T * 14) * (G.T * 14)).length;
  const wantFarms = Math.min(12, Math.ceil(workers.length * 0.45) - Math.floor(bushes / 2));
  if (any('farm').length < wantFarms && res.wood >= 60 && !blds.some((b) => b.built < 1 && b.type === 'farm')) tryBuild(G, P, 'farm', core, workers, 3, 9);

  // 升紀元與科技
  const bar = done('barracks')[0];
  if (P.age === 1 && bar && workers.length >= Math.min(wantW, 12) && !queued('age2')) cmdResearch(G, P.i, core.id, 'age2');
  if (P.age === 2 && workers.length >= Math.min(wantW, 17) && done('barracks').length && !queued('age3') && army.length >= 6) cmdResearch(G, P.i, core.id, 'age3');
  const eco = researchId(G, P.i, 'eco');
  if (eco && !P.done[eco] && workers.length >= 8 && !queued(eco) && core.queue.length < 2 && !whyCant(G, P.i, 'research', eco)) cmdResearch(G, P.i, core.id, 'eco');
  if (P.age >= 2 && bar) {
    for (const slot of ['tech2', 'tech3', 'tech1']) {
      const rid = researchId(G, P.i, slot);
      if (!rid || P.done[rid] || queued(rid)) continue;
      const { cost } = researchCost(G, rid);
      if (canAffordKeep(G, P, cost, { food: 150, wood: 50, sand: 50 }) && bar.queue.length < 2) { cmdResearch(G, P.i, bar.id, slot); break; }
    }
  }
  // 防禦塔（困難才蓋）
  if (P.diffKey === 'hard' && P.age >= 2 && any('castle').length < 2 && res.sand > 250 && res.wood > 150) tryBuild(G, P, 'castle', core, workers, 5, 8);

  // 閒著的工人：補最缺的資源
  assignWorkers(G, P, workers, core, saving);

  // ---------- 練兵 ----------
  const enemyRoles = countEnemyRoles(G, P);
  // 輕鬆：隔一段時間才下一張練兵單（tuning ai.player.easy.trainEvery）。以前輕鬆的工人少、錢都拿去練兵，
  // 20 分鐘內練出來的兵反而比普通還多
  const pace = D.trainEvery || 0;
  for (const b of done('barracks')) {
    if (b.queue.length >= 2) continue;
    if (pace && G.t < (A.nextTrain || 0)) break;
    const slot = pickUnit(G, P, enemyRoles);
    const id = trainId(G, P.i, slot);
    if (!whyCant(G, P.i, 'unit', id) && canAffordKeep(G, P, G.tuning.units[id].cost, saving)) { cmdTrain(G, P.i, b.id, slot); A.nextTrain = G.t + pace; }
    if (!b.rally) b.rally = { x: core.x + (G.N * G.T / 2 - core.x) * 0.25, y: core.y + (G.N * G.T / 2 - core.y) * 0.25, id: 0 };
  }

  // ---------- 打仗 ----------
  const threat = threatNear(G, P, blds);
  const fighters = army.concat(hero ? [hero] : []);
  if (threat) {
    A.defendT = G.t + 8;
    const ids = fighters.filter((u) => !u.order || u.order.type !== 'attack').map((u) => u.id);
    if (ids.length) cmdMove(G, P.i, ids, threat.x, threat.y, true);
    // 危急：工人也拿起來打
    const near = G.list.filter((e) => !e.dead && e.kind === 'unit' && foe(G, P.i, e.team) && d2(e.x, e.y, core.x, core.y) < 360 * 360).length;
    if (near > army.length + 3) cmdSmart(G, P.i, workers.filter((w) => d2(w.x, w.y, core.x, core.y) < 500 * 500).map((w) => w.id), threat.x, threat.y, threat.id);
    return;
  }
  if (A.attacking) {
    if (army.length < Math.max(3, A.sentWith * 0.3)) {
      A.attacking = false;
      const rp = rallyPoint(G, core);
      cmdMove(G, P.i, fighters.map((u) => u.id), rp.x, rp.y, false);
    } else {
      const tg = enemyTarget(G, P, core);
      const idle = fighters.filter((u) => !u.order);
      if (tg && idle.length) cmdMove(G, P.i, idle.map((u) => u.id), tg.x, tg.y, true);
    }
    return;
  }
  const first = G.t >= D.firstAttack;
  // 等太久還湊不滿：有 6 個以上就先打一波，不要兩邊乾瞪眼
  const restless = first && army.length >= 6 && G.t > (A.forceAt || D.firstAttack + 240);
  if (first && (army.length >= A.attackAt || restless)) {
    const tg = enemyTarget(G, P, core);
    if (tg) {
      A.attacking = true; A.wave++; A.sentWith = army.length; A.forceAt = G.t + 240;
      A.attackAt = Math.min(G.tuning.popMax - wantW, D.attackAt + A.wave * 3);
      cmdMove(G, P.i, fighters.map((u) => u.id), tg.x, tg.y, true);
      G.events.push({ type: 'aiAttack', p: P.i, n: army.length, x: core.x, y: core.y });
    }
  } else {
    // 沒事：在集合點等
    const rp = rallyPoint(G, core);
    const loose = fighters.filter((u) => !u.order && d2(u.x, u.y, rp.x, rp.y) > 220 * 220);
    if (loose.length) cmdMove(G, P.i, loose.map((u) => u.id), rp.x, rp.y, true);
  }
}

function rallyPoint(G, core) {
  const W = G.N * G.T;
  return { x: core.x + (W / 2 - core.x) * 0.22, y: core.y + (W / 2 - core.y) * 0.22 };
}

// 升紀元前先存錢：升級那一刻要用的資源不要拿去練兵
// 門檻要跟「可以開始升級」的條件一樣（工人 12／17 個）。以前早兩個人就開始存（10／16 個），
// 結果存錢擋住練工人、工人不夠又不能升級，營房蓋得早的那幾場會卡一兩分鐘：果子堆到三四百，工人停在 10 個
// 升琉璃紀要留足（重兵、快兵、科技都靠它）；升星砂紀只留八成五，兵照練，營房排滿了自然存得到。
// 以前兩個都只留 85%：果子在 340～390 之間一直被拿去練工人和小兵，永遠存不到升琉璃紀要的 400
function savingFor(G, P, nw, nb, na = 99, wantW = 99) {
  if (P.age === 1 && nb && nw >= Math.min(wantW, 12)) return G.tuning.ages[1].cost;
  if (P.age === 2 && nw >= Math.min(wantW, 17) && na >= 6) { // 先有 6 個兵才存錢升星砂紀
    const c = G.tuning.ages[2].cost, keep = {};
    for (const k in c) keep[k] = c[k] * 0.85;
    return keep;
  }
  return null;
}
function canAffordKeep(G, P, cost, keep) {
  if (!canAfford(G, P.i, cost)) return false;
  if (!keep) return true;
  for (const k in cost) if ((P.res[k] || 0) - cost[k] < (keep[k] || 0) && cost[k] > 0) return false;
  return true;
}

function wantMix(P, avail) {
  const w = P.age === 1 ? { food: 0.5, wood: 0.38, sand: 0.12 } : P.age === 2 ? { food: 0.45, wood: 0.25, sand: 0.3 } : { food: 0.42, wood: 0.26, sand: 0.32 };
  for (const k in w) { const v = avail(k); if (v > 700) w[k] *= 0.3; else if (v > 400) w[k] *= 0.6; else if (v < 120) w[k] *= 1.4; }
  return w;
}

// 這塊果園現在有沒有人顧（去放果子的路上也算有）
function farmFree(G, f) {
  const u = f.farmer && get(G, f.farmer);
  const o = u && !u.dead && u.order;
  return !(o && ((o.type === 'gather' && o.id === f.id) || (o.type === 'return' && o.back === f.id)));
}
// 這個工人是不是在顧果園
function onFarm(G, w) {
  const o = w.order;
  const t = o && (o.type === 'gather' ? get(G, o.id) : o.type === 'return' && o.back ? get(G, o.back) : null);
  return !!t && t.kind === 'building';
}

function assignWorkers(G, P, workers, core, saving) {
  const res = P.res, ks = ['food', 'wood', 'sand'];
  const farms = G.list.filter((b) => !b.dead && b.team === P.i && b.kind === 'building' && b.built >= 1 && G.tuning.buildings[b.type].farm);
  const taken = new Set(); // 這一輪已經派人去的果園
  // 派去採某一種：果子先補空著的果園（蓋了就要有人顧），再找最近的資源點
  const send = (w, k) => {
    let tg = null;
    if (k === 'food') { tg = farms.find((f) => !taken.has(f.id) && farmFree(G, f)); if (tg) taken.add(tg.id); }
    if (!tg) tg = nearestRes(G, P.i, w.x, w.y, k, G.T * 30);
    if (!tg) return false;
    cmdSmart(G, P.i, [w.id], tg.x, tg.y, tg.id);
    return true;
  };
  const on = (k) => workers.filter((w) => w.order && (w.order.type === 'gather' || w.order.type === 'return') && w.order.res === k).length;
  // 真的能花的＝手上的扣掉要留著升紀元的
  const avail = (k) => res[k] - ((saving && saving[k]) || 0);

  // 某一種見底、另一種堆很多：抽兩個人過去。
  // 以前看帳面數字（低於 250 才算缺、別種要超過 600 而且是 3 倍）。存錢升級時果子帳面 500 其實一顆都不能花，
  // 沒有人會去補，結果 20 個工人全在砍木頭、木頭堆到兩千、果園空著、兵練不出來
  const poor = ks.reduce((a, k) => (avail(k) < avail(a) ? k : a), 'food');
  const rich = ks.reduce((a, k) => (avail(k) > avail(a) ? k : a), 'food');
  if (poor !== rich && avail(poor) < 150 && avail(rich) > 500) {
    const movable = workers.filter((w) => w.order && w.order.type === 'gather' && w.order.res === rich && w.carry.n <= 4 && !(rich === 'food' && onFarm(G, w)));
    const n = Math.min(2, on(rich) - 2, movable.length);
    for (let i = 0; i < n; i++) if (!send(movable[i], poor)) break;
  }
  // 正在存錢升琉璃紀，缺的那一種卻沒幾個人在採：從已經存夠的那種抽人過去
  // （常常果子 350、金沙只差 50，沒人去採，就這樣卡在細沙紀好幾分鐘）。
  // 只管第一次升級：升星砂紀是邊練兵邊存，交給上面那條就好
  if (saving && P.age === 1) {
    for (const k of ks) {
      if (res[k] >= (saving[k] || 0)) continue;
      // 差一點點（100 以內）派 2 個就夠；差很多才派兩成的人
      const want = saving[k] - res[k] <= 100 ? 2 : Math.max(2, Math.round(workers.length * 0.2)), have = on(k);
      if (have >= want) continue;
      const from = ks.filter((d) => d !== k && res[d] >= (saving[d] || 0)).sort((a, b) => on(b) - on(a))[0];
      if (!from || on(from) <= 3) continue;
      let moved = 0;
      for (const w of workers) {
        const o = w.order;
        if (moved >= want - have) break;
        if (!o || o.type !== 'gather' || o.res !== from || w.carry.n > 4 || onFarm(G, w)) continue;
        if (!send(w, k)) break;
        moved++;
      }
    }
  }

  // 閒著的人：依「最缺人」的順序一種一種試，那一種附近沒得採就換下一種（以前直接改去砍木頭）
  const idle = workers.filter((w) => !w.order);
  if (!idle.length) return;
  const count = { food: on('food'), wood: on('wood'), sand: on('sand') };
  const want = wantMix(P, avail);
  const total = workers.length;
  for (const w of idle) {
    const order = ks.slice().sort((a, b) => (want[b] * total - count[b]) - (want[a] * total - count[a]));
    for (const k of order) if (send(w, k)) { count[k]++; break; }
  }
  void core;
}

// 在 near 附近找空地：一圈一圈往外找，四周留一格走路
function tryBuild(G, P, type, near, workers, r0, r1) {
  const d = G.tuning.buildings[type];
  if (whyCant(G, P.i, 'building', type)) return false;
  const T = G.T, N = G.N;
  const cx = Math.round(near.x / T - d.w / 2), cy = Math.round(near.y / T - d.h / 2);
  const off = (P.i * 5 + (P.ai.buildFails || 0)) % 8;
  for (let r = r0; r <= r1; r++) {
    const pts = [];
    for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) === r) pts.push([x, y]);
    for (let k = 0; k < pts.length; k++) {
      const [x, y] = pts[(k + off * 3) % pts.length];
      if (!roomy(G, x, y, d.w, d.h, N) || !canPlace(G, P.i, type, x, y)) continue;
      const bx = (x + d.w / 2) * T, by = (y + d.h / 2) * T;
      // 顧果園的人排最後：以前常把他們叫去蓋房子，蓋完不會回去，果園就空在那裡
      const ws = workers.filter((w) => !w.order || w.order.type === 'gather' || w.order.type === 'return').sort((a, b) => (onFarm(G, a) ? 1 : 0) - (onFarm(G, b) ? 1 : 0) || d2(a.x, a.y, bx, by) - d2(b.x, b.y, bx, by) || a.id - b.id).slice(0, d.w >= 3 ? 3 : 2);
      if (!ws.length) return false;
      if (cmdBuild(G, P.i, type, x, y, ws.map((w) => w.id))) return true;
    }
  }
  P.ai.buildFails = (P.ai.buildFails || 0) + 1;
  return false;
}
function roomy(G, x, y, w, h, N) {
  for (let yy = y - 1; yy <= y + h; yy++) for (let xx = x - 1; xx <= x + w; xx++) {
    if (xx < 0 || yy < 0 || xx >= N || yy >= N) return false;
    if (G.placeBlock[yy * N + xx]) return false;
  }
  return true;
}

function countEnemyRoles(G, P) {
  const c = { melee: 0, ranged: 0, heavy: 0, fast: 0 };
  for (const e of G.list) {
    if (e.dead || e.kind !== 'unit' || !foe(G, P.i, e.team)) continue;
    const r = G.tuning.units[e.type].role;
    if (c[r] !== undefined) c[r]++;
  }
  return c;
}

function pickUnit(G, P, enemy) {
  const age2 = P.age >= 2;
  const roll = G.rand();
  let top = null, tn = 2;
  for (const k in enemy) if (enemy[k] > tn) { tn = enemy[k]; top = k; }
  if (top && roll < 0.5) { const want = BEATS[top]; if (age2 || (want !== 'heavy' && want !== 'fast')) return want; }
  if (!age2) return roll < 0.75 ? 'melee' : 'ranged';
  return roll < 0.35 ? 'melee' : roll < 0.65 ? 'ranged' : roll < 0.85 ? 'heavy' : 'fast';
}

function threatNear(G, P, blds) {
  let best = null, bd = 520 * 520;
  for (const e of G.list) {
    if (e.dead || e.kind !== 'unit' || !foe(G, P.i, e.team)) continue;
    for (const b of blds) { const d = d2(e.x, e.y, b.x, b.y); if (d < bd) { bd = d; best = e; } }
  }
  return best;
}

function enemyTarget(G, P, core) {
  let best = null, bd = Infinity;
  for (const Q of G.players) {
    if (Q.defeated || !foe(G, P.i, Q.i)) continue;
    const c = coreOf(G, Q.i);
    if (c) { const d = d2(c.x, c.y, core.x, core.y); if (d < bd) { bd = d; best = c; } }
  }
  if (best) {
    // 先打擋在路上的建築
    let near = null, nd = Infinity;
    for (const e of G.list) {
      if (e.dead || e.kind !== 'building' || !foe(G, P.i, e.team)) continue;
      const d = d2(e.x, e.y, core.x, core.y);
      if (d < nd) { nd = d; near = e; }
    }
    return near && nd < bd * 0.6 ? near : best;
  }
  return null;
}

function heroSkill(G, P) {
  const h = get(G, P.heroId);
  if (!h || G.t < P.skillReadyAt) return;
  const sk = udef(G, h).skill;
  let foes = 0, hurt = 0;
  const R = sk.r * (P.age >= 3 ? 1.3 : 1);
  for (const e of G.list) {
    if (e.dead || e.kind !== 'unit') continue;
    const d = d2(e.x, e.y, h.x, h.y);
    if (foe(G, P.i, e.team) && d < R * R) foes++;
    else if (e.team === P.i && d < R * R && e.hp < e.maxHp * 0.6) hurt++;
  }
  if (foes >= 3 || (sk.kind === 'splash' && hurt >= 3 && foes >= 1)) cmdSkill(G, P.i);
}
