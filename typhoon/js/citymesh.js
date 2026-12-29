// 把城市資料蓋成 3D：所有靜態物件依材質合併成少數幾個大網格（手機也跑得動）。
import * as THREE from 'three';
import { toon, outlineMaterial } from './toon.js';
import { SIGNS } from './citydata.js';
import * as TX from './textures.js';
import { lotStyle, shopKind } from './streetstyle.js';
import { rng } from './util.js';

// ---- 幾何累積器：頂點、法線、UV、頂點色 ----
export class GeoBuf {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; }
  get count() { return this.p.length / 3; }
  quad(a, b, c, d, nrm, uvs, col) {
    const base = this.count;
    for (const v of [a, b, c, d]) this.p.push(v[0], v[1], v[2]);
    for (let k = 0; k < 4; k++) { this.n.push(nrm[0], nrm[1], nrm[2]); this.c.push(col.r, col.g, col.b); }
    for (const t of uvs) this.uv.push(t[0], t[1]);
    this.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  // 軸對齊方盒；uvFn(face, w, h) → 四個 uv（逆時針：左下、右下、右上、左上）
  box(x0, y0, z0, x1, y1, z1, col, uvFn = null, skip = '') {
    const U = (f, w, h) => (uvFn ? uvFn(f, w, h) : [[0, 0], [0, 0], [0, 0], [0, 0]]);
    if (!skip.includes('+x')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], U('+x', z1 - z0, y1 - y0), col);
    if (!skip.includes('-x')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], U('-x', z1 - z0, y1 - y0), col);
    if (!skip.includes('+z')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], U('+z', x1 - x0, y1 - y0), col);
    if (!skip.includes('-z')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], U('-z', x1 - x0, y1 - y0), col);
    if (!skip.includes('+y')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], U('+y', x1 - x0, z1 - z0), col);
    if (!skip.includes('-y')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], U('-y', x1 - x0, z1 - z0), col);
  }
  // 把一個 three 幾何（經矩陣轉換）倒進來，整個染成 col
  geo(g, m, col) {
    const gg = g.index ? g.toNonIndexed() : g;
    const P = gg.attributes.position, N = gg.attributes.normal, T = gg.attributes.uv;
    const v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(m), nn = new THREE.Vector3();
    const base = this.count;
    for (let k = 0; k < P.count; k++) {
      v.fromBufferAttribute(P, k).applyMatrix4(m); this.p.push(v.x, v.y, v.z);
      nn.fromBufferAttribute(N, k).applyMatrix3(nm).normalize(); this.n.push(nn.x, nn.y, nn.z);
      this.uv.push(T ? T.getX(k) : 0, T ? T.getY(k) : 0); this.c.push(col.r, col.g, col.b);
      this.i.push(base + k);
    }
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    g.computeBoundingSphere();
    return g;
  }
}
const C = (hex) => new THREE.Color(hex);

// 這一點的地面有多高：柏油路是 0，街區（人行道、公園、廟埕、市場）高一個路緣，港邊碼頭更高。
// 車輪要貼著這個高度畫。以前所有車子一律畫在路緣的高度，在馬路上等於浮在半空中 16 公分。
export const CURB = 0.16, WHARF = 0.5;
export function groundY(city, x, z) {
  if (z > city.shoreZ - 4) return WHARF;
  for (const b of city.blocks) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) return CURB;
  return 0;
}
const M4 = (x, y, z, ry = 0, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(sx, sy, sz));

// 依三角形的位置分到 cell 公尺見方的格子裡；一格一個 GeoBuf
function splitByCell(buf, cell) {
  const out = new Map();
  for (let t = 0; t < buf.i.length; t += 3) {
    const v = [buf.i[t], buf.i[t + 1], buf.i[t + 2]], mid = (a) => (buf.p[v[0] * 3 + a] + buf.p[v[1] * 3 + a] + buf.p[v[2] * 3 + a]) / 3;
    const key = Math.floor(mid(0) / cell) + ',' + Math.floor(mid(2) / cell);
    if (!out.has(key)) out.set(key, { b: new GeoBuf(), map: new Map() });
    const { b, map } = out.get(key);
    for (const q of v) {
      if (!map.has(q)) { map.set(q, b.count); b.p.push(...buf.p.slice(q * 3, q * 3 + 3)); b.n.push(...buf.n.slice(q * 3, q * 3 + 3)); b.c.push(...buf.c.slice(q * 3, q * 3 + 3)); b.uv.push(...buf.uv.slice(q * 2, q * 2 + 2)); }
      b.i.push(map.get(q));
    }
  }
  return [...out.values()].map((o) => o.b);
}

// 這間店的鐵捲門最多拉到哪裡（1＝全關）。取餐的店留一截透光，其他每三間留一間；連著幾間的高度也不一樣，颱風天的街上才有燈。
export function shutMax(l, i) { return l.big ? 1 : l.sign >= 0 ? [0.34, 0.5][i % 2] : i % 3 === 1 ? 0.62 : 1; }

// 店面裡面的「房間」：只有一片四邊形，在著色器裡算視線會打到後牆、側牆、天花板還是地板，
// 所以走過去的時候裡面會跟著錯開，看得出前框、玻璃、室內三層。完全不增加三角形。
// 頂點顏色的紅色存店面寬度（公尺／20）；貼圖第 10（住家鐵門）、11（半拉鐵捲門）格是平的，不做房間。
const ROOM_VERT = `attribute vec3 color; varying vec2 vQ; varying float vKind; varying float vWide; varying vec3 vRay;
void main() {
  vec2 cell = floor( vec2( uv.x, 1.0 - uv.y ) * 4.0 );
  vKind = cell.y * 4.0 + cell.x; vWide = color.r * 20.0;
  vQ = vec2( uv.x - cell.x * 0.25 - 0.001, uv.y - ( 1.0 - ( cell.y + 1.0 ) * 0.25 ) - 0.001 ) / 0.248;
  vec3 V = ( modelMatrix * vec4( position, 1.0 ) ).xyz - cameraPosition;
  vRay = vec3( V.x * normal.z - V.z * normal.x, V.y, - dot( V, normal ) );`;
const ROOM_FRAG = `varying vec2 vQ; varying float vKind; varying float vWide; varying vec3 vRay;
const float ROOM_H = 2.7, ROOM_D = 1.25;
vec3 roomColor( sampler2D tx, vec2 muv ) {
  vec2 gx = dFdx( muv ), gy = dFdy( muv );
  float kind = floor( vKind + 0.5 );
  if ( kind > 9.5 && kind < 11.5 ) return textureGrad( tx, muv, gx, gy ).rgb;
  vec2 p = vQ * vec2( vWide, ROOM_H );
  bool glass = kind > 2.5 && kind != 8.0;
  // 第一層：門框、玻璃的直框、橫框與踢腳
  float m = vWide / max( 2.0, floor( vWide / 1.7 + 0.5 ) ), e = min( p.x, vWide - p.x );
  float mul = abs( fract( p.x / m + 0.5 ) - 0.5 ) * m;
  if ( e < 0.09 || p.y > ROOM_H - 0.1 || ( glass && ( mul < 0.04 || p.y < 0.3 || abs( p.y - 2.08 ) < 0.035 ) ) ) return vec3( 0.075, 0.032, 0.022 );
  // 第三層：視線打到房間的哪一面
  vec3 d = vec3( vRay.xy, max( vRay.z, 0.001 ) );
  float tb = ROOM_D / d.z;
  float ts = ( d.x > 0.0 ? vWide - p.x : - p.x ) / ( abs( d.x ) < 0.0001 ? 0.0001 : d.x );
  float ty = ( d.y > 0.0 ? ROOM_H - p.y : - p.y ) / ( abs( d.y ) < 0.0001 ? 0.0001 : d.y );
  float t = min( tb, min( ts, ty ) ), z = t * d.z / ROOM_D;
  vec3 c;
  if ( t == tb ) {
    vec2 h = clamp( ( p + d.xy * t ) / vec2( vWide, ROOM_H ), 0.03, 0.97 );
    c = textureGrad( tx, muv + ( h - vQ ) * 0.248, gx, gy ).rgb * 1.12;
  } else if ( t == ts ) c = vec3( 0.66, 0.35, 0.15 ) * ( 0.34 + 0.5 * z );
  else if ( d.y > 0.0 ) c = vec3( 0.62, 0.34, 0.16 ) * ( 0.22 + 0.4 * z );
  else c = vec3( 0.42, 0.2, 0.1 ) * ( 0.42 + 0.5 * z );
  // 第二層：玻璃上斜斜的一道反光
  if ( glass ) { float k = fract( ( p.x + p.y * 0.45 ) / m ); c = mix( c, vec3( 0.62, 0.72, 0.72 ), k > 0.62 && k < 0.78 ? 0.16 : 0.03 ); }
  return c;
}
void main() {`;

function withOutline(mesh, scale = 1) {
  const o = new THREE.Mesh(mesh.geometry, outlineMaterial(scale));
  o.raycast = () => {}; o.frustumCulled = mesh.frustumCulled; mesh.add(o); return mesh;
}

export function buildCityMesh(city, scene) {
  const r = rng(city.cfg.seed + 7);
  const root = new THREE.Group(); scene.add(root);
  const facade = new GeoBuf(), solid = new GeoBuf(), thin = new GeoBuf(), marks = new GeoBuf(), shops = new GeoBuf(), shut = new GeoBuf(), signs = new GeoBuf(), walk = new GeoBuf(), stallSigns = new GeoBuf();
  const { R, P, G, size } = city;
  const white = C('#ffffff');

  // ---- 地面：柏油、人行道、草地、廣場 ----
  const asphaltTex = TX.asphaltTexture(); asphaltTex.repeat.set(1, 1);
  const GS = 2400;   // 地面要大到看不到邊（標題的高空鏡頭也是）
  const groundGeo = new THREE.PlaneGeometry(GS, GS, 1, 1);
  const gu = groundGeo.attributes.uv; for (let k = 0; k < gu.count; k++) gu.setXY(k, gu.getX(k) * GS / 9, gu.getY(k) * GS / 9);
  const asphaltMat = toon('#ffffff', { map: asphaltTex }); asphaltMat.color = new THREE.Color('#ffffff');
  const ground = new THREE.Mesh(groundGeo, new THREE.MeshToonMaterial({ map: asphaltTex, gradientMap: asphaltMat.gradientMap }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(size / 2, 0, size / 2); ground.receiveShadow = true; root.add(ground);

  const curb = C('#d8d4cc');
  for (const b of city.blocks) {
    const top = b.type === 'park' ? C('#8fbf6a') : (b.type === 'temple' || b.type === 'market') ? C('#e4d6c2') : white;
    const target = b.type === 'park' || b.type === 'temple' || b.type === 'market' ? solid : walk;
    const wuv = (f, w, h) => f === '+y' ? [[b.x0 / 2, b.z1 / 2], [b.x1 / 2, b.z1 / 2], [b.x1 / 2, b.z0 / 2], [b.x0 / 2, b.z0 / 2]] : [[0, 0], [0, 0], [0, 0], [0, 0]];
    target.box(b.x0, 0, b.z0, b.x1, 0.16, b.z1, top, wuv, '-y');
    // 路緣石
    solid.box(b.x0 - 0.05, 0, b.z0 - 0.05, b.x1 + 0.05, 0.12, b.z0 + 0.25, curb, null, '-y');
    solid.box(b.x0 - 0.05, 0, b.z1 - 0.25, b.x1 + 0.05, 0.12, b.z1 + 0.05, curb, null, '-y');
    if (target === solid) {
      // 公園、廟埕、市場的外圈也鋪紅磚道，跟整條街接起來（鋪在同一個高度上，只差半公分）
      const w = b.type === 'park' ? 1.5 : city.SW, u = (x0, z0, x1, z1) => walk.quad([x0, 0.165, z1], [x1, 0.165, z1], [x1, 0.165, z0], [x0, 0.165, z0], [0, 1, 0], [[x0 / 2, z1 / 2], [x1 / 2, z1 / 2], [x1 / 2, z0 / 2], [x0 / 2, z0 / 2]], white);
      u(b.x0, b.z0, b.x1, b.z0 + w); u(b.x0, b.z1 - w, b.x1, b.z1); u(b.x0, b.z0 + w, b.x0 + w, b.z1 - w); u(b.x1 - w, b.z0 + w, b.x1, b.z1 - w);
      // 廟埕、市場的大塊石板：畫出接縫，不然是一大片空地
      if (b.type !== 'park') for (let k = 0, j = C('#c2a78c'), e = 0.03, x0 = b.x0 + w, x1 = b.x1 - w, z0 = b.z0 + w, z1 = b.z1 - w; k < 40; k++) {
        const x = x0 + k * 2.2, z = z0 + k * 2.2, g = (a, c, d, f) => marks.quad([a, 0.172, f], [d, 0.172, f], [d, 0.172, c], [a, 0.172, c], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], j);
        if (x < x1) g(x - e, z0, x + e, z1); if (z < z1) g(x0, z - e, x1, z + e);
      }
    } else {
      // 人行道內側的地（街區後院）用灰色蓋起來
      solid.box(b.x0 + city.SW + 0.5, 0.16, b.z0 + city.SW + 0.5, b.x1 - city.SW - 0.5, 0.2, b.z1 - city.SW - 0.5, C('#b9b2a6'), null, '-y');
    }
  }

  // ---- 標線：中央雙黃線、車道虛線、斑馬線、停止線、機車待轉區 ----
  const Y = 0.025, yellow = C('#dfae4c'), lineW = C('#cdbda2');   // 標線是舊舊的米白，不是純白：斑馬線不能比招牌還搶眼
  const flat = (x0, z0, x1, z1, col, y = Y) => marks.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], col);
  for (let i = 0; i <= G; i++) {
    for (let j = 0; j < G; j++) {
      const a = P(j) + R / 2 + 2.6, b = P(j + 1) - R / 2 - 2.6;
      // 東西向（z = P(i)）
      flat(a, P(i) - 0.22, b, P(i) - 0.08, yellow); flat(a, P(i) + 0.08, b, P(i) + 0.22, yellow);
      for (let s = a + 1; s < b - 2; s += 6) { flat(s, P(i) - 3.6, s + 3, P(i) - 3.45, lineW); flat(s, P(i) + 3.45, s + 3, P(i) + 3.6, lineW); }
      // 南北向（x = P(i)）
      flat(P(i) - 0.22, a, P(i) - 0.08, b, yellow); flat(P(i) + 0.08, a, P(i) + 0.22, b, yellow);
      for (let s = a + 1; s < b - 2; s += 6) { flat(P(i) - 3.6, s, P(i) - 3.45, s + 3, lineW); flat(P(i) + 3.45, s, P(i) + 3.6, s + 3, lineW); }
    }
  }
  for (const it of city.inters) {
    const h = R / 2;
    // 斑馬線（四個方向）
    for (let k = -h + 0.8; k < h - 0.6; k += 1.1) {
      flat(it.x + k, it.z - h - 2.4, it.x + k + 0.55, it.z - h - 0.2, lineW);
      flat(it.x + k, it.z + h + 0.2, it.x + k + 0.55, it.z + h + 2.4, lineW);
      flat(it.x - h - 2.4, it.z + k, it.x - h - 0.2, it.z + k + 0.55, lineW);
      flat(it.x + h + 0.2, it.z + k, it.x + h + 2.4, it.z + k + 0.55, lineW);
    }
    // 停止線（進入方向的右半邊）
    flat(it.x - h - 2.9, it.z, it.x - h - 2.6, it.z + h, lineW);
    flat(it.x + h + 2.6, it.z - h, it.x + h + 2.9, it.z, lineW);
    flat(it.x - h, it.z - h - 2.9, it.x, it.z - h - 2.6, lineW);
    flat(it.x, it.z + h + 2.6, it.x + h, it.z + h + 2.9, lineW);
    // 機車待轉區（白框，台灣特有）
    const box = (x0, z0, x1, z1) => { flat(x0, z0, x1, z0 + 0.12, lineW); flat(x0, z1 - 0.12, x1, z1, lineW); flat(x0, z0, x0 + 0.12, z1, lineW); flat(x1 - 0.12, z0, x1, z1, lineW); };
    box(it.x + h + 2.9, it.z - 4.9, it.x + h + 5.1, it.z - 2.6);
    box(it.x - h - 5.1, it.z + 2.6, it.x - h - 2.9, it.z + 4.9);
  }

  // 路面的生活痕跡：補過的柏油、人孔蓋、路邊水溝蓋（只是畫在地上的，不會絆到車）
  const hole = new THREE.CircleGeometry(0.42, 14); hole.rotateX(-Math.PI / 2);
  const rim = new THREE.RingGeometry(0.42, 0.5, 14); rim.rotateX(-Math.PI / 2);
  for (let i = 0; i <= G; i++) for (let j = 0; j < G; j++) for (const ax of [0, 1]) {
    const a = P(j) + R / 2 + 4, b = P(j + 1) - R / 2 - 4, q = (s, o) => (ax ? [P(i) + o, s] : [s, P(i) + o]);
    for (let k = 0; k < 2; k++) {
      const s = r.range(a, b - 5), o = r.pick([-5.4, -2.4, 1.3, 4.2]), len = r.range(1.6, 4.6), wd = r.range(0.9, 1.5), [x0, z0] = q(s, o), [x1, z1] = q(s + len, o + wd);
      flat(x0, z0, x1, z1, C(r.pick(['#736c6b', '#777070', '#706868'])), 0.012);
    }
    const [hx, hz] = q(r.range(a, b), r.pick([-1.9, 1.9]));
    marks.geo(hole, M4(hx, 0.03, hz), C('#5b5350')); marks.geo(rim, M4(hx, 0.032, hz), C('#3f3836'));
    for (const e of [-1, 1]) for (let s = a + 3; s < b; s += 11) {
      const c0 = e * (R / 2 - 0.62), [x0, z0] = q(s, c0 - 0.24), [x1, z1] = q(s + 0.95, c0 + 0.24); flat(x0, z0, x1, z1, C('#4a4342'), 0.02);
      for (let k = 0; k < 4; k++) { const [u0, v0] = q(s + 0.1 + k * 0.22, c0 - 0.18), [u1, v1] = q(s + 0.2 + k * 0.22, c0 + 0.18); flat(u0, v0, u1, v1, C('#8b8078'), 0.024); }
    }
  }

  // ---- 樓 ----
  const fh = 3.2;
  for (let li = 0; li < city.lots.length; li++) {
    const l = city.lots[li];
    const wall = C(l.big ? l.wall : lotStyle(city, li).wall);   // 顏色跟立體零件同一套，遠近切換才看不出來
    const rect = l.rect, inX = -l.dir[0], inZ = -l.dir[1];
    const H = l.floors * l.fh;
    const uOff = r() < 0.5 ? 0 : 0.5;
    if (l.big) {
      // 倉庫：鐵皮牆＋斜屋頂感的頂部
      solid.box(rect.x0, 0, rect.z0, rect.x1, H, rect.z1, wall);
      solid.box(rect.x0 - 0.2, H, rect.z0 - 0.2, rect.x1 + 0.2, H + 0.5, rect.z1 + 0.2, C('#7b8a8f'));
      // 大門
      const w = Math.min(6, l.w - 2), gx = l.fx + l.dir[0] * 0.03, gz = l.fz + l.dir[1] * 0.03;
      addFrontQuad(shut, l, gx, gz, w, 0.16, 4.4, white, [[0, 0], [w / 2, 0], [w / 2, 1], [0, 1]]);
      continue;
    }
    // 樓上（二樓以上）：有窗戶的外牆
    const fuv = (f, w, h) => {
      if (f === '+y' || f === '-y') return [[0.012, 0.5], [0.012, 0.5], [0.012, 0.5], [0.012, 0.5]];
      const u0 = uOff, u1 = uOff + w / 6, v0 = 0, v1 = h / fh;
      return [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    };
    facade.box(rect.x0, fh, rect.z0, rect.x1, H, rect.z1, wall, fuv);
    // 女兒牆
    solid.box(rect.x0, H, rect.z0, rect.x1, H + 0.6, rect.z1, wall.clone().multiplyScalar(0.92), null, '-y');
    solid.box(rect.x0 + 0.25, H + 0.6, rect.z0 + 0.25, rect.x1 - 0.25, H + 0.62, rect.z1 - 0.25, C('#9c968c'), null, '-y');
    // 一樓：騎樓退縮或貼齊
    const ad = l.ad;
    const g0 = { x0: rect.x0 + (l.dir[0] < 0 ? ad : 0), x1: rect.x1 - (l.dir[0] > 0 ? ad : 0), z0: rect.z0 + (l.dir[1] < 0 ? ad : 0), z1: rect.z1 - (l.dir[1] > 0 ? ad : 0) };
    const gWall = wall.clone().multiplyScalar(ad > 0 ? 0.62 : 0.8);   // 騎樓裡面的牆比外面暗，前後才分得開
    solid.box(g0.x0, 0.16, g0.z0, g0.x1, fh, g0.z1, gWall, null, '-y');
    // 店面＋鐵捲門：貼在一樓正面
    const fx = l.fx + inX * ad - l.dir[0] * -0.02, fz = l.fz + inZ * ad - l.dir[1] * -0.02;
    const sw = l.w - 1.0;
    addFrontQuad(shops, l, fx, fz, sw, 0.16, 2.7, new THREE.Color(sw / 20, 0, 0), TX.shopUV(shopKind(city, li)));
    addFrontQuad(shut, l, fx + l.dir[0] * 0.03, fz + l.dir[1] * 0.03, sw, 0.16, 2.7, new THREE.Color(shutMax(l, li), 0, 0), [[0, 0], [sw / 2, 0], [sw / 2, 1], [0, 1]]);
    // 店面上方的橫樑
    if (ad > 0) {
      for (const side of [-1, 1]) {
        const px = l.fx + inX * 0.3 + (l.ax === 'x' ? side * (l.w / 2 - 0.25) : 0), pz = l.fz + inZ * 0.3 + (l.ax === 'z' ? side * (l.w / 2 - 0.25) : 0);
        solid.box(px - 0.24, 0.16, pz - 0.24, px + 0.24, fh, pz + 0.24, wall.clone().multiplyScalar(0.95), null, '-y');
      }
      // 騎樓地坪
      const a = l.arcadeRect;
      walk.box(a.x0, 0.16, a.z0, a.x1, 0.19, a.z1, C('#b3a396'), (f) => f === '+y' ? [[a.x0 / 2, a.z1 / 2], [a.x1 / 2, a.z1 / 2], [a.x1 / 2, a.z0 / 2], [a.x0 / 2, a.z0 / 2]] : [[0, 0], [0, 0], [0, 0], [0, 0]], '-y');
    }
    // 雨遮（鐵皮，彩色）
    if (r() < 0.35) {
      const col = C(r.pick(['#5b8fb9', '#7fb77e', '#e8574a', '#f2c14e']));
      const y = fh + l.fh * r.int(0, Math.max(0, l.floors - 2)) + 2.6;
      const ex = l.fx + l.dir[0] * 0.5, ez = l.fz + l.dir[1] * 0.5;
      const hx = l.ax === 'x' ? l.w / 2 - 0.3 : 0.5, hz = l.ax === 'z' ? l.w / 2 - 0.3 : 0.5;
      if (y < H - 0.5) solid.box(ex - hx, y, ez - hz, ex + hx, y + 0.12, ez + hz, col);
    }
    // 直立招牌
    if (l.sign >= 0) {
      const side = r() < 0.5 ? -1 : 1;
      const sh = Math.min(H - fh - 0.4, r.range(3.2, 5.2));
      if (sh > 1.6) addSign(signs, solid, l, side, fh + 0.35, sh, l.sign);
    }
  }
  function addFrontQuad(buf, l, cx, cz, w, y0, h, col, uvs) {
    // 面向街道（l.dir）的一片四邊形
    const dx = l.dir[0], dz = l.dir[1];
    const tx = dz, tz = -dx;  // 沿著門面的方向（讓四邊形正面朝街）
    const a = [cx - tx * w / 2, y0, cz - tz * w / 2], b = [cx + tx * w / 2, y0, cz + tz * w / 2];
    buf.quad([a[0], y0, a[2]], [b[0], y0, b[2]], [b[0], y0 + h, b[2]], [a[0], y0 + h, a[2]], [dx, 0, dz], uvs, col);
  }
  function addSign(buf, edge, l, side, y0, h, idx) {
    const uv = TX.signUV(idx);
    const out = 1.1, th = 0.2; h = Math.min(h, 3.9); const wd = h / 8;   // 板子照貼圖的 1：4，字才不會被拉長
    const tx = -l.dir[1], tz = l.dir[0];
    const cx = l.fx + tx * side * (l.w / 2 - 0.5) + l.dir[0] * (out / 2 + 0.05), cz = l.fz + tz * side * (l.w / 2 - 0.5) + l.dir[1] * (out / 2 + 0.05);
    // 招牌板面垂直於牆，兩面都看得到字
    const nx = tx, nz = tz;               // 板面法線（沿著街）
    const ux = l.dir[0], uz = l.dir[1];   // 板面水平方向（往街外）
    for (const s of [1, -1]) {
      // 這一面朝 N=(nx,nz)*s；看的人往 -N 看，他的右手方向＝(N.z, -N.x)
      const Nx = nx * s, Nz = nz * s, rx = Nz, rz = -Nx;
      const ox = cx + Nx * th / 2, oz = cz + Nz * th / 2;
      const L = [ox - rx * wd, oz - rz * wd], Rr = [ox + rx * wd, oz + rz * wd];
      buf.quad([L[0], y0, L[1]], [Rr[0], y0, Rr[1]], [Rr[0], y0 + h, Rr[1]], [L[0], y0 + h, L[1]], [Nx, 0, Nz], [[uv.u0, uv.v0], [uv.u1, uv.v0], [uv.u1, uv.v1], [uv.u0, uv.v1]], white);
    }
    // 外框（深色鐵框）
    const ex = Math.abs(ux) * wd + Math.abs(nx) * th / 2 + 0.04, ez = Math.abs(uz) * wd + Math.abs(nz) * th / 2 + 0.04;
    edge.box(cx - ex, y0 + h, cz - ez, cx + ex, y0 + h + 0.12, cz + ez, C('#4a3830'));
    edge.box(cx - ex, y0 - 0.12, cz - ez, cx + ex, y0, cz + ez, C('#4a3830'));
  }

  // ---- 頂樓水塔（藍色塑膠、不鏽鋼）＋ 冷氣不另外放（在外牆貼圖裡） ----
  const tankGeo = new THREE.CylinderGeometry(0.75, 0.75, 1.5, 14);
  for (const t of city.props.tanks) {
    solid.geo(tankGeo, M4(t.x, t.y + 0.6 + 0.75, t.z), C(t.k ? '#4f8fc9' : '#cfd6db'));
    solid.box(t.x - 0.9, t.y + 0.6, t.z - 0.9, t.x + 0.9, t.y + 0.66, t.z + 0.9, C('#7a7a7a'));
  }

  // ---- 廟 ----
  const T = city.special.temple;
  if (T) buildTemple(solid, T);
  // ---- 夜市攤車 ----
  for (const s of city.props.stalls) {
    const cols = ['#e8574a', '#f2c14e', '#5b8fb9', '#7fb77e', '#c27ba0', '#f39c5a'];
    solid.box(s.x - s.w / 2, 0.16, s.z - s.d / 2, s.x + s.w / 2, 1.05, s.z + s.d / 2, C('#c9b8a3'));
    solid.box(s.x - s.w / 2 - 0.05, 1.05, s.z - s.d / 2 - 0.05, s.x + s.w / 2 + 0.05, 1.12, s.z + s.d / 2 + 0.05, C('#f4f1ea'));
    for (const cx of [s.x - s.w / 2 + 0.1, s.x + s.w / 2 - 0.1]) for (const cz of [s.z - s.d / 2 + 0.1, s.z + s.d / 2 - 0.1]) solid.box(cx - 0.05, 1.12, cz - 0.05, cx + 0.05, 2.4, cz + 0.05, C('#8a8a8a'));
    // 條紋遮雨棚
    for (let k = 0; k < 6; k++) {
      const x0 = s.x - s.w / 2 - 0.2 + k * (s.w + 0.4) / 6;
      solid.box(x0, 2.4, s.z - s.d / 2 - 0.35, x0 + (s.w + 0.4) / 6, 2.55, s.z + s.d / 2 + 0.35, C(k % 2 ? '#fff6e4' : cols[s.c]));
    }
    const uv = TX.stallUV(s.sign);
    const y0 = 1.9, x0 = s.x - 1.2, x1 = s.x + 1.2, z = s.z - s.d / 2 - 0.36;
    stallSigns.quad([x1, y0, z], [x0, y0, z], [x0, y0 + 0.5, z], [x1, y0 + 0.5, z], [0, 0, -1], [[uv.u1, uv.v0], [uv.u0, uv.v0], [uv.u0, uv.v1], [uv.u1, uv.v1]], white);
    const z2 = s.z + s.d / 2 + 0.36;
    stallSigns.quad([x0, y0, z2], [x1, y0, z2], [x1, y0 + 0.5, z2], [x0, y0 + 0.5, z2], [0, 0, 1], [[uv.u0, uv.v0], [uv.u1, uv.v0], [uv.u1, uv.v1], [uv.u0, uv.v1]], white);
  }
  // ---- 公園：池塘、長椅 ----
  const PK = city.special.park;
  if (PK) {
    solid.box(PK.x - 7, 0.16, PK.z - 5, PK.x + 7, 0.35, PK.z + 5, C('#d8cbb0'));
    const pond = new THREE.Mesh(new THREE.CircleGeometry(1, 40), toon('#6fb7d6', {}, 0.3)); pond.rotation.x = -Math.PI / 2; pond.scale.set(6.4, 4.4, 1); pond.position.set(PK.x, 0.37, PK.z); root.add(pond);
    for (const b of city.props.benches) { solid.box(b.x - 1, 0.45, b.z - 0.25, b.x + 1, 0.55, b.z + 0.25, C('#a0703f')); solid.box(b.x - 0.9, 0.16, b.z - 0.2, b.x - 0.8, 0.45, b.z + 0.2, C('#555')); solid.box(b.x + 0.8, 0.16, b.z - 0.2, b.x + 0.9, 0.45, b.z + 0.2, C('#555')); }
  }
  // ---- 港口：貨櫃、吊車、碼頭 ----
  const shore = city.shoreZ;
  solid.box(-30, 0, shore - 4, size + 30, 0.5, shore + 14, C('#bdb6a8'));
  solid.box(-30, -0.5, shore + 14, size + 30, 0.6, shore + 14.6, C('#8f877a'));
  for (const c of city.props.containers) for (let k = 0; k < c.h; k++) {
    const col = C(['#c0392b', '#2e86c1', '#d68910', '#1e8449', '#7d3c98'][(c.c + k) % 5]);
    solid.box(c.x - 3, 0.5 + k * 2.6, c.z - 1.25, c.x + 3, 0.5 + (k + 1) * 2.6 - 0.05, c.z + 1.25, col);
  }
  for (const cx of [60, 170, 250]) buildCrane(solid, cx, shore + 12);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(2000, 600), toon('#5aa3c9', {}, 0)); sea.rotation.x = -Math.PI / 2; sea.position.set(size / 2, 0.05, shore + 314); root.add(sea);
  // ---- 城外：北邊的山、東西兩側遠方樓群 ----
  const hillGeo = new THREE.IcosahedronGeometry(1, 2);
  for (let k = 0; k < 11; k++) solid.geo(hillGeo, M4(-60 + k * 42, -6, -70 - r.range(0, 40), 0, r.range(40, 60), r.range(26, 50), 34), C(k % 2 ? '#7fa86a' : '#6f9a5e'));
  for (let k = 0; k < 40; k++) {
    const side = k % 2 ? -1 : 1, x = side < 0 ? -R / 2 - 6 - r.range(0, 40) : size + R / 2 + 6 + r.range(0, 40), z = r.range(-20, size + 10);
    const w = r.range(6, 12), d = r.range(6, 12), h = r.range(8, 24);
    facade.box(x - w / 2, 0, z - d / 2, x + w / 2, h, z + d / 2, C(r.pick(['#efd2a6', '#e3ab7c', '#f3e3c6'])), (f, ww, hh) => f === '+y' || f === '-y' ? [[0.012, 0.5], [0.012, 0.5], [0.012, 0.5], [0.012, 0.5]] : [[0, 0], [ww / 6, 0], [ww / 6, hh / 3.2], [0, hh / 3.2]]);
  }
  for (let k = 0; k < 18; k++) {
    const x = -20 + k * 19, z = -R / 2 - 6 - r.range(0, 10), w = r.range(8, 14), h = r.range(6, 14);
    facade.box(x - w / 2, 0, z - 5, x + w / 2, h, z + 5, C(r.pick(['#efd2a6', '#e6b98f', '#d98f63'])), (f, ww, hh) => f === '+y' || f === '-y' ? [[0.012, 0.5], [0.012, 0.5], [0.012, 0.5], [0.012, 0.5]] : [[0, 0], [ww / 6, 0], [ww / 6, hh / 3.2], [0, hh / 3.2]]);
  }

  // ---- 紅綠燈桿＋路燈桿（燈泡另外做成會變色的 instanced） ----
  const poleGeo = new THREE.CylinderGeometry(0.09, 0.11, 1, 8);
  const heads = [];
  for (const it of city.inters) {
    const h = R / 2 + 0.9;
    // 東北角與西南角各一支
    for (const [sx, sz] of [[1, -1], [-1, 1]]) {
      const px = it.x + sx * h, pz = it.z + sz * h;
      thin.geo(poleGeo, M4(px, 2.6, pz, 0, 1, 5.2, 1), C('#5c6166'));
      // 橫桿伸進路口
      thin.box(Math.min(px, px - sx * 4), 5.0, pz - 0.07, Math.max(px, px - sx * 4), 5.14, pz + 0.07, C('#5c6166'));
      thin.box(px - 0.07, 5.0, Math.min(pz, pz - sz * 4), px + 0.07, 5.14, Math.max(pz, pz - sz * 4), C('#5c6166'));
      // 燈箱：給東西向看的（掛在南北橫桿上，面向東或西）與給南北向看的
      heads.push({ x: px, z: pz - sz * 3.6, axis: 'x', face: sx > 0 ? -1 : 1, it });
      heads.push({ x: px - sx * 3.6, z: pz, axis: 'z', face: sz > 0 ? -1 : 1, it });
    }
  }
  for (const hd of heads) {
    const along = hd.axis === 'x';
    // 燈箱：橫式三燈
    if (along) thin.box(hd.x - 0.18, 4.55, hd.z - 0.65, hd.x + 0.18, 5.0, hd.z + 0.65, C('#3d4246'));
    else thin.box(hd.x - 0.65, 4.55, hd.z - 0.18, hd.x + 0.65, 5.0, hd.z + 0.18, C('#3d4246'));
  }
  for (const l of city.props.lamps) {
    thin.geo(poleGeo, M4(l.x, 3.1, l.z, 0, 0.8, 6.2, 0.8), C('#6b7075'));
    thin.box(l.x - 0.12, 6.1, l.z - (l.rot ? 1.4 : 0), l.x + 0.12, 6.22, l.z + (l.rot ? 0 : 1.4), C('#6b7075'));
  }

  // ---- 合併成網格 ----
  const fTex = TX.facadeTextures();
  const facadeMat = new THREE.MeshToonMaterial({ map: fTex.map, emissiveMap: fTex.emissive, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0, vertexColors: true, gradientMap: asphaltMat.gradientMap });
  const solidMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: asphaltMat.gradientMap });
  const shopTex = TX.shopTexture();
  const shopMat = new THREE.MeshToonMaterial({ map: shopTex, emissiveMap: shopTex, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.15, gradientMap: asphaltMat.gradientMap });
  shopMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('void main() {', ROOM_VERT);
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', ROOM_FRAG)
      .replace('#include <map_fragment>', 'vec3 room = roomColor( map, vMapUv ); diffuseColor.rgb *= room;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= room * vec3( 1.12, 0.86, 0.56 );');
  };
  const shutterUniform = { value: 0 };
  const shutMat = new THREE.MeshToonMaterial({ map: TX.shutterTexture(), gradientMap: asphaltMat.gradientMap, side: THREE.DoubleSide });
  shutMat.onBeforeCompile = (sh) => {
    sh.uniforms.uShutter = shutterUniform;
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'attribute vec3 color; varying float vShY; varying float vMax;\nvoid main() {\n vMax = color.r;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvShY = uv.y;');
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform float uShutter; varying float vShY; varying float vMax;\nvoid main() {\n float shEdge = 1.0 - min( uShutter, vMax );\n if (vShY < shEdge) discard;')
      // 捲門下緣那根橫桿
      .replace('#include <map_fragment>', '#include <map_fragment>\n if ( vShY < shEdge + 0.035 ) diffuseColor.rgb *= 0.42;');
  };
  const signTex = TX.signTexture();
  const signMat = new THREE.MeshToonMaterial({ map: signTex, emissiveMap: signTex, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.05, gradientMap: asphaltMat.gradientMap });
  const stallTex = TX.stallSignTexture();
  const stallMat = new THREE.MeshToonMaterial({ map: stallTex, emissiveMap: stallTex, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.1, gradientMap: asphaltMat.gradientMap });
  const walkTex = TX.sidewalkTexture();
  const walkMat = new THREE.MeshToonMaterial({ map: walkTex, vertexColors: true, gradientMap: asphaltMat.gradientMap });
  const markMat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: asphaltMat.gradientMap, polygonOffset: true, polygonOffsetFactor: -2 });

  const mk = (buf, mat, { outline = 0, cast = true, receive = true } = {}) => {
    if (!buf.count) return null;
    const m = new THREE.Mesh(buf.build(), mat); m.castShadow = cast; m.receiveShadow = receive;
    if (outline) withOutline(m, outline);
    root.add(m); return m;
  };
  mk(facade, facadeMat, { outline: 1 });
  // 實心零件面數最多（本體、外框、影子要畫三次）：切成一格一格的，鏡頭和影子範圍外的整格不畫
  for (const part of splitByCell(solid, city.S * 2)) mk(part, solidMat, { outline: 1 });
  mk(thin, solidMat, {});   // 細長的桿子不描邊（遠處會變黑團）
  mk(walk, walkMat, { cast: false });
  mk(marks, markMat, { cast: false });
  mk(shops, shopMat, { cast: false });
  mk(shut, shutMat, { cast: false });
  mk(signs, signMat, { cast: true });
  mk(stallSigns, stallMat, { cast: false });

  // 紅綠燈燈泡：每個燈箱三顆，每幀換色
  // 燈泡只有十幾公分、全城四百多顆：面數用少的（原本每顆 140 個三角形，全部加起來比整座城的樓還多）
  // 再改成朝外的圓片：燈泡嵌在燈箱裡，只看得到正面，球的背面都是白畫的
  const bulbGeo = new THREE.CircleGeometry(0.15, 12);
  const bulbs = new THREE.InstancedMesh(bulbGeo, new THREE.MeshBasicMaterial({ color: '#ffffff' }), heads.length * 3);
  heads.forEach((hd, k) => {
    for (let b = 0; b < 3; b++) {
      const off = (b - 1) * 0.42;
      const x = hd.axis === 'x' ? hd.x + hd.face * 0.19 : hd.x + off, z = hd.axis === 'x' ? hd.z + off : hd.z + hd.face * 0.19;
      bulbs.setMatrixAt(k * 3 + b, M4(x, 4.78, z, hd.axis === 'x' ? hd.face * Math.PI / 2 : hd.face > 0 ? 0 : Math.PI));
    }
  });
  bulbs.instanceMatrix.needsUpdate = true; root.add(bulbs);
  const COLS = { r: [C('#ff4b3e'), C('#3a1c1a')], y: [C('#ffc23a'), C('#3a321a')], g: [C('#3ee07a'), C('#1a3a24')] };

  // 路燈與燈籠的燈泡（晚上亮）
  const lampGeo = new THREE.SphereGeometry(0.28, 8, 6);
  const lampMat = new THREE.MeshBasicMaterial({ color: '#8a8a7a' });
  const lampBulbs = new THREE.InstancedMesh(lampGeo, lampMat, Math.max(1, city.props.lamps.length));
  city.props.lamps.forEach((l, k) => lampBulbs.setMatrixAt(k, M4(l.x, 6.0, l.z + (l.rot ? -1.3 : 1.3), 0, 1, 0.6, 1)));
  root.add(lampBulbs);
  const lanterns = [];
  for (const s of city.props.lanterns) for (let k = 0; k < s.n; k++) { const t = (k + 0.5) / s.n; lanterns.push([s.x0 + (s.x1 - s.x0) * t, 4.2 - Math.sin(t * Math.PI) * 0.5, s.z0 + (s.z1 - s.z0) * t]); }
  const lanternMat = new THREE.MeshToonMaterial({ color: '#e8473a', emissive: new THREE.Color('#ff6a3a'), emissiveIntensity: 0.1, gradientMap: asphaltMat.gradientMap });
  const lanternMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.34, 14, 10), lanternMat, Math.max(1, lanterns.length));
  lanterns.forEach((p, k) => lanternMesh.setMatrixAt(k, M4(p[0], p[1], p[2], 0, 1, 1.25, 1)));
  root.add(lanternMesh);

  // 夜晚地面光暈（假的燈光，省效能）
  const glow = TX.glowTexture();
  const poolMat = new THREE.MeshBasicMaterial({ map: glow, color: '#ffcf7a', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), poolMat, city.props.lamps.length + lanterns.length);
  let pk = 0;
  const flatRot = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
  for (const l of city.props.lamps) pools.setMatrixAt(pk++, new THREE.Matrix4().compose(new THREE.Vector3(l.x, 0.2, l.z + (l.rot ? -1.3 : 1.3)), flatRot, new THREE.Vector3(9, 9, 1)));
  for (const p of lanterns) pools.setMatrixAt(pk++, new THREE.Matrix4().compose(new THREE.Vector3(p[0], 0.21, p[2]), flatRot, new THREE.Vector3(4, 4, 1)));
  pools.renderOrder = 3; root.add(pools);

  return {
    root, ground, facadeMat, shopMat, signMat, stallMat, lanternMat, lampMat, poolMat, shutterUniform, walkMat, solidMat, sea,
    updateLights(lightFn) {
      heads.forEach((hd, k) => {
        const st = lightFn(hd.it)[hd.axis];
        bulbs.setColorAt(k * 3, COLS.r[st === 'r' ? 0 : 1]);
        bulbs.setColorAt(k * 3 + 1, COLS.y[st === 'y' ? 0 : 1]);
        bulbs.setColorAt(k * 3 + 2, COLS.g[st === 'g' ? 0 : 1]);
      });
      bulbs.instanceColor.needsUpdate = true;
    },
    setNight(n, rain) {
      facadeMat.emissiveIntensity = n * 0.9;
      shopMat.emissiveIntensity = 0.12 + n * 0.75;
      signMat.emissiveIntensity = 0.16 + n * 0.7;
      stallMat.emissiveIntensity = 0.08 + n * 0.8;
      lanternMat.emissiveIntensity = 0.1 + n * 1.6;
      lampMat.color.setRGB(0.55 + n * 0.45, 0.55 + n * 0.4, 0.5 + n * 0.2);
      poolMat.opacity = n * 0.55;
      // 下雨：地面變深、帶藍
      const w = rain;
      ground.material.color.setRGB(1 - w * 0.38, 1 - w * 0.36, 1 - w * 0.3);
      walkMat.color.setRGB(1 - w * 0.25, 1 - w * 0.24, 1 - w * 0.2);
    },
  };
}

function buildTemple(b, T) {
  const C2 = (h) => new THREE.Color(h);
  const { x, z } = T;
  const red = C2('#c0392b'), roof = C2('#d9772b'), stone = C2('#cfc6b8'), gold = C2('#e7b84a'), green = C2('#2f8f6a');
  b.box(x - 9, 0.16, z - 6, x + 9, 0.9, z + 6, stone);                               // 台基
  b.box(x - 8.6, 0.9, z + 4.8, x + 8.6, 1.0, z + 6, stone);
  for (const px of [-7, -3.5, 3.5, 7]) b.box(x + px - 0.3, 0.9, z + 4.6, x + px + 0.3, 5, z + 5.2, red);   // 紅柱
  b.box(x - 7.5, 0.9, z - 4.5, x + 7.5, 5, z + 4.2, C2('#e9dcc6'));                    // 牆
  b.box(x - 2.4, 0.9, z + 4.2, x + 2.4, 4.2, z + 4.3, red);                             // 大門
  for (let k = 0; k < 4; k++) for (let j = 0; j < 4; j++) b.box(x - 2 + k * 1.3 - 0.07, 1.6 + j * 0.7, z + 4.3, x - 2 + k * 1.3 + 0.07, 1.74 + j * 0.7, z + 4.36, gold);
  // 兩層屋頂＋燕尾脊
  b.box(x - 9.5, 5, z - 5.6, x + 9.5, 5.5, z + 6.6, roof);
  b.box(x - 8.4, 5.5, z - 4.8, x + 8.4, 6.3, z + 5.6, roof);
  b.box(x - 5.5, 6.3, z - 3.2, x + 5.5, 7.6, z + 4.0, red);
  b.box(x - 7.2, 7.6, z - 4.2, x + 7.2, 8.1, z + 5.0, roof);
  b.box(x - 6.2, 8.1, z - 3.2, x + 6.2, 8.7, z + 4.0, roof);
  b.box(x - 6.4, 8.7, z + 0.2, x + 6.4, 9.0, z + 0.7, green);                          // 屋脊
  for (const s of [-1, 1]) {
    for (let k = 0; k < 5; k++) b.box(x + s * (6.2 + k * 0.32) - 0.18, 8.75 + k * k * 0.07, z + 0.2, x + s * (6.2 + k * 0.32) + 0.18, 9.05 + k * k * 0.08, z + 0.7, green);
  }
  b.box(x - 0.5, 9.0, z + 0.1, x + 0.5, 9.9, z + 0.8, gold);                           // 寶珠
  // 香爐
  b.box(T.x - 0.7, 0.16, z + 8.3, T.x + 0.7, 1.3, z + 9.7, C2('#6d5a3a'));
  b.box(T.x - 0.85, 1.3, z + 8.15, T.x + 0.85, 1.45, z + 9.85, gold);
}

function buildCrane(b, x, z) {
  const o = new THREE.Color('#e67e22'), d = new THREE.Color('#5c6166');
  for (const sx of [-6, 6]) for (const sz of [-4, 4]) b.box(x + sx - 0.4, 0.5, z + sz - 0.4, x + sx + 0.4, 22, z + sz + 0.4, o);
  b.box(x - 7, 20, z - 4.6, x + 7, 22, z + 4.6, o);
  b.box(x - 1, 21, z - 30, x + 1, 23, z + 40, o);
  b.box(x - 1.5, 18.5, z + 2, x + 1.5, 20.5, z + 6, d);
}
