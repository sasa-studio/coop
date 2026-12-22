// 大拔河週戰報：讀上週（或 ?w=週編號）的回合與縣市資料，畫一張 1080×1350 戰報卡，給社群貼文用。
// ?mock 用假資料（自動測試）。
import { COUNTIES, countyName, weekKey, readPath } from '../rally.js';
import { epochWeek, lastWeekResult } from './tug_core.js';

const $ = (id) => document.getElementById(id);
const q = new URLSearchParams(location.search);
const MOCK = q.has('mock');
const W = Number(q.get('w')) || epochWeek() - 1;
// 這個週編號的週一（台北）→ 用 weekKey 找題目
const monday = new Date((W * 7 + 4) * 864e5); // 台北時間的週一 00:00（以 UTC 欄位表示）
const TKEY = weekKey(monday);
const INK = '#3b2a20';
const sans = '"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif';
const serif = '"Noto Serif TC","Songti TC","PMingLiU",serif';
const load = (n) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = `../art/${n}.webp`; });

async function data() {
  if (MOCK) {
    const r = {}, c = {};
    for (let i = 0; i < 1008; i += 3) r[String(i).padStart(4, '0')] = { a: 40 + (i % 7) * 9, b: 38 + (i % 5) * 11 };
    COUNTIES.forEach(([k], i) => { c[k] = { a: 100 + ((i * 37) % 300), b: 120 + ((i * 53) % 280) }; });
    return { r, c };
  }
  const [r, c] = await Promise.all([readPath(`mini/tug/w${W}/r`), readPath(`mini/tug/w${W}/c`)]);
  return { r: r || {}, c: c || {} };
}

function draw(T, res, c, imgs, next) {
  const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1350;
  const x = cv.getContext('2d');
  x.fillStyle = '#f6efe3'; x.fillRect(0, 0, 1080, 1350);
  x.lineWidth = 8; x.strokeStyle = INK; x.strokeRect(40, 40, 1000, 1270);
  x.textAlign = 'center'; x.fillStyle = '#e8743b'; x.font = `800 32px ${sans}`;
  x.fillText(`沙沙世紀大拔河・${monday.getUTCMonth() + 1}/${monday.getUTCDate()} 那週的戰報`, 540, 120);
  x.fillStyle = INK; x.font = `900 80px ${serif}`; x.fillText(T.title, 540, 225);
  x.font = `500 32px ${sans}`; x.fillText(T.ask, 540, 280);
  // 冠軍
  const w = res.winner, l = w === 'a' ? 'b' : 'a';
  if (w) {
    x.fillStyle = T[w].color; x.fillRect(140, 320, 800, 130); x.strokeStyle = INK; x.lineWidth = 5; x.strokeRect(140, 320, 800, 130);
    x.fillStyle = '#fff'; x.font = `900 66px ${sans}`; x.fillText(`${T[w].team}拿下冠軍`, 540, 408);
  } else {
    x.font = `900 66px ${sans}`; x.fillText('兩派打成平手', 540, 408);
  }
  // 兩位隊長，下面寫派別，比分放在兩位中間下方
  if (imgs.a) x.drawImage(imgs.a, 150, 470, 260, 260);
  if (imgs.b) x.drawImage(imgs.b, 670, 470, 260, 260);
  x.font = `800 36px ${sans}`;
  x.fillStyle = T.a.color; x.fillText(T.a.team, 280, 770);
  x.fillStyle = T.b.color; x.fillText(T.b.team, 800, 770);
  x.fillStyle = INK; x.font = `900 110px ${sans}`; x.fillText(`${res.a} : ${res.b}`, 540, 880);
  x.font = `700 28px ${sans}`; x.fillText('這週贏的回合（每 10 分鐘一回合）', 540, 925);
  // 各派最挺的縣市（至少有一點人拉，按比例）
  const rows = COUNTIES.map(([k]) => ({ k, a: c[k]?.a || 0, b: c[k]?.b || 0 })).filter((r) => r.a + r.b >= 30);
  const top = (s) => rows.map((r) => ({ k: r.k, p: r[s] / (r.a + r.b) })).sort((p, q2) => q2.p - p.p).slice(0, 3);
  x.fillStyle = INK; x.font = `700 30px ${sans}`;
  x.fillText('最挺的縣市', 540, 1000);
  x.font = `500 30px ${sans}`;
  top('a').forEach((r, i) => x.fillText(`${countyName(r.k)} ${Math.round(r.p * 100)}%`, 280, 1050 + i * 44));
  top('b').forEach((r, i) => x.fillText(`${countyName(r.k)} ${Math.round(r.p * 100)}%`, 800, 1050 + i * 44));
  x.fillStyle = '#7a6a5c'; x.font = `600 32px ${sans}`;
  x.fillText(next ? `這週題目：${next.title}，你站哪邊？` : '這週有新題目，你站哪邊？', 540, 1215);
  x.font = `500 28px ${sans}`; x.fillText('sasa-games.web.app/mini/tug', 540, 1265);
  return cv;
}

(async () => {
  try {
    const topics = await (await fetch('topics.json?v=20261222a')).json();
    const T = topics[TKEY] || topics.default;
    const next = topics[weekKey(new Date(monday.getTime() + 7 * 864e5))] || null;
    const { r, c } = await data();
    const res = lastWeekResult(r);
    if (!res) { $('msg').textContent = '那一週還沒有人拉繩子，沒有戰報。'; return; }
    const w = res.winner;
    const imgs = { a: await load(`${T.a.cap}_${w === 'a' ? 'laugh' : w === 'b' ? 'sad' : 'stand'}`), b: await load(`${T.b.cap}_${w === 'b' ? 'laugh' : w === 'a' ? 'sad' : 'stand'}`) };
    await document.fonts.ready;
    const cv = draw(T, res, c, imgs, next);
    $('card').src = cv.toDataURL('image/png'); $('card').hidden = false;
    $('msg').textContent = w ? `${T.title}：${T[w].team}贏了 ${Math.max(res.a, res.b)} 回合。` : `${T.title}：兩派平手。`;
    const dl = $('btn-dl'); dl.hidden = false;
    dl.onclick = () => { const a = document.createElement('a'); a.href = $('card').src; a.download = `拔河戰報_${TKEY}.png`; a.click(); };
  } catch { $('msg').textContent = '天氣台暫時連不上，晚點再看。'; }
})();
