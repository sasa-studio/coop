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
//
// 注意：主機上網頁和程式都會被瀏覽器快取五分鐘（firebase.json），而且兩個是分開過期的，
// 所以這支程式要能配「上一版的 index.html」跑（新加的元素都用 $opt 取，沒有就跳過），不然剛上線那幾分鐘回訪的人會壞掉。
import '../compat.js';
import { Ease, Spring } from '../../js/feel.js';
import { COUNTIES, countyName, myCounty, setMyCounty, weekKey, dayKey, patch, myUid, readPath, logPlay } from '../rally.js';
import { mountSupport } from '../support.js';
import { mountShare } from '../share.js';
import { roundIndex, roundKey, roundLeft, roundSec, ropePos, comeback, weatherNow, weatherMult, tally, Rhythm, beatPos, beatTime, clock, clockSample, clockCoarse, clockSettle, clockRestore, serverNow, dataWeek, epochWeek, lastWeekResult, STAMINA, MAX_PER_SEND, SEND_GAP_MS, ROUND_CAP, ROUND_MIN } from './tug_core.js';

const $ = (id) => document.getElementById(id);
const MOCK = new URLSearchParams(location.search).has('mock');
// 同一個分頁上次對時的結果先拿來用：手機日期差很多的人重新整理後，才不會又先用錯的日期算出錯的週
const CLOCK_KEY = 'sasa-tug-clock';
try { clockRestore(Number(sessionStorage.getItem(CLOCK_KEY) || 0)); } catch { /* 無痕模式 */ }
const keepClock = () => { try { sessionStorage.setItem(CLOCK_KEY, String(clock.off)); } catch { /* 無痕模式 */ } };
const WEEK = weekKey(new Date(serverNow() + 8 * 3600e3)); // 題目與手機紀錄用（2026w52 這種，好讀）
const DW = dataWeek();           // 資料庫路徑用（w2972 這種：1970 年起第幾個台北週，規則算得出來）
const LS = `sasa-tug-${WEEK}`;
const SHARE_URL = 'https://sasa-games.web.app/mini/tug/';
const TOPICS_URL = 'topics.json?v=20261223a';
// 分享出去的網址：這一週在 topics.json 有寫題目，就用「這一週、自己那一邊」的分享頁（w/<週>/<a|b>/，
// 預覽圖是這一週的題目和自己站的那一邊，由 mini/tests/make_tug_pages.cjs 產生）；沒寫的週沒有那一頁，用首頁。
const shareUrl = () => (TOPICS && TOPICS[WEEK] ? `${SHARE_URL}w/${WEEK}/${me.side ? `${me.side}/` : ''}` : SHARE_URL);
// 從分享頁被帶進來的（網址帶 ?in=）：這個分頁記一筆，主控台看得到分享帶了多少人進來；記完把網址清乾淨，重新整理不會重複算
(() => {
  const qs = new URLSearchParams(location.search);
  if (!qs.has('in')) return;
  try {
    if (!MOCK && !sessionStorage.getItem('sasa-tug-in')) { sessionStorage.setItem('sasa-tug-in', '1'); logPlay('tugin'); }
  } catch { /* 無痕模式存不了就不記 */ }
  qs.delete('in');
  const rest = qs.toString().replace(/=(?=&|$)/g, ''); // ?mock 這種沒有值的參數不要多一個等號
  try { history.replaceState(null, '', location.pathname + (rest ? `?${rest}` : '') + location.hash); } catch { /* 改不了網址就算了 */ }
})();
// 進站計數（每支裝置每天一次，主控台 mini/plays/tugv）。動態載入：計數那支檔就算壞了，拔河照常；假資料模式不記
if (!MOCK) import('../visit.js').then((m) => m.countVisit('tug')).catch(() => {});

// ───────── 題目 ─────────
let T = null, TOPICS = null;
async function loadTopic() {
  for (let i = 0; ; i++) { // 網路不穩（App 內建瀏覽器常見）時多試兩次
    try { const r = await fetch(TOPICS_URL); if (!r.ok) throw new Error('topics ' + r.status); TOPICS = await r.json(); break; } catch (e) {
      if (i >= 2) throw e;
      await new Promise((ok) => setTimeout(ok, 1200));
    }
  }
  T = TOPICS[WEEK] || TOPICS.default;
  $('t-title').textContent = T.title;
  document.documentElement.style.setProperty('--a', T.a.color);
  document.documentElement.style.setProperty('--b', T.b.color);
}

// ───────── 自己的狀態（只存在這支手機） ─────────
// pulls：本週出力合計；st：這回合用掉的力氣（重新整理不會回血）；rp：這回合自己出了多少力；ok：抓準過幾拍（教學提示用）
const me = Object.assign({ side: '', county: myCounty(), pulls: 0, st: { round: -1, used: 0 }, rp: { round: -1, p: 0 }, ok: 0 }, (() => { try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch { return {}; } })());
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
  async hello() { /* 假後端不用對時 */ },
  async rounds() { return JSON.parse(JSON.stringify(mock.r)); },
  async recent(from) { const o = {}; for (const [k, v] of Object.entries(mock.r)) if (k >= from) o[k] = { ...v }; return o; },
  async counties() { return JSON.parse(JSON.stringify(mock.c)); },
} : {
  async add(round, side, county, n) {
    const uid = await myUid();
    const inc = { '.sv': { increment: n } };
    const body = { [`t/${uid}`]: { '.sv': 'timestamp' }, [`s/${uid}`]: side, [`u/${round}/${uid}`]: inc, [`r/${round}/${side}`]: inc };
    if (county) body[`c/${county}/${side}`] = inc;
    sampleFrom(await patch(`mini/tug/${DW}`, body), uid);
  },
  // 報到：只寫一筆時間戳，拿伺服器時間回來對時（規則允許單獨寫 t，一樣受 1.8 秒限制）
  async hello() {
    const uid = await myUid();
    sampleFrom(await patch(`mini/tug/${DW}`, { [`t/${uid}`]: { '.sv': 'timestamp' } }), uid);
  },
  async rounds() { return (await readPath(`mini/tug/${DW}/r`)) || {}; },
  async recent(from) { return (await readPath(`mini/tug/${DW}/r`, `orderBy=%22$key%22&startAt=%22${from}%22`)) || {}; },
  async counties() { return (await readPath(`mini/tug/${DW}/c`)) || {}; },
};
// 寫入的回應是巢狀的 { t: { <玩家>: 伺服器時間 }, r: {…} }，不是 't/<玩家>' 這種扁的 key。
// （12/22 以前讀成扁的，所以細校正其實從來沒生效，線上實測才發現。）
function sampleFrom(res, uid) {
  const st = res && res.t && Number(res.t[uid]);
  if (st > 1.6e12) { clockSample(st - Date.now()); keepClock(); }
}
if (MOCK) {
  // 假裝全台有人在拉：兩隊輪流有一波人潮（?mock=solo 就沒有別人，看「只有我一個人」的樣子）
  const solo = new URLSearchParams(location.search).get('mock') === 'solo';
  if (!solo) setInterval(() => {
    const k = roundKey(roundIndex()), t = Date.now() / 1000;
    const other = (side, county, n) => { const r = (mock.r[k] ||= { a: 0, b: 0 }); r[side] += n; const c = (mock.c[county] ||= { a: 0, b: 0 }); c[side] += n; };
    other('a', COUNTIES[Math.floor(Math.random() * 11) + 11][0], Math.round(6 + 5 * Math.sin(t / 7)));
    other('b', COUNTIES[Math.floor(Math.random() * 11)][0], Math.round(6 + 5 * Math.cos(t / 9)));
  }, 1000);
  // 過去幾回合也給一點資料，比分才不會是 0:0
  const now = roundIndex();
  if (!solo) for (let i = Math.max(0, now - 30); i < now; i++) mock.r[roundKey(i)] = { a: 50 + Math.floor(Math.random() * 60), b: 50 + Math.floor(Math.random() * 60) };
}
// 開頁面先粗略對一次時（主機回應的 Date 標頭只準到秒）：手機時鐘差很多的人，不對時的話會一直寫到錯的回合、全部被擋
async function coarseClock() {
  try {
    const t0 = Date.now();
    const r = await fetch(TOPICS_URL, { method: 'HEAD', cache: 'no-store' });
    const t1 = Date.now(), d = Date.parse(r.headers.get('date') || '');
    if (d && t1 - t0 < 3000) { clockCoarse(d + 500 - (t0 + t1) / 2); keepClock(); }
  } catch { /* 連不上就先用手機時間 */ }
}

// ───────── 遊戲狀態 ─────────
const S = {
  round: roundIndex(), all: {}, cur: { a: 0, b: 0 }, prev: { a: 0, b: 0 },
  pos: new Spring(0, 60, 11), pend: {}, sending: false, online: true,
  jerkA: new Spring(0, 520, 12), jerkB: new Spring(0, 520, 12), score: { a: 0, b: 0 }, lastSync: 0,
  floats: [], lastPull: -1e9, synced: -1, result: null, banner: null,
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

// 整週的回合表：開頁面抓一次；之後每幾秒只抓「上一回合＋這回合」併進來，比分自己算（不用每 10 分鐘整週重抓一次）。
// 離開太久（中間漏了回合）才再整週重抓。
async function syncAll() {
  try {
    S.all = await api.rounds();
    S.score = tally(S.all, roundIndex());
    S.online = true;
  } catch { S.online = false; }
  paintScore();
}
async function syncRecent() {
  const idx = roundIndex();
  if (S.synced >= 0 && idx - S.synced > 1) await syncAll(); // 漏了回合
  try {
    const rec = await api.recent(roundKey(Math.max(0, idx - 1)));
    Object.assign(S.all, rec);
    if (idx !== S.round) {
      // 換回合：上一回合最後幾秒的力還在路上，等 5 秒再宣布結果
      if (idx === S.round + 1) S.result = { round: S.round, at: performance.now() + 5000 };
      S.round = idx;
    }
    S.cur = { a: 0, b: 0, ...(rec[roundKey(idx)] || {}) };
    S.prev = { a: 0, b: 0, ...(rec[roundKey(idx - 1)] || {}) };
    if (me.side) S.cur[me.side] += S.pend[idx] || 0; // 還沒送出的也算進自己畫面
    S.score = tally(S.all, idx);
    S.synced = idx; S.online = true;
    if (S.result && performance.now() >= S.result.at) announce();
  } catch { S.online = false; }
  S.lastSync = performance.now();
  paintScore(); paintNet();
}
// 宣布上一回合誰贏（畫在場地上方，幾秒後自己消失）
function announce() {
  const r = S.result; S.result = null;
  const v = S.all[roundKey(r.round)] || {};
  const a = Math.round(v.a || 0), b = Math.round(v.b || 0);
  if (!a && !b) return;
  const w = a > b ? 'a' : b > a ? 'b' : '';
  const mine = me.rp && me.rp.round === r.round ? Math.round(me.rp.p) : 0;
  let l1, l2;
  if (!w) { l1 = '這回合平手，不算分'; l2 = `${T.a.name} ${a}：${b} ${T.b.name}`; }
  else {
    l1 = `${T[w].team}贏下這回合！`;
    l2 = `${T.a.name} ${a}：${b} ${T.b.name}`;
    if (me.side) l2 += w === me.side ? (mine ? `・你出了 ${mine}` : '') : '・下一回合拉回來';
  }
  S.banner = { l1, l2, color: w ? T[w].color : INK, t: 0, win: !!w && w === me.side };
  if (w && w === me.side && mine) { tick(true); setTimeout(() => tick(true), 140); buzz([20, 60, 30]); }
}
// 送出：只送整數（規則要比對帳本，小數會對不起來），零頭留到下次；至少隔 2.2 秒送一次
// S.pend：{ 回合: 還沒送出的力 }。換回合也不會把舊回合的力灌進新回合；
// 剛換回合時上一回合最後幾秒的力照樣送回上一回合，更早的就作廢。
const pendTotal = () => Object.values(S.pend).reduce((x, y) => x + y, 0);
// 還沒對過時（這次開頁面還沒成功寫入過）：先寫一筆只有時間戳的「報到」，拿伺服器時間回來校正節拍，
// 這樣節拍在開始拉之前就對好，不會拉到一半才跳。選邊之後才做（路過的人不用為了對時去拿匿名身分）；最多試 3 次。
async function hello() {
  if (MOCK || S.sending || !me.side || clock.samples.length || (S.helloN || 0) >= 3) return;
  S.sending = true; S.helloN = (S.helloN || 0) + 1;
  try { await api.hello(); } catch { /* 對不到就算了，送力的時候還會再對 */ }
  S.lastWrite = performance.now(); S.sending = false;
}
async function flush() {
  const wait = 1900 - (performance.now() - (S.lastWrite || -1e9)); // 規則：同一個人 1.8 秒內不能再寫
  if (wait > 0) { setTimeout(flush, wait); return; }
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
      if (e && e.status === 401) {
        S.denied = (S.denied || 0) + 1; // 被規則擋（太快、超過上限，或手機時間不準寫錯回合），下一輪再試
        if (S.denied === 2) coarseClock();
      } else S.online = false;
      if (S.denied > 5) { S.pend = {}; S.denied = 0; } // 一直被擋就放掉，不要卡住
    }
    S.lastWrite = performance.now(); S.sending = false; paintNet();
  } else await hello();
  setTimeout(flush, SEND_GAP_MS);
}
S.pendTotal = pendTotal;
setTimeout(flush, SEND_GAP_MS);
// 同步頻率：正在拉的人 3 秒一次；只是看的人 7 秒一次；分頁切到背景就停（省流量，免費額度才撐得住人多的時候）
async function syncLoop() {
  try { if (!document.hidden) await syncRecent(); } catch (e) { console.error(e); } // 出錯也要排下一次，不然比分會停住
  const active = performance.now() - S.lastPull < 12000;
  setTimeout(syncLoop, MOCK ? 1000 : active ? 3000 : 7000);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && T) syncRecent(); });

// ───────── 拉 ─────────
const SAY = { perfect: '嘿咻！完美', good: '不錯', miss: '偏了', rush: '太急了！跟節拍', tired: '沒力了' };
const buzz = (p) => { try { navigator.vibrate && navigator.vibrate(p); } catch { /* 不支援 */ } };
function pull() {
  if (!T) return; // 題目還沒讀到
  if (!me.side) { openJoin(); return; }
  audio();
  const rh = ensureRhythm();
  const ev = weatherNow();
  const env = comeback(me.side, ropePos(S.cur, S.prev)) * weatherMult(me.side, ev);
  const res = rh.tap(roundSec(), env);
  S.lastPull = performance.now();
  S.judge = { kind: res.kind, t: 0, combo: res.combo };
  const b = $('btn-pull'); b.classList.add('hit'); setTimeout(() => b.classList.remove('hit'), 70);
  if (res.kind === 'rush' || res.kind === 'tired') { paintMe(); return; }
  me.st.used = STAMINA - rh.stamina;
  if (!me.rp || me.rp.round !== rh.round) me.rp = { round: rh.round, p: 0 };
  me.rp.p += res.power;
  if (res.kind !== 'miss') me.ok = (me.ok || 0) + 1;
  S.pend[rh.round] = (S.pend[rh.round] || 0) + res.power;
  S.cur[me.side] += res.power; // 先在自己畫面上動，等同步再校正
  me.pulls += res.power;
  const dk = dayKey();
  if (me.day !== dk) { me.day = dk; if (!MOCK) logPlay('tugday'); } // 每支手機每天第一次出力記一筆：主控台看得到每天有多少人真的在拉
  saveMe();
  const big = res.kind === 'perfect';
  (me.side === 'a' ? S.jerkA : S.jerkB).kick((me.side === 'a' ? -1 : 1) * (big ? 110 : res.kind === 'good' ? 70 : 20));
  S.floats.push({ side: me.side, t: 0, x: (Math.random() - 0.5) * 40, mult: res.power });
  if (big) tick(true);
  buzz(big ? 18 : 8);
  paintMe(); paintScore();
}
$('btn-pull').addEventListener('pointerdown', (e) => { e.preventDefault(); pull(); });
addEventListener('keydown', (e) => { if (e.code === 'Space' && !e.repeat && !document.querySelector('.sheet:not([hidden])')) { e.preventDefault(); pull(); } });

// ───────── 文字區 ─────────
const $opt = (id, fn) => { const el = $(id); if (el) fn(el); };
// 對面這回合和上一回合都沒人拉（剛開站、冷門時段常見）：一個人拉沒意思，這時候最該做的事是找對手
const noRival = () => {
  if (!me.side || S.synced < 0) return false;
  const o = me.side === 'a' ? 'b' : 'a';
  return !(S.cur[o] || 0) && !(S.prev[o] || 0);
};
function paintScore() {
  $('s-a').textContent = S.score.a; $('s-b').textContent = S.score.b;
  $opt('c-a', (el) => { el.textContent = `這回合 ${Math.round(S.cur.a)}`; });
  $opt('c-b', (el) => { el.textContent = `這回合 ${Math.round(S.cur.b)}`; });
  const lone = noRival() && !(rhythm && rhythm.stamina <= 0), card = $('btn-card'); // 沒力時上面已經有一顆「找救兵」，不用兩顆都亮
  if (card.classList.contains('cta') !== lone) { card.classList.toggle('cta', lone); card.textContent = lone ? '找對手來拉' : '我的戰報卡'; }
}
// 還沒抓準過 3 拍的新手：按鈕上方那行字先教怎麼按，學會了才換成「你是哪一派・出力多少」
const learning = () => !!me.side && (me.ok || 0) < 3;
function paintMe() {
  if (!me.side) { $('me-line').textContent = '先選一邊再開始拉'; return; }
  const t = T[me.side];
  $('me-line').textContent = learning() && !(rhythm && rhythm.stamina <= 0)
    ? '繩結滑到中間圓圈的那一刻，按「拉」'
    : `你是${t.team}${me.county ? `（${countyName(me.county)}）` : ''}・這週出力 ${Math.round(me.pulls)}`;
  $('me-line').classList.toggle('coach', learning());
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
// 隊長的圖各有胖瘦（賓士貓的尾巴、黑熊舉起來的手、藍鵲張開的翅膀），照圖上真的有畫東西的範圍，
// 算出牠站在場邊時「往外最多占多寬」，站位才能剛好貼著螢幕邊又不被切到。
// 回傳 [站左邊時往左占多寬, 站右邊時往右占多寬]（圖寬算 1、從圖的中線算起，已經把往後仰的角度算進去）。
// 三種表情取最大的那個：贏了換成大笑的圖，位置才不會跳一下。
const LEAN = 0.12; // 隊長往後仰的角度（弧度）
const capExt = {};
function capExtent(cap) {
  if (capExt[cap]) return capExt[cap];
  const faces = ['stand', 'laugh', 'sad'].map((f) => loadImg(`${cap}_${f}`));
  if (!faces.every((im) => im.complete && im.naturalWidth)) return [0.46, 0.46]; // 還沒載完先用大概的寬度
  let l = 0, r = 0;
  try {
    const n = 64, cv2 = document.createElement('canvas'); cv2.width = cv2.height = n;
    const x = cv2.getContext('2d', { willReadFrequently: true });
    const c = Math.cos(LEAN), sn = Math.sin(LEAN);
    for (const im of faces) {
      x.clearRect(0, 0, n, n); x.drawImage(im, 0, 0, n, n);
      const d = x.getImageData(0, 0, n, n).data;
      for (let j = 0; j < n; j++) {
        const up = (1 - j / n) * sn; // 越高的地方，往後仰時往外甩得越多
        for (let i = 0; i < n; i++) {
          if (d[(j * n + i) * 4 + 3] < 40) continue;
          r = Math.max(r, ((i + 1) / n - 0.5) * c + up);
          l = Math.max(l, (0.5 - i / n) * c + up);
        }
      }
    }
  } catch { l = r = 0; /* 讀不到像素（少數瀏覽器會擋）就用大概的寬度 */ }
  return (capExt[cap] = [l || 0.46, r || 0.46]);
}
let W = 400, H = 300, dpr = 1;
function resize() {
  dpr = Math.min(devicePixelRatio || 1, 2.5);
  const r = cv.getBoundingClientRect();
  W = r.width; H = r.height;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
}
addEventListener('resize', resize);
// 版面變動（天氣橫幅出現、沒力了多一排按鈕、手機工具列收起來）畫布大小也會變，要跟著重算，不然會被拉扁
if (window.ResizeObserver) new ResizeObserver(() => { const r = cv.getBoundingClientRect(); if (Math.abs(r.width - W) > 0.5 || Math.abs(r.height - H) > 0.5) resize(); }).observe(cv);
// 手繪的河濱草地。基準線是踩禿的泥地下緣，對齊角色腳下；還沒載完就先畫純色的遠山和草地
const field = new Image(); field.src = 'field.webp?v=20270101';
const FIELD_Y = 0.79;
let fieldCv = null, fieldKey = '';
function drawField(gy) {
  if (!field.complete || !field.naturalWidth) return false;
  const key = `${cv.width}x${cv.height}:${Math.round(gy)}`;
  if (key !== fieldKey) { // 照畫布大小先畫好一張，每一格只貼一次
    fieldKey = key;
    fieldCv = document.createElement('canvas'); fieldCv.width = cv.width; fieldCv.height = cv.height;
    const c = fieldCv.getContext('2d'), n = field.naturalWidth, h = field.naturalHeight;
    const z = Math.max(W / n, gy / (FIELD_Y * h), (H - gy) / ((1 - FIELD_Y) * h));
    c.scale(dpr, dpr); c.imageSmoothingQuality = 'high';
    c.drawImage(field, (W - n * z) / 2, gy - FIELD_Y * h * z, n * z, h * z);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(fieldCv, 0, 0); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return true;
}
const INK = '#3b2a20';
function stroke(w = 3) { ctx.lineWidth = w; ctx.strokeStyle = INK; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke(); }

let last = performance.now(), drawErr = 0;
function frame(now) {
  requestAnimationFrame(frame); // 先排下一格：就算這一格畫圖出錯，畫面也不會整個停住
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  S.pos.target = ropePos(S.cur, S.prev);
  S.pos.step(dt); S.jerkA.step(dt); S.jerkB.step(dt);
  for (const f of S.floats) f.t += dt;
  S.floats = S.floats.filter((f) => f.t < 0.9);
  if (S.banner && (S.banner.t += dt) > 5.5) S.banner = null;
  // 時鐘的小修正等玩家沒在按、也不在回合交界時才對齊，節拍才不會在按到一半時跳一下
  if (clock.est !== clock.off && now - S.lastPull > 3000) {
    const sec = roundSec(), was = clock.off;
    if (sec > 2 && sec < ROUND_MIN * 60 - 2) { clockSettle(40); if (clock.off !== was) keepClock(); }
  }
  const left = roundLeft();
  const mmss = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
  if (mmss !== S.mmss) { S.mmss = mmss; $('r-left').textContent = mmss; } // 字變了才寫，不要每一格都動版面
  // 最後一分鐘：倒數變紅、旁邊寫「最後衝刺」
  const sprintNow = left <= 60;
  if (sprintNow !== S.sprintUi) {
    S.sprintUi = sprintNow;
    $('r-left').classList.toggle('sprint', sprintNow);
    $opt('r-note', (el) => { el.textContent = sprintNow ? '最後衝刺！節拍變快' : '這回合剩下'; el.classList.toggle('sprint', sprintNow); });
  }
  // 沒力了：按鈕變灰、倒數下一回合，多一排「找救兵／先玩小檢定」
  if (me.side && rhythm) {
    const tired = rhythm.stamina <= 0, btn = $('btn-pull');
    btn.classList.toggle('tired', tired);
    $opt('row-tired', (el) => { if (el.hidden === tired) el.hidden = !tired; });
    const tiredText = `沒力了・${mmss} 後回滿`;
    if (tired) { if (btn.textContent !== tiredText) btn.textContent = tiredText; }
    else if (btn.textContent.startsWith('沒力了')) paintMe();
  }
  // 節拍：每到一拍兩隊隊長一起用力，開了聲音就咚一聲
  const bp = beatPos(roundSec());
  const k = Math.floor(bp.k);
  if (k !== S.beatK) {
    if (S.beatK !== undefined && Math.abs(S.pos.value) < 0.98) { S.jerkA.kick(-18); S.jerkB.kick(18); }
    S.beatK = k; S.beatHit = 0; tick(false);
    if (rhythm && rhythm.round !== roundIndex()) { paintMe(); if (me.side) { tick(true); buzz(30); } } // 換回合：力氣回滿
    if (dataWeek() !== DW && !MOCK) reloadForNewWeek();    // 換週：重新載入，換新題目
  }
  S.beat = bp; S.beatSec = roundSec();
  if (S.judge) S.judge.t += dt;
  try { draw(now / 1000); } catch (e) { if (!drawErr++) console.error(e); }
}
// 一分鐘內最多重新載入一次，而且要先記得住「剛載入過」才載入：時鐘怪怪的手機才不會一直重新整理
function reloadForNewWeek() {
  try {
    if (Date.now() - Number(sessionStorage.getItem('sasa-tug-reload') || 0) < 60000) return;
    sessionStorage.setItem('sasa-tug-reload', String(Date.now()));
  } catch { return; }
  location.reload();
}
function draw(t) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  // 畫布很矮（小手機）時節拍跑道留固定高度，場地用剩下的
  const laneH = Math.max(40, Math.min(60, H * 0.24));
  const cx = W / 2, gy = H - laneH;
  const shift = S.pos.value * Math.min(W * 0.22, 120); // 繩子中心往哪邊偏
  const size = Math.max(64, Math.min(130, W * 0.3, gy * 0.72));
  if (!drawField(gy)) {
  // 圖還沒到：遠山與雲先用平塗頂著
  const hill = Math.min(260, gy * 0.62);
  ctx.fillStyle = '#eaf0df'; // 遠一層、淡一點
  ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(0, gy - hill * 0.55); ctx.quadraticCurveTo(W * 0.3, gy - hill * 1.15, W * 0.62, gy - hill * 0.5); ctx.quadraticCurveTo(W * 0.85, gy - hill * 0.95, W, gy - hill * 0.7); ctx.lineTo(W, gy); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#dfe9d0';
  ctx.beginPath(); ctx.moveTo(0, gy); ctx.quadraticCurveTo(W * 0.25, gy - hill * 0.8, W * 0.5, gy - hill * 0.26); ctx.quadraticCurveTo(W * 0.75, gy - hill, W, gy - hill * 0.18); ctx.lineTo(W, gy); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fffaf1';
  const sky = Math.max(30, gy - hill * 0.9);
  for (const [px, py, r] of [[0.18, 0.5, 22], [0.24, 0.42, 28], [0.3, 0.52, 18], [0.72, 0.24, 20], [0.78, 0.18, 26], [0.5, 0.82, 16], [0.55, 0.78, 21]]) { ctx.beginPath(); ctx.arc(((px * W + t * 6) % (W + 80)) - 40, py * sky, r, 0, 7); ctx.fill(); }
  // 地面
  ctx.fillStyle = '#e9dcc2'; ctx.fillRect(0, gy, W, H - gy);
  ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); stroke(3);
  }
  // 中間的泥巴水坑（被拉過線就掉進去）
  const mud = ctx.createLinearGradient(0, gy, 0, gy + 14); mud.addColorStop(0, '#8d6f4c'); mud.addColorStop(1, '#b8956a');
  ctx.fillStyle = mud;
  ctx.beginPath(); ctx.ellipse(cx, gy + 7, 42, 7, 0, 0, Math.PI * 2); ctx.fill(); stroke(2.5);
  // 中線
  ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(cx, gy - size * 0.92); ctx.lineTo(cx, gy + 4); ctx.strokeStyle = 'rgba(59,42,32,.4)'; ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]);
  // 繩子
  const ry = gy - size * 0.36;
  // 兩邊隊長最靠外能站到哪（照各自的圖有多寬算，離螢幕邊留 5px，尾巴和手都不會被切到）
  const minA = 5 + size * (0.22 + capExtent(T.a.cap)[0]), maxB = W - 5 - size * (0.22 + capExtent(T.b.cap)[1]);
  const half = Math.min(W * 0.3, cx - minA, maxB - cx); // 平手時兩邊離中線一樣遠
  // 贏的那邊往後退，但隊長不會被擠出畫面
  const ax = Math.max(minA, cx - half + shift) + S.jerkA.value * 0.15;
  const bx = Math.min(maxB, cx + half + shift) + S.jerkB.value * 0.15;
  ctx.beginPath(); ctx.moveTo(ax, ry);
  ctx.quadraticCurveTo(cx + shift, ry + 6 + Math.sin(t * 6) * 1.5, bx, ry);
  ctx.lineWidth = 9; ctx.strokeStyle = INK; ctx.stroke();
  ctx.lineWidth = 5; ctx.strokeStyle = '#d9b76a'; ctx.stroke();
  // 繩子中間的紅布條
  const mx = cx + shift;
  ctx.fillStyle = '#e8574f';
  ctx.beginPath(); ctx.moveTo(mx - 7, ry - 2); ctx.lineTo(mx + 7, ry - 2); ctx.lineTo(mx + 4, ry + 26); ctx.lineTo(mx - 4, ry + 26); ctx.closePath(); ctx.fill(); stroke(2.5);
  // 兩隊隊旗（畫在隊長後面）與隊長
  drawFlag('a', gy, t, size); drawFlag('b', gy, t, size);
  drawTeam('a', ax, gy, size);
  drawTeam('b', bx, gy, size);
  // 裁判沙沙（場地夠高才站在中線上方；太矮就不畫，免得擋住繩子）
  const refS = Math.min(68, size * 0.56), refY = gy - size * 0.92 - refS + 6;
  if (refY > -4) {
    const ref = loadImg(Math.abs(S.pos.value) > 0.6 ? 'sasa_wow2' : 'sasa_think2');
    if (ref.complete && ref.naturalWidth) ctx.drawImage(ref, cx - refS / 2, refY, refS, refS);
  }
  // 拉一下飄出來的字
  ctx.font = '800 16px "Noto Sans TC",sans-serif'; ctx.textAlign = 'center';
  for (const f of S.floats) {
    const x = (f.side === 'a' ? ax : bx) + f.x, y = ry - 30 - Ease.outCubic(f.t / 0.9) * 50;
    ctx.globalAlpha = 1 - f.t / 0.9; ctx.fillStyle = T[f.side].color;
    ctx.lineWidth = 4; ctx.strokeStyle = '#fffaf1';
    const s = f.mult > 1.05 ? `+${f.mult.toFixed(1)}` : '+1';
    ctx.strokeText(s, x, y); ctx.fillText(s, x, y);
  }
  ctx.globalAlpha = 1;
  drawBeat(cx, gy + laneH * 0.56, gy, size);
  drawBanner();
}
// 節拍跑道：「嘿」「咻」兩顆繩結從兩邊滑向中間的靶心，滑到正中間那一刻按下去最有力（看得到後面幾拍，好預備）
function drawBeat(x, y, gy, size) {
  if (!S.beat) return;
  const { k, period, sprint } = S.beat, sec = S.beatSec;
  const r0 = 19, lane = Math.min(W * 0.42, 170); // 一拍走多遠
  const col = me.side ? T[me.side].color : '#e8743b';
  // 跑道
  ctx.fillStyle = 'rgba(255,250,241,.85)';
  ctx.beginPath(); ctx.roundRect(x - lane * 2.2, y - 15, lane * 4.4, 30, 15); ctx.fill();
  ctx.strokeStyle = sprint ? 'rgba(200,64,47,.7)' : 'rgba(59,42,32,.35)'; ctx.lineWidth = 2; ctx.stroke();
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
  // 判定字（放在裁判頭上；場地太矮就放在中線頂端）
  const j = S.judge;
  if (j && j.t < 0.7) {
    const a = 1 - Math.max(0, (j.t - 0.35) / 0.35), s = 0.7 + 0.3 * Ease.outBack(Math.min(1, j.t / 0.18));
    const jy = Math.max(30, gy - size * 0.92 - Math.min(68, size * 0.56) - 4);
    ctx.save(); ctx.translate(x, jy); ctx.textAlign = 'center'; ctx.scale(s, s); ctx.globalAlpha = a;
    ctx.font = '900 18px "Noto Sans TC",sans-serif';
    ctx.fillStyle = j.kind === 'perfect' ? '#e8743b' : j.kind === 'good' ? INK : '#9a8a7c';
    ctx.lineWidth = 5; ctx.strokeStyle = '#fffaf1'; ctx.strokeText(SAY[j.kind], 0, 6); ctx.fillText(SAY[j.kind], 0, 6);
    if (j.combo >= 3 && (j.kind === 'perfect' || j.kind === 'good')) { ctx.font = '800 12px "Noto Sans TC",sans-serif'; ctx.strokeText(`連續 ${j.combo} 拍`, 0, -14); ctx.fillText(`連續 ${j.combo} 拍`, 0, -14); }
    ctx.restore(); ctx.globalAlpha = 1;
  }
}
// 上一回合結果的橫幅：從上面彈下來，停幾秒後淡出
function drawBanner() {
  const b = S.banner; if (!b) return;
  const inK = Ease.outBack(Math.min(1, b.t / 0.4)), outK = Math.max(0, (b.t - 4.9) / 0.6);
  const w = Math.min(W - 20, 360), h = 54, x = (W - w) / 2, y = 6 - (1 - inK) * 70;
  ctx.save(); ctx.globalAlpha = 1 - outK;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fillStyle = b.color; ctx.fill(); stroke(3);
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
  ctx.font = '900 18px "Noto Sans TC",sans-serif'; ctx.fillText(b.l1, W / 2, y + 23);
  ctx.font = '700 13px "Noto Sans TC",sans-serif'; ctx.fillText(b.l2, W / 2, y + 43);
  ctx.restore();
}
// 聲音：第一次按之後才開（瀏覽器規定）；拍點小鼓、完美時高一點的響板
let AC = null;
const soundOn = () => { try { return localStorage.getItem('sasa-tug-sound') !== '0'; } catch { return true; } };
function audio() { if (!AC && soundOn()) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch { /* 不支援 */ } } }
// 手機上「手指按下」不算使用者手勢，聲音會一直被擋；手指放開、點擊時再叫醒一次
const wake = () => { if (AC && AC.state === 'suspended') { try { AC.resume(); } catch { /* 不支援 */ } } };
for (const ev of ['pointerup', 'touchend', 'click']) addEventListener(ev, wake, { passive: true });
function tick(hi) {
  if (!AC || AC.state !== 'running' || !soundOn() || document.hidden) return;
  const o = AC.createOscillator(), g = AC.createGain(), n = AC.currentTime;
  o.type = hi ? 'triangle' : 'sine'; o.frequency.setValueAtTime(hi ? 880 : 150, n); o.frequency.exponentialRampToValueAtTime(hi ? 660 : 70, n + 0.09);
  g.gain.setValueAtTime(hi ? 0.12 : 0.18, n); g.gain.exponentialRampToValueAtTime(0.001, n + (hi ? 0.12 : 0.14));
  o.connect(g).connect(AC.destination); o.start(n); o.stop(n + 0.16);
}
$('btn-sound').onclick = () => {
  const on = !soundOn(); try { localStorage.setItem('sasa-tug-sound', on ? '1' : '0'); } catch { /* 無痕 */ }
  $('btn-sound').textContent = on ? '聲音：開' : '聲音：關'; if (on) { audio(); wake(); }
};
$('btn-sound').textContent = soundOn() ? '聲音：開' : '聲音：關';
function drawFlag(side, gy, t, size) {
  const team = T[side];
  const fx = side === 'a' ? 16 : W - 16, top = Math.max(2, gy - size * 1.02 - 22); // 旗子在隊長頭頂上方，隊名不會被耳朵擋住
  ctx.beginPath(); ctx.moveTo(fx, gy); ctx.lineTo(fx, top); stroke(3);
  const wave = Math.sin(t * 3 + (side === 'a' ? 0 : 1.5)) * 3;
  const dir = side === 'a' ? 1 : -1;
  ctx.font = '800 12px "Noto Sans TC",sans-serif';
  // 燕尾旗：寫字的那一段一樣高，隊名幾個字都放得進去（以前是三角旗，字會從尖端跑出去）；尾端多 9px 剪一個缺口
  const fh = 24, fw = Math.max(46, ctx.measureText(team.name).width + 15) + 9, ex = fx + dir * fw, mid = fx + dir * fw * 0.5;
  ctx.fillStyle = team.color;
  ctx.beginPath(); ctx.moveTo(fx, top);
  ctx.quadraticCurveTo(mid, top - wave, ex, top + wave);                 // 上緣：中段和尾端反方向飄
  ctx.lineTo(ex - dir * 9, top + fh / 2 + wave * 0.8);                   // 燕尾的缺口
  ctx.lineTo(ex, top + fh + wave);
  ctx.quadraticCurveTo(mid, top + fh - wave, fx, top + fh);              // 下緣
  ctx.closePath(); ctx.fill(); stroke(2.5);
  ctx.fillStyle = '#fff'; ctx.textAlign = side === 'a' ? 'left' : 'right';
  ctx.fillText(team.name, fx + dir * 7, top + 16.5 + wave * 0.15);
}
function drawTeam(side, x, gy, size) {
  const team = T[side];
  const winning = side === 'a' ? S.pos.value < -0.15 : S.pos.value > 0.15;
  const losing = side === 'a' ? S.pos.value > 0.15 : S.pos.value < -0.15;
  const face = loadImg(`${team.cap}_${losing ? 'sad' : winning ? 'laugh' : 'stand'}`);
  const lean = (side === 'a' ? -1 : 1) * (LEAN + Math.abs(side === 'a' ? S.jerkA.value : S.jerkB.value) * 0.002);
  ctx.fillStyle = 'rgba(52,58,40,.26)'; ctx.beginPath(); ctx.ellipse(x + (side === 'a' ? -size * 0.22 : size * 0.22), gy + 1, size * 0.36, size * 0.06, 0, 0, 7); ctx.fill();
  ctx.save(); ctx.translate(x + (side === 'a' ? -size * 0.22 : size * 0.22), gy); ctx.rotate(lean);
  if (face.complete && face.naturalWidth) ctx.drawImage(face, -size / 2, -size, size, size);
  ctx.restore();
}

// ───────── 選邊 ─────────
// 先點一邊（可以改）、選縣市、按確定才加入；順序顛倒也行。缺哪一樣，確定鈕會寫出來。
let picked = '';
function openJoin() {
  const sh = $('sh-join'); sh.hidden = false;
  $('j-ask').textContent = T.ask;
  const sel = $('j-county'), go = $('j-go');
  if (sel.options.length <= 1) {
    for (const [k, n] of COUNTIES) { const o = document.createElement('option'); o.value = k; o.textContent = n; sel.appendChild(o); }
    const o = document.createElement('option'); o.value = 'none'; o.textContent = '不在台灣／不想說'; sel.appendChild(o);
  }
  if (me.county) sel.value = me.county;
  const join = (s) => {
    me.side = s; me.county = sel.value === 'none' ? '' : sel.value; if (me.county) setMyCounty(me.county); saveMe();
    sh.hidden = true; paintMe(); if (!MOCK) logPlay('tug');
    hello();
  };
  const nudge = (el) => { el.classList.remove('nudge'); void el.offsetWidth; el.classList.add('nudge'); };
  const paint = () => {
    for (const s of ['a', 'b']) { $(`j-${s}`).classList.toggle('on', picked === s); $(`j-${s}`).classList.toggle('dim', !!picked && picked !== s); }
    if (!go) return;
    const ready = picked && sel.value;
    go.classList.toggle('off', !ready);
    go.textContent = !picked ? '先選一邊' : !sel.value ? '再選你的縣市' : `加入${T[picked].team}，開始拉`;
    if (ready) go.style.background = T[picked].color; else go.style.background = '';
    if (sel.value) sel.parentElement.classList.remove('need');
  };
  for (const s of ['a', 'b']) {
    const btn = $(`j-${s}`), t = T[s];
    btn.querySelector('img').src = `../art/${t.cap}_laugh.webp`;
    btn.querySelector('b').textContent = t.team;
    btn.querySelector('span').textContent = t.desc;
    btn.style.background = t.color + '22';
    btn.onclick = () => {
      picked = s; paint();
      if (go) { if (!sel.value) { sel.parentElement.classList.add('need'); nudge(sel.parentElement); } return; }
      // 上一版的頁面沒有確定鈕：選好縣市再點一邊就直接加入
      if (!sel.value) { sel.focus(); sel.parentElement.style.color = '#c8402f'; return; }
      join(s);
    };
  }
  sel.onchange = paint;
  if (go) go.onclick = () => {
    if (!picked) { nudge(document.querySelector('#sh-join .sides')); return; }
    if (!sel.value) { sel.parentElement.classList.add('need'); nudge(sel.parentElement); try { sel.focus(); } catch { /* 沒關係 */ } return; }
    join(picked);
  };
  paint();
}

// ───────── 縣市地圖 ─────────
$('btn-map').onclick = async () => {
  if (!T) return;
  $('sh-map').hidden = false;
  const ol = $('m-list'); ol.innerHTML = '<li>讀取中……</li>';
  let c = {};
  try { c = await api.counties(); } catch { ol.innerHTML = '<li>天氣台暫時連不上，晚點再看。</li>'; return; }
  let ta = 0, tb = 0;
  const rows = COUNTIES.map(([k, n]) => { const a = c[k]?.a || 0, b = c[k]?.b || 0; ta += a; tb += b; return { k, n, a, b }; });
  $('m-lead').textContent = ta + tb
    ? `本週全台：${T.a.team}出力 ${Math.round(ta)}、${T.b.team}出力 ${Math.round(tb)}。哪一色比較長，就是那個縣市比較多人站那一邊。`
    : '這週還沒有縣市開始拉，你的縣市可以當第一個。';
  ol.innerHTML = '';
  for (const r of rows) {
    const tot = r.a + r.b, pa = tot ? r.a / tot : 0.5;
    const li = document.createElement('li'); if (r.k === me.county) li.className = 'me';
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
$opt('btn-help', (el) => { el.onclick = () => { $opt('sh-help', (sh) => { sh.hidden = false; }); }; });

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
  if (cap.complete && cap.naturalWidth) x.drawImage(cap, 360, 470, 360, 360);
  x.fillStyle = INK; x.font = `700 44px ${sans}`;
  x.fillText(`${me.county ? countyName(me.county) + '・' : ''}這週出力 ${Math.round(me.pulls)}`, 540, 900);
  x.font = `800 40px ${sans}`;
  x.fillText(`本週贏的回合　${T.a.name} ${S.score.a} : ${S.score.b} ${T.b.name}`, 540, 985);
  x.font = `500 34px ${sans}`;
  const lead = S.score[me.side] - S.score[me.side === 'a' ? 'b' : 'a'];
  x.fillText(lead > 0 ? `${t.team}暫時領先，${o.team}快來拉回去。` : lead < 0 ? `${t.team}落後中，拜託來幫忙拉一下。` : '兩邊打平，現在拉的每一下都算數。', 540, 1060);
  x.font = `500 30px ${sans}`; x.fillStyle = '#7a6a5c';
  x.fillText('每 10 分鐘一回合・每週一換新題目', 540, 1180);
  x.fillText('你站哪邊？sasa-games.web.app/mini/tug', 540, 1240);
  return c;
}
let cardBlob = null, shareUi = null;
const shareText = () => {
  const t = T[me.side] || T.a, o = T[me.side === 'a' ? 'b' : 'a'];
  if (noRival()) return `${T.ask}我是${t.team}，${o.team}到現在還沒有人敢來拉。你站哪邊？`;
  return `我是${t.team}，這週出力 ${Math.round(me.pulls)}。${T.ask}你站哪邊？`;
};
function openCard() {
  if (!T) return;
  if (!me.side) { openJoin(); return; }
  const c = makeCard(); $('c-img').src = c.toDataURL('image/png');
  cardBlob = null; c.toBlob((b) => { cardBlob = b; }, 'image/png');
  // 分享按鈕組（上一版的頁面沒有 #share：補一個，蓋掉舊的兩顆按鈕）
  let box = $('share');
  if (!box) {
    box = document.createElement('div'); box.id = 'share';
    $('c-img').after(box);
    for (const id of ['btn-share', 'btn-save']) $opt(id, (el) => { el.style.display = 'none'; });
  }
  if (!shareUi) shareUi = mountShare(box, { game: 'tug', text: shareText, url: shareUrl, blob: () => cardBlob, img: $('c-img'), fileName: 'tug.png', saveName: '拔河戰報.png' });
  else shareUi.update();
  $('sh-card').hidden = false;
}
$('btn-card').onclick = openCard;
$opt('btn-rescue', (el) => { el.onclick = openCard; });

// ───────── 上週冠軍 ─────────
// 上週的題目用「7 天前」的 weekKey 查 topics.json，結果讀 mini/tug/w<上週>/r
async function showChamp() {
  if (MOCK) return;
  try {
    const lastKey = weekKey(new Date(serverNow() + 8 * 3600e3 - 7 * 864e5));
    const t = TOPICS[lastKey] || TOPICS.default;
    // 上週的結果不會再變：算過一次就記在手機上，不用每次開頁面都把上週一千回合重抓一次（省流量）
    const ck = `sasa-tug-champ-w${epochWeek() - 1}`;
    let res = null;
    try { res = JSON.parse(localStorage.getItem(ck) || 'null'); } catch { /* 無痕模式 */ }
    if (!res) {
      res = lastWeekResult((await readPath(`mini/tug/w${epochWeek() - 1}/r`)) || {});
      if (res && roundIndex() > 0) { try { localStorage.setItem(ck, JSON.stringify(res)); } catch { /* 無痕模式 */ } } // 週一頭 10 分鐘先不記，最後一回合可能還有力在路上
    }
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
  try { await loadTopic(); } catch {
    $('me-line').textContent = '題目讀不到，請檢查網路後重新整理。';
    return;
  }
  resize();
  for (const s of ['a', 'b']) for (const f of ['laugh', 'sad', 'stand']) loadImg(`${T[s].cap}_${f}`);
  mountSupport($('support'));
  // 沒力的時候導去玩一件小檢定（兩件隨機挑一件），玩完剛好回滿
  $opt('btn-mini', (el) => { const [href, name] = Math.random() < 0.5 ? ['../laundry/', '收衣服'] : ['../raincoat/', '穿雨衣']; el.href = href; el.textContent = `先玩${name}檢定`; });
  if (!MOCK) coarseClock();
  showChamp();
  ensureRhythm(); paintMe(); paintWeather(); setInterval(paintWeather, 15000);
  requestAnimationFrame(frame);
  await syncAll(); await syncRecent();
  if (!me.side) openJoin();
  setTimeout(syncLoop, MOCK ? 1000 : 3000);
})();
