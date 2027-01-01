// 沙沙陪你專注：番茄鐘＋台灣即時天氣＋收集朋友的桌寵。
// 純前端、無登入，資料只存在 localStorage。桌面版用同一份程式，外殼在 sasa-studio 的 products/desk-steam。
// 角色動畫引擎在 actor.js（多格立繪＋彈簧＋跳躍＋眨眼＋嘴型），這裡負責「什麼時候做什麼動作」。
'use strict';

// 舊版頁面（瀏覽器快取）配到新版程式時，圖檔清單和動畫引擎不會被載入：重新整理一次拿新頁面
if (!window.SASA_SPRITES || !window.SasaActor) {
  if (!sessionStorage.getItem('sasa-desk-reload')) { sessionStorage.setItem('sasa-desk-reload', '1'); location.reload(); }
  throw new Error('桌寵的圖檔清單沒有載到');
}
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const SP = window.SASA_SPRITES;
const { Spring, ActorCore, ActorView } = window.SasaActor;
const V = '20261222d';                               // 圖檔版本：換圖要一起改
const ABS = (p) => new URL(p, location.href).href;   // 小窗是另一份文件，圖一律用完整網址
const ART = (n) => ABS(`sprite/sasa_${n}.webp?v=${V}`);
const FART = (id, n) => ABS(`sprite/f_${id}_${n}.webp?v=${V}`);
// 桌面版（window.sasaApp 由外殼提供）：透明的常駐小窗，只留沙沙、朋友和精簡計時器
const APP = window.sasaApp || null;
// 使用者在系統設定要求「減少動態效果」：不跳、不搖，只換表情
const CALM = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const hourTW = () => +new Date().toLocaleString('en-US', { timeZone: 'Asia/Taipei', hour: 'numeric', hour12: false }) % 24;

// ---------- 資料 ----------
const CITIES = [
  ['台北', 25.04, 121.56], ['新北', 25.01, 121.46], ['基隆', 25.13, 121.74], ['桃園', 24.99, 121.30],
  ['新竹', 24.80, 120.97], ['苗栗', 24.56, 120.82], ['台中', 24.15, 120.67], ['彰化', 24.08, 120.54],
  ['南投', 23.91, 120.68], ['雲林', 23.71, 120.43], ['嘉義', 23.48, 120.45], ['台南', 22.99, 120.21],
  ['高雄', 22.63, 120.30], ['屏東', 22.67, 120.49], ['宜蘭', 24.75, 121.75], ['花蓮', 23.99, 121.60],
  ['台東', 22.76, 121.15], ['澎湖', 23.57, 119.58], ['金門', 24.43, 118.32], ['馬祖', 26.16, 119.95],
];

// 集金沙解鎖朋友：門檻與台詞依 character.json 個性寫，不新增設定。
const FRIENDS = [
  { id: 'mimi', name: '米米', need: 2, lines: ['我帶了瓜子，休息時分你', '一起囤積專注力'] },
  { id: 'hulu', name: '呼嚕', need: 4, lines: ['呼嚕…（安心的打呼）', '累了就靠著我'] },
  { id: 'guadi', name: '呱滴', need: 6, lines: ['呱！下雨天最適合專心', '喝口水再繼續'] },
  { id: 'shaishai', name: '曬曬', need: 9, lines: ['我在窗邊曬太陽陪你', '暖暖的，慢慢來'] },
  { id: 'gaga', name: '嘎嘎', need: 12, lines: ['嘎！做得好', '我幫你看著時間'] },
  { id: 'shishi', name: '石石', need: 16, lines: ['穩穩的，一次做一件', '我在這裡'] },
  { id: 'dangdang', name: '噹噹', need: 20, lines: ['時間到了要準時休息', '計畫表我排好了'] },
  { id: 'lili', name: '栗栗', need: 25, lines: ['…我也在努力（小聲）', '你今天很認真欸'] },
  { id: 'mianmian', name: '棉棉', need: 30, lines: ['抱抱！你超棒', '好熱…但我陪你'] },
];
// 九位朋友的情境台詞（ChatGPT 撰寫、Claude 驗收）：專注中、休息、完成、深夜、下雨、好熱
const SCENE_LINES = {
  mimi: ['我先不嗑瓜子，陪你', '瓜子剝好了，分你一半', '這顆金沙幫你收好啦', '留顆瓜子，明天再嗑', '還好我囤了兩份點心', '冰箱那顆布丁留給你'],
  hulu: ['我把呼嚕聲調小了', '靠過來，肩膀借你', '你做到了，來個熊抱', '哈欠傳給你，去睡吧', '雨聲配呼嚕，剛剛好', '我挪一點，讓你吹風'],
  guadi: ['呱，我切成靜音囉', '伸伸腿，跟我蹦一下', '做完啦，呱呱呱！', '噓，今晚只小聲呱', '滴答滴答，輪到我唱了', '荷葉傘下還有位子'],
  shaishai: ['你忙，我趴窗邊陪你', '一起伸個懶腰曬曬背', '這輪送你一顆小太陽', '太陽收工了，你也可以', '今天換我當小太陽', '連我都想躲陰涼了'],
  gaga: ['你先忙，八卦等等講', '揪團喝水，誰要跟？', '快報！你又完成一輪', '最後一句啦，晚安', '雨聲比我還大聲欸', '涼亭有風，快跟我來'],
  shishi: ['做一件就好。我守著', '水在這，喝一口', '做得好。我有看到', '存檔吧，明天再接著做', '傘拿去，我等雨停', '陰涼這邊，留給你'],
  dangdang: ['現在只排了這一件', '休息也在計畫裡喔', '這一輪，打勾完成', '睡覺這格別再往後挪囉', '雨天備案，窗邊聽雨', '臨時加一項，喝口水'],
  lili: ['我也在旁邊偷偷努力', '要看我頭上的小花嗎', '其實…我有幫你拍手', '我有點睏了…你呢？', '我縮小一點，一起躲雨', '我的小花都垂下來了'],
  mianmian: ['你忙，我趴你腳邊', '手空了嗎？摸摸我嘛', '完成啦，尾巴搖不停', '枕頭旁幫你暖好囉', '毛濕了，還能抱抱嗎？', '好熱，改用尾巴抱抱'],
};
const SCENE_IDX = { focus: 0, rest: 1, done: 2, night: 3, rain: 4, hot: 5 };
let doneUntil = 0; // 剛完成一輪的幾秒內，朋友說「完成」台詞
function friendLine(f) {
  const bank = SCENE_LINES[f.id]; if (!bank) return pick(f.lines);
  const h = hourTW();
  let k = 'rest';
  if (performance.now() < doneUntil) k = 'done';
  else if (h >= 23 || h < 5) k = 'night';           // 深夜從 23:00 開始，避免傍晚就催睡
  else if (weather.ok && weather.rain) k = 'rain';
  else if (weather.ok && weather.temp >= 31) k = 'hot';
  else if (T.running && T.mode === 'focus') k = 'focus';
  return Math.random() < 0.8 ? bank[SCENE_IDX[k]] : pick(f.lines);
}

const MODES = { focus: { label: '專注', min: 25 }, short: { label: '小休息', min: 5 }, long: { label: '長休息', min: 15 } };

const KEY = 'sasa-desk-v1';
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' });
const save = () => localStorage.setItem(KEY, JSON.stringify(S));
const S = Object.assign({
  sand: 0, focusMin: 25, city: '台北', sound: true,
  day: today(), todayCount: 0, todayMin: 0, streak: 0, lastFocusDay: null, unlocked: [],
}, JSON.parse(localStorage.getItem(KEY) || '{}'));
if (S.day !== today()) { S.day = today(); S.todayCount = 0; S.todayMin = 0; save(); }
// 成就用的累計值（舊玩家第一次載入時從現有金沙補起）
if (!S.ach) Object.assign(S, { ach: [], earned: S.sand, focusSessions: S.sand, breaks: 0, focusMinTotal: S.sand * 25, focusDays: S.lastFocusDay ? [S.lastFocusDay] : [], weatherChanged: false });

// 沙沙自己的台詞（依 character.json：可愛、簡短、溫暖，偶爾提到沙浴或怕熱，少用驚嘆號）
const LINES = {
  pat: ['嘿嘿，再摸一下', '頭毛剛梳好，輕一點喔', '被摸頭會想睡…', '喜歡你來陪我'],
  poke: ['肚子不可以戳啦', '嗚哇，嚇我一跳', '剛沙浴完，毛很乾淨喔', '今天想做什麼呢'],
  spam: ['不要一直戳啦', '再戳我要躲去沙浴了'],
  drop: ['呼…落地', '嚇我一跳', '這裡也不錯'],
  focus: ['我在，繼續加油', '專心專心', '你做得很好'],
  back: ['嗨，你回來了', '我在這裡', '需要我陪你嗎'],
  here: ['我在這裡喔', '找我嗎，我在這', '嗨，我一直都在'],
  chat: ['今天也慢慢來就好', '喝口水了嗎', '我在這裡陪你', '等一下想去沙浴', '肩膀放鬆一點', '一次做一件事就好'],
  night: ['夜深了，我精神正好', '晚上最安靜，最好做事', '夜貓子不怕晚'],
  wake: ['嗯？我醒了我醒了', '剛剛只是閉目養神'],
  selfWake: ['呼啊…睡飽了', '小睡一下，精神好多了'],
};
function helloLine() {
  const h = hourTW();
  if (h >= 5 && h < 11) return '早安，今天也一起加油吧';
  if (h >= 11 && h < 14) return '午安，吃飽了嗎';
  if (h >= 14 && h < 18) return '下午好，一起加油吧';
  if (h >= 18 && h < 23) return '晚上好，我精神正好';
  return '這麼晚還沒睡，我陪你';
}

// ---------- 音效（WebAudio 現場合成，不用音檔） ----------
let ac = null, gesture = !!APP;   // 網頁版要等使用者點過頁面才出聲（瀏覽器規定，也免得一開頁就吵）
const audio = () => (ac ||= new (window.AudioContext || window.webkitAudioContext)());
addEventListener('pointerdown', () => { gesture = true; if (ac && ac.state === 'suspended') ac.resume().catch(() => {}); }, true);
addEventListener('keydown', () => { gesture = true; }, true);
function tone(freq, t0, dur, type = 'triangle', vol = 0.18) {
  if (!S.sound || !gesture) return;
  const a = audio(), o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0, a.currentTime + t0);
  g.gain.linearRampToValueAtTime(vol, a.currentTime + t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + t0 + dur);
  o.connect(g).connect(a.destination); o.start(a.currentTime + t0); o.stop(a.currentTime + t0 + dur + 0.05);
}
const sfx = {
  pop: () => { tone(660, 0, 0.12, 'sine', 0.14); tone(990, 0.04, 0.1, 'sine', 0.08); },
  start: () => { tone(523, 0, 0.16); tone(784, 0.09, 0.22); },
  done: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.35)); },
  unlock: () => { [784, 988, 1175, 1568].forEach((f, i) => tone(f, i * 0.08, 0.4, 'sine', 0.16)); },
  hop: () => { tone(420, 0, 0.09, 'sine', 0.07); tone(640, 0.05, 0.1, 'sine', 0.06); },
  land: () => { tone(150, 0, 0.1, 'sine', 0.1); },
  grab: () => { tone(880, 0, 0.07, 'sine', 0.09); tone(1320, 0.05, 0.09, 'sine', 0.06); },
  huff: () => { tone(220, 0, 0.12, 'square', 0.04); tone(196, 0.1, 0.14, 'square', 0.04); },
};

// 雨聲白噪音：棕噪音過低通，模擬窗外的雨
let rainNode = null;
function toggleRain() {
  const a = audio();
  if (rainNode) { const n = rainNode; rainNode = null; n.g.gain.setTargetAtTime(0, a.currentTime, 0.4); setTimeout(() => n.src.stop(), 1500); $('#btn-rain').classList.remove('on'); return; }
  const len = a.sampleRate * 4, buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2 + w * 0.05; }
  const src = a.createBufferSource(); src.buffer = buf; src.loop = true;
  const lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400;
  const g = a.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(0.5, a.currentTime, 0.6);
  src.connect(lp).connect(g).connect(a.destination); src.start();
  rainNode = { src, g }; $('#btn-rain').classList.add('on');
}

// ---------- 畫面元件：沙沙 ----------
const stage = $('#sasa'), bubble = $('#bubble'), scene = $('#scene'), timeEl = $('#time'), ringBar = $('#ring-bar');
const cssNum = (name, fallback) => { const v = parseFloat(getComputedStyle(scene).getPropertyValue(name)); return Number.isFinite(v) ? v : fallback; };
const FACE = { idle: 'idle', blink: 'blink', mouths: ['m1', 'm2', 'm3', 'm4'] };
const sasa = new ActorCore({ frames: Object.keys(SP.sasa), face: FACE });
sasa.calm = CALM;
const sasaView = new ActorView({ el: stage, sprites: SP.sasa, src: ART, height: cssNum('--sasa-h', 190), core: sasa, alt: '沙沙' });
let sceneW = scene.clientWidth, sceneH = scene.clientHeight, sasaBottom = cssNum('--sasa-bottom', 42);

// 呼吸跟著姿勢變：打電腦時淺而快，睡著時又深又慢 [幅度, 每秒幾次, 左右輕晃的角度]
const BREATH = { idle: [0.013, 0.36, 0.5], work: [0.007, 0.5, 0.15], tea: [0.014, 0.28, 0.35], sleep: [0.032, 0.19, 0] };
let lastBase = '';
function tuneBreath() {
  if (sasa.base === lastBase) return;
  lastBase = sasa.base;
  const [amp, hz, sway] = BREATH[sasa.base] || BREATH.idle;
  sasa.breath.amp = amp; sasa.breath.hz = hz; sasa.sway = sway;
}

// 說話：泡泡從講話的人頭上彈出來、嘴巴跟著動，講完自己收起來（不會一直掛著一句舊的話）
// who＝朋友那一筆（renderFriends 建的），不給就是沙沙自己講
const bubbleSp = new Spring(420, 20, 0), bubbleX = new Spring(170, 21, 0), bubbleY = new Spring(170, 21, 0);
let bubbleUntil = 0, bubbleW = 120, bubbleH = 40, speaker = null, sayQueue = [];
function say(text, hold = 0, who = null, queued = false) {
  if (held) return;                                  // 被拎著的時候不講話（手會擋住）
  if (!queued) sayQueue = [];
  const wasHidden = bubbleSp.x < 0.1;
  speaker = who;
  bubble.textContent = text; bubble.classList.remove('gone');
  bubbleW = bubble.offsetWidth; bubbleH = bubble.offsetHeight;
  bubbleSp.t = 1; if (bubbleSp.x > 0.7) { bubbleSp.x = 0.72; bubbleSp.v = 0; }
  bubbleUntil = sasa.t + (hold || Math.min(7, 2.4 + text.length * 0.16));
  placeBubble(0, wasHidden);
  (who ? who.core : sasa).talk(0.25 + text.length * 0.07);
}
// 連續講幾句短的（一句一個泡泡，比一大段字好讀）
function saySeq(lines) { say(lines[0]); sayQueue = lines.slice(1); }
function hush() { bubbleSp.t = 0; bubbleUntil = 0; sayQueue = []; }
// 泡泡講完：還有下一句就接著講，沒有就收起來
function bubbleDone() { if (sayQueue.length && !held) say(sayQueue.shift(), 0, null, true); else hush(); }
// 泡泡的位置：講話的人頭頂上方；不超出場景左右，尖角盡量指著講話的人
function placeBubble(dt, snap) {
  let x, y;
  if (speaker && speaker.el.isConnected) {
    x = speaker.cx; y = speaker.base + speaker.view.h + 12 + speaker.core.y;
    bubbleX.t = x; bubbleY.t = y;
  } else {
    const fm = SP.sasa[sasa.frame] || SP.sasa.idle;
    bubbleX.t = 0; bubbleY.t = sasaBottom + fm.ay * sasaView.k + 10;
  }
  if (snap) { bubbleX.x = bubbleX.t; bubbleX.v = 0; bubbleY.x = bubbleY.t; bubbleY.v = 0; } else { bubbleX.step(dt); bubbleY.step(dt); }
  x = bubbleX.x; y = bubbleY.x;
  if (!speaker || !speaker.el.isConnected) { x += sasa.ox.x; y += sasa.y; }   // 沙沙跳起來、被移動時泡泡直接跟著
  const half = Math.max(0, sceneW / 2 - bubbleW / 2 - 8), bx = clamp(x, -half, half);
  const top = Math.min(y, sceneH - bubbleH - 6);                  // 不頂出場景上緣
  const b = Math.max(0, bubbleSp.x);
  bubble.style.transform = `translate(calc(-50% + ${bx.toFixed(1)}px), ${(-top).toFixed(1)}px) scale(${b.toFixed(4)})`;
  bubble.style.setProperty('--tail', `${clamp(x - bx, -bubbleW / 2 + 22, bubbleW / 2 - 22).toFixed(1)}px`);
  bubble.classList.toggle('gone', bubbleSp.t === 0 && b < 0.03);
}

// ---------- 沙沙現在該是什麼樣子 ----------
// 專注＝打電腦、休息＝喝茶、太久沒人理＝打瞌睡（睡一陣子會自己醒），其餘站著
let napping = false, napEnd = 0, noNapUntil = 0;
const NAP_AFTER = APP ? 240_000 : 90_000;
function baseFrame() {
  if (T.running && T.mode === 'focus') return 'work';
  if (T.running) return 'tea';
  return napping ? 'sleep' : 'idle';
}
function napTick(now) {
  if (T.running || held) { napping = false; return; }
  if (!napping) {
    if (!acting && now > noNapUntil && now - lastInteract > NAP_AFTER * (weather.night ? 2 : 1)) { napping = true; napEnd = now + rnd(150_000, 300_000); hush(); }
  } else if (now > napEnd) wakeUp(true);
}
// 醒來：被叫醒會嚇一跳；自己睡飽醒來會伸懶腰
function wakeUp(self) {
  if (!napping) return false;
  napping = false; noNapUntil = performance.now() + rnd(240_000, 480_000);
  act(async (a, g) => {
    await a.pose('huh', g);
    if (!self) { await a.hop(16, g, 0.04); await a.landed(g); }
    await a.sleep(0.7, g);
    await a.pose('idle', g); a.show('blink', 0.12); await a.sleep(0.25, g); a.show('blink', 0.12); await a.sleep(0.3, g);
    if (self) { await a.pose('cheer', g); a.sq.t = 1.07; await a.sleep(0.8, g); a.sq.t = 1; a.squash(1.5); await a.sleep(0.3, g); }
  });
  say(pick(self ? LINES.selfWake : LINES.wake));
  return true;
}

// 演一段：演完自動回到該有的姿勢。新的演出開始，舊的會自己停。
let acting = false, actId = 0, noFidget = false, nextFidget = 5, chatAt = 40, typeNext = 0, typeLeft = 0, zNext = 0, fidgetN = 0, lastBit = '';
function act(script) {
  const id = ++actId; acting = true;
  return sasa.run(async (a, g) => {
    try {
      if (script) await script(a, g);
      await a.landed(g);
      a.lean(0); a.sq.t = 1;
      const want = baseFrame();
      if (a.base !== want) await a.pose(want, g);
    } finally {
      if (id === actId) { acting = false; planFidget(); }
    }
  });
}
function planFidget() {
  const b = baseFrame();
  nextFidget = sasa.t + (b === 'work' ? rnd(38, 75) : b === 'tea' ? rnd(7, 13) : APP ? rnd(9, 20) : rnd(6, 13));
}
// 揮手：兩張手的高度不同的圖輪流換，手真的在動（不是整隻搖）
async function waveHand(a, g, n = 3) {
  await a.pose('wave', g);
  for (let i = 0; i < n; i++) {
    a.lean(3.5); await a.sleep(0.15, g); a.setBase('hero');
    a.lean(-2.5); await a.sleep(0.15, g); a.setBase('wave');
  }
  a.lean(0); await a.sleep(0.12, g);
}
// 跳起來的瞬間舉手、落地放下
async function cheerHop(a, g, h, crouch) {
  await a.hop(h, g, crouch); a.setBase('cheer');
  await a.landed(g);
}

// ---- 幾段固定的演出 ----
const skit = {
  // 開工：開心跳一下，再坐下來打電腦
  startFocus: () => act(async (a, g) => { await a.pose('idle', g); a.show('blink', 0.5); await a.hop(24, g); sfx.hop(); await a.landed(g); await a.sleep(0.12, g); }),
  startRest: () => act(async (a, g) => { await a.pose('tea', g); a.nod(); await a.sleep(0.6, g); }),
  pause: () => act(async (a, g) => { await a.pose('think', g); a.lean(-4); await a.sleep(2.2, g); }),
  // 完成一輪：蹲低蓄力 → 舉手高跳、金沙噴出來、朋友跟著跳 → 再跳一下 → 冒愛心
  celebrate: () => act(async (a, g) => {
    await a.pose('idle', g); a.show('blink', 0.5);
    a.sq.t = 0.8; await a.sleep(0.2, g);
    await a.hop(50, g, 0.04); a.setBase('cheer'); sfx.hop(); burst(); friendsCheer();
    await a.landed(g); a.setBase('idle'); a.show('blink', 0.3);
    await cheerHop(a, g, 30, 0.07);
    fxAt('spark', 7, 0.6); await a.wiggle(2, 4, 0.12, g);
    await a.sleep(0.5, g);
    await a.pose('love', g); fxAt('heart', 4, 0.8);
    await a.sleep(1.8, g);
  }),
  restDone: () => act(async (a, g) => { await waveHand(a, g, 3); await a.sleep(0.5, g); }),
  greet: () => act(async (a, g) => { await waveHand(a, g, 3); await a.sleep(0.3, g); }),
  // 摸頭：瞇眼享受，或是冒愛心
  pat: (kind) => act(async (a, g) => {
    if (kind === 'love') { await a.pose('love', g); fxAt('heart', 3, 0.85); await a.sleep(1.6, g); return; }
    await a.pose('idle', g);
    a.show('blink', 1.5); a.lean(rnd(-5, 5)); fxAt('heart', 2, 0.85);
    for (let i = 0; i < 3; i++) { a.nod(); await a.sleep(0.34, g); }
    await a.sleep(0.4, g);
  }),
  // 戳肚子：嚇一跳、怕癢，或是白眼
  poke: (frame) => act(async (a, g) => {
    if (frame === 'idle') { await a.pose('idle', g); a.shove(rnd(-160, 160)); await a.sleep(1.6, g); return; }
    await a.pose(frame, g);
    if (frame === 'cheer') { await a.wiggle(3, 3.5, 0.08, g); await a.sleep(0.5, g); } else await a.sleep(1.1, g);
  }),
  // 被戳太多下：鼓著臉跺腳，朋友們嚇一跳
  angry: () => act(async (a, g) => {
    await a.pose('angry', g); sfx.huff(); friendsReact('wow');
    for (let i = 0; i < 3; i++) { await a.hop(7, g, 0.03); await a.landed(g); }
    await a.sleep(0.9, g); await a.pose('huh', g); await a.sleep(0.9, g);
  }),
  focusTap: () => act(async (a, g) => { await waveHand(a, g, 2); await a.sleep(0.2, g); }),
};

// ---- 待機的小動作：沒事的時候自己找事做，才像活的 ----
const BITS = {
  look: async (a, g) => { a.lean(-5.5); await a.sleep(0.75, g); a.lean(5.5); await a.sleep(0.85, g); a.lean(0); await a.sleep(0.3, g); },
  hop: async (a, g) => { a.show('blink', 0.6); await a.hop(18, g); await a.landed(g); },
  hop2: async (a, g) => { await cheerHop(a, g, 20); a.setBase('idle'); a.show('blink', 0.25); await cheerHop(a, g, 14, 0.06); a.setBase('idle'); await a.sleep(0.2, g); },
  smile: async (a, g) => { a.show('blink', 1.2); a.lean(rnd(-4, 4)); await a.sleep(0.4, g); a.nod(); await a.sleep(0.9, g); },
  wave: async (a, g) => { await waveHand(a, g, 3); await a.sleep(0.2, g); },
  stretch: async (a, g) => { await a.pose('cheer', g); a.sq.t = 1.07; await a.sleep(0.9, g); a.sq.t = 1; a.squash(1.5); await a.sleep(0.5, g); },
  think: async (a, g) => { await a.pose('think', g); a.lean(4); await a.sleep(2.2, g); },
  weather: async (a, g) => { await a.pose('think', g); a.lean(4); await a.sleep(0.4, g); say(weatherLine()); await a.sleep(2.6, g); },
  chat: async (a, g) => { a.nod(); say(pick(weather.night ? LINES.night.concat(LINES.chat) : LINES.chat)); await a.sleep(2.6, g); },
  game: async (a, g) => {                // 夜貓子：晚上會偷打一下電動
    await a.pose('game', g);
    for (let i = 0; i < 26; i++) { a.sq.kick(-0.7); a.rot.kick((i % 2 ? 1 : -1) * 16); await a.sleep(rnd(0.11, 0.2), g); }
    const win = Math.random() < 0.6;
    if (win) { await a.pose('idle', g); await cheerHop(a, g, 22); fxAt('spark', 4, 0.6); } else await a.pose('huh', g);
    say(win ? '贏了，再一場' : '又輸了…再一場'); await a.sleep(1.5, g);
  },
  hungry: async (a, g) => { await a.pose('hungry', g); say('有點餓…先專心一輪再吃'); await a.sleep(2.6, g); },
  hot: async (a, g) => { a.lean(-3); say(pick(['好熱…想去沙浴', '電扇可以分我吹嗎'])); await a.sleep(0.5, g); a.lean(3); await a.sleep(0.5, g); a.lean(0); await a.sleep(1.2, g); },
  // 專注中：停下來想一下、喝口茶，再繼續打
  workThink: async (a, g) => { await a.pose('think', g); a.lean(3); await a.sleep(2.3, g); a.nod(); await a.sleep(0.25, g); },
  workSip: async (a, g) => { await a.pose('tea', g); a.nod(); await a.sleep(2.2, g); },
  sip: async (a, g) => { a.nod(); await a.sleep(0.5, g); a.lean(rnd(-3, 3)); await a.sleep(0.9, g); },
};
function fidget() {
  const b = baseFrame();
  let pool;
  if (b === 'sleep') { planFidget(); return; }
  if (b === 'work') pool = (++fidgetN % 4 === 0) ? ['workSip'] : ['workThink'];
  else if (b === 'tea') pool = ['sip', 'sip', 'sip', 'smile', 'stretch'];
  else if (sasa.t >= chatAt && Math.random() < 0.6) {
    chatAt = sasa.t + (APP ? rnd(200, 400) : rnd(50, 100));
    pool = ['chat', 'chat', 'weather'];
  } else {
    const h = hourTW();
    pool = ['look', 'look', 'hop', 'hop2', 'smile', 'smile', 'wave', 'stretch', 'think'];
    if (weather.night) pool.push('game', 'game');
    if (weather.ok && weather.temp >= 31) pool.push('hot', 'hot');
    if ((h === 12 || h === 18) && Math.random() < 0.5) pool.push('hungry');
  }
  if (CALM) pool = pool.filter((k) => !['hop', 'hop2', 'game'].includes(k));
  let k = pick(pool); if (k === lastBit && pool.length > 1) k = pick(pool);   // 盡量不連做同一個
  lastBit = k; act(BITS[k]);
}
// 打電腦：一陣一陣的（打幾個字、停一下、再打），鍵盤冒小火花
function typing() {
  if (sasa.t < typeNext) return;
  if (typeLeft > 0) {
    typeLeft--; sasa.sq.kick(-0.7); sasa.rot.kick((typeLeft % 2 ? 1 : -1) * 8);
    if (Math.random() < 0.5) keySpark();
    typeNext = sasa.t + rnd(0.075, 0.15);
  } else { typeLeft = Math.floor(rnd(5, 16)); typeNext = sasa.t + rnd(0.35, 1.5); }
}

// ---------- 摸沙沙、拎沙沙 ----------
const PATS = [['love', '喜歡你來陪我'], ['nod', '嘿嘿，再摸一下'], ['nod', '被摸頭會想睡…'], ['nod', '頭毛剛梳好，輕一點喔']];
const POKES = [['wow', '嗚哇，嚇我一跳'], ['cheer', '哈哈，好癢'], ['huh', '肚子不可以戳啦'], ['idle', '剛沙浴完，毛很乾淨喔']];
let taps = [], lastPat = -1, lastPoke = -1;
const other = (list, last) => { let i = Math.floor(Math.random() * list.length); if (i === last) i = (i + 1) % list.length; return i; };
function tap(clientY) {
  lastInteract = performance.now(); sfx.pop();
  if (napping) { wakeUp(false); return; }
  sasa.squash(3);
  if (T.running && T.mode === 'focus') { skit.focusTap(); say(pick(LINES.focus)); return; }
  const now = performance.now(); taps = taps.filter((t) => now - t < 2600); taps.push(now);
  if (taps.length >= 5) { taps = []; skit.angry(); say(pick(LINES.spam)); return; }
  const r = sasaView.rect(), ry = r.height ? (clientY - r.top) / r.height : 0.3;
  if (ry < 0.45) { lastPat = other(PATS, lastPat); skit.pat(PATS[lastPat][0]); say(PATS[lastPat][1]); }
  else { lastPoke = other(POKES, lastPoke); skit.poke(POKES[lastPoke][0]); say(POKES[lastPoke][1]); }
}
// 按住拖動＝把沙沙拎起來：身體繞著被拎的那一點晃，放開會掉回桌上、再自己小跳步回原位。
// 桌面版拖的是整個小窗（外殼負責移動視窗），沙沙被拎離地一點、跟著晃。
let drag = null, held = null;
function pickUp(e) {
  const r = stage.getBoundingClientRect();
  held = { vx: 0, lastX: e.screenX, lastT: performance.now(), y: 0 };
  napping = false; actId++; acting = true; sasa.stop(); hush();
  sasa.held = true; sasa.air = true; sasa.vy = 0; sasa.lean(0); sasa.sq.t = 1.05;
  sasa.pivot = { x: clamp(drag.sx - (r.left + sasa.ox.x), -60, 60), y: Math.min(-20, drag.sy - (r.top - sasa.y)) };
  sasa.setBase('wow'); sasa.squash(-4); sfx.grab(); friendsReact('wow', 1.1);
  stage.classList.add('held');
  if (APP && APP.dragStart) APP.dragStart();
}
function carry(e) {
  const now = performance.now(), dt = Math.max(0.004, (now - held.lastT) / 1000);
  held.vx = held.vx * 0.6 + ((e.screenX - held.lastX) / dt) * 0.4; held.lastX = e.screenX; held.lastT = now;
  if (APP) { sasa.y = 18; if (APP.dragMove) APP.dragMove(); return; }
  const half = sceneW / 2 - sasaView.h * 0.3;
  sasa.ox.t = clamp(e.clientX - drag.x0, -half, half);
  sasa.y = clamp(drag.y0 - e.clientY + 26, 0, Math.max(0, sceneH - sasaBottom - sasaView.h * 0.8));
}
function drop() {
  stage.classList.remove('held');
  sasa.release(); sasa.vy = 0; sasa.ox.t = sasa.ox.x; sasa.rot.t = 0; held = null;
  if (APP && APP.dragEnd) APP.dragEnd();
  act(async (a, g) => {
    await a.landed(g); say(pick(LINES.drop), 2.2);
    await a.pose('huh', g); await a.sleep(0.6, g);
    await a.pose('idle', g);
    // 自己小跳步回到中間（不是用滑的）
    while (Math.abs(a.ox.t) > 4) {
      const step = Math.sign(a.ox.t) * Math.min(Math.abs(a.ox.t), 80);
      if (CALM) { a.ox.t -= step; await a.sleep(0.25, g); continue; }
      await a.hop(20, g, 0.06); a.ox.t -= step; a.lean(-Math.sign(step) * 5);
      await a.landed(g); a.lean(0); await a.sleep(0.08, g);
    }
  });
}
stage.addEventListener('pointerdown', (e) => {
  if (e.button > 0) return;
  drag = { id: e.pointerId, x0: e.clientX - sasa.ox.x, y0: e.clientY, sx: e.clientX, sy: e.clientY, moved: false };
  try { stage.setPointerCapture(e.pointerId); } catch (err) { /* 舊瀏覽器沒有也沒關係 */ }
});
stage.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 9) { drag.moved = true; pickUp(e); }
  if (drag.moved && held) carry(e);
});
const endDrag = (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag; drag = null;
  if (d.moved) drop(); else if (e.type === 'pointerup') tap(e.clientY);
};
stage.addEventListener('pointerup', endDrag); stage.addEventListener('pointercancel', endDrag);
stage.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  e.preventDefault(); e.stopPropagation();
  const r = sasaView.rect(); tap(r.top + r.height * 0.3);
});
// 滑鼠靠近時往那邊歪一點頭；隔一陣子又看到你，會揮揮手
let lookAt = 0, lastSeen = performance.now(), seenAway = true;
function noticePointer(x, y) {
  const r = stage.getBoundingClientRect(), fx0 = r.left + sasa.ox.x, h = sasaView.h;
  const dx = x - fx0, dy = y - (r.top - h * 0.5), near = Math.hypot(dx, dy) < h * 1.6;
  lookAt = near ? clamp(dx / (h * 1.2), -1, 1) : 0;
  const now = performance.now();
  if (near) {
    if (napping && APP && !acting) { lastInteract = now; wakeUp(false); }
    else if (seenAway && now - lastSeen > 25_000 && !acting && sasa.base === 'idle') { skit.greet(); say(pick(LINES.back)); }
    seenAway = false; lastSeen = now;
  } else seenAway = true;
}
document.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && !held) noticePointer(e.clientX, e.clientY); });
document.addEventListener('pointerleave', () => { lookAt = 0; seenAway = true; });

// ---------- 天氣 ----------
const weather = { ok: false, temp: null, code: 0, night: false, rain: false };
function weatherKind(code) {
  if (code >= 95) return ['雷雨', 'rain'];
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return ['下雨', 'rain'];
  if (code >= 71 && code <= 77) return ['下雪', 'cloudy'];
  if (code === 45 || code === 48) return ['起霧', 'cloudy'];
  if (code === 3) return ['陰天', 'cloudy'];
  if (code === 1 || code === 2) return ['晴時多雲', 'clear'];
  return ['晴天', 'clear'];
}
function weatherLine() {
  if (!weather.ok) return pick(LINES.chat);   // 抓不到天氣就聊別的
  const t = weather.temp;
  if (weather.rain) return '外面在下雨，剛好待在室內專心';
  if (t >= 31) return '好熱…我先在旁邊沙浴降溫';
  if (t >= 28) return '有點熱，記得開電扇喝水';
  if (t <= 13) return '好冷，抱著熱茶一起努力';
  if (weather.night) return '夜貓子模式啟動，我最清醒了';
  return '天氣不錯，今天也一起加油吧';
}
// 天氣有變才提一句，免得每 20 分鐘重複同一句話
let weatherKey = '';
function weatherRemark() {
  if (!weather.ok) return;
  const key = [weather.ok, weather.rain, weather.night, weather.temp >= 31, weather.temp <= 13].join();
  if (key === weatherKey) return;
  const first = !weatherKey; weatherKey = key;
  const tryIt = (n) => {
    if (sayQueue.length || bubbleSp.t === 1) { if (n > 0) setTimeout(() => tryIt(n - 1), 2500); return; }   // 等沙沙把話講完
    if (!acting && !held && !T.running && !napping && !noFidget && sasa.base === 'idle') act(BITS.weather);
  };
  setTimeout(() => tryIt(6), first ? 6500 : 400);
}
// 桌面版：天氣改由使用者在選單選（當作心情），不連線、也不顯示假的溫度。
// 原因：免費天氣 API 限非商業用途，付費版不能用。
const APP_WEATHER = { clear: [0, 25, '晴天'], cloudy: [3, 22, '陰天'], rain: [61, 20, '下雨'], hot: [0, 33, '好熱'], cold: [3, 12, '好冷'] };
function applyAppWeather() {
  const pickW = APP.getWeather ? APP.getWeather() : 'clear';
  const [code, temp, label] = APP_WEATHER[pickW] || APP_WEATHER.clear;
  const h = new Date().getHours(), night = h < 6 || h >= 18;
  const kind = weatherKind(code)[1];
  Object.assign(weather, { ok: true, temp, code, night, rain: kind === 'rain' });
  scene.className = `scene ${night ? 'night' : 'day'} ${kind}${temp >= 31 && kind === 'clear' && !night ? ' hot' : ''}`;
  $('#weather-tag').textContent = label;
  weatherRemark();
}
async function loadWeather() {
  if (APP) { applyAppWeather(); return; }
  const c = CITIES.find((x) => x[0] === S.city) || CITIES[0];
  const tag = $('#weather-tag');
  if (tag.dataset.city !== c[0]) tag.classList.add('hidden');   // 換縣市：新的還沒到之前，不要掛著舊縣市的天氣
  try {
    const u = `https://api.open-meteo.com/v1/forecast?latitude=${c[1]}&longitude=${c[2]}&current=temperature_2m,weather_code,is_day&timezone=Asia%2FTaipei`;
    const r = await fetch(u); if (!r.ok) throw new Error(r.status);
    const j = await r.json(), cur = j.current;
    if (S.city !== c[0]) return;                       // 等的時候又換了縣市，這一份不用了
    const [label, kind] = weatherKind(cur.weather_code);
    Object.assign(weather, { ok: true, temp: Math.round(cur.temperature_2m), code: cur.weather_code, night: !cur.is_day, rain: kind === 'rain' });
    scene.className = `scene ${weather.night ? 'night' : 'day'} ${kind}${weather.temp >= 31 && kind === 'clear' && !weather.night ? ' hot' : ''}`;
    tag.textContent = `${c[0]}　${label}　${weather.temp}°C`; tag.dataset.city = c[0]; tag.classList.remove('hidden');
  } catch (e) {
    if (S.city !== c[0]) return;
    weather.ok = false;
    const h = hourTW(); weather.night = h < 6 || h >= 18;
    scene.className = `scene ${weather.night ? 'night' : 'day'} clear`;
    tag.classList.add('hidden');                       // 抓不到就不掛牌子，只留右上角的縣市
  }
  weatherRemark();
}

// ---------- 計時 ----------
const T = { mode: 'focus', running: false, endAt: 0, left: 25 * 60_000, total: 25 * 60_000, focusDone: 0, settled: false };
// 本輪計時存在 localStorage，重新整理或關掉分頁再開都能接著算
const TKEY = 'sasa-desk-timer-v1';
const saveT = () => localStorage.setItem(TKEY, JSON.stringify({ mode: T.mode, running: T.running, endAt: T.endAt, left: T.left, total: T.total, focusDone: T.focusDone }));
const hasProgress = () => !T.settled && (T.running || T.left < T.total);
const fmt = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const modeMin = (m) => (m === 'focus' ? S.focusMin : MODES[m].min);

function setMode(m) {
  T.mode = m; T.running = false; T.settled = false; T.total = T.left = modeMin(m) * 60_000; saveT();
  $$('.mode').forEach((b) => b.classList.toggle('on', b.dataset.mode === m));
  $('.timer-card').classList.toggle('break', m !== 'focus');
  $('#len-row').classList.toggle('hidden', m !== 'focus');
  updateGoLabel();
  if (!acting && !held) act();     // 正在演出（例如慶祝）就讓它演完，演完會自己回到該有的姿勢
}
function updateGoLabel() {
  const label = T.running ? '暫停' : (T.left < T.total ? '繼續' : (T.mode === 'focus' ? '開始專注' : '開始休息'));
  $('#btn-go').textContent = label;
  if (mini) mini.go.textContent = T.running ? '暫停' : '開始';
}
function startPause() {
  lastInteract = performance.now();
  if (T.settled || held) return; // 這一輪已結算，等切到下一段，避免重複領金沙
  if (T.running) { T.left = T.endAt - Date.now(); T.running = false; skit.pause(); say('先停一下，沒關係'); }
  else {
    napping = false;
    T.endAt = Date.now() + T.left; T.running = true; sfx.start();
    if (T.mode === 'focus') { skit.startFocus(); say(pick(['開工！我陪你', '一次做一件事就好', '手機先放旁邊喔'])); }
    else { skit.startRest(); say(pick(['休息一下，喝杯茶', '伸個懶腰吧', '看看窗外讓眼睛休息'])); }
    if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
  }
  saveT(); updateGoLabel();
}
function finish() {
  if (T.settled) return;
  T.settled = true; T.running = false; T.left = 0; saveT();
  if (T.mode === 'focus') {
    T.focusDone++;
    S.sand++; S.todayCount++; S.todayMin += S.focusMin;
    S.earned++; S.focusSessions++; S.focusMinTotal += S.focusMin;
    const d = today();
    if (!S.focusDays.includes(d)) S.focusDays.push(d);
    if (S.lastFocusDay !== d) {
      const y = new Date(Date.now() - 86_400_000).toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' });
      S.streak = S.lastFocusDay === y ? S.streak + 1 : 1; S.lastFocusDay = d;
    }
    save(); sfx.done(); skit.celebrate();
    say(`完成！得到第 ${S.sand} 顆金沙`, 5); doneUntil = performance.now() + 12000;
    notify('專注完成！', `得到一顆金沙，休息 ${MODES[T.focusDone % 4 === 0 ? 'long' : 'short'].min} 分鐘吧`);
    checkUnlock(); renderStats(); checkAchieve();
    setTimeout(() => setMode(T.focusDone % 4 === 0 ? 'long' : 'short'), 2600);
  } else {
    S.breaks++; save(); checkAchieve();
    sfx.start(); notify('休息結束', '回來繼續吧，沙沙在等你'); skit.restDone(); say('休息好了，回來繼續吧');
    setTimeout(() => setMode('focus'), 1800);
  }
}
function notify(title, body) {
  if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
    try { new Notification(title, { body, icon: ART('cheer') }); } catch (e) { /* 部分手機不支援 */ }
  }
}
// 每秒看一次時間到了沒。分頁切到背景時瀏覽器會停掉畫面更新（主迴圈不跑），
// 所以另外開一個背景計時器，時間一到照樣響鈴、跳通知、分頁標題照樣倒數。
let lastTitle = '';
function tick() {
  if (T.running) { T.left = T.endAt - Date.now(); if (T.left <= 0) finish(); }
  if (T.settled) T.left = 0;
  const txt = fmt(T.left), title = T.running ? `${txt}・${MODES[T.mode].label}｜沙沙陪你專注` : '沙沙陪你專注';
  if (timeEl.textContent !== txt) { timeEl.textContent = txt; if (mini) mini.time.textContent = txt; }
  if (title !== lastTitle) { lastTitle = title; document.title = title; }
}
function startTicker() {
  const fallback = () => setInterval(tick, 1000);
  try {
    const w = new Worker(URL.createObjectURL(new Blob(['setInterval(function(){postMessage(0)},1000)'], { type: 'text/javascript' })));
    w.onmessage = tick; w.onerror = fallback;
  } catch (e) { fallback(); }
}

// ---------- 朋友 ----------
const friendEls = [];
function renderFriends() {
  const box = $('#friends'); box.innerHTML = ''; friendEls.length = 0;
  const list = FRIENDS.filter((f) => S.unlocked.includes(f.id));
  const fh = cssNum('--friend-h', 68), sr = scene.getBoundingClientRect();
  // 左右兩邊輪流坐，避開中間的沙沙
  list.forEach((f, i) => {
    const side = i % 2 === 0 ? -1 : 1, slot = Math.floor(i / 2);
    const el = document.createElement('div'); el.className = 'friend'; el.setAttribute('role', 'button'); el.setAttribute('aria-label', f.name);
    // 九位全到齊也都要在畫面內：左右各自平均分布在沙沙兩側到畫面邊緣之間；
    // 一邊超過 3 位時，單數位置往後排（高一點、小一點），臉才不會被擋住
    const nSide = side < 0 ? Math.ceil(list.length / 2) : Math.floor(list.length / 2);
    const fr = nSide > 1 ? slot / (nSide - 1) : 0;
    const back = nSide > 3 && slot % 2 === 1;
    el.style.left = side < 0 ? `calc((36% - 35px) * ${(1 - fr).toFixed(3)})` : `calc(64% - 35px + (36% - 35px) * ${fr.toFixed(3)})`;
    if (back) { el.style.bottom = '20px'; el.classList.add('back'); }
    el.style.zIndex = back ? 2 : 10 - slot;
    const anchor = document.createElement('div'); anchor.className = 'f-anchor'; el.appendChild(anchor);
    box.appendChild(el);
    const core = new ActorCore({ frames: Object.keys(SP.friends[f.id]), base: 'stand', face: { idle: 'stand', mouths: ['talk'] } });
    core.calm = CALM; core.breath.amp = 0.014; core.breath.hz = 0.3 + (i % 3) * 0.05; core.sway = 0.35;
    core.bph = i * 1.7; core.t = i * 0.37;                                  // 每位的呼吸錯開，才不會整排一起動
    const view = new ActorView({ el: anchor, sprites: SP.friends[f.id], src: (n) => FART(f.id, n), ref: 'stand', height: fh * (back ? 0.84 : 1), core, alt: f.name });
    const ar = anchor.getBoundingClientRect();
    const item = { el, anchor, core, view, f, back, busy: false, actId: 0,
      cx: ar.left - (sr.left + scene.clientLeft + sceneW / 2),               // 相對場景中線的 x（泡泡用）
      base: sr.top + scene.clientTop + sceneH - ar.top };                    // 腳底離場景底多高
    core.onLand = (hit) => { if (hit > 250) puffAt(anchor, 0, 0.55); };
    el.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      lastInteract = performance.now(); sfx.pop();
      const line = friendLine(f); say(`${f.name}：${line}`, 0, item);
      fact(item, async (a, g) => { await a.hop(14, g); await a.landed(g); await a.sleep(0.5 + line.length * 0.08, g); });
    });
    friendEls.push(item);
  });
}
// 朋友演一段，演完回到站姿
function fact(fr, script) {
  const id = ++fr.actId; fr.busy = true;
  return fr.core.run(async (a, g) => {
    try { await script(a, g); await a.landed(g); a.lean(0); await a.pose('stand', g); }
    finally { if (id === fr.actId) fr.busy = false; }
  });
}
// 沙沙完成一輪：朋友們一個接一個笑著跳起來（波浪舞）
function friendsCheer() {
  friendEls.forEach((fr, i) => fact(fr, async (a, g) => {
    await a.sleep(0.12 + i * 0.09, g); await a.pose('laugh', g);
    await a.hop(20, g); await a.landed(g); await a.hop(12, g, 0.05); await a.landed(g);
    await a.sleep(1.1, g);
  }));
}
function friendsReact(frame, sec = 1.3) {
  friendEls.forEach((fr, i) => fact(fr, async (a, g) => { await a.sleep(i * 0.04, g); await a.pose(frame, g); await a.sleep(sec, g); }));
}
// 朋友自己的小動作：每隔幾秒輪到一位（專注中、沙沙睡著時安靜一點）
const FBITS = [
  async (a, g) => { await a.hop(9, g); },
  async (a, g) => { a.lean(pick([-5, 5])); await a.sleep(0.9, g); a.lean(0); await a.sleep(0.2, g); },
  async (a, g) => { a.nod(); await a.sleep(0.3, g); a.nod(); await a.sleep(0.3, g); },
  async (a, g) => { await a.pose('laugh', g); await a.sleep(1.1, g); },
];
let nextFriendBit = 6;
function friendFidget() {
  if (sasa.t < nextFriendBit) return;
  const quiet = (T.running && T.mode === 'focus') || napping ? 2.6 : 1;
  nextFriendBit = sasa.t + rnd(3.5, 8) * quiet;
  const free = friendEls.filter((fr) => !fr.busy);
  if (free.length && !held) fact(pick(free), pick(FBITS));
}
// 成就：網頁版只記錄並小聲提示；桌面版另外回報給外殼
function checkAchieve() {
  if (!window.SasaAchieve) return;
  const st = { focusSessions: S.focusSessions, breaks: S.breaks, friends: S.unlocked.length, weatherChanged: S.weatherChanged,
    todayCount: S.todayCount, focusMinTotal: S.focusMinTotal, days: S.focusDays.length, earned: S.earned };
  const got = SasaAchieve.newlyUnlocked(st, S.ach);
  if (!got.length) return;
  got.forEach((a) => { S.ach.push(a.id); if (APP && APP.unlockAchievement) APP.unlockAchievement(a.id); });
  save();
  setTimeout(() => toast(`🏅 成就：${got.map((a) => a.name).join('、')}`), 3400); // 排在金沙與新朋友的提示後面
}
function checkUnlock() {
  const f = FRIENDS.find((x) => S.sand >= x.need && !S.unlocked.includes(x.id));
  if (!f) return;
  S.unlocked.push(f.id); save(); checkAchieve();
  // 等朋友們的波浪舞跳完，新朋友再從上面跳進來
  setTimeout(() => {
    renderFriends(); sfx.unlock();
    const nf = friendEls.find((x) => x.f.id === f.id);
    if (nf) {
      if (!CALM) nf.core.dropFrom(170);
      fact(nf, async (a, g) => {
        await a.landed(g); await a.pose('laugh', g); await a.hop(16, g); await a.landed(g);
        say(`${f.name}：${f.lines[0]}`, 0, nf); await a.sleep(2.4, g);
      });
    }
    toast(`<img src="${FART(f.id, 'stand')}" alt="">${f.name}搬來陪你了！`);
  }, 3000);
}
function renderStats() {
  $('#st-sand').textContent = S.sand; $('#st-today').textContent = S.todayCount;
  $('#st-min').textContent = S.todayMin; $('#st-streak').textContent = S.streak;
  const nx = FRIENDS.find((x) => !S.unlocked.includes(x.id));
  const box = $('#next-unlock');
  if (!nx) { box.innerHTML = '九位朋友全員到齊，謝謝你的每一次專注'; return; }
  const prev = FRIENDS[FRIENDS.indexOf(nx) - 1]?.need || 0;
  const p = Math.min(1, (S.sand - prev) / (nx.need - prev));
  box.innerHTML = `<img src="${FART(nx.id, 'stand')}" alt="">再 ${nx.need - S.sand} 顆金沙，下一位朋友就會搬來<span class="bar"><i style="width:${p * 100}%"></i></span>`;
}

// ---------- 小窗（Document Picture-in-Picture，Chrome／Edge 電腦版） ----------
let mini = null;
async function openPip() {
  if (!('documentPictureInPicture' in window)) { toast('這個瀏覽器不支援小窗，請用電腦版 Chrome 或 Edge', true); return; }
  if (mini) { mini.win.close(); return; }
  const win = await documentPictureInPicture.requestWindow({ width: 240, height: 270 });
  const link = win.document.createElement('link'); link.rel = 'stylesheet'; link.href = ABS(`desk.css?v=${V}`);
  win.document.head.appendChild(link);
  const node = $('#mini-tpl').content.firstElementChild.cloneNode(true);
  win.document.body.style.margin = '0'; win.document.body.appendChild(node);
  const spot = $('.mini-sasa', node);
  // 小窗裡的沙沙跟主畫面是同一隻（同一份動作），只是多畫一份
  mini = { win, time: $('.mini-time', node), go: $('.mini-go', node), view: new ActorView({ el: spot, sprites: SP.sasa, src: ART, height: 128, core: sasa, alt: '沙沙' }) };
  mini.time.textContent = timeEl.textContent; updateGoLabel();
  mini.go.addEventListener('click', startPause);
  spot.addEventListener('pointerdown', () => { sasa.squash(5); sfx.pop(); lastInteract = performance.now(); if (napping) wakeUp(false); });
  // 小窗關掉時，排在小窗上的那一格畫面更新不會再來，要改回主頁自己排，不然主頁的沙沙會整個停住
  win.addEventListener('pagehide', () => { mini = null; $('#btn-pip').textContent = '小窗'; reschedule(); });
  $('#btn-pip').textContent = '收回';
  reschedule();
  say('我在小窗裡陪你，切去工作吧');
}

// ---------- 特效（貼紙畫風：平塗＋深咖啡外框）：金沙、落地的灰塵、小星星、愛心、Zzz、打字的小火花 ----------
const fx = $('#fx'), fctx = fx.getContext('2d');
let parts = [];
// 沙沙腳底在畫面上的位置（含跳起來、被移動）
const feet = () => { const r = stage.getBoundingClientRect(); return { x: r.left + sasa.ox.x, y: r.top - sasa.y }; };
function burst() {
  const f = feet(), cx = f.x, cy = f.y - sasaView.h * 0.55;
  for (let i = 0; i < 46; i++) {
    const a = Math.random() * Math.PI * 2, v = 260 + Math.random() * 420;
    parts.push({ kind: 'sand', x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 380, life: 1, fade: 0.8, g: 1100, r: 3 + Math.random() * 4, c: Math.random() < 0.7 ? '#ffd66b' : '#fff6e4', born: 0 });
  }
}
// 在沙沙身邊冒幾個：at＝離腳底多高（0～1，1＝頭頂）
function fxAt(kind, n, at = 0.7) {
  const f = feet(), h = sasaView.h;
  for (let i = 0; i < n; i++) {
    const side = (i % 2 ? 1 : -1) * rnd(0.2, 0.52) * h;
    parts.push({ kind, x: f.x + side, y: f.y - h * at + rnd(-14, 14), vx: side * rnd(0.2, 0.6), vy: -rnd(40, 95), life: 1, fade: rnd(0.55, 0.8), g: kind === 'spark' ? 60 : -20, r: rnd(6, 10), born: i * 0.07, w: rnd(0, 6.28) });
  }
}
// 落地揚起兩小團灰塵（el＝腳底那個點的元素）
function puffAt(el, dx = 0, k = 1) {
  const r = el.getBoundingClientRect();
  for (const s of [-1, 1]) parts.push({ kind: 'dust', x: r.left + dx + s * 20 * k, y: r.top - 4 * k, vx: s * rnd(60, 100) * k, vy: -rnd(10, 26), life: 1, fade: 2.4, g: -30, r: rnd(5, 8) * k, born: 0 });
}
function zzz() {
  const f = feet(), h = sasaView.h;
  parts.push({ kind: 'zzz', x: f.x - h * 0.1, y: f.y - h * 0.5, vx: rnd(8, 16), vy: -rnd(22, 30), life: 1, fade: 0.4, g: 0, r: 11, born: 0, w: 0 });
}
function keySpark() {
  const f = feet(), h = sasaView.h;
  parts.push({ kind: 'key', x: f.x - h * rnd(0.05, 0.2), y: f.y - h * rnd(0.17, 0.24), vx: rnd(-26, 20), vy: -rnd(60, 110), life: 1, fade: 2.4, g: 260, r: rnd(2.2, 3.4), born: 0 });
}
const backOut = (k) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
function heartPath(c, r) { c.beginPath(); c.moveTo(0, r * 0.9); c.bezierCurveTo(-r * 1.5, -r * 0.2, -r * 0.7, -r * 1.25, 0, -r * 0.45); c.bezierCurveTo(r * 0.7, -r * 1.25, r * 1.5, -r * 0.2, 0, r * 0.9); c.closePath(); }
function starPath(c, r) { c.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 - Math.PI / 2, q = i % 2 ? r * 0.42 : r; c.lineTo(Math.cos(a) * q, Math.sin(a) * q); } c.closePath(); }
let fxDirty = false;
function drawFx(dt) {
  if (!parts.length && !fxDirty) return;             // 沒有特效就不重畫整張畫布
  const dpr = devicePixelRatio || 1, W = Math.round(innerWidth * dpr), H = Math.round(innerHeight * dpr);
  if (fx.width !== W || fx.height !== H) { fx.width = W; fx.height = H; }
  fctx.setTransform(dpr, 0, 0, dpr, 0, 0); fctx.clearRect(0, 0, innerWidth, innerHeight);
  parts = parts.filter((p) => { if (p.born > 0) { p.born -= dt; return true; } return (p.life -= dt * p.fade) > 0; });
  fxDirty = parts.length > 0;
  fctx.lineJoin = 'round'; fctx.strokeStyle = '#3a2a1e';
  for (const p of parts) {
    if (p.born > 0) continue;
    p.vy += p.g * dt; p.vx *= Math.max(0, 1 - 1.4 * dt); p.x += p.vx * dt; p.y += p.vy * dt;
    const age = 1 - p.life, pop = backOut(Math.min(1, age * 5));      // 冒出來的時候彈一下
    fctx.globalAlpha = Math.min(1, p.life * 2.2); fctx.lineWidth = 2;
    if (p.kind === 'sand') { fctx.fillStyle = p.c; fctx.beginPath(); fctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); fctx.fill(); fctx.stroke(); continue; }
    fctx.save(); fctx.translate(p.x + (p.w != null ? Math.sin(age * 5 + p.w) * 5 : 0), p.y);
    if (p.kind === 'dust') { fctx.globalAlpha = Math.min(0.85, p.life * 1.4); fctx.fillStyle = '#fff6e4'; fctx.lineWidth = 1.5; fctx.beginPath(); fctx.arc(0, 0, p.r * (0.6 + age * 1.1), 0, Math.PI * 2); fctx.fill(); fctx.stroke(); }
    else if (p.kind === 'spark') { fctx.rotate(age * 2.2); fctx.fillStyle = '#ffd66b'; starPath(fctx, p.r * pop); fctx.fill(); fctx.stroke(); }
    else if (p.kind === 'heart') { fctx.fillStyle = '#f7a8b8'; heartPath(fctx, p.r * pop); fctx.fill(); fctx.stroke(); }
    else if (p.kind === 'key') { fctx.fillStyle = '#ffd66b'; fctx.lineWidth = 1.5; fctx.beginPath(); fctx.arc(0, 0, p.r, 0, Math.PI * 2); fctx.fill(); fctx.stroke(); }
    else if (p.kind === 'zzz') {
      const sz = 13 + age * 15; fctx.font = `900 ${sz.toFixed(1)}px "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif`; fctx.textAlign = 'center';
      fctx.lineWidth = 4; fctx.strokeText('Z', 0, 0); fctx.fillStyle = '#fffaf0'; fctx.fillText('Z', 0, 0);
    }
    fctx.restore();
  }
  fctx.globalAlpha = 1;
}

// ---------- 小工具 ----------
// 提示一則一則排隊出現（完成、新朋友、成就同時來的時候不會互相蓋掉）；now＝馬上顯示（按鈕的即時回饋）
const toastQ = []; let toastBusy = false, toastTimer = 0;
function toast(html, now = false) {
  if (APP) { const d = document.createElement('div'); d.innerHTML = html; say(d.textContent, 3.6); return; }   // 桌面版沒有地方放橫幅，改由沙沙說出來
  if (now) { toastQ.length = 0; clearTimeout(toastTimer); showToast(html); return; }
  toastQ.push(html); if (!toastBusy) showToast(toastQ.shift());
}
function showToast(html) {
  const t = $('#toast'); toastBusy = true; t.innerHTML = html; t.classList.remove('hidden');
  t.animate([{ transform: 'translate(-50%,-30px) scale(.8)', opacity: 0 }, { transform: 'translate(-50%,4px) scale(1.04)', opacity: 1, offset: .6 }, { transform: 'translate(-50%,0) scale(1)', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.34,1.56,.64,1)' });
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.classList.add('hidden'); toastBusy = false; if (toastQ.length) showToast(toastQ.shift()); }, 3200);
}
let lastInteract = performance.now();

// ---------- 主迴圈 ----------
const RING = 326.73;
let prev = performance.now(), rafWin = window, rafId = 0;
// 開著小窗時改用小窗的畫面更新：主分頁被蓋住、切走，小窗裡的沙沙照樣會動
function schedule() { rafWin = mini ? mini.win : window; rafId = rafWin.requestAnimationFrame(loop); }
function reschedule() { try { rafWin.cancelAnimationFrame(rafId); } catch (e) { /* 小窗已關 */ } prev = performance.now(); schedule(); }
function loop() {
  const now = performance.now(), dt = Math.min(0.05, Math.max(0, (now - prev) / 1000)); prev = now;
  tick();
  ringBar.style.strokeDashoffset = String(RING * (1 - T.left / T.total));
  napTick(now);

  // 沙沙現在該做什麼：換姿勢 → 待機的小動作 → 打字、打呼
  if (!acting && !held) {
    const want = baseFrame();
    if (sasa.base !== want) act();
    else if (sasa.t >= nextFidget && !noFidget) fidget();
    else if (want === 'work') typing();
    else if (want === 'sleep' && sasa.t >= zNext) { zzz(); zNext = sasa.t + 1.6; }
    if (want === 'idle' && sasa.base === 'idle' && !acting) sasa.rot.t = lookAt * 4.5;
  }
  if (held) {                              // 被拎著：身體往移動的反方向甩，停下來會晃回去
    sasa.rot.t = clamp(-held.vx * 0.035, -26, 26);
    held.vx *= Math.max(0, 1 - 7 * dt);
  }
  tuneBreath();
  const st = sasa.update(dt);
  sasaView.render(st); if (mini) mini.view.render(st);

  if (bubbleUntil && sasa.t > bubbleUntil) bubbleDone();
  bubbleSp.step(dt); placeBubble(dt, false);

  friendFidget();
  for (const fr of friendEls) fr.view.render(fr.core.update(dt));
  drawFx(dt);
  schedule();
}

// ---------- 進場 ----------
// 沙沙從上面跳進來、落地、揮手打招呼。第一次見面用三句話說明這是什麼（老闆 12/22：看不懂桌寵是什麼）。
function enter(resumeLine) {
  const first = !S.met; if (first) { S.met = true; save(); }
  if (!CALM) { sasa.setBase(T.running ? 'idle' : 'cheer'); sasa.dropFrom(APP ? 250 : 215); }
  act(async (a, g) => {
    await a.landed(g); await a.sleep(0.3, g);
    if (T.running) { say('歡迎回來，計時還在跑喔'); return; }
    await a.pose('idle', g);
    if (first) saySeq(APP ? ['嗨，我搬來你的桌面了', '按住我可以拖著走', '按右鍵有選單可以用'] : ['我是沙沙，陪你專注的', '按開始專注，我就安靜陪你 25 分鐘', '做完一次給你一顆金沙']);
    else say(resumeLine || helloLine());
    await waveHand(a, g, 3); await a.sleep(0.5, g);
  });
}

// ---------- 綁定 ----------
function init() {
  const sel = $('#city');
  CITIES.forEach(([n]) => { const o = document.createElement('option'); o.value = o.textContent = n; sel.appendChild(o); });
  sel.value = S.city;
  sel.addEventListener('change', () => { S.city = sel.value; save(); loadWeather(); });

  // 防誤觸：點目前的模式不動作；有進度時要在 3 秒內再按一次才放棄這一輪
  let armed = null, armedAt = 0;
  const guarded = (key, msg, go) => {
    if (!hasProgress()) { go(); return; }
    if (armed === key && performance.now() - armedAt < 3000) { armed = null; go(); return; }
    armed = key; armedAt = performance.now(); toast(msg, true);
  };
  $$('.mode').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.mode === T.mode) return;
    sfx.pop(); guarded(`mode-${b.dataset.mode}`, '這一輪還沒完成，再按一次才會切換', () => setMode(b.dataset.mode));
  }));
  $$('.len').forEach((b) => {
    b.classList.toggle('on', +b.dataset.min === S.focusMin);
    b.addEventListener('click', () => {
      if (T.running) { toast('計時中不能改長度，先暫停喔', true); return; }
      S.focusMin = +b.dataset.min; save(); $$('.len').forEach((x) => x.classList.toggle('on', x === b)); setMode('focus');
    });
  });
  $('#btn-go').addEventListener('click', startPause);
  $('#btn-reset').addEventListener('click', () => { sfx.pop(); guarded('reset', '再按一次「重來」，這一輪就會清掉', () => { setMode(T.mode); say('重新開始，沒關係'); }); });
  if (APP) bindApp();
  else if ('documentPictureInPicture' in window) $('#btn-pip').addEventListener('click', () => openPip().then(reschedule).catch(() => {}));
  else $('#btn-pip').classList.add('hidden'); // 手機與 Safari 沒有小窗，乾脆不顯示
  const sb = $('#btn-sound');
  const syncSound = () => { sb.classList.toggle('off', !S.sound); sb.setAttribute('aria-pressed', S.sound); $('.ico', sb).textContent = S.sound ? '🔔' : '🔕'; };
  sb.addEventListener('click', () => { S.sound = !S.sound; save(); syncSound(); sfx.pop(); }); syncSound();
  $('#btn-rain').addEventListener('click', toggleRain);

  document.addEventListener('keydown', (e) => { if (e.code === 'Space' && e.target === document.body) { e.preventDefault(); startPause(); } });
  // 點畫面任何地方都算「有人在」：打瞌睡的沙沙會醒（點沙沙本人的反應在 tap() 裡）
  document.addEventListener('pointerdown', (e) => {
    lastInteract = performance.now();
    if (napping && !(e.target instanceof Element && e.target.closest('#sasa'))) wakeUp(false);
  });
  const measure = () => {
    sceneW = scene.clientWidth; sceneH = scene.clientHeight; sasaBottom = cssNum('--sasa-bottom', 42);
    sasaView.setHeight(cssNum('--sasa-h', 190)); renderFriends();
  };
  let resizeT = 0;
  addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(measure, 120); });
  sasa.onLand = (hit) => { if (hit > 250) puffAt(stage, sasa.ox.x, Math.min(1.2, hit / 420)); if (hit > 380) sfx.land(); };

  let o = null; try { o = JSON.parse(localStorage.getItem(TKEY) || 'null'); } catch (e) { o = null; } // 先讀，setMode 會覆寫存檔
  let resumeLine = '';
  setMode('focus');
  try { // 還原上次的計時（重新整理不會丟進度）
    if (o && MODES[o.mode] && o.total > 0) {
      setMode(o.mode); T.total = o.total; T.focusDone = o.focusDone || 0; T.left = Math.min(o.left, o.total);
      if (o.running) { T.endAt = o.endAt; T.running = true; T.left = o.endAt - Date.now(); }
      else if (T.left < T.total && T.left > 0) resumeLine = '上一輪停在這裡，按「繼續」接著做';
      saveT(); updateGoLabel();
    }
  } catch (e) { /* 壞掉的存檔就當沒有 */ }
  measure(); renderStats(); loadWeather();
  setInterval(loadWeather, 20 * 60_000);
  startTicker();
  enter(resumeLine);
  schedule();
}

// 桌面版專用：透明的地方讓滑鼠穿過去、右鍵選單、拖動小窗
let winDrag = null, summons = 0;
function bindApp() {
  document.body.classList.add('app'); $('#btn-pip').classList.add('hidden');
  if (APP.onWeather) APP.onWeather(() => { applyAppWeather(); S.weatherChanged = true; save(); checkAchieve(); });
  // 沙沙已經開著時又點了一次程式（或按系統匣小圖示把她叫出來）：揮揮手說她在這裡，使用者才知道「已經開著了」
  if (APP.onSummon) APP.onSummon(() => {
    summons++; lastInteract = performance.now();
    if (held) return;
    if (napping) { if (!acting) wakeUp(false); return; }
    if (!acting) { skit.greet(); say(pick(LINES.here)); }
  });
  // 只有沙沙、朋友、計時器擋得到滑鼠，其他透明的地方點下去會穿到後面的視窗
  if (APP.setHit) {
    let hit = null;
    const probe = (e) => {
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const on = !!held || !!winDrag || !!(el && el.closest('.actor-body img, .friend, .timer-card'));
      if (on !== hit) { hit = on; APP.setHit(on); }
    };
    addEventListener('mousemove', probe, true);
    document.addEventListener('mouseleave', () => { if (hit && !held && !winDrag) { hit = false; APP.setHit(false); } });
  }
  addEventListener('contextmenu', (e) => { e.preventDefault(); if (APP.showMenu) APP.showMenu(); });
  // 按住計時器的空白處也可以拖動整個小窗；沙沙站在上面會跟著晃
  const card = $('.timer-card');
  card.addEventListener('pointerdown', (e) => {
    if (e.button > 0 || e.target.closest('button')) return;
    winDrag = { id: e.pointerId, lastX: e.screenX, lastT: performance.now() };
    try { card.setPointerCapture(e.pointerId); } catch (err) { /* 沒有也沒關係 */ }
    if (APP.dragStart) APP.dragStart();
  });
  card.addEventListener('pointermove', (e) => {
    if (!winDrag || e.pointerId !== winDrag.id) return;
    const now = performance.now(), dt = Math.max(0.004, (now - winDrag.lastT) / 1000);
    sasa.rot.kick(clamp(-(e.screenX - winDrag.lastX) / dt * 0.004, -30, 30));
    for (const fr of friendEls) fr.core.rot.kick(clamp(-(e.screenX - winDrag.lastX) / dt * 0.004, -30, 30));
    winDrag.lastX = e.screenX; winDrag.lastT = now;
    if (APP.dragMove) APP.dragMove();
  });
  const endWin = (e) => { if (winDrag && e.pointerId === winDrag.id) { winDrag = null; if (APP.dragEnd) APP.dragEnd(); } };
  card.addEventListener('pointerup', endWin); card.addEventListener('pointercancel', endWin);
}
init();

// 給自動測試用的小入口（不影響一般使用）
window.__desk = {
  T, S, sasa, finish, FRIENDS, startPause, setMode, friendLine, friends: friendEls, tap, say,
  get acting() { return acting; }, get napping() { return napping; }, get held() { return !!held; }, get summons() { return summons; },
  nap() { lastInteract = -1e9; noNapUntil = 0; },
  still(v) { noFidget = !!v; },            // 測試用：先不要自己做小動作
  fidget(k) { return act(BITS[k]); }, skit,
  bubble: () => ({ text: bubble.textContent, shown: bubbleSp.t === 1, queue: sayQueue.length }),
  fx: () => parts.map((p) => p.kind), view: sasaView,
};
