// 生日氣象台自動試玩：範例整套、付費連結整套（到紀念卡）、試看版停在第 2 幕、製作頁產生連結。
// 用法：在 coop 根目錄 python3 -m http.server 8765，然後 node bday/tests/playtest.cjs [截圖資料夾]
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:8765/bday/';
const OUT = process.argv[2] || '';
const KEY = 'A1B2C3D4-11111111-22222222-33333333';
(async () => {
  const { encode } = await import('../lib.js');
  const browser = await chromium.launch();
  let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('✗', m); } else console.log('✓', m); };
  async function play(page, tag) {
    // 一路按下去：每幕各自的互動
    for (let i = 0; i < 12; i++) {
      await page.waitForTimeout(450);
      if (await page.locator('.end-card img').count()) return 'end';
      if (await page.locator('.lock').count()) return 'lock';
      if (await page.locator('#tap').count()) { for (let k = 0; k < 3; k++) { await page.click('#tap'); await page.waitForTimeout(150); } }
      for (const c of await page.$$('.cloud:not(.gone)')) { await c.click({ force: true }); await page.waitForTimeout(80); }
      if (await page.locator('#st:not(.lit)').count()) await page.click('#st');
      if (await page.locator('#cake:not(.out)').count()) await page.click('#cake');
      await page.waitForTimeout(1600);
      if (OUT) await page.screenshot({ path: `${OUT}/${tag}_${i}.png` });
      if (await page.locator('#next:not([hidden])').count()) await page.click('#next');
    }
    return 'stuck';
  }
  for (const vp of [{ name: 'phone', width: 390, height: 844, isMobile: true, hasTouch: true }, { name: 'small', width: 360, height: 640, isMobile: true, hasTouch: true }, { name: 'desk', width: 1280, height: 800 }]) {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, isMobile: !!vp.isMobile, hasTouch: !!vp.hasTouch });
    await ctx.route('https://api.gumroad.com/**', (r) => r.fulfill({ json: { success: true, uses: 1, purchase: { quantity: 1 } } }));
    const errs = []; ctx.on('page', (p) => { p.on('pageerror', (e) => errs.push(e.message)); });
    let page = await ctx.newPage(); page.on('pageerror', (e) => errs.push(e.message));
    await page.goto(BASE + 'view.html?mute'); ok((await play(page, `${vp.name}_demo`)) === 'end', `${vp.name} 範例整套到紀念卡`);
    const d = { n: '小葵', c: 'TNN', md: '12-24', m: '生日快樂！\n謝謝你今年一直都在。<b>不該變粗體</b>', f: '阿哲' };
    await page.goto(BASE + 'view.html?mute#d=' + encode({ ...d, k: KEY })); await page.reload();
    ok((await play(page, `${vp.name}_paid`)) === 'end', `${vp.name} 付費連結整套到紀念卡`);
    ok((await page.locator('.alert b').count()) === 0, `${vp.name} 祝福裡的 HTML 不會被執行`);
    await page.goto(BASE + 'view.html?preview&mute#d=' + encode(d)); await page.reload();
    ok((await play(page, `${vp.name}_preview`)) === 'lock', `${vp.name} 試看版停在第 2 幕`);
    await page.goto(BASE + 'view.html?mute#d=' + encode(d)); await page.reload();
    ok((await play(page, `${vp.name}_nokey`)) === 'lock', `${vp.name} 沒有通行碼的連結也只能看 2 幕`);
    // 製作頁
    await page.goto(BASE); await page.evaluate(() => localStorage.clear()); await page.reload();
    await page.fill('[name=n]', '小葵'); await page.selectOption('#county', 'KHH'); await page.fill('[name=m]', '生日快樂'); await page.fill('[name=f]', '阿哲');
    await page.click('#make-link'); await page.waitForTimeout(300);
    ok(/還沒有通行碼/.test(await page.textContent('#keymsg')), `${vp.name} 沒碼時提示去買`);
    await page.fill('#key', 'abc'); await page.dispatchEvent('#key', 'change'); await page.waitForTimeout(200);
    ok(/格式不對/.test(await page.textContent('#keymsg')), `${vp.name} 錯格式擋下`);
    await page.fill('#key', KEY.toLowerCase()); await page.dispatchEvent('#key', 'change'); await page.waitForTimeout(300); await page.click('#make-link'); await page.waitForTimeout(900);
    const link = await page.inputValue('#link'); if (!link) console.log('keymsg:', await page.textContent('#keymsg'));
    ok(/view\.html#d=/.test(link) && !(await page.locator('#result').isHidden()), `${vp.name} 產生連結`);
    if (OUT) await page.screenshot({ path: `${OUT}/${vp.name}_maker.png`, fullPage: true });
    await page.goto(link.replace('view.html', 'view.html?mute')); await page.reload();
    ok((await page.textContent('#stationName')) === '高雄・小葵生日氣象站', `${vp.name} 連結內容正確`);
    // 2026-12-22：搞笑篇、敬長輩篇（只在手機尺寸跑，省時間）
    if (vp.name === 'phone') {
      await page.goto(BASE); await page.check('input[name=s][value=elder]'); await page.fill('#key', KEY); await page.dispatchEvent('#key', 'change'); await page.waitForTimeout(300);
      await page.click('#make-link'); await page.waitForTimeout(900);
      const l2 = await page.inputValue('#link'); const { decode } = await import('../lib.js');
      ok(decode(new URL(l2).hash.slice(3)).s === 'elder', 'phone 製作頁選敬長輩篇，連結帶劇本');
      await page.reload(); ok(await page.isChecked('input[name=s][value=elder]'), 'phone 重新整理後劇本選擇還在');
      for (const sc of ['fun', 'elder']) {
        await page.goto(BASE + 'view.html?mute#d=' + encode({ ...d, s: sc, k: KEY })); await page.reload();
        const first = await page.textContent('.big');
        ok(first === (sc === 'elder' ? '06:59' : '23:59'), `phone ${sc} 開場時間 ${first}`);
        ok((await play(page, `${vp.name}_${sc}`)) === 'end', `phone ${sc} 整套到紀念卡`);
        ok(await page.evaluate((c) => document.body.classList.contains('s-' + c), sc), `phone ${sc} 換了底色`);
      }
    }
    ok(errs.length === 0, `${vp.name} 沒有頁面錯誤 ${errs.join(' | ')}`);
    await ctx.close();
  }
  await browser.close();
  console.log(fail ? `失敗 ${fail} 項` : '全部通過'); process.exit(fail ? 1 : 0);
})();
