// node bday/tests/lib.test.mjs
import assert from 'node:assert/strict';
import { clean, encode, decode, isGumroadKey, station, forecast, dateText, COUNTIES } from '../lib.js';
const d = { n: '小葵小葵小葵小葵超過', c: 'TNN', m: 'x'.repeat(300), f: '阿哲', md: '12-24', k: 'a1b2c3d4-11111111-22222222-33333333', evil: '<script>' };
const c = clean(d);
assert.equal(c.n.length, 8); assert.equal(c.m.length, 200); assert.equal(c.evil, undefined); assert.equal(c.k, 'A1B2C3D4-11111111-22222222-33333333');
assert.deepEqual(decode(encode(d)), c);
assert.equal(decode('壞掉'), null);
assert.equal(clean({ c: 'XXX' }).c, 'TPE'); assert.equal(clean({}).n, '壽星');
assert.equal(clean({ md: '13-40' }).md, undefined);
assert.ok(isGumroadKey(c.k)); assert.ok(!isGumroadKey('CARD-AAAA-BB'));
assert.equal(station(c), '臺南・小葵小葵小葵小葵生日氣象站');
assert.deepEqual(forecast(c), forecast(clean(d)));
assert.equal(dateText(c), '12 月 24 日');
assert.equal(new Set(COUNTIES.map((x) => x[0])).size, COUNTIES.length);
console.log('lib ok');

// 2026-12-22：hash 大於 2^31 時 >> 變負數，體感溫度和風會變 undefined（改用 >>>）
for (const n of ['小葵', 'Amy', '阿哲', '壽星', 'x', '生日快樂', 'ABCDEFGH', '測試一下下']) for (const [c] of COUNTIES) {
  for (const sc of ['warm', 'fun', 'elder']) { const f = forecast({ n, c, s: sc }); assert.ok(f.sky && f.feel && f.wind, `${n}/${c}/${sc} 預報欄位齊全`); }
}
console.log('forecast 欄位齊全 ok');

// 2026-12-22：三篇劇本都開放；不認得的劇本退回溫馨篇
assert.equal(clean({ s: 'fun' }).s, 'fun'); assert.equal(clean({ s: 'elder' }).s, 'elder'); assert.equal(clean({ s: '<x>' }).s, 'warm');
assert.equal(decode(encode({ n: 'a', s: 'elder' })).s, 'elder');
console.log('劇本 ok');
