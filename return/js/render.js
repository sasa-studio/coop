// 畫面：雨夜山城。背景、角色是圖；水滴、魔法線、光、雨、水面都用程式畫，放大不糊、跟著規則動。
import { nearPath, inPoly } from './sim.js';
const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), rand = (a, b) => a + Math.random() * (b - a);
const back = (u) => 1 + 2.70158 * (u - 1) ** 3 + 1.70158 * (u - 1) ** 2; // 彈出來
const out3 = (u) => 1 - (1 - u) ** 3;
export const C = { ink: '#2b1d26', mint: '#67E6D3', red: '#FF665D', gold: '#FFC85A', vio: '#B59BEC', cream: '#FFF3D9', deep: '#162D40' };

function canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; }
// 水滴：頭朝前、尾巴在後（圖往右飛）
function drop(q, len, fill, hi, line, glow) {
  const c = canvas(len * 2.4 * q, len * 1.6 * q), g = c.getContext('2d'); g.scale(q, q); g.translate(len * 1.25, len * 0.8);
  const rg = g.createRadialGradient(len * 0.2, 0, 1, len * 0.2, 0, len * 0.78); rg.addColorStop(0, glow + '88'); rg.addColorStop(1, glow + '00'); g.fillStyle = rg; g.fillRect(-len * 1.3, -len, len * 2.6, len * 2);
  const r = len * 0.27; g.beginPath(); g.moveTo(-len * 0.68, 0); g.quadraticCurveTo(-len * 0.16, -r * 0.55, len * 0.12, -r); g.arc(len * 0.2, 0, r * 1.02, -1.85, 1.85); g.quadraticCurveTo(-len * 0.16, r * 0.55, -len * 0.68, 0); g.closePath();
  g.lineWidth = 5; g.strokeStyle = line; g.lineJoin = 'round'; g.stroke(); g.fillStyle = fill; g.fill(); g.save(); g.clip(); g.fillStyle = hi; g.beginPath(); g.ellipse(len * 0.24, -r * 0.42, r * 0.62, r * 0.34, -0.2, 0, TAU); g.fill(); g.restore(); return c;
}
function shard(q) { // 冰雹：有硬殼的菱形
  const s = 19, c = canvas(80 * q, 80 * q), g = c.getContext('2d'); g.scale(q, q); g.translate(40, 40); const rg = g.createRadialGradient(0, 0, 2, 0, 0, 38); rg.addColorStop(0, '#b59bec77'); rg.addColorStop(1, '#b59bec00'); g.fillStyle = rg; g.fillRect(-40, -40, 80, 80);
  const P = (k, f) => { g.beginPath(); g.moveTo(s * 1.25 * k, 0); g.lineTo(0, s * 0.82 * k); g.lineTo(-s * 1.25 * k, 0); g.lineTo(0, -s * 0.82 * k); g.closePath(); g.fillStyle = f; g.fill(); }; g.lineJoin = 'round'; P(1.18, '#33244f'); P(0.98, '#8f72d8'); P(0.62, '#33244f'); P(0.5, '#e6dcff'); return c;
}
function glowDot(q, col) { const c = canvas(64 * q, 64 * q), g = c.getContext('2d'); g.scale(q, q); const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, col + 'ff'); r.addColorStop(0.25, col + '99'); r.addColorStop(1, col + '00'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return c; }
export function starPath(g, x, y, r, a = 0, n = 5, k = 0.48) { g.beginPath(); for (let i = 0; i < n * 2; i++) { const t = a - Math.PI / 2 + i * Math.PI / n, d = i % 2 ? r * k : r; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(t) * d, y + Math.sin(t) * d); } g.closePath(); }
export function heart(g, x, y, s) { g.beginPath(); g.moveTo(x, y + s * 0.9); g.bezierCurveTo(x - s * 1.35, y, x - s * 0.95, y - s * 0.95, x, y - s * 0.32); g.bezierCurveTo(x + s * 0.95, y - s * 0.95, x + s * 1.35, y, x, y + s * 0.9); g.closePath(); }

export function makeRender(cv, IM, atlas) {
  const g = cv.getContext('2d', { alpha: false }); let W = 0, H = 0, dpr = 1, k = 1, ox = 0, oy = 0, A = null, bg = null, SP = null, q = 1, low = false;
  const parts = [], rings = [], texts = [], flashes = [], ripples = [], zaps = []; let shake = 0, sx = 0, sy = 0, sv = 0, lamp = [], tint = 0, white = 0, time = 0, streaks = [], storm = 0, shakeOn = true, dawn = 0;
  const R = { g, get k() { return k; }, get low() { return low; } };
  R.setShake = (v) => { shakeOn = v; };
  R.resize = (w, h, arena) => {
    W = w; H = h; dpr = Math.min(window.devicePixelRatio || 1, low ? 1.25 : 2, Math.sqrt((low ? 1.3e6 : 3.7e6) / (w * h))); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + 'px'; cv.style.height = H + 'px'; A = arena; const tall = A.h > A.w;
    k = tall ? Math.min(W / (A.w * 0.97), H / (A.h * 0.86)) : Math.min(W / (A.w * 0.955), H / (A.h * 0.945)); ox = (W - A.w * k) / 2; oy = tall ? (H - A.h * k) * 0.42 : (H - A.h * k) * 0.45;
    const im = tall ? IM.tall : IM.wide; bg = canvas(cv.width, cv.height); const b = bg.getContext('2d'); b.setTransform(dpr * k, 0, 0, dpr * k, dpr * ox, dpr * oy); b.imageSmoothingQuality = 'high';
    // 超出場地的地方用鏡射補滿，再壓暗，不留黑邊
    for (const [fx, fy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [0, 0]]) { b.save(); b.translate(fx === 1 ? A.w * 2 : 0, fy === 1 ? A.h * 2 : 0); b.scale(fx ? -1 : 1, fy ? -1 : 1); b.drawImage(im, 0, 0, A.w, A.h); b.restore(); }
    b.setTransform(dpr, 0, 0, dpr, 0, 0); const side = (x0, x1, y0, y1) => { const l = b.createLinearGradient(x0, y0, x1, y1); l.addColorStop(0, 'rgba(13,24,38,.86)'); l.addColorStop(1, 'rgba(13,24,38,0)'); b.fillStyle = l; b.fillRect(0, 0, W, H); };
    if (ox > 2) { side(0, ox + 60, 0, 0); side(W, W - ox - 60, 0, 0); } if (oy > 2) { side(0, 0, 0, oy + 40); side(0, 0, H, H - oy - 40); }
    const v = b.createRadialGradient(W / 2, H * 0.52, Math.min(W, H) * 0.42, W / 2, H * 0.52, Math.hypot(W, H) * 0.6); v.addColorStop(0, 'rgba(10,18,32,0)'); v.addColorStop(1, 'rgba(10,18,32,.5)'); b.fillStyle = v; b.fillRect(0, 0, W, H);
    q = clamp(k * dpr, 0.5, 2.2); SP = { red: drop(q, 46, '#ff5f57', '#ffb1a6', '#5b1626', '#ff665d'), warm: drop(q, 46, '#ff9a48', '#ffe0a8', '#6b2b12', '#ffb04a'), gold: drop(q, 46, '#ffcb52', '#fff6cf', '#7a4a10', '#ffc85a'), purple: shard(q), gm: glowDot(1, '#67e6d3'), gg: glowDot(1, '#ffc85a'), gr: glowDot(1, '#ff665d'), gv: glowDot(1, '#b59bec'), gw: glowDot(1, '#ffffff') };
    lamp = A.lamps || []; const n = Math.round(W * H / (low ? 9000 : 5200)); streaks = Array.from({ length: Math.min(230, n) }, () => ({ x: Math.random() * (W + 200), y: Math.random() * H, z: Math.random() })); ripples.length = 0;
  };
  R.toWorld = (x, y) => [(x - ox) / k, (y - oy) / k]; R.toScreen = (x, y) => [x * k + ox, y * k + oy];
  const dep = (y) => 0.86 + 0.24 * clamp(y / A.h, 0, 1);

  // ── 特效 ──
  R.burst = (x, y, n, col, o = {}) => { if (low) n = Math.ceil(n * 0.5); if (parts.length > 420) return; for (let i = 0; i < n; i++) { const a = o.a != null ? o.a + rand(-0.6, 0.6) : rand(0, TAU), v = rand(0.35, 1) * (o.v || 260); parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (o.up || 0), t: 0, l: rand(0.35, 0.75) * (o.l || 1), r: rand(3, 7) * (o.r || 1), col, s: o.s || (Math.random() < 0.35 ? 'star' : 'dot'), g: o.g ?? 420, w: rand(-7, 7), a: rand(0, 6) }); } };
  R.ring = (x, y, col, r0, r1, l = 0.45, w = 8, flat = 0.62) => rings.push({ x, y, col, r0, r1, l, w, t: 0, flat });
  R.flash = (pts, col = C.mint, n = 0) => { let cx = 0, cy = 0; pts.forEach((p) => { cx += p[0]; cy += p[1]; }); flashes.push({ pts, cx: cx / pts.length, cy: cy / pts.length, t: 0, col, n }); };
  R.zap = (x, y, col = '#fff3c4', from) => { const top = from || [x + rand(-120, 120), y - 620], P = [top]; for (let i = 1; i < 9; i++) { const u = i / 9; P.push([top[0] + (x - top[0]) * u + rand(-34, 34), top[1] + (y - top[1]) * u + rand(-10, 10)]); } P.push([x, y]); zaps.push({ P, t: 0, col }); };
  R.text = (s, x, y, o = {}) => { if (o.key) { const m = texts.find((q) => q.key === o.key && q.t < 0.55); if (m) { m.n += o.n; m.s = String(m.n); m.t = 0.1; m.pop = 1; m.x += (x - m.x) * 0.2; m.size = Math.min(76, 32 + Math.sqrt(m.n) * 1.8); return; } } texts.push({ s, x, y, t: 0, pop: 1, size: 34, col: '#fff', line: C.ink, l: 0.95, n: 0, ...o }); };
  R.shake = (v, dx = 0, dy = 0) => { shake = Math.max(shake, v); };
  R.white = (v) => { white = Math.max(white, v); };
  R.storm = (v) => { storm = v; };

  function sprite(sheet, f, x, y, s, { flip = false, rot = 0, sxx = 1, syy = 1, ax = 0.5, ay = 1, alpha = 1, wh = 0 } = {}) {
    const r = atlas[sheet][f]; if (!r) return; g.save(); g.translate(x, y); if (rot) g.rotate(rot); g.scale((flip ? -1 : 1) * s * sxx, s * syy); if (alpha < 1) g.globalAlpha *= alpha;
    g.drawImage(IM[sheet], r[0], r[1], r[2], r[3], -r[2] * ax, -r[3] * ay, r[2], r[3]);
    if (wh > 0) { const w = whiteOf(sheet, f); g.globalAlpha *= wh; g.drawImage(w, -r[2] * ax, -r[3] * ay, r[2], r[3]); } g.restore();
  }
  const WH = {}; function whiteOf(sheet, f) { const id = sheet + f; if (WH[id]) return WH[id]; const r = atlas[sheet][f], c = canvas(r[2] / 2, r[3] / 2), b = c.getContext('2d'); b.drawImage(IM[sheet], r[0], r[1], r[2], r[3], 0, 0, c.width, c.height); b.globalCompositeOperation = 'source-in'; b.fillStyle = '#fff'; b.fillRect(0, 0, c.width, c.height); return (WH[id] = c); }
  R.warm = () => { for (const s of ['whale', 'mobs', 'hero']) for (const f in atlas[s]) whiteOf(s, f); };
  function shadow(x, y, rx, a = 0.42) { g.fillStyle = `rgba(8,14,28,${a})`; g.beginPath(); g.ellipse(x + rx * 0.08, y + 4, rx, rx * 0.3, 0, 0, TAU); g.fill(); }

  // ── 沙沙 ──
  const HS = 0.56; let roll = 0, runT = 0;
  function hero(S, dt) {
    const h = S.hero, sp = Math.hypot(h.vx, h.vy), d = dep(h.y) * HS; let f = 'idle', bob = 0, sq = 0, rot = 0, ax = 0.5, ay = 1; const b = h.back && !h.cast;
    if (S.over === 'lose') f = 'down'; else if (S.over === 'win' || S.cheer) { f = 'win'; bob = -Math.abs(Math.sin(time * 5.5)) * 34; sq = Math.sin(time * 11) * 0.04; }
    else if (h.dash > 0) { f = 'roll'; roll += dt * 21 * h.face; rot = roll; ay = 0.5; } else if (h.hurt > 0) { f = 'hurt'; sq = -Math.sin((0.45 - h.hurt) * 20) * 0.12 * (h.hurt / 0.45); } else if (S.drawing) { f = 'cast'; bob = Math.sin(time * 9) * 2; } else if (h.cast > 0) { f = 'throw'; sq = Math.sin(h.cast * 16) * 0.07 * h.cast * 2; }
    else if (sp > 60) { runT += dt * (6 + sp * 0.012); f = (b ? 'b' : '') + (Math.floor(runT) % 2 ? 'run1' : 'run2'); const u = runT % 1; bob = -Math.sin(u * Math.PI) * 13; sq = (u < 0.25 ? -0.05 : 0.03); rot = clamp(h.vx * 0.00018, -0.07, 0.07); } else { f = b ? 'bidle' : 'idle'; sq = Math.sin(time * 3) * 0.018; }
    const blink = h.inv > 0 && h.dash <= 0 && !h.hurt && Math.floor(time * 14) % 2 && S.over !== 'win' ? 0.45 : 1, foot = h.dash > 0 ? h.y - 62 * d / HS : h.y + bob;
    // 濕地倒影
    g.save(); g.globalAlpha = 0.17; g.translate(h.x, h.y - bob * 0.4 + 2); g.scale(1, -0.72); const r = atlas.hero[f]; g.scale((h.face < 0 ? -1 : 1) * d, d); g.drawImage(IM.hero, r[0], r[1], r[2], r[3], -r[2] / 2, -r[3], r[2], r[3]); g.restore();
    shadow(h.x, h.y, 47 * dep(h.y) * (1 + bob * 0.006)); sprite('hero', f, h.x, foot, d, { flip: h.face < 0, rot, sxx: 1 - sq * 0.8, syy: 1 + sq, ax, ay, alpha: blink, wh: h.hurt > 0.36 ? 0.85 : 0 });
  }
  const WS = 0.7, WREF = [632, 397];
  function whale(b, S, dt) {
    const f = b.pose, r = atlas.whale[f], float = Math.sin(time * 1.7) * 11, ang = (f === 'dizzy' ? Math.sin(time * 6) * 0.05 : Math.sin(time * 1.1) * 0.018) + b.kick * 0.05 * b.face, fl = b.face > 0;
    let s = WS, sq = Math.sin(time * 1.7) * 0.012; if (f === 'charge') { const u = b.act ? clamp(1 + b.act.t / 0.7, 0, 1) : 1; sq = -0.07 * out3(u) + Math.sin(time * 34) * 0.009; } if (f === 'spit') sq = 0.035 + Math.sin(time * 22) * 0.012; sq -= b.kick * 0.06;
    g.globalAlpha = clamp((b.y + 320) / 300, 0, 1); shadow(b.x, b.hyShadow = Math.max(A.boss[0][1] - 40, b.y) + 205, 200, 0.3); g.globalAlpha = 1;
    // 四張姿勢用「尾巴右上角」對齊，換圖時身體不會跳
    const w = WREF[0], h = WREF[1]; g.save(); g.translate(b.x, b.y + float); g.rotate(ang); g.scale((fl ? -1 : 1) * s * (1 - sq * 0.7), s * (1 + sq)); g.translate(w / 2 - r[2], -h / 2); g.drawImage(IM.whale, r[0], r[1], r[2], r[3], 0, 0, r[2], r[3]); if (b.flash > 0) { g.globalAlpha = b.flash / 0.12 * 0.5; g.drawImage(whiteOf('whale', f), 0, 0, r[2], r[3]); } g.restore();
    if (f === 'dizzy' && !S.done) for (let i = 0; i < 4; i++) { const a = time * 3 + i * TAU / 4; g.fillStyle = C.gold; g.strokeStyle = C.ink; g.lineWidth = 3; starPath(g, b.x - b.face * -20 + Math.cos(a) * 130, b.y - 165 + float + Math.sin(a) * 26, 15, time * 2); g.fill(); g.stroke(); }
  }
  function mob(e) {
    const u = e.in < 1 ? clamp(e.in, 0, 1) : 1; if (u <= 0) return; const s = dep(e.y) * 0.66 * (e.in < 1 ? back(u) : 1), fl = Math.sin(e.t * 2.4) * 7, f = e.type + (e.wind > 0.3 || e.fire > e.T.fire * 0.86 ? '_a' : ''); shadow(e.x, e.y + 14, 42 * s * 1.4, 0.34);
    const face = e.look ?? 1, sq = Math.sin(e.t * 4.8) * 0.03 - e.wind * 0.12 - e.kick * 0.14; sprite('mobs', f, e.x + (e.wind > 0 ? Math.sin(time * 60) * 2.5 * e.wind : 0), e.y - 34 + fl, s, { flip: face > 0, ay: 0.5, sxx: 1 - sq, syy: 1 + sq, rot: e.stun > 0 ? Math.sin(time * 9) * 0.14 : 0, wh: e.flash > 0 ? e.flash / 0.12 * 0.8 : 0 });
    if (e.hp < e.max) { const w = 64, y = e.y - 100 * s / 0.66 + fl; bar(e.x - w / 2, y, w, 8, e.hp / e.max, C.red); } if (e.stun > 0) for (let i = 0; i < 3; i++) { const a = time * 4 + i * 2.1; g.fillStyle = C.gold; starPath(g, e.x + Math.cos(a) * 38, e.y - 92 + Math.sin(a) * 9, 7, a); g.fill(); }
  }
  function bar(x, y, w, h, v, col) { g.fillStyle = C.ink; g.beginPath(); g.roundRect(x - 3, y - 3, w + 6, h + 6, 8); g.fill(); g.fillStyle = col; g.beginPath(); g.roundRect(x, y, Math.max(4, w * v), h, 5); g.fill(); }
  function put(im, x, y, a, s = 1, al = 1) { const w = im.width / q * s, h = im.height / q * s; g.save(); g.translate(x, y); g.rotate(a); if (al < 1) g.globalAlpha = al; g.drawImage(im, -w / 2, -h / 2, w, h); g.restore(); }
  function ink(pts, w, col, close) { if (pts.length < 2) return; g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length - 1; i++) g.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2); g.lineTo(pts.at(-1)[0], pts.at(-1)[1]); if (close) g.closePath(); g.lineWidth = w; g.strokeStyle = col; g.stroke(); }
  function magic(pts, a = 1, col = C.mint, close = false, w = 1) { g.lineCap = g.lineJoin = 'round'; g.globalAlpha = 0.16 * a; ink(pts, 34 * w, col, close); g.globalAlpha = 0.3 * a; ink(pts, 19 * w, col, close); g.globalAlpha = a; ink(pts, 8.5 * w, col, close); g.globalAlpha = 0.85 * a; ink(pts, 3 * w, '#f1fffb', close); g.globalAlpha = 1; }

  R.frame = (S, dt, ui = {}) => {
    time += dt; const st = ui.stroke; shake = Math.max(0, shake - dt * 34); const sh = shakeOn ? Math.min(shake, 16) : 0; sx = Math.sin(time * 71) * sh; sy = Math.cos(time * 57) * sh * 0.8;
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(bg, 0, 0); tint += ((storm > 1 ? 0.24 : storm ? 0.1 : 0) - tint) * dt; if (tint > 0.01) { g.fillStyle = `rgba(16,18,54,${tint})`; g.fillRect(0, 0, cv.width, cv.height); }
    dawn += ((storm < 0 ? 1 : 0) - dawn) * Math.min(1, dt * 0.9); if (dawn > 0.01) { g.globalCompositeOperation = 'soft-light'; g.fillStyle = `rgba(255,214,150,${dawn * 0.75})`; g.fillRect(0, 0, cv.width, cv.height); g.globalCompositeOperation = 'source-over'; }
    g.setTransform(dpr * k, 0, 0, dpr * k, dpr * (ox + sx), dpr * (oy + sy)); g.imageSmoothingQuality = low ? 'low' : 'medium';
    // 燈籠呼吸
    g.globalCompositeOperation = 'lighter'; for (const [x, y, r] of lamp) { const s = r * (1 + Math.sin(time * 3.1 + x) * 0.06 + Math.sin(time * 7.7 + y) * 0.03) * 2; g.globalAlpha = 0.2; g.drawImage(SP.gg, x - s / 2, y - s / 2, s, s); } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    // 地上的雨漣漪
    if (Math.random() < dt * (storm > 1 ? 34 : 17) && ripples.length < 40) { for (let i = 0; i < 6; i++) { const x = rand(0, A.w), y = rand(A.h * 0.25, A.h); if (inPoly(x, y, A.poly)) { ripples.push({ x, y, t: 0, r: rand(20, 46) }); break; } } }
    g.lineWidth = 2; for (let i = ripples.length - 1; i >= 0; i--) { const p = ripples[i]; p.t += dt * 1.15; if (p.t > 1) { ripples.splice(i, 1); continue; } g.strokeStyle = `rgba(152,186,202,${0.34 * (1 - p.t)})`; for (const m of [1, 0.55]) { const r = p.r * out3(p.t) * m; g.beginPath(); g.ellipse(p.x, p.y, r, r * 0.4, 0, 0, TAU); g.stroke(); } }
    // 落雷預告：黑紫、有交叉線，提醒「這個擋不住，快跑」
    for (const b of S.bolts) { const u = clamp(b.t / b.warn, 0, 1), rr = b.r * Math.min(1, back(Math.min(1, b.t * 5))); if (b.done) continue; g.save(); g.translate(b.x, b.y); g.scale(1, 0.62); g.beginPath(); g.arc(0, 0, rr, 0, TAU); g.fillStyle = 'rgba(28,12,48,.62)'; g.fill(); g.save(); g.clip(); g.strokeStyle = 'rgba(181,155,236,.34)'; g.lineWidth = 7; for (let i = -6; i < 7; i++) { g.beginPath(); g.moveTo(i * 28 - 100, -100); g.lineTo(i * 28 + 100, 100); g.moveTo(i * 28 + 100, -100); g.lineTo(i * 28 - 100, 100); g.stroke(); } g.beginPath(); g.arc(0, 0, rr * u, 0, TAU); g.fillStyle = 'rgba(181,120,255,.42)'; g.fill(); g.restore(); g.beginPath(); g.arc(0, 0, rr, 0, TAU); g.lineWidth = 7; g.strokeStyle = '#1b0f2c'; g.stroke(); g.lineWidth = 3.5; g.strokeStyle = u > 0.75 && Math.floor(time * 20) % 2 ? '#fff' : C.vio; g.stroke(); g.restore(); }
    for (const w of S.walls) { const a = clamp(Math.min(w.t * 8, (2.4 - w.t) * 3), 0, 1), up = w.pts.map((p) => [p[0], p[1] - 46 * back(clamp(w.t * 5, 0, 1))]); g.globalAlpha = 0.26 * a; g.fillStyle = C.mint; g.beginPath(); w.pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0], p[1])); [...up].reverse().forEach((p) => g.lineTo(p[0], p[1])); g.closePath(); g.fill(); g.globalAlpha = 1; magic(w.pts, a, C.mint, false, 0.8); magic(up, a * 0.7, C.mint, false, 0.45); for (let i = 1; i < w.pts.length; i += 4) { g.globalAlpha = a; g.fillStyle = '#e9fffb'; starPath(g, w.pts[i][0], w.pts[i][1] - 22 + Math.sin(time * 6 + i) * 5, 9, time * 2 + i); g.fill(); } g.globalAlpha = 1; }
    for (const d of S.drops) { const y = d.y - 16 - Math.abs(Math.sin(time * 4)) * 9, a = d.t > 7 && Math.floor(time * 8) % 2 ? 0.35 : 1; shadow(d.x, d.y, 17, 0.3 * a); g.globalAlpha = a; heart(g, d.x, y, 17); g.lineWidth = 7; g.strokeStyle = C.ink; g.stroke(); g.fillStyle = '#ff8c9a'; g.fill(); g.fillStyle = '#ffd6da'; g.beginPath(); g.ellipse(d.x - 7, y - 6, 4.5, 3, -0.6, 0, TAU); g.fill(); g.globalAlpha = 1; }
    // 依遠近排序：小怪、沙沙、大王
    const list = S.enemies.map((e) => [e.y, () => { e.look = S.hero.x > e.x ? 1 : -1; mob(e); }]); list.push([S.hero.y, () => hero(S, dt)]); if (S.boss) list.push([S.boss.y + 190, () => whale(S.boss, S, dt)]); list.sort((a, b) => a[0] - b[0]).forEach((e) => e[1]());
    // 圈裡面的先變橘色，放手前就知道會收到幾顆
    const pv = ui.preview; let cnt = 0;
    for (const b of S.bullets) {
      const a = Math.atan2(b.vy, b.vx), born = Math.min(1, b.age * 7); if (b.kind === 'purple') { put(SP.purple, b.x, b.y, a + b.age * 2.4, 0.4 + 0.6 * back(born)); continue; }
      const inn = pv && inPoly(b.x, b.y, pv); if (inn) cnt++;
      if (b.kind === 'big') { const r = b.r * (0.4 + 0.6 * back(born)), wob = Math.sin(time * 5) * 0.05; shadow(b.x, b.y + b.r + 26, b.r * 0.8, 0.35); g.save(); g.translate(b.x, b.y); g.scale(1 + wob, 1 - wob); g.globalAlpha = 0.5; const s = r * 3.3; g.drawImage(SP.gr, -s / 2, -s / 2, s, s); g.globalAlpha = 1; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.lineWidth = 9; g.strokeStyle = '#5b1626'; g.stroke(); const gr = g.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r); gr.addColorStop(0, inn ? '#ffd79a' : '#ff9c8f'); gr.addColorStop(1, inn ? '#ff9a48' : '#f04a48'); g.fillStyle = gr; g.fill(); g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(-r * 0.36, -r * 0.45, r * 0.24, r * 0.13, -0.6, 0, TAU); g.fill(); g.lineCap = 'round'; g.lineWidth = r * 0.09; g.strokeStyle = 'rgba(255,255,255,.4)'; g.beginPath(); g.arc(0, 0, r * 0.74, 0.35, 1.25); g.stroke(); g.strokeStyle = 'rgba(91,22,38,.28)'; for (const q2 of [0.34, 0.58]) { g.beginPath(); for (let i = 0; i <= 18; i++) { const x2 = (i / 18 * 2 - 1) * r * 0.62; g.lineTo(x2, r * (q2 - 0.12) + Math.sin(i * 0.9 + time * 4) * r * 0.06); } g.stroke(); } g.restore(); if (!st) { g.save(); g.setLineDash([18, 14]); g.lineDashOffset = -time * 60; g.lineWidth = 5; g.strokeStyle = C.mint; g.globalAlpha = 0.5 + Math.sin(time * 6) * 0.3; g.beginPath(); g.arc(b.x, b.y, r + 26, 0, TAU); g.stroke(); g.restore(); } continue; }
      put(inn ? SP.warm : SP.red, b.x, b.y, a, (0.3 + 0.7 * back(born)) * (inn ? 1.1 : 1));
    }
    for (const w of S.golds) { if (w.t < 0) { put(SP.warm, w.x, w.y, Math.atan2(w.vy, w.vx), 1.05); continue; } (w.tr ||= []).push(w.x, w.y); if (w.tr.length > 14) w.tr.splice(0, 2); if (w.tr.length > 5) { g.lineCap = 'round'; for (let i = 2; i < w.tr.length; i += 2) { g.globalAlpha = i / w.tr.length * 0.42; g.strokeStyle = C.gold; g.lineWidth = (i / w.tr.length) * (w.big ? 40 : 13); g.beginPath(); g.moveTo(w.tr[i - 2], w.tr[i - 1]); g.lineTo(w.tr[i], w.tr[i + 1]); g.stroke(); } g.globalAlpha = 1; } put(SP.gold, w.x, w.y, Math.atan2(w.vy, w.vx), w.big ? 3 : 1.12, w.fade ? Math.max(0, 1 - w.fade / 1.2) : 1); }
    // 收到的圈：亮一下、縮進去、散開
    for (let i = flashes.length - 1; i >= 0; i--) { const f = flashes[i]; f.t += dt; const u = f.t / (f.n ? 0.42 : 0.3); if (u >= 1) { flashes.splice(i, 1); continue; } const s = f.n ? 1 + Math.sin(Math.min(1, u * 2.4) * Math.PI) * 0.05 - out3(u) * 0.16 : 1 - u * 0.05, P = f.pts.map((p) => [f.cx + (p[0] - f.cx) * s, f.cy + (p[1] - f.cy) * s]); if (f.n) { g.globalAlpha = 0.3 * (1 - u); g.fillStyle = f.col; g.beginPath(); P.forEach((p, j) => g[j ? 'lineTo' : 'moveTo'](p[0], p[1])); g.closePath(); g.fill(); } magic(P, (1 - u) * (f.n ? 1 : 0.6), f.n ? C.mint : '#8fb9c4', true, f.n ? 1 + (1 - u) * 0.6 : 0.7); }
    if (st && st.length > 1) { magic(st, 1, ui.tired ? '#9ad8d0' : C.mint, false, 1); const [x, y] = st.at(-1); g.globalCompositeOperation = 'lighter'; g.drawImage(SP.gm, x - 42, y - 42, 84, 84); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#f1fffb'; starPath(g, x, y, 15 + Math.sin(time * 20) * 2, time * 5); g.fill(); if (pv) { g.globalAlpha = 0.4; g.setLineDash([10, 12]); ink([st.at(-1), st[0]], 4, C.mint); g.setLineDash([]); g.globalAlpha = 1; } }
    if (ui.hint) { const { x, y, r } = ui.hint, u = (time * 0.62) % 1.35, n = 40, P = []; for (let i = 0; i <= n * Math.min(1, u); i++) { const a = -Math.PI / 2 + i / n * TAU * 1.02; P.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); } g.save(); g.globalAlpha = 0.5; g.setLineDash([14, 14]); g.lineWidth = 5; g.strokeStyle = '#eafffa'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); g.restore(); if (P.length > 1) { const al = u > 1 ? 1 - (u - 1) / 0.35 : 1; g.globalAlpha = al; magic(P, al, C.mint, false, 0.8); const [hx, hy] = P.at(-1); g.globalAlpha = al; g.fillStyle = '#fff'; g.strokeStyle = C.ink; g.lineWidth = 5; g.beginPath(); g.arc(hx + 8, hy + 10, 19, 0, TAU); g.stroke(); g.fill(); g.globalAlpha = 1; } }
    if (cnt && st) { const [x, y] = st.at(-1); label('×' + cnt, x + 34, y - 46, 40, C.gold); }
    // 粒子
    for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.t += dt; if (p.t > p.l) { parts[i] = parts.at(-1); parts.pop(); continue; } p.vy += p.g * dt; p.vx *= Math.exp(-dt * 2.2); p.vy *= Math.exp(-dt * 1.2); p.x += p.vx * dt; p.y += p.vy * dt; const u = 1 - p.t / p.l, r = p.r * (0.3 + 0.7 * u) * 1.5; g.fillStyle = p.col; g.globalAlpha = Math.min(1, u * 1.8); if (p.s === 'star') { starPath(g, p.x, p.y, r * 1.7, p.a + p.t * p.w); g.fill(); } else if (p.s === 'puff') { g.beginPath(); g.arc(p.x, p.y, p.r * 4 * (1.3 - u * 0.6), 0, TAU); g.fill(); } else { g.beginPath(); g.arc(p.x, p.y, r, 0, TAU); g.fill(); } } g.globalAlpha = 1;
    for (let i = rings.length - 1; i >= 0; i--) { const r = rings[i]; r.t += dt; const u = r.t / r.l; if (u >= 1) { rings.splice(i, 1); continue; } g.globalAlpha = 1 - u; g.strokeStyle = r.col; g.lineWidth = r.w * (1 - u) + 1; const d = r.r0 + (r.r1 - r.r0) * out3(u); g.beginPath(); g.ellipse(r.x, r.y, d, d * r.flat, 0, 0, TAU); g.stroke(); } g.globalAlpha = 1;
    for (let i = zaps.length - 1; i >= 0; i--) { const z = zaps[i]; z.t += dt; const u = z.t / 0.28; if (u >= 1) { zaps.splice(i, 1); continue; } g.lineCap = g.lineJoin = 'round'; for (const [w, c, a] of [[34, z.col, 0.25], [15, z.col, 0.9], [6, '#fff', 1]]) { g.globalAlpha = a * (1 - u); g.strokeStyle = c; g.lineWidth = w * (1 - u * 0.6); g.beginPath(); z.P.forEach((p, j) => g[j ? 'lineTo' : 'moveTo'](p[0], p[1])); g.stroke(); } } g.globalAlpha = 1;
    // 雨：遠近三層
    g.setTransform(dpr, 0, 0, dpr, 0, 0); const wind = 0.16 + storm * 0.09; g.lineCap = 'round'; const fall = ui.slow ?? 1; if (storm >= 0) for (let L = 0; L < 3; L++) { g.beginPath(); for (const p of streaks) { if (Math.floor(p.z * 3) !== L) continue; const v = (620 + L * 330) * (1 + storm * 0.2) * fall; p.y += v * dt; p.x -= v * wind * dt; if (p.y > H + 30) { p.y = -30; p.x = Math.random() * (W + 200); } if (p.x < -30) p.x += W + 220; const l = (11 + L * 9) * (0.45 + 0.55 * fall); g.moveTo(p.x, p.y); g.lineTo(p.x + l * wind, p.y - l); } g.lineWidth = 0.9 + L * 0.5; g.strokeStyle = `rgba(186,214,232,${0.13 + L * 0.07 + storm * 0.03})`; g.stroke(); }
    g.setTransform(dpr * k, 0, 0, dpr * k, dpr * (ox + sx), dpr * (oy + sy));
    for (let i = texts.length - 1; i >= 0; i--) { const t = texts[i]; t.t += dt; if (t.t > t.l) { texts.splice(i, 1); continue; } t.pop *= Math.exp(-dt * 11); const u = t.t / t.l, s = (t.t < 0.12 && !t.key ? back(t.t / 0.12) : 1) * (1 + t.pop * 0.28); g.globalAlpha = clamp((1 - u) * 4, 0, 1); label(t.s, t.x, t.y - out3(u) * 46, t.size * s, t.col, t.line); g.globalAlpha = 1; }
    if (white > 0) { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = `rgba(255,250,235,${Math.min(0.55, white)})`; g.fillRect(0, 0, cv.width, cv.height); white = Math.max(0, white - dt * 2.6); }
    if (storm > 1 && Math.random() < dt * 0.13) white = 0.16;
  };
  function label(s, x, y, size, col, line = C.ink) { const m = Math.max(size, 17 / k * (size / 34)); g.font = `900 ${m}px Huninn, "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; const w = g.measureText(s).width / 2 + 8, l = -ox / k + w, r = (W - ox) / k - w; x = clamp(x, l, Math.max(l, r)); g.lineWidth = m * 0.26; g.strokeStyle = line; g.strokeText(s, x, y); g.fillStyle = col; g.fillText(s, x, y); }
  R.setLow = () => { if (low) return; low = true; R.resize(W, H, A); };
  R.clear = () => { parts.length = rings.length = texts.length = flashes.length = zaps.length = 0; };
  return R;
}
