// 天氣的「樣子」：天空、太陽、霧、雨絲、閃電、水窪、颱風天飛來飛去的東西。
// 數值（雨量、風、濕度、夜晚）由 sim.weatherAt 算好傳進來。
import * as THREE from 'three';
import { toon, addOutline } from './toon.js';
import { glowTexture } from './textures.js';
import { rng, noise1, clamp, damp } from './util.js';

// 每個階段的色調（美術用，不影響玩法）
const LOOK = {
  morning: { top: '#7fc3ea', bot: '#fff1d6', fog: '#e9f1f2', sun: '#fff1d8', sunI: 2.4, hemi: 1.25, sunEl: 0.95, sunAz: 0.6 },
  shower:  { top: '#6f7f8e', bot: '#b9c2c6', fog: '#a7b2b8', sun: '#d7dde2', sunI: 0.7, hemi: 1.1, sunEl: 1.0, sunAz: 1.2 },
  evening: { top: '#5e7cc0', bot: '#ffb27a', fog: '#e6b6a0', sun: '#ffb36b', sunI: 2.0, hemi: 1.0, sunEl: 0.32, sunAz: 2.2 },
  // 颱風前夜：火燒雲（Gemini 颱風景象參考 #6，天空上藍灰、地平線橘紅）
  pre:     { top: '#4a5677', bot: '#f29a5e', fog: '#86646c', sun: '#ffa066', sunI: 0.9, hemi: 0.8, sunEl: 0.22, sunAz: 2.6 },
  typhoon: { top: '#141c28', bot: '#3a4a55', fog: '#2f3d47', sun: '#8a9bb0', sunI: 0.3, hemi: 0.62, sunEl: 0.9, sunAz: 2.8 },
  after:   { top: '#8ccbf0', bot: '#ffe2c4', fog: '#eef5f2', sun: '#fff4dc', sunI: 2.5, hemi: 1.3, sunEl: 0.7, sunAz: 0.4 },
};

export class WeatherFx {
  constructor(scene, renderer, city) {
    this.scene = scene; this.city = city;
    // 天空：大球，上下漸層
    this.skyU = { top: { value: new THREE.Color() }, bot: { value: new THREE.Color() }, flash: { value: 0 } };
    const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), new THREE.ShaderMaterial({
      uniforms: this.skyU, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 bot; uniform float flash; varying vec3 vP; void main(){ float k = smoothstep(-0.02, 0.32, vP.y); vec3 c = mix(bot, top, k); c = mix(c, vec3(0.92,0.95,1.0), flash); gl_FragColor = vec4(c,1.0); }',
    }));
    sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky); this.sky = sky;
    // 雲（卡通扁球，颱風天變暗變多）
    this.clouds = new THREE.Group(); scene.add(this.clouds);
    const r = rng(42), cg = new THREE.IcosahedronGeometry(1, 2);
    this.cloudMat = toon('#ffffff', {}, 0.2);
    for (let k = 0; k < 26; k++) {
      const c = new THREE.Group();
      for (let j = 0; j < 4; j++) { const m = new THREE.Mesh(cg, this.cloudMat); m.position.set(j * 9 - 13 + r.range(-2, 2), r.range(-1, 2), r.range(-3, 3)); m.scale.set(r.range(8, 13), r.range(4, 7), r.range(6, 9)); c.add(m); }
      const a = r() * Math.PI * 2, d = r.range(160, 420);
      c.position.set(city.size / 2 + Math.cos(a) * d, r.range(70, 120), city.size / 2 + Math.sin(a) * d);
      c.userData.k = r(); this.clouds.add(c);
    }
    this.hemi = new THREE.HemisphereLight('#fff', '#b9a48c', 1.2); scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#fff', 2); this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0005; this.sun.shadow.normalBias = 0.05;
    const sc = this.sun.shadow.camera; Object.assign(sc, { left: -50, right: 50, top: 50, bottom: -50, near: 1, far: 220 }); sc.updateProjectionMatrix();
    scene.add(this.sun, this.sun.target);
    scene.fog = new THREE.Fog('#fff', 60, 380);
    this.tmp = { top: new THREE.Color(), bot: new THREE.Color(), fog: new THREE.Color(), sun: new THREE.Color(), a: new THREE.Color(), b: new THREE.Color() };

    // 雨：一大把線段，位置在 shader 裡依時間往下掉、繞著鏡頭循環
    const N = 7000, pos = new Float32Array(N * 2 * 3), seed = new Float32Array(N * 2 * 4);
    for (let k = 0; k < N; k++) {
      const sx = Math.random(), sy = Math.random(), sz = Math.random(), sp = 0.8 + Math.random() * 0.4;
      for (let e = 0; e < 2; e++) { seed.set([sx, sy, sz, e], (k * 2 + e) * 4); pos.set([0, 0, 0], (k * 2 + e) * 3); }
      void sp;
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); rg.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
    this.rainU = { uTime: { value: 0 }, uCenter: { value: new THREE.Vector3() }, uWind: { value: new THREE.Vector2() }, uAmount: { value: 0 }, uColor: { value: new THREE.Color('#dfe9f2') } };
    this.rain = new THREE.LineSegments(rg, new THREE.ShaderMaterial({
      uniforms: this.rainU, transparent: true, depthWrite: false,
      vertexShader: `attribute vec4 seed; uniform float uTime; uniform vec3 uCenter; uniform vec2 uWind; uniform float uAmount; varying float vA;
        void main(){
          vec3 box = vec3(70.0, 36.0, 70.0);
          float fall = 26.0;
          vec3 p = seed.xyz * box;
          p.y = mod(p.y - uTime * fall, box.y);
          p.xz = mod(p.xz + uWind * uTime * 1.0 - uCenter.xz + box.xz * 0.5, box.xz) + uCenter.xz - box.xz * 0.5;
          vec3 dir = normalize(vec3(uWind.x * 0.06, -1.0, uWind.y * 0.06));
          p -= dir * seed.w * 1.1;
          vA = step(seed.x * 7.0 - floor(seed.x * 7.0), uAmount) * (0.25 + 0.4 * seed.z);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: 'uniform vec3 uColor; varying float vA; void main(){ if (vA <= 0.0) discard; gl_FragColor = vec4(uColor, vA); }',
    }));
    this.rain.frustumCulled = false; scene.add(this.rain);

    // 水窪：路上的深色亮面橢圓，濕的時候才出現
    const pr = rng(city.cfg.seed + 3);
    this.puddles = [];
    const pmat = new THREE.MeshBasicMaterial({ color: '#9fb6c8', transparent: true, opacity: 0, depthWrite: false, map: glowTexture() });
    const pgeo = new THREE.CircleGeometry(1, 24);
    for (let k = 0; k < 90; k++) {
      const axis = pr() < 0.5, line = pr.int(0, city.G), s = pr.range(10, city.size - 10);
      const off = pr.range(-5.5, 5.5);
      const x = axis ? s : city.P(line) + off, z = axis ? city.P(line) + off : s;
      if (city.inters.some((it) => Math.abs(it.x - x) < city.R / 2 + 3 && Math.abs(it.z - z) < city.R / 2 + 3)) continue;
      const m = new THREE.Mesh(pgeo, pmat); m.rotation.x = -Math.PI / 2; const rx = pr.range(1.4, 3.2), rz = pr.range(1.0, 2.2);
      m.scale.set(rx, rz, 1); m.position.set(x, 0.03, z); m.renderOrder = 2; scene.add(m);
      this.puddles.push({ x, z, rx, rz });
    }
    this.puddleMat = pmat;

    // 閃電
    this.flash = 0; this.nextFlash = 6;
    // 颱風飛行物
    this.debris = []; this.debrisGroup = new THREE.Group(); scene.add(this.debrisGroup);
    const kinds = [
      { k: 'box', make: () => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 0.5), toon('#c8955a')); addOutline(m); return m; } },
      { k: 'can', make: () => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.8, 12), toon('#2e8b57')); addOutline(m); return m; } },
      { k: 'umbrella', make: () => { const g = new THREE.Group(); const c = new THREE.Mesh(new THREE.ConeGeometry(0.8, 0.4, 10, 1, true), toon('#e8574a', { side: THREE.DoubleSide })); c.rotation.x = Math.PI; addOutline(c); const st = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.9), toon('#3b2f2f')); st.position.y = 0.45; g.add(c, st); return g; } },
      { k: 'sign', make: () => { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.8, 0.08), toon('#f2c14e')); addOutline(b); const t = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 0.1), toon('#e8574a')); t.position.y = 0.1; const t2 = t.clone(); t2.position.y = -0.15; g.add(b, t, t2); return g; } },
    ];
    for (let k = 0; k < 22; k++) { const kd = kinds[k % kinds.length]; const m = kd.make(); m.visible = false; this.debrisGroup.add(m); this.debris.push({ k: kd.k, m, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, spin: new THREE.Vector3() }); }
    this.windAngle = 0.8; this.gust = 0;
  }

  // 風向（台灣颱風多從東邊來，慢慢轉）與陣風
  windAt(t, w) {
    this.windAngle = 0.9 + Math.sin(t * 0.03) * 0.5;
    const g = 0.55 + 0.45 * noise1(t * 0.35) + (noise1(t * 1.7 + 9) - 0.5) * 0.4;
    this.gust = clamp(g, 0, 1.2) * w.wind;
    const s = this.gust * 7;
    return { x: -Math.cos(this.windAngle) * s, z: Math.sin(this.windAngle) * s * 0.6, strength: this.gust };
  }

  update(dt, t, w, cam, focus, wind, onLightning) {
    const L = (id) => LOOK[id];
    const A = L(w.prevId), B = L(w.id), k = w.blend;
    const T = this.tmp;
    const mix = (key, out) => out.set(A[key]).lerp(T.b.set(B[key]), k);
    mix('top', T.top); mix('bot', T.bot); mix('fog', T.fog); mix('sun', T.sun);
    const num = (key) => A[key] + (B[key] - A[key]) * k;
    this.skyU.top.value.copy(T.top); this.skyU.bot.value.copy(T.bot);
    this.sky.position.copy(cam.position);
    this.scene.fog.color.copy(T.fog);
    this.scene.fog.near = 50 - w.rain * 25; this.scene.fog.far = 360 - w.rain * 200 - w.wind * 40;
    this.hemi.intensity = num('hemi'); this.hemi.color.copy(T.top).lerp(T.a.set('#ffffff'), 0.55);
    this.hemi.groundColor.set('#b9a48c').lerp(T.a.set('#334'), w.night * 0.6);
    this.sun.color.copy(T.sun); this.sun.intensity = num('sunI');
    const el = num('sunEl'), az = num('sunAz');
    this.sun.position.set(focus.x + Math.cos(az) * 60 * Math.cos(el), 60 * Math.sin(el) + 20, focus.z + Math.sin(az) * 60 * Math.cos(el));
    this.sun.target.position.set(focus.x, 0, focus.z);
    // 雲：天氣差時變灰、變低
    this.cloudMat.color.set('#ffffff').lerp(T.a.set('#5a6470'), clamp(w.rain * 0.7 + w.night * 0.3, 0, 1));
    this.clouds.children.forEach((c) => { c.position.x += (wind.x * 0.4 + 0.6) * dt; if (c.position.x > this.city.size / 2 + 450) c.position.x -= 900; c.position.y = 100 - w.rain * 30 + c.userData.k * 20; });
    // 雨
    this.rainU.uTime.value = t; this.rainU.uCenter.value.set(cam.position.x, 0, cam.position.z);
    this.rainU.uWind.value.set(wind.x, wind.z); this.rainU.uAmount.value = w.rain;
    this.rainU.uColor.value.set(w.night > 0.5 ? '#9fb2c6' : '#e6eef5');
    this.rain.position.y = 0; this.rain.visible = w.rain > 0.01;
    // 閃電（雷陣雨與颱風）
    this.flash = Math.max(0, this.flash - dt * 3.2);
    if (w.rain > 0.6) { this.nextFlash -= dt; if (this.nextFlash <= 0) { this.flash = 1; this.nextFlash = 5 + Math.random() * 9; onLightning && onLightning(); } }
    const f = this.flash > 0.7 ? 1 : this.flash * 0.6;
    this.skyU.flash.value = f * 0.8; this.hemi.intensity += f * 1.6;
    // 水窪
    this.puddleMat.opacity = clamp(w.wet * 0.55, 0, 0.5);
    this.puddleMat.color.set(w.night > 0.5 ? '#ffd9a0' : '#cfe0ec');
    // 颱風飛行物
    this.updateDebris(dt, w, focus, wind);
  }

  updateDebris(dt, w, focus, wind) {
    for (const d of this.debris) {
      if (d.life <= 0) {
        if (w.wind > 0.6 && Math.random() < dt * 0.9 * w.wind) {
          // 從上風處出現
          const wl = Math.hypot(wind.x, wind.z) || 1, ux = wind.x / wl, uz = wind.z / wl;
          const side = (Math.random() - 0.5) * 50;
          d.x = focus.x - ux * 40 - uz * side; d.z = focus.z - uz * 40 + ux * side; d.y = 1 + Math.random() * 4;
          d.vx = wind.x * 1.6; d.vz = wind.z * 1.6; d.vy = 1 + Math.random() * 2;
          d.spin.set(Math.random() * 6 - 3, Math.random() * 6 - 3, Math.random() * 6 - 3);
          d.life = 9; d.m.visible = true; d.caught = false;
        }
        continue;
      }
      d.life -= dt;
      d.vx = damp(d.vx, wind.x * 2.2, 0.8, dt); d.vz = damp(d.vz, wind.z * 2.2, 0.8, dt);
      d.vy -= 9.8 * dt * (d.k === 'umbrella' || d.k === 'sign' ? 0.35 : 0.8);
      d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
      if (d.y < 0.4) { d.y = 0.4; d.vy = Math.abs(d.vy) * 0.5 + this.gust * 3; }
      d.m.position.set(d.x, d.y, d.z);
      d.m.rotation.x += d.spin.x * dt; d.m.rotation.y += d.spin.y * dt; d.m.rotation.z += d.spin.z * dt;
      if (d.life <= 0 || Math.hypot(d.x - focus.x, d.z - focus.z) > 90) { d.life = 0; d.m.visible = false; }
    }
  }

  inPuddle(x, z) { return this.puddleMat.opacity > 0.25 && this.puddles.some((p) => { const dx = (x - p.x) / p.rx, dz = (z - p.z) / p.rz; return dx * dx + dz * dz < 1; }); }
}
