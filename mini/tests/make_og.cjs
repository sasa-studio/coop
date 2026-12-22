// 產生頁面本身的分享預覽圖（1200×630）：
//   node mini/tests/make_og.cjs [hub laundry raincoat]   不給就全部重做
//   hub      → mini/og.png            小檢定首頁
//   laundry  → mini/laundry/og.png    收衣服首頁
//   raincoat → mini/raincoat/og.png   穿雨衣首頁（兩件作品左邊都是真的遊戲畫面，要先在 coop 根目錄開 python3 -m http.server 8765）
// 同檔名的圖主機會讓瀏覽器留一天，社群平台也會記住舊圖：重做以後把那一頁 og:image 網址後面的 ?v= 往上加，平台才會重抓。
// 每個等第的分享頁和預覽圖是另一支 make_share_pages.cjs。遊戲畫面重畫以後兩支都要重跑。
// 這台機器要裝 Noto Serif TC 和 Noto Sans TC（見 make_share_pages.cjs 檔頭），沒裝會直接停下來，免得字跑掉。
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const { stageRaincoat, stageLaundry } = require('./make_share_pages.cjs');
const dataUri = (file, type) => `data:${type};base64,${fs.readFileSync(path.join(ROOT, file)).toString('base64')}`;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// 首頁：品牌名、一句話、三件作品、沙沙
function hubHtml() {
  const items = [['01', '午後雷陣雨收衣服'], ['02', '紅燈 60 秒穿雨衣'], ['戰', '全台大拔河・每週一題']];
  return `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1200px;height:630px;background:#f6efe3;color:#3b2a20;font-family:"Noto Sans TC",sans-serif;overflow:hidden}
.frame{position:absolute;left:22px;top:22px;width:1156px;height:586px;border:8px solid #3b2a20;border-radius:36px;background:#fffaf1;overflow:hidden}
.band{position:absolute;left:0;top:0;width:100%;height:84px;background:#3b2a20;color:#f6efe3;font-size:30px;font-weight:700;line-height:84px;padding-left:52px;letter-spacing:.04em}
.band b{color:#ffb98a;font-weight:800;margin-left:18px}
h1{position:absolute;left:50px;top:106px;font-family:"Noto Serif TC",serif;font-weight:900;font-size:122px;line-height:1.1;letter-spacing:-.01em;white-space:nowrap}
.sub{position:absolute;left:56px;top:256px;font-size:35px;font-weight:700;white-space:nowrap}
ul{position:absolute;left:54px;top:334px;list-style:none;display:flex;flex-direction:column;gap:14px}
li{display:flex;align-items:center;gap:16px;font-size:34px;font-weight:800;white-space:nowrap}
li i{font-style:normal;display:inline-flex;align-items:center;justify-content:center;width:64px;height:52px;border:5px solid #3b2a20;border-radius:14px;
  background:#e8743b;color:#fff;font-family:"Noto Serif TC",serif;font-weight:900;font-size:30px;box-shadow:0 4px 0 #3b2a20}
.sasa{position:absolute;right:-6px;bottom:-22px;width:410px;height:410px}
.say{position:absolute;right:96px;top:104px;padding:10px 26px 12px;border:6px solid #3b2a20;border-radius:26px;background:#fff;font-size:32px;font-weight:800;white-space:nowrap}
.say::after{content:"";position:absolute;left:50%;bottom:-17px;width:22px;height:22px;margin-left:-11px;background:#fff;border-right:6px solid #3b2a20;border-bottom:6px solid #3b2a20;transform:rotate(45deg)}
</style></head><body><div class="frame">
<div class="band">沙沙天氣台出題<b>免費・不用註冊・一分鐘玩完</b></div>
<h1>沙沙小檢定</h1>
<p class="sub">玩完拿一張成績單，傳給朋友比一比</p>
<ul>${items.map(([n, t]) => `<li><i>${n}</i>${t}</li>`).join('')}</ul>
<div class="say">換你試試看</div>
<img class="sasa" src="${dataUri('mini/art/sasa_hi2_512.webp', 'image/webp')}" alt="">
</div></body></html>`;
}

// 單件作品的首頁：左邊遊戲畫面（跟各等第分享圖同一個版），右邊系列名、標題、一句話、「免費玩」
function quizHtml({ k, title, lines, cta, shot, top, bg, face }) {
  return `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1200px;height:630px;background:#f6efe3;color:#3b2a20;font-family:"Noto Sans TC",sans-serif;overflow:hidden}
.frame{position:absolute;left:22px;top:22px;width:1156px;height:586px;border:8px solid #3b2a20;border-radius:36px;background:#fffaf1;overflow:hidden}
.shot{position:absolute;left:0;top:0;width:360px;height:570px;border-right:7px solid #3b2a20;background:${bg} url("${shot}") 0 -${top}px/360px auto no-repeat}
.main{position:absolute;left:360px;top:0;width:780px;height:570px;padding:38px 0 0 46px}
.k{font-size:27px;font-weight:700;color:#e8743b;letter-spacing:.04em;white-space:nowrap}
h1{margin-top:8px;font-family:"Noto Serif TC",serif;font-weight:900;font-size:102px;line-height:1.14;white-space:nowrap;letter-spacing:-.01em}
.say{margin-top:18px;font-size:31px;font-weight:700;line-height:1.5;white-space:nowrap}
.cta{position:absolute;left:46px;bottom:36px;padding:11px 32px 13px;border:6px solid #3b2a20;border-radius:999px;background:#e8743b;color:#fff;
  font-size:36px;font-weight:900;box-shadow:0 7px 0 #3b2a20;white-space:nowrap}
.sasa{position:absolute;right:-10px;bottom:-18px;width:292px;height:292px}
</style></head><body><div class="frame">
<div class="shot"></div>
<div class="main">
  <p class="k">${esc(k)}</p>
  <h1>${title.map(esc).join('<br>')}</h1>
  <p class="say">${lines.map(esc).join('<br>')}</p>
  <div class="cta">${esc(cta)}</div>
  <img class="sasa" src="${face}" alt="">
</div>
</div></body></html>`;
}
async function laundryHtml(browser) {
  const game = await browser.newContext({ viewport: { width: 400, height: 720 }, deviceScaleFactor: 2, hasTouch: true });
  await game.route(/googleapis\.com|firebasedatabase\.app/, (r) => r.abort());
  const gp = await game.newPage();
  // 第三個下午的第 3.6 秒：被單和花襯衫還掛著，烏雲剛從左上角飄進來（天還是藍的，畫面比較亮），籃子裡已經收了幾件
  const shot = await stageLaundry(gp, 2, 3.6, 4);
  await game.close();
  return quizHtml({
    k: '沙沙小檢定・天氣系列', title: ['午後雷陣雨', '收衣服檢定'], lines: ['西北雨說來就來。', '雲飄到陽台前，你收得完嗎？'], cta: '免費玩・一分鐘',
    shot: `data:image/png;base64,${shot.toString('base64')}`, top: 76, bg: '#9fd6f5', face: dataUri('mini/art/sasa_wow2_512.webp', 'image/webp'),
  });
}
async function raincoatHtml(browser) {
  const game = await browser.newContext({ viewport: { width: 400, height: 720 }, deviceScaleFactor: 2, hasTouch: true });
  await game.route(/googleapis\.com|firebasedatabase\.app/, (r) => r.abort());
  const gp = await game.newPage();
  // 第二晚：雨褲穿好了，雨衣正在頭上晃，等著抓時機套下去
  const shot = await stageRaincoat(gp, 1, { step: 4, prog: 0, parts: { pants: true }, t: 5, wet: 0.2, say: '' });
  await game.close();
  return quizHtml({
    k: '沙沙小檢定・天氣系列', title: ['紅燈 60 秒', '穿雨衣檢定'], lines: ['騎到一半下雨，前面剛好紅燈。', '綠燈亮之前，你穿得好嗎？'], cta: '免費玩・一分鐘',
    shot: `data:image/png;base64,${shot.toString('base64')}`, top: 40, bg: '#343949', face: dataUri('mini/art/sasa_wow2_512.webp', 'image/webp'),
  });
}

const TARGETS = { hub: { html: hubHtml, out: 'mini/og.png' }, laundry: { html: laundryHtml, out: 'mini/laundry/og.png' }, raincoat: { html: raincoatHtml, out: 'mini/raincoat/og.png' } };

(async () => {
  const want = process.argv.slice(2);
  const ids = want.length ? want : Object.keys(TARGETS);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  for (const id of ids) {
    const t = TARGETS[id];
    if (!t) { console.error(`不認得：${id}（可用：${Object.keys(TARGETS).join('、')}）`); process.exitCode = 1; continue; }
    const p = await ctx.newPage();
    await p.setContent(await t.html(browser), { waitUntil: 'load' });
    const fonts = await p.evaluate(async () => {
      await document.fonts.ready;
      const has = (f) => { const c = document.createElement('canvas').getContext('2d'); c.font = `40px ${f}, monospace`; const a = c.measureText('沙沙abc').width; c.font = '40px monospace'; return a !== c.measureText('沙沙abc').width; };
      return has('"Noto Serif TC"') && has('"Noto Sans TC"');
    });
    if (!fonts) { console.error('這台機器沒有 Noto Serif TC／Noto Sans TC，預覽圖的字會跑掉。裝好再跑。'); process.exit(1); }
    await p.screenshot({ path: path.join(ROOT, t.out), type: 'png' });
    await p.close();
    console.log(`${t.out}  ${(fs.statSync(path.join(ROOT, t.out)).size / 1024).toFixed(0)} KB`);
  }
  await browser.close();
})();
