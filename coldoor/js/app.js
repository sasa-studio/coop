// 開冷門：畫面與流程。規則在 core.js、門和人在 art.js、聲音在 sound.js。
// 網址參數：?d=第幾天（舊的門、朋友的連結）、?v=朋友分數、?pack=代號（packs/<代號>.json 題目包；要買的那種另外帶 &k=鑰匙）
// 改了任何 js／data 檔，把 index.html 裡 app.js 和 style.css 的 ?v= 加一就好，其他檔案跟著用同一個號碼。
const Q = new URL(import.meta.url).search;
const [C, A, S] = await Promise.all([import('./core.js' + Q), import('./art.js' + Q), import('./sound.js' + Q)]);
const HOME = 'https://sasa-games.web.app/coldoor/';
const MAIL = 'sasastudio.tw@gmail.com';
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const app = $('app');

// ---- 計數（只記次數；連不上也不影響遊戲）與分享工具 ----
const log = (name) => import('../../mini/rally.js').then((m) => m.logPlay(name)).catch(() => {});
import('../../mini/visit.js').then((m) => m.countVisit('coldoor')).catch(() => {});
// 題目盒入口：露出一半滿 1 秒算看到（代號＋v）、按了算一次（代號＋go）。每支裝置每天每種一次，自己人不算
const SC = import('../../js/shop_count.js?v=1').catch(() => null);   // 先載好：點了馬上換頁，來不及現載
const hit = (code) => SC.then((m) => m && m.hit(code)).catch(() => {});
function offer(id, code) {
  const box = $(id); box.hidden = !code;
  if (box.eye) { box.eye.disconnect(); clearTimeout(box.wait); }
  if (!code) return;
  box.querySelector('a').onclick = () => hit(code + 'go');
  if (!window.IntersectionObserver) return;
  box.eye = new IntersectionObserver(([e]) => { clearTimeout(box.wait); if (e.isIntersecting) box.wait = setTimeout(() => { box.eye.disconnect(); hit(code + 'v'); }, 1000); }, { threshold: 0.5 });
  box.eye.observe(box);
}
let SH = null; import('../../mini/share.js').then((m) => { SH = m; }).catch(() => {});

// ---- 存檔：{ 局代號: { r:[結果], at:開始玩那天是第幾天 } } ----
const KEY = 'coldoor-v1';
let save = {};
try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); if (s && typeof s === 'object' && !Array.isArray(s)) save = s; } catch { /* 無痕或壞掉：從頭來 */ }
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* 無痕模式：這次開著的時候還記得 */ } };
const results = (id) => {
  const r = save[id] && save[id].r;
  return Array.isArray(r) ? r.filter((x) => x && Number.isInteger(x.t) && x.t >= 0 && x.t <= 5).slice(0, C.DOORS) : [];
};

// ---- 讀題庫 ----
const url = new URLSearchParams(location.search);
const now = C.dayNo(C.today());
const clampInt = (v, lo, hi) => (/^\d{1,5}$/.test(v || '') && +v >= lo && +v <= hi ? +v : null);
const get = async (p, kind = 'text') => { const r = await fetch(new URL(p + Q, new URL('../', import.meta.url))); if (!r.ok) throw new Error(p); return r[kind](); };
let bank, days, pack = null, locked = '';
const friend = clampInt(url.get('v'), 0, C.DOORS * 100);
let day = clampInt(url.get('d'), 1, now) || Math.max(1, now);
let gid = '', doors = [], R = [];

async function load() {
  const [sets, der, dj] = await Promise.all([get('data/sets.txt'), get('data/derived.txt'), get('data/days.json', 'json')]);
  days = dj;
  const banks = async (n) => (await Promise.all(C.banksFor(n, days.length).map((f) => get('data/' + f)))).flatMap(C.parseBank).concat(C.derive(der, C.parseSets(sets)));
  const p = url.get('pack');
  if (p && /^[a-z0-9-]{1,24}$/.test(p)) {
    try {
      let j = await get(`packs/${p}.json`, 'json'); const k = url.get('k') || '';
      if (j.lock) { locked = String(j.title); j = await C.openPack(j.lock, k); locked = ''; }
      const own = (j.bank ? C.parseBank(j.bank) : []).concat(await banks(1));   // 專屬題目包可以自己帶題目，也可以用前 14 天的
      const list = j.doors.map((id) => own.find((d) => d.id === id)).filter(Boolean);
      if (list.length === C.DOORS) pack = { id: p, k: /^[\w-]{22}$/.test(k) ? k : '', title: String(j.title), note: String(j.note || ''), doors: list };
    } catch { /* 沒有這包：玩今天的 */ }
  }
  if (!pack) bank = await banks(day);
  open(day);
}
function open(n) {
  day = n;
  gid = pack ? 'p:' + pack.id : 'd' + n;
  doors = pack ? pack.doors : C.doorsOfDay(n, days, bank);
  R = results(gid);
  if (R.length >= C.DOORS) showEnd(); else showHome();
}
const label = () => (pack ? pack.title : `第 ${day} 天`);

// ---- 共用畫面 ----
function screen(name) {
  app.dataset.screen = name;
  for (const s of ['load', 'home', 'play', 'end']) $('s-' + s).hidden = s !== name;
  if (name !== 'play') delete app.dataset.wall;
  dots(name === 'play' ? R.length : -1);
}
function dots(nowAt) {
  $('dots').replaceChildren(...Array.from({ length: C.DOORS }, (_, i) => el('li', R[i] ? 't' + R[i].t : i === nowAt ? 'now' : '')));
}
function muteLabel() { $('mute').textContent = S.muted ? '靜音中' : '聲音開'; $('mute').setAttribute('aria-pressed', String(S.muted)); }
$('mute').onclick = () => { S.wake(); S.setMuted(!S.muted); muteLabel(); S.play('tap'); };
$('home').onclick = () => { if (Q_OPEN()) { ask('要先離開嗎？', '這扇門的時間會繼續走，跳過的話算沒推開。', '留在門口'); return; } S.play('tap'); if (R.length >= C.DOORS) $('s-end').scrollTop = 0; else showHome(); };

// 鍵盤打開時可用高度會變小，整個畫面跟著縮，輸入框永遠在鍵盤上面
let full = 0, fullW = 0;
function fit() {
  const v = window.visualViewport, h = v ? v.height * v.scale : innerHeight;
  if (innerWidth !== fullW) { fullW = innerWidth; full = 0; }
  full = Math.max(full, h, document.documentElement.clientHeight);
  app.style.setProperty('--vh', Math.round(h) + 'px');
  app.style.top = v && v.scale === 1 ? Math.round(v.offsetTop) + 'px' : '0';
  // 鍵盤會讓直拿的手機看起來「寬比高大」，所以用鍵盤沒開時的高度判斷是不是橫拿
  app.classList.toggle('wide', innerWidth > full * 1.1 && full <= 560);
  app.classList.toggle('tiny', h < 275);   // 小手機開鍵盤：門畫不下，只留題目和輸入框
  app.classList.toggle('kb', document.activeElement === $('inp') && (h < full * 0.78 || h < 260));
}
if (window.visualViewport) { visualViewport.addEventListener('resize', fit); visualViewport.addEventListener('scroll', fit); }
addEventListener('resize', fit);
$('inp').addEventListener('focus', () => setTimeout(fit, 60)); $('inp').addEventListener('blur', () => setTimeout(fit, 60));

// 門的 SVG 裡有共用花紋（url(#…)）。首頁藏起來時同名的花紋會失效，所以每畫一次就換一組名字
let uid = 0;
const fresh = (svg) => { const u = '-' + (++uid); return svg.replace(/(\bid="|url\(#)([\w-]+)/g, `$1$2${u}`); };

// ---- 首頁 ----
$('street').innerHTML = A.DOORS_ART.map((d, i) => `<div class="mini" style="animation-delay:${i * 0.07}s">${d.leaves.map(fresh).join('')}</div>`).join('');
function showHome() {
  screen('home');
  const k = R.length;
  $('start').textContent = k ? `繼續敲第 ${k + 1} 扇門` : '敲第一扇門';
  $('h-note').textContent = locked ? `「${locked}」要用買到的完整連結才打得開。先玩今天的五扇門吧。` : pack ? `${pack.title}：${pack.note}` : `${label()}${day === now ? '，大家今天敲的是同一組門' : '（舊的門）'}。每扇 30 秒，免費、不用登入。`;
  offer('h-offer', locked || (pack && pack.k) ? '' : 'cdhome');   // 已經買了的人不推銷
  $('h-friend').hidden = friend == null;
  if (friend != null) $('h-friend').textContent = `你朋友住在冷門街 ${friend} 號，換你了`;
}
$('start').onclick = () => {
  S.wake();
  if (!R.length) { save[gid] = { r: [], at: now }; log('coldoor'); }
  knock();
};

// ---- 一扇門 ----
let door = null, item = null, retrying = false, tried = [], endAt = 0, timer = 0, lastSec = -1, first = null, busy = false;
const Q_OPEN = () => endAt > 0;
function knock() {               // 一定要在點擊當下直接叫：手機才肯跳出鍵盤
  const i = R.length; door = doors[i]; item = null; first = null; retrying = false; tried = [];
  screen('play');
  const art = A.DOORS_ART[i];
  app.dataset.wall = art.wall;
  $('p-no').textContent = `${label()}　第 ${i + 1} 扇`;
  $('p-q').textContent = door.q; $('p-note').textContent = door.note;
  $('doorway').className = art.kind; $('slip').hidden = true;
  $('leaves').innerHTML = art.leaves.map((s) => `<div>${fresh(s)}</div>`).join('');
  $('room').innerHTML = '';
  askNow(C.TIME); S.play('knock'); anim('knock');
}
function askNow(sec) {
  busy = false;
  $('verdict').hidden = true; $('form').hidden = false; $('inp').value = ''; say('');
  $('skip').textContent = retrying ? '放棄這次（這扇門歸零）' : '想不到，跳過這扇';
  $('lamps').replaceChildren(...Array.from({ length: sec }, () => el('i')));
  endAt = Date.now() + sec * 1000; lastSec = -1;
  clearInterval(timer); timer = setInterval(tick, 200); tick();
  $('inp').focus({ preventScroll: true }); fit();
}
function tick() {
  const left = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
  if (left === lastSec) return; lastSec = left;
  $('sec').textContent = left;
  [...$('lamps').children].forEach((x, i) => x.classList.toggle('off', i >= left));
  $('panel').classList.toggle('hurry', left <= 5);
  if (left <= 5 && left > 0) S.play('tick');
  if (!left) {
    const n = tried.length; const v = $('inp').value;
    if (v.trim() && !zhuyin(v)) { const j = C.judge(door, v); if (j.ok && j.ok !== first) { accept(j.ok); return; } } // 字已經打對、只差沒按：算他推開
    miss(n ? '沒推開' : '時間到');
  }
}
const stop = () => { clearInterval(timer); endAt = 0; $('panel').classList.remove('hurry'); };
function anim(cls) { const d = $('doorway'); d.classList.remove(cls); void d.offsetWidth; d.classList.add(cls); }
$('doorway').addEventListener('animationend', (e) => { if (e.target === $('doorway')) $('doorway').classList.remove('no', 'knock'); });
function say(text, near) {
  const m = $('msg'); m.replaceChildren(); m.classList.toggle('long', text.length > 22);
  if (near) { const b = el('button', '', `「${near.names[0]}」`); b.type = 'button'; b.onpointerdown = (e) => e.preventDefault(); b.onclick = () => { if (Q_OPEN()) accept(near); }; m.append('你是說 ', b, ' 嗎？'); } else m.textContent = text;
}
const zhuyin = (s) => /[\u3105-\u312f\u02ca\u02c7\u02cb\u02d9]/.test(s);

// 注音、拼音還在選字時按 Enter 是「選字」，不能當成送出（Safari 送出的 Enter 只認得出 keyCode 229）
let imeEnter = 0;
$('inp').addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.isComposing || e.keyCode === 229)) imeEnter = Date.now(); });
$('push').addEventListener('pointerdown', (e) => e.preventDefault()); // 按「推門」不要讓鍵盤收起來
$('form').addEventListener('submit', (e) => {
  e.preventDefault();
  if (!Q_OPEN() || Date.now() - imeEnter < 60) return;
  const text = $('inp').value.trim();
  if (!text) { say('先打一個答案'); $('inp').focus({ preventScroll: true }); return; }
  if (zhuyin(text)) { say('注音還沒選字，選好再推'); $('inp').focus({ preventScroll: true }); return; }
  const j = C.judge(door, text);
  if (j.ok) {
    if (j.ok === first) { refuse('剛剛答過了，換一個'); return; }
    accept(j.ok); return;
  }
  if (j.near && j.near !== first) { refuse('', j.near); return; }
  if (j.empty) { say('先打一個答案'); return; }
  if (!j.wrong && !tried.includes(text)) tried.push(text.slice(0, 24));
  refuse(j.wrong || `推不動，「${text.slice(0, 10)}」不在我們的名單上`);
});
function refuse(text, near) { say(text, near); S.play('no'); anim('no'); try { navigator.vibrate && navigator.vibrate(40); } catch { /* 沒有震動 */ } if (!near) $('inp').value = ''; $('inp').focus({ preventScroll: true }); }
$('skip').onclick = () => { if (Q_OPEN()) miss('跳過了'); };

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function accept(it) {
  stop(); busy = true; item = it; $('inp').blur(); $('inp').value = '';
  const i = R.length, mine = door, T = C.TIERS[it.t];
  $('form').hidden = true;
  $('room').innerHTML = A.room(it.t, day * 7 + i + it.names[0].charCodeAt(0));
  await wait(140);
  $('doorway').classList.add('open'); S.play('open' + i);
  await wait(i === 4 ? 850 : 620);
  if (it.t === 5) $('doorway').classList.add('cold');
  S.play('tier' + it.t);
  if (door !== mine) return;
  $('v-name').textContent = `${T.name}・${T.people ? T.people + ' 個人' : '沒有人'}`; $('v-name').className = 't' + it.t;
  countUp($('v-score'), T.score, '+');
  $('v-ans').textContent = it.names[0]; $('v-line').textContent = T.line;
  const can = !retrying && it.t < 5;
  $('again').hidden = !can;
  $('next').textContent = `收下 ${T.score} 分`;
  $('v-tip').textContent = can ? '再推一次：15 秒想一個更冷的，沒推開就變 0 分。' : '';
  $('verdict').hidden = false; busy = false;
}
function miss(why) {
  stop(); busy = false; item = null; $('inp').blur(); $('form').hidden = true;
  S.play('shut'); anim('no');
  $('slip').textContent = first ? '敲太多次，人家睡了' : '沒有人應門'; $('slip').hidden = false;
  $('v-name').textContent = why; $('v-name').className = 't0'; $('v-score').textContent = '+0';
  $('v-ans').textContent = first ? `「${first.names[0]}」的 ${C.TIERS[first.t].score} 分沒了` : '這扇門沒推開';
  $('v-line').textContent = '門後有什麼，五扇敲完再告訴你。';
  $('again').hidden = true; $('v-tip').textContent = '';
  $('next').textContent = R.length + 1 < C.DOORS ? '敲下一扇門' : '看我住幾號';
  $('verdict').hidden = false;
}
$('again').onclick = () => {
  if (busy || !item) return;
  first = item; retrying = true; item = null;
  S.play('shut'); $('doorway').classList.remove('open', 'cold');
  askNow(C.RETRY_TIME); say('想一個更冷的');
};
$('next').onclick = () => {
  if (busy || $('verdict').hidden) return;
  $('verdict').hidden = true;            // 連點兩下也只算一次
  R.push({ t: item ? item.t : 0, name: item ? item.names[0] : '', tried: tried.slice(0, 6), ...(first ? { had: first.names[0] } : {}) });
  save[gid] = { ...(save[gid] || { at: now }), r: R }; store();
  if (R.length < C.DOORS) knock(); else { log('coldoorend'); showEnd(true); }
};
function countUp(node, to, pre = '') {
  const t0 = performance.now(), D = 650;
  const step = (t) => { const k = Math.min(1, Math.max(0, (t - t0) / D)); node.textContent = pre + Math.round(to * (1 - (1 - k) ** 3)); if (k < 1) requestAnimationFrame(step); };
  node.textContent = pre + to; if (!matchMedia('(prefers-reduced-motion: reduce)').matches) requestAnimationFrame(step);
}

// ---- 結果 ----
let score = 0;
const shareLink = () => `${HOME}?${pack ? 'pack=' + pack.id + (pack.k ? '&k=' + pack.k : '') : 'd=' + day}&v=${score}`;
const shareFull = () => `${C.shareText(day, R).replace(/^.*\n/, `開冷門 ${label()}\n`)}\n${shareLink()}`;
function streak() {
  let n = 0; const ok = (d) => { const s = save['d' + d]; return s && s.at === d && results('d' + d).length >= C.DOORS; };
  for (let d = ok(now) ? now : now - 1; d > 0 && ok(d); d--) n++;
  return n;
}
function showEnd(fresh) {
  score = C.scoreOf(R); const g = C.gradeOf(score);
  screen('end'); $('s-end').scrollTop = 0;
  $('e-day').textContent = `開冷門　${label()}`;
  $('e-grade').textContent = g.name; $('e-say').textContent = g.say;
  if (fresh) { countUp($('e-score'), score); S.play('end'); } else $('e-score').textContent = score;
  $('e-friend').hidden = friend == null;
  if (friend != null) $('e-friend').textContent = friend < score ? `你朋友住 ${friend} 號，你比較冷` : friend > score ? `你朋友住 ${friend} 號，比你還冷` : `你朋友也住 ${friend} 號，你們是鄰居`;
  $('sh-msg').textContent = ''; $('sh-img').hidden = true;
  const t = shareFull();
  $('sh-line').href = 'https://line.me/R/share?text=' + encodeURIComponent(t);
  $('sh-th').href = 'https://www.threads.net/intent/post?text=' + encodeURIComponent(t);
  $('e-list').replaceChildren(...doors.map(rowOf));
  const missed = R.flatMap((r, i) => (r.tried || []).map((x) => `${doors[i].q}：${x}`));
  $('e-mail').href = `mailto:${MAIL}?subject=${encodeURIComponent('開冷門 ' + label() + ' 答案回報')}&body=${encodeURIComponent(missed.length ? '我覺得這些應該算對：\n' + missed.join('\n') : '我覺得這個答案應該算對：\n')}`;
  $('e-streak').textContent = pack ? '' : streak() > 1 ? `你已經連續 ${streak()} 天來敲門了。` : '';
  $('pack').textContent = pack ? '玩今天的門' : '玩尾牙包'; $('pack').href = pack ? './' : '?pack=weiya';
  // 題目盒入口在門牌正下方，取代那句鼓勵的話。買來的題目包不推銷，照樣顯示鼓勵的話
  const sell = !(pack && pack.k); $('e-say').hidden = sell;
  $('eo-t').textContent = pack ? '下一輪換新題，盒裡 40 題都跟這包不同。' : '下次聚餐，印張桌卡，整桌掃碼就能玩。';
  $('eo-go').textContent = pack ? '買派對題目盒｜8 包 NT$149' : '看 8 包例題｜NT$149'; $('eo-go').href = pack ? 'box/#buy' : 'box/#packs';
  offer('e-offer', sell ? (pack ? 'cdpack' : 'cdday') : '');
  $('old').textContent = pack ? '再玩一次這包' : '舊的門';
  count();
}
function rowOf(d, i) {
  const r = R[i], li = el('li'), box = el('details'), sum = el('summary'), txt = el('span'), more = el('div', 'more');
  txt.append(el('small', '', d.q), el('b', '', r.name || '沒推開'));
  sum.append(el('i', 't' + r.t, r.t ? C.TIERS[r.t].score : 0), txt, el('em', '', '還有誰'));
  const line = (t) => {
    const all = d.items.filter((x) => x.t === t && x.names[0] !== r.name).map((x) => x.names[0]); if (!all.length) return;
    const n = 5, off = (day * 13 + i * 5) % all.length;   // 每天換一批看，不會永遠是前幾個
    const p = el('p'); p.append(el('b', 't' + t, C.TIERS[t].name), [...all.slice(off), ...all.slice(0, off)].slice(0, n).join('、')); more.append(p);
  };
  [5, 4, 3, 2, 1].forEach(line);
  if (r.had) more.append(el('p', '', `你本來答「${r.had}」，又推了一次。`));
  if (r.tried && r.tried.length) more.append(el('p', '', `我們沒收到的：${r.tried.join('、')}`));
  box.append(sum, more); li.append(box); return li;
}
let cd = 0;
function count() {
  clearInterval(cd);
  const f = () => {
    if (app.dataset.screen !== 'end') { clearInterval(cd); return; }
    if (C.dayNo(C.today()) !== now) { clearInterval(cd); const b = el('button', 'btn main', '新的五扇門來了'); b.type = 'button'; b.onclick = () => { location.href = './'; }; $('e-count').replaceChildren(b); return; }
    const s = Math.floor(C.msToMidnight() / 1000), p = (x) => String(x).padStart(2, '0');
    $('e-count').textContent = `下一組門 ${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)} 後打開`;
  };
  if (pack) { $('e-count').textContent = '每天還有一組新的五扇門'; return; }
  f(); cd = setInterval(f, 1000);
}
for (const id of ['sh-line', 'sh-th']) $(id).addEventListener('click', () => log('coldoorshare'));
$('sh-copy').onclick = async () => {
  log('coldoorshare'); const ok = SH && await SH.copyText(shareFull());
  $('sh-msg').textContent = ok ? '複製好了，貼給朋友就可以。' : `這裡不能自動複製，網址是 ${shareLink()}`;
};
$('sh-pic').onclick = async () => {
  log('coldoorshare'); $('sh-pic').disabled = true;
  try {
    const cv = await card(), img = $('sh-img');
    const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
    img.src = URL.createObjectURL(blob); img.hidden = false;
    const file = new File([blob], 'coldoor.png', { type: 'image/png' });
    if (matchMedia('(pointer:coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file] });
    else { const a = el('a'); a.href = img.src; a.download = 'coldoor.png'; a.click(); }
    $('sh-msg').textContent = '圖在下面，長按也可以存。';
  } catch (e) { $('sh-msg').textContent = e && e.name === 'AbortError' ? '圖在下面，長按也可以存。' : '圖沒做出來，先截圖吧。'; }
  $('sh-pic').disabled = false;
};
// 成績圖：1080×1350，只有題目和冷熱，不寫答案（朋友還沒玩）
async function card() {
  const F = '"WDXL Lubrifont TC","Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif', B = '"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif';
  const g = C.gradeOf(score), text = '開冷門冷門街號0123456789' + g.name;
  try { await Promise.race([document.fonts.load(`100px "WDXL Lubrifont TC"`, text), wait(2500)]); } catch { /* 用系統字 */ }
  const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1350; const c = cv.getContext('2d');
  const wall = c.createRadialGradient(540, 420, 60, 540, 520, 900); wall.addColorStop(0, '#574772'); wall.addColorStop(1, '#2b2438'); c.fillStyle = wall; c.fillRect(0, 0, 1080, 1350);
  c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  c.save(); c.shadowColor = '#ff7a2f'; c.shadowBlur = 50; c.fillStyle = '#ffe9a8'; c.font = `130px ${F}`; c.fillText('開冷門', 540, 190); c.restore();
  const rr = (x, y, w, h, r, fill) => { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); if (fill) { c.fillStyle = fill; c.fill(); } };
  c.save(); c.shadowColor = '#0008'; c.shadowBlur = 30; c.shadowOffsetY = 14; rr(90, 260, 900, 400, 18, '#0c6a63'); c.restore();
  rr(106, 276, 868, 368, 10); c.lineWidth = 6; c.strokeStyle = '#fff'; c.stroke();
  c.fillStyle = '#fff'; c.font = `700 36px ${B}`; c.fillText(label(), 540, 344);
  c.font = `190px ${F}`; const w = c.measureText(String(score)).width; c.font = `92px ${F}`; const a = c.measureText('冷門街').width, z = c.measureText('號').width;
  let x = 540 - (a + w + z + 50) / 2; c.textAlign = 'left'; c.fillText('冷門街', x, 528); x += a + 25; c.font = `190px ${F}`; c.fillText(score, x, 540); x += w + 25; c.font = `92px ${F}`; c.fillText('號', x, 528);
  c.textAlign = 'center'; c.font = `700 48px ${B}`; c.fillText(g.name, 540, 612);
  const col = ['#15121b', '#e2564a', '#f0983f', '#f5d04a', '#5b9fd0', '#d9f4fc'];
  doors.forEach((d, i) => {
    const y = 712 + i * 98, t = R[i].t; rr(90, y, 900, 84, 10, '#fff'); rr(90, y, 130, 84, 10, col[t]); c.fillRect(150, y, 70, 84);
    c.fillStyle = t ? '#221c2c' : '#fff'; c.font = `52px ${F}`; c.fillText(t ? C.TIERS[t].score : 0, 155, y + 61);
    c.textAlign = 'left'; c.fillStyle = '#221c2c'; c.font = `700 32px ${B}`; c.fillText(d.q, 246, y + 54, 520); c.textAlign = 'right'; c.font = `700 30px ${B}`; c.fillText(t ? C.TIERS[t].name : '沒推開', 966, y + 53); c.textAlign = 'center';
  });
  c.fillStyle = '#fff'; c.font = `700 34px ${B}`; c.fillText('越少人想到的答案，分數越高', 540, 1262); c.font = `500 32px ${B}`; c.fillText('sasa-games.web.app/coldoor', 540, 1310);
  return cv;
}

// ---- 說明、舊的門 ----
let back = null;
function sheet(title, nodes, ok = '好') { back = document.activeElement; $('sheet-t').textContent = title; $('sheet-body').replaceChildren(...nodes); $('sheet-x').textContent = ok; $('sheet').hidden = false; $('sheet-box').scrollTop = 0; $('sheet-x').focus({ preventScroll: true }); }
const ask = (t, body, ok) => sheet(t, [el('p', '', body)], ok);
function closeSheet() { $('sheet').hidden = true; if (Q_OPEN()) $('inp').focus({ preventScroll: true }); else if (back) back.focus({ preventScroll: true }); }
$('sheet-x').onclick = () => { S.play('tap'); closeSheet(); };
$('sheet').onclick = (e) => { if (e.target === $('sheet')) closeSheet(); };
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('sheet').hidden) closeSheet(); });
$('help').onclick = () => {
  S.play('tap');
  const tb = el('table');
  C.TIERS.forEach((t) => { if (!t) return; const tr = el('tr'); tr.append(el('td', '', t.name), el('td', '', t.people ? `門後 ${t.people} 個人` : '門後沒有人'), el('td', '', `${t.score} 分`)); tb.append(tr); });
  sheet('怎麼玩', [
    el('p', '', '每扇門有一個題目。30 秒內打出一個對的答案，按「推門」，門就會開。'), tb,
    el('p', '', '答錯不扣分，只是花時間，可以一直試。'),
    el('p', '', '覺得太熱門，可以再推一次：15 秒內再打一個更冷的答案。沒推開的話，這扇門變 0 分。'),
    el('p', '', '冷熱是我們編輯估的，不是真人投票。每天半夜 12 點換新的五扇門。')], '知道了');
};
$('old').onclick = () => {
  S.play('tap');
  if (pack) { R = []; save[gid] = { r: [], at: now }; store(); showHome(); return; }
  const list = el('div', 'days');
  for (let d = now - 1; d >= Math.max(1, now - 14); d--) {
    const r = results('d' + d), a = el('a', 'btn'); a.href = `?d=${d}`;
    a.append(el('span', '', `第 ${d} 天（${C.dateOf(d).slice(5).replace('-', '/')}）`), el('span', '', r.length >= C.DOORS ? `${C.scoreOf(r)} 號` : r.length ? '敲到一半' : '還沒敲')); list.append(a);
  }
  if (day !== now) { const a = el('a', 'btn', '回到今天的門'); a.href = './'; list.prepend(a); }
  sheet('舊的門', [el('p', '', list.children.length ? '漏掉的可以補敲。補敲不算連續天數。' : '今天是第一天，還沒有舊的門。明天再來就會出現在這裡。'), list], '關上');
};

muteLabel(); fit();
load().catch(() => { $('load-msg').textContent = '門牌沒有載下來。檢查一下網路，再重新整理。'; });
