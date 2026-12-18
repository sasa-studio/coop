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
  // 外送保溫箱：浪港跑腿（原創品牌，奶油色＋橘色條）
  if (opts.box) {
    const bx = part(rbox(0.62, 0.56, 0.56, 0.08), '#fff3dc'); bx.position.set(0, 1.3, -0.78);
    const stripe = part(rbox(0.64, 0.12, 0.58, 0.04), '#f08a3c', { outline: 0 }); stripe.position.set(0, 1.36, -0.78);
    const logo = new THREE.Mesh(new THREE.CircleGeometry(0.13, 20), toon('#f08a3c', {}, 0)); logo.position.set(0, 1.3, -1.065); logo.rotation.y = Math.PI;
    g.add(bx, stripe, logo); g.userData.box = bx;
  }
  g.userData.wheels = [fw, bw];
  return g;
}

// 騎士：外套、安全帽、雨衣（下雨才出現）
export function buildRider(opts = {}) {
  const g = new THREE.Group();
  const jacket = opts.jacket || '#f08a3c', pants = '#4a5a78', skin = '#f2c9a5', helmet = opts.helmet || '#fff6e4';
  const legL = part(rbox(0.16, 0.5, 0.16, 0.06), pants); legL.position.set(-0.14, 0.7, 0.18); legL.rotation.x = 1.2;
  const legR = legL.clone(); legR.position.x = 0.14;
  const torso = part(rbox(0.46, 0.56, 0.3, 0.12), jacket); torso.position.set(0, 1.32, -0.2); torso.rotation.x = 0.18;
  const armL = part(rbox(0.13, 0.13, 0.62, 0.05), jacket); armL.position.set(-0.27, 1.42, 0.16); armL.rotation.x = 0.35;
  const armR = armL.clone(); armR.position.x = 0.27;
  const head = new THREE.Group(); head.position.set(0, 1.86, -0.12);
  const face = part(new THREE.SphereGeometry(0.2, 16, 12), skin); face.scale.set(1, 1.05, 1);
  const hel = part(new THREE.SphereGeometry(0.25, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), helmet); hel.position.y = 0.04;
  const brim = part(rbox(0.36, 0.05, 0.12, 0.02), '#3d3a3a', { outline: 0.6 }); brim.position.set(0, 0.06, 0.24);
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.255, 16, 8, -0.9, 1.8, Math.PI * 0.38, Math.PI * 0.22), new THREE.MeshToonMaterial({ color: '#7fb6d6', transparent: true, opacity: 0.55 }));
  const eyes = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.04, 0.02), new THREE.MeshBasicMaterial({ color: '#2a2222' })); eyes.position.set(0, 0.0, 0.19);
  head.add(face, hel, brim, visor, eyes);
  // 雨衣（輕便雨衣，鮮黃色，下雨時彈出）
  const coat = new THREE.Group(); coat.position.set(0, 1.62, -0.15);
  const capeGeo = new THREE.ConeGeometry(0.62, 1.15, 18, 4, true); capeGeo.translate(0, -0.45, 0);
  const cape = new THREE.Mesh(capeGeo, toon('#ffd23f', { side: THREE.DoubleSide, transparent: true, opacity: 0.92 }, 0.4));
  cape.castShadow = true; addOutline(cape, 0.8);
  coat.add(cape); coat.scale.setScalar(0.001);
  g.add(legL, legR, torso, armL, armR, head, coat);
  g.userData = { head, coat, cape, torso };
  return g;
}

export class Scooter {
  constructor(scene, tuning) {
    this.T = tuning;
    this.root = new THREE.Group(); scene.add(this.root);
    this.tilt = new THREE.Group(); this.root.add(this.tilt);   // 傾斜與壓扁都在這層
    this.model = buildScooterModel({ box: true }); this.tilt.add(this.model);
    this.rider = buildRider(); this.tilt.add(this.rider);
    // 頭燈（真的光，晚上照路）
    this.headlight = new THREE.SpotLight('#fff1c9', 0, 26, 0.55, 0.5, 1.2);
    this.headlight.position.set(0, 1.3, 0.8); this.headlight.target.position.set(0, 0, 9);
    this.tilt.add(this.headlight, this.headlight.target);
    this.reset(0, 0, 0);
    this.lean = new Spring(0, 160, 15);
    this.pitch = new Spring(0, 220, 14);
    this.squash = new Spring(1, 420, 13);
    this.coatS = new Spring(0, 260, 12);
    this.wheelSpin = 0;
  }
  // 換成玩家自己的角色（vrmrider.js 擺好姿勢的 Group）；null 換回原本的騎士
  setCustomRider(group, vrm) {
    if (this.custom) this.tilt.remove(this.custom);
    this.custom = group; this.vrm = vrm || null;
    const u = this.rider.userData;
    for (const c of this.rider.children) if (c !== u.coat) c.visible = !group;
    if (group) this.tilt.add(group);
  }
  reset(x, z, h) { this.x = x; this.z = z; this.h = h; this.vx = 0; this.vz = 0; this.yawRate = 0; this.speed = 0; this.heavy = false; }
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
    // 視覺彈簧
    this.lean.target = clamp(-this.yawRate * Math.abs(this.speed) * 0.05, -T.leanMax, T.leanMax);
    this.lean.step(dt);
    this.pitch.target = clamp((inp.brake && this.speed > 2 ? 0.07 : 0) - (inp.throttle && this.speed < 6 ? 0.05 : 0), -0.08, 0.08);
    this.pitch.step(dt);
    if (impact > 3) { this.squash.value = 1 - Math.min(0.25, impact * 0.025); this.squash.kick(-impact * 0.2); }
    this.squash.step(dt);
    this.coatS.target = env.wet > 0.35 || env.rain > 0.2 ? 1 : 0; this.coatS.step(dt);
    this.wheelSpin += this.speed * dt / 0.3;
    return { impact, moved: Math.hypot(this.x - ox, this.z - oz), hitTag: hit && hit.tag };
  }

  sync(t, env) {
    this.root.position.set(this.x, 0.16, this.z);
    this.root.rotation.y = this.h;
    this.tilt.rotation.z = this.lean.value;   // 機車往彎內傾（左轉 yawRate>0 → 往左倒）
    this.tilt.rotation.x = this.pitch.value;
    const s = this.squash.value; this.tilt.scale.set(1 / Math.sqrt(Math.max(0.5, s)), s, 1 / Math.sqrt(Math.max(0.5, s)));
    for (const w of this.model.userData.wheels) w.rotation.x = this.wheelSpin;
    const u = this.rider.userData;
    const c = Math.max(0.001, this.coatS.value); u.coat.scale.set(c, c, c);
    // 雨衣被風吹：往後、往風的方向擺
    const flap = Math.sin(t * 14) * 0.06 * (0.3 + env.wind) + Math.min(0.5, Math.abs(this.speed) * 0.02);
    u.cape.rotation.x = -flap - 0.1; u.cape.rotation.z = Math.sin(t * 9) * 0.05 * env.wind;
    u.head.rotation.y = clamp(this.yawRate * 0.25, -0.4, 0.4);
    if (this.vrm) {   // 自訂角色：轉頭看彎道、頭髮衣服的彈簧骨跟著晃
      const nk = this.vrm.humanoid.getNormalizedBoneNode('neck');
      if (nk) nk.rotation.y = u.head.rotation.y;
      this.vrm.update(Math.min(0.05, Math.max(0, t - (this._vt ?? t)))); this._vt = t;
    }
    this.headlight.intensity = env.night > 0.25 || env.rain > 0.5 ? 40 * Math.max(env.night, env.rain * 0.6) : 0;
  }
}
