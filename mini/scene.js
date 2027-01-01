// 小檢定共用的場景工具：手繪背景、讓位給說明卡的鏡頭、跑不動時自動降畫質。
// 收衣服、穿雨衣都用這一份；新作品要手繪背景也接這裡。改了這個檔要跑 node mini/tests/stamp_versions.cjs。

const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion:reduce)').matches;
const clamp01 = (t) => Math.min(1, Math.max(0, t));

// 手繪背景。圖還沒載完 draw 會回傳 false，呼叫的人先畫純色底，遊戲照常可以玩（不可以等圖）。
//   tall、wide：直拿和橫拿各一張 { src, key }，key＝圖上那條基準線（牆頂、路緣）在圖高的幾成
//   y：基準線要對齊世界座標的哪個高度；reach：圖至少要蓋到世界座標的哪個高度（不寫就蓋到畫面最下面）
//   veil：疊在整張背景上的半透明顏色（背景太搶眼時用）
//   floor：圖的下緣淡到這個顏色，再往下也填它；storm：天色全暗時整張圖乘上這個顏色（不寫就沒有暗的版本）
// 會先照螢幕大小畫好存起來，每一格只貼一次，沒有顯示卡加速的電腦才跑得動。
export class Backdrop {
  constructor(o) { this.o = o; this.im = {}; this.key = ''; this.lit = null; this.dim = null; this.born = 0; }
  pick(cv) {
    const k = cv.width > cv.height * 0.9 ? 'wide' : 'tall';
    if (!this.im[k]) { const im = new Image(); im.decoding = 'async'; im.src = this.o[k].src; this.im[k] = im; }
    const ok = (im) => im && im.complete && im.naturalWidth;
    if (ok(this.im[k])) return k;
    const other = k === 'wide' ? 'tall' : 'wide';   // 手機剛轉向、新的那張還沒到：先用手上有的那張頂著
    return ok(this.im[other]) ? other : '';
  }
  bake(k, cv, view) {
    const { o } = this, im = this.im[k], iw = im.naturalWidth, ih = im.naturalHeight, f = o[k].key;
    const S = view.s * view.dpr, top = view.oy * view.dpr, line = top + o.y * S;
    const low = o.reach ? Math.min(cv.height, top + o.reach * S) : cv.height;
    const z = Math.max(cv.width / iw, line / (f * ih), (low - line) / ((1 - f) * ih));
    const make = () => { const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; return c; };
    const x0 = (cv.width - iw * z) / 2, y0 = line - f * ih * z, y1 = y0 + ih * z;
    this.lit = make();
    const c = this.lit.getContext('2d', { alpha: false }); c.imageSmoothingQuality = 'high';
    c.fillStyle = o.floor; c.fillRect(0, 0, cv.width, cv.height);
    c.drawImage(im, x0, y0, iw * z, ih * z);
    if (y1 < cv.height + 1) {
      const g = c.createLinearGradient(0, y1 - (y1 - line) * 0.4, 0, y1 - 1);
      g.addColorStop(0, `${o.floor}00`); g.addColorStop(1, o.floor);
      c.fillStyle = g; c.fillRect(0, y1 - (y1 - line) * 0.4, cv.width, (y1 - line) * 0.4 + 2);
    }
    // 背景壓暗一點（veil），前面的角色才跳得出來
    if (o.veil) { c.fillStyle = o.veil; c.fillRect(0, 0, cv.width, cv.height); }
    this.dim = null;
    if (o.storm) {
      this.dim = make();
      const d = this.dim.getContext('2d', { alpha: false });
      d.drawImage(this.lit, 0, 0); d.globalCompositeOperation = 'multiply'; d.fillStyle = o.storm; d.fillRect(0, 0, cv.width, cv.height);
    }
  }
  // dark：0 亮、1 全暗。dy：整張往下移多少 CSS 像素（說明卡在下面時往上讓，是負的）
  draw(ctx, cv, view, dark = 0, dy = 0) {
    const k = this.pick(cv); if (!k) return false;
    const key = [k, cv.width, cv.height, view.s, view.oy, view.dpr].join();
    if (key !== this.key) { this.key = key; this.bake(k, cv, view); }
    if (!this.born) this.born = performance.now();
    const a = still ? 1 : clamp01((performance.now() - this.born) / 350), y = Math.round(dy * view.dpr);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (a >= 1 && y < 0) { ctx.fillStyle = this.o.floor; ctx.fillRect(0, cv.height + y, cv.width, -y); }
    ctx.globalAlpha = a;
    if (this.dim && dark >= 1) ctx.drawImage(this.dim, 0, y);
    else {
      ctx.drawImage(this.lit, 0, y);
      if (this.dim && dark > 0) { ctx.globalAlpha = a * dark; ctx.drawImage(this.dim, 0, y); }
    }
    ctx.restore();
    return a >= 1;
  }
}

// 鏡頭讓位：說明卡開著的時候，遊戲畫面往上（直拿）或往左（橫拿）挪，主角和主要的東西才不會被卡片蓋住。
//   bottom：要露出來的東西最低到世界座標的哪裡；maxUp：最多往上挪多少世界座標（再多上面的東西會出畫面）
export class Aside {
  constructor({ bottom, maxUp }) { this.bottom = bottom; this.maxUp = maxUp; this.x = 0; this.y = 0; this.fresh = true; }
  step(dt, view, panel) {
    let tx = 0, ty = 0;
    if (panel && !panel.hidden) {
      const w = innerWidth, h = innerHeight;
      if (w > h) tx = -Math.min(view.ox, (w - panel.offsetLeft) / 2);
      else ty = -Math.min(this.maxUp * view.s, Math.max(0, view.oy + this.bottom * view.s - panel.offsetTop));
    }
    const k = this.fresh || still ? 1 : 1 - Math.exp(-dt * 14); this.fresh = false;
    this.x += (tx - this.x) * k; this.y += (ty - this.y) * k;
    if (Math.abs(tx - this.x) < 0.4) this.x = tx;
    if (Math.abs(ty - this.y) < 0.4) this.y = ty;
  }
}

// 自動降畫質：連續兩段都慢（手機平均超過 24 毫秒一格、一般電腦螢幕超過 36 毫秒）就降一級解析度；降了也沒變快就退回去、不再動。
// 跟 fight/js/stagefx.js 的 Pace 同一套做法。
export class Pace {
  constructor(max = 2) { this.max = max; this.limit = (window.devicePixelRatio || 1) > 1.25 ? 24 : 36; /* 低解析度螢幕降了容易糊，真的很慢才降 */ this.tier = 0; this.locked = false; this.reset(); this.was = 0; this.bad = 0; }
  reset() { this.n = 0; this.sum = 0; }
  step(now) {
    const gap = now - (this.last === undefined ? now : this.last); this.last = now;
    if (gap <= 0 || this.locked) return this.tier;
    if (gap > 300) { this.reset(); return this.tier; }   // 切走分頁不算
    this.n++; this.sum += gap; if (this.sum < 1200) return this.tier;
    const g = this.sum / this.n; this.reset();
    if (this.was) { if (g > this.was * 0.92) { this.tier--; this.locked = true; return this.tier; } this.was = 0; }
    this.bad = g > this.limit ? this.bad + 1 : 0;
    if (this.bad >= 2) { if (this.tier >= this.max) this.locked = true; else { this.tier++; this.was = g; this.bad = 1; } }
    return this.tier;
  }
}
// 中文說明只在標點後面換行，不會把一個詞切成兩半
export function phrases(el, text) {
  el.textContent = '';
  for (const t of text.match(/[^，。：！]+[，。：！]*/g) || [text]) { const b = document.createElement('span'); b.style.display = 'inline-block'; b.textContent = t; el.appendChild(b); }
}
// 沙沙站在暗的場景裡：同一張圖罩一層環境光的顏色（先畫好存起來），k＝罩多重。原圖不動
const tinted = new Map();
export function drawLit(ctx, im, x, y, w, h, color, k) {
  ctx.drawImage(im, x, y, w, h);
  if (k <= 0.02) return;
  let c = tinted.get(im.src + color);
  if (!c) {
    c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
    const g = c.getContext('2d'); g.drawImage(im, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height);
    tinted.set(im.src + color, c);
  }
  ctx.save(); ctx.globalAlpha *= k; ctx.drawImage(c, x, y, w, h); ctx.restore();
}
// 每一級的解析度：第 0 級照螢幕（最高 2.5 倍）；高解析度螢幕降到 1.5、1 倍，本來就 1 倍的電腦降到八成、六成五
export function dprCap(tier) {
  const d = Math.min(window.devicePixelRatio || 1, 2.5);
  return tier <= 0 ? d : tier === 1 ? (d > 1.5 ? 1.5 : d * 0.8) : d > 1 ? 1 : d * 0.65;
}
