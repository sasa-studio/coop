// node card/tests/lib.test.mjs
import assert from 'node:assert/strict';
import { encode, decode, clean, validCode, checksum, isPaidOk, stamp, stampOk, openTime, MAX } from '../lib.js';
import * as lib from '../lib.js';
import { makeCode } from './code.mjs';

// 來回編碼：中文、換行、emoji 都不能壞
const d = { t: 'candle', o: 'bday', to: '小美', ti: '生日快樂', m: '第一行\n第二行 🎂 「引號」 <b>不是標籤</b>', f: '阿哲', n: 5 };
const back = decode(encode(d));
assert.equal(back.m, d.m); assert.equal(back.to, '小美'); assert.equal(back.n, 5); assert.equal(back.t, 'candle');

// 不認得的欄位丟掉、太長截斷、亂碼回 null
const c = clean({ t: 'hack', o: 'x', m: 'a'.repeat(9999), evil: 1, n: 99 });
assert.equal(c.t, 'letter'); assert.equal(c.o, 'any'); assert.equal(c.m.length, MAX.m); assert.equal('evil' in c, false); assert.equal('n' in c, false);
assert.equal(clean({ t: 'candle', n: 99 }).n, 9);
assert.equal(decode('%%%'), null);
assert.equal(decode(''), null);
assert.equal(clean({ t: 'capsule', at: '2027-01-01T00:00' }).at, '2027-01-01T00:00');
assert.equal(clean({ t: 'capsule', at: 'javascript:1' }).at, '');

// 賀卡碼
for (let i = 0; i < 200; i++) assert.ok(validCode(makeCode()));
assert.ok(validCode(makeCode().toLowerCase()));
assert.equal(validCode('CARD-AAAA-AA'), checksum('AAAA') === 'AA');
assert.equal(validCode('GIFT-K7QP-83'), false); // 交換禮物池的碼不能用
let wrong = 0; for (let i = 0; i < 500; i++) { const k = makeCode(); const bad = k.slice(0, -1) + (k.endsWith('A') ? 'B' : 'A'); if (validCode(bad)) wrong++; }
assert.equal(wrong, 0);

// 付費版型沒碼＝預覽；免費版型不用碼
assert.equal(isPaidOk(clean({ t: 'letter' })), true);
assert.equal(isPaidOk(clean({ t: 'stars' })), false);
assert.equal(isPaidOk(clean({ t: 'stars', k: makeCode() })), true);

// 2026-12-22：通行碼不放進連結，改放綁定內容的互動版標記 p
assert.equal('makeCode' in lib, false, '產碼程式不放在網站載得到的 lib.js');
const KEY = 'A1B2C3D4-11111111-22222222-33333333';
const paid = { t: 'stars', o: 'love', to: '小安', m: '第一行\n第二行 🎂', f: '阿哲' };
const p = stamp(paid);
assert.match(p, /^[A-Z2-9]{10}$/); assert.equal(stamp({ ...paid }), p, '同樣內容標記一樣');
assert.equal(stamp({ ...paid, k: KEY, p: 'AAAAAAAAAA' }), p, '標記不受 k、p 欄位影響');
const link = encode({ ...paid, k: '', p });
const got = decode(link);
assert.equal(got.p, p); assert.equal('k' in got, false, '新連結沒有通行碼');
assert.ok(stampOk(got) && isPaidOk(got), '帶標記＝正式版');
assert.equal(isPaidOk(clean({ ...paid, m: '被改過的內容', p })), false, '內容被改，標記失效');
assert.equal(isPaidOk(clean({ ...paid, t: 'candle', p })), false, '換版型，標記失效');
assert.equal(isPaidOk(clean({ ...paid, p: 'AAAAAAAAAA' })), false, '亂填標記沒用');
assert.equal(isPaidOk(clean({ ...paid, p: p.toLowerCase() })), false, '格式不對的標記直接丟掉');
assert.equal(isPaidOk(clean({ t: 'letter', sx: 'A'.repeat(80), sh: '提示' })), false, '免費版型加祕密內容也要標記');
assert.equal(isPaidOk(clean({ t: 'letter', sx: 'A'.repeat(80), sh: '提示', p: stamp({ t: 'letter', sx: 'A'.repeat(80), sh: '提示' }) })), true);
// 舊連結（碼放在 k）照樣認
assert.equal(isPaidOk(clean({ ...paid, k: makeCode() })), true); assert.equal(isPaidOk(clean({ ...paid, k: KEY })), true);
// 各種內容來回編碼後標記都還對得上（含截斷、emoji 被切一半、每種版型的專屬欄位）
const rich = [
  { t: 'candle', n: 7, m: '🎂'.repeat(400), to: '👨‍👩‍👧‍👦'.repeat(5), ti: '標'.repeat(40), f: 'x'.repeat(99) },
  { t: 'capsule', at: '2027-01-01T00:00', m: 'a\r\nb\rc' }, { t: 'capsule', at: '亂寫' },
  { t: 'delivery', ch: '我：嗨\n你：嗨', qq: '問題？', qa: ['一', '二', '三'], fx: 'snow', st: 'f_hulu' }, { t: 'delivery', qq: '只有題目' },
  { t: 'story', m: '一\n\n二\n\n三', fx: 'none', st: 'none', sx: 'B'.repeat(200), sh: '提示'.repeat(30) }, { t: 'bouquet', o: 'valentine', evil: '<script>' },
];
for (const d of rich) { const back2 = decode(encode({ ...d, p: stamp(d) })); assert.ok(stampOk(back2), `標記來回一致：${d.t}`); assert.ok(isPaidOk(back2)); }
// 兩張不同的卡標記不同（不是固定值）
assert.notEqual(stamp({ t: 'stars', m: '甲' }), stamp({ t: 'stars', m: '乙' }));

// 膠囊時間是當地時間
assert.equal(openTime('2027-01-01T00:00'), new Date(2027, 0, 1, 0, 0).getTime());
assert.equal(openTime(''), 0);

// 網址長度：寫滿 500 字中文也在 LINE 可接受範圍
assert.ok(encode({ t: 'letter', m: '你'.repeat(500), ti: '標'.repeat(20) }).length < 2300);
console.log('card lib: 全部通過');
