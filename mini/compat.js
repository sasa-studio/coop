// 舊手機相容（小檢定與拔河共用，import 一次就好）。
// iOS 15 以下的畫布沒有 roundRect；沒補的話每一格都丟錯，整個畫面會停住。
const P = typeof CanvasRenderingContext2D !== 'undefined' ? CanvasRenderingContext2D.prototype : null;
if (P && !P.roundRect) {
  P.roundRect = function (x, y, w, h, r) {
    let rad = Array.isArray(r) ? r[0] : r;
    rad = Math.max(0, Math.min(Number(rad) || 0, Math.abs(w) / 2, Math.abs(h) / 2));
    this.moveTo(x + rad, y);
    this.arcTo(x + w, y, x + w, y + h, rad);
    this.arcTo(x + w, y + h, x, y + h, rad);
    this.arcTo(x, y + h, x, y, rad);
    this.arcTo(x, y, x + w, y, rad);
    this.closePath();
    return this;
  };
}
