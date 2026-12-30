// 特效：粒子、爆炸、閃電、地上的魔法陣、數字。全部用世界座標。
import { Ease } from '../../js/feel.js';
import { INK, TAU, COL, glow, sigil, starPath } from './art.js';
const FONT = 'Huninn, "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif', rnd = (a = 1) => (Math.random() - 0.5) * 2 * a;
export function createFx(cap = 320) {
  let P = [], B = [], G = [], N = [], F = []; const o = { shake: 0, flash: 0, flashCol: '255,255,255' };
  const add = (p) => { if (P.length > cap) P.splice(0, 20); P.push({ vx: 0, vy: 0, t: 0, life: 0.6, s: 8, rot: rnd(3), vr: rnd(5), g: 0, col: '#fff', k: 'dot', drag: 2, ...p }); };
  const burst = (x, y, n, v, q = {}) => { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, s = v * (0.35 + Math.random() * 0.8); add({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - (q.up || 0), life: 0.35 + Math.random() * 0.4, ...q }); } };
  const ring = (x, y, r, col, d = 0.42, w = 9) => B.push({ k: 'ring', x, y, r, col, t: 0, d, w });
  const zig = (x, y, x2, y2, w = 6, col = '#fff3a8') => { const n = Math.max(4, Math.round(Math.hypot(x2 - x, y2 - y) / 24)), mk = () => Array.from({ length: n + 1 }, (_, i) => { const u = i / n, j = i && i < n ? 13 : 0; return [x + (x2 - x) * u + rnd(j), y + (y2 - y) * u + rnd(j)]; }); B.push({ k: 'zig', pts: mk(), pts2: mk(), t: 0, d: 0.26, w, col, x: x2, y: y2 }); };
  return Object.assign(o, {
    add, burst, ring, zig, clear() { P = []; B = []; G = []; N = []; F = []; },
    kick(n) { o.shake = Math.min(18, Math.max(o.shake, n)); }, light(a, col = '255,255,255') { o.flash = Math.max(o.flash, a); o.flashCol = col; },
    num(x, y, s, col, big) { N.push({ x: x + rnd(12), y, s, col, big, t: 0 }); if (N.length > 40) N.shift(); },
    circle(g, x, y, r) { G.push({ seq: g.seq, col: COL[g.elem], x, y, r, t: 0, d: Math.max(0.9, (g.dur || (g.hits ? g.hits * 0.16 : 0.5)) + 0.5) }); },
    boom(x, y, r, elem, small, big) {
      const c = COL[elem]; ring(x, y, r, c, small ? 0.34 : 0.5, small ? 8 : 13); B.push({ k: 'glow', x, y, r: r * 1.5, col: c, t: 0, d: 0.35 });
      if (elem === 'fire') { burst(x, y - 8, small ? 9 : big ? 34 : 18, r * (small ? 2.4 : 2.6), { k: 'flame', s: small ? 13 : 22, up: 60, drag: 4 }); burst(x, y, small ? 5 : 12, r * 1.7, { k: 'smoke', s: small ? 11 : 20, col: '#5b4a4c', life: 0.8, drag: 3 }); if (big) { ring(x, y, r * 0.6, '#fff3c8', 0.4, 18); burst(x, y, 16, r * 2.6, { k: 'rock', s: 10, g: 620, up: 260, life: 0.8, col: '#7a5a50' }); } }
      if (elem === 'ice') burst(x, y - 8, small ? 9 : 24, r * 2.4, { k: 'shard', s: small ? 10 : 15, col: '#d6f6ff', drag: 3.4 }); if (elem === 'light') burst(x, y - 6, small ? 7 : 16, r * 2.6, { k: 'star', s: small ? 9 : 13, col: '#ffe48a', drag: 3 });
    },
    strike(x, y, big, foe) { const h = 330; zig(x + rnd(50), y - h, x, y, big ? 13 : 9, foe ? '#ffb0c8' : '#fff3a8'); zig(x + rnd(80), y - h, x, y, 4, foe ? '#ff8aa8' : '#ffe07a'); ring(x, y, big ? 62 : 44, foe ? '#ff7a8a' : '#ffe07a', 0.3, 7); B.push({ k: 'glow', x, y, r: 105, col: foe ? '#ff7a8a' : '#ffd84a', t: 0, d: 0.28 }); burst(x, y, 6, 190, { k: 'spark', s: 9, col: '#fff3a8', drag: 3 }); },
    fall(x, y, d, big, col) { F.push({ x, y, d, big, col, t: 0 }); },
    wind(x, y, r) { for (let i = 0; i < 22; i++) { const a = i / 22 * TAU * 2; add({ k: 'gust', x: x + Math.cos(a) * 22, y: y + Math.sin(a) * 16, vx: Math.cos(a) * r * 3.4, vy: Math.sin(a) * r * 3, s: 20, col: '#d9fff0', life: 0.45, drag: 3.4, rot: a, vr: 0 }); } ring(x, y, r, '#c8ffe8', 0.4, 12); },
    step(dt) {
      for (const p of P) { p.t += dt; const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy = p.vy * k + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; } P = P.filter((p) => p.t < p.life);
      for (const L of [B, G]) for (const b of L) b.t += dt; B = B.filter((b) => b.t < b.d); G = G.filter((b) => b.t < b.d); for (const n of N) n.t += dt; N = N.filter((n) => n.t < 0.85); for (const f of F) f.t += dt; F = F.filter((f) => f.t < f.d);
      o.shake *= Math.exp(-9 * dt); if (o.shake < 0.2) o.shake = 0; o.flash = Math.max(0, o.flash - dt * 2.6);
    },
    ground(c, now) { for (const g of G) { const a = Math.min(1, g.t * 7), z = Math.min(1, (g.d - g.t) * 3); c.save(); c.translate(g.x, g.y); c.scale(1, 0.72); const s = Ease.outBack(a); c.scale(s, s); const calm = 1 - 0.62 * Ease.inOutCubic(Math.min(1, Math.max(0, g.t - 0.35) * 2)); c.globalAlpha = 0.9 * calm * Ease.outCubic(z); glow(c, 0, 0, g.r * 1.35, g.col, 0.42); sigil(c, g.seq, g.r / 1.14, g.col, { spin: now * 0.9, lw: Math.max(2.4, Math.min(5, g.r * 0.022)) }); c.restore(); } },
    air(c) {
      for (const f of F) { const u = Ease.inCubic(f.t / f.d), h = (1 - u) * 520, x = f.x + (1 - u) * 230, y = f.y - h; c.save(); c.translate(x, y); glow(c, 0, 0, f.big ? 150 : 46, f.col, 0.9); c.rotate(-0.42); c.globalCompositeOperation = 'lighter'; const g = c.createLinearGradient(0, 0, 0, f.big ? -260 : -120); g.addColorStop(0, f.col); g.addColorStop(1, f.col + '00'); c.fillStyle = g; const w = f.big ? 52 : 11; c.beginPath(); c.moveTo(-w, 0); c.lineTo(0, f.big ? -260 : -120); c.lineTo(w, 0); c.fill(); c.globalCompositeOperation = 'source-over'; c.rotate(f.t * 6); if (f.big) { c.fillStyle = '#8a4a3c'; c.strokeStyle = INK; c.lineWidth = 5; c.beginPath(); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, q = 50 + Math.sin(i * 4.1) * 8; i ? c.lineTo(Math.cos(a) * q, Math.sin(a) * q) : c.moveTo(Math.cos(a) * q, Math.sin(a) * q); } c.closePath(); c.fill(); c.stroke(); c.fillStyle = '#ffb04a'; for (const [a, b, r] of [[-16, -12, 12], [14, 8, 15], [-8, 22, 8], [18, -22, 7]]) { c.beginPath(); c.arc(a, b, r, 0, TAU); c.fill(); } } else { c.fillStyle = '#fff6cf'; c.strokeStyle = INK; c.lineWidth = 2.4; c.beginPath(); starPath(c, 0, 0, 13); c.fill(); c.stroke(); } c.restore(); }
      for (const p of P) { const u = p.t / p.life, z = 1 - Ease.inCubic(u); c.save(); c.translate(p.x, p.y); c.globalAlpha = Math.min(1, z * 1.5);
        if (p.k === 'star') { c.rotate(p.rot); c.fillStyle = p.col; c.strokeStyle = INK; c.lineWidth = 1.8; c.beginPath(); starPath(c, 0, 0, p.s * (0.5 + z * 0.6)); c.fill(); c.stroke(); }
        else if (p.k === 'flame') { const s = p.s * (0.45 + z * 0.75); c.fillStyle = u < 0.35 ? '#ffe07a' : u < 0.65 ? '#ff9a45' : '#e4573d'; c.beginPath(); c.moveTo(0, -s * 1.35); c.quadraticCurveTo(s * 0.95, -s * 0.2, 0, s * 0.7); c.quadraticCurveTo(-s * 0.95, -s * 0.2, 0, -s * 1.35); c.fill(); }
        else if (p.k === 'smoke') { c.globalAlpha *= 0.4; c.fillStyle = p.col; c.beginPath(); c.arc(0, 0, p.s * (0.7 + u), 0, TAU); c.fill(); }
        else if (p.k === 'puff') { c.fillStyle = p.col; c.strokeStyle = INK; c.lineWidth = 2; const s = p.s * (0.4 + z * 0.8); c.beginPath(); c.arc(0, 0, s, 0, TAU); c.fill(); c.stroke(); }
        else if (p.k === 'shard') { c.rotate(Math.atan2(p.vy, p.vx)); c.fillStyle = p.col; c.strokeStyle = '#4d8fb0'; c.lineWidth = 1.7; c.beginPath(); c.moveTo(p.s, 0); c.lineTo(0, p.s * 0.36); c.lineTo(-p.s * 0.8, 0); c.lineTo(0, -p.s * 0.36); c.closePath(); c.fill(); c.stroke(); }
        else if (p.k === 'spark') { c.rotate(Math.atan2(p.vy, p.vx)); c.strokeStyle = p.col; c.lineWidth = 2.8; c.lineCap = 'round'; c.beginPath(); c.moveTo(-p.s * z, 0); c.lineTo(p.s * z, 0); c.stroke(); }
        else if (p.k === 'gust') { c.rotate(p.rot + 1.2); c.strokeStyle = p.col; c.lineWidth = 5 * z; c.lineCap = 'round'; c.beginPath(); c.arc(0, 0, p.s, -0.7, 0.9); c.stroke(); }
        else if (p.k === 'rock') { c.rotate(p.rot); c.fillStyle = p.col; c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.moveTo(-p.s, 2); c.lineTo(-3, -p.s); c.lineTo(p.s, -2); c.lineTo(4, p.s * 0.8); c.closePath(); c.fill(); c.stroke(); }
        else if (p.k === 'heart') { c.scale(p.s / 10 * z, p.s / 10 * z); c.fillStyle = p.col; c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 8); c.bezierCurveTo(-16, -3, -8, -14, 0, -5); c.bezierCurveTo(8, -14, 16, -3, 0, 8); c.fill(); c.stroke(); }
        else if (p.k === 'snow') { c.fillStyle = '#f2fcff'; c.beginPath(); c.arc(0, 0, p.s * z, 0, TAU); c.fill(); }
        else { c.fillStyle = p.col; c.beginPath(); c.arc(0, 0, p.s * z, 0, TAU); c.fill(); }
        c.restore(); }
      for (const b of B) { const u = b.t / b.d;
        if (b.k === 'ring') { const q = Ease.outCubic(u); c.globalAlpha = 1 - Ease.inCubic(u); c.lineWidth = b.w * (1 - q) + 1.5; c.strokeStyle = b.col; c.beginPath(); c.ellipse(b.x, b.y, b.r * q, b.r * q * 0.78, 0, 0, TAU); c.stroke(); }
        if (b.k === 'glow') glow(c, b.x, b.y, b.r, b.col, 1 - Ease.inCubic(u));
        if (b.k === 'zig') { c.globalAlpha = 1 - Ease.inCubic(u); c.lineCap = c.lineJoin = 'round'; const Q = u < 0.45 ? b.pts : b.pts2; for (const [w, s] of [[b.w * 1.9, b.col + '66'], [b.w, b.col], [b.w * 0.4, '#fff']]) { c.lineWidth = w * (1 - u * 0.5); c.strokeStyle = s; c.beginPath(); Q.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.stroke(); } }
        c.globalAlpha = 1; }
    },
    nums(c) { c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; for (const n of N) { const u = n.t / 0.85, k = Ease.outBack(Math.min(1, n.t * 6)) * (n.big ? 1.45 : 1); c.globalAlpha = 1 - Ease.inCubic(u); c.save(); c.translate(n.x, n.y - 40 * Ease.outCubic(u)); c.scale(k, k); c.font = `19px ${FONT}`; c.lineWidth = 5; c.strokeStyle = INK; c.strokeText(n.s, 0, 0); c.fillStyle = n.col; c.fillText(n.s, 0, 0); c.restore(); } c.globalAlpha = 1; },
  });
}
