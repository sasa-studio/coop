// 開冷門：規則與題庫（純計算，不碰畫面；瀏覽器和 node 測試共用）
// 題庫格式（data/bank-*.txt）：
//   # 代號 | 題目 | 小字說明 | strip=族            ← strip：答案少打最後這幾個字也算對
//   1 答案=別名=別名 答案 …                       ← 1 最多人想到（熱門）… 5 幾乎沒人想到（冷門）
//   - 錯的答案=別名 : 為什麼不算                  ← 常有人答錯的，直接告訴他原因
// 從整套資料挑出來的題目寫在 data/derived.txt（from=資料集、re=規則、only=名單），資料集在 data/sets.txt。

export const EPOCH = '2026-12-28';   // 第 1 天（台北時間）
export const DOORS = 5;
export const TIME = 30;              // 每扇門幾秒
export const RETRY_TIME = 15;        // 再推一次幾秒
// 五種冷熱：分數、門後有幾個人、說法
export const TIERS = [
  null,
  { score: 5, people: 11, name: '大馬路', line: '門一開，全部的人都在裡面。' },
  { score: 25, people: 6, name: '巷口', line: '一打開就有人跟你打招呼。' },
  { score: 50, people: 3, name: '巷子內', line: '裡面坐了幾個內行的。' },
  { score: 80, people: 1, name: '弄底', line: '只有一個人，他也嚇一跳。' },
  { score: 100, people: 0, name: '冷門', line: '沒有人。冷氣還開著。' },
];
export const GRADES = [
  { min: 450, name: '冷門界的里長', say: '你講的東西，要先解釋別人才聽得懂。' },
  { min: 350, name: '弄底老住戶', say: '外送員每次都要打電話問你在哪。' },
  { min: 250, name: '巷子內的', say: '有在研究喔，內行的。' },
  { min: 150, name: '巷口鄰居', say: '離大馬路不遠，倒垃圾很方便。' },
  { min: 60, name: '大馬路第一排', say: '你想到的，大家也剛好想到。' },
  { min: 0, name: '還在找門牌', say: '沒關係，門都還在，明天再來敲。' },
];
// 手寫題庫的檔名。加新檔只改這裡，網頁和測試都讀它
export const BANKS = ['bank-1.txt', 'bank-2.txt', 'bank-3.txt', 'bank-4.txt', 'bank-5.txt', 'bank-6.txt', 'bank-7.txt'];
// 第 15 天起每五天一個檔，只載入當天要用的；排程用完要重新洗牌才全部載入
export const banksFor = (n, scheduled) => (n > scheduled ? BANKS : n <= 14 ? BANKS.slice(0, 3) : [BANKS[3 + Math.floor((n - 15) / 5)]]);

// ---- 要買才打得開的題目包：內容用 AES-GCM 加密，鑰匙在買家的連結裡（?pack=代號&k=鑰匙），不進 repo ----
const b64 = { enc: (u) => btoa(Array.from(u, (c) => String.fromCharCode(c)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), dec: (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)) };
const aes = (k, use) => crypto.subtle.importKey('raw', b64.dec(k), 'AES-GCM', false, [use]);
export const newKey = () => b64.enc(crypto.getRandomValues(new Uint8Array(16)));
export async function lockPack(obj, k) {
  const iv = crypto.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aes(k, 'encrypt'), new TextEncoder().encode(JSON.stringify(obj))));
  const all = new Uint8Array(12 + ct.length); all.set(iv); all.set(ct, 12); return b64.enc(all);
}
export async function openPack(lock, k) {   // 鑰匙不對會丟錯
  const u = b64.dec(lock);
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12) }, await aes(k, 'decrypt'), u.slice(12))));
}

export const gradeOf = (score) => GRADES.find((g) => score >= g.min);

// ---- 文字正規化：全形轉半形、臺→台、去空白與標點、英文小寫 ----
export function norm(s) {
  return String(s == null ? '' : s).normalize('NFKC').toLowerCase()
    .replace(/臺/g, '台').replace(/峯/g, '峰').replace(/裏/g, '裡').replace(/麪/g, '麵').replace(/菸/g, '煙')
    .replace(/[\s·・‧.,，。、!！?？~～「」『』()（）\-_'"]/g, '');
}

function parseHead(line) {
  const [id, q, note = '', opt = ''] = line.replace(/^#\s*/, '').split('|').map((x) => x.trim());
  const o = { id, q, note, strip: [] };
  for (const kv of opt.split(';')) {
    const i = kv.indexOf('='); if (i < 0) continue;
    const k = kv.slice(0, i).trim(), v = kv.slice(i + 1).trim();
    if (k === 'strip') o.strip = v.split(','); else o[k] = v;
  }
  return o;
}
const words = (s) => s.trim().split(/\s+/).filter(Boolean).map((w) => w.split('=').filter(Boolean));

export function parseBank(text) {
  const out = []; let cur = null;
  for (const raw of text.split('\n')) {
    const line = raw.trim(); if (!line) continue;
    if (line[0] === '#') { cur = { ...parseHead(line), items: [], wrong: [] }; out.push(cur); continue; }
    const m = line.match(/^([1-5])\s+(.*)$/);
    if (m) { for (const names of words(m[2])) cur.items.push({ t: +m[1], names }); continue; }
    if (line[0] === '-') {
      const [a, why] = line.slice(1).split(' : ');
      cur.wrong.push({ names: a.trim().split('=').map((x) => x.trim()), why: why.trim() });
      continue;
    }
    throw new Error('題庫看不懂這行：' + line);
  }
  return out;
}

// 資料集：{ countries: [{t,names}], 'towns:台南市': [...], towns: [...] }
export function parseSets(text) {
  const sets = {}; let name = '';
  for (const raw of text.split('\n')) {
    const line = raw.trim(); if (!line) continue;
    if (line[0] === '#') { name = line.slice(1).trim(); sets[name] = []; continue; }
    if (name === 'towns') {
      const [county, ...rest] = line.split(/\s+/);
      let t = 0; const list = [];
      for (const w of rest) { if (/^[1-5]$/.test(w)) { t = +w; continue; } list.push({ t, names: [w, ...(w.length > 2 ? [w.slice(0, -1)] : [])] }); }
      sets['towns:' + county] = list;
      for (const it of list) {
        const old = sets.towns.find((x) => x.names[0] === it.names[0]); // 大安區、中山區好幾個縣市都有：算最多人想到的那個
        if (!old) sets.towns.push({ ...it }); else old.t = Math.min(old.t, it.t);
      }
      continue;
    }
    const m = line.match(/^([1-5])\s+(.*)$/);
    for (const names of words(m[2])) sets[name].push({ t: +m[1], names });
  }
  return sets;
}

export function derive(text, sets) {
  return text.split('\n').filter((l) => l.trim().startsWith('#')).map((l) => {
    const d = { ...parseHead(l), items: [], wrong: [] };
    let src = sets[d.from]; if (!src) throw new Error('沒有這個資料集：' + d.from);
    if (d.only) { const ok = new Set(d.only.split(' ')); src = src.filter((x) => ok.has(x.names[0])); }
    if (d.re) {
      const re = new RegExp(d.re, 'u');
      const town = d.from.startsWith('towns');
      // 只留名字本身符合條件的寫法（澳洲＝澳大利亞，題目要「亞」就顯示澳大利亞）
      src = src.map((x) => (town ? (re.test(x.names[0]) ? x : null) : { t: x.t, names: x.names.filter((n) => re.test(n)) }))
        .filter((x) => x && x.names.length);
    }
    const low = Math.min(...src.map((x) => x.t));
    const short = new Set();   // 台中東勢區、雲林東勢鄉：只打「東勢」算比較多人想到的那個
    d.items = [...src].sort((a, b) => a.t - b.t).map((x) => ({ t: x.t - low + 1, names: x.names.filter((n) => !short.has(n) && short.add(n)) }));
    if (d.from === 'japan') d.items = d.items.map((x) => ({ t: x.t, names: [...x.names, x.names[0] + '縣'] }));
    return d;
  });
}

// 建查詢表：同一個寫法只認第一次出現的（數字小的優先）
export function index(door) {
  if (door.map) return door;
  const map = new Map();
  const add = (k, v) => { const n = norm(k); if (n && !map.has(n)) map.set(n, v); };
  for (const it of door.items) for (const n of it.names) add(n, it);
  for (const it of door.items) for (const n of it.names) for (const s of door.strip) {
    if (n.endsWith(s)) { if (n.length - s.length >= 1) add(n.slice(0, -s.length), it); } else add(n + s, it);
  }
  door.wrongMap = new Map();
  for (const w of door.wrong) for (const n of w.names) door.wrongMap.set(norm(n), w.why);
  door.map = map;
  return door;
}

// 判斷一個答案。回傳 { ok:item } / { wrong:原因 } / { near:item }（很像某個答案，問玩家是不是）/ { none:true }
export function judge(door, text) {
  index(door);
  const n = norm(text);
  if (!n) return { empty: true };
  if (door.map.has(n)) return { ok: door.map.get(n) };
  if (door.wrongMap.has(n)) return { wrong: door.wrongMap.get(n) };
  let best = null, bs = 0;
  for (const [k, it] of door.map) {
    let s = 0;
    if (k.length >= 2 && n.includes(k)) s = k.length / n.length;                 // 「炸杏鮑菇」裡面有「杏鮑菇」
    else if (n.length >= 2 && k.includes(n)) s = (n.length / k.length) * 0.95;   // 只打了一部分
    else if (n.length >= 3 && Math.abs(n.length - k.length) <= 1 && dist(n, k) === 1) s = 0.75; // 差一個字
    if (s > bs) { bs = s; best = it; }
  }
  return bs >= 0.5 ? { near: best } : { none: true };
}
function dist(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  }
  return d[a.length][b.length];
}

// ---- 日期 ----
const DAY = 864e5;
export const today = (now = Date.now()) => new Date(now + 8 * 36e5).toISOString().slice(0, 10);
export const dayNo = (date) => Math.floor((Date.parse(date) - Date.parse(EPOCH)) / DAY) + 1;
export const dateOf = (n) => new Date(Date.parse(EPOCH) + (n - 1) * DAY).toISOString().slice(0, 10);
export const msToMidnight = (now = Date.now()) => DAY - ((now + 8 * 36e5) % DAY);

// 第 n 天的五題。排好的日子照表；表用完了就把全部題目依固定亂數重排（大家同一天還是同一組）。
export function doorsOfDay(n, days, bank) {
  const byId = new Map(bank.map((d) => [d.id, d]));
  if (n >= 1 && n <= days.length) return days[n - 1].map((id) => byId.get(id));
  const k = Math.max(0, n - days.length - 1);
  const per = Math.floor(bank.length / DOORS);
  const list = bank.map((d) => d.id).sort();
  let s = 7919 * (Math.floor(k / per) + 1);
  const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return list.slice((k % per) * DOORS, (k % per) * DOORS + DOORS).map((id) => byId.get(id));
}

// ---- 一局 ----
// results[i] = { t: 0～5（0＝沒推開）, name, tried:[沒收到的答案], retry: 有沒有賭 }
export const scoreOf = (results) => results.reduce((a, r) => a + (r.t ? TIERS[r.t].score : 0), 0);
export const MARK = ['⬛', '🟥', '🟧', '🟨', '🟦', '🧊'];
export const marks = (results) => results.map((r) => MARK[r.t]).join('');
export function shareText(n, results, title = '開冷門') {
  return `${title} 第 ${n} 天\n我住在冷門街 ${scoreOf(results)} 號（${gradeOf(scoreOf(results)).name}）\n${marks(results)}`;
}
