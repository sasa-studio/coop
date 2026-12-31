// 燈節夜（1-9～1-11）的燈光：沙上的小燭燈、燈籠照亮地面和角色、影子往燈的反方向拉長、草被走過會壓低再彈回。
// 只畫畫面，不改規則。單位是格（跟 sim 一樣），畫的時候才換成畫面座標。
import { Ease, Spring } from './feel.js';

const TAU = Math.PI * 2, P = 72, INK = '#3a2a1e';
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return [c, c.getContext('2d')]; };
export const NIGHT = {
  flag: { r: 4.8, a: 0.7 }, door: { r: 4.2, a: 0.6 }, candle: { r: 2.9, a: 0.72 }, gold: { r: 1.5, a: 0.4 }, bottle: { r: 2.4, a: 0.5 },   // 照多遠（格）、多亮
  every: 6,          // 大約每幾格放一盞小燭燈
  grass: 0.62,       // 站得上去的地面有多少比例長草
  shadow: 2.4,       // 影子最多拉長幾格
  near: 0.85,        // 離草多近算踩到（格）
};

// 一個位置受到哪盞燈照（取最亮的那盞）：k＝0～1 多亮、dx/dy＝往燈的方向（單位向量）
export function lightAt(lights, x, y) {
  let best = { k: 0, dx: 0, dy: -1, d: 0 };
  for (const l of lights) {
    if (l.on <= 0.02) continue; const dx = l.x - x, dy = l.y - y, d = Math.hypot(dx, dy), k = (1 - Ease.inOutCubic(Math.min(1, d / l.r))) * l.on;
    if (k > best.k) best = { k, dx: d ? dx / d : 0, dy: d ? dy / d : -1, d };
  }
  return best;
}
// 影子：燈在左就往右拉、離燈越遠拉越長（太遠照不到就縮回腳底）。回傳往右幾格
export function shadowReach(L) { return -L.dx * Math.min(1, L.k * 3) * NIGHT.shadow * Math.min(1, 0.25 + L.d / 4); }
// 影子不能畫到懸空的地方：沿著腳下的地面走，走到沒有地為止
export function clampReach(solid, x, row, reach) {
  const s = Math.sign(reach); let far = 0; for (let k = 0.2; k <= Math.abs(reach) + 0.01; k += 0.2) { if (!solid(Math.floor(x + s * (k + 0.25)), row)) break; far = k; }
  return s * Math.min(Math.abs(reach), far);
}

export class NightFx {
  constructor(theme = 'town', cave = false) { this.theme = cave ? 'cave' : theme; this.cave = cave; this.lilies = []; this.tufts = []; this.candles = []; this.lights = []; this.time = 0; }
  // 換關時：spots＝可以放小東西的地面 [{c, r}]（已經避開機關），h(c, r, k)＝固定的 0～1 亂數
  plant(spots, h) {
    this.tufts = []; this.candles = []; let last = -99;
    for (const { c, r } of [...spots].sort((a, b) => a.c - b.c)) {
      if (c - last >= NIGHT.every && h(c, r, 70) < 0.6) { last = c; this.candles.push({ x: c + 0.35 + h(c, r, 71) * 0.3, y: r, r: NIGHT.candle.r, ph: h(c, r, 72) * 9 }); continue; }
      if (h(c, r, 73) > NIGHT.grass) continue;
      const n = 1 + Math.floor(h(c, r, 74) * 2.4);
      for (let i = 0; i < n; i++) this.tufts.push({ x: c + (i + 0.25 + h(c, r, 75 + i) * 0.5) / n, y: r, v: Math.floor(h(c, r, 80 + i) * 3), s: 0.75 + h(c, r, 84 + i) * 0.5, front: h(c, r, 88 + i) < 0.4, bend: new Spring(0, 190, 8), low: new Spring(0, 240, 10), ph: c * 0.7 + i });
    }
  }
  step(R, dt) {
    this.time += dt; const sim = R.sim, t = this.time, L = this.lights = [];
    sim.flags.forEach((f, i) => { if (sim.cpIndex >= i) L.push({ x: f.x + 0.86, y: f.y - 0.42, r: NIGHT.flag.r, a: NIGHT.flag.a, on: Math.max(0, Math.min(1.15, R.flagK[i].value)) * (0.96 + 0.04 * Math.sin(t * 3 + i)) }); });
    if (sim.door && sim.doorReady()) L.push({ x: sim.door.x + 1, y: sim.door.y + 0.95, r: NIGHT.door.r, a: NIGHT.door.a, on: 1 });
    const low = R.slow > 0;   // 跟不上的電腦：金沙不另外發光、草只畫一層
    if (!low) for (const g of sim.golds) if (!g.got) L.push({ x: g.x + 0.5, y: g.y + 0.5, r: NIGHT.gold.r, a: NIGHT.gold.a, on: 0.75 });
    for (const q of sim.bottles) if (!q.got) L.push({ x: q.x + 0.5, y: q.y + 0.5, r: NIGHT.bottle.r, a: NIGHT.bottle.a, on: 0.9 });
    for (const q of this.candles) L.push({ x: q.x, y: q.y - 0.35, r: q.r, a: NIGHT.candle.a, on: 0.9 + 0.06 * Math.sin(t * 7 + q.ph) + 0.04 * Math.sin(t * 12.7 + q.ph) });
    for (const q of this.lilies) L.push({ x: q.x, y: q.y, r: 2.4, a: 0.55, on: 0.9 + 0.08 * Math.sin(t * 5 + q.x) });   // 水上的荷花燈
    // 草：有人踩在上面就往外倒、壓低；走過去再彈回來
    const x0 = R.cam.x.value - 16, x1 = R.cam.x.value + 16;
    for (const g of this.tufts) {
      if (g.x < x0 || g.x > x1) continue; let b = 0, low = 0;
      for (const p of sim.players) {
        if (p.state !== 'play' || Math.abs(p.y - g.y) > 0.5) continue; const d = g.x - p.x, w = NIGHT.near * (0.7 + p.w * 0.5); if (Math.abs(d) > w) continue;
        const k = 1 - Ease.inOutCubic(Math.abs(d) / w); b += (d >= 0 ? 1 : -1) * k * 0.8 + p.vx * 0.05 * k; low = Math.max(low, k);
      }
      g.bend.target = Math.max(-1.1, Math.min(1.1, b)); g.low.target = low * 0.55; g.bend.step(dt); g.low.step(dt);
    }
  }
  art() {
    if (this.pic) return this.pic; const th = this.theme, cols = { snow: [['#8096c0', '#c4d4f0'], ['#e0b48c', '#fff0d4']], cave: [['#7a5c48', '#a07c58'], ['#d09a50', '#f6d68c']], pond: [['#3f7c70', '#69a48a'], ['#a8b45c', '#e8e08c']], valley: [['#4f7a78', '#7aa88c'], ['#b4b05c', '#eee090']] }[th] || [['#5f7c78', '#7f9c8c'], ['#c9a45c', '#f3dc92']];
    const shell = { snow: ['#ffffff', '#c4e4ff', '#7fa8dc'], pond: ['#fff0c8', '#f7b0bc', '#d0708c'], valley: ['#fff6c0', '#a4d8a0', '#4f9078'], street: ['#ffe9a0', '#f08a5c', '#c8443c'] }[th] || ['#ffe9a0', '#ffb45e', '#d9764a'];   // 每個世界的小燭燈換一種殼：冰燈、荷花燈、綠玻璃、紅紙
    // 草：每種三款，冷色一張、被燈照到的暖色一張
    const tuft = (v, [a, b]) => {
      const [cv, o] = mk(P, P * 0.7), bx = P / 2, by = P * 0.68; o.lineJoin = 'round'; o.strokeStyle = INK; o.lineWidth = P * 0.05;
      const B = [[[-0.2, -0.24], [0.19, -0.26], [-0.08, -0.44], [0.07, -0.38], [0, -0.56]], [[-0.24, -0.2], [0.14, -0.3], [-0.12, -0.36], [0.02, -0.46]], [[-0.16, -0.3], [0.24, -0.22], [0.12, -0.42], [-0.02, -0.5], [-0.26, -0.18]]][v];
      const leaf = ([dx, dy], fn) => { o.beginPath(); o.moveTo(bx + dx * P * 0.25 - P * 0.045, by); o.quadraticCurveTo(bx + dx * P * 0.3 - P * 0.03, by + dy * P * 0.6, bx + dx * P, by + dy * P); o.quadraticCurveTo(bx + dx * P * 0.6 + P * 0.035, by + dy * P * 0.5, bx + dx * P * 0.25 + P * 0.045, by); o.closePath(); fn.call(o); };
      for (const q of B) leaf(q, o.stroke); B.forEach((q, i) => { o.fillStyle = i % 2 ? b : a; leaf(q, o.fill); }); return cv;
    };
    const glow = (stops) => { const [cv, o] = mk(256, 256), g = o.createRadialGradient(128, 128, 2, 128, 128, 128); for (const [k, c] of stops) g.addColorStop(k, c); o.fillStyle = g; o.fillRect(0, 0, 256, 256); return cv; };
    // 小燭燈：陶碗裡一點沙和火苗，外面一圈剪紙
    const [jar, j] = mk(P, P); j.lineWidth = P * 0.05; j.strokeStyle = INK; j.lineJoin = 'round';
    const g = j.createLinearGradient(0, P * 0.45, 0, P); g.addColorStop(0, shell[0]); g.addColorStop(0.55, shell[1]); g.addColorStop(1, shell[2]); j.fillStyle = g; j.beginPath(); j.moveTo(P * 0.27, P * 0.5); j.lineTo(P * 0.73, P * 0.5); j.quadraticCurveTo(P * 0.76, P * 0.82, P * 0.62, P * 0.97); j.lineTo(P * 0.38, P * 0.97); j.quadraticCurveTo(P * 0.24, P * 0.82, P * 0.27, P * 0.5); j.fill(); j.stroke();
    j.fillStyle = 'rgba(150,62,38,.55)'; for (const q of [0.38, 0.5, 0.62]) { j.beginPath(); j.moveTo(P * q, P * 0.62); j.lineTo(P * (q + 0.045), P * 0.71); j.lineTo(P * q, P * 0.8); j.lineTo(P * (q - 0.045), P * 0.71); j.fill(); }
    j.fillStyle = '#c98a5a'; j.beginPath(); j.roundRect(P * 0.23, P * 0.44, P * 0.54, P * 0.1, P * 0.04); j.fill(); j.stroke();
    return (this.pic = { tufts: cols.map((c) => [0, 1, 2].map((v) => tuft(v, c))), pool: glow([[0, 'rgba(255,184,96,.42)'], [0.12, 'rgba(255,180,92,.46)'], [0.3, 'rgba(255,164,86,.38)'], [0.6, 'rgba(255,136,80,.14)'], [1, 'rgba(255,120,80,0)']]), jar });
  }
  // 地形畫完之後：燈照在牆面和地上的暖光，再放小燭燈和後排的草
  drawBack(c, R, VW) {
    const A = this.art(), S = R.cam.s.value; c.save(); c.globalCompositeOperation = 'lighter';
    for (const l of this.lights) { const [x, y] = R.toScreen(l.x, l.y), r = l.r * S; if (x < -r || x > VW + r || l.on <= 0.02) continue; c.globalAlpha = Math.min(1, l.a * l.on); c.drawImage(A.pool, x - r, y - r, r * 2, r * 2); }
    c.restore();
    for (const q of this.candles) {
      const [x, y] = R.toScreen(q.x, q.y), w = S * 0.5; if (x < -S || x > VW + S) continue; c.drawImage(A.jar, x - w / 2, y - w * 0.97, w, w);
      const f = 1 + 0.12 * Math.sin(this.time * 11 + q.ph) + 0.08 * Math.sin(this.time * 17 + q.ph), h = S * 0.17 * f, fy = y - w * 0.52, lean = Math.sin(this.time * 2.6 + q.ph) * S * 0.02;
      c.fillStyle = '#ff9d4a'; c.beginPath(); c.moveTo(x - S * 0.055, fy); c.quadraticCurveTo(x - S * 0.06, fy - h * 0.6, x + lean, fy - h); c.quadraticCurveTo(x + S * 0.06, fy - h * 0.6, x + S * 0.055, fy); c.fill(); c.fillStyle = '#fff3c0'; c.beginPath(); c.ellipse(x + lean * 0.3, fy - h * 0.3, S * 0.026, h * 0.3, 0, 0, TAU); c.fill();
    }
    this.drawTufts(c, R, VW, false);
  }
  // front＝true：長在角色前面的那幾叢，角色看起來站在草裡
  drawTufts(c, R, VW, front) {
    const A = this.art(), S = R.cam.s.value;
    for (const g of this.tufts) {
      if (g.front !== front) continue; const [x, y] = R.toScreen(g.x, g.y); if (x < -S || x > VW + S) continue;
      if (g.lit === undefined || g.litN !== this.lights.length) { g.lit = Math.min(1, lightAt(this.lights, g.x, g.y - 0.2).k * 1.5); g.litN = this.lights.length; }
      const wind = (Math.sin(this.time * 1.5 + g.ph) * 0.6 + Math.sin(this.time * 2.9 + g.ph * 2.1) * 0.4) * 0.09, w = S * g.s * 0.8, h = w * 0.7;
      c.save(); c.translate(x, y + S * 0.05); c.transform(1, 0, -(g.bend.value + wind), Math.max(0.3, 1 - g.low.value), 0, 0);
      c.drawImage(A.tufts[R.slow && g.lit > 0.5 ? 1 : 0][g.v], -w / 2, -h, w, h); if (g.lit > 0.05 && !R.slow) { c.globalAlpha = g.lit; c.drawImage(A.tufts[1][g.v], -w / 2, -h, w, h); } c.restore();
    }
  }
  // 影子：腳下一塊濃的，加一條往燈反方向拉長的
  drawShadow(c, R, p, row) {
    const L = lightAt(this.lights, p.x, p.y - p.h * 0.6), S = R.cam.s.value, k = Math.max(0.3, 1 - (row - p.y) / 6), [x, y] = R.toScreen(p.x, row);
    const reach = clampReach((q, r) => { const t = R.sim.tileAt(q, r); return t !== '.' && t !== '~'; }, p.x, row, shadowReach(L)) * k, w = p.w * S * 0.62 * k;
    // 雪地上腳底要深一點的藍灰色，白色的角色才站得住
    c.fillStyle = this.theme === 'snow' ? 'rgba(30,42,84,.66)' : 'rgba(24,18,46,.4)'; c.beginPath(); c.ellipse(x, y, w * (this.theme === 'snow' ? 1.12 : 1), S * 0.11 * k, 0, 0, TAU); c.fill();
    if (Math.abs(reach) < 0.15) return; const s = Math.sign(reach), x0 = x - s * w * 0.5, x1 = x + reach * S + s * w * 0.4, h = S * 0.24 * k, g = c.createLinearGradient(x, 0, x1, 0); const al = 0.62 * Math.min(1, L.k * 2.5); g.addColorStop(0, `rgba(24,18,46,${al})`); g.addColorStop(0.65, `rgba(24,18,46,${al * 0.7})`); g.addColorStop(1, 'rgba(24,18,46,0)');
    c.fillStyle = g; c.beginPath(); c.moveTo(x0, y); c.quadraticCurveTo(x0 + s * w * 0.3, y - h * 0.45, x + s * w, y - h * 0.3); c.lineTo(x1, y - h * 0.1); c.lineTo(x1, y + h * 0.9); c.lineTo(x + s * w * 0.8, y + h * 0.8); c.quadraticCurveTo(x0, y + h * 0.7, x0, y); c.fill();
  }
  // 角色：畫在一小張圖上，靠燈那一側描一道暖色亮邊、背光那側壓暗，再貼回去。draw(o)＝照原本的方式畫角色
  lit(c, R, p, draw) {
    const L = lightAt(this.lights, p.x, p.y - p.h * 0.6), S = R.cam.s.value, m = c.getTransform(), [sx, sy] = R.toScreen(p.x, p.y), q = m.transformPoint({ x: sx, y: sy - S * 0.8 });
    const n = Math.ceil(S * 3.6 * m.a), x0 = Math.floor(q.x - n / 2), y0 = Math.floor(q.y - n / 2);
    if (!this.A || this.A.width < n) { [this.A, this.ac] = mk(n * 1.2, n * 1.2); [this.B, this.bc] = mk(n * 1.2, n * 1.2); }
    const a = this.ac, b = this.bc, clean = (o) => { o.setTransform(1, 0, 0, 1, 0, 0); o.globalCompositeOperation = 'source-over'; o.globalAlpha = 1; o.clearRect(0, 0, n, n); };
    clean(a); a.setTransform(m.a, m.b, m.c, m.d, m.e - x0, m.f - y0); draw(a); a.setTransform(1, 0, 0, 1, 0, 0);
    // 沒有燈的地方，月光從右上來，淡淡的冷色
    const moon = L.k < 0.12, dx = moon ? 0.6 : L.dx, dy = moon ? -0.8 : Math.min(-0.15, L.dy), k = moon ? 0.45 : Math.min(1, 0.35 + L.k), w = Math.max(1.5, S * m.a * 0.05), col = moon ? (this.cave ? '#e4c8a4' : '#b9c8ff') : '#ffc46e';
    clean(b); b.drawImage(this.A, 0, 0, n, n, 0, 0, n, n); b.globalCompositeOperation = 'destination-out'; b.drawImage(this.A, 0, 0, n, n, -dx * w, -dy * w, n, n); b.globalCompositeOperation = 'source-in'; b.fillStyle = col; b.fillRect(0, 0, n, n);
    // 先墊一圈深色外框，兩人重疊、站在亮的窗戶前面都分得開
    const e = Math.max(1.2, S * m.a * 0.035); c.save(); c.setTransform(1, 0, 0, 1, 0, 0); { const o = this.bc2 || ([this.C, this.bc2] = mk(1, 1), this.bc2); if (this.C.width < n) this.C.width = this.C.height = n * 1.2; clean(o); o.drawImage(this.A, 0, 0, n, n, 0, 0, n, n); o.globalCompositeOperation = 'source-in'; o.fillStyle = '#2c2148'; o.fillRect(0, 0, n, n); }
    c.globalAlpha = 0.7; for (const [ex, ey] of [[e, 0], [-e, 0], [0, e], [0, -e]]) c.drawImage(this.C, 0, 0, n, n, x0 + ex, y0 + ey, n, n); c.restore();
    const mx = n / 2, my = n / 2, h = S * 0.75 * m.a, g = a.createLinearGradient(mx + dx * h, my + dy * h, mx - dx * h, my - dy * h);
    g.addColorStop(0, moon ? (this.cave ? 'rgba(255,214,160,.1)' : 'rgba(150,170,255,.12)') : `rgba(255,190,96,${0.34 * k})`); g.addColorStop(0.5, 'rgba(60,50,120,.04)'); g.addColorStop(1, 'rgba(36,34,96,.34)');
    a.globalCompositeOperation = 'source-atop'; a.fillStyle = g; a.fillRect(0, 0, n, n); a.globalAlpha = k; a.drawImage(this.B, 0, 0, n, n, 0, 0, n, n); a.globalAlpha = 1; a.globalCompositeOperation = 'source-over';
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(this.A, 0, 0, n, n, x0, y0, n, n); c.restore();
  }
}
