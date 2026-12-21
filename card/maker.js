// 賀卡製作頁：選版型、場合，寫字，右邊即時預覽，最後產生連結（付費版型要賀卡碼）。
// 草稿只存在這台裝置的 localStorage；訂單只送張數與 email，不送卡片內容。
import { TEMPLATES, OCCASIONS, tpl, occ, encode, validCode, A32 } from './lib.js';
import { thumb } from './art.js';

const $ = (s) => document.querySelector(s);
const KEY = 'sasa-card-draft-v1';
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

const draft = Object.assign({ t: 'letter', o: 'bday', to: '', ti: '', m: '', f: '', n: 3, at: '', k: '' }, (() => {
  try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; }
})());
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(draft)); } catch { /* 無痕模式 */ } };

// ---- 首頁三張疊起來的示意卡、範例 ----
const SAMPLES = [
  { t: 'letter', o: 'bday', to: '小安', m: '二十五歲生日快樂！\n今年換你許三個願望，我負責幫你吹蠟燭。\n晚上七點，老地方見。', f: '阿哲' },
  { t: 'fold', o: 'thanks', to: '王老師', ti: '謝謝老師', m: '高三那年您說「慢慢來比較快」，\n我後來才懂。\n考上了，第一個想告訴您。', f: '307 的小瑜' },
  { t: 'candle', o: 'bday', n: 5, to: '阿嬤', ti: '阿嬤生日快樂', m: '阿嬤，今年過年我會早點回去。\n幫我留一碗妳煮的麻油雞。\n要健健康康的喔！', f: '乖孫 小宇' },
  { t: 'scratch', o: 'love', to: '你', ti: '其實……', m: '其實從去年冬天，\n你借我那把傘開始，\n我就一直想跟你說：\n我喜歡你。', f: '' },
  { t: 'stars', o: 'xmas', to: '芊芊', m: '今年辛苦了。\n你說想看雪，\n明年我們存錢去北海道吧。\n聖誕快樂。', f: '大熊' },
  { t: 'capsule', o: 'newyear', to: '十年後的我們', ti: '新年快樂', at: '2027-01-01T00:00', m: '如果你在 2027 年第一天打開這顆膠囊：\n我們今年說好的事，做到幾件了？', f: '2026 年的我們' },
];
const sampleUrl = (s) => `view.html#d=${encode(s)}&demo=1`;
const deck = $('#hero-deck');
for (const i of [3, 0, 4]) { const s = SAMPLES[i]; const a = el('a', 'mini'); a.href = sampleUrl(s); a.target = '_blank'; a.innerHTML = thumb(s.t, occ(s.o).c); deck.appendChild(a); }
const srow = $('#sample-row');
SAMPLES.forEach((s) => {
  const t = tpl(s.t), a = el('a', 'sample'); a.href = sampleUrl(s); a.target = '_blank'; a.rel = 'noopener';
  a.innerHTML = thumb(s.t, occ(s.o).c);
  const b = el('b', '', t.name); b.appendChild(el('i', `tag ${t.free ? 'free' : 'paid'}`, t.free ? '免費' : 'NT$49'));
  a.append(b, el('span', '', `${occ(s.o).name}・給${s.to}`)); srow.appendChild(a);
});

// ---- 1 版型 ----
const grid = $('#tpl-grid');
function renderTpl() {
  grid.textContent = '';
  for (const t of TEMPLATES) {
    const b = el('button', 'tpl'); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(draft.t === t.id));
    b.innerHTML = thumb(t.id, occ(draft.o).c);
    const name = el('b', '', t.name); name.appendChild(el('i', `tag ${t.free ? 'free' : 'paid'}`, t.free ? '免費' : 'NT$49'));
    b.append(name, el('span', '', t.line));
    b.addEventListener('click', () => { draft.t = t.id; changed(); renderTpl(); });
    grid.appendChild(b);
  }
}
// ---- 2 場合 ----
const chips = $('#occ-chips');
function renderOcc() {
  chips.textContent = '';
  for (const o of OCCASIONS) {
    const b = el('button', 'chip'); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(draft.o === o.id));
    const dot = el('i'); dot.style.background = o.c.accent; b.append(dot, o.name);
    b.addEventListener('click', () => { draft.o = o.id; changed(); renderOcc(); renderTpl(); });
    chips.appendChild(b);
  }
}

// ---- 3 寫字 ----
const F = { to: $('#f-to'), ti: $('#f-ti'), m: $('#f-m'), f: $('#f-f'), n: $('#f-n'), at: $('#f-at') };
for (const [k, input] of Object.entries(F)) {
  input.value = draft[k] ?? '';
  input.addEventListener('input', () => { draft[k] = input.value; changed(); });
}
const IDEAS = ['還記得那次＿＿＿嗎？我到現在想起來還是會笑。', '一直沒跟你說：謝謝你＿＿＿。那時候真的幫了我很多。', '明年希望我們可以一起＿＿＿。'];
document.querySelectorAll('[data-idea]').forEach((b) => b.addEventListener('click', () => {
  const add = IDEAS[+b.dataset.idea]; F.m.value = (F.m.value ? F.m.value.replace(/\n*$/, '\n') : '') + add; draft.m = F.m.value.slice(0, 500); changed();
  F.m.focus(); const i = F.m.value.lastIndexOf('＿＿＿'); if (i >= 0) F.m.setSelectionRange(i, i + 3);
}));

// ---- 預覽與狀態 ----
let pvTimer = 0, pvN = 0;
function refreshPreview() { $('#pv').src = `view.html?pv=${++pvN}#d=${encode(draft)}&p=1`; }
$('#replay').addEventListener('click', refreshPreview);
function changed() {
  save();
  const t = tpl(draft.t), o = occ(draft.o);
  F.ti.placeholder = o.title;
  $('#count').textContent = `${F.m.value.length} / 500`;
  $('#x-candle').hidden = t.id !== 'candle';
  $('#x-capsule').hidden = t.id !== 'capsule';
  const ok = t.free || validCode(draft.k);
  $('#send-free').hidden = !ok; $('#send-paid').hidden = ok;
  $('#paid-name').textContent = `「${t.name}」`;
  $('#result').hidden = true;
  clearTimeout(pvTimer); pvTimer = setTimeout(refreshPreview, 450);
}

// ---- 4 送出 ----
const linkFor = () => new URL('view.html', location.href).href + '#d=' + encode(draft);
$('#make-link').addEventListener('click', () => {
  if (!draft.m.trim()) { F.m.placeholder = '先寫一兩句吧，對方會很開心的。'; F.m.focus(); F.m.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
  const url = linkFor(), r = $('#result');
  $('#r-link').value = url; $('#r-to').textContent = draft.to || '對方';
  const text = `${draft.to ? draft.to + '，' : ''}我寫了一張卡片給你，點開來看看：\n${url}`;
  $('#share-line').href = 'https://line.me/R/share?text=' + encodeURIComponent(text);
  $('#open-card').href = url;
  $('#share-more').hidden = !navigator.share;
  $('#share-more').onclick = () => navigator.share({ title: '給你的卡片', text: text.split('\n')[0], url }).catch(() => {});
  r.hidden = false; r.classList.remove('pop'); void r.offsetWidth; r.classList.add('pop');
  r.scrollIntoView({ behavior: 'smooth', block: 'center' });
});
$('#copy').addEventListener('click', async () => {
  const i = $('#r-link');
  try { await navigator.clipboard.writeText(i.value); } catch { i.select(); document.execCommand('copy'); }
  $('#copy').textContent = '已複製'; setTimeout(() => { $('#copy').textContent = '複製'; }, 1600);
});
$('#to-free').addEventListener('click', () => { draft.t = 'letter'; changed(); renderTpl(); grid.scrollIntoView({ behavior: 'smooth', block: 'center' }); });
$('#unlock').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = $('#code').value.trim().toUpperCase();
  if (validCode(v)) { draft.k = v; $('#code-msg').textContent = ''; changed(); $('#send').scrollIntoView({ behavior: 'smooth', block: 'center' }); }
  else $('#code-msg').textContent = '賀卡碼不對，請檢查信裡的碼（例：CARD-ABCD-EF）。';
});
if (draft.k) $('#code').value = draft.k;

// ---- 下單（買賀卡碼）與客製詢價：送進 Firebase orders，不送卡片內容 ----
const okEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v).trim());
function orderId(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0'); let r = '';
  for (let i = 0; i < 4; i++) r += A32[Math.floor(Math.random() * 32)];
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${r}`;
}
const PACKS = { 1: 49, 3: 129, 10: 390 };
let sending = false;
$('#order').addEventListener('input', () => { $('#o-msg').textContent = ''; });
$('#order').addEventListener('submit', async (e) => {
  e.preventDefault(); if (sending) return;
  const msg = $('#o-msg'), email = $('#o-email').value.trim();
  const pack = +(document.querySelector('input[name=pack]:checked') || {}).value || 1;
  if (!okEmail(email)) { msg.textContent = 'Email 好像不太對，我們要寄賀卡碼給你。'; $('#o-email').focus(); return; }
  if (!$('#o-agree').checked) { msg.textContent = '請先勾選同意事項。'; return; }
  const id = orderId(); sending = true; const btn = $('#o-send'); btn.disabled = true; btn.textContent = '送出中…';
  const plan = `電子賀卡 ${pack} 張 NT$${PACKS[pack]}`;
  try {
    const { sendOrder } = await import('../js/order_store.js');
    await sendOrder(id, { src: 'shop', plan, shop: `版型：${tpl(draft.t).name}`, store: `賀卡 ${pack} 張`, email, note: `場合：${occ(draft.o).name}` });
    const box = $('#order'); box.textContent = '';
    box.append(el('h3', '', `收到了！訂單編號 ${id}`));
    const p = el('p', '', '我們會寄付款方式到 '); p.appendChild(el('b', '', email)); p.append('，確認收款後寄賀卡碼。現在不用付款，草稿會留在這台裝置上。'); box.appendChild(p);
    box.appendChild(el('p', 'hint', '沒收到信的話，看一下垃圾信件匣，或寫信到 sasastudio.tw@gmail.com 並附上訂單編號。'));
  } catch {
    msg.textContent = '網路有點問題，改用 email 寄出（內容已幫你填好）。';
    btn.disabled = false; btn.textContent = '送出，現在不用付款'; sending = false;
    const body = [`訂單編號：${id}`, `方案：${plan}`, `版型：${tpl(draft.t).name}`, `Email：${email}`].join('\n');
    location.href = `mailto:sasastudio.tw@gmail.com?subject=${encodeURIComponent(`【電子賀卡 ${id}】`)}&body=${encodeURIComponent(body)}`;
  }
});

let asking = false;
$('#ask').addEventListener('input', () => { $('#a-msg').textContent = ''; });
$('#ask').addEventListener('submit', async (e) => {
  e.preventDefault(); if (asking) return;
  const msg = $('#a-msg'), email = $('#a-email').value.trim();
  if (!okEmail(email)) { msg.textContent = 'Email 好像不太對，我們要回信報價給你。'; $('#a-email').focus(); return; }
  const id = orderId(); asking = true; const btn = $('#a-send'); btn.disabled = true; btn.textContent = '送出中…';
  const o = { src: 'studio', plan: '客製電子賀卡 NT$1,290 起', name: $('#a-name').value, email, shop: $('#a-occ').value, store: `預算 ${$('#a-budget').value}`,
    note: `日期：${$('#a-date').value || '未定'}\n${$('#a-idea').value}` };
  try {
    const { sendOrder } = await import('../js/order_store.js');
    await sendOrder(id, o);
    const box = $('#ask'); box.textContent = '';
    box.append(el('h3', '', `收到了！詢問編號 ${id}`), el('p', '', '我們會在 1 個工作天內回信報價。'), el('p', 'hint', '沒收到信的話，看一下垃圾信件匣，或寫信到 sasastudio.tw@gmail.com。'));
  } catch {
    msg.textContent = '網路有點問題，改用 email 寄出（內容已幫你填好）。';
    btn.disabled = false; btn.textContent = '送出詢問（免費）'; asking = false;
    location.href = `mailto:sasastudio.tw@gmail.com?subject=${encodeURIComponent(`【客製電子賀卡 ${id}】${o.shop}`)}&body=${encodeURIComponent([`稱呼：${o.name}`, `Email：${email}`, `場合：${o.shop}`, o.store, o.note].join('\n'))}`;
  }
});

// 手機：預覽放在「送出去」前面，送出前一定看得到
if (matchMedia('(max-width: 900px)').matches) $('#send').before($('.preview'));
renderTpl(); renderOcc(); changed();
// 從範例或總站帶 ?t=版型 進來
const qt = new URLSearchParams(location.search).get('t');
if (qt && TEMPLATES.some((t) => t.id === qt)) { draft.t = qt; renderTpl(); changed(); }
window.__card = { draft, linkFor };
