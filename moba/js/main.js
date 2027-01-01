// 沙沙推塔隊：畫面流程、操作、介面。規則在 sim.js，電腦在 ai.js，畫面在 render.js，連線在 net.js。
import { createGame, step, defaultSlots, SKEYS, canLearn, whyCant, atLevel, nearShop, priceFor, LANES, speedOf, armorOf, atkInterval } from './sim.js';
import { aiInit, aiStep } from './ai.js';
import { createRenderer, loadHeroArt } from './render.js';
import { itemIcon, skillIcon, HERO_COLOR } from './art.js';
import { Sfx } from '../../rts/js/audio.js';
import { clamp } from '../../rts/js/util.js';
import { hostRoom, joinRoom, cleanCode } from './net.js';
import { createGuide } from './guide.js';

const V_ = '20270101';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const DT = 1 / 30;
const URLQ = new URLSearchParams(location.search);
const IS_TOUCH = matchMedia('(pointer: coarse)').matches || URLQ.has('touch');

// 介面倍率：跟 style.css 的 --u 同一條公式（要一起改）。畫在畫布上的字、血條用它換算
const uiScale = () => (!IS_TOUCH && innerWidth >= 861 && innerHeight >= 720 ? clamp(Math.min(innerHeight / 720, innerWidth / 1280), 1, 1.6) : 1);
// 大螢幕鏡頭稍微拉近，最多 1.2 倍：再近的話，看得到的範圍會比小螢幕的人少
const homeZoom = () => (IS_TOUCH ? 0.78 : clamp(Math.min(innerHeight / 900, innerWidth / 1500), 1, 1.2));
// 地面圖的倍率：電腦版等於平常鏡頭的比例（貼圖不用縮放，又快又清楚）；手機 0.75 省記憶體
const groundScale = () => { const z = homeZoom() * Math.min(2, window.devicePixelRatio || 1); return IS_TOUCH ? 0.75 : z <= 1.5 ? z : 1.25; };

const app = { T: null, art: null, R: null, sfx: new Sfx(), sess: null, screen: 'title', pick: { hero: localStorage.getItem('moba-hero') || 'sasa', diff: 'normal', size: 5, nocd: false } };
window.__moba = app; // 測試用

// ================== 載入 ==================
async function boot() {
  const T = app.T = await (await fetch('data/tuning.json?v=' + V_)).json();
  buildTitle(T);
  buildPick(T);
  bindScreens();
  if (IS_TOUCH) document.body.classList.add('touch');
  const hash = location.hash.match(/room=([A-Za-z0-9]{4})/);
  if (hash) { show('room'); $('#room-in').value = hash[1].toUpperCase(); }
  else if (URLQ.has('play')) startSolo({ hero: URLQ.get('hero') || app.pick.hero, diff: URLQ.get('diff') || 'normal', size: +(URLQ.get('size') || 5), nocd: URLQ.has('nocd') });
  const wins = +(localStorage.getItem('moba-wins') || 0), games = +(localStorage.getItem('moba-games') || 0);
  if (games) $('#best').textContent = `你打了 ${games} 場，贏了 ${wins} 場。`;
}

function show(id) {
  for (const s of $$('.screen')) s.hidden = s.id !== id;
  app.screen = id;
}
function bindScreens() {
  $('#m-solo').onclick = () => { click(); show('pick'); $('#pick-opts').hidden = false; $('#pick-h').textContent = '選你的英雄'; };
  $('#m-online').onclick = () => { click(); show('room'); };
  $('#m-help').onclick = () => { click(); $('#help').hidden = false; };
  for (const b of $$('[data-back]')) b.onclick = () => { click(); leaveRoom(); show('title'); };
  for (const b of $$('[data-close]')) b.onclick = () => { click(); b.closest('.sheet').hidden = true; };
  for (const sh of $$('.sheet')) sh.addEventListener('pointerdown', (e) => { if (e.target === sh) sh.hidden = true; });
  $('#pick-go').onclick = () => { click(); startSolo({ ...app.pick }); };
  bindRoom();
}
function click() { app.sfx.start(); app.sfx.play('click'); }

function buildTitle(T) {
  // 標題：晴天隊站左邊、月夜隊站右邊，後排兩位、前排三位（隊伍名稱跟 data/tuning.json 的 teams 一樣）
  const teams = [['day', '晴天隊', ['guadi', 'hulu', 'mimi', 'sasa', 'gaga']], ['night', '月夜隊', ['lili', 'shaishai', 'dangdang', 'shishi', 'mianmian']]];
  $('#cast').innerHTML = teams.map(([cls, name, ks], t) => `<div class="squad ${cls}"><b class="tag">${name}</b>${ks.map((k, i) => `<img src="art/${k}.webp" alt="${T.heroes[k].name}" style="--d:${i * 2 + t}" class="p${i}">`).join('')}</div>`).join('');
}

// ================== 選英雄 ==================
function heroCard(T, k) { const d = T.heroes[k]; return `<button type="button" class="hero" data-k="${k}"><img src="art/${k}_face.webp" alt=""><b>${d.name}</b><small>${d.role}</small></button>`; }
function buildPick(T) {
  const keys = Object.keys(T.heroes);
  $('#heroes').innerHTML = keys.map((k) => heroCard(T, k)).join('');
  for (const b of $$('#heroes .hero')) b.onclick = () => { app.sfx.start(); app.sfx.play('selectHero'); app.pick.hero = b.dataset.k; localStorage.setItem('moba-hero', b.dataset.k); refreshPick(); };
  for (const seg of ['#o-diff', '#o-size']) for (const b of $$(seg + ' button')) b.onclick = () => { click(); $$(seg + ' button').forEach((x) => x.classList.toggle('on', x === b)); if (seg === '#o-diff') app.pick.diff = b.dataset.v; else app.pick.size = +b.dataset.v; };
  $('#o-nocd').onchange = (e) => { app.pick.nocd = e.target.checked; };
  refreshPick();
}
function refreshPick() {
  const T = app.T, k = app.pick.hero, d = T.heroes[k];
  for (const b of $$('#heroes .hero')) b.classList.toggle('on', b.dataset.k === k);
  $('#hinfo').innerHTML = heroInfo(T, k);
  for (const c of $$('#hinfo canvas[data-t]')) { const src = skillIcon(c.dataset.t, HERO_COLOR[k], 36); c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0); }
  void d;
}
function heroInfo(T, k) {
  const d = T.heroes[k];
  const max = { hp: 700, atk: 58, range: 560, speed: 322 };
  const m = (label, v, mx) => `<span>${label}</span><i style="--w:${Math.round(clamp(v / mx, 0.15, 1) * 100)}%"></i>`;
  const sk = (key) => { const s = d[key]; return `<div class="sk">${key === 'R' ? `<img src="art/${k}_ult.webp" alt="">` : `<canvas data-t="${s.type}"></canvas>`}<div><span class="k">${key}</span><b>${s.name}</b><br>${s.desc}</div></div>`; };
  return `<div class="top"><img src="art/${k}.webp" alt=""><div><h3>${d.name}</h3><span class="role">${d.role}</span><p style="margin:4px 0 0">${d.tag}</p></div></div>
    <div class="meter">${m('血量', d.hp, max.hp)}${m('攻擊', d.atk, max.atk)}${m('射程', d.range, max.range)}${m('速度', d.speed - 250, max.speed - 250)}</div>
    <div class="sk"><img src="art/${k}_face.webp" alt="" style="background:#fff"><div><span class="k">被動</span><b>${d.passive.name}</b><br>${d.passive.desc}</div></div>
    ${sk('Q')}${sk('W')}${sk('R')}`;
}

// ================== 開一場 ==================
async function ensureArt() {
  if (app.art) return;
  $('#loading').hidden = false;
  app.art = await loadHeroArt(app.T);
}
async function startSolo(o) {
  await ensureArt();
  const T = app.T;
  const slots = defaultSlots(T, o.hero, o.size || 5);
  const G = createGame(T, { slots, seed: (Math.random() * 1e9) | 0, diff: o.diff });
  if (o.nocd) G.noCd = true;
  aiInit(G);
  startSession(localSession(G), o);
}
function localSession(G) {
  const q = [];
  return {
    kind: 'local', V: G, get me() { return G.me; },
    send(c) { q.push({ ...c, h: G.me.id }); },
    tick(dt) {
      for (const e of G.ents) { e.px = e.x; e.py = e.y; }
      aiStep(G, dt);
      if (G.noCd) for (const h of G.heroes) for (const k of SKEYS) { h.cdT[k] = Math.min(h.cdT[k], 0.5); h.mp = h.maxMp; }
      step(G, dt, q.splice(0));
    },
    takeEvents() { return G.events.splice(0); },
    alpha: (acc) => acc / DT,
    close() {},
  };
}

function startSession(sess, opts = {}) {
  const T = app.T;
  app.sess = sess; app.opts = opts;
  show('none');
  $('#loading').hidden = false;
  const go = () => {
    // 連線的客人要等第一份快照到了才知道自己是誰
    if (!sess.me) { if (app.sess === sess) requestAnimationFrame(go); return; }
    const cv = $('#cv');
    if (!app.R) app.R = createRenderer(cv, T, sess.V.map, app.art, groundScale());
    const R = app.R;
    R.fx = []; R.texts = []; R.splash = null;
    const me = sess.me;
    if (me) { R.cam.x = me.x; R.cam.y = me.y; }
    R.cam.z = homeZoom(); R.ui = uiScale(); app.lock = true;
    $('#loading').hidden = true;
    $('#hud').hidden = false;
    $('#touch').hidden = !IS_TOUCH;
    buildPanel();
    app.sfx.start(); app.sfx.play('horn');
    const old = document.getElementById('guide'); if (old) old.remove();
    $('#hud').classList.remove('guiding');
    app.guide = sess.kind === 'local' && !opts.nocd ? createGuide(app, IS_TOUCH) : null;
    if (!app.guide) setTimeout(() => { if (app.sess === sess && !app.ended) toast(IS_TOUCH ? '先買裝備：點右上角「商店」或泉水旁的雜貨店' : '先買裝備：點右上角「商店」、泉水旁的雜貨店，或按 B', 'good', 4); }, 900);
    if (!app.guide && !localStorage.getItem('moba-helped')) { localStorage.setItem('moba-helped', '1'); $('#help').hidden = false; }
    run();
  };
  requestAnimationFrame(go);
}

// ================== 主迴圈 ==================
let raf = 0, last = 0, acc = 0, hudT = 0, musicT = 0;
let miniT = 0, miniCv = null;
function run() {
  miniCv = miniCv || document.getElementById('mini');
  cancelAnimationFrame(raf); last = performance.now(); acc = 0;
  const loop = (now) => {
    raf = requestAnimationFrame(loop);
    const sess = app.sess; if (!sess) return;
    let dt = Math.min(0.25, (now - last) / 1000); last = now;
    if (sess.bgTicked) { sess.bgTicked = false; acc = 0; dt = 0; } // 背景計時器剛補跑過，不要重複算
    if (!app.paused || sess.kind !== 'local') {
      acc += dt;
      while (acc >= DT) { sess.tick(DT); acc -= DT; }
    }
    const V = sess.V, me = sess.me;
    for (const e of sess.takeEvents()) onEvent(V, e, me);
    camera(dt, me);
    app.R.tick(dt);
    app.R.aim = app.aim ? aimInfo(me) : null;
    app.R.draw(V, me, sess.alpha(acc), now);
    hudT -= dt; if (hudT <= 0) { hudT = 0.1; hud(V, me); }
    miniT -= dt; if (miniT <= 0) { miniT = 1 / 15; app.R.drawMini(miniCv, V, me); }
    fastHud(V, me);
    musicT -= dt; if (musicT <= 0) { musicT = 0.1; app.sfx.music(tension(V, me)); }
    if (V.over && !app.ended) gameOver(V, me);
  };
  raf = requestAnimationFrame(loop);
}
function tension(V, me) {
  if (!me || me.respawnT > 0) return 0.2;
  let n = 0; for (const h of V.heroes) if (h.team !== me.team && h.respawnT <= 0 && V.vis[me.team].has(h.id) && (h.x - me.x) ** 2 + (h.y - me.y) ** 2 < 1000 * 1000) n++;
  return clamp(n * 0.35, 0, 1);
}

// ================== 鏡頭 ==================
const keys = new Set();
let mouse = { x: 0, y: 0, in: false };
function camera(dt, me) {
  const R = app.R, c = R.cam;
  if (me && app.lock && me.respawnT <= 0) {
    const k = 1 - Math.exp(-dt * 7);
    c.x += (me.x - c.x) * k; c.y += (me.y - c.y) * k;
  } else if (!IS_TOUCH && mouse.in) {
    const m = 24, sp = 1400 * dt / c.z;
    if (mouse.x < m) c.x -= sp; if (mouse.x > R.W - m) c.x += sp;
    if (mouse.y < m) c.y -= sp; if (mouse.y > R.H - m) c.y += sp;
  }
  const S = app.T.world.size;
  // 鏡頭不要拍到地圖外面（下方多留一點給技能列）
  const hw = Math.min(S / 2, R.W / 2 / c.z), hh = Math.min(S / 2, R.H / 2 / c.z);
  c.x = clamp(c.x, hw - 40, S - hw + 40); c.y = clamp(c.y, hh - 40, S - hh + 130 / c.z);
}

// ================== 事件 ==================
const ERR = { mana: '精力不夠', cd: '還在冷卻', gold: '錢不夠', full: '背包滿了', stunned: '暈住了', unlearned: '還沒學這招', noTarget: '附近沒有目標', reinfCd: '援軍還在準備', dead: '倒下了' };
function onEvent(V, e, me) {
  const T = app.T, R = app.R, sfx = app.sfx;
  R.onEvent(V, e, me);
  if (app.guide) app.guide.onEvent(e, me);
  const near = (x, y) => { const c = R.cam; const d = Math.hypot(x - c.x, y - c.y); return d < 1200 ? 1 - d / 1400 : 0; };
  switch (e.e) {
    case 'hit': { const v = near(e.x, e.y); if (v > 0.2 && (e.by === me.id || e.id === me.id || Math.random() < 0.3)) sfx.play('hit', v); break; }
    case 'atk': { const u = V.byId.get(e.id); if (u && u.kind === 'tower' && near(u.x, u.y) > 0.3) sfx.play('shoot', 0.8); break; }
    case 'die': if (near(e.x, e.y) > 0.4) sfx.play('die', 0.5); break;
    case 'gold': if (e.id === me.id) { sfx.play('deposit', 0.8); bump('#b-shop'); } break;
    case 'lvl': if (e.id === me.id) { sfx.play('trained'); if (e.lv === 6) toast('6 級了！可以學大絕', 'good'); } break;
    case 'cast': { const h = V.byId.get(e.id); if (h && near(h.x, h.y) > 0.2) sfx.play(e.ult ? 'skill' : 'attack'); break; }
    case 'err': if (e.id === me.id) { sfx.play('error'); toast(ERR[e.why] || '不行', 'warn', 1.2); } break;
    case 'buy': if (e.id === me.id) { sfx.play('built'); if (!e.here) toast('紙飛機快遞出發了', '', 1.4); renderShop(); } break;
    case 'deliver': if (e.id === me.id) { sfx.play('goal'); toast('東西送到了', 'good', 1.2); } break;
    case 'recall': if (e.id === me.id) sfx.play('work'); break;
    case 'wave': if (e.n === 1) { banner('小兵出發了！', 'good', 'sasa'); sfx.play('horn'); } break;
    case 'reinf': { const h = V.byId.get(e.id); if (e.team === me.team) toast(`${h ? T.heroes[h.key].name : ''}叫了援軍到${T.lanes[e.lane].name}`, 'good'); break; }
    case 'kill': {
      const v = V.byId.get(e.victim), k = V.byId.get(e.killer);
      feed(k, v, e);
      if (e.first) banner('首殺！', k && k.team === me.team ? 'good' : 'bad', k ? k.key : null);
      else if (e.streak >= 3 && k) banner(e.streak >= 5 ? `${T.heroes[k.key].name}：沙塵暴級的強！` : `${T.heroes[k.key].name} ${e.streak} 連擊倒！`, k.team === me.team ? 'good' : 'bad', k.key);
      if (v && v.id === me.id) sfx.play('lose');
      else if (k && k.id === me.id) sfx.play('goal');
      break;
    }
    case 'tower': {
      const mine = e.team === me.team;
      banner(mine ? `我們的${T.lanes[e.lane].name}${e.tier === 't1' ? '前哨' : '守門'}沙堡倒了` : `拆掉對面的${T.lanes[e.lane].name}${e.tier === 't1' ? '前哨' : '守門'}沙堡！`, mine ? 'bad' : 'good');
      sfx.play('collapse');
      break;
    }
    case 'core': sfx.play('collapse'); break;
  }
}
function bump(sel) { const el = $(sel); el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); setTimeout(() => el.classList.remove('bump'), 250); }
let bannerT = 0;
function banner(text, cls = '', hero = null) {
  const b = $('#banner');
  b.className = cls; b.innerHTML = (hero ? `<img src="art/${hero}_face.webp" alt="">` : '') + `<span></span>`; b.querySelector('span').textContent = text; b.hidden = false;
  clearTimeout(bannerT); bannerT = setTimeout(() => { b.classList.add('out'); setTimeout(() => { b.hidden = true; b.classList.remove('out'); }, 350); }, 2200);
}
// 被敵方沙堡盯上時提醒一下（新手最常這樣倒下）
function towerWarn(V, me) {
  const w = app.sess.warn ||= { n: 0, next: 0 };
  if (w.n >= 4 || V.t < w.next || me.respawnT > 0) return;
  const tw = V.ents.find((e) => !e.dead && e.kind === 'tower' && e.team !== me.team && e.target === me.id);
  if (!tw) return;
  const tanks = V.ents.filter((e) => !e.dead && e.kind === 'creep' && e.team === me.team && (e.x - tw.x) ** 2 + (e.y - tw.y) ** 2 < tw.range * tw.range).length;
  w.n++; w.next = V.t + 12;
  toast(tanks ? '沙堡盯上你了！先退到紅圈外' : '沙堡在打你！退到紅圈外，等自己的小兵先進去', 'warn', 2.6);
  app.sfx.play('error');
}
let toastEl = null, toastT = 0;
function toast(text, cls = '', sec = 2) {
  // 小提示用 tip 區塊顯示在畫面中下
  if (!toastEl) { toastEl = document.createElement('div'); $('#hud').appendChild(toastEl); }
  toastEl.textContent = text; toastEl.className = 'toastline ' + cls; toastEl.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => { toastEl.hidden = true; }, sec * 1000);
}
function feed(k, v, e) {
  const T = app.T;
  if (!v) return;
  const el = document.createElement('div'); el.className = 'kill';
  const face = (h) => h ? `<img src="art/${h.key}_face.webp" alt="" style="--c:${T.teams[h.team].color}">` : `<b style="padding:0 4px">${e.by === 'tower' ? '沙堡' : e.by === 'creep' ? '小兵' : e.by === 'neutral' ? '霉霉' : '？'}</b>`;
  el.innerHTML = face(k) + '<span class="arrow">➜</span>' + face(v);
  $('#feed').prepend(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 350); }, 5000);
  while ($('#feed').childElementCount > 5) $('#feed').lastElementChild.remove();
}

// ================== 英雄面板 ==================
let panelKey = '';
function buildPanel() {
  const me = app.sess.me, T = app.T, d = T.heroes[me.key];
  $('#me-face').src = `art/${me.key}_face.webp`;
  const sk = $('#skills');
  sk.innerHTML = SKEYS.map((k) => `<button type="button" class="skill" data-k="${k}"><span class="ic" style="background-image:url(${k === 'R' ? `art/${me.key}_ult.webp` : skillIcon(d[k].type, HERO_COLOR[me.key], 58).toDataURL()})"></span><span class="key">${k}</span><span class="lvl">${'<i></i>'.repeat(k === 'R' ? 3 : 4)}</span><span class="cd"></span><span class="mana"></span><button type="button" class="plus" hidden aria-label="學 ${d[k].name}">＋</button></button>`).join('')
    + `<button type="button" class="skill passive" data-k="P"><span class="ic" style="background-image:url(art/${me.key}_face.webp);background-color:#fff"></span></button>`;
  for (const b of $$('#skills .skill')) {
    const k = b.dataset.k;
    b.addEventListener('pointerenter', () => showTip(b, skillTip(k)));
    b.addEventListener('pointerleave', hideTip);
    if (k === 'P') continue;
    b.querySelector('.plus').addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); learnKey(k); });
    b.addEventListener('click', (e) => { if (e.target.classList.contains('plus')) return; armSkill(k); });
  }
  // 手機技能鍵
  for (const k of SKEYS) {
    const b = $('#t-' + k);
    b.innerHTML = `<span class="ic" style="background-image:url(${k === 'R' ? `art/${me.key}_ult.webp` : skillIcon(d[k].type, HERO_COLOR[me.key], 66).toDataURL()})"></span><span class="cd skill-cd" style="position:absolute;inset:0"></span><button type="button" class="plus" hidden aria-label="學技能" style="position:absolute;right:-8px;top:-8px;width:28px;height:28px;border-radius:50%;border:2.5px solid #3d2b22;background:#ffe14d;font-weight:900;font-size:18px;line-height:18px;padding:0">＋</button>`;
    b.querySelector('.cd').className = 'cd';
    b.querySelector('.plus').addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); learnKey(k); });
  }
  panelKey = '';
  $('#items').innerHTML = '';
}
function skillTip(k) {
  const T = app.T, me = app.sess.me, d = T.heroes[me.key];
  if (k === 'P') return `<h5>被動：${d.passive.name}</h5>${d.passive.desc}`;
  const s = d[k], L = Math.max(1, me.skills[k]);
  const parts = [];
  const val = (v, u = '') => Array.isArray(v) ? v.map((x, i) => i === L - 1 && me.skills[k] ? `<b>${x}${u}</b>` : x + u).join('／') : v + u;
  if (s.dmg && (Array.isArray(s.dmg) ? s.dmg[0] : s.dmg)) parts.push('傷害 ' + val(s.dmg));
  if (s.dps) parts.push('每秒 ' + val(s.dps));
  if (s.spin) parts.push('每秒 ' + val(s.spin.dps));
  if (s.zone) parts.push('每秒 ' + val(s.zone.dps));
  if (s.dot) parts.push('每秒 ' + val(s.dot));
  if (s.heal) parts.push('回血 ' + val(s.heal));
  if (s.shield) parts.push('護盾 ' + val(s.shield));
  if (s.stun) parts.push('暈 ' + val(s.stun, ' 秒'));
  if (s.stunHero) parts.push('暈 ' + val(s.stunHero, ' 秒'));
  if (s.root) parts.push('纏住 ' + val(s.root, ' 秒'));
  if (s.dr) parts.push('減傷 ' + val(s.dr.map ? s.dr.map((x) => Math.round(x * 100)) : s.dr, '%'));
  if (s.reflect) parts.push('反彈 ' + val(s.reflect.map((x) => Math.round(x * 100)), '%'));
  if (s.bonusHit) parts.push('偷襲 +' + val(s.bonusHit));
  const lock = k === 'R' ? '6、9、12 級可學' : '1、3、5、7 級可學到 1～4 級';
  return `<h5>${k}　${s.name}　<small>${me.skills[k] ? me.skills[k] + ' 級' : '還沒學'}</small></h5>${s.desc}<br>${parts.join('，')}<br><span class="m">精力 ${val(s.mp)}</span>　<span class="c">冷卻 ${val(s.cd, ' 秒')}</span><br><small>${lock}${IS_TOUCH ? '' : '｜Ctrl＋' + k + ' 學'}</small>`;
}
function itemTip(id) { const I = app.T.items[id]; return `<h5>${I.name}</h5>${I.desc}${I.use ? '<br><small>點一下使用</small>' : ''}`; }
function showTip(el, html) {
  if (IS_TOUCH) return;
  const t = $('#tip'); t.innerHTML = html; t.hidden = false;
  const r = el.getBoundingClientRect();
  t.style.left = clamp(r.left + r.width / 2 - t.offsetWidth / 2, 8, innerWidth - t.offsetWidth - 10) + 'px';
  t.style.top = 'auto'; t.style.bottom = (innerHeight - r.top + 10) + 'px';
}
function hideTip() { $('#tip').hidden = true; }

function hud(V, me) {
  const T = app.T;
  $('#k0').textContent = V.teams[0].kills; $('#k1').textContent = V.teams[1].kills;
  $('#clock').textContent = fmt(V.t);
  const nw = V.nextWave != null ? V.nextWave : 0;
  $('#next').textContent = V.t < T.creeps.firstWave ? `小兵 ${Math.ceil(T.creeps.firstWave - V.t)} 秒後出發` : '';
  void nw;
  $('#gold').textContent = Math.floor(me.gold);
  if (app.guide) app.guide.update(V, me);
  towerWarn(V, me);
  $('#me-lv').textContent = me.level;
  const tab = T.hero.xpTable, lo = tab[me.level - 1] || 0, hi = tab[me.level];
  $('#me-xp').style.strokeDashoffset = hi ? 182 * (1 - (me.xp - lo) / (hi - lo)) : 0;
  $('#me-stats').innerHTML = `攻 ${Math.round(me.atk)}　甲 ${Math.round(armorOf(me))}　速 ${Math.round(me.speedNow != null ? me.speedNow : speedOf(V, me))}`;
  // 背包：內容變了才重畫。按鈕要是每 0.1 秒就換一顆新的，滑鼠「按下」和「放開」會落在不同顆上，點了等於沒點
  const key = JSON.stringify(me.items);
  if (key !== panelKey) {
    panelKey = key;
    const box = $('#items'); box.innerHTML = '';
    for (let i = 0; i < 6; i++) {
      const it = me.items[i];
      const b = document.createElement('button'); b.type = 'button'; b.className = 'slot' + (it ? '' : ' empty');
      if (it) { b.style.backgroundImage = `url(${iconUrl(it.id)})`; b.innerHTML = `<span class="k">${i + 1}</span>` + (it.n > 1 ? `<span class="n">${it.n}</span>` : ''); b.onclick = () => useSlot(i); b.onpointerenter = () => showTip(b, itemTip(it.id)); b.onpointerleave = hideTip; }
      box.appendChild(b);
    }
    // 手機：快速吃果子
    const cons = me.items.findIndex((it) => T.items[it.id].use);
    const tb = $('#t-item'); tb.style.backgroundImage = cons >= 0 ? `url(${iconUrl(me.items[cons].id)})` : 'none'; tb.disabled = cons < 0; tb.dataset.s = cons;
  }
  // 有錢可以買推薦的下一件：商店鈕發亮、雜貨店頭上冒提示
  const rec = nextRec(me), canBuy = !!rec && me.gold >= priceFor(V, me, rec).cost;
  $('#b-shop').classList.toggle('glow', canBuy);
  app.R.shopHint = (canBuy && nearShop(V, me) || (app.guide && app.guide.wantShop(V, me))) && $('#shop').hidden;
  // 復活
  if (me.respawnT > 0) { $('#dead').hidden = false; $('#dead-t').textContent = Math.ceil(me.respawnT); $('#dead-img').src = `art/${me.key}_sad.webp`; }
  else $('#dead').hidden = true;
  $('#b-recall').classList.toggle('on', me.recallT > 0);
  $('#b-reinf').disabled = V.teams[me.team].reinfCd - V.t > 0.5; // 兩邊都是「冷卻到幾秒」
  if (!$('#shop').hidden) renderShop(true);
  if (!$('#board').hidden) renderBoard();
}
function fastHud(V, me) {
  const T = app.T, d = T.heroes[me.key];
  $('#me-hp').style.width = (100 * me.hp / me.maxHp) + '%'; $('#me-hpt').textContent = `${Math.ceil(me.hp)} / ${Math.round(me.maxHp)}`;
  $('#me-mp').style.width = (100 * me.mp / me.maxMp) + '%'; $('#me-mpt').textContent = `${Math.floor(me.mp)} / ${Math.round(me.maxMp)}`;
  for (const k of SKEYS) {
    const L = me.skills[k], s = d[k];
    const cdv = me.cdT[k], full = atLevel(s.cd, Math.max(1, L)) * (1 - (me.cdr || 0));
    const can = canLearn(V, me, k);
    for (const b of [$(`#skills .skill[data-k="${k}"]`), $('#t-' + k)]) {
      if (!b) continue;
      b.classList.toggle('locked', !L);
      b.classList.toggle('nomana', !!L && me.mp < atLevel(s.mp, L));
      const cd = b.querySelector('.cd');
      if (cd) { if (cdv > 0) { cd.style.setProperty('--p', (100 * cdv / full) + '%'); cd.textContent = cdv < 10 ? cdv.toFixed(1) : Math.ceil(cdv); } else { cd.style.setProperty('--p', '0%'); cd.textContent = ''; } }
      const pl = b.querySelector('.plus'); if (pl) pl.hidden = !can;
      const lv = b.querySelectorAll('.lvl i'); lv.forEach((x, i) => x.classList.toggle('on', i < L));
      const mn = b.querySelector('.mana'); if (mn) mn.textContent = L ? atLevel(s.mp, L) : '';
    }
  }
}
const iconCache = {};
function iconUrl(id) { return iconCache[id] || (iconCache[id] = itemIcon(id, 40).toDataURL()); }
function fmt(s) { s = Math.max(0, Math.floor(s)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); }

// ================== 指令 ==================
function send(c) { app.sess.send(c); }
function learnKey(k) { const me = app.sess.me; if (canLearn(app.sess.V, me, k)) { send({ c: 'learn', k }); app.sfx.play('research'); } else app.sfx.play('error'); }
function useSlot(i) { send({ c: 'use', s: i }); }

// 技能瞄準
function aimInfo(me) {
  const a = app.aim; if (!a || !me) return null;
  const s = app.T.heroes[me.key][a.k];
  return { type: s.type, range: s.range || (s.type === 'self_aoe' || s.type === 'ally_heal' ? 0 : 0), radius: s.radius || (s.landRadius || 0), width: s.width, spread: s.spread, x: a.x, y: a.y };
}
function armSkill(k) {
  const me = app.sess.me, s = app.T.heroes[me.key][k];
  const why = whyCant(app.sess.V, me, k);
  if (why) { toast(ERR[why] || '不行', 'warn', 1); app.sfx.play('error'); return; }
  // 不用瞄的技能直接放
  if (s.type === 'self_aoe' || s.type === 'buff' || s.type === 'ally_heal') { castAt(k, me.x, me.y, 0); return; }
  const [x, y] = app.R.toWorld(mouse.x, mouse.y);
  app.aim = { k, x, y, click: true };
  $('#cv').classList.add('aim');
}
function castAt(k, x, y, t) { send({ c: 'cast', k, x, y, t }); app.aim = null; $('#cv').classList.remove('aim'); }
function pickUnit(wx, wy, enemyOnly = true) {
  const V = app.sess.V, me = app.sess.me;
  let best = null, bd = Infinity;
  for (const e of V.ents) {
    if (e.dead || e.kind === 'proj' || e.kind === 'zone' || e.kind === 'courier') continue;
    if (e.kind === 'hero' && e.respawnT > 0) continue;
    if (enemyOnly && e.team === me.team) continue;
    if (e.team !== me.team && e.kind !== 'tower' && e.kind !== 'core' && !V.vis[me.team].has(e.id)) continue;
    const hh = e.kind === 'hero' ? 50 : e.kind === 'tower' ? 70 : e.kind === 'core' ? 90 : 26;
    const rr = e.kind === 'hero' ? 52 : e.kind === 'tower' ? 70 : e.kind === 'core' ? 120 : (e.r || 20) + 18;
    const d = Math.hypot(wx - e.x, wy - (e.y - hh));
    if (d < rr && d - (e.kind === 'hero' ? 30 : 0) < bd) { bd = d - (e.kind === 'hero' ? 30 : 0); best = e; }
  }
  return best;
}
function moveOrAttack(wx, wy, amove = false) {
  const t = pickUnit(wx, wy);
  if (t) { send({ c: 'attack', t: t.id }); app.R.mark(t.x, t.y, '#ff5a5a'); app.sfx.play('attack'); }
  else { send({ c: amove ? 'amove' : 'move', x: wx, y: wy }); app.R.mark(wx, wy, amove ? '#ff9a5a' : '#7cf09a'); }
}

// ---------- 電腦：滑鼠鍵盤 ----------
function bindDesktop() {
  const cv = $('#cv');
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  let rightHeld = false, rightT = 0;
  cv.addEventListener('pointermove', (e) => {
    mouse.x = e.clientX; mouse.y = e.clientY; mouse.in = true;
    if (app.aim) { const [x, y] = app.R.toWorld(e.clientX, e.clientY); app.aim.x = x; app.aim.y = y; }
    if (rightHeld && performance.now() - rightT > 160 && app.sess) { rightT = performance.now(); const [x, y] = app.R.toWorld(e.clientX, e.clientY); send({ c: 'move', x, y }); }
  });
  document.addEventListener('pointerleave', () => { mouse.in = false; });
  document.addEventListener('mouseout', (e) => { if (!e.relatedTarget) mouse.in = false; });
  cv.addEventListener('pointerdown', (e) => {
    if (!app.sess) return;
    if (!app.aim && (e.pointerType === 'touch' || e.button === 0) && onStall(e)) { toggleShop(); return; }
    if (e.pointerType === 'touch') return;
    app.sfx.start();
    const [x, y] = app.R.toWorld(e.clientX, e.clientY);
    if (e.button === 2) {
      if (app.aim) { app.aim = null; cv.classList.remove('aim'); return; }
      if (app.amove) { app.amove = false; cv.classList.remove('aim'); }
      moveOrAttack(x, y); rightHeld = true; rightT = performance.now();
      return;
    }
    if (e.button === 0) {
      if (app.aim) { const t = pickUnit(x, y); castAt(app.aim.k, x, y, t ? t.id : 0); return; }
      if (app.amove) { app.amove = false; cv.classList.remove('aim'); moveOrAttack(x, y, true); return; }
    }
  });
  window.addEventListener('pointerup', (e) => { if (e.button === 2) rightHeld = false; });
  cv.addEventListener('wheel', (e) => { e.preventDefault(); const c = app.R.cam; c.z = clamp(c.z * (e.deltaY > 0 ? 0.92 : 1.08), 0.6, 1.5); }, { passive: false });
  window.addEventListener('keydown', (e) => {
    if (!app.sess || app.screen !== 'none') return;
    if (e.target && e.target.tagName === 'INPUT') return;
    const k = e.key.toUpperCase();
    if (e.repeat && k !== 'TAB') return;
    if (k === 'TAB') { e.preventDefault(); $('#board').hidden = false; renderBoard(); return; }
    if (SKEYS.includes(k)) {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) { learnKey(k); return; }
      const me = app.sess.me, s = app.T.heroes[me.key][k];
      const why = whyCant(app.sess.V, me, k);
      if (why) { toast(ERR[why] || '不行', 'warn', 1); app.sfx.play('error'); return; }
      if (s.type === 'self_aoe' || s.type === 'buff' || s.type === 'ally_heal') { castAt(k, me.x, me.y, 0); return; }
      const [x, y] = app.R.toWorld(mouse.x, mouse.y);
      app.aim = { k, x, y, key: true }; cv.classList.add('aim');
      return;
    }
    if (k >= '1' && k <= '6') { useSlot(+k - 1); return; }
    if (k === 'A') { app.amove = true; cv.classList.add('aim'); return; }
    if (k === 'S') { send({ c: 'stop' }); return; }
    if (k === 'H') { send({ c: 'recall' }); return; }
    if (k === 'B') { toggleShop(); return; }
    if (k === 'F') { openReinf(); return; }
    if (k === 'Y') { app.lock = !app.lock; toast(app.lock ? '鏡頭跟著你' : '鏡頭放開（滑鼠移到邊邊捲動）', '', 1.4); return; }
    if (k === ' ') { e.preventDefault(); const me = app.sess.me; app.R.cam.x = me.x; app.R.cam.y = me.y; return; }
    if (k === 'ESCAPE') { if (app.aim || app.amove) { app.aim = null; app.amove = false; cv.classList.remove('aim'); return; } const open = $$('.sheet').find((s) => !s.hidden); if (open) open.hidden = true; else openMenu(); }
  });
  window.addEventListener('keyup', (e) => {
    const k = e.key.toUpperCase();
    if (k === 'TAB') { $('#board').hidden = true; return; }
    if (SKEYS.includes(k) && app.aim && app.aim.key && app.aim.k === k) {
      const [x, y] = app.R.toWorld(mouse.x, mouse.y); const t = pickUnit(x, y);
      castAt(k, x, y, t ? t.id : 0);
    }
  });
  // 小地圖：左鍵看那裡、右鍵走過去
  const mini = $('#mini');
  mini.addEventListener('contextmenu', (e) => e.preventDefault());
  const miniPt = (e) => { const r = mini.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * app.T.world.size, (e.clientY - r.top) / r.height * app.T.world.size]; };
  let miniDrag = false;
  mini.addEventListener('pointerdown', (e) => {
    const [x, y] = miniPt(e);
    if (e.button === 2 || e.pointerType === 'touch') { send({ c: 'move', x, y }); app.R.mark(x, y); return; }
    app.lock = false; app.R.cam.x = x; app.R.cam.y = y; miniDrag = true; mini.setPointerCapture(e.pointerId);
  });
  mini.addEventListener('pointermove', (e) => { if (miniDrag) { const [x, y] = miniPt(e); app.R.cam.x = x; app.R.cam.y = y; } });
  mini.addEventListener('pointerup', () => { miniDrag = false; });
  window.addEventListener('resize', () => { if (app.R) { app.R.ui = uiScale(); app.R.resize(); } });
}

// ---------- 手機：搖桿＋技能鍵 ----------
function bindTouch() {
  const zone = $('#joyzone'), joy = $('#joy'), knob = joy.querySelector('i');
  let jid = null, ox = 0, oy = 0, lastSend = 0, lastV = [0, 0];
  const home = () => { joy.style.left = '110px'; joy.style.top = ''; knob.style.transform = ''; };
  zone.addEventListener('pointerdown', (e) => {
    app.sfx.start();
    jid = e.pointerId; zone.setPointerCapture(jid);
    const r = zone.getBoundingClientRect(); ox = e.clientX; oy = e.clientY;
    joy.style.left = (ox - r.left) + 'px'; joy.style.top = (oy - r.top) + 'px';
  });
  zone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== jid) return;
    let dx = e.clientX - ox, dy = e.clientY - oy; const l = Math.hypot(dx, dy), m = 50;
    if (l > m) { dx = dx / l * m; dy = dy / l * m; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    const v = [dx / m, dy / m], now = performance.now();
    if (now - lastSend > 60 && Math.hypot(v[0] - lastV[0], v[1] - lastV[1]) > 0.08) { lastSend = now; lastV = v; send({ c: 'joy', x: v[0], y: v[1] }); }
  });
  const end = (e) => { if (e.pointerId !== jid) return; jid = null; lastV = [0, 0]; send({ c: 'joy', x: 0, y: 0 }); home(); };
  zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
  // 普攻
  const atk = $('#t-atk'); let atkT = 0;
  atk.addEventListener('pointerdown', (e) => { e.preventDefault(); app.sfx.start(); atk.classList.add('pressed'); send({ c: 'smart' }); clearInterval(atkT); atkT = setInterval(() => send({ c: 'smart' }), 450); });
  const atkUp = () => { atk.classList.remove('pressed'); clearInterval(atkT); };
  atk.addEventListener('pointerup', atkUp); atk.addEventListener('pointercancel', atkUp); atk.addEventListener('pointerleave', atkUp);
  $('#t-home').onclick = () => send({ c: 'recall' });
  $('#t-item').onclick = (e) => { const s = +e.currentTarget.dataset.s; if (s >= 0) useSlot(s); };
  // 技能：點一下自動瞄、按住拖自己瞄
  const cancel = $('#t-cancel');
  for (const k of SKEYS) {
    const b = $('#t-' + k);
    let pid = null, sx = 0, sy = 0, dragged = false;
    b.addEventListener('pointerdown', (e) => {
      if (e.target.classList.contains('plus')) return;
      e.preventDefault(); app.sfx.start();
      const me = app.sess.me, why = whyCant(app.sess.V, me, k);
      if (why) { toast(ERR[why] || '不行', 'warn', 1); app.sfx.play('error'); return; }
      pid = e.pointerId; b.setPointerCapture(pid); sx = e.clientX; sy = e.clientY; dragged = false; b.classList.add('pressed');
      const [ax, ay] = autoAim(k);
      app.aim = { k, x: ax, y: ay, touch: true };
      cancel.hidden = false;
    });
    b.addEventListener('pointermove', (e) => {
      if (e.pointerId !== pid) return;
      const dx = e.clientX - sx, dy = e.clientY - sy, l = Math.hypot(dx, dy);
      if (l > 18) dragged = true;
      if (!dragged) return;
      const me = app.sess.me, s = app.T.heroes[me.key][k];
      const R = s.range || 400, k2 = s.type === 'point_aoe' || s.type === 'blink' || s.type === 'dash' ? clamp(l / 90, 0, 1) : 1;
      app.aim.x = me.x + dx / l * R * k2; app.aim.y = me.y + dy / l * R * k2;
      const cr = cancel.getBoundingClientRect(); app.aim.cancel = e.clientX > cr.left - 10 && e.clientX < cr.right + 10 && e.clientY > cr.top - 10 && e.clientY < cr.bottom + 10;
      cancel.style.background = app.aim.cancel ? '#ff9a8a' : '';
    });
    const up = (e) => {
      if (e.pointerId !== pid) return; pid = null; b.classList.remove('pressed'); cancel.hidden = true; cancel.style.background = '';
      const a = app.aim; if (!a) return;
      if (a.cancel) { app.aim = null; return; }
      let t = 0;
      if (!dragged) { const tg = autoTarget(k); t = tg ? tg.id : 0; }
      castAt(k, a.x, a.y, t);
    };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', (e) => { if (e.pointerId === pid) { pid = null; app.aim = null; cancel.hidden = true; b.classList.remove('pressed'); } });
  }
}
function autoTarget(k) {
  const V = app.sess.V, me = app.sess.me, s = app.T.heroes[me.key][k];
  const R = (s.range || s.radius || 400) + 250;
  let best = null, bs = Infinity;
  for (const e of V.ents) {
    if (e.dead || e.team === me.team || !(e.kind === 'hero' || e.kind === 'creep' || e.kind === 'neutral')) continue;
    if (e.kind === 'hero' && e.respawnT > 0) continue;
    if (!V.vis[me.team].has(e.id)) continue;
    const d = Math.hypot(e.x - me.x, e.y - me.y); if (d > R) continue;
    const sc = d + (e.kind === 'hero' ? 0 : 700);
    if (sc < bs) { bs = sc; best = e; }
  }
  return best;
}
function autoAim(k) {
  const me = app.sess.me, s = app.T.heroes[me.key][k];
  if (s.type === 'ally_shield') { return [me.x, me.y]; }
  const t = autoTarget(k);
  if (t) return [t.x, t.y];
  const R = s.range || 300; return [me.x + (me.face || 1) * R, me.y];
}

// ================== 商店 ==================
let shopSel = null, shopKey = '', bagKey = '';
function onStall(e) {
  const me = app.sess.me; if (!me) return false;
  const [x, y] = app.R.toWorld(e.clientX, e.clientY), [sx, sy] = app.R.stallAt(me.team);
  return x > sx - 115 && x < sx + 115 && y > sy - 250 && y < sy + 10;
}
function toggleShop() { const sh = $('#shop'); sh.hidden = !sh.hidden; if (!sh.hidden) { app.sfx.play('click'); renderShop(); } }
function nextRec(me) { const T = app.T, list = T.builds[T.heroBuild[me.key]]; if (!list) return null; const have = me.items.concat(me.stash || []).map((i) => i.id); for (const id of list) { if (T.items[id].use) continue; const I = T.items[id]; if (have.includes(id)) continue; if (I.from) return id; const parentNeeds = list.find((p) => T.items[p].from && T.items[p].from.includes(id) && !have.includes(p)); if (parentNeeds) return parentNeeds; return id; } return null; }
function renderShop(soft = false) {
  const T = app.T, V = app.sess.V, me = app.sess.me;
  $('#shop-gold').textContent = Math.floor(me.gold);
  const here = nearShop(V, me);
  const note = (here ? '在雜貨店旁邊，買了馬上放進背包。' : '離商店有點遠：買了會由紙飛機快遞送過去。') + (IS_TOUCH ? '' : '清單上點兩下或按右鍵也能直接買。');
  if ($('#shop-note').textContent !== note) $('#shop-note').textContent = note;
  const rec = nextRec(me);
  if (!shopSel) shopSel = rec || 'fruit';
  const groups = [['消耗品', (I) => I.use], ['基本', (I) => !I.use && !I.from], ['合成', (I) => I.from]];
  if (!soft || !$('#shop-list').childElementCount) {
    $('#shop-list').innerHTML = groups.map(([name, f]) => `<h5>${name}</h5><div class="grid">${Object.entries(T.items).filter(([, I]) => f(I)).map(([id, I]) => `<button type="button" class="it" data-id="${id}"><canvas width="68" height="68"></canvas><div><b>${I.name}${id === rec ? '<span class="rec">推薦</span>' : ''}</b><small class="pr"></small></div></button>`).join('')}</div>`).join('');
    for (const b of $$('#shop-list .it')) {
      b.querySelector('canvas').getContext('2d').drawImage(itemIcon(b.dataset.id, 34), 0, 0);
      b.onclick = () => { shopSel = b.dataset.id; app.sfx.play('click'); renderShop(true); };
      b.ondblclick = () => send({ c: 'buy', i: b.dataset.id });
      b.oncontextmenu = (e) => { e.preventDefault(); shopSel = b.dataset.id; send({ c: 'buy', i: b.dataset.id }); };
    }
  }
  for (const b of $$('#shop-list .it')) {
    const { cost } = priceFor(V, me, b.dataset.id);
    b.querySelector('.pr').textContent = cost + ' 金';
    b.classList.toggle('poor', me.gold < cost); b.classList.toggle('on', b.dataset.id === shopSel);
  }
  const I = T.items[shopSel], { cost } = priceFor(V, me, shopSel);
  // 右邊說明與背包：內容變了才重畫。每 0.1 秒重畫的話，「買下來」會在滑鼠按下到放開之間被換成新的一顆，真人怎麼點都買不到。
  // 說明只看「選了哪一件、合成零件各有幾個」，所以連買好幾顆果子時按鈕也不會被換掉
  const have = {}; for (const it of me.items.concat(me.stash || [])) have[it.id] = (have[it.id] || 0) + (it.n || 1);
  const key = shopSel + '|' + (I.from ? I.from.map((p) => have[p] || 0).join(',') : '');
  if (key !== shopKey || !$('#shop-detail .buy')) {
    shopKey = key;
    const from = I.from ? `<div class="from">由 ${I.from.map((p) => { const ok = have[p] > 0; if (ok) have[p]--; return `<span class="${ok ? 'have' : ''}"><canvas data-i="${p}" width="44" height="44"></canvas>${T.items[p].name}${ok ? ' ✓' : ''}</span>`; }).join('＋')}＋${I.cost} 金合成</div>` : '';
    $('#shop-detail').innerHTML = `<div class="hd"><canvas data-i="${shopSel}" width="96" height="96"></canvas><div><h4>${I.name}</h4><b class="cost"></b></div></div>${from}<p>${I.desc}</p><button type="button" class="btn primary buy"></button>`;
    for (const c of $$('#shop-detail canvas[data-i]')) c.getContext('2d').drawImage(itemIcon(c.dataset.i, c.width / 2), 0, 0);
    $('#shop-detail .buy').onclick = () => send({ c: 'buy', i: shopSel });
  }
  const bKey = JSON.stringify(me.items) + '|' + (me.stash || []).length;
  if (bKey !== bagKey) {
    bagKey = bKey;
    $('#shop-bag').innerHTML = '';
    for (let i = 0; i < 6; i++) { const it = me.items[i]; const s = document.createElement('div'); s.className = 'slot' + (it ? '' : ' empty'); if (it) { s.style.backgroundImage = `url(${iconUrl(it.id)})`; if (it.n > 1) s.innerHTML = `<span class="n">${it.n}</span>`; } $('#shop-bag').appendChild(s); }
    if ((me.stash || []).length) { const s = document.createElement('span'); s.style.fontSize = '12px'; s.textContent = `快遞中 ${me.stash.length} 件`; $('#shop-bag').appendChild(s); }
  }
  // 價錢與按鈕：原地改字，不換元素
  const poor = me.gold < cost, btn = $('#shop-detail .buy'), label = poor ? `還差 ${Math.ceil(cost - me.gold)} 金` : '買下來';
  if (btn.disabled !== poor) btn.disabled = poor;
  if (btn.textContent !== label) btn.textContent = label;
  const cb = $('#shop-detail .cost'); if (cb.textContent !== cost + ' 金') cb.textContent = cost + ' 金';
}

// ================== 戰績、選單、援軍 ==================
function renderBoard(into = '#board-body') {
  const T = app.T, V = app.sess.V, me = app.sess.me;
  let html = '<table class="board"><tr><th></th><th>英雄</th><th>等級</th><th>擊倒/倒下/助攻</th><th>補刀</th><th>金錢</th><th>道具</th></tr>';
  for (const team of [0, 1]) {
    html += `<tr><td colspan="7" class="tm t${team}">${T.teams[team].name}　${V.teams[team].kills} 擊倒</td></tr>`;
    for (const h of V.heroes.filter((x) => x.team === team)) {
      html += `<tr class="${h.id === me.id ? 'mine' : ''}"><td><img class="f" src="art/${h.key}_face.webp" alt=""></td><td>${T.heroes[h.key].name}${h.pname ? `<small>（${esc(h.pname)}）</small>` : h.ctrl === 'bot' ? '<small>（電腦）</small>' : ''}</td><td>${h.level}</td><td>${h.kills} / ${h.deaths} / ${h.assists}</td><td>${h.lh}</td><td>${team === me.team || into !== '#board-body' ? Math.floor(h.gold) : '？'}</td><td class="its">${h.items.map((it) => `<img src="${iconUrl(it.id)}" alt="" width="20" height="20">`).join('')}</td></tr>`;
    }
  }
  $(into).innerHTML = html + '</table>';
}
function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }
function openMenu() {
  $('#menu').hidden = false;
  if (app.sess && app.sess.kind === 'local') app.paused = true;
  $('#mn-sound').textContent = '音效：' + (app.sfx.on ? '開' : '關');
  $('#mn-music').textContent = '音樂：' + (app.sfx.musicOn ? '開' : '關');
  $('#mn-lock').textContent = '鏡頭：' + (app.lock ? '跟著我' : '自由移動');
}
function bindMenus() {
  $('#b-menu').onclick = openMenu;
  $('#b-shop').onclick = toggleShop;
  $('#b-tab').onclick = () => { $('#board').hidden = false; renderBoard(); };
  $('#b-recall').onclick = () => send({ c: 'recall' });
  $('#b-reinf').onclick = openReinf;
  $('#mn-sound').onclick = () => { app.sfx.setMute(app.sfx.on); openMenu(); };
  $('#mn-music').onclick = () => { app.sfx.setMusic(!app.sfx.musicOn); openMenu(); };
  $('#mn-lock').onclick = () => { app.lock = !app.lock; openMenu(); };
  $('#mn-help').onclick = () => { $('#menu').hidden = true; $('#help').hidden = false; };
  $('#mn-quit').onclick = () => { $('#menu').hidden = true; quit(); };
  new MutationObserver(() => { if ($('#menu').hidden) app.paused = false; }).observe($('#menu'), { attributes: true, attributeFilter: ['hidden'] });
  for (const b of $$('#reinf [data-lane]')) b.onclick = () => { send({ c: 'reinf', lane: b.dataset.lane }); $('#reinf').hidden = true; };
  $('#end-title').onclick = () => { click(); quit(); };
  $('#end-again').onclick = () => { click(); const o = app.opts; quit(); if (o && o.online) show('room'); else startSolo(o); };
}
function openReinf() {
  const T = app.T, R = T.reinforce;
  $('#reinf-note').textContent = R.desc + '（全隊共用 ' + R.cooldown + ' 秒冷卻）';
  $('#reinf').hidden = false;
}
function quit() {
  cancelAnimationFrame(raf);
  if (app.sess) app.sess.close();
  app.sess = null; app.ended = false; app.aim = null;
  $('#hud').hidden = true; $$('.sheet').forEach((s) => { s.hidden = true; });
  show('title');
}

// ================== 結束 ==================
function gameOver(V, me) {
  app.ended = true;
  const T = app.T, win = V.winner === me.team;
  app.sfx.play(win ? 'win' : 'lose');
  setTimeout(() => {
    cancelAnimationFrame(raf);
    $('#hud').hidden = true; $$('.sheet').forEach((s) => { s.hidden = true; });
    show('end');
    $('#end-img').src = `art/${me.key}${win ? '_ult' : '_sad'}.webp`;
    $('#end-h').textContent = win ? `${T.teams[me.team].name}贏了！` : `${T.teams[1 - me.team].name}贏了…`;
    $('#end-p').textContent = `比賽時間 ${fmt(V.t)}。${win ? '大沙漏被你們拆下來了！' : '下次早點出裝、多補刀試試看。'}`;
    renderBoard('#end-board');
    const g = +(localStorage.getItem('moba-games') || 0) + 1, w = +(localStorage.getItem('moba-wins') || 0) + (win ? 1 : 0);
    localStorage.setItem('moba-games', g); localStorage.setItem('moba-wins', w);
    $('#best').textContent = `你打了 ${g} 場，贏了 ${w} 場。`;
    if (app.sess) app.sess.close();
    app.sess = null; app.ended = false;
  }, 2600);
}

// ================== 連線房間 ==================
let room = null;
function bindRoom() {
  $('#room-name').value = localStorage.getItem('moba-name') || '';
  const nm = () => { const n = $('#room-name').value.trim().slice(0, 8) || '玩家'; localStorage.setItem('moba-name', n); return n; };
  $('#room-host').onclick = async () => { click(); await ensureArt(); $('#loading').hidden = true; room = await hostRoom(app.T, { name: nm(), hero: app.pick.hero }, roomUi); };
  $('#room-go').onclick = async () => { click(); const code = cleanCode($('#room-in').value); if (code.length !== 4) { roomStatus('房號是 4 個字'); return; } await ensureArt(); $('#loading').hidden = true; room = await joinRoom(app.T, code, { name: nm(), hero: app.pick.hero }, roomUi); };
  $('#room-copy').onclick = () => { const url = location.origin + location.pathname + '#room=' + $('#room-code').textContent; navigator.clipboard && navigator.clipboard.writeText(url); roomStatus('邀請連結複製好了，貼給朋友吧'); };
  for (const b of $$('#room-lobby [data-team]')) b.onclick = () => room && room.setTeam(+b.dataset.team);
  for (const b of $$('#room-diff button')) b.onclick = () => { $$('#room-diff button').forEach((x) => x.classList.toggle('on', x === b)); room && room.setDiff(b.dataset.v); };
  $('#room-start').onclick = () => room && room.start();
  $('#room-heroes').innerHTML = Object.keys(app.T.heroes).map((k) => heroCard(app.T, k)).join('');
  for (const b of $$('#room-heroes .hero')) b.onclick = () => { app.pick.hero = b.dataset.k; localStorage.setItem('moba-hero', b.dataset.k); room && room.setHero(b.dataset.k); app.sfx.play('selectHero'); };
}
function roomStatus(t) { $('#room-status').textContent = t; }
function leaveRoom() { if (room) { room.close(); room = null; } $('#room-join').hidden = false; $('#room-lobby').hidden = true; }
const roomUi = {
  status: roomStatus,
  lobby(st) {
    const T = app.T;
    $('#room-join').hidden = true; $('#room-lobby').hidden = false;
    $('#room-code').textContent = st.code;
    $('#room-hostopts').hidden = !st.isHost;
    for (const team of [0, 1]) {
      $('#room-t' + team).innerHTML = st.players.filter((p) => p.team === team).map((p) => `<li><img src="art/${p.hero}_face.webp" alt="">${esc(p.name)} <small>${T.heroes[p.hero].name}${p.id === st.myId ? '（你）' : ''}${p.host ? '・房主' : ''}</small></li>`).join('') + `<li><small>空位會由電腦補上（共 5 人）</small></li>`;
    }
    const mine = st.players.find((p) => p.id === st.myId);
    for (const b of $$('#room-heroes .hero')) {
      const taken = st.players.find((p) => p.hero === b.dataset.k && p.id !== st.myId);
      b.classList.toggle('on', mine && mine.hero === b.dataset.k); b.classList.toggle('taken', !!taken);
    }
    roomStatus(st.isHost ? `房間裡有 ${st.players.length} 個人。人到齊了就按「開打」。` : '等房主開打…');
  },
  start(sess, opts) { startSession(sess, { ...opts, online: true }); },
  error(t) { roomStatus(t); $('#room-join').hidden = false; $('#room-lobby').hidden = true; },
};

bindDesktop(); bindTouch(); bindMenus();
boot();
