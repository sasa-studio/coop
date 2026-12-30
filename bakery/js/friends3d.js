// （跟小鎮 town3d-web/js/friends3d.js 同一份，只差外框後推 uPush、名單與 MODEL_VER；改一邊要同步另一邊）
// 3D 朋友（綁好骨的 GLB，tools/blender/rig_friend.py 產生）：卡通三階光影＋會跟著骨架動的外框＋動作切換
// 動作：Idle（待機呼吸）、Walk（搖擺小跳步；呱滴是青蛙跳）、Jump（預備壓扁→拉長→落地壓扁回彈）、Wave（揮手）
// 骨頭名稱跟密室人型骨架同一套（Hips/Spine/Chest/Neck/Head/Left*/Right*），另有 Root、Tail*、*Ear。
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { toon, INK } from './toon.js';

export const FRIENDS = [
  { id: 'hulu', name: '呼嚕' }, { id: 'gaga', name: '嘎嘎' }, { id: 'guadi', name: '呱滴' },
  { id: 'mimi', name: '米米' }, { id: 'shaishai', name: '曬曬' }, { id: 'shishi', name: '石石' },
  { id: 'dangdang', name: '噹噹' }, { id: 'lili', name: '栗栗' }, { id: 'mianmian', name: '棉棉' },
];

// 外框（會蒙皮）：背面沿法線推、螢幕像素固定粗細，跟 toon.js 的外框同一支筆，只是多了骨架變形
// uPush：外框殼往鏡頭反方向推（世界單位）。Tripo 模型細節多，外框殼在凹處（毛、手指、嘴角）會從表面穿出來變成髒髒的細碎內線；
// 往後推之後只有外輪廓露得出來。粗細也從 3.4 改 2.6（老闆 12/16：線條太粗、看起來髒）。
// 麵包坊鏡頭比小鎮遠、角色比較小，0.08 推不夠（棉棉背後白毛會冒出黑點）→ 麵包坊用 0.18
const outlineUniforms = { uRes: { value: new THREE.Vector2(1280, 720) }, uWidth: { value: 2.6 }, uPush: { value: 0.18 } };
export function setSkinnedOutlineResolution(w, h, dpr) {
  outlineUniforms.uRes.value.set(w * dpr, h * dpr);
  outlineUniforms.uWidth.value = 2.6 * dpr;
}
// 線條感（老闆 12/30：3D 角色有線條感，單張圖就正常）有三個來源，一起處理：
// 1. 外框固定 2.6 像素，角色在畫面裡只有一百多像素高，線就顯得很粗 → 線寬最多是身體的一小部分（MAX_WORLD），遠了跟著變細。
// 2. 外框殼從毛的凹處穿出來，變成身上一段一段的黑線 → 模板緩衝：先畫身體並蓋上自己的編號，外框不畫在自己身上，只剩最外圈。
//    （renderer 要開 stencil: true；沒開的話退回原本的樣子，不會壞。）
// 3. 著色器漏了轉色域，深咖啡線被畫成近乎全黑 → 補 colorspace_fragment。
const MAX_WORLD = 0.02;
let nextRef = 0;
function skinnedOutline(ref) {
  return new THREE.ShaderMaterial({
    stencilWrite: true, stencilRef: ref, stencilFunc: THREE.NotEqualStencilFunc,
    stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: THREE.KeepStencilOp,
    uniforms: { ...outlineUniforms, uColor: { value: INK } },
    side: THREE.BackSide,
    vertexShader: /* glsl */`
      #include <common>
      #include <skinning_pars_vertex>
      uniform vec2 uRes; uniform float uWidth; uniform float uPush;
      void main() {
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec4 mv = modelViewMatrix * vec4(transformed, 1.0);
        mv.xyz += normalize(mv.xyz) * uPush;
        vec3 n = normalize(normalMatrix * objectNormal);
        vec4 clip = projectionMatrix * mv;
        vec2 dir = (projectionMatrix * vec4(n, 0.0)).xy;
        float len = length(dir);
        if (len > 1e-5) dir /= len;
        float pxPerUnit = uRes.y * 0.5 * projectionMatrix[1][1] / clip.w; // 這個距離下，一個世界單位是幾像素
        float px = clamp(float(${MAX_WORLD}) * pxPerUnit, uWidth * 0.4, uWidth);
        clip.xy += dir * px * clip.w * 2.0 / uRes;
        gl_Position = clip;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor;
      void main() { gl_FragColor = vec4(uColor, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

// 朋友的貼圖本身已經帶一點 AI 打的明暗，再套 150/214/255 三階會整隻偏暗（黃變芥末、藍變深藍）→ 朋友用亮一點的三階
let friendGrad = null;
function friendGradient() {
  if (friendGrad) return friendGrad;
  const v = [196, 232, 255];
  const data = new Uint8Array(v.flatMap((x) => [x, x, x, 255]));
  friendGrad = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  friendGrad.minFilter = friendGrad.magFilter = THREE.NearestFilter;
  friendGrad.needsUpdate = true;
  return friendGrad;
}

export function toonify(root) {
  const skins = [];
  root.traverse((o) => { if (o.isSkinnedMesh) skins.push(o); });
  const ref = (nextRef++ % 255) + 1; // 每一位一個編號：前面那位的外框照樣畫在後面那位身上
  for (const o of skins) {
    const map = o.material.map || null;
    if (map) { map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; }
    o.material = toon('#ffffff', { map, gradientMap: friendGradient() }, 0.7);
    Object.assign(o.material, { stencilWrite: true, stencilRef: ref, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp });
    o.castShadow = true; o.receiveShadow = false; // 角色不接收陰影（貼紙感）
    o.frustumCulled = false; // 跳起來時包圍盒會跑掉
    const ol = new THREE.SkinnedMesh(o.geometry, skinnedOutline(ref));
    ol.name = 'outline'; ol.renderOrder = 1; // 等大家的身體都畫完、編號都蓋好才畫外框
    ol.frustumCulled = false; ol.raycast = () => {};
    ol.bind(o.skeleton, o.bindMatrix);
    o.parent.add(ol);
  }
  return root;
}

// 試玩頁（artifact）不收 .glb：models/*.glb 讀不到就讀 models/*.glb.txt（base64）
// 模型在主機上會快取一天：換模型時把這個數字改掉，大家才會馬上看到新的（介紹頁也用這個）
export const MODEL_VER = '20261230';
export async function fetchGLB(base) {
  try {
    const r = await fetch(base + '?v=' + MODEL_VER);
    if (r.ok && !(r.headers.get('content-type') || '').includes('text/html')) {
      const buf = await r.arrayBuffer();
      if (new Uint8Array(buf, 0, 4).every((v, i) => v === [0x67, 0x6c, 0x54, 0x46][i])) return buf;
    }
  } catch { /* 改讀 base64 */ }
  const txt = await (await fetch(base + '.txt')).text();
  return Uint8Array.from(atob(txt.trim()), (c) => c.charCodeAt(0)).buffer;
}

const cache = new Map();
export async function loadFriendGLB(id, dir = 'models') {
  if (!cache.has(id)) {
    cache.set(id, fetchGLB(`${dir}/${id}.glb`).then((buf) => new GLTFLoader().parseAsync(buf, '')));
  }
  return cache.get(id);
}

// 一位朋友：root 放進場景；update(dt) 每格呼叫；play('Walk') 等切動作（交叉淡入，Q 彈不卡頓）
export class Friend3D {
  constructor(gltf, { height = 1.6 } = {}) {
    // SkeletonUtils.clone 的簡化版：同一個 GLB 可以放很多隻
    this.root = new THREE.Group();
    const model = cloneSkinned(gltf.scene);
    toonify(model);
    const box = new THREE.Box3().setFromObject(model);
    const s = height / Math.max(1e-3, box.max.y - box.min.y);
    model.scale.setScalar(s);
    this.root.add(model);
    this.model = model;
    this.mixer = new THREE.AnimationMixer(model);
    this.actions = {};
    for (const clip of gltf.animations) {
      const a = this.mixer.clipAction(clip);
      if (clip.name === 'Jump' || clip.name === 'Wave') { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
      this.actions[clip.name] = a;
    }
    this.current = null; this.base = 'Idle';
    this.mixer.addEventListener('finished', (e) => {
      if (e.action === this.actions[this.current]) this.play(this.base, 0.12);
    });
    // 每隻的待機錯開，一群站在一起不會同步呼吸
    this.play('Idle', 0);
    if (this.actions.Idle) this.actions.Idle.time = Math.random() * this.actions.Idle.getClip().duration;
  }
  // restart＝已經在做同一個動作也重來（再跳一次）
  play(name, fade = 0.15, restart = false) {
    const next = this.actions[name];
    if (!next || (this.current === name && !restart)) return;
    if (this.current === name) { next.reset().play(); return; }
    if (name === 'Idle' || name === 'Walk') this.base = name;
    const prev = this.actions[this.current];
    next.reset().setEffectiveWeight(1).play();
    if (prev && fade > 0) prev.crossFadeTo(next, fade, false); else if (prev) prev.stop();
    this.current = name;
  }
  // 走路速度跟動作對上（腳步不滑）：speed 是每秒走幾個身高
  setWalkRate(r) { if (this.actions.Walk) this.actions.Walk.timeScale = r; }
  get busy() { return this.current === 'Jump' || this.current === 'Wave'; }
  update(dt) { this.mixer.update(dt); }
}

function cloneSkinned(src) {
  const map = new Map();
  const clone = src.clone(true);
  const walk = (a, b) => { map.set(a, b); for (let i = 0; i < a.children.length; i++) walk(a.children[i], b.children[i]); };
  walk(src, clone);
  clone.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    const srcMesh = [...map.entries()].find(([, v]) => v === o)[0];
    const bones = srcMesh.skeleton.bones.map((b) => map.get(b));
    o.bind(new THREE.Skeleton(bones, srcMesh.skeleton.boneInverses), srcMesh.bindMatrix);
  });
  return clone;
}
