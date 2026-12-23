// 產生「標準答案」給 Unity C# 版規則層對照（同種子、同數值要得到一樣的結果）
// 用法：node typhoon/tests/golden.mjs > golden.json，放到 sasa-game 的 Assets/Typhoon/Tests/EditMode/golden.json
import { readFileSync } from 'node:fs';
import { buildCity, ColliderGrid, addressOf, inArcade } from '../js/citydata.js';
import { lightState, weatherAt, makeJob, settle, enteredOnRed, navRoute, fineFor, startSpot, catSpots } from '../js/sim.js';
import { rng } from '../js/util.js';

const T = JSON.parse(readFileSync(new URL('../data/tuning.json', import.meta.url)));
const city = buildCity(T.city);
const r6 = (v) => Math.round(v * 1e6) / 1e6;
const sum = (arr, f) => r6(arr.reduce((s, o) => s + f(o), 0));
const out = {};

const q = rng(1); out.rng1 = [q(), q(), q(), q(), q()];
out.city = {
  lots: city.lots.length, colliders: city.colliders.length, shops: city.shops.map((s) => [s.name, r6(s.x), r6(s.z)]),
  lotSum: sum(city.lots, (l) => l.fx * 3 + l.fz * 7 + l.w + l.d + l.floors + (l.arcade ? 1 : 0) + l.sign),
  colSum: sum(city.colliders, (c) => c.x0 + c.z0 * 2 + c.x1 * 3 + c.z1 * 5),
  lots10: city.lots.slice(0, 10).map((l) => [r6(l.fx), r6(l.fz), r6(l.w), r6(l.d), l.floors, l.arcade, l.sign, l.wall]),
  props: Object.fromEntries(Object.entries(city.props).map(([k, v]) => [k, v.length])),
  treeSum: sum(city.props.trees, (t) => t.x + t.z * 2 + t.s + t.k),
  parkedSum: sum(city.props.parked, (p) => p.x + p.z * 2 + p.rot + p.c),
  offsets: city.inters.map((i) => r6(i.offset)),
  burner: [r6(city.special.burner.x), r6(city.special.burner.z)], shoreZ: city.shoreZ,
};
const grid = new ColliderGrid(city.colliders), rr = rng(42);
out.resolve = [];
for (let k = 0; k < 300; k++) {
  const p = { x: rr.range(-10, city.size + 10), z: rr.range(-10, city.size + 10) }, x = p.x, z = p.z;
  const h = grid.resolve(p, 0.75);
  out.resolve.push([x, z, p.x, p.z, h ? h.tag : null]);
}
out.address = []; out.arcade = [];
for (let k = 0; k < 40; k++) { const x = rr.range(0, city.size), z = rr.range(0, city.size); out.address.push([x, z, addressOf(city, x, z)]); out.arcade.push([x, z, inArcade(city, x, z)]); }
out.lights = []; for (const t of [0, 3.3, 11.9, 12, 14.99, 15, 26.5, 29.9, 100.25]) out.lights.push([t, ...Object.values(lightState(city.inters[7], t, T.traffic))]);
out.weather = [];
for (const t of [0, 3, 50, 99, 102, 106.9, 180, 250, 320, 400, 500, 519, 520, 777]) for (const intro of [false, true]) {
  const w = weatherAt(t, T.weather, intro); out.weather.push([t, intro, w.id, w.index, r6(w.left), r6(w.rain), r6(w.wind), r6(w.wet), r6(w.night)]);
}
out.jobs = []; const jr = rng(5);
for (const wid of ['morning', 'shower', 'typhoon']) for (let k = 0; k < 4; k++) {
  const px = jr.range(0, city.size), pz = jr.range(0, city.size), j = makeJob(city, jr, px, pz, wid, T.jobs);
  out.jobs.push([px, pz, wid, j.item, r6(j.shop.x), r6(j.shop.z), r6(j.to.x), r6(j.to.z), j.to.addr, r6(j.dist), j.mult, j.time, j.pay]);
}
out.settle = [];
for (const [bumps, left] of [[0, 40], [4, 40], [0, -1], [2, 10], [9, 59]]) { const s = settle({ pay: 100, time: 60, mult: 1.4, bumps }, left, T.jobs); out.settle.push([bumps, left, s.pay, s.tip, s.stars, s.onTime]); }
const it = city.inters.find((q) => q.i === 2 && q.j === 2), h = city.R / 2;
out.red = [
  [it.x - h - 0.3, it.z + 2, it.x - h + 0.3, it.z + 2, 'r', 'g', true],
  [it.x - h - 0.3, it.z + 2, it.x - h + 0.3, it.z + 2, 'g', 'r', false],
  [it.x + 2, it.z - h - 0.3, it.x + 2, it.z - h + 0.3, 'g', 'r', true],
];
out.nav = [];
for (let k = 0; k < 30; k++) {
  const a = [rr.range(0, city.size), rr.range(0, city.size)], b = [rr.range(0, city.size), rr.range(0, city.size)];
  out.nav.push([...a, ...b, navRoute(city, a[0], a[1], b[0], b[1]).map((p) => [r6(p.x), r6(p.z)])]);
}
// 2026-12-23 新增：開局位置（改到順向車道）、罰單金額（第一次只勸導）
const st = startSpot(city); out.start = [r6(st.x), r6(st.z), r6(st.h)];
out.fines = [1, 2, 3, 4, 5, 6, 7, 8].map((k) => fineFor(k, T.police));
out.cats = catSpots(city, grid).map((c) => [r6(c.x), r6(c.z), c.y]);   // 八隻貓的位置（都摸得到）
console.log(JSON.stringify(out));
