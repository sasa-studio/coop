// 廚房的「裝潢」：連成一體的檯面、每格不同的櫃面、磁磚與木地板、後牆與店面擺設（2026-12-30 畫面精修）
// 只管好不好看，不碰規則：哪一格是什麼站台、東西放多高，一律以 kitchen.js 為準。
// 大部分零件是素色，最後由 kitchen.js 的 mergeStatic 併成一個大網格，多擺東西幾乎不增加繪圖次數。
import * as THREE from 'three';
import { RoundedBoxGeometry } from '../vendor/RoundedBoxGeometry.js';
import { mergeVertices } from '../vendor/BufferGeometryUtils.js';
import { toon, part, outlineMaterial } from './toon.js';
import { buildItem } from './items.js';
import { traceLoops, area } from './cells.js';

const geo = new Map();
const G = (k, f) => { if (!geo.has(k)) geo.set(k, f()); return geo.get(k); };
const box = (w, h, d, r = 0.03) => G(`b${w}|${h}|${d}|${r}`, () => new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2.1, h / 2.1, d / 2.1)));
const cyl = (a, b, h, n = 14) => G(`c${a}|${b}|${h}|${n}`, () => new THREE.CylinderGeometry(a, b, h, n));
const ball = (r, w = 12, h = 8) => G(`s${r}|${w}`, () => new THREE.SphereGeometry(r, w, h));
const dome = (r) => G(`d${r}`, () => new THREE.SphereGeometry(r, 16, 7, 0, Math.PI * 2, 0, Math.PI / 2));
const at = (m, x, y, z, parent) => { m.position.set(x, y, z); parent.add(m); return m; };
// 固定亂數：同一關每次長一樣，連線的兩邊也一樣
const rnd = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
function canvasTex(w, h, draw, { repeat = false } = {}) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// ---------- 連成一體的檯面 ----------
function insetLoop(p, d) { // 每條邊往實心那側縮 d（邊都是水平或垂直的）
  return p.map((c, i) => {
    const a = p[(i + p.length - 1) % p.length], b = p[(i + 1) % p.length];
    const u = [Math.sign(c[0] - a[0]), Math.sign(c[1] - a[1])], v = [Math.sign(b[0] - c[0]), Math.sign(b[1] - c[1])];
    return [c[0] + (-u[1] - v[1]) * d, c[1] + (u[0] + v[0]) * d];
  });
}
function roundPath(path, p, r) {
  p.forEach((c, i) => {
    const a = p[(i + p.length - 1) % p.length], b = p[(i + 1) % p.length];
    const la = Math.hypot(c[0] - a[0], c[1] - a[1]), lb = Math.hypot(b[0] - c[0], b[1] - c[1]);
    const ra = Math.min(r, la / 2), rb = Math.min(r, lb / 2);
    const s = [c[0] + (a[0] - c[0]) / la * ra, c[1] + (a[1] - c[1]) / la * ra], e = [c[0] + (b[0] - c[0]) / lb * rb, c[1] + (b[1] - c[1]) / lb * rb];
    if (i) path.lineTo(s[0], -s[1]); else path.moveTo(s[0], -s[1]);
    path.quadraticCurveTo(c[0], -c[1], e[0], -e[1]);
  });
  path.closePath();
}
const inside = (pt, p) => { let r = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > pt[1]) !== (p[j][1] > pt[1]) && pt[0] < (p[j][0] - p[i][0]) * (pt[1] - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) r = !r; return r; };
// 一群格子 → 一整塊圓角板子（y0 到 y1），外框也是一整圈，不會一格一條黑線
export function slabFromCells(cells, { y0, y1, inset = 0, r = 0.14, bevel = 0.025, mat, outline = 0.8, cast = true }) {
  const set = new Set(cells.map((c) => c.join(','))); const has = (x, y) => set.has(x + ',' + y); has.cells = cells;
  const g = new THREE.Group(); if (!cells.length) return g;
  const loops = traceLoops(has); const outer = loops.filter((l) => area(l) > 0), holes = loops.filter((l) => area(l) <= 0);
  for (const o of outer) {
    const sh = new THREE.Shape(); roundPath(sh, insetLoop(o, inset + bevel), r);
    for (const h of holes) if (inside([h[0][0] + 0.01, h[0][1] + 0.02], o) || inside([h[0][0] - 0.01, h[0][1] - 0.02], o)) { const hp = new THREE.Path(); roundPath(hp, insetLoop(h, inset + bevel), r); sh.holes.push(hp); }
    const eg = new THREE.ExtrudeGeometry(sh, { depth: y1 - y0 - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 5 });
    eg.rotateX(-Math.PI / 2); eg.translate(0, y0 + bevel, 0);
    const m = new THREE.Mesh(eg, mat); m.castShadow = cast; m.receiveShadow = true; g.add(m);
    if (outline) {
      const sg = eg.clone(); sg.deleteAttribute('normal'); sg.deleteAttribute('uv'); const mg = mergeVertices(sg, 1e-3); mg.computeVertexNormals();
      mg.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(mg.attributes.position.count * 2), 2));
      const om = new THREE.Mesh(mg, outlineMaterial(outline)); g.add(om);
    }
  }
  return g;
}

// 檯面：蜂蜜色長木板，有年輪、木節和一點使用痕跡（一張蓋 4 格，看不出重複）
let topTex = null;
export function benchTexture() {
  return topTex ||= canvasTex(1024, 1024, (g, w, h) => {
    const cols = ['#e2ac6b', '#dca262', '#e6b377', '#d99d5c', '#e0a867'];
    const n = 12, ph = h / n;
    for (let i = 0; i < n; i++) {
      const off = rnd(i, 5) * w;
      for (let k = -2; k < 2; k++) { // 每排木板首尾相接，左邊多鋪兩塊才不會留洞
        const x = off + k * w * 0.62; g.fillStyle = cols[Math.floor(rnd(i * 3 + ((k + 4) % 2), 2) * cols.length)]; g.fillRect(x, i * ph, w * 0.62, ph);
        g.fillStyle = 'rgba(110,62,28,0.35)'; g.fillRect(x, i * ph, 3, ph);
      }
      g.strokeStyle = 'rgba(130,78,36,0.20)'; g.lineWidth = 2;
      for (let j = 0; j < 7; j++) { const y = i * ph + ph * (0.14 + j * 0.12) + rnd(i, j) * 4, x = rnd(j, i) * w, l = 120 + rnd(i + j, 3) * 320; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + l * 0.3, y - 5, x + l * 0.6, y + 5, x + l, y); g.stroke(); }
      if (rnd(i, 9) > 0.55) { const x = rnd(i, 11) * w, y = (i + 0.5) * ph; g.strokeStyle = 'rgba(120,68,30,0.35)'; for (const q of [5, 10, 16]) { g.beginPath(); g.ellipse(x, y, q * 1.5, q, 0, 0, 7); g.stroke(); } }
      g.fillStyle = 'rgba(110,62,28,0.42)'; g.fillRect(0, i * ph, w, 3); g.fillStyle = 'rgba(255,236,200,0.35)'; g.fillRect(0, i * ph + 3, w, 3);
    }
  }, { repeat: true });
}
let brickT = null;
export function brickTexture() { // 一張＝1 個單位寬、1 個單位高，四層磚
  return brickT ||= canvasTex(256, 256, (g) => {
    g.fillStyle = '#e8c9a8'; g.fillRect(0, 0, 256, 256);
    const c = ['#c96f4b', '#d47d57', '#bf6443', '#cf7650'];
    for (let r = 0; r < 4; r++) for (let k = -1; k < 3; k++) { const x = k * 128 + (r % 2) * 64; g.fillStyle = c[(r * 2 + ((k + 2) % 2)) % 4]; g.beginPath(); g.roundRect(x + 4, r * 64 + 4, 120, 56, 10); g.fill(); g.fillStyle = 'rgba(255,225,190,0.22)'; g.beginPath(); g.roundRect(x + 10, r * 64 + 8, 108, 9, 5); g.fill(); }
  }, { repeat: true });
}

export const FLOOR_MARGIN = 4, FLOOR_FRONT = 9; // 四周多鋪幾格；店面那側多鋪一點，手機直拿看得到比較遠
// 地板：廚房裡是燒製磁磚、外圈是木地板；櫃子腳邊畫一圈柔柔的暗影，整間才「坐」在地上
export function floorTexture(th, W, H, map, solid) {
  const night = !th.sunPatch;
  const M = FLOOR_MARGIN, S = 76, w = (W + M * 2) * S, h = (H + M + FLOOR_FRONT) * S;
  return canvasTex(w, h, (g) => {
    // 木地板（直向長板）
    const pw = S * 0.5;
    for (let i = 0; i * pw < w; i++) {
      let y = -rnd(i, 1) * S * 3;
      while (y < h) { const l = S * (2.4 + rnd(i, y) * 1.6); g.fillStyle = th.plank[Math.floor(rnd(i, y + 7) * th.plank.length)]; g.fillRect(i * pw, y, pw, l); g.fillStyle = th.plankLine; g.fillRect(i * pw, y, pw, 2.5); y += l; }
      g.fillStyle = th.plankLine; g.fillRect(i * pw, 0, 2.5, h);
    }
    // 磁磚（一格一塊；每塊顏色差一點點，左上受光、右下收邊）
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const px = (x + M) * S, py = (y + M) * S, k = rnd(x, y);
      g.fillStyle = th.grout; g.fillRect(px, py, S, S);
      g.fillStyle = (x + y) % 2 ? th.floorA : th.floorB; g.beginPath(); g.roundRect(px + 2, py + 2, S - 4, S - 4, 7); g.fill();
      g.fillStyle = k > 0.5 ? `rgba(255,248,226,${(k - 0.5) * 0.2})` : `rgba(120,72,40,${(0.5 - k) * 0.10})`; g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.17)'; g.lineWidth = 3; g.beginPath(); g.moveTo(px + 6, py + S - 10); g.lineTo(px + 6, py + 6); g.lineTo(px + S - 10, py + 6); g.stroke();
      if (k > 0.86) { g.strokeStyle = 'rgba(110,70,40,0.20)'; g.lineWidth = 2; g.beginPath(); g.moveTo(px + S * 0.3, py + 4); g.lineTo(px + S * 0.42, py + S * 0.3); g.lineTo(px + S * 0.36, py + S * 0.5); g.stroke(); }
    }
    // 店面那一側的長地毯
    const ry = (H + M + 0.42) * S, rh = S * 1.15, rx = (M + 1.1) * S, rw = (W - 2.2) * S;
    g.fillStyle = 'rgba(60,34,20,0.22)'; g.beginPath(); g.roundRect(rx - 3, ry + 6, rw + 6, rh, 10); g.fill();
    g.fillStyle = th.rug[0]; g.beginPath(); g.roundRect(rx, ry, rw, rh, 8); g.fill();
    g.fillStyle = th.rug[1]; g.fillRect(rx, ry + rh * 0.12, rw, rh * 0.08); g.fillRect(rx, ry + rh * 0.8, rw, rh * 0.08);
    for (let x = rx + S * 0.35; x < rx + rw - S * 0.2; x += S * 0.62) { g.beginPath(); g.moveTo(x, ry + rh * 0.3); g.lineTo(x + S * 0.2, ry + rh * 0.5); g.lineTo(x, ry + rh * 0.7); g.lineTo(x - S * 0.2, ry + rh * 0.5); g.fill(); }
    for (let y = ry + 6; y < ry + rh - 3; y += 9) { g.fillRect(rx - 9, y, 9, 4); g.fillRect(rx + rw, y, 9, 4); }
    // 櫃腳的暗影：用陰影功能把實心格子「暈」出來（每家瀏覽器都支援，不用 filter）
    g.save(); g.shadowColor = th.ao; g.shadowBlur = S * 0.55; g.shadowOffsetX = w * 2; g.shadowOffsetY = S * 0.1; g.fillStyle = '#000';
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (solid(x, y)) g.fillRect((x + M) * S - w * 2, (y + M) * S, S, S);
    g.restore();
    // 燈光：中間暖一點、外圈暗一點，眼睛自然看向廚房裡面
    const cx = w / 2, cy = (M + H * 0.45) * S; const rg = g.createRadialGradient(cx, cy, S, cx, cy, W * S * 0.72);
    rg.addColorStop(0, th.pool); rg.addColorStop(0.55, 'rgba(0,0,0,0)'); rg.addColorStop(1, th.edge); g.fillStyle = rg; g.fillRect(0, 0, w, h);
    // 局部光：白天是店面大窗斜灑進來的陽光（跟影子同方向），晚上是燈籠灑下的暖光；磚窯前面都有一團火光
    const inKitchen = () => { g.save(); g.beginPath(); g.rect(M * S, M * S, W * S, H * S); g.clip(); };
    inKitchen(); g.globalCompositeOperation = 'lighter';
    const glow = (x, y, r, c) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, c); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); };
    if (th.sunPatch) {
      g.fillStyle = th.sunPatch; g.shadowColor = th.sunPatch; g.shadowBlur = 14;
      for (const u of [0.2, 0.58]) for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { // 四格窗
        const x = (M + W * u + i * 1.05 + (1 - j) * 0.62) * S, y = (M + H * 0.36 + j * 1.35) * S;
        g.beginPath(); g.moveTo(x + S * 0.55, y); g.lineTo(x + S * 1.5, y); g.lineTo(x + S * 0.95, y + S * 1.22); g.lineTo(x, y + S * 1.22); g.closePath(); g.fill();
      }
    } else for (const u of [0.2, 0.5, 0.8]) glow((M + W * u) * S, (M + H * 0.42) * S, S * 2.7, 'rgba(255,150,62,0.34)');
    map.forEach((r, y) => [...r].forEach((c, x) => { if (c === 'O') { const up = y === H - 1 ? -0.4 : 1.35, sx = x === W - 1 ? -0.8 : x === 0 ? 1.4 : 0.5; glow((M + x + sx) * S, (M + y + (sx === 0.5 ? up : 0.5)) * S, S * 1.5, night ? 'rgba(255,120,40,0.42)' : 'rgba(255,140,60,0.22)'); } }));
    g.restore();
    const lg = g.createLinearGradient(0, h - S * 4, 0, h); lg.addColorStop(0, th.under + '00'); lg.addColorStop(1, th.under); g.fillStyle = lg; g.fillRect(0, h - S * 4, w, S * 4);
  });
}

// ---------- 櫃面：每格不一樣 ----------
// 本地座標：原點在格子正中央的地面，+z 是櫃面朝外的方向
function knob(g, x, y, z) { const k = part(ball(0.032), '#e3b45f', { outline: 0.4, cast: false }); at(k, x, y, z, g); }
export function cabinetFace(kind, th, seed) {
  const g = new THREE.Group(), z = 0.462, P = (ge, c, o = 0) => part(ge, c, { outline: o, cast: false });
  if (kind === 'door') {
    at(P(box(0.84, 0.6, 0.04, 0.03), th.cab2, 0.5), 0, 0.46, z, g);
    at(P(box(0.62, 0.4, 0.02, 0.02), th.cabDark), 0, 0.46, z + 0.016, g);
    at(P(box(0.56, 0.34, 0.03, 0.02), th.cab), 0, 0.455, z + 0.018, g);
    knob(g, 0.35, 0.56, z + 0.045);
  } else if (kind === 'drawers') {
    for (const [y, h] of [[0.65, 0.2], [0.33, 0.36]]) {
      at(P(box(0.84, h, 0.05, 0.03), th.cab2, 0.5), 0, y, z, g);
      const bar = P(box(0.26, 0.035, 0.04, 0.015), '#e3b45f', 0.35); at(bar, 0, y + 0.02, z + 0.05, g);
    }
  } else { // 開放層架：深色凹槽，裡面擺東西
    at(P(box(0.88, 0.66, 0.03, 0.03), th.cab2, 0.5), 0, 0.46, z - 0.005, g);
    at(P(box(0.76, 0.54, 0.02, 0.01), '#6b4632'), 0, 0.46, z + 0.004, g);
    at(P(box(0.78, 0.035, 0.09, 0.01), '#d9a164'), 0, 0.45, z + 0.03, g);
    const flat = (m) => { m.scale.z *= 0.4; return m; };
    const put = (row, i, n) => {
      const x = (i - (n - 1) / 2) * (0.7 / n), y = row ? 0.47 : 0.2, r = rnd(seed + i, row + 3);
      if (r < 0.34) { const j = flat(P(cyl(0.075, 0.075, 0.15), ['#f3e3c3', '#e98f6b', '#f2c14e'][Math.floor(r * 30) % 3], 0.35)); at(j, x, y + 0.075, z + 0.03, g); at(flat(P(cyl(0.06, 0.06, 0.035), '#a8643a')), x, y + 0.165, z + 0.03, g); }
      else if (r < 0.7) { const b = flat(P(cyl(0.12, 0.095, 0.11), '#c98f4e', 0.35)); at(b, x, y + 0.055, z + 0.035, g); for (const q of [-0.05, 0.05]) at(flat(P(ball(0.06), '#eab25e')), x + q, y + 0.12, z + 0.04, g); }
      else { const s = flat(P(box(0.18, 0.18, 0.14, 0.05), '#f4ecdc', 0.35)); at(s, x, y + 0.09, z + 0.03, g); at(flat(P(cyl(0.035, 0.05, 0.05), '#c98f5a')), x, y + 0.2, z + 0.03, g); }
    };
    for (const row of [0, 1]) for (let i = 0; i < 3; i++) put(row, i, 3);
  }
  return g;
}
export function towel(color) { // 掛在櫃門上的格紋擦手巾
  const g = new THREE.Group();
  at(part(box(0.5, 0.03, 0.03, 0.01), '#e3b45f', { outline: 0.35, cast: false }), 0, 0.72, 0.52, g);
  at(part(box(0.32, 0.36, 0.035, 0.015), '#fff6e4', { outline: 0.5, cast: false }), 0, 0.55, 0.53, g);
  for (const y of [0.42, 0.47]) at(part(box(0.33, 0.025, 0.04, 0.005), color, { outline: 0, cast: false }), 0, y, 0.532, g);
  return g;
}

// ---------- 大擺設 ----------
export function plantPot(s = 1, pot = '#d9774f') {
  const g = new THREE.Group();
  at(part(cyl(0.2, 0.15, 0.28, 18), pot, { outline: 0.7 }), 0, 0.14, 0, g); at(part(cyl(0.225, 0.225, 0.07, 18), pot, { outline: 0.6 }), 0, 0.28, 0, g);
  at(part(cyl(0.18, 0.18, 0.02, 18), '#6b4632', { outline: 0 }), 0, 0.32, 0, g);
  for (let i = 0; i < 9; i++) { const a = i * 2.4, r = i < 6 ? 0.17 : 0.06, l = part(ball(0.15, 12, 8), i % 3 ? '#5f9e5b' : '#7bb665', { outline: 0.6 }); l.scale.set(0.7, 1.35, 0.45); l.rotation.set(Math.sin(a) * 0.55, -a, Math.cos(a) * -0.55); at(l, Math.cos(a) * r, 0.5 + (i % 3) * 0.05 + (i >= 6 ? 0.14 : 0), Math.sin(a) * r, g); }
  g.scale.setScalar(s); return g;
}
export function flourSack(color = '#f4ecdc') {
  const g = new THREE.Group();
  at(part(G('bigsack', () => new RoundedBoxGeometry(0.56, 0.62, 0.42, 2, 0.15)), color, { outline: 0.8 }), 0, 0.31, 0, g);
  at(part(cyl(0.11, 0.16, 0.1), '#c98f5a', { outline: 0.5 }), 0, 0.65, 0, g); const t = part(ball(0.13), color, { outline: 0.5 }); t.scale.set(1.3, 0.6, 1); at(t, 0, 0.74, 0, g);
  at(part(cyl(0.12, 0.12, 0.02, 18), '#e2b45c', { outline: 0, cast: false }), 0, 0.33, 0.205, g).rotation.x = Math.PI / 2;
  return g;
}
export function woodCrate(fill) {
  const g = new THREE.Group();
  at(part(box(0.7, 0.36, 0.56, 0.02), '#8f5f3a', { outline: 0.7 }), 0, 0.19, 0, g);
  for (const y of [0.09, 0.27]) at(part(box(0.74, 0.13, 0.6, 0.02), '#d9a164', { outline: 0.5 }), 0, y, 0, g);
  if (fill) for (let i = 0; i < 6; i++) { const m = buildItem({ k: fill }); m.scale.setScalar(0.95); m.rotation.y = i; at(m, -0.2 + (i % 3) * 0.2, 0.3 + (i > 2 ? 0.02 : 0), i > 2 ? 0.13 : -0.13, g); }
  return g;
}
export function baguetteBasket() {
  const g = new THREE.Group();
  at(part(cyl(0.27, 0.2, 0.5, 18), '#c98f4e', { outline: 0.7 }), 0, 0.25, 0, g);
  for (const y of [0.12, 0.27, 0.42]) at(part(cyl(0.215 + y * 0.13, 0.205 + y * 0.13, 0.035, 18), '#a8703a', { outline: 0 }), 0, y, 0, g);
  for (let i = 0; i < 5; i++) { const a = i * 1.26, b = part(G('bag', () => new THREE.CapsuleGeometry(0.068, 0.62, 4, 10)), i % 2 ? '#e2a256' : '#d8924a', { outline: 0.6 }); b.rotation.set(Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3); at(b, Math.cos(a) * 0.12, 0.66, Math.sin(a) * 0.12, g); }
  return g;
}

// 後牆上的東西 ------------------------------------------------
function plankWall(th, W) { // 下半部護牆板：直條板
  const g = new THREE.Group();
  const n = Math.round((W + 12) / 0.5);
  const t = canvasTex(256, 256, (c) => { c.fillStyle = '#fff'; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 2; i++) { c.fillStyle = 'rgba(40,30,40,0.20)'; c.fillRect(i * 128, 0, 6, 256); c.fillStyle = 'rgba(255,255,255,0.5)'; c.fillRect(i * 128 + 6, 0, 4, 256); if (i) { c.fillStyle = 'rgba(60,40,30,0.05)'; c.fillRect(i * 128, 0, 128, 256); } } }, { repeat: true });
  t.repeat.set(n / 2, 1);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(W + 12, 1.3), toon(th.wains, { map: t }, 0)); m.receiveShadow = true; at(m, W / 2, 0.65, -1.17, g);
  return g;
}
function plaster(th, w, h) { // 上半部灰泥牆：刷痕、上緣暗、壁燈暈光畫在貼圖裡
  return canvasTex(1024, 512, (g) => {
    g.fillStyle = th.wall; g.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 260; i++) { g.strokeStyle = i % 2 ? th.brush : 'rgba(130,80,50,0.022)'; g.lineWidth = 10 + rnd(i, 1) * 22; const x = rnd(i, 2) * 1024, y = rnd(i, 3) * 512; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 30, y + 14 * (rnd(i, 4) - 0.5), x + 40 + rnd(i, 5) * 70, y); g.stroke(); }
    const lg = g.createLinearGradient(0, 0, 0, 512); lg.addColorStop(0.2, th.wallTop); lg.addColorStop(0.62, 'rgba(0,0,0,0)'); lg.addColorStop(1, th.wallLow); g.fillStyle = lg; g.fillRect(0, 0, 1024, 512);
  });
}
function viewTexture(night) { // 窗外：小鎮屋頂（白天）／燈節街景（晚上）
  return canvasTex(512, 352, (g, w, h) => {
    const s = g.createLinearGradient(0, 0, 0, h); if (night) { s.addColorStop(0, '#2b3566'); s.addColorStop(1, '#7a5f92'); } else { s.addColorStop(0, '#9fd3e6'); s.addColorStop(1, '#fdf0d2'); }
    g.fillStyle = s; g.fillRect(0, 0, w, h);
    if (night) { g.fillStyle = '#fff3c4'; for (let i = 0; i < 26; i++) { g.beginPath(); g.arc(rnd(i, 1) * w, rnd(i, 2) * h * 0.5, 1.5 + rnd(i, 3) * 2, 0, 7); g.fill(); } g.beginPath(); g.arc(410, 62, 30, 0, 7); g.fill(); }
    else { g.fillStyle = 'rgba(255,255,255,0.92)'; for (const [x, y, k] of [[110, 74, 1], [370, 50, 0.8]]) for (const [a, b, r] of [[0, 0, 26], [30, -10, 32], [64, 0, 24], [30, 8, 28]]) { g.beginPath(); g.arc(x + a * k, y + b * k, r * k, 0, 7); g.fill(); } }
    g.fillStyle = night ? '#4b4a80' : '#a9cfae'; g.beginPath(); g.moveTo(0, 210); g.quadraticCurveTo(130, 140, 270, 205); g.quadraticCurveTo(400, 150, 512, 200); g.lineTo(512, 352); g.lineTo(0, 352); g.fill();
    const wall = night ? ['#6a5b8c', '#5d527f', '#74608f'] : ['#fff0d6', '#f7dcb6', '#fbe6c9'], roof = night ? ['#46406e', '#53456f'] : ['#d98261', '#7fae9f', '#e3a05e'];
    for (let i = 0; i < 6; i++) { const x = -20 + i * 92, y = 212 + rnd(i, 6) * 40, ww = 88; g.fillStyle = wall[i % 3]; g.fillRect(x, y, ww, 160); g.fillStyle = roof[i % roof.length]; g.beginPath(); g.moveTo(x - 8, y + 3); g.lineTo(x + ww / 2, y - 42); g.lineTo(x + ww + 8, y + 3); g.fill(); g.fillStyle = night ? '#ffd27a' : '#8fc0cf'; for (const [a, b] of [[18, 28], [52, 28], [18, 76], [52, 76]]) { g.beginPath(); g.roundRect(x + a, y + b, 20, 26, 4); g.fill(); } }
    if (night) { g.strokeStyle = '#3b2f4f'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 150); g.quadraticCurveTo(256, 215, 512, 150); g.stroke(); for (let i = 1; i < 8; i++) { const x = i * 64, y = 150 + 65 * (1 - ((x - 256) / 256) ** 2) * 0.5 + 14; g.fillStyle = i % 2 ? '#ff8060' : '#ffc861'; g.beginPath(); g.ellipse(x, y, 13, 16, 0, 0, 7); g.fill(); } }
  });
}
function windowUnit(th, night) {
  const g = new THREE.Group(), wood = th.wood;
  at(new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.38), new THREE.MeshBasicMaterial({ map: viewTexture(night) })), 0, 0, 0.02, g);
  for (const s of [-1, 1]) { at(part(box(0.15, 1.62, 0.18, 0.04), wood, { outline: 0.7 }), s * 1.05, 0, 0.06, g); at(part(box(2.25, 0.15, 0.18, 0.04), wood, { outline: 0.7 }), 0, s * 0.74, 0.06, g); }
  at(part(box(0.07, 1.4, 0.08, 0.02), wood, { outline: 0.5 }), 0, 0, 0.06, g); at(part(box(2.0, 0.06, 0.08, 0.02), wood, { outline: 0.5 }), 0, 0.12, 0.06, g);
  // 條紋短窗簾
  for (let i = 0; i < 9; i++) { const c = part(G('scallop', () => new RoundedBoxGeometry(0.26, 0.42, 0.1, 2, 0.05)), i % 2 ? '#fff4e0' : th.accent, { outline: 0.5 }); at(c, -1.04 + i * 0.26, 0.68, 0.2, g); }
  at(part(cyl(0.035, 0.035, 2.5, 10), '#e3b45f', { outline: 0.5 }), 0, 0.92, 0.2, g).rotation.z = Math.PI / 2;
  // 窗台與小盆栽
  at(part(box(2.45, 0.1, 0.36, 0.03), wood, { outline: 0.7 }), 0, -0.84, 0.18, g);
  for (const [x, c, f] of [[-0.62, '#d9774f', '#f3a6a0'], [0, '#f4e6cf', '#ffd76a'], [0.62, '#d9774f', '#f3a6a0']]) {
    at(part(cyl(0.11, 0.085, 0.16), c, { outline: 0.5 }), x, -0.71, 0.2, g);
    for (let i = 0; i < 5; i++) { const a = i * 1.26, l = part(ball(0.085, 10, 6), '#6faa63', { outline: 0.4 }); l.scale.set(0.8, 1.2, 0.8); at(l, x + Math.cos(a) * 0.075, -0.56 + (i % 2) * 0.04, 0.2 + Math.sin(a) * 0.07, g); }
    for (let i = 0; i < 3; i++) at(part(ball(0.045, 8, 6), f, { outline: 0.35 }), x - 0.08 + i * 0.08, -0.46 + (i % 2) * 0.05, 0.27, g);
  }
  return g;
}
function chalkboard(night) { // 今日麵包黑板：只畫圖案，不寫字
  const g = new THREE.Group();
  const t = canvasTex(256, 320, (c) => {
    c.fillStyle = '#4a5a55'; c.fillRect(0, 0, 256, 320); for (let i = 0; i < 24; i++) { c.fillStyle = 'rgba(255,255,255,0.035)'; c.beginPath(); c.ellipse(rnd(i, 1) * 256, rnd(i, 2) * 320, 50, 12, rnd(i, 3) * 3, 0, 7); c.fill(); }
    c.lineWidth = 6; c.lineCap = c.lineJoin = 'round';
    const row = (y, col, kind) => { c.strokeStyle = col; c.beginPath(); c.ellipse(62, y, 34, 22, 0, 0, 7); c.stroke(); if (kind) { c.beginPath(); for (const q of [-14, 4]) { c.moveTo(62 + q, y - 16); c.lineTo(62 + q + 14, y + 16); } c.stroke(); } else { c.beginPath(); c.arc(62, y + 4, 20, 3.6, 5.8); c.stroke(); } c.strokeStyle = '#f6efe0'; c.beginPath(); c.moveTo(118, y - 8); c.lineTo(214, y - 8); c.moveTo(118, y + 12); c.lineTo(180, y + 12); c.stroke(); };
    row(70, '#ffd08a', 0); row(158, '#ffe08a', 1); row(246, '#ff9f8a', 0);
  });
  at(part(box(0.94, 1.16, 0.08, 0.04), '#b9783f', { outline: 0.7 }), 0, 0, 0, g);
  at(new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.02), toon('#ffffff', { map: t }, 0)), 0, 0, 0.045, g);
  return g;
}
function utensils() { // 掛桿：擀麵棍、打蛋器、木匙、平底鍋
  const g = new THREE.Group(), z = 0.1;
  const P = (ge, c, o = 0.5) => part(ge, c, { outline: o });
  at(P(cyl(0.025, 0.025, 1.2, 8), '#e3b45f'), 0, 0.42, z, g).rotation.z = Math.PI / 2;
  at(P(cyl(0.06, 0.06, 0.5), '#d8a464'), -0.45, 0.05, z, g); for (const y of [0.35, -0.25]) at(P(cyl(0.028, 0.028, 0.12), '#a8643a'), -0.45, y, z, g);
  at(P(cyl(0.022, 0.022, 0.34, 8), '#a8643a'), -0.15, 0.2, z, g); for (const r of [0, 1.05, 2.1]) { const w = P(G('whisk', () => new THREE.TorusGeometry(0.1, 0.012, 5, 16)), '#dfe6e8', 0.25); w.scale.y = 1.5; w.rotation.y = r; at(w, -0.15, -0.1, z, g); }
  at(P(cyl(0.022, 0.022, 0.42, 8), '#c98f5a'), 0.13, 0.16, z, g); const sp = P(ball(0.09), '#c98f5a'); sp.scale.set(0.8, 1.2, 0.35); at(sp, 0.13, -0.12, z, g);
  at(P(cyl(0.022, 0.022, 0.3, 8), '#6b4632'), 0.45, 0.24, z, g); at(P(cyl(0.19, 0.17, 0.06, 20), '#5c5560'), 0.45, -0.08, z, g).rotation.x = Math.PI / 2; at(P(cyl(0.15, 0.15, 0.02, 20), '#7a7280', 0), 0.45, -0.08, z + 0.03, g).rotation.x = Math.PI / 2;
  return g;
}
function breadShelf(th) {
  const g = new THREE.Group();
  at(part(box(3.0, 0.1, 0.44, 0.03), th.wood, { outline: 0.7 }), 0, 0, 0, g);
  for (const s of [-1, 1]) at(part(box(0.09, 0.26, 0.3, 0.03), th.wood, { outline: 0.5 }), s * 1.15, -0.16, -0.05, g);
  ['roll', 'pineapple_bun', 'bean_bun'].forEach((k, i) => { const m = buildItem({ k }); m.scale.setScalar(1.15); at(m, -0.55 + i * 0.55, 0.05, 0.04, g); });
  const jar = (x, c) => { at(part(cyl(0.14, 0.14, 0.28, 18), c, { outline: 0.6 }), x, 0.19, 0, g); at(part(cyl(0.12, 0.12, 0.07, 18), '#a8643a', { outline: 0.5 }), x, 0.365, 0, g); at(part(box(0.16, 0.1, 0.02, 0.01), '#fff6e4', { outline: 0, cast: false }), x, 0.18, 0.137, g); };
  jar(-1.25, '#e98f6b'); jar(1.25, '#8fb89a'); jar(-0.95, '#f2d9a0'); jar(0.95, '#f2c14e');
  return g;
}

// 吊燈的暈光（貼在牆上，一張共用）
let haloTex = null;
const halo = (size, color, op) => {
  haloTex ||= canvasTex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 4, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.4, 'rgba(255,255,255,0.35)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
  return new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: haloTex, color, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending }));
};

// 整個背景：牆、窗、招牌、架子、吊燈、四周擺設。signText 由 kitchen.js 傳進來（要用同一套字）
export function buildShop(root, lv, th, W, H, signText) {
  const g = new THREE.Group(); root.add(g);
  const night = lv.theme === 'night';
  const wt = plaster(th);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(W + 12, 5), toon('#ffffff', { map: wt }, 0)); wall.receiveShadow = true; at(wall, W / 2, 3.7, -1.2, g);
  // 手機直拿看得到很高的牆：往上接一片同色的
  const upC = new THREE.Color(th.wall), m4 = th.wallTop.match(/[\d.]+/g).map(Number); upC.convertLinearToSRGB().lerp(new THREE.Color().setRGB(m4[0] / 255, m4[1] / 255, m4[2] / 255, THREE.LinearSRGBColorSpace), m4[3]).convertSRGBToLinear();
  const up = new THREE.Mesh(new THREE.PlaneGeometry(W + 60, 40), toon('#' + upC.getHexString(), {}, 0)); at(up, W / 2, 26.15, -1.21, g);
  g.add(plankWall(th, W));
  at(part(box(W + 12, 0.13, 0.14, 0.03), th.wood, { outline: 0.7 }), W / 2, 1.32, -1.12, g);
  for (const s of [-1, 1]) {
    const x = s < 0 ? -1.7 : W + 1.7;
    const side = new THREE.Mesh(new THREE.PlaneGeometry(H + 4, 5), toon('#ffffff', { map: wt }, 0)); side.rotation.y = -s * Math.PI / 2; side.receiveShadow = true; at(side, x, 3.7, H / 2, g);
    const low = new THREE.Mesh(new THREE.PlaneGeometry(H + 4, 1.3), toon(th.wains, {}, 0)); low.rotation.y = -s * Math.PI / 2; low.receiveShadow = true; at(low, x, 0.65, H / 2, g);
    at(part(box(0.14, 0.13, H + 4, 0.03), th.wood, { outline: 0.7 }), x - s * 0.06, 1.32, H / 2, g);
  }
  for (const x of [W * 0.22, W * 0.78]) at(windowUnit(th, night), x, 2.55, -1.18, g);
  const shelf = breadShelf(th); at(shelf, W / 2, 1.98, -0.98, g);
  // 木頭招牌
  at(part(box(2.9, 0.78, 0.12, 0.08), '#a8643a', { outline: 0.9 }), W / 2, 2.98, -1.08, g); at(part(box(2.68, 0.58, 0.06, 0.06), '#fff1d4', { outline: 0 }), W / 2, 2.98, -1.01, g);
  signText.userData.flat = true; signText.scale.setScalar(0.62); at(signText, W / 2, 2.98, -0.96, g);
  const gap = (W * 0.22 + 1.2 + W / 2 - 1.5) / 2; // 窗與架子中間的空位
  const ks = Math.min(1, (W / 2 - 1.5 - W * 0.22 - 1.2) / 1.05);
  const cb = chalkboard(night); cb.scale.setScalar(ks); at(cb, gap, 2.3, -1.12, g);
  const ut = utensils(); ut.scale.setScalar(ks * 0.9); at(ut, W - gap, 2.35, -1.18, g);
  // 吊燈：掛在黑板與掛桿上方，不擋招牌
  const lamps = [];
  for (const x of [gap, W - gap]) {
    const L = new THREE.Group();
    at(part(cyl(0.012, 0.012, 1.4, 5), '#5b4636', { outline: 0 }), 0, 0.85, 0, L);
    if (night) { const b = part(ball(0.24, 18, 12), '#ee5f4c', { outline: 0.7, cast: false, mat: toon('#ee5f4c', { emissive: new THREE.Color('#c8321e'), emissiveIntensity: 0.55 }) }); b.scale.y = 1.15; at(b, 0, 0, 0, L); for (const y of [0.27, -0.27]) at(part(cyl(0.11, 0.11, 0.06), '#e3b45f', { outline: 0.4, cast: false }), 0, y, 0, L); }
    else { at(part(dome(0.27), th.accent, { outline: 0.7, cast: false }), 0, 0, 0, L); at(new THREE.Mesh(ball(0.11), new THREE.MeshBasicMaterial({ color: '#fff3c9' })), 0, 0, 0, L); }
    at(L, x, 3.62, -0.55, g); lamps.push(L);
    const h1 = halo(night ? 3.2 : 2.4, night ? '#ff9a55' : '#ffe2a0', night ? 0.5 : 0.3); at(h1, x, 3.2, -1.1, g);
  }
  // 廚房四周的地上：左右走道與店面那一側（都在玩家走不到的地方，高度壓低不擋視線）
  const add = (m, x, z, r = 0) => { m.rotation.y = r; at(m, x, 0, z, g); };
  add(flourSack(), -0.75, H * 0.28, 0.5); add(flourSack('#efe0c4'), -0.95, H * 0.28 + 0.62, 0.9); add(woodCrate('berry'), -0.8, H * 0.62, 1.3);
  add(plantPot(1.05, '#e6c08a'), W + 0.85, H * 0.3); add(woodCrate('roll'), W + 0.8, H * 0.58, -1.35); add(flourSack(), W + 0.85, H * 0.58 + 0.95, -0.6);
  add(plantPot(1.15), 0.05, H + 0.72); add(baguetteBasket(), 0.72, H + 0.62);
  add(plantPot(1.05, '#e6c08a'), W - 0.1, H + 0.7);
  return { group: g, lamps };
}
