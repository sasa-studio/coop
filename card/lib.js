// 電子賀卡共用：版型與場合資料、卡片內容編碼、賀卡碼檢查。
// 卡片內容整包放在網址 # 後面（瀏覽器不會把 # 後面送到伺服器），所以心裡話不會上傳、我們也看不到。
// 這支檔案同時給製作頁、看卡頁、node 測試用（不碰 DOM）。

export const PRICE = 49;          // 精選互動版型，一張的價格（NT$）
export const CUSTOM_FROM = 1290;  // 客製賀卡起價（NT$）
export const MAX = { to: 16, ti: 20, m: 500, f: 16 };

// 版型：free＝免費、其餘要賀卡碼
export const TEMPLATES = [
  { id: 'letter', name: '拆一封信', free: true, line: '點開封蠟，信紙從信封裡滑出來。' },
  { id: 'fold', name: '對摺卡片', free: true, line: '像實體卡片一樣翻開，裡面是你寫的話。' },
  { id: 'candle', name: '吹蠟燭', free: false, line: '對著手機吹氣（或點火焰），蠟燭全熄才看得到。' },
  { id: 'scratch', name: '刮刮卡', free: false, line: '用手指刮開銀色那層，一字一字露出來。' },
  { id: 'stars', name: '星星連線', free: false, line: '照順序點星星，連成形狀，夜空才會說話。' },
  { id: 'capsule', name: '時光膠囊', free: false, line: '指定日期時間前打不開，到了才能敲開。' },
];
export const tpl = (id) => TEMPLATES.find((t) => t.id === id) || TEMPLATES[0];

// 場合：預設標題＋配色（bg 背景、paper 信紙、ink 字、accent 主色、accent2 副色）
export const OCCASIONS = [
  { id: 'bday', name: '生日', title: '生日快樂', c: { bg: '#f6d9c4', paper: '#fffaf2', ink: '#4a2f24', accent: '#e0674f', accent2: '#f2b84b' } },
  { id: 'xmas', name: '聖誕', title: '聖誕快樂', c: { bg: '#2f4a3c', paper: '#fbf6ec', ink: '#2c3a30', accent: '#c4433a', accent2: '#e7c36a' } },
  { id: 'newyear', name: '新年', title: '新年快樂', c: { bg: '#b8352c', paper: '#fff6e8', ink: '#4a2219', accent: '#d2412f', accent2: '#e9b949' } },
  { id: 'thanks', name: '謝謝你', title: '謝謝你', c: { bg: '#dfe7d3', paper: '#fdfcf6', ink: '#33402c', accent: '#6f9a5a', accent2: '#e2a85b' } },
  { id: 'love', name: '想你／告白', title: '給你的心裡話', c: { bg: '#f3d3d6', paper: '#fffafa', ink: '#4b2a32', accent: '#d65a73', accent2: '#f0a8b4' } },
  { id: 'sorry', name: '對不起', title: '對不起', c: { bg: '#d9dfea', paper: '#fbfcfe', ink: '#2f3747', accent: '#5f7aa8', accent2: '#e6b980' } },
  { id: 'cheer', name: '加油／畢業', title: '你一定可以', c: { bg: '#f4e3b5', paper: '#fffdf4', ink: '#45361c', accent: '#d68a24', accent2: '#5e9bc2' } },
  { id: 'any', name: '其他', title: '寫給你', c: { bg: '#ece3d6', paper: '#fffcf6', ink: '#3b2f27', accent: '#9a6b4f', accent2: '#c9a66b' } },
];
export const occ = (id) => OCCASIONS.find((o) => o.id === id) || OCCASIONS[OCCASIONS.length - 1];

// ---- 卡片內容 <-> 網址 ----
const b64u = {
  enc(bytes) {
    let s = ''; for (const b of bytes) s += String.fromCharCode(b);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  },
  dec(str) {
    const s = atob(String(str).replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(s, (c) => c.charCodeAt(0));
  },
};

// 只留認得的欄位、截長度（看卡頁拿到的是陌生人可改的網址，一律當不可信資料）
export function clean(d) {
  const s = (v, n) => String(v == null ? '' : v).replace(/\r\n?/g, '\n').slice(0, n);
  const out = {
    v: 1,
    t: tpl(d && d.t).id,
    o: occ(d && d.o).id,
    to: s(d && d.to, MAX.to),
    ti: s(d && d.ti, MAX.ti),
    m: s(d && d.m, MAX.m),
    f: s(d && d.f, MAX.f),
  };
  if (out.t === 'candle') out.n = Math.max(1, Math.min(9, parseInt(d && d.n, 10) || 3));
  if (out.t === 'capsule') out.at = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(d && d.at) ? d.at : '';
  if (d && d.k) out.k = s(d.k, 14).toUpperCase();
  return out;
}

export function encode(d) {
  return b64u.enc(new TextEncoder().encode(JSON.stringify(clean(d))));
}
export function decode(str) {
  try { return clean(JSON.parse(new TextDecoder().decode(b64u.dec(str)))); } catch { return null; }
}

// ---- 賀卡碼 CARD-XXXX-YY：YY 是 XXXX 的檢查碼（老闆收款後由 Claude 產生寄出）----
// 跟交換禮物池的 GIFT 碼用不同起始值，兩邊的碼不能互用。
export const A32 = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function checksum(body) {
  let h = 29;
  for (const ch of body) h = (h * 131 + A32.indexOf(ch) * 23 + 7) % 1021;
  return A32[h % 32] + A32[Math.floor(h / 32) % 32];
}
export function validCode(raw) {
  const m = String(raw || '').trim().toUpperCase().match(/^CARD-([A-Z2-9]{4})-([A-Z2-9]{2})$/);
  return !!m && [...m[1]].every((c) => A32.includes(c)) && checksum(m[1]) === m[2];
}
export function makeCode(rand = Math.random) {
  let body = ''; for (let i = 0; i < 4; i++) body += A32[Math.floor(rand() * 32)];
  return `CARD-${body}-${checksum(body)}`;
}
// 這張卡能不能以正式版顯示：免費版型，或付費版型帶有效賀卡碼
export const isPaidOk = (d) => tpl(d.t).free || validCode(d.k);

// 時光膠囊：開啟時間（當地時間）
export function openTime(at) {
  if (!at) return 0;
  const [dt, tm] = at.split('T'); const [y, mo, da] = dt.split('-').map(Number); const [h, mi] = tm.split(':').map(Number);
  return new Date(y, mo - 1, da, h, mi).getTime();
}
