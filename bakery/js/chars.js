// 角色：沙沙 2026-12-30 起也用會動的綁骨 3D（老闆同意）；模型讀不到時才退回「預先拍好的 3D」16 方向圖集；
// 朋友用定案的 Tripo 綁骨 3D（跟小鎮同一套模型與外框；呼嚕、石石、呱滴、嘎嘎、噹噹 12/30 換成重做版，會走路、跳、揮手；models/<id>.glb，copy_assets.py 產生）；
// 模型讀不到時才退回 2.5D 紙偶（原立繪整張，不分件），遊戲照常
// 動作一律用彈簧／緩動：走路彈跳＋左右搖擺、轉身彈簧、衝刺拉長、被撞轉圈圈、揉麵上下壓、拿東西 Q 彈
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { toonifyGLB, toon, INK } from './toon.js';
import { Spring } from './feel.js';
import { Friend3D, loadFriendGLB } from './friends3d.js';
import { pickAnim } from './anim_rules.js';

export const ROSTER = [
  { id: 'sasa', name: '沙沙', rig: 1.5, hold: [0.5, 0.56], dirs: { src: 'models/sasa_dirs.webp', n: 16, cols: 4, size: 1.774, anchor: 0.8356,
    // 每格最低的不透明像素（從上緣算）：20 度俯角拍的前腳尖畫在 anchor 下面，直立板子會插進地板 → 換格時抬到最低點貼地（老闆 12/11）
    bottoms: [0.8906, 0.9089, 0.9167, 0.9167, 0.9062, 0.888, 0.8698, 0.875, 0.8854, 0.8828, 0.8724, 0.8698, 0.888, 0.8984, 0.9036, 0.901] }, art: 'art/sasa.webp', color: '#f08a7e' },
  // rig＝身高（世界單位，沙沙約 1.4；跟小鎮同比例 ×0.66：再矮會被前排櫃檯擋住，小鎮 data/town.json）
  { id: 'mimi', name: '米米', art: 'art/mimi.webp', color: '#f2b84b', rig: 1.25 },
  { id: 'guadi', name: '呱滴', art: 'art/guadi.webp', color: '#6cc08b', rig: 1.31 },
  { id: 'shaishai', name: '曬曬', art: 'art/shaishai.webp', color: '#e9a25f', rig: 1.43 },
  { id: 'hulu', name: '呼嚕', art: 'art/hulu.webp', color: '#7d6b5d', rig: 1.55 },
  { id: 'gaga', name: '嘎嘎', art: 'art/gaga.webp', color: '#4f8fd6', rig: 1.37, hold: [0.48, 0.4] },
  { id: 'shishi', name: '石石', art: 'art/shishi.webp', color: '#c8a26b', rig: 1.43, hold: [0.48, 0.4] },
  { id: 'dangdang', name: '噹噹', art: 'art/dangdang.webp', color: '#5b5b6b', rig: 1.43, hold: [0.48, 0.4] },
  { id: 'lili', name: '栗栗', art: 'art/lili.webp', color: '#b07a4f', rig: 1.31 },
  { id: 'mianmian', name: '棉棉', art: 'art/mianmian.webp', color: '#9ec9ef', rig: 1.43 },
];
export const PLAYER_COLORS = ['#ff7a6b', '#4fb3ff', '#5ccf8e', '#ffc94d'];
const HEIGHT = 1.3;
const BODY = 0.94; // 整隻縮一點：站在檯子前面時，頭不會蓋住檯子上的東西（老闆 12/30 試玩）

// 試玩頁不能放 .glb，所以模型存成 base64 文字檔（.glb.txt），讀進來再解回二進位
async function loadModel(loader, url) {
  const txt = await (await fetch(url)).text();
  const bin = Uint8Array.from(atob(txt.trim()), (c) => c.charCodeAt(0));
  return loader.parseAsync(bin.buffer, '');
}
const cache = { glb: new Map(), tex: new Map(), dirs: new Map(), rig: new Map() };
export async function preloadChars(ids, onProgress) {
  const loader = new GLTFLoader();
  const tl = new THREE.TextureLoader();
  let done = 0; const all = [];
  for (const id of ids) {
    const r = ROSTER.find((x) => x.id === id); if (!r) continue;
    if (r.model && !cache.glb.has(id)) all.push(loadModel(loader, r.model).then((g) => cache.glb.set(id, g.scene)).catch(() => {}).finally(() => onProgress && onProgress(++done / all.length)));
    const loadDirs = () => tl.loadAsync(r.dirs.src).then((t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; cache.dirs.set(id, t); });
    if (r.rig && !cache.rig.has(id)) all.push(loadFriendGLB(id, 'models').then((g) => cache.rig.set(id, g)).catch(() => (r.dirs ? loadDirs() : null)).catch(() => {}).finally(() => onProgress && onProgress(++done / all.length)));
    if (r.dirs && !r.rig && !cache.dirs.has(id)) all.push(loadDirs().catch(() => {}).finally(() => onProgress && onProgress(++done / all.length)));
    if (!cache.tex.has(id)) all.push(tl.loadAsync(r.art).then((t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; cache.tex.set(id, t); }).catch(() => {}).finally(() => onProgress && onProgress(++done / all.length)));
  }
  await Promise.all(all);
}
export const charTexture = (id) => cache.tex.get(id);
export const has3D = (id) => cache.glb.has(id) || cache.dirs.has(id) || cache.rig.has(id);

// 鬍鬚：細細的深色線（沙沙的 3D 模型減面後鬍鬚會不見，在這裡補畫）
function addWhiskers(model) {
  const eyes = [];
  model.traverse((o) => { if (o.isMesh && o.material && o.material.isMeshBasicMaterial && o.material.color.getHex() !== 0xffffff && o.material.color.getHex() !== INK.getHex()) { const b = new THREE.Box3().setFromObject(o); if (b.max.x - b.min.x > 0.3) eyes.push(b.getCenter(new THREE.Vector3())); } });
  if (eyes.length < 2) return;
  eyes.sort((a, b) => a.x - b.x);
  const L = eyes[0], R = eyes[eyes.length - 1];
  const cx = (L.x + R.x) / 2, y = (L.y + R.y) / 2 - 0.5, z = Math.max(L.z, R.z) + 0.05;
  const mat = new THREE.MeshBasicMaterial({ color: INK });
  const g = new THREE.CylinderGeometry(0.022, 0.012, 1.0, 5);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const w = new THREE.Mesh(g, mat);
    const ang = (i - 1) * 0.22;
    w.position.set(cx + s * (0.9 + 0.45), y + 0.02 - i * 0.07 + Math.sin(ang) * 0.4 * 0, z - 0.25);
    w.rotation.z = Math.PI / 2 + s * ang * -1;
    w.rotation.y = -s * 0.35;
    model.add(w);
  }
}

export class Character {
  constructor(id, slot) {
    this.id = id; this.slot = slot;
    this.root = new THREE.Group();     // 位置（腳底）
    this.yawG = new THREE.Group();     // 轉向
    this.body = new THREE.Group();     // 壓扁拉長、搖擺
    this.root.add(this.yawG); this.yawG.add(this.body);
    this.yaw = new Spring(0, 260, 22);
    this.squash = new Spring(1, 420, 14);
    this.tilt = new Spring(0, 200, 16);
    this.lean = new Spring(0, 220, 18);
    this.spin = 0; this.walkPhase = 0; this.heldMesh = null; this.heldKey = '';
    this.holdPop = new Spring(1, 500, 13);
    const r = ROSTER.find((x) => x.id === id);
    this.is3D = cache.glb.has(id) && !cache.dirs.has(id);
    this.rig = cache.rig.has(id) && !cache.dirs.has(id) ? new Friend3D(cache.rig.get(id), { height: r.rig }) : null;
    if (this.rig) {
      // 綁骨 3D 朋友：模型面向 +z，跟著 yawG 轉；身體的壓扁拉長、搖擺照舊疊在骨架動作上
      this.body.add(this.rig.root);
      [this.handY, this.handZ] = r.hold || [r.rig * 0.42, 0.34]; // hold：[高度, 前後]。肚子圓的要拿前面一點才不會陷進去，頭大身體短的要拿低一點才不會遮住嘴
      this.top = Math.max(1.42, r.rig + 0.12); // 名牌高度：比頭高一點
    } else if (cache.dirs.has(id)) {
      // 預先拍好的 3D：16 個方向的圖集，永遠正對鏡頭，依角色朝向換格
      const D = r.dirs; this.dirs = D;
      const tex = cache.dirs.get(id).clone(); tex.needsUpdate = true;
      tex.repeat.set(1 / D.cols, 1 / Math.ceil(D.n / D.cols));
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide });
      const geo = new THREE.PlaneGeometry(D.size, D.size); geo.translate(0, D.size * (D.anchor - 0.5), 0); // 腳底對齊原點
      const sp = new THREE.Mesh(geo, mat);
      sp.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.4 });
      sp.castShadow = true;
      this.sprite = sp; this.spriteTex = tex; this.frame = -1;
      this.body.add(sp);
      this.handY = 0.5; this.handZ = 0.3;
    } else if (this.is3D) {
      const m = cache.glb.get(id).clone(true);
      toonifyGLB(m, 0.9);
      addWhiskers(m);
      const box = new THREE.Box3().setFromObject(m);
      const s = HEIGHT / (box.max.y - box.min.y);
      m.scale.setScalar(s); m.position.y = -box.min.y * s;
      this.body.add(m);
      this.handY = 0.5; this.handZ = 0.42;
    } else {
      // 紙偶：原立繪整張，永遠面向鏡頭，左右翻面表示方向
      const tex = cache.tex.get(id);
      const asp = tex ? tex.image.width / tex.image.height : 0.8;
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide });
      const h = HEIGHT * 1.12;
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(h * asp, h), mat);
      plane.position.y = h / 2;
      plane.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.35 });
      plane.castShadow = true;
      this.paper = plane; this.paperFlip = new Spring(1, 300, 20);
      this.body.add(plane);
      this.handY = 0.46; this.handZ = 0.25;
    }
    this.yawG.scale.setScalar(BODY); this.top = (this.top || 1.42) * BODY + 0.06;
    // 腳下的玩家色圈
    const ringMat = new THREE.MeshBasicMaterial({ color: PLAYER_COLORS[slot % 4], transparent: true, opacity: 0.9, depthWrite: false });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.495, 36), ringMat); this.ring.rotation.x = -Math.PI / 2; this.ring.position.y = 0.012;
    // 外面再包一圈米白：深色地板、深色角色（呼嚕）也看得出站在哪
    this.ring.add(new THREE.Mesh(new THREE.RingGeometry(0.495, 0.55, 36), new THREE.MeshBasicMaterial({ color: '#fff4db', transparent: true, opacity: 0.85, depthWrite: false })));
    // 被前排檯子擋住的那一段，用淡淡的圈畫在檯子上：看得出自己站在哪、離檯子多遠（stencil 0＝不畫在角色身上）
    const ghost = new THREE.Mesh(new THREE.RingGeometry(0.40, 0.52, 36), new THREE.MeshBasicMaterial({ color: PLAYER_COLORS[slot % 4], transparent: true, opacity: 0.38, depthWrite: false, depthFunc: THREE.GreaterDepth, stencilWrite: true, stencilRef: 0, stencilFunc: THREE.EqualStencilFunc }));
    ghost.renderOrder = 3; this.ring.add(ghost);
    const arrow = new THREE.Mesh(new THREE.CircleGeometry(0.09, 3), ringMat); arrow.rotation.x = -Math.PI / 2; arrow.position.set(0, 0.013, 0.5); arrow.rotation.z = Math.PI / 2;
    this.arrowG = new THREE.Group(); this.arrowG.add(arrow);
    this.root.add(this.ring, this.arrowG);
    this.hand = new THREE.Group(); this.hand.position.set(0, this.handY, this.handZ); this.body.add(this.hand);
    this.name = r ? r.name : id;
  }

  // 出餐成功跳一下、過關揮手（只有綁骨 3D 有動作；其他角色用身體彈一下）
  cheer(kind = 'Jump') {
    if (this.rig) this.rig.play(kind, 0.08, true);
    else { this.squash.value = 0.8; this.squash.kick && this.squash.kick(4); }
  }

  setHeld(mesh, key) {
    if (key === this.heldKey) return;
    if (this.heldMesh) this.hand.remove(this.heldMesh);
    this.heldMesh = mesh; this.heldKey = key;
    if (mesh) { this.hand.add(mesh); this.holdPop.value = 0.4; this.holdPop.kick(6); }
    this.squash.value = key ? 0.86 : 1.08; // 拿起／放下時身體一縮一彈
  }

  // p：快照裡的玩家 [x, y, vx, vy, face, held, act, stun, dash]；camYaw：鏡頭水平角
  update(p, dt, t, camYaw) {
    const [x, y, vx, vy, face, , act, stun, dash] = p;
    this.root.position.set(x, 0, y);
    const sp = Math.hypot(vx, vy);
    // 轉向：取最短的角度差
    const target = Math.atan2(Math.cos(face), Math.sin(face));
    let d = target - this.yaw.target; d = Math.atan2(Math.sin(d), Math.cos(d)); this.yaw.target += d;
    this.yaw.step(dt);
    this.arrowG.rotation.y = this.yaw.value;
    // 走路：彈跳＋左右搖擺（不是線性：abs(sin) 會在落地時有個頓點）
    if (sp > 0.3) this.walkPhase += dt * (6 + sp * 1.6);
    const moving = Math.min(1, sp / 3);
    const bounce = this.rig ? 0 : Math.abs(Math.sin(this.walkPhase)) * 0.09 * moving; // 綁骨的走路動作自己會跳
    this.tilt.target = Math.sin(this.walkPhase) * 0.12 * moving;
    this.lean.target = Math.min(0.22, sp * 0.035) + (dash ? 0.25 : 0);
    // 動作
    let workBob = 0;
    if (act === 'k') workBob = Math.abs(Math.sin(t * 16)) * 0.08;        // 揉麵：上下壓
    if (act === 'w') this.tilt.target = Math.sin(t * 18) * 0.12;          // 洗盤子：左右搓
    if (act === 's') this.tilt.target = Math.sin(t * 24) * 0.18;          // 撒沙
    if (dash) this.squash.target = 1.12; else this.squash.target = 1 - workBob;
    if (stun > 0) this.spin += dt * 18; else this.spin *= Math.pow(0.001, dt);
    this.squash.step(dt); this.tilt.step(dt); this.lean.step(dt); this.holdPop.step(dt);
    const sq = this.squash.value;
    this.body.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
    this.body.position.y = bounce;
    if (this.sprite) {
      // 換格：鏡頭固定從 +z 方向看，朝向鏡頭＝第 0 格，逆時針每格 22.5 度
      const D = this.dirs, a = this.yaw.value + this.spin;
      const idx = ((Math.round(-a / (Math.PI * 2 / D.n)) % D.n) + D.n) % D.n;
      if (idx !== this.frame) {
        this.frame = idx;
        const rows = Math.ceil(D.n / D.cols);
        this.spriteTex.offset.set((idx % D.cols) / D.cols, 1 - (Math.floor(idx / D.cols) + 1) / rows);
        if (D.bottoms) this.sprite.position.y = Math.max(0, D.bottoms[idx] - D.anchor - 0.005) * D.size; // 腳尖不插進地板
      }
      this.yawG.rotation.y = 0;
      this.body.rotation.set(0, 0, this.tilt.value * 0.6);
      // 直立面向鏡頭（不往後倒，才不會插進後面的櫃檯）；鏡頭從上往下看會把直立的板子壓扁，所以高度補回 1/cos(俯角)
      if (Character.camera) {
        const dir = Character.camera.getWorldDirection(new THREE.Vector3());
        const pitch = Math.asin(Math.min(0.95, -dir.y));
        this.sprite.rotation.set(0, Math.atan2(-dir.x, -dir.z), 0);
        this.sprite.scale.set(1, 1 / Math.cos(pitch), 1);
      }
      this.hand.position.set(Math.cos(face) * 0.3, this.handY, Math.sin(face) * 0.3 + 0.05);
    } else if (this.rig) {
      this.yawG.rotation.y = this.yaw.value + this.spin;
      this.body.rotation.set(this.lean.value * 0.5, 0, this.tilt.value * 0.35);
      const a = pickAnim(sp, !!dash, this.rig.busy);
      if (a.name) this.rig.play(a.name, 0.15);
      this.rig.setWalkRate(a.rate);
      this.rig.update(dt);
    } else if (this.is3D) {
      this.yawG.rotation.y = this.yaw.value + this.spin;
      this.body.rotation.set(this.lean.value, 0, this.tilt.value);
    } else {
      // 紙偶：整張面向鏡頭；往左走就翻面（彈簧翻轉，像紙片轉身）
      this.yawG.rotation.y = camYaw + this.spin;
      const fx = Math.cos(face);
      if (Math.abs(fx) > 0.25) this.paperFlip.target = fx < 0 ? 1 : -1;
      this.paperFlip.step(dt);
      this.paper.scale.x = this.paperFlip.value;
      this.body.rotation.set(0, 0, this.tilt.value * 0.8);
      // 拿著的東西：放在面向那一側的前面
      this.hand.position.set(Math.cos(face) * 0.28, this.handY, 0.25 + Math.max(0, Math.sin(face)) * 0.05);
    }
    this.hand.scale.setScalar(this.holdPop.value);
    this.ring.material.opacity = 0.75 + Math.sin(t * 4) * 0.15;
  }
}
