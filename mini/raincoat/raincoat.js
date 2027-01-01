// 紅燈 60 秒穿雨衣檢定（沙沙小檢定・天氣系列第 2 件）
// 玩法：騎到一半下雨、剛好紅燈。照畫面下方的指示一步一步穿雨衣（點、連點、左右交替、按住、抓時機套頭），
// 綠燈亮之前穿好。穿越慢淋越濕。三個晚上難度遞增，結束開一張可分享的結果卡（1080×1350）。
import '../compat.js';
import { Ease, Spring } from '../../js/feel.js';
import { logPlay } from '../rally.js';
// 下面兩行的 ?v= 是那個檔的內容雜湊，由 mini/tests/stamp_versions.cjs 蓋上去（改了 quiz.js 或 grades.js 要重跑，測試會擋）。
// 網址跟著內容變，瀏覽器裡還留著舊模組的人才不會拿到「新程式配舊設定」。
import { setupQuiz } from '../quiz.js?v=809eb69f';
import { Backdrop, Aside, Pace, dprCap, phrases, drawLit } from '../scene.js?v=43d738a4';
import { QUIZ, GRADES, gradeOf } from './grades.js?v=961ad875';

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
const END_SHOW = 1.9;      // 每晚結束後停幾秒給玩家看這一晚的成績
const LATE_PENALTY = 0.08; // 綠燈亮時還沒穿好，每少一步多濕多少
const AIM_TOL = 0.16;      // 套頭：雨衣離頭多近算套到（0～1 的擺動位置）
const AIM_STUN = 0.45;     // 套歪了要重拉幾秒
// 穿上哪些部位以後，淋到的雨剩多少
const exposure = (p) => Math.max(0.06, 1 - (p.top ? 0.55 : 0) - (p.pants ? 0.2 : 0) - (p.zip ? 0.1 : 0) - (p.shoeL ? 0.05 : 0) - (p.shoeR ? 0.05 : 0));

// ───────── 畫面 ─────────
const W = 400, H = 720;
const INK = '#3b2a20';
const cv = document.getElementById('cv');
let ctx = cv.getContext('2d', { alpha: false }); // 每一格都整張畫滿，不用透明，貼圖比較快
let view = { s: 1, ox: 0, oy: 0, dpr: 1 };
const pace = new Pace();
// 下方動作區（進度點、指示、大按鈕）放在哪：平常跟場景同一個比例；手機橫拿場景縮得很小，就搬到右邊空位放大，大拇指才好按
let act = { s: 1, x: 0, y: 0 };
function resize() {
  const dpr = dprCap(pace.tier);
  const cw = innerWidth, ch = innerHeight;
  cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
  const s = Math.min(cw / W, ch / H);
  view = { s, ox: (cw - W * s) / 2, oy: (ch - H * s) / 2, dpr };
  act = { s, x: view.ox, y: view.oy };
  if (s < 0.8 && view.ox > 230) { const k = Math.min(1, (view.ox - 14) / 384); act = { s: k, x: cw - 10 - 392 * k, y: ch - 12 - 712 * k }; }
}
// 手繪的雨夜路口。基準線是對街人行道的路緣；圖的下緣淡進柏油的顏色，整片地面都是濕的馬路
const street = new Backdrop({
  tall: { src: 'bg_tall.webp?v=a191437e', key: 0.64 }, wide: { src: 'bg_wide.webp?v=32991253', key: 0.704 },
  y: 388, reach: 690, floor: '#1d2130', veil: 'rgba(24,28,56,.14)',
});
const aside = new Aside({ bottom: 450, maxUp: 104 });
addEventListener('resize', resize); resize();
const imgs = {};
for (const n of ['hi2', 'wow2', 'cry2', 'great2', 'think2', 'huh2']) { const im = new Image(); im.src = `../art/sasa_${n}.webp`; imgs[n] = im; }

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
  bob: new Spring(0, 420, 12), btnSq: new Spring(1, 520, 14), flash: 0, say: '', sayT: 0,
  on: {}, fx: [], rings: [], // on：每個部位穿上去多久了（畫彈一下用）；fx：完成一步的小星星；rings：雨打在路面的漣漪
  seat: new Spring(0, 300, 15), face: 'hi2', // seat：坐墊掀開多少（0 蓋著、1 全開）；face：現在的表情
};
window.__raincoat = G; // 給自動試玩測試讀狀態（測試也用 G.showResult 直接開結果頁）
const def = () => ROUNDS[G.round];
const cur = () => STEP[def().steps[G.step]];
// 正在穿的那個部位穿到幾成（0～1；不是在穿它、或還沒開始就是 0），畫「一點一點穿上去」用
function doing(part) {
  if (G.scene !== 'play' || G.endT) return 0;
  const s = cur();
  return s && s.part === part && G.prog > 0 ? Math.min(1, G.prog / (s.n || s.sec)) : 0;
}
function startRound(i) {
  G.round = i; G.t = 0; G.step = 0; G.prog = 0; G.parts = {}; G.wet = 0; G.light = ROUNDS[i].light; G.green = false;
  G.endT = 0; G.holding = false; G.stun = 0; G.lastAlt = ''; G.misses = 0; G.scene = 'play'; G.say = ''; G.on = {}; G.fx = [];
  rainStart(0.1 + i * 0.06);
}
// 沙沙頭上的提示（幾秒後自己消失）
function say(text) { G.say = text; G.sayT = 1.8; }
function nextStep() {
  const s = cur(), key = def().steps[G.step];
  if (s.part) { G.parts[s.part] = true; G.on[s.part] = 0; }
  if (key === 'helmetOff') G.parts.noHelmet = true;
  if (key === 'helmetOn') G.parts.noHelmet = false;
  // 完成一步：穿在身上的在沙沙身上冒星星，其他（坐墊、拿東西）在機車坐墊上冒
  sparkle(...(s.part && s.part !== 'helmet' ? P(0.45, 0.7) : s.part === 'helmet' || key === 'helmetOff' ? P(0.455, 0.14) : [SEAT.x, SEAT.y]));
  G.step++; G.prog = 0; G.lastAlt = ''; G.bob.kick(-90); sfxDone(); buzz(15);
  if (G.step >= def().steps.length) finishRound(true);
}

// ───────── 輸入（動作區在下方 y 470～690） ─────────
function toWorld(ev) {
  const r = cv.getBoundingClientRect();
  return { x: ((ev.clientX - r.left) - act.x) / act.s, y: ((ev.clientY - r.top) - act.y) / act.s };
}
const BTN = { x: 30, y: 560, w: 340, h: 110 };
const inBtn = (p, b = BTN) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
cv.addEventListener('pointerdown', (ev) => {
  if (G.scene !== 'play' || G.endT) return;
  const p = toWorld(ev), s = cur();
  if (s.k === 'alt') {
    const side = p.x < W / 2 ? 'L' : 'R';
    if (p.y < BTN.y - 20) return;
    if (side === G.lastAlt) { sfxMiss(); say('要左右交替'); return; }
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
    else { G.stun = AIM_STUN; G.misses++; sfxMiss(); buzz(40); say('套歪了，拉回來再一次'); }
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
  const tier = pace.tier; if (pace.step(now) !== tier) resize();
  aside.step(dt, view, openPanel());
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
  G.drops = G.drops.filter((d) => d.y < H + 90);
  // 雨打在路面的漣漪、完成一步的小星星
  G.ringAcc = (G.ringAcc || 0) + 16 * heavy * dt;
  for (; G.ringAcc >= 1; G.ringAcc--) G.rings.push({ x: Math.random() * (W + 120) - 60, y: ROAD + 10 + Math.random() * (H - ROAD - 20), t: 0 });
  for (const r of G.rings) r.t += dt;
  G.rings = G.rings.filter((r) => r.t < 0.6);
  for (const f of G.fx) { f.t += dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 260 * dt; }
  G.fx = G.fx.filter((f) => f.t < 0.55);
  for (const k in G.on) G.on[k] += dt;
  if (G.sayT > 0) { G.sayT -= dt; if (G.sayT <= 0) G.say = ''; }
  G.seat.target = G.scene === 'play' && did('seat') && !did('close') ? 1 : 0; G.seat.step(dt);
  const face = faceNow();
  if (face !== G.face) { G.face = face; G.bob.kick(-50); }
  if (G.scene !== 'play') return;
  G.t += dt;
  if (G.endT) { G.endT += dt; if (G.endT > END_SHOW) { rainStop(); afterRound(); } return; }
  if (G.stun > 0) G.stun -= dt;
  const s = cur();
  if (s.k === 'hold' && G.holding) { G.prog += dt; if (G.prog >= s.sec) { G.holding = false; nextStep(); } }
  else if (s.k === 'hold' && !G.holding) G.prog = Math.max(0, G.prog - dt * 1.5);
  G.wet = Math.min(1, G.wet + def().rate * exposure(G.parts) * (G.parts.noHelmet ? 1.5 : 1) * dt);
  const before = Math.ceil(G.light);
  G.light = Math.max(0, def().light - G.t * TICK);
  // 最後 5 秒每跳一秒滴一聲，越來越急
  const now = Math.ceil(G.light);
  if (now < before && now <= 5 && now > 0) beep(880 + (5 - now) * 60, 0.06, 'square', 0.05, 1);
  if (G.light <= 0) finishRound(false);
}
function finishRound(done) {
  if (G.endT) return;
  const left = def().steps.length - G.step;
  // 這一晚的結語畫在下方動作區（字大、看得清楚），不放沙沙頭上的小泡泡
  G.sayT = 0; G.holding = false;
  if (!done) { G.wet = Math.min(1, G.wet + left * LATE_PENALTY); G.green = true; sfxHonk(); buzz(120); G.say = '綠燈了，後面在按喇叭'; }
  else { G.say = G.light > def().light * 0.4 ? '穿好了，還在等紅燈' : '剛好穿好'; G.flash = 0.4; sparkle(...P(0.45, 0.5), 10); }
  G.endT = 0.0001;
  const dry = Math.round((1 - G.wet) * 100);
  G.results.push({ done, left, dry, spare: Math.round(G.light), misses: G.misses, score: Math.max(0, Math.min(100, dry - (done ? 0 : 10))) });
}
function afterRound() {
  G.scene = 'between';
  if (G.round + 1 < ROUNDS.length) showRound(G.round + 1); else showResult();
}

// ───────── 畫圖 ─────────
// 畫風跟沙沙貼圖一致：平塗、深咖啡粗線、少量亮部。座標都是 400×720 的世界座標（重要的東西不要畫出 0～400 以外，窄手機會切掉）。
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function stroke(lw = 3, color = INK) { ctx.lineWidth = lw; ctx.strokeStyle = color; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke(); }
function paint(color, lw = 3) { ctx.fillStyle = color; ctx.fill(); stroke(lw); }
// 三個晚上的雨衣：[主色, 暗部, 亮部]
const COAT = [['#f2c14e', '#d9a02c', '#fbe29a'], ['#6fa8dc', '#4b86bf', '#bcd9f3'], ['#e06666', '#bf4a4a', '#f4abab']];
const ROAD = 392;                                // 人行道和馬路的交界
const GROUND = 432;                              // 沙沙腳踩的地面
const SZ = 190, SX = 26, SY = GROUND + 8 - SZ;   // 沙沙貼圖的框（腳底大約在框的 96%）
const P = (u, v) => [SX + u * SZ, SY + v * SZ];  // 貼圖裡的相對位置 → 世界座標
const SEAT = { x: 252, y: 334 };                 // 機車坐墊中間
const rnd = (n) => (((n * 2654435761) >>> 0) % 1000) / 1000; // 固定的亂數（每棟樓、每扇窗每次都一樣）
function sparkle(x, y, n = 6) {
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + Math.random() * 0.6, v = 90 + Math.random() * 70; G.fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, t: 0, r: 5 + Math.random() * 4 }); }
}
// 這一步做完了沒（這一晚沒有這一步就當沒有）
const did = (key) => { const i = def().steps.indexOf(key); return i >= 0 && G.step > i; };
const twoPiece = () => def().steps.includes('legs');

function draw() {
  const { s, ox, oy, dpr } = view, cx = ox + aside.x, cy = oy + aside.y;
  const world = () => ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * cx, dpr * cy);
  // 背景圖還沒到（或正在淡進來）：先用純色的夜空和馬路頂著，可以直接玩
  if (!(street.pick(cv) && street.born && performance.now() - street.born > 400)) {
    world();
    ctx.fillStyle = '#343a56'; ctx.fillRect(-2000, -2000, W + 4000, 2000 + ROAD);
    ctx.fillStyle = '#1d2130'; ctx.fillRect(-2000, ROAD, W + 4000, 2000);
  }
  street.draw(ctx, cv, view, 0, aside.y);
  world();
  drawStreet();
  drawLight();
  if (G.green) drawHonk();
  drawReflection();
  const seat = Math.round(Math.max(0, G.seat.value) * 60) / 60;
  baked('scooter', [G.scene, G.round, G.step, seat, !!G.parts.noHelmet, !!doing('pants')], [180, 238, 344, 202], () => drawScooter(seat));
  drawSasa();
  // 完成一步的小星星
  for (const f of G.fx) {
    const k = 1 - f.t / 0.55, r = f.r * (0.6 + 0.4 * k);
    ctx.globalAlpha = Math.min(1, k * 1.6); ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + f.t * 3, q = i % 2 ? r * 0.42 : r; ctx.lineTo(f.x + Math.cos(a) * q, f.y + Math.sin(a) * q); }
    ctx.closePath(); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // 雨：遠近兩層，鋪滿整個畫面；越晚的關卡越斜
  const wide = Math.max(1, innerWidth / s / (W + 80)), lean = 0.12 + (G.scene === 'play' ? G.round * 0.09 : 0.06);
  for (const [near, color, lw, len] of [[0, 'rgba(190,206,240,.34)', 1.3, 13], [1, 'rgba(222,233,255,.62)', 1.8, 22]]) {
    ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.beginPath();
    G.drops.forEach((d, i) => { if (i % 2 !== near) return; const x = (d.x - W / 2) * wide + W / 2; ctx.moveTo(x, d.y); ctx.lineTo(x + len * lean, d.y - len); });
    ctx.stroke();
  }
  if (G.say && !G.endT) drawSay();
  // 下方動作區：半透明深色底，看得到後面的濕馬路
  if (G.scene === 'play') {
    ctx.setTransform(dpr * act.s, 0, 0, dpr * act.s, dpr * act.x, dpr * act.y);
    rr(8, 474, 384, 238, 26); ctx.fillStyle = 'rgba(22,26,44,.86)'; ctx.fill(); stroke(2.5, 'rgba(255,240,214,.5)');
    drawAction();
  }
  if (G.flash > 0) { world(); ctx.fillStyle = `rgba(255,255,255,${G.flash})`; ctx.fillRect(-2000, -400, W + 4000, H + 1000); }
}

// 沒在動的東西先畫好存起來，每一格只貼圖（沒有顯示卡加速的電腦差很多）。
// key 變了才重畫；box＝世界座標的範圍 [x, y, 寬, 高]；scale 記在 key 裡，轉向、降畫質會自己重畫
const layers = {};
function baked(name, key, [x, y, w, h], fn) {
  const S = view.s * view.dpr, k = `${key}|${S}`;
  const l = layers[name] || (layers[name] = { c: document.createElement('canvas'), key: '' });
  if (l.key !== k) {
    l.key = k; l.c.width = Math.ceil(w * S); l.c.height = Math.ceil(h * S);
    const main = ctx; ctx = l.c.getContext('2d'); ctx.setTransform(S, 0, 0, S, -x * S, -y * S);
    try { fn(); } finally { ctx = main; }
  }
  ctx.drawImage(l.c, x, y, l.c.width / S, l.c.height / S);
}

// 一團往外淡掉的光（先畫好存起來，每一格只貼圖）
const glows = {};
function glow(x, y, rx, ry, rgb, a) {
  if (!glows[rgb]) {
    const c = document.createElement('canvas'); c.width = c.height = 96; const g2 = c.getContext('2d'), g = g2.createRadialGradient(48, 48, 2, 48, 48, 48);
    g.addColorStop(0, `rgba(${rgb},1)`); g.addColorStop(0.4, `rgba(${rgb},.38)`); g.addColorStop(1, `rgba(${rgb},0)`); g2.fillStyle = g; g2.fillRect(0, 0, 96, 96); glows[rgb] = c;
  }
  ctx.globalAlpha = a; ctx.drawImage(glows[rgb], x - rx, y - ry, rx * 2, ry * 2); ctx.globalAlpha = 1;
}
const lampRgb = () => (G.green ? '91,222,130' : '255,92,76');

// 路燈、紅綠燈照在濕馬路上的光、雨打出來的漣漪（房子和馬路是手繪背景）
function drawStreet() {
  // 路燈：燈柱在左邊，光灑在沙沙身上
  baked('lamp', '', [-32, 90, 268, 364], () => {
  const cone = ctx.createLinearGradient(0, 120, 0, 450);
  cone.addColorStop(0, 'rgba(255,222,150,.34)'); cone.addColorStop(1, 'rgba(255,222,150,0)');
  ctx.fillStyle = cone; ctx.beginPath(); ctx.moveTo(54, 122); ctx.lineTo(84, 122); ctx.lineTo(232, 450); ctx.lineTo(-30, 450); ctx.closePath(); ctx.fill();
  const pole = ctx.createLinearGradient(11, 0, 20, 0); pole.addColorStop(0, '#1c202c'); pole.addColorStop(0.45, '#56607a'); pole.addColorStop(1, '#1c202c');
  ctx.fillStyle = pole; ctx.fillRect(11, 120, 9, ROAD - 116); rr(5, ROAD - 8, 21, 12, 4); ctx.fillStyle = '#232838'; ctx.fill();
  ctx.beginPath(); ctx.moveTo(15, 124); ctx.quadraticCurveTo(16, 102, 44, 106); ctx.lineTo(62, 110); stroke(6, '#2a3042');
  rr(46, 106, 44, 14, 7); ctx.fillStyle = '#2a3042'; ctx.fill();
  rr(53, 115, 30, 8, 4); ctx.fillStyle = '#ffe9b0'; ctx.fill(); glow(68, 120, 40, 26, '255,226,160', 0.8);
  });
  glow(hxOf(), GROUND + 2, 130, 22, '255,214,140', 0.42);
  // 紅綠燈的顏色映在地上，一路往下拖長
  const rgb = lampRgb(), lx = G.green ? 366 : 326;
  glow(lx, 470, 34, 110, rgb, 0.5);
  for (let i = 0; i < 6; i++) { ctx.fillStyle = `rgba(${rgb},${0.42 - i * 0.05})`; rr(lx - 15 + i * 1.5 + Math.sin(G.t * 2.4 + i * 1.7) * 3, ROAD + 10 + i * 13, 30 - i * 3, 3.4, 1.7); ctx.fill(); }
  // 雨打在路面的漣漪
  ctx.lineWidth = 1.4;
  const wide = Math.max(1, innerWidth / view.s / (W + 120));
  for (const r of G.rings) {
    const k = r.t / 0.6, x = (r.x - W / 2) * wide + W / 2;
    ctx.strokeStyle = `rgba(222,233,255,${0.5 * (1 - k)})`;
    ctx.beginPath(); ctx.ellipse(x, r.y, 3 + 14 * k, (3 + 14 * k) * 0.32, 0, 0, 7); ctx.stroke();
  }
}
const hxOf = () => P(0.455, 0)[0];
// 沙沙和機車在濕路面上的倒影（很淡，往下壓扁）
function drawReflection() {
  const im = imgs[G.face] || imgs.hi2;
  ctx.save(); ctx.translate(0, GROUND + 4); ctx.scale(1, -0.55); ctx.globalAlpha = 0.2;
  if (im.complete && im.naturalWidth) ctx.drawImage(im, SX, -SZ + 6, SZ, SZ);
  ctx.restore();
  ctx.fillStyle = 'rgba(232,116,59,.2)'; ctx.beginPath(); ctx.ellipse(262, GROUND + 16, 56, 12, 0, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(344, GROUND + 14, 22, 14, 0, 0, 7); ctx.fill();
}

// 紅綠燈與倒數秒數（最後 10 秒每跳一秒彈一下）
function drawLight() {
  const red = !G.green, playing = G.scene === 'play' && !G.endT, hurry = playing && G.light <= 10;
  const pole = ctx.createLinearGradient(341, 0, 351, 0); pole.addColorStop(0, '#1c202c'); pole.addColorStop(0.45, '#56607a'); pole.addColorStop(1, '#1c202c');
  ctx.fillStyle = pole; rr(341, 106, 10, ROAD - 102, 4); ctx.fill();
  rr(331, ROAD - 8, 30, 12, 4); ctx.fillStyle = '#232838'; ctx.fill();
  // 亮的那顆照亮周圍的雨夜，快綠燈時一閃一閃
  glow(red ? 326 : 366, 79, 78, 78, lampRgb(), hurry ? 0.4 + 0.3 * (G.light - Math.floor(G.light)) : 0.42);
  rr(300, 50, 92, 58, 14); paint('#1f2330'); rr(304, 53, 84, 8, 4); ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fill();
  for (const [x, on, hi, lo, off] of [[326, red, '#ff8a74', '#f0402f', '#4a2b2f'], [366, !red, '#9af0ae', '#35b862', '#22372c']]) {
    ctx.beginPath(); ctx.arc(x, 79, 18, 0, 7);
    if (on) { const g = ctx.createRadialGradient(x - 5, 73, 2, x, 79, 19); g.addColorStop(0, hi); g.addColorStop(1, lo); ctx.fillStyle = g; } else ctx.fillStyle = off;
    ctx.fill(); stroke(2, '#12151f');
    ctx.beginPath(); ctx.arc(x, 78, 20, Math.PI * 1.08, Math.PI * 1.92); stroke(4, '#12151f');
  }
  ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.ellipse((red ? 326 : 366) - 6, 72, 5, 3.4, -0.6, 0, 7); ctx.fill();
  rr(310, 116, 72, 54, 12); paint('#1f2330');
  const pop = hurry ? 1 + 0.22 * Math.pow(G.light - Math.floor(G.light), 2) : 1;
  ctx.save(); ctx.translate(346, 144); ctx.scale(pop, pop);
  ctx.fillStyle = red ? (hurry ? '#ffb1a6' : '#ff8272') : '#6fe08c'; ctx.font = '900 38px "Noto Sans TC",monospace'; ctx.textAlign = 'center';
  ctx.fillText(String(Math.ceil(G.light)).padStart(2, '0'), 0, 14);
  ctx.restore();
}

// 綠燈了：後面的車在按喇叭
function drawHonk() {
  const t = G.endT;
  for (const [x, y, r, at] of [[40, 214, 27, 0], [84, 180, 21, 0.22], [30, 158, 16, 0.44]]) {
    if (t < at) continue;
    const k = Ease.outBack((t - at) / 0.25), sh = Math.sin(G.t * 46 + x) * 1.6;
    ctx.save(); ctx.translate(x + sh, y); ctx.scale(k, k); ctx.rotate(-0.12);
    ctx.beginPath();
    for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2, q = i % 2 ? r * 0.76 : r; ctx.lineTo(Math.cos(a) * q, Math.sin(a) * q); }
    ctx.closePath(); paint('#ffd84a', 2.5);
    ctx.fillStyle = INK; ctx.font = `900 ${Math.round(r * 0.9)}px "Noto Sans TC",sans-serif`; ctx.textAlign = 'center'; ctx.fillText('叭', 0, r * 0.32);
    ctx.restore();
  }
}

// 機車（側面，車頭朝右，停在沙沙後面）。坐墊掀開時往前翹，置物箱裡看得到還沒拿的雨衣。
function drawScooter(open) {
  const DARK = '#2b2b33';
  // 烤漆：上面受路燈的光、下面暗下去
  const BODY = ctx.createLinearGradient(0, 314, 0, 402); BODY.addColorStop(0, '#f79a5c'); BODY.addColorStop(0.4, '#e57138'); BODY.addColorStop(1, '#b14c20');
  const BODY_D = ctx.createLinearGradient(0, 372, 0, 404); BODY_D.addColorStop(0, '#d9692f'); BODY_D.addColorStop(1, '#94401d');
  const c = COAT[G.round];
  ctx.fillStyle = 'rgba(20,22,32,.34)'; ctx.beginPath(); ctx.ellipse(296, 426, 98, 8, 0, 0, 7); ctx.fill();
  for (const wx of [232, 360]) { ctx.fillStyle = 'rgba(12,14,26,.55)'; ctx.beginPath(); ctx.ellipse(wx, 425, 25, 5, 0, 0, 7); ctx.fill(); }
  // 車頭燈的光：越遠越淡（電腦、平板的畫面比 400 寬，光束尾端看得到，不能是一刀切的硬邊）
  const beam = ctx.createLinearGradient(368, 0, 520, 0);
  beam.addColorStop(0, 'rgba(255,243,196,.24)'); beam.addColorStop(0.55, 'rgba(255,243,196,.1)'); beam.addColorStop(1, 'rgba(255,243,196,0)');
  ctx.fillStyle = beam;
  ctx.beginPath(); ctx.moveTo(368, 326); ctx.lineTo(368, 340); ctx.lineTo(520, 392); ctx.lineTo(520, 286); ctx.closePath(); ctx.fill();
  // 輪子
  for (const wx of [232, 360]) {
    ctx.beginPath(); ctx.arc(wx, 402, 22, 0, 7); paint(DARK);
    ctx.beginPath(); ctx.arc(wx, 402, 16, Math.PI * 1.1, Math.PI * 1.7); stroke(2, 'rgba(255,255,255,.28)');
    ctx.beginPath(); ctx.arc(wx, 402, 9, 0, 7); paint('#c9ced8', 2.5);
    for (let i = 0; i < 5; i++) { const a = i * 1.257 + 0.3; ctx.beginPath(); ctx.moveTo(wx + Math.cos(a) * 3, 402 + Math.sin(a) * 3); ctx.lineTo(wx + Math.cos(a) * 7, 402 + Math.sin(a) * 7); stroke(1.6, '#7b8494'); }
  }
  // 前土除、車頭
  ctx.beginPath(); ctx.moveTo(334, 398); ctx.quadraticCurveTo(360, 362, 388, 398); ctx.lineTo(379, 400); ctx.quadraticCurveTo(360, 378, 344, 400); ctx.closePath(); paint(BODY_D);
  ctx.beginPath(); ctx.moveTo(338, 402); ctx.lineTo(329, 336); ctx.quadraticCurveTo(328, 317, 344, 315); ctx.lineTo(355, 317);
  ctx.quadraticCurveTo(370, 326, 366, 345); ctx.lineTo(357, 388); ctx.quadraticCurveTo(353, 402, 338, 402); ctx.closePath(); paint(BODY);
  ctx.beginPath(); ctx.moveTo(337, 324); ctx.quadraticCurveTo(334, 350, 341, 382); stroke(3.5, 'rgba(255,236,206,.5)');
  ctx.beginPath(); ctx.ellipse(363, 333, 5, 8, 0.15, 0, 7); paint('#fff3c4', 2.5); glow(368, 334, 26, 22, '255,243,196', 0.6);
  // 踏板、後車身（輪拱挖掉）
  rr(296, 389, 48, 13, 6); paint(BODY_D);
  ctx.beginPath(); ctx.moveTo(200, 366); ctx.quadraticCurveTo(196, 344, 218, 342); ctx.lineTo(292, 344); ctx.quadraticCurveTo(305, 346, 305, 360);
  ctx.lineTo(305, 394); ctx.lineTo(268, 398); ctx.quadraticCurveTo(264, 373, 236, 372); ctx.quadraticCurveTo(210, 373, 206, 396); ctx.lineTo(200, 394); ctx.closePath(); paint(BODY);
  ctx.fillStyle = '#fff1dc'; rr(226, 356, 60, 5, 2.5); ctx.fill();
  ctx.beginPath(); ctx.moveTo(210, 349); ctx.lineTo(288, 349); stroke(2.5, 'rgba(255,236,206,.5)');
  // 尾燈
  ctx.fillStyle = 'rgba(255,90,79,.25)'; ctx.beginPath(); ctx.arc(199, 357, 13, 0, 7); ctx.fill();
  rr(195, 351, 8, 12, 3); paint('#ff5a4f', 2);
  // 龍頭、後照鏡
  ctx.beginPath(); ctx.moveTo(345, 316); ctx.lineTo(339, 297); stroke(6, DARK);
  rr(323, 290, 32, 9, 4.5); ctx.fillStyle = DARK; ctx.fill();
  ctx.beginPath(); ctx.moveTo(347, 291); ctx.lineTo(353, 275); stroke(3, DARK);
  ctx.beginPath(); ctx.ellipse(355, 268, 9, 6.5, -0.2, 0, 7); paint('#c9ced8', 2.5);
  // 脫下來的安全帽掛在後照鏡上
  if (G.parts.noHelmet) drawHelmet(356, 286, 0.62, 0.35);
  // 坐墊：用彈簧掀開、蓋上（蓋到底就停，不會穿進車身）；掀開以後看得到置物箱
  if (open > 0.15) {
    ctx.fillStyle = '#1c1714'; ctx.beginPath(); ctx.ellipse(SEAT.x, 345, 42, 6, 0, 0, 7); ctx.fill();
    // 還沒拿出來的雨衣、雨褲（第三晚沒有「拿出雨褲」這一步，開始穿褲管就算拿走了）
    const stuff = [], steps = def().steps;
    const pantsOut = steps.includes('takePants') ? 'takePants' : steps.includes('legs') ? 'legs' : '';
    if (pantsOut && !did(pantsOut) && !doing('pants')) stuff.push([SEAT.x - 16, c[1]]);
    if (!did('take')) stuff.push([SEAT.x + (stuff.length ? 14 : 0), c[0]]);
    for (const [x, col] of stuff) { rr(x - 15, 329, 30, 17, 7); paint(col, 2.5); ctx.beginPath(); ctx.moveTo(x - 8, 336); ctx.lineTo(x + 8, 336); stroke(1.5); }
  }
  ctx.save(); ctx.translate(297, 343); ctx.rotate(open * 1.02);
  rr(-88, -13, 88, 15, 7.5); const pad = ctx.createLinearGradient(0, -13, 0, 2); pad.addColorStop(0, '#6a5142'); pad.addColorStop(1, '#35261d'); paint(pad);
  ctx.beginPath(); ctx.moveTo(-76, -8); ctx.lineTo(-30, -8); stroke(2.5, 'rgba(255,255,255,.22)');
  ctx.restore();
}

// 安全帽（戴在頭上、掛在後照鏡上都用這個）
function drawHelmet(x, y, k, tilt = 0) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(tilt); ctx.scale(k, k);
  ctx.beginPath(); ctx.moveTo(-46, 8); ctx.bezierCurveTo(-50, -46, 50, -46, 46, 8); ctx.quadraticCurveTo(0, 17, -46, 8); ctx.closePath(); paint('#5b8fd9', 3 / k);
  ctx.beginPath(); ctx.moveTo(-46, 8); ctx.quadraticCurveTo(0, 17, 46, 8); ctx.lineTo(45, -2); ctx.quadraticCurveTo(0, 7, -45, -2); ctx.closePath(); paint('#3f6fb5', 2.5 / k);
  ctx.beginPath(); ctx.arc(-10, -6, 24, Math.PI * 1.12, Math.PI * 1.42); stroke(5, 'rgba(255,255,255,.6)');
  ctx.restore();
}

// 現在是哪個表情
function faceNow() {
  if (G.scene !== 'play') return 'hi2';
  if (G.endT) return G.green ? 'wow2' : G.wet < 0.3 ? 'great2' : G.wet < 0.55 ? 'hi2' : 'cry2';
  if (G.wet > 0.55) return 'cry2';
  if (G.t < 1.1 || G.light <= 9) return 'wow2';   // 剛下雨嚇一跳、快綠燈了著急
  return G.parts.top ? 'hi2' : 'huh2';             // 上衣穿好就安心了
}
// 穿上去的那一下彈一彈
const popK = (part) => { const t = G.on[part]; return t === undefined ? 1 : 0.62 + 0.38 * Ease.outBack(t / 0.32); };
function popped(part, u, v, fn) {
  const k = popK(part), [x, y] = P(u, v);
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.translate(-x, -y); fn(); ctx.restore();
}

// 沙沙的身體、雨褲、鞋套、上衣、安全帽
function drawBody(c, p, two, im) {
  // 雨褲、鞋套、上衣（由下往上蓋）。正在穿的那一件跟著手上的動作一點一點穿上去：褲子往上拉、鞋套套進去、拉鍊由下往上
  const pantsK = p.pants ? 1 : doing('pants');
  ctx.save();
  // 穿雨褲的時候，貼圖最底下那條腳掌先收起來，改成左右各一隻、對齊褲管的腳掌（每張表情的腳位置都不一樣，不收會從兩條褲管中間露出來）
  if (pantsK) { const [cx0, cy0] = P(-0.1, 0.885), [cx1, cy1] = P(0.765, 1.1); ctx.beginPath(); ctx.rect(-400, -400, 1400, 1600); ctx.rect(cx0, cy0, cx1 - cx0, cy1 - cy0); ctx.clip('evenodd'); }
  if (im.complete && im.naturalWidth) drawLit(ctx, im, SX, SY, SZ, SZ, '#39406e', 0.13);
  ctx.restore();
  if (pantsK) {
    const feet = [[0.27, 'shoeL', -1], [0.63, 'shoeR', 1]].filter(([, part]) => !p[part] && !doing(part));
    for (const white of [1, 0]) for (const [u, , d] of feet) drawPaw(...P(u, 0.945), d, white);
  }
  if (pantsK) popped('pants', 0.45, 0.82, () => drawPants(c, pantsK));
  for (const [part, u0, u1] of [['shoeL', 0.18, 0.425], ['shoeR', 0.475, 0.72]]) {
    const k = p[part] ? 1 : doing(part);
    if (k) popped(part, (u0 + u1) / 2, 0.95, () => drawBoot(u0, u1, k));
  }
  if (p.top) popped('top', 0.45, 0.7, () => (two ? drawJacket(c, p.zip ? 1 : doing('zip')) : drawPoncho(c)));
  if (!p.noHelmet) popped('helmet', 0.455, 0.2, () => drawHelmet(...P(0.455, 0.2), SZ / 196));
}
function drawSasa() {
  const c = COAT[G.round], p = G.parts, two = twoPiece();
  const [hx] = P(0.455, 0);
  // 影子、腳邊的積水（越濕越大攤）
  glow(hx - 16, GROUND + 13, 96, 15, '255,206,138', 0.3);   // 路燈映在濕地上
  ctx.fillStyle = 'rgba(14,16,30,.3)'; ctx.beginPath(); ctx.ellipse(hx + 6, GROUND + 3, 74, 11, 0, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(12,14,26,.5)'; ctx.beginPath(); ctx.ellipse(hx, GROUND, 48, 6, 0, 0, 7); ctx.fill();   // 貼著腳底的那一小塊最深
  if (G.wet > 0.15) { ctx.fillStyle = 'rgba(150,200,255,.3)'; ctx.beginPath(); ctx.ellipse(hx + 2, GROUND + 4, 30 + G.wet * 52, 5 + G.wet * 5, 0, 0, 7); ctx.fill(); }
  // 整隻跟著彈簧壓扁、拉長（以腳底為中心）
  const sq = Math.max(-0.08, Math.min(0.08, G.bob.value * 0.012));
  ctx.save(); ctx.translate(hx, GROUND); ctx.scale(1 / Math.sqrt(1 + sq), 1 + sq); ctx.translate(-hx, -GROUND);
  const sway = Math.sin(G.t * 3) * 1.2;
  ctx.translate(0, sway);
  const im = imgs[G.face] || imgs.hi2;
  // 身體和雨具：剛穿上正在彈的時候每一格重畫，其他時候貼存好的那張（穿到哪也記在 key 裡）
  const busy = ['pants', 'shoeL', 'shoeR', 'top', 'helmet'].some((q) => G.on[q] < 1);
  const ready = im.complete && im.naturalWidth > 0;
  if (busy || !ready) drawBody(c, p, two, im);
  else baked('sasa', [im.src, G.round, two, ...['pants', 'shoeL', 'shoeR', 'top', 'zip', 'noHelmet'].map((q) => (p[q] ? 1 : doing(q).toFixed(2)))], [SX - 24, SY - 16, SZ + 48, SZ + 34], () => drawBody(c, p, two, im));
  // 淋濕：水珠從頭上、身上滑下來
  if (G.wet > 0.2) {
    ctx.fillStyle = '#9fd0ff';
    const n = Math.round(G.wet * 7);
    for (let i = 0; i < n; i++) {
      const u = 0.16 + rnd(i + 7) * 0.6, fall = ((G.t * (0.5 + rnd(i) * 0.5) + rnd(i + 3)) % 1);
      const [dx, dy] = P(u, 0.12 + fall * 0.5);
      ctx.globalAlpha = 0.9 * (1 - fall * 0.7);
      ctx.beginPath(); ctx.moveTo(dx, dy - 6); ctx.quadraticCurveTo(dx + 5, dy + 3, dx, dy + 5); ctx.quadraticCurveTo(dx - 5, dy + 3, dx, dy - 6); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  drawHeld(c);
}

// 雨具的布：底色之外，左上受路燈的光、右側和下襬暗下去，看起來包著圓圓的身體
function garment(build, color, [x0, y0], [x1, y1]) {
  build(); ctx.fillStyle = color; ctx.fill();
  ctx.save(); ctx.clip();
  const side = ctx.createLinearGradient(x0, 0, x1, 0);
  side.addColorStop(0, 'rgba(24,18,52,.12)'); side.addColorStop(0.2, 'rgba(255,244,214,.3)'); side.addColorStop(0.5, 'rgba(255,244,214,0)'); side.addColorStop(1, 'rgba(24,18,52,.34)');
  ctx.fillStyle = side; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  const low = ctx.createLinearGradient(0, y0, 0, y1); low.addColorStop(0.55, 'rgba(24,18,52,0)'); low.addColorStop(1, 'rgba(24,18,52,.24)');
  ctx.fillStyle = low; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  ctx.restore();
  build(); stroke(3);
}
// 手臂在袖子裡：袖子的輪廓線加一圈袖口
function drawSleeves(c, v0, v1) {
  for (const d of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(...P(0.45 + d * 0.235, v0)); ctx.quadraticCurveTo(...P(0.45 + d * 0.175, (v0 + v1) / 2), ...P(0.45 + d * 0.205, v1)); stroke(2.4, c[1]);
    const cuff = () => { ctx.beginPath(); ctx.moveTo(...P(0.45 + d * 0.2, v1)); ctx.quadraticCurveTo(...P(0.45 + d * 0.27, v1 + 0.022), ...P(0.45 + d * 0.335, v1 - 0.012)); };
    cuff(); stroke(7.5); cuff(); stroke(3.6, c[2]);
  }
}
// 領子：沿著領口一圈亮色的滾邊
function drawCollar(c) {
  const line = () => { ctx.beginPath(); ctx.moveTo(...P(0.2, 0.584)); ctx.quadraticCurveTo(...P(0.45, 0.676), ...P(0.7, 0.584)); };
  line(); stroke(10.5); line(); stroke(5.5, c[2]);
}
// 一件式雨衣：從脖子罩到腳，下襬波浪
function drawPoncho(c) {
  garment(() => {
  ctx.beginPath();
  ctx.moveTo(...P(0.19, 0.575));
  ctx.quadraticCurveTo(...P(0.45, 0.665), ...P(0.71, 0.575));
  ctx.bezierCurveTo(...P(0.83, 0.63), ...P(0.875, 0.79), ...P(0.83, 0.888));
  ctx.quadraticCurveTo(...P(0.735, 0.93), ...P(0.64, 0.892));
  ctx.quadraticCurveTo(...P(0.545, 0.93), ...P(0.45, 0.892));
  ctx.quadraticCurveTo(...P(0.355, 0.93), ...P(0.26, 0.892));
  ctx.quadraticCurveTo(...P(0.165, 0.93), ...P(0.07, 0.888));
  ctx.bezierCurveTo(...P(0.025, 0.79), ...P(0.07, 0.63), ...P(0.19, 0.575));
  ctx.closePath();
  }, c[0], P(0.03, 0.57), P(0.87, 0.93));
  // 垂下來的摺線、亮部、中線、兩顆釦子
  for (const d of [-1, 1]) { ctx.beginPath(); ctx.moveTo(...P(0.45 + d * 0.2, 0.67)); ctx.quadraticCurveTo(...P(0.45 + d * 0.27, 0.78), ...P(0.45 + d * 0.25, 0.875)); stroke(2, c[1]); }
  ctx.beginPath(); ctx.moveTo(...P(0.1, 0.74)); ctx.quadraticCurveTo(...P(0.105, 0.665), ...P(0.17, 0.63)); stroke(5, c[2]);
  ctx.beginPath(); ctx.moveTo(...P(0.45, 0.67)); ctx.lineTo(...P(0.45, 0.895)); stroke(2, c[1]);
  for (const v of [0.735, 0.815]) { ctx.beginPath(); ctx.arc(...P(0.45, v), 4.2, 0, 7); paint('#fffaf1', 2); }
  drawCollar(c);
}
// 兩件式的上衣：左右兩片前襟。k＝拉鍊拉到哪（0 整個開著、看得到肚子；1 拉到頂），由下往上合起來
function drawJacket(c, k) {
  const top = 0.045 * (1 - Math.max(0, k * 2 - 1)), bot = 0.065 * (1 - Math.min(1, k * 2));
  // 下襬落在雨褲上的影子
  if (G.parts.pants) { ctx.beginPath(); ctx.moveTo(...P(0.14, 0.818)); ctx.quadraticCurveTo(...P(0.45, 0.85), ...P(0.76, 0.818)); stroke(9, 'rgba(18,16,40,.3)'); }
  for (const d of [-1, 1]) garment(() => {
    ctx.beginPath();
    ctx.moveTo(...P(0.45 + d * 0.26, 0.575));
    ctx.quadraticCurveTo(...P(0.45 + d * 0.13, 0.628), ...P(0.45 + d * top, 0.645));
    ctx.lineTo(...P(0.45 + d * bot, 0.824));
    ctx.quadraticCurveTo(...P(0.45 + d * 0.23, 0.832), ...P(0.45 + d * 0.35, 0.805));
    ctx.bezierCurveTo(...P(0.45 + d * 0.4, 0.73), ...P(0.45 + d * 0.37, 0.62), ...P(0.45 + d * 0.26, 0.575));
    ctx.closePath();
  }, c[0], P(0.07, 0.57), P(0.83, 0.84));
  drawSleeves(c, 0.655, 0.752);
  ctx.beginPath(); ctx.moveTo(...P(0.115, 0.735)); ctx.quadraticCurveTo(...P(0.115, 0.665), ...P(0.175, 0.63)); stroke(5, c[2]);
  // 下襬的鬆緊帶
  for (const d of [-1, 1]) { ctx.beginPath(); ctx.moveTo(...P(0.45 + d * (bot + 0.03), 0.8)); ctx.quadraticCurveTo(...P(0.45 + d * 0.22, 0.806), ...P(0.45 + d * 0.33, 0.785)); stroke(2, c[1]); }
  if (k > 0) {
    // 拉鍊拉到的地方有一個拉片；拉過的那一段合起來
    const v = 0.824 - k * (0.824 - 0.652), [zx, zy] = P(0.45, v);
    ctx.beginPath(); ctx.moveTo(...P(0.45, 0.824)); ctx.lineTo(zx, zy); stroke(4, '#fffaf1');
    ctx.beginPath(); ctx.moveTo(...P(0.45, 0.824)); ctx.lineTo(zx, zy); ctx.setLineDash([3, 4]); stroke(1.6); ctx.setLineDash([]);
    rr(zx - 4.5, zy - 3, 9, 12, 3); paint('#fffaf1', 2);
  }
  drawCollar(c);
}
// 雨褲：圓圓的燈籠褲，比上衣暗一階，兩件分得出來。k＝拉到哪（小於 1 是還堆在腳邊、正在往上拉）
function drawPants(c, k = 1) {
  ctx.save();
  if (k < 1) { const [x, y] = P(0.45, 0.918); ctx.translate(x, y); ctx.scale(1 + 0.06 * (1 - k), 0.34 + 0.66 * Ease.outCubic(k)); ctx.translate(-x, -y); }
  garment(() => {
  ctx.beginPath();
  ctx.moveTo(...P(0.175, 0.69));
  ctx.quadraticCurveTo(...P(0.45, 0.735), ...P(0.725, 0.69));
  ctx.bezierCurveTo(...P(0.815, 0.75), ...P(0.82, 0.85), ...P(0.755, 0.915));
  ctx.quadraticCurveTo(...P(0.64, 0.938), ...P(0.525, 0.915));
  ctx.quadraticCurveTo(...P(0.515, 0.845), ...P(0.45, 0.822));
  ctx.quadraticCurveTo(...P(0.385, 0.845), ...P(0.375, 0.915));
  ctx.quadraticCurveTo(...P(0.26, 0.938), ...P(0.145, 0.915));
  ctx.bezierCurveTo(...P(0.08, 0.85), ...P(0.085, 0.75), ...P(0.175, 0.69));
  ctx.closePath();
  }, c[1], P(0.08, 0.69), P(0.82, 0.935));
  // 褲頭（一圈厚鬆緊帶＋抽繩）、中線、褲管的收口和膝蓋的摺痕
  const waist = () => { ctx.beginPath(); ctx.moveTo(...P(0.18, 0.706)); ctx.quadraticCurveTo(...P(0.45, 0.75), ...P(0.72, 0.706)); };
  waist(); stroke(11); waist(); stroke(6, c[2]);
  ctx.beginPath(); ctx.moveTo(...P(0.45, 0.752)); ctx.lineTo(...P(0.45, 0.822)); stroke(2);
  for (const d of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(...P(0.45 + d * 0.012, 0.732)); ctx.quadraticCurveTo(...P(0.45 + d * 0.05, 0.75), ...P(0.45 + d * 0.04, 0.776)); stroke(2.2, '#fffaf1');
    ctx.beginPath(); ctx.moveTo(...P(0.45 + d * 0.095, 0.896)); ctx.quadraticCurveTo(...P(0.45 + d * 0.19, 0.913), ...P(0.45 + d * 0.3, 0.894)); stroke(2, c[2]);
    ctx.beginPath(); ctx.moveTo(...P(0.45 + d * 0.3, 0.8)); ctx.quadraticCurveTo(...P(0.45 + d * 0.25, 0.822), ...P(0.45 + d * 0.2, 0.815)); stroke(2, 'rgba(20,16,44,.35)');
  }
  ctx.restore();
}
// 沙沙的腳掌（跟貼圖同樣的粉紅色、三根腳趾），d＝朝哪邊。white：先鋪一圈貼圖的白邊
function drawPaw(x, y, d, white) {
  ctx.beginPath(); ctx.moveTo(x - d * 15, y + 5);
  ctx.bezierCurveTo(x - d * 16, y - 8, x + d * 12, y - 9, x + d * 18, y - 1);
  ctx.bezierCurveTo(x + d * 22, y + 6, x + d * 12, y + 8, x + d * 4, y + 7.5); ctx.lineTo(x - d * 11, y + 7.5); ctx.closePath();
  if (white) { stroke(9, '#fffdf8'); return; }
  paint('#f2bcb9', 2.4);
  for (const q of [7, 13]) { ctx.beginPath(); ctx.moveTo(x + d * q, y + 6); ctx.lineTo(x + d * (q + 1), y + 1.5); stroke(1.7); }
}
// 鞋套。k＝套到哪（小於 1 是還在套，從腳尖一點一點套進去）：腳踝窄、鞋頭往外圓圓鼓出去、鞋底一條深色
function drawBoot(u0, u1, k = 1) {
  const d = u0 < 0.45 ? -1 : 1, [x, y1] = P(d < 0 ? 0.285 : 0.615, 0.98), q = 0.45 + 0.55 * Ease.outCubic(k);
  ctx.save(); ctx.translate(x, y1); ctx.scale(d * q, q);
  const shape = () => {
    ctx.beginPath(); ctx.moveTo(-17, -25); ctx.quadraticCurveTo(0, -29, 14, -25);
    ctx.bezierCurveTo(15, -17, 31, -18, 31, -6); ctx.quadraticCurveTo(31, 0, 24, 0); ctx.lineTo(-15, 0); ctx.quadraticCurveTo(-21, 0, -20, -6); ctx.closePath();
  };
  shape(); stroke(8, '#fffdf8');
  const g = ctx.createLinearGradient(0, -26, 0, 0); g.addColorStop(0, '#7accc0'); g.addColorStop(0.6, '#54aa9f'); g.addColorStop(1, '#3a8178');
  shape(); ctx.fillStyle = g; ctx.fill();
  ctx.save(); ctx.clip(); ctx.fillStyle = '#27534f'; ctx.fillRect(-30, -4.5, 70, 6); ctx.restore();
  shape(); stroke(2.8);
  ctx.beginPath(); ctx.moveTo(-17, -20); ctx.quadraticCurveTo(0, -24, 14, -20); stroke(2.2, '#2f6f68');        // 束口
  ctx.beginPath(); ctx.moveTo(13, -14); ctx.quadraticCurveTo(22, -14, 25, -9); stroke(2.6, 'rgba(255,255,255,.6)'); // 鞋頭的亮光
  ctx.restore();
}
// 撐開的雨衣（套頭那一步在頭上晃的、按鈕裡示意的都用這個）：中間是頭要鑽進去的領口。hit＝現在點就套得到
function drawOpenCoat(c, hit) {
  const shape = () => {
    ctx.beginPath();
    ctx.moveTo(-30, -24); ctx.quadraticCurveTo(0, -31, 30, -24);
    ctx.quadraticCurveTo(48, -2, 52, 25);
    ctx.quadraticCurveTo(39, 36, 26, 26); ctx.quadraticCurveTo(13, 36, 0, 26); ctx.quadraticCurveTo(-13, 36, -26, 26); ctx.quadraticCurveTo(-39, 36, -52, 25);
    ctx.quadraticCurveTo(-48, -2, -30, -24); ctx.closePath();
  };
  if (hit) { shape(); stroke(9, '#fffaf1'); }
  shape(); paint(c[0]);
  for (const d of [-1, 1]) { ctx.beginPath(); ctx.moveTo(d * 25, 0); ctx.quadraticCurveTo(d * 34, 12, d * 32, 23); stroke(2, c[1]); }
  ctx.beginPath(); ctx.ellipse(0, -8, 17, 9.5, 0, 0, 7); paint(c[2], 2.5);
  ctx.fillStyle = INK; ctx.beginPath(); ctx.ellipse(0, -7, 11, 5, 0, 0, 7); ctx.fill();
}

// 手上拿著的東西：還沒套頭的雨衣（套頭那一步會在頭上晃）、還沒穿的雨褲
function drawHeld(c) {
  if (G.scene !== 'play' || G.endT) return;
  const s = cur();
  if (did('take') && !G.parts.top) {
    const [hx, hy] = P(0.455, 0);
    if (s && s.k === 'aim') {
      // 雨衣撐開在頭上左右晃，晃到正上方就是該點的時候
      const a = aimPos(), x = hx + a * 62, y = hy - 30 + Math.abs(a) * 8, hit = Math.abs(a) <= AIM_TOL && G.stun <= 0;
      ctx.save(); ctx.translate(x, y); ctx.rotate(a * 0.28); ctx.globalAlpha = G.stun > 0 ? 0.5 : 1;
      drawOpenCoat(c, hit);
      ctx.restore();
    } else {
      // 抱在肚子前面；抖開的時候越抖越大
      const k = 1 + (s && s.k === 'mash' ? 0.45 * (G.prog / s.n) : 0), [x, y] = P(0.45, 0.74);
      ctx.save(); ctx.translate(x, y + G.bob.value * 0.6); ctx.scale(k, k); ctx.rotate(Math.sin(G.t * 9) * 0.04);
      rr(-26, -17, 52, 34, 10); paint(c[0]);
      ctx.beginPath(); ctx.moveTo(-14, -3); ctx.lineTo(14, -3); stroke(2, c[1]);
      ctx.beginPath(); ctx.moveTo(-14, 6); ctx.lineTo(8, 6); stroke(2, c[1]);
      ctx.restore();
    }
  }
  if (did('takePants') && !G.parts.pants && !doing('pants')) {
    const [x, y] = P(0.45, 0.78);
    ctx.save(); ctx.translate(x, y + G.bob.value * 0.6);
    rr(-24, -15, 48, 30, 9); paint(c[1]);
    ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(0, 15); stroke(2);
    ctx.restore();
  }
}

// 沙沙頭上的提示泡泡
function drawSay() {
  ctx.font = '800 15px "Noto Sans TC",sans-serif';
  const tw = ctx.measureText(G.say).width + 26, [hx] = P(0.455, 0);
  const x = Math.max(8, Math.min(W - tw - 8, hx - tw / 2)), y = 150;
  ctx.globalAlpha = Math.min(1, G.sayT * 4);
  rr(x, y, tw, 34, 14); paint('#fffaf1', 2.5);
  ctx.beginPath(); ctx.moveTo(hx - 8, y + 33); ctx.lineTo(hx, y + 44); ctx.lineTo(hx + 8, y + 33); ctx.fillStyle = '#fffaf1'; ctx.fill();
  ctx.beginPath(); ctx.moveTo(hx - 8, y + 34); ctx.lineTo(hx, y + 44); ctx.lineTo(hx + 8, y + 34); stroke(2.5);
  ctx.fillStyle = INK; ctx.textAlign = 'left'; ctx.fillText(G.say, x + 13, y + 23);
  ctx.globalAlpha = 1;
}

const PAPER = '#fff6e4';
function btnFill() { const g = ctx.createLinearGradient(0, BTN.y, 0, BTN.y + BTN.h); g.addColorStop(0, '#f48b50'); g.addColorStop(1, '#dd6128'); return g; }
function drawAction() {
  const d = def(), s = cur() || STEP[d.steps[d.steps.length - 1]];
  // 步驟進度點
  const n = d.steps.length, gap = Math.min(34, 320 / n);
  for (let i = 0; i < n; i++) {
    const x = W / 2 - (n - 1) * gap / 2 + i * gap;
    ctx.beginPath(); ctx.arc(x, 492, i === G.step && !G.endT ? 8.5 : 7, 0, 7); ctx.fillStyle = i < G.step ? '#2f8f5b' : i === G.step ? '#e8743b' : '#fffaf1'; ctx.fill(); stroke(2, i === G.step ? '#fff3dc' : '#12151f');
  }
  // 濕度條
  ctx.fillStyle = PAPER; ctx.font = '800 15px "Noto Sans TC",sans-serif'; ctx.textAlign = 'left'; ctx.fillText(`淋濕 ${Math.round(G.wet * 100)}%`, 30, 524);
  ctx.fillStyle = 'rgba(255,244,222,.24)'; rr(122, 513, 248, 13, 6.5); ctx.fill();
  ctx.fillStyle = G.wet < 0.3 ? '#6fa8dc' : G.wet < 0.6 ? '#e8a33b' : '#c8402f'; rr(122, 513, 248 * G.wet + 0.1, 13, 6.5); ctx.fill();
  if (G.endT) {
    // 這一晚的結語和成績
    const r = G.results[G.results.length - 1], k = Ease.outBack(G.endT / 0.3);
    ctx.save(); ctx.translate(W / 2, 612); ctx.scale(k, k); ctx.textAlign = 'center';
    ctx.fillStyle = PAPER; ctx.font = '900 24px "Noto Sans TC",sans-serif'; ctx.fillText(G.say, 0, -22);
    if (r) {
      ctx.fillStyle = r.score >= QUIZ.hi ? '#7fe0a2' : r.score >= 50 ? '#ffc46a' : '#ff9a8a';
      ctx.font = '900 40px "Noto Sans TC",sans-serif'; ctx.fillText(`乾爽度 ${r.score}%`, 0, 28);
      ctx.fillStyle = PAPER; ctx.font = '700 16px "Noto Sans TC",sans-serif';
      ctx.fillText(r.done ? `紅燈還剩 ${r.spare} 秒` : `還差 ${r.left} 步沒穿完，扣 10 分`, 0, 56);
    }
    ctx.restore();
    return;
  }
  // 指示文字
  ctx.fillStyle = PAPER; ctx.font = '900 21px "Noto Sans TC",sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(s.label, W / 2, 551);
  const sq = G.btnSq.value;
  ctx.save(); ctx.translate(W / 2, BTN.y + BTN.h / 2); ctx.scale(1 / Math.sqrt(sq), sq); ctx.translate(-W / 2, -(BTN.y + BTN.h / 2));
  if (s.k === 'alt') {
    for (const [side, x] of [['L', BTN.x], ['R', W / 2 + 6]]) {
      const want = G.lastAlt !== side;
      rr(x, BTN.y + 6, BTN.w / 2 - 6, BTN.h - 6, 22); ctx.fillStyle = want ? btnFill() : 'rgba(255,244,222,.16)'; ctx.fill(); stroke(3.5, want ? '#fff3dc' : 'rgba(255,244,222,.35)');
      ctx.fillStyle = want ? '#fff' : 'rgba(255,244,222,.6)'; ctx.font = '900 28px "Noto Sans TC",sans-serif'; ctx.fillText(side === 'L' ? '左' : '右', x + (BTN.w / 2 - 6) / 2, BTN.y + 70);
    }
    ctx.restore(); ctx.fillStyle = PAPER; ctx.font = '800 16px "Noto Sans TC",sans-serif'; ctx.fillText(`${G.prog}/${s.n}`, W / 2, 697);
    return;
  }
  rr(BTN.x, BTN.y + 11, BTN.w, BTN.h - 11, 26); ctx.fillStyle = '#9c4217'; ctx.fill();
  rr(BTN.x, BTN.y + 6, BTN.w, BTN.h - 12, 26); ctx.fillStyle = btnFill(); ctx.fill(); stroke(3.5, '#fff3dc');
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
    ctx.save(); ctx.translate(hx, cy - 1); ctx.scale(0.8, 0.8); drawOpenCoat(COAT[G.round], Math.abs(a) <= AIM_TOL && G.stun <= 0); ctx.restore();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

// ───────── 畫面切換 ─────────
const $ = (id) => document.getElementById(id);
// 現在開著、畫面要讓位給它的說明卡（結果頁蓋滿整個畫面，不用讓）
function openPanel() { return ['scr-title', 'scr-round'].map($).find((p) => p && !p.hidden) || null; }
function show(id) { for (const s of ['scr-title', 'scr-round', 'scr-result']) $(s).hidden = s !== id; }
function showRound(i) {
  const d = ROUNDS[i];
  $('rd-day').textContent = d.day; $('rd-title').textContent = d.title; phrases($('rd-desc'), d.desc);
  G.round = i; G.scene = 'between'; G.step = 0; G.parts = {}; G.on = {}; G.wet = 0; G.light = d.light; G.green = false; G.say = ''; G.endT = 0;
  show('scr-round');
}
$('btn-start').onclick = () => { audio(); G.results = []; logPlay('raincoat'); showRound(0); };
$('btn-go').onclick = () => { audio(); show(null); if (G.round === ROUNDS.length - 1) quizUI.preloadFaces(G.results); startRound(G.round); };
$('btn-again').onclick = () => { audio(); G.results = []; logPlay('raincoat'); logPlay('raincoatagain'); showRound(0); };

// ───────── 結果 ─────────
// 等第與稱號在 grades.js；結果卡、分享、朋友戰帖、縣市大賽都在共用的 ../quiz.js
function summary() {
  const R = G.results;
  const score = Math.round(R.reduce((a, r) => a + r.score, 0) / R.length);
  const grade = gradeOf(score);
  const notes = [];
  if (R.some((r) => r.misses >= 2)) notes.push('套頭套歪好幾次，雨衣的帽子很會跑。');
  if (R[2] && !R[2].done) notes.push('鞋套最難穿，大家都這樣。');
  if (R.every((r) => r.done)) notes.push('三個晚上都在綠燈前穿好。');
  return { score, grade, notes, R };
}
const quizUI = setupQuiz({
  quiz: QUIZ, grades: GRADES, summary, rounds: ROUNDS.length,
  // 沒在綠燈前穿好會扣 10 分，卡片上寫明白，不然「身上乾的」和橫條、總分對不起來
  row: (r) => ({ a: `身上乾的 ${r.dry}%`, b: r.done ? `紅燈還剩 ${r.spare} 秒` : `綠燈了還差 ${r.left} 步，扣 10 分` }),
  small: (face) => imgs[face] || imgs.great2,
  enter: () => { G.scene = 'result'; show('scr-result'); },
  live: () => G.scene === 'result',
});
function showResult() { quizUI.showResult(); }
G.showResult = showResult;

requestAnimationFrame(frame);
void Ease;
