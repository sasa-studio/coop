// 午後雷陣雨收衣服檢定（沙沙小檢定・天氣系列第 1 件）
// 玩法：點衣服拔夾子，夾子拔光衣服飛進籃子；雲到之後開始下雨，還掛著的衣服會越來越濕。
// 三個下午難度遞增，結束開一張可分享的結果卡（1080×1350）。
import '../compat.js';
import { Ease, Spring } from '../../js/feel.js';
import { logPlay } from '../rally.js';
// 下面兩行的 ?v= 是那個檔的內容雜湊，由 mini/tests/stamp_versions.cjs 蓋上去（改了 quiz.js 或 grades.js 要重跑，測試會擋）。
// 網址跟著內容變，瀏覽器裡還留著舊模組的人才不會拿到「新程式配舊設定」。
import { setupQuiz } from '../quiz.js?v=809eb69f';
import { Backdrop, Aside, Pace, dprCap, phrases, drawLit } from '../scene.js?v=43d738a4';
import { QUIZ, GRADES, gradeOf } from './grades.js?v=fc5b3f03';

// ───────── 關卡資料（改數值改這裡；超過 2 倍要在 PR 列出） ─────────
// t：衣服種類；p：哪一根竹竿（0 上、1 下）；g：同一個章魚夾的襪子共用編號
const ROUNDS = [
  {
    day: '週一 下午 3:12', title: '第一個下午',
    desc: '沙沙天氣台：南邊有一朵雲在長大，大概八秒後到你家。',
    cloudT: 8, wind: 0,
    items: [
      { t: 'tee', p: 0, c: '#7ba7cb' }, { t: 'towel', p: 0, c: '#ecbd62' }, { t: 'tee', p: 0, c: '#da7466' },
      { t: 'jeans', p: 1 }, { t: 'sock', p: 1, g: 1, c: '#fbf7ee' }, { t: 'sock', p: 1, g: 1, c: '#fbf7ee' },
      { t: 'shorts', p: 1, c: '#9abb82' }, { t: 'towel', p: 1, c: '#9a8abf' }, { t: 'tee', p: 1, c: '#eca76c' },
    ],
    lines: { start: '雲在南邊，還有一點時間。', soon: '雲快到了，手腳快一點。' },
  },
  {
    day: '週三 下午 4:05', title: '第二個下午',
    desc: '今天起風了，衣服會晃。章魚夾上掛了一整排襪子。',
    cloudT: 7.5, wind: 0.65,
    items: [
      { t: 'uniform', p: 0 }, { t: 'tee', p: 0, c: '#7aa9a8' }, { t: 'towel', p: 0, c: '#da7466' }, { t: 'tee', p: 0, c: '#efd27c' },
      { t: 'sock', p: 1, g: 1, c: '#575b68' }, { t: 'sock', p: 1, g: 1, c: '#fbf7ee' }, { t: 'sock', p: 1, g: 1, c: '#7ba7cb' },
      { t: 'sock', p: 1, g: 1, c: '#575b68' }, { t: 'sock', p: 1, g: 1, c: '#fbf7ee' }, { t: 'sock', p: 1, g: 1, c: '#7ba7cb' },
      { t: 'jeans', p: 1 }, { t: 'towel', p: 1, c: '#9abb82' }, { t: 'tee', p: 1, c: '#c889a4' },
    ],
    lines: { start: '風很大，看準了再點。', soon: '雲到頭頂了。' },
  },
  {
    day: '週五 下午 2:48', title: '第三個下午・西北雨',
    desc: '被單今天剛洗。還有，隔壁阿伯的花襯衫被風吹到你家竹竿上了，那件別收。',
    cloudT: 7, wind: 1,
    items: [
      { t: 'sheet', p: 0, c: '#b5d1a6' }, { t: 'uniform', p: 0 }, { t: 'aloha', p: 0 },
      { t: 'sock', p: 1, g: 1, c: '#fbf7ee' }, { t: 'sock', p: 1, g: 1, c: '#da7466' }, { t: 'sock', p: 1, g: 1, c: '#fbf7ee' }, { t: 'sock', p: 1, g: 1, c: '#da7466' },
      { t: 'jeans', p: 1 }, { t: 'tee', p: 1, c: '#7ba7cb' }, { t: 'towel', p: 1, c: '#ecbd62' }, { t: 'tee', p: 1, c: '#fbf7ee' },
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
const ctx = cv.getContext('2d', { alpha: false }); // 每一格都整張畫滿，不用透明，貼圖比較快
let view = { s: 1, ox: 0, oy: 0, dpr: 1 };
const pace = new Pace();
function resize() {
  const dpr = dprCap(pace.tier);
  const cw = innerWidth, ch = innerHeight;
  cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
  const s = Math.min(cw / W, ch / H);
  view = { s, ox: (cw - W * s) / 2, oy: (ch - H * s) / 2, dpr };
  cloths.clear();
}
// 手繪的頂樓。基準線是女兒牆的上緣；壓成 webp 一張不到 100 KB，直拿只載直的那張
const roof = new Backdrop({
  tall: { src: 'bg_tall.webp?v=ed4f8d34', key: 0.686 }, wide: { src: 'bg_wide.webp?v=4db8953c', key: 0.688 },
  y: 500, floor: '#c9c2b4', storm: '#7d879f',
});
const cloudIm = new Image(); cloudIm.src = 'cloud.webp?v=61ca4e1f';
const aside = new Aside({ bottom: 706, maxUp: 132 });
const cloths = new Map(); // 畫好的衣服（見 cloth）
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
  return { x: (ev.clientX - r.left - view.ox - aside.x) / view.s, y: (ev.clientY - r.top - view.oy - aside.y) / view.s };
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
  const tier = pace.tier; if (pace.step(now) !== tier) resize();
  aside.step(dt, view, openPanel());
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
function rr(x, y, w, h, r, c = ctx) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function stroke(lw = 3, c = ctx) { c.lineWidth = lw; c.strokeStyle = INK; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke(); }
// 上亮下暗的漸層（竹竿、鐵架、籃子用）
function shade(y0, y1, ...stops) { const g = ctx.createLinearGradient(0, y0, 0, y1); stops.forEach(([p, c]) => g.addColorStop(p, c)); return g; }

// 雲跟著處境變：dark 0＝晴天、1＝烏雲蓋頂。風也是，天越暗吹得越大（只影響布料的飄法，點得到的範圍不變）
function mood(def) {
  if (G.scene !== 'play') return { dark: 0, gust: 0.25 };
  const dark = Ease.inOutCubic((G.t - def.cloudT * 0.35) / (def.cloudT * 0.65));
  return { dark, gust: 0.25 + def.wind * 0.35 + dark * 0.75 };
}

function draw() {
  const { s, ox, oy, dpr } = view;
  const def = ROUNDS[G.round], { dark, gust } = mood(def);
  const rainI = G.rainT < 0 ? 0 : Math.min(1, G.rainT / RAIN_RAMP);
  const world = () => ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * (ox + aside.x), dpr * (oy + aside.y));
  // 背景圖還沒到（或正在淡進來）：先用純色的天空、女兒牆、地板頂著，可以直接玩
  const up = roof.pick(cv) && roof.born && performance.now() - roof.born > 400;
  if (!up) {
    world();
    ctx.fillStyle = mix('#c5e1ec', '#68758a', dark); ctx.fillRect(-2000, -2000, W + 4000, 2500);
    ctx.fillStyle = mix('#ddd6c3', '#7b7e86', dark); ctx.fillRect(-2000, 500, W + 4000, 110);
    ctx.fillStyle = mix('#c9c2b4', '#6c7180', dark); ctx.fillRect(-2000, 610, W + 4000, 1400);
  }
  roof.draw(ctx, cv, view, dark, aside.y);
  world();
  drawCloud(G.cloudX);
  if (rainI > 0) { ctx.fillStyle = `rgba(120,134,160,${0.2 * rainI})`; ctx.fillRect(-2000, -400, W + 4000, 1000); } // 遠處被雨幕蓋住
  if (G.flash > 0) { ctx.fillStyle = `rgba(255,255,240,${G.flash * 0.7})`; ctx.fillRect(-2000, -400, W + 4000, H + 1400); }

  drawRack(dark);
  // 章魚夾的圈
  const rings = new Map();
  for (const it of G.items) if (it.ring && !rings.has(it.ring)) rings.set(it.ring, it);
  for (const [, it] of rings) {
    const py = it.y - 36;
    ctx.beginPath(); ctx.moveTo(it.ringX, py + 2); ctx.lineTo(it.ringX, py + 20); stroke(2.5);
    ctx.beginPath(); ctx.ellipse(it.ringX, py + 26, 34, 7, 0, 0, Math.PI * 2);
    ctx.fillStyle = shade(py + 19, py + 33, [0, '#f8c3cf'], [1, '#dd8fa4']); ctx.fill(); stroke(2.4);
  }
  // 衣服：掛著的與飛行中的
  for (const it of G.items) if (it.state === 'hang') drawItem(it, it.x, it.y, it.swing.value + it.jig.value * 0.12, 1, gust);
  if (gust > 0.5 && G.scene === 'play') drawLeaves(gust, def.wind);
  drawShadow(BASKET.x, BASKET.y + 35, 84, 9);
  drawBasket();
  if (G.scene !== 'result' && (G.scene !== 'title' || innerWidth > innerHeight)) drawSasa(); // 直拿開場時沙沙站在卡片上緣，不重複畫
  for (const it of G.items) if (it.state === 'fly') {
    const f = it.fly, e = Ease.outCubic(f.t);
    const x = lerp(f.x0, BASKET.x, e), y = lerp(f.y0, BASKET.y - 40, e) - Math.sin(Math.PI * f.t) * 70;
    drawItem(it, x, y, f.rot0 + f.t * 2.4, lerp(1, 0.45, e), 0);
  }
  // 夾子飛出去
  for (const pn of G.pins) { ctx.save(); ctx.translate(pn.x, pn.y); ctx.rotate(pn.r); drawPin(-5, -12, 10, '#4f9ad6'); ctx.restore(); }
  // 雨：遠近兩層，落地有水花
  if (G.drops.length) {
    const wide = Math.max(1, innerWidth / s / (W + 120)), lean = 0.12 * (0.4 + def.wind) + 0.06;
    // 衣服和夾子前面的雨畫淡一點，點得準；兩側和地面的雨照樣很大
    for (const [near, calm, color, lw, len] of [[0, 0, 'rgba(214,226,246,.42)', 1.4, 15], [1, 1, 'rgba(236,243,255,.46)', 1.6, 22], [1, 0, 'rgba(236,243,255,.85)', 2, 24]]) {
      ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.beginPath();
      G.drops.forEach((d, i) => {
        if (i % 3 === 0 ? near : !near) return;
        const x = (d.x - W / 2) * wide + W / 2;
        if (near && (x > 10 && x < W - 10 && d.y > 170 && d.y < 530) !== !!calm) return;
        ctx.moveTo(x, d.y); ctx.lineTo(x + len * lean, d.y - len);
      });
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(236,243,255,.6)'; ctx.lineWidth = 1.4; ctx.beginPath();
    for (let i = 0; i < 16 * rainI; i++) {
      const k = (G.t * 2.6 + i * 0.37) % 1, n = Math.floor(G.t * 2.6 + i * 0.37) * 31 + i * 17;
      const x = (((n * 137) % 1000) / 1000 - 0.5) * W * 1.1 * wide + W / 2, y = 622 + ((n * 71) % 92), r = 2 + 8 * k;
      ctx.moveTo(x + r, y); ctx.ellipse(x, y, r, r * 0.32, 0, 0, 7);
    }
    ctx.stroke();
  }
  drawCount();
  if (G.scene === 'play') drawHud(def);
}

function drawShadow(x, y, rx, ry) { ctx.fillStyle = 'rgba(52,46,60,.26)'; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 7); ctx.fill(); }

// 手繪的烏雲從左邊推過來，前緣照 G.cloudX 走；蓋過竹竿以後繼續慢慢往右蓋
function drawCloud(x) {
  if (!cloudIm.complete || !cloudIm.naturalWidth) return;
  const { s, ox, oy } = view, L = -(ox + aside.x) / s, R = (innerWidth - ox - aside.x) / s, T = -(oy + aside.y) / s;
  const past = G.scene === 'play' ? Math.max(0, G.t - ROUNDS[G.round].cloudT) : 0;
  const lead = x + 470 + (R > W + 60 ? Ease.outCubic(past / 3) * (R - 400) : 0);
  if (lead < L) return;
  const k = 0.76, w = cloudIm.naturalWidth * k, h = cloudIm.naturalHeight * k, y = T - 8 - h * 0.06;
  ctx.drawImage(cloudIm, lead - w, y, w, h);
  // 寬螢幕一片不夠寬：左邊接一片左右相反的，接縫對得起來
  if (lead - w > L) { ctx.save(); ctx.translate(lead - w + 1, y); ctx.scale(-1, 1); ctx.drawImage(cloudIm, 0, 0, w, h); ctx.restore(); }
}

// 曬衣架：兩支不鏽鋼立架站在頂樓地板上，架兩根竹竿
function drawRack(dark) {
  for (const hx of [22, 378]) {
    drawShadow(hx, 654, 30, 5);
    ctx.beginPath(); ctx.moveTo(hx, 606); ctx.lineTo(hx - 22, 653); ctx.moveTo(hx, 606); ctx.lineTo(hx + 22, 653);
    stroke(8); ctx.lineWidth = 3.6; ctx.strokeStyle = mix('#b9c2ca', '#8c95a5', dark); ctx.stroke();
    const g = ctx.createLinearGradient(hx - 5, 0, hx + 5, 0);
    g.addColorStop(0, mix('#8d98a3', '#6b7484', dark)); g.addColorStop(0.35, mix('#eef3f5', '#b3bcca', dark)); g.addColorStop(1, mix('#87929d', '#636c7c', dark));
    ctx.fillStyle = g; rr(hx - 5, 126, 10, 488, 4); ctx.fill(); stroke(2.4);
    for (const y of POLES) { ctx.beginPath(); ctx.arc(hx, y, 9, 0.1, Math.PI - 0.1); stroke(7); ctx.lineWidth = 3; ctx.strokeStyle = '#aab4bd'; ctx.stroke(); }
  }
  for (const y of POLES) {
    ctx.fillStyle = shade(y - 7, y + 5, [0, mix('#ead694', '#b0a683', dark)], [0.45, mix('#d3b66a', '#96895f', dark)], [1, mix('#a88740', '#756945', dark)]);
    rr(4, y - 7, 392, 12, 6); ctx.fill(); stroke(2.6);
    for (let x = 58; x < 390; x += 71) {
      ctx.beginPath(); ctx.moveTo(x, y - 5.5); ctx.quadraticCurveTo(x + 2.5, y - 1, x, y + 3.5); stroke(1.8);
      ctx.beginPath(); ctx.moveTo(x + 4, y - 4); ctx.lineTo(x + 22, y - 4); ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1.5; ctx.stroke();
    }
  }
}

// 起風了：幾片葉子從左邊吹過去
function drawLeaves(gust, wind) {
  const span = innerWidth / view.s + 120, L = -(view.ox + aside.x) / view.s - 60;
  for (let i = 0; i < 7; i++) {
    const k = (G.t * (0.16 + 0.05 * (i % 3)) * (0.7 + gust) + i * 0.618) % 1, a = Math.min(1, (gust - 0.5) * 2.4);
    const x = L + k * span, y = 210 + ((i * 97) % 330) + Math.sin(G.t * (1.8 + wind) + i * 2) * 26;
    ctx.save(); ctx.translate(x, y); ctx.rotate(G.t * (2 + (i % 3)) + i); ctx.globalAlpha = a; ctx.scale(1, 0.55 + 0.4 * Math.sin(G.t * 5 + i));
    ctx.beginPath(); ctx.moveTo(-8, 0); ctx.quadraticCurveTo(0, -7, 8, 0); ctx.quadraticCurveTo(0, 7, -8, 0);
    ctx.fillStyle = i % 3 ? '#7d9a63' : '#b98f4c'; ctx.fill(); stroke(1.5); ctx.restore();
  }
}

function drawBasket() {
  const sq = G.basketSq.value;
  ctx.save(); ctx.translate(BASKET.x, BASKET.y); ctx.scale(1 / Math.sqrt(sq), sq);
  // 籃子裡已收的衣服露出一點
  const own = G.items.filter((it) => !it.neighbor), got = G.items.filter((it) => it.state === 'in');
  got.slice(-6).forEach((it, i) => {
    const x = -62 + i * 20, y = -47 - (i % 2) * 7;
    ctx.fillStyle = wetColor(it.c, 1 - it.dryAtPick, it.t); rr(x, y, 36, 30, 12); ctx.fill(); stroke(2.4);
    ctx.beginPath(); ctx.moveTo(x + 9, y + 8); ctx.quadraticCurveTo(x + 15, y + 13, x + 14, y + 22); ctx.strokeStyle = 'rgba(59,42,32,.28)'; ctx.lineWidth = 2; ctx.stroke();
  });
  ctx.beginPath(); ctx.moveTo(-76, -30); ctx.lineTo(76, -30); ctx.lineTo(66, 30); ctx.quadraticCurveTo(65, 35, 60, 35); ctx.lineTo(-60, 35); ctx.quadraticCurveTo(-65, 35, -66, 30); ctx.closePath();
  ctx.fillStyle = shade(-30, 35, [0, '#e67368'], [0.55, '#d45a51'], [1, '#b3443f']); ctx.fill(); stroke(3);
  ctx.fillStyle = 'rgba(84,26,28,.5)';
  for (let r = 0; r < 2; r++) for (let c = 0; c < 6; c++) { rr(-56 + c * 20 + r * 2 - (c - 2.5) * r, -14 + r * 21, 11, 12, 4); ctx.fill(); }
  ctx.strokeStyle = 'rgba(255,214,200,.5)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-64, -16); ctx.lineTo(-57, 24); ctx.stroke();
  rr(-83, -39, 166, 13, 6.5); ctx.fillStyle = shade(-39, -26, [0, '#f4998c'], [1, '#d9635a']); ctx.fill(); stroke(3);
  ctx.restore();
}
// 收了幾件（畫在雨的上面，數字才不會被雨絲劃過去）
function drawCount() {
  const own = G.items.filter((it) => !it.neighbor);
  if (G.scene === 'play') {
    const text = `${own.filter((it) => it.state === 'in').length} / ${own.length}`;
    ctx.font = '900 17px "Noto Sans TC",sans-serif'; ctx.textAlign = 'center';
    ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.strokeStyle = '#fffaf1'; ctx.strokeText(text, BASKET.x, BASKET.y + 60);
    ctx.fillStyle = INK; ctx.fillText(text, BASKET.x, BASKET.y + 60);
  }
}

function wetColor(c, wet, t) {
  const base = t === 'jeans' ? '#5a7fa8' : t === 'uniform' ? '#fbf9f2' : t === 'aloha' ? '#d0564c' : c;
  return mix(base.length === 7 ? base : '#ffffff', '#46505c', wet * 0.55);
}

// 每種衣服的外框（座標以夾住的那一點為原點）
function outline(c, t, w, h) {
  c.beginPath();
  if (t === 'tee' || t === 'uniform' || t === 'aloha') {
    const body = t === 'tee' ? 0.32 : 0.33, sl = t === 'uniform' ? 39 : 33, sh = t === 'aloha' ? 12 : 14;
    if (t === 'tee') { c.moveTo(-w * 0.2, 4); c.quadraticCurveTo(0, 15, w * 0.2, 4); } else { c.moveTo(-13, 4); c.lineTo(0, t === 'uniform' ? 22 : 17); c.lineTo(13, 4); }
    c.quadraticCurveTo(w * 0.36, 6, w / 2, sh); c.quadraticCurveTo(w / 2 + 1, sl - 8, w / 2 - 6, sl + 1); c.quadraticCurveTo(w * 0.4, sl, w * body, sl - 4);
    c.quadraticCurveTo(w * body - 2, h * 0.7, w * body + 2, h - 1); c.quadraticCurveTo(w * 0.12, h + 3, 0, h - 1); c.quadraticCurveTo(-w * 0.14, h - 4, -w * body - 2, h);
    c.quadraticCurveTo(-w * body + 2, h * 0.7, -w * body, sl - 4); c.quadraticCurveTo(-w * 0.4, sl, -w / 2 + 6, sl + 1); c.quadraticCurveTo(-w / 2 - 1, sl - 8, -w / 2, sh); c.quadraticCurveTo(-w * 0.36, 6, t === 'tee' ? -w * 0.2 : -13, 4);
  } else if (t === 'towel') {
    c.moveTo(-w / 2 + 2, 4); c.quadraticCurveTo(0, 8, w / 2 - 2, 4); c.quadraticCurveTo(w / 2 + 2, h * 0.5, w / 2, h - 2); c.quadraticCurveTo(w * 0.2, h + 3, 0, h - 1); c.quadraticCurveTo(-w * 0.25, h - 4, -w / 2, h); c.quadraticCurveTo(-w / 2 - 2, h * 0.5, -w / 2 + 2, 4);
  } else if (t === 'shorts') {
    c.moveTo(-w / 2 + 2, 4); c.lineTo(w / 2 - 2, 4); c.quadraticCurveTo(w / 2, h * 0.5, w / 2 + 3, h - 2); c.quadraticCurveTo(w * 0.28, h + 3, 5, h); c.lineTo(0, h * 0.5); c.lineTo(-5, h); c.quadraticCurveTo(-w * 0.28, h + 3, -w / 2 - 3, h - 2); c.quadraticCurveTo(-w / 2, h * 0.5, -w / 2 + 2, 4);
  } else if (t === 'jeans') {
    c.moveTo(-w / 2 + 2, 4); c.lineTo(w / 2 - 2, 4); c.quadraticCurveTo(w / 2 + 2, h * 0.35, w / 2 - 3, h - 1); c.quadraticCurveTo(w * 0.28, h + 3, 6, h); c.quadraticCurveTo(7, h * 0.6, 1, 38);
    c.quadraticCurveTo(-5, h * 0.6, -4, h); c.quadraticCurveTo(-w * 0.28, h + 3, -w / 2 + 3, h - 1); c.quadraticCurveTo(-w / 2 - 2, h * 0.35, -w / 2 + 2, 4);
  } else if (t === 'sock') {
    c.moveTo(-w / 2, 2); c.lineTo(w / 2, 2); c.lineTo(w / 2, h - 12); c.quadraticCurveTo(w / 2, h, w / 2 - 10, h); c.lineTo(-w / 2 - 6, h); c.quadraticCurveTo(-w / 2 - 14, h - 7, -w / 2, h - 16);
  } else {                                           // 被單：上緣在夾子之間垂下來，下緣波浪
    c.moveTo(-w / 2, 4);
    for (let i = 0; i < 3; i++) c.quadraticCurveTo(-w / 2 + (w / 3) * (i + 0.5), 13, -w / 2 + (w / 3) * (i + 1), 4);
    c.quadraticCurveTo(w / 2 + 4, h * 0.5, w / 2, h);
    for (let i = 6; i > 0; i--) c.quadraticCurveTo(-w / 2 + (w / 6) * (i - 0.5), h + (i % 2 ? 7 : -6), -w / 2 + (w / 6) * (i - 1), h);
    c.quadraticCurveTo(-w / 2 - 4, h * 0.5, -w / 2, 4);
  }
  c.closePath();
}
// 布料的皺摺從哪裡垂到哪裡：[上端 x, 下端 x, 寬]，x 用衣服寬的比例
const FOLDS = {
  tee: [[-0.2, -0.24, 5], [0.03, 0.06, 7], [0.22, 0.2, 5]], uniform: [[-0.22, -0.2, 6], [0.2, 0.23, 6]], aloha: [[-0.2, -0.22, 6], [0.2, 0.18, 6]],
  towel: [[-0.25, -0.3, 5], [0.12, 0.2, 7]], shorts: [[-0.22, -0.3, 5], [0.24, 0.3, 5]], jeans: [[-0.26, -0.28, 6], [0.24, 0.3, 6]], sock: [[0.05, 0.1, 3]],
  sheet: [[-0.42, -0.44, 8], [-0.16, -0.24, 10], [-0.15, -0.06, 8], [0.16, 0.1, 9], [0.18, 0.3, 11], [0.42, 0.44, 7]],
};
// 畫一件衣服存起來（同一種、同顏色、差不多濕的共用一張），每一格只貼圖
function cloth(it) {
  const wet = Math.round(it.wet * 8), key = `${it.t}|${it.c}|${wet}`;
  const old = cloths.get(key); if (old) return old;
  const w = it.w, h = it.h, t = it.t, q = Math.min(3, view.s * view.dpr * 1.1), pad = 18;
  const im = document.createElement('canvas'); im.width = Math.ceil((w + pad * 2) * q); im.height = Math.ceil((h + pad * 2) * q);
  const c = im.getContext('2d'); c.scale(q, q); c.translate(pad + w / 2, pad);
  const base = wetColor(it.c, wet / 8, t);
  outline(c, t, w, h); c.fillStyle = base; c.fill();
  c.save(); c.clip();
  // 左上受光、右下背光
  let g = c.createLinearGradient(-w * 0.5, 0, w * 0.5, h); g.addColorStop(0, 'rgba(255,252,240,.34)'); g.addColorStop(0.45, 'rgba(255,252,240,0)'); g.addColorStop(1, 'rgba(58,44,74,.26)');
  c.fillStyle = g; c.fillRect(-w, 0, w * 2, h + 10);
  if (t === 'towel') { c.fillStyle = 'rgba(255,250,238,.62)'; c.fillRect(-w, h - 21, w * 2, 5); c.fillRect(-w, h - 12, w * 2, 2.5); }
  if (t === 'sheet') { c.fillStyle = 'rgba(255,253,244,.34)'; for (let i = 0; i < 6; i++) c.fillRect(-w / 2 + 11 + i * 25, 0, 9, h + 10); }
  if (t === 'aloha') {
    c.fillStyle = mix('#ffe2a0', '#8c8a84', wet / 14);
    for (const [fx, fy] of [[-18, 34], [10, 48], [-8, 66], [18, 72], [-22, 56], [4, 28], [30, 20], [-32, 20]]) {
      for (let k = 0; k < 5; k++) { c.beginPath(); c.ellipse(fx + Math.cos(k * 1.256) * 4, fy + Math.sin(k * 1.256) * 4, 3.6, 2.3, k * 1.256, 0, 7); c.fill(); }
      c.save(); c.fillStyle = '#c98a3c'; c.beginPath(); c.arc(fx, fy, 1.5, 0, 7); c.fill(); c.restore();
    }
  }
  // 皺摺：一道暗、旁邊一道亮
  for (const [a, b, r] of FOLDS[t]) {
    const x0 = a * w, x1 = b * w, fold = (dx, k, color) => {
      c.beginPath(); c.moveTo(x0 + dx, 6); c.quadraticCurveTo(x0 + dx, h * 0.55, x1 + dx - r * k, h + 6); c.lineTo(x1 + dx + r * k, h + 6); c.quadraticCurveTo(x0 + dx + r * 0.5 * k, h * 0.5, x0 + dx, 6); c.fillStyle = color; c.fill();
    };
    fold(0, 1, 'rgba(58,44,74,.15)'); fold(r * 0.35, 0.5, 'rgba(58,44,74,.13)'); fold(-r * 1.1, 0.55, 'rgba(255,253,244,.3)');
  }
  g = c.createLinearGradient(0, 0, 0, 16); g.addColorStop(0, 'rgba(58,44,74,.24)'); g.addColorStop(1, 'rgba(58,44,74,0)'); c.fillStyle = g; c.fillRect(-w, 0, w * 2, 16); // 竹竿落在布上的影子
  // 濕掉的水痕：一攤一攤從下面往上吃
  if (wet > 1) { c.fillStyle = `rgba(52,66,92,${Math.min(0.36, wet * 0.05)})`; for (let i = 0; i < 5; i++) { c.beginPath(); c.ellipse(-w * 0.34 + i * w * 0.17, h * (1 - 0.09 * (i % 3)), w * 0.15, h * (0.06 + wet * 0.04 + 0.05 * ((i * 3) % 4)), 0, 0, 7); c.fill(); } }
  c.restore();
  // 縫線、領口、口袋
  const line = (lw, color, ...p) => { c.beginPath(); c.moveTo(p[0], p[1]); if (p.length > 4) c.quadraticCurveTo(p[2], p[3], p[4], p[5]); else c.lineTo(p[2], p[3]); c.lineWidth = lw; c.strokeStyle = color; c.lineCap = 'round'; c.stroke(); };
  const thin = 'rgba(59,42,32,.42)';
  if (t === 'tee') { line(1.5, thin, -w * 0.18, 8, 0, 20, w * 0.18, 8); line(1.3, thin, -w * 0.31, h - 6, 0, h - 7, w * 0.31, h - 6); line(1.4, thin, -w * 0.31, 30, -w * 0.34, 16, -w * 0.27, 9); line(1.4, thin, w * 0.31, 30, w * 0.34, 16, w * 0.27, 9); }
  if (t === 'uniform') {
    line(1.6, INK, 0, 22, 0, h - 2); c.fillStyle = mix('#2b5fa8', '#46505c', wet / 16); c.font = '700 9px "Noto Sans TC",sans-serif'; c.textAlign = 'center'; c.fillText('沙沙', -w * 0.17, 44);
    c.fillStyle = INK; for (const y of [33, 52, 71]) { c.beginPath(); c.arc(4, y, 1.7, 0, 7); c.fill(); }
    c.beginPath(); c.rect(w * 0.09, 39, 13, 14); c.lineWidth = 1.4; c.strokeStyle = thin; c.stroke();
  }
  if (t === 'jeans') {
    c.setLineDash([3, 2.6]); const gold = '#e3b25c';
    line(1.4, gold, -w / 2 + 4, 14, w / 2 - 4, 14); line(1.3, gold, -w / 2 + 6, 17, -w * 0.2, 30, -w * 0.16, 16); line(1.3, gold, w / 2 - 6, 17, w * 0.2, 30, w * 0.16, 16); line(1.3, gold, -w / 2 + 6, h - 8, -7, h - 7); line(1.3, gold, 9, h - 7, w / 2 - 6, h - 8); c.setLineDash([]);
    line(1.5, thin, 1, 15, 1, 37);
  }
  if (t === 'shorts') { line(1.5, thin, -w / 2 + 3, 12, w / 2 - 3, 12); line(1.5, thin, 0, 12, 0, h * 0.48); line(1.6, '#fbf7ee', -3, 12, -7, 20, -4, 24); line(1.6, '#fbf7ee', 3, 12, 7, 20, 5, 25); }
  if (t === 'sock') { line(1.7, thin, -w / 2 + 2, 9, w / 2 - 2, 9); line(1.3, thin, -w / 2 + 2, 13, w / 2 - 2, 13); }
  outline(c, t, w, h); stroke(t === 'sock' ? 2.3 : 2.7, c);
  if (t === 'aloha') { rr(-w * 0.42, 2, w * 0.84, 6, 3, c); c.fillStyle = '#9c6b3f'; c.fill(); stroke(2, c); } // 衣架是別人家的（木衣架）
  const out = { im, x: -pad - w / 2, y: -pad, w: w + pad * 2, h: h + pad * 2 };
  cloths.set(key, out); return out;
}

function drawPin(x, y, w, color) {
  const h = 24, m = x + w / 2;
  rr(x, y, w, h, 3.5); ctx.fillStyle = color; ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.55)'; rr(x + 1.8, y + 2.4, 2.4, h - 5, 1.2); ctx.fill();
  rr(x, y, w, h, 3.5); stroke(2.3);
  ctx.beginPath(); ctx.moveTo(m, y + h - 1); ctx.lineTo(m, y + 13.5); stroke(1.5);               // 夾口
  ctx.beginPath(); ctx.moveTo(x + 1, y + 10); ctx.lineTo(x + w - 1, y + 10); stroke(2.6);     // 彈簧
}
function drawItem(it, x, y, rot, sc, gust) {
  const c = cloth(it);
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(sc, sc);
  ctx.save();
  // 布被風吹得往一邊飄：上緣夾著不動，越下面偏越多
  if (gust) { const f = G.t * (2.2 + gust * 2.4) + it.phase; ctx.transform(1, 0, gust * (0.05 * Math.sin(f) + 0.03 * Math.sin(f * 2.3) - 0.03), 1 + gust * 0.02 * Math.sin(f * 1.4), 0, 0); }
  ctx.drawImage(c.im, c.x, c.y, c.w, c.h);
  ctx.restore();
  // 夾子（剩幾個畫幾個）
  if (it.state === 'hang' && it.t !== 'aloha') for (let i = 0; i < it.hp; i++) {
    const px = it.maxHp === 1 ? 0 : -it.w * 0.38 + (it.w * 0.76 * i) / (it.maxHp - 1);
    drawPin(px - 5, -12, 10, it.t === 'sock' ? '#f58aa6' : '#4f9ad6');
  }
  ctx.restore();
}

// 沙沙主播站在竹竿左前方，開局前就在場景裡
function drawSasa() {
  const im = imgs[G.scene === 'play' ? G.bubble.face : 'hi2'];
  if (!im || !im.complete || !im.naturalWidth) return;
  const sq = 1 + Math.sin(G.t * 2.6) * 0.012;
  drawShadow(58, 695, 40, 7);
  ctx.save(); ctx.translate(60, 697); ctx.scale(1 / sq, sq); const { dark } = mood(ROUNDS[G.round]);
  drawLit(ctx, im, -56, -109, 112, 112, '#4a5678', dark * (G.rainT < 0 ? 0.16 : 0.24)); ctx.restore();
}

// 手機橫拿時整個場景縮得很小：左邊有空位，就把上面那條資訊搬過去放大
function hudSpot() {
  const { s, ox } = view;
  return s < 0.8 && ox > 230 ? { s: Math.min(1, (ox - 18) / 384), x: 10, y: 10 } : null;
}

function drawHud(def) {
  // 上方：日期與倒數
  const spot = hudSpot(), { dpr } = view;
  ctx.save();
  if (spot) ctx.setTransform(dpr * spot.s, 0, 0, dpr * spot.s, dpr * (spot.x - 12 * spot.s), dpr * (spot.y - 14 * spot.s));
  ctx.fillStyle = 'rgba(255,250,241,.94)'; rr(12, 14, 376, 66, 16); ctx.fill(); stroke(3);
  ctx.fillStyle = INK; ctx.textAlign = 'left'; ctx.font = '700 13px "Noto Sans TC",sans-serif';
  ctx.fillText(`${def.day}　${def.title}`, 26, 37);
  const left = Math.max(0, def.cloudT - G.t);
  const font = (w, px) => { ctx.font = `${w} ${px}px "Noto Sans TC",sans-serif`; };
  if (G.rainT < 0) {
    // 剩幾秒是最要緊的：字放大，最後三秒轉橘紅
    const hot = left <= 3 && G.scene === 'play';
    font(800, 15); ctx.fillText('雲到陽台還有', 26, 65);
    ctx.fillStyle = hot ? '#cf4520' : INK; font(900, 25); ctx.textAlign = 'right'; ctx.fillText(left.toFixed(1), 168, 67);
    ctx.textAlign = 'left'; font(800, 15); ctx.fillText('秒', 173, 65);
  } else { ctx.fillStyle = '#cf4520'; font(800, 16); ctx.fillText('下雨了！掛著的正在變濕', 26, 65); }
  // 雲的進度條
  ctx.fillStyle = '#e4d6bd'; rr(226, 53, 148, 12, 6); ctx.fill();
  ctx.fillStyle = G.rainT >= 0 ? '#46505c' : left <= 3 ? '#e0662f' : '#7d8792'; rr(226, 53, 148 * Math.min(1, G.t / def.cloudT), 12, 6); ctx.fill();
  rr(226, 53, 148, 12, 6); stroke(2);
  ctx.restore();
  // 沙沙的對話框（橫拿時跟著放大，不然字太小）
  const big = spot ? Math.min(1.7, 0.9 / view.s) : 1;
  const b = G.bubble, pop = Ease.outBack(Math.min(1, b.t / 0.35));
  if (b.text) {
    ctx.save(); ctx.translate(20, 572); ctx.scale(pop * big, pop * big);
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
// 現在開著、畫面要讓位給它的說明卡（結果頁蓋滿整個畫面，不用讓）
function openPanel() { return ['scr-title', 'scr-round'].map($).find((p) => p && !p.hidden) || null; }
function show(id) { for (const s of ['scr-title', 'scr-round', 'scr-result']) $(s).hidden = s !== id; }
function showRound(i) {
  const d = ROUNDS[i];
  $('rd-day').textContent = d.day; $('rd-title').textContent = d.title; phrases($('rd-desc'), d.desc);
  G.round = i; G.items = layout(d); G.scene = 'between'; G.t = 0; G.cloudX = -420; G.drops = []; G.saidSoon = false;
  show('scr-round');
}
$('btn-start').onclick = () => { audio(); G.results = []; logPlay('laundry'); showRound(0); };
$('btn-go').onclick = () => { audio(); show(null); G.saidSoon = false; if (G.round === ROUNDS.length - 1) quizUI.preloadFaces(G.results); startRound(G.round); };
$('btn-again').onclick = () => { audio(); G.results = []; logPlay('laundry'); logPlay('laundryagain'); showRound(0); };

// ───────── 結果 ─────────
// 等第與稱號在 grades.js；結果卡、分享、朋友戰帖、個人最佳、縣市大賽都在共用的 ../quiz.js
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
const quizUI = setupQuiz({
  quiz: QUIZ, grades: GRADES, summary, rounds: ROUNDS.length,
  row: (r, i) => ({ a: `收回 ${r.dry}/${r.total} 件乾的`, b: r.beatRain ? `比雨早 ${(ROUNDS[i].cloudT - r.time).toFixed(1)} 秒` : '雨先到' }),
  small: (face) => imgs[face] || imgs.great2, // 小圖沒有這個表情（例如喝茶）就先借一張開心的
  enter: () => { G.scene = 'result'; show('scr-result'); },
  live: () => G.scene === 'result',
});
function showResult() { quizUI.showResult(); }
G.showResult = showResult;
// 開場時讓竿子上先掛第一回合的衣服當背景
G.items = layout(ROUNDS[0]);
requestAnimationFrame(frame);
