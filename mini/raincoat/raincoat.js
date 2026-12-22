// 紅燈 60 秒穿雨衣檢定（沙沙小檢定・天氣系列第 2 件）
// 玩法：騎到一半下雨、剛好紅燈。照畫面下方的指示一步一步穿雨衣（點、連點、左右交替、按住、抓時機套頭），
// 綠燈亮之前穿好。穿越慢淋越濕。三個晚上難度遞增，結束開一張可分享的結果卡（1080×1350）。
import { Ease, Spring } from '../../js/feel.js';
import { COUNTIES, countyName, myCounty, setMyCounty, rallyPoints, addRally, board, logPlay } from '../rally.js';

// ───────── 關卡資料（改數值改這裡；超過 2 倍要在 PR 列出） ─────────
// 每一步：k 種類（tap 點一下／mash 連點 n 下／alt 左右交替 n 下／hold 按住 sec 秒／aim 抓時機）、label 指示、part 完成後穿上哪個部位
const STEP = {
  seat: { k: 'tap', label: '掀開坐墊' },
  take: { k: 'tap', label: '拿出雨衣' },
  takePants: { k: 'tap', label: '拿出雨褲' },
  shake: { k: 'mash', n: 5, label: '連點，把雨衣抖開' },
  head: { k: 'aim', label: '雨衣晃到頭上時點一下', part: 'top' },
  legs: { k: 'alt', n: 6, label: '左右交替，穿褲管', part: 'pants' },
  zip: { k: 'hold', sec: 0.9, label: '按住，拉上拉鍊', part: 'zip' },
  shoeL: { k: 'mash', n: 3, label: '連點，套左腳鞋套', part: 'shoeL' },
  shoeR: { k: 'mash', n: 3, label: '連點，套右腳鞋套', part: 'shoeR' },
  helmetOff: { k: 'tap', label: '先脫安全帽' },
  helmetOn: { k: 'tap', label: '安全帽戴回去', part: 'helmet' },
  close: { k: 'tap', label: '蓋上坐墊' },
};
const ROUNDS = [
  {
    day: '週二 晚上 6:40', title: '第一個晚上・毛毛雨', light: 60, rate: 0.026, swing: 1.6,
    desc: '下班路上開始飄雨，前面剛好紅燈。一件式雨衣，套上去就好。',
    steps: ['seat', 'take', 'shake', 'head', 'close'],
  },
  {
    day: '週四 晚上 7:15', title: '第二個晚上・兩件式', light: 50, rate: 0.036, swing: 2.0,
    desc: '雨變大了。今天帶的是兩件式，褲子先穿，再套上衣、拉拉鍊。',
    steps: ['seat', 'takePants', 'legs', 'take', 'head', 'zip', 'close'],
  },
  {
    day: '週五 晚上 8:02', title: '第三個晚上・西北雨', light: 40, rate: 0.05, swing: 2.5,
    desc: '傾盆大雨，紅燈只剩 40 秒。安全帽要先脫，鞋套也要穿。',
    steps: ['helmetOff', 'seat', 'legs', 'shoeL', 'shoeR', 'take', 'head', 'zip', 'helmetOn', 'close'],
  },
];
const TICK = 3;            // 紅燈倒數每一秒真實時間跳幾秒（60 秒 → 20 秒真實時間）
const LATE_PENALTY = 0.08; // 綠燈亮時還沒穿好，每少一步多濕多少
const AIM_TOL = 0.16;      // 套頭：雨衣離頭多近算套到（0～1 的擺動位置）
const AIM_STUN = 0.45;     // 套歪了要重拉幾秒
// 穿上哪些部位以後，淋到的雨剩多少
const exposure = (p) => Math.max(0.06, 1 - (p.top ? 0.55 : 0) - (p.pants ? 0.2 : 0) - (p.zip ? 0.1 : 0) - (p.shoeL ? 0.05 : 0) - (p.shoeR ? 0.05 : 0));

// ───────── 畫面 ─────────
const W = 400, H = 720;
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
for (const n of ['hi2', 'wow2', 'cry2', 'great2', 'congrats2', 'think2', 'huh2']) { const im = new Image(); im.src = `../art/sasa_${n}.webp`; imgs[n] = im; }

// ───────── 聲音 ─────────
let ac = null, rainGain = null;
function audio() {
  if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
function beep(freq, dur, type = 'triangle', vol = 0.16, slide = 1.6) {
  const a = audio(); if (!a) return;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, a.currentTime); o.frequency.exponentialRampToValueAtTime(freq * slide, a.currentTime + dur * 0.6);
  g.gain.setValueAtTime(vol, a.currentTime); g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + dur);
  o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + dur + 0.02);
}
const sfxTap = (p = 1) => beep(520 * p, 0.12);
const sfxDone = () => { beep(660, 0.12); setTimeout(() => beep(990, 0.16), 90); };
const sfxMiss = () => beep(220, 0.18, 'square', 0.08, 0.8);
function sfxHonk() { const a = audio(); if (!a) return; for (const f of [392, 494]) beep(f, 0.45, 'square', 0.07, 1); }
function rainStart(vol) {
  const a = audio(); if (!a) return;
  const b = a.createBuffer(1, a.sampleRate * 2, a.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = a.createBufferSource(); s.buffer = b; s.loop = true;
  const f = a.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1300;
  rainGain = a.createGain(); rainGain.gain.setValueAtTime(0.001, a.currentTime); rainGain.gain.exponentialRampToValueAtTime(vol, a.currentTime + 0.8);
  s.connect(f).connect(rainGain).connect(a.destination); s.start(); rainGain._src = s;
}
function rainStop() {
  if (!rainGain || !ac) return;
  rainGain.gain.setTargetAtTime(0.0001, ac.currentTime, 0.25);
  const s = rainGain._src; setTimeout(() => { try { s.stop(); } catch { /* 已停 */ } }, 1000); rainGain = null;
}
const buzz = (ms) => { try { navigator.vibrate && navigator.vibrate(ms); } catch { /* 不支援 */ } };

// ───────── 遊戲狀態 ─────────
const G = {
  scene: 'title', round: 0, t: 0, step: 0, prog: 0, parts: {}, wet: 0, light: 60, green: false, endT: 0,
  holding: false, stun: 0, lastAlt: '', drops: [], results: [], misses: 0,
  bob: new Spring(0, 420, 12), btnSq: new Spring(1, 520, 14), flash: 0, say: '',
};
window.__raincoat = G;
const def = () => ROUNDS[G.round];
const cur = () => STEP[def().steps[G.step]];
function startRound(i) {
  G.round = i; G.t = 0; G.step = 0; G.prog = 0; G.parts = {}; G.wet = 0; G.light = ROUNDS[i].light; G.green = false;
  G.endT = 0; G.holding = false; G.stun = 0; G.lastAlt = ''; G.misses = 0; G.scene = 'play'; G.say = '';
  rainStart(0.1 + i * 0.06);
}
function nextStep() {
  const s = cur();
  if (s.part) G.parts[s.part] = true;
  if (def().steps[G.step] === 'helmetOff') G.parts.noHelmet = true;
  if (def().steps[G.step] === 'helmetOn') G.parts.noHelmet = false;
  G.step++; G.prog = 0; G.lastAlt = ''; G.bob.kick(-90); sfxDone(); buzz(15);
  if (G.step >= def().steps.length) finishRound(true);
}

// ───────── 輸入（動作區在下方 y 470～690） ─────────
function toWorld(ev) {
  const r = cv.getBoundingClientRect();
  return { x: ((ev.clientX - r.left) - view.ox) / view.s, y: ((ev.clientY - r.top) - view.oy) / view.s };
}
const BTN = { x: 30, y: 560, w: 340, h: 110 };
const inBtn = (p, b = BTN) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
cv.addEventListener('pointerdown', (ev) => {
  if (G.scene !== 'play' || G.endT) return;
  const p = toWorld(ev), s = cur();
  if (s.k === 'alt') {
    const side = p.x < W / 2 ? 'L' : 'R';
    if (p.y < BTN.y - 20) return;
    if (side === G.lastAlt) { sfxMiss(); G.say = '要左右交替'; return; }
    G.lastAlt = side; G.prog++; sfxTap(side === 'L' ? 1 : 1.2); G.btnSq.value = 0.9; G.bob.kick(side === 'L' ? -40 : 40);
    if (G.prog >= s.n) nextStep();
    return;
  }
  if (!inBtn(p) && s.k !== 'aim') return;
  if (s.k === 'aim' && p.y < BTN.y - 20) return;
  G.btnSq.value = 0.88;
  if (s.k === 'tap') { sfxTap(); nextStep(); }
  else if (s.k === 'mash') { G.prog++; sfxTap(1 + G.prog * 0.08); G.bob.kick(60); if (G.prog >= s.n) nextStep(); }
  else if (s.k === 'hold') { G.holding = true; sfxTap(0.8); }
  else if (s.k === 'aim') {
    if (G.stun > 0) return;
    const off = Math.abs(aimPos());
    if (off <= AIM_TOL) nextStep();
    else { G.stun = AIM_STUN; G.misses++; sfxMiss(); buzz(40); G.say = '套歪了，拉回來再一次'; }
  }
});
const release = () => { G.holding = false; };
cv.addEventListener('pointerup', release); cv.addEventListener('pointercancel', release); cv.addEventListener('pointerleave', release);
// 雨衣擺動位置 -1～1，0＝剛好在頭上
const aimPos = () => Math.sin(G.t * def().swing * Math.PI);
G.aim = aimPos; G.cur = () => cur();

// ───────── 更新 ─────────
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  update(dt); draw();
  requestAnimationFrame(frame);
}
function update(dt) {
  G.bob.step(dt); G.btnSq.target = 1; G.btnSq.step(dt);
  if (G.flash > 0) G.flash -= dt;
  // 雨滴（開場也下，有氣氛）
  const heavy = G.scene === 'play' ? 0.6 + G.round * 0.5 : 0.6;
  G.rainAcc = (G.rainAcc || 0) + 110 * heavy * dt;
  for (; G.rainAcc >= 1; G.rainAcc--) G.drops.push({ x: Math.random() * (W + 80) - 40, y: -20, v: 520 + Math.random() * 200 });
  for (const d of G.drops) { d.y += d.v * dt; d.x -= d.v * dt * 0.12 * (G.scene === 'play' ? G.round * 0.5 : 0.3); }
  G.drops = G.drops.filter((d) => d.y < 470);
  if (G.scene !== 'play') return;
  G.t += dt;
  if (G.endT) { G.endT += dt; if (G.endT > 1.4) { rainStop(); afterRound(); } return; }
  if (G.stun > 0) G.stun -= dt;
  const s = cur();
  if (s.k === 'hold' && G.holding) { G.prog += dt; if (G.prog >= s.sec) { G.holding = false; nextStep(); } }
  else if (s.k === 'hold' && !G.holding) G.prog = Math.max(0, G.prog - dt * 1.5);
  G.wet = Math.min(1, G.wet + def().rate * exposure(G.parts) * (G.parts.noHelmet ? 1.5 : 1) * dt);
  G.light = Math.max(0, def().light - G.t * TICK);
  if (G.light <= 0) finishRound(false);
}
function finishRound(done) {
  if (G.endT) return;
  const left = def().steps.length - G.step;
  if (!done) { G.wet = Math.min(1, G.wet + left * LATE_PENALTY); G.green = true; sfxHonk(); buzz(120); G.say = '綠燈了，後面在按喇叭'; }
  else { G.say = G.light > def().light * 0.4 ? '穿好了，還在等紅燈' : '剛好穿好'; G.flash = 0.4; }
  G.endT = 0.0001;
  const dry = Math.round((1 - G.wet) * 100);
  G.results.push({ done, left, dry, spare: Math.round(G.light), misses: G.misses, score: Math.max(0, Math.min(100, dry - (done ? 0 : 10))) });
}
function afterRound() {
  G.scene = 'between';
  if (G.round + 1 < ROUNDS.length) showRound(G.round + 1); else showResult();
}

// ───────── 畫圖 ─────────
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function stroke(lw = 3) { ctx.lineWidth = lw; ctx.strokeStyle = INK; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke(); }
const COAT = ['#f2c14e', '#6fa8dc', '#e06666'];
function draw() {
  const { s, ox, oy, dpr } = view;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#2d3140'; ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * ox, dpr * oy);
  // 夜裡的街：遠處樓房（往兩邊延伸，寬螢幕不會露底）
  ctx.fillStyle = '#3a3f52'; ctx.fillRect(-2000, 0, W + 4000, 470);
  ctx.fillStyle = '#454b61';
  for (let i = -12; i < 18; i++) { const bx = i * 70 - 10, bh = 150 + ((i * 53) % 90); ctx.fillRect(bx, 330 - bh, 60, bh); }
  ctx.fillStyle = '#f6d57a';
  for (let i = -12; i < 18; i++) for (let j = 0; j < 4; j++) if ((i * 7 + j * 3) % 5 < 2) ctx.fillRect(i * 70 + 4 + (j % 2) * 26, 200 + ((i * 53) % 90) * 0 + j * 28 - ((i * 53) % 90) + 60, 14, 12);
  // 路面
  ctx.fillStyle = '#50566b'; ctx.fillRect(-2000, 330, W + 4000, 140);
  ctx.fillStyle = '#f6efe3'; for (let i = -10; i < 16; i++) ctx.fillRect(i * 60, 400, 34, 6);
  // 紅綠燈與倒數
  drawLight();
  // 機車與沙沙
  drawRider();
  // 雨
  ctx.strokeStyle = 'rgba(220,232,255,.55)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); for (const d of G.drops) { ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + 3, d.y - 14); } ctx.stroke();
  // 下方動作區
  ctx.fillStyle = '#f6efe3'; rr(-2000, 470, W + 4000, 400, 0); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-2000, 470); ctx.lineTo(W + 2000, 470); stroke(4);
  if (G.scene === 'play') drawAction();
  if (G.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${G.flash})`; ctx.fillRect(-2000, 0, W + 4000, H); }
}
function drawLight() {
  const x = 300, y = 70;
  ctx.fillStyle = '#23252e'; rr(x + 22, y + 60, 10, 270, 4); ctx.fill();
  ctx.fillStyle = '#1f2129'; rr(x - 20, y, 96, 70, 12); ctx.fill(); stroke(3);
  const red = !G.green;
  ctx.fillStyle = red ? '#ff5a4f' : '#4a2b2b'; ctx.beginPath(); ctx.arc(x + 6, y + 35, 20, 0, 7); ctx.fill();
  ctx.fillStyle = red ? '#2b3a2e' : '#5bd47a'; ctx.beginPath(); ctx.arc(x + 52, y + 35, 20, 0, 7); ctx.fill();
  // 倒數秒數牌
  ctx.fillStyle = '#1f2129'; rr(x - 20, y + 78, 96, 56, 10); ctx.fill(); stroke(3);
  ctx.fillStyle = red ? '#ff7a6b' : '#5bd47a'; ctx.font = '900 40px "Noto Sans TC",monospace'; ctx.textAlign = 'center';
  ctx.fillText(G.scene === 'play' ? String(Math.ceil(G.light)).padStart(2, '0') : '60', x + 28, y + 121);
}
function drawRider() {
  const bx = 150, by = 400 + G.bob.value * 0.03;
  // 機車（側面平塗）
  ctx.fillStyle = '#2b2b2b'; for (const wx of [bx - 70, bx + 70]) { ctx.beginPath(); ctx.arc(wx, by - 8, 26, 0, 7); ctx.fill(); stroke(3); ctx.fillStyle = '#9aa0ad'; ctx.beginPath(); ctx.arc(wx, by - 8, 9, 0, 7); ctx.fill(); ctx.fillStyle = '#2b2b2b'; }
  ctx.fillStyle = '#e8743b'; ctx.beginPath(); ctx.moveTo(bx - 100, by - 30); ctx.quadraticCurveTo(bx - 100, by - 80, bx - 40, by - 84); ctx.lineTo(bx + 40, by - 84); ctx.lineTo(bx + 90, by - 120); ctx.lineTo(bx + 104, by - 112); ctx.lineTo(bx + 80, by - 30); ctx.closePath(); ctx.fill(); stroke(3);
  // 坐墊（掀開時翹起來）
  const open = G.scene === 'play' && G.step > def().steps.indexOf('seat') && !(def().steps[G.step - 1] === 'close' && G.endT);
  ctx.save(); ctx.translate(bx - 70, by - 88); ctx.rotate(open ? -0.9 : 0);
  ctx.fillStyle = '#3b2a20'; rr(0, -10, 100, 16, 8); ctx.fill(); stroke(2.5); ctx.restore();
  // 沙沙
  const wet = G.wet;
  const face = G.endT ? (G.green ? 'huh2' : wet < 0.3 ? 'great2' : 'think2') : wet > 0.55 ? 'cry2' : G.scene === 'play' ? 'wow2' : 'hi2';
  const im = imgs[face], sz = 150;
  const sx = bx - 70, sy = by - 92 - sz + 26 + Math.sin(G.t * 3) * 1.5;
  const coat = COAT[G.round];
  // 雨衣帽子畫在頭後面，看起來像套在頭上
  if (G.parts.top) { ctx.fillStyle = coat; ctx.beginPath(); ctx.ellipse(sx + sz * 0.5, sy + sz * 0.42, sz * 0.46, sz * 0.4, 0, 0, 7); ctx.fill(); stroke(3); }
  if (im.complete) ctx.drawImage(im, sx, sy, sz, sz);
  // 安全帽
  if (!G.parts.noHelmet) { ctx.fillStyle = '#5b8fd9'; ctx.beginPath(); ctx.ellipse(sx + sz * 0.5, sy + sz * 0.2, sz * 0.3, sz * 0.18, 0, Math.PI, 0); ctx.closePath(); ctx.fill(); stroke(3); }
  // 雨衣：上衣、褲子、鞋套（半透明平塗）
  ctx.globalAlpha = 0.82;
  if (G.parts.top) { ctx.fillStyle = coat; ctx.beginPath(); ctx.moveTo(sx + sz * 0.24, sy + sz * 0.64); ctx.quadraticCurveTo(sx + sz * 0.5, sy + sz * 0.7, sx + sz * 0.76, sy + sz * 0.64); ctx.lineTo(sx + sz * 0.92, sy + sz * 0.98); ctx.lineTo(sx + sz * 0.08, sy + sz * 0.98); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1; stroke(3); ctx.globalAlpha = 0.78;
    if (G.parts.zip) { ctx.beginPath(); ctx.moveTo(sx + sz * 0.5, sy + sz * 0.68); ctx.lineTo(sx + sz * 0.5, sy + sz * 0.96); ctx.globalAlpha = 1; stroke(2); ctx.globalAlpha = 0.78; } }
  if (G.parts.pants) { ctx.fillStyle = coat; rr(sx + sz * 0.62, by - 80, 26, 64, 6); ctx.fill(); ctx.globalAlpha = 1; stroke(2.5); ctx.globalAlpha = 0.78; }
  ctx.globalAlpha = 1;
  if (G.parts.shoeL || G.parts.shoeR) { ctx.fillStyle = '#5bb3a8'; rr(sx + sz * 0.6, by - 22, 34, 14, 6); ctx.fill(); stroke(2.5); }
  // 濕度：頭上滴水
  if (wet > 0.2) { ctx.fillStyle = '#8cc6ff'; for (let i = 0; i < Math.round(wet * 5); i++) { const dx = sx + 30 + i * 22, dy = sy + 10 + ((G.t * 60 + i * 17) % 30); ctx.beginPath(); ctx.ellipse(dx, dy, 3, 5, 0, 0, 7); ctx.fill(); } }
  // 對話泡泡
  if (G.say) { ctx.font = '800 15px "Noto Sans TC",sans-serif'; const tw = ctx.measureText(G.say).width + 24; ctx.fillStyle = '#fffaf1'; rr(20, 120, tw, 34, 14); ctx.fill(); stroke(2.5); ctx.fillStyle = INK; ctx.textAlign = 'left'; ctx.fillText(G.say, 32, 143); }
}
function drawAction() {
  const d = def(), s = cur() || STEP[d.steps[d.steps.length - 1]];
  // 步驟進度點
  const n = d.steps.length, gap = Math.min(34, 320 / n);
  for (let i = 0; i < n; i++) {
    const x = W / 2 - (n - 1) * gap / 2 + i * gap;
    ctx.beginPath(); ctx.arc(x, 494, 8, 0, 7); ctx.fillStyle = i < G.step ? '#2f8f5b' : i === G.step ? '#e8743b' : '#fffaf1'; ctx.fill(); stroke(2);
  }
  // 濕度條
  ctx.fillStyle = INK; ctx.font = '700 13px "Noto Sans TC",sans-serif'; ctx.textAlign = 'left'; ctx.fillText(`淋濕 ${Math.round(G.wet * 100)}%`, 30, 530);
  ctx.fillStyle = '#e4d6bd'; rr(110, 520, 260, 12, 6); ctx.fill();
  ctx.fillStyle = G.wet < 0.3 ? '#6fa8dc' : G.wet < 0.6 ? '#e8a33b' : '#c8402f'; rr(110, 520, 260 * G.wet + 0.1, 12, 6); ctx.fill();
  if (G.endT) return;
  // 指示文字
  ctx.fillStyle = INK; ctx.font = '900 20px "Noto Sans TC",sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(s.label, W / 2, 553);
  const sq = G.btnSq.value;
  ctx.save(); ctx.translate(W / 2, BTN.y + BTN.h / 2); ctx.scale(1 / Math.sqrt(sq), sq); ctx.translate(-W / 2, -(BTN.y + BTN.h / 2));
  if (s.k === 'alt') {
    for (const [side, x] of [['L', BTN.x], ['R', W / 2 + 6]]) {
      const want = G.lastAlt !== side;
      ctx.fillStyle = want ? '#e8743b' : '#fffaf1'; rr(x, BTN.y + 6, BTN.w / 2 - 6, BTN.h - 6, 22); ctx.fill(); stroke(3.5);
      ctx.fillStyle = want ? '#fff' : INK; ctx.font = '900 28px "Noto Sans TC",sans-serif'; ctx.fillText(side === 'L' ? '左' : '右', x + (BTN.w / 2 - 6) / 2, BTN.y + 70);
    }
    ctx.restore(); ctx.fillStyle = INK; ctx.font = '700 13px "Noto Sans TC",sans-serif'; ctx.fillText(`${G.prog}/${s.n}`, W / 2, 700);
    return;
  }
  ctx.fillStyle = '#e8743b'; rr(BTN.x, BTN.y + 6, BTN.w, BTN.h - 6, 26); ctx.fill(); stroke(4);
  ctx.fillStyle = '#fff'; ctx.font = '900 28px "Noto Sans TC",sans-serif';
  if (s.k === 'tap') ctx.fillText('點一下', W / 2, BTN.y + 70);
  else if (s.k === 'mash') ctx.fillText(`連點 ${G.prog}/${s.n}`, W / 2, BTN.y + 70);
  else if (s.k === 'hold') {
    ctx.fillText(G.holding ? '拉……' : '按住', W / 2, BTN.y + 62);
    ctx.fillStyle = 'rgba(255,255,255,.35)'; rr(BTN.x + 30, BTN.y + 76, BTN.w - 60, 12, 6); ctx.fill();
    ctx.fillStyle = '#fff'; rr(BTN.x + 30, BTN.y + 76, (BTN.w - 60) * Math.min(1, G.prog / s.sec) + 0.1, 12, 6); ctx.fill();
  } else if (s.k === 'aim') {
    // 頭的位置在中間，雨衣左右晃
    const cx = W / 2, cy = BTN.y + 58, a = aimPos();
    ctx.fillStyle = 'rgba(255,255,255,.3)'; rr(cx - BTN.w * AIM_TOL / 2 - 14, cy - 34, BTN.w * AIM_TOL + 28, 68, 14); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx, cy, 14, 0, 7); ctx.fill(); stroke(2.5);
    const hx = cx + a * (BTN.w / 2 - 40);
    ctx.globalAlpha = G.stun > 0 ? 0.45 : 1;
    ctx.fillStyle = COAT[G.round]; ctx.beginPath(); ctx.moveTo(hx - 30, cy - 26); ctx.lineTo(hx + 30, cy - 26); ctx.lineTo(hx + 40, cy + 30); ctx.lineTo(hx - 40, cy + 30); ctx.closePath(); ctx.fill(); stroke(3);
    ctx.fillStyle = '#3b2a20'; ctx.beginPath(); ctx.ellipse(hx, cy - 12, 12, 7, 0, 0, 7); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

// ───────── 畫面切換 ─────────
const $ = (id) => document.getElementById(id);
function show(id) { for (const s of ['scr-title', 'scr-round', 'scr-result']) $(s).hidden = s !== id; }
function showRound(i) {
  const d = ROUNDS[i];
  $('rd-day').textContent = d.day; $('rd-title').textContent = d.title; $('rd-desc').textContent = d.desc;
  G.round = i; G.scene = 'between'; G.step = 0; G.parts = {}; G.wet = 0; G.light = d.light; G.green = false; G.say = '';
  show('scr-round');
}
$('btn-start').onclick = () => { audio(); G.results = []; logPlay('raincoat'); showRound(0); };
$('btn-go').onclick = () => { audio(); show(null); startRound(G.round); };
$('btn-again').onclick = () => { G.results = []; logPlay('raincoat'); showRound(0); };

// ───────── 結果卡 ─────────
const GRADES = [
  { min: 90, g: '甲上', name: '雨衣快打旋風', face: 'congrats2', say: '紅燈還沒跳一半，你已經穿好了。' },
  { min: 75, g: '甲', name: '機車通勤老手', face: 'great2', say: '褲管有一點濕，其他完美。' },
  { min: 58, g: '乙', name: '邊騎邊拉拉鍊', face: 'think2', say: '綠燈亮的時候，拉鍊還在半路上。' },
  { min: 40, g: '丙', name: '後面在按喇叭', face: 'huh2', say: '穿到一半綠燈了，後面的人都在等你。' },
  { min: 0, g: '丁', name: '乾脆淋回家', face: 'cry2', say: '算了，反正都濕了。' },
];
function summary() {
  const R = G.results;
  const score = Math.round(R.reduce((a, r) => a + r.score, 0) / R.length);
  const grade = GRADES.find((g) => score >= g.min);
  const notes = [];
  if (R.some((r) => r.misses >= 2)) notes.push('套頭套歪好幾次，雨衣的帽子很會跑。');
  if (R[2] && !R[2].done) notes.push('鞋套最難穿，大家都這樣。');
  if (R.every((r) => r.done)) notes.push('三個晚上都在綠燈前穿好。');
  return { score, grade, notes, R };
}
const SHARE_URL = 'https://sasa-games.web.app/mini/raincoat/';
function wrap(x, text, tx, ty, maxW, lh) {
  let line = '', y = ty;
  for (const ch of text) { if (x.measureText(line + ch).width > maxW && line) { x.fillText(line, tx, y); line = ch; y += lh; } else line += ch; }
  x.fillText(line, tx, y);
}
function makeCard() {
  const { score, grade, notes, R } = summary();
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1350;
  const x = c.getContext('2d');
  const sans = '"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif';
  const serif = '"Noto Serif TC","Songti TC","PMingLiU",serif';
  x.fillStyle = '#f6efe3'; x.fillRect(0, 0, 1080, 1350);
  x.lineWidth = 8; x.strokeStyle = INK; x.strokeRect(40, 40, 1000, 1270);
  x.lineWidth = 3; x.strokeRect(58, 58, 964, 1234);
  x.fillStyle = INK; x.textAlign = 'left';
  x.font = `700 34px ${sans}`; x.fillText('沙沙天氣台　檢定成績單', 100, 140);
  x.font = `500 28px ${sans}`; x.fillStyle = '#e8743b'; x.fillText('紅燈 60 秒穿雨衣檢定', 100, 186);
  x.beginPath(); x.moveTo(100, 214); x.lineTo(980, 214); x.strokeStyle = INK; x.lineWidth = 3; x.stroke();
  x.save(); x.translate(820, 360); x.rotate(-0.12);
  x.strokeStyle = '#c8402f'; x.lineWidth = 9; x.beginPath(); x.arc(0, 0, 118, 0, 7); x.stroke();
  x.lineWidth = 3; x.beginPath(); x.arc(0, 0, 100, 0, 7); x.stroke();
  x.fillStyle = '#c8402f'; x.textAlign = 'center'; x.font = `900 ${grade.g.length > 1 ? 74 : 96}px ${serif}`; x.fillText(grade.g, 0, 30);
  x.restore();
  x.fillStyle = INK; x.textAlign = 'left';
  x.font = `500 30px ${sans}`; x.fillText('你的穿雨衣稱號', 100, 290);
  x.font = `900 88px ${serif}`; x.fillText(grade.name, 96, 400);
  x.font = `700 40px ${sans}`; x.fillText(`乾爽度 ${score}%`, 100, 470);
  const days = ['週二', '週四', '週五'];
  R.forEach((r, i) => {
    const y = 560 + i * 118;
    x.fillStyle = '#fffaf1'; x.fillRect(100, y - 62, 880, 96); x.strokeStyle = INK; x.lineWidth = 3; x.strokeRect(100, y - 62, 880, 96);
    x.fillStyle = INK; x.font = `800 34px ${sans}`; x.fillText(days[i], 130, y);
    x.font = `500 30px ${sans}`;
    x.fillText(`身上乾的 ${r.dry}%`, 270, y);
    x.fillText(r.done ? `紅燈還剩 ${r.spare} 秒` : `綠燈了，還差 ${r.left} 步`, 620, y);
    x.fillStyle = '#e4d6bd'; x.fillRect(130, y + 14, 820, 10);
    x.fillStyle = r.score >= 75 ? '#2f8f5b' : r.score >= 50 ? '#e8a33b' : '#c8402f'; x.fillRect(130, y + 14, 820 * r.score / 100, 10);
  });
  const im = imgs[grade.face];
  if (im && im.complete) x.drawImage(im, 90, 920, 260, 260);
  x.fillStyle = '#fffaf1'; x.fillRect(370, 950, 610, 150); x.strokeStyle = INK; x.lineWidth = 4; x.strokeRect(370, 950, 610, 150);
  x.fillStyle = INK; x.font = `700 34px ${sans}`; wrap(x, grade.say, 396, 1008, 560, 46);
  x.font = `500 26px ${sans}`;
  notes.slice(0, 2).forEach((n, i) => wrap(x, '・' + n, 370, 1150 + i * 40, 620, 34));
  x.font = `500 26px ${sans}`; x.fillStyle = '#7a6a5c'; x.textAlign = 'center';
  x.fillText('你也來穿穿看　sasa-games.web.app/mini/raincoat', 540, 1268);
  return c;
}
let cardBlob = null;
function showResult() {
  const c = makeCard();
  $('res-img').src = c.toDataURL('image/png');
  cardBlob = null; c.toBlob((b) => { cardBlob = b; }, 'image/png');
  show('scr-result'); G.scene = 'result';
  rallyBox();
}

// ───────── 縣市大賽（跟收衣服同一套） ─────────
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
  p.textContent = ok ? `你替${countyName(c)}加了 ${pts} 分。` + (rank ? `${countyName(c)}本週第 ${rank} 名。` : '') : '天氣台今天連不上，分數先沒加到，晚點再玩一次。';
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
function changeCounty() {
  const box = $('rally');
  box.innerHTML = '<h3>換縣市</h3><p>這次的分數已經加過了，下次玩就替新的縣市加分。</p><select id="rally-pick"></select><button class="btn" id="rally-save" type="button">記住這個縣市</button>';
  const sel = $('rally-pick');
  for (const [k, n] of COUNTIES) { const o = document.createElement('option'); o.value = k; o.textContent = n; o.selected = k === myCounty(); sel.appendChild(o); }
  $('rally-save').onclick = () => { setMyCounty(sel.value); box.querySelector('p').textContent = `好，下次替${countyName(sel.value)}加分。`; };
}
$('btn-save').onclick = () => { const a = document.createElement('a'); a.href = $('res-img').src; a.download = '穿雨衣檢定結果.png'; a.click(); };
$('btn-share').onclick = async () => {
  const { grade, score } = summary();
  const text = `我的紅燈 60 秒穿雨衣檢定：${grade.name}（乾爽度 ${score}%）。綠燈亮之前你穿得好嗎？`;
  try {
    if (cardBlob && navigator.canShare) {
      const file = new File([cardBlob], 'raincoat.png', { type: 'image/png' });
      if (navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text: text + ' ' + SHARE_URL }); return; }
    }
    if (navigator.share) { await navigator.share({ text, url: SHARE_URL }); return; }
    await navigator.clipboard.writeText(text + ' ' + SHARE_URL);
    $('btn-share').textContent = '已複製連結';
  } catch { /* 使用者取消分享 */ }
};
requestAnimationFrame(frame);
void Ease;
