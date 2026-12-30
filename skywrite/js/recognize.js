// 手寫辨識：比對每一筆的位置、方向、長度。不連網、不用 AI，手機上一次不到 1 毫秒。
// 兩種比法取比較像的那一個：
//   1. 不管筆順：每一筆找範本裡最像的一筆（筆畫數不同會扣分）
//   2. 照筆順：允許連筆（一筆寫完範本的好幾筆）
// 輸入：strokes = [[[x,y],[x,y]…]…]，座標單位不限，y 向下。
const K = 10; // 每一筆取幾個點
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function resample(s, n = K) {
  if (s.length < 2) return Array.from({ length: n }, () => [s[0][0], s[0][1]]);
  let total = 0;
  for (let i = 1; i < s.length; i++) total += dist(s[i - 1], s[i]);
  if (!total) return Array.from({ length: n }, () => [s[0][0], s[0][1]]);
  const out = [];
  let i = 1, acc = 0;
  for (let k = 0; k < n; k++) {
    const t = total * k / (n - 1);
    while (i < s.length - 1 && acc + dist(s[i - 1], s[i]) < t) { acc += dist(s[i - 1], s[i]); i++; }
    const d = dist(s[i - 1], s[i]) || 1, u = Math.max(0, Math.min(1, (t - acc) / d));
    out.push([s[i - 1][0] + u * (s[i][0] - s[i - 1][0]), s[i - 1][1] + u * (s[i][1] - s[i - 1][1])]);
  }
  return out;
}

// 放大縮小到同一個框（保留一部分長寬比，寫得扁一點也認得）
function normalize(strokes) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const s of strokes) for (const p of s) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  const w = x1 - x0 || 1, h = y1 - y0 || 1, m = Math.max(w, h);
  const fx = Math.pow(Math.max(w, m * 0.35), 0.6) * Math.pow(m, 0.4), fy = Math.pow(Math.max(h, m * 0.35), 0.6) * Math.pow(m, 0.4);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  return strokes.map((s) => s.map((p) => [(p[0] - cx) / fx, (p[1] - cy) / fy]));
}
function piece(raw) {
  const pts = resample(raw);
  let len = 0;
  for (let i = 1; i < K; i++) len += dist(pts[i - 1], pts[i]);
  return { pts, len };
}
export function prepare(strokes) {
  const st = normalize(strokes);
  return { raw: st, st: st.map(piece), runs: new Map() };
}
// 第 i 筆起連續 n 筆接成一筆
function run(f, i, n) {
  if (n === 1) return f.st[i];
  const key = i * 32 + n;
  if (!f.runs.has(key)) f.runs.set(key, piece(f.raw.slice(i, i + n).flat()));
  return f.runs.get(key);
}
function pairCost(a, b) {
  return Math.min(oneWay(a.pts, b), oneWay(a.rev || (a.rev = a.pts.slice().reverse()), b) + 0.05) * (0.4 + Math.max(a.len, b.len));
}
// 筆畫方向寫反（例如橫由右往左）也認，只扣一點點
function oneWay(p, b) {
  let d = 0;
  for (let k = 0; k < K; k++) d += dist(p[k], b.pts[k]);
  const e = K - 1;
  const vx = (p[e][0] - p[0][0]) - (b.pts[e][0] - b.pts[0][0]), vy = (p[e][1] - p[0][1]) - (b.pts[e][1] - b.pts[0][1]);
  return d / K + 0.35 * Math.hypot(vx, vy);
}
// 匈牙利演算法：每一筆配一筆，總差距最小
function assign(c) {
  const n = c.length, u = Array(n + 1).fill(0), v = Array(n + 1).fill(0), p = Array(n + 1).fill(0), way = Array(n + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    p[0] = i; let j0 = 0;
    const minv = Array(n + 1).fill(1e9), used = Array(n + 1).fill(false);
    do {
      used[j0] = true;
      const i0 = p[j0]; let delta = 1e9, j1 = 0;
      for (let j = 1; j <= n; j++) if (!used[j]) {
        const cur = c[i0 - 1][j - 1] - u[i0] - v[j];
        if (cur < minv[j]) { minv[j] = cur; way[j] = j0; }
        if (minv[j] < delta) { delta = minv[j]; j1 = j; }
      }
      for (let j = 0; j <= n; j++) if (used[j]) { u[p[j]] += delta; v[j] -= delta; } else minv[j] -= delta;
      j0 = j1;
    } while (p[j0]);
    do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
  }
  return -v[0];
}
function freeOrder(q, t) {
  const n = Math.max(q.st.length, t.st.length), c = [];
  for (let i = 0; i < n; i++) {
    c.push([]);
    for (let j = 0; j < n; j++) {
      const a = q.st[i], b = t.st[j];
      c[i].push(a && b ? pairCost(a, b) : 0.12 + 0.45 * (a || b).len);
    }
  }
  return assign(c);
}
function joined(q, t) {
  const n = q.st.length, m = t.st.length, MAX = 5;
  const best = Array.from({ length: n + 1 }, () => Array(m + 1).fill(1e9));
  best[0][0] = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    const base = best[i][j];
    if (base > 1e8) continue;
    for (let b = 1; b <= MAX && j + b <= m; b++) {
      const c = base + pairCost(q.st[i], run(t, j, b)) + 0.05 * (b - 1);
      if (c < best[i + 1][j + b]) best[i + 1][j + b] = c;
    }
    for (let a = 2; a <= 3 && i + a <= n; a++) {
      const c = base + pairCost(run(q, i, a), t.st[j]) + 0.12 * (a - 1);
      if (c < best[i + a][j + 1]) best[i + a][j + 1] = c;
    }
  }
  return best[n][m];
}
export function score(q, t) {
  const total = Math.min(freeOrder(q, t), joined(q, t));
  let ink = 0; for (const s of t.st) ink += s.len;
  return total / (0.6 + 0.55 * ink); // 除以字的總筆長，筆畫多的字才不會吃虧
}

// templates：[{ ch, strokes }]（同一個字可以有好幾個寫法）
export function makeRecognizer(templates) {
  const T = templates.map((t) => ({ ch: t.ch, n: t.strokes.length, f: prepare(t.strokes) }));
  // allowed：這一關開放的字（Set）；不給就全部比
  return function recognize(strokes, allowed) {
    const clean = strokes.filter((s) => s.length);
    if (!clean.length) return [];
    const q = prepare(clean), best = new Map();
    for (const t of T) {
      if (allowed && !allowed.has(t.ch)) continue;
      const d = score(q, t.f), old = best.get(t.ch);
      if (!old || d < old.d) best.set(t.ch, { ch: t.ch, d, n: t.n });
    }
    return [...best.values()].sort((a, b) => a.d - b.d);
  };
}
