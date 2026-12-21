// 生日氣象台共用：縣市、內容編碼、Gumroad 通行碼、今日預報文字。
// 內容整包放在網址 # 後面（瀏覽器不會把 # 後面送到伺服器），祝福不會上傳、我們也看不到。
// 這支檔案同時給製作頁、觀看頁、node 測試用（不碰 DOM）。

export const PRICE = 99;               // 一座氣象台（NT$）
export const MAX = { n: 8, m: 200, f: 12 };
// Gumroad「生日氣象台」：一份＝一座，可改 3 次（打錯字重做不用再買）
export const GUMROAD = { product_id: 'aHSNgRO083pfyYaO7foXNg==', url: 'https://sasastudio.gumroad.com/l/sasa-bday', usesPerCopy: 3 };
export const FREE_SCENES = 2;          // 沒解鎖只能看前兩幕

export const COUNTIES = [
  ['TPE', '臺北'], ['NWT', '新北'], ['KEE', '基隆'], ['TAO', '桃園'], ['HSZ', '新竹'], ['MIA', '苗栗'],
  ['TXG', '臺中'], ['CHA', '彰化'], ['NAN', '南投'], ['YUN', '雲林'], ['CYI', '嘉義'], ['TNN', '臺南'],
  ['KHH', '高雄'], ['PIF', '屏東'], ['ILA', '宜蘭'], ['HUA', '花蓮'], ['TTT', '臺東'], ['PEN', '澎湖'],
  ['KIN', '金門'], ['LIE', '馬祖'], ['SEA', '海上'], ['SKY', '天上'],
];
export const county = (c) => (COUNTIES.find((x) => x[0] === c) || COUNTIES[0]);

// 劇本：第一週只開溫馨篇（企劃 G-P9：先賣 NT$99 溫馨篇，有人買再做搞笑篇、敬長輩篇）
export const SCRIPTS = [
  { id: 'warm', name: '溫馨篇：零點，替你留一盞星光', open: true },
  { id: 'fun', name: '搞笑篇：今日局部地區降蛋糕', open: false },
  { id: 'elder', name: '敬長輩篇：今天，換我們準備', open: false },
];

const s = (v, n) => String(v == null ? '' : v).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f]/g, '').slice(0, n);
// 只留認得的欄位、截長度（觀看頁拿到的是陌生人可改的網址，一律當不可信資料）
export function clean(d) {
  d = d || {};
  const out = { v: 1, n: s(d.n, MAX.n).replace(/\n/g, '').trim() || '壽星', c: county(d.c)[0], m: s(d.m, MAX.m).trim(), f: s(d.f, MAX.f).replace(/\n/g, '').trim(), s: 'warm' };
  if (/^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(d.md || '')) out.md = d.md;
  if (d.k) out.k = s(d.k, 40).trim().toUpperCase();
  return out;
}
const b64u = {
  enc(bytes) { let x = ''; for (const b of bytes) x += String.fromCharCode(b); return btoa(x).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); },
  dec(str) { const x = atob(String(str).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(x, (c) => c.charCodeAt(0)); },
};
export const encode = (d) => b64u.enc(new TextEncoder().encode(JSON.stringify(clean(d))));
export function decode(str) { try { return clean(JSON.parse(new TextDecoder().decode(b64u.dec(str)))); } catch { return null; } }

export const isGumroadKey = (k) => /^[0-9A-F]{8}-[0-9A-F]{8}-[0-9A-F]{8}-[0-9A-F]{8}$/.test(String(k || '').trim().toUpperCase());

// 站名：「臺南・小葵生日氣象站」；天上／海上不加「・」前的地名感覺怪，照樣顯示
export const station = (d) => `${county(d.c)[1]}・${d.n}生日氣象站`;

// 今日預報（每個名字固定一組，同一張卡每次看都一樣）
function hash(str) { let h = 2166136261; for (const ch of String(str)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; } return h; }
const FEELS = ['被想念的溫度', '剛好想抱抱的溫度', '熱可可的溫度', '被記得的溫度'];
const SKIES = ['晴時多祝福', '滿天星光', '晴，偶有感動陣雨', '萬里無雲的好心情'];
const WINDS = ['東北季風帶來祝福', '微風，適合許願', '風速：剛好吹熄蠟燭'];
export function forecast(d) {
  const h = hash(d.n + d.c);
  return {
    sky: SKIES[h % SKIES.length],
    rain: 0, gift: 100, smile: 99 + (h % 2),
    feel: FEELS[(h >> 3) % FEELS.length],
    wind: WINDS[(h >> 6) % WINDS.length],
  };
}
// 日期字：有填生日用生日，沒填用今天
export function dateText(d, now = new Date()) {
  if (d.md) { const [m, dd] = d.md.split('-').map(Number); return `${m} 月 ${dd} 日`; }
  return `${now.getMonth() + 1} 月 ${now.getDate()} 日`;
}
