// 收藏本：成就都拿得到、魔杖都解得開、舊存檔不會壞
import { readFileSync } from 'node:fs';
import { tally, points, done, DROP } from '../js/book.js';
const D = JSON.parse(readFileSync(new URL('../data/game.json', import.meta.url))), ORDER = Object.keys(D.lore);
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗', m); } };
ok(ORDER.length === 12 && ORDER.every((lv) => D.levels[lv] && D.lore[lv].length === 2), '圖鑑要有 12 位、每位兩句');
const zero = tally({}, ORDER); ok(D.feats.every((a) => !done(a, zero)), '新存檔不該有成就'); ok(points(zero) === 0, '新存檔是 0 點');
const st = {}, tr = {}; for (const lv of ORDER) { st[lv] = 7; st[`${lv}!`] = 7; } for (const t of D.trials) tr[t.id] = { m: 2, t: 1 };
const full = tally({ stars: st, trials: tr, rush: { n: 12 }, runs: 99, back: 9999, most: 40, dayBest: 9 }, ORDER);
for (const a of D.feats) { ok(done(a, full), `全破存檔還拿不到「${a.name}」`); for (const k of Object.keys(a.need)) ok(k in full, `「${a.name}」用了沒有的數字 ${k}`); }
ok(full.stars === 36 && full.gold === D.trials.length, '全破是 36 星加 24 金牌');
ok(D.wands[0].at === 0, '第一支魔杖一開始就有'); for (const w of D.wands) { ok(w.at <= points(full), `魔杖「${w.name}」解不開`); ok(DROP[w.drop], `魔杖「${w.name}」沒有小圖案`); }
ok(new Set(D.feats.map((a) => a.id)).size === 24 && new Set(D.wands.map((w) => w.id)).size === 8, '編號不能重複');
const old = tally({ wins: 1, best: 80, stars: {} }, ORDER); ok(old.whale === 1 && old.stars === 1, '最早的存檔（只有 best）也要算打贏雲鯨');
console.log(bad ? `收藏本：${bad} 項沒過` : '收藏本：全部通過'); process.exit(bad ? 1 : 0);
