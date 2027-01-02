// 賀卡製作頁：選版型、場合，寫字，右邊即時預覽，最後產生連結（付費版型要賀卡碼）。
// 草稿只存在這台裝置的 localStorage；訂單只送張數與 email，不送卡片內容。
import { SECRET_MAX, PW_MIN } from './secret.js?v=20270102a';
import { L, T, isEn } from './lib.js?v=20270102a';
import { TEMPLATES, OCCASIONS, EFFECTS, STICKERS, tpl, occ, encode, stamp, validCode, isGumroadKey, GUMROAD, A32 } from './lib.js?v=20270102a';
import { thumb } from './art.js?v=20270102a';

const $ = (s) => document.querySelector(s);
const KEY = 'sasa-card-draft-v1';
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

const draft = Object.assign({ t: 'letter', o: 'bday', to: '', ti: '', m: '', f: '', n: 3, at: '', k: '', fx: 'none', st: 'none', ch: '', qq: '', qa: ['', '', ''], sh: '' }, (() => {
  try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; }
})());
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(draft)); } catch { /* 無痕模式 */ } };
// 祕密內容的文字和密碼只放在這個分頁的記憶體裡，不存進 localStorage，關掉就沒了
const secret = { text: '', pw: '' };
const hasSecret = () => !!secret.text.trim();
// 照片只放在記憶體，只會進「下載的網頁檔」，不上傳、不進連結
const photos = [];
const MAX_PHOTOS = 9;
let lastD = '';

// ---- 首頁三張疊起來的示意卡、範例 ----
const SAMPLES_ZH = [
  { t: 'letter', o: 'newyear', to: '阿公阿嬤', fx: 'lantern', st: 'sasa_congrats', m: '阿公阿嬤新年快樂！\n羊年身體健康，天天都睡得好。\n除夕下午就到家，記得幫我留一塊蘿蔔糕。', f: '孫子小宇' },
  { t: 'candle', o: 'bday', n: 5, to: '阿嬤', ti: '阿嬤生日快樂', m: '阿嬤，今年過年我會早點回去。\n幫我留一碗妳煮的麻油雞。\n要健健康康的喔！', f: '乖孫 小宇' },
  { t: 'bouquet', o: 'valentine', to: '小安', fx: 'petal', m: '第一次見面，你遲到了十分鐘\n\n但我一點都不在意\n\n因為你笑起來很好看\n\n往後的每個情人節\n\n都想跟你一起過', f: '阿哲' },
  { t: 'delivery', o: 'valentine', to: '桃桃', ti: '情人節，沙發上見', ch: '我：我去買鹽酥雞，妳要嗎\n桃桃：不用，我好飽\n桃桃：欸等一下\n我：幾片？\n桃桃：你怎麼知道我要說甜不辣\n桃桃：三片就好\n我：上次也說三片，結果吃了半包\n桃桃：誰叫你一直把袋子往我這邊推', qq: '那天妳說甜不辣要留多少？', qa: ['三片', '一片', '半包'], m: '好啦，袋子是我故意往妳那邊推的。\n妳說只吃三片，拿第四片之前，\n都會偷偷看我一眼。\n我每次都假裝在看電視，怕一笑妳就不拿了。\n情人節快樂，今晚也一起吃宵夜吧。', f: '阿牧' },
  { t: 'fold', o: 'thanks', to: '王老師', ti: '謝謝老師', m: '高三那年您說「慢慢來比較快」，\n我後來才懂。\n考上了，第一個想告訴您。', f: '307 的小瑜' },
  { t: 'scratch', o: 'love', to: '你', ti: '其實……', m: '其實從去年冬天，\n你借我那把傘開始，\n我就一直想跟你說：\n我喜歡你。', f: '' },
  { t: 'capsule', o: 'newyear', to: '明年的我們', ti: '新年快樂', at: '2028-01-01T00:00', m: '如果你在 2028 年第一天打開這顆膠囊：\n我們今年說好的事，做到幾件了？', f: '2027 年的我們' },
  { t: 'stars', o: 'xmas', to: '芊芊', m: '今年辛苦了。\n你說想看雪，\n明年我們存錢去北海道吧。\n聖誕快樂。', f: '大熊' },
];
const SAMPLES_EN = [
  { t: 'letter', o: 'newyear', to: 'Grandma & Grandpa', fx: 'lantern', st: 'sasa_congrats', m: 'Happy New Year!\nWishing you good health and good sleep all through the Year of the Goat.\nI’ll be home on New Year’s Eve. Save me a slice of radish cake.', f: 'Your grandson Leo' },
  { t: 'candle', o: 'bday', n: 5, to: 'Grandma', ti: 'Happy Birthday, Grandma', m: 'Grandma, I’ll come home early this New Year.\nSave me a bowl of your sesame-oil chicken.\nStay healthy!', f: 'Your grandson Leo' },
  { t: 'bouquet', o: 'valentine', to: 'Anne', fx: 'petal', m: 'The first time we met, you were ten minutes late\n\nI didn’t mind at all\n\nbecause your smile is lovely\n\nEvery Valentine’s Day from now on\n\nI want to spend with you', f: 'Jay' },
  { t: 'delivery', o: 'valentine', to: 'Mia', ti: 'Valentine’s, on the couch', ch: 'Me: Getting fries. Want some?\nMia: No thanks, I’m full\nMia: Wait\nMe: How many?\nMia: How did you know\nMia: Just three\nMe: You said three last time and ate half the bag\nMia: You kept pushing the bag toward me', qq: 'How many fries did you ask for?', qa: ['Three', 'One', 'Half the bag'], m: 'Fine. I was pushing the bag toward you on purpose.\nYou always sneak a look at me before the fourth one.\nI pretend to watch TV, because if I smile, you’ll stop.\nHappy Valentine’s Day. Late-night snacks again tonight?', f: 'Ben' },
  { t: 'fold', o: 'thanks', to: 'Ms. Wang', ti: 'Thank you, Ms. Wang', m: 'In senior year you told me “slow is smooth.”\nIt took me a while to get it.\nI got in, and you were the first person I wanted to tell.', f: 'Yu from class 307' },
  { t: 'scratch', o: 'love', to: 'you', ti: 'Actually…', m: 'Ever since last winter,\nwhen you lent me that umbrella,\nI’ve wanted to tell you:\nI like you.', f: '' },
  { t: 'capsule', o: 'newyear', to: 'Us, next year', ti: 'Happy New Year', at: '2028-01-01T00:00', m: 'If you open this on the first day of 2028:\nhow many of this year’s promises did we keep?', f: 'Us, in 2027' },
  { t: 'stars', o: 'xmas', to: 'Chloe', m: 'You worked so hard this year.\nYou said you wanted to see snow,\nso let’s save up for Hokkaido next year.\nMerry Christmas.', f: 'Bear' },
];
const SAMPLES = isEn() ? SAMPLES_EN : SAMPLES_ZH;
const sampleUrl = (s) => `view.html#d=${encode(s)}&demo=1`;
const deck = $('#hero-deck');
for (const i of [2, 0, 5]) { const s = SAMPLES[i]; const a = el('a', 'mini'); a.href = sampleUrl(s); a.target = '_blank'; a.innerHTML = thumb(s.t, occ(s.o).c); deck.appendChild(a); }
const srow = $('#sample-row');
SAMPLES.forEach((s) => {
  const t = tpl(s.t), a = el('a', 'sample'); a.href = sampleUrl(s); a.target = '_blank'; a.rel = 'noopener';
  a.innerHTML = thumb(s.t, occ(s.o).c);
  const b = el('b', '', L(t, 'name')); b.appendChild(el('i', `tag ${t.free ? 'free' : 'paid'}`, t.free ? T('免費', 'Free') : T('互動版', 'Interactive')));
  a.append(b, el('span', '', `${L(occ(s.o), 'name')}・${T('給' + s.to, 'to ' + s.to)}`)); srow.appendChild(a);
});

// ---- 1 版型 ----
const grid = $('#tpl-grid');
function renderTpl() {
  grid.textContent = '';
  for (const t of TEMPLATES) {
    const b = el('button', 'tpl'); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(draft.t === t.id));
    b.innerHTML = thumb(t.id, occ(draft.o).c);
    const name = el('b', '', L(t, 'name')); name.appendChild(el('i', `tag ${t.free ? 'free' : 'paid'}`, t.free ? T('免費', 'Free') : T('互動版', 'Interactive')));
    b.append(name, el('span', '', L(t, 'line')));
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
    const dot = el('i'); dot.style.background = o.c.accent; b.append(dot, L(o, 'name'));
    b.addEventListener('click', () => { draft.o = o.id; changed(); renderOcc(); renderTpl(); });
    chips.appendChild(b);
  }
}

// ---- 3 動態與貼紙 ----
const fxBox = $('#fx-chips'), stBox = $('#st-chips');
function renderFx() {
  fxBox.textContent = '';
  for (const e of EFFECTS) {
    const b = el('button', 'chip', L(e, 'name')); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(draft.fx === e.id));
    b.addEventListener('click', () => { draft.fx = e.id; changed(); renderFx(); }); fxBox.appendChild(b);
  }
  stBox.textContent = '';
  for (const e of STICKERS) {
    const b = el('button'); b.type = 'button'; b.title = L(e, 'name'); b.setAttribute('role', 'radio'); b.setAttribute('aria-label', L(e, 'name')); b.setAttribute('aria-checked', String(draft.st === e.id));
    if (e.id === 'none') b.textContent = T('不要', 'None'); else { const i = el('img'); i.src = `art/${e.id}.webp`; i.alt = ''; i.loading = 'lazy'; b.appendChild(i); }
    b.addEventListener('click', () => { draft.st = e.id; changed(); renderFx(); }); stBox.appendChild(b);
  }
}

// ---- 4 寫字 ----
const F = { to: $('#f-to'), ti: $('#f-ti'), m: $('#f-m'), f: $('#f-f'), n: $('#f-n'), at: $('#f-at'), ch: $('#f-ch'), qq: $('#f-qq') };
if (!Array.isArray(draft.qa)) draft.qa = ['', '', ''];
[0, 1, 2].forEach((i) => { const inp = $('#f-qa' + i); inp.value = draft.qa[i] || ''; inp.addEventListener('input', () => { draft.qa[i] = inp.value; changed(); }); });
for (const [k, input] of Object.entries(F)) {
  input.value = draft[k] ?? '';
  input.addEventListener('input', () => { draft[k] = input.value; changed(); });
}
const IDEAS = isEn() ? ['Remember that time ___? It still makes me laugh.', 'I never told you: thank you for ___. It really helped me back then.', 'Next year I hope we can ___ together.'] : ['還記得那次＿＿＿嗎？我到現在想起來還是會笑。', '一直沒跟你說：謝謝你＿＿＿。那時候真的幫了我很多。', '明年希望我們可以一起＿＿＿。'];
document.querySelectorAll('[data-idea]').forEach((b) => b.addEventListener('click', () => {
  const add = IDEAS[+b.dataset.idea]; F.m.value = (F.m.value ? F.m.value.replace(/\n*$/, '\n') : '') + add; draft.m = F.m.value.slice(0, 500); changed();
  F.m.focus(); const i = F.m.value.lastIndexOf('＿＿＿'); if (i >= 0) F.m.setSelectionRange(i, i + 3);
}));

// ---- 預覽與狀態 ----
let pvTimer = 0, pvN = 0;
function refreshPreview() { $('#pv').onload = sendPhotos; $('#pv').src = `view.html?pv=${++pvN}#d=${encode(payload(hasSecret() ? { ...draft, sx: 'preview' } : draft))}&p=1`; }
$('#replay').addEventListener('click', refreshPreview);
$('#pv-go').addEventListener('click', () => $('#send').scrollIntoView({ behavior: 'smooth', block: 'start' }));
$('#go-write').addEventListener('click', () => { $('#f-to').focus({ preventScroll: true }); $('#f-to').closest('.step').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
function changed() {
  save();
  const t = tpl(draft.t), o = occ(draft.o);
  F.ti.placeholder = L(o, 'title');
  $('#count').textContent = `${F.m.value.length} / 500`;
  $('#x-candle').hidden = t.id !== 'candle';
  $('#x-capsule').hidden = t.id !== 'capsule';
  $('#x-delivery').hidden = t.id !== 'delivery';
  $('#tpl-tip').hidden = t.free || unlocked();
  $('#pv-buy').hidden = t.free || unlocked();
  $('#page-tip').hidden = !['story', 'ticket', 'bouquet'].includes(t.id);
  const ok = (t.free && !hasSecret() && !photos.length) || unlocked();
  $('#send-free').hidden = !ok; $('#send-paid').hidden = ok;
  renderNote();
  $('#paid-name').textContent = t.free ? (hasSecret() ? T('「祕密內容」', 'The secret message') : T('「照片相簿」', 'The photo album')) : T(`「${t.name}」`, `“${t.nameEn}”`);
  $('#paid-kind').textContent = t.free ? T('是互動版功能', ' is an interactive feature') : T('是互動版型', ' is an interactive template');
  $('#sx-count').textContent = `${secret.text.length} / ${SECRET_MAX}`;
  $('#result').hidden = true;
  clearTimeout(pvTimer); pvTimer = setTimeout(refreshPreview, 450);
}

// ---- 祕密內容欄位 ----
$('#f-sx').addEventListener('input', (e) => { secret.text = e.target.value; $('#sx-msg').textContent = ''; changed(); });
$('#f-pw').addEventListener('input', (e) => { secret.pw = e.target.value; $('#sx-msg').textContent = ''; });
$('#f-sh').value = draft.sh || '';
$('#f-sh').addEventListener('input', (e) => { draft.sh = e.target.value; changed(); });
$('#pw-show').addEventListener('click', () => { const i = $('#f-pw'); const show = i.type === 'password'; i.type = show ? 'text' : 'password'; $('#pw-show').textContent = show ? T('隱藏', 'Hide') : T('顯示', 'Show'); });

// ---- 照片相簿 ----
function sendPhotos() { if (photos.length) $('#pv').contentWindow.postMessage({ sasaPhotos: photos }, location.origin); }
function renderPhotos() {
  const g = $('#ph-grid'); g.textContent = '';
  photos.forEach((u, i) => {
    const w = el('div', 'ph'); const img = el('img'); img.src = u; img.alt = T(`第 ${i + 1} 張`, `Photo ${i + 1}`);
    const x = el('button', 'ph-x', '×'); x.type = 'button'; x.setAttribute('aria-label', T(`拿掉第 ${i + 1} 張`, `Remove photo ${i + 1}`));
    x.addEventListener('click', () => { photos.splice(i, 1); renderPhotos(); changed(); });
    w.append(img, x); g.appendChild(w);
  });
  $('#ph-count').textContent = `${photos.length} / ${MAX_PHOTOS}`;
  $('#ph-add').hidden = photos.length >= MAX_PHOTOS;
}
$('#ph-file').addEventListener('change', async (e) => {
  const files = [...e.target.files].filter((f) => f.type.startsWith('image/')).slice(0, MAX_PHOTOS - photos.length);
  e.target.value = ''; $('#ph-msg').textContent = files.length ? T('處理中…', 'Processing…') : '';
  const { shrinkPhoto } = await import('./pack.js?v=20270102a');
  for (const f of files) { try { photos.push(await shrinkPhoto(f)); } catch { $('#ph-msg').textContent = T(`有一張讀不了（${f.name}），換一張試試。`, `Couldn’t read ${f.name}. Try another photo.`); } }
  if ($('#ph-msg').textContent === T('處理中…', 'Processing…')) $('#ph-msg').textContent = '';
  renderPhotos(); changed();
});
renderPhotos();

// ---- 下載成網頁檔 ----
$('#dl').addEventListener('click', async () => {
  const b = $('#dl'), msg = $('#dl-msg'); if (!lastD) return;
  b.disabled = true; msg.textContent = T('打包中…', 'Packing…');
  try {
    const { buildHtml } = await import('./pack.js?v=20270102a');
    const html = await buildHtml({ d: lastD, sticker: draft.st, photos, lang: isEn() ? 'en' : 'zh' });
    const who = (draft.to || T('你', 'you')).replace(/[\\/:*?"<>|\s]/g, '');
    const name = T(`給${who}的卡片.html`, `card-for-${who}.html`);
    const a = el('a'); a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' })); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    msg.textContent = T(`已下載「${name}」（${Math.max(1, Math.round(html.length / 1024))} KB）。`, `Downloaded “${name}” (${Math.max(1, Math.round(html.length / 1024))} KB).`);
  } catch { msg.textContent = T('打包失敗，請檢查網路後再試一次。', 'Packing failed. Check your connection and try again.'); }
  b.disabled = false;
});

// ---- 4 送出 ----
// 通行碼只留在這台裝置（草稿），不放進連結、也不放進下載檔：連結是要傳給別人的。
// 解鎖後改放「互動版標記」，綁定這張卡的內容（lib.js 的 stamp）。
const unlocked = () => validCode(draft.k) || (isGumroadKey(draft.k) && keyOk === draft.k);
function payload(d) {
  const c = { ...d, k: '' }; delete c.p;
  if (unlocked()) c.p = stamp(c);
  return c;
}
async function linkFor() {
  let d = draft;
  if (hasSecret()) {
    const { seal } = await import('./secret.js?v=20270102a');
    d = { ...draft, sx: await seal(secret.text, secret.pw) };
  }
  lastD = encode(payload(d));
  // 英文模式產生的卡片，對方打開也是英文介面（i18n.js 讀 ?lang=en）
  return new URL('view.html', location.href).href + (isEn() ? '?lang=en' : '') + '#d=' + lastD;
}
function secretProblem() {
  if (!hasSecret()) return '';
  if (secret.pw.length < PW_MIN) return T(`祕密內容要設密碼，至少 ${PW_MIN} 個字。`, `Set a password of at least ${PW_MIN} characters for the secret.`);
  if (draft.sh && draft.sh.includes(secret.pw)) return T('提示裡不要直接寫出密碼喔。', 'Don’t put the password itself in the hint.');
  return '';
}
$('#make-link').addEventListener('click', async () => {
  if (!draft.m.trim()) { F.m.placeholder = T('先寫一兩句吧，對方會很開心的。', 'Write a line or two first. They’ll love it.'); F.m.focus(); F.m.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
  const sp = secretProblem();
  if (sp) { $('#sx-msg').textContent = sp; $('#x-secret').open = true; $('#f-pw').focus(); $('#f-pw').scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
  const b = $('#make-link'); b.disabled = true;
  let url = '';
  try {
    url = await linkFor();
    // 用 Gumroad 通行碼做互動版：這時才扣 1 張。同一張卡（內容沒變）再按幾次都不會再扣，重新整理頁面之後也一樣
    const fp = fingerprint();
    if ((!tpl(draft.t).free || hasSecret()) && isGumroadKey(draft.k) && !validCode(draft.k) && !isDone(fp)) {
      const g = await gumroad(draft.k, true);
      if (!g.ok) { keyOk = ''; lastD = ''; note = ''; changed(); $('#code-msg').textContent = g.why; $('#unlock').scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
      markDone(fp);
      if (!g.offline) note = g.left > 0 ? NOTE.left(g.left) : NOTE.last();
      renderNote();
    }
  } finally { b.disabled = false; }
  const r = $('#result');
  $('#r-link').value = url; $('#r-to').textContent = draft.to || T('對方', 'them');
  const text = T(`${draft.to ? draft.to + '，' : ''}我寫了一張卡片給你，點開來看看：\n${url}`, `${draft.to ? draft.to + ', ' : ''}I wrote you a card. Open it:\n${url}`);
  $('#share-line').href = 'https://line.me/R/share?text=' + encodeURIComponent(text);
  $('#open-card').href = url;
  $('#share-more').hidden = !navigator.share;
  $('#share-more').onclick = () => navigator.share({ title: T('給你的卡片', 'A card for you'), text: text.split('\n')[0], url }).catch(() => {});
  r.hidden = false; r.classList.remove('pop'); void r.offsetWidth; r.classList.add('pop');
  r.scrollIntoView({ behavior: 'smooth', block: 'center' });
});
$('#copy').addEventListener('click', async () => {
  const i = $('#r-link');
  try { await navigator.clipboard.writeText(i.value); } catch { i.select(); document.execCommand('copy'); }
  $('#copy').textContent = T('已複製', 'Copied'); setTimeout(() => { $('#copy').textContent = T('複製', 'Copy'); }, 1600);
});
$('#to-free').addEventListener('click', () => { draft.t = 'letter'; changed(); renderTpl(); grid.scrollIntoView({ behavior: 'smooth', block: 'center' }); });
// Gumroad 通行碼：用 licenses/verify 驗證；產生連結時才計次（increment）。
// 這個碼在這台裝置確認成功過，之後遇到網路不通才放行；從沒確認過的碼一定要連得上才算數
// （連結不再帶碼給看卡頁複查，製作頁這關不能靠「斷網」矇混過去）。
const SEEN = 'sasa-card-key-ok';
const seen = (key) => { try { return localStorage.getItem(SEEN) === key; } catch { return false; } };
let keyOk = '';
// 這台裝置上已經算過張數的卡片（只記內容指紋，不記內容）。手機切去 LINE 再回來常會整頁重載，
// 只記在記憶體的話，同一張卡再按一次「產生」就會白白多扣一張；所以存進 localStorage。
// 指紋不含通行碼，也不含加密後的祕密（祕密每次加密結果都不同，放進來會每按一次扣一張）。
const DONE = 'sasa-card-done-v1', DONE_MAX = 120;
const doneMem = new Set();
const doneList = () => { try { const a = JSON.parse(localStorage.getItem(DONE) || '[]'); return Array.isArray(a) ? a.filter((x) => typeof x === 'string') : []; } catch { return []; } };
const fingerprint = () => stamp({ ...draft, k: '', sx: hasSecret() ? 'preview' : '' });
const isDone = (fp) => doneMem.has(fp) || doneList().includes(fp);
function markDone(fp) {
  doneMem.add(fp);
  try { localStorage.setItem(DONE, JSON.stringify([...doneList().filter((x) => x !== fp), fp].slice(-DONE_MAX))); } catch { /* 無痕模式：只記在這個分頁 */ }
}
// 解鎖之後，貼通行碼那一塊會收起來；在按鈕上面留一行，讓人知道解鎖成功、這組還剩幾張
let note = '';
const NOTE = {
  ok: () => T('互動版已解鎖。', 'Interactive version unlocked.'),
  left: (n) => T(`互動版已解鎖，這組通行碼還剩 ${n} 張。`, `Interactive version unlocked. ${n} ${n === 1 ? 'card' : 'cards'} left on this pass code.`),
  last: () => T('這組通行碼的張數剛好用完了。這張卡的連結之後還是可以再產生；要做新的卡片，請再買一組。', 'That was the last card on this pass code. You can still get this card’s link again; to make new cards, please buy another set.'),
  again: () => T('這組通行碼的張數已經用完。這張卡之前產生過，可以再拿一次連結；要做新的卡片，請再買一組。', 'This pass code is used up. This card was made before, so you can get its link again; to make new cards, please buy another set.'),
};
function renderNote() {
  const n = $('#key-note'), t = tpl(draft.t);
  const show = unlocked() && !(t.free && !hasSecret() && !photos.length);
  n.hidden = !show; n.textContent = show ? (note || NOTE.ok()) : '';
}
async function gumroad(key, inc) {
  try {
    const r = await fetch('https://api.gumroad.com/v2/licenses/verify', { method: 'POST', body: new URLSearchParams({ product_id: GUMROAD.product_id, license_key: key, increment_uses_count: inc ? 'true' : 'false' }) });
    const j = await r.json();
    if (!j.success) return { ok: false, why: T('找不到這個通行碼，請確認有完整貼上（四段英數字）。', 'Pass code not found. Make sure you pasted all four parts.') };
    const pu = j.purchase || {};
    if (pu.refunded || pu.chargebacked || pu.disputed) return { ok: false, why: T('這個通行碼已經退款，不能使用。', 'This pass code was refunded and can’t be used.') };
    const uses = j.uses || 0, cap = GUMROAD.maxUses * Math.max(1, pu.quantity || 1);
    if (uses > cap || (!inc && uses >= cap)) return { ok: false, used: true, why: T(`這個通行碼的 ${cap} 張已經用完了，謝謝你這麼常寫卡片！可以再買一組。`, `All ${cap} cards on this pass code are used. Thanks for writing so many! You can buy another set.`) };
    try { localStorage.setItem(SEEN, key); } catch { /* 無痕模式 */ }
    return { ok: true, left: cap - uses };
  } catch {
    if (seen(key)) return { ok: true, offline: true };
    return { ok: false, why: T('現在連不上收款平台，沒辦法確認通行碼。請檢查網路，或暫時關掉擋廣告的外掛再試一次；一直不行的話寫信到 sasastudio.tw@gmail.com，我們幫你處理。', 'We can’t reach the payment platform to check this pass code. Check your connection, or pause your ad blocker and try again. Still stuck? Email sasastudio.tw@gmail.com and we’ll sort it out.') };
  }
}
$('#unlock').addEventListener('submit', async (e) => {
  e.preventDefault();
  const v = $('#code').value.trim().toUpperCase(), msg = $('#code-msg');
  if (validCode(v)) { draft.k = v; msg.textContent = ''; note = NOTE.ok(); changed(); $('#send').scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
  if (!isGumroadKey(v)) { msg.textContent = T('通行碼格式不對：Gumroad 的是四段英數字（XXXXXXXX-XXXXXXXX-…），轉帳拿到的是 CARD-XXXX-XX。', 'That format doesn’t look right: Gumroad codes have four parts (XXXXXXXX-XXXXXXXX-…), bank-transfer codes look like CARD-XXXX-XX.'); return; }
  const btn = $('#code-go'); btn.disabled = true; msg.textContent = T('確認中…', 'Checking…');
  const r = await gumroad(v, false); btn.disabled = false;
  // 張數用完了，但眼前這張卡之前算過：讓他再拿一次連結（改了內容再產生，一樣會被擋下來）
  const again = !r.ok && r.used && isDone(fingerprint());
  if (!r.ok && !again) { msg.textContent = r.why; return; }
  keyOk = v; draft.k = v; msg.textContent = r.ok && !r.offline ? T(`可以用了！這組還剩 ${r.left} 張。`, `Unlocked! ${r.left} cards left on this code.`) : '';
  note = again ? NOTE.again() : r.offline ? NOTE.ok() : NOTE.left(r.left);
  changed(); $('#send').scrollIntoView({ behavior: 'smooth', block: 'center' });
});
if (draft.k) { $('#code').value = draft.k; if (isGumroadKey(draft.k) && !tpl(draft.t).free) $('#unlock').requestSubmit(); }

// ---- 下單（買賀卡碼）與客製詢價：送進 Firebase orders，不送卡片內容 ----
const okEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v).trim());
function orderId(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0'); let r = '';
  for (let i = 0; i < 4; i++) r += A32[Math.floor(Math.random() * 32)];
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${r}`;
}
let sending = false;
$('#order').addEventListener('input', () => { $('#o-msg').textContent = ''; });
$('#order').addEventListener('submit', async (e) => {
  e.preventDefault(); if (sending) return;
  const msg = $('#o-msg'), email = $('#o-email').value.trim();
  if (!okEmail(email)) { msg.textContent = T('信箱好像不太對，我們要寄賀卡碼給你。', 'That email doesn’t look right. We need it to send your code.'); $('#o-email').focus(); return; }
  if (!$('#o-agree').checked) { msg.textContent = T('請先勾選同意事項。', 'Please tick the agreement first.'); return; }
  const id = orderId(); sending = true; const btn = $('#o-send'); btn.disabled = true; btn.textContent = T('送出中…', 'Sending…');
  const plan = '電子賀卡 30 張 NT$150（轉帳）';
  try {
    const { sendOrder } = await import('../js/order_store.js');
    await sendOrder(id, { src: 'shop', plan, shop: `版型：${tpl(draft.t).name}`, store: '賀卡 30 張', email, note: `場合：${occ(draft.o).name}` });
    const box = $('#order'); box.textContent = '';
    box.append(el('h3', '', T(`收到了！訂單編號 ${id}`, `Got it! Order ${id}`)));
    const p = el('p', '', T('我們會寄付款方式到 ', 'We’ll email payment details to ')); p.appendChild(el('b', '', email)); p.append(T('，確認收款後寄賀卡碼。現在不用付款，草稿會留在這台裝置上。', ' and send your code once paid. No payment now; your draft stays on this device.')); box.appendChild(p);
    box.appendChild(el('p', 'hint', T('沒收到信的話，看一下垃圾信件匣，或寫信到 sasastudio.tw@gmail.com 並附上訂單編號。', 'No email? Check your spam folder, or write to sasastudio.tw@gmail.com with your order number.')));
  } catch {
    msg.textContent = T('網路有點問題，改用寫信寄出（內容已幫你填好）。', 'Network trouble. Sending by email instead (already filled in).');
    btn.disabled = false; btn.textContent = T('送出，現在不用付款', 'Send (no payment now)'); sending = false;
    const body = [`訂單編號：${id}`, `方案：${plan}`, `版型：${tpl(draft.t).name}`, `信箱：${email}`].join('\n');
    location.href = `mailto:sasastudio.tw@gmail.com?subject=${encodeURIComponent(`【電子賀卡 ${id}】`)}&body=${encodeURIComponent(body)}`;
  }
});

let asking = false;
$('#ask').addEventListener('input', () => { $('#a-msg').textContent = ''; });
$('#ask').addEventListener('submit', async (e) => {
  e.preventDefault(); if (asking) return;
  const msg = $('#a-msg'), email = $('#a-email').value.trim();
  if (!okEmail(email)) { msg.textContent = T('信箱好像不太對，我們要回信報價給你。', 'That email doesn’t look right. We need it to send a quote.'); $('#a-email').focus(); return; }
  const id = orderId(); asking = true; const btn = $('#a-send'); btn.disabled = true; btn.textContent = T('送出中…', 'Sending…');
  const o = { src: 'studio', plan: '客製電子賀卡 NT$1,290 起', name: $('#a-name').value, email, shop: $('#a-occ').value, store: `預算 ${$('#a-budget').value}`,
    note: `日期：${$('#a-date').value || '未定'}\n${$('#a-idea').value}` };
  try {
    const { sendOrder } = await import('../js/order_store.js');
    await sendOrder(id, o);
    const box = $('#ask'); box.textContent = '';
    box.append(el('h3', '', T(`收到了！詢問編號 ${id}`, `Got it! Inquiry ${id}`)), el('p', '', T('我們會在 1 個工作天內回信報價。', 'We’ll reply with a quote within 1 business day.')), el('p', 'hint', T('沒收到信的話，看一下垃圾信件匣，或寫信到 sasastudio.tw@gmail.com。', 'No email? Check your spam folder, or write to sasastudio.tw@gmail.com.')));
  } catch {
    msg.textContent = T('網路有點問題，改用寫信寄出（內容已幫你填好）。', 'Network trouble. Sending by email instead (already filled in).');
    btn.disabled = false; btn.textContent = T('送出詢問（免費）', 'Send inquiry (free)'); asking = false;
    location.href = `mailto:sasastudio.tw@gmail.com?subject=${encodeURIComponent(`【客製電子賀卡 ${id}】${o.shop}`)}&body=${encodeURIComponent([`稱呼：${o.name}`, `信箱：${email}`, `場合：${o.shop}`, o.store, o.note].join('\n'))}`;
  }
});

// 手機：預覽放在「送出去」前面，送出前一定看得到
if (matchMedia('(max-width: 900px)').matches) $('#send').before($('.preview'));
// 矮螢幕的預覽框會縮小，裡面照原本的寬度排版再縮，字和按鈕才不會擠在一起
{
  const f = $('#pv'), box = f.parentElement;
  const fit = () => { const w = box.clientWidth; if (w > 0) { f.style.setProperty('--k', Math.min(1, w / 300)); f.classList.add('fit'); } };
  fit(); if ('ResizeObserver' in window) new ResizeObserver(fit).observe(box); else addEventListener('resize', fit);
}
renderTpl(); renderOcc(); renderFx(); changed();
$('#year').textContent = new Date().getFullYear();
// 手機：選版型、場合、動態時看不到預覽，右下放一顆「看預覽」；看得到預覽、離開製作區、正在打字時收起來
{
  const b = $('#see-pv'), vis = new Set(); let typing = false;
  // 浮鈕停的位置下面有輸入欄就先收起來，不蓋住正在看的字
  const covers = () => { const x = innerWidth - 16 - b.offsetWidth, y = innerHeight - 24 - b.offsetHeight; return [...document.querySelectorAll('.steps textarea, .steps input:not([type=file]), .steps select')].some((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > x && r.bottom > y && r.top < innerHeight; }); };
  let tick = 0; addEventListener('scroll', () => { tick = tick || requestAnimationFrame(() => { tick = 0; sync(); }); }, { passive: true });
  const sync = () => { const on = vis.has($('.steps')) && !vis.has(grid) && !vis.has($('.preview')) && !vis.has($('#send')) && !typing && !covers(); b.classList.toggle('on', on); b.inert = !on; };
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((es) => { es.forEach((e) => (e.isIntersecting ? vis.add(e.target) : vis.delete(e.target))); sync(); }, { rootMargin: '-25% 0px' });
    ['.steps', '.preview', '#send'].forEach((s) => io.observe($(s)));
    new IntersectionObserver((es) => { es.forEach((e) => (e.isIntersecting ? vis.add(grid) : vis.delete(grid))); sync(); }).observe(grid); // 版型卡還在畫面上就不顯示，免得壓到標籤
  }
  $('.steps').addEventListener('focusin', (e) => { if (e.target.matches('textarea, select, input:not([type=file])')) { typing = true; sync(); } });
  $('.steps').addEventListener('focusout', () => { typing = false; sync(); });
  b.addEventListener('click', () => { $('.preview').scrollIntoView({ block: 'center' }); refreshPreview(); });
}
// 從範例或總站帶 ?t=版型、?o=場合 進來：選好就從網址拿掉，之後自己改選，重新整理才不會被改回去。已經寫的字不動
{
  const u = new URL(location.href), qt = u.searchParams.get('t'), qo = u.searchParams.get('o');
  if (qt !== null || qo !== null) {
    if (TEMPLATES.some((t) => t.id === qt)) draft.t = qt;
    if (OCCASIONS.some((o) => o.id === qo)) draft.o = qo;
    renderTpl(); renderOcc(); changed();
    // 停在選好的那一款，不是清單最上面；等整頁載完再捲，才不會被網址的 #make 拉回去
    const go = () => requestAnimationFrame(() => grid.querySelector('[aria-checked="true"]').scrollIntoView({ block: 'center', behavior: 'instant' }));
    if (qt !== null && location.hash === '#make') { if (document.readyState === 'complete') go(); else addEventListener('load', go, { once: true }); }
    u.searchParams.delete('t'); u.searchParams.delete('o'); history.replaceState(history.state, '', u);
  }
}
window.__card = { draft, linkFor };
