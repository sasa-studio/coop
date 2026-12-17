// 手感工具（照 Assets/_Sasa/Scripts/Runtime/Feel 的 C# 版本，數值一致；與麵包坊同一份）
const C1 = 1.70158, C3 = C1 + 1;
const clamp01 = (t) => Math.min(1, Math.max(0, t));

export const Ease = {
  outCubic: (t) => { t = clamp01(t); const u = 1 - t; return 1 - u * u * u; },
  inCubic: (t) => { t = clamp01(t); return t * t * t; },
  inOutCubic: (t) => { t = clamp01(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
  outBack: (t) => { t = clamp01(t); const u = t - 1; return 1 + C3 * u * u * u + C1 * u * u; },
  inBack: (t) => { t = clamp01(t); return C3 * t * t * t - C1 * t * t; },
  outElastic: (t) => {
    t = clamp01(t);
    if (t === 0 || t === 1) return t;
    return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (2 * Math.PI / 3)) + 1;
  },
};

// 阻尼彈簧：固定子步 1/240 秒，畫面掉幀也不會爆掉
export class Spring {
  constructor(start = 0, stiffness = 380, damping = 16) {
    this.value = start; this.target = start; this.velocity = 0;
    this.stiffness = stiffness; this.damping = damping;
  }
  kick(impulse) { this.velocity += impulse; }
  step(dt) {
    while (dt > 0) {
      const h = Math.min(dt, 1 / 240);
      const f = this.stiffness * (this.target - this.value) - this.damping * this.velocity;
      this.velocity += f * h;
      this.value += this.velocity * h;
      dt -= h;
    }
    return this.value;
  }
  settled(eps = 0.001) { return Math.abs(this.target - this.value) < eps && Math.abs(this.velocity) < eps; }
}

// 按鈕 Q 彈：按下壓扁縮小，放開彈回並衝過頭（照 PressBounce.cs）
export function pressBounce(el) {
  const s = new Spring(1, 520, 15);
  let raf = 0, last = 0;
  const loop = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
    s.step(dt);
    const v = s.value, sy = 1 + (v - 1) * 1.25, sx = 1 / Math.sqrt(Math.max(0.3, sy));
    el.style.transform = `scale(${(sx * v).toFixed(4)}, ${(sy).toFixed(4)})`;
    if (!s.settled(0.0005)) raf = requestAnimationFrame(loop);
    else { el.style.transform = ''; raf = 0; }
  };
  const run = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); } };
  el.addEventListener('pointerdown', () => { s.target = 0.88; run(); });
  const up = () => { if (s.target !== 1) { s.target = 1; s.kick(6); run(); } };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointerleave', up);
  el.addEventListener('pointercancel', up);
  return { pop() { s.value = 0.6; s.target = 1; s.kick(4); run(); } };
}

// 一次性補間：tween(秒, 緩動, 每幀回呼) → Promise
export function tween(duration, ease, apply) {
  return new Promise((resolve) => {
    const t0 = performance.now();
    const loop = (now) => {
      const k = Math.min(1, (now - t0) / 1000 / duration);
      apply(ease(k), k);
      if (k < 1) requestAnimationFrame(loop); else resolve();
    };
    requestAnimationFrame(loop);
  });
}

export const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));
