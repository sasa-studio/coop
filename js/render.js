// 畫面：貼紙風（粗深咖啡外框、平塗、圓角），角色是已驗收的紙偶零件。
// 任何動作都用彈簧或緩動（Sasa.Feel 規範），不用線性；規則狀態只讀不改。
import { Ease, Spring } from './feel.js';
import { ShopView } from './shop_render.js';

export const VW = 1280, VH = 720;
const INK = '#3a2a1e', PAPER = '#fffaf0', CREAM = '#fff6e4', YELLOW = '#ffd66b', PINK = '#f7a8b8', MINT = '#9ad8b4', BLUE = '#8ec5e8', WOOD = '#d9a066', WOOD_D = '#b97a3e';
const INK_BG = '#9b7f66';   // 背景用的淡墨：前景粗深、背景細淡，拉開前後層次
const SAND = '#efcf98', SAND_TOP = '#fbe5b6', SAND_D = '#ddb779';
const CH_COLOR = { a: YELLOW, b: MINT, c: PINK, d: BLUE };
const CH_SHAPE = { a: 'circle', b: 'tri', c: 'square', d: 'diamond' };
const TERRAIN_PX = 72;   // 地形預先畫好的解析度（每格像素）

// 固定種子的亂數：背景每次長一樣
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

export class Renderer {
  constructor(canvas, art, visuals) {
    this.cv = canvas; this.cx = canvas.getContext('2d'); this.art = art;
    this.rigs = visuals.rigs; this.heights = visuals.height;
    this.cam = { x: new Spring(0, 60, 14), y: new Spring(0, 60, 14), s: new Spring(58, 40, 13) };
    this.time = 0; this.shake = 0; this.parts = []; this.texts = []; this.flyers = [];
    this.hud = { gold: new Spring(1, 500, 16), bottles: [0, 0, 0].map(() => new Spring(0, 260, 13)), banner: 0 };
    this.reduceShake = false;
    this.resize();
  }

  resize() {
    const r = Math.min(innerWidth / VW, innerHeight / VH), dpr = Math.min(2, devicePixelRatio || 1);
    this.cv.style.width = VW * r + 'px'; this.cv.style.height = VH * r + 'px';
    this.cv.width = Math.round(VW * r * dpr); this.cv.height = Math.round(VH * r * dpr); this.px = r * dpr;
    // 畫面縮得很小（手機）時，字要放大才看得清楚：顯示寬 900px 以下等比放大，最多 1.9 倍
    this.ts = Math.max(1, Math.min(1.9, 900 / (VW * r)));
  }

  // ---------- 換關：預先畫好地形與背景 ----------
  setLevel(sim, level) {
    this.sim = sim; this.level = level;
    this.fx = [0, 1].map(() => ({
      sq: new Spring(1, 420, 13), tilt: new Spring(0, 260, 14), wall: new Spring(0, 300, 18), flip: new Spring(1, 320, 20), walk: 0, poseT: 0, pose: '', spin: 0,
      bones: null, blink: 0, bubbleWob: new Spring(1, 200, 6), tag: new Spring(0, 260, 16), visible: 1, laughT: 0,
    }));
    this.fallCount = [0, 0];
    this.gateOpen = sim.gates.map(() => new Spring(0, 160, 15));
    this.bridgeK = sim.bridges.map(() => 0);
    this.liftK = sim.lifts.map(() => new Spring(1, 420, 14));
    this.plateK = sim.plates.map(() => new Spring(0, 600, 22));
    this.switchK = sim.switches.map(() => new Spring(0, 200, 10));
    this.wheelA = sim.wheels.map(() => 0); this.wheelV = sim.wheels.map(() => 0);
    this.flagK = sim.flags.map(() => new Spring(0, 140, 9));
    this.doorK = [new Spring(0, 300, 16), new Spring(0, 300, 16)];
    this.bottleT = sim.bottles.map(() => 0);
    this.parts = []; this.texts = []; this.flyers = [];
    this.hud.bottles.forEach((s) => { s.value = 0; s.target = 0; s.velocity = 0; });
    this.hud.banner = 0;
    this.shopV = sim.shop ? new ShopView(this, sim) : null;
    this.waterSpans = null; this.ripples = []; this.windSpans = null;
    this.bakeTerrain();
    this.bakeBackground(level.id);
    const [a, b] = sim.players;
    this.cam.x.value = this.cam.x.target = (a.x + b.x) / 2; this.cam.y.value = this.cam.y.target = Math.min(a.y, b.y) - 3;
    this.cam.s.value = this.cam.s.target = 72;
    if (sim.shop) { this.updateCamera(0); for (const k of ['x', 'y', 's']) this.cam[k].value = this.cam[k].target; }
  }

  solidAt(c, r) { const t = this.sim.tileAt(c, r); return t === '#' || t === 'x'; }

  bakeTerrain() {
    const sim = this.sim, P = TERRAIN_PX, snowy = /^4-/.test(String(sim.lv.id)), grassy = /^5-/.test(String(sim.lv.id)), brick = /^6-/.test(String(sim.lv.id)), W = sim.cols * P, H = (sim.rows + 2) * P, pad = P;
    const mask = document.createElement('canvas'); mask.width = W + pad * 2; mask.height = H + pad;
    const m = mask.getContext('2d');
    m.fillStyle = '#000';
    const rad = P * 0.22;
    for (let r = 0; r < sim.rows + 2; r++) for (let c = 0; c < sim.cols; c++) {
      const rr = Math.min(r, sim.rows - 1);
      if (!this.solidAt(c, rr) || sim.tileAt(c, rr) === 'x') continue;
      // 凸角才圓：上下左右鄰格是空的
      const up = !this.solidAt(c, rr - 1) || sim.tileAt(c, rr - 1) === 'x', dn = r >= sim.rows - 1 ? false : !this.solidAt(c, rr + 1) || sim.tileAt(c, rr + 1) === 'x';
      const lf = c > 0 && (!this.solidAt(c - 1, rr) || sim.tileAt(c - 1, rr) === 'x'), rt = c < sim.cols - 1 && (!this.solidAt(c + 1, rr) || sim.tileAt(c + 1, rr) === 'x');
      const x = pad + c * P, y = r * P;
      m.beginPath();
      m.roundRect(x - 0.5, y - 0.5, P + 1, P + 1, [up && lf ? rad : 0, up && rt ? rad : 0, dn && rt ? rad : 0, dn && lf ? rad : 0]);
      m.fill();
    }
    const tint = (src, color) => { const t = document.createElement('canvas'); t.width = src.width; t.height = src.height; const g = t.getContext('2d'); g.drawImage(src, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, t.width, t.height); return t; };
    const out = document.createElement('canvas'); out.width = mask.width; out.height = mask.height;
    const o = out.getContext('2d');
    // 外框：把形狀往 16 個方向偏移畫深色，再蓋上沙色 → 粗細一致、轉角圓
    const ink = tint(mask, INK), lw = P * 0.075;
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; o.drawImage(ink, Math.cos(a) * lw, Math.sin(a) * lw); }
    o.drawImage(tint(mask, brick ? '#e3a283' : SAND), 0, 0);
    // 細節（只畫在形狀裡面）
    const det = document.createElement('canvas'); det.width = out.width; det.height = out.height;
    const d = det.getContext('2d'), R = rng(7);
    for (let r = 0; r < sim.rows + 2; r++) for (let c = 0; c < sim.cols; c++) {
      const rr = Math.min(r, sim.rows - 1);
      if (!this.solidAt(c, rr) || sim.tileAt(c, rr) === 'x') continue;
      const x = pad + c * P, y = r * P, topOpen = r < sim.rows && (!this.solidAt(c, rr - 1) || sim.tileAt(c, rr - 1) === 'x');
      if (brick) {
        // 老街紅磚：每格兩層磚、上下錯開半塊，灰縫用淡米色
        d.strokeStyle = 'rgba(250,232,210,.75)'; d.lineWidth = P * 0.05; d.lineCap = 'butt';
        d.beginPath(); d.moveTo(x, y + P * 0.5); d.lineTo(x + P, y + P * 0.5); d.moveTo(x, y + P); d.lineTo(x + P, y + P);
        const off = (r % 2) * 0.5;
        d.moveTo(x + P * off, y); d.lineTo(x + P * off, y + P * 0.5); d.moveTo(x + P * (0.5 - off), y + P * 0.5); d.lineTo(x + P * (0.5 - off), y + P);
        d.stroke();
        d.fillStyle = 'rgba(160,70,50,.18)';
        for (let k = 0; k < 2; k++) { d.beginPath(); d.roundRect(x + R() * P * 0.6, y + k * P * 0.5 + P * 0.12, P * 0.3, P * 0.22, P * 0.05); d.fill(); }
      }
      // 地層：深一點的橫向小石子
      d.fillStyle = SAND_D;
      for (let k = 0; k < (brick ? 0 : 3); k++) { const px = x + R() * P, py = y + (topOpen ? 0.4 : 0.1) * P + R() * P * 0.55; d.beginPath(); d.ellipse(px, py, P * (0.06 + R() * 0.05), P * 0.035, 0, 0, 7); d.fill(); }
      if (topOpen) {
        // 表層亮沙＋波浪邊
        d.fillStyle = snowy ? '#fbfdff' : grassy ? '#b5dc8a' : brick ? '#ece2d2' : SAND_TOP; d.beginPath(); d.moveTo(x - 1, y);
        d.lineTo(x + P + 1, y); d.lineTo(x + P + 1, y + P * 0.2);
        // 雪原：積雪厚一點、邊緣圓圓垂下來
        const cap = snowy ? 0.32 : grassy ? 0.26 : brick ? 0.22 : 0.2;
        for (let k = 4; k >= 0; k--) d.lineTo(x + k / 4 * P, y + P * (cap + 0.06 * Math.sin(c * 2.1 + k * 1.7)));
        d.closePath(); d.fill();
        d.strokeStyle = snowy ? 'rgba(110,150,190,.35)' : grassy ? 'rgba(70,120,60,.35)' : 'rgba(58,42,30,.18)'; d.lineWidth = P * 0.03; d.lineCap = 'round';
        d.beginPath(); for (let k = 0; k <= 4; k++) { const px = x + k / 4 * P, py = y + P * (cap + 0.06 * Math.sin(c * 2.1 + k * 1.7)); k ? d.lineTo(px, py) : d.moveTo(px, py); } d.stroke();
        // 頂面亮邊：站得上去的邊緣一眼看得出來（Gemini #27 建議）
        // 12/7 Gemini 審稿：亮邊加粗（約 5px）、用暖白，落點更清楚
        d.strokeStyle = 'rgba(255,253,247,.92)'; d.lineWidth = P * 0.09;
        d.beginPath(); d.moveTo(x - 1, y + P * 0.075); d.lineTo(x + P + 1, y + P * 0.075); d.stroke();
      }
    }
    // 細節只留在沙色形狀裡面（用遮罩裁掉）
    const dm = det.getContext('2d'); dm.globalCompositeOperation = 'destination-in'; dm.drawImage(mask, 0, 0);
    o.drawImage(det, 0, 0);
    // 坑：往下漸暗，一看就知道會掉下去
    for (let c = 0; c < sim.cols; c++) {
      if (this.solidAt(c, sim.rows - 1)) continue;
      const x = pad + c * P, y0 = (sim.rows - 3) * P, g = o.createLinearGradient(0, y0, 0, (sim.rows + 2) * P);
      g.addColorStop(0, 'rgba(58,42,30,0)'); g.addColorStop(0.45, 'rgba(58,42,30,.45)'); g.addColorStop(1, 'rgba(58,42,30,.8)');
      o.save(); o.globalCompositeOperation = 'destination-over'; o.fillStyle = g; o.fillRect(x - 1, y0, P + 2, 5 * P); o.restore();
    }
    // 裂磚與單向木板另外畫（裂磚會碎）
    for (let r = 0; r < sim.rows; r++) for (let c = 0; c < sim.cols; c++) {
      const t = sim.tileAt(c, r), x = pad + c * P, y = r * P;
      if (t === 'x') this.drawCrackTile(o, x, y, P, c);
      else if (t === 's') this.drawSoftTile(o, x, y, P, c, r);
      else if (t === 'w') this.drawSnowTile(o, x, y, P, c, r);
      else if (t === 'i') this.drawIceTile(o, x, y, P, sim.tileAt(c - 1, r) !== 'i', sim.tileAt(c + 1, r) !== 'i');
      else if (t === '-') this.drawPlank(o, x, y, P, !this.isPlank(c - 1, r), !this.isPlank(c + 1, r));
    }
    this.terrain = out; this.terrainPad = pad;
  }
  isPlank(c, r) { return this.sim.tileAt(c, r) === '-'; }

  // 雪堆：圓鼓鼓的白雪團，帶一點淺藍陰影，一看就知道「軟的、撞得開」（只有棉棉衝刺撞得開）
  drawSnowTile(o, x, y, P, c, r) {
    const R = rng(c * 17 + r * 13), up = this.sim.tileAt(c, r - 1) !== 'w';
    o.save(); o.strokeStyle = INK; o.lineWidth = P * 0.06; o.lineJoin = 'round';
    o.fillStyle = '#ffffff';
    o.beginPath();
    const k = P * 0.06;
    o.moveTo(x + P * 0.06, y + P * (up ? 0.18 : 0.04));
    if (up) { o.quadraticCurveTo(x + P * 0.28, y - k, x + P * 0.5, y + P * 0.1); o.quadraticCurveTo(x + P * 0.72, y - k, x + P * 0.94, y + P * 0.18); }
    else o.lineTo(x + P * 0.94, y + P * 0.04);
    o.quadraticCurveTo(x + P + k, y + P * 0.5, x + P * 0.94, y + P * 0.96);
    o.lineTo(x + P * 0.06, y + P * 0.96);
    o.quadraticCurveTo(x - k, y + P * 0.5, x + P * 0.06, y + P * (up ? 0.18 : 0.04));
    o.closePath(); o.fill(); o.stroke();
    // 淺藍陰影與亮點
    o.fillStyle = 'rgba(150,190,230,.35)';
    o.beginPath(); o.ellipse(x + P * 0.55, y + P * 0.78, P * 0.36, P * 0.14, 0, 0, 7); o.fill();
    o.fillStyle = '#dbe9f6';
    for (let i = 0; i < 3; i++) { o.beginPath(); o.arc(x + P * (0.22 + R() * 0.56), y + P * (0.35 + R() * 0.35), P * (0.04 + R() * 0.03), 0, 7); o.fill(); }
    o.restore();
  }

  // 冰：淺藍亮面＋兩道斜斜的反光，地面一看就知道會滑
  drawIceTile(o, x, y, P, capL, capR) {
    o.save(); o.strokeStyle = INK; o.lineWidth = P * 0.06; o.lineJoin = 'round';
    const g = o.createLinearGradient(0, y, 0, y + P);
    g.addColorStop(0, '#d8f1ff'); g.addColorStop(1, '#9fd2f0');
    o.fillStyle = g;
    o.beginPath(); o.roundRect(x - (capL ? 0 : 1), y, P + (capL ? 0 : 1) + (capR ? 0 : 1), P, [capL ? P * 0.16 : 0, capR ? P * 0.16 : 0, 0, 0]); o.fill(); o.stroke();
    o.strokeStyle = 'rgba(255,255,255,.95)'; o.lineWidth = P * 0.07; o.lineCap = 'round';
    o.beginPath(); o.moveTo(x + P * 0.18, y + P * 0.55); o.lineTo(x + P * 0.42, y + P * 0.22); o.stroke();
    o.beginPath(); o.moveTo(x + P * 0.5, y + P * 0.55); o.lineTo(x + P * 0.62, y + P * 0.38); o.stroke();
    o.restore();
  }

  // 軟沙：鬆鬆的淺色沙包，表面有爪痕，一看就知道「挖得動」，跟硬的岩地不一樣
  drawSoftTile(o, x, y, P, c, r) {
    const R = rng(c * 31 + r * 7);
    o.save();
    o.fillStyle = '#f7e1ad'; o.strokeStyle = INK; o.lineWidth = P * 0.06; o.lineJoin = 'round';
    o.beginPath();
    // 鼓鼓的邊（不是直角方塊）
    const k = P * 0.05;
    o.moveTo(x + P * 0.08, y + P * 0.12);
    o.quadraticCurveTo(x + P * 0.5, y - k, x + P * 0.92, y + P * 0.12);
    o.quadraticCurveTo(x + P + k, y + P * 0.5, x + P * 0.92, y + P * 0.9);
    o.quadraticCurveTo(x + P * 0.5, y + P + k, x + P * 0.08, y + P * 0.9);
    o.quadraticCurveTo(x - k, y + P * 0.5, x + P * 0.08, y + P * 0.12);
    o.closePath(); o.fill(); o.stroke();
    o.fillStyle = '#e8c27e';
    for (let i = 0; i < 5; i++) { o.beginPath(); o.arc(x + P * (0.2 + R() * 0.6), y + P * (0.25 + R() * 0.55), P * (0.035 + R() * 0.03), 0, 7); o.fill(); }
    // 三道爪痕
    o.strokeStyle = 'rgba(122,82,46,.55)'; o.lineWidth = P * 0.05; o.lineCap = 'round';
    for (let i = 0; i < 3; i++) { const sx = x + P * (0.36 + i * 0.12); o.beginPath(); o.moveTo(sx, y + P * 0.34); o.lineTo(sx - P * 0.06, y + P * 0.6); o.stroke(); }
    o.restore();
  }

  // 滾輪：米米在裡面跑就轉，旁邊的燈條顯示還剩多少電
  drawWheels(c, dt) {
    const sim = this.sim;
    sim.wheels.forEach((w, k) => {
      const runner = sim.players.find((p) => p.spin && p.wheel === k);
      this.wheelV[k] += ((runner ? 9 * runner.face : 0) - this.wheelV[k]) * Math.min(1, dt * (runner ? 6 : 1.5));
      this.wheelA[k] += this.wheelV[k] * dt;
      const [cx, cy, , , S] = this.rectS(w.x + 1, w.y + 0.05, 0, 0), R = S * 0.98, col = CH_COLOR[w.ch] || YELLOW;
      c.save(); c.lineJoin = 'round';
      // 支架
      c.strokeStyle = INK; c.fillStyle = WOOD_D; c.lineWidth = S * 0.07;
      c.beginPath(); c.moveTo(cx - R * 0.75, cy + R * 0.95); c.lineTo(cx, cy); c.lineTo(cx + R * 0.75, cy + R * 0.95); c.stroke();
      c.beginPath(); c.roundRect(cx - R * 0.95, cy + R * 0.88, R * 1.9, S * 0.14, S * 0.06); c.fill(); c.stroke();
      // 輪框＋輻條（會轉）
      c.translate(cx, cy);
      c.strokeStyle = INK; c.lineWidth = S * 0.16; c.beginPath(); c.arc(0, 0, R, 0, 7); c.stroke();
      c.strokeStyle = '#f2cf86'; c.lineWidth = S * 0.08; c.stroke();
      c.rotate(this.wheelA[k]);
      c.strokeStyle = 'rgba(58,42,30,.55)'; c.lineWidth = S * 0.045;
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; c.beginPath(); c.moveTo(Math.cos(a) * R * 0.2, Math.sin(a) * R * 0.2); c.lineTo(Math.cos(a) * R * 0.92, Math.sin(a) * R * 0.92); c.stroke(); }
      c.fillStyle = col; c.strokeStyle = INK; c.lineWidth = S * 0.05; c.beginPath(); c.arc(0, 0, S * 0.16, 0, 7); c.fill(); c.stroke();
      c.restore();
      // 電量燈條（頻道顏色）：滿＝跑夠了，慢慢掉完機關就關
      const fill = w.charge / this.sim.T.wheelMax, bx = cx + R + S * 0.25, by = cy - R * 0.6, bh = R * 1.5, bw = S * 0.26;
      c.fillStyle = PAPER; c.strokeStyle = INK; c.lineWidth = S * 0.05;
      c.beginPath(); c.roundRect(bx, by, bw, bh, bw / 2); c.fill(); c.stroke();
      if (fill > 0) { c.fillStyle = col; c.beginPath(); c.roundRect(bx + S * 0.04, by + bh - (bh - S * 0.08) * fill - S * 0.04, bw - S * 0.08, (bh - S * 0.08) * fill, bw / 2); c.fill(); }
      if (w.on) { c.fillStyle = col; c.globalAlpha = 0.35 + 0.25 * Math.sin(this.time * 10); c.beginPath(); c.arc(bx + bw / 2, by - S * 0.22, S * 0.16, 0, 7); c.fill(); c.globalAlpha = 1; }
      c.fillStyle = w.on ? col : '#d8c8b0'; c.beginPath(); c.arc(bx + bw / 2, by - S * 0.22, S * 0.11, 0, 7); c.fill(); c.stroke();
    });
  }

  drawCrackTile(o, x, y, P, c) {
    o.save();
    o.fillStyle = '#e8c48a'; o.strokeStyle = INK; o.lineWidth = P * 0.07; o.lineJoin = 'round';
    o.beginPath(); o.roundRect(x + P * 0.04, y + P * 0.04, P * 0.92, P * 0.92, P * 0.14); o.fill(); o.stroke();
    // 裂痕加粗＋橘紅應力線：一眼看出「會碎」（12/7 Gemini 審稿）
    o.strokeStyle = '#4a2e1b'; o.lineWidth = P * 0.075; o.lineCap = 'round';
    o.beginPath(); o.moveTo(x + P * 0.3, y + P * 0.12); o.lineTo(x + P * 0.45, y + P * 0.42); o.lineTo(x + P * 0.32, y + P * 0.62); o.lineTo(x + P * 0.5, y + P * 0.86);
    o.moveTo(x + P * 0.45, y + P * 0.42); o.lineTo(x + P * 0.72, y + P * 0.5); o.stroke();
    o.strokeStyle = '#e06d3b'; o.lineWidth = P * 0.04;
    o.beginPath(); o.moveTo(x + P * 0.72, y + P * 0.5); o.lineTo(x + P * 0.84, y + P * 0.36); o.moveTo(x + P * 0.32, y + P * 0.62); o.lineTo(x + P * 0.16, y + P * 0.7); o.stroke();
    o.restore();
  }
  drawPlank(o, x, y, P, capL, capR) {
    o.save();
    o.fillStyle = WOOD; o.strokeStyle = INK; o.lineWidth = P * 0.07;
    o.beginPath(); o.roundRect(x - (capL ? 0 : 1), y, P + (capL ? 0 : 1) + (capR ? 0 : 1), P * 0.32, [capL ? P * 0.12 : 0, capR ? P * 0.12 : 0, capR ? P * 0.12 : 0, capL ? P * 0.12 : 0]); o.fill(); o.stroke();
    o.restore();
  }

  bakeBackground(seed) {
    const R = rng([...String(seed)].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7));
    const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
    // 遠：沙丘
    const [dunes, d] = mk(2400, 360);
    d.lineWidth = 3; d.strokeStyle = INK_BG; d.lineJoin = 'round';
    for (const [col, base, amp, f] of [['#f8e2b4', 200, 50, 0.004], ['#f3d39b', 260, 40, 0.006]]) {
      d.fillStyle = col; d.beginPath(); d.moveTo(0, 360);
      for (let x = 0; x <= 2400; x += 20) d.lineTo(x, base - amp * (Math.sin(x * f * Math.PI * 2 / (f * 2400) * 2) * 0.6 + Math.sin(x * f * 3) * 0.4));
      d.lineTo(2400, 360); d.closePath(); d.fill(); d.stroke();
    }
    this.theme = /^2-/.test(String(seed)) ? 'farm' : /^3-/.test(String(seed)) ? 'pond' : /^4-/.test(String(seed)) ? 'snow' : /^5-/.test(String(seed)) ? 'valley' : /^6-/.test(String(seed)) ? 'street' : 'town';
    // 第一世界依關卡換時段（稽查 P2-03：11 關背景都一樣）：1-1～1-4 早上、1-5～1-8 黃昏、1-9 起燈節夜
    const lvN = Number(String(seed).split('-')[1]) || 1;
    this.tod = this.theme === 'farm' ? 'dusk' : this.theme === 'pond' || this.theme === 'snow' || this.theme === 'valley' || this.theme === 'street' ? 'day' : lvN <= 4 ? 'day' : lvN <= 8 ? 'dusk' : 'night';
    this.stars = Array.from({ length: 40 }, () => [R() * VW, R() * VH * 0.5, 1 + R() * 2, R() * 6]);
    if (this.theme === 'farm') { this.bakeFarm(R, mk, dunes); return; }
    if (this.theme === 'pond') { this.bakePond(R, mk, dunes); return; }
    if (this.theme === 'snow') { this.bakeSnow(R, mk); return; }
    if (this.theme === 'valley') { this.bakeValley(R, mk); return; }
    if (this.theme === 'street') { this.bakeStreet(R, mk); return; }
    // 中：沙丘鎮的房子與鐘樓
    const [town, t] = mk(3300, 420);
    t.lineWidth = 3.5; t.strokeStyle = INK_BG; t.lineJoin = 'round';
    const roofs = ['#f2bcc6', '#b3d4ea', '#b9e0c8', '#f3caa0', '#fbe19a'];
    let x = 30;
    while (x < 3200) {
      if (x > 1800 && x < 2000) { this.drawClockTower(t, 1900, 420); x = 2020; continue; }
      const w = 90 + R() * 70, h = 90 + R() * 110, y = 420 - h;
      t.fillStyle = R() < 0.5 ? CREAM : '#f6e2c3'; t.beginPath(); t.roundRect(x, y, w, h + 10, 12); t.fill(); t.stroke();
      t.fillStyle = roofs[Math.floor(R() * roofs.length)];
      t.beginPath(); t.moveTo(x - 12, y + 6); t.quadraticCurveTo(x + w / 2, y - 60 - R() * 20, x + w + 12, y + 6); t.closePath(); t.fill(); t.stroke();
      t.fillStyle = '#ffe7a3';
      for (let k = 0; k < Math.floor(w / 45); k++) { t.beginPath(); t.roundRect(x + 18 + k * 42, y + 26, 22, 28, 8); t.fill(); t.stroke(); }
      t.fillStyle = WOOD_D; t.beginPath(); t.roundRect(x + w / 2 - 14, 420 - 46, 28, 46, [14, 14, 0, 0]); t.fill(); t.stroke();
      x += w + 30 + R() * 50;
    }
    // 近：燈節燈籠串
    const [near, n] = mk(1800, 300);
    for (let k = 0; k < 4; k++) {
      const x0 = k * 450 + 40, x1 = x0 + 380, y0 = 60;
      n.strokeStyle = INK; n.lineWidth = 4;
      n.beginPath(); n.moveTo(x0, y0); n.quadraticCurveTo((x0 + x1) / 2, y0 + 70, x1, y0); n.stroke();
      for (let j = 1; j < 7; j++) {
        const u = j / 7, lx = x0 + (x1 - x0) * u, ly = y0 + 70 * 2 * u * (1 - u) + 10;
        n.fillStyle = j % 2 ? '#ff8a73' : YELLOW; n.beginPath(); n.ellipse(lx, ly + 14, 15, 18, 0, 0, 7); n.fill(); n.stroke();
        n.fillStyle = INK; n.fillRect(lx - 7, ly - 6, 14, 6); n.fillRect(lx - 5, ly + 31, 10, 5);
      }
    }
    this.bg = { dunes, town, near, clouds: Array.from({ length: 7 }, (_, i) => ({ x: R() * 3000, y: 40 + R() * 160, s: 0.6 + R() * 0.7, v: 6 + R() * 10, k: i })) };
  }

  // 第二世界：米米家的穀倉田（傍晚暖色）。中景＝麥田、穀倉、筒倉、大風車；近景＝三角彩旗
  bakeFarm(R, mk, dunes) {
    const [town, t] = mk(3300, 420);
    t.lineWidth = 3.5; t.strokeStyle = INK_BG; t.lineJoin = 'round';
    // 麥田：兩層起伏
    for (const [col, base, amp] of [['#f6d27e', 330, 26], ['#eec061', 372, 18]]) {
      t.fillStyle = col; t.beginPath(); t.moveTo(0, 420);
      for (let x = 0; x <= 3300; x += 30) t.lineTo(x, base - amp * Math.sin(x * 0.004 + base));
      t.lineTo(3300, 420); t.closePath(); t.fill(); t.stroke();
    }
    let x = 60;
    while (x < 3200) {
      const kind = R();
      if (kind < 0.35) {   // 紅穀倉
        const w = 150 + R() * 40, h = 120 + R() * 30, y = 360 - h;
        t.fillStyle = '#e98a7a'; t.beginPath(); t.roundRect(x, y, w, h + 20, 10); t.fill(); t.stroke();
        t.fillStyle = '#f6e2c3'; t.beginPath(); t.moveTo(x - 14, y + 8); t.lineTo(x + w / 2, y - 60); t.lineTo(x + w + 14, y + 8); t.closePath(); t.fill(); t.stroke();
        t.fillStyle = CREAM; t.beginPath(); t.roundRect(x + w / 2 - 30, y + h - 54, 60, 74, [10, 10, 0, 0]); t.fill(); t.stroke();
        t.beginPath(); t.moveTo(x + w / 2 - 30, y + h - 54); t.lineTo(x + w / 2 + 30, y + h + 20); t.moveTo(x + w / 2 + 30, y + h - 54); t.lineTo(x + w / 2 - 30, y + h + 20); t.stroke();
        t.fillStyle = '#ffe7a3'; t.beginPath(); t.arc(x + w / 2, y - 14, 14, 0, 7); t.fill(); t.stroke();
        x += w + 60 + R() * 60;
      } else if (kind < 0.6) {   // 筒倉
        const w = 70, h = 170 + R() * 40, y = 360 - h;
        t.fillStyle = '#b3d4ea'; t.beginPath(); t.roundRect(x, y, w, h + 20, [35, 35, 6, 6]); t.fill(); t.stroke();
        for (let k = 1; k < 4; k++) { t.beginPath(); t.moveTo(x, y + h * k / 4 + 10); t.lineTo(x + w, y + h * k / 4 + 10); t.stroke(); }
        x += w + 50 + R() * 50;
      } else if (kind < 0.75) {   // 風車
        const cx = x + 50, cy = 180;
        t.fillStyle = CREAM; t.beginPath(); t.moveTo(cx - 34, 360); t.lineTo(cx - 18, cy); t.lineTo(cx + 18, cy); t.lineTo(cx + 34, 360); t.closePath(); t.fill(); t.stroke();
        t.fillStyle = '#f2bcc6';
        for (let k = 0; k < 4; k++) { t.save(); t.translate(cx, cy); t.rotate(k * Math.PI / 2 + 0.3); t.beginPath(); t.roundRect(-10, -96, 20, 86, 8); t.fill(); t.stroke(); t.restore(); }
        t.fillStyle = YELLOW; t.beginPath(); t.arc(cx, cy, 12, 0, 7); t.fill(); t.stroke();
        x += 150 + R() * 60;
      } else {   // 向日葵一叢
        for (let k = 0; k < 3; k++) {
          const fx = x + k * 34, fy = 290 - R() * 40;
          t.strokeStyle = '#7fae6a'; t.lineWidth = 5; t.beginPath(); t.moveTo(fx, 380); t.lineTo(fx, fy); t.stroke();
          t.strokeStyle = INK_BG; t.lineWidth = 3;
          t.fillStyle = YELLOW; for (let a = 0; a < 8; a++) { t.beginPath(); t.ellipse(fx + Math.cos(a * 0.785) * 14, fy + Math.sin(a * 0.785) * 14, 9, 6, a * 0.785, 0, 7); t.fill(); t.stroke(); }
          t.fillStyle = '#a8703f'; t.beginPath(); t.arc(fx, fy, 10, 0, 7); t.fill(); t.stroke();
        }
        x += 160 + R() * 40;
      }
    }
    // 近：三角彩旗
    const [near, n] = mk(1800, 300);
    const flagCols = ['#ff8a73', YELLOW, '#9ed7b5', '#b3d4ea', '#f2bcc6'];
    for (let k = 0; k < 4; k++) {
      const x0 = k * 450 + 40, x1 = x0 + 380, y0 = 50;
      n.strokeStyle = INK; n.lineWidth = 4;
      n.beginPath(); n.moveTo(x0, y0); n.quadraticCurveTo((x0 + x1) / 2, y0 + 60, x1, y0); n.stroke();
      for (let j = 1; j < 9; j++) {
        const u = j / 9, lx = x0 + (x1 - x0) * u, ly = y0 + 60 * 2 * u * (1 - u) + 2;
        n.fillStyle = flagCols[(j + k) % flagCols.length]; n.lineWidth = 3;
        n.beginPath(); n.moveTo(lx - 14, ly); n.lineTo(lx + 14, ly); n.lineTo(lx, ly + 30); n.closePath(); n.fill(); n.stroke();
      }
    }
    this.bg = { dunes, town, near, clouds: Array.from({ length: 7 }, (_, i) => ({ x: R() * 3000, y: 40 + R() * 160, s: 0.6 + R() * 0.7, v: 6 + R() * 10, k: i })) };
  }

  // 第三世界：呱滴住的荷花池（早晨清爽的綠）。中景＝柳樹、涼亭、竹林；近景＝垂下來的柳條
  // 第四世界：棉棉的雪原。遠景＝雪山；中景＝積雪的松樹、小木屋、雪人；近景＝屋簷的冰柱
  bakeSnow(R, mk) {
    const [dunes, d] = mk(2400, 360);
    d.lineWidth = 3; d.strokeStyle = INK_BG; d.lineJoin = 'round';
    for (const [col, base, amp] of [['#e7f0f8', 150, 90], ['#d6e6f3', 230, 60]]) {
      d.fillStyle = col; d.beginPath(); d.moveTo(0, 360);
      for (let x = 0; x <= 2400; x += 40) d.lineTo(x, base + amp * (0.5 - Math.abs(((x / 300) % 2) - 1)) + 12 * Math.sin(x * 0.01));
      d.lineTo(2400, 360); d.closePath(); d.fill(); d.stroke();
    }
    const [town, t] = mk(3300, 420);
    t.lineWidth = 3.5; t.strokeStyle = INK_BG; t.lineJoin = 'round';
    for (const [col, base, amp] of [['#f4f8fc', 330, 22], ['#e9f1f8', 372, 14]]) {
      t.fillStyle = col; t.beginPath(); t.moveTo(0, 420);
      for (let x = 0; x <= 3300; x += 30) t.lineTo(x, base - amp * Math.sin(x * 0.004 + base));
      t.lineTo(3300, 420); t.closePath(); t.fill(); t.stroke();
    }
    const pine = (cx, base, h) => {
      t.fillStyle = '#9b7552'; t.beginPath(); t.roundRect(cx - 8, base - 30, 16, 40, 4); t.fill(); t.stroke();
      for (let k = 0; k < 3; k++) {
        const w = h * (0.55 - k * 0.12), y = base - 26 - k * h * 0.26;
        t.fillStyle = '#7fbf9a'; t.beginPath(); t.moveTo(cx - w, y); t.lineTo(cx, y - h * 0.38); t.lineTo(cx + w, y); t.closePath(); t.fill(); t.stroke();
        t.fillStyle = '#ffffff'; t.beginPath(); t.moveTo(cx - w * 0.45, y - h * 0.21); t.lineTo(cx, y - h * 0.38); t.lineTo(cx + w * 0.45, y - h * 0.21); t.quadraticCurveTo(cx, y - h * 0.15, cx - w * 0.45, y - h * 0.21); t.fill(); t.stroke();
      }
    };
    let x = 60;
    while (x < 3200) {
      const kind = R();
      if (kind < 0.45) { const n = 1 + Math.floor(R() * 3); for (let k = 0; k < n; k++) pine(x + k * 70, 380, 150 + R() * 70); x += n * 70 + 60 + R() * 60; }
      else if (kind < 0.7) {   // 小木屋，屋頂積雪、窗戶亮著
        const w = 150, h = 100, y = 380 - h;
        t.fillStyle = '#d99c6c'; t.beginPath(); t.roundRect(x, y, w, h + 10, 8); t.fill(); t.stroke();
        t.fillStyle = '#ffffff'; t.beginPath(); t.moveTo(x - 18, y + 10); t.lineTo(x + w / 2, y - 56); t.lineTo(x + w + 18, y + 10); t.quadraticCurveTo(x + w / 2, y + 24, x - 18, y + 10); t.fill(); t.stroke();
        t.fillStyle = '#ffe9a0'; t.beginPath(); t.roundRect(x + 24, y + 34, 34, 30, 5); t.fill(); t.stroke();
        t.fillStyle = '#b07848'; t.beginPath(); t.roundRect(x + 92, y + 40, 34, h - 30, [12, 12, 0, 0]); t.fill(); t.stroke();
        x += w + 90 + R() * 60;
      } else {   // 雪人
        const cx = x + 40;
        t.fillStyle = '#ffffff';
        t.beginPath(); t.arc(cx, 350, 38, 0, 7); t.fill(); t.stroke();
        t.beginPath(); t.arc(cx, 290, 26, 0, 7); t.fill(); t.stroke();
        t.fillStyle = INK_BG; for (const ex of [-9, 9]) { t.beginPath(); t.arc(cx + ex, 284, 3.5, 0, 7); t.fill(); }
        t.fillStyle = '#f29a5c'; t.beginPath(); t.moveTo(cx, 292); t.lineTo(cx + 18, 296); t.lineTo(cx, 299); t.closePath(); t.fill(); t.stroke();
        t.fillStyle = '#e77f8a'; t.beginPath(); t.roundRect(cx - 28, 308, 56, 10, 5); t.fill(); t.stroke();
        x += 150 + R() * 60;
      }
    }
    // 近：從畫面上緣垂下來的冰柱
    const [near, n] = mk(1800, 300);
    n.lineJoin = 'round';
    for (let k = 0; k < 14; k++) {
      const x0 = k * 130 + R() * 50, len = 30 + R() * 60;
      n.fillStyle = '#e3f4ff'; n.strokeStyle = INK; n.lineWidth = 3;
      n.beginPath(); n.moveTo(x0 - 10, -4); n.lineTo(x0 + 10, -4); n.lineTo(x0 + 1, len); n.closePath(); n.fill(); n.stroke();
      n.strokeStyle = '#ffffff'; n.lineWidth = 2.5; n.beginPath(); n.moveTo(x0 - 3, 4); n.lineTo(x0 - 1, len * 0.6); n.stroke();
    }
    this.flakes = Array.from({ length: 60 }, () => [R() * VW, R() * VH, 2 + R() * 3, 18 + R() * 30, R() * 6]);
    this.bg = { dunes, town, near, clouds: Array.from({ length: 6 }, (_, i) => ({ x: R() * 3000, y: 40 + R() * 160, s: 0.6 + R() * 0.7, v: 4 + R() * 8, k: i })) };
  }

  // 第五世界：嘎嘎的風之山谷（層層青山、茶園梯田、竹林、紅瓦小屋；近景是垂下來的藤葉）
  bakeValley(R, mk) {
    const [dunes, d] = mk(2400, 360);
    d.lineWidth = 3; d.strokeStyle = INK_BG; d.lineJoin = 'round';
    for (const [col, base, amp, per] of [['#bfe0d6', 120, 100, 260], ['#a6d4bf', 200, 80, 340]]) {
      d.fillStyle = col; d.beginPath(); d.moveTo(0, 360);
      for (let x = 0; x <= 2400; x += 20) { const u = (x / per) % 2, k = u < 1 ? u : 2 - u; d.lineTo(x, base + amp * (1 - k * k * (3 - 2 * k)) * 0.9 + 10 * Math.sin(x * 0.013)); }
      d.lineTo(2400, 360); d.closePath(); d.fill(); d.stroke();
    }
    // 山腰飄著幾朵雲霧
    d.fillStyle = 'rgba(255,255,255,.7)';
    for (let k = 0; k < 6; k++) { const x = 200 + k * 400 + R() * 80, y = 210 + R() * 40; d.beginPath(); d.ellipse(x, y, 110, 18, 0, 0, 7); d.fill(); }
    const [town, t] = mk(3300, 420);
    t.lineWidth = 3.5; t.strokeStyle = INK_BG; t.lineJoin = 'round';
    for (const [col, base, amp] of [['#c4e6a4', 318, 30], ['#b1dc92', 372, 16]]) {
      t.fillStyle = col; t.beginPath(); t.moveTo(0, 420);
      for (let x = 0; x <= 3300; x += 30) t.lineTo(x, base - amp * Math.sin(x * 0.0035 + base));
      t.lineTo(3300, 420); t.closePath(); t.fill(); t.stroke();
    }
    const tree = (cx, base, h) => {   // 圓圓的闊葉樹
      t.fillStyle = '#b08458'; t.beginPath(); t.roundRect(cx - 8, base - h * 0.5, 16, h * 0.5 + 10, 5); t.fill(); t.stroke();
      t.fillStyle = '#86c77e';
      t.beginPath(); t.arc(cx - h * 0.18, base - h * 0.55, h * 0.24, 0, 7); t.arc(cx + h * 0.2, base - h * 0.58, h * 0.22, 0, 7); t.fill(); t.stroke();
      t.beginPath(); t.arc(cx, base - h * 0.78, h * 0.28, 0, 7); t.fill(); t.stroke();
      t.fillStyle = 'rgba(255,255,255,.35)'; t.beginPath(); t.arc(cx - h * 0.08, base - h * 0.88, h * 0.09, 0, 7); t.fill();
    };
    const bamboo = (cx, base, h) => {
      for (let k = 0; k < 3; k++) {
        const x0 = cx + k * 16, hh = h * (0.8 + 0.2 * ((k * 7) % 3) / 2);
        t.fillStyle = '#9ccf7a'; t.beginPath(); t.roundRect(x0 - 5, base - hh, 10, hh + 10, 4); t.fill(); t.stroke();
        for (let j = 1; j < 5; j++) { t.beginPath(); t.moveTo(x0 - 5, base - hh * j / 5); t.lineTo(x0 + 5, base - hh * j / 5); t.stroke(); }
        t.fillStyle = '#8cc56c'; t.beginPath(); t.ellipse(x0 + 14, base - hh + 10, 16, 6, -0.5, 0, 7); t.fill(); t.stroke();
      }
    };
    let x = 60;
    while (x < 3200) {
      const kind = R();
      if (kind < 0.35) { const n = 1 + Math.floor(R() * 2); for (let k = 0; k < n; k++) tree(x + k * 90, 380, 150 + R() * 60); x += n * 90 + 70 + R() * 60; }
      else if (kind < 0.55) { bamboo(x, 380, 170 + R() * 50); x += 120 + R() * 60; }
      else if (kind < 0.8) {   // 茶園梯田：一排排圓滾滾的茶樹
        for (let row = 0; row < 3; row++) {
          const y = 380 - row * 26, w = 220 - row * 40, x0 = x + row * 20;
          t.fillStyle = '#d9c08f'; t.beginPath(); t.roundRect(x0, y - 6, w, 14, 5); t.fill(); t.stroke();
          t.fillStyle = '#7dbb6b';
          for (let k = 0; k < w / 34; k++) { t.beginPath(); t.arc(x0 + 17 + k * 34, y - 10, 15, Math.PI, 0); t.closePath(); t.fill(); t.stroke(); }
        }
        x += 270 + R() * 60;
      } else {   // 紅瓦小屋
        const w = 150, h = 92, y = 380 - h;
        t.fillStyle = '#f4e4c6'; t.beginPath(); t.roundRect(x, y, w, h + 10, 6); t.fill(); t.stroke();
        t.fillStyle = '#d9735a'; t.beginPath(); t.moveTo(x - 16, y + 8); t.quadraticCurveTo(x + w / 2, y - 30, x + w + 16, y + 8); t.lineTo(x + w + 6, y + 18); t.lineTo(x - 6, y + 18); t.closePath(); t.fill(); t.stroke();
        t.fillStyle = '#ffe9a0'; t.beginPath(); t.roundRect(x + 20, y + 36, 32, 28, 5); t.fill(); t.stroke();
        t.fillStyle = '#a8724a'; t.beginPath(); t.roundRect(x + 90, y + 40, 34, h - 30, [12, 12, 0, 0]); t.fill(); t.stroke();
        x += w + 90 + R() * 60;
      }
    }
    // 近：從畫面上緣垂下來的藤葉
    const [near, n] = mk(1800, 300);
    n.lineJoin = 'round'; n.lineCap = 'round';
    for (let k = 0; k < 10; k++) {
      const x0 = k * 180 + R() * 60, len = 40 + R() * 80;
      n.strokeStyle = '#6fa95f'; n.lineWidth = 4; n.beginPath(); n.moveTo(x0, -4); n.quadraticCurveTo(x0 + 14, len * 0.5, x0 + 4, len); n.stroke();
      for (let j = 0; j < 4; j++) {
        const u = (j + 0.6) / 4, lx = x0 + 10 * Math.sin(u * 3), ly = len * u;
        n.fillStyle = j % 2 ? '#9fd486' : '#8cc977'; n.strokeStyle = INK; n.lineWidth = 2.5;
        n.beginPath(); n.ellipse(lx + (j % 2 ? 9 : -9), ly, 11, 6, j % 2 ? 0.5 : -0.5, 0, 7); n.fill(); n.stroke();
      }
    }
    this.leaves = Array.from({ length: 22 }, () => [R() * VW, R() * VH, 3 + R() * 3, 30 + R() * 50, R() * 6, R() < 0.5 ? '#9fd486' : '#f2c46b']);
    this.bg = { dunes, town, near, clouds: Array.from({ length: 6 }, (_, i) => ({ x: R() * 3000, y: 40 + R() * 160, s: 0.6 + R() * 0.7, v: 4 + R() * 8, k: i })) };
  }

  // 第六世界：曬曬的老街（紅磚騎樓、直立招牌、紅燈籠、電線）
  bakeStreet(R, mk) {
    const [dunes, d] = mk(2400, 360);
    d.lineWidth = 3; d.strokeStyle = INK_BG; d.lineJoin = 'round';
    // 遠處：一排高高低低的屋頂剪影
    for (const [col, base] of [['#e9d3c2', 170], ['#dcbfa9', 230]]) {
      d.fillStyle = col; d.beginPath(); d.moveTo(0, 360);
      let x = 0;
      while (x < 2400) { const w = 90 + R() * 120, h = base - R() * 60; d.lineTo(x, h); d.lineTo(x + w * 0.1, h - 18); d.lineTo(x + w * 0.9, h - 18); d.lineTo(x + w, h); x += w; }
      d.lineTo(2400, 360); d.closePath(); d.fill(); d.stroke();
    }
    const [town, t] = mk(3300, 420);
    t.lineWidth = 3.5; t.strokeStyle = INK_BG; t.lineJoin = 'round';
    const walls = ['#f1d9c4', '#f6e6cf', '#ead2bd', '#f3dcc0'], signs = ['#d9534f', '#3f8f6b', '#e8a33d', '#4f7fb8'];
    const words = ['米店', '茶行', '布莊', '餅舖', '中藥', '雜貨', '冰果', '鐘錶'];
    let x = 20;
    while (x < 3200) {
      const w = 170 + Math.floor(R() * 3) * 20, h = 210 + R() * 60, y = 390 - h;
      // 牆面＋頂上的女兒牆
      t.fillStyle = walls[Math.floor(R() * walls.length)]; t.beginPath(); t.roundRect(x, y, w, h + 20, 6); t.fill(); t.stroke();
      t.fillStyle = '#e3a283'; t.beginPath(); t.roundRect(x - 6, y - 22, w + 12, 26, [10, 10, 2, 2]); t.fill(); t.stroke();
      // 二樓窗戶（綠色木窗）
      for (let k = 0; k < 2; k++) {
        const wx = x + 26 + k * (w - 90), wy = y + 30;
        t.fillStyle = '#ffe9a0'; t.beginPath(); t.roundRect(wx, wy, 38, 46, [16, 16, 3, 3]); t.fill(); t.stroke();
        t.fillStyle = '#7fb59a'; t.beginPath(); t.roundRect(wx - 10, wy, 10, 46, 3); t.fill(); t.stroke(); t.beginPath(); t.roundRect(wx + 38, wy, 10, 46, 3); t.fill(); t.stroke();
      }
      // 一樓騎樓：一排拱門
      const n = 2, aw = (w - 24) / n;
      for (let k = 0; k < n; k++) {
        const ax = x + 12 + k * aw;
        t.fillStyle = '#b9876a'; t.beginPath(); t.moveTo(ax + 8, 392); t.lineTo(ax + 8, 330); t.quadraticCurveTo(ax + aw / 2, 290, ax + aw - 8, 330); t.lineTo(ax + aw - 8, 392); t.closePath(); t.fill(); t.stroke();
      }
      // 直立招牌（兩個字）
      if (R() < 0.75) {
        const sx = x + w - 26, sy = y + 10, col = signs[Math.floor(R() * signs.length)], wd = words[Math.floor(R() * words.length)];
        t.fillStyle = col; t.beginPath(); t.roundRect(sx, sy, 34, 92, 6); t.fill(); t.stroke();
        t.fillStyle = '#fff8e6'; t.font = `bold 24px ${FONT}`; t.textAlign = 'center'; t.textBaseline = 'middle';
        t.fillText(wd[0], sx + 17, sy + 26); t.fillText(wd[1], sx + 17, sy + 64);
      }
      x += w + 6 + R() * 30;
    }
    // 近：從畫面上緣橫過去的電線，掛著紅燈籠
    const [near, n] = mk(1800, 300);
    n.lineJoin = 'round'; n.lineCap = 'round';
    for (let k = 0; k < 4; k++) {
      const x0 = k * 450, y0 = 10 + R() * 20;
      n.strokeStyle = '#5a4636'; n.lineWidth = 3; n.beginPath(); n.moveTo(x0, y0); n.quadraticCurveTo(x0 + 225, y0 + 90, x0 + 450, y0); n.stroke();
      for (let j = 1; j < 5; j++) {
        const u = j / 5, lx = x0 + 450 * u, ly = y0 + 180 * u * (1 - u) * 0.5 + 14;
        n.strokeStyle = INK; n.lineWidth = 2.5; n.fillStyle = '#e2564a';
        n.beginPath(); n.ellipse(lx, ly + 12, 13, 15, 0, 0, 7); n.fill(); n.stroke();
        n.fillStyle = '#f6c453'; n.beginPath(); n.roundRect(lx - 7, ly - 6, 14, 6, 2); n.fill(); n.stroke(); n.beginPath(); n.roundRect(lx - 7, ly + 26, 14, 5, 2); n.fill(); n.stroke();
        n.fillStyle = 'rgba(255,255,255,.4)'; n.beginPath(); n.ellipse(lx - 5, ly + 6, 3, 6, 0, 0, 7); n.fill();
      }
    }
    this.bg = { dunes, town, near, clouds: Array.from({ length: 5 }, (_, i) => ({ x: R() * 3000, y: 40 + R() * 120, s: 0.6 + R() * 0.6, v: 4 + R() * 6, k: i })) };
  }

  bakePond(R, mk, dunes) {
    const [town, t] = mk(3300, 420);
    t.lineWidth = 3.5; t.strokeStyle = INK_BG; t.lineJoin = 'round';
    // 遠處的小山與池岸
    for (const [col, base, amp] of [['#bfe3c0', 320, 30], ['#a7d7ad', 372, 16]]) {
      t.fillStyle = col; t.beginPath(); t.moveTo(0, 420);
      for (let x = 0; x <= 3300; x += 30) t.lineTo(x, base - amp * Math.sin(x * 0.003 + base));
      t.lineTo(3300, 420); t.closePath(); t.fill(); t.stroke();
    }
    let x = 50;
    while (x < 3200) {
      const kind = R();
      if (kind < 0.4) {   // 柳樹
        const cx = x + 60, top = 150 + R() * 40;
        t.fillStyle = '#c49a6c'; t.beginPath(); t.roundRect(cx - 9, top + 60, 18, 360 - top - 50, 6); t.fill(); t.stroke();
        t.fillStyle = '#9fd39a';
        t.beginPath(); t.ellipse(cx, top + 40, 70, 52, 0, 0, 7); t.fill(); t.stroke();
        t.strokeStyle = '#7fbf7c'; t.lineWidth = 4; t.lineCap = 'round';
        for (let k = -3; k <= 3; k++) { t.beginPath(); t.moveTo(cx + k * 18, top + 60); t.quadraticCurveTo(cx + k * 20 + 6, top + 120, cx + k * 22, top + 150 + R() * 30); t.stroke(); }
        t.strokeStyle = INK_BG; t.lineWidth = 3.5;
        x += 170 + R() * 60;
      } else if (kind < 0.55) {   // 紅柱涼亭
        const w = 170, y = 230;
        t.fillStyle = '#e98a7a'; for (const px of [x + 20, x + w - 34]) { t.beginPath(); t.roundRect(px, y + 30, 14, 360 - y - 20, 4); t.fill(); t.stroke(); }
        t.fillStyle = '#9fc6b0'; t.beginPath(); t.moveTo(x - 16, y + 36); t.quadraticCurveTo(x + w / 2, y - 30, x + w + 16, y + 36); t.closePath(); t.fill(); t.stroke();
        t.fillStyle = YELLOW; t.beginPath(); t.arc(x + w / 2, y - 6, 10, 0, 7); t.fill(); t.stroke();
        t.fillStyle = '#f6e2c3'; t.beginPath(); t.roundRect(x + 6, y + 120, w - 12, 14, 5); t.fill(); t.stroke();
        x += w + 70 + R() * 60;
      } else if (kind < 0.8) {   // 竹林一叢
        for (let k = 0; k < 4; k++) {
          const bx = x + k * 22, by = 140 + R() * 50;
          t.fillStyle = '#b9e0a8'; t.beginPath(); t.roundRect(bx, by, 12, 380 - by, 5); t.fill(); t.stroke();
          for (let j = by + 50; j < 370; j += 50) { t.beginPath(); t.moveTo(bx, j); t.lineTo(bx + 12, j); t.stroke(); }
          t.fillStyle = '#8fcf86'; t.beginPath(); t.ellipse(bx + 20, by + 10, 18, 6, -0.5, 0, 7); t.fill(); t.stroke();
        }
        x += 150 + R() * 50;
      } else {   // 岸邊的荷花
        for (let k = 0; k < 3; k++) {
          const fx = x + k * 40, fy = 330 - R() * 30;
          t.strokeStyle = '#7fae6a'; t.lineWidth = 4; t.beginPath(); t.moveTo(fx, 380); t.lineTo(fx, fy); t.stroke();
          t.strokeStyle = INK_BG; t.lineWidth = 3;
          t.fillStyle = '#f7b8c8'; for (const a of [-0.6, 0, 0.6]) { t.beginPath(); t.ellipse(fx + a * 14, fy - 6, 8, 16, a, 0, 7); t.fill(); t.stroke(); }
        }
        x += 170 + R() * 40;
      }
    }
    // 近：垂柳條（從畫面上緣垂下來，隨鏡頭視差）
    const [near, n] = mk(1800, 300);
    n.lineCap = 'round';
    for (let k = 0; k < 10; k++) {
      const x0 = k * 180 + R() * 60, len = 120 + R() * 110;
      n.strokeStyle = INK; n.lineWidth = 6; n.beginPath(); n.moveTo(x0, -10); n.quadraticCurveTo(x0 + 18, len * 0.5, x0 + 6, len); n.stroke();
      n.strokeStyle = '#8fd08a'; n.lineWidth = 3; n.beginPath(); n.moveTo(x0, -10); n.quadraticCurveTo(x0 + 18, len * 0.5, x0 + 6, len); n.stroke();
      n.fillStyle = '#9fdc94'; n.strokeStyle = INK; n.lineWidth = 2.5;
      for (let j = 0.2; j < 1; j += 0.18) { const u = j, lx = x0 + 18 * 2 * u * (1 - u) + 6 * u * u, ly = -10 + (len + 10) * u; n.beginPath(); n.ellipse(lx + 7, ly, 9, 4, 0.6, 0, 7); n.fill(); n.stroke(); }
    }
    this.bg = { dunes, town, near, clouds: Array.from({ length: 7 }, (_, i) => ({ x: R() * 3000, y: 40 + R() * 160, s: 0.6 + R() * 0.7, v: 6 + R() * 10, k: i })) };
  }

  drawClockTower(t, cx, base) {
    t.fillStyle = CREAM; t.beginPath(); t.roundRect(cx - 55, base - 330, 110, 340, 14); t.fill(); t.stroke();
    t.fillStyle = PINK; t.beginPath(); t.moveTo(cx - 75, base - 324); t.lineTo(cx, base - 420); t.lineTo(cx + 75, base - 324); t.closePath(); t.fill(); t.stroke();
    // 鐘面：沙漏
    t.fillStyle = PAPER; t.beginPath(); t.arc(cx, base - 250, 40, 0, 7); t.fill(); t.stroke();
    t.fillStyle = YELLOW; t.beginPath(); t.moveTo(cx - 18, base - 276); t.lineTo(cx + 18, base - 276); t.lineTo(cx, base - 250); t.closePath(); t.fill(); t.stroke();
    t.beginPath(); t.moveTo(cx - 18, base - 224); t.lineTo(cx + 18, base - 224); t.lineTo(cx, base - 250); t.closePath(); t.fill(); t.stroke();
    t.fillStyle = WOOD_D; t.beginPath(); t.roundRect(cx - 22, base - 70, 44, 70, [22, 22, 0, 0]); t.fill(); t.stroke();
  }

  // ---------- 規則事件 → 特效 ----------
  onEvent(e) {
    if (this.shopV) this.shopV.onEvent(e);
    const sim = this.sim, p = e.p >= 0 && e.p !== undefined ? sim.players[e.p] : null, f = p ? this.fx[e.p] : null;
    switch (e.type) {
      case 'jump': f.sq.value = 1.28; f.sq.kick(2); this.dust(p.x, p.y, 6, 0.8); break;
      case 'hop': f.sq.value = 1.3; f.sq.kick(2); break;
      case 'land': { const hard = e.v > 16; f.sq.value = hard ? 0.62 : 0.76; f.sq.kick(-1); this.dust(p.x, p.y, hard ? 12 : 6, hard ? 1.3 : 0.8); if (hard && e.p === 1) this.shake = Math.max(this.shake, 6); break; }
      case 'grab': f.pose = 'carry'; this.fx[0].sq.value = 1.25; this.fx[0].sq.kick(3); f.sq.value = 0.85; f.sq.kick(-1); this.textPop(p.x, p.y - p.h - 0.6, '嘿咻'); break;
      case 'throw': f.poseT = 0.35; f.pose = 'throw'; f.sq.value = 0.8; f.sq.kick(3); this.fx[0].sq.value = 1.35; this.fx[0].sq.kick(3); this.dust(p.x, p.y, 5, 0.6); break;
      case 'roll': f.spin = 0; f.sq.value = 0.8; this.dust(p.x, p.y, 8, 1); break;
      case 'bonk': f.sq.value = 0.7; f.tilt.kick(-p.face * 200); this.star(p.x + p.face * 0.4, p.y - p.h * 0.6); break;
      case 'bump': f.sq.value = 0.82; break;
      case 'nope': f.tilt.kick(120); break;
      case 'strain': f.poseT = 0.15; f.pose = 'strain'; break;
      case 'push': f.poseT = 0.15; f.pose = 'push'; if (Math.random() < 0.25) this.dust(p.x + p.face * 0.6, p.y, 1, 0.5); break;
      case 'gold': this.sparkle(e.x + 0.5, e.y + 0.5, 6, YELLOW); this.flyers.push({ x: e.x + 0.5, y: e.y + 0.5, t: 0, kind: 'gold' }); break;
      case 'bottle': this.sparkle(e.x + 0.5, e.y + 0.5, 16, YELLOW); this.textPop(e.x + 0.5, e.y - 0.3, '金沙瓶！', true); this.flyers.push({ x: e.x + 0.5, y: e.y + 0.5, t: 0, kind: 'bottle', slot: e.n - 1 }); this.shake = Math.max(this.shake, 3); break;
      case 'plateDown': { const i = sim.plates.findIndex((q) => q.x === e.x && q.y === e.y); if (i >= 0) this.plateK[i].kick(-6); this.dust(e.x + 0.5, e.y + 1, 4, 0.5); break; }
      case 'gateOpen': case 'gateClose': this.dust(e.x + 0.5, e.y + 3, 5, 0.6); break;
      case 'bridgeOn': this.dust(e.x + 1, e.y, 6, 0.6); break;
      case 'liftEnd': { const i = sim.lifts.findIndex((q) => q.x === e.x && q.y === e.y); if (i >= 0) { this.liftK[i].value = e.up ? 0.85 : 0.8; this.liftK[i].kick(2); } break; }
      case 'switch': if (sim.doorReady() && sim.door) { this.sparkle(sim.door.x + 1, sim.door.y + 0.5, 18, YELLOW); this.textPop(sim.door.x + 1, sim.door.y - 0.6, '燈籠門亮了', true); } { const i = sim.switches.findIndex((q) => q.x === e.x && q.y === e.y); if (i >= 0) this.switchK[i].kick(30); this.sparkle(e.x + 0.5, e.y + 0.3, 10, CH_COLOR[sim.switches[i].ch] || YELLOW); break; }
      case 'fall': {   // 好笑的地方：夥伴的反應。同一個人掉第 3 次起，夥伴笑出來
        const n = ++this.fallCount[e.p], qi = 1 - e.p, q = sim.players[qi];
        if (q.state === 'play') {
          if (n >= 3) { this.fx[qi].laughT = 1.6; this.fx[qi].sq.value = 0.8; this.fx[qi].sq.kick(4); this.textPop(q.x, q.y - q.h - 0.7, n >= 5 ? '又來了哈哈哈！' : '哈哈哈！'); }
          else { this.fx[qi].tilt.value = qi ? -10 : 10; this.textPop(q.x, q.y - q.h - 0.7, '……'); }
        }
        break;
      }
      case 'bubble': f.bubbleWob.value = 0.3; f.bubbleWob.kick(4); break;
      case 'pop':
        this.sparkle(p.x, p.y - p.h / 2, 10, '#ffffff');
        // 呼嚕太重：泡泡破掉時一屁股摔下來（壓扁＋沙塵＋小震動）
        if (p.d.heavy) { f.sq.value = 0.55; f.sq.kick(6); this.dust(p.x, p.y, 10, 1.2); this.shake = Math.max(this.shake, 4); this.textPop(p.x, p.y - p.h - 0.6, '咚！'); }
        else { f.sq.value = 1.3; f.sq.kick(2); }
        break;
      case 'respawn': sim.players.forEach((q, i) => { this.fx[i].sq.value = 0.4; this.fx[i].sq.kick(5); this.sparkle(q.x, q.y - q.h / 2, 8, '#ffffff'); }); break;
      case 'checkpoint': { const i = sim.flags.findIndex((q) => q.x === e.x && q.y === e.y); if (i >= 0) { this.flagK[i].target = 1; this.flagK[i].kick(6); } this.sparkle(e.x + 0.5, e.y - 1.2, 10, YELLOW); break; }
      case 'crack': this.bakeTerrain(); this.debris(e.x + 0.5, e.y + 0.5); this.shake = Math.max(this.shake, 10); break;
      case 'dig': f.poseT = 0.22; f.pose = 'dig'; f.sq.value = 0.82; f.sq.kick(3); break;
      case 'dash': f.sq.value = 0.8; f.sq.kick(4); this.dust(p.x - p.face * 0.3, p.y, 8, 1.3); this.textPop(p.x, p.y - p.h - 0.6, '衝！'); break;
      case 'smash': this.bakeTerrain(); this.sparkle(e.x + 0.5, e.y + 0.5, 7, '#ffffff'); this.sparkle(e.x + 0.5, e.y + 0.5, 3, '#cfe6fa'); this.shake = Math.max(this.shake, 4); break;
      case 'dug': this.bakeTerrain(); this.dust(e.x + 0.5, e.y + 0.9, 10, 1.1); this.sandBurst(e.x + 0.5, e.y + 0.5); this.shake = Math.max(this.shake, 3); break;
      case 'wheelOn': { const k = sim.wheels.findIndex((q) => q.x === e.x && q.y === e.y); if (k >= 0) this.sparkle(e.x + 1, e.y - 0.6, 8, CH_COLOR[sim.wheels[k].ch] || YELLOW); break; }
      case 'regrow': this.bakeTerrain(); this.sparkle(e.x + 0.5, e.y + 0.5, 6, '#ffe9a8'); break;
      case 'crateBack': this.sparkle(e.x, e.y - 0.5, 10, '#ffffff'); break;
      // 棉棉衝刺撞飛木箱：棉棉壓扁、木箱那邊噴雪粉、「砰！」
      case 'kick': f.sq.value = 0.7; f.sq.kick(6); this.dust(e.x, e.y, 10, 1.4); this.sparkle(e.x, e.y - 0.5, 6, '#ffffff'); this.textPop(e.x + 0.3, e.y - 2.4, '砰！'); this.shake = Math.max(this.shake, 5); break;
      // 嘎嘎在半空拍翅膀：身體一縮一伸、兩側噴出白色羽毛
      case 'flap': f.sq.value = 0.78; f.sq.kick(5); this.sparkle(p.x - 0.35, p.y - p.h * 0.5, 3, '#ffffff'); this.sparkle(p.x + 0.35, p.y - p.h * 0.5, 3, '#cfe3ff'); this.textPop(p.x, p.y - p.h - 0.6, '啪噠'); break;
      case 'release': this.fx[0].sq.value = 0.8; this.fx[0].sq.kick(3); break;
      case 'stick': f.sq.value = 0.74; f.sq.kick(4); this.sparkle(p.x + p.cling * 0.4, p.y - p.h * 0.5, 3, '#fff3c4'); this.textPop(p.x, p.y - p.h - 0.6, '啪'); break;
      case 'mantle': f.sq.value = 1.25; f.sq.kick(-4); this.dust(p.x, p.y, 4, 0.5); break;
      case 'unstick': f.sq.value = 0.85; f.sq.kick(3); break;
      case 'crateBump': this.dust(e.x, e.y, 8, 1.1); this.shake = Math.max(this.shake, 3); break;
      case 'clear': this.sparkle(sim.door.x + 1, sim.door.y + 1, 30, YELLOW); break;
      case 'splash': this.splash(e.x, e.y); if (p && !p.d.swim) this.textPop(e.x, e.y - 1.2, '噗通'); break;
      case 'tongue': f.tongue = { t: 0, x: e.x, y: e.y, hit: e.hit }; f.sq.value = 0.86; f.sq.kick(3);
        if (e.hit === 'partner') this.textPop(e.x, e.y - 1, '咻'); else if (!e.hit) f.tilt.kick(60); break;
    }
  }

  dust(x, y, n, s) { for (let i = 0; i < n; i++) { const a = Math.PI + Math.random() * Math.PI; this.parts.push({ k: 'dust', x, y: y - 0.05, vx: Math.cos(a) * (1 + Math.random() * 2.5) * s, vy: Math.sin(a) * 1.5 * s - 0.4, r: (0.09 + Math.random() * 0.1) * Math.min(1.5, s + 0.3), t: 0, dur: 0.35 + Math.random() * 0.3 }); } }
  sparkle(x, y, n, col) { for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = 2 + Math.random() * 4; this.parts.push({ k: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1, r: 0.1 + Math.random() * 0.1, t: 0, dur: 0.45 + Math.random() * 0.3, col }); } }
  sandBurst(x, y) { for (let i = 0; i < 10; i++) this.parts.push({ k: 'dust', x: x + (Math.random() - 0.5) * 0.7, y: y + (Math.random() - 0.5) * 0.7, vx: (Math.random() - 0.5) * 5, vy: -2 - Math.random() * 4, r: 0.1 + Math.random() * 0.1, t: 0, dur: 0.5 + Math.random() * 0.3 }); }
  star(x, y) { this.parts.push({ k: 'spark', x, y, vx: 0, vy: -1, r: 0.22, t: 0, dur: 0.4, col: YELLOW }); }
  debris(x, y) { for (let i = 0; i < 6; i++) this.parts.push({ k: 'rock', x: x + (Math.random() - 0.5) * 0.6, y, vx: (Math.random() - 0.5) * 6, vy: -4 - Math.random() * 5, r: 0.14 + Math.random() * 0.1, t: 0, dur: 1, rot: Math.random() * 6 }); }
  splash(x, y) {
    for (let i = 0; i < 12; i++) { const a = -Math.PI * (0.15 + Math.random() * 0.7); this.parts.push({ k: 'spark', x: x + (Math.random() - 0.5) * 0.5, y, vx: Math.cos(a) * (1.5 + Math.random() * 3), vy: Math.sin(a) * (4 + Math.random() * 4), r: 0.08 + Math.random() * 0.09, t: 0, dur: 0.5 + Math.random() * 0.3, col: '#d9f3ff' }); }
    (this.ripples || (this.ripples = [])).push({ x, y, t: 0 });
  }
  textPop(x, y, txt, big = false) { this.texts.push({ x, y, txt, t: 0, dur: big ? 1.1 : 0.7, big }); }

  // ---------- 座標 ----------
  toScreen(x, y) { return [VW / 2 + (x - this.cam.x.value) * this.cam.s.value + this.sx, VH / 2 + (y - this.cam.y.value) * this.cam.s.value + this.sy]; }

  updateCamera(dt) {
    if (this.sim.shop) {
      // 小舖：整間店固定在畫面裡（兩個人隨時看得到所有工作站與訂單）
      const sim = this.sim, s = VW / (sim.cols + 0.6);
      this.cam.s.target = s; this.cam.x.target = sim.cols / 2; this.cam.y.target = sim.rows - 1 - VH / 2 / s;
      this.cam.x.step(dt); this.cam.y.step(dt); this.cam.s.step(dt);
      return;
    }
    const sim = this.sim, ps = sim.players.filter((p) => p.state === 'play');
    const list = ps.length ? ps : sim.players;
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (const p of list) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y - p.h); maxY = Math.max(maxY, p.y); }
    const spanX = maxX - minX + 9, spanY = maxY - minY + 6;
    const s = Math.max(46, Math.min(74, Math.min(VW / spanX, VH / spanY)));
    this.cam.s.target = s;
    const halfW = VW / 2 / this.cam.s.value, halfH = VH / 2 / this.cam.s.value;
    let tx = (minX + maxX) / 2, ty = (minY + maxY) / 2 - 1.2;
    tx = Math.max(halfW, Math.min(sim.cols - halfW, tx));
    ty = Math.min(sim.rows - 0.3 - halfH, ty);
    this.cam.x.target = tx; this.cam.y.target = ty;
    this.cam.x.step(dt); this.cam.y.step(dt); this.cam.s.step(dt);
  }

  // ---------- 一幀 ----------
  draw(dt, ui) {
    this.time += dt;
    const c = this.cx, sim = this.sim;
    c.setTransform(this.px, 0, 0, this.px, 0, 0);
    this.updateCamera(dt);
    this.shake *= Math.pow(0.0005, dt);
    const sh = this.reduceShake ? 0 : this.shake;
    this.sx = (Math.random() - 0.5) * sh; this.sy = (Math.random() - 0.5) * sh;
    this.drawBackground(c, dt);
    this.drawSigns(c);
    this.drawFlags(c, dt);
    this.drawDoor(c, dt, false);
    const S = this.cam.s.value, [ox, oy] = this.toScreen(0, 0), k = S / TERRAIN_PX;
    c.drawImage(this.terrain, ox - this.terrainPad * k, oy, this.terrain.width * k, this.terrain.height * k);
    this.drawMarks(c);
    this.drawBridges(c, dt);
    this.drawLifts(c, dt);
    this.drawWind(c, dt);
    this.drawGates(c, dt);
    this.drawPlates(c, dt);
    this.drawSwitches(c, dt);
    this.drawWheels(c, dt);
    this.drawPickups(c, dt);
    if (this.shopV) this.shopV.drawStations(c, dt);
    for (const k2 of sim.crates) this.drawCrate(c, k2);
    // 被抱的人最後畫（在呼嚕前面）
    const order = sim.players[0].carried ? [1, 0] : [0, 1];
    for (const i of order) this.drawPlayer(c, i, dt, ui);
    this.drawWater(c, dt);
    this.drawTongues(c, dt);
    if (this.shopV) { this.shopV.drawHeld(c, dt); this.shopV.drawGuides(c, dt); }
    this.drawDoor(c, dt, true);
    this.drawParts(c, dt);
    this.drawTexts(c, dt);
    this.drawHud(c, dt, ui);
  }

  drawBackground(c, dt) {
    const g = c.createLinearGradient(0, 0, 0, VH);
    const tod = this.tod || 'day';
    if (this.theme === 'farm') { g.addColorStop(0, '#ffc9a3'); g.addColorStop(0.55, '#fde6c4'); g.addColorStop(1, '#ffe0ae'); }
    else if (this.theme === 'pond') { g.addColorStop(0, '#a9e2f0'); g.addColorStop(0.6, '#e6f6e6'); g.addColorStop(1, '#f3f9de'); }
    else if (this.theme === 'snow') { g.addColorStop(0, '#b9d8f0'); g.addColorStop(0.6, '#e8f2fa'); g.addColorStop(1, '#f6f3ec'); }
    else if (this.theme === 'street') { g.addColorStop(0, '#9fd3ea'); g.addColorStop(0.55, '#fbe9cf'); g.addColorStop(1, '#f8d6a8'); }
    else if (this.theme === 'valley') { g.addColorStop(0, '#8fd0ee'); g.addColorStop(0.6, '#def3ea'); g.addColorStop(1, '#f5f2d6'); }
    else if (tod === 'dusk') { g.addColorStop(0, '#f7a98a'); g.addColorStop(0.5, '#fcd3a1'); g.addColorStop(1, '#ffe2b0'); }
    else if (tod === 'night') { g.addColorStop(0, '#2b3566'); g.addColorStop(0.6, '#5a5f93'); g.addColorStop(1, '#8f7fa6'); }
    else { g.addColorStop(0, '#9fdcf2'); g.addColorStop(0.62, '#fdf0d2'); g.addColorStop(1, '#ffe4b8'); }
    c.fillStyle = g; c.fillRect(0, 0, VW, VH);
    const cx = this.cam.x.value, cy = this.cam.y.value;
    c.strokeStyle = INK; c.lineWidth = 4;
    if (tod === 'night') {
      // 星星會眨眼＋彎月
      for (const [x, y, r, ph] of this.stars || []) { c.globalAlpha = 0.45 + 0.45 * Math.sin(this.time * 2 + ph); c.fillStyle = '#fff6d8'; c.beginPath(); c.arc(((x - cx * 1.5) % VW + VW) % VW, y - cy, r, 0, 7); c.fill(); }
      c.globalAlpha = 1;
      const mx = VW * 0.8 - cx * 2, my = 110 - cy * 2;
      c.fillStyle = '#fff3b8'; c.beginPath(); c.arc(mx, my, 46, 0, 7); c.fill(); c.stroke();
      c.fillStyle = '#3a4377'; c.beginPath(); c.arc(mx + 20, my - 12, 40, 0, 7); c.fill();
    } else {
      // 太陽：黃昏時大一點、低一點、偏橘
      const dusk = tod === 'dusk';
      c.fillStyle = dusk ? '#ffc285' : '#fff3b8';
      c.beginPath(); c.arc(VW * 0.8 - cx * 2, (dusk ? 230 : 120) - cy * 2, dusk ? 70 : 54, 0, 7); c.fill(); c.stroke();
    }
    // 雲：慢慢飄（夜裡淡一點）
    if (tod === 'night') c.globalAlpha = 0.35;
    for (const cl of this.bg.clouds) {
      cl.x += cl.v * dt;
      const x = ((cl.x - cx * 8) % 3000 + 3000) % 3000 - 300, y = cl.y - cy * 3;
      this.cloud(c, x, y, cl.s);
    }
    const layer = (img, par, yBase, scale) => {
      const w = img.width * scale, off = ((-cx * 58 * par) % w + w) % w - w;
      for (let x = off; x < VW; x += w) c.drawImage(img, x, yBase - cy * 58 * par * 0.35, w, img.height * scale);
    };
    c.globalAlpha = 1;
    layer(this.bg.dunes, 0.12, 300, 1);
    // 鎮上房子不重複：越往右走，鐘樓越近
    const tw = this.bg.town; c.drawImage(tw, -cx * 58 * 0.3 - 60, 250 - cy * 58 * 0.3 * 0.35, tw.width * 0.8, tw.height * 0.8);
    // 時段色調只蓋在遠景（地形和角色不變色，才看得清楚）
    if (this.theme === 'town' && tod !== 'day') { c.fillStyle = tod === 'night' ? 'rgba(38, 44, 102, .42)' : 'rgba(255, 128, 70, .13)'; c.fillRect(0, 0, VW, VH); }
    if (tod === 'night') {
      // 燈籠發光：在燈籠串那一層下面畫一圈暖光
      c.save(); c.globalCompositeOperation = 'lighter';
      const w = this.bg.near.width, off = ((-cx * 58 * 0.6) % w + w) % w - w, yb = 30 - cy * 58 * 0.6 * 0.35;
      for (let x0 = off; x0 < VW; x0 += w) for (let k = 0; k < 4; k++) for (let j = 1; j < 7; j++) {
        const u = j / 7, lx = x0 + k * 450 + 40 + 380 * u, ly = yb + 60 + 140 * u * (1 - u) + 24;
        const gg = c.createRadialGradient(lx, ly, 4, lx, ly, 46); gg.addColorStop(0, 'rgba(255, 190, 110, .55)'); gg.addColorStop(1, 'rgba(255, 190, 110, 0)');
        c.fillStyle = gg; c.fillRect(lx - 46, ly - 46, 92, 92);
      }
      c.restore();
    }
    layer(this.bg.near, 0.6, 30, 1);
    // 雪原：慢慢飄的雪花（左右輕輕晃，跟鏡頭有一點視差）
    if (this.theme === 'snow' && this.flakes) {
      c.fillStyle = 'rgba(255,255,255,.9)';
      for (const [x0, y0, r, v, ph] of this.flakes) {
        const y = ((y0 + this.time * v - cy * 20) % (VH + 20) + VH + 20) % (VH + 20) - 10;
        const x = ((x0 + Math.sin(this.time * 0.8 + ph) * 14 - cx * 30) % VW + VW) % VW;
        c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
      }
    }
    // 山谷：被風吹著往右飄的小葉子（一邊轉一邊上下飄）
    if (this.theme === 'valley' && this.leaves) {
      for (const [x0, y0, r, v, ph, col] of this.leaves) {
        const x = ((x0 + this.time * v - cx * 30) % (VW + 40) + VW + 40) % (VW + 40) - 20;
        const y = ((y0 + Math.sin(this.time * 1.3 + ph) * 22 - cy * 20) % VH + VH) % VH;
        c.save(); c.translate(x, y); c.rotate(this.time * 2 + ph); c.fillStyle = col; c.strokeStyle = INK_BG; c.lineWidth = 1.5;
        c.beginPath(); c.ellipse(0, 0, r * 1.7, r * 0.8, 0, 0, 7); c.fill(); c.stroke(); c.restore();
      }
    }
  }
  cloud(c, x, y, s) {
    c.save(); c.translate(x, y); c.scale(s, s);
    c.fillStyle = '#ffffff'; c.strokeStyle = INK; c.lineWidth = 4 / s;
    c.beginPath(); c.arc(0, 0, 34, Math.PI * 0.5, Math.PI * 1.5); c.arc(40, -22, 40, Math.PI, Math.PI * 1.9); c.arc(90, -6, 32, Math.PI * 1.3, Math.PI * 0.5); c.closePath(); c.fill(); c.stroke();
    c.restore();
  }

  // ---------- 物件 ----------
  rectS(x, y, w, h) { const [a, b] = this.toScreen(x, y), S = this.cam.s.value; return [a, b, w * S, h * S, S]; }

  emblem(c, ch, x, y, r) {
    c.fillStyle = CH_COLOR[ch] || YELLOW; c.strokeStyle = INK; c.lineWidth = Math.max(2, r * 0.3);
    c.beginPath();
    const sh = CH_SHAPE[ch] || 'circle';
    if (sh === 'circle') c.arc(x, y, r, 0, 7);
    else if (sh === 'tri') { c.moveTo(x, y - r * 1.1); c.lineTo(x + r, y + r * 0.8); c.lineTo(x - r, y + r * 0.8); c.closePath(); }
    else if (sh === 'square') c.roundRect(x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8, r * 0.3);
    else { c.moveTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x, y + r); c.lineTo(x - r, y); c.closePath(); }
    c.fill(); c.stroke();
  }

  drawPlates(c, dt) {
    this.sim.plates.forEach((pl, i) => {
      const k = this.plateK[i]; k.target = pl.down ? 1 : 0; k.step(dt);
      const [x, y, w, , S] = this.rectS(pl.x, pl.y + 1, pl.w, 0), d = Math.max(0, Math.min(1, k.value));
      c.lineWidth = S * 0.07; c.strokeStyle = INK; c.lineJoin = 'round';
      // 底座
      c.fillStyle = '#c9b49a'; c.beginPath(); c.roundRect(x + S * 0.02, y - S * 0.12, w - S * 0.04, S * 0.14, S * 0.05); c.fill(); c.stroke();
      const top = y - S * (pl.heavy ? 0.3 : 0.26) + d * S * 0.16;
      c.fillStyle = pl.heavy ? '#8b95a8' : PINK;
      c.beginPath(); c.roundRect(x + S * (pl.heavy ? 0.04 : 0.14), top, w - S * (pl.heavy ? 0.08 : 0.28), y - S * 0.12 - top + 2, S * 0.1); c.fill(); c.stroke();
      if (pl.heavy) { // 熊掌印：只有呼嚕踩得動
        c.fillStyle = INK; const mx = x + w / 2, my = top + S * 0.1;
        c.beginPath(); c.ellipse(mx, my + S * 0.02, S * 0.1, S * 0.05, 0, 0, 7); c.fill();
        for (let j = -1; j <= 1; j++) { c.beginPath(); c.arc(mx + j * S * 0.1, my - S * 0.05, S * 0.03, 0, 7); c.fill(); }
      }
      this.emblem(c, pl.ch, x + w / 2 + (pl.heavy ? S * 0.32 : 0), top - S * (pl.heavy ? 0 : 0.12), S * 0.1);
    });
  }

  drawGates(c, dt) {
    this.sim.gates.forEach((g, i) => {
      const k = this.gateOpen[i]; k.target = g.open ? 1 : 0; k.step(dt);
      const [x, y, w, h, S] = this.rectS(g.x, g.y, 1, g.h);
      c.save(); c.beginPath(); c.rect(x - S * 0.2, y, w + S * 0.4, h); c.clip();
      const off = -Math.max(0, Math.min(1.05, k.value)) * h;
      c.translate(0, off);
      c.lineWidth = S * 0.07; c.strokeStyle = INK;
      for (let j = 0; j < 3; j++) { c.fillStyle = j % 2 ? WOOD_D : WOOD; c.beginPath(); c.roundRect(x + S * (0.08 + j * 0.28), y + S * 0.04, S * 0.26, h - S * 0.08, [S * 0.06, S * 0.06, S * 0.13, S * 0.13]); c.fill(); c.stroke(); }
      c.fillStyle = '#9aa3b2';
      for (const yy of [0.25, 0.75]) { c.beginPath(); c.roundRect(x + S * 0.02, y + h * yy - S * 0.08, w - S * 0.04, S * 0.16, S * 0.05); c.fill(); c.stroke(); }
      this.emblem(c, g.ch, x + w / 2, y + h * 0.5, S * 0.12);
      c.restore();
    });
  }

  drawBridges(c, dt) {
    this.sim.bridges.forEach((br, i) => {
      this.bridgeK[i] = br.on ? Math.min(1, this.bridgeK[i] + dt * 2.2) : Math.max(0, this.bridgeK[i] - dt * 3);
      const [x, y, , , S] = this.rectS(br.x, br.y, br.w, 1);
      if (this.bridgeK[i] <= 0) {
        // 虛線預告：機關打開後這裡會有橋
        c.save(); c.setLineDash([S * 0.16, S * 0.14]); c.strokeStyle = 'rgba(58,42,30,.35)'; c.lineWidth = S * 0.05;
        c.beginPath(); c.roundRect(x + S * 0.05, y, br.w * S - S * 0.1, S * 0.32, S * 0.1); c.stroke(); c.restore();
        this.emblem(c, br.ch, x + br.w * S / 2, y + S * 0.16, S * 0.09);
        return;
      }
      for (let j = 0; j < br.w; j++) {
        const kk = Math.max(0, Math.min(1, this.bridgeK[i] * (br.w + 2) / 3 - j * 0.5 * 3 / (br.w + 2) * 2)), e = Ease.outBack(kk);
        if (kk <= 0) continue;
        const px = x + j * S, py = y - (1 - e) * S * 1.5;
        c.globalAlpha = Math.min(1, kk * 3);
        c.fillStyle = j % 2 ? WOOD : '#e3ad74'; c.strokeStyle = INK; c.lineWidth = S * 0.07;
        c.beginPath(); c.roundRect(px + S * 0.02, py, S * 0.96, S * 0.32, S * 0.08); c.fill(); c.stroke();
        c.fillStyle = INK; c.beginPath(); c.arc(px + S * 0.2, py + S * 0.16, S * 0.035, 0, 7); c.arc(px + S * 0.8, py + S * 0.16, S * 0.035, 0, 7); c.fill();
        c.globalAlpha = 1;
      }
    });
  }

  // 升降台：先畫軌道（整段行程），再畫台子；台子用鐵框＋木板面，中間是頻道徽章
  drawLifts(c, dt) {
    this.sim.lifts.forEach((L, i) => {
      const k = this.liftK[i]; k.step(dt);
      const hi = Math.min(L.y, L.y - L.rise), lo = Math.max(L.y, L.y - L.rise) + 1;
      const [rx, ry, rw, rh, S] = this.rectS(L.x, hi, L.w, lo - hi);
      // 軌道加深加粗＋上下箭頭：還沒踩踏板就看得出「會動」（12/7 Gemini 審稿）
      c.save(); c.strokeStyle = 'rgba(58,42,30,.45)'; c.lineWidth = S * 0.1; c.setLineDash([S * 0.18, S * 0.12]); c.lineCap = 'round';
      for (const fx of [0.22, L.w - 0.22]) { c.beginPath(); c.moveTo(rx + fx * S, ry); c.lineTo(rx + fx * S, ry + rh); c.stroke(); }
      c.setLineDash([]); c.lineWidth = S * 0.08; c.strokeStyle = 'rgba(58,42,30,.4)'; c.lineJoin = 'round';
      const ax = rx + rw / 2, aTop = ry + S * 0.35, aBot = ry + rh - S * 0.35;
      if (aBot - aTop > S * 1.4) {
        c.beginPath(); c.moveTo(ax - S * 0.22, aTop + S * 0.22); c.lineTo(ax, aTop); c.lineTo(ax + S * 0.22, aTop + S * 0.22);
        c.moveTo(ax - S * 0.22, aBot - S * 0.22); c.lineTo(ax, aBot); c.lineTo(ax + S * 0.22, aBot - S * 0.22); c.stroke();
      }
      c.restore();
      const [x, y, w, h] = this.rectS(L.x, L.top, L.w, 1);
      const sq = k.value;
      c.save(); c.translate(x + w / 2, y); c.scale(1 / Math.sqrt(Math.max(0.5, sq)), sq); c.translate(-w / 2, 0);
      c.lineWidth = S * 0.07; c.strokeStyle = INK;
      c.fillStyle = '#9fb3c2'; c.beginPath(); c.roundRect(S * 0.04, S * 0.08, w - S * 0.08, h - S * 0.12, S * 0.14); c.fill(); c.stroke();
      c.fillStyle = WOOD; c.beginPath(); c.roundRect(0, 0, w, S * 0.3, S * 0.1); c.fill(); c.stroke();
      c.fillStyle = INK; for (const fx of [0.3, L.w - 0.3]) { c.beginPath(); c.arc(fx * S, S * 0.6, S * 0.05, 0, 7); c.fill(); }
      this.emblem(c, L.ch, w / 2, S * 0.6, S * 0.13);
      c.restore();
    });
  }

  drawSwitches(c, dt) {
    this.sim.switches.forEach((s, i) => {
      const k = this.switchK[i]; k.target = s.on ? 180 : 0; k.step(dt);
      const [x, y, , , S] = this.rectS(s.x + 0.5, s.y + 1, 0, 0);
      c.lineWidth = S * 0.07; c.strokeStyle = INK;
      c.fillStyle = WOOD_D; c.beginPath(); c.roundRect(x - S * 0.06, y - S * 0.5, S * 0.12, S * 0.5, S * 0.04); c.fill(); c.stroke();
      // 沙漏開關：碰到就翻過來、發光
      // 要踏板撐著的開關：踏板沒人踩時開關變灰，頭上顯示要哪個踏板（#28 顧問）
      const locked = !s.on && s.need && !(this.sim.channels || {})[s.need];
      c.save(); c.translate(x, y - S * 0.72); c.rotate(k.value * Math.PI / 180);
      if (locked) c.globalAlpha = 0.45;
      if (s.on) { c.fillStyle = 'rgba(255,214,107,.35)'; c.beginPath(); c.arc(0, 0, S * (0.5 + 0.05 * Math.sin(this.time * 5)), 0, 7); c.fill(); }
      c.fillStyle = PAPER; c.beginPath(); c.moveTo(-S * 0.22, -S * 0.3); c.lineTo(S * 0.22, -S * 0.3); c.lineTo(0, 0); c.lineTo(S * 0.22, S * 0.3); c.lineTo(-S * 0.22, S * 0.3); c.lineTo(0, 0); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = CH_COLOR[s.ch] || YELLOW; c.beginPath(); c.moveTo(-S * 0.13, S * 0.24); c.lineTo(S * 0.13, S * 0.24); c.lineTo(0, S * 0.08); c.closePath(); c.fill();
      c.restore();
      if (!s.on) {
        const b = Math.sin(this.time * 4) * 0.5 + 0.5;
        if (s.need) { this.emblem(c, s.need, x, y - S * (1.2 + b * 0.1), S * 0.11); if (locked) this.pawPrint(c, x, y - S * 1.62, S * 0.5); }
        else this.emblem(c, s.ch, x, y - S * (1.2 + b * 0.1), S * 0.09);
      }
    });
  }

  // 紙燈籠：竹骨、上下木蓋、流蘇；lit 0～1 決定點亮程度（暖光從裡面透出來）
  paperLantern(c, cx, cy, rw, rh, lit, sway, mark) {
    c.save(); c.translate(cx, cy - rh * 1.25); c.rotate(sway); c.translate(0, rh * 1.25);
    const lw = Math.max(1.5, rw * 0.16);
    if (lit > 0.02) {
      const g = c.createRadialGradient(0, 0, rw * 0.3, 0, 0, rw * 3.2);
      g.addColorStop(0, `rgba(255,214,107,${0.55 * lit})`); g.addColorStop(1, 'rgba(255,214,107,0)');
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, rw * 3.2, 0, 7); c.fill();
    }
    c.lineJoin = 'round'; c.lineCap = 'round';
    // 吊繩
    c.strokeStyle = INK; c.lineWidth = lw * 0.6; c.beginPath(); c.moveTo(0, -rh * 1.25); c.lineTo(0, -rh * 0.95); c.stroke();
    // 流蘇（比本體多晃一點）
    c.save(); c.translate(0, rh * 1.05); c.rotate(-sway * 1.6);
    c.lineWidth = lw * 0.6; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, rh * 0.22); c.stroke();
    c.fillStyle = lit > 0.5 ? '#e8604c' : '#c9b8a8'; c.lineWidth = lw * 0.7;
    c.beginPath(); c.moveTo(-rw * 0.16, rh * 0.22); c.lineTo(rw * 0.16, rh * 0.22); c.lineTo(rw * 0.22, rh * 0.62); c.quadraticCurveTo(0, rh * 0.7, -rw * 0.22, rh * 0.62); c.closePath(); c.fill(); c.stroke();
    c.restore();
    // 燈身：亮的時候中心透黃光
    const warm = lit > 0.02;
    if (warm) {
      const g = c.createRadialGradient(-rw * 0.15, -rh * 0.1, rw * 0.1, 0, 0, rw * 1.1);
      g.addColorStop(0, `rgb(255,${Math.round(200 + 40 * lit)},${Math.round(120 + 30 * lit)})`); g.addColorStop(0.55 + 0.25 * (1 - lit), '#ff8a5c'); g.addColorStop(1, '#e8604c');
      c.fillStyle = g;
    } else c.fillStyle = '#e6d9cb';
    c.lineWidth = lw; c.beginPath(); c.ellipse(0, 0, rw, rh, 0, 0, 7); c.fill(); c.stroke();
    // 竹骨：橫向弧線
    c.save(); c.beginPath(); c.ellipse(0, 0, rw, rh, 0, 0, 7); c.clip();
    c.strokeStyle = warm ? 'rgba(160,50,30,.45)' : 'rgba(58,42,30,.22)'; c.lineWidth = lw * 0.5;
    for (let j = -2; j <= 2; j++) { const yy = j * rh * 0.36; c.beginPath(); c.moveTo(-rw, yy); c.quadraticCurveTo(0, yy + rh * 0.16, rw, yy); c.stroke(); }
    for (const f of [-0.5, 0.5]) { c.beginPath(); c.ellipse(0, 0, rw * Math.abs(f), rh, 0, f < 0 ? Math.PI / 2 : -Math.PI / 2, f < 0 ? Math.PI * 1.5 : Math.PI / 2); c.stroke(); }
    c.restore();
    if (mark) { c.fillStyle = warm ? 'rgba(120,30,20,.75)' : 'rgba(58,42,30,.35)'; c.font = `bold ${rh * 0.8}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(mark, 0, rh * 0.04); }
    // 亮點
    c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = lw * 0.7; c.beginPath(); c.arc(0, 0, rw * 0.72, Math.PI * 1.08, Math.PI * 1.32); c.stroke();
    // 上下木蓋
    c.strokeStyle = INK; c.lineWidth = lw * 0.8; c.fillStyle = '#4a3426';
    c.beginPath(); c.roundRect(-rw * 0.55, -rh * 1.08, rw * 1.1, rh * 0.22, rh * 0.06); c.fill(); c.stroke();
    c.beginPath(); c.roundRect(-rw * 0.45, rh * 0.88, rw * 0.9, rh * 0.2, rh * 0.06); c.fill(); c.stroke();
    c.restore();
  }

  drawFlags(c, dt) {
    this.sim.flags.forEach((f, i) => {
      const k = this.flagK[i]; k.step(dt);
      const [x, y, , , S] = this.rectS(f.x + 0.5, f.y + 1, 0, 0), lit = this.sim.cpIndex >= i;
      c.lineWidth = S * 0.07; c.strokeStyle = INK; c.lineJoin = 'round';
      // 木柱＋石座＋橫臂
      c.fillStyle = WOOD_D; c.beginPath(); c.roundRect(x - S * 0.07, y - S * 1.95, S * 0.14, S * 1.95, S * 0.05); c.fill(); c.stroke();
      c.fillStyle = '#cfc2b2'; c.beginPath(); c.roundRect(x - S * 0.2, y - S * 0.16, S * 0.4, S * 0.16, S * 0.05); c.fill(); c.stroke();
      c.fillStyle = WOOD_D; c.beginPath(); c.roundRect(x - S * 0.07, y - S * 1.98, S * 0.5, S * 0.11, S * 0.05); c.fill(); c.stroke();
      // 點亮時彈一下：用彈簧的值放大
      const pop = 1 + Math.max(0, k.velocity) * 0.012, sw = Math.sin(this.time * 2 + i) * 0.07 + k.velocity * 0.012;
      this.paperLantern(c, x + S * 0.36, y - S * 1.42, S * 0.22 * pop, S * 0.27 * pop, lit ? Math.min(1, 0.6 + k.value * 0.4) : 0, sw);
    });
  }

  drawDoor(c, dt, front) {
    const d = this.sim.door; if (!d) return;
    const [x, y, w, h, S] = this.rectS(d.x, d.y, 2, 3);
    if (!front) {
      const inA = this.sim.inDoor(this.sim.players[0]), inB = this.sim.inDoor(this.sim.players[1]);
      this.doorK[0].target = inA ? 1 : 0; this.doorK[1].target = inB ? 1 : 0; this.doorK.forEach((k) => k.step(dt));
      // 門裡的暖光
      const glow = (this.doorK[0].value + this.doorK[1].value) / 2, ready = this.sim.doorReady();
      c.fillStyle = ready ? `rgba(255,225,150,${0.35 + glow * 0.5})` : 'rgba(90,70,60,.35)'; c.beginPath(); c.roundRect(x + S * 0.2, y + S * 0.4, w - S * 0.4, h - S * 0.4, [S * 0.7, S * 0.7, 0, 0]); c.fill();
      return;
    }
    c.lineWidth = S * 0.08; c.strokeStyle = INK; c.lineJoin = 'round';
    // 門柱與橫樑（紅色鳥居感但是圓潤的木頭）
    c.fillStyle = '#e8604c';
    c.beginPath(); c.roundRect(x, y + S * 0.3, S * 0.28, h - S * 0.3, S * 0.08); c.fill(); c.stroke();
    c.beginPath(); c.roundRect(x + w - S * 0.28, y + S * 0.3, S * 0.28, h - S * 0.3, S * 0.08); c.fill(); c.stroke();
    c.beginPath(); c.roundRect(x - S * 0.3, y, w + S * 0.6, S * 0.34, S * 0.14); c.fill(); c.stroke();
    // 門還沒亮：橫樑上掛著每個開關的記號，開了的會亮起來（告訴玩家還有機關沒開）
    const ready = this.sim.doorReady();
    if (!ready) {
      const sw = this.sim.switches, n = sw.length;
      sw.forEach((q, k) => {
        const ex = x + w / 2 + (k - (n - 1) / 2) * S * 0.7, ey = y - S * 0.42 + Math.sin(this.time * 3 + k) * S * 0.04;
        c.save(); c.globalAlpha = q.on ? 1 : 0.45; this.emblem(c, q.ch, ex, ey, S * 0.26); c.restore();
      });
    }
    // 兩盞小燈籠掛在橫樑下：左＝沙沙、右＝2P（呼嚕／米米／呱滴／棉棉／嘎嘎），誰進門誰的亮（進門時晃一下）
    const p2 = { hulu: '呼', mimi: '米', guadi: '呱', mianmian: '棉', gaga: '嘎', shaishai: '曬' }[this.sim.players[1].d.id] || '呼';
    for (let i = 0; i < 2; i++) {
      const K = this.doorK[i], k = K.value, lx = x + (i ? w + S * 0.12 : -S * 0.12);
      const sw = Math.sin(this.time * 2.2 + i * 1.7) * 0.05 + K.velocity * 0.02 * (i ? -1 : 1);
      this.paperLantern(c, lx, y + S * 0.82, S * 0.17, S * 0.21, k > 0.05 ? k : 0, sw, i ? p2 : '沙');
    }
    // 中間大燈籠：兩人都進來就亮，外圈是倒數
    const both = this.doorK[0].value * this.doorK[1].value, cx2 = x + w / 2, cy2 = y + S * 0.95;
    this.paperLantern(c, cx2, cy2, S * 0.3, S * 0.36, ready ? Math.max(0.25, both) : both * 0.6, Math.sin(this.time * 1.6) * 0.04, '金');
    if (this.sim.doorTimer > 0) {
      c.strokeStyle = YELLOW; c.lineWidth = S * 0.1; c.lineCap = 'round'; c.beginPath(); c.arc(cx2, cy2, S * 0.56, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * this.sim.doorTimer / this.sim.T.doorTicks); c.stroke();
    }
  }

  drawPickups(c, dt) {
    const sim = this.sim, t = this.time;
    for (const g of sim.golds) {
      if (g.got) continue;
      const [x, y, , , S] = this.rectS(g.x + 0.5, g.y + 0.5 + Math.sin(t * 3 + g.x) * 0.06, 0, 0);
      c.lineWidth = S * 0.05; c.strokeStyle = INK; c.fillStyle = YELLOW;
      const sq = 1 + Math.sin(t * 5 + g.x * 1.3) * 0.08;
      for (const [dx, dy, r] of [[-0.11, 0.06, 0.12], [0.11, 0.07, 0.11], [0, -0.09, 0.13]]) { c.beginPath(); c.ellipse(x + dx * S, y + dy * S, r * S * sq, r * S / sq, 0, 0, 7); c.fill(); c.stroke(); }
      c.fillStyle = '#fff'; c.beginPath(); c.arc(x - 0.04 * S, y - 0.13 * S, 0.035 * S, 0, 7); c.fill();
    }
    sim.bottles.forEach((b, i) => {
      if (b.got) return;
      const bob = Math.sin(t * 2.4 + i) * 0.08;
      const [x, y, , , S] = this.rectS(b.x + 0.5, b.y + 0.55 + bob, 0, 0);
      // 光暈
      c.fillStyle = 'rgba(255,248,214,.7)'; c.beginPath(); c.arc(x, y, S * (0.62 + 0.05 * Math.sin(t * 4)), 0, 7); c.fill();
      c.fillStyle = 'rgba(255,200,60,.35)'; c.beginPath(); c.arc(x, y, S * (0.46 + 0.04 * Math.sin(t * 4 + 1)), 0, 7); c.fill();
      c.save(); c.translate(x, y); c.rotate(Math.sin(t * 1.8 + i) * 0.12);
      c.lineWidth = S * 0.065; c.strokeStyle = INK;
      c.fillStyle = 'rgba(220,240,255,.95)'; c.beginPath(); c.roundRect(-S * 0.24, -S * 0.2, S * 0.48, S * 0.52, S * 0.16); c.fill(); c.stroke();
      c.fillStyle = YELLOW; c.beginPath(); c.roundRect(-S * 0.2, S * 0.04, S * 0.4, S * 0.24, [S * 0.02, S * 0.02, S * 0.12, S * 0.12]); c.fill();
      c.beginPath(); c.roundRect(-S * 0.24, -S * 0.2, S * 0.48, S * 0.52, S * 0.16); c.stroke();
      c.fillStyle = WOOD; c.beginPath(); c.roundRect(-S * 0.11, -S * 0.36, S * 0.22, S * 0.18, S * 0.05); c.fill(); c.stroke();
      c.fillStyle = '#fff'; c.beginPath(); c.roundRect(-S * 0.15, -S * 0.12, S * 0.07, S * 0.2, S * 0.03); c.fill();
      c.restore();
      if (Math.sin(t * 3 + i * 2) > 0.95) this.parts.push({ k: 'spark', x: b.x + 0.5 + (Math.random() - 0.5) * 0.6, y: b.y + 0.4 + (Math.random() - 0.5) * 0.6, vx: 0, vy: -0.6, r: 0.08, t: 0, dur: 0.5, col: '#ffffff' });
    });
  }

  drawCrate(c, k) {
    const [x, y, w, h, S] = this.rectS(k.x - 0.5, k.y - 1, 1, 1);
    c.lineWidth = S * 0.07; c.strokeStyle = INK; c.fillStyle = WOOD;
    c.beginPath(); c.roundRect(x + S * 0.03, y + S * 0.03, w - S * 0.06, h - S * 0.06, S * 0.12); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(x + S * 0.2, y + S * 0.2); c.lineTo(x + w - S * 0.2, y + h - S * 0.2); c.moveTo(x + w - S * 0.2, y + S * 0.2); c.lineTo(x + S * 0.2, y + h - S * 0.2); c.stroke();
  }

  // 熊掌印（呼嚕站的位置／只有呼嚕踩得動）
  pawPrint(c, x, y, size, color = INK) {
    c.fillStyle = color;
    c.beginPath(); c.ellipse(x, y + size * 0.08, size * 0.22, size * 0.15, 0, 0, 7); c.fill();
    for (let j = -1; j <= 1; j++) { c.beginPath(); c.arc(x + j * size * 0.2, y - size * 0.14 - (j === 0 ? size * 0.04 : 0), size * 0.075, 0, 7); c.fill(); }
  }
  // 地上的引導記號（#28 顧問）：paw＝呼嚕站這裡、throw＝站這裡往上丟、secret＝左邊有秘密房間
  drawMarks(c) {
    const pulse = Math.sin(this.time * 3) * 0.5 + 0.5;
    for (const m of this.level.marks || []) {
      const [x, y, , , S] = this.rectS(m.x + 0.5, m.y + 1, 0, 0);
      c.save();
      if (m.kind === 'paw' || m.kind === 'throw') {
        c.globalAlpha = 0.55 + pulse * 0.25;
        c.fillStyle = 'rgba(255,214,107,.55)'; c.beginPath(); c.ellipse(x, y - S * 0.04, S * 0.62, S * 0.14, 0, 0, 7); c.fill();
        c.save(); c.translate(x, y - S * 0.06); c.scale(1, 0.45); this.pawPrint(c, 0, 0, S * 0.9, WOOD_D); c.restore();
        if (m.kind === 'throw') { // 往上的虛線箭頭
          c.strokeStyle = WOOD_D; c.lineWidth = S * 0.09; c.lineCap = 'round'; c.setLineDash([S * 0.18, S * 0.16]);
          const top = y - S * (2.6 + pulse * 0.2);
          c.beginPath(); c.moveTo(x, y - S * 0.5); c.lineTo(x, top); c.stroke(); c.setLineDash([]);
          c.beginPath(); c.moveTo(x - S * 0.28, top + S * 0.3); c.lineTo(x, top); c.lineTo(x + S * 0.28, top + S * 0.3); c.stroke();
        }
      } else if (m.kind === 'secret') { // 往左的小箭頭＋金沙瓶剪影
        c.globalAlpha = 0.7 + pulse * 0.3;
        const ax = x - pulse * S * 0.15, ay = y - S * 0.55;
        c.fillStyle = YELLOW; c.strokeStyle = INK; c.lineWidth = S * 0.06; c.lineJoin = 'round';
        c.beginPath(); c.moveTo(ax - S * 0.45, ay); c.lineTo(ax - S * 0.05, ay - S * 0.3); c.lineTo(ax - S * 0.05, ay - S * 0.12); c.lineTo(ax + S * 0.4, ay - S * 0.12);
        c.lineTo(ax + S * 0.4, ay + S * 0.12); c.lineTo(ax - S * 0.05, ay + S * 0.12); c.lineTo(ax - S * 0.05, ay + S * 0.3); c.closePath(); c.fill(); c.stroke();
        c.fillStyle = PAPER; c.beginPath(); c.roundRect(ax - S * 0.1, ay - S * 0.95, S * 0.3, S * 0.4, S * 0.08); c.fill(); c.stroke();
        c.fillStyle = YELLOW; c.fillRect(ax - S * 0.05, ay - S * 0.75, S * 0.2, S * 0.15);
      }
      c.restore();
    }
  }

  // 教學木牌：鍵位圖示直接畫在場景裡
  drawSigns(c) {
    // 小舖關有工作站名牌和箭頭指示，看板就不放了（畫面太擠、字太小）
    if (this.sim.shop) return;
    for (const s of this.level.signs || []) {
      const [x, y, , , S] = this.rectS(s.x + 0.5, s.y + 1, 0, 0);
      const lines = SIGN_TEXT[s.text] || [[s.text]];
      // 看板字放大 1.2 倍（12/7 Gemini 審稿），寬度跟著最長那行
      c.font = `800 ${S * 0.36}px ${FONT}`;
      const bw = Math.max(S * 3.9, ...lines.map((ln) => ln.reduce((a, p) => a + c.measureText(p.startsWith('[') ? p.slice(1, -1) + '  ' : p).width + S * 0.1, 0) + S * 0.5)), bh = S * (0.4 + lines.length * 0.6), top = y - S * 1.05 - bh;
      c.lineWidth = S * 0.07; c.strokeStyle = INK;
      c.fillStyle = WOOD_D; c.beginPath(); c.roundRect(x - S * 0.07, top + bh - 4, S * 0.14, y - top - bh + 4, S * 0.04); c.fill(); c.stroke();
      c.fillStyle = '#f4d7a8'; c.beginPath(); c.roundRect(x - bw / 2, top, bw, bh, S * 0.16); c.fill(); c.stroke();
      lines.forEach((ln, j) => this.signLine(c, ln, x, top + S * (0.5 + j * 0.6), S));
    }
  }
  signLine(c, parts, cx, cy, S) {
    c.font = `800 ${S * 0.36}px ${FONT}`; c.textBaseline = 'middle';
    const items = parts.map((p) => (p.startsWith('[') ? { key: p.slice(1, -1), w: Math.max(S * 0.5, c.measureText(p.slice(1, -1)).width + S * 0.24) } : { txt: p, w: c.measureText(p).width }));
    const gap = S * 0.08, total = items.reduce((a, it) => a + it.w + gap, -gap);
    let x = cx - total / 2;
    for (const it of items) {
      if (it.key) {
        c.fillStyle = PAPER; c.strokeStyle = INK; c.lineWidth = S * 0.045;
        c.beginPath(); c.roundRect(x, cy - S * 0.24, it.w, S * 0.48, S * 0.09); c.fill(); c.stroke();
        c.fillStyle = INK; c.textAlign = 'center'; c.fillText(it.key, x + it.w / 2, cy + S * 0.01);
      } else { c.fillStyle = INK; c.textAlign = 'left'; c.fillText(it.txt, x, cy + S * 0.01); }
      x += it.w + gap;
    }
    c.textAlign = 'left';
  }

  // ---------- 水（第三世界）：畫在角色前面，浮在水裡的呱滴只露出上半身 ----------
  // 上升氣流（'u'）：淡淡的薄荷色光柱，裡面一條條白色的風往上捲
  drawWind(c, dt) {
    const sim = this.sim;
    if (!this.windSpans) {
      this.windSpans = [];
      for (let r = 0; r < sim.rows; r++) for (let c0 = 0; c0 < sim.cols; c0++) {
        if (sim.tileAt(c0, r) !== 'u' || sim.tileAt(c0 - 1, r) === 'u' || sim.tileAt(c0, r - 1) === 'u') continue;
        let c1 = c0; while (sim.tileAt(c1 + 1, r) === 'u') c1++;
        let r1 = r; while (sim.tileAt(c0, r1 + 1) === 'u') r1++;
        this.windSpans.push({ r, r1, c0, c1: c1 + 1 });
      }
    }
    if (!this.windSpans.length) return;
    const S = this.cam.s.value, t = this.time;
    for (const w of this.windSpans) {
      const [x0, y0] = this.toScreen(w.c0, w.r), [x1, y1] = this.toScreen(w.c1, w.r1 + 1);
      c.save();
      const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, 'rgba(190, 240, 220, 0)'); g.addColorStop(0.25, 'rgba(170, 236, 214, .42)'); g.addColorStop(1, 'rgba(150, 226, 204, .58)');
      c.fillStyle = g; c.beginPath(); c.roundRect(x0 + S * 0.08, y0, x1 - x0 - S * 0.16, y1 - y0, S * 0.4); c.fill();
      c.beginPath(); c.rect(x0, y0, x1 - x0, y1 - y0); c.clip();
      // 風線：每條從下往上跑，左右輕輕擺，越往上越淡
      c.lineCap = 'round'; c.lineWidth = S * 0.07;
      const n = Math.max(2, Math.round((w.c1 - w.c0) * 1.6)), hh = w.r1 + 1 - w.r;
      for (let k = 0; k < n * 3; k++) {
        const lane = (k % n + 0.5) / n, ph = (k * 0.37) % 1, u = 1 - ((t * 0.55 + ph) % 1);
        const yy = w.r + u * hh, xx = w.c0 + lane * (w.c1 - w.c0) + 0.12 * Math.sin(t * 3 + k);
        const [sx, sy] = this.toScreen(xx, yy);
        c.strokeStyle = `rgba(255,255,255,${(0.25 + 0.6 * u).toFixed(2)})`;
        c.beginPath(); c.moveTo(sx, sy + S * 0.5); c.quadraticCurveTo(sx + S * 0.14, sy + S * 0.2, sx, sy); c.stroke();
      }
      c.restore();
      // 底部的小旋風記號：一看就知道這裡會往上吹
      const [bx, by] = this.toScreen((w.c0 + w.c1) / 2, w.r1 + 1);
      c.strokeStyle = 'rgba(255,255,255,.95)'; c.lineWidth = S * 0.08; c.lineCap = 'round';
      for (let k = 0; k < 2; k++) { const r0 = S * (0.18 + k * 0.14); c.beginPath(); c.arc(bx, by - S * 0.25, r0, t * 4 + k * 2, t * 4 + k * 2 + 4.2); c.stroke(); }
    }
  }

  drawWater(c, dt) {
    const sim = this.sim;
    if (!this.waterSpans) {
      this.waterSpans = [];
      for (let r = 0; r < sim.rows; r++) for (let c0 = 0; c0 < sim.cols; c0++) {
        if (sim.tileAt(c0, r) !== '~' || sim.tileAt(c0 - 1, r) === '~' || sim.tileAt(c0, r - 1) === '~') continue;
        let c1 = c0; while (sim.tileAt(c1 + 1, r) === '~') c1++;
        // 往下延伸到整段都不是水為止（池子是一整塊，避免一列一列接出縫）
        let r1 = r; for (;;) { let all = true; for (let k = c0; k <= c1; k++) if (sim.tileAt(k, r1 + 1) !== '~') { all = false; break; } if (!all) break; r1++; }
        this.waterSpans.push({ r, r1, c0, c1: c1 + 1, top: true });
      }
    }
    if (!this.waterSpans.length) return;
    const S = this.cam.s.value, t = this.time;
    for (const w of this.waterSpans) {
      const [x0, y0] = this.toScreen(w.c0, w.r), [x1, y1] = this.toScreen(w.c1, w.r1 + 1);
      c.save();
      const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, 'rgba(130, 208, 228, .6)'); g.addColorStop(1, 'rgba(70, 150, 196, .82)');
      c.fillStyle = g;
      c.beginPath();
      if (w.top) {
        // 水面：慢慢起伏的波浪
        c.moveTo(x0, y1);
        for (let x = x0; x <= x1 + 0.5; x += S * 0.25) c.lineTo(Math.min(x, x1), y0 + S * 0.06 * Math.sin((x - x0) / S * 2.2 + t * 2.4));
        c.lineTo(x1, y1);
      } else c.rect(x0, y0 - 1, x1 - x0, y1 - y0 + 1);
      c.closePath(); c.fill();
      if (w.top) {
        c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = S * 0.06; c.lineCap = 'round';
        c.beginPath();
        for (let x = x0; x <= x1 + 0.5; x += S * 0.25) { const xx = Math.min(x, x1), yy = y0 + S * 0.06 * Math.sin((x - x0) / S * 2.2 + t * 2.4); x === x0 ? c.moveTo(xx, yy) : c.lineTo(xx, yy); }
        c.stroke();
        // 荷葉：固定位置（依欄位），隨水面輕輕晃
        for (let col = w.c0; col < w.c1; col++) {
          if (((col * 7 + w.r * 3) % 5) !== 1) continue;
          const [lx, ly] = this.toScreen(col + 0.5, w.r), bob = Math.sin(t * 2 + col) * S * 0.03;
          c.fillStyle = '#8fd08a'; c.strokeStyle = INK; c.lineWidth = S * 0.04;
          c.beginPath(); c.ellipse(lx, ly + bob, S * 0.36, S * 0.11, 0, 0.25, Math.PI * 2 - 0.05); c.lineTo(lx, ly + bob); c.closePath(); c.fill(); c.stroke();
          if (col % 3 === 0) { c.fillStyle = '#f7b8c8'; c.beginPath(); c.ellipse(lx + S * 0.12, ly + bob - S * 0.12, S * 0.09, S * 0.14, 0.3, 0, 7); c.fill(); c.stroke(); }
        }
      }
      c.restore();
    }
    // 水波紋
    const rp = this.ripples || [];
    for (let i = rp.length - 1; i >= 0; i--) {
      const r = rp[i]; r.t += dt; if (r.t > 0.9) { rp.splice(i, 1); continue; }
      const [rx, ry] = this.toScreen(r.x, r.y), k = r.t / 0.9;
      c.strokeStyle = `rgba(255,255,255,${0.9 * (1 - k)})`; c.lineWidth = S * 0.05;
      c.beginPath(); c.ellipse(rx, ry, S * (0.3 + k * 1.2), S * (0.08 + k * 0.2), 0, 0, 7); c.stroke();
    }
  }

  // 呱滴的舌頭：0.12 秒伸出去、0.16 秒捲回來；粉紅色、圓頭
  drawTongues(c, dt) {
    for (let i = 0; i < 2; i++) {
      const f = this.fx[i], tg = f.tongue; if (!tg) continue;
      tg.t += dt; const T1 = 0.12, T2 = 0.28;
      if (tg.t > T2 && !(tg.hit === 'partner' && this.sim.players[1 - i].pull > 0 && tg.t < 1)) { f.tongue = null; continue; }
      const p = this.sim.players[i], k = tg.t < T1 ? Ease.outCubic(tg.t / T1) : 1 - Ease.inCubic((tg.t - T1) / (T2 - T1));
      const mx = p.x + p.face * p.w * 0.32, my = p.y - p.h * 0.62;
      // 黏到夥伴：捲回來時舌頭尖跟著被拉的人走
      const q = this.sim.players[1 - i], hx = tg.hit === 'partner' && tg.t >= T1 ? q.x : tg.x, hy = tg.hit === 'partner' && tg.t >= T1 ? q.y - q.h * 0.5 : tg.y;
      const ex = tg.hit === 'partner' && tg.t >= T1 ? hx : mx + (hx - mx) * k, ey = tg.hit === 'partner' && tg.t >= T1 ? hy : my + (hy - my) * k;
      const [ax, ay] = this.toScreen(mx, my), [bx, by] = this.toScreen(ex, ey), S = this.cam.s.value;
      c.save(); c.lineCap = 'round';
      c.strokeStyle = INK; c.lineWidth = S * 0.2; c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke();
      c.strokeStyle = '#f48aa6'; c.lineWidth = S * 0.12; c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke();
      c.fillStyle = '#f48aa6'; c.strokeStyle = INK; c.lineWidth = S * 0.04; c.beginPath(); c.arc(bx, by, S * 0.13, 0, 7); c.fill(); c.stroke();
      c.restore();
    }
  }

  // ---------- 角色 ----------
  rigReady(id) { const r = this.rigs[id]; return r && r.parts.every((p) => this.art[p.img]) ? r : null; }

  drawPlayer(c, i, dt, ui) {
    const sim = this.sim, p = sim.players[i], f = this.fx[i], id = p.d.id;
    f.sq.step(dt); f.tilt.step(dt); f.tilt.target = 0; f.poseT -= dt; f.bubbleWob.step(dt); f.laughT = Math.max(0, f.laughT - dt);
    f.flip.target = p.face; f.flip.step(dt);
    // 嘎嘎滑翔：身體往前傾，偶爾掉一點白色羽毛
    if (p.glide && !p.grounded && p.state === 'play') { f.tilt.target = 9 * p.face; if (Math.random() < dt * 6) this.parts.push({ k: 'spark', x: p.x - p.face * 0.3, y: p.y - p.h * 0.4, vx: -p.face * 1.5, vy: 0.6, r: 0.07, t: 0, dur: 0.6, col: '#ffffff' }); }
    if (p.state === 'gone') return;
    const moving = p.grounded && (Math.abs(p.vx) > 0.5 || p.spin);
    // 在滾輪裡原地跑：腳步比平常快
    if (moving) f.walk += dt * (p.spin ? 22 : 7 + Math.abs(p.vx) * 1.4); else f.walk = 0;
    // 姿勢
    let pose = 'idle';
    const q = sim.players[1 - i];
    if (sim.cleared || (sim.inDoor(p) && sim.inDoor(q))) pose = 'win';
    else if (p.state === 'bubble') pose = 'bubble';
    else if (p.carried) pose = 'carried';
    else if (p.carrying) pose = f.poseT > 0 && f.pose === 'throw' ? 'throw' : 'carry';
    else if (f.poseT > 0 && f.pose === 'throw') pose = 'throw';
    else if (p.roll > 0) pose = 'roll';
    else if (f.poseT > 0 && (f.pose === 'strain' || f.pose === 'push' || f.pose === 'dig')) pose = f.pose;
    else if (p.spin) pose = 'run';
    else if (!p.grounded) pose = p.vy < 0 ? 'up' : 'down';
    else if (moving) pose = 'run';
    else if (sim.inDoor(p)) pose = 'wait';
    if (pose === 'roll') f.spin += dt * 22 * p.face; else f.spin = 0;
    const H = this.heights[id] || 1.1, S = this.cam.s.value;
    let [sx, sy] = this.toScreen(p.x, p.y);
    const hpx = H * S;
    const breathe = pose === 'idle' || pose === 'wait' ? Math.sin(this.time * 3 + i) * 0.02 : 0;
    const hop = moving ? Math.abs(Math.sin(f.walk)) * S * 0.08 : 0;
    // 影子（站在地上才畫）
    if (p.state === 'play' && !p.carried) {
      const gy = this.groundBelow(p);
      if (gy !== null) { const [, gsy] = this.toScreen(p.x, gy), dist = gy - p.y, k = Math.max(0.3, 1 - dist / 6); c.fillStyle = 'rgba(58,42,30,.2)'; c.beginPath(); c.ellipse(sx, gsy, p.w * S * 0.6 * k, S * 0.1 * k, 0, 0, 7); c.fill(); }
    }
    c.save();
    if (pose === 'bubble') {
      const r = S * (0.95 + 0.06 * Math.sin(this.time * 4)), wob = f.bubbleWob.value;
      // 呼嚕太重：泡泡被撐成扁扁的橢圓，一直往下沉一點又被拉回來
      const heavy = p.d.heavy, sag = heavy ? (0.5 + 0.5 * Math.sin(this.time * 3)) * S * 0.35 : 0;
      sy -= p.h * S * 0.5 - S * 0.2 - sag;
      c.translate(sx, sy);
      c.save(); c.scale(1 / Math.sqrt(wob) * (heavy ? 1.2 : 1), wob * (heavy ? 0.86 : 1));
      c.fillStyle = 'rgba(190,232,255,.35)'; c.strokeStyle = '#ffffff'; c.lineWidth = S * 0.1;
      c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); c.stroke();
      c.strokeStyle = INK; c.lineWidth = S * 0.05; c.stroke();
      c.restore();
      c.translate(0, S * 0.45); c.scale(0.7, 0.7); c.rotate(Math.sin(this.time * 2) * 0.2);
    } else {
      c.translate(sx, sy - hop);
      const sqv = f.sq.value + breathe, sxs = 1 / Math.sqrt(Math.max(0.35, sqv));
      let rot = f.tilt.value * Math.PI / 180 + (moving ? Math.sin(f.walk) * 0.05 : 0);
      if (pose === 'roll') { c.translate(0, -hpx * 0.4); c.rotate(f.spin); c.translate(0, hpx * 0.4); }
      // 曬曬黏在牆上：立繪本來就是站著的，只要以身體中心往牆那邊靠 12 度、貼住牆；往上爬時身體左右扭
      f.wall.target = p.cling ? 12 * p.cling : 0; f.wall.step(dt);
      if (Math.abs(f.wall.value) > 0.5) {
        const climbing = p.cling && p.vy < -0.1, wig = climbing ? Math.sin(this.time * 16) * 0.1 : 0;
        c.translate(0, -p.h * S * 0.5); c.rotate(f.wall.value * Math.PI / 180 + wig); c.translate(0, p.h * S * 0.5);
      }
      c.rotate(rot);
      c.scale(sxs, sqv);
    }
    c.scale(f.flip.value, 1);
    const rig = this.rigReady(id), spr = !rig && this.art[id + '_stand'];
    if (rig) this.drawRig(c, rig, f, pose, moving, hpx, dt, i);
    else if (spr) {
      // 沒有紙偶零件的朋友（呱滴）：直接用官方立繪整張畫，靠彈簧壓扁伸長做動作（不分件、不變形臉）
      const key = pose === 'win' || f.laughT > 0 ? 'laugh' : pose === 'bubble' || pose === 'carried' ? 'surprised' : 'stand';
      const img = this.art[id + '_' + key] || spr, w = hpx * img.width / img.height;
      c.drawImage(img, -w / 2, -hpx, w, hpx);
    } else { c.fillStyle = i ? '#3b3533' : '#cfd2d9'; c.strokeStyle = INK; c.lineWidth = 4; c.beginPath(); c.roundRect(-p.w * S / 2, -p.h * S, p.w * S, p.h * S, S * 0.3); c.fill(); c.stroke(); }
    c.restore();
    // 1P／2P 名牌：開場時、兩人疊在一起或抱著時出現，雙人同一台螢幕一眼認得自己
    const near = Math.abs(p.x - q.x) < 1.2 && Math.abs(p.y - q.y) < 2.2;
    const tagOn = !ui.solo && p.state === 'play' && (this.hud.banner < 3.5 || near);
    f.tag.target = tagOn ? 1 : 0; f.tag.step(dt);
    if (f.tag.value > 0.02) {
      // 兩人疊在一起時名牌左右分開（1P 左、2P 右），放在兩人最高的頭頂上方，才不會蓋到彼此
      const Hq = this.heights[q.d.id] || 1.1, top = near ? Math.min(p.y - H, q.y - Hq) : p.y - H;
      const [tx, ty] = this.toScreen(p.x + (near ? (i ? 0.75 : -0.75) : 0), top - 0.3);
      const k = Math.max(0, f.tag.value);
      c.save(); c.translate(tx, ty - 16); c.scale(k, k);
      pill(c, -24, -16, 48, 30, i ? MINT : YELLOW);
      c.fillStyle = INK; c.beginPath(); c.moveTo(-7, 14); c.lineTo(7, 14); c.lineTo(0, 23); c.closePath(); c.fill();
      c.font = `900 18px ${FONT}`; c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(i ? '2P' : '1P', 0, 0);
      c.restore();
    }
    // 單人模式：目前操作的角色頭上有小箭頭；連線時：自己的角色頭上有小箭頭
    if (((ui.solo && ui.active === i) || ui.you === i) && p.state === 'play') {
      const [ax, ay] = this.toScreen(p.x, p.y - H - 0.35 + Math.sin(this.time * 5) * 0.06);
      c.fillStyle = i ? MINT : YELLOW; c.strokeStyle = INK; c.lineWidth = 3;
      c.beginPath(); c.moveTo(ax - 9, ay - 12); c.lineTo(ax + 9, ay - 12); c.lineTo(ax, ay); c.closePath(); c.fill(); c.stroke();
    }
  }

  groundBelow(p) {
    const sim = this.sim, c = Math.floor(p.x);
    for (let r = Math.floor(p.y - 0.01); r < sim.rows; r++) {
      if (r < 0) continue;
      const t = sim.tileAt(c, r);
      if ((t === '#' || t === 'x' || t === '-' || t === 's' || t === 'w' || t === 'i') && r >= p.y - 0.01) return r;
    }
    return null;
  }

  rigPose(i, f, pose, moving) {
    const t = this.time, wk = f.walk, T = {};
    const set = (k, r, y = 0) => { T[k] = { r, y }; };
    set('head', Math.sin(t * 2.2 + i) * 3); set('body', 0);
    set('tail', Math.sin(t * 2.6 + i) * 7);
    set('arm_l', Math.sin(t * 3.2) * 4); set('arm_r', -Math.sin(t * 3.2) * 4);
    set('foot_l', 0); set('foot_r', 0);
    if (pose === 'run') {
      const sw = Math.sin(wk);
      set('foot_l', 0, -Math.max(0, sw) * 0.06); set('foot_r', 0, -Math.max(0, -sw) * 0.06);
      set('arm_l', sw * 30); set('arm_r', sw * 30); set('tail', Math.sin(wk * 2) * 12); set('head', sw * 4);
    }
    if (pose === 'up') { set('foot_l', -10, -0.04); set('foot_r', 10, -0.04); set('arm_l', 120); set('arm_r', -120); set('tail', -20); }
    if (pose === 'down') { set('foot_l', 8, 0.01); set('foot_r', -8, 0.01); set('arm_l', 70 + Math.sin(t * 18) * 15); set('arm_r', -70 - Math.sin(t * 18) * 15); set('tail', 10); }
    if (pose === 'carry') { set('arm_l', 165); set('arm_r', -165); set('head', -4); }
    if (pose === 'throw') { set('arm_l', 110); set('arm_r', 60); set('head', 6); }
    if (pose === 'carried') { set('arm_l', 140 + Math.sin(t * 6) * 10); set('arm_r', -140 - Math.sin(t * 6) * 10); set('foot_l', 15, 0.02); set('foot_r', -15, 0.02); set('tail', Math.sin(t * 8) * 18); }
    if (pose === 'roll') { set('arm_l', 60); set('arm_r', -60); set('tail', -30); }
    if (pose === 'strain' || pose === 'push') { set('arm_l', 95 + Math.sin(t * 30) * 5); set('arm_r', 85); set('head', 8); }
    if (pose === 'dig') { const d = Math.sin(t * 40) * 25; set('arm_l', 70 + d); set('arm_r', 70 - d); set('head', 10); }
    if (pose === 'bubble') { set('arm_l', 120 + Math.sin(t * 5) * 20); set('arm_r', -120 - Math.sin(t * 5) * 20); }
    if (pose === 'wait') { set('arm_r', -150 + Math.sin(t * 8) * 25); }
    if (pose === 'win') { const wv = Math.sin(t * 7 + i) * 14; set('arm_l', 150 + wv); set('arm_r', -150 + wv); set('head', Math.sin(t * 3.5) * 6); set('tail', Math.sin(t * 5) * 16); }
    return T;
  }

  faceFor(pose) {
    if (pose === 'win' || pose === 'carried' || pose === 'wait') return 'win';
    if (pose === 'bubble' || pose === 'down' && false) return 'hurt';
    if (pose === 'strain' || pose === 'push' || pose === 'throw' || pose === 'roll' || pose === 'dig') return 'attack';
    return null;
  }

  drawRig(c, rig, f, pose, moving, h, dt, i) {
    if (!f.bones) { f.bones = {}; for (const p of rig.parts) f.bones[p.part] = { r: new Spring(0, 300, 15), y: new Spring(0, 420, 20) }; }
    const T = this.rigPose(i, f, pose, moving);
    for (const p of rig.parts) { const b = f.bones[p.part], g = T[p.part] || { r: 0, y: 0 }; b.r.target = g.r; b.y.target = g.y; b.r.step(dt); b.y.step(dt); }
    const faceKey = f.laughT > 0 && pose !== 'bubble' ? 'win' : this.faceFor(pose), faceImg = faceKey && rig.faces ? this.art[rig.faces[faceKey]] : null;
    c.save();
    if (rig.mirror) c.scale(-1, 1);
    for (const p of rig.parts) {
      const b = f.bones[p.part], face = p.part === 'head' ? faceImg : null;
      const img = face || this.art[p.img], pw = p.w * h, ph = face ? pw * img.height / img.width : p.h * h;
      c.save(); c.translate(p.x * h, (p.y + b.y.value) * h); c.rotate((p.rot + b.r.value) * Math.PI / 180);
      c.drawImage(img, -p.pivot[0] * pw, -p.pivot[1] * ph, pw, ph); c.restore();
    }
    c.restore();
  }

  // ---------- 粒子與文字 ----------
  drawParts(c, dt) {
    const S = this.cam.s.value;
    this.parts = this.parts.filter((p) => (p.t += dt) < p.dur);
    for (const p of this.parts) {
      const k = p.t / p.dur;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.k === 'dust') { p.vx *= Math.pow(0.02, dt); p.vy *= Math.pow(0.05, dt); }
      if (p.k === 'spark') { p.vx *= Math.pow(0.05, dt); p.vy = p.vy * Math.pow(0.05, dt) + 2 * dt; }
      if (p.k === 'rock') { p.vy += 30 * dt; p.rot += dt * 8; }
      const [x, y] = this.toScreen(p.x, p.y);
      if (p.k === 'dust') { c.fillStyle = `rgba(243,220,174,${0.9 * (1 - k)})`; c.beginPath(); c.arc(x, y, p.r * S * (0.6 + Ease.outCubic(k) * 0.8), 0, 7); c.fill(); }
      else if (p.k === 'spark') { this.drawStar(c, x, y, p.r * S * (1 - Ease.inCubic(k)), p.col); }
      else if (p.k === 'rock') { c.save(); c.translate(x, y); c.rotate(p.rot); c.fillStyle = '#e8c48a'; c.strokeStyle = INK; c.lineWidth = 3; c.beginPath(); c.roundRect(-p.r * S, -p.r * S, p.r * S * 2, p.r * S * 2, 4); c.fill(); c.stroke(); c.restore(); }
    }
  }
  drawStar(c, x, y, r, col) {
    if (r <= 0.5) return;
    c.fillStyle = col; c.strokeStyle = INK; c.lineWidth = Math.max(1.5, r * 0.25);
    c.beginPath();
    for (let j = 0; j < 8; j++) { const a = j / 8 * Math.PI * 2 - Math.PI / 2, rr = j % 2 ? r * 0.42 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    c.closePath(); c.fill(); c.stroke();
  }
  drawTexts(c, dt) {
    this.texts = this.texts.filter((t) => (t.t += dt) < t.dur);
    for (const t of this.texts) {
      const k = t.t / t.dur, [x, y] = this.toScreen(t.x, t.y - Ease.outCubic(k) * 0.8), sc = Ease.outBack(Math.min(1, k * 4));
      c.save(); c.translate(x, y); c.scale(sc, sc); c.globalAlpha = 1 - Ease.inCubic(Math.max(0, (k - 0.6) / 0.4));
      outlined(c, t.txt, 0, 0, (t.big ? 34 : 26) * (this.ts || 1), t.big ? YELLOW : PAPER, 'center');
      c.restore();
    }
  }

  // ---------- HUD ----------
  drawHud(c, dt, ui) {
    const sim = this.sim, h = this.hud;
    h.gold.step(dt); h.bottles.forEach((s, i) => { s.target = i < sim.bottleCount ? 1 : 0; s.step(dt); });
    // 收集物飛向 HUD
    this.flyers = this.flyers.filter((f) => {
      f.t += dt; const k = Math.min(1, f.t / 0.55), [sx0, sy0] = this.toScreen(f.x, f.y);
      const tx = f.kind === 'gold' ? 54 : VW - 210 + f.slot * 64, ty = f.kind === 'gold' ? 50 : 52;
      const e = Ease.inOutCubic(k), x = sx0 + (tx - sx0) * e, y = sy0 + (ty - sy0) * e - Math.sin(k * Math.PI) * 80;
      if (f.kind === 'gold') this.drawStar(c, x, y, 10, YELLOW); else this.drawStar(c, x, y, 16, YELLOW);
      if (k >= 1) { if (f.kind === 'gold') { h.gold.value = 1.4; h.gold.kick(3); } return false; }
      return true;
    });
    if (this.shopV) this.shopV.drawHud(c, dt);
    // 左上：金沙（小舖關改成訂單票與倒數，畫在 ShopView）
    if (!this.shopV) {
    c.save(); c.translate(40, 22);
    pill(c, 0, 0, 188, 56);
    c.save(); c.translate(32, 28); c.scale(h.gold.value, h.gold.value);
    c.fillStyle = YELLOW; c.strokeStyle = INK; c.lineWidth = 3;
    for (const [dx, dy, r] of [[-7, 4, 8], [7, 5, 7.5], [0, -6, 8.5]]) { c.beginPath(); c.arc(dx, dy, r, 0, 7); c.fill(); c.stroke(); }
    c.restore();
    outlined(c, String(sim.goldCount), 62, 29, 30, PAPER, 'left');
    c.font = `900 20px ${FONT}`; c.fillStyle = '#9b7f66'; c.textAlign = 'left'; c.textBaseline = 'middle';
    c.fillText(`/ ${sim.golds.length}`, 66 + c.measureText(String(sim.goldCount)).width * 1.5, 31);
    c.restore();
    // 右上：3 個金沙瓶格子
    c.save(); c.translate(VW - 250, 22);
    pill(c, 0, 0, 210, 56);
    for (let i = 0; i < 3; i++) {
      const s = h.bottles[i].value, x = 40 + i * 64, y = 28;
      c.lineWidth = 3; c.strokeStyle = INK;
      c.save(); c.setLineDash([5, 4]); c.strokeStyle = '#b8a48c'; c.fillStyle = '#f1e8da';
      c.beginPath(); c.roundRect(x - 13, y - 13, 26, 30, 9); c.fill(); c.stroke();
      c.beginPath(); c.roundRect(x - 6, y - 22, 12, 9, 3); c.stroke(); c.restore();
      if (s > 0.01) {
        c.save(); c.translate(x, y + 2); c.scale(Math.max(0, s), Math.max(0, s));
        c.fillStyle = 'rgba(220,240,255,1)'; c.beginPath(); c.roundRect(-13, -15, 26, 30, 9); c.fill(); c.stroke();
        c.fillStyle = YELLOW; c.beginPath(); c.roundRect(-10, 0, 20, 12, [2, 2, 7, 7]); c.fill();
        c.fillStyle = WOOD; c.beginPath(); c.roundRect(-6, -24, 12, 10, 3); c.fill(); c.stroke();
        c.restore();
      }
    }
    c.restore();
    }
    // 開場：關卡名稱橫幅
    h.banner += dt;
    if (h.banner < 2.6) {
      const k = h.banner, inK = Ease.outBack(Math.min(1, k / 0.45)), out = k > 2.1 ? Ease.inBack(Math.min(1, (k - 2.1) / 0.45)) : 0;
      const y = 120 - out * 220;
      c.save(); c.translate(VW / 2, y); c.scale(inK, inK);
      pill(c, -230, -44, 460, 88, YELLOW);
      outlined(c, `${this.level.id}　${this.level.title}`, 0, 2, 38, PAPER, 'center');
      c.restore();
    }
    // 提示泡泡（卡關很久）
    if (ui.hint) {
      const p = sim.players[ui.hint.p]; if (p.state === 'play') {
        const [x, y] = this.toScreen(p.x, p.y - (this.heights[p.d.id] || 1.1) - 0.5);
        c.font = `800 22px ${FONT}`; const w = c.measureText(ui.hint.text).width + 36;
        c.save(); c.translate(x, y - 30 + Math.sin(this.time * 3) * 3);
        pill(c, -w / 2, -24, w, 48, PAPER);
        c.fillStyle = PAPER; c.strokeStyle = INK; c.lineWidth = 4; c.beginPath(); c.moveTo(-10, 22); c.lineTo(0, 36); c.lineTo(10, 22); c.fill(); c.stroke();
        c.fillStyle = PAPER; c.fillRect(-12, 16, 24, 8);
        c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(ui.hint.text, 0, 1);
        c.restore();
      }
    }
  }
}

const FONT = '"PingFang TC", "Noto Sans TC", "Microsoft JhengHei", system-ui, sans-serif';
const SIGN_TEXT = {   // 看板文案：GPT 席位審稿（#28）改寫
  move: [['沙沙', '[A]', '[D]', '走', '[W]', '跳'], ['呼嚕', '[←]', '[→]', '走', '[↑]', '跳']],
  together: [['一起進門'], ['才算過關喔']],
  holdroll: [['呼嚕踩住踏板'], ['沙沙飛過去開橋']],
  high: [['沙沙跳得比較高'], ['燈籠門要一起進喔']],
  stack: [['跳到呼嚕頭上'], ['沙沙再跳一次']],
  // 第二世界（2P 米米）
  dig: [['米米面向軟沙按', '[↓]'], ['軟沙一挖就開']],
  digdown: [['站在軟沙上按', '[↓]'], ['米米往下挖']],
  boost: [['米米跳到沙沙頭上'], ['再跳一次就上得去']],
  wheel: [['米米進滾輪按住', '[→]', '跑'], ['跳一下就出來']],
  roll: [['沙沙跳起來再按', '[S]'], ['空中翻滾飛更遠']],
  heavy: [['重踏板：呼嚕踩'], ['輕踏板：兩人都能踩']],
  throw: [['呼嚕', '[↓]', '抱起沙沙'], ['再按', '[↓]', '丟高高']],
  roll: [['沙沙', '[S]', '翻滾'], ['跳起來再按', '[S]', '飛更遠']],
  door: [['開關都打開'], ['燈籠門才會亮']],
  crate: [['呼嚕可以推木箱'], ['木箱也能幫忙踩踏板']],
  crack: [['呼嚕跳一下'], ['落地就能壓碎裂磚']],
  crack2: [['裂磚橋，輕輕走'], ['呼嚕記得不要跳喔']],
  lift: [['踩住同色踏板'], ['升降台就會上升'], ['放開就會下降']],
  finale: [['鐘樓就在前面'], ['學過的都用上吧']],
  shop: [['[S]', '/', '[↓]', '拿起、放下'], ['篩子、壓蓋機要按住']],
  shop2: [['閣樓的瓶子給沙沙拿'], ['瓶塞只有呼嚕壓得動']],
  dye: [['細沙倒進染缸變粉紅'], ['染好快拿，久了會結塊']],
  // 第三世界（2P 呱滴）
  swim: [['呱滴會游泳'], ['沙沙站到呱滴頭上過河']],
  frogstack: [['站到木板下面'], ['踩呱滴的頭跳上去']],
  tongue: [['呱滴按', '[↓]', '吐舌頭'], ['黏得到瓶子和開關']],
  pull: [['呱滴到對岸按', '[↓]'], ['把沙沙拉過來']],
  finale3: [['載、黏、拉'], ['跟呱滴學過的都用上']],
  relay: [['水門要有人踩住'], ['兩邊的踏板輪流踩']],
  tonguelift: [['沙沙站上升降台'], ['呱滴黏開關送上去']],
  liftfrog: [['沙沙踩住踏板'], ['升降台載呱滴上高台']],
  sluice: [['踩住踏板水門才開'], ['對岸的開關能讓它一直開']],
  digplate: [['地板下有踏板'], ['米米挖下去踩']],
  rush: [['滾輪停了門會關'], ['先挖好路再跑滿衝']],
  tunnel: [['牆過不去？'], ['米米挖地道鑽過去']],
  liftmimi: [['沙沙踩住踏板'], ['升降台載米米上去挖']],
  digswitch: [['米米挖進地窖'], ['開關一碰，橋就放下來']],
  holdgate: [['沙沙在高架踩住踏板'], ['米米趁門開著衝過去']],
  lilybridge: [['呱滴游過去碰開關'], ['沙沙走荷葉橋']],
  finalpond: [['載、黏、撐水門'], ['兩個人一段一段來']],
  dashsnow: [['棉棉按 ↓ 衝刺'], ['雪堆一撞就開']],
  ice: [['冰上會滑'], ['先停穩再跳']],
  ridedash: [['沙沙站到棉棉背上'], ['一起衝過深坑']],
  snowswitch: [['沙沙踩住踏板'], ['棉棉撞開雪堆碰開關']],
  liftmian: [['棉棉踩住踏板'], ['升降台送沙沙上去']],
  kickcrate: [['棉棉衝刺撞木箱'], ['冰上會滑好遠']],
  cratefill: [['木箱掉進溝裡'], ['壓住踏板也變成路']],
  lowgate: [['沙沙踩住踏板'], ['矮門打開，木箱才過得去']],
  snowbridge: [['開關藏在雪堆裡'], ['撞開就有橋']],
  stackcrate: [['木箱靠著雪崖'], ['沙沙站上去，棉棉踩頭跳']],
  liftcrate: [['兩人站上升降台'], ['讓木箱去壓踏板']],
  lowroof: [['洞口太矮'], ['呱滴游過去再拉沙沙']],
  needpull: [['開關上鎖了'], ['踩住踏板才黏得動']],
  carrygaga: [['嘎嘎按 ↓ 背起沙沙'], ['再按一次放下']],
  flywind: [['按住 ↑ 張開翅膀滑翔'], ['風會把嘎嘎往上吹']],
  flap: [['半空中再按 ↑'], ['嘎嘎能多拍兩下翅膀']],
  standgaga: [['嘎嘎站到沙沙頭上'], ['再起飛就更高']],
  windswitch: [['開關在風柱頂'], ['停在風裡飛高高']],
  overwall: [['牆太高跳不過'], ['背著沙沙乘風飛過去']],
  dropsasa: [['飛到小島上空'], ['按 ↓ 放手讓沙沙下去']],
  liftgaga: [['沙沙踩住踏板'], ['升降台送嘎嘎起飛']],
  headgaga: [['崖太高？'], ['沙沙踩嘎嘎的頭跳上去']],
  twowind: [['風一道接一道'], ['飛高了再滑過去']],
  lockwind: [['開關上了鎖'], ['沙沙踩住踏板才碰得動']],
  glidelong: [['從高台出發'], ['飛低了可以在石柱上歇腳']],
  climb: [['曬曬跳起來碰到牆就黏住'], ['按住跳往上爬']],
  stepgecko: [['牆太高？'], ['曬曬黏在牆上，沙沙踩頭上去']],
  overwallgecko: [['門打不開'], ['曬曬翻過牆，碰對面的開關']],
  climbswitch: [['開關在屋頂上'], ['只有曬曬爬得上去']],
  twofloor: [['先上矮牆'], ['曬曬再黏上高牆當踏板']],
  roofplate: [['樓頂有踏板'], ['曬曬站著，門才開']],
  threefloor: [['三層樓'], ['二樓沙沙自己跳得上']],
  wallswitch: [['開關在牆面上'], ['曬曬爬過去就碰到']],
  lockroof: [['樓頂的開關上鎖了'], ['沙沙先踩住踏板']],
  holdgate: [['曬曬站在踏板上'], ['門才會一直開著']],
  lockgate: [['沙沙踩住踏板'], ['曬曬才碰得動開關']],
  jumpstick: [['從招牌跳過去'], ['碰到下一塊就黏住']],
  roofliftgecko: [['曬曬站樓頂踏板'], ['升降台送沙沙上去']],
};

function pill(c, x, y, w, h, fill = PAPER) {
  c.fillStyle = fill; c.strokeStyle = INK; c.lineWidth = 5;
  c.save(); c.shadowColor = '#ffffff'; c.beginPath(); c.roundRect(x, y, w, h, h / 2); c.fill(); c.restore();
  c.beginPath(); c.roundRect(x, y, w, h, h / 2); c.stroke();
}
function outlined(c, txt, x, y, size, fill, align) {
  c.font = `900 ${size}px ${FONT}`; c.textAlign = align; c.textBaseline = 'middle';
  c.lineJoin = 'round'; c.lineWidth = size * 0.28; c.strokeStyle = INK; c.strokeText(txt, x, y);
  c.fillStyle = fill; c.fillText(txt, x, y);
}
