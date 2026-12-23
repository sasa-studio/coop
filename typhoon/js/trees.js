// 行道樹與公園的樹。城市資料（citydata.js）一直都有這些樹的位置，也會擋路，可是以前沒有畫出來，
// 騎上人行道會撞到看不見的東西。這裡把它們畫出來：附近幾個街區算一批（畫面外的整批不畫），
// 平常只有一點點呼吸，風大整棵往下風處歪、陣風來的時候晃得更兇。
import * as THREE from 'three';
import { toon, addInstancedOutline, tintWhiteOnly } from './toon.js';
import { GeoBuf, groundY } from './citymesh.js';
import { rng } from './util.js';

const C = (h) => new THREE.Color(h);
const GREENS = ['#72b260', '#60a262', '#8fc56a'];   // 三種樹的綠（資料裡的 k）
const SHAPE = [[1, 1], [0.86, 1.15], [1, 0.9]];       // 每種的胖瘦、高矮
// 行道樹離店家的直立招牌很近：樹冠半徑不超過 1 公尺（×資料裡的大小），才不會插進招牌
function treeGeometry() {
  const b = new GeoBuf(), bark = C('#9c7a5a'), white = C('#ffffff');
  b.geo(new THREE.CylinderGeometry(0.1, 0.17, 2.6, 6, 1, true), new THREE.Matrix4().makeTranslation(0, 1.3, 0), bark);
  // 樹冠三顆球：大的圓一點，小的面數少一點（139 棵都要畫本體、外框、影子三次，省著用）
  const q = new THREE.Quaternion();
  const put = (g, x, y, z, rw, rh) => b.geo(g, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(rw, rh, rw)), white);
  put(new THREE.IcosahedronGeometry(1, 1), 0, 3.2, 0, 0.9, 0.82);
  put(new THREE.SphereGeometry(1, 7, 5), 0.34, 3.8, 0.12, 0.62, 0.58);
  put(new THREE.SphereGeometry(1, 6, 4), -0.36, 3.56, -0.2, 0.58, 0.55);
  return b.build();
}

export class Trees {
  constructor(scene, city) {
    const geo = treeGeometry(), r = rng(city.cfg.seed + 31);
    const mat = tintWhiteOnly(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toon('#fff').gradientMap }));
    const byBlock = new Map();
    for (const t of city.props.trees) {
      const key = Math.floor(t.x / city.S / 2) + ',' + Math.floor(t.z / city.S / 2);   // 兩個街區見方算一批
      if (!byBlock.has(key)) byBlock.set(key, []);
      const [fat, tall] = SHAPE[t.k % 3];
      byBlock.get(key).push({ x: t.x, y: groundY(city, t.x, t.z), z: t.z, k: t.k % 3, ry: r() * Math.PI * 2, sw: t.s * fat, sh: t.s * tall, ph: r() });
    }
    this.groups = [];
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.qy = new THREE.Quaternion(); this.v = new THREE.Vector3(); this.sc = new THREE.Vector3();
    this.axis = new THREE.Vector3(); this.up = new THREE.Vector3(0, 1, 0);
    for (const list of byBlock.values()) {
      const mesh = new THREE.InstancedMesh(geo, mat, list.length);
      mesh.castShadow = true; mesh.receiveShadow = true;
      list.forEach((t, k) => mesh.setColorAt(k, C(GREENS[t.k])));
      addInstancedOutline(mesh, 1);
      const g = { mesh, list, cx: 0, cz: 0 };
      for (const t of list) { g.cx += t.x / list.length; g.cz += t.z / list.length; }
      this.pose(g, 0, 0, 1, 0, 0);
      // 整批算一個範圍球，鏡頭看不到就整批不畫（外框那一份也一樣）
      mesh.computeBoundingSphere(); mesh.boundingSphere.radius += 1.5;
      const o = mesh.userData.outline; o.boundingSphere = mesh.boundingSphere; o.frustumCulled = true;
      scene.add(mesh); this.groups.push(g);
    }
    this.count = city.props.trees.length;
  }
  // 把一批樹擺好。s：風有多強（0～1.2）；(dx, dz)：風吹去的方向
  pose(g, t, s, dx, dz, calm) {
    this.axis.set(dz, 0, -dx);   // 繞這條水平軸轉，樹頂就往風吹去的方向倒
    g.list.forEach((tr, k) => {
      const a = tr.ph * 6.283;
      const lean = s * (0.1 + 0.07 * Math.sin(t * (1.7 + tr.ph * 0.5) + a)) + calm * Math.sin(t * 0.9 + a);
      this.q.setFromAxisAngle(this.axis, lean).multiply(this.qy.setFromAxisAngle(this.up, tr.ry));
      this.m.compose(this.v.set(tr.x, tr.y, tr.z), this.q, this.sc.set(tr.sw, tr.sh, tr.sw));
      g.mesh.setMatrixAt(k, this.m);
    });
    g.mesh.instanceMatrix.needsUpdate = true;
  }
  // 鏡頭不要鑽進樹冠（整個畫面會變成一片綠）：p 是鏡頭的 {x, z}、y 是鏡頭高度；太靠近就把 p 水平往外推，回傳有沒有推
  avoid(p, y) {
    for (const g of this.groups) for (const t of g.list) {
      if (Math.abs(y - (t.y + 3.3 * t.sh)) > t.sh + 0.3) continue;
      const dx = p.x - t.x, dz = p.z - t.z, r = t.sw + 0.35, d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      const d = Math.sqrt(d2) || 0.01; p.x = t.x + dx / d * r; p.z = t.z + dz / d * r;
      return true;
    }
    return false;
  }
  // wind：weather.js 的 windAt()（x、z 是方向與大小，strength 是現在這陣風的強度）
  update(t, wind, focus) {
    const len = Math.hypot(wind.x, wind.z), dx = len > 1e-4 ? wind.x / len : 1, dz = len > 1e-4 ? wind.z / len : 0;
    for (const g of this.groups) {
      if (Math.hypot(g.cx - focus.x, g.cz - focus.z) > 170) continue;   // 太遠看不出在晃，不用算
      this.pose(g, t, wind.strength, dx, dz, 0.012);
    }
  }
}
