// 看卡頁：讀網址 # 後面的卡片內容，依版型播放互動，最後打開成信紙。
// 卡片內容是陌生人可以改的網址，所有文字一律用 textContent 放進畫面，不用 innerHTML。
import { decode, occ, tpl, isPaidOk, openTime, pages, isGumroadKey, GUMROAD, L, T, isEn } from './lib.js?v=20270101b';
import { motif } from './art.js?v=20270101b';

const $ = (s) => document.querySelector(s);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((r) => setTimeout(r, reduce ? Math.min(ms, 120) : ms));
// 下載版網頁檔：卡片內容、照片、貼紙都包在檔案裡（window.__SASA_CARD / __SASA_ART），不讀網址
const packed = window.__SASA_CARD || null;
const params = new URLSearchParams(packed ? 'd=' + packed.d : location.hash.slice(1));
const preview = params.get('p') === '1'; // 製作頁的即時預覽（放在 iframe 裡）
const demo = params.get('demo') === '1';  // 賀卡頁的範例卡片
const stage = $('#stage');
const EMPTY = () => T('（寄件人沒有寫字，但他想到你了）', '(The sender didn’t write anything, but they were thinking of you.)');
const TO = (d) => (d.to ? T(`給 ${d.to}`, `To ${d.to}`) : T('給你', 'For you'));
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

const d = decode(params.get('d') || '');
if (!d) {
  stage.innerHTML = T('<div class="notice"><h1>這張卡片的連結不完整</h1><p>可能是複製時少了一段。請寄件人重新傳一次完整的連結給你。</p><p><a class="btn" href="./">去做一張卡片</a></p></div>', '<div class="notice"><h1>This card link is incomplete</h1><p>Part of it may have been lost when copying. Please ask the sender to send the full link again.</p><p><a class="btn" href="./">Make a card</a></p></div>');
} else {
  start(d);
}

function start(d) {
  const o = occ(d.o), c = o.c;
  const root = document.documentElement.style;
  for (const [k, v] of Object.entries(c)) root.setProperty('--' + k, v);
  document.querySelector('meta[name=theme-color]').content = c.bg;
  document.title = d.to ? T(`給${d.to}的卡片`, `A card for ${d.to}`) : T('有人寫了一張卡片給你', 'Someone wrote you a card');
  if (demo) { $('#ribbon').textContent = T('範例', 'Sample'); $('#ribbon').hidden = false; $('#make').textContent = T('用這款做一張', 'Make one like this'); $('#make').href = `./?t=${d.t}&o=${d.o}#make`; }
  else if (!isPaidOk(d)) $('#ribbon').hidden = false;
  if (preview) { $('#make').hidden = true; $('.brand').hidden = true; }
  fillSheet(d, o);
  if (d.fx) effects(d.fx, o.c);
  if (d.st) sticker(d.st);
  if (d.sx) secretBox(d, o);
  if (!demo && !packed && isGumroadKey(d.k) && GUMROAD.product_id) verifyGumroad(d.k);
  if (packed) { $('#make').href = 'https://sasa-games.web.app/card/'; $('.brand').textContent = T('沙漏工作室・電子賀卡　·　這張卡片整個存在這個檔案裡', 'Sasa Studio · E-cards · This whole card lives in this file'); if (packed.photos && packed.photos.length) album(packed.photos); }
  if (preview) addEventListener('message', (e) => { if (e.origin === location.origin && e.data && Array.isArray(e.data.sasaPhotos)) album(e.data.sasaPhotos); });
  ({ letter, fold, candle, scratch, stars, capsule, story, ticket, delivery, bouquet })[tpl(d.t).id](d, o);
}

// ---- 信紙 ----
function fillSheet(d, o) {
  $('#s-to').textContent = d.to ? TO(d) : '';
  $('#s-title').textContent = d.ti || L(o, 'title');
  const box = $('#s-msg'); box.textContent = '';
  const lines = (d.m || EMPTY()).split('\n');
  for (const line of lines) box.appendChild(el('p', '', line));
  $('#s-from').textContent = d.f ? `— ${d.f}` : '';
}
async function showSheet({ typing = true } = {}) {
  const sheet = $('#sheet');
  sheet.hidden = false; sheet.classList.add('enter');
  if (typing) {
    sheet.classList.add('typing');
    await wait(450);
    const ps = [...sheet.querySelectorAll('.msg p'), $('#s-from')];
    for (const p of ps) { p.classList.add('on'); await wait(Math.min(420, 160 + p.textContent.length * 12)); }
  }
  await wait(300);
  const after = $('#after'); after.hidden = false; after.classList.add('enter');
}
$('#replay').addEventListener('click', () => location.reload());

// ---- 照片相簿（只在下載版網頁檔裡；照片從來不上傳）----
function album(list) {
  const old = $('#album'); if (old) old.remove();
  const photos = list.filter((u) => typeof u === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(u)).slice(0, 9);
  if (!photos.length) return;
  const box = el('section', 'album'); box.id = 'album';
  box.appendChild(el('p', 'album-t', T('我們的照片', 'Our photos')));
  const grid = el('div', 'album-grid');
  photos.forEach((u, i) => {
    const b = el('button', 'polaroid'); b.type = 'button'; b.style.setProperty('--r', `${((i * 37) % 9) - 4}deg`); b.setAttribute('aria-label', T(`放大第 ${i + 1} 張照片`, `Enlarge photo ${i + 1}`));
    const img = el('img'); img.src = u; img.alt = ''; img.loading = 'lazy'; b.appendChild(img);
    b.addEventListener('click', () => zoom(u));
    grid.appendChild(b);
  });
  box.appendChild(grid);
  $('#after').insertBefore(box, $('#after').firstChild);
}
function zoom(u) {
  const ov = el('div', 'zoom'); const img = el('img'); img.src = u; img.alt = ''; ov.appendChild(img);
  ov.addEventListener('click', () => { ov.classList.remove('on'); setTimeout(() => ov.remove(), reduce ? 0 : 300); });
  document.body.appendChild(ov); requestAnimationFrame(() => ov.classList.add('on'));
}

// ---- 祕密內容：密碼在這台手機上解開，不會送到任何地方 ----
function secretBox(d, o) {
  $('#secret').hidden = false;
  $('#sec-hint').textContent = d.sh ? T(`提示：${d.sh}`, `Hint: ${d.sh}`) : '';
  const form = $('#sec-form'), msg = $('#sec-msg'), pw = $('#sec-pw'), go = $('#sec-go');
  if (preview || d.sx === 'preview') { pw.disabled = go.disabled = true; msg.textContent = T('預覽：對方輸入你設的密碼後才看得到。', 'Preview: they will see this after entering your password.'); return; }
  let tries = 0, busy = false;
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); if (busy || !pw.value) return;
    busy = true; go.disabled = true; msg.textContent = T('解鎖中…', 'Unlocking…');
    const { unseal } = await import('./secret.js?v=20270101b');
    // 每猜錯一次多等一下，手動亂猜會越來越慢
    if (tries) await wait(Math.min(4000, 400 * 2 ** (tries - 1)));
    const text = await unseal(d.sx, pw.value);
    busy = false; go.disabled = false;
    if (text == null) {
      tries++; msg.textContent = T('密碼不對，再想想看。', 'Wrong password. Think again.');
      const box = $('#secret'); box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake');
      return;
    }
    pw.value = ''; form.hidden = true; msg.textContent = '';
    const box = $('#secret'); box.classList.add('open');
    $('.sec-t').textContent = T('祕密打開了', 'Secret unlocked');
    const out = $('#sec-text'); out.textContent = ''; out.hidden = false;
    for (const line of text.split('\n')) out.appendChild(el('p', '', line));
    const ps = [...out.querySelectorAll('p')];
    for (const p of ps) { await wait(reduce ? 0 : 60); p.classList.add('on'); await wait(reduce ? 0 : Math.min(420, 160 + p.textContent.length * 12)); }
    confetti([o.c.accent, o.c.accent2, '#fff'], { y: 0.6, n: 70, power: 0.8 });
  });
}

// ---- 彩帶（有重力和空氣阻力的粒子，不是直線移動）----
function confetti(colors, { x = 0.5, y = 0.35, n = 130, power = 1 } = {}) {
  if (reduce) return;
  const cv = $('#fx'), g = cv.getContext('2d'), dpr = Math.min(2, devicePixelRatio || 1);
  const W = cv.width = innerWidth * dpr, H = cv.height = innerHeight * dpr;
  const ps = Array.from({ length: n }, () => {
    const ang = -Math.PI / 2 + (Math.random() - 0.5) * 2.2, sp = (6 + Math.random() * 9) * power * dpr;
    return { x: W * x, y: H * y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, r: Math.random() * 6.3, vr: (Math.random() - 0.5) * 0.4,
      w: (5 + Math.random() * 5) * dpr, h: (8 + Math.random() * 8) * dpr, col: colors[Math.floor(Math.random() * colors.length)], life: 1 };
  });
  let last = performance.now();
  (function tick(now) {
    const dt = Math.min(2, (now - last) / 16.7); last = now;
    g.clearRect(0, 0, W, H); let alive = 0;
    for (const p of ps) {
      p.vx *= Math.pow(0.985, dt); p.vy = p.vy * Math.pow(0.985, dt) + 0.32 * dpr * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt; if (p.y > H * 0.7) p.life -= 0.012 * dt;
      if (p.life <= 0 || p.y > H + 40) continue; alive++;
      g.save(); g.globalAlpha = Math.max(0, p.life); g.translate(p.x, p.y); g.rotate(p.r); g.scale(1, Math.cos(p.r * 2));
      g.fillStyle = p.col; g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); g.restore();
    }
    if (alive) requestAnimationFrame(tick); else g.clearRect(0, 0, W, H);
  })(last);
}
const leaveStage = async (ms = 600) => { await wait(ms); stage.classList.add('gone'); stage.style.opacity = '0'; stage.style.transition = 'opacity .5s'; await wait(300); stage.hidden = true; };

// ================= 拆一封信（免費）=================
function letter(d, o) {
  stage.innerHTML = `<div class="env-wrap"><div class="env"><div class="env-back"></div><div class="letter"><b></b><span></span></div>
    <div class="env-front"></div><div class="env-addr"></div><div class="env-stamp">${motif(o.id, { ...o.c, paper: o.c.accent, accent: o.c.paper })}</div>
    <div class="flap"></div><button class="seal" type="button" aria-label="${T('拆開封蠟', 'Break the seal')}"></button></div><p class="hint">${T('點封蠟，拆開這封信', 'Tap the seal to open the letter')}</p></div>`;
  const env = $('.env');
  $('.letter b').textContent = d.ti || L(o, 'title');
  $('.letter span').textContent = d.f ? T(`${d.f} 寫的`, `from ${d.f}`) : '';
  $('.env-addr').textContent = TO(d);
  $('.seal').textContent = [...(d.f || '♥')][0];
  let opened = false;
  const open = async () => {
    if (opened) return; opened = true;
    $('.hint').style.visibility = 'hidden';
    env.classList.add('open');
    await wait(380); env.classList.add('behind');
    await wait(200); env.classList.add('out');
    await wait(900); env.classList.add('leave');
    await leaveStage(250);
    showSheet();
  };
  $('.seal').addEventListener('click', open);
  env.addEventListener('click', open);
}

// ================= 對摺卡片（免費）=================
function fold(d, o) {
  stage.innerHTML = `<div class="fold-wrap"><div class="fold" role="button" tabindex="0" aria-label="${T('翻開卡片', 'Open the card')}"><div class="inside"><span></span></div>
    <div class="cover"><div class="cover-front">${motif(o.id, o.c)}<b></b></div><div class="cover-back"></div></div></div><p class="hint">${T('點卡片翻開', 'Tap the card to open it')}</p></div>`;
  $('.cover-front b').textContent = d.ti || L(o, 'title');
  $('.inside span').textContent = d.to ? T(`${d.to}：\n有些話想跟你說……`, `${d.to},\nthere is something I want to tell you…`) : T('有些話想跟你說……', 'There is something I want to tell you…');
  $('.inside span').style.whiteSpace = 'pre-line';
  const f = $('.fold'); let opened = false;
  const open = async () => {
    if (opened) return; opened = true; $('.hint').style.visibility = 'hidden';
    f.classList.add('open');
    await wait(1500); f.classList.add('leave');
    await leaveStage(200); showSheet();
  };
  f.addEventListener('click', open);
  f.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') open(); });
}

// ================= 吹蠟燭（付費）=================
function candle(d, o) {
  const c = o.c, n = d.n || 3;
  const xs = Array.from({ length: n }, (_, i) => 150 + (i - (n - 1) / 2) * Math.min(30, 170 / Math.max(1, n - 1 || 1)));
  const candles = xs.map((x, i) => `<g class="cdl"><rect x="${x - 5}" y="58" width="10" height="44" rx="3" fill="${i % 2 ? c.accent2 : '#fff'}"/>
    <path d="M${x - 5} 70 l10 -6 M${x - 5} 82 l10 -6 M${x - 5} 94 l10 -6" stroke="${i % 2 ? '#fff' : c.accent}" stroke-width="3" opacity=".7"/><path d="M${x} 58 v-6" stroke="${c.ink}" stroke-width="1.6"/>
    <path class="smoke" d="M${x} 50 q-5 -8 0 -14 q5 -6 0 -14"/>
    <g class="flame" data-i="${i}"><circle cx="${x}" cy="40" r="16" fill="transparent"/><path d="M${x} 24 C${x + 9} 36 ${x + 8} 50 ${x} 52 C${x - 8} 50 ${x - 9} 36 ${x} 24Z" fill="#ffb53a"/><path d="M${x} 34 C${x + 4} 41 ${x + 4} 48 ${x} 49 C${x - 4} 48 ${x - 4} 41 ${x} 34Z" fill="#fff1b8"/></g></g>`).join('');
  stage.innerHTML = `<div class="cake-wrap"><svg class="cake" viewBox="0 0 300 250" role="img" aria-label="${T('生日蛋糕', 'Birthday cake')}">
    <ellipse cx="150" cy="224" rx="132" ry="16" fill="${c.ink}" opacity=".12"/><ellipse cx="150" cy="214" rx="124" ry="14" fill="#fff"/>
    <rect x="46" y="112" width="208" height="98" rx="16" fill="${c.accent}"/>
    <path d="M46 128 q0 -18 18 -18 h172 q18 0 18 18 v8 q-13 18 -26 0 q-13 18 -26 0 q-13 20 -26 0 q-13 16 -26 0 q-13 20 -26 0 q-13 18 -26 0 q-13 20 -26 0 q-13 16 -24 4z" fill="${c.paper}"/>
    <path d="M46 176 h208" stroke="${c.paper}" stroke-width="5" stroke-dasharray="2 12" stroke-linecap="round" opacity=".8"/>
    <g fill="${c.accent2}">${[70, 104, 140, 178, 214, 236].map((x, i) => `<circle cx="${x}" cy="${154 + (i % 2) * 34}" r="4"/>`).join('')}</g>
    <ellipse cx="150" cy="104" rx="104" ry="10" fill="${c.paper}"/>
    ${candles}</svg>
    <div class="cake-ui"><button class="btn primary" type="button" id="mic">${T('用吹的（開麥克風）', 'Blow (turn on mic)')}</button><div class="mic-meter" hidden><i></i></div></div>
    <p class="hint">${T('對著手機吹氣，或直接點火焰', 'Blow at the phone, or just tap the flames')}</p></div><div class="dim-layer"></div>`;
  const flames = [...document.querySelectorAll('.flame')];
  let lit = flames.length, stream = null, done = false;
  const out = (f) => {
    if (f.classList.contains('out')) return;
    f.classList.add('out'); lit--;
    f.parentNode.querySelector('.smoke').classList.add('go');
    if (navigator.vibrate) navigator.vibrate(12);
    if (lit === 0) finish();
  };
  flames.forEach((f) => f.addEventListener('click', () => out(f)));
  async function finish() {
    if (done) return; done = true;
    if (stream) stream.getTracks().forEach((t) => t.stop());
    $('.hint').style.visibility = 'hidden'; $('.cake-ui').style.visibility = 'hidden';
    await wait(500); $('.dim-layer').classList.add('on');
    await wait(1100); $('.dim-layer').classList.remove('on');
    confetti([c.accent, c.accent2, '#fff', '#ffcf5a']);
    await leaveStage(500); showSheet();
  }
  $('#mic').addEventListener('click', async () => {
    const btn = $('#mic');
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    } catch {
      btn.textContent = T('沒開麥克風也沒關係，點火焰就好', 'No mic? No problem, just tap the flames'); btn.disabled = true; return;
    }
    btn.hidden = true; const meter = $('.mic-meter'); meter.hidden = false;
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    const an = ac.createAnalyser(); an.fftSize = 1024; ac.createMediaStreamSource(stream).connect(an);
    const buf = new Float32Array(an.fftSize); let hot = 0, lastOut = 0;
    $('.hint').textContent = T('用力吹～', 'Blow harder~');
    (function listen(now) {
      if (done) { ac.close(); return; }
      an.getFloatTimeDomainData(buf);
      let s = 0; for (const v of buf) s += v * v; const rms = Math.sqrt(s / buf.length);
      meter.firstElementChild.style.width = `${Math.min(100, rms * 600)}%`;
      hot = rms > 0.08 ? hot + 1 : 0; // 吹氣是持續的大聲，連續幾格才算（避免講話就熄）
      if (hot > 4 && now - lastOut > 140) {
        const left = flames.filter((f) => !f.classList.contains('out'));
        if (left.length) { out(left[Math.floor(Math.random() * left.length)]); lastOut = now; }
      }
      requestAnimationFrame(listen);
    })(performance.now());
  });
}

// ================= 刮刮卡（付費）=================
function scratch(d, o) {
  const sheet = $('#sheet');
  const wrap = el('div', 'scratch-wrap');
  const top = el('p', 'scratch-top', d.to ? T(`${d.to}，刮開看看`, `${d.to}, scratch it off`) : T('刮開看看', 'Scratch it off'));
  stage.textContent = '';
  stage.style.display = 'block'; stage.style.minHeight = '0';
  stage.append(top, wrap);
  sheet.hidden = false; wrap.appendChild(sheet);
  const cv = el('canvas'); cv.setAttribute('aria-label', T('刮刮卡，用手指刮開', 'Scratch card, scratch with your finger')); wrap.appendChild(cv);
  const g = cv.getContext('2d'), dpr = Math.min(2, devicePixelRatio || 1);
  let W, H;
  const paint = () => {
    const r = wrap.getBoundingClientRect(); W = cv.width = Math.round(r.width * dpr); H = cv.height = Math.round(r.height * dpr);
    const gr = g.createLinearGradient(0, 0, W, H);
    gr.addColorStop(0, '#d9dbe0'); gr.addColorStop(0.45, '#b9bcc4'); gr.addColorStop(0.55, '#e7e8ec'); gr.addColorStop(1, '#aeb1b9');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    for (let i = 0; i < W * H / (90 * dpr * dpr); i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.35)' : 'rgba(0,0,0,.06)'; g.fillRect(Math.random() * W, Math.random() * H, dpr * 1.5, dpr * 1.5); }
    g.save(); g.fillStyle = 'rgba(80,84,96,.16)'; g.font = `700 ${14 * dpr}px ${getComputedStyle(document.body).fontFamily}`; g.rotate(-0.35);
    for (let y = -H; y < H * 2; y += 46 * dpr) for (let x = -W; x < W * 2; x += 110 * dpr) g.fillText(T('刮刮看', 'scratch'), x + (y / dpr % 92 ? 55 * dpr : 0), y);
    g.restore();
    g.fillStyle = 'rgba(60,62,70,.75)'; g.textAlign = 'center'; g.font = `900 ${22 * dpr}px ${getComputedStyle(document.body).fontFamily}`;
    g.fillText(T('用手指刮開這裡', 'Scratch here'), W / 2, Math.min(H / 2, 160 * dpr));
  };
  paint();
  let down = false, lx = 0, ly = 0, strokes = 0, finished = false;
  const pos = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * dpr, (e.clientY - r.top) * dpr]; };
  const draw = (x, y) => {
    g.globalCompositeOperation = 'destination-out'; g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = 46 * dpr;
    g.beginPath(); g.moveTo(lx, ly); g.lineTo(x, y); g.stroke(); g.globalCompositeOperation = 'source-over'; lx = x; ly = y;
    if (++strokes % 8 === 0) check();
  };
  const check = () => {
    const step = 12 * dpr, data = g.getImageData(0, 0, W, H).data; let clear = 0, all = 0;
    for (let y = step / 2; y < H; y += step) for (let x = step / 2; x < W; x += step) { all++; if (data[(Math.floor(y) * W + Math.floor(x)) * 4 + 3] < 40) clear++; }
    if (clear / all > 0.5) reveal();
  };
  const reveal = async () => {
    if (finished) return; finished = true; cv.classList.add('done'); top.style.visibility = 'hidden';
    confetti([o.c.accent, o.c.accent2, '#fff'], { y: 0.5, n: 90, power: 0.8 });
    await wait(900); cv.remove(); const after = $('#after'); after.hidden = false; after.classList.add('enter');
  };
  cv.addEventListener('pointerdown', (e) => { down = true; cv.setPointerCapture(e.pointerId); [lx, ly] = pos(e); draw(lx + 0.1, ly); });
  cv.addEventListener('pointermove', (e) => { if (down) { const [x, y] = pos(e); draw(x, y); } });
  const up = () => { if (down) { down = false; check(); } };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
}

// ================= 星星連線（付費）=================
function shapePoints(occId) {
  if (occId === 'bday' || occId === 'cheer' || occId === 'newyear') { // 五角星
    return Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.42 : 1; return [Math.cos(a) * r, Math.sin(a) * r + 0.08]; });
  }
  if (occId === 'xmas') return [[0, -1], [0.45, -0.35], [0.25, -0.35], [0.7, 0.3], [0.15, 0.3], [0.15, 0.62], [-0.15, 0.62], [-0.15, 0.3], [-0.7, 0.3], [-0.25, -0.35], [-0.45, -0.35]];
  // 愛心（從上方凹處開始）
  return Array.from({ length: 12 }, (_, i) => {
    const t = (i / 12) * Math.PI * 2;
    return [16 * Math.sin(t) ** 3 / 17, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17 + 0.05];
  });
}
function stars(d, o) {
  document.body.classList.add('night');
  stage.textContent = '';
  const cv = el('canvas'); cv.id = 'sky'; cv.setAttribute('aria-label', T('夜空，照順序點星星', 'Night sky, tap the stars in order'));
  const title = el('div', 'sky-title', TO(d));
  const ui = el('div', 'sky-ui'); const hint = el('p', 'hint');
  ui.appendChild(hint); stage.append(cv, title, ui);
  const g = cv.getContext('2d'), dpr = Math.min(2, devicePixelRatio || 1);
  const shape = shapePoints(o.id); const N = shape.length;
  hint.textContent = T(`照數字順序點星星（1 → ${N}）`, `Tap the stars in number order (1 → ${N})`);
  let W, H, pts = [];
  const bg = Array.from({ length: 140 }, () => ({ x: Math.random(), y: Math.random(), r: Math.random() * 1.3 + 0.3, ph: Math.random() * 6.3, sp: 0.6 + Math.random() * 1.6 }));
  const layout = () => {
    W = cv.width = innerWidth * dpr; H = cv.height = innerHeight * dpr;
    const s = Math.min(W, H) * 0.33, cx = W / 2, cy = H * 0.5;
    pts = shape.map(([x, y]) => [cx + x * s, cy + y * s]);
  };
  layout(); addEventListener('resize', layout);
  let next = 0; const lines = []; let glow = 0, doneAt = 0, wrongAt = -1e9, shoot = null;
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const tap = (e) => {
    if (doneAt) return;
    const r = cv.getBoundingClientRect(); const x = (e.clientX - r.left) * dpr, y = (e.clientY - r.top) * dpr;
    const [px, py] = pts[next];
    if (Math.hypot(px - x, py - y) < 38 * dpr) {
      if (next > 0) lines.push({ a: next - 1, b: next, t0: performance.now() });
      next++;
      if (navigator.vibrate) navigator.vibrate(8);
      if (next === N) { lines.push({ a: N - 1, b: 0, t0: performance.now() + 150 }); doneAt = performance.now() + 500; complete(); }
    } else wrongAt = performance.now();
  };
  cv.addEventListener('pointerdown', tap);
  async function complete() {
    hint.style.visibility = 'hidden';
    await wait(900); shoot = { t0: performance.now() };
    title.classList.add('on');
    await wait(1600);
    const sheet = $('#sheet'); stage.appendChild(sheet); sheet.style.marginTop = '56vh';
    showSheet();
  }
  (function frame(now) {
    g.clearRect(0, 0, W, H);
    for (const s of bg) { g.globalAlpha = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(now / 1000 * s.sp + s.ph)); g.fillStyle = '#fff'; g.beginPath(); g.arc(s.x * W, s.y * H, s.r * dpr, 0, 7); g.fill(); }
    g.globalAlpha = 1;
    if (doneAt && now > doneAt) { // 完成：形狀裡面慢慢亮起來
      glow = Math.min(1, glow + 0.02);
      g.save(); g.globalAlpha = 0.28 * easeOut(glow); g.fillStyle = o.c.accent2; g.shadowColor = '#ffe6a6'; g.shadowBlur = 40 * dpr;
      g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); g.restore();
    }
    g.lineCap = 'round'; g.strokeStyle = '#ffe6a6'; g.lineWidth = 2.4 * dpr; g.shadowColor = '#ffd77a'; g.shadowBlur = 10 * dpr;
    for (const l of lines) {
      const t = Math.max(0, Math.min(1, (now - l.t0) / 380)); if (!t) continue; const k = easeOut(t);
      const [ax, ay] = pts[l.a], [bx, by] = pts[l.b];
      g.beginPath(); g.moveTo(ax, ay); g.lineTo(ax + (bx - ax) * k, ay + (by - ay) * k); g.stroke();
    }
    g.shadowBlur = 0;
    const shakeX = now - wrongAt < 300 ? Math.sin((now - wrongAt) / 18) * 5 * dpr * (1 - (now - wrongAt) / 300) : 0;
    pts.forEach(([x, y], i) => {
      const isNext = i === next && !doneAt, got = i < next;
      const pulse = isNext ? 1 + 0.25 * (0.5 + 0.5 * Math.sin(now / 220)) : 1;
      g.fillStyle = got ? '#fff2c4' : '#ffffff'; g.shadowColor = '#fff2c4'; g.shadowBlur = (got ? 18 : 8) * dpr;
      g.beginPath(); g.arc(x + (isNext ? shakeX : 0), y, (got ? 5 : 4) * dpr * pulse, 0, 7); g.fill(); g.shadowBlur = 0;
      if (isNext) { g.strokeStyle = 'rgba(255,242,196,.55)'; g.lineWidth = 1.5 * dpr; g.beginPath(); g.arc(x + shakeX, y, 16 * dpr * pulse, 0, 7); g.stroke(); }
      if (!doneAt && !got) { g.fillStyle = 'rgba(255,255,255,.75)'; g.font = `700 ${12 * dpr}px system-ui`; g.textAlign = 'center'; g.fillText(String(i + 1), x, y - 14 * dpr); }
    });
    if (shoot) { // 流星：先快後慢
      const t = Math.min(1, (now - shoot.t0) / 1100), k = easeOut(t);
      const sx = W * (0.85 - 0.6 * k), sy = H * (0.12 + 0.18 * k);
      const grd = g.createLinearGradient(sx, sy, sx + 90 * dpr, sy - 30 * dpr); grd.addColorStop(0, `rgba(255,255,255,${1 - t})`); grd.addColorStop(1, 'rgba(255,255,255,0)');
      g.strokeStyle = grd; g.lineWidth = 2 * dpr; g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + 90 * dpr, sy - 30 * dpr); g.stroke();
    }
    requestAnimationFrame(frame);
  })(performance.now());
}

// ================= 時光膠囊（付費）=================
function capsule(d, o) {
  const c = o.c, when = openTime(d.at);
  stage.innerHTML = `<div class="cap-wrap"><svg class="capsule" viewBox="0 0 200 200" role="button" aria-label="${T('時光膠囊', 'Time capsule')}">
    <ellipse cx="100" cy="186" rx="50" ry="7" fill="#000" opacity=".12"/>
    <g class="bot"><rect x="56" y="70" width="88" height="112" rx="14" fill="${c.paper}" stroke="${c.ink}" stroke-width="4"/>
      <path d="M58 94 H142 M58 160 H142" stroke="${c.accent2}" stroke-width="7"/><path d="M58 94 H142 M58 160 H142" stroke="${c.ink}" stroke-width="2" opacity=".25"/>
      <rect x="72" y="106" width="56" height="42" rx="5" fill="#fff" stroke="${c.ink}" stroke-width="3"/>
      <circle cx="100" cy="122" r="5" fill="${c.ink}"/><path d="M97 125 h6 l2 12 h-10z" fill="${c.ink}"/>
      <path d="M66 172 v-60" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".6"/></g>
    <g class="top"><rect x="86" y="38" width="28" height="16" rx="5" fill="${c.accent2}" stroke="${c.ink}" stroke-width="4"/>
      <rect x="48" y="50" width="104" height="26" rx="9" fill="${c.accent}" stroke="${c.ink}" stroke-width="4"/><path d="M60 58 H96" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".45"/></g>
    <path class="crack" d="M132 74 l-8 12 9 8 -8 12 7 8 -5 12"/>
  </svg><div class="cap-text"></div></div>`;
  const cap = $('.capsule'), text = $('.cap-text');
  const fmt = new Intl.DateTimeFormat(T('zh-TW', 'en-US'), { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
  let timer = 0;
  const locked = () => when && Date.now() < when;
  const showLocked = () => {
    text.textContent = '';
    const p = el('p', 'cap-when', T(`${d.to ? d.to + '，' : ''}這顆膠囊要到\n${fmt.format(when)}\n才能打開`, `${d.to ? d.to + ', t' : 'T'}his capsule opens on\n${fmt.format(when)}`)); p.style.whiteSpace = 'pre-line';
    const count = el('div', 'count'); text.append(p, count);
    if (preview || demo) { const b = el('button', 'btn', preview ? T('寄件人預覽：先偷看', 'Sender preview: peek now') : T('範例：直接打開看看', 'Sample: open it now')); b.type = 'button'; b.style.marginTop = '14px'; b.onclick = () => { clearInterval(timer); showOpenable(); }; text.appendChild(b); }
    const tick = () => {
      let s = Math.max(0, Math.floor((when - Date.now()) / 1000));
      if (!s) { clearInterval(timer); showOpenable(); return; }
      const dd = Math.floor(s / 86400); s %= 86400; const hh = Math.floor(s / 3600); s %= 3600; const mm = Math.floor(s / 60), ss = s % 60;
      count.textContent = '';
      const part = (n, u) => { count.append(String(n).padStart(2, '0')); count.appendChild(el('small', '', u)); };
      if (dd) part(dd, T('天', 'd')); part(hh, T('時', 'h')); part(mm, T('分', 'm')); part(ss, T('秒', 's'));
    };
    tick(); timer = setInterval(tick, 1000);
  };
  let hits = 0, opened = false;
  const showOpenable = () => {
    text.textContent = '';
    text.appendChild(el('p', 'hint', T('時間到了！敲三下，把膠囊敲開', 'It’s time! Tap three times to crack it open')));
  };
  cap.addEventListener('click', async () => {
    if (opened || locked() && !text.querySelector('.hint')) { cap.classList.remove('shake'); void cap.offsetWidth; cap.classList.add('shake'); return; }
    hits++; cap.classList.remove('shake'); void cap.offsetWidth; cap.classList.add('shake');
    if (navigator.vibrate) navigator.vibrate(15);
    $('.crack').style.strokeDashoffset = String(120 - hits * 40);
    if (hits >= 3) {
      opened = true; await wait(350); cap.classList.add('burst');
      confetti([c.accent, c.accent2, '#fff'], { y: 0.45, n: 110 });
      await leaveStage(700); showSheet();
    }
  });
  if (locked()) showLocked(); else showOpenable();
}

// ---- Gumroad 授權碼：看卡時再上網確認一次（不增加使用次數）；網路不通就先當有效 ----
async function verifyGumroad(key) {
  try {
    const r = await fetch('https://api.gumroad.com/v2/licenses/verify', { method: 'POST', body: new URLSearchParams({ product_id: GUMROAD.product_id, license_key: key, increment_uses_count: 'false' }) });
    const j = await r.json();
    const bad = !j.success || (j.purchase && (j.purchase.refunded || j.purchase.chargebacked || j.purchase.disputed));
    if (bad) $('#ribbon').hidden = false;
  } catch { /* 離線：不打擾收卡的人 */ }
}

// ---- 背景動態：每顆粒子有自己的飄動（正弦擺動＋慢慢加速），不是等速直線 ----
function effects(kind, c) {
  if (reduce) return;
  const cv = el('canvas'); cv.id = 'bgfx'; cv.setAttribute('aria-hidden', 'true'); document.body.prepend(cv);
  const g = cv.getContext('2d'), dpr = Math.min(2, devicePixelRatio || 1);
  let W = 0, H = 0; const fit = () => { W = cv.width = innerWidth * dpr; H = cv.height = innerHeight * dpr; }; fit(); addEventListener('resize', fit);
  const N = { snow: 70, petal: 34, heart: 26, star: 60, confetti: 60, lantern: 14 }[kind] || 40;
  const cols = [c.accent, c.accent2, '#ffffff', '#ffd36b'];
  const spawn = (p, top) => Object.assign(p, {
    x: Math.random() * W, y: top ? -20 * dpr - Math.random() * H * 0.3 : Math.random() * H,
    s: (0.6 + Math.random() * 0.8) * dpr, ph: Math.random() * 6.28, sw: 0.4 + Math.random() * 0.9, vy: 0, r: Math.random() * 6.28,
    col: cols[Math.floor(Math.random() * cols.length)], tw: Math.random() * 6.28,
  });
  const ps = Array.from({ length: N }, () => spawn({}, false));
  const up = kind === 'heart' || kind === 'lantern';
  const fall = { snow: 0.55, petal: 0.75, heart: -0.6, star: 0, confetti: 1.3, lantern: -0.45 }[kind];
  let last = performance.now();
  (function tick(now) {
    const dt = Math.min(2, (now - last) / 16.7); last = now; const t = now / 1000;
    g.clearRect(0, 0, W, H);
    for (const p of ps) {
      p.vy += (fall * p.s - p.vy) * 0.03 * dt; // 慢慢加速到終端速度
      p.y += p.vy * dt * 1.2; p.x += Math.sin(t * p.sw + p.ph) * 0.5 * p.s * dt; p.r += 0.01 * dt * p.sw;
      if (!up && p.y > H + 30 * dpr) spawn(p, true);
      if (up && p.y < -40 * dpr) { spawn(p, false); p.y = H + 30 * dpr; }
      g.save(); g.translate(p.x, p.y);
      if (kind === 'snow') { g.globalAlpha = 0.85; g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, 2.6 * p.s, 0, 7); g.fill(); }
      else if (kind === 'petal') { g.rotate(p.r + Math.sin(t + p.ph) * 0.6); g.scale(1, 0.55 + 0.45 * Math.sin(t * 1.6 + p.ph)); g.fillStyle = '#f6b8c4'; g.globalAlpha = 0.9; g.beginPath(); g.ellipse(0, 0, 7 * p.s, 4.2 * p.s, 0, 0, 7); g.fill(); g.fillStyle = '#fde3e8'; g.beginPath(); g.ellipse(-2 * p.s, -1 * p.s, 3 * p.s, 1.6 * p.s, 0, 0, 7); g.fill(); }
      else if (kind === 'heart') { const k = 7 * p.s; g.globalAlpha = 0.55; g.fillStyle = p.col === '#ffffff' ? c.accent : p.col; g.beginPath(); g.moveTo(0, k * 0.9); g.bezierCurveTo(-k * 1.6, -k * 0.2, -k * 0.6, -k * 1.4, 0, -k * 0.5); g.bezierCurveTo(k * 0.6, -k * 1.4, k * 1.6, -k * 0.2, 0, k * 0.9); g.fill(); }
      else if (kind === 'star') { const a = Math.max(0, Math.sin(t * 1.4 * p.sw + p.tw)); g.globalAlpha = 0.15 + 0.85 * a; g.fillStyle = '#fff6d8'; const k = (2.2 + 2.2 * a) * p.s; g.beginPath(); g.moveTo(0, -k * 2); g.quadraticCurveTo(0, 0, k * 2, 0); g.quadraticCurveTo(0, 0, 0, k * 2); g.quadraticCurveTo(0, 0, -k * 2, 0); g.quadraticCurveTo(0, 0, 0, -k * 2); g.fill(); }
      else if (kind === 'confetti') { g.rotate(p.r * 3); g.scale(1, Math.cos(p.r * 4)); g.fillStyle = p.col; g.fillRect(-4 * p.s, -6 * p.s, 8 * p.s, 12 * p.s); }
      else if (kind === 'lantern') { const k = 9 * p.s; g.rotate(Math.sin(t * 0.8 + p.ph) * 0.08); const gr = g.createLinearGradient(0, -k * 1.4, 0, k * 1.4); gr.addColorStop(0, '#ffcf6a'); gr.addColorStop(1, '#e9783b'); g.fillStyle = gr; g.globalAlpha = 0.85; g.beginPath(); g.moveTo(-k * 0.8, -k * 1.3); g.lineTo(k * 0.8, -k * 1.3); g.lineTo(k * 0.6, k * 1.3); g.lineTo(-k * 0.6, k * 1.3); g.closePath(); g.fill(); g.globalAlpha = 0.35; g.fillStyle = '#fff2a8'; g.beginPath(); g.arc(0, k * 1.1, k * 0.9, 0, 7); g.fill(); }
      g.restore();
    }
    requestAnimationFrame(tick);
  })(last);
}

// ---- 角色貼紙：從右下角探出頭，點一下會跳 ----
function sticker(id) {
  const img = el('img', 'sticker'); img.src = (window.__SASA_ART && window.__SASA_ART[id]) || `art/${id}.webp`; img.alt = ''; img.setAttribute('aria-hidden', 'true');
  img.addEventListener('click', () => { img.classList.remove('hop'); void img.offsetWidth; img.classList.add('hop'); if (navigator.vibrate) navigator.vibrate(8); });
  document.body.appendChild(img);
  setTimeout(() => img.classList.add('in'), reduce ? 0 : 900);
}

// 結尾頁（多頁版型用）：標題＋署名＋按鈕，不再重複整封信
function endPage(d, o, host) {
  const end = el('div', 'endpage');
  end.append(el('p', 'end-to', d.to ? TO(d) : ''), el('h2', 'end-title', d.ti || L(o, 'title')), el('p', 'end-from', d.f ? `— ${d.f}` : ''));
  host.appendChild(end);
  requestAnimationFrame(() => end.classList.add('on'));
  setTimeout(() => { const after = $('#after'); after.hidden = false; after.classList.add('enter'); host.appendChild(after); }, reduce ? 0 : 900);
}

// ================= 限時動態（付費）=================
function story(d, o) {
  const c = o.c, ps = pages(d.m); if (!ps.length) ps.push(EMPTY());
  const bgs = [c.accent, c.ink, `color-mix(in srgb, ${c.accent} 55%, ${c.ink})`, `color-mix(in srgb, ${c.accent2} 70%, ${c.ink})`];
  document.body.classList.add('storymode');
  stage.textContent = '';
  const box = el('div', 'story'); const bars = el('div', 'bars'); const slide = el('div', 'slide'); const tapL = el('button', 'tap l'); const tapR = el('button', 'tap r');
  tapL.setAttribute('aria-label', T('上一頁', 'Previous')); tapR.setAttribute('aria-label', T('下一頁', 'Next'));
  const total = ps.length + 1;
  for (let i = 0; i < total; i++) bars.appendChild(el('i')).appendChild(el('b'));
  box.append(bars, slide, tapL, tapR); stage.appendChild(box);
  let i = 0, timer = 0, ended = false;
  const render = () => {
    clearTimeout(timer);
    [...bars.children].forEach((bar, k) => { const b = bar.firstChild; b.style.transition = 'none'; b.style.width = k < i ? '100%' : '0%'; });
    slide.textContent = ''; slide.style.background = bgs[i % bgs.length];
    const inner = el('div', 'slide-in');
    if (i === 0) {
      inner.append(el('p', 'kick', TO(d)), el('h1', 'big', d.ti || L(o, 'title')), el('p', 'hint2', T('點右邊下一頁，點左邊回上一頁', 'Tap right for next, left to go back')));
    } else {
      inner.append(el('p', 'count2', `${i} / ${ps.length}`), el('p', 'line', ps[i - 1]));
    }
    slide.appendChild(inner);
    const b = bars.children[i].firstChild; void b.offsetWidth;
    const ms = i === 0 ? 4000 : Math.min(9000, 3200 + ps[i - 1].length * 90);
    b.style.transition = `width ${ms}ms cubic-bezier(.4,0,.6,1)`; b.style.width = '100%';
    timer = setTimeout(next, ms);
  };
  const next = () => { if (ended) return; if (i < total - 1) { i++; render(); } else finish(); };
  const prev = () => { if (ended) return; if (i > 0) { i--; render(); } };
  const finish = () => { ended = true; clearTimeout(timer); box.classList.add('done'); confetti([c.accent, c.accent2, '#fff']); endPage(d, o, stage); };
  tapR.addEventListener('click', next); tapL.addEventListener('click', prev);
  addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') next(); if (e.key === 'ArrowLeft') prev(); });
  render();
}

// ================= 演唱會門票（付費）=================
function ticket(d, o) {
  const c = o.c, ps = pages(d.m); if (!ps.length) ps.push(EMPTY());
  document.body.classList.add('concert');
  const today = new Intl.DateTimeFormat(T('zh-TW', 'en-US'), { month: '2-digit', day: '2-digit' }).format(new Date());
  stage.innerHTML = `<div class="tk-wrap"><div class="tk"><div class="tk-main"><div class="tk-top"><span>${T('回憶演唱會', 'MEMORY LIVE')}</span><span>${T('憑票入場', 'ADMIT ONE')}</span></div>
    <h1 class="tk-title"></h1><p class="tk-sub"></p><div class="tk-meta"><div><small>${T('日期', 'DATE')}</small><b>${today}</b></div><div><small>${T('座位', 'SEAT')}</small><b>${T('你身邊', 'Next to you')}</b></div><div><small>${T('曲目', 'TRACKS')}</small><b>${ps.length}</b></div></div></div>
    <button class="tk-stub" type="button" aria-label="${T('撕開票根進場', 'Tear the stub to enter')}"><span class="bar-code"></span><b>${T('撕開進場', 'TEAR TO ENTER')}</b></button></div><p class="hint">${T('往下拉票根，或點一下撕開', 'Pull the stub down, or tap to tear')}</p></div>`;
  $('.tk-title').textContent = d.ti || L(o, 'title'); $('.tk-sub').textContent = TO(d);
  const code = $('.bar-code'); for (let i = 0; i < 34; i++) { const s = el('i'); s.style.width = `${1 + (i * 7 % 4)}px`; code.appendChild(s); }
  const stub = $('.tk-stub'); let torn = false, y0 = null;
  const tear = async () => {
    if (torn) return; torn = true; stub.classList.add('torn'); $('.hint').style.visibility = 'hidden'; if (navigator.vibrate) navigator.vibrate(20);
    await wait(700); $('.tk').classList.add('leave'); await wait(500); tracks();
  };
  stub.addEventListener('click', tear);
  stub.addEventListener('pointerdown', (e) => { y0 = e.clientY; stub.setPointerCapture(e.pointerId); });
  stub.addEventListener('pointermove', (e) => { if (y0 == null || torn) return; const dy = Math.max(0, e.clientY - y0); stub.style.transform = `translateY(${dy * 0.5}px) rotate(${dy * 0.04}deg)`; if (dy > 70) tear(); });
  stub.addEventListener('pointerup', () => { y0 = null; if (!torn) stub.style.transform = ''; });
  function tracks() {
    stage.textContent = '';
    const deck = el('div', 'tracks'); stage.appendChild(deck);
    let i = 0;
    const show = () => {
      const card = el('div', 'track');
      const band = el('div', 'band', `${d.ti || L(o, 'title')}・${d.to ? T('給' + d.to, 'for ' + d.to) : T('現場演出', 'LIVE')}・`.repeat(4));
      card.append(el('p', 'tno', T(`第 ${i + 1} 首`, `TRACK ${String(i + 1).padStart(2, '0')}`)), band, el('p', 'tline', ps[i]), el('p', 'hint2', i < ps.length - 1 ? T('點一下，下一首', 'Tap for the next song') : T('點一下，安可', 'Tap for the encore')));
      deck.textContent = ''; deck.appendChild(card);
    };
    deck.addEventListener('click', () => {
      if (i < ps.length - 1) { i++; show(); }
      else if (!deck.classList.contains('end')) { deck.classList.add('end'); deck.textContent = ''; confetti([c.accent, c.accent2, '#fff']); endPage(d, o, stage); }
    });
    show();
  }
}

// ================= 一束花（付費）：點花苞開花，每朵一句話，開滿綁緞帶 =================
function bouquet(d, o) {
  const c = o.c;
  let lines = pages(d.m);
  if (lines.length < 3) lines = String(d.m || '').split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 9);
  if (!lines.length) lines = [EMPTY()];
  const n = Math.max(3, Math.min(9, lines.length));
  const cols = [c.accent, c.accent2, `color-mix(in srgb, ${c.accent} 60%, #fff)`];
  document.body.classList.add('bqmode');
  stage.textContent = '';
  const wrap = el('div', 'bq-wrap'); const box = el('div', 'bq'); const note = el('div', 'bq-note'); const hint = el('p', 'hint', T('點花苞，一朵一朵打開', 'Tap the buds to bloom them one by one'));
  // 花的位置：從花束口往上排成扇形（前後兩排）
  const pos = Array.from({ length: n }, (_, i) => {
    const t = n === 1 ? 0.5 : i / (n - 1), a = (-58 + t * 116) * Math.PI / 180, r = i % 2 ? 0.5 : 0.62;
    return [50 + Math.sin(a) * r * 62, 68 - Math.cos(a) * r * 74];
  });
  const svgNS = 'http://www.w3.org/2000/svg';
  const stems = document.createElementNS(svgNS, 'svg'); stems.setAttribute('viewBox', '0 0 100 100'); stems.setAttribute('preserveAspectRatio', 'none'); stems.setAttribute('class', 'bq-stems'); stems.setAttribute('aria-hidden', 'true');
  stems.innerHTML = pos.map(([x, y]) => `<path d="M50 74 Q${(x + 50) / 2 + (x < 50 ? 4 : -4)} ${(y + 74) / 2} ${x} ${y}" />`).join('');
  box.appendChild(stems);
  const petals = (col) => `<svg viewBox="-30 -30 60 60" aria-hidden="true">${[0, 60, 120, 180, 240, 300].map((r) => `<g class="pt" style="--r:${r}deg"><ellipse cx="0" cy="-13" rx="9.5" ry="14" fill="${col}"/></g>`).join('')}<circle class="core" r="7" fill="#ffd36a"/><circle class="core" r="3" cx="-2" cy="-2" fill="#fff3c4"/></svg>`;
  let opened = 0;
  pos.forEach(([x, y], i) => {
    const f = el('button', 'flower'); f.type = 'button'; f.style.left = x + '%'; f.style.top = y + '%'; f.style.setProperty('--d', `${i * 70}ms`);
    f.setAttribute('aria-label', T(`第 ${i + 1} 朵花苞`, `Bud ${i + 1}`)); f.innerHTML = petals(cols[i % cols.length]);
    f.addEventListener('click', () => {
      if (f.classList.contains('open')) { if (lines[i]) say(lines[i]); return; }
      f.classList.add('open'); opened++; if (navigator.vibrate) navigator.vibrate(10);
      if (lines[i]) say(lines[i]);
      if (opened === n) setTimeout(done, reduce ? 0 : 1400);
    });
    box.appendChild(f);
  });
  const wrapper = el('div', 'bq-paper'); wrapper.innerHTML = '<svg viewBox="0 0 100 70" aria-hidden="true"><path d="M8 0 L92 0 L62 70 L38 70Z" fill="#dcb68c"/><path d="M8 0 L50 26 L92 0" fill="#e9caa4"/><path d="M8 0 L50 26 L92 0" fill="none" stroke="#b98d62" stroke-width="1.2"/></svg>';
  const ribbon = el('div', 'bq-ribbon'); ribbon.innerHTML = `<svg viewBox="0 0 60 40" aria-hidden="true"><path d="M30 20 C18 4 4 6 8 18 C10 26 22 24 30 20Z M30 20 C42 4 56 6 52 18 C50 26 38 24 30 20Z" fill="${c.accent}"/><path d="M28 22 L18 40 M32 22 L42 40" stroke="${c.accent}" stroke-width="5" stroke-linecap="round"/><circle cx="30" cy="20" r="5" fill="${c.accent2}"/></svg>`;
  box.append(wrapper, ribbon);
  wrap.append(el('p', 'bq-to', TO(d)), box, note, hint); stage.appendChild(wrap);
  function say(t) { note.classList.remove('on'); void note.offsetWidth; note.textContent = t; note.classList.add('on'); }
  function done() {
    hint.style.visibility = 'hidden'; box.classList.add('tied');
    confetti([c.accent, c.accent2, '#fff'], { y: 0.45, n: 90 });
    setTimeout(() => { note.classList.remove('on'); endPage(d, o, stage); }, reduce ? 0 : 1100);
  }
}

// ================= 特別快遞（付費）：吹蠟燭 → 聊天紀錄 → 小測驗 → 信 =================
function delivery(d, o) {
  const c = o.c;
  stage.textContent = '';
  const deck = el('div', 'deck'); const dots = el('div', 'dots'); const nav = el('div', 'deck-nav');
  const prevB = el('button', 'btn', '←'), nextB = el('button', 'btn primary', T('下一張 →', 'Next →')); prevB.type = nextB.type = 'button';
  nav.append(prevB, dots, nextB); stage.append(deck, nav);
  const cards = [];
  const mk = (cls) => { const s = el('section', 'dcard ' + cls); s.appendChild(el('span', 'tape')); deck.appendChild(s); cards.push({ el: s, done: false }); return cards[cards.length - 1]; };
  // 1 封面＋蠟燭
  const c1 = mk('cover');
  c1.el.append(el('p', 'sd', T('限時專送', 'SPECIAL DELIVERY')), el('h2', 'dt', d.ti || `${L(o, 'title')}${d.to ? T('，', ', ') + d.to : ''}${T('！', '!')}`));
  const cd = el('button', 'one-candle'); cd.type = 'button'; cd.setAttribute('aria-label', T('吹熄蠟燭', 'Blow out the candle'));
  cd.innerHTML = `<svg viewBox="0 0 60 120"><g class="flame"><path d="M30 6 C40 22 38 38 30 40 C22 38 20 22 30 6Z" fill="#ffb53a"/><path d="M30 20 C34 28 34 35 30 36 C26 35 26 28 30 20Z" fill="#fff1b8"/></g><path d="M30 40 v8" stroke="${c.ink}" stroke-width="2"/><rect x="22" y="48" width="16" height="64" rx="4" fill="${c.accent2}"/><path d="M22 62 l16-8 M22 80 l16-8 M22 98 l16-8" stroke="#fff" stroke-width="4" opacity=".7"/></svg>`;
  c1.el.append(cd, el('p', 'hint2', T('點一下蠟燭，許個願', 'Tap the candle and make a wish')));
  cd.addEventListener('click', () => { if (c1.done) return; cd.classList.add('out'); c1.done = true; confetti([c.accent, c.accent2, '#fff'], { y: 0.4, n: 80 }); c1.el.querySelector('.hint2').textContent = T('願望收到了。下一張 →', 'Wish received. Next →'); update(); });
  // 2 聊天紀錄
  const chat = String(d.ch || '').split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 14);
  if (chat.length) {
    const c2 = mk('chat'); c2.el.appendChild(el('h3', 'dh', T('還記得這段對話嗎', 'Remember this chat?')));
    const log = el('div', 'chatlog'); c2.el.appendChild(log);
    c2.play = async () => {
      if (c2.played) return; c2.played = true;
      for (const line of chat) {
        const mine = /^(我|me)[:：]/i.test(line); const txt = line.replace(/^[^:：]{1,8}[:：]\s*/, '');
        const typing = el('div', 'bub ' + (mine ? 'me' : 'you') + ' typing', '‧‧‧'); log.appendChild(typing); log.scrollTop = 1e6;
        await wait(Math.min(1100, 380 + txt.length * 25)); typing.classList.remove('typing'); typing.textContent = txt; log.scrollTop = 1e6;
        await wait(260);
      }
      c2.done = true; update();
    };
  }
  // 3 小測驗（第一個選項是對的，顯示時打亂）
  if (d.qq && d.qa && d.qa[0]) {
    const c3 = mk('quiz'); c3.el.append(el('h3', 'dh', T('先回答一題', 'Answer one question first')), el('p', 'qq', d.qq));
    const opts = d.qa.map((t, i) => ({ t, ok: i === 0 })).filter((x) => x.t);
    for (let i = opts.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [opts[i], opts[j]] = [opts[j], opts[i]]; }
    const row = el('div', 'qopts'); const fb = el('p', 'hint2', T('答對才能拆最後一張', 'Get it right to open the last card'));
    for (const x of opts) {
      const b = el('button', 'btn qo', x.t); b.type = 'button';
      b.addEventListener('click', () => {
        if (c3.done) return;
        if (x.ok) { b.classList.add('right'); c3.done = true; fb.textContent = T('答對了！果然是你。', 'Correct! It really is you.'); confetti([c.accent, c.accent2, '#fff'], { y: 0.5, n: 70 }); update(); }
        else { b.classList.remove('wrong'); void b.offsetWidth; b.classList.add('wrong'); fb.textContent = T('再想想～', 'Try again~'); if (navigator.vibrate) navigator.vibrate([10, 40, 10]); }
      });
      row.appendChild(b);
    }
    c3.el.append(row, fb);
  }
  // 4 信
  const c4 = mk('letter-card'); const sheet = $('#sheet'); sheet.hidden = false; sheet.classList.add('in-card'); c4.el.appendChild(sheet); c4.done = true;
  cards.forEach(() => dots.appendChild(el('i')));
  let cur = 0;
  function update() {
    cards.forEach((k, i) => { k.el.classList.toggle('on', i === cur); k.el.classList.toggle('past', i < cur); });
    [...dots.children].forEach((x, i) => x.classList.toggle('on', i === cur));
    prevB.disabled = cur === 0;
    const last = cur === cards.length - 1;
    nextB.disabled = !cards[cur].done && !last; nextB.textContent = last ? T('看完了', 'Done') : T('下一張 →', 'Next →');
    if (cards[cur].play) cards[cur].play();
  }
  prevB.addEventListener('click', () => { if (cur > 0) { cur--; update(); } });
  nextB.addEventListener('click', () => {
    if (cur < cards.length - 1) { if (!cards[cur].done) return; cur++; update(); if (cur === cards.length - 1) { sheet.classList.add('typing'); typeLines(sheet); } }
    else { nav.hidden = true; const after = $('#after'); after.hidden = false; after.classList.add('enter'); stage.appendChild(after); }
  });
  async function typeLines(sh) { await wait(300); for (const p of [...sh.querySelectorAll('.msg p'), $('#s-from')]) { p.classList.add('on'); await wait(Math.min(380, 140 + p.textContent.length * 10)); } }
  update();
}
