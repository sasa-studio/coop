// 產生頁面本身的分享預覽圖（1200×630）。目前只有小檢定首頁：
//   node mini/tests/make_og.cjs            → mini/og.png
// 每個等第的分享頁和預覽圖是另一支 make_share_pages.cjs。
// 這台機器要裝 Noto Serif TC 和 Noto Sans TC（見 make_share_pages.cjs 檔頭），沒裝會直接停下來，免得字跑掉。
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const dataUri = (file, type) => `data:${type};base64,${fs.readFileSync(path.join(ROOT, file)).toString('base64')}`;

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

const TARGETS = { hub: { html: hubHtml, out: 'mini/og.png' } };

(async () => {
  const want = process.argv.slice(2);
  const ids = want.length ? want : Object.keys(TARGETS);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  for (const id of ids) {
    const t = TARGETS[id];
    if (!t) { console.error(`不認得：${id}（可用：${Object.keys(TARGETS).join('、')}）`); process.exitCode = 1; continue; }
    const p = await ctx.newPage();
    await p.setContent(t.html(), { waitUntil: 'load' });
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
