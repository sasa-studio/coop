// 接案詢價：資料直接存進 Firebase（../js/order_store.js），失敗才退回 email。
'use strict';
const $ = (s) => document.querySelector(s);
function buildAskMail(o) {
  const subject = `【詢價】${o.svc}${o.shop ? `｜${o.shop}` : ''}`;
  const body = [`想做：${o.svc}`, `稱呼：${o.name}`, `Email：${o.email}`, `店名或品牌：${o.shop || '（無）'}`, '', '內容：', o.note, '',
    '（照片或參考圖可以直接附在這封信。）'].join('\n');
  return `mailto:sasastudio.tw@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
function askId(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0'); const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let r = '';
  for (let i = 0; i < 4; i++) r += A[Math.floor(Math.random() * A.length)];
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${r}`;
}
const okEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v).trim());
const form = $('#ask');
// 服務卡片的「詢價這個」直接選好服務（GPT 稽查 P0-03）
document.querySelectorAll('[data-svc]').forEach((b) => b.addEventListener('click', () => {
  $('#a-svc').value = b.dataset.svc; form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  setTimeout(() => $('#a-name').focus({ preventScroll: true }), 600);
}));
form.addEventListener('input', () => { $('#a-msg').textContent = ''; });
let sending = false;
form.addEventListener('submit', async (e) => {
  e.preventDefault(); if (sending) return;
  const name = $('#a-name').value.trim(); const note = $('#a-note').value.trim(); const email = $('#a-email').value.trim();
  if (!name) { $('#a-msg').textContent = '怎麼稱呼你呢？'; $('#a-name').focus(); return; }
  if (!okEmail(email)) { $('#a-msg').textContent = 'Email 好像不太對，我們要用它回覆報價。'; $('#a-email').focus(); return; }
  if (!note) { $('#a-msg').textContent = '寫一兩句想做的內容就好。'; $('#a-note').focus(); return; }
  const o = { id: askId(), svc: $('#a-svc').value, name, email, shop: $('#a-shop').value.trim(), note };
  sending = true; const btn = $('#a-send'); btn.disabled = true; btn.textContent = '送出中…';
  try {
    const { sendOrder } = await import('../js/order_store.js');
    await sendOrder(o.id, { src: 'studio', plan: o.svc, name: o.name, email: o.email, shop: o.shop, note: o.note });
    form.innerHTML = `<h3>收到了！編號 ${o.id}</h3><p>我們會在一個工作天內寄報價到 <b></b>。現在不用付款。</p><p class="hint">沒收到信的話，看一下垃圾信件匣，或寫信到 sasastudio.tw@gmail.com 並附上編號。</p>`;
    form.querySelector('b').textContent = o.email;
  } catch (err) {
    $('#a-msg').textContent = '網路有點問題，改用 email 寄出（內容已幫你填好）。';
    btn.disabled = false; btn.textContent = '送出詢價'; sending = false;
    location.href = buildAskMail(o);
  }
});
window.__studio = { buildAskMail, askId };
