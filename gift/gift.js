// 沙沙的交換禮物池：一台手機主持的交換禮物抽籤。保證沒有人抽到自己的禮物（亂序排列）。
// 抽籤全部在瀏覽器進行，名字不上傳；進度存在 localStorage，重新整理可以接著抽。
'use strict';

const FREE_MAX = 4, PAID_MAX = 40, KEY = 'sasa-gift-v1', UNLOCK_KEY = 'sasa-gift-unlock';
const $ = (s) => document.querySelector(s);
// 彈性曲線（不用線性）：超出一點再回來
const EASE_OUT = 'cubic-bezier(.22,1,.36,1)', EASE_BACK = 'cubic-bezier(.34,1.56,.64,1)', EASE_IN = 'cubic-bezier(.55,0,.75,.2)';
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

// 解鎖碼 GIFT-XXXX-YY：YY 是 XXXX 的檢查碼（老闆收款後由 Claude 產生寄出）
const A32 = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function checksum(body) {
  let h = 7;
  for (const ch of body) h = (h * 131 + A32.indexOf(ch) * 17 + 5) % 1021;
  return A32[h % 32] + A32[Math.floor(h / 32) % 32];
}
function validCode(raw) {
  const m = String(raw).trim().toUpperCase().match(/^GIFT-([A-Z2-9]{4})-([A-Z2-9]{2})$/);
  return !!m && [...m[1]].every((c) => A32.includes(c)) && checksum(m[1]) === m[2];
}
const unlocked = () => validCode(localStorage.getItem(UNLOCK_KEY) || '');
const maxPeople = () => (unlocked() ? PAID_MAX : FREE_MAX);

// 亂序排列：每個人 i 拿到 gift[i] 號禮物，且 gift[i] !== i
function derange(n, rand = Math.random) {
  if (n < 2) throw new Error('至少要 2 人');
  for (;;) {
    const a = [...Array(n).keys()];
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    if (a.every((v, i) => v !== i)) return a;
  }
}

const TITLE = '部門聚餐交換禮物'; // 預設活動名稱，要跟 index.html 的一樣
let st = load() || { step: 'setup', title: TITLE, count: 4, names: [], gift: [], drawn: 0 };
function load() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }
if (st.step === 'setup' && st.title === '交換禮物大會') st.title = TITLE; // 之前來過、沒改過名稱的人，換成新的預設
function save() { localStorage.setItem(KEY, JSON.stringify(st)); }
const label = (i) => (st.names[i] ? `${i + 1} 號 ${st.names[i]}` : `${i + 1} 號`);

function show(step) {
  st.step = step; save();
  for (const id of ['setup', 'confirm', 'draw', 'done']) $('#' + id).hidden = id !== step;
  if (step === 'setup') renderSetup();
  if (step === 'confirm') renderConfirm();
  if (step === 'draw') renderTurn();
  if (step === 'done') renderDone();
}

// ---- 設定 ----
function renderSetup() {
  $('#g-title').value = st.title; $('#count').textContent = st.count; $('#g-names').value = st.names.filter(Boolean).join('\n');
  $('#limit-hint').textContent = unlocked() ? `已解鎖，最多 ${PAID_MAX} 人` : `免費試玩最多 ${FREE_MAX} 人，超過請看下方「正式聚會」`;
}
function setCount(n) {
  const max = maxPeople();
  if (n > max) { flash(unlocked() ? `最多 ${PAID_MAX} 人` : `免費試玩最多 ${FREE_MAX} 人，正式聚會一場 NT$99 可到 ${PAID_MAX} 人`); if (!unlocked()) $('#buy').scrollIntoView({ behavior: 'smooth' }); n = max; }
  st.count = Math.max(2, n); $('#count').textContent = st.count; save();
}
$('#minus').onclick = () => setCount(st.count - 1);
$('#plus').onclick = () => setCount(st.count + 1);
$('#g-names').addEventListener('input', () => {
  const lines = $('#g-names').value.split('\n').map((s) => s.trim()).filter(Boolean);
  if (lines.length > st.count) setCount(lines.length);
});
$('#to-confirm').onclick = () => {
  st.title = $('#g-title').value.trim() || TITLE;
  const lines = $('#g-names').value.split('\n').map((s) => s.trim().slice(0, 12)).filter(Boolean);
  if (lines.length > maxPeople()) { setCount(lines.length); return; }
  if (lines.length > st.count) st.count = lines.length;
  st.names = Array.from({ length: st.count }, (_, i) => lines[i] || '');
  st.gift = derange(st.count); st.drawn = 0; show('confirm');
};

// ---- 確認 ----
function renderConfirm() {
  const ol = $('#people'); ol.innerHTML = '';
  st.names.forEach((n, i) => { const li = document.createElement('li'); li.textContent = n || `${i + 1} 號`; ol.appendChild(li); });
}
$('#reshuffle').onclick = () => { st.gift = derange(st.count); save(); flash('重新洗好了，配對全部換過'); };
$('#back').onclick = () => show('setup');
$('#start').onclick = () => show('draw');
$('#backup').onclick = () => {
  const lines = [`${st.title}｜主辦人備用結果表`, ''].concat(st.gift.map((g, i) => `${label(i)} → ${g + 1} 號禮物${st.names[g] ? `（${st.names[g]} 帶的）` : ''}`));
  download(new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/plain' }), `${st.title}_備用結果表.txt`);
};

// ---- 抽 ----
function renderTurn() {
  const i = st.drawn;
  $('#turn').textContent = `輪到 ${label(i)}`;
  $('#result').innerHTML = ''; $('#dig').hidden = false; $('#next').hidden = true; $('#dig').disabled = false;
  $('#progress').textContent = `第 ${i + 1} 位／共 ${st.count} 位`;
  $('#sasa').src = '../shop/art/sasa_hi.webp'; $('#gift').style.opacity = 0;
  document.querySelectorAll('#stage *').forEach((el) => el.getAnimations().forEach((a) => a.cancel()));
}
let busy = false;
$('#dig').onclick = async () => {
  if (busy) return; busy = true; $('#dig').disabled = true;
  const i = st.drawn, g = st.gift[i];
  await digAnimation(g + 1);
  const r = $('#result'); r.textContent = `${label(i)} 抽到 ${g + 1} 號禮物`;
  if (st.names[g]) { const s = document.createElement('small'); s.textContent = `是 ${st.names[g]} 帶來的`; r.appendChild(s); }
  st.drawn++; save(); busy = false;
  $('#dig').hidden = true; $('#next').hidden = false; $('#next').textContent = st.drawn >= st.count ? '看全部結果' : '下一位';
  $('#next').focus({ preventScroll: true });
};
$('#next').onclick = () => (st.drawn >= st.count ? show('done') : renderTurn());

const anim = (el, frames, opt) => (reduce ? Promise.resolve() : el.animate(frames, { fill: 'forwards', ...opt }).finished);
async function digAnimation(num) {
  const sasa = $('#sasa'), gift = $('#gift');
  $('#tag').textContent = '?';
  // 1. 蹲一下、跳起來、一頭鑽進沙裡
  await anim(sasa, [{ transform: 'scale(1,1)' }, { transform: 'scale(1.12,.86)' }], { duration: 160, easing: EASE_OUT });
  await anim(sasa, [{ transform: 'scale(1.12,.86)' }, { transform: 'translateY(-14%) scale(.94,1.08)' }], { duration: 200, easing: EASE_OUT });
  await anim(sasa, [{ transform: 'translateY(-14%) scale(.94,1.08)' }, { transform: 'translateY(105%) scale(.9,1.1)' }], { duration: 320, easing: EASE_IN });
  // 2. 沙池翻滾、沙粒亂噴
  const shake = anim($('.pool-back'), [0, 1, 2, 3, 4, 5, 6].map((k) => ({ transform: `translateX(${k % 2 ? 6 : -6}px)` })).concat({ transform: 'none' }), { duration: 900, easing: EASE_OUT });
  spray(18); setTimeout(() => spray(14), 380);
  await shake;
  // 3. 禮物從沙裡彈出來、打開蓋子看號碼
  gift.style.opacity = 1;
  await anim(gift, [{ transform: 'translateY(40%) scale(.4) rotate(-12deg)', opacity: 0 }, { transform: 'translateY(-185%) scale(1.08) rotate(6deg)', opacity: 1, offset: .7 }, { transform: 'translateY(-165%) scale(1) rotate(0)', opacity: 1 }], { duration: 620, easing: EASE_BACK });
  if (reduce) gift.style.transform = 'translateY(-165%)';
  await anim(gift.querySelector('.lid'), [{ transform: 'none' }, { transform: 'translate(30%,-70%) rotate(24deg)' }], { duration: 300, easing: EASE_BACK });
  $('#tag').textContent = num;
  await anim($('#tag'), [{ transform: 'scale(.3)' }, { transform: 'scale(1.25)', offset: .6 }, { transform: 'scale(1)' }], { duration: 360, easing: EASE_OUT });
  // 4. 沙沙開心地冒出來
  sasa.src = '../shop/art/sasa_great.webp';
  await anim(sasa, [{ transform: 'translateY(105%) scale(.9,1.1)' }, { transform: 'translateY(-6%) scale(.96,1.06)', offset: .65 }, { transform: 'translateY(0) scale(1,1)' }], { duration: 520, easing: EASE_BACK });
}
function spray(n) {
  if (reduce) return;
  const box = $('#grains');
  for (let k = 0; k < n; k++) {
    const g = document.createElement('i'); box.appendChild(g);
    const x = 30 + Math.random() * 40, dx = (Math.random() - 0.5) * 240, up = 90 + Math.random() * 130, s = 0.6 + Math.random() * 0.7;
    g.style.left = x + '%'; g.style.top = '60%';
    g.animate([{ transform: `translate(0,0) scale(${s})` }, { transform: `translate(${dx * 0.6}px,${-up}px) scale(${s})`, offset: 0.45 }, { transform: `translate(${dx}px,${-up * 0.2 + 60}px) scale(${s * 0.7})`, opacity: 0 }],
      { duration: 700 + Math.random() * 300, easing: 'cubic-bezier(.2,.7,.4,1)' }).finished.then(() => g.remove());
  }
}

// ---- 結果 ----
function renderDone() {
  const ol = $('#pairs'); ol.innerHTML = '';
  st.gift.forEach((g, i) => { const li = document.createElement('li'); li.textContent = `${st.names[i] || i + 1 + ' 號'} → ${g + 1} 號禮物${st.names[g] ? `（${st.names[g]} 帶的）` : ''}`; ol.appendChild(li); });
}
$('#again').onclick = () => { st = { step: 'setup', title: st.title, count: Math.min(st.count, maxPeople()), names: st.names, gift: [], drawn: 0 }; show('setup'); };
$('#memo').onclick = async () => {
  const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  const font = (w, s) => `${w} ${s}px "PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif`;
  x.fillStyle = '#fff3d6'; x.fillRect(0, 0, W, H);
  x.lineWidth = 14; x.strokeStyle = '#3a2a1e'; x.beginPath(); x.roundRect(30, 30, W - 60, H - 60, 48); x.stroke();
  x.textAlign = 'center'; x.fillStyle = '#3a2a1e'; x.font = font(900, 72); x.fillText(st.title.slice(0, 14), W / 2, 150);
  x.font = font(700, 34); x.fillText(new Date().toLocaleDateString('zh-TW'), W / 2, 205);
  const img = await new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = '../shop/art/sasa_great.webp'; });
  if (img) x.drawImage(img, W - 330, H - 340, 280, 280);
  const n = st.count, cols = n > 14 ? 2 : 1, rows = Math.ceil(n / cols), lh = Math.min(64, 900 / rows);
  x.font = font(800, Math.min(40, lh * 0.62)); x.textAlign = 'left';
  st.gift.forEach((g, i) => {
    const col = Math.floor(i / rows), row = i % rows;
    const t = `${st.names[i] || i + 1 + ' 號'} → ${g + 1} 號禮物`;
    x.fillText(t.slice(0, cols === 2 ? 14 : 24), 110 + col * 460, 290 + row * lh);
  });
  if (!unlocked()) { x.save(); x.globalAlpha = 0.5; x.font = font(900, 56); x.textAlign = 'left'; x.fillText('試用', 80, H - 80); x.restore(); }
  x.font = font(700, 26); x.textAlign = 'left'; x.globalAlpha = 0.7; x.fillText('沙沙的交換禮物池', 80, H - 130); x.globalAlpha = 1;
  c.toBlob((b) => download(b, `${st.title}_交換禮物.png`), 'image/png');
};

function download(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function flash(msg) {
  let el = $('#flash');
  if (!el) { el = document.createElement('div'); el.id = 'flash'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  el.textContent = msg; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  clearTimeout(flash.t); flash.t = setTimeout(() => el.classList.remove('show'), 2600);
}

// ---- 解鎖與下單 ----
$('#unlock').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = $('#code').value.trim().toUpperCase();
  if (validCode(v)) { localStorage.setItem(UNLOCK_KEY, v); $('#code-msg').textContent = `解鎖成功，最多 ${PAID_MAX} 人。`; renderSetup(); }
  else $('#code-msg').textContent = '解鎖碼不對，請檢查信裡的碼（例：GIFT-ABCD-EF）。';
});
if (unlocked()) $('#code-msg').textContent = '這台手機已解鎖。';
const okEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v).trim());
function orderId(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0'); let r = '';
  for (let i = 0; i < 4; i++) r += A32[Math.floor(Math.random() * 32)];
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${r}`;
}
let sending = false;
$('#order').addEventListener('input', () => { if ($('#o-msg')) $('#o-msg').textContent = ''; });
$('#order').addEventListener('submit', async (e) => {
  e.preventDefault(); if (sending) return;
  const msg = $('#o-msg'), email = $('#o-email').value.trim(), title = $('#o-title').value.trim() || $('#g-title').value.trim();
  const count = Math.max(2, Math.min(PAID_MAX, parseInt($('#o-count').value, 10) || 0));
  if (!okEmail(email)) { msg.textContent = '信箱好像不太對，我們要寄解鎖碼給你。'; $('#o-email').focus(); return; }
  if (!$('#o-agree').checked) { msg.textContent = '請先勾選同意事項。'; return; }
  const id = orderId(), note = $('#o-note').value.trim();
  sending = true; const btn = $('#o-send'); btn.disabled = true; btn.textContent = '送出中…';
  try {
    const { sendOrder } = await import('../js/order_store.js');
    await sendOrder(id, { src: 'shop', plan: '交換禮物池 NT$99', shop: title.slice(0, 30), store: `交換禮物 ${count} 人`, email, note });
    $('#order').innerHTML = `<h3>收到了！訂單編號 ${id}</h3><p>我們會寄付款方式到 <b></b>，付款確認後寄解鎖碼。現在不用付款。</p><p class="hint">沒收到信的話，看一下垃圾信件匣，或寫信到 sasastudio.tw@gmail.com 並附上訂單編號。</p>`;
    $('#order b').textContent = email;
    const { addPayButton } = await import('../js/pay_links.js?v=1').catch(() => ({}));
    if (addPayButton && addPayButton($('#order'), '交換禮物池 NT$99', id)) $('#order p').textContent = `可以直接在下面付款；付款確認後把解鎖碼寄到 ${email}。`;
    const { addCopyId } = await import('../shop/copy_id.js?v=1').catch(() => ({}));
    if (addCopyId) addCopyId($('#order'), id);
    $('#order').scrollIntoView({ block: 'start' }); // 表單變短了，不捲回來會看不到付款按鈕
  } catch {
    msg.textContent = '網路有點問題，改用 email 寄出（內容已幫你填好）。';
    btn.disabled = false; btn.textContent = '送出訂單，下一步付款'; sending = false;
    const body = [`訂單編號：${id}`, '方案：交換禮物池 NT$99', `活動：${title}`, `人數：${count}`, `信箱：${email}`, `備註：${note || '（無）'}`].join('\n');
    location.href = `mailto:sasastudio.tw@gmail.com?subject=${encodeURIComponent(`【交換禮物池 ${id}】${title}`)}&body=${encodeURIComponent(body)}`;
  }
});
$('#o-title').value = st.title;

// 開頁：接著上次的進度
show(st.step === 'draw' && st.drawn >= st.count ? 'done' : st.step);
window.__gift = { derange, get st() { return st; } };   // 給自動試玩看狀態用。解鎖碼怎麼算不放在這裡
