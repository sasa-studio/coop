// 生日氣象台共用：縣市、內容編碼、Gumroad 通行碼、今日預報文字。
// 內容整包放在網址 # 後面（瀏覽器不會把 # 後面送到伺服器），祝福不會上傳、我們也看不到。
// 這支檔案同時給製作頁、觀看頁、node 測試用（不碰 DOM）。

export const PRICE = 99;               // 一座氣象台（NT$）
export const MAX = { n: 8, m: 200, f: 12 };
// Gumroad「生日氣象台」：一份＝一座，可改 3 次（打錯字重做不用再買）
export const GUMROAD = { product_id: 'aHSNgRO083pfyYaO7foXNg==', url: 'https://sasastudio.gumroad.com/l/sasa-bday', usesPerCopy: 3 };
export const FREE_SCENES = 2;          // 沒解鎖只能看前兩幕

// 中英切換：網頁有載 js/i18n.js 就跟著它；node 測試沒有就一律中文
export const isEN = () => !!(globalThis.SasaI18n && globalThis.SasaI18n.lang === 'en');
export const t = (zh, en) => (isEN() ? en : zh);

// [代碼, 中文, 英文]
export const COUNTIES = [
  ['TPE', '臺北', 'Taipei'], ['NWT', '新北', 'New Taipei'], ['KEE', '基隆', 'Keelung'], ['TAO', '桃園', 'Taoyuan'], ['HSZ', '新竹', 'Hsinchu'], ['MIA', '苗栗', 'Miaoli'],
  ['TXG', '臺中', 'Taichung'], ['CHA', '彰化', 'Changhua'], ['NAN', '南投', 'Nantou'], ['YUN', '雲林', 'Yunlin'], ['CYI', '嘉義', 'Chiayi'], ['TNN', '臺南', 'Tainan'],
  ['KHH', '高雄', 'Kaohsiung'], ['PIF', '屏東', 'Pingtung'], ['ILA', '宜蘭', 'Yilan'], ['HUA', '花蓮', 'Hualien'], ['TTT', '臺東', 'Taitung'], ['PEN', '澎湖', 'Penghu'],
  ['KIN', '金門', 'Kinmen'], ['LIE', '馬祖', 'Matsu'], ['SEA', '海上', 'At Sea'], ['SKY', '天上', 'In the Sky'],
];
export const county = (c) => (COUNTIES.find((x) => x[0] === c) || COUNTIES[0]);
export const countyName = (c) => { const x = county(c); return isEN() ? x[2] : x[1]; };

// 劇本（老闆 12/22「全部持續推進」→ 搞笑篇、敬長輩篇也開放；三篇同價、同樣 7 幕，台詞與預報不同，台詞在 scripts.js）
export const SCRIPTS = [
  { id: 'warm', name: '溫馨篇：零點，替你留一盞星光', en: 'Heartfelt: a starlight saved for you at midnight', open: true },
  { id: 'fun', name: '搞笑篇：今日局部地區降蛋糕', en: 'Silly: scattered cake showers today', open: true },
  { id: 'elder', name: '敬長輩篇：早上七點，換我們準備', en: 'For elders: 7 a.m., it’s our turn', open: true },
];
const SCRIPT_IDS = SCRIPTS.map((x) => x.id);

const s = (v, n) => String(v == null ? '' : v).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f]/g, '').slice(0, n);
// 只留認得的欄位、截長度（觀看頁拿到的是陌生人可改的網址，一律當不可信資料）
export function clean(d) {
  d = d || {};
  const out = { v: 1, n: s(d.n, MAX.n).replace(/\n/g, '').trim() || t('壽星', 'Birthday Star'), c: county(d.c)[0], m: s(d.m, MAX.m).trim(), f: s(d.f, MAX.f).replace(/\n/g, '').trim(), s: SCRIPT_IDS.includes(d.s) ? d.s : 'warm' };
  if (/^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(d.md || '')) out.md = d.md;
  // 舊連結（2026-12-22 以前產生的）把通行碼放在 k，照樣認；新連結不放碼，只放完整版標記 p
  if (d.k) out.k = s(d.k, 40).trim().toUpperCase();
  if (typeof d.p === 'string' && /^[A-Z2-9]{10}$/.test(d.p)) out.p = d.p;
  return out;
}
const b64u = {
  enc(bytes) { let x = ''; for (const b of bytes) x += String.fromCharCode(b); return btoa(x).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); },
  dec(str) { const x = atob(String(str).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(x, (c) => c.charCodeAt(0)); },
};
export const encode = (d) => b64u.enc(new TextEncoder().encode(JSON.stringify(clean(d))));
export function decode(str) { try { return clean(JSON.parse(new TextDecoder().decode(b64u.dec(str)))); } catch { return null; } }

// 記「這台裝置確認過這組碼」用的指紋：只存指紋，通行碼本身不留在裝置上
export const keyMark = (k) => 'm' + mix('氣象台通行碼' + String(k)).map((n) => n.toString(36)).join('');
export const isGumroadKey = (k) => /^[0-9A-F]{8}-[0-9A-F]{8}-[0-9A-F]{8}-[0-9A-F]{8}$/.test(String(k || '').trim().toUpperCase());

// ---- 完整版標記（連結裡的 p）----
// 通行碼只在製作頁用，不放進連結：連結會傳給壽星和朋友，碼跟著外流的話，
// 拿到連結的人能用掉買家的次數，還能拿碼去查買家的購買資料。
// 改放一個綁定內容的短標記：內容被改過標記就失效（防君子）。
const A32 = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function mix(str) { // cyrb53 雜湊，取兩個 32 位元數
  let a = 0xdeadbeef ^ 99, b = 0x41c6ce57 ^ 99;
  for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return [a >>> 0, b >>> 0];
}
export function stamp(d) {
  const c = clean(d); delete c.k; delete c.p;
  let out = '';
  for (const n of mix('沙沙生日氣象台完整版' + JSON.stringify(c))) for (let i = 0; i < 5; i++) out += A32[(n >>> (i * 5)) & 31];
  return out;
}
export const stampOk = (d) => !!(d && d.p) && d.p === stamp(d);

// 站名：「臺南・小葵生日氣象站」；天上／海上不加「・」前的地名感覺怪，照樣顯示
export const station = (d) => t(`${county(d.c)[1]}・${d.n}生日氣象站`, `${d.n}’s Birthday Station`);

// 今日預報（每個名字固定一組，同一張卡每次看都一樣）
function hash(str) { let h = 2166136261; for (const ch of String(str)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; } return h; }
const WX = {
  warm: {
    feels: [['被想念的溫度', 'Missed-by-someone warm'], ['剛好想抱抱的溫度', 'Just-right-for-hugs warm'], ['熱可可的溫度', 'Hot-cocoa warm'], ['被記得的溫度', 'Remembered warm']],
    skies: [['晴時多祝福', 'Sunny with lots of wishes'], ['滿天星光', 'Starry all over'], ['晴，偶有感動陣雨', 'Clear, with passing happy tears'], ['萬里無雲的好心情', 'Cloudless good mood']],
    winds: [['東北季風帶來祝福', 'Monsoon carrying good wishes'], ['微風，適合許願', 'Light breeze, perfect for wishes'], ['風速：剛好吹熄蠟燭', 'Just enough to blow out candles']],
  },
  fun: {
    feels: [['剛出爐的溫度', 'Fresh-out-of-the-oven warm'], ['巧克力剛好融化的溫度', 'Chocolate-just-melting warm'], ['笑到發熱的溫度', 'Laughed-till-warm'], ['奶油不會塌的溫度', 'Frosting-safe cool']],
    skies: [['局部地區降蛋糕', 'Scattered cake showers'], ['奶油雲，午後轉晴', 'Whipped-cream clouds, clearing later'], ['多雲時有糖霜', 'Cloudy with a chance of frosting'], ['晴，偶有彩色糖粒', 'Sunny with occasional sprinkles']],
    winds: [['東北風吹來蠟燭香', 'Northeasterly, smelling of candles'], ['陣風：小心生日帽', 'Gusty: hold on to your party hat'], ['風速：剛好把奶油吹歪', 'Just enough to tilt the frosting']],
  },
  elder: {
    feels: [['剛泡好的茶的溫度', 'Fresh-tea warm'], ['全家圍桌的溫度', 'Whole-family-at-the-table warm'], ['曬過太陽的棉被的溫度', 'Sun-dried-quilt warm'], ['熱湯剛好入口的溫度', 'Just-right-soup warm']],
    skies: [['晴，適合出門走走', 'Sunny, nice for a walk'], ['風和日麗', 'Calm and bright'], ['晴時多福氣', 'Sunny with plenty of blessings'], ['萬里晴空', 'Clear skies all around']],
    winds: [['微風，適合散步', 'Light breeze, good for a stroll'], ['南風帶來好消息', 'Southerly, bringing good news'], ['風速：剛好吹動門口的紅布條', 'Just enough to flutter the red banner']],
  },
};
const pick = (a, i) => t(a[i][0], a[i][1]);
export function forecast(d) {
  const h = hash(d.n + d.c), w = WX[d.s] || WX.warm;
  return {
    sky: pick(w.skies, h % w.skies.length),
    rain: 0, gift: 100, smile: 99 + (h % 2),
    feel: pick(w.feels, (h >>> 3) % w.feels.length),
    wind: pick(w.winds, (h >>> 6) % w.winds.length),
  };
}
// 日期字：有填生日用生日，沒填用今天
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export function dateText(d, now = new Date()) {
  let m = now.getMonth() + 1, dd = now.getDate();
  if (d.md) [m, dd] = d.md.split('-').map(Number);
  return t(`${m} 月 ${dd} 日`, `${MONTHS[m - 1]} ${dd}`);
}
