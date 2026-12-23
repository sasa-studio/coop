// 小店公告包、交換禮物池、接案頁（三頁共用 shop/shop.css）的自動試玩。不會送出訂單。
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
  await b.close(); console.log(fail ? `失敗 ${fail} 項` : '全部通過'); process.exit(fail ? 1 : 0);
})();
