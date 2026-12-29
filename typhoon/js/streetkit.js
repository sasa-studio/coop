// 街屋零件：把每一棟店屋的正面拆成零件（磁磚牆、窗框、窗台、雨遮、鐵窗、冷氣、橫式招牌、遮陽棚、騎樓燈、柱腳、盆栽）
// 一塊一塊做成立體的，再拼上去。做法與尺寸來自 2026-12-18 定稿的三張目標圖。
// 只影響畫面：不增加任何碰撞，規則檔（citydata.js、sim.js）完全沒動；比較突出的零件都在 2.2 公尺以上，地上的小東西都貼著柱子或牆。
// 效能：一個街區合成一個網格、一次繪圖；離玩家遠的街區整塊不畫，露出底下 citymesh.js 的貼圖外牆（顏色一樣，看不出切換）。
import * as THREE from 'three';
import { GeoBuf, shutMax } from './citymesh.js';
import { toon } from './toon.js';
import { rng } from './util.js';
import { SIGNS } from './citydata.js';
import * as TX from './textures.js';
import { lotStyle } from './streetstyle.js';

const SHOW = 66, CAST = 34, NEAR = 38;   // 公尺：街區邊緣離玩家多遠以內才畫、才有影子、才放沙包和膠帶
const C = (h) => new THREE.Color(h);

class KitBuf extends GeoBuf {
  constructor() { super(); this.g = []; this.storm = null; }
  // 街屋座標：s 沿著門面、y 往上、o 往街上（門面＝0，往裡是負的）
  at(l) { this.ox = l.fx; this.oz = l.fz; this.dx = l.dir[0]; this.dz = l.dir[1]; this.tx = l.dir[1]; this.tz = -l.dir[0]; return this; }
  w(s, y, o) { return [this.ox + this.tx * s + this.dx * o, y, this.oz + this.tz * s + this.dz * o]; }
  turn(s, y, o) { return [this.tx * s + this.dx * o, y, this.tz * s + this.dz * o]; }
  // 四個點（街屋座標、逆時針）＋法線；cols 可以給四個不同的顏色（假的陰影漸層）
  face(p, nrm, col, uv = null, glow = 0) {
    const base = this.count, cs = Array.isArray(col) ? col : [col, col, col, col], N = this.turn(...nrm);
    p.forEach((q, k) => { this.p.push(...this.w(...q)); this.n.push(...N); this.c.push(cs[k].r, cs[k].g, cs[k].b); const t = uv ? uv[k] : TX.KIT_WHITE; this.uv.push(t[0], t[1]); this.g.push(glow); });
    this.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  // 方塊：背面貼著牆，看不到就不做
  bx(s0, y0, o0, s1, y1, o1, col, { glow = 0, skip = '', under = 0.58, sides = 0.82 } = {}) {
    // 側面、底面先畫暗一點（手工的假陰影）：卡通光影只有三階，光靠它分不出零件的前後
    const sc = col.clone().multiplyScalar(sides);
    this.face([[s0, y0, o1], [s1, y0, o1], [s1, y1, o1], [s0, y1, o1]], [0, 0, 1], col, null, glow);
    if (!skip.includes('t')) this.face([[s0, y1, o1], [s1, y1, o1], [s1, y1, o0], [s0, y1, o0]], [0, 1, 0], col, null, glow);
    if (!skip.includes('b')) this.face([[s0, y0, o0], [s1, y0, o0], [s1, y0, o1], [s0, y0, o1]], [0, -1, 0], col.clone().multiplyScalar(under), null, glow);
    if (!skip.includes('s')) {
      this.face([[s1, y0, o1], [s1, y0, o0], [s1, y1, o0], [s1, y1, o1]], [1, 0, 0], sc, null, glow);
      this.face([[s0, y0, o0], [s0, y0, o1], [s0, y1, o1], [s0, y1, o0]], [-1, 0, 0], sc, null, glow);
    }
  }
  geo2(g, s, y, o, sx, sy, sz, col) {
    const gg = g.index ? g.toNonIndexed() : g, P = gg.attributes.position, N = gg.attributes.normal, base = this.count;
    for (let k = 0; k < P.count; k++) {
      this.p.push(...this.w(s + P.getX(k) * sx, y + P.getY(k) * sy, o + P.getZ(k) * sz));
      this.n.push(...this.turn(N.getX(k), N.getY(k), N.getZ(k))); this.c.push(col.r, col.g, col.b); this.uv.push(...TX.KIT_WHITE); this.g.push(0); this.i.push(base + k);
    }
  }
  build() {
    const g = new THREE.BufferGeometry(), F = (a, k) => new THREE.Float32BufferAttribute(a, k);
    g.setAttribute('position', F(this.p, 3)); g.setAttribute('normal', F(this.n, 3)); g.setAttribute('uv', F(this.uv, 2)); g.setAttribute('color', F(this.c, 3)); g.setAttribute('glow', F(this.g, 1));
    g.setIndex(this.i); g.computeBoundingSphere(); return g;
  }
}

const bagGeo = new THREE.CapsuleGeometry(0.15, 0.3, 1, 5).rotateZ(Math.PI / 2);
const potGeo = new THREE.CylinderGeometry(1, 0.72, 1, 7, 1), bushGeo = new THREE.IcosahedronGeometry(1, 0), fanGeo = new THREE.CircleGeometry(1, 10);

const shade = (c, k) => c.clone().multiplyScalar(k), E = 0.03;

// 二樓以上：牆、樓板線、窗、鐵窗、冷氣、陽台。st 是這棟的樣式；l 只要有 w、floors、fh
function buildUpper(b, l, i, st) {
  const r = st.r, W = l.w / 2, fh = l.fh, H = l.floors * fh;
  const wall = C(st.wall), trim = C(st.trim), frame = C(st.frame), dark = C('#4a3830');

  // 牆面：磁磚，每層樓下緣稍微暗一點（雨水和灰塵的痕跡，也當假的接觸陰影）
  for (let f = 1; f < l.floors; f++) {
    const y0 = f * fh, y1 = y0 + fh, lo = shade(wall, 0.84), hi = shade(wall, f === l.floors - 1 ? 1 : 0.95);
    b.face([[-W, y0, E], [W, y0, E], [W, y1, E], [-W, y1, E]], [0, 0, 1], [lo, lo, hi, hi], TX.kitTileUV(l.w, fh, i));
    b.bx(-W, y0 - 0.1, 0, W, y0 + 0.08, 0.13, trim, { skip: 's' });
  }
  // 屋頂收邊
  b.bx(-W - 0.02, H + 0.52, -0.3, W + 0.02, H + 0.68, 0.16, trim);
  // 落水管
  const ps = r() < 0.5 ? -1 : 1;
  b.bx(ps * (W - 0.16) - 0.05, fh, E, ps * (W - 0.16) + 0.05, H + 0.5, 0.15, shade(trim, 0.86), { skip: 'tb' });

  // 窗
  const n = Math.max(1, Math.round((l.w - 0.7) / 2.5)), pitch = (l.w - 0.7) / n, ww = Math.min(1.75, pitch - 0.5) / 2, wh = 1.42;
  for (let f = 1; f < l.floors; f++) {
    const y0 = f * fh + 0.95, y1 = y0 + wh, bal = st.balcony && f === 1;
    for (let k = 0; k < n; k++) {
      const s = -W + 0.35 + pitch * (k + 0.5), lit = r() < 0.55, x0 = s - ww, x1 = s + ww;
      const top = C(lit ? '#5c7583' : '#43596a'), bot = C(lit ? '#a9b9b6' : '#8aa0a6');
      b.face([[x0, y0, 0.05], [x1, y0, 0.05], [x1, y1, 0.05], [x0, y1, 0.05]], [0, 0, 1], [bot, bot, top, top], null, lit ? 1.8 : 1.04);
      if (lit) { const cu = C('#e9d2a8'); b.face([[x0, y0, 0.06], [x0 + ww * 0.42, y0, 0.06], [x0 + ww * 0.3, y1, 0.06], [x0, y1, 0.06]], [0, 0, 1], cu, null, 0.75); }
      for (const [a, c, d, e] of [[x0 - 0.09, y0, x0, y1], [x1, y0, x1 + 0.09, y1], [s - 0.035, y0, s + 0.035, y1]]) b.bx(a, c, E, d, e, 0.14, frame, { skip: 'tb' });
      b.bx(x0 - 0.09, y1, E, x1 + 0.09, y1 + 0.09, 0.14, frame, { skip: 's' });
      if (!bal) b.bx(x0 - 0.16, y0 - 0.14, E, x1 + 0.16, y0, 0.27, trim);
      if (st.hood) b.bx(x0 - 0.2, y1 + 0.16, E, x1 + 0.2, y1 + 0.26, 0.5, shade(trim, 0.97));
      // 防颱：玻璃貼米字膠帶（只在颱風前夜和颱風天出現）
      if (f <= 3 && (i * 5 + f * 3 + k) % 9 < 4) for (const side of [-1, 1]) for (const d of [-1, 1]) {
        const c = s + side * ww * 0.52, h = ww * 0.4, t = 0.05, a = d > 0 ? y0 + 0.08 : y1 - 0.08, e = d > 0 ? y1 - 0.08 : y0 + 0.08;
        const q = [[c - h - t, a, 0.1], [c - h + t, a, 0.1], [c + h + t, e, 0.1], [c + h - t, e, 0.1]];
        b.storm.at(l).face(d > 0 ? q : q.reverse(), [0, 0, 1], C('#e8d9b8'), null, 0.35);
      }
      if (st.cage && !bal && r() < 0.8) {
        // 鐵窗：凸出來的籠子，裡面放盆栽
        const cg = C(st.frame === '#f3ead8' ? '#e9e4d8' : '#8d9a94'), o1 = 0.55;
        b.bx(x0 - 0.12, y0 - 0.12, E, x1 + 0.12, y0 - 0.05, o1, cg); b.bx(x0 - 0.12, y1 + 0.02, E, x1 + 0.12, y1 + 0.08, o1, cg);
        for (let q = 0; q <= 6; q++) { const a = x0 - 0.1 + (x1 - x0 + 0.2) * q / 6; b.face([[a - 0.018, y0 - 0.05, o1], [a + 0.018, y0 - 0.05, o1], [a + 0.018, y1 + 0.02, o1], [a - 0.018, y1 + 0.02, o1]], [0, 0, 1], cg); }
        if (r() < 0.6) b.geo2(bushGeo, s + r.range(-0.4, 0.4), y0 + 0.12, 0.36, 0.26, 0.2, 0.16, C(r.pick(['#5f9a57', '#7fb060'])));
      } else if (r() < 0.38 && !bal) {
        // 冷氣室外機：架在窗戶下面
        const a = s + (r() < 0.5 ? -0.3 : 0.3), y = f * fh + 0.22, ac = C('#ece6d8');
        b.bx(a - 0.4, y, E, a + 0.4, y + 0.54, 0.42, ac); b.geo2(fanGeo, a + 0.1, y + 0.27, 0.43, 0.2, 0.2, 1, C('#8b8a84'));
        b.bx(a - 0.42, y - 0.06, E, a + 0.42, y, 0.46, dark, { skip: 's' });
      }
    }
    if (bal) {
      // 陽台：樓板＋欄杆＋盆栽
      const y = f * fh, o = 0.85, rail = frame;
      b.bx(-W + 0.2, y - 0.04, 0, W - 0.2, y + 0.1, o, trim);
      b.bx(-W + 0.2, y + 0.92, o - 0.07, W - 0.2, y + 0.99, o, rail);
      const m = Math.round((l.w - 0.4) / 0.24);
      for (let q = 0; q <= m; q++) { const a = -W + 0.22 + (l.w - 0.44) * q / m; b.face([[a - 0.02, y + 0.1, o - 0.03], [a + 0.02, y + 0.1, o - 0.03], [a + 0.02, y + 0.92, o - 0.03], [a - 0.02, y + 0.92, o - 0.03]], [0, 0, 1], rail); }
      for (let q = 0; q < 2; q++) { const a = r.range(-W + 0.6, W - 0.6); b.geo2(bushGeo, a, y + 1.12, o - 0.05, 0.3, 0.22, 0.18, C(r.pick(['#6aa65c', '#e07a6a', '#8fbf63']))); }
    }
  }

}

// 街角的側面：以前是一整片沒有東西的牆
function buildSide(b, city, l, i, side) {
  const st = lotStyle(city, i), inX = -l.dir[0], inZ = -l.dir[1], tx = l.dir[1] * side, tz = -l.dir[0] * side;
  const v = { dir: [tx, tz], fx: l.fx + tx * l.w / 2 + inX * l.d / 2, fz: l.fz + tz * l.w / 2 + inZ * l.d / 2, w: l.d, floors: l.floors, fh: l.fh };
  st.balcony = false; b.at(v); buildUpper(b, v, i + 3, st);
  // 一樓：磁磚腰牆、一扇小鐵窗、佈告欄。騎樓那一段是空的，讓開
  const W = l.d / 2, wall = C(st.wall), trim = C(st.trim), dark = C('#4a3830'), flip = b.tx * inX + b.tz * inZ, s0 = flip > 0 ? -W + l.ad : -W, s1 = flip > 0 ? W : W - l.ad;
  b.face([[s0, 0.16, E], [s1, 0.16, E], [s1, l.fh, E], [s0, l.fh, E]], [0, 0, 1], [shade(wall, 0.78), shade(wall, 0.78), shade(wall, 0.92), shade(wall, 0.92)], TX.kitTileUV(s1 - s0, l.fh, i + 5));
  b.bx(s0, 0.16, 0, s1, 0.95, 0.07, C('#8f5140')); b.bx(s0, 0.93, 0, s1, 1.0, 0.1, trim, { skip: 's' });
  const m = (s0 + s1) / 2;
  b.bx(m - 2.6, 1.35, E, m - 1.1, 2.5, 0.12, dark); b.face([[m - 2.5, 1.45, 0.13], [m - 1.2, 1.45, 0.13], [m - 1.2, 2.4, 0.13], [m - 2.5, 2.4, 0.13]], [0, 0, 1], C('#8aa0a6'), null, 1.8);
  b.bx(m + 0.8, 1.3, E, m + 2.9, 2.55, 0.1, C('#5f7a63')); b.face([[m + 0.9, 1.4, 0.11], [m + 2.8, 1.4, 0.11], [m + 2.8, 2.45, 0.11], [m + 0.9, 2.45, 0.11]], [0, 0, 1], C('#d9c49a'));
  [['#f7ecd2', 0.98, 1.5, 0.5, 0.8], ['#d9583f', 1.58, 1.75, 0.46, 0.6], ['#e6b04c', 2.14, 1.5, 0.56, 0.42], ['#7fa6b0', 2.2, 1.98, 0.42, 0.4]].forEach(([c, s, y, w, h]) => b.face([[m + s, y, 0.12], [m + s + w, y, 0.12], [m + s + w, y + h, 0.12], [m + s, y + h, 0.12]], [0, 0, 1], C(c)));
}

// 停著的機車：車頭朝 +s 或 -s
const tireGeo = new THREE.CylinderGeometry(1, 1, 1, 9).rotateX(Math.PI / 2);
function parkedScooter(b, s, o, f, col) {
  const Y = 0.19, dark = C('#3a3432'), box = (s0, y0, o0, s1, y1, o1, c) => b.bx(s + Math.min(s0 * f, s1 * f), Y + y0, o + o0, s + Math.max(s0 * f, s1 * f), Y + y1, o + o1, c);
  for (const w of [-0.62, 0.62]) { b.geo2(tireGeo, s + w * f, Y + 0.25, o, 0.25, 0.25, 0.12, dark); b.geo2(fanGeo, s + w * f, Y + 0.25, o + 0.065, 0.12, 0.12, 1, C('#b9b2a6')); }
  box(-0.86, 0.36, -0.15, -0.12, 0.72, 0.15, col); box(-0.8, 0.72, -0.13, -0.1, 0.82, 0.13, dark);   // 車尾、坐墊
  box(-0.14, 0.24, -0.16, 0.42, 0.34, 0.16, col); box(0.36, 0.28, -0.18, 0.5, 0.96, 0.18, col);        // 腳踏板、前擋板
  box(0.5, 0.42, -0.08, 0.84, 0.52, 0.08, col); box(0.36, 0.98, -0.28, 0.42, 1.04, 0.28, dark);        // 前土除、把手
  box(0.48, 0.78, -0.08, 0.56, 0.94, 0.08, C('#fff1c9')); box(-0.91, 0.52, -0.09, -0.86, 0.64, 0.09, C('#c9483c'));
}

function buildLot(b, city, l, i) {
  const st = lotStyle(city, i), r = st.r, W = l.w / 2, fh = l.fh, H = l.floors * fh, ad = l.ad;
  const wall = C(st.wall), trim = C(st.trim), dark = C('#4a3830');
  b.at(l); buildUpper(b, l, i, st);
  // 街角：面向另一條路的那一側
  const bl = city.blocks.find((q) => l.fx >= q.x0 && l.fx <= q.x1 && l.fz >= q.z0 && l.fz <= q.z1);
  if (bl && l.ax === 'x') for (const side of [-1, 1]) {
    const ex = l.fx + l.dir[1] * side * l.w / 2;
    if (Math.abs(ex - (bl.x0 + city.SW)) < 0.05 || Math.abs(ex - (bl.x1 - city.SW)) < 0.05) buildSide(b, city, l, i, side);
  }
  b.at(l);

  // 招牌底下的牆有一道陰影
  b.face([[-W, 2.62, E], [W, 2.62, E], [W, fh - 0.02, E], [-W, fh - 0.02, E]], [0, 0, 1], [shade(wall, 0.6), shade(wall, 0.6), shade(wall, 0.8), shade(wall, 0.8)]);
  // 一樓門楣＋橫式招牌
  const beamO = 0.06;
  b.bx(-W, 2.62, -0.32, W, fh - 0.1, beamO, shade(wall, 0.9), { skip: 'ts' });
  // 有陽台的房子，招牌掛在陽台前緣，才不會被樓板切掉上半截
  const back = st.balcony ? 0.86 : beamO, so = back + 0.2, sy0 = 2.66, sy1 = 3.4, sh = sy1 - sy0, sw = Math.min(W - 0.28, 1.95);
  const uv = TX.kitSignUV(l.sign >= 0 ? l.sign : SIGNS.length + (i % TX.PLAIN_SIGNS.length)), o = so + 0.012;
  b.bx(-sw - 0.06, sy0 - 0.06, back, sw + 0.06, sy1 + 0.06, so, dark);
  // 字照原本的比例放中間；招牌比較寬的部分只拉長兩邊的素面
  const tw = sh * TX.SIGN_ASPECT / 2, u = (k) => uv[0][0] + (uv[1][0] - uv[0][0]) * k, e = TX.SIGN_EDGE, half = Math.min(tw, sw), tr = 0.5 - half / (2 * tw);
  const panel = (a0, a1, k0, k1) => b.face([[a0, sy0, o], [a1, sy0, o], [a1, sy1, o], [a0, sy1, o]], [0, 0, 1], C('#ffffff'), [[u(k0), uv[0][1]], [u(k1), uv[0][1]], [u(k1), uv[2][1]], [u(k0), uv[2][1]]], 0.62);
  panel(-half, half, tr, 1 - tr);
  if (sw > tw + 0.01) for (const q of [-1, 1]) q < 0 ? panel(-sw, -tw, 0.004, e * 0.2) : panel(tw, sw, 1 - e * 0.2, 0.996);

  // 遮陽棚：斜的條紋布，前緣有垂邊。最低 2.2 公尺，人車都碰不到
  if (st.hasAwning) {
    const a0 = -W + 0.3, a1 = W - 0.3, m = Math.max(4, Math.round((a1 - a0) / 0.62)), ya = 2.68, yb = 2.36, o0 = 0.06, o1 = 1.12;
    const c1 = C(st.awning), c2 = C('#fbf0d9');
    for (let q = 0; q < m; q++) {
      const s0 = a0 + (a1 - a0) * q / m, s1 = a0 + (a1 - a0) * (q + 1) / m, c = q % 2 ? c2 : c1, u = shade(c, 0.62);
      b.face([[s0, yb, o1], [s1, yb, o1], [s1, ya, o0], [s0, ya, o0]], [0, 0.95, 0.3], c);
      b.face([[s0, ya, o0], [s1, ya, o0], [s1, yb, o1], [s0, yb, o1]], [0, -0.95, -0.3], u);
      b.face([[s0, yb - 0.17, o1], [s1, yb - 0.17, o1], [s1, yb, o1], [s0, yb, o1]], [0, 0, 1], shade(c, 0.94));
    }
  }

  if (ad > 0) {
    // 騎樓：天花板越裡面越暗、日光燈、柱腳貼深色磁磚
    const cl = shade(C('#e6d3b4'), 0.78), cd = shade(C('#b99a80'), 0.6);
    b.face([[-W, fh - 0.02, -ad], [W, fh - 0.02, -ad], [W, fh - 0.02, -0.3], [-W, fh - 0.02, -0.3]], [0, -1, 0], [cd, cd, cl, cl], null, 0.16);
    b.bx(-0.65, fh - 0.14, -ad * 0.55 - 0.07, 0.65, fh - 0.05, -ad * 0.55 + 0.07, C('#fff6dc'), { glow: 1 });
    for (const side of [-1, 1]) {
      const p = side * (W - 0.25), pc = C('#8f5140');
      b.bx(p - 0.27, 0.16, -0.57, p + 0.27, 0.92, -0.03, pc); b.bx(p - 0.29, 0.9, -0.59, p + 0.29, 0.98, -0.01, trim);
      b.bx(p - 0.255, 0.98, -0.55, p + 0.255, 2.62, -0.05, wall, { skip: 'tb' });
    }
  } else b.bx(-W, 0.16, 0, W, 0.62, 0.05, C('#8f5140'), { skip: 's' });

  // 門口的小東西：貼著柱子或牆，不擋路
  const front = ad > 0 ? -ad + 0.02 : 0.05, side = r() < 0.5 ? -1 : 1;
  const pot = (s, o, k) => { b.geo2(potGeo, s, 0.16 + 0.17 * k, o, 0.17 * k, 0.34 * k, 0.17 * k, C(r.pick(['#b5623f', '#d9cdb8', '#6d8f8a']))); b.geo2(bushGeo, s, 0.16 + 0.52 * k, o, 0.26 * k, 0.3 * k, 0.26 * k, C(r.pick(['#5c9a55', '#79ad5a', '#4e8a5c']))); };
  if (r() < 0.62) { pot(side * (W - 0.32), ad > 0 ? 0.22 : 0.3, 1); if (r() < 0.6) pot(side * (W - 0.72), ad > 0 ? 0.16 : 0.26, 0.72); }
  if (r() < 0.42) {
    // 紙箱、塑膠籃疊在店門邊
    const s = -side * (W - 0.85); let y = 0.19;
    for (let q = 0; q < 1 + r.int(0, 2); q++) { const h = r.range(0.26, 0.36), c = C(r.pick(['#c99a62', '#d9583f', '#3f78a8', '#d8b27c'])); b.bx(s - 0.3 + q * 0.03, y, front, s + 0.28 - q * 0.02, y + h, front + 0.44, c); y += h; }
  } else if (l.sign >= 0 && SIGNS[l.sign].food && ad > 0) {
    // 小吃店：靠牆的折疊桌和紅塑膠椅
    const s = -side * (W - 1.05), red = C('#d9402f');
    b.bx(s - 0.45, 0.84, front, s + 0.45, 0.9, front + 0.55, C('#e8dcc2')); for (const q of [-0.38, 0.38]) b.bx(s + q - 0.03, 0.19, front + 0.24, s + q + 0.03, 0.84, front + 0.3, dark, { skip: 'tb' });
    for (const q of [-0.72, 0.72]) b.bx(s + q - 0.15, 0.19, front + 0.12, s + q + 0.15, 0.6, front + 0.42, red);
  }

  // 防颱：門口疊沙包。騎樓的疊在兩根柱子之間靠裡面，沒有騎樓的貼著牆
  if (i % 5 < 3) {
    const sb = b.storm.at(l), n = 2 + (i % 2), s0 = (i % 2 ? -1 : 1) * (W - 1.35), o = ad > 0 ? -0.55 : 0.24, k0 = rng(i * 31 + 5);
    for (let row = 0; row < 3; row++) for (let q = 0; q < n + 1 - row; q++) sb.geo2(bagGeo, s0 + (q - (n - row) / 2) * 0.58 + k0.range(-0.03, 0.03), 0.31 + row * 0.23, o + k0.range(-0.04, 0.04), 1, 0.86, 1.15, shade(C(['#c7a877', '#b99767', '#d3b98c'][(q + row + i) % 3]), 1));
  }

  // 門口停的機車：兩根柱子之間順著騎樓停，不佔人行道。取餐的店不停，免得擋在停車點前面
  const nb = b.near.at(l), kr = rng(i * 77 + 3);
  if (ad > 0 && l.sign < 0 && l.w > 5 && kr() < 0.72) for (let q = 0, n = l.w > 7 ? 2 : 1; q < n; q++) parkedScooter(nb, (n > 1 ? (q ? 1.15 : -1.15) : 0) + kr.range(-0.15, 0.15), -0.42 + kr.range(-0.08, 0.08), kr() < 0.5 ? 1 : -1, C(kr.pick(['#a9bdb4', '#d8cdb8', '#a65a4a', '#6d8494', '#5a5552', '#c9a25e'])));
  // A 字立牌：好天氣才擺出來，颱風前夜就收了
  if (l.sign >= 0 && i % 2) {
    const d = b.day.at(l), s = (i % 4 === 1 ? 1 : -1) * (W - 0.95), o = 0.18, look = TX.signLook(l.sign), fr = C('#6b4634');
    for (const k of [1, -1]) d.face([[s - k * 0.29, 0.18, o + k * 0.24], [s + k * 0.29, 0.18, o + k * 0.24], [s + k * 0.27, 1.02, o + k * 0.04], [s - k * 0.27, 1.02, o + k * 0.04]], [0, 0.2, k], fr);
    d.face([[s - 0.23, 0.3, o + 0.225], [s + 0.23, 0.3, o + 0.225], [s + 0.215, 0.95, o + 0.07], [s - 0.215, 0.95, o + 0.07]], [0, 0.2, 1], C(look[0]));
    for (let q = 0; q < 3; q++) { const y = 0.46 + q * 0.15, oz = o + 0.235 - (y - 0.3) * 0.24; d.face([[s - 0.15, y, oz], [s + 0.15 - q * 0.05, y, oz], [s + 0.15 - q * 0.05, y + 0.06, oz - 0.012], [s - 0.15, y + 0.06, oz - 0.012]], [0, 0.2, 1], C(look[1])); }
  }

  // 頂樓加蓋的鐵皮屋
  if (r() < 0.26 && l.d > 8) {
    const y = H + 0.62, a = W * 0.72, c = C(r.pick(['#8fa9a0', '#b8604a', '#7f98ad'])), back = -l.d * 0.62;
    b.bx(-a, y, back, a, y + 1.9, -1.6, shade(C('#e8dcc6'), 0.95), { skip: 't' });
    b.face([[-a - 0.2, y + 1.8, -1.2], [a + 0.2, y + 1.8, -1.2], [a + 0.2, y + 2.5, back], [-a - 0.2, y + 2.5, back]], [0, 0.97, 0.2], c);
    b.bx(-a - 0.2, y + 1.7, -1.3, a + 0.2, y + 1.84, -1.2, shade(c, 0.8));
    b.face([[-a * 0.6, y + 0.7, -1.59], [0, y + 0.7, -1.59], [0, y + 1.4, -1.59], [-a * 0.6, y + 1.4, -1.59]], [0, 0, 1], C('#6b8390'), null, r() < 0.5 ? 1.8 : 1.04);
  }
}

// 濕掉的地面映著店裡的燈：每間店幾道長短不一的細長光，兩頭都淡出
function buildGlow(b, city, l, i) {
  const k0 = rng(i * 57 + 11), W = l.w / 2 - 0.6, n = 4, z = C('#000000'), SW = city.SW;
  b.at(l);
  for (let q = 0; q < n; q++) {
    const s = -W + (2 * W) * (q + 0.5) / n + k0.range(-0.4, 0.4), h = k0.range(0.16, 0.42), c = C(k0.pick(['#ffb45a', '#ffc677', '#ff9450'])).multiplyScalar(k0.range(0.2, 0.4)), o2 = SW + k0.range(3, 6.6);
    for (const [y, o0, o1, c0, c1] of [[0.2, 0.2, SW - 0.4, c, shade(c, 0.35)], [0.045, SW + 0.1, SW + 1.1, shade(c, 0.3), c], [0.045, SW + 1.1, o2, c, z]]) {
      b.face([[s - h, y, o1], [s, y, o1], [s, y, o0], [s - h, y, o0]], [0, 1, 0], [z, c1, c0, z]);
      b.face([[s, y, o1], [s + h, y, o1], [s + h, y, o0], [s, y, o0]], [0, 1, 0], [c1, z, z, c0]);
    }
  }
  // 沒全關的店：燈光從門口灑到騎樓地上，越往外越淡
  if (l.ad > 0 && shutMax(l, i) < 1) { const c = C('#ffb45a').multiplyScalar(0.42); b.face([[-W, 0.2, 0.2], [W, 0.2, 0.2], [W, 0.2, -l.ad + 0.05], [-W, 0.2, -l.ad + 0.05]], [0, 1, 0], [z, z, c, c]); }
}

// 港口的倉庫：以前是一大片空牆。加上浪板的直條、磚頭牆腳、高窗、色帶和鐵門框
function buildWarehouse(b, l, i) {
  const q = l.rect, H = l.floors * l.fh, wall = C(l.wall), rib = shade(wall, 0.9), dark = C('#4a3830'), band = C(['#c0583f', '#3f7f86', '#d9a441'][i % 3]);
  const mx = (q.x0 + q.x1) / 2, mz = (q.z0 + q.z1) / 2;
  for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const w = d[0] ? q.z1 - q.z0 : q.x1 - q.x0, W = w / 2, front = d[0] === l.dir[0] && d[1] === l.dir[1], gate = front ? Math.min(6, l.w - 2) / 2 + 0.35 : 0;
    b.at({ dir: d, fx: d[0] ? (d[0] > 0 ? q.x1 : q.x0) : mx, fz: d[1] ? (d[1] > 0 ? q.z1 : q.z0) : mz });
    b.face([[-W, 0.16, E], [W, 0.16, E], [W, H, E], [-W, H, E]].map((p) => (front ? [p[0], Math.max(p[1], 4.75), p[2]] : p)), [0, 0, 1], [shade(wall, 0.86), shade(wall, 0.86), wall, wall]);
    const n = Math.round(w / 0.85);
    for (let k = 0; k <= n; k++) { const a = -W + w * k / n; b.bx(a - 0.06, Math.abs(a) < gate ? 4.75 : 1.1, 0, a + 0.06, H, 0.1, rib, { skip: 'tb' }); }
    for (const [a, c] of front ? [[-W, -gate], [gate, W]] : [[-W, W]]) if (c - a > 0.2) { b.bx(a, 0.16, 0, c, 1.05, 0.13, C('#8f5140'), { skip: 'b' }); b.bx(a, 1.05, 0, c, 1.16, 0.17, C('#e3d5bb')); }
    b.bx(-W, H - 1.15, 0, W, H - 0.55, 0.14, band, { skip: 's' }); b.bx(-W, H - 0.5, 0, W, H - 0.4, 0.16, C('#f3e6cc'), { skip: 's' });
    // 高窗：一排，晚上有幾扇亮著
    const m = Math.max(2, Math.floor(w / 3.4)), y0 = Math.max(4.9, H - 2.9), y1 = H - 1.6;
    if (y1 - y0 > 0.6) for (let k = 0; k < m; k++) {
      const s = -W + w * (k + 0.5) / m, lit = (k * 7 + i * 3) % 5 < 2;
      b.bx(s - 0.95, y0 - 0.1, E, s + 0.95, y1 + 0.1, 0.16, dark);
      for (const e of [-1, 1]) b.face([[s + e * 0.44 - 0.4, y0, 0.17], [s + e * 0.44 + 0.4, y0, 0.17], [s + e * 0.44 + 0.4, y1, 0.17], [s + e * 0.44 - 0.4, y1, 0.17]], [0, 0, 1], C('#7f99a6'), null, lit ? 1.7 : 1.03);
    }
    if (front) {
      // 鐵捲門後面：昏暗的倉庫裡疊著貨箱（捲門放下來就蓋住）
      const g0 = gate - 0.3, lo = C('#6b5040'), hi = C('#35272a'), nb = Math.max(3, Math.round(g0 * 1.6)), cr = ['#c99a62', '#a9713f', '#7f9a8a', '#d8b27c', '#b5623f'];
      b.face([[-g0, 2.7, 0.02], [g0, 2.7, 0.02], [g0, 4.5, 0.02], [-g0, 4.5, 0.02]], [0, 0, 1], [lo, lo, hi, hi], null, 0.5);
      for (let k = 0; k < nb; k++) {
        const s0 = -g0 + 2 * g0 * k / nb, s1 = s0 + 2 * g0 / nb, h = [1.3, 2.2, 0.8, 1.7, 2.45][(k * 3 + i) % 5], c = C(cr[(k + i) % 5]).multiplyScalar(0.72);
        b.face([[s0, 0.16, 0.02], [s1, 0.16, 0.02], [s1, h, 0.02], [s0, h, 0.02]], [0, 0, 1], [shade(c, 0.7), shade(c, 0.7), c, c], null, 0.4);
        b.face([[s0, h, 0.02], [s1, h, 0.02], [s1, 2.7, 0.02], [s0, 2.7, 0.02]], [0, 0, 1], lo, null, 0.5);
      }
      b.bx(-gate, 0.16, 0, -gate + 0.3, 4.75, 0.22, dark); b.bx(gate - 0.3, 0.16, 0, gate, 4.75, 0.22, dark); b.bx(-gate, 4.5, 0, gate, 4.8, 0.5, band);
    }
  }
}

export class StreetKit {
  constructor(scene, city) {
    this.night = { value: 0 };
    const mat = new THREE.MeshToonMaterial({ map: TX.kitAtlas(), vertexColors: true, gradientMap: toon('#fff').gradientMap });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uNight = this.night;
      sh.vertexShader = sh.vertexShader.replace('void main() {', 'attribute float glow; varying float vGlow;\nvoid main() {\n vGlow = glow;');
      // 晚上發光的零件：0～1＝招牌、日光燈，照自己的顏色亮（字才看得清楚）；超過 1＝窗戶，減 1 之後是亮度，透出暖黃燈光
      sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform float uNight; varying float vGlow;\nvoid main() {')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n// 招牌（0.62）白天也留一點自己的亮度，背光那一排的字才看得清楚\nfloat gk = abs( vGlow - 0.62 ) < 0.02 ? max( uNight, 0.42 ) : uNight;\ntotalEmissiveRadiance += ( vGlow > 1.0 ? vec3( 1.0, 0.58, 0.22 ) * ( vGlow - 1.0 ) : diffuseColor.rgb * vec3( 1.0, 0.88, 0.7 ) * vGlow ) * gk;');
    };
    this.mat = mat; this.chunks = [];
    const by = new Map();
    city.lots.forEach((l, i) => {
      const k = Math.floor(l.fx / city.S) + ',' + Math.floor(l.fz / city.S);
      if (!by.has(k)) by.set(k, []); by.get(k).push([l, i]);
    });
    const shine = new KitBuf();
    for (const list of by.values()) {
      const b = new KitBuf(); b.storm = new KitBuf(); b.day = new KitBuf(); b.near = new KitBuf(); let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (const [l, i] of list) { if (l.big) buildWarehouse(b, l, i); else { buildLot(b, city, l, i); if (shutMax(l, i) < 1 || i % 3 === 0) buildGlow(shine, city, l, i); } x0 = Math.min(x0, l.fx); x1 = Math.max(x1, l.fx); z0 = Math.min(z0, l.fz); z1 = Math.max(z1, l.fz); }
      const mesh = new THREE.Mesh(b.build(), mat); mesh.receiveShadow = true; scene.add(mesh);
      // 只在玩家附近畫的小東西：颱風才有的、好天氣才有的、一直都在的
      const small = (q) => { if (!q.count) return null; const m = new THREE.Mesh(q.build(), mat); m.receiveShadow = true; m.visible = false; scene.add(m); return m; };
      this.chunks.push({ mesh, storm: small(b.storm), day: small(b.day), near: small(b.near), x0, x1, z0, z1 });
    }
    this.shineMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    this.shine = new THREE.Mesh(shine.build(), this.shineMat); this.shine.renderOrder = 3; this.shine.visible = false; scene.add(this.shine);
  }
  // w：現在的天氣（night、wet、id）
  update(focus, w) {
    this.night.value = w.night;
    const storm = w.id === 'pre' || w.id === 'typhoon';
    this.shineMat.opacity = Math.min(1, w.night * w.wet * 1.3); this.shine.visible = this.shineMat.opacity > 0.02;
    for (const c of this.chunks) {
      const d = Math.hypot(Math.max(c.x0 - focus.x, 0, focus.x - c.x1), Math.max(c.z0 - focus.z, 0, focus.z - c.z1));
      c.mesh.visible = d < SHOW; c.mesh.castShadow = d < CAST;
      if (c.storm) c.storm.visible = storm && d < NEAR; if (c.day) c.day.visible = !storm && d < NEAR; if (c.near) c.near.visible = d < NEAR;
    }
  }
}
