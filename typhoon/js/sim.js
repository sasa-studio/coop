// 遊戲規則（純函式）：紅綠燈、天氣時間軸、外送單、闖紅燈判定。node 測試可以直接跑。
import { Ease } from './ease.js';
import { addressOf } from './citydata.js';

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
export function weatherAt(t, W) {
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
