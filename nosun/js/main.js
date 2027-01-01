// 流程與操作：點卡片再點場地，或直接把卡片拖到場地上。
import { create } from './sim.js?v=1';
import * as R from './render.js?v=2';
import * as A from './audio.js?v=1';
// 介面倍率：以 720 高為準放大（手機是 1）；樣式表全用 rem，跟著這裡走
const rem = () => 16 * Math.max(1, Math.min(2, Math.min(innerWidth, innerHeight) / 720)), uiScale = () => { document.documentElement.style.fontSize = `${rem()}px`; }; uiScale();
const $ = (q) => document.querySelector(q), D = await (await fetch('data/game.json?v=1')).json(), KEY = 'sasa-nosun-v1', TEST = new URLSearchParams(location.search).has('test');
let sv = { best: {}, seen: {} }; try { sv = { ...sv, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* 無痕 */ } const save = () => { try { localStorage.setItem(KEY, JSON.stringify(sv)); } catch { /* 無痕 */ } };
let S = null, lv = 0, mode = 'load', sel = null, aim = null, t = 0, hintT = 0, over = 0, drag = null;
const hit = (c) => { if (!TEST) import('../../js/shop_count.js?v=1').then((m) => m.hit(c)).catch(() => {}); };
const setMode = (m) => { mode = m; document.body.dataset.mode = m; for (const k of ['title', 'tear', 'end', 'pause']) $('#' + k).hidden = k !== m; };
const hint = (s, sec = 5) => { $('#hint').textContent = s; $('#hint').classList.add('on'); hintT = sec; };

const short = () => innerHeight < 440 && innerWidth > innerHeight;
function box() { if (mode === 'title' || mode === 'load') return { x: 0, y: 0, w: innerWidth, h: innerHeight }; if (short()) return { x: 18, y: 58, w: innerWidth - 182, h: innerHeight - 72 }; const d = $('#deck').offsetHeight || 118, e = rem(), m = innerWidth > innerHeight ? 2.4 * e : 0.9 * e; return { x: m, y: (innerWidth > innerHeight ? 4.5 : 6.2) * e, w: innerWidth - m * 2, h: innerHeight - (innerWidth > innerHeight ? 6 : 7.8) * e - d }; }
const shape = () => { const b = box(); return b.w / b.h > 1.15 ? 'wide' : 'tall'; }, layout = () => S && R.fit(S.A, box());
addEventListener('resize', () => { uiScale(); layout(); });

function deck() {
  const el = $('#cards'); el.innerHTML = ''; el.classList.toggle('many', S.L.deck.length > 6); S.L.deck.forEach((k, i) => { const b = document.createElement('button'); b.className = 'card'; b.dataset.k = k; b.dataset.need = ''; b.innerHTML = `<s>${D.mobs[k].cost}</s><img src="${R.src(k)}" alt=""><b>${D.mobs[k].short}</b>`; b.title = D.mobs[k].tip; el.append(b); grab(b, k); });
}
function select(k) { sel = k; aim = k ? { k, x: null, y: null, ok: false } : null; document.querySelectorAll('.card').forEach((e) => e.classList.toggle('sel', e.dataset.k === k)); $('#eye').classList.toggle('sel', k === 'eye'); }
// 搖頭；雨水不夠就在卡片上寫還差多少
const lack = (k) => k === 'eye' ? 0 : Math.max(0, Math.ceil((D.mobs[k].cost - S.ink) * 10) / 10);
const nope = (k) => { const e = k === 'eye' ? $('#eye') : $(`.card[data-k=${k}]`), n = lack(k); if (k !== 'eye') e.dataset.need = n && !lesson ? `還差 ${n}` : ''; e.classList.remove('no'); void e.offsetWidth; e.classList.add('no'); A.play('no'); };
function grab(b, k) {
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); A.unlock(); if (mode !== 'play') return; if (k === 'eye' && S.rage < S.rageNeed) { nope(k); hint('颱風眼要等怒氣滿。打中他、或妖怪被打倒，都會累積', 3); return; } if (lesson && lesson.lock.includes(k)) { nope(k); hint('先用水滴試試看，其他的等一下就來', 2.5); return; } const poor = lack(k); if (poor) nope(k); drag = { k, x: e.clientX, y: e.clientY, far: false, was: sel === k }; select(k); A.play('tap'); if (!lesson && !sv.seen['tip_' + k]) { sv.seen['tip_' + k] = 1; save(); hint(D.mobs[k].tip, 4.5); } });
}
grab($('#eye'), 'eye'); $('#eye img').src = R.src('eye');
// 太靠近他的話，自動推到圈圈外面，不用重點一次
function spot(k, px, py) { let [x, y] = R.toWorld(px, py); const h = S.hero, m = 30 / R.V.k; if (x < -m || y < -m || x > S.A.w + m || y > S.A.h + m) return { k, x: null, y: null, ok: false }; x = Math.max(16, Math.min(S.A.w - 16, x)); y = Math.max(16, Math.min(S.A.h - 16, y)); const d = Math.hypot(x - h.x, y - h.y) || 1; if (d < D.safe + 3) { x = h.x + (x - h.x) / d * (D.safe + 5); y = h.y + (y - h.y) / d * (D.safe + 5); } return { k, x, y, ok: !S.why(k, x, y) }; }
function put(px, py) {
  if (!sel || mode !== 'play') return; const k = sel, a = spot(k, px, py); if (a.x == null) return; const w = S.drop(k, a.x, a.y);
  if (w) { nope(k); if (w === 'ink') hint(`雨水還差 ${lack(k)} 滴，等它積一下`, 1.8); else if (w === 'near' || w === 'out') hint('他離牆太近了，換一邊丟', 1.6); return; }
  A.play(k === 'eye' ? 'eye' : 'drop'); if (k === 'eye') select(null); if (lesson?.step < 2) { lesson.step = 2; lesson.t = S.t; finger(null); hint('很好！他會跑、也會還手，再丟幾隻', 5); } if (!sv.seen.drop) { sv.seen.drop = 1; save(); if (!lesson) $('#hint').classList.remove('on'); }
}
const overDeck = (e) => e.target.closest?.('#deck,#hud');
addEventListener('pointermove', (e) => { if (mode !== 'play') return; if (drag && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 14) drag.far = true; if (sel && (drag?.far || !drag && (e.pointerType === 'mouse' || e.buttons))) { const el = document.elementFromPoint(e.clientX, e.clientY); aim = el?.closest('#deck,#hud') ? { k: sel, x: null, ok: false } : spot(sel, e.clientX, e.clientY); } });
addEventListener('pointerup', (e) => { if (drag) { const d = drag; drag = null; if (d.far) { const el = document.elementFromPoint(e.clientX, e.clientY); if (!el?.closest('#deck,#hud')) put(e.clientX, e.clientY); if (e.pointerType !== 'mouse' && aim) aim.x = null; } else if (d.was) select(null); return; } });
addEventListener('pointercancel', () => { drag = null; if (aim) aim.x = null; });
R.cv.addEventListener('pointerdown', (e) => { A.unlock(); if (mode !== 'play') return; if (!sel) { hint('先點下面一張妖怪卡', 2); return; } aim = spot(sel, e.clientX, e.clientY); put(e.clientX, e.clientY); if (e.pointerType !== 'mouse' && aim) aim.x = null; });
addEventListener('keydown', (e) => { if (e.repeat) return; if (mode === 'play') { const k = S.L.deck[+e.key - 1]; if (k) { if (lesson?.lock.includes(k)) nope(k); else select(sel === k ? null : k); } else if (e.key === 'e' || e.key === 'E') { if (S.rage >= S.rageNeed) select('eye'); else nope('eye'); } else if (e.key === 'Escape' || e.key === 'p') pause(); } else if (mode === 'pause' && (e.key === 'Escape' || e.key === 'p')) resume(); else if (mode === 'tear' && +e.key >= 1) document.querySelectorAll('.perk')[+e.key - 1]?.click(); });
addEventListener('contextmenu', (e) => e.preventDefault());

// 第一場的教學：先只亮水滴這一張，手指帶著點卡片、點地面（時間先不走，不會輸）；20 秒後其他卡才進場
let lesson = null; const FG = $('#finger');
function finger(x, y) { if (!FG) return; FG.hidden = x == null; if (x != null) FG.style.transform = `translate(${x}px,${y}px)`; }
const lessonOn = (i) => i === 0 && !TEST && FG && !sv.seen.lesson && !sv.seen.drop && !(sv.tries > 0);
function teach() {
  if (!lesson) return; const L = lesson;
  if (L.step < 2) { const has = sel === 'slime', msg = has ? '再點這裡，把水滴放下去' : '點一下水滴這張卡'; if (L.msg !== msg) { L.msg = msg; hint(msg, 999); }
    if (!has) { const b = $('.card[data-k=slime]').getBoundingClientRect(); finger(b.left + b.width * 0.5, b.top + b.height * 0.45); } else { const h = S.hero, [x, y] = R.toScreen(h.x + (S.A.w > S.A.h ? 250 : 190), h.y + 20); finger(x, y); } return; }
  if (S.t - L.t > 20) { lesson = null; sv.seen.lesson = 1; save(); document.querySelectorAll('.card.wait').forEach((e, i) => { e.classList.remove('wait'); e.style.animationDelay = `${i * 0.09}s`; e.classList.add('in'); }); A.play('ready'); hint('其他妖怪也來了。挑一張，丟到他旁邊', 5); }
}
function start(i) {
  const first = lessonOn(i); lesson = null; finger(null); A.unlock(); lv = i; setMode('play'); const L = D.levels[i]; $('#face').src = R.src(L.id); $('#hname').textContent = L.name; S = create(D, i, 'tall', 1); deck(); S = create(D, i, shape(), TEST ? 7 : Date.now() % 1e6); R.reset(); layout(); select(null); over = 0; R.look.hop = 0; A.music('play'); S.seen = {}; sv.tries = (sv.tries || 0) + 1; save(); if (first) { lesson = { step: 0, t: 0, lock: L.deck.filter((k) => k !== 'slime') }; document.querySelectorAll('.card').forEach((e) => e.classList.toggle('wait', e.dataset.k !== 'slime')); $('#hint').classList.remove('on'); return; }
  hint(!sv.seen.drop ? '點一張妖怪卡，再點他旁邊的地面' : L.tag + '。' + (i === 1 ? '新卡：旋風和大霧' : i === 2 ? '新卡：熱浪大個' : '天亮前把他趕回家'), 6);
}
function pause() { if (mode !== 'play') return; setMode('pause'); $('#p-list').innerHTML = S.L.deck.concat('eye').map((k) => `<div><img src="${R.src(k)}" alt=""><span>${D.mobs[k].name}：${D.mobs[k].tip}</span></div>`).join(''); }
const resume = () => { setMode('play'); layout(); };
function home() { lesson = null; finger(null); setMode('title'); A.music('title'); S = create(D, 0, innerWidth / innerHeight > 1.15 ? 'wide' : 'tall', Date.now() % 1e6); R.reset(); layout(); select(null);
  const el = $('#levels'); el.innerHTML = ''; D.levels.forEach((L, i) => { const open = i === 0 || sv.best[D.levels[i - 1].id] || (sv.tries || 0) >= 2 + i * 2, b = document.createElement('button'); b.className = 'lv' + (open ? '' : ' lock'); b.innerHTML = `<img src="${R.src(L.id)}" alt=""><span><b>${open ? L.name : '還沒來'}</b><small>${open ? L.tag : `趕走${D.levels[i - 1].name}就會出現`}</small>${sv.best[L.id] ? `<i>最快 ${sv.best[L.id]} 秒</i>` : open ? '<span class="go1">去搗蛋</span>' : ''}</span>`; b.onclick = () => { if (open) start(i); else { A.unlock(); A.play('no'); } }; el.append(b); }); }

function tear() {
  setMode('tear'); select(null); const d = S.draft, name = S.L.name; A.play('level'); $('#tear h2').textContent = `${name}升到 ${S.hero.lvl} 級，抽到三張`; const el = $('#perks'); el.innerHTML = ''; let done = false; const born = performance.now(), first = !TEST && $('#teach') && !sv.seen.tearT; finger(null); if ($('#teach')) $('#teach').hidden = !first; $('#tear').classList.toggle('first', !!first); if (first) { sv.seen.tearT = 1; save(); $('#tear h2').textContent = `${name}升級了，換你搗蛋`; }
  d.cards.forEach((k) => { const p = D.perks[k], b = document.createElement('button'), n = S.up_(k), half = `<span class="t"><small>他會</small><img src="../survive/assets/${p.icon}.webp" alt="">${p.a}${n ? `<small>已經有 ${n} 張</small>` : ''}</span><span class="m"><small>撕掉你得到</small><img src="${R.src(p.mob)}" alt="">${p.b}</span>`; b.className = 'perk'; b.dataset.k = k; b.setAttribute('aria-label', `撕掉「${p.a}」，得到「${p.b}」`); b.innerHTML = `<span class="half" aria-hidden="true">${half}</span><span class="half" aria-hidden="true">${half}</span>${d.rank[0] === k ? `<span class="fav">他最想要</span>` : ''}`;
    b.onclick = () => { if (done || performance.now() - born < 350) return; done = true; finger(null); b.classList.remove('hot'); A.play('rip'); const his = S.tear(k); b.classList.add('torn'); b.insertAdjacentHTML('beforeend', `<span class="stamp"><img src="${R.src(p.mob)}" alt="">${p.b}</span>`); setTimeout(() => { A.play('mine'); for (const q of el.children) if (q !== b) { q.classList.add(q.dataset.k === his ? 'his' : 'left'); if (q.dataset.k === his) q.insertAdjacentHTML('beforeend', `<span class="stamp">他拿這張</span>`); } }, 420); setTimeout(() => { if (mode === 'tear') { setMode('play'); layout(); } }, 1450); }; el.append(b); });
  if (first) { const b = el.querySelector(`[data-k=${d.rank[0]}]`); b.classList.add('hot'); setTimeout(() => { if (done || mode !== 'tear') return; const q = b.getBoundingClientRect(); finger(q.left + q.width * 0.55, q.top + q.height * 0.62); }, 650); }
}
const MOB = (k) => D.mobs[k].name;
function finish() {
  const win = S.over === 'win', L = S.L, sec = Math.round(S.t), st = S.stat; setMode('end'); $('#e-pic').src = `assets/${L.id}_${win ? 'sad' : 'laugh'}.webp`; $('#end h2').textContent = win ? `今天不放晴` : '天亮了，放晴了'; $('#e-say').textContent = D.say[L.id][win ? 'lose' : 'win']; const top = Object.entries(st.by).sort((a, b) => b[1] - a[1])[0];
  let rec = false; if (win) { rec = !sv.best[L.id] || sec < sv.best[L.id]; if (rec) sv.best[L.id] = sec; save(); if (lv === 2) hit('nosunclear'); }
  $('#end dl').innerHTML = [[win ? '花了' : '他剩下', win ? `${sec} 秒` : `${Math.ceil(S.hero.hp / S.hero.max * 100)}% 血`], ['他升到', `${S.hero.lvl} 級`], ['最會打', top ? MOB(top[0]) : '沒打到']].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('');
  $('#e-tip').textContent = win ? (rec ? '這是你最快的一次。' : `最快紀錄 ${sv.best[L.id]} 秒。`) : S.hero.lvl >= 7 ? '他吃太多寶石了。便宜的水滴仔少丟一點，讓寶石小偷去搶。' : S.hero.hp > S.hero.max * 0.5 ? '雨水先積滿，再一次丟兩三張，他會來不及躲。' : '差一點。他血少的時候會去找補血菇，可以先在菇旁邊等他。';
  $('#b-next').hidden = !(win && lv < 2); $('#b-again').classList.toggle('go', true);
}
$('#b-again').onclick = () => start(lv); $('#b-next').onclick = () => start(lv + 1); $('#b-home').onclick = home; $('#b-pause').onclick = pause; $('#b-res').onclick = resume; $('#b-quit').onclick = home;
const snd = () => { $('#b-snd').innerHTML = `<svg viewBox="0 0 24 24"><path d="M4 10v4h4l5 4V6L8 10z"/>${A.soundOn() ? '<path d="M17 9q2 3 0 6"/>' : '<path d="M17 10l4 4M21 10l-4 4"/>'}</svg>`; }; $('#b-snd').onclick = () => { A.unlock(); A.setSound(!A.soundOn()); snd(); }; snd();
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

const SND = { land: 1, hurt: 1, kill: 1, gem: 1, steal: 1, bolt: 1, zap: 1, heal: 1, mush: 1, dash: 1, shoot: 1, hit: 1, aim: 1, rush: 1 };
function hud() {
  const u = S.ink / D.ink.max; $('#ink u').style.transform = `scaleX(${u})`; for (const e of document.querySelectorAll('.card')) e.classList.toggle('poor', S.ink < D.mobs[e.dataset.k].cost);
  const full = S.rage >= S.rageNeed; if (full && !$('#eye').classList.contains('full')) { A.play('ready'); if (!sv.seen.eye) { sv.seen.eye = 1; save(); hint('怒氣滿了，放颱風眼', 4); } } $('#eye').classList.toggle('full', full); $('#eye u').style.height = `${S.rage / S.rageNeed * 100}%`;
  const p = S.t / D.time, left = Math.max(0, Math.ceil(D.time - S.t)); $('#sun u').style.width = `${(1 - p) * 100}%`; $('#sun img').style.left = `${p * 100}%`; $('#left').textContent = `天亮還有 ${left} 秒`; $('#hlv').textContent = `${S.hero.lvl} 級`; document.body.classList.toggle('dawn', left <= 20); if (left <= 30) A.music('last');
}
function coach() { // 第一次玩：該知道的時候才講
  if (hintT > 0) return; const s = sv.seen; if (!s.gem && S.gems.length > 2) { s.gem = 1; save(); hint('妖怪被打倒會掉寶石，他吃了會升級。丟寶石小偷去搶', 5); } else if (!s.heal && S.heals.length) { s.heal = 1; save(); hint('補血菇要長出來了。他受傷會跑過去，可以先在旁邊等他', 5); } else if (!S.seen.dawn && D.time - S.t < 20) { S.seen.dawn = 1; hint('快天亮了，雨水全部丟下去', 4); }
}
// 標題：沙沙站的地方和妖怪探頭的位置，跟著字與主角列走
function titleSpots() {
  const W = innerWidth, H = innerHeight, top = $('#levels').getBoundingClientRect().top, wide = W > H;
  if (wide) { const foot = top - H * 0.035, h = Math.max(40, Math.min(H * 0.3, foot * 0.42)), cx = W * 0.72; return [{ cx, foot, h }, [{ k: 'cloudB', x: W * 0.55, y: H * 0.205, h: H * 0.27, col: '#8f86ff' }, { k: 'eye', x: cx + W * 0.03, y: foot - h * 1.28, h: Math.min(H * 0.46, foot - h * 1.1), col: '#7fb6ff' }]]; }
  const q = $('#tt').getBoundingClientRect(), foot = top - H * 0.025, h = Math.max(40, Math.min((foot - q.bottom) * 0.66, W * 0.42)); return [{ cx: W * 0.5, foot, h }, [{ k: 'cloudB', x: W * 0.17, y: q.top - H * 0.02, h: W * 0.3, col: '#8f86ff' }, { k: 'eye', x: W * 0.62, y: q.top + H * 0.005, h: Math.min(W * 0.62, Math.max(q.top * 1.02, H * 0.24)), col: '#7fb6ff' }]];
}
// 畫不動時自動降級（跟合作、格鬥同一支 Pace）：1＝收掉妖怪的光暈，2、3＝降解析度
let P = null; import('../../js/pace.js').then((m) => { P = new m.Pace(3); }).catch(() => {});
function pace(now) { if (!P) return; if (mode !== 'play' || document.hidden) { P.last = undefined; P.reset(); return; } const k = P.step(now); if (k !== R.V.tier) { const re = (k > 1) !== (R.V.tier > 1) || k > 1; R.V.tier = k; if (re) layout(); } }
// 他跑到提示下面時，提示變淡，不擋住他
let tick = 0; const hintAway = () => { const b = $('#hint').getBoundingClientRect(), [x, y] = R.toScreen(S.hero.x, S.hero.y), m = 46 * R.V.u; $('#hint').classList.toggle('away', !lesson && x > b.left - m && x < b.right + m && y - 110 * R.V.k < b.bottom && y > b.top); };
let lastT = 0, acc = 0;
function frame(now) {
  requestAnimationFrame(frame); pace(now); const dt = Math.min(0.05, (now - lastT) / 1000 || 0); lastT = now; t += dt; if (!S) return;
  if (mode === 'title') { R.drawTitle(t, dt, ...titleSpots()); return; }
  teach(); const still = lesson && lesson.step < 2;
  if (mode === 'play') { if (!still) acc += dt * (api.speed || 1); while (acc >= 1 / 60) { acc -= 1 / 60; S.step(1 / 60); if (S.draft || S.over) { acc = 0; break; } } if (hintT > 0 && (hintT -= dt) <= 0) $('#hint').classList.remove('on'); hud(); if (!(++tick % 12)) hintAway(); if (!lesson) coach(); if (S.draft) setTimeout(() => S.draft && mode === 'play' && tear(), 260); if (S.over) { if (!over) { over = 1; select(null); A.music(''); A.play(S.over === 'win' ? 'win' : 'lose'); setTimeout(() => mode === 'play' && finish(), 1500); } R.look.hop += dt; } }
  for (const e of S.ev) { if (e.k === 'level') { e.x = S.hero.x; e.y = S.hero.y; } R.fx(e); if (mode === 'play' && SND[e.k]) A.play(e.k); } S.ev.length = 0;
  if (!document.hidden) R.draw(S, t, dt, mode === 'play' && !S.over ? aim : null, false);
}
const api = window.__n = { D, R, get S() { return S; }, get mode() { return mode; }, start, speed: 1 };
await R.load(); home(); document.body.dataset.ready = 1; requestAnimationFrame(frame);
