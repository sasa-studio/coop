// 畫面：貼紙紙偶放在 3/4 俯視的場地上。所有動作用彈簧或緩動，不用線性。
import { Ease, Spring } from './feel.js';
import { W, D } from './engine.js';
import { HitFx } from './hitfx.js?v=20261231';
import { Pace, StageFx } from './stagefx.js?v=20261231f';

export const VW = 1280, VH = 720;
const INK = '#3b2a22', SAND = '#f3dcae', SAND_D = '#e2c48c', CREAM = '#fff8ea';
const FLOOR_Y = 340, DEPTH = 0.78, BASE_H = 150;   // 角色身高 150px × 體型
const FONT = '"Huninn","PingFang TC","Noto Sans TC","Microsoft JhengHei","Heiti TC",system-ui,sans-serif';   // 粉圓體，跟其他沙沙遊戲同一套
// 招式列的按鍵標示（鍵盤）；順序＝畫面上由左到右
const MOVE_KEYS = [['attack', 'J'], ['skill1', 'K'], ['skill2', 'L'], ['ult', 'U'], ['jump', '空白']];

export class Renderer {
  constructor(canvas, art, visuals = {}, hitfx) {
    this.cv = canvas; this.cx = canvas.getContext('2d'); this.art = art;
    this.rigs = visuals.rigs || {}; this.stage = (visuals.stages || {}).sandbath || null;
    this.cam = { x: new Spring(W / 2, 40, 12), zoom: new Spring(0.96, 40, 12) };
    this.hfx = new HitFx(hitfx);   // 打擊畫面（hitfx.js）
    const fx = this.stage && this.stage.fx; this.stfx = fx && art[fx.image] ? new StageFx(this.stage) : null;   // 會動的場地（stagefx.js）；少了圖就用原本那張不會動的背景
    this.speed = new Pace(); this.tier = 0;   // 畫不動時自動降級：1＝光先畫好貼上、角色不另外疊光；2、3＝再降解析度
    this.shake = 0; this.parts = []; this.sparks = []; this.banners = []; this.time = 0;
    this.fx = new Map();       // 每位角色的 Q 彈狀態
    this.imbShow = [new Spring(0, 30, 11), new Spring(0, 30, 11)];   // 失衡條的白色殘影：慢一點的彈簧跟上
    this.imbPop = [new Spring(1, 520, 14), new Spring(1, 520, 14)];  // 失衡數字被打時彈一下
    this.hitSide = -1;   // 頓幀中抖動的是誰
    this.me = -1;        // 真人玩的是哪一邊（-1＝沒有，例如看電腦對打）；main.js 設定
    this.touch = false;     // 觸控：鏡頭多往角色那邊讓，靠牆時才不會被搖桿、按鈕擋到
    this.moveBar = false;   // 要不要在畫面下方畫招式列（鍵盤玩家才畫，觸控有自己的按鈕）
    this.cdShow = { skill1: new Spring(0, 60, 15), skill2: new Spring(0, 60, 15), ult: new Spring(0, 60, 15) };   // 冷卻／能量顯示：彈簧跟著真實數值走
    this.cdPop = { skill1: new Spring(1, 520, 14), skill2: new Spring(1, 520, 14), ult: new Spring(1, 520, 14) };   // 好了的那一下彈一下
    this.cdReady = { skill1: true, skill2: true, ult: false };
    this.tips = [];      // 新手提示（畫面下方的小字條）
    this.resize();
  }
  resize() {
    const r = Math.min(innerWidth / VW, innerHeight / VH), dpr = Math.min(2, devicePixelRatio || 1) * [1, 1, 0.8, 0.65][this.tier];
    this.cv.style.width = VW * r + 'px'; this.cv.style.height = VH * r + 'px';
    this.cv.width = Math.round(VW * r * dpr); this.cv.height = Math.round(VH * r * dpr); this.px = r * dpr;
  }
  fxOf(f) {
    let s = this.fx.get(f.side);
    if (!s) { s = { sq: new Spring(1, 420, 13), tilt: new Spring(0, 260, 14), flip: new Spring(f.face, 300, 20), lunge: new Spring(0, 300, 18), walk: 0, flash: 0, pose: 'idle', poseT: 0 }; this.fx.set(f.side, s); }
    return s;
  }
  // 世界座標 → 螢幕
  proj(x, y, z) {
    const zoom = this.cam.zoom.value, cx = this.cam.x.value, mid = D * DEPTH / 2;
    return { x: VW / 2 + (x - cx) * zoom, y: FLOOR_Y + mid + (y * DEPTH - mid - z) * zoom, s: zoom };
  }

  // 角色在網頁上佔的方框（CSS 像素）：給觸控按鈕判斷有沒有擋到人
  boxOf(f) {
    const p = this.proj(f.x, f.y, f.z), h = BASE_H * f.def.scale * p.s, r = this.cv.getBoundingClientRect(), k = r.width / VW;
    return { l: r.left + (p.x - h * 0.4) * k, r: r.left + (p.x + h * 0.4) * k, t: r.top + (p.y - h) * k, b: r.top + p.y * k };
  }

  // 換一場：清掉上一場留下的特效
  clearFx() { this.fx.clear(); this.hfx.clear(); if (this.stfx) this.stfx.rake(); this.banners = []; }

  // 引擎事件 → 特效、Q 彈
  onEvent(G, e) {
    const f = e.side !== undefined ? G.fighters[e.side] : null; let level = null;
    switch (e.type) {
      case 'hit': {
        level = this.hfx.onHit(G, e); const L = this.hfx.d.levels[level];   // 力道分級：火花、噴沙、鏡頭各不同
        const s = this.fxOf(f); s.sq.value = L.squash; s.sq.kick(e.big ? -3 : -1.5); s.tilt.kick(-e.dir * (e.big ? 9 : 5)); s.flash = 0.07; this.hitSide = e.side;
        this.imbPop[e.side].value = e.smash ? 1.7 : e.big ? 1.45 : 1.25; this.imbPop[e.side].kick(e.smash ? 6 : 3);
        if (e.smash) this.banner('重擊！', '#ff5f6d', 0.7, 'small');
        const a = G.fighters[e.by]; const sa = this.fxOf(a); sa.lunge.kick(a.face * 900);
        break;
      }
      case 'jump': { const s = this.fxOf(f); s.sq.value = 1.28; s.sq.kick(2); this.dust(f.x, f.y, 0, 6, e.air ? 0.6 : 1); if (e.recover) { this.floatText(f, '救回來！'); this.spark(f.x, f.y, f.z, false); } break; }
      case 'land': { const s = this.fxOf(f); s.sq.value = e.hard ? 0.6 : 0.74; s.sq.kick(-1); this.dust(f.x, f.y, 0, e.hard ? 12 : 7, 1); if (e.hard) this.shake = Math.max(this.shake, 5); break; }
      case 'move': { const s = this.fxOf(f); s.pose = 'attack'; s.poseT = 0.45; s.sq.value = 0.86; s.sq.kick(2.2); s.lunge.kick(f.face * 500); this.hfx.onMove(f, e); break; }
      case 'smoke': for (let i = 0; i < 22; i++) this.puff(f.x + (Math.random() - 0.5) * 120, f.y + (Math.random() - 0.5) * 60, Math.random() * 80, 26 + Math.random() * 24, 0.9 + Math.random() * 0.5); break;
      case 'wave': this.shake = Math.max(this.shake, 6); this.dust(e.x, e.y, 0, 14, 1.4); break;
      case 'drop': this.shake = Math.max(this.shake, 10); this.dust(e.x, e.y, 0, 26, 2); break;
      case 'ult': this.banner(e.name, '#ffd34d', 1.1, 'small'); this.cam.zoom.kick(0.6); break;
      case 'dodge': this.floatText(f, '閃過！'); break;
      // 簡單難度沙雲安全網：彈回來時一團沙雲＋文字（assist.js）
      case 'net': { const s = this.fxOf(f); s.sq.value = 1.3; s.sq.kick(3); for (let i = 0; i < 16; i++) this.puff(f.x + (Math.random() - 0.5) * 110, f.y + (Math.random() - 0.5) * 50, f.z + Math.random() * 30, 24 + Math.random() * 20, 0.8 + Math.random() * 0.4); this.floatText(f, '沙雲接住你！'); break; }
      case 'jumpedOver': this.floatText(f, '跳過了！'); break;
      case 'teeter': this.floatText(f, '差點掉下去'); break;
      case 'grab': { const s = this.fxOf(f); s.sq.value = 0.8; s.sq.kick(-1); break; }
      case 'fight': this.banner('開打！', '#ff7a59', 0.9); break;
      case 'round': break;
      case 'ko': this.banner(e.kind === 'ringout' ? '出場！' : 'KO', '#ff5f6d', 1.6); this.shake = 10; break;
      case 'timeUp': this.banner('時間到', '#7ac7ff', 1.4); break;
      case 'matchEnd': this.banner(G.fighters[e.side].def.name + ' 獲勝', '#ffd34d', 99, 'win'); break;
    }
    if (this.stfx) this.stfx.onEvent(G, e, level);
  }
  spark(x, y, z, big) { this.sparks.push({ x, y, z, t: 0, dur: big ? 0.34 : 0.24, big, rot: Math.random() * 6 }); }
  dust(x, y, z, n, sc) { for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2; this.parts.push({ k: 'dust', x, y, z: z + 4, vx: Math.cos(a) * (90 + Math.random() * 120) * sc, vy: Math.sin(a) * 50 * sc, vz: 40 + Math.random() * 90, r: (8 + Math.random() * 10) * Math.min(1.6, sc), t: 0, dur: 0.45 + Math.random() * 0.3 }); } }
  puff(x, y, z, r, dur) { this.parts.push({ k: 'dust', x, y, z, vx: (Math.random() - 0.5) * 60, vy: 0, vz: 20, r, t: 0, dur }); }
  floatText(f, txt) { this.parts.push({ k: 'text', x: f.x, y: f.y, z: f.z + BASE_H * f.def.scale + 20, vx: 0, vy: 0, vz: 60, txt, t: 0, dur: 0.9 }); }
  banner(txt, color, dur, kind = 'big') { this.banners.push({ txt, color, t: 0, dur, kind }); }
  // 新手提示：畫面下方一張小字條，彈出來、停一下、縮回去；同時只留最新的一張
  tip(txt, dur = 3.2) { this.tips = [{ txt, t: 0, dur }]; }

  draw(G, dt) {
    this.time += dt;
    this.pace(performance.now());   // 要在畫之前：換解析度會清空畫布
    const c = this.cx; c.setTransform(this.px, 0, 0, this.px, 0, 0);
    // 鏡頭：跟著兩人中點，距離遠就拉遠一點
    const [a, b] = G.fighters; const mid = (a.x + b.x) / 2, gap = Math.abs(a.x - b.x);
    this.cam.x.target = W / 2 + (mid - W / 2) * (this.touch ? 0.32 : 0.12); this.cam.zoom.target = gap < 260 ? 1.0 : 0.96;   // 兩側邊緣要一直看得到，才知道快被推下去
    this.cam.x.step(dt); this.cam.zoom.step(dt);
    this.shake *= Math.pow(0.0008, dt);
    // 地面被砸、掉出場：上下晃（有節奏的彈，不是亂抖）；挨打則由 hitfx 往出拳方向頂
    const pj = (x, y, z) => this.proj(x, y, z), frozen = G.hitstop > 0;
    c.save(); c.translate(0, Math.sin(this.time * 70) * this.shake * 0.5); this.hfx.camera(c, pj, VW, VH);
    if (this.stfx) this.stfx.step(G, dt, frozen);
    this.drawStage(c); this.hfx.dim(c, pj, VW, VH);
    // 依深度排序：後面的先畫
    const items = [];
    for (const f of G.fighters) items.push({ y: f.y, draw: () => { this.hfx.drawBehind(c, pj, f, frozen, dt); this.hfx.drawSwipes(c, pj, f, BASE_H, true); this.hfx.drawSpin(c, pj, f, this.time, true); this.drawLit(c, G, f, dt); this.hfx.drawSpin(c, pj, f, this.time, false); this.hfx.drawSwipes(c, pj, f, BASE_H, false); } });
    for (const p of G.projs) items.push({ y: p.y, draw: () => this.drawSandball(c, p) });
    for (const d of G.drops) items.push({ y: d.y, draw: () => this.drawBread(c, d) });
    this.hfx.stepSwipes(dt, frozen); this.hfx.drawGround(c, pj, dt);
    for (const f of G.fighters) this.drawShadow(c, f);
    for (const w of G.waves) this.drawWave(c, w);
    for (const d of G.drops) this.drawDropMark(c, d);
    items.sort((p, q) => p.y - q.y).forEach((i) => i.draw());
    if (this.stfx) this.stfx.drawMotes(c, this.bgBox);
    this.drawParts(c, dt); this.drawSparks(c, dt); this.hfx.drawFront(c, pj, dt, frozen);
    c.restore();
    this.stepCooldowns(G, dt);
    this.drawHud(c, G, dt); this.drawMoveBar(c, G); this.drawBanners(c, dt); this.drawTips(c, dt);
  }
  // 看真正的格間時間決定要不要降級（stagefx.js 的 Pace）
  pace(now) { const t = this.speed.step(now); if (t !== this.tier) { this.tier = t; this.resize(); } }

  drawStage(c) {
    const st = this.stage, bg = st && this.art[this.stfx ? st.fx.image : st.image];
    if (bg) return this.drawStageArt(c, st, bg);
    // 背景：沙浴屋的暖色牆（灰盒，沒有背景圖時用）
    const g = c.createLinearGradient(0, 0, 0, VH); g.addColorStop(0, '#ffe9c9'); g.addColorStop(1, '#f7c99a');
    c.fillStyle = g; c.fillRect(-40, -40, VW + 80, VH + 80);
    const l = this.proj(0, 0, 0), r = this.proj(W, 0, 0), lf = this.proj(0, D, 0), rf = this.proj(W, D, 0);
    // 後牆木板
    c.fillStyle = '#e9b98a'; c.fillRect(l.x - 400, l.y - 240 * l.s, r.x - l.x + 800, 240 * l.s);
    c.strokeStyle = 'rgba(59,42,34,.18)'; c.lineWidth = 3;
    for (let x = -200; x <= W + 200; x += 80) { const p = this.proj(x, 0, 0); c.beginPath(); c.moveTo(p.x, p.y - 240 * p.s); c.lineTo(p.x, p.y); c.stroke(); }
    // 平台側面
    const th = 46 * l.s;
    c.fillStyle = SAND_D; c.beginPath(); c.moveTo(lf.x, lf.y); c.lineTo(rf.x, rf.y); c.lineTo(rf.x, rf.y + th); c.lineTo(lf.x, lf.y + th); c.closePath(); c.fill();
    c.lineWidth = 5; c.strokeStyle = INK; c.stroke();
    // 沙地
    c.fillStyle = SAND; c.beginPath(); c.moveTo(l.x, l.y); c.lineTo(r.x, r.y); c.lineTo(rf.x, rf.y); c.lineTo(lf.x, lf.y); c.closePath(); c.fill();
    c.save(); c.clip();
    c.fillStyle = 'rgba(226,196,140,.55)';
    for (let i = 0; i < 70; i++) { const x = (i * 197) % W, y = (i * 83) % D; const p = this.proj(x, y, 0); c.beginPath(); c.ellipse(p.x, p.y, 14 * p.s, 4 * p.s, 0, 0, 7); c.fill(); }
    c.restore();
    c.lineWidth = 5; c.strokeStyle = INK; c.beginPath(); c.moveTo(l.x, l.y); c.lineTo(r.x, r.y); c.lineTo(rf.x, rf.y); c.lineTo(lf.x, lf.y); c.closePath(); c.stroke();
    // 邊緣警示：左右沒有欄杆
    c.setLineDash([14, 12]); c.strokeStyle = 'rgba(255,95,109,.55)'; c.lineWidth = 4;
    c.beginPath(); c.moveTo(l.x, l.y); c.lineTo(lf.x, lf.y); c.moveTo(r.x, r.y); c.lineTo(rf.x, rf.y); c.stroke(); c.setLineDash([]);
  }

  // 有 Gemini 背景圖：圖當牆與地板，沙台用同色系程式畫（要跟引擎的場地大小一致）
  drawStageArt(c, st, bg) {
    const z = this.cam.zoom.value, b = this.bgBox = this.boxAt(st, bg, z, this.cam.x.value), F = this.stfx;
    if (!F) { c.drawImage(bg, b.x, b.y, b.w, b.h); return this.drawTable(c, st, (x, y) => this.proj(x, y, 0)); }
    const S = this.still(st, bg), o = this.proj(0, 0, 0);
    c.drawImage(this.tier ? S.wall : bg, b.x, b.y, b.w, b.h); F.drawBack(c, this.art, b);
    c.drawImage(S.table, o.x - S.mx * z, o.y - S.my * z, S.w * z, S.h * z); F.drawMarks(c, (x, y, h) => this.proj(x, y, h));
    if (!this.tier) F.drawBeam(c, b);
  }
  // 背景圖在畫面上的位置（z＝鏡頭縮放、cx＝鏡頭中心）
  boxAt(st, bg, z, cx) {
    const s = Math.max(VW / bg.width, VH / bg.height) * st.cover * z, w = bg.width * s, h = bg.height * s, m = 24;   // m＝留給畫面震動的邊
    const ax = VW / 2 + (W / 2 - cx) * z * st.parallax, ay = FLOOR_Y + D * DEPTH / 2;
    return { x: Math.min(-m, Math.max(VW + m - w, ax - w * st.anchor[0])), y: Math.min(-m, Math.max(VH + m - h, ay - h * st.anchor[1])), s, w, h };
  }
  // 不會動的沙浴台先照螢幕大小畫好一張，每格只貼一次；降級時牆壁連同窗光也畫好一張
  still(st, bg) {
    const key = this.px + '|' + (this.tier ? 1 : 0); if (this.stillKey === key) return this.stillPic; this.stillKey = key;
    const mk = (w, h) => { const k = document.createElement('canvas'), g = k.getContext('2d'); k.width = Math.ceil(w * this.px); k.height = Math.ceil(h * this.px); g.scale(k.width / w, k.height / h); return [k, g]; };
    const rim = st.rimWidth, mx = rim + 8, my = rim + 8, w = W + mx * 2 + 12, h = D * DEPTH + my * 2 + st.sideHeight + 24, [table, t] = mk(w, h), at = (x, y) => ({ x: mx + x, y: my + y * DEPTH, s: 1 });
    this.drawTable(t, st, at); let wall = null;
    if (this.tier) {
      const b = this.boxAt(st, bg, 1, W / 2), q = this.boxAt(st, bg, 1, W / 2); let g; [wall, g] = mk(b.w, b.h); q.x = q.y = 0;
      g.drawImage(bg, 0, 0, b.w, b.h); this.stfx.drawBeam(g, q, 0.86);
      q.x = b.x - (VW / 2 - W / 2) + mx; q.y = b.y - FLOOR_Y + my;   // 窗光照在台子上的那一段
      const o = at(0, 0), e = at(W, D); t.beginPath(); t.roundRect(o.x - rim, o.y - rim, e.x - o.x + rim * 2, e.y - o.y + rim * 2, st.cornerRadius + rim); t.clip(); this.stfx.drawBeam(t, q, 0.86);
    }
    return (this.stillPic = { table, wall, mx, my, w, h });
  }
  // 沙浴台本體。at＝場地座標 → 畫布座標
  drawTable(c, st, at) {
    const K = st.colors, l = at(0, 0), r = at(W, 0), lf = at(0, D), rf = at(W, D);
    const rim = st.rimWidth * l.s, th = st.sideHeight * l.s, rad = st.cornerRadius * l.s;
    const rr = (x0, y0, x1, y1, k) => { c.beginPath(); c.roundRect(x0, y0, x1 - x0, y1 - y0, k); };
    // 地上的影子、側面木板、木框、沙
    c.fillStyle = 'rgba(95,48,30,.18)'; rr(lf.x - rim + 10, l.y - rim + 18, rf.x + rim + 10, rf.y + rim + th + 18, rad + rim); c.fill();
    c.fillStyle = K.woodSide; rr(lf.x - rim, l.y - rim + th, rf.x + rim, rf.y + rim + th, rad + rim); c.fill();
    c.lineWidth = 5; c.strokeStyle = K.ink; c.stroke();
    c.fillStyle = K.woodSide; c.fillRect(lf.x - rim + 2.5, (l.y + lf.y) / 2, rf.x - lf.x + rim * 2 - 5, (lf.y - l.y) / 2 + rim + th - rad);
    if (this.stfx) {   // 側面木板：一片一片的接縫，越往下越暗
      const g = c.createLinearGradient(0, rf.y + rim, 0, rf.y + rim + th); g.addColorStop(0, 'rgba(70,30,20,.34)'); g.addColorStop(0.3, 'rgba(70,30,20,0)'); g.addColorStop(1, 'rgba(70,30,20,.22)');
      c.save(); rr(lf.x - rim, l.y - rim + th, rf.x + rim, rf.y + rim + th, rad + rim); c.clip(); c.fillStyle = g; c.fillRect(lf.x - rim, rf.y - rad, rf.x - lf.x + rim * 2, rad + rim + th);
      c.strokeStyle = 'rgba(95,48,30,.55)'; c.lineWidth = 2.5; for (let i = 1; i < 8; i++) { const x = lf.x + (rf.x - lf.x) * i / 8; c.beginPath(); c.moveTo(x, rf.y); c.lineTo(x, rf.y + rim + th); c.stroke(); } c.restore();
    }
    c.fillStyle = K.rim; rr(lf.x - rim, l.y - rim, rf.x + rim, rf.y + rim, rad + rim); c.fill(); c.stroke();
    if (this.stfx) c.drawImage(this.stfx.bake().sand, l.x, l.y, r.x - l.x, rf.y - l.y);
    else {
      c.fillStyle = K.sand; rr(l.x, l.y, r.x, rf.y, rad); c.fill();
      c.save(); c.clip();
      c.fillStyle = K.sandDot;
      for (let i = 0; i < 90; i++) { const x = (i * 197) % W, y = (i * 83) % D; const p = at(x, y); c.beginPath(); c.ellipse(p.x, p.y, 10 * p.s, 3 * p.s, 0, 0, 7); c.fill(); }
      c.restore();
    }
    c.lineWidth = 4; c.strokeStyle = K.ink; rr(l.x, l.y, r.x, rf.y, rad); c.stroke();
    // 左右兩端沒有欄杆：淡紅虛線提醒
    c.setLineDash([12, 12]); c.strokeStyle = 'rgba(255,95,109,.5)'; c.lineWidth = 4;
    c.beginPath(); c.moveTo(l.x + 6, l.y + rad); c.lineTo(lf.x + 6, lf.y - rad); c.moveTo(r.x - 6, r.y + rad); c.lineTo(rf.x - 6, rf.y - rad); c.stroke(); c.setLineDash([]);
  }

  drawShadow(c, f) {
    if (f.falling || (f.x < 0 || f.x > W)) return;
    const p = this.proj(f.x, f.y, 0), k = Math.max(0.35, 1 - f.z / 500);
    if (this.stfx) {   // 影子往窗戶的反方向拉長，跳起來會離腳更遠
      const s = this.stfx.shadow(f), lift = 1 + f.z / 160, dx = s.dx * lift * p.s, dy = s.dy * p.s, r = f.r * k * p.s;
      c.fillStyle = `rgba(82,44,28,${(s.a + 0.06) * k})`; c.beginPath(); c.ellipse(p.x, p.y, r * 1.25, r * 0.42, 0, 0, 7); c.closePath(); c.moveTo(p.x, p.y); c.ellipse(p.x + dx * 0.62, p.y + dy * 0.62, r * 1.25 + Math.abs(dx) * 0.55, r * 0.44, Math.atan2(dy, dx || 1) * (dx < 0 ? -1 : 1) * 0.35, 0, 7); c.fill(); return;
    }
    c.fillStyle = 'rgba(59,42,34,.22)'; c.beginPath(); c.ellipse(p.x, p.y, f.r * 1.3 * k * p.s, f.r * 0.42 * k * p.s, 0, 0, 7); c.fill();
  }

  // 角色吃到窗光：先畫在另一層，再疊上靠窗那側的暖光、背光那側的淡褐，才貼回去
  drawLit(c, G, f, dt) {
    if (!this.stfx || this.tier) return this.drawFighter(c, G, f, dt);
    // 這一層只開角色那麼大，不開整個畫面：手機每格少搬很多點
    const L = this.layer || (this.layer = document.createElement('canvas')), g = this.lc || (this.lc = L.getContext('2d'));
    const p = this.proj(f.x, f.y, f.z), h = BASE_H * f.def.scale * p.s, m = c.getTransform(), q = m.transformPoint({ x: p.x, y: p.y });
    const R = h * 1.25 * m.a, x0 = Math.floor(q.x - R), y0 = Math.floor(q.y - R * 1.35), w = Math.ceil(R * 2), hh = Math.ceil(R * 1.85);
    if (L.width < w || L.height < hh) { L.width = Math.ceil(w * 1.25); L.height = Math.ceil(hh * 1.25); }   // 多留一點，決勝推近時不用一直重開
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, L.width, L.height); g.setTransform(m.a, m.b, m.c, m.d, m.e - x0, m.f - y0); this.drawFighter(g, G, f, dt);
    const lit = this.stfx.lit(f), side = f.x >= this.stage.fx.window.x ? 1 : -1, k = g.createLinearGradient(p.x - side * h * 0.42, p.y - h, p.x + side * h * 0.42, p.y - h * 0.2);
    k.addColorStop(0, `rgba(255,222,140,${0.1 + 0.3 * lit})`); k.addColorStop(0.45, 'rgba(255,222,140,0)'); k.addColorStop(0.55, 'rgba(110,56,40,0)'); k.addColorStop(1, `rgba(110,56,40,${0.24 - 0.06 * lit})`);
    g.globalCompositeOperation = 'source-atop'; g.fillStyle = k; g.fillRect(p.x - h * 1.3, p.y - h * 1.7, h * 2.6, h * 2.4); g.globalCompositeOperation = 'source-over';
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(L, 0, 0, w, hh, x0, y0, w, hh); c.restore();
  }

  drawFighter(c, G, f, dt) {
    const s = this.fxOf(f);
    s.sq.step(dt); s.tilt.step(dt); s.lunge.step(dt); s.lunge.target = 0;
    s.flip.target = f.face; s.flip.step(dt); s.flash -= dt; s.poseT -= dt;
    const moving = !f.air && Math.hypot(f.vx, f.vy) > 40;
    if (moving) s.walk += dt * (6 + Math.hypot(f.vx, f.vy) / 40); else s.walk = 0;
    // 姿勢
    let pose = 'idle';
    if (G.state === 'matchEnd' && G.matchWinner === f.side) pose = 'win';
    else if (G.state === 'roundEnd' && G.roundWinner === f.side) pose = 'win';
    else if (f.ko || f.stun > 0 || f.grabbedBy) pose = 'hurt';
    else if (f.act || s.poseT > 0) pose = 'attack';
    const img = this.art[f.def.art[pose]] || this.art[f.def.art.idle];
    const hop = moving ? Math.abs(Math.sin(s.walk)) * 10 : 0;
    const breathe = !moving && !f.air ? Math.sin(this.time * 3.2 + f.side) * 0.018 : 0;
    const jit = G.hitstop > 0 && f.side === this.hitSide ? (Math.random() - 0.5) * Math.min(14, 4 + G.hitstop * 60) : 0;   // 頓幀中被打的人原地抖
    const p = this.proj(f.x + s.lunge.value * 0.02 + jit, f.y, f.z + hop);
    const h = BASE_H * f.def.scale * p.s, w = img ? h * img.width / img.height : h;
    const sy = s.sq.value + breathe, sxs = 1 / Math.sqrt(Math.max(0.35, sy));
    let rot = s.tilt.value * Math.PI / 180 + (moving ? Math.sin(s.walk) * 0.05 : 0);
    if (f.ko && f.koKind === 'dizzy') rot += Math.sin(this.time * 9) * 0.12;
    c.save(); c.translate(p.x, p.y); c.rotate(rot);
    c.scale(sxs * s.flip.value, sy);
    // 煙幕中半透明
    c.globalAlpha = f.smokeT > 0 ? 0.35 : f.falling ? Math.max(0, 1 + f.z / 420) : 1;
    const rig = this.rigReady(f.id);
    if (rig) this.drawRig(c, rig, f, s, pose, moving, h, dt);
    else if (img) { c.drawImage(img, -w / 2, -h * f.def.art.footY, w, h); if (s.flash > 0) { c.globalCompositeOperation = 'lighter'; c.globalAlpha = Math.min(1, s.flash / 0.12) * 0.55; c.drawImage(img, -w / 2, -h * f.def.art.footY, w, h); } }
    else { c.fillStyle = '#ccc'; c.fillRect(-w / 2, -h, w, h); }
    c.restore();
    // 頭暈星星
    if (f.ko && f.koKind === 'dizzy') for (let i = 0; i < 3; i++) { const a = this.time * 4 + i * 2.1; this.star(c, p.x + Math.cos(a) * 34 * p.s, p.y - h - 6 + Math.sin(a) * 10, 9, '#ffd34d'); }
    // 大絕：沙浴大旋風
  }

  // ---------- 紙偶：零件各自用彈簧追目標角度，動作才會 Q 彈 ----------
  rigReady(id) {
    const rig = this.rigs[id];
    if (!rig || !rig.parts) return null;
    return rig.parts.every((p) => this.art[p.img]) ? rig : null;
  }
  rigPose(f, s, pose, moving) {
    // 回傳每個零件的目標：r＝額外角度（度，順時針為正），y＝上下位移（身高比例，負＝往上）
    const t = this.time, wk = s.walk, T = {};
    const set = (k, r, y = 0) => { T[k] = { r, y }; };
    set('head', Math.sin(t * 2.2 + f.side) * 3); set('body', 0);
    set('tail', Math.sin(t * 2.6 + f.side) * 7);
    set('arm_l', Math.sin(t * 3.2) * 4); set('arm_r', -Math.sin(t * 3.2) * 4);
    set('foot_l', 0); set('foot_r', 0);
    if (moving) {
      const sw = Math.sin(wk);
      set('foot_l', 0, -Math.max(0, sw) * 0.05); set('foot_r', 0, -Math.max(0, -sw) * 0.05);
      set('arm_l', sw * 28); set('arm_r', sw * 28);
      set('tail', Math.sin(wk * 2) * 12); set('head', sw * 4);
    }
    if (f.air) { set('foot_l', -10, -0.035); set('foot_r', 10, -0.035); set('arm_l', 70); set('arm_r', -70); set('tail', -18); }
    const kind = f.act ? f.act.move.kind : null, ph = f.act ? f.act.phase : null;
    if (pose === 'attack') {
      if (kind === 'melee' || (!kind && s.poseT > 0)) {   // 尾巴甩：先往後蓄力再甩過來
        const wind = ph === 'startup';
        set('tail', wind ? -40 : 95); set('arm_l', 55); set('arm_r', 35); set('head', wind ? 6 : -6);
      } else if (kind === 'projectile') { set('arm_l', 80); set('arm_r', 80); set('head', -5); }
      else if (kind === 'spin') { set('arm_l', 95); set('arm_r', -95); set('tail', Math.sin(t * 30) * 30); }
      else if (kind === 'wave') { const up = ph === 'startup'; set('arm_l', up ? 150 : 20, 0); set('arm_r', up ? -150 : -20); set('head', up ? -6 : 8); }   // 拍地：先舉高再拍下
      else if (kind === 'grab') { set('arm_l', 75); set('arm_r', -75); set('head', 5); }
      else if (kind === 'drop') { set('arm_l', 165); set('arm_r', -165); set('head', -8); }
      else if (kind === 'smoke') { set('arm_l', 120); set('arm_r', -120); set('head', Math.sin(t * 20) * 6); }
    }
    if (pose === 'hurt') { set('head', -14 + Math.sin(t * 14) * 4); set('arm_l', 115); set('arm_r', -115); set('tail', -22); }
    if (pose === 'win') { const wv = Math.sin(t * 7) * 14; set('arm_l', 150 + wv); set('arm_r', -150 + wv); set('head', Math.sin(t * 3.5) * 6); set('tail', Math.sin(t * 5) * 16, 0); }
    return T;
  }
  drawRig(c, rig, f, s, pose, moving, h, dt) {
    if (s.bonesRig !== rig) { s.bonesRig = rig; s.bones = {};   // 同一邊換了角色（例如打完呼嚕回選單，背景改放沙沙）要重建，不然找不到尾巴會整個停住
      for (const p of rig.parts) s.bones[p.part] = { r: new Spring(0, 300, 15), y: new Spring(0, 420, 20) }; }
    const T = this.rigPose(f, s, pose, moving);
    for (const p of rig.parts) { const b = s.bones[p.part], g = T[p.part] || { r: 0, y: 0 }; b.r.target = g.r; b.y.target = g.y; b.r.step(dt); b.y.step(dt); }
    c.save();
    if (rig.mirror) c.scale(-1, 1);
    const pass = () => {
      for (const p of rig.parts) {
        const b = s.bones[p.part], face = p.part === 'head' && rig.faces ? this.art[rig.faces[pose]] : null;
        const img = face || this.art[p.img], pw = p.w * h, ph = face ? pw * img.height / img.width : p.h * h;
        c.save(); c.translate(p.x * h, (p.y + b.y.value) * h); c.rotate((p.rot + b.r.value) * Math.PI / 180);
        c.drawImage(img, -p.pivot[0] * pw, -p.pivot[1] * ph, pw, ph); c.restore();
      }
    };
    pass();
    if (s.flash > 0) { c.globalCompositeOperation = 'lighter'; c.globalAlpha = Math.min(1, s.flash / 0.12) * 0.55; pass(); }
    c.restore();
  }
  drawSandball(c, pr) {
    const p = this.proj(pr.x, pr.y, pr.z), r = pr.r * p.s;
    const g = this.proj(pr.x, pr.y, 0); c.fillStyle = 'rgba(59,42,34,.2)'; c.beginPath(); c.ellipse(g.x, g.y, r, r * 0.35, 0, 0, 7); c.fill();
    this.hfx.sandTail(c, p, r, Math.sign(pr.vx), this.time);
    c.save(); c.translate(p.x, p.y); c.rotate(pr.spin);
    c.fillStyle = '#ecd29c'; c.strokeStyle = INK; c.lineWidth = 4; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); c.stroke();
    c.fillStyle = '#c9a46a'; for (let i = 0; i < 5; i++) { c.beginPath(); c.arc(Math.cos(i * 1.3) * r * 0.5, Math.sin(i * 2.1) * r * 0.5, r * 0.12, 0, 7); c.fill(); }
    c.restore();
  }
  drawWave(c, w) {
    const m = w.move, k = Math.min(1, w.t / m.active), R = m.radius * Ease.outCubic(k), p = this.proj(w.x, w.y, 0);
    c.save(); c.globalAlpha = 1 - Ease.inCubic(k);
    this.hfx.sandRing(c, p, R * p.s, DEPTH / 1.3, 26 * p.s * (1 - 0.5 * k));
    c.restore();
  }
  drawDropMark(c, d) {
    if (d.done) return;
    const k = Math.min(1, d.t / d.move.delay), p = this.proj(d.x, d.y, 0), R = d.move.radius * p.s * Ease.outBack(k);
    c.save(); c.globalAlpha = 0.5 + 0.3 * Math.sin(d.t * 20);
    c.fillStyle = 'rgba(255,95,109,.25)'; c.strokeStyle = '#ff5f6d'; c.lineWidth = 4; c.setLineDash([10, 8]);
    c.beginPath(); c.ellipse(p.x, p.y, R, R * DEPTH / 1.3, 0, 0, 7); c.fill(); c.stroke(); c.restore();
  }
  drawBread(c, d) {
    // 大麵包從天而降（灰盒：程式畫的吐司，第二階段換 GPT 道具貼紙）
    const k = Math.min(1, d.t / d.move.delay); const fallZ = d.done ? 0 : 900 * (1 - Ease.inCubic(k));
    const after = d.done ? d.t - d.move.delay : 0, sq = d.done ? 1 - 0.35 * Math.exp(-after * 9) * Math.cos(after * 30) : 1;
    const p = this.proj(d.x, d.y, fallZ), w = 200 * p.s, h = 150 * p.s;
    c.save(); c.translate(p.x, p.y); c.scale(1 / Math.sqrt(sq), sq); c.globalAlpha = d.done ? Math.max(0, 1 - Math.max(0, after - 0.35) / 0.25) : 1;
    c.lineWidth = 6; c.strokeStyle = INK; c.fillStyle = '#e8a85a';
    c.beginPath(); c.moveTo(-w / 2, 0); c.lineTo(-w / 2, -h * 0.62); c.bezierCurveTo(-w * 0.62, -h * 1.05, -w * 0.1, -h * 1.1, 0, -h * 0.92); c.bezierCurveTo(w * 0.1, -h * 1.1, w * 0.62, -h * 1.05, w / 2, -h * 0.62); c.lineTo(w / 2, 0); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#fff1cf'; c.beginPath(); c.roundRect(-w * 0.38, -h * 0.72, w * 0.76, h * 0.62, 14 * p.s); c.fill();
    c.fillStyle = INK; c.beginPath(); c.arc(-w * 0.12, -h * 0.45, 5 * p.s, 0, 7); c.arc(w * 0.12, -h * 0.45, 5 * p.s, 0, 7); c.fill();
    c.restore();
  }
  star(c, x, y, r, col) {
    c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.48 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    c.closePath(); c.fillStyle = col; c.fill(); c.lineWidth = 3; c.strokeStyle = INK; c.stroke();
  }
  drawSparks(c, dt) {
    for (const s of this.sparks) {
      s.t += dt; const k = s.t / s.dur, p = this.proj(s.x, s.y, s.z), R = (s.big ? 70 : 44) * p.s * Ease.outBack(Math.min(1, k * 1.6));
      c.save(); c.globalAlpha = 1 - Ease.inCubic(k); c.translate(p.x, p.y); c.rotate(s.rot);
      c.beginPath(); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, rr = i % 2 ? R * 0.45 : R; c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      c.closePath(); c.fillStyle = '#fff3a8'; c.fill(); c.lineWidth = 5; c.strokeStyle = INK; c.stroke();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, R * 0.3, 0, 7); c.fill();
      c.restore();
    }
    this.sparks = this.sparks.filter((s) => s.t < s.dur);
  }
  drawParts(c, dt) {
    for (const q of this.parts) {
      q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z = Math.max(0, q.z + q.vz * dt); q.vx *= Math.pow(0.05, dt); q.vz -= 120 * dt;
      const k = q.t / q.dur, p = this.proj(q.x, q.y, q.z);
      c.save(); c.globalAlpha = 1 - Ease.inCubic(k);
      if (q.k === 'dust') { const r = q.r * p.s * (0.6 + Ease.outCubic(k) * 0.6); c.fillStyle = '#dcb67c'; c.beginPath(); c.arc(p.x, p.y, r, 0, 7); c.fill(); c.fillStyle = '#fbeccb'; c.beginPath(); c.arc(p.x - r * 0.1, p.y - r * 0.14, r * 0.84, 0, 7); c.fill(); }
      else if (q.k === 'text') { const sc = Ease.outBack(Math.min(1, k * 4)); c.translate(p.x, p.y); c.scale(sc, sc); this.label(c, q.txt, 0, 0, 24, '#fff', INK); }
      c.restore();
    }
    this.parts = this.parts.filter((q) => q.t < q.dur);
  }
  label(c, txt, x, y, size, fill, stroke, align = 'center') {
    c.font = `900 ${size}px ${FONT}`; c.textAlign = align; c.textBaseline = 'middle';
    c.lineJoin = 'round'; c.lineWidth = size * 0.28; c.strokeStyle = stroke; c.strokeText(txt, x, y); c.fillStyle = fill; c.fillText(txt, x, y);
  }

  drawHud(c, G, dt) {
    G.fighters.forEach((f, i) => {
      const left = i === 0, x0 = left ? 36 : VW - 36, dir = left ? 1 : -1, bw = 420;
      // 失衡值：0% 白 → 50% 黃 → 100% 橘 → 150% 以上紅；條滿＝200%（之後還會繼續加，數字照算）
      const imb = f.imb, ratio = Math.min(1, imb / 200), ghost = this.imbShow[i];
      ghost.target = ratio; if (ghost.value > ratio) { ghost.value = ratio; ghost.velocity = 0; } ghost.step(dt);
      const pop = this.imbPop[i]; pop.target = 1; pop.step(dt);
      const col = imb < 50 ? '#9be08a' : imb < 100 ? '#ffd34d' : imb < 150 ? '#ff9a4d' : '#ff5f6d';
      // 頭像
      const img = this.art[f.def.art.idle]; const pr = 46, px = x0 + dir * pr, py = 58;
      c.save(); c.beginPath(); c.arc(px, py, pr, 0, 7); c.fillStyle = CREAM; c.fill(); c.lineWidth = 5; c.strokeStyle = INK; c.stroke(); c.clip();
      if (img) { const h = pr * 3.2, w = h * img.width / img.height; c.drawImage(img, px - w / 2, py - pr * 0.85, w, h); }
      c.restore();
      // 失衡條（越滿越危險）
      const bx = left ? x0 + pr * 2 + 14 : x0 - pr * 2 - 14 - bw, by = 34;
      c.fillStyle = '#fff'; c.strokeStyle = INK; c.lineWidth = 5; c.beginPath(); c.roundRect(bx, by, bw, 30, 15); c.fill(); c.stroke();
      const fillW = (w, colr) => { if (w <= 0) return; c.fillStyle = colr; c.beginPath(); if (left) c.roundRect(bx + 4, by + 4, Math.max(22, (bw - 8) * w), 22, 11); else c.roundRect(bx + 4 + (bw - 8) * (1 - w), by + 4, Math.max(22, (bw - 8) * w), 22, 11); c.fill(); };
      fillW(ratio, '#fff3c4'); fillW(Math.min(ratio, ghost.value), col);
      c.font = `900 15px ${FONT}`; c.textAlign = left ? 'right' : 'left'; c.textBaseline = 'middle'; c.fillStyle = 'rgba(59,42,34,.5)';
      c.fillText('失衡', left ? bx + bw - 14 : bx + 14, by + 16);
      // 大數字：被打會彈一下；150% 以上會微微晃，提醒快飛出去了
      const wob = imb >= 150 ? Math.sin(this.time * 18) * 0.06 : 0;
      c.save(); c.translate(px, py + 62); c.rotate(wob); c.scale(pop.value, pop.value);
      this.label(c, Math.floor(imb) + '%', 0, 0, 34, col, INK); c.restore();
      this.label(c, f.def.name, left ? bx + 8 : bx + bw - 8, by + 50, 22, '#fff', INK, left ? 'left' : 'right');
      // 大絕能量
      const ew = 220, ex = left ? bx + 90 : bx + bw - 90 - ew, ey = by + 40;
      c.fillStyle = '#fff'; c.lineWidth = 4; c.beginPath(); c.roundRect(ex, ey, ew, 16, 8); c.fill(); c.stroke();
      const full = f.energy >= 100; c.fillStyle = full ? `hsl(${(this.time * 240) % 360},90%,62%)` : '#7ac7ff';
      c.beginPath(); if (left) c.roundRect(ex + 3, ey + 3, (ew - 6) * f.energy / 100, 10, 5); else c.roundRect(ex + 3 + (ew - 6) * (1 - f.energy / 100), ey + 3, (ew - 6) * f.energy / 100, 10, 5); c.fill();
      if (full) this.label(c, '大絕 OK', left ? ex + ew + 10 : ex - 10, ey + 8, 16, '#ffd34d', INK, left ? 'left' : 'right');
      // 勝場
      for (let k = 0; k < G.rules.roundsToWin; k++) { const cx0 = left ? bx + bw - 14 - k * 26 : bx + 14 + k * 26; c.beginPath(); c.arc(cx0, by + 50, 9, 0, 7); c.fillStyle = G.wins[i] > k ? '#ffd34d' : '#fff'; c.fill(); c.lineWidth = 3; c.stroke(); }
    });
    // 時間
    c.fillStyle = CREAM; c.strokeStyle = INK; c.lineWidth = 5; c.beginPath(); c.roundRect(VW / 2 - 46, 22, 92, 66, 20); c.fill(); c.stroke();
    this.label(c, String(Math.ceil(G.roundT)), VW / 2, 56, 38, G.roundT < 10 ? '#ff5f6d' : '#fff', INK);
    if (G.state === 'intro') this.label(c, `第 ${G.round} 回合`, VW / 2, 250, 64 * Ease.outBack(Math.min(1, (1.2 - G.stateT) * 3)), '#fff', INK);
  }
  // 真人那一邊的冷卻與大絕能量：left＝還沒好的比例（0＝可以用）。顯示值用彈簧跟、好了的那一下彈一下
  // 鍵盤的招式列（下面）和觸控按鈕（main.js）都讀這裡的 cdShow／cdPop
  stepCooldowns(G, dt) {
    const f = this.me >= 0 ? G.fighters[this.me] : null; if (!f) return;
    const m = f.def.moves;
    const left = { skill1: f.cd.skill1 / m.skill1.cooldown, skill2: f.cd.skill2 / m.skill2.cooldown, ult: 1 - f.energy / 100 };
    for (const k of Object.keys(left)) {
      const v = Math.max(0, Math.min(1, left[k])), sp = this.cdShow[k], pp = this.cdPop[k];
      sp.target = v; if (v > sp.value + 0.5) { sp.value = v; sp.velocity = 0; }   // 剛放招：馬上變暗，不要慢慢暗
      sp.step(dt);
      const ready = v <= 0; if (ready && !this.cdReady[k]) { pp.value = 1.22; pp.kick(3); } this.cdReady[k] = ready;
      pp.target = 1; pp.step(dt);
    }
  }
  // 招式列（鍵盤玩家）：每一招的按鍵、名字、冷卻。冷卻中變暗、從左邊亮回來
  drawMoveBar(c, G) {
    const f = this.me >= 0 ? G.fighters[this.me] : null;
    if (!f || !this.moveBar || G.state === 'matchEnd') return;
    const m = f.def.moves, H = 40, PAD = 10, KEY = 30, GAP = 10;
    c.save(); c.font = `900 17px ${FONT}`;
    const chips = MOVE_KEYS.map(([k, key]) => { const name = k === 'jump' ? '跳' : m[k].name, kw = Math.max(KEY, c.measureText(key).width + 14); return { k, key, name, kw, w: PAD + kw + 8 + c.measureText(name).width + PAD }; });
    let x = VW / 2 - (chips.reduce((a, ch) => a + ch.w, 0) + GAP * (chips.length - 1)) / 2; const y = VH - 14 - H;
    for (const ch of chips) {
      const has = !!this.cdShow[ch.k], ready = has ? this.cdReady[ch.k] : true, show = has ? Math.max(0, Math.min(1, this.cdShow[ch.k].value)) : 0, pop = has ? this.cdPop[ch.k].value : 1, ult = ch.k === 'ult';
      c.save(); c.translate(x + ch.w / 2, y + H / 2); c.scale(pop, pop); c.translate(-ch.w / 2, -H / 2);
      c.beginPath(); c.roundRect(0, 0, ch.w, H, 14);
      c.fillStyle = ready ? (ult ? `hsl(${(this.time * 240) % 360},90%,78%)` : CREAM) : '#d9cdbd'; c.fill();
      if (!ready) { c.save(); c.clip(); c.fillStyle = ult ? '#bfe3ff' : CREAM; c.fillRect(0, 0, ch.w * (1 - show), H); c.restore(); }
      c.lineWidth = 4; c.strokeStyle = INK; c.beginPath(); c.roundRect(0, 0, ch.w, H, 14); c.stroke();
      // 按鍵帽
      c.beginPath(); c.roundRect(PAD, (H - 26) / 2, ch.kw, 26, 8); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 2.5; c.stroke();
      c.font = `900 ${ch.key.length > 1 ? 14 : 17}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = INK; c.fillText(ch.key, PAD + ch.kw / 2, H / 2 + 1);
      c.font = `900 17px ${FONT}`; c.textAlign = 'left'; c.globalAlpha = ready ? 1 : 0.55; c.fillText(ch.name, PAD + ch.kw + 8, H / 2 + 1);
      c.restore();
      x += ch.w + GAP;
    }
    c.restore();
  }
  drawTips(c, dt) {
    for (const t of this.tips) {
      t.t += dt; const kin = Math.min(1, t.t / 0.3), out = Math.max(0, (t.t - t.dur + 0.22) / 0.22);
      const sc = Ease.outBack(kin) * (1 - Ease.inCubic(Math.min(1, out)));
      if (sc <= 0.01) continue;
      c.save(); c.font = `900 24px ${FONT}`; const w = c.measureText(t.txt).width + 44;
      c.translate(VW / 2, this.moveBar ? VH - 96 : VH - 150); c.scale(sc, sc);
      c.beginPath(); c.roundRect(-w / 2, -24, w, 48, 24); c.fillStyle = '#fff3c4'; c.fill(); c.lineWidth = 4; c.strokeStyle = INK; c.stroke();
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = INK; c.fillText(t.txt, 0, 2);
      c.restore();
    }
    this.tips = this.tips.filter((t) => t.t < t.dur);
  }
  drawBanners(c, dt) {
    for (const b of this.banners) {
      b.t += dt; const kin = Math.min(1, b.t / 0.35), out = Math.max(0, (b.t - b.dur + 0.25) / 0.25);
      const sc = Ease.outBack(kin) * (1 - Ease.inBack(Math.min(1, out)) * 0.9);
      c.save(); c.translate(VW / 2, b.kind === 'small' ? 170 : 300); c.scale(sc, sc); c.rotate(-0.04);
      this.label(c, b.txt, 0, 0, b.kind === 'small' ? 46 : b.kind === 'win' ? 84 : 110, b.color, INK);
      c.restore();
    }
    this.banners = this.banners.filter((b) => b.t < b.dur);
  }
}
