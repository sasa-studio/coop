// 沙沙小店營業公告包（試作）：店家輸入店名 → 產出 1080×1920 限時動態公告圖。
// 全部在瀏覽器用 canvas 畫，不上傳任何資料。主題與台詞放在 THEMES 資料表，之後擴充只改資料。
'use strict';

const W = 1080, H = 1920;
const LINE = '#3a2a1e', PAPER = '#fffaf0';

// {item}＝招牌品項、{machine}＝店裡的機器，依店型替換
const KINDS = {
  bakery: { item: '麵包', machine: '烤箱', unit: '顆' },
  cafe: { item: '咖啡', machine: '咖啡機', unit: '杯' },
  dessert: { item: '蛋糕', machine: '烤箱', unit: '個' },
};
// 台詞由 ChatGPT（品牌創意與產品總監）撰寫、Claude 驗收；每句 ≤14 字、沙沙口吻。
// plan：season＝創始店家包（NT$499，6 款）就有，year＝完整版（NT$990，12 款）才有
const THEMES = [
  { key: 'fresh', title: '剛出爐', line: '{item}還燙，沙沙先退三步。', plain: '{item}剛出爐，趁熱來。', face: 'wow', bg: 'warm', plan: 'season' },
  { key: 'soldout', title: '今日完售', line: '最後一{unit}也跟人回家了。', plain: '今天的份都賣完了，謝謝大家。', face: 'congrats', bg: 'dusk', plan: 'season', altSub: '明天請早' },
  { key: 'preorder', title: '開始預訂', line: '沙沙的那份也要排隊。', plain: '即日起開放預訂，歡迎留言。', face: 'ok', bg: 'mint', plan: 'season' },
  { key: 'closed', title: '明日店休', line: '{machine}放假，沙沙補眠。', plain: '明天休息一天，後天見。', face: 'sleep', bg: 'night', plan: 'season', altSub: '後天照常營業' },
  { key: 'rain', title: '雨天照常營業', line: '你撐傘，我顧{item}。', plain: '下雨也開門，路上小心。', face: 'tea', bg: 'rain', plan: 'season' },
  { key: 'full', title: '預訂已額滿', line: '小本本真的寫滿了。', plain: '本期預訂已滿，下次請早。', face: 'think', bg: 'pink', plan: 'season' },
  { key: 'dayoff', title: '今日公休', line: '今天店休，沙浴照常。', plain: '今天休息，明天見。', face: 'great', bg: 'mint', plan: 'year', altSub: '明天照常營業' },
  { key: 'new', title: '新品上市', line: '沙沙說好只吃一口的。', plain: '新口味上架，歡迎來試。', face: 'hungry', bg: 'warm', plan: 'year' },
  { key: 'limited', title: '今日限量', line: '沙沙也只敢拿一個。', plain: '數量不多，售完為止。', face: 'hero', bg: 'pink', plan: 'year' },
  { key: 'typhoon', title: '颱風停業', line: '今天先別跑一趟，平安最重要。', plain: '請大家注意安全，平安最重要。', face: 'bye', bg: 'rain', plan: 'year', altSub: '復業時間另行公告' },
  { key: 'queue', title: '排隊中', line: '久等了，沙沙陪你等。', plain: '人比較多，謝謝耐心等候。', face: 'hi', bg: 'warm', plan: 'year' },
  { key: 'thanks', title: '感謝光臨', line: '謝謝你來，尾巴還在搖。', plain: '謝謝你今天來。', face: 'love', bg: 'pink', plan: 'year' },
];
const BGS = {
  warm: ['#ffe6b0', '#ffc977'], dusk: ['#ffd1a8', '#f59f86'], mint: ['#dff5e8', '#9ad8b4'],
  night: ['#4d5c96', '#2d3a6a'], rain: ['#cfdbe4', '#8fa6b8'], pink: ['#ffe1e8', '#f7a8b8'],
};
const ACCENTS = ['#ffd66b', '#f7a8b8', '#9ad8b4', '#8ec5e8', '#d9a066'];
// 給客人看的顏色名字（畫面上不顯示色碼）
const ACCENT_NAMES = { '#ffd66b': '奶油黃', '#f7a8b8': '櫻花粉', '#9ad8b4': '薄荷綠', '#8ec5e8': '天空藍', '#d9a066': '焦糖棕' };

const FIRST = 6; // 先顯示幾款（創始店家包那 6 款），按「看全部」再展開
const $ = (s) => document.querySelector(s);
const state = { kind: 'bakery', accent: ACCENTS[0], style: 'sasa' };
const STYLE_NAMES = { sasa: '沙沙插畫', kraft: '牛皮紙手繪', cream: '米白簡約' };
const faces = {};
const loadImg = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

// Gemini 畫的背景圖：依主題對應場景（店內櫃台／雨天門口／夜晚打烊／店休門口），
// 先找 bg/<場景>_<店型>.webp，再找 bg/<場景>.webp，都沒有就用程式畫的簡潔背景
const SCENE = { rain: 'rain', typhoon: 'rain', closed: 'night', dayoff: 'dayoff' };
// bg/ 裡現有的圖。只去抓清單上有的，不然每換一次店型就會白抓好幾張不存在的圖（新增背景圖時要一起加進來）
const BG_FILES = new Set(['dayoff', 'night', 'rain', 'shop_bakery', 'shop_cafe', 'shop_dessert']);
const bgCache = {};
async function getBg(theme, kind) {
  const scene = SCENE[theme.key] || 'shop';
  const k = `${scene}_${kind}`;
  if (!(k in bgCache)) { const name = [k, scene].find((n) => BG_FILES.has(n)); bgCache[k] = name ? await loadImg(`bg/${name}.webp?v=2`) : null; }
  return bgCache[k];
}

function roundRect(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }
function stickerText(c, text, x, y, size, fill, { stroke = LINE, white = true, align = 'center', weight = 900 } = {}) {
  c.font = `${weight} ${size}px "PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif`;
  c.textAlign = align; c.textBaseline = 'middle'; c.lineJoin = 'round';
  if (white) {
    c.lineWidth = size * 0.42; c.strokeStyle = '#fff'; c.strokeText(text, x, y);
    c.lineWidth = size * 0.24; c.strokeStyle = stroke; c.strokeText(text, x, y);
  }
  c.fillStyle = fill; c.fillText(text, x, y);
}
// 字太長就縮小，確保不超出畫面
function fitSize(c, text, max, base) {
  let s = base;
  c.font = `900 ${s}px "PingFang TC","Noto Sans TC",sans-serif`;
  while (c.measureText(text).width > max && s > 30) { s -= 4; c.font = `900 ${s}px "PingFang TC","Noto Sans TC",sans-serif`; }
  return s;
}

function drawFallbackBg(c, theme, accent) {
  const [a, b] = BGS[theme.bg];
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, a); g.addColorStop(1, b);
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  // 遮雨棚條紋
  const stripe = 90;
  for (let i = 0; i < W / stripe + 1; i++) {
    c.fillStyle = i % 2 ? PAPER : accent;
    c.beginPath(); c.moveTo(i * stripe, 0); c.lineTo(i * stripe + stripe, 0); c.lineTo(i * stripe + stripe, 150);
    c.quadraticCurveTo(i * stripe + stripe / 2, 200, i * stripe, 150); c.closePath(); c.fill();
    c.lineWidth = 8; c.strokeStyle = LINE; c.stroke();
  }
  // 雨／星星點綴
  if (theme.bg === 'rain') {
    c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 6; c.lineCap = 'round';
    for (let i = 0; i < 46; i++) { const x = (i * 137) % W, y = 260 + ((i * 263) % 1100); c.beginPath(); c.moveTo(x, y); c.lineTo(x - 14, y + 46); c.stroke(); }
  }
  if (theme.bg === 'night') {
    c.fillStyle = '#fff3c4';
    for (let i = 0; i < 28; i++) { const x = (i * 211) % W, y = 260 + ((i * 97) % 700); c.beginPath(); c.arc(x, y, 5 + (i % 3) * 2, 0, Math.PI * 2); c.fill(); }
  }
  // 櫃台
  c.fillStyle = '#d9a066'; roundRect(c, -20, H - 420, W + 40, 460, 0); c.fill();
  c.lineWidth = 10; c.strokeStyle = LINE; c.beginPath(); c.moveTo(0, H - 420); c.lineTo(W, H - 420); c.stroke();
  c.fillStyle = 'rgba(185,122,62,.55)'; c.fillRect(0, H - 400, W, 18);
}

// 不放角色的成熟風格（Gemini 畫的紙材背景＋排版），給不想用卡通角色的店家
const PAPER_INK = { kraft: '#3b2a1d', cream: '#4a3b30' };
const SANS = '"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif';
function spaced(c, text, x, y, size, color, weight, gap) {
  c.font = `${weight} ${size}px ${SANS}`; c.fillStyle = color; c.textAlign = 'center'; c.textBaseline = 'middle';
  if ('letterSpacing' in c) { c.letterSpacing = `${gap}px`; c.fillText(text, x + gap / 2, y); c.letterSpacing = '0px'; } else c.fillText(text, x, y);
}
function fitPlain(c, text, max, base, weight, gap) {
  let s = base;
  const w = () => { c.font = `${weight} ${s}px ${SANS}`; return c.measureText(text).width + gap * text.length; };
  while (w() > max && s > 28) s -= 4;
  return s;
}
async function renderPaper(c, theme, fill, o) {
  const bg = await loadPaper(o.style), ink = PAPER_INK[o.style];
  if (bg) c.drawImage(bg, 0, 0, W, H); else { c.fillStyle = o.style === 'kraft' ? '#c9a27a' : '#f6f1e6'; c.fillRect(0, 0, W, H); }
  const name = o.name || '你的店名';
  let sub = o.sub;
  if (theme.altSub && /開門|營業|開店/.test(sub)) sub = theme.altSub;
  // 店名：小字加寬字距，兩側細線
  const ns = fitPlain(c, name, W - 420, 46, 700, 10);
  spaced(c, name, W / 2, 650, ns, ink, 700, 10);
  c.font = `700 ${ns}px ${SANS}`; const half = (c.measureText(name).width + name.length * 10) / 2 + 40;
  c.strokeStyle = ink; c.lineWidth = 3; c.beginPath(); c.moveTo(W / 2 - half - 90, 650); c.lineTo(W / 2 - half, 650); c.moveTo(W / 2 + half, 650); c.lineTo(W / 2 + half + 90, 650); c.stroke();
  // 大標題
  const ts = fitPlain(c, theme.title, W - 260, 150, 900, 8);
  spaced(c, theme.title, W / 2, 960, ts, ink, 900, 8);
  // 主色短線當重點色
  c.fillStyle = o.accent; roundRect(c, W / 2 - 70, 1090, 140, 14, 7); c.fill();
  if (sub) { const ss = fitPlain(c, sub, W - 300, 50, 700, 4); spaced(c, sub, W / 2, 1200, ss, ink, 700, 4); }
  const line = fill(theme.plain), ls = fitPlain(c, line, W - 320, 42, 500, 2);
  c.save(); c.globalAlpha = 0.78; spaced(c, line, W / 2, 1340, ls, ink, 500, 2); c.restore();
  c.save(); c.globalAlpha = 0.5; spaced(c, '試用', W / 2, H - 330, 44, ink, 700, 6); c.restore();
}
const paperCache = {};
async function loadPaper(style) {
  if (!(style in paperCache)) paperCache[style] = await loadImg(`bg/paper_${style}.webp`);
  return paperCache[style];
}

// 試做區現在的設定。訂單預覽會傳自己那一份，其他地方都用這份
const current = () => ({ name: $('#shop-name').value.trim(), sub: $('#shop-sub').value.trim(), kind: state.kind, style: state.style, accent: state.accent });
async function render(canvas, theme, o = current()) {
  const c = canvas.getContext('2d');
  c.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0); // 座標一律用 1080×1920，縮圖只是畫布比較小
  const kind = KINDS[o.kind];
  const fill = (s) => s.replaceAll('{item}', kind.item).replaceAll('{machine}', kind.machine).replaceAll('{unit}', kind.unit);
  if (o.style !== 'sasa') return renderPaper(c, theme, fill, o);
  const bg = await getBg(theme, o.kind);
  if (bg) {
    c.drawImage(bg, 0, 0, W, H);
    // 有背景圖時主色看不出來（GPT 店家稽查 P1）：外框與店名牌改用主色，換色一眼就看得到
    c.fillStyle = o.accent; c.beginPath(); c.rect(0, 0, W, H); c.roundRect(34, 34, W - 68, H - 68, 36); c.fill('evenodd'); // 整圈填滿，四個角才不會露出背景
    c.lineWidth = 8; c.strokeStyle = LINE; roundRect(c, 34, 34, W - 68, H - 68, 36); c.stroke();
  } else drawFallbackBg(c, theme, o.accent);

  const name = o.name || '你的店名';
  let sub = o.sub;
  // 店休、完售這類公告不能印「今日開門／營業」，自動換成合適的小字（GPT 店家稽查 P0）
  if (theme.altSub && /開門|營業|開店/.test(sub)) sub = theme.altSub;
  // 店名牌
  c.font = '900 54px "PingFang TC","Noto Sans TC",sans-serif';
  const nw = Math.min(W - 160, c.measureText(name).width + 110);
  c.fillStyle = o.accent; c.lineWidth = 10; c.strokeStyle = LINE; roundRect(c, (W - nw) / 2, 250, nw, 100, 50); c.fill(); c.stroke();
  const ns = fitSize(c, name, nw - 70, 54);
  stickerText(c, name, W / 2, 302, ns, LINE, { white: false, weight: 900 }); // 店名用實心字
  // 大標題
  const title = theme.title, ts = fitSize(c, title, W - 140, 190);
  stickerText(c, title, W / 2, 520, ts, theme.bg === 'night' ? '#ffd66b' : PAPER);
  // 小字
  if (sub) {
    const ss = fitSize(c, sub, W - 200, 52);
    c.fillStyle = 'rgba(255,250,240,.92)'; c.font = `900 ${ss}px sans-serif`;
    const sw = c.measureText(sub).width + 70;
    roundRect(c, (W - sw) / 2, 660, sw, 88, 44); c.fill(); c.lineWidth = 7; c.strokeStyle = LINE; c.stroke();
    stickerText(c, sub, W / 2, 706, ss, LINE, { white: false, weight: 800 });
  }
  // 對話框
  const line = fill(theme.line), ls = fitSize(c, line, W - 260, 64);
  const by = 900, bw = Math.min(W - 140, c.measureText(line).width + 120), bh = 150;
  c.fillStyle = '#fff'; c.lineWidth = 10; c.strokeStyle = LINE;
  roundRect(c, (W - bw) / 2, by, bw, bh, 60); c.fill(); c.stroke();
  c.beginPath(); c.moveTo(W / 2 - 34, by + bh - 4); c.lineTo(W / 2, by + bh + 50); c.lineTo(W / 2 + 34, by + bh - 4); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = '#fff'; c.fillRect(W / 2 - 30, by + bh - 12, 60, 12);
  stickerText(c, line, W / 2, by + bh / 2 + 2, ls, LINE, { white: false, weight: 900 });
  // 沙沙
  const img = faces[theme.face];
  if (img) c.drawImage(img, (W - 760) / 2, H - 840, 760, 760);
  // 試用浮水印
  c.save(); c.globalAlpha = 0.55; stickerText(c, '試用', W - 120, H - 70, 52, '#fff', { white: false }); c.restore();
}

// 下載：另外開一張原尺寸畫布、用「現在的」店名重畫，避免檔名是新店名、圖裡還是舊店名（GPT 店家稽查 P0）
async function download(t) {
  const name = $('#shop-name').value.trim();
  if (!name) { if (viewer.open) viewer.close(); $('#shop-name').focus(); flash('先填店名，圖上才不會印「你的店名」'); return; }
  const full = document.createElement('canvas'); full.width = W; full.height = H; await render(full, t);
  full.toBlob((blob) => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = `${name}_${t.title}.png`; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }, 'image/png');
}
function buildCards() {
  const grid = $('#grid'); grid.innerHTML = '';
  THEMES.forEach((t, i) => {
    const card = document.createElement('div'); card.className = 'card';
    const open = document.createElement('button'); open.type = 'button'; open.className = 'thumb'; open.setAttribute('aria-label', `放大看「${t.title}」`);
    const cv = document.createElement('canvas'); cv.width = W / 2; cv.height = H / 2; // 縮圖半尺寸就夠清楚，手機也比較省記憶體
    open.append(cv); open.addEventListener('click', () => openViewer(i));
    const meta = document.createElement('div'); meta.className = 'meta';
    const b = document.createElement('b'); b.textContent = t.title;
    const tag = document.createElement('span'); tag.className = `tag ${t.plan}`; tag.textContent = t.plan === 'year' ? '完整版' : '創始包';
    const dl = document.createElement('button'); dl.type = 'button'; dl.className = 'btn'; dl.textContent = '下載'; dl.setAttribute('aria-label', `下載「${t.title}」試用圖`);
    dl.addEventListener('click', () => download(t));
    meta.append(b, tag, dl); card.append(open, meta); grid.appendChild(card);
    t.canvas = cv;
  });
}
// 放大看：上一張、下一張只在畫面上看得到的那幾款之間換
const viewer = $('#viewer'); let at = 0;
const shownThemes = () => ($('#grid').classList.contains('collapsed') ? THEMES.slice(0, FIRST) : THEMES);
function showInViewer(i) {
  const list = shownThemes(); at = (i + list.length) % list.length; const t = list[at];
  $('#v-title').textContent = t.title; $('#v-plan').textContent = t.plan === 'year' ? '完整版才有' : '兩個方案都有'; $('#v-count').textContent = `${at + 1}／${list.length}`;
  render($('#v-canvas'), t);
}
function openViewer(i) { showInViewer(i); viewer.showModal(); }
$('#v-prev').addEventListener('click', () => showInViewer(at - 1));
$('#v-next').addEventListener('click', () => showInViewer(at + 1));
$('#v-dl').addEventListener('click', () => download(shownThemes()[at]));
$('#v-close').addEventListener('click', () => viewer.close());
viewer.addEventListener('click', (e) => { if (e.target === viewer) viewer.close(); }); // 點旁邊的暗處也能關
viewer.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') showInViewer(at - 1); if (e.key === 'ArrowRight') showInViewer(at + 1); });
let timer = 0;
// 畫面上方的小提示（不用 alert，避免擋住操作）
function flash(msg) {
  let el = $('#flash');
  if (!el) { el = document.createElement('div'); el.id = 'flash'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  el.textContent = msg; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  clearTimeout(flash.t); flash.t = setTimeout(() => el.classList.remove('show'), 2600);
}
const renderAll = () => { clearTimeout(timer); timer = setTimeout(() => { shownThemes().forEach((t) => render(t.canvas, t)); drawOrderPreview(); }, 120); };

async function init() {
  await Promise.all([...new Set(THEMES.map((t) => t.face))].map(async (f) => { faces[f] = await loadImg(`art/sasa_${f}.webp?v=2`); }));
  const sw = $('#swatches');
  ACCENTS.forEach((col, i) => {
    const b = document.createElement('button'); b.style.background = col; b.setAttribute('aria-label', `主色：${ACCENT_NAMES[col]}`); b.title = ACCENT_NAMES[col];
    if (i === 0) b.classList.add('on');
    b.addEventListener('click', () => { state.accent = col; [...sw.children].forEach((x) => x.classList.toggle('on', x === b)); renderAll(); });
    sw.appendChild(b);
  });
  document.querySelectorAll('#kind button').forEach((b) => b.addEventListener('click', () => {
    state.kind = b.dataset.k; document.querySelectorAll('#kind button').forEach((x) => x.classList.toggle('on', x === b)); renderAll();
  }));
  document.querySelectorAll('#style button').forEach((b) => b.addEventListener('click', () => {
    state.style = b.dataset.s; document.querySelectorAll('#style button').forEach((x) => x.classList.toggle('on', x === b)); renderAll();
  }));
  $('#shop-name').addEventListener('input', renderAll); $('#shop-sub').addEventListener('input', renderAll);
  buildCards(); await document.fonts.ready; renderAll();
}
init();

// 下單：資料直接存進 Firebase（js/order_store.js），不用開 email App；失敗才退回 email。
// 訂單編號＝日期＋4 碼，方便回信對帳。
const KIND_NAMES = { bakery: '麵包店', cafe: '咖啡廳', dessert: '甜點店' };
function buildOrderMail(o) {
  const subject = `【公告包訂單 ${o.id}】${o.plan}｜${o.shop}`;
  const body = [
    `訂單編號：${o.id}`, `方案：${o.plan}`, `店名：${o.shop}`, `小字：${o.sub || '（無）'}`,
    `店型：${o.store}`, `風格：${o.style}`, `主色：${ACCENT_NAMES[o.accent] || ''}（${o.accent}）`, `回覆信箱：${o.email}`, `想說的話：${o.note || '（無）'}`,
    '已勾選：了解客製數位內容寄出後不適用七天解除權，寄出前可全額取消。',
  ].join('\n');
  return `mailto:sasastudio.tw@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
function orderId(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let r = '';
  for (let i = 0; i < 4; i++) r += A[Math.floor(Math.random() * A.length)];
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${r}`;
}
const okEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v).trim());

// 試做區 → 訂單欄位：客人沒在訂單區自己改過，就跟著試做區同步（GPT 稽查 P0-02）
const edited = new Set();
function syncOrder() {
  if (!$('#order')) return;
  if (!edited.has('o-shop')) $('#o-shop').value = $('#shop-name').value.trim();
  if (!edited.has('o-sub')) $('#o-sub').value = $('#shop-sub').value.trim();
  if (!edited.has('o-kind')) $('#o-kind').value = KIND_NAMES[state.kind] || '麵包店';
  if (!edited.has('o-style')) $('#o-style').value = STYLE_NAMES[state.style];
  $('#o-accent').style.background = state.accent; $('#o-accent-txt').textContent = ACCENT_NAMES[state.accent] || '';
  syncSummary();
}
// 送出前給客人核對一次：文字摘要＋用訂單欄位畫的縮圖
const keyOf = (names, v, fallback) => Object.keys(names).find((k) => names[k] === v) || fallback;
function syncSummary() {
  if (!$('#s-plan')) return; // 已經送出，表單換成完成畫面了
  $('#s-plan').textContent = $('#o-plan').value;
  $('#s-shop').textContent = $('#o-shop').value.trim() || '還沒填';
  $('#s-sub').textContent = $('#o-sub').value.trim() || '不放小字';
  $('#s-look').textContent = `${$('#o-kind').value}、${$('#o-style').value}、${ACCENT_NAMES[state.accent]}`;
  drawOrderPreview();
}
function drawOrderPreview() {
  const cv = $('#s-canvas'); if (!cv || !faces[THEMES[0].face]) return; // 圖還沒載完，載完會再畫一次
  render(cv, THEMES[0], { name: $('#o-shop').value.trim(), sub: $('#o-sub').value.trim(), kind: keyOf(KIND_NAMES, $('#o-kind').value, state.kind), style: keyOf(STYLE_NAMES, $('#o-style').value, state.style), accent: state.accent });
}
const orderForm = $('#order');
if (orderForm) {
  ['o-shop', 'o-sub', 'o-kind', 'o-style'].forEach((id) => $('#' + id).addEventListener('input', () => edited.add(id)));
  ['#shop-name', '#shop-sub'].forEach((q) => $(q).addEventListener('input', syncOrder));
  document.addEventListener('click', (e) => { if (e.target.closest('#kind button, #style button, #swatches button')) setTimeout(syncOrder, 0); });
  document.querySelectorAll('[data-buy]').forEach((b) => b.addEventListener('click', () => {
    $('#o-plan').value = b.dataset.buy; syncOrder();
    orderForm.scrollIntoView({ behavior: 'smooth', block: 'start' }); setTimeout(() => $('#o-email')?.focus({ preventScroll: true }), 600);
  }));
  orderForm.addEventListener('input', () => { if ($('#o-msg')) $('#o-msg').textContent = ''; syncSummary(); });
  let sending = false;
  orderForm.addEventListener('submit', async (e) => {
    e.preventDefault(); if (sending) return;
    const msg = $('#o-msg'); const shop = $('#o-shop').value.trim(); const email = $('#o-email').value.trim();
    if (!shop) { msg.textContent = '店名還沒填喔。'; $('#o-shop').focus(); return; }
    if (!okEmail(email)) { msg.textContent = '信箱好像不太對，我們要用它回覆你。'; $('#o-email').focus(); return; }
    if (!$('#o-agree').checked) { msg.textContent = '請先勾選同意事項。'; return; }
    const o = { id: orderId(), plan: $('#o-plan').value, shop, sub: $('#o-sub').value.trim(), store: $('#o-kind').value, style: $('#o-style').value,
      accent: state.accent, email, note: $('#o-note').value.trim() };
    sending = true; const btn = $('#o-send'); btn.disabled = true; btn.textContent = '送出中…';
    try {
      const { sendOrder } = await import('../js/order_store.js');
      await sendOrder(o.id, { src: 'shop', plan: o.plan, shop: o.shop, sub: o.sub, store: `${o.store}／${o.style}`, accent: o.accent, email: o.email, note: o.note });
      orderForm.innerHTML = `<h3>收到了！訂單編號 ${o.id}</h3><p>我們會在一個工作天內寄信到 <b></b>，告訴你付款方式。現在不用付款。</p><p class="hint">沒收到信的話，看一下垃圾信件匣，或寫信到 sasastudio.tw@gmail.com 並附上訂單編號。</p>`;
      orderForm.querySelector('b').textContent = o.email;
      const bought = document.createElement('p'); bought.className = 'hint'; bought.textContent = `${o.plan}｜${o.shop}｜${o.sub || '不放小字'}｜${o.store}、${o.style}、${ACCENT_NAMES[o.accent]}`;
      const { addPayButton } = await import('../js/pay_links.js?v=1').catch(() => ({}));
      if (addPayButton && addPayButton(orderForm, o.plan, o.id)) orderForm.querySelector('p').textContent = `可以直接在下面付款；付款確認後 3 個工作天內把圖檔寄到 ${o.email}。`;
      const { addCopyId } = await import('./copy_id.js?v=1').catch(() => ({}));
      if (addCopyId) addCopyId(orderForm, o.id);
      orderForm.append(bought);
      orderForm.scrollIntoView({ block: 'start' }); // 表單變短了，不捲回來會看不到付款按鈕
    } catch (err) {
      // 網路或額度出問題：資料留著，改用 email 寄
      msg.textContent = '網路有點問題，改用 email 寄出（內容已幫你填好）。';
      btn.disabled = false; btn.textContent = '送出訂單'; sending = false;
      location.href = buildOrderMail(o);
    }
  });
  syncOrder();
}
// 先顯示 6 款，按「看全部」再展開（GPT 稽查 P0-03）
const more = $('#more');
if (more) {
  const grid = $('#grid');
  more.addEventListener('click', () => { grid.classList.remove('collapsed'); more.remove(); renderAll(); });
}
window.__shop = { THEMES, state, renderAll, buildOrderMail, orderId, syncOrder };
