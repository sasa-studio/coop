// 點餐單上的小圖：用遊戲裡同一套 3D 模型拍成圖片（風格一致，不另外畫）
import * as THREE from 'three';
import { buildItem } from './items.js';
import { setOutlineResolution } from './toon.js';
import { RECIPES } from './rules.js';

export function makeIcons(mainRenderer) {
  const S = 160;
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setPixelRatio(1); r.setSize(S, S); r.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#fff8ee', '#e7d2b4', 1.5));
  const sun = new THREE.DirectionalLight('#fff2dc', 1.8); sun.position.set(-2, 5, 4); scene.add(sun);
  const cam = new THREE.PerspectiveCamera(28, 1, 0.1, 20);
  const out = {};
  setOutlineResolution(S, S, 1.6);
  const shot = (key, it, zoom = 1) => {
    const m = buildItem(it); scene.add(m);
    const box = new THREE.Box3().setFromObject(m), c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3()).length();
    const d = sz * 1.9 / zoom;
    cam.position.set(c.x, c.y + d * 0.62, c.z + d * 0.8); cam.lookAt(c);
    r.render(scene, cam);
    out[key] = r.domElement.toDataURL('image/png');
    scene.remove(m);
  };
  for (const k of ['flour', 'dough', 'bean', 'crust', 'berry', 'cream', 'roll', 'bean_bun', 'pineapple_bun', 'burnt', 'bucket', 'dough_bean', 'dough_crust']) shot(k, { k });
  shot('plate', { k: 'plate', c: [] }, 1.1);
  for (const [id, R] of Object.entries(RECIPES)) shot('dish_' + id, { k: 'plate', c: [...R.parts] }, 1.05);
  r.dispose();
  // 還原主畫面的外框解析度
  setOutlineResolution(innerWidth, innerHeight, mainRenderer.getPixelRatio());
  return out;
}
