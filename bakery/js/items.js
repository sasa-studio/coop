// 食材與成品的 3D 小模型：全部圓潤造型＋卡通三階光影＋深咖啡外框（跟角色同一套）
import * as THREE from 'three';
import { RoundedBoxGeometry } from '../vendor/RoundedBoxGeometry.js';
import { toon, addOutline } from './toon.js';

const C = {
  sack: '#f4ecdc', sackTie: '#c98f5a', dough: '#fbf3e4', bean: '#7a2f36', crust: '#f2c66b', crustLine: '#d99a3c',
  berry: '#e8475a', leaf: '#5fae5a', cream: '#fffaf2', roll: '#e7a253', rollTop: '#c97a32', bean_bun: '#c98243',
  pine: '#f0b552', burnt: '#3a2f2c', plate: '#ffffff', plateRim: '#cfe3ec', pail: '#6fb7e0', sand: '#f1d9a6', sesame: '#3b2f2f',
};

const geoCache = new Map();
const G = (key, make) => { if (!geoCache.has(key)) geoCache.set(key, make()); return geoCache.get(key); };
function mesh(geo, color, outline = 0.8, extra) { const m = new THREE.Mesh(geo, toon(color, extra)); m.castShadow = true; if (outline) addOutline(m, outline); return m; }

// 菠蘿麵包的酥皮裂紋貼圖
let crackTex = null;
function crackTexture() {
  if (crackTex) return crackTex;
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  g.fillStyle = C.pine; g.fillRect(0, 0, 128, 128);
  g.strokeStyle = '#c47d2c'; g.lineWidth = 5; g.lineCap = 'round';
  for (let i = -4; i < 8; i++) {
    g.beginPath(); g.moveTo(i * 22, 0); g.lineTo(i * 22 + 128, 128); g.stroke();
    g.beginPath(); g.moveTo(i * 22 + 128, 0); g.lineTo(i * 22, 128); g.stroke();
  }
  crackTex = new THREE.CanvasTexture(cv); crackTex.colorSpace = THREE.SRGBColorSpace; crackTex.wrapS = crackTex.wrapT = THREE.RepeatWrapping;
  return crackTex;
}

function bun(color, top, scale = 1) {
  const g = new THREE.Group();
  const b = mesh(G('bun', () => new THREE.SphereGeometry(0.2, 24, 16)), color);
  b.scale.set(1.15 * scale, 0.72 * scale, 1.05 * scale); b.position.y = 0.13 * scale;
  g.add(b);
  if (top) { // 頂部烤色
    const t = new THREE.Mesh(G('bunTop', () => new THREE.SphereGeometry(0.2, 24, 12, 0, Math.PI * 2, 0, 0.9)), toon(top));
    t.scale.set(1.13 * scale, 0.72 * scale, 1.03 * scale); t.position.y = 0.135 * scale; g.add(t);
  }
  return g;
}

const BUILD = {
  flour() {
    const g = new THREE.Group();
    const s = mesh(G('sack', () => new RoundedBoxGeometry(0.34, 0.36, 0.26, 4, 0.1)), C.sack); s.position.y = 0.18; g.add(s);
    const tie = mesh(G('tie', () => new THREE.CylinderGeometry(0.09, 0.12, 0.08, 16)), C.sackTie, 0.6); tie.position.y = 0.39; g.add(tie);
    const tuft = mesh(G('tuft', () => new THREE.SphereGeometry(0.08, 12, 8)), C.sack, 0.6); tuft.position.y = 0.46; tuft.scale.set(1.3, 0.7, 1.3); g.add(tuft);
    // 麥穗標誌
    const lbl = new THREE.Mesh(G('lbl', () => new THREE.CircleGeometry(0.07, 16)), toon('#e2b45c', {}, 0)); lbl.position.set(0, 0.2, 0.131); g.add(lbl);
    return g;
  },
  dough() {
    const g = new THREE.Group();
    const d = mesh(G('dough', () => new THREE.SphereGeometry(0.19, 24, 16)), C.dough); d.scale.set(1.2, 0.68, 1.1); d.position.y = 0.12; g.add(d);
    return g;
  },
  bean() {
    const g = new THREE.Group();
    const bowl = mesh(G('bowl', () => new THREE.CylinderGeometry(0.2, 0.13, 0.14, 24)), '#f7f1e6'); bowl.position.y = 0.07; g.add(bowl);
    const paste = mesh(G('paste', () => new THREE.SphereGeometry(0.16, 20, 12)), C.bean, 0.5); paste.scale.set(1.05, 0.45, 1.05); paste.position.y = 0.15; g.add(paste);
    return g;
  },
  crust() {
    const g = new THREE.Group();
    const m = toon('#ffffff', { map: crackTexture() });
    const d = new THREE.Mesh(G('crustD', () => new THREE.CylinderGeometry(0.2, 0.2, 0.05, 28)), m); d.castShadow = true; addOutline(d, 0.7); d.position.y = 0.03; g.add(d);
    return g;
  },
  berry() {
    const g = new THREE.Group();
    const b = mesh(G('berry', () => new THREE.SphereGeometry(0.14, 20, 14)), C.berry); b.scale.set(1, 1.15, 1); b.position.y = 0.15; g.add(b);
    const cone = mesh(G('berryTip', () => new THREE.ConeGeometry(0.11, 0.12, 18)), C.berry, 0); cone.rotation.x = Math.PI; cone.position.y = 0.05; g.add(cone);
    for (let i = 0; i < 5; i++) {
      const l = mesh(G('leaf', () => new THREE.SphereGeometry(0.05, 10, 6)), C.leaf, 0.5);
      const a = i / 5 * Math.PI * 2; l.position.set(Math.cos(a) * 0.06, 0.31, Math.sin(a) * 0.06); l.scale.set(1.4, 0.35, 0.7); l.rotation.y = -a; g.add(l);
    }
    // 小籽
    for (let i = 0; i < 7; i++) {
      const sd = new THREE.Mesh(G('seed', () => new THREE.SphereGeometry(0.012, 6, 4)), toon('#ffe9a8', {}, 0));
      const a = i * 1.7, y = 0.1 + (i % 3) * 0.05; sd.position.set(Math.cos(a) * 0.135, y, Math.sin(a) * 0.135); g.add(sd);
    }
    return g;
  },
  cream() {
    const g = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const r = 0.16 - i * 0.045;
      const t = mesh(G('creamT' + i, () => new THREE.TorusGeometry(r, 0.05, 10, 24)), C.cream, 0.6); t.rotation.x = Math.PI / 2; t.position.y = 0.05 + i * 0.075; g.add(t);
    }
    const tip = mesh(G('creamTip', () => new THREE.ConeGeometry(0.05, 0.1, 14)), C.cream, 0.6); tip.position.y = 0.27; g.add(tip);
    return g;
  },
  dough_bean() {
    const g = BUILD.dough();
    const dot = mesh(G('beanDot', () => new THREE.SphereGeometry(0.06, 12, 8)), C.bean, 0.5); dot.position.y = 0.24; dot.scale.set(1, 0.5, 1); g.add(dot);
    return g;
  },
  dough_crust() {
    const g = BUILD.dough();
    const m = toon('#ffffff', { map: crackTexture() });
    const cap = new THREE.Mesh(G('crustCap', () => new THREE.SphereGeometry(0.2, 24, 12, 0, Math.PI * 2, 0, 1.0)), m);
    cap.scale.set(1.18, 0.66, 1.08); cap.position.y = 0.125; g.add(cap);
    return g;
  },
  roll() { return bun(C.roll, C.rollTop); },
  bean_bun() {
    const g = bun(C.bean_bun, '#a8622d');
    for (let i = 0; i < 9; i++) {
      const s = new THREE.Mesh(G('sesame', () => new THREE.SphereGeometry(0.016, 6, 4)), toon(C.sesame, {}, 0));
      const a = i * 2.39, r = 0.03 + (i % 3) * 0.035; s.position.set(Math.cos(a) * r, 0.275 - r * 0.25, Math.sin(a) * r); s.scale.set(1.6, 0.6, 1); g.add(s);
    }
    return g;
  },
  pineapple_bun() {
    const g = new THREE.Group();
    const m = toon('#ffffff', { map: crackTexture() });
    const b = new THREE.Mesh(G('bun', () => new THREE.SphereGeometry(0.2, 24, 16)), m); b.castShadow = true; addOutline(b, 0.8);
    b.scale.set(1.2, 0.74, 1.1); b.position.y = 0.14; g.add(b);
    return g;
  },
  burnt() {
    const g = bun(C.burnt, '#251d1b', 0.95);
    return g;
  },
  plate() {
    const g = new THREE.Group();
    const p = mesh(G('plate', () => new THREE.CylinderGeometry(0.3, 0.22, 0.06, 32)), C.plate, 0.7); p.position.y = 0.03; g.add(p);
    const rim = new THREE.Mesh(G('rim', () => new THREE.TorusGeometry(0.27, 0.02, 8, 32)), toon(C.plateRim, {}, 0)); rim.rotation.x = Math.PI / 2; rim.position.y = 0.062; g.add(rim);
    return g;
  },
  dirtyPlate() {
    const g = BUILD.plate();
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Mesh(G('smudge', () => new THREE.CircleGeometry(0.06, 10)), toon('#b9a17c', {}, 0));
      s.rotation.x = -Math.PI / 2; const a = i * 1.9; s.position.set(Math.cos(a) * 0.12, 0.063, Math.sin(a) * 0.1); s.scale.set(1 + i * 0.2, 0.7, 1); g.add(s);
    }
    return g;
  },
  bucket() {
    const g = new THREE.Group();
    const b = mesh(G('pail', () => new THREE.CylinderGeometry(0.2, 0.15, 0.3, 24, 1, true)), C.pail, 0.8, { side: THREE.DoubleSide }); b.position.y = 0.15; g.add(b);
    const bot = new THREE.Mesh(G('pailB', () => new THREE.CircleGeometry(0.15, 24)), toon(C.pail)); bot.rotation.x = -Math.PI / 2; bot.position.y = 0.005; g.add(bot);
    const sand = mesh(G('pailSand', () => new THREE.SphereGeometry(0.19, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2)), C.sand, 0.5); sand.scale.set(1, 0.35, 1); sand.position.y = 0.26; g.add(sand);
    const h = mesh(G('pailH', () => new THREE.TorusGeometry(0.19, 0.015, 6, 24, Math.PI)), '#4f87a8', 0.4); h.position.y = 0.3; g.add(h);
    return g;
  },
};

// 依快照的物品造一個 3D 物件（盤子會把上面的東西一起排好）
export function buildItem(it) {
  if (!it) return null;
  if (it.k === 'plate') {
    if (it.dirty) {
      const g = new THREE.Group();
      for (let i = 0; i < Math.min(4, it.n || 1); i++) { const p = BUILD.dirtyPlate(); p.position.y = i * 0.07; g.add(p); }
      return g;
    }
    const g = BUILD.plate();
    const n = it.c.length;
    // 菠蘿油：一大片冰奶油夾在菠蘿麵包中間（不是擺旁邊）
    if (n === 2 && it.c.includes('pineapple_bun') && it.c.includes('cream')) {
      const b = BUILD.pineapple_bun(); b.position.y = 0.05; g.add(b);
      const butter = mesh(G('butterSlab', () => new RoundedBoxGeometry(0.6, 0.08, 0.3, 2, 0.03)), '#ffe08a', 0.7);
      butter.position.set(0.02, 0.21, 0.04); butter.rotation.set(0.1, 0.35, -0.08); g.add(butter);
      return g;
    }
    // 主角（麵包）放中間，草莓、奶油放旁邊
    const order = [...it.c].sort((a, b) => (a === 'roll' ? -1 : b === 'roll' ? 1 : 0));
    order.forEach((k, i) => {
      const m = BUILD[k] ? BUILD[k]() : null; if (!m) return;
      if (n === 1) m.position.y = 0.05;
      else if (i === 0) { m.position.set(-0.04, 0.05, 0); }
      else { const a = i === 1 ? 0.7 : -0.7; m.position.set(Math.cos(a) * 0.17, 0.05, Math.sin(a) * 0.12); m.scale.setScalar(0.72); }
      g.add(m);
    });
    return g;
  }
  const f = BUILD[it.k];
  return f ? f() : null;
}

// 物品的「長相 key」：一樣就不用重建
export const itemKey = (it) => !it ? '' : it.k === 'plate' ? (it.dirty ? 'D' + (it.n || 1) : 'P' + it.c.join(',')) : it.k;
