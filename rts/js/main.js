// 沙漏紀元：開機、主迴圈、鏡頭、滑鼠鍵盤觸控、教學任務、結算
import { createGame, step, cmdMove, cmdStop, cmdSmart, cmdBuild, cmdTrain, cmdResearch, cmdCancel, cmdRally, cmdSkill, canPlace, canAfford, whyCant, get, visibleToPlayer, exploredForPlayer } from './sim.js';
import { createRenderer, loadArt } from './render.js';
import { createUI, fmt } from './ui.js';
import { Sfx } from './audio.js';
import { clamp, spring } from './util.js';

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
const cv = $('#cv'), ctx = cv.getContext('2d');
const mcv = $('#mcv'), mctx = mcv.getContext('2d');
const sfx = new Sfx();
const isTouch = matchMedia('(pointer: coarse)').matches;
const tapWord = (t) => (isTouch ? t.replace(/右鍵點/g, '再點').replace(/按 ([QW])/g, '點「$1」按鈕') : t);

const tuning = await fetch('data/tuning.json?v=20261220a').then((r) => r.json());
const art = await loadArt();
const T = tuning.map.tile, N = tuning.map.size, W = N * T;

const V = { x: 0, y: 0, zoom: 1, tz: 1, zv: 0, w: innerWidth, h: innerHeight, dpr: 1, sel: new Set(), selAt: new Map(), hover: 0, ghost: null, box: null, pings: [] };
let G = null, R = null, ui = null;
let state = 'title', speed = 1, acc = 0, mode = null, difficulty = localStorage.getItem('rts-diff') || 'normal';
let lastAlert = null, groups = {}, goalIdx = 0, endShown = false, preview = null, previewR = null;
const keys = new Set();

// ---------- 視窗 ----------
function resize() {
  V.w = innerWidth; V.h = innerHeight; V.dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = Math.round(V.w * V.dpr); cv.height = Math.round(V.h * V.dpr);
  clampCam();
}
addEventListener('resize', () => { resize(); if (state === 'play' && isTouch) $('#rotate').hidden = !(innerHeight > innerWidth) || rotateOk; });
let rotateOk = false;
resize();

function hudH() { return state === 'play' ? ($('#hud').offsetHeight || 160) : 0; }
function clampCam() {
  const vw = V.w / V.zoom, vh = V.h / V.zoom, pad = 80;
  V.x = clamp(V.x, -pad, W - vw + pad);
  V.y = clamp(V.y, -pad - 50 / V.zoom, W - vh + pad + hudH() / V.zoom);
}
function centerOn(x, y) { V.x = x - V.w / V.zoom / 2; V.y = y - (V.h - hudH() * 0.6) / V.zoom / 2; clampCam(); }
function toWorld(sx, sy) { return [V.x + sx / V.zoom, V.y + sy / V.zoom]; }

// ---------- 開新局 ----------
function newGame() {
  G = createGame(tuning, { difficulty, revealAll: params.has('reveal') });
  R = createRenderer(G, art);
  app.G = G; app.R = R;
  if (!ui) ui = createUI(app); else { ui.reset(); }
  V.sel.clear(); V.selAt.clear(); V.pings = []; mode = null; groups = {}; goalIdx = 0; endShown = false; lastAlert = null; acc = 0;
  V.zoom = V.tz = Math.min(innerWidth, innerHeight) < 520 ? 0.72 : innerWidth < 1000 ? 0.85 : 1;
  const tw = G.list.find((e) => e.type === 'tower' && e.team === 0);
  centerOn(tw.x + 60, tw.y - 20);
  showGoal();
}

const app = {
  tuning, G: null, R: null,
  selectOnly(id, shift) {
    if (shift) { V.sel.delete(id); return; }
    V.sel.clear(); select(id);
    const e = get(G, id); if (e) centerOn(e.x, e.y);
  },
  cancelQueue(i) {
    const b = [...V.sel].map((id) => get(G, id)).find((e) => e && e.kind === 'building');
    if (b) { cmdCancel(G, b.id, i); sfx.play('click'); }
  },
  runSlot(s) {
    if (!s) return;
    sfx.play('click');
    if (s.why && s.kind !== 'amove' && s.kind !== 'stop' && s.kind !== 'rally') { sfx.play('error'); ui.toast(s.why, 'warn', 'think', s.why, 2); return; }
    const ids = [...V.sel];
    switch (s.kind) {
      case 'build': setMode({ type: 'build', b: s.id }); break;
      case 'amove': setMode({ type: 'amove' }); break;
      case 'rally': setMode({ type: 'rally' }); break;
      case 'stop': cmdStop(G, ids); break;
      case 'skill': if (cmdSkill(G)) sfx.play('skill'); break;
      case 'train': {
        const b = pickBuilding(s.id);
        if (b && cmdTrain(G, b.id, s.id)) sfx.play('work'); else { sfx.play('error'); ui.toast(G.list.some((e) => V.sel.has(e.id) && e.queue && e.queue.length >= 5) ? '排隊最多 5 個' : '現在不能訓練', 'warn', 'think'); }
        break;
      }
      case 'research': {
        const b = [...V.sel].map((id) => get(G, id)).find((e) => e && e.kind === 'building');
        if (b && cmdResearch(G, b.id, s.id)) sfx.play('work'); else sfx.play('error');
        break;
      }
    }
  },
};
function pickBuilding(unitType) {
  const bs = [...V.sel].map((id) => get(G, id)).filter((e) => e && e.kind === 'building' && e.built >= 1 && (tuning.buildings[e.type].trains || []).includes(unitType));
  bs.sort((a, b) => a.queue.length - b.queue.length);
  return bs[0];
}
function setMode(m) {
  mode = m;
  cv.classList.toggle('cmd-attack', !!m && m.type !== 'build');
  if (!m) V.ghost = null;
}

function select(id) {
  if (!V.sel.has(id)) { V.sel.add(id); V.selAt.set(id, G.t); }
}
function selSound() {
  const ents = [...V.sel].map((id) => get(G, id)).filter(Boolean);
  if (!ents.length) return;
  if (ents.some((e) => e.type === 'hero')) sfx.play('selectHero');
  else if (ents[0].team === 1) sfx.play('selectEnemy');
  else sfx.play('select');
}

// ---------- 撿選 ----------
function pickAt(wx, wy, ownOnly = false) {
  let best = null, bd = Infinity;
  for (const e of G.list) {
    if (e.dead) continue;
    if (ownOnly && e.team !== 0) continue;
    if (e.kind === 'unit') {
      if (e.team === 1 && !visibleToPlayer(G, e)) continue;
      const s = R.unitSpr[e.type]; const h = s ? s.h : 30, w = s ? s.w : 30;
      if (wx > e.x - w * 0.5 - 4 && wx < e.x + w * 0.5 + 4 && wy > e.y - h - 2 && wy < e.y + 8) {
        const d = Math.abs(wx - e.x) + Math.abs(wy - (e.y - h / 2)) * 0.5 - 1000;
        if (d < bd) { bd = d; best = e; }
      }
    } else if (e.kind === 'building') {
      if (!exploredForPlayer(G, e)) continue;
      const up = tuning.buildings[e.type].farm ? 0 : e.h * T * 0.9;
      if (wx > e.tx * T && wx < (e.tx + e.w) * T && wy > e.ty * T - up && wy < (e.ty + e.h) * T) {
        const d = -(e.ty + e.h) * T;
        if (d < bd) { bd = d; best = e; }
      }
    } else if (e.kind === 'res') {
      if (!G.explored[e.ty * N + e.tx]) continue;
      const up = e.type === 'palm' ? 60 : 24;
      if (wx > e.x - 22 && wx < e.x + 22 && wy > e.y - up && wy < e.y + 20) {
        const d = 500 + Math.hypot(wx - e.x, wy - e.y);
        if (d < bd) { bd = d; best = e; }
      }
    }
  }
  return best;
}

function ownUnitsSelected() { return [...V.sel].map((id) => get(G, id)).filter((e) => e && e.team === 0 && e.kind === 'unit'); }

function smartAt(wx, wy) {
  const pick = pickAt(wx, wy);
  const us = ownUnitsSelected();
  if (us.length) {
    const ids = us.map((u) => u.id);
    if (pick && pick.team === 1) { cmdSmart(G, ids, wx, wy, pick.id); sfx.play('attack'); }
    else if (pick && (pick.kind === 'res' || (pick.kind === 'building' && pick.team === 0 && us.some((u) => u.type === 'worker')))) { cmdSmart(G, ids, wx, wy, pick.id); sfx.play(pick.kind === 'res' || pick.built < 1 ? 'work' : 'move'); }
    else { cmdMove(G, ids, wx, wy); sfx.play('move'); }
    return true;
  }
  const bs = [...V.sel].map((id) => get(G, id)).filter((e) => e && e.team === 0 && e.kind === 'building' && tuning.buildings[e.type].trains);
  if (bs.length) {
    for (const b of bs) cmdRally(G, b.id, wx, wy, pick && pick.kind === 'res' ? pick.id : 0);
    sfx.play('move');
    return true;
  }
  return false;
}

function clickSelect(wx, wy, shift, dbl) {
  const pick = pickAt(wx, wy);
  if (!pick) { if (!shift) V.sel.clear(); return; }
  if (dbl && pick.team === 0 && pick.kind === 'unit') {
    V.sel.clear();
    const vw = V.w / V.zoom, vh = V.h / V.zoom;
    for (const e of G.list) if (!e.dead && e.team === 0 && e.type === pick.type && e.x > V.x && e.x < V.x + vw && e.y > V.y && e.y < V.y + vh) select(e.id);
    selSound(); return;
  }
  if (shift && pick.team === 0) {
    if (V.sel.has(pick.id)) V.sel.delete(pick.id);
    else { for (const id of [...V.sel]) { const e = get(G, id); if (!e || e.team !== 0 || e.kind !== pick.kind) V.sel.delete(id); } select(pick.id); }
  } else { V.sel.clear(); select(pick.id); }
  selSound();
}

function boxSelect(x0, y0, x1, y1, shift) {
  const [ax, ay] = toWorld(Math.min(x0, x1), Math.min(y0, y1));
  const [bx, by] = toWorld(Math.max(x0, x1), Math.max(y0, y1));
  const inBox = G.list.filter((e) => !e.dead && e.team === 0 && e.kind === 'unit' && e.x > ax - 6 && e.x < bx + 6 && e.y - 12 > ay - 12 && e.y - 12 < by + 6);
  if (!inBox.length) {
    const bs = G.list.filter((e) => !e.dead && e.team === 0 && e.kind === 'building' && e.x > ax && e.x < bx && e.y > ay && e.y < by);
    if (bs.length && !shift) { V.sel.clear(); select(bs[0].id); selSound(); }
    return;
  }
  if (!shift) V.sel.clear();
  for (const e of inBox) select(e.id);
  selSound();
}

// ---------- 滑鼠與觸控 ----------
const ptrs = new Map();
let drag = null, pinch = null, mouse = { x: -1, y: -1, in: false }, lastClick = { t: 0, x: 0, y: 0 }, boxMode = false;

cv.addEventListener('contextmenu', (e) => e.preventDefault());
cv.addEventListener('pointerdown', (e) => {
  sfx.start();
  if (state !== 'play') return;
  cv.setPointerCapture(e.pointerId);
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (ptrs.size === 2) {
    const [a, b] = [...ptrs.values()];
    pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: V.tz, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
    drag = null; V.box = null; return;
  }
  const touch = e.pointerType === 'touch';
  if (e.button === 1 || (touch && !boxMode && !mode)) { drag = { k: 'pan', sx: e.clientX, sy: e.clientY, vx: V.x, vy: V.y, moved: false, touch, t0: performance.now() }; return; }
  if (e.button === 2) {
    if (mode) { setMode(null); return; }
    const [wx, wy] = toWorld(e.clientX, e.clientY);
    smartAt(wx, wy); return;
  }
  if (e.button === 0) {
    const [wx, wy] = toWorld(e.clientX, e.clientY);
    if (mode) { applyMode(wx, wy, e.shiftKey); return; }
    drag = { k: 'box', sx: e.clientX, sy: e.clientY, moved: false, shift: e.shiftKey, touch };
  }
});
cv.addEventListener('pointermove', (e) => {
  mouse = { x: e.clientX, y: e.clientY, in: true, type: e.pointerType };
  if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && ptrs.size >= 2) {
    const [a, b] = [...ptrs.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    zoomAt(pinch.cx, pinch.cy, clamp(pinch.z * d / pinch.d, 0.5, 1.5), true);
    return;
  }
  if (!drag) return;
  const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
  if (Math.hypot(dx, dy) > 7) drag.moved = true;
  if (drag.k === 'pan') { V.x = drag.vx - dx / V.zoom; V.y = drag.vy - dy / V.zoom; clampCam(); }
  else if (drag.k === 'box' && drag.moved) V.box = { x0: drag.sx, y0: drag.sy, x1: e.clientX, y1: e.clientY };
});
cv.addEventListener('pointerup', (e) => {
  ptrs.delete(e.pointerId);
  if (pinch) { if (ptrs.size < 2) pinch = null; drag = null; return; }
  if (!drag) return;
  const d = drag; drag = null;
  if (d.k === 'box' && d.moved) { boxSelect(d.sx, d.sy, e.clientX, e.clientY, d.shift); V.box = null; if (boxMode) toggleBox(false); return; }
  V.box = null;
  if (d.moved) return;
  const [wx, wy] = toWorld(e.clientX, e.clientY);
  if (d.touch) { tap(wx, wy); return; }
  const now = performance.now();
  const dbl = now - lastClick.t < 320 && Math.hypot(e.clientX - lastClick.x, e.clientY - lastClick.y) < 10;
  lastClick = { t: now, x: e.clientX, y: e.clientY };
  clickSelect(wx, wy, d.shift, dbl);
});
cv.addEventListener('pointercancel', (e) => { ptrs.delete(e.pointerId); drag = null; pinch = null; V.box = null; });
cv.addEventListener('pointerleave', () => { mouse.in = false; });
cv.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (state !== 'play') return;
  zoomAt(e.clientX, e.clientY, clamp(V.tz * Math.pow(0.9985, e.deltaY), 0.55, 1.5));
}, { passive: false });

// 手機：點自己人＝選；已選了自己人再點別處＝下指令
function tap(wx, wy) {
  const pick = pickAt(wx, wy);
  if (pick && pick.team === 0) {
    const now = performance.now();
    const dbl = now - lastClick.t < 350 && lastClick.id === pick.id;
    lastClick = { t: now, id: pick.id };
    clickSelect(wx, wy, false, dbl); return;
  }
  if (smartAt(wx, wy)) return;
  V.sel.clear();
  if (pick) { select(pick.id); selSound(); }
}

function zoomAt(sx, sy, z, instant = false) {
  const [wx, wy] = toWorld(sx, sy);
  V.tz = z;
  if (instant) { V.zoom = z; V.x = wx - sx / z; V.y = wy - sy / z; clampCam(); }
  else V.zoomAnchor = { sx, sy, wx, wy };
}

function applyMode(wx, wy, shift) {
  if (mode.type === 'build') {
    const d = tuning.buildings[mode.b];
    const tx = Math.round(wx / T - d.w / 2), ty = Math.round(wy / T - d.h / 2);
    const why = whyCant(G, 'building', mode.b);
    if (why) { sfx.play('error'); ui.toast(why, 'warn', 'think', why, 2); return; }
    if (!canPlace(G, mode.b, tx, ty)) { sfx.play('error'); ui.toast('這裡不能蓋：要平地、看得到、不能壓到東西', 'warn', 'think', 'noplace', 2); return; }
    const workers = ownUnitsSelected().filter((u) => u.type === 'worker');
    // 只派最近的一兩個去蓋，其他人繼續原本的事
    workers.sort((a, b) => Math.hypot(a.x - wx, a.y - wy) - Math.hypot(b.x - wx, b.y - wy));
    const n = Math.max(1, Math.min(workers.length, d.w >= 3 ? 3 : 2));
    if (cmdBuild(G, mode.b, tx, ty, workers.slice(0, n).map((u) => u.id))) sfx.play('place');
    if (!shift) setMode(null);
  } else if (mode.type === 'amove') {
    const pick = pickAt(wx, wy);
    const ids = ownUnitsSelected().map((u) => u.id);
    if (pick && pick.team === 1) cmdSmart(G, ids, wx, wy, pick.id); else cmdMove(G, ids, wx, wy, true);
    sfx.play('attack');
    if (!shift) setMode(null);
  } else if (mode.type === 'rally') {
    const pick = pickAt(wx, wy);
    for (const id of V.sel) { const b = get(G, id); if (b && b.kind === 'building') cmdRally(G, b.id, wx, wy, pick && pick.kind === 'res' ? pick.id : 0); }
    sfx.play('move'); setMode(null);
  }
}

// 小地圖
let miniDrag = false;
function miniTo(e) {
  const r = mcv.getBoundingClientRect();
  const wx = (e.clientX - r.left) / r.width * W, wy = (e.clientY - r.top) / r.height * W;
  return [wx, wy];
}
mcv.addEventListener('pointerdown', (e) => {
  sfx.start();
  e.preventDefault();
  const [wx, wy] = miniTo(e);
  if (e.button === 2) { smartAt(wx, wy); return; }
  miniDrag = true; mcv.setPointerCapture(e.pointerId); centerOn(wx, wy);
});
mcv.addEventListener('pointermove', (e) => { if (miniDrag) { const [wx, wy] = miniTo(e); centerOn(wx, wy); } });
mcv.addEventListener('pointerup', () => { miniDrag = false; });
mcv.addEventListener('contextmenu', (e) => e.preventDefault());

// ---------- 鍵盤 ----------
addEventListener('keydown', (e) => {
  if (state === 'story' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); storyNext(); return; }
  if (state !== 'play' && state !== 'pause') return;
  const k = e.key;
  if (k === 'Escape') { if (mode) setMode(null); else if (V.sel.size) V.sel.clear(); else togglePause(); return; }
  if (k === 'p' || k === 'P') { togglePause(); return; }
  if (state !== 'play') return;
  if (k.startsWith('Arrow')) { keys.add(k); e.preventDefault(); return; }
  if (/^[0-9]$/.test(k)) {
    if (e.ctrlKey || e.metaKey) { groups[k] = [...V.sel].filter((id) => { const x = get(G, id); return x && x.team === 0; }); ui.toast(`編成第 ${k} 隊（${groups[k].length}）`, 'good', 'sasa', 'g' + k, 0.5); e.preventDefault(); return; }
    const g = (groups[k] || []).filter((id) => get(G, id));
    if (g.length) {
      const now = performance.now();
      if (V.lastGroup === k && now - V.lastGroupT < 400) { const e0 = get(G, g[0]); centerOn(e0.x, e0.y); }
      V.lastGroup = k; V.lastGroupT = now;
      V.sel.clear(); g.forEach(select); selSound();
    }
    return;
  }
  if (k === 'h' || k === 'H') { const h = get(G, G.heroId); if (h) { V.sel.clear(); select(h.id); centerOn(h.x, h.y); selSound(); } return; }
  if (k === '.') { selectIdle(); return; }
  if (k === ' ') { e.preventDefault(); if (lastAlert) centerOn(lastAlert.x, lastAlert.y); return; }
  if (k === '+' || k === '=') { zoomAt(V.w / 2, V.h / 2, clamp(V.tz * 1.15, 0.55, 1.5)); return; }
  if (k === '-' || k === '_') { zoomAt(V.w / 2, V.h / 2, clamp(V.tz / 1.15, 0.55, 1.5)); return; }
  if (!e.ctrlKey && !e.metaKey && !e.altKey && ui.pressKey(k)) e.preventDefault();
});
addEventListener('keyup', (e) => keys.delete(e.key));
addEventListener('blur', () => keys.clear());

let idleIdx = 0;
function selectIdle() {
  const idle = G.list.filter((e) => !e.dead && e.team === 0 && e.type === 'worker' && !e.order);
  if (!idle.length) return;
  const u = idle[idleIdx++ % idle.length];
  V.sel.clear(); select(u.id); centerOn(u.x, u.y); selSound();
}
$('#c-idle').addEventListener('click', selectIdle);

// ---------- 頂列按鈕 ----------
function syncButtons() {
  $('#b-sound').classList.toggle('off', !sfx.on);
  $('#b-music').classList.toggle('off', !sfx.musicOn);
  $('#b-speed').textContent = speed + '×';
}
$('#b-speed').addEventListener('click', () => { speed = speed === 1 ? 1.5 : speed === 1.5 ? 2 : 1; syncButtons(); sfx.play('click'); });
$('#b-sound').addEventListener('click', () => { sfx.setMute(sfx.on); syncButtons(); });
$('#b-music').addEventListener('click', () => { sfx.setMusic(!sfx.musicOn); syncButtons(); });
$('#b-pause').addEventListener('click', togglePause);
syncButtons();

function togglePause() {
  if (state === 'play') { state = 'pause'; $('#pause').hidden = false; }
  else if (state === 'pause') { state = 'play'; $('#pause').hidden = true; }
}
$('#p-resume').addEventListener('click', togglePause);
$('#p-restart').addEventListener('click', () => { $('#pause').hidden = true; startPlay(); });
$('#p-title').addEventListener('click', () => { $('#pause').hidden = true; toTitle(); });

// 手機按鈕
$('#rotate-ok').addEventListener('click', () => { rotateOk = true; $('#rotate').hidden = true; });
function toggleBox(on) { boxMode = on ?? !boxMode; $('#t-box').classList.toggle('on', boxMode); }
$('#t-box').addEventListener('click', () => toggleBox());
$('#t-army').addEventListener('click', () => { V.sel.clear(); for (const e of G.list) if (!e.dead && e.team === 0 && e.kind === 'unit' && e.type !== 'worker') select(e.id); selSound(); });
$('#t-hero').addEventListener('click', () => { const h = get(G, G.heroId); if (h) { V.sel.clear(); select(h.id); centerOn(h.x, h.y); selSound(); } });
$('#t-clear').addEventListener('click', () => { V.sel.clear(); setMode(null); });

// ---------- 教學任務 ----------
const army = () => G.list.filter((e) => !e.dead && e.team === 0 && e.kind === 'unit' && e.type !== 'worker' && e.type !== 'hero').length;
const has = (type) => G.list.some((e) => !e.dead && e.team === 0 && e.type === type && e.built >= 1);
const GOALS = [
  { t: '選一個倉鼠工（米米），右鍵點仙人掌果叢採果子。', ok: () => G.list.some((e) => !e.dead && e.type === 'worker' && ((e.order && e.order.type === 'gather' && e.order.res === 'food') || e.carry.res === 'food')), say: '果子到手，大家吃得飽才有力氣。' },
  { t: '點沙漏塔，按 Q 再練 2 個倉鼠工。', ok: () => G.list.filter((e) => !e.dead && e.type === 'worker').length >= 5, say: '人多好辦事。' },
  { t: '選倉鼠工按 Q，蓋一間小窩。人口滿了就不能再練人。', ok: () => has('house'), say: '小窩好涼，晚上可以在這裡沙浴。' },
  { t: '派倉鼠工去砍棕櫚樹、挖金沙。', ok: () => G.stats.gathered.wood > 0 && G.stats.gathered.sand > 0, say: '木頭跟金沙都有了。' },
  { t: '選倉鼠工按 W，蓋一間營房。', ok: () => has('barracks'), say: '栗栗跟呱滴的親戚都來報到了。' },
  { t: '在營房練 4 個兵（刺球兵、水槍蛙），擋住霉霉幫。', ok: () => army() >= 4, say: '有大家在，我就不怕了。' },
  { t: '點沙漏塔按 W，升到琉璃紀。', ok: () => G.age >= 2, say: '琉璃紀！呼嚕的熊盾衛可以練了。' },
  { t: '帶隊伍打倒右上角的霉霉大巢；或升到星砂紀蓋大沙漏，守住 2 分鐘。', ok: () => !!G.over, say: '' },
];
function showGoal() {
  const g = GOALS[goalIdx];
  const el = $('#goal');
  if (!g) { el.hidden = true; return; }
  $('#goal-n').textContent = `任務 ${goalIdx + 1}／${GOALS.length}`;
  $('#goal-t').textContent = tapWord(g.t);
}
function checkGoal() {
  const g = GOALS[goalIdx];
  if (!g || !g.ok()) return;
  if (g.say) ui.toast(g.say, 'good', 'great');
  sfx.play('goal');
  goalIdx++;
  const el = $('#goal'); el.classList.add('done'); setTimeout(() => el.classList.remove('done'), 400);
  showGoal();
}
$('#goal-x').addEventListener('click', () => { const el = $('#goal'); el.classList.toggle('min'); $('#goal-x').textContent = el.classList.contains('min') ? '＋' : '－'; });

// ---------- 事件 → 音效、通知 ----------
function onScreen(x, y, pad = 100) { return x > V.x - pad && x < V.x + V.w / V.zoom + pad && y > V.y - pad && y < V.y + V.h / V.zoom + pad; }
function handleEvents() {
  for (const e of G.events) {
    R.onEvent(e, V.sel);
    const vis = e.x === undefined || onScreen(e.x, e.y);
    switch (e.type) {
      case 'hit': if (vis) sfx.play('hit', e.team === 0 ? 0.8 : 1); break;
      case 'shoot': if (vis) sfx.play('shoot', 0.8); break;
      case 'die': if (vis || e.kind === 'building') sfx.play(e.kind === 'building' ? 'collapse' : 'die'); if (e.kind === 'building' && e.team === 0) ui.toast(`${tuning.buildings[e.etype].name}被霉霉幫泡壞了`, 'warn', 'cry'); if (e.kind === 'building' && e.team === 1 && e.etype !== 'nest') ui.toast(`拆掉${tuning.buildings[e.etype].name}了`, 'good', 'great'); break;
      case 'deposit': if (vis) sfx.play('deposit', 0.6); break;
      case 'built': sfx.play('built'); ui.toast(`${tuning.buildings[e.btype].name}蓋好了`, 'good', 'sasa', 'b' + e.id); break;
      case 'trained': sfx.play('trained'); break;
      case 'research':
        if (e.id === 'age2' || e.id === 'age3') { sfx.play('age'); ui.toast(e.id === 'age2' ? '進入琉璃紀！熊盾衛、藍鵲突擊、沙堡塔解鎖了' : '進入星砂紀！可以蓋大沙漏了，沙沙的旋風也變大', 'good', 'great'); }
        else { sfx.play('research'); ui.toast(`研究完成：${tuning.research[e.id].name}`, 'good', 'sasa'); }
        break;
      case 'skill': sfx.play('skill'); break;
      case 'wave': sfx.play('horn'); ui.toast(`霉霉幫第 ${e.n} 波來了（${e.count} 隻）`, 'warn', 'blob', 'w' + e.n); V.pings.push({ x: e.x, y: e.y, t0: G.t }); lastAlert = { x: e.x, y: e.y }; break;
      case 'waveSoon': ui.toast(`噹噹：霉霉幫大概 ${e.in} 秒後出發`, '', 'dang', 'ws' + e.n); break;
      case 'underAttack': sfx.play('alarm'); ui.toast('沙丘鎮被攻擊了（空白鍵看過去）', 'warn', 'cry', 'ua', 10); V.pings.push({ x: e.x, y: e.y, t0: G.t }); lastAlert = { x: e.x, y: e.y }; break;
      case 'popBlocked': sfx.play('error'); ui.toast('人口滿了，選倉鼠工蓋小窩吧', 'warn', 'think', 'pop', 8); break;
      case 'heroDown': ui.toast(`沙沙累倒了，${tuning.units.hero.respawn} 秒後在沙漏塔醒來`, 'warn', 'cry'); break;
      case 'heroBack': ui.toast('沙沙回來了', 'good', 'sasa'); break;
      case 'wonder': ui.toast('大沙漏開始轉動了！守住 2 分鐘', 'good', 'great'); sfx.play('age'); break;
      case 'nestRage': ui.toast('霉霉大巢生氣了，冒出一大群', 'warn', 'blob'); break;
      case 'over': setTimeout(showEnd, 2200); sfx.play(e.win ? 'win' : 'lose'); break;
    }
  }
  G.events.length = 0;
}

// ---------- 結算 ----------
function showEnd() {
  if (endShown) return;
  endShown = true;
  const o = G.over;
  state = 'end';
  $('#end').hidden = false;
  $('#end-img').src = o.win ? 'art/sasa_great.webp' : 'art/sasa_cry.webp';
  $('#end-title').textContent = o.win ? '沙丘鎮的時間又流動了' : '沙漏塔被泡軟了';
  $('#end-sub').textContent = o.win ? (o.reason === 'wonder' ? '大沙漏轉完一圈，霧沼的濕氣散了。' : '霉霉大巢倒下，霧沼的濕氣慢慢散去。') : '沒關係，曬一曬再來一次。';
  const d = tuning.ai.difficulty[difficulty].name;
  const s = G.stats;
  $('#end-stats').innerHTML = [['難度', d], ['時間', fmt(o.t)], ['擊退霉霉幫', s.killed], ['訓練朋友', s.trained], ['蓋好建築', s.built], ['採集資源', s.gathered.food + s.gathered.wood + s.gathered.sand]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
  if (o.win) {
    const key = 'rts-best-' + difficulty;
    const prev = +localStorage.getItem(key) || 0;
    if (!prev || o.t < prev) localStorage.setItem(key, Math.floor(o.t));
  }
  if (!$('#promo2').childElementCount && $('#promo').firstElementChild) $('#promo2').appendChild($('#promo').firstElementChild.cloneNode(true));
}
$('#e-again').addEventListener('click', () => { $('#end').hidden = true; startPlay(); });
$('#e-title').addEventListener('click', () => { $('#end').hidden = true; toTitle(); });

// ---------- 標題、故事 ----------
function bestText() {
  const parts = [];
  for (const [k, d] of Object.entries(tuning.ai.difficulty)) { const b = +localStorage.getItem('rts-best-' + k); if (b) parts.push(`${d.name} ${fmt(b)}`); }
  $('#best').textContent = parts.length ? '最快守住：' + parts.join('・') : '';
}
document.querySelectorAll('.diff button').forEach((b) => {
  b.classList.toggle('on', b.dataset.d === difficulty);
  b.setAttribute('aria-checked', b.dataset.d === difficulty);
  b.addEventListener('click', () => {
    difficulty = b.dataset.d; localStorage.setItem('rts-diff', difficulty);
    document.querySelectorAll('.diff button').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b); });
    sfx.start(); sfx.play('click');
  });
});
$('#btn-start').addEventListener('click', () => { sfx.start(); sfx.play('goal'); $('#title').hidden = true; startStory(); });

const STORY = [
  ['dangdang_talk', '噹噹', '沙沙，鐘樓的分沙漏卡住了。霧沼的霉霉幫把濕氣帶過來，沙一結塊，時間就不會走。'],
  ['sasa_think', '沙沙', '難怪最近午睡一直醒不來……那我們把沙守住。'],
  ['dangdang_talk', '噹噹', '先叫米米家的倉鼠工去採果子、砍棕櫚、挖金沙。準時，是一種溫柔。'],
  ['sasa', '沙沙', '大家一起來吧。我站前面，旁邊的朋友會採得比較快。'],
];
let storyI = 0;
function startStory() {
  if (localStorage.getItem('rts-story-seen') === '1' || params.has('play')) { startPlay(); return; }
  state = 'story'; storyI = 0; $('#story').hidden = false; storyShow();
}
function storyShow() {
  const [img, name, text] = STORY[storyI];
  $('#st-who').src = 'art/' + img + '.webp'; $('#st-name').textContent = name; $('#st-text').textContent = text;
  const line = $('#st-line'); line.style.animation = 'none'; void line.offsetWidth; line.style.animation = '';
  $('#st-next').textContent = storyI === STORY.length - 1 ? '開始守護' : '下一句';
}
function storyNext() { sfx.play('click'); storyI++; if (storyI >= STORY.length) { localStorage.setItem('rts-story-seen', '1'); $('#story').hidden = true; startPlay(); } else storyShow(); }
$('#st-next').addEventListener('click', storyNext);
$('#st-skip').addEventListener('click', () => { storyI = STORY.length - 1; storyNext(); });

function startPlay() {
  newGame();
  state = 'play';
  $('#topbar').hidden = false; $('#hud').hidden = false; $('#goal').hidden = false;
  $('#touchbar').hidden = !isTouch;
  $('#rotate').hidden = !(isTouch && innerHeight > innerWidth);
  preview = null; previewR = null;
  ui.toast('守住沙漏塔。右上角的霧沼就是霉霉幫的老巢。', '', 'dang', 'start');
}
function toTitle() {
  state = 'title';
  $('#topbar').hidden = true; $('#hud').hidden = true; $('#goal').hidden = true; $('#touchbar').hidden = true;
  $('#title').hidden = false; bestText();
  startPreview();
}

// 標題背景：一張全亮的地圖，工人自己在採
function startPreview() {
  preview = createGame(tuning, { difficulty: 'easy', revealAll: true, seed: 3 });
  previewR = createRenderer(preview, art);
  const ws = preview.list.filter((e) => e.type === 'worker');
  const res = preview.list.filter((e) => e.kind === 'res');
  ws.forEach((w, i) => {
    const near = res.filter((r) => r.type === ['cactus', 'palm', 'dune'][i % 3]).sort((a, b) => Math.hypot(a.x - w.x, a.y - w.y) - Math.hypot(b.x - w.x, b.y - w.y))[0];
    if (near) cmdSmart(preview, [w.id], near.x, near.y, near.id);
  });
  preview.ai.nextWave = 1e9; preview.ai.scouted = true;
  V.zoom = V.tz = 1.05;
  const tw = preview.list.find((e) => e.type === 'tower');
  V.x = tw.x - V.w / V.zoom * 0.3; V.y = tw.y - V.h / V.zoom * 0.62;
  V.sel.clear(); V.pings = [];
}

// ---------- 主迴圈 ----------
let last = performance.now(), miniT = 0, uiT = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (state === 'title' && preview) {
    step(preview, dt);
    preview.events.length = 0;
    // 慢慢飄的鏡頭
    V.x += dt * 9; V.y -= dt * 4;
    if (V.x > W - V.w / V.zoom - 40 || V.y < 40) startPreview();
    previewR.draw(ctx, V, dt);
  } else if (G) {
    if (state === 'play') {
      acc += dt * speed;
      let n = 0;
      while (acc >= 1 / 30 && n < 8) { step(G, 1 / 30); acc -= 1 / 30; n++; }
      if (n === 8) acc = 0;
      handleEvents();
      checkGoal();
      // 鏡頭
      const sp = 900 / V.zoom * dt;
      if (keys.has('ArrowLeft')) V.x -= sp; if (keys.has('ArrowRight')) V.x += sp;
      if (keys.has('ArrowUp')) V.y -= sp; if (keys.has('ArrowDown')) V.y += sp;
      if (mouse.in && mouse.type === 'mouse' && document.hasFocus() && !drag) {
        const m = 8;
        if (mouse.x < m) V.x -= sp; if (mouse.x > V.w - m) V.x += sp;
        if (mouse.y < m) V.y -= sp; if (mouse.y > V.h - m) V.y += sp;
      }
      // 選取清掉死掉的
      for (const id of [...V.sel]) if (!get(G, id)) V.sel.delete(id);
      // 滑鼠停留
      if (mouse.in && mouse.type === 'mouse') {
        const [wx, wy] = toWorld(mouse.x, mouse.y);
        const p = pickAt(wx, wy); V.hover = p ? p.id : 0;
        if (mode && mode.type === 'build') {
          const d = tuning.buildings[mode.b];
          const tx = Math.round(wx / T - d.w / 2), ty = Math.round(wy / T - d.h / 2);
          V.ghost = { type: mode.b, tx, ty, ok: canPlace(G, mode.b, tx, ty) && canAfford(G, d.cost) };
        }
      }
      const fighting = G.list.some((e) => !e.dead && e.team === 1 && e.kind === 'unit' && e.role === 'wave' && visibleToPlayer(G, e));
      sfx.music(fighting ? 1 : 0);
    }
    // 縮放彈簧
    if (Math.abs(V.zoom - V.tz) > 0.0005) {
      const anc = V.zoomAnchor || { sx: V.w / 2, sy: V.h / 2 };
      const [wx, wy] = anc.wx !== undefined ? [anc.wx, anc.wy] : toWorld(anc.sx, anc.sy);
      [V.zoom, V.zv] = spring(V.zoom, V.zv, V.tz, 180, 26, dt);
      V.x = wx - anc.sx / V.zoom; V.y = wy - anc.sy / V.zoom;
    } else V.zoomAnchor = null;
    clampCam();
    R.draw(ctx, V, dt);
    miniT -= dt;
    if (miniT <= 0 && state !== 'title') { miniT = 0.15; R.drawMinimap(mctx, mcv.width, V); }
    uiT -= dt;
    if (uiT <= 0 && state === 'play') { uiT = 0.1; ui.update(G, V.sel, mode); }
  }
  requestAnimationFrame(frame);
}

// 自動測試用
window.__rts = { get G() { return G; }, V, app, sel: (ids) => { V.sel.clear(); ids.forEach(select); }, startPlay, setSpeed: (s) => { speed = s; } };

bestText();
if (params.has('play')) { $('#title').hidden = true; startPlay(); }
else startPreview();
requestAnimationFrame(frame);
