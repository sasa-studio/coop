// 沙沙世紀大拔河：畫面與連線
// 資料（Firebase sasa-games，規則見 firebase/database.rules.json 的 mini/tug）：
// <週>＝w2972 這種（1970 年起第幾個台北週）。規則用伺服器時間算出現在的週與回合，只能寫現在這回合（剛換回合 20 秒內可補上一回合），
// 所以不能預先灌未來的回合、也不能回頭改已經結束的回合。
//   mini/tug/<週>/r/<回合 0000～1007>/a|b   這回合兩隊各出了多少力（公開）
//   mini/tug/<週>/c/<縣市>/a|b             本週各縣市替兩隊出了多少力（公開）
//   mini/tug/<週>/u/<回合>/<玩家>           每人每回合出力帳本（不公開；規則限每人每回合 900）
//   mini/tug/<週>/t/<玩家>                  上次寫入時間（規則限每人 1.8 秒最多寫一次）
//   mini/tug/<週>/s/<玩家>                  這週站哪邊（寫了就不能換，只能替這邊加力）
// 每次送出用一個 PATCH 同時改上面幾格，規則檢查「回合加的力＝帳本加的力」，機器人不能繞過限速與上限。
// 網址加 ?mock 用假資料（自動測試、離線看畫面），假後端也照同一套規則擋。
import { Ease, Spring } from '../../js/feel.js';
import { COUNTIES, countyName, myCounty, setMyCounty, weekKey, patch, myUid, readPath, logPlay } from '../rally.js';
import { mountSupport } from '../support.js';
import { roundIndex, roundKey, roundLeft, roundSec, ropePos, comeback, weatherNow, weatherMult, tally, Rhythm, beatPos, beatTime, clock, dataWeek, epochWeek, lastWeekResult, STAMINA, MAX_PER_SEND, SEND_GAP_MS, ROUND_CAP } from './tug_core.js';

const $ = (id) => document.getElementById(id);
const MOCK = new URLSearchParams(location.search).has('mock');
const WEEK = weekKey();          // 題目與手機紀錄用（2026w52 這種，好讀）
const DW = dataWeek();           // 資料庫路徑用（w2972 這種：1970 年起第幾個台北週，規則算得出來）
const LS = `sasa-tug-${WEEK}`;

// ───────── 題目 ─────────
let T = null;
async function loadTopic() {
  const j = await (await fetch('topics.json?v=20261222a')).json();
  T = j[WEEK] || j.default;
  $('t-title').textContent = T.title;
  document.documentElement.style.setProperty('--a', T.a.color);
  document.documentElement.style.setProperty('--b', T.b.color);
}

// ───────── 自己的狀態（只存在這支手機） ─────────
// pulls：本週出力合計；st：這回合用掉的力氣（重新整理不會回血）
const me = Object.assign({ side: '', county: myCounty(), pulls: 0, st: { round: -1, used: 0 } }, (() => { try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch { return {}; } })());
const saveMe = () => { try { localStorage.setItem(LS, JSON.stringify(me)); } catch { /* 無痕模式 */ } };

// ───────── 後端（真的或假的） ─────────
const mock = { r: {}, c: {}, u: {}, t: 0, denied: 0 };
if (MOCK) window.__tugMock = mock;
const api = MOCK ? {
  // 假後端照真規則擋：1.8 秒內不能再寫、一次最多 30、每回合每人最多 900、只能是整數
  async add(round, side, county, n) {
    const now = Date.now();
    if (now - mock.t < 1800 || n > MAX_PER_SEND || n < 1 || n !== Math.floor(n) || (mock.u[round] || 0) + n > ROUND_CAP) {
      mock.denied++; throw Object.assign(new Error('save 401'), { status: 401 });
    }
    mock.t = now; mock.u[round] = (mock.u[round] || 0) + n;
    const r = (mock.r[round] ||= { a: 0, b: 0 }); r[side] += n;
    if (county) { const c = (mock.c[county] ||= { a: 0, b: 0 }); c[side] += n; }
  },
  async rounds() { return JSON.parse(JSON.stringify(mock.r)); },
  async recent(from) { const o = {}; for (const [k, v] of Object.entries(mock.r)) if (k >= from) o[k] = { ...v }; return o; },
  async counties() { return JSON.parse(JSON.stringify(mock.c)); },
} : {
  async add(round, side, county, n) {
    const uid = await myUid();
    const inc = { '.sv': { increment: n } };
    const body = { [`t/${uid}`]: { '.sv': 'timestamp' }, [`s/${uid}`]: side, [`u/${round}/${uid}`]: inc, [`r/${round}/${side}`]: inc };
    if (county) body[`c/${county}/${side}`] = inc;
    const res = await patch(`mini/tug/${DW}`, body);
    const st = res && Number(res[`t/${uid}`]);
    if (st > 1.6e12) clock.off = st - Date.now(); // 伺服器時間
  },
  async rounds() { return (await readPath(`mini/tug/${DW}/r`)) || {}; },
  async recent(from) { return (await readPath(`mini/tug/${DW}/r`, `orderBy=%22$key%22&startAt=%22${from}%22`)) || {}; },
  async counties() { return (await readPath(`mini/tug/${DW}/c`)) || {}; },
};
if (MOCK) {
  // 假裝全台有人在拉：兩隊輪流有一波人潮
  setInterval(() => {
    const k = roundKey(roundIndex()), t = Date.now() / 1000;
    const other = (side, county, n) => { const r = (mock.r[k] ||= { a: 0, b: 0 }); r[side] += n; const c = (mock.c[county] ||= { a: 0, b: 0 }); c[side] += n; };
    other('a', COUNTIES[Math.floor(Math.random() * 11) + 11][0], Math.round(6 + 5 * Math.sin(t / 7)));
    other('b', COUNTIES[Math.floor(Math.random() * 11)][0], Math.round(6 + 5 * Math.cos(t / 9)));
  }, 1000);
  // 過去幾回合也給一點資料，比分才不會是 0:0
  const now = roundIndex();
  for (let i = Math.max(0, now - 30); i < now; i++) mock.r[roundKey(i)] = { a: 50 + Math.floor(Math.random() * 60), b: 50 + Math.floor(Math.random() * 60) };
}

// ───────── 遊戲狀態 ─────────
const S = {
  round: roundIndex(), all: {}, cur: { a: 0, b: 0 }, prev: { a: 0, b: 0 },
  pos: new Spring(0, 60, 11), pend: {}, sending: false, online: true,
  jerkA: new Spring(0, 520, 12), jerkB: new Spring(0, 520, 12), score: { a: 0, b: 0 }, lastSync: 0,
  floats: [],
};
window.__tug = S;
// 這回合的節奏判定與力氣（換回合時重來；同一回合重新整理沿用已用掉的力氣）
let rhythm = null;
function ensureRhythm() {
  const idx = roundIndex();
  if (rhythm && rhythm.round === idx) return rhythm;
  const used = me.st && me.st.round === idx ? me.st.used : 0;
  rhythm = new Rhythm(STAMINA - used); rhythm.round = idx;
  if (!me.st || me.st.round !== idx) { me.st = { round: idx, used: 0 }; saveMe(); }
  return rhythm;
}
S.rhythm = () => rhythm;

async function syncAll() {
  try {
    S.all = await api.rounds();
    S.score = tally(S.all, S.round);
    S.online = true;
  } catch { S.online = false; }
  paintScore();
}
async function syncRecent() {
  const idx = roundIndex();
  if (idx !== S.round) { S.round = idx; await syncAll(); }
  try {
    const rec = await api.recent(roundKey(Math.max(0, idx - 1)));
    Object.assign(S.all, rec);
    S.cur = { a: 0, b: 0, ...(rec[roundKey(idx)] || {}) };
    S.prev = { a: 0, b: 0, ...(rec[roundKey(idx - 1)] || {}) };
    if (me.side) S.cur[me.side] += S.pend[idx] || 0; // 還沒送出的也算進自己畫面
    S.online = true;
  } catch { S.online = false; }
  S.lastSync = performance.now();
  paintNet();
}
// 送出：只送整數（規則要比對帳本，小數會對不起來），零頭留到下次；至少隔 2.2 秒送一次
// S.pend：{ 回合: 還沒送出的力 }。換回合也不會把舊回合的力灌進新回合；
// 剛換回合時上一回合最後幾秒的力照樣送回上一回合，更早的就作廢。
const pendTotal = () => Object.values(S.pend).reduce((x, y) => x + y, 0);
async function flush() {
  const now = roundIndex();
  for (const k of Object.keys(S.pend)) if (Number(k) < now - 1) delete S.pend[k];
  const k = Object.keys(S.pend).map(Number).sort((x, y) => x - y).find((r) => S.pend[r] >= 1);
  if (!S.sending && k !== undefined && me.side) {
    const n = Math.min(MAX_PER_SEND, Math.floor(S.pend[k]));
    S.sending = true;
    try {
      await api.add(roundKey(k), me.side, me.county, n);
      S.pend[k] -= n; S.online = true; S.denied = 0;
    } catch (e) {
      if (e && e.status === 401) S.denied = (S.denied || 0) + 1; // 被規則擋（太快或超過上限），下一輪再試
      else S.online = false;
      if (S.denied > 5) { S.pend = {}; S.denied = 0; } // 一直被擋就放掉，不要卡住
    }
    S.sending = false; paintNet();
  }
  setTimeout(flush, SEND_GAP_MS);
}
S.pendTotal = pendTotal;
setTimeout(flush, SEND_GAP_MS);
setInterval(syncRecent, MOCK ? 1000 : 3000);

// ───────── 拉 ─────────
const SAY = { perfect: '嘿咻！完美', good: '不錯', miss: '偏了', rush: '太急了！跟節拍', tired: '沒力了' };
function pull() {
  if (!me.side) { openJoin(); return; }
  audio();
  const rh = ensureRhythm();
  const ev = weatherNow();
  const env = comeback(me.side, ropePos(S.cur, S.prev)) * weatherMult(me.side, ev);
  const res = rh.tap(roundSec(), env);
  S.judge = { kind: res.kind, t: 0, combo: res.combo };
  const b = $('btn-pull'); b.classList.add('hit'); setTimeout(() => b.classList.remove('hit'), 70);
  if (res.kind === 'rush' || res.kind === 'tired') { paintMe(); return; }
  me.st.used = STAMINA - rh.stamina;
  S.pend[rh.round] = (S.pend[rh.round] || 0) + res.power;
  S.cur[me.side] += res.power; // 先在自己畫面上動，等同步再校正
  me.pulls += res.power; saveMe();
  const big = res.kind === 'perfect';
  (me.side === 'a' ? S.jerkA : S.jerkB).kick((me.side === 'a' ? -1 : 1) * (big ? 110 : res.kind === 'good' ? 70 : 20));
  S.floats.push({ side: me.side, t: 0, x: (Math.random() - 0.5) * 40, mult: res.power });
  if (big) tick(true);
  try { navigator.vibrate && navigator.vibrate(big ? 18 : 8); } catch { /* 不支援 */ }
  paintMe();
}
$('btn-pull').addEventListener('pointerdown', (e) => { e.preventDefault(); pull(); });
addEventListener('keydown', (e) => { if (e.code === 'Space' && !e.repeat) { e.preventDefault(); pull(); } });

// ───────── 文字區 ─────────
function paintScore() { $('s-a').textContent = S.score.a; $('s-b').textContent = S.score.b; }
function paintMe() {
  if (!me.side) { $('me-line').textContent = '先選一邊再開始拉'; return; }
  const t = T[me.side];
  $('me-line').textContent = `你是${t.team}${me.county ? `（${countyName(me.county)}）` : ''}・這週出力 ${Math.round(me.pulls)}`;
  $('btn-pull').style.background = t.color;
  if (!(rhythm && rhythm.stamina <= 0)) $('btn-pull').textContent = `拉！${t.name}`;
  paintStamina();
}
function paintStamina() {
  const rh = ensureRhythm(), left = Math.max(0, rh.stamina);
  $('st-fill').style.width = `${(left / STAMINA) * 100}%`;
  $('st-num').textContent = left > 0 ? `這回合力氣 ${left}/${STAMINA}` : '先分享戰報找同派救兵！';
}
function paintNet() {
  $('net').textContent = S.online ? '' : '天氣台暫時連不上，這回合拉的力先記在手機上，恢復後自動補送。';
}
function paintWeather() {
  const ev = weatherNow(), box = $('weather');
  if (!ev) { box.hidden = true; return; }
  box.hidden = false;
  box.textContent = '沙沙天氣台突發天氣：' + ev.text.replaceAll('{a}', T.a.name).replaceAll('{b}', T.b.name);
}

// ───────── 畫面 ─────────
const cv = $('cv'), ctx = cv.getContext('2d');
const img = {};
function loadImg(n) { if (!img[n]) { img[n] = new Image(); img[n].src = `../art/${n}.webp`; } return img[n]; }
let W = 400, H = 300, dpr = 1;
function resize() {
  dpr = Math.min(devicePixelRatio || 1, 2.5);
  const r = cv.getBoundingClientRect();
  W = r.width; H = r.height;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
}
addEventListener('resize', resize);
const INK = '#3b2a20';
function stroke(w = 3) { ctx.lineWidth = w; ctx.strokeStyle = INK; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke(); }

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  S.pos.target = ropePos(S.cur, S.prev);
  S.pos.step(dt); S.jerkA.step(dt); S.jerkB.step(dt);
  for (const f of S.floats) f.t += dt;
  S.floats = S.floats.filter((f) => f.t < 0.9);
  const left = roundLeft();
  const mmss = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
  $('r-left').textContent = mmss;
  // 沒力了：按鈕變灰、倒數下一回合（先去分享戰報找同派救兵）
  if (me.side && rhythm) {
    const tired = rhythm.stamina <= 0, btn = $('btn-pull');
    btn.classList.toggle('tired', tired);
    if (tired) btn.textContent = `沒力了・${mmss} 後回滿`;
    else if (btn.textContent.startsWith('沒力了')) paintMe();
  }
  // 節拍：每到一拍兩隊隊長一起用力，開了聲音就咚一聲
  const bp = beatPos(roundSec());
  const k = Math.floor(bp.k);
  if (k !== S.beatK) {
    if (S.beatK !== undefined && Math.abs(S.pos.value) < 0.98) { S.jerkA.kick(-18); S.jerkB.kick(18); }
    S.beatK = k; S.beatHit = 0; tick(false);
    if (rhythm && rhythm.round !== roundIndex()) paintMe(); // 換回合：力氣回滿
    if (dataWeek() !== DW && !MOCK) location.reload();     // 換週：重新載入，換新題目
  }
  S.beat = bp; S.beatSec = roundSec();
  if (S.judge) S.judge.t += dt;
  draw(now / 1000);
  requestAnimationFrame(frame);
}
function draw(t) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const cx = W / 2, gy = H * 0.78;
  const shift = S.pos.value * Math.min(W * 0.22, 120); // 繩子中心往哪邊偏
  const size = Math.min(130, W * 0.3);
  // 遠山與雲（平塗）
  ctx.fillStyle = '#dfe9d0';
  ctx.beginPath(); ctx.moveTo(0, gy); ctx.quadraticCurveTo(W * 0.25, gy - 90, W * 0.5, gy - 30); ctx.quadraticCurveTo(W * 0.75, gy - 110, W, gy - 20); ctx.lineTo(W, gy); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fffaf1';
  for (const [px, py, r] of [[0.18, 0.18, 22], [0.24, 0.16, 28], [0.3, 0.19, 18], [0.72, 0.1, 20], [0.78, 0.08, 26]]) { ctx.beginPath(); ctx.arc(((px * W + t * 6) % (W + 80)) - 40, py * H, r, 0, 7); ctx.fill(); }
  // 地面
  ctx.fillStyle = '#e9dcc2'; ctx.fillRect(0, gy, W, H - gy);
  ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); stroke(3);
  // 中間的泥巴水坑（被拉過線就掉進去）
  ctx.fillStyle = '#b89b72';
  ctx.beginPath(); ctx.ellipse(cx, gy + 10, 46, 10, 0, 0, Math.PI * 2); ctx.fill(); stroke(2.5);
  // 中線
  ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(cx, gy - 120); ctx.lineTo(cx, gy + 30); ctx.strokeStyle = 'rgba(59,42,32,.4)'; ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]);
  // 繩子
  const ry = gy - 46;
  // 贏的那邊往後退，但隊長不會被擠出畫面
  const ax = Math.max(size * 0.62, cx - W * 0.3 + shift) + S.jerkA.value * 0.15;
  const bx = Math.min(W - size * 0.62, cx + W * 0.3 + shift) + S.jerkB.value * 0.15;
  ctx.beginPath(); ctx.moveTo(ax, ry);
  ctx.quadraticCurveTo(cx + shift, ry + 6 + Math.sin(t * 6) * 1.5, bx, ry);
  ctx.lineWidth = 9; ctx.strokeStyle = INK; ctx.stroke();
  ctx.lineWidth = 5; ctx.strokeStyle = '#d9b76a'; ctx.stroke();
  // 繩子中間的紅布條
  const mx = cx + shift;
  ctx.fillStyle = '#e8574f';
  ctx.beginPath(); ctx.moveTo(mx - 7, ry - 2); ctx.lineTo(mx + 7, ry - 2); ctx.lineTo(mx + 4, ry + 26); ctx.lineTo(mx - 4, ry + 26); ctx.closePath(); ctx.fill(); stroke(2.5);
  // 兩隊隊長與隊旗
  drawTeam('a', ax, gy, t);
  drawTeam('b', bx, gy, t);
  // 裁判沙沙
  const ref = loadImg(Math.abs(S.pos.value) > 0.6 ? 'sasa_wow2' : 'sasa_think2');
  if (ref.complete) ctx.drawImage(ref, cx - 34, gy - 170, 68, 68);
  // 拉一下飄出來的字
  ctx.font = '800 16px "Noto Sans TC",sans-serif'; ctx.textAlign = 'center';
  for (const f of S.floats) {
    const x = (f.side === 'a' ? ax : bx) + f.x, y = ry - 30 - Ease.outCubic(f.t / 0.9) * 50;
    ctx.globalAlpha = 1 - f.t / 0.9; ctx.fillStyle = T[f.side].color;
    ctx.fillText(f.mult > 1.05 ? `+${f.mult.toFixed(1)}` : '+1', x, y);
  }
  ctx.globalAlpha = 1;
  drawBeat(cx, gy + (H - gy) * 0.5, t, gy);
}
// 節拍跑道：「嘿」「咻」兩顆繩結從兩邊滑向中間的靶心，滑到正中間那一刻按下去最有力（看得到後面幾拍，好預備）
function drawBeat(x, y, t, gy) {
  if (!S.beat) return;
  const { k, period, sprint } = S.beat, sec = S.beatSec;
  const r0 = 21, lane = Math.min(W * 0.42, 170); // 一拍走多遠
  const col = me.side ? T[me.side].color : '#e8743b';
  // 跑道
  ctx.fillStyle = 'rgba(255,250,241,.85)';
  ctx.beginPath(); ctx.roundRect(x - lane * 2.2, y - 16, lane * 4.4, 32, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(59,42,32,.35)'; ctx.lineWidth = 2; ctx.stroke();
  // 靶心：拍點那一刻脹一下
  const ph = k - Math.floor(k);
  const pulse = 1 + 0.3 * Math.max(0, 1 - ph / 0.22) ** 2;
  ctx.beginPath(); ctx.arc(x, y, r0 * pulse, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); stroke(3.5);
  ctx.beginPath(); ctx.arc(x, y, r0 * 0.45, 0, Math.PI * 2); ctx.fillStyle = col; ctx.globalAlpha = 0.25; ctx.fill(); ctx.globalAlpha = 1;
  // 接下來 3 拍的繩結（左右各一顆，對稱滑進來）
  ctx.font = '900 13px "Noto Sans TC",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let j = 0; j <= 3; j++) {
    const kj = Math.floor(k) + j;
    const d = (beatTime(kj) - sec) / period; // 還差幾拍
    if (d < -0.15 || d > 2.6) continue;
    const off = Math.max(0, d) * lane;
    const a = d < 0 ? 1 + d / 0.15 : Math.min(1, (2.6 - d) / 0.6);
    for (const dir of [-1, 1]) {
      ctx.globalAlpha = a;
      ctx.beginPath(); ctx.arc(x + dir * off, y, 13, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill(); stroke(2.5);
      ctx.fillStyle = '#fff'; ctx.fillText(kj % 2 ? '咻' : '嘿', x + dir * off, y + 1);
    }
  }
  ctx.globalAlpha = 1; ctx.textBaseline = 'alphabetic';
  if (sprint) { ctx.fillStyle = '#c8402f'; ctx.font = '900 13px "Noto Sans TC",sans-serif'; ctx.fillText('最後衝刺！節拍變快', x, y - 26); }
  // 判定字
  const j = S.judge;
  if (j && j.t < 0.7) {
    const a = 1 - Math.max(0, (j.t - 0.35) / 0.35), s = 0.7 + 0.3 * Ease.outBack(Math.min(1, j.t / 0.18));
    ctx.save(); ctx.translate(x, gy - 186); ctx.textAlign = 'center'; ctx.scale(s, s); ctx.globalAlpha = a;
    ctx.font = '900 18px "Noto Sans TC",sans-serif';
    ctx.fillStyle = j.kind === 'perfect' ? '#e8743b' : j.kind === 'good' ? INK : '#9a8a7c';
    ctx.lineWidth = 5; ctx.strokeStyle = '#fffaf1'; ctx.strokeText(SAY[j.kind], 0, 6); ctx.fillText(SAY[j.kind], 0, 6);
    if (j.combo >= 3 && (j.kind === 'perfect' || j.kind === 'good')) { ctx.font = '800 12px "Noto Sans TC",sans-serif'; ctx.fillText(`連續 ${j.combo} 拍`, 0, -14); }
    ctx.restore(); ctx.globalAlpha = 1;
  }
}
// 聲音：第一次按之後才開（瀏覽器規定）；拍點小鼓、完美時高一點的響板
let AC = null;
const soundOn = () => { try { return localStorage.getItem('sasa-tug-sound') !== '0'; } catch { return true; } };
function audio() { if (!AC && soundOn()) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch { /* 不支援 */ } } }
function tick(hi) {
  if (!AC || !soundOn() || document.hidden) return;
  const o = AC.createOscillator(), g = AC.createGain(), n = AC.currentTime;
  o.type = hi ? 'triangle' : 'sine'; o.frequency.setValueAtTime(hi ? 880 : 150, n); o.frequency.exponentialRampToValueAtTime(hi ? 660 : 70, n + 0.09);
  g.gain.setValueAtTime(hi ? 0.12 : 0.18, n); g.gain.exponentialRampToValueAtTime(0.001, n + (hi ? 0.12 : 0.14));
  o.connect(g).connect(AC.destination); o.start(n); o.stop(n + 0.16);
}
$('btn-sound').onclick = () => {
  const on = !soundOn(); try { localStorage.setItem('sasa-tug-sound', on ? '1' : '0'); } catch { /* 無痕 */ }
  $('btn-sound').textContent = on ? '聲音：開' : '聲音：關'; if (on) audio();
};
$('btn-sound').textContent = soundOn() ? '聲音：開' : '聲音：關';
function drawTeam(side, x, gy, t) {
  const team = T[side];
  const winning = side === 'a' ? S.pos.value < -0.15 : S.pos.value > 0.15;
  const losing = side === 'a' ? S.pos.value > 0.15 : S.pos.value < -0.15;
  const face = loadImg(`${team.cap}_${losing ? 'sad' : winning ? 'laugh' : 'stand'}`);
  const lean = (side === 'a' ? -1 : 1) * (0.12 + Math.abs(side === 'a' ? S.jerkA.value : S.jerkB.value) * 0.002);
  const size = Math.min(130, W * 0.3);
  ctx.save(); ctx.translate(x + (side === 'a' ? -size * 0.22 : size * 0.22), gy); ctx.rotate(lean);
  if (face.complete) ctx.drawImage(face, -size / 2, -size, size, size);
  ctx.restore();
  // 隊旗
  const fx = side === 'a' ? 16 : W - 16;
  ctx.beginPath(); ctx.moveTo(fx, gy); ctx.lineTo(fx, gy - 130); stroke(3);
  ctx.fillStyle = team.color;
  const wave = Math.sin(t * 3 + (side === 'a' ? 0 : 1.5)) * 4;
  const dir = side === 'a' ? 1 : -1;
  ctx.beginPath(); ctx.moveTo(fx, gy - 130); ctx.lineTo(fx + dir * 62, gy - 122 + wave); ctx.lineTo(fx, gy - 104); ctx.closePath(); ctx.fill(); stroke(2.5);
  ctx.fillStyle = '#fff'; ctx.font = '800 12px "Noto Sans TC",sans-serif'; ctx.textAlign = side === 'a' ? 'left' : 'right';
  ctx.fillText(team.name, fx + dir * 5, gy - 113 + wave * 0.5);
}

// ───────── 選邊 ─────────
function openJoin() {
  const sh = $('sh-join'); sh.hidden = false;
  $('j-ask').textContent = T.ask;
  for (const s of ['a', 'b']) {
    const btn = $(`j-${s}`), t = T[s];
    btn.querySelector('img').src = `../art/${t.cap}_laugh.webp`;
    btn.querySelector('b').textContent = t.team;
    btn.querySelector('span').textContent = t.desc;
    btn.style.background = t.color + '22';
    btn.onclick = () => {
      const c = $('j-county').value;
      if (!c) { $('j-county').focus(); $('j-county').parentElement.style.color = '#c8402f'; return; }
      me.side = s; me.county = c; setMyCounty(c); saveMe();
      sh.hidden = true; paintMe(); if (!MOCK) logPlay('tug');
    };
  }
  const sel = $('j-county');
  if (sel.options.length <= 1) for (const [k, n] of COUNTIES) { const o = document.createElement('option'); o.value = k; o.textContent = n; sel.appendChild(o); }
  if (me.county) sel.value = me.county;
}

// ───────── 縣市地圖 ─────────
$('btn-map').onclick = async () => {
  $('sh-map').hidden = false;
  const ol = $('m-list'); ol.innerHTML = '<li>讀取中……</li>';
  let c = {};
  try { c = await api.counties(); } catch { ol.innerHTML = '<li>天氣台暫時連不上，晚點再看。</li>'; return; }
  let ta = 0, tb = 0;
  const rows = COUNTIES.map(([k, n]) => { const a = c[k]?.a || 0, b = c[k]?.b || 0; ta += a; tb += b; return { k, n, a, b }; });
  $('m-lead').textContent = `本週全台：${T.a.team} 拉了 ${Math.round(ta)} 下、${T.b.team} 拉了 ${Math.round(tb)} 下。條越長代表那個縣市越多人站那一邊。`;
  ol.innerHTML = '';
  for (const r of rows) {
    const tot = r.a + r.b, pa = tot ? r.a / tot : 0.5;
    const li = document.createElement('li');
    const n = document.createElement('span'); n.textContent = r.n;
    const bar = document.createElement('div'); bar.className = 'bar';
    const ia = document.createElement('i'); ia.style.width = `${pa * 100}%`; ia.style.background = T.a.color;
    const ib = document.createElement('i'); ib.style.width = `${(1 - pa) * 100}%`; ib.style.background = T.b.color;
    if (!tot) { ia.style.background = ib.style.background = '#ddd'; }
    bar.append(ia, ib);
    const s = document.createElement('small'); s.textContent = tot ? `${Math.round(pa * 100)}:${Math.round((1 - pa) * 100)}` : '還沒人拉';
    li.append(n, bar, s); ol.appendChild(li);
  }
};
for (const b of document.querySelectorAll('[data-close]')) b.onclick = () => { b.closest('.sheet').hidden = true; };

// ───────── 戰報卡 ─────────
function makeCard() {
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1350;
  const x = c.getContext('2d');
  const sans = '"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif';
  const serif = '"Noto Serif TC","Songti TC","PMingLiU",serif';
  const t = T[me.side] || T.a, o = T[me.side === 'a' ? 'b' : 'a'];
  x.fillStyle = '#f6efe3'; x.fillRect(0, 0, 1080, 1350);
  x.lineWidth = 8; x.strokeStyle = INK; x.strokeRect(40, 40, 1000, 1270);
  x.fillStyle = INK; x.textAlign = 'center';
  x.font = `700 34px ${sans}`; x.fillText('沙沙世紀大拔河・本週戰報', 540, 130);
  x.font = `900 76px ${serif}`; x.fillText(T.title, 540, 240);
  x.fillStyle = t.color; x.fillRect(140, 300, 800, 150);
  x.strokeStyle = INK; x.lineWidth = 5; x.strokeRect(140, 300, 800, 150);
  x.fillStyle = '#fff'; x.font = `900 72px ${sans}`; x.fillText(`我是${t.team}`, 540, 400);
  const cap = loadImg(`${t.cap}_laugh`);
  if (cap.complete) x.drawImage(cap, 390, 470, 300, 300);
  x.fillStyle = INK; x.font = `700 44px ${sans}`;
  x.fillText(`${me.county ? countyName(me.county) + '・' : ''}這週出力 ${Math.round(me.pulls)}`, 540, 840);
  x.font = `800 40px ${sans}`;
  x.fillText(`本週贏的回合　${T.a.name} ${S.score.a} : ${S.score.b} ${T.b.name}`, 540, 930);
  x.font = `500 34px ${sans}`;
  const lead = S.score[me.side] - S.score[me.side === 'a' ? 'b' : 'a'];
  x.fillText(lead > 0 ? `${t.team}暫時領先，${o.team}快來拉回去。` : lead < 0 ? `${t.team}落後中，拜託來幫忙拉一下。` : '兩邊打平，現在拉的每一下都算數。', 540, 1010);
  x.font = `500 30px ${sans}`; x.fillStyle = '#7a6a5c';
  x.fillText('每 10 分鐘一回合・每週一換新題目', 540, 1180);
  x.fillText('你站哪邊？sasa-games.web.app/mini/tug', 540, 1240);
  return c;
}
let cardBlob = null;
$('btn-card').onclick = () => {
  if (!me.side) { openJoin(); return; }
  const c = makeCard(); $('c-img').src = c.toDataURL('image/png');
  cardBlob = null; c.toBlob((b) => { cardBlob = b; }, 'image/png');
  $('sh-card').hidden = false;
};
$('btn-save').onclick = () => { const a = document.createElement('a'); a.href = $('c-img').src; a.download = '拔河戰報.png'; a.click(); };
$('btn-share').onclick = async () => {
  const t = T[me.side];
  const text = `我是${t.team}，這週出力 ${Math.round(me.pulls)}。${T.ask}你站哪邊？`;
  const url = 'https://sasa-games.web.app/mini/tug/';
  try {
    if (cardBlob && navigator.canShare) {
      const file = new File([cardBlob], 'tug.png', { type: 'image/png' });
      if (navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text: text + ' ' + url }); return; }
    }
    if (navigator.share) { await navigator.share({ text, url }); return; }
    await navigator.clipboard.writeText(text + ' ' + url); $('btn-share').textContent = '已複製連結';
  } catch { /* 取消分享 */ }
};

// ───────── 上週冠軍 ─────────
// 上週的題目用「7 天前」的 weekKey 查 topics.json，結果讀 mini/tug/w<上週>/r
async function showChamp() {
  if (MOCK) return;
  try {
    const j = await (await fetch('topics.json?v=20261222a')).json();
    const lastKey = weekKey(new Date(Date.now() + 8 * 3600e3 - 7 * 864e5));
    const t = j[lastKey] || j.default;
    const rounds = (await readPath(`mini/tug/w${epochWeek() - 1}/r`)) || {};
    const res = lastWeekResult(rounds);
    if (!res) return;
    const el = $('champ');
    el.textContent = '';
    const b = document.createElement('b');
    b.textContent = res.winner ? `${t[res.winner].team}` : '平手';
    el.append('上週冠軍：', b, `（${t.title}，贏的回合 ${res.a}:${res.b}）看戰報 ›`);
    el.hidden = false;
  } catch { /* 讀不到就不顯示 */ }
}

// ───────── 開始 ─────────
(async () => {
  await loadTopic();
  resize();
  for (const s of ['a', 'b']) for (const f of ['laugh', 'sad', 'stand']) loadImg(`${T[s].cap}_${f}`);
  mountSupport($('support'));
  showChamp();
  ensureRhythm(); paintMe(); paintWeather(); setInterval(paintWeather, 15000);
  await syncAll(); await syncRecent();
  if (!me.side) openJoin();
  requestAnimationFrame(frame);
})();
