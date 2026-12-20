// 收衣服檢定自動試玩：在 coop 根目錄開 python3 -m http.server 8765 後執行
//   node mini/tests/laundry_playtest.cjs [快手|慢手|亂點] [輸出資料夾]
// 會截圖每回合與結果卡，並檢查：三回合都能結束、結果卡有出來、沒有 console 錯誤。
const { chromium } = require('playwright');
const mode = process.argv[2] || '快手';
const out = process.argv[3] || '/tmp/laundry_shots';
require('fs').mkdirSync(out, { recursive: true });
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 1, hasTouch: true });
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('http://localhost:8765/mini/laundry/');
  await p.waitForTimeout(600);
  await p.screenshot({ path: `${out}/0_title.png` });
  await p.click('#btn-start');
  for (let r = 0; r < 3; r++) {
    await p.waitForSelector('#scr-round:not([hidden])');
    await p.screenshot({ path: `${out}/${r + 1}_intro.png` });
    await p.click('#btn-go');
    const delay = mode === '快手' ? 260 : mode === '慢手' ? 900 : 150;
    let shot = false;
    for (let k = 0; k < 120; k++) {
      const st = await p.evaluate(() => {
        const G = window.__laundry;
        const r = document.getElementById('cv').getBoundingClientRect();
        // 換算成螢幕座標：用頁面裡同一套縮放
        const s = Math.min(innerWidth / 400, innerHeight / 720), ox = (innerWidth - 400 * s) / 2, oy = (innerHeight - 720 * s) / 2;
        const hang = G.items.filter((it) => it.state === 'hang' && !it.neighbor);
        const it = hang[0];
        return { scene: G.scene, n: hang.length, t: G.t, target: it ? { x: ox + it.x * s, y: oy + (it.y + it.h * 0.55) * s } : null };
      });
      if (st.scene !== 'play') break;
      if (!shot && st.t > 3) { await p.screenshot({ path: `${out}/${r + 1}_play.png` }); shot = true; }
      if (st.target) {
        let { x, y } = st.target;
        if (mode === '亂點') { x += (Math.random() - 0.5) * 120; y += (Math.random() - 0.5) * 120; }
        await p.mouse.click(x, y);
      }
      await p.waitForTimeout(delay);
    }
    const rainShot = await p.evaluate(() => window.__laundry.rainT);
    if (rainShot >= 0) await p.screenshot({ path: `${out}/${r + 1}_rain.png` });
  }
  await p.waitForSelector('#scr-result:not([hidden])', { timeout: 15000 });
  await p.waitForTimeout(500);
  await p.screenshot({ path: `${out}/9_result.png`, fullPage: true });
  const res = await p.evaluate(() => window.__laundry.results);
  const img = await p.evaluate(() => document.getElementById('res-img').src.length);
  console.log(mode, JSON.stringify(res));
  console.log('結果卡大小', img, '錯誤', errs.length ? errs : '無');
  await b.close();
  if (errs.length || res.length !== 3 || img < 10000) process.exit(1);
})();
