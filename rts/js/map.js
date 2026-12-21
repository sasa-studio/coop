// 地圖產生。同一個種子、同一個版型永遠產生同一張地圖（連線兩邊各自產生，不用傳）。
// 版型：
//   dune  沙丘鎮（左下）到霧沼（右上），劇情與守護模式用
//   twin  對戰用，兩個基地點對稱（左下 vs 右上），資源完全公平
import { rng, makeNoise } from './util.js';

export const T_SAND = 0, T_WATER = 1, T_ROCK = 2;

// 舊名稱（測試與舊程式用）
export const LAYOUT = {
  playerTower: { tx: 9, ty: 58 },
  enemyNest: { tx: 58, ty: 8 },
  spawners: [{ tx: 51, ty: 6 }, { tx: 60, ty: 17 }],
  sporeTowers: [{ tx: 54, ty: 14 }, { tx: 64, ty: 13 }],
};

export function generateMap(tuning, layout = 'dune', seedOverride) {
  return layout === 'twin' ? twin(tuning, seedOverride) : dune(tuning);
}

function base(N, seed) {
  return {
    N, r: rng(seed), noise: makeNoise(seed + 7),
    terrain: new Uint8Array(N * N), wet: new Float32Array(N * N), res: [], taken: new Uint8Array(N * N),
  };
}

function dune(tuning) {
  const N = tuning.map.size;
  const M = base(N, tuning.map.seed);
  const { r, noise, terrain, wet, res, taken } = M;
  const idx = (x, y) => y * N + x;
  const inb = (x, y) => x >= 0 && y >= 0 && x < N && y < N;

  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const d = Math.sqrt((x - 61) * (x - 61) + (y - 10) * (y - 10)) / N;
    const n = noise(x * 0.09, y * 0.09, 3);
    wet[idx(x, y)] = Math.max(0, Math.min(1, (0.62 - d) * 2.2 + (n - 0.5) * 0.7));
  }
  const clearZones = [
    { x: 11, y: 60, r: 7.5 }, { x: 60, y: 10, r: 6 },
    { x: 52.5, y: 7.5, r: 3.5 }, { x: 61.5, y: 18.5, r: 3.5 },
  ];
  const inClear = (x, y, pad = 0) => clearZones.some((c) => Math.hypot(x - c.x, y - c.y) < c.r + pad);
  const ponds = [
    { x: 36, y: 36, r: 3.6 }, { x: 21, y: 31, r: 2.6 }, { x: 47, y: 50, r: 2.8 },
    { x: 49, y: 25, r: 2.4 }, { x: 40, y: 9, r: 2.2 }, { x: 27, y: 52, r: 1.8 },
  ];
  for (const p of ponds) pond(M, p, inb, idx);
  const rocks = [[30, 44], [31, 44], [42, 30], [43, 31], [24, 20], [56, 38], [57, 38], [14, 38], [66, 44], [34, 62]];
  for (const [x, y] of rocks) if (!inClear(x, y, 1)) { terrain[idx(x, y)] = T_ROCK; taken[idx(x, y)] = 1; }

  function place(type, x, y) {
    if (!inb(x, y) || taken[idx(x, y)] || inClear(x, y, type === 'palm' ? 0.5 : 0)) return false;
    taken[idx(x, y)] = 1;
    res.push({ type, tx: x, ty: y });
    return true;
  }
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
  const bushes = [[17, 53], [18, 54], [17, 55], [19, 53], [18, 52], [16, 54], [19, 55], [16, 52],
    [31, 58], [32, 59], [33, 58], [8, 41], [9, 42], [8, 43], [48, 6], [47, 7], [55, 24], [56, 24], [38, 27], [39, 26]];
  for (const [x, y] of bushes) place('cactus', x, y);
  const dunes = [[17, 64], [18, 64], [17, 65], [18, 65], [4, 55], [4, 56], [5, 55],
    [34, 30], [35, 30], [34, 31], [23, 44], [24, 44], [24, 45], [45, 44], [46, 44], [45, 45],
    [60, 30], [61, 30], [61, 31], [30, 12], [31, 12], [31, 13]];
  for (const [x, y] of dunes) place('dune', x, y);

  return {
    N, terrain, wet, res, ponds, noise, layout: 'dune',
    starts: [{ tx: 9, ty: 58 }, { tx: 58, ty: 8 }],
    mold: { nest: LAYOUT.enemyNest, spawners: LAYOUT.spawners, sporeTowers: LAYOUT.sporeTowers },
  };
}

function pond(M, p, inb, idx) {
  for (let y = Math.floor(p.y - p.r - 2); y <= p.y + p.r + 2; y++) for (let x = Math.floor(p.x - p.r - 2); x <= p.x + p.r + 2; x++) {
    if (!inb(x, y)) continue;
    const a = Math.atan2(y - p.y, x - p.x);
    const rr = p.r * (1 + 0.22 * Math.sin(a * 3 + p.x) + 0.12 * Math.cos(a * 5 + p.y));
    if (Math.hypot(x - p.x, y - p.y) < rr) { M.terrain[idx(x, y)] = T_WATER; M.taken[idx(x, y)] = 1; }
  }
}

// 對戰圖：只設計左下那一半，右上自動點對稱（x,y）→（N-1-x, N-1-y）
function twin(tuning, seedOverride) {
  const N = 64;
  const seed = seedOverride ?? 20261221;
  const M = base(N, seed);
  const { noise, terrain, wet, res, taken } = M;
  const idx = (x, y) => y * N + x;
  const inb = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
  const mir = (x, y) => [N - 1 - x, N - 1 - y];

  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const [mx, my] = mir(x, y);
    const n = (noise(x * 0.08, y * 0.08, 3) + noise(mx * 0.08, my * 0.08, 3)) / 2;
    // 中間的溪谷偏濕，兩邊基地乾爽
    const dc = Math.abs((x + y) - (N - 1)) / N;
    wet[idx(x, y)] = Math.max(0, Math.min(1, (0.28 - dc) * 2.4 + (n - 0.5) * 0.8));
  }
  const starts = [{ tx: 7, ty: 51 }];
  starts.push({ tx: N - 1 - (7 + 3), ty: N - 1 - (51 + 3) });
  const clear = [{ x: 9, y: 53, r: 7 }];
  const inClear = (x, y, pad = 0) => clear.some((c) => {
    const [mx, my] = mir(c.x, c.y);
    const R2 = (c.r + pad) * (c.r + pad);
    return (x - c.x) * (x - c.x) + (y - c.y) * (y - c.y) < R2 || (x - mx) * (x - mx) + (y - my) * (y - my) < R2;
  });

  const ponds = [{ x: 31.5, y: 31.5, r: 3.2 }, { x: 20, y: 36, r: 2.2 }, { x: 14, y: 22, r: 2 }, { x: 34, y: 50, r: 1.8 }];
  const allPonds = [];
  for (const p of ponds) {
    allPonds.push(p);
    if (!(p.x === 31.5 && p.y === 31.5)) { const [mx, my] = mir(p.x, p.y); allPonds.push({ x: mx, y: my, r: p.r }); }
  }
  // 池塘邊緣用雜訊（只用加減乘除，各瀏覽器算出來一樣），再強制點對稱
  for (const p of allPonds) {
    for (let y = Math.floor(p.y - p.r - 2); y <= p.y + p.r + 2; y++) for (let x = Math.floor(p.x - p.r - 2); x <= p.x + p.r + 2; x++) {
      if (!inb(x, y)) continue;
      const rr = p.r * (0.85 + 0.4 * noise(x * 0.45, y * 0.45, 2));
      if ((x - p.x) * (x - p.x) + (y - p.y) * (y - p.y) < rr * rr) { terrain[idx(x, y)] = T_WATER; taken[idx(x, y)] = 1; }
    }
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const [mx, my] = mir(x, y);
    if (x + y * N < mx + my * N) {
      const v = terrain[idx(x, y)] || terrain[idx(mx, my)];
      terrain[idx(x, y)] = terrain[idx(mx, my)] = v;
      if (v) taken[idx(x, y)] = taken[idx(mx, my)] = 1;
    }
  }
  const rocks = [[24, 42], [25, 42], [38, 38], [16, 30], [28, 26], [44, 54]];
  const both = (x, y, f) => { f(x, y); const [mx, my] = mir(x, y); f(mx, my); };
  for (const [x, y] of rocks) both(x, y, (a, b) => { if (inb(a, b) && !inClear(a, b, 1)) { terrain[idx(a, b)] = T_ROCK; taken[idx(a, b)] = 1; } });

  function place(type, x, y) {
    const [mx, my] = mir(x, y);
    if (!inb(x, y) || taken[idx(x, y)] || taken[idx(mx, my)] || inClear(x, y, type === 'palm' ? 0.5 : 0)) return false;
    taken[idx(x, y)] = taken[idx(mx, my)] = 1;
    res.push({ type, tx: x, ty: y });
    res.push({ type, tx: mx, ty: my });
    return true;
  }
  // 樹林用固定的偏移，不靠亂數（兩邊一定一樣）
  const blob = (cx, cy, rad) => { for (let y = -rad; y <= rad; y++) for (let x = -rad; x <= rad; x++) if (x * x + y * y <= rad * rad + 1 && ((x * 7 + y * 13 + cx) % 5 !== 0)) place('palm', cx + x, cy + y); };
  blob(2, 45, 3); blob(15, 61, 2); blob(3, 62, 1); blob(22, 22, 3); blob(8, 32, 3); blob(30, 60, 2); blob(40, 44, 2); blob(26, 10, 2);
  const bushes = [[15, 47], [16, 48], [15, 49], [17, 47], [16, 46], [14, 48], [17, 49],
    [26, 54], [27, 55], [28, 54], [6, 38], [7, 39], [6, 40]];
  for (const [x, y] of bushes) place('cactus', x, y);
  const dunes = [[13, 58], [14, 58], [13, 59], [14, 59], [3, 50], [3, 51],
    [24, 34], [25, 34], [24, 35], [34, 22], [35, 22], [34, 23], [10, 26], [11, 26]];
  for (const [x, y] of dunes) place('dune', x, y);

  return { N, terrain, wet, res, ponds: allPonds, noise, layout: 'twin', starts, mold: null };
}
