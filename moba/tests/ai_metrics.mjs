// 電腦互打統計：看電腦英雄打得像不像樣（會不會衝塔送死、發呆、來回走），調 AI 或數值後拿來前後對照。
//   node moba/tests/ai_metrics.mjs [場數=8] [難度=normal]
// 每場換一組隊伍，種子固定，所以同一份程式跑幾次數字都一樣。test.mjs 也用這裡的 aiGame 做防呆。
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { createGame, step, defaultSlots } from '../js/sim.js';
import { aiInit, aiStep } from '../js/ai.js';

globalThis.performance ??= { now: () => Date.now() };

// 跑一場電腦互打，回傳這一場的統計
export function aiGame(T, { seed = 5, diff = 'normal', slots = null, maxMin = 30 } = {}) {
  slots = slots || defaultSlots(T, 'sasa').map((s) => ({ ...s, ctrl: 'bot' }));
  const G = createGame(T, { slots, seed, diff }); aiInit(G);
  const st = new Map(G.heroes.map((h) => [h.id, { idle: 0, flips: 0, lastDir: 0, home: 0, alive: 0, lx: h.x, ly: h.y, lh10: 0, stuck: 0, stuckMax: 0 }]));
  const S = { seed, diff, causes: {}, zone: {}, earlyDive: 0, firstBlood: 0, firstTower: 0, deaths: 0 };
  let tick = 0;
  while (!G.over && G.t < maxMin * 60) {
    aiStep(G, 1 / 30); step(G, 1 / 30);
    for (const e of G.events) {
      if (e.e === 'kill') {
        const v = G.byId.get(e.victim);
        // 死因：被英雄打倒、小兵、沙堡、野怪；proj 是對面沙浴池
        const cause = e.killer ? 'hero' : (e.by || '?');
        S.causes[cause] = (S.causes[cause] || 0) + 1; S.deaths++;
        if (!S.firstBlood) S.firstBlood = G.t;
        const foeTower = G.ents.find((t) => !t.dead && t.kind === 'tower' && t.team !== v.team && (t.x - e.x) ** 2 + (t.y - e.y) ** 2 < (t.range + 60) ** 2);
        const [bx, by] = T.teams[1 - v.team].base;
        const inFoeBase = (bx - e.x) ** 2 + (by - e.y) ** 2 < 700 ** 2;
        const z = inFoeBase ? 'foeBase' : foeTower ? 'foeTower' : 'field';
        S.zone[z] = (S.zone[z] || 0) + 1;
        if ((inFoeBase || foeTower) && G.t < 300) S.earlyDive++;
      }
      if (e.e === 'tower' && !S.firstTower) S.firstTower = G.t;
    }
    G.events.length = 0;
    if (++tick % 6 === 0) for (const h of G.heroes) {
      const s = st.get(h.id);
      if (h.respawnT > 0) { s.lx = h.x; s.ly = h.y; s.stuck = 0; continue; }
      s.alive += 0.2;
      const [fx, fy] = T.teams[h.team].fountain;
      const atHome = (h.x - fx) ** 2 + (h.y - fy) ** 2 < 620 ** 2;
      if (atHome) s.home += 0.2;
      const mv = Math.hypot(h.x - s.lx, h.y - s.ly);
      if (mv < 2 && !atHome && h.wind <= 0 && h.atkT <= 0 && h.recallT <= 0 && h.stunT <= 0) s.idle += 0.2;
      // 下了「走」的命令卻一直沒動（卡住）
      if (mv < 1 && h.order && h.order.t === 'move' && h.stunT <= 0 && h.rootT <= 0) { s.stuck += 0.2; s.stuckMax = Math.max(s.stuckMax, s.stuck); } else s.stuck = 0;
      // 朝敵方基地是前進、反過來是後退；方向反過來算一次掉頭
      const dir = Math.sign((h.x - s.lx) * (h.team ? -1 : 1) + (s.ly - h.y) * (h.team ? -1 : 1));
      if (mv > 20 && dir && s.lastDir && dir !== s.lastDir) s.flips++;
      if (mv > 20 && dir) s.lastDir = dir;
      s.lx = h.x; s.ly = h.y;
    }
    if (Math.abs(G.t - 600) < 1 / 60) for (const h of G.heroes) st.get(h.id).lh10 = h.lh;
  }
  const all = [...st.values()], avg = (f) => all.reduce((a, s) => a + f(s), 0) / all.length;
  return {
    ...S, G, over: G.over, winner: G.winner, t: G.t,
    killsPerMin: (G.teams[0].kills + G.teams[1].kills) / (G.t / 60),
    idle: avg((s) => s.idle / Math.max(1, s.alive)), home: avg((s) => s.home / Math.max(1, s.alive)),
    flipsPerMin: avg((s) => s.flips) / (G.t / 60), stuckMax: Math.max(...all.map((s) => s.stuckMax)),
    lh10: G.t >= 600 ? avg((s) => s.lh10) : null, minLevel: Math.min(...G.heroes.map((h) => h.level)),
  };
}

// 直接執行：跑幾場印總表
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const T = JSON.parse(readFileSync(new URL('../data/tuning.json', import.meta.url)));
  const N = +(process.argv[2] || 8), diff = process.argv[3] || 'normal';
  const keys = Object.keys(T.heroes), games = [], hero = {};
  for (let g = 0; g < N; g++) {
    // 每場換一組隊伍（固定的洗牌，不用 Math.random）
    const order = keys.slice(); let a = (g + 1) * 7919;
    const R = () => { a = (a * 1103515245 + 12345) & 0x7fffffff; return a / 0x7fffffff; };
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    const r = aiGame(T, { seed: 1000 + g * 17, diff, slots: order.map((k, i) => ({ team: i < 5 ? 0 : 1, hero: k, ctrl: 'bot' })) });
    games.push(r);
    for (const h of r.G.heroes) { const s = hero[h.key] ||= { n: 0, w: 0, k: 0, d: 0 }; s.n++; if (r.over && h.team === r.winner) s.w++; s.k += h.kills; s.d += h.deaths; }
  }
  const avg = (f, L = games) => (L.length ? L.reduce((s, g) => s + f(g), 0) / L.length : 0), f = (v, d = 1) => +v.toFixed(d);
  const sum = (k) => { const o = {}; for (const g of games) for (const [c, n] of Object.entries(g[k])) o[c] = (o[c] || 0) + n; return o; };
  const done = games.filter((g) => g.over);
  console.log(`場數 ${N}（${diff}）  沒打完 ${N - done.length}  勝場 晴天 ${done.filter((g) => g.winner === 0).length}／月夜 ${done.filter((g) => g.winner === 1).length}`);
  console.log(`平均時間 ${f(avg((g) => g.t, done) / 60)} 分（${done.map((g) => f(g.t / 60)).join('、')}）`);
  console.log(`每分鐘擊倒 ${f(avg((g) => g.killsPerMin), 2)}  首殺 ${f(avg((g) => g.firstBlood))} 秒  第一座沙堡 ${f(avg((g) => g.firstTower) / 60)} 分`);
  console.log('死因（hero 英雄、creep 小兵、tower 沙堡、proj 對面沙浴池、neutral 野怪）', JSON.stringify(sum('causes')));
  console.log('倒在哪（field 路上野區、foeTower 敵方沙堡下、foeBase 敵方家裡）', JSON.stringify(sum('zone')), ` 前 5 分鐘衝塔衝家倒下 ${games.reduce((s, g) => s + g.earlyDive, 0)} 次`);
  const lh = games.filter((g) => g.lh10 != null);
  console.log(`10 分鐘補刀 ${f(avg((g) => g.lh10, lh))}  發呆 ${f(avg((g) => g.idle) * 100)}%  在家 ${f(avg((g) => g.home) * 100)}%  每位英雄每分鐘掉頭 ${f(avg((g) => g.flipsPerMin), 2)} 次  卡住最久 ${f(Math.max(...games.map((g) => g.stuckMax)))} 秒`);
  console.log('英雄 勝率／場均擊倒／場均倒下：' + keys.map((k) => { const s = hero[k] || { n: 1, w: 0, k: 0, d: 0 }; return `${T.heroes[k].name} ${Math.round((100 * s.w) / s.n)}% ${f(s.k / s.n)}/${f(s.d / s.n)}`; }).join('  '));
}
