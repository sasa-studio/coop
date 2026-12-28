// 天氣的「樣子」：天空、太陽、霧、雨絲、閃電、水窪、颱風天飛來飛去的東西。
// 數值（雨量、風、濕度、夜晚）由 sim.weatherAt 算好傳進來。
import * as THREE from 'three';
import { toon, addOutline } from './toon.js';
import { setOutlineFog } from './toon.js';
import { glowTexture, puddleTexture } from './textures.js';
import { rng, noise1, clamp, damp } from './util.js';

// 每個階段的色調（美術用，不影響玩法）。
// 冷暖要分開：太陽偏暖（sun）、天光偏冷（sky，照在背光面和影子裡），暗處才會是紫灰而不是一片灰。
const LOOK = {
  morning: { top: '#86b8d2', bot: '#f8dcb4', fog: '#eed6ba', sun: '#ffe0ae', sunI: 2.75, sky: '#b4bdee', hemi: 1.9, sunEl: 0.72, sunAz: 0.95, cl: '#fffaf0', cd: '#d3d2e2' },
  shower:  { top: '#76858f', bot: '#bcc6c8', fog: '#adb9bd', sun: '#dfe2de', sunI: 0.75, sky: '#b3c0d2', hemi: 1.9, sunEl: 1.0, sunAz: 1.2, cl: '#a7b2b8', cd: '#7d8a95' },
  evening: { top: '#8b8ac2', bot: '#ffc08a', fog: '#efbd9c', sun: '#ffb066', sunI: 2.7, sky: '#a498d8', hemi: 1.75, sunEl: 0.36, sunAz: 2.2, cl: '#ffd0a0', cd: '#d08f95' },
  // 颱風前夜：火燒雲。目標圖 A 的天空是杏橘到灰紫，不是黑底紅邊
  pre:     { top: '#5f5a80', bot: '#f0a066', fog: '#c08080', sun: '#ff9c58', sunI: 1.7, sky: '#8d80c4', hemi: 1.9, sunEl: 0.26, sunAz: 2.6, cl: '#f0a878', cd: '#8a6484' },
  typhoon: { top: '#2b3948', bot: '#5d6f78', fog: '#51646f', sun: '#93a4b8', sunI: 0.4, sky: '#7690b0', hemi: 1.7, sunEl: 0.9, sunAz: 2.8, cl: '#4c5c68', cd: '#303e4b' },
  after:   { top: '#8cc2de', bot: '#fbdcb8', fog: '#f0dac2', sun: '#ffe6ba', sunI: 2.8, sky: '#b8c4f0', hemi: 1.95, sunEl: 0.62, sunAz: 0.7, cl: '#ffffff', cd: '#d8d8ea' },
};

export class WeatherFx {
  constructor(scene, renderer, city) {
    this.scene = scene; this.city = city;
    // 天空：大球，上下漸層＋兩個顏色的扁平卡通雲（畫在天空裡，一次繪圖。以前是一百多顆白球，每顆畫一次）
    this.skyU = { top: { value: new THREE.Color() }, bot: { value: new THREE.Color() }, cl: { value: new THREE.Color() }, cd: { value: new THREE.Color() }, flash: { value: 0 }, amt: { value: 0.4 }, drift: { value: 0 } };
    const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), new THREE.ShaderMaterial({
      uniforms: this.skyU, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform vec3 top, bot, cl, cd; uniform float flash, amt, drift; varying vec3 vP;
        float h(vec2 p){ p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
        float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
        float fb(vec2 p){ return vn(p)*0.54 + vn(p*2.1+7.0)*0.27 + vn(p*4.3+19.0)*0.13 + vn(p*8.7+3.0)*0.06; }
        void main(){
          vec3 d = normalize(vP);
          vec3 c = mix(bot, top, smoothstep(-0.02, 0.55, d.y));
          // 雲：把天空當成頭上一片平面，近地平線的雲自然變扁變密
          vec2 q = d.xz / (max(d.y, 0.0) + 0.16) * vec2(1.15) + vec2(drift, 0.0);
          float a = fb(q), b = fb(q + vec2(0.05, 0.16)), e = 0.62 - amt * 0.3;
          float w = max(fwidth(a), 0.004), m = smoothstep(e - w, e + w, a) * smoothstep(0.015, 0.09, d.y);
          vec3 cc = mix(cl, cd, smoothstep(e + 0.045 - w, e + 0.045 + w, b));
          c = mix(c, mix(cc, bot, 0.35 * (1.0 - smoothstep(0.03, 0.35, d.y))), m * 0.92);
          c = mix(c, vec3(0.92,0.95,1.0), flash); gl_FragColor = vec4(c,1.0);
          #include <colorspace_fragment>
        }`,
    }));
    sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky); this.sky = sky;
    this.hemi = new THREE.HemisphereLight('#fff', '#b9a48c', 1.2); scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#fff', 2); this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0005; this.sun.shadow.normalBias = 0.05;
    const sc = this.sun.shadow.camera; Object.assign(sc, { left: -50, right: 50, top: 50, bottom: -50, near: 1, far: 220 }); sc.updateProjectionMatrix();
    scene.add(this.sun, this.sun.target);
    scene.fog = new THREE.Fog('#fff', 60, 380);
    this.tmp = { sky: new THREE.Color(), cl: new THREE.Color(), cd: new THREE.Color(), top: new THREE.Color(), bot: new THREE.Color(), fog: new THREE.Color(), sun: new THREE.Color(), a: new THREE.Color(), b: new THREE.Color() };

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
      fragmentShader: 'uniform vec3 uColor; varying float vA; void main(){ if (vA <= 0.0) discard; gl_FragColor = vec4(uColor, vA);\n#include <colorspace_fragment>\n }',
    }));
    this.rain.frustumCulled = false; scene.add(this.rain);

    // 水窪：路上的深色亮面橢圓，濕的時候才出現
    const pr = rng(city.cfg.seed + 3);
    this.puddles = [];
    const pmat = new THREE.MeshBasicMaterial({ color: '#9fb6c8', transparent: true, opacity: 0, depthWrite: false, map: puddleTexture() });
    const pgeo = new THREE.PlaneGeometry(2.3, 2.3); pgeo.rotateX(-Math.PI / 2);
    const pm = [];
    for (let k = 0; k < 90; k++) {
      const axis = pr() < 0.5, line = pr.int(0, city.G), s = pr.range(10, city.size - 10);
      const off = pr.range(-5.5, 5.5);
      const x = axis ? s : city.P(line) + off, z = axis ? city.P(line) + off : s;
      if (city.inters.some((it) => Math.abs(it.x - x) < city.R / 2 + 3 && Math.abs(it.z - z) < city.R / 2 + 3)) continue;
      const rx = pr.range(1.4, 3.2), rz = pr.range(1.0, 2.2);
      pm.push(new THREE.Matrix4().makeScale(rx, 1, rz).setPosition(x, 0.034, z));
      this.puddles.push({ x, z, rx, rz });
    }
    // 九十個水窪合成一次繪圖（以前一個一次）
    const pmesh = new THREE.InstancedMesh(pgeo, pmat, pm.length); pm.forEach((m, k) => pmesh.setMatrixAt(k, m));
    pmesh.renderOrder = 2; pmesh.frustumCulled = false; scene.add(pmesh); this.puddleMesh = pmesh;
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
    mix('top', T.top); mix('bot', T.bot); mix('fog', T.fog); mix('sun', T.sun); mix('sky', T.sky); mix('cl', T.cl); mix('cd', T.cd);
    const num = (key) => A[key] + (B[key] - A[key]) * k;
    this.skyU.top.value.copy(T.top); this.skyU.bot.value.copy(T.bot); this.skyU.cl.value.copy(T.cl); this.skyU.cd.value.copy(T.cd);
    this.sky.position.copy(cam.position);
    this.scene.fog.color.copy(T.fog);
    this.scene.fog.near = 34 - w.rain * 14; this.scene.fog.far = 235 - w.rain * 95 - w.wind * 20; setOutlineFog(this.scene.fog);
    this.hemi.intensity = num('hemi'); this.hemi.color.copy(T.sky);
    this.hemi.groundColor.set('#c9a088').lerp(T.a.set('#4a4058'), w.night * 0.7);
    this.sun.color.copy(T.sun); this.sun.intensity = num('sunI');
    const el = num('sunEl'), az = num('sunAz');
    this.sun.position.set(focus.x + Math.cos(az) * 60 * Math.cos(el), 60 * Math.sin(el) + 20, focus.z + Math.sin(az) * 60 * Math.cos(el));
    this.sun.target.position.set(focus.x, 0, focus.z);
    // 雲：雨越大雲越多，風越大飄越快
    this.skyU.amt.value = 0.42 + w.rain * 0.45 + w.wind * 0.2; this.skyU.drift.value += dt * (0.004 + this.gust * 0.05);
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
    // 水窪映著天空：顏色跟著現在的天色走
    this.puddleMat.opacity = clamp(w.wet * 0.9, 0, 0.8); this.puddleMesh.visible = this.puddleMat.opacity > 0.01;
    this.puddleMat.color.copy(T.top).lerp(T.bot, 0.55).lerp(T.a.set('#ffffff'), 0.12);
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

  inPuddle(x, z) { return this.puddleMat.opacity > 0.41 && this.puddles.some((p) => { const dx = (x - p.x) / p.rx, dz = (z - p.z) / p.rz; return dx * dx + dz * dz < 1; }); }
}
