// 三路推塔規則測試：node moba/tests/test.mjs
import { readFileSync } from 'node:fs';
import { createGame, step, applyCmd, defaultSlots, get, damage, protectedBuilding, priceFor, buy, canLearn, learn, addXp, snapshot, SKEYS, LANES } from '../js/sim.js';
import { aiInit, aiStep } from '../js/ai.js';
import { cleanCmd, applySnapshot } from '../js/net.js';
import { aiGame } from './ai_metrics.mjs';

globalThis.performance ??= { now: () => Date.now() };
const T = JSON.parse(readFileSync(new URL('../data/tuning.json', import.meta.url)));
let pass = 0, fail = 0;
function ok(c, name, extra = '') { if (c) { pass++; console.log('  ✓', name); } else { fail++; console.log('  ✗', name, extra); } }
const game = (hero = 'sasa', n = 5, seed = 7) => createGame(T, { slots: defaultSlots(T, hero, n), seed, diff: 'normal' });
const run = (G, sec, ai = false) => { for (let i = 0; i < sec * 30 && !G.over; i++) { if (ai) aiStep(G, 1 / 30); step(G, 1 / 30); G.events.length = 0; } };
const C = (G, c) => applyCmd(G, { h: G.me.id, ...c });

console.log('資料');
{
  const keys = Object.keys(T.heroes);
  ok(keys.length === 10, '10 位英雄');
  const bad = keys.filter((k) => { const d = T.heroes[k]; return !d.name || !(d.hp > 0) || SKEYS.some((s) => !d[s] || !d[s].name || !d[s].desc); });
  ok(!bad.length, '每位英雄都有名字、血量、Q W R 技能名稱與說明', bad.join(','));
  const badRec = Object.entries(T.items).filter(([, I]) => I.from && I.from.some((p) => !T.items[p]));
  ok(!badRec.length, '合成表的零件都存在', badRec.map((x) => x[0]).join(','));
  // 名稱原創：不能出現別人遊戲的名字
  const txt = JSON.stringify(T);
  ok(!/DotA|DOTA|信長|Nobunaga|遠古|Ancient/.test(txt), '數值檔沒有別家遊戲名稱');
}

console.log('開局');
{
  const G = game();
  ok(G.heroes.length === 10 && G.heroes.filter((h) => h.team === 0).length === 5, '五對五共 10 位英雄');
  ok(new Set(G.heroes.map((h) => h.key)).size === 10, '英雄不重複');
  ok(G.ents.filter((e) => e.kind === 'tower').length === 12, '每隊 3 路 × 2 座沙堡');
  ok(G.ents.filter((e) => e.kind === 'core').length === 2, '兩座大沙漏');
  const G3 = game('mimi', 3);
  ok(G3.heroes.length === 6 && G3.me.key === 'mimi', '三對三、玩家選的英雄');
}

console.log('小兵與塔');
{
  const G = game(); run(G, 12);
  ok(G.ents.some((e) => e.kind === 'creep' && e.team === 0) && G.ents.some((e) => e.kind === 'creep' && e.team === 1), '開場 8 秒後兩邊都出小兵');
  const t2 = G.ents.find((e) => e.kind === 'tower' && e.team === 1 && e.tier === 't2' && e.lane === 'mid');
  const t1 = G.ents.find((e) => e.kind === 'tower' && e.team === 1 && e.tier === 't1' && e.lane === 'mid');
  const core = G.ents.find((e) => e.kind === 'core' && e.team === 1);
  ok(protectedBuilding(G, t2) && damage(G, G.me, t2, 500) === 0, '前哨沒倒，守門沙堡打不動');
  ok(protectedBuilding(G, core), '守門沙堡沒倒，大沙漏打不動');
  const g0 = G.me.gold; damage(G, G.me, t1, 1e9, 'pure'); step(G, 1 / 30);
  ok(!get(G, t1.id) && !protectedBuilding(G, t2), '拆掉前哨後，守門沙堡可以打');
  ok(G.me.gold > g0, '拆塔有錢');
  damage(G, G.me, t2, 1e9, 'pure'); step(G, 1 / 30);
  ok(!protectedBuilding(G, core), '拆掉一座守門沙堡，大沙漏可以打');
  damage(G, G.me, core, 1e9, 'pure'); step(G, 1 / 30);
  ok(G.over && G.winner === 0, '大沙漏倒了就贏');
}

console.log('小兵不會一路追到底');
{
  const G = game(); run(G, 12);
  const LE = T.creeps.leash, h = G.me;
  for (const c of G.ents) if (c.kind === 'creep' && c.team === 0) c.dead = true;
  const c = G.ents.find((e) => !e.dead && e.kind === 'creep' && e.team === 1 && e.lane === 'mid' && e.range < 200);
  h.stunT = 99; // 英雄站著不動，只看小兵怎麼反應
  h.x = c.x - 140; h.y = c.y + 140; run(G, 0.6);
  ok(c.target === h.id, '英雄站到小兵旁邊會被盯上');
  h.x = c.x - (LE.chase + 80) * 0.71; h.y = c.y + (LE.chase + 80) * 0.71; run(G, 0.6);
  ok(c.target !== h.id, `英雄跑開超過 ${LE.chase}，小兵就放手回路上`, '還在追');
  // 小兵被引到離路很遠的地方：不再找英雄麻煩，自己走回路上
  c.x += (LE.lane + 120) * 0.71; c.y += (LE.lane + 120) * 0.71; c.target = h.id;
  h.x = c.x + 90; h.y = c.y; run(G, 0.6);
  ok(c.target !== h.id && c.stray, `小兵離開自己的路超過 ${LE.lane} 就不追英雄`);
  ok(LE.notice < LE.chase, '盯上的距離比放手的距離短（不會放了又追）');
}

console.log('防偷拆');
{
  const G = game(); const h = G.me;
  const t1 = G.ents.find((e) => e.kind === 'tower' && e.team === 1 && e.tier === 't1' && e.lane === 'top');
  for (const c of G.ents) if (c.kind === 'creep') c.dead = true;
  const a = damage(G, h, t1, 100, 'atk');
  run(G, 10); // 等小兵出來
  const mine = G.ents.find((e) => !e.dead && e.kind === 'creep' && e.team === 0);
  mine.x = t1.x; mine.y = t1.y + 200;
  const b = damage(G, h, t1, 100, 'atk');
  ok(a > 0 && Math.abs(a / b - T.towers.noCreepMul) < 0.01, '旁邊沒有自己小兵時，英雄打塔傷害打折', a + ' / ' + b);
}

console.log('難度');
{
  const G = createGame(T, { slots: defaultSlots(T, 'sasa', 5), seed: 3, diff: 'easy' }); aiInit(G);
  ok(G.heroes.filter((h) => h.team === 0 && h.ctrl === 'bot').every((h) => h.ai.diff === 'normal'), '選輕鬆時，自己隊上的電腦隊友維持普通');
  ok(G.heroes.filter((h) => h.team === 1).every((h) => h.ai.diff === 'easy'), '對手電腦是輕鬆');
}

console.log('英雄成長');
{
  const G = game(); const h = G.me;
  ok(h.level === 1 && h.pts === 1, '1 級有 1 點技能點');
  ok(!canLearn(G, h, 'R') && canLearn(G, h, 'Q'), '1 級不能學大絕、可以學 Q');
  learn(G, h, 'Q'); ok(h.skills.Q === 1 && h.pts === 0, '學了 Q');
  ok(!learn(G, h, 'W'), '沒點數不能再學');
  addXp(G, h, 1e6); ok(h.level === 12, '經驗滿到 12 級', h.level);
  ok(canLearn(G, h, 'R'), '6 級以上可以學大絕');
}

console.log('技能');
{
  for (const key of Object.keys(T.heroes)) {
    const G = game(key); const h = G.me;
    addXp(G, h, 1e6); for (const k of ['R', 'Q', 'W', 'Q', 'W', 'R', 'Q', 'W', 'R', 'Q', 'W']) learn(G, h, k);
    const foe = G.heroes.find((x) => x.team !== h.team);
    foe.x = h.x + 200; foe.y = h.y - 200; foe.px = foe.x; foe.py = foe.y; foe.maxHp = foe.hp = 1e7;
    run(G, 0.3); // 先讓視野更新（看不到的敵人不能指定）
    let casts = 0, errs = [];
    for (const k of SKEYS) {
      h.mp = h.maxMp; h.cdT[k] = 0;
      C(G, { c: 'cast', k, x: foe.x, y: foe.y, t: foe.id });
      for (let i = 0; i < 60; i++) { step(G, 1 / 30); for (const e of G.events) { if (e.e === 'cast' && e.id === h.id) casts++; if (e.e === 'err' && e.id === h.id) errs.push(e.why); } G.events.length = 0; }
    }
    ok(casts === 3, `${T.heroes[key].name}：Q W R 都放得出來`, casts + ' ' + errs.join(','));
  }
}

console.log('商店');
{
  const G = game(); const h = G.me; h.gold = 5000;
  ok(buy(G, h, 'brush') && h.items.length === 1, '在泉水旁買東西直接進背包');
  const p = priceFor(G, h, 'bigbrush');
  ok(p.cost === T.items.bigbrush.cost + T.items.brush.cost && p.use.length === 1, '合成：已有的零件不用再買');
  const atk0 = h.atk; buy(G, h, 'bigbrush');
  ok(h.items.length === 1 && h.items[0].id === 'bigbrush' && h.atk > atk0, '合成後零件消失、攻擊變高');
  h.x = 1800; h.y = 1800; buy(G, h, 'shoes');
  ok(h.stash.length === 1 && G.ents.some((e) => e.kind === 'courier'), '不在家買的東西由紙飛機送');
  run(G, 25);
  ok(h.stash.length === 0 && h.items.some((it) => it.id === 'shoes'), '紙飛機把東西送到');
  h.gold = 0; ok(!buy(G, h, 'seed'), '錢不夠買不了');
}

console.log('援軍');
{
  const G = game(); const h = G.me; h.gold = 1000;
  C(G, { c: 'reinf', lane: 'mid' });
  ok(h.gold === 1000 - T.reinforce.cost && G.teams[0].reinf.mid === T.reinforce.count, '花錢叫援軍');
  C(G, { c: 'reinf', lane: 'top' });
  ok(h.gold === 1000 - T.reinforce.cost, '援軍冷卻中不能再叫');
}

console.log('連線');
{
  ok(cleanCmd(T, { c: 'move', x: 'a', y: 5 }).x === 0, '亂傳的座標變 0');
  ok(cleanCmd(T, { c: 'eval', code: 'x' }) === null, '不認得的指令擋掉');
  ok(cleanCmd(T, { c: 'buy', i: '__proto__' }) === null, '不存在的道具擋掉');
  ok(cleanCmd(T, { c: 'cast', k: 'Z' }) === null, '不存在的技能鍵擋掉');
  const G = game(); aiInit(G); run(G, 20, true);
  const s = JSON.parse(JSON.stringify(snapshot(G)));
  ok(JSON.stringify(s).length < 30000, '快照夠小', JSON.stringify(s).length);
  const V = { kind: 'view', T, map: G.map, t: 0, ents: [], heroes: [], byId: new Map(), vis: [new Set(), new Set()], eyes: [[], []], teams: [{}, {}], over: false, winner: -1 };
  applySnapshot(V, s);
  ok(V.heroes.length === 10 && Math.abs(V.t - G.t) < 0.1, '客人收到快照後看到一樣的戰場');
}

console.log('電腦對打要打得完，而且打得像樣（約 30 秒）');
{
  for (const [seed, diff] of [[5, 'normal'], [11, 'hard']]) {
    const r = aiGame(T, { seed, diff }), G = r.G;
    ok(G.over && G.t < 25 * 60, `種子 ${seed}（${diff}）25 分鐘內分出勝負`, Math.round(G.t) + ' 秒');
    ok(G.heroes.every((h) => h.level >= 6), '每位電腦英雄都升到 6 級以上');
    // 2026-12-22 以前電腦會衝塔、追進對面家裡，一場被沙堡和沙浴池打倒約 20 次（現在 0～3 次）
    const fed = (r.causes.tower || 0) + (r.causes.proj || 0);
    ok(fed <= 6, '電腦很少被沙堡或對面沙浴池打倒（一場最多 6 次）', fed + ' 次');
    ok(r.earlyDive <= 4, '前 5 分鐘很少倒在敵方沙堡下或家裡（最多 4 次）', r.earlyDive + ' 次');
    ok(r.stuckMax < 4, '沒有英雄下了命令卻卡在原地 4 秒以上', r.stuckMax.toFixed(1) + ' 秒');
  }
}

console.log(`\n${pass} 項通過，${fail} 項失敗`);
process.exit(fail ? 1 : 0);
