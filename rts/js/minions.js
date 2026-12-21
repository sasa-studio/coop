// 各陣營的小兵：故意畫得小小的、有點怕怕的，一看就知道是「小兵」不是主角。
// 四種身體 × 五種兵種：
//   grain   沙粒（沙丘鎮）     圓圓的沙粒仔，身上有細沙點點
//   coal    炭丸（黑熊森林）   圓角六邊形的炭球，裂縫裡有一點火光（不是毛毛的煤灰球）
//   tadpole 蝌蚪（荷花池）     圓頭＋捲尾巴
//   puff    絨絨（風之山谷）   蒲公英絨球，邊緣一圈小毛邊
// 規則同其他圖：白貼紙邊 → 平塗 → 深咖啡外框。圍巾是隊伍顏色（同一陣營對打也分得出來）。
import { cv, sticker, shape, ell, rr, lin, INK, bcv } from './sprites.js';

const SKIN = {
  grain: { top: '#f9e4ad', bot: '#dcae62', dark: '#b8853f', feet: '#c99a52' },
  coal: { top: '#625960', bot: '#2f2a2e', dark: '#1f1b1e', feet: '#3a3438' },
  tadpole: { top: '#9fceb8', bot: '#4f8c7a', dark: '#3d6e60', feet: '#4f8c7a' },
  puff: { top: '#fffef8', bot: '#e3ecf3', dark: '#b9cbd9', feet: '#9bb87a' },
};

function bodyPath(body, cx, cy, R) {
  return (g) => {
    g.beginPath();
    if (body === 'coal') {
      // 圓角六邊形
      const pts = [];
      for (let i = 0; i < 6; i++) { const a = -Math.PI / 2 + i * Math.PI / 3 + 0.12; pts.push([cx + Math.cos(a) * R * 1.05, cy + Math.sin(a) * R * 0.98]); }
      for (let i = 0; i < 6; i++) {
        const p0 = pts[i], p1 = pts[(i + 1) % 6];
        const m0 = [(p0[0] * 0.7 + p1[0] * 0.3), (p0[1] * 0.7 + p1[1] * 0.3)], m1 = [(p0[0] * 0.3 + p1[0] * 0.7), (p0[1] * 0.3 + p1[1] * 0.7)];
        if (i === 0) g.moveTo(m0[0], m0[1]); else g.quadraticCurveTo(p0[0], p0[1], m0[0], m0[1]);
        g.lineTo(m1[0], m1[1]);
      }
      g.quadraticCurveTo(pts[0][0], pts[0][1], (pts[0][0] * 0.7 + pts[1][0] * 0.3), (pts[0][1] * 0.7 + pts[1][1] * 0.3));
    } else if (body === 'puff') {
      const n = 14;
      for (let i = 0; i <= n; i++) {
        const a0 = (i - 0.5) / n * Math.PI * 2, a1 = i / n * Math.PI * 2;
        const x0 = cx + Math.cos(a0) * R, y0 = cy + Math.sin(a0) * R * 0.96;
        const xm = cx + Math.cos(a1) * R * 1.16, ym = cy + Math.sin(a1) * R * 1.1;
        if (i === 0) g.moveTo(x0, y0); else g.quadraticCurveTo(xm, ym, x0, y0);
      }
    } else if (body === 'grain') {
      // 有點不規則的沙粒
      g.moveTo(cx - R * 0.95, cy + R * 0.2);
      g.bezierCurveTo(cx - R * 1.05, cy - R * 0.7, cx - R * 0.35, cy - R * 1.08, cx + R * 0.15, cy - R * 1.0);
      g.bezierCurveTo(cx + R * 0.8, cy - R * 0.95, cx + R * 1.1, cy - R * 0.3, cx + R * 0.98, cy + R * 0.3);
      g.bezierCurveTo(cx + R * 0.9, cy + R * 0.95, cx - R * 0.7, cy + R * 1.05, cx - R * 0.95, cy + R * 0.2);
    } else {
      g.ellipse(cx, cy, R * 1.02, R * 0.94, 0, 0, Math.PI * 2);
    }
    g.closePath();
  };
}

function face(g, body, cx, cy, R, mood) {
  const dark = body === 'coal';
  const ey = cy - R * 0.08, sep = R * 0.36, er = R * 0.13;
  for (const s of [-1, 1]) {
    if (dark) { ell(g, cx + s * sep, ey, er * 1.7, er * 1.9); g.fillStyle = '#fffaf0'; g.fill(); }
    ell(g, cx + s * sep, ey, er, er * 1.2); g.fillStyle = INK; g.fill();
    ell(g, cx + s * sep - er * 0.35, ey - er * 0.45, er * 0.4, er * 0.4); g.fillStyle = '#fff'; g.fill();
  }
  // 眉毛：小兵大多是「有點怕」的八字眉
  g.strokeStyle = dark ? '#fffaf0' : INK; g.lineWidth = Math.max(1.2, R * 0.08); g.lineCap = 'round';
  const by = ey - R * 0.3;
  g.beginPath();
  if (mood === 'grr') { g.moveTo(cx - sep - R * 0.18, by - R * 0.06); g.lineTo(cx - sep + R * 0.16, by + R * 0.06); g.moveTo(cx + sep + R * 0.18, by - R * 0.06); g.lineTo(cx + sep - R * 0.16, by + R * 0.06); }
  else { g.moveTo(cx - sep - R * 0.16, by + R * 0.04); g.lineTo(cx - sep + R * 0.14, by - R * 0.07); g.moveTo(cx + sep + R * 0.16, by + R * 0.04); g.lineTo(cx + sep - R * 0.14, by - R * 0.07); }
  g.stroke();
  // 嘴
  const my = cy + R * 0.28;
  g.lineWidth = Math.max(1.1, R * 0.07);
  g.beginPath();
  if (mood === 'yay') { g.moveTo(cx - R * 0.14, my - R * 0.03); g.quadraticCurveTo(cx, my + R * 0.2, cx + R * 0.14, my - R * 0.03); g.closePath(); g.fillStyle = dark ? '#ff9a6a' : '#c8605a'; g.fill(); g.stroke(); }
  else if (mood === 'o') { ell(g, cx, my + R * 0.02, R * 0.07, R * 0.09); g.stroke(); }
  else if (mood === 'grr') { g.moveTo(cx - R * 0.14, my + R * 0.04); g.lineTo(cx + R * 0.14, my + R * 0.04); g.stroke(); }
  else { g.moveTo(cx - R * 0.15, my + R * 0.02); g.quadraticCurveTo(cx - R * 0.07, my - R * 0.06, cx, my + R * 0.02); g.quadraticCurveTo(cx + R * 0.07, my + R * 0.1, cx + R * 0.15, my + R * 0.02); g.stroke(); }
  // 腮紅
  if (!dark) { for (const s of [-1, 1]) { ell(g, cx + s * R * 0.58, cy + R * 0.18, R * 0.14, R * 0.08); g.fillStyle = 'rgba(255,130,140,0.45)'; g.fill(); } }
  else { for (const s of [-1, 1]) { ell(g, cx + s * R * 0.58, cy + R * 0.2, R * 0.13, R * 0.07); g.fillStyle = 'rgba(255,140,70,0.55)'; g.fill(); } }
}

function bodyDetail(g, body, cx, cy, R) {
  const path = bodyPath(body, cx, cy, R);
  g.save(); path(g); g.clip();
  if (body === 'grain') {
    g.fillStyle = 'rgba(170,115,50,0.32)';
    for (const [x, y, r] of [[-0.5, -0.5, 0.07], [0.45, -0.6, 0.06], [0.62, 0.1, 0.08], [-0.6, 0.45, 0.06], [0.1, -0.78, 0.05], [0.25, 0.7, 0.06]]) { ell(g, cx + x * R, cy + y * R, r * R, r * R); g.fill(); }
    ell(g, cx - R * 0.35, cy - R * 0.55, R * 0.32, R * 0.16, -0.5); g.fillStyle = 'rgba(255,255,255,0.55)'; g.fill();
  } else if (body === 'coal') {
    // 裂縫裡的火光
    g.strokeStyle = 'rgba(255,150,60,0.35)'; g.lineWidth = R * 0.22;
    g.beginPath(); g.moveTo(cx + R * 0.5, cy - R * 0.85); g.lineTo(cx + R * 0.68, cy - R * 0.45); g.lineTo(cx + R * 0.92, cy - R * 0.38); g.stroke();
    g.strokeStyle = '#ff9a3c'; g.lineWidth = R * 0.07;
    g.beginPath(); g.moveTo(cx + R * 0.5, cy - R * 0.85); g.lineTo(cx + R * 0.68, cy - R * 0.45); g.lineTo(cx + R * 0.92, cy - R * 0.38);
    g.moveTo(cx - R * 0.95, cy + R * 0.25); g.lineTo(cx - R * 0.7, cy + R * 0.42); g.lineTo(cx - R * 0.74, cy + R * 0.7); g.stroke();
    // 切面亮面
    g.fillStyle = 'rgba(255,255,255,0.18)'; g.beginPath(); g.moveTo(cx - R * 0.8, cy - R * 0.35); g.lineTo(cx - R * 0.2, cy - R * 0.92); g.lineTo(cx + R * 0.1, cy - R * 0.9); g.lineTo(cx - R * 0.6, cy - R * 0.2); g.closePath(); g.fill();
  } else if (body === 'tadpole') {
    ell(g, cx, cy + R * 0.55, R * 0.7, R * 0.42); g.fillStyle = '#dff2e6'; g.fill();
    ell(g, cx - R * 0.38, cy - R * 0.55, R * 0.3, R * 0.15, -0.5); g.fillStyle = 'rgba(255,255,255,0.6)'; g.fill();
    g.fillStyle = 'rgba(40,80,70,0.25)';
    for (const [x, y] of [[0.55, -0.5], [0.7, -0.15], [-0.7, -0.1]]) { ell(g, cx + x * R, cy + y * R, R * 0.07, R * 0.07); g.fill(); }
  } else if (body === 'puff') {
    ell(g, cx, cy + R * 0.75, R * 1.1, R * 0.45); g.fillStyle = 'rgba(170,198,225,0.55)'; g.fill();
    g.strokeStyle = 'rgba(160,185,210,0.6)'; g.lineWidth = 1;
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; g.beginPath(); g.moveTo(cx + Math.cos(a) * R * 0.55, cy + Math.sin(a) * R * 0.5); g.lineTo(cx + Math.cos(a) * R * 0.85, cy + Math.sin(a) * R * 0.8); g.stroke(); }
  }
  g.restore();
}

function scarf(g, body, cx, cy, R, color) {
  const path = bodyPath(body, cx, cy, R);
  const y = cy + R * 0.52;
  g.save(); path(g); g.clip();
  g.fillStyle = color; g.beginPath(); g.moveTo(cx - R * 1.3, y - R * 0.12); g.quadraticCurveTo(cx, y + R * 0.12, cx + R * 1.3, y - R * 0.12); g.lineTo(cx + R * 1.3, y + R * 0.18); g.quadraticCurveTo(cx, y + R * 0.42, cx - R * 1.3, y + R * 0.18); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(61,43,34,0.55)'; g.lineWidth = 1; g.stroke();
  g.restore();
  // 結
  const kx = cx - R * 0.72, ky = y + R * 0.12;
  shape(g, (g) => { g.beginPath(); g.moveTo(kx, ky); g.quadraticCurveTo(kx - R * 0.35, ky + R * 0.05, kx - R * 0.42, ky + R * 0.38); g.quadraticCurveTo(kx - R * 0.15, ky + R * 0.3, kx, ky); g.closePath(); }, color, 1.2);
  shape(g, (g) => ell(g, kx, ky, R * 0.09, R * 0.09), color, 1.1);
}

function feet(g, body, cx, cy, R, sk) {
  if (body === 'tadpole') return;
  for (const s of [-1, 1]) shape(g, (g) => ell(g, cx + s * R * 0.42, cy + R * 0.98, R * 0.22, R * 0.13), sk.feet, 1.4);
}
function hand(g, x, y, R, sk) { shape(g, (g) => ell(g, x, y, R * 0.17, R * 0.15), sk.top, 1.3); }

// ---------- 道具 ----------
const WOOD = '#c99d63', WOOD_D = '#9a6d3e', LEAF = '#7fbf6a', LEAF_D = '#4f9a5a';

function gearBack(g, body, role, cx, cy, R, team) {
  if (body === 'tadpole' && role !== 'fast') {
    // 捲尾巴
    shape(g, (g) => { g.beginPath(); g.moveTo(cx - R * 0.6, cy + R * 0.5); g.bezierCurveTo(cx - R * 1.6, cy + R * 0.9, cx - R * 1.9, cy + R * 0.1, cx - R * 1.45, cy - R * 0.15); g.bezierCurveTo(cx - R * 1.5, cy + R * 0.35, cx - R * 1.1, cy + R * 0.45, cx - R * 0.7, cy + R * 0.15); g.closePath(); }, SKIN.tadpole.bot, 1.6);
  }
  if (body === 'coal' && role === 'worker') {
    // 竹簍
    sticker(g, (g) => rr(g, cx - R * 1.25, cy - R * 0.55, R * 0.8, R * 1.0, R * 0.18), '#d5b07a', 1.5, 2);
    g.strokeStyle = 'rgba(120,80,40,0.6)'; g.lineWidth = 1;
    for (let k = 1; k < 4; k++) { g.beginPath(); g.moveTo(cx - R * 1.25, cy - R * 0.55 + k * R * 0.25); g.lineTo(cx - R * 0.45, cy - R * 0.55 + k * R * 0.25); g.stroke(); }
  }
  if (role === 'fast' && body === 'coal') {
    // 火焰尾巴
    shape(g, (g) => { g.beginPath(); g.moveTo(cx - R * 0.4, cy - R * 0.6); g.bezierCurveTo(cx - R * 1.4, cy - R * 0.9, cx - R * 2.0, cy - R * 0.2, cx - R * 2.2, cy + R * 0.1); g.bezierCurveTo(cx - R * 1.6, cy + R * 0.1, cx - R * 1.6, cy + R * 0.6, cx - R * 2.0, cy + R * 0.9); g.bezierCurveTo(cx - R * 1.2, cy + R * 1.0, cx - R * 0.6, cy + R * 0.8, cx - R * 0.4, cy + R * 0.6); g.closePath(); }, lin(g, cx - R * 2.2, 0, cx, 0, [[0, '#ffd86a'], [1, '#ff8a3c']]), 1.6);
  }
  if (role === 'fast' && body === 'puff') {
    // 風箏（隊伍顏色）
    g.strokeStyle = INK; g.lineWidth = 1; g.beginPath(); g.moveTo(cx + R * 0.7, cy - R * 0.1); g.quadraticCurveTo(cx + R * 0.4, cy - R * 1.6, cx - R * 0.2, cy - R * 2.1); g.stroke();
    sticker(g, (g) => { g.beginPath(); g.moveTo(cx - R * 0.2, cy - R * 3.05); g.lineTo(cx + R * 0.55, cy - R * 2.35); g.lineTo(cx - R * 0.2, cy - R * 1.75); g.lineTo(cx - R * 0.95, cy - R * 2.35); g.closePath(); }, team, 1.6, 2.4);
    g.strokeStyle = 'rgba(61,43,34,0.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(cx - R * 0.2, cy - R * 3.05); g.lineTo(cx - R * 0.2, cy - R * 1.75); g.moveTo(cx - R * 0.95, cy - R * 2.35); g.lineTo(cx + R * 0.55, cy - R * 2.35); g.stroke();
    for (const k of [0, 1]) shape(g, (g) => { g.beginPath(); const yy = cy - R * 1.6 + k * R * 0.35; g.moveTo(cx - R * 0.2, yy); g.lineTo(cx - R * 0.35, yy + R * 0.18); g.lineTo(cx - R * 0.05, yy + R * 0.18); g.closePath(); }, '#ff8a8a', 0.9);
  }
}

function gearUnder(g, body, role, cx, cy, R) {
  if (role !== 'fast') return;
  if (body === 'grain') {
    // 風滾草
    const tx = cx, ty = cy + R * 1.25, tr = R * 0.95;
    shape(g, (g) => ell(g, tx, ty, tr, tr * 0.85), '#d8b878', 1.6);
    g.strokeStyle = '#9a7442'; g.lineWidth = 1.1;
    for (let i = 0; i < 9; i++) { const a = i * 0.7; g.beginPath(); g.ellipse(tx + Math.cos(a) * tr * 0.2, ty + Math.sin(a) * tr * 0.15, tr * 0.75, tr * 0.35, a, 0, Math.PI * 1.4); g.stroke(); }
  } else if (body === 'tadpole') {
    // 浮萍衝浪板
    sticker(g, (g) => ell(g, cx, cy + R * 1.0, R * 1.55, R * 0.32), lin(g, 0, cy + R * 0.7, 0, cy + R * 1.3, [[0, '#a8de7a'], [1, '#62a85a']]), 1.6, 2.4);
    for (const s of [-1, 1]) { ell(g, cx + s * R * 0.8, cy + R * 0.98, R * 0.18, R * 0.08); g.fillStyle = 'rgba(255,255,255,0.5)'; g.fill(); }
    g.fillStyle = '#bfe9ff';
    for (const [x, y, r] of [[-1.7, 1.0, 0.12], [-1.95, 0.8, 0.08], [-2.1, 1.05, 0.06]]) { ell(g, cx + x * R, cy + y * R, r * R, r * R); g.fill(); }
  }
}

function gearHead(g, body, role, cx, cy, R, team) {
  const top = cy - R * 0.95;
  if (role === 'worker') {
    if (body === 'grain') {
      // 草帽
      sticker(g, (g) => ell(g, cx, top + R * 0.12, R * 0.95, R * 0.24), '#f2d27a', 1.5, 2);
      sticker(g, (g) => { g.beginPath(); g.moveTo(cx - R * 0.52, top + R * 0.1); g.bezierCurveTo(cx - R * 0.5, top - R * 0.5, cx + R * 0.5, top - R * 0.5, cx + R * 0.52, top + R * 0.1); g.closePath(); }, '#f6dc8e', 1.5, 0);
      g.strokeStyle = '#e46a5a'; g.lineWidth = R * 0.1; g.beginPath(); g.moveTo(cx - R * 0.5, top); g.quadraticCurveTo(cx, top + R * 0.08, cx + R * 0.5, top); g.stroke();
    } else if (body === 'coal' || body === 'tadpole') {
      // 葉子帽（炭丸）／小荷葉（蝌蚪）
      const lotus = body === 'tadpole';
      sticker(g, (g) => { g.beginPath(); g.ellipse(cx + R * 0.1, top + R * 0.05, R * (lotus ? 0.78 : 0.7), R * (lotus ? 0.26 : 0.32), lotus ? 0 : -0.25, 0, Math.PI * 2); }, lotus ? '#7fc77a' : LEAF, 1.5, 2);
      g.strokeStyle = LEAF_D; g.lineWidth = 1;
      g.beginPath(); if (lotus) { for (let k = -2; k <= 2; k++) { g.moveTo(cx + R * 0.1, top + R * 0.05); g.lineTo(cx + R * 0.1 + k * R * 0.3, top + R * 0.05 + (Math.abs(k) === 2 ? 0 : R * 0.2) * (k % 2 ? 1 : -1) * 0.5); } } else { g.moveTo(cx - R * 0.5, top + R * 0.2); g.lineTo(cx + R * 0.65, top - R * 0.12); } g.stroke();
      if (!lotus) { g.strokeStyle = WOOD_D; g.lineWidth = 1.4; g.beginPath(); g.moveTo(cx + R * 0.6, top - R * 0.12); g.lineTo(cx + R * 0.8, top - R * 0.35); g.stroke(); }
    } else if (body === 'puff') {
      // 頭上冒小芽
      g.strokeStyle = '#6aa85a'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(cx, top + R * 0.05); g.lineTo(cx, top - R * 0.35); g.stroke();
      for (const s of [-1, 1]) shape(g, (g) => ell(g, cx + s * R * 0.2, top - R * 0.38, R * 0.2, R * 0.1, s * 0.4), LEAF, 1.1);
    }
  }
  if (role === 'heavy') {
    if (body === 'grain') {
      // 沙堡頭盔
      sticker(g, (g) => { g.beginPath(); const y0 = top + R * 0.15; g.moveTo(cx - R * 0.6, y0); g.lineTo(cx - R * 0.6, y0 - R * 0.55); g.lineTo(cx - R * 0.38, y0 - R * 0.55); g.lineTo(cx - R * 0.38, y0 - R * 0.4); g.lineTo(cx - R * 0.12, y0 - R * 0.4); g.lineTo(cx - R * 0.12, y0 - R * 0.55); g.lineTo(cx + R * 0.12, y0 - R * 0.55); g.lineTo(cx + R * 0.12, y0 - R * 0.4); g.lineTo(cx + R * 0.38, y0 - R * 0.4); g.lineTo(cx + R * 0.38, y0 - R * 0.55); g.lineTo(cx + R * 0.6, y0 - R * 0.55); g.lineTo(cx + R * 0.6, y0); g.closePath(); }, lin(g, 0, top - R * 0.45, 0, top + R * 0.15, [[0, '#f6e2b4'], [1, '#d7b276']]), 1.6, 2.2);
      g.strokeStyle = INK; g.lineWidth = 1; g.beginPath(); g.moveTo(cx, top - R * 0.35); g.lineTo(cx, top - R * 0.75); g.stroke();
      shape(g, (g) => { g.beginPath(); g.moveTo(cx, top - R * 0.75); g.lineTo(cx + R * 0.32, top - R * 0.66); g.lineTo(cx, top - R * 0.56); g.closePath(); }, team, 1);
    } else if (body === 'puff') {
      // 風車
      g.strokeStyle = WOOD_D; g.lineWidth = 1.6; g.beginPath(); g.moveTo(cx, top + R * 0.1); g.lineTo(cx, top - R * 0.55); g.stroke();
      const hx = cx, hy = top - R * 0.6;
      const cols = [team, '#ffd86a', team, '#ffffff'];
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.3; shape(g, (g) => { g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx + Math.cos(a) * R * 0.75, hy + Math.sin(a) * R * 0.75); g.lineTo(hx + Math.cos(a + 0.6) * R * 0.5, hy + Math.sin(a + 0.6) * R * 0.5); g.closePath(); }, cols[i], 1.2); }
      shape(g, (g) => ell(g, hx, hy, R * 0.1, R * 0.1), '#e46a5a', 1);
    } else if (body === 'coal') {
      // 樹皮護肩
      for (const s of [-1, 1]) sticker(g, (g) => ell(g, cx + s * R * 0.78, cy - R * 0.35, R * 0.32, R * 0.22, s * 0.5), '#8a6240', 1.4, 1.6);
    }
  }
}

function gearFront(g, body, role, cx, cy, R, sk, team) {
  const hx = cx + R * 0.82, hy = cy + R * 0.32, lx = cx - R * 0.85, ly = cy + R * 0.36;
  if (role === 'worker') {
    if (body === 'grain') {
      // 小水桶
      g.strokeStyle = INK; g.lineWidth = 1.2; g.beginPath(); g.arc(hx + R * 0.1, hy + R * 0.2, R * 0.28, Math.PI, 0); g.stroke();
      sticker(g, (g) => { g.beginPath(); g.moveTo(hx - R * 0.22, hy + R * 0.2); g.lineTo(hx + R * 0.42, hy + R * 0.2); g.lineTo(hx + R * 0.34, hy + R * 0.7); g.lineTo(hx - R * 0.14, hy + R * 0.7); g.closePath(); }, '#8fb7c9', 1.4, 2);
    } else if (body === 'tadpole' || body === 'puff') {
      // 小籃子
      sticker(g, (g) => { g.beginPath(); g.moveTo(hx - R * 0.25, hy + R * 0.15); g.lineTo(hx + R * 0.45, hy + R * 0.15); g.quadraticCurveTo(hx + R * 0.42, hy + R * 0.7, hx + R * 0.1, hy + R * 0.7); g.quadraticCurveTo(hx - R * 0.22, hy + R * 0.7, hx - R * 0.25, hy + R * 0.15); g.closePath(); }, '#d5b07a', 1.4, 2);
      g.strokeStyle = INK; g.lineWidth = 1.1; g.beginPath(); g.arc(hx + R * 0.1, hy + R * 0.15, R * 0.3, Math.PI, 0); g.stroke();
    }
    hand(g, hx, hy, R, sk);
    return;
  }
  if (role === 'melee') {
    // 武器（右手）
    if (body === 'grain') { // 木劍
      sticker(g, (g) => { g.save(); g.translate(hx, hy); g.rotate(0.45); rr(g, -R * 0.1, -R * 1.25, R * 0.22, R * 1.1, R * 0.08); g.restore(); }, WOOD, 1.3, 1.8);
      sticker(g, (g) => { g.save(); g.translate(hx, hy); g.rotate(0.45); rr(g, -R * 0.28, -R * 0.2, R * 0.58, R * 0.14, R * 0.05); g.restore(); }, WOOD_D, 1.2, 0);
    } else if (body === 'coal') { // 樹枝小矛
      g.strokeStyle = WOOD_D; g.lineWidth = R * 0.13; g.beginPath(); g.moveTo(hx - R * 0.1, hy + R * 0.5); g.lineTo(hx + R * 0.55, hy - R * 1.3); g.stroke();
      shape(g, (g) => { g.beginPath(); g.moveTo(hx + R * 0.55, hy - R * 1.3); g.quadraticCurveTo(hx + R * 0.9, hy - R * 1.5, hx + R * 0.7, hy - R * 1.85); g.quadraticCurveTo(hx + R * 0.4, hy - R * 1.55, hx + R * 0.55, hy - R * 1.3); g.closePath(); }, LEAF, 1.2);
    } else if (body === 'tadpole') { // 蘆葦矛
      g.strokeStyle = '#6aa85a'; g.lineWidth = R * 0.12; g.beginPath(); g.moveTo(hx - R * 0.1, hy + R * 0.5); g.lineTo(hx + R * 0.45, hy - R * 1.3); g.stroke();
      sticker(g, (g) => ell(g, hx + R * 0.52, hy - R * 1.45, R * 0.12, R * 0.3, 0.3), '#8a5a3a', 1.2, 1.5);
    } else { // 玫瑰刺
      sticker(g, (g) => { g.beginPath(); g.moveTo(hx - R * 0.12, hy + R * 0.1); g.lineTo(hx + R * 0.55, hy - R * 1.35); g.lineTo(hx + R * 0.14, hy + R * 0.1); g.closePath(); }, '#e86a7a', 1.3, 1.8);
    }
    hand(g, hx, hy, R, sk);
    // 盾（左手）
    const shieldCol = body === 'grain' ? '#b9c3c8' : body === 'coal' ? '#8a6240' : body === 'tadpole' ? '#7fc77a' : '#ffc4d0';
    sticker(g, (g) => ell(g, lx, ly, R * 0.42, R * 0.46), shieldCol, 1.4, 2);
    if (body === 'grain') { ell(g, lx, ly, R * 0.1, R * 0.1); g.fillStyle = INK; g.fill(); }
    else { g.strokeStyle = 'rgba(61,43,34,0.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(lx, ly - R * 0.38); g.lineTo(lx, ly + R * 0.38); g.stroke(); }
    return;
  }
  if (role === 'ranged') {
    if (body === 'grain') { // 彈弓
      g.strokeStyle = WOOD_D; g.lineWidth = R * 0.12;
      g.beginPath(); g.moveTo(hx, hy + R * 0.4); g.lineTo(hx + R * 0.15, hy - R * 0.2); g.lineTo(hx - R * 0.15, hy - R * 0.75); g.moveTo(hx + R * 0.15, hy - R * 0.2); g.lineTo(hx + R * 0.55, hy - R * 0.7); g.stroke();
      g.strokeStyle = '#e46a5a'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(hx - R * 0.15, hy - R * 0.75); g.quadraticCurveTo(hx - R * 0.2, hy - R * 0.2, hx + R * 0.55, hy - R * 0.7); g.stroke();
      shape(g, (g) => ell(g, hx - R * 0.05, hy - R * 0.35, R * 0.13, R * 0.13), '#f2c46a', 1.1);
    } else if (body === 'coal') { // 舉著松果
      sticker(g, (g) => ell(g, hx + R * 0.1, hy - R * 0.75, R * 0.3, R * 0.4), '#a0703f', 1.3, 1.8);
      g.strokeStyle = 'rgba(61,43,34,0.6)'; g.lineWidth = 1;
      for (let k = -1; k <= 1; k++) { g.beginPath(); g.moveTo(hx + R * (0.1 - 0.25), hy - R * (0.75 + k * 0.2)); g.quadraticCurveTo(hx + R * 0.1, hy - R * (0.6 + k * 0.2), hx + R * 0.35, hy - R * (0.75 + k * 0.2)); g.stroke(); }
      hand(g, hx, hy - R * 0.35, R, sk);
      return;
    } else if (body === 'tadpole') { // 嘴前一顆泡泡
      sticker(g, (g) => ell(g, cx + R * 1.05, cy + R * 0.1, R * 0.32, R * 0.32), 'rgba(200,238,255,0.9)', 1.2, 1.6);
      ell(g, cx + R * 0.95, cy - R * 0.02, R * 0.08, R * 0.08); g.fillStyle = '#fff'; g.fill();
    } else { // 吹箭（蘆葦管）
      sticker(g, (g) => { g.save(); g.translate(cx + R * 0.15, cy + R * 0.3); g.rotate(-0.12); rr(g, 0, -R * 0.09, R * 1.35, R * 0.18, R * 0.08); g.restore(); }, '#b9d98a', 1.2, 1.6);
    }
    hand(g, hx, hy, R, sk);
    return;
  }
  if (role === 'heavy') {
    if (body === 'tadpole') { // 大荷葉盾
      sticker(g, (g) => ell(g, cx + R * 1.05, cy + R * 0.3, R * 0.62, R * 0.85), lin(g, 0, cy - R * 0.7, 0, cy + R * 1.2, [[0, '#9ad87e'], [1, '#55a05a']]), 1.6, 2.4);
      g.strokeStyle = LEAF_D; g.lineWidth = 1;
      for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; g.beginPath(); g.moveTo(cx + R * 1.05, cy + R * 0.3); g.lineTo(cx + R * 1.05 + Math.cos(a) * R * 0.55, cy + R * 0.3 + Math.sin(a) * R * 0.78); g.stroke(); }
      return;
    }
    if (body === 'grain') { // 推著小木板
      sticker(g, (g) => rr(g, hx - R * 0.1, hy - R * 0.55, R * 0.35, R * 1.2, R * 0.08), WOOD, 1.4, 2);
    }
    hand(g, hx, hy, R, sk); hand(g, lx, ly, R, sk);
    return;
  }
  if (role === 'fast') {
    if (body === 'puff') { hand(g, cx + R * 0.7, cy - R * 0.1, R, sk); return; }
    hand(g, hx, hy - R * 0.2, R, sk); hand(g, lx, ly - R * 0.2, R, sk);
  }
  void team;
}

// 畫一個小兵。回傳跟霉霉幫一樣的格式：{ c, w, h, ax, ay }
export function minion(body, role, team = '#38c9b4') {
  const big = role === 'heavy', mount = role === 'fast' && (body === 'grain' || body === 'tadpole');
  const kite = role === 'fast' && body === 'puff';
  const W = big ? 92 : 76, H = big ? 92 : kite ? 96 : 76;
  const [c, g] = cv(W, H);
  const sk = SKIN[body];
  const R = big ? 22 : 14;
  const foot = H - 8;
  const cx = W / 2 + (body === 'tadpole' && role !== 'fast' ? 5 : 0);
  const cy = foot - R * (mount ? 2.05 : 1.08);
  const mood = role === 'heavy' ? 'grr' : role === 'fast' ? 'yay' : role === 'ranged' ? 'o' : role === 'melee' ? 'wobble' : 'wobble';
  gearBack(g, body, role, cx, cy, R, team);
  gearUnder(g, body, role, cx, cy, R);
  if (!mount) feet(g, body, cx, cy, R, sk);
  const path = bodyPath(body, cx, cy, R);
  sticker(g, path, lin(g, 0, cy - R, 0, cy + R, [[0, sk.top], [1, sk.bot]]), big ? 2.6 : 2.1, big ? 4.5 : 3.6);
  bodyDetail(g, body, cx, cy, R);
  if (body === 'coal' && big) {
    // 大炭塊：更多火光
    g.save(); path(g); g.clip();
    g.strokeStyle = '#ffb25a'; g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(cx - R * 0.2, cy + R * 0.95); g.lineTo(cx - R * 0.05, cy + R * 0.6); g.lineTo(cx + R * 0.25, cy + R * 0.55); g.stroke();
    g.restore();
  }
  scarf(g, body, cx, cy, R, team);
  face(g, body, cx, cy, R, mood);
  gearHead(g, body, role, cx, cy, R, team);
  gearFront(g, body, role, cx, cy, R, sk, team);
  return { c, w: W, h: H, ax: W / 2, ay: foot, unit: foot - (cy - R * 1.05) };
}

// 陣營的主堡圖（沙丘鎮用原本的沙漏塔）
export const TEAM_COLORS = ['#38c9b4', '#ff6b5b', '#a77be0', '#f2b33d'];

// ================== 各陣營的主堡 ==================


// 黑熊森林：炭窯小屋（磚造圓頂窯＋煙囪＋木頭堆）
export function kiln() {
  const b = bcv(4, 4, 120); const { g } = b;
  const cx = b.W / 2, by = b.base - 18;
  sticker(g, (g) => ell(g, cx, by, 80, 32), lin(g, 0, by - 32, 0, by + 32, [[0, '#c9b089'], [1, '#a68a62']]));
  // 木頭堆（後）
  for (let i = 0; i < 3; i++) sticker(g, (g) => rr(g, cx + 30 + i * 4, by - 34 - i * 11, 44, 12, 6), '#b98a5a', 1.6, 2);
  for (let i = 0; i < 3; i++) sticker(g, (g) => ell(g, cx + 74 + i * 4, by - 28 - i * 11, 5, 6), '#e8c98c', 1.3, 0);
  // 窯身
  const dome = (g) => { g.beginPath(); g.moveTo(cx - 62, by + 2); g.bezierCurveTo(cx - 66, by - 112, cx + 50, by - 118, cx + 52, by + 2); g.ellipse(cx - 5, by + 2, 57, 14, 0, 0, Math.PI); g.closePath(); };
  sticker(g, dome, lin(g, cx - 60, by - 100, cx + 50, by, [[0, '#c4704f'], [0.6, '#a8553c'], [1, '#7f3d2c']]));
  g.save(); dome(g); g.clip();
  g.strokeStyle = 'rgba(70,30,20,0.35)'; g.lineWidth = 1.2;
  for (let r = 0; r < 7; r++) { const y = by - 8 - r * 14; g.beginPath(); g.moveTo(cx - 70, y); g.quadraticCurveTo(cx - 5, y - 8, cx + 60, y); g.stroke(); for (let k = 0; k < 6; k++) { const x = cx - 55 + k * 20 + (r % 2) * 10; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 13); g.stroke(); } }
  ell(g, cx - 30, by - 78, 18, 7, -0.4); g.fillStyle = 'rgba(255,230,200,0.3)'; g.fill();
  g.restore();
  // 窯口（橘光）
  const mouth = (g) => { g.beginPath(); g.moveTo(cx - 24, by + 8); g.lineTo(cx - 24, by - 14); g.arc(cx - 4, by - 14, 20, Math.PI, 0); g.lineTo(cx + 16, by + 8); g.closePath(); };
  sticker(g, mouth, lin(g, 0, by - 34, 0, by + 8, [[0, '#ffd27a'], [1, '#ff7a3c']]), 2.2, 0);
  ell(g, cx - 4, by - 6, 12, 8); g.fillStyle = 'rgba(255,250,210,0.7)'; g.fill();
  // 煙囪
  sticker(g, (g) => rr(g, cx + 18, by - 132, 20, 40, 4), lin(g, 0, by - 132, 0, by - 92, [[0, '#9a5a42'], [1, '#7a4030']]), 2.2, 3.5);
  sticker(g, (g) => rr(g, cx + 14, by - 138, 28, 9, 3), '#6a3828', 2, 0);
  // 熊掌招牌
  sticker(g, (g) => rr(g, cx - 82, by - 66, 30, 26, 6), '#e8c98c', 1.8, 3);
  g.fillStyle = INK; ell(g, cx - 67, by - 50, 6, 5); g.fill();
  for (const [dx, dy] of [[-6, -9], [-2, -12], [3, -12], [7, -9]]) { ell(g, cx - 67 + dx, by - 50 + dy, 2, 2.3); g.fill(); }
  g.strokeStyle = WOOD_D; g.lineWidth = 3; g.beginPath(); g.moveTo(cx - 67, by - 40); g.lineTo(cx - 67, by + 4); g.stroke();
  return { ...b, ax: b.W / 2, ay: b.base, smoke: [cx + 28, by - 140] };
}

// 荷花池：荷葉亭（木平台＋大荷葉屋頂＋荷花）
export function pavilion() {
  const b = bcv(4, 4, 140); const { g } = b;
  const cx = b.W / 2, by = b.base - 18;
  // 小水池
  sticker(g, (g) => ell(g, cx, by, 82, 32), lin(g, 0, by - 32, 0, by + 32, [[0, '#8fd3e8'], [1, '#4aa3b8']]));
  g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 1.5;
  for (const [x, y] of [[-50, 8], [40, 14], [-10, 22]]) { g.beginPath(); g.moveTo(cx + x - 8, by + y); g.quadraticCurveTo(cx + x, by + y - 3, cx + x + 8, by + y); g.stroke(); }
  for (const [x, y, r] of [[-62, -2, 9], [58, 4, 8], [28, 22, 7]]) { sticker(g, (g) => { g.beginPath(); g.moveTo(cx + x, by + y); g.arc(cx + x, by + y, r, 0.3, Math.PI * 2 - 0.1); g.closePath(); }, '#7fc77a', 1.4, 0); }
  // 木平台
  sticker(g, (g) => ell(g, cx, by - 10, 60, 20), lin(g, 0, by - 30, 0, by + 10, [[0, '#e2b77e'], [1, '#b98a5a']]));
  g.strokeStyle = 'rgba(100,60,30,0.35)'; g.lineWidth = 1;
  for (let k = -4; k <= 4; k++) { g.beginPath(); g.moveTo(cx + k * 13, by - 28 + Math.abs(k)); g.lineTo(cx + k * 13, by + 8 - Math.abs(k)); g.stroke(); }
  // 柱子
  for (const x of [-46, -16, 16, 46]) sticker(g, (g) => rr(g, cx + x - 4, by - 92, 8, 82 - Math.abs(x) * 0.1, 3), '#b98a5a', 1.8, 2.5);
  // 欄杆
  g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.moveTo(cx - 50, by - 34); g.quadraticCurveTo(cx, by - 26, cx + 50, by - 34); g.stroke();
  // 荷葉屋頂（往上捲一點的大圓葉）
  const leaf = (g) => { g.beginPath(); g.moveTo(cx - 78, by - 96); g.bezierCurveTo(cx - 70, by - 140, cx + 70, by - 140, cx + 78, by - 96); g.bezierCurveTo(cx + 40, by - 80, cx - 40, by - 80, cx - 78, by - 96); g.closePath(); };
  sticker(g, leaf, lin(g, 0, by - 135, 0, by - 82, [[0, '#a8e08a'], [1, '#4f9a5a']]));
  g.strokeStyle = 'rgba(40,90,50,0.5)'; g.lineWidth = 1.4;
  for (let k = -3; k <= 3; k++) { g.beginPath(); g.moveTo(cx, by - 112); g.quadraticCurveTo(cx + k * 14, by - 100, cx + k * 24, by - 88 + Math.abs(k) * -1.5); g.stroke(); }
  g.beginPath(); for (let k = -3; k <= 3; k++) { g.moveTo(cx, by - 112); g.lineTo(cx + k * 22, by - 132 + Math.abs(k) * 4); } g.stroke();
  // 荷花
  const fx = cx, fy = by - 128;
  for (const [a, r] of [[-0.9, 14], [0.9, 14], [-0.45, 16], [0.45, 16], [0, 17]]) sticker(g, (g) => { g.save(); g.translate(fx, fy); g.rotate(a); g.beginPath(); g.moveTo(0, 4); g.quadraticCurveTo(-7, -r * 0.5, 0, -r); g.quadraticCurveTo(7, -r * 0.5, 0, 4); g.closePath(); g.restore(); }, lin(g, 0, fy - 17, 0, fy + 4, [[0, '#ffd0dc'], [1, '#f07a9a']]), 1.6, 2.4);
  ell(g, fx, fy - 4, 4, 3); g.fillStyle = '#ffe27a'; g.fill();
  return { ...b, ax: b.W / 2, ay: b.base };
}

// 風之山谷：風車塔（白石塔＋藍屋頂；扇葉在畫面上另外轉）
export function windmill() {
  const b = bcv(4, 4, 160); const { g } = b;
  const cx = b.W / 2, by = b.base - 18;
  sticker(g, (g) => ell(g, cx, by, 76, 30), lin(g, 0, by - 30, 0, by + 30, [[0, '#d8e6b0'], [1, '#a9c27a']]));
  const body = (g) => { g.beginPath(); g.moveTo(cx - 44, by); g.lineTo(cx - 30, by - 124); g.lineTo(cx + 30, by - 124); g.lineTo(cx + 44, by); g.ellipse(cx, by, 44, 14, 0, 0, Math.PI); g.closePath(); };
  sticker(g, body, lin(g, cx - 44, 0, cx + 44, 0, [[0, '#ffffff'], [0.6, '#eef2f2'], [1, '#c9d4d8']]));
  g.strokeStyle = 'rgba(90,110,120,0.3)'; g.lineWidth = 1.1;
  for (let r = 0; r < 7; r++) { const y = by - 12 - r * 17; g.beginPath(); g.moveTo(cx - 43 + r * 2, y); g.quadraticCurveTo(cx, y + 5, cx + 43 - r * 2, y); g.stroke(); }
  sticker(g, (g) => { g.beginPath(); g.moveTo(cx - 13, by + 11); g.lineTo(cx - 13, by - 12); g.arc(cx, by - 12, 13, Math.PI, 0); g.lineTo(cx + 13, by + 11); g.closePath(); }, '#5b8fd6', 2.2, 0);
  for (const y of [by - 58, by - 92]) { sticker(g, (g) => rr(g, cx - 6, y - 9, 12, 18, 6), '#ffe9a0', 1.8, 0); }
  // 屋頂
  const roof = (g) => { g.beginPath(); g.moveTo(cx - 40, by - 120); g.quadraticCurveTo(cx - 30, by - 162, cx, by - 170); g.quadraticCurveTo(cx + 30, by - 162, cx + 40, by - 120); g.quadraticCurveTo(cx, by - 112, cx - 40, by - 120); g.closePath(); };
  sticker(g, roof, lin(g, 0, by - 170, 0, by - 115, [[0, '#8ab8f0'], [1, '#3f6fb8']]));
  ell(g, cx - 14, by - 148, 8, 4, -0.5); g.fillStyle = 'rgba(255,255,255,0.5)'; g.fill();
  // 小藍鵲羽毛風向標
  g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.moveTo(cx, by - 170); g.lineTo(cx, by - 186); g.stroke();
  sticker(g, (g) => { g.beginPath(); g.moveTo(cx, by - 186); g.quadraticCurveTo(cx + 18, by - 190, cx + 24, by - 182); g.quadraticCurveTo(cx + 12, by - 178, cx, by - 180); g.closePath(); }, '#5b8fd6', 1.5, 2);
  return { ...b, ax: b.W / 2, ay: b.base, hub: [cx, by - 108] };
}

// 風車扇葉（每格畫，會轉）
export function drawBlades(g, x, y, s, t) {
  g.save(); g.translate(x, y); g.rotate(t * 0.9); g.lineJoin = 'round';
  for (let i = 0; i < 4; i++) {
    g.save(); g.rotate(i * Math.PI / 2);
    g.beginPath(); g.moveTo(-4 * s, 0); g.lineTo(-3 * s, -68 * s); g.lineTo(16 * s, -64 * s); g.lineTo(10 * s, -8 * s); g.closePath();
    g.fillStyle = 'rgba(255,250,240,0.95)'; g.fill(); g.strokeStyle = INK; g.lineWidth = 2; g.stroke();
    g.strokeStyle = 'rgba(61,43,34,0.35)'; g.lineWidth = 1;
    for (let k = 1; k < 5; k++) { g.beginPath(); g.moveTo(-3.5 * s, -k * 13 * s); g.lineTo(13 * s, -k * 12.5 * s); g.stroke(); }
    g.restore();
  }
  g.beginPath(); g.arc(0, 0, 7 * s, 0, Math.PI * 2); g.fillStyle = '#e46a5a'; g.fill(); g.strokeStyle = INK; g.lineWidth = 2; g.stroke();
  g.restore();
}

// 建築上插的隊伍小旗
export function drawBanner(g, x, y, color, t) {
  g.save(); g.lineJoin = 'round';
  g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 26); g.stroke();
  const w = Math.sin(t * 3 + x) * 2;
  g.beginPath(); g.moveTo(x, y - 26); g.quadraticCurveTo(x + 9, y - 28 + w, x + 17, y - 22 + w); g.quadraticCurveTo(x + 9, y - 17 + w * 0.5, x, y - 15); g.closePath();
  g.fillStyle = color; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.6; g.stroke();
  g.restore();
}
