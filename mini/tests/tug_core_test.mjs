// 拔河規則測試：node mini/tests/tug_core_test.mjs
import assert from 'node:assert/strict';
import { roundIndex, roundKey, roundLeft, ropePos, comeback, tally, weatherNow, ROUNDS_PER_WEEK, Rhythm, beatPos, beatTime, STAMINA, ROUND_CAP, BEAT, SPRINT_AT } from '../tug/tug_core.js';
const tw = (s) => Date.parse(s + '+08:00');
assert.equal(roundIndex(tw('2026-12-21T00:00:00')), 0, '週一 00:00 是第 0 回合');
assert.equal(roundIndex(tw('2026-12-21T00:09:59')), 0);
assert.equal(roundIndex(tw('2026-12-21T00:10:00')), 1);
assert.equal(roundIndex(tw('2026-12-27T23:59:59')), ROUNDS_PER_WEEK - 1, '週日最後一回合 1007');
assert.equal(roundKey(7), '0007');
assert.ok(Math.abs(roundLeft(tw('2026-12-21T00:09:30')) - 30) < 0.01);
assert.equal(ropePos({ a: 0, b: 0 }, {}), 0, '沒人拉在中間');
assert.ok(ropePos({ a: 100, b: 0 }, {}) < -0.9, 'a 拉多繩子往 a');
assert.ok(ropePos({ a: 0, b: 100 }, {}) > 0.9);
assert.ok(Math.abs(ropePos({ a: 1000, b: 1000 }, {})) < 1e-9);
assert.equal(comeback('a', -1), 1, '領先不加成');
assert.equal(comeback('a', 1), 1.8, '大落後 1.8 倍');
assert.equal(comeback('b', -0.5), 1.4);
assert.deepEqual(tally({ '0000': { a: 5, b: 3 }, '0001': { a: 1, b: 9 }, '0002': { a: 4, b: 4 }, '0003': { a: 99 } }, 3), { a: 1, b: 1 }, '平手與本回合不算');
// 節拍：衝刺前後接得起來
assert.equal(beatTime(Math.round(beatPos(100).k)), 100, '第 100 秒剛好在拍上');
assert.ok(Math.abs(beatTime(beatPos(SPRINT_AT + 1.2).k) - (SPRINT_AT + 1.2)) < 1e-9, '衝刺時拍點換算正確');
assert.equal(beatPos(SPRINT_AT + 1).period, 0.6);

// 模擬四種玩家各用完一回合力氣（或玩滿 9 分鐘），比較能出多少力
function play(next, env = 1) { // next(上一下時間) → 下一下時間
  const r = new Rhythm(); let sec = 5, power = 0; const kinds = {};
  while (sec < SPRINT_AT - 1 && r.stamina > 0) { sec = next(sec); const x = r.tap(sec, env); power += x.power; kinds[x.kind] = (kinds[x.kind] || 0) + 1; }
  return { power, kinds };
}
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pro = play((t) => beatTime(Math.round(t / BEAT) + 1) + (rnd() - 0.5) * 0.08); // 抓拍點、誤差 ±40ms
const late = play((t) => beatTime(Math.round(t / BEAT) + 1) + 0.07 + (rnd() - 0.5) * 0.06); // 手機慣性晚按 70ms
const spam = play((t) => t + 1 / 12);                 // 狂點一秒 12 下
const slow = play((t) => t + 0.3 + rnd() * 0.7);      // 不看節拍亂按
const bot = play((t) => beatTime(Math.round(t / BEAT) + 1), 9); // 完美外掛（環境加成也灌爆）
console.log('一回合出力：抓拍', pro.power.toFixed(0), '晚按', late.power.toFixed(0), '狂點', spam.power.toFixed(0), '亂按', slow.power.toFixed(0), '外掛', bot.power.toFixed(0));
assert.ok(pro.power > 3.5 * slow.power, '抓拍的人比亂按的強 3.5 倍以上');
assert.ok(spam.power < slow.power, '狂點比亂按還差');
assert.ok(late.power > 0.8 * pro.power, '手機延遲會自動校正，晚按 70ms 的人不吃虧');
assert.ok(bot.power <= ROUND_CAP, '就算完美外掛，一回合也不會超過規則上限');
assert.equal(new Rhythm().stamina, STAMINA);
let ev = 0; for (let m2 = 0; m2 < 60; m2++) if (weatherNow(tw(`2026-12-21T05:${String(m2).padStart(2, '0')}:00`))) ev++;
assert.ok(ev === 0 || ev === 10, '突發天氣只在 20～29 分');
import { lastWeekResult } from '../tug/tug_core.js';
assert.equal(lastWeekResult({}), null, '沒資料不顯示');
assert.deepEqual(lastWeekResult({ '0000': { a: 5, b: 1 }, '1007': { a: 3, b: 1 }, '0002': { b: 9 } }), { a: 2, b: 1, winner: 'a' }, '最後一回合也算');

// 時鐘校正：粗校正只救差很多的手機；細校正不讓節拍跟著網路延遲抖
import { clock, clockSample, clockCoarse, clockSettle, clockRestore, serverNow } from '../tug/tug_core.js';
const resetClock = () => { clock.off = 0; clock.est = 0; clock.samples.length = 0; };
resetClock();
clockCoarse(800); assert.equal(clock.off, 0, '手機只差 0.8 秒：Date 標頭只準到秒，不拿來校');
clockCoarse(NaN); assert.equal(clock.off, 0, '讀不到標頭不動');
clockCoarse(-40000); assert.equal(clock.off, -40000, '手機快 40 秒：粗校正馬上用');
assert.ok(Math.abs(serverNow() - (Date.now() - 40000)) < 50);
clockSample(-40120);
assert.equal(clock.est, -40120, '第一筆寫入回來：估計值換成比較準的');
assert.equal(clock.off, -40000, '差不到 0.25 秒：節拍先不動，等空檔再對齊');
for (const x of [-40180, -40090, -40300, -40150]) clockSample(x); // 回程延遲每次不一樣
assert.equal(clock.est, -40090, '延遲只會讓樣本偏小，取最大的');
assert.equal(clock.off, -40000, '網路抖動不會讓節拍跟著抖');
clockSettle(); assert.equal(clock.off, -40090, '玩家沒在按的空檔才對齊');
clockCoarse(5000); assert.equal(clock.off, -40090, '已經有細校正就不再用粗的');
clockSample(-50100); // 玩到一半手機時間被改了 10 秒
assert.equal(clock.off, -50100, '差很多：馬上跟上，舊樣本作廢');
assert.equal(clock.samples.length, 1);
for (let i = 0; i < 30; i++) clockSample(-50200 - i);
assert.equal(clock.samples.length, 20, '只留最近 20 筆');
clockSample(Infinity); assert.equal(clock.samples.length, 20, '怪值不收');
resetClock();
// 重新整理後沿用上次的結果；手機時間後來被調正了，粗校正要能把舊的結果蓋掉
clockRestore(-86400000); assert.equal(clock.off, -86400000, '沿用上次對時的結果');
clockCoarse(-86400300); assert.equal(clock.off, -86400000, '跟現在用的差不到 1.5 秒：不動');
clockCoarse(120); assert.equal(clock.off, 120, '手機時間調正了：粗校正蓋掉舊結果');
clockRestore(NaN); assert.equal(clock.off, 120);
// 小誤差：設了門檻就不為一點點差距移動節拍
resetClock(); clockSample(-30);
clockSettle(40); assert.equal(clock.off, 0, '差 30 毫秒：不動');
clockSample(-10); clockSample(-90); // 估計值是最大的那筆 -10
clockSettle(40); assert.equal(clock.off, 0);
resetClock(); clockSample(-120); clockSettle(40); assert.equal(clock.off, -120, '差 120 毫秒：空檔時對齊');
clockRestore(999); assert.equal(clock.off, -120, '已經有細校正就不沿用舊的');
resetClock();
// 時鐘往回校正的那一下不會被當成狂點
{ const r = new Rhythm(); r.tap(100); const x = r.tap(99.6); assert.notEqual(x.kind, 'rush', '時間往回跳不算狂點'); assert.equal(r.tap(99.7).kind, 'rush', '之後照常判狂點'); }

// 每一個寫了題目的週都要有分享頁（不分邊、a、b 各一頁＋一張 1200×630 的預覽圖），而且頁面上寫的是現在的題目。
// 加了新的週、或改了題目任何一個字卻沒重跑 make_tug_pages.cjs，會在這裡擋下來（不然那一週分享出去的預覽會是錯的或 404）。
import fs from 'node:fs';
import gen from './make_tug_pages.cjs';
import { weekKey } from '../rally.js';
const root = new URL('../tug/', import.meta.url);
const topics = JSON.parse(fs.readFileSync(new URL('topics.json', root), 'utf8'));
const weeks = Object.keys(topics).filter((k) => gen.WEEK_RE.test(k)).sort();
assert.ok(weeks.length > 0, 'topics.json 至少要有一週寫了題目');
const escHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function jpegSize(buf) { // 讀 JPEG 的寬高
  for (let i = 2; i + 9 < buf.length;) {
    if (buf[i] !== 0xff) return null;
    const m = buf[i + 1];
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [buf.readUInt16BE(i + 7), buf.readUInt16BE(i + 5)];
    i += 2 + buf.readUInt16BE(i + 2);
  }
  return null;
}
for (const k of weeks) {
  assert.equal(weekKey(new Date(gen.monday(k).getTime() + 8 * 3600e3)), k, `${k}：算出來的星期一要落在那一週`);
  assert.notEqual(weekKey(new Date(gen.monday(k).getTime() + 8 * 3600e3 - 1)), k, `${k}：前一毫秒還是上一週`);
  const T = topics[k];
  for (const side of ['', 'a', 'b']) {
    const dir = new URL(`w/${k}/${side ? side + '/' : ''}`, root), tag = `mini/tug/w/${k}/${side}`;
    const hint = '（跑 node mini/tests/make_tug_pages.cjs 重新產生）';
    assert.ok(fs.existsSync(new URL('index.html', dir)), `${tag} 沒有分享頁${hint}`);
    const html = fs.readFileSync(new URL('index.html', dir), 'utf8');
    assert.ok(html.includes(`<meta name="sasa-topic" content="${gen.topicHash(T)}">`), `${tag} 的分享頁是舊題目做的${hint}`);
    assert.ok(html.includes(`<meta property="og:title" content="${escHtml(gen.pageMeta(T, side).title)}">`), `${tag} 的標題不對${hint}`);
    assert.ok(html.includes(`<meta property="og:image" content="https://sasa-games.web.app/mini/tug/w/${k}/${side ? side + '/' : ''}og.jpg">`), `${tag} 的預覽圖網址不對${hint}`);
    assert.ok(html.includes(`location.replace('${side ? '../../../' : '../../'}?in=${side || 'w'}')`), `${tag} 沒有把人帶去拔河${hint}`);
    assert.ok(fs.existsSync(new URL('og.jpg', dir)), `${tag} 沒有預覽圖${hint}`);
    assert.deepEqual(jpegSize(fs.readFileSync(new URL('og.jpg', dir))), [1200, 630], `${tag} 的預覽圖要是 1200×630`);
  }
}
const png = fs.readFileSync(new URL('og.png', root));
assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630], '拔河首頁的預覽圖要是 1200×630');
console.log(`分享頁：${weeks.length} 週都齊（${weeks[0]}～${weeks[weeks.length - 1]}）`);
console.log('拔河規則測試全部通過');
