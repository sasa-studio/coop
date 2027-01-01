// 沙沙天氣台 縣市大賽：玩任何一件小檢定，都替自己選的縣市加分；每週一 00:00（台北）重新計分。
// 資料：Firebase sasa-games 的 mini/rally/<週>/<縣市代碼> ＝ 本週總分（只能往上加，一次最多 20 分，規則見 firebase/database.rules.json）。
// 遊玩次數：mini/plays/<作品>/<YYYYMMDD> 每玩一次 +1（只有主控台看得到，給停損判斷用）。
// 進站人數：mini/plays/<頁>v/<YYYYMMDD>，由 visit.js 記（每支裝置每天每頁一次）。網址加過 ?staff=1 的裝置是自己人，進站和遊玩都不記。
import { CLOUD_CONFIG } from '../js/cloud_config.js';

export const COUNTIES = [
  ['klu', '基隆市'], ['tpe', '臺北市'], ['ntpc', '新北市'], ['tyn', '桃園市'], ['hsz', '新竹市'], ['hsq', '新竹縣'],
  ['mia', '苗栗縣'], ['txg', '臺中市'], ['cha', '彰化縣'], ['nan', '南投縣'], ['yun', '雲林縣'], ['cyi', '嘉義市'],
  ['cyq', '嘉義縣'], ['tnn', '臺南市'], ['khh', '高雄市'], ['pif', '屏東縣'], ['ila', '宜蘭縣'], ['hua', '花蓮縣'],
  ['ttt', '臺東縣'], ['peh', '澎湖縣'], ['kin', '金門縣'], ['lie', '連江縣'],
];
export const countyName = (c) => (COUNTIES.find((x) => x[0] === c) || [, ''])[1];
const LS_COUNTY = 'sasa-mini-county';
export const myCounty = () => { try { return localStorage.getItem(LS_COUNTY) || ''; } catch { return ''; } };
export const setMyCounty = (c) => { try { localStorage.setItem(LS_COUNTY, c); } catch { /* 無痕模式 */ } };

// 台北時間的「週」：以週一為一週開始，編號＝當年第幾個週一起算（簡單、全台一致即可）
function taipeiNow() { return new Date(Date.now() + 8 * 3600e3); }
export function weekKey(d = taipeiNow()) {
  const day = (d.getUTCDay() + 6) % 7; // 週一＝0
  const mon = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day));
  const y = mon.getUTCFullYear();
  const jan1 = new Date(Date.UTC(y, 0, 1));
  const n = Math.floor((mon - jan1) / 864e5 / 7) + 1;
  return `${y}w${String(n).padStart(2, '0')}`;
}
export function dayKey(d = taipeiNow()) {
  return d.toISOString().slice(0, 10).replace(/-/g, '');
}
// 這次玩的分數換成縣市積分：基本 5 分＋表現最多 10 分
export const rallyPoints = (score) => 5 + Math.max(0, Math.min(10, Math.round(score / 10)));

const LS_AUTH = 'sasa-order-auth'; // 跟下單頁共用同一個匿名身分
// 身分證明一小時有效；拿到後記在記憶體 50 分鐘，不用每次寫入都去換一張（拔河每 2 秒寫一次）
let cached = null; // { tok, uid, exp }
let pending = null; // 正在換身分證明的那一次請求
const uidOf = (tok) => { try { return JSON.parse(atob(tok.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).user_id || ''; } catch { return ''; } };
// 幾個地方幾乎同時要身分證明時（一進站就記進站人數，手快的人馬上又按開始），共用同一次請求，不然第一次來的人會被開兩個匿名帳號
function token(cfg = CLOUD_CONFIG) {
  if (cached && Date.now() < cached.exp) return Promise.resolve(cached.tok);
  if (pending) return pending;
  const p = freshToken(cfg).then((tok) => {
    cached = { tok, uid: uidOf(tok), exp: Date.now() + 50 * 60e3 };
    return tok;
  });
  const done = () => { if (pending === p) pending = null; };
  p.then(done, done);
  pending = p;
  return p;
}
// 這支手機的匿名玩家編號（規則用它限制每人寫入速度）
export async function myUid() { await token(); return cached.uid; }
async function freshToken(cfg) {
  const key = encodeURIComponent(cfg.apiKey);
  try {
    const saved = JSON.parse(localStorage.getItem(LS_AUTH) || 'null');
    if (saved && saved.rt) {
      const r = await fetch('https://securetoken.googleapis.com/v1/token?key=' + key, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(saved.rt) });
      if (r.ok) { const j = await r.json(); localStorage.setItem(LS_AUTH, JSON.stringify({ rt: j.refresh_token })); return j.id_token; }
    }
  } catch { /* 改走新匿名身分 */ }
  const r = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=' + key, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"returnSecureToken":true}' });
  if (!r.ok) throw new Error('auth ' + r.status);
  const j = await r.json(); try { localStorage.setItem(LS_AUTH, JSON.stringify({ rt: j.refreshToken })); } catch { /* 無痕 */ }
  return j.idToken;
}
const base = () => CLOUD_CONFIG.databaseURL.replace(/\/$/, '');
export async function increment(path, n) {
  const tok = await token();
  const r = await fetch(`${base()}/${path}.json?auth=${encodeURIComponent(tok)}`, {
    keepalive: true,   // 點了連結馬上換頁，這一筆也送得完
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ '.sv': { increment: n } }),
  });
  if (!r.ok) throw new Error('save ' + r.status);
  return r.json();
}
// 一次改好幾個格子（全部成功或全部失敗），body 的 key 是相對路徑，例如 { 'r/0001/a': { '.sv': { increment: 3 } } }
export async function patch(path, body) {
  const tok = await token();
  const r = await fetch(`${base()}/${path}.json?auth=${encodeURIComponent(tok)}`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  if (r.status === 401 && cached) cached = null; // 可能是身分過期，下次重拿
  if (!r.ok) throw Object.assign(new Error('save ' + r.status), { status: r.status });
  return r.json();
}

// 自己人（網址加過 ?staff=1 的裝置，見 visit.js）：計數不算他們，主控台的數字才是外面來的人
const isStaff = () => { try { return localStorage.getItem('sasa-mini-staff') === '1'; } catch { return false; } };
// 記一次遊玩（失敗不影響遊戲；回傳記完後的次數，沒記到回傳 null）
export function logPlay(game) { return isStaff() ? Promise.resolve(null) : increment(`mini/plays/${game}/${dayKey()}`, 1).catch(() => null); }
// 替縣市加分，回傳加完後的總分
export function addRally(county, pts) { return increment(`mini/rally/${weekKey()}/${county}`, pts); }
// 本週排行：[{c, name, s}] 由高到低，22 縣市都列（0 分也列）
export async function board() {
  const r = await fetch(`${base()}/mini/rally/${weekKey()}.json`);
  const d = (r.ok && (await r.json())) || {};
  return COUNTIES.map(([c, name]) => ({ c, name, s: Number(d[c]) || 0 })).sort((a, b) => b.s - a.s);
}
// 讀任一公開路徑（mini/rally、mini/tug 可讀）；query 例如 'orderBy="$key"&startAt="0003"'
export async function readPath(path, query = '') {
  const r = await fetch(`${base()}/${path}.json${query ? '?' + query : ''}`);
  if (!r.ok) throw new Error('read ' + r.status);
  return r.json();
}
