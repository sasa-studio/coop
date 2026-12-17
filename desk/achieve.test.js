// 執行：node desk/achieve.test.js
const assert = require('assert');
const { LIST, newlyUnlocked } = require('./achieve');
const zero = { focusSessions: 0, breaks: 0, friends: 0, weatherChanged: false, todayCount: 0, focusMinTotal: 0, days: 0, earned: 0 };
assert.strictEqual(LIST.length, 12, '共 12 項');
assert.strictEqual(new Set(LIST.map((x) => x.id)).size, 12, 'id 不重複');
assert.deepStrictEqual(newlyUnlocked(zero, []), [], '什麼都沒做不解鎖');
const first = { ...zero, focusSessions: 1, todayCount: 1, focusMinTotal: 25, days: 1, earned: 1 };
assert.deepStrictEqual(newlyUnlocked(first, []).map((x) => x.id), ['FIRST_FOCUS'], '第一輪專注');
assert.deepStrictEqual(newlyUnlocked(first, ['FIRST_FOCUS']), [], '已解鎖不重複');
const all = { focusSessions: 100, breaks: 50, friends: 9, weatherChanged: true, todayCount: 4, focusMinTotal: 2500, days: 25, earned: 100 };
assert.strictEqual(newlyUnlocked(all, []).length, 12, '全部達成 12 項');
assert.ok(!newlyUnlocked({ ...zero, earned: 49 }, []).some((x) => x.id === 'SAND_50'), '49 顆不算');
console.log('achieve.test.js 全部通過');
