// 名牌擺哪裡：不蓋住食材、烤箱標示、別人的臉和別人的名牌。純計算，node 可以直接測。
// tags：{ x, y, w, h, k }，(x, y) 是頭頂的點（名牌底邊中央），k 是上一次選的位置（名牌寬的倍數）
// blocks：{ x0, y0, x1, y1, own? }，own 是「這塊是第幾個人的頭」，自己的不算
export const SLOTS = [0, -0.35, 0.35, -0.6, 0.6, -0.8, 0.8, -1, 1];
export const tagRect = (t, k) => ({ x0: t.x + (k - 0.5) * t.w, x1: t.x + (k + 0.5) * t.w, y0: t.y - t.h, y1: t.y });
export function overlap(a, b) {
  return Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
}
export function layoutTags(tags, blocks, width = Infinity) {
  const ks = tags.map((t) => t.k || 0);
  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    tags.forEach((t, i) => {
      const area = t.w * t.h, cost = (k) => {
        const r = tagRect(t, k);
        let c = Math.abs(k) * 0.12 + (k === (t.k || 0) ? 0 : 0.1); // 盡量待在頭頂；原本的位置還行就別換，才不會跳來跳去
        if (r.x0 < 2 || r.x1 > width - 2) c += 3;
        for (const b of blocks) if (b.own !== i) c += overlap(r, b) / Math.min(area, (b.x1 - b.x0) * (b.y1 - b.y0) || area);
        tags.forEach((o, j) => { if (j === i) return; const v = overlap(r, tagRect(o, ks[j])); if (v > 0) c += 0.5 + v / area * 3; });
        return c;
      };
      let best = ks[i], bc = cost(best);
      for (const k of SLOTS) { const c = cost(k); if (c < bc - 1e-6) { bc = c; best = k; } }
      if (best !== ks[i]) { ks[i] = best; moved = true; }
    });
    if (!moved) break;
  }
  return ks;
}
