// 在畫面上畫魔法陣：手指／滑鼠的筆跡、辨識後「吸」成漂亮的形狀、圈圈先畫先等。只管畫面座標。
import { Ease } from '../../js/feel.js';
import { align, box } from './shapes.js?v=6';
import { COL, TAU, glow, sigil, layout, path } from './art.js?v=6';
import { play } from './audio.js?v=6';
export function createPad(grammar, on) {
  let cur = null, comp = null, trails = [], demo = null, t = 0, hold = null, col = COL.light; const HOLD = 3.4, told = new Set();
  const len = (s) => { let L = 0; for (let i = 1; i < s.length; i++) L += Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]); return L; };
  const clear = () => { cur = null; comp = null; };
  function fizz(msg) { if (comp) trails.push({ comp, t: 0, d: 0.35, bad: true }); comp = null; play('fizz'); if (msg) on.msg(msg); }
  function release() { const c = comp; comp = null; c.col = COL[c.hold.elem]; c.done = c.hold; trails.push({ comp: c, t: 0, d: 0.42 }); on.cast(c.hold, { q: c.qs.reduce((x, y) => x + y, 0) / c.qs.length, at: [c.cx, c.cy], R: c.R }); }
  function finish() {
    const s = cur; cur = null; if (!s) return; const L = len(s), seq = comp ? comp.seq : [], b = box(s), dx = s[s.length - 1][0] - s[0][0], dy = s[s.length - 1][1] - s[0][1];
    if (L < 12) { if (comp) { if (comp.hold) release(); return; } on.tap(s[0]); return; } // 點一下：往那邊射
    const r = grammar.read(seq, s, L);
    if (comp) on.read(r.type !== 'no');
    if (r.type === 'locked' && !comp) { trails.push({ raw: s, t: 0, d: 0.22, col: COL.light }); on.cast(grammar.bolt, { q: 0.5, dx, dy }); if (!told.has(r.sigil.id)) { told.add(r.sigil.id); on.msg(r.sigil.only ? `「${r.sigil.name}」只有米米會放` : `畫出「${r.sigil.name}」的形狀了，拿到陣圖就能放`); } return; }
    if (comp && comp.hold && (r.type === 'locked' || r.type === 'no')) { trails.push({ raw: s, t: 0, d: 0.3, bad: true }); return release(); }
    if (r.type === 'locked') { trails.push({ raw: s, t: 0, d: 0.35, bad: true }); fizz(r.sigil.only ? `「${r.sigil.name}」只有米米會放` : `「${r.sigil.name}」的陣圖還沒拿到`); return; }
    if (r.type === 'no') { trails.push({ raw: s, t: 0, d: 0.35, bad: true }); play('fizz'); comp.miss++; comp.t = 0; if (comp.miss > 2) fizz('這個圈散掉了，再畫一次'); else on.msg('圈圈裡這一筆看不出來，再畫一次就好'); return; }
    if (r.sigil && r.sigil.id === 'bolt') { trails.push({ raw: s, t: 0, d: 0.22, col: COL.light }); on.cast(r.sigil, { q: 0.5, dx, dy }); return; }
    const al = align(s, r.shape), q = Math.max(0, Math.min(1, 1 - (al.d - 0.03) / 0.13)); demo && r.sigil && demo.g.id === r.sigil.id && (demo = null);
    if (r.type === 'step' && !comp) { const R = Math.max(34, (b.w + b.h) / 4); comp = { seq: r.seq, cx: b.x, cy: b.y, R, parts: [{ from: al.from, to: al.pts.map((p) => [b.x + (p[0] - b.x) * R * 2 / b.m, b.y + (p[1] - b.y) * R * 2 / b.m]), t: 0 }], t: 0, qs: [q], miss: 0 }; play('snap', 0); on.step(comp.seq); return; }
    if (comp) { // 圈圈裡的一筆：吸到圈的正中央
      const nseq = comp.seq.concat(r.shape), k = layout(nseq)[nseq.length - 1].pts, kb = box(k), want = r.shape === 'line' ? comp.R * 1.76 / b.m : comp.R * kb.m / b.m, ab = box(al.pts), ox = comp.cx + (r.shape === 'line' ? 0 : kb.x * comp.R), oy = comp.cy + (r.shape === 'line' ? 0 : kb.y * comp.R);
      comp.parts.push({ from: al.from, to: al.pts.map((p) => [ox + (p[0] - ab.x) * want, oy + (p[1] - ab.y) * want]), t: 0 }); comp.qs.push(q); comp.t = 0;
      if (r.type === 'step') { comp.seq = r.seq; comp.hold = r.hold; comp.miss = 0; play('snap', comp.seq.length - 1); on.step(comp.seq); return; }
      const c = comp; comp = null; c.col = COL[r.sigil.elem]; c.done = r.sigil; trails.push({ comp: c, t: 0, d: 0.42 }); on.cast(r.sigil, { q: c.qs.reduce((x, y) => x + y, 0) / c.qs.length, at: [c.cx, c.cy], R: c.R }); return;
    }
    trails.push({ morph: { from: al.from, to: al.pts }, t: 0, d: 0.36, col: COL[r.sigil.elem] }); on.cast(r.sigil, { q, dx, dy, at: [b.x, b.y] });
  }
  return {
    get drawing() { return !!cur || !!comp; }, get comp() { return comp; }, get stroke() { return cur; }, get demo() { return demo; },
    down(p) { cur = [p]; if (comp) comp.t = 0; }, move(p) { if (!cur) return; const q = cur[cur.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 1.5) return; cur.push(p); if (cur.length % 9 === 0) play('draw', Math.floor(cur.length / 9)); if (cur.length > 900) finish(); }, up() { finish(); }, drop() { cur = null; if (comp) comp.t = 0; }, clear, // drop：這一筆被系統打斷，不算數，畫好的圈留著
    teach(g, x, y, R) { demo = g && { g, x, y, R, t: 0 }; }, moveDemo(x, y, R) { if (demo) Object.assign(demo, { x, y, R }); },
    step(dt) { t += dt; if (comp && !cur) { comp.t += dt; if (comp.hold && comp.t > 0.8) release(); else if (comp.t > HOLD) fizz(); } if (comp) for (const p of comp.parts) p.t += dt; for (const q of trails) { q.t += dt; if (q.comp) for (const p of q.comp.parts) p.t += dt; } trails = trails.filter((q) => q.t < q.d); if (demo) demo.t += dt; },
    draw(c) {
      c.lineCap = c.lineJoin = 'round';
      const stroke = (pts, w, s, a = 1) => { if (pts.length < 2) return; c.globalAlpha = a; c.lineWidth = w; c.strokeStyle = s; c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length - 1; i++) c.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2); c.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]); c.stroke(); c.globalAlpha = 1; };
      const light = (pts, s, a = 1) => { c.globalCompositeOperation = 'lighter'; stroke(pts, 9, s, 0.2 * a); c.globalCompositeOperation = 'source-over'; stroke(pts, 3.6, s, a); stroke(pts, 1.5, '#fffdf2', a); }; // 筆很細，看得清楚自己畫到哪
      const parts = (cp, s, a) => { for (const p of cp.parts) { const u = Ease.outBack(Math.min(1, p.t / 0.2)); light(p.from.map((q, i) => [q[0] + (p.to[i][0] - q[0]) * u, q[1] + (p.to[i][1] - q[1]) * u]), s, a); } };
      if (demo && !cur && !comp) { const n = demo.g.seq.length, T = n * 0.75 + 1.1, u = (demo.t % T) / (n * 0.75); c.save(); c.translate(demo.x, demo.y); c.globalAlpha = 0.24; sigil(c, demo.g.seq, demo.R, '#ffffff', { deco: false, glow: false, lw: 4 }); c.globalAlpha = 0.95; sigil(c, demo.g.seq, demo.R, COL[demo.g.elem], { deco: false, grow: Math.min(1, u), lw: 5 }); if (u < 1) { const L = layout(demo.g.seq), i = Math.min(n - 1, Math.floor(u * n)), k = Ease.inOutCubic(u * n - i), P = L[i].pts, m = (P.length - 1) * k, e = Math.min(P.length - 2, Math.floor(m)); const x = (P[e][0] + (P[e + 1][0] - P[e][0]) * (m - e)) * demo.R, y = (P[e][1] + (P[e + 1][1] - P[e][1]) * (m - e)) * demo.R; c.globalAlpha = 1; glow(c, x, y, 30, COL[demo.g.elem]); c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, 6, 0, TAU); c.fill(); } c.restore(); }
      if (comp) { const a = Math.min(1, (HOLD - comp.t) * 1.5); c.save(); c.translate(comp.cx, comp.cy); c.globalAlpha = a; c.rotate(t * 0.8); c.strokeStyle = col; c.lineWidth = 1.5; c.beginPath(); c.arc(0, 0, comp.R * 1.14, 0, TAU); c.stroke(); for (let i = 0; i < 6; i++) { const q = i / 6 * TAU; c.fillStyle = col; c.beginPath(); c.arc(Math.cos(q) * comp.R * 1.14, Math.sin(q) * comp.R * 1.14, 2.6, 0, TAU); c.fill(); } c.restore(); glow(c, comp.cx, comp.cy, comp.R * 1.3, col, 0.22 * a); parts(comp, col, a);
        // 還可以往下畫什麼：在圈圈外面排一排小提示
        const op = grammar.options(comp.seq).slice(0, 7), w = 34, x0 = Math.max(6, Math.min(innerWidth - op.length * w - 6, comp.cx - op.length * w / 2)), y0 = comp.cy - comp.R * 1.14 - 30 < 100 ? comp.cy + comp.R * 1.14 + 26 : comp.cy - comp.R * 1.14 - 26; if (!cur) op.forEach(([s, L], i) => { const g = L[0]; c.save(); c.translate(x0 + (i + 0.5) * w, y0); c.globalAlpha = 0.9 * a; c.fillStyle = 'rgba(40,32,58,.82)'; c.beginPath(); c.arc(0, 0, 15, 0, TAU); c.fill(); sigil(c, [s], 9.5, COL[g.elem], { deco: false, glow: false, lw: 2.4 }); c.restore(); }); }
      if (cur) light(cur, col); 
      for (const q of trails) { const u = q.t / q.d, a = 1 - Ease.inCubic(u); if (q.raw) light(q.raw, q.bad ? '#b9a9b5' : q.col, a); if (q.morph) { const k = Ease.outBack(Math.min(1, u * 2)); light(q.morph.from.map((p, i) => [p[0] + (q.morph.to[i][0] - p[0]) * k, p[1] + (q.morph.to[i][1] - p[1]) * k]), q.col, a); } if (q.comp) { const z = q.bad ? 1 - u * 0.2 : 1 + Ease.inBack(u) * 0.35; c.save(); c.translate(q.comp.cx, q.comp.cy); c.scale(z, z); c.translate(-q.comp.cx, -q.comp.cy); if (!q.bad) glow(c, q.comp.cx, q.comp.cy, q.comp.R * 1.8, q.comp.col, 0.55 * a); parts(q.comp, q.bad ? '#b9a9b5' : q.comp.col, a); c.restore(); } }
    },
  };
}
