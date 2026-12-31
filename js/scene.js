// 背景：六個世界的天空、遠山、街景、近處的草木，和蓋在最上面的光線。標題畫面和關卡共用。
// 規則：背景一律不描墨線、用柔和的漸層和冷暖光影，前景（地形、機關、角色）才描粗墨線，玩家一眼分得出哪裡站得上去。
// 光從右上來：右邊亮、左邊暗；越遠越淡、越偏天空的顏色。整片在換關時畫好，每一幀只貼圖。
import { VH } from './view.js';

const TAU = Math.PI * 2, FONT = '"Huninn", "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", system-ui, sans-serif';
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, k) => { const p = hex(a), q = hex(b); return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
const rgba = (c, a) => { const [r, g, b] = hex(c); return `rgba(${r},${g},${b},${a})`; };
const lite = (c, k) => mix(c, '#fff4d8', k), dark = (c, k) => mix(c, '#5b4a78', k);   // 亮面偏暖、暗面偏冷紫
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const pick = (R, a) => a[Math.floor(R() * a.length)];

// 每個世界（和第一世界的三個時段）的天空、太陽、霧色
const LOOK = {
  day: { sky: ['#6fc3e6', '#a9ddec', '#fdf0d0', '#ffe2b0'], sun: ['#fff6cf', 0.8, 128, 46], glow: '#fff0b8', haze: '#fde9c6', cloud: ['#ffffff', '#cfe3ee'], tint: null, floor: ['#f2d6a2', '#d9b07c'], ray: 'rgba(255,244,200,' },
  dusk: { sky: ['#7d6fae', '#e08a8c', '#fdbf8c', '#ffe0a6'], sun: ['#ffe6a8', 0.78, 300, 62], glow: '#ffb469', haze: '#ffc794', cloud: ['#ffd9c0', '#c98aa0'], tint: ['#e8785a', 0.2], floor: ['#e8ae7e', '#a8707a'], ray: 'rgba(255,190,120,' },
  night: { sky: ['#1a2150', '#2f3a78', '#5a5a9c', '#a07fa6'], moon: 1, sun: ['#fff3c4', 0.8, 128, 40], glow: '#b9c4ff', haze: '#6a689f', cloud: ['#59629c', '#39427c'], tint: ['#28306e', 0.6], floor: ['#4a4a80', '#24264f'], ray: 'rgba(170,190,255,' },
  farm: { sky: ['#6aa9cf', '#f4b48e', '#ffd9a0', '#ffe9b8'], sun: ['#fff0b6', 0.76, 262, 58], glow: '#ffc36e', haze: '#ffdca4', cloud: ['#fff0de', '#e6a99c'], tint: ['#f08c50', 0.08], floor: ['#e6b85a', '#b27a3e'], ray: 'rgba(255,214,130,' },
  pond: { sky: ['#6cc0da', '#a8e0dc', '#e4f5dc', '#f6f8dc'], sun: ['#fffbe0', 0.8, 130, 44], glow: '#fff6c4', haze: '#dff3e0', cloud: ['#ffffff', '#c4e3e0'], tint: null, floor: ['#8fcdbb', '#4f9c98'], ray: 'rgba(244,255,214,' },
  snow: { sky: ['#6f9fd8', '#a9cbec', '#e6eef8', '#fdeee0'], sun: ['#fffaf0', 0.78, 150, 42], glow: '#ffe9cc', haze: '#e9f1fa', cloud: ['#ffffff', '#c5d6ec'], tint: null, floor: ['#dfeaf6', '#a9c0de'], ray: 'rgba(255,244,226,' },
  valley: { sky: ['#4fa9dc', '#9ad6ee', '#dff3ea', '#f8f3d8'], sun: ['#fffbe0', 0.82, 120, 46], glow: '#fff3bc', haze: '#e2f3ee', cloud: ['#ffffff', '#bfdcec'], tint: null, floor: ['#e8f4f3', '#a9cfdc'], ray: 'rgba(255,250,214,' },
  street: { sky: ['#78bfe0', '#bfe0e6', '#fbe8cc', '#fbd6a6'], sun: ['#fff3c8', 0.8, 140, 48], glow: '#ffe2a4', haze: '#fbe2c4', cloud: ['#ffffff', '#d9dde2'], tint: null, floor: ['#d9b79c', '#a07c6c'], ray: 'rgba(255,232,180,' },
};

// 其他世界的夜晚（每個世界最後兩關）：底子跟燈節夜一樣，天空和染色各有各的味道。糧倉最後兩關在地底，沒有天空，只有上面透下來的一道光
const NIGHT_OF = {
  pond: { sky: ['#12284e', '#1f4a68', '#4a7f8c', '#96b8a8'], haze: '#4f8088', tint: ['#123a66', 0.56], floor: ['#3f7c84', '#16384e'], glow: '#c4e4ff' },
  snow: { sky: ['#16224f', '#2f4a8a', '#6f8cc4', '#b8c4e0'], haze: '#7d98cc', tint: ['#24407e', 0.5], floor: ['#8fa8d4', '#33508c'], glow: '#d4e4ff', cloud: ['#7488bc', '#45588f'], aurora: ['#7ff0c8', '#7fc4f4', '#b49cf0'] },
  valley: { sky: ['#1c1c50', '#413f8a', '#8570b0', '#dba6b0'], haze: '#8078b4', tint: ['#2c2c74', 0.56], floor: ['#7c78b8', '#34356e'], glow: '#d0ccff', cloud: ['#8580bc', '#4d4a8a'] },
  street: { sky: ['#1a1a48', '#3f3476', '#84588c', '#dc8f7c'], haze: '#80608c', tint: ['#2e2664', 0.54], floor: ['#6c4c74', '#2c2350'], glow: '#ffdcc0' },
};
LOOK.cave = { cave: 1, sky: ['#22141f', '#38212b', '#5b3835', '#7c4f3c'], sun: ['#ffe9b8', 0.7, 10, 30], glow: '#ffd08a', haze: '#6a4438', cloud: ['#ffffff', '#ffffff'], tint: ['#34192e', 0.3], floor: ['#7a4f3a', '#38212a'], ray: 'rgba(255,214,140,' };
export const lookOf = (theme, tod) => (tod === 'cave' ? LOOK.cave : theme === 'town' ? LOOK[tod] : tod === 'night' ? { ...LOOK.night, ...NIGHT_OF[theme] } : LOOK[theme]);

// ---------- 畫小東西用的筆 ----------
function vgrad(t, y0, y1, a, b) { const g = t.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; }
function hgrad(t, x0, x1, ...cs) { const g = t.createLinearGradient(x0, 0, x1, 0); cs.forEach((c, i) => g.addColorStop(i / (cs.length - 1), c)); return g; }
// 一條會循環的山稜線（左右接得起來）；fill 由上到下漸淡
function ridge(t, W, H, f, top, bottom, y0, y1) {
  t.fillStyle = vgrad(t, y0, y1, top, bottom); t.beginPath(); t.moveTo(0, H);
  for (let x = 0; x < W; x += 6) t.lineTo(x, f(x)); t.lineTo(W, f(W)); t.lineTo(W, H); t.closePath(); t.fill();
}
const waves = (W, base, ...w) => (x) => base + w.reduce((s, [a, k, p]) => s + a * Math.sin(TAU * k * x / W + p), 0);
// 牆：左邊暗、右邊亮，屋簷底下一道影子
function wall(t, x, y, w, h, col, r = 3, eave = 12) {
  t.fillStyle = hgrad(t, x, x + w, dark(col, 0.26), dark(col, 0.06), lite(col, 0.3)); t.beginPath(); t.roundRect(x, y, w, h, [r, r, 0, 0]); t.fill();
  if (eave) { t.fillStyle = vgrad(t, y, y + eave * 1.8, 'rgba(70,46,84,.34)', 'rgba(70,46,84,0)'); t.fillRect(x, y, w, eave * 1.8); }
}
// 窗：外框、內凹的影子、玻璃，記下位置（傍晚和夜裡會亮）
function win(t, L, x, y, w, h, arch, frame, glass = '#8fb4c4', shut = null) {
  if (shut) { t.fillStyle = dark(shut, 0.1); t.beginPath(); t.roundRect(x - w * 0.46, y, w * 0.4, h, 2); t.fill(); t.fillStyle = shut; t.beginPath(); t.roundRect(x + w * 1.06, y, w * 0.4, h, 2); t.fill();
    t.strokeStyle = 'rgba(40,40,60,.18)'; t.lineWidth = 1.2; for (let k = 1; k < 5; k++) { t.beginPath(); t.moveTo(x - w * 0.42, y + h * k / 5); t.lineTo(x - w * 0.1, y + h * k / 5); t.moveTo(x + w * 1.1, y + h * k / 5); t.lineTo(x + w * 1.42, y + h * k / 5); t.stroke(); } }
  const r = arch ? [w / 2, w / 2, 2, 2] : [3, 3, 2, 2];
  t.fillStyle = frame; t.beginPath(); t.roundRect(x - 2.5, y - 2.5, w + 5, h + 5, arch ? [w / 2 + 2, w / 2 + 2, 3, 3] : 4); t.fill();
  t.fillStyle = vgrad(t, y, y + h, dark(glass, 0.5), glass); t.beginPath(); t.roundRect(x, y, w, h, r); t.fill();
  t.strokeStyle = frame; t.lineWidth = 1.8; t.beginPath(); t.moveTo(x + w / 2, y); t.lineTo(x + w / 2, y + h); t.moveTo(x, y + h * 0.52); t.lineTo(x + w, y + h * 0.52); t.stroke();
  t.fillStyle = 'rgba(255,250,232,.7)'; t.beginPath(); t.roundRect(x - 5, y + h + 1, w + 10, 4, 2); t.fill();
  t.fillStyle = 'rgba(70,46,84,.2)'; t.fillRect(x - 4, y + h + 5, w + 8, 3);
  L.push([x, y, w, h, r]);
}
function door(t, x, y, w, h, col) {
  t.fillStyle = 'rgba(255,246,224,.65)'; t.beginPath(); t.roundRect(x - 4, y - 4, w + 8, h + 4, [w / 2 + 4, w / 2 + 4, 0, 0]); t.fill();
  t.fillStyle = hgrad(t, x, x + w, dark(col, 0.45), col); t.beginPath(); t.roundRect(x, y, w, h, [w / 2, w / 2, 0, 0]); t.fill();
  t.strokeStyle = 'rgba(50,28,30,.28)'; t.lineWidth = 1.4; for (const k of [0.33, 0.66]) { t.beginPath(); t.moveTo(x + w * k, y + 6); t.lineTo(x + w * k, y + h); t.stroke(); }
  t.fillStyle = '#ffd98a'; t.beginPath(); t.arc(x + w * 0.8, y + h * 0.6, 1.8, 0, 7); t.fill();
}
// 遮陽棚：條紋、鋸齒邊，底下有影子
function awning(t, x, y, w, col, d = 20) {
  t.fillStyle = 'rgba(70,46,84,.24)'; t.beginPath(); t.moveTo(x, y + d); t.lineTo(x + w, y + d); t.lineTo(x + w - 8, y + d + 16); t.lineTo(x + 2, y + d + 16); t.fill();
  const n = Math.max(4, Math.round(w / 13)), s = w / n;
  for (let k = 0; k < n; k++) { t.fillStyle = k % 2 ? '#fff3dc' : col; t.beginPath(); t.moveTo(x + 5 + k * (w - 10) / n, y); t.lineTo(x + 5 + (k + 1) * (w - 10) / n, y); t.lineTo(x + (k + 1) * s, y + d); t.arc(x + (k + 0.5) * s, y + d, s / 2, 0, Math.PI); t.closePath(); t.fill(); }
  t.fillStyle = 'rgba(255,255,255,.22)'; t.fillRect(x + 5, y, w - 10, 4);
}
// 樹叢：一球一球，右上亮、左下暗
function bush(t, x, y, r, col, R, n = 7) {
  const b = []; for (let k = 0; k < n; k++) { const a = Math.PI + Math.PI * (k + 0.5) / n; b.push([x + Math.cos(a) * r * (0.6 + R() * 0.3), y + Math.sin(a) * r * (0.45 + R() * 0.25), r * (0.38 + R() * 0.16)]); }
  t.fillStyle = dark(col, 0.34); for (const [a, c, q] of b) { t.beginPath(); t.arc(a - 1, c + 3, q, 0, 7); t.fill(); } t.fillRect(x - r * 0.9, y - r * 0.35, r * 1.8, r * 0.4);
  t.fillStyle = col; for (const [a, c, q] of b) { t.beginPath(); t.arc(a + q * 0.1, c - q * 0.05, q * 0.86, 0, 7); t.fill(); }
  t.fillStyle = lite(col, 0.38); for (const [a, c, q] of b) { t.beginPath(); t.arc(a + q * 0.28, c - q * 0.3, q * 0.46, 0, 7); t.fill(); }
}
function tree(t, x, y, h, col, R, trunk = '#9a6f52') {
  t.fillStyle = hgrad(t, x - h * 0.05, x + h * 0.05, dark(trunk, 0.35), trunk); t.beginPath(); t.moveTo(x - h * 0.06, y); t.quadraticCurveTo(x - h * 0.025, y - h * 0.3, x - h * 0.03, y - h * 0.55); t.lineTo(x + h * 0.03, y - h * 0.55); t.quadraticCurveTo(x + h * 0.025, y - h * 0.3, x + h * 0.07, y); t.fill();
  const b = []; for (let k = 0; k < 9; k++) { const a = TAU * k / 9 + R(); b.push([x + Math.cos(a) * h * 0.2, y - h * 0.68 + Math.sin(a) * h * 0.16, h * (0.13 + R() * 0.05)]); } b.push([x, y - h * 0.7, h * 0.24]);
  t.fillStyle = dark(col, 0.36); for (const [a, c, q] of b) { t.beginPath(); t.arc(a - 2, c + 4, q, 0, 7); t.fill(); }
  t.fillStyle = col; for (const [a, c, q] of b) { t.beginPath(); t.arc(a + 1, c - 2, q * 0.86, 0, 7); t.fill(); }
  t.fillStyle = lite(col, 0.4); for (const [a, c, q] of b) if (a > x - h * 0.1) { t.beginPath(); t.arc(a + q * 0.3, c - q * 0.35, q * 0.42, 0, 7); t.fill(); }
}
function pine(t, x, y, h, col, snow) {
  t.fillStyle = '#7d5a4c'; t.fillRect(x - h * 0.03, y - h * 0.14, h * 0.06, h * 0.14);
  for (let k = 0; k < 4; k++) {
    const w = h * (0.27 - k * 0.05), b = y - h * (0.1 + k * 0.2), tp = b - h * 0.32;
    t.fillStyle = dark(col, 0.3); t.beginPath(); t.moveTo(x - w, b); t.quadraticCurveTo(x - w * 0.35, b - h * 0.08, x, tp); t.quadraticCurveTo(x + w * 0.35, b - h * 0.08, x + w, b); t.quadraticCurveTo(x, b + h * 0.05, x - w, b); t.fill();
    t.fillStyle = col; t.beginPath(); t.moveTo(x - w * 0.1, b + h * 0.02); t.quadraticCurveTo(x + w * 0.1, b - h * 0.1, x, tp); t.quadraticCurveTo(x + w * 0.35, b - h * 0.08, x + w, b); t.quadraticCurveTo(x + w * 0.4, b + h * 0.04, x - w * 0.1, b + h * 0.02); t.fill();
    if (snow) { t.fillStyle = '#ffffff'; t.beginPath(); t.moveTo(x, tp - 1); t.quadraticCurveTo(x + w * 0.35, b - h * 0.09, x + w * 0.98, b - 1); t.quadraticCurveTo(x + w * 0.6, b - h * 0.035, x + w * 0.45, b - h * 0.05); t.quadraticCurveTo(x + w * 0.2, b - h * 0.03, x + w * 0.05, b - h * 0.09); t.quadraticCurveTo(x - w * 0.3, b - h * 0.05, x - w * 0.62, b - h * 0.03); t.quadraticCurveTo(x - w * 0.25, b - h * 0.1, x, tp - 1); t.fill(); }
  }
}
function grass(t, x, y, h, col, R, n = 6) {
  for (let k = 0; k < n; k++) { const a = (k / (n - 1) - 0.5) * 1.3, l = h * (0.6 + R() * 0.4), tx = x + Math.sin(a) * l * 0.8, ty = y - Math.cos(a) * l; t.fillStyle = k % 2 ? lite(col, 0.25) : dark(col, 0.12); t.beginPath(); t.moveTo(x - 3 + k, y); t.quadraticCurveTo(x + (tx - x) * 0.2, y - l * 0.6, tx, ty); t.quadraticCurveTo(x + (tx - x) * 0.4 + 3, y - l * 0.5, x + 2 + k, y); t.fill(); }
}
function jar(t, x, y, h, col) {
  const w = h * 0.42; t.fillStyle = 'rgba(70,46,84,.2)'; t.beginPath(); t.ellipse(x - 3, y, w * 1.2, 4, 0, 0, 7); t.fill();
  t.fillStyle = hgrad(t, x - w, x + w, dark(col, 0.35), col, lite(col, 0.35)); t.beginPath(); t.moveTo(x - w * 0.45, y); t.bezierCurveTo(x - w * 1.3, y - h * 0.35, x - w, y - h * 0.78, x - w * 0.4, y - h * 0.86); t.lineTo(x - w * 0.5, y - h); t.lineTo(x + w * 0.5, y - h); t.lineTo(x + w * 0.4, y - h * 0.86); t.bezierCurveTo(x + w, y - h * 0.78, x + w * 1.3, y - h * 0.35, x + w * 0.45, y); t.closePath(); t.fill();
  t.strokeStyle = 'rgba(255,246,224,.6)'; t.lineWidth = 2; t.beginPath(); t.moveTo(x - w * 0.88, y - h * 0.55); t.quadraticCurveTo(x, y - h * 0.46, x + w * 0.88, y - h * 0.55); t.stroke();
}
// 瓦片屋頂：從右上打光，一排一排的瓦
function tiles(t, x, y, w, h, col, over = 12, curve = 0) {
  const p = () => { t.beginPath(); t.moveTo(x - over, y); t.quadraticCurveTo(x + w * 0.12, y - h * (0.35 - curve), x + w * 0.26, y - h); t.lineTo(x + w * 0.74, y - h); t.quadraticCurveTo(x + w * 0.88, y - h * (0.35 - curve), x + w + over, y); t.closePath(); };
  t.fillStyle = hgrad(t, x - over, x + w + over, dark(col, 0.32), col, lite(col, 0.28)); p(); t.fill();
  t.save(); p(); t.clip(); t.strokeStyle = 'rgba(70,36,56,.2)'; t.lineWidth = 2;
  for (let k = 1; k * 9 < h; k++) { t.beginPath(); for (let q = x - over; q < x + w + over; q += 10) t.arc(q + 5 + (k % 2) * 5, y - k * 9, 5, 0, Math.PI); t.stroke(); }
  t.restore(); t.fillStyle = dark(col, 0.42); t.beginPath(); t.roundRect(x - over, y - 2, w + over * 2, 5, 2); t.fill();
  t.fillStyle = lite(col, 0.4); t.beginPath(); t.roundRect(x + w * 0.24, y - h - 3, w * 0.52, 5, 2); t.fill();
}

// ---------- 各世界的街景（中景）與近景 ----------
const TOWN_W = 3300, B = 380;   // 街景圖寬、房子腳踩的高度
const ROOF = ['#e58c94', '#7fb0cf', '#86bf9d', '#e8a565', '#e9c25e'], PLASTER = ['#f4dfbd', '#f0cfa8', '#f8e8cc', '#ecc7a2', '#f3d8c4'];
function townHouse(t, L, R, x, w) {
  const h = 96 + R() * 96, y = B - h, col = pick(R, PLASTER), roof = pick(R, ROOF), k = R();
  // 側邊矮一截的附屬小間
  if (R() < 0.45) { const aw = 40 + R() * 20, ah = h * 0.5; wall(t, x + w - 6, B - ah, aw, ah, dark(col, 0.05), 3); t.fillStyle = lite(roof, 0.05); t.beginPath(); t.roundRect(x + w - 8, B - ah - 7, aw + 6, 10, 4); t.fill(); win(t, L, x + w + 8, B - ah + 18, 14, 18, true, '#fff1d6'); }
  wall(t, x, y, w, h, col);
  // 牆皮剝落露出磚
  if (R() < 0.6) { const px = x + 8 + R() * (w - 50), py = B - 40 - R() * 30; t.fillStyle = 'rgba(196,122,88,.4)'; for (const [a, b] of [[0, 0], [15, 0], [7, 8], [22, 8], [15, 16]]) { t.beginPath(); t.roundRect(px + a, py + b, 13, 6, 2); t.fill(); } }
  if (k < 0.42) {   // 圓頂
    const cx = x + w / 2, r = w * 0.44; t.fillStyle = lite(col, 0.2); t.beginPath(); t.roundRect(x - 5, y - 8, w + 10, 13, 4); t.fill(); t.fillStyle = 'rgba(70,46,84,.18)'; t.fillRect(x - 4, y + 3, w + 8, 3);
    const g = t.createRadialGradient(cx + r * 0.4, y - r * 0.55, 4, cx, y - 8, r * 1.15); g.addColorStop(0, lite(roof, 0.55)); g.addColorStop(0.45, roof); g.addColorStop(1, dark(roof, 0.4));
    t.fillStyle = g; t.beginPath(); t.moveTo(cx - r, y - 7); t.bezierCurveTo(cx - r * 1.05, y - r * 0.7, cx - r * 0.35, y - r * 0.86, cx, y - r * 1.12); t.bezierCurveTo(cx + r * 0.35, y - r * 0.86, cx + r * 1.05, y - r * 0.7, cx + r, y - 7); t.closePath(); t.fill();
    t.strokeStyle = 'rgba(255,250,230,.24)'; t.lineWidth = 2; for (const f of [-0.5, 0, 0.5]) { t.beginPath(); t.moveTo(cx + f * r * 1.5, y - 8); t.quadraticCurveTo(cx + f * r * 1.35, y - r * 0.75, cx, y - r * 1.08); t.stroke(); }
    t.strokeStyle = '#d9a24e'; t.lineWidth = 3; t.beginPath(); t.moveTo(cx, y - r * 1.1); t.lineTo(cx, y - r * 1.1 - 14); t.stroke(); t.fillStyle = '#ffd878'; t.beginPath(); t.arc(cx, y - r * 1.1 - 15, 4, 0, 7); t.fill();
  } else if (k < 0.72) tiles(t, x, y + 2, w, 34 + R() * 14, roof);
  else {   // 平屋頂：女兒牆、曬衣繩、水缸
    t.fillStyle = hgrad(t, x - 5, x + w + 5, dark(col, 0.2), lite(col, 0.35)); for (let q = 0; q < 5; q++) { t.beginPath(); t.roundRect(x - 5 + q * (w + 10) / 5 + 2, y - 15, (w + 10) / 5 - 5, 18, 5); t.fill(); } t.beginPath(); t.roundRect(x - 5, y - 6, w + 10, 11, 3); t.fill();
    t.strokeStyle = '#8a6250'; t.lineWidth = 2.4; t.beginPath(); t.moveTo(x + 10, y - 14); t.lineTo(x + 10, y - 48); t.moveTo(x + w - 12, y - 14); t.lineTo(x + w - 12, y - 44); t.stroke(); t.lineWidth = 1.3; t.beginPath(); t.moveTo(x + 10, y - 45); t.quadraticCurveTo(x + w / 2, y - 34, x + w - 12, y - 42); t.stroke();
    for (let q = 0; q < 3; q++) { const cx = x + 20 + q * (w - 44) / 3; t.fillStyle = pick(R, ['#fff7e8', '#e88f8a', '#8db9d2', '#f0c564']); t.beginPath(); t.moveTo(cx, y - 41); t.lineTo(cx + 15, y - 40); t.quadraticCurveTo(cx + 17, y - 28, cx + 13, y - 20); t.lineTo(cx + 1, y - 21); t.closePath(); t.fill(); }
  }
  // 露出來的木樑頭
  t.fillStyle = '#a8765a'; for (let q = x + 12; q < x + w - 8; q += 17) { t.beginPath(); t.arc(q, y + 13, 2.6, 0, 7); t.fill(); }
  const n = w > 120 ? 3 : 2, gap = (w - 24) / n; for (let q = 0; q < n; q++) win(t, L, x + 12 + gap * q + gap / 2 - 9, y + 28, 18, 25, true, '#fff1d6', '#7fa6b8', R() < 0.35 ? roof : null);
  const dx = x + w * (0.28 + R() * 0.3); door(t, dx, B - 44, 25, 44, '#a5694a');
  if (R() < 0.6) awning(t, dx - 14, B - 66, 54, pick(R, ROOF), 15);
  if (R() < 0.7) jar(t, dx + (R() < 0.5 ? -16 : 40), B, 18 + R() * 8, '#c9805a');
}
function clockTower(t, L, x) {
  wall(t, x - 58, B - 314, 116, 314, '#f6e3c4', 4, 18);
  t.fillStyle = hgrad(t, x - 58, x + 58, '#cf9a86', '#eec19c'); for (const yy of [B - 200, B - 96]) { t.beginPath(); t.roundRect(x - 63, yy, 126, 10, 3); t.fill(); t.fillStyle = 'rgba(70,46,84,.16)'; t.fillRect(x - 58, yy + 10, 116, 6); t.fillStyle = hgrad(t, x - 58, x + 58, '#cf9a86', '#eec19c'); }
  for (let q = 0; q < 9; q++) { t.fillStyle = 'rgba(200,140,104,.45)'; t.beginPath(); t.roundRect(x + (q % 3 ? 34 : -56), B - 300 + q * 33, 20, 9, 2); t.fill(); }
  tiles(t, x - 58, B - 312, 116, 92, '#e2808c', 16, 0.1); t.strokeStyle = '#d9a24e'; t.lineWidth = 3.5; t.beginPath(); t.moveTo(x, B - 404); t.lineTo(x, B - 428); t.stroke(); t.fillStyle = '#ffd878'; t.beginPath(); t.arc(x, B - 430, 6, 0, 7); t.fill();
  t.fillStyle = '#c98f5a'; t.beginPath(); t.arc(x, B - 256, 42, 0, 7); t.fill(); const g = t.createRadialGradient(x + 10, B - 268, 4, x, B - 256, 36); g.addColorStop(0, '#fffdf0'); g.addColorStop(1, '#f2dfb8'); t.fillStyle = g; t.beginPath(); t.arc(x, B - 256, 35, 0, 7); t.fill();
  t.fillStyle = '#b9855a'; for (let k = 0; k < 12; k++) { t.beginPath(); t.arc(x + Math.cos(k * TAU / 12) * 29, B - 256 + Math.sin(k * TAU / 12) * 29, k % 3 ? 1.5 : 2.8, 0, 7); t.fill(); }
  t.fillStyle = '#e9b54a'; t.beginPath(); t.moveTo(x - 15, B - 276); t.lineTo(x + 15, B - 276); t.lineTo(x, B - 256); t.lineTo(x + 15, B - 236); t.lineTo(x - 15, B - 236); t.lineTo(x, B - 256); t.closePath(); t.fill();
  for (const yy of [B - 184, B - 148]) win(t, L, x - 9, yy + 4, 18, 26, true, '#fff6e0'); door(t, x - 20, B - 62, 40, 62, '#a5694a');
}
function palm(t, x, y, h, R) {
  const lean = (R() - 0.3) * h * 0.3, tx = x + lean, ty = y - h; t.strokeStyle = '#a97c58'; t.lineCap = 'round';
  for (let k = 0; k < 14; k++) { const u = k / 14, v = (k + 1) / 14; t.lineWidth = 9 - u * 4; t.strokeStyle = k % 2 ? '#b98a62' : '#9a6d50'; t.beginPath(); t.moveTo(x + lean * u * u, y - h * u); t.lineTo(x + lean * v * v, y - h * v); t.stroke(); }
  for (const [a, l] of [[-2.9, 1], [-2.3, 1.05], [-1.7, 0.9], [-1.2, 0.95], [-0.6, 1.05], [-0.05, 1], [0.35, 0.7], [-3.4, 0.7]]) { const r = h * 0.42 * l, ex = tx + Math.cos(a) * r, ey = ty + Math.sin(a) * r * 0.7 + r * 0.42, mx = tx + Math.cos(a) * r * 0.55, my = ty + Math.sin(a) * r * 0.8; const c = Math.cos(a) > 0 ? '#8cc083' : '#5f9c7c'; t.fillStyle = c; t.beginPath(); t.moveTo(tx, ty); t.quadraticCurveTo(mx, my - 9, ex, ey); t.quadraticCurveTo(mx, my + 7, tx, ty); t.fill(); }
}

const PAINT = {
  town(S, R) {
    const { t, L } = S.mid; let x = 20;
    while (x < 3150) {
      if (x > 1780 && x < 2000) { clockTower(t, L, 1900); x = 2001; continue; }
      if (R() < 0.16) { palm(t, x + 34, B + 4, 130 + R() * 50, R); x += 70; continue; }
      const w = Math.min(92 + R() * 62, x < 1840 && x > 1660 ? 1836 - x : 999); if (w < 70) { x = 1800; continue; } townHouse(t, L, R, x, w); x += w + 14 + R() * 44;
    }
    for (let k = 0; k < 26; k++) bush(t, R() * 3240 + 30, B + 6, 12 + R() * 12, pick(R, ['#a9b77c', '#8fae84', '#c2b777']), R, 5);
    // 遠處一排淡淡的圓頂
    const f = S.far.t; f.fillStyle = '#eccfa8'; for (let q = 0; q < 22; q++) { const X = 60 + q * 105 + R() * 40, w = 34 + R() * 44, h = 30 + R() * 54; f.fillRect(X, 222 - h, w, h + 60); f.beginPath(); f.ellipse(X + w / 2, 222 - h, w / 2, w * 0.42, 0, Math.PI, 0); f.fill(); if (R() < 0.3) { f.fillRect(X + w, 222 - h - 40, 13, h + 90); f.beginPath(); f.ellipse(X + w + 6.5, 222 - h - 40, 10, 12, 0, Math.PI, 0); f.fill(); } }
    const n = S.near.t, W = S.near.W;
    for (const [base, a, col] of [[74, 20, '#eac592'], [112, 16, '#dcae78']]) { const fn = waves(W, base, [a, 3, base], [a * 0.4, 7, 1]); ridge(n, W, 300, fn, lite(col, 0.45), dark(col, 0.12), base - 24, 230); n.strokeStyle = 'rgba(255,248,224,.55)'; n.lineWidth = 3; n.beginPath(); for (let q = 0; q <= W; q += 8) n.lineTo(q, fn(q) + 1); n.stroke();
      for (let q = 0; q < 16; q++) { const X = 40 + R() * (W - 80), k = R(); if (k < 0.5) grass(n, X, fn(X) + 5, 22 + R() * 18, '#b9ad68', R); else if (k < 0.72) jar(n, X, fn(X) + 6, 26 + R() * 14, pick(R, ['#c9805a', '#d99a68', '#8fb0b8'])); else if (k < 0.86) cactus(n, X, fn(X) + 5, 44 + R() * 24); else bush(n, X, fn(X) + 6, 16 + R() * 10, '#a8b67a', R, 6); } }
  },
  farm(S, R) {
    const { t, L } = S.mid; let f = waves(TOWN_W, 322, [18, 3, 0], [8, 8, 2]);
    ridge(t, TOWN_W, 460, f, '#e9c569', '#d9a24c', 300, 420); t.strokeStyle = 'rgba(166,110,50,.22)'; t.lineWidth = 3; for (let k = 0; k < 60; k++) { const X = k * 56; t.beginPath(); t.moveTo(X, f(Math.min(TOWN_W, X)) + 4); t.quadraticCurveTo(X - 18, 370, X - 60, 420); t.stroke(); }
    let x = 60;
    while (x < 3100) {
      const k = R(), b = 366;
      if (k < 0.34) {   // 紅穀倉
        const w = 140 + R() * 40, h = 104 + R() * 24, y = b - h; wall(t, x, y, w, h, '#d9705e', 2); t.strokeStyle = 'rgba(90,30,40,.18)'; t.lineWidth = 1.5; for (let q = x + 12; q < x + w; q += 13) { t.beginPath(); t.moveTo(q, y + 6); t.lineTo(q, b); t.stroke(); }
        t.fillStyle = hgrad(t, x, x + w, '#b95a58', '#e98a70'); t.beginPath(); t.moveTo(x, y + 2); t.lineTo(x + w * 0.14, y - 34); t.lineTo(x + w / 2, y - 58); t.lineTo(x + w * 0.86, y - 34); t.lineTo(x + w, y + 2); t.fill();
        t.strokeStyle = '#8c6a72'; t.lineWidth = 9; t.lineJoin = 'round'; t.beginPath(); t.moveTo(x - 10, y + 6); t.lineTo(x + w * 0.13, y - 37); t.lineTo(x + w / 2, y - 63); t.stroke(); t.strokeStyle = '#c9a59a'; t.beginPath(); t.moveTo(x + w / 2, y - 63); t.lineTo(x + w * 0.87, y - 37); t.lineTo(x + w + 10, y + 6); t.stroke();
        const dx = x + w / 2 - 28; t.fillStyle = '#fff0d8'; t.fillRect(dx - 4, b - 60, 64, 60); t.fillStyle = hgrad(t, dx, dx + 56, '#a84f4c', '#c9685a'); t.fillRect(dx, b - 56, 56, 56); t.strokeStyle = '#fff0d8'; t.lineWidth = 4; t.beginPath(); t.moveTo(dx, b - 56); t.lineTo(dx + 56, b); t.moveTo(dx + 56, b - 56); t.lineTo(dx, b); t.moveTo(dx + 28, b - 56); t.lineTo(dx + 28, b); t.stroke();
        win(t, L, x + w / 2 - 10, y - 32, 20, 20, true, '#fff0d8'); haybale(t, x + w + 14, b + 6, 20); x += w + 60 + R() * 40;
      } else if (k < 0.52) {   // 筒倉
        const h = 150 + R() * 40; for (const [q, hh] of [[0, h], [48, h * 0.78]]) { t.fillStyle = hgrad(t, x + q, x + q + 44, '#8d9fb4', '#cfdbe2', '#f0efe6'); t.fillRect(x + q, b - hh, 44, hh); t.fillStyle = hgrad(t, x + q, x + q + 44, '#b9655c', '#ee9a80'); t.beginPath(); t.ellipse(x + q + 22, b - hh, 24, 22, 0, Math.PI, 0); t.fill(); t.strokeStyle = 'rgba(70,70,100,.2)'; t.lineWidth = 2; for (let j = 1; j < 6; j++) { t.beginPath(); t.moveTo(x + q, b - hh * j / 6); t.quadraticCurveTo(x + q + 22, b - hh * j / 6 + 5, x + q + 44, b - hh * j / 6); t.stroke(); } } x += 130 + R() * 40;
      } else if (k < 0.7) {   // 風車磨坊
        const cx = x + 60, top = b - 170; t.fillStyle = hgrad(t, cx - 36, cx + 36, '#c9ab94', '#fbeed4'); t.beginPath(); t.moveTo(cx - 40, b); t.lineTo(cx - 24, top); t.lineTo(cx + 24, top); t.lineTo(cx + 40, b); t.fill(); tiles(t, cx - 24, top + 3, 48, 34, '#c9695e', 8);
        win(t, L, cx - 8, top + 46, 16, 22, true, '#fff6e0'); door(t, cx - 13, b - 40, 26, 40, '#9a6a4c');
        S.spin.push([cx, top + 16]); x += 170 + R() * 40;
      } else { tree(t, x + 40, b + 4, 110 + R() * 50, pick(R, ['#a9b45e', '#d9a24e', '#8fae66']), R); if (R() < 0.6) tree(t, x + 100, b + 6, 80 + R() * 30, '#c9a850', R); x += 150 + R() * 30; }
    }
    const fr = S.far.t; for (const [base, c, a] of [[190, '#e9b98a', 26], [236, '#e8c47c', 16]]) ridge(fr, S.far.W, 420, waves(S.far.W, base, [a, 2, base], [a / 2, 5, 1]), lite(c, 0.2), c, base - 30, 330);
    const n = S.near.t, W = S.near.W, fn = waves(W, 84, [14, 3, 1], [6, 7, 0]);
    // 近處：一大片麥穗、木籬笆、向日葵
    for (let q = -60; q < W; q += 90) { n.fillStyle = hgrad(n, q, q + 12, '#8a6050', '#c4946a'); n.beginPath(); n.roundRect(q, fn((q + W) % W) - 40, 12, 80, 4); n.fill(); } for (const dy of [-28, -8]) { n.strokeStyle = '#a87a58'; n.lineWidth = 8; n.beginPath(); for (let q = 0; q <= W; q += 30) n.lineTo(q, fn(q) + dy); n.stroke(); n.strokeStyle = 'rgba(255,226,170,.5)'; n.lineWidth = 2.5; n.beginPath(); for (let q = 0; q <= W; q += 30) n.lineTo(q, fn(q) + dy - 3); n.stroke(); }
    ridge(n, W, 300, (q) => fn(q) + 16, '#dba94e', '#b27a3e', 80, 230);
    for (let q = 6; q < W; q += 9) { const y = fn(q) + 26 + R() * 20, h = 34 + R() * 22, l = (R() - 0.4) * 10; n.strokeStyle = R() < 0.5 ? '#c99a44' : '#e2b956'; n.lineWidth = 2.4; n.beginPath(); n.moveTo(q, y); n.quadraticCurveTo(q, y - h * 0.6, q + l, y - h); n.stroke(); n.fillStyle = R() < 0.4 ? '#ffe290' : '#edc15e'; n.beginPath(); n.ellipse(q + l, y - h - 5, 3.4, 9, l * 0.05, 0, 7); n.fill(); }
    for (let k = 0; k < 9; k++) sunflower(n, 80 + k * W / 9 + R() * 60, 120, 78 + R() * 26);
  },
  // 糧倉最深處：後面一排圓拱糧洞，中間是木架、陶罐、糧袋和木桶
  cave(S, R) {
    const f = S.far.t, FW = S.far.W; f.fillStyle = vgrad(f, 0, 330, 'rgba(120,78,62,0)', '#8a5c48'); f.fillRect(0, 0, FW, 420);
    for (let k = 0; k < 12; k++) { const x = k * 200 + 30, w = 140, y = 120 + (k % 3) * 14; f.fillStyle = '#a87458'; f.beginPath(); f.roundRect(x - 10, y - 10, w + 20, 330, [80, 80, 0, 0]); f.fill(); f.fillStyle = vgrad(f, y, 300, '#4a2c30', '#7a4a34'); f.beginPath(); f.roundRect(x, y, w, 320, [70, 70, 0, 0]); f.fill(); f.fillStyle = vgrad(f, 210, 300, '#f0c468', '#c08a40'); f.beginPath(); f.moveTo(x, 300); f.quadraticCurveTo(x + w / 2, 176 + (k % 2) * 26, x + w, 300); f.lineTo(x + w, 330); f.lineTo(x, 330); f.fill(); }
    const { t } = S.mid, b = 366; t.fillStyle = vgrad(t, b - 6, b + 60, '#9a6a4c', '#6a4438'); t.beginPath(); t.moveTo(0, 470); for (let q = 0; q <= TOWN_W; q += 20) t.lineTo(q, b - 4 + 5 * Math.sin(q / TOWN_W * TAU * 9)); t.lineTo(TOWN_W, 470); t.fill();
    let x = 60, i = 0;
    while (x < 2980) {
      const w = 210 + R() * 50, top = 96 + R() * 24, kind = i++ % 3;
      for (const q of [x, x + w]) { t.fillStyle = hgrad(t, q - 9, q + 9, '#6a4238', '#b07c54'); t.fillRect(q - 9, top, 18, b - top); } t.fillStyle = vgrad(t, top - 12, top + 12, '#c08c5c', '#7e5040'); t.beginPath(); t.roundRect(x - 24, top - 12, w + 48, 22, 5); t.fill();
      t.strokeStyle = '#7e5040'; t.lineWidth = 9; for (const s of [0, 1]) { t.beginPath(); t.moveTo(x + s * w, top + 52); t.lineTo(x + s * w + (s ? -40 : 40), top + 8); t.stroke(); }
      S.lamps.push([x + w / 2, top + 46, 12]);
      if (kind === 0) { for (const y of [b - 60, b - 128]) { t.fillStyle = '#8a5a44'; t.fillRect(x + 8, y, w - 16, 9); for (let q = x + 30; q < x + w - 18; q += 32) jar(t, q, y, 32 + R() * 12, pick(R, ['#c9805a', '#e0a468', '#8fa8a4', '#d98a78'])); } for (let q = x + 34; q < x + w - 20; q += 44) sack(t, q, b + 3, 20, '#d8b684'); }
      else if (kind === 1) { for (const [dx, dy] of [[34, 0], [82, 0], [130, 0], [178, 0], [58, 34], [106, 34], [154, 34], [82, 68], [130, 68]]) if (dx < w - 14) sack(t, x + dx, b + 4 - dy, 24, pick(R, ['#d8b684', '#e4c698', '#c9a070'])); }
      else { barrel(t, x + 46, b + 4, 54, 72); barrel(t, x + 108, b + 4, 54, 72); barrel(t, x + 78, b - 66, 50, 64); t.fillStyle = vgrad(t, b - 60, b, '#ffd878', '#c8923e'); t.beginPath(); t.moveTo(x + 136, b + 4); t.quadraticCurveTo(x + 176, b - 86, x + w + 12, b + 4); t.fill(); }
      x += w + 66 + R() * 40;
    }
    const n = S.near.t, W = S.near.W, fn = waves(W, 96, [16, 3, 1], [6, 7, 0]); ridge(n, W, 300, fn, '#7c5040', '#4a2c30', 80, 230);
    n.strokeStyle = 'rgba(255,206,140,.35)'; n.lineWidth = 3; n.beginPath(); for (let q = 0; q <= W; q += 8) n.lineTo(q, fn(q) + 1); n.stroke();
    for (let q = 0; q < 14; q++) { const X = 50 + q * W / 14 + R() * 60, Y = fn(X % W) + 8; if (X > W - 40) continue; if (q % 3 === 0) sack(n, X, Y, 26, '#c9a070'); else if (q % 3 === 1) jar(n, X, Y, 40 + R() * 14, pick(R, ['#c9805a', '#8fa0a0'])); else { n.fillStyle = '#8c6250'; n.beginPath(); n.ellipse(X, Y, 30, 15, 0, Math.PI, 0); n.fill(); } }
  },
  pond(S, R) {
    const f = S.far.t, FW = S.far.W; for (const [base, c, a, k] of [[150, '#b4dbdc', 44, 3], [206, '#9fd2c4', 30, 4], [248, '#8fc8ac', 16, 6]]) ridge(f, FW, 420, waves(FW, base, [a, k, base], [a * 0.45, k * 2 + 1, 2]), c, lite(c, 0.7), base - a, base + 130);
    const { t, L } = S.mid, b = 356; ridge(t, TOWN_W, 460, waves(TOWN_W, b - 14, [7, 4, 0], [4, 11, 1]), '#a9d694', '#7fbf96', b - 20, b + 30);
    let x = 50;
    while (x < 3080) {
      const k = R();
      if (k < 0.4) { willow(t, x + 80, b, 190 + R() * 40, R); x += 190 + R() * 30; }
      else if (k < 0.56) {   // 紅柱涼亭
        const w = 160; t.fillStyle = '#cbb79c'; t.beginPath(); t.roundRect(x - 8, b - 12, w + 16, 18, 4); t.fill(); for (const q of [10, 48, w - 58, w - 20]) { t.fillStyle = hgrad(t, x + q, x + q + 10, '#a84a4a', '#ee8a72'); t.fillRect(x + q, b - 98, 10, 88); } t.fillStyle = '#d9695e'; t.fillRect(x + 6, b - 40, w - 12, 5); t.fillRect(x + 6, b - 26, w - 12, 4); for (let q = x + 16; q < x + w - 10; q += 12) t.fillRect(q, b - 38, 3, 14);
        t.fillStyle = '#f3dcae'; t.fillRect(x + 4, b - 104, w - 8, 9); S.lamps.push([x + 34, b - 78, 8], [x + w - 34, b - 78, 8]); tiles(t, x, b - 102, w, 34, '#5f9c94', 20, 0.18); tiles(t, x + 40, b - 134, w - 80, 26, '#5f9c94', 14, 0.18); t.fillStyle = '#ffd878'; t.beginPath(); t.arc(x + w / 2, b - 168, 7, 0, 7); t.fill(); x += w + 70 + R() * 30;
      } else if (k < 0.8) { for (let q = 0; q < 8; q++) { const X = x + q * 14 + R() * 6, h = 150 + R() * 80; t.fillStyle = hgrad(t, X, X + 9, '#5f9c70', '#b6dc8e'); t.fillRect(X, b - h, 8, h); t.fillStyle = 'rgba(50,100,80,.4)'; for (let j = 24; j < h; j += 28) t.fillRect(X - 1, b - j, 10, 2.5); for (let j = 0; j < 5; j++) { t.fillStyle = j % 2 ? '#8cc983' : '#6db083'; const Y = b - h + j * 15, s = j % 2 ? 1 : -1; t.beginPath(); t.ellipse(X + 4 + s * 16, Y + 6, 17, 4, s * 0.45, 0, 7); t.fill(); } } x += 150 + R() * 30; }
      else {   // 拱橋
        const w = 210; t.fillStyle = hgrad(t, x, x + w, '#a99a90', '#eadcc2'); t.beginPath(); t.moveTo(x, b + 14); t.quadraticCurveTo(x + w / 2, b - 74, x + w, b + 14); t.lineTo(x + w - 34, b + 14); t.quadraticCurveTo(x + w / 2, b - 40, x + 34, b + 14); t.fill(); t.strokeStyle = '#d9695e'; t.lineWidth = 5; t.beginPath(); t.moveTo(x + 4, b - 14); t.quadraticCurveTo(x + w / 2, b - 98, x + w - 4, b - 14); t.stroke(); for (let q = 1; q < 9; q++) { const u = q / 9, Y = b + 14 - 2 * u * (1 - u) * 88; t.fillStyle = '#d9695e'; t.fillRect(x + w * u - 2, Y - 30, 4, 30); } x += w + 50;
      }
      if (R() < 0.5) bush(t, x - 20, b + 4, 18 + R() * 10, '#8cc983', R, 6);
    }
    // 水面：映出岸邊的倒影
    t.save(); t.translate(0, 2 * (b + 8)); t.scale(1, -1); t.globalAlpha = 0.34; t.drawImage(S.mid.cv, 0, b - 92, TOWN_W, 100, 0, b - 92, TOWN_W, 100); t.restore();
    t.fillStyle = vgrad(t, b + 6, b + 104, 'rgba(150,216,210,.5)', 'rgba(110,190,186,.95)'); t.fillRect(0, b + 6, TOWN_W, 110); t.fillStyle = 'rgba(255,255,255,.5)'; for (let k = 0; k < 130; k++) { t.beginPath(); t.ellipse(R() * TOWN_W, b + 14 + R() * 84, 14 + R() * 26, 1.6, 0, 0, 7); t.fill(); }
    const n = S.near.t, W = S.near.W; n.fillStyle = vgrad(n, 70, 260, '#7cc7bf', '#4f9c98'); n.fillRect(0, 74, W, 230); n.fillStyle = 'rgba(255,255,255,.35)'; for (let k = 0; k < 50; k++) { n.beginPath(); n.ellipse(40 + R() * (W - 80), 84 + R() * 110, 20 + R() * 30, 2, 0, 0, 7); n.fill(); }
    for (let k = 0; k < 34; k++) { const X = 50 + R() * (W - 100), Y = 84 + (k / 34) * 100, r = 24 + R() * 20; n.fillStyle = 'rgba(30,84,90,.26)'; n.beginPath(); n.ellipse(X - 3, Y + 5, r, r * 0.3, 0, 0, 7); n.fill(); n.fillStyle = hgrad(n, X - r, X + r, '#4f9c74', '#a2d882'); n.beginPath(); n.moveTo(X, Y); n.ellipse(X, Y, r, r * 0.3, 0, 0.35, TAU - 0.1); n.fill(); if (R() < 0.42) lotus(n, X, Y - 4, 13 + R() * 6); }
    for (let k = 0; k < 9; k++) reeds(n, 60 + k * W / 9 + R() * 80, 124, 84 + R() * 40, R);
  },
  snow(S, R) {
    const f = S.far.t, FW = S.far.W;
    const peak = (x, y, w, h, c) => { for (const X of [x - FW, x, x + FW]) { const L = [[X - w, y + h], [X - w * 0.5, y + h * 0.48], [X - w * 0.34, y + h * 0.42], [X, y]], Q = [[X + w * 0.26, y + h * 0.3], [X + w * 0.42, y + h * 0.36], [X + w, y + h]]; f.fillStyle = c; f.beginPath(); for (const p of [...L, ...Q]) f.lineTo(...p); f.fill(); f.fillStyle = '#fffaf2'; f.beginPath(); f.moveTo(X, y); f.lineTo(X + w * 0.26, y + h * 0.3); f.lineTo(X + w * 0.42, y + h * 0.36); f.lineTo(X + w * 0.62, y + h * 0.58); f.lineTo(X + w * 0.4, y + h * 0.52); f.lineTo(X + w * 0.3, y + h * 0.66); f.lineTo(X + w * 0.14, y + h * 0.44); f.lineTo(X + w * 0.05, y + h * 0.56); f.closePath(); f.fill(); f.fillStyle = 'rgba(255,255,255,.55)'; f.beginPath(); f.moveTo(X, y); f.lineTo(X - w * 0.22, y + h * 0.28); f.lineTo(X - w * 0.12, y + h * 0.27); f.lineTo(X - w * 0.1, y + h * 0.4); f.lineTo(X + w * 0.05, y + h * 0.3); f.fill(); } };
    for (const [x, y, w] of [[240, 60, 330], [800, 20, 400], [1360, 84, 320], [1880, 34, 380]]) peak(x, y, w, 330, '#a3bfe2'); for (const [x, y, w] of [[60, 160, 280], [540, 140, 320], [1080, 168, 300], [1620, 146, 320], [2140, 170, 270]]) peak(x, y, w, 230, '#8dadd8');
    for (let k = 0; k < 150; k++) pine(f, k * FW / 150 + 8, 330 + R() * 24, 50 + R() * 34, '#8fb2c4', false);
    const { t, L } = S.mid; ridge(t, TOWN_W, 460, waves(TOWN_W, 350, [14, 3, 0], [6, 8, 1]), '#ffffff', '#cddcf0', 330, 440);
    let x = 40; while (x < 3080) {
      const k = R(), b = 366;
      if (k < 0.56) { const n = 2 + Math.floor(R() * 3); for (let q = 0; q < n; q++) pine(t, x + 40 + q * 56, b + (q % 2) * 8, 130 + R() * 90, pick(R, ['#5f9c92', '#6fae98', '#548c90']), true); x += n * 56 + 60 + R() * 30; }
      else if (k < 0.84) {   // 小木屋：窗裡有光、煙囪冒煙
        const w = 150, h = 78, y = b - h; t.fillStyle = '#b08070'; t.fillRect(x + w - 42, y - 62, 20, 40); t.fillStyle = '#fff'; t.beginPath(); t.roundRect(x + w - 45, y - 67, 26, 9, 4); t.fill(); for (let q = 0; q < 5; q++) { t.fillStyle = `rgba(255,255,255,${0.62 - q * 0.1})`; t.beginPath(); t.arc(x + w - 30 + q * 9 + R() * 5, y - 78 - q * 15, 8 + q * 3, 0, 7); t.fill(); }
        wall(t, x, y, w, h, '#c98f6a', 2); t.strokeStyle = 'rgba(80,40,40,.24)'; t.lineWidth = 2; for (let q = y + 13; q < b; q += 13) { t.beginPath(); t.moveTo(x, q); t.lineTo(x + w, q); t.stroke(); }
        win(t, L, x + 22, y + 26, 30, 26, false, '#fff6e6', '#ffd884'); door(t, x + 92, b - 52, 30, 52, '#8c5a48');
        t.fillStyle = hgrad(t, x - 20, x + w + 20, '#b9cdea', '#ffffff'); t.beginPath(); t.moveTo(x - 20, y + 12); t.quadraticCurveTo(x + w * 0.2, y - 34, x + w / 2, y - 54); t.quadraticCurveTo(x + w * 0.8, y - 34, x + w + 20, y + 12); for (let q = 8; q > 0; q--) { const a = x - 20 + (w + 40) * q / 8, c2 = x - 20 + (w + 40) * (q - 1) / 8; t.quadraticCurveTo((a + c2) / 2, y + 24 + (q % 3) * 3, c2, y + 12); } t.fill(); x += w + 80 + R() * 30;
      } else {   // 雪人
        const c = x + 44; for (const [r, yy] of [[34, b - 28], [23, b - 76]]) { const g = t.createRadialGradient(c + r * 0.4, yy - r * 0.4, 2, c, yy, r); g.addColorStop(0, '#fff'); g.addColorStop(1, '#bccfe9'); t.fillStyle = g; t.beginPath(); t.arc(c, yy, r, 0, 7); t.fill(); } t.fillStyle = '#5a5470'; for (const [a, q, r] of [[-7, -80, 2.6], [8, -80, 2.6], [1, -40, 2.6], [1, -28, 2.6]]) { t.beginPath(); t.arc(c + a, b + q, r, 0, 7); t.fill(); } t.fillStyle = '#ef9a5c'; t.beginPath(); t.moveTo(c + 1, b - 76); t.lineTo(c + 19, b - 71); t.lineTo(c + 1, b - 69); t.fill(); t.fillStyle = '#dc6d70'; t.beginPath(); t.roundRect(c - 22, b - 60, 44, 9, 4); t.fill(); t.beginPath(); t.roundRect(c + 8, b - 56, 10, 26, 4); t.fill(); t.fillStyle = '#7a86c0'; t.beginPath(); t.roundRect(c - 14, b - 116, 28, 20, 3); t.fill(); t.beginPath(); t.roundRect(c - 21, b - 100, 42, 6, 3); t.fill(); x += 130 + R() * 30;
      }
    }
    const n = S.near.t, W = S.near.W; for (const [base, a] of [[72, 18], [116, 14]]) { const fn = waves(W, base, [a, 3, base], [a * 0.5, 6, 2]); if (base < 80) for (let k = 0; k < 10; k++) { const X = 60 + k * W / 10 + R() * 50; pine(n, X, fn(X) + 16, 74 + R() * 40, '#5a9490', true); } ridge(n, W, 300, fn, '#ffffff', base < 80 ? '#c4d6ee' : '#a9c0de', base - 16, 230); for (let k = 0; k < 7; k++) { const X = 40 + R() * (W - 80); if (R() < 0.5) { n.strokeStyle = '#a5796a'; n.lineWidth = 3; n.beginPath(); n.moveTo(X, fn(X) + 6); n.lineTo(X + 4, fn(X) - 26); n.moveTo(X + 2, fn(X) - 10); n.lineTo(X + 14, fn(X) - 24); n.stroke(); n.fillStyle = '#e06c6c'; for (const [q, w] of [[4, -28], [14, -26], [9, -18]]) { n.beginPath(); n.arc(X + q, fn(X) + w, 4, 0, 7); n.fill(); } } else { n.fillStyle = hgrad(n, X - 26, X + 26, '#a3b6d4', '#dbe4f0'); n.beginPath(); n.ellipse(X, fn(X) + 8, 26, 17, 0, Math.PI, 0); n.fill(); n.fillStyle = '#fff'; n.beginPath(); n.ellipse(X + 3, fn(X) - 4, 20, 8, 0, Math.PI, 0); n.fill(); } } }
  },
  valley(S, R) {
    const f = S.far.t, FW = S.far.W;
    for (const [base, c, a, k] of [[96, '#a9cfe6', 54, 4], [170, '#93c6cf', 40, 5], [226, '#8cc7ae', 26, 7]]) { ridge(f, FW, 420, (x) => { const u = x / FW * k; return base + a * Math.abs(((u * 2 + base) % 2) - 1) * 1.6 - a * 0.7 + Math.sin(TAU * 13 * x / FW) * 5; }, c, lite(c, 0.8), base - a, base + 150); }
    const { t, L } = S.mid, tops = []; let x = 20;
    while (x < 3060) {
      const w = 140 + R() * 120, top = 96 + R() * 110; const col = pick(R, ['#d9b894', '#cfae98', '#dcc09a']);
      const p = () => { t.beginPath(); t.moveTo(x - 20, 470); t.quadraticCurveTo(x - 2, 300, x + 4, top + 18); t.lineTo(x + w - 4, top + 18); t.quadraticCurveTo(x + w + 4, 300, x + w + 22, 470); t.closePath(); };
      t.fillStyle = hgrad(t, x - 20, x + w + 22, dark(col, 0.42), dark(col, 0.12), lite(col, 0.34)); p(); t.fill(); t.save(); p(); t.clip();
      for (let k = 0; k < 7; k++) { const Y = top + 46 + k * 34 + R() * 10; t.fillStyle = k % 2 ? 'rgba(120,76,96,.13)' : 'rgba(255,240,206,.2)'; t.beginPath(); t.moveTo(x - 30, Y); t.quadraticCurveTo(x + w * 0.4, Y + 12, x + w + 30, Y - 6); t.lineTo(x + w + 30, Y + 9); t.quadraticCurveTo(x + w * 0.4, Y + 27, x - 30, Y + 15); t.fill(); }
      for (let k = 0; k < 4; k++) { const X = x + 14 + R() * (w - 30), Y = top + 40 + R() * 60; t.fillStyle = 'rgba(92,60,90,.18)'; t.beginPath(); t.moveTo(X, Y); t.lineTo(X + 9, Y + 6); t.lineTo(X + 5, Y + 90 + R() * 60); t.lineTo(X - 3, Y + 50); t.fill(); }
      if (R() < 0.42) { const X = x + w * (0.3 + R() * 0.3); t.fillStyle = hgrad(t, X, X + 24, '#b4ddee', '#ffffff', '#cdeaf4'); t.beginPath(); t.moveTo(X + 2, top + 10); t.lineTo(X + 22, top + 10); t.lineTo(X + 27, 470); t.lineTo(X - 4, 470); t.fill(); t.strokeStyle = 'rgba(120,190,220,.5)'; t.lineWidth = 2; for (const q of [7, 14]) { t.beginPath(); t.moveTo(X + q, top + 20); t.lineTo(X + q - 1, 440); t.stroke(); } }
      t.restore();
      t.fillStyle = dark('#7fc070', 0.2); t.beginPath(); t.moveTo(x - 6, top + 8); const n = Math.round(w / 20); for (let k = 0; k < n; k++) t.quadraticCurveTo(x - 6 + (k + 0.5) * (w + 12) / n, top + 40 + (k % 3) * 8, x - 6 + (k + 1) * (w + 12) / n, top + 18); t.lineTo(x + w + 4, top); t.lineTo(x, top); t.fill();
      t.fillStyle = hgrad(t, x, x + w, '#7fc070', '#c4e68c'); t.beginPath(); t.ellipse(x + w / 2, top + 8, w / 2 + 6, 13, 0, 0, 7); t.fill();
      const k = R(); if (k < 0.45) { tree(t, x + w * 0.34, top + 6, 90 + R() * 34, '#7dbd74', R); if (w > 180) pine(t, x + w * 0.74, top + 8, 84, '#5fa588', false); } else if (k < 0.75) { pine(t, x + w * 0.3, top + 8, 100 + R() * 30, '#5fa588', false); pine(t, x + w * 0.56, top + 8, 74, '#6fb58e', false); bush(t, x + w * 0.8, top + 10, 15, '#8fcf7c', R, 5); }
      else { const X = x + w / 2 - 42; wall(t, X, top - 48, 84, 54, '#f6e2c0'); tiles(t, X, top - 46, 84, 34, '#d9705c', 12); win(t, L, X + 12, top - 32, 17, 20, true, '#fff6e0'); door(t, X + 48, top - 32, 22, 38, '#a5694a'); }
      tops.push([x, w, top]); x += w + 60 + R() * 110;
    }
    for (let k = 0; k + 1 < tops.length; k++) { const [a, w, p] = tops[k], [b, , q] = tops[k + 1]; if (Math.abs(p - q) > 60 || b - a - w > 160) continue; const pt = (u) => [a + w - 4 + (b - a - w + 8) * u, p + 10 + (q - p) * u + 96 * u * (1 - u)]; t.strokeStyle = '#8a6250'; t.lineWidth = 2; t.beginPath(); for (let j = 0; j <= 14; j++) { const [X, Y] = pt(j / 14); t.lineTo(X, Y - 15); } t.stroke(); for (let j = 0; j <= 14; j++) { const [X, Y] = pt(j / 14); t.fillStyle = '#b98a62'; t.fillRect(X - 4, Y, 8, 4); t.fillStyle = '#8a6250'; t.fillRect(X - 0.7, Y - 15, 1.4, 15); } }
    // 雲海
    const sea = (g, W, y, c1, c2, st, H) => { g.fillStyle = vgrad(g, y - 30, y + 90, c1, c2); g.beginPath(); g.moveTo(0, H); g.lineTo(0, y); const n = Math.round(W / st); for (let k = 0; k < n; k++) { const X = (k + 0.5) * W / n, r = W / n * (0.56 + 0.14 * Math.sin(k * 2.4)); g.arc(X, y + 6, r, Math.PI, 0); } g.lineTo(W, H); g.fill(); };
    sea(t, TOWN_W, 402, '#ffffff', '#d3e9f1', 92, 470);
    sea(S.near.t, S.near.W, 96, 'rgba(255,255,255,.96)', '#c9e3ee', 130, 300); sea(S.near.t, S.near.W, 168, '#f4fbfb', '#a9cfdc', 170, 300);
  },
  street(S, R) {
    const f = S.far.t, FW = S.far.W; for (const [b, c] of [[196, '#e6cdbb'], [250, '#dcb9a2']]) { let x = 0; while (x < FW) { const w = Math.min(FW - x, 70 + R() * 90), h = 40 + R() * 74; f.fillStyle = hgrad(f, x, x + w, dark(c, 0.1), lite(c, 0.2)); f.fillRect(x, b - h, w + 1, 420); if (R() < 0.5) { f.fillStyle = dark(c, 0.16); f.beginPath(); f.moveTo(x - 4, b - h); f.lineTo(x + w / 2, b - h - 24); f.lineTo(x + w + 4, b - h); f.fill(); } else if (R() < 0.4) { f.fillStyle = dark(c, 0.14); f.fillRect(x + w * 0.4, b - h - 26, 20, 22); f.fillRect(x + w * 0.42, b - h - 6, 3, 8); f.fillRect(x + w * 0.4 + 14, b - h - 6, 3, 8); } f.fillStyle = 'rgba(255,240,206,.5)'; for (let q = 0; q < 3; q++) if (R() < 0.7) f.fillRect(x + 12 + q * w / 3.4, b - h + 18, 9, 12); x += w; } }
    const { t, L } = S.mid, words = ['米店', '茶行', '布莊', '餅舖', '中藥', '雜貨', '冰果', '鐘錶', '書局', '豆花', '木器', '傘店'], sg = ['#c9504a', '#3f8468', '#d08f34', '#4a74a4']; let x = 14, last = -1;
    while (x < 3110) {
      const w = 150 + R() * 56, h = 214 + R() * 56, b = 400, y = b - h, col = pick(R, ['#e0967a', '#edd6b8', '#d98a72', '#e9c7a0', '#cfd3bc']), brick = col === '#e0967a' || col === '#d98a72'; let wi; do wi = Math.floor(R() * words.length); while (wi === last); last = wi; const wd = words[wi], sc = pick(R, sg);
      wall(t, x, y, w, h, col, 2); if (brick) { t.fillStyle = 'rgba(255,232,206,.26)'; for (let q = y + 10; q < b - 90; q += 9) t.fillRect(x, q, w, 1.6); }
      // 山牆：弧形女兒牆＋圓徽章
      const cx = x + w / 2, stone = '#f3e2c8'; t.fillStyle = hgrad(t, x, x + w, dark(stone, 0.2), lite(stone, 0.2)); t.beginPath(); if (R() < 0.6) { t.moveTo(x - 5, y + 4); t.lineTo(x - 5, y - 16); t.lineTo(x + w * 0.22, y - 16); t.quadraticCurveTo(x + w * 0.28, y - 44, cx, y - 46); t.quadraticCurveTo(x + w * 0.72, y - 44, x + w * 0.78, y - 16); t.lineTo(x + w + 5, y - 16); t.lineTo(x + w + 5, y + 4); t.fill(); t.fillStyle = sc; t.beginPath(); t.arc(cx, y - 20, 14, 0, 7); t.fill(); t.fillStyle = '#fff6e0'; t.font = `bold 15px ${FONT}`; t.textAlign = 'center'; t.textBaseline = 'middle'; t.fillText(wd[0], cx, y - 19.5); } else { t.roundRect(x - 5, y - 20, w + 10, 24, 3); t.fill(); t.fillStyle = 'rgba(120,80,80,.25)'; for (let q = x + 6; q < x + w - 4; q += 12) { t.beginPath(); t.roundRect(q, y - 14, 6, 13, 3); t.fill(); } }
      t.fillStyle = 'rgba(70,46,84,.24)'; t.fillRect(x, y + 4, w, 7);
      const n = w > 184 ? 3 : 2; for (let q = 0; q < n; q++) { const X = x + w * (q + 0.5) / n - 12; win(t, L, X, y + 34, 24, 40, R() < 0.5, '#fff2da', '#86a8ac', n < 3 ? '#5f9a86' : null); }
      // 二樓陽台小盆栽
      if (R() < 0.6) { const X = x + w / n / 2 - 22; t.fillStyle = '#8a6250'; t.fillRect(X, y + 88, 44, 4); for (let q = 0; q < 4; q++) bush(t, X + 6 + q * 11, y + 89, 7, pick(R, ['#7fae6c', '#94bf78']), R, 4); t.fillStyle = '#e88f8a'; for (let q = 0; q < 4; q++) { t.beginPath(); t.arc(X + 6 + q * 11, y + 82, 2.4, 0, 7); t.fill(); } }
      // 橫招牌＋騎樓（裡面是暗的、有燈和貨架）
      t.fillStyle = 'rgba(70,46,84,.3)'; t.fillRect(x + 8, b - 102, w - 16, 8); t.fillStyle = hgrad(t, x, x + w, dark(sc, 0.25), sc); t.beginPath(); t.roundRect(x + 8, b - 126, w - 16, 27, 3); t.fill(); t.strokeStyle = 'rgba(255,224,160,.75)'; t.lineWidth = 1.6; t.strokeRect(x + 12, b - 122, w - 24, 19); t.fillStyle = '#fff3d4'; t.font = `bold 17px ${FONT}`; t.textAlign = 'center'; t.textBaseline = 'middle'; t.fillText(wd.split('').join('　'), cx, b - 112);
      const m = 2, aw = (w - 12) / m; for (let q = 0; q < m; q++) { const X = x + 10 + q * aw, W2 = aw - 8; t.fillStyle = vgrad(t, b - 84, b, '#4f3a4e', '#8a6258'); t.beginPath(); t.moveTo(X, b); t.lineTo(X, b - 58); t.quadraticCurveTo(X + W2 / 2, b - 100, X + W2, b - 58); t.lineTo(X + W2, b); t.fill(); L.push([X + 6, b - 54, W2 - 12, 30, 4, 0.55]); t.fillStyle = '#b98a62'; t.fillRect(X + 6, b - 22, W2 - 12, 4); for (let j = 0; j < 4; j++) { t.fillStyle = pick(R, ['#e8b45c', '#d97a64', '#8fb58c', '#f0dcb4']); t.beginPath(); t.roundRect(X + 9 + j * (W2 - 18) / 4, b - 34 + R() * 4, (W2 - 26) / 4, 11, 3); t.fill(); } t.fillStyle = 'rgba(255,246,224,.4)'; t.beginPath(); t.arc(X + W2 / 2, b - 82, 3, 0, 7); t.fill(); }
      if (R() < 0.7) { const X = x + w - 18, wd2 = words[(wi + 5) % words.length], c2 = pick(R, sg); t.fillStyle = 'rgba(70,46,84,.22)'; t.fillRect(X - 5, y + 16, 28, 78); t.fillStyle = hgrad(t, X, X + 28, dark(c2, 0.2), lite(c2, 0.12)); t.beginPath(); t.roundRect(X, y + 12, 28, 78, 4); t.fill(); t.fillStyle = '#fff3d4'; t.font = `bold 19px ${FONT}`; t.fillText(wd2[0], X + 14, y + 34); t.fillText(wd2[1], X + 14, y + 66); }
      x += w + 4;
    }
    const n = S.near.t, W = S.near.W; n.fillStyle = vgrad(n, 84, 240, '#d8b59a', '#a07c6c'); n.fillRect(0, 90, W, 210); n.strokeStyle = 'rgba(110,70,70,.18)'; n.lineWidth = 2; for (let r = 0; r < 5; r++) { const y = 100 + r * r * 5 + r * 12; n.beginPath(); n.moveTo(0, y); n.lineTo(W, y); n.stroke(); for (let q = (r % 2) * 40; q < W; q += 80) { n.beginPath(); n.moveTo(q, y); n.lineTo(q - 8, y + 20 + r * 8); n.stroke(); } }
    for (let k = 0; k < 11; k++) { const X = 70 + k * W / 11 + R() * 40, q = R(); if (q < 0.4) { n.fillStyle = 'rgba(70,46,84,.2)'; n.beginPath(); n.ellipse(X - 4, 98, 30, 6, 0, 0, 7); n.fill(); n.fillStyle = hgrad(n, X - 20, X + 20, '#a85c4c', '#e09a74'); n.beginPath(); n.moveTo(X - 20, 66); n.lineTo(X + 20, 66); n.lineTo(X + 15, 98); n.lineTo(X - 15, 98); n.fill(); bush(n, X, 66, 30, pick(R, ['#7fae6c', '#6fa27a']), R, 7); n.fillStyle = '#f2b0a4'; for (let j = 0; j < 5; j++) { n.beginPath(); n.arc(X - 20 + j * 10, 46 + (j % 2) * 9, 3.4, 0, 7); n.fill(); } } else if (q < 0.7) { for (const [a, b2, c] of [[-24, 98, '#c9a06c'], [8, 98, '#b98a5c'], [-8, 72, '#d9b27c']]) { n.fillStyle = hgrad(n, X + a, X + a + 30, dark(c, 0.25), c); n.beginPath(); n.roundRect(X + a, b2 - 26, 30, 26, 3); n.fill(); n.strokeStyle = 'rgba(80,50,40,.3)'; n.lineWidth = 1.6; n.strokeRect(X + a + 4, b2 - 22, 22, 18); } } else { const up = S.dim ? 36 : 0; n.save(); n.beginPath(); n.rect(X - 60, 0, 120, 300); n.clip(); n.translate(0, up); if (S.dim) S.posts.push([X, 11 + up, 6.5]);   // 夜裡路燈矮一點，光圈才不會被這一層的上緣切掉
      n.fillStyle = '#7a6470'; n.fillRect(X - 3, -30 + 40, 6, 92 - up); n.fillStyle = '#6a5664'; n.beginPath(); n.roundRect(X - 10, 94 - up, 20, 8, 3); n.fill(); const g = n.createRadialGradient(X, 6, 2, X, 6, 40); g.addColorStop(0, 'rgba(255,236,170,.6)'); g.addColorStop(1, 'rgba(255,236,170,0)'); n.fillStyle = g; n.fillRect(X - 40, -34, 80, 80); n.fillStyle = '#fff0c0'; n.beginPath(); n.roundRect(X - 10, 0, 20, 22, 6); n.fill(); n.fillStyle = '#7a6470'; n.beginPath(); n.roundRect(X - 14, -4, 28, 7, 3); n.fill(); n.restore(); } }
  },
};
function cactus(t, x, y, h) { const g = hgrad(t, x - 8, x + 10, '#8aa582', '#c0cc94'); t.strokeStyle = g; t.lineCap = 'round'; t.lineWidth = 14; t.beginPath(); t.moveTo(x, y); t.lineTo(x, y - h); t.stroke(); t.lineWidth = 9; t.beginPath(); t.moveTo(x, y - h * 0.4); t.lineTo(x - 15, y - h * 0.42); t.lineTo(x - 15, y - h * 0.66); t.moveTo(x, y - h * 0.52); t.lineTo(x + 15, y - h * 0.54); t.lineTo(x + 15, y - h * 0.82); t.stroke(); t.fillStyle = '#ecaca4'; t.beginPath(); t.arc(x, y - h - 8, 5, 0, 7); t.fill(); }
function haybale(t, x, y, r) { const g = t.createRadialGradient(x + 6, y - r - 6, 2, x, y - r, r); g.addColorStop(0, '#ffe8a4'); g.addColorStop(1, '#c4903e'); t.fillStyle = g; t.beginPath(); t.arc(x, y - r, r, 0, 7); t.fill(); t.strokeStyle = 'rgba(140,88,40,.4)'; t.lineWidth = 2; for (const k of [0.3, 0.55, 0.8]) { t.beginPath(); t.arc(x, y - r, r * k, 0.4, 5.4); t.stroke(); } }
function sunflower(t, x, y, h) { t.strokeStyle = '#7f9c58'; t.lineWidth = 5; t.beginPath(); t.moveTo(x, y); t.quadraticCurveTo(x - 6, y - h / 2, x, y - h); t.stroke(); for (const s of [-1, 1]) { t.fillStyle = s > 0 ? '#a4bd64' : '#7a9a58'; t.beginPath(); t.ellipse(x + s * 14, y - h * 0.45 - s * 6, 15, 7, s * -0.5, 0, 7); t.fill(); } for (let k = 0; k < 14; k++) { const a = k * TAU / 14; t.fillStyle = k % 2 ? '#ffd45c' : '#eeb23e'; t.beginPath(); t.ellipse(x + Math.cos(a) * 17, y - h + Math.sin(a) * 17, 10, 5, a, 0, 7); t.fill(); } const g = t.createRadialGradient(x + 4, y - h - 4, 1, x, y - h, 13); g.addColorStop(0, '#b87a48'); g.addColorStop(1, '#7a4a38'); t.fillStyle = g; t.beginPath(); t.arc(x, y - h, 12, 0, 7); t.fill(); }
function willow(t, x, b, h, R) { t.fillStyle = hgrad(t, x - 12, x + 12, '#7a5f54', '#b9926c'); t.beginPath(); t.moveTo(x - 15, b); t.quadraticCurveTo(x - 4, b - h * 0.4, x - 12, b - h * 0.72); t.lineTo(x + 10, b - h * 0.72); t.quadraticCurveTo(x + 8, b - h * 0.4, x + 14, b); t.fill(); for (const [n, col, s] of [[17, '#5fa07c', 1.04], [15, '#86c07c', 0.94], [11, '#b6dc8c', 0.78]]) for (let k = 0; k < n; k++) { const u = (k / (n - 1) - 0.5) * 2, x0 = x + u * 24, x1 = x + u * h * 0.46 * s, y0 = b - h * (0.98 - 0.1 * u * u), ln = h * (0.52 + R() * 0.2) * s; t.strokeStyle = col; t.lineWidth = 7 * s; t.lineCap = 'round'; t.beginPath(); t.moveTo(x0, y0 + 8); t.bezierCurveTo(x1 * 0.6 + x0 * 0.4, y0 - 4, x1, y0 + 10, x1 + u * 5, y0 + ln); t.stroke(); } bushTop(t, x, b - h * 0.93, h * 0.2); }
function bushTop(t, x, y, r) { for (const [dx, dy, q, c] of [[-r * 0.7, 6, 0.6, '#6fae7c'], [r * 0.7, 6, 0.6, '#94cc80'], [0, 0, 0.8, '#86c07c'], [r * 0.25, -r * 0.2, 0.44, '#bfe294']]) { t.fillStyle = c; t.beginPath(); t.ellipse(x + dx, y + dy, r * q * 1.2, r * q * 0.8, 0, 0, 7); t.fill(); } }
function lotus(t, x, y, r) { for (const [a, k, c] of [[-1.1, 0.8, '#e88fa8'], [1.1, 0.8, '#f4b0c0'], [-0.6, 1, '#f09cb2'], [0.6, 1, '#fbc4d0'], [0, 1.1, '#ffd9e0']]) { t.save(); t.translate(x, y); t.rotate(a); t.fillStyle = c; t.beginPath(); t.moveTo(0, 0); t.quadraticCurveTo(-r * 0.55, -r * 0.7, 0, -r * 1.4 * k); t.quadraticCurveTo(r * 0.55, -r * 0.7, 0, 0); t.fill(); t.restore(); } }
function reeds(t, x, y, h, R) { for (let k = 0; k < 6; k++) { const X = x + k * 9, l = (R() - 0.5) * 20, q = h * (0.6 + R() * 0.4); t.strokeStyle = k % 2 ? '#86bf80' : '#5a9a7c'; t.lineWidth = 4; t.beginPath(); t.moveTo(X, y); t.quadraticCurveTo(X, y - q / 2, X + l, y - q); t.stroke(); if (k % 2) { t.fillStyle = '#a5744e'; t.beginPath(); t.ellipse(X + l, y - q - 6, 4.5, 13, l * 0.02, 0, 7); t.fill(); } } }

// 地底糧倉：掛著的油燈（光圈＋燈身），最後才畫，不會被染暗
function hangLamp(t, x, y, r, glow) {
  const g = t.createRadialGradient(x, y, 2, x, y, r * 7); g.addColorStop(0, 'rgba(255,190,100,.62)'); g.addColorStop(0.35, 'rgba(255,170,90,.24)'); g.addColorStop(1, 'rgba(255,160,80,0)'); t.fillStyle = g; t.fillRect(x - r * 7, y - r * 7, r * 14, r * 14);
  if (glow) { t.fillStyle = vgrad(t, y - 11, y + 11, '#fff6cc', '#ffcf7c'); t.beginPath(); t.roundRect(x - 9, y - 8, 18, 18, 5); t.fill(); return; }
  t.strokeStyle = '#4a2c2a'; t.lineWidth = 2.5; t.beginPath(); t.moveTo(x, y - r * 2.4); t.lineTo(x, y - r); t.stroke();
  t.fillStyle = vgrad(t, y - r, y + r, '#fff2b8', '#ffb052'); t.beginPath(); t.roundRect(x - r * 0.7, y - r, r * 1.4, r * 2, r * 0.45); t.fill(); t.fillStyle = '#5c3a30'; t.beginPath(); t.roundRect(x - r * 0.85, y - r * 1.25, r * 1.7, r * 0.42, 2); t.roundRect(x - r * 0.85, y + r * 0.86, r * 1.7, r * 0.4, 2); t.fill();
}
// 一袋一袋的糧食
function sack(t, x, y, r, col) { t.fillStyle = hgrad(t, x - r, x + r, dark(col, 0.4), col, lite(col, 0.3)); t.beginPath(); t.moveTo(x - r * 0.8, y); t.bezierCurveTo(x - r * 1.25, y - r * 0.7, x - r * 0.8, y - r * 1.5, x - r * 0.3, y - r * 1.55); t.lineTo(x - r * 0.42, y - r * 1.95); t.lineTo(x + r * 0.42, y - r * 1.95); t.lineTo(x + r * 0.3, y - r * 1.55); t.bezierCurveTo(x + r * 0.8, y - r * 1.5, x + r * 1.25, y - r * 0.7, x + r * 0.8, y); t.closePath(); t.fill(); t.strokeStyle = '#a8553e'; t.lineWidth = r * 0.12; t.beginPath(); t.moveTo(x - r * 0.34, y - r * 1.55); t.lineTo(x + r * 0.34, y - r * 1.55); t.stroke(); }
function barrel(t, x, y, w, h) { t.fillStyle = hgrad(t, x - w / 2, x + w / 2, '#6f4438', '#a8704a', '#d09a62'); t.beginPath(); t.moveTo(x - w * 0.42, y); t.quadraticCurveTo(x - w * 0.6, y - h / 2, x - w * 0.42, y - h); t.lineTo(x + w * 0.42, y - h); t.quadraticCurveTo(x + w * 0.6, y - h / 2, x + w * 0.42, y); t.closePath(); t.fill(); t.strokeStyle = '#5a4450'; t.lineWidth = 4; for (const k of [0.2, 0.8]) { t.beginPath(); t.moveTo(x - w * 0.49, y - h * k); t.quadraticCurveTo(x, y - h * k + 4, x + w * 0.49, y - h * k); t.stroke(); } }

// 畫面上緣垂下來的東西（燈籠串、彩旗、柳條、冰柱、藤葉）：離鏡頭最近，顏色最飽，跟著鏡頭跑最快
function garland(theme, tod, R) {
  const W = 1800, [cv, n] = mk(W, 240); n.lineCap = 'round';
  const lamp = (x, y, c, r) => { if (tod !== 'day') { const g = n.createRadialGradient(x, y, 3, x, y, r * 4); g.addColorStop(0, `rgba(255,190,110,${tod === 'night' ? 0.5 : 0.26})`); g.addColorStop(1, 'rgba(255,190,110,0)'); n.fillStyle = g; n.fillRect(x - r * 4, y - r * 4, r * 8, r * 8); }
    n.strokeStyle = '#6a4a40'; n.lineWidth = 2; n.beginPath(); n.moveTo(x, y - r * 1.7); n.lineTo(x, y); n.stroke(); const g = n.createRadialGradient(x + r * 0.3, y - r * 0.2, 1, x, y, r * 1.2); g.addColorStop(0, tod === 'day' ? lite(c, 0.55) : '#fff2b8'); g.addColorStop(0.5, c); g.addColorStop(1, dark(c, 0.35)); n.fillStyle = g; n.beginPath(); n.ellipse(x, y, r, r * 1.12, 0, 0, 7); n.fill(); n.strokeStyle = 'rgba(110,40,30,.28)'; n.lineWidth = 1.4; for (const k of [0.4, 0.8]) { n.beginPath(); n.ellipse(x, y, r * k, r * 1.1, 0, 0, 7); n.stroke(); } n.fillStyle = '#8a5a40'; n.beginPath(); n.roundRect(x - r * 0.5, y - r * 1.28, r, 5, 2); n.roundRect(x - r * 0.45, y + r * 0.98, r * 0.9, 5, 2); n.fill(); n.strokeStyle = '#e8a04c'; n.lineWidth = 2; n.beginPath(); n.moveTo(x, y + r * 1.3); n.lineTo(x, y + r * 1.8); n.stroke(); };
  const cols = theme === 'street' ? ['#e2584a'] : ['#f07a62', '#f6c254', '#f07a62', '#8cc4a8'];
  if (theme === 'town' || theme === 'street') for (let k = 0; k < 4; k++) { const x0 = k * 450, y0 = 24, d = 80; n.strokeStyle = '#6a4a40'; n.lineWidth = 3; n.beginPath(); n.moveTo(x0, y0); n.quadraticCurveTo(x0 + 225, y0 + d, x0 + 450, y0); n.stroke(); for (let j = 1; j < 6; j++) { const u = j / 6; lamp(x0 + 450 * u, y0 + 2 * d * u * (1 - u) + 32, cols[(j + k) % cols.length], j % 2 ? 17 : 14); } }
  if (theme === 'cave') {   // 地底：頂上一排木梁和垂下來的根
    n.fillStyle = vgrad(n, 0, 40, '#2a1822', '#4a2e2c'); n.beginPath(); n.moveTo(0, 0); for (let q = 0; q <= W; q += 15) n.lineTo(q, 30 + 7 * Math.sin(q / W * TAU * 7) + 4 * Math.sin(q / W * TAU * 19)); n.lineTo(W, 0); n.fill();
    for (let k = 0; k < 26; k++) { const x = 20 + k * 69 + R() * 24, l = 34 + R() * 52, b = (R() - 0.5) * 26; n.strokeStyle = k % 2 ? '#6e4a3a' : '#553630'; n.lineWidth = 2.4 + R() * 2; n.beginPath(); n.moveTo(x, 18); n.quadraticCurveTo(x + b, 18 + l * 0.5, x + b * 0.4, 18 + l); n.stroke(); }
    for (let k = 0; k < 6; k++) { const x = k * 300 + 40; n.fillStyle = vgrad(n, 0, 34, '#5c3a30', '#8a5a40'); n.beginPath(); n.roundRect(x, -6, 200, 32, 6); n.fill(); n.fillStyle = 'rgba(255,214,150,.28)'; n.fillRect(x + 6, 20, 188, 3); }
  }
  if (theme === 'farm') for (let k = 0; k < 4; k++) { const x0 = k * 450, y0 = 14, d = 74; n.strokeStyle = '#8a6250'; n.lineWidth = 3; n.beginPath(); n.moveTo(x0, y0); n.quadraticCurveTo(x0 + 225, y0 + d, x0 + 450, y0); n.stroke(); for (let j = 1; j < 11; j++) { const u = j / 11, x = x0 + 450 * u, y = y0 + 2 * d * u * (1 - u), c = ['#e8806c', '#f4c65e', '#86bf9d', '#86b2d0', '#eba0ae'][(j + k) % 5]; n.fillStyle = hgrad(n, x - 15, x + 15, dark(c, 0.25), c, lite(c, 0.3)); n.beginPath(); n.moveTo(x - 15, y); n.lineTo(x + 15, y); n.quadraticCurveTo(x + 6, y + 20, x + 1, y + 34); n.quadraticCurveTo(x - 7, y + 18, x - 15, y); n.fill(); } }
  if (theme === 'pond') for (let k = 0; k < 17; k++) { const x = 40 + k * 104 + R() * 40, l = (k % 3 ? 60 : 120) + R() * 70; n.strokeStyle = '#6fa46c'; n.lineWidth = 3; n.beginPath(); n.moveTo(x, -8); n.quadraticCurveTo(x + 12, l / 2, x + 3, l); n.stroke(); for (let u = 0.1; u < 1; u += 0.09) { const X = x + 24 * u * (1 - u) + 3 * u * u, s = Math.round(u * 100 / 9) % 2 ? 1 : -1; n.fillStyle = s > 0 ? '#a8d680' : '#6fb07c'; n.beginPath(); n.ellipse(X + s * 8, l * u + 6, 11, 3.8, s * 0.9, 0, 7); n.fill(); } }
  if (theme === 'snow') { n.fillStyle = vgrad(n, 0, 34, '#ffffff', '#cfdff3'); n.beginPath(); n.moveTo(0, 0); n.lineTo(0, 14); for (let k = 0; k < 30; k++) n.quadraticCurveTo(k * 60 + 30, 22 + (k % 3) * 10, k * 60 + 60, 14); n.lineTo(W, 0); n.fill(); for (let k = 0; k < 40; k++) { const x = 22 + k * 45, l = 24 + R() * 54, w = 5 + R() * 4; n.fillStyle = hgrad(n, x - w, x + w, '#9cc4e8', '#e4f4ff', '#ffffff'); n.beginPath(); n.moveTo(x - w, 14); n.lineTo(x + w, 14); n.quadraticCurveTo(x + w * 0.5, l * 0.7, x, 14 + l); n.quadraticCurveTo(x - w * 0.6, l * 0.7, x - w, 14); n.fill(); } }
  if (theme === 'valley') for (let k = 0; k < 14; k++) { const x = 40 + k * 126 + R() * 40, l = 40 + R() * 90; n.strokeStyle = '#5f9a5c'; n.lineWidth = 3.4; n.beginPath(); n.moveTo(x, -6); n.quadraticCurveTo(x + 14, l * 0.5, x + 4, l); n.stroke(); for (let j = 0; j < 6; j++) { const u = (j + 0.6) / 6, s = j % 2 ? 1 : -1, X = x + 10 * Math.sin(u * 3) + s * 9, Y = l * u; n.fillStyle = s > 0 ? '#a4d67c' : '#6fb070'; n.beginPath(); n.moveTo(X - s * 9, Y); n.quadraticCurveTo(X, Y - 11, X + s * 9, Y + 4); n.quadraticCurveTo(X - s * 2, Y + 9, X - s * 9, Y); n.fill(); } }
  if (tod === 'night' && theme !== 'town' && theme !== 'street') { n.globalCompositeOperation = 'source-atop'; const [c, a] = NIGHT_OF[theme].tint; n.fillStyle = rgba(c, a * 0.85); n.fillRect(0, 0, W, 240); }   // 夜裡垂下來的枝葉也要暗下來
  return cv;
}
// 雲：幾團圓球疊起來，上面亮、底部帶冷色，沒有外框
function cloudImg([a, b], R, soft) {
  const [cv, t] = mk(330, 150), n = 7 + Math.floor(R() * 3), p = []; for (let k = 0; k < n; k++) { const u = (k + 0.5) / n; p.push([40 + u * 250, 104 - Math.sin(u * Math.PI) * (24 + R() * 26), 20 + Math.sin(u * Math.PI) * (18 + R() * 14)]); }
  t.fillStyle = vgrad(t, 30, 132, a, b); t.beginPath(); for (const [x, y, r] of p) { t.moveTo(x + r, y); t.arc(x, y, r, 0, 7); } t.fill(); t.beginPath(); t.roundRect(26, 98, 278, 30, 15); t.fill();
  // 亮面：所有圓球合成一條路徑一次填，才不會疊出一圈一圈的邊
  t.globalCompositeOperation = 'source-atop'; t.fillStyle = vgrad(t, 30, 108, rgba(lite(a, 0.45), 1), rgba(lite(a, 0.45), 0)); t.beginPath(); for (const [x, y, r] of p) { t.moveTo(x + r * 1.02, y - r * 0.16); t.arc(x + r * 0.16, y - r * 0.16, r * 0.86, 0, 7); } t.fill();
  if (soft) { t.globalCompositeOperation = 'destination-in'; t.fillStyle = vgrad(t, 70, 130, 'rgba(0,0,0,1)', 'rgba(0,0,0,0)'); t.fillRect(0, 0, 330, 150); }   // 夜裡的雲是半透明的，底部要淡掉，才不會把月亮切成一半
  return cv;
}

export function sceneTod(theme, levelNo) { return theme !== 'town' ? (levelNo < 9 ? 'day' : theme === 'farm' ? 'cave' : 'night') : levelNo <= 4 ? 'day' : levelNo <= 8 ? 'dusk' : 'night'; }

export class Scene {
  constructor(theme, tod, seed) {
    this.theme = theme; this.tod = tod; const look = this.look = lookOf(theme, tod), R = rng([...String(seed)].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7) >>> 0);
    for (let k = 0; k < 5; k++) R();
    const lay = (W, H) => { const [cv, t] = mk(W, H); return { cv, t, W, H, L: [] }; };
    const S = this.S = { far: lay(2400, 420), mid: lay(TOWN_W, 470), near: lay(2000, 300), spin: [], lamps: [], posts: [], dim: tod === 'night' };
    if (theme === 'town') for (const [base, c, a] of [[176, '#f0cf9e', 34], [232, '#ecc48c', 22]]) { ridge(S.far.t, 2400, 420, waves(2400, base, [a, 2, base], [a * 0.5, 5, 1]), lite(c, 0.4), c, base - a, base + 90); }
    PAINT[tod === 'cave' ? 'cave' : theme](S, R);
    // 空氣感：每一層往下慢慢溶進霧裡，越遠的越淡；傍晚、夜裡整層再染一次色
    const wash = (l, fn) => { l.t.save(); l.t.globalCompositeOperation = 'source-atop'; fn(l.t); l.t.restore(); };
    wash(S.far, (t) => { t.fillStyle = rgba(look.haze, 0.34); t.fillRect(0, 0, 2400, 420); t.fillStyle = vgrad(t, 120, 330, rgba(look.haze, 0), look.haze); t.fillRect(0, 0, 2400, 420); });
    wash(S.mid, (t) => { t.fillStyle = rgba(look.haze, 0.2); t.fillRect(0, 0, TOWN_W, 470); t.fillStyle = vgrad(t, 240, 430, rgba(look.haze, 0), rgba(look.haze, theme === 'pond' ? 0.2 : 0.55)); t.fillRect(0, 0, TOWN_W, 470); });
    wash(S.near, (t) => { t.fillStyle = vgrad(t, 60, 290, rgba(look.floor[1], 0), look.floor[1]); t.fillRect(0, 0, 2000, 300); });
    if (look.tint) { const [c, a] = look.tint; for (const [l, k] of [[S.far, 0.9], [S.mid, 1], [S.near, 1]]) wash(l, (t) => { t.fillStyle = rgba(c, a * k); t.fillRect(0, 0, l.W, l.H); }); }
    // 亮著的窗：傍晚零星、夜裡大多亮
    const lit = tod === 'night' ? 0.8 : tod === 'dusk' ? 0.6 : theme === 'farm' ? 0.6 : theme === 'snow' ? 1 : theme === 'street' ? 0.25 : 0;
    if (tod === 'night' || tod === 'cave') { for (const [x, y, r] of S.lamps) hangLamp(S.mid.t, x, y, r); for (const [x, y, r] of S.posts) hangLamp(S.near.t, x, y, r, true); }
    const m = S.mid.t; for (const [x, y, w, h, r, k = 1] of S.mid.L) { if (R() >= lit) continue; m.save(); m.globalAlpha = k; const cx = x + w / 2, cy = y + h / 2, q = Math.max(w, h) * 1.9; const g = m.createRadialGradient(cx, cy, 2, cx, cy, q); g.addColorStop(0, `rgba(255,196,110,${tod === 'night' ? 0.55 : 0.34})`); g.addColorStop(1, 'rgba(255,196,110,0)'); m.fillStyle = g; m.fillRect(cx - q, cy - q, q * 2, q * 2); m.fillStyle = vgrad(m, y, y + h, '#fff0b4', '#ffbe64'); m.beginPath(); m.roundRect(x, y, w, h, r); m.fill(); m.strokeStyle = 'rgba(150,84,50,.7)'; m.lineWidth = 1.8; m.beginPath(); m.moveTo(cx, y); m.lineTo(cx, y + h); m.moveTo(x, y + h * 0.52); m.lineTo(x + w, y + h * 0.52); m.stroke(); m.restore(); }
    this.top = garland(tod === 'cave' ? 'cave' : theme, tod === 'night' ? tod : theme === 'farm' ? 'day' : theme === 'street' ? 'dusk' : tod, R);
    this.clouds = [0, 1, 2].map(() => cloudImg(look.cloud, R, look.moon));
    this.puffs = Array.from({ length: look.cave ? 0 : 7 }, (_, i) => ({ x: R() * 2600, y: 34 + R() * 190, s: 0.5 + R() * 0.7, v: 5 + R() * 8, k: i % 3 }));
    this.stars = tod === 'night' ? Array.from({ length: 80 }, () => [R() * 1600, R() * 380, 0.7 + R() * 1.7, R() * 6]) : null;
    this.fly = tod === 'night' && theme !== 'snow';   // 夜裡飄的是螢火蟲，不是葉子和花粉
    const mote = this.fly ? (theme === 'town' ? ['#ffe39a'] : ['#ffe39a', '#dcf59a']) : { town: ['#fff2cc'], farm: ['#ffe9a8'], pond: ['#ffffff', '#fbd0dc'], snow: ['#ffffff'], valley: ['#a4d67c', '#f6c86c', '#d6ec9c'], street: ['#fff0c8'] }[theme];
    this.motes = Array.from({ length: theme === 'snow' ? 90 : theme === 'valley' && !this.fly ? 26 : 34 }, () => [R() * 1600, R() * VH, 1.2 + R() * (theme === 'snow' ? 3.4 : 2), 8 + R() * 34, R() * 6, pick(R, mote)]);
    for (const l of [S.far, S.mid, S.near]) l.t = null;
    this.over = null; this.sky = null;
  }
  // 天空和光線的底圖跟畫面寬度有關，第一次用到才畫
  prep(VW) {
    if (this.sky && this.sky.width === VW) return;
    const { sky, sun, glow } = this.look, [cv, t] = mk(VW, VH), g = t.createLinearGradient(0, 0, 0, VH * 0.86); sky.forEach((c, i) => g.addColorStop([0, 0.34, 0.74, 1][i], c)); t.fillStyle = g; t.fillRect(0, 0, VW, VH); this.sky = cv;
    const [sc, s] = mk(720, 720), q = s.createRadialGradient(360, 360, sun[3] * 0.6, 360, 360, 350); q.addColorStop(0, rgba(glow, this.look.moon ? 0.5 : 0.85)); q.addColorStop(0.3, rgba(glow, this.look.moon ? 0.18 : 0.36)); q.addColorStop(1, rgba(glow, 0)); s.fillStyle = q; s.fillRect(0, 0, 720, 720);
    if (this.look.moon) { s.fillStyle = sun[0]; s.beginPath(); s.arc(360, 360, sun[3], 0, 7); s.fill(); s.fillStyle = 'rgba(214,190,150,.4)'; for (const [a, b, r] of [[-12, -8, 9], [12, 12, 7], [10, -18, 5], [-10, 18, 5]]) { s.beginPath(); s.arc(360 + a, 360 + b, r, 0, 7); s.fill(); } }
    else if (!this.look.cave) { const d = s.createRadialGradient(360, 360, 4, 360, 360, sun[3]); d.addColorStop(0, '#fffef4'); d.addColorStop(0.75, sun[0]); d.addColorStop(1, rgba(sun[0], 0.75)); s.fillStyle = d; s.beginPath(); s.arc(360, 360, sun[3], 0, 7); s.fill(); }
    if (this.look.aurora) this.look.aurora.forEach((col, i) => { // 雪原的極光：一片一片直直的光簾，底邊亮、往上淡掉
      for (let x = -20; x < VW; x += 4) { const u = x / VW, y = 150 + i * 34 + Math.sin(u * 5 + i * 1.7) * 44 + Math.sin(u * 13 + i) * 12, h = 120 + 46 * Math.sin(u * 23 + i * 2), a = 0.42 * (0.55 + 0.45 * Math.sin(u * 9 + i * 2.4)); t.fillStyle = vgrad(t, y - h, y, rgba(col, 0), rgba(col, a)); t.fillRect(x, y - h, 4, h); t.fillStyle = vgrad(t, y, y + 26, rgba(col, a), rgba(col, 0)); t.fillRect(x, y, 4, 26); }
    });
    t.drawImage(sc, VW * sun[1] - 360, sun[2] - 360);   // 太陽直接畫進天空：少貼一張大圖，舊手機比較順
    // 蓋在最上面的光：右上斜斜灑下來的光束、四角稍微壓暗
    const [ov, o] = mk(VW / 2, VH / 2); o.scale(0.5, 0.5); const ray = this.look.ray; o.save(); o.translate(VW * sun[1], -60); o.rotate(0.5);
    for (const [x, w, a] of [[-250, 90, 0.12], [-110, 50, 0.09], [10, 130, 0.13], [210, 60, 0.08]]) { const L = o.createLinearGradient(0, 0, 0, 760); L.addColorStop(0, ray + a * (this.look.moon ? 0.6 : 1) + ')'); L.addColorStop(1, ray + '0)'); o.fillStyle = L; o.beginPath(); o.moveTo(x, -80); o.lineTo(x + w * 0.6, -80); o.lineTo(x + w * 1.4, 800); o.lineTo(x - w * 0.4, 800); o.fill(); } o.restore();
    const v = o.createRadialGradient(VW / 2, VH * 0.46, VH * 0.5, VW / 2, VH * 0.46, VW * 0.66), vc = this.tod === 'night' ? '20,22,60' : this.tod === 'cave' ? '24,10,18' : '96,54,60'; v.addColorStop(0, `rgba(${vc},0)`); v.addColorStop(1, `rgba(${vc},.2)`); o.fillStyle = v; o.fillRect(0, 0, VW, VH); this.over = ov;
  }
  // cx、cy＝鏡頭中心（格）
  draw(c, VW, cx, cy, time) {
    this.prep(VW); const S = this.S, look = this.look, px = cx * 58, dy = (p) => -cy * 58 * p * 0.35;
    c.drawImage(this.sky, 0, 0);
    if (this.stars) { c.fillStyle = '#fff6dc'; for (const [x, y, r, ph] of this.stars) { c.globalAlpha = 0.35 + 0.5 * (0.5 + 0.5 * Math.sin(time * 1.8 + ph)); c.beginPath(); c.arc(((x - cx * 1.2) % 1600 + 1600) % 1600, y - cy, r, 0, 7); c.fill(); } c.globalAlpha = 1; }
    c.globalAlpha = look.moon ? 0.6 : 0.94;
    for (const p of this.puffs) { const x = ((p.x + time * p.v - cx * 9) % 2600 + 2600) % 2600 - 400, s = p.s; c.drawImage(this.clouds[p.k], x, p.y - cy * 3, 330 * s, 150 * s); }
    c.globalAlpha = 1;
    const layer = (l, par, y, H = l.H) => { const Y = y + dy(par); const w = l.W - 1; let x = ((-px * par) % w + w) % w - w; for (; x < VW; x += w) if (x + l.W > 0) { const a = Math.max(0, -x), b = Math.min(l.W, VW - x); c.drawImage(l.cv, a, 0, b - a, H, x + a, Y, b - a, H); } return Y + l.H; };
    layer(S.far, 0.1, 232, 360);
    layer(S.mid, 0.28, 218);
    // 風車的葉片（慢慢轉）
    for (const [sx, sy] of S.spin) { const X = ((sx - px * 0.28) % TOWN_W + TOWN_W) % TOWN_W, Y = 218 + dy(0.28) + sy; if (X > VW + 120) continue; c.save(); c.translate(X, Y); c.rotate(time * 0.5 + sx); for (let k = 0; k < 4; k++) { c.rotate(Math.PI / 2); c.fillStyle = '#8f6b62'; c.fillRect(-2, -84, 4, 84); c.fillStyle = k % 2 ? '#fff0d4' : '#f0cfae'; c.beginPath(); c.roundRect(2, -84, 18, 62, 3); c.fill(); } c.fillStyle = '#e8a862'; c.beginPath(); c.arc(0, 0, 8, 0, 7); c.fill(); c.restore(); }
    const b = layer(S.near, 0.46, 520); if (b < VH) { c.fillStyle = this.floorCol || (this.floorCol = look.tint ? mix(look.floor[1], look.tint[0], look.tint[1]) : look.floor[1]); c.fillRect(0, b - 1, VW, VH - b + 1); }
    { const w = 1800, x0 = ((-px * 0.62) % w + w) % w - w; for (let x = x0; x < VW; x += w) c.drawImage(this.top, x, -4 + dy(0.62) * 0.35); }
  }
  // 地形和角色都畫完之後：飄在空中的小光點、葉子、雪，再蓋一層光
  drawOver(c, VW, cx, cy, time, light = true) {
    const th = this.fly ? 'fly' : this.theme;
    for (const [x0, y0, r, v, ph, col] of this.motes) {
      const W = 1640, fall = th === 'snow' ? v * 1.4 : th === 'valley' ? 0 : -v * 0.35, blow = th === 'valley' ? v * 2 : 0;
      const x = ((x0 + time * blow + Math.sin(time * 0.7 + ph) * 16 - cx * 40) % W + W) % W - 20, y = ((y0 + time * fall + Math.sin(time * 1.1 + ph) * 12 - cy * 24) % (VH + 20) + VH + 20) % (VH + 20) - 10; if (x > VW + 20) continue;
      c.fillStyle = col;
      if (th === 'valley') { c.globalAlpha = 0.9; c.save(); c.translate(x, y); c.rotate(time * 1.6 + ph); c.beginPath(); c.ellipse(0, 0, r * 2.4, r, 0, 0, 7); c.fill(); c.restore(); }
      else { c.globalAlpha = th === 'snow' ? 0.85 : 0.25 + 0.4 * (0.5 + 0.5 * Math.sin(time * 1.7 + ph)); c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
    }
    c.globalAlpha = 1; if (light) c.drawImage(this.over, 0, 0, VW, VH);
  }
}
