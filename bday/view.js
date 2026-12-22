// 生日氣象站觀看頁：溫馨篇《零點，替你留一盞星光》7 幕＋紀念卡。
// 使用者內容一律用 textContent 放進畫面（網址可被任何人改，當不可信資料）。
import { decode, clean, station, forecast, dateText, isGumroadKey, GUMROAD, FREE_SCENES, countyName, t, isEN } from './lib.js?v=20261222a';

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
const raw = new URLSearchParams(location.hash.slice(1)).get('d');
const D = (raw && decode(raw)) || clean(t({ n: '小葵', c: 'TNN', m: '生日快樂！謝謝你今年一直都在。\n明年也一起去看海吧。', f: '阿哲', md: '12-24' },
  { n: 'Sunny', c: 'TNN', m: 'Happy birthday! Thanks for being there all year.\nLet’s go see the sea again next year.', f: 'Jay', md: '12-24' }));
const DEMO = !raw;
const PREVIEW = params.has('preview') && !DEMO;
let paid = DEMO || (!PREVIEW && isGumroadKey(D.k));   // 沒帶內容＝範例，整套給人看
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- 網路上再確認一次通行碼（不增加使用次數）；網路不通先當有效 ----
async function verify() {
  if (DEMO || !paid || !GUMROAD.product_id) return;
  try {
    const r = await fetch('https://api.gumroad.com/v2/licenses/verify', { method: 'POST', body: new URLSearchParams({ product_id: GUMROAD.product_id, license_key: D.k, increment_uses_count: 'false' }) });
    const j = await r.json();
    if (!j.success || (j.purchase && (j.purchase.refunded || j.purchase.chargebacked || j.purchase.disputed))) paid = false;
  } catch { /* 網路不通：防君子不防小人 */ }
}

// ---- 夜空（星星慢慢閃，點亮後變多）----
const sky = $('#sky'), g = sky.getContext('2d');
let stars = [], glow = 0, burst = [];
function resize() {
  const dpr = Math.min(2, devicePixelRatio || 1); sky.width = innerWidth * dpr; sky.height = innerHeight * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
  stars = Array.from({ length: Math.round(innerWidth * innerHeight / 5200) }, () => ({ x: Math.random() * innerWidth, y: Math.random() * innerHeight * .8, r: .5 + Math.random() * 1.4, p: Math.random() * 6.28, s: .6 + Math.random() * 1.4 }));
}
addEventListener('resize', resize); resize();
function draw(t) {
  g.clearRect(0, 0, innerWidth, innerHeight);
  for (const s of stars) { const a = .35 + .65 * (.5 + .5 * Math.sin(t / 1000 * s.s + s.p)) * (.6 + glow * .4); g.globalAlpha = a; g.fillStyle = '#fff6e3'; g.beginPath(); g.arc(s.x, s.y, s.r * (1 + glow * .4), 0, 6.29); g.fill(); }
  g.globalAlpha = 1;
  burst = burst.filter((b) => t - b.t0 < b.life);
  for (const b of burst) {
    const k = (t - b.t0) / b.life, e = 1 - Math.pow(1 - k, 3);
    g.globalAlpha = 1 - k * k; g.fillStyle = b.c;
    g.save(); g.translate(b.x + b.vx * e, b.y + b.vy * e + 120 * k * k); g.rotate(b.rot + k * 4); g.fillRect(-b.w / 2, -b.h / 2, b.w, b.h); g.restore();
  }
  g.globalAlpha = 1;
  requestAnimationFrame(draw);
}
requestAnimationFrame(draw);
function confetti(x = innerWidth / 2, y = innerHeight * .45, n = 70) {
  const C = ['#ffd77a', '#f08a7e', '#9fd3ff', '#fff6e3', '#b7e4a8'], t0 = performance.now();
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, sp = 90 + Math.random() * 220; burst.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 80, w: 5 + Math.random() * 6, h: 3 + Math.random() * 5, rot: Math.random() * 6, c: C[i % C.length], t0, life: 1400 + Math.random() * 900 }); }
}

// ---- 音樂盒（原創旋律，WebAudio 合成，不用外部音檔）----
let ac = null, musicOn = false, musicTimer = 0;
const MEL = [[76, 1], [79, 1], [84, 1], [83, 2], [79, 1], [81, 1], [79, 1], [76, 1], [77, 2], [74, 1],
  [76, 1], [79, 1], [84, 1], [86, 2], [84, 1], [83, 1], [81, 1], [79, 1], [84, 3],
  [81, 1], [84, 1], [88, 1], [86, 2], [84, 1], [83, 1], [84, 1], [86, 1], [79, 3],
  [76, 1], [79, 1], [84, 1], [83, 2], [81, 1], [79, 1], [77, 1], [74, 1], [72, 3]];
const BASS = [48, 55, 53, 43, 48, 52, 53, 55, 45, 53, 50, 43, 48, 55, 53, 48];
function note(m, t, dur, vol) {
  const o = ac.createOscillator(), o2 = ac.createOscillator(), v = ac.createGain();
  o.type = 'sine'; o2.type = 'triangle'; o.frequency.value = 440 * Math.pow(2, (m - 69) / 12); o2.frequency.value = o.frequency.value * 2;
  v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(vol, t + .008); v.gain.exponentialRampToValueAtTime(.0008, t + dur);
  const v2 = ac.createGain(); v2.gain.value = .18; o.connect(v); o2.connect(v2); v2.connect(v); v.connect(ac.destination);
  o.start(t); o2.start(t); o.stop(t + dur + .05); o2.stop(t + dur + .05);
}
function playLoop() {
  if (!musicOn) return;
  const beat = 60 / 76, t0 = ac.currentTime + .05; let t = t0;
  for (const [m, b] of MEL) { note(m, t, Math.max(1.4, b * beat * 1.6), .11); t += b * beat; }
  BASS.forEach((m, i) => note(m, t0 + i * beat * 3, beat * 3.2, .05));
  musicTimer = setTimeout(playLoop, (t - t0) * 1000);
}
function setMusic(on) {
  musicOn = on; $('#music').setAttribute('aria-pressed', String(on));
  if (on) { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); clearTimeout(musicTimer); playLoop(); } else clearTimeout(musicTimer);
}
$('#music').addEventListener('click', () => setMusic(!musicOn));
function chime(m = 84) { if (!musicOn || !ac) return; note(m, ac.currentTime, 1.2, .12); note(m + 7, ac.currentTime + .09, 1.2, .08); }

// ---- 角色與對話 ----
const who = $('#who'), bubble = $('#bubble');
function say(img, text) {
  who.src = `art/${img}.webp`; who.alt = img.startsWith('mimi') ? t('米米', 'Mimi') : t('沙沙', 'Sasa');
  who.classList.remove('pop'); void who.offsetWidth; who.classList.add('pop');
  bubble.textContent = text; bubble.classList.remove('in'); void bubble.offsetWidth; bubble.classList.add('in');
}
const scene = $('#scene'), next = $('#next');
function setScene(html) { scene.innerHTML = html; scene.firstElementChild && scene.firstElementChild.classList.add('fade-in'); }
function nextBtn(label = t('下一幕', 'Next')) {
  next.textContent = label; next.hidden = false; next.classList.remove('in'); void next.offsetWidth; next.classList.add('in');
  return new Promise((r) => next.addEventListener('click', () => { next.hidden = true; chime(79); r(); }, { once: true }));
}
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

const N = D.n, F = forecast(D), C = countyName(D.c);
$('#stationName').textContent = station(D);
document.title = t(`${station(D)}｜今晚只為你播報`, `${station(D)} | On air just for you tonight`);

// ---- 7 幕 ----
const SCENES = [
  async function open() {
    setScene(`<div><p class="big">23:59</p><p class="sub">${t('深夜，有一座氣象站亮起了燈', 'Late at night, a weather station switches on its lights')}</p></div>`);
    say('sasa_hi2', t(`晚安。這裡是只為${N}開的氣象站，今晚的播報，只有你一個觀眾。`, `Good evening. This station opened just for ${N}. Tonight’s broadcast has only one viewer: you.`));
    await wait(700); $('#sign').classList.add('on');
    await nextBtn(t('開始播報', 'Start the broadcast'));
    if (!musicOn && !params.has('mute')) setMusic(true);
  },
  async function countdown() {
    setScene(`<div><div class="clock" id="clk">23:59:57</div><p class="sub">${t('點三下，幫我們數到零點', 'Tap three times to count us down to midnight')}</p><button type="button" class="btn tapme" id="tap">${t('再一秒', 'One more second')}</button></div>`);
    say('mimi_stand', t('還差三秒。一起數，好嗎？', 'Three seconds to go. Count with us?'));
    const clk = $('#clk'), tap = $('#tap');
    for (let i = 58; i <= 60; i++) {
      await new Promise((r) => tap.addEventListener('click', r, { once: true }));
      clk.textContent = i === 60 ? '00:00:00' : `23:59:${i}`; clk.classList.remove('tick'); void clk.offsetWidth; clk.classList.add('tick'); chime(72 + (i - 58) * 4);
    }
    tap.remove(); glow = 1; confetti();
    scene.querySelector('.sub').textContent = t(`${dateText(D)}，${N}生日快樂`, `${dateText(D)}. Happy birthday, ${N}!`);
    say('mimi_laugh', t(`零點了！${N}，生日快樂！`, `It’s midnight! Happy birthday, ${N}!`));
    await nextBtn(t('看今天的天氣', 'See today’s weather'));
  },
  async function weather() {
    const box = el('div', 'wx'); box.append(el('h3', '', t(`${C}・今日生日天氣`, `${C} · Birthday Forecast`)), el('p', 'date', t(`${dateText(D)}　發布：生日氣象站`, `${dateText(D)} · Issued by the Birthday Station`)));
    const dl = el('dl'); box.append(dl); setScene(''); scene.append(box); box.classList.add('fade-in');
    const rows = [[t('天氣', 'Sky'), F.sky], [t('降雨機率', 'Chance of rain'), '0%', 'num'], [t('降禮物機率', 'Chance of gifts'), '100%', 'num'], [t('笑容指數', 'Smile index'), `${F.smile}`, 'num'], [t('體感溫度', 'Feels like'), F.feel], [t('風', 'Wind'), F.wind]];
    say('sasa_tea2', t('我平常很怕熱。不過今天的暖，我可以。', 'I usually can’t stand the heat. But today’s warmth? I’m fine with it.'));
    for (const [k, v, c] of rows) {
      const dt = el('dt', 'row', k), dd = el('dd', 'row' + (c ? ' ' + c : ''), v); dl.append(dt, dd);
      await wait(60); dt.classList.add('on'); dd.classList.add('on');
      if (c) await countUp(dd, v); else await wait(380);
    }
    await nextBtn();
  },
  async function clouds() {
    setScene('<div class="cloudbox" id="cb"></div>');
    const cb = $('#cb'); cb.innerHTML = starSVG('hidden-star', .5);
    say('mimi_surprised', t('咦，雲有點多。把雲撥開，下面藏著東西。', 'Hmm, it’s cloudy. Push the clouds away. Something is hiding underneath.'));
    const POS = [[8, 8], [46, 2], [18, 34], [52, 30], [28, 58], [58, 62]];
    let left = POS.length;
    await new Promise((done) => POS.forEach(([x, y], i) => {
      const b = el('button', 'cloud'); b.type = 'button'; b.setAttribute('aria-label', t('撥開雲', 'Push the cloud away')); b.style.left = x + '%'; b.style.top = y + '%'; b.innerHTML = cloudSVG();
      const push = (dx) => { if (b.classList.contains('gone')) return; b.style.transform = `translate(${dx}px, -30px) scale(.9)`; b.classList.add('gone'); chime(76 + i * 2); if (--left === 0) done(); };
      let sx = null; b.addEventListener('pointerdown', (e) => { sx = e.clientX; });
      b.addEventListener('pointerup', (e) => { const dx = sx == null ? 0 : e.clientX - sx; push(dx > 20 ? 260 : dx < -20 ? -260 : (x < 40 ? -260 : 260)); });
      b.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); push(260); } });
      cb.append(b);
    }));
    say('sasa_wow2', t('找到了。是一顆還沒有名字的星星。', 'Found it. A star that doesn’t have a name yet.'));
    await nextBtn();
  },
  async function star() {
    setScene(`<div><button type="button" class="star-btn" id="st" aria-label="${t('點亮星星', 'Light the star')}">${starSVG('', 1)}</button><p class="star-name" id="sn"></p><p class="sub" id="hint">${t('點一下，把它點亮', 'Tap to light it up')}</p></div>`);
    say('mimi_stand', t('這顆星星，想送給你。', 'We’d like to give this star to you.'));
    const st = $('#st'); await new Promise((r) => st.addEventListener('click', r, { once: true }));
    st.classList.add('lit'); glow = 2; chime(88); const sn = $('#sn'); sn.textContent = t(`${N}星`, `Star ${N}`); sn.classList.add('on'); $('#hint').textContent = t('從今天起，它有名字了', 'From today on, it has a name');
    say('sasa_love2', t('我們替你留了一盞星光。以後抬頭，就知道有人記得你。', 'We saved a little starlight for you. Whenever you look up, you’ll know someone remembers you.'));
    await nextBtn(t('還有一則特報', 'One more special report'));
  },
  async function alert() {
    const a = el('div', 'alert'), bar = el('div', 'bar'), sp = el('span', '', t(`生日特報　${C}地區　${N}生日快樂　請注意：今天會被很多人想念　`, `BIRTHDAY ALERT · ${C} area · Happy birthday, ${N} · Advisory: you will be missed by many people today · `)); bar.append(sp);
    const letter = el('div', 'letter', D.m || t(`${N}，生日快樂。\n願你新的一歲，天天都是好天氣。`, `Happy birthday, ${N}.\nMay every day of your new year be fair weather.`));
    if (D.f) letter.append(el('p', 'from', `— ${D.f}`));
    a.append(bar, letter); setScene(''); scene.append(a); a.classList.add('fade-in');
    say('sasa_hi2', D.f ? t(`這是${D.f}托我們轉播的私房特報。`, `${D.f} asked us to relay this private report.`) : t('這是一則只給你的私房特報。', 'This is a private report, just for you.'));
    await nextBtn(t('最後，許個願', 'Finally, make a wish'));
  },
  async function wish() {
    setScene(`<div><button type="button" class="cake" id="cake" aria-label="${t('吹熄蠟燭', 'Blow out the candle')}">${cakeSVG()}</button><p class="sub" id="wh">${t('閉上眼睛許願，再點火焰吹熄它', 'Close your eyes, make a wish, then tap the flame')}</p></div>`);
    say('mimi_laugh', t('許好了嗎？我們不偷看。', 'Done wishing? We won’t peek.'));
    const cake = $('#cake'); await new Promise((r) => cake.addEventListener('click', r, { once: true }));
    cake.classList.add('out'); chime(84); await wait(300); confetti(innerWidth / 2, innerHeight * .4, 110); glow = 3;
    $('#wh').textContent = t('願望已送達氣象站', 'Wish delivered to the station');
    say('sasa_congrats2', t(`${N}，生日快樂。今天的天氣，會一直這麼好。`, `Happy birthday, ${N}. May the weather stay this lovely.`));
    await nextBtn(t('收下紀念卡', 'Take your keepsake card'));
  },
];

async function countUp(dd, v) {
  const target = parseInt(v, 10), suf = v.replace(/^\d+/, ''); const t0 = performance.now(), dur = 700;
  await new Promise((r) => { const f = (t) => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); dd.textContent = Math.round(target * e) + suf; k < 1 ? requestAnimationFrame(f) : r(); }; requestAnimationFrame(f); });
}
function starSVG(cls, a) {
  return `<svg class="${cls}" viewBox="-50 -50 100 100" aria-hidden="true" style="opacity:${a}"><path d="M0-44 12-14 44-12 19 8 27 40 0 22-27 40-19 8-44-12-12-14Z" fill="#ffd77a" stroke="#fff6e3" stroke-width="5" stroke-linejoin="round"/><circle cx="-10" cy="-2" r="3" fill="#3b2d25"/><circle cx="10" cy="-2" r="3" fill="#3b2d25"/><path d="M-5 7q5 5 10 0" stroke="#3b2d25" stroke-width="2.4" fill="none" stroke-linecap="round"/></svg>`;
}
function cloudSVG() {
  return '<svg viewBox="0 0 150 74" aria-hidden="true"><path d="M30 66h92a24 24 0 0 0 2-48 32 32 0 0 0-58-6 24 24 0 0 0-38 18A18 18 0 0 0 30 66Z" fill="#e9ecf8" stroke="#fff" stroke-width="4"/><path d="M40 52h70" stroke="#cfd4ec" stroke-width="5" stroke-linecap="round"/></svg>';
}
function cakeSVG() {
  return `<svg viewBox="0 0 170 200" aria-hidden="true">
  <g class="smoke"><circle cx="85" cy="50" r="7" fill="#cfd4ec"/><circle cx="92" cy="36" r="5" fill="#cfd4ec"/></g>
  <g class="flame"><path d="M85 34c9 10 10 20 0 28-10-8-9-18 0-28Z" fill="#ffb347" stroke="#fff6e3" stroke-width="3"/><path d="M85 46c4 5 4 9 0 13-4-4-4-8 0-13Z" fill="#fff3b0"/></g>
  <rect x="80" y="62" width="10" height="34" rx="4" fill="#9fd3ff" stroke="#3b2d25" stroke-width="3"/>
  <path d="M22 110q63-22 126 0v66q-63 16-126 0Z" fill="#fff6e3" stroke="#3b2d25" stroke-width="4"/>
  <path d="M22 110q63-22 126 0q-6 16-16 6q-10 14-22 2q-12 14-26 2q-12 14-24 0q-12 12-22-2q-10 10-16-8Z" fill="#f08a7e" stroke="#3b2d25" stroke-width="4" stroke-linejoin="round"/>
  <circle cx="56" cy="146" r="5" fill="#ffd77a"/><circle cx="85" cy="152" r="5" fill="#9fd3ff"/><circle cx="114" cy="146" r="5" fill="#b7e4a8"/></svg>`;
}

// ---- 紀念卡（1080×1350 PNG）----
async function card() {
  try { await document.fonts.load('900 60px "Noto Serif TC"'); } catch {}
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1350; const x = c.getContext('2d');
  const gr = x.createLinearGradient(0, 0, 0, 1350); gr.addColorStop(0, '#1d2350'); gr.addColorStop(.75, '#3a3f7a'); gr.addColorStop(1, '#5b4f86'); x.fillStyle = gr; x.fillRect(0, 0, 1080, 1350);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 160; i++) { x.globalAlpha = .3 + rnd() * .7; x.fillStyle = '#fff6e3'; x.beginPath(); x.arc(rnd() * 1080, rnd() * 900, .8 + rnd() * 2.4, 0, 6.29); x.fill(); }
  x.globalAlpha = 1; x.textAlign = 'center'; x.fillStyle = '#ffd77a';
  const serif = isEN() ? 'Georgia, "Times New Roman", serif' : '"Noto Serif TC", "Songti TC", serif', sans = '"PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif';
  x.font = `700 30px ${sans}`; x.fillText(t('生 日 氣 象 台 ・ 紀 念 卡', 'BIRTHDAY WEATHER STATION · KEEPSAKE'), 540, 110);
  x.fillStyle = '#fff6e3'; x.font = `900 ${isEN() ? (station(D).length > 34 ? 40 : 50) : (station(D).length > 11 ? 62 : 72)}px ${serif}`; x.fillText(station(D), 540, 205, 960);
  x.font = `500 32px ${sans}`; x.globalAlpha = .8; x.fillText(t(`${dateText(D)}　零點播報`, `${dateText(D)} · Midnight broadcast`), 540, 260); x.globalAlpha = 1;
  // 預報卡
  rr(x, 90, 300, 900, 330, 34, '#fff6e3'); x.textAlign = 'left'; x.fillStyle = '#3b2d25';
  const rows = [[t('天氣', 'Sky'), F.sky], [t('降雨機率', 'Rain'), '0%'], [t('降禮物機率', 'Gifts'), '100%'], [t('體感溫度', 'Feels like'), F.feel], [t('今晚', 'Tonight'), t(`替你點亮了「${N}星」`, `We lit “Star ${N}” for you`)]];
  rows.forEach(([k, v], i) => { x.font = `500 30px ${sans}`; x.fillStyle = '#8a7563'; x.fillText(k, 140, 368 + i * 58); x.font = `800 34px ${sans}`; x.fillStyle = /%/.test(v) ? '#d9693f' : '#3b2d25'; x.fillText(v, 340, 368 + i * 58, 620); });
  // 私房祝福（最多 6 行）
  x.fillStyle = '#fff6e3'; x.font = `500 34px ${sans}`;
  const lines = wrap(x, D.m || t(`${N}，生日快樂。願你新的一歲，天天都是好天氣。`, `Happy birthday, ${N}. May every day of your new year be fair weather.`), 840).slice(0, 6);
  lines.forEach((l, i) => x.fillText(l, 120, 710 + i * 52));
  if (D.f) { x.textAlign = 'right'; x.font = `700 32px ${sans}`; x.fillStyle = '#ffd77a'; x.fillText(`— ${D.f}`, 960, 710 + lines.length * 52 + 14); }
  // 角色
  const [sa, mi] = await Promise.all([img('art/sasa_love2.webp'), img('art/mimi_laugh.webp')]);
  x.drawImage(mi, 120, 1350 - 76 - 300, 300 * mi.width / mi.height, 300);
  x.drawImage(sa, 1080 - 120 - 320 * sa.width / sa.height, 1350 - 76 - 320, 320 * sa.width / sa.height, 320);
  x.textAlign = 'center'; x.font = `500 24px ${sans}`; x.fillStyle = 'rgba(255,246,227,.7)'; x.fillText(t('沙漏工作室・sasa-games.web.app/bday', 'Sasa Studio · sasa-games.web.app/bday'), 540, 1318);
  return c.toDataURL('image/png');
}
function rr(x, a, b, w, h, r, f) { x.beginPath(); x.roundRect ? x.roundRect(a, b, w, h, r) : x.rect(a, b, w, h); x.fillStyle = f; x.fill(); }
function wrap(x, text, w) {
  const out = [];
  for (const para of String(text).split('\n')) { let line = ''; for (const ch of para) { if (x.measureText(line + ch).width > w) { out.push(line); line = ch; } else line += ch; } out.push(line); }
  return out;
}
const img = (src) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(new Image()); i.src = src; });

async function ending() {
  setScene(`<div class="end-card"><p class="sub">${t('紀念卡做好了，長按或下載存起來', 'Your keepsake card is ready. Long-press or download to keep it')}</p></div>`);
  say('mimi_laugh', t('這張卡給你留著。明年，氣象站還會為你開。', 'Keep this card. Next year, the station will open for you again.'));
  const url = await card(); const box = scene.querySelector('.end-card');
  const im = el('img'); im.src = url; im.alt = t(`${station(D)}紀念卡`, `${station(D)} keepsake card`); box.append(im);
  const row = el('div', 'row2'); const dl = el('a', 'btn', t('下載紀念卡', 'Download card')); dl.href = url; dl.download = t(`${N}的生日氣象站.png`, `${N}-birthday-station.png`);
  const again = el('button', 'btn ghost', t('再看一次', 'Watch again')); again.type = 'button'; again.addEventListener('click', () => run(0));
  const mk = el('a', 'btn ghost', t('也幫朋友開一座', 'Make one for a friend')); mk.href = './';
  row.append(dl, again, mk); box.append(row);
}
function lockPanel() {
  const box = el('div', 'lock');
  box.append(el('p', 'big', t('試看到這裡', 'End of preview')), el('p', 'sub', PREVIEW ? t('解鎖後會看到完整 7 幕、私房特報和紀念卡。', 'Unlock to see all 7 scenes, the private report and the keepsake card.') : t('這座氣象站還沒解鎖完整版，請送禮的人到製作頁輸入通行碼。', 'This station isn’t fully unlocked yet. Ask the sender to enter a pass code on the maker page.')));
  const a = el('a', 'btn', PREVIEW ? t('去解鎖', 'Unlock') : t('我也要開一座', 'Make my own')); a.href = './'; if (PREVIEW) { a.href = './#unlock'; a.target = '_top'; }
  box.append(a); setScene(''); scene.append(box); box.classList.add('fade-in');
  say('sasa_hi2', t('後面還有零點倒數、一顆星星，和一則私房特報。', 'Still to come: the midnight countdown, a star and a private report.'));
}

const dots = $('#dots'); dots.innerHTML = SCENES.map(() => '<i></i>').join('');
let runId = 0;
async function run(from) {
  const id = ++runId; glow = from ? glow : 0; $('#sign').classList.toggle('on', from > 0);
  for (let i = from; i < SCENES.length; i++) {
    [...dots.children].forEach((d, k) => d.classList.toggle('on', k === i));
    if (!paid && i >= FREE_SCENES) { lockPanel(); return; }
    await SCENES[i](); if (id !== runId) return;
  }
  [...dots.children].forEach((d) => d.classList.add('on'));
  await ending();
}
if (PREVIEW || DEMO) { $('#mark').hidden = false; $('#mark').textContent = DEMO ? t('範例', 'SAMPLE') : t('試看版', 'PREVIEW'); }
verify().finally(() => run(0));
// 給自動試玩用
window.__bday = { D, get paid() { return paid; } };
