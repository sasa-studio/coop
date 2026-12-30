// 3D 世界：場景、鏡頭、燈光；每幀依「快照」擺角色、食材、烤箱、火……（主機與連線端共用）
import * as THREE from 'three';
import { setOutlineResolution, toon, addOutline } from './toon.js';
import { setSkinnedOutlineResolution } from './friends3d.js';
import { buildKitchen, COUNTER_H, THEMES, beltTexture } from './kitchen.js';
import { buildItem, itemKey } from './items.js';
import { Character } from './chars.js';
import { Fx } from './fx.js';
import { Spring, Ease } from './feel.js';
import { decodeItem } from './sim.js';

export const ITEM_SCALE = 1.35;

export class World {
  constructor(canvas) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true, preserveDrawingBuffer: /shot/.test(location.search) });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(26, 1, 0.5, 160);
    this.hemi = new THREE.HemisphereLight('#fff', '#ddd', 1.3); this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#fff', 2); this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.04; this.sun.shadow.radius = 3;
    this.scene.add(this.sun, this.sun.target);
    this.fx = new Fx(this.scene);
    this.shake = new Spring(0, 300, 12);
    this.zoom = new Spring(1, 120, 16);
    this.chars = []; this.itemMeshes = new Map(); this.floorMeshes = new Map(); this.flyMeshes = [];
    this.level = null; this.t = 0; this.tmpQ = new THREE.Quaternion();
    this.onEvent = null;
    addEventListener('resize', () => this.resize());
    this.resize();
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    setOutlineResolution(w, h, this.renderer.getPixelRatio());
    setSkinnedOutlineResolution(w, h, this.renderer.getPixelRatio());
    if (this.level) this.fitCamera();
  }

  // 自動降載的一級（quality.js）：解析度、影子大小、影子幾格更新一次
  setQuality(q) {
    this.quality = q; this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1, q.ratio));
    const sh = this.sun.shadow; sh.mapSize.set(q.shadow, q.shadow); if (sh.map) { sh.map.dispose(); sh.map = null; }
    this.renderer.shadowMap.autoUpdate = q.every === 1; this.renderer.shadowMap.needsUpdate = true;
    this.resize();
  }

  clear() {
    if (this.kitchen) { this.scene.remove(this.kitchen.root); if (this.kitchen.dispose) this.kitchen.dispose(); }
    // 遊行隊伍、警示格、目標亮框也要收：以前沒收，玩過夜市再進別關，牆邊會留著燈籠、地上會留著一條淡淡的格子
    if (this.parade) this.scene.remove(this.parade.g);
    for (const m of [...(this.paradeWarn || []), ...(this.highlights || [])]) this.scene.remove(m);
    this.parade = null; this.paradeWarn = []; this.highlights = [];
    for (const c of this.chars) this.scene.remove(c.root);
    for (const m of this.itemMeshes.values()) m.mesh.parent && m.mesh.parent.remove(m.mesh);
    for (const m of this.floorMeshes.values()) this.scene.remove(m.mesh);
    for (const f of this.flyMeshes) this.scene.remove(f.mesh);
    this.chars = []; this.itemMeshes.clear(); this.floorMeshes.clear(); this.flyMeshes = []; this.fires = new Map();
  }

  setLevel(lv, charIds) {
    this.clear();
    this.level = lv; this.W = lv.map[0].length; this.H = lv.map.length;
    this.kitchen = buildKitchen(this.scene, lv);
    const th = this.kitchen.theme;
    this.scene.background = new THREE.Color(th.sky);
    this.scene.fog = new THREE.Fog(th.fog, 30, 60);
    this.hemi.color.set(th.hemi[0]); this.hemi.groundColor.set(th.hemi[1]); this.hemi.intensity = th.hemi[2];
    this.sun.color.set(th.sun[0]); this.sun.intensity = th.sun[1];
    this.sun.position.set(this.W / 2 - 5, 14, this.H / 2 + 7); this.sun.target.position.set(this.W / 2, 0, this.H / 2);
    const sc = this.sun.shadow.camera; Object.assign(sc, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 40 }); sc.updateProjectionMatrix();
    // 夜市：加幾盞暖色點光（燈籠）
    if (this.lanternLights) for (const l of this.lanternLights) this.scene.remove(l);
    this.lanternLights = [];
    if (lv.theme === 'night') for (const x of [0.2, 0.5, 0.8]) { const l = new THREE.PointLight('#ffb36b', 7, 8, 1.5); l.position.set(this.W * x, 3.0, 1.6); this.scene.add(l); this.lanternLights.push(l); }
    this.chars = charIds.map((id, i) => { const c = new Character(id, i); this.scene.add(c.root); return c; });
    this.highlights = charIds.map((_, i) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.96), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.0, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.renderOrder = 2; this.scene.add(m); return m;
    });
    this.buildParade();
    this.fitCamera();
  }

  // 鏡頭：斜斜往下看整間廚房，角度固定。距離用二分搜尋找「放得進去的最近距離」，
  // 位置不動視角、只平移畫面（view offset）：上方留給點餐單，其餘空的地方用滿；
  // 廚房任何一格都不能被 HUD 蓋住（手機的觸控鈕、暫停鈕、單人換人提示：main.js 用 hudRects 給矩形）。
  // 12/22：原本鏡頭永遠對準畫面正中央，上面讓給點餐單以後下面空一大塊，手機橫拿角色只剩 37～39px。
  fitCamera() {
    const W = this.W, H = this.H, iw = innerWidth, ih = innerHeight;
    const pitch = ih <= 500 && iw > ih ? 0.78 : 0.8, cx = W / 2, cz = H / 2 + 0.05;
    const cam = this.camera.clone(); cam.clearViewOffset();
    // 要整個放進畫面的範圍：廚房四個角，含檯面與後排名牌的高度
    const hull = [];
    for (const x of [-0.2, W + 0.2]) for (const z of [-0.3, H + 0.2]) for (const y of [0, 1.3]) hull.push(new THREE.Vector3(x, y, z));
    // 不能被按鈕蓋到的點：每一格的四個角（地板與檯面兩個高度）
    const keep = [];
    for (let z = 0; z <= H; z++) for (let x = 0; x <= W; x++) keep.push(new THREE.Vector3(x, 0, z), new THREE.Vector3(x, COUNTER_H, z));
    // 上方留給點餐單（12/11 稽查 P1-05：原 0.45／0.52 留太多，廚房被縮太小）
    // 手機橫拿（矮於 500px）：點餐單是扁卡約 66px 高（含上邊距），依像素換算，免得卡片蓋到後排名牌
    const short = this.camera.aspect >= 1 && ih <= 500;
    const top = this.camera.aspect < 1 ? 0.5 : short ? Math.min(0.64, 1 - 2 * 78 / ih) : 0.64;
    const yTop = Math.max((1 - top) / 2 * ih, this.topPad || 0), mx = iw * 0.015, my = ih * 0.015, PAD = 6;
    // 按鈕的矩形先往外擴一點（留邊），存成 [左, 上, 右, 下]
    const rects = (this.hudRects ? this.hudRects() : []).filter((r) => r.bottom > yTop && r.width > 2).map((r) => [r.left - PAD, r.top - PAD, r.right + PAD, r.bottom + PAD]);
    const v = new THREE.Vector3();
    const px = (p) => { v.copy(p).project(cam); return [(v.x + 1) / 2 * iw, (1 - v.y) / 2 * ih]; };
    const P = new Float32Array(keep.length * 2); // keep 每個點在畫面上的位置（x, y 交錯）；每個距離重算一次
    const clamp = (a, lo, hi) => Math.max(lo, Math.min(hi, a));
    // 這個距離放不放得進去；放得進去就回傳畫面要平移多少（最接近「左右置中、上下在可用範圍正中間」的位置）
    const place = (d) => {
      cam.position.set(cx, Math.sin(pitch) * d, cz + Math.cos(pitch) * d); cam.lookAt(cx, 0.3, cz); cam.updateMatrixWorld();
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const p of hull) { const [x, y] = px(p); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      const sxA = mx - x0, sxB = iw - mx - x1, syA = yTop - y0, syB = ih - my - y1;
      if (sxA > sxB || syA > syB) return null;
      const wantX = clamp(0, sxA, sxB), wantY = (syA + syB) / 2;
      if (!rects.length) return { sx: wantX, sy: wantY };
      for (let i = 0; i < keep.length; i++) { const [x, y] = px(keep[i]); P[i * 2] = x; P[i * 2 + 1] = y; }
      // 先看按鈕有沒有碰到廚房的外框，有碰到才逐點比（大部分位置按鈕都在廚房外面，不用比）
      const hit = (sx, sy) => {
        for (const [l, t, r, b] of rects) {
          if (x1 + sx <= l || x0 + sx >= r || y1 + sy <= t || y0 + sy >= b) continue;
          for (let i = 0; i < P.length; i += 2) { const x = P[i] + sx, y = P[i + 1] + sy; if (x > l && x < r && y > t && y < b) return true; }
        }
        return false;
      };
      // 候選位置由近到遠試，第一個沒被蓋到的就是它
      const N = 10, cands = [[wantX, wantY]];
      for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) cands.push([sxA + (sxB - sxA) * i / N, syA + (syB - syA) * j / N]);
      const far = ([sx, sy]) => (sx - wantX) ** 2 + (sy - wantY) ** 2;
      cands.sort((a, b) => far(a) - far(b));
      for (const [sx, sy] of cands) if (!hit(sx, sy)) return { sx, sy };
      return null;
    };
    let lo = 4, hi = 120, at = place(hi); // 120：手機直拿、17 格寬的關卡要退到 90 以上才放得進去（原本上限 80，左右各被切掉一點）
    if (!at) { rects.length = 0; at = place(hi) || { sx: 0, sy: 0 }; } // 按鈕把畫面佔滿、怎麼放都會被蓋到：當作沒有按鈕，照舊置中
    for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2, r = place(m); if (r) { hi = m; at = r; } else lo = m; }
    this.camBase = { d: hi, pitch, cx, cz };
    this.camera.setViewOffset(iw, ih, -at.sx, -at.sy, iw, ih);
    // 霧跟著鏡頭距離走（直式手機鏡頭很遠，不能被霧吃掉）
    if (this.scene.fog) { this.scene.fog.near = hi * 1.4; this.scene.fog.far = hi * 2.6; }
  }

  placeCamera(dt) {
    const b = this.camBase; if (!b) return;
    this.zoom.step(dt); this.shake.step(dt);
    const d = b.d * this.zoom.value;
    const s = this.shake.value;
    this.camera.position.set(b.cx + Math.sin(this.t * 47) * s * 0.06, Math.sin(b.pitch) * d + Math.cos(this.t * 53) * s * 0.05, b.cz + Math.cos(b.pitch) * d);
    this.camera.lookAt(b.cx, 0.3, b.cz);
  }

  // 世界座標 → 螢幕像素
  project(x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, vis: v.z < 1 };
  }

  buildParade() {
    this.parade = null;
    if (!this.level.parade) return;
    const row = this.level.map.findIndex((r) => r.includes('='));
    if (row < 0) return;
    const g = new THREE.Group(); this.scene.add(g); g.visible = false;
    const colors = ['#e8574a', '#f2c14e', '#e8574a', '#f08a7e', '#f2c14e', '#e8574a'];
    const floats = [];
    for (let i = 0; i < 6; i++) {
      const f = new THREE.Group();
      const lan = new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 14), toon(colors[i], {}, 0.4)); lan.scale.set(1, 1.2, 1); lan.position.y = 1.0; addOutline(lan, 0.9);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 14), toon('#3b2f2f')); cap.position.y = 1.42;
      const cap2 = cap.clone(); cap2.position.y = 0.6;
      const glow = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshBasicMaterial({ color: '#fff3c4' })); glow.position.y = 1.0;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.6, 6), toon('#8a5a3a')); pole.position.y = 0.3;
      f.add(lan, cap, cap2, glow, pole); g.add(f); floats.push(f);
    }
    this.parade = { g, floats, row, x: -3 };
    // 警示：大街兩邊的小三角旗
    this.paradeWarn = [];
    for (let x = 0; x < this.W; x++) if (this.level.map[row][x] === '=') {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshBasicMaterial({ color: '#ffcf5a', transparent: true, opacity: 0, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.position.set(x + 0.5, 0.015, row + 0.5); this.scene.add(m); this.paradeWarn.push(m);
    }
  }

  cellPos(i) { return { x: i % this.W + 0.5, z: Math.floor(i / this.W) + 0.5 }; }

  // ---------- 每幀 ----------
  update(S, dt, localSlots = []) {
    this.t += dt;
    const k = this.kitchen;
    // 輸送帶帶面：一格一格往前（每步前半段緩動推進、後半段停住），跟東西的節奏一樣
    { const step = this.beltStep || 0.9, ph = this.t / step, f = ph - Math.floor(ph); beltTexture().offset.y = -(Math.floor(ph) + Ease.inOutCubic(f / 0.5)); }
    const camYaw = 0;
    Character.camera = this.camera;
    // 角色
    S.p.forEach((p, i) => {
      const c = this.chars[i]; if (!c) return;
      const held = decodeItem(p[5]);
      const key = itemKey(held);
      if (key !== c.heldKey) { const hm = held ? buildItem(held) : null; if (hm) hm.scale.setScalar(ITEM_SCALE); c.setHeld(hm, key); }
      c.update(p, dt, this.t, camYaw);
      // 走路揚起灰
      const sp = Math.hypot(p[2], p[3]);
      if (sp > 2.5 && Math.random() < dt * 6) this.fx.dust(p[0], p[1], 0.5);
      if (p[8] && Math.random() < dt * 30) this.fx.dust(p[0], p[1], 1);
    });
    // 檯面上的東西、站台狀態
    const seen = new Set();
    const cellState = new Map(S.c.map((c) => [c[0], c]));
    k.stations.forEach((st, i) => {
      if (!st) return;
      const cs = cellState.get(i);
      const it = cs ? decodeItem(cs[1]) : null;
      const pos = this.cellPos(i);
      if (st.type === 'counter' || st.type === 'knead' || st.type === 'belt') {
        const key = itemKey(it);
        const cur = this.itemMeshes.get(i);
        if ((cur ? cur.key : '') !== key) {
          if (cur) cur.mesh.parent.remove(cur.mesh);
          if (it) {
            const m = new THREE.Group(); const inner = buildItem(it); inner.scale.setScalar(ITEM_SCALE); m.add(inner); m.position.set(pos.x, COUNTER_H, pos.z); this.scene.add(m);
            const sp = new Spring(0.5, 520, 14); sp.target = 1; sp.kick(5);
            // 輸送帶送來的：從上一格滑過來（緩動），不要原地冒出來
            const from = this.beltFrom && this.beltFrom.get(i);
            let slide = null;
            if (from && this.t - from.t < 0.25) { slide = { x0: from.x, z0: from.z, x1: pos.x, z1: pos.z, t: 0 }; m.position.set(from.x, COUNTER_H, from.z); sp.value = 1; sp.velocity = 0; }
            this.itemMeshes.set(i, { mesh: m, key, sp, slide });
          } else this.itemMeshes.delete(i);
        }
        const im = this.itemMeshes.get(i);
        if (im) {
          im.sp.step(dt); im.mesh.scale.set(im.sp.value, 2 - im.sp.value, im.sp.value);
          if (im.slide) {
            const sl = im.slide; sl.t += dt / 0.32; const e = Ease.inOutCubic(sl.t);
            im.mesh.position.set(sl.x0 + (sl.x1 - sl.x0) * e, COUNTER_H + Math.sin(Math.min(1, sl.t) * Math.PI) * 0.06, sl.z0 + (sl.z1 - sl.z0) * e);
            if (sl.t >= 1) im.slide = null;
          }
        }
        if (st.type === 'knead' && st.parts.pin) {
          const prog = cs ? cs[2] : 0;
          st.parts.pin.position.z = 0.28 - (prog > 0 ? Math.abs(Math.sin(this.t * 10)) * 0.4 : 0);
          if (im && it && it.k === 'flour' && prog > 0) im.mesh.scale.set(1 + prog * 0.3, 1 - prog * 0.35, 1 + prog * 0.3);
        }
      }
      if (st.type === 'oven') {
        const ovenIt = cs ? decodeItem(cs[4]) : null, ovenT = cs ? cs[5] : 0;
        const baking = !!ovenIt && ovenIt.k !== 'burnt';
        const glow = baking ? 0.6 + Math.sin(this.t * 6) * 0.1 : 0;
        const col = new THREE.Color('#4a2a22').lerp(new THREE.Color(ovenT > 7 ? '#ff6a2a' : '#ffb347'), glow);
        if (ovenIt && ovenIt.k === 'burnt') col.set('#2a1c18');
        st.parts.win.color.copy(col);
        // 烤好：冒蒸氣；快焦：冒黑煙、烤箱抖
        if (baking && ovenT > 7 && Math.random() < dt * 4) this.fx.steam(pos.x, 1.3, pos.z - 0.1);
        if (ovenIt && (ovenT > 11.5 || ovenIt.k === 'burnt') && Math.random() < dt * 6) this.fx.smoke(pos.x + 0.2, 1.4, pos.z - 0.2);
        const jitter = ovenT > 11.5 && baking ? Math.sin(this.t * 60) * 0.02 : 0;
        st.parts.dome.position.x = jitter;
      }
      if (st.type === 'plates') this.stackPlates(st.parts.stack, cs ? cs[6] : 0, false);
      if (st.type === 'sink') { this.stackPlates(st.parts.stack, cs ? cs[7] : 0, true); this.stackPlates(st.parts.clean, cs ? cs[8] : 0, false); }
      if (st.type === 'return') this.stackPlates(st.parts.stack, cs ? cs[7] : 0, true);
      if (st.type === 'crate' && st.parts.box) { const f = cs ? cs[0] : 0; st.parts.box.scale.y = 1; }
      // 火
      const fire = cs ? cs[3] : 0;
      if (fire > 0) {
        seen.add(i);
        const top = st.type === 'oven' ? 1.15 : st.type === 'trash' ? 0.9 : COUNTER_H;
        if (Math.random() < dt * (14 + fire * 20)) this.fx.flame(pos.x, top, pos.z, 0.7 + fire * 0.6);
        if (Math.random() < dt * 3) this.fx.smoke(pos.x, top + 0.6, pos.z);
      }
    });
    // 地上的東西
    const floorNow = new Map(S.f.map(([i, v]) => [i, decodeItem(v)]));
    for (const [i, m] of [...this.floorMeshes]) if (!floorNow.has(i) || m.key !== itemKey(floorNow.get(i))) { this.scene.remove(m.mesh); this.floorMeshes.delete(i); }
    for (const [i, it] of floorNow) if (!this.floorMeshes.has(i)) { const m = buildItem(it); m.scale.setScalar(ITEM_SCALE); const p = this.cellPos(i); m.position.set(p.x, 0.01, p.z); this.scene.add(m); this.floorMeshes.set(i, { mesh: m, key: itemKey(it) }); }
    // 飛行中的東西（拋物線）
    while (this.flyMeshes.length > S.y.length) this.scene.remove(this.flyMeshes.pop().mesh);
    S.y.forEach((f, j) => {
      const key = f[3];
      if (!this.flyMeshes[j] || this.flyMeshes[j].key !== key) { if (this.flyMeshes[j]) this.scene.remove(this.flyMeshes[j].mesh); const m = buildItem(decodeItem(key)); m.scale.setScalar(ITEM_SCALE); this.scene.add(m); this.flyMeshes[j] = { mesh: m, key }; }
      const m = this.flyMeshes[j].mesh; m.position.set(f[0], 0.7 + f[2] * 1.4, f[1]); m.rotation.y += dt * 12; m.rotation.x = Math.sin(this.t * 10) * 0.3;
    });
    // 遊行
    if (this.parade) {
      const on = S.pr === 1, warn = S.pr === 2;
      for (const w of this.paradeWarn) w.material.opacity = warn ? 0.35 + Math.sin(this.t * 14) * 0.25 : on ? 0.12 : 0;
      if (on && !this.parade.g.visible) { this.parade.g.visible = true; this.parade.x = -4; }
      if (this.parade.g.visible) {
        this.parade.x += dt * 2.6;
        this.parade.floats.forEach((f, i) => { f.position.set(this.parade.x - i * 1.3, Math.abs(Math.sin(this.t * 5 + i)) * 0.12, this.parade.row + 0.5); f.rotation.z = Math.sin(this.t * 3 + i) * 0.1; f.visible = f.position.x > -1.4 && f.position.x < this.W + 1.4; });
        if (!on && this.parade.x - 6 * 1.3 > this.W + 2) this.parade.g.visible = false;
        if (on && this.parade.x - 6 * 1.3 > this.W + 1) this.parade.x = -1; // 遊行還沒結束：隊伍接著來
      }
    }
    // 招牌正對鏡頭（12/30：以前只轉水平，左右兩邊的字看起來是斜的）；店名招牌釘在牆上，不轉
    if (k.boards) for (const b of k.boards) { b.parent.getWorldQuaternion(this.tmpQ); b.quaternion.copy(this.tmpQ.invert()); if (!b.userData.flat) b.quaternion.multiply(this.camera.quaternion); }
    // 燈籠晃
    if (k.lamps) k.lamps.forEach((l, i) => { l.rotation.z = Math.sin(this.t * 1.6 + i) * 0.06; });
    // 目標格子的亮框
    if (this.highlights) S.p.forEach((p, i) => {
      const h = this.highlights[i]; if (!h) return;
      if (!localSlots.includes(i)) { h.material.opacity = 0; return; }
      const tc = this.targetCell(p, S);
      if (!tc) { h.material.opacity = 0; return; }
      h.position.set(tc.x + 0.5, tc.h + 0.012, tc.y + 0.5);
      h.material.color.set(['#ff7a6b', '#4fb3ff', '#5ccf8e', '#ffc94d'][i % 4]);
      h.material.opacity = 0.32 + Math.sin(this.t * 6) * 0.08;
    });
    this.fx.update(dt, this.camera);
    this.placeCamera(dt);
    if (this.quality && this.quality.every > 1 && (this.qFrame = (this.qFrame || 0) + 1) % this.quality.every === 0) this.renderer.shadowMap.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);
    this.drawCalls = this.renderer.info.render.calls; this.tris = this.renderer.info.render.triangles;
  }

  stackPlates(group, n, dirty) {
    const key = (dirty ? 'd' : 'c') + n;
    if (group.userData.key === key) return;
    group.userData.key = key;
    group.clear();
    for (let i = 0; i < Math.min(n, 6); i++) { const m = buildItem({ k: 'plate', c: [], dirty, n: 1 }); m.position.y = i * 0.065; m.rotation.y = i * 0.7; group.add(m); }
  }

  // 跟規則一樣的「面前格子」（畫亮框用）
  targetCell(p, S) {
    const map = this.level.map, W = this.W;
    const [x, y, , , face] = p;
    const fx = Math.cos(face), fy = Math.sin(face), R = this.reach || 0.92;
    const solid = (ch) => ch && ch !== '.' && ch !== '=' && ch !== ' ' && ch !== '|';
    const floorHas = (cx, cy) => S.f.some(([i]) => i === cy * W + cx);
    const at = (dx, dy) => { const cx = Math.floor(x + dx), cy = Math.floor(y + dy); return { cx, cy, ch: map[cy] && map[cy][cx] }; };
    const a = at(fx * R, fy * R);
    if (solid(a.ch)) return { x: a.cx, y: a.cy, h: a.ch === 'O' ? 1.2 : a.ch === 'T' ? 0.8 : COUNTER_H };
    if (a.ch && floorHas(a.cx, a.cy)) return { x: a.cx, y: a.cy, h: 0 };
    for (const ang of [0.6, -0.6]) {
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const b = at((fx * ca - fy * sa) * R, (fx * sa + fy * ca) * R);
      if (solid(b.ch)) return { x: b.cx, y: b.cy, h: b.ch === 'O' ? 1.2 : b.ch === 'T' ? 0.8 : COUNTER_H };
    }
    return null;
  }

  // 事件 → 特效、鏡頭
  playEvents(events, S) {
    for (const e of events) {
      const cpos = e.x !== undefined ? { x: e.x + 0.5, z: e.y + 0.5 } : null;
      const pl = e.p !== undefined && S.p[e.p] ? { x: S.p[e.p][0], z: S.p[e.p][1] } : null;
      switch (e.t) {
        case 'knead': this.fx.flour(cpos.x, COUNTER_H + 0.2, cpos.z); break;
        case 'kneaded': this.fx.puff(cpos.x, COUNTER_H + 0.2, cpos.z, { n: 10, power: 1.2 }); break;
        case 'wash': this.fx.bubbles(cpos.x, COUNTER_H + 0.2, cpos.z); break;
        case 'washed': this.fx.sparkle(cpos.x, COUNTER_H + 0.4, cpos.z, '#bfe9ff', 6); break;
        case 'baked': this.fx.sparkle(cpos.x, 1.3, cpos.z, '#ffd84d', 6); break;
        case 'burnt': this.shake.kick(4); break;
        case 'fire': this.shake.kick(8); this.fx.puff(cpos.x, 1.0, cpos.z, { color: '#ff8a3d', n: 8, power: 1.3 }); break;
        case 'sand': this.fx.sand(cpos.x, 1.1, cpos.z); break;
        case 'fireOut': this.fx.puff(cpos.x, 1.0, cpos.z, { color: '#f1d9a6', n: 12, power: 1.4 }); break;
        case 'served': this.fx.sparkle(cpos.x, 1.3, cpos.z, '#ffd84d', 12); if (this.chars[e.p]) this.chars[e.p].cheer('Jump'); break;
        case 'bump': if (pl) { this.fx.dizzy(this.chars[e.p].root, 0.7); this.fx.puff(pl.x, 0.5, pl.z, { color: '#ffffff', n: 6 }); this.shake.kick(5); } break;
        case 'thud': if (pl) this.fx.dust(pl.x, pl.z, 1.4); break;
        case 'dash': if (pl) this.fx.dust(pl.x, pl.z, 1.2); break;
        case 'land': if (cpos) this.fx.dust(cpos.x, cpos.z, 0.8); break;
        case 'catch': if (pl) this.fx.sparkle(pl.x, 1.0, pl.z, '#ffffff', 5); break;
        case 'belt': {
          // 從哪一格來：找指向這格的輸送帶鄰格
          const d = { '>': [1, 0], '<': [-1, 0], '^': [0, -1], 'v': [0, 1] }; (this.beltFrom ||= new Map());
          let src = null;
          for (const [ch, [dx, dy]] of Object.entries(d)) { const ux = e.x - dx, uy = e.y - dy; const row = this.level.map[uy]; if (row && row[ux] === ch) src = { x: ux + 0.5, z: uy + 0.5 }; }
          if (src) this.beltFrom.set(e.y * this.W + e.x, { ...src, t: this.t }); break; }
        case 'trash': this.fx.puff(cpos.x, 0.9, cpos.z, { color: '#cfe6c9', n: 6 }); break;
      }
    }
  }
}
