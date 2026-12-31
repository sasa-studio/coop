// 勝率表：node nosun/tests/balance.mjs [場數] [第幾關 0-2]
import fs from 'node:fs'; import { BOTS, run } from './bots.mjs';
const D = JSON.parse(fs.readFileSync(new URL('../data/game.json', import.meta.url))), N = +process.argv[2] || 30;
for (const lv of process.argv[3] ? [+process.argv[3]] : [0, 1, 2]) for (const sh of ['tall', 'wide']) for (const b of Object.keys(BOTS)) { let w = 0, t = 0, l = 0, hp = 0; const by = {}; for (let i = 0; i < N; i++) { const S = run(D, lv, b, i + 1, sh); if (S.over === 'win') { w++; t += S.t; } else hp += S.hero.hp / S.hero.max; l += S.hero.lvl; for (const k in S.stat.by) by[k] = (by[k] || 0) + S.stat.by[k] / N; }
  console.log(D.levels[lv].name, sh, b.padEnd(6, '　'), `贏 ${Math.round(w / N * 100)}%`, w ? `平均 ${Math.round(t / w)} 秒` : '', `他升到 ${(l / N).toFixed(1)} 級`, w < N ? `輸時剩血 ${Math.round(hp / (N - w) * 100)}%` : '', Object.entries(by).map(([k, v]) => k + Math.round(v)).join(' ')); }
