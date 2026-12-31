// 進入點：選角 → 對戰 → 結算
import { createMatch, step, STEP } from './engine.js';
import { makeAi, aiInput } from './ai.js';
import { safetyNet } from './assist.js';
import { Renderer } from './render.js?v=20261231e';
import { Input } from './input.js';
import { Sfx } from './audio.js';
import { pressBounce } from './feel.js';
import { openWire, Lockstep, makeCode, cleanCode } from './net.js';

const $ = (s) => document.querySelector(s);
const qs = new URLSearchParams(location.search);

async function loadImages(names) {
  const out = {};
  await Promise.all(names.map((n) => new Promise((res) => { const im = new Image(); im.onload = () => { out[n] = im; res(); }; im.onerror = () => res(); im.src = `art/${n}.webp`; })));
  return out;
}

const data = await (await fetch('data/fighters.json')).json();
const artNames = [...new Set(Object.values(data.fighters).flatMap((f) => Object.entries(f.art).filter(([k]) => k !== 'footY').map(([, v]) => v)))];
const visuals = await (await fetch('data/visuals.json?v=20261231e')).json();
for (const [k, r] of Object.entries(visuals.rigs)) if (!k.startsWith('_')) { for (const p of r.parts) artNames.push(p.img); artNames.push(...Object.values(r.faces || {})); }
for (const [k, st] of Object.entries(visuals.stages)) if (!k.startsWith('_')) { artNames.push(st.image); if (st.fx) artNames.push(st.fx.image, ...st.fx.props.map((p) => p.img)); }
const art = await loadImages(artNames);
const hitfx = await (await fetch('data/hitfx.json?v=20261231e')).json();   // 打擊畫面的數值
const renderer = new Renderer($('#cv'), art, visuals, hitfx);
const input = new Input($('#touch'));
const sfx = new Sfx();
addEventListener('resize', () => renderer.resize());

let G = null, ais = [null, null], auto = false;
const coarse = (() => { try { return matchMedia('(pointer: coarse)').matches; } catch (e) { return false; } })();
// 存在瀏覽器裡的小紀錄（讀不到、存不了都無妨）
const store = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v === null || v === undefined ? d : v; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 無妨 */ } },
};
const DIFFS = ['easy', 'normal', 'hard'], DIFF_NAME = { easy: '簡單', normal: '普通', hard: '困難' };
const medals = store.get('sasa-fight-medals', {});   // 用哪個角色打贏過哪些難度：{ sasa: { easy: true }, ... }
let played = store.get('sasa-fight-played', 0);      // 真人打完幾場（新手提示只在前 3 場出現）
let lossStreak = 0;                                  // 連輸幾場（連輸兩場會建議換簡單一級）
// 預設難度「簡單」（稽查 P1-06：新手亂按對普通 1 分鐘內就輸）；記住玩家上次選的
let savedDiff = null; try { savedDiff = localStorage.getItem('sasa-fight-diff'); } catch (e) { /* 無妨 */ }
let pick = qs.get('p') || 'sasa', diff = qs.get('diff') || (['easy', 'normal', 'hard'].includes(savedDiff) ? savedDiff : 'easy');

// ---------- 選角畫面 ----------
function buildSelect() {
  const box = $('#cards'); box.innerHTML = '';
  for (const [id, f] of Object.entries(data.fighters)) {
    const b = document.createElement('button'); b.className = 'card' + (id === pick ? ' on' : ''); b.dataset.id = id;
    const md = medals[id] || {};
    b.innerHTML = `<img src="art/${id === pick && f.art.win ? f.art.win : f.art.idle}.webp" alt=""><span class="plate"><b>${f.name}</b><small>${f.species}・${f.role}</small>`
      + `<span class="moves">${['attack', 'skill1', 'skill2', 'ult'].map((k) => `<i>${f.moves[k].name}</i>`).join('')}</span>`
      + `<span class="medals">${DIFFS.map((d) => `<i class="${md[d] ? 'got' : ''}">${md[d] ? '★' : '☆'} ${DIFF_NAME[d]}</i>`).join('')}</span></span>`;
    b.onclick = () => { pick = id; sfx.unlock(); sfx.play({ type: 'jump' }); buildSelect(); };
    box.appendChild(b); pressBounce(b);
  }
  for (const d of document.querySelectorAll('[data-diff]')) { d.classList.toggle('on', d.dataset.diff === diff); d.onclick = () => { diff = d.dataset.diff; try { localStorage.setItem('sasa-fight-diff', diff); } catch (e) { /* 無妨 */ } buildSelect(); }; }
}
for (const el of document.querySelectorAll('.btn')) pressBounce(el);
// 第一次按「開打」先看一次怎麼玩（之後可以從「怎麼玩」再看）
let howtoThenStart = false;
function openHowto(thenStart) {
  howtoThenStart = thenStart; sfx.unlock();
  $('#howto-go').textContent = thenStart ? '知道了，開打' : '知道了';
  $('#howto').classList.remove('hidden');
}
$('#howto-go').onclick = () => { store.set('sasa-fight-howto', true); $('#howto').classList.add('hidden'); if (howtoThenStart) start(false); };
$('#how').onclick = () => openHowto(false);
$('#go').onclick = () => { if (store.get('sasa-fight-howto', false)) start(false); else openHowto(true); };
$('#watch').onclick = () => start(true);
$('#again').onclick = () => { if (NET) { if (NET.side === 0) netStart(); return; } start(auto); };
$('#next').onclick = () => { diff = $('#next').dataset.diff; try { localStorage.setItem('sasa-fight-diff', diff); } catch (e) { /* 無妨 */ } start(false); };
$('#back').onclick = () => { leaveNet(); $('#end').classList.add('hidden'); $('#select').classList.remove('hidden'); G = null; document.body.classList.remove('playing', 'ended'); buildSelect(); };

// ---------- 觸控按鈕：寫上這個角色的招式名字，冷卻中轉一圈暗的、好了彈一下 ----------
const padEls = {}; for (const el of document.querySelectorAll('#touch [data-b]')) padEls[el.dataset.b] = el;
const padSeen = {};
function setPads(def) { for (const k of ['attack', 'skill1', 'skill2', 'ult']) padEls[k].querySelector('b').textContent = def.moves[k].name; }
// 角色走到按鈕或搖桿底下時，那一顆變淡，看得到人；走開就恢復
const covers = [document.querySelector('#touch .joy'), ...Object.values(padEls)].filter(Boolean); let coverT = 0;
function peekPads() {
  if (++coverT % 6) return; const live = G.fighters.filter((f) => !f.falling).map((f) => renderer.boxOf(f)), rs = covers.map((el) => el.getBoundingClientRect());
  covers.forEach((el, i) => { const r = rs[i], pad = el.classList.contains('peek') ? 10 : 0; el.classList.toggle('peek', live.some((b) => b.l < r.right + pad && b.r > r.left - pad && b.t < r.bottom + pad && b.b > r.top - pad)); });   // 變淡之後多留 10px 才恢復，不會一直閃
}
function updatePads() {
  peekPads();
  for (const k of ['skill1', 'skill2', 'ult']) {
    const v = Math.max(0, Math.min(1, renderer.cdShow[k].value)), ready = renderer.cdReady[k], pop = renderer.cdPop[k].value, el = padEls[k];
    const key = (ready ? 'r' : 'w') + v.toFixed(2) + pop.toFixed(2); if (padSeen[k] === key) continue; padSeen[k] = key;
    el.style.setProperty('--cd', ready ? '0' : v.toFixed(3)); el.style.setProperty('--pop', pop.toFixed(3)); el.classList.toggle('wait', !ready);
  }
}

// ---------- 新手提示（真人的前 3 場）：規則、失衡破百、掉下去可以跳回來；每場每種最多一次 ----------
let tipSt = { on: false };
function tipEvents(e) {
  if (!tipSt.on) return;
  if (e.type === 'fight' && G.round === 1 && !tipSt.rule) { tipSt.rule = true; renderer.tip('把對手打出左右邊緣，就贏一回合', 4.2); }
  else if (e.type === 'falling' && e.side === renderer.me && !tipSt.fall) { tipSt.fall = true; renderer.tip(coarse ? '掉下去時按「跳」，可以飛回來' : '掉下去時按空白鍵，可以飛回來'); }
  else if (e.type === 'hit' && e.side !== renderer.me && e.imb >= 100 && !tipSt.hundred) { tipSt.hundred = true; renderer.tip('對手失衡破百了，再打就飛出去'); }
}

// 結算面板出現時收起觸控按鈕（不然會蓋住「再打一場」）；等的這 1.2 秒裡如果已經重開或離開就不顯示
function showEnd() { if (!G || G.state !== 'matchEnd') return; $('#end').classList.remove('hidden'); document.body.classList.add('ended'); }
// ---------- 打完：寫一句結果、記下打贏的難度、建議下一步 ----------
function onMatchEnd() {
  const msg = $('#end-msg'), next = $('#next'), again = $('#again');
  next.classList.add('hidden'); next.classList.add('primary'); again.classList.add('primary'); msg.textContent = '';
  if (NET) { msg.textContent = G.matchWinner === NET.side ? '你贏了' : '對手贏了'; return; }
  if (auto) return;
  played++; store.set('sasa-fight-played', played);
  const i = DIFFS.indexOf(diff), won = G.matchWinner === 0;
  if (won) {
    lossStreak = 0; (medals[pick] = medals[pick] || {})[diff] = true; store.set('sasa-fight-medals', medals);
    msg.textContent = `你用${data.fighters[pick].name}打贏了${DIFF_NAME[diff]}電腦` + (i === 2 ? '，三種難度都難不倒你' : '');
    if (i < 2) { next.textContent = `挑戰${DIFF_NAME[DIFFS[i + 1]]}`; next.dataset.diff = DIFFS[i + 1]; next.classList.remove('hidden'); again.classList.remove('primary'); }
  } else {
    lossStreak++; msg.textContent = '差一點，再來一場';
    if (lossStreak >= 2 && i > 0) { next.textContent = `換${DIFF_NAME[DIFFS[i - 1]]}試試`; next.dataset.diff = DIFFS[i - 1]; next.classList.remove('hidden'); next.classList.remove('primary'); }
  }
}

// ---------- 線上對戰（4 碼房號，不用登入） ----------
let NET = null; // { wire, side, ls, code, picks, oppPick }
const netMsg = (t) => { $('#net-msg').textContent = t; };
function showOnline(on) { $('#online').classList.toggle('hidden', !on); $('#select').classList.toggle('hidden', on); }
function leaveNet(silent) {
  if (!NET) return; const n = NET; NET = null;
  try { n.wire.send({ t: 'bye' }); } catch { /* 已斷 */ }
  setTimeout(() => n.wire.close(), 300);
  $('#net-badge').classList.add('hidden');
  if (!silent) netMsg('');
}
function netLost(why) {
  if (!NET) return; NET = null; $('#net-badge').classList.add('hidden');
  G = null; document.body.classList.remove('playing', 'ended'); $('#end').classList.add('hidden');
  showOnline(true); $('#net-room').classList.add('hidden'); $('#net-join').classList.remove('hidden');
  netMsg(why === 'peer-unavailable' ? '找不到這個房間，請確認房號。' : '跟對手的連線斷了，可以重新開房間。');
}
function hookWire(w) {
  w.onclose = netLost;
  w.onmsg = (m) => {
    if (!NET || !m || typeof m !== 'object') return;
    if (m.t === 'in' || m.t === 'h' || m.t === 'p' || m.t === 'P') { NET.ls.onRemote(m); return; }
    if (m.t === 'hi' && NET.side === 0 && typeof m.pick === 'string' && data.fighters[m.pick]) { if (!NET.oppPick) { NET.oppPick = m.pick; netMsg('朋友進來了，量一下網路…'); setTimeout(() => { if (NET && !G) netStart(); }, 1600); } }
    else if (m.t === 'start' && NET.side === 1 && Array.isArray(m.picks) && m.picks.every((p) => data.fighters[p])) beginNet(m.picks, m.seed | 0, m.g | 0, m.d | 0);
    else if (m.t === 'bye') netLost('close');
  };
}
async function hostRoom() {
  sfx.unlock(); netMsg('開房間中…'); $('#net-host').disabled = true;
  for (let i = 0; i < 3 && !NET; i++) {
    const code = makeCode();
    try { const w = await openWire(code, 'host'); NET = { wire: w, side: 0, ls: new Lockstep(w, 0), code }; hookWire(w); }
    catch (e) { if (!(e && e.type === 'unavailable-id')) break; }
  }
  $('#net-host').disabled = false;
  if (!NET) { netMsg('開不了房間，請檢查網路再試一次。'); return; }
  $('#net-code').textContent = NET.code; $('#net-join').classList.add('hidden'); $('#net-room').classList.remove('hidden');
  netMsg('把房號告訴朋友，朋友在「線上對戰」輸入房號就會自動開打。你用的是「' + data.fighters[pick].name + '」。');
}
async function joinRoom() {
  sfx.unlock(); const code = cleanCode($('#net-in').value);
  if (code.length !== 4) { netMsg('房號是 4 個字。'); return; }
  netMsg('連線到房間 ' + code + '…'); $('#net-go').disabled = true;
  try { const w = await openWire(code, 'guest'); NET = { wire: w, side: 1, ls: new Lockstep(w, 1), code }; hookWire(w); w.send({ t: 'hi', pick }); }
  catch { netMsg('連不上，請檢查網路再試一次。'); }
  $('#net-go').disabled = false;
  if (NET) setTimeout(() => { if (NET && NET.side === 1 && !G) netMsg('還在等房主回應…如果一直沒開始，請確認房號，或請朋友重開房間。'); }, 12000);
}
function netStart() {
  if (!NET || NET.side !== 0 || !NET.oppPick) return;
  const picks = [pick, NET.oppPick], seed = ((Math.random() * 0xffff) | 0) || 1;
  NET.gid = (NET.gid | 0) + 1;
  const delay = NET.ls.suggestDelay();
  NET.wire.send({ t: 'start', picks, seed, g: NET.gid, d: delay });
  beginNet(picks, seed, NET.gid, delay);
}
function beginNet(picks, seed, gid, delay) {
  NET.ls.reset(gid, delay); NET.picks = picks;
  G = createMatch(data, picks, seed); ais = [null, null]; auto = false; acc = 0;
  renderer.clearFx(); for (const g of renderer.imbShow) { g.value = g.target = 0; g.velocity = 0; }
  renderer.me = NET.side; renderer.moveBar = !coarse; renderer.touch = coarse; renderer.tips = []; tipSt = { on: false }; setPads(data.fighters[picks[NET.side]]);
  showOnline(false); $('#select').classList.add('hidden'); $('#end').classList.add('hidden'); document.body.classList.remove('ended');
  $('#again').textContent = NET.side === 0 ? '再打一場' : '等房主開下一場';
  $('#net-badge').textContent = '線上對戰・你是' + (NET.side === 0 ? '左邊' : '右邊') + '的' + data.fighters[picks[NET.side]].name;
  $('#net-badge').classList.remove('hidden');
  document.body.classList.add('playing');
}
$('#online-btn').onclick = () => { sfx.unlock(); showOnline(true); $('#net-room').classList.add('hidden'); $('#net-join').classList.remove('hidden'); netMsg(''); };
$('#net-host').onclick = hostRoom;
$('#net-go').onclick = joinRoom;
$('#net-in').addEventListener('keydown', (e) => { if (e.key === 'Enter') joinRoom(); });
$('#net-cancel').onclick = () => { leaveNet(); showOnline(false); };
// 邀請連結 #room=房號
function roomFromHash() { const m = /[#&]room=([A-Za-z0-9]{4})/.exec(location.hash); if (!m) return; history.replaceState(null, '', location.pathname + location.search); if (NET || G) return; showOnline(true); $('#net-in').value = m[1].toUpperCase(); setTimeout(joinRoom, 0); }
roomFromHash(); addEventListener('hashchange', roomFromHash); // 頁面已經開著、只貼上新連結時也要能進
$('#net-copy').onclick = () => { if (!NET) return; const link = location.origin + location.pathname + '#room=' + NET.code; try { navigator.clipboard.writeText(link).then(() => netMsg('已複製邀請連結，貼給朋友就好。'), () => netMsg(link)); } catch { netMsg(link); } };

function start(watch) {
  sfx.unlock(); auto = watch; $('#again').textContent = '再打一場';
  const ids = Object.keys(data.fighters); const cpu = qs.get('cpu') || ids.find((i) => i !== pick) || pick;
  G = createMatch(data, [pick, cpu], (Date.now() & 0xffff) || 1);
  ais = [auto ? makeAi(diff) : null, makeAi(diff)];
  netSt = { on: !auto && diff === 'easy' };   // 簡單難度：玩家每回合有一次沙雲安全網
  renderer.me = auto ? -1 : 0; renderer.moveBar = !auto && !coarse; renderer.touch = !auto && coarse; renderer.tips = [];
  tipSt = { on: !auto && played < 3 }; setPads(data.fighters[pick]);
  renderer.clearFx(); for (const g of renderer.imbShow) { g.value = g.target = 0; g.velocity = 0; }
  $('#select').classList.add('hidden'); $('#end').classList.add('hidden'); document.body.classList.remove('ended');
  document.body.classList.toggle('playing', true);
}

// ---------- 主迴圈：固定步長 ----------
let last = performance.now(), acc = 0, endShown = false, netSt = { on: false };
function frame() {
  const now = performance.now(); // 跟背景計時器用同一個時鐘
  if (NET && NET.wire.open) NET.ls.ping(now);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (G && NET) netFrame(dt);
  else if (G) {
    const slow = dt * renderer.hfx.tick(G, dt);   // 決勝一擊放慢（只有單機；線上兩邊要同步，不放慢）
    acc += slow;
    while (acc >= STEP) {
      G.fighters[0].input = ais[0] ? aiInput(G, G.fighters[0], ais[0], STEP) : input.read();
      G.fighters[1].input = aiInput(G, G.fighters[1], ais[1], STEP);
      step(G); acc -= STEP;
      if (netSt.on) safetyNet(G, 0, netSt);
      for (const e of G.events) { renderer.onEvent(G, e); sfx.play(e); tipEvents(e); }
      G.events.length = 0;
    }
    renderer.draw(G, slow); if (coarse && renderer.me >= 0) updatePads();
    if (G.state === 'matchEnd' && !endShown) { endShown = true; onMatchEnd(); setTimeout(showEnd, 1200); }
    if (G.state !== 'matchEnd') endShown = false;
  } else drawIdle(dt);
  requestAnimationFrame(frame);
}
// 線上：兩邊的按鍵都到了才往下跑一格；沒到就等（畫面照畫）
function netFrame(dt) {
  const ls = NET.ls;
  acc = Math.min(acc + dt, STEP * 24);
  let n = 0;
  while (acc >= STEP && n < 24) {
    if (!ls.ready()) break;
    ls.pushLocal(input.read());
    const [a, b] = ls.take();
    G.fighters[0].input = a; G.fighters[1].input = b;
    step(G); acc -= STEP; n++;
    ls.check(G);
    for (const e of G.events) { renderer.onEvent(G, e); sfx.play(e); }
    G.events.length = 0;
  }
  ls.flush();
  const waiting = performance.now() - ls.lastRecv;
  $('#net-badge').classList.toggle('warn', waiting > 1500 || ls.desync);
  if (ls.desync && !NET.warned) { NET.warned = true; console.warn('連線對戰：兩邊狀態不一致'); }
  if (waiting > 15000) { netLost('close'); return; }
  renderer.hfx.tick(G, dt); renderer.draw(G, dt); if (coarse) updatePads();
  if (G.state === 'matchEnd' && !endShown) { endShown = true; onMatchEnd(); setTimeout(showEnd, 1200); }
  if (G.state !== 'matchEnd') endShown = false;
}
// 背景分頁：畫面更新停了也要繼續交換按鍵、往下跑，對手才不會卡住
const bgTicker = (() => { try { return new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 1000 / 60);'], { type: 'text/javascript' }))); } catch { return null; } })();
// 條件看「上次往下跑是多久前」：被遮住的分頁畫面更新可能一秒只剩 1 次
if (bgTicker) bgTicker.onmessage = () => { const now = performance.now(); if (G && NET && now - last > 25) { const d = Math.min(0.05, (now - last) / 1000); last = now; netFrame(d); } };
// 選角時背景放一場電腦對打
let demo = createMatch(data, Object.keys(data.fighters).slice(0, 2), 3), demoAi = [makeAi('hard'), makeAi('hard')];
function drawIdle(dt) {
  if (document.querySelector('#select.stage:not(.hidden)')) return;   // 選角畫面整面蓋住，不用白畫
  renderer.me = -1; renderer.touch = false;
  acc += dt;
  while (acc >= STEP) { for (const f of demo.fighters) f.input = aiInput(demo, f, demoAi[f.side], STEP); step(demo); acc -= STEP; for (const e of demo.events) renderer.onEvent(demo, e); demo.events.length = 0; }
  if (demo.state === 'matchEnd') { demo = createMatch(data, Object.keys(data.fighters).slice(0, 2), (Math.random() * 1e6) | 0); renderer.clearFx(); }
  renderer.hfx.tick(demo, dt); renderer.draw(demo, dt);
}

buildSelect();
if (qs.has('auto')) start(true); else if (qs.has('play')) start(false);
requestAnimationFrame(frame);
window.__sasaFight = { get G() { return G; }, start, get net() { return NET; }, get view() { return renderer; } };
