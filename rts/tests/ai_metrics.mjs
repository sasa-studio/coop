// 電腦對手與四族平衡的量測：調電腦（ai_player.js）或數值（tuning.json）之前、之後各跑一次來對照。
// 單一輪 12 場的雜訊很大，四族勝率至少看 144 場（12 個種子）再下結論。
//
//   node rts/tests/ai_metrics.mjs balance [種子數=12] [起始種子=0] ['{"pond":{"hp":1.2}}']
//       四族普通電腦互打（每個種子 12 場，兩邊位置各一次）。第三個參數可以先試數值、不用改檔：
//       "pond":{…} 蓋掉陣營加成、"u:pond:melee":{…} 兵種、"h:guadi":{…} 英雄、"r:研究代號":[…] 研究效果
//   node rts/tests/ai_metrics.mjs difficulty [種子數=16]
//       同一族互打：普通對輕鬆、困難對普通（每 4 個種子 32 場）
//   node rts/tests/ai_metrics.mjs pressure
//       對一個不動的玩家：幾分升琉璃紀、第一波幾分幾個兵、幾分打倒；另外量 10／15／20 分累計練兵
//
// ROOT=另一份程式的資料夾（裡面要有 rts/js 與 rts/data）可以量舊版，拿來比前後。
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, resolve } from 'node:path';

const ROOT = resolve(process.env.ROOT || resolve(dirname(fileURLToPath(import.meta.url)), '../..'));
const F = ['sand', 'forest', 'pond', 'wind'];
const NAME = { sand: '沙丘', forest: '黑熊', pond: '荷花', wind: '風' };
const DIFF = { easy: '輕鬆', normal: '普通', hard: '困難' };
const isSoldier = (G, e) => e.kind === 'unit' && !['worker', 'hero'].includes(G.tuning.units[e.type].role);

async function load(mods) {
  const { createGame, step } = await import(pathToFileURL(ROOT + '/rts/js/sim.js').href);
  const { expandTuning } = await import(pathToFileURL(ROOT + '/rts/js/data.js').href);
  const raw = JSON.parse(readFileSync(ROOT + '/rts/data/tuning.json', 'utf8'));
  for (const k in mods || {}) {
    if (k.startsWith('u:')) { const [, f, role] = k.split(':'); raw.factions[f].units[role] = Object.assign(raw.factions[f].units[role] || {}, mods[k]); }
    else if (k.startsWith('r:')) raw.research[k.slice(2)].effects = mods[k];
    else if (k.startsWith('h:')) Object.assign(raw.heroes[k.slice(2)], mods[k]);
    else Object.assign(raw.factions[k].mods, mods[k]);
  }
  return { createGame, step, tuning: expandTuning(raw) };
}

// ---------- 一份工作（在子行程裡跑，結果印成一行 JSON）----------
async function job(j) {
  const { createGame, step, tuning } = await load(j.mods);
  const play = (players, seed, minutes = 45) => {
    const G = createGame(tuning, { layout: 'twin', mode: 'skirmish', seed, players });
    while (!G.over && G.t < minutes * 60) { step(G, 1 / 30); G.events.length = 0; }
    return G;
  };
  const out = [];
  if (j.kind === 'balance') {
    for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) for (const flip of [false, true]) {
      const fs = flip ? [F[b], F[a]] : [F[a], F[b]];
      const G = play(fs.map((f) => ({ faction: f, ctrl: 'ai', diff: 'normal' })), 17 + j.seed * 12);
      out.push([fs[0], fs[1], G.over ? fs[G.over.winAlly] : '', G.t]);
    }
  } else if (j.kind === 'difficulty') {
    for (const f of F) for (const flip of [false, true]) {
      const ds = flip ? [j.b, j.a] : [j.a, j.b];
      const G = play(ds.map((d) => ({ faction: f, ctrl: 'ai', diff: d })), 101 + j.seed * 7);
      out.push([G.over ? ds[G.over.winAlly] : '', G.t]);
    }
  } else if (j.kind === 'pressure') {
    // (1) 玩家完全不動：幾分升琉璃紀、第一波、幾分被打倒
    const G = createGame(tuning, { layout: 'twin', mode: 'skirmish', seed: j.seed, players: [{ faction: 'sand', ctrl: 'human' }, { faction: j.f, ctrl: 'ai', diff: j.diff }] });
    let first = null, age2 = 0;
    while (!G.over && G.t < 30 * 60) {
      step(G, 1 / 30);
      for (const ev of G.events) if (ev.type === 'aiAttack' && !first) first = [G.t, ev.n];
      G.events.length = 0;
      if (!age2 && G.players[1].age >= 2) age2 = G.t;
    }
    // (2) 玩家的建築打不壞：10／15／20 分累計練了幾個兵
    const H = createGame(tuning, { layout: 'twin', mode: 'skirmish', seed: j.seed, players: [{ faction: 'sand', ctrl: 'human' }, { faction: j.f, ctrl: 'ai', diff: j.diff }] });
    const seen = new Set(), made = {}; let n = 0, next = 600;
    while (H.t < 20 * 60 + 1) {
      step(H, 1 / 30); H.events.length = 0; H.over = null;
      for (const e of H.list) {
        if (e.team === 0 && e.kind === 'building') e.hp = e.maxHp;
        else if (e.team === 1 && !seen.has(e.id) && isSoldier(H, e)) { seen.add(e.id); n++; }
      }
      if (H.t >= next) { made[next / 60] = n; next += 300; }
    }
    out.push({ first, age2, end: G.over ? G.t : 0, made });
  }
  console.log(JSON.stringify(out));
}

// ---------- 把工作分給幾個子行程一起跑 ----------
function runAll(jobs) {
  const me = fileURLToPath(import.meta.url), res = new Array(jobs.length);
  let next = 0, done = 0;
  return new Promise((ok, fail) => {
    const start = () => {
      if (next >= jobs.length) return;
      const i = next++, p = spawn(process.execPath, [me, '--job', JSON.stringify(jobs[i])], { stdio: ['ignore', 'pipe', 'inherit'] });
      let buf = '';
      p.stdout.on('data', (d) => { buf += d; });
      p.on('close', (code) => {
        if (code) return fail(new Error('子行程失敗：' + JSON.stringify(jobs[i])));
        res[i] = JSON.parse(buf);
        process.stderr.write(`\r${++done}/${jobs.length} `);
        if (done === jobs.length) { process.stderr.write('\n'); ok(res); } else start();
      });
    };
    for (let k = 0; k < Math.min(availableParallelism(), jobs.length); k++) start();
  });
}
const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const min = (s) => (s / 60).toFixed(1);

const [cmd, ...args] = process.argv.slice(2);
if (cmd === '--job') await job(JSON.parse(args[0]));
else if (cmd === 'balance') {
  const n = +args[0] || 12, s0 = +args[1] || 0, mods = args[2] ? JSON.parse(args[2]) : null;
  const rows = (await runAll(Array.from({ length: n }, (_, i) => ({ kind: 'balance', seed: s0 + i, mods })))).flat();
  const win = {}, games = {}, vs = {}; let open = 0, tsum = 0;
  for (const [a, b, w, t] of rows) {
    games[a] = (games[a] || 0) + 1; games[b] = (games[b] || 0) + 1;
    if (!w) { open++; continue; }
    win[w] = (win[w] || 0) + 1; tsum += t;
    const l = w === a ? b : a; vs[w + '>' + l] = (vs[w + '>' + l] || 0) + 1;
  }
  console.log(`四族互打 ${rows.length} 場（種子 ${s0}～${s0 + n - 1}${mods ? '，試數值 ' + JSON.stringify(mods) : ''}），沒打完 ${open}，平均 ${min(tsum / Math.max(1, rows.length - open))} 分`);
  console.log('勝率：' + F.map((f) => `${NAME[f]} ${win[f] || 0}/${games[f]}（${Math.round(100 * (win[f] || 0) / games[f])}%）`).join('、'));
  const ps = [];
  for (let i = 0; i < 4; i++) for (let k = i + 1; k < 4; k++) ps.push(`${NAME[F[i]]}:${NAME[F[k]]} ${vs[F[i] + '>' + F[k]] || 0}:${vs[F[k] + '>' + F[i]] || 0}`);
  console.log('對戰：' + ps.join('　'));
} else if (cmd === 'difficulty') {
  const n = +args[0] || 16;
  for (const [a, b] of [['easy', 'normal'], ['normal', 'hard']]) {
    const rows = (await runAll(Array.from({ length: n }, (_, i) => ({ kind: 'difficulty', a, b, seed: i })))).flat();
    const w = (d) => rows.filter((r) => r[0] === d).length;
    console.log(`${DIFF[a]} 對 ${DIFF[b]}（同族互打 ${rows.length} 場）：${DIFF[a]} 贏 ${w(a)}、${DIFF[b]} 贏 ${w(b)}、沒打完 ${w('')}，平均 ${min(avg(rows.filter((r) => r[0]).map((r) => r[1])))} 分`);
  }
} else if (cmd === 'pressure') {
  for (const diff of ['easy', 'normal', 'hard']) {
    const jobs = [];
    for (const f of F) for (const seed of [17, 29]) jobs.push({ kind: 'pressure', diff, f, seed });
    const rows = (await runAll(jobs)).flat();
    const up = rows.filter((r) => r.age2), fw = rows.filter((r) => r.first), ko = rows.filter((r) => r.end);
    console.log(`${DIFF[diff]}：升琉璃紀 平均 ${min(avg(up.map((r) => r.age2)))} 分（最晚 ${min(Math.max(0, ...up.map((r) => r.age2)))}，沒升 ${rows.length - up.length}）｜第一波 ${min(avg(fw.map((r) => r.first[0])))} 分、${avg(fw.map((r) => r.first[1])).toFixed(1)} 個兵｜打倒不動的玩家 ${min(avg(ko.map((r) => r.end)))} 分（沒打倒 ${rows.length - ko.length}）｜累計練兵 10 分 ${avg(rows.map((r) => r.made[10])).toFixed(1)}、15 分 ${avg(rows.map((r) => r.made[15])).toFixed(1)}、20 分 ${avg(rows.map((r) => r.made[20])).toFixed(1)}`);
  }
} else {
  console.log('用法：node rts/tests/ai_metrics.mjs balance [種子數] [起始種子] [試數值 JSON]｜difficulty [種子數]｜pressure');
}
