// 格子 A* 尋路（8 方向、不切角）＋直線可視檢查（把折線拉直）
export function findPath(blocked, N, sx, sy, goals, hx, hy, maxNodes = 6000) {
  const start = sy * N + sx;
  if (goals.has(start)) return [];
  const g = new Float32Array(N * N).fill(Infinity);
  const from = new Int32Array(N * N).fill(-1);
  const closed = new Uint8Array(N * N);
  const heap = [];   // [f, idx]
  const push = (f, i) => {
    heap.push([f, i]);
    let c = heap.length - 1;
    while (c > 0) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last; let c = 0;
      for (;;) {
        const l = c * 2 + 1, r = l + 1; let m = c;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === c) break; [heap[m], heap[c]] = [heap[c], heap[m]]; c = m;
      }
    }
    return top;
  };
  const h = (i) => { const x = i % N, y = (i / N) | 0; const dx = Math.abs(x - hx), dy = Math.abs(y - hy); return Math.max(dx, dy) + 0.4142 * Math.min(dx, dy); };
  g[start] = 0; push(h(start), start);
  let best = start, bestH = h(start), found = -1, n = 0;
  const D = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]];
  while (heap.length && n++ < maxNodes) {
    const [, cur] = pop();
    if (closed[cur]) continue;
    closed[cur] = 1;
    if (goals.has(cur)) { found = cur; break; }
    const hc = h(cur);
    if (hc < bestH) { bestH = hc; best = cur; }
    const cx = cur % N, cy = (cur / N) | 0;
    for (const [dx, dy, c] of D) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
      const ni = ny * N + nx;
      if (blocked[ni] && !goals.has(ni)) continue;
      if (dx && dy && (blocked[cy * N + nx] || blocked[ny * N + cx])) continue;
      const ng = g[cur] + c;
      if (ng < g[ni]) { g[ni] = ng; from[ni] = cur; push(ng + h(ni) * 1.001, ni); }
    }
  }
  let end = found >= 0 ? found : best;
  const out = [];
  while (end !== start && end >= 0) { out.push(end); end = from[end]; }
  out.reverse();
  return out;
}

// 兩個世界座標之間是否沒有擋路格（取樣法，夠用且便宜）
export function lineFree(blocked, N, T, ax, ay, bx, by, pad = 10) {
  const d = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay));
  const steps = Math.ceil(d / (T * 0.25));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
    for (const [ox, oy] of [[pad, 0], [-pad, 0], [0, pad], [0, -pad]]) {
      const tx = Math.floor((x + ox) / T), ty = Math.floor((y + oy) / T);
      if (tx < 0 || ty < 0 || tx >= N || ty >= N || blocked[ty * N + tx]) return false;
    }
  }
  return true;
}
