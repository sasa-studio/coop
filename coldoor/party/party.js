// 開冷門尾牙題目包的銷售頁：五扇門點得開、訂單送進 Firebase（../../js/order_store.js），送不出去才改用 email。
import './street.js?v=2';
const $ = (id) => document.getElementById(id);

// 接單開關在 index.html 最上面 <html data-orders>：wait＝只留信箱排隊，open＝照常接單
const OPEN = document.documentElement.dataset.orders === 'open';

// ---- 日期：沒填時瀏覽器會照系統語言顯示 mm/dd/yyyy，改成蓋上中文的年月日 ----
export const dateText = (v) => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(v); return m ? `${m[1]} 年 ${+m[2]} 月 ${+m[3]} 日（${'日一二三四五六'[new Date(+m[1], m[2] - 1, +m[3]).getDay()]}）` : '年／月／日'; };
const showDate = () => { $('a-date-t').textContent = dateText($('a-date').value); };
for (const t of ['input', 'change']) $('a-date').addEventListener(t, showDate);
addEventListener('pageshow', showDate); showDate();
$('a-date').addEventListener('click', () => { try { $('a-date').showPicker(); } catch { /* 舊瀏覽器照原本的方式填 */ } });

// ---- 訂單 ----
const pad = (n) => String(n).padStart(2, '0');
function askId(d = new Date()) {
  const A2 = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let r = '';
  for (let i = 0; i < 4; i++) r += A2[Math.floor(Math.random() * A2.length)];
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${r}`;
}
export function buildMail(o) {
  const body = (OPEN ? [`稱呼：${o.name}`, `信箱：${o.email}`, `公司或團體：${o.shop || '（無）'}`, `活動日期：${o.date || '（未定）'}`, '', '想考的題目：', o.note || '（之後再給）'] : ['可以訂的時候請通知我。', `信箱：${o.email}`, `活動日期：${o.date || '（未定）'}`]).join('\n');
  return `mailto:sasastudio.tw@gmail.com?subject=${encodeURIComponent(OPEN ? '【訂購】開冷門尾牙題目包' : '【排隊】開冷門尾牙題目包')}&body=${encodeURIComponent(body)}`;
}
const form = $('ask'), msg = (t, id) => { $('a-msg').textContent = t; if (id) $(id).focus(); };
form.addEventListener('input', () => msg(''));
let sending = false;
form.addEventListener('submit', async (e) => {
  e.preventDefault(); if (sending) return;
  const v = (id) => $(id).value.trim();
  const o = { name: v('a-name'), email: v('a-email'), shop: v('a-shop'), date: v('a-date'), note: v('a-note') };
  if (OPEN && !o.name) return msg('怎麼稱呼你呢？', 'a-name');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(o.email)) return msg('信箱好像不太對，我們要用它寄信給你。', 'a-email');
  sending = true; const b = $('a-send'), old = [...b.childNodes]; b.disabled = true; b.textContent = '送出中…';
  try {
    const id = askId(), { sendOrder } = await import('../../js/order_store.js');
    await sendOrder(id, { src: 'studio', plan: OPEN ? '開冷門尾牙題目包 NT$299' : '開冷門尾牙題目包 排隊通知', name: o.name, email: o.email, shop: o.shop, note: `活動日期：${o.date || '未定'}\n${OPEN ? o.note || '題目之後再給' : '排隊中，可以訂的時候通知'}` });
    form.innerHTML = !OPEN ? '<h2>收到了</h2><p>編號 <b></b>。可以訂的時候會寄信到 <b></b>，現在不用付款。</p><p>近期就要用的話，<a href="../box/?for=weiya">現成的題目盒 NT$149</a> 買了馬上能玩。</p>' : '<h2>收到了</h2><p>編號 <b></b>。我們一個工作天內回信到 <b></b>，現在不用付款。</p><p class="fine">沒收到的話，看一下垃圾信件匣，或寫信到 sasastudio.tw@gmail.com 並附上編號。</p>';
    const [x, y] = form.querySelectorAll('b'); x.textContent = id; y.textContent = o.email;
    form.scrollIntoView({ block: 'center' });
    import('../../js/shop_count.js?v=1').then((m) => m.hit('coldoorpackask')).catch(() => {});
  } catch {
    msg('網路有點問題，改用 email 寄出，內容已經幫你填好。');
    sending = false; b.disabled = false; b.replaceChildren(...old);
    location.href = buildMail(o);
  }
});
