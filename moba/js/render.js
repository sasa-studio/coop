// 畫面：地面（先畫好一張大圖）、建築、英雄、小兵、技能特效、戰爭迷霧、血條。
// 只讀遊戲狀態，不改它；連線的客人用快照拼出同樣的欄位，也能用同一套畫。
import { buildArt, HERO_COLOR, SUPER } from './art.js';
import { drawHourglass, whiteOf, INK } from '../../rts/js/sprites.js';
import { rng, clamp, ease } from '../../rts/js/util.js';
import { castShadow, drawShadow, mip } from '../../rts/js/light.js';
import { LANES, isRiver, lanePts, polyLen, pointAlong, distToPoly } from './sim.js';
import { MOVES, castPose, castLife, hitPose } from './anim.js';

export async function loadHeroArt(T, base = 'art/') {
  const load = (src) => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
  const out = {};
  await Promise.all(Object.keys(T.heroes).map(async (k) => {
    const [body, face, ult, sad] = await Promise.all([load(base + k + '.webp'), load(base + k + '_face.webp'), load(base + k + '_ult.webp'), load(base + k + '_sad.webp')]);
    out[k] = { body, face, ult, sad };
  }));
  return out;
}

// gs：地面圖解析度（世界 1 單位 = 幾個像素）。電腦版等於平常鏡頭的比例，貼圖不用縮放；手機 0.75 省記憶體
function paintGround(T, map, GS, A) {
  const S = T.world.size, W = Math.ceil(S * GS);
  const c = document.createElement('canvas'); c.width = c.height = W;
  const g = c.getContext('2d'); g.scale(GS, GS); g.lineJoin = 'round'; g.lineCap = 'round';
  const R = rng(77);
  // 草地：晴天那角暖、月夜那角涼
  const bg = g.createLinearGradient(0, S, S, 0);
  bg.addColorStop(0, '#c9e39a'); bg.addColorStop(0.5, '#b5d993'); bg.addColorStop(1, '#a7cfa3');
  g.fillStyle = bg; g.fillRect(0, 0, S, S);
  // 大色塊（草地深淺）
  for (let i = 0; i < 140; i++) {
    const x = R() * S, y = R() * S, r = 120 + R() * 260;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    const dark = R() < 0.5;
    gr.addColorStop(0, dark ? 'rgba(90,150,80,0.16)' : 'rgba(250,255,200,0.16)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // 樹下陰影（森林區比較深）
  for (const o of map.obs) {
    if (o.edge) continue;
    const gr = g.createRadialGradient(o.x, o.y, 0, o.x, o.y, o.r * 2.2);
    gr.addColorStop(0, 'rgba(60,110,60,0.28)'); gr.addColorStop(1, 'rgba(60,110,60,0)');
    g.fillStyle = gr; g.fillRect(o.x - o.r * 2.2, o.y - o.r * 2.2, o.r * 4.4, o.r * 4.4);
  }
  // 邊緣不整齊的長條：沿著線一路蓋圓點，寬窄和左右都慢慢晃，才不像用尺畫的
  const wob = (d, p) => Math.sin(d * 0.019 + p) * 0.5 + Math.sin(d * 0.047 + p * 2.3) * 0.3 + Math.sin(d * 0.11 + p * 4.1) * 0.2;
  const along = (pts, step, fn) => {
    let D = 0;
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i], L = Math.hypot(bx - ax, by - ay), nx = -(by - ay) / L, ny = (bx - ax) / L;
      for (let d = 0; d < L; d += step) fn(ax + (bx - ax) * d / L, ay + (by - ay) * d / L, nx, ny, D + d);
      D += L;
    }
  };
  const band = (pts, r, jit, col, p) => { g.fillStyle = col; g.beginPath(); along(pts, 9, (x, y, nx, ny, d) => { const o = wob(d, p + 9) * jit, rr = r + wob(d, p) * jit; g.moveTo(x + nx * o + rr, y + ny * o); g.arc(x + nx * o, y + ny * o, rr, 0, 7); }); g.fill(); };
  const lanes = LANES.map((l) => T.lanes[l].pts), laneDist = (x, y) => Math.min(...lanes.map((p) => distToPoly(p, x, y)));
  const tuft = (x, y, h, c1, c2, n = 3) => {
    g.fillStyle = 'rgba(50,70,30,0.2)'; g.beginPath(); g.ellipse(x + 4, y + 1, h * 0.95, h * 0.28, 0, 0, 7); g.fill();
    for (let k = -n; k <= n; k++) { g.strokeStyle = k % 2 ? c1 : c2; g.lineWidth = 2.6; g.beginPath(); g.moveTo(x + k * 2, y); g.quadraticCurveTo(x + k * 2.8, y - h * 0.6, x + k * 4.4, y - h * (1 - Math.abs(k) * 0.14)); g.stroke(); }
  };
  const stone = (x, y, q) => {
    g.fillStyle = 'rgba(60,40,20,0.25)'; g.beginPath(); g.ellipse(x + q * 0.5, y + q * 0.35, q * 1.15, q * 0.62, 0, 0, 7); g.fill();
    g.fillStyle = R() < 0.5 ? '#cfc4b0' : '#bfb097'; g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.ellipse(x, y, q, q * 0.74, 0, 0, 7); g.fill(); g.stroke();
    g.fillStyle = 'rgba(255,252,240,0.6)'; g.beginPath(); g.ellipse(x - q * 0.3, y - q * 0.26, q * 0.4, q * 0.2, -0.3, 0, 7); g.fill();
  };
  // 小溪（左上到右下）：岸邊草色、沙灘、濕沙、泡沫線、由淺到深的水
  const river = [];
  for (let i = 0; i <= 40; i++) { const k = i / 40; const x = 200 + k * (S - 400), y = x + Math.sin(k * 9) * 40; river.push([x, y]); }
  const stroke = (pts, w, col) => { g.beginPath(); g.moveTo(...pts[0]); for (const p of pts.slice(1)) g.lineTo(...p); g.lineWidth = w; g.strokeStyle = col; g.stroke(); };
  const wet = (rr, jit, col, grow) => {
    band(river, rr, jit, col, 2);
    for (const [x, y, p] of [[230, 230, 1], [S - 230, S - 230, 5]]) { // 小溪兩頭的池塘
      g.beginPath();
      for (let i = 0; i <= 60; i++) { const a = i / 60 * Math.PI * 2, w = 1 + (Math.sin(a * 3 + p) * 0.5 + Math.sin(a * 5 + p * 2) * 0.3) * jit / 150, ex = Math.cos(a) * (222 + grow) * w, ey = Math.sin(a) * (192 + grow) * w; g.lineTo(x + ex * 0.697 - ey * 0.717, y + ex * 0.717 + ey * 0.697); }
      g.fill();
    }
  };
  wet(178, 10, '#9cc07c', 52); wet(163, 9, '#e6d6a4', 38); wet(141, 7, '#cdb988', 14);
  wet(130, 6, '#f4fbf6', 5); wet(125, 6, '#8ed3dc', 0); wet(103, 8, '#72bfd2', -22); wet(74, 10, '#5cadc8', -58); wet(40, 9, '#4f9fc0', -98);
  // 水面上的淡淡波紋
  const glints = [];
  along(river, 30, (x, y, nx, ny) => {
    const o = (R() - 0.5) * 210, px = x + nx * o, py = y + ny * o;
    if (laneDist(px, py) < 130) return;
    if (R() < 0.6) glints.push({ x: px, y: py, p: R() * 6, w: 7 + R() * 9 });
    g.strokeStyle = 'rgba(235,252,255,0.3)'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(px - 16, py); g.quadraticCurveTo(px, py - 5, px + 16, py); g.stroke();
  });
  // 荷葉
  for (let i = 0; i < 46; i++) {
    const k = R(), [x0, y0] = river[Math.floor(k * 40)];
    const x = x0 + (R() - 0.5) * 140, y = y0 + (R() - 0.5) * 140;
    if (!isRiver(x, y)) continue;
    const r = 14 + R() * 12;
    g.fillStyle = '#5fae6a'; g.beginPath(); g.moveTo(x, y); g.arc(x, y, r, 0.3, Math.PI * 2); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(61,43,34,0.55)'; g.lineWidth = 2; g.stroke();
    if (R() < 0.3) { g.fillStyle = '#ffb3c7'; g.beginPath(); g.arc(x + 4, y - 3, 6, 0, Math.PI * 2); g.fill(); g.strokeStyle = INK; g.lineWidth = 1.4; g.stroke(); }
  }
  // 岸邊的石頭與蘆葦
  along(river, 24, (x, y, nx, ny, d) => {
    if (d < 220 || d > S * 1.414 - 800) return;
    for (const side of [-1, 1]) {
      const o = side * (140 + R() * 26), px = x + nx * o, py = y + ny * o, k = R();
      if (k > 0.5 || laneDist(px, py) < 140) continue;
      if (k < 0.18) stone(px, py, 7 + R() * 9);
      else if (k < 0.38) tuft(px, py, 20 + R() * 10, '#5f9a4e', '#86b85e');
      else for (let i = 0; i < 3; i++) { // 蘆葦
        const rx = px + (i - 1) * 7, h = 30 + R() * 14;
        g.strokeStyle = '#5b8a48'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(rx, py); g.quadraticCurveTo(rx + 2, py - h * 0.6, rx + 5, py - h); g.stroke();
        g.fillStyle = '#9a6a3c'; g.strokeStyle = INK; g.lineWidth = 1.4; g.beginPath(); g.ellipse(rx + 5, py - h, 3, 8, 0.15, 0, 7); g.fill(); g.stroke();
      }
    }
  });
  // 三條路（沙土小徑）：草地壓暗一圈、深土邊、踩亮的路心
  const each = (r, jit, col, p) => lanes.forEach((pts, i) => band(pts, r, jit, col, p + i * 1.7));
  each(138, 9, 'rgba(70,95,45,0.2)', 1); each(122, 9, '#c8a76d', 3); each(112, 9, '#dfc38d', 3.4); each(84, 11, '#ecd7a8', 5);
  for (const pts of lanes) {
    // 深淺土斑
    along(pts, 26, (x, y, nx, ny) => { const o = (R() - 0.5) * 190, rx = 14 + R() * 34, a = R() * 3; g.fillStyle = R() < 0.55 ? 'rgba(178,136,80,0.13)' : 'rgba(255,246,214,0.24)'; g.beginPath(); g.ellipse(x + nx * o, y + ny * o, rx, rx * 0.55, a, 0, 7); g.fill(); });
    // 兩道車轍
    for (const side of [-34, 34]) for (const [w, col, dy] of [[11, 'rgba(160,118,68,0.2)', 0], [3, 'rgba(255,248,222,0.35)', -5]]) {
      g.strokeStyle = col; g.lineWidth = w; g.beginPath(); let on = false;
      along(pts, 16, (x, y, nx, ny, d) => { const gap = Math.sin(d * 0.013 + side) > 0.72, o = side + wob(d, 7) * 12; if (gap) { on = false; return; } const px = x + nx * o, py = y + ny * o + dy; if (on) g.lineTo(px, py); else g.moveTo(px, py); on = true; });
      g.stroke();
    }
    // 碎石、路邊的石頭和蓋住路緣的草
    along(pts, 17, (x, y, nx, ny) => {
      for (const side of [-1, 1]) {
        const k = R(), o = side * (106 + R() * 24), px = x + nx * o, py = y + ny * o;
        if (isRiver(px, py)) continue;
        if (k < 0.07) stone(px, py, 6 + R() * 9);
        else if (k < 0.5) tuft(px, py, 13 + R() * 9, '#6fa552', '#93c267');
        else if (k < 0.6) { const q = side * R() * 90; g.fillStyle = 'rgba(150,112,68,0.4)'; g.beginPath(); g.ellipse(x + nx * q, y + ny * q, 3 + R() * 4, 2 + R() * 3, R() * 3, 0, 7); g.fill(); }
      }
    });
  }
  // 沙堡腳下：踩實的地面和一圈石板
  const towerSpots = [];
  for (let team = 0; team < 2; team++) for (const lane of LANES) for (const tier of ['t1', 't2']) {
    const pts = lanePts(T, lane, team), L = polyLen(pts), at = L * T.towers[tier].at, [x0, y0] = pointAlong(pts, at), [x1, y1] = pointAlong(pts, at + 30), vl = Math.hypot(x1 - x0, y1 - y0) || 1, sd = team ? -70 : 70;
    towerSpots.push([x0 - (y1 - y0) / vl * sd, y0 + (x1 - x0) / vl * sd, team]);
  }
  for (const [x, y, team] of towerSpots) {
    g.save(); g.translate(x, y + 6); g.scale(1, 0.62);
    const gr = g.createRadialGradient(0, 0, 40, 0, 0, 150); gr.addColorStop(0, 'rgba(150,108,62,0.55)'); gr.addColorStop(0.6, 'rgba(176,134,84,0.4)'); gr.addColorStop(1, 'rgba(176,134,84,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 150, 0, 7); g.fill(); g.restore();
    for (const [rx, n] of [[74, 18], [96, 23]]) for (let i = 0; i < n; i++) {
      if (R() < 0.14) continue;
      const a = (i + (rx > 80 ? 0.5 : 0)) / n * Math.PI * 2, px = x + Math.cos(a) * (rx + R() * 4), py = y + 6 + Math.sin(a) * (rx * 0.5 + R() * 3), w = 9 + R() * 3;
      g.fillStyle = 'rgba(70,45,20,0.25)'; g.beginPath(); g.ellipse(px + 2, py + 2.5, w, w * 0.6, 0, 0, 7); g.fill();
      g.fillStyle = team ? (R() < 0.5 ? '#d6d0e2' : '#c5bed6') : (R() < 0.5 ? '#eddcb6' : '#dfc99c'); g.strokeStyle = 'rgba(80,55,40,0.75)'; g.lineWidth = 1.8; g.beginPath(); g.ellipse(px, py, w, w * 0.6, Math.sin(a * 2) * -0.4, 0, 7); g.fill(); g.stroke();
    }
    for (let i = 0; i < 5; i++) { const a = R() * 7; tuft(x + Math.cos(a) * 122, y + 8 + Math.sin(a) * 66, 13 + R() * 8, '#6fa552', '#93c267'); }
  }
  // 木橋（路過小溪的地方）
  const bridge = (x, y, ang, len = 300) => {
    g.save(); g.translate(x, y); g.rotate(ang);
    g.fillStyle = 'rgba(60,40,20,0.25)'; g.fillRect(-len / 2 + 6, -110 + 8, len, 220);
    for (let i = 0; i < len; i += 26) { g.fillStyle = i % 52 ? '#c9945c' : '#b98450'; g.fillRect(-len / 2 + i, -105, 24, 210); g.strokeStyle = 'rgba(61,43,34,0.5)'; g.lineWidth = 2; g.strokeRect(-len / 2 + i, -105, 24, 210); }
    g.fillStyle = '#8a5c34'; g.fillRect(-len / 2, -114, len, 12); g.fillRect(-len / 2, 102, len, 12);
    g.restore();
  };
  bridge(1800, 1800, -Math.PI / 4 + Math.PI / 2, 360);
  bridge(535, 535, Math.PI / 4 + Math.PI / 2, 300);
  bridge(S - 535, S - 535, Math.PI / 4 + Math.PI / 2, 300);
  // 野怪空地
  for (const cp of T.neutral.camps) {
    const gr = g.createRadialGradient(cp.x, cp.y, 0, cp.x, cp.y, 170);
    gr.addColorStop(0, 'rgba(150,120,90,0.35)'); gr.addColorStop(1, 'rgba(150,120,90,0)');
    g.fillStyle = gr; g.fillRect(cp.x - 170, cp.y - 170, 340, 340);
    g.fillStyle = 'rgba(120,150,110,0.6)';
    for (let i = 0; i < 10; i++) { const a = R() * 7, r = 60 + R() * 60; g.beginPath(); g.arc(cp.x + Math.cos(a) * r, cp.y + Math.sin(a) * r, 4, 0, 7); g.fill(); }
  }
  // 兩邊的基地廣場
  T.teams.forEach((tm, team) => {
    const [bx, by] = tm.base, [fx, fy] = tm.fountain;
    const plaza = (x, y, r, col, edge) => { g.fillStyle = edge; g.beginPath(); g.arc(x, y, r + 14, 0, 7); g.fill(); g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
    plaza(bx, by, 300, team ? '#d8d3e6' : '#f1e2bd', team ? '#b5aecb' : '#d9c08a');
    // 地磚
    g.strokeStyle = team ? 'rgba(120,110,150,0.35)' : 'rgba(170,130,80,0.35)'; g.lineWidth = 3;
    for (let r = 80; r < 300; r += 70) { g.beginPath(); g.arc(bx, by, r, 0, 7); g.stroke(); }
    for (let a = 0; a < 16; a++) { const an = a / 16 * Math.PI * 2; g.beginPath(); g.moveTo(bx + Math.cos(an) * 80, by + Math.sin(an) * 80); g.lineTo(bx + Math.cos(an) * 300, by + Math.sin(an) * 300); g.stroke(); }
    // 沙浴池（泉水）
    plaza(fx, fy, 210, team ? '#c7c0de' : '#f3e4bf', tm.color);
    const gr = g.createRadialGradient(fx, fy, 10, fx, fy, 170);
    gr.addColorStop(0, '#fff6d6'); gr.addColorStop(1, team ? '#b9b2d8' : '#e9cf92');
    g.fillStyle = gr; g.beginPath(); g.arc(fx, fy, 170, 0, 7); g.fill();
    g.strokeStyle = INK; g.lineWidth = 4; g.beginPath(); g.arc(fx, fy, 170, 0, 7); g.stroke();
    for (let i = 0; i < 40; i++) { const a = R() * 7, r = R() * 150; g.fillStyle = 'rgba(255,255,255,0.6)'; g.beginPath(); g.arc(fx + Math.cos(a) * r, fy + Math.sin(a) * r, 2 + R() * 3, 0, 7); g.fill(); }
  });
  // 小草與小花
  for (let i = 0; i < 9000; i++) {
    const x = R() * S, y = R() * S;
    if (isRiver(x, y)) continue;
    if (laneDist(x, y) < 116 || T.teams.some((tm) => Math.hypot(x - tm.base[0], y - tm.base[1]) < 318 || Math.hypot(x - tm.fountain[0], y - tm.fountain[1]) < 228)) continue; // 路上、廣場、沙浴池不長草
    const k = R();
    if (k < 0.82) { g.strokeStyle = R() < 0.5 ? 'rgba(80,140,70,0.45)' : 'rgba(110,170,90,0.45)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 4, y); g.quadraticCurveTo(x - 3, y - 7, x - 1, y - 10); g.moveTo(x + 2, y); g.quadraticCurveTo(x + 3, y - 6, x + 6, y - 8); g.stroke(); }
    else { g.fillStyle = ['#ffffff', '#fff1a8', '#ffc2d1', '#d7c9ff'][Math.floor(R() * 4)]; g.beginPath(); g.arc(x, y, 3.2, 0, 7); g.fill(); g.fillStyle = '#f2b33d'; g.beginPath(); g.arc(x, y, 1.2, 0, 7); g.fill(); }
  }
  // 不會動的東西（樹、石頭、仙人掌、雜貨店）影子直接畫進地面：太陽在左上，影子往右後方倒
  const sh = new Map();
  const cast = (spr, x, y, sc) => { let v = sh.get(spr); if (!v) sh.set(spr, v = castShadow(spr, SUPER, SUN)); drawShadow(g, v, x, y, sc); };
  for (const o of map.obs) {
    g.fillStyle = 'rgba(40,48,24,0.24)'; g.beginPath(); g.ellipse(o.x + 6, o.y + 5, o.r * (o.kind === 'cactus' ? 0.6 : 0.85), o.r * 0.32, 0, 0, 7); g.fill();
    const [spr, sc, dy] = obsSprite(A, o); cast(spr, o.x, o.y + dy, sc);
    if (o.kind !== 'tree' || !o.edge) for (let i = 0; i < 2; i++) if (R() < 0.6) { const a = R() * 7; tuft(o.x + Math.cos(a) * o.r * 0.95, o.y + 8 + Math.sin(a) * o.r * 0.45, 12 + R() * 7, '#5f9a4e', '#86b85e'); }
  }
  T.teams.forEach((tm, team) => { const [x, y] = stallSpot(T, team); cast(A.stall[team], x, y, 1); });
  // 兩隊的天色：左下晴天隊偏暖，右上月夜隊偏冷
  g.save(); g.globalCompositeOperation = 'multiply';
  const sky = g.createLinearGradient(S * 0.1, S * 0.9, S * 0.9, S * 0.1); SKY.forEach((c, i) => sky.addColorStop(i / 4, c)); g.fillStyle = sky; g.fillRect(0, 0, S, S); g.restore();
  // 小地圖用的縮圖
  const mini = document.createElement('canvas'); mini.width = mini.height = 220;
  const mg = mini.getContext('2d'); mg.imageSmoothingQuality = 'high'; mg.drawImage(c, 0, 0, 220, 220);
  return { c, mini, glints, s: GS };
}

// 太陽在左上：影子往右後方倒
const SUN = { lean: 0.55, squash: 0.34, color: '34,48,42', alpha: 0.35 };
// 天色：從晴天隊的角落到月夜隊的角落，五段
const SKY = ['#ffeec6', '#fff6e0', '#fdfdfb', '#dfe2f4', '#bcc2e6'];
const obsSprite = (A, o) => (o.kind === 'tree' ? [(o.edge ? A.darkTrees : A.trees)[Math.floor(o.v * 6) % 6], o.r / 52, 10] : o.kind === 'rock' ? [A.rocks[Math.floor(o.v * 6) % 6], o.r / 46, 10] : [A.rts.R.cactus[Math.floor(o.v * 7) + 1] || A.rts.R.cactus[2], o.r / 28, 6]);
// 雜貨店位置：泉水旁邊、往基地外側
const stallSpot = (T, team) => { const [fx, fy] = T.teams[team].fountain; return team ? [fx - 290, fy - 20] : [fx + 290, fy + 20]; };
// 把造型圖染上天色（樹、石頭跟著地面變暖變冷）
function tinted(src, col) {
  const c = document.createElement('canvas'); c.width = src.width; c.height = src.height; const g = c.getContext('2d');
  g.drawImage(src, 0, 0); g.globalCompositeOperation = 'multiply'; g.fillStyle = col; g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = 'destination-in'; g.drawImage(src, 0, 0); return c;
}

export function createRenderer(cv, T, map, heroArt, groundScale = 0.75) {
  const ctx = cv.getContext('2d');
  const A = buildArt(T);
  const ground = paintGround(T, map, groundScale, A);
  const tints = new Map(); // 造型圖 × 天色，用到才染
  const tintFor = (src, x, y) => { const q = clamp(Math.round(((x + T.world.size - y) / (2 * T.world.size) * 1.25 - 0.125) * 4), 0, 4), k = tints.get(src) || tints.set(src, []).get(src); return k[q] || (k[q] = q === 2 ? src : tinted(src, SKY[q])); };
  const edgeTrees = new Map();
  const casts2 = new Map(), shadowOf = (s) => { let v = casts2.get(s); if (!v) casts2.set(s, v = castShadow(s, SUPER, SUN)); return v; };
  // 月夜隊那邊的螢火蟲（只是裝飾）
  const flies = []; { const Rf = rng(33); for (let i = 0; i < 60; i++) flies.push({ x: 1900 + Rf() * 1600, y: 120 + Rf() * 1600, p: Rf() * 7, s: 0.5 + Rf() * 0.7 }); }
  const flyGlow = document.createElement('canvas'); flyGlow.width = flyGlow.height = 32; { const g = flyGlow.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,225,1)'); gr.addColorStop(0.25, 'rgba(240,255,170,0.75)'); gr.addColorStop(1, 'rgba(210,255,150,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); }
  // 地圖外面種一圈樹（只是裝飾、不擋路）：家在地圖角落，鏡頭會拍到邊界外一點點，那裡要是樹林不是一塊平平的綠色。
  // 樹冠是從樹根往上長的，所以上面那排種在邊界上、下面那排種遠一點，樹冠才不會蓋住地圖裡站人的地方
  const outer = [];
  {
    const S = T.world.size, Ro = rng(91);
    const row = (at, step) => { for (let i = -220; i < S + 220; i += step) { const [x, y] = at(i); outer.push({ x: x + (Ro() - 0.5) * 30, y: y + (Ro() - 0.5) * 24, r: 60 + Ro() * 16, kind: 'tree', v: Ro(), edge: true, out: true }); } };
    row((i) => [i, -8], 96); row((i) => [-64, i], 96); row((i) => [S + 64, i], 96);
    row((i) => [i, S + 168], 92); row((i) => [i + 46, S + 270], 100);
  }
  const white = new Map(); // 受傷變白
  const whiteFor = (key, src) => { let w = white.get(key); if (!w && src) { w = whiteOf(src); white.set(key, w); } return w; };
  // 英雄身體縮圖（畫比較快）
  const bodies = {};
  for (const k in heroArt) {
    const im = heroArt[k].body; if (!im) continue;
    const h = 170, w = Math.round(im.width * h / im.height);
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, w, h);
    bodies[k] = c;
  }
  // 出招用的另一張官方圖（跟大絕橫幅同一張，縮小先存起來）
  const casts = {};
  for (const k in heroArt) {
    const im = heroArt[k].ult; if (!im) continue;
    const h = 170, c = document.createElement('canvas'); c.width = Math.round(im.width * h / im.height); c.height = h;
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, h);
    casts[k] = c;
  }
  const fog = document.createElement('canvas'); const fg = fog.getContext('2d');
  const R = {
    cam: { x: 600, y: 3000, z: 1, shake: 0 }, fx: [], texts: [], rings: [], banner: null, splash: null, marks: [],
    W: 0, H: 0, dpr: 1, ground, A, aim: null, hover: 0,
  };
  const anim = new Map(); // 每個單位的小動畫狀態（彈跳、受傷閃白）
  const st = (id) => { let a = anim.get(id); if (!a) { a = { flash: 0, squash: 0, sv: 0, atk: null, cast: null, hop: null, t0: performance.now() / 1000, hpShow: 1 }; anim.set(id, a); } return a; };

  R.resize = () => {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    R.dpr = dpr; R.W = cv.clientWidth; R.H = cv.clientHeight;
    cv.width = Math.round(R.W * dpr); cv.height = Math.round(R.H * dpr);
    fog.width = Math.ceil(R.W / 6); fog.height = Math.ceil(R.H / 6);
  };
  R.toWorld = (sx, sy) => [(sx - R.W / 2) / R.cam.z + R.cam.x, (sy - R.H / 2) / R.cam.z + R.cam.y];
  R.toScreen = (x, y) => [(x - R.cam.x) * R.cam.z + R.W / 2, (y - R.cam.y) * R.cam.z + R.H / 2];

  // ---------- 事件 → 特效 ----------
  let hitSide = 1;
  R.onEvent = (V, e, me) => {
    const P = (x, y, o) => R.fx.push({ x, y, t: 0, ...o });
    // 傷害數字輪流從左右兩邊飄出去，不蓋住血條和頭頂
    switch (e.e) {
      case 'hit': {
        const u = V.byId.get(e.id); if (u) { const a = st(e.id); a.flash = 1; a.sv -= 6; }
        const mine = me && (e.by === me.id || e.id === me.id);
        const tgt = V.byId.get(e.id);
        if (!mine && !(tgt && tgt.kind === 'hero' && e.amt >= 20)) break;
        hitSide = -hitSide;
        // 附近剛跳出來的數字還沒飄走，就往上讓一行，不要疊成一團
        const hx = e.x + hitSide * (62 + Math.random() * 14); let hy = e.y - 34;
        for (let n = 0; n < 5 && R.texts.some((q) => q.t < 0.7 && Math.abs(q.x - hx) < 74 && Math.abs(q.y - ease.outCubic(q.t / 1.1) * 50 - hy) < 30); n++) hy -= 31;
        R.texts.push({ x: hx, y: hy, dx: hitSide * 26, s: (e.crit ? '暴擊 ' : '') + e.amt, col: e.id === (me && me.id) ? '#ff5a5a' : e.crit ? '#ffcf3a' : e.spell ? '#d7b8ff' : '#ffffff', t: 0, big: e.crit || e.amt > 150 });
        break;
      }
      case 'heal': if (me && (e.id === me.id || V.vis[me.team].has(e.id))) R.texts.push({ x: e.x, y: e.y - 80, s: '+' + e.amt, col: '#7cf09a', t: 0 }); break;
      case 'gold': if (me && e.id === me.id) R.texts.push({ x: e.x, y: e.y - 40, s: '+' + e.amt, col: '#ffd23f', t: 0, coin: true }); break;
      case 'swing': {
        const u = V.byId.get(e.id), t = V.byId.get(e.tgt); if (!u) break;
        const dx = t ? t.x - u.x : u.face || 1, dy = t ? t.y - u.y : 0, l = Math.hypot(dx, dy) || 1;
        st(e.id).atk = { t: 0, w: e.w || 0.25, dx: dx / l, dy: dy / l, melee: l < 210 }; break;
      }
      case 'alert': P(e.x, e.y, { k: 'alert', life: 0.7, id: e.id }); break;
      case 'die': P(e.x, e.y, { k: 'poof', life: 0.6 }); if (e.type) P(e.x, e.y, { k: 'ko', life: 0.45, kind: e.kind, type: e.type, team: e.team, dir: Math.random() < 0.5 ? -1 : 1 }); break;
      case 'kill': P(e.x, e.y, { k: 'stars', life: 1 }); break;
      case 'tower': P(e.x, e.y, { k: 'crumble', life: 1.4 }); R.cam.shake = 14; break;
      case 'core': P(e.x, e.y, { k: 'crumble', life: 2.5, big: true }); R.cam.shake = 30; break;
      case 'lvl': P(e.x, e.y, { k: 'lvl', life: 1.2, id: e.id }); break;
      case 'boom': P(e.x, e.y, { k: 'boom', life: 0.9, r: e.r, hero: e.hero, sk: e.k, team: e.team }); if (e.k === 'R') R.cam.shake = Math.max(R.cam.shake, 8); break;
      case 'healAoe': P(e.x, e.y, { k: 'healAoe', life: 1, r: e.r, hero: e.hero }); break;
      case 'blink': st(e.id).hop = { t: 0, x: e.x0, y: e.y0 }; P(e.x0, e.y0, { k: 'puff', life: 0.5, hero: V.byId.get(e.id) && V.byId.get(e.id).key }); P(e.x, e.y, { k: 'puff', life: 0.5 }); break;
      case 'shield': P(0, 0, { k: 'leaf', life: 0.8, id: e.id }); break;
      case 'claw': P(e.x, e.y, { k: 'claw', life: 0.35 }); break;
      case 'bonk': P(e.x, e.y, { k: 'stars', life: 0.7 }); R.cam.shake = Math.max(R.cam.shake, 5); break;
      case 'pull': break;
      case 'pop': P(e.x, e.y, { k: 'pop', life: 0.4, hero: e.hero }); break;
      case 'recallDone': P(e.x0, e.y0, { k: 'puff', life: 0.6 }); break;
      case 'deliver': P(e.x, e.y, { k: 'sparkle', life: 0.8 }); break;
      case 'cast': {
        const h = V.byId.get(e.id);
        if (h) {
          const dx = e.x - h.x, dy = e.y - h.y, l = Math.hypot(dx, dy), far = l > 4;
          st(e.id).cast = { kind: MOVES[h.key + e.k] || 'throw', id: h.key + e.k, k: e.k, t: 0, ct: e.ct || 0, dx: far ? dx / l : h.face || 1, dy: far ? dy / l : 0, ult: e.ult };
          st(e.id).atk = null;
        }
        if (e.ult && h && me && (h.team === me.team || V.vis[me.team].has(h.id))) R.splash = { key: h.key, t: 0, name: T.heroes[h.key].R.name, team: h.team };
        break;
      }
    }
  };

  // ---------- 主畫面 ----------
  R.draw = (V, me, alpha, now, opts = {}) => {
    const W = R.W, H = R.H, z = R.cam.z;
    ctx.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
    const shk = R.cam.shake; R.cam.shake = Math.max(0, shk - 0.8);
    const sx = shk ? (Math.random() - 0.5) * shk : 0, sy = shk ? (Math.random() - 0.5) * shk : 0;
    const cx = R.cam.x + sx / z, cy = R.cam.y + sy / z;
    // 地面
    ctx.fillStyle = '#4b7f52'; ctx.fillRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'low'; // 每格都用高品質縮放的話，光這裡就吃掉一半時間；大圖改用先縮好的版本（mip）
    // 鏡頭位置取整數點：地面能一點對一點貼，不糊也不用縮放
    const zd = R.dpr * z, camX = Math.round(cx * zd - W * R.dpr / 2), camY = Math.round(cy * zd - H * R.dpr / 2);
    const vx0 = camX / zd, vy0 = camY / zd, vw = W / z, vh = H / z;
    {
      const gs = ground.s, Q = ground.c.width;
      if (Math.abs(zd - gs) < 1e-4) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        const ax = clamp(camX, 0, Q), ay = clamp(camY, 0, Q), w = clamp(camX + cv.width, 0, Q) - ax, h = clamp(camY + cv.height, 0, Q) - ay;
        if (w > 0 && h > 0) ctx.drawImage(ground.c, ax, ay, w, h, ax - camX, ay - camY, w, h);
      } else {
        const gx = clamp(vx0 * gs, 0, Q), gy = clamp(vy0 * gs, 0, Q), gx1 = clamp((vx0 + vw) * gs, 0, Q), gy1 = clamp((vy0 + vh) * gs, 0, Q);
        if (gx1 > gx && gy1 > gy) ctx.drawImage(ground.c, gx, gy, gx1 - gx, gy1 - gy, (gx / gs - vx0) * z, (gy / gs - vy0) * z, (gx1 - gx) / gs * z, (gy1 - gy) / gs * z);
      }
    }
    ctx.setTransform(zd, 0, 0, zd, -camX, -camY);
    const inView = (x, y, m = 200) => x > vx0 - m && x < vx0 + vw + m && y > vy0 - m && y < vy0 + vh + m * 1.5;
    const tsec = now / 1000;
    // 水波
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 3;
    for (let i = 0; i < 26; i++) {
      const k = ((i * 0.137 + tsec * 0.02) % 1), x = 200 + k * (T.world.size - 400), y = x + Math.sin(k * 9) * 40 + ((i * 37) % 120 - 60);
      if (!inView(x, y)) continue;
      const ph = (tsec * 0.8 + i * 0.3) % 1;
      ctx.globalAlpha = 0.5 * (1 - ph); ctx.beginPath(); ctx.ellipse(x, y, 10 + ph * 26, 4 + ph * 9, 0.785, 0, Math.PI * 2); ctx.stroke();
    }
    // 水面反光一閃一閃
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.6;
    for (const w of ground.glints) {
      if (!inView(w.x, w.y, 20)) continue;
      const a = Math.sin(tsec * 1.5 + w.p); if (a < 0.05) continue;
      ctx.globalAlpha = a * 0.8; ctx.beginPath(); ctx.moveTo(w.x - w.w, w.y); ctx.quadraticCurveTo(w.x, w.y - 3.5 * a, w.x + w.w, w.y); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // 沙浴池閃光
    T.teams.forEach((tm) => { const [fx, fy] = tm.fountain; if (!inView(fx, fy)) return; for (let i = 0; i < 6; i++) { const a = tsec * 0.6 + i, r = 60 + 60 * Math.sin(tsec + i * 2); twinkle(fx + Math.cos(a) * r, fy + Math.sin(a) * r * 0.8, 5 + 3 * Math.sin(tsec * 3 + i), '#fffbe0'); } });
    const myTeam = me ? me.team : 0;
    const vis = V.vis[myTeam];
    // 技能地面提示（範圍圈）
    for (const e of V.ents) {
      if (e.dead || e.kind !== 'zone' || !inView(e.x, e.y, e.radius)) continue;
      drawZone(e, V.t, tsec, e.team === myTeam);
    }
    // 敵方沙堡的攻擊範圍：靠近時才畫，被塔盯上時畫一條紅線
    if (me && me.respawnT <= 0) for (const e of V.ents) {
      if (e.dead || e.kind !== 'tower' || e.team === me.team) continue;
      const d = Math.hypot(e.x - me.x, e.y - me.y);
      if (d > e.range + 320) continue;
      const near = clamp(1 - (d - e.range) / 320, 0, 1);
      ctx.save(); ctx.globalAlpha = 0.25 + 0.45 * near; ctx.strokeStyle = '#ff5a5a'; ctx.lineWidth = 4; ctx.setLineDash([16, 12]); ctx.lineDashOffset = -tsec * 20;
      ctx.beginPath(); ctx.arc(e.x, e.y, e.range, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
      if (e.target === me.id) { ctx.save(); ctx.globalAlpha = 0.55 + 0.3 * Math.sin(tsec * 10); ctx.strokeStyle = '#ff3b3b'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(e.x, e.y - 150); ctx.lineTo(me.x, me.y - 40); ctx.stroke(); ctx.restore(); }
    }
    // 範圍爆開、補血圈畫在地上，不要蓋住角色的動作
    drawFx(V, tsec, me, true);
    // 瞄準指示
    if (R.aim && me) drawAim(me, R.aim);
    // 要畫的東西，照 y 排
    const list = [];
    for (const o of map.obs) if (inView(o.x, o.y, 160)) list.push({ y: o.y, o });
    for (const o of outer) if (inView(o.x, o.y, 160)) list.push({ y: o.y, o });
    T.teams.forEach((tm, team) => { const [sx, sy] = R.stallAt(team); if (inView(sx, sy, 200)) list.push({ y: sy, stall: team, x: sx, yy: sy }); });
    for (const e of V.ents) {
      if (e.dead || e.kind === 'zone') continue;
      if (e.kind === 'hero' && e.respawnT > 0) continue;
      if (e.kind !== 'tower' && e.kind !== 'core' && e.team !== myTeam && !vis.has(e.id)) continue;
      const x = e.px != null ? e.px + (e.x - e.px) * alpha : e.x, y = e.py != null ? e.py + (e.y - e.py) * alpha : e.y;
      if (!inView(x, y)) continue;
      const hop = e.kind === 'hero' && st(e.id).hop;
      if (hop) { const k = ease.outCubic(hop.t / 0.2); list.push({ y, e, x: hop.x + (x - hop.x) * k, yy: hop.y + (y - hop.y) * k }); continue; }
      list.push({ y: e.kind === 'proj' ? y + 60 : e.kind === 'courier' ? y + 80 : y, e, x, yy: y });
    }
    list.sort((a, b) => a.y - b.y);
    for (const it of list) {
      if (it.stall != null) drawStall(it.stall, it.x, it.yy, tsec, me);
      else if (it.o) drawObs(it.o, tsec);
      else drawEnt(V, it.e, it.x, it.yy, tsec, me);
    }
    // 特效
    drawFx(V, tsec, me, false);
    // 螢火蟲
    for (const f of flies) {
      const x = f.x + Math.sin(tsec * 0.4 * f.s + f.p) * 60, y = f.y + Math.cos(tsec * 0.53 * f.s + f.p * 2) * 36; if (!inView(x, y, 20)) continue;
      const a = 0.5 + 0.5 * Math.sin(tsec * 2.2 * f.s + f.p * 3); ctx.globalAlpha = a * 0.9; ctx.drawImage(flyGlow, x - 9, y - 9, 18, 18);
    }
    ctx.globalAlpha = 1;
    // 戰爭迷霧
    drawFog(V, myTeam, vx0, vy0, vw, vh);
    // 血條（迷霧上面）
    for (const it of list) if (it.e) drawBars(V, it.e, it.x, it.yy, me);
    // 浮字
    for (const tx of R.texts) {
      const k = tx.t / 1.1, y = tx.y - ease.outCubic(Math.min(1, k)) * 50, x = tx.x + (tx.dx || 0) * ease.outCubic(Math.min(1, k));
      ctx.globalAlpha = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
      const sc = tx.big ? 1 + 0.5 * Math.max(0, 1 - tx.t * 5) : 1;
      ctx.font = `900 ${Math.round((tx.big ? 30 : 22) * sc)}px "jf-openhuninn", "Huninn", system-ui, sans-serif`; ctx.textAlign = 'center';
      ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(40,25,20,0.85)'; ctx.strokeText(tx.s, x, y); ctx.fillStyle = tx.col; ctx.fillText(tx.s, x, y);
      ctx.globalAlpha = 1;
    }
    // 點地板的小圈圈
    for (const m of R.marks) { const k = m.t / 0.5; ctx.globalAlpha = 1 - k; ctx.strokeStyle = m.col; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(m.x, m.y, 30 * (1 - k * 0.6), 14 * (1 - k * 0.6), 0, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1; }
    ctx.setTransform(R.dpr, 0, 0, R.dpr, 0, 0);
    drawSplash(W, H);
  };
  R.tick = (dt) => {
    for (const f of R.fx) f.t += dt; R.fx = R.fx.filter((f) => f.t < f.life);
    for (const t of R.texts) t.t += dt; R.texts = R.texts.filter((t) => t.t < 1.1);
    for (const m of R.marks) m.t += dt; R.marks = R.marks.filter((m) => m.t < 0.5);
    for (const a of anim.values()) {
      a.flash = Math.max(0, a.flash - dt * 6); 
      if (a.atk && (a.atk.t += dt) > a.atk.w + 0.3) a.atk = null;
      if (a.cast && (a.cast.t += dt) > castLife(a.cast.kind, a.cast.ct)) a.cast = null;
      if (a.hop && (a.hop.t += dt) > 0.2) a.hop = null;
      const acc = -260 * a.squash - 14 * a.sv; a.sv += acc * dt; a.squash += a.sv * dt;
    }
    if (R.splash) { R.splash.t += dt; if (R.splash.t > 1.7) R.splash = null; }
  };
  R.mark = (x, y, col = '#7cf09a') => R.marks.push({ x, y, t: 0, col });

  function twinkle(x, y, r, col) {
    ctx.fillStyle = col; ctx.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, rr = i % 2 ? r * 0.3 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    ctx.closePath(); ctx.fill();
  }
  R.stallAt = (team) => stallSpot(T, team);
  function drawStall(team, x, y, t, me) {
    shadow(x, y + 4, 100, 22, 0.22);
    blit(A.stall[team], x, y);
    // 自己家的店：活著、在附近、還沒開商店時，頭上跳一個「點我買裝備」
    if (me && me.team === team && me.respawnT <= 0 && R.shopHint) {
      const b = Math.sin(t * 5) * 6, ty = y - 230 + b;
      ctx.save(); ctx.font = '900 20px "jf-openhuninn", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const w = ctx.measureText('點我買裝備').width + 28;
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.roundRect(x - w / 2, ty - 18, w, 36, 18); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - 9, ty + 17); ctx.lineTo(x, ty + 30); ctx.lineTo(x + 9, ty + 17); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 8, ty + 14, 16, 5);
      ctx.fillStyle = INK; ctx.fillText('點我買裝備', x, ty + 1); ctx.restore();
    }
  }
  function blit(s, x, y, sc = 1, flip = 1) {
    const w = (s.w || s.W) * sc, h = (s.h || s.H) * sc;
    if (flip < 0) { ctx.save(); ctx.translate(x, y); ctx.scale(-1, 1); ctx.drawImage(s.c, -s.ax * sc, -s.ay * sc, w, h); ctx.restore(); }
    else ctx.drawImage(s.c, x - s.ax * sc, y - s.ay * sc, w, h);
  }
  function shadow(x, y, rx, ry = rx * 0.38, a = 0.22) { ctx.fillStyle = `rgba(50,40,20,${a})`; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); }

  function drawObs(o, t) { // 影子已經畫在地面圖上（地圖外那圈裝飾樹除外）
    const [s, sc, dy] = obsSprite(A, o), src = mip(tintFor(s.c, o.x, o.y), sc * R.cam.z * R.dpr / SUPER);
    const w = (s.w || s.W) * sc, h = (s.h || s.H) * sc;
    if (o.edge && Math.abs(R.dpr * R.cam.z - ground.s) < 1e-4) { // 邊界的樹牆不搖：先縮到剛好的大小，一點對一點貼（家門口一次有五十棵）
      if (o.out) shadow(o.x + 8, o.y + 4, o.r * 0.9);
      const zd = ground.s, q = Math.round(sc * 10) / 10, k = Math.round(q * 10), list = edgeTrees.get(src) || edgeTrees.set(src, []).get(src), cw = Math.round((s.w || s.W) * q * zd), ch = Math.round((s.h || s.H) * q * zd);
      let c = list[k];
      if (!c) { c = list[k] = document.createElement('canvas'); c.width = cw; c.height = ch; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, cw, ch); }
      const m = ctx.getTransform(); ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(c, Math.round(m.e + (o.x - s.ax * q) * zd), Math.round(m.f + (o.y + dy - s.ay * q) * zd)); ctx.setTransform(m); return;
    }
    if (o.kind === 'tree') {
      if (o.out) shadow(o.x + 8, o.y + 4, o.r * 0.9);
      const sway = Math.sin(t * 0.8 + o.v * 20) * 0.015;
      ctx.save(); ctx.translate(o.x, o.y + dy); ctx.rotate(sway); ctx.drawImage(src, -s.ax * sc, -s.ay * sc, w, h); ctx.restore();
    } else ctx.drawImage(src, o.x - s.ax * sc, o.y + dy - s.ay * sc, w, h);
  }

  function drawEnt(V, e, x, y, t, me) {
    const a = st(e.id);
    if (e.kind === 'hero') return drawHero(V, e, x, y, t, a, me);
    if (e.kind === 'creep' || e.kind === 'neutral') {
      const s = e.kind === 'creep' ? A.creeps[e.team][e.type] : A.rts.U[e.type];
      const sc = e.kind === 'creep' ? (e.type === 'heavy' ? 0.95 : 0.78) : e.type === 'golem' ? 0.9 : 0.85;
      shadow(x, y + 2, e.r * 1.1);
      const ph = t * 10 + e.id, bob = e.moving ? Math.abs(Math.sin(ph)) * 7 : 0;
      const sq = 1 + a.squash * 0.02 + (e.moving ? (Math.abs(Math.sin(ph)) - 0.5) * 0.08 : Math.sin(t * 2.6 + e.id) * 0.018);
      const hp = a.atk ? hitPose(a.atk.t, a.atk.w, a.atk.dx, a.atk.dy, a.atk.melee, 0.8) : null, f = e.face || 1;
      ctx.save(); ctx.translate(x + (hp ? hp.x : 0), y - bob + (hp ? hp.y : 0));
      ctx.rotate((hp ? hp.rot * f : 0) + (e.moving ? Math.sin(ph) * 0.07 : 0));
      ctx.scale(f * (hp ? hp.sx : 1) / sq, sq * (hp ? hp.sy : 1));
      ctx.drawImage(s.c, -s.ax * sc, -s.ay * sc, (s.w || s.W) * sc, (s.h || s.H) * sc);
      if (a.flash > 0.05) { const w = whiteFor('u' + e.kind + e.type + e.team, s.c); ctx.globalAlpha = a.flash * 0.8; ctx.drawImage(w, -s.ax * sc, -s.ay * sc, (s.w || s.W) * sc, (s.h || s.H) * sc); ctx.globalAlpha = 1; }
      ctx.restore();
      if (e.stunT > 0) stars(x, y - 50, t);
      return;
    }
    if (e.kind === 'tower') {
      const s = A.towers[e.team][e.tier];
      drawShadow(ctx, shadowOf(s), x, y + 6); shadow(x + 4, y + 6, 62, 22, 0.25);
      const hurt = a.flash > 0 ? (Math.random() - 0.5) * 3 : 0;
      blit(s, x + hurt, y + 8);
      A.drawBanner(ctx, x + 14, y + 8 - s.ay + s.top + 2, T.teams[e.team].color, t);
      if (a.flash > 0.05) { ctx.globalAlpha = a.flash * 0.5; const w = whiteFor('tw' + e.team + e.tier, s.c); ctx.drawImage(w, x - s.ax, y + 8 - s.ay, s.w, s.h); ctx.globalAlpha = 1; }
      return;
    }
    if (e.kind === 'core') {
      const s = A.rts.B.hourglass;
      drawShadow(ctx, shadowOf(s), x, y + 10); shadow(x, y + 6, 110, 40, 0.25);
      const top = y + 20 - s.ay;
      ctx.drawImage(s.c, x - s.ax, top, s.W, s.H);
      drawHourglass(ctx, x, top + s.glassAt + 4, 2.6, t, clamp(e.hp / e.maxHp, 0, 1));
      // 隊伍光圈
      ctx.strokeStyle = T.teams[e.team].color; ctx.lineWidth = 6; ctx.globalAlpha = 0.5 + 0.2 * Math.sin(t * 2);
      ctx.beginPath(); ctx.ellipse(x, y + 18, 120, 42, 0, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
      if (e.team === 1) { ctx.fillStyle = 'rgba(80,60,140,0.12)'; ctx.beginPath(); ctx.ellipse(x, y - 80, 90, 130, 0, 0, Math.PI * 2); ctx.fill(); }
      return;
    }
    if (e.kind === 'proj') return drawProj(V, e, x, y, t);
    if (e.kind === 'courier') { const bob = Math.sin(t * 5 + e.id) * 6; shadow(x, y + 30, 18, 6, 0.15); blit(A.plane, x, y - 30 + bob, 1, e.face || 1); return; }
  }

  function drawHero(V, h, x, y, t, a, me) {
    const img = bodies[h.key]; if (!img) return;
    const H0 = 96, sc = H0 / img.height, w = img.width * sc;
    const inv = (h.buffs || []).some((b) => b.invis);
    const isMe = me && h.id === me.id;
    // 腳下圈圈
    const col = T.teams[h.team].color;
    ctx.save();
    ctx.strokeStyle = isMe ? '#fff7b0' : col; ctx.lineWidth = isMe ? 5 : 4; ctx.globalAlpha = isMe ? 0.9 : 0.75;
    ctx.beginPath(); ctx.ellipse(x, y + 2, h.r * 1.5, h.r * 0.6, 0, 0, Math.PI * 2); ctx.stroke();
    if (isMe) { ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke(); }
    ctx.restore();
    shadow(x, y + 2, h.r * 1.2);
    // 旋風、暴風雪光環
    for (const b of h.buffs || []) if (b.aura) drawAura(h, x, y, b, t);
    const moving = h.moving && !h.stunT;
    const step = moving ? Math.sin(t * 11 + h.id) : 0;
    const c = a.cast, hp = a.atk && !c ? hitPose(a.atk.t, a.atk.w, a.atk.dx, a.atk.dy, a.atk.melee) : null;
    const p = c ? castPose(c.kind, c.t, c.ct, c.dx, c.dy) : null;
    const spin = (h.buffs || []).find((b) => b.aura), f = h.face || 1;
    let ox = 0, oy = 0, rot = moving && !p ? step * 0.05 : 0, sx = 1, sy = 1, turn = 1, up = moving ? Math.abs(step) * 6 : Math.sin(t * 2 + h.id) * 1.2;
    const stretch = 1 + (moving ? Math.abs(step) * 0.04 : 0) + a.squash * 0.015;
    sx /= Math.sqrt(stretch); sy *= stretch;
    for (const q of [p, hp]) if (q) { ox += q.x; oy += q.y; rot += q.rot * f; sx *= q.sx; sy *= q.sy; if (q.up) up = q.up; if (q.turn) turn *= q.turn; }
    if (a.hop) { up += Math.sin(clamp(a.hop.t / 0.2, 0, 1) * Math.PI) * 52; }
    // 旋風中：整隻一直轉圈；暴風雪：左右搖擺跳舞
    if (spin) { const kind = typeof spin.aura === 'string' ? spin.aura : spin.aura.kind; if (kind === 'spin') { const w = Math.cos(t * 17); turn *= (w < 0 ? -1 : 1) * Math.max(0.3, Math.abs(w)); up += 10 + Math.sin(t * 9) * 5; rot += Math.sin(t * 9) * 0.08; } else { rot += Math.sin(t * 9) * 0.13; up += Math.abs(Math.sin(t * 9)) * 13; } }
    const puffed = (h.buffs || []).some((b) => b.k === 'W' && (h.key === 'hulu' || h.key === 'lili'));
    if (puffed && !p) { const s = 1.1 + Math.sin(t * 5) * 0.015; sx *= s; sy *= s; }
    const cimg = casts[h.key], useCast = cimg && ((p && p.cast) || spin), pic = useCast ? cimg : img, pw = pic.width * H0 / pic.height;
    if (c) castBack(c, h, x, y, t, f);
    if (puffed) spikes(x, y - up, h.key, t);
    const body = (gx, gy, al) => {
      ctx.save(); ctx.translate(x + ox + gx, y + oy - up + gy);
      if (p && p.ball) { ctx.translate(0, -H0 / 2); ctx.rotate(rot); ctx.translate(0, H0 / 2); } else ctx.rotate(rot);
      ctx.scale(f * turn * sx, sy);
      ctx.globalAlpha = al * (inv ? (h.team === (me ? me.team : 0) ? 0.4 : 0) : 1) * (h.recallT > 0 ? 0.85 : 1);
      ctx.drawImage(pic, -pw / 2, -H0, pw, H0);
      if (a.flash > 0.05 && al === 1) { ctx.globalAlpha *= a.flash * 0.75; ctx.drawImage(whiteFor((useCast ? 'c' : 'h') + h.key, pic), -pw / 2, -H0, pw, H0); }
      ctx.restore();
    };
    // 衝刺、撲擊拖殘影
    if (c && (h.dash || a.hop || (c.t < 0.22 && (c.kind === 'dash' || c.kind === 'fly' || c.kind === 'roll')))) for (const n of [3, 2, 1]) body(-c.dx * 24 * n, -c.dy * 24 * n, 0.34 - n * 0.08);
    body(0, 0, 1);
    if (c && !inv) castFront(c, h, x + ox, y + oy - up, t, f);
    if (h.stunT > 0) stars(x, y - H0 - 6, t);
    if (h.rootT > 0) vines(x, y, t);
    if (h.shield > 0) { ctx.save(); ctx.globalAlpha = 0.35 + 0.1 * Math.sin(t * 4); ctx.fillStyle = '#8fe3a0'; ctx.strokeStyle = '#3f8f5a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(x, y - 46, 46, 58, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore(); }
    if (h.recallT > 0) { ctx.save(); const k = 1 - h.recallT / T.hero.recall; ctx.strokeStyle = '#ffe39a'; ctx.lineWidth = 5; ctx.globalAlpha = 0.8; ctx.beginPath(); ctx.ellipse(x, y, 50, 20, 0, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2); ctx.stroke(); for (let i = 0; i < 5; i++) { const ph = (t * 1.5 + i / 5) % 1; twinkle(x + Math.cos(i * 2.4) * 30, y - ph * 110, 5 * (1 - ph), '#fff3b0'); } ctx.restore(); }
    if ((h.slowed || 0) > 0) { /* 客人端沒有減速資料 */ }
  }
  // ---------- 放招時身體周圍的效果 ----------
  const wedge = (x, y, ang, len, w, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x + Math.cos(ang + 1.57) * w, y + Math.sin(ang + 1.57) * w); ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len); ctx.lineTo(x - Math.cos(ang + 1.57) * w, y - Math.sin(ang + 1.57) * w); ctx.closePath(); ctx.fill(); };
  // 柔柔的光暈：每個顏色先畫一次存起來，之後只貼圖
  const glows = new Map();
  function glow(col) {
    let c = glows.get(col); if (c) return c;
    c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d'), gr = g.createRadialGradient(48, 48, 4, 48, 48, 48);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.45, col); gr.addColorStop(1, col + '00'); g.fillStyle = gr; g.fillRect(0, 0, 96, 96);
    glows.set(col, c); return c;
  }
  // 角色後面：蓄力時光點往身上收，出手時爆開
  function castBack(c, h, x, y, t, f) {
    const col = HERO_COLOR[h.key] || '#fff', cy = y - 48, big = c.ult ? 1.45 : 1;
    ctx.save();
    if (c.t < c.ct) {
      const u = c.t / c.ct;
      const gr = (40 + 42 * u) * big; ctx.globalAlpha = 0.35 + 0.6 * u; ctx.drawImage(glow(col), x - gr, cy - gr, gr * 2, gr * 2);
      for (let i = 0; i < 9; i++) { const a = i * 0.7 + h.id, q = (u * 1.3 + i * 0.13) % 1, d = 88 * big * (1 - q); ctx.globalAlpha = q; ctx.fillStyle = i % 2 ? '#fff' : col; ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, cy + Math.sin(a) * d * 0.8, 3 + 4 * q, 0, 7); ctx.fill(); }
    } else {
      const k = (c.t - c.ct) / 0.26;
      if (k < 1 && c.kind !== 'sneak') { // 一圈長短不一的光芒，不用細光圈（會像呼拉圈）
        const e = ease.outCubic(k); ctx.globalAlpha = 1 - k;
        for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6 + h.id, r0 = 34 + 44 * e * big, l = (i % 2 ? 30 : 52) * big * (1 - k * 0.6); wedge(x + Math.cos(a) * r0, cy + Math.sin(a) * r0, a, l, 7 * (1 - k), i % 2 ? '#fff' : col); }
      }
    }
    ctx.restore();
  }
  // 角色前面：出手方向的氣流，還有每招自己的小道具
  function castFront(c, h, x, y, t, f) {
    const col = HERO_COLOR[h.key] || '#fff', r = c.t - c.ct, k = r / 0.24, ang = Math.atan2(c.dy, c.dx), cy = y - 46;
    ctx.save();
    if (r >= 0 && k < 1 && ['throw', 'toss', 'spray', 'dash', 'fly', 'hug', 'pounce'].includes(c.kind)) {
      const back = c.kind === 'dash' || c.kind === 'fly' || c.kind === 'pounce'; // 衝刺的氣流留在身後
      ctx.globalAlpha = 1 - k;
      for (let i = -2; i <= 2; i++) { const a = ang + (back ? Math.PI : 0) + i * (back ? 0.1 : 0.24), d = 34 + 40 * ease.outCubic(k); wedge(x + Math.cos(a) * d + (back ? -Math.sin(ang) * i * 13 : 0), cy + Math.sin(a) * d + (back ? Math.cos(ang) * i * 13 : 0), a, (62 - Math.abs(i) * 12) * (1 - k * 0.4), 8 * (1 - k), i % 2 ? '#fff' : col); }
    }
    if (c.kind === 'slam' && r >= 0 && r < 0.4) { // 地面裂開、揚塵
      const q = r / 0.4; ctx.globalAlpha = (1 - q) * 0.9; ctx.strokeStyle = 'rgba(61,43,34,0.8)'; ctx.lineWidth = 5 * (1 - q) + 1; ctx.lineJoin = 'round';
      for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.3, L = 95 * ease.outCubic(Math.min(1, q * 3)); ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * 26, y + Math.sin(a) * 14); ctx.lineTo(x + Math.cos(a + 0.14) * L * 0.6, y + Math.sin(a + 0.14) * L * 0.4); ctx.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L * 0.6); ctx.stroke(); }
      ctx.fillStyle = '#f5ecd5'; for (let i = 0; i < 8; i++) { const s = i % 2 ? 1 : -1, d = 30 + (i * 11) + 50 * q; ctx.globalAlpha = (1 - q) * 0.8; ctx.beginPath(); ctx.arc(x + s * d, y - 4 + (i * 13 % 17) - 24 * q * (0.5 + (i * 7 % 5) / 5), (9 + i * 5 % 9) * (1 - q * 0.6), 0, 7); ctx.fill(); }
    }
    if (c.kind === 'bell') { // 手邊搖一顆大鐘
      const s = ease.outBack(clamp(c.t / 0.18, 0, 1)), sw = r > 0 ? Math.sin(r * 19) * Math.exp(-r * 2.4) * 0.8 : -0.4 * s;
      ctx.translate(x - f * 54, y - 84); ctx.rotate(sw); ctx.scale(s, s); ctx.fillStyle = '#ffd25a'; ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.arc(0, 38, 8, 0, 7); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-32, 34); ctx.quadraticCurveTo(-24, 26, -22, 6); ctx.quadraticCurveTo(-20, -20, 0, -20); ctx.quadraticCurveTo(20, -20, 22, 6); ctx.quadraticCurveTo(24, 26, 32, 34); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.ellipse(-10, 0, 4, 11, 0.2, 0, 7); ctx.fill();
    }
    if (c.kind === 'snack') { // 手上的瓜子越咬越小
      const left = clamp(1 - c.t / 0.7, 0, 1); if (left > 0) { ctx.save(); ctx.translate(x + f * 12, y - 36); ctx.rotate(0.3 * f); ctx.scale(0.45 + left * 0.75, 0.45 + left * 0.75); ctx.fillStyle = '#3a3230'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, -20); ctx.bezierCurveTo(17, -8, 14, 14, 0, 18); ctx.bezierCurveTo(-14, 14, -17, -8, 0, -20); ctx.fill(); ctx.stroke(); ctx.restore(); }
      for (let i = 0; i < 5; i++) { const q = (c.t * 2.4 + i * 0.2) % 1; ctx.globalAlpha = (1 - q) * left; ctx.fillStyle = '#e8c98a'; ctx.beginPath(); ctx.arc(x + f * 12 + (i - 2) * 11 * q, y - 34 + 26 * q * q, 3, 0, 7); ctx.fill(); }
    }
    if (c.kind === 'hug' && r > 0) for (let i = 0; i < 5; i++) { const q = clamp(r / 0.55 - i * 0.07, 0, 1); if (q > 0) heart(x + c.dx * 26 + (i - 2) * 17, y - 82 - q * 44, 9 + (i % 2) * 4, 1 - q); }
    if (c.kind === 'shout' && r > 0) { // 叫聲：短短的弧線一波一波出去
      ctx.strokeStyle = '#fff'; ctx.lineCap = 'round';
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const q = (r * 2.6 + i / 3) % 1; ctx.globalAlpha = (1 - q) * clamp((0.6 - r) * 5, 0, 1); ctx.lineWidth = 8 * (1 - q) + 2; ctx.beginPath(); ctx.arc(x, y - 66, 40 + q * 70, s > 0 ? -0.5 : Math.PI - 0.5, s > 0 ? 0.5 : Math.PI + 0.5); ctx.stroke(); }
    }
    if (c.kind === 'shake' && r > 0) for (let i = 0; i < 12; i++) { const q = clamp(r / 0.45 - (i % 4) * 0.1, 0, 1), a = i * 0.53; if (q <= 0) continue; ctx.globalAlpha = 1 - q; ctx.fillStyle = i % 3 ? '#e7c27a' : '#fff3cf'; ctx.beginPath(); ctx.arc(x + Math.cos(a) * (34 + 74 * q), y - 50 + Math.sin(a) * (34 + 50 * q), 6 * (1 - q * 0.5), 0, 7); ctx.fill(); }
    if (c.kind === 'roll') for (let i = 0; i < 4; i++) { const q = (c.t * 4 + i * 0.25) % 1; ctx.globalAlpha = (1 - q) * 0.7; ctx.fillStyle = '#f0dfb8'; ctx.beginPath(); ctx.arc(x - c.dx * (24 + 40 * q), y - 4 - c.dy * 30 * q - 12 * q, 11 * (1 - q * 0.4), 0, 7); ctx.fill(); }
    if (c.kind === 'raise' && r > 0) for (let i = 0; i < 7; i++) { const q = clamp(r / 0.5 - i * 0.04, 0, 1); if (q > 0) twinkleA(x + Math.cos(i * 0.9) * 46, y - 60 - q * 74, 10 * (1 - q * 0.5), i % 2 ? '#fff' : col, 1 - q); }
    ctx.restore();
  }
  // 呼嚕毛炸開、栗栗豎刺：效果還在的期間，身體後面一圈尖尖的
  function spikes(x, y, key, t) {
    ctx.save(); ctx.fillStyle = key === 'lili' ? '#b98a5e' : '#5a4a48'; ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.beginPath();
    const n = key === 'lili' ? 20 : 26, long = key === 'lili' ? 70 : 60;
    for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n - Math.PI / 2, rr = i % 2 ? 46 : long + Math.sin(t * 9 + i) * 3; ctx.lineTo(x + Math.cos(a) * rr * 0.86, y - 48 + Math.sin(a) * rr); }
    ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  }
  function stars(x, y, t) { for (let i = 0; i < 3; i++) { const a = t * 5 + i * 2.1; twinkle(x + Math.cos(a) * 22, y + Math.sin(a) * 7, 7, '#ffe14d'); } }
  function vines(x, y, t) { ctx.save(); ctx.strokeStyle = '#4f9a55'; ctx.lineWidth = 4; for (let i = 0; i < 4; i++) { const a = i * 1.6 + 0.3; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * 30, y + 4); ctx.quadraticCurveTo(x + Math.cos(a) * 16, y - 30 + Math.sin(t * 3 + i) * 4, x + Math.cos(a + 0.5) * 10, y - 46); ctx.stroke(); } ctx.fillStyle = '#ff8fab'; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(x - 20 + i * 20, y - 40 + (i % 2) * 8, 5, 0, 7); ctx.fill(); } ctx.restore(); }

  function drawAura(h, x, y, b, t) {
    const r = b.r || (b.aura && b.aura.radius) || 300;
    const kind = typeof b.aura === 'string' ? b.aura : b.aura.kind;
    ctx.save();
    if (kind === 'spin') {
      ctx.globalAlpha = 0.18; ctx.fillStyle = '#f2d18b'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 0.85; ctx.strokeStyle = '#e7c27a'; ctx.lineWidth = 6;
      for (let i = 0; i < 4; i++) { const a0 = t * 9 + i * Math.PI / 2; ctx.beginPath(); ctx.ellipse(x, y - 40, r * (0.4 + i * 0.13), r * 0.18 * (0.4 + i * 0.13) + 10, 0, a0, a0 + 1.6); ctx.stroke(); }
      ctx.fillStyle = '#d9b06a'; for (let i = 0; i < 14; i++) { const a = t * 7 + i; ctx.beginPath(); ctx.arc(x + Math.cos(a) * r * 0.8, y - 20 + Math.sin(a) * r * 0.35, 5, 0, 7); ctx.fill(); }
    } else {
      ctx.globalAlpha = 0.2; ctx.fillStyle = '#d8efff'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 0.9;
      for (let i = 0; i < 22; i++) { const a = t * 1.8 + i * 0.9, rr = (i * 53 % r); flake(x + Math.cos(a) * rr, y - 30 + Math.sin(a) * rr * 0.5 - ((t * 60 + i * 20) % 60), 6); }
    }
    ctx.restore();
  }
  function flake(x, y, r) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.4; ctx.beginPath(); for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; ctx.moveTo(x - Math.cos(a) * r, y - Math.sin(a) * r); ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } ctx.stroke(); }

  function drawProj(V, p, x, y, t) {
    if (p.delay > 0) return;
    const ang = Math.atan2(p.vy || 0, p.vx || 1);
    ctx.save(); ctx.translate(x, y);
    const shot = p.pk === 'line' ? p.hero + p.k : p.shot;
    switch (shot) {
      case 'seed': case 'mimiR': ctx.rotate(ang); ctx.fillStyle = '#2b2b2b'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.ellipse(0, 0, 11, 6, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.strokeStyle = '#ddd'; ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(7, 0); ctx.stroke(); break;
      case 'bubble': ctx.fillStyle = 'rgba(170,225,255,0.6)'; ctx.strokeStyle = '#4fa3d1'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 10, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-3, -3, 3, 0, 7); ctx.fill(); break;
      case 'sun': ctx.rotate(t * 6); ctx.fillStyle = '#ffd23f'; twinkle(0, 0, 14, '#ffb703'); ctx.beginPath(); ctx.arc(0, 0, 7, 0, 7); ctx.fill(); break;
      case 'feather': ctx.rotate(ang); ctx.fillStyle = '#3f7fd9'; ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(14, 0); ctx.quadraticCurveTo(0, -8, -14, -2); ctx.quadraticCurveTo(0, 6, 14, 0); ctx.fill(); ctx.stroke(); break;
      case 'note': ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(-3, 6, 6, 4.5, -0.4, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(2, -12, 3, 18); ctx.fillRect(2, -12, 9, 3); break;
      case 'tower': { const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 16); g.addColorStop(0, '#fffbe0'); g.addColorStop(1, 'rgba(255,200,80,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 16, 0, 7); ctx.fill(); ctx.fillStyle = '#f2bd4e'; ctx.beginPath(); ctx.arc(0, 0, 7, 0, 7); ctx.fill(); break; }
      case 'pebble': ctx.fillStyle = '#b99a6a'; ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, 6, 0, 7); ctx.fill(); ctx.stroke(); break;
      case 'spore': ctx.fillStyle = 'rgba(140,200,150,0.85)'; ctx.beginPath(); ctx.arc(0, 0, 8, 0, 7); ctx.fill(); break;
      case 'guadiQ': { // 舌頭：從呱滴嘴巴拉到舌尖
        ctx.restore(); const o = V.byId.get(p.owner);
        if (o && !o.dead) { ctx.strokeStyle = INK; ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(o.x, o.y - 50); ctx.lineTo(x, y); ctx.stroke(); ctx.strokeStyle = '#ff8fab'; ctx.lineWidth = 8; ctx.stroke(); }
        ctx.fillStyle = '#ff8fab'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y, 12, 0, 7); ctx.fill(); ctx.stroke(); return;
      }
      case 'gagaR': { ctx.rotate(ang); for (let i = 0; i < 5; i++) { const off = (i - 2) * 26; ctx.save(); ctx.translate(-i * 10, off); ctx.rotate(Math.sin(t * 20 + i) * 0.2); ctx.fillStyle = i % 2 ? '#3f7fd9' : '#8ec5ff'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(30, 0); ctx.quadraticCurveTo(0, -16, -30, -4); ctx.quadraticCurveTo(0, 12, 30, 0); ctx.fill(); ctx.stroke(); ctx.restore(); } ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 4; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(-20, 0, 40 + i * 20, -0.8 + t * 8, 0.4 + t * 8); ctx.stroke(); } break; }
      default: ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, 6, 0, 7); ctx.fill();
    }
    ctx.restore();
  }

  function drawZone(z, now, t, mine) {
    const col = HERO_COLOR[z.hero] || '#fff';
    const left = z.fire - now; // 還沒落下
    ctx.save();
    if (!z.fired && left > 0) {
      // 預告圈：慢慢縮進來
      const k = 1 - clamp(left / 1.2, 0, 1);
      ctx.globalAlpha = 0.25; ctx.fillStyle = mine ? col : '#ff5a5a'; ctx.beginPath(); ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 0.9; ctx.strokeStyle = mine ? '#fff' : '#ff5a5a'; ctx.lineWidth = 5; ctx.setLineDash([18, 12]); ctx.lineDashOffset = -t * 40; ctx.stroke(); ctx.setLineDash([]);
      ctx.globalAlpha = 0.5; ctx.fillStyle = mine ? col : '#ff5a5a'; ctx.beginPath(); ctx.arc(z.x, z.y, z.radius * k, 0, Math.PI * 2); ctx.fill();
      if (z.hero === 'shaishai' && z.k === 'R') { const drop = 420 * (1 - ease.outCubic(k)); ctx.globalAlpha = 1; sun(z.x, z.y - 60 - drop, 60 + 20 * k, t); }
      if (z.hero === 'guadi') { ctx.globalAlpha = 1; bubble(z.x, z.y - 80 - 200 * (1 - k), 50); }
    } else if (z.hero === 'shaishai' && z.k === 'W') {
      ctx.globalAlpha = 0.35; const g = ctx.createRadialGradient(z.x, z.y, 0, z.x, z.y, z.radius); g.addColorStop(0, '#ffb703'); g.addColorStop(1, 'rgba(255,120,0,0.1)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 0.8; ctx.strokeStyle = '#ff8c42'; ctx.lineWidth = 3;
      for (let i = 0; i < 7; i++) { const x = z.x + (i - 3) * z.radius * 0.25, ph = (t * 1.5 + i * 0.3) % 1; ctx.globalAlpha = 0.8 * (1 - ph); ctx.beginPath(); ctx.moveTo(x, z.y - ph * 60); ctx.quadraticCurveTo(x + 8, z.y - ph * 60 - 12, x, z.y - ph * 60 - 24); ctx.quadraticCurveTo(x - 8, z.y - ph * 60 - 36, x, z.y - ph * 60 - 48); ctx.stroke(); }
    }
    ctx.restore();
  }
  function sun(x, y, r, t) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(t * 1.5);
    ctx.fillStyle = '#ffb703'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
    ctx.beginPath(); for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12, rr = i % 2 ? r : r * 1.35; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffe14d'; ctx.beginPath(); ctx.arc(0, 0, r * 0.85, 0, 7); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  function bubble(x, y, r) { ctx.fillStyle = 'rgba(170,225,255,0.45)'; ctx.strokeStyle = '#4fa3d1'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.stroke(); ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.beginPath(); ctx.ellipse(x - r * 0.35, y - r * 0.4, r * 0.25, r * 0.15, -0.6, 0, 7); ctx.fill(); }

  function drawAim(me, aim) {
    // 瞄準：範圍圈要清楚（跟規則一樣是正圓），放出去會打到哪裡一看就懂
    ctx.save();
    const fill = 'rgba(255,255,255,0.32)', edge = 'rgba(255,255,255,0.95)', ink = 'rgba(61,43,34,0.55)';
    const ring = (x, y, r, dash) => {
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.strokeStyle = ink; ctx.lineWidth = 6; ctx.setLineDash(dash || []); ctx.stroke();
      ctx.strokeStyle = edge; ctx.lineWidth = 3; ctx.stroke(); ctx.setLineDash([]);
    };
    if (aim.range) { ctx.globalAlpha = 0.85; ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.beginPath(); ctx.arc(me.x, me.y, aim.range, 0, Math.PI * 2); ctx.fill(); ring(me.x, me.y, aim.range, [14, 10]); }
    ctx.globalAlpha = 1;
    const dx = aim.x - me.x, dy = aim.y - me.y, l = Math.hypot(dx, dy) || 1;
    const clampPt = () => (l > (aim.range || 1e9) ? [me.x + dx / l * aim.range, me.y + dy / l * aim.range] : [aim.x, aim.y]);
    if (aim.type === 'line' || aim.type === 'dash' || aim.type === 'cone') {
      const len = aim.type === 'dash' ? Math.min(l, aim.range) : aim.range, w = Math.max(aim.width || 0, 50);
      ctx.translate(me.x, me.y); ctx.rotate(Math.atan2(dy, dx));
      ctx.beginPath();
      if (aim.type === 'cone') { ctx.moveTo(0, 0); ctx.arc(0, 0, len, -aim.spread / 2, aim.spread / 2); ctx.closePath(); }
      else { ctx.moveTo(0, -w / 2); ctx.lineTo(len - w * 0.2, -w / 2); ctx.lineTo(len - w * 0.2, -w * 0.85); ctx.lineTo(len + w * 0.6, 0); ctx.lineTo(len - w * 0.2, w * 0.85); ctx.lineTo(len - w * 0.2, w / 2); ctx.lineTo(0, w / 2); ctx.closePath(); }
      ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 5; ctx.stroke(); ctx.strokeStyle = edge; ctx.lineWidth = 2.5; ctx.stroke();
    } else if (aim.radius) {
      const self = aim.type === 'self_aoe' || aim.type === 'ally_heal';
      const [cx, cy] = self ? [me.x, me.y] : clampPt();
      ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(cx, cy, aim.radius, 0, Math.PI * 2); ctx.fill(); ring(cx, cy, aim.radius);
    } else if (aim.type === 'blink' || aim.type === 'target') {
      const [px, py] = clampPt();
      ring(px, py, aim.type === 'blink' ? 36 : 44);
    }
    ctx.restore();
  }

  const GROUND_FX = new Set(['boom', 'healAoe']);
  function drawFx(V, t, me, ground) {
    for (const f of R.fx) {
      if (GROUND_FX.has(f.k) !== ground) continue;
      const k = f.t / f.life;
      ctx.save();
      switch (f.k) {
        case 'poof': for (let i = 0; i < 6; i++) { const a = i * 1.05; ctx.globalAlpha = (1 - k) * 0.8; ctx.fillStyle = '#f5ecd5'; ctx.beginPath(); ctx.arc(f.x + Math.cos(a) * 30 * ease.outCubic(k), f.y - 20 + Math.sin(a) * 15 * ease.outCubic(k), 12 * (1 - k * 0.5), 0, 7); ctx.fill(); } break;
        case 'alert': { const u = V.byId.get(f.id); if (!u || u.dead) break; const s = ease.outBack(clamp(k * 4, 0, 1)); ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1; ctx.translate(u.x, u.y - 72 - s * 8); ctx.scale(s, s); ctx.font = '900 30px "jf-openhuninn", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 7; ctx.strokeStyle = INK; ctx.strokeText('!', 0, 0); ctx.fillStyle = '#ffcf3a'; ctx.fillText('!', 0, 0); break; }
        case 'ko': { // 被打倒：往後翻一圈飛出去再消失
          const sp = f.kind === 'creep' ? A.creeps[f.team][f.type] : A.rts.U[f.type]; if (!sp) break;
          const sc = 0.8, w = (sp.w || sp.W) * sc, hh = (sp.h || sp.H) * sc;
          ctx.globalAlpha = k > 0.5 ? (1 - k) * 2 : 1; ctx.translate(f.x + f.dir * 46 * ease.outCubic(k), f.y - 24 - Math.sin(k * Math.PI) * 44); ctx.rotate(f.dir * k * 3.4); ctx.scale(1 - k * 0.35, 1 - k * 0.35);
          ctx.drawImage(sp.c, -w / 2, -hh * 0.62, w, hh); break;
        }
        case 'puff': for (let i = 0; i < 8; i++) { const a = i * 0.8; ctx.globalAlpha = (1 - k) * 0.7; ctx.fillStyle = HERO_COLOR[f.hero] || '#fff'; ctx.beginPath(); ctx.arc(f.x + Math.cos(a) * 40 * k, f.y - 40 + Math.sin(a) * 30 * k, 10 * (1 - k), 0, 7); ctx.fill(); } break;
        case 'stars': for (let i = 0; i < 7; i++) { const a = i * 0.9 + k * 2; twinkleA(f.x + Math.cos(a) * 60 * ease.outCubic(k), f.y - 60 + Math.sin(a) * 40 * ease.outCubic(k) - k * 30, 10 * (1 - k), '#ffe14d', 1 - k); } break;
        case 'sparkle': for (let i = 0; i < 6; i++) twinkleA(f.x + Math.cos(i) * 30, f.y - 60 - k * 40 + Math.sin(i) * 20, 8 * (1 - k), '#fff3b0', 1 - k); break;
        case 'lvl': { const h = V.byId.get(f.id); const x = h ? h.x : f.x, y = h ? h.y : f.y; ctx.globalAlpha = 1 - k; ctx.strokeStyle = '#ffe14d'; ctx.lineWidth = 6; ctx.beginPath(); ctx.ellipse(x, y, 40 + k * 60, 16 + k * 24, 0, 0, Math.PI * 2); ctx.stroke(); ctx.font = '900 26px system-ui'; ctx.textAlign = 'center'; ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.strokeText('升級！', x, y - 120 - k * 30); ctx.fillStyle = '#ffe14d'; ctx.fillText('升級！', x, y - 120 - k * 30); break; }
        case 'crumble': for (let i = 0; i < (f.big ? 26 : 14); i++) { const a = i * 2.4, sp = 80 + (i * 37) % 90; ctx.globalAlpha = 1 - k; ctx.fillStyle = i % 2 ? '#e9cf92' : '#c99f66'; ctx.save(); ctx.translate(f.x + Math.cos(a) * sp * k, f.y - 60 + Math.sin(a) * sp * 0.5 * k + 200 * k * k); ctx.rotate(k * 8 + i); ctx.fillRect(-8, -8, 16, 16); ctx.restore(); } ctx.globalAlpha = (1 - k) * 0.5; ctx.fillStyle = '#f5ecd5'; ctx.beginPath(); ctx.arc(f.x, f.y - 40, 80 + 80 * k, 0, 7); ctx.fill(); break;
        case 'claw': ctx.globalAlpha = 1 - k; ctx.strokeStyle = '#ffe14d'; ctx.lineWidth = 6; for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(f.x - 30 + i * 16, f.y - 90); ctx.lineTo(f.x + 20 + i * 16, f.y - 20); ctx.stroke(); } break;
        case 'pop': ctx.globalAlpha = 1 - k; ctx.strokeStyle = HERO_COLOR[f.hero] || '#fff'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(f.x, f.y, 10 + 40 * k, 0, 7); ctx.stroke(); break;
        case 'leaf': { const h = V.byId.get(f.id); if (!h) break; ctx.globalAlpha = 1 - k; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + k * 4; ctx.fillStyle = '#6fcf7f'; ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(h.x + Math.cos(a) * 50, h.y - 50 + Math.sin(a) * 30, 14, 8, a, 0, 7); ctx.fill(); ctx.stroke(); } break; }
        case 'healAoe': ctx.globalAlpha = (1 - k) * 0.6; ctx.fillStyle = '#9ff0b0'; ctx.beginPath(); ctx.arc(f.x, f.y, f.r * ease.outCubic(Math.min(1, k * 2)), 0, 7); ctx.fill(); for (let i = 0; i < 8; i++) heart(f.x + Math.cos(i) * f.r * 0.6, f.y - 30 - k * 80 + Math.sin(i * 2) * 30, 10, 1 - k); break;
        case 'boom': boom(f, k, t); break;
      }
      ctx.restore();
    }
  }
  function twinkleA(x, y, r, col, a) { ctx.globalAlpha = Math.max(0, a); twinkle(x, y, r, col); }
  function heart(x, y, r, a) { ctx.globalAlpha = Math.max(0, a); ctx.fillStyle = '#ff6b8a'; ctx.beginPath(); ctx.moveTo(x, y + r); ctx.bezierCurveTo(x - r * 1.4, y, x - r * 0.6, y - r, x, y - r * 0.3); ctx.bezierCurveTo(x + r * 0.6, y - r, x + r * 1.4, y, x, y + r); ctx.fill(); }
  function boom(f, k, t) {
    const r = f.r, col = HERO_COLOR[f.hero] || '#fff', e = ease.outCubic(Math.min(1, k * 1.6));
    const key = f.hero + f.sk;
    ctx.globalAlpha = (1 - k) * 0.5; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(f.x, f.y, r * e, 0, 7); ctx.fill();
    ctx.globalAlpha = 1 - k; ctx.strokeStyle = '#fff'; ctx.lineWidth = 8 * (1 - k) + 2; ctx.beginPath(); ctx.arc(f.x, f.y, r * e, 0, 7); ctx.stroke();
    if (key === 'huluR' || key === 'gagaQ') { ctx.fillStyle = '#b8a48c'; for (let i = 0; i < 12; i++) { const a = i * 0.52; ctx.save(); ctx.translate(f.x + Math.cos(a) * r * e * 0.9, f.y + Math.sin(a) * r * 0.55 * e - 30 * Math.sin(k * Math.PI)); ctx.rotate(i); ctx.fillRect(-9, -7, 18, 14); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.strokeRect(-9, -7, 18, 14); ctx.restore(); } }
    if (key === 'liliR') for (let i = 0; i < 14; i++) { const a = i * 0.45; flower(f.x + Math.cos(a) * r * 0.8 * e, f.y + Math.sin(a) * r * 0.5 * e, 14 * Math.min(1, k * 3), 1 - k * k); }
    if (key === 'dangdangR') { ctx.globalAlpha = 1 - k; clock(f.x, f.y - 20, r * 0.5 * e, t); }
    if (key === 'dangdangQ' || key === 'gagaW') { ctx.strokeStyle = col; ctx.lineWidth = 5; for (let i = 0; i < 3; i++) { const kk = clamp(k * 1.5 - i * 0.2, 0, 1); ctx.globalAlpha = 1 - kk; ctx.beginPath(); ctx.arc(f.x, f.y, r * kk, 0, 7); ctx.stroke(); } }
    if (key === 'shaishaiR') { ctx.globalAlpha = (1 - k) * 0.8; const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, r); g.addColorStop(0, '#fff8c8'); g.addColorStop(1, 'rgba(255,183,3,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(f.x, f.y, r * 1.1, r * 0.7, 0, 0, 7); ctx.fill(); }
    if (key === 'guadiR') for (let i = 0; i < 10; i++) { const a = i * 0.63; ctx.globalAlpha = 1 - k; bubble(f.x + Math.cos(a) * r * 0.7 * e, f.y - 20 + Math.sin(a) * r * 0.4 * e - k * 40, 14 + (i % 3) * 6); }
    if (key === 'sasaW') { ctx.fillStyle = '#d9b06a'; for (let i = 0; i < 18; i++) { const a = i * 0.35; ctx.globalAlpha = 1 - k; ctx.beginPath(); ctx.arc(f.x + Math.cos(a) * r * e, f.y - 20 + Math.sin(a) * r * 0.55 * e, 6, 0, 7); ctx.fill(); } }
  }
  function flower(x, y, r, a) { ctx.globalAlpha = Math.max(0, a); for (let i = 0; i < 5; i++) { const an = i * 1.256; ctx.fillStyle = '#ff8fab'; ctx.beginPath(); ctx.ellipse(x + Math.cos(an) * r * 0.6, y - 20 + Math.sin(an) * r * 0.6, r * 0.5, r * 0.32, an, 0, 7); ctx.fill(); } ctx.fillStyle = '#ffe14d'; ctx.beginPath(); ctx.arc(x, y - 20, r * 0.3, 0, 7); ctx.fill(); }
  function clock(x, y, r, t) { ctx.fillStyle = 'rgba(255,250,230,0.8)'; ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.stroke(); ctx.lineWidth = 4; for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8); ctx.lineTo(x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92); ctx.stroke(); } ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - r * 0.6); ctx.moveTo(x, y); ctx.lineTo(x + r * 0.4, y); ctx.stroke(); }

  function drawFog(V, team, vx0, vy0, vw, vh) {
    const fw = fog.width, fh = fog.height, kx = fw / vw, ky = fh / vh;
    fg.setTransform(1, 0, 0, 1, 0, 0);
    fg.globalCompositeOperation = 'source-over'; fg.clearRect(0, 0, fw, fh);
    fg.fillStyle = 'rgba(28,32,60,0.5)'; fg.fillRect(0, 0, fw, fh);
    fg.globalCompositeOperation = 'destination-out';
    const eyes = V.eyes ? V.eyes[team] : [];
    for (const [x, y, r] of eyes) {
      const sx = (x - vx0) * kx, sy = (y - vy0) * ky, sr = r * kx;
      if (sx < -sr || sy < -sr || sx > fw + sr || sy > fh + sr) continue;
      const g = fg.createRadialGradient(sx, sy, sr * 0.75, sx, sy, sr);
      g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      fg.fillStyle = g; fg.beginPath(); fg.arc(sx, sy, sr, 0, Math.PI * 2); fg.fill();
    }
    fg.globalCompositeOperation = 'source-over';
    ctx.save(); ctx.imageSmoothingEnabled = true; ctx.drawImage(fog, vx0, vy0, vw, vh); ctx.restore();
  }

  function drawBars(V, e, x, y, me) {
    if (e.kind === 'proj' || e.kind === 'courier') return;
    // 大螢幕的血條和名字跟著介面放大（往上長，不蓋住身體）
    const bs = clamp((R.ui || 1) / R.cam.z, 1, 1.25), up = e.kind === 'hero' ? 104 : e.kind === 'core' ? 195 : e.kind === 'tower' ? 166 : 58;
    if (bs > 1.01) { ctx.save(); ctx.translate(x, y - up); ctx.scale(bs, bs); ctx.translate(-x, -(y - up)); bars(V, e, x, y, me); ctx.restore(); } else bars(V, e, x, y, me);
  }
  function bars(V, e, x, y, me) {
    const myTeam = me ? me.team : 0;
    if (e.kind === 'hero') {
      if ((e.buffs || []).some((b) => b.invis) && e.team !== myTeam) return;
      const w = 84, bx = x - w / 2, by = y - 128;
      const ally = e.team === myTeam;
      // 名牌
      ctx.font = '800 15px system-ui'; ctx.textAlign = 'center';
      const name = (e.pname || T.heroes[e.key].name);
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(40,25,20,0.8)'; ctx.strokeText(name, x + 8, by - 8); ctx.fillStyle = me && e.id === me.id ? '#fff7b0' : '#fff'; ctx.fillText(name, x + 8, by - 8);
      // 等級圓
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(bx - 4, by + 7, 13, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffe14d'; ctx.font = '900 14px system-ui'; ctx.fillText(e.level, bx - 4, by + 12);
      rbar(bx + 10, by, w - 10, 11, e.hp / e.maxHp, ally ? (me && e.id === me.id ? '#7ee06a' : '#4fd18b') : '#ff5a5a', e.shield > 0 ? e.shield / e.maxHp : 0);
      // 每 250 血一格
      ctx.strokeStyle = 'rgba(40,25,20,0.45)'; ctx.lineWidth = 1;
      for (let v = 250; v < e.maxHp; v += 250) { const xx = bx + 10 + (w - 10) * v / e.maxHp; ctx.beginPath(); ctx.moveTo(xx, by + 1); ctx.lineTo(xx, by + 10); ctx.stroke(); }
      rbar(bx + 10, by + 13, w - 10, 5, e.mp / e.maxMp, '#5aa9ff');
      return;
    }
    if (e.kind === 'tower' || e.kind === 'core') {
      const w = e.kind === 'core' ? 150 : 100, by = y - (e.kind === 'core' ? 205 : 176);
      rbar(x - w / 2, by, w, 10, e.hp / e.maxHp, e.team === myTeam ? '#4fd18b' : '#ff5a5a');
      return;
    }
    if (e.hp >= e.maxHp) return;
    const w = e.kind === 'neutral' && e.type === 'golem' ? 64 : 44;
    rbar(x - w / 2, y - (e.type === 'heavy' || e.type === 'golem' ? 86 : 64), w, 6, e.hp / e.maxHp, e.team === 2 ? '#ffb347' : e.team === myTeam ? '#4fd18b' : '#ff5a5a');
  }
  function rbar(x, y, w, h, k, col, shield = 0) {
    ctx.fillStyle = 'rgba(40,25,20,0.85)'; ctx.beginPath(); ctx.roundRect(x - 2, y - 2, w + 4, h + 4, 4); ctx.fill();
    ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect(x, y, Math.max(0, w * clamp(k, 0, 1)), h, 3); ctx.fill();
    if (shield > 0) { ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillRect(x + w * clamp(k, 0, 1), y, Math.min(w * (1 - clamp(k, 0, 1)), w * shield), h); }
    ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(x, y, w * clamp(k, 0, 1), h * 0.4);
  }

  function drawSplash(W, H) {
    const s = R.splash; if (!s) return;
    const art = heroArt[s.key]; if (!art || !art.ult) return;
    const k = s.t, inK = ease.outBack(clamp(k / 0.35, 0, 1)), outK = k > 1.3 ? ease.outCubic(clamp((k - 1.3) / 0.4, 0, 1)) : 0;
    const h = Math.min(H * 0.42, 300), w = art.ult.width * h / art.ult.height;
    const fromLeft = s.team === 0;
    // 彩帶只到畫面中間的英雄旁邊為止，不要蓋住正在放大絕的人（手機螢幕矮，特別容易擋到）
    const rib = Math.min(W * 0.62, W / 2 - 80);
    const x = fromLeft ? -w + inK * (w + 30) - outK * (w + 60) : W - inK * (w + 30) + outK * (w + 60);
    const y = H * 0.22;
    ctx.save();
    // 底下彩帶
    ctx.globalAlpha = 0.9 * (1 - outK);
    ctx.fillStyle = T.teams[s.team].color;
    ctx.beginPath(); if (fromLeft) { ctx.moveTo(0, y + h * 0.55); ctx.lineTo(rib * inK, y + h * 0.45); ctx.lineTo(rib * 0.97 * inK, y + h * 0.75); ctx.lineTo(0, y + h * 0.8); } else { ctx.moveTo(W, y + h * 0.55); ctx.lineTo(W - rib * inK, y + h * 0.45); ctx.lineTo(W - rib * 0.97 * inK, y + h * 0.75); ctx.lineTo(W, y + h * 0.8); } ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 1 - outK;
    ctx.drawImage(art.ult, x, y, w, h);
    ctx.font = `900 ${Math.round(h * 0.16)}px "jf-openhuninn", system-ui, sans-serif`; ctx.textAlign = fromLeft ? 'left' : 'right';
    { const room = rib - w - 46, tw = ctx.measureText(s.name).width; if (tw > room) ctx.font = `900 ${Math.max(15, Math.floor(h * 0.16 * room / tw))}px "jf-openhuninn", system-ui, sans-serif`; }
    const tx = fromLeft ? x + w + 10 : x - 10, ty = y + h * 0.68;
    ctx.lineWidth = 8; ctx.strokeStyle = INK; ctx.strokeText(s.name, tx, ty); ctx.fillStyle = '#fff'; ctx.fillText(s.name, tx, ty);
    ctx.restore();
  }

  // 小地圖
  let miniFog = null;
  R.drawMini = (mc, V, me) => {
    const g = mc.getContext('2d'), S = T.world.size, k = mc.width / S;
    g.drawImage(ground.mini, 0, 0, mc.width, mc.height);
    const team = me ? me.team : 0, vis = V.vis[team];
    // 迷霧（淡淡的）
    const fm = miniFog || (miniFog = document.createElement('canvas')); fm.width = mc.width; fm.height = mc.height;
    const fg = fm.getContext('2d'); fg.fillStyle = 'rgba(28,32,60,0.4)'; fg.fillRect(0, 0, fm.width, fm.height);
    fg.globalCompositeOperation = 'destination-out';
    for (const [x, y, r] of (V.eyes ? V.eyes[team] : [])) { fg.beginPath(); fg.arc(x * k, y * k, r * k, 0, 7); fg.fill(); }
    g.drawImage(fm, 0, 0);
    for (const e of V.ents) {
      if (e.dead || e.kind === 'proj' || e.kind === 'zone') continue;
      if (e.kind === 'hero') continue;
      if (e.kind !== 'tower' && e.kind !== 'core' && e.team !== team && !vis.has(e.id)) continue;
      const col = e.team === 2 ? '#ffb347' : T.teams[e.team].color;
      g.fillStyle = col; g.strokeStyle = INK; g.lineWidth = 1.5;
      if (e.kind === 'tower') { g.beginPath(); g.rect(e.x * k - 5, e.y * k - 5, 10, 10); g.fill(); g.stroke(); }
      else if (e.kind === 'core') { g.beginPath(); g.arc(e.x * k, e.y * k, 9, 0, 7); g.fill(); g.stroke(); }
      else if (e.kind === 'courier') { g.fillStyle = '#fff'; g.fillRect(e.x * k - 2, e.y * k - 2, 4, 4); }
      else { g.beginPath(); g.arc(e.x * k, e.y * k, 2.6, 0, 7); g.fill(); }
    }
    for (const h of V.heroes) {
      if (h.respawnT > 0) continue;
      if (h.team !== team && !vis.has(h.id)) continue;
      const art = heroArt[h.key];
      const x = h.x * k, y = h.y * k, r = me && h.id === me.id ? 11 : 9;
      g.fillStyle = T.teams[h.team].color; g.beginPath(); g.arc(x, y, r + 2, 0, 7); g.fill();
      g.save(); g.beginPath(); g.arc(x, y, r, 0, 7); g.clip(); g.fillStyle = '#fff'; g.fill();
      if (art && art.face) { const f = art.face, s = (r * 2.4) / f.height; g.drawImage(f, x - f.width * s / 2, y - r * 1.1, f.width * s, f.height * s); }
      g.restore();
      if (me && h.id === me.id) { g.strokeStyle = '#fff7b0'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r + 3, 0, 7); g.stroke(); }
    }
    // 鏡頭框
    g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 1.6;
    g.strokeRect((R.cam.x - R.W / 2 / R.cam.z) * k, (R.cam.y - R.H / 2 / R.cam.z) * k, R.W / R.cam.z * k, R.H / R.cam.z * k);
    // 求救／注意點
    for (const p of R.pings || []) { const kk = (performance.now() - p.at) / 2000; if (kk > 1) continue; g.strokeStyle = '#ffe14d'; g.lineWidth = 2.5; g.globalAlpha = 1 - kk; g.beginPath(); g.arc(p.x * k, p.y * k, 6 + kk * 14, 0, 7); g.stroke(); g.globalAlpha = 1; }
  };

  R.resize();
  return R;
}
