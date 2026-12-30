// 收藏本的畫面：node return/tests/look_book.cjs [desk|phone|small|land]
const L = require('./lib.cjs'), OUT = process.env.SHOT || '/tmp/returnshots'; L.fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const { srv, base } = await L.serve(), b = await L.launch(); let bad = 0;
  for (const n of process.argv.slice(2).length ? process.argv.slice(2) : ['desk']) {
    const [w, h, touch] = L.VP[n], ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: !!touch, isMobile: !!touch, locale: process.env.LANGS || 'zh-TW' }), p = await ctx.newPage();
    p.on('pageerror', (e) => { bad++; console.log(n, '錯誤', e.message); });
    await p.addInitScript(() => { if (!localStorage.getItem('sasa-return-v1')) localStorage.setItem('sasa-return-v1', JSON.stringify({ wins: 5, runs: 9, back: 320, most: 14, ach: ['f1', 'f2'], wandAt: 6, stars: { whale: 7, fox: 7, walrus: 3, owl: 1, hippo: 3 }, bests: { whale: 200, fox: 210, walrus: 300, owl: 250, hippo: 260 }, trials: { whale1: { m: 2, t: 60 }, fox1: { m: 1, t: 70 } } })); });
    const shot = (k) => p.screenshot({ path: `${OUT}/book_${n}_${k}.png` }), wait = (t) => p.waitForTimeout(t);
    await p.goto(base); await p.waitForSelector('body[data-ready]'); await p.click('#b-kings'); await wait(500); await shot('0menu'); await p.click('#b-book'); await wait(1500); await shot('1kings');
    await p.click('#btabs [data-b=a]'); await wait(400); await shot('2feats'); await p.click('#btabs [data-b=w]'); await wait(400); await p.click('.wd:nth-child(4)'); await wait(400); await shot('3wands');
    const wide = await p.evaluate(() => { const e = document.querySelector('#blist'); return e.scrollWidth - e.clientWidth; }); if (wide > 0) { bad++; console.log(n, '橫向超出', wide); }
    await p.click('.wd:nth-child(8)'); await wait(200); const cur = await p.evaluate(() => JSON.parse(localStorage.getItem('sasa-return-v1')).wand); if (cur !== 'moon') { bad++; console.log(n, '還沒解鎖卻換得到', cur); }
    await p.evaluate(() => __r.startTrial(__r.D.trials.find((t) => t.lv === 'whale'))); await p.waitForFunction(() => __r.mode === 'play' && __r.G.bullets.length > 3, null, { timeout: 20000 });
    await p.mouse.move(w * 0.35, h * 0.62); await p.mouse.down(); for (let i = 0; i < 26; i++) { const a = i / 30 * 6.28; await p.mouse.move(w * 0.5 - Math.cos(a) * h * 0.24, h * 0.62 - Math.sin(a) * h * 0.24); await wait(16); } await shot('4draw'); await p.mouse.up();
    await p.evaluate(() => { __r.G.hero.hp = 0; __r.G.left = 0.05; }); await p.waitForFunction(() => __r.mode === 'end', null, { timeout: 9000 }); await wait(2100); await shot('5toast');
    const got = await p.evaluate(() => JSON.parse(localStorage.getItem('sasa-return-v1'))); console.log(n, '成就', got.ach.length, '魔杖點數', got.wandAt); await ctx.close();
  }
  await b.close(); srv.close(); process.exit(bad ? 1 : 0);
})();
