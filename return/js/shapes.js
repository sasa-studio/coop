// 一筆畫形狀辨識：小型神經網路（126→56→32→11，約 1 萬個參數，13 KB），在手機上算，不連網。
// 訓練：tools/train_shapes.py，用真人手繪資料（Google Quick, Draw!，CC BY 4.0）。
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export function resample(s, n = 32) {
  let L = 0; for (let i = 1; i < s.length; i++) L += dist(s[i - 1], s[i]);
  if (!L) return Array.from({ length: n }, () => s[0].slice());
  const out = []; let i = 1, acc = 0;
  for (let k = 0; k < n; k++) {
    const t = L * k / (n - 1);
    while (i < s.length - 1 && acc + dist(s[i - 1], s[i]) < t) { acc += dist(s[i - 1], s[i]); i++; }
    const d = dist(s[i - 1], s[i]) || 1, u = Math.max(0, Math.min(1, (t - acc) / d));
    out.push([s[i - 1][0] + u * (s[i][0] - s[i - 1][0]), s[i - 1][1] + u * (s[i][1] - s[i - 1][1])]);
  }
  return out;
}
export function box(s) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const p of s) { a = Math.min(a, p[0]); c = Math.max(c, p[0]); b = Math.min(b, p[1]); d = Math.max(d, p[1]); } return { x: (a + c) / 2, y: (b + d) / 2, w: c - a, h: d - b, m: Math.max(c - a, d - b) }; }
const norm = (s, n = 32) => { const p = resample(s, n), b = box(p), k = b.m || 1; return p.map((q) => [(q[0] - b.x) / k, (q[1] - b.y) / k]); };

export function makeShapes(net) {
  const L = net.layers.map((l, i) => { const bin = atob(l.w), w = new Float32Array(bin.length); for (let j = 0; j < w.length; j++) w[j] = ((bin.charCodeAt(j) << 24) >> 24) * l.s; return { w, b: l.b, a: net.sizes[i], o: net.sizes[i + 1] }; });
  // 回傳 { line: 0.98, ring: 0.01 … }，加起來是 1
  return function shapes(stroke) {
    const p = norm(stroke); let x = [];
    for (const q of p) x.push(q[0] * 2, q[1] * 2);
    for (let i = 1; i < p.length; i++) { const dx = p[i][0] - p[i - 1][0], dy = p[i][1] - p[i - 1][1], m = Math.max(1e-6, Math.hypot(dx, dy)); x.push(dx / m, dy / m); }
    L.forEach((l, k) => { const y = l.b.slice(); for (let i = 0; i < l.a; i++) { const v = x[i]; if (v) for (let j = 0, o = i * l.o; j < l.o; j++) y[j] += v * l.w[o + j]; } x = k < 2 ? y.map((v) => (v > 0 ? v : 0)) : y; });
    const m = Math.max(...x), e = x.map((v) => Math.exp(v - m)), t = e.reduce((a, b) => a + b, 0);
    return Object.fromEntries(net.classes.map((c, i) => [c, e[i] / t]));
  };
}

// ── 標準形狀（單位：半徑 1 的圓裡面）：教學、吸附動畫、評分用 ──
const poly = (...p) => p;
const curve = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
const T = Math.PI * 2, star = curve(5, (u) => [Math.sin(u * T * 2) * 0.98, -Math.cos(u * T * 2) * 0.98]);
export const IDEAL = {
  line: poly([-0.85, 0], [0.85, 0]), caret: poly([-0.62, 0.5], [0, -0.6], [0.62, 0.5]), vee: poly([-0.62, -0.5], [0, 0.6], [0.62, -0.5]),
  zigzag: poly([-0.8, 0.36], [-0.4, -0.4], [0, 0.36], [0.4, -0.4], [0.8, 0.36]),
  spiral: curve(60, (u) => [Math.cos(u * T * 2.4) * (0.06 + 0.72 * u), Math.sin(u * T * 2.4) * (0.06 + 0.72 * u)]),
  heart: curve(48, (u) => { const t = u * T; return [Math.sin(t) ** 3 * 0.78, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16 * 0.78]; }),
  ring: curve(48, (u) => [Math.sin(u * T) * 1, -Math.cos(u * T) * 1]),
  triangle: poly([0, -0.95], [0.83, 0.5], [-0.83, 0.5], [0, -0.95]), tridown: poly([0, 0.95], [0.83, -0.5], [-0.83, -0.5], [0, 0.95]), square: poly([-0.68, -0.68], [0.68, -0.68], [0.68, 0.68], [-0.68, 0.68], [-0.68, -0.68]), star,
};
const CLOSED = new Set(['ring', 'triangle', 'tridown', 'square', 'star', 'heart']);
// 找出最像的起點與方向，回傳 { d 平均差距, pts 對齊好的標準形狀（跟 stroke 一樣大、同一個位置）, from 重新取樣的筆跡 }
export function align(stroke, shape, n = 40) {
  const a = resample(stroke, n), b = box(a), k = b.m || 1, u = a.map((q) => [(q[0] - b.x) / k, (q[1] - b.y) / k]);
  const bases = [norm(IDEAL[shape], n)];
  if (shape === 'zigzag') { bases.push(bases[0].map((p) => [p[0], -p[1]])); bases.push(norm([[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]], n), norm([[-0.6, 0.6], [-0.6, -0.6], [0.6, 0.6], [0.6, -0.6]], n), norm([[-0.8, 0.3], [-0.3, -0.35], [0.25, 0.35], [0.8, -0.3]], n), norm([[0.2, -0.9], [-0.35, 0.1], [0.3, 0], [-0.2, 0.9]], n)); }
  if (shape === 'spiral') for (const f of [1.7, 3.2]) bases.push(norm(curve(60, (u2) => [Math.cos(u2 * T * f) * (0.06 + 0.72 * u2), Math.sin(u2 * T * f) * (0.06 + 0.72 * u2)]), n));
  if (shape === 'line') { const e = u[n - 1], s = u[0], l = Math.hypot(e[0] - s[0], e[1] - s[1]) || 1; bases[0] = resample([[-(e[0] - s[0]) / l / 2, -(e[1] - s[1]) / l / 2], [(e[0] - s[0]) / l / 2, (e[1] - s[1]) / l / 2]], n); }
  let best = { d: 1e9 };
  const rots = shape === 'spiral' ? [0, 1, 2, 3, 4, 5, 6, 7].map((i) => i * T / 8) : [0], flips = shape === 'spiral' ? [1, -1] : [1];
  for (const g0 of bases) for (const r of rots) for (const f of flips) {
    const g = r || f < 0 ? g0.map((p) => [(p[0] * Math.cos(r) - p[1] * Math.sin(r)) * f, p[0] * Math.sin(r) + p[1] * Math.cos(r)]) : g0;
    for (const rev of [false, true]) for (let o = 0; o < (CLOSED.has(shape) ? n - 1 : 1); o += 2) {
      let d = 0; const pick = (i) => { let j = rev ? n - 1 - i : i; if (o) j = (j + o) % (n - 1); return g[j]; };
      for (let i = 0; i < n && d < best.d * n; i++) d += dist(u[i], pick(i));
      if (d / n < best.d) best = { d: d / n, idx: Array.from({ length: n }, (_, i) => pick(i)) };
    }
  }
  return { d: best.d, from: a, pts: best.idx.map((q) => [b.x + q[0] * k, b.y + q[1] * k]), box: b };
}
// 畫得多準：0～1
export const neat = (d) => Math.max(0, Math.min(1, 1 - (d - 0.03) / 0.13));
