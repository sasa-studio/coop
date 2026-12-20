// 沙沙世紀大拔河：畫面與連線
// 資料（Firebase sasa-games，規則見 firebase/database.rules.json 的 mini/tug）：
//   mini/tug/<週>/r/<回合 0000～1007>/a|b   這回合兩隊各拉了幾下（只能往上加，一次最多 60）
//   mini/tug/<週>/c/<縣市>/a|b             本週各縣市替兩隊拉了幾下
// 網址加 ?mock 用假資料（自動測試、離線看畫面），會模擬兩隊其他玩家一起拉。
import { Ease, Spring } from '../../js/feel.js';
import { COUNTIES, countyName, myCounty, setMyCounty, weekKey, increment, readPath, logPlay } from '../rally.js';
import { roundIndex, roundKey, roundLeft, ropePos, comeback, weatherNow, weatherMult, tally, TapMeter, MAX_PER_SEND } from './tug_core.js';

const $ = (id) => document.getElementById(id);
const MOCK = new URLSearchParams(location.search).has('mock');
const WEEK = weekKey();
const LS = `sasa-tug-${WEEK}`;

// ───────── 題目 ─────────
let T = null;
async function loadTopic() {
  const j = await (await fetch('topics.json?v=20261220a')).json();
  T = j[WEEK] || j.default;
  $('t-title').textContent = T.title;
  document.documentElement.style.setProperty('--a', T.a.color);
  document.documentElement.style.setProperty('--b', T.b.color);
}

// ───────── 自己的狀態（只存在這支手機） ─────────
const me = Object.assign({ side: '', county: myCounty(), pulls: 0 }, (() => { try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch { return {}; } })());
const saveMe = () => { try { localStorage.setItem(LS, JSON.stringify(me)); } catch { /* 無痕模式 */ } };

// ───────── 後端（真的或假的） ─────────
const mock = { r: {}, c: {} };
const api = MOCK ? {
  async add(round, side, county, n) {
    const r = (mock.r[round] ||= { a: 0, b: 0 }); r[side] += n;
    if (county) { const c = (mock.c[county] ||= { a: 0, b: 0 }); c[side] += n; }
  },
  async rounds() { return JSON.parse(JSON.stringify(mock.r)); },
  async recent(from) { const o = {}; for (const [k, v] of Object.entries(mock.r)) if (k >= from) o[k] = { ...v }; return o; },
  async counties() { return JSON.parse(JSON.stringify(mock.c)); },
} : {
  async add(round, side, county, n) {
    await increment(`mini/tug/${WEEK}/r/${round}/${side}`, n);
    if (county) await increment(`mini/tug/${WEEK}/c/${county}/${side}`, n).catch(() => null);
  },
  async rounds() { return (await readPath(`mini/tug/${WEEK}/r`)) || {}; },
  async recent(from) { return (await readPath(`mini/tug/${WEEK}/r`, `orderBy=%22$key%22&startAt=%22${from}%22`)) || {}; },
  async counties() { return (await readPath(`mini/tug/${WEEK}/c`)) || {}; },
};
if (MOCK) {
  // 假裝全台有人在拉：兩隊輪流有一波人潮
  setInterval(() => {
    const k = roundKey(roundIndex()), t = Date.now() / 1000;
    api.add(k, 'a', COUNTIES[Math.floor(Math.random() * 11) + 11][0], Math.round(6 + 5 * Math.sin(t / 7)));
    api.add(k, 'b', COUNTIES[Math.floor(Math.random() * 11)][0], Math.round(6 + 5 * Math.cos(t / 9)));
  }, 1000);
  // 過去幾回合也給一點資料，比分才不會是 0:0
  const now = roundIndex();
  for (let i = Math.max(0, now - 30); i < now; i++) mock.r[roundKey(i)] = { a: 50 + Math.floor(Math.random() * 60), b: 50 + Math.floor(Math.random() * 60) };
}

// ───────── 遊戲狀態 ─────────
const S = {
  round: roundIndex(), all: {}, cur: { a: 0, b: 0 }, prev: { a: 0, b: 0 },
  pos: new Spring(0, 60, 11), pending: 0, sending: false, online: true,
  jerkA: new Spring(0, 520, 12), jerkB: new Spring(0, 520, 12), score: { a: 0, b: 0 }, lastSync: 0,
  floats: [],
};
window.__tug = S;
const meter = new TapMeter();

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
    if (me.side) S.cur[me.side] += S.pending; // 還沒送出的也算進自己畫面
    S.online = true;
  } catch { S.online = false; }
  S.lastSync = performance.now();
  paintNet();
}
async function flush() {
  if (S.sending || S.pending < 1) return;
  const n = Math.min(MAX_PER_SEND, Math.floor(S.pending));
  S.sending = true;
  try {
    await api.add(roundKey(roundIndex()), me.side, me.county, n);
    S.pending -= n; S.online = true;
  } catch { S.online = false; }
  S.sending = false; paintNet();
}
setInterval(flush, 2000);
setInterval(syncRecent, MOCK ? 1000 : 3000);

// ───────── 拉 ─────────
function pull() {
  if (!me.side) { openJoin(); return; }
  const now = performance.now();
  if (!meter.tap(now)) return;
  const ev = weatherNow();
  const mult = comeback(me.side, ropePos(S.cur, S.prev)) * weatherMult(me.side, ev);
  S.pending += mult;
  S.cur[me.side] += mult; // 先在自己畫面上動，等同步再校正
  me.pulls++; saveMe();
  (me.side === 'a' ? S.jerkA : S.jerkB).kick(me.side === 'a' ? -60 : 60);
  S.floats.push({ side: me.side, t: 0, x: (Math.random() - 0.5) * 40, mult });
  try { navigator.vibrate && navigator.vibrate(8); } catch { /* 不支援 */ }
  paintMe();
  const b = $('btn-pull'); b.classList.add('hit'); setTimeout(() => b.classList.remove('hit'), 70);
}
$('btn-pull').addEventListener('pointerdown', (e) => { e.preventDefault(); pull(); });
addEventListener('keydown', (e) => { if (e.code === 'Space' && !e.repeat) { e.preventDefault(); pull(); } });

// ───────── 文字區 ─────────
function paintScore() { $('s-a').textContent = S.score.a; $('s-b').textContent = S.score.b; }
function paintMe() {
  if (!me.side) { $('me-line').textContent = '先選一邊再開始拉'; return; }
  const t = T[me.side];
  $('me-line').textContent = `你是${t.team}${me.county ? `（${countyName(me.county)}）` : ''}・這週拉了 ${me.pulls} 下`;
  $('btn-pull').style.background = t.color;
  $('btn-pull').textContent = `拉！${t.name}`;
}
function paintNet() {
  $('net').textContent = S.online ? '' : '天氣台暫時連不上，你拉的先記在手機上，恢復後自動送出。';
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
  $('r-left').textContent = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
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
}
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
  x.fillText(`${me.county ? countyName(me.county) + '・' : ''}這週拉了 ${me.pulls} 下`, 540, 840);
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
  const text = `我是${t.team}，這週拉了 ${me.pulls} 下。${T.ask}你站哪邊？`;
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

// ───────── 開始 ─────────
(async () => {
  await loadTopic();
  resize();
  for (const s of ['a', 'b']) for (const f of ['laugh', 'sad', 'stand']) loadImg(`${T[s].cap}_${f}`);
  paintMe(); paintWeather(); setInterval(paintWeather, 15000);
  await syncAll(); await syncRecent();
  if (!me.side) openJoin();
  requestAnimationFrame(frame);
})();
