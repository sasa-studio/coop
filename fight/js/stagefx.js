// 會動的場地：窗光和灰塵、沙上的光斑、牆上擺設跟著打擊晃、沙上留下腳印和滑行的溝。
// 只畫畫面，不改引擎。數值在 data/visuals.json 的 stages.*.fx；座標是背景圖的像素。
import { Ease, Spring } from './feel.js';
import { W, D } from './engine.js';

const TAU = Math.PI * 2;
const calm = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } })();

// 這件事把屋子震得多大力（0＝不震）。e＝引擎事件、level＝打擊力道分級
export function shakeOf(F, e, level) {
  if (e.type === 'hit') return F.shake[level] || 0;
  if (e.type === 'land') return e.hard ? F.shake.land : 0;
  return F.shake[e.type] || 0;
}

// 畫不動時降級：每 1.2 秒算一次平均格間時間，連兩次太慢就降一級；降了沒變快（例如手機省電模式鎖 30 格）就退回來，不再試
export class Pace {
  constructor(max = 3) { this.max = max; this.tier = 0; this.locked = false; this.reset(); this.was = 0; this.bad = 0; }
  reset() { this.n = 0; this.sum = 0; }
  step(now) {
    const gap = now - (this.last === undefined ? now : this.last); this.last = now;
    if (gap <= 0 || this.locked) return this.tier; if (gap > 300) { this.reset(); return this.tier; }   // 切走分頁不算
    this.n++; this.sum += gap; if (this.sum < 1200) return this.tier;
    const g = this.sum / this.n; this.reset();
    if (this.was) { if (g > this.was * 0.92) { this.tier--; this.locked = true; return this.tier; } this.was = 0; }
    this.bad = g > 24 ? this.bad + 1 : 0;
    if (this.bad >= 2) { if (this.tier >= this.max) this.locked = true; else { this.tier++; this.was = g; this.bad = 1; } }
    return this.tier;
  }
}

export class StageFx {
  constructor(st) {
    this.st = st; this.F = st.fx; this.t = 0; this.walk = new Map(); this.glow = [];
    this.props = this.F.props.map((p) => ({ p, a: new Spring(0, p.k, p.c), y: new Spring(0, 420, 15) }));   // a＝擺動角度、y＝跳起來
    this.motes = Array.from({ length: this.F.motes }, (_, i) => ({ u: Math.random(), v: Math.random(), r: 1 + Math.random() * 2.2, s: 0.4 + Math.random(), ph: i * 1.7, dx: 0, dy: 0, vx: 0, vy: 0 }));
    this.sand = null; this.fadeT = 0; this.baked = null;
  }
  // 回合重新開始：沙耙平
  rake() { const c = this.sandCtx(); if (c) c.clearRect(0, 0, W, D); this.mark = null; this.walk.clear(); this.glow = []; }
  sandCtx() {
    if (!this.sand && typeof document !== 'undefined') { this.sand = document.createElement('canvas'); this.sand.width = W; this.sand.height = D; this.sc = this.sand.getContext('2d'); corners(this.sc, this.st); this.sc.clip(); }
    return this.sc;
  }
  // 屋子震一下：power 0～1，dir＝往哪邊推（0＝上下震）
  jolt(power, dir = 0) {
    if (!power) return; const k = calm ? 0.35 : 1;
    this.props.forEach((q, i) => { q.a.kick((dir || (i % 2 ? 1 : -1)) * q.p.swing * power * k); q.y.kick(-q.p.hop * power * k); });
    for (const m of this.motes) { m.vx += (dir * 90 + (Math.random() - 0.5) * 120) * power; m.vy += (Math.random() - 0.7) * 120 * power; }
  }
  onEvent(G, e, level) {
    this.jolt(shakeOf(this.F, e, level), e.type === 'hit' ? e.dir : 0);
    if (e.type === 'hit' && this.F.glow[level]) { const f = G.fighters[e.side]; this.glow.push({ x: f.x, y: f.y, t: 0, k: this.F.glow[level] }); }
    if (e.type === 'round') this.rake();
    const f = G.fighters[e.side];
    if (e.type === 'land' && f && f.x > 0 && f.x < W) this.dent(f.x, f.y, f.r * (e.hard ? 1.1 : 0.7), e.hard ? 0.9 : 0.55);
    if (e.type === 'drop') this.dent(e.x, e.y, 90, 1);
    if (e.type === 'wave') this.dent(e.x, e.y, 62, 0.9);
  }
  // 記住沙上哪一塊有痕跡
  touched(x, y, r) { const m = this.mark || [W, D, 0, 0]; this.mark = [Math.max(0, Math.min(m[0], Math.floor(x - r))), Math.max(0, Math.min(m[1], Math.floor(y - r))), Math.min(W, Math.max(m[2], Math.ceil(x + r))), Math.min(D, Math.max(m[3], Math.ceil(y + r)))]; }
  // 沙上壓一個凹痕：下緣陰影、上緣受光（光從左上的窗戶來）
  dent(x, y, r, a = 1, flat = 0.55) {
    const c = this.sandCtx(); if (!c) return; this.touched(x, y, r * 1.2 + 6); const el = (dx, dy, k, col, al) => { c.globalAlpha = al * a; c.fillStyle = col; c.beginPath(); c.ellipse(x + dx, y + dy, r * k, r * k * flat, 0, 0, TAU); c.fill(); };
    el(r * 0.05 + 1.5, 3, 1.04, '#fffaf0', 0.38); el(0, 0, 1, '#cfac7a', 0.62); el(r * 0.08 + 1, 2, 0.8, '#e0c596', 0.8); c.globalAlpha = 1;
  }
  step(G, dt, frozen) {
    this.t += dt;
    for (const q of this.props) { q.a.step(dt); q.y.step(dt); if (q.y.value > 0) { q.y.value = 0; if (q.y.velocity > 0) q.y.velocity *= -0.35; } }
    for (const g of this.glow) g.t += dt; this.glow = this.glow.filter((g) => g.t < 0.34);
    for (const m of this.motes) { m.vx *= Math.pow(0.2, dt); m.vy *= Math.pow(0.2, dt); m.dx += m.vx * dt; m.dy += m.vy * dt; m.dx *= Math.pow(0.6, dt); m.dy *= Math.pow(0.6, dt); m.v += dt * 0.018 * m.s; if (m.v > 1) { m.v = 0; m.u = Math.random(); } }
    if (frozen || !dt) return;
    const c = this.sandCtx(); if (!c) return;
    // 沙慢慢恢復平整，不會越打越髒
    this.fadeT += dt; if (this.fadeT > 0.5) { this.fadeT = 0; c.globalCompositeOperation = 'destination-out'; c.globalAlpha = this.F.sandFade; c.fillRect(0, 0, W, D); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; }
    for (const f of G.fighters) {
      const q = this.walk.get(f.side) || { x: f.x, y: f.y, d: 0, foot: 1 }; this.walk.set(f.side, q);
      const dx = f.x - q.x, dy = f.y - q.y, l = Math.hypot(dx, dy); q.x = f.x; q.y = f.y;
      if (f.z > 2 || f.falling || f.x < 8 || f.x > W - 8 || l > 120) continue;
      if (Math.abs(f.kx) > 160) {   // 被打得在沙上滑：兩道溝
        this.touched(f.x - dx / 2, f.y - dy / 2, l / 2 + f.r * 0.28 + 12); c.lineCap = 'round'; for (const s of [-1, 1]) { const oy = s * f.r * 0.28; for (const [w, o, col, al] of [[10, 2.5, '#fffaf0', 0.3], [9, 0, '#cfac7a', 0.6]]) { c.globalAlpha = al; c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(f.x - dx, f.y - dy + oy + o); c.lineTo(f.x, f.y + oy + o); c.stroke(); } } c.globalAlpha = 1;
      } else { q.d += l; if (q.d > 34) { q.d = 0; q.foot = -q.foot; this.dent(f.x + q.foot * 9, f.y + q.foot * 5, 9 + f.r * 0.08, 0.95, 0.6); } }
    }
  }

  // ---------- 畫 ----------
  // 背景圖上的東西（b＝背景圖左上角與縮放）：牆上的擺設
  drawBack(c, art, b) {
    c.save(); c.translate(b.x, b.y); c.scale(b.s, b.s);
    const F = this.F;
    this.props.forEach((q, i) => {
      const p = q.p, im = art[p.img]; if (!im) return;
      const idle = calm ? 0 : Math.sin(this.t * p.idleHz + i * 2) * p.idle + Math.sin(this.t * p.idleHz * 2.3 + i) * p.idle * 0.4, a = q.a.value + idle;
      if (p.bend) {   // 葉子：根部不動，越上面彎越多
        const N = 12, h = im.height / N; for (let j = 0; j < N; j++) { const u = 1 - (j + 0.5) / N, off = Math.tan(Math.max(-0.5, Math.min(0.5, a * Math.PI / 180))) * im.height * u * u; c.drawImage(im, 0, j * h, im.width, h, p.x + off, p.y + j * h, im.width, h + 0.7); }
      } else {
        const sh = Math.sin(a * Math.PI / 180) * 3, S = this.shadowOf(p.img, im), t = a * Math.PI / 180;   // 影子留在牆上，東西晃開時影子跟著錯開
        c.save(); c.translate(p.x + p.px + 4 + sh, p.y + p.py + 5 + q.y.value * 0.5); c.rotate(t); c.drawImage(S, -p.px - 6, -p.py - 6); c.restore();
        c.save(); c.translate(p.x + p.px, p.y + p.py + q.y.value); c.rotate(t);
        c.drawImage(im, -p.px, -p.py); c.restore();
      }
    });
    c.restore();
  }
  // 窗光：兩層慢慢呼吸的光柱，一路照到沙上的光斑
  drawBeam(c, b, still) {
    const B = this.bake().beam, L = this.F.beam;
    c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = still || 0.86 + (calm ? 0 : Math.sin(this.t * 0.7) * 0.09 + Math.sin(this.t * 1.13) * 0.05);
    c.drawImage(B, b.x + (L.bot[0] - L.botW / 2 - 60) * b.s, b.y + L.top[1] * b.s, B.width * 2 * b.s, B.height * 2 * b.s); c.restore();
  }
  // 不會變的東西（沙面明暗、窗格光斑、光柱、擺設的影子）只畫一次存起來，手機才跑得順
  bake() {
    if (this.baked) return this.baked;
    const mk = (w, h) => { const k = document.createElement('canvas'); k.width = w; k.height = h; return [k, k.getContext('2d')]; };
    const K = this.st.colors, L = this.F.beam, S = this.F.pool, [sand, c] = mk(W, D);
    corners(c, this.st); c.clip(); c.fillStyle = K.sand; c.fillRect(0, 0, W, D);
    c.fillStyle = K.sandDot; for (let i = 0; i < 90; i++) { c.beginPath(); c.ellipse((i * 197) % W, (i * 83) % D, 10, 3.9, 0, 0, TAU); c.fill(); }
    let g = c.createLinearGradient(0, 0, W, 0); g.addColorStop(0.3, 'rgba(150,84,52,0)'); g.addColorStop(1, 'rgba(150,84,52,.2)'); c.fillStyle = g; c.fillRect(0, 0, W, D);
    g = c.createLinearGradient(0, 0, 0, 34); g.addColorStop(0, 'rgba(110,60,38,.34)'); g.addColorStop(1, 'rgba(110,60,38,0)'); c.fillStyle = g; c.fillRect(0, 0, W, 34);
    // 光斑：圓窗的光落在沙上，窗格是十字影子
    c.save(); c.translate(S.x, S.y); c.transform(1, 0, S.skew, 1, 0, 0);
    g = c.createRadialGradient(0, 0, S.r * 0.2, 0, 0, S.r); for (const [o, a] of [[0, 1], [0.74, 0.86], [0.88, 0.5], [1, 0]]) g.addColorStop(o, `rgba(255,247,216,${a * S.light})`);
    c.fillStyle = g; const n = S.bar / 2, R = S.r * 1.1;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) c.fillRect(sx < 0 ? -R : n, sy < 0 ? -R : n, R - n, R - n);
    c.restore();
    // 光柱（半解析度就夠）
    const [beam, d] = mk(Math.ceil((L.botW + 160) / 2), Math.ceil((L.bot[1] - L.top[1]) / 2)); d.scale(0.5, 0.5); d.translate(-(L.bot[0] - L.botW / 2 - 60), -L.top[1]); d.globalCompositeOperation = 'lighter';
    for (const [grow, al] of [[0, 0.15], [-0.16, 0.115]]) {
      const v = d.createLinearGradient(0, L.top[1], 0, L.bot[1]); v.addColorStop(0, `rgba(255,214,140,${al})`); v.addColorStop(1, 'rgba(255,214,140,0)');
      const t = L.topW * (0.5 + grow), m = L.botW * (0.5 + grow); d.fillStyle = v; d.beginPath(); d.moveTo(L.top[0] - t, L.top[1]); d.lineTo(L.top[0] + t, L.top[1]); d.lineTo(L.bot[0] + m, L.bot[1]); d.lineTo(L.bot[0] - m, L.bot[1]); d.closePath(); d.fill();
    }
    return (this.baked = { sand, beam, sh: {}, mk });
  }
  shadowOf(name, im) {
    const B = this.bake(); if (B.sh[name]) return B.sh[name];
    const [k, c] = B.mk(im.width + 12, im.height + 12); c.shadowColor = 'rgba(95,48,30,.42)'; c.shadowBlur = 4; c.shadowOffsetX = 2000; c.drawImage(im, 6 - 2000, 6); return (B.sh[name] = k);
  }
  // 沙面上會變的：腳印、重擊的火光
  drawMarks(c, proj) {
    const a = proj(0, 0, 0), b = proj(W, D, 0);
    const m = this.mark; if (this.sand && m) { const kx = (b.x - a.x) / W, ky = (b.y - a.y) / D; c.drawImage(this.sand, m[0], m[1], m[2] - m[0], m[3] - m[1], a.x + m[0] * kx, a.y + m[1] * ky, (m[2] - m[0]) * kx, (m[3] - m[1]) * ky); }   // 只貼有痕跡的那一塊
    for (const w of this.glow) {
      const r = proj(w.x, w.y, 0), k = 1 - Ease.inCubic(w.t / 0.34), R = 260 * r.s; c.save(); c.translate(r.x, r.y); c.scale(1, 0.78);
      const h = c.createRadialGradient(0, 0, 10, 0, 0, R); h.addColorStop(0, `rgba(255,150,70,${w.k * k})`); h.addColorStop(1, 'rgba(255,150,70,0)'); c.fillStyle = h; c.beginPath(); c.arc(0, 0, R, 0, TAU); c.fill(); c.restore();
    }
  }
  // 灰塵飄在光柱裡，畫在角色前面才有空氣感
  drawMotes(c, b) {
    const L = this.F.beam; c.save(); c.fillStyle = '#fff6d8';
    for (const m of this.motes) {
      const w = L.topW + (L.botW - L.topW) * m.v, x = L.top[0] + (L.bot[0] - L.top[0]) * m.v + (m.u - 0.5) * w * 0.9 + Math.sin(this.t * 0.5 * m.s + m.ph) * 9 + m.dx, y = L.top[1] + (L.bot[1] - L.top[1]) * m.v + Math.sin(this.t * 0.8 * m.s + m.ph) * 5 + m.dy;
      c.globalAlpha = Math.max(0, Math.sin(m.v * Math.PI)) * (0.45 + 0.4 * Math.sin(this.t * 1.4 * m.s + m.ph)); c.beginPath(); c.arc(b.x + x * b.s, b.y + y * b.s, m.r * b.s, 0, TAU); c.fill();
    }
    c.restore();
  }
  // 站在光斑裡有多亮（0～1）
  lit(f) { const S = this.F.pool, d = Math.hypot((f.x - S.x - S.skew * (f.y - S.y)) / S.r, (f.y - S.y) / S.r); return 1 - Ease.inOutCubic((d - 0.7) / 0.6); }
  // 影子往窗戶的反方向拉長；離光越遠越淡越長
  shadow(f) { const S = this.F.window, dx = (f.x - S.x) / W; return { dx: dx * 74, dy: 13, a: 0.2 + 0.12 * this.lit(f) }; }
}
// 沙面的圓角（場地座標，直向在畫面上會壓扁，所以用橢圓角）
function corners(c, st) { const r = st.cornerRadius, y = r / 0.78; c.beginPath(); c.ellipse(r, y, r, y, 0, Math.PI, Math.PI * 1.5); c.ellipse(W - r, y, r, y, 0, -Math.PI / 2, 0); c.ellipse(W - r, D - y, r, y, 0, 0, Math.PI / 2); c.ellipse(r, D - y, r, y, 0, Math.PI / 2, Math.PI); c.closePath(); }
