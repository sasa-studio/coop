// 製作頁自動試玩：免費版型產生連結、付費版型用賀卡碼解鎖、連結打開後內容正確。
// 用法：在 coop 根目錄 python3 -m http.server 8765，然後 node card/tests/maker_playtest.cjs
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:8765/card/';
(async () => {
  const { makeCode } = await import('./code.mjs'); const lib = await import('../lib.js');
  const inLink = (url) => lib.decode(new URL(url).hash.slice(3));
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
    // 2026-12-22：通行碼不放進連結（連結是要傳給別人的），改放互動版標記
    const gl = await p.inputValue('#r-link'); const gd = inLink(gl);
    check(!('k' in gd) && lib.stampOk(gd) && !/600D/i.test(JSON.stringify(gd)) && !gl.includes(Buffer.from('600DAAAA').toString('base64url').slice(0, 8)), `${vp.width} 連結裡沒有通行碼，只有互動版標記`);
    const n1 = calls.filter((c) => c === 'true:600D').length;
    await p.click('#make-link'); await p.waitForTimeout(400);
    check(calls.filter((c) => c === 'true:600D').length === n1, `${vp.width} 同一張卡重按一次不會再扣張數`);
    await p.fill('#f-m', '第一行\n第二行\n多寫一行'); await p.waitForTimeout(100); await p.click('#make-link'); await p.waitForTimeout(400);
    check(calls.filter((c) => c === 'true:600D').length === n1 + 1, `${vp.width} 內容改了再產生才扣下一張`);
    await p.fill('#f-m', '第一行\n第二行');
    let viewCalls = 0; const countView = (r) => { viewCalls++; return r.abort(); };
    await ctx.route('https://api.gumroad.com/**', countView);   // 製作頁自己的假回應優先，這裡只會接到看卡頁的連線
    const gv = await ctx.newPage(); await gv.goto(gl); await gv.waitForTimeout(600);
    check(await gv.isHidden('#ribbon') && viewCalls === 0, `${vp.width} Gumroad 買的卡打開是正式版，看卡頁不會再連收款平台`);
    await gv.close(); await ctx.unroute('https://api.gumroad.com/**', countView);
    await p.unroute('https://api.gumroad.com/**'); await p.route('https://api.gumroad.com/**', (r) => r.abort());
    await p.reload(); await p.waitForTimeout(600);
    check(await p.isVisible('#make-link'), `${vp.width} 重新整理後通行碼還在、網路不通先放行`);
    // 從沒確認成功過的碼，連不上收款平台時不能放行（不然斷網就能免費用）
    await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('sasa-card-draft-v1')); d.k = ''; localStorage.setItem('sasa-card-draft-v1', JSON.stringify(d)); });
    await p.reload(); await p.waitForTimeout(500);
    await p.fill('#code', key('0FF1')); await p.click('#code-go'); await p.waitForTimeout(400);
    check(/連不上/.test(await p.textContent('#code-msg')) && await p.isVisible('#send-paid') && await p.isHidden('#make-link'), `${vp.width} 沒確認過的碼遇到網路不通不放行`);
    await p.unroute('https://api.gumroad.com/**');
    check((await p.getAttribute('#buy-gumroad', 'href')).startsWith('https://sasastudio.gumroad.com/l/sasa-card'), `${vp.width} 購買按鈕連到 Gumroad`);
    await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('sasa-card-draft-v1')); d.k = ''; d.t = 'candle'; localStorage.setItem('sasa-card-draft-v1', JSON.stringify(d)); });
    await p.reload(); await p.waitForTimeout(500);
    await p.fill('#code', makeCode()); await p.click('#unlock button'); await p.waitForTimeout(300);
    check(await p.isVisible('#make-link'), `${vp.width} 對的碼解鎖`);
    await p.click('#make-link'); await p.waitForTimeout(300);
    const paid = await p.inputValue('#r-link');
    check(!('k' in inLink(paid)) && lib.stampOk(inLink(paid)), `${vp.width} 賀卡碼也不放進連結`);
    const v = await ctx.newPage(); await v.goto(paid); await v.waitForTimeout(500);
    check(await v.isHidden('#ribbon') && (await v.$$('.flame')).length === 3, `${vp.width} 付費卡片打開沒有預覽版、3 根蠟燭`);
    // 重新整理後草稿還在
    await p.reload(); await p.waitForTimeout(500);
    check(await p.inputValue('#f-to') === '小安' && await p.isVisible('#make-link'), `${vp.width} 草稿與賀卡碼留在裝置上`);
    // 祕密內容：免費版型加祕密要解鎖、密碼太短擋下、產生的連結輸入密碼才打得開、草稿不存祕密
    await p.evaluate(() => { localStorage.clear(); }); await p.reload(); await p.waitForTimeout(500);
    await p.fill('#f-m', '正文'); await p.click('#x-secret summary');
    await p.fill('#f-sx', '其實那天的傘是我故意忘的。\n第二行'); await p.fill('#f-sh', '第一次看海');
    await p.waitForTimeout(200);
    check(await p.isVisible('#send-paid') && /祕密內容/.test(await p.textContent('#paid-name')), `${vp.width} 免費版型加祕密要解鎖`);
    await p.fill('#code', makeCode()); await p.click('#code-go'); await p.waitForTimeout(300);
    await p.fill('#f-pw', '123'); await p.click('#make-link'); await p.waitForTimeout(300);
    check(/至少 4/.test(await p.textContent('#sx-msg')) && await p.isHidden('#result'), `${vp.width} 密碼太短擋下`);
    await p.fill('#f-pw', '我們的海邊'); await p.click('#make-link'); await p.waitForTimeout(1500);
    const sl = await p.inputValue('#r-link');
    check(!/[傘海]/.test(decodeURIComponent(sl)) && !(await p.evaluate(() => localStorage.getItem('sasa-card-draft-v1'))).includes('傘'), `${vp.width} 連結和草稿裡沒有祕密明文`);
    const sv = await ctx.newPage(); await sv.goto(sl); await sv.waitForTimeout(600);
    await sv.click('#stage', { position: { x: 195, y: 300 }, force: true }).catch(() => {}); await sv.waitForTimeout(400);
    await sv.evaluate(() => { const s = document.querySelector('.seal, .env, #stage button'); if (s) s.click(); }); await sv.waitForTimeout(3500);
    check(await sv.isVisible('#secret') && /第一次看海/.test(await sv.textContent('#sec-hint')), `${vp.width} 看卡頁出現密碼鎖與提示`);
    await sv.fill('#sec-pw', '我們的山'); await sv.click('#sec-go'); await sv.waitForTimeout(1500);
    check(/不對/.test(await sv.textContent('#sec-msg')) && await sv.isHidden('#sec-text'), `${vp.width} 錯密碼打不開`);
    await sv.fill('#sec-pw', '我們的海邊'); await sv.click('#sec-go'); await sv.waitForTimeout(3000);
    check(/故意忘的/.test(await sv.textContent('#sec-text')) && await sv.isVisible('#sec-text'), `${vp.width} 對的密碼打開祕密`);
    if (vp.width === 390) await sv.screenshot({ path: '/tmp/cs3/secret_open.png', fullPage: true });
    await sv.close();
    await p.reload(); await p.waitForTimeout(500);
    check(await p.inputValue('#f-sx') === '' && await p.inputValue('#f-sh') === '第一次看海', `${vp.width} 重新整理後祕密不留、提示留著`);
    check(!errs.length, `${vp.width} 沒有錯誤 ${errs.join('|')}`);
    await p.evaluate(() => localStorage.clear()); await ctx.close();
  }
  await b.close(); console.log(fail ? `${fail} 項失敗` : '全部通過'); process.exit(fail ? 1 : 0);
})();
