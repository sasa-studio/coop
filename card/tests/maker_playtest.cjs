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
    // 假的收款平台會記張數：計次（increment）一次就加一，跟真的一樣
    const used = { '600D': 3, FFFF: 30, ED6E: 29, '5EC0': 0 };
    const mock = async (route) => {
      const f = new URLSearchParams(route.request().postData() || ''); calls.push(f.get('increment_uses_count') + ':' + f.get('license_key').slice(0, 4));
      const k = f.get('license_key'), h = k.slice(0, 4);
      if (h === '0FF1') return route.abort();
      if (h === 'BAD0') return route.fulfill({ status: 404, contentType: 'application/json', body: '{"success":false,"message":"That license does not exist for the provided product."}' });
      if (f.get('increment_uses_count') === 'true') used[h] = (used[h] || 0) + 1;
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ success: true, uses: used[h] || 0, purchase: { refunded: false, quantity: 1 } }) });
    };
    await p.route('https://api.gumroad.com/**', mock);
    await p.click('.tpl:nth-child(4)'); await p.waitForTimeout(300);
    const key = (h) => `${h}AAAA-BBBBBBBB-CCCCCCCC-DDDDDDDD`;
    await p.fill('#code', key('BAD0')); await p.click('#code-go'); await p.waitForTimeout(300);
    check(/找不到/.test(await p.textContent('#code-msg')) && await p.isVisible('#send-paid'), `${vp.width} Gumroad 假碼擋下`);
    await p.fill('#code', key('FFFF')); await p.click('#code-go'); await p.waitForTimeout(300);
    check(/用完/.test(await p.textContent('#code-msg')), `${vp.width} Gumroad 用完擋下`);
    await p.fill('#code', key('600D').toLowerCase()); await p.click('#code-go'); await p.waitForTimeout(300);
    check(/剩 27 張/.test(await p.textContent('#code-msg')) && await p.isVisible('#make-link'), `${vp.width} Gumroad 通行碼解鎖`);
    // 2026-12-23 實際付款測試抓到：解鎖後貼碼那塊會收起來，「還剩幾張」跟著看不見。按鈕上面要留一行看得到的
    check(await p.isVisible('#key-note') && /還剩 27 張/.test(await p.textContent('#key-note')), `${vp.width} 解鎖後看得到還剩幾張`);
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
    check(/還剩 25 張/.test(await p.textContent('#key-note')), `${vp.width} 產生後剩餘張數跟著更新`);
    // 2026-12-23 實際付款測試抓到：重新整理頁面（手機切去 LINE 再回來常會這樣）後，同一張卡再產生一次會多扣一張
    const before = await p.inputValue('#r-link');
    await p.reload(); await p.waitForTimeout(700);
    check(await p.isVisible('#key-note') && /還剩 25 張/.test(await p.textContent('#key-note')), `${vp.width} 重新整理後自動解鎖、看得到剩餘張數`);
    await p.click('#make-link'); await p.waitForTimeout(400);
    check(calls.filter((c) => c === 'true:600D').length === n1 + 1 && await p.inputValue('#r-link') === before, `${vp.width} 重新整理後同一張卡再產生不會多扣，連結也一樣`);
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
    // 有祕密的卡每次加密出來的亂碼都不同，也不能每按一次就扣一張
    await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500);
    await p.route('https://api.gumroad.com/**', mock);
    await p.fill('#f-m', '正文'); await p.click('#x-secret summary'); await p.fill('#f-sx', '只有你知道'); await p.fill('#f-pw', '一二三四');
    await p.fill('#code', key('5EC0')); await p.click('#code-go'); await p.waitForTimeout(300);
    await p.click('#make-link'); await p.waitForTimeout(1500);
    const s1 = used['5EC0']; await p.click('#make-link'); await p.waitForTimeout(1500);
    check(s1 === 1 && used['5EC0'] === 1 && /還剩 29 張/.test(await p.textContent('#key-note')), `${vp.width} 有祕密的卡重按一次不會再扣`);
    // 最後一張用完之後：這張卡還拿得到連結，改了內容才會被擋下來
    await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(500);
    await p.click('.tpl:nth-child(4)'); await p.fill('#f-m', '最後一張');
    await p.fill('#code', key('ED6E')); await p.click('#code-go'); await p.waitForTimeout(300);
    check(/還剩 1 張/.test(await p.textContent('#key-note')), `${vp.width} 剩最後一張時照實說`);
    await p.click('#make-link'); await p.waitForTimeout(400);
    const lastLink = await p.inputValue('#r-link');
    check(used.ED6E === 30 && /剛好用完/.test(await p.textContent('#key-note')) && /view\.html#d=/.test(lastLink), `${vp.width} 最後一張產生成功，並說明張數用完`);
    await p.reload(); await p.waitForTimeout(700);
    check(await p.isVisible('#make-link') && /已經用完/.test(await p.textContent('#key-note')), `${vp.width} 張數用完後重新整理，原本那張卡還是解鎖的`);
    await p.click('#make-link'); await p.waitForTimeout(400);
    check(used.ED6E === 30 && await p.inputValue('#r-link') === lastLink, `${vp.width} 張數用完後，原本那張卡還拿得到同一個連結`);
    await p.fill('#f-m', '想多做第 31 張'); await p.waitForTimeout(100); await p.click('#make-link'); await p.waitForTimeout(400);
    check(await p.isVisible('#send-paid') && /用完/.test(await p.textContent('#code-msg')) && await p.isHidden('#result'), `${vp.width} 張數用完後改了內容就擋下來`);
    await p.fill('#f-m', '最後一張'); await p.waitForTimeout(100); await p.click('#code-go'); await p.waitForTimeout(300);
    check(await p.isVisible('#make-link') && /已經用完/.test(await p.textContent('#key-note')), `${vp.width} 改回原本那張又拿得到`);
    await p.unroute('https://api.gumroad.com/**');
    // 2027-01-01 精修
    await p.evaluate(() => localStorage.clear()); await p.goto('about:blank'); await p.goto(BASE); await p.waitForTimeout(700);
    check((await p.$$eval('#occ-chips .chip', (e) => e.map((x) => x.textContent))).slice(0, 3).join() === '生日,新年,情人節', `${vp.width} 場合順序照接下來的節日`);
    const s0 = await p.getAttribute('.sample', 'href'); check(inLink(new URL(s0, BASE).href.replace('&demo=1', '')).o === 'newyear' && await p.locator('.sample').count() === 8, `${vp.width} 第一張範例是新年拜年`);
    check(await p.isHidden('#tpl-tip'), `${vp.width} 免費版型不提通行碼`);
    await p.click('.tpl:nth-child(4)'); await p.waitForTimeout(700);
    check(await p.isVisible('#tpl-tip') && await p.frameLocator('#pv').locator('#stage').isVisible(), `${vp.width} 選互動版照樣能預覽，並說明最後才要通行碼`);
    const pvOn = () => p.evaluate(() => { const b = document.querySelector('#see-pv'); return getComputedStyle(b).display !== 'none' && b.classList.contains('on') && !b.inert; });
    const at = async (sel) => { await p.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'center', behavior: 'instant' }), sel); await p.waitForTimeout(300); return pvOn(); };
    const got = [await at('.hero'), await at('#f-m'), await at('#send'), await at('#faq')];
    check(JSON.stringify(got) === JSON.stringify([false, !!vp.isMobile, false, false]), `${vp.width} 「看預覽」該出現時才出現 ${got}`);
    if (vp.isMobile) { await at('#f-m'); await p.click('#see-pv'); await p.waitForTimeout(1200); check(await p.evaluate(() => { const r = document.querySelector('#pv').getBoundingClientRect(); return r.top < innerHeight / 2 && r.bottom > innerHeight / 2; }) && !(await pvOn()), '390 按「看預覽」捲到預覽，按鈕收起來'); }
    // 2027-01-01 第二輪：範例的款式帶得回來、預覽下面直接有購買的路
    await p.evaluate(() => localStorage.clear()); await p.goto('about:blank'); await p.goto(BASE); await p.waitForTimeout(500);
    check((await p.$$eval('.sample', (e) => e.slice(0, 3).map((x) => x.getAttribute('href')))).map((h) => inLink(new URL(h, BASE).href.replace('&demo=1', '')).t).join() === 'letter,candle,bouquet', `${vp.width} 前三張範例：拆信、蠟燭、花束`);
    await p.fill('#f-m', '我自己寫的'); await p.waitForTimeout(500);
    for (const i of [2, 6]) {
      const h = new URL(await p.locator('.sample').nth(i).getAttribute('href'), BASE).href, want = inLink(h.replace('&demo=1', ''));
      const q = await ctx.newPage(); await q.goto(h); await q.waitForTimeout(600); const a = await q.evaluate(() => [document.querySelector('#make').textContent, document.querySelector('#make').href]);
      await q.goto(a[1]); await q.waitForTimeout(500); const dr = await q.evaluate(() => JSON.parse(localStorage.getItem('sasa-card-draft-v1')));
      check(a[0] === '用這款做一張' && dr.t === want.t && dr.o === want.o && await q.inputValue('#f-m') === '我自己寫的' && !/[?&][to]=/.test(q.url()), `${vp.width} 看完範例按「用這款做一張」，款式場合帶回來、自己寫的字還在 ${dr.t}`);
      if (i === 6) { check(await q.isVisible('#pv-buy'), `${vp.width} 互動版預覽下面有購買的路`); await q.click('#pv-go'); await q.waitForTimeout(1000); check(await q.evaluate(() => { const r = document.querySelector('#buy-gumroad').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), `${vp.width} 按下去直接看到購買鈕`);
        await q.click('#go-write'); await q.waitForTimeout(900); check(await q.evaluate(() => { const r = document.querySelector('#f-to').getBoundingClientRect(); return document.activeElement.id === 'f-to' && r.top >= 0 && r.bottom < innerHeight; }), `${vp.width} 「接著寫祝福」跳到文字欄`);
        await q.click('.tpl:nth-child(1)'); await q.waitForTimeout(200); check(await q.isHidden('#pv-buy'), `${vp.width} 免費版型不推購買`); }
      await q.close();
    }
    // 2027-01-02：小手機。選好的版型停在眼前、預覽和購買按鈕放得進同一個畫面、浮鈕不蓋住祝福
    if (vp.isMobile) for (const [w, h] of [[360, 640], [320, 568]]) {
      const c2 = await b.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true }), q = await c2.newPage();
      await q.goto(BASE + '?t=bouquet&o=valentine#make'); await q.waitForTimeout(900);
      check(await q.evaluate(() => { const r = document.querySelector('.tpl[aria-checked=true]').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), `${w} 「用這款做一張」停在選好的那一款`);
      await q.fill('#f-m', '字'.repeat(90)); await q.evaluate(() => document.activeElement.blur());
      const cover = await q.evaluate(async () => { const t = document.querySelector('#f-m'), z = document.querySelector('#see-pv'), y0 = t.getBoundingClientRect().top + scrollY; let on = 0, bad = 0; for (let y = y0 - innerHeight - 100; y < y0 + 300; y += 40) { scrollTo({ top: y, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 80)); if (!z.classList.contains('on')) continue; on++; const r = t.getBoundingClientRect(); if (r.top < innerHeight && r.bottom > innerHeight - 24 - z.offsetHeight) bad++; } return [on > 0, bad]; });
      check(cover[0] && !cover[1], `${w} 「看預覽」不會蓋住祝福 ${cover}`);
      await q.evaluate(() => { const z = document.querySelector('#see-pv'); z.inert = false; z.click(); }); await q.waitForTimeout(1300);
      check(await q.evaluate(() => { const r = document.querySelector('#pv-go').getBoundingClientRect(), t = document.querySelector('.phone').getBoundingClientRect(); return t.top >= 0 && r.bottom <= innerHeight; }), `${w} 預覽和購買按鈕在同一個畫面看得完整`);
      await c2.close();
    }
    if (vp.isMobile) { await p.evaluate(() => document.querySelector('.tpl:nth-child(4)').scrollIntoView({ block: 'center', behavior: 'instant' })); await p.waitForTimeout(400); check(!await pvOn(), '390 選版型時「看預覽」不會壓到版型標籤'); }
    const schema = await p.$$eval('script[type="application/ld+json"]', (e) => e.map((x) => JSON.parse(x.textContent)));
    const faq = await p.$$eval('.faq details', (e) => e.map((x) => [x.querySelector('summary').textContent, x.querySelector('p').textContent]));
    check(schema[0].offers.price === '150' && JSON.stringify(schema[1].mainEntity.map((q) => [q.name, q.acceptedAnswer.text])) === JSON.stringify(faq), `${vp.width} 搜尋用的價格與問答跟頁面一字不差`);
    check(!errs.length, `${vp.width} 沒有錯誤 ${errs.join('|')}`);
    await p.evaluate(() => localStorage.clear()); await ctx.close();
  }
  await b.close(); console.log(fail ? `${fail} 項失敗` : '全部通過'); process.exit(fail ? 1 : 0);
})();
