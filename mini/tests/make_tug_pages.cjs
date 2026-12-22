// 產生拔河的分享頁和預覽圖：在 coop 根目錄開 python3 -m http.server 8765 後執行
//   node mini/tests/make_tug_pages.cjs [2026w52 …]     不給就全部重做；給 main 只重做首頁那一張
// 一、mini/tug/topics.json 裡每一個寫了題目的週，各三頁：
//   mini/tug/w/<週>/index.html      不分邊：「出門跨年 vs 在家耍廢：你站哪邊？」
//   mini/tug/w/<週>/a/index.html    分享的人站 a 那一邊：「我是出門跨年派，你站哪邊？」（b 同理）
//   每頁旁邊一張 og.jpg（1200×630）：左邊是那一週真的遊戲畫面，右邊是題目。
//   頁面只放預覽用的標籤（LINE／Threads／FB 的預覽機器人讀這個）；人點進來會馬上被帶去拔河（網址帶 ?in=，拔河頁記一筆「從分享進來」）。
//   拔河頁的分享按鈕會自己用「這一週、自己那一邊」的網址（tug.js 的 shareUrl），所以每週換題目，預覽圖跟著換，不用再手動改。
// 二、mini/tug/og.png：拔河首頁自己的預覽圖，上面不寫任何一週的題目（首頁網址每週都一樣，寫了題目隔週就過期）。
// 改了 topics.json（加新的週、改任何字）一定要重跑，不然 tug_core_test.mjs 會擋下來。
// 這台機器要裝 Noto Serif TC 和 Noto Sans TC（見 make_share_pages.cjs 檔頭），沒裝會直接停下來，免得字跑掉。
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..', '..');
const BASE = 'http://localhost:8765';
const SITE = 'https://sasa-games.web.app/mini/tug/';
const WEEK_RE = /^\d{4}w\d{2}$/;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const art = (file, type = 'image/webp') => `data:${type};base64,${fs.readFileSync(path.join(ROOT, 'mini', 'art', file)).toString('base64')}`;

// 那一週的星期一 00:00（台北時間）是世界時間的什麼時候。跟 mini/rally.js 的 weekKey 反過來算：那一年第 n 個星期一。
function monday(key) {
  const [y, n] = key.split('w').map(Number);
  const first = (8 - new Date(Date.UTC(y, 0, 1)).getUTCDay()) % 7; // 1 月 1 日之後幾天是第一個星期一
  return new Date(Date.UTC(y, 0, 1 + first + (n - 1) * 7) - 8 * 3600e3);
}
// 題目內容的指紋，寫在產出的頁面裡：題目改了任何字，測試比對不上就知道要重跑
const topicHash = (t) => crypto.createHash('sha1').update(JSON.stringify(t)).digest('hex').slice(0, 12);
// 每一頁的標題和說明（測試也用這個比對）
function pageMeta(T, side) {
  if (!side) return { title: `${T.title}：你站哪邊？`, desc: `${T.ask}全台分兩隊拉同一條繩子，每 10 分鐘一回合。免費、不用註冊。` };
  return { title: `我是${T[side].team}，你站哪邊？`, desc: `${T.ask}${T.title}，全台分兩隊拉同一條繩子。免費、不用註冊。` };
}
module.exports = { monday, topicHash, pageMeta, WEEK_RE };

// 把拔河頁擺到某個時刻拍一張（假資料、沒有別人：比分 0 比 0、繩子在中間，圖上不會出現編出來的戰況）。
// side：''＝第一次來（選邊的面板開著）、'a'／'b'＝已經站那一邊；topics：要整個換掉題目檔就給（首頁那張不分週的圖用）。
async function stage(browser, { time, week, side, topics }) {
  const ctx = await browser.newContext({ viewport: { width: 400, height: 720 }, deviceScaleFactor: 2, hasTouch: true });
  await ctx.route(/googleapis\.com|firebasedatabase\.app/, (r) => r.abort());
  if (topics) await ctx.route('**/mini/tug/topics.json*', (r) => r.fulfill({ contentType: 'application/json; charset=utf-8', body: JSON.stringify(topics) }));
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
  await p.clock.install({ time });
  if (side) await p.addInitScript(([k, v]) => { try { localStorage.setItem(k, v); } catch { /* 存不了就算了 */ } }, [`sasa-tug-${week}`, JSON.stringify({ side, county: '', pulls: 0, ok: 0 })]);
  await p.goto(`${BASE}/mini/tug/?mock=solo`, { waitUntil: 'networkidle' });
  await p.clock.runFor(2600);
  // 選邊面板最底下那行小字剛好會被圖的下緣切一半，拍之前先藏起來（位置留著，版面不動）
  if (!side) await p.addStyleTag({ content: '#sh-join .fine{visibility:hidden}' });
  const state = await p.evaluate(() => ({ title: document.getElementById('t-title').textContent, join: !document.getElementById('sh-join').hidden }));
  if (errs.length) throw new Error(`拔河頁有錯：${errs.join('；')}`);
  if (!!side === state.join) throw new Error(`畫面不是預期的狀態（${week} ${side || '沒選邊'}，選邊面板${state.join ? '開著' : '關著'}）`);
  const shot = await p.screenshot({ type: 'png' });
  await ctx.close();
  return { shot: `data:image/png;base64,${shot.toString('base64')}`, title: state.title };
}

const OG_CSS = `
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1200px;height:630px;background:#f6efe3;color:#3b2a20;font-family:"Noto Sans TC",sans-serif;overflow:hidden}
.frame{position:absolute;left:22px;top:22px;width:1156px;height:586px;border:8px solid #3b2a20;border-radius:36px;background:#fffaf1;overflow:hidden}
.shot{position:absolute;left:0;top:0;width:360px;height:570px;border-right:7px solid #3b2a20;background-color:#f6efe3;background-repeat:no-repeat;background-size:360px auto}
.main{position:absolute;left:360px;top:0;width:780px;height:570px;padding:38px 0 0 46px}
.k{display:flex;align-items:center;gap:14px;height:44px;font-size:27px;font-weight:700;color:#e8743b;letter-spacing:.04em;white-space:nowrap}
.k i{font-style:normal;padding:3px 18px 5px;border-radius:999px;color:#fff;font-weight:800;letter-spacing:.02em}
h1{margin-top:6px;width:706px;font-family:"Noto Serif TC",serif;font-weight:900;font-size:100px;line-height:1.14;white-space:nowrap;letter-spacing:-.01em}
h1 small{font-family:"Noto Sans TC",sans-serif;font-size:.56em;font-weight:900;margin-right:.2em;letter-spacing:0}
.say{margin-top:10px;font-size:31px;font-weight:700;line-height:1.42;max-width:500px;text-wrap:balance}
.cta{position:absolute;left:46px;bottom:36px;padding:12px 34px 14px;border:6px solid #3b2a20;border-radius:999px;background:#e8743b;color:#fff;
  font-size:40px;font-weight:900;box-shadow:0 7px 0 #3b2a20;white-space:nowrap}
.who{position:absolute;right:4px;bottom:-6px;width:246px;height:246px}
.who.sasa{right:-12px;bottom:-18px;width:290px;height:290px}
`;
// 一行放不下的句子：有逗號就在第一個逗號後面換行（不要斷在詞中間）
function twoLines(text) {
  const i = text.indexOf('，');
  return text.length > 15 && i > 0 && i < text.length - 1 ? `${esc(text.slice(0, i + 1))}<br>${esc(text.slice(i + 1))}` : esc(text);
}
// 某一週的預覽圖。side＝分享的人站哪邊（沒有就是不分邊）
function weekHtml({ T, side, shot, top }) {
  const me = side ? T[side] : null;
  return `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><style>${OG_CSS}</style></head><body><div class="frame">
<div class="shot" style="background-image:url('${shot}');background-position:0 -${top}px"></div>
<div class="main">
  <p class="k">${me ? `<i style="background:${esc(me.color)}">我是${esc(me.team)}</i>沙沙世紀大拔河` : '沙沙世紀大拔河・本週題目'}</p>
  <h1 id="name"><span style="color:${esc(T.a.color)}">${esc(T.a.name)}</span><br><small>vs</small><span style="color:${esc(T.b.color)}">${esc(T.b.name)}</span></h1>
  <p class="say">${twoLines(T.ask)}</p>
  <div class="cta">你站哪邊？</div>
  ${me ? `<img class="who" src="${art(`${me.cap}_laugh.webp`)}" alt="">` : `<img class="who sasa" src="${art('sasa_think2_512.webp')}" alt="">`}
</div>
</div></body></html>`;
}
// 拔河首頁那一張：不寫題目
function mainHtml({ shot, top }) {
  return `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><style>${OG_CSS}</style></head><body><div class="frame">
<div class="shot" style="background-image:url('${shot}');background-position:0 -${top}px"></div>
<div class="main">
  <p class="k">沙沙小檢定・全台對戰</p>
  <h1 id="name">沙沙世紀<br>大拔河</h1>
  <p class="say">${twoLines('每週一個吵不完的題目，全台分兩隊拉同一條繩子。')}</p>
  <div class="cta">你站哪邊？</div>
  <img class="who sasa" src="${art('sasa_think2_512.webp')}" alt="">
</div>
</div></body></html>`;
}

// 分享頁本身：只有預覽用的標籤，人進來就帶去拔河
function pageHtml({ week, T, side }) {
  const { title, desc } = pageMeta(T, side);
  const url = `${SITE}w/${week}/${side ? side + '/' : ''}`;
  const home = side ? '../../../' : '../../';
  return `<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<!-- 這一頁是 mini/tests/make_tug_pages.cjs 產生的，不要手改；題目改 mini/tug/topics.json 後重跑 -->
<title>${esc(title)}｜沙沙世紀大拔河</title>
<meta name="description" content="${esc(desc)}">
<meta name="robots" content="noindex,follow">
<meta name="sasa-topic" content="${topicHash(T)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="沙沙小檢定">
<meta property="og:locale" content="zh_TW">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${url}og.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#f6efe3">
<script>
// 人點進來就直接帶去拔河。預覽機器人不跑這段，只讀上面的標籤。
location.replace('${home}?in=${side || 'w'}');
</script>
<style>
body{margin:0;background:#f6efe3;color:#3b2a20;font-family:"Noto Sans TC","PingFang TC","Microsoft JhengHei",system-ui,sans-serif;text-align:center}
main{max-width:420px;margin:0 auto;padding:48px 20px}
p{margin:0 0 10px;font-size:15px;line-height:1.6}
h1{margin:0 0 12px;font-size:26px;line-height:1.3;font-family:"Noto Serif TC","Songti TC",serif;font-weight:900}
a{display:block;margin-top:18px;padding:13px 16px;border:3px solid #3b2a20;border-radius:999px;background:#e8743b;color:#fff;font-size:17px;font-weight:800;text-decoration:none;box-shadow:0 4px 0 #3b2a20}
</style>
</head>
<body>
<main>
  <p>沙沙世紀大拔河</p>
  <h1>${esc(T.title)}</h1>
  <p>${esc(T.ask)}</p>
  <a href="${home}?in=${side || 'w'}">你站哪邊？去選邊</a>
</main>
</body>
</html>
`;
}

// 直接執行才動手（測試只拿上面的小工具）
if (require.main === module) (async () => {
  const { chromium } = require('playwright');
  const topics = JSON.parse(fs.readFileSync(path.join(ROOT, 'mini', 'tug', 'topics.json'), 'utf8'));
  const all = Object.keys(topics).filter((k) => WEEK_RE.test(k)).sort();
  const want = process.argv.slice(2);
  const bad = want.filter((k) => k !== 'main' && !all.includes(k));
  if (bad.length) { console.error(`topics.json 裡沒有這幾週：${bad.join('、')}（有的是：${all.join('、')}）`); process.exit(1); }
  const weeks = want.length ? want.filter((k) => k !== 'main') : all;
  const doMain = !want.length || want.includes('main');
  const browser = await chromium.launch();
  const og = await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  // 把一張預覽圖的版面畫出來存檔；標題太長就縮到放得下
  const render = async (html, file, type) => {
    const p = await og.newPage();
    await p.setContent(html, { waitUntil: 'load' });
    const r = await p.evaluate(async () => {
      await document.fonts.ready;
      const has = (f) => { const c = document.createElement('canvas').getContext('2d'); c.font = `40px ${f}, monospace`; const a = c.measureText('沙沙abc').width; c.font = '40px monospace'; return a !== c.measureText('沙沙abc').width; };
      const h = document.getElementById('name'); let s = parseFloat(getComputedStyle(h).fontSize);
      while (h.scrollWidth > h.clientWidth && s > 56) { s -= 2; h.style.fontSize = s + 'px'; }
      await Promise.all([...document.images].map((im) => im.decode().catch(() => null)));
      return { fonts: has('"Noto Serif TC"') && has('"Noto Sans TC"'), size: s };
    });
    if (!r.fonts) { console.error('這台機器沒有 Noto Serif TC／Noto Sans TC，預覽圖的字會跑掉。裝好再跑（見 make_share_pages.cjs 檔頭）。'); process.exit(1); }
    await p.screenshot(type === 'png' ? { path: file, type: 'png' } : { path: file, type: 'jpeg', quality: 90 });
    await p.close();
    return `字級 ${r.size}  ${(fs.statSync(file).size / 1024).toFixed(0)} KB`;
  };

  for (const week of weeks) {
    const T = topics[week];
    const time = new Date(monday(week).getTime() + (12 * 3600 + 3 * 60 + 20) * 1000); // 那一週星期一中午 12:03（不在突發天氣的時段）
    for (const side of ['', 'a', 'b']) {
      const { shot, title } = await stage(browser, { time, week, side });
      if (title !== T.title) throw new Error(`${week} 拍到的題目是「${title}」，不是「${T.title}」（時間算錯了？）`);
      const dir = path.join(ROOT, 'mini', 'tug', 'w', week, side);
      fs.mkdirSync(dir, { recursive: true });
      // 沒選邊：拍選邊的面板（從面板頂端開始）；選了邊：切掉上面的比分，留場地和那顆大按鈕
      const info = await render(weekHtml({ T, side, shot, top: side ? 128 : 22 }), path.join(dir, 'og.jpg'), 'jpeg');
      fs.writeFileSync(path.join(dir, 'index.html'), pageHtml({ week, T, side }));
      console.log(`tug/w/${week}/${side || '（不分邊）'}  ${side ? T[side].team : T.title}  ${info}`);
    }
  }
  if (doMain) {
    // 首頁那張用不分週的假題目拍：旗子上寫「這一邊」「那一邊」
    const generic = { default: { title: '這一邊 vs 那一邊', ask: '你站哪邊？', a: { name: '這一邊', team: '這一邊', desc: '', cap: 'hulu', color: '#5f8f3e' }, b: { name: '那一邊', team: '那一邊', desc: '', cap: 'dangdang', color: '#c8402f' } } };
    const { shot } = await stage(browser, { time: new Date(monday('2027w01').getTime() + (12 * 3600 + 3 * 60 + 20) * 1000), week: '2027w01', side: 'a', topics: generic });
    console.log(`tug/og.png  ${await render(mainHtml({ shot, top: 128 }), path.join(ROOT, 'mini', 'tug', 'og.png'), 'png')}`);
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
