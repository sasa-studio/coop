// 地圖產生：沙丘鎮（左下）到霧沼（右上）。同一個種子永遠產生同一張地圖。
import { rng, makeNoise } from './util.js';

export const T_SAND = 0, T_WATER = 1, T_ROCK = 2;

export const LAYOUT = {
  playerTower: { tx: 9, ty: 58 },          // 4x4
  enemyNest: { tx: 58, ty: 8 },            // 4x4
  spawners: [{ tx: 51, ty: 6 }, { tx: 60, ty: 17 }],
  sporeTowers: [{ tx: 54, ty: 14 }, { tx: 64, ty: 13 }],
};

export function generateMap(tuning) {
  const N = tuning.map.size;
  const r = rng(tuning.map.seed);
  const noise = makeNoise(tuning.map.seed + 7);
  const terrain = new Uint8Array(N * N);
  const wet = new Float32Array(N * N);       // 0 乾沙 → 1 霧沼（只影響畫面）
  const res = [];                             // {type, tx, ty}
  const taken = new Uint8Array(N * N);
  const idx = (x, y) => y * N + x;
  const inb = (x, y) => x >= 0 && y >= 0 && x < N && y < N;

  // 濕度：往右上角越來越濕
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const d = Math.hypot(x - 61, y - 10) / N;
    const n = noise(x * 0.09, y * 0.09, 3);
    wet[idx(x, y)] = Math.max(0, Math.min(1, (0.62 - d) * 2.2 + (n - 0.5) * 0.7));
  }

  const clearZones = [
    { x: 11, y: 60, r: 7.5 }, { x: 60, y: 10, r: 6 },
    { x: 52.5, y: 7.5, r: 3.5 }, { x: 61.5, y: 18.5, r: 3.5 },
  ];
  const inClear = (x, y, pad = 0) => clearZones.some((c) => Math.hypot(x - c.x, y - c.y) < c.r + pad);

  // 池塘（不規則圓）
  const ponds = [
    { x: 36, y: 36, r: 3.6 }, { x: 21, y: 31, r: 2.6 }, { x: 47, y: 50, r: 2.8 },
    { x: 49, y: 25, r: 2.4 }, { x: 40, y: 9, r: 2.2 }, { x: 27, y: 52, r: 1.8 },
  ];
  for (const p of ponds) {
    for (let y = Math.floor(p.y - p.r - 2); y <= p.y + p.r + 2; y++) for (let x = Math.floor(p.x - p.r - 2); x <= p.x + p.r + 2; x++) {
      if (!inb(x, y)) continue;
      const a = Math.atan2(y - p.y, x - p.x);
      const rr = p.r * (1 + 0.22 * Math.sin(a * 3 + p.x) + 0.12 * Math.cos(a * 5 + p.y));
      if (Math.hypot(x - p.x, y - p.y) < rr) { terrain[idx(x, y)] = T_WATER; taken[idx(x, y)] = 1; }
    }
  }

  // 岩石
  const rocks = [[30, 44], [31, 44], [42, 30], [43, 31], [24, 20], [56, 38], [57, 38], [14, 38], [66, 44], [34, 62]];
  for (const [x, y] of rocks) if (!inClear(x, y, 1)) { terrain[idx(x, y)] = T_ROCK; taken[idx(x, y)] = 1; }

  function place(type, x, y) {
    if (!inb(x, y) || taken[idx(x, y)] || inClear(x, y, type === 'palm' ? 0.5 : 0)) return false;
    taken[idx(x, y)] = 1;
    res.push({ type, tx: x, ty: y });
    return true;
  }
  // 棕櫚林：在中心附近撒點
  function forest(cx, cy, n, spread) {
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * spread;
      place('palm', Math.round(cx + Math.cos(a) * d), Math.round(cy + Math.sin(a) * d));
    }
  }
  forest(4, 52, 18, 3.2); forest(21, 67, 14, 3); forest(2, 68, 6, 2);
  forest(28, 24, 14, 3.2); forest(16, 12, 20, 4.5); forest(44, 64, 16, 3.5);
  forest(66, 32, 16, 3.5); forest(36, 4, 10, 3); forest(68, 60, 14, 3.5); forest(58, 60, 8, 2.5);
  forest(5, 28, 12, 3); forest(42, 42, 6, 1.6); forest(68, 3, 6, 2); forest(46, 18, 7, 2);

  // 仙人掌果叢
  const bushes = [[17, 53], [18, 54], [17, 55], [19, 53], [18, 52], [16, 54], [19, 55], [16, 52],
    [31, 58], [32, 59], [33, 58], [8, 41], [9, 42], [8, 43], [48, 6], [47, 7], [55, 24], [56, 24], [38, 27], [39, 26]];
  for (const [x, y] of bushes) place('cactus', x, y);

  // 金沙堆（成群）
  const dunes = [[17, 64], [18, 64], [17, 65], [18, 65], [4, 55], [4, 56], [5, 55],
    [34, 30], [35, 30], [34, 31], [23, 44], [24, 44], [24, 45], [45, 44], [46, 44], [45, 45],
    [60, 30], [61, 30], [61, 31], [30, 12], [31, 12], [31, 13]];
  for (const [x, y] of dunes) place('dune', x, y);

  return { N, terrain, wet, res, ponds, noise };
}
