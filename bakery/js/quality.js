// 跟不上時自動降載（跟《颱風假》同一份）：先降影子與解析度，場景、玩法都不動。
// 只看真實的一格時間。降了一級卻沒有變快（例如手機省電模式本來就鎖 30 格），就退回去並停手，不白白把畫面弄差。
export const LEVELS = [
  { ratio: 2, shadow: 2048, every: 1 },
  { ratio: 1.25, shadow: 1024, every: 1 },
  { ratio: 1, shadow: 1024, every: 2 },
  { ratio: 0.8, shadow: 512, every: 3 },
];
const N = 60, SLOW = 24, GAIN = 0.92;   // 一批 60 格；中位數超過 24 毫秒（約 42 格以下）算慢；至少快 8% 才算有用
export class Quality {
  constructor() { this.level = 0; this.buf = []; this.slow = 0; this.before = 0; this.locked = false; }
  // 餵一格的時間（毫秒）；要換級的時候回傳新的級數，不然回傳 -1
  feed(ms) {
    if (this.locked) return -1;
    if (ms > 250) { this.buf.length = 0; this.slow = 0; return -1; }   // 分頁被蓋住、切出去：不算
    if (this.buf.push(ms) < N) return -1;
    const mid = this.buf.sort((a, b) => a - b)[N >> 1]; this.buf = [];
    if (this.skip) { this.skip = false; return -1; }                    // 剛換級那一批不準
    if (this.before) {
      const was = this.before; this.before = 0;
      if (mid > was * GAIN) { this.locked = true; return --this.level; }
    }
    if (mid <= SLOW) { this.slow = 0; return -1; }
    if (++this.slow < 2 || this.level >= LEVELS.length - 1) return -1;
    this.slow = 0; this.before = mid; this.skip = true; return ++this.level;
  }
}
