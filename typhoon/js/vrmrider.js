// 玩家自己的角色（.vrm）：例如用 VRoid Studio 捏好匯出的 VRM，載進來坐上機車
// 只讀取玩家自己提供的檔案，不在遊戲裡生成或修改模型（遵守 VRoid Studio 指引）。
import * as THREE from 'three';
import { GLTFLoader } from '../../bakery/vendor/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '../vendor/three-vrm.module.min.js';

// 騎車坐姿（正規化骨架，角度單位弧度；角色面向 +z）
export const RIDE_POSE = {
  hips: [0, 0, 0],
  spine: [0.36, 0, 0],
  chest: [0.1, 0, 0],
  neck: [-0.24, 0, 0],
  head: [-0.16, 0, 0],
  leftUpperLeg: [-1.45, 0, -0.12], rightUpperLeg: [-1.45, 0, 0.12],
  leftLowerLeg: [1.5, 0, 0], rightLowerLeg: [1.5, 0, 0],
  leftFoot: [-0.1, 0, 0], rightFoot: [-0.1, 0, 0],
  leftUpperArm: [0, -1.05, 0.14], rightUpperArm: [0, 1.05, -0.14],
  leftLowerArm: [0, -0.35, 0.15], rightLowerArm: [0, 0.35, -0.15],
  leftHand: [0, 0, -0.2], rightHand: [0, 0, 0.2],
};

// 解析 VRM：回傳 { vrm, meta }；buf 是 ArrayBuffer
export async function parseVrm(buf) {
  const loader = new GLTFLoader();
  loader.register((p) => new VRMLoaderPlugin(p));
  const gltf = await new Promise((ok, ng) => loader.parse(buf, '', ok, ng));
  const vrm = gltf.userData.vrm;
  if (!vrm || !vrm.humanoid) throw new Error('這個檔案不是 VRM 人型角色');
  VRMUtils.removeUnnecessaryVertices(gltf.scene);
  VRMUtils.combineSkeletons(gltf.scene);
  VRMUtils.rotateVRM0(vrm);              // 舊版 VRM0 面向 -z，轉成跟 VRM1 一樣面向 +z
  vrm.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  const m = vrm.meta || {};
  const meta = {
    name: m.name || m.title || '我的角色',
    author: (m.authors && m.authors.join('、')) || m.author || '',
    // VRM 檔內建的使用許可：只有作者本人能用的角色要提醒玩家
    onlyAuthor: m.avatarPermission === 'onlyAuthor' || m.allowedUserName === 'OnlyAuthor',
  };
  return { vrm, meta };
}

// 擺成騎車姿勢，並把屁股對到座墊（seatY）、高度縮到跟原本騎士差不多
export function poseForRide(vrm, seatY = 1.02, seatZ = -0.24) {
  const h = vrm.humanoid;
  h.resetNormalizedPose();
  vrm.scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(vrm.scene);
  const tall = box.max.y - box.min.y;
  const s = THREE.MathUtils.clamp(1.6 / tall, 0.6, 1.4); // 太高太矮都拉回一般人的身高
  for (const [bone, [x, y, z]] of Object.entries(RIDE_POSE)) {
    const n = h.getNormalizedBoneNode(bone); if (n) n.rotation.set(x, y, z);
  }
  vrm.update(0);
  vrm.scene.updateMatrixWorld(true);
  const hips = h.getNormalizedBoneNode('hips').getWorldPosition(new THREE.Vector3());
  const g = new THREE.Group(); g.add(vrm.scene); g.scale.setScalar(s);
  vrm.scene.position.set(-hips.x, -hips.y + 0.06 / s, -hips.z);
  g.position.set(0, seatY, seatZ);
  return g;
}

// 存在瀏覽器裡（IndexedDB），下次打開還在
const DB = 'typhoon-vrm', STORE = 'f';
const db = () => new Promise((ok, ng) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE); r.onsuccess = () => ok(r.result); r.onerror = () => ng(r.error); });
export async function saveVrm(buf) { const d = await db(); return new Promise((ok, ng) => { const t = d.transaction(STORE, 'readwrite'); t.objectStore(STORE).put(buf, 'rider'); t.oncomplete = ok; t.onerror = () => ng(t.error); }); }
export async function loadSavedVrm() { try { const d = await db(); return await new Promise((ok) => { const r = d.transaction(STORE).objectStore(STORE).get('rider'); r.onsuccess = () => ok(r.result || null); r.onerror = () => ok(null); }); } catch { return null; } }
export async function clearVrm() { const d = await db(); return new Promise((ok) => { const t = d.transaction(STORE, 'readwrite'); t.objectStore(STORE).delete('rider'); t.oncomplete = ok; }); }
