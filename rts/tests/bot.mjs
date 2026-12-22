// 機器人整局測試：node rts/tests/bot.mjs [quick]
// 1) 劇情：讓「普通電腦」代替玩家打第 1、3 章，確認打得完、時間合理。
// 2) 對戰：四陣營互打（電腦對電腦），確認每場都會分出勝負、沒有哪族一面倒。
import { readFileSync } from 'node:fs';
import { createGame, step, applyCmd } from '../js/sim.js';
import { playerAiInit } from '../js/ai_player.js';
import { expandTuning, PLAY_FACTIONS } from '../js/data.js';
import { CHAPTERS } from '../js/campaign.js';

const tuning = expandTuning(JSON.parse(readFileSync(new URL('../data/tuning.json', import.meta.url))));
const quick = process.argv.includes('quick');
let fail = 0;
const mm = (t) => (t / 60).toFixed(1) + ' 分';

function play(G, limit) {
  while (!G.over && G.t < limit) { step(G, 1 / 30); G.events.length = 0; }
  return G.over;
}

console.log('劇情（電腦代打）');
for (const id of [1, 2, 3, 4, 5]) {
  const ch = CHAPTERS.find((c) => c.id === id);
  const cfg = ch.config(ch.diff);
  cfg.players[0] = { ...cfg.players[0], ctrl: 'ai', diff: 'normal' };
  const G = createGame(tuning, { ...cfg, seed: 3 });
  G.mission = ch; if (ch.setup) ch.setup(G);
  if (id === 2) { // 第 2 章：先讓沙沙走到呼嚕的炭窯
    const h = G.list.find((e) => e.id === G.players[0].heroId), k = G.list.find((e) => e.team === 1 && e.type === 'tower');
    G.players[0].ctrl = 'idle';
    applyCmd(G, { c: 'move', p: 0, ids: [h.id], x: k.x - 120, y: k.y + 140 });
    while (!G.campaign.joined && G.t < 120) { step(G, 1 / 30); G.events.length = 0; }
    G.players[0].ctrl = 'ai'; playerAiInit(G, G.players[0]);
  }
  const o = play(G, 45 * 60);
  const good = o && o.winAlly === G.players[0].ally;
  if (!good) fail++;
  console.log(`  ${good ? '✓' : '✗'} 第 ${id} 章 ${ch.title}：${o ? (good ? '過關' : '輸') + '（' + o.reason + '）' : '45 分鐘沒打完'} ${mm(G.t)}`);
}

console.log('對戰（電腦對電腦，普通）');
const wins = Object.fromEntries(PLAY_FACTIONS.map((f) => [f, 0]));
const pairs = [];
for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) pairs.push([PLAY_FACTIONS[i], PLAY_FACTIONS[j]]);
for (const [a, b] of quick ? pairs.slice(0, 2) : pairs) {
  for (const flip of quick ? [false] : [false, true]) {
    const [fa, fb] = flip ? [b, a] : [a, b];
    const G = createGame(tuning, { layout: 'twin', mode: 'skirmish', seed: 17, players: [{ faction: fa, ctrl: 'ai', diff: 'normal' }, { faction: fb, ctrl: 'ai', diff: 'normal' }] });
    const o = play(G, 45 * 60);
    if (!o) { fail++; console.log(`  ✗ ${fa} vs ${fb}：45 分鐘沒打完`); continue; }
    const w = o.winAlly === 0 ? fa : fb; wins[w]++;
    console.log(`  ✓ ${tuning.factions[fa].name} vs ${tuning.factions[fb].name}：${tuning.factions[w].name}贏 ${mm(o.t)}`);
  }
}
console.log('  勝場：' + PLAY_FACTIONS.map((f) => `${tuning.factions[f].name} ${wins[f]}`).join('、'));
if (!quick && Math.max(...Object.values(wins)) >= 6) { fail++; console.log('  ✗ 有一族全勝，平衡要調'); }

console.log('電腦難度（普通玩家代打 vs 三難度）');
for (const d of ['easy', 'hard']) {
  const G = createGame(tuning, { layout: 'twin', mode: 'skirmish', seed: 23, players: [{ faction: 'sand', ctrl: 'ai', diff: 'normal' }, { faction: 'forest', ctrl: 'ai', diff: d }] });
  const o = play(G, 45 * 60);
  const exp = d === 'easy' ? 0 : 1;
  const good = o && o.winAlly === exp;
  if (!good) console.log(`  （提醒）普通 vs ${d}：${o ? '第 ' + o.winAlly + ' 方贏' : '沒打完'}`);
  else console.log(`  ✓ 普通 vs ${tuning.ai.player[d].name}：${d === 'easy' ? '普通贏' : '困難贏'} ${mm(o.t)}`);
}

if (fail) { console.log(`\n${fail} 項沒過`); process.exit(1); }
console.log('\n全部過');
