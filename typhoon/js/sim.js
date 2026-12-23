// 遊戲規則（純函式）：紅綠燈、天氣時間軸、外送單、闖紅燈判定。node 測試可以直接跑。
import { Ease } from './ease.js';
import { addressOf, SIGNS } from './citydata.js';
import { rng } from './util.js';

// 紅綠燈：x＝東西向車流、z＝南北向。回傳 'g' | 'y' | 'r'
export function lightState(inter, t, tr) {
  const g = tr.green, y = tr.yellow, C = 2 * (g + y);
  const k = (((t + inter.offset) % C) + C) % C;
  const x = k < g ? 'g' : k < g + y ? 'y' : 'r';
  const z = k < g + y ? 'r' : k < 2 * g + y ? 'g' : 'y';
  return { x, z };
}

// 天氣：依時間找出現在的階段，換階段時用 inOutCubic 混合（不線性）
const KEYS = ['rain', 'wind', 'wet', 'night'];
// intro=true：第一輪用 W.intro 的短秒數（首玩 2 分鐘內就進颱風），之後接回正常時間軸
export function weatherAt(t, W, intro = false) {
  if (intro && W.intro) {
    const n = W.intro.length, sum = W.intro.reduce((a, b) => a + b, 0);
    if (t < sum) return weatherAt(t, { ...W, phases: W.phases.map((p, i) => (i < n ? { ...p, dur: W.intro[i] } : p)) });
    return weatherAt(t - sum + phaseStart(n, W), W);
  }
  const ph = W.phases, total = ph.reduce((s, p) => s + p.dur, 0);
  let k = ((t % total) + total) % total, i = 0;
  while (k >= ph[i].dur) { k -= ph[i].dur; i++; }
  const cur = ph[i], prev = ph[(i - 1 + ph.length) % ph.length];
  const b = Ease.inOutCubic(Math.min(1, k / W.blend));
  const out = { index: i, id: cur.id, name: cur.name, t: k, left: cur.dur - k, blend: b, prevId: prev.id };
  for (const key of KEYS) out[key] = prev[key] + (cur[key] - prev[key]) * b;
  out.next = ph[(i + 1) % ph.length];
  return out;
}
export function phaseStart(index, W) { let s = 0; for (let i = 0; i < index; i++) s += W.phases[i].dur; return s; }

// 外送單
export function makeJob(city, rnd, px, pz, weatherId, J) {
  const shops = city.shops;
  const near = shops.map((s, i) => ({ i, d: Math.abs(s.x - px) + Math.abs(s.z - pz) })).filter((o) => o.d > 25 && o.d < 150);
  const pool = near.length ? near : shops.map((s, i) => ({ i, d: 0 }));
  const shop = shops[pool[Math.floor(rnd() * pool.length)].i];
  // 送達地點：一般樓的門口，離店 70～220 公尺
  const cands = city.lots.filter((l) => !l.big).map((l) => ({ l, d: Math.abs(l.fx - shop.x) + Math.abs(l.fz - shop.z) })).filter((o) => o.d > 70 && o.d < 220);
  const lot = (cands.length ? cands[Math.floor(rnd() * cands.length)] : { l: city.lots[0] }).l;
  const to = { x: lot.fx + lot.dir[0] * 1.8, z: lot.fz + lot.dir[1] * 1.8 };
  to.addr = addressOf(city, to.x, to.z);
  const dist = Math.abs(to.x - shop.x) + Math.abs(to.z - shop.z);
  const typhoon = weatherId === 'typhoon', rain = weatherId === 'shower' || weatherId === 'pre';
  const mult = typhoon ? J.typhoonPay : rain ? J.rainPay : 1;
  const item = typhoon && rnd() < 0.5 ? '沙包' : shop.name;
  return {
    item, heavy: item === '沙包', shop: { x: shop.x, z: shop.z, name: item === '沙包' ? '區公所沙包站' : shop.name },
    to, dist, mult,
    time: Math.round(J.timeBase + dist * J.timePerMeter + (typhoon ? 12 : 0)),
    pay: Math.round((J.base + dist * J.perMeter) * mult),
    stage: 'pickup', bumps: 0,
  };
}

// 結算：準時、完整度 → 小費與星等
export function settle(job, timeLeft, J) {
  const intact = Math.max(0, 1 - job.bumps * J.bumpLoss);
  const onTime = timeLeft > 0;
  const speedK = onTime ? Math.min(1, timeLeft / (job.time * 0.5)) : 0;
  const stars = !onTime ? 1 : Math.max(1, Math.min(5, Math.round(2 + speedK * 2 + intact * 1.2 - 0.2)));
  const pay = onTime ? job.pay : Math.round(job.pay * 0.5);
  const tip = onTime ? Math.round(job.pay * (0.1 + 0.4 * speedK) * intact * job.mult) : 0;
  return { pay, tip, stars, intact, onTime };
}

// 開局位置：舊城區中山路上、靠右的機車道。台灣靠右行駛：往 +x 騎時右手邊是 +z（跟 traffic.js 的車流同一邊）
export function startSpot(city) { return { x: city.P(1) + 22, z: city.P(2) + 4.6, h: Math.PI / 2 }; }

// 八隻貓待的地方：廟埕、夜市、公園、四個騎樓、港邊。回傳 [{ x, z, y }]（y＝貓腳下的高度）
// 每個點都檢查過「貓不在牆裡、旁邊停得進機車」，不合格就往旁邊找最近的好位置
// （之前夜市那隻在樓房裡、港邊那隻在海堤的碰撞框裡，看得到卻怎麼停都摸不到）
export function catSpots(city, grid) {
  const r = rng(city.cfg.seed + 11), spots = [];
  const T = city.special.temple; if (T) spots.push({ x: T.x + 6, z: T.z + 8 });
  const M = city.special.market; if (M) spots.push({ x: M.x1 - 6, z: M.z0 + 10 });    // 攤車東邊的空地
  const P = city.special.park; if (P) spots.push({ x: P.x + 8, z: P.z + 6.5 });
  const arc = city.lots.filter((l) => l.arcadeRect);
  while (spots.length < 7) { const a = r.pick(arc).arcadeRect; spots.push({ x: (a.x0 + a.x1) / 2, z: (a.z0 + a.z1) / 2 }); }
  spots.push({ x: city.size * 0.62, z: city.shoreZ - 1.4, y: 0.5 });                   // 坐在海堤邊上（海堤高 0.5）
  const good = (x, z) => {
    if (grid.resolve({ x, z }, 0.45)) return false;
    let free = 0;
    for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8; if (!grid.resolve({ x: x + Math.sin(a) * 1.6, z: z + Math.cos(a) * 1.6 }, 0.75)) free++; }
    return free >= 6;
  };
  return spots.map((s) => {
    if (good(s.x, s.z)) return { x: s.x, z: s.z, y: s.y ?? 0.17 };
    for (let d = 0.5; d <= 12; d += 0.5) for (let k = 0; k < 16; k++) {
      const a = k * Math.PI / 8, x = s.x + Math.sin(a) * d, z = s.z + Math.cos(a) * d;
      if (good(x, z)) return { x, z, y: s.y ?? 0.17 };
    }
    return { x: s.x, z: s.z, y: s.y ?? 0.17 };
  });
}

// 被警察攔下第 n 次要罰多少：前 warnFirst 次只勸導（0 元），之後每次加重，最多 fineMax 倍
export function fineFor(n, P) {
  const paid = n - (P.warnFirst || 0);
  if (paid <= 0) return 0;
  return Math.round(P.fine * Math.min(P.fineMax, 1 + P.fineStep * (paid - 1)));
}

// 闖紅燈：這一幀從路口外進入路口框，而且那個方向是紅燈
export function enteredOnRed(city, lights, x0, z0, x1, z1) {
  const h = city.R / 2;
  for (const it of city.inters) {
    const inNow = Math.abs(x1 - it.x) < h && Math.abs(z1 - it.z) < h;
    const inBefore = Math.abs(x0 - it.x) < h && Math.abs(z0 - it.z) < h;
    if (!inNow || inBefore) continue;
    const viaX = Math.abs(x0 - it.x) >= h;          // 從東或西進來＝走東西向
    const st = lights(it);
    if ((viaX ? st.x : st.z) === 'r') return it;
  }
  return null;
}

// 導航：沿道路格線找最短路，回傳路徑點（起點在玩家所在道路上，終點是目標）
// 道路是 x = i*S 與 z = j*S 的格線（i、j = 0..G）
export function roadSnap(city, x, z) {
  const S = city.S, G = city.G, cl = (v) => Math.max(0, Math.min(G, v));
  const i = cl(Math.round(x / S)), j = cl(Math.round(z / S));
  const dx = Math.abs(x - i * S), dz = Math.abs(z - j * S);
  if (dx <= dz) { const zz = Math.max(0, Math.min(G * S, z)); return { x: i * S, z: zz, axis: 'v', line: i, a: Math.min(G - 1, Math.floor(zz / S)) }; }
  const xx = Math.max(0, Math.min(G * S, x)); return { x: xx, z: j * S, axis: 'h', line: j, a: Math.min(G - 1, Math.floor(xx / S)) };
}
export function navRoute(city, px, pz, tx, tz) {
  const S = city.S, G = city.G, N = G + 1;
  const P = roadSnap(city, px, pz), Q = roadSnap(city, tx, tz);
  const ends = (r) => (r.axis === 'v' ? [r.a * N + r.line, (r.a + 1) * N + r.line] : [r.line * N + r.a, r.line * N + r.a + 1]);
  const node = (k) => ({ x: (k % N) * S, z: Math.floor(k / N) * S });
  const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.z - b.z);
  // 同一段路：直接過去
  if (P.axis === Q.axis && P.line === Q.line && P.a === Q.a) return [{ x: P.x, z: P.z }, { x: Q.x, z: Q.z }, { x: tx, z: tz }];
  const d = new Array(N * N).fill(Infinity), prev = new Array(N * N).fill(-1), done = new Array(N * N).fill(false);
  for (const k of ends(P)) d[k] = Math.min(d[k], dist(P, node(k)));
  for (;;) {
    let u = -1; for (let k = 0; k < N * N; k++) if (!done[k] && d[k] < Infinity && (u < 0 || d[k] < d[u])) u = k;
    if (u < 0) break; done[u] = true;
    const ui = u % N, uj = Math.floor(u / N);
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const vi = ui + di, vj = uj + dj; if (vi < 0 || vj < 0 || vi > G || vj > G) continue;
      const v = vj * N + vi; if (d[u] + S < d[v]) { d[v] = d[u] + S; prev[v] = u; }
    }
  }
  let best = -1, bd = Infinity;
  for (const k of ends(Q)) { const c = d[k] + dist(node(k), Q); if (c < bd) { bd = c; best = k; } }
  const path = []; for (let k = best; k >= 0; k = prev[k]) path.unshift(node(k));
  return [{ x: P.x, z: P.z }, ...path, { x: Q.x, z: Q.z }, { x: tx, z: tz }];
}
// 箭頭要指的下一個點：跳過已經很近（< reach 公尺）的點
export function navNext(route, px, pz, reach = 7) {
  for (let i = 1; i < route.length; i++) {
    const p = route[i]; if (Math.hypot(p.x - px, p.z - pz) > reach) return p;
  }
  return route[route.length - 1];
}

// 颱風互助任務 → 外送單格式（task 來自 story.nextTask）
export function makeTaskJob(city, rnd, px, pz, task, J) {
  const near = (list) => list.slice().sort((a, b) => (Math.abs(a.x - px) + Math.abs(a.z - pz)) - (Math.abs(b.x - px) + Math.abs(b.z - pz)));
  const pickList = task.pick === '沙包站' ? city.shops
    : task.pickSign ? city.lots.filter((l) => l.sign >= 0 && SIGNS[l.sign].t === task.pick).map((l) => ({ name: task.pick, x: l.fx + l.dir[0] * 1.8, z: l.fz + l.dir[1] * 1.8 }))
    : city.shops.filter((s) => s.name === task.pick);
  const shop = near(pickList.filter((s) => Math.abs(s.x - px) + Math.abs(s.z - pz) > 25))[0] || near(pickList)[0];
  let to;
  if (task.oneStop) to = { x: shop.x, z: shop.z, addr: shop.name };
  else if (task.drop !== 'home') {
    const d = near(city.shops.filter((s) => s.name === task.drop && s !== shop))[0];
    to = { x: d.x, z: d.z, addr: d.name };
  } else {
    const cands = city.lots.filter((l) => !l.big).map((l) => ({ l, d: Math.abs(l.fx - shop.x) + Math.abs(l.fz - shop.z) })).filter((o) => o.d > 60 && o.d < 200);
    if (task.to && task.to.includes('港') && cands.length) cands.sort((a, b) => b.l.fz - a.l.fz).splice(4);   // 港邊：挑最靠海的幾棟
    const lot = (cands.length ? cands[Math.floor(rnd() * cands.length)] : { l: city.lots[0] }).l;
    to = { x: lot.fx + lot.dir[0] * 1.8, z: lot.fz + lot.dir[1] * 1.8 };
    to.addr = task.to || addressOf(city, to.x, to.z);
  }
  const dist = Math.abs(to.x - shop.x) + Math.abs(to.z - shop.z);
  const mult = J.typhoonPay;
  return {
    task: task.title, desc: task.desc, oneStop: !!task.oneStop, hold: task.hold || 0, held: 0, fragile: !!task.fragile,
    item: task.item || (task.heavy ? '沙包' : task.title), heavy: !!task.heavy,
    shop: { x: shop.x, z: shop.z, name: task.pick === '沙包站' ? '區公所沙包站' : shop.name, type: task.pick },
    to, dist, mult,
    time: Math.round(J.timeBase + dist * J.timePerMeter + 12),
    pay: Math.round((J.base + dist * J.perMeter) * mult),
    stage: 'pickup', bumps: 0,
  };
}
