// 印得出來：頁面操作。計算在 worker.js／engine.js。
import { SIZES } from './engine.js?v=1';
import { zip, crc32 } from './zip.js?v=1';
// Gumroad 商品：付款後自動發通行碼（license key），這裡向 Gumroad 查碼。product_id 是公開識別碼，不是金鑰
export const SHOP = { live: true, url: 'https://sasastudio.gumroad.com/l/print-ready', id: 'f4o72bTCk94EZw5LbpwT2Q==', per: 10 };
const LS = 'yindechulai';
const $ = (s) => document.querySelector(s);
const S = { img: null, name: '', hash: '', size: null, view: 'page', rep: null, out: null, seq: 0 };

const worker = new Worker(new URL('./worker.js?v=1', import.meta.url), { type: 'module' });
const wait = new Map(); let nid = 0;
worker.onmessage = ({ data }) => { const p = wait.get(data.id); wait.delete(data.id); if (p) data.err ? p[1](new Error(data.err)) : p[0](data.r); };
worker.onerror = () => { for (const p of wait.values()) p[1](new Error('worker')); wait.clear(); };
const run = (m) => new Promise((ok, no) => { m.id = ++nid; wait.set(m.id, [ok, no]); worker.postMessage(m); });

$('#size').innerHTML = SIZES.map((s) => `<option value="${s.id}">${s.name}${s.id === 'custom' ? '' : ` ${s.w}×${s.h} mm`}</option>`).join('');

// ---------- 讀圖 ----------
async function openFile(blob, name) {
  if (!/^image\/(png|jpeg|webp)$/.test(blob.type)) return alert('請選 PNG、JPG 或 WebP 圖檔。PDF 或 HEIC 請先另存成 PNG。');
  let bmp; try { bmp = await createImageBitmap(blob); } catch (e) { return alert('這張圖打不開，檔案可能壞了。請換一張，或重新下載後再試。'); }
  if (Math.min(bmp.width, bmp.height) < 100) return alert('這張圖太小了（不到 100 像素），請找原始大圖。');
  const k = Math.min(1, Math.sqrt(24e6 / (bmp.width * bmp.height))), c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, c.width, c.height);
  const d = g.getImageData(0, 0, c.width, c.height);
  S.img = { w: c.width, h: c.height }; S.name = name.replace(/\.[^.]+$/, '').slice(0, 40) || '圖';
  S.hash = crc32(new Uint8Array(await blob.arrayBuffer())).toString(16) + '-' + blob.size;
  await run({ do: 'load', img: { data: d.data, w: c.width, h: c.height } });
  // 依長寬比猜品項與方向
  const r = Math.max(c.width, c.height) / Math.min(c.width, c.height), wide = c.width >= c.height;
  if (!S.touched) $('#size').value = r < 1.12 ? 'sticker' : wide ? 'card' : 'a4';
  $('#rot').value = wide ? '0' : '1'; $('#fit').value = 'cover'; syncSize(true);
  $('#desk').hidden = false; S.view = 'page'; S.fresh = true;
  $('#desk').scrollIntoView({ block: 'start' });
  await refresh();
}
$('#file').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) openFile(f, f.name); };
const drop = $('#drop');
for (const t of ['dragenter', 'dragover']) addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('over'); });
for (const t of ['dragleave', 'drop']) addEventListener(t, (e) => { e.preventDefault(); if (t === 'drop' || !e.relatedTarget) drop.classList.remove('over'); });
addEventListener('drop', (e) => { const f = e.dataTransfer && e.dataTransfer.files[0]; if (f) openFile(f, f.name); });
addEventListener('paste', (e) => { const f = [...(e.clipboardData ? e.clipboardData.files : [])][0]; if (f) openFile(f, f.name || '貼上的圖.png'); });
document.querySelectorAll('[data-sample]').forEach((b) => { b.onclick = async () => { const f = b.dataset.sample === 'card' ? 'sample_card.webp' : 'sample_flyer.webp'; S.touched = false; const r = await fetch('art/' + f); openFile(await r.blob(), b.dataset.sample === 'card' ? '山嵐咖啡名片.webp' : '章魚燒傳單.webp'); }; });
$('#other').onclick = () => { $('#desk').hidden = true; scrollTo(0, 0); $('#file').focus(); };

// ---------- 尺寸 ----------
const num = (id, lo, hi, def) => { const v = parseFloat($(id).value); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def; };
function syncSize(resetBleed) {
  const s = SIZES.find((x) => x.id === $('#size').value); $('#custom').hidden = s.id !== 'custom'; $('#rot').parentElement.hidden = s.id === 'custom' || s.w === s.h;
  if (resetBleed) $('#bleed').value = s.bleed;
  let w = s.w, h = s.h;
  if (s.id === 'custom') { w = num('#cw', 10, 1000, 100); h = num('#ch', 10, 1000, 100); } else { const tall = $('#rot').value === '1'; if (tall !== h > w) [w, h] = [h, w]; }
  S.size = { name: s.name, w, h, bleed: num('#bleed', 0, 10, 1) };
}
$('#size').onchange = () => { S.touched = true; syncSize(true); refresh(); };
for (const id of ['#rot', '#cw', '#ch', '#bleed', '#fit']) $(id).onchange = () => { syncSize(false); refresh(); };
for (const id of ['#mode', '#colors']) $(id).onchange = () => { modeUi(); S.out = null; if (S.view === 'out') showOut(); };
const modeUi = () => { $('#colorsBox').hidden = $('#mode').value === 'photo'; };

// ---------- 檢查 ----------
async function refresh() {
  if (!S.img) return;
  const seq = ++S.seq; S.out = null; busy(true, '檢查中…');
  try {
    const r = await run({ do: 'inspect', size: S.size, fit: $('#fit').value }); if (seq !== S.seq) return;
    S.rep = r; if (S.fresh) { $('#mode').value = r.report.suggest; S.fresh = false; modeUi(); }
    report(r.report); fitSheet(); if (S.view === 'out') await showOut(); else { busy(false); paint(); }
  } catch (e) { if (seq === S.seq) { busy(false); $('#checks').innerHTML = '<li class="bad"><b>出錯</b><span>這張圖處理不了，請重新整理頁面再試，或換一張圖。</span></li>'; } }
}
const hex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
function report(r) {
  // 每一項第三段寫清楚：印刷檔會修好（does），還是要客人自己處理（todo）。修不了的不可以寫成會修好
  const s = S.size, li = [], does = (x) => `<span class="does">印刷檔會修好：${x}</span>`, todo = (x) => `<span class="todo">要你決定：${x}</span>`;
  const add = (k, t, h, d = '') => li.push(`<li class="${k}"><b>${{ ok: '沒問題', fix: '會修好', bad: '要注意' }[k]}</b><span><strong>${t}</strong>${h}${d}</span></li>`);
  const pct = Math.round(Math.max(r.cropX, r.cropY) * 100), fillMm = Math.max(r.fillX, r.fillY), dpi = Math.round(r.dpi), flat = r.suggest === 'vector';
  const keep = '<button type="button" class="link" data-keep>改成完整保留，補底色</button>';
  // 比例
  if (pct >= 1) add(pct > 12 ? 'bad' : 'fix', '比例跟成品不同', `填滿 ${s.w}×${s.h} mm 會裁掉${r.cropX > r.cropY ? '左右' : '上下'}合計約 ${pct}%。`, pct > 12 ? todo('不想裁這麼多，') + keep : does('放進正確尺寸。') + keep);
  else if (fillMm > 0.5) add('fix', '比例跟成品不同', `${r.fillX > r.fillY ? '左右' : '上下'}會多出空白。`, does(`補上底色${r.solidEdge ? '' : '。這張圖的邊緣不是單一顏色，補的底色看得出來'}。`));
  // 出血
  if (s.bleed > 0) add('fix', '沒有出血', '裁切稍微歪一點就會露白邊。', does(`每邊多 ${s.bleed} mm，做成 ${+(s.w + 2 * s.bleed).toFixed(1)}×${+(s.h + 2 * s.bleed).toFixed(1)} mm，${r.solidEdge ? '底色直接延伸' : '邊緣圖案往外延伸'}。`));
  else add('bad', '出血設成 0', '裁切有誤差時會露白邊。', todo('除非印刷廠說不用，不然請填 1 以上。'));
  // 解析度
  if (flat) add(dpi >= 300 ? 'ok' : 'fix', `解析度約 ${dpi} dpi`, dpi >= 300 ? '印這個尺寸夠清楚。' : '印刷要 300 dpi。', dpi >= 300 ? '<span class="does">印刷檔會轉成向量，放大也不會糊。</span>' : does('轉成向量就不受這個限制。原圖裡已經糊掉的小字救不回來。'));
  else add(dpi >= 250 ? 'ok' : 'bad', `解析度約 ${dpi} dpi`, dpi >= 250 ? '照片印這個尺寸夠清楚。' : dpi >= 150 ? '印刷要 300 dpi，近看會有點軟。' : '印刷要 300 dpi，近看會糊，小字特別明顯。', dpi >= 250 ? '' : todo(dpi >= 150 ? '傳單可以接受，名片不建議。照片轉檔不會變清楚。' : '請用 AI 工具輸出更大的圖，或印小一點。照片轉檔不會變清楚。'));
  // 顏色
  const off = r.shifts.filter((x) => x.d > 14).slice(0, 3);
  if (off.length) add('bad', '有些顏色印不出來', `螢幕太亮的顏色會變暗。左邊是螢幕，右邊是印出來：<span class="sw">${off.map((x) => `<span><i style="background:${hex(x.rgb)}"></i>→<i style="background:${hex(x.to)}"></i></span>`).join('')}</span>`, does('轉成 CMYK，用印得出來的最接近顏色。'));
  else add('fix', '顏色是 RGB', '印刷機用的是 CMYK。', does('轉成 CMYK，這張圖的顏色印出來差不多。'));
  // 安全線
  if (r.unsafe === null) add('fix', '圖案一路畫到邊', '', todo('對照預覽的藍色虛線，重要的字要在線內。'));
  else if (r.unsafe > 0.002) add('bad', '有東西太靠近裁切線', '藍色虛線以外的字或圖，裁切時可能被切到。', todo('確認虛線外沒有重要的字。') + ($('#fit').value === 'contain' ? '' : keep));
  else add('ok', '重要內容離裁切線夠遠', '四邊 3 mm 內都是底色。');
  $('#checks').innerHTML = li.join('');
  document.querySelectorAll('[data-keep]').forEach((b) => { b.onclick = () => { $('#fit').value = 'contain'; $('#more').open = true; syncSize(false); refresh(); }; });
  const bad = li.filter((x) => x.includes('class="bad"')).length; $('#verdict').textContent = bad ? `檢查結果：${bad} 項要你看一下，其他印刷檔會修好` : '檢查結果：可以直接做成印刷檔';
}

// ---------- 預覽 ----------
function fitSheet() {
  const s = S.size, W = s.w + 2 * s.bleed, H = s.h + 2 * s.bleed, box = $('.stage').clientWidth, maxH = Math.max(300, Math.min(innerHeight * 0.72, 720)), k = Math.min(box / W, maxH / H), el = $('#sheet');
  el.style.width = W * k + 'px'; el.style.height = H * k + 'px';
  const put = (q, m) => { const e = $(q).style; e.left = m / W * 100 + '%'; e.right = m / W * 100 + '%'; e.top = m / H * 100 + '%'; e.bottom = m / H * 100 + '%'; };
  put('#trim', s.bleed); put('#safe', s.bleed + 3); $('#safe').hidden = Math.min(s.w, s.h) < 14;
}
addEventListener('resize', () => S.rep && fitSheet());
const busy = (on, t = '處理中…') => { $('#busy').hidden = !on; $('#busy').textContent = t; };
function paint() {
  const cv = $('#cv'), g = cv.getContext('2d'), p = S.view === 'proof' ? S.rep.proof : S.rep.page;
  if (S.view === 'out' && S.outImg) { cv.width = S.outImg.width; cv.height = S.outImg.height; g.drawImage(S.outImg, 0, 0); return; }
  cv.width = p.w; cv.height = p.h; g.putImageData(new ImageData(p.data, p.w, p.h), 0, 0);
}
document.querySelectorAll('[data-view]').forEach((b) => { b.onclick = async () => {
  S.view = b.dataset.view; document.querySelectorAll('[data-view]').forEach((x) => x.setAttribute('aria-selected', x === b)); $('#zoom').hidden = S.view !== 'out';
  if (S.view === 'out') await showOut(); else if (S.rep) { busy(false); paint(); }
}; });
const svgImg = (svg) => new Promise((ok, no) => { const u = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })), i = new Image(); i.onload = () => { ok(i); setTimeout(() => URL.revokeObjectURL(u), 1000); }; i.onerror = no; i.src = u; });
function mark(g, w, h) { g.save(); g.globalAlpha = 0.2; g.fillStyle = '#14171c'; g.font = `700 ${Math.round(w / 26)}px sans-serif`; g.translate(w / 2, h / 2); g.rotate(-0.4); for (let y = -h; y < h; y += w / 5) for (let x = -w; x < w; x += w / 3.2) g.fillText('印得出來 預覽', x, y); g.restore(); }
async function output() {
  if (S.out) return S.out;
  const size = S.size, mode = $('#mode').value, opt = { size, fit: $('#fit').value, mode, colors: +$('#colors').value, clear: mode === 'vector' }, key = JSON.stringify([S.hash, opt]);
  if (S.pending && S.pending.key === key) return S.pending.p;
  const p = run({ do: 'make', opt }).then((o) => { o.key = key; o.size = size; return o; }); S.pending = { key, p };
  try { const o = await p; S.out = o; return o; } finally { if (S.pending && S.pending.key === key) S.pending = null; }
}
async function showOut() {
  busy(true, $('#mode').value === 'vector' ? '正在描成向量，約幾秒…' : '正在轉換顏色…'); const seq = S.seq;
  try {
    const o = await output(); if (seq !== S.seq || S.view !== 'out') return;
    const W = o.W, H = o.H, k = 2400 / Math.max(W, H), c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k); const g = c.getContext('2d');
    if (o.mode === 'vector') g.drawImage(await svgImg(o.proofSvg), 0, 0, c.width, c.height);
    else { const t = document.createElement('canvas'); t.width = S.rep.proof.w; t.height = S.rep.proof.h; t.getContext('2d').putImageData(new ImageData(S.rep.proof.data, t.width, t.height), 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(t, 0, 0, c.width, c.height); }
    mark(g, c.width, c.height); S.outImg = c; busy(false); paint();
  } catch (e) { if (seq === S.seq) busy(true, '這張圖太複雜，請把輸出方式改成「照片」或減少顏色數'), $('#more').open = true; }
}
$('#zoom').onclick = () => { if (!S.outImg) return; const i = new Image(); i.alt = '印刷檔放大預覽'; i.src = S.outImg.toDataURL('image/png'); $('#bigbox').replaceChildren(i); $('#big').showModal(); const x = $('#bigbox'); i.decode().then(() => { x.scrollLeft = i.width * 0.33; x.scrollTop = i.height * 0.33; }); };

// 手機先看檢查結果：細部設定收起來。電腦版放得下，直接攤開
$('#more').open = matchMedia('(min-width: 821px)').matches;

// ---------- 付款與下載 ----------
const store = () => { try { return JSON.parse(localStorage.getItem(LS)) || {}; } catch (e) { return {}; } };
const save = (o) => { try { localStorage.setItem(LS, JSON.stringify(o)); } catch (e) { /* 無痕模式 */ } };
const getLabel = () => { $('#get').textContent = store().key ? '下載印刷檔' : '下載印刷檔 NT$199'; }; getLabel();
const cleanKey = (k) => (String(k).toUpperCase().match(/[0-9A-F]{8}(?:-[0-9A-F]{8}){3}/) || [''])[0];
async function ask(key, inc) {
  const r = await fetch('https://api.gumroad.com/v2/licenses/verify', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ product_id: SHOP.id, license_key: key, increment_uses_count: String(inc) }) });
  if (r.status === 404) return { ok: false, why: '查不到這組通行碼，請確認整串都有複製到。' };
  if (!r.ok) throw new Error('gumroad ' + r.status);
  const j = await r.json(), p = j.purchase || {};
  if (!j.success) return { ok: false, why: '這組通行碼不能用。' };
  if (p.refunded || p.disputed || p.chargebacked) return { ok: false, why: '這組通行碼已經退款，不能再用。' };
  return { ok: true, uses: j.uses || 0 };
}
$('#get').onclick = () => {
  if (!S.rep) return;
  const st = store(); $('#payAsk').hidden = false; $('#payDone').hidden = true; msg(''); $('#payBuy').href = SHOP.url; $('#key').value = st.key || '';
  $('#payList').textContent = $('#mode').value === 'vector' ? 'CMYK 印刷用 PDF、SVG 向量檔、去底 SVG、給印刷廠的說明。' : 'CMYK 印刷用 PDF、給印刷廠的說明。';
  buyBtn(!st.key); $('#pay').showModal();
};
// live＝Gumroad 商品已上架；還沒上架就不要給會打不開的購買鈕
const buyBtn = (on) => { $('#payBuy').hidden = !on || !SHOP.live; $('#payFine').hidden = !SHOP.live; $('#paySoon').hidden = SHOP.live; };
const msg = (t) => { $('#payMsg').textContent = t; };
$('#useKey').onclick = async () => {
  const key = cleanKey($('#key').value), b = $('#useKey'); if (!key) return msg('請貼上完整的通行碼，四段、每段八個字。');
  b.disabled = true; msg('');
  try {
    const st = store(), mine = st.key === key ? st.done || [] : [], again = mine.includes(S.hash);
    let a = await ask(key, false); if (!a.ok) { buyBtn(true); return msg(a.why); }
    if (!again && a.uses >= SHOP.per) { buyBtn(true); return msg(`這組通行碼的 ${SHOP.per} 張已經用完了。`); }
    b.textContent = '製作中…'; const o = await output(); // 先做成功才扣次數
    if (!again) { a = await ask(key, true); if (!a.ok) return msg(a.why); mine.push(S.hash); }
    save({ key, done: mine }); getLabel(); deliver(o, Math.max(0, SHOP.per - a.uses));
  } catch (e) { msg(/gumroad|fetch/i.test(e.message) ? '現在連不上付款系統，次數沒有被扣，請稍後再試。' : '檔案沒有做成功，次數沒有被扣。請把輸出方式改成「照片」或減少顏色數再試。'); } finally { b.disabled = false; b.textContent = '用通行碼下載'; }
};
export function pack(o, name) {
  const s = o.size, f1 = (v) => String(+v.toFixed(1)), files = [{ name: '印刷檔.pdf', data: o.pdf }];
  if (o.svg) files.push({ name: '向量檔.svg', data: o.svg }); if (o.clearSvg) files.push({ name: '去底向量檔.svg', data: o.clearSvg });
  files.push({ name: '給印刷廠的說明.txt', data: `\ufeff檔案規格\r\n\r\n成品尺寸：${f1(s.w)} × ${f1(s.h)} mm\r\n檔案尺寸（含出血）：${f1(o.W)} × ${f1(o.H)} mm，每邊出血 ${s.bleed} mm\r\nPDF 已設定裁切框（TrimBox）與出血框（BleedBox），沒有另外畫裁切線\r\n色彩：CMYK，總墨量 250% 以內\r\n內容：${o.mode === 'vector' ? '全部是向量曲線，文字已轉外框，沒有使用字型' : `點陣圖 ${Math.round(o.dpi)} dpi，沒有使用字型`}\r\n${o.mode === 'vector' ? `\r\n主要顏色（C/M/Y/K）：\r\n${o.inks.slice(0, 12).map((c) => c.map((v) => Math.round(v)).join('/')).join('\r\n')}\r\n` : ''}\r\nSVG 是 RGB，給網站、招牌割字或繼續編輯用；印刷請用 PDF。\r\n送印前請對照該廠的完稿須知。檔案有問題請寄 sasastudio.tw@gmail.com\r\n` });
  return { blob: zip(files), name: `${name}_印刷檔.zip` };
}
function deliver(o, left) {
  const p = pack(o, S.name), u = URL.createObjectURL(p.blob), a = $('#again'); a.href = u; a.download = p.name; $('#payAsk').hidden = true; $('#payDone').hidden = false;
  $('#left').textContent = `這組通行碼還可以處理 ${left} 張圖。`; a.click();
}

// ---------- 工作室代做 ----------
// 接單開關在 index.html 最上面 <html data-orders>：wait＝只留信箱排隊，open＝照常詢價
const OPEN = document.documentElement.dataset.orders === 'open';
const askId = (d = new Date()) => { const z = (n) => String(n).padStart(2, '0'), A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; return `${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${[...crypto.getRandomValues(new Uint8Array(4))].map((v) => A[v % A.length]).join('')}`; };
$('#ask').onsubmit = async (e) => {
  e.preventDefault(); const m = $('#a-msg'), b = $('#a-send'), email = $('#a-email').value.trim(); m.className = 'msg';
  const { sendOrder, okEmail } = await import('../js/order_store.js?v=20261228');
  if (!okEmail(email)) { m.textContent = OPEN ? '請填能收信的信箱，我們才能回報價。' : '請填能收信的信箱，我們才能通知你。'; $('#a-email').focus(); return; }
  b.disabled = true; const id = askId();
  try { await sendOrder(id, { src: 'studio', plan: (OPEN ? '印得出來：' : '印得出來：排隊通知，') + $('#a-svc').value, email, note: OPEN ? $('#a-note').value : '' }); m.className = 'msg good'; m.textContent = OPEN ? `收到了，編號 ${id}。一個工作天內回信給你。` : '記下來了。可以接的時候會寄信通知你。'; e.target.reset(); } catch (x) { m.textContent = '沒有送出去，請直接寄信到 sasastudio.tw@gmail.com。'; }
  b.disabled = false;
};
window.__print = { S, output, pack }; // 自動試玩用
