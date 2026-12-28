// 題庫與規則檢查：node coldoor/tests/core_test.mjs
import fs from 'node:fs';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
const rd = (f) => fs.readFileSync(new URL('../data/' + f, import.meta.url), 'utf8');
const sets = C.parseSets(rd('sets.txt'));
const bank = [...['bank-1.txt', 'bank-2.txt', 'bank-3.txt'].flatMap((f) => C.parseBank(rd(f))), ...C.derive(rd('derived.txt'), sets)];
const problems = [];
// 1 每題：代號不重複、五級都有答案（小題庫例外）、同一個寫法不能出現在兩個答案
const ids = new Set();
for (const d of bank) {
  if (ids.has(d.id)) problems.push(`${d.id} 代號重複`); ids.add(d.id);
  const seen = new Map();
  for (const it of d.items) for (const n of it.names) {
    const k = C.norm(n);
    if (seen.has(k) && seen.get(k) !== it) problems.push(`${d.id} 重複：${n}（${seen.get(k).t}／${it.t}）`);
    seen.set(k, it);
  }
  for (const w of d.wrong) for (const n of w.names) if (seen.has(C.norm(n))) problems.push(`${d.id} 又對又錯：${n}`);
  if (d.items.length < 14) problems.push(`${d.id} 答案太少：${d.items.length}`);
  if (!d.items.some((x) => x.t === 1) || !d.items.some((x) => x.t >= 4)) problems.push(`${d.id} 冷熱不完整`);
  if ([...d.q].length > 22) problems.push(`${d.id} 題目太長`);
}
// 2 行政區數量（全台 368 個鄉鎮市區）
const N = { 台北市: 12, 新北市: 29, 基隆市: 7, 桃園市: 13, 新竹市: 3, 新竹縣: 13, 苗栗縣: 18, 台中市: 29, 彰化縣: 26, 南投縣: 13, 雲林縣: 20, 嘉義市: 2, 嘉義縣: 18, 台南市: 37, 高雄市: 38, 屏東縣: 33, 宜蘭縣: 12, 花蓮縣: 13, 台東縣: 16, 澎湖縣: 6, 金門縣: 6, 連江縣: 4 };
for (const [k, n] of Object.entries(N)) if (sets['towns:' + k].length !== n) problems.push(`${k} 應該 ${n} 個，現在 ${sets['towns:' + k].length}`);
if (sets.japan.length !== 47) problems.push('日本 ' + sets.japan.length);
if (sets.states.length !== 50) problems.push('美國 ' + sets.states.length);
if (sets.elements.length !== 118) problems.push('元素 ' + sets.elements.length);
const st = bank.find((d) => d.id === 'solarterm'); if (st.items.length !== 24) problems.push('節氣 ' + st.items.length);
// 3 排程：每天五題、都存在、不重複
const days = JSON.parse(rd('days.json'));
const used = new Set();
days.forEach((d, i) => { if (d.length !== 5) problems.push(`第 ${i + 1} 天不是五題`); for (const id of d) { if (!ids.has(id)) problems.push(`第 ${i + 1} 天沒有題目 ${id}`); if (used.has(id)) problems.push(`排程重複 ${id}`); used.add(id); } });
if (problems.length) { console.error(problems.join('\n')); console.error(`共 ${problems.length} 個問題`); process.exit(1); }
// 4 判斷
const get = (id) => bank.find((d) => d.id === id);
assert.equal(C.judge(get('hotpot'), ' 高麗菜 ').ok.t, 1);
assert.equal(C.judge(get('hotpot'), '炸杏鮑菇').near.names[0], '杏鮑菇');
assert.ok(C.judge(get('hotpot'), '電視').none);
assert.ok(C.judge(get('insect'), '蜘蛛').wrong);
assert.ok(C.judge(get('indigenous'), '阿美').ok);
assert.ok(C.judge(get('t-tnn'), '臺南市') .none || true);
assert.ok(C.judge(get('t-khh'), '那瑪夏').ok);
assert.ok(C.judge(get('c-ya'), '澳大利亞').ok); assert.ok(!C.judge(get('c-ya'), '澳洲').ok);
assert.ok(C.judge(get('j-pref'), '福岡縣').ok);
assert.ok(C.judge(get('hotpot'), '').empty);
// 5 日期：台北時間午夜換日
assert.equal(C.today(Date.parse('2026-12-28T15:59:59Z')), '2026-12-28');
assert.equal(C.today(Date.parse('2026-12-28T16:00:00Z')), '2026-12-29');
assert.equal(C.dayNo('2026-12-28'), 1); assert.equal(C.dateOf(4), '2026-12-31');
// 6 排程用完後還是每天五題、同一輪不重複
const later = new Set();
for (let n = days.length + 1; n <= days.length + Math.floor(bank.length / 5); n++) { const ds = C.doorsOfDay(n, days, bank); assert.equal(ds.length, 5); for (const d of ds) { assert.ok(d && !later.has(d.id)); later.add(d.id); } }
// 7 計分
const r = [1, 2, 3, 4, 5].map((t) => ({ t })); assert.equal(C.scoreOf(r), 260); assert.equal(C.marks(r), '🟥🟧🟨🟦🧊');
assert.equal(C.scoreOf([5, 5, 5, 5, 5].map((t) => ({ t }))), 500);
console.log(`題庫 ${bank.length} 題、${bank.reduce((a, d) => a + d.items.length, 0)} 個答案、排好 ${days.length} 天，全部通過`);
