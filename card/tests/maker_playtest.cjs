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
    check(/格式不對/.test(await p.textContent('#code-msg')), `${vp.width} 錯的碼擋下`);
    // Gumroad 通行碼（API 用假回應）：找不到、用完、可用＋產生連結時計次、網路不通放行
    const calls = [];
    await p.route('https://api.gumroad.com/**', async (route) => {
      const f = new URLSearchParams(route.request().postData() || ''); calls.push(f.get('increment_uses_count') + ':' + f.get('license_key').slice(0, 4));
      const k = f.get('license_key');
      if (k.startsWith('0FF1')) return route.abort();
      if (k.startsWith('BAD0')) return route.fulfill({ status: 404, contentType: 'application/json', body: '{"success":false,"message":"That license does not exist for the provided product."}' });
      const uses = k.startsWith('FFFF') ? 30 : 3;
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ success: true, uses, purchase: { refunded: false, quantity: 1 } }) });
    });
    await p.click('.tpl:nth-child(4)'); await p.waitForTimeout(300);
    const key = (h) => `${h}AAAA-BBBBBBBB-CCCCCCCC-DDDDDDDD`;
    await p.fill('#code', key('BAD0')); await p.click('#code-go'); await p.waitForTimeout(300);
    check(/找不到/.test(await p.textContent('#code-msg')) && await p.isVisible('#send-paid'), `${vp.width} Gumroad 假碼擋下`);
    await p.fill('#code', key('FFFF')); await p.click('#code-go'); await p.waitForTimeout(300);
    check(/用完/.test(await p.textContent('#code-msg')), `${vp.width} Gumroad 用完擋下`);
    await p.fill('#code', key('600D').toLowerCase()); await p.click('#code-go'); await p.waitForTimeout(300);
    check(/剩 27 張/.test(await p.textContent('#code-msg')) && await p.isVisible('#make-link'), `${vp.width} Gumroad 通行碼解鎖`);
    await p.click('#make-link'); await p.waitForTimeout(400);
    check(calls.includes('true:600D') && /view\.html#d=/.test(await p.inputValue('#r-link')), `${vp.width} 產生連結時計次一次`);
    await p.unroute('https://api.gumroad.com/**'); await p.route('https://api.gumroad.com/**', (r) => r.abort());
    await p.reload(); await p.waitForTimeout(600);
    check(await p.isVisible('#make-link'), `${vp.width} 重新整理後通行碼還在、網路不通先放行`);
    await p.unroute('https://api.gumroad.com/**');
    check(await p.getAttribute('#buy-gumroad', 'href') === 'https://sasastudio.gumroad.com/l/sasa-card', `${vp.width} 購買按鈕連到 Gumroad`);
    await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('sasa-card-draft-v1')); d.k = ''; d.t = 'candle'; localStorage.setItem('sasa-card-draft-v1', JSON.stringify(d)); });
    await p.reload(); await p.waitForTimeout(500);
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
