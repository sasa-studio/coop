// 接案詢價：沒有後端，組成一封已填好的 email（mailto）。
'use strict';
const $ = (s) => document.querySelector(s);
function buildAskMail(o) {
  const subject = `【詢價】${o.svc}${o.shop ? `｜${o.shop}` : ''}`;
  const body = [`想做：${o.svc}`, `稱呼：${o.name}`, `店名或品牌：${o.shop || '（無）'}`, '', '內容：', o.note, '',
    '（照片或參考圖可以直接附在這封信。）'].join('\n');
  return `mailto:sasastudio.tw@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
const form = $('#ask');
form.addEventListener('input', () => { $('#a-msg').textContent = ''; });
form.addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('#a-name').value.trim(); const note = $('#a-note').value.trim();
  if (!name) { $('#a-msg').textContent = '怎麼稱呼你呢？'; $('#a-name').focus(); return; }
  if (!note) { $('#a-msg').textContent = '寫一兩句想做的內容就好。'; $('#a-note').focus(); return; }
  location.href = buildAskMail({ svc: $('#a-svc').value, name, shop: $('#a-shop').value.trim(), note });
});
window.__studio = { buildAskMail };
