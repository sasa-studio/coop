// 瀏覽器實測：coop 根目錄開 python3 -m http.server 8765，再跑 node friends/tests/playtest.cjs（約半分鐘，截圖在 /tmp/friends）
const { chromium } = require('playwright'); const fs = require('fs');
const URL_ = `http://localhost:${process.env.PORT || 8765}/friends/`, OUT = '/tmp/friends'; fs.mkdirSync(OUT, { recursive: true });
let bad = 0; const ok = (c, m) => { console.log(c ? '  ok' : '  壞了', m); if (!c) bad++; };
const sizes = [['電腦', 1440, 900], ['矮電腦', 1280, 640], ['手機', 390, 664, 1], ['高手機', 390, 844, 1], ['小手機', 320, 568, 1], ['手機橫拿', 844, 340, 1], ['平板', 768, 1024, 1]];
(async () => {
  const b = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost' } : undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  await Promise.all(sizes.map(async ([n, width, height, touch]) => {
    const p = await (await b.newContext({ viewport: { width, height }, hasTouch: !!touch, isMobile: !!touch, ignoreHTTPSErrors: true })).newPage();
    const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('response', (r) => r.status() >= 400 && errs.push(r.status() + r.url()));
    await p.goto(URL_); await p.waitForSelector('#line a[aria-current]');
    const ids = await p.$$eval('#line a', (a) => a.map((x) => x.hash.slice(1)));
    let fit = [];
    for (const id of ids) {
      await p.evaluate((i) => { location.hash = i; }, id); await p.waitForTimeout(750);
      const r = await p.evaluate(() => {
        const q = (s) => document.querySelector(s).getBoundingClientRect(), hit = (a, c) => a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1;
        const o = []; const L = q('#line');
        if (document.documentElement.scrollWidth > innerWidth) o.push('左右會捲動');
        if (hit(q('#bubble'), q('.top'))) o.push('對話框壓到頁首'); if (hit(q('#bubble'), q('.who h2'))) o.push('對話框壓到名字');
        if (q('#bubble').right > innerWidth) o.push('對話框出界'); if (q('#faces').left < 0 || q('#faces').right > innerWidth) o.push('表情按鈕出界');
        if (L.bottom > innerHeight + 1) o.push('排排站不在第一個畫面'); if (q('.who h2').bottom > L.top + 1) o.push('第一個畫面看不到名字');
        const stick = getComputedStyle(document.querySelector('#line')).position === 'sticky';
        if ((!stick || innerHeight >= 800) && q('#born').bottom > L.top + 1) o.push('生日被角色列蓋住');
        if (stick) { // 矮的手機往下捲：角色列要停在介紹下面，不能一直蓋著字
          scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }); if (q('#born').bottom > q('#line').top + 1 || q('#line').bottom > q('.more').top + 1) o.push('捲動後角色列還蓋著字'); scrollTo({ top: 0, behavior: 'instant' });
        }
        const g = document.querySelector('.goods'), n = document.querySelectorAll('#goods a').length; if (g.hidden === n > 0) o.push('「帶回家」該藏沒藏');
        if (q('.top nav').left < q('.top h1').right + 4) o.push('頁首擠在一起');
        if (!document.querySelector('#pic').naturalWidth) o.push('沒有圖'); return o;
      });
      if (r.length) fit.push(`${id}：${r}`);
    }
    ok(!fit.length, `${n} ${ids.length} 位的版面 ${fit.join('；')}`);
    await p.goto(URL_ + '?x#mimi'); await p.waitForSelector('#line a[aria-current]');
    ok(await p.textContent('#name') === '米米' && (await p.title()).startsWith('米米') && (await p.$$('#goods a')).length === 3, `${n} 帶角色的網址直接打開那一位`);
    await p.evaluate((i) => { location.hash = i; }, ids.at(-1)); await p.waitForTimeout(750);
    const line1 = await p.textContent('#bubble'); await p.click('#figure'); await p.waitForTimeout(400);
    ok(await p.textContent('#bubble') !== line1 && /laugh/.test(await p.getAttribute('#pic', 'src')), `${n} 戳一下會換話、換表情`);
    await p.click('#next'); await p.waitForTimeout(300); ok(p.url().endsWith('#' + ids[0]), `${n} 最後一位的下一位是第一位`);
    await p.evaluate(() => { location.hash = 'hulu'; }); await p.waitForTimeout(700);
    if (n === '電腦' || n === '手機') {
      await p.click('[data-face="3d"]'); await p.waitForSelector('#view:not([hidden])', { timeout: 40000 }); await p.waitForTimeout(1500); await p.screenshot({ path: `${OUT}/${n}_3d.png` });
      const v = await p.locator('#view').boundingBox(), x = v.x + v.width / 2, y = v.y + v.height / 2;
      await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + 90, y, { steps: 4 }); await p.waitForTimeout(250); await p.mouse.up();
      ok(p.url().endsWith('#hulu'), `${n} 轉 3D 不會換人`); await p.screenshot({ path: `${OUT}/${n}_3d_轉.png` });
      await p.click('[data-face="sad"]'); await p.waitForTimeout(500); ok(await p.isHidden('#view') && /sad/.test(await p.getAttribute('#pic', 'src')), `${n} 按表情會關掉 3D`);
    }
    await p.locator('#bonds a').first().scrollIntoViewIfNeeded(); await p.locator('#bonds a').first().click(); await p.waitForTimeout(900);
    ok(!p.url().endsWith('#hulu') && await p.evaluate(() => scrollY) < 60, `${n} 點朋友會換人並回到上面`);
    await p.screenshot({ path: `${OUT}/${n}.png` });
    ok(!errs.length, `${n} 沒有錯誤 ${errs}`);
  }));
  await b.close(); console.log(bad ? `${bad} 項壞了` : '全部通過'); process.exit(bad ? 1 : 0);
})();
