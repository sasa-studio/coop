// 世界地圖：一張 4800×4800 的大地圖，四個區域＋中間營地＋北邊世界王的場地。固定種子，大家的地圖都一樣。
export const SIZE = 4800, CAMP = { x: 2400, y: 2550, r: 230 }, ARENA = { x: 2400, y: 620, r: 430 };
export const LAIR = { kslime: { x: 700, y: 4050 }, monkey: { x: 4080, y: 4060 }, frost: { x: 4120, y: 1180 }, kcloud: { x: 690, y: 1150 }, typhoon: { x: ARENA.x, y: ARENA.y } };
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const wave = (v, s) => Math.sin(v * 0.0031 + s) * 95 + Math.sin(v * 0.0083 + s * 2.3) * 42 + Math.sin(v * 0.021 + s * 5) * 14;
// 0 森林（左下）1 步道（右下）2 海岸（右上）3 屋頂（左上）
export function regionAt(x, y) { const e = x > SIZE / 2 + wave(y, 1.3), n = y < SIZE / 2 + wave(x, 4.1); return n ? (e ? 2 : 3) : (e ? 1 : 0); }
const hyp = Math.hypot;
export function makeWorld(D) {
  const R = rng(20261230), props = [], packs = [], chests = [], shards = [], M = D.story;
  const spots = [...M.land.map((o) => [o.x, o.y, o.k === 'stage' ? 210 : 95]), ...M.npcs.map((o) => [o.x, o.y, 95]), ...M.nodes.map((o) => [o.x, o.y, 85]), ...M.way.map((o) => [o.x, o.y, 60]), ...M.camps.map((o) => [o.x, o.y, 170]), ...M.ponds.map((o) => [o.x, o.y, o.r + 40]), ...M.chapters.flatMap((c) => c.steps).flatMap((s) => (s.items || []).map(([x, y]) => [x, y, 50]))], free = (x, y, pad = 0) => spots.every(([a, b, r]) => hyp(x - a, y - b) > r + pad);
  const clear = (x, y, pad) => hyp(x - CAMP.x, y - CAMP.y) > CAMP.r + pad && hyp(x - ARENA.x, y - ARENA.y) > ARENA.r + pad && Object.values(LAIR).every((l) => hyp(x - l.x, y - l.y) > 250 + pad);
  // 主要道路：營地到四個大王與世界王，路上不放障礙物
  const roads = Object.values(LAIR).map((l) => [CAMP, l]);
  const roadD = (x, y) => Math.min(...roads.map(([a, b]) => { const dx = b.x - a.x, dy = b.y - a.y, u = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy))); const bend = Math.sin(u * 9) * 60; return Math.abs(hyp(x - a.x - dx * u, y - a.y - dy * u) - Math.abs(bend) * 0.5); }));
  const KIND = [['tree', 'tree', 'bush', 'rock', 'shroom'], ['pine', 'pine', 'rock', 'rock', 'bush'], ['rock', 'rock', 'palm', 'stack', 'shellrock'], ['tank', 'vent', 'plant', 'tank', 'vent']];
  const RAD = { tree: 27, pine: 25, bush: 24, rock: 28, shroom: 20, palm: 17, stack: 24, shellrock: 26, tank: 36, vent: 28, plant: 22 };
  const near = (x, y, d) => props.some((p) => hyp(p.x - x, p.y - y) < d + p.r);
  for (let i = 0; i < 2600 && props.length < 430; i++) {
    const cx = 90 + R() * (SIZE - 180), cy = 90 + R() * (SIZE - 180), n = 1 + Math.floor(R() * 3);
    for (let j = 0; j < n; j++) { const x = cx + (R() - 0.5) * 170, y = cy + (R() - 0.5) * 130; if (x < 70 || y < 70 || x > SIZE - 70 || y > SIZE - 70 || !clear(x, y, 60) || roadD(x, y) < 78 || !free(x, y, 20)) continue; const k = KIND[regionAt(x, y)][Math.floor(R() * 5)], s = 0.85 + R() * 0.4; if (near(x, y, RAD[k] * s + 30)) continue; props.push({ x, y, k, s, r: RAD[k] * s, v: Math.floor(R() * 4) }); }
  }
  for (const o of M.land) if (o.r) props.push({ ...o, s: 1, v: 0 }); for (const o of M.nodes) props.push({ x: o.x, y: o.y, k: o.k, node: o.id, r: o.k === 'icewave' ? 34 : 20, s: 1, v: 0 }); for (const o of M.ponds) props.push({ x: o.x, y: o.y, k: 'pond', r: o.r / 0.82, s: 1, v: 0 });
  // 新手區：營地旁邊一定有三小群最弱的，附近不放別的怪
  for (const [x, y, n] of [[2130, 2880, 4], [1760, 3080, 5], [2240, 3290, 5]]) packs.push({ id: packs.length, ri: 0, x, y, lv: 1, n, mob: ['slime', 'slime', 'slime', 'heat', 'slime', 'slime'], rare: 1, tiny: true });
  D.regions.forEach((g, ri) => {
    const L = Object.values(LAIR)[ri]; let c = 0;
    for (let i = 0; i < 4000 && c < g.packs; i++) {
      const x = 160 + R() * (SIZE - 320), y = 160 + R() * (SIZE - 320); if (regionAt(x, y) !== ri || !clear(x, y, 120) || packs.some((p) => hyp(p.x - x, p.y - y) < (p.id > 2 ? 330 : 470)) || near(x, y, 30) || !free(x, y, 90) || M.npcs.some((n) => hyp(n.x - x, n.y - y) < 400)) continue;
      const dc = hyp(x - CAMP.x, y - CAMP.y), dl = hyp(x - L.x, y - L.y), u = Math.max(0, Math.min(1, dc / (dc + dl))), lv = Math.round(g.lv[0] + (g.lv[1] - g.lv[0]) * u * 1.0);
      packs.push({ id: packs.length, ri, x, y, lv, n: 2 + Math.floor(R() * 2) + (u > 0.45 ? 1 : 0), mob: Array.from({ length: 6 }, () => g.mob[Math.floor(R() * g.mob.length)]), rare: dc < 1000 ? (R(), 1) : R() }); const k = packs[packs.length - 1]; if (packs.length % 3 === 0) { k.tiny = true; k.n = 5; } c++; // 營地附近不出強化怪
    }
    for (let i = 0, k = 0; i < 4000 && k < 4; i++) { const x = 160 + R() * (SIZE - 320), y = 160 + R() * (SIZE - 320); if (regionAt(x, y) !== ri || !clear(x, y, 40) || near(x, y, 40) || roadD(x, y) < 160 || !free(x, y, 40) || chests.some((q) => hyp(q.x - x, q.y - y) < 600)) continue; chests.push({ id: chests.length, ri, x, y }); k++; }
  });
  // 菁英營地：四隻一隊、兩隻是菁英，打贏了旁邊的寶箱才打得開
  for (const c of M.camps) { const id = packs.length; packs.push({ id, ri: c.ri, x: c.x, y: c.y, lv: c.lv, n: 4, mob: c.mob, rare: 0, camp: true }); chests.push({ id: chests.length, ri: c.ri, x: c.x, y: c.y - 70, pack: id }); }
  for (const ri of [0, 1, 2, 3]) for (let i = 0, k = 0; i < 6000 && k < M.shards; i++) { const x = 140 + R() * (SIZE - 280), y = 140 + R() * (SIZE - 280); if (regionAt(x, y) !== ri || !clear(x, y, 10) || near(x, y, 30) || !free(x, y, 10) || shards.some((q) => hyp(q.x - x, q.y - y) < 330)) continue; shards.push({ id: shards.length, ri, x, y }); k++; }
  const grid = new Map(), G = 200; for (const p of props) for (let m = p.r + 34, i = Math.floor((p.x - m) / G); i <= Math.floor((p.x + m) / G); i++) for (let j = Math.floor((p.y - m) / G); j <= Math.floor((p.y + m) / G); j++) { const k = i * 1000 + j; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(p); }
  const at = (x, y) => grid.get(Math.floor(x / G) * 1000 + Math.floor(y / G)) || [];
  return { props, packs, chests, shards, roadD, at,
    collide(o, r) { for (const p of at(o.x, o.y)) { const f = p.k === 'pond' ? 0.72 : 1, dx = o.x - p.x, dy = (o.y - p.y) / f, d = hyp(dx, dy), m = r + p.r * 0.82; if (d < m) { const k = d || 1; o.x = p.x + dx / k * m; o.y = p.y + dy / k * m * f; } } o.x = Math.max(50, Math.min(SIZE - 50, o.x)); o.y = Math.max(50, Math.min(SIZE - 50, o.y)); },
    blocked(x, y) { for (const p of at(x, y)) if (p.k !== 'pond' && hyp(x - p.x, y - p.y) < p.r * 0.8) return true; return false; } };
}
