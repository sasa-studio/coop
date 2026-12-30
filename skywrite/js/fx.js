// 粒子與魔法效果。座標都是畫面像素。
import { Ease } from '../../js/feel.js';
const TAU = Math.PI * 2, INK = '#3b2a20';
const rnd = (a, b) => a + Math.random() * (b - a);
export function createFx() {
  let P = [], bolts = [], rings = [], nums = [], sheets = [], flash = 0, flashCol = '255,255,255', shake = 0;
  const MAX = 420;
  const add = (o) => { if (P.length < MAX) P.push({ t: 0, vx: 0, vy: 0, g: 0, rot: 0, vr: 0, drag: 0, ...o }); };
  function flame(c, s) {
    const d = (k, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(0, -s * 1.25 * k); c.bezierCurveTo(s * 0.35 * k, -s * 0.55 * k, s * 0.75 * k, -s * 0.2 * k, s * 0.6 * k, s * 0.3 * k); c.bezierCurveTo(s * 0.45 * k, s * 0.75 * k, -s * 0.45 * k, s * 0.75 * k, -s * 0.6 * k, s * 0.3 * k); c.bezierCurveTo(-s * 0.75 * k, -s * 0.1 * k, -s * 0.2 * k, -s * 0.4 * k, 0, -s * 1.25 * k); c.fill(); };
    d(1.12, '#b83a22'); d(1, '#ff7a3c'); c.translate(0, s * 0.12); d(0.62, '#ffd35a');
  }
  const DRAW = {
    dot(c, p, k) { c.fillStyle = p.col; c.beginPath(); c.arc(0, 0, p.s * k, 0, TAU); c.fill(); },
    puff(c, p, k) { c.fillStyle = p.col; c.globalAlpha *= 0.8; c.beginPath(); c.arc(0, 0, p.s * (1.4 - 0.5 * k), 0, TAU); c.fill(); },
    flame(c, p, k) { flame(c, p.s * (0.35 + 0.65 * k)); },
    star(c, p, k) { const s = p.s * k; c.fillStyle = p.col; c.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? s * 0.34 : s, a = i * TAU / 8; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.fill(); },
    shard(c, p, k) { const s = p.s * k; c.fillStyle = p.col; c.strokeStyle = '#4d8fb0'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(0, -s); c.lineTo(s * 0.55, 0); c.lineTo(0, s * 0.8); c.lineTo(-s * 0.5, s * 0.1); c.closePath(); c.fill(); c.stroke(); },
    leaf(c, p, k) { const s = p.s * k; c.fillStyle = p.col; c.beginPath(); c.moveTo(-s, 0); c.quadraticCurveTo(0, -s * 0.9, s, 0); c.quadraticCurveTo(0, s * 0.9, -s, 0); c.fill(); },
    drop(c, p, k) { c.strokeStyle = p.col; c.lineWidth = 2; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, 0); c.lineTo(-p.vx * 0.022, -p.vy * 0.022); c.stroke(); },
  };
  function boltPath(x0, y0, x1, y1, n = 9, w = 16) { const a = [[x0, y0]]; for (let i = 1; i < n; i++) { const u = i / n; a.push([x0 + (x1 - x0) * u + rnd(-w, w), y0 + (y1 - y0) * u + rnd(-w * 0.4, w * 0.4)]); } a.push([x1, y1]); return a; }
  const api = {
    add, get shake() { return shake; }, kick(v) { shake = Math.min(14, Math.max(shake, v)); },
    flash(a, col = '255,255,255') { flash = Math.max(flash, a); flashCol = col; },
    num(x, y, text, col, big) { nums.push({ x, y, text, col, big, t: 0 }); if (nums.length > 14) nums.shift(); },
    ring(x, y, r, col) { rings.push({ x, y, r, col, t: 0 }); },
    bolt(x0, y0, x1, y1, w) { bolts.push({ pts: boltPath(x0, y0, x1, y1, Math.hypot(x1 - x0, y1 - y0) > 120 ? 9 : 5, w || 16), t: 0 }); },
    burst(x, y, n, o) { for (let i = 0; i < n; i++) { const a = rnd(0, TAU), v = rnd(0.35, 1) * (o.v || 160); add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (o.up || 0), life: rnd(0.35, 0.75) * (o.life || 1), kind: 'dot', s: rnd(3, 6), drag: 2.5, vr: rnd(-6, 6), rot: rnd(0, 6), ...o.p }); } },
    sheet(kind, S) { sheets.push({ kind, S: { ...S }, t: 0, life: { 火: 0.95, 雨: 1.9, 風: 1.15, 冰: 1.3, 日: 1.4 }[kind] || 1, seed: Math.random() * 99, next: 0 }); },
    clear() { P = []; bolts = []; rings = []; nums = []; sheets = []; flash = shake = 0; },
    step(dt) {
      shake = Math.max(0, shake - dt * 26); flash = Math.max(0, flash - dt * 3.2);
      for (const p of P) { p.t += dt; p.vy += p.g * dt; const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; }
      P = P.filter((p) => p.t < p.life);
      for (const a of [bolts, rings, nums, sheets]) for (const o of a) o.t += dt;
      bolts = bolts.filter((o) => o.t < 0.34); rings = rings.filter((o) => o.t < 0.5); nums = nums.filter((o) => o.t < 0.9);
      for (const s of sheets) {
        const { S } = s, u = s.t / s.life;
        s.next -= dt;
        if (s.next > 0) continue;
        s.next = 0.03;
        if (s.kind === '雨' && u < 0.85) for (let i = 0; i < 5; i++) add({ x: rnd(S.x - 20, S.x + S.w + 60), y: S.y - 12, vx: -130, vy: rnd(720, 980), life: S.h / 850, kind: 'drop', s: 2, col: 'rgba(205,235,255,.85)', hold: true });
        if (s.kind === '雨' && u < 0.9) add({ x: rnd(S.x, S.x + S.w), y: S.y + S.h * rnd(0.55, 1), vx: rnd(-20, 20), vy: -50, g: 260, life: 0.3, kind: 'dot', s: 2, col: '#d6efff' });
        if (s.kind === '火' && u < 0.7) { const z = Ease.outCubic(u / 0.7); for (let i = 0; i < 5; i++) add({ x: S.x + S.w * (0.5 + rnd(-0.5, 0.5) * (1 - 0.55 * z)), y: S.y + S.h * (0.98 - 0.52 * z) + rnd(-8, 8), vy: rnd(-70, -30), life: rnd(0.3, 0.55), kind: 'flame', s: rnd(12, 22) * (1.2 - 0.6 * z) * S.w / 390 }); }
        if (s.kind === '風' && u < 0.8) { for (let i = 0; i < 2; i++) add({ x: S.x - 10, y: S.y + rnd(0.2, 0.95) * S.h, vx: rnd(420, 700), vy: rnd(-60, 20), life: S.w / 560, kind: 'leaf', s: rnd(5, 9), col: ['#6fbf73', '#4fa58b', '#e0a94a'][Math.floor(rnd(0, 3))], vr: rnd(-9, 9), hold: true }); }
        if (s.kind === '冰' && u < 0.6) add({ x: rnd(S.x, S.x + S.w), y: S.y + rnd(0.1, 0.9) * S.h, vy: 30, life: 0.7, kind: 'star', s: rnd(4, 8), col: '#fff', vr: 2 });
        if (s.kind === '日' && u < 0.7) add({ x: rnd(S.x, S.x + S.w), y: S.y + rnd(0.3, 1) * S.h, vy: -46, life: 0.9, kind: 'star', s: rnd(4, 9), col: '#ffe48a' });
      }
      sheets = sheets.filter((s) => s.t < s.life);
    },
    drawBehind(c) { // 在怪後面
      for (const s of sheets) {
        const { S } = s, u = s.t / s.life, fade = Math.min(1, u * 6) * (1 - Ease.inCubic(u));
        if (s.kind === '日') {
          c.save(); c.globalAlpha = fade * 0.55; c.translate(S.x + S.w * 0.5, S.y - 10); c.rotate(s.t * 0.12);
          for (let i = 0; i < 14; i++) { c.rotate(TAU / 14); const g = c.createLinearGradient(0, 0, 0, S.h * 1.25); g.addColorStop(0, 'rgba(255,236,150,.95)'); g.addColorStop(1, 'rgba(255,226,120,0)'); c.fillStyle = g; c.beginPath(); c.moveTo(-6, 0); c.lineTo(6, 0); c.lineTo(S.w * 0.11, S.h * 1.25); c.lineTo(-S.w * 0.11, S.h * 1.25); c.fill(); }
          c.restore();
        }
        if (s.kind === '冰') { // 冰刺從地上長出來
          c.save(); c.globalAlpha = Math.min(1, (1 - u) * 3); const grow = Ease.outBack(Math.min(1, u * 5));
          for (let i = 0; i < 13; i++) { const r = Math.abs(Math.sin(i * 12.9 + s.seed)), d = (i * 0.618 + s.seed) % 1, x = S.x + S.w * (0.5 + (i / 12 - 0.5) * (0.45 + 0.6 * d)), y = S.y + S.h * (0.55 + 0.42 * d), h = S.h * (0.09 + 0.12 * r) * (0.5 + d * 0.7) * grow, w = h * 0.34; c.fillStyle = '#c9effb'; c.strokeStyle = '#4d8fb0'; c.lineWidth = 2; c.lineJoin = 'round'; c.beginPath(); c.moveTo(x - w, y); c.lineTo(x - w * 0.2, y - h); c.lineTo(x + w, y); c.closePath(); c.fill(); c.stroke(); c.fillStyle = 'rgba(255,255,255,.75)'; c.beginPath(); c.moveTo(x - w * 0.55, y - 2); c.lineTo(x - w * 0.2, y - h * 0.82); c.lineTo(x - w * 0.05, y - 2); c.fill(); }
          c.restore();
        }
      }
    },
    drawFront(c) {
      for (const s of sheets) if (s.kind === '風') {
        const { S } = s, u = s.t / s.life; c.save(); c.lineCap = 'round';
        for (let i = 0; i < 6; i++) {
          const v = Ease.outCubic(Math.min(1, Math.max(0, u * 1.5 - i * 0.07))); if (v <= 0 || v >= 1) continue;
          const y = S.y + S.h * (0.3 + 0.11 * i), x = S.x - S.w * 0.4 + v * S.w * 1.5, L = S.w * 0.3;
          c.globalAlpha = (1 - v) * 1.6 > 1 ? 1 : (1 - v) * 1.6; c.strokeStyle = '#fff'; c.lineWidth = 5; c.beginPath(); c.moveTo(x - L, y); c.bezierCurveTo(x - L * 0.5, y - 12, x, y - 6, x + L * 0.3, y); c.arc(x + L * 0.3, y - 13, 13, Math.PI / 2, -Math.PI * 0.8, true); c.stroke(); c.strokeStyle = '#4fc7a4'; c.lineWidth = 2; c.stroke();
        }
        c.restore();
      }
      for (const p of P) { const u = p.t / p.life, k = p.hold ? 1 : 1 - Ease.inCubic(u); c.save(); c.translate(p.x, p.y); if (p.rot) c.rotate(p.rot); c.globalAlpha = p.hold ? 1 : Math.min(1, (1 - u) * 2.5); DRAW[p.kind](c, p, k); c.restore(); }
      for (const r of rings) { const u = Ease.outCubic(r.t / 0.5); c.globalAlpha = 1 - r.t / 0.5; c.strokeStyle = r.col; c.lineWidth = 7 * (1 - u) + 1; c.beginPath(); c.arc(r.x, r.y, r.r * u, 0, TAU); c.stroke(); c.globalAlpha = 1; }
      c.lineJoin = c.lineCap = 'round';
      for (const b of bolts) { const a = 1 - Ease.inCubic(b.t / 0.34); c.globalAlpha = a; for (const [w, col] of [[15, 'rgba(255,214,60,.45)'], [9, INK], [6, '#ffd23c'], [2.5, '#fff']]) { c.lineWidth = w * (0.5 + 0.5 * a); c.strokeStyle = col; c.beginPath(); b.pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.stroke(); } c.globalAlpha = 1; }
      c.textAlign = 'center'; c.textBaseline = 'middle';
      for (const n of nums) { const u = n.t / 0.9, k = Ease.outBack(Math.min(1, u * 5)); c.globalAlpha = Math.min(1, (1 - u) * 3); c.font = `${(n.big ? 27 : 19) * k}px Huninn, "PingFang TC", "Noto Sans TC", sans-serif`; c.lineWidth = 5; c.strokeStyle = INK; const y = n.y - 34 * Ease.outCubic(u); c.strokeText(n.text, n.x, y); c.fillStyle = n.col; c.fillText(n.text, n.x, y); c.globalAlpha = 1; }
    },
    drawFlash(c, S) { if (flash > 0) { c.fillStyle = `rgba(${flashCol},${Math.min(0.75, flash)})`; c.fillRect(S.x, S.y, S.w, S.h); } },
    flame,
  };
  return api;
}
