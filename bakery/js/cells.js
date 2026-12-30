// 把一群格子的外圈描出來（逆時針外圈、順時針內圈），轉角可以磨圓、整圈可以往內縮
export function traceLoops(has) {
  const edges = new Map(); // 起點 → [終點…]
  const add = (a, b) => { const k = a.join(','); if (!edges.has(k)) edges.set(k, []); edges.get(k).push(b); };
  for (const [x, y] of has.cells) {
    if (!has(x, y - 1)) add([x, y], [x + 1, y]);
    if (!has(x + 1, y)) add([x + 1, y], [x + 1, y + 1]);
    if (!has(x, y + 1)) add([x + 1, y + 1], [x, y + 1]);
    if (!has(x - 1, y)) add([x, y + 1], [x, y]);
  }
  const loops = [];
  while (edges.size) {
    const k0 = edges.keys().next().value; const start = k0.split(',').map(Number);
    const pts = [start]; let cur = start, dir = null;
    for (;;) {
      const k = cur.join(','), outs = edges.get(k); if (!outs) break;
      // 斜角相碰的兩格：永遠右轉，拆成兩圈
      let i = 0;
      if (outs.length > 1 && dir) { i = outs.findIndex((n) => (n[0] - cur[0]) === -dir[1] && (n[1] - cur[1]) === dir[0]); if (i < 0) i = 0; }
      const nx = outs.splice(i, 1)[0]; if (!outs.length) edges.delete(k);
      dir = [nx[0] - cur[0], nx[1] - cur[1]]; cur = nx;
      if (cur[0] === start[0] && cur[1] === start[1]) break;
      pts.push(cur);
    }
    // 去掉直線上的多餘點
    loops.push(pts.filter((p, i) => { const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length]; return !((a[0] === p[0] && p[0] === b[0]) || (a[1] === p[1] && p[1] === b[1])); }));
  }
  return loops;
}
export const area = (p) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
