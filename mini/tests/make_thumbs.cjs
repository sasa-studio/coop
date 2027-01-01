// 產生小檢定首頁的縮圖 mini/art/thumb_*.webp（遊戲畫面重畫以後重跑，再把 index.html 裡圖片網址的 ?v= 往上加）。
// 先在 coop 根目錄開 python3 -m http.server 8765，再跑 node mini/tests/make_thumbs.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const ART = path.resolve(__dirname, '..', 'art');
const BASE = 'http://localhost:8765/mini/';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 400, height: 720 }, deviceScaleFactor: 2, hasTouch: true });
  await ctx.route((u) => u.hostname !== 'localhost', (r) => r.abort()); // 不碰雲端、不記計數
  const p = await ctx.newPage();
  const save = async (name, clip) => { // 截下來轉成 336×336 的 webp
    const png = (await p.screenshot({ type: 'png', clip })).toString('base64');
    const url = await p.evaluate(async (src) => {
      const im = new Image(); im.src = `data:image/png;base64,${src}`; await im.decode();
      const c = document.createElement('canvas'); c.width = c.height = 336; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, 336, 336);
      return c.toDataURL('image/webp', 0.84);
    }, png);
    fs.writeFileSync(path.join(ART, `thumb_${name}.webp`), Buffer.from(url.split(',')[1], 'base64'));
    console.log(name, (fs.statSync(path.join(ART, `thumb_${name}.webp`)).size / 1024).toFixed(0), 'KB');
  };
  await p.goto(`${BASE}laundry/`); await p.click('#btn-start');
  await p.evaluate(() => { window.__laundry.round = 1; }); await p.click('#btn-go'); // 第二個下午，雲剛到
  await p.waitForTimeout(3700); await save('laundry', { x: 62, y: 96, width: 226, height: 226 });
  await p.goto(`${BASE}raincoat/`); await p.click('#btn-start'); await p.click('#btn-go'); await p.waitForTimeout(900);
  await p.evaluate(() => Object.assign(window.__raincoat, { step: 4, parts: { top: true }, t: 5, wet: 0.05, say: '' }));
  await p.waitForTimeout(900); await save('raincoat', { x: 14, y: 232, width: 216, height: 216 });
  // 拔河：棉棉和栗栗各拉一邊，中間綁紅布條
  await p.goto(`${BASE}tug/report.html`);
  await p.setContent(`<base href="${BASE}"><style>body{margin:0}div{position:relative;width:300px;height:300px;overflow:hidden;background:url(tug/field.webp) 50% 88%/560px}
    img{position:absolute;bottom:18px;width:172px}svg{position:absolute;inset:0}</style>
    <div><svg width="300" height="300"><path d="M70 205Q150 216 230 205" fill="none" stroke="#3b2a20" stroke-width="15"/><path d="M70 205Q150 216 230 205" fill="none" stroke="#d9b76a" stroke-width="8"/></svg>
    <img src="art/mianmian_laugh.webp" style="left:-26px;transform:rotate(-7deg)"><img src="art/lili_laugh.webp" style="right:-26px;transform:rotate(7deg)">
    <svg width="300" height="300"><path d="M141 201h18l-4 44h-10z" fill="#e0574d" stroke="#3b2a20" stroke-width="4" stroke-linejoin="round"/></svg></div>`);
  await p.waitForTimeout(700); await save('tug', { x: 0, y: 0, width: 300, height: 300 });
  await b.close();
})();
