// 生日氣象站觀看頁：溫馨篇《零點，替你留一盞星光》7 幕＋紀念卡。
// 使用者內容一律用 textContent 放進畫面（網址可被任何人改，當不可信資料）。
import { decode, clean, station, forecast, dateText, isGumroadKey, stampOk, GUMROAD, FREE_SCENES, countyName, t, isEN } from './lib.js?v=20270102a';
import { LINES } from './scripts.js?v=20270102a';

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
const raw = new URLSearchParams(location.hash.slice(1)).get('d');
// 沒帶內容就是範例；範例用 ?s=warm｜fun｜elder 換劇本，三篇各有自己的壽星和祝福
const DEMOS = {
  warm: [{ n: '小葵', c: 'TNN', m: '生日快樂！謝謝你今年一直都在。\n明年也一起去看海吧。', f: '阿哲', md: '03-15' },
    { n: 'Sunny', c: 'TNN', m: 'Happy birthday! Thanks for being there all year.\nLet’s go see the sea again next year.', f: 'Jay', md: '03-15' }],
  fun: [{ n: '阿宏', c: 'TXG', m: '又老一歲了，恭喜！\n你上次說要請客，我有截圖。', f: '全體同事', md: '06-08' },
    { n: 'Leo', c: 'TXG', m: 'One year older. Congratulations!\nYou said dinner was on you. I kept the screenshot.', f: 'The whole team', md: '06-08' }],
  elder: [{ n: '媽媽', c: 'KHH', m: '媽，生日快樂。\n這些年辛苦您了，星期天我們回家吃飯，碗我來洗。', f: '小瑜', md: '09-20' },
    { n: 'Mom', c: 'KHH', m: 'Happy birthday, Mom.\nThank you for everything. We’ll be home for dinner on Sunday, and I’m doing the dishes.', f: 'Yu', md: '09-20' }],
};
const ds = Object.hasOwn(DEMOS, params.get('s')) ? params.get('s') : 'warm';
const D = (raw && decode(raw)) || clean({ ...t(...DEMOS[ds]), s: ds });
const DEMO = !raw;
const PREVIEW = params.has('preview') && !DEMO;
// 沒帶內容＝範例，整套給人看。新連結帶完整版標記（離線就能判斷）；舊連結帶通行碼，要上網再確認
const STAMPED = stampOk(D);
let paid = DEMO || (!PREVIEW && (STAMPED || isGumroadKey(D.k)));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- 舊連結：網路上再確認一次通行碼（不增加使用次數）；網路不通先當有效 ----
async function verify() {
  if (DEMO || STAMPED || !paid || !GUMROAD.product_id) return;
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
// 公開範例中途的「我也要做」：只有確認是範例才建立，只在指定幕次、劇情走完時出現
const ctrl = document.querySelector('.ctrl');
let mine = null;
function showMine(on) {
  if (!DEMO) return;
  if (!mine) { mine = el('a', 'mine', t('我也要做', 'Make one')); mine.href = `./?s=${D.s}#who`; mine.target = '_top'; next.before(mine); }
  mine.hidden = !on; ctrl.classList.remove('tight');
  if (!on) return;
  // 永遠只有一排，不搶劇情的高度：放不下先縮成文字連結，再放不下這一幕就不出現
  const over = () => ctrl.scrollWidth > ctrl.clientWidth;
  ctrl.classList.add('measure');
  if (over()) ctrl.classList.add('tight');
  if (over()) mine.hidden = true;
  ctrl.classList.remove('measure');
}
function nextBtn(label = t('下一幕', 'Next'), withMine = false) {
  next.textContent = label; next.hidden = false; showMine(withMine); next.classList.remove('in'); void next.offsetWidth; next.classList.add('in');
  return new Promise((r) => next.addEventListener('click', () => { next.hidden = true; showMine(false); chime(79); r(); }, { once: true }));
}
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

const N = D.n, F = forecast(D), C = countyName(D.c);
// 劇本台詞：{N}{C}{F}{D} 一次代入（壽星名字裡就算有 {C} 也不會被再換一次）
const L = LINES[D.s] || LINES.warm;
const fill = (s) => s.replace(/\{([NCFD])\}/g, (_, x) => ({ N, C, F: D.f, D: dateText(D) })[x]);
const T = (k) => fill(t(...L[k]));
// 放進 innerHTML 的台詞一律先跳脫：台詞可以代入壽星名字、署名，網址內容是不可信資料
const H = (k) => T(k).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
if (D.s !== 'warm') document.body.classList.add('s-' + D.s);
$('#stationName').textContent = station(D);
document.title = t(`${station(D)}｜今晚只為你播報`, `${station(D)} | On air just for you tonight`);

// ---- 7 幕 ----
const SCENES = [
  async function open() {
    setScene(`<div><p class="big">${L.clockStart.join(':')}</p><p class="sub">${H('openSub')}</p></div>`);
    say('sasa_hi2', T('openSay'));
    await wait(700); $('#sign').classList.add('on');
    await nextBtn(T('openBtn'));
    if (!musicOn && !params.has('mute')) setMusic(true);
  },
  async function countdown() {
    setScene(`<div><div class="clock" id="clk">${L.clockStart.join(':')}:57</div><p class="sub">${H('cdSub')}</p><button type="button" class="btn tapme" id="tap">${t('再一秒', 'One more second')}</button></div>`);
    say('mimi_stand', T('cdSay'));
    const clk = $('#clk'), tap = $('#tap');
    for (let i = 58; i <= 60; i++) {
      await new Promise((r) => tap.addEventListener('click', r, { once: true }));
      clk.textContent = i === 60 ? L.clockEnd : `${L.clockStart.join(':')}:${i}`; clk.classList.remove('tick'); void clk.offsetWidth; clk.classList.add('tick'); chime(72 + (i - 58) * 4);
    }
    tap.remove(); glow = 1; confetti();
    scene.querySelector('.sub').textContent = T('cdDone');
    say('mimi_laugh', T('cdSay2'));
    await nextBtn(PREVIEW ? t('看看後面還有什麼', 'See what comes next') : t('看今天的天氣', 'See today’s weather'));
  },
  async function weather() {
    const box = el('div', 'wx'); box.append(el('h3', '', T('wxTitle')), el('p', 'date', t(`${dateText(D)}　發布：生日氣象站`, `${dateText(D)} · Issued by the Birthday Station`)));
    const dl = el('dl'); box.append(dl); setScene(''); scene.append(box); box.classList.add('fade-in');
    const rows = [[t('天氣', 'Sky'), F.sky], [t('降雨機率', 'Chance of rain'), '0%', 'num'], [T('wxGift'), '100%', 'num'], [t('笑容指數', 'Smile index'), `${F.smile}`, 'num'], [t('體感溫度', 'Feels like'), F.feel], [t('風', 'Wind'), F.wind]];
    say('sasa_tea2', T('wxSay'));
    for (const [k, v, c] of rows) {
      const dt = el('dt', 'row', k), dd = el('dd', 'row' + (c ? ' ' + c : ''), v); dl.append(dt, dd);
      await wait(60); dt.classList.add('on'); dd.classList.add('on');
      if (c) await countUp(dd, v); else await wait(380);
    }
    await nextBtn(undefined, true);
  },
  async function clouds() {
    setScene('<div class="cloudbox" id="cb"></div>');
    const cb = $('#cb'); cb.innerHTML = starSVG('hidden-star', .5);
    say('mimi_surprised', T('cloudSay'));
    const POS = [[8, 8], [46, 2], [18, 34], [52, 30], [28, 58], [58, 62]];
    let left = POS.length;
    await new Promise((done) => POS.forEach(([x, y], i) => {
      const b = el('button', 'cloud'); b.type = 'button'; b.setAttribute('aria-label', t('撥開雲', 'Push the cloud away')); b.style.left = `calc((100% - var(--cw)) * ${x / 58})`; b.style.top = `calc((100% - var(--ch)) * ${y / 62})`; // 六朵都排在看得到的範圍
      b.innerHTML = cloudSVG();
      const push = (dx) => { if (b.classList.contains('gone')) return; b.style.transform = `translate(${dx}px, -30px) scale(.9)`; b.classList.add('gone'); chime(76 + i * 2); if (--left === 0) done(); };
      let sx = null; b.addEventListener('pointerdown', (e) => { sx = e.clientX; });
      b.addEventListener('pointerup', (e) => { const dx = sx == null ? 0 : e.clientX - sx; push(dx > 20 ? 260 : dx < -20 ? -260 : (x < 40 ? -260 : 260)); });
      b.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); push(260); } });
      cb.append(b);
    }));
    say('sasa_wow2', T('cloudDone'));
    await nextBtn(undefined, true);
  },
  async function star() {
    setScene(`<div><button type="button" class="star-btn" id="st" aria-label="${t('點亮星星', 'Light the star')}">${starSVG('', 1)}</button><p class="star-name" id="sn"></p><p class="sub" id="hint">${t('點一下，把它點亮', 'Tap to light it up')}</p></div>`);
    say('mimi_stand', T('starSay'));
    const st = $('#st'); await new Promise((r) => st.addEventListener('click', r, { once: true }));
    st.classList.add('lit'); glow = 2; chime(88); const sn = $('#sn'); sn.textContent = T('starName'); sn.classList.add('on'); $('#hint').textContent = T('starHint');
    say('sasa_love2', T('starSay2'));
    await nextBtn(T('starBtn'), true);
  },
  async function alert() {
    const a = el('div', 'alert'), bar = el('div', 'bar'), sp = el('span', '', T('ticker')); bar.append(sp);
    const letter = el('div', 'letter', D.m || T('letter'));
    if (D.f) letter.append(el('p', 'from', `— ${D.f}`));
    a.append(bar, letter); setScene(''); scene.append(a); a.classList.add('fade-in');
    say('sasa_hi2', D.f ? T('alertSayF') : T('alertSay'));
    await nextBtn(T('alertBtn'));
  },
  async function wish() {
    setScene(`<div><button type="button" class="cake" id="cake" aria-label="${t('吹熄蠟燭', 'Blow out the candle')}">${cakeSVG()}</button><p class="sub" id="wh">${H('wishHint')}</p></div>`);
    say('mimi_laugh', T('wishSay'));
    const cake = $('#cake'); await new Promise((r) => cake.addEventListener('click', r, { once: true }));
    cake.classList.add('out'); chime(84); await wait(300); confetti(innerWidth / 2, innerHeight * .4, 110); glow = 3;
    $('#wh').textContent = T('wishDone');
    say('sasa_congrats2', T('wishSay2'));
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
  // 三篇底色：溫馨＝夜空、搞笑＝糖果紫、敬長輩＝清晨
  const GR = { warm: ['#1d2350', '#3a3f7a', '#5b4f86'], fun: ['#33204f', '#6a3470', '#b0577a'], elder: ['#25335f', '#6c6896', '#d79a7e'] }[D.s] || ['#1d2350', '#3a3f7a', '#5b4f86'];
  const gr = x.createLinearGradient(0, 0, 0, 1350); gr.addColorStop(0, GR[0]); gr.addColorStop(.75, GR[1]); gr.addColorStop(1, GR[2]); x.fillStyle = gr; x.fillRect(0, 0, 1080, 1350);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 160; i++) { x.globalAlpha = .3 + rnd() * .7; x.fillStyle = '#fff6e3'; x.beginPath(); x.arc(rnd() * 1080, rnd() * 900, .8 + rnd() * 2.4, 0, 6.29); x.fill(); }
  x.globalAlpha = 1; x.textAlign = 'center'; x.fillStyle = '#ffd77a';
  const serif = isEN() ? 'Georgia, "Times New Roman", serif' : '"Noto Serif TC", "Songti TC", serif', sans = '"PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif';
  x.font = `700 30px ${sans}`; x.fillText(T('cardHead'), 540, 110, 980);
  x.fillStyle = '#fff6e3'; x.font = `900 ${isEN() ? (station(D).length > 34 ? 40 : 50) : (station(D).length > 11 ? 62 : 72)}px ${serif}`; x.fillText(station(D), 540, 205, 960);
  x.font = `500 32px ${sans}`; x.globalAlpha = .8; x.fillText(T('cardWhen'), 540, 260); x.globalAlpha = 1;
  // 預報卡
  rr(x, 90, 300, 900, 330, 34, '#fff6e3'); x.textAlign = 'left'; x.fillStyle = '#3b2d25';
  const rows = [[t('天氣', 'Sky'), F.sky], [t('降雨機率', 'Rain'), '0%'], [T('wxGift'), '100%'], [t('體感溫度', 'Feels like'), F.feel], [T('cardTonight'), T('cardStar')]];
  rows.forEach(([k, v], i) => { x.font = `500 30px ${sans}`; x.fillStyle = '#8a7563'; x.fillText(k, 140, 368 + i * 58, 185); x.font = `800 34px ${sans}`; x.fillStyle = /%/.test(v) ? '#d9693f' : '#3b2d25'; x.fillText(v, 340, 368 + i * 58, 620); });
  // 私房祝福（最多 6 行）
  x.fillStyle = '#fff6e3'; x.font = `500 34px ${sans}`;
  const lines = wrap(x, D.m || T('letter'), 840).slice(0, 6);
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
  document.body.classList.add('ended');
  setScene(`<div class="end-card"><p class="sub">${H('endSub')}</p></div>`);
  say('mimi_laugh', T('endSay'));
  const url = await card(); const box = scene.querySelector('.end-card');
  const im = el('img'); im.src = url; im.alt = t(`${station(D)}紀念卡`, `${station(D)} keepsake card`); box.append(im);
  const row = el('div', 'row2'); const dl = el('a', 'btn', t('下載紀念卡', 'Download card')); dl.href = url; dl.download = t(`${N}的生日氣象站.png`, `${N}-birthday-station.png`);
  const again = el('button', 'btn ghost', t('再看一次', 'Watch again')); again.type = 'button'; again.addEventListener('click', () => run(0));
  row.append(dl, again);
  // 「也幫朋友開一座」只放在公開範例；壽星收到的正式連結從頭到尾都不導購
  if (DEMO) { const mk = el('a', 'btn ghost', t('也幫朋友開一座', 'Make one for a friend')); mk.href = `./?s=${D.s}#make`; mk.target = '_top'; row.append(mk); } box.append(row);
}
// 試看結尾：先讓客人看到自己寫的那段話長什麼樣子，再談解鎖。只給靜態片段，正式播報留在完整版
const REP_LINES = 4, REP_CHARS = 48;
// 最多 48 字、4 個實際排出來的行（空行也算一行），先到先停；短句完整顯示。回傳有沒有截斷
function fitReport(box, text) {
  const ch = [...text], lh = parseFloat(getComputedStyle(box).lineHeight), fits = () => box.scrollHeight <= lh * REP_LINES + 2;
  let n = Math.min(ch.length, REP_CHARS);
  box.textContent = text; if (n === ch.length && fits()) return false;
  do { box.textContent = ch.slice(0, n).join('').trimEnd() + '…'; } while (!fits() && --n > 0);
  return true;
}
async function thumbCard() {
  const src = await img(await card()), c = document.createElement('canvas'); c.width = 324; c.height = 405; const x = c.getContext('2d');
  x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, 324, 405);
  x.translate(162, 200); x.rotate(-.35); x.textAlign = 'center'; x.font = '900 64px "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif'; x.fillStyle = 'rgba(255,246,227,.42)'; x.fillText(t('試看', 'PREVIEW'), 0, 22, 300);
  return c.toDataURL('image/jpeg', .85);
}
// 嵌在製作頁右邊時，捲到同一頁的那一步，不重新載入；另開分頁時回製作頁（草稿存在裝置上，內容還在）
function makerLink(text, cls, hash) {
  const a = el('a', cls, text); a.target = '_top'; a.href = './' + hash;
  try { if (parent !== window) a.href = parent.location.href.split('#')[0] + hash; } catch { /* 被別的網站嵌入 */ }
  return a;
}
function previewEnd() {
  const box = el('div', 'pend'), wrote = !!D.m.trim();
  const say1 = el('div', 'psay'), face = el('img'); face.src = 'art/sasa_hi2.webp'; face.alt = t('沙沙', 'Sasa');
  say1.append(face, el('p', '', T('repSay')));
  const rep = el('div', 'rep'), bar = el('div', 'rbar'); bar.append(el('b', '', t('生日特報', 'Birthday report')), el('span', '', t('試看', 'PREVIEW')));
  const body = el('p', 'rtext'), in1 = el('div', 'rin'); in1.append(el('p', 'rto', t(`給${N}`, `To ${N}`)), body); rep.append(bar, in1);
  if (D.f) in1.append(el('p', 'rfrom', `— ${D.f}`));
  in1.append(el('p', 'rfoot', t('私房特報・試看', 'Private report · preview')));
  box.append(say1, rep);
  const buy = (c) => makerLink(t('NT$99 解鎖完整版', 'Unlock it all · NT$99'), c, '#unlock'), edit = (x, c) => makerLink(x, c, '#words');
  if (wrote) box.append(el('h2', '', t(`這段話，讓沙沙替你播給${N}聽。`, `Let Sasa read this to ${N}.`)),
    el('p', 'pd', t(`完整版裡，${N}會先找到自己的星星，再收到你寫的特報，最後許個願，留下一張生日紀念卡。`, `In the full version, ${N} finds a star, hears your report, makes a wish and keeps a birthday card.`)),
    buy('btn main'), el('p', 'ps', t('付款後拿到通行碼，回來貼上就能產生連結。可以產生 3 次，打錯字也能改。', 'After paying you get a pass code. Paste it to create the link. It works 3 times, so typos can be fixed.')), edit(t('再改一下祝福', 'Edit my message'), 'btn ghost sub2'));
  else box.append(el('h2', '', t(`有沒有一句話，想讓${N}聽見？`, `Is there something you’d like ${N} to hear?`)),
    el('p', 'pd', t('寫一句你平常不太好意思說的話，沙沙會替你放進生日特報。', 'Write something you’d normally be too shy to say. Sasa will put it in the birthday report.')),
    edit(t('回去寫一句', 'Write a line'), 'btn main'), buy('btn ghost sub2'));
  const more = el('div', 'rest'), ol = el('ol'), im = el('img'); im.alt = t('紀念卡縮圖', 'Keepsake card thumbnail'); im.width = 324; im.height = 405; thumbCard().then((u) => { im.src = u; });
  L.lockList.forEach((x) => ol.append(el('li', '', fill(t(...x))))); more.append(im, ol);
  box.append(el('p', 'pmore', t('完整版還有這些', 'Also in the full version')), more);
  document.body.classList.add('locked'); setScene(''); scene.append(box); box.classList.add('fade-in'); scene.scrollTop = 0;
  const note = el('p', 'rnote'); body.after(note);
  const layout = () => {
    const cut = fitReport(body, wrote ? D.m : t(`${N}，生日快樂！`, `Happy birthday, ${N}!`));
    note.textContent = wrote ? (cut ? t('完整祝福會在正式版播出', 'Your full message airs in the full version') : '') : t('這是示意文字，換成你想說的話吧。', 'Sample text. Swap in your own words.');
  };
  layout(); addEventListener('resize', layout);
}
function lockPanel() {
  if (PREVIEW) { previewEnd(); return; }
  // 沒解鎖就傳出去的連結：看的人是壽星，只說明狀況，不放任何導購
  const box = el('div', 'lock');
  box.append(el('p', 'big', t('播報先到這裡', 'The broadcast pauses here')), el('p', 'sub', t('這座氣象站還沒完全準備好，請跟送你的人說一聲。', 'This station isn’t quite ready yet. Please let the sender know.')));
  setScene(''); scene.append(box); box.classList.add('fade-in');
  say('sasa_hi2', T('lockSay'));
}

const dots = $('#dots'); dots.innerHTML = SCENES.map(() => '<i></i>').join('');
let runId = 0;
async function run(from) {
  const id = ++runId; document.body.classList.remove('ended'); glow = from ? glow : 0; $('#sign').classList.toggle('on', from > 0);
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
