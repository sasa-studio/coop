// 沙沙麵包坊：主程式（畫面流程、固定 60 格規則、本機多人、線上房號、介面）
import { layoutTags } from './tags.js';
import { BakerySim, DT, packInput, BTN } from './sim.js';
import { RECIPES, ITEMS, TILE } from './rules.js';
import { World } from './world.js';
import { Quality, LEVELS as QUALITY } from './quality.js';
import { Input, setupTouch } from './input.js';
import { Sfx } from './audio.js';
import { ROSTER, PLAYER_COLORS, preloadChars, has3D } from './chars.js';
import { makeIcons } from './icons.js';
import { Guide } from './guide.js';
import { keyNames, hintOf, loadKeys, dumpKeys } from './keys.js';
import { KeysPanel } from './keys_ui.js';
import { LessonBar, lessonStep } from './lesson.js';
import { Bots } from './bot.js';
import { Spring, Ease, pressBounce } from './feel.js';
import { openTransport, Host, Guest, makeCode, cleanCode, myId, interpSnap } from './net.js';

const $ = (id) => document.getElementById(id);
const Q = new URLSearchParams(location.search);
const [LEVELS, TUNING] = await Promise.all([fetch('data/levels.json').then((r) => r.json()), fetch('data/tuning.json').then((r) => r.json())]);
let world;
try { world = new World($('view')); } catch (e) {
  // 瀏覽器開不了 3D（WebGL 被關掉或太舊）：講清楚，不要白畫面
  const l = $('scr-load'); if (l) l.innerHTML = '<div style="max-width:420px;margin:30vh auto;text-align:center;font-size:18px;line-height:1.6">這個瀏覽器現在開不了 3D 畫面。<br>請換 Chrome、Edge 或 Safari 新版，或打開瀏覽器設定裡的「硬體加速」。</div>';
  throw e;
}
world.reach = TUNING.move.reach;
world.beltStep = (TUNING.belt && TUNING.belt.step) || 0.9;
const input = new Input();
const sfx = new Sfx();
const ME = myId();
const isTouch = matchMedia('(pointer: coarse)').matches || Q.has('touch');
document.body.classList.toggle('touch', isTouch);
setupTouch(input, $('touch'));
// 鏡頭擺廚房時要避開的 HUD：觸控鈕、暫停鈕、單人換人提示（畫面上看得到的才算）
world.hudRects = () => [...document.querySelectorAll('#touch .tb, #btn-pause, #solo-tag')].filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect());

// ---------- 存檔 ----------
const SAVE = 'sasa-bakery-save-v1';
let save = { best: {}, chars: {}, plays: {}, guide: true, hi: {} };
try { save = { ...save, ...JSON.parse(localStorage.getItem(SAVE)) }; } catch { /* 沒存檔 */ }
// 第一次來（還沒自己切過輕鬆模式）預設開輕鬆模式；玩家關掉後就記住（2026-12-12 稽查 P1-04）
if (save.assist === undefined) save.assist = true;
// 12/30 第一關改成教學、原本的第一關變第二關，1-2～1-5 各往後一號：星星、最高分、玩過次數跟著搬
if (save.v !== 2) {
  for (const k of ['best', 'hi', 'plays']) { const o = save[k] || {}, n = { ...o }; for (let i = 5; i >= 1; i--) { delete n['1-' + i]; if (o['1-' + i] !== undefined) n['1-' + (i + 1)] = o['1-' + i]; } save[k] = n; }
  save.v = 2;
}
save.lessons = save.lessons || {};
loadKeys(save.keys);
const persist = () => { try { localStorage.setItem(SAVE, JSON.stringify(save)); } catch { /* 不能存 */ } };

// ---------- 狀態 ----------
const G = {
  mode: 'load', slots: [], levelIndex: 0, sim: null, bots: null, acc: 0, last: performance.now(),
  net: null, code: null, guestSlots: [], soloActive: 0, countdown: 0, S: null, ended: false, paused: false,
  bubbles: [], pops: [], snapT: 0, pendingEvents: [], lastSnapK: -1, icons: {},
};
const screens = ['scr-load', 'scr-title', 'scr-lobby', 'scr-pause', 'scr-result', 'scr-msg'];
function show(id) { for (const s of screens) $(s).classList.toggle('hidden', s !== id && !(id === 'scr-pause' && s === 'none')); }
function showMsg(title, text) { $('msg-title').textContent = title; $('msg-text').textContent = text; $('scr-msg').classList.remove('hidden'); }
$('btn-msg').onclick = () => $('scr-msg').classList.add('hidden');
document.querySelectorAll('.btn, .icon-btn').forEach((b) => pressBounce(b));
const esc = (x) => String(x).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`); // 線上客人的提示文字來自房主，一律跳脫
let lessonBar = null;
const charName = (id) => (ROSTER.find((r) => r.id === id) || {}).name || id;

// ---------- 載入 ----------
(async () => {
  await preloadChars(ROSTER.map((r) => r.id), (k) => { $('load-bar').style.width = Math.round(k * 100) + '%'; });
  G.icons = makeIcons(world.renderer);
  lessonBar = new LessonBar($('hud'), G.icons, () => { if (G.sim && G.sim.lesson) { sfx.play('ui'); G.sim.endLesson(); lessonDone(); } });
  if (Q.has('shot')) { window.__ready = true; }
  goTitle();
  requestAnimationFrame(frame);
})();

// ---------- 標題：背景是電腦自己在開店（示範） ----------
function goTitle() {
  document.body.classList.remove('playing');
  leaveNet();
  G.mode = 'title'; show('scr-title');
  $('hud').classList.add('hidden'); $('touch').classList.add('hidden');
  const lv = LEVELS[0];
  const chars = ['sasa', 'hulu', 'mimi'];
  G.sim = new BakerySim(lv, TUNING, chars, 3);
  G.bots = new Bots(G.sim, [0, 1, 2]);
  world.setLevel(lv, chars);
  world.zoom.value = world.zoom.target = 0.92; world.topPad = 0;
  sfx.music(false);
}
const unlockAudio = () => { sfx.unlock(); };
addEventListener('pointerdown', unlockAudio); addEventListener('keydown', unlockAudio);

$('btn-local').onclick = () => { sfx.play('ui'); goLobby(null); };
$('btn-host').onclick = async () => {
  sfx.play('ui');
  // 房號撞到別人（很少見）就換一個再試
  for (let k = 0; k < 3; k++) {
    const code = makeCode();
    try { const t = await openTransport(code, 'host'); G.net = { role: 'host', host: new Host(t, ME, onHostNet) }; G.code = code; goLobby('host'); return; }
    catch (e) { if (!(e && e.type === 'unavailable-id')) break; }
  }
  showMsg('開不了房間', '現在連不上線上房間，請檢查網路，或先用本機一起玩。');
};
$('btn-join').onclick = async () => {
  const code = cleanCode($('in-code').value);
  if (code.length !== 4) { showMsg('房號是 4 個字', '請輸入朋友畫面上的 4 個字房號。'); return; }
  sfx.play('ui');
  try {
    const t = await openTransport(code, 'guest');
    G.lobbyFromHost = null; G.net = { role: 'guest', guest: new Guest(t, ME, onGuestNet) }; G.code = code; goLobby('guest');
    t.onclose = (why) => { if (G.net && G.net.role === 'guest') { goTitle(); showMsg(why === 'peer-unavailable' ? '找不到這個房間' : '連線中斷了', why === 'peer-unavailable' ? '請確認房號，或請朋友重新開房間。' : '跟房主的連線斷了，可以重新加入。'); } };
    // 15 秒還沒收到房主的大廳資料：多半是房號錯或網路擋住
    setTimeout(() => { if (G.net && G.net.role === 'guest' && G.mode === 'lobby' && !G.lobbyFromHost) { goTitle(); showMsg('連不上房間', '請確認房號正確；如果還是不行，可能是網路擋住了，換個網路再試。'); } }, 15000);
  } catch { showMsg('加不進房間', '現在連不上線上房間，請檢查網路後再試。'); }
};
$('in-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('btn-join').click(); e.stopPropagation(); });

function leaveNet() {
  if (!G.net) return;
  try { if (G.net.role === 'host') G.net.host.close(); else G.net.guest.bye(); } catch { /* 已斷 */ }
  G.net = null; G.code = null;
}

// ---------- 大廳 ----------
function goLobby(role) {
  document.body.classList.remove('playing');
  G.mode = 'lobby'; G.ended = false;
  if (typeof syncAssist === 'function') setTimeout(syncAssist, 0);
  if (!role || role === 'host') { /* 保留本機已加入的人 */ } else G.slots = [];
  G.slots = G.slots.filter((s) => s.owner === ME);
  G.remoteSlots = G.remoteSlots || [];
  show('scr-lobby');
  $('hud').classList.add('hidden'); $('touch').classList.add('hidden');
  $('room-code').classList.toggle('hidden', !G.code);
  $('room-code-txt').textContent = G.code || '';
  $('lobby-title').textContent = role === 'guest' ? '等主人開工' : role === 'host' ? '線上房間' : '準備開店';
  $('btn-start').classList.toggle('hidden', role === 'guest');
  $('levels').classList.toggle('hidden', role === 'guest');
  if (isTouch && !G.slots.some((s) => s.ctrl === 'touch')) addLocal('touch');
  if (role === 'guest' && !G.slots.length) G.slots.push({ ctrl: 'kb1', owner: ME, local: 0, char: save.chars.kb1 || 'hulu' }); // 線上客人：直接用鍵盤左邊
  if (role === 'guest') G.net.guest.hello(G.slots.length || 1, G.slots.map((s) => s.char));
  renderLobby();
}
function usedChars() { return new Set(allSlots().map((s) => s.char)); }
function allSlots() {
  if (G.net && G.net.role === 'guest') return G.lobbyFromHost ? G.lobbyFromHost.slots : G.slots;
  return [...G.slots, ...(G.remoteSlots || [])];
}
function nextChar(from = 0, dir = 1) {
  const used = usedChars();
  for (let k = 1; k <= ROSTER.length; k++) { const c = ROSTER[(from + dir * k + ROSTER.length * 4) % ROSTER.length].id; if (!used.has(c)) return c; }
  return ROSTER[0].id;
}
function addLocal(ctrl) {
  if (allSlots().length >= 4 || G.slots.some((s) => s.ctrl === ctrl)) return;
  if (G.net && G.net.role === 'guest' && G.slots.length >= 1) return; // 線上：每台裝置一位
  const pref = save.chars[ctrl];
  const char = pref && !usedChars().has(pref) ? pref : nextChar(-1);
  G.slots.push({ ctrl, owner: ME, local: G.slots.length, char });
  sfx.play('join', { p: allSlots().length - 1 });
  syncLobby();
}
function changeChar(slot, dir) {
  const i = ROSTER.findIndex((r) => r.id === slot.char);
  slot.char = nextChar(i, dir);
  save.chars[slot.ctrl] = slot.char; persist();
  sfx.play('ui');
  if (G.net && G.net.role === 'guest') G.net.guest.setChar(slot.local, slot.char);
  syncLobby();
}
function syncLobby() {
  if (G.net && G.net.role === 'host') sendLobby();
  if (G.net && G.net.role === 'guest') G.net.guest.hello(G.slots.length, G.slots.map((s) => s.char));
  renderLobby();
}
function lobbyPayload() { return { slots: allSlots().map((s) => ({ owner: s.owner, local: s.local, char: s.char })), level: G.levelIndex, code: G.code }; }
function sendLobby() { G.net.host.sendLobby(lobbyPayload()); }

function renderLobby() {
  const slots = allSlots();
  const el = $('slots'); el.innerHTML = '';
  for (let i = 0; i < 4; i++) {
    let s = slots[i];
    // 客人畫面：主機傳來的位置換成自己這台的（才有按鍵設定）
    if (s && s.owner === ME && !s.ctrl) s = G.slots.find((x) => x.local === s.local) || { ...s, ctrl: 'kb1' };
    const d = document.createElement('div');
    d.className = 'slot' + (s ? ' on' : ' empty');
    d.style.setProperty('--c', PLAYER_COLORS[i]);
    if (s) {
      const r = ROSTER.find((x) => x.id === s.char) || ROSTER[0];
      const mine = s.owner === ME;
      const who = document.createElement('span'); who.className = 'who'; who.textContent = `${i + 1}P${mine ? '' : '・遠端'}`; d.appendChild(who);
      const img = document.createElement('img'); img.src = r.art; img.alt = r.name; d.appendChild(img);
      const nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = r.name;
      if (mine) {
        const ar = document.createElement('div'); ar.className = 'arrows';
        const l = document.createElement('button'); l.textContent = '‹'; l.onclick = () => changeChar(s, -1);
        const rr = document.createElement('button'); rr.textContent = '›'; rr.onclick = () => changeChar(s, 1);
        ar.append(l, nm, rr); d.appendChild(ar);
      } else d.appendChild(nm);
      const b = document.createElement('span'); b.className = 'badge' + (has3D(s.char) ? '' : ' paper'); b.textContent = has3D(s.char) ? '3D' : '紙偶（3D 製作中）'; d.appendChild(b);
      const how = document.createElement('div'); how.className = 'how';
      how.textContent = !mine ? '朋友的裝置' : s.ctrl === 'touch' ? '手機觸控' : (s.ctrl.startsWith('pad') ? '手把：' : '') + hintOf(s.ctrl);
      d.appendChild(how);
    } else {
      const p = document.createElement('div'); p.className = 'plus';
      p.innerHTML = i === 0 || slots.length === i ? `按 <b>${esc(keyNames('kb1').grab)}</b>／<b>${esc(keyNames('kb2').grab)}</b>／手把 <b>${keyNames('pad').grab}</b><br>加入` : '空位';
      d.appendChild(p);
      d.onclick = () => { const c = isTouch ? 'touch' : !G.slots.some((x) => x.ctrl === 'kb1') ? 'kb1' : 'kb2'; addLocal(c); };
    }
    el.appendChild(d);
  }
  const n = slots.length;
  $('lobby-hint').textContent = G.net && G.net.role === 'guest' ? (G.lobbyFromHost ? '已連上，等主人選關開工。' : '連線中…')
    : n === 0 ? `每個人按自己的「拿放」鍵加入（鍵盤左 ${keyNames('kb1').grab}、鍵盤右 ${keyNames('kb2').grab}、手把 ${keyNames('pad').grab}），左右鍵換角色。`
      : n === 1 ? (G.code ? `把房號 ${G.code} 告訴朋友。一個人玩會有兩位廚師，按 Tab 換人。` : '一個人玩會有兩位廚師，按 Tab（手把 LB）換人。也可以再找人加入。')
        : `${n} 位廚師就位。人越多訂單越多。`;
  // 關卡
  const lvEl = $('levels'); lvEl.innerHTML = '';
  LEVELS.forEach((lv, i) => {
    const b = document.createElement('button'); b.className = 'lv' + (i === G.levelIndex ? ' sel' : '');
    const best = save.best[lv.id] || 0;
    const h = document.createElement('h3'); const sm = document.createElement('small'); sm.textContent = lv.id; h.append(sm, document.createTextNode(lv.name));
    const st = document.createElement('div'); st.className = 'st'; st.innerHTML = [0, 1, 2].map((k) => `<span class="${k < best ? '' : 'off'}">★</span>`).join('');
    const p = document.createElement('p'); p.textContent = lv.intro;
    if ((save.hi || {})[lv.id]) { const hi = document.createElement('small'); hi.className = 'hi'; hi.textContent = `最高 ${save.hi[lv.id]}`; st.appendChild(hi); }
    b.append(h, st, p);
    if (lv.story) { const em = document.createElement('em'); em.className = 'story'; em.textContent = lv.story; b.append(em); }
    b.onclick = () => { G.levelIndex = i; sfx.play('ui'); if (G.net && G.net.role === 'host') sendLobby(); renderLobby(); };
    lvEl.appendChild(b);
  });
  { const lv = LEVELS[G.levelIndex]; $('lv-desc').textContent = lv ? `${lv.intro}${lv.story ? '　' + lv.story : ''}` : ''; $('lv-desc').classList.toggle('hidden', G.net && G.net.role === 'guest'); }
  $('btn-start').disabled = n === 0;
}
$('btn-lobby-back').onclick = () => { sfx.play('ui'); G.slots = []; G.remoteSlots = []; G.lobbyFromHost = null; goTitle(); };
$('btn-start').onclick = () => startGame();

function lobbyInput() {
  for (const c of input.joinPresses()) if (!G.slots.some((s) => s.ctrl === c)) addLocal(c);
  for (const s of [...G.slots]) {
    const d = input.menuDir(s.ctrl); if (d) changeChar(s, d);
    if (input.backPressed(s.ctrl)) { G.slots.splice(G.slots.indexOf(s), 1); G.slots.forEach((x, i) => { x.local = i; }); sfx.play('ui'); syncLobby(); }
  }
  if (G.net && G.net.role === 'guest') return;
  if (input.pressed.includes('Digit1')) { G.levelIndex = 0; renderLobby(); }
  if (input.pressed.includes('Digit2')) { G.levelIndex = 1; renderLobby(); }
  for (let k = 2; k < Math.min(9, LEVELS.length); k++) if (input.pressed.includes('Digit' + (k + 1))) { G.levelIndex = k; renderLobby(); }
  if (input.pressed.includes('Enter') && allSlots().length) startGame();
  if ([...input.padPressed.values()].some((m) => m & 16) && allSlots().length) startGame();
}

// ---------- 網路：主機收訊息 ----------
function onHostNet(kind, m) {
  const host = G.net.host;
  if (kind === 'hi') {
    // 依對方說的人數與角色，重建它的位置
    const r = host.remote.get(m.id);
    let mine = (G.remoteSlots || []).filter((s) => s.owner === m.id);
    const others = (G.remoteSlots || []).filter((s) => s.owner !== m.id);
    const want = Math.min(r.n, 4 - G.slots.length - others.length);
    mine = mine.slice(0, want);
    for (let i = 0; i < want; i++) {
      if (!mine[i]) mine[i] = { owner: m.id, local: i, char: null };
      const ask = r.chars[i];
      const used = new Set([...G.slots, ...others, ...mine.filter((x, j) => j !== i)].map((s) => s.char));
      if (ask && ROSTER.some((x) => x.id === ask) && !used.has(ask)) mine[i].char = ask;
      else if (!mine[i].char || used.has(mine[i].char)) mine[i].char = ROSTER.map((x) => x.id).find((c) => !used.has(c));
    }
    const was = (G.remoteSlots || []).length;
    G.remoteSlots = [...others, ...mine];
    if (G.remoteSlots.length > was) sfx.play('join', { p: allSlots().length - 1 });
  } else if (kind === 'char') {
    const s = (G.remoteSlots || []).find((x) => x.owner === m.id && x.local === (m.local | 0));
    if (s && ROSTER.some((x) => x.id === m.char) && !usedChars().has(m.char)) s.char = m.char;
  } else if (kind === 'bye') {
    G.remoteSlots = (G.remoteSlots || []).filter((s) => s.owner !== m.id);
  }
  if (G.mode === 'lobby') { sendLobby(); renderLobby(); }
}

// ---------- 網路：客人收訊息 ----------
function onGuestNet(m) {
  if (m.t === 'lobby' && Array.isArray(m.slots)) {
    G.lobbyFromHost = { slots: m.slots.slice(0, 4).map((s) => ({ owner: String(s.owner), local: s.local | 0, char: ROSTER.some((r) => r.id === s.char) ? s.char : 'sasa' })), level: m.level | 0 };
    // 主機幫我換過的角色同步回來
    for (const s of G.slots) { const h = G.lobbyFromHost.slots.find((x) => x.owner === ME && x.local === s.local); if (h) s.char = h.char; }
    G.levelIndex = Math.max(0, Math.min(LEVELS.length - 1, m.level | 0));
    if (G.mode === 'lobby') renderLobby();
  } else if (m.t === 'start' && Array.isArray(m.chars)) {
    const lv = LEVELS[Math.max(0, Math.min(LEVELS.length - 1, m.level | 0))];
    G.levelIndex = LEVELS.indexOf(lv);
    G.guestSlots = (m.owners || []).map((o, i) => (o === ME ? i : -1)).filter((i) => i >= 0);
    beginPlay(lv, m.chars.slice(0, 4).map((c) => (ROSTER.some((r) => r.id === c) ? c : 'sasa')), true);
  } else if (m.t === 'end') {
    if (G.mode !== 'title') { goTitle(); showMsg('房間關了', '主人離開了房間。'); }
  }
}

// ---------- 開始一關 ----------
function startGame() {
  const slots = allSlots();
  if (!slots.length) return;
  sfx.play('go');
  const lv = LEVELS[G.levelIndex];
  let chars = slots.map((s) => s.char);
  G.solo = !G.net && slots.length === 1;
  if (G.solo) chars = [chars[0], nextChar(ROSTER.findIndex((r) => r.id === chars[0]))];
  G.playSlots = slots;
  if (G.net && G.net.role === 'host') {
    G.net.host.start({ level: G.levelIndex, chars, owners: slots.map((s) => s.owner) });
  }
  beginPlay(lv, chars, false);
}

function beginPlay(lv, chars, asGuest) {
  G.mode = 'play'; G.ended = false; G.paused = false; G.soloActive = 0;
  document.body.classList.add('playing');
  G.chars = chars;
  G.sim = asGuest ? null : new BakerySim(lv, TUNING, chars, (Math.random() * 1e9) | 0, { assist: !!save.assist, lesson: !!lv.lesson && (!save.lessons[lv.id] || !!G.forceLesson) });
  G.bots = null; G.forceLesson = false;
  // 新手指引：每關前兩次自動開（暫停選單可關）
  G.guide = null;
  if (G.sim && save.guide !== false && ((save.plays || {})[lv.id] || 0) < 2) {
    G.guide = new Guide(G.sim, guideTargets());
  }
  G.countdown = 2.6; G.acc = 0; G.snapT = 0; G.pendingEvents = []; G.lastSnapK = -1;
  if (asGuest) G.net.guest.snaps = []; G.viewSp = [];
  world.topPad = G.sim && G.sim.lesson && innerWidth > innerHeight ? (innerHeight <= 500 ? 88 : 150) : 0; // 上面多留一條給教學
  world.setLevel(lv, chars);
  world.zoom.value = 1.25; world.zoom.target = 1;
  show('none');
  $('hud').classList.remove('hidden');
  $('touch').classList.toggle('hidden', !isTouch);
  $('touch-swap').classList.toggle('hidden', !(isTouch && G.solo));
  $('solo-tag').classList.toggle('hidden', !G.solo || isTouch);
  const teach = !!(G.sim && G.sim.lesson); // 教學時先不提換廚師，一次只學一件事（位置先留著，鏡頭才不會跳）
  for (const id of ['solo-tag', 'touch-swap']) $(id).style.visibility = teach ? 'hidden' : '';
  world.fitCamera(); // 按鈕出現了：廚房重新擺一次，避開它們
  $('orders').innerHTML = ''; G.tickets = new Map(); G.bubbles.forEach((b) => b.el.remove()); G.bubbles = []; G.pops.forEach((p) => p.el.remove()); G.pops = [];
  $('marks').innerHTML = ''; G.markEls = new Map(); G.guideEls = new Map();
  banner('準備…', 1.4);
  // 開場一句故事（字少、停久一點，讓人看得完）
  const sto = $('story'); if (sto) { sto.textContent = lv.story || ''; sto.classList.remove('show'); void sto.offsetWidth; if (lv.story) sto.classList.add('show'); }
  setTimeout(() => { if (G.mode === 'play') banner('開工！', 0.9); }, 1500);
  sfx.music(true); sfx.tempo = 1;
}
// 教學做完：正式開店
function lessonDone() {
  const lv = LEVELS[G.levelIndex]; save.lessons[lv.id] = 1; persist();
  for (const id of ['solo-tag', 'touch-swap']) $(id).style.visibility = '';
  banner('開店囉！', 1.2); sfx.play('go');
  if (G.solo) setTimeout(() => { if (G.mode === 'play') say(1 - G.soloActive, isTouch ? '按「換人」，換我來幫忙。' : '按 Tab，換我來幫忙。'); }, 2200);
}
$('touch-swap').onclick = () => swapChef();
function swapChef() { if (!G.solo || (G.sim && G.sim.lesson)) return; G.soloActive = 1 - G.soloActive; sfx.play('join', { p: G.soloActive }); }

function banner(text, dur) {
  const b = $('banner'); b.textContent = text; b.classList.remove('hidden');
  const sp = new Spring(0, 300, 14); sp.target = 1; sp.kick(4);
  const t0 = performance.now();
  const loop = (now) => {
    const t = (now - t0) / 1000; sp.step(1 / 60);
    const out = t > dur ? Ease.inCubic(Math.min(1, (t - dur) * 5)) : 0;
    b.style.transform = `translate(-50%, -50%) scale(${(sp.value * (1 - out)).toFixed(3)}) rotate(${(1 - sp.value) * -8}deg)`;
    if (out < 1) requestAnimationFrame(loop); else b.classList.add('hidden');
  };
  requestAnimationFrame(loop);
}

// 本機各玩家這一格的輸入
function localInputs() {
  const n = G.sim.players.length;
  const v = new Array(n).fill(0);
  if (G.solo) {
    const s = G.playSlots[0]; const r = input.read(s.ctrl);
    v[G.soloActive] = packInput(r.mx, r.my, r.b);
    return v;
  }
  G.playSlots.forEach((s, i) => {
    if (s.owner === ME) { const r = input.read(s.ctrl); v[i] = packInput(r.mx, r.my, r.b); }
    else if (G.net && G.net.role === 'host') v[i] = G.net.host.input(s.owner, s.local);
  });
  return v;
}

// ---------- 每幀 ----------
const quality = new Quality(); let rafAt = 0;
function frame(now) {
  G.lastRaf = performance.now();
  // 只在真的開始玩之後量（倒數、暫停、結算都不算）；?test、?demo 不啟用，自動測試的畫面才會固定
  const playing = G.mode === 'play' && !G.paused && !G.ended && G.countdown <= 0 && !Q.has('test') && !Q.has('demo');
  const lv = playing && rafAt ? quality.feed(now - rafAt) : -1; rafAt = now;
  if (lv >= 0) world.setQuality(QUALITY[lv]);
  step(now);
  requestAnimationFrame(frame);
}
// 房主切到別的分頁（或視窗被遮住）時瀏覽器會停掉或放慢畫面更新，大家會跟著卡住：改用背景執行緒的計時器繼續算（不受分頁節流）
let bgTicker = null;
try {
  bgTicker = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 33)'], { type: 'text/javascript' })));
  bgTicker.onmessage = () => { const t = performance.now(); if (G.net && G.net.role === 'host' && (document.hidden || t - (G.lastRaf || 0) > 500)) step(t); }; // 畫面更新停了（分頁在背景、視窗被遮住）才接手；只是慢的裝置不接手，免得更慢
} catch { /* 不支援就算了 */ }
function step(now) {
  const dt = Math.min(0.05, (now - G.last) / 1000); G.last = now;
  input.poll();
  if (keysPanel.isOpen) { input.padPressed.clear(); input.tap.clear(); input.pressed.length = 0; }
  if (G.mode === 'title') {
    if (input.confirmPressed() && document.activeElement !== $('in-code')) $('btn-local').click();
    G.acc += dt;
    while (G.acc >= DT) { G.acc -= DT; G.sim.events.length = 0; G.sim.step(G.bots.inputs()); if (G.sim.over) { goTitle(); break; } }
    const S = G.sim.snapshot(); world.playEvents(S.e, S); world.update(S, dt, []);
  } else if (G.mode === 'lobby') {
    lobbyInput();
    if (G.net && G.net.role === 'host') { G.lobbyBeat = (G.lobbyBeat || 0) + dt; if (G.lobbyBeat > 1) { G.lobbyBeat = 0; sendLobby(); G.net.host.prune(now); renderLobby(); } }
    if (G.net && G.net.role === 'guest') { G.lobbyBeat = (G.lobbyBeat || 0) + dt; if (G.lobbyBeat > 1.5) { G.lobbyBeat = 0; G.net.guest.hello(G.slots.length || 1, G.slots.map((s) => s.char)); } }
    if (world.level) { const S = G.sim ? G.sim.snapshot() : null; if (S) { G.acc += dt; while (G.acc >= DT) { G.acc -= DT; G.sim.events.length = 0; G.sim.step(G.bots ? G.bots.inputs() : []); if (G.sim.over) { G.sim = null; break; } } if (G.sim) world.update(G.sim.snapshot(), dt, []); } }
  } else if (G.mode === 'play' || G.mode === 'result') {
    playFrame(dt, now);
  }
  input.endFrame();
}

function playFrame(dt, now) {
  const guest = G.net && G.net.role === 'guest';
  if (G.mode === 'play' && input.pausePressed()) togglePause();
  if (G.solo && input.swapPressed()) swapChef();
  let S;
  if (guest) {
    // 送自己的按鍵、畫主機的快照
    const mine = G.guestSlots.map((i, k) => { const s = G.slots[k]; if (!s) return 0; const r = input.read(s.ctrl); return packInput(r.mx, r.my, r.b); });
    G.net.guest.sendInput(mine, now);
    const snaps = G.net.guest.snaps;
    const newest = snaps[snaps.length - 1];
    if (newest && newest.s.k !== G.lastSnapK) {
      // 每張新快照的事件只播一次
      for (const sn of snaps) if (sn.s.k > G.lastSnapK) { handleEvents(sn.s.e || [], sn.s); }
      G.lastSnapK = newest.s.k;
    }
    S = interpSnap(snaps, now);
    // 客人畫面：角色位置再用彈簧跟上（臨界阻尼，不過衝），網路抖動也不會一頓一頓
    if (S) {
      G.viewSp = G.viewSp || [];
      S = { ...S, p: S.p.map((p, i) => {
        let v = G.viewSp[i];
        if (!v || Math.hypot(v.x.value - p[0], v.y.value - p[1]) > 2) v = G.viewSp[i] = { x: new Spring(p[0], 900, 60), y: new Spring(p[1], 900, 60) };
        v.x.target = p[0]; v.y.target = p[1]; v.x.step(dt); v.y.step(dt);
        const q = p.slice(); q[0] = v.x.value; q[1] = v.y.value; return q;
      }) };
    }
    if (!S) { world.update({ p: [], c: [], f: [], y: [], o: [], e: [], t: LEVELS[G.levelIndex].time, s: 0, pr: 0 }, dt, []); return; }
  } else {
    G.countdown -= dt;
    if (G.countdown <= 0 && !G.paused && !G.sim.over) {
      G.acc += dt;
      let steps = 0;
      while (G.acc >= DT && steps < 5) {
        G.acc -= DT; steps++;
        G.sim.events.length = 0;
        G.sim.step(localInputs());
        input.tap.clear();
        G.pendingEvents.push(...G.sim.events);
        handleEvents(G.sim.events, null);
      }
    }
    S = G.sim.snapshot();
    // 主機：每秒 12 張快照給客人
    if (G.net && G.net.role === 'host') {
      G.snapT += dt;
      if (G.snapT >= 1 / 12 || G.sim.over) {
        G.snapT = 0;
        const out = { ...S, e: G.pendingEvents.filter((e) => e.t !== 'knead' && e.t !== 'wash' && e.t !== 'sand').slice(-24) };
        // 客人的新手提示也由房主算好一起送（客人那邊沒有規則可以算）
        if (G.guide && G.countdown <= 0) out.g = [...G.guide.tips].filter(([i]) => G.playSlots[i] && G.playSlots[i].owner !== ME).map(([i, t]) => [i, t.x, t.y, t.key === 'act' ? 1 : 0, t.text, t.icon || '']);
        if (G.sim.lesson) out.l = lessonStep(G.sim, keyNames('kb1')).n;
        G.pendingEvents = [];
        G.net.host.snap(out);
      }
    }
  }
  const locals = guest ? G.guestSlots : G.solo ? [G.soloActive] : G.playSlots.map((s, i) => (s.owner === ME ? i : -1)).filter((i) => i >= 0);
  if (!guest) world.playEvents(S.e, S);
  world.update(S, dt, locals);
  updateHud(S, dt, locals);
  if (S.ov && !G.ended) endLevel(S);
}

function handleEvents(events, S) {
  for (const e of events) {
    if (G.net && G.net.role === 'guest' && S) world.playEvents([e], S);
    switch (e.t) {
      case 'pick': sfx.play('pick', e); break;
      case 'drop': sfx.play('drop', e); break;
      case 'knead': sfx.play('knead'); break;
      case 'kneaded': sfx.play('kneaded'); break;
      case 'wash': sfx.play('wash'); break;
      case 'washed': sfx.play('washed'); break;
      case 'ovenIn': sfx.play('ovenIn'); break;
      case 'baked': sfx.play('baked'); break;
      case 'ovenOut': sfx.play('ovenOut'); break;
      case 'burnt': sfx.play('burnt'); say(-1, '快焦了！', e); break;
      case 'fire': sfx.play('fire'); say(-1, '著火了，拿沙桶！', e); break;
      case 'sand': sfx.play('sand'); break;
      case 'fireOut': sfx.play('fireOut'); break;
      case 'throw': sfx.play('throw', e); break;
      case 'catch': sfx.play('catch', e); break;
      case 'land': sfx.play('land'); break;
      case 'belt': sfx.play('belt'); break;
      case 'dash': sfx.play('dash', e); break;
      case 'bump': sfx.play('bump', e); if (e.by !== undefined) say(e.p, ['哎唷。', '不要推啦。', '欸！', '撞到了啦。'][(e.p + (e.by | 0)) % 4]); break;
      case 'thud': sfx.play('thud'); break;
      case 'nope': sfx.play('nope'); say(e.p, e.text); break;
      case 'say': say(e.p, e.text); break;
      case 'lessonDone': if (!S) lessonDone(); else banner('開店囉！', 1.2); break;
      case 'served': sfx.play('served', e); pop(e); break;
      case 'order': sfx.play('order'); break;
      case 'expired': sfx.play('expired'); break;
      case 'plateBack': sfx.play('plateBack'); break;
      case 'trash': sfx.play('trash'); break;
      case 'parade': sfx.play('parade', e); if (e.on) say(-1, '遊行來了，用丟的！'); break;
    }
  }
}

// ---------- 介面 ----------
function say(p, text, at) {
  const el = document.createElement('div'); el.className = 'mk bubble'; el.textContent = text;
  $('marks').appendChild(el);
  G.bubbles.push({ el, p, at, t: 0, life: 2.2 });
}
function pop(e) {
  const el = document.createElement('div'); el.className = 'mk pop';
  el.innerHTML = `+${e.pts}${e.tip ? `<small> 小費 +${e.tip}${e.combo > 1 ? ` ×${e.combo}` : ''}</small>` : ''}`;
  $('marks').appendChild(el);
  G.pops.push({ el, x: e.x + 0.5, z: e.y + 0.5, t: 0 });
}

function ticketEl(o) {
  const R = RECIPES[o[1]];
  const d = document.createElement('div'); d.className = 'ticket';
  const img = document.createElement('img'); img.className = 'dish'; img.src = G.icons['dish_' + o[1]]; img.alt = R.name; d.appendChild(img);
  const nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = R.name; d.appendChild(nm);
  // 做法提示：要用到的材料
  const need = { roll: ['flour'], bean_bun: ['flour', 'bean'], pineapple_bun: ['flour', 'crust'], berry_roll: ['roll', 'berry', 'cream'], pineapple_butter: ['pineapple_bun', 'cream'] }[o[1]] || [];
  const parts = document.createElement('div'); parts.className = 'parts';
  for (const k of need) { const im = document.createElement('img'); im.src = G.icons[k]; im.alt = ITEMS[k].name; parts.appendChild(im); }
  d.appendChild(parts);
  const pt = document.createElement('div'); pt.className = 'pt'; const bar = document.createElement('i'); pt.appendChild(bar); d.appendChild(pt);
  const sp = new Spring(0, 380, 13); sp.target = 1; sp.kick(3);
  return { el: d, bar, sp, out: 0 };
}

function updateHud(S, dt, locals) {
  // 點餐單
  const ids = new Set(S.o.map((o) => o[0]));
  for (const [id, tk] of G.tickets) if (!ids.has(id) && !tk.out) { tk.out = 0.001; }
  for (const o of S.o) {
    let tk = G.tickets.get(o[0]);
    if (!tk) { tk = ticketEl(o); G.tickets.set(o[0], tk); $('orders').appendChild(tk.el); }
    const f = Math.max(0, o[2] / o[3]);
    tk.bar.style.width = (f * 100).toFixed(1) + '%';
    tk.el.classList.toggle('warn', f < 0.25);
  }
  for (const [id, tk] of G.tickets) {
    tk.sp.step(dt);
    let s = tk.sp.value, rot = 0, y = 0;
    if (tk.out) { tk.out += dt * 3; s = Math.max(0, 1 - Ease.inBack(tk.out)); y = -Ease.inCubic(tk.out) * 30; if (tk.out >= 1) { tk.el.remove(); G.tickets.delete(id); continue; } }
    if (tk.el.classList.contains('warn')) rot = Math.sin(performance.now() / 60) * 4;
    tk.el.style.transform = `translateY(${y}px) scale(${s.toFixed(3)}) rotate(${rot.toFixed(2)}deg)`;
  }
  // 時間、分數
  const t = Math.ceil(S.t); const tm = $('hud-time');
  tm.textContent = S.ls ? '教學' : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  tm.classList.toggle('hurry', S.t < 30);
  if (S.t < 30 && sfx.tempo === 1) sfx.tempo = 1.18;
  if (S.t <= 10 && Math.ceil(S.t) !== G.lastTick && S.t > 0) { G.lastTick = Math.ceil(S.t); sfx.play('tick'); }
  $('hud-score').textContent = S.s;
  $('hud-combo').textContent = S.cb > 1 ? `連擊 ×${S.cb}` : '';
  // 站台進度：揉麵、洗碗、烤箱
  const W = world.W, used = new Set(S.p.map((_, i) => 'n' + i)); // 名牌不要每一格都砍掉重做
  const cells = new Map(S.c.map((c) => [c[0], c]));
  // 空的烤箱也要有標示：最前排的磚窯只看得到背面，會被當成擺飾
  const ovens = world.kitchen ? world.kitchen.stations.flatMap((st, i) => (st && st.type === 'oven' && !cells.has(i) ? [[i, '', 0, 0, '', 0]] : [])) : [];
  const breadImg = `<img src="${G.icons.roll}" alt="">`;
  for (const c of [...S.c, ...ovens]) {
    const [i, item, prog, fire, oven, ovenT] = c;
    const isOven = world.kitchen && world.kitchen.stations[i] && world.kitchen.stations[i].type === 'oven';
    const x = i % W + 0.5, z = Math.floor(i / W) + 0.5;
    let html = null, cls = '';
    if (prog > 0) { html = `<i style="width:${(prog * 100).toFixed(0)}%"></i>`; cls = 'prog'; }
    if (oven && fire <= 0) {
      const O = TUNING.oven;
      if (oven === 'burnt') { html = '<b>焦</b>'; cls = 'ring warn'; }
      else if (ovenT < O.bake) { html = breadImg; cls = 'ring'; }
      else if (ovenT < O.bake + O.warn * 0.4) { html = breadImg + '<b class="ok">✓</b>'; cls = 'ring done'; }
      else { html = '<b>!</b>'; cls = 'ring warn'; }
    }
    if (isOven && !oven && fire <= 0) { html = breadImg; cls = 'ring idle'; }
    if (html === null) continue;
    used.add(i);
    let el = G.markEls.get(i);
    if (!el) { el = document.createElement('div'); $('marks').appendChild(el); G.markEls.set(i, el); }
    if (el.dataset.c !== cls) { el.className = 'mk ' + cls; el.dataset.c = cls; }
    if (cls !== 'prog' && el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; }
    if (cls === 'prog') { if (!el.firstChild) el.innerHTML = html; el.firstChild.style.width = (prog * 100).toFixed(0) + '%'; }
    if (cls.startsWith('ring')) el.style.setProperty('--p', Math.min(1, ovenT / TUNING.oven.bake).toFixed(3));
    // 最前排的磚窯標在窯身上，不擋後面的角色；其他的標在上面
    const pp = isOven && z > world.H - 1 ? world.project(x, 0.82, z + 0.42) : world.project(x, isOven ? 1.62 : 1.35, z);
    el.style.left = pp.x + 'px'; el.style.top = pp.y + 'px';
  }
  for (const [i, el] of G.markEls) if (!used.has(i)) { el.remove(); G.markEls.delete(i); }
  // 名牌（本機玩家）＋對話泡泡。會避開食材、烤箱標示、別人的臉（tags.js），讓開時拉一條短線指回自己
  const tags = S.p.map((p, i) => {
    let tag = G.markEls.get('n' + i);
    if (!tag) { tag = document.createElement('div'); tag.className = 'mk nametag'; tag.style.setProperty('--c', PLAYER_COLORS[i]); $('marks').appendChild(tag); G.markEls.set('n' + i, tag); tag.off = 0; tag.k = 0; }
    const text = `${i + 1}P ${charName(G.chars[i])}` + (G.solo && i === G.soloActive ? ' ◀' : '');
    if (tag.textContent !== text) { tag.textContent = text; tag.w = 0; }
    if (!tag.w) { tag.w = tag.offsetWidth || 70; tag.h = tag.offsetHeight || 22; }
    const pp = world.project(p[0], (world.chars[i] && world.chars[i].top) || 1.42, p[1]);
    tag.style.opacity = G.solo && i !== G.soloActive ? 0.55 : 1;
    return { tag, x: pp.x, y: pp.y, w: tag.w, h: tag.h, k: tag.k };
  });
  G.tagT = (G.tagT || 0) - dt;
  if (G.tagT <= 0 || G.tagN !== tags.length) { // 一秒重排八次就夠
    G.tagT = 0.12; G.tagN = tags.length;
    const box = (x, y, z, hw, up, own) => { const a = world.project(x - hw, y, z), b = world.project(x + hw, y + up, z); return { x0: a.x, x1: b.x, y0: b.y, y1: a.y, own }; };
    const blocks = S.p.map((p, i) => { const top = (world.chars[i] && world.chars[i].top) || 1.42; return box(p[0], top - 0.75, p[1], 0.36, 0.7, i); });
    if (world.kitchen) world.kitchen.stations.forEach((st, i) => {
      const x = i % W + 0.5, z = Math.floor(i / W) + 0.5;
      if (st && st.type === 'crate') blocks.push(box(x, 0.8, z, 0.36, 0.55));
    });
    for (const [i, el] of G.markEls) if (typeof i === 'number') { const x = parseFloat(el.style.left), y = parseFloat(el.style.top), r = el.classList.contains('prog') ? 27 : 21; blocks.push({ x0: x - r, x1: x + r, y0: y - (r === 27 ? 12 : 42), y1: y }); }
    layoutTags(tags, blocks, innerWidth).forEach((k, i) => { tags[i].tag.k = k; });
  }
  for (const t of tags) {
    const el = t.tag;
    el.off += (el.k * t.w - el.off) * (1 - Math.exp(-dt * 12));
    el.style.left = t.x + el.off + 'px'; el.style.top = t.y + 'px';
    const far = Math.abs(el.off) > t.w * 0.45;
    if (el.far !== far) { el.far = far; el.classList.toggle('far', far); }
    if (far) { // 從名牌靠近自己的那一角，拉到頭頂
      const s = Math.sign(el.off), dx = Math.abs(el.off) - t.w / 2 + t.h * 0.3, dy = t.h * 0.8;
      el.style.setProperty('--tx', (s > 0 ? t.h * 0.3 : t.w - t.h * 0.3) + 'px');
      el.style.setProperty('--len', Math.hypot(dx, dy).toFixed(1) + 'px');
      el.style.setProperty('--ang', Math.atan2(dy, -s * dx).toFixed(3) + 'rad');
    }
  }
  updateGuide(S, dt);
  updateLesson(S);
  for (const b of [...G.bubbles]) {
    b.t += dt;
    if (b.t > b.life) { b.el.remove(); G.bubbles.splice(G.bubbles.indexOf(b), 1); continue; }
    let pos;
    if (b.p >= 0 && S.p[b.p]) pos = world.project(S.p[b.p][0], 1.85, S.p[b.p][1]);
    else if (b.at && b.at.x !== undefined) pos = world.project(b.at.x + 0.5, 1.9, b.at.y + 0.5);
    else pos = { x: innerWidth / 2, y: innerHeight * 0.3 };
    const s = Ease.outBack(Math.min(1, b.t * 8)) * (b.t > b.life - 0.2 ? Ease.outCubic((b.life - b.t) * 5) : 1);
    b.w = b.w || b.el.offsetWidth; pos.x = Math.max(b.w / 2 + 6, Math.min(innerWidth - b.w / 2 - 6, pos.x)); // 靠邊的話不要被切掉
    b.el.style.left = pos.x + 'px'; b.el.style.top = pos.y + 'px';
    b.el.style.transform = `translate(-50%, -100%) scale(${(0.6 + 0.4 * s).toFixed(3)})`; b.el.style.opacity = s.toFixed(3);
  }
  for (const p of [...G.pops]) {
    p.t += dt;
    if (p.t > 1.3) { p.el.remove(); G.pops.splice(G.pops.indexOf(p), 1); continue; }
    const pp = world.project(p.x, 1.6 + Ease.outCubic(p.t / 1.3) * 1.0, p.z);
    p.el.style.left = pp.x + 'px'; p.el.style.top = pp.y + 'px'; p.el.style.opacity = Math.min(1, (1.3 - p.t) * 3).toFixed(2);
  }
}

// ---------- 暫停、結算 ----------
function togglePause() {
  if (G.ended) return;
  const online = !!G.net;
  G.paused = !G.paused && !online ? true : false;
  const showIt = $('scr-pause').classList.contains('hidden');
  $('scr-pause').classList.toggle('hidden', !showIt);
  if (!online) G.paused = showIt;
  $('btn-restart').classList.toggle('hidden', online && G.net.role === 'guest');
  btnLesson.classList.toggle('hidden', !LEVELS[G.levelIndex].lesson || (online && G.net.role === 'guest'));
  $('pause-keys').textContent = (online ? '線上遊戲不會暫停，大家還在烤喔。' : '') + (isTouch ? '' : [...new Set((G.playSlots || []).filter((s) => s.owner === ME).map((s) => hintOf(s.ctrl)))].join('｜'));
}
$('btn-pause').onclick = () => togglePause();
$('btn-resume').onclick = () => togglePause();
$('btn-restart').onclick = () => { $('scr-pause').classList.add('hidden'); startGame(); };
$('btn-quit').onclick = () => { $('scr-pause').classList.add('hidden'); goLobby(G.net ? G.net.role : null); };
$('btn-mute').onclick = () => { sfx.setMuted(!sfx.muted); $('btn-mute').textContent = '聲音：' + (sfx.muted ? '關' : '開'); };
$('btn-mute').textContent = '聲音：' + (sfx.muted ? '關' : '開');
$('btn-guide').onclick = () => {
  save.guide = save.guide === false; persist();
  $('btn-guide').textContent = '提示箭頭：' + (save.guide ? '開' : '關');
  if (!save.guide) G.guide = null;
  else if (G.sim && G.mode === 'play') G.guide = new Guide(G.sim, guideTargets());
};
$('btn-guide').textContent = '提示箭頭：' + (save.guide === false ? '關' : '開');

// 按鍵設定（大廳、暫停都能開）；用手機的人沒有鍵盤，不放這顆鈕
const keysPanel = new KeysPanel({ pads: () => input.pads(), sound: () => sfx.play('ui'),
  onChange: () => { save.keys = dumpKeys(); persist(); }, onClose: () => { input.down.clear(); input.tap.clear(); if (G.mode === 'lobby') renderLobby(); } });
const addButton = (host, before, id, text, fn) => { if (!host) return null; const b = document.createElement('button'); b.className = 'btn small'; b.id = id; b.textContent = text; b.onclick = fn; host.insertBefore(b, before); pressBounce(b); return b; };
if (!isTouch) {
  addButton(document.querySelector('.lobby-foot'), $('btn-start'), 'btn-keys', '按鍵設定', () => { sfx.play('ui'); keysPanel.open(); });
  addButton($('btn-mute').parentNode, null, 'btn-keys2', '按鍵設定', () => keysPanel.open());
}
const btnLesson = addButton($('btn-mute').parentNode, null, 'btn-lesson', '重看教學', () => { $('scr-pause').classList.add('hidden'); G.forceLesson = true; startGame(); });

const QUIPS = [
  [0, '沙沙說：明天再來，慢慢來沒關係。'],
  [1, '呼嚕說：有烤出來就是好麵包。'],
  [2, '米米說：大家越來越有默契了。'],
  [3, '沙沙說：今天的麵包坊，滿分。'],
];
// 新手指引：目標上方跳動箭頭＋玩家頭上「按鍵＋圖示＋兩三個字」小卡
// 要算提示的玩家：一人玩兩位廚師都算；線上房主連客人的也一起算，放進快照傳過去
function guideTargets() {
  if (G.solo) return [0, 1];
  return G.playSlots.map((s, i) => (s.owner === ME || (G.net && G.net.role === 'host') ? i : -1)).filter((i) => i >= 0);
}
function updateLesson(S) {
  if (!lessonBar) return;
  let st = null;
  if (S.ls && G.mode === 'play') {
    if (G.sim) { const s = G.solo ? G.playSlots[0] : G.playSlots.find((x) => x.owner === ME); st = lessonStep(G.sim, keyNames(s && s.ctrl)); }
    else if (S.l) st = { n: S.l | 0, text: '跟著腳下的小卡做做看' };
  }
  if (lessonBar.show(st, !!G.sim)) sfx.play('star', { i: st.n - 2 });
}
function updateGuide(S, dt) {
  const guest = G.net && G.net.role === 'guest';
  let tips = null;
  if (guest) { if (Array.isArray(S.g) && G.mode === 'play') tips = new Map(S.g.filter((g) => G.guestSlots.includes(g[0])).map((g) => [g[0], { x: g[1], y: g[2], key: g[3] ? 'act' : 'grab', text: String(g[4]).slice(0, 12), icon: String(g[5] || '') }])); }
  else if (G.guide && G.mode === 'play' && G.countdown <= 0 && !G.paused) {
    G.guide.locals = G.solo && G.sim.lesson ? [G.soloActive] : guideTargets(); // 教學時只有正在操作的那位要提示，不要把工作分給還沒介紹的隊友
    tips = new Map([...G.guide.update(dt)].filter(([i]) => G.solo || (G.playSlots[i] && G.playSlots[i].owner === ME)));
  }
  const want = new Set();
  G.guideEls = G.guideEls || new Map();
  if (tips) for (const [i, tip] of tips) {
    if (G.solo && i !== G.soloActive) continue;
    const p = S.p[i]; if (!p) continue;
    want.add(i);
    let a = G.guideEls.get('ga' + i), card = G.guideEls.get('gc' + i);
    if (!a) {
      a = document.createElement('div'); a.className = 'mk guide-arrow'; a.style.setProperty('--c', PLAYER_COLORS[i]); a.innerHTML = '<i></i>'; $('marks').appendChild(a); G.guideEls.set('ga' + i, a);
      card = document.createElement('div'); card.className = 'mk guide-card'; card.style.setProperty('--c', PLAYER_COLORS[i]); $('marks').appendChild(card); G.guideEls.set('gc' + i, card);
    }
    const slot = guest ? G.slots[G.guestSlots.indexOf(i)] : G.solo ? G.playSlots[0] : G.playSlots[i];
    const keys = keyNames(slot && slot.ctrl);
    const key = tip.key ? `<kbd>${esc(keys[tip.key])}</kbd>` : '';
    const icon = tip.icon && Object.hasOwn(G.icons, tip.icon) ? `<img src="${G.icons[tip.icon]}" alt="">` : '';
    const html = key + icon + `<span>${esc(tip.text)}</span>`;
    if (card.dataset.h !== html) { card.innerHTML = html; card.dataset.h = html; card.classList.remove('gpop'); void card.offsetWidth; card.classList.add('gpop'); }
    const top = TILE[world.level.map[tip.y][tip.x]]; // 箭頭指在招牌上面，不要蓋住字
    const pa = world.project(tip.x + 0.5, top === 'crate' || top === 'knead' ? 2.0 : top === 'serve' ? 2.5 : 1.75, tip.y + 0.5);
    a.style.left = pa.x + 'px'; a.style.top = pa.y + 'px';
    const pc = world.project(p[0], 0, p[1] + 0.35); // 小卡放在腳下，不跟頭上的名牌、對話泡泡疊在一起
    card.style.left = pc.x + 'px'; card.style.top = pc.y + 'px';
  }
  for (const k of [...G.guideEls.keys()]) {
    if (typeof k === 'string' && (k.startsWith('ga') || k.startsWith('gc')) && !want.has(+k.slice(2))) { G.guideEls.get(k).remove(); G.guideEls.delete(k); }
  }
}

function endLevel(S) {
  G.ended = true; G.mode = 'result';
  G.bubbles.forEach((b) => b.el.remove()); G.bubbles = []; // 打烊時收掉對話泡泡，不跟大字疊在一起
  const lv = LEVELS[G.levelIndex];
  const st = lv.stars; const stars = S.s >= st[2] ? 3 : S.s >= st[1] ? 2 : S.s >= st[0] ? 1 : 0;
  const prev = save.best[lv.id] || 0;
  if (stars > prev) save.best[lv.id] = stars;
  save.hi = save.hi || {}; const prevHi = save.hi[lv.id] || 0; if (S.s > prevHi) save.hi[lv.id] = S.s; // 最高分（速通玩家要看）
  save.plays = save.plays || {}; save.plays[lv.id] = (save.plays[lv.id] || 0) + 1; persist();
  sfx.play('timeUp'); sfx.music(true, 0.12);
  if (stars > 0) world.chars.forEach((c) => c.cheer('Wave')); // 有星星：大家揮手（綁骨 3D 朋友）
  banner('打烊！', 1.1);
  setTimeout(() => {
    $('scr-result').classList.remove('hidden');
    $('res-score').textContent = '0'; $('res-served').textContent = S.sv; $('res-failed').textContent = S.fl;
    $('res-best').textContent = S.s > prevHi && prevHi > 0 ? `新紀錄！（之前 ${prevHi}）` : prevHi > 0 ? `最高 ${Math.max(prevHi, S.s)}　目標 ${st[0]}／${st[1]}／${st[2]}` : `目標 ${st[0]}／${st[1]}／${st[2]}`;
    // 一般模式拿不到星：直接給一顆「開輕鬆模式再一次」（原本只有一句話叫人回大廳自己找開關；12/19 稽查：2-2、2-3 一般模式新手多半 0 星）
    const easy = stars === 0 && !save.assist && !(G.net && G.net.role === 'guest');
    $('res-quip').textContent = QUIPS[stars][1] + (easy ? '　手忙腳亂的話，開「輕鬆模式」再試一次吧。' : '');
    if ($('btn-easy')) { $('btn-easy').classList.toggle('hidden', !easy); $('btn-next').classList.toggle('primary', !easy); } // 瀏覽器還留著舊版網頁時沒有這顆鈕
    $('res-title').textContent = save.assist ? '打烊囉（輕鬆模式）' : '打烊囉';
    const starEls = [...$('res-stars').children]; starEls.forEach((e) => { e.classList.remove('on'); e.style.transform = 'scale(.6)'; });
    $('btn-next').classList.toggle('hidden', G.levelIndex >= LEVELS.length - 1 || (G.net && G.net.role === 'guest'));
    $('btn-again').classList.toggle('hidden', !!(G.net && G.net.role === 'guest'));
    // 分數往上數，星星一顆顆彈出來
    const t0 = performance.now();
    const loop = (now) => {
      const k = Math.min(1, (now - t0) / 1200); const e = 1 - Math.pow(1 - k, 3);
      $('res-score').textContent = Math.round(S.s * e);
      if (k < 1) requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    starEls.forEach((el, i) => {
      if (i >= stars) return;
      setTimeout(() => {
        el.classList.add('on'); sfx.play('star', { i });
        const sp = new Spring(0.2, 420, 11); sp.target = 1; sp.kick(10);
        const l2 = () => { sp.step(1 / 60); el.style.transform = `scale(${sp.value.toFixed(3)}) rotate(${((1 - sp.value) * 40).toFixed(1)}deg)`; if (!sp.settled(0.002)) requestAnimationFrame(l2); };
        requestAnimationFrame(l2);
      }, 1300 + i * 380);
    });
  }, 1100);
}
$('btn-again').onclick = () => { $('scr-result').classList.add('hidden'); startGame(); };
if ($('btn-easy')) $('btn-easy').onclick = () => { save.assist = true; persist(); syncAssist(); sfx.play('ui'); $('scr-result').classList.add('hidden'); startGame(); };
$('btn-next').onclick = () => { $('scr-result').classList.add('hidden'); G.levelIndex = Math.min(LEVELS.length - 1, G.levelIndex + 1); if (G.net && G.net.role === 'host') sendLobby(); startGame(); };
// 輕鬆模式：客人比較有耐心、火不會蔓延、錯過不扣分（房主決定，記在本機）
function syncAssist() { const b = $('btn-assist'); b.textContent = save.assist ? '輕鬆模式：開' : '輕鬆模式：關'; b.classList.toggle('on', !!save.assist); b.setAttribute('aria-pressed', save.assist ? 'true' : 'false'); b.classList.toggle('hidden', !!(G.net && G.net.role === 'guest')); }
$('btn-assist').onclick = () => { save.assist = !save.assist; persist(); syncAssist(); sfx.play('ui'); };
$('btn-assist').title = '客人比較有耐心、火不會蔓延、錯過訂單不扣分';
syncAssist();
$('btn-lobby').onclick = () => { $('scr-result').classList.add('hidden'); goLobby(G.net ? G.net.role : null); };
addEventListener('keydown', (e) => {
  if (G.mode === 'result' && !$('scr-result').classList.contains('hidden') && (e.code === 'Enter')) { (G.levelIndex < LEVELS.length - 1 && !(G.net && G.net.role === 'guest') ? $('btn-next') : $('btn-lobby')).click(); }
});

// 手機直拿時請玩家轉橫（2026-12-12 稽查）；按「直拿也要玩」之後這次開網頁就不再提醒
const rotateTip = () => {
  let skip = false; try { skip = sessionStorage.getItem('sasa-bakery-portrait') === '1'; } catch (e) { /* 無妨 */ }
  const portrait = innerHeight > innerWidth * 1.15;
  $('rotate-tip').classList.toggle('hidden', !(isTouch && portrait && !skip));
};
$('rt-skip').addEventListener('click', () => { try { sessionStorage.setItem('sasa-bakery-portrait', '1'); } catch (e) { /* 無妨 */ } unlockAudio(); sfx.play('ui'); rotateTip(); });
addEventListener('resize', rotateTip); addEventListener('orientationchange', rotateTip);
rotateTip();
if (Q.has('test')) { window.__G = G; window.__save = save; window.__world = world; window.__quality = (k) => world.setQuality(QUALITY[k]); }
// 測試用：?shot&level=1-2&players=sasa,hulu&t=秒 直接進關並快轉（電腦玩家代打）
if (Q.has('demo')) {
  window.__demo = (levelId, chars, seconds) => {
    const lv = LEVELS.find((l) => l.id === levelId) || LEVELS[0];
    G.levelIndex = LEVELS.indexOf(lv);
    G.mode = 'demo';
    G.sim = new BakerySim(lv, TUNING, chars, 5); G.bots = new Bots(G.sim, chars.map((_, i) => i));
    world.setLevel(lv, chars); G.chars = chars; G.playSlots = chars.map((c, i) => ({ owner: ME, ctrl: 'kb1', local: i, char: c }));
    show('none'); $('hud').classList.remove('hidden');
    world.zoom.value = world.zoom.target = 1; world.fitCamera(); // 跟真的進關一樣的鏡頭（原本沿用標題的拉近 0.92，量出來的角色比實際大）
    $('orders').innerHTML = ''; G.tickets = new Map(); G.markEls = new Map(); $('marks').innerHTML = '';
    for (let i = 0; i < seconds / DT; i++) { G.sim.events.length = 0; G.sim.step(G.bots.inputs()); }
    const S = G.sim.snapshot();
    for (let i = 0; i < 40; i++) { world.update(S, 1 / 60, [0, 1]); updateHud(S, 1 / 60, [0, 1]); }
    const t0 = performance.now(); for (let i = 0; i < 10; i++) world.update(S, 1 / 60, [0, 1]); const ms = (performance.now() - t0) / 10;
    return { score: S.s, orders: S.o.length, bytes: JSON.stringify(S).length, calls: world.drawCalls, tris: world.tris, ms };
  };
}
