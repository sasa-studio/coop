// 每日挑戰：用日期當種子，所有人同一天拿到同一題。純函式，測試會連跑一年份確認都過得了。
const LIMITS = [{ hp: 4 }, { noWall: 1 }, { min: 3 }, { time: 100 }, { rings: 22 }, { hp: 6, heat: 1.15 }];
export function dailyTrial(D, day) {
  let h = 2166136261; for (const c of day) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; const rnd = () => { h = (h + 0x6d2b79f5) >>> 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, pick = (l) => l[Math.floor(rnd() * l.length)];
  // 大王照日期輪流，十二天內不重複
  const K = Object.keys(D.levels), n = Math.floor(Date.UTC(...day.split('-').map((q, i) => +q - (i === 1 ? 1 : 0))) / 864e5), lv = K[(n * 5) % K.length], phase = pick([0, 1, 1]), lim = pick(LIMITS), U = D.upgrades.map((u) => u.id), a = pick(U), b = pick(U.filter((u) => u !== a));
  return { id: 'day', day, lv, name: '每日挑戰', goal: '今天的題目，明天就換', boss: { phase, hp: phase ? 0.62 : 0.75 }, ups: { [a]: 1, [b]: 1 }, ...lim, gold: { hits: 0 }, seed: h || 1 };
}
