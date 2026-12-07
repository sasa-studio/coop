// 特效：麵粉煙、腳步灰、蒸氣、焦煙、火、沙、星星。全部是有外框的小圓球／小形狀，用緩動長大消失。
import * as THREE from 'three';
import { toon, addOutline } from './toon.js';
import { Ease } from './feel.js';

const sphere = new THREE.SphereGeometry(0.1, 10, 8);
const star = (() => {
  const s = new THREE.Shape(); const n = 5;
  for (let i = 0; i <= n * 2; i++) { const r = i % 2 ? 0.045 : 0.11, a = i / (n * 2) * Math.PI * 2 - Math.PI / 2; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  return new THREE.ShapeGeometry(s);
})();
const mats = {};
const M = (c, rim = 0) => mats[c + rim] || (mats[c + rim] = toon(c, {}, rim));

export class Fx {
  constructor(scene) { this.scene = scene; this.list = []; }
  add(mesh, o) { this.scene.add(mesh); this.list.push({ mesh, t: 0, ...o }); }

  puff(x, y, z, { color = '#fffaf0', n = 8, power = 1, size = 1, up = 0.8, life = 0.55, outline = true } = {}) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(sphere, M(color)); if (outline) addOutline(m, 0.6);
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.5;
      m.position.set(x + Math.cos(a) * 0.1, y, z + Math.sin(a) * 0.1);
      this.add(m, { vx: Math.cos(a) * 1.3 * power, vy: up * power * (0.6 + Math.random() * 0.6), vz: Math.sin(a) * 1.3 * power, life: life * (0.8 + Math.random() * 0.4), s: size * (0.6 + Math.random() * 0.6), drag: 3.5 });
    }
  }
  dust(x, z, power = 1) { this.puff(x, 0.06, z, { color: '#efdcbc', n: 5, power: 0.7 * power, up: 0.4, size: 0.8, life: 0.4 }); }
  flour(x, y, z) { this.puff(x, y, z, { color: '#ffffff', n: 6, power: 0.6, up: 1.2, size: 0.9, life: 0.5 }); }
  steam(x, y, z) {
    const m = new THREE.Mesh(sphere, M('#ffffff')); m.material = M('#ffffff');
    m.position.set(x + (Math.random() - 0.5) * 0.2, y, z);
    this.add(m, { vx: (Math.random() - 0.5) * 0.2, vy: 0.9, vz: 0, life: 1.0, s: 0.9, drag: 0.5, fade: true });
  }
  smoke(x, y, z) {
    const m = new THREE.Mesh(sphere, M('#5b4d49')); addOutline(m, 0.5);
    m.position.set(x + (Math.random() - 0.5) * 0.25, y, z + (Math.random() - 0.5) * 0.2);
    this.add(m, { vx: (Math.random() - 0.5) * 0.3, vy: 1.1, vz: 0, life: 1.2, s: 1.4, drag: 0.4 });
  }
  flame(x, y, z, k = 1) {
    const c = Math.random() < 0.5 ? '#ff8a3d' : Math.random() < 0.5 ? '#ffc23d' : '#ff5b3d';
    const m = new THREE.Mesh(sphere, new THREE.MeshBasicMaterial({ color: c })); addOutline(m, 0.6);
    m.position.set(x + (Math.random() - 0.5) * 0.6, y, z + (Math.random() - 0.5) * 0.6);
    this.add(m, { vx: 0, vy: 1.4 + Math.random(), vz: 0, life: 0.5 + Math.random() * 0.3, s: 1.6 * k, drag: 0.2, flame: true });
  }
  sand(x, y, z) { this.puff(x, y, z, { color: '#f1d9a6', n: 7, power: 0.9, up: 0.5, size: 0.7, life: 0.45 }); }
  bubbles(x, y, z) { this.puff(x, y, z, { color: '#dff4ff', n: 3, power: 0.3, up: 1.0, size: 0.6, life: 0.6 }); }
  sparkle(x, y, z, color = '#ffd84d', n = 8) {
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(star, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
      const a = i / n * Math.PI * 2;
      m.position.set(x, y, z);
      this.add(m, { vx: Math.cos(a) * 1.8, vy: 1.6 + Math.random(), vz: Math.sin(a) * 1.0, life: 0.7, s: 1, drag: 2.5, spin: (Math.random() - 0.5) * 10, face: true, grav: 4 });
    }
  }
  // 被撞暈：頭上繞圈的星星
  dizzy(obj, dur = 0.8) {
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(star, new THREE.MeshBasicMaterial({ color: '#ffd84d', side: THREE.DoubleSide }));
      this.add(m, { orbit: obj, phase: i / 3 * Math.PI * 2, life: dur, s: 0.9, face: true });
    }
  }

  update(dt, camera) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i]; p.t += dt;
      const k = p.t / p.life;
      if (k >= 1) { this.scene.remove(p.mesh); this.list.splice(i, 1); continue; }
      if (p.orbit) {
        const a = p.phase + p.t * 9, o = p.orbit.position;
        p.mesh.position.set(o.x + Math.cos(a) * 0.35, 1.25 + Math.sin(p.t * 12) * 0.03, o.z + Math.sin(a) * 0.35);
      } else {
        const dr = Math.exp(-(p.drag || 0) * dt);
        p.vx *= dr; p.vz *= dr; p.vy = p.vy * dr - (p.grav || 0) * dt;
        p.mesh.position.x += p.vx * dt; p.mesh.position.y += p.vy * dt; p.mesh.position.z += p.vz * dt;
      }
      // 大小：OutBack 冒出、尾段 InCubic 縮掉
      const grow = Ease.outBack(Math.min(1, k * 4)), shrink = 1 - Ease.inCubic(Math.max(0, (k - 0.5) / 0.5));
      const s = (p.s || 1) * grow * shrink * (p.flame ? 1 - k * 0.6 : 1);
      p.mesh.scale.setScalar(Math.max(0.001, s));
      if (p.face && camera) { p.mesh.quaternion.copy(camera.quaternion); if (p.spin) p.mesh.rotateZ(p.spin * p.t); }
    }
  }
}
