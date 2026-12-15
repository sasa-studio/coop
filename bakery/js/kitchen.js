// 廚房場景：照關卡地圖蓋出檯面、站台、地板、背景牆與擺設
// 風格：溫暖木頭＋奶油白櫃子＋紅磚烤箱，像繪本裡的街角麵包店；所有東西圓角、有外框。
import * as THREE from 'three';
import { RoundedBoxGeometry } from '../vendor/RoundedBoxGeometry.js';
import { toon, addOutline, part } from './toon.js';
import { buildItem } from './items.js';
import { CRATE_ITEM, TILE, BELT_DIR } from './rules.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';

export const COUNTER_H = 0.92;
const WALL_H = 1.3;
export const THEMES = {
  morning: { sky: '#ffe7c4', floorA: '#f6e6c8', floorB: '#ecd3a9', wall: '#fbeedd', wallTrim: '#e8b98a', hemi: ['#fff8ee', '#e7d2b4', 1.35], sun: ['#fff2dc', 2.0], fog: '#ffe7c4' },
  noon: { sky: '#dff1f4', floorA: '#f3ead9', floorB: '#dfe8e3', wall: '#f4f1e8', wallTrim: '#9fcbc4', hemi: ['#ffffff', '#dfe3d6', 1.45], sun: ['#ffffff', 2.1], fog: '#dff1f4' },
  night: { sky: '#2c3460', floorA: '#e9d7bd', floorB: '#d5bd9a', wall: '#3d4675', wallTrim: '#f0b45c', hemi: ['#c9d2ff', '#7b6a8c', 1.05], sun: ['#ffd9a8', 1.25], fog: '#2c3460' },
};

const geo = new Map();
const G = (k, f) => { if (!geo.has(k)) geo.set(k, f()); return geo.get(k); };

// 木紋檯面貼圖（淺色木板＋細縫）
let woodTex = null;
function woodTexture() {
  if (woodTex) return woodTex;
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? 'rgba(160,110,60,0.07)' : 'rgba(255,255,255,0.0)'; g.fillRect(0, i * 32, 128, 32); }
  g.strokeStyle = 'rgba(120,80,40,0.22)'; g.lineWidth = 2;
  for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(0, i * 32); g.lineTo(128, i * 32); g.stroke(); }
  g.strokeStyle = 'rgba(120,80,40,0.10)'; g.lineWidth = 1.5;
  for (let i = 0; i < 9; i++) { const y = 6 + i * 14 + (i % 3) * 2; g.beginPath(); g.moveTo(8 + (i * 23) % 40, y); g.bezierCurveTo(50, y - 3, 80, y + 3, 120 - (i * 17) % 30, y); g.stroke(); }
  woodTex = new THREE.CanvasTexture(cv); woodTex.colorSpace = THREE.SRGBColorSpace; woodTex.anisotropy = 8;
  return woodTex;
}
// 輸送帶表面：深色橡膠＋奶油色箭頭（往貼圖上方＝往前）。所有輸送帶共用一張，world 每格推 offset
let beltTex = null;
export function beltTexture() {
  if (beltTex) return beltTex;
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64; const g = cv.getContext('2d');
  g.fillStyle = '#6d5a55'; g.fillRect(0, 0, 64, 64);
  g.fillStyle = 'rgba(0,0,0,0.12)'; for (let y = 0; y < 64; y += 8) g.fillRect(0, y, 64, 2);
  g.strokeStyle = '#f6dfb4'; g.lineWidth = 7; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(18, 44); g.lineTo(32, 26); g.lineTo(46, 44); g.stroke();
  beltTex = new THREE.CanvasTexture(cv); beltTex.colorSpace = THREE.SRGBColorSpace; beltTex.wrapS = beltTex.wrapT = THREE.RepeatWrapping; beltTex.anisotropy = 8;
  return beltTex;
}
function counterBody(color = '#fbf4e8', top = '#e8bd85') {
  const g = new THREE.Group();
  const body = part(G('cBody', () => new RoundedBoxGeometry(0.98, COUNTER_H - 0.1, 0.94, 3, 0.07)), color, { outline: 0.9 });
  body.position.y = (COUNTER_H - 0.1) / 2; g.add(body);
  const slab = part(G('cTop', () => new RoundedBoxGeometry(1.02, 0.12, 1.0, 3, 0.05)), top, { outline: 0.9, mat: toon(top, { map: woodTexture() }) });
  slab.position.y = COUNTER_H - 0.06; g.add(slab);
  // 櫃門把手
  const knob = part(G('knob', () => new THREE.SphereGeometry(0.035, 10, 8)), '#c98f5a', { outline: 0.5, cast: false });
  knob.position.set(0.18, 0.5, 0.48); g.add(knob);
  return g;
}

// 招牌（canvas 字）：繁中、圓體感
export function textSprite(text, { size = 64, color = '#3b2f2f', bg = '#fffaf0', pad = 18, border = '#3b2f2f', w = null } = {}) {
  const cv = document.createElement('canvas');
  const g = cv.getContext('2d');
  g.font = `900 ${size}px "M PLUS Rounded 1c","Noto Sans TC","PingFang TC",sans-serif`;
  const tw = w || g.measureText(text).width;
  cv.width = Math.ceil(tw + pad * 2 + 12); cv.height = Math.ceil(size * 1.35 + pad * 2);
  g.font = `900 ${size}px "M PLUS Rounded 1c","Noto Sans TC","PingFang TC",sans-serif`;
  const r = cv.height / 2 - 4;
  g.fillStyle = bg; g.strokeStyle = border; g.lineWidth = 8;
  g.beginPath(); g.roundRect(6, 6, cv.width - 12, cv.height - 12, r); g.fill(); g.stroke();
  g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, cv.width / 2, cv.height / 2 + size * 0.04);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(cv.width / cv.height, 1), new THREE.MeshBasicMaterial({ map: t, transparent: true }));
  m.userData.billboard = true;
  return m;
}

// 站台小招牌：插在檯面後緣的木棒＋字牌（12/15 稽查 P1-05：揉麵台、水槽、垃圾桶、盤子原本沒有名字，新手分不出來）
function stationSign(root, text, { bg = '#fffaf0', y = COUNTER_H, scale = 0.86 } = {}) {
  const post = part(G('signPost', () => new THREE.CylinderGeometry(0.025, 0.025, 0.5, 8)), '#b9783f', { outline: 0.5 }); post.position.set(0, y + 0.25, -0.36); root.add(post);
  const sign = textSprite(text, { size: 64, bg }); sign.scale.setScalar(scale); sign.position.set(0, y + 0.82, -0.34); root.add(sign);
  sign.userData.post = post;
  return sign;
}

// 夜市大街的石板路
let cobbleTex = null;
function cobbleTexture() {
  if (cobbleTex) return cobbleTex;
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d');
  g.fillStyle = '#8f8376'; g.fillRect(0, 0, 128, 128);
  const cols = ['#b5a794', '#a99a86', '#bdb09d'];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
    g.fillStyle = cols[(r * 3 + c) % 3];
    g.beginPath(); g.roundRect(c * 32 + (r % 2) * 16 - 14, r * 32 + 3, 28, 26, 8); g.fill();
  }
  // 兩側的黃色警示線
  g.fillStyle = '#f2c14e'; g.fillRect(0, 0, 128, 6); g.fillRect(0, 122, 128, 6);
  cobbleTex = new THREE.CanvasTexture(cv); cobbleTex.colorSpace = THREE.SRGBColorSpace; cobbleTex.anisotropy = 8;
  return cobbleTex;
}

function floorTexture(th, W, H) {
  const cv = document.createElement('canvas'); const S = 64;
  cv.width = W * S; cv.height = H * S;
  const g = cv.getContext('2d');
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    g.fillStyle = (x + y) % 2 ? th.floorA : th.floorB; g.fillRect(x * S, y * S, S, S);
  }
  // 磁磚縫
  g.strokeStyle = 'rgba(120,90,60,0.12)'; g.lineWidth = 2;
  for (let x = 0; x <= W; x++) { g.beginPath(); g.moveTo(x * S, 0); g.lineTo(x * S, H * S); g.stroke(); }
  for (let y = 0; y <= H; y++) { g.beginPath(); g.moveTo(0, y * S); g.lineTo(W * S, y * S); g.stroke(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// 一個站台。回傳 { root, slot（放東西的高度位置）, parts（會動的零件） }
function buildStation(c, th) {
  const root = new THREE.Group();
  const parts = {};
  const slotY = COUNTER_H;
  switch (c.type) {
    case 'counter': root.add(counterBody()); break;
    case 'belt': {
      // 輸送帶：櫃體＋兩側滾筒＋會一格一格前進的帶面（本地 -z ＝前進方向）
      root.add(counterBody('#fbf4e8', '#b98d6a'));
      const band = new THREE.Mesh(G('beltTop', () => new THREE.PlaneGeometry(0.8, 1.0)), toon('#ffffff', { map: beltTexture() }, 0));
      band.rotation.x = -Math.PI / 2; band.position.y = COUNTER_H + 0.004; band.receiveShadow = true; root.add(band);
      for (const sx of [-1, 1]) {
        const rail = part(G('beltRail', () => new RoundedBoxGeometry(0.1, 0.1, 1.02, 2, 0.04)), '#e9c48f', { outline: 0.6 });
        rail.position.set(sx * 0.45, COUNTER_H + 0.03, 0); root.add(rail);
      }
      break;
    }
    case 'wall': {
      // 12/15：牆從 2.2 降到 WALL_H，斜上方的鏡頭才看得到牆中間的窗口
      const w = part(G('pillar', () => new RoundedBoxGeometry(0.9, WALL_H, 0.9, 3, 0.12)), th.wallTrim, { outline: 1 }); w.position.y = WALL_H / 2; root.add(w);
      break;
    }
    case 'crate': {
      root.add(counterBody('#fbf4e8', '#c98f5a'));
      const box = part(G('crate', () => new RoundedBoxGeometry(0.8, 0.26, 0.78, 3, 0.05)), '#e7b273', { outline: 0.8 });
      box.position.y = COUNTER_H + 0.13; root.add(box);
      // 箱子裡堆的食材
      const k = CRATE_ITEM[c.ch];
      for (const [dx, dz, s] of [[-0.16, -0.1, 0.8], [0.15, -0.12, 0.75], [0, 0.12, 0.85]]) {
        const m = buildItem({ k }); m.scale.setScalar(s); m.position.set(dx, COUNTER_H + 0.18, dz); root.add(m);
      }
      // 正面的牌子
      const names = { F: '麵粉', R: '紅豆', C: '酥皮', S: '草莓', Y: '奶油' };
      // 站在箱子後面的小招牌（從鏡頭看得到）
      parts.sign = stationSign(root, names[c.ch]);
      parts.box = box;
      break;
    }
    case 'knead': {
      root.add(counterBody('#fbf4e8', '#e9c48f'));
      const board = part(G('board', () => new RoundedBoxGeometry(0.8, 0.06, 0.66, 3, 0.03)), '#f3d6a4', { outline: 0.7 });
      board.position.y = COUNTER_H + 0.03; root.add(board);
      const pin = part(G('pin', () => new THREE.CylinderGeometry(0.05, 0.05, 0.62, 14)), '#d8a464', { outline: 0.6 });
      pin.rotation.z = Math.PI / 2; pin.position.set(0, COUNTER_H + 0.1, 0.28); root.add(pin);
      for (const s of [-1, 1]) { const h = part(G('pinH', () => new THREE.CylinderGeometry(0.03, 0.03, 0.12, 10)), '#b9783f', { outline: 0.5 }); h.rotation.z = Math.PI / 2; h.position.set(s * 0.37, COUNTER_H + 0.1, 0.28); root.add(h); }
      // 撒在板子上的麵粉
      const dust = new THREE.Mesh(G('flourDust', () => new THREE.CircleGeometry(0.22, 18)), toon('#fffdf7', {}, 0)); dust.rotation.x = -Math.PI / 2; dust.position.set(-0.12, COUNTER_H + 0.065, -0.1); root.add(dust);
      parts.pin = pin; pin.userData.dyn = true;
      parts.sign = stationSign(root, '揉麵', { bg: '#fdf1dc' });
      break;
    }
    case 'oven': {
      // 紅磚圓頂烤箱：窗口在烤的時候發橘光
      const base = part(G('ovenBase', () => new RoundedBoxGeometry(0.98, 0.62, 0.94, 3, 0.08)), '#efe6da', { outline: 0.9 }); base.position.y = 0.31; root.add(base);
      const dome = part(G('ovenDome', () => new THREE.SphereGeometry(0.5, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2)), '#d9774f', { outline: 1 });
      dome.scale.set(0.98, 1.05, 0.92); dome.position.y = 0.6; root.add(dome);
      const ring = part(G('ovenRing', () => new THREE.CylinderGeometry(0.5, 0.5, 0.08, 28)), '#b85d3c', { outline: 0.8 }); ring.scale.set(0.98, 1, 0.92); ring.position.y = 0.62; root.add(ring);
      // 窗
      const winM = new THREE.MeshBasicMaterial({ color: '#4a2a22' });
      const win = new THREE.Mesh(G('ovenWin', () => new THREE.CircleGeometry(0.2, 24, 0, Math.PI)), winM); win.position.set(0, 0.64, 0.455); root.add(win);
      const frame = part(G('ovenFrame', () => new THREE.TorusGeometry(0.2, 0.03, 8, 24, Math.PI)), '#7a3d2a', { outline: 0.5, cast: false }); frame.position.set(0, 0.64, 0.455); root.add(frame);
      const chim = part(G('chim', () => new RoundedBoxGeometry(0.16, 0.34, 0.16, 2, 0.04)), '#b85d3c', { outline: 0.8 }); chim.position.set(0.22, 1.18, -0.18); root.add(chim);
      // 磚紋
      for (let i = 0; i < 5; i++) {
        const b = new THREE.Mesh(G('brick', () => new RoundedBoxGeometry(0.16, 0.06, 0.02, 1, 0.01)), toon('#c4613f', {}, 0));
        const a = -1.1 + i * 0.55; b.position.set(Math.sin(a) * 0.42, 0.88 + Math.cos(a) * 0.1, Math.cos(a) * 0.3 + 0.05); b.rotation.y = a; root.add(b);
      }
      parts.win = winM; parts.dome = dome; parts.chim = chim; dome.userData.dyn = true; win.userData.dyn = true;
      break;
    }
    case 'plates': {
      root.add(counterBody('#fbf4e8', '#a8d0dc'));
      const stack = new THREE.Group(); stack.position.y = COUNTER_H; root.add(stack);
      parts.stack = stack;
      break;
    }
    case 'sink': {
      root.add(counterBody('#fbf4e8', '#a8d0dc'));
      const basin = part(G('basin', () => new RoundedBoxGeometry(0.7, 0.14, 0.62, 3, 0.05)), '#e9f3f6', { outline: 0.7 }); basin.position.y = COUNTER_H + 0.02; root.add(basin);
      const water = new THREE.Mesh(G('water', () => new THREE.PlaneGeometry(0.6, 0.52)), toon('#8fd0ea', { transparent: true, opacity: 0.9 }, 0)); water.rotation.x = -Math.PI / 2; water.position.y = COUNTER_H + 0.095; root.add(water);
      const tap = part(G('tap', () => new THREE.TorusGeometry(0.12, 0.03, 8, 16, Math.PI)), '#b8c4cc', { outline: 0.5 }); tap.position.set(0, COUNTER_H + 0.12, -0.32); root.add(tap);
      const stack = new THREE.Group(); stack.position.set(0.25, COUNTER_H + 0.1, 0.1); root.add(stack);
      const clean = new THREE.Group(); clean.position.set(-0.3, COUNTER_H + 0.1, -0.1); root.add(clean);
      parts.water = water; parts.stack = stack; parts.clean = clean;
      parts.sign = stationSign(root, '洗碗', { bg: '#eef7fa' });
      break;
    }
    case 'serve': {
      root.add(counterBody('#fbf4e8', '#f0b45c'));
      // 出餐口：小拱門＋鈴鐺＋招牌
      for (const s of [-1, 1]) { const post = part(G('post', () => new RoundedBoxGeometry(0.1, 0.9, 0.1, 2, 0.03)), '#e07a5f', { outline: 0.6 }); post.position.set(s * 0.42, COUNTER_H + 0.45, -0.3); root.add(post); }
      const awn = part(G('awn', () => new RoundedBoxGeometry(1.0, 0.16, 0.4, 2, 0.06)), '#e07a5f', { outline: 0.8 }); awn.position.set(0, COUNTER_H + 0.95, -0.22); root.add(awn);
      const bell = part(G('bell', () => new THREE.SphereGeometry(0.09, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2)), '#f2c14e', { outline: 0.6 }); bell.position.set(0.3, COUNTER_H + 0.02, 0.25); root.add(bell);
      const sign = textSprite('出餐', { size: 64, bg: '#fff6d8' }); sign.scale.setScalar(0.92); sign.position.set(0, COUNTER_H + 1.25, -0.2); root.add(sign);
      parts.bell = bell; parts.sign = sign;
      break;
    }
    case 'trash': {
      const bin = part(G('bin', () => new THREE.CylinderGeometry(0.36, 0.3, 0.8, 24)), '#8fb98b', { outline: 0.9 }); bin.position.y = 0.4; root.add(bin);
      const lid = part(G('lid', () => new THREE.CylinderGeometry(0.39, 0.39, 0.08, 24)), '#6e9c6a', { outline: 0.8 }); lid.position.y = 0.84; root.add(lid);
      const h = part(G('lidH', () => new RoundedBoxGeometry(0.22, 0.06, 0.08, 2, 0.02)), '#4e7a4b', { outline: 0.5 }); h.position.y = 0.9; root.add(h);
      parts.lid = lid;
      parts.sign = stationSign(root, '垃圾', { bg: '#eef5ea', y: 0.92, scale: 0.78 });
      break;
    }
    case 'return': {
      root.add(counterBody('#fbf4e8', '#b7a28a'));
      const hatch = part(G('hatch', () => new RoundedBoxGeometry(0.8, 0.5, 0.12, 2, 0.04)), '#8f7b66', { outline: 0.7 }); hatch.position.set(0, COUNTER_H + 0.25, -0.42); root.add(hatch);
      const sign = textSprite('回收', { size: 64, bg: '#f4ece2' }); sign.scale.setScalar(0.86); sign.position.set(0, COUNTER_H + 0.92, -0.36); root.add(sign);
      const stack = new THREE.Group(); stack.position.y = COUNTER_H; root.add(stack);
      parts.stack = stack;
      break;
    }
  }
  return { root, slotY, parts };
}

// 背景：後牆＋窗＋架上的麵包＋吊燈（夜市關換成燈籠與夜空）
function buildBackdrop(scene, lv, th, W, H) {
  const g = new THREE.Group(); scene.add(g);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(W + 12, 6), toon(th.wall, {}, 0));
  wall.position.set(W / 2, 3, -1.2); wall.receiveShadow = true; g.add(wall);
  const trim = part(new RoundedBoxGeometry(W + 12, 0.24, 0.2, 2, 0.06), th.wallTrim, { outline: 0.8 }); trim.position.set(W / 2, 1.3, -1.1); g.add(trim);
  // 左右側牆（讓廚房有包覆感，但不擋視線）
  for (const s of [-1, 1]) {
    const side = new THREE.Mesh(new THREE.PlaneGeometry(H + 4, 6), toon(th.wall, {}, 0));
    side.rotation.y = s * Math.PI / 2 * -1; side.position.set(s < 0 ? -1.6 : W + 1.6, 3, H / 2); side.receiveShadow = true; g.add(side);
  }
  const night = lv.theme === 'night';
  // 窗戶
  for (const wx of [W * 0.22, W * 0.78]) {
    const fr = part(new RoundedBoxGeometry(2.2, 1.6, 0.14, 3, 0.1), '#c98f5a', { outline: 1 }); fr.position.set(wx, 2.6, -1.12); g.add(fr);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.3), new THREE.MeshBasicMaterial({ color: night ? '#46508a' : '#bfe6f2' })); glass.position.set(wx, 2.6, -1.04); g.add(glass);
    const bar = part(new RoundedBoxGeometry(0.08, 1.3, 0.06, 1, 0.02), '#c98f5a', { outline: 0.5 }); bar.position.set(wx, 2.6, -1.0); g.add(bar);
    if (night) for (let i = 0; i < 5; i++) { const st = new THREE.Mesh(new THREE.CircleGeometry(0.03, 6), new THREE.MeshBasicMaterial({ color: '#fff3c4' })); st.position.set(wx - 0.8 + i * 0.4, 2.3 + (i * 37 % 7) * 0.12, -1.02); g.add(st); }
  }
  // 架上的麵包
  const shelf = part(new RoundedBoxGeometry(3.4, 0.1, 0.4, 2, 0.04), '#c98f5a', { outline: 0.7 }); shelf.position.set(W / 2, 2.2, -1.0); g.add(shelf);
  ['roll', 'pineapple_bun', 'bean_bun', 'roll', 'pineapple_bun'].forEach((k, i) => { const m = buildItem({ k }); m.scale.setScalar(1.2); m.position.set(W / 2 - 1.3 + i * 0.65, 2.25, -0.95); g.add(m); });
  // 招牌
  const sign = textSprite('沙沙麵包坊', { size: 72, bg: '#fff6e0', color: '#7a3d2a' }); sign.scale.setScalar(0.62); sign.position.set(W / 2, 3.35, -1.0); g.add(sign);
  // 吊燈／燈籠
  const lamps = [];
  for (let i = 0; i < 3; i++) {
    const x = W * (0.2 + i * 0.3);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 1.2, 4), new THREE.MeshBasicMaterial({ color: '#3b2f2f' })); cord.position.set(x, 4.4, -0.2); g.add(cord);
    const shade = night
      ? part(new THREE.SphereGeometry(0.28, 20, 14), '#e8574a', { outline: 0.8, cast: false })
      : part(new THREE.SphereGeometry(0.26, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), '#f2c14e', { outline: 0.8, cast: false });
    shade.position.set(x, 3.75, -0.2); if (night) shade.scale.set(1, 1.15, 1); g.add(shade);
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 8), new THREE.MeshBasicMaterial({ color: '#fff1c2' })); glow.position.set(x, night ? 3.75 : 3.72, -0.2); g.add(glow);
    lamps.push(shade);
  }
  return { group: g, lamps };
}

export function buildKitchen(scene, lv) {
  const th = THEMES[lv.theme] || THEMES.morning;
  const W = lv.map[0].length, H = lv.map.length;
  const root = new THREE.Group(); scene.add(root);
  // 地板（比廚房大一圈）
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W + 6, H + 6), toon('#ffffff', { map: floorTexture(th, W + 6, H + 6) }, 0));
  floor.rotation.x = -Math.PI / 2; floor.position.set(W / 2, 0, H / 2); floor.receiveShadow = true; root.add(floor);
  const stations = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const ch = lv.map[y][x];
    const type = TILE[ch] || 'floor';
    if (type === 'floor' || type === 'void') { stations.push(null); continue; }
    if (type === 'parade') {
      // 夜市大街：石板＋警示條
      const st = new THREE.Mesh(G('cobble', () => new THREE.PlaneGeometry(1, 1)), toon('#ffffff', { map: cobbleTexture() }, 0));
      st.rotation.x = -Math.PI / 2; st.position.set(x + 0.5, 0.006, y + 0.5); st.receiveShadow = true; root.add(st);
      stations.push({ type, root: st, parts: {} });
      continue;
    }
    const s = buildStation({ type, ch, x, y }, th);
    s.root.position.set(x + 0.5, 0, y + 0.5);
    // 站台面朝廚房裡面（招牌、窗口朝向有地板的一邊）
    const open = [[0, 1, 0], [1, 0, Math.PI / 2], [-1, 0, -Math.PI / 2], [0, -1, Math.PI]].find(([dx, dy]) => { const r = lv.map[y + dy]; const c2 = r && r[x + dx]; return c2 === '.' || c2 === '='; });
    if (open) s.root.rotation.y = open[2];
    // 靠左右牆的站台排成一直列，招牌縮小一點免得疊在一起
    if (open && open[2] !== 0 && open[2] !== Math.PI && s.parts.sign) s.parts.sign.scale.multiplyScalar(0.82);
    // 相鄰兩台一樣的站（例如兩台揉麵台）只留一塊招牌
    if (s.parts.sign && type !== 'crate') {
      const twin = [[-1, 0], [0, -1]].some(([dx, dy]) => { const r = lv.map[y + dy]; return r && TILE[r[x + dx]] === type; });
      if (twin) { const sg = s.parts.sign; if (sg.userData.post) sg.userData.post.removeFromParent(); sg.removeFromParent(); delete s.parts.sign; }
    }
    if (type === 'belt') { const [dx, dy] = BELT_DIR[ch]; s.root.rotation.y = Math.atan2(-dx, -dy); }
    // 牆上的窗口（夾在兩段牆中間、兩邊都是地板的檯子）：黃色檯面，一眼看得出「東西從這裡傳」
    const at = (dx, dy) => { const r = lv.map[y + dy]; return r ? r[x + dx] : undefined; };
    const floorish = (c2) => c2 === '.' || c2 === '=';
    if (type === 'counter' && ((at(0, -1) === '|' || at(0, 1) === '|') && floorish(at(-1, 0)) && floorish(at(1, 0)) || (at(-1, 0) === '|' || at(1, 0) === '|') && floorish(at(0, -1)) && floorish(at(0, 1)))) {
      const mat = part(G('winMat', () => new RoundedBoxGeometry(0.84, 0.04, 0.84, 2, 0.02)), '#f6cf6e', { outline: 0.5 });
      mat.position.set(x + 0.5, COUNTER_H + 0.01, y + 0.5); root.add(mat);
    }
    s.type = type; s.x = x; s.y = y;
    root.add(s.root); stations.push(s);
  }
  const back = buildBackdrop(root, lv, th, W, H);
  const boards = []; root.traverse((o) => { if (o.userData.billboard) boards.push(o); });
  for (const l of back.lamps) l.userData.dyn = true;
  mergeStatic(root);
  return { root, stations, theme: th, W, H, lamps: back.lamps, boards };
}

// 靜態的檯面、站台合併成少數幾個大網格（同材質、同陰影設定一組），手機也跑得動
function mergeStatic(root) {
  root.updateMatrixWorld(true);
  const groups = new Map(), victims = [];
  const skip = (o) => { for (let q = o; q && q !== root; q = q.parent) if (q.userData.dyn || q.userData.billboard) return true; return false; };
  root.traverse((o) => {
    if (!o.isMesh || skip(o) || Array.isArray(o.material)) return;
    const g = o.geometry; if (!g.attributes.position || !g.attributes.normal || !g.attributes.uv) return;
    const key = o.material.uuid + '|' + o.castShadow + '|' + o.receiveShadow + '|' + (g.index ? 1 : 0);
    if (!groups.has(key)) groups.set(key, { mat: o.material, cast: o.castShadow, receive: o.receiveShadow, geos: [] });
    const c = g.clone(); c.applyMatrix4(o.matrixWorld);
    for (const k of Object.keys(c.attributes)) if (!['position', 'normal', 'uv'].includes(k)) c.deleteAttribute(k);
    groups.get(key).geos.push(c); victims.push(o);
  });
  for (const o of victims) { o.removeFromParent(); }
  for (const { mat, cast, receive, geos } of groups.values()) {
    const merged = mergeGeometries(geos, false);
    if (!merged) continue;
    const m = new THREE.Mesh(merged, mat); m.castShadow = cast; m.receiveShadow = receive;
    m.raycast = () => {};
    root.add(m);
  }
}
