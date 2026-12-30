// 第一次來的人的計數與試玩問卷：node return/tests/look_ask.cjs [desk|phone|small|land]
const L = require('./lib.cjs'), OUT = process.env.SHOT || '/tmp/returnshots'; L.fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const { srv, base } = await L.serve(), b = await L.launch(); let bad = 0;
  for (const n of process.argv.slice(2).length ? process.argv.slice(2) : ['desk']) {
    const [w, h, touch] = L.VP[n], ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: !!touch, isMobile: !!touch, locale: process.env.LANGS || 'zh-TW' }), p = await ctx.newPage(); p.on('pageerror', (e) => { bad++; console.log(n, '錯誤', e.message); });
    const shot = (k) => p.screenshot({ path: `${OUT}/ask_${n}_${k}.png` }), wait = (t) => p.waitForTimeout(t);
    await p.goto(base); await p.waitForSelector('body[data-ready]'); await p.click('#b-start'); await p.waitForFunction(() => __r.mode === 'play' && __r.G.bullets.length > 3, null, { timeout: 20000 });
    const c = await p.evaluate(() => { const B = __r.G.bullets; return __r.R.toScreen ? __r.R.toScreen(B[0].x, B[0].y) : null; }), [cx, cy] = c || [w * 0.5, h * 0.55], r = Math.min(w, h) * 0.22;
    await p.mouse.move(cx - r, cy); await p.mouse.down(); for (let i = 0; i <= 30; i++) { const a = i / 30 * 6.4; await p.mouse.move(cx - Math.cos(a) * r, cy - Math.sin(a) * r); await wait(12); } await p.mouse.up(); await wait(1500);
    await p.click('#pause-b, #b-pause, #hud button').catch(() => {}); await wait(500); await shot('1pause'); await p.evaluate(() => { const b = document.querySelector('#b-resume'); if (b.offsetParent) b.click(); }); await p.evaluate(() => { __r.finish(true); }); await wait(900); await shot('2end');
    await p.click('#end .b-ask'); await wait(500); await shot('3q1'); await p.click('.opt:nth-child(2)'); await wait(400); await shot('4q2'); await p.click('.opt:nth-child(3)'); await wait(300); await shot('5q3'); await p.click('.opt:nth-child(1)'); await wait(400); await shot('6thanks'); await p.click('#b-askx'); await wait(200);
    const left = await p.evaluate(() => [...document.querySelectorAll('.b-ask')].filter((e) => e.offsetParent).length), sent = await p.evaluate(() => window.__sent); console.log(n, sent.join(' ')); if (left || !sent.some((s) => s.endsWith('q12')) || !sent.some((s) => s.endsWith('ring15'))) { bad++; console.log(n, '計數或問卷不對', left); }
    await p.reload(); await p.waitForSelector('body[data-ready]'); const again = await p.evaluate(() => window.__sent || []); if (again.length) { bad++; console.log(n, '回頭客還在記', again); } await ctx.close();
  }
  await b.close(); srv.close(); process.exit(bad ? 1 : 0);
})();
