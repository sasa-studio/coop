// 規則層測試：node rts/tests/test.mjs
import { readFileSync } from 'node:fs';
import { createGame, step, cmdSmart, cmdBuild, cmdTrain, cmdResearch, cmdMove, cmdSkill, canPlace, get } from '../js/sim.js';
import { findPath } from '../js/path.js';
import { LAYOUT } from '../js/map.js';
import { waveComposition } from '../js/ai.js';

const tuning = JSON.parse(readFileSync(new URL('../data/tuning.json', import.meta.url)));
let pass = 0, fail = 0;
function ok(cond, name, extra = '') { if (cond) { pass++; console.log('  ✓', name); } else { fail++; console.log('  ✗', name, extra); } }
function run(G, sec) { const dt = 1 / 30; for (let i = 0; i < sec * 30 && !G.over; i++) step(G, dt); }
const mine = (G, type) => G.list.filter((e) => !e.dead && e.team === 0 && e.type === type);

console.log('地圖');
{
  const G = createGame(tuning, { revealAll: true });
  const N = G.N, tw = mine(G, 'tower')[0];
  const nest = G.list.find((e) => e.type === 'nest');
  const goals = new Set([(nest.ty + 4) * N + nest.tx - 1]);
  const p = findPath(G.blocked, N, tw.tx + 4, tw.ty, goals, nest.tx - 1, nest.ty + 4, 50000);
  ok(p.length > 10 && goals.has(p[p.length - 1]), '沙漏塔走得到霉霉大巢', p.length);
  const counts = {};
  for (const e of G.list) if (e.kind === 'res') counts[e.type] = (counts[e.type] || 0) + 1;
  ok(counts.palm > 100 && counts.cactus >= 12 && counts.dune >= 15, '三種資源都有', JSON.stringify(counts));
  ok(G.list.filter((e) => e.team === 1 && e.kind === 'unit').length === 6, '老巢有 6 個守衛');
  ok(G.popCap === 5 && G.pop === 3, '開局人口 3/5', G.pop + '/' + G.popCap);
  void LAYOUT;
}

console.log('採集與建造');
{
  const G = createGame(tuning, { difficulty: 'easy' });
  const ws = mine(G, 'worker');
  const bush = G.list.filter((e) => e.type === 'cactus').sort((a, b) => Math.hypot(a.x - ws[0].x, a.y - ws[0].y) - Math.hypot(b.x - ws[0].x, b.y - ws[0].y))[0];
  const food0 = G.res.food;
  cmdSmart(G, [ws[0].id, ws[1].id], bush.x, bush.y, bush.id);
  run(G, 40);
  ok(G.res.food > food0 + 30, '工人採果子回塔', G.res.food - food0);
  // 蓋小窩
  const tw = mine(G, 'tower')[0];
  let placed = null;
  for (let dy = -3; dy < 3 && !placed; dy++) for (let dx = 5; dx < 9 && !placed; dx++) if (canPlace(G, 'house', tw.tx + dx, tw.ty + dy)) placed = cmdBuild(G, 'house', tw.tx + dx, tw.ty + dy, [ws[2].id]);
  ok(!!placed, '可以放小窩');
  run(G, 30);
  ok(placed && placed.built >= 1 && G.popCap === 10, '小窩蓋好人口上限 10', G.popCap);
  ok(G.stats.built === 1, '統計蓋好 1 棟');
  // 訓練工人
  const f = G.res.food;
  ok(cmdTrain(G, tw.id, 'worker'), '下令訓練工人');
  ok(G.res.food === f - 50, '先扣 50 果子');
  run(G, 14);
  ok(mine(G, 'worker').length === 4, '工人生出來了');
  ok(!cmdTrain(G, tw.id, 'bear'), '一紀元不能練熊盾衛');
}

console.log('人口卡住');
{
  const G = createGame(tuning);
  const tw = mine(G, 'tower')[0];
  G.res.food = 1000;
  for (let i = 0; i < 4; i++) cmdTrain(G, tw.id, 'worker');
  run(G, 60);
  ok(G.pop === 5 && tw.queue.length === 2, '人口滿了就停在佇列', G.pop + ' 佇列 ' + tw.queue.length);
}

console.log('升紀元與研究');
{
  const G = createGame(tuning);
  const tw = mine(G, 'tower')[0];
  G.res.food = 2000; G.res.sand = 2000; G.res.wood = 2000;
  ok(cmdResearch(G, tw.id, 'age2'), '可以升琉璃紀');
  ok(!cmdResearch(G, tw.id, 'age2'), '不會重複升');
  run(G, 41);
  ok(G.age === 2, '到了琉璃紀');
  ok(cmdResearch(G, tw.id, 'age3'), '可以升星砂紀');
  run(G, 56);
  ok(G.age === 3, '到了星砂紀');
}

console.log('戰鬥');
{
  const G = createGame(tuning, { revealAll: true });
  const hero = get(G, G.heroId);
  const nestGuard = G.list.find((e) => e.team === 1 && e.type === 'blob');
  // 把一隻霉球放到英雄旁邊
  nestGuard.x = hero.x + 60; nestGuard.y = hero.y; nestGuard.role = null; nestGuard.order = null; nestGuard.home = null;
  run(G, 12);
  ok(nestGuard.dead, '英雄會自動打旁邊的霉球');
  ok(G.stats.killed >= 1, '統計擊倒');
  // 旋風
  const b2 = G.list.find((e) => e.team === 1 && e.type === 'shroom' && !e.dead);
  b2.x = hero.x + 40; b2.y = hero.y + 20; b2.role = null; b2.order = null;
  const hp0 = b2.hp;
  ok(cmdSkill(G), '沙浴旋風放得出來');
  ok(b2.hp < hp0 || b2.dead, '旋風有傷害');
  ok(!cmdSkill(G), '冷卻中放不出來');
}

console.log('霉霉幫來襲');
{
  const G = createGame(tuning, { difficulty: 'hard' });
  const comp = waveComposition(G, 1);
  ok(comp.blob >= 2, '第一波有霉球', JSON.stringify(comp));
  const c6 = waveComposition(G, 6);
  ok(c6.golem >= 2 && c6.blob + c6.shroom + c6.golem <= 26, '後面的波次有大泥怪、有上限', JSON.stringify(c6));
  let waves = 0, attacked = false;
  for (let i = 0; i < 30 * 420 && !G.over; i++) {
    step(G, 1 / 30);
    for (const e of G.events) { if (e.type === 'wave') waves++; if (e.type === 'underAttack') attacked = true; }
    G.events.length = 0;
  }
  ok(waves >= 3, '困難 7 分鐘至少來 3 波', waves);
  ok(attacked, '霉霉幫真的打到沙丘鎮');
}

console.log('打下老巢就贏');
{
  const G = createGame(tuning, { revealAll: true });
  G.res.food = 9999; G.res.wood = 9999; G.res.sand = 9999;
  const nest = G.list.find((e) => e.type === 'nest');
  nest.hp = 30;
  const hero = get(G, G.heroId);
  hero.x = nest.x - 120; hero.y = nest.y + 120; hero.hp = 9999; hero.maxHp = 9999;
  cmdSmart(G, [hero.id], nest.x, nest.y, nest.id);
  run(G, 30);
  ok(G.over && G.over.win && G.over.reason === 'nest', '打倒霉霉大巢獲勝', JSON.stringify(G.over));
}

console.log('大沙漏');
{
  const G = createGame(tuning, { revealAll: true });
  G.age = 3; G.res.food = 9999; G.res.wood = 9999; G.res.sand = 9999;
  const ws = mine(G, 'worker');
  const tw = mine(G, 'tower')[0];
  let b = null;
  for (let dy = -4; dy < 4 && !b; dy++) for (let dx = 5; dx < 10 && !b; dx++) if (canPlace(G, 'hourglass', tw.tx + dx, tw.ty + dy)) b = cmdBuild(G, 'hourglass', tw.tx + dx, tw.ty + dy, ws.map((w) => w.id));
  ok(!!b, '放得下大沙漏');
  G.ai.nextWave = 1e9;
  run(G, 80);
  ok(b.built >= 1 && G.wonderEnd > 0, '三個工人蓋得完大沙漏', b.built.toFixed(2));
  run(G, 125);
  ok(G.over && G.over.win && G.over.reason === 'wonder', '守住大沙漏獲勝', JSON.stringify(G.over));
}

console.log('移動編隊');
{
  const G = createGame(tuning, { revealAll: true });
  const ws = mine(G, 'worker');
  const ids = [...ws.map((w) => w.id), G.heroId];
  cmdMove(G, ids, 30 * 40, 40 * 40);
  run(G, 30);
  const all = ids.map((id) => get(G, id));
  ok(all.every((u) => Math.hypot(u.x - 1200, u.y - 1600) < 90), '一群人走得到中間（繞過池塘）', all.map((u) => Math.round(Math.hypot(u.x - 1200, u.y - 1600))).join(','));
}

console.log(`\n${pass} 項通過，${fail} 項失敗`);
process.exit(fail ? 1 : 0);
