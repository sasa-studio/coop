// 沙沙寫天氣：畫面、手寫輸入、流程。規則在 sim.js，辨識在 recognize.js，數值在 data/level.json。
import '../../mini/compat.js';
import { Ease, Spring } from '../../js/feel.js';
import { makeRecognizer } from './recognize.js';
import { decide, waitFor } from './decide.js';
import { createSim, ORDER } from './sim.js';
import { createGlass, fitGlyph, polyline } from './glass.js';
import { createFx } from './fx.js';
import { play, unlock, startMusic, stopMusic, setSound, soundOn } from './audio.js';
import { makeCard } from './card.js';

const $ = (s) => document.querySelector(s), INK = '#3b2a20', TAU = Math.PI * 2;
const FONT = 'Huninn, "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif';
const EFFECT = { 火: '燒最前面三隻', 日: '補一顆心、散霧', 雨: '全部淋濕', 雷: '打一隻，淋濕會連鎖', 風: '全部吹遠', 冰: '凍住三隻' };
const here = (p) => new URL(p, import.meta.url).href;
const img = (n) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = here('../art/' + n + '.webp'); });
const count = (code) => { if (navigator.webdriver) return; import('../../mini/rally.js').then((m) => m.logPlay(code)).catch(() => {}); };

const cv = $('#cv'), c = cv.getContext('2d'), stage = $('#stage');
const glass = createGlass(), fx = createFx();
let L, GLYPH, recognize, sim, ART = {};
let W = 0, H = 0, dpr = 1, S = {}, G = {};       // S＝巷子、G＝玻璃
let mode = 'title', last = 0, clock = 0;
let sky = { rain: 0, night: 0, rainT: 0, sunT: 0 };
let strokes = [], cur = null, pid = null, timer = 0, pending = false, asking = null;
let ghost = null, flying = [], best = {}, wrote = { total: 0, first: 0 };
const view = new Map();                          // 每隻怪的彈跳狀態
const sasa = { pose: 'hi2', until: 0, sq: new Spring(1, 420, 15) };

// ───── 版面 ─────
function layout() {
  const vw = innerWidth, vh = innerHeight, wide = vw > vh * 1.05;
  W = wide ? Math.min(vw, vh * 2.4, 1240) : Math.min(vw, vh * 0.72); H = vh;
  stage.style.width = W + 'px'; stage.style.height = H + 'px';
  dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  if (wide) { const g = Math.min(W * 0.45, H * 1.15); S = { x: 0, y: 0, w: W - g, h: H }; G = { x: W - g + 8, y: 12, w: g - 20, h: H - 24 }; }
  else { const sh = Math.round(H * 0.54); S = { x: 0, y: 0, w: W, h: sh }; G = { x: 12, y: sh + 10, w: W - 24, h: H - sh - 22 }; }
  glass.layout(G.w, G.h, dpr, ART.bg_sunny);
  strokes = []; cur = null;
  Object.assign($('#pad-ui').style, { left: G.x + 'px', top: G.y + 'px', width: G.w + 'px', height: G.h + 'px' });
  $('#hud').style.width = S.w + 'px';
  Object.assign($('#bosshp').style, { left: S.w * 0.16 + 'px', width: S.w * 0.68 + 'px', top: '58px' });
  Object.assign($('#toast').style, { width: S.w + 'px', top: S.h * 0.55 + 'px' });
}
const unit = () => Math.min(S.w, S.h * 1.05);
function place(e) {
  const p = Math.pow(Math.max(0, 1 - e.z), 1.45), y = S.y + S.h * (e.boss ? 0.57 + 0.36 * p : 0.4 + 0.5 * p);
  const k = e.boss ? 0.55 + 0.45 * p : 0.36 + 0.64 * p;
  return { x: S.x + S.w * 0.53 + e.x * S.w * (0.12 + 0.23 * p), y, k, size: unit() * (e.boss ? 0.56 : 0.29) * k * (e.boss ? 1.05 : 1) };
}

// ───── 手寫 ─────
function pos(ev) { const r = cv.getBoundingClientRect(); return [ev.clientX - r.left - G.x, ev.clientY - r.top - G.y]; }
const inGlass = (p) => p[0] >= 0 && p[1] >= 0 && p[0] <= G.w && p[1] <= G.h;
cv.addEventListener('pointerdown', (ev) => {
  ev.preventDefault(); unlock();
  if (mode !== 'play' || pid !== null || asking) return;
  const p = pos(ev); if (!inGlass(p)) return;
  pid = ev.pointerId; try { cv.setPointerCapture(pid); } catch { /* 舊瀏覽器 */ }
  clearTimeout(timer); pending = false;
  cur = [p]; glass.down(p); play('squeak'); $('#tip').classList.add('dim');
});
cv.addEventListener('pointermove', (ev) => {
  if (ev.pointerId !== pid || !cur) return;
  for (const e of (ev.getCoalescedEvents && ev.getCoalescedEvents().length ? ev.getCoalescedEvents() : [ev])) {
    const p = pos(e), q = cur[cur.length - 1];
    p[0] = Math.max(2, Math.min(G.w - 2, p[0])); p[1] = Math.max(2, Math.min(G.h - 2, p[1]));
    if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 2) continue;
    glass.move(q, p); cur.push(p);
  }
});
function up(ev) {
  if (ev.pointerId !== pid) return;
  pid = null; if (!cur) return;
  strokes.push(cur); glass.up(cur[cur.length - 1]); cur = null; pending = true;
  if (strokes.length > 40) return finish();
  timer = setTimeout(finish, waitFor(recognize(strokes), strokes.length));
}
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
for (const t of ['touchstart', 'touchmove']) cv.addEventListener(t, (e) => e.preventDefault(), { passive: false });

function wipe() { clearTimeout(timer); strokes = []; cur = null; pid = null; pending = false; asking = null; $('#ask').hidden = true; glass.wipe(); }
function finish() {
  pending = false;
  if (mode !== 'play' || !strokes.length) return;
  // 只點了一下（手滑）就當沒寫
  let ink = 0; for (const s of strokes) for (let i = 1; i < s.length; i++) ink += Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]);
  if (ink < 40) { wipe(); $('#tip').classList.remove('dim'); return; }
  const list = recognize(strokes), d = decide(list); wrote.total++;
  if (d.type === 'cast') { wrote.first++; cast(d.ch, d.grade); return; }
  play('huh');
  if (d.type === 'ask') {
    asking = d; const box = $('#ask div'); box.textContent = ''; $('#ask p').textContent = '你寫的是';
    for (const ch of d.options) { const b = document.createElement('button'); b.textContent = ch; b.onclick = () => { asking = null; $('#ask').hidden = true; cast(ch, 0); }; box.append(b); }
    const no = document.createElement('button'); no.className = 'no'; no.textContent = '重寫'; no.onclick = wipe; box.append(no);
    $('#ask').hidden = false;
  } else { tip('看不出來是哪個字，再寫一次。下面的字可以點，會教你怎麼寫'); wipe(); pose('think2', 1.4); }
}
function cast(ch, grade) {
  const old = best[ch];
  if (!old || grade >= old.grade) best[ch] = { grade, strokes: strokes.map((s) => s.map((p) => p.slice())) };
  const f = strokes; strokes = []; glass.wipe();
  flying.push({ ch, grade, strokes: f.map((s) => s.map((p) => [p[0] + G.x, p[1] + G.y])), t: 0 });
  if (ghost && ghost.ch === ch) ghost = null;
  pose('great2', 0.9); play('tap');
}

// ───── 流程 ─────
function show(id) { for (const s of document.querySelectorAll('.sheet')) s.classList.toggle('on', s.id === id); }
function pose(p, s) { sasa.pose = p; sasa.until = clock + s; sasa.sq.kick(3.2); }
function tip(t) { const e = $('#tip'); e.textContent = t || ''; e.classList.remove('dim'); }
function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); }
function heartsUi(pop) {
  const h = $('#hearts');
  if (h.children.length !== L.hearts) h.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 20.5C5 15.500 2.500 12 2.500 8.300 2.500 5.400 4.700 3.500 7.200 3.500c2 0 3.700 1.100 4.800 3 1.100-1.900 2.800-3 4.800-3 2.500 0 4.700 1.900 4.700 4.800 0 3.700-2.500 7.200-9.500 12.200z"/></svg>'.repeat(L.hearts);
  [...h.children].forEach((x, i) => { x.classList.toggle('off', i >= sim.S.hearts); x.classList.toggle('pop', pop && i === sim.S.hearts - 1); });
  h.setAttribute('aria-label', `剩 ${sim.S.hearts} 顆心`);
}
function begin() {
  unlock(); startMusic('calm'); count('skywrite');
  sim = createSim(L); best = {}; wrote = { total: 0, first: 0 }; view.clear(); fx.clear(); flying = [];
  sky = { rain: 0, night: 0, rainT: 0, sunT: 0 };
  play_(); sim.startWave(0);
}
function play_() { mode = 'play'; show(''); $('#hud').hidden = $('#pad-ui').hidden = false; last = 0; wipe(); glass.full(); }
function toTitle() { mode = 'title'; stopMusic(); show('title'); $('#hud').hidden = $('#pad-ui').hidden = $('#bosshp').hidden = true; fx.clear(); wipe(); }
function pause() { if (mode !== 'play') return; mode = 'pause'; clearTimeout(timer); stopMusic(); show('pause'); }
function resume() { play_(); startMusic(sim.S.boss ? 'boss' : 'calm'); }
function handle(ev) {
  const e = ev.e, at = e && place(e);
  switch (ev.type) {
    case 'wave':
      heartsUi(); $('#wave').textContent = ev.boss ? '魔王' : `第 ${ev.i + 1} 波`; tip(ev.tip); setGhost(ev.teach);
      $('#bosshp').hidden = !ev.boss; $('#bosshp b').textContent = L.boss.name; startMusic(ev.boss ? 'boss' : 'calm');
      if (ev.boss) { play('boss'); toast('颱風眼來了'); pose('wow2', 1.6); fx.kick(9); }
      break;
    case 'spawn': view.set(e.id, { sq: new Spring(0.2, 260, 13), born: clock }); view.get(e.id).sq.target = 1; break;
    case 'cast': spell(ev); break;
    case 'weak': play('weak'); fx.ring(at.x, at.y - at.size * 0.5, at.size * 0.8, '#fff'); fx.burst(at.x, at.y - at.size * 0.5, 10, { v: 240, p: { kind: 'star', s: 9, col: L.spells[ev.ch].color } }); fx.kick(5); hitstop = 0.07; break;
    case 'hit': { const v = view.get(e.id); if (v) v.sq.kick(ev.why === 'burn' ? -2 : -7); if (ev.why !== 'burn') play('hit'); if (e.boss) $('#bosshp s').style.width = Math.max(0, 100 * e.hp / e.max) + '%'; if (e.boss || e.weak !== ev.why) fx.num(at.x + (Math.random() - 0.5) * 30, at.y - at.size * 0.7, String(Math.max(1, Math.round(ev.n))), e.boss && ev.n >= 5 ? '#ffd23c' : '#fff', e.boss && ev.n >= 5); break; }
    case 'die': play('die'); fx.burst(at.x, at.y - at.size * 0.45, 14, { v: 190, p: { kind: 'puff', col: '#fffaf1', s: at.size * 0.09 } }); fx.burst(at.x, at.y - at.size * 0.45, 6, { v: 230, up: 60, p: { kind: 'star', col: '#ffd23c', s: 8, g: 260 } }); view.delete(e.id); break;
    case 'combo': toast(ev.name); play('combo'); fx.kick(8); break;
    case 'heal': heartsUi(true); play('heal'); fx.num(S.x + S.w * 0.17, S.y + S.h * 0.62, '+1', '#ff8a7a', true); break;
    case 'ouch': heartsUi(); play('ouch'); fx.kick(12); fx.flash(0.5, '228,87,61'); pose('cry2', 1.1); if (navigator.vibrate) try { navigator.vibrate(60); } catch { /* 不支援 */ } break;
    case 'bossPhase': toast(ev.part === 2 ? '快撐不住了' : '颱風眼生氣了'); play('boss'); fx.kick(10); break;
    case 'summon': play('boss'); break;
    case 'clear': play('clear'); { const h = L.waves[ev.i].hint; if (h) tip(h); else tip('這一波擋下來了'); } setGhost(null); pose('great2', 1.2); break;
    case 'won': won(); break;
    case 'lost': mode = 'lost'; stopMusic(); play('lost'); setTimeout(() => { if (mode !== 'lost') return; $('#lose-tip').textContent = loseTip(); show('lose'); }, 900); break;
  }
}
function loseTip() {
  const w = sim.S.wave;
  if (w === L.waves.length - 1) return '颱風眼每被打中一次，怕的字就會換。先寫「雨」淋濕牠，「雷」會更痛。';
  if (w === 3) return '先寫「雨」把大家淋濕，再寫「雷」，會一次電到全部。';
  return '來不及寫的時候，先寫「風」把大家吹遠。再來一次，怪會走慢一點。';
}
let hitstop = 0;
function spell({ ch, targets }) {
  play(ch); const at = (e) => place(e);
  if (ch !== '雷') fx.sheet(ch, S);
  if (ch === '雨') { sky.rainT = 7; sky.sunT = 0; }
  if (ch === '日') { sky.sunT = 4; sky.rainT = 0; fx.flash(0.35, '255,240,180'); }
  if (ch === '火') { fx.kick(4); for (const id of targets) { const p = at(id); if (p) fx.burst(p.x, p.y - p.size * 0.35, 8, { v: 80, up: 90, p: { kind: 'flame', s: p.size * 0.16, vr: 0, rot: 0 } }); } }
  if (ch === '冰') { fx.flash(0.25, '200,240,255'); for (const id of targets) { const p = at(id); if (p) fx.burst(p.x, p.y - p.size * 0.4, 9, { v: 200, p: { kind: 'shard', s: 10, col: '#d8f5ff', g: 300 } }); } }
  if (ch === '雷') {
    fx.flash(0.7); fx.kick(11); let prev = null;
    targets.forEach((id, i) => { const p = at(id); if (!p) return; const y = p.y - p.size * 0.5; if (i === 0) { fx.bolt(p.x + 30, S.y - 10, p.x, y, 20); fx.bolt(p.x - 46, S.y - 10, p.x, y, 26); } else fx.bolt(prev.x, prev.y, p.x, y, 14); prev = { x: p.x, y }; fx.burst(p.x, y, 7, { v: 210, p: { kind: 'star', s: 7, col: '#ffe98a' } }); });
  }
}
function setGhost(ch) { ghost = ch ? { ch, t: 0 } : null; chipsUi(); }
function chipsUi() { const t = sim && sim.S.teach; for (const b of $('#chips').children) { b.classList.toggle('on', !!ghost && ghost.ch === b.textContent); b.classList.toggle('want', t === b.textContent && !(ghost && ghost.ch === t)); } }

async function won() {
  mode = 'won'; stopMusic(); play('won'); pose('great2', 9); $('#bosshp').hidden = true; toast('天氣放晴了'); sky.sunT = 99; sky.rainT = 0; fx.sheet('日', S); count('skywriteend');
  const st = sim.S.stats, data = { best, grades: st.grades, casts: st.casts, combos: st.combos, time: st.time, face: ART.sasa_great2, order: ORDER, colors: Object.fromEntries(ORDER.map((x) => [x, L.spells[x].color])) };
  try { await document.fonts.ready; } catch { /* 沒有也能畫 */ }
  const out = await makeCard(data);
  setTimeout(async () => {
    if (mode !== 'won') return;
    mode = 'result'; $('#card').src = out.url;
    $('#res-line').textContent = `寫了 ${st.casts} 個字，一次就認出來 ${Math.round(100 * wrote.first / Math.max(1, wrote.total))}%`;
    show('result');
    try {
      const m = await import('../../mini/share.js');
      m.mountShare($('#share'), { game: 'skywrite', text: () => `我在起霧的玻璃上寫字，把颱風眼趕走了。我的字是「${out.title}」，換你寫`, url: () => 'https://sasa-games.web.app/skywrite/', blob: () => out.blob, img: $('#card'), fileName: 'sasa-skywrite.png', saveName: '沙沙寫天氣.png' });
    } catch { /* 分享按鈕壞了不影響結果 */ }
  }, 2400);
}

// ───── 畫面 ─────
function rr(x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }
function bgDraw(im, a, S) {
  if (!im || a <= 0) return;
  const hor = im === ART.bg_night ? 0.47 : 0.5, sw = Math.min(im.width, (im.height * 0.94) * S.w / S.h), sh = sw * S.h / S.w;
  const sy = Math.max(0, Math.min(im.height - sh, im.height * hor - 0.37 * sh));
  c.globalAlpha = a; c.drawImage(im, (im.width - sw) / 2, sy, sw, sh, S.x - 8, S.y - 8, S.w + 16, S.h + 16); c.globalAlpha = 1;
}
function drawEnemy(e) {
  const p = place(e), v = view.get(e.id); if (!v) return;
  const im = ART[e.kind]; const cold = e.freeze > 0, hop = cold ? 0 : Math.abs(Math.sin((clock - v.born) * (e.boss ? 2 : 4.4) + e.id));
  const sq = Math.max(0.25, v.sq.value), s = p.size, lift = e.kind === 'fog' || e.kind === 'cloud' || e.boss ? s * 0.1 + hop * s * 0.05 : hop * s * 0.13;
  c.save(); c.translate(p.x, p.y);
  c.fillStyle = 'rgba(38,30,40,.28)'; c.beginPath(); c.ellipse(0, 0, s * 0.36 * (1 - lift / s), s * 0.09, 0, 0, TAU); c.fill();
  c.translate(cold ? Math.sin(clock * 40) * (e.freeze < 0.6 ? 1.6 : 0) : Math.sin((clock - v.born) * 2.2 + e.id) * s * 0.03, -lift);
  c.scale(2 - Math.min(1.6, sq) - 0 * hop, sq * (cold ? 1 : 0.95 + hop * 0.07));
  if (im) c.drawImage(im, -s / 2, -s * 0.97, s, s);
  if (e.wet > 0) for (let i = 0; i < 4; i++) { const u = (clock * 1.1 + i * 0.27) % 1; c.fillStyle = `rgba(74,168,232,${0.95 * (1 - Ease.inCubic(u))})`; c.beginPath(); c.arc((i - 1.5) * s * 0.21, -s * (0.75 - 0.6 * Ease.inCubic(u)), s * 0.032 + 1, 0, TAU); c.fill(); }
  if (e.burn > 0) for (let i = 0; i < 3; i++) { c.save(); c.translate((i - 1) * s * 0.24, -s * 0.08); fx.flame(c, s * (0.11 + 0.03 * Math.sin(clock * 17 + i * 2))); c.restore(); }
  if (cold) { c.globalAlpha = 0.62; c.fillStyle = '#bfeaf8'; c.strokeStyle = '#4d8fb0'; c.lineWidth = 2.5; c.lineJoin = 'round'; c.beginPath(); c.moveTo(-s * 0.46, 0); c.lineTo(-s * 0.5, -s * 0.72); c.lineTo(-s * 0.26, -s * 1.0); c.lineTo(s * 0.3, -s * 0.98); c.lineTo(s * 0.5, -s * 0.66); c.lineTo(s * 0.44, 0); c.closePath(); c.fill(); c.globalAlpha = 1; c.stroke(); c.strokeStyle = '#fff'; c.lineWidth = 4; c.beginPath(); c.moveTo(-s * 0.35, -s * 0.66); c.lineTo(-s * 0.2, -s * 0.84); c.stroke(); }
  c.restore();
}
function drawBubble(e) { // 頭上的字：牠怕什麼
  const p = place(e), v = view.get(e.id); if (!v) return;
  const age = Math.min(1, (clock - v.born) * 2.5), r = Math.max(14, Math.min(23, unit() * 0.058) * (0.72 + 0.28 * p.k)) * (e.boss ? 1.4 : 1) * Ease.outBack(age);
  if (r < 4) return;
  if (v.weak !== e.weak) { v.weak = e.weak; v.pop = clock; }
  const k = 1 + 0.5 * (1 - Ease.outCubic(Math.min(1, (clock - (v.pop || 0)) * 3)));
  let y = p.y - p.size * (e.boss ? 0.98 : 1.02) - r * 0.8; y = Math.max(S.y + (e.boss ? 100 : 62), y);
  c.save(); c.translate(p.x + (e.boss ? p.size * 0.42 : 0), y); c.scale(k, k);
  c.fillStyle = '#fffaf1'; c.strokeStyle = INK; c.lineWidth = 2.5; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill(); c.stroke();
  c.fillStyle = L.spells[e.weak].color; c.globalAlpha = 0.28; c.beginPath(); c.arc(0, 0, r - 2.5, 0, TAU); c.fill(); c.globalAlpha = 1;
  c.fillStyle = INK; c.font = `${r * 1.32}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(e.weak, 0, r * 0.06); c.restore();
}
function drawSasa() {
  const im = ART['sasa_' + (sasa.until > clock ? sasa.pose : pid !== null || pending ? 'think2' : 'hi2')]; if (!im) return;
  const s = unit() * 0.33, q = sasa.sq.value, br = Math.sin(clock * 2.6) * 0.012;
  c.save(); c.translate(S.x + S.w * 0.155, S.y + S.h - 2); c.fillStyle = 'rgba(38,30,40,.25)'; c.beginPath(); c.ellipse(0, -4, s * 0.36, s * 0.07, 0, 0, TAU); c.fill();
  c.scale(2 - q - br, q + br); c.drawImage(im, -s / 2, -s * 0.97, s, s); c.restore();
}
function drawGlass() {
  const { x, y, w, h } = G;
  c.fillStyle = '#7a5138'; rr(x - 9, y - 8, w + 18, h + 16, 24); c.fill(); c.strokeStyle = INK; c.lineWidth = 3; c.stroke();
  c.fillStyle = '#96694a'; rr(x - 6, y - 5, w + 12, 5, 4); c.fill();
  c.save(); rr(x, y, w, h, 18); c.clip(); c.translate(x, y);
  c.drawImage(glass.back, 0, 0, w, h);
  const all = cur ? strokes.concat([cur]) : strokes;
  c.drawImage(glass.fog, 0, 0, w, h);
  if (ghost && !all.length && GLYPH[ghost.ch]) drawGhost(w, h);
  // 筆跡裡透出一點光
  c.lineCap = c.lineJoin = 'round'; c.strokeStyle = 'rgba(255,255,255,.34)'; c.lineWidth = 3; for (const s of all) { c.beginPath(); s.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.stroke(); }
  glass.drawDrips(c);
  c.fillStyle = 'rgba(255,255,255,.13)'; c.beginPath(); c.moveTo(w * 0.72, 0); c.lineTo(w * 0.9, 0); c.lineTo(w * 0.62, h); c.lineTo(w * 0.44, h); c.fill(); c.beginPath(); c.moveTo(w * 0.94, 0); c.lineTo(w * 0.98, 0); c.lineTo(w * 0.7, h); c.lineTo(w * 0.66, h); c.fill();
  c.restore(); c.strokeStyle = INK; c.lineWidth = 3; rr(x, y, w, h, 18); c.stroke();
}
const padBox = (w, h) => { const top = 38, s = Math.min(w * 0.8, h - top - 66); return [(w - s) / 2, top + (h - top - 58 - s) / 2, s]; };
function drawGhost(w, h) {
  const g = fitGlyph(GLYPH[ghost.ch], ...padBox(w, h)), n = g.length, lw = Math.max(13, Math.min(w, h) * 0.066);
  c.lineCap = c.lineJoin = 'round'; c.strokeStyle = 'rgba(44,82,100,.3)'; c.lineWidth = lw; for (const s of g) polyline(c, s);
  const per = 0.42, total = n * per + 0.9, t = ghost.t % total; let tipAt = null;
  c.strokeStyle = 'rgba(255,255,255,.92)'; c.lineWidth = lw * 0.62;
  g.forEach((s, i) => { const u = Math.max(0, Math.min(1, (t - i * per) / (per * 0.82))); if (u > 0) { const q = polyline(c, s, Ease.inOutCubic(u)); if (u < 1 || i === n - 1) tipAt = q; } });
  if (tipAt && t < n * per) { c.fillStyle = L.spells[ghost.ch].color; c.strokeStyle = INK; c.lineWidth = 2.5; c.beginPath(); c.arc(tipAt[0], tipAt[1], lw * 0.62, 0, TAU); c.fill(); c.stroke(); }
}
function drawFlying(dt) {
  for (const f of flying) {
    f.t += dt; const u = Math.min(1, f.t / 0.38), k = Ease.inBack(u), tx = S.x + S.w * 0.5, ty = S.y + S.h * 0.45, col = L.spells[f.ch].color;
    const gx = G.x + G.w / 2, gy = G.y + G.h / 2, sc = 1 - 0.62 * Ease.inCubic(u);
    c.save(); c.translate(gx + (tx - gx) * k, gy + (ty - gy) * k); c.scale(sc, sc); c.translate(-gx, -gy); c.lineCap = c.lineJoin = 'round';
    for (const [w, s] of [[26, INK], [20, col], [8, '#fff']]) { c.lineWidth = w; c.strokeStyle = s; for (const st of f.strokes) { c.beginPath(); st.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); if (st.length === 1) c.lineTo(st[0][0] + 0.1, st[0][1]); c.stroke(); } }
    c.restore();
    if (u >= 1) {
      f.done = true; fx.burst(tx, ty, 16, { v: 260, p: { kind: 'star', s: 9, col } }); fx.ring(tx, ty, unit() * 0.35, col);
      if (f.grade === 2) fx.num(S.x + S.w * 0.6, S.y + S.h * 0.88, '寫得真漂亮', '#ffe08a', true); else if (f.grade === 1) fx.num(S.x + S.w * 0.6, S.y + S.h * 0.88, '工整', '#d9f5e8', true);
      if (mode === 'play') { sim.cast(f.ch, f.grade); chipsUi(); }
    }
  }
  flying = flying.filter((f) => !f.done);
}
let slow = 1;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016); last = now;
  if (mode === 'pause') return;
  clock += dt;
  if (mode === 'title') demoStep(dt);
  if (mode === 'play') {
    const want = asking ? 0.08 : pid !== null || pending ? L.slowWhileWriting : 1; slow += (want - slow) * (1 - Math.exp(-dt * 14));
    if (hitstop > 0) hitstop -= dt; else if (!flying.length) sim.step(dt * slow);
  }
  if (sim) for (const ev of sim.drain()) handle(ev);
  for (const v of view.values()) v.sq.step(dt);
  sasa.sq.step(dt); glass.step(dt); fx.step(dt); if (ghost) ghost.t += dt;
  sky.rainT -= dt; sky.sunT -= dt;
  const ease = 1 - Math.exp(-dt * 3.5), bossOn = sim && sim.S.boss && mode !== 'title' && mode !== 'won' && mode !== 'result';
  sky.rain += ((sky.rainT > 0 ? 1 : 0) - sky.rain) * ease; sky.night += ((bossOn ? 1 : 0) - sky.night) * ease * 0.6;

  c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = '#24343d'; c.fillRect(0, 0, W, H);
  const A = mode === 'title' ? { x: 0, y: 0, w: W, h: H } : S;
  c.save(); c.beginPath(); c.rect(A.x, A.y, A.w, A.h); c.clip();
  const k = fx.shake; if (k > 0) c.translate(Math.sin(clock * 91) * k * 0.6, Math.cos(clock * 77) * k * 0.6);
  bgDraw(ART.bg_sunny, 1, A); bgDraw(ART.bg_rain, sky.rain * (1 - sky.night), A); bgDraw(ART.bg_night, sky.night, A);
  if (sky.night < 0.5 && sky.rain > 0.05) { c.fillStyle = `rgba(52,74,98,${0.24 * sky.rain})`; c.fillRect(S.x - 9, S.y - 9, S.w + 18, S.h + 18); }
  fx.drawBehind(c);
  if (sim && mode !== 'title') { const list = sim.S.enemies.slice().sort((a, b) => b.z - a.z); for (const e of list) drawEnemy(e); drawSasa(); fx.drawFront(c); for (const e of list) drawBubble(e); } else fx.drawFront(c);
  fx.drawFlash(c, { x: S.x - 9, y: S.y - 9, w: S.w + 18, h: S.h + 18 });
  c.restore();
  if (mode !== 'title') { drawGlass(); drawFlying(dt); }
}

// 開頭示範：玻璃上自己寫字
const demo = { cv: null, g: createGlass(), i: 0, t: 0, list: ['雨', '雷', '日'], done: new Set() };
function demoInit() { demo.cv = $('#demo canvas'); demo.g.layout(300, 110, 2, ART.bg_sunny); demo.pts = demo.list.map((ch, i) => fitGlyph(GLYPH[ch], 18 + i * 94, 16, 78)); }
function demoStep(dt) {
  if (!demo.pts) return; const d = demo, x = d.cv.getContext('2d'); d.t += dt; x.setTransform(2, 0, 0, 2, 0, 0); x.drawImage(d.g.back, 0, 0, 300, 110);
  x.drawImage(d.g.fog, 0, 0, 300, 110); let t = d.t - 0.4; x.lineCap = x.lineJoin = 'round';
  d.pts.forEach((g, i) => g.forEach((s) => { const u = Math.max(0, Math.min(1, t / 0.2)); if (u > 0) for (const [w, col] of [[10, 'rgba(31,64,82,.9)'], [3, L.spells[d.list[i]].color]]) { x.lineWidth = w; x.strokeStyle = col; polyline(x, s, Ease.inOutCubic(u)); } t -= 0.24; }));
  if (t > 2.2) d.t = 0;
}

// ───── 開始 ─────
async function boot() {
  const get = (p) => fetch(here(p)).then((r) => r.json());
  const names = ['bg_sunny', 'bg_rain', 'bg_night', 'heat', 'fog', 'hail', 'slime', 'swirl', 'cloud', 'boss', 'sasa_hi2', 'sasa_great2', 'sasa_think2', 'sasa_cry2', 'sasa_wow2'];
  const [lv, gl, ...ims] = await Promise.all([get('../data/level.json?v=1'), get('../data/glyphs.json?v=1'), ...names.map(img)]);
  L = lv; names.forEach((n, i) => (ART[n] = ims[i])); recognize = makeRecognizer(gl);
  GLYPH = {}; for (const g of gl) if (!GLYPH[g.ch]) GLYPH[g.ch] = g.strokes;
  for (const ch of ORDER) { const b = document.createElement('button'); b.textContent = ch; b.style.borderBottomColor = INK; b.setAttribute('aria-label', `看「${ch}」怎麼寫`); b.onclick = () => { unlock(); play('tap'); if (strokes.length || cur) wipe(); setGhost(ghost && ghost.ch === ch ? null : ch); if (ghost) tip(`「${ch}」：${EFFECT[ch]}`); }; $('#chips').append(b); }
  $('#book').innerHTML = ORDER.map((ch) => `<div><b>${ch}</b><span>${EFFECT[ch]}</span></div>`).join('');
  layout(); demoInit(); requestAnimationFrame(frame); document.body.dataset.ready = '1';
}
$('#btn-start').onclick = begin; $('#btn-again').onclick = begin; $('#btn-pause').onclick = pause; $('#btn-resume').onclick = resume;
$('#btn-quit').onclick = $('#btn-lose-quit').onclick = toTitle; $('#btn-wipe').onclick = () => { play('tap'); wipe(); };
$('#btn-retry').onclick = () => { view.clear(); fx.clear(); flying = []; play_(); sim.retry(); };
const soundUi = () => { $('#btn-sound').textContent = '聲音：' + (soundOn() ? '開' : '關'); };
$('#btn-sound').onclick = () => { setSound(!soundOn()); soundUi(); }; soundUi();
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
document.addEventListener('contextmenu', (e) => { if (e.target.id !== 'card') e.preventDefault(); });
let rz = 0; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(layout, 120); });
boot().then(() => { if (!navigator.webdriver) import('../../mini/visit.js').then((m) => m.countVisit('skywrite')).catch(() => {}); });
if (new URLSearchParams(location.search).has('test')) window.__sky = { get sim() { return sim; }, get mode() { return mode; }, get G() { return G; }, get wrote() { return wrote; }, glyph: () => GLYPH, box: () => padBox(G.w, G.h), wave: (i) => sim.startWave(i), hearts: (n) => { sim.S.hearts = n; heartsUi(); }, known: () => ORDER.forEach((x) => sim.S.known.add(x)) };
