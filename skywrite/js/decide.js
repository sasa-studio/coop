// 辨識結果要怎麼處理：直接放、讓玩家二選一、請他再寫一次。
export const LIMIT = { sure: 0.62, maybe: 0.85, gap: 0.05 };
export function decide(list, lim = LIMIT) {
  const [a, b] = list;
  if (!a || a.d > lim.maybe) return { type: 'none' };
  if (b && b.d - a.d < lim.gap && b.d <= lim.maybe) return { type: 'ask', options: [a.ch, b.ch] };
  if (a.d > lim.sure) return b && b.d <= lim.maybe ? { type: 'ask', options: [a.ch, b.ch] } : { type: 'ask', options: [a.ch] };
  return { type: 'cast', ch: a.ch, d: a.d, grade: gradeOf(a.d) };
}
// 工整程度：0 潦草、1 工整、2 漂亮（只加威力，不扣）
export const gradeOf = (d) => (d < 0.3 ? 2 : d < 0.43 ? 1 : 0);

// 停筆多久算寫完（毫秒）。認得很清楚就快，還看不出來就多等，讓寫得慢的人把字寫完。
// 「雨」是「雷」的上半部，所以寫到雨要多等一下，才不會搶先放。
export function waitFor(list, strokeCount, lim = LIMIT) {
  const d = decide(list, lim);
  if (d.type === 'none') return 1700;
  if (d.type === 'ask') return 1200;
  if (d.ch === '雨') return 800;
  return strokeCount >= list[0].n ? 260 : 700;
}
