// 生日氣象台製作頁：填資料 → 試看前兩幕 → 貼 Gumroad 通行碼 → 產生完整連結。
import { COUNTIES, SCRIPTS, encode, clean, isGumroadKey, GUMROAD } from './lib.js?v=20261221a';

const $ = (s) => document.querySelector(s);
const form = $('#form');
$('#county').innerHTML = COUNTIES.map(([c, n]) => `<option value="${c}">${n}</option>`).join('');
$('#scripts').innerHTML = SCRIPTS.map((s, i) => `<label class="${s.open ? '' : 'off'}"><input type="radio" name="s" value="${s.id}" ${i === 0 ? 'checked' : ''} ${s.open ? '' : 'disabled'}>${s.name}${s.open ? '' : '<small>製作中</small>'}</label>`).join('');

const KEY = 'sasa-bday-draft-v1';
function data() { const f = new FormData(form); return clean(Object.fromEntries(f.entries())); }
// 草稿存在本機（重新整理不會不見）
try { const d = JSON.parse(localStorage.getItem(KEY) || 'null'); if (d) for (const [k, v] of Object.entries(d)) if (form.elements[k] && k !== 's') form.elements[k].value = v; } catch {}
form.addEventListener('input', () => { try { const d = Object.fromEntries(new FormData(form).entries()); localStorage.setItem(KEY, JSON.stringify(d)); } catch {} keyOk = ''; });

const viewUrl = (d, preview) => new URL(`view.html${preview ? '?preview' : ''}#d=${encode(d)}`, location.href).href;
const pv = $('#pv');
function preview(open) {
  const u = viewUrl({ ...data(), k: '' }, true);
  if (open || getComputedStyle($('.side')).display === 'none') window.open(u, '_blank', 'noopener');
  else pv.src = u + '&r=' + Date.now();
}
$('#preview').addEventListener('click', () => preview(false));
let t = 0; form.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { if (getComputedStyle($('.side')).display !== 'none') pv.src = viewUrl({ ...data(), k: '' }, true).replace('?preview', '?preview&mute'); }, 900); });
pv.src = viewUrl({ ...data(), k: '' }, true).replace('?preview', '?preview&mute');

// ---- Gumroad 通行碼：先查（不計次），產生連結時才計次；網路不通就放行 ----
let keyOk = '';
async function gumroad(key, inc) {
  if (!GUMROAD.product_id) return { ok: true };
  try {
    const r = await fetch('https://api.gumroad.com/v2/licenses/verify', { method: 'POST', body: new URLSearchParams({ product_id: GUMROAD.product_id, license_key: key, increment_uses_count: inc ? 'true' : 'false' }) });
    const j = await r.json();
    if (!j.success) return { ok: false, why: '找不到這個通行碼，請確認有完整貼上（四段英數字）。' };
    const pu = j.purchase || {};
    if (pu.refunded || pu.chargebacked || pu.disputed) return { ok: false, why: '這個通行碼已經退款，不能使用。' };
    const cap = GUMROAD.usesPerCopy * Math.max(1, pu.quantity || 1), uses = j.uses || 0;
    if (uses > cap || (!inc && uses >= cap)) return { ok: false, why: `這個通行碼的 ${cap} 次已經用完了。再開一座要再買一份。` };
    return { ok: true, left: cap - uses };
  } catch { return { ok: true }; }
}
const msg = $('#keymsg');
async function checkKey() {
  const k = $('#key').value.trim().toUpperCase();
  if (!k) { msg.textContent = ''; return false; }
  if (!isGumroadKey(k)) { msg.className = 'msg bad'; msg.textContent = '格式不對：通行碼是四段英數字（XXXXXXXX-XXXXXXXX-…），在 Gumroad 收據信裡。'; return false; }
  const r = await gumroad(k, false);
  msg.className = 'msg ' + (r.ok ? 'ok' : 'bad'); msg.textContent = r.ok ? `通行碼可以用${r.left != null ? `（還能產生 ${r.left} 次）` : ''}。` : r.why;
  if (r.ok) keyOk = k; return r.ok;
}
$('#key').addEventListener('change', checkKey);

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!form.elements.n.value.trim()) { form.elements.n.focus(); return; }
  const k = $('#key').value.trim().toUpperCase();
  if (!k) { msg.className = 'msg bad'; msg.textContent = '還沒有通行碼：先按「用信用卡購買」，或按「試看前兩幕」看看效果。'; $('#unlock').scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
  const btn = $('#make-link'); btn.disabled = true;
  if (keyOk !== k && !(await checkKey())) { btn.disabled = false; return; }
  const r = await gumroad(k, true); btn.disabled = false;
  if (!r.ok) { msg.className = 'msg bad'; msg.textContent = r.why; return; }
  const url = viewUrl({ ...data(), k }, false);
  $('#link').value = url; $('#open').href = url;
  $('#line').href = 'https://social-plugins.line.me/lineit/share?url=' + encodeURIComponent(url);
  const res = $('#result'); res.hidden = false; res.scrollIntoView({ behavior: 'smooth', block: 'center' });
});
$('#copy').addEventListener('click', async () => {
  const b = $('#copy');
  try { await navigator.clipboard.writeText($('#link').value); } catch { $('#link').select(); document.execCommand('copy'); }
  b.textContent = '已複製'; setTimeout(() => { b.textContent = '複製連結'; }, 1600);
});
window.__bdayMaker = { data };
