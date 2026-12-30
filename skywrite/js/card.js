// 結果圖（1080×1350）：玩家真的寫的六個字，留在起霧的玻璃上。
import { createGlass, fitGlyph, polyline } from './glass.js';
const INK = '#3b2a20', FONT = 'Huninn, "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif';
export function titleOf(g) {
  const n = g[0] + g[1] + g[2] || 1, pretty = g[2] / n, ok = (g[1] + g[2]) / n;
  if (pretty >= 0.5) return '可以裱框等級';
  if (ok >= 0.6) return '班級榜樣等級';
  if (ok >= 0.3) return '很有個性等級';
  return '醫生處方箋等級';
}
export async function makeCard(o) {
  const W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
  const title = titleOf(o.grades);
  c.fillStyle = '#7a5138'; c.fillRect(0, 0, W, H); c.strokeStyle = INK; c.lineWidth = 8; c.strokeRect(4, 4, W - 8, H - 8);
  const g = createGlass(), gx = 44, gy = 44, gw = W - 88, gh = 1010; g.layout(gw, gh, 1, null);
  const cw = gw / 3;
  const words = o.order.filter((ch) => o.best[ch]).map((ch, i) => ({ ch, st: fitGlyph(o.best[ch].strokes, (i % 3) * cw + 56, 232 + Math.floor(i / 3) * 385, cw - 112) }));
  for (const w of words) for (const s of w.st) g.path(s, 30);
  c.save(); c.beginPath(); c.roundRect(gx, gy, gw, gh, 40); c.clip(); c.drawImage(g.back, gx, gy); c.drawImage(g.fog, gx, gy);
  c.translate(gx, gy); c.lineCap = c.lineJoin = 'round'; c.lineWidth = 11;
  for (const w of words) { c.strokeStyle = o.colors[w.ch]; for (const s of w.st) polyline(c, s); }
  c.restore();
  c.lineWidth = 8; c.beginPath(); c.roundRect(gx, gy, gw, gh, 40); c.stroke();
  const text = (t, x, y, size, col, al = 'center', edge = 0) => { c.font = `${size}px ${FONT}`; c.textAlign = al; c.textBaseline = 'middle'; c.lineJoin = 'round'; if (edge) { c.lineWidth = edge; c.strokeStyle = INK; c.strokeText(t, x, y); } c.fillStyle = col; c.fillText(t, x, y); };
  text('我寫的天氣', W / 2, 150, 84, '#fffaf1', 'center', 18);
  c.fillStyle = '#fffaf1'; c.beginPath(); c.roundRect(44, 1086, W - 88, 220, 36); c.fill(); c.lineWidth = 7; c.strokeStyle = INK; c.stroke();
  if (o.face) c.drawImage(o.face, 58, 1026, 270, 270);
  text(title, 340, 1146, 62, '#e8743b', 'left');
  const s = Math.round(o.time);
  text(`寫了 ${o.casts} 個字，搭配 ${o.combos} 次，${Math.floor(s / 60)} 分 ${s % 60} 秒`, 340, 1210, 33, INK, 'left');
  text('沙沙寫天氣　sasa-games.web.app/skywrite', 340, 1262, 29, '#8a6f5c', 'left');
  const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
  return { title, blob, url: blob ? URL.createObjectURL(blob) : cv.toDataURL('image/png') };
}
