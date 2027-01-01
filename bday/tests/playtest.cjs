// 生日氣象台自動試玩：範例整套、付費連結整套（到紀念卡）、試看版停在第 2 幕、製作頁產生連結。
// 用法：在 coop 根目錄 python3 -m http.server 8765，然後 node bday/tests/playtest.cjs [截圖資料夾]
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:8765/bday/';
const OUT = process.argv[2] || '';
const KEY = 'A1B2C3D4-11111111-22222222-33333333';
(async () => {
  const { encode, decode, stamp, stampOk } = await import('../lib.js');
  const paidLink = (d) => encode({ ...d, p: stamp(d) });   // 新連結：帶完整版標記、不帶通行碼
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
    const calls = [];
    // 假的收款平台會記次數：計次（increment）一次就加一，跟真的一樣。A1B2 是買 3 份的（共 9 次），E0E0 只剩最後 1 次
    const used = { A1B2: 1, E0E0: 2 };
    await ctx.route('https://api.gumroad.com/**', (r) => {
      const f = new URLSearchParams(r.request().postData() || ''); const h = f.get('license_key').slice(0, 4); calls.push(f.get('increment_uses_count') + ':' + h);
      if (h === '0FF1') return r.abort();
      if (!(h in used)) return r.fulfill({ json: { success: false } });
      if (f.get('increment_uses_count') === 'true') used[h]++;
      return r.fulfill({ json: { success: true, uses: used[h], purchase: { quantity: h === 'A1B2' ? 3 : 1 } } });
    });
    const errs = []; ctx.on('page', (p) => { p.on('pageerror', (e) => errs.push(e.message)); });
    let page = await ctx.newPage(); page.on('pageerror', (e) => errs.push(e.message));
    await page.goto(BASE + 'view.html?mute'); ok((await play(page, `${vp.name}_demo`)) === 'end', `${vp.name} 範例整套到紀念卡`);
    const d = { n: '小葵', c: 'TNN', md: '12-24', m: '生日快樂！\n謝謝你今年一直都在。<b>不該變粗體</b>', f: '阿哲' };
    calls.length = 0;
    await page.goto(BASE + 'view.html?mute#d=' + paidLink(d)); await page.reload();
    ok((await play(page, `${vp.name}_paid`)) === 'end', `${vp.name} 付費連結整套到紀念卡`);
    ok(calls.length === 0, `${vp.name} 新連結不帶通行碼，觀看頁不用連收款平台`);
    // 2026-12-22：內容被改過標記失效；舊連結（通行碼在 k）照樣看得到整套；假碼上網確認後只能看 2 幕
    await page.goto(BASE + 'view.html?mute#d=' + encode({ ...d, m: '被改過', p: stamp(d) })); await page.reload();
    ok((await play(page, `${vp.name}_tamper`)) === 'lock', `${vp.name} 內容被改過的連結只能看 2 幕`);
    if (vp.name === 'phone') {
      await page.goto(BASE + 'view.html?mute#d=' + encode({ ...d, k: KEY })); await page.reload();
      ok((await play(page, `${vp.name}_old`)) === 'end', `${vp.name} 舊連結（通行碼在 k）照樣整套`);
      await page.goto(BASE + 'view.html?mute#d=' + encode({ ...d, k: '00000000-00000000-00000000-00000000' })); await page.reload();
      ok((await play(page, `${vp.name}_fake`)) === 'lock', `${vp.name} 舊連結帶假碼只能看 2 幕`);
    }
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
    const ld = decode(new URL(link).hash.slice(3));
    ok(!('k' in ld) && stampOk(ld) && !/A1B2C3D4/i.test(JSON.stringify(ld)), `${vp.name} 連結裡沒有通行碼，只有完整版標記`);
    const inc = () => calls.filter((c) => c === 'true:A1B2').length; const n1 = inc();
    // 2026-12-23 實際付款測試抓到：產生之後底下還寫著舊的次數
    ok(/還能再產生 7 次/.test(await page.textContent('#keymsg')), `${vp.name} 產生後剩餘次數跟著更新`);
    await page.click('#make-link'); await page.waitForTimeout(600);
    ok(inc() === n1 && /不扣次數/.test(await page.textContent('#keymsg')), `${vp.name} 同一份內容重按不會再扣次數`);
    // 2026-12-23 實際付款測試抓到：重新整理頁面（手機切去 LINE 再回來常會這樣）後，同一份內容再產生會多扣一次
    await page.reload(); await page.waitForTimeout(400);
    ok(await page.locator('#result').isHidden(), `${vp.name} 重新整理後連結那一塊先收著`);
    await page.click('#make-link'); await page.waitForTimeout(600);
    ok(inc() === n1 && await page.inputValue('#link') === link, `${vp.name} 重新整理後同一份內容再產生不會多扣，連結也一樣`);
    // 2027-01-01：通行碼不留在裝置上（草稿、確認紀錄都不存原碼），其他欄位要留著
    ok(await page.inputValue('#key') === '' && !/A1B2C3D4/i.test(await page.evaluate(() => JSON.stringify(localStorage))) && await page.inputValue('[name=n]') === '小葵' && await page.inputValue('[name=m]') === '生日快樂', `${vp.name} 重新整理後內容還在、通行碼不留在裝置上`);
    await page.fill('#key', KEY); await page.dispatchEvent('#key', 'change'); await page.waitForTimeout(300);
    await page.fill('[name=m]', '生日快樂！');
    ok(await page.locator('#result').isHidden(), `${vp.name} 改了內容，舊連結那一塊就收起來`);
    await page.click('#make-link'); await page.waitForTimeout(900);
    ok(inc() === n1 + 1, `${vp.name} 內容改了才扣下一次`);
    // 一組的最後一次用掉之後：原本那份還拿得到連結，改了內容才會被擋下來
    await page.fill('#key', 'E0E0AAAA-BBBBBBBB-CCCCCCCC-DDDDDDDD'); await page.dispatchEvent('#key', 'change'); await page.waitForTimeout(300);
    ok(/還能產生 1 次/.test(await page.textContent('#keymsg')), `${vp.name} 剩最後一次時照實說`);
    await page.fill('[name=m]', '最後一次'); await page.click('#make-link'); await page.waitForTimeout(900);
    const lastLink = await page.inputValue('#link');
    ok(used.E0E0 === 3 && /最後 1 次/.test(await page.textContent('#keymsg')) && /view\.html#d=/.test(lastLink), `${vp.name} 最後一次產生成功，並說明次數用完`);
    await page.reload(); await page.waitForTimeout(400);
    await page.fill('#key', 'E0E0AAAA-BBBBBBBB-CCCCCCCC-DDDDDDDD'); await page.dispatchEvent('#key', 'change'); await page.waitForTimeout(300);
    ok(/之前產生過/.test(await page.textContent('#keymsg')), `${vp.name} 次數用完後，提示原本那份還拿得到連結`);
    await page.click('#make-link'); await page.waitForTimeout(600);
    ok(used.E0E0 === 3 && await page.inputValue('#link') === lastLink && !(await page.locator('#result').isHidden()), `${vp.name} 次數用完後，原本那份還拿得到同一個連結`);
    await page.fill('[name=m]', '想多改第 4 次'); await page.click('#make-link'); await page.waitForTimeout(900);
    ok(/用完/.test(await page.textContent('#keymsg')) && await page.locator('#result').isHidden(), `${vp.name} 次數用完後改了內容就擋下來`);
    await page.fill('#key', KEY); await page.dispatchEvent('#key', 'change'); await page.waitForTimeout(300);
    await page.fill('[name=m]', '生日快樂');
    await page.fill('#key', '0FF1AAAA-BBBBBBBB-CCCCCCCC-DDDDDDDD'); await page.dispatchEvent('#key', 'change'); await page.waitForTimeout(400);
    ok(/連不上/.test(await page.textContent('#keymsg')), `${vp.name} 沒確認過的碼遇到網路不通不放行`);
    await page.fill('#key', KEY); await page.dispatchEvent('#key', 'change'); await page.waitForTimeout(300);
    if (OUT) await page.screenshot({ path: `${OUT}/${vp.name}_maker.png`, fullPage: true });
    await page.goto(link.replace('view.html', 'view.html?mute')); await page.reload();
    ok((await page.textContent('#stationName')) === '高雄・小葵生日氣象站', `${vp.name} 連結內容正確`);
    // 2026-12-22：搞笑篇、敬長輩篇（只在手機尺寸跑，省時間）
    if (vp.name === 'phone') {
      await page.goto(BASE); await page.check('input[name=s][value=elder]'); await page.fill('#key', KEY); await page.dispatchEvent('#key', 'change'); await page.waitForTimeout(300);
      await page.click('#make-link'); await page.waitForTimeout(900);
      const l2 = await page.inputValue('#link');
      ok(decode(new URL(l2).hash.slice(3)).s === 'elder', 'phone 製作頁選敬長輩篇，連結帶劇本');
      await page.reload(); ok(await page.isChecked('input[name=s][value=elder]'), 'phone 重新整理後劇本選擇還在');
      for (const sc of ['fun', 'elder']) {
        await page.goto(BASE + 'view.html?mute#d=' + paidLink({ ...d, s: sc })); await page.reload();
        const first = await page.textContent('.big');
        ok(first === (sc === 'elder' ? '06:59' : '23:59'), `phone ${sc} 開場時間 ${first}`);
        ok((await play(page, `${vp.name}_${sc}`)) === 'end', `phone ${sc} 整套到紀念卡`);
        ok(await page.evaluate((c) => document.body.classList.contains('s-' + c), sc), `phone ${sc} 換了底色`);
      }
    }
    // 2027-01-01 精修：範例切換、網址帶劇本、付款回來、試看結束畫面、底部購買列
    const demoBody = () => page.frameLocator('#demo').locator('body').getAttribute('class');
    await page.goto(BASE); await page.evaluate(() => localStorage.clear()); await page.goto(BASE + '?s=fun'); await page.waitForTimeout(700);
    ok(await page.isChecked('input[name=s][value=fun]') && /s-fun/.test(await demoBody()) && !page.url().includes('s='), `${vp.name} 網址帶 ?s=fun 直接選好搞笑篇，範例也是搞笑篇`);
    const hist = await page.evaluate(() => history.length);
    await page.click('#tabs [data-s=elder]'); await page.waitForTimeout(700);
    ok(/s-elder/.test(await demoBody()) && await page.isChecked('input[name=s][value=elder]') && await page.evaluate(() => history.length) === hist, `${vp.name} 切換範例：換劇本、還沒填時跟著選好、不多出上一頁`);
    await page.fill('[name=n]', '小柚'); await page.fill('[name=m]', '只有我們知道的話'); await page.fill('[name=f]', '阿哲');
    await page.click('#tabs [data-s=warm]');
    ok(await page.isChecked('input[name=s][value=elder]'), `${vp.name} 已經在填的人切範例，不會動到他選的劇本`);
    // 祝福範本：點了放進去、選到〔 〕，自己寫的換得回來，忘了改會在扣次數前提醒
    await page.click('#ideas summary'); const ideas = page.locator('#idea-list button');
    ok(await ideas.count() === 6 && /給爸爸/.test(await ideas.first().textContent()), `${vp.name} 敬長輩篇先給 6 句長輩的範本`);
    if (OUT) await page.screenshot({ path: `${OUT}/${vp.name}_ideas.png` });
    await page.click('#idea-more'); ok(await ideas.count() === 12, `${vp.name} 再看 6 句`);
    await ideas.first().click();
    ok(/車站附近/.test(await page.inputValue('[name=m]')) && await page.evaluate(() => { const m = document.querySelector('[name=m]'); return m.value.slice(m.selectionStart, m.selectionEnd); }) === '〔車站附近〕', `${vp.name} 點一句就放進去，並選好要換的地方`);
    await page.click('#make-link'); await page.waitForTimeout(200);
    ok(/還有〔 〕/.test(await page.textContent('#keymsg')), `${vp.name} 忘了換〔 〕會先提醒`);
    await page.click('#idea-undo button'); ok(await page.inputValue('[name=m]') === '只有我們知道的話', `${vp.name} 換得回自己原本寫的`);
    const filled = async (p) => (await p.inputValue('[name=n]')) + (await p.inputValue('[name=m]')) + (await p.inputValue('[name=f]')) + (await p.isChecked('input[name=s][value=elder]'));
    const want = '小柚只有我們知道的話阿哲true';
    await page.goto('about:blank'); await page.goBack(); await page.waitForTimeout(400); ok(await filled(page) === want, `${vp.name} 同一分頁去付款再按上一頁，內容還在`);
    const p2 = await ctx.newPage(); await p2.goto(BASE); ok(await filled(p2) === want, `${vp.name} 另開分頁回來，內容還在`); await p2.close();
    await page.reload(); await page.waitForTimeout(400); ok(await filled(page) === want, `${vp.name} 手機切 App 後整頁重載，內容還在`);
    for (const sc of ['warm', 'fun', 'elder']) {
      await page.goto('about:blank'); await page.goto(BASE + 'view.html?preview&mute#d=' + encode({ ...d, s: sc })); await play(page, `${vp.name}_lock_${sc}`); await page.waitForTimeout(600);
      const li = await page.locator('.rest li').allTextContents(), n = await page.locator('#dots i').count();
      ok(li.length === n - 2 + 1 && /後面還有 5 幕/.test(await page.textContent('.lock .big')) && /NT\$99 解鎖完整版/.test(await page.textContent('.lock .btn')), `${vp.name} ${sc} 試看結束列出剩下 ${n - 2} 幕和紀念卡`);
      const im = await page.$eval('.rest img', (e) => [e.naturalWidth, e.getBoundingClientRect().width]); ok(im[0] === 324 && im[1] > 60, `${vp.name} ${sc} 有紀念卡小圖`);
      ok(await page.evaluate(() => { const b = document.querySelector('.lock').getBoundingClientRect(), s = document.querySelector('#scene').getBoundingClientRect(); return b.top >= s.top - 1 && b.bottom <= s.bottom + 1; }), `${vp.name} ${sc} 試看結束畫面沒有被切掉`);
      if (OUT) await page.screenshot({ path: `${OUT}/${vp.name}_lock_${sc}.png` });
    }
    await Promise.all([page.waitForURL(/#unlock/), page.click('.lock .btn')]); await page.waitForTimeout(700);
    ok(await page.evaluate(() => { const r = document.querySelector('#buy').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), `${vp.name} 按解鎖直接看到第 4 步的購買鈕`);
    const barOn = () => page.evaluate(() => { const b = document.querySelector('#buybar'); return getComputedStyle(b).display !== 'none' && !b.inert && b.classList.contains('on'); });
    const at = async (sel) => { await page.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'start', behavior: 'instant' }), sel); await page.waitForTimeout(250); return barOn(); };
    const seen4 = [await at('.hero'), await at('#make'), await at('#unlock'), await at('.faq details:last-child'), await at('body > footer')];
    ok(JSON.stringify(seen4) === JSON.stringify([false, !!vp.isMobile, false, false, false]), `${vp.name} 底部購買列該出現時才出現 ${seen4}`);
    const schema = await page.$$eval('script[type="application/ld+json"]', (e) => e.map((x) => JSON.parse(x.textContent)));
    const faq = await page.$$eval('.faq details', (e) => e.map((x) => [x.querySelector('summary').textContent, x.querySelector('p').textContent]));
    ok(schema[0].offers.price === '99' && JSON.stringify(schema[1].mainEntity.map((q) => [q.name, q.acceptedAnswer.text])) === JSON.stringify(faq), `${vp.name} 搜尋用的價格與問答跟頁面一字不差`);
    ok(errs.length === 0, `${vp.name} 沒有頁面錯誤 ${errs.join(' | ')}`);
    await ctx.close();
  }
  await browser.close();
  console.log(fail ? `失敗 ${fail} 項` : '全部通過'); process.exit(fail ? 1 : 0);
})();
