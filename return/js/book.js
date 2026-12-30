// 收藏本：成就條件、魔杖解鎖都從存檔的數字算，不另外記「做到沒」，只記「通知過沒」（sv.ach）。
export const bits = (n) => (n & 1) + ((n >> 1) & 1) + ((n >> 2) & 1);
export function tally(sv, order) {
  const st = sv.stars || {}, beat = (lv) => !!(st[lv] || sv.bests?.[lv] || (lv === 'whale' && sv.best)), tr = Object.values(sv.trials || {});
  return { ...Object.fromEntries(order.map((lv) => [lv, beat(lv) ? 1 : 0])), kings: order.filter(beat).length, stars: order.reduce((a, lv) => a + Math.max(bits(st[lv] || 0), beat(lv) ? 1 : 0), 0), full: order.filter((lv) => (st[lv] || 0) === 7).length, clean: order.filter((lv) => (st[lv] || 0) & 2).length, few: order.filter((lv) => (st[lv] || 0) & 4).length, hard: order.filter((lv) => st[`${lv}!`] || sv.bests?.[`${lv}!`]).length, rush: sv.rush?.n || 0, trials: tr.length, gold: tr.filter((q) => q.m === 2).length, days: Math.max(sv.dayBest || 0, sv.daily?.n || 0), back: sv.back || 0, most: sv.most || 0, runs: sv.runs || 0 };
}
export const points = (t) => t.stars + t.gold;
// need 例：{ kings: 3 }、{ stars: 36 }，每一項都要到
export const done = (a, t) => Object.entries(a.need).every(([k, v]) => t[k] >= v);
export const prog = (a, t) => { const [k, v] = Object.entries(a.need)[0]; return [Math.min(v, t[k]), v]; };
// 筆尖掉落的小圖案（32×32），收藏本和畫面共用
export const DROP = { star: 'M16 4l3.6 7.6 8.2 1-6 5.7 1.5 8.2L16 22.4 8.7 26.5l1.5-8.2-6-5.7 8.2-1z', drop: 'M16 3c5 7 8 11 8 16a8 8 0 0 1-16 0c0-5 3-9 8-16z', snow: 'M16 3v26M5 9.5l22 13M27 9.5l-22 13', note: 'M12 24V6l13-3v18M12 24a4 3.5 0 1 1-8 0 4 3.5 0 0 1 8 0zM25 21a4 3.5 0 1 1-8 0 4 3.5 0 0 1 8 0z', petal: 'M16 28C6 21 6 9 16 3c10 6 10 18 0 25z', spark: 'M16 2l3 11 11 3-11 3-3 11-3-11-11-3 11-3z', bubble: 'M16 4a12 12 0 1 1 0 24 12 12 0 0 1 0-24zM11 11a6 6 0 0 1 4-2.5', bolt: 'M18 2L6 18h8l-3 12 14-17h-9z' };
