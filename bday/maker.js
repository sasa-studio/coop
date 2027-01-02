// 生日氣象台製作頁：填資料 → 試看前兩幕 → 貼 Gumroad 通行碼 → 產生完整連結。
import { COUNTIES, SCRIPTS, encode, clean, stamp, isGumroadKey, GUMROAD, keyMark, t, isEN } from './lib.js?v=20270102a';
import { IDEAS } from './ideas.js?v=20270102a';

const $ = (s) => document.querySelector(s);
const form = $('#form');
$('#county').innerHTML = COUNTIES.map(([c, n, e]) => `<option value="${c}">${isEN() ? e : n}</option>`).join('');
$('#scripts').innerHTML = SCRIPTS.map((s, i) => `<label class="${s.open ? '' : 'off'}"><input type="radio" name="s" value="${s.id}" ${i === 0 ? 'checked' : ''} ${s.open ? '' : 'disabled'}>${t(s.name, s.en)}${s.open ? '' : `<small>${t('製作中', 'Coming soon')}</small>`}</label>`).join('');

const KEY = 'sasa-bday-draft-v1';
function data() { const f = new FormData(form); return clean(Object.fromEntries(f.entries())); }
// 草稿存在本機：重新整理、另開分頁、去付款再回來都還在。通行碼（k）不存
const saveDraft = () => { try { const d = Object.fromEntries(new FormData(form).entries()); delete d.k; localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* 無痕模式 */ } };
try {
  const d = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (d) { for (const [k, v] of Object.entries(d)) if (k !== 'k' && form.elements[k]) form.elements[k].value = v; if ('k' in d) saveDraft(); } // 舊草稿裡的通行碼順手清掉
} catch {}
// 網址帶劇本（?s=warm｜fun｜elder）：直接選好。用過就從網址拿掉，之後客人自己改選，重新整理才不會被改回去
const isScript = (x) => SCRIPTS.some((s) => s.id === x && s.open);
{
  const u = new URL(location.href), s = u.searchParams.get('s');
  if (s !== null) { if (isScript(s)) { form.elements.s.value = s; saveDraft(); } u.searchParams.delete('s'); history.replaceState(history.state, '', u); }
}
// 內嵌的手機換頁用 replace，不然每換一次就多一筆「上一頁」，客人要按很多次才退得出去
const frameGo = (f, url) => { try { f.contentWindow.location.replace(url); } catch { f.src = url; } };
// ---- 首屏範例：三種劇本切換 ----
function showSample(s, load = true) {
  const q = s === 'warm' ? '' : `s=${s}`;
  document.querySelectorAll('#tabs button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.s === s)));
  $('#sample').href = 'view.html' + (q && '?' + q);
  if (load) frameGo($('#demo'), new URL('view.html?mute' + (q && '&' + q), location.href).href);
}
$('#tabs').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  showSample(b.dataset.s);
  // 還沒開始填的人，看哪一篇就先幫他選哪一篇；已經在填的不動他的選擇
  if (!form.elements.n.value.trim()) { form.elements.s.value = b.dataset.s; saveDraft(); }
});
if (form.elements.s.value !== 'warm') showSample(form.elements.s.value);
$('#year').textContent = new Date().getFullYear();
// 改了內容，舊連結就不是眼前這份了：把「做好了」那一塊收起來，免得改完字又複製到舊連結
form.addEventListener('input', () => { saveDraft(); keyOk = ''; $('#result').hidden = true; });

// 英文版做的連結帶 ?lang=en（收禮的人自己切過語言就照他的）
const viewUrl = (d, preview, mute) => { const q = [preview && 'preview', mute && 'mute', isEN() && 'lang=en'].filter(Boolean).join('&'); return new URL(`view.html${q ? '?' + q : ''}#d=${encode(d)}`, location.href).href; };
const pv = $('#pv');
// 內嵌的手機畫面用 360px 寬排版再縮小，看起來跟真手機一樣
document.querySelectorAll('.phone iframe').forEach((f) => {
  const fit = () => { const w = f.parentElement.clientWidth - 20; if (w > 0) { f.style.setProperty('--k', w / 360); f.classList.add('fit'); } };
  fit(); if ('ResizeObserver' in window) new ResizeObserver(fit).observe(f.parentElement); else addEventListener('resize', fit);
});
const sideOn = () => getComputedStyle($('.side')).display !== 'none';
// 網址只有 # 後面不同時瀏覽器不會重載，所以每次換一個 r
function showPv(u) { $('#pv-wait').hidden = true; frameGo(pv, u.replace('#d=', '&r=' + Date.now() + '#d=')); }
function preview(open) {
  const u = viewUrl({ ...data(), k: '' }, true);
  if (open || !sideOn()) window.open(u, '_blank', 'noopener');
  else showPv(u);
}
$('#preview').addEventListener('click', () => preview(false));
let deb = 0; form.addEventListener('input', () => { clearTimeout(deb); deb = setTimeout(livePv, 700); });
// 電腦版右邊：填了暱稱才開始即時預覽，之前只放一句說明
let pvLast = '';
function livePv() {
  if (!sideOn()) return;
  if (!form.elements.n.value.trim()) { $('#pv-wait').hidden = false; pvLast = ''; return; }
  const u = viewUrl({ ...data(), k: '' }, true, true); if (u === pvLast) return;
  pvLast = u; showPv(u);
}
livePv();

// ---- 不知道寫什麼：照選的劇本給範本，先露 6 句 ----
const msgBox = form.elements.m;
let ideaAll = false, ideaBefore = '';
const fire = () => msgBox.dispatchEvent(new Event('input', { bubbles: true }));
function renderIdeas() {
  const list = IDEAS[form.elements.s.value] || IDEAS.warm;
  $('#idea-list').replaceChildren(...list.slice(0, ideaAll ? 12 : 6).map(([who, text]) => {
    const b = document.createElement('button'), w = document.createElement('b'); b.type = 'button'; w.textContent = '給' + who; b.append(w, text);
    b.addEventListener('click', () => {
      const now = msgBox.value; if (now.trim() && !list.some((x) => x[1] === now)) ideaBefore = now; // 他自己寫的要能換回來
      msgBox.value = text; $('#ideas').open = false; fire();
      $('#idea-undo').hidden = !ideaBefore;
      msgBox.focus(); const i = text.indexOf('〔'); if (i >= 0) msgBox.setSelectionRange(i, text.indexOf('〕') + 1);
    });
    return b;
  }));
  $('#idea-more').hidden = ideaAll;
}
if (isEN()) $('#ideas').hidden = true; // 範本只有中文
else {
  renderIdeas();
  $('#idea-more').addEventListener('click', () => { ideaAll = true; renderIdeas(); });
  $('#scripts').addEventListener('change', renderIdeas); $('#tabs').addEventListener('click', renderIdeas);
}
$('#idea-undo button').addEventListener('click', () => { msgBox.value = ideaBefore; ideaBefore = ''; $('#idea-undo').hidden = true; fire(); });
let bracketOk = ''; // 範本的〔 〕忘了換：扣次數之前提醒一次，再按一次就照他的意思

// ---- Gumroad 通行碼：先查（不計次），產生連結時才計次 ----
// 這個碼在這台裝置確認成功過，之後遇到網路不通才放行；從沒確認過的碼一定要連得上才算數
// （連結不再帶碼給觀看頁複查，製作頁這關不能靠「斷網」矇混過去）。
const SEEN = 'sasa-bday-key-ok';
const seen = (key) => { try { const v = localStorage.getItem(SEEN); if (v === key) localStorage.setItem(SEEN, keyMark(key)); return v === key || v === keyMark(key); } catch { return false; } };
let keyOk = '';
// 這台裝置上已經算過次數的內容（只記完整版標記，不記內容）。手機切去 LINE 再回來常會整頁重載，
// 只記在記憶體的話，同一份內容再按一次「產生」就會白白多扣一次（一組只有 3 次）；所以存進 localStorage。
const DONE = 'sasa-bday-done-v1', DONE_MAX = 40;
const doneMem = new Set();
const doneList = () => { try { const a = JSON.parse(localStorage.getItem(DONE) || '[]'); return Array.isArray(a) ? a.filter((x) => typeof x === 'string') : []; } catch { return []; } };
const isDone = (p) => doneMem.has(p) || doneList().includes(p);
function markDone(p) {
  doneMem.add(p);
  try { localStorage.setItem(DONE, JSON.stringify([...doneList().filter((x) => x !== p), p].slice(-DONE_MAX))); } catch { /* 無痕模式：只記在這個分頁 */ }
}
const full = () => { const d = { ...data(), k: '' }; delete d.p; d.p = stamp(d); return d; };
async function gumroad(key, inc) {
  if (!GUMROAD.product_id) return { ok: true };
  try {
    const r = await fetch('https://api.gumroad.com/v2/licenses/verify', { method: 'POST', body: new URLSearchParams({ product_id: GUMROAD.product_id, license_key: key, increment_uses_count: inc ? 'true' : 'false' }) });
    const j = await r.json();
    if (!j.success) return { ok: false, why: t('找不到這個通行碼，請確認有完整貼上（四段英數字）。', 'We can’t find this pass code. Please paste the whole thing (four groups of letters and numbers).') };
    const pu = j.purchase || {};
    if (pu.refunded || pu.chargebacked || pu.disputed) return { ok: false, why: t('這個通行碼已經退款，不能使用。', 'This pass code was refunded and can’t be used.') };
    const cap = GUMROAD.usesPerCopy * Math.max(1, pu.quantity || 1), uses = j.uses || 0;
    if (uses > cap || (!inc && uses >= cap)) return { ok: false, used: true, why: t(`這個通行碼的 ${cap} 次已經用完了。再開一座要再買一份。`, `All ${cap} uses of this pass code are used up. Buy another copy to open a new station.`) };
    try { localStorage.setItem(SEEN, keyMark(key)); } catch { /* 無痕模式 */ }
    return { ok: true, left: cap - uses };
  } catch {
    if (seen(key)) return { ok: true };
    return { ok: false, why: t('現在連不上收款平台，沒辦法確認通行碼。請檢查網路，或暫時關掉擋廣告的外掛再試一次；一直不行的話寫信到 sasastudio.tw@gmail.com，我們幫你處理。', 'We can’t reach the payment platform to check this pass code. Check your connection, or pause your ad blocker and try again. Still stuck? Email sasastudio.tw@gmail.com and we’ll sort it out.') };
  }
}
const msg = $('#keymsg');
async function checkKey() {
  const k = $('#key').value.trim().toUpperCase();
  if (!k) { msg.textContent = ''; return false; }
  if (!isGumroadKey(k)) { msg.className = 'msg bad'; msg.textContent = t('格式不對：通行碼是四段英數字（XXXXXXXX-XXXXXXXX-…），在 Gumroad 收據信裡。', 'Wrong format: the pass code is four groups of letters and numbers (XXXXXXXX-XXXXXXXX-…), found in your Gumroad receipt.'); return false; }
  const r = await gumroad(k, false);
  msg.className = 'msg ' + (r.ok ? 'ok' : 'bad'); msg.textContent = r.ok ? t(`通行碼可以用${r.left != null ? `（還能產生 ${r.left} 次）` : ''}。`, `Pass code OK${r.left != null ? ` (${r.left} ${r.left === 1 ? 'use' : 'uses'} left)` : ''}.`) : r.why;
  // 次數用完了，但眼前這份內容之前算過：告訴他還是拿得到連結
  if (!r.ok && r.used && isDone(full().p)) { msg.className = 'msg ok'; msg.textContent = t('這組通行碼的次數已經用完。這份內容之前產生過，按「產生氣象站連結」還是拿得到連結；要改內容請再買一份。', 'This pass code is used up. This exact station was made before, so “Create station link” still gives you its link; to change it, please buy another copy.'); }
  if (r.ok) keyOk = k; return r.ok;
}
$('#key').addEventListener('change', checkKey);

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!form.elements.n.value.trim()) { form.elements.n.focus(); return; }
  if (/〔.*?〕/s.test(msgBox.value) && bracketOk !== msgBox.value) {
    bracketOk = msgBox.value; msg.className = 'msg bad'; msg.textContent = t('祝福裡還有〔 〕沒換成你們的事，先改一下。就是要這樣的話，再按一次產生。', 'Your message still has 〔 〕 placeholders. Edit them first, or press again to keep them.');
    msgBox.focus(); msgBox.setSelectionRange(msgBox.value.indexOf('〔'), msgBox.value.indexOf('〕') + 1); return;
  }
  const k = $('#key').value.trim().toUpperCase();
  // 通行碼只留在這台裝置，不放進連結；連結放的是綁定內容的完整版標記
  const d = full();
  const btn = $('#make-link');
  // 產生連結才扣 1 次。同一份內容（一字不改）再按幾次都不會再扣，重新整理頁面、次數用完之後也一樣拿得到
  if (!isDone(d.p)) {
    if (!k) { msg.className = 'msg bad'; msg.textContent = t('還沒有通行碼：先按「用信用卡購買」，或按「試看前兩幕」看看效果。', 'No pass code yet: tap “Buy with card” first, or “Preview 2 scenes” to try it out.'); $('#unlock').scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    btn.disabled = true;
    if (keyOk !== k && !(await checkKey())) { btn.disabled = false; return; }
    const r = await gumroad(k, true);
    btn.disabled = false;
    if (!r.ok) { msg.className = 'msg bad'; msg.textContent = r.why; return; }
    markDone(d.p);
    if (r.left != null) { msg.className = 'msg ok'; msg.textContent = r.left > 0 ? t(`這次算 1 次，這組通行碼還能再產生 ${r.left} 次。`, `That used 1. ${r.left} ${r.left === 1 ? 'use' : 'uses'} left on this pass code.`) : t('這是這組通行碼的最後 1 次。這份內容之後還是拿得到連結；要改內容請再買一份。', 'That was the last use of this pass code. You can still get this station’s link again; to change it, please buy another copy.'); }
  } else { msg.className = 'msg ok'; msg.textContent = t('這份內容之前產生過，這次不扣次數。', 'This exact station was made before, so no use was counted.'); }
  const url = viewUrl(d, false);
  $('#link').value = url; $('#open').href = url;
  $('#line').href = 'https://social-plugins.line.me/lineit/share?url=' + encodeURIComponent(url);
  // 幾點傳：溫馨與搞笑是零點播報、敬長輩是早上七點播報，提早一點傳才趕得上
  $('#when').textContent = d.s === 'elder' ? t('建議生日當天早上七點前傳，打開就是七點的播報。', 'Best sent before 7 a.m. on the birthday, in time for the 7 o’clock broadcast.') : t('建議生日前一晚、零點前幾分鐘傳，剛好一起倒數。', 'Best sent a few minutes before midnight, just in time for the countdown.');
  const res = $('#result'); res.hidden = false; res.scrollIntoView({ behavior: 'smooth', block: 'center' });
});
$('#copy').addEventListener('click', async () => {
  const b = $('#copy');
  try { await navigator.clipboard.writeText($('#link').value); } catch { $('#link').select(); document.execCommand('copy'); }
  b.textContent = t('已複製', 'Copied'); setTimeout(() => { b.textContent = t('複製連結', 'Copy link'); }, 1600);
});
// ---- 手機底部試看列：填前三步時出現；頁面上那顆「試看前兩幕」快進畫面前就收起來（不可蓋住它）；打字時也收 ----
$('#bar-try').addEventListener('click', () => preview(false));
const bar = $('#buybar'), near = new Set();
let typing = false;
const barSync = () => { const on = !near.size && !typing; bar.classList.toggle('on', on); bar.inert = !on; };
if ('IntersectionObserver' in window) {
  const watch = (margin, list) => { const io = new IntersectionObserver((es) => { es.forEach((e) => (e.isIntersecting ? near.add(e.target) : near.delete(e.target))); barSync(); }, { rootMargin: margin }); list.forEach((s) => io.observe($(s))); };
  watch('-8px 0px', ['.hero']);
  watch('0px 0px 160px 0px', ['#tryrow', '#unlock', '#result', '.faq', 'body > footer']);
}
const isText = (e) => e.target.matches('textarea, select, input:not([type=radio])');
form.addEventListener('focusin', (e) => { if (isText(e)) { typing = true; barSync(); } });
form.addEventListener('focusout', () => { typing = false; barSync(); });
window.__bdayMaker = { data };
