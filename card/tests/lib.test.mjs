// node card/tests/lib.test.mjs
import assert from 'node:assert/strict';
import { encode, decode, clean, validCode, makeCode, checksum, isPaidOk, openTime, MAX } from '../lib.js';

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

// 膠囊時間是當地時間
assert.equal(openTime('2027-01-01T00:00'), new Date(2027, 0, 1, 0, 0).getTime());
assert.equal(openTime(''), 0);

// 網址長度：寫滿 500 字中文也在 LINE 可接受範圍
assert.ok(encode({ t: 'letter', m: '你'.repeat(500), ti: '標'.repeat(20) }).length < 2300);
console.log('card lib: 全部通過');
