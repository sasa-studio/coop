// 場景光影共用工具（沙漏紀元、推塔隊都用）：太陽固定在左上偏前，影子一律往右後方倒。
// 只管畫面，不碰規則。

// 從造型圖做一張「倒在地上的影子」：剪影往右後方斜、壓扁、填成影子色。
// 存成一半解析度，貼上去放大一倍，邊緣自然就是軟的，不用每格做模糊。
// s：{ c 造型圖, ax, ay 腳底位置 }，ss：造型圖每 1 單位有幾個像素。回傳 { c, ax, ay, w, h }（單位同造型）
export function castShadow(s, ss, { lean = 0.62, squash = 0.36, color = '70,42,24', alpha = 0.3, from = 0 } = {}) {
  const w = s.c.width / ss, h = s.c.height / ss, K = 0.5;
  const top = s.ay - from, pad = 8;
  const W = w + top * lean + pad * 2, H = top * squash + (h - s.ay) * squash + pad * 2;
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(W * K)); c.height = Math.max(1, Math.ceil(H * K));
  const g = c.getContext('2d');
  const ax = s.ax + pad, ay = top * squash + pad;
  // 造型圖上的 (x, y)（以腳底為原點，往上是負）→ 地上的 (x - y*lean, y*squash)
  g.setTransform(K, 0, -lean * K, squash * K, ax * K, ay * K);
  g.drawImage(s.c, -s.ax, -s.ay, w, h);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-in'; g.fillStyle = `rgb(${color})`; g.fillRect(0, 0, c.width, c.height);
  // 越遠的地方越淡
  g.globalCompositeOperation = 'destination-in';
  const gr = g.createLinearGradient(ax * K, ay * K, (ax + top * lean * 0.9) * K, 0);
  gr.addColorStop(0, `rgba(0,0,0,${alpha})`); gr.addColorStop(1, `rgba(0,0,0,${alpha * 0.45})`);
  g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
  return { c, ax, ay, w: c.width / K, h: c.height / K };
}
export function drawShadow(ctx, sh, x, y, sc = 1) { ctx.drawImage(sh.c, x - sh.ax * sc, y - sh.ay * sc, sh.w * sc, sh.h * sc); }

// 縮圖階層：大圖每格縮很小又慢又會閃，先做好一半、四分之一…的版本，畫的時候挑剛好夠大的那張
const mips = new WeakMap();
export function mip(src, scale) {
  let list = mips.get(src); if (!list) mips.set(src, list = [src]);
  let i = 0;
  while (scale <= 0.5 && i < 4) {
    i++; scale *= 2;
    if (!list[i]) {
      const a = list[i - 1], c = document.createElement('canvas'); c.width = Math.max(1, Math.round(a.width / 2)); c.height = Math.max(1, Math.round(a.height / 2));
      const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(a, 0, 0, c.width, c.height); list[i] = c;
    }
  }
  return list[i];
}
