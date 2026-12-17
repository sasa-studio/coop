// 浪港市的「資料」：道路、街區、每一棟樓、店家、碰撞框、路口。純資料，不碰 three.js（node 測試可跑）。
// 城市是虛構的台灣港都：舊城騎樓、廟口、夜市廣場、公園、南邊港口。
import { rng } from './util.js';

// 東西向的路（z 固定）與南北向的街（x 固定）
export const ROAD_NAMES_X = ['山腳路', '民生路', '中山路', '成功路', '信義路', '海港路', '漁港路'];
export const ROAD_NAMES_Z = ['媽祖街', '打鐵街', '米粉街', '燈籠街', '魚丸街', '豆花街', '燈塔街'];

// 招牌字（直立招牌、店名）。food=可以接外送的店
export const SIGNS = [
  { t: '牛肉麵', food: 1, c: '#e8574a' }, { t: '珍珠奶茶', food: 1, c: '#7b5a3a' }, { t: '滷肉飯', food: 1, c: '#c0392b' },
  { t: '雞排', food: 1, c: '#f0a030' }, { t: '豆花', food: 1, c: '#5b8fb9' }, { t: '早餐店', food: 1, c: '#f2c14e' },
  { t: '水煎包', food: 1, c: '#d35400' }, { t: '鹽酥雞', food: 1, c: '#8e44ad' }, { t: '便當', food: 1, c: '#2e8b57' },
  { t: '麵包店', food: 1, c: '#c9823a' }, { t: '咖啡', food: 1, c: '#5d4037' }, { t: '魚丸湯', food: 1, c: '#1f7a8c' },
  { t: '藥局', c: '#27ae60' }, { t: '診所', c: '#2980b9' }, { t: '眼鏡行', c: '#34495e' }, { t: '五金行', c: '#7f8c8d' },
  { t: '機車行', c: '#e67e22' }, { t: '水電行', c: '#16a085' }, { t: '補習班', c: '#c0392b' }, { t: '理髮', c: '#9b59b6' },
  { t: '洗衣店', c: '#3498db' }, { t: '當舖', c: '#2c3e50' }, { t: '金紙香舖', c: '#d4a017' }, { t: '檳榔', c: '#1abc9c' },
];

// 磁磚外牆色（台灣常見二丁掛：米白、淡粉、灰、淺綠、磚紅）
export const WALLS = ['#efe4d0', '#e8d2c4', '#d9d6cf', '#cfdccd', '#e4c9a8', '#d8c3b5', '#f1ead8', '#c9b8a3', '#dfe3e6'];

export function buildCity(cfg) {
  const R = cfg.road, B = cfg.block, G = cfg.grid, SW = cfg.sidewalk, S = B + R;
  const r = rng(cfg.seed);
  const P = (i) => i * S;                         // 第 i 條路的中心線座標
  const size = G * S;
  const blocks = [], lots = [], colliders = [], shops = [], props = { trees: [], parked: [], lamps: [], tanks: [], ac: [], stalls: [], lanterns: [], containers: [], benches: [] };
  const special = {};
  const types = {};
  // 指定特殊街區（固定位置，方便記路）
  types['2,1'] = 'temple'; types['1,3'] = 'market'; types['3,2'] = 'park';
  for (let bx = 0; bx < G; bx++) types[`${bx},${G - 1}`] = 'port';
  types['2,4'] = 'port';

  const addCol = (x0, z0, x1, z1, tag = 'b') => colliders.push({ x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1), tag });

  for (let bz = 0; bz < G; bz++) for (let bx = 0; bx < G; bx++) {
    const x0 = P(bx) + R / 2, x1 = P(bx + 1) - R / 2, z0 = P(bz) + R / 2, z1 = P(bz + 1) - R / 2;
    const type = types[`${bx},${bz}`] || 'old';
    const blk = { bx, bz, x0, x1, z0, z1, type };
    blocks.push(blk);
    const ix0 = x0 + SW, ix1 = x1 - SW, iz0 = z0 + SW, iz1 = z1 - SW;   // 人行道內側

    if (type === 'old' || type === 'port' || type === 'temple' || type === 'market') {
      // 沿四邊排一棟一棟的透天厝；port 是大倉庫；temple 南面空出廟埕；market 中間空出廣場
      const deep = type === 'port' ? 16 : 13;
      const edges = [
        { dir: [0, -1], ax: 'x', a0: ix0, a1: ix1, line: iz0 },          // 北面：臨北邊的路，門朝 -z
        { dir: [0, 1], ax: 'x', a0: ix0, a1: ix1, line: iz1 },           // 南面
        { dir: [-1, 0], ax: 'z', a0: iz0 + deep, a1: iz1 - deep, line: ix0 },
        { dir: [1, 0], ax: 'z', a0: iz0 + deep, a1: iz1 - deep, line: ix1 },
      ];
      for (const e of edges) {
        if (type === 'temple' && e.dir[1] === 1) continue;
        if (type === 'market' && (e.dir[1] === 1 || e.dir[0] === 1)) continue;
        let a = e.a0;
        while (a < e.a1 - 3) {
          let w = type === 'port' ? r.range(10, 16) : r.range(4.2, 7.2);
          if (e.a1 - (a + w) < 3.5) w = e.a1 - a;
          const mid = a + w / 2;
          const big = type === 'port';
          const floors = big ? r.int(1, 2) : (r.int(2, 4) + (r() < 0.22 ? r.int(2, 5) : 0));
          const arcade = !big && r() < 0.78;
          const lot = {
            ax: e.ax, dir: e.dir, w, d: big ? deep : r.range(10, deep), floors, arcade,
            fh: big ? 6 : 3.2, wall: big ? r.pick(['#a9b7c0', '#c7b28e', '#9fb0a1', '#c9a487']) : r.pick(WALLS),
            big, sign: -1, shop: -1,
          };
          // 前緣中心點（貼著人行道）
          if (e.ax === 'x') { lot.fx = mid; lot.fz = e.line; } else { lot.fx = e.line; lot.fz = mid; }
          // 佔地矩形（往內延伸 d）
          const inX = -e.dir[0], inZ = -e.dir[1];
          const hx = e.ax === 'x' ? w / 2 : 0, hz = e.ax === 'z' ? w / 2 : 0;
          const bx0 = lot.fx - hx, bx1 = lot.fx + hx, bz0 = lot.fz - hz, bz1 = lot.fz + hz;
          lot.rect = { x0: Math.min(bx0, bx0 + inX * lot.d), x1: Math.max(bx1, bx1 + inX * lot.d), z0: Math.min(bz0, bz0 + inZ * lot.d), z1: Math.max(bz1, bz1 + inZ * lot.d) };
          // 騎樓：一樓往內退，可以騎進去（但騎樓不准騎車 → 會被開單）
          const ad = arcade ? cfg.arcadeDepth : 0;
          lot.ad = ad;
          const cx0 = lot.rect.x0 + (e.dir[0] < 0 ? ad : 0), cx1 = lot.rect.x1 - (e.dir[0] > 0 ? ad : 0);
          const cz0 = lot.rect.z0 + (e.dir[1] < 0 ? ad : 0), cz1 = lot.rect.z1 - (e.dir[1] > 0 ? ad : 0);
          addCol(cx0, cz0, cx1, cz1);
          if (arcade) {
            // 騎樓柱子：每棟兩側各一根
            for (const side of [-1, 1]) {
              const px = lot.fx + inX * 0.3 + (e.ax === 'x' ? side * (w / 2 - 0.25) : 0);
              const pz = lot.fz + inZ * 0.3 + (e.ax === 'z' ? side * (w / 2 - 0.25) : 0);
              addCol(px - 0.25, pz - 0.25, px + 0.25, pz + 0.25, 'pillar');
            }
            lot.arcadeRect = arcadeRect(lot, ad);
          }
          if (!big && r() < 0.62) lot.sign = r.int(0, SIGNS.length - 1);
          if (!big && r() < 0.5) props.tanks.push({ x: lot.fx + inX * lot.d * 0.6, z: lot.fz + inZ * lot.d * 0.6, y: lot.floors * lot.fh, k: r.int(0, 1) });
          lots.push(lot);
          // 門口停一排機車（台灣日常）
          if (!big && r() < 0.45) {
            const n = Math.max(1, Math.floor(w / 0.9) - 1);
            for (let k = 0; k < n; k++) {
              const off = -w / 2 + 0.7 + k * 0.85;
              props.parked.push({ x: lot.fx + e.dir[0] * 1.6 + (e.ax === 'x' ? off : 0), z: lot.fz + e.dir[1] * 1.6 + (e.ax === 'z' ? off : 0), rot: Math.atan2(e.dir[0], e.dir[1]) + Math.PI + r.range(-0.15, 0.15), c: r.int(0, 7) });
            }
          }
          a += w;
        }
      }
      // 街區核心（後巷、天井）不能進
      if (type !== 'market' && type !== 'temple') addCol(ix0 + 6, iz0 + 6, ix1 - 6, iz1 - 6, 'core');
    }

    if (type === 'temple') {
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2 + 2;
      special.temple = { x: cx, z: cz, w: 16, d: 11 };
      addCol(cx - 8, cz - 5.5, cx + 8, cz + 5.5, 'temple');
      addCol(ix0, iz0, ix1, iz0 + 9, 'core');
      props.lanterns.push({ x0: cx - 10, z0: cz + 9, x1: cx + 10, z1: cz + 9, n: 9 });
      // 香爐
      special.burner = { x: cx, z: cz + 9 };
      addCol(cx - 0.8, cz + 8.2, cx + 0.8, cz + 9.8, 'prop');
    }
    if (type === 'market') {
      // 夜市廣場：三排攤車，中間兩條走道，騎得進去
      special.market = { x0: ix0, x1: ix1, z0: iz0 + 13, z1: iz1 };
      const rows = [iz0 + 18, iz0 + 26.5];
      for (const rz of rows) {
        for (let x = ix0 + 3; x < ix1 - 14; x += 4.2) {
          const s = { x: x + 1.6, z: rz, w: 3.2, d: 2.2, c: r.int(0, 5), sign: r.pick([0, 1, 3, 4, 6, 7, 11]) };
          props.stalls.push(s);
          addCol(s.x - s.w / 2, s.z - s.d / 2, s.x + s.w / 2, s.z + s.d / 2, 'stall');
        }
        props.lanterns.push({ x0: ix0 + 2, z0: rz - 3.4, x1: ix1 - 13, z1: rz - 3.4, n: 12 });
      }
    }
    if (type === 'park') {
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      special.park = { x: cx, z: cz };
      addCol(cx - 7, cz - 5, cx + 7, cz + 5, 'pond');
      for (let k = 0; k < 26; k++) {
        const a = r() * Math.PI * 2, d = r.range(10, B / 2 - 6);
        const tx = cx + Math.cos(a) * d, tz = cz + Math.sin(a) * d * 0.9;
        props.trees.push({ x: tx, z: tz, s: r.range(1.0, 1.5), k: r.int(0, 2) });
        addCol(tx - 0.4, tz - 0.4, tx + 0.4, tz + 0.4, 'tree');
      }
      for (let k = 0; k < 4; k++) props.benches.push({ x: cx + (k % 2 ? 10 : -10), z: cz + (k < 2 ? 9 : -9), rot: 0 });
    }
  }

  // 行道樹與路燈（人行道外緣）
  for (const blk of blocks) {
    if (blk.type === 'park') continue;
    for (const z of [blk.z0 + 0.9, blk.z1 - 0.9]) for (let x = blk.x0 + 6; x < blk.x1 - 4; x += 11) {
      if (r() < 0.55) { props.trees.push({ x, z, s: r.range(0.75, 1.0), k: r.int(0, 2) }); addCol(x - 0.3, z - 0.3, x + 0.3, z + 0.3, 'tree'); }
      else if (r() < 0.6) { props.lamps.push({ x, z, rot: z < (blk.z0 + blk.z1) / 2 ? Math.PI : 0 }); addCol(x - 0.15, z - 0.15, x + 0.15, z + 0.15, 'lamp'); }
    }
  }

  // 港口：南邊海岸的貨櫃（在最南的路以南）
  const shoreZ = P(G) + R / 2 + 4;
  for (let k = 0; k < 14; k++) {
    const cx = 18 + k * 19 + r.range(-2, 2);
    const h = r.int(1, 3);
    props.containers.push({ x: cx, z: shoreZ + 6, h, c: r.int(0, 4), rot: r() < 0.5 ? 0 : 0.04 });
  }
  addCol(-20, shoreZ, size + 20, shoreZ + 60, 'sea');
  // 外圍邊界（城市外是假的樓群與山）
  addCol(-80, -80, -R / 2 - 2, size + 80, 'edge'); addCol(size + R / 2 + 2, -80, size + 80, size + 80, 'edge');
  addCol(-80, -80, size + 80, -R / 2 - 2, 'edge');

  // 店家（可以接外送的地方）：有食物招牌的騎樓店
  lots.forEach((l, i) => { if (l.sign >= 0 && SIGNS[l.sign].food) { l.shop = shops.length; shops.push({ lot: i, name: SIGNS[l.sign].t, x: l.fx + l.dir[0] * 1.8, z: l.fz + l.dir[1] * 1.8 }); } });

  // 路口
  const inters = [];
  for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) inters.push({ i, j, x: P(i), z: P(j), offset: r.range(0, 30) });

  return { cfg, R, B, G, S, SW, size, P, blocks, lots, colliders, shops, props, special, inters, shoreZ };
}

function arcadeRect(lot, ad) {
  const { rect, dir } = lot;
  if (dir[1] < 0) return { x0: rect.x0, x1: rect.x1, z0: rect.z0, z1: rect.z0 + ad };
  if (dir[1] > 0) return { x0: rect.x0, x1: rect.x1, z0: rect.z1 - ad, z1: rect.z1 };
  if (dir[0] < 0) return { x0: rect.x0, x1: rect.x0 + ad, z0: rect.z0, z1: rect.z1 };
  return { x0: rect.x1 - ad, x1: rect.x1, z0: rect.z0, z1: rect.z1 };
}

// 空間雜湊：快速找附近的碰撞框
export class ColliderGrid {
  constructor(colliders, cell = 12) {
    this.cell = cell; this.map = new Map(); this.all = colliders;
    colliders.forEach((c, idx) => {
      if (c.x1 - c.x0 > 200 || c.z1 - c.z0 > 200) { (this.big ||= []).push(idx); return; }
      for (let gx = Math.floor(c.x0 / cell); gx <= Math.floor(c.x1 / cell); gx++)
        for (let gz = Math.floor(c.z0 / cell); gz <= Math.floor(c.z1 / cell); gz++) {
          const k = gx + ',' + gz; if (!this.map.has(k)) this.map.set(k, []); this.map.get(k).push(idx);
        }
    });
  }
  near(x, z) {
    const gx = Math.floor(x / this.cell), gz = Math.floor(z / this.cell), out = new Set(this.big || []);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { const a = this.map.get((gx + dx) + ',' + (gz + dz)); if (a) for (const i of a) out.add(i); }
    return [...out].map((i) => this.all[i]);
  }
  // 圓形與矩形：把圓推出來，回傳推出的法線（沒碰到回 null）
  resolve(p, rad) {
    let hit = null;
    for (const c of this.near(p.x, p.z)) {
      const qx = Math.max(c.x0, Math.min(p.x, c.x1)), qz = Math.max(c.z0, Math.min(p.z, c.z1));
      let dx = p.x - qx, dz = p.z - qz; const d2 = dx * dx + dz * dz;
      if (d2 >= rad * rad) continue;
      if (d2 < 1e-8) {
        // 中心在框內：從最近的邊推出
        const opts = [[p.x - c.x0, -1, 0], [c.x1 - p.x, 1, 0], [p.z - c.z0, 0, -1], [c.z1 - p.z, 0, 1]].sort((a, b) => a[0] - b[0]);
        const [d, nx, nz] = opts[0];
        p.x += nx * (d + rad); p.z += nz * (d + rad); hit = { nx, nz, tag: c.tag }; continue;
      }
      const d = Math.sqrt(d2); dx /= d; dz /= d;
      p.x += dx * (rad - d); p.z += dz * (rad - d);
      hit = { nx: dx, nz: dz, tag: c.tag };
    }
    return hit;
  }
}

// 地址：離某點最近的路名＋門牌
export function addressOf(city, x, z) {
  const { S, P } = city;
  const i = Math.round(x / S), j = Math.round(z / S);
  const dx = Math.abs(x - P(i)), dz = Math.abs(z - P(j));
  if (dz < dx) return `${ROAD_NAMES_X[j] || '海港路'} ${Math.max(1, Math.round(x / 4))} 號`;
  return `${ROAD_NAMES_Z[i] || '燈塔街'} ${Math.max(1, Math.round(z / 4))} 號`;
}

export function inArcade(city, x, z) {
  for (const l of city.lots) { const a = l.arcadeRect; if (a && x > a.x0 && x < a.x1 && z > a.z0 && z < a.z1) return true; }
  return false;
}
