// 實況素材包頁：coop 根目錄開 python3 -m http.server 8765，再跑 node stream/tests/playtest.cjs [截圖資料夾]
// 看：一進站只下載首屏那支影片、點了才播、一次只播一支、捲到才下載示範片、搜尋資料的問答和頁面一樣
const { chromium } = require('playwright');
const URL_ = `http://localhost:${process.env.PORT || 8765}/stream/`, OUT = process.argv[2];
let bad = 0; const ok = (c, m) => { console.log(c ? '  ok' : '  壞了', m); if (!c) bad++; };
(async () => {
  const b = await chromium.launch();
  await Promise.all([['手機', 390, 844, true], ['電腦', 1280, 800, false]].map(async ([n, width, height, isMobile]) => {
    const p = await (await b.newContext({ viewport: { width, height }, isMobile, hasTouch: isMobile })).newPage();
    const got = new Map(), errs = []; p.on('pageerror', (e) => errs.push(e.message));
    p.on('response', (r) => { const m = /(\w+)\.mp4/.exec(r.url()); if (m) got.set(m[1], +r.headers()['content-length']); if (r.status() >= 400) errs.push(r.url()); });
    await p.goto(URL_); await p.waitForTimeout(1500);
    const mb = [...got.values()].reduce((a, x) => a + x, 0) / 1e6;
    ok([...got.keys()].join() === 'brb' && mb < 2, `${n} 一進站只下載首屏影片（${[...got.keys()]}，${mb.toFixed(2)} MB）`);
    const playing = () => p.$$eval('.clip video', (v) => v.map((x) => (x.paused ? 0 : 1)).join(''));
    await p.locator('.clip').nth(1).click(); await p.waitForTimeout(500); ok(await playing() === '010000' && got.has('start') && !got.has('end'), `${n} 點了才下載、才播`);
    await p.locator('.clip').nth(4).click(); await p.waitForTimeout(500); ok(await playing() === '000010', `${n} 點另一支，前一支會停`);
    await p.locator('.clip').nth(4).click(); await p.waitForTimeout(200); ok(await playing() === '000000' && await p.getAttribute('.clip >> nth=4', 'aria-label') === '播放預覽', `${n} 再點一次會停`);
    await p.locator('#demo').scrollIntoViewIfNeeded(); await p.waitForTimeout(700); ok(await p.$eval('#demo', (v) => !v.paused && v.currentTime > 0), `${n} 捲到疊在遊戲上的示範就會播`);
    if (OUT) { await p.evaluate(() => scrollTo(0, 0)); await p.screenshot({ path: `${OUT}/stream_${n}.png`, fullPage: true }); }
    const same = await p.evaluate(() => {
      const g = JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent)['@graph'], f = g.find((x) => x['@type'] === 'FAQPage').mainEntity;
      const dt = [...document.querySelectorAll('.faq dt')].map((x) => x.textContent), dd = [...document.querySelectorAll('.faq dd')].map((x) => x.textContent);
      return f.length === dt.length && f.every((q, i) => q.name === dt[i] && q.acceptedAnswer.text === dd[i]) && g.filter((x) => x['@type'] === 'Product').map((x) => x.offers.price).join() === '150,150,250';
    });
    ok(same, `${n} 搜尋資料的問答、價格和頁面一樣`);
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth) && !errs.length, `${n} 沒有橫向捲動、沒有錯誤 ${errs}`);
  }));
  await b.close(); console.log(bad ? `${bad} 項壞了` : '全部通過'); process.exit(bad ? 1 : 0);
})();
