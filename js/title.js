// 標題畫面的舞台：選到哪個世界，背景就是哪個世界；沙沙和這個世界的夥伴站在前面，加入的人會跳起來揮手。
import { Spring } from './feel.js';
import { Scene } from './scene.js';
import { VH } from './view.js';

const INK = '#3a2a1e', THEME = { 1: 'town', 2: 'farm', 3: 'pond', 4: 'snow', 5: 'valley', 6: 'street' };
// 前景小丘：[底色, 深處, 頂面, 頂面下緣]
const HILL = { town: ['#efcf98', '#c99a6c', '#fbe5b6'], farm: ['#cf9a73', '#94614c', '#f6d877'], pond: ['#bda388', '#7f7a72', '#7cc487'], snow: ['#b9c8de', '#7f97c0', '#fdfeff'], valley: ['#d9c6a2', '#a08a78', '#93d26f'], street: ['#dd8a74', '#a8685a', '#ece2d2'] };

export class TitleStage {
  constructor(canvas, renderer) {
    this.cv = canvas; this.c = canvas.getContext('2d'); this.R = renderer; this.time = 0; this.scenes = {}; this.who = ''; this.sparks = [];
    this.fx = [0, 1].map(() => ({ bones: null, laughT: 0, walk: 0, sq: new Spring(1, 380, 12), jump: 0, vy: 0 }));
    this.enter = new Spring(0, 120, 13);
  }
  // 世界換了：夥伴從旁邊跳進來
  set(world, partner) {
    if (this.world === world) return;
    this.world = world; this.theme = THEME[world] || 'town';
    if (!this.scenes[world]) { const ks = Object.keys(this.scenes); if (ks.length > 1) delete this.scenes[ks[0]]; this.scenes[world] = new Scene(this.theme, 'day', world + '-1'); }   // 最多留兩張背景（手機記憶體小）
    if (this.who !== partner) { this.who = partner; this.fx[1].bones = null; this.enter.value = 0; this.enter.velocity = 0; this.enter.target = 1; }
  }
  hop(i) { this.fx[i].vy = -620; this.fx[i].sq.value = 0.8; this.pop = i; }
  // spots：兩個角色腳踩的位置與身高（CSS 像素），由版面決定
  draw(dt, joined, spots) {
    const c = this.c, w = innerWidth, h = innerHeight, d = Math.min(2, devicePixelRatio || 1);
    if (this.cv.width !== Math.round(w * d) || this.cv.height !== Math.round(h * d)) { this.cv.width = Math.round(w * d); this.cv.height = Math.round(h * d); }
    this.time += dt; this.enter.step(dt);
    const sc = this.scenes[this.world]; if (!sc) return;
    // 背景：以高度為準放滿整個螢幕，超寬的螢幕再放大
    const VW = Math.round(Math.max(960, Math.min(1600, VH * w / h))), k = Math.max(w / VW, h / VH), ox = (w - VW * k) / 2, oy = h - VH * k, cam = 27 + Math.sin(this.time * 0.05) * 2.4;
    c.setTransform(d * k, 0, 0, d * k, ox * d, oy * d); sc.draw(c, VW, cam, 6, this.time);
    c.setTransform(d, 0, 0, d, 0, 0);
    const gy = spots[0].y, H = spots[0].h, hill = (x) => gy + H * 0.05 + Math.pow((x - (spots[0].x + spots[1].x) / 2) / Math.max(260, w * 0.62), 2) * H * 0.9 + Math.sin(x * 0.012) * 3;
    const [base, deep, cap] = HILL[this.theme], path = (o) => { c.beginPath(); c.moveTo(-10, h + 20); for (let x = -10; x <= w + 10; x += 12) c.lineTo(x, hill(x) + o); c.lineTo(w + 10, h + 20); c.closePath(); };
    const lw = Math.max(2.5, H * 0.022), g = c.createLinearGradient(0, gy, 0, h); g.addColorStop(0, base); g.addColorStop(1, deep);
    path(0); c.fillStyle = cap; c.fill(); c.strokeStyle = INK; c.lineWidth = lw; c.stroke();
    path(H * 0.12); c.fillStyle = g; c.fill();
    c.strokeStyle = 'rgba(255,253,244,.9)'; c.lineWidth = lw * 1.1; c.beginPath(); for (let x = -10; x <= w + 10; x += 12) c.lineTo(x, hill(x) + lw * 1.3); c.stroke();
    // 燈柱和一堆金沙袋
    const R = this.R, lx = spots[0].x - H * 0.78; if (lx > H * 0.4) this.lampPost(c, lx, hill(lx) + 2, H); this.sacks(c, (spots[0].x + spots[1].x) / 2, hill((spots[0].x + spots[1].x) / 2) + H * 0.05, H * 0.3);
    for (let i = 0; i < 2; i++) this.actor(c, i, dt, joined[i], spots[i], hill);
    this.sparks = this.sparks.filter((p) => (p.t += dt) < p.d); for (const p of this.sparks) { p.vy += 900 * dt; p.x += p.vx * dt; p.y += p.vy * dt; R.drawStar(c, p.x, p.y, p.r * (1 - (p.t / p.d) ** 2), p.c); }
    c.setTransform(d * k, 0, 0, d * k, ox * d, oy * d); sc.drawOver(c, VW, cam, 6, this.time);
  }
  actor(c, i, dt, on, s, hill) {
    const R = this.R, f = this.fx[i], id = i ? this.who : 'sasa', rig = R.rigReady(id), big = (R.heights[id] || 1.1) / (R.heights.hulu || 1.4), H = s.h * (i ? Math.max(0.82, big) : 0.86);
    f.sq.step(dt); f.vy += 2300 * dt; f.jump += f.vy * dt; if (f.jump >= 0) { if (f.vy > 300) { f.sq.value = 0.8; f.sq.kick(3); } f.jump = 0; f.vy = 0; if (this.pop === i && f.sq.value < 0.9) { this.pop = -1; for (let k = 0; k < 9; k++) this.sparks.push({ x: s.x, y: hill(s.x) - H * 0.4, vx: (Math.random() - 0.5) * 420, vy: -260 - Math.random() * 260, r: 7 + Math.random() * 7, t: 0, d: 0.8, c: i ? '#9ad8b4' : '#ffd66b' }); } }
    const x = s.x + (i ? (1 - this.enter.value) * H * 1.6 : 0), y = hill(s.x) + s.h * 0.03, k = Math.max(0.3, 1 + f.jump / H), pose = on ? 'win' : 'idle';
    c.fillStyle = 'rgba(58,42,30,.26)'; c.beginPath(); c.ellipse(x, y, H * 0.36 * k, H * 0.055 * k, 0, 0, 7); c.fill();
    const sq = Math.max(0.7, Math.min(1.3, f.sq.value)) + Math.sin(this.time * 2.6 + i * 1.4) * 0.014;
    c.save(); c.translate(x, y + f.jump); c.scale((i ? -1 : 1) / Math.sqrt(sq), sq);
    if (rig) R.drawRig(c, rig, f, pose, false, H, dt, i); else { const im = R.art[id + (on ? '_laugh' : '_stand')]; if (im) { const w = H * im.width / im.height; c.drawImage(im, -w / 2, -H, w, H); } }
    c.restore();
  }
  lampPost(c, x, y, H) {
    const u = H * 0.5; c.lineJoin = 'round'; c.strokeStyle = INK; c.lineWidth = u * 0.055; c.fillStyle = '#b97a3e';
    c.beginPath(); c.roundRect(x - u * 0.06, y - u * 2.1, u * 0.12, u * 2.1, 4); c.fill(); c.stroke(); c.beginPath(); c.roundRect(x - u * 0.55, y - u * 2.12, u * 0.62, u * 0.1, 4); c.fill(); c.stroke(); c.fillStyle = '#cfc2b2'; c.beginPath(); c.roundRect(x - u * 0.2, y - u * 0.14, u * 0.4, u * 0.18, 4); c.fill(); c.stroke();
    this.R.paperLantern(c, x - u * 0.42, y - u * 1.55, u * 0.23, u * 0.28, 1, Math.sin(this.time * 1.8) * 0.07);
  }
  // 中間那袋金沙：這款遊戲要搬的東西，放在兩個人中間
  sacks(c, x, y, s) {
    const lw = s * 0.075; c.lineJoin = 'round'; c.strokeStyle = INK; c.lineWidth = lw;
    c.fillStyle = 'rgba(58,42,30,.22)'; c.beginPath(); c.ellipse(x, y, s * 1.15, s * 0.16, 0, 0, 7); c.fill();
    const grain = (gx, gy, r) => { c.fillStyle = '#ffd66b'; c.beginPath(); c.arc(gx, gy, r, 0, 7); c.fill(); c.stroke(); c.fillStyle = 'rgba(255,255,255,.75)'; c.beginPath(); c.arc(gx + r * 0.3, gy - r * 0.3, r * 0.25, 0, 7); c.fill(); };
    c.lineWidth = lw * 0.8; for (const [a, b, r] of [[-0.34, -1.2, 0.2], [0.34, -1.18, 0.2], [0, -1.32, 0.26], [-0.14, -1.14, 0.2], [0.18, -1.12, 0.2]]) grain(x + a * s, y + b * s, r * s);
    c.lineWidth = lw; const g = c.createLinearGradient(x - s, 0, x + s, 0); g.addColorStop(0, '#b98657'); g.addColorStop(0.6, '#dcae78'); g.addColorStop(1, '#f1cd98'); c.fillStyle = g;
    c.beginPath(); c.moveTo(x - s * 0.52, y - s * 1.04); c.bezierCurveTo(x - s * 1.12, y - s * 0.7, x - s * 1.06, y, x - s * 0.66, y); c.lineTo(x + s * 0.66, y); c.bezierCurveTo(x + s * 1.06, y, x + s * 1.12, y - s * 0.7, x + s * 0.52, y - s * 1.04); c.quadraticCurveTo(x, y - s * 0.9, x - s * 0.52, y - s * 1.04); c.fill(); c.stroke();
    c.fillStyle = '#fff6e4'; c.beginPath(); c.arc(x, y - s * 0.46, s * 0.27, 0, 7); c.fill(); c.lineWidth = lw * 0.8; c.stroke(); c.fillStyle = '#e8a93a'; const q = s * 0.12; c.beginPath(); c.moveTo(x - q, y - s * 0.46 - q * 1.3); c.lineTo(x + q, y - s * 0.46 - q * 1.3); c.lineTo(x - q, y - s * 0.46 + q * 1.3); c.lineTo(x + q, y - s * 0.46 + q * 1.3); c.closePath(); c.fill();
    c.lineWidth = lw * 0.7; grain(x - s * 1.1, y - s * 0.12, s * 0.15); grain(x + s * 1.08, y - s * 0.1, s * 0.13);
  }
}
