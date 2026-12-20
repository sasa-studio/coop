// 拔河自動試玩（假資料 ?mock）：在 coop 根目錄開 python3 -m http.server 8765 後執行
//   node mini/tests/tug_playtest.cjs [輸出資料夾]
// 模擬：手機新手（先選邊、慢慢點）、急躁（狂點測節流）、搗蛋（不選縣市就想選邊）。檢查無 console 錯誤、計數正確、戰報卡出得來。
const { chromium } = require('playwright');
const out = process.argv[2] || '/tmp/tug_shots';
require('fs').mkdirSync(out, { recursive: true });
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('http://localhost:8765/mini/tug/?mock');
  await p.waitForSelector('#sh-join:not([hidden])');
  await p.waitForTimeout(500);
  await p.screenshot({ path: `${out}/1_join.png` });
  // 搗蛋：不選縣市直接選邊 → 不能進去
  await p.click('#j-a');
  if (await p.isHidden('#sh-join')) errs.push('沒選縣市也能選邊');
  await p.selectOption('#j-county', 'tnn');
  await p.click('#j-a');
  await p.waitForSelector('#sh-join', { state: 'hidden' });
  // 新手：慢慢點 10 下
  for (let i = 0; i < 10; i++) { await p.dispatchEvent('#btn-pull', 'pointerdown'); await p.waitForTimeout(250); }
  await p.waitForTimeout(800);
  await p.screenshot({ path: `${out}/2_play.png` });
  // 急躁：1 秒內狂點 40 下，應該只算 12 下左右
  const before = await p.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => k.startsWith('sasa-tug-')))).pulls);
  for (let i = 0; i < 40; i++) await p.dispatchEvent('#btn-pull', 'pointerdown');
  const after = await p.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => k.startsWith('sasa-tug-')))).pulls);
  const burst = after - before;
  if (burst > 13) errs.push(`節流沒擋住：一口氣算了 ${burst} 下`);
  await p.waitForTimeout(2500);
  const st = await p.evaluate(() => ({ pending: window.__tug.pending, pos: window.__tug.pos.value, score: window.__tug.score }));
  await p.click('#btn-map'); await p.waitForTimeout(600);
  await p.screenshot({ path: `${out}/3_map.png` });
  await p.click('#sh-map [data-close]');
  await p.click('#btn-card'); await p.waitForTimeout(600);
  await p.screenshot({ path: `${out}/4_card.png`, fullPage: true });
  const cardLen = await p.evaluate(() => document.getElementById('c-img').src.length);
  // 重新整理：隊伍與拉的次數要留著，不會再問一次
  await p.reload(); await p.waitForTimeout(1200);
  const rejoin = await p.isVisible('#sh-join');
  if (rejoin) errs.push('重新整理後又要選邊');
  console.log(JSON.stringify({ pulls: after, burst, ...st, cardLen }));
  console.log('錯誤', errs.length ? errs : '無');
  await b.close();
  if (errs.length || cardLen < 10000) process.exit(1);
})();
