// 總站縮圖的素材：從真的頁面截下來（不用生成圖）。接著跑 build_art.cjs 排版。
// 用法：repo 根目錄開 python3 -m http.server 8765，再跑
//   NODE_PATH=/opt/node-tools/node_modules node store/tests/capture_art.cjs <素材資料夾>
// 貼圖與手帳的原圖不在這個公開 repo，要另外放進素材資料夾（檔名看 build_art.cjs）。
const { chromium } = require('playwright'); const fs = require('fs');
const B = 'http://localhost:8765/', R = process.argv[2] + '/';
const save = (name, url) => fs.writeFileSync(R + name, Buffer.from(url.split(',')[1], 'base64'));
(async () => {
  const b = await chromium.launch();
  const bday = async () => { // 生日氣象台：一幕一幕播到紀念卡
    const p = await b.newPage({ viewport: { width: 390, height: 700 }, deviceScaleFactor: 2 });
    await p.goto(B + 'bday/'); // 用頁面自己的程式產生範例連結
    const d = await p.evaluate(async () => {
      const m = await import('./lib.js');
      const o = m.clean({ n: '小葵', c: 'TNN', m: '生日快樂！謝謝你今年一直都在。\n明年也一起去看海吧。', f: '阿哲', md: '01-16', s: 'warm' });
      o.p = m.stamp(o); return m.encode(o);
    });
    await p.goto(B + 'bday/view.html?mute&lang=zh#d=' + d);
    await p.addStyleTag({ content: '.music,.sasa-lang,.mark{display:none!important}' });
    for (const n of ['open', 'count', 'weather', 'cloud', 'found', 'star', 'letter', 'cake', 'end']) {
      await p.waitForTimeout(600);
      if (await p.locator('#tap').count()) for (let k = 0; k < 3; k++) { await p.click('#tap'); await p.waitForTimeout(120); }
      for (const c of await p.$$('.cloud:not(.gone)')) { await c.click({ force: true }); await p.waitForTimeout(80); }
      if (await p.locator('#st:not(.lit)').count()) await p.click('#st');
      if (n === 'cake') await p.screenshot({ path: `${R}bday_cake.png` });
      if (await p.locator('#cake:not(.out)').count()) await p.click('#cake');
      await p.waitForTimeout(n === 'weather' ? 4500 : 2300);
      if (await p.locator('#st.lit').count()) await p.screenshot({ path: `${R}bday_star.png` });
      if (n === 'weather') await p.locator('#scene dl').locator('..').screenshot({ path: R + 'bday_wx.png' });
      if (n !== 'cake' && n !== 'star') await p.screenshot({ path: `${R}bday_${n}.png` });
      if (n === 'end') save('bday_card.png', await p.getAttribute('.end-card img', 'src'));
      else if (await p.locator('#next:not([hidden])').count()) await p.click('#next');
    }
  };
  const shop = async () => { // 小店公告包：直接拿畫布
    const p = await b.newPage(); await p.goto(B + 'shop/'); await p.waitForTimeout(1500); await p.click('#more'); await p.waitForTimeout(2000);
    for (const t of ['颱風停業', '今日完售', '預訂已額滿']) save(`shop_${t}.png`, await p.locator('#grid .card', { hasText: t }).locator('canvas').evaluate((c) => c.toDataURL('image/png')));
  };
  const gift = async () => { // 交換禮物池：挖到禮物的那一刻
    const p = await b.newPage({ viewport: { width: 390, height: 900 }, deviceScaleFactor: 2 }); await p.goto(B + 'gift/'); await p.waitForTimeout(600);
    await p.fill('#g-names', '小明\n阿華\n佳佳\n小芳'); await p.click('#to-confirm'); await p.click('#start'); await p.click('#dig');
    await p.waitForSelector('#next:not([hidden])'); await p.waitForTimeout(1500);
    await p.addStyleTag({ content: '.panel,body{background:#f6dcc0!important;border-color:transparent!important;box-shadow:none!important}' });
    await p.locator('#stage').screenshot({ path: R + 'gift_stage.png' });
    console.log('抽獎結果：', await p.locator('#result').innerText());
  };
  const web = async () => { // 網站範例的第一個畫面
    const p = await b.newPage({ viewport: { width: 1060, height: 640 }, deviceScaleFactor: 1.5 });
    await p.goto(B + 'demo/bakery/'); await p.waitForTimeout(1200); await p.screenshot({ path: R + 'web.png' });
  };
  const hero = async () => { // 總站首屏的三張賀卡（分享圖用）
    const p = await b.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 }); await p.goto(B + 'store/?day=2027-03-01'); await p.waitForTimeout(900);
    await p.addStyleTag({ content: '.price-tag{display:none}.hero-art{border-radius:0!important}' }); await p.locator('.hero-art').screenshot({ path: R + 'card_hero.png' });
  };
  await Promise.all([bday(), shop(), gift(), web(), hero()]); await b.close();
})();
