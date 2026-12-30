// 共用角色存檔：node --test profile/tests/profile_test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openProfile, merge, clean, blank, coinsOf, traitsOf, KEY, V } from '../profile.js';
const read = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
const C = JSON.parse(read('../catalog.json')), SAMPLE = read('sample_v1.json');
const SHOP = { ...C, items: { ...C.items, 'hat.shop': { slot: 'hat', name: '測試帽', price: 60 }, 'cape.shop': { slot: 'cape', name: '測試披風', price: 60 } } };
const mem = (init = {}) => ({ d: { ...init }, read(k) { return this.d[k] ?? null; }, write(k, t) { this.d[k] = t; } });
const open = (store, o = {}) => openProfile(o.C || C, { store, now: () => 1798600000000, ...o });
const boss = { lord_kslime: 1 };

test('規則表：每個事蹟的素質存在、數字合理，裝扮編號跟部位對得上', () => {
  for (const [g, G] of Object.entries(C.games)) for (const [id, f] of Object.entries(G.feats)) {
    if (id === '_說明') continue;
    assert.ok(f.max >= 1 && f.coin >= 0 && f.name, `${g}.${id}`);
    if (f.trait) { assert.ok(f.trait in C.traits.list, id); assert.ok(f.max >= (f.per || 1), `${id} 永遠拿不到點數`); }
  }
  for (const [id, it] of Object.entries(C.items)) if (id !== '_說明') assert.equal(id.split('.')[0], it.slot);
});
test('全部做滿：一款遊戲每種素質最多 4 點，倍率不超過 1.10', () => {
  const s = blank(); for (let i = 0; i < 5; i++) s.feats['g' + i] = { a: 1e6 };
  const X = { ...C, games: Object.fromEntries(Object.keys(s.feats).map((g) => [g, { feats: { a: { coin: 0, max: 99, trait: 'brave' } } }])) };
  assert.equal(traitsOf(s, X).brave, 10);
  assert.equal(traitsOf({ ...s, feats: { g0: { a: 1e6 } } }, X).brave, 4);
  const p = open(mem()); p.report('magic', Object.fromEntries(Object.keys(C.games.magic.feats).map((k) => [k, 1e6])));
  for (const [k, v] of Object.entries(p.traits)) { assert.equal(v, 4, k); assert.equal(p.boost(k), 1.04); }
});
test('固定範例的沙幣與素質不能變（變了代表舊玩家的錢被改到）', () => {
  const s = clean(JSON.parse(SAMPLE));
  assert.equal(coinsOf(s, C), 50 + 50 + 45 + 60 + 31);
  assert.deepEqual(traitsOf(s, C), { brave: 2, vigor: 1, nimble: 1, luck: 1 });
});
test('重複回報、少報都不會多給或扣錢', () => {
  const p = open(mem()); p.report('magic', { elite: 5 }); p.report('magic', { elite: 5 }); p.report('magic', { elite: 2 });
  assert.equal(p.coins, 5);
});
test('舊遊戲存檔時，看不懂的欄位和別款遊戲的事蹟都留著', () => {
  const m = mem({ [KEY]: SAMPLE }), p = open(m); p.report('magic', { level: 10 }); p.setName('小晴');
  const d = JSON.parse(m.d[KEY]); assert.deepEqual(d.futureField, { keep: true }); assert.equal(d.feats.future_game.something, 3); assert.equal(d.hero.look.hair.style, 'bob');
});
test('兩個分頁（或兩款遊戲）同時開著，不會互相蓋掉', () => {
  const m = mem(), a = open(m), b = open(m);
  a.report('magic', boss); b.report('other', { x: 1 }); b.gain('hat.leaf'); a.gain('cape.red');
  const d = JSON.parse(m.d[KEY]); assert.equal(d.feats.magic.lord_kslime, 1); assert.equal(d.feats.other.x, 1); assert.deepEqual(Object.keys(d.items).sort(), ['cape.red', 'hat.leaf']);
});
test('合併：先後順序不影響結果，併兩次跟併一次一樣', () => {
  const a = JSON.parse(SAMPLE), b = { ...blank(), hero: { name: '乙', friend: 'sasa', wear: {}, at: 1798700000000 }, feats: { magic: { elite: 90 } }, items: { 'hat.rain': 1 } };
  const ab = merge(a, b); assert.deepEqual(ab, merge(b, a)); assert.deepEqual(merge(ab, b), ab);
  assert.equal(ab.hero.name, '乙'); assert.equal(ab.feats.magic.elite, 90); assert.equal(ab.feats.magic.level, 9);
});
test('買裝扮：錢不夠不給買、不能重複買、撿來的不能買；兩台各買一件也不會變負的', () => {
  const m = mem(), p = open(m, { C: SHOP }); assert.equal(p.buy('hat.shop'), false);
  p.report('magic', { lord_kslime: 1, level: 3 }); assert.equal(p.coins, 65);
  assert.equal(p.buy('hat.leaf'), false); const other = open(mem({ [KEY]: m.d[KEY] }), { C: SHOP });
  assert.equal(p.buy('hat.shop'), true); assert.equal(p.coins, 5); assert.equal(p.buy('hat.shop'), false);
  other.buy('cape.shop'); p.absorb(JSON.stringify(other.data)); assert.equal(p.coins, 0); assert.ok(p.has('hat.shop') && p.has('cape.shop'));
});
test('穿戴：沒有的、部位不對的穿不上；脫得下來', () => {
  const p = open(mem()); assert.equal(p.putOn('hat', 'hat.leaf'), false); p.gain('hat.leaf'); assert.equal(p.putOn('cape', 'hat.leaf'), false);
  assert.equal(p.putOn('hat', 'hat.leaf'), true); assert.deepEqual(p.wear, { hat: 'hat.leaf' }); p.putOn('hat', null); assert.deepEqual(p.wear, {});
});
test('壞掉的存檔：主檔壞了用備份，兩份都壞就重新開始，亂填的數字不算', () => {
  const m = mem({ [KEY]: '{壞', [KEY + '-bak']: SAMPLE }); assert.equal(open(m).name, '小雨');
  open(m).setName('新'); assert.equal(open(m).name, '新'); assert.equal(JSON.parse(m.d[KEY + '-bak']).hero.name, '小雨');
  for (const t of ['', 'null', '[]', '5', '{"feats":3}']) assert.equal(open(mem({ [KEY]: t })).coins, 0);
  const p = open(mem({ [KEY]: '{"v":1,"feats":{"magic":{"elite":-5,"level":"9","sigils":1e99,"__proto__":3,"constructor":2}},"items":[1],"hero":5}' }));
  assert.equal(p.coins, 160); assert.equal(p.friend, 'sasa');
});
test('比較新的格式：讀得到，但絕不覆蓋', () => {
  const raw = SAMPLE.replace('"v": 1', `"v": ${V + 1}`), m = mem({ [KEY]: raw }), p = open(m);
  assert.equal(p.readOnly, true); assert.equal(p.name, '小雨'); assert.equal(p.setName('x'), false); assert.equal(p.report('magic', boss), false); assert.equal(m.d[KEY], raw);
  assert.equal(open(mem()).absorb(raw), false);
});
test('不能存檔的環境（無痕、空間滿了）照樣能玩', () => {
  const p = open({ read() { throw new Error('x'); }, write() { throw new Error('x'); } });
  assert.equal(p.report('magic', boss), false); assert.equal(p.coins, 50);
});
test('入口：沒買鎖著、買了打開、網頁版不鎖、還沒做的顯示敬請期待；存檔裡沒有購買紀錄', () => {
  const m = mem(); let bought = false; const p = open(m, { owns: () => bought });
  assert.equal(p.entry('magic'), 'locked'); bought = true; assert.equal(p.entry('magic'), 'open'); assert.equal(open(m).entry('magic'), 'open'); assert.equal(p.entry('nope'), 'soon'); assert.equal(p.entry('constructor'), 'soon');
  p.report('magic', boss); assert.deepEqual(Object.keys(JSON.parse(m.d[KEY])).sort(), ['feats', 'hero', 'items', 'spent', 'v']);
});
test('名字：去空白、最多 12 個字，表情符號不會被切壞', () => {
  const p = open(mem()); p.setName('  ' + '🐹'.repeat(20)); assert.equal(p.name, '🐹'.repeat(12));
});
test('跟魔法陣的資料對得上：大王、裝扮的編號都存在', () => {
  const D = JSON.parse(read('../../magic/data/game.json')), F = C.games.magic.feats;
  for (const k of Object.keys(F)) if (/^(lord|world)_/.test(k)) assert.ok(D.lords[k.replace(/^\w+?_/, '')], k);
  for (const slot of ['hat', 'cape', 'wand']) for (const it of D.gear[slot]) assert.ok(C.items[`${slot}.${it.id}`], `${slot}.${it.id} 要加進 catalog.json`);
});
