// 玩家的機車與騎士：模型＋街機式手感（所有擺動都用彈簧，不線性）
import * as THREE from 'three';
import { RoundedBoxGeometry } from '../../bakery/vendor/RoundedBoxGeometry.js';
import { toon, addOutline } from './toon.js';
import { Spring } from './ease.js';
import { clamp, damp } from './util.js';

const part = (geo, color, { outline = 1, rim = 0.6 } = {}) => {
  const m = new THREE.Mesh(geo, toon(color, {}, rim)); m.castShadow = true; m.receiveShadow = false;
  if (outline) addOutline(m, outline); return m;
};
const rbox = (w, h, d, r = 0.08) => new RoundedBoxGeometry(w, h, d, 3, r);
const rbox2 = (w, h, d, r = 0.08) => new RoundedBoxGeometry(w, h, d, 2, r);   // 小零件（手腳、衣角）：圓角少切一段，面數少一半

// 機車模型（車頭朝 +z）。opts.body 車色、opts.box 是否有外送箱
export function buildScooterModel(opts = {}) {
  const g = new THREE.Group();
  const body = opts.body || '#9ad8c4', dark = '#3d3a3a';
  const wheel = new THREE.CylinderGeometry(0.3, 0.3, 0.16, 18); wheel.rotateZ(Math.PI / 2);
  const fw = part(wheel, dark); fw.position.set(0, 0.3, 0.68);
  const bw = part(wheel, dark); bw.position.set(0, 0.3, -0.62);
  const rimG = new THREE.CylinderGeometry(0.15, 0.15, 0.18, 12); rimG.rotateZ(Math.PI / 2);
  fw.add(new THREE.Mesh(rimG, toon('#c9ccc9'))); bw.add(new THREE.Mesh(rimG, toon('#c9ccc9')));
  const floor = part(rbox(0.5, 0.14, 0.9, 0.05), '#4a4646'); floor.position.set(0, 0.42, 0.05);
  const rear = part(rbox(0.56, 0.44, 0.9, 0.18), body); rear.position.set(0, 0.68, -0.42);
  const seat = part(rbox(0.46, 0.14, 0.76, 0.07), '#3b3434'); seat.position.set(0, 0.95, -0.36);
  const shield = part(rbox(0.54, 0.78, 0.22, 0.1), body); shield.position.set(0, 0.8, 0.56); shield.rotation.x = -0.18;
  const fender = part(rbox(0.36, 0.14, 0.5, 0.06), body); fender.position.set(0, 0.62, 0.72);
  const stem = part(new THREE.CylinderGeometry(0.05, 0.05, 0.5, 8), '#7a7a7a', { outline: 0.7 }); stem.position.set(0, 1.18, 0.6); stem.rotation.x = -0.2;
  const bar = part(rbox(0.7, 0.08, 0.08, 0.03), '#4a4646', { outline: 0.7 }); bar.position.set(0, 1.42, 0.55);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), new THREE.MeshBasicMaterial({ color: '#fff7d6' })); lamp.position.set(0, 1.28, 0.72); lamp.scale.set(1.3, 1, 0.6);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.07, 0.04), new THREE.MeshBasicMaterial({ color: '#ff5a4a' })); tail.position.set(0, 0.84, -0.88);
  g.add(fw, bw, floor, rear, seat, shield, fender, stem, bar, lamp, tail);
  // 後照鏡（台灣機車的樣子）：細桿不描邊（遠處會變黑團），鏡面朝後
  const mirG = new THREE.CylinderGeometry(0.072, 0.072, 0.03, 16); mirG.rotateX(Math.PI / 2);
  const glassG = new THREE.CircleGeometry(0.054, 16), glassM = new THREE.MeshBasicMaterial({ color: '#cfe6f2' });
  const stalkG = new THREE.CylinderGeometry(0.017, 0.017, 0.27, 6), stalkM = toon('#4a4646', {}, 0);
  for (const sx of [-1, 1]) {
    const stalk = new THREE.Mesh(stalkG, stalkM); stalk.position.set(sx * 0.4, 1.53, 0.53); stalk.rotation.z = -sx * 0.6; stalk.castShadow = true;
    const mir = part(mirG, body, { outline: 0.6 }); mir.position.set(sx * 0.49, 1.66, 0.52);
    const glass = new THREE.Mesh(glassG, glassM); glass.position.z = -0.017; glass.rotation.y = Math.PI; mir.add(glass);
    g.add(stalk, mir);
  }
  // 車尾：車牌、兩顆方向燈；車頭兩顆方向燈
  const plate = part(rbox2(0.24, 0.13, 0.025, 0.01), '#fdfbf4', { outline: 0.5, rim: 0 }); plate.position.set(0, 0.65, -0.89); plate.rotation.x = 0.1;
  const sigG = new THREE.SphereGeometry(0.045, 10, 8), sigM = new THREE.MeshBasicMaterial({ color: '#ffa630' });
  for (const [x, y, z] of [[-0.2, 0.84, -0.87], [0.2, 0.84, -0.87], [-0.21, 1.06, 0.66], [0.21, 1.06, 0.66]]) { const sg = new THREE.Mesh(sigG, sigM); sg.position.set(x, y, z); sg.scale.set(1, 0.8, 0.6); g.add(sg); }
  g.add(plate);
  // 外送保溫箱：浪港跑腿（原創品牌，奶油色＋橘色條＋圓標）。整個箱子一組，煞車、撞到時會晃一下
  if (opts.box) {
    const boxG = new THREE.Group(); boxG.position.set(0, 1.02, -0.78);
    const bx = part(rbox(0.62, 0.56, 0.56, 0.08), '#fff3dc'); bx.position.y = 0.28;
    const stripe = part(rbox2(0.64, 0.12, 0.58, 0.04), '#f08a3c', { outline: 0 }); stripe.position.y = 0.34;
    const lid = part(rbox2(0.635, 0.022, 0.575, 0.01), '#e6d3ae', { outline: 0, rim: 0 }); lid.position.y = 0.49;
    const logo = new THREE.Mesh(new THREE.CircleGeometry(0.15, 24), new THREE.MeshToonMaterial({ map: badgeTexture(), transparent: true })); logo.position.set(0, 0.29, -0.292); logo.rotation.y = Math.PI;
    boxG.add(bx, stripe, lid, logo); g.add(boxG); g.userData.box = boxG;
  }
  g.userData.wheels = [fw, bw];
  return g;
}
// 保溫箱背面的圓標：橘底、奶油色的浪（玩家整場都看著它）
let badge = null;
function badgeTexture() {
  if (badge) return badge;
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#3b2f2f'; x.beginPath(); x.arc(64, 64, 63, 0, 7); x.fill();
  x.fillStyle = '#fff3dc'; x.beginPath(); x.arc(64, 64, 57, 0, 7); x.fill();
  x.fillStyle = '#f08a3c'; x.beginPath(); x.arc(64, 64, 48, 0, 7); x.fill();
  x.strokeStyle = '#fff3dc'; x.lineWidth = 10; x.lineCap = 'round'; x.lineJoin = 'round';
  x.beginPath(); x.moveTo(34, 74); x.bezierCurveTo(44, 54, 56, 54, 64, 70); x.bezierCurveTo(72, 86, 84, 86, 94, 66); x.stroke();
  x.fillStyle = '#fff3dc'; x.beginPath(); x.arc(84, 44, 8, 0, 7); x.fill();
  badge = new THREE.CanvasTexture(c); badge.colorSpace = THREE.SRGBColorSpace; badge.anisotropy = 4;
  return badge;
}

// 騎士（預設角色）：橘外套、奶油色安全帽加橘帶、看得到臉、手握龍頭、腳踩踏板、後面一小撮馬尾；下雨穿黃雨衣
// 比例是大頭的公仔比例，從後面的遊戲鏡頭也認得出是一個人
export function buildRider(opts = {}) {
  const g = new THREE.Group();
  const jacket = opts.jacket || '#f08a3c', pants = '#4a5a78', skin = '#f6cfaa', helmet = opts.helmet || '#fff6e4', hair = '#4a3328', cream = '#fff3dc', yel = '#ffd23f';
  // ---- 身體 ----
  const body = new THREE.Group();
  for (const sx of [-1, 1]) {
    const thigh = part(rbox2(0.17, 0.17, 0.46, 0.07), pants); thigh.position.set(sx * 0.15, 1.05, 0.0); thigh.rotation.x = 0.1;
    const shin = part(rbox2(0.15, 0.44, 0.15, 0.06), pants); shin.position.set(sx * 0.16, 0.8, 0.25); shin.rotation.x = -0.18;
    const foot = part(rbox2(0.15, 0.1, 0.27, 0.045), '#fffaf0', { outline: 0.8 }); foot.position.set(sx * 0.16, 0.55, 0.33);
    const arm = part(rbox2(0.15, 0.15, 0.62, 0.065), jacket); arm.position.set(sx * 0.3, 1.49, 0.18); arm.rotation.x = 0.09;
    const hand = part(new THREE.SphereGeometry(0.09, 12, 10), cream, { outline: 0.8 }); hand.position.set(sx * 0.3, 1.46, 0.52); hand.scale.set(1, 0.9, 1.1);
    body.add(thigh, shin, foot, arm, hand);
  }
  const torso = part(rbox(0.5, 0.56, 0.34, 0.14), jacket); torso.position.set(0, 1.34, -0.2); torso.rotation.x = 0.16;
  const hem = part(rbox2(0.515, 0.09, 0.355, 0.04), cream, { outline: 0 }); hem.position.y = -0.2; torso.add(hem);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.14, 10), toon(skin)); neck.position.set(0, 1.68, -0.16);
  body.add(torso, neck);
  // ---- 頭 ----
  const head = new THREE.Group(); head.position.set(0, 1.97, -0.14);
  const face = part(new THREE.SphereGeometry(0.27, 22, 16), skin); face.scale.set(1, 0.95, 0.97);
  // 頭髮：安全帽下緣露出來的一圈（後腦勺到耳朵旁）＋額頭一點瀏海
  const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.283, 20, 8, Math.PI * 0.9, Math.PI * 1.2, Math.PI * 0.25, Math.PI * 0.53), toon(hair, {}, 0.3));
  const fringe = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 6, Math.PI * 0.18, Math.PI * 0.64, Math.PI * 0.2, Math.PI * 0.27), toon(hair, {}, 0.3));
  // 安全帽：往後戴一點，臉露出來
  const TH = Math.PI * 0.55, HR = 0.305;
  const helmetG = new THREE.Group(); helmetG.position.y = 0.02; helmetG.rotation.x = -0.35;
  const dome = part(new THREE.SphereGeometry(HR, 24, 14, 0, Math.PI * 2, 0, TH), helmet);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(HR * Math.sin(TH) + 0.004, 0.02, 6, 28), toon('#3d3a3a', {}, 0)); rim.rotation.x = Math.PI / 2; rim.position.y = HR * Math.cos(TH);
  const bandG = new THREE.SphereGeometry(HR + 0.005, 4, 14, Math.PI / 2 - 0.17, 0.34, 0, TH), bandM = toon('#f08a3c', {}, 0.3);
  const bandF = new THREE.Mesh(bandG, bandM), bandB = new THREE.Mesh(bandG, bandM); bandB.rotation.y = Math.PI;
  helmetG.add(dome, rim, bandF, bandB);
  const peak = part(rbox2(0.36, 0.035, 0.17, 0.015), '#f08a3c', { outline: 0.7 }); peak.position.set(0, 0.085, 0.325); peak.rotation.x = 0.22;
  // 臉：兩顆眼睛（會眨）、腮紅、微笑
  const eyes = new THREE.Group();
  const eyeG = new THREE.SphereGeometry(0.042, 12, 10), eyeM = new THREE.MeshBasicMaterial({ color: '#2a2222' }), hlG = new THREE.SphereGeometry(0.014, 6, 5), hlM = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const blushG = new THREE.SphereGeometry(0.05, 10, 6), blushM = toon('#f29a90', {}, 0);
  for (const sx of [-1, 1]) {
    const e = new THREE.Mesh(eyeG, eyeM); e.position.set(sx * 0.098, -0.045, 0.238); e.scale.set(0.8, 1.15, 0.4); e.rotation.y = sx * 0.38;
    const hl = new THREE.Mesh(hlG, hlM); hl.position.set(0.014, 0.017, 0.04); e.add(hl);
    eyes.add(e);
    const bl = new THREE.Mesh(blushG, blushM); bl.position.set(sx * 0.172, -0.108, 0.185); bl.scale.set(1, 0.6, 0.25); bl.rotation.y = sx * 0.75; head.add(bl);
  }
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.009, 5, 10, Math.PI), new THREE.MeshBasicMaterial({ color: '#8a4636' })); mouth.position.set(0, -0.118, 0.246); mouth.rotation.set(0.2, 0, Math.PI);
  // 馬尾：綁一圈橘色髮圈，騎快會往後飄
  const tail = new THREE.Group(); tail.position.set(0, -0.15, -0.25);
  const tm = part(new THREE.SphereGeometry(0.08, 12, 10), hair, { outline: 0.7 }); tm.scale.set(0.9, 1.7, 0.9); tm.position.y = -0.12;
  const tie = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.02, 6, 12), toon('#f08a3c', {}, 0)); tie.rotation.x = Math.PI / 2;
  tail.add(tm, tie);
  head.add(face, hairBack, fringe, helmetG, peak, eyes, mouth, tail);
  // ---- 黃雨衣（預設騎士穿的，合身）：身體、袖子、領口、蓋住腿的下襬、兩片會被風吹起來的衣角 ----
  const rain = new THREE.Group(); rain.position.set(0, 1.34, -0.2);   // 以胸口為中心彈出來
  const rb = part(rbox(0.57, 0.6, 0.41, 0.16), yel); rb.rotation.x = 0.16;
  const collar = part(new THREE.TorusGeometry(0.17, 0.065, 8, 16), yel, { outline: 0.8 }); collar.position.set(0, 0.33, 0.03); collar.rotation.x = Math.PI / 2 + 0.2;
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.47, 0.44, 16, 1, true), toon(yel, { side: THREE.DoubleSide }, 0.4)); skirt.position.set(0, -0.4, 0.1); skirt.castShadow = true; addOutline(skirt, 0.8);
  rain.add(rb, collar, skirt);
  const flapG = rbox2(0.26, 0.022, 0.5, 0.01); flapG.translate(0, 0, -0.25);   // 軸在前緣，往後甩
  const flaps = [];
  for (const sx of [-1, 1]) {
    const sl = part(rbox2(0.19, 0.19, 0.5, 0.08), yel); sl.position.set(sx * 0.3, 0.155, 0.32); sl.rotation.x = 0.09;
    const fl = part(flapG, yel, { outline: 0.8 }); fl.position.set(sx * 0.33, -0.2, -0.1); fl.rotation.set(-1.25, sx * 0.3, 0); fl.userData.sx = sx;
    rain.add(sl, fl); flaps.push(fl);
  }
  rain.scale.setScalar(0.001);
  // ---- 斗篷式雨衣（玩家自己的角色用：身形不一樣，用寬鬆的蓋上去）----
  const coat = new THREE.Group(); coat.position.set(0, 1.62, -0.15);
  const capeGeo = new THREE.ConeGeometry(0.62, 1.15, 18, 4, true); capeGeo.translate(0, -0.45, 0);
  const cape = new THREE.Mesh(capeGeo, toon(yel, { side: THREE.DoubleSide, transparent: true, opacity: 0.92 }, 0.4));
  cape.castShadow = true; addOutline(cape, 0.8);
  coat.add(cape); coat.scale.setScalar(0.001); coat.visible = false;
  g.add(body, head, rain, coat);
  g.userData = { body, head, rain, flaps, coat, cape, torso, tail, eyes };
  return g;
}

const WHEEL_F = 0.68, WHEEL_R = 0.62;   // 前後輪離車身原點的距離（跟 buildScooterModel 的輪子位置一致）

export class Scooter {
  constructor(scene, tuning) {
    this.T = tuning;
    this.root = new THREE.Group(); scene.add(this.root);
    this.tilt = new THREE.Group(); this.root.add(this.tilt);   // 傾斜與壓扁都在這層
    this.model = buildScooterModel({ box: true }); this.tilt.add(this.model);
    this.rider = buildRider(); this.tilt.add(this.rider);
    // 小零件（手、腳、帽簷、後照鏡、車牌…）不用投影子：影子小到看不出來，少畫二十幾次
    for (const root of [this.model, this.rider]) root.traverse((o) => {
      if (!o.isMesh || !o.castShadow) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      if (o.geometry.boundingSphere.radius * Math.max(o.scale.x, o.scale.y, o.scale.z) < 0.2) o.castShadow = false;
    });
    // 頭燈（真的光，晚上照路）
    this.headlight = new THREE.SpotLight('#fff1c9', 0, 26, 0.55, 0.5, 1.2);
    this.headlight.position.set(0, 1.3, 0.8); this.headlight.target.position.set(0, 0, 9);
    this.tilt.add(this.headlight, this.headlight.target);
    // 前後輪各自貼地（main.js 會給 ground(x, z)）：上下路緣時車頭先抬、車尾後到，落地彈一下
    this.ground = null;
    this.gF = new Spring(0, 620, 30); this.gR = new Spring(0, 620, 30);
    this.reset(0, 0, 0);
    this.lean = new Spring(0, 160, 15);
    this.pitch = new Spring(0, 220, 14);
    this.squash = new Spring(1, 420, 13);
    this.coatS = new Spring(0, 260, 12);
    this.tailS = new Spring(0, 90, 7);     // 馬尾
    this.boxS = new Spring(0, 240, 9);     // 保溫箱晃動
    this.wheelSpin = 0;
  }
  // 換成玩家自己的角色（vrmrider.js 擺好姿勢的 Group）；null 換回原本的騎士
  setCustomRider(group, vrm) {
    if (this.custom) this.tilt.remove(this.custom);
    this.custom = group; this.vrm = vrm || null;
    const u = this.rider.userData;
    u.body.visible = u.head.visible = !group;   // 雨衣要畫哪一件在 sync 裡決定
    if (group) this.tilt.add(group);
  }
  reset(x, z, h) {
    this.x = x; this.z = z; this.h = h; this.vx = 0; this.vz = 0; this.yawRate = 0; this.speed = 0; this.heavy = false;
    const [yf, yr] = this.wheelGround();   // 直接站好，不要從別的高度彈過來
    for (const [sp, y] of [[this.gF, yf], [this.gR, yr]]) { sp.value = sp.target = y; sp.velocity = 0; }
  }
  // 前輪、後輪底下的地面高度（輪子在車身原點前 0.68、後 0.62 公尺）
  wheelGround() {
    const g = this.ground; if (!g) return [0, 0];
    const fx = Math.sin(this.h), fz = Math.cos(this.h);
    return [g(this.x + fx * WHEEL_F, this.z + fz * WHEEL_F), g(this.x - fx * WHEEL_R, this.z - fz * WHEEL_R)];
  }
  // 撞到東西後倒退速度不超過 reverseMax
  clampReverse() {
    const [fx, fz] = this.fwd, bf = this.vx * fx + this.vz * fz, rm = this.T.reverseMax ?? 3;
    if (bf < -rm) { this.vx -= (bf + rm) * fx; this.vz -= (bf + rm) * fz; }
  }
  get fwd() { return [Math.sin(this.h), Math.cos(this.h)]; }

  // inp: {throttle, brake, steer, boost}; env: {grip(0..1 濕), windX, windZ, puddle, sheltered}
  step(dt, inp, env, grid) {
    const T = this.T;
    const [fx, fz] = this.fwd;
    const rx = fz, rz = -fx;                                   // 右手方向
    let vf = this.vx * fx + this.vz * fz, vl = this.vx * rx + this.vz * rz;
    const maxV = (inp.boost ? T.boostSpeed : T.maxSpeed) * (this.heavy ? 0.82 : 1);
    // 倒退中按油門：先用煞車力道抵銷倒退，再正常加速（稽查 P0-1：撞車後油門救不回）
    if (inp.throttle > 0 && vf < 0) vf = Math.min(0, vf + T.brake * inp.throttle * dt);
    if (inp.throttle > 0 && vf >= 0) vf += T.accel * inp.throttle * (1 - clamp(vf / maxV, 0, 1.2)) * (this.heavy ? 0.75 : 1) * dt * (vf < 4 ? 1.35 : 1);
    if (inp.brake > 0) { if (vf > 0.3) vf = Math.max(0, vf - T.brake * inp.brake * dt); else vf = Math.max(-4, vf - 6 * inp.brake * dt); }
    vf -= vf * T.drag * 0.08 * dt;
    if (!inp.throttle && !inp.brake) vf = damp(vf, 0, 0.35, dt);
    if (env.puddle && Math.abs(vf) > 4) vf *= Math.exp(-T.puddleDrag * dt);
    // 轉向：慢速時轉得急、高速時穩；倒車方向相反
    const sp = Math.abs(vf);
    const steerK = clamp(sp / 3.5, 0, 1) * (1 - 0.42 * clamp(sp / T.maxSpeed, 0, 1.2)) * Math.sign(vf || 1);
    this.yawRate = damp(this.yawRate, inp.steer * T.turnRate * steerK * (inp.brake && sp > 6 ? T.turnAtSpeed : 1), 9, dt);
    this.h += this.yawRate * dt;
    // 側風（騎樓下擋得住）：主要把車往旁邊推，順風逆風只影響一點點
    if (!env.sheltered) {
      const wf = env.windX * fx + env.windZ * fz, wl = env.windX * rx + env.windZ * rz;
      vl += wl * T.windPush * 0.3 * dt; vf += wf * T.windPush * 0.05 * dt;
    }
    // 抓地力：濕地側滑多（甩尾感）
    const grip = T.grip + (T.wetGrip - T.grip) * env.wet;
    vl *= Math.exp(-grip * dt);
    const [nfx, nfz] = this.fwd, nrx = nfz, nrz = -nfx;
    this.vx = nfx * vf + nrx * vl; this.vz = nfz * vf + nrz * vl;
    const ox = this.x, oz = this.z;
    this.x += this.vx * dt; this.z += this.vz * dt;
    const p = { x: this.x, z: this.z };
    const hit = grid.resolve(p, T.radius);
    let impact = 0;
    if (hit) {
      this.x = p.x; this.z = p.z;
      const vn = this.vx * hit.nx + this.vz * hit.nz;
      if (vn < 0) { this.vx -= (1 + T.bounce) * vn * hit.nx; this.vz -= (1 + T.bounce) * vn * hit.nz; impact = -vn; this.vx *= 0.85; this.vz *= 0.85;
        // 反彈最多往後 reverseMax m/s，不會一路倒退
        const bf = this.vx * nfx + this.vz * nfz, rm = T.reverseMax ?? 3;
        if (bf < -rm) { this.vx -= (bf + rm) * nfx; this.vz -= (bf + rm) * nfz; } }
    }
    this.speed = this.vx * nfx + this.vz * nfz;
    this.springs(dt, inp, env, impact);
    this.wheelSpin += this.speed * dt / 0.3;
    return { impact, moved: Math.hypot(this.x - ox, this.z - oz), hitTag: hit && hit.tag };
  }
  // 視覺彈簧：傾斜、點頭、壓扁、雨衣、馬尾、保溫箱
  springs(dt, inp, env, impact = 0) {
    const T = this.T;
    this.lean.target = clamp(-this.yawRate * Math.abs(this.speed) * 0.05, -T.leanMax, T.leanMax);
    this.lean.step(dt);
    this.pitch.target = clamp((inp.brake && this.speed > 2 ? 0.07 : 0) - (inp.throttle && this.speed < 6 ? 0.05 : 0), -0.08, 0.08);
    this.pitch.step(dt);
    if (impact > 3) { this.squash.value = 1 - Math.min(0.25, impact * 0.025); this.squash.kick(-impact * 0.2); }
    this.squash.step(dt);
    this.coatS.target = env.wet > 0.35 || env.rain > 0.2 ? 1 : 0; this.coatS.step(dt);
    // 馬尾跟著速度往後飄；保溫箱在加速、煞車、撞到時晃一下
    this.tailS.target = clamp(this.speed * 0.045, -0.15, 0.85); this.tailS.step(dt);
    this.boxS.target = -this.pitch.target * 1.4;
    if (impact > 3) { this.tailS.kick(5); this.boxS.kick(-Math.min(6, impact * 0.35)); }
    // 輪子貼地：壓上或落下路緣的那一下，保溫箱和馬尾跟著晃
    const [yf, yr] = this.wheelGround();
    if (yf !== this.gF.target || yr !== this.gR.target) { const k = Math.min(1, Math.abs(this.speed) / 6); this.boxS.kick(-2.2 * k); this.tailS.kick(2.5 * k); }
    this.gF.target = yf; this.gR.target = yr; this.gF.step(dt); this.gR.step(dt);
    this.boxS.step(dt);
  }
  // 標題畫面：車停著，只有彈簧在動（下雨一樣會穿上雨衣）
  idle(dt, env) { this.springs(dt, { throttle: 0, brake: 0 }, env); }

  sync(t, env) {
    const yF = this.gF.value, yR = this.gR.value, base = WHEEL_F + WHEEL_R;
    this.root.position.set(this.x, yR + (yF - yR) * (WHEEL_R / base), this.z);
    this.root.rotation.y = this.h;
    this.tilt.rotation.z = this.lean.value;   // 機車往彎內傾（左轉 yawRate>0 → 往左倒）
    this.tilt.rotation.x = this.pitch.value - Math.atan2(yF - yR, base);   // 前輪比較高＝車頭抬起來
    const s = this.squash.value; this.tilt.scale.set(1 / Math.sqrt(Math.max(0.5, s)), s, 1 / Math.sqrt(Math.max(0.5, s)));
    for (const w of this.model.userData.wheels) w.rotation.x = this.wheelSpin;
    // 停著的時候引擎怠速，整台車細細地抖；騎起來就不抖
    const sp = Math.abs(this.speed), still = Math.max(0, 1 - sp / 2.5);
    this.tilt.position.y = Math.sin(t * 34) * 0.0035 * still;
    const u = this.rider.userData;
    const c = Math.max(0.001, this.coatS.value); u.coat.scale.setScalar(c); u.rain.scale.setScalar(c);
    u.rain.visible = !this.custom && c > 0.02; u.coat.visible = !!this.custom && c > 0.02;   // 沒穿雨衣就不畫（縮到看不見還是會送去畫、算影子）
    // 雨衣被風吹：往後、往風的方向擺
    const flap = Math.sin(t * 14) * 0.06 * (0.3 + env.wind) + Math.min(0.5, sp * 0.02);
    u.cape.rotation.x = -flap - 0.1; u.cape.rotation.z = Math.sin(t * 9) * 0.05 * env.wind;
    const lift = Math.min(1, sp / 13 + env.wind * 0.35);
    for (const f of u.flaps) f.rotation.x = -1.25 + lift * 1.0 + Math.sin(t * 15 + f.userData.sx) * (0.05 + 0.12 * lift) * (0.4 + env.wind);
    u.tail.rotation.x = this.tailS.value + Math.sin(t * 13) * 0.05 * Math.min(1, sp / 6);
    u.tail.rotation.z = clamp(this.yawRate * 0.3, -0.5, 0.5);
    if (this.model.userData.box) this.model.userData.box.rotation.x = this.boxS.value;
    u.eyes.scale.y = t % 3.7 < 0.11 ? 0.12 : 1;                       // 眨眼
    u.head.rotation.y = clamp(this.yawRate * 0.25, -0.4, 0.4) + (env.look || 0);   // 轉彎時頭先看彎內；env.look 是標題畫面看鏡頭
    u.head.rotation.z = env.tilt || 0;
    u.head.position.y = 1.97 + Math.sin(t * 2.2) * 0.005 * still;      // 停著時微微呼吸
    if (this.vrm) {   // 自訂角色：轉頭看彎道、頭髮衣服的彈簧骨跟著晃
      const nk = this.vrm.humanoid.getNormalizedBoneNode('neck');
      if (nk) nk.rotation.y = u.head.rotation.y;
      this.vrm.update(Math.min(0.05, Math.max(0, t - (this._vt ?? t)))); this._vt = t;
    }
    this.headlight.intensity = env.night > 0.25 || env.rain > 0.5 ? 40 * Math.max(env.night, env.rain * 0.6) : 0;
  }
}
