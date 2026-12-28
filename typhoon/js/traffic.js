// 車流與行人：汽車、機車沿車道走、看紅綠燈、跟車、路口隨機轉彎；行人走人行道、下雨撐傘。
import * as THREE from 'three';
import { toon, addInstancedOutline, addOutline, tintWhiteOnly } from './toon.js';
import { GeoBuf } from './citymesh.js';
import { rng, clamp, damp } from './util.js';

const C = (h) => new THREE.Color(h);
const CAR_COLORS = ['#f4f1ea', '#e8574a', '#5b8fb9', '#2f3a45', '#c9ccc9', '#f2c14e', '#7fb77e', '#e9e2d6'];
const TAXI = '#f6c63c';
const VIEW = 110;   // 公尺：車子、路人離玩家多遠以內才畫

// 側面輪廓往左右拉出厚度、邊緣倒角：車子才有圓潤的外形，不是兩個疊起來的方塊。pts 是 [前後, 高]，車頭朝 +z
function extrudeSide(b, pts, width, bevel, col) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y))), { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1 });
  b.geo(g, new THREE.Matrix4().makeRotationY(-Math.PI / 2).setPosition(width / 2 - bevel, 0, 0), col);
}
function carGeometry() {
  const b = new GeoBuf(), w = C('#ffffff'), glass = C('#46586a'), tire = C('#2b2828'), hub = C('#cfc8ba'), light = C('#fff4c8'), red = C('#d8473c'), trim = C('#5a4f4a');
  // 車身、玻璃車艙、車頂、前後保險桿
  extrudeSide(b, [[-2.08, 0.42], [2.06, 0.42], [2.12, 0.74], [1.98, 0.93], [1.05, 1.06], [-1.75, 1.1], [-2.1, 0.98]], 1.8, 0.09, w);
  extrudeSide(b, [[-1.5, 1.04], [1.0, 1.04], [0.42, 1.56], [-1.22, 1.58]], 1.56, 0.05, glass);
  extrudeSide(b, [[-1.3, 1.53], [0.5, 1.51], [0.34, 1.67], [-1.16, 1.69]], 1.5, 0.07, w);
  for (const x of [-0.8, 0.76]) b.box(x, 1.04, -0.47, x + 0.04, 1.58, -0.37, w);
  b.box(-0.84, 0.36, 2.0, 0.84, 0.54, 2.18, trim); b.box(-0.84, 0.36, -2.2, 0.84, 0.54, -2.0, trim);
  const wheel = new THREE.CylinderGeometry(0.36, 0.36, 0.24, 10), cap = new THREE.CylinderGeometry(0.19, 0.19, 0.27, 8), rot = new THREE.Matrix4().makeRotationZ(Math.PI / 2);
  for (const x of [-0.82, 0.82]) for (const z of [-1.32, 1.28]) { const m = rot.clone().setPosition(x, 0.36, z); b.geo(wheel, m, tire); b.geo(cap, m, hub); }
  b.box(-0.8, 0.68, 2.0, -0.42, 0.86, 2.14, light); b.box(0.42, 0.68, 2.0, 0.8, 0.86, 2.14, light); b.box(-0.3, 0.68, 2.0, 0.3, 0.8, 2.13, trim);
  b.box(-0.82, 0.74, -2.13, -0.5, 0.94, -2.0, red); b.box(0.5, 0.74, -2.13, 0.82, 0.94, -2.0, red); b.box(-0.26, 0.64, -2.13, 0.26, 0.8, -2.0, C('#f4f1e9'));
  return b.build();
}
function scootGeometry() {
  const b = new GeoBuf(), w = C('#ffffff'), tire = C('#2b2828'), seat = C('#3b3434');
  b.box(-0.08, 0.0, 0.42, 0.08, 0.56, 0.9, tire); b.box(-0.08, 0.0, -0.9, 0.08, 0.56, -0.42, tire);
  b.box(-0.27, 0.4, -0.85, 0.27, 0.95, -0.05, w); b.box(-0.27, 0.35, 0.35, 0.27, 1.15, 0.6, w);
  b.box(-0.22, 0.95, -0.7, 0.22, 1.08, 0.0, seat); b.box(-0.34, 1.32, 0.42, 0.34, 1.38, 0.5, tire);
  return b.build();
}
function riderGeometry() {
  const b = new GeoBuf(), w = C('#ffffff'), skin = C('#f2c9a5'), pants = C('#4a5a78');
  b.box(-0.22, 1.05, -0.45, 0.22, 1.62, -0.05, w);
  b.box(-0.3, 1.36, -0.2, -0.17, 1.48, 0.42, w); b.box(0.17, 1.36, -0.2, 0.3, 1.48, 0.42, w);
  b.box(-0.2, 0.8, -0.2, 0.2, 1.05, 0.3, pants);
  // 頭比身體大一點（跟玩家的騎士同一種公仔比例），安全帽跟著每台車的顏色
  const head = new THREE.SphereGeometry(0.25, 12, 8);
  b.geo(head, new THREE.Matrix4().makeTranslation(0, 1.9, -0.22), skin);
  b.geo(new THREE.SphereGeometry(0.285, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), new THREE.Matrix4().makeRotationX(-0.3).setPosition(0, 1.93, -0.22), w);
  return b.build();
}

export class Traffic {
  constructor(scene, city, T) {
    this.city = city; this.T = T; this.r = rng(city.cfg.seed + 99);
    const mat = tintWhiteOnly(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toon('#fff').gradientMap }));
    this.cars = []; this.scoots = [];
    const nC = T.cars, nS = T.scooters;
    this.carMesh = new THREE.InstancedMesh(carGeometry(), mat, nC); this.carMesh.castShadow = true;
    this.scootMesh = new THREE.InstancedMesh(scootGeometry(), mat, nS); this.scootMesh.castShadow = true;
    this.riderMesh = new THREE.InstancedMesh(riderGeometry(), mat, nS); this.riderMesh.castShadow = true;
    for (const m of [this.carMesh, this.scootMesh, this.riderMesh]) { m.frustumCulled = false; addInstancedOutline(m, 1); scene.add(m); }
    for (let k = 0; k < nC; k++) { this.cars.push(this.spawn('car')); this.carMesh.setColorAt(k, this.cars[k].col = C(k % 6 === 0 ? TAXI : this.r.pick(CAR_COLORS))); }
    for (let k = 0; k < nS; k++) {
      this.scoots.push(this.spawn('scoot'));
      this.scootMesh.setColorAt(k, this.scoots[k].col = C(this.r.pick(['#9ad8c4', '#f4f1ea', '#e8574a', '#5b8fb9', '#2f3a45', '#f7a8b8', '#c9ccc9'])));
      this.riderMesh.setColorAt(k, this.scoots[k].rcol = C(this.r.pick(['#5b8fb9', '#e8574a', '#7fb77e', '#f2c14e', '#9b59b6', '#3d3a3a', '#f4f1ea'])));
    }
    this.all = [...this.cars, ...this.scoots];
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.v = new THREE.Vector3(); this.one = new THREE.Vector3(1, 1, 1);
  }

  // 隨機放在某條路上（避開路口）
  spawn(kind) {
    const { G, S } = this.city, r = this.r;
    const v = { kind, axis: r() < 0.5 ? 'x' : 'z', line: r.int(0, G), dir: r() < 0.5 ? 1 : -1, s: 0, v: 0, turn: null, honk: 0, lane: kind === 'car' ? 2.0 : 5.0 + r.range(-0.4, 0.4) };
    const seg = r.int(0, G - 1); v.s = seg * S + r.range(12, S - 12);
    v.cruise = (kind === 'car' ? this.T.carSpeed : this.T.scooterSpeed) * r.range(0.85, 1.15);
    this.place(v);
    return v;
  }
  place(v) {
    const L = this.city.P(v.line);
    if (v.axis === 'x') { v.x = v.s; v.z = L + v.dir * v.lane; v.h = v.dir > 0 ? Math.PI / 2 : -Math.PI / 2; }
    else { v.z = v.s; v.x = L - v.dir * v.lane; v.h = v.dir > 0 ? 0 : Math.PI; }
  }

  update(dt, t, lightFn, player, weather) {
    const { S, R, G, P } = this.city;
    const h = R / 2;
    const speedK = 1 - weather.rain * 0.25 - weather.wind * 0.15;
    for (const v of this.all) {
      v.honk = Math.max(0, v.honk - dt);
      if (v.turn) { this.stepTurn(v, dt); continue; }
      // 下一個路口
      const k = v.dir > 0 ? Math.floor(v.s / S + 1e-6) + 1 : Math.ceil(v.s / S - 1e-6) - 1;
      const cx = k * S, dist = (cx - v.s) * v.dir;  // 到路口中心
      let target = v.cruise * speedK;
      // 紅綠燈
      const it = this.city.inters[(v.axis === 'x' ? v.line * (G + 1) + k : k * (G + 1) + v.line)];
      if (it && k >= 0 && k <= G) {
        const st = lightFn(it)[v.axis];
        const stopD = dist - h - 3.2;
        if (st !== 'g' && stopD > -0.5 && stopD < 30) {
          if (!(st === 'y' && stopD < v.v * 0.6)) target = Math.min(target, Math.sqrt(Math.max(0, 2 * 6 * Math.max(0, stopD - 0.3))));
        }
      }
      // 跟車：前面有車或玩家就慢下來
      let gap = 99;
      for (const o of this.all) {
        if (o === v || o.turn || o.axis !== v.axis || o.line !== v.line || o.dir !== v.dir || Math.abs(o.lane - v.lane) > 1.6) continue;
        const d = (o.s - v.s) * v.dir; if (d > 0 && d < gap) gap = d;
      }
      const lx = v.axis === 'x' ? v.s : v.x, lz = v.axis === 'x' ? v.z : v.s;
      const fx = Math.sin(v.h), fz = Math.cos(v.h);
      const px = player.x - lx, pz = player.z - lz, ahead = px * fx + pz * fz, side = Math.abs(px * fz - pz * fx);
      if (ahead > 0 && ahead < 14 && side < (v.kind === 'car' ? 1.6 : 1.1)) { gap = Math.min(gap, ahead); if (ahead < 8 && v.honk <= 0 && this.onHonk) { v.honk = 4; this.onHonk(v); } }
      const want = v.kind === 'car' ? 5.5 : 2.6;
      if (gap < 30) target = Math.min(target, Math.max(0, (gap - want) * 1.2));
      v.v = v.v < target ? Math.min(target, v.v + 5 * dt) : Math.max(target, v.v - 12 * dt);
      v.s += v.v * v.dir * dt;
      this.place(v);
      // 進到路口就決定怎麼走
      const nd = (cx - v.s) * v.dir;
      const key = v.axis + v.line + ':' + k;
      if (nd < h - 0.5 && k >= 0 && k <= G && v.lastK !== key) { v.lastK = key; this.beginTurn(v, k); }
      // 出界保險
      if (v.s < -h - 2 || v.s > G * S + h + 2) { v.dir *= -1; v.s = clamp(v.s, 0, G * S); }
    }
  }

  beginTurn(v, k) {
    const { G, P, R } = this.city, r = this.r;
    const opts = [];
    const canStraight = k + v.dir >= 0 && k + v.dir <= G;
    if (canStraight) opts.push('s', 's');
    // 左轉：x 軸往 +x 走時，左手是 -z…（台灣靠右行駛）
    for (const turn of ['l', 'r']) {
      const nd = this.turnDir(v, turn);
      const nl = v.line + nd;
      if (nl >= 0 && nl <= G) opts.push(turn);
    }
    if (!opts.length) { v.dir *= -1; return; }
    const choice = r.pick(opts);
    if (choice === 's') { v.s += v.dir * 0.01; return this.place(v); }
    const nd = this.turnDir(v, choice);
    const nAxis = v.axis === 'x' ? 'z' : 'x';
    const cx = v.axis === 'x' ? P(k) : P(v.line), cz = v.axis === 'x' ? P(v.line) : P(k);
    const nv = { axis: nAxis, line: k, dir: nd, lane: v.lane };
    // 新車道上離開路口的點
    const exitS = (nAxis === 'x' ? cx : cz) + nd * (R / 2 + 0.5);
    const ex = nAxis === 'x' ? exitS : cx - nd * v.lane, ez = nAxis === 'x' ? cz + nd * v.lane : exitS;
    const p0 = [v.x, v.z], p2 = [ex, ez];
    const p1 = v.axis === 'x' ? [ex, v.z] : [v.x, ez];
    const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) + Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    v.turn = { p0, p1, p2, t: 0, len, next: { ...nv, s: exitS } };
  }
  // 轉彎後沿新軸的方向
  turnDir(v, turn) {
    // 面向 (fx,fz)，左手＝(fz,-fx)… 在 three.js 俯視：面向 +z 時左手是 +x
    const fx = v.axis === 'x' ? v.dir : 0, fz = v.axis === 'z' ? v.dir : 0;
    const lx = fz, lz = -fx;    // 左（面向 +z 時 = +x）
    const dx = turn === 'l' ? lx : -lx, dz = turn === 'l' ? lz : -lz;
    return v.axis === 'x' ? Math.sign(dz) : Math.sign(dx);
  }
  stepTurn(v, dt) {
    const tr = v.turn;
    const sp = Math.max(3, v.v * 0.7);
    tr.t = Math.min(1, tr.t + sp * dt / tr.len);
    const t = tr.t, u = 1 - t;
    const x = u * u * tr.p0[0] + 2 * u * t * tr.p1[0] + t * t * tr.p2[0];
    const z = u * u * tr.p0[1] + 2 * u * t * tr.p1[1] + t * t * tr.p2[1];
    const dx = 2 * u * (tr.p1[0] - tr.p0[0]) + 2 * t * (tr.p2[0] - tr.p1[0]), dz = 2 * u * (tr.p1[1] - tr.p0[1]) + 2 * t * (tr.p2[1] - tr.p1[1]);
    v.x = x; v.z = z; v.h = Math.atan2(dx, dz);
    if (t >= 1) { Object.assign(v, tr.next); v.turn = null; this.place(v); }
  }

  // 玩家撞到車：回傳衝擊（給震動與扣完整度）
  collidePlayer(p) {
    let hit = null;
    for (const v of this.all) {
      const dx = p.x - v.x, dz = p.z - v.z;
      const fx = Math.sin(v.h), fz = Math.cos(v.h);
      const a = dx * fx + dz * fz, b = dx * fz - dz * fx;
      const hl = v.kind === 'car' ? 2.2 : 0.95, hw = v.kind === 'car' ? 0.95 : 0.35;
      const r = 0.6;
      if (Math.abs(a) < hl + r && Math.abs(b) < hw + r) {
        // 推出去（往重疊比較少的方向）
        const oa = hl + r - Math.abs(a), ob = hw + r - Math.abs(b);
        let nx, nz;
        if (oa < ob) { const s = Math.sign(a) || 1; nx = fx * s; nz = fz * s; p.x += nx * oa; p.z += nz * oa; }
        else { const s = Math.sign(b) || 1; nx = fz * s; nz = -fx * s; p.x += nx * ob; p.z += nz * ob; }
        hit = { nx, nz, v };
      }
    }
    return hit;
  }

  // focus：畫面中心（玩家）。遠處的車照樣開，只是不送去畫（顏色要跟著搬，不然換位子就變色）
  render(focus) {
    const m = this.m, near = (v) => !focus || Math.hypot(focus.x - v.x, focus.z - v.z) < VIEW;
    // 車子只走馬路，輪子貼著柏油（高度 0）；人行道才是 0.16
    let nc = 0, ns = 0;
    for (const v of this.cars) {
      if (!near(v)) continue;
      this.e.set(0, v.h, 0); this.q.setFromEuler(this.e); m.compose(this.v.set(v.x, 0, v.z), this.q, this.one);
      this.carMesh.setMatrixAt(nc, m); this.carMesh.setColorAt(nc++, v.col);
    }
    for (const v of this.scoots) {
      if (!near(v)) continue;
      const lean = v.turn ? 0.18 * Math.sign(this.turnSign(v)) : 0;
      this.e.set(0, v.h, lean, 'YXZ'); this.q.setFromEuler(this.e); m.compose(this.v.set(v.x, 0, v.z), this.q, this.one);
      this.scootMesh.setMatrixAt(ns, m); this.scootMesh.setColorAt(ns, v.col); this.riderMesh.setMatrixAt(ns, m); this.riderMesh.setColorAt(ns++, v.rcol);
    }
    for (const [im, n] of [[this.carMesh, nc], [this.scootMesh, ns], [this.riderMesh, ns]]) { im.count = im.userData.outline.count = n; im.instanceMatrix.needsUpdate = im.instanceColor.needsUpdate = true; }
  }
  turnSign(v) { const tr = v.turn; const ax = tr.p1[0] - tr.p0[0], az = tr.p1[1] - tr.p0[1], bx = tr.p2[0] - tr.p1[0], bz = tr.p2[1] - tr.p1[1]; return -(ax * bz - az * bx); }
}

// 行人：沿著人行道繞街區走；下雨撐傘；颱風天大部分回家
export class Pedestrians {
  constructor(scene, city, n) {
    this.city = city; const r = rng(city.cfg.seed + 5);
    const mat = tintWhiteOnly(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toon('#fff').gradientMap }));
    // 路人：圓圓的身體、大一點的頭、兩隻手、看得到眼睛（面向 +z）。只有衣服跟著每個人的顏色變。
    // 一個人控制在四百多個三角形：全城 70 個人，還要再畫一次描邊、一次影子，面數太多手機會喘
    const b = new GeoBuf(), M = (x, y, z, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().makeScale(sx, sy, sz).setPosition(x, y, z);
    const white = C('#ffffff'), skin = C('#f2c9a5'), pants = C('#4a5a78'), hair = C('#3b2f2f');
    b.geo(new THREE.CapsuleGeometry(0.21, 0.32, 1, 8), M(0, 1.02, 0, 1, 1, 0.82), white);
    b.box(-0.17, 0.0, -0.1, -0.03, 0.72, 0.1, pants); b.box(0.03, 0.0, -0.1, 0.17, 0.72, 0.1, pants);
    for (const sx of [-1, 1]) {
      b.geo(new THREE.CapsuleGeometry(0.062, 0.26, 1, 4), M(sx * 0.27, 1.04, 0), white);
      b.geo(new THREE.SphereGeometry(0.062, 5, 3), M(sx * 0.27, 0.82, 0), skin);
      b.box(sx * 0.098 - 0.026, 1.555, 0.232, sx * 0.098 + 0.026, 1.645, 0.25, C('#2a2222'));
    }
    b.geo(new THREE.SphereGeometry(0.25, 10, 7), M(0, 1.6, 0), skin);
    b.geo(new THREE.SphereGeometry(0.265, 10, 4, 0, Math.PI * 2, 0, Math.PI * 0.47), new THREE.Matrix4().makeRotationX(-0.25).setPosition(0, 1.62, -0.01), hair);
    this.body = new THREE.InstancedMesh(b.build(), mat, n); this.body.castShadow = true; this.body.frustumCulled = false; addInstancedOutline(this.body, 0.8);
    const ug = new THREE.ConeGeometry(0.74, 0.32, 10, 1, true); ug.translate(0, 2.14, 0);
    const ub = new GeoBuf(); ub.geo(ug, new THREE.Matrix4(), C('#ffffff')); ub.geo(new THREE.CylinderGeometry(0.015, 0.015, 0.95, 4), new THREE.Matrix4().makeTranslation(0.27, 1.6, 0), C('#3b2f2f'));
    this.umb = new THREE.InstancedMesh(ub.build(), tintWhiteOnly(new THREE.MeshToonMaterial({ vertexColors: true, side: THREE.DoubleSide, gradientMap: toon('#fff').gradientMap })), n);
    this.umb.frustumCulled = false; this.umb.castShadow = true;
    scene.add(this.body, this.umb);
    const blocks = city.blocks.filter((q) => q.type !== 'port');
    this.p = [];
    for (let k = 0; k < n; k++) {
      const bl = r.pick(blocks);
      const per = 2 * ((bl.x1 - bl.x0) + (bl.z1 - bl.z0));
      this.p.push({ bl, per, s: r() * per, sp: r.range(0.9, 1.5) * (r() < 0.5 ? 1 : -1), ph: r() * 6, home: r() });
      const col = C(r.pick(['#e8574a', '#5b8fb9', '#7fb77e', '#f2c14e', '#f4f1ea', '#c27ba0', '#f08a3c', '#3d3a3a'])), ucol = C(r.pick(['#5b8fb9', '#e8574a', '#f2c14e', '#2f3a45', '#7fb77e', '#f7a8b8']));
      this.p[k].col = col; this.p[k].ucol = ucol; this.body.setColorAt(k, col); this.umb.setColorAt(k, ucol);
    }
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.v = new THREE.Vector3(); this.sc = new THREE.Vector3();
    this.umbS = 0;
  }
  // focus：畫面中心（玩家）。遠處的路人照樣走，只是不送去畫：一個人連描邊、影子要一千多個三角形
  update(dt, t, w, player, focus) {
    let scared = false, shown = 0;
    this.umbS = damp(this.umbS, w.rain > 0.15 ? 1 : 0, 3, dt);
    const inset = 1.7;
    this.p.forEach((o, k) => {
      const bl = o.bl, W = bl.x1 - bl.x0 - inset * 2, H = bl.z1 - bl.z0 - inset * 2;
      const away = w.wind > 0.55 && o.home < (w.wind - 0.5) * 1.9;   // 颱風天回家（縮掉）
      o.vis = damp(o.vis ?? 1, away ? 0 : 1, 2.5, dt);
      o.s = (o.s + o.sp * dt * (1 + w.rain * 0.6) + 4 * (W + H)) % (2 * (W + H));
      let s = o.s, x, z, h;
      if (s < W) { x = bl.x0 + inset + s; z = bl.z0 + inset; h = Math.PI / 2; }
      else if ((s -= W) < H) { x = bl.x1 - inset; z = bl.z0 + inset + s; h = 0; }
      else if ((s -= H) < W) { x = bl.x1 - inset - s; z = bl.z1 - inset; h = -Math.PI / 2; }
      else { s -= W; x = bl.x0 + inset; z = bl.z1 - inset - s; h = Math.PI; }
      if (o.sp < 0) h += Math.PI;
      // 被騎太快的機車擦過：嚇一跳往上跳
      o.hop = Math.max(0, (o.hop || 0) - dt * 2.2); o.cd = Math.max(0, (o.cd || 0) - dt);
      if (player && o.cd <= 0 && o.vis > 0.5 && Math.abs(player.speed) > 4 && Math.hypot(player.x - x, player.z - z) < 1.9) { o.hop = 1; o.cd = 3; scared = true; }
      if (focus && Math.hypot(focus.x - x, focus.z - z) > VIEW - 15) return;
      const j = shown++;
      const bob = Math.abs(Math.sin(t * 7 + o.ph)) * 0.06 + Math.sin(o.hop * Math.PI) * 0.45;
      this.e.set(0, h, Math.sin(t * 7 + o.ph) * 0.04); this.q.setFromEuler(this.e);
      const vs = Math.max(0.0001, o.vis);
      this.m.compose(this.v.set(x, 0.16 + bob, z), this.q, this.sc.set(vs, vs, vs)); this.body.setMatrixAt(j, this.m); this.body.setColorAt(j, o.col);
      const us = Math.max(0.0001, this.umbS * o.vis);
      this.e.set(-0.1 - w.wind * 0.3, h, 0); this.q.setFromEuler(this.e);
      this.m.compose(this.v.set(x, 0.16 + bob, z), this.q, this.sc.set(us, us, us)); this.umb.setMatrixAt(j, this.m); this.umb.setColorAt(j, o.ucol);
    });
    this.body.count = this.body.userData.outline.count = this.umb.count = shown; this.umb.visible = this.umbS > 0.01;
    this.body.instanceColor.needsUpdate = this.umb.instanceColor.needsUpdate = true;
    this.body.instanceMatrix.needsUpdate = true; this.umb.instanceMatrix.needsUpdate = true;
    return scared;
  }
}

// 警察（巡邏機車＋紅藍燈）：開單時追你
export function buildPolice() {
  const g = new THREE.Group();
  const b = new GeoBuf();
  b.box(-0.9, 0.35, -2.1, 0.9, 1.05, 2.1, C('#f4f1ea'));
  b.box(-0.91, 0.55, -1.6, 0.91, 0.8, 1.6, C('#2e5fa8'));
  b.box(-0.82, 1.05, -1.2, 0.82, 1.7, 0.9, C('#f4f1ea'));
  b.box(-0.86, 1.15, -1.05, 0.86, 1.6, 0.75, C('#3b4a58'));
  for (const x of [-0.92, 0.72]) for (const z of [-1.4, 1.25]) b.box(x, 0.0, z - 0.36, x + 0.2, 0.72, z + 0.36, C('#2b2828'));
  const body = new THREE.Mesh(b.build(), new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toon('#fff').gradientMap }));
  body.castShadow = true;
  addOutline(body, 1);
  g.add(body);
  const red = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.2, 0.3), new THREE.MeshBasicMaterial({ color: '#ff3b30' })); red.position.set(-0.35, 1.82, -0.1);
  const blue = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.2, 0.3), new THREE.MeshBasicMaterial({ color: '#2f7bff' })); blue.position.set(0.35, 1.82, -0.1);
  g.add(red, blue);
  g.userData = { red, blue, body };
  return g;
}
