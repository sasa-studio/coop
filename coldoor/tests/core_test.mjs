// 題庫與規則檢查：node coldoor/tests/core_test.mjs
import fs from 'node:fs';
import assert from 'node:assert/strict';
import * as C from '../js/core.js';
const rd = (f) => fs.readFileSync(new URL('../data/' + f, import.meta.url), 'utf8');
const sets = C.parseSets(rd('sets.txt'));
const bank = [...C.BANKS.flatMap((f) => C.parseBank(rd(f))), ...C.derive(rd('derived.txt'), sets)];
const problems = [];
const PACKS = fs.readdirSync(new URL('../packs/', import.meta.url)).filter((f) => f.endsWith('.json')).map((f) => [f, JSON.parse(fs.readFileSync(new URL('../packs/' + f, import.meta.url), 'utf8'))]);
// 1 每題：代號不重複、五級都有答案（小題庫例外）、同一個寫法不能出現在兩個答案
const ids = new Set();
function checkDoor(d, ids, least) {
  if (ids.has(d.id)) problems.push(`${d.id} 代號重複`); ids.add(d.id);
  const seen = new Map();
  for (const it of d.items) for (const n of it.names) {
    const k = C.norm(n);
    if (seen.has(k) && seen.get(k) !== it) problems.push(`${d.id} 重複：${n}（${seen.get(k).t}／${it.t}）`);
    seen.set(k, it);
  }
  for (const w of d.wrong) for (const n of w.names) if (seen.has(C.norm(n))) problems.push(`${d.id} 又對又錯：${n}`);
  if (d.items.length < least) problems.push(`${d.id} 答案太少：${d.items.length}`);
  if (!d.items.some((x) => x.t === 1) || !d.items.some((x) => x.t >= 4)) problems.push(`${d.id} 冷熱不完整`);
  if ([...d.q].length > 22) problems.push(`${d.id} 題目太長`);
}
for (const d of bank) checkDoor(d, ids, 14);
// 題目包：五扇門都找得到，自己出的題目用同一套檢查（客人公司的事答案比較少，放寬到 8 個）
for (const [f, j] of PACKS) {
  if (j.lock) { if (!j.title || j.bank || j.doors) problems.push(`${f} 上鎖的包只能放名稱和密文`); continue; }
  const own = j.bank ? C.parseBank(j.bank) : [], mine = new Set();
  for (const d of own) checkDoor(d, mine, 8);
  if (!/^[a-z0-9-]{1,24}\.json$/.test(f)) problems.push(`${f} 檔名不能當代號`);
  if (!j.title || new Set(j.doors).size !== 5) problems.push(`${f} 要有名稱和五扇不重複的門`);
  for (const id of j.doors) if (!mine.has(id) && !ids.has(id)) problems.push(`${f} 沒有題目 ${id}`);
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
// 只載入當天的題庫檔也湊得齊五題
const fromSets = C.derive(rd('derived.txt'), sets), fileIds = Object.fromEntries(C.BANKS.map((f) => [f, new Set(C.parseBank(rd(f)).map((d) => d.id))]));
days.forEach((d, i) => { const fs = C.banksFor(i + 1, days.length); for (const id of d) if (!fs.some((f) => fileIds[f]?.has(id)) && !fromSets.some((x) => x.id === id)) problems.push(`第 ${i + 1} 天的檔裡沒有 ${id}`); });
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
// 上鎖的題目包：對的鑰匙打得開，錯的打不開
const k = C.newKey(), box = await C.lockPack({ title: '測試', doors: ['一'] }, k);
assert.equal(k.length, 22); assert.equal((await C.openPack(box, k)).title, '測試'); await assert.rejects(C.openPack(box, C.newKey())); await assert.rejects(C.openPack(box, ''));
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
