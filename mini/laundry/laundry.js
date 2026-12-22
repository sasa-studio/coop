// 午後雷陣雨收衣服檢定（沙沙小檢定・天氣系列第 1 件）
// 玩法：點衣服拔夾子，夾子拔光衣服飛進籃子；雲到之後開始下雨，還掛著的衣服會越來越濕。
// 三個下午難度遞增，結束開一張可分享的結果卡（1080×1350）。
import '../compat.js';
import { Ease, Spring } from '../../js/feel.js';
import { COUNTIES, countyName, myCounty, setMyCounty, rallyPoints, addRally, board, logPlay } from '../rally.js';
import { mountShare } from '../share.js';
import { drawCard } from '../card.js';
import { readDare, shareUrl, getBest, saveBest, oncePerSession, todayText, verdict } from '../quiz.js';
import { QUIZ, GRADES, gradeOf } from './grades.js';

// ───────── 關卡資料（改數值改這裡；超過 2 倍要在 PR 列出） ─────────
// t：衣服種類；p：哪一根竹竿（0 上、1 下）；g：同一個章魚夾的襪子共用編號
const ROUNDS = [
  {
    day: '週一 下午 3:12', title: '第一個下午',
    desc: '沙沙天氣台：南邊有一朵雲在長大，大概八秒後到你家。',
    cloudT: 8, wind: 0,
    items: [
      { t: 'tee', p: 0, c: '#6fa8dc' }, { t: 'towel', p: 0, c: '#f2c14e' }, { t: 'tee', p: 0, c: '#e06666' },
      { t: 'jeans', p: 1 }, { t: 'sock', p: 1, g: 1, c: '#ffffff' }, { t: 'sock', p: 1, g: 1, c: '#ffffff' },
      { t: 'shorts', p: 1, c: '#93c47d' }, { t: 'towel', p: 1, c: '#8e7cc3' }, { t: 'tee', p: 1, c: '#f6b26b' },
    ],
    lines: { start: '雲在南邊，還有一點時間。', soon: '雲快到了，手腳快一點。' },
  },
  {
    day: '週三 下午 4:05', title: '第二個下午',
    desc: '今天起風了，衣服會晃。章魚夾上掛了一整排襪子。',
    cloudT: 7.5, wind: 0.65,
    items: [
      { t: 'uniform', p: 0 }, { t: 'tee', p: 0, c: '#76a5af' }, { t: 'towel', p: 0, c: '#e06666' }, { t: 'tee', p: 0, c: '#ffd966' },
      { t: 'sock', p: 1, g: 1, c: '#444444' }, { t: 'sock', p: 1, g: 1, c: '#ffffff' }, { t: 'sock', p: 1, g: 1, c: '#6fa8dc' },
      { t: 'sock', p: 1, g: 1, c: '#444444' }, { t: 'sock', p: 1, g: 1, c: '#ffffff' }, { t: 'sock', p: 1, g: 1, c: '#6fa8dc' },
      { t: 'jeans', p: 1 }, { t: 'towel', p: 1, c: '#93c47d' }, { t: 'tee', p: 1, c: '#c27ba0' },
    ],
    lines: { start: '風很大，看準了再點。', soon: '雲到頭頂了。' },
  },
  {
    day: '週五 下午 2:48', title: '第三個下午・西北雨',
    desc: '被單今天剛洗。還有，隔壁阿伯的花襯衫被風吹到你家竹竿上了，那件別收。',
    cloudT: 7, wind: 1,
    items: [
      { t: 'sheet', p: 0, c: '#b4d7a8' }, { t: 'uniform', p: 0 }, { t: 'aloha', p: 0 },
      { t: 'sock', p: 1, g: 1, c: '#ffffff' }, { t: 'sock', p: 1, g: 1, c: '#e06666' }, { t: 'sock', p: 1, g: 1, c: '#ffffff' }, { t: 'sock', p: 1, g: 1, c: '#e06666' },
      { t: 'jeans', p: 1 }, { t: 'tee', p: 1, c: '#6fa8dc' }, { t: 'towel', p: 1, c: '#f2c14e' }, { t: 'tee', p: 1, c: '#ffffff' },
    ],
    lines: { start: '西北雨來得快，被單先收。', soon: '要下了要下了。' },
  },
];

// 每種衣服：寬、高、夾子數（點幾下）、分數權重
const KIND = {
  tee: { w: 78, h: 78, hp: 1, wt: 1 },
  towel: { w: 50, h: 92, hp: 1, wt: 1 },
  shorts: { w: 58, h: 52, hp: 1, wt: 1 },
  sock: { w: 22, h: 44, hp: 1, wt: 0.5 },
  jeans: { w: 62, h: 118, hp: 2, wt: 1.5 },
  uniform: { w: 82, h: 92, hp: 2, wt: 2 },
  sheet: { w: 150, h: 150, hp: 4, wt: 2.5 },
  aloha: { w: 78, h: 80, hp: 1, wt: 0 },
};
const RAIN_RAMP = 1.0;   // 雨從開始到最大要幾秒
const WET_RATE = 0.45;   // 最大雨量時每秒變濕多少（1＝全濕）
const RAIN_END = 4.4;    // 下雨後幾秒結束這一回合

// ───────── 畫面 ─────────
const W = 400, H = 720;
const POLES = [150, 322];
const BASKET = { x: 236, y: 640 };
const INK = '#3b2a20';
const cv = document.getElementById('cv');
const ctx = cv.getContext('2d');
let view = { s: 1, ox: 0, oy: 0, dpr: 1 };
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const cw = innerWidth, ch = innerHeight;
  cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
  const s = Math.min(cw / W, ch / H);
  view = { s, ox: (cw - W * s) / 2, oy: (ch - H * s) / 2, dpr };
}
addEventListener('resize', resize); resize();

const imgs = {};
for (const n of ['hi2', 'wow2', 'cry2', 'great2', 'congrats2', 'think2', 'huh2']) {
  const im = new Image(); im.src = `../art/sasa_${n}.webp`; imgs[n] = im;
}

// ───────── 聲音（WebAudio 現場合成，不用音檔） ─────────
let ac = null, rainGain = null;
function audio() {
  if (!ac) {
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; }
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
function noiseBuf(sec) {
  const b = ac.createBuffer(1, ac.sampleRate * sec, ac.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}
function sfxPop(pitch = 1) {
  const a = audio(); if (!a) return;
  const o = a.createOscillator(), g = a.createGain();
  o.type = 'triangle';
  o.frequency.setValueAtTime(520 * pitch, a.currentTime);
  o.frequency.exponentialRampToValueAtTime(900 * pitch, a.currentTime + 0.06);
  g.gain.setValueAtTime(0.18, a.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 0.12);
  o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + 0.13);
}
function sfxThunder() {
  const a = audio(); if (!a) return;
  const s = a.createBufferSource(); s.buffer = noiseBuf(2.2);
  const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 180;
  const g = a.createGain();
  g.gain.setValueAtTime(0.001, a.currentTime);
  g.gain.exponentialRampToValueAtTime(0.9, a.currentTime + 0.08);
  g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 2.1);
  s.connect(f).connect(g).connect(a.destination); s.start();
}
function rainStart() {
  const a = audio(); if (!a) return;
  const s = a.createBufferSource(); s.buffer = noiseBuf(2); s.loop = true;
  const f = a.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1400;
  rainGain = a.createGain(); rainGain.gain.setValueAtTime(0.001, a.currentTime);
  rainGain.gain.exponentialRampToValueAtTime(0.22, a.currentTime + RAIN_RAMP);
  s.connect(f).connect(rainGain).connect(a.destination); s.start();
  rainGain._src = s;
}
function rainStop() {
  if (!rainGain || !ac) return;
  rainGain.gain.setTargetAtTime(0.0001, ac.currentTime, 0.2);
  const s = rainGain._src; setTimeout(() => { try { s.stop(); } catch { /* 已停 */ } }, 900);
  rainGain = null;
}
const buzz = (ms) => { try { navigator.vibrate && navigator.vibrate(ms); } catch { /* 不支援 */ } };

// ───────── 遊戲狀態 ─────────
const G = {
  scene: 'title', round: 0, t: 0, rainT: -1, items: [], results: [],
  bubble: { text: '', t: 0, face: 'hi2' }, basketSq: new Spring(1, 500, 14), flash: 0,
  pins: [], drops: [], ended: false, endT: 0, cloudX: -420,
};
window.__laundry = G; // 給自動試玩測試讀狀態（測試也用 G.showResult 直接開結果頁）

function layout(def) {
  const items = [];
  for (const pi of [0, 1]) {
    const row = def.items.filter((d) => d.p === pi);
    // 同一個章魚夾的襪子算一個位置
    const slots = [];
    for (const d of row) {
      if (d.t === 'sock' && slots.length && slots[slots.length - 1].sock === d.g) slots[slots.length - 1].list.push(d);
      else slots.push({ sock: d.t === 'sock' ? d.g : null, list: [d] });
    }
    const widths = slots.map((s) => (s.sock ? Math.max(70, s.list.length * 24) : KIND[s.list[0].t].w));
    const gap = (360 - widths.reduce((a, b) => a + b, 0)) / (slots.length + 1);
    let x = 20 + gap;
    slots.forEach((s, si) => {
      const sw = widths[si];
      if (s.sock) {
        const n = s.list.length;
        s.list.forEach((d, k) => {
          items.push(mkItem(d, x + sw / 2 + (k - (n - 1) / 2) * 24, POLES[pi] + 36, `${pi}-${si}`, x + sw / 2));
        });
      } else items.push(mkItem(s.list[0], x + sw / 2, POLES[pi], null, 0));
      x += sw + gap;
    });
  }
  return items;
}
function mkItem(d, x, y, ring, ringX) {
  const k = KIND[d.t];
  return {
    t: d.t, c: d.c || '#ffffff', x, y, w: k.w, h: k.h, hp: k.hp, maxHp: k.hp, wt: k.wt,
    neighbor: d.t === 'aloha', wet: 0, state: 'hang', swing: new Spring(0, 60, 3.2),
    jig: new Spring(0, 520, 13), phase: Math.random() * 6.28, ring, ringX, fly: null, dryAtPick: 1,
  };
}

function startRound(i) {
  const def = ROUNDS[i];
  Object.assign(G, { doneRain: undefined, doneAt: 0, round: i, t: 0, rainT: -1, items: layout(def), ended: false, endT: 0, flash: 0, pins: [], drops: [], cloudX: -420 });
  G.scene = 'play';
  say(def.lines.start, 'hi2');
}
function say(text, face = 'hi2') { G.bubble = { text, t: 0, face }; }

// ───────── 輸入 ─────────
function toWorld(ev) {
  const r = cv.getBoundingClientRect();
  return { x: (ev.clientX - r.left - view.ox) / view.s, y: (ev.clientY - r.top - view.oy) / view.s };
}
function hit(it, p) {
  // 轉回衣服自己的座標（以掛點為原點，考慮擺動角度）
  const a = -(it.swing.value + it.jig.value * 0.12);
  const dx = p.x - it.x, dy = p.y - it.y;
  const lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a);
  const pad = it.t === 'sock' ? 7 : 4;
  return lx > -it.w / 2 - pad && lx < it.w / 2 + pad && ly > -pad && ly < it.h + pad;
}
cv.addEventListener('pointerdown', (ev) => {
  audio();
  if (G.scene !== 'play' || G.ended) return;
  const p = toWorld(ev);
  // 後畫的在上面，從後面找
  for (let i = G.items.length - 1; i >= 0; i--) {
    const it = G.items[i];
    if (it.state !== 'hang' || !hit(it, p)) continue;
    tapItem(it, p);
    return;
  }
});
function tapItem(it, p) {
  it.hp--;
  it.jig.kick(-28 - Math.random() * 10);
  G.pins.push({ x: p.x, y: it.y - 2, vx: (Math.random() - 0.5) * 220, vy: -260 - Math.random() * 120, r: 0, vr: (Math.random() - 0.5) * 20, life: 0.9 });
  sfxPop(it.hp > 0 ? 0.9 : 1.25); buzz(12);
  if (it.hp > 0) return;
  it.state = 'fly'; it.dryAtPick = 1 - it.wet;
  it.fly = { t: 0, x0: it.x, y0: it.y, rot0: it.swing.value };
  if (it.neighbor) say('那件是隔壁阿伯的……', 'huh2');
}

// ───────── 更新 ─────────
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  update(dt); draw();
  requestAnimationFrame(frame);
}
function update(dt) {
  G.bubble.t += dt;
  G.basketSq.step(dt);
  G.flash = Math.max(0, G.flash - dt * 2.5);
  for (const pn of G.pins) { pn.vy += 900 * dt; pn.x += pn.vx * dt; pn.y += pn.vy * dt; pn.r += pn.vr * dt; pn.life -= dt; }
  G.pins = G.pins.filter((pn) => pn.life > 0);
  if (G.scene !== 'play') { stepIdle(dt); return; }

  const def = ROUNDS[G.round];
  G.t += dt;
  // 雲從左邊飄過來，cloudT 秒時蓋住陽台
  const k = Math.min(1, G.t / def.cloudT);
  G.cloudX = -420 + Ease.inOutCubic(k) * 420;
  if (G.rainT < 0 && def.cloudT - G.t < 3.2 && !G.saidSoon) { G.saidSoon = true; say(def.lines.soon, 'wow2'); }
  if (G.rainT < 0 && G.t >= def.cloudT) {
    G.rainT = 0; G.flash = 1; sfxThunder(); rainStart(); buzz(60);
    say('下了。', 'cry2');
  }
  const rainI = G.rainT < 0 ? 0 : Math.min(1, G.rainT / RAIN_RAMP);
  if (G.rainT >= 0) G.rainT += dt;

  // 雨滴
  if (rainI > 0) {
    const n = Math.floor(rainI * 90 * dt * 10) + 1;
    for (let i = 0; i < n; i++) G.drops.push({ x: Math.random() * (W + 120) - 60, y: -20, v: 900 + Math.random() * 300 });
  }
  for (const d of G.drops) { d.y += d.v * dt; d.x -= d.v * dt * 0.12 * (0.4 + def.wind); }
  G.drops = G.drops.filter((d) => d.y < H + 20);

  for (const it of G.items) {
    const target = def.wind * 0.22 * Math.sin(G.t * 1.6 + it.phase) + def.wind * 0.08 * Math.sin(G.t * 4.3 + it.phase * 2);
    it.swing.target = it.state === 'hang' ? target * (it.t === 'sheet' ? 0.5 : 1) : 0;
    it.swing.step(dt); it.jig.step(dt);
    if (it.state === 'hang' && rainI > 0 && !G.ended) it.wet = Math.min(1, it.wet + dt * rainI * WET_RATE * (it.t === 'sheet' ? 1.15 : 1));
    if (it.state === 'fly') {
      it.fly.t += dt / 0.5;
      if (it.fly.t >= 1) {
        it.state = 'in'; G.basketSq.value = 0.78; G.basketSq.velocity = 0; sfxPop(0.7);
      }
    }
  }
  const own = G.items.filter((it) => !it.neighbor);
  const allIn = own.every((it) => it.state === 'in');
  if (!G.ended && (allIn || G.rainT >= RAIN_END)) {
    G.ended = true; G.endT = 0; G.doneAt = G.t; G.doneRain = G.rainT < 0;
    if (allIn && G.rainT < 0) say('收完了，雲還沒到。', 'great2');
    else if (allIn) say('收完了。', 'think2');
    else say('來不及了……', 'cry2');
  }
  if (G.ended) {
    G.endT += dt;
    if (G.endT > 1.6) finishRound();
  }
}
function stepIdle(dt) {
  G.t += dt;
  for (const it of G.items) { it.swing.step(dt); it.jig.step(dt); }
}

function finishRound() {
  rainStop();
  const own = G.items.filter((it) => !it.neighbor);
  let sum = 0, tot = 0, dry = 0;
  for (const it of own) {
    const d = it.state === 'hang' ? 1 - it.wet : it.dryAtPick;
    sum += d * it.wt; tot += it.wt; if (d >= 0.9) dry++;
  }
  const uni = G.items.find((it) => it.t === 'uniform');
  const nb = G.items.find((it) => it.neighbor);
  G.results.push({
    score: Math.round((sum / tot) * 100), dry, total: own.length,
    beatRain: G.doneRain === undefined ? G.rainT < 0 : G.doneRain, time: G.doneAt,
    uniWet: uni ? (uni.state === 'hang' ? uni.wet : 1 - uni.dryAtPick) > 0.4 : false,
    tookAloha: nb ? nb.state !== 'hang' : false,
  });
  G.scene = 'between';
  if (G.round + 1 < ROUNDS.length) showRound(G.round + 1);
  else showResult();
}

// ───────── 畫圖 ─────────
const lerp = (a, b, t) => a + (b - a) * t;
function mix(c1, c2, t) {
  const p = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const a = p(c1), b = p(c2);
  return `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], t))).join(',')})`;
}
function rr(x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function stroke(lw = 3) { ctx.lineWidth = lw; ctx.strokeStyle = INK; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke(); }

function draw() {
  const { s, ox, oy, dpr } = view;
  const def = ROUNDS[G.round];
  const dark = G.scene === 'play' ? Math.min(1, Math.max(0, (G.t - def.cloudT * 0.45) / (def.cloudT * 0.55))) : 0;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = mix('#9fd6f5', '#5f6b78', dark);
  ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * ox, dpr * oy);

  // 遠方樓房剪影
  ctx.fillStyle = mix('#c7e4f3', '#7d8792', dark);
  [[-420, 440, 90, 330], [-330, 490, 110, 280], [-220, 420, 70, 350], [-150, 480, 150, 290], [400, 460, 100, 310], [500, 410, 80, 360], [580, 480, 130, 290], [710, 440, 90, 330],
   [0, 470, 70, 250], [62, 430, 60, 290], [118, 500, 80, 220], [190, 450, 56, 270], [240, 490, 90, 230], [322, 420, 78, 300]]
    .forEach(([x, y, w, h]) => ctx.fillRect(x, y, w, h + 400));
  // 雲
  drawCloud(G.cloudX, dark);
  if (G.flash > 0) { ctx.fillStyle = `rgba(255,255,240,${G.flash * 0.7})`; ctx.fillRect(-200, -200, W + 400, H + 400); }

  // 鐵窗上框與兩側
  ctx.fillStyle = '#d9cbb4';
  rr(8, 96, 384, 16, 4); ctx.fill(); stroke(3);
  // 竹竿托架（從鐵窗上框垂下來）
  for (const hx of [22, 378]) {
    ctx.fillStyle = '#9aa3ad'; rr(hx - 4, 108, 8, POLES[1] - 100, 3); ctx.fill(); stroke(2.5);
  }
  // 竹竿
  for (const y of POLES) {
    ctx.fillStyle = '#c9b26b'; rr(10, y - 7, 380, 12, 6); ctx.fill(); stroke(3);
    ctx.strokeStyle = 'rgba(59,42,32,.45)'; ctx.lineWidth = 2;
    for (let x = 60; x < 390; x += 70) { ctx.beginPath(); ctx.moveTo(x, y - 6); ctx.lineTo(x, y + 4); ctx.stroke(); }
  }
  // 章魚夾的圈
  const rings = new Map();
  for (const it of G.items) if (it.ring && !rings.has(it.ring)) rings.set(it.ring, it);
  for (const [, it] of rings) {
    const py = it.y - 36;
    ctx.beginPath(); ctx.moveTo(it.ringX, py + 2); ctx.lineTo(it.ringX, py + 20); stroke(2.5);
    ctx.beginPath(); ctx.ellipse(it.ringX, py + 26, 34, 7, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#f4a7b9'; ctx.fill(); stroke(2.5);
  }
  // 衣服：掛著的與飛行中的
  for (const it of G.items) if (it.state === 'hang') drawItem(it, it.x, it.y, it.swing.value + it.jig.value * 0.12, 1);
  // 陽台牆
  ctx.fillStyle = mix('#efe0c4', '#a89c88', dark * 0.6);
  ctx.fillRect(-2000, 560, W + 4000, 600);
  ctx.beginPath(); ctx.moveTo(-2000, 560); ctx.lineTo(W + 2000, 560); stroke(3);
  ctx.strokeStyle = 'rgba(59,42,32,.22)'; ctx.lineWidth = 1.5;
  for (let y = 590; y < 1100; y += 30) { ctx.beginPath(); ctx.moveTo(-2000, y); ctx.lineTo(W + 2000, y); ctx.stroke(); }
  for (let y = 560, r = 0; y < 1100; y += 30, r++) for (let x = -2002 + (r % 2) * 22; x < W + 2000; x += 44) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 30); ctx.stroke(); }
  drawBasket();
  for (const it of G.items) if (it.state === 'fly') {
    const f = it.fly, e = Ease.outCubic(f.t);
    const x = lerp(f.x0, BASKET.x, e), y = lerp(f.y0, BASKET.y - 40, e) - Math.sin(Math.PI * f.t) * 70;
    drawItem(it, x, y, f.rot0 + f.t * 2.4, lerp(1, 0.45, e));
  }
  // 夾子飛出去
  for (const pn of G.pins) {
    ctx.save(); ctx.translate(pn.x, pn.y); ctx.rotate(pn.r);
    ctx.fillStyle = '#7fb3e0'; rr(-3, -9, 6, 18, 2); ctx.fill(); stroke(2); ctx.restore();
  }
  // 雨
  if (G.drops.length) {
    ctx.strokeStyle = 'rgba(230,240,255,.75)'; ctx.lineWidth = 2;
    ctx.beginPath();
    for (const d of G.drops) { ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + 4, d.y - 18); }
    ctx.stroke();
  }
  if (G.scene === 'play') drawHud(def);
}

function drawCloud(x, dark) {
  ctx.save(); ctx.translate(x, 0);
  ctx.fillStyle = mix('#8d96a3', '#4a525c', dark);
  const blobs = [[60, 40, 90], [170, 20, 110], [290, 50, 95], [380, 30, 80], [120, 110, 80], [250, 120, 90], [360, 110, 70]];
  ctx.beginPath();
  for (const [bx, by, r] of blobs) { ctx.moveTo(bx + r, by); ctx.arc(bx, by, r, 0, Math.PI * 2); }
  ctx.fill();
  ctx.restore();
}

function drawBasket() {
  const sq = G.basketSq.value;
  ctx.save(); ctx.translate(BASKET.x, BASKET.y); ctx.scale(1 / Math.sqrt(sq), sq);
  // 籃子裡已收的衣服露出一點
  const inCount = G.items.filter((it) => it.state === 'in').length;
  const ins = G.items.filter((it) => it.state === 'in').slice(-6);
  ins.forEach((it, i) => { ctx.fillStyle = wetColor(it.c, 1 - it.dryAtPick, it.t); rr(-62 + i * 20, -44 - (i % 2) * 6, 34, 26, 10); ctx.fill(); stroke(2.5); });
  ctx.fillStyle = '#e8574f';
  ctx.beginPath(); ctx.moveTo(-78, -34); ctx.lineTo(78, -34); ctx.lineTo(66, 34); ctx.lineTo(-66, 34); ctx.closePath(); ctx.fill(); stroke(3.5);
  ctx.fillStyle = 'rgba(59,42,32,.35)';
  for (let r = 0; r < 2; r++) for (let c = 0; c < 6; c++) { rr(-58 + c * 20 + r * 4, -18 + r * 22, 12, 9, 3); ctx.fill(); }
  ctx.restore();
  if (G.scene === 'play') {
    ctx.fillStyle = INK; ctx.font = '700 15px "Noto Sans TC",sans-serif'; ctx.textAlign = 'center';
    const own = G.items.filter((it) => !it.neighbor).length;
    ctx.fillText(`${G.items.filter((it) => it.state === 'in' && !it.neighbor).length} / ${own}`, BASKET.x, BASKET.y + 58);
  }
  return inCount;
}

function wetColor(c, wet, t) {
  const base = t === 'jeans' ? '#4f78a8' : t === 'uniform' ? '#ffffff' : t === 'aloha' ? '#d9534f' : c;
  return mix(base.length === 7 ? base : '#ffffff', '#46505c', wet * 0.55);
}

function drawItem(it, x, y, rot, sc) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(sc, sc);
  const w = it.w, h = it.h, fill = wetColor(it.c, it.wet, it.t);
  ctx.fillStyle = fill;
  switch (it.t) {
    case 'tee': {
      ctx.beginPath();
      ctx.moveTo(-w * 0.2, 4); ctx.quadraticCurveTo(0, 14, w * 0.2, 4);
      ctx.lineTo(w / 2, 14); ctx.lineTo(w / 2 - 6, 34); ctx.lineTo(w * 0.32, 30); ctx.lineTo(w * 0.32, h);
      ctx.lineTo(-w * 0.32, h); ctx.lineTo(-w * 0.32, 30); ctx.lineTo(-w / 2 + 6, 34); ctx.lineTo(-w / 2, 14); ctx.closePath();
      ctx.fill(); stroke(3); break;
    }
    case 'uniform': {
      ctx.beginPath();
      ctx.moveTo(-14, 4); ctx.lineTo(0, 22); ctx.lineTo(14, 4);
      ctx.lineTo(w / 2, 14); ctx.lineTo(w / 2 - 6, 40); ctx.lineTo(w * 0.33, 36); ctx.lineTo(w * 0.33, h);
      ctx.lineTo(-w * 0.33, h); ctx.lineTo(-w * 0.33, 36); ctx.lineTo(-w / 2 + 6, 40); ctx.lineTo(-w / 2, 14); ctx.closePath();
      ctx.fill(); stroke(3);
      ctx.beginPath(); ctx.moveTo(0, 22); ctx.lineTo(0, h); stroke(2);
      ctx.fillStyle = '#2b5fa8'; ctx.font = '700 9px "Noto Sans TC",sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('沙沙', -w * 0.18, 44);
      ctx.fillStyle = INK; [32, 52, 72].forEach((yy) => { ctx.beginPath(); ctx.arc(4, yy, 2, 0, 7); ctx.fill(); });
      break;
    }
    case 'aloha': {
      ctx.beginPath();
      ctx.moveTo(-12, 4); ctx.lineTo(0, 16); ctx.lineTo(12, 4);
      ctx.lineTo(w / 2, 12); ctx.lineTo(w / 2 - 4, 32); ctx.lineTo(w * 0.33, 30); ctx.lineTo(w * 0.33, h);
      ctx.lineTo(-w * 0.33, h); ctx.lineTo(-w * 0.33, 30); ctx.lineTo(-w / 2 + 4, 32); ctx.lineTo(-w / 2, 12); ctx.closePath();
      ctx.fill(); stroke(3);
      ctx.save(); ctx.clip();
      ctx.fillStyle = '#ffe08a';
      [[-18, 34], [10, 48], [-6, 66], [18, 72], [-20, 58], [4, 28]].forEach(([fx, fy]) => {
        for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.ellipse(fx + Math.cos(k * 1.256) * 4, fy + Math.sin(k * 1.256) * 4, 3.4, 2.2, k * 1.256, 0, 7); ctx.fill(); }
      });
      ctx.restore();
      // 衣架是別人家的（藍色木衣架）
      ctx.fillStyle = '#9c6b3f'; rr(-w * 0.42, 2, w * 0.84, 6, 3); ctx.fill(); stroke(2);
      break;
    }
    case 'towel': {
      rr(-w / 2, 4, w, h - 4, 4); ctx.fill(); stroke(3);
      ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-w / 2 + 4, h - 14); ctx.lineTo(w / 2 - 4, h - 14); ctx.stroke();
      break;
    }
    case 'shorts': {
      ctx.beginPath(); ctx.moveTo(-w / 2, 4); ctx.lineTo(w / 2, 4); ctx.lineTo(w / 2 + 3, h); ctx.lineTo(5, h); ctx.lineTo(0, h * 0.45);
      ctx.lineTo(-5, h); ctx.lineTo(-w / 2 - 3, h); ctx.closePath(); ctx.fill(); stroke(3); break;
    }
    case 'jeans': {
      ctx.beginPath(); ctx.moveTo(-w / 2, 4); ctx.lineTo(w / 2, 4); ctx.lineTo(w / 2 - 2, h); ctx.lineTo(6, h); ctx.lineTo(1, 36);
      ctx.lineTo(-4, h); ctx.lineTo(-w / 2 + 2, h); ctx.closePath(); ctx.fill(); stroke(3);
      ctx.strokeStyle = '#e8b04a'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(-w / 2 + 4, 14); ctx.lineTo(w / 2 - 4, 14); ctx.stroke(); ctx.setLineDash([]);
      break;
    }
    case 'sock': {
      ctx.beginPath(); ctx.moveTo(-w / 2, 2); ctx.lineTo(w / 2, 2); ctx.lineTo(w / 2, h - 12);
      ctx.quadraticCurveTo(w / 2, h, w / 2 - 10, h); ctx.lineTo(-w / 2 - 8, h); ctx.quadraticCurveTo(-w / 2 - 14, h - 8, -w / 2, h - 16); ctx.closePath();
      ctx.fill(); stroke(2.5);
      ctx.strokeStyle = 'rgba(59,42,32,.35)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-w / 2 + 2, 9); ctx.lineTo(w / 2 - 2, 9); ctx.stroke();
      break;
    }
    case 'sheet': {
      ctx.beginPath(); ctx.moveTo(-w / 2, 4);
      for (let i = 0; i <= 6; i++) ctx.lineTo(-w / 2 + (w / 6) * i, 4 + (i % 2) * 2);
      ctx.lineTo(w / 2, h);
      for (let i = 6; i >= 0; i--) ctx.lineTo(-w / 2 + (w / 6) * i, h + Math.sin(i * 1.3 + G.t * 2) * 4);
      ctx.closePath(); ctx.fill(); stroke(3);
      ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2;
      for (let i = 1; i < 6; i++) { ctx.beginPath(); ctx.moveTo(-w / 2 + (w / 6) * i, 12); ctx.lineTo(-w / 2 + (w / 6) * i, h - 8); ctx.stroke(); }
      break;
    }
  }
  // 濕掉的水痕
  if (it.wet > 0.25) {
    ctx.fillStyle = `rgba(40,60,90,${Math.min(0.35, it.wet * 0.35)})`;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(-w * 0.2 + i * w * 0.2, h * (0.5 + 0.15 * (i % 2)), 5, 8, 0, 0, 7); ctx.fill(); }
  }
  // 夾子（剩幾個畫幾個）
  if (it.state === 'hang' && it.t !== 'aloha') {
    const n = it.hp;
    for (let i = 0; i < n; i++) {
      const px = it.maxHp === 1 ? 0 : -w * 0.38 + (w * 0.76 * i) / (it.maxHp - 1);
      ctx.fillStyle = it.t === 'sock' ? '#f4a7b9' : '#7fb3e0';
      rr(px - 3.5, -8, 7, 18, 2.5); ctx.fill(); stroke(2);
    }
  }
  ctx.restore();
}

function drawHud(def) {
  // 上方：日期與倒數
  ctx.fillStyle = 'rgba(255,250,241,.92)'; rr(12, 14, 376, 66, 16); ctx.fill(); stroke(3);
  ctx.fillStyle = INK; ctx.textAlign = 'left'; ctx.font = '800 15px "Noto Sans TC",sans-serif';
  ctx.fillText(`${def.day}　${def.title}`, 26, 40);
  const left = Math.max(0, def.cloudT - G.t);
  ctx.font = '700 13px "Noto Sans TC",sans-serif';
  ctx.fillText(G.rainT < 0 ? `雲到陽台還有 ${left.toFixed(1)} 秒` : '下雨中：還掛著的衣服正在變濕', 26, 64);
  // 雲的進度條
  ctx.fillStyle = '#e4d6bd'; rr(250, 54, 124, 12, 6); ctx.fill();
  ctx.fillStyle = G.rainT < 0 ? '#7d8792' : '#46505c'; rr(250, 54, 124 * Math.min(1, G.t / def.cloudT), 12, 6); ctx.fill();
  rr(250, 54, 124, 12, 6); stroke(2);
  // 沙沙主播與對話框
  const b = G.bubble, pop = Ease.outBack(Math.min(1, b.t / 0.35));
  const im = imgs[b.face];
  if (im && im.complete) ctx.drawImage(im, 4, 588, 112, 112);
  if (b.text) {
    ctx.save(); ctx.translate(20, 572); ctx.scale(pop, pop);
    ctx.font = '700 14px "Noto Sans TC",sans-serif';
    const tw = Math.min(250, ctx.measureText(b.text).width + 24);
    ctx.fillStyle = '#fffaf1'; rr(0, -34, tw, 34, 12); ctx.fill(); stroke(2.5);
    ctx.beginPath(); ctx.moveTo(26, 0); ctx.lineTo(38, 12); ctx.lineTo(44, 0); ctx.fillStyle = '#fffaf1'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(26, 0); ctx.lineTo(38, 12); ctx.lineTo(44, 0); stroke(2.5);
    ctx.fillStyle = INK; ctx.textAlign = 'left'; ctx.fillText(b.text, 12, -12);
    ctx.restore();
  }
}

// ───────── 畫面切換 ─────────
const $ = (id) => document.getElementById(id);
function show(id) { for (const s of ['scr-title', 'scr-round', 'scr-result']) $(s).hidden = s !== id; }
function showRound(i) {
  const d = ROUNDS[i];
  $('rd-day').textContent = d.day; $('rd-title').textContent = d.title; $('rd-desc').textContent = d.desc;
  G.round = i; G.items = layout(d); G.scene = 'between'; G.t = 0; G.cloudX = -420; G.drops = []; G.saidSoon = false;
  show('scr-round');
}
$('btn-start').onclick = () => { audio(); G.results = []; logPlay('laundry'); showRound(0); };
$('btn-go').onclick = () => { audio(); show(null); G.saidSoon = false; if (G.round === ROUNDS.length - 1) preloadFaces(); startRound(G.round); };
$('btn-again').onclick = () => { audio(); G.results = []; logPlay('laundry'); logPlay('laundryagain'); showRound(0); };

// ───────── 結果卡 ─────────
// 等第與稱號在 grades.js（分享頁產生器也讀同一份）
function summary() {
  const R = G.results;
  const score = Math.round(R.reduce((a, r) => a + r.score, 0) / R.length);
  const grade = gradeOf(score);
  const notes = [];
  if (R.some((r) => r.tookAloha)) notes.push('你把隔壁阿伯的花襯衫也收進來了，記得還人家。');
  if (R.some((r) => r.uniWet)) notes.push('制服濕了：明天早上要吹頭髮順便吹制服。');
  if (R.every((r) => r.beatRain)) notes.push('三個下午都比雨快。');
  return { score, grade, notes, R };
}
// 結果卡上的沙沙用 512px 大圖（遊戲裡的小圖放大會糊）。最後一回合開始時，先把還有可能拿到的等第載好。
const bigFaces = {};
function bigFace(face, onload) {
  let im = bigFaces[face];
  if (!im) { im = bigFaces[face] = new Image(); im.src = `../art/sasa_${face}_512.webp`; }
  if (onload && !(im.complete && im.naturalWidth)) im.addEventListener('load', onload, { once: true });
  return im;
}
function preloadFaces() {
  const sum = G.results.reduce((a, r) => a + r.score, 0), n = ROUNDS.length;
  const lo = sum / n, hi = (sum + 100) / n;
  GRADES.forEach((g, i) => { if (g.min <= hi && (i ? GRADES[i - 1].min : 101) > lo) bigFace(g.face); });
}
const DAYS = ['週一', '週三', '週五'];
let cardBlob = null, cardSeq = 0;
function paintCard() {
  const { score, grade, notes, R } = summary();
  const seq = ++cardSeq;
  // 大圖還沒到就先用小圖，到了再重畫一次（還停在同一張結果才換）
  const big = bigFace(grade.face, () => { if (seq === cardSeq && G.scene === 'result') paintCard(); });
  const small = imgs[grade.face] || imgs.great2; // 小圖沒有這個表情（例如喝茶）就先借一張開心的
  const face = big.complete && big.naturalWidth ? big : small && small.complete && small.naturalWidth ? small : null;
  const c = drawCard({
    quiz: QUIZ, grade, score, hi: 78, notes, face, date: todayText(),
    rows: R.map((r, i) => ({
      day: DAYS[i], score: r.score, a: `收回 ${r.dry}/${r.total} 件乾的`,
      b: r.beatRain ? `比雨早 ${(ROUNDS[i].cloudT - r.time).toFixed(1)} 秒` : '雨先到',
    })),
  });
  $('res-img').src = c.toDataURL('image/png');
  $('res-img').alt = `檢定結果卡：${grade.g}「${grade.name}」，${QUIZ.unit} ${score}%`;
  cardBlob = null; c.toBlob((b) => { if (seq === cardSeq) cardBlob = b; }, 'image/png');
}

// ───────── 朋友戰帖、個人最佳、分享 ─────────
// 上線後一小時內，回訪的人拿到的可能還是舊版 index.html（主機快取），所以新版多出來的區塊找不到就自己補。
function ensure(id, tag, cls, place) {
  let el = $(id);
  if (!el) { el = document.createElement(tag); el.id = id; if (cls) el.className = cls; place(el); }
  return el;
}
const dare = readDare(GRADES); // 朋友的成績（從分享連結進來才有）
if (dare && oncePerSession('sasa-mini-in-laundry')) logPlay('laundryin');
function paintTitle() {
  const lead = document.querySelector('#scr-title .lead');
  const d = ensure('dare', 'p', 'dare', (el) => lead.before(el));
  d.hidden = !dare;
  if (dare) {
    d.textContent = '';
    const b = document.createElement('b'); b.textContent = `朋友拿到${dare.grade.g}「${dare.grade.name}」`;
    d.append(b, dare.score !== null ? `${QUIZ.unit} ${dare.score}%。換你收收看。` : '換你收收看。');
  }
  const best = getBest('laundry');
  const p = ensure('best', 'p', 'fine best', (el) => $('btn-start').after(el));
  p.hidden = !best;
  if (best) p.textContent = `你的最高紀錄：${gradeOf(best.s).g}「${gradeOf(best.s).name}」${best.s}%`;
}
paintTitle();

function shareText() {
  const { score, grade } = summary();
  const tail = score >= 78 ? '換你，看你家陽台撐不撐得過西北雨：' : '你應該不會比我還慘吧：';
  return `我的收衣服檢定拿到${grade.g}「${grade.name}」，${QUIZ.unit} ${score}%。${tail}`;
}
let share = null;
function showResult() {
  const { score, grade } = summary();
  const rec = saveBest('laundry', score);
  G.scene = 'result';
  paintCard();
  // 舊版頁面上的兩顆舊按鈕拿掉，換成新的分享列
  for (const id of ['btn-share', 'btn-save']) { const b = $(id); if (b) b.remove(); }
  const line = ensure('res-line', 'p', 'res-line', (el) => $('res-img').after(el));
  line.textContent = verdict({ score, dare, rec, unit: QUIZ.unit, again: '再收一次' });
  const box = ensure('share', 'div', '', (el) => line.after(el));
  if (!share) {
    share = mountShare(box, {
      game: 'laundry', text: shareText, url: () => { const s = summary(); return shareUrl(QUIZ, s.grade, s.score); },
      blob: () => cardBlob, img: $('res-img'), fileName: 'laundry.png', saveName: '收衣服檢定結果.png',
    });
  } else share.update();
  nextBox();
  show('scr-result');
  $('scr-result').scrollTop = 0;
  logPlay(`laundryg${grade.id}`);
  paintTitle();
  rallyBox();
}
// 玩完還想玩：帶去下一件小檢定和本週拔河
function nextBox() {
  const box = ensure('next', 'div', 'next', (el) => $('rally').before(el));
  if (box.firstChild) return;
  const items = [['../raincoat/', '下一件', '紅燈 60 秒穿雨衣檢定'], ['../tug/', '全台對戰', '沙沙世紀大拔河：本週你站哪邊']];
  for (const [href, k, t] of items) {
    const a = document.createElement('a'); a.href = href;
    const i = document.createElement('i'); i.textContent = k;
    const b = document.createElement('b'); b.textContent = t;
    a.append(i, b); box.appendChild(a);
  }
}

// ───────── 縣市大賽 ─────────
let rallyDone = false;
function rallyBox() {
  const box = $('rally'); rallyDone = false;
  const pts = rallyPoints(summary().score);
  const c = myCounty();
  if (!c) {
    box.innerHTML = '<h3>沙沙天氣台 縣市大賽</h3><p>這次可以替你的縣市加 <b></b> 分。每週一重新計分。</p><select id="rally-pick"><option value="">選你的縣市</option></select><button class="btn primary" id="rally-go" type="button">替這個縣市加分</button>';
    box.querySelector('b').textContent = pts;
    const sel = $('rally-pick');
    for (const [k, n] of COUNTIES) { const o = document.createElement('option'); o.value = k; o.textContent = n; sel.appendChild(o); }
    $('rally-go').onclick = () => { if (!sel.value) { sel.focus(); return; } setMyCounty(sel.value); sendRally(sel.value, pts); };
  } else sendRally(c, pts);
}
async function sendRally(c, pts) {
  const box = $('rally');
  if (rallyDone) return; rallyDone = true;
  box.innerHTML = '<h3>沙沙天氣台 縣市大賽</h3><p>正在替你的縣市加分……</p>';
  let ok = true;
  try { await addRally(c, pts); } catch { ok = false; }
  let list = [];
  try { list = await board(); } catch { /* 讀不到就只顯示文字 */ }
  const rank = list.findIndex((x) => x.c === c) + 1;
  box.innerHTML = '';
  const h = document.createElement('h3'); h.textContent = '沙沙天氣台 縣市大賽'; box.appendChild(h);
  const p = document.createElement('p');
  p.textContent = ok
    ? `你替${countyName(c)}加了 ${pts} 分。` + (rank ? `${countyName(c)}本週第 ${rank} 名。` : '')
    : '天氣台今天連不上，分數先沒加到，晚點再玩一次。';
  box.appendChild(p);
  if (list.length) {
    const top = list[0].s || 1;
    const ol = document.createElement('ol');
    const show5 = list.slice(0, 5);
    if (rank > 5) show5.push(list[rank - 1]);
    for (const x of show5) {
      const li = document.createElement('li'); if (x.c === c) li.className = 'me';
      const i = document.createElement('i'); i.textContent = list.indexOf(x) + 1;
      const sp = document.createElement('span'); sp.textContent = x.name;
      const bar = document.createElement('div'); bar.className = 'bar';
      const b = document.createElement('b'); b.style.width = '0%'; bar.appendChild(b);
      const n = document.createElement('small'); n.textContent = x.s;
      li.append(i, sp, bar, n); ol.appendChild(li);
      requestAnimationFrame(() => requestAnimationFrame(() => { b.style.width = `${Math.max(2, (x.s / top) * 100)}%`; }));
    }
    box.appendChild(ol);
  }
  const f = document.createElement('p'); f.className = 'small';
  f.innerHTML = '<a href="../#rally">看全台 22 縣市排行</a>　·　<a href="#" id="rally-change">換縣市</a>';
  box.appendChild(f);
  $('rally-change').onclick = (e) => { e.preventDefault(); changeCounty(); };
}
// 換縣市：只記下來，下次玩才替新縣市加分（這次已經加過了）
function changeCounty() {
  const box = $('rally');
  box.innerHTML = '<h3>換縣市</h3><p>這次的分數已經加過了，下次玩就替新的縣市加分。</p><select id="rally-pick"></select><button class="btn" id="rally-save" type="button">記住這個縣市</button>';
  const sel = $('rally-pick');
  for (const [k, n] of COUNTIES) { const o = document.createElement('option'); o.value = k; o.textContent = n; o.selected = k === myCounty(); sel.appendChild(o); }
  $('rally-save').onclick = () => { setMyCounty(sel.value); box.querySelector('p').textContent = `好，下次替${countyName(sel.value)}加分。`; };
}
G.showResult = showResult;
// 開場時讓竿子上先掛第一回合的衣服當背景
G.items = layout(ROUNDS[0]);
requestAnimationFrame(frame);
