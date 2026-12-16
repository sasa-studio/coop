// 沙沙陪你專注（試作）：番茄鐘＋台灣即時天氣＋收集朋友。
// 純前端、無登入，資料只存在 localStorage。之後要做 Steam 桌寵版時，邏輯可直接搬。
'use strict';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const ART = (n) => `art/sasa_${n}.webp`;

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

const MODES = { focus: { label: '專注', min: 25 }, short: { label: '小休息', min: 5 }, long: { label: '長休息', min: 15 } };

const KEY = 'sasa-desk-v1';
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' });
const save = () => localStorage.setItem(KEY, JSON.stringify(S));
const S = Object.assign({
  sand: 0, focusMin: 25, city: '台北', sound: true,
  day: today(), todayCount: 0, todayMin: 0, streak: 0, lastFocusDay: null, unlocked: [],
}, JSON.parse(localStorage.getItem(KEY) || '{}'));
if (S.day !== today()) { S.day = today(); S.todayCount = 0; S.todayMin = 0; save(); }

// ---------- 彈簧（Q 彈的縮放；不用線性） ----------
class Spring {
  constructor(k = 320, d = 14) { this.x = 1; this.v = 0; this.t = 1; this.k = k; this.d = d; }
  kick(v) { this.v += v; }
  step(dt) { const a = -this.k * (this.x - this.t) - this.d * this.v; this.v += a * dt; this.x += this.v * dt; return this.x; }
}

// ---------- 音效（WebAudio 現場合成，不用音檔） ----------
let ac = null;
const audio = () => (ac ||= new (window.AudioContext || window.webkitAudioContext)());
function tone(freq, t0, dur, type = 'triangle', vol = 0.18) {
  if (!S.sound) return;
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

// ---------- 畫面元件 ----------
const sasa = $('#sasa'), bubble = $('#bubble'), scene = $('#scene');
const sp = new Spring(), bubbleSp = new Spring(420, 16);
let pose = 'hi', poseUntil = 0;

function setPose(name, holdMs = 0) {
  if (name !== pose) { pose = name; sasa.src = ART(name); if (mini) mini.img.src = ART(name); sp.kick(-3.2); }
  poseUntil = holdMs ? performance.now() + holdMs : 0;
}
function say(text) { bubble.textContent = text; bubbleSp.x = 0.6; bubbleSp.v = 0; }

// 依狀態回到該有的姿勢
function basePose() {
  if (T.running && T.mode === 'focus') return 'work';
  if (T.running) return 'tea';
  if (performance.now() - lastInteract > 90_000) return 'sleep';
  return weather.night && !T.running ? 'game' : 'hi';
}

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
  if (!weather.ok) return '天氣抓不到，但我們還是可以專心';
  const t = weather.temp;
  if (weather.rain) return '外面在下雨，剛好待在室內專心';
  if (t >= 31) return '好熱…我先在旁邊沙浴降溫';
  if (t >= 28) return '有點熱，記得開電扇喝水';
  if (t <= 13) return '好冷，抱著熱茶一起努力';
  if (weather.night) return '夜貓子模式啟動，我最清醒了';
  return '天氣不錯，今天也一起加油吧';
}
async function loadWeather() {
  const c = CITIES.find((x) => x[0] === S.city) || CITIES[0];
  $('#weather-tag').textContent = `${c[0]}　讀取中…`;
  try {
    const u = `https://api.open-meteo.com/v1/forecast?latitude=${c[1]}&longitude=${c[2]}&current=temperature_2m,weather_code,is_day&timezone=Asia%2FTaipei`;
    const r = await fetch(u); if (!r.ok) throw new Error(r.status);
    const j = await r.json(), cur = j.current;
    const [label, kind] = weatherKind(cur.weather_code);
    Object.assign(weather, { ok: true, temp: Math.round(cur.temperature_2m), code: cur.weather_code, night: !cur.is_day, rain: kind === 'rain' });
    scene.className = `scene ${weather.night ? 'night' : 'day'} ${kind}${weather.temp >= 31 && kind === 'clear' && !weather.night ? ' hot' : ''}`;
    $('#weather-tag').textContent = `${c[0]}　${label}　${weather.temp}°C`;
  } catch (e) {
    weather.ok = false;
    const h = new Date().getHours(); weather.night = h < 6 || h >= 18;
    scene.className = `scene ${weather.night ? 'night' : 'day'} clear`;
    $('#weather-tag').textContent = `${c[0]}　天氣暫時抓不到`;
  }
  if (!T.running) say(weatherLine());
}

// ---------- 計時 ----------
const T = { mode: 'focus', running: false, endAt: 0, left: 25 * 60_000, total: 25 * 60_000, focusDone: 0 };
const fmt = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const modeMin = (m) => (m === 'focus' ? S.focusMin : MODES[m].min);

function setMode(m) {
  T.mode = m; T.running = false; T.total = T.left = modeMin(m) * 60_000;
  $$('.mode').forEach((b) => b.classList.toggle('on', b.dataset.mode === m));
  $('.timer-card').classList.toggle('break', m !== 'focus');
  $('#len-row').classList.toggle('hidden', m !== 'focus');
  updateGoLabel(); setPose(basePose());
}
function updateGoLabel() {
  const label = T.running ? '暫停' : (T.left < T.total ? '繼續' : (T.mode === 'focus' ? '開始專注' : '開始休息'));
  $('#btn-go').textContent = label;
  if (mini) mini.go.textContent = T.running ? '暫停' : '開始';
}
function startPause() {
  lastInteract = performance.now();
  if (T.running) { T.left = T.endAt - Date.now(); T.running = false; say('先停一下，沒關係'); setPose('think'); }
  else {
    T.endAt = Date.now() + T.left; T.running = true; sfx.start();
    if (T.mode === 'focus') { say(pick(['開工！我陪你', '一次做一件事就好', '手機先放旁邊喔'])); setPose('work'); }
    else { say(pick(['休息一下，喝杯茶', '伸個懶腰吧', '看看窗外讓眼睛休息'])); setPose('tea'); }
    if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
  }
  updateGoLabel();
}
function finish() {
  T.running = false; T.left = 0;
  if (T.mode === 'focus') {
    T.focusDone++;
    S.sand++; S.todayCount++; S.todayMin += S.focusMin;
    const d = today();
    if (S.lastFocusDay !== d) {
      const y = new Date(Date.now() - 86_400_000).toLocaleDateString('sv-SE', { timeZone: 'Asia/Taipei' });
      S.streak = S.lastFocusDay === y ? S.streak + 1 : 1; S.lastFocusDay = d;
    }
    save(); sfx.done(); burst(); setPose('congrats', 6000);
    say(`完成！得到一顆金沙（共 ${S.sand} 顆）`);
    notify('專注完成！', `得到一顆金沙，休息 ${MODES[T.focusDone % 4 === 0 ? 'long' : 'short'].min} 分鐘吧`);
    checkUnlock(); renderStats();
    setTimeout(() => setMode(T.focusDone % 4 === 0 ? 'long' : 'short'), 2600);
  } else {
    sfx.start(); notify('休息結束', '回來繼續吧，沙沙在等你'); say('休息好了，回來繼續吧'); setPose('ok', 4000);
    setTimeout(() => setMode('focus'), 1800);
  }
}
function notify(title, body) {
  if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
    try { new Notification(title, { body, icon: ART('congrats') }); } catch (e) { /* 部分手機不支援 */ }
  }
}

// ---------- 朋友 ----------
const friendEls = [];
function renderFriends() {
  const box = $('#friends'); box.innerHTML = ''; friendEls.length = 0;
  const list = FRIENDS.filter((f) => S.unlocked.includes(f.id));
  // 左右兩邊輪流坐，避開中間的沙沙
  list.forEach((f, i) => {
    const side = i % 2 === 0 ? -1 : 1, slot = Math.floor(i / 2);
    const el = document.createElement('div'); el.className = 'friend';
    const pct = 50 + side * (24 + slot * 9);
    el.style.left = `calc(${pct}% - 35px)`; el.style.zIndex = 10 - slot;
    const img = new Image(); img.src = `art/f_${f.id}.webp`; img.alt = f.name; img.draggable = false; el.appendChild(img);
    const s = new Spring(300, 12); s.x = 0;
    el.addEventListener('pointerdown', () => { s.kick(-4); sfx.pop(); say(`${f.name}：${pick(f.lines)}`); lastInteract = performance.now(); });
    box.appendChild(el); friendEls.push({ el, s, phase: i * 1.3 });
  });
}
function checkUnlock() {
  const f = FRIENDS.find((x) => S.sand >= x.need && !S.unlocked.includes(x.id));
  if (!f) return;
  S.unlocked.push(f.id); save();
  setTimeout(() => {
    renderFriends(); sfx.unlock();
    const last = friendEls[friendEls.length - 1]; if (last) { last.s.x = 0; last.s.kick(8); }
    toast(`<img src="art/f_${f.id}.webp" alt="">${f.name}搬來陪你了！`);
    say(`${f.name}：${f.lines[0]}`);
  }, 1400);
}
function renderStats() {
  $('#st-sand').textContent = S.sand; $('#st-today').textContent = S.todayCount;
  $('#st-min').textContent = S.todayMin; $('#st-streak').textContent = S.streak;
  const nx = FRIENDS.find((x) => !S.unlocked.includes(x.id));
  const box = $('#next-unlock');
  if (!nx) { box.innerHTML = '九位朋友全員到齊，謝謝你的每一次專注'; return; }
  const prev = FRIENDS[FRIENDS.indexOf(nx) - 1]?.need || 0;
  const p = Math.min(1, (S.sand - prev) / (nx.need - prev));
  box.innerHTML = `<img src="art/f_${nx.id}.webp" alt="">再 ${nx.need - S.sand} 顆金沙，下一位朋友就會搬來<span class="bar"><i style="width:${p * 100}%"></i></span>`;
}

// ---------- 小窗（Document Picture-in-Picture，Chrome／Edge 電腦版） ----------
let mini = null;
async function openPip() {
  if (!('documentPictureInPicture' in window)) { toast('這個瀏覽器不支援小窗，請用電腦版 Chrome 或 Edge'); return; }
  if (mini) { mini.win.close(); return; }
  const win = await documentPictureInPicture.requestWindow({ width: 240, height: 260 });
  const link = win.document.createElement('link'); link.rel = 'stylesheet'; link.href = new URL('desk.css', location.href).href;
  win.document.head.appendChild(link);
  const node = $('#mini-tpl').content.firstElementChild.cloneNode(true);
  win.document.body.style.margin = '0'; win.document.body.appendChild(node);
  mini = { win, img: $('.mini-sasa', node), time: $('.mini-time', node), go: $('.mini-go', node), sp: new Spring() };
  mini.img.src = ART(pose); updateGoLabel();
  mini.go.addEventListener('click', startPause);
  mini.img.addEventListener('pointerdown', () => { mini.sp.kick(-5); sfx.pop(); });
  win.addEventListener('pagehide', () => { mini = null; $('#btn-pip').textContent = '小窗'; });
  $('#btn-pip').textContent = '收回';
  say('我在小窗裡陪你，切去工作吧');
}

// ---------- 特效：完成時噴金沙 ----------
const fx = $('#fx'), fctx = fx.getContext('2d');
let parts = [];
function burst() {
  const r = sasa.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height * 0.45;
  for (let i = 0; i < 46; i++) {
    const a = Math.random() * Math.PI * 2, v = 260 + Math.random() * 420;
    parts.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 380, life: 1, r: 3 + Math.random() * 4, c: Math.random() < 0.7 ? '#ffd66b' : '#fff6e4' });
  }
}
function drawFx(dt) {
  const dpr = devicePixelRatio || 1;
  if (fx.width !== innerWidth * dpr) { fx.width = innerWidth * dpr; fx.height = innerHeight * dpr; }
  fctx.setTransform(dpr, 0, 0, dpr, 0, 0); fctx.clearRect(0, 0, innerWidth, innerHeight);
  parts = parts.filter((p) => (p.life -= dt * 0.8) > 0);
  for (const p of parts) {
    p.vy += 1100 * dt; p.vx *= 0.985; p.x += p.vx * dt; p.y += p.vy * dt;
    fctx.globalAlpha = Math.min(1, p.life * 2); fctx.fillStyle = p.c; fctx.strokeStyle = '#3a2a1e'; fctx.lineWidth = 2;
    fctx.beginPath(); fctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); fctx.fill(); fctx.stroke();
  }
  fctx.globalAlpha = 1;
}

// ---------- 小工具 ----------
const pick = (a) => a[Math.floor(Math.random() * a.length)];
let toastTimer = 0;
function toast(html) {
  const t = $('#toast'); t.innerHTML = html; t.classList.remove('hidden');
  t.animate([{ transform: 'translate(-50%,-30px) scale(.8)', opacity: 0 }, { transform: 'translate(-50%,4px) scale(1.04)', opacity: 1, offset: .6 }, { transform: 'translate(-50%,0) scale(1)', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.34,1.56,.64,1)' });
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.add('hidden'), 3200);
}
let lastInteract = performance.now();

// ---------- 主迴圈 ----------
const RING = 326.73;
let prev = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
  if (T.running) { T.left = T.endAt - Date.now(); if (T.left <= 0) finish(); }
  const txt = fmt(T.left);
  $('#time').textContent = txt; if (mini) mini.time.textContent = txt;
  document.title = T.running ? `${txt}・${MODES[T.mode].label}｜沙沙陪你專注` : '沙沙陪你專注（試作）';
  $('#ring-bar').style.strokeDashoffset = String(RING * (1 - T.left / T.total));

  if (poseUntil && now > poseUntil) poseUntil = 0;
  if (!poseUntil) { const b = basePose(); if (b !== pose) { setPose(b); if (b === 'sleep') say('Zzz…（點我叫醒）'); } }

  // 沙沙：彈簧縮放＋呼吸（工作時打字的小跳動）
  const s = sp.step(dt), t = now / 1000;
  const breathe = pose === 'work' ? Math.abs(Math.sin(t * 7)) * 0.025 : Math.sin(t * 2.2) * 0.018;
  const sy = s + breathe, sx = 2 - s - breathe * 0.6;
  sasa.style.transform = `scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
  if (mini) { const m = mini.sp.step(dt); mini.img.style.transform = `scale(${(2 - m - breathe * 0.6).toFixed(4)}, ${(m + breathe).toFixed(4)})`; }
  const b = bubbleSp.step(dt); bubble.style.transform = `translateX(-50%) scale(${b.toFixed(4)})`;
  for (const f of friendEls) {
    const v = f.s.step(dt), br = Math.sin(t * 2 + f.phase) * 0.02;
    f.el.style.transform = `scale(${(2 - v - br).toFixed(4)}, ${(v + br).toFixed(4)})`;
  }
  drawFx(dt);
  requestAnimationFrame(loop);
}

// ---------- 綁定 ----------
function init() {
  const sel = $('#city');
  CITIES.forEach(([n]) => { const o = document.createElement('option'); o.value = o.textContent = n; sel.appendChild(o); });
  sel.value = S.city;
  sel.addEventListener('change', () => { S.city = sel.value; save(); loadWeather(); });

  $$('.mode').forEach((b) => b.addEventListener('click', () => { sfx.pop(); setMode(b.dataset.mode); }));
  $$('.len').forEach((b) => {
    b.classList.toggle('on', +b.dataset.min === S.focusMin);
    b.addEventListener('click', () => {
      if (T.running) { toast('計時中不能改長度，先暫停喔'); return; }
      S.focusMin = +b.dataset.min; save(); $$('.len').forEach((x) => x.classList.toggle('on', x === b)); setMode('focus');
    });
  });
  $('#btn-go').addEventListener('click', startPause);
  $('#btn-reset').addEventListener('click', () => { sfx.pop(); setMode(T.mode); say('重新開始，沒關係'); });
  if ('documentPictureInPicture' in window) $('#btn-pip').addEventListener('click', openPip);
  else $('#btn-pip').classList.add('hidden'); // 手機與 Safari 沒有小窗，乾脆不顯示
  const sb = $('#btn-sound');
  const syncSound = () => { sb.classList.toggle('off', !S.sound); sb.textContent = S.sound ? '🔔' : '🔕'; };
  sb.addEventListener('click', () => { S.sound = !S.sound; save(); syncSound(); sfx.pop(); }); syncSound();
  $('#btn-rain').addEventListener('click', toggleRain);

  sasa.addEventListener('pointerdown', () => {
    lastInteract = performance.now(); sp.kick(-5.5); sfx.pop();
    if (pose === 'sleep') { setPose('huh', 1800); say('嗯？我醒了我醒了'); return; }
    if (T.running && T.mode === 'focus') { setPose('ok', 1500); say(pick(['我在，繼續加油', '專心專心', '你做得很好'])); return; }
    const r = pick([['love', '喜歡你來陪我'], ['wow', '今天想做什麼呢'], ['great', '你最棒了'], ['hungry', '有點餓…先專心一輪再吃'], ['think', weatherLine()]]);
    setPose(r[0], 2200); say(r[1]);
  });
  document.addEventListener('keydown', (e) => { if (e.code === 'Space' && e.target === document.body) { e.preventDefault(); startPause(); } });
  document.addEventListener('pointerdown', () => { lastInteract = performance.now(); });

  setMode('focus'); renderFriends(); renderStats(); loadWeather();
  setInterval(loadWeather, 20 * 60_000);
  requestAnimationFrame(loop);
}
init();

// 給自動測試用的小入口（不影響一般使用）
window.__desk = { S, T, finish, FRIENDS };
