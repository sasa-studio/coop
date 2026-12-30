// 規則測試＋六種玩家代打（寫字速度、認錯機率、反應時間不同），看每一波會不會太難或太簡單。
import { readFileSync } from 'node:fs';
import { createSim, ORDER } from '../js/sim.js';
const L = JSON.parse(readFileSync(new URL('../data/level.json', import.meta.url)));
const STROKES = { 火: 4, 雨: 8, 雷: 13, 風: 9, 冰: 6, 日: 4 };
let fail = 0; const check = (ok, n) => { console.log((ok ? '✓ ' : '✗ ') + n); if (!ok) fail++; };
const rng = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;
const setup = (kinds) => { const g = createSim(L, { random: rng(5) }); g.S.known = new Set(ORDER); g.startWave(0); g.S.queue = []; g.S.enemies = []; for (const [k, z] of kinds) g.S.enemies.push({ id: Math.random(), kind: k, x: 0, z, hp: L.enemies[k].hp, max: 9, weak: L.enemies[k].weak, wet: 0, burn: 0, burnTick: 0, freeze: 0, hurt: 0 }); return g; };
for (const [k, d] of Object.entries(L.enemies)) { const g = setup([[k, 0.5]]); g.cast(d.weak, 0); check(!g.S.enemies.some((e) => e.hp > 0), `${d.name}被「${d.weak}」一次打倒`); }
{ const g = setup([['hail', 0.5], ['heat', 0.6], ['fog', 0.7]]); g.S.enemies.forEach((e) => { e.hp = 50; e.weak = ''; }); g.cast('雨'); g.cast('雷'); check(g.S.enemies.every((e) => e.hp < 47), '先雨後雷會連鎖到每一隻'); check(g.S.stats.combos === 1, '連鎖算一次搭配'); }
{ const g = setup([['hail', 0.5], ['fog', 0.6]]); g.S.enemies.forEach((e) => { e.hp = 50; e.weak = ''; }); const z = g.S.enemies[0].z; g.cast('風'); check(g.S.enemies[0].z > z, '風會把怪吹遠'); g.S.enemies[0].burn = 3; g.cast('風'); check(g.S.enemies[1].burn > 0, '火加風會燒到旁邊'); }
{ const g = setup([['hail', 0.5]]); g.S.enemies[0].hp = 99; g.S.hearts = 2; g.S.t = 50; g.cast('日'); g.cast('日'); check(g.S.hearts === 3, '補血有間隔，不能一直補'); }
{ const g = createSim(L, { random: rng(3) }); g.startWave(0); for (let i = 0; i < 60 * 60; i++) g.step(1 / 60); check(g.S.hearts === L.hearts && g.S.enemies[0].z === 0.5, '還沒學會第一個字之前，怪會停下來等'); }

// 代打：看最近的怪頭上的字，照著寫
function play(P, seed) {
  const r = rng(seed), g = createSim(L, { random: r }); g.startWave(0);
  let busy = 0, now = null, real = 0, retries = 0; const lostAt = [];
  const dt = 1 / 30;
  while (g.S.phase !== 'won' && real < 1500) {
    real += dt;
    const writing = now && busy < now.write;
    g.step(dt * (writing ? L.slowWhileWriting : 1)); g.drain();
    if (g.S.phase === 'lost') { retries++; lostAt.push(g.S.wave + 1); if (retries > 12) break; g.retry(); now = null; busy = 0; continue; }
    if (!now) {
      const e = g.S.enemies.filter((q) => q.hp > 0).sort((a, b) => a.z - b.z)[0];
      if (!e) continue;
      let ch = r() < P.random ? ORDER[Math.floor(r() * 6)] : e.weak;
      if (g.S.teach) ch = g.S.teach;
      if (P.combo && !g.S.teach && g.S.enemies.filter((q) => q.weak === '雷').length > 1) ch = g.S.enemies.some((q) => q.wet > 0) ? '雷' : '雨';
      const write = STROKES[ch] * P.stroke + 0.3;
      now = { ch, write }; busy = write + P.react;
    }
    busy -= dt;
    if (busy <= 0) { if (r() > P.miss) g.cast(now.ch, r() < P.neat ? 1 : 0); now = null; }
  }
  return { won: g.S.phase === 'won', retries, lostAt, real, hearts: g.S.hearts, combos: g.S.stats.combos };
}
const PEOPLE = {
  新手: { stroke: 0.5, react: 1.6, miss: 0.2, random: 0.12, neat: 0.2 },
  手機休閒: { stroke: 0.36, react: 1.1, miss: 0.12, random: 0.06, neat: 0.4 },
  急躁: { stroke: 0.17, react: 0.4, miss: 0.3, random: 0.15, neat: 0 },
  收集控: { stroke: 0.36, react: 0.9, miss: 0.05, random: 0.03, neat: 1, combo: true },
  搗蛋: { stroke: 0.25, react: 0.8, miss: 0.15, random: 0.8, neat: 0 },
  硬核: { stroke: 0.18, react: 0.35, miss: 0.04, random: 0, neat: 0.6, combo: true },
};
const sum = {};
for (const [name, P] of Object.entries(PEOPLE)) {
  const R = Array.from({ length: 30 }, (_, i) => play(P, 100 + i * 7));
  const avg = (f) => R.reduce((a, x) => a + f(x), 0) / R.length;
  const where = {}; R.flatMap((x) => x.lostAt).forEach((w) => (where[w] = (where[w] || 0) + 1));
  sum[name] = { win0: avg((x) => +(x.won && !x.retries)), win: avg((x) => +x.won), time: avg((x) => x.real) };
  console.log(`　${name}：一次過關 ${(100 * sum[name].win0).toFixed(0)}%、最後過關 ${(100 * sum[name].win).toFixed(0)}%、平均重來 ${avg((x) => x.retries).toFixed(1)} 次、${(avg((x) => x.real) / 60).toFixed(1)} 分鐘、剩 ${avg((x) => x.hearts).toFixed(1)} 顆心、搭配 ${avg((x) => x.combos).toFixed(1)}　輸在第幾波 ${JSON.stringify(where)}`);
}
check(sum.新手.win >= 0.95, '新手多試幾次一定過得了');
check(sum.手機休閒.win0 >= 0.35, '手機休閒玩家有機會一次過');
check(sum.搗蛋.win0 < sum.手機休閒.win0, '亂寫不會比認真寫好過');
check(Object.values(sum).every((s) => s.time < 600), '一輪不超過 10 分鐘');
process.exit(fail ? 1 : 0);
