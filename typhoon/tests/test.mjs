// 《颱風假》雛型的規則測試：node typhoon/tests/test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildCity, ColliderGrid, addressOf, SIGNS } from '../js/citydata.js';
import { lightState, weatherAt, makeJob, makeTaskJob, settle, enteredOnRed, phaseStart, navRoute, navNext } from '../js/sim.js';
import { Story, TASK_ROUTES } from '../js/story.js';
import { rng } from '../js/util.js';

const T = JSON.parse(readFileSync(new URL('../data/tuning.json', import.meta.url)));
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('✓', name); };

const city = buildCity(T.city);
ok('城市可重現：同一個種子蓋出一樣的城', () => {
  const b = buildCity(T.city);
  assert.equal(b.lots.length, city.lots.length);
  assert.deepEqual(b.lots[10].rect, city.lots[10].rect);
});
ok('城市夠豐富：樓、店家、路口、特殊街區都有', () => {
  assert.ok(city.lots.length > 150, 'lots ' + city.lots.length);
  assert.ok(city.shops.length >= 12, 'shops ' + city.shops.length);
  assert.equal(city.inters.length, (T.city.grid + 1) ** 2);
  for (const k of ['temple', 'market', 'park']) assert.ok(city.special[k], k);
});
ok('路面是空的：每條路中心線上沒有碰撞框', () => {
  const grid = new ColliderGrid(city.colliders);
  for (let i = 0; i <= city.G; i++) for (let s = 0; s <= city.size; s += 3) {
    for (const [x, z] of [[city.P(i), s], [s, city.P(i)]]) {
      const p = { x, z }; const hit = grid.resolve(p, 0.75);
      assert.equal(hit, null, `路上卡住 ${x},${z} ${hit && hit.tag}`);
    }
  }
});
ok('樓不會互相重疊', () => {
  const L = city.lots;
  for (let a = 0; a < L.length; a++) for (let b = a + 1; b < L.length; b++) {
    const p = L[a].rect, q = L[b].rect;
    const ox = Math.min(p.x1, q.x1) - Math.max(p.x0, q.x0), oz = Math.min(p.z1, q.z1) - Math.max(p.z0, q.z0);
    assert.ok(ox < 0.05 || oz < 0.05, `重疊 ${a} ${b}`);
  }
});
ok('碰撞：撞牆會被推出來', () => {
  const grid = new ColliderGrid(city.colliders);
  const l = city.lots.find((x) => !x.arcade && !x.big);
  // 從街上往門面騎，車身陷進牆 0.4 公尺 → 要被推回街上
  const p = { x: l.fx - l.dir[0] * 0.4, z: l.fz - l.dir[1] * 0.4 };
  const hit = grid.resolve(p, 0.75);
  assert.ok(hit);
  assert.ok((p.x - l.fx) * l.dir[0] + (p.z - l.fz) * l.dir[1] >= 0.74, '沒被推回街上');
});
ok('紅綠燈：兩個方向不會同時綠燈，每個週期都有綠燈', () => {
  const it = city.inters[7];
  let gx = 0, gz = 0;
  for (let t = 0; t < 60; t += 0.25) { const s = lightState(it, t, T.traffic); assert.ok(!(s.x === 'g' && s.z === 'g')); assert.ok(!(s.x !== 'r' && s.z !== 'r')); gx += s.x === 'g'; gz += s.z === 'g'; }
  assert.ok(gx > 0 && gz > 0);
});
ok('天氣：一整輪會經過颱風，換階段時數值連續（沒有跳變）', () => {
  const W = T.weather; const tot = W.phases.reduce((s, p) => s + p.dur, 0);
  const seen = new Set(); let prev = weatherAt(0, W);
  for (let t = 0.2; t < tot; t += 0.2) {
    const w = weatherAt(t, W); seen.add(w.id);
    for (const k of ['rain', 'wind', 'wet', 'night']) assert.ok(Math.abs(w[k] - prev[k]) < 0.1, `${k} 跳變 t=${t}`);
    prev = w;
  }
  assert.ok(seen.has('typhoon') && seen.has('morning'));
  assert.equal(weatherAt(phaseStart(4, W) + 20, W).id, 'typhoon');
});
ok('外送單：距離合理、颱風天加價、時間給得夠', () => {
  const r = rng(1);
  for (let k = 0; k < 40; k++) {
    const sunny = makeJob(city, r, 100, 100, 'morning', T.jobs);
    assert.ok(sunny.dist >= 60 && sunny.dist <= 240, 'dist ' + sunny.dist);
    assert.ok(sunny.time > sunny.dist / T.scooter.maxSpeed * 1.6, '時間太緊');
    assert.match(sunny.to.addr, /(路|街) \d+ 號/);
  }
  const a = makeJob(city, rng(5), 100, 100, 'morning', T.jobs), b = makeJob(city, rng(5), 100, 100, 'typhoon', T.jobs);
  assert.ok(b.pay / b.dist > a.pay / a.dist);
});
ok('結算：準時又完整的星星比較多，遲到只拿一半', () => {
  const job = { pay: 100, time: 60, mult: 1, bumps: 0 };
  const good = settle(job, 40, T.jobs), late = settle(job, -1, T.jobs), bumpy = settle({ ...job, bumps: 4 }, 40, T.jobs);
  assert.ok(good.stars > bumpy.stars || good.tip > bumpy.tip);
  assert.equal(late.pay, 50); assert.equal(late.stars, 1);
});
ok('闖紅燈判定：紅燈進路口會抓到、綠燈不會', () => {
  const it = city.inters.find((q) => q.i === 2 && q.j === 2);
  const h = city.R / 2;
  const red = () => ({ x: 'r', z: 'g' }), green = () => ({ x: 'g', z: 'r' });
  const step = (f) => enteredOnRed({ ...city, inters: [it] }, f, it.x - h - 0.3, it.z + 2, it.x - h + 0.3, it.z + 2);
  assert.ok(step(red)); assert.equal(step(green), null);
});
ok('地址會對到路名', () => { assert.match(addressOf(city, city.P(1), 30), /街/); assert.match(addressOf(city, 30, city.P(2)), /路/); });

ok('首玩節奏：不快轉 2 分鐘內進颱風，之後接回正常時間軸且不跳', () => {
  const W = T.weather; let first = -1, prev = weatherAt(0, W, true);
  for (let t = 0; t < 700; t += 0.25) {
    const w = weatherAt(t, W, true);
    if (first < 0 && w.id === 'typhoon') first = t;
    for (const k of ['rain', 'wind', 'wet', 'night']) assert.ok(Math.abs(w[k] - prev[k]) < 0.1, `${k} 在 ${t} 秒跳了`);
    prev = w;
  }
  assert.ok(first > 60 && first <= 120, '颱風在 ' + first + ' 秒');
  assert.equal(weatherAt(phaseStart(4, W) + 20, W).id, 'typhoon');   // 不帶 intro 時照舊
});
ok('導航：路線只走道路格線，最後到目標；箭頭不會指向建築物裡', () => {
  const r = rng(7), grid = new ColliderGrid(city.colliders);
  const onRoad = (p) => [p.x, p.z].some((v) => Math.abs(v / city.S - Math.round(v / city.S)) < 1e-6);
  for (let k = 0; k < 200; k++) {
    const a = city.shops[Math.floor(r() * city.shops.length)], b = city.lots[Math.floor(r() * city.lots.length)];
    const tx = b.fx + b.dir[0] * 1.8, tz = b.fz + b.dir[1] * 1.8;
    const route = navRoute(city, a.x, a.z, tx, tz);
    const last = route[route.length - 1]; assert.ok(last.x === tx && last.z === tz);
    for (let i = 1; i < route.length - 1; i++) assert.ok(onRoad(route[i]), '路線點不在路上');
    for (let i = 2; i < route.length - 1; i++) {   // 路上的每一段都是直線、且中間沒有撞牆
      const p = route[i - 1], q = route[i]; assert.ok(p.x === q.x || p.z === q.z, '斜線');
      const L = Math.hypot(q.x - p.x, q.z - p.z);
      for (let s = 0; s <= L; s += 2) { const o = { x: p.x + (q.x - p.x) * s / (L || 1), z: p.z + (q.z - p.z) * s / (L || 1) }; assert.equal(grid.resolve(o, 0.75), null); }
    }
    const nx = navNext(route, route[0].x, route[0].z, 6); assert.ok(nx);
  }
});
ok('台詞與互助任務：12 種店都有台詞，颱風任務能生成且起訖點不同', () => {
  const text = JSON.parse(readFileSync(new URL('../data/text.json', import.meta.url)));
  const st = new Story(text), types = new Set(city.shops.map((s) => s.name));
  for (const t of types) assert.ok(st.shop(t), '缺台詞 ' + t);
  for (const s of text.shopLines) for (const k of ['accept', 'pickup', 'typhoon', 'thanks']) assert.ok(s[k].length <= 16, s.name + k);
  let k, cnt = 0;
  while ((k = st.nextTask('typhoon', types))) {
    const j = makeTaskJob(city, rng(3), city.P(2), city.P(2), k, T.jobs);
    assert.ok(j.dist > 20, k.title + ' 太近'); st.done.add(k.title); cnt++;
  }
  assert.ok(cnt >= 6, '颱風任務 ' + cnt);
  const signTypes = new Set(city.lots.filter((l) => l.sign >= 0).map((l) => SIGNS[l.sign].t));
  const pre = st.nextTask('pre', types, signTypes); assert.equal(pre.title, '幫阿寬收雞排招牌'); assert.ok(pre.hold > 0 && pre.oneStop);
  const st2 = new Story(text); let rack = null, k2;
  while ((k2 = st2.nextTask('typhoon', types, signTypes))) { if (k2.pickSign) rack = k2; st2.done.add(k2.title); }
  const rj = makeTaskJob(city, rng(4), 0, 0, rack, T.jobs);
  assert.equal(rj.item, '曬衣架'); assert.ok(rj.heavy); assert.equal(rj.shop.name, '洗衣店');
  const lot = city.lots.find((l) => Math.abs(l.fx + l.dir[0] * 1.8 - rj.shop.x) < 1e-9 && Math.abs(l.fz + l.dir[1] * 1.8 - rj.shop.z) < 1e-9);
  assert.equal(SIGNS[lot.sign].t, '洗衣店');
  // 10 個互助任務全部有路線
  for (const t of text.typhoonTasks) assert.ok(TASK_ROUTES[t.title], '沒有路線 ' + t.title);
  assert.equal(st.nextTask('after', types).title, '這一趟換你收餐');
  assert.ok(st.pushFor(0, 0, 'weather')); assert.equal(st.pushFor(0, 0, 'weather'), null);
});
console.log(`\n全部 ${n} 項通過`);
