// 沙沙拔拔樂：網頁試玩原型（第一章 米米 1-1～1-7、嘎嘎 1-8～1-10）
// 規則全部在 sim.js（與 Python 參考實作逐格一致）；這支只負責畫面、手感、音效與流程。
import { Level, key, unkey } from './sim.js';
import { LEVELS } from './levels.js';
import { Ease, Spring, pressBounce, tween, wait } from './feel.js';
import { HeadTransition } from './transition.js';
import { Sfx } from './audio.js';

// 直的螢幕：舞台寬固定 720，高度跟著螢幕比例在 1280～1600 之間伸縮，長手機不再上下留黑邊。
// 寬的螢幕（電腦、平板橫放）：高度固定 1280，寬度跟著螢幕伸縮，盤面放中間變大，朋友站左邊、步數與目標放右邊。
const W_TALL = 720, H_BASE = 1280, H_MAX = 1600;
const W_WIDE = [1600, 3100];             // 寬版舞台的最窄與最寬
const CELL = { tall: 78, wide: 112, phone: 128 };    // 一格最大多少
let W = W_TALL, H = H_BASE, WIDE = false, PHONE = false;   // PHONE＝手機橫拿：一樣是寬版，但字和按鈕放大到手指按得到
const TICK = 0.05;                       // 20 tick/秒（關卡規格）
const FAST = 2.5;                        // 按住空白處快轉的倍率
const HITSTOP = 0.05;                    // 拔栓頓幀（秒）：約 3 幀
const BOARD = { x: 28, y: 196, w: 664, h: 818 };   // H=1280 時的盤面區；變高時 h 跟著加
const COL = {
  line: '#3a2a1e', paper: '#fffaf0', inside: '#fbf0dc', wood: '#c58a50', woodLight: '#e2ad72', woodDark: '#95602c',
  goal: '#ffe9b8', goalLine: '#e3b866', void: '#3d3149', voidIn: '#5b4a6b',
  seed: '#4b4b55', seedStripe: '#f4f1ea',
  // 呼嚕的蜂蜜：琥珀色一滴，左上高光
  honey: '#f5a623', honeyDeep: '#d9822b', honeyHi: '#ffe39a',
  sand: '#e6cda4', sandDot: '#c9a978',
  gate: '#ffd66b', gateStripe: '#e9b949',
  // 嘎嘎的墨沙與墨槽（紅＝嘎嘎的嘴、藍＝嘎嘎的羽毛）
  ink: { r: '#e8604c', u: '#3f74d6' }, inkDot: { r: '#b8402f', u: '#2a55a8' }, inkHi: { r: '#ffb3a6', u: '#a9c6ff' },
  tray: { r: '#ffe1da', u: '#dde8ff' }, trayLine: { r: '#f0a091', u: '#93b2ea' },
  pins: { 1: '#f7a8b8', 2: '#8ec5e8', 3: '#9ad8b4', 4: '#ffd66b', 5: '#c8b3f0' },
};
const SAVE_KEY = 'sasa-proto-stars-v1';

const $ = (id) => document.getElementById(id);
const stage = $('stage'), board = $('board'), ctx = board.getContext('2d');
const boardCtx = ctx;   // drawParticles 內會以區域 ctx 遮蔽，先留別名
// 彩帶另畫在結算卡上方的特效層（不擋點擊）
const fx = $('fx'), fxCtx = fx.getContext('2d');
const sfx = new Sfx();
const wipe = new HeadTransition($('wipe'));
const params = new URLSearchParams(location.search);

let scale = 1, dpr = 1, cellMax = CELL.tall;
// 存檔：瀏覽器不給存也要能玩（嵌入框可能擋 localStorage）
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* 不能存就算了 */ } },
};
let save = {};
try { save = JSON.parse(store.get(SAVE_KEY) || '{}') || {}; } catch { save = {}; }
let G = null;            // 目前關卡狀態
let timeScale = 1;       // 測試用加速

// ---------------------------------------------------------------- 版面
function fit() {
  const iw = Math.max(1, innerWidth), ih = Math.max(1, innerHeight);
  // 矮的螢幕（手機橫拿按了「橫的也要玩」）：用寬版，按鈕移到盤面兩側的空地並放大（原本塞在直的舞台裡只有 26px）
  const wide = iw / ih >= 1.25, phone = wide && ih <= 500;
  const w = wide ? Math.round(Math.min(W_WIDE[1], Math.max(W_WIDE[0], H_BASE * iw / ih))) : W_TALL;
  const h = wide ? H_BASE : Math.round(Math.min(H_MAX, Math.max(H_BASE, W_TALL * ih / iw)));
  if (h !== H || w !== W || wide !== WIDE || phone !== PHONE) {
    const flip = wide !== WIDE;
    H = h; W = w; WIDE = wide; PHONE = phone;
    if (phone) { BOARD.w = Math.min(1040, W - 2 * 560); BOARD.x = (W - BOARD.w) / 2; BOARD.y = 24; BOARD.h = 1232; }
    else if (wide) { BOARD.w = Math.min(1040, W - 2 * 500); BOARD.x = (W - BOARD.w) / 2; BOARD.y = 52; BOARD.h = 1166; }
    else { BOARD.x = 28; BOARD.y = 196; BOARD.w = 664; BOARD.h = 818 + (H - H_BASE); }
    cellMax = phone ? CELL.phone : wide ? CELL.wide : CELL.tall;
    stage.style.width = W + 'px'; stage.style.height = H + 'px';
    stage.style.setProperty('--extra', (H - H_BASE) + 'px');
    stage.style.setProperty('--side', Math.round(Math.min(560, BOARD.x - 84)) + 'px');
    stage.style.setProperty('--k', phone ? Math.min(1, (W - 1270) / 1500).toFixed(3) : wide ? Math.min(1, (W - 1050) / 1230).toFixed(3) : 1);   // 標題大合照跟著寬度縮
    stage.classList.toggle('wide', wide);
    stage.classList.toggle('phone', phone);
    stage.classList.toggle('snug', wide && !phone && BOARD.x - 84 < 520);                              // 兩側比較窄（4:3、16:10）
    if (G) layout(G);
    if (flip && sceneNow) setScene(sceneNow);
  }
  scale = Math.min(iw / W, ih / H);
  stage.style.transform = `scale(${scale}) translate(-50%, -50%)`;
  dpr = Math.min(2.5, (window.devicePixelRatio || 1) * scale);
  board.width = Math.round(W * dpr); board.height = Math.round(H * dpr);
  fx.width = board.width; fx.height = board.height;
}
let sceneNow = null;     // 現在是哪位朋友的房間（換直橫版時要換背景圖）
addEventListener('resize', fit);
fit();

// 手機橫拿時請玩家轉直：直的畫面盤面比較大。按「橫的也要玩」就用上面的手機橫版。
// 只在觸控的矮螢幕出現（電腦視窗再扁也不跳）；按「橫的也要玩」之後這次開網頁就不再提醒。
// 玩家的瀏覽器可能還留著舊的 index.html（沒有提示那一塊）卻抓到新的這支程式：找不到就什麼都不做，不能讓整個遊戲開不起來。
const rotateTip = () => {
  const tip = $('rotate-tip'); if (!tip) return;
  let skip = false; try { skip = sessionStorage.getItem('sasa-baba-landscape') === '1'; } catch (e) { /* 無妨 */ }
  const land = matchMedia('(orientation: landscape) and (max-height: 500px) and (pointer: coarse)').matches;
  tip.classList.toggle('hidden', !land || skip);
};
if ($('rt-skip')) $('rt-skip').addEventListener('click', () => { try { sessionStorage.setItem('sasa-baba-landscape', '1'); } catch (e) { /* 無妨 */ } rotateTip(); });
addEventListener('resize', rotateTip); addEventListener('orientationchange', rotateTip);
rotateTip();

// ---------------------------------------------------------------- 關卡建立
function buildLevel(index) {
  const data = LEVELS[index];
  const lv = new Level(data);
  // 只算「看得到的格子」（空間＋貼著空間的牆），外圍填充的牆不佔版面 → 盤面能放到最大
  const isWall0 = (x, y) => x < 0 || y < 0 || x >= lv.w || y >= lv.h || lv.grid[y][x] === '#';
  let bx0 = lv.w, by0 = lv.h, bx1 = 0, by1 = 0;
  for (let y = 0; y < lv.h; y++) for (let x = 0; x < lv.w; x++) {
    let vis = !isWall0(x, y);
    for (let dy = -1; dy <= 1 && !vis; dy++) for (let dx = -1; dx <= 1; dx++) if (!isWall0(x + dx, y + dy)) vis = true;
    if (vis) { bx0 = Math.min(bx0, x); by0 = Math.min(by0, y); bx1 = Math.max(bx1, x + 1); by1 = Math.max(by1, y + 1); }
  }
  const g = {
    index, data, lv, bounds: [bx0, by0, bx1, by1],
    grains: new Map(), pins: [], gates: new Map(), particles: [], history: [],
    acc: 0, running: true, quiet: 0, ended: false, queue: [], inputOn: false, introOpen: false,
    goalCount: 0, mixCount: 0, hitstop: 0, shake: 0, lostThisTick: false, landClock: 0, appear: 0, hover: null, press: null,
    shownWalls: null, honey: data.friend === 'hulu',
  };
  layout(g);
  // 牆：只畫靠近空間的牆（外圍填充的牆不畫，盤面輪廓才圓潤）
  const isWall = (x, y) => x < 0 || y < 0 || x >= lv.w || y >= lv.h || lv.grid[y][x] === '#';
  g.shownWalls = lv.grid.map((r, y) => r.map((c, x) => {
    if (c !== '#') return false;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!isWall(x + dx, y + dy)) return true;
    return false;
  }));
  // 顆粒
  for (let y = 0; y < lv.h; y++) for (let x = 0; x < lv.w; x++) {
    const id = lv.ids[y][x];
    if (id) g.grains.set(id, makeGrain(id, lv.grid[y][x], x, y));
  }
  // 栓：同號、同一列連續的格子是一根
  for (let y = 0; y < lv.h; y++) {
    let x = 0;
    while (x < lv.w) {
      const c = lv.grid[y][x];
      if (c >= '1' && c <= '9') {
        let x2 = x; while (x2 + 1 < lv.w && lv.grid[y][x2 + 1] === c) x2++;
        g.pins.push({ digit: c, y, x0: x, x1: x2, state: 'in', t: 0, press: new Spring(1, 520, 15), hover: 0 });
        x = x2 + 1;
      } else x++;
    }
  }
  // 閘門
  for (let y = 0; y < lv.h; y++) for (let x = 0; x < lv.w; x++) {
    const c = lv.grid[y][x];
    if (/[a-fA-F]/.test(c)) {
      const k = c.toLowerCase();
      if (!g.gates.has(k)) g.gates.set(k, { letter: k, cells: [], open: new Spring(c === c.toUpperCase() ? 1 : 0, 700, 34), press: new Spring(1, 520, 15) });
      g.gates.get(k).cells.push([x, y]);
    }
  }
  return g;
}

// 盤面大小與位置（換螢幕比例時重算；顆粒用格子座標，不用動）
function layout(g) {
  const [bx0, by0, bx1, by1] = g.bounds;
  // 右邊留 0.6 格給栓的把手
  g.cs = Math.floor(Math.min(BOARD.w / (bx1 - bx0 + 0.6), BOARD.h / (by1 - by0), cellMax));
  g.ox = Math.round(BOARD.x + (BOARD.w - g.cs * (bx1 - bx0)) / 2 - bx0 * g.cs);
  g.oy = Math.round(BOARD.y + (BOARD.h - g.cs * (by1 - by0)) / 2 - by0 * g.cs);
  g.top = g.oy + by0 * g.cs;
}

// 這顆顆粒現在算「放對」(ok)、「放錯」(bad)，還是都不算(null)
function grainSlot(lv, kind, x, y) {
  const k = key(x, y);
  if (lv.goal.has(k)) return kind === 'g' ? 'ok' : null;
  if (lv.goalR.has(k)) return kind === 'r' ? 'ok' : kind === 'w' ? null : 'bad';
  if (lv.goalU.has(k)) return kind === 'u' ? 'ok' : kind === 'w' ? null : 'bad';
  return null;
}
// 目前「放對」的數量與需求（米米關卡＝瓜子；嘎嘎關卡＝紅＋藍）
function scoreOf(lv) {
  const isInk = lv.goalR.size > 0 || lv.goalU.size > 0;
  if (!isInk) return { now: lv.count('g'), need: lv.target, ink: false };
  return { now: Math.min(lv.countIn(lv.goalR, 'r'), lv.redTarget) + Math.min(lv.countIn(lv.goalU, 'u'), lv.blueTarget),
    need: lv.redTarget + lv.blueTarget, ink: true };
}

function makeGrain(id, kind, x, y) {
  const r = Math.sin(id * 12.9898) * 43758.5453;
  const rnd = r - Math.floor(r);
  const r2 = Math.sin(id * 78.233) * 12543.21; const rnd2 = r2 - Math.floor(r2);
  return { id, kind, x, y, vx: 0, vy: 0, tx: x, ty: y, moved: false, jx: (rnd2 - 0.5) * 0.14, size: 0.93 + rnd * 0.1, sq: new Spring(1, 600, 14), rot: (rnd - 0.5) * 1.2, dying: -1, inGoal: false, pop: new Spring(1, 500, 18) };
}

// ---------------------------------------------------------------- 存檔與還原（上一步）
function snapshot(lv) {
  return { grid: lv.grid.map((r) => r.slice()), ids: lv.ids.map((r) => r.slice()), gateUnder: new Map(lv.gateUnder), tick: lv.tick, moves: lv.moves, lostGold: lv.lostGold };
}
function restore(g, s) {
  const lv = g.lv;
  lv.grid = s.grid.map((r) => r.slice()); lv.ids = s.ids.map((r) => r.slice()); lv.gateUnder = new Map(s.gateUnder);
  lv.tick = s.tick; lv.moves = s.moves; lv.lostGold = s.lostGold;
  // 畫面：顆粒回到原位（用彈簧飛回去，不瞬移）
  const alive = new Set();
  for (let y = 0; y < lv.h; y++) for (let x = 0; x < lv.w; x++) {
    const id = lv.ids[y][x]; if (!id) continue;
    alive.add(id);
    let gr = g.grains.get(id);
    if (!gr || gr.dying >= 0) { gr = makeGrain(id, lv.grid[y][x], x, y); gr.pop.value = 0; g.grains.set(id, gr); }
    gr.tx = x; gr.ty = y;
  }
  for (const id of [...g.grains.keys()]) if (!alive.has(id)) g.grains.delete(id);
  for (const p of g.pins) {
    const exists = lv.grid[p.y].slice(p.x0, p.x1 + 1).some((c) => c === p.digit);
    if (exists && p.state !== 'in') { p.state = 'in'; p.t = 0; p.press.value = 0.2; p.press.target = 1; p.press.kick(3); }
  }
  for (const gt of g.gates.values()) gt.open.target = gateIsOpen(lv, gt) ? 1 : 0;
  g.running = true; g.quiet = 0; g.goalCount = scoreOf(lv).now; g.mixCount = lv.mix();
  for (const gr of g.grains.values()) gr.inGoal = grainSlot(lv, gr.kind, gr.tx, gr.ty);
  hideMimi(); updateHud(true);
}
function gateIsOpen(lv, gt) {
  // 顆粒停在閘門格上時，閘門狀態記在 gateUnder
  return gt.cells.every(([x, y]) => lv.grid[y][x] !== gt.letter && lv.gateUnder.get(key(x, y)) !== gt.letter);
}

// ---------------------------------------------------------------- 操作
// 閘門把手位置：寬門在門中間；只有一格寬的門，把手放在左邊牆上（不然會把整扇門蓋住、看不出開關）
function gateHandle(g, gt) {
  const { cs, ox, oy } = g;
  const xs = gt.cells.map((c) => c[0]), x0 = Math.min(...xs), x1 = Math.max(...xs) + 1, y = gt.cells[0][1];
  const top = oy + y * cs + cs * 0.06, bh = cs * 0.5;
  if (x1 - x0 <= 1) return [ox + x0 * cs - cs * 0.42, top + bh / 2, true];
  return [ox + (x0 + x1) / 2 * cs, top + bh / 2, false];
}
function controlAt(g, px, py) {
  const { cs, ox, oy } = g;
  // 先看栓的把手（圓頭在右邊、比格子大，好點）
  for (const p of g.pins) {
    if (p.state !== 'in') continue;
    const kx = ox + (p.x1 + 1) * cs + cs * 0.05, ky = oy + p.y * cs + cs * 0.36;
    if (Math.hypot(px - kx, py - ky) < cs * 0.62) return { type: 'pin', ref: p };
    if (px >= ox + p.x0 * cs - cs * 0.2 && px <= ox + (p.x1 + 1) * cs && py >= oy + (p.y - 0.25) * cs && py <= oy + (p.y + 1.1) * cs) return { type: 'pin', ref: p };
  }
  for (const gt of g.gates.values()) {
    const [hx, hy] = gateHandle(g, gt);
    if (Math.hypot(px - hx, py - hy) < cs * 0.62) return { type: 'gate', ref: gt };
    for (const [x, y] of gt.cells) {
      if (px >= ox + (x - 0.3) * cs && px <= ox + (x + 1.3) * cs && py >= oy + (y - 0.4) * cs && py <= oy + (y + 1.2) * cs) return { type: 'gate', ref: gt };
    }
  }
  return null;
}

function toStage(e) {
  const r = board.getBoundingClientRect();
  return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H];
}

board.addEventListener('pointerdown', (e) => {
  sfx.unlock();
  if (!G) return;
  if (G.introOpen) { closeIntro(); return; }
  if (!G.inputOn || G.ended) return;
  const c = controlAt(G, ...toStage(e));
  if (!c) {
    // 沙在流時按住空白處＝快轉（等沙等太久會煩）
    G.fast = true; board.setPointerCapture(e.pointerId);
    return;
  }
  G.press = c;
  c.ref.press.target = 0.86;
  sfx.play('press');
  board.setPointerCapture(e.pointerId);
});
board.addEventListener('pointermove', (e) => {
  if (!G) return;
  const c = controlAt(G, ...toStage(e));
  G.hover = c ? c.ref : null;
  board.style.cursor = c && G.inputOn ? 'pointer' : 'default';
  if (G.press && (!c || c.ref !== G.press.ref)) { G.press.ref.press.target = 1; }
  else if (G.press && c && c.ref === G.press.ref) G.press.ref.press.target = 0.86;
});
board.addEventListener('pointerup', (e) => {
  if (G) G.fast = false;
  if (!G || !G.press) return;
  const c = controlAt(G, ...toStage(e));
  const p = G.press; G.press = null;
  p.ref.press.target = 1; p.ref.press.kick(5);
  // 放開時還在同一個東西上才算（滑出去＝取消，避免誤觸）
  if (c && c.ref === p.ref && G.inputOn && !G.ended) request(p);
});
board.addEventListener('pointercancel', () => { if (G) G.fast = false; if (G?.press) { G.press.ref.press.target = 1; G.press = null; } });

function trigger(c) {
  if (c.type === 'pin') pullPin(c.ref);
  else toggleGate(c.ref);
}

// 沙還在流的時候點：不馬上執行（關卡是照「沙停了才下一步」設計的），先排隊，
// 沙一停就照順序一個一個執行。排隊中的東西保持半按下＋外圈虛線轉圈，玩家知道「有收到、等一下」。
// 再點一次排隊中的栓＝取消它。
function request(c) {
  const busy = G.running || G.queue.length || G.pins.some((p) => p.state === 'pull');
  if (!busy) { trigger(c); return; }
  // 栓只能拔一次，再點排隊中的栓＝取消；閘門可以排好幾次（照順序開、關）
  const i = c.type === 'pin' ? G.queue.findIndex((q) => q.ref === c.ref) : -1;
  if (i >= 0) { G.queue.splice(i, 1); c.ref.press.target = 1; sfx.play('tap'); return; }
  G.queue.push(c); c.ref.press.target = 0.9;
  sfx.play('press');
}
function clearQueue(g) { for (const q of g.queue) q.ref.press.target = 1; g.queue.length = 0; }
function runQueued(g) {
  while (g.queue.length) {
    const q = g.queue.shift();
    q.ref.press.target = 1; q.ref.press.kick(5);
    if (q.type === 'pin' && q.ref.state !== 'in') continue;
    trigger(q);
    return true;
  }
  return false;
}
function drawQueued(g, dt) {
  if (!g.queue.length) return;
  g.queuedT = (g.queuedT || 0) + dt;
  const { cs, ox, oy } = g;
  ctx.save();
  ctx.lineDashOffset = -g.queuedT * cs * 1.6;
  for (const q of g.queue) {
    let x, y;
    if (q.type === 'pin') { x = ox + (q.ref.x1 + 1) * cs + cs * 0.05; y = oy + q.ref.y * cs + cs * 0.36; }
    else [x, y] = gateHandle(g, q.ref);
    const r = cs * (0.7 + 0.06 * Math.sin(g.queuedT * 7));
    // 白底圈＋深色虛線轉圈：在木頭和沙上都看得清楚
    ctx.setLineDash([]); ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(5, cs * 0.2);
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([cs * 0.22, cs * 0.16]); ctx.strokeStyle = COL.line; ctx.lineWidth = Math.max(3, cs * 0.1);
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

function doAct(action) {
  G.hint = null;
  G.history.push(snapshot(G.lv));
  G.lv.act(action);
  G.running = true; G.quiet = 0;
  hideMimi();
  updateHud();
}

function pullPin(p) {
  if (p.state !== 'in') return;
  p.state = 'pull'; p.t = 0; G.hint = null;
  sfx.play('pin');
  // 先往回縮一點蓄力（0.1 秒），再真的拔掉：手感像真的把栓抽出來
  setTimeout(() => {
    if (!G || p.state !== 'pull') return;
    doAct('pin ' + p.digit);
    const { cs, ox, oy } = G;
    // 頓幀：拔掉的瞬間整個畫面停 3 幀（約 0.05 秒）＋輕微震動，「啵」的力道才出得來
    G.hitstop = HITSTOP; G.shake = 1;
    setBuddy('stand', sceneNow, 0.7);
    // 插銷彈飛：往右上拋出去、邊轉邊掉（拋物線＋旋轉，不是直線滑走）
    p.state = 'fly'; p.t = 0; p.fx = 0; p.fy = 0; p.rot = 0;
    p.vx = cs * (7 + (p.x1 - p.x0) * 0.6); p.vy = -cs * 11; p.vr = 7 + (p.digit.charCodeAt(0) % 3);
    puff(ox + (p.x1 + 1.1) * cs, oy + (p.y + 0.36) * cs, 9, cs);
  }, 100 / timeScale);
}

function toggleGate(gt) {
  doAct('gate ' + gt.letter);
  const open = gateIsOpen(G.lv, gt);
  gt.open.target = open ? 1 : 0;
  gt.open.kick(open ? 2 : -2);
  sfx.play(open ? 'gateOpen' : 'gateClose');
}

function undo() {
  if (!G || !G.history.length || G.ended) return;
  clearQueue(G);
  sfx.play('undo');
  restore(G, G.history.pop());
}

async function restart() {
  if (!G) return;
  sfx.play('undo');
  const idx = G.index;
  G = buildLevel(idx);
  G.appear = 0;
  G.inputOn = true;
  updateHud(true);
  $('panel').classList.add('hidden');
  hideMimi();
}

// ---------------------------------------------------------------- 模擬推進
function simStep() {
  const g = G, lv = g.lv;
  const moved = lv.step();
  let n = 0, lost = false;
  const movedIds = new Set();
  for (const [id, , , nx, ny, kind, fell] of lv.lastMoves) {
    const gr = g.grains.get(id); if (!gr) continue;
    gr.tx = nx; gr.ty = ny; movedIds.add(id); n++;
    if (fell) { gr.dying = 0; if (kind === 'g') { lost = true; g.particles.push({ type: 'minus', x: g.ox + (nx + 0.5) * g.cs, y: g.oy + ny * g.cs, vy: -g.cs * 2.2, r: g.cs, life: 0, max: 0.8 }); } }
  }
  for (const gr of g.grains.values()) {
    // 上一 tick 在動、這一 tick 停下＝落地：壓扁一下
    if (gr.moved && !movedIds.has(gr.id) && gr.dying < 0) {
      gr.sq.kick(-3.2);
      if (g.landClock <= 0) { sfx.play('land'); g.landClock = 0.06; }
    }
    gr.moved = movedIds.has(gr.id);
  }
  sfx.setFlow(n);
  if (lost) sfx.play('lost');
  // 進倉計數
  const sc = scoreOf(lv), cnt = sc.now, mix = lv.mix();
  if (cnt > g.goalCount) {
    // 填滿音階：音高跟著「完成度」走，最後一顆剛好到最高音
    for (let i = g.goalCount; i < cnt; i++) setTimeout(() => sfx.play('fill', (i + 1) / Math.max(1, sc.need)), (i - g.goalCount) * 45 / timeScale);
    goalBump.pop();
  }
  if (cnt !== g.goalCount || mix !== g.mixCount) {
    for (const gr of g.grains.values()) {
      const slot = grainSlot(lv, gr.kind, gr.tx, gr.ty);
      if (slot === 'ok' && gr.inGoal !== 'ok') { gr.pop.value = 1.35; sparkle(g.ox + (gr.tx + 0.5) * g.cs, g.oy + (gr.ty + 0.5) * g.cs, g.cs); }
      if (slot === 'bad' && gr.inGoal !== 'bad') { gr.pop.value = 0.7; gr.sq.kick(6); g.particles.push({ type: 'minus', x: g.ox + (gr.tx + 0.5) * g.cs, y: g.oy + gr.ty * g.cs, vy: -g.cs * 2.2, r: g.cs, life: 0, max: 0.8 }); }
      gr.inGoal = slot;
    }
  }
  if (mix > g.mixCount) sfx.play('lost');
  g.goalCount = cnt; g.mixCount = mix;
  updateHud();
  if (moved) g.quiet = 0;
  else if (++g.quiet >= 2) {
    g.running = false; sfx.setFlow(0);
    // 先看有沒有過關；沒過而且有排隊的操作，就直接接著做（失敗提示等下一次沙停再判斷）
    if (g.queue.length && !g.ended && g.inputOn && !lv.won() && runQueued(g)) return;
    clearQueue(g);
    onSettled();
  }
}

function onSettled() {
  const g = G, lv = g.lv;
  if (g.ended || !g.inputOn) return;
  if (lv.won()) { g.ended = true; win(); return; }
  const goldLeft = lv.total('g');
  const { pins } = lv.controls();
  const fr = friendOf(g.data);
  if (lv.maxSandInGoal !== null && lv.count('s') > lv.maxSandInGoal) return softFail(`雜沙跑進${fr.store}了，${fr.item}會被弄髒。按「上一步」或「重來」再試試。`);
  if (goldLeft < lv.target) return softFail(`${fr.item}掉進洞裡，不夠了……按「上一步」或「重來」再試一次。`);
  if (lv.moves > 0 && reachableGold(lv) < lv.target) return softFail(`有${fr.item}掉進坑裡出不來，不夠了……按「上一步」或「重來」再試一次。`);
  if (lv.mix() > lv.maxMix) return softFail('顏色混到了，號外會印糊。按「上一步」或「重來」再試試。');
  if (lv.total('r') < lv.redTarget || lv.total('u') < lv.blueTarget) return softFail('墨沙掉進洞裡，不夠印了……按「上一步」或「重來」再試一次。');
  if (!pins.length && lv.moves > 0 && !canStillWin(lv, [...g.gates.keys()])) {
    const ink = scoreOf(lv).ink;
    return softFail(g.gates.size ? `${ink ? '墨沙' : fr.item}卡住了，怎麼開關門都進不了${ink ? '對的槽' : fr.store}。按「上一步」或「重來」換個順序試試。` : '卡住了，按「重來」換個順序試試。');
  }
}

// 還有機會走到倉庫的瓜子（蜂蜜）有幾顆：只看地形，由下往上推「這格往下、斜下走得到倉庫嗎」。
// 其他顆粒、栓、門都當作之後會讓開，所以只會少報、不會誤判（掉進死坑的才算出不來）。
function reachableGold(lv) {
  const ok = (x, y) => x >= 0 && x < lv.w && y >= 0 && y < lv.h && lv.grid[y][x] !== '#' && !lv.void.has(key(x, y));
  const reach = Array.from({ length: lv.h + 1 }, () => new Array(lv.w).fill(false));
  for (let y = lv.h - 1; y >= 0; y--) for (let x = 0; x < lv.w; x++) {
    if (!ok(x, y)) continue;
    if (lv.goal.has(key(x, y))) { reach[y][x] = true; continue; }
    const below = reach[y + 1];
    reach[y][x] = !!(below[x] || (ok(x - 1, y) && below[x - 1]) || (ok(x + 1, y) && below[x + 1]));
  }
  let n = 0;
  for (let y = 0; y < lv.h; y++) for (let x = 0; x < lv.w; x++) if (lv.grid[y][x] === 'g' && reach[y][x]) n++;
  return n;
}

// 栓都拔完了：試遍閘門的所有開關組合，看還有沒有機會過關（閘門最多幾個，2^n 很小）
function canStillWin(lv, gates) {
  for (let mask = 0; mask < (1 << gates.length); mask++) {
    const t = new Level(lv.data);
    t.grid = lv.grid.map((r) => r.slice()); t.ids = lv.ids.map((r) => r.slice());
    t.gateUnder = new Map(lv.gateUnder); t.tick = lv.tick; t.moves = lv.moves; t.lostGold = lv.lostGold;
    gates.forEach((gt, i) => { if (mask & (1 << i)) t.act('gate ' + gt); });
    try { t.settle(); } catch { continue; }
    if (t.won()) return true;
  }
  return false;
}

function softFail(text) {
  sfx.play('fail');
  showMimi(text, false, 'worried');
  restartBump.pop();
  setTimeout(() => restartBump.pop(), 450);
}

// ---------------------------------------------------------------- 過關
async function win() {
  const g = G, lv = g.lv;
  const stars = lv.stars();
  const id = g.data.id;
  save[id] = Math.max(save[id] || 0, stars);
  store.set(SAVE_KEY, JSON.stringify(save));
  const alive = () => G === g; // 等待期間玩家可能已經換關，換了就不要再跳卡片
  await wait(0.25 / timeScale);
  if (!alive()) return;
  // 倉庫裡的瓜子一起跳一下
  let i = 0;
  for (const gr of g.grains.values()) if (gr.inGoal) { const d = i++ * 0.012; setTimeout(() => gr.sq.kick(4), d * 1000 / timeScale); }
  sfx.play('win');
  setBuddy('cheer', sceneNow, 1.8);
  confetti();
  await wait(0.5 / timeScale);
  if (!alive()) return;
  const panel = $('panel'), card = panel.querySelector('.card');
  $('panel-title').textContent = stars === 3 ? '完美過關' : '過關';
  const last = g.index >= LEVELS.length - 1;
  const allDone = LEVELS.every((l) => save[l.id] > 0);
  $('panel-text').textContent = last && allDone
    ? `全破！拿到 ${LEVELS.reduce((n, l) => n + (save[l.id] || 0), 0)}／${LEVELS.length * 3} 星`
    : stars === 3 ? `一步都沒浪費，${friendOf(g.data).name}說謝謝。` : stars === 2 ? `用了 ${lv.moves} 步，少一步就三星喔。` : `用了 ${lv.moves} 步，試試更少步？`;
  $('btn-next').textContent = last ? '回選關' : '下一關';
  const starEls = [...panel.querySelectorAll('.stars i')];
  starEls.forEach((s) => { s.classList.remove('on'); s.style.transform = ''; });
  panel.classList.remove('hidden');
  const sasa = $('panel-sasa');
  sasa.src = stars === 3 ? 'art/sasa_happy.webp' : 'art/sasa_wink.webp';
  await tween(0.42, Ease.outBack, (k) => { card.style.transform = `scale(${0.4 + 0.6 * k})`; card.style.opacity = Math.min(1, k * 3); });
  bounceEl(sasa, 1.6);
  const mimi = $('panel-mimi');
  mimi.src = stars === 3 ? friendOf(g.data).happy : friendOf(g.data).default;
  setTimeout(() => { if (alive()) bounceEl(mimi, 1.3); }, 120);
  for (let s = 0; s < 3; s++) {
    await wait(0.16);
    if (!alive()) return;
    if (s < stars) { starEls[s].classList.add('on'); sfx.play('star', s); bounceEl(starEls[s], 2.2, s === 1 ? -18 : 0); }
  }
}

function bounceEl(el, amount = 1.5, ty = 0) {
  const sp = new Spring(0, 420, 13); sp.kick(amount * 10);
  let last = performance.now();
  const loop = (now) => {
    sp.step(Math.min(0.05, (now - last) / 1000)); last = now;
    const s = 1 + sp.value * 0.12;
    el.style.transform = `translateY(${ty}px) scale(${1 / Math.sqrt(Math.max(0.5, s))}, ${s})`;
    if (!sp.settled(0.002)) requestAnimationFrame(loop); else el.style.transform = ty ? `translateY(${ty}px)` : '';
  };
  requestAnimationFrame(loop);
}

// ---------------------------------------------------------------- 粒子
function puff(x, y, n, cs) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
    G.particles.push({ type: 'puff', x, y, vx: Math.cos(a) * cs * 3.2, vy: Math.sin(a) * cs * 3.2 - cs, r: cs * (0.16 + Math.random() * 0.1), life: 0, max: 0.42 });
  }
}
function sparkle(x, y, cs) {
  G.particles.push({ type: 'spark', x, y: y - cs * 0.2, vx: 0, vy: -cs * 1.4, r: cs * 0.42, life: 0, max: 0.45, rot: Math.random() });
}
function confetti() {
  const colors = [COL.gate, COL.pins[1], COL.pins[2], COL.pins[3], '#fff'];
  for (let i = 0; i < 70; i++) {
    G.particles.push({ type: 'conf', x: W / 2 + (Math.random() - 0.5) * 120, y: 520, vx: (Math.random() - 0.5) * 900, vy: -500 - Math.random() * 700, r: 9 + Math.random() * 7, life: 0, max: 2.2, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 14, color: colors[i % colors.length] });
  }
}

// ---------------------------------------------------------------- 繪圖
function roundRect(x, y, w, h, r, c = ctx) {
  if (w <= 0 || h <= 0) { c.beginPath(); return; }
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}

function drawBoard(g, t) {
  const { lv, cs, ox, oy } = g;
  const lw = Math.max(3, cs * 0.085);
  const ap = Ease.outBack(Math.min(1, g.appear / 0.45));
  ctx.save();
  // 出場：盤面從中心 Q 彈放大
  const cx = ox + lv.w * cs / 2, cy = oy + lv.h * cs / 2;
  ctx.translate(cx, cy); ctx.scale(0.7 + 0.3 * ap, 0.7 + 0.3 * ap); ctx.translate(-cx, -cy);
  ctx.globalAlpha = Math.min(1, g.appear / 0.15);

  const wall = (x, y) => x >= 0 && y >= 0 && x < lv.w && y < lv.h && g.shownWalls[y][x];
  const solid = (x, y) => x < 0 || y < 0 || x >= lv.w || y >= lv.h || lv.grid[y][x] === '#';
  // 1~2. 白色貼紙邊＋深色外框：把所有看得到的格子當成一整塊，用圓角粗描邊做出外擴（邊緣乾淨、轉角圓）
  const shape = new Path2D();   // 用 Path2D：先建路徑再位移，影子才會真的移開（直接用 ctx 的路徑不會跟著 translate 走）
  for (let y = 0; y < lv.h; y++) for (let x = 0; x < lv.w; x++) if (wall(x, y) || !solid(x, y)) shape.rect(ox + x * cs, oy + y * cs, cs, cs);
  ctx.lineJoin = 'round';
  // 影子兩層：外圈淡而遠、內圈深而近，機關才像架在木牆前面
  ctx.fillStyle = ctx.strokeStyle = COL.line; ctx.lineWidth = lw * 5;
  for (const [dx, dy, a] of [[0.3, 0.6, 0.13], [0.12, 0.26, 0.26]]) { ctx.save(); ctx.translate(cs * dx, cs * dy); ctx.globalAlpha *= a; ctx.stroke(shape); ctx.fill(shape); ctx.restore(); }
  ctx.fillStyle = ctx.strokeStyle = '#fff'; ctx.lineWidth = lw * 5; ctx.stroke(shape); ctx.fill(shape);
  ctx.fillStyle = ctx.strokeStyle = COL.line; ctx.lineWidth = lw * 2.7; ctx.stroke(shape); ctx.fill(shape);
  // 3. 內部空間
  for (let y = 0; y < lv.h; y++) for (let x = 0; x < lv.w; x++) {
    if (solid(x, y)) continue;
    const k = key(x, y);
    ctx.fillStyle = lv.goal.has(k) ? COL.goal : lv.void.has(k) ? COL.void : lv.goalR.has(k) ? COL.tray.r : lv.goalU.has(k) ? COL.tray.u : COL.inside;
    ctx.fillRect(ox + x * cs - 0.5, oy + y * cs - 0.5, cs + 1, cs + 1);
  }
  // 收集槽：米米的編織籃（交叉編紋）
  ctx.save();
  ctx.beginPath();
  for (const k of lv.goal) { const [x, y] = unkey(k); ctx.rect(ox + x * cs, oy + y * cs, cs, cs); }
  ctx.clip();
  ctx.strokeStyle = COL.goalLine; ctx.lineWidth = cs * 0.09; ctx.globalAlpha = 0.55 * Math.min(1, g.appear / 0.15);
  const span = (lv.w + lv.h) * cs;
  for (let d = -span; d < span; d += cs * 0.42) {
    ctx.beginPath(); ctx.moveTo(ox + d, oy); ctx.lineTo(ox + d + lv.h * cs, oy + lv.h * cs); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(ox + d, oy); ctx.lineTo(ox + d - lv.h * cs, oy + lv.h * cs); ctx.stroke();
  }
  ctx.restore();
  // 嘎嘎的墨槽：淡色底＋同色直條紋（像印刷用的墨盤），顏色一眼分得出來
  for (const [cells, c] of [[lv.goalR, 'r'], [lv.goalU, 'u']]) {
    if (!cells.size) continue;
    ctx.save();
    ctx.beginPath();
    for (const k of cells) { const [x, y] = unkey(k); ctx.rect(ox + x * cs, oy + y * cs, cs, cs); }
    ctx.clip();
    ctx.globalAlpha = 0.6 * Math.min(1, g.appear / 0.15);
    ctx.fillStyle = COL.trayLine[c];
    for (const k of cells) { const [x, y] = unkey(k); ctx.fillRect(ox + (x + 0.42) * cs, oy + y * cs - 0.5, cs * 0.16, cs + 1); }
    ctx.restore();
  }
  ctx.globalAlpha = Math.min(1, g.appear / 0.15);
  // 黑洞：每格一個慢慢轉的漩渦（看得出是會吞東西的洞）
  ctx.lineCap = 'round';
  for (const k of lv.void) {
    const [x, y] = unkey(k);
    const cx0 = ox + (x + 0.5) * cs, cy0 = oy + (y + 0.5) * cs;
    ctx.strokeStyle = COL.voidIn; ctx.lineWidth = cs * 0.09;
    ctx.beginPath();
    for (let i = 0; i <= 28; i++) {
      const a = i / 28 * Math.PI * 3.2 + t * 2.2 + x * 1.3 + y, r = cs * (0.06 + i / 28 * 0.34);
      i ? ctx.lineTo(cx0 + Math.cos(a) * r, cy0 + Math.sin(a) * r * 0.8) : ctx.moveTo(cx0 + Math.cos(a) * r, cy0 + Math.sin(a) * r * 0.8);
    }
    ctx.stroke();
  }
  // 4. 牆（木頭）
  for (let y = 0; y < lv.h; y++) for (let x = 0; x < lv.w; x++) {
    if (!wall(x, y)) continue;
    const px = ox + x * cs, py = oy + y * cs;
    ctx.fillStyle = COL.wood; ctx.fillRect(px - 0.5, py - 0.5, cs + 1, cs + 1);
    // 木紋：每兩格一條細線，位置固定（不是亂數，畫面才穩）
    if ((x * 7 + y * 3) % 4 === 0) { ctx.fillStyle = COL.woodDark; ctx.globalAlpha *= 0.35; roundRect(px + cs * 0.18, py + cs * 0.42, cs * 0.5, cs * 0.1, cs * 0.05); ctx.fill(); ctx.globalAlpha = Math.min(1, g.appear / 0.15); }
  }
  // 牆與空間的交界：粗深色線（牆頂再加一道亮邊）
  ctx.strokeStyle = COL.line; ctx.lineWidth = lw; ctx.lineCap = 'round';
  ctx.beginPath();
  for (let y = 0; y < lv.h; y++) for (let x = 0; x < lv.w; x++) {
    if (!wall(x, y)) continue;
    const px = ox + x * cs, py = oy + y * cs;
    if (!solid(x, y - 1)) { ctx.moveTo(px, py); ctx.lineTo(px + cs, py); }
    if (!solid(x, y + 1)) { ctx.moveTo(px, py + cs); ctx.lineTo(px + cs, py + cs); }
    if (!solid(x - 1, y)) { ctx.moveTo(px, py); ctx.lineTo(px, py + cs); }
    if (!solid(x + 1, y)) { ctx.moveTo(px + cs, py); ctx.lineTo(px + cs, py + cs); }
  }
  ctx.stroke();
  ctx.strokeStyle = COL.woodLight; ctx.lineWidth = lw * 0.8; ctx.beginPath();
  for (let y = 0; y < lv.h; y++) for (let x = 0; x < lv.w; x++) {
    if (wall(x, y) && !solid(x, y - 1)) { const px = ox + x * cs, py = oy + y * cs; ctx.moveTo(px + lw, py + lw * 1.1); ctx.lineTo(px + cs - lw, py + lw * 1.1); }
  }
  ctx.stroke();
  ctx.restore();
}

function drawGates(g) {
  const { cs, ox, oy } = g;
  const lw = Math.max(3, cs * 0.085);
  for (const gt of g.gates.values()) {
    const xs = gt.cells.map((c) => c[0]), y = gt.cells[0][1];
    const x0 = Math.min(...xs), x1 = Math.max(...xs) + 1;
    const open = Math.min(1.15, Math.max(-0.1, gt.open.value));
    const half = (x1 - x0) * cs / 2, ps = gt.press.value;
    const bh = cs * 0.5 * (2 - ps), top = oy + y * cs + cs * 0.06;
    const [hx0, hy0, narrow] = gateHandle(g, gt);
    // 寬門：兩片門往兩側縮回去；一格寬的門：一片門縮進左邊牆裡
    const len = narrow ? (x1 - x0) * cs * (1 - open) + cs * 0.12 : half * (1 - open) + cs * 0.3;
    // 開著時畫一條虛線軌道，玩家才知道這裡有門可以關
    if (open > 0.3) { ctx.save(); ctx.globalAlpha = Math.min(1, (open - 0.3) * 2); ctx.setLineDash([cs * 0.14, cs * 0.14]); ctx.strokeStyle = COL.line; ctx.lineWidth = lw * 0.8; ctx.beginPath(); ctx.moveTo(ox + x0 * cs, top + bh / 2); ctx.lineTo(ox + x1 * cs, top + bh / 2); ctx.stroke(); ctx.restore(); }
    if (narrow) { // 把手和門之間的短桿
      ctx.fillStyle = COL.line; roundRect(hx0, top + bh / 2 - lw, ox + x0 * cs - hx0 + lw, lw * 2, lw); ctx.fill();
    }
    for (const side of (narrow ? [0] : [0, 1])) {
      const bx = side === 0 ? ox + x0 * cs : ox + x1 * cs - len;
      ctx.fillStyle = COL.line; roundRect(bx - lw * 0.5, top - lw * 0.5, len + lw, bh + lw, bh * 0.35); ctx.fill();
      ctx.fillStyle = COL.gate; roundRect(bx + lw * 0.5, top + lw * 0.5, len - lw, bh - lw, bh * 0.3); ctx.fill();
      ctx.save(); roundRect(bx + lw * 0.5, top + lw * 0.5, len - lw, bh - lw, bh * 0.3); ctx.clip();
      ctx.strokeStyle = COL.gateStripe; ctx.lineWidth = cs * 0.14;
      for (let d = 0; d < len + bh; d += cs * 0.36) { ctx.beginPath(); ctx.moveTo(bx + d, top); ctx.lineTo(bx + d - bh, top + bh); ctx.stroke(); }
      ctx.restore();
    }
    // 把手（寬門在中間，一格寬的門在左邊牆上）
    {
      const hx = hx0, hy = top + bh / 2;
      const hr = cs * (narrow ? 0.3 : 0.36) * (2 - ps);
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(hx, hy, hr + lw * 1.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = COL.line; ctx.beginPath(); ctx.arc(hx, hy, hr + lw * 0.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = open > 0.5 ? '#fff' : COL.gate; ctx.beginPath(); ctx.arc(hx, hy, hr - lw * 0.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = COL.line; ctx.font = `900 ${Math.round(hr * 1.05)}px ${getComputedStyle(document.body).fontFamily}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(gt.letter.toUpperCase(), hx, hy + 1);
    }
  }
}

function drawPins(g, dt) {
  const { cs, ox, oy } = g;
  const lw = Math.max(3, cs * 0.085);
  for (const p of g.pins) {
    p.press.step(dt);
    if (p.state === 'gone') continue;
    let dx = 0, dy = 0, rot = 0, alpha = 1, flash = 0;
    if (p.state === 'pull') {
      p.t += dt;
      // 0~0.1 秒往回縮（蓄力），停在最緊的位置等拔掉
      const k = Math.min(1, p.t / 0.1);
      dx = -Ease.inBack(k) * cs * 0.12 - Ease.outCubic(k) * cs * 0.12;
    } else if (p.state === 'fly') {
      // 頓幀期間插銷停住、閃白；之後拋物線飛出、旋轉、淡出
      if (g.hitstop > 0) flash = 1;
      else {
        p.t += dt;
        p.vy += cs * 42 * dt; p.fx += p.vx * dt; p.fy += p.vy * dt; p.rot += p.vr * dt;
        flash = Math.max(0, 1 - p.t / 0.08);
        alpha = 1 - Ease.inCubic(Math.min(1, Math.max(0, (p.t - 0.2) / 0.35)));
        if (p.t > 0.55) p.state = 'gone';
      }
      dx = -cs * 0.24 + p.fx; dy = p.fy; rot = p.rot;
    }
    const hov = g.hover === p && p.state === 'in' ? 1 : 0;
    p.hover += (hov - p.hover) * Math.min(1, dt * 18);
    const ps = p.press.value;
    const color = COL.pins[p.digit] || COL.pins[1];
    const x = ox + p.x0 * cs - cs * 0.15 + dx, w = (p.x1 - p.x0 + 1) * cs + cs * 0.15;
    const bh = cs * 0.58 * (1 + (1 - ps) * 0.6), y = oy + p.y * cs + cs * 0.06 + dy;
    ctx.save(); ctx.globalAlpha = alpha;
    if (rot) { const pcx = x + w / 2 + cs * 0.4, pcy = y + bh / 2; ctx.translate(pcx, pcy); ctx.rotate(rot); ctx.translate(-pcx, -pcy); }
    // 白貼紙邊 → 深色框 → 本色 → 高光
    ctx.fillStyle = '#fff'; roundRect(x - lw * 1.4, y - lw * 1.4, w + lw * 2.8, bh + lw * 2.8, bh); ctx.fill();
    ctx.fillStyle = COL.line; roundRect(x - lw * 0.5, y - lw * 0.5, w + lw, bh + lw, bh); ctx.fill();
    ctx.fillStyle = color; roundRect(x + lw * 0.5, y + lw * 0.5, w - lw, bh - lw, bh); ctx.fill();
    ctx.save(); roundRect(x + lw * 0.5, y + lw * 0.5, w - lw, bh - lw, bh); ctx.clip();
    ctx.fillStyle = 'rgba(58,42,30,.16)'; ctx.fillRect(x, y + bh * 0.62, w, bh); ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,.6)'; roundRect(x + bh * 0.4, y + lw * 1.1, w - bh * 0.9, bh * 0.16, bh * 0.08); ctx.fill();
    // 把手：右邊的大圓頭，寫號碼（色弱也分得出來）
    const kx = ox + (p.x1 + 1) * cs + cs * 0.05 + dx, ky = y + bh / 2;
    const kr = cs * (0.54 + hov * 0.05) * (0.85 + 0.15 * (2 - ps));
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(kx, ky, kr + lw * 1.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = COL.line; ctx.beginPath(); ctx.arc(kx, ky, kr + lw * 0.6, 0, Math.PI * 2); ctx.fill();
    // 外圈蜂蜜金＝「這裡可以拔」，中間還是插銷自己的顏色
    ctx.fillStyle = COL.gate; ctx.beginPath(); ctx.arc(kx, ky, kr - lw * 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(kx, ky, kr * 0.68, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.ellipse(kx - kr * 0.3, ky - kr * 0.62, kr * 0.3, kr * 0.13, -0.45, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = COL.line; ctx.font = `900 ${Math.round(kr * 1.05)}px ${getComputedStyle(document.body).fontFamily}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(p.digit, kx, ky + kr * 0.06);
    if (flash > 0) { // 拔掉瞬間閃白
      ctx.globalAlpha = alpha * flash * 0.85; ctx.fillStyle = '#fff';
      roundRect(x - lw * 0.5, y - lw * 0.5, w + lw, bh + lw, bh); ctx.fill();
      ctx.beginPath(); ctx.arc(kx, ky, kr + lw * 0.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
}

function stepGrain(gr, dt) {
  // 每顆顆粒用接近臨界阻尼的彈簧追自己的格子：落下順、停下時微微回彈
  const k = 1300, d = 62;
  let t = dt;
  while (t > 0) {
    const h = Math.min(t, 1 / 240);
    gr.vx += (k * (gr.tx - gr.x) - d * gr.vx) * h; gr.x += gr.vx * h;
    gr.vy += (k * (gr.ty - gr.y) - d * gr.vy) * h; gr.y += gr.vy * h;
    t -= h;
  }
  gr.sq.step(dt); gr.pop.step(dt);
}

function drawGrains(g, dt) {
  const { cs, ox, oy } = g;
  const lw = Math.max(2.5, cs * 0.075);
  for (const gr of [...g.grains.values()]) {
    stepGrain(gr, dt);
    let s = gr.pop.value, rot = gr.rot;
    if (gr.dying >= 0) {
      gr.dying += dt;
      const k = Math.min(1, gr.dying / 0.32);
      s *= 1 - Ease.inBack(k); rot += k * 4;
      if (k >= 1) { g.grains.delete(gr.id); continue; }
    }
    const sy = Math.max(0.55, Math.min(1.4, gr.sq.value)), sx = 1 / Math.sqrt(sy);
    const cx = ox + (gr.x + 0.5 + gr.jx) * cs, by = oy + (gr.y + 1) * cs; // 以底部為支點壓扁
    s *= gr.size;
    ctx.save();
    ctx.translate(cx, by); ctx.scale(sx * s, sy * s); ctx.translate(0, -cs * 0.48);
    if (gr.kind === 'g' && g.honey) {
      // 蜂蜜：上尖下圓的一滴，晃動跟瓜子一樣但轉得少，看起來黏黏的
      ctx.rotate(rot * 0.25);
      const drop = (r) => { ctx.beginPath(); ctx.moveTo(0, -cs * 0.44 - r); ctx.bezierCurveTo(cs * 0.2 + r, -cs * 0.2, cs * 0.4 + r, cs * 0.02, cs * 0.4 + r, cs * 0.14); ctx.arc(0, cs * 0.14, cs * 0.4 + r, 0, Math.PI); ctx.bezierCurveTo(-cs * 0.4 - r, cs * 0.02, -cs * 0.2 - r, -cs * 0.2, 0, -cs * 0.44 - r); ctx.fill(); };
      ctx.fillStyle = '#fff'; drop(lw);
      ctx.fillStyle = COL.line; drop(0);
      ctx.fillStyle = COL.honey; drop(-lw);
      ctx.fillStyle = COL.honeyDeep; ctx.beginPath(); ctx.ellipse(cs * 0.06, cs * 0.24, cs * 0.24, cs * 0.12, 0, 0, Math.PI); ctx.fill();
      ctx.fillStyle = COL.honeyHi; ctx.beginPath(); ctx.ellipse(-cs * 0.14, cs * 0.0, cs * 0.07, cs * 0.12, 0.35, 0, Math.PI * 2); ctx.fill();
    } else if (gr.kind === 'g') {
      ctx.rotate(rot);
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(0, 0, cs * 0.3 + lw, cs * 0.44 + lw, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = COL.line; ctx.beginPath(); ctx.ellipse(0, 0, cs * 0.3, cs * 0.44, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = COL.seed; ctx.beginPath(); ctx.ellipse(0, 0, cs * 0.3 - lw, cs * 0.44 - lw, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = COL.seedStripe; ctx.lineWidth = cs * 0.075; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, -cs * 0.24); ctx.lineTo(0, cs * 0.24); ctx.stroke();
      ctx.lineWidth = cs * 0.04; ctx.globalAlpha = 0.6;
      ctx.beginPath(); ctx.moveTo(-cs * 0.12, -cs * 0.16); ctx.lineTo(-cs * 0.12, cs * 0.18); ctx.moveTo(cs * 0.12, -cs * 0.16); ctx.lineTo(cs * 0.12, cs * 0.18); ctx.stroke();
    } else if (gr.kind === 's') {
      ctx.rotate(rot * 0.5);
      ctx.fillStyle = COL.line; ctx.beginPath(); ctx.ellipse(0, cs * 0.04, cs * 0.4, cs * 0.36, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = COL.sand; ctx.beginPath(); ctx.ellipse(0, cs * 0.04, cs * 0.4 - lw, cs * 0.36 - lw, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = COL.sandDot;
      for (const [a, b] of [[-0.14, -0.04], [0.12, 0.1], [0.02, -0.16], [-0.06, 0.16]]) { ctx.beginPath(); ctx.arc(cs * a, cs * b, cs * 0.045, 0, Math.PI * 2); ctx.fill(); }
    } else if (gr.kind === 'r' || gr.kind === 'u') {
      // 墨沙：圓滾滾的一小坨，左上一點高光、兩顆深色墨點
      const k = gr.kind;
      ctx.rotate(rot * 0.5);
      ctx.fillStyle = COL.line; ctx.beginPath(); ctx.ellipse(0, cs * 0.04, cs * 0.41, cs * 0.37, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = COL.ink[k]; ctx.beginPath(); ctx.ellipse(0, cs * 0.04, cs * 0.41 - lw, cs * 0.37 - lw, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = COL.inkDot[k];
      for (const [a, b] of [[0.13, 0.12], [-0.05, 0.2]]) { ctx.beginPath(); ctx.arc(cs * a, cs * b, cs * 0.05, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = COL.inkHi[k]; ctx.beginPath(); ctx.ellipse(-cs * 0.13, -cs * 0.09, cs * 0.1, cs * 0.065, -0.5, 0, Math.PI * 2); ctx.fill();
      if (gr.inGoal === 'bad') { // 放錯槽：打一個小叉
        ctx.strokeStyle = '#fff'; ctx.lineWidth = cs * 0.09; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-cs * 0.13, -cs * 0.09); ctx.lineTo(cs * 0.13, cs * 0.17); ctx.moveTo(cs * 0.13, -cs * 0.09); ctx.lineTo(-cs * 0.13, cs * 0.17); ctx.stroke();
      }
    } else {
      ctx.fillStyle = COL.line; ctx.beginPath(); ctx.arc(0, 0, cs * 0.42, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#8ec5e8'; ctx.beginPath(); ctx.arc(0, 0, cs * 0.42 - lw, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
}

function drawParticles(g, dt, onTop) {
  // onTop＝只畫彩帶（特效層）；否則畫其他粒子（盤面）
  const ctx = onTop ? fxCtx : boardCtx;
  for (const p of [...g.particles]) {
    if ((p.type === 'conf') !== !!onTop) continue;
    p.life += dt;
    const k = p.life / p.max;
    if (k >= 1) { g.particles.splice(g.particles.indexOf(p), 1); continue; }
    ctx.save();
    if (p.type === 'puff') {
      p.vx *= Math.exp(-dt * 7); p.vy *= Math.exp(-dt * 7);
      p.x += p.vx * dt; p.y += p.vy * dt;
      const r = p.r * (1 + Ease.outCubic(k)) * (1 - Ease.inCubic(k));
      ctx.fillStyle = COL.line; ctx.beginPath(); ctx.arc(p.x, p.y, r + 3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
    } else if (p.type === 'spark') {
      p.y += p.vy * dt; p.vy *= Math.exp(-dt * 6);
      const r = p.r * Ease.outBack(Math.min(1, k * 2.5)) * (1 - Ease.inCubic(k));
      ctx.translate(p.x, p.y); ctx.rotate(p.rot + k * 2);
      ctx.fillStyle = COL.line; star4(r * 1.25); ctx.fill();
      ctx.fillStyle = COL.gate; star4(r); ctx.fill();
    } else if (p.type === 'minus') {
      p.y += p.vy * dt; p.vy *= Math.exp(-dt * 4);
      ctx.globalAlpha = 1 - Ease.inCubic(k);
      const sc = Ease.outBack(Math.min(1, k * 3));
      ctx.translate(p.x, p.y); ctx.scale(sc, sc);
      ctx.font = `900 ${Math.round(p.r * 0.62)}px ${getComputedStyle(document.body).fontFamily}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = p.r * 0.16; ctx.strokeStyle = '#fff'; ctx.lineJoin = 'round'; ctx.strokeText('-1', 0, 0);
      ctx.fillStyle = '#e07b93'; ctx.fillText('-1', 0, 0);
    } else if (p.type === 'conf') {
      p.vy += 1500 * dt; p.vx *= Math.exp(-dt * 1.5); p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      ctx.globalAlpha = 1 - Ease.inCubic(k);
      ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.scale(1, Math.cos(p.rot * 2));
      ctx.fillStyle = COL.line; roundRect(-p.r - 2.5, -p.r * 0.6 - 2.5, p.r * 2 + 5, p.r * 1.2 + 5, 5, ctx); ctx.fill();
      ctx.fillStyle = p.color; roundRect(-p.r, -p.r * 0.6, p.r * 2, p.r * 1.2, 4, ctx); ctx.fill();
    }
    ctx.restore();
  }
}
// 快轉標示：盤面上方一顆小膠囊，Q 彈出現
function drawFast(g, dt) {
  g.fastK = g.fastK ?? 0;
  const want = g.fast && g.running ? 1 : 0;
  g.fastK += (want - g.fastK) * Math.min(1, dt * 14);
  if (g.fastK < 0.02) return;
  const sc = Ease.outBack(Math.min(1, g.fastK));
  ctx.save();
  ctx.translate(W / 2, g.top + 38); ctx.scale(sc, sc);
  ctx.fillStyle = COL.line; roundRect(-74, -24, 148, 48, 24); ctx.fill();
  ctx.fillStyle = '#fff'; roundRect(-70, -20, 140, 40, 20); ctx.fill();
  ctx.fillStyle = COL.line;
  for (const dx of [-44, -26]) { ctx.beginPath(); ctx.moveTo(dx, -10); ctx.lineTo(dx + 16, 0); ctx.lineTo(dx, 10); ctx.closePath(); ctx.fill(); }
  ctx.font = `900 24px ${getComputedStyle(document.body).fontFamily}`; ctx.textBaseline = 'middle';
  ctx.fillText('快轉', -4, 1);
  ctx.restore();
}
// 教學提示：要點的地方一圈一圈擴散，上方箭頭 Q 彈上下跳
function drawHint(g, dt) {
  g.hint.t += dt;
  const [hx, hy] = window.__sasa.where(g.hint.action);
  const cs = g.cs, t = g.hint.t;
  ctx.save();
  for (let i = 0; i < 2; i++) {
    const k = ((t + i * 0.6) % 1.2) / 1.2;
    ctx.globalAlpha = (1 - k) * 0.9;
    ctx.strokeStyle = '#fff'; ctx.lineWidth = cs * 0.16;
    ctx.beginPath(); ctx.arc(hx, hy, cs * (0.45 + Ease.outCubic(k) * 0.7), 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = COL.line; ctx.lineWidth = cs * 0.06; ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const bob = Math.abs(Math.sin(t * 4.2)) * cs * 0.35;
  const ay = hy - cs * 1.05 - bob;
  ctx.translate(hx, ay);
  ctx.beginPath(); ctx.moveTo(-cs * 0.32, -cs * 0.4); ctx.lineTo(cs * 0.32, -cs * 0.4); ctx.lineTo(cs * 0.32, -cs * 0.05);
  ctx.lineTo(cs * 0.55, -cs * 0.05); ctx.lineTo(0, cs * 0.45); ctx.lineTo(-cs * 0.55, -cs * 0.05); ctx.lineTo(-cs * 0.32, -cs * 0.05); ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.lineWidth = cs * 0.22; ctx.strokeStyle = '#fff'; ctx.stroke();
  ctx.lineWidth = cs * 0.09; ctx.strokeStyle = COL.line; ctx.stroke();
  ctx.fillStyle = COL.gate; ctx.fill();
  ctx.restore();
}
function star4(r) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, rr = i % 2 ? r * 0.38 : r; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  ctx.closePath();
}

// ---------------------------------------------------------------- 主迴圈
let lastT = performance.now();
function frame(now) {
  // 畫面出錯也要繼續跑下一幀（不然模擬會停住）
  try { frameInner(now); } catch (e) { console.error(e); }
  requestAnimationFrame(frame);
}
function frameInner(now) {
  const rawDt = Math.min(0.05, (now - lastT) / 1000) * timeScale; lastT = now;
  if (G) {
    // 頓幀：這段時間模擬、顆粒、粒子全部停住（栓的閃白照畫）
    const frozen = G.hitstop > 0;
    G.hitstop -= rawDt;
    const dt = frozen ? 0 : rawDt;
    G.appear += dt;
    G.landClock -= dt;
    for (const gt of G.gates.values()) { gt.open.step(dt); gt.press.step(dt); }
    if (G.running && G.inputOn) {
      G.acc += dt * (G.fast ? FAST : 1);
      let guard = 0;
      while (G.acc >= TICK && G.running && guard++ < 400) { G.acc -= TICK; simStep(); }
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    // 震動：快速衰減的小幅抖動（彈簧式衰減，不是線性）
    if (G.shake > 0.01) {
      const a = G.shake * G.cs * 0.07;
      ctx.translate(Math.sin(now * 0.09) * a, Math.cos(now * 0.11) * a * 0.6);
      G.shake *= Math.exp(-rawDt * 22);
    }
    drawBoard(G, now / 1000);
    drawGrains(G, dt);
    drawGates(G);
    drawPins(G, dt);
    drawQueued(G, rawDt);
    drawParticles(G, dt, false);
    fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fxCtx.clearRect(0, 0, W, H);
    drawParticles(G, dt, true);
    if (G.hint) drawHint(G, dt);
    drawFast(G, dt);
    goalFill.step(rawDt);
    $('goal-fill').style.width = `${Math.max(0, Math.min(100, goalFill.value * 100))}%`;
  }
}
requestAnimationFrame(frame);

// ---------------------------------------------------------------- HUD
const goalFill = new Spring(0, 260, 20);
const goalBump = pressBounce($('goal-now'));
const restartBump = pressBounce($('btn-restart'));
function updateHud(force) {
  if (!G) return;
  const lv = G.lv;
  $('moves').textContent = lv.moves;
  $('par').textContent = lv.par ?? '-';
  const sc = scoreOf(lv);
  $('goalbar').classList.toggle('ink', sc.ink);
  $('goalbar').classList.toggle('honey', !!G.honey);
  $('goal-now').textContent = sc.now;
  $('goal-need').textContent = sc.need;
  goalFill.target = Math.min(1, sc.now / Math.max(1, sc.need));
  if (force) goalFill.value = goalFill.target;
  const mark = $('goal-mark');
  mark.style.display = 'none';
  const sr = $('sand-rule');
  if (sc.ink) {
    sr.classList.remove('hidden');
    $('sand-label').textContent = '混色';
    $('sand-now').textContent = lv.mix();
    sr.classList.toggle('bad', lv.mix() > lv.maxMix);
  } else if (lv.maxSandInGoal !== null) {
    sr.classList.remove('hidden');
    $('sand-label').textContent = G.honey ? '雜沙進罐' : '雜沙進籃';
    $('sand-now').textContent = lv.count('s');
    sr.classList.toggle('bad', lv.count('s') > lv.maxSandInGoal);
  } else sr.classList.add('hidden');
  $('btn-undo').disabled = !G.history.length;
}

// ---------------------------------------------------------------- 米米
let mimiShown = false;
// 每關的朋友與表情：default 平常、happy 開場／過關、worried 卡關提示
const FRIENDS = {
  mimi: { name: '米米', item: '瓜子', store: '倉庫', stage: '米米的瓜子倉庫', id: 'mimi', bg: 'art/bg_mimi.webp', wide: 'art/bg_mimi_wide.webp', default: 'art/mimi_default.webp', happy: 'art/mimi_happy.webp', worried: 'art/mimi_worried.webp' },
  gaga: { name: '嘎嘎', item: '瓜子', store: '倉庫', stage: '嘎嘎的號外印刷', id: 'gaga', bg: 'art/bg_gaga.webp', wide: 'art/bg_gaga_wide.webp', default: 'art/gaga_default.webp', happy: 'art/gaga_happy.webp', worried: 'art/gaga_worried.webp' },
  hulu: { name: '呼嚕', item: '蜂蜜', store: '蜜罐', stage: '呼嚕的冬天小窩', id: 'hulu', bg: 'art/bg_hulu.webp', wide: 'art/bg_hulu_wide.webp', default: 'art/hulu_default.webp', happy: 'art/hulu_happy.webp', worried: 'art/hulu_worried.webp' },
};
const friendOf = (data) => FRIENDS[data?.friend] || FRIENDS.mimi;
for (const f of Object.values(FRIENDS)) for (const k of ['default', 'happy', 'worried', 'bg']) new Image().src = f[k];
// 每位朋友的場景背景；轉場遮住畫面時才換，玩家看不到跳圖
function setScene(f) {
  sceneNow = f;
  const bg = stage.querySelector('.bg'), src = WIDE ? f.wide : f.bg;
  if (bg.getAttribute('src') !== src) {
    bg.onerror = () => { bg.onerror = null; bg.src = f.bg; };   // 寬版背景抓不到就用直的那張
    bg.src = src;
  }
  $('viewport').style.setProperty('--scene', `url(${f.bg})`);
  setBuddy('stand', f);
  // 標題的大合照：輪到誰的房間，誰就站到沙沙旁邊
  for (const im of document.querySelectorAll('#title-cast img[data-who]')) im.classList.toggle('host', FRIENDS[im.dataset.who] === f);
}
// 寬版左邊站著的朋友：stand 平常、cheer 開心、sad 卡關。直版沒有這一塊（CSS 藏起來），舊網頁沒有這個元素就跳過
function setBuddy(pose, f = sceneNow, bounce = 0) {
  const el = $('buddy'); if (!el || !f) return;
  const src = `art/${f.id}_${pose}.webp`;
  if (el.getAttribute('src') !== src) el.src = src;
  el.alt = f.name;
  if (bounce && WIDE) bounceEl(el, bounce);
}
// 預先載入，換表情不閃
function showMimi(text, intro, face = 'default') {
  const m = $('mimi');
  $('mimi-text').textContent = text;
  const f = friendOf(G?.data);
  const img = m.querySelector('img');
  img.src = f[face] || f.default; img.alt = f.name;
  m.classList.remove('hidden');
  m.classList.toggle('intro', !!intro);
  mimiShown = true;
  setBuddy(face === 'worried' ? 'sad' : face === 'happy' ? 'cheer' : 'stand', f, 1.1);
  tween(0.38, Ease.outBack, (k) => { m.style.transform = `scale(${k})`; m.style.opacity = Math.min(1, k * 4); });
}
function hideMimi() {
  if (!mimiShown) return;
  mimiShown = false;
  setBuddy('stand');
  const m = $('mimi');
  tween(0.2, Ease.inBack, (k) => { m.style.transform = `scale(${1 - k})`; }).then(() => { if (!mimiShown) m.classList.add('hidden'); });
}
function firstTimeControl(index) {
  const kindOf = (l) => new Set(l.solution.map((a) => a.split(' ')[0]));
  const now = kindOf(LEVELS[index]);
  const before = new Set(LEVELS.slice(0, index).flatMap((l) => [...kindOf(l)]));
  return [...now].some((k) => !before.has(k));
}
// 對話開著時，點遊戲畫面任何地方（按鈕除外）都能翻下一句（2026-12-12 稽查：原本點下方金沙列或背景沒反應）
$('screen-game').addEventListener('pointerdown', (e) => {
  if (!G || !G.introOpen || e.target === board || e.target.closest('button')) return;
  sfx.unlock(); closeIntro();
});
function closeIntro() {
  // 朋友登場的第一關先講一句故事，點一下才換成玩法說明
  if (G.storyPending) { G.storyPending = false; sfx.play('tap'); showMimi(G.data.teach + '（點一下開始）', true, 'happy'); return; }
  G.introOpen = false; G.inputOn = true;
  if (firstTimeControl(G.index)) G.hint = { action: G.data.solution[0], t: 0 };
  sfx.play('tap');
  hideMimi();
}

// ---------------------------------------------------------------- 畫面流程
function enterLevel(index) {
  G = buildLevel(index);
  setScene(friendOf(G.data));
  $('lv-id').textContent = G.data.id;
  $('lv-title').textContent = G.data.title;
  $('panel').classList.add('hidden');
  $('screen-title').classList.add('hidden'); stage.classList.remove('titling');
  $('screen-game').classList.remove('hidden');
  updateHud(true);
  G.appear = 0;
  G.inputOn = false;
  G.introOpen = true;
  G.storyPending = !!G.data.story && !params.has('nointro');
  if (G.storyPending) showMimi(G.data.story + '（點一下繼續）', true, 'default');
  else showMimi(G.data.teach + '（點一下開始）', true, 'happy');
  if (params.has('nointro')) closeIntro();
}

function goLevel(index) {
  sfx.unlock();
  return wipe.go(() => enterLevel(index), (n) => sfx.play(n));
}

function showTitle() {
  G = null;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, board.width, board.height);
  fxCtx.setTransform(1, 0, 0, 1, 0, 0); fxCtx.clearRect(0, 0, fx.width, fx.height);
  $('screen-game').classList.add('hidden');
  $('screen-title').classList.remove('hidden'); stage.classList.add('titling');
  renderLevelGrid();
}

function unlocked(i) { return params.has('all') || i === 0 || (save[LEVELS[i - 1].id] || 0) > 0; }
function renderLevelGrid() {
  const grid = $('level-grid'); grid.innerHTML = '';
  let current = LEVELS.findIndex((l, i) => unlocked(i) && !save[l.id]);
  LEVELS.forEach((l, i) => {
    const b = document.createElement('button');
    b.className = 'lv' + (unlocked(i) ? '' : ' locked') + (i === current ? ' current' : '');
    const st = save[l.id] || 0;
    b.innerHTML = `<span>${l.id}</span><span class="st">${[0, 1, 2].map((s) => `<i class="${s < st ? 'on' : ''}"></i>`).join('')}</span>`;
    // 每段朋友的第一關掛上朋友的小頭像：一眼看出「米米篇」「嘎嘎篇」從哪裡開始
    if (i === 0 || LEVELS[i - 1].friend !== l.friend) { const f = friendOf(l); b.insertAdjacentHTML('beforeend', `<img class="lv-face" src="${f.default}" alt="${f.name}">`); b.classList.add('first'); }
    pressBounce(b);
    b.addEventListener('click', () => { if (unlocked(i)) { sfx.play('tap'); goLevel(i); } else { sfx.play('fail'); bounceEl(b, 1); } });
    grid.appendChild(b);
  });
  const startIdx = current >= 0 ? current : 0;
  // 副標跟著玩家目前進度的朋友走（米米 → 嘎嘎 …）
  setScene(friendOf(LEVELS[startIdx]));
  $('subtitle').textContent = `第一章　${friendOf(LEVELS[startIdx]).stage}`;
  $('proto-note').textContent = `試玩原型・${LEVELS[0].id}～${LEVELS[LEVELS.length - 1].id}`;
  $('btn-start').textContent = Object.keys(save).length ? '繼續' : '開始';
  $('btn-start').onclick = () => { sfx.play('tap'); goLevel(startIdx); };
}

// 按鈕
for (const id of ['btn-start', 'btn-menu', 'btn-undo', 'btn-again', 'btn-next', 'btn-mute']) pressBounce($(id));
$('btn-menu').onclick = () => { sfx.play('tap'); wipe.go(showTitle, (n) => sfx.play(n)); };
$('btn-undo').onclick = undo;
$('btn-restart').onclick = restart;
$('btn-again').onclick = () => { sfx.play('tap'); restart(); };
$('btn-next').onclick = () => {
  sfx.play('tap');
  if (G.index >= LEVELS.length - 1) wipe.go(showTitle, (n) => sfx.play(n));
  else goLevel(G.index + 1);
};
const muteBtn = $('btn-mute');
muteBtn.classList.toggle('off', sfx.muted);
muteBtn.onclick = () => { sfx.unlock(); sfx.setMuted(!sfx.muted); muteBtn.classList.toggle('off', sfx.muted); };
addEventListener('pointerdown', () => sfx.unlock(), { once: true });
addEventListener('keydown', (e) => {
  if (!G) return;
  if (e.key === 'z' || e.key === 'Z' || (e.key === 'z' && (e.metaKey || e.ctrlKey))) undo();
  else if (e.key === 'r' || e.key === 'R') restart();
  else if (G.introOpen && (e.key === ' ' || e.key === 'Enter')) closeIntro();
  else if (G.inputOn && !G.ended && /^[1-9]$/.test(e.key)) { const p = G.pins.find((q) => q.digit === e.key && q.state === 'in'); if (p) request({ type: 'pin', ref: p }); }
  else if (G.inputOn && !G.ended && /^[a-f]$/i.test(e.key)) { const gt = G.gates.get(e.key.toLowerCase()); if (gt) request({ type: 'gate', ref: gt }); }
});

// 標題：沙沙的頭輕輕呼吸、點他會開心
const titleSasa = $('title-sasa');
// 寬版的沙沙是全身照：點他也會開心、跟著呼吸
const castSasa = $('cast-sasa');
const breath = new Spring(1, 120, 6);
let breathT = 0, happyUntil = 0;
(function titleLoop(now) {
  if (!$('screen-title').classList.contains('hidden')) {
    breathT += 1 / 60;
    breath.target = 1 + Math.sin(breathT * 2.2) * 0.025;
    breath.step(1 / 60);
    const sy = breath.value;
    titleSasa.style.transform = `scale(${1 / Math.sqrt(sy)}, ${sy})`;
    if (castSasa) castSasa.style.transform = titleSasa.style.transform;
    if (happyUntil && now > happyUntil) { titleSasa.src = 'art/sasa_front.webp'; if (castSasa) castSasa.src = 'art/sasa_stand.webp'; happyUntil = 0; }
  }
  requestAnimationFrame(titleLoop);
})(0);
for (const el of [titleSasa, castSasa]) if (el) el.addEventListener('pointerdown', () => {
  sfx.unlock(); sfx.play('pop');
  titleSasa.src = 'art/sasa_happy.webp'; if (castSasa) castSasa.src = 'art/sasa_cheer.webp';
  happyUntil = performance.now() + 900;
  breath.kick(-2.5);
});

// 測試用介面（Playwright 自動試玩）
window.__sasa = {
  levels: LEVELS,
  get state() { return G && { id: G.data.id, moves: G.lv.moves, gold: G.lv.count('g'), sand: G.lv.count('s'), red: G.lv.countIn(G.lv.goalR, 'r'), blue: G.lv.countIn(G.lv.goalU, 'u'), mix: G.lv.mix(), friend: friendOf(G.data).name, running: G.running, ended: G.ended, won: G.lv.won(), stars: G.lv.stars(), inputOn: G.inputOn, intro: G.introOpen }; },
  enter: (i) => enterLevel(i),
  closeIntro: () => G && G.introOpen && closeIntro(),
  act: (a) => { const [t, k] = a.split(' '); if (t === 'pin') pullPin(G.pins.find((p) => p.digit === k && p.state === 'in')); else toggleGate(G.gates.get(k)); },
  // 回傳某個操作在螢幕上的位置（讓測試真的用滑鼠點）
  where: (a) => {
    const [t, k] = a.split(' '); const { cs, ox, oy } = G;
    if (t === 'pin') { const p = G.pins.find((q) => q.digit === k && q.state === 'in'); return [ox + (p.x1 + 1) * cs + cs * 0.05, oy + p.y * cs + cs * 0.36]; }
    const [hx, hy] = gateHandle(G, G.gates.get(k));
    return [hx, hy];
  },
  speed: (s) => { timeScale = s; },
  wipeBusy: () => wipe.busy,
  get boardX() { return G && [G.ox + G.bounds[0] * G.cs, G.ox + (G.bounds[2] + 0.6) * G.cs]; },   // 盤面左右緣（含插銷把手）
  get stageW() { return W; },   // 舞台寬：直版 720，寬版跟著螢幕變
};

showTitle();
if (params.has('level')) enterLevel(Math.max(0, LEVELS.findIndex((l) => l.id === params.get('level'))));
