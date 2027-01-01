// 沙漏紀元：開機、選模式（劇情／對電腦／連線／圖鑑）、主迴圈、鏡頭、滑鼠鍵盤觸控、結算
import { createGame, step, applyCmd, canPlace, canAfford, whyCant, get, visibleToPlayer, exploredForPlayer, foe, player, trainId, researchId, skillCd, hashState, snapshot, restore } from './sim.js';
import { expandTuning, PLAY_FACTIONS, unitId } from './data.js';
import { playerAiInit } from './ai_player.js';
import { createRenderer, loadArt } from './render.js';
import { createUI, fmt, buildCodex } from './ui.js';
import { CHAPTERS } from './campaign.js';
import { openWire, Lockstep, makeCode, cleanCode } from './net.js';
import { Sfx } from './audio.js';
import { clamp, spring } from './util.js';

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
const cv = $('#cv'), ctx = cv.getContext('2d');
const mcv = $('#mcv'), mctx = mcv.getContext('2d');
const sfx = new Sfx();
// 介面倍率：跟 style.css 的 --u 同一條公式（要一起改）。畫在畫布上的字、血條用它換算
export const uiScale = (w, h) => (w >= 861 && h >= 720 ? clamp(Math.min(h / 720, w / 1280), 1, 1.6) : 1);
// 開場的鏡頭：手機拉遠，大螢幕拉近（1080 高大約 1.4 倍），角色在大螢幕上才不會像小點
// 地形圖的倍率：等於平常鏡頭的比例（貼圖不用縮放）；手機與太大的高解析螢幕不跟，省記憶體
const groundScale = () => { const z = homeZoom() * V.dpr; return !isTouch && innerWidth >= 1000 && z > 1 && z <= 1.71 ? z : !isTouch && z > 1.71 ? 1.5 : 1; };
const homeZoom = () => { const w = innerWidth, h = innerHeight; return Math.min(w, h) < 520 ? 0.72 : w < 1000 ? 0.85 : clamp(Math.min(h / 760, w / 1280), 1, 1.7); };
const MAX_ZOOM = 2;
const isTouch = matchMedia('(pointer: coarse)').matches;
const tapWord = (t) => (isTouch ? t.replace(/右鍵點/g, '再點').replace(/按 ([QW])/g, '點「$1」按鈕') : t);

// 數值與規則的版本：改了 tuning 或規則就要換（index.html 的兩個 ?v= 也要一起換）。
// 連線對戰兩邊要一樣，不然兩台算出來的戰場會不同
const VER = '20270101';
const tuning = expandTuning(await fetch('data/tuning.json?v=' + VER).then((r) => r.json()));
const art = await loadArt();
const T = tuning.map.tile;
const W = () => (G ? G.N * T : 72 * T);

const V = { x: 0, y: 0, zoom: 1, tz: 1, ui: 1, zv: 0, w: innerWidth, h: innerHeight, dpr: 1, sel: new Set(), selAt: new Map(), hover: 0, ghost: null, box: null, pings: [] };
let G = null, R = null, ui = null, conf = null, NET = null;
let state = 'title', speed = 1, acc = 0, mode = null;
let difficulty = localStorage.getItem('rts-diff') || 'normal';
let myFaction = localStorage.getItem('rts-faction') || 'sand';
let oppFaction = localStorage.getItem('rts-opp') || 'random';
let lastAlert = null, groups = {}, goalIdx = 0, endShown = false, preview = null, previewR = null, waitT = 0;
const keys = new Set();

// ---------- 視窗 ----------
function resize() {
  V.w = innerWidth; V.h = innerHeight; V.dpr = Math.min(2, devicePixelRatio || 1); V.ui = uiScale(V.w, V.h);
  cv.width = Math.round(V.w * V.dpr); cv.height = Math.round(V.h * V.dpr);
  clampCam();
}
addEventListener('resize', () => { resize(); if (state === 'play' && isTouch) $('#rotate').hidden = !(innerHeight > innerWidth) || rotateOk; });
let rotateOk = false;
resize();

function hudH() { return state === 'play' || state === 'pause' ? ($('#hud').offsetHeight || 160) : 0; }
function clampCam() {
  const vw = V.w / V.zoom, vh = V.h / V.zoom, pad = 80;
  V.x = clamp(V.x, -pad, W() - vw + pad);
  V.y = clamp(V.y, -pad - 50 / V.zoom, W() - vh + pad + hudH() / V.zoom);
}
function centerOn(x, y) { V.x = x - V.w / V.zoom / 2; V.y = y - (V.h - hudH() * 0.6) / V.zoom / 2; clampCam(); }
// 保險：鏡頭的比例與位置一定要是正常的數字。萬一算壞了，回到目標比例、看回自己的主堡，不讓戰場整個不見
function camSane() {
  if (!(V.zoom > 0.3 && V.zoom < 2.5)) { V.tz = clamp(V.tz > 0 ? V.tz : 1, 0.55, MAX_ZOOM); V.zoom = V.tz; V.zv = 0; V.zoomAnchor = null; }
  if (!Number.isFinite(V.x) || !Number.isFinite(V.y)) {
    V.x = 0; V.y = 0;
    const tw = G && G.list.find((e) => e.type === 'tower' && e.team === G.me && !e.dead);
    if (tw) centerOn(tw.x, tw.y);
  }
}
function toWorld(sx, sy) { return [V.x + sx / V.zoom, V.y + sy / V.zoom]; }

// ---------- 開新局 ----------
// c: { mode: 'campaign'|'skirmish'|'net', chapter, faction, opp, diff, seed, side }
function newGame(c) {
  conf = c;
  let opts;
  const seed = c.seed ?? ((Math.random() * 1e9) | 0);
  if (c.mode === 'campaign') {
    const ch = CHAPTERS.find((x) => x.id === c.chapter);
    opts = { ...ch.config(c.diff), seed };
    G = createGame(tuning, { ...opts, revealAll: params.has('reveal') });
    G.mission = ch;
    if (ch.setup) ch.setup(G);
  } else if (c.mode === 'skirmish') {
    const opp = c.opp === 'random' ? PLAY_FACTIONS.filter((f) => f !== c.faction)[(Math.random() * 3) | 0] : c.opp;
    c.oppPicked = opp;
    G = createGame(tuning, { layout: 'twin', mode: 'skirmish', seed, me: 0, revealAll: params.has('reveal'), players: [{ faction: c.faction, ctrl: 'human' }, { faction: opp, ctrl: 'ai', diff: c.diff, name: '電腦' }] });
  } else {
    G = createGame(tuning, { layout: 'twin', mode: 'net', seed, me: c.side, players: c.factions.map((f, i) => ({ faction: f, ctrl: 'human', name: i === c.side ? '你' : '朋友' })) });
  }
  R = createRenderer(G, art, groundScale());
  app.G = G; app.R = R;
  if (!ui) ui = createUI(app);
  ui.bind(G, R);
  V.sel.clear(); V.selAt.clear(); V.pings = []; mode = null; groups = {}; goalIdx = 0; endShown = false; lastAlert = null; acc = 0; acted = false;
  V.zoom = V.tz = homeZoom();
  const tw = G.list.find((e) => e.type === 'tower' && e.team === G.me);
  if (tw) centerOn(tw.x + 60 * (tw.x < W() / 2 ? 1 : -1), tw.y - 20);
  setGoalMin(false);
  showGoal();
  // 手機畫面小：對戰的目標就那一句，看 7 秒就自己收成一小條（教學任務要照著做，不收）
  clearTimeout(goalMinT);
  if (!goals() && Math.min(innerWidth, innerHeight) < 520) goalMinT = setTimeout(() => { if (G && !goals() && state === 'play') setGoalMin(true); }, 7000);
}

// 送出指令：單機直接套用；連線先排隊，等兩邊都到了才一起算
let acted = false; // 這一局玩家下過指令了嗎（重新開始、回標題前要不要先問）
function issue(c) {
  c.p = G.me; acted = true;
  if (NET && NET.ls) NET.ls.queue(c);
  else applyCmd(G, c);
}

const app = {
  tuning, G: null, R: null, isTouch,
  selectOnly(id, shift) {
    if (shift) { V.sel.delete(id); return; }
    V.sel.clear(); select(id);
    const e = get(G, id); if (e) centerOn(e.x, e.y);
  },
  cancelQueue(i) {
    const b = [...V.sel].map((id) => get(G, id)).find((e) => e && e.kind === 'building' && e.team === G.me);
    if (b) { issue({ c: 'cancel', bid: b.id, i }); sfx.play('click'); }
  },
  // 基地總覽的快捷鈕：主堡、全部工人、閒著的工人、全部隊伍、英雄
  quick(what) {
    if (!G || state !== 'play') return;
    const mine = G.list.filter((e) => !e.dead && e.team === G.me);
    if (what === 'idle') { selectIdle(); return; }
    if (what === 'hero') { selectHero(); return; }
    let pick = [];
    if (what === 'tower') pick = mine.filter((e) => e.kind === 'building' && e.type === 'tower').slice(0, 1);
    else if (what === 'workers') pick = mine.filter((e) => e.kind === 'unit' && role(e) === 'worker');
    else if (what === 'army') { pick = mine.filter((e) => e.kind === 'unit' && role(e) !== 'worker'); if (!pick.some((e) => role(e) !== 'hero')) pick = []; } // 英雄跟著隊伍一起選；只有英雄不算有隊伍
    if (!pick.length) { sfx.play('error'); ui.toast(what === 'army' ? '還沒有小兵：先蓋營房' : what === 'workers' ? '沒有工人：到主堡訓練' : '找不到', 'warn', 'think'); return; }
    V.sel.clear(); for (const e of pick) select(e.id);
    // 都不在畫面上才把鏡頭帶過去
    if (!pick.some((e) => onScreen(e.x, e.y, 0))) { const cx = pick.reduce((a, e) => a + e.x, 0) / pick.length, cy = pick.reduce((a, e) => a + e.y, 0) / pick.length; const near = pick.reduce((b, e) => ((e.x - cx) ** 2 + (e.y - cy) ** 2 < (b.x - cx) ** 2 + (b.y - cy) ** 2 ? e : b)); centerOn(near.x, near.y); }
    selSound();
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
      case 'stop': issue({ c: 'stop', ids }); break;
      case 'skill': if (skillCd(G, G.me) <= 0) { issue({ c: 'skill' }); sfx.play('skill'); } break;
      case 'train': {
        const b = pickBuilding(s.id);
        if (b && b.queue.length < 5 && !whyCant(G, G.me, 'unit', trainId(G, G.me, s.id))) { issue({ c: 'train', bid: b.id, u: s.id }); sfx.play('work'); }
        else { sfx.play('error'); ui.toast(b && b.queue.length >= 5 ? '排隊最多 5 個' : '現在不能訓練', 'warn', 'think'); }
        break;
      }
      case 'research': {
        const b = [...V.sel].map((id) => get(G, id)).find((e) => e && e.kind === 'building' && e.team === G.me);
        if (b) { issue({ c: 'research', bid: b.id, r: s.id }); sfx.play('work'); } else sfx.play('error');
        break;
      }
    }
  },
};
function pickBuilding(slot) {
  const bs = [...V.sel].map((id) => get(G, id)).filter((e) => e && e.team === G.me && e.kind === 'building' && e.built >= 1 && (tuning.buildings[e.type].trains || []).includes(slot));
  bs.sort((a, b) => a.queue.length - b.queue.length);
  return bs[0];
}
function setMode(m) {
  mode = m;
  cv.classList.toggle('cmd-attack', !!m && m.type !== 'build');
  if (!m) V.ghost = null;
}
function select(id) { if (!V.sel.has(id)) { V.sel.add(id); V.selAt.set(id, G.t); } }
function selSound() {
  const ents = [...V.sel].map((id) => get(G, id)).filter(Boolean);
  if (!ents.length) return;
  if (ents.some((e) => e.kind === 'unit' && tuning.units[e.type].role === 'hero' && e.team === G.me)) sfx.play('selectHero');
  else if (foe(G, G.me, ents[0].team)) sfx.play('selectEnemy');
  else sfx.play('select');
}
const role = (e) => e.kind === 'unit' && tuning.units[e.type].role;

// ---------- 撿選：看到什麼就點到什麼 ----------
// 1. 角色優先：只要游標在角色身上、而且這一點沒有被「畫在它前面的建築」蓋住，就選角色
//    （以前建築用一個大方框判定，地圖下半部的建築還會搶在角色前面：工人站在營房旁邊怎麼點都是營房）
// 2. 建築看的是畫出來的樣子（透明的地方不算）加上它佔的地面，重疊時選畫在最前面的那棟
// 3. 最後才是資源
// 游標提示、選取圈、下方資訊卡、手機點選都走這一支，判定才會一致
function pickAt(wx, wy, ownOnly = false) {
  const units = [];
  let bld = null, bz = -Infinity, cover = -Infinity, res = null, rd = Infinity;
  for (const e of G.list) {
    if (e.dead) continue;
    if (ownOnly && e.team !== G.me) continue;
    if (e.kind === 'unit') {
      if (!visibleToPlayer(G, e)) continue;
      const s = R.getSpr(e.type, e.team); const h = s ? (s.top || s.h) : 30, w = Math.max(26, s ? Math.min(s.w, h * 1.3) : 30);
      if (wx > e.x - w * 0.5 - 4 && wx < e.x + w * 0.5 + 4 && wy > e.y - h - 2 && wy < e.y + 8) units.push([Math.abs(wx - e.x) + Math.abs(wy - (e.y - h / 2)) * 0.5, e]);
    } else if (e.kind === 'building') {
      if (!exploredForPlayer(G, e)) continue;
      const hit = R.hitBuilding(e, wx, wy);
      if (!hit) continue;
      const z = R.depthOf(e);
      if (z > bz) { bz = z; bld = e; }
      if (hit === 2 && z > cover) cover = z; // 這一點被這棟建築的實心部分蓋住
    } else if (e.kind === 'res') {
      if (!exploredForPlayer(G, e)) continue;
      const up = e.type === 'palm' ? 60 : 24;
      if (wx > e.x - 22 && wx < e.x + 22 && wy > e.y - up && wy < e.y + 20) {
        const d = Math.hypot(wx - e.x, wy - e.y);
        if (d < rd) { rd = d; res = e; }
      }
    }
  }
  // 離游標最近、而且沒被建築蓋住的角色（被蓋住的話 bld 一定有值，會選到那棟建築）
  let unit = null, ud = Infinity;
  for (const [d, e] of units) if (!(cover > R.depthOf(e)) && d < ud) { ud = d; unit = e; }
  return unit || bld || res;
}

function myUnitsSelected() { return [...V.sel].map((id) => get(G, id)).filter((e) => e && e.team === G.me && e.kind === 'unit'); }

function smartAt(wx, wy) {
  const pick = pickAt(wx, wy);
  const us = myUnitsSelected();
  if (us.length) {
    const ids = us.map((u) => u.id);
    if (pick && pick.kind !== 'res' && foe(G, G.me, pick.team)) { issue({ c: 'smart', ids, x: wx, y: wy, t: pick.id }); sfx.play('attack'); }
    else if (pick && (pick.kind === 'res' || (pick.kind === 'building' && pick.team === G.me && us.some((u) => role(u) === 'worker')))) { issue({ c: 'smart', ids, x: wx, y: wy, t: pick.id }); sfx.play(pick.kind === 'res' || pick.built < 1 ? 'work' : 'move'); }
    else { issue({ c: 'move', ids, x: wx, y: wy }); sfx.play('move'); }
    return true;
  }
  const bs = [...V.sel].map((id) => get(G, id)).filter((e) => e && e.team === G.me && e.kind === 'building' && tuning.buildings[e.type].trains);
  if (bs.length) {
    for (const b of bs) issue({ c: 'rally', bid: b.id, x: wx, y: wy, t: pick && pick.kind === 'res' ? pick.id : 0 });
    sfx.play('move');
    return true;
  }
  return false;
}

function clickSelect(wx, wy, shift, dbl) {
  const pick = pickAt(wx, wy);
  if (!pick) { if (!shift) V.sel.clear(); return; }
  if (dbl && pick.team === G.me && pick.kind === 'unit') {
    V.sel.clear();
    const vw = V.w / V.zoom, vh = V.h / V.zoom;
    for (const e of G.list) if (!e.dead && e.team === G.me && e.type === pick.type && e.x > V.x && e.x < V.x + vw && e.y > V.y && e.y < V.y + vh) select(e.id);
    selSound(); return;
  }
  if (shift && pick.team === G.me) {
    if (V.sel.has(pick.id)) V.sel.delete(pick.id);
    else { for (const id of [...V.sel]) { const e = get(G, id); if (!e || e.team !== G.me || e.kind !== pick.kind) V.sel.delete(id); } select(pick.id); }
  } else { V.sel.clear(); select(pick.id); }
  selSound();
}

function boxSelect(x0, y0, x1, y1, shift) {
  const [ax, ay] = toWorld(Math.min(x0, x1), Math.min(y0, y1));
  const [bx, by] = toWorld(Math.max(x0, x1), Math.max(y0, y1));
  const inBox = G.list.filter((e) => !e.dead && e.team === G.me && e.kind === 'unit' && e.x > ax - 6 && e.x < bx + 6 && e.y - 12 > ay - 12 && e.y - 12 < by + 6);
  if (!inBox.length) {
    const bs = G.list.filter((e) => !e.dead && e.team === G.me && e.kind === 'building' && e.x > ax && e.x < bx && e.y > ay && e.y < by);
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
const playing = () => state === 'play' || (state === 'pause' && NET);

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
    zoomAt(pinch.cx, pinch.cy, clamp(pinch.z * d / pinch.d, 0.5, MAX_ZOOM), true);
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
  // 觸控板兩指捏合：瀏覽器送來的是「帶 Ctrl 的小滾動量」，放大 5 倍才跟得上手指（一次最多算 150，按著 Ctrl 滾滑鼠才不會暴衝）
  const dy = e.ctrlKey ? clamp(e.deltaY * 5, -150, 150) : e.deltaY;
  zoomAt(e.clientX, e.clientY, clamp(V.tz * Math.pow(0.9985, dy), 0.55, MAX_ZOOM));
}, { passive: false });

// 手機：點自己人＝選；已選了自己人再點別處＝下指令；沒選自己人時點什麼就看什麼
function tap(wx, wy) {
  const pick = pickAt(wx, wy);
  if (pick && pick.team === G.me) {
    const now = performance.now();
    const dbl = now - lastClick.t < 350 && lastClick.id === pick.id;
    lastClick = { t: now, id: pick.id };
    clickSelect(wx, wy, false, dbl); return;
  }
  if (myUnitsSelected().length && smartAt(wx, wy)) return;
  if (!pick && smartAt(wx, wy)) return;
  V.sel.clear();
  if (pick) { select(pick.id); selSound(); }
}

function zoomAt(sx, sy, z, instant = false) {
  if (!(z > 0)) return;
  camSane();
  const [wx, wy] = toWorld(sx, sy);
  V.tz = z;
  if (instant) { V.zoom = z; V.x = wx - sx / z; V.y = wy - sy / z; clampCam(); }
  else V.zoomAnchor = { sx, sy, wx, wy };
}

function applyMode(wx, wy, shift) {
  if (mode.type === 'build') {
    const d = tuning.buildings[mode.b];
    const tx = Math.round(wx / T - d.w / 2), ty = Math.round(wy / T - d.h / 2);
    const why = whyCant(G, G.me, 'building', mode.b);
    if (why) { sfx.play('error'); ui.toast(why, 'warn', 'think', why, 2); return; }
    if (!canPlace(G, G.me, mode.b, tx, ty)) { sfx.play('error'); ui.toast('這裡不能蓋：要平地、看得到、不能壓到東西', 'warn', 'think', 'noplace', 2); return; }
    const workers = myUnitsSelected().filter((u) => role(u) === 'worker');
    workers.sort((a, b) => Math.hypot(a.x - wx, a.y - wy) - Math.hypot(b.x - wx, b.y - wy));
    const n = Math.max(1, Math.min(workers.length, d.w >= 3 ? 3 : 2));
    issue({ c: 'build', b: mode.b, tx, ty, ids: workers.slice(0, n).map((u) => u.id) });
    sfx.play('place');
    if (!shift) setMode(null);
  } else if (mode.type === 'amove') {
    const pick = pickAt(wx, wy);
    const ids = myUnitsSelected().map((u) => u.id);
    if (pick && pick.kind !== 'res' && foe(G, G.me, pick.team)) issue({ c: 'smart', ids, x: wx, y: wy, t: pick.id }); else issue({ c: 'move', ids, x: wx, y: wy, am: true });
    sfx.play('attack');
    if (!shift) setMode(null);
  } else if (mode.type === 'rally') {
    const pick = pickAt(wx, wy);
    for (const id of V.sel) { const b = get(G, id); if (b && b.kind === 'building' && b.team === G.me) issue({ c: 'rally', bid: b.id, x: wx, y: wy, t: pick && pick.kind === 'res' ? pick.id : 0 }); }
    sfx.play('move'); setMode(null);
  }
}

// 小地圖
let miniDrag = false;
function miniTo(e) {
  const r = mcv.getBoundingClientRect();
  return [(e.clientX - r.left) / r.width * W(), (e.clientY - r.top) / r.height * W()];
}
mcv.addEventListener('pointerdown', (e) => {
  sfx.start(); e.preventDefault();
  const [wx, wy] = miniTo(e);
  if (e.button === 2) { smartAt(wx, wy); return; }
  miniDrag = true; mcv.setPointerCapture(e.pointerId); centerOn(wx, wy);
});
mcv.addEventListener('pointermove', (e) => { if (miniDrag) { const [wx, wy] = miniTo(e); centerOn(wx, wy); } });
mcv.addEventListener('pointerup', () => { miniDrag = false; });
mcv.addEventListener('contextmenu', (e) => e.preventDefault());

// ---------- 鍵盤 ----------
addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT')) return;
  // Esc 一次關最上面那一層：圖鑑 → 暫停選單（或先問一次的卡片）→ 指令模式 → 選取；都沒有才是暫停
  if (e.key === 'Escape' && !$('#codex').hidden) { $('#codex').hidden = true; return; }
  if (state === 'story' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); storyNext(); return; }
  if (state !== 'play' && state !== 'pause') return;
  const k = e.key;
  if (k === 'Escape') { if (state === 'pause') togglePause(); else if (mode) setMode(null); else if (V.sel.size) V.sel.clear(); else togglePause(); return; }
  if (k === 'p' || k === 'P') { togglePause(); return; }
  if (state !== 'play') return;
  if (k.startsWith('Arrow')) { keys.add(k); e.preventDefault(); return; }
  if (/^[0-9]$/.test(k)) {
    if (e.ctrlKey || e.metaKey) { groups[k] = [...V.sel].filter((id) => { const x = get(G, id); return x && x.team === G.me; }); ui.toast(`編成第 ${k} 隊（${groups[k].length}）`, 'good', 'sasa', 'g' + k, 0.5); e.preventDefault(); return; }
    const g = (groups[k] || []).filter((id) => get(G, id));
    if (g.length) {
      const now = performance.now();
      if (V.lastGroup === k && now - V.lastGroupT < 400) { const e0 = get(G, g[0]); centerOn(e0.x, e0.y); }
      V.lastGroup = k; V.lastGroupT = now;
      V.sel.clear(); g.forEach(select); selSound();
    }
    return;
  }
  if (k === 'h' || k === 'H') { selectHero(); return; }
  if (k === '.') { selectIdle(); return; }
  if (k === ' ') { e.preventDefault(); if (lastAlert) centerOn(lastAlert.x, lastAlert.y); return; }
  // Ctrl／⌘ 加減是瀏覽器縮放整個網頁，遊戲不跟著動
  if (k === '+' || k === '=' || k === '-' || k === '_') {
    if (!e.ctrlKey && !e.metaKey) zoomAt(V.w / 2, V.h / 2, clamp(k === '+' || k === '=' ? V.tz * 1.15 : V.tz / 1.15, 0.55, MAX_ZOOM));
    return;
  }
  if (!e.ctrlKey && !e.metaKey && !e.altKey && ui.pressKey(k)) e.preventDefault();
});
addEventListener('keyup', (e) => keys.delete(e.key));
addEventListener('blur', () => keys.clear());

function selectHero() { const h = get(G, player(G).heroId); if (h) { V.sel.clear(); select(h.id); centerOn(h.x, h.y); selSound(); } }
let idleIdx = 0;
function selectIdle() {
  const idle = G.list.filter((e) => !e.dead && e.team === G.me && role(e) === 'worker' && !e.order);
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
  $('#b-speed').hidden = !!NET;
}
$('#b-speed').addEventListener('click', () => { speed = speed === 1 ? 1.5 : speed === 1.5 ? 2 : 1; syncButtons(); sfx.play('click'); });
$('#b-sound').addEventListener('click', () => { sfx.setMute(sfx.on); syncButtons(); });
$('#b-music').addEventListener('click', () => { sfx.setMusic(!sfx.musicOn); syncButtons(); });
$('#b-pause').addEventListener('click', togglePause);
syncButtons();

function togglePause() {
  if (state === 'play') { state = 'pause'; $('#pause').hidden = false; $('#p-net').hidden = !NET; $('#p-restart').hidden = !!NET; }
  else if (state === 'pause') { state = 'play'; $('#pause').hidden = true; $('#ask').hidden = true; askRun = null; }
}
$('#p-resume').addEventListener('click', togglePause);
// 會把這一局清掉的按鈕：玩到一半（下過指令，或開局超過 10 秒）先問一次。
// 連點兩下不會直接清掉：問的畫面剛跳出來時，「繼續這局」0.35 秒、「確定」0.6 秒內不收點擊（確定那顆先淡著，亮了才能按）
let askRun = null, askAt = 0, askT = 0;
function askFirst(title, sub, yes, run) {
  if (!acted && G.t < 10) { $('#pause').hidden = true; run(); return; }
  $('#ask-title').textContent = title; $('#ask-sub').textContent = sub; $('#ask-yes').textContent = yes;
  $('#pause').hidden = true; $('#ask').hidden = false;
  askRun = run; askAt = performance.now();
  $('#ask-yes').classList.add('arming');
  $('#ask-no').focus();
  clearTimeout(askT);
  askT = setTimeout(() => { $('#ask-yes').classList.remove('arming'); if (!$('#ask').hidden) $('#ask-no').focus(); }, 600);
}
$('#ask-no').addEventListener('click', () => { if (performance.now() - askAt < 350) return; togglePause(); });
$('#ask-yes').addEventListener('click', () => {
  if (performance.now() - askAt < 600 || !askRun) return;
  const run = askRun; askRun = null; $('#ask').hidden = true; run();
});
$('#p-restart').addEventListener('click', () => askFirst('要從頭開始嗎？', '這一局的進度會清掉。', '確定重開', () => startPlay(conf)));
$('#p-title').addEventListener('click', () => {
  const leave = () => { if (NET) { issue({ c: 'resign' }); leaveNet(); } toTitle(); };
  if (NET) askFirst('要離開對戰嗎？', '你離開以後，朋友那邊會換電腦接手你的隊伍。', '確定離開', leave);
  else askFirst('要回標題嗎？', '這一局的進度不會留下來。', '確定離開', leave);
});
$('#p-codex').addEventListener('click', () => codex.open(player(G).faction, moldPics()));

$('#rotate-ok').addEventListener('click', () => { rotateOk = true; $('#rotate').hidden = true; });
function toggleBox(on) { boxMode = on ?? !boxMode; $('#t-box').classList.toggle('on', boxMode); }
$('#t-box').addEventListener('click', () => toggleBox());
$('#t-army').addEventListener('click', () => { V.sel.clear(); for (const e of G.list) if (!e.dead && e.team === G.me && e.kind === 'unit' && role(e) !== 'worker') select(e.id); selSound(); });
$('#t-hero').addEventListener('click', selectHero);
$('#t-clear').addEventListener('click', () => { V.sel.clear(); setMode(null); });

// ---------- 任務（劇情第一章有教學） ----------
function goals() { return (G && G.mission && G.mission.goals) || null; }
function showGoal() {
  const el = $('#goal');
  const gs = goals();
  if (G && G.mission && !gs) {
    el.hidden = false; $('#goal-n').textContent = `第 ${G.mission.id} 章・${G.mission.title}`;
    $('#goal-t').textContent = G.mission.label ? G.mission.label(G) : '打倒霉霉大巢，或蓋好大沙漏守住 2 分鐘。';
    return;
  }
  if (!gs) {
    el.hidden = false; $('#goal-n').textContent = conf && conf.mode === 'net' ? '連線對戰' : '對戰電腦';
    $('#goal-t').textContent = '打倒對手的主堡就贏了；或到星砂紀蓋好大沙漏守住 2 分鐘。';
    return;
  }
  const g = gs[goalIdx];
  if (!g) { el.hidden = true; return; }
  el.hidden = false;
  $('#goal-n').textContent = `任務 ${goalIdx + 1}／${gs.length}`;
  $('#goal-t').textContent = tapWord(g.t);
}
let goalLabel = '';
function checkGoal() {
  const gs = goals();
  if (!gs) {
    if (G.mission && G.mission.label) { const l = G.mission.label(G); if (l !== goalLabel) { goalLabel = l; $('#goal-t').textContent = l; } }
    return;
  }
  const g = gs[goalIdx];
  if (!g || !g.ok(G)) return;
  if (g.say) ui.toast(g.say, 'good', 'great');
  sfx.play('goal');
  goalIdx++;
  const el = $('#goal'); el.classList.add('done'); setTimeout(() => el.classList.remove('done'), 400);
  showGoal();
}
let goalMinT = 0;
function setGoalMin(on) { $('#goal').classList.toggle('min', on); $('#goal-x').textContent = on ? '＋' : '－'; }
$('#goal-x').addEventListener('click', () => { clearTimeout(goalMinT); setGoalMin(!$('#goal').classList.contains('min')); });

// ---------- 事件 → 音效、通知（只管「我」看得到的） ----------
function onScreen(x, y, pad = 100) { return x > V.x - pad && x < V.x + V.w / V.zoom + pad && y > V.y - pad && y < V.y + V.h / V.zoom + pad; }
const heroName = () => { const P = player(G); return P.faction === 'mold' ? '' : tuning.units[unitId(P.faction, 'hero')].name; };
function handleEvents() {
  const me = G.me;
  for (const e of G.events) {
    R.onEvent(e, V.sel);
    const vis = e.x === undefined || onScreen(e.x, e.y);
    const mine = e.p === me || e.team === me;
    switch (e.type) {
      case 'hit': if (vis) sfx.play('hit', e.team === me ? 0.8 : 1); break;
      case 'shoot': if (vis) sfx.play('shoot', 0.8); break;
      case 'die':
        if (vis || e.kind === 'building') sfx.play(e.kind === 'building' ? 'collapse' : 'die');
        if (e.kind === 'building' && e.team === me) ui.toast(`${bn(e.etype, e.team)}被打壞了`, 'warn', 'cry');
        if (e.kind === 'building' && foe(G, me, e.team) && e.by === me && e.etype !== 'nest' && e.etype !== 'tower') ui.toast(`拆掉${bn(e.etype, e.team)}了`, 'good', 'great');
        break;
      case 'deposit': if (vis && mine) sfx.play('deposit', 0.6); break;
      case 'built': if (mine) { sfx.play('built'); ui.toast(`${bn(e.btype, me)}蓋好了`, 'good', 'sasa', 'b' + e.id); } break;
      case 'trained': if (mine) sfx.play('trained'); break;
      case 'research':
        if (!mine) break;
        if (e.id === 'age2' || e.id === 'age3') { sfx.play('age'); ui.toast(e.id === 'age2' ? '進入琉璃紀！重裝、快攻、防禦塔、陣營科技解鎖了' : '進入星砂紀！可以蓋大沙漏了，英雄技能也變強', 'good', 'great'); }
        else { sfx.play('research'); ui.toast(`研究完成：${tuning.research[e.id].name}`, 'good', 'sasa'); }
        break;
      case 'skill': if (vis) sfx.play('skill'); break;
      case 'wave': if (foe(G, me, e.p)) { sfx.play('horn'); ui.toast(`霉霉幫第 ${e.n} 波來了（${e.count} 隻）`, 'warn', 'blob', 'w' + e.n); V.pings.push({ x: e.x, y: e.y, t0: G.t }); lastAlert = { x: e.x, y: e.y }; } break;
      case 'waveSoon': if (foe(G, me, e.p)) ui.toast(`噹噹：霉霉幫大概 ${e.in} 秒後出發`, '', 'dang', 'ws' + e.n); break;
      case 'aiAttack': if (foe(G, me, e.p)) ui.toast(`對手帶了 ${e.n} 個小兵出發了`, 'warn', 'think', 'ai' + G.t, 8); break;
      case 'underAttack': if (e.p === me) { sfx.play('alarm'); ui.toast('我們被攻擊了（空白鍵看過去）', 'warn', 'cry', 'ua', 10); V.pings.push({ x: e.x, y: e.y, t0: G.t }); lastAlert = { x: e.x, y: e.y }; } break;
      case 'popBlocked': if (e.p === me) { sfx.play('error'); ui.toast('人口滿了，選工人蓋小窩吧', 'warn', 'think', 'pop', 8); } break;
      case 'heroDown': if (e.p === me) ui.toast(`${heroName()}累倒了，${tuning.units[unitId(player(G).faction, 'hero')].respawn} 秒後在主堡醒來`, 'warn', 'cry'); break;
      case 'heroBack': if (e.p === me) ui.toast(`${heroName()}回來了`, 'good', 'sasa'); break;
      case 'wonder': ui.toast(e.team === me ? '大沙漏開始轉動了！守住 2 分鐘' : '對手的大沙漏開始轉了！快去打壞它', e.team === me ? 'good' : 'warn', e.team === me ? 'great' : 'think'); sfx.play('age'); break;
      case 'nestRage': ui.toast('霉霉大巢生氣了，冒出一大群', 'warn', 'blob'); break;
      case 'story': ui.toast(e.text, 'good', e.face || 'sasa', e.text, 0); sfx.play('goal'); break;
      case 'defeated': if (e.p !== me && !G.over) ui.toast(`${tuning.factions[G.players[e.p].faction].name}被打倒了`, 'good', 'great'); break;
      case 'over': setTimeout(showEnd, 2200); sfx.play(e.win ? 'win' : 'lose'); break;
    }
  }
  G.events.length = 0;
}
const bn = (type, team) => { const P = G.players[team]; const f = P ? P.faction : 'sand'; return (tuning.factions[f] && tuning.factions[f].bnames && tuning.factions[f].bnames[type]) || tuning.buildings[type].name; };

// ---------- 結算 ----------
function showEnd() {
  if (endShown) return;
  endShown = true;
  const o = G.over;
  state = 'end';
  $('#pause').hidden = true; $('#ask').hidden = true; askRun = null; // 連線對戰暫停選單開著時也可能分出勝負
  $('#end').hidden = false;
  const P = player(G);
  let title, sub, next = null;
  if (conf.mode === 'campaign') {
    const ch = G.mission;
    title = o.win ? (ch.win ? ch.win[0] : '過關！') : '這一章沒守住';
    sub = o.win ? (ch.win ? ch.win[1] : '') : '沒關係，曬一曬再來一次。';
    if (o.win) {
      const best = +localStorage.getItem('rts-camp') || 0;
      if (ch.id > best) localStorage.setItem('rts-camp', ch.id);
      const n = CHAPTERS.find((c) => c.id === ch.id + 1);
      if (n && !n.locked) next = n;
      if (ch.outro) setTimeout(() => storyPlay(ch.outro, null), 50);
    }
  } else if (conf.mode === 'skirmish') {
    title = o.win ? '你贏了！' : '主堡被打倒了';
    sub = o.win ? (o.reason === 'wonder' ? '大沙漏轉完一圈。' : `打倒了${tuning.factions[conf.oppPicked].name}的主堡。`) : '換個戰術再來一次。';
  } else {
    title = o.win ? '你贏了！' : '輸了一場';
    sub = o.win ? '朋友的主堡倒了。' : '再約一場吧。';
  }
  $('#end-img').src = o.win ? 'art/sasa_great.webp' : 'art/sasa_cry.webp';
  $('#end-title').textContent = title;
  $('#end-sub').textContent = sub;
  const s = P.stats;
  $('#end-stats').innerHTML = [['時間', fmt(o.t)], ['打倒敵人', s.killed], ['訓練小兵', s.trained], ['蓋好建築', s.built], ['採集資源', s.gathered.food + s.gathered.wood + s.gathered.sand], ['失去小兵', s.lost]].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
  if (o.win && conf.mode === 'skirmish') {
    const key = 'rts-best-sk-' + conf.diff;
    const prev = +localStorage.getItem(key) || 0;
    if (!prev || o.t < prev) localStorage.setItem(key, Math.floor(o.t));
  }
  const nx = $('#e-next'); // 沒有這顆按鈕的舊頁面就跳過，後面的字才會換
  if (nx) nx.hidden = !next;
  if (nx) nx.onclick = () => { $('#end').hidden = true; startChapter(next.id); };
  $('#e-again').hidden = conf.mode === 'net' && NET && NET.side !== 0;
  $('#e-again').textContent = conf.mode === 'net' ? '再打一場' : '再玩一次';
  if (!$('#promo2').childElementCount && $('#promo').firstElementChild) $('#promo2').appendChild($('#promo').firstElementChild.cloneNode(true));
}
$('#e-again').addEventListener('click', () => {
  $('#end').hidden = true;
  if (conf.mode === 'net') { if (NET && NET.side === 0) netStart(); return; }
  if (conf.mode === 'campaign') startChapter(conf.chapter); else startPlay(conf);
});
$('#e-title').addEventListener('click', () => { $('#end').hidden = true; leaveNet(); toTitle(); });

// ---------- 標題、選單 ----------
const screens = ['title', 'setup', 'camp', 'online'];
function showScreen(id) { for (const s of screens) $('#' + s).hidden = s !== id; }
function bestText() {
  const parts = [];
  for (const [k, d] of Object.entries(tuning.ai.player)) { const b = +localStorage.getItem('rts-best-sk-' + k); if (b) parts.push(`${d.name} ${fmt(b)}`); }
  const c = +localStorage.getItem('rts-camp') || 0;
  $('#best').textContent = (c ? `劇情過到第 ${c} 章　` : '') + (parts.length ? '對電腦最快：' + parts.join('・') : '');
}
$('#m-camp').addEventListener('click', () => { sfx.start(); sfx.play('click'); renderCamp(); showScreen('camp'); });
$('#m-skirm').addEventListener('click', () => { sfx.start(); sfx.play('click'); renderSetup(); showScreen('setup'); });
$('#m-online').addEventListener('click', () => { sfx.start(); sfx.play('click'); renderOnline(); showScreen('online'); });
$('#m-codex').addEventListener('click', () => { sfx.start(); sfx.play('click'); codex.open('sand', moldPics()); });
document.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', () => { sfx.play('click'); leaveNet(); showScreen('title'); }));

const codex = buildCodex(tuning, $('#codex'));
let _moldPics = null;
function moldPics() {
  if (_moldPics) return _moldPics;
  const r = R || previewR; if (!r) return null;
  _moldPics = {}; for (const k of ['blob', 'shroom', 'golem']) _moldPics[k] = r.sp.U[k].c.toDataURL();
  return _moldPics;
}

// 陣營卡片（對電腦、連線共用）
function factionCards(el, cur, onPick, withRandom = false) {
  const list = withRandom ? PLAY_FACTIONS.concat(['random']) : PLAY_FACTIONS;
  el.innerHTML = list.map((f) => {
    if (f === 'random') return `<button type="button" class="fc ${cur === f ? 'on' : ''}" data-f="random" style="--c:#b9a58a"><img src="art/sasa_think.webp" alt=""><b>隨機</b><small>每次不一樣</small></button>`;
    const F = tuning.factions[f], h = tuning.heroes[F.hero];
    return `<button type="button" class="fc ${cur === f ? 'on' : ''}" data-f="${f}" style="--c:${F.color}"><img src="art/${h.art}.webp" alt=""><b>${F.name}</b><small>${h.name}・${F.tag}</small></button>`;
  }).join('');
  el.onclick = (ev) => { const b = ev.target.closest('.fc'); if (!b) return; sfx.play('click'); el.querySelectorAll('.fc').forEach((x) => x.classList.toggle('on', x === b)); onPick(b.dataset.f); };
}
function factionDesc(el, f) {
  if (f === 'random') { el.textContent = '電腦隨機選一個陣營。'; return; }
  const F = tuning.factions[f];
  el.innerHTML = `<b>${F.name}</b>：${F.desc}<br>英雄 <b>${tuning.heroes[F.hero].name}</b>：${tuning.heroes[F.hero].skill.name}，${tuning.heroes[F.hero].skill.desc}`;
}
function renderSetup() {
  factionCards($('#su-me'), myFaction, (f) => { myFaction = f; localStorage.setItem('rts-faction', f); factionDesc($('#su-me-d'), f); });
  factionCards($('#su-opp'), oppFaction, (f) => { oppFaction = f; localStorage.setItem('rts-opp', f); }, true);
  factionDesc($('#su-me-d'), myFaction);
  document.querySelectorAll('#setup .diff button').forEach((b) => {
    b.classList.toggle('on', b.dataset.d === difficulty); b.setAttribute('aria-checked', b.dataset.d === difficulty);
    b.onclick = () => { difficulty = b.dataset.d; localStorage.setItem('rts-diff', difficulty); renderSetup(); sfx.play('click'); };
  });
  bestText();
}
$('#su-go').addEventListener('click', () => { sfx.play('goal'); startPlay({ mode: 'skirmish', faction: myFaction, opp: oppFaction, diff: difficulty }); });

function renderCamp() {
  const cleared = +localStorage.getItem('rts-camp') || 0;
  $('#camp-list').innerHTML = CHAPTERS.map((c) => {
    const open = !c.locked && c.id <= cleared + 1;
    return `<button type="button" class="ch ${open ? '' : 'lock'} ${c.id <= cleared ? 'clear' : ''}" data-id="${c.id}" ${open ? '' : 'disabled'}><img src="art/${c.face}.webp" alt=""><div><small>第 ${c.id} 章${c.id <= cleared ? '・已過關' : ''}</small><b>${c.title}</b><p>${c.blurb}</p></div></button>`;
  }).join('');
  $('#camp-list').onclick = (ev) => { const b = ev.target.closest('.ch'); if (!b || b.disabled) return; sfx.play('goal'); startChapter(+b.dataset.id); };
}

function startChapter(id) {
  const ch = CHAPTERS.find((c) => c.id === id);
  conf = { mode: 'campaign', chapter: id, diff: ch.diff };
  showScreen(null);
  if (params.has('play')) { startPlay(conf); return; }
  storyPlay(ch.intro, () => startPlay(conf));
}

// ---------- 對話 ----------
let story = null;
function storyPlay(lines, done) {
  story = { lines, i: 0, done, prev: state };
  state = 'story'; $('#story').hidden = false; storyShow();
}
function storyShow() {
  const [img, name, text] = story.lines[story.i];
  $('#st-who').src = 'art/' + img + '.webp'; $('#st-name').textContent = name; $('#st-text').textContent = text;
  const line = $('#st-line'); line.style.animation = 'none'; void line.offsetWidth; line.style.animation = '';
  $('#st-next').textContent = story.i === story.lines.length - 1 ? (story.done ? '開始' : '好') : '下一句';
}
function storyNext() {
  if (!story) return;
  sfx.play('click'); story.i++;
  if (story.i >= story.lines.length) {
    $('#story').hidden = true;
    const d = story.done, prev = story.prev; story = null;
    if (d) d(); else state = prev === 'story' ? 'end' : prev;
  } else storyShow();
}
$('#st-next').addEventListener('click', storyNext);
$('#st-skip').addEventListener('click', () => { if (story) { story.i = story.lines.length - 1; storyNext(); } });

function startPlay(c) {
  showScreen(null);
  newGame(c);
  state = 'play';
  $('#topbar').hidden = false; $('#hud').hidden = false;
  $('#touchbar').hidden = !isTouch;
  $('#rotate').hidden = !(isTouch && innerHeight > innerWidth);
  $('#net-wait').hidden = true;
  preview = null; previewR = null;
  syncButtons();
  if (c.mode === 'skirmish') ui.toast(`對手是${tuning.factions[c.oppPicked].name}（${tuning.heroes[tuning.factions[c.oppPicked].hero].name}）。打倒它的主堡就贏了。`, '', 'dang', 'start');
  else if (c.mode === 'net') ui.toast('連線對戰開始！打倒朋友的主堡就贏了。', '', 'dang', 'start');
}
function toTitle() {
  state = 'title';
  $('#topbar').hidden = true; $('#hud').hidden = true; $('#goal').hidden = true; $('#touchbar').hidden = true; $('#net-wait').hidden = true;
  showScreen('title'); bestText();
  startPreview();
}

// 標題背景：一張全亮的地圖，工人自己在採
function startPreview() {
  preview = createGame(tuning, { difficulty: 'easy', revealAll: true, seed: 3 });
  previewR = createRenderer(preview, art);
  const ws = preview.list.filter((e) => e.type === 'sand_worker');
  const res = preview.list.filter((e) => e.kind === 'res');
  ws.forEach((w, i) => {
    const near = res.filter((r) => r.type === ['cactus', 'palm', 'dune'][i % 3]).sort((a, b) => Math.hypot(a.x - w.x, a.y - w.y) - Math.hypot(b.x - w.x, b.y - w.y))[0];
    if (near) applyCmd(preview, { c: 'smart', p: 0, ids: [w.id], x: near.x, y: near.y, t: near.id });
  });
  preview.players[1].ai.waves = false; preview.players[1].ai.scouted = true;
  V.zoom = V.tz = 1.05;
  const tw = preview.list.find((e) => e.type === 'tower');
  V.x = tw.x - V.w / V.zoom * 0.3; V.y = tw.y - V.h / V.zoom * 0.62;
  V.sel.clear(); V.pings = [];
}

// ---------- 連線對戰 ----------
function netMsg(t) { $('#net-msg').textContent = t; }
const VER_MSG = '兩邊的遊戲版本不一樣。請你和朋友都重新整理頁面，再開一次房間。';
// 測試用：?local&ver=舊 可以假裝自己是別的版本
const netVer = () => (params.has('local') && params.get('ver')) || VER;
function renderOnline() {
  factionCards($('#on-me'), myFaction, (f) => { myFaction = f; localStorage.setItem('rts-faction', f); if (NET && NET.side === 1) NET.wire.send({ t: 'hi', f, v: netVer() }); });
  $('#net-room').hidden = !NET; $('#net-join').hidden = !!NET;
  if (!NET) netMsg('');
}
function hookWire(w) {
  w.onclose = () => netLost();
  w.onmsg = (m) => {
    if (!NET || !m || typeof m !== 'object') return;
    if (m.t === 'p') { w.send({ t: 'P' }); return; }
    if (m.t === 'P') { NET.ls.rtt = performance.now() - NET.ls.pingT; return; }
    if (['in', 'h', 'resync', 'snap'].includes(m.t)) { NET.ls.onRemote(m); return; }
    if (m.t === 'ver') { netMsg(VER_MSG); return; }
    if (m.t === 'hi' && NET.side === 0 && PLAY_FACTIONS.includes(m.f)) {
      // 兩邊版本不一樣（有一邊還開著更新前的頁面）：不開打，請兩邊重新整理
      if (m.v !== netVer()) { NET.oppF = null; w.send({ t: 'ver', v: netVer() }); netMsg(VER_MSG); return; }
      const first = !NET.oppF; NET.oppF = m.f;
      if (first) { netMsg('朋友進來了，量一下網路…'); NET.ls.ping(); setTimeout(() => { if (NET && state !== 'play') netStart(); }, 1500); }
    } else if (m.t === 'start' && NET.side === 1 && Array.isArray(m.f) && m.f.every((f) => PLAY_FACTIONS.includes(f))) {
      if (m.v !== netVer()) { netMsg(VER_MSG); return; } // 房主還是舊版（舊版不會檢查），這邊擋
      beginNet(m.f, m.seed | 0, m.g | 0, m.d | 0);
    }
    else if (m.t === 'bye') netLost();
  };
}
async function hostRoom() {
  netMsg('開房間中…'); $('#net-host').disabled = true;
  for (let i = 0; i < 3 && !NET; i++) {
    const code = makeCode();
    try { const w = await openWire(code, 'host'); NET = { wire: w, side: 0, ls: new Lockstep(w, 0), code }; hookWire(w); }
    catch (e) { if (!(e && e.type === 'unavailable-id')) break; }
  }
  $('#net-host').disabled = false;
  if (!NET) { netMsg('開不了房間，請檢查網路再試一次。'); return; }
  $('#net-code').textContent = NET.code; $('#net-join').hidden = true; $('#net-room').hidden = false;
  netMsg('把房號或邀請連結傳給朋友，朋友進來就自動開打。');
}
async function joinRoom() {
  const code = cleanCode($('#net-in').value);
  if (code.length !== 4) { netMsg('房號是 4 個字。'); return; }
  netMsg('連線到房間 ' + code + '…'); $('#net-go').disabled = true;
  try { const w = await openWire(code, 'guest'); NET = { wire: w, side: 1, ls: new Lockstep(w, 1), code }; hookWire(w); w.send({ t: 'hi', f: myFaction, v: netVer() }); }
  catch { netMsg('連不上，請檢查網路再試一次。'); }
  $('#net-go').disabled = false;
  if (NET) { $('#net-code').textContent = NET.code; $('#net-join').hidden = true; $('#net-room').hidden = false; netMsg('連上了，等房主開始…'); }
}
function netStart() {
  if (!NET || NET.side !== 0 || !NET.oppF) return;
  NET.gid = (NET.gid | 0) + 1;
  const f = [myFaction, NET.oppF], seed = ((Math.random() * 0xffffff) | 0) + 1, d = NET.ls.suggestDelay();
  NET.wire.send({ t: 'start', f, seed, g: NET.gid, d, v: netVer() });
  beginNet(f, seed, NET.gid, d);
}
function beginNet(f, seed, gid, d) {
  NET.ls.reset(gid, d); NET.gid = gid;
  $('#end').hidden = true;
  startPlay({ mode: 'net', factions: f, seed, side: NET.side });
}
function leaveNet() {
  if (!NET) return;
  try { NET.wire.send({ t: 'bye' }); } catch { /* 已斷 */ }
  try { NET.wire.close(); } catch { /* 已斷 */ }
  NET = null; syncButtons();
}
function netLost() {
  if (!NET) return;
  const wasPlaying = state === 'play' || state === 'pause';
  try { NET.wire.close(); } catch { /* 已斷 */ }
  NET = null; syncButtons();
  if (wasPlaying && G && !G.over) {
    // 對方斷線：讓電腦接手對方，自己可以繼續玩完
    const other = G.players.find((P) => P.i !== G.me && P.ctrl === 'human');
    if (other) { other.ctrl = 'ai'; other.diffKey = 'normal'; playerAiInit(G, other); }
    ui.toast('朋友斷線了，換電腦接手，你可以繼續玩完。', 'warn', 'think', 'netlost', 0);
    $('#net-wait').hidden = true;
  } else if (state !== 'play') { netMsg('連線中斷了。'); renderOnline(); }
}
$('#net-host').addEventListener('click', hostRoom);
$('#net-go').addEventListener('click', joinRoom);
$('#net-in').addEventListener('keydown', (e) => { if (e.key === 'Enter') joinRoom(); });
$('#net-cancel').addEventListener('click', () => { leaveNet(); renderOnline(); });
$('#net-copy').addEventListener('click', () => { if (!NET) return; const link = location.origin + location.pathname + '#room=' + NET.code; try { navigator.clipboard.writeText(link).then(() => netMsg('已複製邀請連結，貼給朋友就好。'), () => netMsg(link)); } catch { netMsg(link); } });
function roomFromHash() { const m = /[#&]room=([A-Za-z0-9]{4})/.exec(location.hash); if (!m) return; history.replaceState(null, '', location.pathname + location.search); if (NET || state === 'play') return; renderOnline(); showScreen('online'); $('#net-in').value = m[1].toUpperCase(); setTimeout(joinRoom, 0); }
addEventListener('hashchange', roomFromHash);
addEventListener('pagehide', () => { if (NET) try { NET.wire.send({ t: 'bye' }); } catch { /* 已斷 */ } });

// 連線：每一格
function netFrame(dt) {
  const ls = NET.ls;
  acc += dt;
  let n = 0;
  while (acc >= 1 / 30 && n < 10) {
    if (ls.snap) { // 對齊：用房主的戰場
      const s = ls.snap; ls.snap = null;
      G = restore(tuning, s.s, G.me); G.events = []; app.G = G;
      R = createRenderer(G, art, groundScale()); app.R = R; ui.bind(G, R);
      ls.tick = s.k; ls.desync = false;
    }
    ls.pushLocal();
    if (!ls.ready()) break;
    step(G, 1 / 30, ls.take());
    ls.after(hashState(G));
    if (ls.needSnap && ls.side === 0) { NET.wire.send({ t: 'snap', g: ls.gid, k: ls.tick, s: snapshot(G) }); ls.needSnap = false; ls.desync = false; }
    acc -= 1 / 30; n++;
  }
  if (n === 0 && acc > 0.4) { waitT += dt; if (waitT > 0.6) $('#net-wait').hidden = false; acc = Math.min(acc, 0.5); }
  else { waitT = 0; $('#net-wait').hidden = true; }
  if (acc > 0.5) acc = 0.5;
  if (performance.now() - ls.lastRecv > 12000) netLost();
}

// ---------- 主迴圈 ----------
let last = performance.now(), miniT = 0, uiT = 0, pingT = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (state === 'title' || (!G && preview)) {
    if (preview && $('#title').hidden) {   // 標題是一整張場景圖蓋住，後面的地圖不用跑
      step(preview, dt);
      preview.events.length = 0;
      V.x += dt * 9; V.y -= dt * 4;
      if (V.x > preview.N * T - V.w / V.zoom - 40 || V.y < 40) startPreview();
      previewR.draw(ctx, V, dt);
    }
  } else if (G) {
    if (NET && (state === 'play' || state === 'pause' || state === 'end' || state === 'story')) {
      if (!G.over || G.t < G.over.t + 3) netFrame(dt);
      pingT -= dt; if (pingT <= 0 && NET) { pingT = 3; NET.ls.ping(); }
      handleEvents(); checkGoal();
    } else if (state === 'play') {
      acc += dt * speed;
      let n = 0;
      while (acc >= 1 / 30 && n < 8) { step(G, 1 / 30); acc -= 1 / 30; n++; }
      if (n === 8) acc = 0;
      handleEvents();
      checkGoal();
    }
    if (state === 'play') {
      const sp = 900 / V.zoom * dt;
      if (keys.has('ArrowLeft')) V.x -= sp; if (keys.has('ArrowRight')) V.x += sp;
      if (keys.has('ArrowUp')) V.y -= sp; if (keys.has('ArrowDown')) V.y += sp;
      if (mouse.in && mouse.type === 'mouse' && document.hasFocus() && !drag) {
        const m = 8;
        if (mouse.x < m) V.x -= sp; if (mouse.x > V.w - m) V.x += sp;
        if (mouse.y < m) V.y -= sp; if (mouse.y > V.h - m) V.y += sp;
      }
      for (const id of [...V.sel]) if (!get(G, id)) V.sel.delete(id);
      if (mouse.in && mouse.type === 'mouse') {
        const [wx, wy] = toWorld(mouse.x, mouse.y);
        const p = pickAt(wx, wy); V.hover = p ? p.id : 0;
        if (mode && mode.type === 'build') {
          const d = tuning.buildings[mode.b];
          const tx = Math.round(wx / T - d.w / 2), ty = Math.round(wy / T - d.h / 2);
          V.ghost = { type: mode.b, tx, ty, ok: canPlace(G, G.me, mode.b, tx, ty) && canAfford(G, G.me, d.cost) };
        }
      } else V.hover = 0;
      ui.updateHover(V.hover && !drag ? V.hover : 0, mouse.x, mouse.y);
      const fighting = G.list.some((e) => !e.dead && e.kind === 'unit' && foe(G, G.me, e.team) && visibleToPlayer(G, e) && role(e) !== 'worker');
      sfx.music(fighting ? 1 : 0);
    } else ui.updateHover(0);
    if (Math.abs(V.zoom - V.tz) > 0.0005) {
      const anc = V.zoomAnchor || { sx: V.w / 2, sy: V.h / 2 };
      const [wx, wy] = anc.wx !== undefined ? [anc.wx, anc.wy] : toWorld(anc.sx, anc.sy);
      [V.zoom, V.zv] = spring(V.zoom, V.zv, V.tz, 180, 26, dt);
      V.x = wx - anc.sx / V.zoom; V.y = wy - anc.sy / V.zoom;
    } else V.zoomAnchor = null;
    camSane();
    clampCam();
    R.draw(ctx, V, dt);
    miniT -= dt;
    if (miniT <= 0) { miniT = 0.15; R.drawMinimap(mctx, mcv.width, V); }
    uiT -= dt;
    if (uiT <= 0 && (state === 'play' || state === 'pause')) { uiT = 0.1; ui.update(V.sel, mode); }
  }
  requestAnimationFrame(frame);
}

// 自動測試用
window.__rts = { get G() { return G; }, V, app, sel: (ids) => { V.sel.clear(); ids.forEach(select); }, startPlay, startChapter, setSpeed: (s) => { speed = s; }, issue: (c) => issue(c), get NET() { return NET; }, get state() { return state; }, tuning };

bestText();
const pm = params.get('mode');
if (params.has('play') || pm) {
  showScreen(null);
  if (pm === 'skirmish') startPlay({ mode: 'skirmish', faction: params.get('f') || myFaction, opp: params.get('opp') || 'forest', diff: params.get('diff') || difficulty });
  else startChapter(+(params.get('ch') || 1));
} else { startPreview(); roomFromHash(); }
requestAnimationFrame(frame);
void researchId;
