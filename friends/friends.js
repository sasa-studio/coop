// 夥伴介紹頁。內容全部來自 members.json：加新成員只要多一筆資料和一組圖（tests/add_member.py 會做），這裡和版面不用改。
import { zodiacOf, birthdayText } from './zodiac.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const FACES = [['normal', '平常'], ['laugh', '大笑'], ['sad', '難過'], ['surprised', '嚇到']];

const { members, bonds, games, goods } = await (await fetch('members.json?v=3')).json();
const byId = new Map(members.map((m) => [m.id, m]));
const art = (m, face) => `art/${m.id}/${face}.webp`;
let now = null, face = 'normal', lineNo = 0;

// ---- 排排站 ----
for (const m of members) {
  const img = el('img', { src: art(m, 'mini'), alt: '', draggable: false });
  const a = el('a', { href: `#${m.id}`, id: `pick-${m.id}` }, img, el('b', { textContent: m.name }));
  a.style.setProperty('--s', m.scale);
  if (m.sink) { a.className = 'sunk'; a.style.setProperty('--sink', m.sink); }
  $('line').append(a);
}

function replay(node, cls) { node.classList.remove(cls); void node.offsetWidth; node.classList.add(cls); }

// 對話框：折行以後框要貼著字，不要右邊空一截
function talk(text) {
  const b = $('bubble'), r = document.createRange();
  b.classList.remove('pop'); // 動畫縮放中量到的寬度不準
  b.style.width = ''; b.textContent = text;
  r.selectNodeContents(b);
  const pad = parseFloat(getComputedStyle(b).paddingLeft) * 2;
  b.style.width = `${Math.ceil(r.getBoundingClientRect().width + pad) + 1}px`;
  replay(b, 'pop');
}
const say = () => talk(now.lines[lineNo % now.lines.length]);

function setFace(f, anim = 'boing') {
  face = f;
  const pic = $('pic'), who = now;
  const next = new Image();
  next.src = art(now, f);
  // 圖解碼完才換，不會閃一下空白
  next.decode().catch(() => {}).then(() => {
    if (now !== who || face !== f) return;
    pic.src = next.src;
    pic.alt = `${now.name}（${FACES.find(([k]) => k === f)[1]}）`;
    $('figure').classList.remove('pop', 'boing');
    replay($('figure'), anim);
  });
  for (const b of $('faces').children) b.setAttribute('aria-pressed', String(b.dataset.face === f && !three));
}

// 一張圖、一個名字、一行說明的連結（遊戲和商品共用）；外面的網站開新分頁
const tile = ({ name, url, img }, text) => el('li', {}, el('a', { href: url, ...(url.startsWith('http') && { target: '_blank', rel: 'noopener' }) },
  el('img', { src: img, alt: '', loading: 'lazy' }), el('div', {}, el('b', { textContent: name }), el('span', { textContent: text }))));

function show(id, first) {
  const m = byId.get(id) || members[0];
  if (m === now) return;
  now = m; lineNo = 0;
  close3d();
  const root = document.documentElement;
  root.style.setProperty('--bg', m.color); root.style.setProperty('--sand', m.sand);
  root.style.setProperty('--on', m.dark ? '#fff' : 'var(--ink)');
  document.body.classList.toggle('dark', !!m.dark);
  document.querySelector('meta[name=theme-color]').content = m.color;
  document.title = first && !location.hash ? document.title : `${m.name}｜沙沙與朋友們`;

  $('name').textContent = m.name;
  $('species').textContent = [m.species, m.role].filter(Boolean).join('，');
  $('intro').textContent = m.intro;
  $('traits').replaceChildren(...m.traits.map((t) => el('li', { textContent: t })));
  const born = [m.birthday && `生日 ${birthdayText(m.birthday)}`, m.zodiac || zodiacOf(m.birthday)].filter(Boolean).join('，');
  $('born').hidden = !born; $('born').textContent = born;
  $('figure').setAttribute('aria-label', `戳一下${m.name}`);

  $('faces').replaceChildren(...FACES.map(([k, t]) => el('button', { type: 'button', textContent: t, onclick: () => { close3d(); setFace(k); } })));
  FACES.forEach(([k], i) => { $('faces').children[i].dataset.face = k; });
  if (m.model) { const b = el('button', { type: 'button', textContent: '3D', onclick: open3d }); b.dataset.face = '3d'; b.setAttribute('aria-label', `看 3D 的${m.name}`); $('faces').append(b); }
  setFace('normal', 'pop'); say(); document.fonts.ready.then(() => { if (first && now === m && !lineNo) say(); });

  for (const a of $('line').children) a.removeAttribute('aria-current');
  const pick = $(`pick-${m.id}`); pick.setAttribute('aria-current', 'true');
  $('line').scrollTo({ left: pick.offsetLeft - ($('line').clientWidth - pick.offsetWidth) / 2, behavior: first ? 'auto' : 'smooth' });

  // 交情：每一對只寫一次，兩邊的頁面都會出現
  const mine = bonds.filter((b) => b.who.includes(m.id)).map((b) => ({ text: b.text, m: byId.get(b.who.find((x) => x !== m.id)) })).filter((b) => b.m);
  document.querySelector('.more').classList.toggle('many', mine.length > 5);
  $('bonds').parentElement.hidden = !mine.length;
  $('bonds-title').textContent = `${m.name}和誰要好`;
  $('bonds').replaceChildren(...mine.map(({ m: o, text }) => {
    const i = el('i', {}, el('img', { src: art(o, 'mini'), alt: '', loading: 'lazy' })); i.style.setProperty('--c', o.color);
    return el('li', {}, el('a', { href: `#${o.id}` }, i, el('div', {}, el('b', { textContent: o.name }), el('span', { textContent: text }))));
  }));
  const at = m.games.filter((g) => games[g.id]);
  $('games').parentElement.hidden = !at.length;
  $('games-title').textContent = `在哪裡遇得到${m.name}`;
  $('games').replaceChildren(...at.map((g) => tile(games[g.id], `${games[g.id].kind}。${g.note}。`)));
  // 把他帶回家：這一位有出現的貼圖和商品，沒有就不顯示
  const buy = (m.goods || []).map((id) => goods[id]).filter(Boolean);
  $('goods').parentElement.hidden = !buy.length;
  $('goods-title').textContent = `把${m.name}帶回家`;
  $('goods').replaceChildren(...buy.map((g) => tile(g, g.text)));
}

function go(d) { const i = members.indexOf(now); location.hash = members[(i + d + members.length) % members.length].id; }

// ---- 戳一下：換一句話，順便換表情 ----
$('figure').onclick = () => { if (swiped) return; lineNo++; say(); setFace(face === 'laugh' ? 'normal' : 'laugh'); };
$('prev').onclick = () => go(-1);
$('next').onclick = () => go(1);
addEventListener('keydown', (e) => { if (e.altKey || e.ctrlKey || e.metaKey) return; if (e.key === 'ArrowLeft') go(-1); else if (e.key === 'ArrowRight') go(1); });
// 左右滑換人（看 3D 的時候是轉模型）
let start = null, swiped = false;
$('stage').addEventListener('pointerdown', (e) => { swiped = false; start = e.target === $('view') || e.pointerType === 'mouse' ? null : { x: e.clientX, y: e.clientY }; });
$('stage').addEventListener('pointerup', (e) => {
  if (!start) return;
  const dx = e.clientX - start.x, dy = e.clientY - start.y; start = null;
  if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) { swiped = true; go(dx < 0 ? 1 : -1); }
});
addEventListener('hashchange', () => {
  const before = now; show(location.hash.slice(1));
  // 從下面的「和誰要好」點過來，要回到上面才看得到人
  if (now !== before && scrollY > innerHeight * .4) scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
});

// ---- 3D：按了才下載（引擎加一位約 2 MB），換人就關掉 ----
let three = null, viewer = null;
async function open3d() {
  const m = now, btn = document.querySelector('[data-face="3d"]');
  if (three || btn.disabled) return;
  btn.disabled = true; btn.textContent = '讀取中';
  try {
    viewer ||= await (await import('./viewer3d.js?v=3')).createViewer($('view'));
    await viewer.load(m.model);
    if (now !== m) return;
    three = m;
    $('view').hidden = false; $('stage').classList.add('three');
    viewer.start();
    talk('拖著我轉一圈看看');
    for (const b of $('faces').children) b.setAttribute('aria-pressed', String(b === btn));
  } catch (err) {
    console.warn('3D 開不起來', err);
    if (now === m) talk('3D 現在開不起來，等一下再試');
  } finally { btn.disabled = false; btn.textContent = '3D'; }
}
function close3d() {
  if (!three) return;
  three = null; viewer.stop();
  $('view').hidden = true; $('stage').classList.remove('three');
}

show(location.hash.slice(1), true);
