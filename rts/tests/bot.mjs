// 平衡檢查：一個「普通玩家」程度的機器人照常見開局玩，看三種難度各撐多久、能不能贏。
// node rts/tests/bot.mjs [easy|normal|hard] [分鐘]
import { readFileSync } from 'node:fs';
import { createGame, step, cmdSmart, cmdBuild, cmdTrain, cmdResearch, cmdMove, cmdSkill, canPlace, canAfford, get } from '../js/sim.js';

const tuning = JSON.parse(readFileSync(new URL('../data/tuning.json', import.meta.url)));
const diff = process.argv[2] || 'normal';
const MIN = +(process.argv[3] || 25);
const G = createGame(tuning, { difficulty: diff });
const mine = (t) => G.list.filter((e) => !e.dead && e.team === 0 && e.type === t);
const tower = () => mine('tower')[0];
const log = [];
const say = (s) => log.push(`${String(Math.floor(G.t / 60)).padStart(2, '0')}:${String(Math.floor(G.t % 60)).padStart(2, '0')} ${s}`);
for (const e of G.events) void e;

function place(type, near, workers, rmin = 3, rmax = 9) {
  const d = tuning.buildings[type];
  for (let r = rmin; r <= rmax; r++) for (let a = 0; a < 16; a++) {
    const tx = Math.round(near.tx + near.w / 2 + Math.cos(a / 16 * Math.PI * 2) * r - d.w / 2);
    const ty = Math.round(near.ty + near.h / 2 + Math.sin(a / 16 * Math.PI * 2) * r - d.h / 2);
    if (canPlace(G, type, tx, ty)) return cmdBuild(G, type, tx, ty, workers.map((w) => w.id));
  }
  return null;
}
function nearestRes(res, x, y) {
  let best = null, bd = Infinity;
  for (const e of G.list) if (!e.dead && e.kind === 'res' && e.res === res && G.explored[e.ty * G.N + e.tx]) { const d = Math.hypot(e.x - x, e.y - y); if (d < bd) { bd = d; best = e; } }
  return best;
}
let attacking = false, lastWaveLog = 0;
function think() {
  const tw = tower(); if (!tw) return;
  const workers = mine('worker');
  const army = G.list.filter((e) => !e.dead && e.team === 0 && e.kind === 'unit' && e.type !== 'worker');
  const building = G.list.some((e) => !e.dead && e.team === 0 && e.kind === 'building' && e.built < 1 && e.type === 'house');
  // 人口
  if (G.popCap - G.pop <= 3 && G.popCap < 60 && !building && G.res.wood >= 30) {
    const w = workers.find((u) => u.order && u.order.type === 'gather' && u.order.res === 'wood') || workers[0];
    if (place('house', tw, [w], 5, 11)) say(`蓋小窩（人口 ${G.pop}/${G.popCap}）`);
  }
  // 工人
  if (workers.length < 20 && tw.queue.length === 0 && G.res.food >= 50) cmdTrain(G, tw.id, 'worker');
  // 營房
  const bks = mine('barracks');
  if (workers.length >= 8 && bks.length < (G.age >= 2 ? 2 : 1) && G.res.wood >= 150 && !G.list.some((e) => !e.dead && e.type === 'barracks' && e.built < 1)) {
    if (place('barracks', tw, workers.slice(0, 2), 5, 10)) say('蓋營房');
  }
  // 果園：果叢快沒了
  const bushes = G.list.filter((e) => !e.dead && e.type === 'cactus' && Math.hypot(e.x - tw.x, e.y - tw.y) < 600).length;
  void bushes;
  // 升紀元
  if (G.age === 1 && workers.length >= 12 && canAfford(G, tuning.ages[1].cost) && !tw.queue.some((q) => q.id === 'age2')) { cmdResearch(G, tw.id, 'age2'); say('升琉璃紀'); }
  if (G.age === 2 && workers.length >= 16 && army.length >= 12 && canAfford(G, tuning.ages[2].cost) && !tw.queue.some((q) => q.id === 'age3')) { cmdResearch(G, tw.id, 'age3'); say('升星砂紀'); }
  // 練兵
  for (const bk of bks) {
    if (bk.built < 1 || bk.queue.length >= 2) continue;
    const opts = G.age >= 2 ? ['bear', 'frog', 'spiky', 'frog'] : ['spiky', 'frog'];
    const t = opts[(army.length + bk.id) % opts.length];
    if (G.res.food > 120 || workers.length >= 14) cmdTrain(G, bk.id, t);
    if (G.age >= 2) for (const r of ['shell', 'spikes', 'longshot']) if (!G.researched.has(r) && canAfford(G, tuning.research[r].cost) && G.res.food > 300) cmdResearch(G, bk.id, r);
  }
  // 閒置工人分配
  const want = { food: 0.5, wood: 0.32, sand: 0.18 };
  if (G.age >= 2) { want.food = 0.45; want.wood = 0.25; want.sand = 0.3; }
  const cnt = { food: 0, wood: 0, sand: 0 };
  for (const w of workers) if (w.order && w.order.res) cnt[w.order.res]++;
  for (const w of workers) {
    if (w.order) continue;
    const need = Object.keys(want).sort((a, b) => cnt[a] / Math.max(1, workers.length) - want[a] - (cnt[b] / Math.max(1, workers.length) - want[b]))[0];
    let r = nearestRes(need, tw.x, tw.y);
    if (need === 'food') {
      const f = mine('farm').find((f) => f.built >= 1 && (!f.farmer || !get(G, f.farmer) || get(G, f.farmer).order?.id !== f.id));
      if (f) r = f;
      else if (!r || Math.hypot(r.x - tw.x, r.y - tw.y) > 500) { if (G.res.wood >= 60 && place('farm', tw, [w], 3, 8)) { say('蓋果園'); cnt.food++; continue; } }
    }
    if (r && (need !== 'food' || r.kind === 'building' || Math.hypot(r.x - tw.x, r.y - tw.y) <= 900)) { cmdSmart(G, [w.id], r.x, r.y, r.id); cnt[need]++; }
  }
  // 倉庫：木頭太遠
  if (!mine('storage').length && workers.length >= 10 && G.res.wood >= 80) {
    const tree = nearestRes('wood', tw.x, tw.y);
    if (tree && Math.hypot(tree.x - tw.x, tree.y - tw.y) > 360) { const w = workers.find((u) => u.order && u.order.res === 'wood'); if (w && place('storage', { tx: tree.tx, ty: tree.ty, w: 1, h: 1 }, [w], 2, 4)) say('蓋倉庫'); }
  }
  // 防守：有敵人靠近就全軍打過去，沒事就回集合點
  const threat = G.list.filter((e) => !e.dead && e.team === 1 && e.kind === 'unit' && Math.hypot(e.x - tw.x, e.y - tw.y) < 900);
  const idleArmy = army.filter((u) => !u.order || u.order.type === 'move');
  if (threat.length && !attacking) {
    cmdMove(G, army.map((u) => u.id), threat[0].x, threat[0].y, true);
    const h = get(G, G.heroId); if (h && threat.some((e) => Math.hypot(e.x - h.x, e.y - h.y) < 120)) cmdSkill(G);
  } else if (!attacking) {
    const rx = tw.x + 260, ry = tw.y - 260;
    const far = idleArmy.filter((u) => Math.hypot(u.x - rx, u.y - ry) > 200);
    if (far.length) cmdMove(G, far.map((u) => u.id), rx, ry);
  }
  // 進攻
  const strength = army.reduce((s, u) => s + u.hp, 0);
  if (!attacking && army.length >= 22 && strength > 3000) { attacking = true; say(`全軍出擊（${army.length} 隻）`); }
  if (attacking) {
    const nest = G.list.find((e) => !e.dead && e.type === 'nest');
    if (nest) {
      const targ = G.list.filter((e) => !e.dead && e.team === 1 && e.kind === 'building').sort((a, b) => Math.hypot(a.x - tw.x, a.y - tw.y) - Math.hypot(b.x - tw.x, b.y - tw.y))[0];
      for (const u of army) if (!u.order) cmdMove(G, [u.id], targ.x, targ.y, true);
      if (army.length < 8) { attacking = false; say('撤退重整'); }
      const h = get(G, G.heroId); if (h && G.list.some((e) => !e.dead && e.team === 1 && Math.hypot(e.x - h.x, e.y - h.y) < 120)) cmdSkill(G);
    }
  }
}

let thinkT = 0;
const dt = 1 / 30;
while (G.t < MIN * 60 && !G.over) {
  step(G, dt);
  thinkT -= dt;
  if (thinkT <= 0) { thinkT = 1; think(); }
  for (const e of G.events) {
    if (e.type === 'wave') say(`霉霉幫第 ${e.n} 波（${e.count} 隻）— 我方兵 ${G.list.filter((u) => !u.dead && u.team === 0 && u.kind === 'unit' && u.type !== 'worker').length}、工人 ${mine('worker').length}`);
    if (e.type === 'research' && (e.id === 'age2' || e.id === 'age3')) say(`到了${tuning.ages[e.age - 1].name}`);
    if (e.type === 'die' && e.kind === 'building') say(`${e.team === 0 ? '我方' : '霉霉幫'}的${tuning.buildings[e.etype].name}倒了`);
    if (e.type === 'heroDown') say('沙沙倒下');
  }
  G.events.length = 0;
  void lastWaveLog;
}
console.log(log.join('\n'));
console.log(`\n結果（${diff}）：${G.over ? (G.over.win ? '勝利 ' + G.over.reason : '失敗') : '未分勝負'}，${Math.floor(G.t / 60)} 分 ${Math.floor(G.t % 60)} 秒；擊退 ${G.stats.killed}、損失 ${G.stats.lost}、工人 ${mine('worker').length}、採集 ${JSON.stringify(G.stats.gathered)}`);
if (process.env.DBG) { const c = {}; for (const w of mine('worker')) { const k = w.order ? w.order.type + ':' + (w.order.res || '') : 'idle'; c[k] = (c[k] || 0) + 1; } console.log(c); }
