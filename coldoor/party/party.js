// 開冷門尾牙題目包的銷售頁：五扇門點得開、訂單送進 Firebase（../../js/order_store.js），送不出去才改用 email。
import * as A from '../js/art.js?v=1';
const $ = (id) => document.getElementById(id);

// ---- 五扇門：越右邊越冷門，門後人越少 ----
const SAY = ['大家都想得到：5 分，門後擠滿人。', '還是很多人：25 分。', '有點冷：50 分，剩一桌。', '夠冷：80 分，只有一個人，還嚇一跳。', '全場只有你想到：100 分，門後只剩冷氣。'];
const SCORE = [5, 25, 50, 80, 100];
let uid = 0;
const fresh = (svg) => { const u = '-p' + (++uid); return svg.replace(/(\bid="|url\(#)([\w-]+)/g, `$1$2${u}`); }; // 花紋名稱不能重複
$('street').innerHTML = A.DOORS_ART.map((d, i) => `<button type="button" class="d" aria-expanded="false" aria-label="${d.name}，${SCORE[i]} 分的答案">
  <span class="way ${d.kind}"><span class="room">${A.room(i + 1, i + 5)}</span><span class="leaves">${d.leaves.map((s) => `<span>${fresh(s)}</span>`).join('')}</span></span><b>${SCORE[i]} 分</b></button>`).join('');
const doors = [...document.querySelectorAll('.d')];
const toggle = (b, i, on = !b.firstElementChild.classList.contains('open')) => {
  b.firstElementChild.classList.toggle('open', on); b.setAttribute('aria-expanded', String(on));
  if (on) $('street-hint').textContent = SAY[i];
};
doors.forEach((b, i) => b.addEventListener('click', () => toggle(b, i)));

// ---- 訂單 ----
const pad = (n) => String(n).padStart(2, '0');
function askId(d = new Date()) {
  const A2 = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let r = '';
  for (let i = 0; i < 4; i++) r += A2[Math.floor(Math.random() * A2.length)];
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${r}`;
}
export function buildMail(o) {
  const body = [`稱呼：${o.name}`, `信箱：${o.email}`, `公司或團體：${o.shop || '（無）'}`, `活動日期：${o.date || '（未定）'}`, '', '想考的題目：', o.note || '（之後再給）'].join('\n');
  return `mailto:sasastudio.tw@gmail.com?subject=${encodeURIComponent('【訂購】開冷門尾牙題目包')}&body=${encodeURIComponent(body)}`;
}
const form = $('ask'), msg = (t, id) => { $('a-msg').textContent = t; if (id) $(id).focus(); };
form.addEventListener('input', () => msg(''));
let sending = false;
form.addEventListener('submit', async (e) => {
  e.preventDefault(); if (sending) return;
  const v = (id) => $(id).value.trim();
  const o = { name: v('a-name'), email: v('a-email'), shop: v('a-shop'), date: v('a-date'), note: v('a-note') };
  if (!o.name) return msg('怎麼稱呼你呢？', 'a-name');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(o.email)) return msg('信箱好像不太對，我們要用它回信。', 'a-email');
  sending = true; const b = $('a-send'), old = b.textContent; b.disabled = true; b.textContent = '送出中…';
  try {
    const id = askId(), { sendOrder } = await import('../../js/order_store.js');
    await sendOrder(id, { src: 'studio', plan: '開冷門尾牙題目包 NT$299', name: o.name, email: o.email, shop: o.shop, note: `活動日期：${o.date || '未定'}\n${o.note || '題目之後再給'}` });
    form.innerHTML = '<h2>收到了</h2><p>編號 <b></b>。我們一個工作天內回信到 <b></b>，現在不用付款。</p><p class="fine">沒收到的話，看一下垃圾信件匣，或寫信到 sasastudio.tw@gmail.com 並附上編號。</p>';
    const [x, y] = form.querySelectorAll('b'); x.textContent = id; y.textContent = o.email;
    form.scrollIntoView({ block: 'center' });
    import('../../js/shop_count.js?v=1').then((m) => m.hit('coldoorpackask')).catch(() => {});
  } catch {
    msg('網路有點問題，改用 email 寄出，內容已經幫你填好。');
    sending = false; b.disabled = false; b.textContent = old;
    location.href = buildMail(o);
  }
});
