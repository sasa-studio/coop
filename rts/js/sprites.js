// 手繪風造型：建築、資源、霉霉幫。全部用程式畫，跟角色貼圖同一套規則：
// 粗深色外框、白色貼紙描邊、平塗上色＋一點點亮面。畫一次存起來，之後只貼圖。
export const INK = '#3d2b22';
export const S = 2.5; // 超取樣倍率

export function cv(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * S); c.height = Math.ceil(h * S);
  const g = c.getContext('2d');
  g.scale(S, S); g.lineJoin = 'round'; g.lineCap = 'round';
  return [c, g];
}

// 貼紙三層：白描邊 → 上色 → 深色外框
export function sticker(g, path, fill, ink = 2.4, white = 5) {
  g.save();
  path(g); g.strokeStyle = '#fffaf0'; g.lineWidth = white + ink; g.stroke();
  path(g); g.fillStyle = fill; g.fill();
  path(g); g.strokeStyle = INK; g.lineWidth = ink; g.stroke();
  g.restore();
}
export function shape(g, path, fill, ink = 2.2) {
  path(g); g.fillStyle = fill; g.fill();
  if (ink) { path(g); g.strokeStyle = INK; g.lineWidth = ink; g.stroke(); }
}
export function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
export function ell(g, x, y, rx, ry, rot = 0) { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); }
export function lin(g, x0, y0, x1, y1, stops) { const gr = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, c]) => gr.addColorStop(o, c)); return gr; }
export function eyes(g, x, y, sep, r = 2.6, look = 0) {
  for (const s of [-1, 1]) {
    ell(g, x + s * sep, y, r, r * 1.2); g.fillStyle = INK; g.fill();
    ell(g, x + s * sep - r * 0.3 + look, y - r * 0.45, r * 0.38, r * 0.38); g.fillStyle = '#fff'; g.fill();
  }
}
export function blush(g, x, y, sep, c = 'rgba(255,140,150,0.55)') {
  for (const s of [-1, 1]) { ell(g, x + s * sep, y, 3, 1.8); g.fillStyle = c; g.fill(); }
}

// ================== 霉霉幫 ==================
function blob() {
  const W = 56, H = 52; const [c, g] = cv(W, H);
  const body = (g) => {
    g.beginPath();
    g.moveTo(8, 42);
    g.bezierCurveTo(2, 30, 10, 8, 28, 7);
    g.bezierCurveTo(46, 6, 54, 28, 48, 42);
    g.bezierCurveTo(46, 47, 41, 46, 39, 44);
    g.bezierCurveTo(37, 48, 31, 48, 29, 44);
    g.bezierCurveTo(26, 48, 20, 48, 18, 44);
    g.bezierCurveTo(15, 47, 9, 47, 8, 42);
    g.closePath();
  };
  sticker(g, body, lin(g, 0, 6, 0, 46, [[0, '#a7d9ae'], [1, '#5f9f86']]));
  // 黴斑
  g.fillStyle = 'rgba(46,92,74,0.35)';
  for (const [x, y, r] of [[16, 20, 3], [38, 16, 2.4], [42, 30, 3.2], [20, 34, 2], [31, 12, 1.6]]) { ell(g, x, y, r, r * 0.8); g.fill(); }
  // 亮面
  ell(g, 19, 15, 6, 3.2, -0.5); g.fillStyle = 'rgba(255,255,255,0.55)'; g.fill();
  // 壞壞眉
  g.strokeStyle = INK; g.lineWidth = 2;
  g.beginPath(); g.moveTo(19, 21); g.lineTo(25, 23.5); g.moveTo(37, 21); g.lineTo(31, 23.5); g.stroke();
  eyes(g, 28, 28, 6, 2.6);
  g.beginPath(); g.moveTo(24, 35); g.quadraticCurveTo(28, 38, 33, 34.5); g.stroke();
  blush(g, 28, 33, 11, 'rgba(60,120,95,0.45)');
  return { c, w: W, h: H, ax: W / 2, ay: 44 };
}

function shroom() {
  const W = 52, H = 58; const [c, g] = cv(W, H);
  const stem = (g) => { g.beginPath(); g.moveTo(17, 30); g.bezierCurveTo(14, 44, 15, 50, 26, 50); g.bezierCurveTo(37, 50, 38, 44, 35, 30); g.closePath(); };
  const cap = (g) => { g.beginPath(); g.moveTo(4, 30); g.bezierCurveTo(2, 12, 16, 4, 26, 4); g.bezierCurveTo(38, 4, 51, 12, 48, 30); g.bezierCurveTo(40, 35, 12, 35, 4, 30); g.closePath(); };
  sticker(g, stem, lin(g, 0, 30, 0, 50, [[0, '#fff3dd'], [1, '#e8d2ae']]));
  sticker(g, cap, lin(g, 0, 4, 0, 34, [[0, '#cfa6ea'], [1, '#8f67b8']]));
  g.fillStyle = '#fbefff';
  for (const [x, y, r] of [[15, 15, 3.6], [30, 10, 2.8], [39, 20, 3.4], [24, 24, 2.2], [9, 24, 1.8]]) { ell(g, x, y, r, r * 0.85); g.fill(); g.strokeStyle = 'rgba(61,43,34,0.35)'; g.lineWidth = 1; g.stroke(); }
  eyes(g, 26, 39, 5, 2.2);
  g.strokeStyle = INK; g.lineWidth = 1.8; g.beginPath(); g.arc(26, 43.5, 2.6, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
  // 小腳
  for (const x of [20, 32]) { ell(g, x, 51, 4, 2.4); g.fillStyle = '#e8d2ae'; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.6; g.stroke(); }
  return { c, w: W, h: H, ax: W / 2, ay: 51 };
}

function golem() {
  const W = 78, H = 74; const [c, g] = cv(W, H);
  const body = (g) => {
    g.beginPath();
    g.moveTo(12, 62);
    g.bezierCurveTo(2, 46, 6, 14, 30, 9);
    g.bezierCurveTo(40, 4, 50, 6, 56, 12);
    g.bezierCurveTo(74, 22, 76, 50, 66, 62);
    g.bezierCurveTo(60, 68, 52, 66, 48, 63);
    g.bezierCurveTo(44, 68, 34, 68, 30, 63);
    g.bezierCurveTo(24, 68, 14, 67, 12, 62);
    g.closePath();
  };
  sticker(g, body, lin(g, 0, 6, 0, 66, [[0, '#a7835f'], [1, '#6b4d36']]), 2.8, 5.5);
  // 泥巴塊與小草
  g.fillStyle = 'rgba(70,45,28,0.4)';
  for (const [x, y, r] of [[20, 30, 5], [55, 24, 4], [58, 46, 5.5], [24, 50, 4]]) { ell(g, x, y, r, r * 0.7); g.fill(); }
  g.strokeStyle = '#6f9e5c'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(36, 9); g.quadraticCurveTo(34, 2, 30, 1); g.moveTo(39, 8); g.quadraticCurveTo(41, 1, 45, 0); g.stroke();
  ell(g, 28, 18, 8, 3.6, -0.4); g.fillStyle = 'rgba(255,240,210,0.35)'; g.fill();
  // 眉頭很重
  g.fillStyle = INK; rr(g, 24, 28, 12, 4, 2); g.fill(); rr(g, 43, 28, 12, 4, 2); g.fill();
  for (const x of [30, 49]) { ell(g, x, 36, 3.4, 3.8); g.fillStyle = '#d9f5e4'; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.6; g.stroke(); ell(g, x + 0.5, 36.5, 1.6, 1.9); g.fillStyle = INK; g.fill(); }
  g.strokeStyle = INK; g.lineWidth = 2.2; g.beginPath(); g.moveTo(33, 47); g.quadraticCurveTo(40, 44, 47, 47); g.stroke();
  // 滴下來的泥
  g.fillStyle = '#6b4d36';
  for (const [x, y] of [[16, 52], [64, 40]]) { g.beginPath(); g.moveTo(x - 2.5, y); g.quadraticCurveTo(x, y + 9, x + 2.5, y); g.fill(); }
  return { c, w: W, h: H, ax: W / 2, ay: 64 };
}

// ================== 資源 ==================
function palm(v) {
  const W = 104, H = 118; const [c, g] = cv(W, H);
  const lean = (v - 0.5) * 14;
  const bx = 52, by = 110, tx = 52 + lean, ty = 42;
  const trunk = (g) => { g.beginPath(); g.moveTo(bx - 6.5, by); g.quadraticCurveTo(bx - 4 + lean * 0.3, 76, tx - 3.5, ty); g.lineTo(tx + 3.5, ty); g.quadraticCurveTo(bx + 4 + lean * 0.3, 76, bx + 6.5, by); g.closePath(); };
  sticker(g, trunk, lin(g, bx - 6, 0, bx + 6, 0, [[0, '#c29462'], [1, '#8a6240']]), 2.2, 4);
  g.strokeStyle = 'rgba(61,43,34,0.45)'; g.lineWidth = 1.3;
  for (let i = 1; i < 8; i++) { const t = i / 8; const x = bx + (tx - bx) * t, y = by + (ty - by) * t; g.beginPath(); g.moveTo(x - 5.5 + t * 1.5, y + 1.5); g.quadraticCurveTo(x, y - 1.5, x + 5.5 - t * 1.5, y + 1.5); g.stroke(); }
  // 葉子：沿彎曲的中脈長出來，邊緣有鋸齒
  const hue = v * 16;
  const leafPath = (ang, L, droop, lift, wid) => {
    const dx = Math.cos(ang), dy = Math.sin(ang) * 0.55;
    const P = (t) => [tx + dx * L * t, ty + dy * L * t - lift * Math.sin(Math.PI * t * 0.9) + droop * t * t];
    const n = 14, left = [], right = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, [x, y] = P(t), [x2, y2] = P(Math.min(1, t + 0.02));
      let nx = -(y2 - y), ny = x2 - x; const d = Math.hypot(nx, ny) || 1; nx /= d; ny /= d;
      const w = wid * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.05)), 0.7) * (1 - t * 0.35);
      const notch = i % 2 ? 0.55 : 1;
      left.push([x + nx * w * notch, y + ny * w * notch]); right.push([x - nx * w, y - ny * w]);
    }
    return { path: (g) => { g.beginPath(); g.moveTo(tx, ty); for (const [x, y] of left) g.lineTo(x, y); for (let i = right.length - 1; i >= 0; i--) g.lineTo(...right[i]); g.closePath(); }, P };
  };
  const leaves = [
    [-1.57, 26, 4, 14, 6, 0], [-2.35, 34, 18, 12, 7, 0], [-0.8, 34, 18, 12, 7, 0],
    [3.0, 40, 30, 10, 8, 1], [0.14, 40, 30, 10, 8, 1], [2.3, 34, 32, 4, 7.5, 1], [0.85, 34, 32, 4, 7.5, 1], [1.57, 22, 26, 0, 7, 1],
  ];
  for (const [ang, L, droop, lift, wid, front] of leaves) {
    const lf = leafPath(ang, L, droop, lift, wid);
    const col = front ? lin(g, tx, ty - 14, tx, ty + 34, [[0, `hsl(${92 + hue}, 56%, 56%)`], [1, `hsl(${112 + hue}, 46%, 36%)`]]) : `hsl(${112 + hue}, 40%, 36%)`;
    sticker(g, lf.path, col, 1.9, 3.4);
    g.strokeStyle = front ? 'rgba(40,80,35,0.45)' : 'rgba(20,50,20,0.4)'; g.lineWidth = 1.1;
    g.beginPath(); g.moveTo(tx, ty); for (let i = 1; i <= 10; i++) g.lineTo(...lf.P(i / 10 * 0.92)); g.stroke();
  }
  for (const [dx, dy] of [[-4, 4], [3.5, 5], [0, 8]]) { ell(g, tx + dx, ty + dy, 3.8, 3.6); g.fillStyle = '#7a5232'; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.5; g.stroke(); ell(g, tx + dx - 1, ty + dy - 1.2, 1.1, 0.9); g.fillStyle = 'rgba(255,230,190,0.6)'; g.fill(); }
  return { c, w: W, h: H, ax: 52, ay: 108 };
}

function cactus(fruits) {
  const W = 58, H = 56; const [c, g] = cv(W, H);
  const pads = [[29, 34, 11, 14, 0], [17, 38, 8, 10, -0.5], [41, 37, 8, 11, 0.45], [26, 19, 7, 9, -0.25], [36, 22, 6, 8, 0.35]];
  for (const [x, y, rx, ry, rot] of pads) {
    sticker(g, (g) => ell(g, x, y, rx, ry, rot), lin(g, x - rx, y - ry, x + rx, y + ry, [[0, '#9ccf7a'], [1, '#5e9a52']]), 2, 3.5);
    g.fillStyle = 'rgba(255,255,230,0.8)';
    for (let k = 0; k < 4; k++) { const a = k * 1.7 + x; ell(g, x + Math.cos(a) * rx * 0.5, y + Math.sin(a) * ry * 0.5, 0.9, 0.9); g.fill(); }
  }
  const spots = [[22, 12], [33, 14], [40, 16], [12, 30], [46, 29], [20, 26], [31, 23]];
  for (let i = 0; i < Math.min(fruits, spots.length); i++) {
    const [x, y] = spots[i];
    sticker(g, (g) => ell(g, x, y, 3.6, 4.2), lin(g, 0, y - 4, 0, y + 4, [[0, '#ff7a8a'], [1, '#d23c5a']]), 1.6, 2.5);
    ell(g, x - 1.2, y - 1.6, 1.1, 0.9); g.fillStyle = 'rgba(255,255,255,0.75)'; g.fill();
  }
  return { c, w: W, h: H, ax: 29, ay: 48 };
}

function dune(k) {
  const W = 66, H = 46; const [c, g] = cv(W, H);
  const s = 0.62 + 0.38 * k;
  g.translate(33, 40); g.scale(s, s);
  const mound = (g) => { g.beginPath(); g.moveTo(-30, 2); g.bezierCurveTo(-26, -18, -8, -30, 2, -30); g.bezierCurveTo(16, -30, 30, -14, 30, 2); g.quadraticCurveTo(0, 7, -30, 2); g.closePath(); };
  sticker(g, mound, lin(g, 0, -30, 0, 4, [[0, '#ffe39a'], [0.55, '#f2bd4e'], [1, '#d99b2e']]), 2.2, 4);
  g.strokeStyle = 'rgba(255,250,220,0.85)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(-14, -16); g.quadraticCurveTo(-4, -24, 6, -22); g.stroke();
  g.strokeStyle = 'rgba(160,100,30,0.35)'; g.lineWidth = 1.4;
  g.beginPath(); g.moveTo(-18, -4); g.quadraticCurveTo(0, -10, 18, -5); g.moveTo(-10, -12); g.quadraticCurveTo(4, -17, 14, -13); g.stroke();
  // 星砂亮點
  g.fillStyle = '#fff';
  for (const [x, y, r] of [[-8, -20, 2.2], [12, -14, 1.6], [-18, -6, 1.3], [5, -6, 1.8]]) {
    g.beginPath(); g.moveTo(x, y - r * 2); g.lineTo(x + r * 0.5, y - r * 0.5); g.lineTo(x + r * 2, y); g.lineTo(x + r * 0.5, y + r * 0.5); g.lineTo(x, y + r * 2); g.lineTo(x - r * 0.5, y + r * 0.5); g.lineTo(x - r * 2, y); g.lineTo(x - r * 0.5, y - r * 0.5); g.closePath(); g.fill();
  }
  return { c, w: W, h: H, ax: 33, ay: 40 };
}

// ================== 建築 ==================
// 建築圖：寬 = 佔地寬，往上長高。ax/ay 是佔地底邊中心。
export function bcv(wT, hT, up, T = 40) {
  const W = wT * T + 16, H = hT * T + up;
  const [c, g] = cv(W, H + 20); // 底下多留一點，圓形平台的下緣才不會被切平
  return { c, g, W, H, ox: 8, base: H - 4 };
}

function tower() {
  const b = bcv(4, 4, 150); const { g } = b;
  const cx = b.W / 2, by = b.base - 18;
  // 平台
  sticker(g, (g) => ell(g, cx, by, 78, 34), lin(g, 0, by - 34, 0, by + 34, [[0, '#f3dcaa'], [1, '#d7b276']]));
  g.strokeStyle = 'rgba(61,43,34,0.25)'; g.lineWidth = 1.2;
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.beginPath(); g.moveTo(cx + Math.cos(a) * 52, by + Math.sin(a) * 22); g.lineTo(cx + Math.cos(a) * 76, by + Math.sin(a) * 32); g.stroke(); }
  // 塔身
  const body = (g) => { g.beginPath(); g.moveTo(cx - 46, by); g.lineTo(cx - 40, by - 112); g.lineTo(cx + 40, by - 112); g.lineTo(cx + 46, by); g.ellipse(cx, by, 46, 16, 0, 0, Math.PI); g.closePath(); };
  sticker(g, body, lin(g, cx - 46, 0, cx + 46, 0, [[0, '#f6e2b4'], [0.6, '#eccb8c'], [1, '#c99d63']]));
  // 磚縫
  g.strokeStyle = 'rgba(140,95,50,0.35)'; g.lineWidth = 1.1;
  for (let r = 0; r < 6; r++) { const y = by - 14 - r * 17; g.beginPath(); g.moveTo(cx - 44 + r, y); g.quadraticCurveTo(cx, y + 6, cx + 44 - r, y); g.stroke(); for (let k = 0; k < 4; k++) { const x = cx - 30 + k * 20 + (r % 2) * 10; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 15); g.stroke(); } }
  // 門
  sticker(g, (g) => { g.beginPath(); g.moveTo(cx - 15, by + 12); g.lineTo(cx - 15, by - 14); g.arc(cx, by - 14, 15, Math.PI, 0); g.lineTo(cx + 15, by + 12); g.closePath(); }, lin(g, 0, by - 30, 0, by + 12, [[0, '#8b5d3b'], [1, '#6a4329']]), 2.2, 0);
  g.strokeStyle = 'rgba(255,220,160,0.4)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(cx, by - 28); g.lineTo(cx, by + 10); g.stroke();
  // 窗
  for (const [x, y] of [[cx - 24, by - 62], [cx + 24, by - 62]]) { sticker(g, (g) => { rr(g, x - 7, y - 10, 14, 20, 7); }, '#5ab7c8', 2, 0); ell(g, x - 2, y - 4, 2, 3); g.fillStyle = 'rgba(255,255,255,0.7)'; g.fill(); }
  // 屋簷
  const eave = (g) => { g.beginPath(); g.ellipse(cx, by - 112, 54, 15, 0, 0, Math.PI * 2); };
  sticker(g, eave, '#57a7a0');
  // 圓頂
  const dome = (g) => { g.beginPath(); g.moveTo(cx - 46, by - 114); g.bezierCurveTo(cx - 44, by - 150, cx + 44, by - 150, cx + 46, by - 114); g.ellipse(cx, by - 114, 46, 12, 0, 0, Math.PI); g.closePath(); };
  sticker(g, dome, lin(g, 0, by - 150, 0, by - 110, [[0, '#7fd0c4'], [1, '#3f8f8a']]));
  g.strokeStyle = 'rgba(30,80,75,0.4)'; g.lineWidth = 1.3;
  for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(cx + k * 17, by - 106); g.quadraticCurveTo(cx + k * 9, by - 135, cx + k * 2, by - 141); g.stroke(); }
  ell(g, cx - 18, by - 132, 10, 4, -0.3); g.fillStyle = 'rgba(255,255,255,0.45)'; g.fill();
  return { ...b, ax: b.W / 2, ay: b.base, top: by - 141 };
}

// 沙漏塔頂上的沙漏（會動，單獨畫）
export function drawHourglass(g, x, y, s, t, level = null) {
  g.save(); g.translate(x, y); g.scale(s, s);
  const lv = level ?? (0.5 + 0.5 * Math.sin(t * 0.4));
  // 框
  g.lineJoin = 'round'; g.lineCap = 'round';
  g.fillStyle = '#c98f3a'; g.strokeStyle = INK; g.lineWidth = 2;
  rr(g, -15, -44, 30, 6, 3); g.fill(); g.stroke();
  rr(g, -15, -2, 30, 6, 3); g.fill(); g.stroke();
  // 玻璃
  const glass = () => { g.beginPath(); g.moveTo(-11, -38); g.bezierCurveTo(-11, -26, -2, -24, -1.5, -20); g.bezierCurveTo(-2, -16, -11, -14, -11, -2); g.lineTo(11, -2); g.bezierCurveTo(11, -14, 2, -16, 1.5, -20); g.bezierCurveTo(2, -24, 11, -26, 11, -38); g.closePath(); };
  glass(); g.fillStyle = 'rgba(220,245,255,0.7)'; g.fill();
  g.save(); glass(); g.clip();
  g.fillStyle = '#f2bd4e';
  const top = -38 + (1 - lv) * 16; g.fillRect(-12, top, 24, -22 - top + 2 > 0 ? -22 - top + 2 : 0);
  const bot = -2 - lv * 14; g.beginPath(); g.moveTo(-12, -2); g.lineTo(-12, bot + 4); g.quadraticCurveTo(0, bot - 3, 12, bot + 4); g.lineTo(12, -2); g.closePath(); g.fill();
  g.fillRect(-0.8, -21, 1.6, 19); // 沙流
  g.restore();
  glass(); g.strokeStyle = INK; g.lineWidth = 2; g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-7, -34); g.quadraticCurveTo(-7, -28, -3, -25); g.stroke();
  // 柱
  g.fillStyle = '#c98f3a'; for (const sx of [-14, 12]) { rr(g, sx, -39, 2.4, 37, 1); g.fill(); g.stroke(); }
  g.restore();
}

function house() {
  const b = bcv(2, 2, 46); const { g } = b;
  const cx = b.W / 2, by = b.base - 12;
  sticker(g, (g) => ell(g, cx, by, 42, 16), '#e2c48d', 2, 3);
  const dome = (g) => { g.beginPath(); g.moveTo(cx - 36, by); g.bezierCurveTo(cx - 38, by - 66, cx + 38, by - 66, cx + 36, by); g.ellipse(cx, by, 36, 11, 0, 0, Math.PI); g.closePath(); };
  sticker(g, dome, lin(g, cx - 36, by - 56, cx + 36, by, [[0, '#fbe8c0'], [0.6, '#f0d099'], [1, '#d2a96d']]));
  g.strokeStyle = 'rgba(160,110,60,0.3)'; g.lineWidth = 1.2;
  g.beginPath(); g.moveTo(cx - 34, by - 18); g.quadraticCurveTo(cx, by - 12, cx + 34, by - 18); g.moveTo(cx - 28, by - 36); g.quadraticCurveTo(cx, by - 31, cx + 28, by - 36); g.stroke();
  sticker(g, (g) => { g.beginPath(); g.moveTo(cx - 10, by + 9); g.lineTo(cx - 10, by - 10); g.arc(cx, by - 10, 10, Math.PI, 0); g.lineTo(cx + 10, by + 9); g.closePath(); }, '#7b5234', 2, 0);
  ell(g, cx + 5, by - 2, 1.4, 1.4); g.fillStyle = '#f2bd4e'; g.fill();
  // 圓窗
  sticker(g, (g) => ell(g, cx + 22, by - 26, 5.5, 5.5), '#5ab7c8', 1.8, 0);
  ell(g, cx - 16, by - 40, 8, 4, -0.4); g.fillStyle = 'rgba(255,255,255,0.5)'; g.fill();
  // 小盆栽
  sticker(g, (g) => rr(g, cx - 32, by - 2, 9, 8, 2), '#c8784a', 1.6, 2);
  sticker(g, (g) => ell(g, cx - 27.5, by - 7, 3.5, 5), '#7fbf6a', 1.6, 2);
  return { ...b, ax: b.W / 2, ay: b.base };
}

function barracks() {
  const b = bcv(3, 3, 70); const { g } = b;
  const cx = b.W / 2, by = b.base - 10;
  // 圍牆
  const wall = (g) => { rr(g, cx - 60, by - 52, 120, 56, 10); };
  sticker(g, wall, lin(g, 0, by - 52, 0, by, [[0, '#f3d9a6'], [1, '#d3ab70']]));
  g.strokeStyle = 'rgba(140,95,50,0.3)'; g.lineWidth = 1.1;
  for (let r = 0; r < 3; r++) { g.beginPath(); g.moveTo(cx - 58, by - 12 - r * 14); g.lineTo(cx + 58, by - 12 - r * 14); g.stroke(); }
  // 條紋帳篷頂
  const roof = (g) => { g.beginPath(); g.moveTo(cx - 66, by - 46); g.lineTo(cx, by - 96); g.lineTo(cx + 66, by - 46); g.quadraticCurveTo(cx, by - 36, cx - 66, by - 46); g.closePath(); };
  sticker(g, roof, '#fff2dc');
  g.save(); roof(g); g.clip();
  g.fillStyle = '#e46a5a';
  for (let k = -4; k <= 4; k += 2) { g.beginPath(); g.moveTo(cx, by - 98); g.lineTo(cx + k * 15, by - 40); g.lineTo(cx + (k + 1) * 15, by - 40); g.closePath(); g.fill(); }
  g.restore();
  roof(g); g.strokeStyle = INK; g.lineWidth = 2.4; g.stroke();
  // 簾邊
  g.fillStyle = '#e46a5a';
  for (let k = 0; k < 9; k++) { const x = cx - 60 + k * 15; g.beginPath(); g.arc(x + 7.5, by - 44 + Math.abs(k - 4) * 0.6, 6, 0, Math.PI); g.fill(); g.strokeStyle = INK; g.lineWidth = 1.5; g.stroke(); }
  // 旗子
  g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.moveTo(cx, by - 96); g.lineTo(cx, by - 116); g.stroke();
  sticker(g, (g) => { g.beginPath(); g.moveTo(cx, by - 116); g.quadraticCurveTo(cx + 12, by - 118, cx + 20, by - 111); g.quadraticCurveTo(cx + 12, by - 106, cx, by - 106); g.closePath(); }, '#57a7a0', 1.8, 2.5);
  // 門口與木人樁
  sticker(g, (g) => rr(g, cx - 13, by - 26, 26, 30, 4), '#7b5234', 2, 0);
  sticker(g, (g) => rr(g, cx + 34, by - 22, 7, 22, 3), '#b98a5a', 1.6, 2.5);
  sticker(g, (g) => ell(g, cx + 37.5, by - 26, 6, 6), '#e8c98c', 1.6, 2.5);
  sticker(g, (g) => rr(g, cx + 27, by - 18, 21, 4, 2), '#b98a5a', 1.4, 2);
  return { ...b, ax: b.W / 2, ay: b.base };
}

function storage() {
  const b = bcv(2, 2, 46); const { g } = b;
  const cx = b.W / 2, by = b.base - 8;
  sticker(g, (g) => rr(g, cx - 34, by - 42, 68, 46, 6), lin(g, 0, by - 42, 0, by, [[0, '#c99a66'], [1, '#9b6f45']]));
  g.strokeStyle = 'rgba(61,43,34,0.35)'; g.lineWidth = 1.2;
  for (let k = 1; k < 5; k++) { g.beginPath(); g.moveTo(cx - 34 + k * 13.6, by - 40); g.lineTo(cx - 34 + k * 13.6, by + 2); g.stroke(); }
  sticker(g, (g) => { g.beginPath(); g.moveTo(cx - 42, by - 38); g.lineTo(cx, by - 66); g.lineTo(cx + 42, by - 38); g.closePath(); }, lin(g, 0, by - 66, 0, by - 38, [[0, '#e8785e'], [1, '#c4563f']]));
  sticker(g, (g) => rr(g, cx - 12, by - 24, 24, 28, 3), '#6a4329', 2, 0);
  g.strokeStyle = '#c99a66'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx - 10, by - 22); g.lineTo(cx + 10, by + 2); g.moveTo(cx + 10, by - 22); g.lineTo(cx - 10, by + 2); g.stroke();
  // 箱子、麻袋、木桶
  sticker(g, (g) => rr(g, cx + 22, by - 10, 16, 14, 2), '#d6a86c', 1.8, 3);
  g.strokeStyle = 'rgba(61,43,34,0.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(cx + 22, by - 3); g.lineTo(cx + 38, by - 3); g.stroke();
  sticker(g, (g) => { g.beginPath(); g.moveTo(cx - 40, by + 4); g.quadraticCurveTo(cx - 42, by - 14, cx - 32, by - 14); g.quadraticCurveTo(cx - 22, by - 14, cx - 24, by + 4); g.closePath(); }, '#efd9a6', 1.8, 3);
  return { ...b, ax: b.W / 2, ay: b.base };
}

function farm() {
  const b = bcv(2, 2, 18); const { g } = b;
  const x0 = 8, y0 = b.H - 4 - 80;
  sticker(g, (g) => rr(g, x0 + 2, y0 + 2, 76, 76, 10), '#c99f6a', 2, 3);
  g.strokeStyle = 'rgba(110,70,35,0.45)'; g.lineWidth = 2;
  for (let r = 0; r < 4; r++) { g.beginPath(); g.moveTo(x0 + 8, y0 + 14 + r * 18); g.lineTo(x0 + 72, y0 + 14 + r * 18); g.stroke(); }
  // 籬笆
  g.strokeStyle = INK; g.lineWidth = 1.6;
  for (let k = 0; k <= 5; k++) { const x = x0 + 4 + k * 14.4; g.fillStyle = '#d8b07a'; rr(g, x - 2, y0 + 64, 4, 14, 1.5); g.fill(); g.stroke(); }
  g.beginPath(); g.moveTo(x0 + 2, y0 + 70); g.lineTo(x0 + 78, y0 + 70); g.stroke();
  return { ...b, ax: b.W / 2, ay: b.base, crop: true, x0, y0 };
}

function castle() {
  const b = bcv(2, 2, 96); const { g } = b;
  const cx = b.W / 2, by = b.base - 10;
  const body = (g) => { g.beginPath(); g.moveTo(cx - 32, by); g.lineTo(cx - 27, by - 82); g.lineTo(cx + 27, by - 82); g.lineTo(cx + 32, by); g.quadraticCurveTo(cx, by + 10, cx - 32, by); g.closePath(); };
  sticker(g, body, lin(g, cx - 32, 0, cx + 32, 0, [[0, '#f8e2b0'], [0.6, '#eecb8a'], [1, '#c99d63']]));
  // 城垛
  for (let k = 0; k < 4; k++) sticker(g, (g) => rr(g, cx - 31 + k * 16, by - 96, 12, 16, 3), '#f2d49a', 2, 3);
  sticker(g, (g) => rr(g, cx - 33, by - 84, 66, 8, 3), '#e6c084', 2, 0);
  // 貝殼與窗
  sticker(g, (g) => { g.beginPath(); g.moveTo(cx - 8, by - 40); g.lineTo(cx - 8, by - 54); g.arc(cx, by - 54, 8, Math.PI, 0); g.lineTo(cx + 8, by - 40); g.closePath(); }, '#4a3226', 1.8, 0);
  for (const [x, y] of [[cx - 18, by - 22], [cx + 17, by - 28]]) {
    g.save(); g.translate(x, y);
    sticker(g, (g) => { g.beginPath(); g.moveTo(0, 5); g.lineTo(-6, -3); g.quadraticCurveTo(0, -9, 6, -3); g.closePath(); }, '#ffb4b4', 1.3, 2);
    g.restore();
  }
  g.strokeStyle = 'rgba(140,95,50,0.3)'; g.lineWidth = 1;
  for (let r = 0; r < 4; r++) { g.beginPath(); g.moveTo(cx - 30 + r, by - 10 - r * 18); g.lineTo(cx + 30 - r, by - 10 - r * 18); g.stroke(); }
  // 旗
  g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.moveTo(cx, by - 96); g.lineTo(cx, by - 118); g.stroke();
  sticker(g, (g) => { g.beginPath(); g.moveTo(cx, by - 118); g.lineTo(cx + 18, by - 112); g.lineTo(cx, by - 106); g.closePath(); }, '#e46a5a', 1.6, 2.5);
  return { ...b, ax: b.W / 2, ay: b.base };
}

function wonder() {
  const b = bcv(3, 3, 150); const { g } = b;
  const cx = b.W / 2, by = b.base - 14;
  // 台座
  sticker(g, (g) => rr(g, cx - 58, by - 30, 116, 38, 10), lin(g, 0, by - 30, 0, by + 8, [[0, '#f0dcb8'], [1, '#c8a676']]));
  sticker(g, (g) => rr(g, cx - 48, by - 44, 96, 18, 8), '#e8cfa0');
  g.strokeStyle = 'rgba(120,80,40,0.35)'; g.lineWidth = 1.2;
  for (let k = 1; k < 6; k++) { g.beginPath(); g.moveTo(cx - 58 + k * 19.3, by - 28); g.lineTo(cx - 58 + k * 19.3, by + 6); g.stroke(); }
  // 星砂裝飾
  g.fillStyle = '#ffe9a0';
  for (const [x, y] of [[cx - 40, by - 12], [cx + 40, by - 12], [cx, by - 8]]) { g.beginPath(); for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2 - Math.PI / 2, r = k % 2 ? 2.6 : 6; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath(); g.fill(); g.strokeStyle = INK; g.lineWidth = 1.2; g.stroke(); }
  return { ...b, ax: b.W / 2, ay: b.base, glassAt: by - 44 };
}

function nest() {
  const b = bcv(4.6, 4, 160); const { g } = b;
  const cx = b.W / 2, by = b.base - 16;
  // 泥沼底
  sticker(g, (g) => ell(g, cx, by, 84, 32), lin(g, 0, by - 30, 0, by + 30, [[0, '#7c8c6a'], [1, '#56664a']]));
  ell(g, cx - 34, by + 8, 16, 6); g.fillStyle = 'rgba(160,200,190,0.45)'; g.fill();
  // 菇柄房子
  const stem = (g) => { g.beginPath(); g.moveTo(cx - 40, by + 6); g.bezierCurveTo(cx - 46, by - 60, cx - 30, by - 92, cx - 24, by - 100); g.lineTo(cx + 24, by - 100); g.bezierCurveTo(cx + 30, by - 92, cx + 46, by - 60, cx + 40, by + 6); g.quadraticCurveTo(cx, by + 16, cx - 40, by + 6); g.closePath(); };
  sticker(g, stem, lin(g, cx - 40, 0, cx + 40, 0, [[0, '#f6ead4'], [0.6, '#e2cfae'], [1, '#bea67f']]));
  // 發光窗與門
  for (const [x, y, w, h] of [[cx - 20, by - 62, 12, 16], [cx + 12, by - 48, 11, 14]]) {
    sticker(g, (g) => rr(g, x, y, w, h, 5), '#c6f0b0', 1.8, 0);
    ell(g, x + w / 2, y + h / 2, w, h * 0.8); g.fillStyle = 'rgba(200,255,170,0.25)'; g.fill();
  }
  sticker(g, (g) => { g.beginPath(); g.moveTo(cx - 14, by + 8); g.lineTo(cx - 14, by - 16); g.arc(cx, by - 16, 14, Math.PI, 0); g.lineTo(cx + 14, by + 8); g.closePath(); }, '#3a2c35', 2, 0);
  // 大傘蓋
  const cap = (g) => { g.beginPath(); g.moveTo(cx - 90, by - 88); g.bezierCurveTo(cx - 96, by - 150, cx - 40, by - 172, cx, by - 172); g.bezierCurveTo(cx + 40, by - 172, cx + 96, by - 150, cx + 90, by - 88); g.bezierCurveTo(cx + 60, by - 74, cx - 60, by - 74, cx - 90, by - 88); g.closePath(); };
  sticker(g, cap, lin(g, 0, by - 172, 0, by - 78, [[0, '#c69be6'], [1, '#7c529f']]), 2.8, 5.5);
  g.fillStyle = '#f7e9ff';
  for (const [x, y, r] of [[-50, -120, 10], [-12, -150, 8], [30, -128, 11], [62, -104, 6], [-74, -98, 5], [8, -100, 6]]) { ell(g, cx + x, by + y, r, r * 0.8); g.fill(); g.strokeStyle = 'rgba(61,43,34,0.3)'; g.lineWidth = 1.2; g.stroke(); }
  ell(g, cx - 40, by - 150, 18, 6, -0.3); g.fillStyle = 'rgba(255,255,255,0.35)'; g.fill();
  // 蓋子下的滴水
  g.fillStyle = '#7c529f';
  for (const x of [-70, -30, 34, 70]) { g.beginPath(); g.moveTo(cx + x - 3, by - 82); g.quadraticCurveTo(cx + x, by - 66, cx + x + 3, by - 82); g.fill(); }
  // 屋頂上一雙壞眼睛
  eyes(g, cx, by - 116, 18, 5);
  g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.moveTo(cx - 28, by - 132); g.lineTo(cx - 10, by - 125); g.moveTo(cx + 28, by - 132); g.lineTo(cx + 10, by - 125); g.stroke();
  return { ...b, ax: b.W / 2, ay: b.base };
}

function spawner() {
  const b = bcv(3, 3, 70); const { g } = b;
  const cx = b.W / 2, by = b.base - 14;
  sticker(g, (g) => ell(g, cx, by, 62, 24), lin(g, 0, by - 24, 0, by + 24, [[0, '#7f8f6c'], [1, '#56664a']]));
  // 洞口
  ell(g, cx, by - 2, 22, 10); g.fillStyle = '#2b2328'; g.fill(); g.strokeStyle = INK; g.lineWidth = 2.2; g.stroke();
  ell(g, cx, by - 4, 12, 4); g.fillStyle = 'rgba(170,230,160,0.35)'; g.fill();
  const m = (x, y, s, col) => {
    g.save(); g.translate(x, y); g.scale(s, s);
    sticker(g, (g) => { g.beginPath(); g.moveTo(-6, 0); g.lineTo(-5, -20); g.lineTo(5, -20); g.lineTo(6, 0); g.quadraticCurveTo(0, 4, -6, 0); g.closePath(); }, '#f1e3c8', 2, 3.5);
    sticker(g, (g) => { g.beginPath(); g.moveTo(-20, -18); g.bezierCurveTo(-20, -40, 20, -40, 20, -18); g.quadraticCurveTo(0, -12, -20, -18); g.closePath(); }, col, 2.2, 4);
    g.fillStyle = 'rgba(255,255,255,0.8)'; for (const [px, py, r] of [[-9, -27, 3], [6, -31, 2.4], [11, -22, 2]]) { ell(g, px, py, r, r * 0.8); g.fill(); }
    g.restore();
  };
  m(cx - 40, by - 4, 1.15, '#a77ccc'); m(cx + 42, by - 2, 0.95, '#8fc7a0'); m(cx + 16, by - 22, 0.75, '#c69be6');
  return { ...b, ax: b.W / 2, ay: b.base };
}

function sporetower() {
  const b = bcv(2, 2, 120); const { g } = b;
  const cx = b.W / 2, by = b.base - 10;
  sticker(g, (g) => ell(g, cx, by, 38, 15), '#6c7c5c');
  const stem = (g) => { g.beginPath(); g.moveTo(cx - 14, by + 4); g.bezierCurveTo(cx - 10, by - 50, cx - 16, by - 90, cx - 8, by - 112); g.lineTo(cx + 8, by - 112); g.bezierCurveTo(cx + 16, by - 90, cx + 10, by - 50, cx + 14, by + 4); g.quadraticCurveTo(cx, by + 10, cx - 14, by + 4); g.closePath(); };
  sticker(g, stem, lin(g, cx - 14, 0, cx + 14, 0, [[0, '#f4e6cb'], [1, '#c4ac83']]));
  g.strokeStyle = 'rgba(120,90,60,0.35)'; g.lineWidth = 1.2;
  for (let k = 0; k < 5; k++) { g.beginPath(); g.moveTo(cx - 10, by - 12 - k * 20); g.quadraticCurveTo(cx, by - 8 - k * 20, cx + 10, by - 12 - k * 20); g.stroke(); }
  sticker(g, (g) => { g.beginPath(); g.moveTo(cx - 34, by - 108); g.bezierCurveTo(cx - 34, by - 140, cx + 34, by - 140, cx + 34, by - 108); g.quadraticCurveTo(cx, by - 98, cx - 34, by - 108); g.closePath(); }, lin(g, 0, by - 140, 0, by - 100, [[0, '#cfa6ea'], [1, '#8f67b8']]));
  g.fillStyle = '#fbefff'; for (const [x, y, r] of [[-16, -122, 4], [6, -128, 3.2], [20, -114, 3.6]]) { ell(g, cx + x, by + y, r, r * 0.8); g.fill(); }
  sticker(g, (g) => ell(g, cx, by - 70, 6, 8), '#c6f0b0', 1.8, 0);
  return { ...b, ax: b.W / 2, ay: b.base, top: by - 120 };
}

// 小圖示（資源列、按鈕用）
export function iconCanvas(kind, size = 40) {
  const c = document.createElement('canvas'); c.width = c.height = size * 2;
  const g = c.getContext('2d'); g.scale(size / 10, size / 10); g.lineJoin = 'round'; g.lineCap = 'round';
  if (kind === 'food') {
    sticker(g, (g) => ell(g, 10, 11, 6.5, 7), lin(g, 0, 4, 0, 18, [[0, '#ff7a8a'], [1, '#d23c5a']]), 1.6, 2.4);
    sticker(g, (g) => { g.beginPath(); g.moveTo(10, 5); g.quadraticCurveTo(14, 1, 16, 3); g.quadraticCurveTo(13, 6, 10, 5); g.closePath(); }, '#7fbf6a', 1.2, 1.8);
    ell(g, 7.6, 8.4, 1.6, 1.2); g.fillStyle = 'rgba(255,255,255,0.8)'; g.fill();
  } else if (kind === 'wood') {
    sticker(g, (g) => rr(g, 3, 6, 14, 9, 4.5), '#b98a5a', 1.6, 2.4);
    sticker(g, (g) => ell(g, 15, 10.5, 3, 4.5), '#e8c98c', 1.4, 0);
    g.strokeStyle = 'rgba(61,43,34,0.5)'; g.lineWidth = 0.9; ell(g, 15, 10.5, 1.3, 2.2); g.stroke();
  } else if (kind === 'sand') {
    sticker(g, (g) => { g.beginPath(); g.moveTo(2, 16); g.bezierCurveTo(4, 6, 8, 3, 11, 3); g.bezierCurveTo(15, 3, 18, 9, 18, 16); g.quadraticCurveTo(10, 18, 2, 16); g.closePath(); }, lin(g, 0, 3, 0, 17, [[0, '#ffe39a'], [1, '#e0a53a']]), 1.6, 2.4);
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(9, 6); g.lineTo(10, 8.5); g.lineTo(12.5, 9.5); g.lineTo(10, 10.5); g.lineTo(9, 13); g.lineTo(8, 10.5); g.lineTo(5.5, 9.5); g.lineTo(8, 8.5); g.closePath(); g.fill();
  } else if (kind === 'pop') {
    sticker(g, (g) => { g.beginPath(); g.moveTo(3, 17); g.bezierCurveTo(3, 4, 17, 4, 17, 17); g.closePath(); }, '#f0d099', 1.6, 2.4);
    sticker(g, (g) => { g.beginPath(); g.moveTo(7.5, 17); g.lineTo(7.5, 13); g.arc(10, 13, 2.5, Math.PI, 0); g.lineTo(12.5, 17); g.closePath(); }, '#7b5234', 1.2, 0);
  }
  return c;
}

export function buildSprites() {
  const B = { tower: tower(), house: house(), barracks: barracks(), storage: storage(), farm: farm(), castle: castle(), hourglass: wonder(), nest: nest(), spawner: spawner(), sporetower: sporetower() };
  const U = { blob: blob(), shroom: shroom(), golem: golem() };
  const R = { palm: [], cactus: [], dune: [] };
  for (let i = 0; i < 6; i++) R.palm.push(palm(i / 5));
  for (let i = 0; i <= 7; i++) R.cactus.push(cactus(i));
  for (let i = 0; i <= 4; i++) R.dune.push(dune(i / 4));
  return { B, U, R, S };
}

// 整張變白（受傷閃一下用）
export function whiteOf(src) {
  const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
  const g = c.getContext('2d'); g.drawImage(src, 0, 0);
  g.globalCompositeOperation = 'source-in'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  return c;
}
