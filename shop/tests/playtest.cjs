// 小店公告包、交換禮物池、接案頁（三頁共用 shop/shop.css）的自動試玩。下單流程用假的雲端回應，不會真的送出訂單。
// 用法：在 repo 根目錄開 python3 -m http.server 8765，再跑 NODE_PATH=$(npm root -g) node shop/tests/playtest.cjs
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); let fail = 0;
  const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
  for (const w of [390, 1280]) {
    const ctx = await b.newContext({ viewport: { width: w, height: 844 } }); const p = await ctx.newPage();
    const errs = [], miss = [];
    p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 120)); });
    p.on('response', (r) => { if (r.status() >= 400) miss.push(r.status() + ' ' + r.url().split('/').slice(-2).join('/')); });
    await ctx.route('**/firebase**', (r) => r.abort()); await ctx.route('**/gstatic.com/**', (r) => r.abort());
    // ---- 小店公告包 ----
    await p.goto('http://localhost:8765/shop/', { waitUntil: 'load' }); await p.waitForTimeout(1500);
    // 標題：兩個詞各自完整（每個詞只佔一行），不會斷成「…營業公／告包」
    const h1 = await p.locator('.hero h1 .nb').evaluateAll((els) => els.map((e) => ({ t: e.textContent, lines: e.getBoundingClientRect().height < parseFloat(getComputedStyle(e).fontSize) * 2 ? 1 : 2 })));
    ok(h1.length === 2 && h1.every((x) => x.lines === 1), `[${w}] 小店標題的兩個詞都沒有被拆開（${h1.map((x) => `${x.t} ${x.lines} 行`).join('、')}）`);
    for (const kind of ['cafe', 'dessert', 'bakery']) { const btn = p.locator(`#kind button[data-kind="${kind}"], #kind button`).nth(['bakery', 'cafe', 'dessert'].indexOf(kind)); await btn.click(); await p.waitForTimeout(500); }
    for (const st of await p.locator('#style button').all()) { await st.click(); await p.waitForTimeout(400); }
    const names = [];
    for (const sw of await p.locator('#swatches button').all()) { await sw.click(); await p.waitForTimeout(150); names.push(await p.locator('#o-accent-txt').innerText()); }
    ok(names.join('、') === '奶油黃、櫻花粉、薄荷綠、天空藍、焦糖棕', `[${w}] 主色顯示顏色名字：${names.join('、')}`);
    ok(!/#[0-9a-f]{6}/i.test(await p.locator('main').innerText()), `[${w}] 小店頁面上看不到色碼`);
    const cv = await p.locator('canvas').count(); ok(cv >= 6, `[${w}] 公告圖有畫出來（${cv} 張）`);
    ok(miss.length === 0, `[${w}] 小店頁沒有抓不到的檔案${miss.length ? '：' + [...new Set(miss)].join('、') : ''}`);
    ok(errs.length === 0, `[${w}] 小店頁沒有錯誤${errs.length ? '：' + errs.slice(0, 3).join(' | ') : ''}`);
    // ---- 交換禮物池 ----
    errs.length = 0; miss.length = 0;
    await p.goto('http://localhost:8765/gift/', { waitUntil: 'load' }); await p.waitForTimeout(800);
    const hook = await p.evaluate(() => Object.keys(window.__gift || {})); ok(!hook.includes('checksum') && !hook.includes('validCode'), `[${w}] 網頁上拿不到解鎖碼的算法（留下的只有 ${hook.join('、')}）`);
    await p.fill('#g-names', '小明\n阿華\n佳佳\n小芳'); await p.click('#to-confirm'); await p.click('#start');
    for (let i = 0; i < 4; i++) { await p.click('#dig'); await p.waitForSelector('#next:not([hidden])', { timeout: 8000 }); await p.click('#next'); }
    const pairs = await p.locator('#pairs li').allInnerTexts(); ok(pairs.length === 4 && pairs.every((t, i) => !t.includes(`→ ${i + 1} 號禮物`)), `[${w}] 四個人抽完，沒有人抽到自己：${pairs.join('｜')}`);
    await p.click('#again');
    // 解鎖碼：照程式的算法算一組，貼上要能解鎖；亂打的不行
    const A32 = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; const cs = (body) => { let h = 7; for (const ch of body) h = (h * 131 + A32.indexOf(ch) * 17 + 5) % 1021; return A32[h % 32] + A32[Math.floor(h / 32) % 32]; };
    await p.fill('#code', 'GIFT-ABCD-ZZ'); await p.click('#unlock button'); const bad = await p.locator('#code-msg').innerText();
    await p.fill('#code', 'GIFT-TEST-' + cs('TEST')); await p.click('#unlock button'); const good = await p.locator('#code-msg').innerText();
    ok(/不對/.test(bad) && /解鎖成功/.test(good), `[${w}] 解鎖碼：亂打的擋下（${bad.slice(0, 8)}…）、對的能解鎖（${good}）`);
    ok(!(await p.locator('main').innerText()).includes('12/24'), `[${w}] 過期的「12/24 前」提醒拿掉了`);
    const box = await p.locator('#o-agree').boundingBox(); ok(box && box.width >= 20 && box.height >= 20, `[${w}] 同意事項的勾選框夠大（${box && Math.round(box.width)}×${box && Math.round(box.height)}）`);
    ok(errs.length === 0 && miss.length === 0, `[${w}] 交換禮物頁沒有錯誤、沒有抓不到的檔案${errs.concat(miss).slice(0, 3).join(' | ')}`);
    // ---- 接案頁 ----
    errs.length = 0; miss.length = 0;
    await p.goto('http://localhost:8765/studio/', { waitUntil: 'load' }); await p.waitForTimeout(800);
    ok(!(await p.locator('body').innerText()).includes('Email'), `[${w}] 接案頁的表單寫「信箱」`);
    ok(errs.length === 0 && miss.length === 0, `[${w}] 接案頁沒有錯誤、沒有抓不到的檔案${errs.concat(miss).slice(0, 3).join(' | ')}`);
    await ctx.close();
  }
  // ---- 下單走到付款按鈕（手機；雲端全部用假回應，不會真的寫入，也不會點開綠界）----
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, permissions: ['clipboard-read', 'clipboard-write'] }); const p = await ctx.newPage(); const orders = [], errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await ctx.route((u) => u.hostname !== 'localhost', (r) => {
    const q = r.request(), headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (/identitytoolkit/.test(q.url())) return r.fulfill({ headers, json: { idToken: 't', localId: 'u', refreshToken: 'r' } });
    if (/\/orders\//.test(q.url())) { if (q.method() === 'PUT') orders.push(JSON.parse(q.postData())); return r.fulfill({ headers, json: 1 }); }
    return r.abort();
  });
  const payOk = async (name, link) => {
    await p.waitForSelector('#pay-now'); await p.waitForSelector('#copy-id'); await p.waitForTimeout(200);
    const box = await p.locator('#pay-now').boundingBox(); ok(box.y >= 0 && box.y + box.height <= 844, `${name}：送出後付款按鈕就在手機畫面裡（y=${Math.round(box.y)}）`);
    ok((await p.getAttribute('#pay-now', 'href')) === link, `${name}：付款連結是綠界那一個`);
    await p.click('#copy-id'); await p.waitForTimeout(100); const id = await p.locator('.copy-id code').innerText();
    ok(/^\d{8}-[A-Z2-9]{4}$/.test(id) && (await p.evaluate(() => navigator.clipboard.readText())) === id, `${name}：一鍵複製訂單編號（${id}）`);
  };
  await p.goto('http://localhost:8765/shop/'); await p.waitForTimeout(800);
  ok((await p.locator('.card:visible').count()) === 6, '公告包先顯示 6 款'); const top = await p.locator('.card').evaluateAll((e) => e.slice(0, 2).map((x) => x.getBoundingClientRect().top)); ok(top[0] === top[1], '手機上公告圖是兩欄');
  await p.locator('.thumb').nth(5).click(); ok((await p.locator('#v-title').innerText()) === '預訂已額滿', '點縮圖會放大'); await p.click('#v-next'); ok((await p.locator('#v-title').innerText()) === '剛出爐', '沒展開時只在 6 款之間換'); await p.click('#v-close');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.locator('.card .btn').first().click()]); const png = require('fs').readFileSync(await dl.path()); ok(png.readUInt32BE(16) === 1080 && png.readUInt32BE(20) === 1920, '下載的圖是 1080×1920');
  await p.fill('#shop-name', '測試小店'); await p.click('#kind [data-k=cafe]'); await p.click('#style [data-s=kraft]'); await p.locator('#swatches button').nth(2).click(); await p.click('#try [data-buy*="990"]'); await p.waitForTimeout(300);
  const sum = await p.locator('#summary').innerText(); ok(['完整版 NT$990', '測試小店', '咖啡廳', '牛皮紙手繪', '薄荷綠'].every((t) => sum.includes(t)), '試做區的設定有帶進訂單，送出前給客人核對');
  await p.fill('#o-email', 'a@b.co'); await p.check('#o-agree'); await p.click('#o-send'); await payOk('公告包', 'https://p.ecpay.com.tw/B0696C0');
  await p.goto('http://localhost:8765/gift/'); await p.fill('#o-email', 'a@b.co'); await p.check('#o-agree'); await p.click('#o-send'); await payOk('交換禮物池', 'https://p.ecpay.com.tw/5BDAF56');
  // ---- 接案開關：排隊中／開放兩種都要能用 ----
  await p.goto('http://localhost:8765/studio/'); await p.evaluate(() => { document.querySelector('#a-note').value = ''; });
  const paused = (await p.getAttribute('html', 'data-intake')) !== 'open', other = paused ? 'open' : 'paused';
  await ctx.route('**/studio/?other', async (r) => { const res = await r.fetch(); await r.fulfill({ response: res, body: (await res.text()).replace(/data-intake="\w+"( *>)/, `data-intake="${other}"$1`) }); });
  for (const [url, off] of [['', paused], ['?other', !paused]]) {
    await p.goto('http://localhost:8765/studio/' + url); const t = await p.locator('main').innerText(), n = orders.length;
    ok(off ? t.includes('目前排隊中') && !/詢價|一個工作天內/.test(t) : t.includes('送出詢價') && !/排隊/.test(t), `接案頁${off ? '排隊中' : '開放'}的文字沒有混在一起`);
    await p.fill('#a-email', 'a@b.co'); if (!off) { await p.fill('#a-name', '測試'); await p.fill('#a-note', 'TEST'); }
    await p.click('#a-send'); await p.waitForFunction(() => !document.querySelector('#a-send'));
    ok(orders.length === n + 1 && orders[n].plan === (off ? '等通知：店家一頁式網站' : '店家一頁式網站'), `接案頁${off ? '排隊中只留信箱' : '開放時'}送得出去（${orders[n] && orders[n].plan}）`);
  }
  ok(errs.length === 0, '下單流程沒有程式錯誤' + errs.join('|'));
  await b.close(); console.log(fail ? `失敗 ${fail} 項` : '全部通過'); process.exit(fail ? 1 : 0);
})();
