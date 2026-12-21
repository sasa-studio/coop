// 程式畫的造型：樹、石頭、沙堡塔、紙飛機、道具圖示、技能圖示。
// 規則跟角色貼圖一樣：白色貼紙邊 → 平塗上色 → 深咖啡外框，再一點亮面。
import { cv, sticker, shape, ell, rr, lin, INK, S, buildSprites } from '../../rts/js/sprites.js';
import { minion, drawBanner } from '../../rts/js/minions.js';
import { rng } from '../../rts/js/util.js';

export const HERO_COLOR = {
  sasa: '#e7c27a', mimi: '#f2a15f', guadi: '#6fcf7f', shaishai: '#ffd23f', hulu: '#7a5a48',
  gaga: '#3f7fd9', shishi: '#f0a23c', dangdang: '#f5cf5b', lili: '#ff8fab', mianmian: '#9fd3ff',
};

// ---------- 樹（圓圓的樹冠） ----------
function tree(v, dark) {
  const R = rng(Math.floor(v * 1e6) + 3);
  const W = 150, H = 170; const [c, g] = cv(W, H);
  const cx = W / 2, by = H - 14;
  // 樹幹
  sticker(g, (g) => { g.beginPath(); g.moveTo(cx - 9, by); g.quadraticCurveTo(cx - 6, by - 30, cx - 8, by - 52); g.lineTo(cx + 8, by - 52); g.quadraticCurveTo(cx + 6, by - 30, cx + 10, by); g.closePath(); }, lin(g, cx - 10, 0, cx + 10, 0, [[0, '#a7744a'], [1, '#7d5232']]), 2.2, 4);
  const top = dark ? ['#6fae6a', '#3f7c4f'] : ['#9bd77c', '#4f9a55'];
  const blobs = [];
  const n = 5 + Math.floor(R() * 3);
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + R(); blobs.push([cx + Math.cos(a) * (26 + R() * 10), by - 92 + Math.sin(a) * (20 + R() * 8), 26 + R() * 10]); }
  blobs.push([cx, by - 96, 36]);
  const crown = (g) => { g.beginPath(); for (const [x, y, r] of blobs) { g.moveTo(x + r, y); g.arc(x, y, r, 0, Math.PI * 2); } };
  // 白邊＋外框要包住整團：先畫粗白、粗墨，再填色
  g.save(); crown(g); g.strokeStyle = '#fffaf0'; g.lineWidth = 9; g.stroke(); g.restore();
  g.save(); crown(g); g.strokeStyle = INK; g.lineWidth = 4.4; g.stroke(); g.restore();
  crown(g); g.fillStyle = lin(g, 0, by - 140, 0, by - 60, [[0, top[0]], [1, top[1]]]); g.fill();
  // 亮面與葉紋
  for (const [x, y, r] of blobs) { ell(g, x - r * 0.3, y - r * 0.35, r * 0.42, r * 0.26, -0.5); g.fillStyle = 'rgba(255,255,255,0.22)'; g.fill(); }
  g.strokeStyle = 'rgba(40,80,45,0.35)'; g.lineWidth = 1.4;
  for (let i = 0; i < 7; i++) { const x = cx + (R() - 0.5) * 70, y = by - 96 + (R() - 0.5) * 50; g.beginPath(); g.arc(x, y, 5, 0.2, 1.6); g.stroke(); }
  // 果子或小花
  if (R() < 0.45) for (let i = 0; i < 3; i++) { const x = cx + (R() - 0.5) * 60, y = by - 100 + (R() - 0.5) * 40; ell(g, x, y, 3.4, 3.4); g.fillStyle = R() < 0.5 ? '#ff8a8a' : '#fff1a8'; g.fill(); g.strokeStyle = INK; g.lineWidth = 1; g.stroke(); }
  return { c, w: W, h: H, ax: cx, ay: by };
}
function rock(v) {
  const R = rng(Math.floor(v * 1e6) + 9);
  const W = 120, H = 90; const [c, g] = cv(W, H);
  const cx = W / 2, by = H - 12;
  const pts = []; const n = 7;
  for (let i = 0; i < n; i++) { const a = Math.PI + (i / (n - 1)) * Math.PI; pts.push([cx + Math.cos(a) * (40 + R() * 10), by - 6 + Math.sin(a) * (34 + R() * 14)]); }
  const path = (g) => { g.beginPath(); g.moveTo(cx - 46, by); for (const [x, y] of pts) g.lineTo(x, y); g.lineTo(cx + 46, by); g.quadraticCurveTo(cx, by + 8, cx - 46, by); g.closePath(); };
  sticker(g, path, lin(g, 0, by - 50, 0, by, [[0, '#d9d4cc'], [1, '#9c958c']]), 2.4, 5);
  g.strokeStyle = 'rgba(61,43,34,0.35)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(cx - 10, by - 36); g.lineTo(cx - 2, by - 20); g.lineTo(cx + 12, by - 14); g.stroke();
  ell(g, cx - 14, by - 34, 12, 5, -0.4); g.fillStyle = 'rgba(255,255,255,0.4)'; g.fill();
  // 青苔
  ell(g, cx + 16, by - 30, 10, 4, 0.3); g.fillStyle = 'rgba(120,170,90,0.6)'; g.fill();
  return { c, w: W, h: H, ax: cx, ay: by };
}

// ---------- 沙堡塔 ----------
function towerArt(color, tier) {
  const W = 130, H = tier === 't2' ? 200 : 180; const [c, g] = cv(W, H);
  const cx = W / 2, by = H - 16, top = by - (tier === 't2' ? 120 : 104);
  sticker(g, (g) => ell(g, cx, by, 52, 18), lin(g, 0, by - 18, 0, by + 18, [[0, '#efd9a6'], [1, '#c9a46b']]), 2.2, 4);
  const body = (g) => { g.beginPath(); g.moveTo(cx - 34, by); g.lineTo(cx - 28, top); g.lineTo(cx + 28, top); g.lineTo(cx + 34, by); g.ellipse(cx, by, 34, 11, 0, 0, Math.PI); g.closePath(); };
  sticker(g, body, lin(g, cx - 34, 0, cx + 34, 0, [[0, '#f8e6bb'], [0.6, '#eccd90'], [1, '#c99f66']]));
  g.strokeStyle = 'rgba(140,95,50,0.35)'; g.lineWidth = 1.1;
  for (let r = 0; r < 5; r++) { const y = by - 14 - r * 20; g.beginPath(); g.moveTo(cx - 32 + r, y); g.quadraticCurveTo(cx, y + 5, cx + 32 - r, y); g.stroke(); }
  // 城垛
  for (let i = -2; i <= 2; i++) sticker(g, (g) => rr(g, cx + i * 13 - 6, top - 14, 12, 16, 3), '#f3dcaa', 2, 0);
  sticker(g, (g) => rr(g, cx - 36, top - 2, 72, 10, 4), '#e5c487', 2, 0);
  // 隊伍色的窗與旗
  sticker(g, (g) => { g.beginPath(); g.moveTo(cx - 9, by - 46); g.lineTo(cx - 9, by - 62); g.arc(cx, by - 62, 9, Math.PI, 0); g.lineTo(cx + 9, by - 46); g.closePath(); }, color, 2, 0);
  ell(g, cx - 3, by - 60, 2, 3); g.fillStyle = 'rgba(255,255,255,0.7)'; g.fill();
  // 門
  sticker(g, (g) => { g.beginPath(); g.moveTo(cx - 11, by + 8); g.lineTo(cx - 11, by - 10); g.arc(cx, by - 10, 11, Math.PI, 0); g.lineTo(cx + 11, by + 8); g.closePath(); }, '#7b5234', 2, 0);
  if (tier === 't2') { sticker(g, (g) => rr(g, cx - 30, by - 96, 60, 8, 4), color, 1.8, 0); }
  return { c, w: W, h: H, ax: cx, ay: by, top: top - 14 };
}

// ---------- 紙飛機 ----------
function plane() {
  const W = 60, H = 44; const [c, g] = cv(W, H);
  sticker(g, (g) => { g.beginPath(); g.moveTo(6, 24); g.lineTo(54, 8); g.lineTo(30, 36); g.lineTo(26, 26); g.closePath(); }, '#ffffff', 2, 4);
  shape(g, (g) => { g.beginPath(); g.moveTo(26, 26); g.lineTo(54, 8); g.lineTo(22, 30); g.closePath(); }, '#dfe8f2', 1.6);
  g.fillStyle = '#ff8fab'; ell(g, 20, 21, 2.4, 2.4); g.fill();
  return { c, w: W, h: H, ax: W / 2, ay: H - 6 };
}

// ---------- 泉水旁的雜貨店（買裝的地方，要一眼看得出來） ----------
function stall(col) {
  const W = 230, H = 230; const [c, g] = cv(W, H);
  // 木頭櫃台
  sticker(g, (g) => rr(g, 22, 120, 186, 84, 12), lin(g, 0, 120, 0, 204, [[0, '#e8b47a'], [1, '#b97d45']]), 3, 6);
  g.strokeStyle = 'rgba(90,50,20,0.35)'; g.lineWidth = 2;
  for (const y of [148, 176]) { g.beginPath(); g.moveTo(30, y); g.lineTo(200, y); g.stroke(); }
  // 柱子
  for (const x of [34, 196]) sticker(g, (g) => rr(g, x - 6, 44, 12, 82, 4), '#c58b52', 2.4, 0);
  // 條紋遮陽棚
  sticker(g, (g) => { g.beginPath(); g.moveTo(14, 58); g.lineTo(40, 26); g.lineTo(190, 26); g.lineTo(216, 58); g.closePath(); }, '#ffffff', 3, 6);
  g.save(); g.beginPath(); g.moveTo(14, 58); g.lineTo(40, 26); g.lineTo(190, 26); g.lineTo(216, 58); g.closePath(); g.clip();
  g.fillStyle = col; for (let i = 0; i < 8; i++) { const x = 14 + i * 26; if (i % 2) continue; g.beginPath(); g.moveTo(x, 58); g.lineTo(x + 20, 26); g.lineTo(x + 46, 26); g.lineTo(x + 26, 58); g.closePath(); g.fill(); }
  g.restore();
  // 遮陽棚下緣的波浪
  g.fillStyle = '#ffffff'; g.strokeStyle = INK; g.lineWidth = 2.6;
  g.beginPath(); g.moveTo(14, 58); for (let i = 0; i < 8; i++) { const x = 14 + i * 25.25; g.quadraticCurveTo(x + 12.6, 76, x + 25.25, 58); } g.closePath(); g.fill(); g.stroke();
  g.fillStyle = col; for (let i = 0; i < 8; i += 2) { const x = 14 + i * 25.25; g.beginPath(); g.moveTo(x, 58); g.quadraticCurveTo(x + 12.6, 76, x + 25.25, 58); g.closePath(); g.fill(); g.stroke(); }
  // 招牌
  sticker(g, (g) => rr(g, 62, 2, 106, 34, 10), '#fff3c8', 2.6, 5);
  g.font = '900 21px "jf-openhuninn", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = INK; g.fillText('雜貨店', 115, 20);
  // 櫃台上的商品
  const put = (id, x, y, s) => { const ic = itemIcon(id, 20); g.drawImage(ic, x, y, s, s); };
  put('fruit', 40, 92, 34); put('tea', 76, 90, 34); put('shoes', 112, 92, 34); put('bell', 150, 90, 32); put('seed', 178, 94, 28);
  return { c, w: W, h: H, ax: W / 2, ay: 200 };
}

// ---------- 道具圖示 ----------
const ICON = {
  fruit: (g) => { sticker(g, (g) => ell(g, 20, 22, 12, 12), lin(g, 0, 10, 0, 34, [[0, '#ff7a8a'], [1, '#d23c5a']]), 2, 3); sticker(g, (g) => { g.beginPath(); g.moveTo(20, 10); g.quadraticCurveTo(26, 3, 30, 6); g.quadraticCurveTo(25, 12, 20, 10); g.closePath(); }, '#7fbf6a', 1.6, 2); ell(g, 15, 17, 3, 2.2); g.fillStyle = 'rgba(255,255,255,0.8)'; g.fill(); },
  tea: (g) => { sticker(g, (g) => { g.beginPath(); g.moveTo(9, 14); g.lineTo(31, 14); g.lineTo(28, 33); g.quadraticCurveTo(20, 36, 12, 33); g.closePath(); }, '#ffffff', 2, 3); ell(g, 20, 15, 10, 3); g.fillStyle = '#c98f3a'; g.fill(); g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.arc(32, 22, 5, -1.2, 1.2); g.stroke(); g.strokeStyle = 'rgba(160,160,160,0.8)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(16, 9); g.quadraticCurveTo(14, 5, 17, 2); g.moveTo(23, 9); g.quadraticCurveTo(21, 5, 24, 2); g.stroke(); },
  seed: (g) => { sticker(g, (g) => { g.beginPath(); g.moveTo(20, 4); g.bezierCurveTo(33, 12, 31, 30, 20, 36); g.bezierCurveTo(9, 30, 7, 12, 20, 4); g.closePath(); }, lin(g, 0, 4, 0, 36, [[0, '#4a4a4a'], [1, '#222']]), 2, 3); g.strokeStyle = '#f3f3f3'; g.lineWidth = 1.6; for (const x of [15, 20, 25]) { g.beginPath(); g.moveTo(x, 10); g.lineTo(x, 30); g.stroke(); } },
  brush: (g) => { sticker(g, (g) => rr(g, 6, 8, 28, 12, 6), '#c98f5a', 2, 3); g.strokeStyle = INK; g.lineWidth = 2; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(9 + i * 4.4, 20); g.lineTo(9 + i * 4.4, 32); g.stroke(); } g.strokeStyle = '#f3e3c3'; g.lineWidth = 1.2; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(9 + i * 4.4, 21); g.lineTo(9 + i * 4.4, 31); g.stroke(); } },
  shell: (g) => { sticker(g, (g) => { g.beginPath(); g.moveTo(6, 30); g.bezierCurveTo(6, 6, 34, 6, 34, 30); g.closePath(); }, lin(g, 0, 8, 0, 30, [[0, '#8fd0a5'], [1, '#4f9a6e']]), 2, 3); g.strokeStyle = 'rgba(30,70,50,0.6)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(20, 10); g.lineTo(20, 30); g.moveTo(11, 16); g.lineTo(29, 16); g.moveTo(8, 24); g.lineTo(32, 24); g.stroke(); },
  shoes: (g) => { sticker(g, (g) => { g.beginPath(); g.moveTo(6, 30); g.lineTo(6, 14); g.quadraticCurveTo(14, 10, 18, 18); g.quadraticCurveTo(30, 20, 34, 28); g.lineTo(34, 32); g.closePath(); }, '#ff6b5b', 2, 3); sticker(g, (g) => rr(g, 5, 29, 30, 5, 2.5), '#fff', 1.6, 0); },
  bell: (g) => { sticker(g, (g) => { g.beginPath(); g.moveTo(8, 29); g.quadraticCurveTo(10, 8, 20, 8); g.quadraticCurveTo(30, 8, 32, 29); g.closePath(); }, lin(g, 0, 8, 0, 30, [[0, '#ffe08a'], [1, '#e0a53a']]), 2, 3); ell(g, 20, 31, 3.4, 3.4); g.fillStyle = INK; g.fill(); ell(g, 15, 15, 2.4, 4); g.fillStyle = 'rgba(255,255,255,0.7)'; g.fill(); },
  feather: (g) => { sticker(g, (g) => { g.beginPath(); g.moveTo(8, 34); g.bezierCurveTo(10, 16, 22, 6, 34, 4); g.bezierCurveTo(32, 18, 22, 30, 8, 34); g.closePath(); }, lin(g, 0, 4, 40, 34, [[0, '#cfe8ff'], [1, '#6fa8e8']]), 2, 3); g.strokeStyle = INK; g.lineWidth = 1.4; g.beginPath(); g.moveTo(8, 34); g.quadraticCurveTo(20, 20, 32, 6); g.stroke(); },
  bigbrush: (g) => { ICON.brush(g); g.fillStyle = '#ffd23f'; star(g, 31, 9, 6); },
  thorn: (g) => { sticker(g, (g) => { g.beginPath(); g.moveTo(8, 8); g.lineTo(32, 8); g.lineTo(32, 22); g.quadraticCurveTo(32, 32, 20, 36); g.quadraticCurveTo(8, 32, 8, 22); g.closePath(); }, lin(g, 0, 8, 0, 36, [[0, '#d9b28a'], [1, '#9c6f46']]), 2, 3); g.fillStyle = INK; for (const [x, y] of [[14, 16], [26, 16], [20, 24], [14, 28], [26, 28]]) { g.beginPath(); g.moveTo(x, y - 4); g.lineTo(x + 2, y + 2); g.lineTo(x - 2, y + 2); g.closePath(); g.fill(); } },
  windshoes: (g) => { ICON.shoes(g); g.strokeStyle = '#6fa8e8'; g.lineWidth = 2; g.beginPath(); g.moveTo(2, 12); g.lineTo(10, 12); g.moveTo(0, 18); g.lineTo(6, 18); g.stroke(); },
  moonwand: (g) => { g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); g.moveTo(10, 36); g.lineTo(24, 14); g.stroke(); g.strokeStyle = '#b98a5a'; g.lineWidth = 2.6; g.stroke(); sticker(g, (g) => { g.beginPath(); g.arc(27, 11, 9, 0.6, 5.2); g.arc(31, 9, 7, 4.9, 0.9, true); g.closePath(); }, '#fff1a8', 1.8, 3); },
  amulet: (g) => { g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.arc(20, 10, 10, Math.PI, 0); g.stroke(); sticker(g, (g) => { g.beginPath(); g.moveTo(20, 12); g.lineTo(31, 22); g.lineTo(20, 36); g.lineTo(9, 22); g.closePath(); }, lin(g, 0, 12, 0, 36, [[0, '#ffe39a'], [1, '#e0a53a']]), 2, 3); g.fillStyle = '#fff'; star(g, 20, 23, 4); },
  claw: (g) => { sticker(g, (g) => ell(g, 20, 24, 12, 10), '#f0a23c', 2, 3); g.fillStyle = '#fff'; for (const x of [13, 20, 27]) { g.beginPath(); g.moveTo(x - 2, 14); g.lineTo(x, 4); g.lineTo(x + 2, 14); g.closePath(); g.fill(); g.strokeStyle = INK; g.lineWidth = 1.2; g.stroke(); } g.strokeStyle = '#ffd23f'; g.lineWidth = 2; g.beginPath(); g.moveTo(30, 20); g.lineTo(25, 27); g.lineTo(31, 27); g.lineTo(26, 34); g.stroke(); },
};
function star(g, x, y, r) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fill(); }
export function itemIcon(id, size = 40) {
  const c = document.createElement('canvas'); c.width = c.height = size * 2;
  const g = c.getContext('2d'); g.scale(size / 20, size / 20); g.lineJoin = 'round'; g.lineCap = 'round';
  (ICON[id] || ICON.fruit)(g);
  return c;
}

// ---------- 技能圖示（依技能種類畫符號） ----------
export function skillIcon(type, color, size = 64) {
  const c = document.createElement('canvas'); c.width = c.height = size * 2;
  const g = c.getContext('2d'); g.scale(size / 16, size / 16); g.lineJoin = 'round'; g.lineCap = 'round';
  const bg = g.createRadialGradient(12, 10, 2, 16, 16, 18); bg.addColorStop(0, '#fffdf5'); bg.addColorStop(1, color);
  g.fillStyle = bg; g.beginPath(); g.arc(16, 16, 15, 0, Math.PI * 2); g.fill();
  g.strokeStyle = INK; g.lineWidth = 3; g.fillStyle = '#fff';
  const W = () => { g.strokeStyle = '#fff'; g.lineWidth = 1.4; };
  const both = (f) => { g.strokeStyle = INK; g.lineWidth = 4; f(); g.stroke(); W(); f(); g.stroke(); };
  switch (type) {
    case 'dash': both(() => { g.beginPath(); g.moveTo(7, 16); g.lineTo(24, 16); g.moveTo(18, 10); g.lineTo(25, 16); g.lineTo(18, 22); }); both(() => { g.beginPath(); g.moveTo(6, 10); g.lineTo(12, 10); g.moveTo(6, 22); g.lineTo(12, 22); }); break;
    case 'blink': both(() => { g.beginPath(); g.arc(16, 20, 9, Math.PI * 1.1, Math.PI * 1.9); }); g.fillStyle = '#fff'; g.strokeStyle = INK; g.lineWidth = 1.6; g.beginPath(); g.arc(24, 13, 3.4, 0, 7); g.fill(); g.stroke(); break;
    case 'self_aoe': both(() => { g.beginPath(); g.arc(16, 16, 9, 0, 7); }); both(() => { g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; g.moveTo(16 + Math.cos(a) * 11, 16 + Math.sin(a) * 11); g.lineTo(16 + Math.cos(a) * 14, 16 + Math.sin(a) * 14); } }); break;
    case 'point_aoe': both(() => { g.beginPath(); g.arc(16, 16, 9, 0, 7); g.moveTo(16, 4); g.lineTo(16, 10); g.moveTo(16, 22); g.lineTo(16, 28); g.moveTo(4, 16); g.lineTo(10, 16); g.moveTo(22, 16); g.lineTo(28, 16); }); break;
    case 'line': both(() => { g.beginPath(); g.moveTo(5, 25); g.lineTo(26, 6); g.moveTo(18, 6); g.lineTo(26, 6); g.lineTo(26, 14); }); break;
    case 'cone': both(() => { g.beginPath(); g.moveTo(6, 16); g.lineTo(26, 6); g.moveTo(6, 16); g.lineTo(28, 16); g.moveTo(6, 16); g.lineTo(26, 26); }); break;
    case 'buff': both(() => { g.beginPath(); g.moveTo(16, 26); g.lineTo(16, 8); g.moveTo(9, 14); g.lineTo(16, 7); g.lineTo(23, 14); }); break;
    case 'ally_shield': both(() => { g.beginPath(); g.moveTo(16, 6); g.quadraticCurveTo(25, 8, 25, 14); g.quadraticCurveTo(24, 23, 16, 27); g.quadraticCurveTo(8, 23, 7, 14); g.quadraticCurveTo(7, 8, 16, 6); }); break;
    case 'ally_heal': g.fillStyle = '#ff6b8a'; g.strokeStyle = INK; g.lineWidth = 1.8; g.beginPath(); g.moveTo(16, 26); g.bezierCurveTo(4, 17, 8, 6, 16, 12); g.bezierCurveTo(24, 6, 28, 17, 16, 26); g.fill(); g.stroke(); break;
    case 'target': both(() => { g.beginPath(); for (const x of [10, 16, 22]) { g.moveTo(x + 4, 6); g.lineTo(x - 3, 26); } }); break;
  }
  g.strokeStyle = INK; g.lineWidth = 1.6; g.beginPath(); g.arc(16, 16, 15, 0, Math.PI * 2); g.stroke();
  return c;
}

// ---------- 全部造型（載入時畫一次） ----------
export function buildArt(T) {
  const rts = buildSprites();
  const A = { rts, trees: [], darkTrees: [], rocks: [], towers: {}, creeps: {}, plane: plane() };
  for (let i = 0; i < 6; i++) { A.trees.push(tree(i / 6 + 0.01, false)); A.darkTrees.push(tree(i / 6 + 0.5, true)); A.rocks.push(rock(i / 6 + 0.2)); }
  for (let team = 0; team < 2; team++) {
    const col = T.teams[team].color;
    A.towers[team] = { t1: towerArt(col, 't1'), t2: towerArt(col, 't2') };
    A.stall = A.stall || []; A.stall[team] = stall(col);
    A.creeps[team] = {};
    for (const role of ['melee', 'ranged', 'heavy']) A.creeps[team][role] = minion(T.teams[team].creep, role, col);
  }
  A.drawBanner = drawBanner;
  return A;
}
export { S as SUPER };
