// 訂單／詢價直接送進 Firebase（sasa-games）的 orders/<匿名uid>/<訂單編號>，不用打開 email App。
// 規則（firebase/database.rules.json）：只能新增自己的訂單、不能讀、不能改、欄位有長度限制。
// 工作室在 Firebase 主控台「Realtime Database → 資料 → orders」看訂單。
import { CLOUD_CONFIG } from './cloud_config.js';

const LS = 'sasa-order-auth';
async function anonToken(cfg) {
  const key = encodeURIComponent(cfg.apiKey);
  try {
    const saved = JSON.parse(localStorage.getItem(LS) || 'null');
    if (saved && saved.rt) {
      const r = await fetch('https://securetoken.googleapis.com/v1/token?key=' + key, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(saved.rt) });
      if (r.ok) { const j = await r.json(); localStorage.setItem(LS, JSON.stringify({ rt: j.refresh_token })); return { tok: j.id_token, uid: j.user_id }; }
    }
  } catch (e) { /* 改走新匿名身分 */ }
  const r = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=' + key, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"returnSecureToken":true}' });
  if (!r.ok) throw new Error('auth ' + r.status);
  const j = await r.json(); try { localStorage.setItem(LS, JSON.stringify({ rt: j.refreshToken })); } catch (e) { /* 無痕模式 */ }
  return { tok: j.idToken, uid: j.localId };
}

// 欄位只收字串、截長度，跟規則一致
export const ORDER_FIELDS = { src: 10, plan: 40, shop: 30, sub: 30, store: 20, accent: 10, name: 30, email: 100, note: 600 };
export function cleanOrder(o) {
  const out = {};
  for (const [k, n] of Object.entries(ORDER_FIELDS)) out[k] = String(o[k] == null ? '' : o[k]).trim().slice(0, n);
  return out;
}
export const okEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(s).trim());

export async function sendOrder(id, o, cfg = CLOUD_CONFIG) {
  const { tok, uid } = await anonToken(cfg);
  const url = cfg.databaseURL.replace(/\/$/, '') + `/orders/${uid}/${id}.json?auth=` + encodeURIComponent(tok);
  const r = await fetch(url, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...cleanOrder(o), at: { '.sv': 'timestamp' } }) });
  if (!r.ok) throw new Error('save ' + r.status);
  return true;
}
