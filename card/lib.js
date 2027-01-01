// 電子賀卡共用：版型與場合資料、卡片內容編碼、賀卡碼檢查。
// 卡片內容整包放在網址 # 後面（瀏覽器不會把 # 後面送到伺服器），所以心裡話不會上傳、我們也看不到。
// 這支檔案同時給製作頁、看卡頁、node 測試用（不碰 DOM）。

export const PRICE = 150;         // 互動版通行碼一組的價格（NT$，30 張）
export const CUSTOM_FROM = 1290;  // 客製賀卡起價（NT$）
export const MAX = { to: 16, ti: 20, m: 500, f: 16, ch: 300, qq: 40, qa: 20, sh: 30 };

// 版型：free＝免費、其餘要賀卡碼
export const TEMPLATES = [
  { id: 'letter', name: '拆一封信', free: true, line: '點開封蠟，信紙從信封裡滑出來。', nameEn: 'Open a letter', lineEn: 'Tap the wax seal and the letter slides out of the envelope.' },
  { id: 'fold', name: '對摺卡片', free: true, line: '像實體卡片一樣翻開，裡面是你寫的話。', nameEn: 'Folded card', lineEn: 'Opens like a real card, with your words inside.' },
  { id: 'candle', name: '吹蠟燭', free: false, line: '對著手機吹氣（或點火焰），蠟燭全熄才看得到。', nameEn: 'Blow the candles', lineEn: 'Blow at the phone (or tap the flames). The message appears when every candle is out.' },
  { id: 'scratch', name: '刮刮卡', free: false, line: '用手指刮開銀色那層，一字一字露出來。', nameEn: 'Scratch card', lineEn: 'Scratch off the silver layer with a finger to reveal each word.' },
  { id: 'stars', name: '星星連線', free: false, line: '照順序點星星，連成形狀，夜空才會說話。', nameEn: 'Connect the stars', lineEn: 'Tap the stars in order to draw a shape, and the night sky speaks.' },
  { id: 'capsule', name: '時光膠囊', free: false, line: '指定日期時間前打不開，到了才能敲開。', nameEn: 'Time capsule', lineEn: 'Locked until the date you choose, then they get to crack it open.' },
  { id: 'story', name: '限時動態', free: false, line: '像看朋友的限動，一頁一句，點一下換下一頁。', nameEn: 'Stories', lineEn: 'Like a friend’s story: one line per page, tap for the next.' },
  { id: 'ticket', name: '演唱會門票', free: false, line: '撕開門票進場，每段回憶是一首歌。', nameEn: 'Concert ticket', lineEn: 'Tear the ticket to get in. Every memory is a song.' },
  { id: 'delivery', name: '特別快遞', free: false, line: '一疊卡片：吹蠟燭、聊天紀錄、小測驗，最後才是信。', nameEn: 'Special delivery', lineEn: 'A stack of cards: a candle, a chat log, a quiz, and finally the letter.' },
  { id: 'bouquet', name: '一束花', free: false, line: '點花苞一朵一朵開，每朵藏一句話，開滿才綁上緞帶。', nameEn: 'A bouquet', lineEn: 'Tap the buds to bloom one by one. Each flower holds a line; tie the ribbon at the end.' },
];

// 背景動態（所有版型都能選）
export const EFFECTS = [
  { id: 'none', name: '不要', nameEn: 'None' }, { id: 'snow', name: '飄雪', nameEn: 'Snow' }, { id: 'petal', name: '花瓣', nameEn: 'Petals' }, { id: 'heart', name: '愛心泡泡', nameEn: 'Heart bubbles' },
  { id: 'star', name: '星光', nameEn: 'Starlight' }, { id: 'confetti', name: '彩帶雨', nameEn: 'Confetti' }, { id: 'lantern', name: '天燈', nameEn: 'Sky lanterns' },
];
// 角色貼紙（沙沙跟朋友，所有版型都能選）
export const STICKERS = [
  { id: 'none', name: '不要', nameEn: 'None' }, { id: 'sasa_love', name: '沙沙比心', nameEn: 'Sasa heart' }, { id: 'sasa_congrats', name: '沙沙恭喜', nameEn: 'Sasa cheers' }, { id: 'sasa_hi', name: '沙沙揮手', nameEn: 'Sasa waves' },
  { id: 'sasa_wow', name: '沙沙驚喜', nameEn: 'Sasa surprised' }, { id: 'f_hulu', name: '呼嚕', nameEn: 'Hulu' }, { id: 'f_mimi', name: '米米', nameEn: 'Mimi' }, { id: 'f_mianmian', name: '棉棉', nameEn: 'Mianmian' }, { id: 'f_dangdang', name: '噹噹', nameEn: 'Dangdang' }, { id: 'f_guadi', name: '呱滴', nameEn: 'Guadi' },
];
// 訊息分頁：空一行＝下一頁（限時動態、演唱會門票、一束花用）
export const pages = (m) => String(m || '').split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean).slice(0, 10);
// 中英：英文模式（js/i18n.js 的 SasaI18n）用 xxxEn 欄位
export const isEn = () => !!(globalThis.SasaI18n && globalThis.SasaI18n.lang === 'en');
export const L = (o, k) => (isEn() && o[k + 'En']) || o[k];
export const T = (zh, en) => (isEn() ? en : zh);
export const tpl = (id) => TEMPLATES.find((t) => t.id === id) || TEMPLATES[0];

// 場合：預設標題＋配色（bg 背景、paper 信紙、ink 字、accent 主色、accent2 副色）
// 順序照接下來的節日排，換季時只調順序，id 不可以改（舊連結靠 id）
export const OCCASIONS = [
  { id: 'bday', name: '生日', title: '生日快樂', nameEn: "Birthday", titleEn: "Happy Birthday", c: { bg: '#f6d9c4', paper: '#fffaf2', ink: '#4a2f24', accent: '#e0674f', accent2: '#f2b84b' } },
  { id: 'newyear', name: '新年', title: '新年快樂', nameEn: "New Year", titleEn: "Happy New Year", c: { bg: '#b8352c', paper: '#fff6e8', ink: '#4a2219', accent: '#d2412f', accent2: '#e9b949' } },
  { id: 'valentine', name: '情人節', title: '情人節快樂', nameEn: "Valentine's Day", titleEn: "Happy Valentine's Day", c: { bg: '#5a1f2e', paper: '#fff7f5', ink: '#4a1d27', accent: '#d8435f', accent2: '#f5b3a6' } },
  { id: 'love', name: '想你／告白', title: '給你的心裡話', nameEn: "Love / Miss you", titleEn: "From My Heart", c: { bg: '#f3d3d6', paper: '#fffafa', ink: '#4b2a32', accent: '#d65a73', accent2: '#f0a8b4' } },
  { id: 'thanks', name: '謝謝你', title: '謝謝你', nameEn: "Thank you", titleEn: "Thank You", c: { bg: '#dfe7d3', paper: '#fdfcf6', ink: '#33402c', accent: '#6f9a5a', accent2: '#e2a85b' } },
  { id: 'sorry', name: '對不起', title: '對不起', nameEn: "I'm sorry", titleEn: "I'm Sorry", c: { bg: '#d9dfea', paper: '#fbfcfe', ink: '#2f3747', accent: '#5f7aa8', accent2: '#e6b980' } },
  { id: 'cheer', name: '加油／畢業', title: '你一定可以', nameEn: "Cheer / Graduation", titleEn: "You Can Do It", c: { bg: '#f4e3b5', paper: '#fffdf4', ink: '#45361c', accent: '#d68a24', accent2: '#5e9bc2' } },
  { id: 'xmas', name: '聖誕', title: '聖誕快樂', nameEn: "Christmas", titleEn: "Merry Christmas", c: { bg: '#2f4a3c', paper: '#fbf6ec', ink: '#2c3a30', accent: '#c4433a', accent2: '#e7c36a' } },
  { id: 'any', name: '其他', title: '寫給你', nameEn: "Other", titleEn: "For You", c: { bg: '#ece3d6', paper: '#fffcf6', ink: '#3b2f27', accent: '#9a6b4f', accent2: '#c9a66b' } },
];
export const occ = (id) => OCCASIONS.find((o) => o.id === id) || OCCASIONS.find((o) => o.id === 'any');

// ---- 卡片內容 <-> 網址 ----
export const b64u = {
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
  const fx = d && EFFECTS.find((e) => e.id === d.fx); if (fx && fx.id !== 'none') out.fx = fx.id;
  const st = d && STICKERS.find((e) => e.id === d.st); if (st && st.id !== 'none') out.st = st.id;
  if (out.t === 'delivery') {
    if (d.ch) out.ch = s(d.ch, MAX.ch);
    if (d.qq) { out.qq = s(d.qq, MAX.qq); out.qa = [0, 1, 2].map((i) => s((d.qa || [])[i], MAX.qa)); }
  }
  // 祕密內容：只收密文（secret.js 加密），預覽用 sx='preview'
  if (d && typeof d.sx === 'string' && (d.sx === 'preview' || /^[A-Za-z0-9_-]{60,1400}$/.test(d.sx))) { out.sx = d.sx; out.sh = s(d.sh, MAX.sh); }
  // 舊連結（2026-12-22 以前產生的）把通行碼放在 k，照樣認；新連結不放碼，只放互動版標記 p
  if (d && d.k) out.k = s(d.k, 40).toUpperCase();
  if (d && typeof d.p === 'string' && /^[A-Z2-9]{10}$/.test(d.p)) out.p = d.p;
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
// Gumroad 授權碼（買「互動賀卡通行碼」自動寄出）：8 組 4 段的十六進位
export const isGumroadKey = (k) => /^[0-9A-F]{8}-[0-9A-F]{8}-[0-9A-F]{8}-[0-9A-F]{8}$/.test(String(k || '').trim().toUpperCase());
export const GUMROAD = { product_id: 'fEDp-1DV1NBaIjOdKgs0Xg==', url: 'https://sasastudio.gumroad.com/l/sasa-card', maxUses: 30 };

// ---- 互動版標記（連結裡的 p）----
// 通行碼只在製作頁用，不放進連結也不放進下載檔：連結會傳給別人，碼跟著外流的話，
// 拿到連結的人能用掉買家的張數，還能拿碼去查買家的購買資料。
// 改放一個綁定卡片內容的短標記：內容被改過標記就失效（防君子，跟賀卡碼同等級）。
function mix(str) { // cyrb53 雜湊，取兩個 32 位元數
  let a = 0xdeadbeef ^ 29, b = 0x41c6ce57 ^ 29;
  for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return [a >>> 0, b >>> 0];
}
export function stamp(d) {
  const c = clean(d); delete c.k; delete c.p;
  let out = '';
  for (const n of mix('沙沙賀卡互動版' + JSON.stringify(c))) for (let i = 0; i < 5; i++) out += A32[(n >>> (i * 5)) & 31];
  return out;
}
export const stampOk = (d) => !!(d && d.p) && d.p === stamp(d);
// 這張卡能不能以正式版顯示（離線判斷）：免費版型、有互動版標記；舊連結看 CARD 碼或 Gumroad 碼格式（看卡頁會再上網驗）
// 祕密內容是互動版功能：免費版型加了祕密內容也要解鎖
export const isPaidOk = (d) => (tpl(d.t).free && !d.sx) || stampOk(d) || validCode(d.k) || isGumroadKey(d.k);

// 時光膠囊：開啟時間（當地時間）
export function openTime(at) {
  if (!at) return 0;
  const [dt, tm] = at.split('T'); const [y, mo, da] = dt.split('-').map(Number); const [h, mi] = tm.split(':').map(Number);
  return new Date(y, mo - 1, da, h, mi).getTime();
}
