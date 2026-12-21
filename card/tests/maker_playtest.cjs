// 製作頁自動試玩：免費版型產生連結、付費版型用賀卡碼解鎖、連結打開後內容正確。
// 用法：在 coop 根目錄 python3 -m http.server 8765，然後 node card/tests/maker_playtest.cjs
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:8765/card/';
(async () => {
  const { makeCode } = await import('../lib.js');
  const b = await chromium.launch(); let fail = 0;
  const check = (ok, name) => { if (!ok) fail++; console.log(ok ? 'ok  ' : 'FAIL', name); };
  for (const vp of [{ width: 390, height: 844, isMobile: true, hasTouch: true }, { width: 1280, height: 900 }]) {
    const ctx = await b.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: !!vp.isMobile, hasTouch: !!vp.hasTouch });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(BASE); await p.waitForTimeout(600);
    await p.fill('#f-to', '小安'); await p.fill('#f-m', '第一行\n第二行'); await p.fill('#f-f', '阿哲');
    await p.click('#make-link'); await p.waitForTimeout(400);
    const link = await p.inputValue('#r-link');
    check(/view\.html#d=/.test(link), `${vp.width} 免費版型產生連結`);
    check(await p.isHidden('#x-candle') && await p.isHidden('#x-capsule'), `${vp.width} 免費版型不顯示蠟燭／膠囊欄位`);
    await p.click('.tpl:nth-child(3)'); await p.waitForTimeout(300);
    check(await p.isVisible('#send-paid') && await p.isHidden('#send-free') && await p.isVisible('#x-candle'), `${vp.width} 付費版型要賀卡碼`);
    await p.fill('#code', 'CARD-AAAA-ZZ'); await p.click('#unlock button'); await p.waitForTimeout(200);
    check(/不對/.test(await p.textContent('#code-msg')), `${vp.width} 錯的碼擋下`);
    await p.fill('#code', makeCode()); await p.click('#unlock button'); await p.waitForTimeout(300);
    check(await p.isVisible('#make-link'), `${vp.width} 對的碼解鎖`);
    await p.click('#make-link'); await p.waitForTimeout(300);
    const paid = await p.inputValue('#r-link');
    const v = await ctx.newPage(); await v.goto(paid); await v.waitForTimeout(500);
    check(await v.isHidden('#ribbon') && (await v.$$('.flame')).length === 3, `${vp.width} 付費卡片打開沒有預覽版、3 根蠟燭`);
    // 重新整理後草稿還在
    await p.reload(); await p.waitForTimeout(500);
    check(await p.inputValue('#f-to') === '小安' && await p.isVisible('#make-link'), `${vp.width} 草稿與賀卡碼留在裝置上`);
    check(!errs.length, `${vp.width} 沒有錯誤 ${errs.join('|')}`);
    await p.evaluate(() => localStorage.clear()); await ctx.close();
  }
  await b.close(); console.log(fail ? `${fail} 項失敗` : '全部通過'); process.exit(fail ? 1 : 0);
})();
