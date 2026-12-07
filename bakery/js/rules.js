// 沙沙麵包坊：食材、配方、站台的規則資料（純資料，不碰畫面）
// 只借「分工、限時訂單、搬運、火候」這類玩法機制；名稱、角色、關卡全部原創。

// 食材／成品。throw＝可以丟給隊友；raw＝可以進烤箱；plate＝可以放上盤子
export const ITEMS = {
  flour: { name: '麵粉', throw: true },
  dough: { name: '麵團', throw: true, raw: 'roll' },
  bean: { name: '紅豆餡', throw: true },
  crust: { name: '菠蘿皮', throw: true },
  berry: { name: '草莓', throw: true, plate: true },
  cream: { name: '奶油', throw: true, plate: true },
  dough_bean: { name: '紅豆麵團', throw: true, raw: 'bean_bun' },
  dough_crust: { name: '菠蘿麵團', throw: true, raw: 'pineapple_bun' },
  roll: { name: '小餐包', plate: true },
  bean_bun: { name: '紅豆麵包', plate: true },
  pineapple_bun: { name: '菠蘿麵包', plate: true },
  burnt: { name: '焦掉的麵包' },
  plate: { name: '盤子' },
  bucket: { name: '沙桶' },
};

// 兩樣疊在一起會變成新東西（順序不拘）
export const COMBINE = [
  ['dough', 'bean', 'dough_bean'],
  ['dough', 'crust', 'dough_crust'],
];
export function combine(a, b) {
  for (const [x, y, r] of COMBINE) if ((a === x && b === y) || (a === y && b === x)) return r;
  return null;
}

// 配方：盤子上要剛好是這些東西（順序不拘）
export const RECIPES = {
  roll: { name: '小餐包', parts: ['roll'], base: 20, patience: 75 },
  bean_bun: { name: '紅豆麵包', parts: ['bean_bun'], base: 28, patience: 80 },
  pineapple_bun: { name: '菠蘿麵包', parts: ['pineapple_bun'], base: 28, patience: 80 },
  berry_roll: { name: '草莓奶油餐包', parts: ['roll', 'berry', 'cream'], base: 40, patience: 95 },
  pineapple_butter: { name: '菠蘿油', parts: ['pineapple_bun', 'cream'], base: 36, patience: 90 },
};

// 盤子上的東西是不是某個配方的「一部分」（還沒做完也算），才能放上去
export function plateCanHold(contents, add, recipes) {
  const next = [...contents, add].sort();
  return recipes.some((r) => {
    const need = [...RECIPES[r].parts];
    for (const x of next) { const i = need.indexOf(x); if (i < 0) return false; need.splice(i, 1); }
    return true;
  });
}
export function plateMatches(contents, recipe) {
  const a = [...contents].sort(), b = [...RECIPES[recipe].parts].sort();
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

// 地圖字元
export const TILE = {
  '.': 'floor', '=': 'parade', ' ': 'void', '|': 'wall', '#': 'counter', 'b': 'counter',
  F: 'crate', R: 'crate', C: 'crate', S: 'crate', Y: 'crate',
  K: 'knead', O: 'oven', P: 'plates', W: 'sink', D: 'serve', T: 'trash', U: 'return',
  '>': 'belt', '<': 'belt', '^': 'belt', 'v': 'belt',
};
// 輸送帶方向（地圖字元 → 每一步往哪格）
export const BELT_DIR = { '>': [1, 0], '<': [-1, 0], '^': [0, -1], 'v': [0, 1] };
export const CRATE_ITEM = { F: 'flour', R: 'bean', C: 'crust', S: 'berry', Y: 'cream' };
// 可以放東西在上面的檯面
export const HOLDS_ITEM = new Set(['counter', 'knead', 'belt']);
// 會著火的（火會沿著它們蔓延）
export const FLAMMABLE = new Set(['counter', 'knead', 'oven', 'crate', 'plates', 'trash', 'belt']);
