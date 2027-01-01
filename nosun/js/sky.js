// 天色與雲：場地外圈的雨雲、由夜轉橙的天色、標題的雨夜場景。全部用程式畫，不載新圖。
const TAU = Math.PI * 2, INK = '#262B52', SC = window.SurviveScene;
const canvas = (w, h) => { const q = document.createElement('canvas'); q.width = Math.max(1, Math.ceil(w)); q.height = Math.max(1, Math.ceil(h)); return q; };
const rnd = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }; // 同一格每次都長一樣
const mix = (a, b, u) => a.map((v, i) => Math.round(v + (b[i] - v) * u)), smooth = (u) => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };

// ---- 一朵雲：幾個圓疊起來，先描邊再填色；tone＝深夜、遠處、天亮 ----
const TONE = { night: ['#1F2447', '#3E4879', '#5C69A3'], far: ['#1A1F41', '#28305F', '#333D72'], dawn: ['#5C3A58', '#C57C72', '#F2B184'] };
const SHAPE = [[[-62, 8, 34], [-22, -14, 46], [30, -8, 42], [66, 12, 30], [4, 16, 44]], [[-70, 12, 28], [-34, -8, 40], [14, -20, 48], [58, 0, 38], [0, 18, 42]], [[-56, 2, 40], [-6, -10, 40], [38, -18, 38], [70, 10, 28], [10, 18, 42]]];
const CL = {};
export function cloud(v, tone) {
  const key = v + tone; if (CL[key]) return CL[key]; const q = canvas(448, 296), g = q.getContext('2d'), [line, base, hi] = TONE[tone], S = SHAPE[v % 3]; g.scale(2, 2); g.translate(112, 76);
  const all = (pad, col, dx = 0, dy = 0) => { g.fillStyle = col; g.beginPath(); for (const [x, y, r] of S) { const R = Math.max(2, r + pad); g.moveTo(x + dx + R, y + dy); g.ellipse(x + dx, y + dy, R, R * 0.86, 0, 0, TAU); } g.fill(); };
  all(4, line); all(0, base); g.save(); g.beginPath(); for (const [x, y, r] of S) { g.moveTo(x + r, y); g.ellipse(x, y, r, r * 0.86, 0, 0, TAU); } g.clip(); g.globalAlpha = 0.75; all(-9, hi, -4, -9); g.globalAlpha = 1; all(-13, base, 1, 3); g.restore();
  return CL[key] = q;
}
const put = (g, v, tone, x, y, w) => g.drawImage(cloud(v, tone), x - w / 2, y - w * 0.33, w, w * 0.661);

// ---- 場地外圈 ----
// 遠處的雲海：畫進地面那張圖，不用每格重畫
export function farClouds(g, A, x0, y0, x1, y1) {
  const out = (x, y) => Math.max(-x, x - A.w, -y, y - A.h);
  const sh = g.createLinearGradient(0, y0, 0, y1); sh.addColorStop(0, '#1a1f45'); sh.addColorStop(1, '#232a58'); g.fillStyle = sh; g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); g.roundRect(-22, -22, A.w + 44, A.h + 44, 60); g.fill('evenodd');
  for (let j = Math.floor(y0 / 78) - 1; j * 78 < y1 + 90; j++) for (let i = Math.floor(x0 / 118) - 1; i * 118 < x1 + 120; i++) { const s = rnd(i * 13 + j * 57), x = i * 118 + (j & 1) * 59 + s * 30, y = j * 78 + rnd(i + j * 9) * 20; if (out(x, y) < 78) continue; put(g, i + j * 2 + 60, 'far', x, y, 190 + s * 60); }
}
let ring = null;
function ringOf(A) { // 沿著場地邊排一圈，靠場地的那面剛好壓在界線上
  if (ring?.w === A.w && ring.h === A.h) return ring; const L = [], side = (n, f) => { for (let i = 0; i < n; i++) L.push(f((i + 0.5) / n)); }, nx = Math.round(A.w / 112), ny = Math.round(A.h / 92);
  side(nx + 1, (u) => [u * (A.w + 90) - 45, -36]); side(ny, (u) => [-54, u * A.h]); side(ny, (u) => [A.w + 54, u * A.h]); side(nx + 1, (u) => [u * (A.w + 90) - 45, A.h + 40]);
  ring = { w: A.w, h: A.h, L: L.map(([x, y], i) => ({ x: x + (rnd(i) - 0.5) * 16, y: y + (rnd(i + 50) - 0.5) * 12, v: i % 3, s: 184 + rnd(i + 9) * 46, ph: rnd(i + 3) * TAU })) }; return ring;
}
export function ringClouds(c, A, t, d) { for (const q of ringOf(A).L) { const x = q.x + Math.sin(t * 0.5 + q.ph) * 5, y = q.y + Math.sin(t * 0.8 + q.ph * 2) * 3.5; if (d < 1) put(c, q.v, 'night', x, y, q.s); if (d > 0) { c.globalAlpha = d; put(c, q.v, 'dawn', x, y, q.s); c.globalAlpha = 1; } } }

// ---- 天色：0＝深夜，1＝天亮。最後一分鐘慢慢轉，最後二十秒最明顯 ----
export const dawnOf = (t, T) => { const left = T - t; return left > 60 ? 0 : left > 20 ? 0.45 * smooth((60 - left) / 40) : 0.45 + 0.55 * smooth((20 - left) / 18); };
const COL = [[164, 180, 232], [226, 186, 206], [255, 228, 196]], STEPS = 14;
// 地面整張換色調：分成十幾階，換階才重畫一次，平常只是貼圖
export function tint(G, d) {
  const k = Math.round(d * STEPS); if (G.k === k) return G.out; G.k = k; const u = k / STEPS, q = G.out ||= canvas(G.cv.width, G.cv.height), g = q.getContext('2d'); g.globalCompositeOperation = 'copy'; g.drawImage(G.cv, 0, 0);
  g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgb(${u < 0.5 ? mix(COL[0], COL[1], u * 2) : mix(COL[1], COL[2], u * 2 - 1)})`; g.fillRect(0, 0, q.width, q.height);
  if (u > 0) { g.globalCompositeOperation = 'screen'; const s = g.createRadialGradient(q.width * 0.86, 0, 0, q.width * 0.86, 0, q.width * 0.95); s.addColorStop(0, `rgba(255,170,84,${0.62 * u})`); s.addColorStop(1, `rgba(255,120,90,${0.1 * u})`); g.fillStyle = s; g.fillRect(0, 0, q.width, q.height); }
  return q;
}

// ---- 雨：斜線，風大一點就更斜 ----
export function rain(c, W, H, t, amount, u = 1, slant = 2.5) { c.strokeStyle = 'rgba(214,232,255,.34)'; c.lineWidth = 1.5 * u; c.lineCap = 'round'; c.beginPath(); const N = Math.min(260, Math.round(W * H / 7000 / (u * u) * amount)); for (let i = 0; i < N; i++) { const sp = (620 + i % 5 * 80) * u, X = ((i * 137.5 * u - t * 90 * u) % (W + 60) + W + 60) % (W + 60) - 20, Y = (i * 91.7 * u + t * sp) % (H + 60) - 30; c.moveTo(X, Y); c.lineTo(X - slant * u, Y + 16 * u); } c.stroke(); }

// ---- 小傘 ----
export function umbrella(c, x, y, R, rot) { // (x, y)＝傘面下緣正中
  c.save(); c.translate(x, y); c.rotate(rot); c.lineJoin = c.lineCap = 'round'; const ink = '#3B2D3E', lw = R * 0.055;
  c.strokeStyle = ink; c.lineWidth = lw * 2.5; c.beginPath(); c.moveTo(0, -R * 0.1); c.lineTo(0, R * 0.95); c.stroke(); c.strokeStyle = '#F6E3C4'; c.lineWidth = lw * 1.1; c.stroke();
  const top = -R * 0.78, dome = () => { c.beginPath(); c.moveTo(-R, 0); c.bezierCurveTo(-R * 0.96, top * 0.9, -R * 0.42, top * 1.2, 0, top * 1.2); c.bezierCurveTo(R * 0.42, top * 1.2, R * 0.96, top * 0.9, R, 0); for (let i = 0; i < 4; i++) { const a = R - i * R / 2; c.quadraticCurveTo(a - R / 4, -R * 0.2, a - R / 2, 0); } c.closePath(); };
  dome(); c.fillStyle = '#FFC23D'; c.fill(); c.save(); dome(); c.clip(); c.fillStyle = '#FFF1C9'; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(0, top * 1.25); c.quadraticCurveTo(s * R * 0.44, top * 0.9, s * R * 0.5, R * 0.1); c.lineTo(0, R * 0.1); c.quadraticCurveTo(s * R * 0.08, top * 0.5, 0, top * 1.25); c.globalAlpha = s < 0 ? 0.95 : 0; c.fill(); } c.globalAlpha = 1; c.fillStyle = 'rgba(70,50,110,.2)'; c.beginPath(); c.ellipse(R * 0.5, R * 0.08, R * 0.9, R * 0.34, -0.2, 0, TAU); c.fill(); c.restore();
  c.strokeStyle = ink; c.lineWidth = lw * 1.5; dome(); c.stroke(); c.lineWidth = lw; c.beginPath(); c.moveTo(0, top * 1.2); c.quadraticCurveTo(-R * 0.42, top * 0.7, -R * 0.5, 0); c.moveTo(0, top * 1.2); c.quadraticCurveTo(R * 0.42, top * 0.7, R * 0.5, 0); c.moveTo(0, top * 1.2); c.lineTo(0, 0); c.stroke();
  c.fillStyle = ink; c.beginPath(); c.arc(0, top * 1.24, R * 0.07, 0, TAU); c.fill(); c.restore();
}

// ---- 標題：雨夜的山坡，妖怪從雲裡探頭，沙沙在底下撐小傘 ----
let back = null;
const glow = (() => { const M = {}; return (col) => { if (M[col]) return M[col]; const q = canvas(64, 64), g = q.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, col); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return M[col] = q; }; })();
function titleBack(W, H, dpr, B) {
  const key = [W, H, dpr, B.cx, B.foot, B.h].map(Math.round).join(); if (back?.key === key) return back.cv; const q = canvas(W * dpr, H * dpr), c = q.getContext('2d'); c.scale(dpr, dpr);
  if (SC.titleArt) SC.titleArt(c, W, H, dpr, 0, { cx: B.cx, foot: B.foot, w: B.h * 2.3, h: B.h }, 7, glow, () => {}, () => {}); else { c.fillStyle = '#35506b'; c.fillRect(0, 0, W, H); }
  c.globalCompositeOperation = 'multiply'; let g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#5360a8'); g.addColorStop(0.55, '#6f7fc4'); g.addColorStop(1, '#6c7ab4'); c.fillStyle = g; c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'source-over';
  g = c.createLinearGradient(0, 0, 0, H * 0.62); g.addColorStop(0, 'rgba(24,29,70,.95)'); g.addColorStop(0.55, 'rgba(34,42,92,.72)'); g.addColorStop(1, 'rgba(34,42,92,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H); // 黃昏的天蓋成雨夜
  c.globalCompositeOperation = 'screen'; g = c.createRadialGradient(B.cx, B.foot, 4, B.cx, B.foot, B.h * 1.5); g.addColorStop(0, 'rgba(255,214,140,.34)'); g.addColorStop(1, 'rgba(255,214,140,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'source-over';
  back = { key, cv: q }; return q;
}
const band = (c, W, y, w, tone, t, k) => { const n = Math.ceil(W / (w * 0.5)) + 2; for (let i = 0; i < n; i++) put(c, i + k, tone, (i - 0.5) * w * 0.5 + Math.sin(t * 0.35 + i * 1.3 + k) * w * 0.05, y + (rnd(i + k * 7) - 0.5) * w * 0.16 + Math.sin(t * 0.7 + i) * w * 0.012, w * (0.92 + rnd(i * 3 + k) * 0.3)); };
// B＝沙沙站的地方 { cx, foot, h }，M＝大妖怪 [{ k, x, y, h }]，spr(k, x, foot, h, opt)
export function title(c, W, H, dpr, t, B, M, spr, who) {
  c.drawImage(titleBack(W, H, dpr, B), 0, 0, W, H); const u = B.h / 200, w = Math.max(150, Math.min(W * 0.3, H * 0.46));
  const z = (t + 2) % 6.5, fl = z < 0.09 ? 1 : z > 0.16 && z < 0.3 ? (0.3 - z) / 0.14 : 0; if (fl) { c.fillStyle = `rgba(190,206,255,${0.34 * fl})`; c.fillRect(0, 0, W, H); } // 遠方閃一下
  band(c, W, -w * 0.02, w * 1.15, 'far', t, 1);
  for (const m of M) { const y = m.y + Math.sin(t * 1.1 + m.x) * m.h * 0.025, r = m.h * 0.95; c.save(); c.globalCompositeOperation = 'screen'; c.globalAlpha = 0.5 + 0.1 * Math.sin(t * 2 + m.x) + 0.3 * fl; c.drawImage(glow(m.col), m.x - r, y - m.h * 0.5 - r, r * 2, r * 2); c.restore(); spr(m.k, m.x, y, m.h, { rot: Math.sin(t * 0.9 + m.x) * 0.05 }); }
  band(c, W, -w * 0.16, w, 'night', t, 2);
  // 沙沙：腳下一圈光、水窪倒影，撐傘左右晃，偶爾抖一下
  const sh = z < 0.9 ? Math.sin(t * 46) * 2 * u * (1 - z / 0.9) : 0, sy = 1 + Math.sin(t * 3) * 0.02, x = B.cx + sh, sw = Math.sin(t * 1.3) * 0.07 - 0.1;
  c.fillStyle = 'rgba(14,20,48,.42)'; c.beginPath(); c.ellipse(B.cx, B.foot - 3 * u, 74 * u, 17 * u, 0, 0, TAU); c.fill(); c.strokeStyle = 'rgba(200,226,255,.5)'; c.lineWidth = 2 * u; for (let i = 0; i < 3; i++) { const q = (t * 0.7 + i / 3) % 1; c.globalAlpha = 1 - q; c.beginPath(); c.ellipse(B.cx + [-96, 92, 30][i] * u, B.foot + [8, 2, 20][i] * u, 30 * q * u, 9 * q * u, 0, 0, TAU); c.stroke(); } c.globalAlpha = 1;
  umbrella(c, x + 34 * u, B.foot - B.h * 0.93, B.h * 0.56, sw); spr(who, x, B.foot, B.h, { sy, sx: 1 / sy });
  c.fillStyle = '#DCEBFF'; for (let i = 0; i < 7; i++) { const q = (t * 1.9 + i * 0.37) % 1, a = -2.7 + rnd(i + Math.floor(t * 1.9 + i * 0.37) * 3) * 2.3, R = B.h * 0.56; c.globalAlpha = 1 - q; c.beginPath(); c.arc(x + 34 * u + Math.cos(a) * R * (0.96 + q * 0.2), B.foot - B.h * 0.93 + Math.sin(a) * R * 0.92 - 16 * u * Math.sin(q * Math.PI), 2.6 * u, 0, TAU); c.fill(); } c.globalAlpha = 1;
  rain(c, W, H, t, 1.3, Math.max(1, H / 720), 5);
}
