// 看真正的格間時間決定要不要降畫質（跟 fight-web/js/stagefx.js 的 Pace 同一份，改了要兩邊一起改）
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
