// 畫面：地形（先畫好一大張）、建築、角色、特效、迷霧、小地圖
import { buildSprites, drawHourglass, whiteOf, iconCanvas, INK } from './sprites.js';
import { ease, rng, clamp } from './util.js';
import { T_WATER, T_ROCK } from './map.js';
import { visibleToPlayer, exploredForPlayer, foe, auraR } from './sim.js';
import { castShadow, drawShadow } from './light.js';
import { minion, kiln, pavilion, windmill, drawBlades, drawBanner, TEAM_COLORS } from './minions.js';

export const teamColor = (G, team) => (team < 0 ? '#fff1b0' : G.players[team] && G.players[team].faction === 'mold' ? '#8f67b8' : TEAM_COLORS[team % TEAM_COLORS.length]);

export async function loadArt(base = 'art/') {
  const names = ['sasa', 'mimi', 'lili', 'guadi', 'hulu', 'gaga'];
  const out = {};
  await Promise.all(names.map((n) => new Promise((res) => {
    const im = new Image(); im.onload = () => { out[n] = im; res(); }; im.onerror = () => res(); im.src = base + n + '.webp';
  })));
  return out;
}

// 大圖縮小要分段縮，邊才不會鋸齒
function downscale(img, h) {
  let w0 = img.width, h0 = img.height, src = img;
  while (h0 / 2 > h) {
    const c = document.createElement('canvas'); c.width = Math.round(w0 / 2); c.height = Math.round(h0 / 2);
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height);
    src = c; w0 = c.width; h0 = c.height;
  }
  const c = document.createElement('canvas'); c.width = Math.round(w0 * h / h0); c.height = Math.round(h);
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height);
  return c;
}

export function createRenderer(G, art, baseScale = 1) {
  const sp = buildSprites();
  sp.B.tower_forest = kiln(); sp.B.tower_pond = pavilion(); sp.B.tower_wind = windmill();
  const tun = G.tuning;
  // 角色貼圖：英雄用官方圖，小兵用程式畫（依隊伍顏色各一份，第一次用到才畫）
  const unitSpr = {};
  const sprCache = {};
  function getSpr(type, team) {
    const key = type + '|' + team;
    if (sprCache[key]) return sprCache[key];
    const d = tun.units[type]; if (!d) return null;
    let out = null;
    if (d.role === 'hero') {
      const img = art[d.art];
      if (img) { const c = downscale(img, d.size * 2.6); out = { c, w: d.size * c.width / c.height, h: d.size, white: whiteOf(c) }; }
    } else if (d.faction === 'mold') {
      const s = sp.U[type], size = d.size;
      out = { c: s.c, w: size * s.w / s.ay, h: size * s.h / s.ay, white: whiteOf(s.c), oy: size * (s.h - s.ay) / s.ay };
    } else {
      const s = minion(d.body, d.role, teamColor(G, team));
      const k = d.size / s.unit;
      out = { c: s.c, w: s.w * k, h: s.h * k, white: whiteOf(s.c), oy: (s.h - s.ay) * k, top: d.size };
    }
    sprCache[key] = out;
    if (out && !unitSpr[type]) unitSpr[type] = out;
    return out;
  }
  // 選取判定用：先把場上有的都準備好
  for (const e of G.list) if (e.kind === 'unit') getSpr(e.type, e.team);
  for (const t in tun.units) if (!unitSpr[t]) getSpr(t, G.me);
  const bWhite = {};
  for (const k in sp.B) bWhite[k] = whiteOf(sp.B[k].c);
  const bKey = (b) => (b.type === 'tower' && G.players[b.team] && G.players[b.team].faction !== 'sand' && sp.B['tower_' + G.players[b.team].faction] ? 'tower_' + G.players[b.team].faction : b.type);

  // ---------- 滑鼠點到建築了嗎：看畫出來的樣子，不是看一個大方框 ----------
  // 每種建築留一張「哪裡有畫東西」的小圖（1 格 = 畫面上 1 點，第一次用到才做）
  const bMask = {};
  function maskOf(bk) {
    if (bMask[bk] !== undefined) return bMask[bk];
    let m = null;
    try {
      const src = sp.B[bk].c, w = Math.round(src.width / sp.S), h = Math.round(src.height / sp.S);
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(src, 0, 0, w, h);
      const d = g.getImageData(0, 0, w, h).data, a = new Uint8Array(w * h);
      for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3] > 60 ? 1 : 0;
      m = { w, h, a };
    } catch { m = null; } // 讀不到像素（很少見）就退回用方框判定
    return (bMask[bk] = m);
  }
  // 回傳 0＝沒點到；1＝點到它佔的地面或圖的邊邊（寬鬆 6 點）；2＝點在畫出來的實心部分上
  function hitBuilding(b, wx, wy) {
    const T = G.T, bd = tun.buildings[b.type];
    const inBase = wx > b.tx * T && wx < (b.tx + b.w) * T && wy > b.ty * T && wy < (b.ty + b.h) * T;
    if (bd.farm) return inBase ? 1 : 0; // 果園是平的一塊地
    const bk = bKey(b), s = sp.B[bk], m = maskOf(bk);
    const w = s.c.width / sp.S, h = s.c.height / sp.S;
    const x0 = b.x - s.ax, y0 = (b.ty + b.h) * T - s.ay;
    if (!m) return inBase || (wx > b.tx * T && wx < (b.tx + b.w) * T && wy > b.ty * T - b.h * T * 0.9 && wy < (b.ty + b.h) * T) ? 1 : 0;
    if (wx < x0 - 60 || wx > x0 + w + 60 || wy < y0 - 130 || wy > y0 + h + 6) return inBase ? 1 : 0;
    // 還在蓋：只長出下面那一截
    const grown = b.built < 1 ? h * (1 - (0.15 + 0.85 * b.built)) : 0;
    const solid = (px, py) => {
      const lx = Math.floor(px - x0), ly = Math.floor(py - y0);
      return lx >= 0 && ly >= grown && lx < m.w && ly < m.h && m.a[ly * m.w + lx] === 1;
    };
    if (solid(wx, wy)) return 2;
    if (inBase || solid(wx - 6, wy) || solid(wx + 6, wy) || solid(wx, wy - 6) || solid(wx, wy + 6)) return 1;
    // 蓋好以後另外畫上去、會動的部分也點得到：塔頂的小沙漏、時之沙漏的大沙漏、風車的扇葉（位置要跟 drawBuilding 一致）
    if (b.built >= 1) {
      const glass = (cy, k) => wx > b.x - 16 * k && wx < b.x + 16 * k && wy > cy - 45 * k && wy < cy + 5 * k;
      if (bk === 'tower' && glass(y0 + s.top - 1, 1.25)) return 1;
      if (b.type === 'hourglass' && glass(y0 + s.glassAt + 4, 2.6)) return 1;
      if (bk === 'tower_wind') { const dx = wx - b.x, dy = wy - (y0 + s.hub[1]); if (dx * dx + dy * dy < 56 * 56) return 1; }
    }
    return 0;
  }
  // 畫的先後（越大越後畫＝越前面），撿選要跟它一致
  const depthOf = (e) => (e.kind === 'building' ? (e.ty + e.h) * G.T - (tun.buildings[e.type].farm ? 80 : 0) : e.kind === 'res' ? e.y + 10 : e.y);
  const resClusters = clusterRes(G);

  // 影子：建築與棕櫚先做好一張倒在地上的剪影，每格只貼圖
  const shadows = new Map();
  const shadowOf = (key, s, o) => { let v = shadows.get(key); if (!v) shadows.set(key, v = castShadow(s, sp.S, { alpha: 0.44, ...o })); return v; };
  const terrain = paintTerrain(G, baseScale);
  for (const k of ['food', 'wood', 'sand']) terrain.icons[k] = iconCanvas(k, 16);
  const fogN = G.N + MIST_PAD * 2; // 霧比地圖大一圈，地圖外面也是雲，不會有一條直直的邊
  const fogC = document.createElement('canvas'); fogC.width = fogC.height = fogN;
  const fogG = fogC.getContext('2d');
  const fogImg = fogG.createImageData(fogN, fogN);
  const fogBig = document.createElement('canvas'); fogBig.width = fogBig.height = terrain.mist.width;
  const fogBigG = fogBig.getContext('2d');
  // 沒探索過的遮罩（邊緣先糊過），拿來切「霧裡看得到地形輪廓」的那張圖
  const maskC = document.createElement('canvas'); maskC.width = maskC.height = fogN * 3;
  const maskG = maskC.getContext('2d');
  const canBlur = 'filter' in maskG;
  let fogStamp = -1;
  const seenNow = new Uint8Array(G.N * G.N).fill(9); // 上次畫的樣子：0 沒探索、1 探索過、2 看得到

  const fx = [];        // 粒子與飄字
  const marks = [];     // 指令標記
  const corpses = [];
  const R = rng(5);

  function updateFog() {
    if (fogStamp === G.visT) return;
    fogStamp = G.visT;
    const d = fogImg.data, N = G.N, Q = fogBig.width, M = MIST_PAD;
    const P = G.players[G.me];
    let same = true;
    for (let i = 0; i < N * N; i++) { const v = G.revealAll || P.vis[i] ? 2 : P.explored[i] ? 1 : 0; if (seenNow[i] !== v) { seenNow[i] = v; same = false; } }
    if (same) return; // 視野沒變就不用重畫
    const soft = (blur, out, r, g, b, alphaOf) => { // 一格一點的圖放大成邊緣柔和的遮罩
      for (let y = 0, j = 0; y < fogN; y++) for (let x = 0; x < fogN; x++, j += 4) {
        const ix = x - M, iy = y - M, inside = ix >= 0 && iy >= 0 && ix < N && iy < N;
        d[j] = r; d[j + 1] = g; d[j + 2] = b; d[j + 3] = inside ? alphaOf[seenNow[iy * N + ix]] : out;
      }
      fogG.putImageData(fogImg, 0, 0);
      maskG.clearRect(0, 0, maskC.width, maskC.height);
      if (canBlur) maskG.filter = `blur(${blur}px)`;
      maskG.drawImage(fogC, 0, 0, maskC.width, maskC.height);
      if (canBlur) maskG.filter = 'none';
    };
    fogBigG.globalCompositeOperation = 'source-over';
    fogBigG.clearRect(0, 0, Q, Q);
    // 1. 沒探索過（和地圖外面）：遮罩切出霧裡的地形
    soft(3.6, 255, 0, 0, 0, [255, 0, 0]);
    fogBigG.drawImage(maskC, 0, 0, Q, Q);
    fogBigG.globalCompositeOperation = 'source-in';
    fogBigG.drawImage(terrain.mist, 0, 0);
    fogBigG.globalCompositeOperation = 'source-over';
    fogBigG.drawImage(terrain.mistEdge, 0, 0); // 地圖邊緣一圈固定有雲，接到外面
    // 2. 探索過但現在看不到：只薄薄暗一層，墊在霧下面
    soft(3, 72, 62, 48, 92, [72, 72, 0]);
    fogBigG.globalCompositeOperation = 'destination-over';
    fogBigG.drawImage(maskC, 0, 0, Q, Q);
    fogBigG.globalCompositeOperation = 'source-over';
  }
  // 把霧貼到畫面上（只貼看得到的那一塊）
  function drawFog(ctx, x0, y0, x1, y1) {
    const o = MIST_PAD * G.T, k = fogBig.width / (fogN * G.T), W = fogN * G.T;
    const a = clamp(x0 + o, 0, W), b = clamp(y0 + o, 0, W), c = clamp(x1 + o, 0, W), e = clamp(y1 + o, 0, W);
    if (c > a && e > b) ctx.drawImage(fogBig, a * k, b * k, (c - a) * k, (e - b) * k, a - o, b - o, c - a, e - b);
  }

  const isMold = (team) => team >= 0 && G.players[team] && G.players[team].faction === 'mold';
  // ---------- 事件 → 特效 ----------
  function onEvent(e, sel) {
    const t = G.t;
    switch (e.type) {
      case 'hit':
        for (let i = 0; i < 4; i++) fx.push({ k: 'spark', x: e.x + (R() - 0.5) * 12, y: e.y - 14 + (R() - 0.5) * 10, vx: (R() - 0.5) * 120, vy: -40 - R() * 80, life: 0.35, t0: t, c: isMold(e.team) ? '#bfe8c8' : '#ffe9a0', s: 3 + R() * 2 });
        break;
      case 'melee':
        fx.push({ k: 'pow', x: e.x + (R() - 0.5) * 8, y: e.y - 16, life: 0.22, t0: t, s: 12 });
        break;
      case 'splash': {
        const c = e.ptype === 'bubble' ? '#bfe9ff' : e.ptype === 'spore' ? '#d7b8f0' : '#f6d38a';
        for (let i = 0; i < 6; i++) fx.push({ k: 'dot', x: e.x, y: e.y, vx: (R() - 0.5) * 140, vy: -R() * 120, g: 260, life: 0.4, t0: t, c, s: 2.5 + R() * 2 });
        break;
      }
      case 'die': {
        if (e.kind === 'unit') {
          corpses.push({ type: e.etype, x: e.x, y: e.y, t0: t, face: e.face || 1, team: e.team });
          const c = isMold(e.team) ? '#cfe8d6' : '#f3e2bf';
          for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; fx.push({ k: 'puff', x: e.x + Math.cos(a) * 8, y: e.y - 8 + Math.sin(a) * 4, vx: Math.cos(a) * 40, vy: Math.sin(a) * 20 - 30, life: 0.7, t0: t, c, s: 7 + R() * 5 }); }
        } else if (e.kind === 'building') {
          for (let i = 0; i < 26; i++) { const a = R() * Math.PI * 2, d = R() * 50; fx.push({ k: 'puff', x: e.x + Math.cos(a) * d, y: e.y + Math.sin(a) * d * 0.5, vx: Math.cos(a) * 50, vy: -20 - R() * 50, life: 1.2 + R() * 0.6, t0: t, c: isMold(e.team) ? '#b8a7c8' : '#e9d3a6', s: 12 + R() * 12 }); }
          for (let i = 0; i < 14; i++) fx.push({ k: 'chip', x: e.x, y: e.y - 30, vx: (R() - 0.5) * 260, vy: -120 - R() * 160, g: 500, life: 0.9, t0: t, c: isMold(e.team) ? '#8f67b8' : '#c99d63', s: 4 + R() * 3, rot: R() * 6 });
        }
        break;
      }
      case 'deposit':
        fx.push({ k: 'text', x: e.x, y: e.y, life: 1.1, t0: t, txt: '+' + e.n, res: e.res });
        break;
      case 'built':
        for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; fx.push({ k: 'star', x: e.x + Math.cos(a) * 30, y: e.y + Math.sin(a) * 16 - 20, vx: Math.cos(a) * 90, vy: Math.sin(a) * 45 - 40, life: 0.8, t0: t, c: '#fff4c2', s: 4 + R() * 3 }); }
        break;
      case 'trained':
        for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; fx.push({ k: 'star', x: e.x, y: e.y - 12, vx: Math.cos(a) * 70, vy: Math.sin(a) * 40 - 30, life: 0.6, t0: t, c: '#fff4c2', s: 3 + R() * 2 }); }
        break;
      case 'skill': {
        const pal = { whirl: ['#f6d38a', '#fff3c9', '#ffe9a0'], quake: ['#b98a5a', '#e9d3a6', '#d8b07a'], splash: ['#bfe9ff', '#ffffff', '#9fe0a0'], rally: ['#5b8fd6', '#bcd6ff', '#ffffff'] }[e.kind] || ['#f6d38a', '#fff3c9', '#ffe9a0'];
        fx.push({ k: 'ring', x: e.x, y: e.y, r: e.r, life: 0.7, t0: t, c: pal[2] });
        if (e.kind === 'quake') fx.push({ k: 'ring', x: e.x, y: e.y, r: e.r * 0.6, life: 0.5, t0: t + 0.08, c: pal[0] });
        for (let i = 0; i < 36; i++) { const a = i / 36 * Math.PI * 2; fx.push({ k: e.kind === 'rally' && i % 2 ? 'feather' : 'dot', x: e.x + Math.cos(a) * 20, y: e.y + Math.sin(a) * 10, vx: Math.cos(a) * e.r * 2.2, vy: Math.sin(a) * e.r * 1.1 - 30, g: e.kind === 'quake' ? 400 : 120, life: 0.6, t0: t, c: pal[i % 2], s: 3 + R() * 3, rot: a }); }
        break;
      }
      case 'cmdMove': case 'cmdAttack': case 'cmdWork': case 'cmdRally':
        marks.push({ x: e.x, y: e.y, t0: t, k: e.type, id: e.id });
        break;
      case 'depleted':
        for (let i = 0; i < 10; i++) fx.push({ k: 'puff', x: e.x + (R() - 0.5) * 20, y: e.y, vx: (R() - 0.5) * 60, vy: -30 - R() * 30, life: 0.8, t0: t, c: '#f3e2bf', s: 8 + R() * 6 });
        break;
      case 'heroBack': case 'research':
        if (e.x) for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; fx.push({ k: 'star', x: e.x, y: e.y - 14, vx: Math.cos(a) * 110, vy: Math.sin(a) * 60 - 40, life: 0.9, t0: t, c: '#ffe27a', s: 4 + R() * 3 }); }
        break;
    }
    void sel;
  }

  // 走路揚沙、採集碎屑（每格隨機一點）
  function ambient(dt) {
    const t = G.t;
    for (const u of G.list) {
      if (u.dead || u.kind !== 'unit') continue;
      if (u.moving && R() < dt * 5) fx.push({ k: 'puff', x: u.x - u.vx * 0.05, y: u.y, vx: -u.vx * 0.15, vy: -10, life: 0.5, t0: t, c: isMold(u.team) ? 'rgba(180,200,180,0.8)' : 'rgba(250,236,205,0.9)', s: 4 + R() * 3 });
      if (u.working && t - u.working < 0.1 && R() < dt * 4) {
        const o = u.order; const tg = o && G.ents.get(o.id);
        const c = tg && tg.res === 'wood' ? '#c29462' : tg && tg.res === 'sand' ? '#ffd76a' : tg && tg.res === 'food' ? '#e5566e' : '#e9d3a6';
        fx.push({ k: 'chip', x: u.x + u.face * 12, y: u.y - 14, vx: u.face * (20 + R() * 40), vy: -60 - R() * 50, g: 300, life: 0.5, t0: t, c, s: 2.5 + R() * 1.5, rot: R() * 6 });
      }
    }
    for (const b of G.list) {
      if (b.dead || b.kind !== 'building' || b.built < 1) continue;
      if (b.hp < b.maxHp * 0.5 && R() < dt * 2.5) fx.push({ k: 'puff', x: b.x + (R() - 0.5) * b.w * 20, y: b.y - b.h * 18, vx: 8, vy: -26, life: 1.6, t0: t, c: isMold(b.team) ? 'rgba(150,170,150,0.7)' : 'rgba(110,100,95,0.55)', s: 9 + R() * 6 });
    }
  }

  // ---------- 主畫面 ----------
  function draw(ctx, V, dt) {
    const t = G.t, T = G.T, N = G.N, z = V.zoom;
    ambient(dt);
    updateFog();
    ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    ctx.fillStyle = `rgb(${MIST})`; ctx.fillRect(0, 0, V.w, V.h); // 地圖外面跟迷霧同一個顏色，接起來才沒有縫
    // 鏡頭位置取整數點，地面才能一點對一點貼，也不會邊移動邊糊
    const camX = Math.round(V.x * z * V.dpr), camY = Math.round(V.y * z * V.dpr);
    ctx.setTransform(V.dpr * z, 0, 0, V.dpr * z, -camX, -camY);
    const vx0 = V.x, vy0 = V.y, vx1 = V.x + V.w / z, vy1 = V.y + V.h / z;
    // 地形
    const sx = clamp(vx0, 0, N * T), sy = clamp(vy0, 0, N * T);
    const ex = clamp(vx1, 0, N * T), ey = clamp(vy1, 0, N * T);
    if (Math.abs(z * V.dpr - terrain.s) < 1e-4) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const Q = terrain.c.width, ax = clamp(camX, 0, Q), ay = clamp(camY, 0, Q), w = clamp(camX + Math.ceil(V.w * V.dpr), 0, Q) - ax, h = clamp(camY + Math.ceil(V.h * V.dpr), 0, Q) - ay;
      if (w > 0 && h > 0) ctx.drawImage(terrain.c, ax, ay, w, h, ax - camX, ay - camY, w, h);
      ctx.setTransform(V.dpr * z, 0, 0, V.dpr * z, -camX, -camY);
    } else if (ex > sx && ey > sy) ctx.drawImage(terrain.c, sx * terrain.s, sy * terrain.s, (ex - sx) * terrain.s, (ey - sy) * terrain.s, sx, sy, ex - sx, ey - sy);
    drawWater(ctx, t, vx0, vy0, vx1, vy1);
    drawWind(ctx, t, vx0, vy0, vx1, vy1);

    // 地上的東西：果園、地基、選取圈、標記
    for (const b of G.list) {
      if (b.dead || b.kind !== 'building') continue;
      if (!inView(b.x, b.y, 220)) continue;
      if (b.built < 1 && b.team === G.me) drawFoundation(ctx, b);
    }
    for (const id of V.sel) {
      const e = G.ents.get(id); if (!e || e.dead) continue;
      drawSelRing(ctx, e, V.selAt.get(id) || 0, t);
    }
    if (V.hover && !V.sel.has(V.hover)) { const e = G.ents.get(V.hover); if (e && !e.dead && (visibleToPlayer(G, e) || e.kind !== 'unit')) drawSelRing(ctx, e, -1, t, true); }
    drawMarks(ctx, t);
    const hero = G.ents.get(G.players[G.me].heroId);
    if (hero && !hero.dead) drawAura(ctx, hero, t);

    // 依 y 排序畫
    const items = [];
    for (const e of G.list) {
      if (e.dead) continue;
      if (!inView(e.x, e.y, e.kind === 'building' ? 260 : 120)) continue;
      if (e.kind === 'unit') { if (!visibleToPlayer(G, e)) continue; items.push([depthOf(e), e]); }
      else if (e.kind === 'building') { if (!exploredForPlayer(G, e)) continue; items.push([depthOf(e), e]); }
      else if (e.kind === 'res') { if (!exploredForPlayer(G, e)) continue; items.push([depthOf(e), e]); }
    }
    for (const c of corpses) items.push([c.y, c]);
    items.sort((a, b) => a[0] - b[0]);
    for (const [, e] of items) {
      if (e.kind === 'unit') drawUnit(ctx, e, t, V);
      else if (e.kind === 'building') drawBuilding(ctx, e, t);
      else if (e.kind === 'res') drawRes(ctx, e, t);
      else drawCorpse(ctx, e, t);
    }
    for (let i = corpses.length - 1; i >= 0; i--) if (t - corpses[i].t0 > 0.9) corpses.splice(i, 1);

    // 資源群的名牌：插在資源前面，不被別堆資源蓋住
    drawResLabels(ctx, V, t);
    drawProj(ctx, t);
    drawFx(ctx, t, Math.max(1, (V.ui || 1) / z));

    // 迷霧
    ctx.imageSmoothingEnabled = true;
    drawFog(ctx, vx0, vy0, vx1, vy1);

    // 血條（迷霧之上）
    for (const [, e] of items) if (e.kind === 'unit' || e.kind === 'building') drawHp(ctx, e, t, V);

    // 建築預覽
    if (V.ghost) drawGhost(ctx, V.ghost, t);
    // 框選
    if (V.box) {
      ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
      const { x0, y0, x1, y1 } = V.box;
      ctx.fillStyle = 'rgba(120,220,200,0.12)'; ctx.strokeStyle = 'rgba(160,250,230,0.9)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.roundRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0), 6); ctx.fill(); ctx.stroke();
    }

    function inView(x, y, pad) { return x > vx0 - pad && x < vx1 + pad && y > vy0 - pad && y < vy1 + pad * 1.6; }
  }

  function drawWater(ctx, t, vx0, vy0, vx1, vy1) {
    // 水面亮光一閃一閃
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.6;
    for (const w of terrain.glints) {
      if (w.x < vx0 - 40 || w.x > vx1 + 40 || w.y < vy0 - 40 || w.y > vy1 + 40) continue;
      const a = 0.5 + 0.5 * Math.sin(t * 1.6 + w.p);
      ctx.globalAlpha = a * 0.8;
      ctx.beginPath(); ctx.moveTo(w.x - 7, w.y); ctx.quadraticCurveTo(w.x, w.y - 2.5 * a, w.x + 7, w.y); ctx.stroke();
    }
    ctx.restore();
  }

  // 風吹過沙地：一道道淡淡的沙紋往右慢慢移、淡入淡出。位置由時間算出來，不用記狀態
  const gust = windSprite();
  function drawWind(ctx, t, vx0, vy0, vx1, vy1) {
    const C = 260, W = G.N * G.T;
    for (let gy = Math.floor(vy0 / C) - 1; gy <= vy1 / C; gy++) for (let gx = Math.floor((vx0 - 90) / C) - 1; gx <= vx1 / C; gx++) {
      const h = Math.abs(Math.sin(gx * 12.9898 + gy * 78.233) * 43758.5453) % 1, k = (t * 0.075 + h) % 1;
      const cyc = Math.floor(t * 0.075 + h), h2 = Math.abs(Math.sin(gx * 39.3 + gy * 11.1 + cyc * 7.7) * 24634.63) % 1;
      const x = (gx + h2) * C + k * 110, y = (gy + (h2 * 7.3) % 1) * C + k * 22;
      if (x < 40 || y < 40 || x > W - 170 || y > W - 60 || !terrain.dry(x + 60, y + 14)) continue;
      ctx.globalAlpha = Math.sin(k * Math.PI) * 0.75;
      ctx.drawImage(gust, x, y, 132, 40);
    }
    ctx.globalAlpha = 1;
  }

  function drawFoundation(ctx, b) {
    const T = G.T;
    ctx.save();
    ctx.fillStyle = 'rgba(160,110,60,0.22)';
    ctx.beginPath(); ctx.roundRect(b.tx * T + 3, b.ty * T + 3, b.w * T - 6, b.h * T - 6, 8); ctx.fill();
    ctx.setLineDash([8, 6]); ctx.strokeStyle = 'rgba(120,80,40,0.7)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
  }

  function drawSelRing(ctx, e, at, t, hover = false) {
    const k = at < 0 ? 1 : ease.outBack(clamp((t - at) / 0.28, 0, 1));
    ctx.save();
    const col = e.team < 0 ? '#fff1b0' : e.team === G.me ? '#7ff0d8' : foe(G, G.me, e.team) ? '#ff7a6b' : '#9fd0ff';
    ctx.strokeStyle = col; ctx.lineWidth = hover ? 1.5 : 2.5;
    ctx.globalAlpha = hover ? 0.6 : 1;
    if (e.kind === 'building') {
      const T = G.T;
      const rx = e.w * T * 0.62 * k, ry = e.h * T * 0.34 * k;
      ctx.beginPath(); ctx.ellipse(e.x, (e.ty + e.h) * T - e.h * T * 0.25, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
    } else {
      const r = (e.r || 14) * 1.35 * k;
      ctx.beginPath(); ctx.ellipse(e.x, e.y + 1, r, r * 0.5, 0, 0, Math.PI * 2); ctx.stroke();
      if (!hover) { ctx.globalAlpha = 0.25; ctx.fillStyle = col; ctx.fill(); }
    }
    ctx.restore();
  }

  function drawAura(ctx, h, t) {
    const r = auraR(G, h);
    ctx.save();
    ctx.strokeStyle = 'rgba(255,226,140,0.35)'; ctx.lineWidth = 2; ctx.setLineDash([10, 12]); ctx.lineDashOffset = -t * 14;
    ctx.beginPath(); ctx.ellipse(h.x, h.y, r, r * 0.55, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }

  function drawMarks(ctx, t) {
    for (let i = marks.length - 1; i >= 0; i--) {
      const m = marks[i], k = (t - m.t0) / 0.6;
      if (k >= 1) { marks.splice(i, 1); continue; }
      const e = ease.outCubic(k);
      const col = m.k === 'cmdAttack' ? '#ff6b5b' : m.k === 'cmdWork' ? '#ffd76a' : m.k === 'cmdRally' ? '#ffffff' : '#7ff0d8';
      ctx.save(); ctx.globalAlpha = 1 - k; ctx.strokeStyle = col; ctx.lineWidth = 3;
      const r = 22 * (1 - e) + 6;
      ctx.beginPath(); ctx.ellipse(m.x, m.y, r, r * 0.5, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(m.x, m.y, r * 0.45, r * 0.22, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
  }

  function drawUnit(ctx, u, t, V) {
    const s = getSpr(u.type, u.team); if (!s) return;
    const ud = G.tuning.units[u.type], isHero = ud.role === 'hero';
    const born = clamp((t - u.born) / 0.45, 0, 1);
    const pop = born < 1 ? ease.outBack(born) : 1;
    let bob = 0, sx = 1, sy = 1, rot = 0, lx = 0;
    const sp = Math.hypot(u.vx, u.vy);
    if (u.moving) {
      const ph = u.animT * (6 + sp * 0.03);
      bob = Math.abs(Math.sin(ph)) * 4;
      const sq = Math.cos(ph * 2) * 0.05;
      sx = 1 + sq; sy = 1 - sq;
      rot = clamp(u.vx / 900, -0.12, 0.12);
    } else {
      const br = Math.sin(u.animT * 2.2) * 0.022;
      sx = 1 - br * 0.5; sy = 1 + br;
    }
    if (u.working && t - u.working < 0.15) { rot += Math.sin(t * 13) * 0.11; sy *= 1 + Math.sin(t * 13) * 0.03; }
    const at = t - u.atkT;
    if (at < 0.28) { const k = at / 0.28; const l = Math.sin(k * Math.PI); lx = u.face * l * 9; sx *= 1 + l * 0.12; sy *= 1 - l * 0.08; }
    // 影子
    ctx.save();
    ctx.fillStyle = isMold(u.team) ? 'rgba(40,50,40,0.28)' : 'rgba(80,50,20,0.25)';
    ctx.beginPath(); ctx.ellipse(u.x + lx * 0.5 + 3, u.y + 1, u.r * 1.2 * (1 - bob * 0.03), u.r * 0.45, 0, 0, Math.PI * 2); ctx.fill();
    if (!isMold(u.team)) { ctx.strokeStyle = isHero ? 'rgba(255,214,90,0.95)' : teamColor(G, u.team); ctx.globalAlpha = isHero ? 1 : 0.8; ctx.lineWidth = isHero ? 2.2 : 1.6; ctx.stroke(); }
    ctx.restore();

    ctx.save();
    ctx.translate(u.x + lx, u.y - bob);
    ctx.rotate(rot);
    ctx.scale(u.face * sx * pop, sy * pop);
    const oy = s.oy || 0;
    ctx.drawImage(s.c, -s.w / 2, -s.h + oy, s.w, s.h);
    const hk = t - u.hitT;
    if (hk < 0.14) { ctx.globalAlpha = 0.75 * (1 - hk / 0.14); ctx.drawImage(s.white, -s.w / 2, -s.h + oy, s.w, s.h); }
    ctx.restore();
    // 背著的資源
    if (u.carry && u.carry.n > 0) {
      const ic = terrain.icons[u.carry.res];
      if (ic) ctx.drawImage(ic, u.x - u.face * 14 - 7, u.y - s.h * 0.55 - bob, 14, 14);
    }
    // 英雄頭上的小星（隊伍顏色描邊）
    if (isHero) {
      const y = u.y - s.h - 10 - bob + Math.sin(t * 3) * 1.5;
      star(ctx, u.x, y, 7, teamColor(G, u.team)); star(ctx, u.x, y, 5, '#ffd95a');
    }
    // 暈眩：頭上轉圈的小星星；加速：風線
    if (u.stunUntil > t) for (let i = 0; i < 3; i++) { const a = t * 6 + i * 2.1; star(ctx, u.x + Math.cos(a) * 10, u.y - (s.top || s.h) - 6 + Math.sin(a) * 3, 3.2, '#ffe27a'); }
    if (u.hasteUntil > t && u.moving) { ctx.save(); ctx.strokeStyle = 'rgba(140,190,255,0.8)'; ctx.lineWidth = 2; for (let i = 0; i < 3; i++) { const yy = u.y - 6 - i * 7; ctx.beginPath(); ctx.moveTo(u.x - u.face * (12 + i * 3), yy); ctx.lineTo(u.x - u.face * (24 + i * 5), yy); ctx.stroke(); } ctx.restore(); }
    void V;
  }

  function drawCorpse(ctx, c, t) {
    const s = getSpr(c.type, c.team); if (!s) return;
    const k = clamp((t - c.t0) / 0.6, 0, 1);
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.globalAlpha = 1 - k;
    ctx.scale(c.face * (1 + k * 0.4), 1 - ease.outCubic(k) * 0.85);
    ctx.drawImage(s.white, -s.w / 2, -s.h + (s.oy || 0), s.w, s.h);
    ctx.globalAlpha = (1 - k) * 0.6;
    ctx.drawImage(s.c, -s.w / 2, -s.h + (s.oy || 0), s.w, s.h);
    ctx.restore();
  }

  function drawBuilding(ctx, b, t) {
    const T = G.T, bk = bKey(b), s = sp.B[bk], S = sp.S;
    const bd = G.tuning.buildings[b.type];
    const w = s.c.width / S, h = s.c.height / S;
    const x = b.x - s.ax, y = (b.ty + b.h) * T - s.ay + (bd.farm ? 0 : 0);
    // 影子
    if (!bd.farm) {
      const by = (b.ty + b.h) * T;
      if (b.built >= 1) drawShadow(ctx, shadowOf(bk, s), b.x, by - b.h * T * 0.16);
      ctx.fillStyle = 'rgba(74,44,20,0.34)'; // 貼地的深影，建築才不會飄
      ctx.beginPath(); ctx.ellipse(b.x + 6, by - b.h * T * 0.17, b.w * T * 0.53, b.h * T * 0.25, 0, 0, Math.PI * 2); ctx.fill();
    }
    if (b.built < 1) {
      // 從底下長上來＋鷹架
      const p = b.built;
      const hh = h * (0.15 + 0.85 * p);
      ctx.save();
      ctx.globalAlpha = 0.55 + 0.45 * p;
      ctx.drawImage(s.c, 0, (h - hh) * S, s.c.width, hh * S, x, y + h - hh, w, hh);
      ctx.restore();
      scaffold(ctx, b, x, y, w, h, hh);
      return;
    }
    const dk = t - b.doneAt;
    let sx = 1, sy = 1;
    if (dk < 0.6) { const e = ease.outElastic(clamp(dk / 0.6, 0, 1)); sy = 0.85 + 0.15 * e; sx = 1.08 - 0.08 * e; }
    const hk = t - b.hitT;
    let shake = 0;
    if (hk < 0.18) shake = Math.sin(hk * 90) * 2 * (1 - hk / 0.18);
    ctx.save();
    ctx.translate(b.x + shake, y + h);
    ctx.scale(sx, sy);
    ctx.drawImage(s.c, -s.ax, -h, w, h);
    if (hk < 0.12) { ctx.globalAlpha = 0.45 * (1 - hk / 0.12); ctx.drawImage(bWhite[bk], -s.ax, -h, w, h); }
    ctx.restore();
    // 會動的部分
    if (bk === 'tower') drawHourglass(ctx, b.x + shake, y + s.top - 1, 1.25, t);
    if (bk === 'tower_wind') drawBlades(ctx, b.x + shake, y + s.hub[1], 1.05, t);
    if (bk === 'tower_forest' && R() < 0.12) fx.push({ k: 'puff', x: x + s.smoke[0] + (R() - 0.5) * 6, y: y + s.smoke[1], vx: 6 + R() * 6, vy: -28 - R() * 10, life: 2.2, t0: t, c: 'rgba(200,190,185,0.7)', s: 7 + R() * 5 });
    const wEnd = G.players[b.team] ? G.players[b.team].wonderEnd : -1;
    if (b.type === 'hourglass') {
      const lv = wEnd > 0 ? 1 - clamp((wEnd - t) / bd.wonder, 0, 1) : 0.02;
      drawHourglass(ctx, b.x, y + s.glassAt + 4, 2.6, t, lv);
      if (wEnd > 0) { ctx.save(); ctx.globalAlpha = 0.25 + 0.15 * Math.sin(t * 3); ctx.fillStyle = '#fff3b0'; ctx.beginPath(); ctx.ellipse(b.x, y + s.glassAt - 50, 40, 60, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
    }
    if (bd.farm) {
      const cs = sp.R.cactus[4];
      const cw = cs.c.width / S * 0.5, ch = cs.c.height / S * 0.5;
      for (let i = 0; i < 4; i++) {
        const px = b.tx * T + 22 + (i % 2) * 38, py = b.ty * T + 30 + Math.floor(i / 2) * 36;
        ctx.save(); ctx.translate(px, py); ctx.rotate(Math.sin(t * 1.3 + i) * 0.04);
        ctx.drawImage(cs.c, -cw / 2, -ch * 0.85, cw, ch); ctx.restore();
      }
    }
    // 隊伍小旗（霉霉幫不插旗）
    if (!isMold(b.team) && !bd.farm) drawBanner(ctx, b.x + b.w * T * 0.36, (b.ty + b.h) * T - b.h * T * 0.55 - (b.type === 'tower' ? 40 : 6), teamColor(G, b.team), t);
    if (b.team === G.me && b.queue.length) {
      // 生產中：頭上冒出小沙漏
      const q = b.queue[0];
      const yy = b.ty * T + 4 + Math.sin(t * 2.4) * 2;
      ctx.save(); ctx.globalAlpha = q.blocked ? 0.5 + 0.5 * Math.sin(t * 8) : 1;
      ring(ctx, b.x + b.w * T * 0.42, yy, 10, q.t / q.total, q.blocked ? '#ff8a6b' : '#7ff0d8');
      ctx.restore();
    }
  }

  function scaffold(ctx, b, x, y, w, h, hh) {
    const T = G.T;
    ctx.save();
    ctx.strokeStyle = '#8a6240'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    const top = y + h - hh - 6, bot = (b.ty + b.h) * T - 6;
    const xs = [b.tx * T + 8, b.x, (b.tx + b.w) * T - 8];
    for (const px of xs) { ctx.beginPath(); ctx.moveTo(px, bot); ctx.lineTo(px, top); ctx.stroke(); }
    ctx.lineWidth = 2.4;
    for (let yy = bot - 22; yy > top; yy -= 26) { ctx.beginPath(); ctx.moveTo(xs[0] - 4, yy); ctx.lineTo(xs[2] + 4, yy); ctx.stroke(); }
    ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.globalAlpha = 0.4;
    for (const px of xs) { ctx.beginPath(); ctx.moveTo(px + 1.5, bot); ctx.lineTo(px + 1.5, top); ctx.stroke(); }
    ctx.restore();
  }

  function drawRes(ctx, e, t) {
    const S = sp.S;
    let s;
    const k = e.amount / e.max;
    if (e.type === 'palm') s = sp.R.palm[Math.floor(e.v * 6) % 6];
    else if (e.type === 'cactus') s = sp.R.cactus[Math.ceil(k * 7)];
    else s = sp.R.dune[Math.ceil(k * 4)];
    const w = s.c.width / S, h = s.c.height / S;
    const hk = t - e.hitT;
    const wob = hk < 0.25 ? Math.sin(hk * 50) * 0.05 * (1 - hk / 0.25) : 0;
    const sway = e.type === 'palm' ? Math.sin(t * 0.9 + e.v * 9) * 0.018 : 0;
    const sc = e.type === 'palm' ? 0.82 + e.v * 0.22 : 1;
    ctx.save();
    if (e.type === 'palm') drawShadow(ctx, shadowOf('palm' + Math.floor(e.v * 6) % 6, s, { alpha: 0.34 }), e.x, e.y + 14, sc);
    else {
      if (e.type === 'cactus') drawShadow(ctx, shadowOf('cactus' + Math.ceil(k * 7), s, { alpha: 0.34 }), e.x, e.y + 12);
      ctx.fillStyle = 'rgba(90,55,20,0.2)'; ctx.beginPath(); ctx.ellipse(e.x + 7, e.y + 10, e.type === 'dune' ? 30 : 22, 8, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.translate(e.x + (e.type === 'palm' ? 0 : 0), e.y + (e.type === 'palm' ? 14 : 12));
    ctx.rotate(wob + sway);
    ctx.scale(sc, sc);
    ctx.drawImage(s.c, -s.ax, -s.ay, w, h);
    ctx.restore();
    if (e.type === 'dune' && Math.sin(t * 2 + e.v * 20) > 0.97) star(ctx, e.x + (e.v - 0.5) * 30, e.y - 8, 3, '#fff');
  }

  // 資源群名牌：一群樹、一叢果子、一堆金沙各一個小牌子，遠遠就看得懂
  const RES_INFO = { wood: ['木頭', '#4f8a45'], food: ['果子', '#d23c5a'], sand: ['金沙', '#d99a2b'] };
  function drawResLabels(ctx, V, t) {
    const sel = [...V.sel].map((id) => G.ents.get(id)).filter((e) => e && !e.dead);
    const workerSel = sel.some((e) => e.kind === 'unit' && e.team === G.me && G.tuning.units[e.type].role === 'worker');
    const z = V.zoom;
    for (const c of resClusters) {
      const live = c.ids.filter((id) => { const e = G.ents.get(id); return e && !e.dead; });
      if (!live.length) continue;
      const e0 = G.ents.get(live[0]);
      if (!exploredForPlayer(G, e0)) continue;
      let amt = 0; for (const id of live) amt += G.ents.get(id).amount;
      const hov = live.includes(V.hover);
      const a = workerSel || hov ? 1 : z < 0.8 ? 0.95 : 0.78;
      const [name, col] = RES_INFO[c.res];
      const txt = `${name} ${amt}`;
      ctx.save();
      ctx.globalAlpha = a;
      const sc = (V.ui || 1) / Math.max(0.75, z); // 大螢幕的名牌跟著介面放大
      ctx.translate(c.x, c.y + 26); ctx.scale(sc, sc);
      ctx.font = '700 13px "PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif';
      const tw = ctx.measureText(txt).width + 30;
      ctx.fillStyle = 'rgba(255,250,240,0.92)'; ctx.strokeStyle = col; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(-tw / 2, -11, tw, 22, 11); ctx.fill(); ctx.stroke();
      ctx.drawImage(terrain.icons[c.res], -tw / 2 + 4, -8, 16, 16);
      ctx.fillStyle = INK; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
      ctx.fillText(txt, -tw / 2 + 23, 1);
      if (workerSel && !hov) { ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 4); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.roundRect(-tw / 2 - 3, -14, tw + 6, 28, 14); ctx.stroke(); }
      ctx.restore();
    }
  }

  function drawProj(ctx, t) {
    for (const p of G.proj) {
      const total = Math.hypot(p.tx - p.sx, p.ty - p.sy) || 1;
      const done = clamp(1 - Math.hypot(p.tx - p.x, p.ty - p.y) / total, 0, 1);
      const arc = p.type === 'spore' ? 10 : 28;
      const y = p.y - Math.sin(done * Math.PI) * arc * Math.min(1, total / 200);
      ctx.save();
      if (p.type === 'bubble') {
        ctx.fillStyle = 'rgba(190,235,255,0.85)'; ctx.strokeStyle = '#4a8fb0'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(p.x, y, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(p.x - 1.6, y - 1.8, 1.6, 0, Math.PI * 2); ctx.fill();
      } else if (p.type === 'pinecone') {
        ctx.translate(p.x, y); ctx.rotate(t * 12);
        ctx.fillStyle = '#a0703f'; ctx.strokeStyle = INK; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.ellipse(0, 0, 4.5, 6, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = 'rgba(61,43,34,0.6)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-4, -1); ctx.lineTo(4, -1); ctx.moveTo(-3, 2.5); ctx.lineTo(3, 2.5); ctx.stroke();
      } else if (p.type === 'seed') {
        const a = Math.atan2(p.ty - p.y, p.tx - p.x);
        ctx.translate(p.x, y); ctx.rotate(a);
        ctx.fillStyle = '#8a6a3a'; ctx.strokeStyle = INK; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.ellipse(0, 0, 5, 2.2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1; for (const k of [-1, 0, 1]) { ctx.beginPath(); ctx.moveTo(-5, 0); ctx.lineTo(-10, k * 3); ctx.stroke(); }
      } else if (p.type === 'spore') {
        for (let i = 0; i < 3; i++) { ctx.globalAlpha = 0.35 - i * 0.1; ctx.fillStyle = '#c69be6'; ctx.beginPath(); ctx.arc(p.x - (p.tx - p.x) / total * i * 8, y - (p.ty - p.y) / total * i * 8, 5 - i, 0, Math.PI * 2); ctx.fill(); }
        ctx.globalAlpha = 1; ctx.fillStyle = '#b48ad6'; ctx.strokeStyle = INK; ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.arc(p.x, y, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else {
        ctx.fillStyle = '#f2c46a'; ctx.strokeStyle = INK; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(p.x, y, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.arc(p.x - 2, y - 2, 1.8, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawFx(ctx, t, uk = 1) {
    for (let i = fx.length - 1; i >= 0; i--) {
      const f = fx[i], age = t - f.t0, k = age / f.life;
      if (k >= 1 || age < 0) { fx.splice(i, 1); continue; }
      const x = f.x + (f.vx || 0) * age, y = f.y + (f.vy || 0) * age + 0.5 * (f.g || 0) * age * age;
      ctx.save();
      switch (f.k) {
        case 'puff': ctx.globalAlpha = (1 - k) * 0.75; ctx.fillStyle = f.c; ctx.beginPath(); ctx.arc(x, y, f.s * (0.6 + ease.outCubic(k) * 0.8), 0, Math.PI * 2); ctx.fill(); break;
        case 'dot': ctx.globalAlpha = 1 - k; ctx.fillStyle = f.c; ctx.beginPath(); ctx.arc(x, y, f.s * (1 - k * 0.5), 0, Math.PI * 2); ctx.fill(); break;
        case 'spark': ctx.globalAlpha = 1 - k; star(ctx, x, y, f.s * (1 - k * 0.6), f.c); break;
        case 'star': ctx.globalAlpha = 1 - k * k; star(ctx, x, y, f.s * (1 - k * 0.5), f.c); break;
        case 'chip': ctx.globalAlpha = 1 - k; ctx.translate(x, y); ctx.rotate(f.rot + age * 10); ctx.fillStyle = f.c; ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.fillRect(-f.s / 2, -f.s / 2, f.s, f.s * 0.7); ctx.strokeRect(-f.s / 2, -f.s / 2, f.s, f.s * 0.7); break;
        case 'pow': { const e = ease.outBack(clamp(k * 1.6, 0, 1)); ctx.globalAlpha = 1 - k; ctx.translate(x, y); ctx.scale(e, e); burst(ctx, f.s); break; }
        case 'feather': ctx.globalAlpha = 1 - k; ctx.translate(x, y); ctx.rotate(f.rot + age * 6); ctx.fillStyle = f.c; ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(0, 0, f.s * 1.6, f.s * 0.6, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); break;
        case 'ring': { const e = ease.outCubic(k); ctx.globalAlpha = 1 - k; ctx.strokeStyle = f.c || '#ffe9a0'; ctx.lineWidth = 6 * (1 - k) + 1; ctx.beginPath(); ctx.ellipse(x, y, f.r * e, f.r * e * 0.55, 0, 0, Math.PI * 2); ctx.stroke(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y, f.r * e * 0.8, f.r * e * 0.44, 0, 0, Math.PI * 2); ctx.stroke(); break; }
        case 'text': {
          const yy = f.y - ease.outCubic(Math.min(1, k * 1.5)) * 26;
          ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
          const ic = terrain.icons[f.res];
          ctx.font = `700 ${14 * uk}px "PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif`;
          ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
          ctx.lineWidth = 4; ctx.strokeStyle = '#fffaf0'; ctx.strokeText(f.txt, f.x + 2, yy);
          ctx.fillStyle = INK; ctx.fillText(f.txt, f.x + 2, yy);
          if (ic) ctx.drawImage(ic, f.x - 15 * uk, yy - 8 * uk, 16 * uk, 16 * uk);
          break;
        }
      }
      ctx.restore();
    }
  }

  function drawHp(ctx, e, t, V) {
    const show = V.sel.has(e.id) || V.hover === e.id || (e.hp < e.maxHp && t - e.hitT < 4) || (e.kind === 'building' && e.built < 1 && e.team === G.me);
    if (!show) return;
    if (e.kind === 'unit' && !visibleToPlayer(G, e)) return;
    const T = G.T;
    let w, x, y;
    if (e.kind === 'building') { w = Math.min(90, e.w * T * 0.6); x = e.x - w / 2; y = (e.ty + e.h) * T + 4; }
    else { const s = getSpr(e.type, e.team); w = Math.max(24, e.r * 2.4); x = e.x - w / 2; y = e.y - (s ? (s.top || s.h) : 30) - 9; }
    const k = clamp(e.hp / e.maxHp, 0, 1);
    ctx.save();
    ctx.fillStyle = 'rgba(43,34,40,0.85)'; ctx.beginPath(); ctx.roundRect(x - 1.5, y - 1.5, w + 3, 7, 3.5); ctx.fill();
    ctx.fillStyle = foe(G, G.me, e.team) ? (k > 0.5 ? '#ff8a6b' : '#ff5a4a') : (k > 0.5 ? '#7ee07a' : k > 0.25 ? '#ffd24a' : '#ff6b5b');
    if (k > 0) { ctx.beginPath(); ctx.roundRect(x, y, w * k, 4, 2); ctx.fill(); }
    if (e.kind === 'building' && e.built < 1) { ctx.fillStyle = '#7ff0d8'; ctx.beginPath(); ctx.roundRect(x, y + 6, w * e.built, 2.5, 1.2); ctx.fill(); }
    ctx.restore();
  }

  function drawGhost(ctx, gh, t) {
    const T = G.T, s = sp.B[gh.type], S = sp.S, d = G.tuning.buildings[gh.type];
    ctx.save();
    ctx.fillStyle = gh.ok ? 'rgba(127,240,216,0.25)' : 'rgba(255,107,91,0.3)';
    ctx.strokeStyle = gh.ok ? '#7ff0d8' : '#ff6b5b'; ctx.lineWidth = 2;
    for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) { ctx.beginPath(); ctx.roundRect((gh.tx + x) * T + 2, (gh.ty + y) * T + 2, T - 4, T - 4, 5); ctx.fill(); ctx.stroke(); }
    ctx.globalAlpha = 0.62 + 0.08 * Math.sin(t * 6);
    const w = s.c.width / S, h = s.c.height / S;
    ctx.drawImage(s.c, (gh.tx + d.w / 2) * T - s.ax, (gh.ty + d.h) * T - s.ay, w, h);
    ctx.restore();
  }

  // ---------- 小地圖 ----------
  function drawMinimap(mctx, size, V) {
    const N = G.N, T = G.T, k = size / (N * T);
    mctx.setTransform(1, 0, 0, 1, 0, 0);
    mctx.drawImage(terrain.mini, 0, 0, size, size);
    mctx.imageSmoothingEnabled = true;
    { const k2 = fogBig.width / fogN, o = MIST_PAD * k2; mctx.globalAlpha = 0.68; mctx.drawImage(fogBig, o, o, N * k2, N * k2, 0, 0, size, size); mctx.globalAlpha = 1; } // 霧淡一點，地形輪廓才看得清楚
    const ds = size / 220; // 點的大小跟著小地圖畫布走
    // 資源：看過的才標，深色底襯一圈
    for (const e of G.list) {
      if (e.kind !== 'res' || e.dead || !exploredForPlayer(G, e)) continue;
      mctx.fillStyle = '#3d2b22'; mctx.fillRect(e.x * k - 2.7 * ds, e.y * k - 2.7 * ds, 5.4 * ds, 5.4 * ds);
      mctx.fillStyle = e.type === 'palm' ? '#4fa84a' : e.type === 'cactus' ? '#e5405f' : '#ffc93d'; mctx.fillRect(e.x * k - 1.7 * ds, e.y * k - 1.7 * ds, 3.4 * ds, 3.4 * ds);
    }
    for (const e of G.list) {
      if (e.dead) continue;
      if (e.kind === 'res') continue;
      if (e.kind === 'unit' ? !visibleToPlayer(G, e) : !exploredForPlayer(G, e)) continue;
      const isH = G.tuning.units[e.type] && G.tuning.units[e.type].role === 'hero';
      const col = isH ? '#ffd95a' : teamColor(G, e.team);
      mctx.fillStyle = col;
      mctx.strokeStyle = 'rgba(43,34,40,0.9)'; mctx.lineWidth = ds;
      if (e.kind === 'building') { const w = Math.max(5 * ds, e.w * T * k), h = Math.max(5 * ds, e.h * T * k); mctx.fillRect(e.x * k - w / 2, (e.ty + e.h / 2) * T * k - h / 2, w, h); mctx.strokeRect(e.x * k - w / 2, (e.ty + e.h / 2) * T * k - h / 2, w, h); }
      else { mctx.beginPath(); mctx.arc(e.x * k, e.y * k, (isH ? 3.6 : 2.3) * ds, 0, Math.PI * 2); mctx.fill(); mctx.stroke(); }
    }
    // 自己的主堡套一圈亮環，一眼就知道家在哪
    for (const e of G.list) if (!e.dead && e.type === 'tower' && e.team === G.me) {
      mctx.beginPath(); mctx.arc(e.x * k, e.y * k, 10 * ds, 0, Math.PI * 2);
      mctx.strokeStyle = 'rgba(43,34,40,0.8)'; mctx.lineWidth = 4 * ds; mctx.stroke(); mctx.strokeStyle = '#7ff5e0'; mctx.lineWidth = 2 * ds; mctx.stroke();
    }
    mctx.strokeStyle = '#fffaf0'; mctx.lineWidth = 1.5 * ds;
    mctx.strokeRect(V.x * k, V.y * k, V.w / V.zoom * k, V.h / V.zoom * k);
    for (const p of V.pings) {
      const a = (G.t - p.t0) / 3; if (a > 1) continue;
      mctx.strokeStyle = `rgba(255,90,74,${1 - a})`; mctx.lineWidth = 2;
      mctx.beginPath(); mctx.arc(p.x * k, p.y * k, 4 + (a * 3 % 1) * 14, 0, Math.PI * 2); mctx.stroke();
    }
  }

  return { draw, onEvent, drawMinimap, unitSpr, getSpr, sp, bKey, hitBuilding, depthOf, terrain, icons: terrain.icons, teamColor: (t) => teamColor(G, t) };
}

// 把相鄰的同種資源分成一群（畫名牌用）
function clusterRes(G) {
  const res = G.list.filter((e) => e.kind === 'res');
  const seen = new Set(), out = [];
  for (const e of res) {
    if (seen.has(e.id)) continue;
    const grp = [e]; seen.add(e.id);
    for (let i = 0; i < grp.length; i++) {
      const a = grp[i];
      for (const b of res) if (!seen.has(b.id) && b.res === a.res && Math.abs(b.tx - a.tx) <= 2 && Math.abs(b.ty - a.ty) <= 2) { seen.add(b.id); grp.push(b); }
    }
    let x = 0, y = 0, my = -1e9;
    for (const g of grp) { x += g.x; y += g.y; my = Math.max(my, g.y); }
    out.push({ res: e.res, ids: grp.map((g) => g.id), x: x / grp.length, y: my });
  }
  return out;
}

function star(ctx, x, y, r, c) {
  ctx.fillStyle = c;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 - Math.PI / 2, rr = i % 2 ? r * 0.38 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  ctx.closePath(); ctx.fill();
}
function burst(ctx, r) {
  ctx.fillStyle = '#fff6d0'; ctx.strokeStyle = INK; ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr * 0.8); }
  ctx.closePath(); ctx.fill(); ctx.stroke();
}
function ring(ctx, x, y, r, k, col) {
  ctx.fillStyle = 'rgba(43,34,40,0.8)'; ctx.beginPath(); ctx.arc(x, y, r + 2.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = col; ctx.lineWidth = 3.2; ctx.beginPath(); ctx.arc(x, y, r - 0.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(k, 0, 1)); ctx.stroke();
}

// ---------- 地形：先畫好一大張 ----------
function paintTerrain(G, s) {
  const N = G.N, T = G.T, W = N * T;
  // 底圖（沙色、沙丘明暗、水）先用 1 倍畫，細節再畫在 s 倍的圖上。
  // s 等於平常鏡頭的比例：遊戲中就是一點對一點貼上去，不用每格縮放，又快又清楚。手機維持 1 倍省記憶體
  let c = document.createElement('canvas'); c.width = W; c.height = W;
  let g = c.getContext('2d');
  const noise = G.map.noise;
  const R = rng(77);
  // 1. 底色（四分之一解析度算雜訊，再放大）
  const q = 4, qw = Math.ceil(W / q);
  const small = document.createElement('canvas'); small.width = qw; small.height = qw;
  const sg = small.getContext('2d');
  const img = sg.createImageData(qw, qw);
  const wetAt = (x, y) => {
    const fx = x / T - 0.5, fy = y / T - 0.5;
    const x0 = clamp(Math.floor(fx), 0, N - 1), y0 = clamp(Math.floor(fy), 0, N - 1);
    const x1 = Math.min(N - 1, x0 + 1), y1 = Math.min(N - 1, y0 + 1);
    const tx = clamp(fx - x0, 0, 1), ty = clamp(fy - y0, 0, 1);
    const w = G.map.wet;
    return (w[y0 * N + x0] * (1 - tx) + w[y0 * N + x1] * tx) * (1 - ty) + (w[y1 * N + x0] * (1 - tx) + w[y1 * N + x1] * tx) * ty;
  };
  const sandA = [242, 219, 166], sandB = [229, 196, 136], sandC = [248, 232, 192];
  const swA = [168, 176, 134], swB = [136, 150, 112];
  for (let y = 0; y < qw; y++) for (let x = 0; x < qw; x++) {
    const wx = x * q, wy = y * q;
    const n1 = noise(wx * 0.006, wy * 0.006, 4), n2 = noise(wx * 0.03 + 50, wy * 0.03, 2);
    const wv = wetAt(wx, wy);
    let col = mix(sandB, sandA, clamp((n1 - 0.35) * 2.2, 0, 1));
    col = mix(col, sandC, clamp((n2 - 0.62) * 3, 0, 0.6));
    const sw = mix(swB, swA, clamp((n1 - 0.3) * 2, 0, 1));
    col = mix(col, sw, ease.inOutSine(clamp((wv - 0.25) * 1.8, 0, 1)));
    // 沙丘的明暗：太陽在左上，坡面迎光的一邊亮，越過稜線忽然暗下去再慢慢淡掉
    if (wv < 0.5) {
      const warp = noise(wx * 0.0032 + 9, wy * 0.0032, 2), p = (wx * 0.42 + wy * 0.9) / 330 + warp * 3.1, f = p - Math.floor(p);
      const amp = clamp((noise(wx * 0.0021, wy * 0.0021 + 40, 2) - 0.34) * 3.2, 0, 1) * (1 - wv * 2);
      const ridge = ease.inOutSine(clamp((f - 0.86) / 0.14, 0, 1)); // 稜線留一小段過渡，才不會像剪紙
      const lee = f > 0.86 ? ridge : Math.max(0, 1 - f / 0.45) ** 1.5, sun = f > 0.5 ? ((f - 0.5) / 0.4) ** 1.4 * (1 - ridge) : 0;
      col = mix(col, [204, 156, 100], amp * 0.46 * lee);
      col = mix(col, [255, 243, 208], amp * 0.6 * Math.min(1, sun));
    }
    const i = (y * qw + x) * 4;
    img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2]; img.data[i + 3] = 255;
  }
  sg.putImageData(img, 0, 0);
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(small, 0, 0, W, W);
  g.lineCap = 'round'; g.lineJoin = 'round';

  // 水面：把水格先模糊一次，再逐點算等高線 → 圓滑的岸線
  const sm = new Float32Array(N * N);
  const isW = (x, y) => (x >= 0 && y >= 0 && x < N && y < N && G.map.terrain[y * N + x] === T_WATER ? 1 : 0);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let v = 0, wsum = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const w = (dx ? 1 : 2) * (dy ? 1 : 2); v += isW(x + dx, y + dy) * w; wsum += w; }
    sm[y * N + x] = v / wsum;
  }
  { // 再模糊一次，岸線更圓
    const s2 = new Float32Array(N * N);
    const at = (x, y) => sm[clamp(y, 0, N - 1) * N + clamp(x, 0, N - 1)];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let v = 0, wsum = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const w = (dx ? 1 : 2) * (dy ? 1 : 2); v += at(x + dx, y + dy) * w; wsum += w; }
      s2[y * N + x] = v / wsum;
    }
    sm.set(s2);
  }
  const LV = 0.42;
  const ss = (t) => t * t * (3 - 2 * t);
  const field = (px, py) => {
    const fx = px / T - 0.5, fy = py / T - 0.5;
    const x0 = Math.floor(fx), y0 = Math.floor(fy);
    const tx = ss(fx - x0), ty = ss(fy - y0);
    const at = (x, y) => (x >= 0 && y >= 0 && x < N && y < N ? sm[y * N + x] : 0);
    return (at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx) * (1 - ty) + (at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx) * ty;
  };
  // 找出每個池塘的範圍，逐塊處理
  const seen = new Uint8Array(N * N);
  for (let i = 0; i < N * N; i++) {
    if (seen[i] || G.map.terrain[i] !== T_WATER) continue;
    let minx = N, miny = N, maxx = 0, maxy = 0; const st = [i]; seen[i] = 1;
    while (st.length) {
      const c = st.pop(), cx = c % N, cy = (c / N) | 0;
      minx = Math.min(minx, cx); maxx = Math.max(maxx, cx); miny = Math.min(miny, cy); maxy = Math.max(maxy, cy);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = cx + dx, ny = cy + dy; if (isW(nx, ny) && !seen[ny * N + nx]) { seen[ny * N + nx] = 1; st.push(ny * N + nx); } }
    }
    const X0 = Math.max(0, (minx - 2) * T), Y0 = Math.max(0, (miny - 2) * T), X1 = Math.min(W, (maxx + 3) * T), Y1 = Math.min(W, (maxy + 3) * T);
    const im = g.getImageData(X0, Y0, X1 - X0, Y1 - Y0), d = im.data;
    for (let y = Y0; y < Y1; y++) for (let x = X0; x < X1; x++) {
      const f = field(x + 0.5, y + 0.5);
      if (f < LV - 0.2) continue;
      const gx = field(x + 1.5, y + 0.5) - field(x - 0.5, y + 0.5), gy = field(x + 0.5, y + 1.5) - field(x + 0.5, y - 0.5);
      const gm = Math.hypot(gx, gy) / 2 || 1e-4;
      const sd = (f - LV) / gm;               // 離岸線幾個像素（正＝水裡）
      const k = ((y - Y0) * (X1 - X0) + (x - X0)) * 4;
      let r = d[k], gg = d[k + 1], bb = d[k + 2];
      const wv = clamp((wetAt(x, y) - 0.35) * 2.5, 0, 1);
      if (sd < -1.2) { const a = clamp(1 + sd / 26, 0, 1) * 0.45; r += (196 - r) * a; gg += (164 - gg) * a; bb += (110 - bb) * a; }
      else {
        const q = clamp((f - LV) / 0.45, 0, 1);
        let wr = 140 + (64 - 140) * q - wv * 22, wg = 215 + (148 - 215) * q - wv * 6, wb = 214 + (168 - 214) * q - wv * 40;
        if (sd < 7) { const h = 1 - clamp(sd / 7, 0, 1); wr += (205 - wr) * h * 0.55; wg += (242 - wg) * h * 0.55; wb += (236 - wb) * h * 0.55; }
        const ink = clamp(1 - Math.abs(sd - 0.6) / 1.8, 0, 1);
        const inside = clamp((sd + 1.2) / 1.2, 0, 1);
        r += (wr - r) * inside; gg += (wg - gg) * inside; bb += (wb - bb) * inside;
        r += (61 - r) * ink; gg += (43 - gg) * ink; bb += (34 - bb) * ink;
      }
      d[k] = r; d[k + 1] = gg; d[k + 2] = bb;
    }
    g.putImageData(im, X0, Y0);
  }
  // 底圖定稿，換到高解析的畫布畫細節
  if (s !== 1) {
    const big = document.createElement('canvas'); big.width = big.height = Math.round(W * s);
    const bg = big.getContext('2d'); bg.imageSmoothingEnabled = true; bg.imageSmoothingQuality = 'high'; bg.drawImage(c, 0, 0, big.width, big.height);
    bg.scale(s, s); bg.lineCap = 'round'; bg.lineJoin = 'round';
    c = big; g = bg;
  }
  // 2. 沙紋
  for (let i = 0; i < 2600; i++) {
    const x = R() * W, y = R() * W;
    if (wetAt(x, y) > 0.45 || field(x, y) > 0.16) continue;
    const L = 14 + R() * 26;
    const a = -0.35 + (noise(x * 0.004, y * 0.004, 2) - 0.5) * 0.9;
    const dx = Math.cos(a) * L, dy = Math.sin(a) * L;
    g.strokeStyle = 'rgba(190,140,75,0.16)'; g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(x - dx / 2, y - dy / 2 + 1.5); g.quadraticCurveTo(x, y - 3 + 1.5, x + dx / 2, y + dy / 2 + 1.5); g.stroke();
    g.strokeStyle = 'rgba(255,248,226,0.35)'; g.lineWidth = 1.3;
    g.beginPath(); g.moveTo(x - dx / 2, y - dy / 2); g.quadraticCurveTo(x, y - 3, x + dx / 2, y + dy / 2); g.stroke();
  }
  // 3. 小石子、草叢、泥坑
  for (let i = 0; i < 1400; i++) {
    const x = R() * W, y = R() * W, wv = wetAt(x, y);
    const tx = Math.floor(x / T), ty = Math.floor(y / T);
    if (G.map.terrain[ty * N + tx]) continue;
    if (R() < 0.55) {
      g.fillStyle = wv > 0.5 ? 'rgba(90,100,80,0.45)' : 'rgba(170,130,90,0.45)';
      g.beginPath(); g.ellipse(x, y, 1.6 + R() * 2.2, 1.2 + R() * 1.4, 0, 0, Math.PI * 2); g.fill();
    } else {
      const col = wv > 0.5 ? `rgba(${70 + R() * 20},${110 + R() * 20},70,0.75)` : `rgba(${120 + R() * 30},${150 + R() * 20},80,0.7)`;
      g.strokeStyle = col; g.lineWidth = 1.5;
      for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(x + k * 1.6, y); g.quadraticCurveTo(x + k * 2.6, y - 5, x + k * 3.6, y - 7 - R() * 3); g.stroke(); }
    }
  }
  for (let i = 0; i < 160; i++) {
    const x = R() * W, y = R() * W;
    if (wetAt(x, y) < 0.6) continue;
    const tx = Math.floor(x / T), ty = Math.floor(y / T);
    if (G.map.terrain[ty * N + tx]) continue;
    const rx = 10 + R() * 18, ry = rx * 0.45;
    g.fillStyle = 'rgba(96,120,110,0.55)'; g.beginPath(); g.ellipse(x, y, rx + 3, ry + 2, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(150,190,185,0.65)'; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x - rx * 0.4, y - ry * 0.2); g.lineTo(x, y - ry * 0.35); g.stroke();
  }
  const water = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (G.map.terrain[y * N + x] === T_WATER && sm[y * N + x] > 0.62) water.push([(x + 0.5) * T, (y + 0.5) * T, wetAt((x + 0.5) * T, (y + 0.5) * T)]);
  const glints = [];
  for (const [x, y] of water) {
    if (R() < 0.55) glints.push({ x: x + (R() - 0.5) * 20, y: y + (R() - 0.5) * 20, p: R() * 6 });
  }
  // 荷葉、蘆葦
  for (const [x, y, wv] of water) {
    if (R() < 0.12) {
      g.fillStyle = wv > 0.5 ? '#7aa36a' : '#8fc27a'; g.strokeStyle = '#3d2b22'; g.lineWidth = 1.4;
      g.beginPath(); g.ellipse(x + (R() - 0.5) * 14, y + (R() - 0.5) * 14, 8, 5, 0, 0.3, Math.PI * 2); g.lineTo(x, y); g.closePath(); g.fill(); g.stroke();
    }
  }
  // 5. 岩石
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (G.map.terrain[y * N + x] !== T_ROCK) continue;
    const cx = (x + 0.5) * T, cy = (y + 0.5) * T;
    g.fillStyle = 'rgba(80,50,20,0.2)'; g.beginPath(); g.ellipse(cx + 4, cy + 12, 22, 8, 0, 0, Math.PI * 2); g.fill();
    for (const [ox, oy, r] of [[-6, 2, 15], [8, 4, 11], [0, -6, 12]]) {
      g.beginPath(); g.ellipse(cx + ox, cy + oy, r, r * 0.82, 0, 0, Math.PI * 2);
      g.strokeStyle = '#fffaf0'; g.lineWidth = 5; g.stroke();
    }
    for (const [ox, oy, r] of [[-6, 2, 15], [8, 4, 11], [0, -6, 12]]) {
      const gr = g.createLinearGradient(0, cy + oy - r, 0, cy + oy + r); gr.addColorStop(0, '#d6cbb8'); gr.addColorStop(1, '#a3937c');
      g.fillStyle = gr; g.beginPath(); g.ellipse(cx + ox, cy + oy, r, r * 0.82, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#3d2b22'; g.lineWidth = 2; g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.4)'; g.beginPath(); g.ellipse(cx + ox - r * 0.3, cy + oy - r * 0.35, r * 0.35, r * 0.18, -0.3, 0, Math.PI * 2); g.fill();
    }
  }
  // 霧裡看到的樣子要在這裡存：主堡的石板路、資源旁的擺設都還沒畫，才不會洩漏對手的位置
  const mist = paintMist(c, N, noise), mistEdge = mistRim(mist, N);
  // 資源旁邊的小擺設：樹下有落葉和草，果叢旁有碎石小花，金沙旁有散落的沙粒
  for (const e of G.list) if (e.kind === 'res') resDeco(g, e, R);
  // 主堡腳下踩實的沙地
  for (const pt of G.list.filter((e) => e.type === 'tower')) {
    const gr = g.createRadialGradient(pt.x, pt.y + 24, 50, pt.x, pt.y + 24, 190);
    gr.addColorStop(0, 'rgba(176,122,68,0.34)'); gr.addColorStop(0.6, 'rgba(186,134,78,0.18)'); gr.addColorStop(1, 'rgba(186,134,78,0)');
    g.save(); g.translate(0, (pt.y + 24) * 0.28); g.scale(1, 0.72); g.fillStyle = gr; g.fillRect(pt.x - 200, pt.y - 200, 400, 440); g.restore();
  }
  // 主堡前的向陽面：左上照過來的一片暖光，右下收一點暗，視線自然落在家門口
  for (const pt of G.list.filter((e) => e.type === 'tower')) {
    for (const [dx, dy, q, col, a] of [[-90, -40, 300, '255,246,206', 0.42], [190, 190, 260, '150,92,58', 0.16]]) {
      const gr = g.createRadialGradient(pt.x + dx, pt.y + dy, 20, pt.x + dx, pt.y + dy, q);
      gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(1, `rgba(${col},0)`); g.fillStyle = gr; g.fillRect(pt.x + dx - q, pt.y + dy - q, q * 2, q * 2);
    }
  }
  // 6. 主堡外圍一圈石板、門口一條小路：順著圈排好，偶爾缺一塊
  const slab = (x, y, rot) => {
    const rx = 7 + R() * 2.5, ry = 4.4 + R() * 1.2;
    g.fillStyle = 'rgba(96,60,30,0.22)'; g.beginPath(); g.ellipse(x + 1.5, y + 2, rx, ry, rot, 0, Math.PI * 2); g.fill();
    g.fillStyle = R() < 0.5 ? '#ecdcb9' : '#e2cda3'; g.strokeStyle = 'rgba(120,84,50,0.7)'; g.lineWidth = 1.3;
    g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); g.fill(); g.stroke();
  };
  for (const pt of G.list.filter((e) => e.type === 'tower')) {
    const cy = pt.y + 56;
    for (const [rx, ry, n] of [[104, 52, 30], [123, 63, 36]]) for (let i = 0; i < n; i++) {
      if (R() < 0.16) continue;
      const a = (i + (rx > 110 ? 0.5 : 0)) / n * Math.PI * 2, x = pt.x + Math.cos(a) * (rx + R() * 4), y = cy + Math.sin(a) * (ry + R() * 3);
      slab(x, y, Math.sin(a * 2) * -0.45);
    }
    for (let j = 0; j < 7; j++) for (let k = -1; k <= 1; k++) if (R() > j * 0.09) slab(pt.x + k * 18 + (j % 2 ? 7 : 0) + Math.sin(j * 0.6) * 10, cy + 74 + j * 11, R() * 0.3 - 0.15);
  }
  // 小地圖底圖
  const mini = document.createElement('canvas'); mini.width = mini.height = 440;
  const mg = mini.getContext('2d'); mg.imageSmoothingQuality = 'high'; mg.drawImage(c, 0, 0, 440, 440);
  const icons = {};
  // 這裡是不是乾的沙地（風吹沙紋只在沙地上出現）
  const dry = (x, y) => wetAt(x, y) < 0.4 && field(x, y) < 0.1;
  return { c, s, mini, glints, icons, mist, mistEdge, dry };
}
function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }

// 霧的底色（地圖外面也用這個顏色，才接得起來）
const MIST = '136,124,154', MIST_RGB = [136, 124, 154], MIST_PAD = 8;
// 還沒探索的地方：地形去掉顏色、壓暗，再蓋一層雲紋；地圖外面只有雲。整張圖先做好，遊戲中只用遮罩切出來貼
function paintMist(terrain, N, noise) {
  const P = 8, Q = (N + MIST_PAD * 2) * P, o = MIST_PAD * P, c = document.createElement('canvas'); c.width = c.height = Q;
  const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high';
  if ('filter' in g) g.filter = 'blur(1.1px)'; // 隔著霧看，輪廓本來就是軟的
  g.drawImage(terrain, o, o, N * P, N * P);
  if ('filter' in g) g.filter = 'none';
  const im = g.getImageData(0, 0, Q, Q), d = im.data, k = 40 / P;
  // 雲紋用四分之一解析度算，再內插，省開場時間
  const q = 4, n = Math.ceil(Q / q) + 2, cl = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const wx = x * q * k + 500, wy = y * q * k + 500, w = noise(wx * 0.0011, wy * 0.0016, 2);
    cl[y * n + x] = ease.inOutSine(clamp((noise(wx * 0.0013 + w * 1.9, wy * 0.0026 + w * 1.2 + 30, 4) - 0.4) * 3, 0, 1));
  }
  const edge = 5 * P;
  for (let y = 0; y < Q; y++) {
    const gy = y / q, y0 = gy | 0, fy = gy - y0;
    for (let x = 0; x < Q; x++) {
      const gx = x / q, x0 = gx | 0, fx = gx - x0, j = y0 * n + x0, i = (y * Q + x) * 4;
      const cloud = (cl[j] * (1 - fx) + cl[j + 1] * fx) * (1 - fy) + (cl[j + n] * (1 - fx) + cl[j + n + 1] * fx) * fy;
      // 越靠近地圖邊，地形越淡，接到外面純粹的雲
      const e = Math.min(x - o, y - o, Q - o - x, Q - o - y), show = ease.inOutSine(clamp(e / edge, 0, 1));
      const l = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11, a = 0.06 + cloud * 0.5;
      for (let m = 0; m < 3; m++) {
        const base = MIST_RGB[m] + show * Math.max(-46, (l * 0.8 + d[i + m] * 0.2 - 205) * 0.72);
        d[i + m] = base + ([190, 180, 205][m] - base) * a;
      }
      d[i + 3] = 255;
    }
  }
  g.putImageData(im, 0, 0);
  return c;
}

// 只留地圖邊緣那一圈的霧：外面全滿，往裡面一格半淡到沒有
function mistRim(mist, N) {
  const Q = mist.width, P = 8, o = MIST_PAD * P, c = document.createElement('canvas'); c.width = c.height = Q;
  const g = c.getContext('2d'); g.drawImage(mist, 0, 0);
  const im = g.getImageData(0, 0, Q, Q), d = im.data, w = 1.6 * P;
  for (let y = 0; y < Q; y++) for (let x = 0; x < Q; x++) {
    const e = Math.min(x - o, y - o, Q - 1 - o - x, Q - 1 - o - y);
    if (e > 0) d[(y * Q + x) * 4 + 3] = 255 * (1 - ease.inOutSine(Math.min(1, e / w)));
  }
  g.putImageData(im, 0, 0);
  return c;
}

function resDeco(g, e, R) {
  const near = (rx, ry) => { const a = R() * Math.PI * 2, r = 0.55 + R() * 0.75; return [e.x + Math.cos(a) * rx * r, e.y + 10 + Math.sin(a) * ry * r]; };
  const tuft = (x, y, h, c1, c2) => {
    g.fillStyle = 'rgba(80,60,20,0.18)'; g.beginPath(); g.ellipse(x + 3, y + 1, h * 0.9, h * 0.28, 0, 0, Math.PI * 2); g.fill();
    for (let k = -3; k <= 3; k++) { g.strokeStyle = k % 2 ? c1 : c2; g.lineWidth = 2; g.beginPath(); g.moveTo(x + k * 1.5, y); g.quadraticCurveTo(x + k * 2.2, y - h * 0.6, x + k * 3.4, y - h * (1 - Math.abs(k) * 0.13)); g.stroke(); }
  };
  const stone = (x, y, r) => {
    g.fillStyle = 'rgba(80,50,20,0.22)'; g.beginPath(); g.ellipse(x + r * 0.5, y + r * 0.35, r * 1.15, r * 0.6, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#c3ad8b'; g.strokeStyle = INK; g.lineWidth = 1.4; g.beginPath(); g.ellipse(x, y, r, r * 0.72, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = 'rgba(255,250,232,0.6)'; g.beginPath(); g.ellipse(x - r * 0.3, y - r * 0.25, r * 0.4, r * 0.2, -0.3, 0, Math.PI * 2); g.fill();
  };
  if (e.type === 'palm') {
    const gr = g.createRadialGradient(e.x, e.y + 10, 4, e.x, e.y + 10, 46); gr.addColorStop(0, 'rgba(120,128,62,0.3)'); gr.addColorStop(1, 'rgba(120,128,62,0)');
    g.fillStyle = gr; g.fillRect(e.x - 46, e.y - 36, 92, 92);
    if (R() < 0.75) { const [x, y] = near(30, 18); tuft(x, y, 10 + R() * 5, '#6f9a4c', '#94b95f'); }
    for (let i = 0; i < 3; i++) { const [x, y] = near(38, 22); g.fillStyle = R() < 0.5 ? 'rgba(150,158,72,0.8)' : 'rgba(186,142,70,0.8)'; g.beginPath(); g.ellipse(x, y, 5, 1.9, R() * 3, 0, Math.PI * 2); g.fill(); }
    if (R() < 0.25) { const [x, y] = near(34, 20); stone(x, y, 4 + R() * 4); }
  } else if (e.type === 'cactus') {
    if (R() < 0.7) { const [x, y] = near(32, 16); stone(x, y, 3.5 + R() * 4); }
    if (R() < 0.5) { const [x, y] = near(30, 18); tuft(x, y, 8 + R() * 3, '#8aa552', '#b0bd6c'); }
    if (R() < 0.45) { const [x, y] = near(34, 18); for (let i = 0; i < 5; i++) { g.fillStyle = '#ff9fb0'; g.beginPath(); g.arc(x + Math.cos(i * 1.257) * 2.6, y + Math.sin(i * 1.257) * 2.2, 1.9, 0, Math.PI * 2); g.fill(); } g.fillStyle = '#ffe27a'; g.beginPath(); g.arc(x, y, 1.6, 0, Math.PI * 2); g.fill(); }
  } else {
    for (let i = 0; i < 12; i++) { const [x, y] = near(40, 20); g.fillStyle = i % 3 ? 'rgba(232,170,52,0.75)' : 'rgba(255,247,205,0.95)'; g.beginPath(); g.ellipse(x, y, 1.4 + R() * 2, 1 + R(), 0, 0, Math.PI * 2); g.fill(); }
    if (R() < 0.5) { const [x, y] = near(40, 20); stone(x, y, 3 + R() * 3); }
  }
}

function windSprite() {
  const c = document.createElement('canvas'); c.width = 264; c.height = 80;
  const g = c.getContext('2d'); g.scale(2, 2); g.lineCap = 'round';
  for (const [x, y, L] of [[6, 10, 84], [34, 20, 92], [14, 31, 62]]) {
    const gr = g.createLinearGradient(x, 0, x + L, 0); gr.addColorStop(0, 'rgba(255,250,228,0)'); gr.addColorStop(0.55, 'rgba(255,250,228,0.85)'); gr.addColorStop(1, 'rgba(255,250,228,0)');
    g.strokeStyle = gr; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + L * 0.3, y - 6, x + L * 0.55, y + 5, x + L, y - 2); g.stroke();
  }
  return c;
}
