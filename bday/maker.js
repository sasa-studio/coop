// 生日氣象台製作頁：填資料 → 試看前兩幕 → 貼 Gumroad 通行碼 → 產生完整連結。
import { COUNTIES, SCRIPTS, encode, clean, stamp, isGumroadKey, GUMROAD, t, isEN } from './lib.js?v=20261222c';

const $ = (s) => document.querySelector(s);
const form = $('#form');
$('#county').innerHTML = COUNTIES.map(([c, n, e]) => `<option value="${c}">${isEN() ? e : n}</option>`).join('');
$('#scripts').innerHTML = SCRIPTS.map((s, i) => `<label class="${s.open ? '' : 'off'}"><input type="radio" name="s" value="${s.id}" ${i === 0 ? 'checked' : ''} ${s.open ? '' : 'disabled'}>${t(s.name, s.en)}${s.open ? '' : `<small>${t('製作中', 'Coming soon')}</small>`}</label>`).join('');

const KEY = 'sasa-bday-draft-v1';
function data() { const f = new FormData(form); return clean(Object.fromEntries(f.entries())); }
// 草稿存在本機（重新整理不會不見）
try { const d = JSON.parse(localStorage.getItem(KEY) || 'null'); if (d) for (const [k, v] of Object.entries(d)) if (form.elements[k]) form.elements[k].value = v; } catch {}
// 改了內容，舊連結就不是眼前這份了：把「做好了」那一塊收起來，免得改完字又複製到舊連結
form.addEventListener('input', () => { try { const d = Object.fromEntries(new FormData(form).entries()); localStorage.setItem(KEY, JSON.stringify(d)); } catch {} keyOk = ''; $('#result').hidden = true; });

// 英文版做的連結帶 ?lang=en（收禮的人自己切過語言就照他的）
const viewUrl = (d, preview, mute) => { const q = [preview && 'preview', mute && 'mute', isEN() && 'lang=en'].filter(Boolean).join('&'); return new URL(`view.html${q ? '?' + q : ''}#d=${encode(d)}`, location.href).href; };
const pv = $('#pv');
function preview(open) {
  const u = viewUrl({ ...data(), k: '' }, true);
  if (open || getComputedStyle($('.side')).display === 'none') window.open(u, '_blank', 'noopener');
  else pv.src = u.replace('#d=', (u.includes('?') ? '&' : '?') + 'r=' + Date.now() + '#d=');
}
$('#preview').addEventListener('click', () => preview(false));
let deb = 0; form.addEventListener('input', () => { clearTimeout(deb); deb = setTimeout(() => { if (getComputedStyle($('.side')).display !== 'none') pv.src = viewUrl({ ...data(), k: '' }, true, true); }, 900); });
pv.src = viewUrl({ ...data(), k: '' }, true, true);

// ---- Gumroad 通行碼：先查（不計次），產生連結時才計次 ----
// 這個碼在這台裝置確認成功過，之後遇到網路不通才放行；從沒確認過的碼一定要連得上才算數
// （連結不再帶碼給觀看頁複查，製作頁這關不能靠「斷網」矇混過去）。
const SEEN = 'sasa-bday-key-ok';
const seen = (key) => { try { return localStorage.getItem(SEEN) === key; } catch { return false; } };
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
    try { localStorage.setItem(SEEN, key); } catch { /* 無痕模式 */ }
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
  const res = $('#result'); res.hidden = false; res.scrollIntoView({ behavior: 'smooth', block: 'center' });
});
$('#copy').addEventListener('click', async () => {
  const b = $('#copy');
  try { await navigator.clipboard.writeText($('#link').value); } catch { $('#link').select(); document.execCommand('copy'); }
  b.textContent = t('已複製', 'Copied'); setTimeout(() => { b.textContent = t('複製連結', 'Copy link'); }, 1600);
});
window.__bdayMaker = { data };
