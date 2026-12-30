// 用程式畫的美術：魔法陣、障礙物、魔杖與裝備、地板。線條顏色跟沙沙的貼紙畫風一致。
import { IDEAL } from './shapes.js';
import { SIZE, CAMP, ARENA, LAIR, regionAt } from './world.js';
export const INK = '#3b2a20', TAU = Math.PI * 2;
export const COL = { light: '#ffe48a', fire: '#ff8a4c', ice: '#8fdcff', zap: '#ffd84a', wind: '#8ff0c8', life: '#ff9fb8' };
export const ELEM = { light: '光', fire: '火', ice: '冰', zap: '雷', wind: '風', life: '生命' };
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; };
export function path(c, pts, k = 1, close) { c.beginPath(); const n = pts.length, m = (n - 1) * k, e = Math.floor(m); pts.slice(0, e + 1).forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); if (e < n - 1 && m > e) { const a = pts[e], b = pts[e + 1]; c.lineTo(a[0] + (b[0] - a[0]) * (m - e), a[1] + (b[1] - a[1]) * (m - e)); } if (close) c.closePath(); }
// 每一筆在圈圈裡的大小
export function layout(seq) {
  const ringed = seq[0] === 'ring'; let lines = 0;
  return seq.map((s, i) => { const k = !ringed ? 1 : s === 'ring' ? (i ? 0.8 : 1) : s === 'triangle' ? (seq[1] === 'ring' ? 0.8 : 0.86) : s === 'square' ? 0.98 : s === 'star' ? 0.92 : s === 'line' ? 0.88 : seq[1] === 'square' ? 0.46 : 0.62; const rot = s === 'line' && ringed ? (lines++ * Math.PI) / 3 + Math.PI / 6 : 0; return { s, pts: IDEAL[s].map(([x, y]) => [(x * Math.cos(rot) - y * Math.sin(rot)) * k, (x * Math.sin(rot) + y * Math.cos(rot)) * k]) }; });
}
// 畫一個完整的魔法陣（半徑 r）。grow 0～1 是畫到哪裡
export function sigil(c, seq, r, col, o = {}) {
  const { spin = 0, grow = 1, lw = Math.max(1.5, r * 0.05), deco = true, glow = true } = o, L = layout(seq);
  c.save(); c.lineCap = c.lineJoin = 'round';
  const ln = (w, s, f) => { c.lineWidth = w; c.strokeStyle = s; f(); };
  if (deco && seq[0] === 'ring') {
    c.save(); c.rotate(spin); c.globalAlpha *= Math.max(0, grow * 1.4 - 0.4);
    ln(lw * 0.55, col, () => { c.beginPath(); c.arc(0, 0, r * 1.14, 0, TAU); c.stroke(); c.beginPath(); for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, q = i % 6 ? 1.075 : 1.03; c.moveTo(Math.cos(a) * r * 1.14, Math.sin(a) * r * 1.14); c.lineTo(Math.cos(a) * r * q, Math.sin(a) * r * q); } c.stroke(); });
    const n = seq.length + 2; c.fillStyle = col; for (let i = 0; i < n; i++) { const a = i / n * TAU; c.beginPath(); c.arc(Math.cos(a) * r * 1.14, Math.sin(a) * r * 1.14, lw * 1.25, 0, TAU); c.fill(); } c.restore();
  }
  const tot = L.length; L.forEach((q, i) => { const u = Math.max(0, Math.min(1, grow * tot - i)); if (!u) return; const p = q.pts.map(([x, y]) => [x * r, y * r]); if (glow) { c.globalCompositeOperation = 'lighter'; c.save(); c.globalAlpha *= 0.3; ln(lw * 3.4, col, () => { path(c, p, u); c.stroke(); }); c.restore(); c.globalCompositeOperation = 'source-over'; } ln(lw * 1.25, col, () => { path(c, p, u); c.stroke(); }); ln(lw * 0.5, '#fffdf2', () => { path(c, p, u); c.stroke(); }); });
  c.restore();
}
// 小圖示（有底的圓章）
const icons = new Map();
export function sigilIcon(g, px, locked) {
  const key = g.id + px + (locked ? 'x' : ''); if (icons.has(key)) return icons.get(key); const c = cv(px, px), x = c.getContext('2d'), h = px / 2; x.translate(h, h);
  const gr = x.createRadialGradient(0, -h * 0.3, 2, 0, 0, h); gr.addColorStop(0, locked ? '#6b6470' : '#4a4468'); gr.addColorStop(1, locked ? '#4a4550' : '#28233f'); x.fillStyle = gr; x.beginPath(); x.arc(0, 0, h - px * 0.03, 0, TAU); x.fill(); x.lineWidth = px * 0.05; x.strokeStyle = INK; x.stroke();
  sigil(x, g.seq, g.seq[0] === 'ring' ? h * 0.68 : h * 0.62, locked ? '#9a93a0' : COL[g.elem], { deco: false, lw: px * 0.05, glow: !locked }); icons.set(key, c); return c;
}
// ───── 光暈 ─────
const glows = new Map();
export function glow(c, x, y, r, col, a = 1) { let g = glows.get(col); if (!g) { g = cv(128, 128); const q = g.getContext('2d'), n = parseInt(col.slice(1), 16), s = `${n >> 16},${(n >> 8) & 255},${n & 255}`, rg = q.createRadialGradient(64, 64, 0, 64, 64, 64); rg.addColorStop(0, `rgba(${s},.9)`); rg.addColorStop(0.3, `rgba(${s},.38)`); rg.addColorStop(1, `rgba(${s},0)`); q.fillStyle = rg; q.fillRect(0, 0, 128, 128); glows.set(col, g); } const o = c.globalCompositeOperation, b = c.globalAlpha; c.globalCompositeOperation = 'lighter'; c.globalAlpha = b * a; c.drawImage(g, x - r, y - r, r * 2, r * 2); c.globalAlpha = b; c.globalCompositeOperation = o; }

// ───── 障礙物 ─────
const blob = (c, x, y, w, h, n, seed, j = 0.12) => { const P = []; for (let i = 0; i < n; i++) { const a = i / n * TAU, k = 1 + Math.sin(seed * 7 + i * 2.7) * j; P.push([x + Math.cos(a) * w * k, y + Math.sin(a) * h * k]); } c.beginPath(); for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; i ? c.quadraticCurveTo(a[0], a[1], m[0], m[1]) : c.moveTo((P[n - 1][0] + a[0]) / 2, (P[n - 1][1] + a[1]) / 2); if (!i) c.quadraticCurveTo(a[0], a[1], m[0], m[1]); } c.closePath(); };
function shaded(c, shape, base, dark, light, lx, ly) { c.fillStyle = base; shape(); c.fill(); c.save(); shape(); c.clip(); c.fillStyle = dark; c.translate(lx, ly); c.beginPath(); c.rect(-300, -300, 600, 600); shape(true); c.fill('evenodd'); c.translate(-lx, -ly); c.restore(); if (light) { c.save(); shape(); c.clip(); c.strokeStyle = light; c.lineWidth = 5; c.translate(2.5, 3.5); shape(); c.stroke(); c.restore(); } c.lineWidth = 3.4; c.strokeStyle = INK; c.lineJoin = 'round'; shape(); c.stroke(); }
// shape(true) 時不要 beginPath，才能做出「扣掉」的陰影
const S = (c, f) => (keep) => { if (!keep) c.beginPath(); f(c); };
const lumps = (L) => (c) => { for (const [x, y, r] of L) { c.moveTo(x + r, y); c.arc(x, y, r, 0, TAU); } };
function cluster(c, L, base, dark, light) { // 一團一團的樹葉
  c.fillStyle = INK; for (const [x, y, r] of L) { c.beginPath(); c.arc(x, y, r + 3.2, 0, TAU); c.fill(); } c.fillStyle = dark; for (const [x, y, r] of L) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
  c.save(); c.beginPath(); lumps(L)(c); c.clip(); c.fillStyle = base; for (const [x, y, r] of L) { c.beginPath(); c.arc(x - r * 0.12, y - r * 0.24, r * 0.94, 0, TAU); c.fill(); } c.fillStyle = light; for (const [x, y, r] of L) { c.beginPath(); c.ellipse(x - r * 0.3, y - r * 0.52, r * 0.42, r * 0.24, -0.5, 0, TAU); c.fill(); } c.restore();
}
const PROP = {
  tree(c, v) { const G = [['#4fa06a', '#357a55', '#8fd392'], ['#5cab62', '#3f8453', '#a4dc93'], ['#3f9078', '#2c6c60', '#7fcfae'], ['#6aa850', '#4a8246', '#b4dc86']][v]; shaded(c, S(c, (q) => { q.moveTo(-11, 2); q.quadraticCurveTo(-7, -18, -9, -42); q.lineTo(9, -42); q.quadraticCurveTo(7, -18, 12, 2); q.quadraticCurveTo(0, 7, -11, 2); }), '#9a6b46', '#7a5138', null, 5, 0); cluster(c, [[-25, -52, 21], [25, -52, 21], [0, -45, 22], [-15, -78, 22], [16, -78, 22], [0, -95, 18]], ...G); if (v === 1) for (const [x, y] of [[-20, -60], [18, -68], [2, -88]]) { c.fillStyle = '#f7a8b8'; c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 4.5, 0, TAU); c.fill(); c.stroke(); } },
  pine(c, v) { shaded(c, S(c, (q) => q.rect(-6, -22, 12, 24)), '#8b6244', '#6d4a35', null, 4, 0); const g = v % 2 ? ['#3f8a72', '#2d6a5c', '#84cbb0'] : ['#4a9468', '#336f54', '#8fd09a']; for (const [y, w, h] of [[-16, 34, 36], [-42, 27, 34], [-66, 19, 34]]) shaded(c, S(c, (q) => { q.moveTo(0, y - h); q.quadraticCurveTo(w * 0.45, y - h * 0.35, w, y); q.quadraticCurveTo(w * 0.5, y + 8, 0, y + 5); q.quadraticCurveTo(-w * 0.5, y + 8, -w, y); q.quadraticCurveTo(-w * 0.45, y - h * 0.35, 0, y - h); }), ...g, -7, -4); },
  bush(c, v) { cluster(c, [[-18, -13, 16], [18, -13, 16], [0, -17, 20]], ...(v % 2 ? ['#58a368', '#3b7c55', '#9bd793'] : ['#4b9a7c', '#33735f', '#8ad4b2'])); if (v > 1) for (const [x, y] of [[-14, -17], [4, -26], [17, -14], [-2, -9]]) { c.fillStyle = '#ffd1dc'; c.strokeStyle = INK; c.lineWidth = 1.8; for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; c.beginPath(); c.arc(x + Math.cos(a) * 3.4, y + Math.sin(a) * 3.4, 2.6, 0, TAU); c.fill(); } c.fillStyle = '#ffc93c'; c.beginPath(); c.arc(x, y, 2.4, 0, TAU); c.fill(); } },
  rock(c, v) { shaded(c, (k) => { if (!k) c.beginPath(); c.moveTo(-30, 0); c.lineTo(-27, -20); c.lineTo(-12, -36 - v * 2); c.lineTo(10, -33); c.lineTo(27, -17); c.lineTo(31, 0); c.quadraticCurveTo(0, 9, -30, 0); c.closePath(); }, '#a7b0b4', '#7f8b93', '#d6dde0', -8, -6); c.strokeStyle = '#75818a'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(-10, -33); c.lineTo(-4, -17); c.lineTo(9, -11); c.stroke(); if (v % 2) { c.fillStyle = '#6fae6c'; c.beginPath(); c.ellipse(-12, -32, 9, 4, -0.5, 0, TAU); c.fill(); } },
  shroom(c, v) { for (const [x, y, s] of [[-13, 0, 0.75], [9, 2, 1.1]]) { c.save(); c.translate(x, y); c.scale(s, s); shaded(c, S(c, (q) => q.roundRect(-7, -20, 14, 22, 6)), '#fff3dc', '#dcc9ab', null, 4, 0); shaded(c, (k) => { if (!k) c.beginPath(); c.moveTo(-23, -17); c.quadraticCurveTo(-21, -43, 0, -43); c.quadraticCurveTo(21, -43, 23, -17); c.quadraticCurveTo(0, -9, -23, -17); }, v % 2 ? '#7fd8e8' : '#b59cf0', v % 2 ? '#53b0c6' : '#8d74cc', '#ffffffaa', -5, -4); c.fillStyle = '#fffdf2'; for (const [a, b, r] of [[-9, -27, 4], [7, -31, 3.4], [13, -21, 2.6]]) { c.beginPath(); c.arc(a, b, r, 0, TAU); c.fill(); } c.restore(); } },
  palm(c) { shaded(c, (k) => { if (!k) c.beginPath(); c.moveTo(-8, 2); c.quadraticCurveTo(-1, -34, 9, -72); c.lineTo(17, -70); c.quadraticCurveTo(10, -30, 9, 2); c.quadraticCurveTo(0, 6, -8, 2); }, '#b98a5c', '#8f6743', null, 4, 0); for (const a of [-2.9, -2.3, -0.9, -0.25, 0.35, 2.75]) { c.save(); c.translate(13, -72); c.rotate(a); shaded(c, (k) => { if (!k) c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(20, -14, 44, 5); c.quadraticCurveTo(20, 5, 0, 0); }, '#5bb06c', '#3d8557', null, 0, -4); c.restore(); } },
  stack(c, v) { let y = 0; for (const [w, h, k] of [[27, 17, 0], [21, 15, 1], [15, 13, 2], [10, 10, 3]]) { const x = Math.sin(v + k * 2) * 3; shaded(c, (q) => { if (!q) c.beginPath(); c.ellipse(x, y - h / 2, w, h / 2 + 2, 0, 0, TAU); }, ['#9aa8b0', '#b3a996', '#a5b5a8', '#c7bfb0'][k], '#7d8a92', '#e4e9ea', -4, -4); y -= h - 1; } },
  shellrock(c) { PROP.rock(c, 0); c.save(); c.translate(11, -5); shaded(c, (k) => { if (!k) c.beginPath(); c.moveTo(0, 5); c.quadraticCurveTo(-17, -4, -11, -14); c.quadraticCurveTo(0, -22, 11, -14); c.quadraticCurveTo(17, -4, 0, 5); }, '#ffc4ae', '#e79b84', '#fff', -3, -2); c.strokeStyle = '#d98570'; c.lineWidth = 1.8; for (const x of [-7, 0, 7]) { c.beginPath(); c.moveTo(0, 4); c.lineTo(x, -15); c.stroke(); } c.restore(); },
  tank(c, v) { for (const x of [-21, 21]) { c.fillStyle = INK; c.fillRect(x - 4, -18, 8, 20); } shaded(c, S(c, (q) => q.roundRect(-32, -70, 64, 56, 9)), v % 2 ? '#b9c9d4' : '#cfd3dc', v % 2 ? '#8b9fae' : '#a2a8b8', '#f4f8fa', -10, 0); c.strokeStyle = '#8796a4'; c.lineWidth = 2.6; for (const y of [-54, -34]) { c.beginPath(); c.moveTo(-30, y); c.lineTo(30, y); c.stroke(); } shaded(c, (k) => { if (!k) c.beginPath(); c.ellipse(0, -70, 32, 10, 0, 0, TAU); }, '#dfe6ec', '#b6c2cc', null, -6, -3); shaded(c, (k) => { if (!k) c.beginPath(); c.ellipse(0, -74, 9, 4, 0, 0, TAU); }, '#8fa3b0', '#728694', null, 0, -2); },
  vent(c, v) { shaded(c, S(c, (q) => q.roundRect(-27, -38, 54, 40, 6)), '#c4bcb0', '#9c9488', '#eee8dd', -9, 0); c.fillStyle = '#5b5560'; c.strokeStyle = INK; c.lineWidth = 2.6; c.beginPath(); c.arc(-6, -18, 13, 0, TAU); c.fill(); c.stroke(); c.save(); c.translate(-6, -18); c.rotate(v); c.fillStyle = '#a9b4bd'; for (let i = 0; i < 4; i++) { c.rotate(TAU / 4); c.beginPath(); c.ellipse(6, 0, 6, 3, 0.4, 0, TAU); c.fill(); } c.restore(); c.strokeStyle = '#837b70'; c.lineWidth = 2.4; for (const y of [-27, -20, -13]) { c.beginPath(); c.moveTo(13, y); c.lineTo(22, y); c.stroke(); } },
  plant(c, v) { shaded(c, (k) => { if (!k) c.beginPath(); c.moveTo(-16, -20); c.lineTo(16, -20); c.lineTo(12, 2); c.lineTo(-12, 2); c.closePath(); }, '#d9825b', '#b4623f', '#f5b796', -5, 0); cluster(c, [[-13, -31, 12], [13, -31, 12], [0, -44, 14]], ...(v % 2 ? ['#62b36b', '#438a55', '#a6dd97'] : ['#4fa58a', '#37806a', '#92dabc'])); },
  tent(c, v) { const a = v ? ['#7fb8dc', '#5b92b8'] : ['#f0a868', '#cc8048']; shaded(c, (k) => { if (!k) c.beginPath(); c.moveTo(0, -78); c.quadraticCurveTo(28, -34, 60, 0); c.lineTo(-60, 0); c.quadraticCurveTo(-28, -34, 0, -78); }, a[0], a[1], '#fff6', -16, 0); c.fillStyle = '#5a3f33'; c.strokeStyle = INK; c.lineWidth = 3; c.beginPath(); c.moveTo(0, -56); c.quadraticCurveTo(10, -26, 20, 0); c.lineTo(-20, 0); c.quadraticCurveTo(-10, -26, 0, -56); c.fill(); c.stroke(); c.beginPath(); c.moveTo(0, -78); c.lineTo(0, -92); c.stroke(); c.fillStyle = '#ffd84a'; c.beginPath(); c.moveTo(0, -92); c.lineTo(17, -86); c.lineTo(0, -80); c.closePath(); c.fill(); c.stroke(); },
  lamp(c) { shaded(c, S(c, (q) => q.roundRect(-4, -58, 8, 60, 3)), '#9a6b46', '#7a5138', null, 3, 0); shaded(c, (k) => { if (!k) c.beginPath(); c.ellipse(0, -66, 13, 15, 0, 0, TAU); }, '#ffd98a', '#f5ae52', '#fff8dc', -4, -3); c.fillStyle = INK; c.fillRect(-7, -83, 14, 5); c.fillRect(-6, -53, 12, 4); },
};
const cache = new Map();
export function prop(k, v = 0) { const key = k + v; let s = cache.get(key); if (!s) { const q = 2; s = cv(150 * q, 150 * q); const c = s.getContext('2d'); c.scale(q, q); c.translate(75, 130); PROP[k](c, v); cache.set(key, s); } return s; }
export function drawProp(c, k, v, x, y, s) { c.drawImage(prop(k, v), x - 75 * s, y - 130 * s, 150 * s, 150 * s); }

// ───── 裝備 ─────
const P2 = (c, col, f, w = 2.6) => { c.beginPath(); f(c); c.fillStyle = col; c.fill(); c.lineWidth = w; c.strokeStyle = INK; c.lineJoin = c.lineCap = 'round'; c.stroke(); };
export function starPath(c, x, y, r, n = 5, k = 0.48, a0 = -Math.PI / 2) { for (let i = 0; i < n * 2; i++) { const a = a0 + i * Math.PI / n, q = i % 2 ? r * k : r; i ? c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q) : c.moveTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.closePath(); }
// 魔杖：握把在 (0,0)，往上 44 單位是頂端
export function wand(c, id, rar = 0) {
  const stick = (a, b) => { c.lineCap = 'round'; c.beginPath(); c.moveTo(0, 10); c.quadraticCurveTo(id === 'twig' ? 4 : 0, -12, 0, -30); c.lineWidth = 8.5; c.strokeStyle = INK; c.stroke(); c.lineWidth = 4.2; c.strokeStyle = a; c.stroke(); c.strokeStyle = b; c.lineWidth = 1.6; c.stroke(); };
  if (id === 'feather') { P2(c, '#4a7fd6', (q) => { q.moveTo(0, -4); q.quadraticCurveTo(-13, -26, 5, -56); q.quadraticCurveTo(15, -28, 0, -4); }); P2(c, '#20376b', (q) => { q.moveTo(5, -56); q.quadraticCurveTo(-3, -46, -4, -36); q.lineTo(10, -40); q.quadraticCurveTo(10, -48, 5, -56); }, 2); c.strokeStyle = '#fff'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(-4, -33); c.lineTo(9, -37); c.stroke(); c.strokeStyle = INK; c.lineWidth = 3.4; c.beginPath(); c.moveTo(3, -46); c.quadraticCurveTo(1, -16, 0, 12); c.stroke(); return; }
  stick(...{ twig: ['#a9794f', '#c99a6b'], ember: ['#8a4a3a', '#c2705a'], icicle: ['#6d8fb0', '#b9dcf0'], bolt: ['#5b4a8a', '#8f7cc8'], star: ['#c98a3c', '#ffd98a'], shell: ['#c08a7a', '#f5cabd'] }[id]);
  if (id === 'twig') { P2(c, '#74bf6a', (q) => { q.moveTo(0, -30); q.quadraticCurveTo(-2, -48, 13, -48); q.quadraticCurveTo(15, -34, 0, -30); }); P2(c, '#5aa85e', (q) => { q.moveTo(0, -27); q.quadraticCurveTo(-13, -29, -13, -40); q.quadraticCurveTo(0, -40, 0, -27); }); }
  if (id === 'ember') { P2(c, '#ff7b3c', (q) => { q.moveTo(0, -26); q.quadraticCurveTo(-15, -32, -9, -45); q.quadraticCurveTo(-5, -41, -3, -45); q.quadraticCurveTo(-3, -55, 5, -60); q.quadraticCurveTo(4, -51, 10, -45); q.quadraticCurveTo(15, -32, 0, -26); }); c.fillStyle = '#ffe07a'; c.beginPath(); c.ellipse(1, -35, 4.6, 7, 0, 0, TAU); c.fill(); }
  if (id === 'icicle') { P2(c, '#a9e6ff', (q) => { q.moveTo(0, -26); q.lineTo(-10, -40); q.lineTo(-3, -60); q.lineTo(9, -45); q.lineTo(8, -34); q.closePath(); }); c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(-3, -56); c.lineTo(-1, -31); c.stroke(); }
  if (id === 'bolt') P2(c, '#ffd84a', (q) => { q.moveTo(5, -62); q.lineTo(-11, -43); q.lineTo(-2, -42); q.lineTo(-6, -26); q.lineTo(12, -47); q.lineTo(3, -48); q.closePath(); });
  if (id === 'star') { P2(c, '#ffd24a', (q) => starPath(q, 0, -44, 16)); c.fillStyle = '#fff6cf'; c.beginPath(); c.arc(-4, -47, 3, 0, TAU); c.fill(); }
  if (id === 'shell') { P2(c, '#ffc0ac', (q) => { q.moveTo(0, -27); q.quadraticCurveTo(-18, -38, -12, -50); q.quadraticCurveTo(0, -60, 12, -50); q.quadraticCurveTo(18, -38, 0, -27); }); c.strokeStyle = '#e08c78'; c.lineWidth = 1.8; for (const x of [-7, 0, 7]) { c.beginPath(); c.moveTo(0, -30); c.lineTo(x, -51); c.stroke(); } }
  if (rar > 1) { c.fillStyle = rar > 2 ? '#ffb43c' : '#5fb4f0'; c.strokeStyle = INK; c.lineWidth = 1.8; c.beginPath(); c.arc(0, -24, 4, 0, TAU); c.fill(); c.stroke(); }
}
export function hat(c, id) { // 帽底中心在 (0,0)，寬約 40
  if (id === 'leaf') { P2(c, '#6fbf5f', (q) => { q.moveTo(-23, 3); q.quadraticCurveTo(-16, -17, 6, -17); q.quadraticCurveTo(22, -14, 25, 1); q.quadraticCurveTo(0, 9, -23, 3); }); c.strokeStyle = '#437f45'; c.lineWidth = 2; c.beginPath(); c.moveTo(-17, 1); c.quadraticCurveTo(2, -8, 21, -1); c.stroke(); P2(c, '#8a5f3f', (q) => { q.moveTo(4, -16); q.lineTo(7, -25); q.lineTo(11, -23); q.lineTo(9, -15); q.closePath(); }, 2); }
  if (id === 'wizard') { P2(c, '#5a4a9c', (q) => { q.moveTo(-15, -2); q.quadraticCurveTo(-7, -26, 9, -40); q.quadraticCurveTo(8, -26, 15, -2); q.closePath(); }); P2(c, '#6d5bb8', (q) => q.ellipse(0, 0, 25, 6.5, 0, 0, TAU)); P2(c, '#ffd24a', (q) => { q.moveTo(-14, -5); q.quadraticCurveTo(0, 1, 14, -5); q.lineTo(12.5, -10); q.quadraticCurveTo(0, -5, -12.5, -10); q.closePath(); }, 2); c.fillStyle = '#ffe48a'; c.beginPath(); starPath(c, 3, -20, 5); c.fill(); }
  if (id === 'rain') { P2(c, '#ffd04a', (q) => { q.moveTo(-18, 0); q.quadraticCurveTo(-17, -23, 0, -23); q.quadraticCurveTo(17, -23, 18, 0); q.closePath(); }); P2(c, '#ffdf7a', (q) => { q.moveTo(-26, 4); q.quadraticCurveTo(0, -8, 26, 4); q.quadraticCurveTo(0, 11, -26, 4); }); }
}
export const CAPE = { red: ['#e4573d', '#b83c2a'], blue: ['#4a8fd6', '#2f68a8'], moss: ['#6aa85c', '#477d43'] };
export function cape(c, id, sway) { const [a, b] = CAPE[id]; P2(c, a, (q) => { q.moveTo(-11, -30); q.quadraticCurveTo(-26 + sway, -12, -23 + sway * 1.6, 2); q.quadraticCurveTo(sway, -5, 23 + sway * 1.6, 2); q.quadraticCurveTo(26 + sway, -12, 11, -30); q.closePath(); }); c.strokeStyle = b; c.lineWidth = 2.4; c.beginPath(); c.moveTo(-5, -24); c.quadraticCurveTo(-9 + sway, -10, -9 + sway * 1.5, -4); c.moveTo(5, -24); c.quadraticCurveTo(9 + sway, -10, 9 + sway * 1.5, -4); c.stroke(); }
export function gearArt(c, it, px, ART) { // 畫在 (0,0) 為中心、寬 px 的格子裡
  c.save(); const k = px / 74; c.scale(k, k);
  if (it.slot === 'wand') { c.rotate(0.6); c.translate(0, 23); wand(c, it.id, it.rar); } else if (it.slot === 'hat') { c.translate(0, 11); c.scale(1.25, 1.25); hat(c, it.id); } else if (it.slot === 'cape') { c.translate(0, 20); c.scale(1.15, 1.15); cape(c, it.id, 0); } else { const im = ART['icon_' + it.id]; if (im) c.drawImage(im, -30, -30, 60, 60); }
  c.restore();
}

// ───── 地板：一塊 400×400，畫好就存起來 ─────
export function createGround(ART, D, scale) {
  const N = 400, map = new Map(), q = Math.round(N * Math.min(1.5, scale)) / N; let order = [];
  const roads = Object.values(LAIR).map((l) => { const P = [], dx = l.x - CAMP.x, dy = l.y - CAMP.y, L = Math.hypot(dx, dy); for (let i = 0; i <= 60; i++) { const u = i / 60, b = Math.sin(u * 9) * 34 * Math.sin(u * Math.PI); P.push([CAMP.x + dx * u - dy / L * b, CAMP.y + dy * u + dx / L * b]); } return P; });
  function tile(c, ri, ox, oy) { const im = ART['tile_' + D.regions[ri].tile], T = 560; if (!im) { c.fillStyle = ['#3d6b55', '#4d6e68', '#5a6b70', '#666a88'][ri]; c.fillRect(0, 0, N, N); return; } for (let x = Math.floor(ox / T) * T; x < ox + N; x += T) for (let y = Math.floor(oy / T) * T; y < oy + N; y += T) c.drawImage(im, x - ox, y - oy, T + 0.7, T + 0.7); c.save(); c.globalCompositeOperation = 'overlay'; c.globalAlpha = 0.5; c.fillStyle = ['#8fe0a0', '#a5e6c4', '#a8dcf0', '#b9b4f0'][ri]; c.fillRect(0, 0, N, N); c.restore(); }
  function make(i, j) {
    const ox = i * N, oy = j * N, s = cv(N * q, N * q), c = s.getContext('2d'); c.scale(q, q); const M = 40, seen = new Set(), g = []; for (let y = 0; y <= M; y++) for (let x = 0; x <= M; x++) { const r = regionAt(ox + x * 10, oy + y * 10); g.push(r); seen.add(r); }
    const L = [...seen]; tile(c, L[0], ox, oy);
    for (const r of L.slice(1)) { const t = cv(N * q, N * q), d = t.getContext('2d'); d.scale(q, q); tile(d, r, ox, oy); const m = cv(M + 1, M + 1), mx = m.getContext('2d'), im = mx.createImageData(M + 1, M + 1); g.forEach((v, k) => (im.data[k * 4 + 3] = v === r ? 255 : 0)); mx.putImageData(im, 0, 0); d.globalCompositeOperation = 'destination-in'; d.imageSmoothingEnabled = true; d.drawImage(m, 0.5, 0.5, M, M, 0, 0, N, N); c.drawImage(t, 0, 0, N, N); }
    c.save(); c.translate(-ox, -oy); c.lineCap = c.lineJoin = 'round';
    for (const [w, col] of [[104, 'rgba(40,28,30,.16)'], [84, 'rgba(224,198,150,.2)'], [56, 'rgba(240,218,172,.2)']]) { c.lineWidth = w; c.strokeStyle = col; for (const P of roads) { path(c, P); c.stroke(); } }
    if (Math.hypot(ox + 200 - CAMP.x, oy + 200 - CAMP.y) < CAMP.r + 330) { const gr = c.createRadialGradient(CAMP.x, CAMP.y, 30, CAMP.x, CAMP.y, CAMP.r); gr.addColorStop(0, 'rgba(255,214,150,.62)'); gr.addColorStop(0.8, 'rgba(236,204,150,.42)'); gr.addColorStop(1, 'rgba(236,204,150,0)'); c.fillStyle = gr; c.fillRect(ox, oy, N, N); c.strokeStyle = 'rgba(255,240,205,.5)'; c.lineWidth = 4; c.setLineDash([16, 14]); c.beginPath(); c.arc(CAMP.x, CAMP.y, CAMP.r - 14, 0, TAU); c.stroke(); c.setLineDash([]); }
    if (Math.hypot(ox + 200 - ARENA.x, oy + 200 - ARENA.y) < ARENA.r + 330) { c.save(); c.translate(ARENA.x, ARENA.y); c.fillStyle = 'rgba(38,34,66,.42)'; c.beginPath(); c.arc(0, 0, ARENA.r, 0, TAU); c.fill(); c.globalAlpha = 0.55; sigil(c, ['ring', 'spiral'], ARENA.r * 0.82, '#a99cf0', { lw: 7, glow: false }); c.restore(); }
    Object.entries(LAIR).forEach(([k, l]) => { if (k === 'typhoon' || Math.hypot(ox + 200 - l.x, oy + 200 - l.y) > 520) return; c.save(); c.translate(l.x, l.y); c.fillStyle = 'rgba(30,24,44,.3)'; c.beginPath(); c.arc(0, 0, 225, 0, TAU); c.fill(); c.globalAlpha = 0.4; sigil(c, ['ring', 'triangle'], 185, '#ffd98a', { lw: 5, glow: false }); c.restore(); });
    if (ox <= 0 || oy <= 0 || ox + N >= SIZE || oy + N >= SIZE) { c.strokeStyle = 'rgba(30,24,40,.55)'; c.lineWidth = 80; c.strokeRect(0, 0, SIZE, SIZE); }
    c.restore(); return s;
  }
  return function draw(c, x0, y0, x1, y1) {
    let made = 0; for (let j = Math.max(0, Math.floor(y0 / N)); j <= Math.min(SIZE / N - 1, Math.floor(y1 / N)); j++) for (let i = Math.max(0, Math.floor(x0 / N)); i <= Math.min(SIZE / N - 1, Math.floor(x1 / N)); i++) { const k = i * 100 + j; let s = map.get(k); if (!s) { s = make(i, j); map.set(k, s); order.push(k); made++; if (order.length > 30) map.delete(order.shift()); } c.drawImage(s, i * N, j * N, N + 0.6, N + 0.6); }
    if (!made) { const i = Math.floor((x1 + 60) / N), j = Math.floor((y0 + y1) / 2 / N); for (const [a, b] of [[i, j], [Math.floor((x0 - 60) / N), j], [Math.floor((x0 + x1) / 2 / N), Math.floor((y0 - 60) / N)], [Math.floor((x0 + x1) / 2 / N), Math.floor((y1 + 60) / N)]]) if (a >= 0 && b >= 0 && a < SIZE / N && b < SIZE / N && !map.has(a * 100 + b)) { map.set(a * 100 + b, make(a, b)); order.push(a * 100 + b); if (order.length > 30) map.delete(order.shift()); break; } }
  };
}
