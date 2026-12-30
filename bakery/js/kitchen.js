// 廚房場景：照關卡地圖蓋出檯面、站台、地板、背景牆與擺設
// 風格：溫暖木頭＋奶油白櫃子＋紅磚烤箱，像繪本裡的街角麵包店；所有東西圓角、有外框。
import * as THREE from 'three';
import { RoundedBoxGeometry } from '../vendor/RoundedBoxGeometry.js';
import { toon, addOutline, part } from './toon.js';
import { buildItem } from './items.js';
import { CRATE_ITEM, TILE, BELT_DIR } from './rules.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { slabFromCells, benchTexture, brickTexture, floorTexture, FLOOR_MARGIN, FLOOR_FRONT, cabinetFace, towel, buildShop } from './decor.js';

export const COUNTER_H = 0.78; // 原本 0.92 太高：站在前排檯子後面的角色只剩一顆頭（老闆 12/30 試玩）
const WALL_H = 1.3;
// 每個主題一組顏色：櫃子是主色，牆與地板讓路；地板用中間調，灰、咖啡、橘、綠、白的角色站上去都分得出來
const DAY = {
  sunPatch: 'rgba(255,226,150,0.14)',
  under: '#9b663f',
  brush: 'rgba(255,255,255,0.09)',
  grout: '#c9a27c', plank: ['#b98455', '#b07b4d', '#c08c5d', '#a97447'], plankLine: 'rgba(84,48,24,0.42)', ao: 'rgba(92,50,28,0.62)', wood: '#b9783f',
  pool: 'rgba(255,240,196,0.30)', edge: 'rgba(96,52,30,0.30)', wallTop: 'rgba(120,70,40,0.16)', wallLow: 'rgba(255,236,196,0.25)',
};
export const THEMES = {
  morning: { ...DAY, sky: '#f6dcb4', floorA: '#f0d3a4', floorB: '#e2b483', wall: '#f7e3c2', wains: '#8fb39a', wallTrim: '#c96f4b', cab: '#86ad93', cab2: '#9cc0a7', cabDark: '#5f8570', accent: '#e07a5f', rug: ['#c9604a', '#ffe3b8'], hemi: ['#fff3df', '#d9b79a', 1.3], sun: ['#ffefd2', 1.75], fog: '#f6dcb4' },
  noon: { ...DAY, sky: '#e9e2cb', floorA: '#ecdcb8', floorB: '#bfd0b8', grout: '#b3a27f', wall: '#f5ead2', wains: '#dba880', wallTrim: '#c96f4b', cab: '#6fa3a8', cab2: '#86b7ba', cabDark: '#4b7c82', accent: '#f0b24a', rug: ['#4f8a90', '#ffe9bf'], hemi: ['#ffffff', '#d8c9ac', 1.32], sun: ['#fff6e4', 1.8], fog: '#e9e2cb' },
  night: { ...DAY, sunPatch: null, under: '#573c4e', brush: 'rgba(200,200,255,0.022)', sky: '#2c3460', floorA: '#c9a98f', floorB: '#a98a86', grout: '#806a78', plank: ['#7d5a58', '#765354', '#86625c', '#704e50'], plankLine: 'rgba(40,22,44,0.5)', ao: 'rgba(38,20,52,0.72)', wood: '#a8683f', pool: 'rgba(255,190,110,0.30)', edge: 'rgba(34,24,70,0.52)',
    wall: '#56558c', wains: '#3f4478', wallTop: 'rgba(20,16,52,0.45)', wallLow: 'rgba(255,170,100,0.16)', wallTrim: '#a8566a', cab: '#8a4d63', cab2: '#a3607a', cabDark: '#613248', accent: '#ee5f4c', rug: ['#8c3f56', '#ffc978'], hemi: ['#cfd2ff', '#8d6f92', 1.2], sun: ['#ffd9a8', 1.25], fog: '#2c3460' },
};

const geo = new Map();
const G = (k, f) => { if (!geo.has(k)) geo.set(k, f()); return geo.get(k); };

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
// 檯面（櫃體、木板）整排連成一塊，由 buildKitchen 一次做好；站台只負責自己檯面上的東西
const topMat = (color, w = 0.86, d = 0.8) => { const m = part(G(`mat${w}${d}`, () => new RoundedBoxGeometry(w, 0.03, d, 1, 0.014)), color, { outline: 0.5, cast: false }); m.position.y = COUNTER_H + 0.012; return m; };

// 招牌（canvas 字）：繁中、圓體感
// 字型用網頁本來就載入的粉圓體；字型比關卡晚到時會重畫一次（以前指定的字型沒有載入，每台裝置看到的字都不同）
export function textSprite(text, { size = 64, color = '#3b2f2f', bg = '#fffaf0', pad = 18, border = '#3b2f2f', w = null } = {}) {
  const cv = document.createElement('canvas'), g = cv.getContext('2d');
  const font = `${size}px "Huninn","PingFang TC","Noto Sans TC",sans-serif`;
  g.font = font;
  const tw = w || Math.max(g.measureText(text).width, size * text.length);
  cv.width = Math.ceil(tw + pad * 2 + 12); cv.height = Math.ceil(size * 1.35 + pad * 2);
  const draw = () => {
    g.clearRect(0, 0, cv.width, cv.height); g.font = font; g.lineJoin = 'round';
    const r = Math.min(cv.height / 2 - 4, size * 0.42);
    if (bg) { g.fillStyle = bg; g.strokeStyle = border; g.lineWidth = 7; g.beginPath(); g.roundRect(6, 6, cv.width - 12, cv.height - 12, r); g.fill(); g.stroke(); }
    g.fillStyle = color; g.strokeStyle = color; g.lineWidth = size * 0.045; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, cv.width / 2, cv.height / 2 + size * 0.04); g.strokeText(text, cv.width / 2, cv.height / 2 + size * 0.04);
  };
  draw();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (document.fonts && !document.fonts.check(font, text)) document.fonts.load(font, text).then(() => { draw(); t.needsUpdate = true; }).catch(() => {});
  const m = new THREE.Mesh(new THREE.PlaneGeometry(cv.width / cv.height, 1), new THREE.MeshBasicMaterial({ map: t, transparent: true }));
  m.userData.billboard = true;
  return m;
}

// 站台小招牌：插在檯面後緣的木棒＋字牌（12/15 稽查 P1-05：揉麵台、水槽、垃圾桶、盤子原本沒有名字，新手分不出來）
function stationSign(root, text, { bg = '#fffaf0', y = COUNTER_H, scale = 0.78 } = {}) {
  const post = part(G('signPost', () => new THREE.CylinderGeometry(0.025, 0.025, 0.5, 8)), '#b9783f', { outline: 0.5 }); post.position.set(0, y + 0.25, -0.36); root.add(post);
  const sign = textSprite(text, { size: 64, bg }); sign.scale.setScalar(scale); sign.position.set(0, y + 0.88, -0.34); root.add(sign);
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

// 一個站台。回傳 { root, slot（放東西的高度位置）, parts（會動的零件） }
function buildStation(c, th) {
  const root = new THREE.Group();
  const parts = {};
  const slotY = COUNTER_H;
  switch (c.type) {
    case 'counter': break;
    case 'belt': {
      // 輸送帶：櫃體＋兩側滾筒＋會一格一格前進的帶面（本地 -z ＝前進方向）
            const band = new THREE.Mesh(G('beltTop', () => new THREE.PlaneGeometry(0.84, 1.0)), toon('#ffffff', { map: beltTexture() }, 0));
      band.rotation.x = -Math.PI / 2; band.position.y = COUNTER_H + 0.012; band.receiveShadow = true; root.add(band);
      for (const sx of [-1, 1]) {
        const rail = part(G('beltRail', () => new RoundedBoxGeometry(0.1, 0.1, 1.02, 2, 0.04)), '#e3b45f', { outline: 0.6 });
        rail.position.set(sx * 0.45, COUNTER_H + 0.03, 0); root.add(rail);
      }
      break;
    }
    case 'wall': break; // 磚牆整段連在一起，buildKitchen 做
    case 'crate': {
      const box = part(G('crate', () => new RoundedBoxGeometry(0.8, 0.26, 0.74, 1, 0.03)), '#9a6a42', { outline: 0.8 });
      box.position.y = COUNTER_H + 0.13; root.add(box);
      for (const y of [0.07, 0.19]) { const sl = part(G('crateS', () => new RoundedBoxGeometry(0.84, 0.095, 0.78, 1, 0.02)), '#e3ab69', { outline: 0.4 }); sl.position.y = COUNTER_H + y; root.add(sl); }
      // 箱子裡堆的食材
      const k = CRATE_ITEM[c.ch];
      // 菠蘿皮是扁的，以前整片沉在箱子裡看不到，墊高並斜著疊
      for (const [dx, dz, s] of [[-0.17, -0.1, 0.95], [0.17, -0.12, 0.9], [0, 0.13, 1]]) {
        const flat = k === 'crust', m = buildItem({ k }); m.scale.setScalar(flat ? s * 1.15 : s); if (flat) m.rotation.set(0.35, dx * 4, dx * 1.2); m.position.set(dx, COUNTER_H + (flat ? 0.27 : 0.2), dz); root.add(m);
      }
      // 正面的牌子
      const names = { F: '麵粉', R: '紅豆', C: '酥皮', S: '草莓', Y: '奶油' };
      // 站在箱子後面的小招牌（從鏡頭看得到）
      parts.sign = stationSign(root, names[c.ch]);
      parts.box = box;
      break;
    }
    case 'knead': {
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
      const base = part(G('ovenBase', () => new RoundedBoxGeometry(0.98, 0.62, 0.94, 2, 0.06)), '#ffffff', { outline: 0.9, mat: toon('#ffffff', { map: brickTexture() }) }); base.position.y = 0.31; root.add(base);
      // 底下的柴火洞
      const hole = new THREE.Mesh(G('ovenHole', () => new RoundedBoxGeometry(0.56, 0.36, 0.03, 1, 0.012)), toon('#4a2a22', {}, 0)); hole.position.set(0, 0.24, 0.465); root.add(hole);
      for (const [lx, ly] of [[-0.15, 0.13], [0.0, 0.13], [0.15, 0.13], [-0.075, 0.25], [0.075, 0.25]]) { const lg = part(G('log', () => new THREE.CylinderGeometry(0.07, 0.07, 0.06, 12)), '#d9a164', { outline: 0.4, cast: false }); lg.rotation.x = Math.PI / 2; lg.position.set(lx, ly, 0.49); root.add(lg); }
      const dome = part(G('ovenDome', () => { const g2 = new THREE.SphereGeometry(0.5, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2); const u = g2.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 5, u.getY(i) * 3.4); return g2; }), '#ffffff', { outline: 1, mat: toon('#ffffff', { map: brickTexture() }) });
      dome.scale.set(0.98, 1.05, 0.92); dome.position.y = 0.6; root.add(dome);
      const ring = part(G('ovenRing', () => new THREE.CylinderGeometry(0.5, 0.5, 0.09, 28)), '#e8c9a8', { outline: 0.8 }); ring.scale.set(1.0, 1, 0.95); ring.position.y = 0.62; root.add(ring);
      // 窗：黑鐵拱門
      const winM = new THREE.MeshBasicMaterial({ color: '#4a2a22' });
      const win = new THREE.Mesh(G('ovenWin', () => new THREE.CircleGeometry(0.23, 24, 0, Math.PI)), winM); win.position.set(0, 0.67, 0.475); root.add(win);
      const frame = part(G('ovenFrame', () => new THREE.TorusGeometry(0.23, 0.04, 8, 24, Math.PI)), '#5c4a48', { outline: 0.5, cast: false }); frame.position.set(0, 0.67, 0.475); root.add(frame);
      const chim = part(G('chim', () => new THREE.CylinderGeometry(0.085, 0.1, 0.36, 14)), '#5c4a48', { outline: 0.8 }); chim.position.set(0.2, 1.2, -0.18); root.add(chim);
      const cap = part(G('chimC', () => new THREE.CylinderGeometry(0.125, 0.125, 0.06, 14)), '#e3b45f', { outline: 0.5 }); cap.position.set(0.2, 1.38, -0.18); root.add(cap);
      parts.win = winM; parts.dome = dome; parts.chim = chim; dome.userData.dyn = true; win.userData.dyn = true;
      break;
    }
    case 'plates': {
      root.add(topMat('#8cc3cf'));
      const stack = new THREE.Group(); stack.position.y = COUNTER_H; root.add(stack);
      parts.stack = stack;
      break;
    }
    case 'sink': {
      root.add(topMat('#b9c9cc', 0.92, 0.84));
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
      root.add(topMat('#f3bd55'));
      // 出餐口：小拱門＋鈴鐺＋招牌
      for (const s of [-1, 1]) { const post = part(G('post', () => new RoundedBoxGeometry(0.1, 0.9, 0.1, 2, 0.03)), '#b9783f', { outline: 0.6 }); post.position.set(s * 0.42, COUNTER_H + 0.45, -0.3); root.add(post); }
      for (let i = 0; i < 5; i++) { const awn = part(G('awn', () => new RoundedBoxGeometry(0.23, 0.17, 0.44, 1, 0.05)), i % 2 ? '#fff4e0' : '#e0614a', { outline: 0.6 }); awn.position.set(-0.44 + i * 0.22, COUNTER_H + 0.95, -0.2); awn.rotation.x = 0.18; root.add(awn); }
      const bell = part(G('bell', () => new THREE.SphereGeometry(0.09, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2)), '#f2c14e', { outline: 0.6 }); bell.position.set(0.3, COUNTER_H + 0.02, 0.25); root.add(bell);
      const sign = textSprite('出餐', { size: 64, bg: '#fff6d8' }); sign.scale.setScalar(0.84); sign.position.set(0, COUNTER_H + 1.5, -0.2); root.add(sign);
      parts.bell = bell; parts.sign = sign;
      break;
    }
    case 'trash': {
      const bin = part(G('bin', () => new THREE.CylinderGeometry(0.36, 0.3, 0.7, 24)), '#8fb98b', { outline: 0.9 }); bin.position.y = 0.35; root.add(bin);
      const lid = part(G('lid', () => new THREE.CylinderGeometry(0.39, 0.39, 0.08, 24)), '#6e9c6a', { outline: 0.8 }); lid.position.y = 0.74; root.add(lid);
      const h = part(G('lidH', () => new RoundedBoxGeometry(0.22, 0.06, 0.08, 2, 0.02)), '#4e7a4b', { outline: 0.5 }); h.position.y = 0.8; root.add(h);
      parts.lid = lid;
      parts.sign = stationSign(root, '垃圾', { bg: '#eef5ea', y: 0.84, scale: 0.72 });
      break;
    }
    case 'return': {
      root.add(topMat('#a08a72'));
      const hatch = part(G('hatch', () => new RoundedBoxGeometry(0.8, 0.5, 0.12, 2, 0.04)), '#8f7b66', { outline: 0.7 }); hatch.position.set(0, COUNTER_H + 0.25, -0.42); root.add(hatch);
      const sign = textSprite('回收', { size: 64, bg: '#f4ece2' }); sign.scale.setScalar(0.78); sign.position.set(0, COUNTER_H + 0.92, -0.36); root.add(sign);
      const stack = new THREE.Group(); stack.position.y = COUNTER_H; root.add(stack);
      parts.stack = stack;
      break;
    }
  }
  return { root, slotY, parts };
}

// 檯面：同一排的櫃子、木板連成一塊，朝玩家的那一面每格換花樣（門、抽屜、開放層架）
function buildCounters(root, lv, th, W, H, typeAt) {
  const cells = [], walls = [], NOT = new Set(['floor', 'parade', 'void', 'out', 'oven', 'trash', 'wall']);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const t = typeAt(x, y); if (t === 'wall') walls.push([x, y]); else if (!NOT.has(t)) cells.push([x, y]); }
  root.add(slabFromCells(cells, { y0: 0, y1: 0.13, inset: 0.12, r: 0.1, bevel: 0.01, mat: toon('#5b4038', {}, 0), outline: 0 }));
  root.add(slabFromCells(cells, { y0: 0.1, y1: COUNTER_H - 0.08, inset: 0.045, r: 0.1, bevel: 0.015, mat: toon(th.cab), outline: 0.7 }));
  const bench = benchTexture(); bench.repeat.set(0.25, 0.25);
  root.add(slabFromCells(cells, { y0: COUNTER_H - 0.12, y1: COUNTER_H, inset: 0.0, r: 0.16, bevel: 0.03, mat: toon('#ffffff', { map: bench }), outline: 0.9 }));
  // 隔間的磚牆：矮磚牆＋木頭壓頂
  root.add(slabFromCells(walls, { y0: 0, y1: WALL_H - 0.12, inset: 0.12, r: 0.06, bevel: 0.02, mat: toon('#ffffff', { map: brickTexture() }), outline: 0.8 }));
  root.add(slabFromCells(walls, { y0: WALL_H - 0.14, y1: WALL_H, inset: 0.05, r: 0.12, bevel: 0.03, mat: toon(th.wood), outline: 0.9 }));
  const open = (t) => t === 'floor' || t === 'parade' || t === 'out' || t === 'void';
  let n = 0;
  for (const [x, y] of cells) {
    // 鏡頭在正前方：朝前的面都看得到，左右只看得到朝中間的那面，朝後的永遠看不到
    const faces = [];
    if (open(typeAt(x, y + 1))) faces.push([0, y === H - 1]);
    if (open(typeAt(x + 1, y)) && x < W / 2) faces.push([Math.PI / 2, false]);
    if (open(typeAt(x - 1, y)) && x > W / 2) faces.push([-Math.PI / 2, false]);
    for (const [rot, front] of faces) {
      const k = (x * 5 + y * 3 + (front ? 1 : 0)) % 7;
      const kind = front ? (k === 0 || k === 3 ? 'shelf' : k === 5 ? 'drawers' : 'door') : (k === 2 ? 'shelf' : k === 4 || k === 6 ? 'drawers' : 'door');
      const f = cabinetFace(kind, th, x * 13 + y * 7); if (kind === 'door' && n++ % 5 === 2) f.add(towel(th.accent));
      f.position.set(x + 0.5, 0, y + 0.5); f.scale.y = COUNTER_H / 0.92; f.rotation.y = rot; root.add(f);
    }
  }
}

export function buildKitchen(scene, lv) {
  const th = THEMES[lv.theme] || THEMES.morning;
  const W = lv.map[0].length, H = lv.map.length;
  const root = new THREE.Group(); scene.add(root);
  const typeAt = (x, y) => { const r = lv.map[y]; const c = r && r[x]; return c === undefined ? 'out' : TILE[c] || 'floor'; };
  const SOFT = new Set(['floor', 'parade', 'void', 'out']);
  const solid = (x, y) => !SOFT.has(typeAt(x, y));
  // 地板（比廚房大一圈）
  const FM = FLOOR_MARGIN, floorTex = floorTexture(th, W, H, lv.map, solid);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W + FM * 2, H + FM + FLOOR_FRONT), new THREE.MeshToonMaterial({ map: floorTex, gradientMap: toon('#ffffff').gradientMap }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(W / 2, 0, (H + FLOOR_FRONT - FM) / 2); floor.receiveShadow = true; root.add(floor);
  const under = new THREE.Mesh(new THREE.PlaneGeometry(90, 60), toon(th.under, {}, 0)); under.rotation.x = -Math.PI / 2; under.position.set(W / 2, -0.05, H / 2 + 20); root.add(under);
  buildCounters(root, lv, th, W, H, typeAt);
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
    // 最前排的站台：招牌改掛在朝玩家的櫃面上。立在檯面上會剛好擋住後面的角色
    if (open && open[2] === Math.PI && y === H - 1 && s.parts.sign) { const sg = s.parts.sign; if (sg.userData.post) { sg.userData.post.removeFromParent(); sg.userData.post = null; } sg.position.set(0, 0.42, -0.72); sg.scale.setScalar(0.62); }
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
  const back = buildShop(root, lv, th, W, H, textSprite('沙沙麵包坊', { size: 96, bg: null, border: null, color: '#7a3d2a' }));
  const boards = []; root.traverse((o) => { if (o.userData.billboard) boards.push(o); });
  for (const l of back.lamps) l.userData.dyn = true;
  mergeStatic(root);
  // 換關時把這一關專用的大網格與地板貼圖還給顯示卡（手機連玩很多關才不會越來越吃記憶體）
  const dispose = () => { root.traverse((o) => { if (o.userData.owned) o.geometry.dispose(); }); floorTex.dispose(); };
  return { root, stations, theme: th, W, H, lamps: back.lamps, boards, dispose };
}

// 靜態的檯面、站台、擺設合併成少數幾個大網格。素色零件把顏色寫進頂點，全部併成一個，擺再多也只多一次繪圖
const paintMats = new Map();
function paintMat(m) { // 素色卡通材質 → 共用的「看頂點顏色」版本；有貼圖、透明、自發光的回傳 null
  if (!m.isMeshToonMaterial || m.map || m.transparent || m.side !== THREE.FrontSide || m.emissive.getHex()) return null;
  const rim = Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey') ? parseFloat(m.customProgramCacheKey().slice(3)) : 0;
  if (!paintMats.has(rim)) paintMats.set(rim, toon('#ffffff', { vertexColors: true }, rim));
  return paintMats.get(rim);
}
function mergeStatic(root) {
  root.updateMatrixWorld(true);
  const groups = new Map(), victims = [];
  const skip = (o) => { for (let q = o; q && q !== root; q = q.parent) if (q.userData.dyn || q.userData.billboard) return true; return false; };
  root.traverse((o) => {
    if (!o.isMesh || skip(o) || Array.isArray(o.material) || o.material.transparent) return;
    const g = o.geometry; if (!g.attributes.position || !g.attributes.normal || !g.attributes.uv) return;
    const pm = paintMat(o.material), mat = pm || o.material;
    const key = mat.uuid + '|' + o.castShadow + '|' + o.receiveShadow;
    if (!groups.has(key)) groups.set(key, { mat, cast: o.castShadow, receive: o.receiveShadow, geos: [] });
    const c = g.clone(); c.applyMatrix4(o.matrixWorld);
    for (const k of Object.keys(c.attributes)) if (!['position', 'normal', 'uv'].includes(k)) c.deleteAttribute(k);
    const n = c.attributes.position.count;
    if (!c.index) c.setIndex([...Array(n).keys()]);
    if (pm) { const col = o.material.color, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; } c.setAttribute('color', new THREE.BufferAttribute(a, 3)); }
    groups.get(key).geos.push(c); victims.push(o);
  });
  // 有子物件（外框）的零件：子物件自己也在名單裡，一起收掉
  for (const o of victims) o.removeFromParent();
  for (const { mat, cast, receive, geos } of groups.values()) {
    const merged = mergeGeometries(geos, false); for (const g of geos) g.dispose();
    if (!merged) continue;
    const m = new THREE.Mesh(merged, mat); m.castShadow = cast; m.receiveShadow = receive; m.userData.owned = true;
    m.raycast = () => {};
    root.add(m);
  }
}
